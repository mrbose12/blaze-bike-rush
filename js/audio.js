(function (BBR) {
  'use strict';

  // Drop custom .mp3 files into the "audio/" folder using these exact names.
  // Any missing file automatically falls back to the built-in synth sound.
  const CUSTOM_AUDIO_FILES = {
    bgm:     { file: 'audio/bgm.mp3',      loop: true,  vol: 0.02 },
    menuBgm: { file: 'audio/menu_bgm.mp3', loop: true,  vol: 0.14 },
    horn:    { file: 'audio/horn.mp3',     loop: false, vol: 0.85 },
    laugh:   { file: 'audio/laugh.mp3',    loop: false, vol: 0.90 },
    crash:   { file: 'audio/crash.mp3',    loop: false, vol: 0.92 },
    kick:    { file: 'audio/kick.mp3',     loop: false, vol: 0.70 },
    coin:    { file: 'audio/coin.mp3',     loop: false, vol: 0.07 },
    busted:  { file: 'audio/busted.mp3',   loop: false, vol: 0.95 },
    finish:  { file: 'audio/finish.mp3',   loop: false, vol: 0.92 }
  };

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.musicEnabled = true;
      this.engineOsc1 = null;
      this.engineOsc2 = null;
      this.engineOsc3 = null;
      this.engineNoise = null;
      this.engineNoiseFilter = null;
      this.engineNoiseGain = null;
      this.engineFilter = null;
      this.engineGain = null;
      this.engineProfile = 'standard';
      this.musicTimer = null;
      this.musicStep = 0;
      this.rainSource = null;
      this.rainGain = null;
      this.sirenOsc = null;
      this.sirenOsc2 = null;
      this.sirenFilter = null;
      this.sirenGain = null;
      this.sirenLfo = null;
      this.sirenPanner = null;
      this._sfxNoiseBuf = null;

      // Master Limiter, 3D Spatial Bus & Lightweight Stereo Tunnel Echo
      this.masterLimiter = null;
      this.sfxBus = null;
      this.reverbSendGain = null;
      this.reverbWetGain = null;
      this.echoDelayL = null;
      this.echoDelayR = null;
      this.tunnelReverbAmt = 0;
      this._lastTunnelAmt = -1;

      // 3D Opponent Engine Fixed-Slot Map (keyed by racer.id to eliminate slot-swap jitter)
      this.oppEngineMap = {};

      // 3D Construction Zone Ambient Sound
      this.czNodes = null;

      // Mobile / Tab Background Audio State & WebAudio Zero-Latency Buffer Preload
      this._bgPaused = false;
      this._bgResumeLoops = [];
      this._webAudioPreloaded = false;

      this.custom = {};
      this._initCustomAudio();
    }

    _initCustomAudio() {
      Object.keys(CUSTOM_AUDIO_FILES).forEach(key => {
        const cfg = CUSTOM_AUDIO_FILES[key];
        const entry = {
          el: null,
          pool: [],
          poolIdx: 0,
          poolBuilt: false,
          ready: false,
          failed: false,
          buffer: null,
          decoding: false,
          lastPlayMs: 0,
          lastVolUpdateMs: 0,
          lastVol: cfg.vol,
          cfg
        };
        const onReady = () => {
          entry.ready = true;
          // Pre-warm reusable 3-slot pool only after the file is confirmed present
          const isFileProto = (window.location && window.location.protocol === 'file:');
          if (!cfg.loop && !entry.poolBuilt && isFileProto) {
            entry.poolBuilt = true;
            entry.pool = [entry.el];
            for (let i = 1; i < 3; i++) {
              try {
                const slot = new Audio();
                slot.preload = 'auto';
                slot.loop = false;
                slot.volume = cfg.vol;
                slot.src = cfg.file;
                entry.pool.push(slot);
              } catch (e) {}
            }
          }
        };
        const isFileProto = (window.location && window.location.protocol === 'file:');
        if (cfg.loop || isFileProto) {
          try {
            const el = new Audio();
            el.preload = 'auto';
            el.loop = !!cfg.loop;
            el.volume = cfg.vol;
            el.addEventListener('canplaythrough', onReady, { once: true });
            el.addEventListener('loadeddata', onReady, { once: true });
            el.addEventListener('error', () => { entry.ready = false; entry.failed = true; }, { once: true });
            el.src = cfg.file;
            entry.el = el;
          } catch (e) {
            entry.ready = false;
          }
        }
        this.custom[key] = entry;
      });
    }

    _preloadOneShotBuffers() {
      if (this._webAudioPreloaded || !this.ctx || typeof fetch !== 'function') return;
      // Local file:// protocol blocks fetch() via CORS; keep HTML5 Audio pool fallback there
      if (window.location && window.location.protocol === 'file:') return;
      this._webAudioPreloaded = true;
      Object.keys(this.custom).forEach(key => {
        const entry = this.custom[key];
        if (!entry || entry.cfg.loop || entry.buffer || entry.decoding) return;
        entry.decoding = true;
        fetch(entry.cfg.file)
          .then(res => {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.arrayBuffer();
          })
          .then(arrBuf => {
            if (!this.ctx) return null;
            return this.ctx.decodeAudioData(arrBuf);
          })
          .then(decoded => {
            if (decoded) {
              entry.buffer = decoded;
              entry.ready = true;
            }
          })
          .catch(() => {
            // Silently fall back to HTML5 Audio pool or synth
          })
          .finally(() => {
            entry.decoding = false;
          });
      });
    }

    _playCustomOneShot(key, fallbackFn) {
      if (this.muted || this._bgPaused) return;
      const entry = this.custom[key];
      const nowMs = performance.now();

      // Priority 1: Zero-Latency WebAudio AudioBuffer (instantaneous 0ms playback on Mobile/APK/Web)
      if (entry && entry.buffer && this.ctx) {
        if (nowMs - entry.lastPlayMs < 35) return;
        entry.lastPlayMs = nowMs;
        try {
          if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
          const src = this.ctx.createBufferSource();
          src.buffer = entry.buffer;
          const g = this.ctx.createGain();
          g.gain.value = entry.cfg.vol;
          src.connect(g);
          g.connect(this.getDryOutNode());
          src.start(0);
          return;
        } catch (e) {}
      }

      // Priority 2: Pre-warmed HTML5 Audio 3-Slot Pool (works seamlessly on local file:// too)
      if (entry && entry.ready && entry.el) {
        if (nowMs - entry.lastPlayMs < 35) return;
        entry.lastPlayMs = nowMs;
        try {
          const pool = (entry.pool && entry.pool.length > 0) ? entry.pool : [entry.el];
          let inst = null;
          for (let i = 0; i < pool.length; i++) {
            const cand = pool[(entry.poolIdx + i) % pool.length];
            if (cand && (cand.paused || cand.ended)) {
              inst = cand;
              entry.poolIdx = (entry.poolIdx + i + 1) % pool.length;
              break;
            }
          }
          if (!inst) {
            inst = pool[entry.poolIdx % pool.length];
            entry.poolIdx = (entry.poolIdx + 1) % pool.length;
          }
          if (inst) {
            inst.pause();
            try { inst.currentTime = 0; } catch (e) {}
            inst.volume = entry.cfg.vol;
            const p = inst.play();
            if (p && typeof p.catch === 'function') {
              p.catch(() => { if (fallbackFn) fallbackFn(); });
            }
            return;
          }
        } catch (e) {}
      }
      if (fallbackFn) fallbackFn();
    }

    _startCustomLoop(key, fallbackFn) {
      if (this._bgPaused) return false;
      const entry = this.custom[key];
      if (entry && entry.ready && entry.el) {
        try {
          entry.el.loop = true;
          entry.el.volume = entry.cfg.vol;
          const p = entry.el.play();
          if (p && typeof p.catch === 'function') {
            p.catch(() => { if (fallbackFn) fallbackFn(); });
          }
          return true;
        } catch (e) {}
      }
      if (fallbackFn) fallbackFn();
      return false;
    }

    _stopCustomLoop(key) {
      const entry = this.custom[key];
      if (entry && entry.el) {
        try {
          entry.el.pause();
          entry.el.currentTime = 0;
        } catch (e) {}
      }
    }

    init() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          try {
            this.ctx = new AC({ latencyHint: 'playback' });
          } catch (e) {
            this.ctx = new AC();
          }
          this._setupSpatialBus();
        }
      }
      if (this.ctx && !this._webAudioPreloaded) {
        this._preloadOneShotBuffers();
      }
      if (this.ctx && !this._bgPaused && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    pauseForBackground() {
      if (this._bgPaused) return;
      this._bgPaused = true;
      this._bgResumeLoops = [];
      ['bgm', 'menuBgm', 'rain', 'siren'].forEach(k => {
        const entry = this.custom[k];
        if (entry && entry.el && !entry.el.paused) {
          this._bgResumeLoops.push(k);
          try { entry.el.pause(); } catch (e) {}
        }
      });
      if (this.ctx && this.ctx.state === 'running') {
        try { this.ctx.suspend().catch(() => {}); } catch (e) {}
      }
    }

    resumeFromBackground() {
      if (!this._bgPaused) return;
      this._bgPaused = false;
      if (this.muted) {
        this._bgResumeLoops = [];
        return;
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        try { this.ctx.resume().catch(() => {}); } catch (e) {}
      }
      const inRace = !!(BBR.state && BBR.state.raceRunning);
      this._bgResumeLoops.forEach(k => {
        if ((k === 'bgm' || k === 'menuBgm') && !this.musicEnabled) return;
        if (k === 'bgm' && !inRace) return;
        if (k === 'menuBgm' && inRace) return;
        if (k === 'rain' && !(inRace && BBR.state.rainState && BBR.state.rainState.active)) return;
        if (k === 'siren' && !(inRace && BBR.state.policeCar && BBR.state.policeCar.active)) return;
        const entry = this.custom[k];
        if (entry && entry.el) {
          try {
            const p = entry.el.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch (e) {}
        }
      });
      this._bgResumeLoops = [];
    }

    getContext() {
      if (this.muted) return null;
      this.init();
      return this.ctx || null;
    }

    _setupSpatialBus() {
      if (!this.ctx || this.sfxBus) return;
      try {
        // Master Limiter / Compressor prevents digital clipping & audio crackling
        const limiter = this.ctx.createDynamicsCompressor();
        limiter.threshold.value = -4;
        limiter.knee.value = 8;
        limiter.ratio.value = 10;
        limiter.attack.value = 0.004;
        limiter.release.value = 0.16;
        limiter.connect(this.ctx.destination);
        this.masterLimiter = limiter;

        // Shared SFX Bus -> dry path to limiter (0.92 leaves clean headroom)
        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = 0.92;
        this.sfxBus.connect(this.masterLimiter);

        // Lightweight Cross-Feedback Stereo Delay for Tunnel Echo (low CPU, zero stutter)
        const sendGain = this.ctx.createGain();
        sendGain.gain.value = 0.0;

        const echoHp = this.ctx.createBiquadFilter();
        echoHp.type = 'highpass';
        echoHp.frequency.value = 220;

        const echoLp = this.ctx.createBiquadFilter();
        echoLp.type = 'lowpass';
        echoLp.frequency.value = 2500;

        const delayL = this.ctx.createDelay(0.5);
        const delayR = this.ctx.createDelay(0.5);
        delayL.delayTime.value = 0.085;
        delayR.delayTime.value = 0.132;

        const fbL = this.ctx.createGain();
        const fbR = this.ctx.createGain();
        fbL.gain.value = 0.44;
        fbR.gain.value = 0.40;

        const wetGain = this.ctx.createGain();
        wetGain.gain.value = 0.0;

        this.sfxBus.connect(sendGain);
        sendGain.connect(echoHp);
        echoHp.connect(echoLp);
        echoLp.connect(delayL);
        echoLp.connect(delayR);

        // Cross-feedback bouncing reflections left <-> right
        delayL.connect(fbL);
        fbL.connect(delayR);
        delayR.connect(fbR);
        fbR.connect(delayL);

        if (typeof this.ctx.createChannelMerger === 'function') {
          const merger = this.ctx.createChannelMerger(2);
          delayL.connect(merger, 0, 0);
          delayR.connect(merger, 0, 1);
          merger.connect(wetGain);
        } else {
          delayL.connect(wetGain);
          delayR.connect(wetGain);
        }
        wetGain.connect(this.masterLimiter);

        this.reverbSendGain = sendGain;
        this.reverbWetGain = wetGain;
        this.echoDelayL = delayL;
        this.echoDelayR = delayR;
        this._lastTunnelAmt = -1;
      } catch (e) {
        this.sfxBus = null;
        this.masterLimiter = null;
      }
    }

    getOutNode() {
      return this.sfxBus || this.masterLimiter || (this.ctx ? this.ctx.destination : null);
    }

    _getOutNode() {
      return this.getOutNode();
    }

    getDryOutNode() {
      return this.masterLimiter || (this.ctx ? this.ctx.destination : null);
    }

    _createPanner() {
      if (!this.ctx) return null;
      if (typeof this.ctx.createStereoPanner === 'function') {
        return this.ctx.createStereoPanner();
      }
      return null;
    }

    setTunnelReverb(amount) {
      const nextAmt = Math.max(0, Math.min(1, amount));
      this.tunnelReverbAmt = nextAmt;
      if (!this.ctx || !this.reverbWetGain) return;
      if (Math.abs(nextAmt - this._lastTunnelAmt) < 0.005) return;
      this._lastTunnelAmt = nextAmt;
      const now = this.ctx.currentTime;
      try {
        if (this.reverbSendGain) {
          this.reverbSendGain.gain.setTargetAtTime(nextAmt, now, nextAmt > 0 ? 0.12 : 0.18);
        }
        this.reverbWetGain.gain.setTargetAtTime(nextAmt * 0.62, now, nextAmt > 0 ? 0.15 : 0.32);
      } catch (e) {}
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.muted) {
        this.stopEngine();
        this.stopMusic();
        this.stopMenuMusic();
        this.stopRain();
        this.stopSiren();
        this.stopOpponentEngines();
        this.stopConstruction();
        this.setTunnelReverb(0);
        Object.keys(this.custom).forEach(k => {
          const en = this.custom[k];
          if (en && en.pool) {
            en.pool.forEach(s => { try { s.pause(); s.currentTime = 0; } catch (e) {} });
          }
        });
        this._lastTunnelAmt = -1;
      } else if (BBR.state && BBR.state.raceRunning) {
        const bike = BBR.BIKE_STYLES.find(b => b.id === BBR.saveData.selectedBike) || BBR.BIKE_STYLES[0];
        if (!BBR.state.localRacer || !BBR.state.localRacer.busted) {
          this.startEngine(bike.engineProfile || 'standard');
        }
        if (this.musicEnabled) this.startMusic();
        if (BBR.state.rainState && BBR.state.rainState.active) this.startRain();
        if (BBR.state.policeCar && BBR.state.policeCar.active) this.startSiren();
      } else if (this.musicEnabled) {
        this.startMenuMusic();
      }
      BBR.updateAudioButtons();
    }

    toggleMusic() {
      this.musicEnabled = !this.musicEnabled;
      if (!this.musicEnabled) {
        this.stopMusic();
        this.stopMenuMusic();
      } else if (!this.muted) {
        if (BBR.state && BBR.state.raceRunning) this.startMusic();
        else this.startMenuMusic();
      }
      BBR.updateAudioButtons();
    }

    playTone(freq, dur, type = 'sine', vol = 0.2, slideTo = null) {
      if (this.muted || this._bgPaused) return;
      this.init();
      if (!this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
        g.gain.setValueAtTime(vol, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(g);
        g.connect(this._getOutNode());
        osc.start(now);
        osc.stop(now + dur);
      } catch (e) {}
    }

    playEngineRev(profile = 'standard') {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const o1 = this.ctx.createOscillator();
        const o2 = this.ctx.createOscillator();
        const f = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();

        let base1 = 72, peak1 = 235, mul2 = 1.5, cutoff = 520;
        if (profile === 'turbo') {
          o1.type = 'sawtooth'; o2.type = 'sine';
          base1 = 85; peak1 = 270; mul2 = 3.2; cutoff = 780;
        } else if (profile === 'vtwin') {
          o1.type = 'sawtooth'; o2.type = 'square';
          base1 = 50; peak1 = 155; mul2 = 1.25; cutoff = 360;
        } else if (profile === 'turbine') {
          o1.type = 'triangle'; o2.type = 'sine';
          base1 = 160; peak1 = 520; mul2 = 2.0; cutoff = 1200;
        } else if (profile === 'beast') {
          o1.type = 'sawtooth'; o2.type = 'sawtooth';
          base1 = 58; peak1 = 215; mul2 = 1.98; cutoff = 620;
        } else if (profile === 'cryo') {
          // Frostbite V8: Deep Cryo V8 base + Crystalline Ice Shimmer overtone!
          o1.type = 'sawtooth'; o2.type = 'triangle';
          base1 = 54; peak1 = 168; mul2 = 9.5; cutoff = 1850;
          // Extra icy crystal chime shimmer layer
          [1320, 1760, 2340].forEach((freq, idx) => {
            const cOsc = this.ctx.createOscillator();
            const cGain = this.ctx.createGain();
            cOsc.type = 'sine';
            cOsc.frequency.setValueAtTime(freq, now + idx * 0.05);
            cOsc.frequency.exponentialRampToValueAtTime(freq * 1.45, now + 0.35 + idx * 0.05);
            cOsc.frequency.exponentialRampToValueAtTime(freq * 0.88, now + 0.98);
            cGain.gain.setValueAtTime(0.001, now + idx * 0.05);
            cGain.gain.linearRampToValueAtTime(0.032, now + 0.14 + idx * 0.05);
            cGain.gain.exponentialRampToValueAtTime(0.001, now + 1.02);
            cOsc.connect(cGain); cGain.connect(this._getOutNode());
            cOsc.start(now + idx * 0.05); cOsc.stop(now + 1.05);
          });
        } else if (profile === 'aerojet') {
          // Nova Wing: Smooth Air-Whoosh Wind Rush + Futuristic Hover-Jet Whistle!
          o1.type = 'sine'; o2.type = 'triangle';
          base1 = 220; peak1 = 680; mul2 = 1.5; cutoff = 2200;
          // Wind-cutting filtered air whoosh layer
          const bufLen = Math.floor(this.ctx.sampleRate * 1.15);
          const nBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
          const nData = nBuf.getChannelData(0);
          for (let i = 0; i < bufLen; i++) nData[i] = Math.random() * 2 - 1;
          const nSrc = this.ctx.createBufferSource();
          nSrc.buffer = nBuf;
          const nFlt = this.ctx.createBiquadFilter();
          nFlt.type = 'bandpass';
          nFlt.Q.value = 1.8;
          nFlt.frequency.setValueAtTime(420, now);
          nFlt.frequency.exponentialRampToValueAtTime(1950, now + 0.36);
          nFlt.frequency.exponentialRampToValueAtTime(620, now + 1.05);
          const nGain = this.ctx.createGain();
          nGain.gain.setValueAtTime(0.001, now);
          nGain.gain.linearRampToValueAtTime(0.14, now + 0.18);
          nGain.gain.exponentialRampToValueAtTime(0.001, now + 1.08);
          nSrc.connect(nFlt); nFlt.connect(nGain); nGain.connect(this._getOutNode());
          nSrc.start(now); nSrc.stop(now + 1.10);
        } else {
          o1.type = 'sawtooth'; o2.type = 'triangle';
        }

        f.type = 'lowpass';
        f.frequency.setValueAtTime(cutoff, now);
        f.frequency.exponentialRampToValueAtTime(cutoff * 2.2, now + 0.32);
        f.frequency.exponentialRampToValueAtTime(cutoff * 0.9, now + 0.95);

        o1.frequency.setValueAtTime(base1, now);
        o1.frequency.exponentialRampToValueAtTime(peak1, now + 0.30);
        o1.frequency.exponentialRampToValueAtTime(peak1 * 0.82, now + 0.48);
        o1.frequency.exponentialRampToValueAtTime(peak1 * 1.12, now + 0.68);
        o1.frequency.exponentialRampToValueAtTime(base1 * 0.95, now + 1.05);

        o2.frequency.setValueAtTime(base1 * mul2, now);
        o2.frequency.exponentialRampToValueAtTime(peak1 * mul2, now + 0.30);
        o2.frequency.exponentialRampToValueAtTime(peak1 * 0.82 * mul2, now + 0.48);
        o2.frequency.exponentialRampToValueAtTime(peak1 * 1.12 * mul2, now + 0.68);
        o2.frequency.exponentialRampToValueAtTime(base1 * 0.95 * mul2, now + 1.05);

        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.16, now + 0.08);
        g.gain.setValueAtTime(0.145, now + 0.68);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.08);

        o1.connect(f); o2.connect(f);
        f.connect(g); g.connect(this._getOutNode());
        o1.start(now); o2.start(now);
        o1.stop(now + 1.10); o2.stop(now + 1.10);
      } catch (e) {}
    }

    startEngine(profile = 'standard') {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      this.stopEngine();
      this.engineProfile = profile;
      try {
        const o1 = this.ctx.createOscillator();
        const o2 = this.ctx.createOscillator();
        const f = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        let initF1 = 79.5, initF2 = 119.25;
        if (profile === 'turbo') { o1.type = 'sawtooth'; o2.type = 'sine'; f.frequency.value = 540; initF1 = 94; initF2 = 322; }
        else if (profile === 'vtwin') { o1.type = 'sawtooth'; o2.type = 'square'; f.frequency.value = 280; initF1 = 55.8; initF2 = 69.75; }
        else if (profile === 'turbine') { o1.type = 'triangle'; o2.type = 'sine'; f.frequency.value = 920; initF1 = 176; initF2 = 352; }
        else if (profile === 'beast') { o1.type = 'sawtooth'; o2.type = 'sawtooth'; f.frequency.value = 440; initF1 = 65.5; initF2 = 129.7; }
        else if (profile === 'cryo') { o1.type = 'sawtooth'; o2.type = 'triangle'; f.frequency.value = 1400; initF1 = 58.6; initF2 = 482; }
        else if (profile === 'aerojet') { o1.type = 'sine'; o2.type = 'triangle'; f.frequency.value = 1800; initF1 = 226; initF2 = 339; }
        else { o1.type = 'sawtooth'; o2.type = 'triangle'; f.frequency.value = 380; }
        o1.frequency.value = initF1;
        o2.frequency.value = initF2;
        f.type = 'lowpass';
        const nowStart = this.ctx.currentTime;
        const targetEngGain = profile === 'aerojet' ? 0.018 : 0.022;
        g.gain.setValueAtTime(0.0001, nowStart);
        g.gain.setTargetAtTime(targetEngGain, nowStart, 0.08);
        o1.connect(f); o2.connect(f);
        f.connect(g); g.connect(this._getOutNode());
        o1.start(); o2.start();
        this.engineOsc1 = o1;
        this.engineOsc2 = o2;
        this.engineFilter = f;
        this.engineGain = g;

        if (profile === 'cryo') {
          // Subtle high crystalline shimmer overtone for Frostbite V8 (routed through SFX bus + limiter)
          const o3 = this.ctx.createOscillator();
          const g3 = this.ctx.createGain();
          o3.type = 'sine';
          o3.frequency.value = 1018;
          g3.gain.setValueAtTime(0.0001, nowStart);
          g3.gain.setTargetAtTime(0.009, nowStart, 0.08);
          o3.connect(g3); g3.connect(this._getOutNode());
          o3.start();
          this.engineOsc3 = o3;
        } else if (profile === 'aerojet') {
          // Continuous air-gliding wind-rush layer for Nova Wing (routed through SFX bus + limiter)
          const bufLen = this.ctx.sampleRate * 2;
          const nBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
          const nData = nBuf.getChannelData(0);
          for (let i = 0; i < bufLen; i++) nData[i] = Math.random() * 2 - 1;
          const nSrc = this.ctx.createBufferSource();
          nSrc.buffer = nBuf;
          nSrc.loop = true;
          const nFlt = this.ctx.createBiquadFilter();
          nFlt.type = 'bandpass';
          nFlt.frequency.value = 650;
          nFlt.Q.value = 1.4;
          const nGain = this.ctx.createGain();
          nGain.gain.setValueAtTime(0.0001, nowStart);
          nGain.gain.setTargetAtTime(0.019, nowStart, 0.08);
          nSrc.connect(nFlt); nFlt.connect(nGain); nGain.connect(this._getOutNode());
          nSrc.start();
          this.engineNoise = nSrc;
          this.engineNoiseFilter = nFlt;
          this.engineNoiseGain = nGain;
        }
      } catch (e) {}
    }

    updateEngine(speedRatio, nitroOn) {
      if (!this.engineOsc1 || !this.ctx) return;
      const r = Math.max(0.1, Math.min(1.5, speedRatio));
      const now = this.ctx.currentTime;
      let f1 = 68 + r * 115 + (nitroOn ? 45 : 0);
      let f2 = f1 * 1.5;
      if (this.engineProfile === 'turbo') { f1 = 80 + r * 140; f2 = 280 + r * 420; }
      else if (this.engineProfile === 'vtwin') { f1 = 48 + r * 78; f2 = f1 * 1.25; }
      else if (this.engineProfile === 'turbine') { f1 = 150 + r * 260; f2 = f1 * 2.0; }
      else if (this.engineProfile === 'beast') { f1 = 55 + r * 105; f2 = f1 * 1.98; }
      else if (this.engineProfile === 'cryo') {
        f1 = 50 + r * 86 + (nitroOn ? 28 : 0);
        f2 = 420 + r * 620 + (nitroOn ? 240 : 0);
        if (this.engineOsc3) this.engineOsc3.frequency.setTargetAtTime(920 + r * 980 + (nitroOn ? 360 : 0), now, 0.06);
      } else if (this.engineProfile === 'aerojet') {
        f1 = 195 + r * 310 + (nitroOn ? 140 : 0);
        f2 = f1 * 1.5;
        if (this.engineNoiseFilter) this.engineNoiseFilter.frequency.setTargetAtTime(520 + r * 1350 + (nitroOn ? 550 : 0), now, 0.08);
        if (this.engineNoiseGain) this.engineNoiseGain.gain.setTargetAtTime(nitroOn ? 0.042 : (0.015 + r * 0.018), now, 0.09);
      }
      this.engineOsc1.frequency.setTargetAtTime(f1, now, 0.065);
      this.engineOsc2.frequency.setTargetAtTime(f2, now, 0.065);
      this.engineGain.gain.setTargetAtTime(nitroOn ? 0.038 : (this.engineProfile === 'aerojet' ? 0.018 : 0.022), now, 0.09);
    }

    stopEngine() {
      try {
        if (this.engineOsc1) { this.engineOsc1.stop(); this.engineOsc1.disconnect(); }
        if (this.engineOsc2) { this.engineOsc2.stop(); this.engineOsc2.disconnect(); }
        if (this.engineOsc3) { this.engineOsc3.stop(); this.engineOsc3.disconnect(); }
        if (this.engineNoise) { this.engineNoise.stop(); this.engineNoise.disconnect(); }
      } catch (e) {}
      this.engineOsc1 = null;
      this.engineOsc2 = null;
      this.engineOsc3 = null;
      this.engineNoise = null;
      this.engineNoiseFilter = null;
      this.engineNoiseGain = null;
    }

    // =========================================================================
    // 3D SPATIAL OPPONENT BIKE ENGINES (Fixed-Slot per racer.id — zero jump/cut)
    // =========================================================================
    _getOrCreateOppSlot(id) {
      if (this.muted || !this.ctx || !id) return null;
      if (this.oppEngineMap[id]) return this.oppEngineMap[id];
      if (Object.keys(this.oppEngineMap).length >= 3) return null;
      try {
        const osc = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const flt = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        const panner = this._createPanner();

        // Subtle deterministic pitch character per rival ID so nearby engines don't phase-lock
        let hash = 0;
        const idStr = String(id);
        for (let k = 0; k < idStr.length; k++) hash = ((hash << 5) - hash) + idStr.charCodeAt(k);
        const pitchOffset = ((Math.abs(hash) % 13) - 6) * 2.1;

        osc.type = 'sawtooth';
        osc2.type = 'triangle';
        osc.frequency.value = 105 + pitchOffset;
        osc2.frequency.value = (105 + pitchOffset) * 1.5;
        flt.type = 'lowpass';
        flt.frequency.value = 420;
        flt.Q.value = 0.65;
        gain.gain.value = 0.0001;

        osc.connect(flt);
        osc2.connect(flt);
        flt.connect(gain);
        if (panner) {
          gain.connect(panner);
          panner.connect(this._getOutNode());
        } else {
          gain.connect(this._getOutNode());
        }
        osc.start();
        osc2.start();
        const slot = { osc, osc2, flt, gain, panner, pitchOffset };
        this.oppEngineMap[id] = slot;
        return slot;
      } catch (e) {
        return null;
      }
    }

    updateOpponentEngines(nearbyList) {
      if (this.muted || !this.ctx) {
        this.stopOpponentEngines();
        return;
      }
      const now = this.ctx.currentTime;
      const activeIds = new Set();

      if (nearbyList && nearbyList.length > 0) {
        for (let i = 0; i < nearbyList.length; i++) {
          const opp = nearbyList[i];
          if (!opp || !opp.id) continue;
          const slot = this._getOrCreateOppSlot(opp.id);
          if (!slot) continue;
          activeIds.add(opp.id);

          const pan = Math.max(-0.96, Math.min(0.96, opp.pan));
          const prox = Math.max(0, Math.min(1, opp.prox));
          const spdRatio = Math.max(0.2, Math.min(1.6, opp.speedRatio || 0.8));
          const baseFreq = Math.max(42, 78 + spdRatio * 124 + slot.pitchOffset + (opp.doppler || 0));
          const targetGain = Math.pow(prox, 1.12) * 0.19;
          try {
            slot.osc.frequency.setTargetAtTime(baseFreq, now, 0.07);
            slot.osc2.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.07);
            slot.flt.frequency.setTargetAtTime(380 + prox * 1180, now, 0.075);
            slot.gain.gain.setTargetAtTime(Math.max(0.0001, targetGain), now, 0.07);
            if (slot.panner) slot.panner.pan.setTargetAtTime(pan, now, 0.06);
          } catch (e) {}
        }
      }

      // Smoothly silence slots for opponents that are out of range, crashed, or finished
      Object.keys(this.oppEngineMap).forEach(id => {
        if (!activeIds.has(id)) {
          const slot = this.oppEngineMap[id];
          try { slot.gain.gain.setTargetAtTime(0.0001, now, 0.12); } catch (e) {}
        }
      });
    }

    stopOpponentEngines() {
      Object.keys(this.oppEngineMap).forEach(id => {
        const e = this.oppEngineMap[id];
        try {
          e.osc.stop(); e.osc.disconnect();
          e.osc2.stop(); e.osc2.disconnect();
          e.flt.disconnect();
          e.gain.disconnect();
          if (e.panner) e.panner.disconnect();
        } catch (err) {}
      });
      this.oppEngineMap = {};
    }

    // =========================================================================
    // 3D SPATIAL CONSTRUCTION ZONE AMBIENT (High-Punch Smooth Drill + Machinery)
    // =========================================================================
    _ensureConstructionSound() {
      if (this.muted || !this.ctx || this.czNodes) return;
      try {
        // Rich soft-saturated pink/brown noise loop for crisp jackhammer & roadwork grit
        const bufLen = this.ctx.sampleRate * 2;
        const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < bufLen; i++) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.18 * white) / 1.18;
          data[i] = Math.tanh((lastOut * 2.8) + (white * 0.12)) * 0.90;
        }

        const noise = this.ctx.createBufferSource();
        noise.buffer = buf;
        noise.loop = true;

        // Layer 1: Crisp Jackhammer Drill Bandpass (dynamically opens up as you approach)
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 680;
        bp.Q.value = 0.85;

        // Smooth sine LFO (7.5 Hz) — distinct rhythmic drill pulse, never chops harshly
        const pulseGain = this.ctx.createGain();
        pulseGain.gain.value = 0.72;
        const lfo = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.value = 7.5;
        lfoGain.gain.value = 0.25;
        lfo.connect(lfoGain);
        lfoGain.connect(pulseGain.gain);

        const noiseMix = this.ctx.createGain();
        noiseMix.gain.value = 0.62;

        // Layer 2: Metallic Concrete/Roadwork Texture (cuts cleanly through engine & BGM from 260m)
        const metalBp = this.ctx.createBiquadFilter();
        metalBp.type = 'bandpass';
        metalBp.frequency.value = 1620;
        metalBp.Q.value = 2.4;

        const metalGain = this.ctx.createGain();
        metalGain.gain.value = 0.22;
        const metalLfo = this.ctx.createOscillator();
        const metalLfoGain = this.ctx.createGain();
        metalLfo.type = 'sine';
        metalLfo.frequency.value = 3.8;
        metalLfoGain.gain.value = 0.08;
        metalLfo.connect(metalLfoGain);
        metalLfoGain.connect(metalGain.gain);

        // Layer 3: Heavy Machinery / Excavator Rumble (warm triangle + sawtooth body)
        const hum = this.ctx.createOscillator();
        hum.type = 'triangle';
        hum.frequency.value = 66;

        const hum2 = this.ctx.createOscillator();
        hum2.type = 'sawtooth';
        hum2.frequency.value = 99;

        const humFlt = this.ctx.createBiquadFilter();
        humFlt.type = 'lowpass';
        humFlt.frequency.value = 320;
        humFlt.Q.value = 0.7;

        const humGain = this.ctx.createGain();
        humGain.gain.value = 0.42;

        // Subtle engine breath on the excavator rumble
        const humLfo = this.ctx.createOscillator();
        const humLfoGain = this.ctx.createGain();
        humLfo.type = 'sine';
        humLfo.frequency.value = 2.4;
        humLfoGain.gain.value = 0.06;
        humLfo.connect(humLfoGain);
        humLfoGain.connect(humGain.gain);

        const masterGain = this.ctx.createGain();
        masterGain.gain.value = 0.0001;
        const panner = this._createPanner();

        noise.connect(bp);
        bp.connect(pulseGain);
        pulseGain.connect(noiseMix);
        noiseMix.connect(masterGain);

        noise.connect(metalBp);
        metalBp.connect(metalGain);
        metalGain.connect(masterGain);

        hum.connect(humFlt);
        hum2.connect(humFlt);
        humFlt.connect(humGain);
        humGain.connect(masterGain);

        if (panner) {
          masterGain.connect(panner);
          panner.connect(this._getOutNode());
        } else {
          masterGain.connect(this._getOutNode());
        }

        noise.start();
        lfo.start();
        metalLfo.start();
        hum.start();
        hum2.start();
        humLfo.start();
        this.czNodes = { noise, lfo, metalLfo, hum, hum2, humLfo, bp, metalBp, humFlt, masterGain, panner };
      } catch (e) {}
    }

    updateConstructionSpatial(pan, proximity) {
      if (this.muted || !this.ctx || proximity <= 0.005) {
        if (this.czNodes && this.ctx) {
          try { this.czNodes.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.14); } catch (e) {}
        }
        return;
      }
      this._ensureConstructionSound();
      if (!this.czNodes) return;
      const now = this.ctx.currentTime;
      // Full pure Left (-1.0) or pure Right (+1.0) ear panning
      const clampedPan = Math.max(-1.0, Math.min(1.0, pan));
      const clampedProx = Math.max(0, Math.min(1, proximity));
      try {
        // High-punch curve: clearly audible right as countdown starts (~0.28) and powerful up close (0.62)
        const targetGain = Math.max(0.0001, Math.pow(clampedProx, 0.92) * 0.62);
        this.czNodes.masterGain.gain.setTargetAtTime(targetGain, now, 0.08);
        if (this.czNodes.bp) {
          this.czNodes.bp.frequency.setTargetAtTime(540 + clampedProx * 560, now, 0.09);
        }
        if (this.czNodes.humFlt) {
          this.czNodes.humFlt.frequency.setTargetAtTime(220 + clampedProx * 190, now, 0.09);
        }
        if (this.czNodes.panner) {
          this.czNodes.panner.pan.setTargetAtTime(clampedPan, now, 0.06);
        }
      } catch (e) {}
    }

    stopConstruction() {
      if (!this.czNodes) return;
      try {
        this.czNodes.noise.stop(); this.czNodes.noise.disconnect();
        this.czNodes.lfo.stop(); this.czNodes.lfo.disconnect();
        if (this.czNodes.metalLfo) { this.czNodes.metalLfo.stop(); this.czNodes.metalLfo.disconnect(); }
        this.czNodes.hum.stop(); this.czNodes.hum.disconnect();
        if (this.czNodes.hum2) { this.czNodes.hum2.stop(); this.czNodes.hum2.disconnect(); }
        if (this.czNodes.humLfo) { this.czNodes.humLfo.stop(); this.czNodes.humLfo.disconnect(); }
        if (this.czNodes.bp) this.czNodes.bp.disconnect();
        if (this.czNodes.metalBp) this.czNodes.metalBp.disconnect();
        if (this.czNodes.humFlt) this.czNodes.humFlt.disconnect();
        this.czNodes.masterGain.disconnect();
        if (this.czNodes.panner) this.czNodes.panner.disconnect();
      } catch (e) {}
      this.czNodes = null;
    }

    startMenuMusic() {
      if (this.muted || !this.musicEnabled || this._bgPaused) return;
      if (BBR.state && BBR.state.raceRunning) return;
      const entry = this.custom.menuBgm;
      if (entry && entry.el && !entry.failed) {
        try {
          if (!entry.el.paused) return;
          entry.el.loop = true;
          entry.el.volume = entry.cfg.vol;
          const p = entry.el.play();
          if (p && typeof p.catch === 'function') {
            p.catch(() => {});
          }
        } catch (e) {}
      }
    }

    stopMenuMusic() {
      this._stopCustomLoop('menuBgm');
    }

    startMusic() {
      this.stopMenuMusic();
      if (this.muted || !this.musicEnabled) return;
      this._startCustomLoop('bgm', () => {
        if (this.musicTimer) return;
        this.init();
        const bassLine = [110, 110, 130.8, 146.8, 98, 98, 110, 130.8];
        const arpLine = [440, 523.25, 659.25, 523.25, 392, 493.88, 587.33, 493.88];
        this.musicTimer = setInterval(() => {
          if (this.muted || !this.musicEnabled || !(BBR.state && BBR.state.raceRunning)) return;
          const s = this.musicStep % 8;
          this.playTone(bassLine[s], 0.16, 'sawtooth', 0.010, bassLine[s] * 0.92);
          if (this.musicStep % 2 === 0) this.playTone(arpLine[s], 0.11, 'triangle', 0.008);
          this.musicStep++;
        }, 220);
      });
    }

    stopMusic() {
      this._stopCustomLoop('bgm');
      if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
    }

    startRain() {
      if (this.muted) return;
      this._startCustomLoop('rain', () => {
        if (this.rainSource) return;
        this.init();
        if (!this.ctx) return;
        try {
          const bufSize = this.ctx.sampleRate * 2;
          const buffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
          const data = buffer.getChannelData(0);
          for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;

          const src = this.ctx.createBufferSource();
          src.buffer = buffer;
          src.loop = true;

          const filter = this.ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.value = 1250;
          filter.Q.value = 0.7;

          const gain = this.ctx.createGain();
          gain.gain.setValueAtTime(0.001, this.ctx.currentTime);
          gain.gain.linearRampToValueAtTime(0.095, this.ctx.currentTime + 1.2);

          src.connect(filter);
          filter.connect(gain);
          gain.connect(this.getDryOutNode());
          src.start();
          this.rainSource = src;
          this.rainGain = gain;
        } catch (e) {}
      });
    }

    stopRain() {
      this._stopCustomLoop('rain');
      if (!this.rainSource) return;
      try {
        const src = this.rainSource;
        const g = this.rainGain;
        this.rainSource = null;
        this.rainGain = null;
        if (g && this.ctx) {
          g.gain.linearRampToValueAtTime(0.0001, this.ctx.currentTime + 0.6);
          setTimeout(() => { try { src.stop(); src.disconnect(); } catch (e) {} }, 650);
        } else {
          src.stop();
        }
      } catch (e) {}
    }

    startSiren() {
      if (this.muted) return;
      this._startCustomLoop('siren', () => {
        if (this.sirenOsc) return;
        this.init();
        if (!this.ctx) return;
        try {
          const osc = this.ctx.createOscillator();
          const osc2 = this.ctx.createOscillator();
          const flt = this.ctx.createBiquadFilter();
          const lfo = this.ctx.createOscillator();
          const lfoGain = this.ctx.createGain();
          const lfoGain2 = this.ctx.createGain();
          const gain = this.ctx.createGain();

          osc.type = 'sawtooth';
          osc.frequency.value = 790;
          osc2.type = 'triangle';
          osc2.frequency.value = 395;

          flt.type = 'lowpass';
          flt.frequency.value = 2100;
          flt.Q.value = 1.2;

          lfo.type = 'sine';
          lfo.frequency.value = 1.75;
          lfoGain.gain.value = 250;
          lfoGain2.gain.value = 125;

          gain.gain.setValueAtTime(0.001, this.ctx.currentTime);
          gain.gain.linearRampToValueAtTime(0.15, this.ctx.currentTime + 0.35);

          const panner = this._createPanner();
          lfo.connect(lfoGain);
          lfoGain.connect(osc.frequency);
          lfo.connect(lfoGain2);
          lfoGain2.connect(osc2.frequency);

          osc.connect(flt);
          osc2.connect(flt);
          flt.connect(gain);
          if (panner) {
            gain.connect(panner);
            panner.connect(this._getOutNode());
          } else {
            gain.connect(this._getOutNode());
          }
          osc.start();
          osc2.start();
          lfo.start();
          this.sirenOsc = osc;
          this.sirenOsc2 = osc2;
          this.sirenFilter = flt;
          this.sirenLfo = lfo;
          this.sirenGain = gain;
          this.sirenPanner = panner;
        } catch (e) {}
      });
    }

    updateSirenSpatial(pan, proximity) {
      const clampedPan = Math.max(-1, Math.min(1, pan));
      const clampedProx = Math.max(0.18, Math.min(1, proximity));
      // Smoothly throttle custom siren MP3 volume updates (~90ms) to avoid per-frame chopping
      const sEntry = this.custom.siren;
      if (sEntry && sEntry.ready && sEntry.el && !sEntry.el.paused) {
        const nowMs = performance.now();
        if (nowMs - (sEntry.lastVolUpdateMs || 0) >= 90) {
          const targetVol = Math.min(1.0, sEntry.cfg.vol * (0.45 + 0.55 * clampedProx));
          const prevVol = (typeof sEntry.lastVol === 'number') ? sEntry.lastVol : sEntry.cfg.vol;
          if (Math.abs(targetVol - prevVol) >= 0.025) {
            const nextVol = prevVol + (targetVol - prevVol) * 0.5;
            try {
              sEntry.el.volume = Math.max(0, Math.min(1, nextVol));
              sEntry.lastVol = nextVol;
              sEntry.lastVolUpdateMs = nowMs;
            } catch (e) {}
          }
        }
      }
      if (!this.ctx || !this.sirenGain) return;
      const now = this.ctx.currentTime;
      try {
        this.sirenGain.gain.setTargetAtTime(0.08 + clampedProx * 0.175, now, 0.08);
        if (this.sirenFilter) {
          this.sirenFilter.frequency.setTargetAtTime(1400 + clampedProx * 1400, now, 0.08);
        }
        if (this.sirenPanner) {
          this.sirenPanner.pan.setTargetAtTime(clampedPan, now, 0.06);
        }
      } catch (e) {}
    }

    stopSiren() {
      this._stopCustomLoop('siren');
      try {
        if (this.sirenOsc) { this.sirenOsc.stop(); this.sirenOsc.disconnect(); }
        if (this.sirenOsc2) { this.sirenOsc2.stop(); this.sirenOsc2.disconnect(); }
        if (this.sirenFilter) { this.sirenFilter.disconnect(); }
        if (this.sirenLfo) { this.sirenLfo.stop(); this.sirenLfo.disconnect(); }
        if (this.sirenGain) { this.sirenGain.disconnect(); }
        if (this.sirenPanner) { this.sirenPanner.disconnect(); }
      } catch (e) {}
      this.sirenOsc = null;
      this.sirenOsc2 = null;
      this.sirenFilter = null;
      this.sirenLfo = null;
      this.sirenGain = null;
      this.sirenPanner = null;
    }

    playHorn() {
      this._playCustomOneShot('horn', () => {
        this.playTone(415, 0.28, 'sawtooth', 0.22);
        this.playTone(523, 0.28, 'sawtooth', 0.19);
        setTimeout(() => {
          this.playTone(415, 0.18, 'sawtooth', 0.21);
          this.playTone(523, 0.18, 'sawtooth', 0.18);
        }, 310);
      });
    }

    playLaugh() {
      this._playCustomOneShot('laugh', () => {
        const notes = [580, 520, 620, 480, 560];
        notes.forEach((f, idx) => {
          setTimeout(() => {
            this.playTone(f, 0.085, 'triangle', 0.24, f * 0.76);
          }, idx * 95);
        });
      });
    }

    pickup() {
      this._playCustomOneShot('pickup', () => this.playTone(680, 0.09, 'sine', 0.20, 1120));
    }

    coin() {
      this._playCustomOneShot('coin', () => this.playTone(987, 0.07, 'sine', 0.04, 1318));
    }

    nitro() {
      this._playCustomOneShot('nitro', () => this.playTone(220, 0.22, 'sawtooth', 0.20, 680));
    }

    kick() {
      this._playCustomOneShot('kick', () => this.playTone(150, 0.14, 'square', 0.24, 55));
    }

    crash() {
      this._playCustomOneShot('crash', () => this.playTone(110, 0.35, 'sawtooth', 0.34, 35));
    }

    oilSkid() { this.playTone(340, 0.24, 'triangle', 0.22, 140); }

    busted() {
      this._playCustomOneShot('busted', () => this.playTone(300, 0.45, 'sawtooth', 0.32, 90));
    }

    _getSfxNoiseBuffer() {
      if (!this.ctx) return null;
      if (this._sfxNoiseBuf && this._sfxNoiseBuf.sampleRate === this.ctx.sampleRate) {
        return this._sfxNoiseBuf;
      }
      const len = Math.floor(this.ctx.sampleRate * 1.0);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this._sfxNoiseBuf = buf;
      return buf;
    }

    _createSpatialDest(pan = 0, volScale = 1.0) {
      if (!this.ctx) return null;
      const g = this.ctx.createGain();
      g.gain.value = Math.max(0.05, Math.min(1.6, volScale));
      const panner = this._createPanner();
      if (panner) {
        panner.pan.value = Math.max(-0.96, Math.min(0.96, pan));
        g.connect(panner);
        panner.connect(this._getOutNode());
      } else {
        g.connect(this._getOutNode());
      }
      return g;
    }

    // 1. 🛢️ OIL SLICK DROP — Crisp metallic valve snap + pressurized liquid spray + glossy glug
    skillOil(pan = 0, volScale = 1.0) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const dest = this._createSpatialDest(pan, volScale);
        if (!dest) return;

        // Layer 1: Crisp metallic valve-latch click (instant transient punch)
        const click = this.ctx.createOscillator();
        const clickG = this.ctx.createGain();
        click.type = 'square';
        click.frequency.setValueAtTime(2400, now);
        click.frequency.exponentialRampToValueAtTime(420, now + 0.032);
        clickG.gain.setValueAtTime(0.001, now);
        clickG.gain.linearRampToValueAtTime(0.26, now + 0.003);
        clickG.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
        click.connect(clickG); clickG.connect(dest);
        click.start(now); click.stop(now + 0.04);

        // Layer 2: Pressurized wet spray hiss (crisp high-mid splash)
        const nBuf = this._getSfxNoiseBuffer();
        if (nBuf) {
          const nSrc = this.ctx.createBufferSource();
          nSrc.buffer = nBuf;
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.Q.value = 1.4;
          bp.frequency.setValueAtTime(2100, now + 0.015);
          bp.frequency.exponentialRampToValueAtTime(420, now + 0.34);
          const ng = this.ctx.createGain();
          ng.gain.setValueAtTime(0.001, now + 0.015);
          ng.gain.linearRampToValueAtTime(0.38, now + 0.035);
          ng.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
          nSrc.connect(bp); bp.connect(ng); ng.connect(dest);
          nSrc.start(now + 0.015); nSrc.stop(now + 0.38);
        }

        // Layer 3: Glossy slippery bubble-glug drops
        [[620, 170, 0.02, 0.13], [480, 130, 0.09, 0.14], [380, 95, 0.16, 0.16]].forEach(([f0, f1, off, dur]) => {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f0, now + off);
          osc.frequency.exponentialRampToValueAtTime(f1, now + off + dur);
          g.gain.setValueAtTime(0.001, now + off);
          g.gain.linearRampToValueAtTime(0.30, now + off + 0.012);
          g.gain.exponentialRampToValueAtTime(0.001, now + off + dur);
          osc.connect(g); g.connect(dest);
          osc.start(now + off); osc.stop(now + off + dur + 0.02);
        });
      } catch (e) {}
    }

    // 2. ⚙️ SPIKE STRIP — Crispy spring-loaded steel clank + razor spike clatter + spark hiss
    skillSpikes(pan = 0, volScale = 1.0) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const dest = this._createSpatialDest(pan, volScale);
        if (!dest) return;

        // Layer 1: Mechanical dispenser punch thud
        const thud = this.ctx.createOscillator();
        const thudG = this.ctx.createGain();
        thud.type = 'triangle';
        thud.frequency.setValueAtTime(240, now);
        thud.frequency.exponentialRampToValueAtTime(65, now + 0.08);
        thudG.gain.setValueAtTime(0.001, now);
        thudG.gain.linearRampToValueAtTime(0.34, now + 0.005);
        thudG.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        thud.connect(thudG); thudG.connect(dest);
        thud.start(now); thud.stop(now + 0.10);

        // Layer 2: High-frequency metallic scrape & asphalt spark hiss
        const nBuf = this._getSfxNoiseBuffer();
        if (nBuf) {
          const nSrc = this.ctx.createBufferSource();
          nSrc.buffer = nBuf;
          const hp = this.ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 3400;
          const ng = this.ctx.createGain();
          ng.gain.setValueAtTime(0.001, now);
          ng.gain.linearRampToValueAtTime(0.32, now + 0.012);
          ng.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
          nSrc.connect(hp); hp.connect(ng); ng.connect(dest);
          nSrc.start(now); nSrc.stop(now + 0.30);
        }

        // Layer 3: Rapid crispy razor-steel pings bouncing on tarmac
        [2150, 3120, 2580, 3840, 2920, 4350].forEach((freq, idx) => {
          const off = 0.015 + idx * 0.032;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = idx % 2 === 0 ? 'square' : 'triangle';
          osc.frequency.setValueAtTime(freq, now + off);
          osc.frequency.exponentialRampToValueAtTime(freq * 0.58, now + off + 0.075);
          g.gain.setValueAtTime(0.001, now + off);
          g.gain.linearRampToValueAtTime(0.22, now + off + 0.004);
          g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.085);
          osc.connect(g); g.connect(dest);
          osc.start(now + off); osc.stop(now + off + 0.095);
        });
      } catch (e) {}
    }

    // 3. ⚡ EMP SHOCKWAVE — High-tech charge zip + deep sub-bass boom + crisp electric crackle
    skillEmp(pan = 0, volScale = 1.0) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const dest = this._createSpatialDest(pan, volScale);
        if (!dest) return;

        // Layer 1: Ultra-fast 70ms high-tech charge-up zip
        const zip = this.ctx.createOscillator();
        const zipG = this.ctx.createGain();
        zip.type = 'sine';
        zip.frequency.setValueAtTime(420, now);
        zip.frequency.exponentialRampToValueAtTime(2800, now + 0.075);
        zipG.gain.setValueAtTime(0.001, now);
        zipG.gain.linearRampToValueAtTime(0.28, now + 0.055);
        zipG.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
        zip.connect(zipG); zipG.connect(dest);
        zip.start(now); zip.stop(now + 0.09);

        const tBoom = now + 0.065;

        // Layer 2: Punchy electromagnetic sub-bass drop
        const sub = this.ctx.createOscillator();
        const subG = this.ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(210, tBoom);
        sub.frequency.exponentialRampToValueAtTime(34, tBoom + 0.44);
        subG.gain.setValueAtTime(0.001, tBoom);
        subG.gain.linearRampToValueAtTime(0.52, tBoom + 0.012);
        subG.gain.exponentialRampToValueAtTime(0.001, tBoom + 0.46);
        sub.connect(subG); subG.connect(dest);
        sub.start(tBoom); sub.stop(tBoom + 0.48);

        // Layer 3: Sharp electric arc discharge sweep
        const zap = this.ctx.createOscillator();
        const zapFlt = this.ctx.createBiquadFilter();
        const zapG = this.ctx.createGain();
        zap.type = 'sawtooth';
        zap.frequency.setValueAtTime(2400, tBoom);
        zap.frequency.exponentialRampToValueAtTime(160, tBoom + 0.32);
        zapFlt.type = 'bandpass';
        zapFlt.frequency.setValueAtTime(2100, tBoom);
        zapFlt.frequency.exponentialRampToValueAtTime(380, tBoom + 0.32);
        zapFlt.Q.value = 2.2;
        zapG.gain.setValueAtTime(0.001, tBoom);
        zapG.gain.linearRampToValueAtTime(0.36, tBoom + 0.008);
        zapG.gain.exponentialRampToValueAtTime(0.001, tBoom + 0.34);
        zap.connect(zapFlt); zapFlt.connect(zapG); zapG.connect(dest);
        zap.start(tBoom); zap.stop(tBoom + 0.36);

        // Layer 4: Crisp high-voltage crackle bursts
        const nBuf = this._getSfxNoiseBuffer();
        if (nBuf) {
          [0, 0.07, 0.15].forEach((off, idx) => {
            const nSrc = this.ctx.createBufferSource();
            nSrc.buffer = nBuf;
            const bp = this.ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.value = 3200 + idx * 700;
            bp.Q.value = 2.4;
            const ng = this.ctx.createGain();
            ng.gain.setValueAtTime(0.001, tBoom + off);
            ng.gain.linearRampToValueAtTime(0.30 - idx * 0.06, tBoom + off + 0.006);
            ng.gain.exponentialRampToValueAtTime(0.001, tBoom + off + 0.075);
            nSrc.connect(bp); bp.connect(ng); ng.connect(dest);
            nSrc.start(tBoom + off); nSrc.stop(tBoom + off + 0.085);
          });
        }
      } catch (e) {}
    }

    // 4. 🛡️ DEMON RAM SHIELD — Curved Neon Barricade Power-Up Slam + Plasma Hum + Lock-In Chime
    skillShield(pan = 0, volScale = 1.0) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const dest = this._createSpatialDest(pan, volScale);
        if (!dest) return;

        // Layer 1: Heavy neon barricade slam transient
        const slam = this.ctx.createOscillator();
        const slamG = this.ctx.createGain();
        slam.type = 'triangle';
        slam.frequency.setValueAtTime(190, now);
        slam.frequency.exponentialRampToValueAtTime(48, now + 0.16);
        slamG.gain.setValueAtTime(0.001, now);
        slamG.gain.linearRampToValueAtTime(0.46, now + 0.008);
        slamG.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        slam.connect(slamG); slamG.connect(dest);
        slam.start(now); slam.stop(now + 0.20);

        // Layer 2: Resonant plasma energy barrier sweep
        const roar = this.ctx.createOscillator();
        const roarFlt = this.ctx.createBiquadFilter();
        const roarG = this.ctx.createGain();
        roar.type = 'sawtooth';
        roar.frequency.setValueAtTime(115, now);
        roar.frequency.exponentialRampToValueAtTime(245, now + 0.22);
        roar.frequency.exponentialRampToValueAtTime(165, now + 0.54);
        roarFlt.type = 'lowpass';
        roarFlt.Q.value = 3.2;
        roarFlt.frequency.setValueAtTime(340, now);
        roarFlt.frequency.exponentialRampToValueAtTime(2400, now + 0.22);
        roarFlt.frequency.exponentialRampToValueAtTime(680, now + 0.54);
        roarG.gain.setValueAtTime(0.001, now);
        roarG.gain.linearRampToValueAtTime(0.36, now + 0.025);
        roarG.gain.setValueAtTime(0.28, now + 0.30);
        roarG.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
        roar.connect(roarFlt); roarFlt.connect(roarG); roarG.connect(dest);
        roar.start(now); roar.stop(now + 0.60);

        // Layer 3: Crispy bright neon shield lock-in chord
        [523.25, 783.99, 1046.5].forEach((freq, idx) => {
          const off = 0.02 + idx * 0.038;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + off);
          osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + off + 0.30);
          g.gain.setValueAtTime(0.001, now + off);
          g.gain.linearRampToValueAtTime(0.26, now + off + 0.015);
          g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.40);
          osc.connect(g); g.connect(dest);
          osc.start(now + off); osc.stop(now + off + 0.42);
        });
      } catch (e) {}
    }

    // 5. ❄️ CRYO FREEZE — Crisp glass-ice shatter chimes + arctic wind blast
    skillFreeze(pan = 0, volScale = 1.0) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const dest = this._createSpatialDest(pan, volScale);
        if (!dest) return;

        // Layer 1: High-frequency arctic frost wind blast
        const nBuf = this._getSfxNoiseBuffer();
        if (nBuf) {
          const nSrc = this.ctx.createBufferSource();
          nSrc.buffer = nBuf;
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.Q.value = 1.6;
          bp.frequency.setValueAtTime(4800, now);
          bp.frequency.exponentialRampToValueAtTime(1150, now + 0.44);
          const ng = this.ctx.createGain();
          ng.gain.setValueAtTime(0.001, now);
          ng.gain.linearRampToValueAtTime(0.32, now + 0.02);
          ng.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
          nSrc.connect(bp); bp.connect(ng); ng.connect(dest);
          nSrc.start(now); nSrc.stop(now + 0.48);
        }

        // Layer 2: Sparkling crystalline ice-shatter chimes (high harmonic bells)
        [1760, 2349, 3136, 4186, 2793].forEach((freq, idx) => {
          const off = idx * 0.032;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(freq, now + off);
          osc.frequency.exponentialRampToValueAtTime(freq * 0.88, now + off + 0.34);
          g.gain.setValueAtTime(0.001, now + off);
          g.gain.linearRampToValueAtTime(0.24, now + off + 0.008);
          g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.38);
          osc.connect(g); g.connect(dest);
          osc.start(now + off); osc.stop(now + off + 0.40);
        });
      } catch (e) {}
    }

    // 6. 🚀 NOVA WING SKY BOOST — Afterburner ignition pop + supersonic whoosh + turbine rise
    skillSkyBoost(pan = 0, volScale = 1.0) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const dest = this._createSpatialDest(pan, volScale);
        if (!dest) return;

        // Layer 1: Crisp jet afterburner ignition pop
        const pop = this.ctx.createOscillator();
        const popG = this.ctx.createGain();
        pop.type = 'sine';
        pop.frequency.setValueAtTime(280, now);
        pop.frequency.exponentialRampToValueAtTime(52, now + 0.11);
        popG.gain.setValueAtTime(0.001, now);
        popG.gain.linearRampToValueAtTime(0.46, now + 0.006);
        popG.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        pop.connect(popG); popG.connect(dest);
        pop.start(now); pop.stop(now + 0.14);

        // Layer 2: Dual-harmonic ascending jet turbine spool
        const jet = this.ctx.createOscillator();
        const jet2 = this.ctx.createOscillator();
        const jetFlt = this.ctx.createBiquadFilter();
        const jetG = this.ctx.createGain();
        jet.type = 'sawtooth';
        jet2.type = 'triangle';
        jet.frequency.setValueAtTime(220, now + 0.02);
        jet.frequency.exponentialRampToValueAtTime(1480, now + 0.58);
        jet2.frequency.setValueAtTime(440, now + 0.02);
        jet2.frequency.exponentialRampToValueAtTime(2220, now + 0.58);
        jetFlt.type = 'lowpass';
        jetFlt.frequency.setValueAtTime(1100, now + 0.02);
        jetFlt.frequency.exponentialRampToValueAtTime(3800, now + 0.58);
        jetG.gain.setValueAtTime(0.001, now + 0.02);
        jetG.gain.linearRampToValueAtTime(0.28, now + 0.08);
        jetG.gain.exponentialRampToValueAtTime(0.001, now + 0.66);
        jet.connect(jetFlt); jet2.connect(jetFlt);
        jetFlt.connect(jetG); jetG.connect(dest);
        jet.start(now + 0.02); jet2.start(now + 0.02);
        jet.stop(now + 0.68); jet2.stop(now + 0.68);

        // Layer 3: Supersonic air-cutting takeoff whoosh
        const nBuf = this._getSfxNoiseBuffer();
        if (nBuf) {
          const nSrc = this.ctx.createBufferSource();
          nSrc.buffer = nBuf;
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.Q.value = 1.1;
          bp.frequency.setValueAtTime(520, now + 0.02);
          bp.frequency.exponentialRampToValueAtTime(3200, now + 0.54);
          const ng = this.ctx.createGain();
          ng.gain.setValueAtTime(0.001, now + 0.02);
          ng.gain.linearRampToValueAtTime(0.38, now + 0.08);
          ng.gain.exponentialRampToValueAtTime(0.001, now + 0.66);
          nSrc.connect(bp); bp.connect(ng); ng.connect(dest);
          nSrc.start(now + 0.02); nSrc.stop(now + 0.68);
        }
      } catch (e) {}
    }

    playAbilitySFX(skillId, pan = 0, volScale = 1.0) {
      if (skillId === 'oil') this.skillOil(pan, volScale);
      else if (skillId === 'spikes') this.skillSpikes(pan, volScale);
      else if (skillId === 'emp') this.skillEmp(pan, volScale);
      else if (skillId === 'shield') this.skillShield(pan, volScale);
      else if (skillId === 'freeze') this.skillFreeze(pan, volScale);
      else if (skillId === 'skyboost') this.skillSkyBoost(pan, volScale);
    }
    countdown(go) { this.playTone(go ? 880 : 440, go ? 0.3 : 0.14, 'square', 0.21); }

    // Time Attack Checkpoint Cleared Chime (crisp uplifting arpeggio)
    checkpoint() {
      if (this.muted) return;
      this.init();
      const notes = [587.33, 880.0, 1174.66];
      notes.forEach((f, idx) => {
        setTimeout(() => {
          this.playTone(f, idx === 2 ? 0.24 : 0.12, 'triangle', idx === 2 ? 0.24 : 0.19);
        }, idx * 65);
      });
    }

    // Knockout & Time Attack Warning Tick-Tick (high clarity & boosted loudness over engine/BGM)
    timerTick(urgent = false) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      const playCrispTick = (freq, dur, vol, delaySec = 0, useSquare = false) => {
        try {
          const t0 = this.ctx.currentTime + delaySec;
          const out = this.getDryOutNode();

          // Primary punchy tick tone
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = useSquare ? 'square' : 'triangle';
          osc.frequency.setValueAtTime(freq, t0);
          osc.frequency.exponentialRampToValueAtTime(freq * 0.86, t0 + dur);
          g.gain.setValueAtTime(0.001, t0);
          g.gain.linearRampToValueAtTime(vol, t0 + 0.005);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
          osc.connect(g);
          g.connect(out);
          osc.start(t0);
          osc.stop(t0 + dur + 0.01);

          // Crisp upper harmonic click so the "tick" cuts cleanly through bike engine roar
          const clickOsc = this.ctx.createOscillator();
          const clickG = this.ctx.createGain();
          clickOsc.type = 'sine';
          clickOsc.frequency.setValueAtTime(freq * 2.0, t0);
          clickG.gain.setValueAtTime(0.001, t0);
          clickG.gain.linearRampToValueAtTime(vol * 0.48, t0 + 0.003);
          clickG.gain.exponentialRampToValueAtTime(0.001, t0 + Math.min(0.045, dur * 0.65));
          clickOsc.connect(clickG);
          clickG.connect(out);
          clickOsc.start(t0);
          clickOsc.stop(t0 + Math.min(0.055, dur * 0.75));
        } catch (e) {}
      };

      if (urgent) {
        // Urgent 3..1s: loud double tick-tick!
        playCrispTick(1220, 0.10, 0.56, 0, true);
        playCrispTick(1620, 0.085, 0.46, 0.085, false);
      } else {
        // 10..4s: strong, clear single tick
        playCrispTick(960, 0.085, 0.46, 0, false);
      }
    }

    // Time Attack Time-Up Buzzer
    timeUp() {
      if (this.muted) return;
      this.init();
      this.playTone(360, 0.26, 'sawtooth', 0.25, 220);
      setTimeout(() => this.playTone(230, 0.45, 'sawtooth', 0.28, 110), 210);
    }

    // Grand Championship Finish Finale SFX (Fireworks Salvo + Stadium Crowd Cheer + Victory Chord)
    // Audible to EVERY player on the track (Solo & Online MP), scaled by distance with audible floor
    playFinishFireworks(distMeters = 0) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      try {
        const ctxA = this.ctx;
        const now = ctxA.currentTime;
        const d = Math.max(0, Number(distMeters) || 0);
        // Smooth distance curve: 1.0 up close, softens naturally with distance, floor 0.36 everywhere
        const nearFactor = Math.exp(-d / 1800);
        const volScale = 0.36 + 0.64 * nearFactor;
        const airCutoff = 1600 + 5800 * nearFactor;
        const dryOut = this.getDryOutNode();
        const nBuf = this._getSfxNoiseBuffer();

        // 1. GRAND STADIUM CROWD CHEER SWELL (wide warm roar across both ears)
        if (nBuf) {
          [-0.55, 0.55].forEach((panSide, idx) => {
            const cheerSrc = ctxA.createBufferSource();
            cheerSrc.buffer = nBuf;
            cheerSrc.loop = true;

            const cheerFlt = ctxA.createBiquadFilter();
            cheerFlt.type = 'bandpass';
            cheerFlt.Q.value = 0.9;
            cheerFlt.frequency.setValueAtTime(760 + idx * 140, now);
            cheerFlt.frequency.linearRampToValueAtTime(1280 + idx * 160, now + 0.85);
            cheerFlt.frequency.exponentialRampToValueAtTime(640 + idx * 90, now + 3.25);

            const cheerG = ctxA.createGain();
            cheerG.gain.setValueAtTime(0.001, now);
            cheerG.gain.linearRampToValueAtTime(0.24 * volScale, now + 0.42);
            cheerG.gain.setValueAtTime(0.22 * volScale, now + 1.55);
            cheerG.gain.exponentialRampToValueAtTime(0.001, now + 3.35);

            const panner = this._createPanner();
            cheerSrc.connect(cheerFlt);
            cheerFlt.connect(cheerG);
            if (panner) {
              panner.pan.value = panSide;
              cheerG.connect(panner);
              panner.connect(dryOut);
            } else {
              cheerG.connect(dryOut);
            }
            cheerSrc.start(now);
            cheerSrc.stop(now + 3.4);
          });
        }

        // 2. EPIC CHAMPIONSHIP VICTORY BRASS/SYNTH CHORD (triumphant swell)
        [261.63, 392.00, 523.25, 659.25, 783.99].forEach((freq, idx) => {
          const tStart = now + 0.04 + idx * 0.055;
          const osc = ctxA.createOscillator();
          const flt = ctxA.createBiquadFilter();
          const g = ctxA.createGain();
          osc.type = idx < 2 ? 'sawtooth' : 'triangle';
          osc.frequency.setValueAtTime(freq, tStart);
          flt.type = 'lowpass';
          flt.frequency.setValueAtTime(Math.min(airCutoff, 2400), tStart);
          flt.frequency.exponentialRampToValueAtTime(920, tStart + 1.45);
          g.gain.setValueAtTime(0.001, tStart);
          g.gain.linearRampToValueAtTime((idx < 2 ? 0.075 : 0.095) * volScale, tStart + 0.09);
          g.gain.exponentialRampToValueAtTime(0.001, tStart + 1.55);
          osc.connect(flt); flt.connect(g); g.connect(dryOut);
          osc.start(tStart); osc.stop(tStart + 1.60);
        });

        // 3. 6 GRAND STAGGERED FIREWORK SALVOS (Left, Right & Center Finale)
        const bursts = [
          { delay: 0.00, pan: -0.68, scale: 1.05, launch: true },
          { delay: 0.24, pan:  0.68, scale: 1.00, launch: false },
          { delay: 0.56, pan: -0.32, scale: 1.10, launch: true },
          { delay: 0.90, pan:  0.38, scale: 1.04, launch: true },
          { delay: 1.32, pan: -0.52, scale: 1.08, launch: false },
          { delay: 1.72, pan:  0.12, scale: 1.18, launch: true }
        ];

        bursts.forEach(b => {
          const t0 = now + b.delay;
          const bVol = volScale * b.scale;

          const masterG = ctxA.createGain();
          masterG.gain.value = bVol;
          const panner = this._createPanner();
          if (panner) {
            panner.pan.value = b.pan;
            masterG.connect(panner);
            panner.connect(dryOut);
          } else {
            masterG.connect(dryOut);
          }

          if (b.launch) {
            const wh = ctxA.createOscillator();
            const whG = ctxA.createGain();
            wh.type = 'sine';
            wh.frequency.setValueAtTime(540, t0);
            wh.frequency.exponentialRampToValueAtTime(1520, t0 + 0.14);
            whG.gain.setValueAtTime(0.001, t0);
            whG.gain.linearRampToValueAtTime(0.12, t0 + 0.04);
            whG.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
            wh.connect(whG); whG.connect(masterG);
            wh.start(t0); wh.stop(t0 + 0.17);
          }

          const popT = b.launch ? (t0 + 0.13) : t0;

          // Deep Firework Sub-Boom
          const boom = ctxA.createOscillator();
          const boomG = ctxA.createGain();
          boom.type = 'sine';
          boom.frequency.setValueAtTime(155, popT);
          boom.frequency.exponentialRampToValueAtTime(36, popT + 0.38);
          boomG.gain.setValueAtTime(0.001, popT);
          boomG.gain.linearRampToValueAtTime(0.62, popT + 0.012);
          boomG.gain.exponentialRampToValueAtTime(0.001, popT + 0.42);
          boom.connect(boomG); boomG.connect(masterG);
          boom.start(popT); boom.stop(popT + 0.44);

          if (nBuf) {
            const burstSrc = ctxA.createBufferSource();
            burstSrc.buffer = nBuf;
            const burstFlt = ctxA.createBiquadFilter();
            burstFlt.type = 'lowpass';
            burstFlt.frequency.setValueAtTime(Math.min(airCutoff, 3500), popT);
            burstFlt.frequency.exponentialRampToValueAtTime(200, popT + 0.62);
            const burstG = ctxA.createGain();
            burstG.gain.setValueAtTime(0.001, popT);
            burstG.gain.linearRampToValueAtTime(0.75, popT + 0.014);
            burstG.gain.exponentialRampToValueAtTime(0.001, popT + 0.65);
            burstSrc.connect(burstFlt); burstFlt.connect(burstG); burstG.connect(masterG);
            burstSrc.start(popT); burstSrc.stop(popT + 0.68);

            // Sparkling Crackle Cluster Tail
            const crackleCount = 8;
            for (let c = 0; c < crackleCount; c++) {
              const ct = popT + 0.11 + c * 0.064 + (c % 2) * 0.016;
              const cSrc = ctxA.createBufferSource();
              cSrc.buffer = nBuf;
              const cFlt = ctxA.createBiquadFilter();
              cFlt.type = 'bandpass';
              cFlt.frequency.value = Math.min(airCutoff, 2300 + (c % 3) * 820);
              cFlt.Q.value = 1.5;
              const cG = ctxA.createGain();
              cG.gain.setValueAtTime(0.001, ct);
              cG.gain.linearRampToValueAtTime(0.28 * (1 - c / (crackleCount + 2)), ct + 0.006);
              cG.gain.exponentialRampToValueAtTime(0.001, ct + 0.058);
              cSrc.connect(cFlt); cFlt.connect(cG); cG.connect(masterG);
              cSrc.start(ct); cSrc.stop(ct + 0.068);
            }
          }
        });
      } catch (e) {}
    }

    // Subtle festive shimmer chime when 2nd/3rd/4th finisher updates the top banner
    playFinisherBadgeChime(rank = 2) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      const base = rank === 2 ? 659.25 : (rank === 3 ? 587.33 : 523.25);
      this.playTone(base, 0.12, 'triangle', 0.14);
      setTimeout(() => this.playTone(base * 1.25, 0.16, 'triangle', 0.13), 85);
    }

    finishFanfare() {
      this._playCustomOneShot('finish', () => {
        [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => setTimeout(() => this.playTone(n, 0.22, 'triangle', 0.24), i * 105));
      });
    }
  }

  BBR.sfx = new SoundEngine();

  BBR.updateAudioButtons = function () {
    const mIcon = BBR.sfx.musicEnabled ? '🎵' : '🔇';
    const sIcon = BBR.sfx.muted ? '🔕' : '🔊';
    ['btn-home-music', 'btn-hud-music'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = mIcon;
    });
    ['btn-home-sfx', 'btn-hud-sfx'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = sIcon;
    });
  };
})(window.BBR = window.BBR || {});
