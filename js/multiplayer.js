(function (BBR) {
  'use strict';

  const BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081/mqtt'
  ];
  const TOPIC_PREFIX = 'bbr_online_v2/';
  const TEXT_ENCODER = new TextEncoder();
  const TEXT_DECODER = new TextDecoder();

  // Pure-JS Minimal MQTT 3.1.1 over WebSocket Client (Zero External CDN, Fragment-Safe)
  class MiniMQTT {
    constructor(url, clientId) {
      this.url = url;
      this.clientId = clientId;
      this.ws = null;
      this.pingTimer = null;
      this.packetId = 1;
      this.connected = false;
      this.onMessage = null;
      this.onClose = null;
      this.onSubAck = null;
      this._rxBuf = new Uint8Array(0);
    }

    static encodeStr(str) {
      const bytes = TEXT_ENCODER.encode(str);
      const out = new Uint8Array(2 + bytes.length);
      out[0] = (bytes.length >> 8) & 0xff;
      out[1] = bytes.length & 0xff;
      out.set(bytes, 2);
      return out;
    }

    static encodeRemLen(len) {
      const out = [];
      do {
        let digit = len % 128;
        len = Math.floor(len / 128);
        if (len > 0) digit |= 0x80;
        out.push(digit);
      } while (len > 0);
      return new Uint8Array(out);
    }

    static concat(arrays) {
      let total = 0;
      arrays.forEach(a => { total += a.length; });
      const res = new Uint8Array(total);
      let off = 0;
      arrays.forEach(a => { res.set(a, off); off += a.length; });
      return res;
    }

    connect(timeoutMs = 4800) {
      return new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            this.close();
            reject(new Error('MQTT timeout'));
          }
        }, timeoutMs);

        try {
          this.ws = new WebSocket(this.url, 'mqtt');
          this.ws.binaryType = 'arraybuffer';
        } catch (err) {
          clearTimeout(timer);
          settled = true;
          reject(err);
          return;
        }

        this.ws.onopen = () => {
          this._rxBuf = new Uint8Array(0);
          const proto = MiniMQTT.encodeStr('MQTT');
          const flags = new Uint8Array([0x04, 0x02, 0x00, 0x3c]); // v3.1.1, CleanSession, KeepAlive 60s
          const cid = MiniMQTT.encodeStr(this.clientId);
          const payload = MiniMQTT.concat([proto, flags, cid]);
          const rem = MiniMQTT.encodeRemLen(payload.length);
          const pkt = MiniMQTT.concat([new Uint8Array([0x10]), rem, payload]);
          this.ws.send(pkt);
        };

        this.ws.onmessage = (ev) => {
          const chunk = new Uint8Array(ev.data);
          this._rxBuf = this._rxBuf.length > 0 ? MiniMQTT.concat([this._rxBuf, chunk]) : chunk;
          const buf = this._rxBuf;
          let pos = 0;

          while (pos < buf.length) {
            if (pos + 1 >= buf.length) break;
            const type = buf[pos] >> 4;
            let mult = 1, remLen = 0, idx = pos + 1;
            let byteVal = 0;
            let incomplete = false;
            do {
              if (idx >= buf.length) { incomplete = true; break; }
              byteVal = buf[idx++];
              remLen += (byteVal & 127) * mult;
              mult *= 128;
            } while ((byteVal & 128) !== 0);

            if (incomplete) break;
            const bodyStart = idx;
            const bodyEnd = bodyStart + remLen;
            if (bodyEnd > buf.length) break; // Wait for next frame to complete fragmented MQTT packet

            if (type === 2) { // CONNACK
              if (!settled) {
                settled = true;
                clearTimeout(timer);
                this.connected = true;
                this.pingTimer = setInterval(() => {
                  if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                    try { this.ws.send(new Uint8Array([0xc0, 0x00])); } catch (e) {}
                  }
                }, 25000);
                resolve();
              }
            } else if (type === 3) { // PUBLISH
              const qos = (buf[pos] >> 1) & 0x03;
              const tLen = (buf[bodyStart] << 8) | buf[bodyStart + 1];
              const topic = TEXT_DECODER.decode(buf.subarray(bodyStart + 2, bodyStart + 2 + tLen));
              let msgStart = bodyStart + 2 + tLen;
              if (qos > 0) msgStart += 2;
              const text = TEXT_DECODER.decode(buf.subarray(msgStart, bodyEnd));
              if (this.onMessage) this.onMessage(topic, text);
            } else if (type === 9) { // SUBACK (subscription confirmed by broker)
              if (this.onSubAck) this.onSubAck();
            }
            pos = bodyEnd;
          }

          if (pos > 0) {
            this._rxBuf = pos < buf.length ? buf.slice(pos) : new Uint8Array(0);
          }
        };

        this.ws.onerror = () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(new Error('WS error'));
          }
        };

        this.ws.onclose = () => {
          const wasConnected = this.connected;
          this.connected = false;
          if (this.pingTimer) { clearInterval(this.pingTimer); this.pingTimer = null; }
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(new Error('WS closed'));
          } else if (wasConnected && this.onClose) {
            this.onClose();
          }
        };
      });
    }

    subscribe(topic) {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      const pid = this.packetId++ & 0xffff;
      const pidBytes = new Uint8Array([(pid >> 8) & 0xff, pid & 0xff]);
      const tBytes = MiniMQTT.encodeStr(topic);
      const qos = new Uint8Array([0x00]);
      const body = MiniMQTT.concat([pidBytes, tBytes, qos]);
      const rem = MiniMQTT.encodeRemLen(body.length);
      const pkt = MiniMQTT.concat([new Uint8Array([0x82]), rem, body]);
      this.ws.send(pkt);
    }

    publish(topic, obj) {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      // Avoid queuing stale bursts if WebSocket send buffer is temporarily congested
      if (this.ws.bufferedAmount > 8192 && (obj.type === 'state' || obj.type === 'ai_state')) return;
      const tBytes = MiniMQTT.encodeStr(topic);
      const pBytes = TEXT_ENCODER.encode(JSON.stringify(obj));
      const body = MiniMQTT.concat([tBytes, pBytes]);
      const rem = MiniMQTT.encodeRemLen(body.length);
      const pkt = MiniMQTT.concat([new Uint8Array([0x30]), rem, body]);
      this.ws.send(pkt);
    }

    close() {
      this.connected = false;
      this._rxBuf = new Uint8Array(0);
      if (this.pingTimer) { clearInterval(this.pingTimer); this.pingTimer = null; }
      if (this.ws) {
        try { this.ws.onclose = null; this.ws.close(); } catch (e) {}
        this.ws = null;
      }
    }
  }

  const mp = {
    active: false,
    isHost: false,
    client: null,
    roomCode: '',
    myId: '',
    players: {},
    fillAI: true,
    gameMode: 'classic',
    seq: 0,
    aiSeq: 0,
    joinAttemptId: 0
  };
  BBR.mp = mp;

  function genRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function genClientId() {
    return 'bbr_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36).slice(-4);
  }

  async function connectAnyBroker(clientId) {
    for (let i = 0; i < BROKERS.length; i++) {
      const cli = new MiniMQTT(BROKERS[i], clientId);
      try {
        await cli.connect(4800);
        return cli;
      } catch (e) {
        cli.close();
      }
    }
    throw new Error('Could not connect to online server.');
  }

  BBR.cleanupMP = function () {
    mp.joinAttemptId++;
    if (mp.active && mp.client && mp.roomCode) {
      try {
        mp.client.publish(TOPIC_PREFIX + mp.roomCode, { type: 'leave', from: mp.myId });
      } catch (e) {}
    }
    if (mp.client) {
      mp.client.close();
      mp.client = null;
    }
    mp.active = false;
    mp.isHost = false;
    mp.roomCode = '';
    mp.players = {};
    mp.gameMode = 'classic';
    mp.seq = 0;
    mp.aiSeq = 0;
  };

  BBR.broadcastMP = function (msg) {
    if (!mp.active || !mp.client || !mp.roomCode) return;
    mp.client.publish(TOPIC_PREFIX + mp.roomCode, { ...msg, from: mp.myId });
  };

  BBR.syncLobbyProfile = function () {
    if (!mp.active || !mp.myId) return;
    const updated = {
      id: mp.myId,
      name: BBR.saveData.name,
      bike: BBR.saveData.selectedBike,
      skin: BBR.getEquippedSkinForBike(BBR.saveData.selectedBike),
      isHost: mp.isHost
    };
    mp.players[mp.myId] = updated;
    if (mp.isHost) {
      BBR.broadcastMP({ type: 'lobby_sync', players: mp.players, mode: mp.gameMode });
      BBR.renderLobbyPlayers();
    } else {
      BBR.broadcastMP({ type: 'player_update', player: updated });
    }
  };

  BBR.updateLobbyModeUI = function () {
    const isKO = mp.gameMode === 'knockout';
    const bClassic = document.getElementById('btn-lobby-mode-classic');
    const bKO = document.getElementById('btn-lobby-mode-knockout');
    const hostTag = document.getElementById('lobby-host-mode-tag');
    const guestBadge = document.getElementById('lobby-guest-mode-badge');

    if (bClassic) {
      bClassic.className = isKO
        ? 'lobby-mode-btn py-2.5 px-2 rounded-xl font-arcade text-[11px] font-black border border-slate-700 bg-slate-900/90 text-slate-300'
        : 'lobby-mode-btn py-2.5 px-2 rounded-xl font-arcade text-[11px] font-black border-2 border-emerald-400 bg-emerald-500/20 text-emerald-200 shadow-md shadow-emerald-500/20';
    }
    if (bKO) {
      bKO.className = isKO
        ? 'lobby-mode-btn py-2.5 px-2 rounded-xl font-arcade text-[11px] font-black border-2 border-rose-400 bg-rose-500/25 text-rose-200 shadow-md shadow-rose-500/25'
        : 'lobby-mode-btn py-2.5 px-2 rounded-xl font-arcade text-[11px] font-black border border-slate-700 bg-slate-900/90 text-slate-300';
    }
    if (hostTag) {
      hostTag.textContent = isKO ? '💀 KNOCKOUT' : '🏁 CLASSIC RACE';
      hostTag.className = isKO ? 'text-rose-300 font-black' : 'text-emerald-300 font-black';
    }
    if (guestBadge) {
      guestBadge.textContent = isKO ? 'MODE: 💀 KNOCKOUT (40s→30s→20s)' : 'MODE: 🏁 CLASSIC RACE';
      guestBadge.className = isKO
        ? 'px-3.5 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/60 font-arcade text-xs font-black text-rose-200'
        : 'px-3.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/50 font-arcade text-xs font-black text-emerald-300';
    }
    BBR.updateStartButtonLabel();
  };

  BBR.setLobbyGameMode = function (mode) {
    if (!mp.active || !mp.isHost) return;
    mp.gameMode = mode === 'knockout' ? 'knockout' : 'classic';
    BBR.broadcastMP({ type: 'mode_sync', mode: mp.gameMode });
    BBR.updateLobbyModeUI();
  };

  BBR.updateStartButtonLabel = function () {
    const chk = document.getElementById('chk-fill-ai');
    const lbl = document.getElementById('lbl-ai-status');
    const btn = document.getElementById('btn-start-mp-race');
    if (!chk || !btn) return;
    mp.fillAI = chk.checked;
    if (lbl) lbl.textContent = mp.fillAI ? 'AI ON' : 'FRIENDS ONLY';
    const isKO = mp.gameMode === 'knockout';
    if (isKO) {
      btn.textContent = mp.fillAI
        ? '💀 START KNOCKOUT (WITH AI BOTS)'
        : '💀 START KNOCKOUT (FRIENDS ONLY)';
    } else {
      btn.textContent = mp.fillAI
        ? '🚦 START CLASSIC RACE (WITH AI BOTS)'
        : '🚦 START CLASSIC RACE (FRIENDS ONLY)';
    }
  };

  BBR.renderLobbyPlayers = function () {
    const list = document.getElementById('lobby-players-list');
    const countEl = document.getElementById('lobby-player-count');
    if (!list || !countEl) return;
    const arr = Object.values(mp.players);
    countEl.textContent = `${arr.length} / 4`;
    list.innerHTML = '';
    arr.forEach((p, idx) => {
      const bikeObj = BBR.BIKE_STYLES.find(b => b.id === p.bike) || BBR.BIKE_STYLES[0];
      const row = document.createElement('div');
      row.className = 'rounded-xl p-2.5 bg-slate-900/90 border border-slate-700/80 flex items-center justify-between';
      row.innerHTML = `
        <div class="flex items-center gap-2">
          <span class="font-arcade text-xs font-black text-amber-300">#${idx + 1}</span>
          <span class="text-sm font-bold text-white">${p.name}</span>
          ${p.id === mp.myId ? '<span class="text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-arcade">YOU</span>' : ''}
          ${p.isHost ? '<span class="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-arcade">HOST</span>' : ''}
        </div>
        <span class="text-[11px] font-arcade text-slate-300">${bikeObj.name}</span>
      `;
      list.appendChild(row);
    });
  };

  BBR.openLobbyUI = function () {
    document.getElementById('screen-home').classList.add('hidden');
    document.getElementById('screen-finish').classList.add('hidden');
    document.getElementById('hud-race').classList.add('hidden');
    document.getElementById('touch-controls').classList.add('hidden');
    document.getElementById('spectator-banner').classList.add('hidden');
    const lobby = document.getElementById('screen-lobby');
    lobby.classList.remove('hidden');
    lobby.classList.add('flex');
    document.getElementById('lobby-room-code').textContent = mp.roomCode;
    document.getElementById('lobby-host-controls').classList.toggle('hidden', !mp.isHost);
    document.getElementById('lobby-host-controls').classList.toggle('flex', mp.isHost);
    const guestStat = document.getElementById('lobby-guest-status');
    guestStat.classList.toggle('hidden', mp.isHost);
    guestStat.classList.toggle('flex', !mp.isHost);
    BBR.updateLobbyModeUI();
    BBR.renderLobbyPlayers();
  };

  function handleIncoming(data) {
    if (!data || !data.type || data.from === mp.myId) return;

    // Shared real-time gameplay events (processed identically by Host & Guests)
    if (data.type === 'state') {
      if (BBR.applyRemoteState) BBR.applyRemoteState(data.from, data.state);
      return;
    }
    if (data.type === 'ai_state' && !mp.isHost) {
      if (BBR.applyRemoteAIState) BBR.applyRemoteAIState(data.bots, data.q);
      return;
    }
    if (data.type === 'kick_hit') {
      if (BBR.applyRemoteKickHit) BBR.applyRemoteKickHit(data);
      return;
    }
    if (data.type === 'kick_anim') {
      if (BBR.applyRemoteKickAnim) BBR.applyRemoteKickAnim(data.from, data.dir);
      return;
    }
    if (data.type === 'shield_hit') {
      if (BBR.applyRemoteShieldHit) BBR.applyRemoteShieldHit(data);
      return;
    }
    if (data.type === 'ability') {
      if (BBR.applyRemoteAbility) BBR.applyRemoteAbility(data);
      return;
    }
    if (data.type === 'emoji') {
      if (BBR.applyRemoteEmoji) BBR.applyRemoteEmoji(data.from, data.emojiType);
      return;
    }
    if (data.type === 'ko_sync' && !mp.isHost) {
      const sender = mp.players[data.from];
      if (!sender || sender.isHost) {
        if (BBR.applyRemoteKnockoutSync) BBR.applyRemoteKnockoutSync(data);
      }
      return;
    }
    if (data.type === 'ko_elim' && !mp.isHost) {
      const sender = mp.players[data.from];
      if (!sender || sender.isHost) {
        if (BBR.applyRemoteKnockoutElim) BBR.applyRemoteKnockoutElim(data);
      }
      return;
    }
    if (data.type === 'ko_win' && !mp.isHost) {
      const sender = mp.players[data.from];
      if (!sender || sender.isHost) {
        if (BBR.applyRemoteKnockoutWin) BBR.applyRemoteKnockoutWin(data);
      }
      return;
    }
    if (data.type === 'race_exit') {
      if (BBR.handleRemotePlayerExitedRace) BBR.handleRemotePlayerExitedRace(data.from);
      return;
    }

    if (mp.isHost) {
      if (data.type === 'join_req' && data.player) {
        if (BBR.state && BBR.state.raceRunning) {
          BBR.broadcastMP({
            type: 'join_rejected',
            to: data.player.id,
            reason: 'Race already in progress! Wait for next round.'
          });
        } else if (Object.keys(mp.players).length < 4 || mp.players[data.player.id]) {
          mp.players[data.player.id] = data.player;
          BBR.broadcastMP({ type: 'lobby_sync', players: mp.players, mode: mp.gameMode });
          BBR.renderLobbyPlayers();
        } else {
          BBR.broadcastMP({
            type: 'join_rejected',
            to: data.player.id,
            reason: 'Room is full (4/4 players)!'
          });
        }
      } else if (data.type === 'player_update' && data.player && mp.players[data.from]) {
        mp.players[data.from] = { ...mp.players[data.from], ...data.player, id: data.from, isHost: false };
        BBR.broadcastMP({ type: 'lobby_sync', players: mp.players, mode: mp.gameMode });
        BBR.updateLobbyModeUI();
        BBR.renderLobbyPlayers();
      } else if (data.type === 'leave') {
        if (BBR.handleRemotePlayerLeft) BBR.handleRemotePlayerLeft(data.from);
        if (mp.players[data.from]) {
          delete mp.players[data.from];
          BBR.broadcastMP({ type: 'lobby_sync', players: mp.players, mode: mp.gameMode });
          BBR.renderLobbyPlayers();
        }
      }
    } else {
      if (data.type === 'mode_sync') {
        mp.gameMode = data.mode === 'knockout' ? 'knockout' : 'classic';
        BBR.updateLobbyModeUI();
      } else if (data.type === 'lobby_sync') {
        if (data.mode) mp.gameMode = data.mode === 'knockout' ? 'knockout' : 'classic';
        mp.players = data.players || {};
        if (!mp.players[mp.myId]) {
          mp.players[mp.myId] = {
            id: mp.myId,
            name: BBR.saveData.name,
            bike: BBR.saveData.selectedBike,
            skin: BBR.getEquippedSkinForBike(BBR.saveData.selectedBike),
            isHost: false
          };
        }
        BBR.renderLobbyPlayers();
      } else if (data.type === 'leave') {
        if (mp.players[data.from] && mp.players[data.from].isHost) {
          BBR.showToast('Host left the room.', 'error');
          BBR.exitToHome();
        } else {
          if (BBR.handleRemotePlayerLeft) BBR.handleRemotePlayerLeft(data.from);
          if (mp.players[data.from]) {
            delete mp.players[data.from];
            BBR.renderLobbyPlayers();
          }
        }
      } else if (data.type === 'start_race') {
        BBR.startRaceWithSetup(data.racers, data.seed, { startDelayMs: 0, mode: data.mode || 'classic' });
      } else if (data.type === 'rain_sync') {
        BBR.setRainActive(!!data.active);
      }
    }
  }

  BBR.createRoom = async function () {
    BBR.saveData.name = document.getElementById('input-rider-name').value.trim().slice(0, 12) || 'Rider';
    BBR.persistSave();
    BBR.showToast('Connecting to online server...', 'info');
    try {
      BBR.cleanupMP();
      const myId = genClientId();
      const code = genRoomCode();
      const cli = await connectAnyBroker(myId);

      mp.active = true;
      mp.isHost = true;
      mp.client = cli;
      mp.roomCode = code;
      mp.myId = myId;
      mp.players = {};
      mp.players[myId] = {
        id: myId,
        name: BBR.saveData.name,
        bike: BBR.saveData.selectedBike,
        skin: BBR.getEquippedSkinForBike(BBR.saveData.selectedBike),
        isHost: true
      };

      cli.onMessage = (_topic, raw) => {
        try { handleIncoming(JSON.parse(raw)); } catch (e) {}
      };
      cli.onClose = () => {
        if (mp.active) {
          BBR.showToast('Disconnected from online server.', 'error');
          BBR.exitToHome();
        }
      };

      cli.subscribe(TOPIC_PREFIX + code);
      BBR.openLobbyUI();
      BBR.showToast(`Room ${code} ready! Share with friends.`, 'success');
    } catch (e) {
      BBR.cleanupMP();
      BBR.showToast('Could not connect to online server. Check internet & retry.', 'error');
    }
  };

  function tryJoinOnBroker(brokerUrl, code, myId, myPlayer, attemptId) {
    return new Promise((resolve) => {
      const cli = new MiniMQTT(brokerUrl, myId);
      let done = false;
      let joinSent = false;
      let fallbackTimer = null;
      let retryTimer = null;
      let giveUpTimer = null;

      const finish = (result) => {
        if (done) return;
        done = true;
        if (fallbackTimer) clearTimeout(fallbackTimer);
        if (retryTimer) clearTimeout(retryTimer);
        if (giveUpTimer) clearTimeout(giveUpTimer);
        if (!result || result.rejected) {
          cli.close();
          resolve(result || null);
        } else {
          resolve(result);
        }
      };

      const sendJoinRequest = () => {
        if (done || joinSent || attemptId !== mp.joinAttemptId) return;
        joinSent = true;
        cli.publish(TOPIC_PREFIX + code, { type: 'join_req', from: myId, player: myPlayer });
        retryTimer = setTimeout(() => {
          if (!done && attemptId === mp.joinAttemptId) {
            cli.publish(TOPIC_PREFIX + code, { type: 'join_req', from: myId, player: myPlayer });
          }
        }, 1100);
      };

      cli.connect(4000).then(() => {
        if (attemptId !== mp.joinAttemptId) { finish(null); return; }
        cli.onMessage = (_topic, raw) => {
          try {
            const msg = JSON.parse(raw);
            if (msg.type === 'join_rejected' && msg.to === myId && !done) {
              finish({ rejected: true, reason: msg.reason || 'Could not join room.' });
              return;
            }
            if (msg.type === 'lobby_sync' && !done) {
              mp.active = true;
              mp.isHost = false;
              mp.client = cli;
              mp.roomCode = code;
              mp.myId = myId;
              mp.players = msg.players || {};
              finish({ client: cli });
              cli.onMessage = (_t, r) => {
                try { handleIncoming(JSON.parse(r)); } catch (e) {}
              };
              cli.onClose = () => {
                if (mp.active && mp.client === cli) {
                  BBR.showToast('Disconnected from room.', 'error');
                  BBR.exitToHome();
                }
              };
              handleIncoming(msg);
              BBR.openLobbyUI();
              BBR.showToast(`Joined room ${code}!`, 'success');
            }
          } catch (e) {}
        };
        cli.onClose = () => finish(null);
        // Wait for exact MQTT SUBACK before sending join_req (zero missed replies on slow mobile!)
        cli.onSubAck = () => sendJoinRequest();
        cli.subscribe(TOPIC_PREFIX + code);
        fallbackTimer = setTimeout(sendJoinRequest, 420);
        giveUpTimer = setTimeout(() => finish(null), 2900);
      }).catch(() => finish(null));
    });
  }

  BBR.joinRoom = async function () {
    const code = document.getElementById('input-room-code').value.trim().toUpperCase();
    if (code.length !== 4) {
      BBR.showToast('Enter a valid 4-character room code!', 'error');
      return;
    }
    BBR.saveData.name = document.getElementById('input-rider-name').value.trim().slice(0, 12) || 'Rider';
    BBR.persistSave();
    BBR.showToast(`Joining room ${code}...`, 'info');

    BBR.cleanupMP();
    const attemptId = mp.joinAttemptId;
    const myId = genClientId();
    const myPlayer = {
      id: myId,
      name: BBR.saveData.name,
      bike: BBR.saveData.selectedBike,
      skin: BBR.getEquippedSkinForBike(BBR.saveData.selectedBike),
      isHost: false
    };

    // Automatically check across failover brokers if host connected to a secondary broker
    for (let i = 0; i < BROKERS.length; i++) {
      if (attemptId !== mp.joinAttemptId) return;
      const res = await tryJoinOnBroker(BROKERS[i], code, myId, myPlayer, attemptId);
      if (res && res.rejected) {
        BBR.cleanupMP();
        BBR.showToast(res.reason || 'Cannot join room right now.', 'error');
        return;
      }
      if (res && res.client) return;
    }

    if (attemptId === mp.joinAttemptId) {
      BBR.cleanupMP();
      BBR.showToast(`Room ${code} not found or host offline.`, 'error');
    }
  };

  // Notify room cleanly if browser tab/app is closed mid-race
  window.addEventListener('pagehide', () => {
    if (mp.active && mp.client && mp.roomCode) {
      try {
        mp.client.publish(TOPIC_PREFIX + mp.roomCode, { type: 'leave', from: mp.myId });
      } catch (e) {}
    }
  });
})(window.BBR = window.BBR || {});
