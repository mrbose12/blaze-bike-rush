(function (BBR) {
  'use strict';

  const s3d = {
    initialized: false,
    failed: false,
    renderer: null,
    scene: null,
    camera: null,
    pedestalGroup: null,
    bikeContainer: null,
    bikeGroup: null,
    rimRingMat: null,
    primaryMat: null,
    accentMat: null,
    glowMat: null,
    flameMat: null,
    coreMat: null,
    staticMats: null,
    flameMeshes: [],
    spinningParts: [],
    pulseParts: [],
    builtKey: '',
    yaw: 0.62,
    pitch: 0.25,
    velYaw: 0.0045,
    dragging: false,
    lastX: 0,
    lastY: 0,
    lastW: 0,
    lastH: 0,
    contextLost: false,
    contextBound: false
  };

  function getUpgrades() {
    const u = (BBR.saveData && BBR.saveData.upgrades) ? BBR.saveData.upgrades : {};
    return {
      speed: u.speed || 1,
      nitro: u.nitro || 1,
      kick: u.kick || 1
    };
  }

  function init3D(canvas) {
    if (s3d.initialized) return true;
    if (s3d.failed || typeof window.THREE === 'undefined') {
      s3d.failed = true;
      return false;
    }
    try {
      const THREE = window.THREE;
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.22;

      const scene = new THREE.Scene();

      const camera = new THREE.PerspectiveCamera(36, 2, 0.1, 100);
      camera.position.set(0, 1.45, 4.5);
      camera.lookAt(0, 0.55, 0);

      // Studio Showroom Lighting
      scene.add(new THREE.AmbientLight(0xc2d0ff, 0.8));

      const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
      keyLight.position.set(4, 7, 5);
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x00f5ff, 1.15);
      rimLight.position.set(-5, 4, -4);
      scene.add(rimLight);

      const warmFill = new THREE.PointLight(0xff7b39, 1.25, 14);
      warmFill.position.set(3.2, 1.9, -3.2);
      scene.add(warmFill);

      // Turntable Pedestal Group
      const pedestalGroup = new THREE.Group();
      scene.add(pedestalGroup);

      const baseMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.85, 2.02, 0.16, 48),
        new THREE.MeshStandardMaterial({ color: 0x0b1224, metalness: 0.85, roughness: 0.25 })
      );
      baseMesh.position.y = -0.08;
      pedestalGroup.add(baseMesh);

      const rimRingMat = new THREE.MeshBasicMaterial({ color: 0x00f5ff });
      const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.032, 12, 64), rimRingMat);
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.position.y = 0.01;
      pedestalGroup.add(ringMesh);

      // Shared Dynamic Materials (updated live by Paint Shop)
      s3d.primaryMat = new THREE.MeshStandardMaterial({ color: 0xff3b5c, metalness: 0.74, roughness: 0.22 });
      s3d.accentMat = new THREE.MeshStandardMaterial({ color: 0xff8c00, metalness: 0.68, roughness: 0.26 });
      s3d.glowMat = new THREE.MeshBasicMaterial({ color: 0x00f5ff, transparent: true, opacity: 0.58 });
      s3d.flameMat = new THREE.MeshBasicMaterial({ color: 0x00f5ff, transparent: true, opacity: 0.92 });
      s3d.coreMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

      s3d.staticMats = {
        darkMetal: new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.86, roughness: 0.30 }),
        carbon: new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.55, roughness: 0.42 }),
        chrome: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.96, roughness: 0.12 }),
        copper: new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.88, roughness: 0.25 }),
        tire: new THREE.MeshStandardMaterial({ color: 0x090d14, metalness: 0.10, roughness: 0.88 }),
        glass: new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.92, roughness: 0.08, transparent: true, opacity: 0.52 }),
        darkGlass: new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.95, roughness: 0.06, transparent: true, opacity: 0.78 }),
        seat: new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.12, roughness: 0.88 }),
        headlight: new THREE.MeshBasicMaterial({ color: 0xfef08a }),
        taillight: new THREE.MeshBasicMaterial({ color: 0xff2e4c }),
        nitroCyan: new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
        spikeRed: new THREE.MeshBasicMaterial({ color: 0xf43f5e }),
        iceMat: new THREE.MeshStandardMaterial({ color: 0xe0f2fe, metalness: 0.35, roughness: 0.12, transparent: true, opacity: 0.88 }),
        cryoGlow: new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
        violetGlow: new THREE.MeshBasicMaterial({ color: 0xa855f7 }),
        goldMat: new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.88, roughness: 0.18 }),
        novaCanopy: new THREE.MeshStandardMaterial({ color: 0xa855f7, metalness: 0.9, roughness: 0.08, transparent: true, opacity: 0.65 })
      };

      const bikeContainer = new THREE.Group();
      pedestalGroup.add(bikeContainer);

      s3d.renderer = renderer;
      s3d.scene = scene;
      s3d.camera = camera;
      s3d.pedestalGroup = pedestalGroup;
      s3d.bikeContainer = bikeContainer;
      s3d.rimRingMat = rimRingMat;
      if (!s3d.contextBound && canvas && canvas.addEventListener) {
        s3d.contextBound = true;
        canvas.addEventListener('webglcontextlost', e => {
          e.preventDefault();
          s3d.contextLost = true;
        }, false);
        canvas.addEventListener('webglcontextrestored', () => {
          s3d.contextLost = false;
          s3d.lastW = 0;
          s3d.lastH = 0;
          s3d.builtKey = '';
        }, false);
      }
      s3d.initialized = true;
      return true;
    } catch (e) {
      s3d.failed = true;
      return false;
    }
  }

  // =========================================================================
  // REUSABLE 3D COMPONENT HELPERS
  // =========================================================================
  function makeWheel(THREE, opts) {
    const { x, radius, tube, spokes = 5, hubless = false, discAero = false, rimMat = s3d.accentMat } = opts;
    const m = s3d.staticMats;
    const wg = new THREE.Group();
    wg.position.set(x, radius, 0);

    const tire = new THREE.Mesh(new THREE.TorusGeometry(radius - tube * 0.35, tube, 16, 36), m.tire);
    wg.add(tire);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius - tube * 1.12, tube * 0.28, 10, 32), hubless ? s3d.glowMat : rimMat);
    wg.add(rim);

    if (hubless) {
      const innerRing = new THREE.Mesh(new THREE.TorusGeometry(radius - tube * 1.45, 0.025, 8, 32), s3d.accentMat);
      wg.add(innerRing);
    } else if (discAero) {
      const discPlate = new THREE.Mesh(new THREE.CylinderGeometry(radius - tube * 1.15, radius - tube * 1.15, 0.05, 24), m.carbon);
      discPlate.rotation.x = Math.PI / 2;
      wg.add(discPlate);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 16), m.chrome);
      hub.rotation.x = Math.PI / 2;
      wg.add(hub);
    } else {
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.18, 16), m.chrome);
      hub.rotation.x = Math.PI / 2;
      wg.add(hub);

      const brakeDisc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, 0.024, 24), m.chrome);
      brakeDisc.rotation.x = Math.PI / 2;
      brakeDisc.position.z = tube * 0.55;
      wg.add(brakeDisc);

      for (let i = 0; i < spokes; i++) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.03, (radius - tube) * 1.82, 0.026), m.darkMetal);
        sp.rotation.z = (i * Math.PI) / spokes;
        wg.add(sp);
      }
    }
    return wg;
  }

  function addExhaustWithFlame(THREE, group, x, y, z, len, rotZ, radiusTop, radiusBot, pipeMat) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBot, len, 12), pipeMat || s3d.staticMats.chrome);
    pipe.rotation.z = rotZ;
    pipe.position.set(x, y, z);
    group.add(pipe);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(radiusTop * 1.65, 0.50, 10), s3d.flameMat);
    flame.rotation.z = rotZ + Math.PI;
    const offsetDist = len * 0.5 + 0.24;
    flame.position.set(
      x - Math.sin(rotZ) * offsetDist,
      y + Math.cos(rotZ) * offsetDist,
      z
    );
    flame.visible = false;
    group.add(flame);
    s3d.flameMeshes.push(flame);
  }

  function addForks(THREE, group, x, y, len, rotZ, spreadZ, mat) {
    const forkL = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, len, 12), mat || s3d.staticMats.chrome);
    forkL.position.set(x, y, spreadZ);
    forkL.rotation.z = rotZ;
    group.add(forkL);
    const forkR = forkL.clone();
    forkR.position.z = -spreadZ;
    group.add(forkR);
  }

  function addSwingarm(THREE, group, x, y, len, spreadZ, mat) {
    const swL = new THREE.Mesh(new THREE.BoxGeometry(len, 0.075, 0.05), mat || s3d.staticMats.chrome);
    swL.position.set(x, y, spreadZ);
    group.add(swL);
    const swR = swL.clone();
    swR.position.z = -spreadZ;
    group.add(swR);
  }

  function addUnderglow(THREE, group, w, d) {
    const ug = new THREE.Mesh(new THREE.PlaneGeometry(w, d), s3d.glowMat);
    ug.rotation.x = -Math.PI / 2;
    ug.position.y = 0.024;
    group.add(ug);
  }

  // =========================================================================
  // 8 DISTINCT PROCEDURAL 3D BIKE DESIGNS
  // =========================================================================

  // 1. CRIMSON FURY — Clean Classic Track Superbike (Standard Sporty)
  function buildCrimson(THREE, g) {
    const m = s3d.staticMats;
    g.add(makeWheel(THREE, { x: 0.94, radius: 0.41, tube: 0.105, spokes: 5 }));
    g.add(makeWheel(THREE, { x: -0.90, radius: 0.43, tube: 0.13, spokes: 5 }));

    const eng = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.40, 0.32), m.darkMetal);
    eng.position.set(-0.02, 0.50, 0);
    g.add(eng);

    addSwingarm(THREE, g, -0.50, 0.43, 0.82, 0.16, m.chrome);
    addForks(THREE, g, 0.75, 0.76, 0.82, 0.42, 0.12, m.chrome);

    // Clean full sport fairing
    const fairing = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.42, 0.40), s3d.primaryMat);
    fairing.position.set(0.18, 0.70, 0);
    fairing.rotation.z = -0.05;
    g.add(fairing);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.58, 6), s3d.primaryMat);
    nose.rotation.z = -Math.PI / 2 - 0.18;
    nose.scale.set(0.84, 1, 0.72);
    nose.position.set(0.90, 0.83, 0);
    g.add(nose);

    const tank = new THREE.Mesh(new THREE.SphereGeometry(0.27, 20, 16), s3d.accentMat);
    tank.scale.set(1.42, 0.70, 0.86);
    tank.position.set(0.18, 0.96, 0);
    g.add(tank);

    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.035, 0.26), m.glass);
    shield.position.set(0.73, 1.10, 0);
    shield.rotation.z = 0.68;
    g.add(shield);

    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.68, 10), m.chrome);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(0.54, 1.05, 0);
    g.add(bar);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.11, 0.26), m.seat);
    seat.position.set(-0.30, 0.86, 0);
    seat.rotation.z = 0.08;
    g.add(seat);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.16, 0.24), s3d.primaryMat);
    tail.position.set(-0.76, 0.95, 0);
    tail.rotation.z = 0.24;
    g.add(tail);

    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.09), m.headlight);
    hlL.position.set(1.04, 0.84, 0.09);
    g.add(hlL);
    const hlR = hlL.clone(); hlR.position.z = -0.09; g.add(hlR);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.16), m.taillight);
    tl.position.set(-1.08, 1.02, 0);
    g.add(tl);

    addExhaustWithFlame(THREE, g, -0.84, 0.56, 0.22, 0.62, Math.PI / 2 - 0.18, 0.04, 0.052, m.chrome);
    addExhaustWithFlame(THREE, g, -0.84, 0.56, -0.22, 0.62, Math.PI / 2 - 0.18, 0.04, 0.052, m.chrome);
  }

  // 2. CYBER PULSE — Clean Low-Slung Modern Aero Sportbike (Standard Sporty)
  function buildCyber(THREE, g) {
    const m = s3d.staticMats;
    g.add(makeWheel(THREE, { x: 0.98, radius: 0.40, tube: 0.10, discAero: true }));
    g.add(makeWheel(THREE, { x: -0.94, radius: 0.41, tube: 0.125, discAero: true }));

    addSwingarm(THREE, g, -0.52, 0.41, 0.84, 0.15, m.darkMetal);
    addForks(THREE, g, 0.80, 0.72, 0.76, 0.52, 0.12, m.darkMetal);

    // Sleek low-slung streamlined sport body
    const shell = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.34, 0.44), s3d.primaryMat);
    shell.position.set(0.08, 0.68, 0);
    shell.rotation.z = -0.04;
    g.add(shell);

    // Smooth sport visor canopy
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.30), m.glass);
    canopy.position.set(0.62, 0.94, 0);
    canopy.rotation.z = 0.36;
    g.add(canopy);

    // Subtle side accent trim lines
    const trimL = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.045, 0.04), s3d.accentMat);
    trimL.position.set(0.05, 0.72, 0.225);
    g.add(trimL);
    const trimR = trimL.clone(); trimR.position.z = -0.225; g.add(trimR);

    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.34), s3d.accentMat);
    tank.position.set(0.14, 0.90, 0);
    g.add(tank);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.26), m.seat);
    seat.position.set(-0.36, 0.84, 0);
    g.add(seat);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.15, 0.30), s3d.primaryMat);
    tail.position.set(-0.82, 0.86, 0);
    tail.rotation.z = 0.14;
    g.add(tail);

    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.64, 10), m.darkMetal);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(0.52, 0.96, 0);
    g.add(bar);

    // Horizontal LED strip headlight & taillight
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.28), m.headlight);
    hl.position.set(0.92, 0.78, 0);
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.26), m.taillight);
    tl.position.set(-1.10, 0.90, 0);
    g.add(tl);

    // Compact twin under-body sport exhausts
    addExhaustWithFlame(THREE, g, -0.78, 0.46, 0.20, 0.50, Math.PI / 2 - 0.08, 0.036, 0.048, m.darkMetal);
    addExhaustWithFlame(THREE, g, -0.78, 0.46, -0.20, 0.50, Math.PI / 2 - 0.08, 0.036, 0.048, m.darkMetal);
  }

  // 3. VENOM STRIKE — Clean Naked Streetfighter Sportbike (Standard Sporty)
  function buildVenom(THREE, g) {
    const m = s3d.staticMats;
    g.add(makeWheel(THREE, { x: 0.88, radius: 0.41, tube: 0.11, spokes: 6 }));
    g.add(makeWheel(THREE, { x: -0.86, radius: 0.42, tube: 0.135, spokes: 6 }));

    // Exposed Engine Block + Trellis Frame Tubes
    const eng = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.46, 0.36), m.darkMetal);
    eng.position.set(0.0, 0.52, 0);
    g.add(eng);

    const rad = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.34, 0.34), m.chrome);
    rad.position.set(0.38, 0.58, 0);
    rad.rotation.z = -0.2;
    g.add(rad);

    // Trellis frame side struts (naked bike signature)
    for (const side of [-1, 1]) {
      const strut1 = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.78, 8), s3d.accentMat);
      strut1.position.set(0.05, 0.76, side * 0.19);
      strut1.rotation.z = 1.32;
      g.add(strut1);
      const strut2 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.55, 8), s3d.accentMat);
      strut2.position.set(-0.22, 0.64, side * 0.19);
      strut2.rotation.z = 0.65;
      g.add(strut2);
    }

    addSwingarm(THREE, g, -0.46, 0.42, 0.78, 0.16, m.darkMetal);
    addForks(THREE, g, 0.72, 0.78, 0.84, 0.34, 0.12, m.copper);

    // Muscular sculpted streetfighter tank & compact side shrouds
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.28, 0.38), s3d.primaryMat);
    tank.position.set(0.16, 0.96, 0);
    tank.rotation.z = -0.10;
    g.add(tank);

    const shroudL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.06), s3d.primaryMat);
    shroudL.position.set(0.42, 0.80, 0.20);
    shroudL.rotation.z = -0.35;
    g.add(shroudL);
    const shroudR = shroudL.clone(); shroudR.position.z = -0.20; g.add(shroudR);

    // Compact aggressive streetfighter headlight cowl
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.26), s3d.primaryMat);
    mask.position.set(0.80, 0.96, 0);
    mask.rotation.z = 0.25;
    g.add(mask);

    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.07), m.headlight);
    hlL.position.set(0.92, 0.95, 0.07);
    g.add(hlL);
    const hlR = hlL.clone(); hlR.position.z = -0.07; g.add(hlR);

    // Wide upright streetfighter handlebar
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.82, 10), m.darkMetal);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(0.56, 1.15, 0);
    g.add(bar);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.10, 0.25), m.seat);
    seat.position.set(-0.30, 0.88, 0);
    seat.rotation.z = 0.12;
    g.add(seat);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.14, 0.20), s3d.primaryMat);
    tail.position.set(-0.68, 0.98, 0);
    tail.rotation.z = 0.34;
    g.add(tail);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.14), m.taillight);
    tl.position.set(-0.92, 1.06, 0);
    g.add(tl);

    // Short upswept streetfighter exhaust
    addExhaustWithFlame(THREE, g, -0.58, 0.56, 0.23, 0.46, Math.PI / 2 - 0.42, 0.045, 0.058, m.carbon);
    addExhaustWithFlame(THREE, g, -0.58, 0.56, -0.23, 0.46, Math.PI / 2 - 0.42, 0.045, 0.058, m.carbon);
  }

  // 4. SOLAR APEX — Clean Sport Cafe Racer / Roadster (Standard Sporty)
  function buildSolar(THREE, g) {
    const m = s3d.staticMats;
    g.add(makeWheel(THREE, { x: 0.92, radius: 0.41, tube: 0.105, spokes: 8 }));
    g.add(makeWheel(THREE, { x: -0.90, radius: 0.42, tube: 0.12, spokes: 8 }));

    const eng = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.42, 0.34), m.chrome);
    eng.position.set(-0.02, 0.52, 0);
    g.add(eng);

    addSwingarm(THREE, g, -0.48, 0.42, 0.80, 0.15, m.darkMetal);
    addForks(THREE, g, 0.74, 0.76, 0.82, 0.38, 0.11, m.chrome);

    // Classic Rounded Cafe Racer Teardrop Tank
    const tank = new THREE.Mesh(new THREE.SphereGeometry(0.30, 22, 16), s3d.primaryMat);
    tank.scale.set(1.55, 0.74, 0.82);
    tank.position.set(0.14, 0.93, 0);
    g.add(tank);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.10), s3d.accentMat);
    stripe.position.set(0.14, 1.13, 0);
    g.add(stripe);

    // Classic Round Headlight + Mini Cafe Fly-screen
    const hlHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.18, 20), m.chrome);
    hlHousing.rotation.z = Math.PI / 2;
    hlHousing.position.set(0.84, 0.94, 0);
    g.add(hlHousing);

    const hlLens = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 20), m.headlight);
    hlLens.rotation.z = Math.PI / 2;
    hlLens.position.set(0.93, 0.94, 0);
    g.add(hlLens);

    const flyScreen = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.24), m.glass);
    flyScreen.position.set(0.76, 1.10, 0);
    flyScreen.rotation.z = 0.75;
    g.add(flyScreen);

    // Low Clip-on Cafe Handlebars
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.64, 10), m.chrome);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(0.58, 1.00, 0);
    g.add(bar);

    // Flat Cafe Seat + Rounded Rear Tail Cowl Hump
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.10, 0.26), m.seat);
    seat.position.set(-0.34, 0.85, 0);
    g.add(seat);

    const hump = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), s3d.primaryMat);
    hump.scale.set(1.5, 0.85, 0.78);
    hump.position.set(-0.76, 0.91, 0);
    g.add(hump);

    const tl = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 14), m.taillight);
    tl.rotation.z = Math.PI / 2;
    tl.position.set(-1.02, 0.90, 0);
    g.add(tl);

    // Twin Classic Straight Low Chrome Exhaust Pipes
    addExhaustWithFlame(THREE, g, -0.82, 0.36, 0.22, 0.92, Math.PI / 2, 0.044, 0.036, m.chrome);
    addExhaustWithFlame(THREE, g, -0.82, 0.36, -0.22, 0.92, Math.PI / 2, 0.044, 0.036, m.chrome);
  }

  // 5. PHANTOM GT — Stealth Interceptor (PRO TIER 1 — Menacing Stealth)
  function buildPhantom(THREE, g) {
    const m = s3d.staticMats;
    g.add(makeWheel(THREE, { x: 1.02, radius: 0.42, tube: 0.125, discAero: true }));
    g.add(makeWheel(THREE, { x: -0.96, radius: 0.44, tube: 0.19, discAero: true }));

    addSwingarm(THREE, g, -0.54, 0.44, 0.86, 0.22, m.carbon);
    addForks(THREE, g, 0.82, 0.74, 0.80, 0.48, 0.14, m.carbon);

    // Faceted Angular Stealth Armor Chassis
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.42, 0.50), s3d.primaryMat);
    hull.position.set(0.10, 0.72, 0);
    hull.rotation.z = -0.08;
    g.add(hull);

    // Sharp Stealth Nose Beak
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.78, 4), s3d.primaryMat);
    beak.rotation.z = -Math.PI / 2 - 0.14;
    beak.rotation.x = Math.PI / 4;
    beak.scale.set(0.75, 1, 0.92);
    beak.position.set(0.98, 0.82, 0);
    g.add(beak);

    // Twin Stealth Side Air-Blades
    for (const side of [-1, 1]) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.06, 0.22), s3d.accentMat);
      blade.position.set(0.36, 0.68, side * 0.31);
      blade.rotation.y = side * 0.26;
      blade.rotation.z = -0.14;
      g.add(blade);
    }

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.32), m.darkGlass);
    canopy.position.set(0.72, 1.06, 0);
    canopy.rotation.z = 0.55;
    g.add(canopy);

    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.20, 0.42), m.carbon);
    tank.position.set(0.12, 0.96, 0);
    g.add(tank);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.10, 0.30), m.seat);
    seat.position.set(-0.36, 0.86, 0);
    g.add(seat);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.18, 0.34), s3d.primaryMat);
    tail.position.set(-0.86, 0.94, 0);
    tail.rotation.z = 0.22;
    g.add(tail);

    // Glowing V-Visor Stealth Eyes
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.045, 0.16), s3d.glowMat);
    eyeL.position.set(1.12, 0.83, 0.10);
    eyeL.rotation.y = -0.35;
    g.add(eyeL);
    const eyeR = eyeL.clone(); eyeR.position.z = -0.10; eyeR.rotation.y = 0.35; g.add(eyeR);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.30), m.taillight);
    tl.position.set(-1.20, 1.01, 0);
    g.add(tl);

    // Twin Stealth Hex Thrusters
    addExhaustWithFlame(THREE, g, -0.96, 0.66, 0.25, 0.62, Math.PI / 2 - 0.15, 0.055, 0.068, m.carbon);
    addExhaustWithFlame(THREE, g, -0.96, 0.66, -0.25, 0.62, Math.PI / 2 - 0.15, 0.055, 0.068, m.carbon);

    addUnderglow(THREE, g, 1.95, 0.92);
  }

  // 6. INFERNO X — Heavy V-Twin Drag / Muscle Beast (PRO TIER 2 — Brutal Power)
  function buildInferno(THREE, g) {
    const m = s3d.staticMats;
    g.add(makeWheel(THREE, { x: 1.18, radius: 0.42, tube: 0.115, spokes: 5 }));
    g.add(makeWheel(THREE, { x: -0.94, radius: 0.45, tube: 0.22, spokes: 5 }));

    addSwingarm(THREE, g, -0.52, 0.45, 0.86, 0.24, m.darkMetal);
    addForks(THREE, g, 0.88, 0.82, 1.08, 0.60, 0.15, m.chrome);

    // MASSIVE Exposed V-Twin Engine Cylinders
    const crankcase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.42), m.darkMetal);
    crankcase.position.set(0.02, 0.44, 0);
    g.add(crankcase);

    const cylF = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.42, 14), m.chrome);
    cylF.position.set(0.18, 0.70, 0);
    cylF.rotation.z = -0.45;
    g.add(cylF);
    const cylR = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.42, 14), m.chrome);
    cylR.position.set(-0.12, 0.70, 0);
    cylR.rotation.z = 0.45;
    g.add(cylR);

    // Glowing Copper Exhaust Headers
    const header = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.032, 8, 16, Math.PI), m.copper);
    header.position.set(0.32, 0.56, 0.22);
    g.add(header);
    const headerR = header.clone(); headerR.position.z = -0.22; g.add(headerR);

    // Wide Muscle Tank + Aggressive Spiked Chin Spoiler
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.26, 0.48), s3d.primaryMat);
    tank.position.set(0.24, 0.98, 0);
    tank.rotation.z = -0.14;
    g.add(tank);

    const chin = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.52, 4), s3d.accentMat);
    chin.rotation.z = -Math.PI / 2;
    chin.position.set(0.62, 0.34, 0);
    g.add(chin);

    // Mean Hooded Muscle Headlight Cowl
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.32), s3d.primaryMat);
    cowl.position.set(0.92, 1.02, 0);
    cowl.rotation.z = 0.28;
    g.add(cowl);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 0.22), m.headlight);
    hl.position.set(1.08, 1.00, 0);
    g.add(hl);

    // Tall Wide Muscle Drag Bars
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.92, 10), m.chrome);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(0.62, 1.24, 0);
    g.add(bar);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.34), m.seat);
    seat.position.set(-0.34, 0.78, 0);
    g.add(seat);

    const fender = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.18, 0.42), s3d.primaryMat);
    fender.position.set(-0.88, 0.88, 0);
    fender.rotation.z = 0.22;
    g.add(fender);

    // Heavy Dual Side-Slasher Exhaust Cannons
    addExhaustWithFlame(THREE, g, -0.78, 0.42, 0.30, 1.05, Math.PI / 2 - 0.10, 0.065, 0.052, m.chrome);
    addExhaustWithFlame(THREE, g, -0.78, 0.42, -0.30, 1.05, Math.PI / 2 - 0.10, 0.065, 0.052, m.chrome);

    addUnderglow(THREE, g, 2.25, 1.0);
  }

  // 7. VALKYRIE Z — Sci-Fi Jet-Turbine Hyperbike (PRO TIER 3 — Fighter-Jet Future)
  function buildValkyrie(THREE, g) {
    const m = s3d.staticMats;
    // Hubless Glowing Neon Energy Wheels
    g.add(makeWheel(THREE, { x: 1.06, radius: 0.43, tube: 0.115, hubless: true }));
    g.add(makeWheel(THREE, { x: -1.00, radius: 0.45, tube: 0.15, hubless: true }));

    // Fighter-Jet Fuselage Chassis
    const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.38, 0.46), s3d.primaryMat);
    fuselage.position.set(0.06, 0.72, 0);
    fuselage.rotation.z = -0.06;
    g.add(fuselage);

    const jetNose = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.86, 6), s3d.primaryMat);
    jetNose.rotation.z = -Math.PI / 2 - 0.12;
    jetNose.scale.set(0.75, 1, 0.85);
    jetNose.position.set(1.06, 0.80, 0);
    g.add(jetNose);

    // Cockpit Bubble Canopy
    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 16), m.glass);
    cockpit.scale.set(1.9, 0.65, 0.82);
    cockpit.position.set(0.45, 0.98, 0);
    g.add(cockpit);

    // Twin Swept Fighter-Jet Wings + Side Jet Air-Intakes + Vertical Tail Fins
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.045, 0.44), s3d.accentMat);
      wing.position.set(0.24, 0.68, side * 0.40);
      wing.rotation.y = side * 0.42;
      wing.rotation.x = side * -0.12;
      g.add(wing);

      const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.68, 12), m.darkMetal);
      intake.rotation.z = Math.PI / 2;
      intake.position.set(0.28, 0.64, side * 0.28);
      g.add(intake);

      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.04), s3d.accentMat);
      fin.position.set(-0.94, 1.06, side * 0.22);
      fin.rotation.z = 0.38;
      fin.rotation.x = side * 0.18;
      g.add(fin);
    }

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.09, 0.28), m.seat);
    seat.position.set(-0.34, 0.88, 0);
    g.add(seat);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.05, 0.28), s3d.glowMat);
    visor.position.set(1.18, 0.81, 0);
    g.add(visor);

    // MASSIVE Rear Jet-Turbine Thruster Ring + Spinning Energy Core
    const turbineRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 12, 28), m.chrome);
    turbineRing.rotation.y = Math.PI / 2;
    turbineRing.position.set(-1.12, 0.78, 0);
    g.add(turbineRing);

    const turbineCore = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 12), s3d.glowMat);
    turbineCore.rotation.z = Math.PI / 2;
    turbineCore.position.set(-1.10, 0.78, 0);
    g.add(turbineCore);
    s3d.spinningParts.push(turbineCore);

    // Huge Central Jet Afterburner Flame
    const jetFlame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.88, 12), s3d.flameMat);
    jetFlame.rotation.z = Math.PI / 2;
    jetFlame.position.set(-1.58, 0.78, 0);
    jetFlame.visible = false;
    g.add(jetFlame);
    s3d.flameMeshes.push(jetFlame);

    addUnderglow(THREE, g, 2.30, 1.15);
  }

  // 8. APEX DEMON — Ultimate Hyper Boss Bike (HYPER BOSS TIER — Monstrous!)
  function buildApexDemon(THREE, g) {
    const m = s3d.staticMats;
    // Oversized Armored Beast Wheels with Glowing Rim Blades
    g.add(makeWheel(THREE, { x: 1.08, radius: 0.45, tube: 0.145, hubless: true }));
    g.add(makeWheel(THREE, { x: -1.04, radius: 0.48, tube: 0.22, hubless: true }));

    // Monstrous Wide Armored Chassis
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.48, 0.58), s3d.primaryMat);
    hull.position.set(0.05, 0.76, 0);
    hull.rotation.z = -0.05;
    g.add(hull);

    // Glowing Demon Reactor Core pulsing in the center
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.20, 0), s3d.coreMat);
    core.position.set(0.08, 0.66, 0);
    g.add(core);
    s3d.spinningParts.push(core);
    s3d.pulseParts.push(core);

    // Glowing Side Energy Ribs + Forward-Swept Demon-Horn Aero Blades
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.06), s3d.accentMat);
        rib.position.set(-0.14 + i * 0.22, 0.72, side * 0.30);
        rib.rotation.z = -0.35;
        g.add(rib);
      }

      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.85, 4), s3d.accentMat);
      horn.rotation.z = -Math.PI / 2 + 0.22;
      horn.rotation.y = side * -0.22;
      horn.position.set(1.16, 0.94, side * 0.26);
      g.add(horn);

      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.55, 4), m.spikeRed);
      fang.rotation.z = -Math.PI / 2 - 0.15;
      fang.position.set(1.14, 0.56, side * 0.22);
      g.add(fang);
    }

    // Armored Predator Nose + Triple Glowing Eyes
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.34, 0.44), s3d.primaryMat);
    head.position.set(0.92, 0.88, 0);
    head.rotation.z = -0.18;
    g.add(head);

    const eyeC = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.12), s3d.coreMat);
    eyeC.position.set(1.18, 0.92, 0);
    g.add(eyeC);
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.14), m.spikeRed);
    eyeL.position.set(1.16, 0.84, 0.14);
    g.add(eyeL);
    const eyeR = eyeL.clone(); eyeR.position.z = -0.14; g.add(eyeR);

    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.24, 0.48), s3d.accentMat);
    tank.position.set(0.16, 1.04, 0);
    g.add(tank);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.34), m.seat);
    seat.position.set(-0.38, 0.92, 0);
    g.add(seat);

    // Dual-Tier Boss Racing Spoiler on Tail
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.20, 0.42), s3d.primaryMat);
    tail.position.set(-0.90, 0.98, 0);
    tail.rotation.z = 0.20;
    g.add(tail);

    const spoilerTop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.045, 0.92), s3d.accentMat);
    spoilerTop.position.set(-1.12, 1.28, 0);
    spoilerTop.rotation.z = 0.18;
    g.add(spoilerTop);
    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.04), m.carbon);
      pylon.position.set(-1.06, 1.14, side * 0.22);
      g.add(pylon);
      const endPlate = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.035), m.spikeRed);
      endPlate.position.set(-1.12, 1.28, side * 0.46);
      g.add(endPlate);
    }

    // QUAD EXHAUST CANNONS (4 Exhausts — 2 Stacked Per Side!)
    addExhaustWithFlame(THREE, g, -1.00, 0.72, 0.32, 0.68, Math.PI / 2 - 0.16, 0.052, 0.064, m.carbon);
    addExhaustWithFlame(THREE, g, -1.00, 0.72, -0.32, 0.68, Math.PI / 2 - 0.16, 0.052, 0.064, m.carbon);
    addExhaustWithFlame(THREE, g, -0.96, 0.54, 0.35, 0.62, Math.PI / 2 - 0.08, 0.048, 0.058, m.chrome);
    addExhaustWithFlame(THREE, g, -0.96, 0.54, -0.35, 0.62, Math.PI / 2 - 0.08, 0.048, 0.058, m.chrome);

    addUnderglow(THREE, g, 2.50, 1.35);
  }

  // 9. FROSTBITE V8 — Crystalline Armored Cryo Superbike (PRO TIER — Glacier Ice Beast)
  function buildFrostbite(THREE, g) {
    const m = s3d.staticMats;
    const iceMat = m.iceMat;
    const cryoGlow = m.cryoGlow;

    // Wide Frost-Rimmed Wheels
    g.add(makeWheel(THREE, { x: 1.02, radius: 0.43, tube: 0.125, spokes: 6, rimMat: cryoGlow }));
    g.add(makeWheel(THREE, { x: -0.96, radius: 0.45, tube: 0.18, spokes: 6, rimMat: cryoGlow }));

    addSwingarm(THREE, g, -0.52, 0.45, 0.86, 0.21, m.chrome);
    addForks(THREE, g, 0.82, 0.76, 0.84, 0.46, 0.14, iceMat);

    // Faceted Glacier-Armored Chassis
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.44, 0.50), s3d.primaryMat);
    hull.position.set(0.08, 0.72, 0);
    hull.rotation.z = -0.06;
    g.add(hull);

    // Sharp Crystalline Nose Cone
    const iceNose = new THREE.Mesh(new THREE.ConeGeometry(0.30, 0.82, 4), s3d.primaryMat);
    iceNose.rotation.z = -Math.PI / 2 - 0.14;
    iceNose.rotation.x = Math.PI / 4;
    iceNose.scale.set(0.76, 1, 0.88);
    iceNose.position.set(1.00, 0.82, 0);
    g.add(iceNose);

    // Jagged Crystalline Ice-Fins protruding from both sides
    for (const side of [-1, 1]) {
      const finMain = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.68, 4), iceMat);
      finMain.rotation.z = Math.PI / 2 - 0.38;
      finMain.rotation.y = side * -0.45;
      finMain.position.set(0.18, 0.78, side * 0.36);
      g.add(finMain);

      const finRear = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.52, 4), iceMat);
      finRear.rotation.z = Math.PI / 2 - 0.25;
      finRear.rotation.y = side * -0.32;
      finRear.position.set(-0.36, 0.82, side * 0.32);
      g.add(finRear);

      // Exposed V8 Cryo Engine Side Cylinders
      for (let c = 0; c < 2; c++) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.24, 8), m.chrome);
        cyl.position.set(-0.08 + c * 0.18, 0.52, side * 0.24);
        cyl.rotation.x = side * 0.45;
        g.add(cyl);
      }
    }

    // Pulsing Cryo V8 Ice-Core Crystal on the Tank
    const cryoCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), cryoGlow);
    cryoCore.position.set(0.16, 1.04, 0);
    g.add(cryoCore);
    s3d.spinningParts.push(cryoCore);
    s3d.pulseParts.push(cryoCore);

    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.20, 0.40), iceMat);
    tank.position.set(0.16, 0.96, 0);
    g.add(tank);

    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.30), m.glass);
    shield.position.set(0.76, 1.08, 0);
    shield.rotation.z = 0.58;
    g.add(shield);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.10, 0.30), m.seat);
    seat.position.set(-0.36, 0.86, 0);
    g.add(seat);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.17, 0.32), s3d.primaryMat);
    tail.position.set(-0.84, 0.95, 0);
    tail.rotation.z = 0.24;
    g.add(tail);

    // Sharp Ice-Blue Twin Headlights & Taillight
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.055, 0.12), cryoGlow);
    hlL.position.set(1.12, 0.84, 0.10);
    hlL.rotation.y = -0.3;
    g.add(hlL);
    const hlR = hlL.clone(); hlR.position.z = -0.10; hlR.rotation.y = 0.3; g.add(hlR);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.26), m.taillight);
    tl.position.set(-1.16, 1.03, 0);
    g.add(tl);

    // Twin Cryo Exhaust Cannons
    addExhaustWithFlame(THREE, g, -0.94, 0.62, 0.26, 0.66, Math.PI / 2 - 0.16, 0.052, 0.065, iceMat);
    addExhaustWithFlame(THREE, g, -0.94, 0.62, -0.26, 0.66, Math.PI / 2 - 0.16, 0.052, 0.065, iceMat);

    addUnderglow(THREE, g, 2.15, 1.05);
  }

  // 10. NOVA WING — Futuristic Space-Jet Hyperbike (HYPER TIER — Foldable Aero Wings!)
  function buildNovaWing(THREE, g) {
    const m = s3d.staticMats;
    const violetGlow = m.violetGlow;
    const goldMat = m.goldMat;

    // Hubless Neon-Violet Rimless Energy Wheels
    g.add(makeWheel(THREE, { x: 1.08, radius: 0.43, tube: 0.115, hubless: true }));
    g.add(makeWheel(THREE, { x: -1.02, radius: 0.45, tube: 0.155, hubless: true }));

    // Sleek Pearl-White Space-Jet Fuselage
    const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.36, 0.44), s3d.primaryMat);
    fuselage.position.set(0.06, 0.74, 0);
    fuselage.rotation.z = -0.05;
    g.add(fuselage);

    // Razor-Sharp Aero Jet Nose
    const jetNose = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.96, 6), s3d.primaryMat);
    jetNose.rotation.z = -Math.PI / 2 - 0.10;
    jetNose.scale.set(0.72, 1, 0.82);
    jetNose.position.set(1.12, 0.80, 0);
    g.add(jetNose);

    // Solar-Gold Spine Crest
    const spine = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.06, 0.12), s3d.accentMat);
    spine.position.set(0.10, 0.94, 0);
    g.add(spine);

    // Violet-Tinted Space-Jet Bubble Canopy
    const canopyMat = m.novaCanopy;
    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.26, 22, 16), canopyMat);
    cockpit.scale.set(2.05, 0.62, 0.82);
    cockpit.position.set(0.46, 0.98, 0);
    g.add(cockpit);

    // Wide Swept Aero-Wings + Violet Neon Leading Edges + Wingtip Mini-Thrusters!
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.045, 0.62), s3d.accentMat);
      wing.position.set(0.16, 0.72, side * 0.50);
      wing.rotation.y = side * 0.46;
      wing.rotation.x = side * -0.10;
      g.add(wing);

      const wingEdge = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.055, 0.05), violetGlow);
      wingEdge.position.set(0.32, 0.74, side * 0.54);
      wingEdge.rotation.y = side * 0.46;
      g.add(wingEdge);

      // Wingtip Mini-Thruster Pod
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.44, 10), m.darkMetal);
      pod.rotation.z = Math.PI / 2;
      pod.position.set(-0.18, 0.70, side * 0.76);
      g.add(pod);

      // Swept Twin Tail Stabilizer Fins
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.36, 0.04), goldMat);
      fin.position.set(-0.96, 1.08, side * 0.24);
      fin.rotation.z = 0.42;
      fin.rotation.x = side * 0.22;
      g.add(fin);
    }

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.09, 0.28), m.seat);
    seat.position.set(-0.36, 0.90, 0);
    g.add(seat);

    // Laser Headlight Bar
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.05, 0.26), m.headlight);
    hl.position.set(1.22, 0.81, 0);
    g.add(hl);

    // Central Golden-Violet Jet Afterburner Thruster + Spinning Energy Core
    const turbineRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 12, 28), goldMat);
    turbineRing.rotation.y = Math.PI / 2;
    turbineRing.position.set(-1.16, 0.80, 0);
    g.add(turbineRing);

    const turbineCore = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.08, 12), violetGlow);
    turbineCore.rotation.z = Math.PI / 2;
    turbineCore.position.set(-1.14, 0.80, 0);
    g.add(turbineCore);
    s3d.spinningParts.push(turbineCore);
    s3d.pulseParts.push(turbineCore);

    // Huge Central Jet Afterburner Flame + 2 Wingtip Afterburner Flames
    const mainFlame = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.96, 12), s3d.flameMat);
    mainFlame.rotation.z = Math.PI / 2;
    mainFlame.position.set(-1.66, 0.80, 0);
    mainFlame.visible = false;
    g.add(mainFlame);
    s3d.flameMeshes.push(mainFlame);

    for (const side of [-1, 1]) {
      const tipFlame = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.42, 8), s3d.flameMat);
      tipFlame.rotation.z = Math.PI / 2;
      tipFlame.position.set(-0.62, 0.70, side * 0.76);
      tipFlame.visible = false;
      g.add(tipFlame);
      s3d.flameMeshes.push(tipFlame);
    }

    addUnderglow(THREE, g, 2.45, 1.35);
  }

  // =========================================================================
  // VISUAL UPGRADE EVOLUTION (Auto-attaches as Speed / Nitro / Kick level up!)
  // =========================================================================
  function attachUpgradeEvolution(THREE, g, bikeId, upg) {
    const m = s3d.staticMats;

    // 1. SPEED UPGRADES -> Carbon Aero Winglets (Lv.2+) + Rear Racing Spoiler (Lv.4+)
    if (upg.speed >= 2 && bikeId !== 'apex') {
      for (const side of [-1, 1]) {
        const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 0.18), m.carbon);
        winglet.position.set(0.56, 0.76, side * 0.28);
        winglet.rotation.y = side * 0.32;
        winglet.rotation.z = -0.15;
        g.add(winglet);
      }
    }
    if (upg.speed >= 4 && bikeId !== 'apex') {
      const spWing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 0.72), m.carbon);
      spWing.position.set(-1.02, 1.18, 0);
      spWing.rotation.z = 0.22;
      g.add(spWing);
      for (const side of [-1, 1]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.20, 0.03), m.chrome);
        strut.position.set(-0.98, 1.06, side * 0.16);
        g.add(strut);
        const tip = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.03), s3d.accentMat);
        tip.position.set(-1.02, 1.18, side * 0.36);
        g.add(tip);
      }
    }

    // 2. NITRO UPGRADES -> Visible Glowing Nitro Tanks (Lv.2+) + Dual-Core Boosters (Lv.4+)
    if (upg.nitro >= 2) {
      const tankRad = upg.nitro >= 4 ? 0.068 : 0.048;
      const tankLen = upg.nitro >= 4 ? 0.42 : 0.30;
      for (const side of [-1, 1]) {
        const bottle = new THREE.Mesh(new THREE.CylinderGeometry(tankRad, tankRad, tankLen, 12), m.nitroCyan);
        bottle.rotation.z = Math.PI / 2 - 0.22;
        bottle.position.set(-0.62, 0.84, side * 0.25);
        g.add(bottle);

        if (upg.nitro >= 4) {
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(tankRad * 1.12, tankRad * 1.12, 0.06, 12), m.chrome);
          cap.rotation.z = Math.PI / 2 - 0.22;
          cap.position.set(-0.46, 0.88, side * 0.25);
          g.add(cap);
        }
      }
    }

    // 3. KICK / BRAWL UPGRADES -> Metallic Side Crash-Guards (Lv.2+) + Spiked Ram Bars (Lv.4+)
    if (upg.kick >= 2) {
      for (const side of [-1, 1]) {
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.06), m.chrome);
        guard.position.set(0.04, 0.46, side * 0.28);
        g.add(guard);

        if (upg.kick >= 4) {
          for (let s = -1; s <= 1; s++) {
            const spike = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.18, 6), m.spikeRed);
            spike.rotation.x = side * (Math.PI / 2);
            spike.position.set(0.04 + s * 0.18, 0.46, side * 0.38);
            g.add(spike);
          }
        }
      }
    }
  }

  function rebuildBikeModel(bikeId) {
    const THREE = window.THREE;
    const upg = getUpgrades();
    const key = `${bikeId}|${upg.speed}|${upg.nitro}|${upg.kick}`;
    if (s3d.builtKey === key && s3d.bikeGroup) return;

    // Clear previous model & dispose GPU geometries to prevent mobile memory leaks
    const sharedMats = new Set([
      s3d.primaryMat, s3d.accentMat, s3d.glowMat, s3d.flameMat, s3d.coreMat,
      ...Object.values(s3d.staticMats || {})
    ]);
    while (s3d.bikeContainer.children.length > 0) {
      const child = s3d.bikeContainer.children[0];
      child.traverse(obj => {
        if (obj.geometry && typeof obj.geometry.dispose === 'function') {
          obj.geometry.dispose();
        }
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach(mat => {
            if (mat && !sharedMats.has(mat) && typeof mat.dispose === 'function') {
              mat.dispose();
            }
          });
        }
      });
      s3d.bikeContainer.remove(child);
    }
    s3d.flameMeshes = [];
    s3d.spinningParts = [];
    s3d.pulseParts = [];

    const g = new THREE.Group();
    if (bikeId === 'cyber') buildCyber(THREE, g);
    else if (bikeId === 'venom') buildVenom(THREE, g);
    else if (bikeId === 'solar') buildSolar(THREE, g);
    else if (bikeId === 'phantom') buildPhantom(THREE, g);
    else if (bikeId === 'inferno') buildInferno(THREE, g);
    else if (bikeId === 'valkyrie') buildValkyrie(THREE, g);
    else if (bikeId === 'apex') buildApexDemon(THREE, g);
    else if (bikeId === 'frostbite') buildFrostbite(THREE, g);
    else if (bikeId === 'novawing') buildNovaWing(THREE, g);
    else buildCrimson(THREE, g);

    attachUpgradeEvolution(THREE, g, bikeId, upg);

    s3d.bikeGroup = g;
    s3d.bikeContainer.add(g);
    s3d.builtKey = key;
  }

  BBR.showroom3D = {
    isAvailable: () => !s3d.failed && typeof window.THREE !== 'undefined',

    onPointerStart(x, y) {
      s3d.dragging = true;
      s3d.lastX = x;
      s3d.lastY = y;
      s3d.velYaw = 0;
    },

    onPointerMove(x, y) {
      if (!s3d.dragging) return;
      const dx = x - s3d.lastX;
      const dy = y - s3d.lastY;
      s3d.lastX = x;
      s3d.lastY = y;
      s3d.yaw += dx * 0.012;
      s3d.velYaw = dx * 0.006;
      s3d.pitch = Math.max(0.08, Math.min(0.85, s3d.pitch + dy * 0.007));
    },

    onPointerEnd() {
      s3d.dragging = false;
    },

    render(canvas, bikeId, skinId, revTimer, dt, now) {
      if (!init3D(canvas)) return false;
      if (s3d.contextLost) return true;

      const rect = canvas.getBoundingClientRect();
      const rw = Math.round(rect.width);
      const rh = Math.round(rect.height);
      if (rw < 10 || rh < 10) return true;

      if (rw !== s3d.lastW || rh !== s3d.lastH) {
        s3d.lastW = rw;
        s3d.lastH = rh;
        s3d.renderer.setSize(rw, rh, false);
        s3d.camera.aspect = rw / rh;
        s3d.camera.updateProjectionMatrix();
      }

      // Build distinct 3D model for this bike + current upgrade levels
      rebuildBikeModel(bikeId);

      // Apply live bike & paint colors
      const style = BBR.BIKE_STYLES.find(b => b.id === bikeId) || BBR.BIKE_STYLES[0];
      const colors = BBR.getEffectiveBikeColors(bikeId, skinId || 'stock');

      if (colors.prism) {
        const h = (now * 0.00018) % 1;
        s3d.primaryMat.color.setHSL(h, 0.88, 0.55);
        s3d.accentMat.color.setHSL((h + 0.35) % 1, 0.95, 0.62);
        s3d.rimRingMat.color.setHSL(h, 0.95, 0.60);
        s3d.glowMat.color.setHSL(h, 0.95, 0.60);
        s3d.coreMat.color.setHSL((h + 0.5) % 1, 1.0, 0.62);
      } else {
        s3d.primaryMat.color.set(colors.primary);
        s3d.accentMat.color.set(colors.accent);
        s3d.rimRingMat.color.set(colors.primary);
        s3d.glowMat.color.set(colors.primary);
        s3d.coreMat.color.set(colors.accent);
      }

      // Animate spinning cores & pulsing energy parts
      s3d.spinningParts.forEach(p => { p.rotation.x += dt * 3.5; p.rotation.y += dt * 2.2; });
      const pulse = 1 + Math.sin(now * 0.008) * 0.14;
      s3d.pulseParts.forEach(p => { p.scale.set(pulse, pulse, pulse); });

      // Frame-rate independent smooth 360° turntable rotation (identical speed on 60Hz/90Hz/120Hz phones)
      if (!s3d.dragging) {
        const step60 = Math.min(2.5, dt * 60);
        s3d.yaw += s3d.velYaw * step60;
        s3d.velYaw += (0.0045 - s3d.velYaw) * Math.min(1, 2.5 * dt);
      }
      s3d.pedestalGroup.rotation.y = s3d.yaw;

      const camDist = (bikeId === 'apex' || bikeId === 'inferno' || bikeId === 'novawing') ? 4.78 : 4.40;
      s3d.camera.position.set(
        0,
        0.55 + Math.sin(s3d.pitch) * camDist * 0.72,
        Math.cos(s3d.pitch) * camDist
      );
      s3d.camera.lookAt(0, 0.58, 0);

      // Engine Rev vibration & 3D exhaust flames (with subtle hover float for Nova Wing!)
      const hoverY = bikeId === 'novawing' ? (0.08 + Math.sin(now * 0.004) * 0.045) : 0;
      if (revTimer > 0 && s3d.bikeGroup) {
        s3d.bikeGroup.position.x = (Math.random() - 0.5) * 0.032;
        s3d.bikeGroup.position.y = hoverY + (Math.random() - 0.5) * 0.026;
        const flScale = 0.72 + Math.random() * 0.90;
        const flameHex = bikeId === 'frostbite'
          ? 0xe0f2fe
          : (bikeId === 'novawing' ? 0xfbbf24 : (style.tier === 'hyper' ? 0xfbbf24 : (bikeId === 'inferno' ? 0xff5722 : 0x00f5ff)));
        s3d.flameMat.color.set(flameHex);
        s3d.flameMeshes.forEach(fl => {
          fl.visible = true;
          fl.scale.set(1, flScale, 1);
        });
      } else if (s3d.bikeGroup) {
        s3d.bikeGroup.position.set(0, hoverY, 0);
        s3d.flameMeshes.forEach(fl => { fl.visible = false; });
      }

      s3d.renderer.render(s3d.scene, s3d.camera);
      return true;
    }
  };
})(window.BBR = window.BBR || {});
