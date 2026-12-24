(function (BBR) {
  'use strict';

  BBR.SAVE_KEY = 'blaze_bike_rush_save_v2';
  BBR.RACE_DISTANCE = 10000;
  BBR.CRASH_DURATION = 1.45;
  BBR.INVINCIBLE_DURATION = 2.0;
  BBR.SKILL_COOLDOWN = 12.0;

  BBR.TIME_ATTACK_CONFIG = {
    initialTime: 38,
    checkpoints: [
      { z: 2000, bonusSec: 32, bonusCoins: 25, label: 'CHECKPOINT 1' },
      { z: 4000, bonusSec: 30, bonusCoins: 30, label: 'CHECKPOINT 2' },
      { z: 6000, bonusSec: 28, bonusCoins: 35, label: 'CHECKPOINT 3' },
      { z: 8000, bonusSec: 26, bonusCoins: 40, label: 'CHECKPOINT 4' }
    ],
    medals: {
      gold:   { maxSec: 125, bonusCoins: 250, icon: '🥇', name: 'GOLD' },
      silver: { maxSec: 142, bonusCoins: 160, icon: '🥈', name: 'SILVER' },
      bronze: { maxSec: 9999, bonusCoins: 100, icon: '🥉', name: 'BRONZE' }
    }
  };

  BBR.KNOCKOUT_CONFIG = {
    trackLength: 16500,
    introDuration: 6.0,
    roundTimes: { 4: 40, 3: 30, 2: 20 },
    warnThreshold: 10,
    placeBonuses: [250, 150, 90, 50]
  };

  BBR.ZONES = [
    { name: 'NEON CITY', start: 0, bg: '#060814', road: '#13192b', glow: '#00f5ff', curb: '#ff3b5c', banner: null },
    { name: 'DESERT CANYON', start: 2500, bg: '#140b06', road: '#221712', glow: '#f97316', curb: '#f59e0b', banner: '25% • DESERT CANYON!' },
    { name: 'COASTAL HIGHWAY', start: 5000, bg: '#05121a', road: '#112230', glow: '#38bdf8', curb: '#22d3ee', banner: 'HALFWAY! • COASTAL HIGHWAY!' },
    { name: 'VOLCANIC APEX', start: 7500, bg: '#160509', road: '#241016', glow: '#ff2e4c', curb: '#fbbf24', banner: 'FINAL STRETCH! • VOLCANIC APEX!' }
  ];

  // Dark Tunnel Configurations (easy to expand or customize in the future)
  BBR.TUNNELS = [
    { id: 'neon_underpass', name: 'NEON UNDERPASS', start: 1100, end: 1900, warnDist: 280, fadeLen: 110, darkness: 0.78, lightColor: '#38bdf8', lightSpacing: 46 },
    { id: 'canyon_tunnel',  name: 'CANYON TUNNEL',  start: 3000, end: 3900, warnDist: 280, fadeLen: 110, darkness: 0.84, lightColor: '#fbbf24', lightSpacing: 46 },
    { id: 'volcanic_abyss', name: 'ABYSS TUNNEL',   start: 5200, end: 6100, warnDist: 280, fadeLen: 110, darkness: 0.86, lightColor: '#fb7185', lightSpacing: 46 }
  ];

  BBR.BIKE_STYLES = [
    { id: 'crimson', name: 'Crimson', fullName: 'Crimson Fury', tier: 'starter', price: 0, primary: '#ff3b5c', accent: '#ff8c00', glow: 'rgba(255,59,92,0.75)', speedMul: 1.00, nitroMul: 1.00, kickMul: 1.00, engineProfile: 'standard', skill: null },
    { id: 'cyber', name: 'Cyber', fullName: 'Cyber Pulse', tier: 'starter', price: 0, primary: '#00e5ff', accent: '#0077ff', glow: 'rgba(0,229,255,0.75)', speedMul: 1.00, nitroMul: 1.02, kickMul: 0.98, engineProfile: 'standard', skill: null },
    { id: 'venom', name: 'Venom', fullName: 'Venom Strike', tier: 'starter', price: 0, primary: '#39ff14', accent: '#00c853', glow: 'rgba(57,255,20,0.75)', speedMul: 1.01, nitroMul: 0.98, kickMul: 1.01, engineProfile: 'standard', skill: null },
    { id: 'solar', name: 'Solar', fullName: 'Solar Apex', tier: 'starter', price: 0, primary: '#ffd700', accent: '#ff6f00', glow: 'rgba(255,215,0,0.75)', speedMul: 1.00, nitroMul: 1.01, kickMul: 1.00, engineProfile: 'standard', skill: null },
    {
      id: 'phantom', name: 'Phantom GT', fullName: 'Phantom GT', tier: 'pro', price: 2000,
      primary: '#a855f7', accent: '#e879f9', glow: 'rgba(168,85,247,0.9)',
      speedMul: 1.07, nitroMul: 1.10, kickMul: 1.08, engineProfile: 'turbo',
      skill: { id: 'oil', icon: '🛢️', name: 'Oil Slick Drop', callout: '🛢️ OIL SLICK DROPPED!', desc: 'Drops slippery oil (4.5s) that spins out rivals & police.' }
    },
    {
      id: 'inferno', name: 'Inferno X', fullName: 'Inferno X', tier: 'pro', price: 3500,
      primary: '#f97316', accent: '#ff2e4c', glow: 'rgba(249,115,22,0.92)',
      speedMul: 1.12, nitroMul: 1.15, kickMul: 1.16, engineProfile: 'vtwin',
      skill: { id: 'spikes', icon: '📌', name: 'Spike Strip', callout: '📌 SPIKE STRIP DEPLOYED!', desc: 'Deploys glowing spikes (5.5s) that puncture rivals & police.' }
    },
    {
      id: 'valkyrie', name: 'Valkyrie Z', fullName: 'Valkyrie Z', tier: 'pro', price: 5200,
      primary: '#e0f2fe', accent: '#00f5ff', glow: 'rgba(0,245,255,0.95)',
      speedMul: 1.17, nitroMul: 1.22, kickMul: 1.18, engineProfile: 'turbine',
      skill: { id: 'emp', icon: '⚡', name: 'EMP Shockwave', callout: '⚡ EMP SHOCKWAVE!', desc: 'Blasts nearby rivals & police sideways and jams engines (2s).' }
    },
    {
      id: 'apex', name: 'Apex Demon', fullName: 'Apex Demon', tier: 'hyper', price: 8000,
      primary: '#1e1b4b', accent: '#fbbf24', glow: 'rgba(255,40,80,0.98)',
      speedMul: 1.24, nitroMul: 1.28, kickMul: 1.26, engineProfile: 'beast',
      skill: { id: 'shield', icon: '🛡️', name: 'Demon Ram Shield', callout: '🛡️ DEMON RAM SHIELD!', desc: 'Fiery 4s shield smashes walls, cars, rivals & police flying!' }
    },
    {
      id: 'frostbite', name: 'Frostbite V8', fullName: 'Frostbite V8', tier: 'pro', price: 9400,
      primary: '#0ea5e9', accent: '#e0f2fe', glow: 'rgba(56,189,248,0.96)',
      speedMul: 1.20, nitroMul: 1.24, kickMul: 1.22, engineProfile: 'cryo', engineLabel: 'CRYO V8',
      skill: { id: 'freeze', icon: '❄️', name: 'Cryo Freeze', callout: '❄️ CRYO FREEZE!', desc: 'Freezes nearby rivals & police in ice (2.5s), slowing them down (+10🪙/hit).' }
    },
    {
      id: 'novawing', name: 'Nova Wing', fullName: 'Nova Wing', tier: 'hyper', price: 12000,
      primary: '#f8fafc', accent: '#fbbf24', glow: 'rgba(168,85,247,0.98)',
      speedMul: 1.27, nitroMul: 1.32, kickMul: 1.24, engineProfile: 'aerojet', engineLabel: 'AERO JET',
      skill: { id: 'skyboost', icon: '🚀', name: 'Sky Boost', callout: '🚀 SKY BOOST ENGAGED!', desc: 'Launches airborne for 4s, soaring over cars, rivals, police & work zones! (Locked in tunnels)' }
    }
  ];

  BBR.UPGRADE_CONFIG = [
    { key: 'speed', name: 'Top Speed', icon: '🚀', desc: 'Increases cruising & top speed across all bikes.', costs: [0, 300, 650, 1200, 2200] },
    { key: 'nitro', name: 'Nitro System', icon: '⚡', desc: 'Boosts Nitro power & fuel efficiency.', costs: [0, 250, 550, 1000, 1900] },
    { key: 'kick', name: 'Kick Power', icon: '👊', desc: 'Stronger brawl knockback vs rivals & police.', costs: [0, 250, 500, 950, 1800] }
  ];

  BBR.PAINT_SKINS = [
    { id: 'stock', name: 'Stock Factory', price: 0, primary: null, accent: null, glow: null, prism: false },
    { id: 'stealth', name: 'Matte Stealth', price: 600, primary: '#1e293b', accent: '#ef4444', glow: 'rgba(239,68,68,0.85)', prism: false },
    { id: 'frost', name: 'Ice Frost', price: 950, primary: '#38bdf8', accent: '#f8fafc', glow: 'rgba(56,189,248,0.9)', prism: false },
    { id: 'rose', name: 'Neon Rose', price: 1350, primary: '#ec4899', accent: '#a855f7', glow: 'rgba(236,72,153,0.9)', prism: false },
    { id: 'emerald', name: 'Cyber Emerald', price: 1800, primary: '#10b981', accent: '#a3e635', glow: 'rgba(16,185,129,0.9)', prism: false },
    { id: 'gold', name: 'Gold Chrome', price: 2350, primary: '#eab308', accent: '#fef08a', glow: 'rgba(250,204,21,0.95)', prism: false },
    { id: 'galaxy', name: 'Galaxy Prism', price: 3000, primary: '#6366f1', accent: '#00f5ff', glow: 'rgba(139,92,246,0.95)', prism: true }
  ];

  BBR.AI_NAMES = ['BlazeAI', 'TurboRaj', 'Shadow99', 'ViperBot'];
  BBR.COMIC_WORDS = ['SMASH!', 'POW!', 'WHAM!', 'KNOCKOUT!'];

  BBR.createDefaultBikeSkins = function () {
    const map = {};
    BBR.BIKE_STYLES.forEach(b => {
      map[b.id] = { unlocked: ['stock'], equipped: 'stock' };
    });
    return map;
  };

  BBR.defaultSave = function () {
    return {
      name: 'Rider',
      coins: 0,
      unlockedBikes: ['crimson', 'cyber', 'venom', 'solar'],
      selectedBike: 'crimson',
      bikeSkins: BBR.createDefaultBikeSkins(),
      upgrades: { speed: 1, nitro: 1, kick: 1 },
      timeAttack: { bestTime: null, bestMedal: null, clears: 0 },
      knockout: { wins: 0, played: 0 }
    };
  };

  BBR.loadSaveData = function () {
    try {
      const raw = localStorage.getItem(BBR.SAVE_KEY);
      if (!raw) return BBR.defaultSave();
      const p = JSON.parse(raw);
      const def = BBR.defaultSave();
      const bikeSkins = BBR.createDefaultBikeSkins();

      if (p.bikeSkins && typeof p.bikeSkins === 'object') {
        BBR.BIKE_STYLES.forEach(b => {
          const entry = p.bikeSkins[b.id];
          if (entry && typeof entry === 'object') {
            const unl = Array.isArray(entry.unlocked) ? Array.from(new Set(['stock', ...entry.unlocked])) : ['stock'];
            const eq = (typeof entry.equipped === 'string' && unl.includes(entry.equipped) && BBR.PAINT_SKINS.some(s => s.id === entry.equipped))
              ? entry.equipped : 'stock';
            bikeSkins[b.id] = { unlocked: unl, equipped: eq };
          }
        });
      }

      return {
        name: (typeof p.name === 'string' && p.name.trim()) ? p.name.trim().slice(0, 12) : def.name,
        coins: Math.max(0, Math.floor(Number(p.coins) || 0)),
        unlockedBikes: Array.isArray(p.unlockedBikes) ? Array.from(new Set([...def.unlockedBikes, ...p.unlockedBikes])) : def.unlockedBikes,
        selectedBike: BBR.BIKE_STYLES.some(b => b.id === p.selectedBike) ? p.selectedBike : def.selectedBike,
        bikeSkins,
        upgrades: {
          speed: Math.min(5, Math.max(1, Number(p.upgrades && p.upgrades.speed) || 1)),
          nitro: Math.min(5, Math.max(1, Number(p.upgrades && p.upgrades.nitro) || 1)),
          kick: Math.min(5, Math.max(1, Number(p.upgrades && p.upgrades.kick) || 1))
        },
        timeAttack: {
          bestTime: (p.timeAttack && typeof p.timeAttack.bestTime === 'number' && p.timeAttack.bestTime > 0 && isFinite(p.timeAttack.bestTime))
            ? p.timeAttack.bestTime : null,
          bestMedal: (p.timeAttack && ['gold', 'silver', 'bronze'].includes(p.timeAttack.bestMedal))
            ? p.timeAttack.bestMedal : null,
          clears: Math.max(0, Math.floor(Number(p.timeAttack && p.timeAttack.clears) || 0))
        },
        knockout: {
          wins: Math.max(0, Math.floor(Number(p.knockout && p.knockout.wins) || 0)),
          played: Math.max(0, Math.floor(Number(p.knockout && p.knockout.played) || 0))
        }
      };
    } catch (e) {
      return BBR.defaultSave();
    }
  };

  BBR.saveData = BBR.loadSaveData();
  BBR.paintTargetBikeId = BBR.saveData.selectedBike;

  BBR.getEquippedSkinForBike = function (bikeId) {
    const entry = BBR.saveData.bikeSkins && BBR.saveData.bikeSkins[bikeId];
    return (entry && entry.equipped) ? entry.equipped : 'stock';
  };

  BBR.getUnlockedSkinsForBike = function (bikeId) {
    const entry = BBR.saveData.bikeSkins && BBR.saveData.bikeSkins[bikeId];
    return (entry && Array.isArray(entry.unlocked)) ? entry.unlocked : ['stock'];
  };

  BBR.persistSave = function () {
    try {
      localStorage.setItem(BBR.SAVE_KEY, JSON.stringify(BBR.saveData));
    } catch (e) {}
    const hc = document.getElementById('home-coins');
    const gc = document.getElementById('garage-coins');
    const sb = document.getElementById('home-skin-badge');
    if (hc) hc.textContent = BBR.saveData.coins.toLocaleString();
    if (gc) gc.textContent = BBR.saveData.coins.toLocaleString();
    const eqSkinId = BBR.getEquippedSkinForBike(BBR.saveData.selectedBike);
    const skinObj = BBR.PAINT_SKINS.find(s => s.id === eqSkinId) || BBR.PAINT_SKINS[0];
    if (sb) sb.textContent = `🎨 ${skinObj.name}`;
  };

  BBR.getEffectiveBikeColors = function (bikeId, skinId) {
    const bike = BBR.BIKE_STYLES.find(b => b.id === bikeId) || BBR.BIKE_STYLES[0];
    const skin = BBR.PAINT_SKINS.find(s => s.id === skinId);
    if (skin && skin.id !== 'stock' && skin.primary) {
      return { primary: skin.primary, accent: skin.accent, glow: skin.glow, prism: !!skin.prism };
    }
    return { primary: bike.primary, accent: bike.accent, glow: bike.glow, prism: false };
  };

  BBR.getPlayerStats = function (bikeId) {
    const bike = BBR.BIKE_STYLES.find(b => b.id === bikeId) || BBR.BIKE_STYLES[0];
    const u = BBR.saveData.upgrades;
    return {
      speedMul: bike.speedMul * (1 + (u.speed - 1) * 0.04),
      nitroMul: bike.nitroMul * (1 + (u.nitro - 1) * 0.06),
      kickMul: bike.kickMul * (1 + (u.kick - 1) * 0.07)
    };
  };

  // Shared UI Helpers
  let toastTimer = null;
  BBR.showToast = function (msg, type = 'info') {
    const box = document.getElementById('toast-box');
    const inner = document.getElementById('toast-inner');
    if (!box || !inner) return;
    inner.textContent = msg;
    if (type === 'error') {
      inner.className = 'px-4 py-3 rounded-2xl text-center text-sm font-bold border shadow-xl bg-rose-950/95 border-rose-500/70 text-rose-100';
    } else if (type === 'success') {
      inner.className = 'px-4 py-3 rounded-2xl text-center text-sm font-bold border shadow-xl bg-emerald-950/95 border-emerald-400/70 text-emerald-100';
    } else {
      inner.className = 'px-4 py-3 rounded-2xl text-center text-sm font-bold border shadow-xl bg-slate-900/95 border-cyan-400/60 text-cyan-100';
    }
    box.classList.remove('opacity-0', '-translate-y-4');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.add('opacity-0', '-translate-y-4'), 2800);
  };

  let calloutTimer = null;
  BBR.showCallout = function (text) {
    const el = document.getElementById('banner-callout');
    const txt = document.getElementById('banner-callout-text');
    if (!el || !txt) return;
    txt.textContent = text;
    el.classList.remove('opacity-0');
    clearTimeout(calloutTimer);
    calloutTimer = setTimeout(() => el.classList.add('opacity-0'), 2200);
  };

  BBR.copyTextSafe = function (text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      BBR.showToast('Copied to clipboard!', 'success');
    } catch (e) {
      BBR.showToast('Copy failed. Please copy manually.', 'error');
    }
    document.body.removeChild(ta);
  };
})(window.BBR = window.BBR || {});
