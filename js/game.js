(function (BBR) {
  'use strict';

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  let cw = window.innerWidth;
  let ch = window.innerHeight;

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = window.innerWidth;
    ch = window.innerHeight;
    canvas.width = Math.floor(cw * dpr);
    canvas.height = Math.floor(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  function mulberry32(a) {
    return function () {
      let t = a += 0x6D2B79F5;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function formatTime(sec) {
    const safe = Math.max(0, Number(sec) || 0);
    const m = Math.floor(safe / 60);
    const s = Math.floor(safe % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function formatTimePrecise(sec) {
    const safe = Math.max(0, Number(sec) || 0);
    const m = Math.floor(safe / 60);
    const s = Math.floor(safe % 60);
    const tenths = Math.floor((safe * 10) % 10);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${tenths}`;
  }

  const st = {
    mode: 'classic',
    homeView: 'main',
    timeAttack: {
      timeLeft: 0,
      nextCpIdx: 0,
      checkpoints: [],
      cpBonusCoins: 0,
      lastTickSec: 99,
      timedOut: false,
      medal: null,
      isNewBest: false,
      bonusFlashTimer: 0
    },
    knockout: {
      round: 1,
      timeLeft: 40,
      roundDuration: 40,
      lastTickSec: 99,
      lastSyncAt: 0,
      elimOrder: [],
      winnerId: null,
      introActive: false,
      introLeft: 0,
      introPreview: null,
      introDoneCb: null
    },
    raceRunning: false,
    raceStarted: false,
    raceFinished: false,
    raceElapsed: 0,
    postFinishWaitTimer: 0,
    postFinishMinDelay: 0,
    allDoneFinishDelay: -1,
    racers: [],
    localRacer: null,
    spectateTargetId: null,
    trackItems: [],
    tunnels: [],
    constructionZones: [],
    dynamicHazards: [],
    trafficCars: [],
    particles: [],
    floatingTexts: [],
    finishCelebration: {
      triggered: false, winnerName: '', glowTimer: 0,
      fountainTimer: 0, fountainAcc: 0,
      burstsLeft: 0, nextBurstIn: 0,
      fireworks: [], glitter: [], fountains: [], confetti: [], rings: [],
      cornerSparks: [], cornerConfetti: []
    },
    finishOrder: [],
    finisherFlash: null,
    screenShake: 0,
    currentZoneIdx: 0,
    roadCoinsEarned: 0,
    kickHits: 0,
    lastMpSync: 0,
    lastAiMpSync: 0,
    lastSpatialAudioSync: 0,
    lastHudSync: 0,
    hudCache: {},
    countdownStartTimer: null,
    countdownInterval: null,
    rainState: { active: false, nextToggleTimer: 18, drops: [], thunderFlash: 0, nextThunderTimer: 4, thunderBolt: null },
    policeCar: {
      active: false, laneX: 0, z: 0, speed: 0,
      nextSpawnTimer: 22, chaseTimer: 0,
      stunTimer: 0, spinTimer: 0, punctureTimer: 0, freezeTimer: 0,
      strikes: 0
    }
  };
  BBR.state = st;

  const input = { left: false, right: false, nitro: false, kick: false, skill: false };

  // =========================================================================
  // 360° SHOWROOM STATE & INTERACTIVE ROTATION
  // =========================================================================
  const showroom = {
    open: false,
    bikeId: BBR.saveData.selectedBike,
    previewSkinId: null,
    angle: -0.45,
    vel: 0.004,
    dragging: false,
    lastX: 0,
    revTimer: 0
  };

  function updateShowroomEquipmentsUI() {
    const bikeObj = BBR.BIKE_STYLES.find(b => b.id === showroom.bikeId) || BBR.BIKE_STYLES[0];
    const skinId = showroom.previewSkinId || BBR.getEquippedSkinForBike(bikeObj.id);
    const skinObj = BBR.PAINT_SKINS.find(s => s.id === skinId) || BBR.PAINT_SKINS[0];

    const nameEl = document.getElementById('showroom-bike-name');
    const subEl = document.getElementById('showroom-bike-sub');
    const engEl = document.getElementById('showroom-engine-tag');
    if (nameEl) nameEl.textContent = bikeObj.fullName;
    if (subEl) subEl.textContent = `🎨 ${skinObj.name}`;
    if (engEl) engEl.textContent = `ENGINE: ${(bikeObj.engineLabel || bikeObj.engineProfile || 'standard').toUpperCase()}`;

    const u = BBR.saveData.upgrades;
    const spEl = document.getElementById('eq-speed');
    const niEl = document.getElementById('eq-nitro');
    const kiEl = document.getElementById('eq-kick');
    const skEl = document.getElementById('eq-skill');
    if (spEl) spEl.textContent = `Lv.${u.speed}/5`;
    if (niEl) niEl.textContent = `Lv.${u.nitro}/5`;
    if (kiEl) kiEl.textContent = `Lv.${u.kick}/5`;
    if (skEl) skEl.textContent = bikeObj.skill ? `${bikeObj.skill.icon} ${bikeObj.skill.id.toUpperCase()}` : 'NONE';
    const eqSkillBtn = document.getElementById('btn-showroom-eq-skill');
    const eqSkillHdr = document.getElementById('eq-skill-hdr');
    if (eqSkillBtn) {
      if (bikeObj.skill) {
        eqSkillBtn.className = 'btn-arcade rounded-xl bg-purple-950/75 border border-fuchsia-400/75 py-1.5 px-1 text-center transition-all shadow-md shadow-fuchsia-500/20 cursor-pointer';
        if (eqSkillHdr) eqSkillHdr.textContent = '▶ PREVIEW';
      } else {
        eqSkillBtn.className = 'rounded-xl bg-slate-900/90 border border-slate-700/70 py-1.5 px-1 text-center opacity-70 cursor-default';
        if (eqSkillHdr) eqSkillHdr.textContent = '✨ SKILL';
      }
    }
  }

  function renderShowroomFrame(dt, now) {
    if (!showroom.open) return;
    const sc = document.getElementById('showroom-canvas');
    if (!sc) return;
    if (showroom.revTimer > 0) showroom.revTimer = Math.max(0, showroom.revTimer - dt);

    const skinId = showroom.previewSkinId || BBR.getEquippedSkinForBike(showroom.bikeId);
    if (BBR.showroom3D && BBR.showroom3D.render(sc, showroom.bikeId, skinId, showroom.revTimer, dt, now)) {
      return;
    }

    // Offline 2D Fallback
    const rect = sc.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const tw = Math.floor(rect.width * dpr);
    const th = Math.floor(rect.height * dpr);
    if (sc.width !== tw || sc.height !== th) { sc.width = tw; sc.height = th; }
    const sctx = sc.getContext('2d');
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!showroom.dragging) {
      showroom.angle += showroom.vel;
      showroom.vel += (0.005 - showroom.vel) * Math.min(1, 2.5 * dt);
    }
    BBR.renderShowroomStage(sctx, rect.width, rect.height, showroom.bikeId, skinId, showroom.angle, showroom.revTimer, now);
  }

  // =========================================================================
  // LIVE SKILL PREVIEW POPUP (MINI-HIGHWAY DEMO + REAL SKILL SFX)
  // =========================================================================
  const SKILL_PREVIEW_TIPS = {
    oil:      '💡 Pro Tip: Drop it right when a rival or Police Cruiser is tailgating behind you for +10🪙 bonus!',
    spikes:   '💡 Pro Tip: Punctures chasing rivals & Police cars for 3 seconds—great on narrow highway stretches!',
    emp:      '💡 Pro Tip: Fires a 360° electric shockwave that pushes & jams nearby rivals and Police cars!',
    shield:   '💡 Pro Tip: Activates a curved front neon barricade that smashes barricades, traffic & rivals! (Avoid Work Zones)',
    freeze:   '💡 Pro Tip: Blasts a cryo wave that freezes nearby rivals & Police in ice, slashing their speed!',
    skyboost: '💡 Pro Tip: Flies over walls, cars & hazards for 4s! Locked inside Dark Tunnels—auto-lands safely before entry.'
  };

  const skillPreview = {
    open: false,
    bikeId: null,
    skillId: null,
    t: 0,
    sfxPlayedForCycle: false,
    loopDur: 4.6,
    particles: [],
    lastPhase: ''
  };

  function openSkillPreview(bikeId) {
    const bike = BBR.BIKE_STYLES.find(b => b.id === bikeId);
    if (!bike || !bike.skill) return;
    skillPreview.open = true;
    skillPreview.bikeId = bike.id;
    skillPreview.skillId = bike.skill.id;
    skillPreview.t = 0;
    skillPreview.sfxPlayedForCycle = false;
    skillPreview.particles = [];
    skillPreview.lastPhase = '';

    const iconEl = document.getElementById('skill-preview-icon');
    const bikeEl = document.getElementById('skill-preview-bike');
    const tierEl = document.getElementById('skill-preview-tier');
    const titleEl = document.getElementById('skill-preview-title');
    const descEl = document.getElementById('skill-preview-desc');
    const tipEl = document.getElementById('skill-preview-tip');
    const phaseEl = document.getElementById('skill-preview-phase');

    if (iconEl) iconEl.textContent = bike.skill.icon;
    if (bikeEl) bikeEl.textContent = bike.fullName.toUpperCase();
    if (tierEl) {
      if (bike.tier === 'hyper') {
        tierEl.textContent = 'HYPER';
        tierEl.className = 'px-1.5 py-0.5 rounded-full text-[8px] font-arcade font-black bg-amber-500/25 text-amber-200 border border-amber-400/50';
      } else {
        tierEl.textContent = 'PRO';
        tierEl.className = 'px-1.5 py-0.5 rounded-full text-[8px] font-arcade font-black bg-fuchsia-500/25 text-fuchsia-200 border border-fuchsia-400/50';
      }
    }
    if (titleEl) titleEl.textContent = bike.skill.name;
    if (descEl) descEl.textContent = bike.skill.desc;
    if (tipEl) tipEl.textContent = SKILL_PREVIEW_TIPS[bike.skill.id] || '💡 Activate during a race with SKILL button (E / Shift).';
    if (phaseEl) phaseEl.textContent = 'READY...';

    const modal = document.getElementById('screen-skill-preview');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
    BBR.sfx.pickup();
  }

  function closeSkillPreview() {
    if (!skillPreview.open) return;
    skillPreview.open = false;
    const modal = document.getElementById('screen-skill-preview');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  }

  function replaySkillPreview() {
    if (!skillPreview.open) return;
    skillPreview.t = 0;
    skillPreview.sfxPlayedForCycle = false;
    skillPreview.particles = [];
    skillPreview.lastPhase = '';
  }

  function spawnPreviewSparks(px, py, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 115;
      skillPreview.particles.push({
        x: px, y: py,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color,
        size: 2.0 + Math.random() * 2.5,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8
      });
    }
  }

  function renderSkillPreviewFrame(dt, now) {
    if (!skillPreview.open) return;
    const pc = document.getElementById('skill-preview-canvas');
    if (!pc || !BBR.drawSuperbike) return;

    const rect = pc.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const tw = Math.floor(rect.width * dpr);
    const th = Math.floor(rect.height * dpr);
    if (pc.width !== tw || pc.height !== th) { pc.width = tw; pc.height = th; }
    const pctx = pc.getContext('2d');
    pctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = rect.width;
    const h = rect.height;
    const prevT = skillPreview.t;
    skillPreview.t += dt;
    if (skillPreview.t >= skillPreview.loopDur) {
      skillPreview.t = 0;
      skillPreview.particles = [];
    }
    const t = skillPreview.t;
    const skId = skillPreview.skillId;

    // Trigger authentic skill SFX once when skill activates on open or Replay
    if (t >= 0.75 && prevT < 0.75 && !skillPreview.sfxPlayedForCycle) {
      skillPreview.sfxPlayedForCycle = true;
      if (BBR.sfx && typeof BBR.sfx.playAbilitySFX === 'function') {
        BBR.sfx.playAbilitySFX(skId, 0, 0.9);
      }
    }

    // 1. Background & Mini Neon Highway
    pctx.fillStyle = '#070b1a';
    pctx.fillRect(0, 0, w, h);

    const roadW = Math.min(w * 0.74, 240);
    const roadLeft = (w - roadW) / 2;
    const cx = w / 2;
    const roadSpeed = (skId === 'skyboost' && t >= 0.75 && t <= 3.7) ? 310 : 210;
    const scrollOff = (now * 0.001 * roadSpeed);

    // Side neon edge glow
    pctx.fillStyle = '#0f172a';
    pctx.fillRect(roadLeft, 0, roadW, h);

    // Scrolling curbs
    const curbH = 26;
    const curbOff = scrollOff % (curbH * 2);
    for (let y = -curbH * 2; y < h + curbH * 2; y += curbH) {
      const isAlt = Math.floor((y - curbOff) / curbH) % 2 === 0;
      pctx.fillStyle = isAlt ? '#ec4899' : '#f8fafc';
      pctx.fillRect(roadLeft - 7, y + (curbOff % curbH), 7, curbH);
      pctx.fillRect(roadLeft + roadW, y + (curbOff % curbH), 7, curbH);
    }

    // Scrolling dashed lane lines
    pctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    pctx.lineWidth = 2.2;
    pctx.setLineDash([20, 20]);
    pctx.lineDashOffset = -scrollOff;
    [-0.33, 0.33].forEach(lx => {
      const x = cx + lx * (roadW * 0.5);
      pctx.beginPath(); pctx.moveTo(x, 0); pctx.lineTo(x, h); pctx.stroke();
    });
    pctx.setLineDash([]);

    const skinId = (showroom.open && showroom.bikeId === skillPreview.bikeId && showroom.previewSkinId)
      ? showroom.previewSkinId
      : BBR.getEquippedSkinForBike(skillPreview.bikeId);

    const hero = {
      bike: skillPreview.bikeId,
      skin: skinId,
      name: 'YOU',
      isLocal: true,
      speed: 72,
      nitroActive: false,
      crashed: false,
      busted: false,
      invincibleTimer: 0,
      shieldTimer: 0,
      empRingTimer: 0,
      cryoRingTimer: 0,
      freezeTimer: 0,
      flyAlt: 0,
      attackTimer: 0,
      leanAngle: 0
    };

    const rival = {
      bike: skillPreview.bikeId === 'crimson' ? 'cyber' : 'crimson',
      skin: 'stock',
      name: 'RIVAL',
      isLocal: false,
      speed: 65,
      nitroActive: false,
      crashed: false,
      busted: false,
      invincibleTimer: 0,
      shieldTimer: 0,
      empRingTimer: 0,
      cryoRingTimer: 0,
      freezeTimer: 0,
      flyAlt: 0,
      attackTimer: 0,
      leanAngle: 0
    };

    let heroX = cx;
    let heroY = h * 0.62;
    let rivalX = cx + roadW * 0.24;
    let rivalY = h * 0.60;
    let showRival = true;
    let phaseText = 'READY...';
    let floatMsg = null;

    // 2. Per-Skill Choreographed Animation
    if (skId === 'oil') {
      heroX = cx;
      heroY = h * 0.44;
      const dropT = t - 0.75;
      const hitT = t - 1.55;
      if (dropT < 0) {
        rivalX = cx + Math.sin(t * 3) * 4;
        rivalY = h * 0.80 - t * 6;
        phaseText = 'RIVAL CHASING...';
      } else {
        phaseText = hitT < 0 ? '🛢️ OIL DROPPED!' : '💥 RIVAL SLIPPED!';
        // Draw Oil Slick sliding down from hero toward rival
        const oilY = heroY + 28 + dropT * 92;
        if (oilY < h + 30) {
          pctx.save();
          pctx.translate(cx, oilY);
          pctx.fillStyle = 'rgba(15, 10, 30, 0.94)';
          pctx.beginPath(); pctx.ellipse(0, 0, 22, 13, 0, 0, Math.PI * 2); pctx.fill();
          pctx.strokeStyle = '#c084fc'; pctx.lineWidth = 2; pctx.stroke();
          pctx.restore();
        }
        if (hitT < 0) {
          rivalX = cx;
          rivalY = h * 0.75 - dropT * 10;
        } else {
          if (prevT < 1.55) spawnPreviewSparks(cx, h * 0.72, '#c084fc', 14);
          rivalX = cx + Math.sin(hitT * 18) * Math.min(28, hitT * 42);
          rivalY = h * 0.72 + hitT * 38;
          rival.leanAngle = Math.cos(hitT * 18) * 0.28;
          floatMsg = { text: 'SLIP! +10🪙', x: rivalX, y: rivalY - 34, col: '#c084fc' };
        }
      }

    } else if (skId === 'spikes') {
      heroX = cx;
      heroY = h * 0.44;
      const dropT = t - 0.75;
      const hitT = t - 1.55;
      if (dropT < 0) {
        rivalX = cx;
        rivalY = h * 0.80 - t * 6;
        phaseText = 'RIVAL CHASING...';
      } else {
        phaseText = hitT < 0 ? '⚙️ SPIKES DEPLOYED!' : '💥 RIVAL PUNCTURED!';
        const spkY = heroY + 28 + dropT * 92;
        if (spkY < h + 30) {
          pctx.save();
          pctx.translate(cx, spkY);
          pctx.fillStyle = '#f97316'; pctx.shadowColor = '#f97316'; pctx.shadowBlur = 10;
          for (let sx = -18; sx <= 18; sx += 9) {
            pctx.beginPath(); pctx.moveTo(sx - 3.5, 5); pctx.lineTo(sx, -7); pctx.lineTo(sx + 3.5, 5); pctx.closePath(); pctx.fill();
          }
          pctx.restore();
        }
        if (hitT < 0) {
          rivalX = cx;
          rivalY = h * 0.75 - dropT * 10;
        } else {
          if (prevT < 1.55) spawnPreviewSparks(cx, h * 0.72, '#f97316', 18);
          rivalX = cx + Math.sin(hitT * 26) * 5;
          rivalY = h * 0.72 + hitT * 46;
          floatMsg = { text: 'PUNCTURED! +10🪙', x: rivalX, y: rivalY - 34, col: '#fb923c' };
        }
      }

    } else if (skId === 'emp') {
      heroX = cx - roadW * 0.14;
      heroY = h * 0.58;
      const blastT = t - 0.75;
      if (blastT < 0) {
        rivalX = cx + roadW * 0.16;
        rivalY = h * 0.54;
        phaseText = 'RIVAL NEARBY...';
      } else {
        phaseText = '⚡ EMP SHOCKWAVE!';
        if (blastT < 0.6) hero.empRingTimer = 0.6 - blastT;
        if (prevT < 0.88 && t >= 0.88) spawnPreviewSparks(cx + roadW * 0.18, h * 0.54, '#00f5ff', 18);
        const push = Math.min(1, Math.max(0, (blastT - 0.1) * 2.4));
        rivalX = cx + roadW * (0.16 + push * 0.24);
        rivalY = h * 0.54 + Math.max(0, blastT - 0.1) * 34;
        rival.leanAngle = push < 0.6 ? 0.22 : 0;
        if (blastT > 0.12) {
          floatMsg = { text: '⚡ EMP JAMMED!', x: rivalX, y: rivalY - 36, col: '#22d3ee' };
        }
      }

    } else if (skId === 'shield') {
      heroX = cx;
      heroY = h * 0.64;
      const shT = t - 0.75;
      if (shT >= 0 && shT < 3.4) {
        // Uses exact new Curved Front Neon Yellow Barricade from render.js!
        hero.shieldTimer = Math.max(0.05, 3.4 - shT);
        hero.nitroActive = shT > 0.2 && shT < 2.8;
      }
      // Barricade wall approaching in front of hero
      const wallHitAt = 1.65;
      const wallY = h * 0.10 + (t / wallHitAt) * (heroY - 36 - h * 0.10);
      if (t < wallHitAt) {
        pctx.save();
        pctx.translate(cx, wallY);
        pctx.fillStyle = '#475569'; pctx.beginPath(); pctx.roundRect(-24, -10, 48, 18, 3); pctx.fill();
        pctx.fillStyle = '#f8fafc'; pctx.fillRect(-22, -8, 44, 14);
        pctx.fillStyle = '#dc2626';
        for (let sx = -20; sx < 20; sx += 12) pctx.fillRect(sx, -8, 6, 14);
        pctx.restore();
      } else if (prevT < wallHitAt) {
        spawnPreviewSparks(cx, heroY - 38, '#fde047', 22);
      }

      // Rival bike ahead gets rammed aside at t = 2.45
      const ramAt = 2.45;
      if (t < 1.3) {
        showRival = false;
      } else if (t < ramAt) {
        rivalX = cx + 6;
        rivalY = -20 + ((t - 1.3) / (ramAt - 1.3)) * (heroY - 38 + 20);
      } else {
        if (prevT < ramAt) spawnPreviewSparks(cx + 8, heroY - 36, '#fbbf24', 24);
        const dtRam = t - ramAt;
        rivalX = cx + 8 + dtRam * 95;
        rivalY = heroY - 36 + dtRam * 48;
        rival.crashed = true;
        floatMsg = { text: '🛡️ SHIELD SMASH!', x: cx, y: heroY - 58, col: '#fde047' };
      }
      if (shT < 0) phaseText = 'OBSTACLE AHEAD...';
      else if (t < wallHitAt) phaseText = '🛡️ BARRICADE ACTIVE!';
      else if (t < ramAt) phaseText = '💥 WALL SMASHED!';
      else phaseText = '🛡️ RIVAL RAMMED!';

    } else if (skId === 'freeze') {
      heroX = cx - roadW * 0.14;
      heroY = h * 0.56;
      const frT = t - 0.75;
      if (frT < 0) {
        rivalX = cx + roadW * 0.16;
        rivalY = h * 0.52;
        phaseText = 'RIVAL ALONGSIDE...';
      } else {
        phaseText = '❄️ CRYO FREEZE!';
        if (frT < 0.65) hero.cryoRingTimer = 0.65 - frT;
        if (prevT < 0.92 && t >= 0.92) spawnPreviewSparks(cx + roadW * 0.16, h * 0.52, '#7dd3fc', 18);
        rivalX = cx + roadW * 0.16;
        if (frT >= 0.15) {
          rival.freezeTimer = 2.5;
          rivalY = h * 0.52 + (frT - 0.15) * 44;
          floatMsg = { text: '❄️ FROZEN!', x: rivalX, y: rivalY - 38, col: '#7dd3fc' };
        } else {
          rivalY = h * 0.52;
        }
      }

    } else if (skId === 'skyboost') {
      showRival = false;
      heroX = cx;
      heroY = h * 0.64;
      const flyT = t - 0.75;
      if (flyT < 0) {
        phaseText = 'BARRICADE AHEAD...';
      } else if (flyT < 0.45) {
        hero.flyAlt = flyT / 0.45;
        hero.nitroActive = true;
        phaseText = '🚀 TAKING OFF!';
      } else if (flyT < 2.55) {
        hero.flyAlt = 1.0;
        hero.nitroActive = true;
        phaseText = '🚀 FLYING OVER HAZARDS!';
        floatMsg = { text: '🚀 SKY BOOST!', x: cx, y: heroY - 76, col: '#e879f9' };
      } else if (flyT < 3.05) {
        hero.flyAlt = Math.max(0, 1 - (flyT - 2.55) / 0.5);
        phaseText = '🛬 SMOOTH LANDING';
      } else {
        hero.flyAlt = 0;
        phaseText = '✓ CLEAR!';
      }

      // Draw Road Barricade Wall & Traffic Car passing safely underneath airborne bike!
      const wallY = -20 + ((t - 0.6) * 145);
      if (wallY > -30 && wallY < h + 40) {
        pctx.save();
        pctx.translate(cx, wallY);
        pctx.fillStyle = '#475569'; pctx.beginPath(); pctx.roundRect(-26, -10, 52, 18, 3); pctx.fill();
        pctx.fillStyle = '#f8fafc'; pctx.fillRect(-24, -8, 48, 14);
        pctx.fillStyle = '#dc2626';
        for (let sx = -22; sx < 22; sx += 12) pctx.fillRect(sx, -8, 6, 14);
        pctx.restore();
      }
      const carY = -60 + ((t - 1.45) * 145);
      if (carY > -40 && carY < h + 50) {
        pctx.save();
        pctx.translate(cx, carY);
        pctx.fillStyle = '#3b82f6'; pctx.beginPath(); pctx.roundRect(-15, -24, 30, 48, 8); pctx.fill();
        pctx.fillStyle = '#0f172a'; pctx.beginPath(); pctx.roundRect(-11, -12, 22, 24, 4); pctx.fill();
        pctx.fillStyle = '#fef08a'; pctx.fillRect(-11, -24, 6, 3); pctx.fillRect(5, -24, 6, 3);
        pctx.restore();
      }
    }

    // Update phase pill only when text changes
    if (skillPreview.lastPhase !== phaseText) {
      skillPreview.lastPhase = phaseText;
      const phEl = document.getElementById('skill-preview-phase');
      if (phEl) phEl.textContent = phaseText;
    }

    // Draw Rival then Hero (so airborne Hero or front shield stays crisp on top)
    if (showRival) {
      BBR.drawSuperbike(pctx, rivalX, rivalY, rival, now, 0.92, true);
    }
    BBR.drawSuperbike(pctx, heroX, heroY, hero, now, 0.96, true);

    // Draw Preview Sparks
    for (let i = skillPreview.particles.length - 1; i >= 0; i--) {
      const p = skillPreview.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) { skillPreview.particles.splice(i, 1); continue; }
      pctx.save();
      pctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      pctx.fillStyle = p.color;
      pctx.beginPath(); pctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); pctx.fill();
      pctx.restore();
    }

    // Floating Comic Callout inside preview
    if (floatMsg) {
      pctx.save();
      pctx.font = '900 12px Orbitron, sans-serif';
      pctx.textAlign = 'center';
      pctx.fillStyle = floatMsg.col;
      pctx.shadowColor = 'rgba(0,0,0,0.9)';
      pctx.shadowBlur = 6;
      pctx.fillText(floatMsg.text, floatMsg.x, floatMsg.y);
      pctx.restore();
    }
  }

  // =========================================================================
  // HOME & GARAGE UI (Clean Home Screen Current Bike Side-View Showcase)
  // =========================================================================
  function renderBikePicker() {
    const bike = BBR.BIKE_STYLES.find(b => b.id === BBR.saveData.selectedBike) || BBR.BIKE_STYLES[0];
    const stats = BBR.getPlayerStats(bike.id);
    const isPro = bike.tier !== 'starter';

    const lbl = document.getElementById('home-selected-bike-label');
    if (lbl) lbl.textContent = bike.fullName;

    const eng = document.getElementById('home-bike-engine-tag');
    if (eng) eng.textContent = `ENGINE: ${(bike.engineLabel || bike.engineProfile || 'standard').toUpperCase()}`;

    const tierBadge = document.getElementById('home-bike-tier-badge');
    if (tierBadge) {
      if (bike.tier === 'hyper') {
        tierBadge.textContent = 'HYPER';
        tierBadge.className = 'px-2 py-0.5 rounded-full text-[9px] font-arcade font-black bg-amber-500/25 text-amber-300 border border-amber-400/50';
      } else if (bike.tier === 'pro') {
        tierBadge.textContent = 'PRO';
        tierBadge.className = 'px-2 py-0.5 rounded-full text-[9px] font-arcade font-black bg-fuchsia-500/25 text-fuchsia-300 border border-fuchsia-400/50';
      } else {
        tierBadge.textContent = 'STARTER';
        tierBadge.className = 'px-2 py-0.5 rounded-full text-[9px] font-arcade font-black bg-emerald-500/20 text-emerald-300 border border-emerald-400/40';
      }
    }

    const spdPct = Math.round(stats.speedMul * 100);
    const nitPct = Math.round(stats.nitroMul * 100);
    const kckPct = Math.round(stats.kickMul * 100);
    const sEl = document.getElementById('home-stat-speed');
    const nEl = document.getElementById('home-stat-nitro');
    const kEl = document.getElementById('home-stat-kick');
    if (sEl) sEl.textContent = `${spdPct}%`;
    if (nEl) nEl.textContent = `${nitPct}%`;
    if (kEl) kEl.textContent = `${kckPct}%`;

    const sBar = document.getElementById('home-bar-speed');
    const nBar = document.getElementById('home-bar-nitro');
    const kBar = document.getElementById('home-bar-kick');
    if (sBar) sBar.style.width = `${Math.min(100, Math.round((spdPct / 160) * 100))}%`;
    if (nBar) nBar.style.width = `${Math.min(100, Math.round((nitPct / 170) * 100))}%`;
    if (kBar) kBar.style.width = `${Math.min(100, Math.round((kckPct / 170) * 100))}%`;

    const skillBox = document.getElementById('home-bike-skill-box');
    if (skillBox) {
      if (isPro && bike.skill) {
        skillBox.className = 'rounded-xl px-3 py-2 bg-purple-950/60 border border-fuchsia-400/55 text-[11px] text-purple-100 flex items-center justify-between gap-2 cursor-pointer hover:border-amber-300/75 transition-colors';
        skillBox.innerHTML = `<span><strong class="text-amber-300">${bike.skill.icon} ${bike.skill.name}:</strong> ${bike.skill.desc}</span><span class="px-2 py-0.5 rounded-lg bg-fuchsia-500/25 border border-fuchsia-300/60 font-arcade text-[9px] font-black text-amber-200 shrink-0">▶ PREVIEW</span>`;
        skillBox.onclick = () => openSkillPreview(bike.id);
      } else {
        skillBox.className = 'rounded-xl px-3 py-2 bg-slate-900/85 border border-slate-700/75 text-[11px] text-slate-300';
        skillBox.textContent = 'Starter Superbike — Open 🏛️ SHOWROOM to unlock Pro & Hyper bikes!';
        skillBox.onclick = null;
      }
    }
    updateHomeHubMetadata();
  }

  function updateHomeHubMetadata() {
    const nameInput = document.getElementById('input-rider-name');
    const riderName = (nameInput && nameInput.value.trim().slice(0, 12)) || BBR.saveData.name || 'Rider';
    const bike = BBR.BIKE_STYLES.find(b => b.id === BBR.saveData.selectedBike) || BBR.BIKE_STYLES[0];
    const summaryText = `${riderName} • ${bike.fullName}`;
    const soloSum = document.getElementById('solo-hub-rider-summary');
    const mpSum = document.getElementById('mp-hub-rider-summary');
    if (soloSum) soloSum.textContent = summaryText;
    if (mpSum) mpSum.textContent = summaryText;

    const taData = BBR.saveData.timeAttack || { bestTime: null, bestMedal: null, clears: 0 };
    const bestEl = document.getElementById('ta-card-best-time');
    const medalEl = document.getElementById('ta-card-best-medal');
    if (bestEl) {
      bestEl.textContent = (typeof taData.bestTime === 'number' && taData.bestTime > 0)
        ? `BEST: ${formatTimePrecise(taData.bestTime)}`
        : 'BEST: --:--';
    }
    if (medalEl) {
      const medalsCfg = BBR.TIME_ATTACK_CONFIG && BBR.TIME_ATTACK_CONFIG.medals;
      const mObj = (taData.bestMedal && medalsCfg && medalsCfg[taData.bestMedal]) ? medalsCfg[taData.bestMedal] : null;
      medalEl.textContent = mObj ? `${mObj.icon} ${mObj.name} MEDAL` : '🎯 UNCLEARED';
    }
    const koWinsEl = document.getElementById('ko-card-wins');
    if (koWinsEl) {
      const koWins = (BBR.saveData.knockout && BBR.saveData.knockout.wins) ? BBR.saveData.knockout.wins : 0;
      koWinsEl.textContent = `👑 WINS: ${koWins}`;
    }
  }

  function setHomeView(view) {
    const valid = (view === 'solo' || view === 'multiplayer') ? view : 'main';
    st.homeView = valid;
    const map = {
      main: document.getElementById('home-view-main'),
      solo: document.getElementById('home-view-solo'),
      multiplayer: document.getElementById('home-view-multiplayer')
    };
    Object.keys(map).forEach(k => {
      const el = map[k];
      if (!el) return;
      if (k === valid) {
        el.classList.remove('hidden');
        el.classList.add('flex');
      } else {
        el.classList.add('hidden');
        el.classList.remove('flex');
      }
    });
    updateHomeHubMetadata();
  }

  function renderHomeSideViewFrame(now) {
    const homeEl = document.getElementById('screen-home');
    if (!homeEl || homeEl.classList.contains('hidden')) return;
    const hc = document.getElementById('home-sideview-canvas');
    if (!hc || !BBR.renderBikeSideView) return;
    const rect = hc.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const tw = Math.floor(rect.width * dpr);
    const th = Math.floor(rect.height * dpr);
    if (hc.width !== tw || hc.height !== th) { hc.width = tw; hc.height = th; }
    const hctx = hc.getContext('2d');
    hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const skinId = BBR.getEquippedSkinForBike(BBR.saveData.selectedBike);
    BBR.renderBikeSideView(hctx, rect.width, rect.height, BBR.saveData.selectedBike, skinId, now);
  }

  function openGarage(tab = 'bikes') {
    BBR.paintTargetBikeId = BBR.saveData.selectedBike;
    showroom.bikeId = BBR.saveData.selectedBike;
    showroom.previewSkinId = null;
    showroom.open = true;
    document.getElementById('screen-garage').classList.remove('hidden');
    document.getElementById('screen-garage').classList.add('flex');
    switchGarageTab(tab);
    updateShowroomEquipmentsUI();
  }

  function closeGarage() {
    closeSkillPreview();
    showroom.open = false;
    document.getElementById('screen-garage').classList.add('hidden');
    document.getElementById('screen-garage').classList.remove('flex');
    renderBikePicker();
    if (BBR.mp && BBR.mp.active && typeof BBR.syncLobbyProfile === 'function') {
      BBR.syncLobbyProfile();
    }
  }

  function switchGarageTab(tab) {
    document.querySelectorAll('.gtab-btn').forEach(b => {
      const isAct = b.dataset.gtab === tab;
      b.className = `gtab-btn py-2.5 rounded-xl font-arcade text-[10px] font-bold ${isAct ? 'bg-amber-400 text-slate-950' : 'text-slate-300'}`;
    });
    ['bikes', 'upgrades', 'skins', 'backup'].forEach(t => {
      const el = document.getElementById(`garage-tab-${t}`);
      if (t === tab) { el.classList.remove('hidden'); el.classList.add('flex'); }
      else { el.classList.add('hidden'); el.classList.remove('flex'); }
    });
    renderGarageContent();
  }

  function renderGarageContent() {
    BBR.persistSave();
    updateShowroomEquipmentsUI();

    // 1. Bikes Tab
    const bikeList = document.getElementById('garage-tab-bikes');
    bikeList.innerHTML = '';
    BBR.BIKE_STYLES.forEach(bike => {
      const unlocked = BBR.saveData.unlockedBikes.includes(bike.id);
      const selected = BBR.saveData.selectedBike === bike.id;
      const canAfford = BBR.saveData.coins >= bike.price;
      const isPro = bike.tier !== 'starter';
      const bikeSkinId = BBR.getEquippedSkinForBike(bike.id);

      const card = document.createElement('div');
      card.className = `rounded-2xl p-3 bg-slate-900/90 border flex flex-col gap-2 ${
        selected ? 'border-amber-400' : (isPro ? 'border-purple-500/45 pro-card-glow' : 'border-slate-700/80')
      }`;

      const topRow = document.createElement('div');
      topRow.className = 'flex items-center justify-between gap-2';

      const left = document.createElement('div');
      left.className = 'flex items-center gap-2.5 min-w-0';

      const prevWrap = document.createElement('div');
      prevWrap.className = 'w-12 h-12 rounded-xl shrink-0 flex items-center justify-center border border-white/20 bg-slate-950/85';
      prevWrap.appendChild(BBR.createBikePreviewCanvas(bike.id, bikeSkinId, 44));
      left.appendChild(prevWrap);

      const info = document.createElement('div');
      info.className = 'min-w-0';
      info.innerHTML = `
        <div class="flex items-center gap-1.5">
          <span class="font-arcade text-xs font-black text-white truncate">${bike.fullName}</span>
          ${isPro ? '<span class="px-1.5 py-0.5 rounded-md text-[8px] font-arcade font-black bg-fuchsia-500/25 text-fuchsia-300 border border-fuchsia-400/40">PRO</span>' : ''}
        </div>
        <div class="text-[11px] text-slate-400">SPD ${Math.round(bike.speedMul * 100)}% • NITRO ${Math.round(bike.nitroMul * 100)}% • KICK ${Math.round(bike.kickMul * 100)}%</div>
      `;
      left.appendChild(info);

      const actBtn = document.createElement('button');
      actBtn.type = 'button';
      actBtn.disabled = selected;
      actBtn.className = `btn-arcade px-3 py-1.5 rounded-xl font-arcade text-[10px] font-black shrink-0 ${
        selected ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
        : (unlocked ? 'bg-cyan-400 text-slate-950' : (canAfford ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-400 border border-slate-700'))
      }`;
      actBtn.textContent = selected ? 'EQUIPPED' : (unlocked ? 'SELECT' : `🪙 ${bike.price}`);
      actBtn.addEventListener('click', () => {
        if (unlocked) {
          BBR.saveData.selectedBike = bike.id;
          BBR.paintTargetBikeId = bike.id;
          showroom.bikeId = bike.id;
          BBR.sfx.pickup();
          renderGarageContent();
        } else if (BBR.saveData.coins >= bike.price) {
          BBR.saveData.coins -= bike.price;
          BBR.saveData.unlockedBikes.push(bike.id);
          BBR.saveData.selectedBike = bike.id;
          BBR.paintTargetBikeId = bike.id;
          showroom.bikeId = bike.id;
          BBR.sfx.finishFanfare();
          BBR.showToast(`Unlocked ${bike.fullName}!`, 'success');
          renderGarageContent();
        } else {
          BBR.showToast(`Need ${bike.price - BBR.saveData.coins} more 🪙!`, 'error');
        }
      });

      topRow.appendChild(left);
      topRow.appendChild(actBtn);
      card.appendChild(topRow);

      if (isPro) {
        const skillBox = document.createElement('button');
        skillBox.type = 'button';
        skillBox.className = 'btn-arcade w-full text-left text-[11px] text-purple-100 bg-purple-950/60 hover:bg-purple-900/70 border border-fuchsia-400/50 rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 transition-colors';
        skillBox.innerHTML = `
          <span class="leading-snug"><strong class="text-amber-300">${bike.skill.icon} ${bike.skill.name} (12s CD):</strong> ${bike.skill.desc}</span>
          <span class="px-2 py-1 rounded-lg bg-gradient-to-r from-fuchsia-500/35 to-amber-400/25 border border-fuchsia-300/60 font-arcade text-[9px] font-black text-amber-200 shrink-0">▶ PREVIEW</span>
        `;
        skillBox.addEventListener('click', (ev) => {
          ev.stopPropagation();
          showroom.bikeId = bike.id;
          showroom.previewSkinId = null;
          updateShowroomEquipmentsUI();
          openSkillPreview(bike.id);
        });
        card.appendChild(skillBox);
      }
      card.style.cursor = 'pointer';
      card.addEventListener('click', (ev) => {
        if (ev.target && ev.target.closest('button')) return;
        showroom.bikeId = bike.id;
        showroom.previewSkinId = null;
        updateShowroomEquipmentsUI();
        BBR.sfx.pickup();
      });
      bikeList.appendChild(card);
    });

    // 2. Upgrades Tab
    const upgList = document.getElementById('garage-tab-upgrades');
    upgList.innerHTML = '';
    BBR.UPGRADE_CONFIG.forEach(u => {
      const lv = BBR.saveData.upgrades[u.key];
      const isMax = lv >= 5;
      const cost = isMax ? 0 : u.costs[lv];
      const canAfford = BBR.saveData.coins >= cost;

      const card = document.createElement('div');
      card.className = 'rounded-2xl p-3.5 bg-slate-900/90 border border-slate-700/80 flex items-center justify-between gap-3';
      card.innerHTML = `
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-2">
            <span class="text-lg">${u.icon}</span>
            <span class="font-arcade text-xs font-black text-white">${u.name}</span>
            <span class="px-1.5 py-0.5 rounded-md bg-cyan-500/20 text-cyan-300 font-arcade text-[9px] font-bold">Lv.${lv}/5</span>
          </div>
          <div class="text-[11px] text-slate-400 mt-0.5">${u.desc}</div>
          <div class="flex gap-1 mt-2">
            ${[1,2,3,4,5].map(n => `<div class="h-1.5 flex-1 rounded-full ${n <= lv ? 'bg-amber-400' : 'bg-slate-700'}"></div>`).join('')}
          </div>
        </div>
      `;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = isMax;
      btn.className = `btn-arcade px-3 py-2 rounded-xl font-arcade text-[10px] font-black shrink-0 ${
        isMax ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40' : (canAfford ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-400 border border-slate-700')
      }`;
      btn.textContent = isMax ? 'MAXED' : `🪙 ${cost}`;
      btn.addEventListener('click', () => {
        if (!isMax && BBR.saveData.coins >= cost) {
          BBR.saveData.coins -= cost;
          BBR.saveData.upgrades[u.key] = lv + 1;
          BBR.sfx.pickup();
          BBR.showToast(`${u.name} upgraded to Lv.${lv + 1}!`, 'success');
          renderGarageContent();
        } else {
          BBR.showToast(`Need ${cost - BBR.saveData.coins} more 🪙!`, 'error');
        }
      });
      card.appendChild(btn);
      upgList.appendChild(card);
    });

    // 3. Per-Bike Paint Shop Tab
    const skinList = document.getElementById('garage-tab-skins');
    skinList.innerHTML = '';
    if (!BBR.saveData.unlockedBikes.includes(BBR.paintTargetBikeId)) BBR.paintTargetBikeId = BBR.saveData.selectedBike;
    const targetBikeObj = BBR.BIKE_STYLES.find(b => b.id === BBR.paintTargetBikeId) || BBR.BIKE_STYLES[0];
    const unlockedForBike = BBR.getUnlockedSkinsForBike(BBR.paintTargetBikeId);
    const equippedForBike = BBR.getEquippedSkinForBike(BBR.paintTargetBikeId);

    const paintHeader = document.createElement('div');
    paintHeader.className = 'rounded-2xl p-3 bg-cyan-950/40 border border-cyan-500/40 flex flex-col gap-2';
    paintHeader.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <div>
          <div class="text-[9px] font-arcade text-cyan-300">PER-BIKE PAINT SHOP</div>
          <div class="font-arcade text-xs font-black text-white">🎨 Painting: <span class="text-amber-300">${targetBikeObj.fullName}</span></div>
        </div>
        <span class="text-[10px] text-slate-300 bg-slate-900/80 px-2 py-1 rounded-lg border border-slate-700">Applies ONLY to this bike</span>
      </div>
    `;
    const switcher = document.createElement('div');
    switcher.className = 'flex gap-1.5 overflow-x-auto pb-0.5';
    BBR.saveData.unlockedBikes.forEach(bid => {
      const bObj = BBR.BIKE_STYLES.find(x => x.id === bid);
      if (!bObj) return;
      const isCur = bid === BBR.paintTargetBikeId;
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `px-2.5 py-1 rounded-xl font-arcade text-[10px] font-bold shrink-0 border ${
        isCur ? 'bg-amber-400 text-slate-950 border-amber-300' : 'bg-slate-900/90 text-slate-300 border-slate-700'
      }`;
      pill.textContent = bObj.name;
      pill.addEventListener('click', () => {
        BBR.paintTargetBikeId = bid;
        showroom.bikeId = bid;
        showroom.previewSkinId = null;
        BBR.sfx.pickup();
        renderGarageContent();
      });
      switcher.appendChild(pill);
    });
    paintHeader.appendChild(switcher);
    skinList.appendChild(paintHeader);

    BBR.PAINT_SKINS.forEach(skin => {
      const unlocked = unlockedForBike.includes(skin.id);
      const selected = equippedForBike === skin.id;
      const canAfford = BBR.saveData.coins >= skin.price;

      const card = document.createElement('div');
      card.className = `rounded-2xl p-3 bg-slate-900/90 border flex items-center justify-between gap-2.5 ${selected ? 'border-cyan-400' : 'border-slate-700/80'}`;

      const left = document.createElement('div');
      left.className = 'flex items-center gap-2.5';
      const prevWrap = document.createElement('div');
      prevWrap.className = 'w-11 h-11 rounded-xl flex items-center justify-center bg-slate-950/90 border border-white/15';
      prevWrap.appendChild(BBR.createBikePreviewCanvas(BBR.paintTargetBikeId, skin.id, 40));
      left.appendChild(prevWrap);

      const txt = document.createElement('div');
      txt.innerHTML = `
        <div class="font-arcade text-xs font-black text-white">${skin.name}</div>
        <div class="text-[11px] text-slate-400">${skin.prism ? 'Animated Prism Glow' : 'Custom Paint'} • For ${targetBikeObj.name}</div>
      `;
      left.appendChild(txt);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = selected;
      btn.className = `btn-arcade px-3 py-1.5 rounded-xl font-arcade text-[10px] font-black shrink-0 ${
        selected ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
        : (unlocked ? 'bg-cyan-400 text-slate-950' : (canAfford ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-400 border border-slate-700'))
      }`;
      btn.textContent = selected ? 'APPLIED' : (unlocked ? 'APPLY' : `🪙 ${skin.price}`);
      btn.addEventListener('click', () => {
        if (!BBR.saveData.bikeSkins[BBR.paintTargetBikeId]) {
          BBR.saveData.bikeSkins[BBR.paintTargetBikeId] = { unlocked: ['stock'], equipped: 'stock' };
        }
        if (unlocked) {
          BBR.saveData.bikeSkins[BBR.paintTargetBikeId].equipped = skin.id;
          showroom.bikeId = BBR.paintTargetBikeId;
          showroom.previewSkinId = null;
          BBR.sfx.pickup();
          renderGarageContent();
        } else if (BBR.saveData.coins >= skin.price) {
          BBR.saveData.coins -= skin.price;
          BBR.saveData.bikeSkins[BBR.paintTargetBikeId].unlocked.push(skin.id);
          BBR.saveData.bikeSkins[BBR.paintTargetBikeId].equipped = skin.id;
          showroom.bikeId = BBR.paintTargetBikeId;
          showroom.previewSkinId = null;
          BBR.sfx.finishFanfare();
          BBR.showToast(`Unlocked ${skin.name} for ${targetBikeObj.fullName}!`, 'success');
          renderGarageContent();
        } else {
          BBR.showToast(`Need ${skin.price - BBR.saveData.coins} more 🪙!`, 'error');
        }
      });

      card.style.cursor = 'pointer';
      card.addEventListener('click', (ev) => {
        if (ev.target && ev.target.closest('button')) return;
        showroom.bikeId = BBR.paintTargetBikeId;
        showroom.previewSkinId = skin.id;
        updateShowroomEquipmentsUI();
        BBR.sfx.pickup();
      });
      card.appendChild(left);
      card.appendChild(btn);
      skinList.appendChild(card);
    });

    // 4. Backup Tab
    try {
      document.getElementById('backup-export-text').value = btoa(unescape(encodeURIComponent(JSON.stringify(BBR.saveData))));
    } catch (e) {}
  }

  // =========================================================================
  // RAIN, POLICE CHASE (2-STRIKE BUSTED), SPECTATOR & EMOJIS
  // =========================================================================
  // Single shared AudioContext via BBR.sfx (no duplicate AudioContext, limiter-protected)
  let cachedThunderBuf = null;
  function getSharedSfxCtx() {
    if (!BBR.sfx || BBR.sfx.muted || BBR.sfx.sfxMuted) return null;
    if (typeof BBR.sfx.getContext === 'function') return BBR.sfx.getContext();
    return null;
  }

  function getThunderBuffer(ctxA, dur = 2.6) {
    const bufSize = Math.floor(ctxA.sampleRate * dur);
    if (cachedThunderBuf && cachedThunderBuf.sampleRate === ctxA.sampleRate && cachedThunderBuf.length === bufSize) {
      return cachedThunderBuf;
    }
    const buf = ctxA.createBuffer(1, bufSize, ctxA.sampleRate);
    const data = buf.getChannelData(0);
    // Rich soft-saturated brown-ish noise for loud, punchy thunder on speakers & headphones
    let lastOut = 0;
    for (let i = 0; i < bufSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.04 * white) / 1.04;
      data[i] = Math.tanh((lastOut * 4.2) + (white * 0.035)) * 0.96;
    }
    cachedThunderBuf = buf;
    return buf;
  }

  // Synthesized Realistic 3D Sweeping Thunderstorm Sound (shared ctx + master limiter)
  function playThunderSFX(startPan = -0.85) {
    const ctxA = getSharedSfxCtx();
    if (!ctxA) return;
    try {
      const nowA = ctxA.currentTime;
      const dur = 2.6;
      const buf = getThunderBuffer(ctxA, dur);
      const busOut = (typeof BBR.sfx.getDryOutNode === 'function') ? BBR.sfx.getDryOutNode() : ctxA.destination;

      // 3D Sweeping Stereo Panner (rolls smoothly Left -> Right or Right -> Left across sky)
      const panner = (typeof ctxA.createStereoPanner === 'function') ? ctxA.createStereoPanner() : null;
      const pStart = startPan < 0 ? -0.95 : 0.95;
      const pEnd = -pStart;
      if (panner) {
        panner.pan.setValueAtTime(pStart, nowA);
        panner.pan.linearRampToValueAtTime(pEnd, nowA + 1.45);
        panner.connect(busOut);
      }
      const outDest = panner || busOut;

      // Layer 1: Sharp Initial Lightning Crack (stronger mid-high presence)
      const crackSrc = ctxA.createBufferSource();
      crackSrc.buffer = buf;
      const crackFilter = ctxA.createBiquadFilter();
      crackFilter.type = 'bandpass';
      crackFilter.frequency.setValueAtTime(1250, nowA);
      crackFilter.frequency.exponentialRampToValueAtTime(260, nowA + 0.28);
      crackFilter.Q.value = 0.65;
      const crackGain = ctxA.createGain();
      crackGain.gain.setValueAtTime(0.001, nowA);
      crackGain.gain.linearRampToValueAtTime(1.45, nowA + 0.015);
      crackGain.gain.exponentialRampToValueAtTime(0.001, nowA + 0.40);
      crackSrc.connect(crackFilter);
      crackFilter.connect(crackGain);
      crackGain.connect(outDest);
      crackSrc.start(nowA);
      crackSrc.stop(nowA + 0.42);

      // Layer 2: Powerful Rolling Thunder Rumble (higher lowpass cutoff for clear phone/PC punch)
      const rumbleSrc = ctxA.createBufferSource();
      rumbleSrc.buffer = buf;
      const rumbleFilter = ctxA.createBiquadFilter();
      rumbleFilter.type = 'lowpass';
      rumbleFilter.frequency.setValueAtTime(420, nowA);
      rumbleFilter.frequency.exponentialRampToValueAtTime(95, nowA + 2.35);
      const rumbleGain = ctxA.createGain();
      rumbleGain.gain.setValueAtTime(0.001, nowA);
      rumbleGain.gain.linearRampToValueAtTime(1.55, nowA + 0.08);
      rumbleGain.gain.linearRampToValueAtTime(1.15, nowA + 0.85);
      rumbleGain.gain.linearRampToValueAtTime(1.35, nowA + 1.40);
      rumbleGain.gain.exponentialRampToValueAtTime(0.001, nowA + 2.58);
      rumbleSrc.connect(rumbleFilter);
      rumbleFilter.connect(rumbleGain);
      rumbleGain.connect(outDest);
      rumbleSrc.start(nowA);
      rumbleSrc.stop(nowA + dur);
    } catch (e) {}
  }

  function triggerThunderstormBolt() {
    st.rainState.thunderFlash = 1.0;
    const boltX = cw * (0.16 + Math.random() * 0.68);
    st.rainState.thunderBolt = {
      x: boltX,
      life: 0.32,
      maxLife: 0.32,
      seed: Math.random() * 100
    };
    st.screenShake = Math.max(st.screenShake, 7.5);
    // Start thunder on the side of the lightning bolt and roll to the opposite ear
    const startPan = (boltX / Math.max(1, cw) < 0.5) ? -0.92 : 0.92;
    playThunderSFX(startPan);
    if (navigator.vibrate) {
      try { navigator.vibrate([70, 45, 160]); } catch (e) {}
    }
  }

  // Distinct 3-Beep Warning Buzzer ("ট্যঁ-ট্যঁ-ট্যঁ") when Sky Boost is locked in Tunnel
  function playTunnelBlockedBuzzer() {
    const ctxA = getSharedSfxCtx();
    if (!ctxA) return;
    try {
      const nowA = ctxA.currentTime;
      const busOut = (typeof BBR.sfx.getOutNode === 'function') ? BBR.sfx.getOutNode() : ctxA.destination;
      [0, 0.13, 0.26].forEach(offset => {
        const osc = ctxA.createOscillator();
        const gain = ctxA.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(215, nowA + offset);
        osc.frequency.exponentialRampToValueAtTime(165, nowA + offset + 0.085);
        gain.gain.setValueAtTime(0.001, nowA + offset);
        gain.gain.linearRampToValueAtTime(0.28, nowA + offset + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, nowA + offset + 0.095);
        osc.connect(gain);
        gain.connect(busOut);
        osc.start(nowA + offset);
        osc.stop(nowA + offset + 0.10);
      });
    } catch (e) {}
  }

  function playCryoFreezeSFX(pan = 0, volScale = 1.0) {
    if (BBR.sfx && typeof BBR.sfx.skillFreeze === 'function') BBR.sfx.skillFreeze(pan, volScale);
  }

  function playSkyBoostSFX(pan = 0, volScale = 1.0) {
    if (BBR.sfx && typeof BBR.sfx.skillSkyBoost === 'function') BBR.sfx.skillSkyBoost(pan, volScale);
  }

  // =========================================================================
  // ABILITY SCREEN EDGE FLASH + RIVAL ABILITY POP-UP ALERT SYSTEM
  // =========================================================================
  const ABILITY_ALERT_META = {
    shield:   { icon: '🛡️', label: 'RAM SHIELD! AVOID!',  flashRgba: 'rgba(239, 68, 68, 0.72)',  glowRgba: 'rgba(251, 191, 36, 0.78)', border: '#fbbf24', text: '#fef08a', bg: 'rgba(127, 29, 29, 0.94)', duration: 3400, urgent: true },
    oil:      { icon: '🛢️', label: 'OIL SLICK DROPPED!',  flashRgba: 'rgba(192, 132, 252, 0.58)', glowRgba: 'rgba(168, 85, 247, 0.68)', border: '#c084fc', text: '#f3e8ff', bg: 'rgba(46, 16, 101, 0.92)', duration: 2400, urgent: false },
    spikes:   { icon: '⚙️', label: 'SPIKE STRIP!',        flashRgba: 'rgba(249, 115, 22, 0.62)',  glowRgba: 'rgba(251, 146, 60, 0.72)', border: '#fb923c', text: '#ffedd5', bg: 'rgba(67, 20, 7, 0.92)',   duration: 2400, urgent: false },
    emp:      { icon: '⚡', label: 'EMP SHOCKWAVE!',       flashRgba: 'rgba(0, 245, 255, 0.65)',   glowRgba: 'rgba(56, 189, 248, 0.75)', border: '#22d3ee', text: '#cffafe', bg: 'rgba(8, 51, 68, 0.92)',   duration: 2400, urgent: false },
    freeze:   { icon: '❄️', label: 'CRYO FREEZE!',        flashRgba: 'rgba(125, 211, 252, 0.68)', glowRgba: 'rgba(56, 189, 248, 0.75)', border: '#7dd3fc', text: '#e0f2fe', bg: 'rgba(12, 74, 110, 0.92)', duration: 2500, urgent: false },
    skyboost: { icon: '🚀', label: 'SKY BOOST!',          flashRgba: 'rgba(217, 70, 239, 0.58)',  glowRgba: 'rgba(251, 191, 36, 0.68)', border: '#e879f9', text: '#fae8ff', bg: 'rgba(74, 4, 78, 0.92)',   duration: 2400, urgent: false }
  };

  let abilityFlashEl = null;
  let abilityFlashTimer = null;
  let rivalAlertEl = null;
  let rivalAlertTimer = null;

  function ensureAbilityAlertOverlays() {
    if (!abilityFlashEl) {
      abilityFlashEl = document.createElement('div');
      abilityFlashEl.id = 'ability-flash-overlay';
      abilityFlashEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:24;opacity:0;transition:opacity 0.42s ease-out;';
      document.body.appendChild(abilityFlashEl);
    }
    if (!rivalAlertEl) {
      rivalAlertEl = document.createElement('div');
      rivalAlertEl.id = 'rival-ability-alert';
      rivalAlertEl.style.cssText = 'position:fixed;top:136px;left:50%;transform:translateX(-50%) translateY(-8px) scale(0.96);pointer-events:none;z-index:26;opacity:0;transition:opacity 0.22s ease, transform 0.22s ease;max-width:92vw;';
      document.body.appendChild(rivalAlertEl);
    }
  }

  function triggerAbilityScreenFlash(skillId, isRival = true) {
    const meta = ABILITY_ALERT_META[skillId];
    if (!meta) return;
    ensureAbilityAlertOverlays();
    if (abilityFlashTimer) clearTimeout(abilityFlashTimer);

    const spread = meta.urgent && isRival ? '74px' : (isRival ? '54px' : '38px');
    const inner = meta.urgent && isRival ? '26px' : '16px';
    abilityFlashEl.style.transition = 'none';
    abilityFlashEl.style.boxShadow = `inset 0 0 ${spread} ${meta.flashRgba}, inset 0 0 ${inner} ${meta.glowRgba}`;
    abilityFlashEl.style.opacity = isRival ? '1' : '0.68';
    void abilityFlashEl.offsetWidth;
    abilityFlashEl.style.transition = meta.urgent && isRival ? 'opacity 0.85s ease-out' : 'opacity 0.55s ease-out';
    abilityFlashTimer = setTimeout(() => {
      if (abilityFlashEl) abilityFlashEl.style.opacity = '0';
    }, meta.urgent && isRival ? 240 : 120);
  }

  function showRivalAbilityAlert(riderName, skillId, relLaneX = 0, relDz = 0) {
    const meta = ABILITY_ALERT_META[skillId];
    if (!meta) return;
    ensureAbilityAlertOverlays();
    triggerAbilityScreenFlash(skillId, true);

    const sideTag = relLaneX < -0.18 ? '◀ LEFT' : (relLaneX > 0.18 ? 'RIGHT ▶' : (relDz >= 0 ? '▲ AHEAD' : '▼ BEHIND'));
    const safeName = String(riderName || 'RIVAL').toUpperCase().slice(0, 14);
    const prefix = meta.urgent ? '⚠️ DANGER • ' : '';

    rivalAlertEl.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:16px;background:${meta.bg};border:2px solid ${meta.border};box-shadow:0 10px 28px rgba(0,0,0,0.72), 0 0 22px ${meta.glowRgba};backdrop-filter:blur(6px);">
        <span style="font-size:18px;line-height:1;">${meta.icon}</span>
        <span class="font-arcade" style="font-size:11px;font-weight:900;color:${meta.text};letter-spacing:0.03em;white-space:nowrap;">${prefix}${safeName}: ${meta.label}</span>
        <span class="font-arcade" style="font-size:9px;font-weight:900;color:#0f172a;background:${meta.border};padding:2px 6px;border-radius:8px;white-space:nowrap;">${sideTag}</span>
      </div>
    `;
    rivalAlertEl.style.opacity = '1';
    rivalAlertEl.style.transform = 'translateX(-50%) translateY(0) scale(1)';

    if (rivalAlertTimer) clearTimeout(rivalAlertTimer);
    rivalAlertTimer = setTimeout(() => {
      if (rivalAlertEl) {
        rivalAlertEl.style.opacity = '0';
        rivalAlertEl.style.transform = 'translateX(-50%) translateY(-8px) scale(0.96)';
      }
    }, meta.duration);
  }

  // =========================================================================
  // GRAND CHAMPIONSHIP ONE-BY-ONE FINISHER RIBBON BANNER (Non-Intrusive Top HUD)
  // =========================================================================
  const FINISHER_RANK_STYLES = {
    1: {
      topTag: '★ CHAMPION CROSSED FINISH ★',
      medal: '👑',
      rankTxt: '1ST',
      grad: 'linear-gradient(110deg, rgba(69,26,3,0.96) 0%, rgba(161,98,7,0.95) 38%, rgba(217,119,6,0.95) 62%, rgba(69,26,3,0.96) 100%)',
      border: '#fde047',
      accent: '#fbbf24',
      nameCol: '#fef9c3',
      tagCol: '#fde68a',
      glow: 'rgba(251, 191, 36, 0.85)',
      flare: 'linear-gradient(90deg, transparent 0%, #fef08a 50%, transparent 100%)'
    },
    2: {
      topTag: '★ PODIUM FINISHER ★',
      medal: '🥈',
      rankTxt: '2ND',
      grad: 'linear-gradient(110deg, rgba(8,47,73,0.96) 0%, rgba(3,105,161,0.94) 45%, rgba(14,116,144,0.94) 65%, rgba(8,47,73,0.96) 100%)',
      border: '#7dd3fc',
      accent: '#38bdf8',
      nameCol: '#f0f9ff',
      tagCol: '#bae6fd',
      glow: 'rgba(56, 189, 248, 0.82)',
      flare: 'linear-gradient(90deg, transparent 0%, #bae6fd 50%, transparent 100%)'
    },
    3: {
      topTag: '★ PODIUM FINISHER ★',
      medal: '🥉',
      rankTxt: '3RD',
      grad: 'linear-gradient(110deg, rgba(67,20,7,0.96) 0%, rgba(154,52,18,0.94) 45%, rgba(194,65,12,0.94) 65%, rgba(67,20,7,0.96) 100%)',
      border: '#fdba74',
      accent: '#fb923c',
      nameCol: '#fff7ed',
      tagCol: '#fed7aa',
      glow: 'rgba(251, 146, 60, 0.78)',
      flare: 'linear-gradient(90deg, transparent 0%, #fed7aa 50%, transparent 100%)'
    },
    4: {
      topTag: '★ RACE FINISHER ★',
      medal: '🏁',
      rankTxt: '4TH',
      grad: 'linear-gradient(110deg, rgba(46,16,101,0.96) 0%, rgba(107,33,168,0.94) 50%, rgba(46,16,101,0.96) 100%)',
      border: '#d8b4fe',
      accent: '#c084fc',
      nameCol: '#faf5ff',
      tagCol: '#e9d5ff',
      glow: 'rgba(192, 132, 252, 0.75)',
      flare: 'linear-gradient(90deg, transparent 0%, #e9d5ff 50%, transparent 100%)'
    }
  };

  let finisherBannerEl = null;
  let finisherStyleInjected = false;

  function ensureFinisherFlashOverlay() {
    if (!finisherStyleInjected) {
      const styleEl = document.createElement('style');
      styleEl.id = 'bbr-finisher-flash-style';
      styleEl.textContent = `
        @keyframes bbrRibbonPopIn {
          0%   { opacity: 0; transform: scale(0.76) translateY(-10px); filter: brightness(1.7); }
          55%  { opacity: 1; transform: scale(1.06) translateY(0); filter: brightness(1.22); }
          100% { opacity: 1; transform: scale(1) translateY(0); filter: brightness(1); }
        }
        @keyframes bbrRibbonGlow {
          0%, 100% { filter: drop-shadow(0 6px 14px rgba(0,0,0,0.72)) drop-shadow(0 0 10px var(--ff-glow)); }
          50%      { filter: drop-shadow(0 8px 18px rgba(0,0,0,0.82)) drop-shadow(0 0 22px var(--ff-glow)); }
        }
        @keyframes bbrRibbonSheen {
          0%   { transform: translateX(-140%) skewX(-26deg); }
          45%  { transform: translateX(260%) skewX(-26deg); }
          100% { transform: translateX(260%) skewX(-26deg); }
        }
        @keyframes bbrRibbonFlare {
          0%   { opacity: 0; transform: scaleX(0.2); }
          22%  { opacity: 1; transform: scaleX(1.12); }
          100% { opacity: 0; transform: scaleX(1.38); }
        }
        .bbr-champ-wrap {
          position: relative;
          display: inline-flex;
          flex-direction: column;
          align-items: center;
          animation: bbrRibbonPopIn 0.42s cubic-bezier(0.22, 1, 0.36, 1) forwards, bbrRibbonGlow 1.35s ease-in-out 0.42s infinite;
          will-change: transform, filter;
        }
        .bbr-champ-flare {
          position: absolute;
          left: -26px;
          right: -26px;
          top: 50%;
          height: 3px;
          margin-top: -1.5px;
          border-radius: 99px;
          pointer-events: none;
          animation: bbrRibbonFlare 0.65s ease-out forwards;
        }
        .bbr-champ-ribbon {
          position: relative;
          overflow: hidden;
          padding: 6px 24px 7px 24px;
          clip-path: polygon(14px 0%, 100% 0%, calc(100% - 14px) 100%, 0% 100%);
          -webkit-clip-path: polygon(14px 0%, 100% 0%, calc(100% - 14px) 100%, 0% 100%);
          border-top: 2px solid var(--ff-border);
          border-bottom: 2px solid var(--ff-border);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
        }
        .bbr-champ-sheen {
          position: absolute;
          inset: -12px auto -12px 0;
          width: 44%;
          background: linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.44) 50%, rgba(255,255,255,0) 100%);
          pointer-events: none;
          animation: bbrRibbonSheen 2.1s ease-in-out infinite;
        }
      `;
      document.head.appendChild(styleEl);
      finisherStyleInjected = true;
    }
    if (!finisherBannerEl) {
      finisherBannerEl = document.createElement('div');
      finisherBannerEl.id = 'finisher-flash-banner';
      finisherBannerEl.style.cssText = 'position:fixed;top:72px;left:50%;transform:translateX(-50%);pointer-events:none;z-index:25;opacity:0;transition:opacity 0.22s ease;max-width:94vw;';
      document.body.appendChild(finisherBannerEl);
    }
  }

  function showFinisherFlashBanner(rank, riderName) {
    ensureFinisherFlashOverlay();
    const rs = FINISHER_RANK_STYLES[rank] || FINISHER_RANK_STYLES[4];
    const safeName = String(riderName || 'RIDER').toUpperCase().slice(0, 14);

    // Clear & re-insert so entrance pop-in & light flare replay cleanly for every finisher
    finisherBannerEl.innerHTML = '';
    void finisherBannerEl.offsetWidth;
    finisherBannerEl.innerHTML = `
      <div class="bbr-champ-wrap" style="--ff-glow:${rs.glow};--ff-border:${rs.border};">
        <div class="bbr-champ-flare" style="background:${rs.flare};"></div>
        <div class="bbr-champ-ribbon" style="background:${rs.grad};">
          <div class="bbr-champ-sheen"></div>
          <div class="font-arcade" style="position:relative;z-index:2;text-align:center;font-size:8px;font-weight:900;letter-spacing:0.16em;color:${rs.tagCol};line-height:1.15;white-space:nowrap;">${rs.topTag}</div>
          <div style="position:relative;z-index:2;display:flex;align-items:center;justify-content:center;gap:8px;margin-top:2px;">
            <span style="font-size:16px;line-height:1;">${rs.medal}</span>
            <span class="font-arcade" style="font-size:12px;font-weight:900;color:#0f172a;background:${rs.accent};padding:1.5px 7px;border-radius:6px;letter-spacing:0.05em;white-space:nowrap;">${rs.rankTxt}</span>
            <span class="font-arcade" style="font-size:14px;font-weight:900;color:${rs.nameCol};letter-spacing:0.06em;text-shadow:0 2px 8px rgba(0,0,0,0.85);white-space:nowrap;">${safeName}</span>
          </div>
        </div>
      </div>
    `;
    finisherBannerEl.style.opacity = '1';
  }

  function clearFinisherFlashBanner() {
    st.finisherFlash = null;
    if (finisherBannerEl) {
      finisherBannerEl.style.opacity = '0';
      finisherBannerEl.innerHTML = '';
    }
  }

  function resetFinishCelebration() {
    st.finishCelebration = {
      triggered: false, winnerName: '', glowTimer: 0,
      fountainTimer: 0, fountainAcc: 0,
      burstsLeft: 0, nextBurstIn: 0,
      fireworks: [], glitter: [], fountains: [], confetti: [], rings: [],
      cornerSparks: [], cornerConfetti: []
    };
    st.finishOrder = [];
    clearFinisherFlashBanner();
  }

  function spawnScreenCornerCelebration(isGrand = true) {
    const fc = st.finishCelebration;
    const cols = ['#fbbf24', '#fef08a', '#00f5ff', '#ff3b5c', '#e879f9', '#34d399', '#ffffff'];
    // Launch subtle celebratory sparks & metallic confetti strictly from Top-Left & Top-Right corners (center road stays 100% clear)
    [0, 1].forEach(side => {
      const originX = side === 0 ? 10 : (cw - 10);
      const dirX = side === 0 ? 1 : -1;
      const sparkN = isGrand ? 16 : 8;
      for (let i = 0; i < sparkN; i++) {
        const ang = (side === 0 ? 0.15 : Math.PI - 0.15) + dirX * (Math.random() * 0.85);
        const spd = 95 + Math.random() * (isGrand ? 175 : 110);
        fc.cornerSparks.push({
          x: originX,
          y: 24 + Math.random() * 44,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd * 0.65 - 12,
          color: cols[i % cols.length],
          size: 2.2 + Math.random() * 2.2,
          life: 0.9 + Math.random() * 0.55,
          maxLife: 1.45
        });
      }
      const confN = isGrand ? 18 : 9;
      for (let i = 0; i < confN; i++) {
        fc.cornerConfetti.push({
          x: side === 0 ? (Math.random() * Math.min(130, cw * 0.24)) : (cw - Math.random() * Math.min(130, cw * 0.24)),
          y: -12 - Math.random() * 40,
          vx: dirX * (10 + Math.random() * 34),
          vy: 65 + Math.random() * 85,
          color: cols[Math.floor(Math.random() * cols.length)],
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 10,
          w: 6 + Math.random() * 4,
          h: 3 + Math.random() * 2.5,
          life: 2.0 + Math.random() * 1.4,
          maxLife: 3.4
        });
      }
    });
  }

  function spawnFinishFireworkBurst(laneBias = 0, zOffset = 8, isGrand = true) {
    const fc = st.finishCelebration;
    const palettes = [
      ['#fbbf24', '#fef08a', '#f97316'],
      ['#00f5ff', '#38bdf8', '#e0f2fe'],
      ['#ff3b5c', '#f472b6', '#fbbf24'],
      ['#a855f7', '#e879f9', '#fef08a'],
      ['#34d399', '#fef08a', '#00f5ff']
    ];
    const pal = palettes[Math.floor(Math.random() * palettes.length)];
    const centerLane = laneBias + (Math.random() - 0.5) * 0.22;
    const centerZ = BBR.RACE_DISTANCE + zOffset + (Math.random() * 16);

    // Double expanding glowing burst rings (outer + inner halo)
    fc.rings.push({
      laneX: centerLane, z: centerZ, rad: 8,
      maxRad: isGrand ? (78 + Math.random() * 30) : (46 + Math.random() * 16),
      color: pal[0], life: 0.65, maxLife: 0.65
    });
    if (isGrand) {
      fc.rings.push({
        laneX: centerLane, z: centerZ, rad: 4,
        maxRad: 44 + Math.random() * 16,
        color: '#ffffff', life: 0.42, maxLife: 0.42
      });
    }

    // Outer primary firework shell sparks (with secondary glitter burst flag on grand shells)
    const sparkCount = isGrand ? 36 : 16;
    for (let i = 0; i < sparkCount; i++) {
      const ang = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.16;
      const spd = (isGrand ? 62 : 34) + Math.random() * (isGrand ? 105 : 54);
      fc.fireworks.push({
        laneX: centerLane, z: centerZ, ox: 0, oy: 0,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 18,
        color: pal[i % pal.length],
        life: 0.95 + Math.random() * 0.60,
        maxLife: 1.55,
        size: (isGrand ? 2.8 : 2.2) + Math.random() * 2.2,
        willGlitter: isGrand && (i % 5 === 0)
      });
    }

    // Inner bright gold core burst for double-layer championship look
    if (isGrand) {
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const spd = 28 + Math.random() * 36;
        fc.fireworks.push({
          laneX: centerLane, z: centerZ, ox: 0, oy: 0,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 10,
          color: '#fef08a',
          life: 0.65 + Math.random() * 0.3,
          maxLife: 0.95,
          size: 2.3 + Math.random() * 1.4,
          willGlitter: false
        });
      }
    }

    // Dense metallic gold & rainbow confetti cannons
    const confColors = ['#fbbf24', '#fef08a', '#00f5ff', '#ff3b5c', '#a855f7', '#34d399', '#f8fafc', '#fb923c'];
    const confCount = isGrand ? 30 : 12;
    for (let i = 0; i < confCount; i++) {
      fc.confetti.push({
        laneX: centerLane + (Math.random() - 0.5) * 0.95,
        z: centerZ + (Math.random() - 0.5) * 10,
        ox: (Math.random() - 0.5) * 38,
        oy: -14 - Math.random() * 28,
        vx: (Math.random() - 0.5) * 86,
        vy: -48 - Math.random() * 64,
        color: confColors[Math.floor(Math.random() * confColors.length)],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 13,
        w: 5.5 + Math.random() * 4.5,
        h: 2.8 + Math.random() * 2.6,
        life: 1.8 + Math.random() * 1.2,
        maxLife: 3.0
      });
    }
  }

  function onRacerCrossedFinish(r) {
    if (!r || !r.id || st.finishOrder.includes(r.id)) return;
    st.finishOrder.push(r.id);
    const rank = st.finishOrder.length;

    // Update top-screen Grand Championship One-by-One Finisher Ribbon Banner
    st.finisherFlash = { rank, name: r.name, isLocal: !!r.isLocal, startedAt: performance.now() };
    showFinisherFlashBanner(rank, r.name);

    // Distance from local player / camera to finish line for distance-scaled fireworks & stadium cheer
    const refRacer = (st.localRacer && st.localRacer.busted && st.spectateTargetId)
      ? (st.racers.find(x => x.id === st.spectateTargetId) || st.localRacer)
      : st.localRacer;
    const distToFinish = refRacer ? Math.abs(BBR.RACE_DISTANCE - refRacer.dist) : 0;

    if (rank === 1 && !st.finishCelebration.triggered) {
      st.finishCelebration.triggered = true;
      st.finishCelebration.winnerName = r.name;
      st.finishCelebration.glowTimer = 8.5;
      st.finishCelebration.fountainTimer = 5.8;
      st.finishCelebration.fountainAcc = 0;
      st.finishCelebration.burstsLeft = 8;
      st.finishCelebration.nextBurstIn = 0.34;

      // Immediate triple grand firework bursts (Left, Right & Center Arch) + Screen Corner Celebration
      spawnFinishFireworkBurst(-0.68, 6, true);
      spawnFinishFireworkBurst(0.68, 10, true);
      spawnFinishFireworkBurst(0.0, 14, true);
      spawnScreenCornerCelebration(true);

      st.floatingTexts.push({
        text: `👑 CHAMPION: ${String(r.name || 'WINNER').toUpperCase()}!`,
        laneX: r.laneX * 0.35,
        z: BBR.RACE_DISTANCE + 10,
        color: '#fef08a',
        life: 2.6
      });

      // Every player hears the grand fireworks + stadium cheer (scaled by distance, audible everywhere)
      if (BBR.sfx && typeof BBR.sfx.playFinishFireworks === 'function') {
        BBR.sfx.playFinishFireworks(distToFinish);
      }
      if (distToFinish < 280) {
        st.screenShake = Math.max(st.screenShake, 7.5);
      }
    } else {
      // Subsequent finishers get a celebratory burst + corner sparkle + chime
      spawnFinishFireworkBurst(r.laneX * 0.5, 5, false);
      spawnScreenCornerCelebration(false);
      if (BBR.sfx && typeof BBR.sfx.playFinisherBadgeChime === 'function') {
        BBR.sfx.playFinisherBadgeChime(rank);
      }
    }
  }

  function clearAbilityAlerts() {
    if (abilityFlashTimer) { clearTimeout(abilityFlashTimer); abilityFlashTimer = null; }
    if (rivalAlertTimer) { clearTimeout(rivalAlertTimer); rivalAlertTimer = null; }
    if (abilityFlashEl) abilityFlashEl.style.opacity = '0';
    if (rivalAlertEl) rivalAlertEl.style.opacity = '0';
    clearFinisherFlashBanner();
  }

  function getSpatialAbilityParams(srcLaneX, srcDist) {
    const ref = (st.localRacer && st.localRacer.busted && st.spectateTargetId)
      ? (st.racers.find(x => x.id === st.spectateTargetId) || st.localRacer)
      : st.localRacer;
    if (!ref) return { near: true, pan: 0, volScale: 1.0, relLaneX: 0, relDz: 0 };
    const relDz = srcDist - ref.dist;
    const absDz = Math.abs(relDz);
    const maxRange = 195;
    if (absDz >= maxRange) return { near: false, pan: 0, volScale: 0, relLaneX: srcLaneX - ref.laneX, relDz };
    const prox = Math.max(0, 1 - absDz / maxRange);
    const relLaneX = srcLaneX - ref.laneX;
    const pan = Math.max(-0.96, Math.min(0.96, Math.tanh(relLaneX * 2.6)));
    const volScale = 0.50 + prox * 0.95; // clearly audible at range, punchy up close
    return { near: true, pan, volScale, relLaneX, relDz };
  }

  function isRacerInTunnel(dist) {
    const tunnels = (st.tunnels && st.tunnels.length > 0) ? st.tunnels : (BBR.TUNNELS || []);
    for (let i = 0; i < tunnels.length; i++) {
      if (dist >= tunnels[i].start - 8 && dist <= tunnels[i].end + 8) return true;
    }
    return false;
  }

  function isApproachingOrInTunnel(dist, lookahead = 42) {
    const tunnels = (st.tunnels && st.tunnels.length > 0) ? st.tunnels : (BBR.TUNNELS || []);
    for (let i = 0; i < tunnels.length; i++) {
      if (dist + lookahead >= tunnels[i].start && dist <= tunnels[i].end + 8) return true;
    }
    return false;
  }

  BBR.setRainActive = function (isOn) {
    if (st.rainState.active === isOn) return;
    st.rainState.active = isOn;
    document.getElementById('hud-rain-badge').classList.toggle('hidden', !isOn);
    if (isOn) {
      BBR.sfx.startRain();
      BBR.showCallout('🌧️ RAINSTORM INCOMING!');
      st.rainState.nextThunderTimer = 2.0 + Math.random() * 3.0;
      st.rainState.drops = [];
      for (let i = 0; i < 95; i++) {
        st.rainState.drops.push({ x: Math.random() * cw, y: Math.random() * ch, len: 14 + Math.random() * 14, spd: 540 + Math.random() * 260 });
      }
    } else {
      BBR.sfx.stopRain();
      st.rainState.thunderFlash = 0;
      st.rainState.thunderBolt = null;
    }
  };

  function updatePoliceBadge() {
    const badge = document.getElementById('hud-police-badge');
    if (!badge) return;
    if (!st.policeCar.active) {
      badge.classList.add('hidden');
      return;
    }
    badge.classList.remove('hidden');
    badge.textContent = st.policeCar.strikes > 0 ? `🚔 CHASE (${st.policeCar.strikes}/2)` : '🚔 CHASE';
  }

  function setPoliceActive(isOn) {
    st.policeCar.active = isOn;
    if (!isOn) st.policeCar.strikes = 0;
    updatePoliceBadge();
    document.getElementById('police-vignette').classList.toggle('active', isOn);
    if (isOn) {
      BBR.sfx.startSiren();
      BBR.showCallout('🚔 POLICE CHASE! 2 CRASHES = BUSTED!');
    } else {
      BBR.sfx.stopSiren();
    }
  }

  function getSpectatePool() {
    const active = st.racers.filter(r => !r.busted);
    return active.length > 0 ? active : st.racers;
  }

  function cycleSpectatorTarget(dir) {
    if (!st.raceRunning || !st.localRacer || !st.localRacer.busted) return;
    const pool = getSpectatePool();
    if (!pool.length) return;
    let idx = pool.findIndex(r => r.id === st.spectateTargetId);
    if (idx === -1) idx = 0;
    else idx = (idx + dir + pool.length) % pool.length;
    st.spectateTargetId = pool[idx].id;
    BBR.sfx.pickup();
  }

  function triggerBustedLocal() {
    if (!st.localRacer || st.localRacer.busted) return;
    st.localRacer.busted = true;
    st.localRacer.crashed = false;
    st.localRacer.speed = 0;
    st.localRacer.nitroActive = false;

    setPoliceActive(false);
    BBR.sfx.stopEngine();
    BBR.sfx.busted();
    st.screenShake = 16;

    // Default spectator target to current leader
    const pool = getSpectatePool();
    const leader = [...pool].sort((a, b) => b.dist - a.dist)[0];
    st.spectateTargetId = leader ? leader.id : null;

    // Activate Black & White Spectator Mode + Center BUSTED Stamp
    canvas.classList.add('spectator-bw');
    resetAllInputs();
    document.getElementById('touch-controls').classList.add('hidden');
    const stTitle = document.getElementById('busted-stamp-title');
    const stSub = document.getElementById('busted-stamp-sub');
    const spTitle = document.getElementById('spectator-banner-title');
    if (stTitle) stTitle.textContent = '🚨 BUSTED!';
    if (stSub) stSub.textContent = 'ARRESTED BY POLICE';
    if (spTitle) spTitle.textContent = '🚨 BUSTED • SPECTATOR';
    const stamp = document.getElementById('busted-stamp');
    stamp.classList.remove('hidden');
    stamp.classList.add('flex');
    document.getElementById('spectator-banner').classList.remove('hidden');
    document.getElementById('btn-spectator-exit').textContent = 'EXIT';

    // Sync busted state immediately to all friends in Online Multiplayer
    if (BBR.mp.active) {
      sendLocalStateNow();
    } else {
      // Award road coins earned so far if solo & only player
      BBR.saveData.coins += st.roadCoinsEarned + st.kickHits * 10;
      BBR.persistSave();
    }
  }

  function triggerQuickEmoji(emojiType) {
    if (!st.raceRunning || !st.localRacer || st.localRacer.busted) return;
    const symbol = emojiType === 'horn' ? '📯' : '😂';
    st.localRacer.emoji = symbol;
    st.localRacer.emojiTimer = 2.2;
    if (emojiType === 'horn') BBR.sfx.playHorn();
    else BBR.sfx.playLaugh();

    if (BBR.mp.active) {
      BBR.broadcastMP({ type: 'emoji', emojiType });
    }
  }

  BBR.applyRemoteEmoji = function (peerId, emojiType) {
    const r = st.racers.find(x => x.id === peerId);
    if (r) {
      r.emoji = emojiType === 'horn' ? '📯' : '😂';
      r.emojiTimer = 2.2;
    }
    if (emojiType === 'horn') BBR.sfx.playHorn();
    else BBR.sfx.playLaugh();
  };

  // =========================================================================
  // TRACK GENERATION & RACE SETUP
  // =========================================================================
  function getCzEdgeWidthFrac(cz, tNorm) {
    // Interpolate irregular jagged inner edge profile (0..1 along zone length)
    const prof = cz.edgeProfile || [0.65, 0.92, 0.78, 1.0, 0.84, 0.95, 0.68];
    const t = Math.max(0, Math.min(1, tNorm));
    const idxF = t * (prof.length - 1);
    const i0 = Math.floor(idxF);
    const i1 = Math.min(prof.length - 1, i0 + 1);
    const frac = idxF - i0;
    return prof[i0] + (prof[i1] - prof[i0]) * frac;
  }

  function isPointInConstructionZone(laneX, z, padZ = 0, padX = 0) {
    for (let i = 0; i < st.constructionZones.length; i++) {
      const cz = st.constructionZones[i];
      if (z >= cz.start - padZ && z <= cz.end + padZ) {
        const tNorm = (z - cz.start) / Math.max(1, cz.end - cz.start);
        const wFrac = getCzEdgeWidthFrac(cz, tNorm);
        // Base max width in lane coords is 0.76 (from -1.0 to -0.24 or 0.24 to 1.0)
        const span = 0.76 * wFrac;
        const dynMin = cz.side === 'left' ? -1.0 : (1.0 - span);
        const dynMax = cz.side === 'left' ? (-1.0 + span) : 1.0;
        if (laneX >= dynMin - padX && laneX <= dynMax + padX) {
          return cz;
        }
      }
    }
    return null;
  }

  let koFlashTimer = null;
  function triggerKnockoutWarnFlash(isUrgent = false) {
    const el = document.getElementById('ko-warn-flash');
    if (!el) return;
    if (koFlashTimer) clearTimeout(koFlashTimer);
    el.classList.toggle('urgent', !!isUrgent);
    el.style.transition = 'none';
    el.style.opacity = isUrgent ? '1' : '0.94';
    requestAnimationFrame(() => {
      if (!el) return;
      el.style.transition = isUrgent ? 'opacity 0.36s ease-out' : 'opacity 0.48s ease-out';
      koFlashTimer = setTimeout(() => {
        if (el) el.style.opacity = '0';
      }, isUrgent ? 150 : 170);
    });
  }

  function clearKnockoutWarnFlash() {
    if (koFlashTimer) { clearTimeout(koFlashTimer); koFlashTimer = null; }
    const el = document.getElementById('ko-warn-flash');
    if (el) { el.style.opacity = '0'; el.classList.remove('urgent'); }
  }

  function getKnockoutRoundDuration(aliveCount) {
    const rt = (BBR.KNOCKOUT_CONFIG && BBR.KNOCKOUT_CONFIG.roundTimes) || { 4: 40, 3: 30, 2: 20 };
    if (aliveCount >= 4) return rt[4] || 40;
    if (aliveCount === 3) return rt[3] || 30;
    return rt[2] || 20;
  }

  // Builds a random cinematic preview road for the 6s Knockout Intro (construction + rain + dark tunnel)
  function buildKnockoutIntroPreview() {
    const zIdx = Math.floor(Math.random() * BBR.ZONES.length);
    const order = ['construction', 'tunnel', 'rain'];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
    }

    const previewTunnels = [];
    const previewCz = [];
    const rainWindows = [];

    order.forEach((feat, idx) => {
      const baseZ = 85 + idx * 145;
      if (feat === 'construction') {
        const side = Math.random() < 0.5 ? 'left' : 'right';
        previewCz.push({
          id: 'prev_cz_' + idx,
          side,
          laneMin: side === 'left' ? -1.0 : 0.24,
          laneMax: side === 'left' ? -0.24 : 1.0,
          edgeProfile: [0.60, 0.88, 0.72, 0.96, 0.78, 0.90, 0.58],
          start: baseZ,
          end: baseZ + 86,
          warnDist: 0
        });
      } else if (feat === 'tunnel') {
        previewTunnels.push({
          name: Math.random() < 0.5 ? 'NEON UNDERPASS' : 'SHADOW TUNNEL',
          start: baseZ,
          end: baseZ + 125,
          lightColor: Math.random() < 0.5 ? '#38bdf8' : '#a855f7',
          darkness: 0.74,
          fadeLen: 46,
          warnDist: 0
        });
      } else {
        rainWindows.push({ start: baseZ - 35, end: baseZ + 125 });
      }
    });

    const prevItems = [];
    for (let z = 60; z < 560; z += 55) {
      prevItems.push({ type: (z % 110 === 0) ? 'nitro' : 'coin', laneX: (Math.random() * 1.1 - 0.55), z, taken: false });
    }
    const prevDrops = [];
    for (let i = 0; i < 85; i++) {
      prevDrops.push({ x: Math.random() * cw, y: Math.random() * ch, len: 14 + Math.random() * 14, spd: 520 + Math.random() * 240 });
    }

    return {
      isPreview: true,
      raceRunning: false,
      mode: 'knockout',
      currentZoneIdx: zIdx,
      screenShake: 0,
      localRacer: { id: 'preview_cam', dist: 20, laneX: 0, speed: 68, busted: false, nitroActive: false },
      racers: [],
      trackItems: prevItems,
      tunnels: previewTunnels,
      constructionZones: previewCz,
      dynamicHazards: [],
      trafficCars: [
        { laneX: -0.45, z: 120, speed: 24, color: '#3b82f6', smashed: false },
        { laneX: 0.42, z: 290, speed: 24, color: '#f59e0b', smashed: false }
      ],
      particles: [],
      floatingTexts: [],
      finishCelebration: { triggered: false, fireworks: [], confetti: [], rings: [], fountains: [], glitter: [], cornerSparks: [], cornerConfetti: [] },
      finisherFlash: null,
      policeCar: { active: false, laneX: 0, z: 0, speed: 0 },
      rainState: { active: false, drops: prevDrops, thunderFlash: 0, thunderBolt: null },
      rainWindows
    };
  }

  function updateAndRenderKnockoutIntro(dt, now) {
    const ko = st.knockout;
    if (!ko.introActive) return;

    ko.introLeft = Math.max(0, ko.introLeft - dt);
    const totalDur = (BBR.KNOCKOUT_CONFIG && BBR.KNOCKOUT_CONFIG.introDuration) || 6.0;
    const secCeil = Math.max(1, Math.ceil(ko.introLeft));
    const secEl = document.getElementById('ko-intro-sec');
    const lblEl = document.getElementById('ko-intro-countdown-label');
    const barEl = document.getElementById('ko-intro-bar');
    if (secEl) secEl.textContent = String(secCeil);
    if (lblEl) lblEl.textContent = `STARTING IN ${secCeil}s`;
    if (barEl) barEl.style.width = `${Math.max(0, Math.min(100, (ko.introLeft / totalDur) * 100)).toFixed(1)}%`;

    const pv = ko.introPreview;
    if (pv) {
      pv.localRacer.dist += 72 * dt;
      pv.trafficCars.forEach(c => { c.z += c.speed * dt; });
      const curD = pv.localRacer.dist;
      let rainOn = false;
      for (let i = 0; i < pv.rainWindows.length; i++) {
        if (curD >= pv.rainWindows[i].start && curD <= pv.rainWindows[i].end) { rainOn = true; break; }
      }
      pv.rainState.active = rainOn;
      if (rainOn) {
        pv.rainState.drops.forEach(d => {
          d.y += d.spd * dt;
          d.x -= d.spd * 0.22 * dt;
          if (d.y > ch + 20) { d.y = -20; d.x = Math.random() * (cw + 120); }
        });
      }
      BBR.renderRaceFrame(ctx, cw, ch, pv, now);
      ctx.fillStyle = 'rgba(4, 7, 18, 0.50)';
      ctx.fillRect(0, 0, cw, ch);
    }

    if (ko.introLeft <= 0) {
      ko.introActive = false;
      ko.introPreview = null;
      const introEl = document.getElementById('screen-ko-intro');
      if (introEl) { introEl.classList.add('hidden'); introEl.classList.remove('flex'); }
      const cb = ko.introDoneCb;
      ko.introDoneCb = null;
      if (typeof cb === 'function') cb();
    }
  }

  function generateTrack(seed, mode = 'classic') {
    const rng = mulberry32(seed);
    st.trackItems = [];
    st.tunnels = [];
    st.constructionZones = [];
    st.trafficCars = [];
    st.dynamicHazards = [];
    st.particles = [];
    st.floatingTexts = [];
    resetFinishCelebration();

    const trackLen = (mode === 'knockout' && BBR.KNOCKOUT_CONFIG) ? BBR.KNOCKOUT_CONFIG.trackLength : BBR.RACE_DISTANCE;
    // Generate Random Dark Tunnels + Random Construction Areas across the full track length
    const eventTypes = mode === 'knockout'
      ? ['tunnel', 'tunnel', 'tunnel', 'construction', 'construction', 'construction']
      : ['tunnel', 'tunnel', 'construction', 'construction'];
    for (let i = eventTypes.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = eventTypes[i];
      eventTypes[i] = eventTypes[j];
      eventTypes[j] = tmp;
    }

    const segments = mode === 'knockout'
      ? [
          { min: 850, max: 2550 },
          { min: 3050, max: 4850 },
          { min: 5400, max: 7300 },
          { min: 7900, max: 9800 },
          { min: 10500, max: 12600 },
          { min: 13300, max: 15500 }
        ]
      : [
          { min: 850, max: 2550 },
          { min: 3000, max: 4700 },
          { min: 5150, max: 6850 },
          { min: 7300, max: 9050 }
        ];

    const tunnelTemplates = (BBR.TUNNELS && BBR.TUNNELS.length > 0) ? BBR.TUNNELS : [
      { name: 'NEON UNDERPASS', lightColor: '#38bdf8', darkness: 0.84, fadeLen: 110, warnDist: 280 },
      { name: 'SHADOW TUNNEL', lightColor: '#a855f7', darkness: 0.85, fadeLen: 110, warnDist: 280 }
    ];
    let tunnelIdx = 0;
    let czIdx = 0;

    eventTypes.forEach((evType, sIdx) => {
      const seg = segments[sIdx];
      if (evType === 'tunnel') {
        const tmpl = tunnelTemplates[tunnelIdx % tunnelTemplates.length];
        const tLen = 800 + Math.floor(rng() * 260);
        const maxStart = Math.max(seg.min, seg.max - tLen);
        const tStart = seg.min + Math.floor(rng() * Math.max(1, maxStart - seg.min));
        st.tunnels.push({
          name: tmpl.name || (tunnelIdx === 0 ? 'NEON UNDERPASS' : 'SHADOW TUNNEL'),
          start: tStart,
          end: tStart + tLen,
          lightColor: tmpl.lightColor || (tunnelIdx === 0 ? '#38bdf8' : '#a855f7'),
          darkness: tmpl.darkness || 0.84,
          fadeLen: tmpl.fadeLen || 110,
          warnDist: tmpl.warnDist || 280
        });
        tunnelIdx++;
      } else {
        const czLen = 78 + Math.floor(rng() * 26);
        const minS = seg.min + 120;
        const maxS = Math.max(minS, seg.max - czLen - 120);
        let czStart = minS + Math.floor(rng() * Math.max(1, maxS - minS));
        // Keep Time Attack checkpoint arches (2000, 4000, 6000, 8000m) clear of Construction Zones
        if (mode === 'timeattack' && BBR.TIME_ATTACK_CONFIG && Array.isArray(BBR.TIME_ATTACK_CONFIG.checkpoints)) {
          for (let cpI = 0; cpI < BBR.TIME_ATTACK_CONFIG.checkpoints.length; cpI++) {
            const cpZ = BBR.TIME_ATTACK_CONFIG.checkpoints[cpI].z;
            if (czStart <= cpZ + 45 && (czStart + czLen) >= cpZ - 45) {
              if (cpZ + 70 + czLen <= seg.max) czStart = cpZ + 70;
              else if (cpZ - 70 - czLen >= seg.min) czStart = cpZ - 70 - czLen;
            }
          }
        }
        const side = czIdx === 0
          ? (rng() < 0.5 ? 'left' : 'right')
          : (st.constructionZones[0]?.side === 'left' ? 'right' : 'left');
        const laneMin = side === 'left' ? -1.0 : 0.24;
        const laneMax = side === 'left' ? -0.24 : 1.0;
        const edgeProfile = [
          0.56 + rng() * 0.16,
          0.84 + rng() * 0.16,
          0.70 + rng() * 0.16,
          0.92 + rng() * 0.08,
          0.74 + rng() * 0.16,
          0.88 + rng() * 0.12,
          0.54 + rng() * 0.16
        ];
        st.constructionZones.push({
          id: 'cz_' + czIdx,
          side,
          laneMin,
          laneMax,
          edgeProfile,
          start: czStart,
          end: czStart + czLen,
          warnDist: 260
        });
        czIdx++;
      }
    });

    st.tunnels.sort((a, b) => a.start - b.start);
    st.constructionZones.sort((a, b) => a.start - b.start);

    const TOTAL_TRACK_COINS = mode === 'knockout' ? 56 : 34;
    const coinSpan = (trackLen - 420) / TOTAL_TRACK_COINS;
    for (let i = 0; i < TOTAL_TRACK_COINS; i++) {
      const z = 220 + i * coinSpan + (rng() - 0.5) * 75;
      let laneX = (rng() * 1.48 - 0.74);
      const hitCz = isPointInConstructionZone(laneX, z, 18, 0.14);
      if (hitCz) laneX = hitCz.side === 'left' ? (0.28 + rng() * 0.44) : (-0.28 - rng() * 0.44);
      st.trackItems.push({ type: 'coin', laneX, z, taken: false });
    }

    for (let z = 240; z < trackLen - 180; z += 135) {
      const r = rng();
      let lx = (rng() * 1.5 - 0.75);
      const hitCz = isPointInConstructionZone(lx, z, 22, 0.18);
      if (hitCz) lx = hitCz.side === 'left' ? (0.30 + rng() * 0.42) : (-0.30 - rng() * 0.42);
      const nitroProb = mode === 'timeattack' ? 0.44 : (mode === 'knockout' ? 0.38 : 0.34);
      const wallCutoff = mode === 'timeattack' ? 0.74 : 0.72;
      if (r < nitroProb) st.trackItems.push({ type: 'nitro', laneX: lx, z, taken: false });
      else if (r < wallCutoff) st.trackItems.push({ type: 'wall', laneX: lx, z, smashed: false });
      else st.trackItems.push({ type: 'oil', laneX: lx, z });
    }

    const carColors = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6'];
    for (let z = 450; z < trackLen - 300; z += 420) {
      let laneX = (rng() * 1.4 - 0.7);
      const hitCz = isPointInConstructionZone(laneX, z, 40, 0.22);
      if (hitCz) laneX = hitCz.side === 'left' ? (0.34 + rng() * 0.36) : (-0.34 - rng() * 0.36);
      st.trafficCars.push({
        laneX, z,
        speed: 22 + rng() * 12,
        color: carColors[Math.floor(rng() * carColors.length)],
        smashed: false
      });
    }
  }

  function createRacerObj(cfg) {
    return {
      id: cfg.id, name: cfg.name, bike: cfg.bike, skin: cfg.skin || 'stock',
      isLocal: !!cfg.isLocal, isAI: !!cfg.isAI,
      laneX: cfg.laneX, dist: 0, speed: 0, maxSpeed: cfg.maxSpeed || 58,
      nitroFuel: 60, nitroActive: false,
      crashed: false, crashTimer: 0, invincibleTimer: 0, busted: false,
      attackTimer: 0, attackDir: 1, kickCooldown: 0, skillCooldown: 0,
      shieldTimer: 0, empRingTimer: 0, empJamTimer: 0, punctureTimer: 0, skidTimer: 0,
      freezeTimer: 0, cryoRingTimer: 0, flyTimer: 0, flyAlt: 0,
      leanAngle: 0, emoji: null, emojiTimer: 0,
      netTargetLaneX: cfg.laneX, netTargetDist: 0, netTargetSpeed: 0, netTargetLean: 0, netLastUpdate: 0, netLastSeq: -1, netLaneLockTimer: 0, netBuf: [], hasNetState: false, disconnected: false,
      aiNitroTimer: 0, aiNitroCooldown: 4 + Math.random() * 7,
      aiSkillThink: 3.5 + Math.random() * 5, aiKickThink: 0.8 + Math.random() * 1.0,
      finished: false, finishTime: 0, engineStoppedAfterFinish: false, eliminated: false, elimPlace: 0
    };
  }

  function getLaneStarts(count) {
    if (count === 1) return [0];
    if (count === 2) return [-0.30, 0.30];
    if (count === 3) return [-0.46, 0, 0.46];
    return [-0.54, -0.18, 0.18, 0.54];
  }

  function buildSmartAIOpponents(count, hasProHuman, refBikeId) {
    const starterPool = BBR.BIKE_STYLES.filter(b => b.tier === 'starter');
    const proPool = BBR.BIKE_STYLES.filter(b => b.tier !== 'starter');
    const shuffle = arr => [...arr].sort(() => Math.random() - 0.5);

    const shuffledPro = shuffle(proPool);
    const shuffledStarter = shuffle(starterPool);
    const playerStats = BBR.getPlayerStats(refBikeId || BBR.saveData.selectedBike);

    const bots = [];
    for (let i = 0; i < count; i++) {
      // When player picks a Pro/Hyper bike, at least 2 AI opponents get random Pro/Hyper bikes!
      const usePro = hasProHuman && i < 2 && shuffledPro.length > 0;
      const chosenBike = usePro
        ? shuffledPro[i % shuffledPro.length]
        : shuffledStarter[i % shuffledStarter.length];

      // Scale AI speed to keep races competitive against upgraded & Pro bikes
      let aiSpeed = 55 + i * 2.8;
      if (hasProHuman) {
        aiSpeed = usePro
          ? (59.5 * chosenBike.speedMul * (0.97 + Math.random() * 0.08))
          : (57.5 * playerStats.speedMul * 0.90);
      } else {
        aiSpeed = (55 + i * 2.6) * (0.96 + (playerStats.speedMul - 1) * 0.55);
      }

      bots.push({
        id: 'ai_' + i,
        name: BBR.AI_NAMES[i % BBR.AI_NAMES.length],
        bike: chosenBike.id,
        skin: 'stock',
        isLocal: false,
        isAI: true,
        maxSpeed: aiSpeed
      });
    }
    return shuffle(bots);
  }

  function startSoloRace() {
    BBR.saveData.name = document.getElementById('input-rider-name').value.trim().slice(0, 12) || 'Rider';
    BBR.persistSave();
    const lanes = getLaneStarts(4);
    const myBikeObj = BBR.BIKE_STYLES.find(b => b.id === BBR.saveData.selectedBike) || BBR.BIKE_STYLES[0];
    const hasProHuman = myBikeObj.tier !== 'starter';

    const setup = [{
      id: 'local', name: BBR.saveData.name, bike: BBR.saveData.selectedBike,
      skin: BBR.getEquippedSkinForBike(BBR.saveData.selectedBike), isLocal: true, isAI: false, laneX: lanes[0]
    }];

    const aiBots = buildSmartAIOpponents(3, hasProHuman, BBR.saveData.selectedBike);
    aiBots.forEach((bot, idx) => {
      setup.push({ ...bot, laneX: lanes[idx + 1] });
    });

    BBR.startRaceWithSetup(setup, Math.floor(Math.random() * 999999), { mode: 'classic' });
  }

  function startTimeAttackRace() {
    BBR.saveData.name = document.getElementById('input-rider-name').value.trim().slice(0, 12) || 'Rider';
    BBR.persistSave();
    const setup = [{
      id: 'local',
      name: BBR.saveData.name,
      bike: BBR.saveData.selectedBike,
      skin: BBR.getEquippedSkinForBike(BBR.saveData.selectedBike),
      isLocal: true,
      isAI: false,
      laneX: 0
    }];
    BBR.startRaceWithSetup(setup, Math.floor(Math.random() * 999999), { mode: 'timeattack' });
  }

  function startKnockoutSoloRace() {
    BBR.saveData.name = document.getElementById('input-rider-name').value.trim().slice(0, 12) || 'Rider';
    BBR.persistSave();
    const lanes = getLaneStarts(4);
    const myBikeObj = BBR.BIKE_STYLES.find(b => b.id === BBR.saveData.selectedBike) || BBR.BIKE_STYLES[0];
    const hasProHuman = myBikeObj.tier !== 'starter';

    const setup = [{
      id: 'local', name: BBR.saveData.name, bike: BBR.saveData.selectedBike,
      skin: BBR.getEquippedSkinForBike(BBR.saveData.selectedBike), isLocal: true, isAI: false, laneX: lanes[0]
    }];

    const aiBots = buildSmartAIOpponents(3, hasProHuman, BBR.saveData.selectedBike);
    aiBots.forEach((bot, idx) => {
      setup.push({ ...bot, laneX: lanes[idx + 1] });
    });

    BBR.startRaceWithSetup(setup, Math.floor(Math.random() * 999999), { mode: 'knockout' });
  }

  function startMultiplayerRaceAsHost() {
    const humanList = Object.values(BBR.mp.players);
    const fillAI = !!document.getElementById('chk-fill-ai').checked;
    const selectedMode = (BBR.mp && BBR.mp.gameMode === 'knockout') ? 'knockout' : 'classic';
    const minRacers = selectedMode === 'knockout' ? 2 : 1;
    const totalCount = fillAI ? 4 : Math.max(minRacers, humanList.length);
    const lanes = getLaneStarts(totalCount);

    const setup = humanList.map((p, idx) => ({
      id: p.id, name: p.name, bike: p.bike, skin: p.skin, isLocal: false, isAI: false, laneX: lanes[idx] || 0
    }));

    const needMinBots = (!fillAI && selectedMode === 'knockout' && setup.length < 2) ? (2 - setup.length) : 0;
    const needed = fillAI ? Math.max(0, 4 - setup.length) : needMinBots;

    if (needed > 0) {
      const hasProHuman = humanList.some(p => {
        const b = BBR.BIKE_STYLES.find(x => x.id === p.bike);
        return b && b.tier !== 'starter';
      });
      const aiBots = buildSmartAIOpponents(needed, hasProHuman, BBR.saveData.selectedBike);
      aiBots.forEach(bot => {
        setup.push({ ...bot, laneX: lanes[setup.length] });
      });
    }

    const seed = Math.floor(Math.random() * 999999);
    BBR.broadcastMP({ type: 'start_race', racers: setup, seed, mode: selectedMode });
    // Slight 180ms host delay offsets MQTT transit latency so Host & Guests hit GO! together
    BBR.startRaceWithSetup(setup, seed, { startDelayMs: humanList.length > 1 ? 180 : 0, mode: selectedMode });
  }

  BBR.startRaceWithSetup = function (setupList, seed, opts = {}) {
    BBR.sfx.stopMenuMusic();
    let raceMode = 'classic';
    if (opts && opts.mode === 'knockout') raceMode = 'knockout';
    else if (!BBR.mp.active && opts && opts.mode === 'timeattack') raceMode = 'timeattack';
    st.mode = raceMode;
    const taCfg = BBR.TIME_ATTACK_CONFIG || {
      initialTime: 38,
      checkpoints: [
        { z: 2000, bonusSec: 32, bonusCoins: 25, label: 'CHECKPOINT 1' },
        { z: 4000, bonusSec: 30, bonusCoins: 30, label: 'CHECKPOINT 2' },
        { z: 6000, bonusSec: 28, bonusCoins: 35, label: 'CHECKPOINT 3' },
        { z: 8000, bonusSec: 26, bonusCoins: 40, label: 'CHECKPOINT 4' }
      ]
    };
    st.timeAttack = {
      timeLeft: taCfg.initialTime,
      nextCpIdx: 0,
      checkpoints: taCfg.checkpoints.map(cp => ({ ...cp, passed: false })),
      cpBonusCoins: 0,
      lastTickSec: 99,
      timedOut: false,
      medal: null,
      isNewBest: false,
      bonusFlashTimer: 0
    };
    generateTrack(seed, raceMode);
    st.racers = setupList.map(cfg => {
      const isMe = BBR.mp.active ? (cfg.id === BBR.mp.myId) : cfg.isLocal;
      return createRacerObj({ ...cfg, isLocal: isMe });
    });
    st.localRacer = st.racers.find(r => r.isLocal) || st.racers[0];
    const initKoTime = getKnockoutRoundDuration(st.racers.length);
    st.knockout = {
      round: 1,
      timeLeft: initKoTime,
      roundDuration: initKoTime,
      lastTickSec: 99,
      lastSyncAt: 0,
      elimOrder: [],
      winnerId: null,
      introActive: false,
      introLeft: 0,
      introPreview: null,
      introDoneCb: null
    };
    clearKnockoutWarnFlash();
    st.raceRunning = true; st.raceStarted = false; st.raceFinished = false;
    if (st.countdownStartTimer) { clearTimeout(st.countdownStartTimer); st.countdownStartTimer = null; }
    if (st.countdownInterval) { clearInterval(st.countdownInterval); st.countdownInterval = null; }
    if (BBR.mp) { BBR.mp.seq = 0; BBR.mp.aiSeq = 0; }
    st.lastMpSync = 0; st.lastAiMpSync = 0; st.lastSpatialAudioSync = 0; st.lastHudSync = 0; st.hudCache = {};
    st.raceElapsed = 0; st.postFinishWaitTimer = 0; st.postFinishMinDelay = 0; st.allDoneFinishDelay = -1; st.currentZoneIdx = 0; st.roadCoinsEarned = 0; st.kickHits = 0; st.screenShake = 0;

    st.spectateTargetId = null;
    canvas.classList.remove('spectator-bw');
    document.getElementById('busted-stamp').classList.add('hidden');
    document.getElementById('busted-stamp').classList.remove('flex');
    document.getElementById('spectator-banner').classList.add('hidden');
    document.getElementById('hud-total-racers').textContent = `/${st.racers.length}`;

    BBR.setRainActive(false);
    st.rainState.nextToggleTimer = 14 + Math.random() * 22;
    setPoliceActive(false);
    st.policeCar.nextSpawnTimer = 20 + Math.random() * 18;
    st.policeCar.chaseTimer = 0;
    st.policeCar.stunTimer = 0;
    st.policeCar.spinTimer = 0;
    st.policeCar.punctureTimer = 0;
    st.policeCar.freezeTimer = 0;
    st.policeCar.strikes = 0;

    document.getElementById('screen-home').classList.add('hidden');
    document.getElementById('screen-lobby').classList.add('hidden');
    setSkipResultsBtnVisible(false);
    document.getElementById('screen-finish').classList.add('hidden');
    document.getElementById('hud-race').classList.remove('hidden');
    document.getElementById('touch-controls').classList.remove('hidden');

    const isTA = st.mode === 'timeattack';
    const isKO = st.mode === 'knockout';
    const posBox = document.getElementById('hud-pos-box');
    const cpBox = document.getElementById('hud-ta-cp-box');
    const taWrap = document.getElementById('hud-ta-timer-wrap');
    const taBox = document.getElementById('hud-ta-timer-box');
    const koAliveBox = document.getElementById('hud-ko-alive-box');
    const koWrap = document.getElementById('hud-ko-timer-wrap');
    const koBox = document.getElementById('hud-ko-timer-box');
    const progPill = document.getElementById('hud-progress-pill');
    const kickBtn = document.getElementById('touch-kick');

    if (posBox) posBox.classList.toggle('hidden', isTA);
    if (cpBox) cpBox.classList.toggle('hidden', !isTA);
    if (taWrap) taWrap.classList.toggle('hidden', !isTA);
    if (taBox) taBox.classList.remove('ta-danger', 'ta-bonus');
    if (koAliveBox) koAliveBox.classList.toggle('hidden', !isKO);
    if (koWrap) koWrap.classList.toggle('hidden', !isKO);
    if (koBox) koBox.classList.remove('ko-warn', 'ko-last');
    if (progPill) progPill.classList.toggle('hidden', isKO);
    if (kickBtn) kickBtn.classList.toggle('hidden', isTA);

    if (isTA) {
      const cpEl = document.getElementById('hud-ta-cp');
      const tEl = document.getElementById('hud-ta-timer');
      const nEl = document.getElementById('hud-ta-next');
      if (cpEl) cpEl.textContent = '0';
      if (tEl) tEl.textContent = `${st.timeAttack.timeLeft.toFixed(1)}s`;
      if (nEl) nEl.textContent = `NEXT CP: ${st.timeAttack.checkpoints[0].z}m`;
    }
    if (isKO) {
      const aliveEl = document.getElementById('hud-ko-alive');
      const totEl = document.getElementById('hud-ko-total');
      const tEl = document.getElementById('hud-ko-timer');
      const rEl = document.getElementById('hud-ko-round-label');
      const sEl = document.getElementById('hud-ko-status');
      if (aliveEl) aliveEl.textContent = String(st.racers.length);
      if (totEl) totEl.textContent = String(st.racers.length);
      if (tEl) tEl.textContent = `${st.knockout.timeLeft}s`;
      if (rEl) rEl.textContent = 'ROUND 1 • KNOCKOUT IN';
      if (sEl) sEl.textContent = 'STAY OUT OF LAST PLACE!';
    }

    const myBike = BBR.BIKE_STYLES.find(b => b.id === st.localRacer.bike) || BBR.BIKE_STYLES[0];
    const skillBtn = document.getElementById('touch-skill');
    if (myBike.skill) {
      skillBtn.classList.remove('hidden', 'cooling');
      skillBtn.style.opacity = '';
      document.getElementById('touch-skill-icon').textContent = myBike.skill.icon;
      document.getElementById('touch-skill-label').textContent = 'SKILL';
      document.getElementById('touch-skill-fill').style.width = '100%';
    } else {
      skillBtn.classList.add('hidden');
    }

    const cdOverlay = document.getElementById('countdown-overlay');
    const cdText = document.getElementById('countdown-text');
    const startDelay = Math.max(0, Number(opts.startDelayMs) || 0);

    const beginCountdown = () => {
      if (!st.raceRunning) return;
      document.getElementById('hud-race').classList.remove('hidden');
      document.getElementById('touch-controls').classList.remove('hidden');
      if (isKO && koWrap) koWrap.classList.remove('hidden');
      cdOverlay.classList.remove('hidden');
      cdOverlay.classList.add('flex');
      let count = 3;
      cdText.textContent = '3';
      BBR.sfx.countdown(false);
      st.countdownInterval = setInterval(() => {
        if (!st.raceRunning) {
          clearInterval(st.countdownInterval);
          st.countdownInterval = null;
          return;
        }
        count--;
        if (count > 0) {
          cdText.textContent = String(count);
          BBR.sfx.countdown(false);
        } else if (count === 0) {
          cdText.textContent = 'GO!';
          BBR.sfx.countdown(true);
          st.raceStarted = true;
          BBR.sfx.startEngine(myBike.engineProfile || 'standard');
          BBR.sfx.startMusic();
        } else {
          clearInterval(st.countdownInterval);
          st.countdownInterval = null;
          cdOverlay.classList.add('hidden');
          cdOverlay.classList.remove('flex');
        }
      }, 780);
    };

    const launchWithOptionalDelay = () => {
      if (startDelay > 0) {
        st.countdownStartTimer = setTimeout(() => {
          st.countdownStartTimer = null;
          beginCountdown();
        }, startDelay);
      } else {
        beginCountdown();
      }
    };

    if (isKO) {
      document.getElementById('hud-race').classList.add('hidden');
      document.getElementById('touch-controls').classList.add('hidden');
      if (koWrap) koWrap.classList.add('hidden');
      cdOverlay.classList.add('hidden');
      cdOverlay.classList.remove('flex');

      const introDur = (BBR.KNOCKOUT_CONFIG && BBR.KNOCKOUT_CONFIG.introDuration) || 6.0;
      st.knockout.introActive = true;
      st.knockout.introLeft = introDur;
      st.knockout.introPreview = buildKnockoutIntroPreview();
      st.knockout.introDoneCb = launchWithOptionalDelay;

      const introEl = document.getElementById('screen-ko-intro');
      if (introEl) { introEl.classList.remove('hidden'); introEl.classList.add('flex'); }
      const secEl = document.getElementById('ko-intro-sec');
      const barEl = document.getElementById('ko-intro-bar');
      if (secEl) secEl.textContent = String(Math.ceil(introDur));
      if (barEl) barEl.style.width = '100%';
    } else {
      cdOverlay.classList.remove('hidden');
      cdOverlay.classList.add('flex');
      cdText.textContent = '3';
      launchWithOptionalDelay();
    }
  };

  function stopRaceAudioAndOverlays() {
    if (st.countdownStartTimer) { clearTimeout(st.countdownStartTimer); st.countdownStartTimer = null; }
    if (st.countdownInterval) { clearInterval(st.countdownInterval); st.countdownInterval = null; }
    st.raceRunning = false;
    st.raceStarted = false;
    resetAllInputs();
    BBR.sfx.stopEngine();
    BBR.sfx.stopMusic();
    BBR.sfx.stopRain();
    BBR.sfx.stopSiren();
    BBR.sfx.stopOpponentEngines();
    BBR.sfx.stopConstruction();
    BBR.sfx.setTunnelReverb(0);
    BBR.setRainActive(false);
    setPoliceActive(false);
    st.spectateTargetId = null;
    canvas.classList.remove('spectator-bw');
    document.getElementById('busted-stamp').classList.add('hidden');
    document.getElementById('busted-stamp').classList.remove('flex');
    clearAbilityAlerts();
    setSkipResultsBtnVisible(false);
    document.getElementById('hud-race').classList.add('hidden');
    if (st.knockout) {
      st.knockout.introActive = false;
      st.knockout.introPreview = null;
      st.knockout.introDoneCb = null;
    }
    clearKnockoutWarnFlash();
    const introStop = document.getElementById('screen-ko-intro');
    if (introStop) { introStop.classList.add('hidden'); introStop.classList.remove('flex'); }
    const taWrapStop = document.getElementById('hud-ta-timer-wrap');
    if (taWrapStop) taWrapStop.classList.add('hidden');
    const koWrapStop = document.getElementById('hud-ko-timer-wrap');
    if (koWrapStop) koWrapStop.classList.add('hidden');
    const koAliveStop = document.getElementById('hud-ko-alive-box');
    if (koAliveStop) koAliveStop.classList.add('hidden');
    const progPillStop = document.getElementById('hud-progress-pill');
    if (progPillStop) progPillStop.classList.remove('hidden');
    const kickBtnStop = document.getElementById('touch-kick');
    if (kickBtnStop) kickBtnStop.classList.remove('hidden');
    document.getElementById('touch-controls').classList.add('hidden');
    document.getElementById('spectator-banner').classList.add('hidden');
    document.getElementById('countdown-overlay').classList.add('hidden');
    setSkipResultsBtnVisible(false);
    document.getElementById('screen-finish').classList.add('hidden');
  }

  // Lobby-safe exit: returns to Lobby if in Multiplayer, else Solo Hub
  function exitRaceSafe() {
    if (BBR.mp && BBR.mp.active && st.raceRunning && !st.raceFinished) {
      BBR.broadcastMP({ type: 'race_exit' });
    }
    stopRaceAudioAndOverlays();
    if (BBR.mp.active) {
      BBR.openLobbyUI();
    } else {
      document.getElementById('screen-lobby').classList.add('hidden');
      document.getElementById('screen-home').classList.remove('hidden');
      setHomeView('solo');
      renderBikePicker();
      BBR.persistSave();
    }
    BBR.sfx.startMenuMusic();
  }

  // Full exit (disconnects multiplayer & goes Main Home Hub)
  BBR.exitToHome = function () {
    stopRaceAudioAndOverlays();
    BBR.cleanupMP();
    document.getElementById('screen-lobby').classList.add('hidden');
    document.getElementById('screen-home').classList.remove('hidden');
    setHomeView('main');
    renderBikePicker();
    BBR.persistSave();
    BBR.sfx.startMenuMusic();
  };

  function isSimulatedLocally(r) {
    return r.isLocal || (r.isAI && (!BBR.mp.active || BBR.mp.isHost));
  }

  function buildCompactState(r, seq) {
    return {
      q: seq,
      x: Math.round(r.laneX * 1000) / 1000,
      d: Math.round(r.dist * 100) / 100,
      v: Math.round(r.speed * 100) / 100,
      l: Math.round((r.leanAngle || 0) * 1000) / 1000,
      n: r.nitroActive ? 1 : 0,
      c: r.crashed ? 1 : 0,
      b: r.busted ? 1 : 0,
      at: r.attackTimer > 0 ? Math.round(r.attackTimer * 100) / 100 : 0,
      ad: r.attackDir || 1,
      sh: r.shieldTimer > 0 ? Math.round(r.shieldTimer * 100) / 100 : 0,
      fr: r.freezeTimer > 0 ? Math.round(r.freezeTimer * 100) / 100 : 0,
      fl: r.flyTimer > 0 ? Math.round(r.flyTimer * 100) / 100 : 0,
      fa: r.flyAlt > 0 ? Math.round(r.flyAlt * 100) / 100 : 0,
      f: r.finished ? 1 : 0,
      ft: r.finished ? Math.round(r.finishTime * 1000) / 1000 : 0
    };
  }

  function sendLocalStateNow() {
    if (!BBR.mp.active || !st.localRacer || !st.raceRunning) return;
    st.lastMpSync = performance.now();
    BBR.mp.seq = (BBR.mp.seq || 0) + 1;
    BBR.broadcastMP({ type: 'state', state: buildCompactState(st.localRacer, BBR.mp.seq) });
  }

  const MP_INTERP_DELAY_MS = 115;

  function applyPacketToRemoteRacer(r, s, seqVal) {
    if (!r || !s) return;
    const seq = (typeof seqVal === 'number') ? seqVal : (typeof s.q === 'number' ? s.q : -1);
    if (seq >= 0 && r.netLastSeq >= 0 && seq <= r.netLastSeq) return; // Drop out-of-order stale packets
    if (seq >= 0) r.netLastSeq = seq;

    const laneX = (typeof s.x === 'number') ? s.x : s.laneX;
    const dist = (typeof s.d === 'number') ? s.d : s.dist;
    const speed = (typeof s.v === 'number') ? s.v : s.speed;
    const lean = (typeof s.l === 'number') ? s.l : (r.netTargetLean || 0);
    const nitro = (typeof s.n !== 'undefined') ? !!s.n : !!s.nitroActive;
    const crashed = (typeof s.c !== 'undefined') ? !!s.c : !!s.crashed;
    const busted = (typeof s.b !== 'undefined') ? !!s.b : !!s.busted;
    const attTimer = (typeof s.at === 'number') ? s.at : (s.attackTimer || 0);
    const attDir = (typeof s.ad === 'number') ? s.ad : (s.attackDir || 1);
    const shTimer = (typeof s.sh === 'number') ? s.sh : (s.shieldTimer || 0);
    const frTimer = (typeof s.fr === 'number') ? s.fr : (s.freezeTimer || 0);
    const flTimer = (typeof s.fl === 'number') ? s.fl : (s.flyTimer || 0);
    const flAlt = (typeof s.fa === 'number') ? s.fa : (s.flyAlt || 0);
    const finished = (typeof s.f !== 'undefined') ? !!s.f : !!s.finished;
    const finishTime = (typeof s.ft === 'number') ? s.ft : (s.finishTime || 0);

    const nowMs = performance.now();
    const maxCap = (st.mode === 'knockout') ? (BBR.KNOCKOUT_CONFIG.trackLength + 120) : (finished ? (BBR.RACE_DISTANCE + 62) : BBR.RACE_DISTANCE);
    const clampedX = Math.max(-0.92, Math.min(0.92, laneX));
    const clampedD = Math.min(maxCap, Math.max(0, dist));
    const clampedV = Math.max(0, speed);
    const clampedL = Math.max(-0.16, Math.min(0.16, lean));

    r.netTargetLaneX = clampedX;
    r.netTargetDist = clampedD;
    r.netTargetSpeed = clampedV;
    r.netTargetLean = clampedL;
    r.netLastUpdate = nowMs;

    if (!Array.isArray(r.netBuf)) r.netBuf = [];
    // If multiple packets arrived in the same burst (same ms), overwrite latest to keep buffer clean
    if (r.netBuf.length > 0 && (nowMs - r.netBuf[r.netBuf.length - 1].t) < 8) {
      r.netBuf[r.netBuf.length - 1] = { t: nowMs, d: clampedD, x: clampedX, v: clampedV, l: clampedL };
    } else {
      r.netBuf.push({ t: nowMs, d: clampedD, x: clampedX, v: clampedV, l: clampedL });
      if (r.netBuf.length > 14) r.netBuf.shift();
    }

    if (!r.hasNetState || Math.abs(clampedD - r.dist) > 140) {
      r.laneX = clampedX;
      r.dist = clampedD;
      r.speed = clampedV;
      r.leanAngle = clampedL;
      r.netBuf = [{ t: nowMs, d: clampedD, x: clampedX, v: clampedV, l: clampedL }];
      r.hasNetState = true;
    }

    r.nitroActive = nitro;
    r.crashed = crashed;
    r.busted = busted;
    if (attTimer > r.attackTimer) {
      r.attackTimer = attTimer;
      r.attackDir = attDir;
    }
    r.shieldTimer = shTimer;
    r.freezeTimer = frTimer;
    r.flyTimer = flTimer;
    r.flyAlt = flAlt;

    const wasFinished = r.finished;
    r.finished = finished;
    if (finished && finishTime > 0) r.finishTime = finishTime;
    if (!wasFinished && r.finished) onRacerCrossedFinish(r);
  }

  function updateRemoteRacerMotion(r, dt) {
    if (r.netLaneLockTimer > 0) r.netLaneLockTimer = Math.max(0, r.netLaneLockTimer - dt);
    const nowMs = performance.now();
    const maxDistCap = (st.mode === 'knockout') ? (BBR.KNOCKOUT_CONFIG.trackLength + 120) : (r.finished ? (BBR.RACE_DISTANCE + 62) : BBR.RACE_DISTANCE);

    const buf = r.netBuf;
    let targetD = r.netTargetDist;
    let targetX = r.netTargetLaneX;
    let targetV = r.netTargetSpeed;
    let targetL = r.netTargetLean || 0;

    if (buf && buf.length > 0) {
      const renderTime = nowMs - MP_INTERP_DELAY_MS;
      // Trim old snapshots that are well behind renderTime (keep at least 2)
      while (buf.length > 2 && buf[1].t <= renderTime) {
        buf.shift();
      }

      if (buf.length >= 2 && buf[0].t <= renderTime && renderTime <= buf[1].t) {
        // Pure snapshot interpolation between two real packets — zero rubber-banding!
        const s0 = buf[0];
        const s1 = buf[1];
        const span = Math.max(1, s1.t - s0.t);
        const alpha = Math.max(0, Math.min(1, (renderTime - s0.t) / span));
        targetD = s0.d + (s1.d - s0.d) * alpha;
        targetX = s0.x + (s1.x - s0.x) * alpha;
        targetV = s0.v + (s1.v - s0.v) * alpha;
        targetL = s0.l + (s1.l - s0.l) * alpha;
      } else {
        // Brief network delay beyond latest snapshot: smooth damped extrapolation
        const last = buf[buf.length - 1];
        const extraSec = Math.max(0, Math.min(0.65, (renderTime - last.t) / 1000));
        const damp = extraSec > 0.25 ? Math.max(0.25, 1 - (extraSec - 0.25) * 1.4) : 1.0;
        const stepD = (!r.crashed && !r.busted && last.v > 0.5) ? (last.v * extraSec * damp) : 0;
        targetD = Math.min(maxDistCap, last.d + stepD);
        targetX = last.x;
        targetV = last.v;
        targetL = last.l;
      }
    }

    // Smooth speed & forward glide (never snaps backward on minor jitter)
    const spdBlend = 1 - Math.exp(-8.0 * dt);
    r.speed += (targetV - r.speed) * spdBlend;

    const errD = targetD - r.dist;
    if (Math.abs(errD) > 140) {
      r.dist = targetD;
    } else if (errD >= 0) {
      r.dist += errD * (1 - Math.exp(-12.0 * dt));
    } else if (errD > -16) {
      // Minor behind offset: hold forward gently instead of snapping bike backward
      r.dist = Math.max(r.dist, r.dist + errD * (1 - Math.exp(-2.5 * dt)));
    } else {
      r.dist += errD * (1 - Math.exp(-6.0 * dt));
    }
    r.dist = Math.min(maxDistCap, Math.max(0, r.dist));

    // Smooth lateral steering (paused briefly during local kick/shield knockback lock)
    if (r.netLaneLockTimer <= 0) {
      const laneBlend = 1 - Math.exp(-11.0 * dt);
      r.laneX += (targetX - r.laneX) * laneBlend;
    }
    r.laneX = Math.max(-0.92, Math.min(0.92, r.laneX));

    const goalLean = r.finished ? 0 : Math.max(-0.16, Math.min(0.16, targetL));
    r.leanAngle += (goalLean - r.leanAngle) * Math.min(1, 10.0 * dt);
  }

  BBR.applyRemoteState = function (peerId, s) {
    const r = st.racers.find(x => x.id === peerId);
    if (!r || r.isLocal) return;
    applyPacketToRemoteRacer(r, s);
  };

  BBR.applyRemoteAIState = function (bots, seq) {
    if (!Array.isArray(bots) || !st.raceRunning || BBR.mp.isHost) return;
    for (let i = 0; i < bots.length; i++) {
      const b = bots[i];
      if (!b || !b.id) continue;
      const r = st.racers.find(x => x.id === b.id && x.isAI);
      if (r) applyPacketToRemoteRacer(r, b, seq);
    }
  };

  BBR.applyRemoteKickAnim = function (peerId, dir) {
    const r = st.racers.find(x => x.id === peerId);
    if (!r || r.isLocal) return;
    r.attackTimer = 0.28;
    r.attackDir = dir >= 0 ? 1 : -1;
    const nowMs = performance.now();
    if (nowMs - (r._lastRemoteKickSfx || 0) > 150) {
      const sp = getSpatialAbilityParams(r.laneX, r.dist);
      if (sp.near) {
        r._lastRemoteKickSfx = nowMs;
        BBR.sfx.kick();
      }
    }
  };

  BBR.applyRemoteKickHit = function (msg) {
    if (!msg || !st.raceRunning) return;
    const target = st.racers.find(x => x.id === msg.targetId);
    const attacker = st.racers.find(x => x.id === msg.attackerId);
    const dir = msg.dir >= 0 ? 1 : -1;
    const force = Math.max(0.18, Math.min(0.55, Number(msg.force) || 0.36));
    const speedMul = Math.max(0.55, Math.min(0.92, Number(msg.speedMul) || 0.72));
    const attName = msg.attackerName || (attacker ? attacker.name : 'RIVAL');

    if (attacker && !attacker.isLocal) {
      attacker.attackTimer = 0.28;
      attacker.attackDir = dir;
    }
    if (!target || target.crashed || target.busted || target.finished) return;

    if (target.isLocal) {
      if (target.invincibleTimer > 0 || target.shieldTimer > 0 || target.flyTimer > 0) return;
      target.laneX += dir * force;
      target.speed *= speedMul;
      st.screenShake = Math.max(st.screenShake, 10);
      if (!attacker || (performance.now() - (attacker._lastRemoteKickSfx || 0) > 150)) {
        if (attacker) attacker._lastRemoteKickSfx = performance.now();
        BBR.sfx.kick();
      }
      spawnSparks(target.laneX, target.dist, '#ff3b5c', 16);
      st.floatingTexts.push({ text: `${attName} KICK!`, laneX: target.laneX, z: target.dist, color: '#fb7185', life: 0.95 });
      if (Math.abs(target.laneX) > 0.92) {
        target.laneX = Math.max(-0.92, Math.min(0.92, target.laneX));
        crashRacer(target);
      }
      sendLocalStateNow();
    } else if (BBR.mp.isHost && target.isAI) {
      // Host authoritatively applies a guest's kick onto an AI bot
      if (target.invincibleTimer > 0 || target.shieldTimer > 0 || target.flyTimer > 0) return;
      target.laneX += dir * force;
      target.speed *= speedMul;
      spawnSparks(target.laneX, target.dist, '#ff3b5c', 14);
      if (Math.abs(target.laneX) > 0.92) {
        target.laneX = Math.max(-0.92, Math.min(0.92, target.laneX));
        crashRacer(target);
      }
    } else {
      // Third-party observer visual feedback
      spawnSparks(target.laneX, target.dist, '#ff3b5c', 12);
    }
  };

  BBR.applyRemoteShieldHit = function (msg) {
    if (!msg || !st.raceRunning) return;
    const target = st.racers.find(x => x.id === msg.targetId);
    const attacker = st.racers.find(x => x.id === msg.attackerId);
    const dir = msg.dir >= 0 ? 1 : -1;
    const attName = msg.attackerName || (attacker ? attacker.name : 'RIVAL');
    if (!target || target.crashed || target.busted || target.finished) return;

    if (target.isLocal) {
      if (target.invincibleTimer > 0 || target.shieldTimer > 0 || target.flyTimer > 0) return;
      target.laneX = Math.max(-0.90, Math.min(0.90, target.laneX + dir * 0.42));
      crashRacer(target);
      st.floatingTexts.push({ text: `${attName} RAMMED YOU!`, laneX: target.laneX, z: target.dist, color: '#fbbf24', life: 1.05 });
      sendLocalStateNow();
    } else if (BBR.mp.isHost && target.isAI) {
      if (target.invincibleTimer > 0 || target.shieldTimer > 0 || target.flyTimer > 0) return;
      target.laneX = Math.max(-0.90, Math.min(0.90, target.laneX + dir * 0.45));
      crashRacer(target);
    } else {
      spawnSparks(target.laneX, target.dist, '#fbbf24', 16);
    }
  };

  function applyKnockoutElimination(victim, elimPlace) {
    if (!victim || victim.eliminated) return;
    victim.eliminated = true;
    victim.busted = true;
    victim.crashed = false;
    victim.speed = 0;
    victim.nitroActive = false;
    victim.elimPlace = elimPlace;
    if (!st.knockout.elimOrder.includes(victim.id)) {
      st.knockout.elimOrder.push(victim.id);
    }

    // Play the Busted sound (audio/busted.mp3) whenever a rider is knocked out!
    BBR.sfx.busted();
    st.screenShake = Math.max(st.screenShake, 14);
    spawnSparks(victim.laneX, victim.dist, '#f43f5e', 24);
    clearKnockoutWarnFlash();

    const ord = ['1st', '2nd', '3rd', '4th'][elimPlace - 1] || `${elimPlace}th`;
    BBR.showCallout(`💀 ${String(victim.name || 'RIDER').toUpperCase()} KNOCKED OUT! (${ord.toUpperCase()})`);

    if (victim.isLocal) {
      BBR.sfx.stopEngine();
      const pool = getSpectatePool();
      const leader = [...pool].sort((a, b) => b.dist - a.dist)[0];
      st.spectateTargetId = leader ? leader.id : null;

      canvas.classList.add('spectator-bw');
      resetAllInputs();
      document.getElementById('touch-controls').classList.add('hidden');
      const stTitle = document.getElementById('busted-stamp-title');
      const stSub = document.getElementById('busted-stamp-sub');
      const spTitle = document.getElementById('spectator-banner-title');
      if (stTitle) stTitle.textContent = '💀 KNOCKED OUT!';
      if (stSub) stSub.textContent = `ELIMINATED IN ${ord.toUpperCase()} PLACE`;
      if (spTitle) spTitle.textContent = '💀 KNOCKED OUT • SPECTATOR';
      const stamp = document.getElementById('busted-stamp');
      stamp.classList.remove('hidden');
      stamp.classList.add('flex');
      document.getElementById('spectator-banner').classList.remove('hidden');
      document.getElementById('btn-spectator-exit').textContent = 'EXIT';
    }
  }

  function crownKnockoutChampion(winner) {
    if (!winner || st.knockout.winnerId) return;
    st.knockout.winnerId = winner.id;
    winner.elimPlace = 1;
    winner.eliminated = false;
    winner.busted = false;
    winner.finished = true;
    winner.finishTime = st.raceElapsed;
    winner.nitroActive = false;

    // Ensure all non-champion riders are consistently marked out so clients never linger
    let nextPlace = st.racers.length;
    st.racers.forEach(r => {
      if (r.id === winner.id) return;
      r.eliminated = true;
      r.busted = true;
      r.speed = 0;
      r.nitroActive = false;
      if (!r.elimPlace) {
        r.elimPlace = Math.max(2, nextPlace--);
      }
      if (!st.knockout.elimOrder.includes(r.id)) {
        st.knockout.elimOrder.push(r.id);
      }
    });

    clearKnockoutWarnFlash();

    spawnScreenCornerCelebration(true);
    st.floatingTexts.push({
      text: `👑 KNOCKOUT CHAMPION: ${String(winner.name || 'WINNER').toUpperCase()}!`,
      laneX: winner.laneX * 0.35,
      z: winner.dist + 12,
      color: '#fef08a',
      life: 2.6
    });
    BBR.showCallout(`👑 ${String(winner.name || 'WINNER').toUpperCase()} WINS KNOCKOUT!`);
    if (winner.isLocal) {
      winner.engineStoppedAfterFinish = false;
      resetAllInputs();
      document.getElementById('touch-controls').classList.add('hidden');
      BBR.sfx.finishFanfare();
    } else if (BBR.sfx && typeof BBR.sfx.playFinishFireworks === 'function') {
      BBR.sfx.playFinishFireworks(0);
    }
    st.allDoneFinishDelay = 1.6;
  }

  BBR.applyRemoteKnockoutSync = function (msg) {
    if (!st.raceRunning || st.raceFinished || st.knockout.winnerId || st.mode !== 'knockout' || !msg) return;
    const ko = st.knockout;
    if (typeof msg.r === 'number' && msg.r >= ko.round) {
      ko.round = msg.r;
      if (typeof msg.dur === 'number' && msg.dur > 0) ko.roundDuration = msg.dur;
      if (typeof msg.t === 'number') {
        const diff = Math.abs(msg.t - ko.timeLeft);
        if (diff > 0.35) ko.timeLeft = Math.max(0, msg.t);
      }
    }
  };

  BBR.applyRemoteKnockoutElim = function (msg) {
    if (!st.raceRunning || st.raceFinished || st.mode !== 'knockout' || !msg) return;
    const victim = st.racers.find(x => x.id === msg.victimId);
    if (victim && !victim.eliminated) {
      applyKnockoutElimination(victim, msg.elimPlace || 4);
    }
    if (Array.isArray(msg.elimIds)) {
      msg.elimIds.forEach((eid, idx) => {
        const r = st.racers.find(x => x.id === eid);
        if (r && !r.eliminated) applyKnockoutElimination(r, idx + 2);
      });
    }
    if (typeof msg.nextRound === 'number') st.knockout.round = msg.nextRound;
    if (typeof msg.nextTime === 'number') {
      st.knockout.timeLeft = msg.nextTime;
      st.knockout.roundDuration = msg.nextTime;
      st.knockout.lastTickSec = 99;
    }
  };

  BBR.applyRemoteKnockoutWin = function (msg) {
    if (!st.raceRunning || st.mode !== 'knockout' || !msg) return;
    if (Array.isArray(msg.elimIds)) {
      msg.elimIds.forEach((eid, idx) => {
        const r = st.racers.find(x => x.id === eid);
        if (r && !r.eliminated) applyKnockoutElimination(r, idx + 2);
      });
    }
    if (msg.lastVictimId) {
      const lv = st.racers.find(x => x.id === msg.lastVictimId);
      if (lv && !lv.eliminated) applyKnockoutElimination(lv, 2);
    }
    const winner = st.racers.find(x => x.id === msg.winnerId);
    if (winner) {
      crownKnockoutChampion(winner);
      if (st.allDoneFinishDelay > 1.6) st.allDoneFinishDelay = 1.6;
    }
  };

  function markRemoteRacerDeparted(peerId, toastVerb) {
    if (!st.raceRunning) return;
    const r = st.racers.find(x => x.id === peerId);
    if (!r || r.isLocal || r.disconnected) return;
    r.disconnected = true;
    const aliveBefore = st.racers.filter(x => !x.eliminated && !x.busted).length;
    if (st.mode === 'knockout' && !r.eliminated) {
      r.eliminated = true;
      r.elimPlace = Math.max(2, aliveBefore);
      if (!st.knockout.elimOrder.includes(r.id)) st.knockout.elimOrder.push(r.id);
    }
    if (!r.finished) {
      r.busted = true;
      r.speed = 0;
      r.nitroActive = false;
    }
    BBR.showToast(`${r.name} ${toastVerb}`, 'info');

    if (st.mode === 'knockout' && BBR.mp.isHost && st.raceStarted && !st.raceFinished && !st.knockout.winnerId) {
      const aliveNow = st.racers.filter(x => !x.eliminated && !x.busted);
      if (aliveNow.length === 1) {
        crownKnockoutChampion(aliveNow[0]);
        BBR.broadcastMP({ type: 'ko_win', winnerId: aliveNow[0].id, lastVictimId: r.id });
      }
    }
  }

  BBR.handleRemotePlayerLeft = function (peerId) {
    markRemoteRacerDeparted(peerId, 'left the room.');
  };

  BBR.handleRemotePlayerExitedRace = function (peerId) {
    markRemoteRacerDeparted(peerId, 'exited to lobby.');
  };

  BBR.applyRemoteAbility = function (msg) {
    const owner = st.racers.find(r => r.id === msg.ownerId);
    const riderName = msg.ownerName || (owner ? owner.name : 'RIVAL');
    const srcLaneX = (typeof msg.laneX === 'number') ? msg.laneX : (owner ? owner.laneX : 0);
    const srcZ = (typeof msg.z === 'number') ? msg.z : (owner ? owner.dist : 0);
    const sp = getSpatialAbilityParams(srcLaneX, srcZ);

    if (st.localRacer && msg.ownerId !== st.localRacer.id && sp.near) {
      BBR.sfx.playAbilitySFX(msg.skillId, sp.pan, sp.volScale);
      showRivalAbilityAlert(riderName, msg.skillId, sp.relLaneX, sp.relDz);
    }

    if (msg.skillId === 'oil') {
      st.dynamicHazards.push({ type: 'pro_oil', ownerId: msg.ownerId, laneX: msg.laneX, z: msg.z, ttl: 4.5 });
    } else if (msg.skillId === 'spikes') {
      st.dynamicHazards.push({ type: 'pro_spikes', ownerId: msg.ownerId, laneX: msg.laneX, z: msg.z, ttl: 5.5 });
    } else if (msg.skillId === 'emp') {
      if (owner) owner.empRingTimer = 0.6;
      if (st.localRacer && !st.localRacer.busted && st.localRacer.shieldTimer <= 0 && st.localRacer.flyTimer <= 0 && st.localRacer.id !== msg.ownerId && Math.abs(st.localRacer.dist - msg.z) < 55) {
        st.localRacer.empJamTimer = 2.0;
        st.localRacer.laneX = Math.max(-0.90, Math.min(0.90, st.localRacer.laneX + (st.localRacer.laneX >= msg.laneX ? 0.32 : -0.32)));
        st.screenShake = Math.max(st.screenShake, 8);
        BBR.showCallout(`⚡ HIT BY ${riderName}'s EMP!`);
        sendLocalStateNow();
      }
    } else if (msg.skillId === 'shield') {
      if (owner) owner.shieldTimer = Math.max(owner.shieldTimer, 4.0);
    } else if (msg.skillId === 'freeze') {
      if (owner) owner.cryoRingTimer = 0.65;
      if (st.localRacer && !st.localRacer.busted && st.localRacer.flyTimer <= 0 && st.localRacer.shieldTimer <= 0 && st.localRacer.id !== msg.ownerId && Math.abs(st.localRacer.dist - msg.z) < 65) {
        st.localRacer.freezeTimer = 2.5;
        st.screenShake = Math.max(st.screenShake, 7);
        BBR.showCallout(`❄️ FROZEN BY ${riderName}!`);
        sendLocalStateNow();
      }
    } else if (msg.skillId === 'skyboost') {
      if (owner) owner.flyTimer = Math.max(owner.flyTimer, 4.0);
    }
  };

  function spawnSparks(laneX, z, color, count = 12) {
    for (let i = 0; i < count; i++) {
      st.particles.push({
        laneX, z, vx: (Math.random() - 0.5) * 1.6, vz: (Math.random() - 0.5) * 28,
        color, life: 0.45 + Math.random() * 0.35, size: 2.5 + Math.random() * 3
      });
    }
  }

  function triggerKick(r) {
    if (st.mode === 'timeattack') return;
    if (!st.raceStarted || r.crashed || r.busted || r.kickCooldown > 0 || r.flyTimer > 0 || r.flyAlt > 0.01) return;
    r.kickCooldown = 0.55;
    r.attackTimer = 0.28;
    const stats = BBR.getPlayerStats(r.bike);
    let hitSomething = false;

    if (r.isLocal && st.policeCar.active && Math.abs(st.policeCar.z - r.dist) < 22 && Math.abs(st.policeCar.laneX - r.laneX) < 0.48 * stats.kickMul) {
      const dir = st.policeCar.laneX >= r.laneX ? 1 : -1;
      r.attackDir = dir;
      st.policeCar.laneX = Math.max(-0.88, Math.min(0.88, st.policeCar.laneX + dir * 0.44 * stats.kickMul));
      st.policeCar.z -= 18;
      st.policeCar.speed *= 0.48;
      st.policeCar.stunTimer = 2.2;
      st.kickHits++;
      st.screenShake = 10;
      BBR.sfx.kick();
      spawnSparks(st.policeCar.laneX, st.policeCar.z, '#38bdf8', 18);
      st.floatingTexts.push({ text: 'COP SMASH! +10🪙', laneX: st.policeCar.laneX, z: st.policeCar.z, color: '#fbbf24', life: 1.0 });
      hitSomething = true;
    }

    let target = null;
    let minDist = 999;
    st.racers.forEach(o => {
      if (o === r || o.crashed || o.busted) return;
      const dz = Math.abs(o.dist - r.dist);
      const dx = Math.abs(o.laneX - r.laneX);
      const isRemoteTarget = BBR.mp.active && !isSimulatedLocally(o);
      const maxDz = isRemoteTarget ? 22 : 18;
      const maxDx = (isRemoteTarget ? 0.48 : 0.42) * stats.kickMul;
      if (dz < maxDz && dx < maxDx && dz < minDist) {
        minDist = dz; target = o;
      }
    });

    if (!hitSomething) {
      r.attackDir = target ? (target.laneX >= r.laneX ? 1 : -1) : (input.left ? -1 : 1);
      BBR.sfx.kick();
    }

    // Broadcast kick animation immediately in Multiplayer so rivals see the kick leg & hear SFX
    if (BBR.mp.active && r.isLocal) {
      BBR.broadcastMP({ type: 'kick_anim', dir: r.attackDir });
    }

    if (target && target.invincibleTimer <= 0 && target.shieldTimer <= 0 && target.flyTimer <= 0) {
      const kickForce = r.isAI ? 0.30 : (0.36 * stats.kickMul);
      const kickSpdMul = r.isAI ? 0.80 : 0.72;
      const targetIsRemote = !isSimulatedLocally(target);

      target.laneX = Math.max(-0.96, Math.min(0.96, target.laneX + r.attackDir * kickForce));
      target.speed *= kickSpdMul;
      if (targetIsRemote) {
        // Hold local knockback preview briefly until remote peer sends back authoritative knocked-back state
        target.netTargetLaneX = Math.max(-0.92, Math.min(0.92, target.laneX));
        target.netLaneLockTimer = 0.28;
      }

      spawnSparks(target.laneX, target.dist, '#ff3b5c', 14);
      if (r.isLocal) {
        st.kickHits++;
        st.screenShake = 8;
        const word = BBR.COMIC_WORDS[Math.floor(Math.random() * BBR.COMIC_WORDS.length)];
        st.floatingTexts.push({ text: `${word} +10🪙`, laneX: target.laneX, z: target.dist, color: '#fbbf24', life: 0.9 });
        if (BBR.mp.active && targetIsRemote) {
          BBR.broadcastMP({
            type: 'kick_hit',
            targetId: target.id,
            attackerId: r.id,
            attackerName: r.name,
            dir: r.attackDir,
            force: kickForce,
            speedMul: kickSpdMul,
            z: target.dist
          });
        }
      } else if (target.isLocal) {
        st.screenShake = 9;
        st.floatingTexts.push({ text: `${r.name} KICK!`, laneX: target.laneX, z: target.dist, color: '#fb7185', life: 0.9 });
      } else if (BBR.mp.active && BBR.mp.isHost && r.isAI && targetIsRemote) {
        // Host AI kicked an online friend -> transmit real kick impact to that friend!
        BBR.broadcastMP({
          type: 'kick_hit',
          targetId: target.id,
          attackerId: r.id,
          attackerName: r.name,
          dir: r.attackDir,
          force: kickForce,
          speedMul: kickSpdMul,
          z: target.dist
        });
      }

      if (!targetIsRemote && Math.abs(target.laneX) > 0.92) {
        target.laneX = Math.max(-0.92, Math.min(0.92, target.laneX));
        crashRacer(target);
      }
    }
  }

  function triggerProSkill(r) {
    if (!st.raceStarted || r.crashed || r.busted) return;
    const bike = BBR.BIKE_STYLES.find(b => b.id === r.bike);
    if (!bike || !bike.skill) return;
    const sk = bike.skill;

    // Nova Wing Sky Boost is strictly LOCKED inside Dark Tunnels!
    if (sk.id === 'skyboost' && isRacerInTunnel(r.dist)) {
      if (r.isLocal) {
        playTunnelBlockedBuzzer();
        BBR.showCallout('🚫 TUNNEL ROOF! SKY BOOST LOCKED');
      }
      return;
    }

    if (r.skillCooldown > 0) return;
    r.skillCooldown = r.isAI ? (BBR.SKILL_COOLDOWN + 2.5) : BBR.SKILL_COOLDOWN;

    const sp = r.isLocal
      ? { near: true, pan: 0, volScale: 1.0, relLaneX: 0, relDz: 0 }
      : getSpatialAbilityParams(r.laneX, r.dist);
    const nearLocal = sp.near;

    if (r.isLocal) {
      BBR.showCallout(sk.callout);
      triggerAbilityScreenFlash(sk.id, false);
    } else if (nearLocal) {
      st.floatingTexts.push({ text: `${sk.icon} ${sk.name.toUpperCase()}!`, laneX: r.laneX, z: r.dist + 8, color: sk.id === 'shield' ? '#fbbf24' : '#e879f9', life: 1.3 });
      showRivalAbilityAlert(r.name, sk.id, sp.relLaneX, sp.relDz);
    }

    if (nearLocal) {
      BBR.sfx.playAbilitySFX(sk.id, sp.pan, sp.volScale);
    }

    if (sk.id === 'oil') {
      st.dynamicHazards.push({ type: 'pro_oil', ownerId: r.id, laneX: r.laneX, z: r.dist - 14, ttl: 4.5 });
      if ((r.isLocal || (r.isAI && BBR.mp.isHost)) && BBR.mp.active) BBR.broadcastMP({ type: 'ability', skillId: 'oil', ownerId: r.id, ownerName: r.name, laneX: r.laneX, z: r.dist - 14 });
    } else if (sk.id === 'spikes') {
      st.dynamicHazards.push({ type: 'pro_spikes', ownerId: r.id, laneX: r.laneX, z: r.dist - 14, ttl: 5.5 });
      if ((r.isLocal || (r.isAI && BBR.mp.isHost)) && BBR.mp.active) BBR.broadcastMP({ type: 'ability', skillId: 'spikes', ownerId: r.id, ownerName: r.name, laneX: r.laneX, z: r.dist - 14 });
    } else if (sk.id === 'emp') {
      r.empRingTimer = 0.6;
      if (nearLocal) st.screenShake = Math.max(st.screenShake, 8);
      st.racers.forEach(o => {
        if (o !== r && !o.crashed && !o.busted && o.shieldTimer <= 0 && o.flyTimer <= 0 && o.flyAlt <= 0.01 && Math.abs(o.dist - r.dist) < 55) {
          o.empJamTimer = 2.0;
          o.laneX = Math.max(-0.88, Math.min(0.88, o.laneX + (o.laneX >= r.laneX ? 0.34 : -0.34)));
          spawnSparks(o.laneX, o.dist, '#00f5ff', 14);
          if (r.isLocal) {
            st.roadCoinsEarned += 10;
            BBR.sfx.coin();
            st.floatingTexts.push({ text: '⚡ EMP HIT! +10🪙', laneX: o.laneX, z: o.dist, color: '#fbbf24', life: 0.95 });
          }
          if (o.isLocal) BBR.showCallout(`⚡ HIT BY ${r.name}'s EMP!`);
        }
      });
      if (r.isLocal && st.policeCar.active && Math.abs(st.policeCar.z - r.dist) < 65) {
        st.policeCar.stunTimer = 3.2;
        st.policeCar.speed *= 0.4;
        st.policeCar.z -= 24;
        st.policeCar.laneX = Math.max(-0.85, Math.min(0.85, st.policeCar.laneX + (st.policeCar.laneX >= r.laneX ? 0.45 : -0.45)));
        st.roadCoinsEarned += 10;
        BBR.sfx.coin();
        spawnSparks(st.policeCar.laneX, st.policeCar.z, '#00f5ff', 22);
        st.floatingTexts.push({ text: 'COP EMP JAMMED! +10🪙', laneX: st.policeCar.laneX, z: st.policeCar.z, color: '#fbbf24', life: 1.0 });
      }
      if ((r.isLocal || (r.isAI && BBR.mp.isHost)) && BBR.mp.active) BBR.broadcastMP({ type: 'ability', skillId: 'emp', ownerId: r.id, ownerName: r.name, laneX: r.laneX, z: r.dist });
    } else if (sk.id === 'shield') {
      r.shieldTimer = 4.0;
      if ((r.isLocal || (r.isAI && BBR.mp.isHost)) && BBR.mp.active) BBR.broadcastMP({ type: 'ability', skillId: 'shield', ownerId: r.id, ownerName: r.name, laneX: r.laneX, z: r.dist });
    } else if (sk.id === 'freeze') {
      r.cryoRingTimer = 0.65;
      if (nearLocal) st.screenShake = Math.max(st.screenShake, 7);
      st.racers.forEach(o => {
        if (o !== r && !o.crashed && !o.busted && o.shieldTimer <= 0 && o.flyTimer <= 0 && o.flyAlt <= 0.01 && Math.abs(o.dist - r.dist) < 65) {
          o.freezeTimer = 2.5;
          o.speed *= 0.55;
          spawnSparks(o.laneX, o.dist, '#7dd3fc', 16);
          if (r.isLocal) {
            st.roadCoinsEarned += 10;
            BBR.sfx.coin();
            st.floatingTexts.push({ text: '❄️ FROZEN! +10🪙', laneX: o.laneX, z: o.dist, color: '#fbbf24', life: 0.95 });
          }
          if (o.isLocal) BBR.showCallout(`❄️ FROZEN BY ${r.name}!`);
        }
      });
      if (r.isLocal && st.policeCar.active && Math.abs(st.policeCar.z - r.dist) < 75) {
        st.policeCar.freezeTimer = 2.8;
        st.policeCar.speed *= 0.45;
        st.roadCoinsEarned += 10;
        BBR.sfx.coin();
        spawnSparks(st.policeCar.laneX, st.policeCar.z, '#7dd3fc', 22);
        st.floatingTexts.push({ text: 'COP FROZEN! +10🪙', laneX: st.policeCar.laneX, z: st.policeCar.z, color: '#fbbf24', life: 1.0 });
      }
      if ((r.isLocal || (r.isAI && BBR.mp.isHost)) && BBR.mp.active) BBR.broadcastMP({ type: 'ability', skillId: 'freeze', ownerId: r.id, ownerName: r.name, laneX: r.laneX, z: r.dist });
    } else if (sk.id === 'skyboost') {
      r.flyTimer = 4.0;
      if (nearLocal) st.screenShake = Math.max(st.screenShake, 5);
      spawnSparks(r.laneX, r.dist, '#fbbf24', 18);
      spawnSparks(r.laneX, r.dist, '#a855f7', 14);
      if ((r.isLocal || (r.isAI && BBR.mp.isHost)) && BBR.mp.active) BBR.broadcastMP({ type: 'ability', skillId: 'skyboost', ownerId: r.id, ownerName: r.name, laneX: r.laneX, z: r.dist });
    }
  }

  function crashRacer(r, opts = {}) {
    if (r.crashed || r.busted || r.invincibleTimer > 0) return;

    // 2-Strike Police BUSTED check for local player (Construction Area crashes do NOT count!)
    if (r.isLocal && st.policeCar.active && !opts.ignorePoliceStrike) {
      st.policeCar.strikes++;
      updatePoliceBadge();
      if (st.policeCar.strikes >= 2) {
        triggerBustedLocal();
        return;
      } else {
        BBR.showCallout('⚠️ POLICE CLOSING IN! (1/2) — 1 MORE CRASH = BUSTED!');
        st.policeCar.z = Math.max(st.policeCar.z, r.dist - 22);
      }
    }

    r.crashed = true; r.crashTimer = BBR.CRASH_DURATION; r.speed = 8; r.nitroActive = false;
    spawnSparks(r.laneX, r.dist, '#fb923c', 22);
    if (r.isLocal) {
      BBR.sfx.crash(); st.screenShake = 14;
      st.floatingTexts.push({ text: 'CRASH!', laneX: r.laneX, z: r.dist, color: '#ff3b5c', life: 1.0 });
      sendLocalStateNow();
    }
  }

  function setSkipResultsBtnVisible(show) {
    let btn = document.getElementById('btn-skip-to-results');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'btn-skip-to-results';
      btn.type = 'button';
      btn.textContent = '⏭️ SKIP TO RESULTS';
      btn.className = 'btn-arcade fixed left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-2xl font-arcade text-xs font-black bg-amber-400 text-slate-950 border-2 border-amber-200 shadow-xl shadow-amber-500/30 hidden';
      btn.style.top = '156px';
      btn.addEventListener('click', () => {
        if (st.raceRunning && st.localRacer && st.localRacer.finished && !st.raceFinished) {
          finishRace();
        }
      });
      document.body.appendChild(btn);
    }
    btn.classList.toggle('hidden', !show);
  }

  function finishRace() {
    if (st.raceFinished) return;
    st.raceFinished = true;
    BBR.sfx.stopEngine(); BBR.sfx.stopMusic(); BBR.sfx.stopRain(); BBR.sfx.stopSiren(); BBR.sfx.stopOpponentEngines(); BBR.sfx.stopConstruction(); BBR.sfx.setTunnelReverb(0);
    clearAbilityAlerts();
    setSkipResultsBtnVisible(false);
    BBR.setRainActive(false); setPoliceActive(false);

    const taWrap = document.getElementById('hud-ta-timer-wrap');
    if (taWrap) taWrap.classList.add('hidden');
    document.getElementById('hud-race').classList.add('hidden');
    document.getElementById('touch-controls').classList.add('hidden');
    document.getElementById('spectator-banner').classList.add('hidden');
    document.getElementById('screen-finish').classList.remove('hidden');
    document.getElementById('screen-finish').classList.add('flex');

    const replayBtn = document.getElementById('btn-finish-replay');
    const bonusLbl = document.getElementById('finish-bonus-label');
    const stBox = document.getElementById('finish-standings');
    stBox.innerHTML = '';

    // =========================================================================
    // TIME ATTACK MODE FINISH / TIME-UP SCREEN
    // =========================================================================
    if (st.mode === 'timeattack') {
      const ta = st.timeAttack;
      const r = st.localRacer;
      const medalsCfg = BBR.TIME_ATTACK_CONFIG.medals;
      const cleared = !ta.timedOut && r && r.finished;

      let medalKey = null;
      let medalObj = null;
      let medalBonus = 0;

      if (cleared) {
        const finalSec = r.finishTime || st.raceElapsed;
        if (finalSec <= medalsCfg.gold.maxSec) medalKey = 'gold';
        else if (finalSec <= medalsCfg.silver.maxSec) medalKey = 'silver';
        else medalKey = 'bronze';
        medalObj = medalsCfg[medalKey];
        medalBonus = medalObj.bonusCoins;
        ta.medal = medalKey;

        if (!BBR.saveData.timeAttack) {
          BBR.saveData.timeAttack = { bestTime: null, bestMedal: null, clears: 0 };
        }
        BBR.saveData.timeAttack.clears = (BBR.saveData.timeAttack.clears || 0) + 1;
        if (BBR.saveData.timeAttack.bestTime === null || finalSec < BBR.saveData.timeAttack.bestTime) {
          BBR.saveData.timeAttack.bestTime = Math.round(finalSec * 100) / 100;
          ta.isNewBest = true;
        }
        const rankMap = { gold: 3, silver: 2, bronze: 1 };
        const prevRank = rankMap[BBR.saveData.timeAttack.bestMedal] || 0;
        if ((rankMap[medalKey] || 0) > prevRank) {
          BBR.saveData.timeAttack.bestMedal = medalKey;
        }
      }

      const bonusTotal = ta.cpBonusCoins + medalBonus;
      const grandTotal = st.roadCoinsEarned + bonusTotal;
      BBR.saveData.coins += grandTotal;
      BBR.persistSave();
      updateHomeHubMetadata();

      document.getElementById('finish-trophy').textContent = cleared ? medalObj.icon : '⏱️';
      document.getElementById('finish-title').textContent = cleared
        ? `${medalObj.name} MEDAL!${ta.isNewBest ? ' ★ NEW BEST!' : ''}`
        : 'TIME UP!';
      document.getElementById('finish-subtitle').textContent = cleared
        ? `Final Time: ${formatTimePrecise(r.finishTime || st.raceElapsed)} • Time Left: +${ta.timeLeft.toFixed(1)}s`
        : `Reached ${Math.floor(r ? r.dist : 0).toLocaleString()}m / 10,000m • Checkpoints: ${ta.nextCpIdx}/${ta.checkpoints.length}`;

      if (bonusLbl) bonusLbl.textContent = cleared ? 'CP & Medal Bonus' : 'Checkpoint Bonus';
      document.getElementById('finish-road-coins').textContent = `+${st.roadCoinsEarned}`;
      document.getElementById('finish-bonus-coins').textContent = `+${bonusTotal}`;
      document.getElementById('finish-total-coins').textContent = grandTotal;
      document.getElementById('btn-finish-home').textContent = '🏁 MODE SELECT';
      if (replayBtn) {
        replayBtn.classList.remove('hidden');
        replayBtn.textContent = '🔄 RETRY TIME ATTACK';
      }

      const bestRec = BBR.saveData.timeAttack && BBR.saveData.timeAttack.bestTime
        ? formatTimePrecise(BBR.saveData.timeAttack.bestTime)
        : '--:--';

      const rows = [
        {
          label: '⏱️ Finish / Elapsed Time',
          val: cleared ? formatTimePrecise(r.finishTime || st.raceElapsed) : formatTimePrecise(st.raceElapsed),
          hi: cleared
        },
        {
          label: '⚡ Checkpoints Cleared',
          val: `${ta.nextCpIdx} / ${ta.checkpoints.length} (+${ta.cpBonusCoins} 🪙)`,
          hi: false
        },
        {
          label: cleared ? `${medalObj.icon} Medal Reward` : '🎯 Gold Target',
          val: cleared ? `${medalObj.name} (+${medalBonus} 🪙)` : `≤ ${formatTime(medalsCfg.gold.maxSec)}`,
          hi: cleared
        },
        {
          label: '🏆 Personal Best',
          val: bestRec + (ta.isNewBest ? ' ★' : ''),
          hi: ta.isNewBest
        }
      ];
      rows.forEach(item => {
        const row = document.createElement('div');
        row.className = `rounded-xl px-3 py-2 flex items-center justify-between border ${item.hi ? 'bg-amber-500/15 border-amber-400/60' : 'bg-slate-900/85 border-slate-700/70'}`;
        row.innerHTML = `
          <span class="text-xs font-bold text-slate-200">${item.label}</span>
          <span class="font-arcade text-[11px] font-black ${item.hi ? 'text-amber-300' : 'text-cyan-300'}">${item.val}</span>
        `;
        stBox.appendChild(row);
      });
      return;
    }

    // =========================================================================
    // KNOCKOUT MODE FINISH SCREEN (Solo vs AI & Online Multiplayer)
    // =========================================================================
    if (st.mode === 'knockout') {
      const koWrapFin = document.getElementById('hud-ko-timer-wrap');
      if (koWrapFin) koWrapFin.classList.add('hidden');
      const koAliveFin = document.getElementById('hud-ko-alive-box');
      if (koAliveFin) koAliveFin.classList.add('hidden');
      clearKnockoutWarnFlash();

      const sortedKO = [...st.racers].sort((a, b) => {
        const pa = a.elimPlace || (a.eliminated ? 99 : 1);
        const pb = b.elimPlace || (b.eliminated ? 99 : 1);
        if (pa !== pb) return pa - pb;
        return b.dist - a.dist;
      });
      const myRank = sortedKO.findIndex(r => r.isLocal) + 1;
      const bonuses = (BBR.KNOCKOUT_CONFIG && BBR.KNOCKOUT_CONFIG.placeBonuses) || [250, 150, 90, 50];
      const placeBonus = bonuses[myRank - 1] || 50;
      const kickBonus = st.kickHits * 10;
      const bonusTotal = placeBonus + kickBonus;
      const grandTotal = st.roadCoinsEarned + bonusTotal;

      if (!BBR.saveData.knockout) BBR.saveData.knockout = { wins: 0, played: 0 };
      BBR.saveData.knockout.played = (BBR.saveData.knockout.played || 0) + 1;
      if (myRank === 1) BBR.saveData.knockout.wins = (BBR.saveData.knockout.wins || 0) + 1;

      BBR.saveData.coins += grandTotal;
      BBR.persistSave();
      updateHomeHubMetadata();

      const ord = ['1st', '2nd', '3rd', '4th'][myRank - 1] || `${myRank}th`;
      document.getElementById('finish-trophy').textContent = myRank === 1 ? '👑' : (myRank === 2 ? '🥈' : (myRank === 3 ? '🥉' : '💀'));
      document.getElementById('finish-title').textContent = myRank === 1
        ? 'KNOCKOUT CHAMPION!'
        : `KNOCKED OUT (${ord.toUpperCase()})`;
      document.getElementById('finish-subtitle').textContent = `Survived: ${formatTime(st.raceElapsed)} • Kicks: ${st.kickHits} (+${kickBonus} 🪙)`;
      if (bonusLbl) bonusLbl.textContent = 'Survival & Kick Bonus';
      document.getElementById('finish-road-coins').textContent = `+${st.roadCoinsEarned}`;
      document.getElementById('finish-bonus-coins').textContent = `+${bonusTotal}`;
      document.getElementById('finish-total-coins').textContent = grandTotal;
      document.getElementById('btn-finish-home').textContent = BBR.mp.active ? '🏁 BACK TO LOBBY' : '🏁 MODE SELECT';
      if (replayBtn) {
        replayBtn.classList.toggle('hidden', !!BBR.mp.active);
        replayBtn.textContent = '🔄 PLAY KNOCKOUT AGAIN';
      }

      sortedKO.forEach((r, idx) => {
        const row = document.createElement('div');
        const tag = idx === 0 ? '👑 WINNER' : '💀 OUT';
        row.className = `rounded-xl px-3 py-2 flex items-center justify-between border ${r.isLocal ? 'bg-amber-500/15 border-amber-400/60' : 'bg-slate-900/85 border-slate-700/70'}`;
        row.innerHTML = `
          <div class="flex items-center gap-2">
            <span class="font-arcade text-xs font-black text-amber-300">#${idx + 1}</span>
            <span class="text-xs font-bold text-white">${r.name}</span>
          </div>
          <span class="font-arcade text-[10px] ${idx === 0 ? 'text-amber-300 font-black' : 'text-rose-300'}">${tag} • ${Math.floor(r.dist)}m</span>
        `;
        stBox.appendChild(row);
      });
      return;
    }

    // =========================================================================
    // CLASSIC RACE & MULTIPLAYER FINISH SCREEN
    // =========================================================================
    if (!(st.localRacer && st.localRacer.busted) && !(st.localRacer && st.localRacer.finished)) {
      BBR.sfx.finishFanfare();
    }

    const sorted = [...st.racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.dist - a.dist;
    });
    const myRank = sorted.findIndex(r => r.isLocal) + 1;
    const placeBonus = st.localRacer && st.localRacer.busted ? 0 : ([200, 130, 80, 40][myRank - 1] || 40);
    const kickBonus = st.kickHits * 10;
    const bonusTotal = placeBonus + kickBonus;
    const grandTotal = st.roadCoinsEarned + bonusTotal;

    if (!(st.localRacer && st.localRacer.busted && !BBR.mp.active)) {
      BBR.saveData.coins += grandTotal;
      BBR.persistSave();
    }

    const ordinal = ['1st', '2nd', '3rd', '4th'][myRank - 1] || `${myRank}th`;
    document.getElementById('finish-trophy').textContent = (st.localRacer && st.localRacer.busted) ? '🚔' : (myRank === 1 ? '🏆' : (myRank === 2 ? '🥈' : '🥉'));
    document.getElementById('finish-title').textContent = (st.localRacer && st.localRacer.busted)
      ? 'BUSTED BY POLICE!'
      : (myRank === 1 ? 'VICTORY! 1ST PLACE!' : `FINISHED ${ordinal.toUpperCase()}!`);
    document.getElementById('finish-subtitle').textContent = `Time: ${formatTime(st.raceElapsed)} • Kicks: ${st.kickHits} (+${kickBonus} 🪙)`;
    if (bonusLbl) bonusLbl.textContent = 'Finish & Kick Bonus';
    document.getElementById('finish-road-coins').textContent = `+${st.roadCoinsEarned}`;
    document.getElementById('finish-bonus-coins').textContent = `+${bonusTotal}`;
    document.getElementById('finish-total-coins').textContent = grandTotal;
    document.getElementById('btn-finish-home').textContent = BBR.mp.active ? '🏁 BACK TO LOBBY' : '🏁 MODE SELECT';
    if (replayBtn) {
      replayBtn.classList.toggle('hidden', !!BBR.mp.active);
      replayBtn.textContent = '🔄 PLAY AGAIN';
    }

    sorted.forEach((r, idx) => {
      const row = document.createElement('div');
      row.className = `rounded-xl px-3 py-2 flex items-center justify-between border ${r.isLocal ? 'bg-amber-500/15 border-amber-400/60' : 'bg-slate-900/85 border-slate-700/70'}`;
      row.innerHTML = `
        <div class="flex items-center gap-2">
          <span class="font-arcade text-xs font-black text-amber-300">#${idx + 1}</span>
          <span class="text-xs font-bold text-white">${r.name} ${r.busted ? '🚔' : ''}</span>
        </div>
        <span class="font-arcade text-[10px] text-cyan-300">${Math.min(BBR.RACE_DISTANCE, Math.floor(r.dist))}m</span>
      `;
      stBox.appendChild(row);
    });
  }

  // =========================================================================
  // MAIN UPDATE LOOP
  // =========================================================================
  function updateRace(dt, now) {
    if (!st.raceRunning) return;
    if (st.raceStarted && !st.raceFinished) st.raceElapsed += dt;
    if (st.screenShake > 0) st.screenShake = Math.max(0, st.screenShake - 32 * dt);

    // Random Dynamic Rain Controller
    if (st.raceStarted && !st.raceFinished && (!BBR.mp.active || BBR.mp.isHost)) {
      st.rainState.nextToggleTimer -= dt;
      if (st.rainState.nextToggleTimer <= 0) {
        const nextState = !st.rainState.active;
        BBR.setRainActive(nextState);
        st.rainState.nextToggleTimer = nextState ? (16 + Math.random() * 8) : (22 + Math.random() * 20);
        if (BBR.mp.active && BBR.mp.isHost) BBR.broadcastMP({ type: 'rain_sync', active: nextState });
      }
    }
    if (st.rainState.thunderFlash > 0) {
      st.rainState.thunderFlash = Math.max(0, st.rainState.thunderFlash - 2.6 * dt);
    }
    if (st.rainState.thunderBolt) {
      st.rainState.thunderBolt.life -= dt;
      if (st.rainState.thunderBolt.life <= 0) st.rainState.thunderBolt = null;
    }
    if (st.rainState.active) {
      st.rainState.drops.forEach(d => {
        d.y += d.spd * dt;
        d.x -= d.spd * 0.22 * dt;
        if (d.y > ch + 20) { d.y = -20; d.x = Math.random() * (cw + 120); }
      });
      if (st.raceStarted && !st.raceFinished) {
        st.rainState.nextThunderTimer -= dt;
        if (st.rainState.nextThunderTimer <= 0) {
          triggerThunderstormBolt();
          st.rainState.nextThunderTimer = 4.5 + Math.random() * 6.5;
        }
      }
    }

    // Police Chase Logic (Classic Race Only — Disabled in Time Attack & Knockout)
    if (st.mode === 'classic' && st.raceStarted && !st.raceFinished && st.localRacer && !st.localRacer.busted) {
      if (!st.policeCar.active) {
        st.policeCar.nextSpawnTimer -= dt;
        if (st.policeCar.nextSpawnTimer <= 0 && st.localRacer.dist > 500 && st.localRacer.dist < BBR.RACE_DISTANCE - 700) {
          st.policeCar.z = st.localRacer.dist - 55;
          st.policeCar.laneX = st.localRacer.laneX > 0 ? -0.45 : 0.45;
          const copSpawnCz = isPointInConstructionZone(st.policeCar.laneX, st.policeCar.z, 35, 0.24);
          if (copSpawnCz) st.policeCar.laneX = copSpawnCz.side === 'left' ? 0.46 : -0.46;
          st.policeCar.speed = st.localRacer.speed + 14;
          st.policeCar.chaseTimer = 20 + Math.random() * 8;
          st.policeCar.stunTimer = 0; st.policeCar.spinTimer = 0; st.policeCar.punctureTimer = 0;
          st.policeCar.strikes = 0;
          setPoliceActive(true);
        }
      } else {
        st.policeCar.chaseTimer -= dt;
        if (st.policeCar.stunTimer > 0) st.policeCar.stunTimer = Math.max(0, st.policeCar.stunTimer - dt);
        if (st.policeCar.spinTimer > 0) st.policeCar.spinTimer = Math.max(0, st.policeCar.spinTimer - dt);
        if (st.policeCar.punctureTimer > 0) st.policeCar.punctureTimer = Math.max(0, st.policeCar.punctureTimer - dt);
        if (st.policeCar.freezeTimer > 0) st.policeCar.freezeTimer = Math.max(0, st.policeCar.freezeTimer - dt);

        let targetCopSpeed = st.localRacer.speed + (st.policeCar.z < st.localRacer.dist - 4 ? 13 : -2);
        if (st.policeCar.stunTimer > 0 || st.policeCar.spinTimer > 0 || st.policeCar.freezeTimer > 0) targetCopSpeed = Math.max(16, st.localRacer.speed * 0.48);
        else if (st.policeCar.punctureTimer > 0) targetCopSpeed = Math.max(24, st.localRacer.speed * 0.68);

        st.policeCar.speed += (targetCopSpeed - st.policeCar.speed) * Math.min(1, 3.2 * dt);
        st.policeCar.z += st.policeCar.speed * dt;

        if (st.policeCar.stunTimer <= 0 && st.policeCar.spinTimer <= 0) {
          const dx = st.localRacer.laneX - st.policeCar.laneX;
          st.policeCar.laneX += Math.sign(dx) * Math.min(Math.abs(dx), 0.92 * dt);
        }

        // Police Cruiser strictly avoids entering any Construction Area
        for (let i = 0; i < st.constructionZones.length; i++) {
          const cz = st.constructionZones[i];
          if (st.policeCar.z >= cz.start - 115 && st.policeCar.z <= cz.end + 20) {
            const blocked = (cz.side === 'left' && st.policeCar.laneX < cz.laneMax + 0.24) ||
                            (cz.side === 'right' && st.policeCar.laneX > cz.laneMin - 0.24);
            if (blocked) {
              const safeLane = cz.side === 'left' ? 0.44 : -0.44;
              const diff = safeLane - st.policeCar.laneX;
              st.policeCar.laneX += Math.sign(diff) * Math.min(Math.abs(diff), 2.5 * dt);
              // Hard clamp alongside the zone so the police car never clips inside
              if (st.policeCar.z >= cz.start - 14 && st.policeCar.z <= cz.end + 14) {
                if (cz.side === 'left') st.policeCar.laneX = Math.max(cz.laneMax + 0.22, st.policeCar.laneX);
                else st.policeCar.laneX = Math.min(cz.laneMin - 0.22, st.policeCar.laneX);
              }
            }
          }
        }

        // Dynamic Pro Hazards hitting Police Car
        st.dynamicHazards.forEach(h => {
          if (Math.abs(h.z - st.policeCar.z) < 16 && Math.abs(h.laneX - st.policeCar.laneX) < 0.30) {
            const isMine = st.localRacer && h.ownerId === st.localRacer.id;
            if (h.type === 'pro_oil' && st.policeCar.spinTimer <= 0) {
              st.policeCar.spinTimer = 2.6;
              st.policeCar.speed *= 0.5;
              BBR.sfx.oilSkid();
              if (isMine) { st.roadCoinsEarned += 10; BBR.sfx.coin(); }
              st.floatingTexts.push({ text: isMine ? 'COP SPUN OUT! +10🪙' : 'COP SPUN OUT!', laneX: st.policeCar.laneX, z: st.policeCar.z, color: isMine ? '#fbbf24' : '#c084fc', life: 1.0 });
            } else if (h.type === 'pro_spikes' && st.policeCar.punctureTimer <= 0) {
              st.policeCar.punctureTimer = 3.2;
              st.policeCar.speed *= 0.55;
              BBR.sfx.oilSkid();
              if (isMine) { st.roadCoinsEarned += 10; BBR.sfx.coin(); }
              spawnSparks(st.policeCar.laneX, st.policeCar.z, '#f97316', 16);
              st.floatingTexts.push({ text: isMine ? 'COP PUNCTURED! +10🪙' : 'COP PUNCTURED!', laneX: st.policeCar.laneX, z: st.policeCar.z, color: isMine ? '#fbbf24' : '#f97316', life: 1.0 });
            }
          }
        });

        // Police vs Local Player Contact
        const dzCop = Math.abs(st.policeCar.z - st.localRacer.dist);
        const dxCop = Math.abs(st.policeCar.laneX - st.localRacer.laneX);
        if (dzCop < 17 && dxCop < 0.28 && !st.localRacer.crashed && st.localRacer.flyTimer <= 0) {
          if (st.localRacer.shieldTimer > 0) {
            st.policeCar.z -= 32;
            st.policeCar.laneX = Math.max(-0.88, Math.min(0.88, st.policeCar.laneX + (st.policeCar.laneX >= st.localRacer.laneX ? 0.55 : -0.55)));
            st.policeCar.stunTimer = 3.0;
            st.policeCar.spinTimer = 2.0;
            st.roadCoinsEarned += 10;
            st.screenShake = 12;
            BBR.sfx.kick();
            BBR.sfx.coin();
            spawnSparks(st.policeCar.laneX, st.policeCar.z, '#fbbf24', 24);
            st.floatingTexts.push({ text: 'SHIELD RAMMED COP! +10🪙', laneX: st.policeCar.laneX, z: st.policeCar.z, color: '#fbbf24', life: 1.0 });
          } else if (st.policeCar.stunTimer <= 0 && st.policeCar.spinTimer <= 0) {
            // Police ram nudges player & slows them
            st.localRacer.speed *= (1 - 0.42 * dt);
            st.localRacer.laneX = Math.max(-0.90, Math.min(0.90, st.localRacer.laneX + (st.localRacer.laneX >= st.policeCar.laneX ? 0.4 : -0.4) * dt));
          }
        }

        if (st.policeCar.chaseTimer <= 0 || st.localRacer.dist - st.policeCar.z > 130) {
          setPoliceActive(false);
          st.policeCar.nextSpawnTimer = 26 + Math.random() * 18;
        }
      }
    }

    for (let i = st.dynamicHazards.length - 1; i >= 0; i--) {
      st.dynamicHazards[i].ttl -= dt;
      if (st.dynamicHazards[i].ttl <= 0) st.dynamicHazards.splice(i, 1);
    }

    if (st.raceStarted) {
      st.trafficCars.forEach(c => {
        if (c.smashed) return;
        c.z += c.speed * dt;
        // Traffic vehicles strictly avoid entering any Construction Area
        for (let i = 0; i < st.constructionZones.length; i++) {
          const cz = st.constructionZones[i];
          if (c.z >= cz.start - 110 && c.z <= cz.end + 20) {
            const blocked = (cz.side === 'left' && c.laneX < cz.laneMax + 0.22) ||
                            (cz.side === 'right' && c.laneX > cz.laneMin - 0.22);
            if (blocked) {
              const safeLane = cz.side === 'left' ? 0.42 : -0.42;
              const diff = safeLane - c.laneX;
              c.laneX += Math.sign(diff) * Math.min(Math.abs(diff), 1.85 * dt);
              // Hard clamp if already alongside the zone so it never clips inside
              if (c.z >= cz.start - 12 && c.z <= cz.end + 12) {
                if (cz.side === 'left') c.laneX = Math.max(cz.laneMax + 0.20, c.laneX);
                else c.laneX = Math.min(cz.laneMin - 0.20, c.laneX);
              }
            }
          }
        }
      });
    }

    st.racers.forEach(r => {
      if (r.attackTimer > 0) r.attackTimer = Math.max(0, r.attackTimer - dt);
      if (r.kickCooldown > 0) r.kickCooldown = Math.max(0, r.kickCooldown - dt);
      if (r.aiShieldHitCd > 0) r.aiShieldHitCd = Math.max(0, r.aiShieldHitCd - dt);
      if (r.skillCooldown > 0) r.skillCooldown = Math.max(0, r.skillCooldown - dt);
      if (r.invincibleTimer > 0) r.invincibleTimer = Math.max(0, r.invincibleTimer - dt);
      if (r.shieldTimer > 0) r.shieldTimer = Math.max(0, r.shieldTimer - dt);
      if (r.empRingTimer > 0) r.empRingTimer = Math.max(0, r.empRingTimer - dt);
      if (r.empJamTimer > 0) r.empJamTimer = Math.max(0, r.empJamTimer - dt);
      if (r.punctureTimer > 0) r.punctureTimer = Math.max(0, r.punctureTimer - dt);
      if (r.skidTimer > 0) r.skidTimer = Math.max(0, r.skidTimer - dt);
      if (r.freezeTimer > 0) r.freezeTimer = Math.max(0, r.freezeTimer - dt);
      if (r.cryoRingTimer > 0) r.cryoRingTimer = Math.max(0, r.cryoRingTimer - dt);
      if (r.flyTimer > 0) {
        // Auto-land smoothly BEFORE entering a tunnel roof while airborne
        const tunnelLookahead = Math.max(40, r.speed * 0.45);
        if (isApproachingOrInTunnel(r.dist, tunnelLookahead) && r.flyTimer > 0.42) {
          r.flyTimer = 0.42;
          if (r.isLocal) BBR.showCallout('🚇 TUNNEL AHEAD — AUTO LANDING!');
        } else if (isRacerInTunnel(r.dist) && r.flyTimer > 0.12) {
          r.flyTimer = 0.12;
        }
        const prevFly = r.flyTimer;
        r.flyTimer = Math.max(0, r.flyTimer - dt);
        if (r.flyTimer > 3.55) r.flyAlt = (4.0 - r.flyTimer) / 0.45;
        else if (r.flyTimer < 0.45) r.flyAlt = r.flyTimer / 0.45;
        else r.flyAlt = 1.0;
        // Safe landing check when touching down
        if (prevFly > 0 && r.flyTimer === 0) {
          r.flyAlt = 0;
          const landCz = isPointInConstructionZone(r.laneX, r.dist, 12, 0.14);
          if (landCz) {
            r.laneX = landCz.side === 'left' ? 0.38 : -0.38;
            r.invincibleTimer = Math.max(r.invincibleTimer, 0.8);
          }
        }
      } else if (!r.hasNetState) {
        r.flyAlt = 0;
      }
      if (r.emojiTimer > 0) r.emojiTimer = Math.max(0, r.emojiTimer - dt);

      if (!st.raceStarted || r.busted) return;

      // Time Attack Timed-Out Smooth Stop (never crosses finish line after time expires)
      if (st.mode === 'timeattack' && st.timeAttack.timedOut && r.isLocal) {
        r.nitroActive = false;
        r.crashed = false;
        r.leanAngle += (0 - r.leanAngle) * Math.min(1, 6.0 * dt);
        if (r.speed > 1.8) {
          const decel = 22.0 + r.speed * 1.15;
          r.speed = Math.max(0, r.speed - decel * dt);
          r.dist = Math.min(BBR.RACE_DISTANCE - 1, r.dist + r.speed * dt);
          if (!r.engineStoppedAfterFinish) {
            BBR.sfx.updateEngine(Math.max(0.1, r.speed / 95), false);
          }
        } else {
          r.speed = 0;
          if (!r.engineStoppedAfterFinish) {
            r.engineStoppedAfterFinish = true;
            BBR.sfx.stopEngine();
          }
        }
        return;
      }

      // Smooth Post-Finish Roll-Out: bikes glide ~30-50m past the finish line & brake to a natural halt
      if (r.finished) {
        r.nitroActive = false;
        r.crashed = false;
        if (isSimulatedLocally(r)) {
          r.leanAngle += (0 - r.leanAngle) * Math.min(1, 6.0 * dt);
          if (r.speed > 1.8) {
            const decel = 12.5 + r.speed * 0.90 + (r.speed * r.speed) * 0.0115;
            r.speed = Math.max(0, r.speed - decel * dt);
            const maxRollDist = st.mode === 'knockout' ? (BBR.KNOCKOUT_CONFIG.trackLength + 120) : (BBR.RACE_DISTANCE + 62);
            r.dist = Math.min(maxRollDist, r.dist + r.speed * dt);
            if (r.isLocal && !r.engineStoppedAfterFinish) {
              BBR.sfx.updateEngine(Math.max(0.1, r.speed / 95), false);
            }
          } else {
            r.speed = 0;
            if (r.isLocal && !r.engineStoppedAfterFinish) {
              r.engineStoppedAfterFinish = true;
              BBR.sfx.stopEngine();
            }
          }
        } else if (r.hasNetState) {
          updateRemoteRacerMotion(r, dt);
        }
        return;
      }

      if (r.crashed) {
        r.crashTimer -= dt;
        r.dist += r.speed * dt;
        if (r.crashTimer <= 0) {
          r.crashed = false;
          r.invincibleTimer = BBR.INVINCIBLE_DURATION;
          r.laneX = Math.max(-0.7, Math.min(0.7, r.laneX));
          const recCz = isPointInConstructionZone(r.laneX, r.dist, 10, 0.14);
          if (recCz) r.laneX = recCz.side === 'left' ? 0.38 : -0.38;
        }
        return;
      }

      if (r.isLocal) {
        const stats = BBR.getPlayerStats(r.bike);
        const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        const skidDrift = r.skidTimer > 0 ? Math.sin(now * 0.035) * 1.4 : 0;
        r.laneX += (steer * 1.68 + skidDrift) * dt;
        r.laneX = Math.max(-0.92, Math.min(0.92, r.laneX));
        r.leanAngle = steer * 0.16;

        if (input.nitro && r.nitroFuel > 2) {
          if (!r.nitroActive) BBR.sfx.nitro();
          r.nitroActive = true;
          r.nitroFuel = Math.max(0, r.nitroFuel - (26 / stats.nitroMul) * dt);
        } else {
          r.nitroActive = false;
          r.nitroFuel = Math.min(100, r.nitroFuel + 4.5 * dt);
        }

        if (input.kick) { triggerKick(r); input.kick = false; }
        if (input.skill) { triggerProSkill(r); input.skill = false; }

        let cruiseMax = 59 * stats.speedMul;
        let nitroMax = 96 * stats.speedMul * (0.95 + 0.05 * stats.nitroMul);
        if (r.punctureTimer > 0) { cruiseMax *= 0.56; nitroMax *= 0.65; }
        if (r.empJamTimer > 0) { cruiseMax *= 0.58; nitroMax *= 0.58; }
        if (r.freezeTimer > 0) { cruiseMax *= 0.50; nitroMax *= 0.56; }
        if (r.flyTimer > 0) { cruiseMax *= 1.18; nitroMax *= 1.12; }

        const targetMax = r.nitroActive ? nitroMax : cruiseMax;
        const accel = r.nitroActive ? 62 : 27;
        if (r.speed < targetMax) r.speed = Math.min(targetMax, r.speed + accel * dt);
        else r.speed = Math.max(targetMax, r.speed - 34 * dt);

        r.dist += r.speed * dt;
        BBR.sfx.updateEngine(r.speed / 95, r.nitroActive);

        for (let i = 0; i < st.trackItems.length; i++) {
          const it = st.trackItems[i];
          if (it.taken || it.smashed) continue;
          if (Math.abs(it.z - r.dist) < 12 && Math.abs(it.laneX - r.laneX) < 0.24) {
            if (it.type === 'coin') {
              it.taken = true; st.roadCoinsEarned += 10; BBR.sfx.coin();
              st.floatingTexts.push({ text: '+10 🪙', laneX: r.laneX, z: r.dist, color: '#fbbf24', life: 0.6 });
            } else if (it.type === 'nitro') {
              it.taken = true; r.nitroFuel = Math.min(100, r.nitroFuel + 38); BBR.sfx.pickup();
              st.floatingTexts.push({ text: '+NITRO ⚡', laneX: r.laneX, z: r.dist, color: '#00f5ff', life: 0.7 });
            } else if (it.type === 'oil') {
              if (r.flyTimer <= 0 && r.skidTimer <= 0 && r.shieldTimer <= 0) {
                r.skidTimer = 1.1; r.speed *= 0.8; BBR.sfx.oilSkid();
                st.floatingTexts.push({ text: 'SLIP!', laneX: r.laneX, z: r.dist, color: '#a855f7', life: 0.7 });
              }
            } else if (it.type === 'wall' && r.flyTimer <= 0) {
              if (r.flyTimer > 0) {
                // Flies safely over barricade walls!
              } else if (r.shieldTimer > 0) {
                it.smashed = true; spawnSparks(it.laneX, it.z, '#fbbf24', 18); st.screenShake = 8;
              } else {
                crashRacer(r);
              }
            }
          }
        }

        st.dynamicHazards.forEach(h => {
          if (h.ownerId === r.id || r.flyTimer > 0) return;
          if (Math.abs(h.z - r.dist) < 13 && Math.abs(h.laneX - r.laneX) < 0.26) {
            if (h.type === 'pro_oil' && r.skidTimer <= 0 && r.shieldTimer <= 0) {
              r.skidTimer = 1.4; r.speed *= 0.72; BBR.sfx.oilSkid();
            } else if (h.type === 'pro_spikes' && r.punctureTimer <= 0 && r.shieldTimer <= 0) {
              r.punctureTimer = 2.6; r.speed *= 0.62; BBR.sfx.oilSkid();
              spawnSparks(r.laneX, r.dist, '#f97316', 14);
              st.floatingTexts.push({ text: 'PUNCTURED!', laneX: r.laneX, z: r.dist, color: '#f97316', life: 0.9 });
            }
          }
        });

        st.trafficCars.forEach(c => {
          if (c.smashed || r.flyTimer > 0) return;
          if (Math.abs(c.z - r.dist) < 16 && Math.abs(c.laneX - r.laneX) < 0.25) {
            if (r.shieldTimer > 0) { c.smashed = true; spawnSparks(c.laneX, c.z, '#fbbf24', 20); st.screenShake = 10; }
            else crashRacer(r);
          }
        });

        // Construction Area Hazard: Ground bikes crash on entry (Nova Wing flies safely over!)
        if (!r.crashed && r.flyTimer <= 0) {
          const hitCz = isPointInConstructionZone(r.laneX, r.dist, 4, 0.08);
          if (hitCz) {
            r.shieldTimer = 0; // Construction barricades break through even Demon Ram Shield
            crashRacer(r, { ignorePoliceStrike: true });
            r.laneX = hitCz.side === 'left' ? Math.max(hitCz.laneMax + 0.18, r.laneX) : Math.min(hitCz.laneMin - 0.18, r.laneX);
            st.floatingTexts.push({ text: '🚧 WORK ZONE CRASH!', laneX: r.laneX, z: r.dist + 6, color: '#fbbf24', life: 1.1 });
          }
        }

        const effDistForZone = st.mode === 'knockout' ? (r.dist % 10000) : r.dist;
        const zIdx = BBR.ZONES.reduce((acc, z, idx) => (effDistForZone >= z.start ? idx : acc), 0);
        if (zIdx !== st.currentZoneIdx) {
          st.currentZoneIdx = zIdx;
          if (BBR.ZONES[zIdx].banner) BBR.showCallout(BBR.ZONES[zIdx].banner);
        }

        if (st.mode !== 'knockout' && r.dist >= BBR.RACE_DISTANCE && !(st.mode === 'timeattack' && st.timeAttack.timedOut)) {
          r.finished = true;
          r.finishTime = st.raceElapsed;
          r.engineStoppedAfterFinish = false;
          r.nitroActive = false;
          setPoliceActive(false);
          onRacerCrossedFinish(r);
          sendLocalStateNow();
          BBR.sfx.finishFanfare();
          resetAllInputs();
          document.getElementById('touch-controls').classList.add('hidden');
          st.postFinishWaitTimer = 45.0;
          st.postFinishMinDelay = 2.2;
          if (st.mode === 'timeattack') {
            BBR.showCallout(`🏁 TIME ATTACK CLEAR! ${formatTimePrecise(r.finishTime)}`);
          } else {
            BBR.showCallout('🏁 FINISHED! WAITING FOR RIVALS...');
            setSkipResultsBtnVisible(true);
          }
        }
      } else if (r.isAI && isSimulatedLocally(r)) {
        // 1. Occasional AI Nitro Bursts (balanced, not constant)
        if (r.aiNitroTimer > 0) {
          r.aiNitroTimer = Math.max(0, r.aiNitroTimer - dt);
          r.nitroActive = r.nitroFuel > 5 && r.punctureTimer <= 0 && r.empJamTimer <= 0;
          if (r.nitroActive) r.nitroFuel = Math.max(0, r.nitroFuel - 24 * dt);
        } else {
          r.nitroActive = false;
          r.nitroFuel = Math.min(100, r.nitroFuel + 9.0 * dt);
          r.aiNitroCooldown = Math.max(0, r.aiNitroCooldown - dt);
          const behindPlayer = st.localRacer && (st.localRacer.dist - r.dist > 28);
          if (r.aiNitroCooldown <= 0 && r.nitroFuel > 25 && r.punctureTimer <= 0 && r.empJamTimer <= 0) {
            if (behindPlayer || Math.random() < 0.55) {
              r.aiNitroTimer = 1.7 + Math.random() * 1.4;
              r.aiNitroCooldown = 5.5 + Math.random() * 6.0;
            } else {
              r.aiNitroCooldown = 3.5 + Math.random() * 4.0;
            }
          }
        }

        // Smart AI Nitro + Rubber-Band Pacing
        let refLeadDist = st.localRacer ? st.localRacer.dist : r.dist;
        if (st.mode === 'knockout' && st.localRacer && (st.localRacer.eliminated || st.localRacer.busted)) {
          const aliveBots = st.racers.filter(x => !x.eliminated && !x.busted);
          if (aliveBots.length > 0) refLeadDist = Math.max(...aliveBots.map(x => x.dist));
        }
        const gapToPlayer = refLeadDist - r.dist;
        let rubberBandMul = 1.0;
        if (st.localRacer && st.localRacer.finished && !r.finished) {
          // Ensure straggling AI finish within a reasonable window after player finishes
          rubberBandMul = 1.38;
          r.nitroActive = true;
        } else if (gapToPlayer > 140) {
          rubberBandMul = 1.18;
          if (r.aiNitroTimer <= 0 && r.punctureTimer <= 0 && r.empJamTimer <= 0) {
            r.aiNitroTimer = 1.6;
          }
        } else if (gapToPlayer > 65) {
          rubberBandMul = 1.08;
        } else if (gapToPlayer < -180 && !st.localRacer.finished) {
          rubberBandMul = 0.93;
        }

        let targetSpeed = (r.nitroActive ? (r.maxSpeed * 1.34) : r.maxSpeed) * rubberBandMul;
        if (r.punctureTimer > 0) targetSpeed *= 0.62;
        if (r.empJamTimer > 0) targetSpeed *= 0.60;
        if (r.freezeTimer > 0) targetSpeed *= 0.48;
        if (r.skidTimer > 0) targetSpeed *= 0.76;
        if (r.flyTimer > 0) targetSpeed *= 1.18;

        const aiAccel = r.nitroActive ? 54 : 28;
        if (r.speed < targetSpeed) r.speed = Math.min(targetSpeed, r.speed + aiAccel * dt);
        else r.speed = Math.max(targetSpeed, r.speed - 26 * dt);

        r.dist += r.speed * dt;

        // 2. Smart AI Steering: gentle weave + obstacle & construction zone avoidance
        let dodgeDir = 0;
        for (let i = 0; i < st.constructionZones.length; i++) {
          const cz = st.constructionZones[i];
          if (r.dist >= cz.start - 95 && r.dist <= cz.end + 10) {
            if ((cz.side === 'left' && r.laneX < cz.laneMax + 0.22) ||
                (cz.side === 'right' && r.laneX > cz.laneMin - 0.22)) {
              dodgeDir = cz.side === 'left' ? 1.35 : -1.35;
              break;
            }
          }
        }
        if (dodgeDir === 0) for (let i = 0; i < st.trafficCars.length; i++) {
          const c = st.trafficCars[i];
          if (c.smashed) continue;
          const dz = c.z - r.dist;
          if (dz > 8 && dz < 52 && Math.abs(c.laneX - r.laneX) < 0.28) {
            dodgeDir = r.laneX >= c.laneX ? 1 : -1;
            break;
          }
        }
        const skidDrift = r.skidTimer > 0 ? Math.sin(now * 0.035 + r.maxSpeed) * 1.45 : 0;
        const steerVel = dodgeDir !== 0 ? dodgeDir * 0.85 : Math.sin(now * 0.0014 + r.maxSpeed) * 0.32;
        r.laneX += (steerVel + skidDrift) * dt;
        r.laneX = Math.max(-0.85, Math.min(0.85, r.laneX));
        r.leanAngle = Math.max(-0.14, Math.min(0.14, steerVel * 0.15));

        // 3. AI Side-Kick Brawl: kicks any nearby human racer when riding closely alongside!
        r.aiKickThink = Math.max(0, r.aiKickThink - dt);
        if (r.aiKickThink <= 0 && r.kickCooldown <= 0) {
          let nearHumanKick = false;
          for (let hIdx = 0; hIdx < st.racers.length; hIdx++) {
            const hm = st.racers[hIdx];
            if (hm.isAI || hm.crashed || hm.busted || hm.finished) continue;
            if (Math.abs(hm.dist - r.dist) < 15 && Math.abs(hm.laneX - r.laneX) < 0.36) {
              nearHumanKick = true;
              break;
            }
          }
          if (nearHumanKick) {
            triggerKick(r);
            r.aiKickThink = 1.8 + Math.random() * 2.0;
          }
        }

        // 4. AI Pro/Hyper Bike Skill Usage (Oil, Spikes, EMP, Demon Ram Shield, Freeze, Sky Boost!)
        r.aiSkillThink = Math.max(0, r.aiSkillThink - dt);
        if (r.aiSkillThink <= 0 && r.skillCooldown <= 0) {
          const aiBikeObj = BBR.BIKE_STYLES.find(b => b.id === r.bike);
          if (aiBikeObj && aiBikeObj.skill) {
            // Find nearest active human racer for tactical skill timing
            let nearestHuman = st.localRacer;
            let bestAbsDz = 99999;
            for (let hIdx = 0; hIdx < st.racers.length; hIdx++) {
              const hm = st.racers[hIdx];
              if (hm.isAI || hm.busted || hm.finished) continue;
              const adz = Math.abs(r.dist - hm.dist);
              if (adz < bestAbsDz) { bestAbsDz = adz; nearestHuman = hm; }
            }
            if (nearestHuman && !nearestHuman.busted) {
              const relZ = r.dist - nearestHuman.dist; // > 0 means AI is ahead
              const skId = aiBikeObj.skill.id;
              let shouldFire = false;
              if ((skId === 'oil' || skId === 'spikes') && relZ > 6 && relZ < 68) {
                shouldFire = true;
              } else if (skId === 'emp' && Math.abs(relZ) < 48) {
                shouldFire = true;
              } else if (skId === 'shield' && Math.abs(relZ) < 75) {
                shouldFire = true;
              } else if (skId === 'freeze' && Math.abs(relZ) < 55) {
                shouldFire = true;
              } else if (skId === 'skyboost' && !isRacerInTunnel(r.dist) && Math.abs(relZ) < 85) {
                shouldFire = true;
              }
              if (shouldFire) {
                triggerProSkill(r);
                r.aiSkillThink = 5.0 + Math.random() * 5.0;
              } else {
                r.aiSkillThink = 1.2 + Math.random() * 1.5;
              }
            }
          }
        }

        // 5. AI vs Track Items (Oil Spills & Barricade Walls)
        if (r.flyTimer <= 0) for (let i = 0; i < st.trackItems.length; i++) {
          const it = st.trackItems[i];
          if (it.taken || it.smashed) continue;
          if (Math.abs(it.z - r.dist) < 12 && Math.abs(it.laneX - r.laneX) < 0.22) {
            if (it.type === 'oil' && r.skidTimer <= 0 && r.shieldTimer <= 0) {
              r.skidTimer = 1.1; r.speed *= 0.78;
            } else if (it.type === 'wall') {
              if (r.shieldTimer > 0) {
                it.smashed = true; spawnSparks(it.laneX, it.z, '#fbbf24', 16);
              } else {
                crashRacer(r);
                break;
              }
            }
          }
        }

        // 6. AI vs Pro Dynamic Hazards (Oil Slick Drop & Spike Strip)
        if (!r.crashed && r.flyTimer <= 0) {
          for (let i = 0; i < st.dynamicHazards.length; i++) {
            const h = st.dynamicHazards[i];
            if (h.ownerId === r.id) continue;
            if (Math.abs(h.z - r.dist) < 15 && Math.abs(h.laneX - r.laneX) < 0.30) {
              const isMine = st.localRacer && h.ownerId === st.localRacer.id;
              if (h.type === 'pro_oil' && r.skidTimer <= 0 && r.shieldTimer <= 0) {
                r.skidTimer = 1.9;
                r.speed *= 0.62;
                if (isMine) { st.roadCoinsEarned += 10; BBR.sfx.coin(); }
                spawnSparks(r.laneX, r.dist, '#c084fc', 10);
                st.floatingTexts.push({ text: isMine ? 'AI SLIPPED! +10🪙' : 'AI SLIPPED!', laneX: r.laneX, z: r.dist, color: isMine ? '#fbbf24' : '#c084fc', life: 0.85 });
              } else if (h.type === 'pro_spikes' && r.punctureTimer <= 0 && r.shieldTimer <= 0) {
                r.punctureTimer = 3.0;
                r.speed *= 0.56;
                if (isMine) { st.roadCoinsEarned += 10; BBR.sfx.coin(); }
                spawnSparks(r.laneX, r.dist, '#f97316', 14);
                st.floatingTexts.push({ text: isMine ? 'AI PUNCTURED! +10🪙' : 'AI PUNCTURED!', laneX: r.laneX, z: r.dist, color: isMine ? '#fbbf24' : '#f97316', life: 0.9 });
              }
            }
          }
        }

        // 7. AI vs Traffic Cars (Real Accidents or Shield Smash!)
        if (!r.crashed && r.flyTimer <= 0) {
          for (let i = 0; i < st.trafficCars.length; i++) {
            const c = st.trafficCars[i];
            if (c.smashed) continue;
            if (Math.abs(c.z - r.dist) < 16 && Math.abs(c.laneX - r.laneX) < 0.24) {
              if (r.shieldTimer > 0) {
                c.smashed = true; spawnSparks(c.laneX, c.z, '#fbbf24', 18);
              } else {
                crashRacer(r);
                break;
              }
            }
          }
        }

        // 8. Shield Ramming between Local Player & AI
        if (!r.crashed && r.flyTimer <= 0 && st.localRacer && !st.localRacer.busted && st.localRacer.flyTimer <= 0) {
          if (Math.abs(st.localRacer.dist - r.dist) < 16 && Math.abs(st.localRacer.laneX - r.laneX) < 0.32) {
            if (st.localRacer.shieldTimer > 0 && r.shieldTimer <= 0) {
              r.laneX = Math.max(-0.90, Math.min(0.90, r.laneX + (r.laneX >= st.localRacer.laneX ? 0.45 : -0.45)));
              crashRacer(r);
              st.roadCoinsEarned += 10;
              st.screenShake = 10;
              BBR.sfx.kick();
              BBR.sfx.coin();
              st.floatingTexts.push({ text: 'SHIELD SMASH! +10🪙', laneX: r.laneX, z: r.dist, color: '#fbbf24', life: 0.95 });
            } else if (r.shieldTimer > 0 && st.localRacer.shieldTimer <= 0 && st.localRacer.invincibleTimer <= 0) {
              st.localRacer.laneX = Math.max(-0.90, Math.min(0.90, st.localRacer.laneX + (st.localRacer.laneX >= r.laneX ? 0.42 : -0.42)));
              crashRacer(st.localRacer);
              st.floatingTexts.push({ text: `${r.name} RAMMED YOU!`, laneX: st.localRacer.laneX, z: st.localRacer.dist, color: '#fbbf24', life: 1.0 });
            }
          }
        }
        // Host AI with active Shield ramming remote online friends
        if (BBR.mp.active && BBR.mp.isHost && !r.crashed && r.shieldTimer > 0 && r.flyTimer <= 0) {
          for (let hIdx = 0; hIdx < st.racers.length; hIdx++) {
            const hm = st.racers[hIdx];
            if (hm.isLocal || hm.isAI || hm.crashed || hm.busted || hm.finished || hm.shieldTimer > 0 || hm.flyTimer > 0) continue;
            if ((hm.aiShieldHitCd || 0) <= 0 && Math.abs(hm.dist - r.dist) < 16 && Math.abs(hm.laneX - r.laneX) < 0.32) {
              hm.aiShieldHitCd = 1.8;
              const ramDir = hm.laneX >= r.laneX ? 1 : -1;
              BBR.broadcastMP({
                type: 'shield_hit',
                targetId: hm.id,
                attackerId: r.id,
                attackerName: r.name,
                dir: ramDir,
                z: hm.dist
              });
            }
          }
        }

        // AI Construction Area Crash (even with active Shield, except airborne Nova Wing!)
        if (!r.crashed && r.flyTimer <= 0) {
          const hitCz = isPointInConstructionZone(r.laneX, r.dist, 4, 0.08);
          if (hitCz) {
            r.shieldTimer = 0;
            crashRacer(r);
            r.laneX = hitCz.side === 'left' ? Math.max(hitCz.laneMax + 0.18, r.laneX) : Math.min(hitCz.laneMin - 0.18, r.laneX);
          }
        }

        if (st.mode !== 'knockout' && r.dist >= BBR.RACE_DISTANCE) { r.finished = true; r.finishTime = st.raceElapsed; onRacerCrossedFinish(r); }
      } else if (r.hasNetState) {
        // Buttery-smooth velocity-matched interpolation (zero skidding, zero backward snapping)
        updateRemoteRacerMotion(r, dt);

        // Award +10 coins & broadcast real shield smash if remote friend/AI hits local player's hazards or Shield
        if (!r.crashed && !r.busted && st.localRacer && !st.localRacer.busted) {
          for (let i = 0; i < st.dynamicHazards.length; i++) {
            const h = st.dynamicHazards[i];
            if (h.ownerId !== st.localRacer.id) continue;
            if (!h.hitPeers) h.hitPeers = {};
            if (!h.hitPeers[r.id] && r.shieldTimer <= 0 && r.flyTimer <= 0 && Math.abs(h.z - r.dist) < 15 && Math.abs(h.laneX - r.laneX) < 0.30) {
              h.hitPeers[r.id] = true;
              st.roadCoinsEarned += 10;
              BBR.sfx.coin();
              st.floatingTexts.push({ text: h.type === 'pro_oil' ? 'OIL HIT! +10🪙' : 'SPIKE HIT! +10🪙', laneX: r.laneX, z: r.dist, color: '#fbbf24', life: 0.9 });
            }
          }
          if (st.localRacer.shieldTimer > 0 && r.shieldTimer <= 0 && r.flyTimer <= 0 && (r.mpShieldHitCd || 0) <= 0) {
            if (Math.abs(st.localRacer.dist - r.dist) < 16 && Math.abs(st.localRacer.laneX - r.laneX) < 0.32) {
              r.mpShieldHitCd = 1.6;
              const ramDir = r.laneX >= st.localRacer.laneX ? 1 : -1;
              r.laneX = Math.max(-0.90, Math.min(0.90, r.laneX + ramDir * 0.42));
              r.netTargetLaneX = r.laneX;
              r.netLaneLockTimer = 0.32;
              st.roadCoinsEarned += 10;
              st.screenShake = 10;
              BBR.sfx.kick();
              BBR.sfx.coin();
              spawnSparks(r.laneX, r.dist, '#fbbf24', 18);
              st.floatingTexts.push({ text: 'SHIELD SMASH! +10🪙', laneX: r.laneX, z: r.dist, color: '#fbbf24', life: 0.95 });
              if (BBR.mp.active) {
                BBR.broadcastMP({
                  type: 'shield_hit',
                  targetId: r.id,
                  attackerId: st.localRacer.id,
                  attackerName: st.localRacer.name,
                  dir: ramDir,
                  z: r.dist
                });
              }
            }
          }
        }
        if (r.mpShieldHitCd > 0) r.mpShieldHitCd = Math.max(0, r.mpShieldHitCd - dt);
      }
    });

    // If local player is busted, update spectator target (with smart auto-switch) & check if leader finished
    if (st.localRacer && st.localRacer.busted && !st.raceFinished) {
      const pool = getSpectatePool();
      let target = pool.find(r => r.id === st.spectateTargetId);
      if (!target) {
        target = [...pool].sort((a, b) => b.dist - a.dist)[0];
        st.spectateTargetId = target ? target.id : null;
      }
      if (target) {
        document.getElementById('spectator-watching-label').textContent = `${target.name} • ${Math.floor(target.dist)}m`;
        const effSpecDist = st.mode === 'knockout' ? (target.dist % 10000) : target.dist;
        const zIdx = BBR.ZONES.reduce((acc, z, idx) => (effSpecDist >= z.start ? idx : acc), 0);
        st.currentZoneIdx = zIdx;
      }
      const leader = [...pool].sort((a, b) => {
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.dist - a.dist;
      })[0];
      if (leader && leader.finished) {
        if (st.allDoneFinishDelay < 0) st.allDoneFinishDelay = 2.2;
        st.allDoneFinishDelay = Math.max(0, st.allDoneFinishDelay - dt);
        if (st.allDoneFinishDelay <= 0) finishRace();
      }
    }

    // =========================================================================
    // KNOCKOUT ELIMINATION ENGINE (40s -> 30s -> 20s, Last 10s Tick + Red Flash)
    // =========================================================================
    if (st.mode === 'knockout' && st.raceStarted && !st.raceFinished) {
      const ko = st.knockout;
      if (ko.winnerId) {
        st.allDoneFinishDelay = Math.max(0, st.allDoneFinishDelay - dt);
        if (st.allDoneFinishDelay <= 0) {
          finishRace();
        }
      } else {
        const alive = st.racers.filter(x => !x.eliminated && !x.busted);
        const isAuthoritative = !BBR.mp.active || BBR.mp.isHost;

        if (alive.length <= 1) {
          if (isAuthoritative) {
            const champ = alive[0] || st.racers[0];
            if (champ) {
              crownKnockoutChampion(champ);
              if (BBR.mp.active) BBR.broadcastMP({ type: 'ko_win', winnerId: champ.id });
            }
          }
        } else {
          ko.timeLeft = Math.max(0, ko.timeLeft - dt);

          const warnTh = (BBR.KNOCKOUT_CONFIG && BBR.KNOCKOUT_CONFIG.warnThreshold) || 10;
          if (ko.timeLeft > 0 && ko.timeLeft <= warnTh) {
            const secCeil = Math.ceil(ko.timeLeft);
            if (secCeil < ko.lastTickSec) {
              ko.lastTickSec = secCeil;
              BBR.sfx.timerTick(secCeil <= 3);
              triggerKnockoutWarnFlash(secCeil <= 3);
            }
          } else if (ko.timeLeft > warnTh) {
            ko.lastTickSec = 99;
          }

          if (BBR.mp.active && BBR.mp.isHost && (now - ko.lastSyncAt >= 450)) {
            ko.lastSyncAt = now;
            BBR.broadcastMP({
              type: 'ko_sync',
              r: ko.round,
              t: Math.round(ko.timeLeft * 10) / 10,
              dur: ko.roundDuration
            });
          }

          if (isAuthoritative && ko.timeLeft <= 0) {
            const sortedAsc = [...alive].sort((a, b) => a.dist - b.dist);
            const victim = sortedAsc[0];
            const elimPlace = alive.length;
            applyKnockoutElimination(victim, elimPlace);

            const remaining = st.racers.filter(x => !x.eliminated && !x.busted);
            if (remaining.length <= 1) {
              const champ = remaining[0] || victim;
              crownKnockoutChampion(champ);
              if (BBR.mp.active) {
                BBR.broadcastMP({ type: 'ko_win', winnerId: champ.id, lastVictimId: victim.id, elimIds: [...ko.elimOrder] });
              }
            } else {
              ko.round++;
              const nextDur = getKnockoutRoundDuration(remaining.length);
              ko.roundDuration = nextDur;
              ko.timeLeft = nextDur;
              ko.lastTickSec = 99;
              if (BBR.mp.active) {
                BBR.broadcastMP({
                  type: 'ko_elim',
                  victimId: victim.id,
                  elimPlace,
                  elimIds: [...ko.elimOrder],
                  nextRound: ko.round,
                  nextTime: nextDur
                });
              }
            }
          }
        }
      }
    }

    // Time Attack Countdown Clock & Checkpoint Engine (keeps ticking even during a crash!)
    if (st.mode === 'timeattack' && st.raceStarted && !st.raceFinished && st.localRacer) {
      const ta = st.timeAttack;
      const lr = st.localRacer;
      if (ta.bonusFlashTimer > 0) ta.bonusFlashTimer = Math.max(0, ta.bonusFlashTimer - dt);

      if (!ta.timedOut && !lr.finished) {
        const nextCp = ta.checkpoints[ta.nextCpIdx];
        if (nextCp && !nextCp.passed && lr.dist >= nextCp.z) {
          nextCp.passed = true;
          ta.nextCpIdx++;
          ta.timeLeft += nextCp.bonusSec;
          ta.cpBonusCoins += nextCp.bonusCoins;
          ta.bonusFlashTimer = 0.75;
          if (ta.timeLeft > 8.0) ta.lastTickSec = 99;
          BBR.sfx.checkpoint();
          BBR.showCallout(`⚡ ${nextCp.label}! +${nextCp.bonusSec}s  +${nextCp.bonusCoins}🪙`);
          st.floatingTexts.push({ text: `+${nextCp.bonusSec}s ⏱️`, laneX: lr.laneX, z: lr.dist + 10, color: '#22d3ee', life: 1.35 });
          spawnSparks(lr.laneX, nextCp.z, '#00f5ff', 22);
        }

        ta.timeLeft = Math.max(0, ta.timeLeft - dt);
        if (ta.timeLeft > 0 && ta.timeLeft <= 8.0) {
          const secCeil = Math.ceil(ta.timeLeft);
          if (secCeil < ta.lastTickSec) {
            ta.lastTickSec = secCeil;
            BBR.sfx.timerTick(secCeil <= 3);
          }
        } else if (ta.timeLeft > 8.0) {
          ta.lastTickSec = 99;
        }

        if (ta.timeLeft <= 0 && lr.dist < BBR.RACE_DISTANCE) {
          ta.timedOut = true;
          lr.nitroActive = false;
          lr.crashed = false;
          lr.engineStoppedAfterFinish = false;
          BBR.sfx.timeUp();
          resetAllInputs();
          document.getElementById('touch-controls').classList.add('hidden');
          st.screenShake = Math.max(st.screenShake, 10);
          st.allDoneFinishDelay = 1.45;
          BBR.showCallout('⏱️ TIME UP!');
        }
      } else if (ta.timedOut) {
        st.allDoneFinishDelay = Math.max(0, st.allDoneFinishDelay - dt);
        if (st.allDoneFinishDelay <= 0) {
          finishRace();
        }
      }
    }

    // If local player finished, keep game running until all opponents finish + smooth roll-out celebration pause
    if (st.localRacer && st.localRacer.finished && !st.raceFinished) {
      st.postFinishWaitTimer = Math.max(0, st.postFinishWaitTimer - dt);
      if (st.postFinishMinDelay > 0) st.postFinishMinDelay = Math.max(0, st.postFinishMinDelay - dt);
      const allRacersDone = st.racers.every(x => x.finished || x.busted);
      if (allRacersDone) {
        if (st.allDoneFinishDelay < 0) st.allDoneFinishDelay = Math.max(1.6, st.postFinishMinDelay);
        st.allDoneFinishDelay = Math.max(0, st.allDoneFinishDelay - dt);
        if (st.allDoneFinishDelay <= 0 && st.postFinishMinDelay <= 0) {
          finishRace();
        }
      } else if (st.postFinishWaitTimer <= 0) {
        finishRace();
      }
    }

    for (let i = st.particles.length - 1; i >= 0; i--) {
      const p = st.particles[i];
      p.laneX += p.vx * dt; p.z += p.vz * dt; p.life -= dt;
      if (p.life <= 0) st.particles.splice(i, 1);
    }
    for (let i = st.floatingTexts.length - 1; i >= 0; i--) {
      const f = st.floatingTexts[i];
      f.z += 22 * dt; f.life -= dt;
      if (f.life <= 0) st.floatingTexts.splice(i, 1);
    }

    // Update Grand Finish Line Fireworks, Pyro Fountains, Glitter & Corner Celebration Physics
    const fc = st.finishCelebration;
    if (fc) {
      if (fc.glowTimer > 0) fc.glowTimer = Math.max(0, fc.glowTimer - dt);

      // Continuous Twin Pyrotechnic Spark Fountains erupting from Left & Right Finish Towers
      if (fc.fountainTimer > 0) {
        fc.fountainTimer = Math.max(0, fc.fountainTimer - dt);
        fc.fountainAcc += dt;
        while (fc.fountainAcc >= 0.032) {
          fc.fountainAcc -= 0.032;
          [-1.08, 1.08].forEach(sideLane => {
            const inward = sideLane < 0 ? 1 : -1;
            const fCols = ['#fef08a', '#fbbf24', '#f97316', '#ffffff'];
            for (let k = 0; k < 2; k++) {
              fc.fountains.push({
                laneX: sideLane,
                z: BBR.RACE_DISTANCE + 2,
                ox: (Math.random() - 0.5) * 6,
                oy: -14,
                vx: inward * (12 + Math.random() * 44) + (Math.random() - 0.5) * 18,
                vy: -95 - Math.random() * 90,
                color: fCols[Math.floor(Math.random() * fCols.length)],
                size: 2.0 + Math.random() * 2.2,
                life: 0.48 + Math.random() * 0.34,
                maxLife: 0.82
              });
            }
          });
        }
      }

      if (fc.burstsLeft > 0) {
        fc.nextBurstIn -= dt;
        if (fc.nextBurstIn <= 0) {
          const bias = (fc.burstsLeft % 3 === 0) ? 0 : ((fc.burstsLeft % 2 === 0) ? -0.68 : 0.68);
          spawnFinishFireworkBurst(bias, 5 + (fc.burstsLeft % 3) * 7, true);
          if (fc.burstsLeft % 3 === 0) spawnScreenCornerCelebration(false);
          fc.burstsLeft--;
          fc.nextBurstIn = 0.38 + Math.random() * 0.24;
        }
      }

      for (let i = fc.rings.length - 1; i >= 0; i--) {
        const rg = fc.rings[i];
        rg.life -= dt;
        if (rg.life <= 0) { fc.rings.splice(i, 1); continue; }
        const prog = 1 - (rg.life / rg.maxLife);
        rg.rad = 6 + (rg.maxRad - 6) * (1 - Math.pow(1 - prog, 2));
      }

      for (let i = fc.fireworks.length - 1; i >= 0; i--) {
        const fw = fc.fireworks[i];
        fw.life -= dt;
        if (fw.life <= 0) {
          // Secondary glitter sub-burst when grand firework sparks fade
          if (fw.willGlitter && fc.glitter.length < 180) {
            for (let g = 0; g < 5; g++) {
              const ga = Math.random() * Math.PI * 2;
              const gs = 18 + Math.random() * 34;
              fc.glitter.push({
                laneX: fw.laneX, z: fw.z, ox: fw.ox, oy: fw.oy,
                vx: Math.cos(ga) * gs, vy: Math.sin(ga) * gs,
                color: g % 2 === 0 ? '#ffffff' : fw.color,
                size: 1.8 + Math.random() * 1.4,
                life: 0.38 + Math.random() * 0.24,
                maxLife: 0.62
              });
            }
          }
          fc.fireworks.splice(i, 1);
          continue;
        }
        fw.vx *= Math.pow(0.28, dt);
        fw.vy = fw.vy * Math.pow(0.38, dt) + 92 * dt;
        fw.ox += fw.vx * dt;
        fw.oy += fw.vy * dt;
      }

      for (let i = fc.glitter.length - 1; i >= 0; i--) {
        const gl = fc.glitter[i];
        gl.life -= dt;
        if (gl.life <= 0) { fc.glitter.splice(i, 1); continue; }
        gl.vx *= Math.pow(0.3, dt);
        gl.vy = gl.vy * Math.pow(0.35, dt) + 55 * dt;
        gl.ox += gl.vx * dt;
        gl.oy += gl.vy * dt;
      }

      for (let i = fc.fountains.length - 1; i >= 0; i--) {
        const ft = fc.fountains[i];
        ft.life -= dt;
        if (ft.life <= 0) { fc.fountains.splice(i, 1); continue; }
        ft.vy += 175 * dt;
        ft.ox += ft.vx * dt;
        ft.oy += ft.vy * dt;
      }

      for (let i = fc.confetti.length - 1; i >= 0; i--) {
        const cf = fc.confetti[i];
        cf.life -= dt;
        if (cf.life <= 0) { fc.confetti.splice(i, 1); continue; }
        cf.vx *= Math.pow(0.45, dt);
        cf.vy = Math.min(76, cf.vy + 110 * dt);
        cf.ox += (cf.vx + Math.sin(now * 0.008 + i) * 18) * dt;
        cf.oy += cf.vy * dt;
        cf.rot += cf.vrot * dt;
      }

      for (let i = fc.cornerSparks.length - 1; i >= 0; i--) {
        const cs = fc.cornerSparks[i];
        cs.life -= dt;
        if (cs.life <= 0) { fc.cornerSparks.splice(i, 1); continue; }
        cs.vx *= Math.pow(0.35, dt);
        cs.vy += 130 * dt;
        cs.x += cs.vx * dt;
        cs.y += cs.vy * dt;
      }

      for (let i = fc.cornerConfetti.length - 1; i >= 0; i--) {
        const cc = fc.cornerConfetti[i];
        cc.life -= dt;
        if (cc.life <= 0) { fc.cornerConfetti.splice(i, 1); continue; }
        cc.x += (cc.vx + Math.sin(now * 0.007 + i) * 18) * dt;
        cc.y += cc.vy * dt;
        cc.rot += cc.vrot * dt;
      }
    }

    // Compact MP State Sync (58ms cadence = ~17Hz, ~60% smaller JSON -> zero MQTT broker burst lag!)
    if (BBR.mp.active && st.localRacer && now - st.lastMpSync >= 75) {
      sendLocalStateNow();
    }

    // Host-Authoritative AI Bot Sync (65ms cadence so AI bots appear in the exact same position on all phones!)
    if (BBR.mp.active && BBR.mp.isHost && st.raceStarted && now - st.lastAiMpSync >= 95) {
      const aiRacers = st.racers.filter(x => x.isAI);
      if (aiRacers.length > 0) {
        st.lastAiMpSync = now;
        BBR.mp.aiSeq = (BBR.mp.aiSeq || 0) + 1;
        const botsPayload = aiRacers.map(bot => {
          const cs = buildCompactState(bot, BBR.mp.aiSeq);
          cs.id = bot.id;
          return cs;
        });
        BBR.broadcastMP({ type: 'ai_state', q: BBR.mp.aiSeq, bots: botsPayload });
      }
    }

    // =========================================================================
    // 3D SPATIAL AUDIO & TUNNEL REVERB PHYSICS UPDATE
    // =========================================================================
    if (st.raceStarted && !st.raceFinished && st.localRacer) {
      if (now - st.lastSpatialAudioSync >= 65) {
      st.lastSpatialAudioSync = now;
      const refRacer = (st.localRacer.busted && st.spectateTargetId)
        ? (st.racers.find(x => x.id === st.spectateTargetId) || st.localRacer)
        : st.localRacer;

      // 1. Tunnel Reverb (smooth concrete echo inside Dark Tunnels)
      BBR.sfx.setTunnelReverb(isRacerInTunnel(refRacer.dist) ? 1.0 : 0.0);

      // 2. 3D Opponent Bike Engines (fixed slot keyed by racer.id, smooth tanh Doppler & panning)
      const nearbyOpps = [];
      for (let i = 0; i < st.racers.length; i++) {
        const o = st.racers[i];
        if (o === refRacer || o.busted || o.crashed || o.finished) continue;
        const dz = o.dist - refRacer.dist;
        const absDz = Math.abs(dz);
        if (absDz < 190) {
          const prox = Math.max(0, 1 - absDz / 190);
          const pan = Math.max(-0.96, Math.min(0.96, Math.tanh((o.laneX - refRacer.laneX) * 2.6)));
          // Continuous Doppler curve (zero step jump when crossing dz = 0 during overtake)
          const approachFactor = -Math.tanh(dz / 18);
          const relSpeed = Math.max(-40, Math.min(40, o.speed - refRacer.speed));
          const doppler = Math.max(-18, Math.min(18, relSpeed * approachFactor * 0.45));
          nearbyOpps.push({ id: o.id, pan, prox, speedRatio: o.speed / 95, doppler });
        }
      }
      BBR.sfx.updateOpponentEngines(nearbyOpps);

      // 3. 3D Police Siren Panning & Distance (smooth tanh curve, wider audible range)
      if (st.policeCar.active) {
        const copDz = Math.abs(st.policeCar.z - refRacer.dist);
        const copProx = Math.max(0, 1 - copDz / 175);
        const copPan = Math.max(-0.96, Math.min(0.96, Math.tanh((st.policeCar.laneX - refRacer.laneX) * 2.6)));
        BBR.sfx.updateSirenSpatial(copPan, copProx);
      }

      // 4. 3D Construction Zone Sound (clearly audible right from countdown start ~260m, pure Left/Right ear)
      let bestCzProx = 0;
      let bestCzPan = 0;
      for (let i = 0; i < st.constructionZones.length; i++) {
        const cz = st.constructionZones[i];
        const warnD = cz.warnDist || 260;
        let prox = 0;
        if (refRacer.dist >= cz.start && refRacer.dist <= cz.end) {
          prox = 1.0;
        } else if (refRacer.dist < cz.start && (cz.start - refRacer.dist) <= warnD) {
          const distAhead = cz.start - refRacer.dist;
          const rawProx = 1 - (distAhead / warnD);
          // Smooth micro-entry over first 10m of countdown so audio kicks in cleanly at ~28% floor right on 10m
          const entryRamp = Math.min(1, (warnD - distAhead) / 10);
          prox = entryRamp * (0.28 + 0.72 * rawProx);
        } else if (refRacer.dist > cz.end && (refRacer.dist - cz.end) <= 125) {
          prox = Math.max(0, 1 - (refRacer.dist - cz.end) / 125) * 0.85;
        }
        if (prox > bestCzProx) {
          bestCzProx = prox;
          bestCzPan = cz.side === 'left' ? -1.0 : 1.0;
        }
      }
      BBR.sfx.updateConstructionSpatial(bestCzPan, bestCzProx);
      }
    } else {
      BBR.sfx.setTunnelReverb(0);
      BBR.sfx.updateOpponentEngines([]);
      BBR.sfx.updateConstructionSpatial(0, 0);
    }

    // Update HUD (Throttled to ~18Hz with DOM caching to eliminate Knockout & mobile layout stutter)
    if (st.localRacer && (now - st.lastHudSync >= 55)) {
      st.lastHudSync = now;
      const hc = st.hudCache;
      const setTxt = (id, val) => {
        const s = String(val);
        if (hc[id] !== s) {
          hc[id] = s;
          const el = document.getElementById(id);
          if (el) el.textContent = s;
        }
      };
      const setCls = (id, cls) => {
        const k = id + '__cls';
        if (hc[k] !== cls) {
          hc[k] = cls;
          const el = document.getElementById(id);
          if (el) el.className = cls;
        }
      };
      const sorted = [...st.racers].sort((a, b) => {
        if (st.mode === 'knockout') {
          const aOut = a.eliminated || a.busted;
          const bOut = b.eliminated || b.busted;
          if (!aOut && bOut) return -1;
          if (aOut && !bOut) return 1;
          if (aOut && bOut) return (a.elimPlace || 99) - (b.elimPlace || 99);
          return b.dist - a.dist;
        }
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.dist - a.dist;
      });
      const pos = sorted.findIndex(r => r.isLocal) + 1;
      const nitroPct = Math.round(st.localRacer.nitroFuel);

      document.getElementById('hud-pos').textContent = ['1st', '2nd', '3rd', '4th'][pos - 1] || `${pos}th`;
      document.getElementById('hud-speed').textContent = Math.round(st.localRacer.speed * 3.1);
      document.getElementById('hud-zone').textContent = BBR.ZONES[st.currentZoneIdx].name;

      const distWrapEl = document.getElementById('hud-dist-wrap');
      if (st.mode === 'knockout') {
        const ko = st.knockout;
        const aliveRacers = st.racers.filter(x => !x.eliminated && !x.busted);
        const aliveCount = aliveRacers.length;
        const koPct = Math.max(0, Math.min(100, Math.round((ko.timeLeft / Math.max(1, ko.roundDuration)) * 100)));
        document.getElementById('hud-total-racers').textContent = `/${Math.max(1, aliveCount)}`;
        if (distWrapEl) distWrapEl.textContent = `${Math.floor(st.localRacer.dist)}m`;
        document.getElementById('hud-progress-bar').style.width = `${koPct}%`;

        const aliveEl = document.getElementById('hud-ko-alive');
        const totEl = document.getElementById('hud-ko-total');
        const tEl = document.getElementById('hud-ko-timer');
        const rEl = document.getElementById('hud-ko-round-label');
        const sEl = document.getElementById('hud-ko-status');
        const boxEl = document.getElementById('hud-ko-timer-box');

        if (aliveEl) aliveEl.textContent = String(aliveCount);
        if (totEl) totEl.textContent = String(st.racers.length);

        const warnTh = (BBR.KNOCKOUT_CONFIG && BBR.KNOCKOUT_CONFIG.warnThreshold) || 10;
        const isWarn = ko.timeLeft > 0 && ko.timeLeft <= warnTh && !ko.winnerId;
        const isLocalElim = !!(st.localRacer.eliminated || st.localRacer.busted);
        const isLastPlace = !isLocalElim && aliveCount > 1 && pos === aliveCount;

        setTxt('hud-ko-round-label', ko.winnerId
          ? '👑 KNOCKOUT COMPLETE'
          : (aliveCount <= 2 ? 'FINAL ROUND • KNOCKOUT IN' : `ROUND ${ko.round} • KNOCKOUT IN`));
        const dispSec = ko.winnerId ? '0' : (isWarn ? String(Math.max(1, Math.ceil(ko.timeLeft))) : `${Math.ceil(ko.timeLeft)}s`);
        setTxt('hud-ko-timer', dispSec);
        setCls('hud-ko-timer', `font-arcade font-black tracking-wider leading-none ${isWarn ? 'text-2xl sm:text-3xl text-rose-300' : 'text-xl sm:text-2xl text-amber-200'}`);
        if (ko.winnerId) {
          setTxt('hud-ko-status', st.localRacer.id === ko.winnerId ? '👑 YOU ARE CHAMPION!' : '🏁 MATCH FINISHED');
          setCls('hud-ko-status', 'font-arcade text-[9px] font-black tracking-wider text-amber-300 mt-0.5');
        } else if (isLocalElim) {
          setTxt('hud-ko-status', '💀 KNOCKED OUT • SPECTATING');
          setCls('hud-ko-status', 'font-arcade text-[9px] font-black tracking-wider text-rose-300 mt-0.5');
        } else if (isLastPlace) {
          setTxt('hud-ko-status', '⚠️ DANGER — LAST PLACE!');
          setCls('hud-ko-status', 'font-arcade text-[9px] font-black tracking-wider text-rose-300 mt-0.5 animate-pulse');
        } else {
          setTxt('hud-ko-status', `✓ SAFE (${['1ST', '2ND', '3RD'][pos - 1] || pos} OF ${aliveCount})`);
          setCls('hud-ko-status', 'font-arcade text-[9px] font-black tracking-wider text-emerald-300 mt-0.5');
        }
        if (boxEl) {
          boxEl.classList.toggle('ko-warn', isWarn);
          boxEl.classList.toggle('ko-last', !isWarn && isLastPlace);
        }
      } else {
        const pct = Math.min(100, Math.max(0, Math.floor((st.localRacer.dist / BBR.RACE_DISTANCE) * 100)));
        document.getElementById('hud-total-racers').textContent = `/${st.racers.length}`;
        if (distWrapEl) distWrapEl.textContent = `${Math.min(BBR.RACE_DISTANCE, Math.floor(st.localRacer.dist))}/10000m`;
        document.getElementById('hud-progress-pct').textContent = pct;
        document.getElementById('hud-progress-bar').style.width = `${pct}%`;
      }
      const taCpCoins = (st.mode === 'timeattack' && st.timeAttack) ? st.timeAttack.cpBonusCoins : 0;
      document.getElementById('hud-coins').textContent = (BBR.saveData.coins + st.roadCoinsEarned + st.kickHits * 10 + taCpCoins).toLocaleString();

      if (st.mode === 'timeattack' && st.timeAttack) {
        const ta = st.timeAttack;
        const tEl = document.getElementById('hud-ta-timer');
        const nEl = document.getElementById('hud-ta-next');
        const cpEl = document.getElementById('hud-ta-cp');
        const boxEl = document.getElementById('hud-ta-timer-box');
        if (tEl) tEl.textContent = `${ta.timeLeft.toFixed(1)}s`;
        if (cpEl) cpEl.textContent = String(ta.nextCpIdx);
        if (nEl) {
          const nextCp = ta.checkpoints[ta.nextCpIdx];
          if (nextCp) {
            const remM = Math.max(0, Math.ceil(nextCp.z - st.localRacer.dist));
            nEl.textContent = `NEXT CP: ${remM}m (+${nextCp.bonusSec}s)`;
          } else {
            const remFin = Math.max(0, Math.ceil(BBR.RACE_DISTANCE - st.localRacer.dist));
            nEl.textContent = `FINAL SPRINT: ${remFin}m`;
          }
        }
        if (boxEl) {
          const isDanger = ta.timeLeft <= 8.0 && !st.localRacer.finished;
          boxEl.classList.toggle('ta-danger', isDanger);
          boxEl.classList.toggle('ta-bonus', ta.bonusFlashTimer > 0 && !isDanger);
          if (tEl) {
            tEl.className = `font-arcade text-xl sm:text-2xl font-black tracking-wider leading-none ${isDanger ? 'text-rose-300' : (ta.bonusFlashTimer > 0 ? 'text-emerald-300' : 'text-cyan-200')}`;
          }
        }
      }
      document.getElementById('hud-time').textContent = formatTime(st.raceElapsed);

      document.getElementById('hud-nitro-pct').textContent = nitroPct;
      document.getElementById('hud-nitro-bar').style.width = `${nitroPct}%`;
      document.getElementById('touch-nitro-pct').textContent = `${nitroPct}%`;
      document.getElementById('touch-nitro-fill').style.height = `${nitroPct}%`;

      const skillBtn = document.getElementById('touch-skill');
      if (!skillBtn.classList.contains('hidden')) {
        const curBike = BBR.BIKE_STYLES.find(b => b.id === st.localRacer.bike);
        const isSkyLocked = curBike && curBike.skill && curBike.skill.id === 'skyboost' && isRacerInTunnel(st.localRacer.dist);
        const iconEl = document.getElementById('touch-skill-icon');
        if (isSkyLocked) {
          skillBtn.classList.add('cooling');
          skillBtn.style.opacity = '0.35';
          if (iconEl) iconEl.textContent = '🚫';
          document.getElementById('touch-skill-label').textContent = 'TUNNEL';
          document.getElementById('touch-skill-fill').style.width = '0%';
        } else {
          skillBtn.style.opacity = '';
          if (iconEl && curBike && curBike.skill) iconEl.textContent = curBike.skill.icon;
          if (st.localRacer.skillCooldown > 0) {
            skillBtn.classList.add('cooling');
            const secsLeft = Math.ceil(st.localRacer.skillCooldown);
            const fillPct = Math.round(((BBR.SKILL_COOLDOWN - st.localRacer.skillCooldown) / BBR.SKILL_COOLDOWN) * 100);
            document.getElementById('touch-skill-label').textContent = `${secsLeft}s`;
            document.getElementById('touch-skill-fill').style.width = `${fillPct}%`;
          } else {
            skillBtn.classList.remove('cooling');
            document.getElementById('touch-skill-label').textContent = 'SKILL';
            document.getElementById('touch-skill-fill').style.width = '100%';
          }
        }
      }
    }
  }

  let lastTime = performance.now();
  function gameLoop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    if (st.raceRunning) {
      if (st.mode === 'knockout' && st.knockout && st.knockout.introActive) {
        updateAndRenderKnockoutIntro(dt, now);
      } else {
        updateRace(dt, now);
        BBR.renderRaceFrame(ctx, cw, ch, st, now);
      }
    } else {
      ctx.fillStyle = '#060814';
      ctx.fillRect(0, 0, cw, ch);
      if (skillPreview.open) renderSkillPreviewFrame(dt, now);
      else if (showroom.open) renderShowroomFrame(dt, now);
      else renderHomeSideViewFrame(now);
    }
    requestAnimationFrame(gameLoop);
  }

  // =========================================================================
  // EVENT LISTENERS (PC KEYBOARD + MOBILE TOUCH + UI)
  // =========================================================================
  // Combined keyboard + multi-touch tap-and-hold screen steering state
  const steerState = {
    keyLeft: false,
    keyRight: false,
    touches: new Map(), // touch.identifier -> 'left' | 'right'
    mouseSide: null,    // null | 'left' | 'right'
    lastTouchMs: 0
  };

  function syncSteerInput() {
    let tLeft = false;
    let tRight = false;
    steerState.touches.forEach(side => {
      if (side === 'left') tLeft = true;
      else if (side === 'right') tRight = true;
    });
    input.left = steerState.keyLeft || tLeft || steerState.mouseSide === 'left';
    input.right = steerState.keyRight || tRight || steerState.mouseSide === 'right';
  }

  function resetAllInputs() {
    steerState.keyLeft = false;
    steerState.keyRight = false;
    steerState.touches.clear();
    steerState.mouseSide = null;
    input.left = false;
    input.right = false;
    input.nitro = false;
    input.kick = false;
    input.skill = false;
  }

  function canSteerOnScreen() {
    return !!(
      st.raceRunning &&
      !st.raceFinished &&
      st.localRacer &&
      !st.localRacer.busted &&
      !st.localRacer.finished &&
      !(st.mode === 'timeattack' && st.timeAttack && st.timeAttack.timedOut)
    );
  }

  function getScreenSteerSide(clientX) {
    return clientX < (window.innerWidth * 0.5) ? 'left' : 'right';
  }

  window.addEventListener('keydown', e => {
    if (!st.raceRunning) return;
    const k = e.key.toLowerCase();
    if (st.localRacer && st.localRacer.busted) {
      if (k === 'arrowleft' || k === 'a') cycleSpectatorTarget(-1);
      if (k === 'arrowright' || k === 'd') cycleSpectatorTarget(1);
      return;
    }
    if (k === 'arrowleft' || k === 'a') { steerState.keyLeft = true; syncSteerInput(); }
    if (k === 'arrowright' || k === 'd') { steerState.keyRight = true; syncSteerInput(); }
    if (k === ' ') { e.preventDefault(); input.nitro = true; }
    if (k === 'f' || k === 'k') input.kick = true;
    if (k === 'e' || k === 'shift') input.skill = true;
    if (k === '1' || k === 'h') triggerQuickEmoji('horn');
    if (k === '2' || k === 'l') triggerQuickEmoji('laugh');
  });

  window.addEventListener('keyup', e => {
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') { steerState.keyLeft = false; syncSteerInput(); }
    if (k === 'arrowright' || k === 'd') { steerState.keyRight = false; syncSteerInput(); }
    if (k === ' ') input.nitro = false;
  });

  // Tap-and-Hold Screen Steering on canvas (supports multi-touch & sliding across center)
  canvas.addEventListener('touchstart', e => {
    if (e.target !== canvas || !canSteerOnScreen()) return;
    e.preventDefault();
    steerState.lastTouchMs = performance.now();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      steerState.touches.set(t.identifier, getScreenSteerSide(t.clientX));
    }
    syncSteerInput();
  }, { passive: false });

  canvas.addEventListener('touchmove', e => {
    if (!canSteerOnScreen() || steerState.touches.size === 0) return;
    e.preventDefault();
    steerState.lastTouchMs = performance.now();
    let changed = false;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (steerState.touches.has(t.identifier)) {
        steerState.touches.set(t.identifier, getScreenSteerSide(t.clientX));
        changed = true;
      }
    }
    if (changed) syncSteerInput();
  }, { passive: false });

  function handleTouchSteerEnd(e) {
    if (steerState.touches.size === 0) return;
    let changed = false;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (steerState.touches.delete(e.changedTouches[i].identifier)) {
        changed = true;
      }
    }
    if (changed) syncSteerInput();
  }
  window.addEventListener('touchend', handleTouchSteerEnd, { passive: true });
  window.addEventListener('touchcancel', handleTouchSteerEnd, { passive: true });

  // Mouse click-and-hold fallback on canvas (useful for testing on PC)
  canvas.addEventListener('mousedown', e => {
    if (e.target !== canvas || e.button !== 0 || !canSteerOnScreen()) return;
    if (steerState.touches.size > 0 || (performance.now() - steerState.lastTouchMs) < 600) return;
    steerState.mouseSide = getScreenSteerSide(e.clientX);
    syncSteerInput();
  });

  window.addEventListener('mousemove', e => {
    if (!steerState.mouseSide) return;
    if (!canSteerOnScreen()) {
      steerState.mouseSide = null;
      syncSteerInput();
      return;
    }
    steerState.mouseSide = getScreenSteerSide(e.clientX);
    syncSteerInput();
  });

  window.addEventListener('mouseup', () => {
    if (!steerState.mouseSide) return;
    steerState.mouseSide = null;
    syncSteerInput();
  });

  window.addEventListener('blur', resetAllInputs);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      resetAllInputs();
      if (BBR.sfx && typeof BBR.sfx.pauseForBackground === 'function') {
        BBR.sfx.pauseForBackground();
      }
    } else {
      lastTime = performance.now();
      if (BBR.sfx && typeof BBR.sfx.resumeFromBackground === 'function') {
        BBR.sfx.resumeFromBackground();
      }
    }
  });

  function bindTouchHold(elId, onDown, onUp) {
    const el = document.getElementById(elId);
    if (!el) return;
    const start = e => { e.preventDefault(); el.classList.add('active-press'); onDown(); };
    const end = e => { e.preventDefault(); el.classList.remove('active-press'); if (onUp) onUp(); };
    el.addEventListener('touchstart', start, { passive: false });
    el.addEventListener('touchend', end, { passive: false });
    el.addEventListener('touchcancel', end, { passive: false });
    el.addEventListener('mousedown', start);
    el.addEventListener('mouseup', end);
    el.addEventListener('mouseleave', end);
  }

  bindTouchHold('touch-nitro', () => input.nitro = true, () => input.nitro = false);
  bindTouchHold('touch-kick', () => input.kick = true, null);
  bindTouchHold('touch-skill', () => input.skill = true, null);

  bindTouchHold('btn-emoji-horn', () => triggerQuickEmoji('horn'), null);
  bindTouchHold('btn-emoji-laugh', () => triggerQuickEmoji('laugh'), null);

  document.getElementById('btn-home-music').addEventListener('click', () => BBR.sfx.toggleMusic());
  document.getElementById('btn-hud-music').addEventListener('click', () => BBR.sfx.toggleMusic());
  document.getElementById('btn-home-sfx').addEventListener('click', () => BBR.sfx.toggleMute());
  document.getElementById('btn-hud-sfx').addEventListener('click', () => BBR.sfx.toggleMute());
  document.getElementById('btn-hud-exit').addEventListener('click', exitRaceSafe);
  document.getElementById('btn-spectator-exit').addEventListener('click', exitRaceSafe);
  document.getElementById('btn-spec-prev').addEventListener('click', () => cycleSpectatorTarget(-1));
  document.getElementById('btn-spec-next').addEventListener('click', () => cycleSpectatorTarget(1));

  document.getElementById('btn-open-garage').addEventListener('click', () => openGarage('bikes'));
  const changeBikeBtn = document.getElementById('btn-home-change-bike');
  if (changeBikeBtn) changeBikeBtn.addEventListener('click', () => openGarage('bikes'));

  // Showroom 360° Finger Swipe / Mouse Drag Rotation (3D Orbit + 2D Fallback)
  (function bindShowroomRotation() {
    const stage = document.getElementById('showroom-stage-wrap');
    if (!stage) return;
    const onStart = (cx, cy) => {
      showroom.dragging = true; showroom.lastX = cx; showroom.vel = 0;
      if (BBR.showroom3D) BBR.showroom3D.onPointerStart(cx, cy);
    };
    const onMove = (cx, cy) => {
      if (!showroom.dragging) return;
      const dx = cx - showroom.lastX;
      showroom.lastX = cx;
      showroom.angle += dx * 0.015;
      showroom.vel = dx * 0.008;
      if (BBR.showroom3D) BBR.showroom3D.onPointerMove(cx, cy);
    };
    const onEnd = () => {
      showroom.dragging = false;
      if (BBR.showroom3D) BBR.showroom3D.onPointerEnd();
    };

    stage.addEventListener('touchstart', e => {
      if (e.target && e.target.closest('button')) return;
      if (e.touches && e.touches[0]) onStart(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    stage.addEventListener('touchmove', e => {
      if (!showroom.dragging) return;
      if (e.touches && e.touches[0]) onMove(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    stage.addEventListener('touchend', onEnd);
    stage.addEventListener('touchcancel', onEnd);

    stage.addEventListener('mousedown', e => {
      if (e.target && e.target.closest('button')) return;
      onStart(e.clientX, e.clientY);
    });
    window.addEventListener('mousemove', e => { if (showroom.dragging) onMove(e.clientX, e.clientY); });
    window.addEventListener('mouseup', onEnd);
  })();

  // Showroom REV ENGINE Button
  document.getElementById('btn-rev-engine').addEventListener('click', () => {
    const bikeObj = BBR.BIKE_STYLES.find(b => b.id === showroom.bikeId) || BBR.BIKE_STYLES[0];
    showroom.revTimer = 1.05;
    BBR.sfx.playEngineRev(bikeObj.engineProfile || 'standard');
  });
  document.getElementById('btn-close-garage').addEventListener('click', closeGarage);
  const btnShowroomEqSkill = document.getElementById('btn-showroom-eq-skill');
  if (btnShowroomEqSkill) {
    btnShowroomEqSkill.addEventListener('click', () => {
      const b = BBR.BIKE_STYLES.find(x => x.id === showroom.bikeId);
      if (b && b.skill) openSkillPreview(b.id);
    });
  }
  const btnCloseSkillPrev = document.getElementById('btn-close-skill-preview');
  if (btnCloseSkillPrev) btnCloseSkillPrev.addEventListener('click', () => { BBR.sfx.pickup(); closeSkillPreview(); });
  const btnDoneSkillPrev = document.getElementById('btn-skill-preview-done');
  if (btnDoneSkillPrev) btnDoneSkillPrev.addEventListener('click', () => { BBR.sfx.pickup(); closeSkillPreview(); });
  const btnReplaySkillPrev = document.getElementById('btn-skill-preview-replay');
  if (btnReplaySkillPrev) btnReplaySkillPrev.addEventListener('click', () => replaySkillPreview());
  const skillPrevBackdrop = document.getElementById('screen-skill-preview');
  if (skillPrevBackdrop) {
    skillPrevBackdrop.addEventListener('click', (e) => {
      if (e.target === skillPrevBackdrop) closeSkillPreview();
    });
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && skillPreview.open) closeSkillPreview();
  });
  document.querySelectorAll('.gtab-btn').forEach(b => {
    b.addEventListener('click', () => switchGarageTab(b.dataset.gtab));
  });

  document.getElementById('btn-copy-backup').addEventListener('click', () => {
    BBR.copyTextSafe(document.getElementById('backup-export-text').value);
  });
  document.getElementById('btn-restore-backup').addEventListener('click', () => {
    const raw = document.getElementById('backup-import-text').value.trim();
    if (!raw) { BBR.showToast('Paste a backup code first!', 'error'); return; }
    try {
      const decoded = JSON.parse(decodeURIComponent(escape(atob(raw))));
      localStorage.setItem(BBR.SAVE_KEY, JSON.stringify(decoded));
      BBR.saveData = BBR.loadSaveData();
      BBR.paintTargetBikeId = BBR.saveData.selectedBike;
      BBR.persistSave();
      renderGarageContent();
      renderBikePicker();
      BBR.showToast('Profile restored successfully!', 'success');
    } catch (e) {
      BBR.showToast('Invalid backup code!', 'error');
    }
  });

  document.getElementById('chk-fill-ai').addEventListener('change', BBR.updateStartButtonLabel);

  // 2-Category Main Home Hub Navigation (Solo vs AI / Multiplayer)
  const syncRiderNameFromInput = () => {
    const inp = document.getElementById('input-rider-name');
    if (inp) {
      BBR.saveData.name = inp.value.trim().slice(0, 12) || 'Rider';
      BBR.persistSave();
    }
  };
  document.getElementById('btn-cat-solo').addEventListener('click', () => {
    syncRiderNameFromInput();
    BBR.sfx.pickup();
    setHomeView('solo');
  });
  document.getElementById('btn-cat-mp').addEventListener('click', () => {
    syncRiderNameFromInput();
    BBR.sfx.pickup();
    setHomeView('multiplayer');
  });
  document.getElementById('btn-back-solo').addEventListener('click', () => {
    BBR.sfx.pickup();
    setHomeView('main');
  });
  document.getElementById('btn-back-mp').addEventListener('click', () => {
    BBR.sfx.pickup();
    setHomeView('main');
  });

  document.getElementById('btn-solo-ai').addEventListener('click', startSoloRace);
  document.getElementById('btn-mode-timeattack').addEventListener('click', startTimeAttackRace);
  document.getElementById('btn-mode-knockout').addEventListener('click', startKnockoutSoloRace);
  document.getElementById('btn-lobby-mode-classic').addEventListener('click', () => {
    BBR.sfx.pickup();
    BBR.setLobbyGameMode('classic');
  });
  document.getElementById('btn-lobby-mode-knockout').addEventListener('click', () => {
    BBR.sfx.pickup();
    BBR.setLobbyGameMode('knockout');
  });
  document.getElementById('btn-create-room').addEventListener('click', BBR.createRoom);
  document.getElementById('btn-join-room').addEventListener('click', BBR.joinRoom);
  document.getElementById('btn-leave-lobby').addEventListener('click', BBR.exitToHome);
  document.getElementById('btn-copy-code').addEventListener('click', () => BBR.copyTextSafe(BBR.mp.roomCode));
  document.getElementById('btn-start-mp-race').addEventListener('click', startMultiplayerRaceAsHost);
  document.getElementById('btn-finish-replay').addEventListener('click', () => {
    const prevMode = st.mode;
    stopRaceAudioAndOverlays();
    if (prevMode === 'timeattack') startTimeAttackRace();
    else if (prevMode === 'knockout') startKnockoutSoloRace();
    else startSoloRace();
  });
  document.getElementById('btn-finish-home').addEventListener('click', exitRaceSafe);
  document.getElementById('btn-finish-garage').addEventListener('click', () => {
    exitRaceSafe();
    openGarage('bikes');
  });

  // Start menu BGM smoothly on first user interaction (respects browser autoplay policy)
  function unlockMenuAudioOnFirstGesture(ev) {
    if (ev && ev.target && ev.target.closest && ev.target.closest('#btn-home-music, #btn-home-sfx')) return;
    BBR.sfx.init();
    if (!st.raceRunning) {
      BBR.sfx.startMenuMusic();
    }
  }
  ['pointerdown', 'touchstart', 'click', 'keydown'].forEach(evtName => {
    window.addEventListener(evtName, unlockMenuAudioOnFirstGesture, { passive: true });
  });

  // =========================================================================
  // UPCOMING MODES SNEAK PEEK MODAL & HYPE TRACKER
  // =========================================================================
  const UPCOMING_MODE_PREVIEWS = {
    morphrush: {
      id: 'morphrush',
      icon: '🔄',
      title: 'MORPH RUSH',
      category: 'SOLO VS AI',
      statusText: '🚀 NEXT UPDATE',
      statusCls: 'px-2.5 py-1 rounded-full text-[10px] font-arcade font-black bg-fuchsia-500/25 text-fuchsia-200 border border-fuchsia-400/50',
      tagline: 'Kick AI rivals to steal their Pro & Hyper bikes mid-race!',
      bullets: [
        { icon: '🏍️', head: 'Standard Bike Start', desc: 'No bike selection — start on a random free bike while 3 AI rivals ride Pro & Hyper machines.' },
        { icon: '👊', head: 'Kick to Swap Bikes (After 200m)', desc: 'Crash an AI rival with your kick or stolen skill to instantly take their Pro/Hyper bike & skill!' },
        { icon: '🏁', head: '10km Race • No Police', desc: 'Self-crashes never swap bikes. Upgrade mid-race and cross the finish line in 1st place!' }
      ]
    },
    policevsracers: {
      id: 'policevsracers',
      icon: '🚔',
      title: 'POLICE VS RACERS',
      category: '4P MULTIPLAYER',
      statusText: '🛠️ IN DEVELOPMENT',
      statusCls: 'px-2.5 py-1 rounded-full text-[10px] font-arcade font-black bg-sky-500/25 text-sky-200 border border-sky-400/50',
      tagline: '1 friend becomes the Police — 3 friends race to escape!',
      bullets: [
        { icon: '🚔', head: '1 Police vs 3 Racers', desc: 'One player drives the high-speed Police Interceptor while up to 3 friends sprint for freedom.' },
        { icon: '🚨', head: 'Hunt & Bust Your Friends', desc: 'Ram and takedown fleeing racers before they reach the finish line to win as Police!' },
        { icon: '⚡', head: 'Teamwork & Road Brawl', desc: 'Racers use Nitro, Kicks, and Pro Skills to dodge the siren and outrun their Police friend.' }
      ]
    },
    kingoftheroad: {
      id: 'kingoftheroad',
      icon: '👑',
      title: 'KING OF THE ROAD',
      category: '4P MULTIPLAYER',
      statusText: '🛠️ IN DEVELOPMENT',
      statusCls: 'px-2.5 py-1 rounded-full text-[10px] font-arcade font-black bg-amber-500/25 text-amber-200 border border-amber-400/50',
      tagline: 'Steal the Golden Crown and defend your throne!',
      bullets: [
        { icon: '👑', head: 'Grab the Golden Crown', desc: 'Collect the glowing Crown on the highway — every second you hold it racks up royal points!' },
        { icon: '👊', head: 'Kick to Steal the Throne', desc: 'Everyone hunts the King! Land a kick or Pro Skill hit on the Crown holder to steal it live.' },
        { icon: '🏆', head: '90s Brawl Showdown', desc: 'No finish line — survive nonstop highway chaos and finish with the highest Crown score!' }
      ]
    }
  };

  const HYPE_STORAGE_KEY = 'bbr_hyped_modes_v1';
  let activePreviewModeId = null;

  function loadHypedModes() {
    try {
      const raw = localStorage.getItem(HYPE_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveHypedModes(list) {
    try { localStorage.setItem(HYPE_STORAGE_KEY, JSON.stringify(list)); } catch (e) {}
  }

  function updatePreviewHypeBtn(modeId) {
    const btn = document.getElementById('btn-preview-hype');
    if (!btn) return;
    const hyped = loadHypedModes().includes(modeId);
    if (hyped) {
      btn.textContent = '🔥 HYPED! COMING SOON';
      btn.className = 'btn-arcade w-full py-3.5 rounded-2xl font-arcade text-xs sm:text-sm font-black text-emerald-200 bg-emerald-600/30 border-2 border-emerald-400/75';
    } else {
      btn.textContent = '🔥 HYPE ME UP!';
      btn.className = 'btn-arcade w-full py-3.5 rounded-2xl font-arcade text-xs sm:text-sm font-black text-slate-950 bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 shadow-lg shadow-orange-500/30';
    }
  }

  function openModePreview(modeId) {
    const data = UPCOMING_MODE_PREVIEWS[modeId];
    if (!data) return;
    activePreviewModeId = modeId;

    const statusEl = document.getElementById('preview-status-badge');
    const catEl = document.getElementById('preview-cat-badge');
    const iconEl = document.getElementById('preview-icon');
    const titleEl = document.getElementById('preview-title');
    const tagEl = document.getElementById('preview-tagline');
    const bulletsEl = document.getElementById('preview-bullets');

    if (statusEl) { statusEl.textContent = data.statusText; statusEl.className = data.statusCls; }
    if (catEl) catEl.textContent = data.category;
    if (iconEl) iconEl.textContent = data.icon;
    if (titleEl) titleEl.textContent = data.title;
    if (tagEl) tagEl.textContent = data.tagline;

    if (bulletsEl) {
      bulletsEl.innerHTML = '';
      data.bullets.forEach(b => {
        const row = document.createElement('div');
        row.className = 'rounded-2xl px-3.5 py-2.5 bg-slate-900/90 border border-slate-700/80 flex items-start gap-2.5';
        row.innerHTML = `
          <span class="text-lg leading-none mt-0.5 shrink-0">${b.icon}</span>
          <div>
            <div class="font-arcade text-[11px] font-black text-amber-300">${b.head}</div>
            <div class="text-[11px] text-slate-300 mt-0.5 leading-snug">${b.desc}</div>
          </div>
        `;
        bulletsEl.appendChild(row);
      });
    }

    updatePreviewHypeBtn(modeId);
    const modal = document.getElementById('screen-mode-preview');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
    BBR.sfx.pickup();
  }

  function closeModePreview() {
    activePreviewModeId = null;
    const modal = document.getElementById('screen-mode-preview');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  }

  document.querySelectorAll('[data-preview-mode]').forEach(el => {
    el.addEventListener('click', () => openModePreview(el.dataset.previewMode));
  });
  const btnClosePrev = document.getElementById('btn-close-preview');
  if (btnClosePrev) btnClosePrev.addEventListener('click', () => { BBR.sfx.pickup(); closeModePreview(); });
  const prevBackdrop = document.getElementById('screen-mode-preview');
  if (prevBackdrop) {
    prevBackdrop.addEventListener('click', e => {
      if (e.target === prevBackdrop) closeModePreview();
    });
  }
  const btnHype = document.getElementById('btn-preview-hype');
  if (btnHype) {
    btnHype.addEventListener('click', () => {
      if (!activePreviewModeId) return;
      const data = UPCOMING_MODE_PREVIEWS[activePreviewModeId];
      const list = loadHypedModes();
      if (!list.includes(activePreviewModeId)) {
        list.push(activePreviewModeId);
        saveHypedModes(list);
        BBR.sfx.checkpoint();
        BBR.showToast(`🔥 Hyped for ${data.title}! Coming in an upcoming update!`, 'success');
      } else {
        BBR.sfx.pickup();
        BBR.showToast(`🔥 You're already hyped for ${data.title}! Stay tuned!`, 'info');
      }
      updatePreviewHypeBtn(activePreviewModeId);
    });
  }

  window.addEventListener('DOMContentLoaded', () => {
    document.getElementById('input-rider-name').value = BBR.saveData.name;
    BBR.persistSave();
    BBR.updateAudioButtons();
    setHomeView('main');
    renderBikePicker();
    BBR.sfx.startMenuMusic();
    requestAnimationFrame(gameLoop);
  });
})(window.BBR = window.BBR || {});
