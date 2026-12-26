(function (BBR) {
  'use strict';

  BBR.drawSuperbike = function (targetCtx, x, y, racer, now, scale = 1, showName = true) {
    const bikeId = racer.bike || 'crimson';
    const style = BBR.BIKE_STYLES.find(b => b.id === bikeId) || BBR.BIKE_STYLES[0];
    const colors = BBR.getEffectiveBikeColors(bikeId, racer.skin || 'stock');
    const isProBike = style.tier !== 'starter';
    const upg = (racer.isLocal && BBR.saveData && BBR.saveData.upgrades)
      ? BBR.saveData.upgrades
      : { speed: 1, nitro: 1, kick: 1 };

    const activePrimary = colors.prism ? `hsl(${(now * 0.14) % 360}, 90%, 56%)` : colors.primary;
    const activeAccent = colors.prism ? `hsl(${((now * 0.14) + 120) % 360}, 95%, 62%)` : colors.accent;
    const activeGlow = colors.prism ? `hsl(${(now * 0.14) % 360}, 95%, 60%)` : colors.glow;

    const flyAlt = (racer.flyAlt && racer.flyAlt > 0.01) ? Math.min(1, racer.flyAlt) : 0;

    // Ground Shadow when Airborne (Sky Boost)
    if (flyAlt > 0.01 && showName) {
      targetCtx.save();
      targetCtx.translate(x, y + 12);
      const shScale = Math.max(0.68, 1 - flyAlt * 0.24) * scale;
      targetCtx.scale(shScale, shScale);
      targetCtx.fillStyle = `rgba(2, 6, 20, ${(0.52 - flyAlt * 0.16).toFixed(3)})`;
      targetCtx.beginPath();
      targetCtx.ellipse(0, 0, 18, 34, 0, 0, Math.PI * 2);
      targetCtx.fill();
      // Subtle violet-gold ground reflection beneath airborne jet
      targetCtx.strokeStyle = `rgba(168, 85, 247, ${(0.35 * flyAlt).toFixed(3)})`;
      targetCtx.lineWidth = 2;
      targetCtx.beginPath();
      targetCtx.ellipse(0, 0, 22, 38, 0, 0, Math.PI * 2);
      targetCtx.stroke();
      targetCtx.restore();
    }

    targetCtx.save();
    const liftY = flyAlt > 0.01 ? (y - flyAlt * 34) : y;
    const effScale = scale * (1 + flyAlt * 0.42);
    targetCtx.translate(x, liftY);
    if (effScale !== 1) targetCtx.scale(effScale, effScale);

    if (racer.busted) {
      targetCtx.globalAlpha = 0.55;
    } else if (racer.invincibleTimer > 0 && Math.floor(now / 90) % 2 === 0) {
      targetCtx.globalAlpha = 0.42;
    }
    if (racer.crashed) {
      targetCtx.rotate(now * 0.016);
    } else if (racer.leanAngle) {
      targetCtx.rotate(racer.leanAngle);
    }

    // Forward Dual Headlight Beams (in-race only)
    if (showName && !racer.crashed && !racer.busted) {
      const beamGrad = targetCtx.createLinearGradient(0, -24, 0, -96);
      beamGrad.addColorStop(0, 'rgba(254, 249, 195, 0.34)');
      beamGrad.addColorStop(1, 'rgba(254, 249, 195, 0)');
      targetCtx.fillStyle = beamGrad;
      targetCtx.beginPath();
      targetCtx.moveTo(-6, -24);
      targetCtx.lineTo(-24, -96);
      targetCtx.lineTo(24, -96);
      targetCtx.lineTo(6, -24);
      targetCtx.closePath();
      targetCtx.fill();
    }

    // Pro Bike / Galaxy Prism Neon Underglow
    if ((isProBike || colors.prism) && !racer.crashed) {
      const pulse = 0.86 + Math.sin(now * 0.01) * 0.16;
      targetCtx.save();
      targetCtx.fillStyle = activeGlow;
      targetCtx.globalAlpha = 0.38 * pulse;
      const ugW = bikeId === 'apex' ? 24 : (bikeId === 'valkyrie' ? 22 : 19);
      const ugH = bikeId === 'inferno' || bikeId === 'apex' ? 37 : 34;
      targetCtx.beginPath();
      targetCtx.ellipse(0, 2, ugW * pulse, ugH * pulse, 0, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.restore();
    }

    // Demon Ram Shield — Curved Front Neon Yellow Energy Barricade
    if (racer.shieldTimer > 0) {
      targetCtx.save();
      const pulse = 0.88 + Math.sin(now * 0.018) * 0.12;
      const expireBlink = (racer.shieldTimer < 0.85 && Math.floor(now / 80) % 2 === 0) ? 0.52 : 1.0;
      const cxS = 0;
      const cyS = -4;
      const rOut = 40;
      const rIn = 30.5;
      const aStart = -Math.PI * 0.79;
      const aEnd = -Math.PI * 0.21;

      targetCtx.globalAlpha = expireBlink;

      // 1. Soft Forward Neon Aura Sweep
      const auraGrad = targetCtx.createRadialGradient(cxS, cyS - 26, 6, cxS, cyS - 26, 36);
      auraGrad.addColorStop(0, `rgba(254, 240, 138, ${(0.36 * pulse).toFixed(3)})`);
      auraGrad.addColorStop(0.6, `rgba(250, 204, 21, ${(0.18 * pulse).toFixed(3)})`);
      auraGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      targetCtx.fillStyle = auraGrad;
      targetCtx.beginPath();
      targetCtx.arc(cxS, cyS, rOut + 10, aStart - 0.06, aEnd + 0.06);
      targetCtx.arc(cxS, cyS, rIn - 4, aEnd + 0.06, aStart - 0.06, true);
      targetCtx.closePath();
      targetCtx.fill();

      // 2. Curved Translucent Neon-Yellow Energy Barricade Body
      const bodyGrad = targetCtx.createLinearGradient(0, cyS - rOut, 0, cyS - rIn + 14);
      bodyGrad.addColorStop(0, `rgba(254, 249, 195, ${(0.56 * pulse).toFixed(3)})`);
      bodyGrad.addColorStop(0.55, `rgba(250, 204, 21, ${(0.34 * pulse).toFixed(3)})`);
      bodyGrad.addColorStop(1, `rgba(245, 158, 11, ${(0.14 * pulse).toFixed(3)})`);
      targetCtx.fillStyle = bodyGrad;
      targetCtx.beginPath();
      targetCtx.arc(cxS, cyS, rOut, aStart, aEnd);
      targetCtx.arc(cxS, cyS, rIn, aEnd, aStart, true);
      targetCtx.closePath();
      targetCtx.fill();

      // 3. Sci-Fi Energy Barricade Ribs (Segments inside the curved shield)
      targetCtx.strokeStyle = `rgba(254, 249, 195, ${(0.52 * pulse).toFixed(3)})`;
      targetCtx.lineWidth = 1.4;
      for (let i = 1; i <= 5; i++) {
        const ang = aStart + ((aEnd - aStart) * i) / 6;
        targetCtx.beginPath();
        targetCtx.moveTo(cxS + Math.cos(ang) * (rIn + 1), cyS + Math.sin(ang) * (rIn + 1));
        targetCtx.lineTo(cxS + Math.cos(ang) * (rOut - 1), cyS + Math.sin(ang) * (rOut - 1));
        targetCtx.stroke();
      }

      // 4. Inner Curved Support Rim
      targetCtx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
      targetCtx.lineWidth = 1.6;
      targetCtx.lineCap = 'round';
      targetCtx.beginPath();
      targetCtx.arc(cxS, cyS, rIn, aStart + 0.03, aEnd - 0.03);
      targetCtx.stroke();

      // 5. Outer Bright Neon-Yellow Barricade Tube + Hot White-Yellow Core
      targetCtx.shadowColor = '#facc15';
      targetCtx.shadowBlur = 16 * pulse;
      targetCtx.strokeStyle = '#fde047';
      targetCtx.lineWidth = 3.6;
      targetCtx.beginPath();
      targetCtx.arc(cxS, cyS, rOut, aStart, aEnd);
      targetCtx.stroke();

      targetCtx.shadowBlur = 6;
      targetCtx.strokeStyle = '#fefce8';
      targetCtx.lineWidth = 1.5;
      targetCtx.beginPath();
      targetCtx.arc(cxS, cyS, rOut - 0.5, aStart + 0.04, aEnd - 0.04);
      targetCtx.stroke();

      // 6. Glowing Neon Side End-Caps / Energy Nodes
      [aStart, aEnd].forEach(ang => {
        const ex = cxS + Math.cos(ang) * ((rOut + rIn) * 0.5);
        const ey = cyS + Math.sin(ang) * ((rOut + rIn) * 0.5);
        targetCtx.fillStyle = '#fef9c3';
        targetCtx.shadowColor = '#facc15';
        targetCtx.shadowBlur = 10;
        targetCtx.beginPath();
        targetCtx.arc(ex, ey, 2.8 * pulse, 0, Math.PI * 2);
        targetCtx.fill();
      });

      targetCtx.restore();
    }

    // EMP Expanding Ring
    if (racer.empRingTimer > 0) {
      const rad = (0.6 - racer.empRingTimer) * 260;
      targetCtx.strokeStyle = '#00f5ff';
      targetCtx.lineWidth = 4;
      targetCtx.beginPath();
      targetCtx.arc(0, 0, rad, 0, Math.PI * 2);
      targetCtx.stroke();
    }

    // Cryo Freeze Expanding Ice Wave Ring
    if (racer.cryoRingTimer > 0) {
      const prog = Math.max(0, 0.65 - racer.cryoRingTimer) / 0.65;
      const rad = prog * 195;
      targetCtx.save();
      targetCtx.strokeStyle = '#e0f2fe';
      targetCtx.fillStyle = `rgba(56, 189, 248, ${(0.22 * (1 - prog)).toFixed(3)})`;
      targetCtx.shadowColor = '#38bdf8';
      targetCtx.shadowBlur = 16;
      targetCtx.lineWidth = 4.5;
      targetCtx.beginPath();
      targetCtx.arc(0, 0, rad, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.stroke();
      targetCtx.restore();
    }

    // Helper: Draw Exhaust Flames
    function drawFlame(fx, fy, fw, flen, color) {
      targetCtx.fillStyle = color;
      targetCtx.beginPath();
      targetCtx.moveTo(fx - fw, fy);
      targetCtx.lineTo(fx, fy + flen);
      targetCtx.lineTo(fx + fw, fy);
      targetCtx.closePath();
      targetCtx.fill();
    }

    const showFlame = !racer.crashed && !racer.busted && racer.speed > 14;
    const flameLen = racer.nitroActive
      ? (28 + Math.random() * 14)
      : (isProBike ? (12 + Math.random() * 6) : (6 + Math.random() * 4));
    const flameColor = bikeId === 'frostbite'
      ? (racer.nitroActive ? '#e0f2fe' : '#38bdf8')
      : (bikeId === 'novawing'
        ? ((racer.nitroActive || flyAlt > 0.05) ? '#fbbf24' : '#c084fc')
        : (racer.nitroActive
          ? (style.tier === 'hyper' ? '#fbbf24' : (bikeId === 'inferno' ? '#ff5722' : '#00f5ff'))
          : (isProBike ? activeAccent : '#fb923c')));

    // =======================================================================
    // 8 DISTINCT TOP-DOWN BIKE MODELS (Matching 3D Showroom, Exact Same Size)
    // =======================================================================
    if (bikeId === 'cyber') {
      // 2. CYBER PULSE — Low-Slung Modern Aero Sportbike
      targetCtx.fillStyle = '#334155';
      targetCtx.fillRect(-7.5, 17, 2.8, 7);
      targetCtx.fillRect(4.7, 17, 2.8, 7);
      if (showFlame) {
        drawFlame(-6.1, 24, 1.8, flameLen, flameColor);
        drawFlame(6.1, 24, 1.8, flameLen, flameColor);
      }
      // Aero Disc Tires
      targetCtx.fillStyle = '#090d16';
      targetCtx.beginPath(); targetCtx.roundRect(-3.6, -31, 7.2, 13, 3.5); targetCtx.fill();
      targetCtx.beginPath(); targetCtx.roundRect(-5.6, 15, 11.2, 14, 4); targetCtx.fill();
      // Sleek streamlined body
      targetCtx.shadowColor = activePrimary; targetCtx.shadowBlur = racer.isLocal ? 14 : 7;
      targetCtx.fillStyle = activePrimary;
      targetCtx.beginPath(); targetCtx.roundRect(-10.5, -24, 21, 43, 8); targetCtx.fill();
      targetCtx.shadowBlur = 0;
      // Side accent trim strips
      targetCtx.fillStyle = activeAccent;
      targetCtx.fillRect(-11, -14, 2.2, 26);
      targetCtx.fillRect(8.8, -14, 2.2, 26);
      // Smooth visor canopy & LED bar
      targetCtx.fillStyle = 'rgba(56, 189, 248, 0.72)';
      targetCtx.beginPath(); targetCtx.roundRect(-6.5, -21, 13, 10, 4); targetCtx.fill();
      targetCtx.fillStyle = '#fef08a';
      targetCtx.fillRect(-7, -25, 14, 2.5);
      // Compact bars
      targetCtx.strokeStyle = '#94a3b8'; targetCtx.lineWidth = 2.4;
      targetCtx.beginPath(); targetCtx.moveTo(-12.5, -13); targetCtx.lineTo(12.5, -13); targetCtx.stroke();

    } else if (bikeId === 'venom') {
      // 3. VENOM STRIKE — Naked Streetfighter (Exposed Frame + Wide Bars)
      targetCtx.fillStyle = '#1e293b';
      targetCtx.fillRect(-10, 14, 3.6, 8);
      targetCtx.fillRect(6.4, 14, 3.6, 8);
      if (showFlame) {
        drawFlame(-8.2, 22, 2.1, flameLen, flameColor);
        drawFlame(8.2, 22, 2.1, flameLen, flameColor);
      }
      targetCtx.fillStyle = '#090d16';
      targetCtx.beginPath(); targetCtx.roundRect(-4, -30, 8, 12, 3.5); targetCtx.fill();
      targetCtx.beginPath(); targetCtx.roundRect(-6, 15, 12, 13, 4); targetCtx.fill();
      // Exposed engine & trellis frame tubes
      targetCtx.fillStyle = '#334155';
      targetCtx.beginPath(); targetCtx.roundRect(-8, -12, 16, 22, 4); targetCtx.fill();
      targetCtx.strokeStyle = activeAccent; targetCtx.lineWidth = 2.2;
      targetCtx.beginPath();
      targetCtx.moveTo(-7, -14); targetCtx.lineTo(-9, 10);
      targetCtx.moveTo(7, -14); targetCtx.lineTo(9, 10);
      targetCtx.stroke();
      // Muscular tank + side shrouds + compact cowl
      targetCtx.shadowColor = activePrimary; targetCtx.shadowBlur = racer.isLocal ? 12 : 6;
      targetCtx.fillStyle = activePrimary;
      targetCtx.beginPath(); targetCtx.roundRect(-9, -15, 18, 14, 5); targetCtx.fill();
      targetCtx.beginPath(); targetCtx.roundRect(-5.5, -25, 11, 8, 3); targetCtx.fill();
      targetCtx.beginPath(); targetCtx.roundRect(-5, 10, 10, 10, 3); targetCtx.fill();
      targetCtx.shadowBlur = 0;
      // Wide upright streetfighter bars
      targetCtx.strokeStyle = '#cbd5e1'; targetCtx.lineWidth = 3;
      targetCtx.beginPath(); targetCtx.moveTo(-16.5, -15); targetCtx.lineTo(16.5, -15); targetCtx.stroke();
      // Twin-fang headlights
      targetCtx.fillStyle = '#fef08a';
      targetCtx.fillRect(-4.5, -26, 3, 2.5); targetCtx.fillRect(1.5, -26, 3, 2.5);

    } else if (bikeId === 'solar') {
      // 4. SOLAR APEX — Classic Cafe Racer (Round Headlight + Teardrop Tank + Long Chrome Pipes)
      targetCtx.fillStyle = '#e2e8f0';
      targetCtx.fillRect(-10.5, 4, 3, 22);
      targetCtx.fillRect(7.5, 4, 3, 22);
      if (showFlame) {
        drawFlame(-9, 26, 1.9, flameLen, flameColor);
        drawFlame(9, 26, 1.9, flameLen, flameColor);
      }
      targetCtx.fillStyle = '#090d16';
      targetCtx.beginPath(); targetCtx.roundRect(-3.8, -31, 7.6, 13, 3.5); targetCtx.fill();
      targetCtx.beginPath(); targetCtx.roundRect(-5.5, 15, 11, 14, 4); targetCtx.fill();
      // Classic Chrome Round Headlight
      targetCtx.fillStyle = '#cbd5e1';
      targetCtx.beginPath(); targetCtx.arc(0, -22, 4.8, 0, Math.PI * 2); targetCtx.fill();
      targetCtx.fillStyle = '#fef08a';
      targetCtx.beginPath(); targetCtx.arc(0, -24.5, 3.2, 0, Math.PI * 2); targetCtx.fill();
      // Teardrop Tank & Rounded Rear Hump
      targetCtx.shadowColor = activePrimary; targetCtx.shadowBlur = racer.isLocal ? 12 : 6;
      targetCtx.fillStyle = activePrimary;
      targetCtx.beginPath(); targetCtx.ellipse(0, -7, 8.5, 11, 0, 0, Math.PI * 2); targetCtx.fill();
      targetCtx.beginPath(); targetCtx.ellipse(0, 14, 6.5, 8, 0, 0, Math.PI * 2); targetCtx.fill();
      targetCtx.shadowBlur = 0;
      // Racing Center Stripe
      targetCtx.fillStyle = activeAccent;
      targetCtx.fillRect(-2, -17, 4, 34);
      // Low clip-on cafe bars
      targetCtx.strokeStyle = '#e2e8f0'; targetCtx.lineWidth = 2.4;
      targetCtx.beginPath(); targetCtx.moveTo(-13, -15); targetCtx.lineTo(13, -15); targetCtx.stroke();

    } else if (bikeId === 'phantom') {
      // 5. PHANTOM GT — Stealth Interceptor (Fat Rear Tire + Angular Armor + Side Air-Blades)
      targetCtx.fillStyle = '#111827';
      targetCtx.fillRect(-10.5, 15, 4.2, 10);
      targetCtx.fillRect(6.3, 15, 4.2, 10);
      if (showFlame) {
        drawFlame(-8.4, 25, 2.4, flameLen, flameColor);
        drawFlame(8.4, 25, 2.4, flameLen, flameColor);
      }
      // Fat Rear Stealth Tire
      targetCtx.fillStyle = '#090d16';
      targetCtx.beginPath(); targetCtx.roundRect(-4.2, -32, 8.4, 13, 3.5); targetCtx.fill();
      targetCtx.beginPath(); targetCtx.roundRect(-7.8, 15, 15.6, 15, 4.5); targetCtx.fill();
      // Side Stealth Air-Blades
      targetCtx.fillStyle = activeAccent;
      targetCtx.beginPath();
      targetCtx.moveTo(-10, -14); targetCtx.lineTo(-18.5, -2); targetCtx.lineTo(-11, 8); targetCtx.closePath();
      targetCtx.moveTo(10, -14); targetCtx.lineTo(18.5, -2); targetCtx.lineTo(11, 8); targetCtx.closePath();
      targetCtx.fill();
      // Faceted Angular Stealth Hull
      targetCtx.shadowColor = activePrimary; targetCtx.shadowBlur = racer.isLocal ? 15 : 8;
      targetCtx.fillStyle = activePrimary;
      targetCtx.beginPath();
      targetCtx.moveTo(0, -30);
      targetCtx.lineTo(12, -12);
      targetCtx.lineTo(10, 21);
      targetCtx.lineTo(-10, 21);
      targetCtx.lineTo(-12, -12);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.shadowBlur = 0;
      // Dark carbon tank & V-visor eyes
      targetCtx.fillStyle = '#0f172a';
      targetCtx.beginPath(); targetCtx.roundRect(-6, -13, 12, 14, 3); targetCtx.fill();
      targetCtx.strokeStyle = activeGlow; targetCtx.lineWidth = 2.4;
      targetCtx.beginPath(); targetCtx.moveTo(-6, -21); targetCtx.lineTo(0, -25); targetCtx.lineTo(6, -21); targetCtx.stroke();

    } else if (bikeId === 'inferno') {
      // 6. INFERNO X — Heavy V-Twin Muscle / Drag Beast (Raked Fork + Wide Bars + Heavy Pipes)
      // Heavy Dual Side-Slasher Pipes
      targetCtx.fillStyle = '#e2e8f0';
      targetCtx.fillRect(-13.5, -2, 4, 27);
      targetCtx.fillRect(9.5, -2, 4, 27);
      if (showFlame) {
        drawFlame(-11.5, 25, 2.8, flameLen, flameColor);
        drawFlame(11.5, 25, 2.8, flameLen, flameColor);
      }
      // Extended front wheel + massive drag rear tire
      targetCtx.fillStyle = '#090d16';
      targetCtx.beginPath(); targetCtx.roundRect(-4.2, -35, 8.4, 14, 3.5); targetCtx.fill();
      targetCtx.beginPath(); targetCtx.roundRect(-8.5, 15, 17, 15, 4.5); targetCtx.fill();
      // Long raked chrome forks
      targetCtx.strokeStyle = '#e2e8f0'; targetCtx.lineWidth = 2.8;
      targetCtx.beginPath();
      targetCtx.moveTo(-5, -26); targetCtx.lineTo(-5, -12);
      targetCtx.moveTo(5, -26); targetCtx.lineTo(5, -12);
      targetCtx.stroke();
      // Exposed V-Twin chrome cylinders peeking out
      targetCtx.fillStyle = '#cbd5e1';
      targetCtx.fillRect(-12, -8, 24, 10);
      // Wide Muscle Body & Tank
      targetCtx.shadowColor = activePrimary; targetCtx.shadowBlur = racer.isLocal ? 15 : 8;
      targetCtx.fillStyle = activePrimary;
      targetCtx.beginPath(); targetCtx.roundRect(-10.5, -18, 21, 38, 6); targetCtx.fill();
      targetCtx.shadowBlur = 0;
      // Spiked chin & accent hood
      targetCtx.fillStyle = activeAccent;
      targetCtx.beginPath(); targetCtx.moveTo(0, -26); targetCtx.lineTo(7, -17); targetCtx.lineTo(-7, -17); targetCtx.closePath(); targetCtx.fill();
      // Tall Wide Muscle Drag Bars
      targetCtx.strokeStyle = '#f8fafc'; targetCtx.lineWidth = 3.2;
      targetCtx.beginPath(); targetCtx.moveTo(-18, -14); targetCtx.lineTo(18, -14); targetCtx.stroke();
      targetCtx.fillStyle = '#fef08a';
      targetCtx.fillRect(-5.5, -21, 11, 3);

    } else if (bikeId === 'valkyrie') {
      // 7. VALKYRIE Z — Sci-Fi Jet-Turbine Hyperbike (Hubless Glow Wheels + Swept Jet Wings + Central Turbine)
      // Central Jet Turbine Ring + Big Afterburner Flame
      targetCtx.fillStyle = '#cbd5e1';
      targetCtx.beginPath(); targetCtx.roundRect(-6.5, 18, 13, 8, 3); targetCtx.fill();
      targetCtx.fillStyle = activeGlow;
      targetCtx.fillRect(-4.5, 22, 9, 4);
      if (showFlame) {
        drawFlame(0, 26, 4.5, flameLen * 1.25, flameColor);
      }
      // Hubless Glowing Neon Wheels
      targetCtx.fillStyle = '#090d16';
      targetCtx.strokeStyle = activeGlow; targetCtx.lineWidth = 1.6;
      targetCtx.beginPath(); targetCtx.roundRect(-4, -33, 8, 13, 3.5); targetCtx.fill(); targetCtx.stroke();
      targetCtx.beginPath(); targetCtx.roundRect(-6.5, 14, 13, 14, 4); targetCtx.fill(); targetCtx.stroke();
      // Swept Fighter-Jet Wings + Vertical Tail Fins
      targetCtx.fillStyle = activeAccent;
      targetCtx.beginPath();
      targetCtx.moveTo(-8, -12); targetCtx.lineTo(-21, 2); targetCtx.lineTo(-19, 8); targetCtx.lineTo(-8, 4); targetCtx.closePath();
      targetCtx.moveTo(8, -12); targetCtx.lineTo(21, 2); targetCtx.lineTo(19, 8); targetCtx.lineTo(8, 4); targetCtx.closePath();
      targetCtx.fill();
      // Tail stabilizer fins
      targetCtx.fillRect(-10, 12, 2.5, 11);
      targetCtx.fillRect(7.5, 12, 2.5, 11);
      // Fighter-Jet Fuselage
      targetCtx.shadowColor = activePrimary; targetCtx.shadowBlur = racer.isLocal ? 16 : 9;
      targetCtx.fillStyle = activePrimary;
      targetCtx.beginPath();
      targetCtx.moveTo(0, -32);
      targetCtx.lineTo(10, -10);
      targetCtx.lineTo(8.5, 20);
      targetCtx.lineTo(-8.5, 20);
      targetCtx.lineTo(-10, -10);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.shadowBlur = 0;
      // Cockpit Bubble Canopy & Laser Visor
      targetCtx.fillStyle = 'rgba(56, 189, 248, 0.78)';
      targetCtx.beginPath(); targetCtx.ellipse(0, -11, 5.2, 9.5, 0, 0, Math.PI * 2); targetCtx.fill();
      targetCtx.fillStyle = activeGlow;
      targetCtx.fillRect(-6, -24, 12, 2.5);

    } else if (bikeId === 'apex') {
      // 8. APEX DEMON — Ultimate Hyper Boss Bike (Demon Horns + Pulsing Core + Boss Spoiler + Quad Exhausts!)
      // Quad Exhaust Cannons
      targetCtx.fillStyle = '#334155';
      targetCtx.fillRect(-13, 16, 3.2, 10);
      targetCtx.fillRect(-9, 17, 3.2, 9);
      targetCtx.fillRect(5.8, 17, 3.2, 9);
      targetCtx.fillRect(9.8, 16, 3.2, 10);
      if (showFlame) {
        drawFlame(-11.4, 26, 2.0, flameLen * 1.1, flameColor);
        drawFlame(-7.4, 26, 2.0, flameLen * 1.1, flameColor);
        drawFlame(7.4, 26, 2.0, flameLen * 1.1, flameColor);
        drawFlame(11.4, 26, 2.0, flameLen * 1.1, flameColor);
      }
      // Oversized Armored Glowing Wheels
      targetCtx.fillStyle = '#090d16';
      targetCtx.strokeStyle = activeAccent; targetCtx.lineWidth = 1.6;
      targetCtx.beginPath(); targetCtx.roundRect(-4.6, -34, 9.2, 14, 3.5); targetCtx.fill(); targetCtx.stroke();
      targetCtx.beginPath(); targetCtx.roundRect(-8.5, 15, 17, 15, 4.5); targetCtx.fill(); targetCtx.stroke();
      // Forward-Swept Demon-Horn Blades!
      targetCtx.fillStyle = activeAccent;
      targetCtx.beginPath();
      targetCtx.moveTo(-7, -18); targetCtx.lineTo(-16, -34); targetCtx.lineTo(-11, -12); targetCtx.closePath();
      targetCtx.moveTo(7, -18); targetCtx.lineTo(16, -34); targetCtx.lineTo(11, -12); targetCtx.closePath();
      targetCtx.fill();
      // Monstrous Wide Armored Hull
      targetCtx.shadowColor = activePrimary; targetCtx.shadowBlur = racer.isLocal ? 18 : 10;
      targetCtx.fillStyle = activePrimary;
      targetCtx.beginPath();
      targetCtx.moveTo(0, -30);
      targetCtx.lineTo(13, -12);
      targetCtx.lineTo(11.5, 22);
      targetCtx.lineTo(-11.5, 22);
      targetCtx.lineTo(-13, -12);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.shadowBlur = 0;
      // Glowing Side Energy Ribs
      targetCtx.fillStyle = activeAccent;
      for (let r = -8; r <= 6; r += 7) {
        targetCtx.fillRect(-13.5, r, 3, 3.2);
        targetCtx.fillRect(10.5, r, 3, 3.2);
      }
      // Pulsing Demon Reactor Core
      const corePulse = 3.2 + Math.sin(now * 0.012) * 1.0;
      targetCtx.fillStyle = '#fbbf24';
      targetCtx.shadowColor = '#fbbf24'; targetCtx.shadowBlur = 10;
      targetCtx.beginPath(); targetCtx.arc(0, -9, corePulse, 0, Math.PI * 2); targetCtx.fill();
      targetCtx.shadowBlur = 0;
      // Triple Glowing Demon Eyes
      targetCtx.fillStyle = '#f43f5e';
      targetCtx.fillRect(-7, -23, 4, 2.5);
      targetCtx.fillRect(3, -23, 4, 2.5);
      targetCtx.fillStyle = '#fbbf24';
      targetCtx.fillRect(-1.8, -26, 3.6, 2.8);
      // Boss Dual-Tier Rear Racing Spoiler
      targetCtx.fillStyle = activeAccent;
      targetCtx.fillRect(-18, 17, 36, 4.5);
      targetCtx.fillStyle = '#f43f5e';
      targetCtx.fillRect(-19, 15, 2.5, 8.5);
      targetCtx.fillRect(16.5, 15, 2.5, 8.5);

    } else if (bikeId === 'frostbite') {
      // 9. FROSTBITE V8 — Crystalline Armored Cryo Superbike (3D-Matched Metallic Glacier Look)
      targetCtx.fillStyle = '#e0f2fe';
      targetCtx.fillRect(-11.5, 13, 3.8, 12);
      targetCtx.fillRect(7.7, 13, 3.8, 12);
      if (showFlame) {
        drawFlame(-9.6, 25, 2.5, flameLen * 1.15, flameColor);
        drawFlame(9.6, 25, 2.5, flameLen * 1.15, flameColor);
      }
      // Frost-rimmed wide tires
      targetCtx.fillStyle = '#090d16';
      targetCtx.strokeStyle = '#38bdf8'; targetCtx.lineWidth = 1.8;
      targetCtx.beginPath(); targetCtx.roundRect(-4.2, -33, 8.4, 14, 3.5); targetCtx.fill(); targetCtx.stroke();
      targetCtx.beginPath(); targetCtx.roundRect(-7.2, 15, 14.4, 15, 4); targetCtx.fill(); targetCtx.stroke();
      // Exposed Chrome V8 Side Cylinders (matches 3D Showroom)
      targetCtx.fillStyle = '#cbd5e1';
      targetCtx.fillRect(-13.5, -6, 3.5, 9);
      targetCtx.fillRect(10, -6, 3.5, 9);
      // Jagged Crystalline Ice-Fins on both sides
      targetCtx.fillStyle = activeAccent;
      targetCtx.beginPath();
      targetCtx.moveTo(-9, -18); targetCtx.lineTo(-19.5, -7); targetCtx.lineTo(-14, 2); targetCtx.lineTo(-18, 11); targetCtx.lineTo(-9, 14); targetCtx.closePath();
      targetCtx.moveTo(9, -18); targetCtx.lineTo(19.5, -7); targetCtx.lineTo(14, 2); targetCtx.lineTo(18, 11); targetCtx.lineTo(9, 14); targetCtx.closePath();
      targetCtx.fill();
      // Sharp Faceted Metallic Glacier Hull
      const fbGrad = targetCtx.createLinearGradient(-12, -28, 12, 24);
      fbGrad.addColorStop(0, activePrimary);
      fbGrad.addColorStop(0.5, '#38bdf8');
      fbGrad.addColorStop(1, '#0284c7');
      targetCtx.shadowColor = activePrimary; targetCtx.shadowBlur = racer.isLocal ? 17 : 9;
      targetCtx.fillStyle = colors.prism ? activePrimary : fbGrad;
      targetCtx.beginPath();
      targetCtx.moveTo(0, -32);
      targetCtx.lineTo(12, -14);
      targetCtx.lineTo(10, 21);
      targetCtx.lineTo(0, 25);
      targetCtx.lineTo(-10, 21);
      targetCtx.lineTo(-12, -14);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.shadowBlur = 0;
      // Frosted White Tank Plate + Glowing Cyan Cryo V8 Core Diamond (matches 3D Showroom!)
      targetCtx.fillStyle = 'rgba(224, 242, 254, 0.90)';
      targetCtx.beginPath(); targetCtx.roundRect(-6.5, -16, 13, 15, 3); targetCtx.fill();
      const icePulse = 0.85 + Math.sin(now * 0.012) * 0.15;
      targetCtx.fillStyle = '#38bdf8';
      targetCtx.shadowColor = '#38bdf8'; targetCtx.shadowBlur = 10 * icePulse;
      targetCtx.beginPath();
      targetCtx.moveTo(0, -14.5); targetCtx.lineTo(4.8, -8.5); targetCtx.lineTo(0, -2.5); targetCtx.lineTo(-4.8, -8.5); targetCtx.closePath();
      targetCtx.fill();
      targetCtx.shadowBlur = 0;
      // Tinted Glass Windshield + Sharp Ice-Blue Twin Headlights
      targetCtx.fillStyle = 'rgba(56, 189, 248, 0.65)';
      targetCtx.beginPath(); targetCtx.roundRect(-5.5, -24, 11, 6, 2.5); targetCtx.fill();
      targetCtx.fillStyle = '#38bdf8';
      targetCtx.beginPath();
      targetCtx.moveTo(-6, -25); targetCtx.lineTo(-2, -29); targetCtx.lineTo(-2, -24); targetCtx.closePath();
      targetCtx.moveTo(6, -25); targetCtx.lineTo(2, -29); targetCtx.lineTo(2, -24); targetCtx.closePath();
      targetCtx.fill();

    } else if (bikeId === 'novawing') {
      // 10. NOVA WING — Futuristic Pearl-Silver, Solar-Gold & Neon-Violet Space-Jet (3D-Matched!)
      // Central Golden-Violet Jet Afterburner Thruster
      targetCtx.fillStyle = '#fbbf24';
      targetCtx.beginPath(); targetCtx.roundRect(-7.2, 17, 14.4, 9, 3.5); targetCtx.fill();
      targetCtx.fillStyle = flyAlt > 0.05 ? '#fef08a' : '#a855f7';
      targetCtx.fillRect(-5, 22, 10, 4.5);
      if (showFlame || flyAlt > 0.05) {
        const jetLen = flyAlt > 0.05 ? (34 + Math.random() * 14) : flameLen * 1.2;
        drawFlame(0, 26, flyAlt > 0.05 ? 5.8 : 4.2, jetLen, flameColor);
        if (flyAlt > 0.05) {
          drawFlame(-16, 16, 2.2, 16 + Math.random() * 6, '#c084fc');
          drawFlame(16, 16, 2.2, 16 + Math.random() * 6, '#c084fc');
        }
      }
      // Sleek Neon-Violet Rimless Wheels
      targetCtx.fillStyle = '#090d16';
      targetCtx.strokeStyle = '#a855f7'; targetCtx.lineWidth = 1.9;
      targetCtx.beginPath(); targetCtx.roundRect(-4.2, -33, 8.4, 14, 3.5); targetCtx.fill(); targetCtx.stroke();
      targetCtx.beginPath(); targetCtx.roundRect(-6.8, 14, 13.6, 14, 4); targetCtx.fill(); targetCtx.stroke();

      // Dynamic Foldable Aero-Wings (sweep wide open during Sky Boost!)
      const wingSpan = 17 + flyAlt * 14;
      const wingBack = 6 + flyAlt * 6;
      targetCtx.fillStyle = activeAccent;
      targetCtx.shadowColor = flyAlt > 0.05 ? '#fbbf24' : '#a855f7';
      targetCtx.shadowBlur = flyAlt > 0.05 ? 16 : 8;
      targetCtx.beginPath();
      targetCtx.moveTo(-8, -14); targetCtx.lineTo(-wingSpan, -1 + wingBack * 0.4); targetCtx.lineTo(-wingSpan + 3, wingBack + 6); targetCtx.lineTo(-8, 8); targetCtx.closePath();
      targetCtx.moveTo(8, -14); targetCtx.lineTo(wingSpan, -1 + wingBack * 0.4); targetCtx.lineTo(wingSpan - 3, wingBack + 6); targetCtx.lineTo(8, 8); targetCtx.closePath();
      targetCtx.fill();
      // Wingtip Mini-Thruster Pods (matches 3D Showroom!)
      targetCtx.shadowBlur = 0;
      targetCtx.fillStyle = '#1e293b';
      targetCtx.fillRect(-wingSpan - 1, wingBack - 2, 3.2, 9);
      targetCtx.fillRect(wingSpan - 2.2, wingBack - 2, 3.2, 9);
      // Bright Violet Neon Wing Leading Edges
      targetCtx.strokeStyle = '#a855f7'; targetCtx.lineWidth = 2.4;
      targetCtx.beginPath();
      targetCtx.moveTo(-8, -14); targetCtx.lineTo(-wingSpan, -1 + wingBack * 0.4);
      targetCtx.moveTo(8, -14); targetCtx.lineTo(wingSpan, -1 + wingBack * 0.4);
      targetCtx.stroke();

      // Swept Golden Twin Tail Stabilizer Fins (matches 3D Showroom!)
      targetCtx.fillStyle = '#fbbf24';
      targetCtx.fillRect(-11, 12, 2.8, 11);
      targetCtx.fillRect(8.2, 12, 2.8, 11);

      // Metallic Pearl-Silver Space-Jet Fuselage (matches 3D Showroom studio lighting!)
      const nwGrad = targetCtx.createLinearGradient(-11, -30, 11, 20);
      nwGrad.addColorStop(0, '#f8fafc');
      nwGrad.addColorStop(0.5, '#cbd5e1');
      nwGrad.addColorStop(1, '#94a3b8');
      targetCtx.shadowColor = activeGlow; targetCtx.shadowBlur = racer.isLocal ? 18 : 10;
      targetCtx.fillStyle = (colors.prism || (racer.skin && racer.skin !== 'stock')) ? activePrimary : nwGrad;
      targetCtx.beginPath();
      targetCtx.moveTo(0, -34);
      targetCtx.lineTo(10.5, -12);
      targetCtx.lineTo(9, 21);
      targetCtx.lineTo(-9, 21);
      targetCtx.lineTo(-10.5, -12);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.shadowBlur = 0;

      // Solar Gold Spine Stripe & Violet Space-Jet Cockpit Canopy
      targetCtx.fillStyle = activeAccent;
      targetCtx.fillRect(-2.2, -28, 4.4, 44);
      targetCtx.fillStyle = 'rgba(168, 85, 247, 0.85)';
      targetCtx.beginPath(); targetCtx.ellipse(0, -11, 5.6, 9.8, 0, 0, Math.PI * 2); targetCtx.fill();
      targetCtx.fillStyle = '#fef08a';
      targetCtx.fillRect(-6, -26, 12, 2.6);

    } else {
      // 1. CRIMSON FURY — Clean Classic Track Superbike
      targetCtx.fillStyle = '#94a3b8';
      targetCtx.fillRect(-9.5, 16, 3.2, 9);
      targetCtx.fillRect(6.3, 16, 3.2, 9);
      if (showFlame) {
        drawFlame(-7.9, 25, 1.8, flameLen, flameColor);
        drawFlame(7.9, 25, 1.8, flameLen, flameColor);
      }
      targetCtx.fillStyle = '#090d16';
      targetCtx.beginPath(); targetCtx.roundRect(-3.8, -31, 7.6, 13, 3.5); targetCtx.fill();
      targetCtx.beginPath(); targetCtx.roundRect(-5.8, 15, 11.6, 14, 4); targetCtx.fill();
      targetCtx.strokeStyle = '#cbd5e1'; targetCtx.lineWidth = 2.6;
      targetCtx.beginPath(); targetCtx.moveTo(-14, -14); targetCtx.lineTo(14, -14); targetCtx.stroke();
      targetCtx.shadowColor = activePrimary; targetCtx.shadowBlur = racer.isLocal ? 14 : 7;
      targetCtx.fillStyle = activePrimary;
      targetCtx.beginPath();
      targetCtx.moveTo(0, -27);
      targetCtx.lineTo(10.5, -12);
      targetCtx.lineTo(8.5, 20);
      targetCtx.lineTo(-8.5, 20);
      targetCtx.lineTo(-10.5, -12);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.shadowBlur = 0;
      targetCtx.fillStyle = '#fef08a';
      targetCtx.beginPath(); targetCtx.ellipse(-4, -22, 2.2, 1.5, -0.2, 0, Math.PI * 2); targetCtx.fill();
      targetCtx.beginPath(); targetCtx.ellipse(4, -22, 2.2, 1.5, 0.2, 0, Math.PI * 2); targetCtx.fill();
      targetCtx.fillStyle = activeAccent;
      targetCtx.beginPath(); targetCtx.ellipse(0, -7, 4.2, 6.5, 0, 0, Math.PI * 2); targetCtx.fill();
    }

    // =======================================================================
    // VISUAL UPGRADE EVOLUTION ON IN-GAME BIKE (Matches 3D Showroom!)
    // =======================================================================
    if (upg.speed >= 2 && bikeId !== 'apex') {
      targetCtx.fillStyle = '#111827';
      targetCtx.beginPath();
      targetCtx.moveTo(-10, -15); targetCtx.lineTo(-16, -9); targetCtx.lineTo(-10, -6); targetCtx.closePath();
      targetCtx.moveTo(10, -15); targetCtx.lineTo(16, -9); targetCtx.lineTo(10, -6); targetCtx.closePath();
      targetCtx.fill();
    }
    if (upg.speed >= 4 && bikeId !== 'apex') {
      targetCtx.fillStyle = '#111827';
      targetCtx.fillRect(-15, 17, 30, 3.8);
      targetCtx.fillStyle = activeAccent;
      targetCtx.fillRect(-16, 15.5, 2.2, 6.8);
      targetCtx.fillRect(13.8, 15.5, 2.2, 6.8);
    }
    if (upg.nitro >= 2) {
      targetCtx.fillStyle = '#22d3ee';
      const nw = upg.nitro >= 4 ? 3.2 : 2.3;
      const nh = upg.nitro >= 4 ? 11 : 8;
      targetCtx.beginPath(); targetCtx.roundRect(-12.5, 4, nw, nh, 1.5); targetCtx.fill();
      targetCtx.beginPath(); targetCtx.roundRect(12.5 - nw, 4, nw, nh, 1.5); targetCtx.fill();
    }
    if (upg.kick >= 2) {
      targetCtx.fillStyle = '#cbd5e1';
      targetCtx.fillRect(-13.5, -5, 2.5, 12);
      targetCtx.fillRect(11, -5, 2.5, 12);
      if (upg.kick >= 4) {
        targetCtx.fillStyle = '#f43f5e';
        for (let sy = -3; sy <= 5; sy += 4) {
          targetCtx.beginPath(); targetCtx.moveTo(-13.5, sy - 1.5); targetCtx.lineTo(-17.5, sy); targetCtx.lineTo(-13.5, sy + 1.5); targetCtx.fill();
          targetCtx.beginPath(); targetCtx.moveTo(13.5, sy - 1.5); targetCtx.lineTo(17.5, sy); targetCtx.lineTo(13.5, sy + 1.5); targetCtx.fill();
        }
      }
    }

    // Animated Kicking Leg
    if (racer.attackTimer > 0) {
      const ext = Math.sin((racer.attackTimer / 0.28) * Math.PI) * 24;
      targetCtx.strokeStyle = '#1e293b';
      targetCtx.lineWidth = 5.5;
      targetCtx.lineCap = 'round';
      targetCtx.beginPath();
      targetCtx.moveTo(racer.attackDir * 4, 4);
      targetCtx.lineTo(racer.attackDir * (8 + ext), 1);
      targetCtx.stroke();
      targetCtx.fillStyle = '#ff3b5c';
      targetCtx.beginPath();
      targetCtx.arc(racer.attackDir * (8 + ext), 1, 4, 0, Math.PI * 2);
      targetCtx.fill();
    }

    // Rider Racing Jacket & Glossy Visor Helmet
    targetCtx.fillStyle = '#1e293b';
    targetCtx.beginPath();
    targetCtx.ellipse(0, 5, 8.2, 6, 0, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.fillStyle = '#f8fafc';
    targetCtx.beginPath();
    targetCtx.arc(0, 1.5, 6.2, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.fillStyle = '#0f172a';
    targetCtx.beginPath();
    targetCtx.arc(0, -0.5, 4.5, Math.PI * 1.12, Math.PI * 1.88);
    targetCtx.fill();

    // Frozen Cryo Ice Shell Overlay
    if (racer.freezeTimer > 0) {
      targetCtx.save();
      targetCtx.fillStyle = 'rgba(125, 211, 252, 0.36)';
      targetCtx.strokeStyle = '#e0f2fe';
      targetCtx.lineWidth = 2.2;
      targetCtx.beginPath();
      targetCtx.moveTo(0, -34);
      targetCtx.lineTo(17, -14);
      targetCtx.lineTo(15, 22);
      targetCtx.lineTo(0, 31);
      targetCtx.lineTo(-15, 22);
      targetCtx.lineTo(-17, -14);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.stroke();
      targetCtx.restore();
    }

    // Name Tag
    if (showName) {
      targetCtx.font = '700 10px Inter, sans-serif';
      targetCtx.textAlign = 'center';
      targetCtx.fillStyle = racer.busted ? '#f87171' : (racer.isLocal ? '#fbbf24' : '#e2e8f0');
      targetCtx.fillText(racer.eliminated ? `${racer.name} (OUT)` : (racer.busted ? `${racer.name} (BUSTED)` : racer.name), 0, racer.shieldTimer > 0 ? -50 : -39);
    }

    // Floating Quick Emoji Bubble
    if (showName && racer.emoji && racer.emojiTimer > 0) {
      const popY = -58 - Math.sin((racer.emojiTimer / 2.2) * Math.PI) * 8;
      targetCtx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      targetCtx.strokeStyle = '#38bdf8';
      targetCtx.lineWidth = 1.8;
      targetCtx.beginPath();
      targetCtx.roundRect(-18, popY - 16, 36, 28, 12);
      targetCtx.fill();
      targetCtx.stroke();
      targetCtx.font = '18px sans-serif';
      targetCtx.textAlign = 'center';
      targetCtx.textBaseline = 'middle';
      targetCtx.fillText(racer.emoji, 0, popY - 1);
    }

    targetCtx.restore();
  };

  BBR.drawPoliceCruiser = function (targetCtx, x, y, cop, now) {
    targetCtx.save();
    targetCtx.translate(x, y);
    if (cop.spinTimer > 0) {
      targetCtx.rotate(now * 0.02);
    }

    // Shadow
    targetCtx.fillStyle = 'rgba(0,0,0,0.5)';
    targetCtx.beginPath(); targetCtx.roundRect(-19, -28, 42, 62, 10); targetCtx.fill();

    // Black Chassis
    targetCtx.fillStyle = '#0f172a';
    targetCtx.beginPath(); targetCtx.roundRect(-19, -31, 38, 62, 10); targetCtx.fill();

    // White Doors & Roof
    targetCtx.fillStyle = '#f8fafc';
    targetCtx.beginPath(); targetCtx.roundRect(-16, -15, 32, 30, 6); targetCtx.fill();

    // Windshield & Rear Window
    targetCtx.fillStyle = '#1e293b';
    targetCtx.beginPath(); targetCtx.roundRect(-14, -17, 28, 10, 3); targetCtx.fill();
    targetCtx.beginPath(); targetCtx.roundRect(-13, 10, 26, 7, 3); targetCtx.fill();

    // Flashing Red & Blue Roof Lightbar
    const flash = Math.floor(now / 120) % 2 === 0;
    targetCtx.fillStyle = flash ? '#ef4444' : '#7f1d1d';
    if (flash) { targetCtx.shadowColor = '#ef4444'; targetCtx.shadowBlur = 18; }
    targetCtx.fillRect(-13, -3, 13, 6);

    targetCtx.shadowBlur = 0;
    targetCtx.fillStyle = !flash ? '#3b82f6' : '#1e3a8a';
    if (!flash) { targetCtx.shadowColor = '#3b82f6'; targetCtx.shadowBlur = 18; }
    targetCtx.fillRect(0, -3, 13, 6);

    // Headlights & Bullbar
    targetCtx.shadowBlur = 0;
    targetCtx.fillStyle = '#94a3b8';
    targetCtx.fillRect(-15, -33, 30, 3);
    targetCtx.fillStyle = '#fef08a';
    targetCtx.fillRect(-14, -30, 7, 3);
    targetCtx.fillRect(7, -30, 7, 3);

    // Frozen Ice Shell on Police Cruiser
    if (cop.freezeTimer > 0) {
      targetCtx.save();
      targetCtx.fillStyle = 'rgba(125, 211, 252, 0.38)';
      targetCtx.strokeStyle = '#e0f2fe';
      targetCtx.lineWidth = 2.4;
      targetCtx.beginPath();
      targetCtx.roundRect(-23, -34, 46, 68, 12);
      targetCtx.fill();
      targetCtx.stroke();
      targetCtx.restore();
    }

    // Police Label
    targetCtx.font = '900 9px Orbitron, sans-serif';
    targetCtx.textAlign = 'center';
    targetCtx.fillStyle = flash ? '#fca5a5' : '#93c5fd';
    targetCtx.fillText('POLICE', 0, -40);

    targetCtx.restore();
  };

  BBR.createBikePreviewCanvas = function (bikeId, skinId, sizePx = 48) {
    const c = document.createElement('canvas');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = sizePx * dpr;
    c.height = sizePx * dpr;
    c.style.width = sizePx + 'px';
    c.style.height = sizePx + 'px';
    const cctx = c.getContext('2d');
    cctx.scale(dpr, dpr);
    BBR.drawSuperbike(cctx, sizePx / 2, sizePx / 2 + 1, {
      bike: bikeId, skin: skinId, speed: 0, crashed: false, busted: false,
      invincibleTimer: 0, shieldTimer: 0, empRingTimer: 0, attackTimer: 0, isLocal: false
    }, performance.now(), sizePx / 72, false);
    return c;
  };

  BBR.renderRaceFrame = function (ctx, cw, ch, st, now) {
    const zone = BBR.ZONES[st.currentZoneIdx] || BBR.ZONES[0];
    ctx.fillStyle = zone.bg;
    ctx.fillRect(0, 0, cw, ch);

    const roadW = Math.min(cw * 0.84, 420);
    const roadLeft = (cw - roadW) / 2;
    const playerScreenY = ch * 0.72;

    // Camera follows local player, or selected spectator target when busted
    let camTarget = st.localRacer;
    if (st.localRacer && st.localRacer.busted) {
      const chosen = st.spectateTargetId ? st.racers.find(r => r.id === st.spectateTargetId) : null;
      if (chosen && !chosen.busted) {
        camTarget = chosen;
      } else {
        const activeRacers = st.racers.filter(r => !r.busted);
        const pool = activeRacers.length > 0 ? activeRacers : st.racers;
        camTarget = [...pool].sort((a, b) => b.dist - a.dist)[0] || st.localRacer;
      }
    }
    const camZ = camTarget ? camTarget.dist : 0;
    const pxPerMeter = 8.2;

    function worldToScreen(laneX, z) {
      return { x: cw / 2 + laneX * (roadW * 0.44), y: playerScreenY - (z - camZ) * pxPerMeter };
    }

    ctx.save();
    if (st.screenShake > 0) {
      ctx.translate((Math.random() - 0.5) * st.screenShake, (Math.random() - 0.5) * st.screenShake);
    }

    // =======================================================================
    // 4-ZONE RICH ROADSIDE SCENERY (Full-Width, Bright, High-Contrast 60fps:
    // Neon City, Desert Canyon, Coastal Highway, Volcanic Apex)
    // =======================================================================
    const sideW = roadLeft - 10;
    if (sideW > 6) {
      const zIdx = st.currentZoneIdx || 0;
      const rightStart = roadLeft + roadW + 10;
      const rightW = Math.max(0, cw - rightStart);

      // 1. RICH FULL-WIDTH ZONE GROUND BASE
      if (zIdx === 0) {
        // NEON CITY: Urban asphalt alley base + crisp concrete sidewalks
        ctx.fillStyle = '#182235';
        ctx.fillRect(0, 0, sideW, ch);
        ctx.fillRect(rightStart, 0, rightW, ch);
        // Sidewalk curb strips
        const swW = Math.min(sideW * 0.28, 16);
        ctx.fillStyle = '#334155';
        ctx.fillRect(sideW - swW, 0, swW, ch);
        ctx.fillRect(rightStart, 0, Math.min(rightW, swW), ch);
        // Sidewalk tile lines
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 1;
        const tileStep = 28;
        const tOff = (camZ * pxPerMeter) % tileStep;
        for (let ty = -tileStep; ty < ch + tileStep; ty += tileStep) {
          const yLine = ty + tOff;
          ctx.beginPath();
          ctx.moveTo(sideW - swW, yLine); ctx.lineTo(sideW, yLine);
          ctx.moveTo(rightStart, yLine); ctx.lineTo(rightStart + Math.min(rightW, swW), yLine);
          ctx.stroke();
        }
      } else if (zIdx === 1) {
        // DESERT CANYON: Warm Golden-Orange Desert Sand + Layered Canyon Cliffs
        const sandGradL = ctx.createLinearGradient(0, 0, sideW, 0);
        sandGradL.addColorStop(0, '#b45309');
        sandGradL.addColorStop(0.45, '#d97706');
        sandGradL.addColorStop(1, '#e8a85a');
        ctx.fillStyle = sandGradL;
        ctx.fillRect(0, 0, sideW, ch);

        const sandGradR = ctx.createLinearGradient(rightStart, 0, cw, 0);
        sandGradR.addColorStop(0, '#e8a85a');
        sandGradR.addColorStop(0.55, '#d97706');
        sandGradR.addColorStop(1, '#b45309');
        ctx.fillStyle = sandGradR;
        ctx.fillRect(rightStart, 0, rightW, ch);

        // Subtle desert dirt tire-track / dune ripple lines scrolling smoothly
        ctx.strokeStyle = 'rgba(120, 53, 15, 0.26)';
        ctx.lineWidth = 2;
        const duneStep = 44;
        const dOff = (camZ * pxPerMeter) % duneStep;
        for (let dy = -duneStep; dy < ch + duneStep; dy += duneStep) {
          const yD = dy + dOff;
          ctx.beginPath();
          ctx.moveTo(0, yD); ctx.quadraticCurveTo(sideW * 0.5, yD + 10, sideW, yD - 4);
          ctx.moveTo(rightStart, yD - 4); ctx.quadraticCurveTo(rightStart + rightW * 0.5, yD + 10, cw, yD);
          ctx.stroke();
        }
      } else if (zIdx === 2) {
        // COASTAL HIGHWAY: Bright Turquoise Ocean + Golden Sandy Beach + Animated Surf
        const sandW = Math.min(sideW * 0.56, 54);
        const oceanGradL = ctx.createLinearGradient(0, 0, Math.max(1, sideW - sandW), 0);
        oceanGradL.addColorStop(0, '#0369a1');
        oceanGradL.addColorStop(0.7, '#0284c7');
        oceanGradL.addColorStop(1, '#38bdf8');
        ctx.fillStyle = oceanGradL;
        ctx.fillRect(0, 0, Math.max(0, sideW - sandW), ch);

        const oceanGradR = ctx.createLinearGradient(rightStart + sandW, 0, cw, 0);
        oceanGradR.addColorStop(0, '#38bdf8');
        oceanGradR.addColorStop(0.3, '#0284c7');
        oceanGradR.addColorStop(1, '#0369a1');
        ctx.fillStyle = oceanGradR;
        ctx.fillRect(rightStart + sandW, 0, Math.max(0, rightW - sandW), ch);

        // Golden Beach Sand
        ctx.fillStyle = '#f3d08c';
        ctx.fillRect(Math.max(0, sideW - sandW), 0, Math.min(sideW, sandW), ch);
        ctx.fillRect(rightStart, 0, Math.min(rightW, sandW), ch);

        // Wet shoreline strip + animated white surf foam
        const waveOff = Math.sin(now * 0.0035) * 4.5;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.lineWidth = 3.2;
        if (sideW > sandW + 3) {
          ctx.beginPath();
          for (let wy = 0; wy <= ch; wy += 24) {
            const wx = sideW - sandW + waveOff + Math.sin((wy + camZ * 4) * 0.035) * 3;
            if (wy === 0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
          }
          ctx.stroke();
        }
        if (rightW > sandW + 3) {
          ctx.beginPath();
          for (let wy = 0; wy <= ch; wy += 24) {
            const wx = rightStart + sandW - waveOff + Math.sin((wy + camZ * 4) * 0.035) * 3;
            if (wy === 0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
          }
          ctx.stroke();
        }
      } else {
        // VOLCANIC APEX: Dark Basalt Crust with Glowing Molten Lava Edge Rivers
        const lavaGradL = ctx.createLinearGradient(0, 0, sideW, 0);
        lavaGradL.addColorStop(0, '#dc2626');
        lavaGradL.addColorStop(0.28, '#7f1d1d');
        lavaGradL.addColorStop(0.65, '#2b1215');
        lavaGradL.addColorStop(1, '#1c0c10');
        ctx.fillStyle = lavaGradL;
        ctx.fillRect(0, 0, sideW, ch);

        const lavaGradR = ctx.createLinearGradient(rightStart, 0, cw, 0);
        lavaGradR.addColorStop(0, '#1c0c10');
        lavaGradR.addColorStop(0.35, '#2b1215');
        lavaGradR.addColorStop(0.72, '#7f1d1d');
        lavaGradR.addColorStop(1, '#dc2626');
        ctx.fillStyle = lavaGradR;
        ctx.fillRect(rightStart, 0, rightW, ch);
      }

      // 2. DENSE FULL-WIDTH SCROLLING ROADSIDE PROPS (Zero empty black gaps!)
      const propStep = zIdx === 0 ? 18 : 20; // tight spacing for rich full look
      const minZ = Math.floor((camZ - 70) / propStep) * propStep;
      const maxZ = camZ + (ch / pxPerMeter) + 70;
      const neonColors = ['#00f5ff', '#ff2e63', '#c084fc', '#fbbf24', '#34d399'];
      const roofColors = ['#26334d', '#2d3b59', '#24304a', '#314060'];
      const umbrellaColors = ['#ef4444', '#f59e0b', '#06b6d4', '#ec4899', '#22c55e'];

      for (let pz = minZ; pz <= maxZ; pz += propStep) {
        const sy = playerScreenY - (pz - camZ) * pxPerMeter;
        if (sy < -110 || sy > ch + 110) continue;

        const slot = Math.floor(pz / propStep);
        for (let side = 0; side < 2; side++) {
          const hash = Math.abs(Math.sin(slot * 12.9898 + side * 78.233) * 43758.5453);
          const frac = hash - Math.floor(hash);
          const hash2 = Math.abs(Math.sin(slot * 39.346 + side * 11.135) * 24634.6345);
          const frac2 = hash2 - Math.floor(hash2);

          const availW = side === 0 ? sideW : rightW;
          if (availW < 10) continue;

          if (zIdx === 0) {
            // === ZONE 1: NEON CITY (Full-Width Dense Buildings + Cross-Streets + Bright Neon Signs!) ===
            const swW = Math.min(availW * 0.24, 14);
            // Warm street lamp glow on sidewalk every 2 slots
            if (slot % 2 === 0) {
              const lx = side === 0 ? (sideW - 5) : (rightStart + 5);
              const lg = ctx.createRadialGradient(lx, sy, 1, lx, sy, 20);
              lg.addColorStop(0, 'rgba(254, 240, 138, 0.75)');
              lg.addColorStop(0.5, 'rgba(251, 191, 36, 0.25)');
              lg.addColorStop(1, 'rgba(254, 240, 138, 0)');
              ctx.fillStyle = lg;
              ctx.beginPath(); ctx.arc(lx, sy, 20, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = '#fef08a';
              ctx.beginPath(); ctx.arc(lx, sy, 2.4, 0, Math.PI * 2); ctx.fill();
            }

            if (slot % 5 === 0) {
              // Cross-Street Intersection with Zebra Crossing!
              const stH = 34;
              ctx.fillStyle = '#111827';
              ctx.fillRect(side === 0 ? 0 : rightStart, sy - stH / 2, availW, stH);
              // White zebra crossing bars near the main highway
              ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
              const zx = side === 0 ? (sideW - swW - 10) : (rightStart + swW + 2);
              for (let zb = -11; zb <= 11; zb += 7) {
                ctx.fillRect(zx, sy + zb - 1.5, 8, 3.5);
              }
            } else {
              // Full-Width City Building Rooftop filling the entire side margin!
              const bw = Math.max(18, availW - swW - 4);
              const bh = 95 + frac * 38;
              const bx = side === 0 ? 0 : (rightStart + swW + 4);
              const by = sy - bh / 2;

              // Building drop shadow
              ctx.fillStyle = 'rgba(2, 6, 18, 0.55)';
              ctx.fillRect(bx + (side === 0 ? 4 : -4), by + 5, bw, bh);

              // Main Rooftop Base (clearly visible slate-blue, NOT black!)
              ctx.fillStyle = roofColors[(slot + side) % roofColors.length];
              ctx.fillRect(bx, by, bw, bh);

              // Crisp Rooftop Parapet Wall Border
              ctx.strokeStyle = '#64748b';
              ctx.lineWidth = 2;
              ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);

              // Inner Recessed Roof Terrace
              if (bw > 24) {
                ctx.fillStyle = '#1e293b';
                ctx.fillRect(bx + 6, by + 8, bw - 12, bh - 16);
                // Rooftop Details: Solar Panels OR AC Units + Helipad/Skylight
                if (frac < 0.45) {
                  // Blue Solar Panel Grid
                  ctx.fillStyle = '#0369a1';
                  ctx.strokeStyle = '#38bdf8';
                  ctx.lineWidth = 1;
                  for (let sp = 0; sp < 3; sp++) {
                    const py = by + 14 + sp * 22;
                    if (py + 14 < by + bh - 10) {
                      ctx.fillRect(bx + 10, py, bw - 20, 14);
                      ctx.strokeRect(bx + 10, py, bw - 20, 14);
                    }
                  }
                } else {
                  // AC Vents & Glowing Cyan/Amber Skylight
                  ctx.fillStyle = '#475569';
                  ctx.fillRect(bx + 10, by + 16, Math.min(20, bw * 0.45), 16);
                  ctx.fillRect(bx + 10, by + bh - 34, Math.min(18, bw * 0.40), 14);
                  ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
                  ctx.fillRect(bx + bw * 0.35, by + bh * 0.42, bw * 0.4, 18);
                }
              }

              // BRIGHT GLOWING NEON SIGNBOARD on the Highway-Facing Edge!
              const nCol = neonColors[(slot + side * 2) % neonColors.length];
              const edgeSignX = side === 0 ? (bx + bw - 5) : bx;
              ctx.save();
              ctx.fillStyle = nCol;
              ctx.shadowColor = nCol;
              ctx.shadowBlur = 14;
              ctx.fillRect(edgeSignX, by + 10, 5, bh - 20);
              // Neon Glow Spill onto the Sidewalk
              ctx.globalAlpha = 0.24;
              ctx.fillRect(side === 0 ? (bx + bw) : (bx - 12), by + 10, 12, bh - 20);
              ctx.restore();

              // Lit Window Dots along building side
              ctx.fillStyle = '#fef08a';
              for (let wy = by + 16; wy < by + bh - 16; wy += 16) {
                ctx.fillRect(side === 0 ? (bx + bw - 10) : (bx + 7), wy, 3, 6);
              }
            }

          } else if (zIdx === 1) {
            // === ZONE 2: DESERT CANYON (Layered Red Canyon Cliffs + Saguaro Cacti + Boulders) ===
            // Outer Canyon Mesa Cliff Wall along the far edge
            const cliffW = Math.min(availW * 0.46, 22 + frac2 * 24);
            const cliffH = 110 + frac * 35;
            const cxCliff = side === 0 ? 0 : (cw - cliffW);
            ctx.fillStyle = '#9a3412';
            ctx.beginPath();
            ctx.roundRect(cxCliff, sy - cliffH / 2, cliffW, cliffH, 10);
            ctx.fill();
            ctx.fillStyle = '#c2410c';
            ctx.beginPath();
            ctx.roundRect(cxCliff + (side === 0 ? 0 : 5), sy - cliffH / 2 + 8, Math.max(6, cliffW - 5), cliffH - 16, 8);
            ctx.fill();

            // Mid-Shoulder Props: Clear Green Cacti with Shadows & Red Rocks
            const midX = side === 0 ? (sideW - 14 - frac2 * Math.max(8, availW * 0.42)) : (rightStart + 14 + frac2 * Math.max(8, availW * 0.42));
            if (frac < 0.52) {
              // Saguaro Cactus with dark sand shadow
              ctx.fillStyle = 'rgba(69, 26, 3, 0.35)';
              ctx.beginPath(); ctx.ellipse(midX + 5, sy + 5, 11, 7, 0.3, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = '#15803d';
              ctx.beginPath(); ctx.arc(midX, sy, 8, 0, Math.PI * 2); ctx.fill();
              ctx.beginPath(); ctx.arc(midX - 7, sy - 3, 4.8, 0, Math.PI * 2); ctx.fill();
              ctx.beginPath(); ctx.arc(midX + 7, sy + 2, 4.8, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = '#4ade80';
              ctx.beginPath(); ctx.arc(midX - 1.5, sy - 1.5, 3, 0, Math.PI * 2); ctx.fill();
            } else {
              // Red Canyon Boulder with highlight
              const rw = 12 + frac2 * 10;
              ctx.fillStyle = 'rgba(69, 26, 3, 0.35)';
              ctx.beginPath(); ctx.ellipse(midX + 4, sy + 4, rw, rw * 0.72, frac, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = '#7c2d12';
              ctx.beginPath(); ctx.ellipse(midX, sy, rw, rw * 0.72, frac, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = '#ea580c';
              ctx.beginPath(); ctx.ellipse(midX - 3, sy - 2, rw * 0.55, rw * 0.4, frac, 0, Math.PI * 2); ctx.fill();
            }

          } else if (zIdx === 2) {
            // === ZONE 3: COASTAL HIGHWAY (Lush Palm Trees + Colorful Beach Umbrellas + Ocean Boats) ===
            const sandW = Math.min(availW * 0.56, 54);
            const beachX = side === 0 ? (sideW - 14 - frac2 * Math.max(6, sandW - 22)) : (rightStart + 14 + frac2 * Math.max(6, sandW - 22));
            if (frac < 0.62) {
              // Lush Tropical Palm Tree with sand shadow
              ctx.save();
              ctx.translate(beachX, sy);
              ctx.fillStyle = 'rgba(120, 80, 20, 0.32)';
              ctx.beginPath(); ctx.arc(5, 5, 13, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = '#15803d';
              for (let f = 0; f < 6; f++) {
                ctx.rotate(Math.PI / 3);
                ctx.beginPath(); ctx.ellipse(10, 0, 11, 3.6, 0, 0, Math.PI * 2); ctx.fill();
              }
              ctx.fillStyle = '#4ade80';
              for (let f = 0; f < 6; f++) {
                ctx.rotate(Math.PI / 3);
                ctx.beginPath(); ctx.ellipse(7, 0, 6, 1.8, 0, 0, Math.PI * 2); ctx.fill();
              }
              ctx.fillStyle = '#713f12';
              ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, Math.PI * 2); ctx.fill();
              ctx.restore();
            } else {
              // Bright Striped Beach Umbrella
              const uCol = umbrellaColors[(slot + side) % umbrellaColors.length];
              ctx.fillStyle = 'rgba(0,0,0,0.28)';
              ctx.beginPath(); ctx.arc(beachX + 4, sy + 4, 11.5, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = uCol;
              ctx.beginPath(); ctx.arc(beachX, sy, 11.5, 0, Math.PI * 2); ctx.fill();
              ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(beachX - 10, sy); ctx.lineTo(beachX + 10, sy);
              ctx.moveTo(beachX, sy - 10); ctx.lineTo(beachX, sy + 10);
              ctx.stroke();
              ctx.fillStyle = '#ffffff';
              ctx.beginPath(); ctx.arc(beachX, sy, 3, 0, Math.PI * 2); ctx.fill();
            }

          } else {
            // === ZONE 4: VOLCANIC APEX (Glowing Molten Lava Pools + Jagged Obsidian Rocks) ===
            const vx = side === 0 ? (sideW - 14 - frac2 * Math.max(8, availW - 22)) : (rightStart + 14 + frac2 * Math.max(8, availW - 22));
            if (frac < 0.58) {
              // Bright Pulsing Molten Lava Pool
              const pulseL = 0.80 + Math.sin(now * 0.007 + slot) * 0.20;
              const lr = 14 + frac2 * 14;
              const lg = ctx.createRadialGradient(vx, sy, 2, vx, sy, lr * 1.45);
              lg.addColorStop(0, `rgba(254, 249, 195, ${pulseL.toFixed(2)})`);
              lg.addColorStop(0.45, `rgba(249, 115, 22, ${(0.92 * pulseL).toFixed(2)})`);
              lg.addColorStop(0.8, `rgba(220, 38, 38, ${(0.55 * pulseL).toFixed(2)})`);
              lg.addColorStop(1, 'rgba(220, 38, 38, 0)');
              ctx.fillStyle = lg;
              ctx.beginPath(); ctx.ellipse(vx, sy, lr * 1.4, lr * 0.95, frac, 0, Math.PI * 2); ctx.fill();
            } else {
              // Jagged Obsidian Rock with Red Magma Rim
              const rw = 13 + frac2 * 12;
              ctx.fillStyle = '#1f1014';
              ctx.strokeStyle = '#ef4444';
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(vx, sy - rw);
              ctx.lineTo(vx + rw * 0.9, sy - rw * 0.2);
              ctx.lineTo(vx + rw * 0.5, sy + rw * 0.8);
              ctx.lineTo(vx - rw * 0.7, sy + rw * 0.6);
              ctx.lineTo(vx - rw * 0.9, sy - rw * 0.3);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            }
          }
        }
      }
    }

    // Road Asphalt + Wet Sheen during Rain
    ctx.fillStyle = zone.road;
    ctx.fillRect(roadLeft, 0, roadW, ch);
    if (st.rainState.active) {
      const wetGrad = ctx.createLinearGradient(roadLeft, 0, roadLeft + roadW, 0);
      wetGrad.addColorStop(0, 'rgba(56, 189, 248, 0.05)');
      wetGrad.addColorStop(0.5, 'rgba(186, 230, 253, 0.14)');
      wetGrad.addColorStop(1, 'rgba(56, 189, 248, 0.05)');
      ctx.fillStyle = wetGrad;
      ctx.fillRect(roadLeft, 0, roadW, ch);
    }

    // Curbs
    const stripeH = 38;
    const offset = (camZ * pxPerMeter) % (stripeH * 2);
    for (let y = -stripeH * 2; y < ch + stripeH * 2; y += stripeH) {
      const isAlt = Math.floor((y - offset) / stripeH) % 2 === 0;
      ctx.fillStyle = isAlt ? zone.curb : '#f8fafc';
      ctx.fillRect(roadLeft - 10, y + (offset % stripeH), 10, stripeH);
      ctx.fillRect(roadLeft + roadW, y + (offset % stripeH), 10, stripeH);
    }

    // Lane Dividers
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 3;
    ctx.setLineDash([28, 28]);
    ctx.lineDashOffset = -(camZ * pxPerMeter);
    [-0.33, 0.33].forEach(lx => {
      const x = cw / 2 + lx * (roadW * 0.5);
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, ch); ctx.stroke();
    });
    ctx.setLineDash([]);

    // =======================================================================
    // GRAND CHAMPIONSHIP FINISH GATE (Sweeping Spotlights + Waving Flags + Marquee Arch)
    // =======================================================================
    const finPos = worldToScreen(0, BBR.RACE_DISTANCE);
    if (st.mode !== 'knockout' && !st.isPreview && finPos.y > -260 && finPos.y < ch + 200) {
      const fcDraw = st.finishCelebration;
      const isLit = !!(fcDraw && fcDraw.triggered);

      // 1. Sweeping Stadium Spotlight Beams fanning upwards from Left & Right Towers
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const beamSpeed = isLit ? 0.0042 : 0.0018;
      const beamAlpha = isLit ? 0.34 : 0.14;
      const leftTowerX = roadLeft - 17;
      const rightTowerX = roadLeft + roadW + 17;
      const beamOriginY = finPos.y - 28;
      const beamLen = isLit ? 260 : 185;

      [
        { ox: leftTowerX,  ang: -Math.PI * 0.40 + Math.sin(now * beamSpeed) * 0.36, col1: 'rgba(251, 191, 36,', col2: 'rgba(254, 240, 138,' },
        { ox: rightTowerX, ang: -Math.PI * 0.60 - Math.sin(now * beamSpeed + 0.9) * 0.36, col1: 'rgba(56, 189, 248,', col2: 'rgba(224, 242, 254,' },
        { ox: leftTowerX,  ang: -Math.PI * 0.30 + Math.cos(now * beamSpeed * 1.3) * 0.28, col1: 'rgba(236, 72, 153,', col2: 'rgba(251, 191, 36,' },
        { ox: rightTowerX, ang: -Math.PI * 0.70 - Math.cos(now * beamSpeed * 1.3) * 0.28, col1: 'rgba(251, 191, 36,', col2: 'rgba(56, 189, 248,' }
      ].forEach((bm, idx) => {
        if (!isLit && idx >= 2) return;
        const spread = isLit ? 0.19 : 0.14;
        const ex = bm.ox + Math.cos(bm.ang) * beamLen;
        const ey = beamOriginY + Math.sin(bm.ang) * beamLen;
        const g = ctx.createLinearGradient(bm.ox, beamOriginY, ex, ey);
        g.addColorStop(0, `${bm.col2} ${beamAlpha.toFixed(3)})`);
        g.addColorStop(0.55, `${bm.col1} ${(beamAlpha * 0.45).toFixed(3)})`);
        g.addColorStop(1, `${bm.col1} 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(bm.ox, beamOriginY);
        ctx.lineTo(bm.ox + Math.cos(bm.ang - spread) * beamLen, beamOriginY + Math.sin(bm.ang - spread) * beamLen);
        ctx.lineTo(bm.ox + Math.cos(bm.ang + spread) * beamLen, beamOriginY + Math.sin(bm.ang + spread) * beamLen);
        ctx.closePath();
        ctx.fill();
      });
      ctx.restore();

      // 2. Radiant Golden Celebration Carpet Glow once 1st crosses
      if (isLit && fcDraw.glowTimer > 0) {
        const gAlpha = Math.min(0.52, (fcDraw.glowTimer / 8.5) * 0.56) * (0.82 + Math.sin(now * 0.014) * 0.18);
        const fGrad = ctx.createRadialGradient(cw / 2, finPos.y, 14, cw / 2, finPos.y, roadW * 0.82);
        fGrad.addColorStop(0, `rgba(254, 240, 138, ${gAlpha.toFixed(3)})`);
        fGrad.addColorStop(0.45, `rgba(251, 191, 36, ${(gAlpha * 0.58).toFixed(3)})`);
        fGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = fGrad;
        ctx.beginPath();
        ctx.ellipse(cw / 2, finPos.y, roadW * 0.82, 132, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Crisp Double-Row Checkered Finish Strip
      const sq = 16;
      for (let rx = 0; rx < roadW; rx += sq) {
        ctx.fillStyle = Math.floor(rx / sq) % 2 === 0 ? '#ffffff' : '#0f172a';
        ctx.fillRect(roadLeft + rx, finPos.y - 16, sq, 16);
        ctx.fillStyle = Math.floor(rx / sq) % 2 === 1 ? '#ffffff' : '#0f172a';
        ctx.fillRect(roadLeft + rx, finPos.y, sq, 16);
      }

      // 4. Twin Grand Neon Stadium Towers + Animated Waving Checkered Flags
      ctx.save();
      [leftTowerX, rightTowerX].forEach((tx, tSide) => {
        // Tower Base & Glowing Accent Strip
        ctx.fillStyle = '#0b1120';
        ctx.strokeStyle = isLit ? '#fde047' : '#38bdf8';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(tx - 12, finPos.y - 44, 24, 56, 5);
        ctx.fill();
        ctx.stroke();

        // Vertical Neon Tube on Tower
        ctx.fillStyle = isLit ? '#fbbf24' : '#38bdf8';
        ctx.shadowColor = isLit ? '#fbbf24' : '#38bdf8';
        ctx.shadowBlur = isLit ? 14 : 8;
        ctx.fillRect(tx - 2.5, finPos.y - 36, 5, 40);
        ctx.shadowBlur = 0;

        // Animated Waving Checkered Championship Flag atop each tower
        const poleTopY = finPos.y - 72;
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(tx, finPos.y - 44);
        ctx.lineTo(tx, poleTopY);
        ctx.stroke();

        const fDir = tSide === 0 ? -1 : 1;
        const flagCols = 4;
        const flagRows = 2;
        const cellW = 5.5;
        const cellH = 5.5;
        for (let c = 0; c < flagCols; c++) {
          const waveY = Math.sin(now * 0.012 + c * 0.9 + tSide * 1.5) * (1.8 + c * 0.7);
          for (let r = 0; r < flagRows; r++) {
            const fx = tx + fDir * (c * cellW + (fDir < 0 ? cellW : 0));
            const fy = poleTopY + 2 + r * cellH + waveY;
            ctx.fillStyle = (c + r) % 2 === 0 ? '#ffffff' : (isLit ? '#fbbf24' : '#0f172a');
            ctx.fillRect(fx, fy, cellW, cellH);
          }
        }
      });

      // 5. Overhead Grand Championship Arch with Chasing Marquee Bulbs
      const archX = roadLeft - 24;
      const archY = finPos.y - 52;
      const archW = roadW + 48;
      const archH = 28;
      const archGrad = ctx.createLinearGradient(archX, archY, archX + archW, archY + archH);
      archGrad.addColorStop(0, isLit ? '#78350f' : '#0f172a');
      archGrad.addColorStop(0.35, isLit ? '#d97706' : '#1e293b');
      archGrad.addColorStop(0.65, isLit ? '#f59e0b' : '#1e293b');
      archGrad.addColorStop(1, isLit ? '#78350f' : '#0f172a');
      ctx.fillStyle = archGrad;
      ctx.beginPath();
      ctx.roundRect(archX, archY, archW, archH, 8);
      ctx.fill();
      ctx.strokeStyle = isLit ? '#fef08a' : '#fbbf24';
      ctx.lineWidth = 2.4;
      if (isLit) { ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = 20; }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Chasing Stadium Marquee Bulbs across the top & bottom of the Arch
      const bulbTick = Math.floor(now / (isLit ? 110 : 260));
      const bulbStep = 18;
      for (let bx = archX + 12, bIdx = 0; bx <= archX + archW - 12; bx += bulbStep, bIdx++) {
        const isOn = (bIdx + bulbTick) % 2 === 0;
        const bCol = isLit ? (isOn ? '#fef9c3' : '#f97316') : (isOn ? '#fbbf24' : '#475569');
        ctx.fillStyle = bCol;
        if (isOn && isLit) { ctx.shadowColor = '#fef08a'; ctx.shadowBlur = 8; }
        ctx.beginPath();
        ctx.arc(bx, archY + 3.5, isLit ? 2.4 : 1.9, 0, Math.PI * 2);
        ctx.arc(bx, archY + archH - 3.5, isLit ? 2.4 : 1.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      ctx.font = '900 12px Orbitron, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isLit ? '#fef9c3' : '#fbbf24';
      const archTitle = isLit && fcDraw.winnerName
        ? `👑 CHAMPION: ${String(fcDraw.winnerName).toUpperCase().slice(0, 14)} 👑`
        : '🏁 GRAND FINISH 🏁';
      ctx.fillText(archTitle, cw / 2, archY + archH / 2 + 0.5);
      ctx.restore();
    }

    // =======================================================================
    // TIME ATTACK NEON CHECKPOINT GATES (2000m, 4000m, 6000m, 8000m)
    // =======================================================================
    if (st.mode === 'timeattack' && st.timeAttack && Array.isArray(st.timeAttack.checkpoints)) {
      const cps = st.timeAttack.checkpoints;
      for (let i = 0; i < cps.length; i++) {
        const cp = cps[i];
        const cpPos = worldToScreen(0, cp.z);
        if (cpPos.y < -140 || cpPos.y > ch + 140) continue;

        const cleared = !!cp.passed;
        const mainCol = cleared ? '#34d399' : '#00f5ff';
        const secCol = cleared ? '#a7f3d0' : '#fbbf24';
        const pulse = 0.78 + Math.sin(now * 0.012 + i) * 0.22;

        ctx.save();
        // Glowing translucent laser strip across the road
        const stripGrad = ctx.createLinearGradient(roadLeft, cpPos.y - 22, roadLeft, cpPos.y + 22);
        stripGrad.addColorStop(0, 'rgba(0,0,0,0)');
        stripGrad.addColorStop(0.5, cleared ? 'rgba(52, 211, 153, 0.42)' : 'rgba(0, 245, 255, 0.36)');
        stripGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = stripGrad;
        ctx.fillRect(roadLeft, cpPos.y - 22, roadW, 44);

        // Crisp neon laser line on asphalt
        ctx.strokeStyle = mainCol;
        ctx.shadowColor = mainCol;
        ctx.shadowBlur = 14 * pulse;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(roadLeft, cpPos.y);
        ctx.lineTo(roadLeft + roadW, cpPos.y);
        ctx.stroke();

        // Animated chevron arrows pointing forward just ahead of gate
        if (!cleared) {
          ctx.lineWidth = 2.6;
          ctx.strokeStyle = 'rgba(0, 245, 255, 0.65)';
          for (let a = 0; a < 2; a++) {
            const ay = cpPos.y + 18 + a * 18;
            ctx.beginPath();
            ctx.moveTo(cw / 2 - 20, ay + 8);
            ctx.lineTo(cw / 2, ay);
            ctx.lineTo(cw / 2 + 20, ay + 8);
            ctx.stroke();
          }
        }
        ctx.shadowBlur = 0;

        // Twin Neon Side Pylons
        [roadLeft - 14, roadLeft + roadW + 14].forEach(px => {
          ctx.fillStyle = '#0b1120';
          ctx.strokeStyle = mainCol;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(px - 8, cpPos.y - 34, 16, 42, 4);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = mainCol;
          ctx.shadowColor = mainCol;
          ctx.shadowBlur = 10;
          ctx.fillRect(px - 2, cpPos.y - 28, 4, 30);
          ctx.shadowBlur = 0;
        });

        // Overhead Neon Checkpoint Arch Beam
        const archX = roadLeft - 18;
        const archY = cpPos.y - 42;
        const archW = roadW + 36;
        const archH = 24;
        ctx.fillStyle = cleared ? 'rgba(6, 78, 59, 0.92)' : 'rgba(8, 30, 56, 0.92)';
        ctx.strokeStyle = mainCol;
        ctx.lineWidth = 2.2;
        ctx.shadowColor = mainCol;
        ctx.shadowBlur = 14 * pulse;
        ctx.beginPath();
        ctx.roundRect(archX, archY, archW, archH, 7);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;

        ctx.font = '900 11px Orbitron, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = secCol;
        const cpTxt = cleared ? `✓ ${cp.label} CLEARED!` : `⏱️ ${cp.label}  +${cp.bonusSec}s`;
        ctx.fillText(cpTxt, cw / 2, archY + archH / 2 + 0.5);
        ctx.restore();
      }
    }

    // =======================================================================
    // ENCLOSED ROAD CONSTRUCTION AREAS (Excavated Soil Surface, 4-Side
    // Barricades, 2 Animated Workers Walking & 1 Vibrating Drilling Machine)
    // =======================================================================
    let upcomingConstruction = null;
    let upcomingCzCount = 0;
    const czList = st.constructionZones || [];
    for (let i = 0; i < czList.length; i++) {
      const cz = czList[i];
      const distToStart = cz.start - camZ;
      if (distToStart > 0 && distToStart <= (cz.warnDist || 260)) {
        upcomingConstruction = cz;
        upcomingCzCount = Math.max(1, Math.min(10, Math.ceil((distToStart / (cz.warnDist || 260)) * 10)));
      }

      const topPos = worldToScreen(0, cz.end);
      const botPos = worldToScreen(0, cz.start);
      if (botPos.y < -80 || topPos.y > ch + 80) continue;

      // Irregular, jagged / uneven polygon shape (< half road width, ~38.5% max)
      const maxZoneW = roadW * 0.385;
      const zy = topPos.y;
      const zh = Math.max(24, botPos.y - topPos.y);
      const prof = cz.edgeProfile || [0.62, 0.90, 0.76, 1.0, 0.80, 0.92, 0.60];
      const anchorX = cz.side === 'left' ? (roadLeft + 3) : (roadLeft + roadW - 3);
      const dirSign = cz.side === 'left' ? 1 : -1;

      // Build jagged polygon vertices (top-to-bottom along inner uneven edge, then back along curb)
      const polyPts = [];
      // Top-curb corner (slightly slanted)
      polyPts.push({ x: anchorX, y: zy + 6 });
      // Inner jagged vertices from top (end) down to bottom (start)
      for (let p = prof.length - 1; p >= 0; p--) {
        const fracY = 1 - (p / (prof.length - 1));
        const py = zy + fracY * zh;
        const px = anchorX + dirSign * (maxZoneW * prof[p]);
        polyPts.push({ x: px, y: py });
      }
      // Bottom-curb corner (slightly slanted)
      polyPts.push({ x: anchorX, y: zy + zh - 6 });

      function tracePoly(pts) {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
        ctx.closePath();
      }

      ctx.save();
      // 1. Excavated Brown Soil / Mud Surface clipped to irregular jagged polygon
      tracePoly(polyPts);
      ctx.fillStyle = '#5c3a21';
      ctx.fill();

      ctx.save();
      tracePoly(polyPts);
      ctx.clip();

      // Cracked asphalt rubble rim + inner darker dug-up dirt trench
      ctx.strokeStyle = '#3b2414';
      ctx.lineWidth = 14;
      tracePoly(polyPts);
      ctx.stroke();

      // Rough dirt & gravel mounds scattered unevenly inside
      ctx.fillStyle = '#472b16';
      for (let py = zy + 28; py < zy + zh - 16; py += 42) {
        ctx.beginPath();
        ctx.ellipse(anchorX + dirSign * (maxZoneW * 0.42), py, 16, 10, 0.25 * dirSign, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#785032';
      for (let py = zy + 20; py < zy + zh - 16; py += 36) {
        ctx.beginPath();
        ctx.ellipse(anchorX + dirSign * (maxZoneW * 0.28), py, 9, 5, 0.3, 0, Math.PI * 2);
        ctx.ellipse(anchorX + dirSign * (maxZoneW * 0.62), py + 15, 7, 4.5, -0.35, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Drilling Machine (Jackhammer / Road Drill Rig with vibration animation)
      const drillX = anchorX + dirSign * (maxZoneW * 0.44);
      const drillY = zy + zh * 0.50;
      if (drillY > -60 && drillY < ch + 60) {
        const vibX = Math.sin(now * 0.08) * 1.8;
        const vibY = Math.cos(now * 0.09) * 1.2;
        ctx.save();
        ctx.translate(drillX + vibX, drillY + vibY);
        ctx.fillStyle = 'rgba(214, 179, 134, 0.45)';
        ctx.beginPath();
        ctx.arc(0, 12, 11 + Math.sin(now * 0.04) * 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#eab308';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(-12, -14, 24, 20, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-10, -8, 20, 4);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(-3, 6, 6, 12);
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.moveTo(-4, 18); ctx.lineTo(4, 18); ctx.lineTo(0, 24); ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(0, -14, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 3. Two Animated Workers Walking Back & Forth Inside the Uneven Area
      const workers = [
        { phase: 0.0, speed: 0.0022, yFrac: 0.27 },
        { phase: 2.6, speed: 0.0019, yFrac: 0.74 }
      ];
      workers.forEach((w, wIdx) => {
        const walkT = Math.sin(now * w.speed + w.phase);
        const wx = anchorX + dirSign * (maxZoneW * (0.40 + walkT * 0.18));
        const wy = zy + zh * w.yFrac + Math.cos(now * w.speed * 1.4 + w.phase) * 12;
        if (wy < -40 || wy > ch + 40) return;
        const stepSwing = Math.sin(now * 0.015 + wIdx * 2) * 3;

        ctx.save();
        ctx.translate(wx, wy);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath(); ctx.ellipse(0, 4, 8, 5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1e293b';
        ctx.beginPath(); ctx.arc(-3.5, 4 + stepSwing, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(3.5, 4 - stepSwing, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.beginPath(); ctx.ellipse(0, 0, 7.5, 5.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-5, -3.5, 2, 7);
        ctx.fillRect(3, -3.5, 2, 7);
        ctx.fillStyle = '#facc15';
        ctx.beginPath(); ctx.arc(0, -1, 4.8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ca8a04';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      });
      ctx.restore(); // end clip

      // 4. Jagged Hazard Barricade Border following the uneven polygon edges
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#facc15';
      tracePoly(polyPts);
      ctx.stroke();

      ctx.lineWidth = 5;
      ctx.strokeStyle = '#dc2626';
      ctx.setLineDash([11, 11]);
      tracePoly(polyPts);
      ctx.stroke();
      ctx.setLineDash([]);

      // Blinking Warning Lights / Cones placed along the jagged vertices
      const czBlink = Math.floor(now / 260) % 2 === 0;
      for (let k = 1; k < polyPts.length - 1; k += 2) {
        const pt = polyPts[k];
        if (pt.y < -30 || pt.y > ch + 30) continue;
        ctx.fillStyle = czBlink ? '#fbbf24' : '#78350f';
        if (czBlink) { ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = 10; }
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      // "WORK ZONE" painted label near bottom entrance
      if (botPos.y > -20 && botPos.y < ch + 40) {
        ctx.font = '900 9px Orbitron, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fef08a';
        ctx.fillText('🚧 WORK ZONE', anchorX + dirSign * (maxZoneW * 0.42), botPos.y - 12);
      }
      ctx.restore();
    }

    // Track Items (Coins, Nitro Bottles, Oil Spills, Barricade Walls)
    st.trackItems.forEach(it => {
      if (it.taken || it.smashed) return;
      const pos = worldToScreen(it.laneX, it.z);
      if (pos.y < -60 || pos.y > ch + 60) return;

      if (it.type === 'coin') {
        const spinW = Math.max(3, Math.abs(Math.cos(now * 0.006 + it.z)) * 10);
        ctx.save(); ctx.translate(pos.x, pos.y);
        ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = 10;
        ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.ellipse(0, 0, spinW, 10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.ellipse(0, 0, spinW * 0.55, 6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (it.type === 'nitro') {
        ctx.save(); ctx.translate(pos.x, pos.y);
        ctx.shadowColor = '#00f5ff'; ctx.shadowBlur = 16;
        const grad = ctx.createLinearGradient(-8, 0, 8, 0);
        grad.addColorStop(0, '#0284c7'); grad.addColorStop(0.5, '#22d3ee'); grad.addColorStop(1, '#0369a1');
        ctx.fillStyle = grad; ctx.beginPath(); ctx.roundRect(-8, -12, 16, 26, 5); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#cbd5e1'; ctx.fillRect(-4, -17, 8, 5);
        ctx.fillStyle = '#f8fafc'; ctx.fillRect(-5.5, -19, 11, 3);
        ctx.fillStyle = '#fef08a'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('⚡', 0, 2);
        ctx.restore();
      } else if (it.type === 'oil') {
        ctx.save(); ctx.translate(pos.x, pos.y);
        ctx.fillStyle = 'rgba(8, 12, 24, 0.94)';
        ctx.beginPath(); ctx.ellipse(0, 0, 22, 14, 0.15, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(12, 6, 10, 6, -0.3, 0, Math.PI * 2); ctx.fill();
        const sheen = ctx.createLinearGradient(-16, -8, 16, 8);
        sheen.addColorStop(0, 'rgba(168, 85, 247, 0.55)'); sheen.addColorStop(0.5, 'rgba(34, 211, 238, 0.5)'); sheen.addColorStop(1, 'rgba(236, 72, 153, 0.45)');
        ctx.strokeStyle = sheen; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.ellipse(-3, -2, 13, 7, 0.15, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      } else if (it.type === 'wall') {
        ctx.save(); ctx.translate(pos.x, pos.y);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'; ctx.fillRect(-26, -7, 52, 22);
        ctx.fillStyle = '#475569'; ctx.beginPath(); ctx.roundRect(-26, -11, 52, 20, 3); ctx.fill();
        ctx.save(); ctx.beginPath(); ctx.roundRect(-24, -9, 48, 16, 2); ctx.clip();
        ctx.fillStyle = '#f8fafc'; ctx.fillRect(-24, -9, 48, 16);
        ctx.fillStyle = '#dc2626';
        for (let sx = -36; sx < 36; sx += 14) {
          ctx.beginPath(); ctx.moveTo(sx, -10); ctx.lineTo(sx + 7, -10); ctx.lineTo(sx + 1, 10); ctx.lineTo(sx - 6, 10); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)'; ctx.fillRect(-25, -11, 50, 3);
        const blinkOn = Math.floor(now / 260) % 2 === 0;
        ctx.fillStyle = blinkOn ? '#fbbf24' : '#78350f';
        if (blinkOn) { ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = 10; }
        ctx.beginPath(); ctx.arc(-22, -10, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(22, -10, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    });

    // Dynamic Pro Hazards
    st.dynamicHazards.forEach(h => {
      const pos = worldToScreen(h.laneX, h.z);
      if (pos.y < -50 || pos.y > ch + 50) return;
      ctx.save(); ctx.translate(pos.x, pos.y);
      if (h.type === 'pro_oil') {
        ctx.fillStyle = 'rgba(15, 10, 30, 0.92)';
        ctx.beginPath(); ctx.ellipse(0, 0, 24, 15, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 2; ctx.stroke();
      } else if (h.type === 'pro_spikes') {
        ctx.fillStyle = '#f97316'; ctx.shadowColor = '#f97316'; ctx.shadowBlur = 10;
        for (let sx = -20; sx <= 20; sx += 10) {
          ctx.beginPath(); ctx.moveTo(sx - 4, 6); ctx.lineTo(sx, -8); ctx.lineTo(sx + 4, 6); ctx.closePath(); ctx.fill();
        }
      }
      ctx.restore();
    });

    // Traffic Cars
    st.trafficCars.forEach(c => {
      if (c.smashed) return;
      const pos = worldToScreen(c.laneX, c.z);
      if (pos.y < -70 || pos.y > ch + 70) return;
      ctx.save(); ctx.translate(pos.x, pos.y);
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.roundRect(-16, -24, 36, 54, 9); ctx.fill();
      ctx.fillStyle = c.color; ctx.beginPath(); ctx.roundRect(-17, -27, 34, 54, 9); ctx.fill();
      ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.roundRect(-13, -14, 26, 28, 5); ctx.fill();
      ctx.fillStyle = c.color; ctx.beginPath(); ctx.roundRect(-11, -7, 22, 16, 3); ctx.fill();
      ctx.fillStyle = '#fef08a'; ctx.fillRect(-13, -27, 7, 3); ctx.fillRect(6, -27, 7, 3);
      ctx.fillStyle = '#ef4444'; ctx.fillRect(-13, 24, 8, 3.5); ctx.fillRect(5, 24, 8, 3.5);
      ctx.restore();
    });

    // Police Interceptor Cruiser
    if (st.policeCar.active) {
      const copPos = worldToScreen(st.policeCar.laneX, st.policeCar.z);
      if (copPos.y > -90 && copPos.y < ch + 90) {
        BBR.drawPoliceCruiser(ctx, copPos.x, copPos.y, st.policeCar, now);
      }
    }

    // Racers: Draw Ground Superbikes first, then Airborne (Sky Boost) Superbikes on top!
    st.racers.forEach(r => {
      if (r.flyAlt && r.flyAlt > 0.01) return;
      const pos = worldToScreen(r.laneX, r.dist);
      if (pos.y < -90 || pos.y > ch + 90) return;
      BBR.drawSuperbike(ctx, pos.x, pos.y, r, now, 1, true);
    });
    st.racers.forEach(r => {
      if (!r.flyAlt || r.flyAlt <= 0.01) return;
      const pos = worldToScreen(r.laneX, r.dist);
      if (pos.y < -120 || pos.y > ch + 120) return;
      BBR.drawSuperbike(ctx, pos.x, pos.y, r, now, 1, true);
    });

    // Nitro Speed Lines
    if (camTarget && camTarget.nitroActive && !camTarget.busted) {
      ctx.strokeStyle = 'rgba(0, 245, 255, 0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 10; i++) {
        const sx = Math.random() * cw; const sy = Math.random() * ch;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy + 55); ctx.stroke();
      }
    }

    // Angled Falling Raindrops
    if (st.rainState.active) {
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.42)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      st.rainState.drops.forEach(d => {
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.len * 0.25, d.y + d.len);
      });
      ctx.stroke();
    }

    // Thunderstorm Jagged Lightning Bolt & Screen Flash
    if (st.rainState.thunderBolt) {
      const tb = st.rainState.thunderBolt;
      const bAlpha = Math.max(0, tb.life / (tb.maxLife || 0.32));
      ctx.save();
      ctx.strokeStyle = `rgba(224, 242, 254, ${bAlpha.toFixed(3)})`;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 18;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      let bx = tb.x;
      let by = 0;
      ctx.moveTo(bx, by);
      const segs = 8;
      const segH = (ch * 0.52) / segs;
      for (let s = 1; s <= segs; s++) {
        bx += Math.sin(tb.seed + s * 2.7) * 28;
        by += segH;
        ctx.lineTo(bx, by);
      }
      ctx.stroke();
      ctx.restore();
    }
    if (st.rainState.thunderFlash > 0.01) {
      const f = st.rainState.thunderFlash;
      // Realistic double-flicker camera flash curve
      const flicker = f > 0.65 ? (0.42 * f) : (f > 0.45 ? 0.14 : (0.55 * f));
      ctx.save();
      ctx.fillStyle = `rgba(224, 242, 254, ${Math.min(0.55, flicker).toFixed(3)})`;
      ctx.fillRect(0, 0, cw, ch);
      ctx.restore();
    }

    // Grand Finish Line Celebration: Shockwaves, Pyro Fountains, Double-Layer Fireworks, Glitter & Confetti
    if (st.finishCelebration && (
      st.finishCelebration.fireworks.length > 0 ||
      st.finishCelebration.confetti.length > 0 ||
      st.finishCelebration.rings.length > 0 ||
      (st.finishCelebration.fountains && st.finishCelebration.fountains.length > 0) ||
      (st.finishCelebration.glitter && st.finishCelebration.glitter.length > 0)
    )) {
      const fcR = st.finishCelebration;

      // 1. Expanding Double-Layer Glow Burst Rings
      fcR.rings.forEach(rg => {
        const base = worldToScreen(rg.laneX, rg.z);
        if (base.y < -260 || base.y > ch + 260) return;
        const alpha = Math.max(0, rg.life / rg.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = rg.color;
        ctx.shadowColor = rg.color;
        ctx.shadowBlur = 18;
        ctx.lineWidth = 3.8 * alpha;
        ctx.beginPath();
        ctx.arc(base.x, base.y - 30, rg.rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });

      // 2. Tumbling Dense Metallic Gold & Multicolored Confetti Ribbons
      fcR.confetti.forEach(cf => {
        const base = worldToScreen(cf.laneX, cf.z);
        const sx = base.x + cf.ox;
        const sy = base.y + cf.oy;
        if (sy < -160 || sy > ch + 160) return;
        const alpha = Math.min(1, Math.max(0, cf.life / 0.7));
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(cf.rot);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = cf.color;
        ctx.fillRect(-cf.w * 0.5, -cf.h * 0.5, cf.w, cf.h);
        ctx.restore();
      });

      // 3. Additive Pyrotechnic Fountains + Radial Firework Trails + Twinkling Glitter Sub-Bursts
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Twin Tower Pyrotechnic Spark Fountains
      if (fcR.fountains && fcR.fountains.length > 0) {
        fcR.fountains.forEach(ft => {
          const base = worldToScreen(ft.laneX, ft.z);
          const sx = base.x + ft.ox;
          const sy = base.y + ft.oy;
          if (sy < -180 || sy > ch + 180) return;
          const alpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = ft.color;
          ctx.lineWidth = ft.size * 0.9;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx - ft.vx * 0.045, sy - ft.vy * 0.045);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(sx, sy, ft.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // Primary & Inner Firework Shells
      fcR.fireworks.forEach(fw => {
        const base = worldToScreen(fw.laneX, fw.z);
        const sx = base.x + fw.ox;
        const sy = base.y - 30 + fw.oy;
        if (sy < -200 || sy > ch + 200) return;
        const alpha = Math.max(0, Math.min(1, fw.life / 0.78));
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = fw.color;
        ctx.lineWidth = fw.size * 0.9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - fw.vx * 0.062, sy - fw.vy * 0.062);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, fw.size * 0.52, 0, Math.PI * 2);
        ctx.fill();
      });

      // Secondary Twinkling Glitter Sub-Bursts
      if (fcR.glitter && fcR.glitter.length > 0) {
        fcR.glitter.forEach((gl, idx) => {
          const base = worldToScreen(gl.laneX, gl.z);
          const sx = base.x + gl.ox;
          const sy = base.y - 30 + gl.oy;
          if (sy < -180 || sy > ch + 180) return;
          const twinkle = ((Math.floor(now / 55) + idx) % 2 === 0) ? 1.0 : 0.45;
          ctx.globalAlpha = Math.max(0, gl.life / gl.maxLife) * twinkle;
          ctx.fillStyle = gl.color;
          ctx.beginPath();
          ctx.arc(sx, sy, gl.size, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      ctx.restore();
    }

    // Particles & Floating Texts
    st.particles.forEach(p => {
      const pos = worldToScreen(p.laneX, p.z);
      ctx.fillStyle = p.color; ctx.globalAlpha = Math.max(0, p.life);
      ctx.beginPath(); ctx.arc(pos.x, pos.y, p.size, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    });

    st.floatingTexts.forEach(f => {
      const pos = worldToScreen(f.laneX, f.z);
      ctx.save(); ctx.globalAlpha = Math.max(0, f.life);
      ctx.font = '900 14px Orbitron, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = f.color;
      ctx.fillText(f.text, pos.x, pos.y - 26);
      ctx.restore();
    });

    // =======================================================================
    // DARK TUNNEL SYSTEM (Realistic 3D-Style Portal Arch, Cast Shadow,
    // Overhead Roof Beams, Double-Pair Dynamic Color-Changing Side Lights,
    // Smooth Fade & Bright Headlights)
    // =======================================================================
    const tunnels = (st.tunnels && st.tunnels.length > 0) ? st.tunnels : (BBR.TUNNELS || []);
    const TUNNEL_PALETTE = ['#38bdf8', '#a855f7', '#fbbf24', '#fb7185'];
    let tunnelDarkness = 0;
    let activeTunnel = null;
    let upcomingTunnel = null;
    let upcomingCount = 0;

    for (let i = 0; i < tunnels.length; i++) {
      const t = tunnels[i];
      const halfFade = (t.fadeLen || 110) * 0.5;

      // 1. REALISTIC 3D-STYLE TUNNEL ENTRANCE PORTAL ARCH + CAST SHADOW + ARROWS
      const entPos = worldToScreen(0, t.start);
      if (entPos.y > -160 && entPos.y < ch + 160) {
        ctx.save();
        // Deep cast shadow falling onto the road inside the tunnel mouth
        const mouthShadow = ctx.createLinearGradient(0, entPos.y - 110, 0, entPos.y + 38);
        mouthShadow.addColorStop(0, 'rgba(2, 4, 14, 0.92)');
        mouthShadow.addColorStop(0.65, 'rgba(2, 4, 14, 0.72)');
        mouthShadow.addColorStop(1, 'rgba(2, 4, 14, 0)');
        ctx.fillStyle = mouthShadow;
        ctx.fillRect(roadLeft - 10, entPos.y - 110, roadW + 20, 148);

        // Glowing neon entry guide arrows on the asphalt leading into the tunnel
        const arrowPulse = 0.55 + Math.sin(now * 0.01) * 0.35;
        ctx.strokeStyle = t.lightColor || '#38bdf8';
        ctx.globalAlpha = arrowPulse;
        ctx.lineWidth = 3;
        for (let a = 0; a < 2; a++) {
          const ay = entPos.y + 26 + a * 22;
          ctx.beginPath();
          ctx.moveTo(cw / 2 - 22, ay + 10);
          ctx.lineTo(cw / 2, ay);
          ctx.lineTo(cw / 2 + 22, ay + 10);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;

        // Heavy Concrete Side Pillars (Left & Right)
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(roadLeft - 28, entPos.y - 46, 22, 54);
        ctx.fillRect(roadLeft + roadW + 6, entPos.y - 46, 22, 54);
        ctx.fillStyle = '#334155';
        ctx.fillRect(roadLeft - 24, entPos.y - 44, 6, 48);
        ctx.fillRect(roadLeft + roadW + 18, entPos.y - 44, 6, 48);

        // Thick 3D-Style Overhead Concrete Arch Beam
        const archGrad = ctx.createLinearGradient(0, entPos.y - 48, 0, entPos.y - 6);
        archGrad.addColorStop(0, '#334155');
        archGrad.addColorStop(0.5, '#1e293b');
        archGrad.addColorStop(1, '#090d16');
        ctx.fillStyle = archGrad;
        ctx.beginPath();
        ctx.roundRect(roadLeft - 28, entPos.y - 48, roadW + 56, 42, 6);
        ctx.fill();

        // Hazard Chevron Strip across the portal
        ctx.fillStyle = t.lightColor || '#fbbf24';
        for (let cx = roadLeft - 18; cx < roadLeft + roadW + 14; cx += 28) {
          ctx.fillRect(cx, entPos.y - 42, 14, 5);
        }

        // Portal Entrance Glow Strip on underside
        ctx.fillStyle = t.lightColor || '#38bdf8';
        ctx.shadowColor = t.lightColor || '#38bdf8';
        ctx.shadowBlur = 14;
        ctx.fillRect(roadLeft - 8, entPos.y - 10, roadW + 16, 3.5);
        ctx.shadowBlur = 0;

        // Bold Tunnel Name Signboard
        ctx.font = '900 11px Orbitron, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(`🚇 ${t.name}`, cw / 2, entPos.y - 21);
        ctx.restore();
      }

      // 2. TUNNEL EXIT ARCH + DAYLIGHT SPILL
      const extPos = worldToScreen(0, t.end);
      if (extPos.y > -120 && extPos.y < ch + 120) {
        ctx.save();
        const exitGlow = ctx.createLinearGradient(0, extPos.y - 70, 0, extPos.y + 30);
        exitGlow.addColorStop(0, 'rgba(52, 211, 153, 0)');
        exitGlow.addColorStop(0.5, 'rgba(167, 243, 208, 0.25)');
        exitGlow.addColorStop(1, 'rgba(52, 211, 153, 0)');
        ctx.fillStyle = exitGlow;
        ctx.fillRect(roadLeft, extPos.y - 70, roadW, 100);

        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.roundRect(roadLeft - 24, extPos.y - 26, roadW + 48, 24, 5);
        ctx.fill();
        ctx.fillStyle = '#34d399';
        ctx.shadowColor = '#34d399';
        ctx.shadowBlur = 10;
        ctx.fillRect(roadLeft - 12, extPos.y - 22, roadW + 24, 3.5);
        ctx.shadowBlur = 0;
        ctx.font = '800 10px Orbitron, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#a7f3d0';
        ctx.fillText('TUNNEL EXIT', cw / 2, extPos.y - 8);
        ctx.restore();
      }

      // Compute smooth entry/exit darkness (never snaps suddenly)
      if (camZ >= t.start - halfFade && camZ <= t.end + halfFade) {
        let factor = 1;
        if (camZ < t.start + halfFade) {
          factor = (camZ - (t.start - halfFade)) / (halfFade * 2);
        } else if (camZ > t.end - halfFade) {
          factor = ((t.end + halfFade) - camZ) / (halfFade * 2);
        }
        factor = Math.max(0, Math.min(1, factor));
        const smooth = factor * factor * (3 - 2 * factor);
        const alpha = smooth * (t.darkness || 0.82);
        if (alpha > tunnelDarkness) {
          tunnelDarkness = alpha;
          activeTunnel = t;
        }
      }

      // Check upcoming tunnel for 10 -> 0 countdown warning
      const distToStart = t.start - camZ;
      if (distToStart > 0 && distToStart <= (t.warnDist || 280)) {
        upcomingTunnel = t;
        upcomingCount = Math.max(1, Math.min(10, Math.ceil((distToStart / (t.warnDist || 280)) * 10)));
      }
    }

    // Apply Smooth Tunnel Darkness + Overhead Roof Beams + Double-Pair Dynamic Lights + Headlights
    if (tunnelDarkness > 0.01 && activeTunnel) {
      // 1. Smooth atmospheric darkness layer
      ctx.fillStyle = `rgba(2, 4, 14, ${tunnelDarkness.toFixed(3)})`;
      ctx.fillRect(0, 0, cw, ch);

      // 2. Tunnel side walls (dark concrete borders on left & right)
      ctx.fillStyle = `rgba(12, 18, 34, ${Math.min(0.96, tunnelDarkness * 1.15).toFixed(3)})`;
      ctx.fillRect(0, 0, roadLeft - 10, ch);
      ctx.fillRect(roadLeft + roadW + 10, 0, cw - (roadLeft + roadW + 10), ch);

      // 3. Overhead Tunnel Roof Beams passing above the road (gives real enclosed tunnel feel)
      const beamSpacing = 54;
      const firstBeamZ = Math.max(activeTunnel.start + 10, Math.floor((camZ - 40) / beamSpacing) * beamSpacing);
      const lastBeamZ = Math.min(activeTunnel.end - 10, camZ + (ch / pxPerMeter) + 40);
      ctx.save();
      ctx.fillStyle = `rgba(30, 41, 59, ${(0.28 * tunnelDarkness).toFixed(3)})`;
      for (let bz = firstBeamZ; bz <= lastBeamZ; bz += beamSpacing) {
        const bPos = worldToScreen(0, bz);
        if (bPos.y < -20 || bPos.y > ch + 20) continue;
        ctx.fillRect(roadLeft - 10, bPos.y - 4, roadW + 20, 8);
      }
      ctx.restore();

      // 4. Clean Double-Pair Wall Lights (2 lights close together -> clean gap -> next pair)
      //    with Dynamic 4-Color Cycling & Subtle Blinking!
      const pairGap = 52;      // Clean spacing between pairs (not overcrowded)
      const inPairOffset = 11; // Distance between the 2 lights inside each pair
      const firstPairIdx = Math.max(0, Math.floor(((camZ - 45) - (activeTunnel.start + 18)) / pairGap));
      const lastPairIdx = Math.floor(((Math.min(activeTunnel.end - 22, camZ + (ch / pxPerMeter) + 45)) - (activeTunnel.start + 18)) / pairGap);

      // Dynamic color shift + smooth soft-pulse neon blink with subtle crisp core
      const colorTick = Math.floor(now / 850);

      ctx.save();
      for (let pIdx = firstPairIdx; pIdx <= lastPairIdx; pIdx++) {
        const baseZ = activeTunnel.start + 18 + pIdx * pairGap;
        if (baseZ < activeTunnel.start + 12 || baseZ + inPairOffset > activeTunnel.end - 12) continue;

        const pairColor = TUNNEL_PALETTE[(pIdx + colorTick) % TUNNEL_PALETTE.length];
        // Smooth alternating sine pulse between 0.30 and 0.96
        const wave = 0.5 + 0.5 * Math.sin(now * 0.0085 + pIdx * Math.PI);
        const blinkIntensity = 0.30 + wave * 0.66;
        const pairLights = [baseZ, baseZ + inPairOffset];

        pairLights.forEach(lz => {
          const lPos = worldToScreen(0, lz);
          if (lPos.y < -40 || lPos.y > ch + 40) return;

          const leftX = roadLeft - 6;
          const rightX = roadLeft + roadW + 6;

          [leftX, rightX].forEach((lx, sideIdx) => {
            const haloRad = 22 + wave * 12;
            const cx = lx + (sideIdx === 0 ? 8 : -8);
            const haloGrad = ctx.createRadialGradient(cx, lPos.y, 1, cx, lPos.y, haloRad);
            haloGrad.addColorStop(0, pairColor);
            haloGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.12)');
            haloGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.globalAlpha = Math.min(0.84, tunnelDarkness * 0.96) * blinkIntensity;
            ctx.fillStyle = haloGrad;
            ctx.beginPath();
            ctx.arc(cx, lPos.y, haloRad, 0, Math.PI * 2);
            ctx.fill();

            // Subtle crisp light core so the wall lamp clearly looks lit without being harsh
            ctx.globalAlpha = Math.min(0.92, (0.38 + wave * 0.54) * Math.min(1, tunnelDarkness * 1.1));
            ctx.fillStyle = '#f8fafc';
            ctx.shadowColor = pairColor;
            ctx.shadowBlur = 7;
            ctx.beginPath();
            ctx.roundRect(lx - 2.2, lPos.y - 4, 4.4, 8, 2);
            ctx.fill();
            ctx.shadowBlur = 0;
          });
        });
      }
      ctx.restore();

      // 4b. Tunnel Item Overhead Spotlights (Sharp Round Light + Crisp Items on Top) & Barricade Wall Beacons
      const itemDarkScale = Math.min(1, tunnelDarkness / 0.82);
      const wallBlinkOn = Math.floor(now / 220) % 2 === 0;

      // Pass 1: Sharp, bright round overhead spotlight circle on the asphalt + crisp Coin/Nitro rendered above darkness
      st.trackItems.forEach(it => {
        if (it.taken || it.smashed) return;
        if (it.type !== 'coin' && it.type !== 'nitro') return;
        const ip = worldToScreen(it.laneX, it.z);
        if (ip.y < -80 || ip.y > ch + 60) return;

        const spotR = it.type === 'nitro' ? 25 : 20;
        ctx.save();
        // Sharp-edged bright circular pool of light (no blurry blend)
        ctx.fillStyle = `rgba(248, 250, 252, ${(0.32 * itemDarkScale).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(ip.x, ip.y, spotR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.45 * itemDarkScale).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Render crisp Coin or Nitro directly on top of the darkness layer inside the spotlight
        ctx.translate(ip.x, ip.y);
        if (it.type === 'coin') {
          const spinW = Math.max(3, Math.abs(Math.cos(now * 0.006 + it.z)) * 10);
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath(); ctx.ellipse(0, 0, spinW, 10, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.beginPath(); ctx.ellipse(0, 0, spinW * 0.55, 6, 0, 0, Math.PI * 2); ctx.fill();
        } else if (it.type === 'nitro') {
          const grad = ctx.createLinearGradient(-8, 0, 8, 0);
          grad.addColorStop(0, '#0284c7'); grad.addColorStop(0.5, '#22d3ee'); grad.addColorStop(1, '#0369a1');
          ctx.fillStyle = grad;
          ctx.beginPath(); ctx.roundRect(-8, -12, 16, 26, 5); ctx.fill();
          ctx.fillStyle = '#cbd5e1'; ctx.fillRect(-4, -17, 8, 5);
          ctx.fillStyle = '#f8fafc'; ctx.fillRect(-5.5, -19, 11, 3);
          ctx.fillStyle = '#fef08a'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('⚡', 0, 2);
        }
        ctx.restore();
      });

      // Pass 2: Road Barricade Wall Beacons in Dark Tunnels
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      st.trackItems.forEach(it => {
        if (it.taken || it.smashed) return;
        const ip = worldToScreen(it.laneX, it.z);
        if (ip.y < -80 || ip.y > ch + 60) return;

        if (it.type === 'wall') {
          // Bright warning beacons + subtle glow on road barricade walls in dark tunnels
          [-22, 22].forEach(ox => {
            const wx = ip.x + ox;
            const wy = ip.y - 10;
            const wRad = wallBlinkOn ? 22 : 11;
            const wGrad = ctx.createRadialGradient(wx, wy, 1, wx, wy, wRad);
            wGrad.addColorStop(0, wallBlinkOn
              ? `rgba(254, 240, 138, ${(0.92 * itemDarkScale).toFixed(3)})`
              : `rgba(251, 146, 60, ${(0.45 * itemDarkScale).toFixed(3)})`);
            wGrad.addColorStop(0.5, wallBlinkOn
              ? `rgba(251, 191, 36, ${(0.42 * itemDarkScale).toFixed(3)})`
              : `rgba(239, 68, 68, ${(0.18 * itemDarkScale).toFixed(3)})`);
            wGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
            ctx.fillStyle = wGrad;
            ctx.beginPath();
            ctx.arc(wx, wy, wRad, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = wallBlinkOn ? '#fef08a' : '#fb923c';
            ctx.beginPath();
            ctx.arc(wx, wy, wallBlinkOn ? 3.5 : 2.2, 0, Math.PI * 2);
            ctx.fill();
          });
        }
      });
      ctx.restore();

      // 5. Focused Bright Headlight Beams + Red Tail Lights (Player, Opponents & Police!)
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const darkScale = Math.min(1, tunnelDarkness / 0.85);

      // 5a. All Racers (Local Player + AI / Online Opponents): Same Headlights + Compact Red Back Lights
      st.racers.forEach(r => {
        if (r.crashed || r.busted) return;
        const rp = worldToScreen(r.laneX, r.dist);
        if (rp.y < -100 || rp.y > ch + 160) return;

        // Forward Headlight Beam (same brightness & reach for player & opponents)
        const beamLen = 230;
        const beamSpread = 52;
        const hlGrad = ctx.createLinearGradient(rp.x, rp.y - 22, rp.x, rp.y - 22 - beamLen);
        hlGrad.addColorStop(0, `rgba(254, 249, 195, ${(0.64 * darkScale).toFixed(3)})`);
        hlGrad.addColorStop(0.5, `rgba(224, 242, 254, ${(0.28 * darkScale).toFixed(3)})`);
        hlGrad.addColorStop(1, 'rgba(254, 249, 195, 0)');

        ctx.fillStyle = hlGrad;
        ctx.beginPath();
        ctx.moveTo(rp.x - 6, rp.y - 22);
        ctx.lineTo(rp.x - beamSpread, rp.y - 22 - beamLen);
        ctx.lineTo(rp.x + beamSpread, rp.y - 22 - beamLen);
        ctx.lineTo(rp.x + 6, rp.y - 22);
        ctx.closePath();
        ctx.fill();

        // Compact Red Tail Light Glow (reduced radius, clean & realistic)
        const tailY = rp.y + 21;
        const tailGlow = ctx.createRadialGradient(rp.x, tailY + 4, 1.5, rp.x, tailY + 7, 22);
        tailGlow.addColorStop(0, `rgba(255, 45, 65, ${(0.62 * darkScale).toFixed(3)})`);
        tailGlow.addColorStop(0.5, `rgba(239, 68, 68, ${(0.22 * darkScale).toFixed(3)})`);
        tailGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = tailGlow;
        ctx.beginPath();
        ctx.ellipse(rp.x, tailY + 7, 14, 20, 0, 0, Math.PI * 2);
        ctx.fill();

        // Crisp Glowing Red Tail Light Bar on Bike Rear
        ctx.fillStyle = `rgba(255, 60, 80, ${(0.92 * darkScale).toFixed(3)})`;
        ctx.shadowColor = '#ff2e4c';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.roundRect(rp.x - 5, tailY - 1.8, 10, 3.2, 1.5);
        ctx.fill();
        ctx.shadowBlur = 0;
      });

      // 5b. Traffic Vehicles: Subtle, Soft Front & Rear Lights (low intensity, easy to spot before crash)
      st.trafficCars.forEach(c => {
        if (c.smashed) return;
        const tp = worldToScreen(c.laneX, c.z);
        if (tp.y < -90 || tp.y > ch + 110) return;

        // Soft Front Headlight Glow
        const tBeamLen = 82;
        const tGrad = ctx.createLinearGradient(tp.x, tp.y - 26, tp.x, tp.y - 26 - tBeamLen);
        tGrad.addColorStop(0, `rgba(254, 249, 195, ${(0.28 * darkScale).toFixed(3)})`);
        tGrad.addColorStop(1, 'rgba(254, 249, 195, 0)');
        ctx.fillStyle = tGrad;
        ctx.beginPath();
        ctx.moveTo(tp.x - 11, tp.y - 26);
        ctx.lineTo(tp.x - 24, tp.y - 26 - tBeamLen);
        ctx.lineTo(tp.x + 24, tp.y - 26 - tBeamLen);
        ctx.lineTo(tp.x + 11, tp.y - 26);
        ctx.closePath();
        ctx.fill();

        // Soft Compact Rear Red Tail Lights
        const tTailY = tp.y + 26;
        const tTailGlow = ctx.createRadialGradient(tp.x, tTailY + 3, 1, tp.x, tTailY + 6, 18);
        tTailGlow.addColorStop(0, `rgba(239, 68, 68, ${(0.34 * darkScale).toFixed(3)})`);
        tTailGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = tTailGlow;
        ctx.beginPath();
        ctx.ellipse(tp.x, tTailY + 6, 15, 14, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(248, 113, 113, ${(0.82 * darkScale).toFixed(3)})`;
        ctx.fillRect(tp.x - 13, tTailY - 1.5, 7, 3);
        ctx.fillRect(tp.x + 6, tTailY - 1.5, 7, 3);
      });

      // 5c. Police Interceptor Cruiser: Dual Headlights + Compact Red Tail Lights + Flashing Siren Glow
      if (st.policeCar.active) {
        const cp = worldToScreen(st.policeCar.laneX, st.policeCar.z);
        if (cp.y > -140 && cp.y < ch + 180) {
          // Dual Police Headlight Beams
          const copBeamLen = 225;
          [-10, 10].forEach(ox => {
            const cGrad = ctx.createLinearGradient(cp.x + ox, cp.y - 30, cp.x + ox, cp.y - 30 - copBeamLen);
            cGrad.addColorStop(0, `rgba(254, 249, 195, ${(0.70 * darkScale).toFixed(3)})`);
            cGrad.addColorStop(0.5, `rgba(191, 219, 254, ${(0.32 * darkScale).toFixed(3)})`);
            cGrad.addColorStop(1, 'rgba(254, 249, 195, 0)');
            ctx.fillStyle = cGrad;
            ctx.beginPath();
            ctx.moveTo(cp.x + ox - 4, cp.y - 30);
            ctx.lineTo(cp.x + ox - 36, cp.y - 30 - copBeamLen);
            ctx.lineTo(cp.x + ox + 36, cp.y - 30 - copBeamLen);
            ctx.lineTo(cp.x + ox + 4, cp.y - 30);
            ctx.closePath();
            ctx.fill();
          });

          // Compact Police Red Tail Lights + Rear Road Glow
          const copTailY = cp.y + 28;
          const copTailGlow = ctx.createRadialGradient(cp.x, copTailY + 5, 2, cp.x, copTailY + 9, 26);
          copTailGlow.addColorStop(0, `rgba(255, 40, 60, ${(0.62 * darkScale).toFixed(3)})`);
          copTailGlow.addColorStop(0.5, `rgba(239, 68, 68, ${(0.22 * darkScale).toFixed(3)})`);
          copTailGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
          ctx.fillStyle = copTailGlow;
          ctx.beginPath();
          ctx.ellipse(cp.x, copTailY + 9, 18, 22, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(255, 50, 70, ${(0.92 * darkScale).toFixed(3)})`;
          ctx.shadowColor = '#ef4444';
          ctx.shadowBlur = 8;
          ctx.fillRect(cp.x - 14, copTailY - 1.8, 9, 3.4);
          ctx.fillRect(cp.x + 5, copTailY - 1.8, 9, 3.4);
          ctx.shadowBlur = 0;

          // Flashing Red & Blue Roof Siren Ambient Spill in Tunnel Darkness
          const flash = Math.floor(now / 120) % 2 === 0;
          const sirenCol = flash ? 'rgba(239, 68, 68,' : 'rgba(59, 130, 246,';
          const sirenX = flash ? cp.x - 12 : cp.x + 12;
          const sGrad = ctx.createRadialGradient(sirenX, cp.y, 4, sirenX, cp.y, 82);
          sGrad.addColorStop(0, `${sirenCol} ${(0.52 * darkScale).toFixed(3)})`);
          sGrad.addColorStop(0.5, `${sirenCol} ${(0.20 * darkScale).toFixed(3)})`);
          sGrad.addColorStop(1, `${sirenCol} 0)`);
          ctx.fillStyle = sGrad;
          ctx.beginPath();
          ctx.arc(sirenX, cp.y, 82, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    ctx.restore();

    // =======================================================================
    // SCREEN-SPACE UPPER-CORNER CELEBRATION SPARKS & CONFETTI (Zero Center Obstruction)
    // =======================================================================
    if (st.finishCelebration && ((st.finishCelebration.cornerConfetti && st.finishCelebration.cornerConfetti.length > 0) || (st.finishCelebration.cornerSparks && st.finishCelebration.cornerSparks.length > 0))) {
      const fcS = st.finishCelebration;
      if (fcS.cornerConfetti) {
        fcS.cornerConfetti.forEach(cc => {
          const alpha = Math.min(0.92, Math.max(0, cc.life / 0.8));
          ctx.save();
          ctx.translate(cc.x, cc.y);
          ctx.rotate(cc.rot);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = cc.color;
          ctx.fillRect(-cc.w * 0.5, -cc.h * 0.5, cc.w, cc.h);
          ctx.restore();
        });
      }
      if (fcS.cornerSparks) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        fcS.cornerSparks.forEach(cs => {
          const alpha = Math.max(0, Math.min(1, cs.life / cs.maxLife));
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = cs.color;
          ctx.lineWidth = cs.size;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(cs.x, cs.y);
          ctx.lineTo(cs.x - cs.vx * 0.045, cs.y - cs.vy * 0.045);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(cs.x, cs.y, cs.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
      }
    }

    // =======================================================================
    // DARK TUNNEL AHEAD — LIVE 10, 9, 8... COUNTDOWN INDICATOR (Top-Center)
    // =======================================================================
    if (st.raceRunning && upcomingTunnel) {
      const boxW = Math.min(cw * 0.82, 260);
      const boxH = 44;
      const bx = (cw - boxW) / 2;
      const by = st.finisherFlash ? 132 : ((st.mode === 'timeattack' || st.mode === 'knockout') ? 136 : 88);
      const pulse = 0.78 + Math.sin(now * 0.015) * 0.22;

      ctx.save();
      ctx.fillStyle = 'rgba(6, 10, 24, 0.90)';
      ctx.strokeStyle = upcomingTunnel.lightColor || '#fbbf24';
      ctx.lineWidth = 2;
      ctx.shadowColor = upcomingTunnel.lightColor || '#fbbf24';
      ctx.shadowBlur = 14 * pulse;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 14);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.font = '900 11px Orbitron, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText('🚇 DARK TUNNEL AHEAD', bx + 14, by + boxH / 2);

      // Countdown pill (10m, 9m, 8m...)
      const pillW = 54;
      const px = bx + boxW - pillW - 8;
      ctx.fillStyle = upcomingTunnel.lightColor || '#fbbf24';
      ctx.beginPath();
      ctx.roundRect(px, by + 7, pillW, boxH - 14, 9);
      ctx.fill();

      ctx.font = '900 13px Orbitron, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#060814';
      ctx.fillText(`${upcomingCount}m`, px + pillW / 2, by + boxH / 2 + 1);
      ctx.restore();
    }

    // =======================================================================
    // CONSTRUCTION AHEAD — LIVE 10, 9, 8... COUNTDOWN INDICATOR (Top-Center)
    // =======================================================================
    if (st.raceRunning && upcomingConstruction) {
      const boxW = Math.min(cw * 0.84, 272);
      const boxH = 44;
      const bx = (cw - boxW) / 2;
      const by = (st.finisherFlash ? 132 : ((st.mode === 'timeattack' || st.mode === 'knockout') ? 136 : 88)) + (upcomingTunnel ? 50 : 0);
      const pulse = 0.78 + Math.sin(now * 0.015) * 0.22;

      ctx.save();
      ctx.fillStyle = 'rgba(24, 16, 6, 0.92)';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 14 * pulse;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 14);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.font = '900 11px Orbitron, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fef3c7';
      const sideTag = upcomingConstruction.side === 'left' ? 'LEFT' : 'RIGHT';
      ctx.fillText(`🚧 CONSTRUCTION (${sideTag})`, bx + 12, by + boxH / 2);

      const pillW = 54;
      const px = bx + boxW - pillW - 8;
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.roundRect(px, by + 7, pillW, boxH - 14, 9);
      ctx.fill();

      ctx.font = '900 13px Orbitron, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#060814';
      ctx.fillText(`${upcomingCzCount}m`, px + pillW / 2, by + boxH / 2 + 1);
      ctx.restore();
    }

    // LEFT-SIDE VERTICAL RACE RADAR + LIVE METER DISTANCE INDICATOR
    if (st.raceRunning && st.localRacer) {
      const rx = 14;
      const ry = Math.max(108, ch * 0.17);
      const rh = Math.min(185, ch * 0.32);

      ctx.save();
      ctx.fillStyle = 'rgba(6, 10, 24, 0.82)';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(rx, ry, 24, rh, 12); ctx.fill(); ctx.stroke();

      if (st.mode !== 'knockout') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(rx + 6, ry + 6, 12, 4);
      }

      if (st.mode === 'timeattack' && st.timeAttack && Array.isArray(st.timeAttack.checkpoints)) {
        st.timeAttack.checkpoints.forEach(cp => {
          const cProg = Math.max(0, Math.min(1, cp.z / BBR.RACE_DISTANCE));
          const cy = ry + rh - 10 - cProg * (rh - 22);
          ctx.fillStyle = cp.passed ? '#34d399' : '#00f5ff';
          ctx.fillRect(rx + 5, cy - 1.5, 14, 3);
        });
        const pProg = Math.max(0, Math.min(1, st.localRacer.dist / BBR.RACE_DISTANCE));
        const py = ry + rh - 10 - pProg * (rh - 22);
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath(); ctx.arc(rx + 12, py, 5, 0, Math.PI * 2); ctx.fill();

        const nextCp = st.timeAttack.checkpoints[st.timeAttack.nextCpIdx];
        const targetZ = nextCp ? nextCp.z : BBR.RACE_DISTANCE;
        const remM = Math.max(0, Math.ceil(targetZ - st.localRacer.dist));
        const badgeLabel = remM >= 1000 ? `${(remM / 1000).toFixed(1)}k` : `${remM}m`;
        const badgeY = ry + rh + 8;
        ctx.fillStyle = 'rgba(6, 10, 24, 0.88)';
        ctx.strokeStyle = nextCp ? 'rgba(0, 245, 255, 0.72)' : 'rgba(251, 191, 36, 0.80)';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.roundRect(rx - 6, badgeY, 44, 22, 8); ctx.fill(); ctx.stroke();

        ctx.font = '800 10px Orbitron, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = nextCp ? '#22d3ee' : '#fbbf24';
        ctx.fillText(badgeLabel, rx + 16, badgeY + 11.5);
      } else if (st.mode === 'knockout') {
        const alive = st.racers.filter(r => !r.eliminated && !r.busted);
        const sortedAlive = [...alive].sort((a, b) => b.dist - a.dist);
        const minD = sortedAlive.length > 0 ? sortedAlive[sortedAlive.length - 1].dist : 0;
        const maxD = sortedAlive.length > 0 ? sortedAlive[0].dist : 1;
        const span = Math.max(120, maxD - minD);
        const topPad = 14;
        const botPad = 14;
        const usableH = Math.max(20, rh - topPad - botPad);

        // Subtle top/mid/bottom reference ticks
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(rx + 6, ry + topPad); ctx.lineTo(rx + 18, ry + topPad);
        ctx.moveTo(rx + 8, ry + rh * 0.5); ctx.lineTo(rx + 16, ry + rh * 0.5);
        ctx.moveTo(rx + 6, ry + rh - botPad); ctx.lineTo(rx + 18, ry + rh - botPad);
        ctx.stroke();

        // Compute Y positions & gentle X stagger when two dots are very close (never hide a rider!)
        const lastAliveId = sortedAlive.length > 1 ? sortedAlive[sortedAlive.length - 1].id : null;
        const positioned = sortedAlive.map(r => {
          const relProg = sortedAlive.length <= 1 ? 0.5 : Math.max(0, Math.min(1, (r.dist - minD) / span));
          return { r, dy: (ry + rh - botPad) - relProg * usableH, dx: rx + 12 };
        });
        for (let i = 1; i < positioned.length; i++) {
          if (Math.abs(positioned[i].dy - positioned[i - 1].dy) < 9) {
            positioned[i - 1].dx = rx + 9;
            positioned[i].dx = rx + 15;
          }
        }

        // Draw opponents first, then local player on top for crisp visibility
        const drawList = [...positioned].sort((a, b) => (a.r.isLocal ? 1 : 0) - (b.r.isLocal ? 1 : 0));
        drawList.forEach(({ r, dx, dy }) => {
          const isLast = r.id === lastAliveId;
          if (isLast) {
            const pulse = 0.7 + 0.3 * Math.sin(now * 0.012);
            ctx.strokeStyle = `rgba(244, 63, 94, ${pulse.toFixed(2)})`;
            ctx.lineWidth = 2.0;
            ctx.beginPath(); ctx.arc(dx, dy, (r.isLocal ? 7.0 : 5.8), 0, Math.PI * 2); ctx.stroke();
          }
          ctx.fillStyle = r.isLocal ? '#fbbf24' : (isLast ? '#f43f5e' : '#38bdf8');
          ctx.beginPath(); ctx.arc(dx, dy, r.isLocal ? 5.0 : 3.8, 0, Math.PI * 2); ctx.fill();
        });

        const myIdx = sortedAlive.findIndex(r => r.isLocal);
        let gapMeters = 0;
        if (myIdx >= 0 && sortedAlive.length > 1) {
          if (myIdx === sortedAlive.length - 1) {
            gapMeters = -Math.round(sortedAlive[myIdx - 1].dist - st.localRacer.dist);
          } else {
            gapMeters = Math.round(st.localRacer.dist - sortedAlive[sortedAlive.length - 1].dist);
          }
        }
        const badgeLabel = (st.localRacer.eliminated || st.localRacer.busted)
          ? 'OUT'
          : (gapMeters >= 0 ? `+${gapMeters}m` : `${gapMeters}m`);
        const isSafe = !st.localRacer.eliminated && !st.localRacer.busted && gapMeters >= 0;
        const badgeY = ry + rh + 8;
        ctx.fillStyle = 'rgba(6, 10, 24, 0.88)';
        ctx.strokeStyle = isSafe ? 'rgba(52, 211, 153, 0.75)' : 'rgba(244, 63, 94, 0.85)';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.roundRect(rx - 6, badgeY, 44, 22, 8); ctx.fill(); ctx.stroke();

        ctx.font = '800 10px Orbitron, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = isSafe ? '#34d399' : '#fb7185';
        ctx.fillText(badgeLabel, rx + 16, badgeY + 11.5);
      } else {
        st.racers.forEach(r => {
          const prog = Math.max(0, Math.min(1, r.dist / BBR.RACE_DISTANCE));
          const dy = ry + rh - 10 - prog * (rh - 22);
          ctx.fillStyle = r.busted ? '#ef4444' : (r.isLocal ? '#fbbf24' : '#38bdf8');
          ctx.beginPath(); ctx.arc(rx + 12, dy, r.isLocal ? 5 : 3.5, 0, Math.PI * 2); ctx.fill();
        });

        const sorted = [...st.racers].sort((a, b) => {
          if (a.finished && b.finished) return a.finishTime - b.finishTime;
          if (a.finished) return -1;
          if (b.finished) return 1;
          return b.dist - a.dist;
        });
        const myRank = sorted.findIndex(r => r.isLocal);
        let gapMeters = 0;
        if (myRank === 0 && sorted.length > 1) gapMeters = Math.round(st.localRacer.dist - sorted[1].dist);
        else if (myRank > 0) gapMeters = -Math.round(sorted[0].dist - st.localRacer.dist);

        const gapLabel = gapMeters >= 0 ? `+${gapMeters}m` : `${gapMeters}m`;
        const badgeY = ry + rh + 8;
        ctx.fillStyle = 'rgba(6, 10, 24, 0.88)';
        ctx.strokeStyle = gapMeters >= 0 ? 'rgba(52, 211, 153, 0.7)' : 'rgba(251, 113, 133, 0.75)';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.roundRect(rx - 6, badgeY, 44, 22, 8); ctx.fill(); ctx.stroke();

        ctx.font = '800 10px Orbitron, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = gapMeters >= 0 ? '#34d399' : '#fb7185';
        ctx.fillText(gapLabel, rx + 16, badgeY + 11.5);
      }
      ctx.restore();
    }
  };

  BBR.renderShowroomStage = function (targetCtx, w, h, bikeId, skinId, angleRad, revTimer, now) {
    targetCtx.clearRect(0, 0, w, h);

    // Showroom spotlight backdrop
    const bgGrad = targetCtx.createRadialGradient(w * 0.5, h * 0.52, 8, w * 0.5, h * 0.52, w * 0.65);
    bgGrad.addColorStop(0, 'rgba(30, 41, 82, 0.92)');
    bgGrad.addColorStop(0.6, 'rgba(10, 15, 36, 0.96)');
    bgGrad.addColorStop(1, '#050814');
    targetCtx.fillStyle = bgGrad;
    targetCtx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.56;
    const colors = BBR.getEffectiveBikeColors(bikeId, skinId || 'stock');

    // Glowing Neon Turntable Pedestal
    targetCtx.save();
    targetCtx.translate(cx, cy + 8);

    // Outer glow ring
    targetCtx.strokeStyle = colors.prism ? `hsl(${(now * 0.12) % 360}, 95%, 62%)` : colors.primary;
    targetCtx.shadowColor = colors.primary;
    targetCtx.shadowBlur = 18;
    targetCtx.lineWidth = 2.5;
    targetCtx.beginPath();
    targetCtx.ellipse(0, 0, 76, 26, 0, 0, Math.PI * 2);
    targetCtx.stroke();

    // Inner metallic disc
    targetCtx.shadowBlur = 0;
    targetCtx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    targetCtx.beginPath();
    targetCtx.ellipse(0, 0, 72, 23, 0, 0, Math.PI * 2);
    targetCtx.fill();

    // Rotating tick marks on turntable
    targetCtx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    targetCtx.lineWidth = 1.5;
    for (let i = 0; i < 12; i++) {
      const a = angleRad + (i * Math.PI) / 6;
      const x1 = Math.cos(a) * 58;
      const y1 = Math.sin(a) * 18;
      const x2 = Math.cos(a) * 70;
      const y2 = Math.sin(a) * 22;
      targetCtx.beginPath();
      targetCtx.moveTo(x1, y1);
      targetCtx.lineTo(x2, y2);
      targetCtx.stroke();
    }
    targetCtx.restore();

    // Draw the 360° rotatable Superbike on the pedestal
    targetCtx.save();
    const shake = revTimer > 0 ? (Math.random() - 0.5) * 3.2 : 0;
    targetCtx.translate(cx + shake, cy - 2 + shake * 0.5);
    targetCtx.rotate(angleRad);

    BBR.drawSuperbike(targetCtx, 0, 0, {
      bike: bikeId,
      skin: skinId || 'stock',
      speed: revTimer > 0 ? 85 : 0,
      nitroActive: revTimer > 0.35,
      crashed: false,
      busted: false,
      invincibleTimer: 0,
      shieldTimer: 0,
      empRingTimer: 0,
      attackTimer: 0,
      isLocal: true
    }, now, 1.58, false);

    targetCtx.restore();
  };

  // =========================================================================
  // HOME SCREEN SIDE-VIEW SUPERBIKE SHOWCASE (All 10 Distinct Bike Profiles)
  // =========================================================================
  BBR.renderBikeSideView = function (targetCtx, w, h, bikeId, skinId, now) {
    targetCtx.clearRect(0, 0, w, h);

    const style = BBR.BIKE_STYLES.find(b => b.id === bikeId) || BBR.BIKE_STYLES[0];
    const colors = BBR.getEffectiveBikeColors(bikeId, skinId || 'stock');
    const activePrimary = colors.prism ? `hsl(${(now * 0.12) % 360}, 90%, 56%)` : colors.primary;
    const activeAccent = colors.prism ? `hsl(${((now * 0.12) + 120) % 360}, 95%, 62%)` : colors.accent;
    const activeGlow = colors.prism ? `hsl(${(now * 0.12) % 360}, 95%, 60%)` : colors.glow;

    // 1. Sleek Showroom Spotlight Backdrop
    const bg = targetCtx.createRadialGradient(w * 0.56, h * 0.54, 12, w * 0.56, h * 0.54, w * 0.65);
    bg.addColorStop(0, 'rgba(30, 41, 82, 0.88)');
    bg.addColorStop(0.65, 'rgba(10, 15, 36, 0.96)');
    bg.addColorStop(1, '#040713');
    targetCtx.fillStyle = bg;
    targetCtx.fillRect(0, 0, w, h);

    // Subtle speed-grid floor lines
    const floorY = h * 0.80;
    targetCtx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    targetCtx.lineWidth = 1;
    targetCtx.beginPath();
    targetCtx.moveTo(0, floorY); targetCtx.lineTo(w, floorY);
    targetCtx.stroke();

    // Bike placement center (slightly right so top-left title never overlaps)
    const cx = w * 0.54;
    const hoverBob = bikeId === 'novawing' ? Math.sin(now * 0.004) * 3.5 : Math.sin(now * 0.003) * 0.8;
    const cy = floorY - 26 + hoverBob;
    const sc = Math.min(w / 320, h / 145) * 1.08;

    targetCtx.save();
    // Floor neon underglow shadow
    const shGrad = targetCtx.createRadialGradient(cx, floorY, 6, cx, floorY, 95 * sc);
    shGrad.addColorStop(0, activeGlow);
    shGrad.addColorStop(0.55, 'rgba(0,0,0,0.45)');
    shGrad.addColorStop(1, 'rgba(0,0,0,0)');
    targetCtx.globalAlpha = 0.55;
    targetCtx.fillStyle = shGrad;
    targetCtx.beginPath();
    targetCtx.ellipse(cx, floorY, 92 * sc, 11 * sc, 0, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.restore();

    targetCtx.save();
    targetCtx.translate(cx, cy);
    targetCtx.scale(sc, sc);

    const isChopper = bikeId === 'inferno';
    const isHubless = bikeId === 'valkyrie' || bikeId === 'novawing';
    const rearX = isChopper ? -66 : -60;
    const frontX = isChopper ? 74 : 62;
    const wheelY = 14;
    const rearR = (bikeId === 'phantom' || bikeId === 'inferno' || bikeId === 'apex') ? 24 : 22;
    const frontR = 21;

    // Helper: Draw Side-View Wheel
    function drawWheel(wx, wy, rad) {
      targetCtx.save();
      targetCtx.translate(wx, wy);
      // Tire
      targetCtx.fillStyle = '#090d16';
      targetCtx.beginPath(); targetCtx.arc(0, 0, rad, 0, Math.PI * 2); targetCtx.fill();
      targetCtx.strokeStyle = '#1e293b'; targetCtx.lineWidth = 3;
      targetCtx.stroke();
      // Rim glow ring
      targetCtx.strokeStyle = isHubless ? activeGlow : activeAccent;
      targetCtx.lineWidth = isHubless ? 3.2 : 2.2;
      if (isHubless) { targetCtx.shadowColor = activeGlow; targetCtx.shadowBlur = 10; }
      targetCtx.beginPath(); targetCtx.arc(0, 0, rad - 6.5, 0, Math.PI * 2); targetCtx.stroke();
      targetCtx.shadowBlur = 0;

      if (!isHubless) {
        // Rotating alloy spokes
        targetCtx.strokeStyle = '#94a3b8';
        targetCtx.lineWidth = 2;
        const rot = now * 0.0025;
        for (let i = 0; i < 5; i++) {
          const a = rot + (i * Math.PI * 2) / 5;
          targetCtx.beginPath();
          targetCtx.moveTo(0, 0);
          targetCtx.lineTo(Math.cos(a) * (rad - 7), Math.sin(a) * (rad - 7));
          targetCtx.stroke();
        }
        // Brake disc & hub
        targetCtx.fillStyle = '#cbd5e1';
        targetCtx.beginPath(); targetCtx.arc(0, 0, 5.5, 0, Math.PI * 2); targetCtx.fill();
      } else {
        // Hollow futuristic hubless center
        targetCtx.fillStyle = '#050816';
        targetCtx.beginPath(); targetCtx.arc(0, 0, rad - 9, 0, Math.PI * 2); targetCtx.fill();
      }
      targetCtx.restore();
    }

    // Forward Headlight Cone
    const hlGrad = targetCtx.createLinearGradient(frontX + 4, -14, frontX + 95, -2);
    hlGrad.addColorStop(0, bikeId === 'frostbite' ? 'rgba(186, 230, 253, 0.55)' : 'rgba(254, 249, 195, 0.48)');
    hlGrad.addColorStop(1, 'rgba(254, 249, 195, 0)');
    targetCtx.fillStyle = hlGrad;
    targetCtx.beginPath();
    targetCtx.moveTo(frontX + 2, -16);
    targetCtx.lineTo(frontX + 95, -34);
    targetCtx.lineTo(frontX + 95, 18);
    targetCtx.lineTo(frontX + 2, -6);
    targetCtx.closePath();
    targetCtx.fill();

    // Swingarm & Rear Suspension
    targetCtx.strokeStyle = '#475569'; targetCtx.lineWidth = 6; targetCtx.lineCap = 'round';
    targetCtx.beginPath(); targetCtx.moveTo(rearX, wheelY); targetCtx.lineTo(-12, 8); targetCtx.stroke();

    // Engine Block & Mechanical Frame
    targetCtx.fillStyle = '#1e293b';
    targetCtx.beginPath(); targetCtx.roundRect(-24, -10, 48, 28, 6); targetCtx.fill();
    targetCtx.fillStyle = '#475569';
    targetCtx.fillRect(-16, -4, 32, 16);
    if (bikeId === 'venom' || bikeId === 'inferno') {
      // Exposed Trellis / V-Twin pipes
      targetCtx.strokeStyle = bikeId === 'inferno' ? '#e2e8f0' : activeAccent;
      targetCtx.lineWidth = 3;
      targetCtx.beginPath();
      targetCtx.moveTo(-18, -14); targetCtx.lineTo(18, 12);
      targetCtx.moveTo(-18, 10); targetCtx.lineTo(18, -12);
      targetCtx.stroke();
    }

    // Exhaust Pipe + Idle Glow
    targetCtx.fillStyle = (bikeId === 'solar' || bikeId === 'inferno') ? '#e2e8f0' : '#334155';
    targetCtx.beginPath();
    targetCtx.moveTo(-10, 14);
    targetCtx.lineTo(rearX - 14, bikeId === 'valkyrie' || bikeId === 'novawing' ? -4 : 6);
    targetCtx.lineTo(rearX - 10, bikeId === 'valkyrie' || bikeId === 'novawing' ? 4 : 15);
    targetCtx.lineTo(-6, 20);
    targetCtx.closePath();
    targetCtx.fill();
    // Subtle exhaust tip glow
    targetCtx.fillStyle = bikeId === 'frostbite' ? '#38bdf8' : (bikeId === 'novawing' ? '#fbbf24' : activeAccent);
    targetCtx.beginPath();
    targetCtx.arc(rearX - 13, bikeId === 'valkyrie' || bikeId === 'novawing' ? 0 : 10, 3.5, 0, Math.PI * 2);
    targetCtx.fill();

    // Front Fork
    targetCtx.strokeStyle = (bikeId === 'solar' || bikeId === 'inferno') ? '#e2e8f0' : '#94a3b8';
    targetCtx.lineWidth = isChopper ? 5.5 : 4.5;
    targetCtx.beginPath();
    targetCtx.moveTo(frontX, wheelY);
    targetCtx.lineTo(isChopper ? 34 : 38, -26);
    targetCtx.stroke();

    // Wheels
    drawWheel(rearX, wheelY, rearR);
    drawWheel(frontX, wheelY, frontR);

    // Main Side-View Fairing / Tank / Tail (Distinct Silhouette per Bike!)
    targetCtx.shadowColor = activePrimary; targetCtx.shadowBlur = 12;
    targetCtx.fillStyle = activePrimary;
    targetCtx.beginPath();
    if (bikeId === 'solar') {
      // Classic Cafe Racer Teardrop Tank & Rounded Rear Cowl
      targetCtx.moveTo(-72, -12);
      targetCtx.quadraticCurveTo(-52, -26, -34, -12);
      targetCtx.lineTo(-6, -12);
      targetCtx.quadraticCurveTo(18, -32, 42, -16);
      targetCtx.lineTo(36, 4);
      targetCtx.lineTo(-56, 2);
    } else if (bikeId === 'novawing') {
      // Futuristic Aero Space-Jet Hyperbike
      targetCtx.moveTo(-78, -16);
      targetCtx.lineTo(-36, -12);
      targetCtx.lineTo(4, -28);
      targetCtx.lineTo(54, -22);
      targetCtx.lineTo(78, -6);
      targetCtx.lineTo(46, 8);
      targetCtx.lineTo(-62, 4);
    } else if (bikeId === 'frostbite') {
      // Sharp Crystalline Armored Profile
      targetCtx.moveTo(-76, -22);
      targetCtx.lineTo(-44, -10);
      targetCtx.lineTo(-10, -26);
      targetCtx.lineTo(38, -24);
      targetCtx.lineTo(74, -8);
      targetCtx.lineTo(48, 10);
      targetCtx.lineTo(-58, 4);
    } else if (bikeId === 'apex') {
      // Heavy Armored Boss Beast
      targetCtx.moveTo(-78, -24);
      targetCtx.lineTo(-42, -10);
      targetCtx.lineTo(-6, -30);
      targetCtx.lineTo(42, -24);
      targetCtx.lineTo(74, -6);
      targetCtx.lineTo(46, 12);
      targetCtx.lineTo(-60, 6);
    } else {
      // Sleek Sportbike / Interceptor Profile
      targetCtx.moveTo(-74, -20);
      targetCtx.lineTo(-38, -10);
      targetCtx.lineTo(-8, -26);
      targetCtx.lineTo(36, -24);
      targetCtx.lineTo(68, -8);
      targetCtx.lineTo(44, 10);
      targetCtx.lineTo(-56, 4);
    }
    targetCtx.closePath();
    targetCtx.fill();
    targetCtx.shadowBlur = 0;

    // Accent Racing Stripe / Side Aero Trim
    targetCtx.fillStyle = activeAccent;
    targetCtx.beginPath();
    targetCtx.moveTo(-54, -12);
    targetCtx.lineTo(44, -16);
    targetCtx.lineTo(58, -6);
    targetCtx.lineTo(-44, -4);
    targetCtx.closePath();
    targetCtx.fill();

    // Signature Bike Details
    if (bikeId === 'novawing') {
      // Swept Solar-Gold Aero Wing + Violet Glow Edge
      targetCtx.fillStyle = activeAccent;
      targetCtx.shadowColor = '#a855f7'; targetCtx.shadowBlur = 12;
      targetCtx.beginPath();
      targetCtx.moveTo(-36, -8); targetCtx.lineTo(-76, -26); targetCtx.lineTo(-58, -4); targetCtx.lineTo(-14, 0);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.shadowBlur = 0;
    } else if (bikeId === 'frostbite') {
      // Crystalline Ice Fins & Glowing Frost Core
      targetCtx.fillStyle = '#e0f2fe';
      targetCtx.shadowColor = '#38bdf8'; targetCtx.shadowBlur = 10;
      targetCtx.beginPath();
      targetCtx.moveTo(-22, -8); targetCtx.lineTo(-48, -22); targetCtx.lineTo(-32, -4); targetCtx.closePath();
      targetCtx.fill();
      targetCtx.beginPath(); targetCtx.arc(10, -10, 5, 0, Math.PI * 2); targetCtx.fill();
      targetCtx.shadowBlur = 0;
    } else if (bikeId === 'apex') {
      // Rear Boss Spoiler & Forward Demon Horn
      targetCtx.fillStyle = activeAccent;
      targetCtx.fillRect(-84, -32, 22, 5);
      targetCtx.beginPath();
      targetCtx.moveTo(46, -22); targetCtx.lineTo(74, -32); targetCtx.lineTo(58, -14); targetCtx.closePath();
      targetCtx.fill();
    } else if (bikeId === 'valkyrie') {
      // Swept Jet Wing Fin
      targetCtx.fillStyle = activeGlow;
      targetCtx.beginPath();
      targetCtx.moveTo(-26, -6); targetCtx.lineTo(-66, -24); targetCtx.lineTo(-46, -2); targetCtx.closePath();
      targetCtx.fill();
    }

    // Rider Seat & Tinted Windshield
    targetCtx.fillStyle = '#0f172a';
    targetCtx.beginPath(); targetCtx.roundRect(-42, -16, 28, 7, 3); targetCtx.fill();
    targetCtx.fillStyle = 'rgba(56, 189, 248, 0.72)';
    targetCtx.beginPath();
    targetCtx.moveTo(26, -24); targetCtx.lineTo(44, -36); targetCtx.lineTo(54, -22); targetCtx.closePath();
    targetCtx.fill();

    // Headlight Lens & Tail Light
    targetCtx.fillStyle = bikeId === 'frostbite' ? '#e0f2fe' : '#fef08a';
    targetCtx.beginPath(); targetCtx.ellipse(frontX + 2, -11, 5, 3, -0.3, 0, Math.PI * 2); targetCtx.fill();
    targetCtx.fillStyle = '#ff2e4c';
    targetCtx.beginPath(); targetCtx.ellipse(-72, -16, 4, 2.5, 0.2, 0, Math.PI * 2); targetCtx.fill();

    targetCtx.restore();
  };
})(window.BBR = window.BBR || {});
