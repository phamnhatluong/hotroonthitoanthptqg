/*
 * MTVoxel — AAA Stylized PBR Voxel & Adventure Engine powered by Three.js (^0.184).
 *
 * Architecture & Technical Art Highlights:
 * - ACESFilmicToneMapping + SRGBColorSpace + Studio PMREM IBL (RoomEnvironment)
 * - Procedural 4×4 PBR Tile Atlas (albedo + bump CanvasTextures — only 2 atlas textures for all 48 block types!)
 * - Per-vertex Voxel Ambient Occlusion + face directional shading + chunk culling (<= 48 chunk meshes total)
 * - Dynamic Gradient Sky Dome shader (Dawn / Day / Dusk / Starry Night) + Sun/Moon shadow caster + atmospheric fog
 * - Pooled nearest-8 flickering PointLights for Torches, Campfires, Lanterns & Restored World Anchors
 * - Instanced foliage tufts & distant horizon sea-arch silhouettes (2 InstancedMeshes)
 * - Authored multi-part 3D rigs: Explorer Hero (3rd-person + 1st-person held tool viewmodel), 4 NPCs,
 *   3 World Anchors, 6 Lore Tablets, Shadow Crawler, Ruin Golem, Void Wisp, and Final Boss (Shattered Guardian)
 * - Game Feel: Hitstop (scaled gameplayDelta), Trauma² ShakeRig, FOV punch, squash-and-stretch, pooled 220-particle VFX
 */
(function () {
  'use strict';

  var D = window.MTWorldData;
  var W = D.W, H = D.H, CH = D.CH;

  // Tile indices in our 4x4 (512x512, 128px/tile) procedural PBR block atlas
  var TILE_MAP = {
    grass_top: 0, grass_side: 1, dirt: 2, stone: 3,
    cobble: 4, log_side: 5, log_top: 6, leaves: 7,
    plank: 8, sand: 9, snow: 10, brick: 11,
    coal_ore: 12, iron_ore: 13, crystal_ore: 14, ruin: 15
  };

  function tileForFace(blockName, faceIdx, def) {
    var tx = (def && def.tex) || 'stone';
    if (tx === 'grass') return faceIdx === 2 ? TILE_MAP.grass_top : faceIdx === 3 ? TILE_MAP.dirt : TILE_MAP.grass_side;
    if (tx === 'snow_stone') return faceIdx === 2 ? TILE_MAP.snow : TILE_MAP.stone;
    if (tx === 'log' || tx === 'birch') return (faceIdx === 2 || faceIdx === 3) ? TILE_MAP.log_top : TILE_MAP.log_side;
    if (tx === 'workbench') return faceIdx === 2 ? TILE_MAP.ruin : TILE_MAP.plank;
    if (tx === 'dirt') return TILE_MAP.dirt;
    if (tx === 'stone' || tx === 'smooth' || tx === 'metal') return TILE_MAP.stone;
    if (tx === 'cobble' || tx === 'obsidian') return TILE_MAP.cobble;
    if (tx === 'leaves' || tx === 'berry_bush') return TILE_MAP.leaves;
    if (tx === 'plank' || tx === 'cloth' || tx === 'grid') return TILE_MAP.plank;
    if (tx === 'sand') return TILE_MAP.sand;
    if (tx === 'snow') return TILE_MAP.snow;
    if (tx === 'brick' || tx === 'pillar') return TILE_MAP.brick;
    if (tx === 'coal_ore') return TILE_MAP.coal_ore;
    if (tx === 'iron_ore') return TILE_MAP.iron_ore;
    if (tx === 'crystal_ore' || tx === 'crystal' || tx === 'lamp' || tx === 'torch' || tx === 'campfire') return TILE_MAP.crystal_ore;
    if (tx === 'ruin' || tx === 'mossy' || tx === 'rune' || tx === 'glass') return TILE_MAP.ruin;
    return TILE_MAP.stone;
  }

  // Build crisp procedural 512x512 albedo (neutral grayscale/detail multiplied by vertex color) + bump atlas
  var cachedAtlases = null;
  function getAtlases(THREE) {
    if (cachedAtlases) return cachedAtlases;
    var S = 512, T = 128;
    var cAlb = document.createElement('canvas'); cAlb.width = cAlb.height = S;
    var cBmp = document.createElement('canvas'); cBmp.width = cBmp.height = S;
    var gA = cAlb.getContext('2d'), gB = cBmp.getContext('2d');

    gA.fillStyle = '#d8dde6'; gA.fillRect(0, 0, S, S);
    gB.fillStyle = '#808080'; gB.fillRect(0, 0, S, S);

    function pxHash(x, y, s) { return D.hash2(x, y, s); }

    for (var idx = 0; idx < 16; idx++) {
      var ox = (idx % 4) * T, oy = Math.floor(idx / 4) * T;
      // Base micro-grain so no voxel face ever looks flat plastic
      for (var py = 0; py < T; py += 4) {
        for (var px = 0; px < T; px += 4) {
          var n = pxHash(px, py, idx * 31 + 7);
          var v = Math.round(212 + (n - 0.5) * 34);
          var bv = Math.round(128 + (n - 0.5) * 64);
          gA.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
          gA.fillRect(ox + px, oy + py, 4, 4);
          gB.fillStyle = 'rgb(' + bv + ',' + bv + ',' + bv + ')';
          gB.fillRect(ox + px, oy + py, 4, 4);
        }
      }
      // Subtle beveled block border for crisp voxel readability
      gA.strokeStyle = 'rgba(255,255,255,0.16)'; gA.lineWidth = 2;
      gA.strokeRect(ox + 1, oy + 1, T - 2, T - 2);
      gA.strokeStyle = 'rgba(15,23,42,0.18)';
      gA.strokeRect(ox + 3, oy + 3, T - 6, T - 6);

      if (idx === TILE_MAP.grass_top || idx === TILE_MAP.leaves) {
        // Tufted blades / leaf clusters
        for (var b = 0; b < 42; b++) {
          var bx = ox + Math.floor(pxHash(b, 1, idx) * (T - 12)) + 4;
          var by = oy + Math.floor(pxHash(b, 2, idx) * (T - 14)) + 4;
          gA.fillStyle = b % 3 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(15,35,15,0.22)';
          gA.fillRect(bx, by, 4, 10);
          gB.fillStyle = '#b8b8b8'; gB.fillRect(bx, by, 4, 10);
        }
      } else if (idx === TILE_MAP.grass_side) {
        gA.fillStyle = 'rgba(110,185,75,0.45)';
        gA.fillRect(ox, oy, T, 28);
        for (var fx = 0; fx < T; fx += 8) {
          var fh = 20 + Math.floor(pxHash(fx, 9, 99) * 18);
          gA.fillRect(ox + fx, oy, 8, fh);
        }
      } else if (idx === TILE_MAP.stone || idx === TILE_MAP.cobble) {
        // Stratified stone cracks / cobble joints
        gA.strokeStyle = 'rgba(20,24,34,0.34)'; gA.lineWidth = idx === TILE_MAP.cobble ? 3 : 2;
        var rows = idx === TILE_MAP.cobble ? 4 : 3;
        for (var r = 1; r < rows; r++) {
          var ry = oy + Math.round((T / rows) * r);
          gA.beginPath(); gA.moveTo(ox, ry); gA.lineTo(ox + T, ry); gA.stroke();
          gB.strokeStyle = '#383838'; gB.lineWidth = 3;
          gB.beginPath(); gB.moveTo(ox, ry); gB.lineTo(ox + T, ry); gB.stroke();
        }
        if (idx === TILE_MAP.cobble) {
          for (var cr = 0; cr < 4; cr++) {
            var cx = ox + ((cr % 2) * 32) + 32;
            gA.beginPath(); gA.moveTo(cx, oy + cr * 32); gA.lineTo(cx, oy + (cr + 1) * 32); gA.stroke();
          }
        }
      } else if (idx === TILE_MAP.log_side) {
        for (var lx = 8; lx < T; lx += 14) {
          gA.fillStyle = lx % 28 === 8 ? 'rgba(25,15,8,0.30)' : 'rgba(255,235,205,0.14)';
          gA.fillRect(ox + lx, oy, 6, T);
          gB.fillStyle = '#484848'; gB.fillRect(ox + lx, oy, 5, T);
        }
      } else if (idx === TILE_MAP.log_top) {
        gA.strokeStyle = 'rgba(45,28,14,0.38)'; gA.lineWidth = 4;
        [18, 34, 48].forEach(function (rad) {
          gA.beginPath(); gA.arc(ox + T / 2, oy + T / 2, rad, 0, Math.PI * 2); gA.stroke();
        });
      } else if (idx === TILE_MAP.plank || idx === TILE_MAP.brick) {
        gA.strokeStyle = 'rgba(24,18,12,0.34)'; gA.lineWidth = 3;
        for (var pr = 0; pr < 4; pr++) {
          var py2 = oy + pr * 32;
          gA.beginPath(); gA.moveTo(ox, py2); gA.lineTo(ox + T, py2); gA.stroke();
          var jx = ox + ((pr % 2) * 64) + 32;
          gA.beginPath(); gA.moveTo(jx, py2); gA.lineTo(jx, py2 + 32); gA.stroke();
        }
      } else if (idx === TILE_MAP.coal_ore || idx === TILE_MAP.iron_ore || idx === TILE_MAP.crystal_ore) {
        var speck = idx === TILE_MAP.coal_ore ? '#171923' : idx === TILE_MAP.iron_ore ? '#f6d5b0' : '#a5f3fc';
        for (var sp = 0; sp < 14; sp++) {
          var sx = ox + 14 + Math.floor(pxHash(sp, 3, idx) * (T - 36));
          var sy = oy + 14 + Math.floor(pxHash(sp, 7, idx) * (T - 36));
          gA.fillStyle = speck;
          gA.fillRect(sx, sy, 12, 9);
          gA.fillStyle = 'rgba(255,255,255,0.45)';
          gA.fillRect(sx + 2, sy + 2, 4, 4);
          gB.fillStyle = '#f0f0f0'; gB.fillRect(sx, sy, 12, 9);
        }
      } else if (idx === TILE_MAP.ruin) {
        // Carved geometric ancient rune frame
        gA.strokeStyle = 'rgba(255,255,255,0.34)'; gA.lineWidth = 4;
        gA.strokeRect(ox + 16, oy + 16, T - 32, T - 32);
        gA.beginPath();
        gA.moveTo(ox + T / 2, oy + 24); gA.lineTo(ox + T - 24, oy + T / 2);
        gA.lineTo(ox + T / 2, oy + T - 24); gA.lineTo(ox + 24, oy + T / 2);
        gA.closePath(); gA.stroke();
      }
    }

    var alb = new THREE.CanvasTexture(cAlb);
    alb.colorSpace = THREE.SRGBColorSpace;
    alb.magFilter = THREE.NearestFilter;
    alb.minFilter = THREE.LinearMipmapLinearFilter;
    alb.generateMipmaps = true;

    var bmp = new THREE.CanvasTexture(cBmp);
    bmp.magFilter = THREE.LinearFilter;
    bmp.minFilter = THREE.LinearMipmapLinearFilter;

    cachedAtlases = { albedo: alb, bump: bmp };
    return cachedAtlases;
  }

  // Face table: normal, 4 corners, tangent axes for AO lookup, directional sun shade factor
  var FACES = [
    { n: [1, 0, 0],  v: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], uv: [[0, 0], [0, 1], [1, 1], [1, 0]], s: 0.88 },
    { n: [-1, 0, 0], v: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]], uv: [[0, 0], [0, 1], [1, 1], [1, 0]], s: 0.84 },
    { n: [0, 1, 0],  v: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], uv: [[0, 0], [0, 1], [1, 1], [1, 0]], s: 1.00 },
    { n: [0, -1, 0], v: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]], uv: [[0, 0], [0, 1], [1, 1], [1, 0]], s: 0.58 },
    { n: [0, 0, 1],  v: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]], uv: [[0, 0], [0, 1], [1, 1], [1, 0]], s: 0.94 },
    { n: [0, 0, -1], v: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], uv: [[0, 0], [0, 1], [1, 1], [1, 0]], s: 0.80 }
  ];

  function easeOutBack(t) {
    var c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function pseudoNoise(t, seed) {
    var x = Math.sin(t * 12.9898 + seed * 78.233) * 43758.5453;
    return (x - Math.floor(x)) * 2 - 1;
  }

  function create(canvas, opt) {
    opt = opt || {};
    var THREE = window.THREE;
    if (!THREE) throw new Error('Three.js chưa được nạp (vendor/three/three.bundle.js).');

    var isMobile = (window.innerWidth || 1280) < 760 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    var maxDpr = isMobile ? 1.5 : 2;

    var renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: !isMobile,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    var scene = new THREE.Scene();
    var fogColor = new THREE.Color(0x9dc7ef);
    scene.background = fogColor.clone();
    scene.fog = new THREE.FogExp2(0x9dc7ef, 0.0115);

    if (THREE.RoomEnvironment) {
      var pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
      scene.environmentIntensity = 0.52;
      pmrem.dispose();
    }

    var baseFov = isMobile ? 62 : 56;
    var camera = new THREE.PerspectiveCamera(baseFov, 1.6, 0.12, 240);
    scene.add(camera);

    // ------------------------------------------------------------------ Sky Dome + Lighting + Shadows
    var skyUniforms = {
      uTop:       { value: new THREE.Color(0x2757b8) },
      uHorizon:   { value: new THREE.Color(0xbce0fd) },
      uSunColor:  { value: new THREE.Color(0xfff3c4) },
      uSunDir:    { value: new THREE.Vector3(0.45, 0.65, 0.55).normalize() },
      uNightMix:  { value: 0.0 }
    };
    var skyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(185, 28, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: skyUniforms,
        vertexShader:
          'varying vec3 vDir;\n' +
          'void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'varying vec3 vDir;\n' +
          'uniform vec3 uTop, uHorizon, uSunColor, uSunDir;\n' +
          'uniform float uNightMix;\n' +
          'float shash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' +
          'void main(){\n' +
          '  vec3 d = normalize(vDir);\n' +
          '  float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);\n' +
          '  vec3 col = mix(uHorizon, uTop, pow(h, 0.58));\n' +
          '  float sd = clamp(dot(d, normalize(uSunDir)), 0.0, 1.0);\n' +
          '  col += uSunColor * (smoothstep(0.9965, 0.9992, sd) * 1.35 + pow(sd, 9.0) * 0.24);\n' +
          '  float md = clamp(dot(d, -normalize(uSunDir)), 0.0, 1.0);\n' +
          '  col += vec3(0.75, 0.86, 1.0) * smoothstep(0.9975, 0.9995, md) * uNightMix * 1.15;\n' +
          '  if (uNightMix > 0.05 && d.y > 0.06) {\n' +
          '    vec2 sg = floor(d.xz / max(0.22, d.y) * 52.0);\n' +
          '    float st = step(0.986, shash(sg)) * uNightMix * smoothstep(0.06, 0.35, d.y);\n' +
          '    col += vec3(0.86, 0.92, 1.0) * st;\n' +
          '  }\n' +
          '  gl_FragColor = vec4(col, 1.0);\n' +
          '}'
      })
    );
    skyMesh.frustumCulled = false;
    scene.add(skyMesh);

    var hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3b4d3b, 1.05);
    scene.add(hemiLight);

    var sunLight = new THREE.DirectionalLight(0xfff4d6, 2.35);
    sunLight.castShadow = true;
    var shadowRes = isMobile ? 1024 : 2048;
    sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 110;
    var sBound = 28;
    sunLight.shadow.camera.left = -sBound;
    sunLight.shadow.camera.right = sBound;
    sunLight.shadow.camera.top = sBound;
    sunLight.shadow.camera.bottom = -sBound;
    sunLight.shadow.bias = -0.0007;
    scene.add(sunLight);
    scene.add(sunLight.target);

    // Pooled dynamic PointLights for torches, campfires, lanterns & anchors (max 6 mobile / 8 desktop)
    var maxPointLights = isMobile ? 5 : 8;
    var pointPool = [];
    for (var pl = 0; pl < maxPointLights; pl++) {
      var pt = new THREE.PointLight(0xffb454, 0, 12, 1.7);
      pt.visible = false;
      scene.add(pt);
      pointPool.push(pt);
    }

    // ------------------------------------------------------------------ Shared Materials & Atlases
    var atlases = getAtlases(THREE);
    var matOpaque = new THREE.MeshStandardMaterial({
      map: atlases.albedo,
      bumpMap: atlases.bump,
      bumpScale: 0.035,
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.06
    });
    var matEmissive = new THREE.MeshStandardMaterial({
      map: atlases.albedo,
      vertexColors: true,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: atlases.albedo,
      emissiveIntensity: 0.52,
      roughness: 0.35,
      metalness: 0.18
    });
    var matTrans = new THREE.MeshPhysicalMaterial({
      map: atlases.albedo,
      vertexColors: true,
      transparent: true,
      opacity: 0.48,
      roughness: 0.12,
      metalness: 0.05,
      clearcoat: 0.85,
      depthWrite: false
    });

    // Shimmering Stylized Ocean + Distant Horizon Sea Pillars
    var waterGeo = new THREE.PlaneGeometry(360, 360, 28, 28);
    waterGeo.rotateX(-Math.PI / 2);
    var waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x1d6fa5,
      roughness: 0.16,
      metalness: 0.08,
      clearcoat: 0.9,
      clearcoatRoughness: 0.14,
      transparent: true,
      opacity: 0.84
    });
    var waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.set(W / 2, 2.55, W / 2);
    waterMesh.receiveShadow = true;
    scene.add(waterMesh);

    // Distant horizon stone sea-spires & floating monolith silhouettes (1 InstancedMesh for scale & depth!)
    var spireGeo = new THREE.CylinderGeometry(1.2, 3.4, 18, 6);
    var spireMat = new THREE.MeshStandardMaterial({ color: 0x455a74, roughness: 0.88, metalness: 0.06 });
    var spireInst = new THREE.InstancedMesh(spireGeo, spireMat, 14);
    var dummy = new THREE.Object3D();
    for (var si = 0; si < 14; si++) {
      var sang = (si / 14) * Math.PI * 2 + 0.22;
      var srad = 56 + (si % 3) * 16;
      var sh = 10 + (si % 4) * 5;
      dummy.position.set(W / 2 + Math.cos(sang) * srad, sh * 0.32, W / 2 + Math.sin(sang) * srad);
      dummy.scale.set(1 + (si % 3) * 0.45, sh / 18, 1 + ((si + 1) % 3) * 0.4);
      dummy.rotation.set(0, sang, (si % 2 === 0 ? 0.06 : -0.05));
      dummy.updateMatrix();
      spireInst.setMatrixAt(si, dummy.matrix);
    }
    spireInst.instanceMatrix.needsUpdate = true;
    scene.add(spireInst);

    // ------------------------------------------------------------------ Engine State & Voxel Storage
    var E = {
      canvas: canvas,
      renderer: renderer,
      scene: scene,
      camera: camera,
      level: 1,
      theme: 'meadow',
      seed: 42,
      dayTime: 0.27, // 0..1: 0.25 morning, 0.5 noon, 0.76 dusk, 0.0 midnight
      daySpeed: 1 / 210, // 210s full day-night cycle
      freezeDay: false,
      listeners: {},
      entities: [],
      mobs: [],
      markers: [],
      cursor: null,
      cursorColor: [255, 255, 255],
      crackProgress: 0,
      keys: {},
      joy: { x: 0, y: 0 },
      frozen: false,
      canMove: true,
      pausedForScreenshot: false,
      reducedMotion: false,
      pointerLocked: false,
      fps: 60
    };

    var rng = D.createSeededRandom(E.seed);
    E.setSeed = function (s) {
      E.seed = (Number(s) || 1) | 0;
      rng = D.createSeededRandom(E.seed);
    };
    E.rng = function () { return rng(); };

    var grid = new Uint8Array(W * H * W);
    var IDX = D.IDX, ORDER = D.ORDER;
    var colorOf = {};
    ORDER.forEach(function (k, i) {
      var b = D.blockDef(k);
      colorOf[i + 1] = {
        name: k,
        def: b,
        c: b.c,
        a: b.a || 1,
        glow: b.glow ? 1 : 0,
        light: b.light || 0,
        solid: b.solid !== false,
        shape: b.shape || 'cube'
      };
    });
    var themeColors = null;
    var lightSources = []; // {x,y,z,light,color,kind}

    function gi(x, y, z) { return (y * W + z) * W + x; }
    function inb(x, y, z) { return x >= 0 && y >= 0 && z >= 0 && x < W && y < H && z < W; }

    E.get = function (x, y, z) { return inb(x, y, z) ? grid[gi(x, y, z)] : 0; };
    E.getName = function (x, y, z) { var i = E.get(x, y, z); return i ? ORDER[i - 1] : null; };
    function solidBlock(x, y, z) {
      var i = E.get(Math.floor(x), Math.floor(y), Math.floor(z));
      return i > 0 && colorOf[i].solid;
    }
    E.solid = solidBlock;

    E.groundAt = function (x, z) {
      var xi = Math.floor(x), zi = Math.floor(z);
      for (var y = H - 1; y >= 0; y--) {
        var id = E.get(xi, y, zi);
        if (id && colorOf[id].solid) return y + 1;
      }
      return 0;
    };

    E.lightAt = function (x, y, z) {
      var sunFactor = Math.max(0.08, Math.sin(E.dayTime * Math.PI * 2 - Math.PI * 0.5) * 0.5 + 0.5);
      var skyExposed = true;
      for (var yy = Math.floor(y) + 1; yy < H; yy++) {
        var b = E.get(Math.floor(x), yy, Math.floor(z));
        if (b && colorOf[b].a >= 1 && colorOf[b].solid) { skyExposed = false; break; }
      }
      var lv = skyExposed ? sunFactor : 0.10;
      for (var i = 0; i < lightSources.length; i++) {
        var ls = lightSources[i];
        var dist = Math.hypot(ls.x + 0.5 - x, ls.y + 0.5 - y, ls.z + 0.5 - z);
        if (dist < ls.r) lv = Math.max(lv, (1 - dist / ls.r) * 0.95);
      }
      return Math.min(1, lv);
    };

    E.nearBlock = function (px, py, pz, targetName, radius) {
      var r = Math.ceil(radius || 4.5);
      var x0 = Math.max(0, Math.floor(px - r)), x1 = Math.min(W - 1, Math.ceil(px + r));
      var y0 = Math.max(0, Math.floor(py - r)), y1 = Math.min(H - 1, Math.ceil(py + r));
      var z0 = Math.max(0, Math.floor(pz - r)), z1 = Math.min(W - 1, Math.ceil(pz + r));
      var r2 = (radius || 4.5) * (radius || 4.5);
      for (var y = y0; y <= y1; y++) {
        for (var z = z0; z <= z1; z++) {
          for (var x = x0; x <= x1; x++) {
            if (E.getName(x, y, z) === targetName) {
              var dx = x + 0.5 - px, dy = y + 0.5 - py, dz = z + 0.5 - pz;
              if (dx * dx + dy * dy + dz * dz <= r2) return [x, y, z];
            }
          }
        }
      }
      return null;
    };

    // ------------------------------------------------------------------ Chunk Meshing + Per-Vertex AO + Special Props
    var chunkGroup = new THREE.Group();
    scene.add(chunkGroup);
    var propGroup = new THREE.Group(); // non-cube torches / campfires
    scene.add(propGroup);
    var grassInst = null;

    var dirty = {}, meshes = {};

    function tint(id, x, y, z) {
      var info = colorOf[id], base = info.c;
      if (themeColors && info.name === 'grass') base = themeColors.grass;
      else if (themeColors && info.name === 'dirt') base = themeColors.dirt;
      else if (info.name === 'grass') {
        var bm = D.biomeAt(x, z, E.seed);
        if (bm === 'highlands') base = [92, 146, 78];
        else if (bm === 'ruins') base = [104, 142, 74];
      }
      var n = (D.hash2(x * 3 + y, z * 5 - y, 7 + E.seed) - 0.5) * 0.11;
      return [
        Math.max(0, Math.min(1, (base[0] / 255) * (1 + n))),
        Math.max(0, Math.min(1, (base[1] / 255) * (1 + n))),
        Math.max(0, Math.min(1, (base[2] / 255) * (1 + n)))
      ];
    }

    function vertexAO(x, y, z, n, corner) {
      var dx = corner[0] ? 1 : -1, dy = corner[1] ? 1 : -1, dz = corner[2] ? 1 : -1;
      var s1 = 0, s2 = 0, sc = 0;
      if (n[0] !== 0) {
        s1 = solidBlock(x + n[0], y + dy, z) ? 1 : 0;
        s2 = solidBlock(x + n[0], y, z + dz) ? 1 : 0;
        sc = solidBlock(x + n[0], y + dy, z + dz) ? 1 : 0;
      } else if (n[1] !== 0) {
        s1 = solidBlock(x + dx, y + n[1], z) ? 1 : 0;
        s2 = solidBlock(x, y + n[1], z + dz) ? 1 : 0;
        sc = solidBlock(x + dx, y + n[1], z + dz) ? 1 : 0;
      } else {
        s1 = solidBlock(x + dx, y, z + n[2]) ? 1 : 0;
        s2 = solidBlock(x, y + dy, z + n[2]) ? 1 : 0;
        sc = solidBlock(x + dx, y + dy, z + n[2]) ? 1 : 0;
      }
      var occ = (s1 && s2) ? 3 : (s1 + s2 + sc);
      return [1.0, 0.84, 0.68, 0.50][occ];
    }

    function makeSubMesh(bucket, mat, castShadow) {
      if (!bucket.pos.length) return null;
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(bucket.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.nrm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(bucket.col, 3));
      geo.computeBoundingSphere();
      var m = new THREE.Mesh(geo, mat);
      m.castShadow = !!castShadow;
      m.receiveShadow = true;
      chunkGroup.add(m);
      return m;
    }

    function buildChunk(cx, cz) {
      var op = { pos: [], nrm: [], uv: [], col: [] };
      var em = { pos: [], nrm: [], uv: [], col: [] };
      var tr = { pos: [], nrm: [], uv: [], col: [] };
      var x0 = cx * CH, z0 = cz * CH;
      var pad = 0.004; // prevent atlas bleeding across mip levels

      for (var x = x0; x < x0 + CH; x++) {
        for (var z = z0; z < z0 + CH; z++) {
          for (var y = 0; y < H; y++) {
            var id = grid[gi(x, y, z)];
            if (!id) continue;
            var info = colorOf[id];
            if (info.shape === 'torch' || info.shape === 'campfire') continue; // rendered as authored 3D props
            var col = tint(id, x, y, z), a = info.a;
            var bucket = a < 1 ? tr : info.glow ? em : op;

            for (var f = 0; f < 6; f++) {
              var F = FACES[f];
              var nb = E.get(x + F.n[0], y + F.n[1], z + F.n[2]);
              if (nb) {
                var nbi = colorOf[nb];
                if (nbi.shape === 'cube') {
                  if (nb === id) continue;
                  if (nbi.a >= 1) continue;
                  if (a < 1 && nbi.a < 1) continue;
                }
              }
              if (y === 0 && f === 3) continue;

              var tile = tileForFace(info.name, f, info.def);
              var u0 = (tile % 4) * 0.25 + pad, v0 = (3 - Math.floor(tile / 4)) * 0.25 + pad;
              var uSpan = 0.25 - pad * 2, vSpan = 0.25 - pad * 2;
              var q = [0, 1, 2, 0, 2, 3];

              for (var k = 0; k < 6; k++) {
                var vi = q[k], P = F.v[vi], UV = F.uv[vi];
                var ao = info.glow ? 1.05 : vertexAO(x, y, z, F.n, P) * F.s;
                bucket.pos.push(x + P[0], y + P[1], z + P[2]);
                bucket.nrm.push(F.n[0], F.n[1], F.n[2]);
                bucket.uv.push(u0 + UV[0] * uSpan, v0 + UV[1] * vSpan);
                bucket.col.push(Math.min(1, col[0] * ao), Math.min(1, col[1] * ao), Math.min(1, col[2] * ao));
              }
            }
          }
        }
      }
      return {
        op: makeSubMesh(op, matOpaque, true),
        em: makeSubMesh(em, matEmissive, false),
        tr: makeSubMesh(tr, matTrans, false),
        tris: (op.pos.length + em.pos.length + tr.pos.length) / 9
      };
    }

    function freeChunk(m) {
      if (!m) return;
      ['op', 'em', 'tr'].forEach(function (k) {
        if (m[k]) {
          chunkGroup.remove(m[k]);
          m[k].geometry.dispose();
        }
      });
    }

    // Shared geometries/materials for authored torches, campfires & grass tufts
    var torchStickGeo = new THREE.BoxGeometry(0.14, 0.62, 0.14);
    var torchFlameGeo = new THREE.OctahedronGeometry(0.14, 0);
    var campLogGeo = new THREE.CylinderGeometry(0.09, 0.1, 0.78, 6);
    var torchWoodMat = new THREE.MeshStandardMaterial({ color: 0x7c5329, roughness: 0.85 });
    var flameMat = new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xff8811, emissiveIntensity: 2.2, roughness: 0.2 });
    var anchorBeamGeo = new THREE.CylinderGeometry(0.22, 0.42, 18, 8, 1, true);
    var anchorBeamMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false });
    var grassTuftGeo = new THREE.ConeGeometry(0.22, 0.42, 4);
    var grassTuftMat = new THREE.MeshStandardMaterial({ color: 0x569e3e, roughness: 0.85 });

    var restoredAnchors = {};
    E.setRestoredAnchors = function (map) {
      restoredAnchors = map || {};
      rebuildLightAndProps();
    };

    function rebuildLightAndProps() {
      while (propGroup.children.length) propGroup.remove(propGroup.children[0]);
      lightSources = [];
      var grassPositions = [];

      for (var x = 0; x < W; x++) {
        for (var z = 0; z < W; z++) {
          for (var y = 0; y < H; y++) {
            var id = grid[gi(x, y, z)];
            if (!id) continue;
            var info = colorOf[id];
            if (info.light > 0) {
              var lcol = info.name === 'crystal_ore' || info.name === 'lantern' ? 0x38efdf :
                         info.name === 'anchor_core' ? 0x38bdf8 :
                         info.name === 'lore_tablet' || info.name === 'shard' ? 0xfbbf24 : 0xff9e44;
              lightSources.push({ x: x, y: y, z: z, r: info.light, color: lcol, name: info.name });
            }
            if (info.shape === 'torch') {
              var tg = new THREE.Group();
              tg.position.set(x + 0.5, y, z + 0.5);
              var st = new THREE.Mesh(torchStickGeo, torchWoodMat);
              st.position.y = 0.31;
              var fl = new THREE.Mesh(torchFlameGeo, flameMat);
              fl.position.y = 0.68;
              tg.add(st, fl);
              propGroup.add(tg);
            } else if (info.shape === 'campfire') {
              var cg = new THREE.Group();
              cg.position.set(x + 0.5, y, z + 0.5);
              for (var cl = 0; cl < 3; cl++) {
                var lg = new THREE.Mesh(campLogGeo, torchWoodMat);
                lg.position.y = 0.12;
                lg.rotation.z = Math.PI / 2;
                lg.rotation.y = (cl / 3) * Math.PI;
                cg.add(lg);
              }
              var cfl = new THREE.Mesh(torchFlameGeo, flameMat);
              cfl.scale.set(1.8, 2.2, 1.8);
              cfl.position.y = 0.36;
              cg.add(cfl);
              propGroup.add(cg);
            } else if (info.name === 'anchor_core') {
              // Towering sky-beam on World Anchors (amber/dim before restore, bright emerald-cyan when restored!)
              var anchorObj = D.WORLD_ANCHORS.filter(function (a) { return a.x === x && a.z === z; })[0];
              var isRestored = anchorObj && restoredAnchors[anchorObj.id];
              var bm = new THREE.Mesh(anchorBeamGeo, isRestored
                ? anchorBeamMat
                : new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }));
              bm.position.set(x + 0.5, y + 9.5, z + 0.5);
              propGroup.add(bm);
            } else if (info.name === 'grass' && y + 1 < H && !grid[gi(x, y + 1, z)] && D.hash2(x, z, 881 + E.seed) > 0.84) {
              grassPositions.push([x + 0.25 + D.hash2(x, z, 882) * 0.5, y + 1.18, z + 0.25 + D.hash2(x, z, 883) * 0.5]);
            }
          }
        }
      }

      if (grassInst) { scene.remove(grassInst); grassInst.dispose(); grassInst = null; }
      if (grassPositions.length) {
        var cnt = Math.min(320, grassPositions.length);
        grassInst = new THREE.InstancedMesh(grassTuftGeo, grassTuftMat, cnt);
        for (var gi2 = 0; gi2 < cnt; gi2++) {
          var gp = grassPositions[gi2];
          dummy.position.set(gp[0], gp[1], gp[2]);
          dummy.rotation.set(0, gi2 * 1.1, 0);
          var sc = 0.75 + (gi2 % 4) * 0.15;
          dummy.scale.set(sc, sc, sc);
          dummy.updateMatrix();
          grassInst.setMatrixAt(gi2, dummy.matrix);
        }
        grassInst.instanceMatrix.needsUpdate = true;
        scene.add(grassInst);
      }
    }

    var propsDirty = false;
    function flushDirty(max) {
      var ks = Object.keys(dirty), n = 0;
      for (var i = 0; i < ks.length && n < max; i++, n++) {
        var d = dirty[ks[i]];
        freeChunk(meshes[ks[i]]);
        meshes[ks[i]] = buildChunk(d[0], d[1]);
        delete dirty[ks[i]];
      }
      if (propsDirty && Object.keys(dirty).length === 0) {
        propsDirty = false;
        rebuildLightAndProps();
      }
    }

    E.build = function (level, theme, delta, colors, seed) {
      E.level = level || 1;
      E.theme = theme || 'meadow';
      if (seed !== undefined) E.setSeed(seed);
      themeColors = colors || null;
      grid.fill(0);
      for (var x = 0; x < W; x++) {
        for (var z = 0; z < W; z++) {
          var h = D.groundHeight(x, z, E.level, E.seed);
          for (var y = 0; y < Math.min(H, h + 7); y++) {
            var b = D.baseBlock(x, y, z, E.level, E.theme, E.seed);
            if (b && IDX[b]) grid[gi(x, y, z)] = IDX[b];
          }
        }
      }
      if (delta) {
        delta.forEach(function (v, k) {
          var p = k.split(',');
          var bx = +p[0], by = +p[1], bz = +p[2];
          if (inb(bx, by, bz)) grid[gi(bx, by, bz)] = v ? (IDX[v] || 0) : 0;
        });
      }
      for (var cx = 0; cx < W / CH; cx++) {
        for (var cz = 0; cz < W / CH; cz++) dirty[cx + '_' + cz] = [cx, cz];
      }
      propsDirty = true;
    };

    E.baseName = function (x, y, z) { return D.baseBlock(x, y, z, E.level, E.theme, E.seed); };
    E.setBlock = function (x, y, z, name) {
      if (!inb(x, y, z)) return false;
      grid[gi(x, y, z)] = name ? (IDX[name] || 0) : 0;
      var cx = Math.floor(x / CH), cz = Math.floor(z / CH);
      dirty[cx + '_' + cz] = [cx, cz];
      if (x % CH === 0 && cx > 0) dirty[(cx - 1) + '_' + cz] = [cx - 1, cz];
      if (x % CH === CH - 1 && cx < W / CH - 1) dirty[(cx + 1) + '_' + cz] = [cx + 1, cz];
      if (z % CH === 0 && cz > 0) dirty[cx + '_' + (cz - 1)] = [cx, cz - 1];
      if (z % CH === CH - 1 && cz < W / CH - 1) dirty[cx + '_' + (cz + 1)] = [cx, cz + 1];
      propsDirty = true;
      return true;
    };
    E.flush = function () { flushDirty(1e9); };

    // ------------------------------------------------------------------ Authored Multi-Part Character, NPC, Creature & Boss Rigs
    E.player = {
      x: 32.5, y: 8, z: 34.5,
      vx: 0, vy: 0, vz: 0,
      yaw: 0,
      ground: false,
      sprinting: false,
      skin: { body: [37, 80, 214], head: [246, 214, 186], accent: [13, 138, 114] },
      fx: null,
      pet: null,
      walk: 0,
      tool: 'hand',
      hasShield: false
    };
    E.cam = { yaw: 0, pitch: 0.34, dist: 8.2, firstPerson: false, fov: baseFov };

    function rgbColor(arr) { return new THREE.Color(arr[0] / 255, arr[1] / 255, arr[2] / 255); }

    function makeToolMesh(toolId) {
      var g = new THREE.Group();
      var t = D.TOOLS[toolId] || D.TOOLS.hand;
      if (toolId === 'hand') return g;
      var handleMat = new THREE.MeshStandardMaterial({ color: 0x784f2a, roughness: 0.8 });
      var headMat = new THREE.MeshStandardMaterial({
        color: t.color,
        emissive: t.glow ? new THREE.Color(t.accent) : new THREE.Color(0x000000),
        emissiveIntensity: t.glow ? 0.8 : 0,
        metalness: t.tier >= 3 ? 0.65 : 0.15,
        roughness: t.tier >= 3 ? 0.25 : 0.65
      });
      if (t.kind === 'pickaxe') {
        var hdl = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.56, 0.07), handleMat);
        hdl.position.y = 0.22;
        var bar = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.09, 0.09), headMat);
        bar.position.y = 0.48;
        var tipL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 0.08), headMat);
        tipL.position.set(-0.20, 0.42, 0);
        var tipR = tipL.clone(); tipR.position.x = 0.20;
        g.add(hdl, bar, tipL, tipR);
      } else {
        var grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.20, 0.07), handleMat);
        var guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.09), handleMat);
        guard.position.y = 0.12;
        var blade = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.56, 0.05), headMat);
        blade.position.y = 0.42;
        g.add(grip, guard, blade);
      }
      return g;
    }

    // Layered Explorer Hero Rig (3rd-person)
    var heroRig = (function () {
      var root = new THREE.Group();
      var bodyGroup = new THREE.Group(); // receives squash-and-stretch
      root.add(bodyGroup);

      var matBody = new THREE.MeshStandardMaterial({ color: 0x2550d6, roughness: 0.65 });
      var matSkin = new THREE.MeshStandardMaterial({ color: 0xf6d6ba, roughness: 0.72 });
      var matAccent = new THREE.MeshStandardMaterial({ color: 0x0d8a72, roughness: 0.55 });
      var matPack = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.82 });
      var matDark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.3 });
      var matLantern = new THREE.MeshStandardMaterial({ color: 0xffe082, emissive: 0xffa726, emissiveIntensity: 1.6 });

      var torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.64, 0.30), matBody);
      torso.position.y = 0.92; torso.castShadow = true;
      var scarf = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.13, 0.34), matAccent);
      scarf.position.y = 1.22;
      var pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.20), matPack);
      pack.position.set(0, 0.94, 0.22); pack.castShadow = true;
      var lantern = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.12), matLantern);
      lantern.position.set(0.28, 0.64, 0.10);

      var head = new THREE.Group();
      head.position.y = 1.48;
      var skull = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), matSkin);
      skull.castShadow = true;
      var hair = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.16, 0.49), matDark);
      hair.position.y = 0.19;
      var visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.10, 0.06), matAccent);
      visor.position.set(0, 0.03, -0.24);
      head.add(skull, hair, visor);

      var armL = new THREE.Group(); armL.position.set(-0.35, 1.18, 0);
      var armLMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.18), matBody);
      armLMesh.position.y = -0.24; armLMesh.castShadow = true;
      var shieldMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.40),
        new THREE.MeshStandardMaterial({ color: 0x3b82f6, metalness: 0.55, roughness: 0.3 }));
      shieldMesh.position.set(-0.12, -0.28, -0.06);
      shieldMesh.visible = false;
      armL.add(armLMesh, shieldMesh);

      var armR = new THREE.Group(); armR.position.set(0.35, 1.18, 0);
      var armRMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.18), matBody);
      armRMesh.position.y = -0.24; armRMesh.castShadow = true;
      var toolSocket = new THREE.Group();
      toolSocket.position.set(0, -0.46, -0.10);
      toolSocket.rotation.x = -Math.PI * 0.35;
      armR.add(armRMesh, toolSocket);

      var legL = new THREE.Group(); legL.position.set(-0.14, 0.60, 0);
      var legLMesh = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.60, 0.20), matDark);
      legLMesh.position.y = -0.30; legLMesh.castShadow = true;
      legL.add(legLMesh);

      var legR = new THREE.Group(); legR.position.set(0.14, 0.60, 0);
      var legRMesh = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.60, 0.20), matDark);
      legRMesh.position.y = -0.30; legRMesh.castShadow = true;
      legR.add(legRMesh);

      bodyGroup.add(torso, scarf, pack, lantern, head, armL, armR, legL, legR);
      scene.add(root);

      return {
        root: root, bodyGroup: bodyGroup, head: head, armL: armL, armR: armR, legL: legL, legR: legR,
        toolSocket: toolSocket, shieldMesh: shieldMesh,
        matBody: matBody, matSkin: matSkin, matAccent: matAccent,
        curTool: ''
      };
    })();

    // First-Person Viewmodel attached to camera
    var fpRig = (function () {
      var g = new THREE.Group();
      g.position.set(0.38, -0.34, -0.56);
      g.rotation.set(0.15, -0.35, 0.1);
      var sleeve = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.36, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x2550d6, roughness: 0.65, depthTest: false })
      );
      sleeve.renderOrder = 10;
      var socket = new THREE.Group();
      socket.position.set(0, 0.12, -0.06);
      socket.rotation.x = -0.5;
      g.add(sleeve, socket);
      g.visible = false;
      camera.add(g);
      return { root: g, socket: socket, curTool: '' };
    })();

    function syncEquippedTool() {
      var tid = E.player.tool || 'hand';
      heroRig.shieldMesh.visible = !!E.player.hasShield;
      if (heroRig.curTool !== tid) {
        heroRig.curTool = tid;
        while (heroRig.toolSocket.children.length) heroRig.toolSocket.remove(heroRig.toolSocket.children[0]);
        heroRig.toolSocket.add(makeToolMesh(tid));
      }
      if (fpRig.curTool !== tid) {
        fpRig.curTool = tid;
        while (fpRig.socket.children.length) fpRig.socket.remove(fpRig.socket.children[0]);
        fpRig.socket.add(makeToolMesh(tid));
      }
    }

    // Swing, Squash, Hitstop, Shake & FOV Punch Feel State
    var swingTimer = 0, swingDur = 0.26, swingKind = 'mine';
    var squashT = 1, squashDur = 0.18, squashFrom = 1;
    var hitstopRem = 0, timeScale = 1;
    var trauma = 0, shakeTime = 0, fovPunch = 0;

    E.triggerSwing = function (kind) { swingKind = kind || 'mine'; swingTimer = swingDur; };
    E.hitstop = function (ms, scale) {
      if (E.reducedMotion) return;
      hitstopRem = Math.max(hitstopRem, (ms || 65) / 1000);
      timeScale = scale === undefined ? 0.06 : scale;
    };
    E.addTrauma = function (amt) {
      if (E.reducedMotion) return;
      trauma = Math.min(1, trauma + (amt || 0.2));
    };
    E.punchFov = function (deg) {
      if (E.reducedMotion) return;
      fovPunch = Math.min(9, fovPunch + (deg || 4));
    };
    function triggerSquash(sy) {
      if (E.reducedMotion) return;
      squashFrom = sy; squashT = 0;
    }

    // ------------------------------------------------------------------ NPCs, Fragments, Loot & Zone Markers
    var worldActorsGroup = new THREE.Group();
    scene.add(worldActorsGroup);
    var npcMeshes = new Map();

    function buildNpcMesh(e) {
      var g = new THREE.Group();
      var mBody = new THREE.MeshStandardMaterial({ color: rgbColor(e.color || [220, 220, 235]), roughness: 0.65 });
      var mAcc = new THREE.MeshStandardMaterial({ color: rgbColor(e.accent || [250, 204, 60]), roughness: 0.4, metalness: 0.25 });
      var mSkin = new THREE.MeshStandardMaterial({ color: 0xf5d5b8, roughness: 0.72 });
      var robe = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.05, 0.42), mBody);
      robe.position.y = 0.525; robe.castShadow = true;
      var head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), mSkin);
      head.position.y = 1.28; head.castShadow = true;
      var hat = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.36, 4), mAcc);
      hat.position.y = 1.66; hat.rotation.y = Math.PI / 4;
      var staff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.55, 6), mAcc);
      staff.position.set(0.42, 0.78, -0.10);
      var mark = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 1.8, roughness: 0.2 })
      );
      mark.position.y = 2.25;
      mark.name = 'questMark';
      g.add(robe, head, hat, staff, mark);
      return g;
    }

    function buildFragMesh(colorArr) {
      var g = new THREE.Group();
      var c = rgbColor(colorArr || [255, 214, 60]);
      var core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.30, 0),
        new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.6, roughness: 0.18, metalness: 0.3 })
      );
      var ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.035, 6, 18),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.1 })
      );
      ring.name = 'ring';
      g.add(core, ring);
      return g;
    }

    // ------------------------------------------------------------------ Hostile Creature & Final Boss Factory
    var mobGroup = new THREE.Group();
    scene.add(mobGroup);

    function createMobVisual(kind) {
      var def = D.CREATURES[kind] || D.CREATURES.crawler;
      var root = new THREE.Group();
      var bodyMat = new THREE.MeshStandardMaterial({
        color: rgbColor(def.color),
        roughness: kind === 'wisp' ? 0.2 : 0.68,
        metalness: kind === 'boss_guardian' ? 0.55 : 0.15,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0
      });
      var eyeCol = rgbColor(def.eyeColor);
      var eyeMat = new THREE.MeshStandardMaterial({ color: eyeCol, emissive: eyeCol, emissiveIntensity: 2.2, roughness: 0.2 });

      // Ground danger telegraph ring (hidden until windup!)
      var teleGeo = new THREE.RingGeometry(0.35, def.range, 24);
      teleGeo.rotateX(-Math.PI / 2);
      var teleMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false });
      var teleRing = new THREE.Mesh(teleGeo, teleMat);
      teleRing.position.y = 0.06;
      root.add(teleRing);

      var parts = {};
      if (kind === 'crawler') {
        var thorax = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.36, 0.82), bodyMat);
        thorax.position.y = 0.34; thorax.castShadow = true;
        var head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.30, 0.40), bodyMat);
        head.position.set(0, 0.36, -0.52);
        var eL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.06), eyeMat); eL.position.set(-0.13, 0.40, -0.73);
        var eR = eL.clone(); eR.position.x = 0.13;
        var legs = [];
        for (var li = 0; li < 6; li++) {
          var side = li % 2 === 0 ? -1 : 1;
          var row = Math.floor(li / 2) - 1;
          var leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.10), bodyMat);
          leg.position.set(side * 0.48, 0.22, row * 0.28);
          leg.rotation.z = side * -0.45;
          root.add(leg);
          legs.push(leg);
        }
        root.add(thorax, head, eL, eR);
        parts.legs = legs;
      } else if (kind === 'golem') {
        var torso = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.15, 0.68), bodyMat);
        torso.position.y = 1.05; torso.castShadow = true;
        var core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), eyeMat);
        core.position.set(0, 1.10, -0.34);
        var gHead = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.50, 0.52), bodyMat);
        gHead.position.y = 1.88; gHead.castShadow = true;
        var visor = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.10, 0.06), eyeMat);
        visor.position.set(0, 1.88, -0.28);
        var armL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.18, 0.34), bodyMat);
        armL.position.set(-0.76, 0.96, 0); armL.castShadow = true;
        var armR = armL.clone(); armR.position.x = 0.76;
        var legL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.58, 0.36), bodyMat);
        legL.position.set(-0.28, 0.29, 0);
        var legR = legL.clone(); legR.position.x = 0.28;
        root.add(torso, core, gHead, visor, armL, armR, legL, legR);
        parts.armL = armL; parts.armR = armR; parts.core = core;
      } else if (kind === 'wisp') {
        var wCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), eyeMat);
        wCore.position.y = 1.15;
        var orbit = new THREE.Group(); orbit.position.y = 1.15;
        for (var wi = 0; wi < 3; wi++) {
          var shard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.14), bodyMat);
          var a = (wi / 3) * Math.PI * 2;
          shard.position.set(Math.cos(a) * 0.58, 0, Math.sin(a) * 0.58);
          shard.rotation.z = 0.3;
          orbit.add(shard);
        }
        root.add(wCore, orbit);
        parts.orbit = orbit; parts.core = wCore;
      } else {
        // BOSS: The Shattered Guardian (towering 3.3m ancient construct with rotating runic halos & halberd)
        var bTorso = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.65, 0.86), bodyMat);
        bTorso.position.y = 1.65; bTorso.castShadow = true;
        var bCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 1), eyeMat);
        bCore.position.set(0, 1.72, -0.44);
        var bHead = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.68, 0.68), bodyMat);
        bHead.position.y = 2.82; bHead.castShadow = true;
        var crownL = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.54, 4), eyeMat);
        crownL.position.set(-0.28, 3.36, 0);
        var crownR = crownL.clone(); crownR.position.x = 0.28;
        var bEyes = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.08), eyeMat);
        bEyes.position.set(0, 2.84, -0.36);

        var halo1 = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.055, 6, 24), eyeMat);
        halo1.position.y = 2.05;
        var halo2 = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.045, 6, 20),
          new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 1.8 }));
        halo2.position.y = 2.05; halo2.rotation.x = Math.PI / 3;

        var bArmL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.52, 0.42), bodyMat);
        bArmL.position.set(-1.05, 1.60, 0); bArmL.castShadow = true;
        var bArmR = new THREE.Group(); bArmR.position.set(1.05, 2.15, 0);
        var bArmRMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.52, 0.42), bodyMat);
        bArmRMesh.position.y = -0.55; bArmRMesh.castShadow = true;
        var halberd = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.65, 0.18), eyeMat);
        halberd.position.set(0, -0.65, -0.42);
        halberd.rotation.x = 0.42;
        bArmR.add(bArmRMesh, halberd);

        var bLegL = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.85, 0.46), bodyMat);
        bLegL.position.set(-0.38, 0.42, 0);
        var bLegR = bLegL.clone(); bLegR.position.x = 0.38;

        root.add(bTorso, bCore, bHead, crownL, crownR, bEyes, halo1, halo2, bArmL, bArmR, bLegL, bLegR);
        parts.halo1 = halo1; parts.halo2 = halo2; parts.armR = bArmR; parts.armL = bArmL; parts.core = bCore;
      }

      mobGroup.add(root);
      return { root: root, bodyMat: bodyMat, eyeMat: eyeMat, teleRing: teleRing, teleMat: teleMat, parts: parts };
    }

    E.spawnMob = function (kind, x, z, id) {
      var def = D.CREATURES[kind] || D.CREATURES.crawler;
      var gy = E.groundAt(x, z) || 6;
      var vis = createMobVisual(kind);
      var mob = {
        id: id || ('m_' + Math.floor(rng() * 1e9)),
        kind: kind,
        name: def.name,
        boss: !!def.boss,
        x: x, y: gy, z: z,
        vx: 0, vy: 0, vz: 0,
        yaw: 0,
        hp: def.hp,
        maxHp: def.hp,
        speed: def.speed,
        damage: def.damage,
        range: def.range,
        windup: def.windup,
        cooldown: def.cooldown,
        state: 'chase', // chase | windup | cooldown
        timer: 0,
        hitFlash: 0,
        phase: 1,
        vis: vis
      };
      vis.root.position.set(x, gy, z);
      E.mobs.push(mob);
      return mob;
    };

    E.removeMob = function (mob) {
      var idx = E.mobs.indexOf(mob);
      if (idx >= 0) E.mobs.splice(idx, 1);
      if (mob && mob.vis && mob.vis.root) {
        mobGroup.remove(mob.vis.root);
      }
    };

    E.clearMobs = function () {
      while (E.mobs.length) E.removeMob(E.mobs[0]);
    };

    // ------------------------------------------------------------------ Raycast Cursor Box + Crack Progress Overlay
    var cursorGroup = new THREE.Group();
    var cursorEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.025, 1.025, 1.025)),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 })
    );
    var crackBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.03, 1.03, 1.03),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, wireframe: true, transparent: true, opacity: 0 })
    );
    cursorGroup.add(cursorEdges, crackBox);
    cursorGroup.visible = false;
    scene.add(cursorGroup);

    // ------------------------------------------------------------------ Pooled Instanced Particle VFX (220 particles, 1 draw call!)
    var MAX_PARTICLES = 220;
    var pGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    var pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    var pInst = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    pInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    pInst.frustumCulled = false;
    var pColor = new THREE.Color();
    var particles = [];
    for (var pi = 0; pi < MAX_PARTICLES; pi++) {
      particles.push({ life: 0, max: 1, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, grav: 0, size: 1, r: 1, g: 1, b: 1 });
      dummy.position.set(0, -999, 0); dummy.scale.setScalar(0.001); dummy.updateMatrix();
      pInst.setMatrixAt(pi, dummy.matrix);
      pInst.setColorAt(pi, pColor.setRGB(1, 1, 1));
    }
    scene.add(pInst);
    var pHead = 0;

    function spawnParticle(x, y, z, vx, vy, vz, r, g, b, size, life, grav) {
      var pt2 = particles[pHead];
      pHead = (pHead + 1) % MAX_PARTICLES;
      pt2.x = x; pt2.y = y; pt2.z = z;
      pt2.vx = vx; pt2.vy = vy; pt2.vz = vz;
      pt2.r = r; pt2.g = g; pt2.b = b;
      pt2.size = size || 1;
      pt2.life = pt2.max = life || 0.6;
      pt2.grav = grav === undefined ? 14 : grav;
    }

    E.burstBlock = function (x, y, z, blockName) {
      var def = D.blockDef(blockName) || { c: [180, 180, 180] };
      var cr = def.c[0] / 255, cg = def.c[1] / 255, cb = def.c[2] / 255;
      var cnt = E.reducedMotion ? 6 : 18;
      for (var i = 0; i < cnt; i++) {
        spawnParticle(
          x + 0.2 + rng() * 0.6, y + 0.2 + rng() * 0.6, z + 0.2 + rng() * 0.6,
          (rng() - 0.5) * 4.5, 1.8 + rng() * 3.4, (rng() - 0.5) * 4.5,
          cr, cg, cb, 0.9 + rng() * 0.6, 0.42 + rng() * 0.35, 15
        );
      }
    };

    E.burstHit = function (x, y, z, rgb, count) {
      var c = rgb || [255, 210, 90];
      var cnt = E.reducedMotion ? 5 : (count || 14);
      for (var i = 0; i < cnt; i++) {
        spawnParticle(
          x + (rng() - 0.5) * 0.5, y + 0.6 + rng() * 0.8, z + (rng() - 0.5) * 0.5,
          (rng() - 0.5) * 6.0, 1.5 + rng() * 4.2, (rng() - 0.5) * 6.0,
          c[0] / 255, c[1] / 255, c[2] / 255, 0.85 + rng() * 0.7, 0.35 + rng() * 0.30, 10
        );
      }
    };

    function updateParticles(dt, elapsed) {
      // Spawn subtle dusk/night fireflies & campfire embers
      if (!E.reducedMotion && rng() < 0.35) {
        var isDark = E.dayTime < 0.22 || E.dayTime > 0.74;
        if (isDark) {
          var fx = E.player.x + (rng() - 0.5) * 18;
          var fz = E.player.z + (rng() - 0.5) * 18;
          var fy = E.groundAt(fx, fz) + 0.8 + rng() * 2.4;
          spawnParticle(fx, fy, fz, (rng() - 0.5) * 0.6, 0.25 + rng() * 0.4, (rng() - 0.5) * 0.6, 0.98, 0.92, 0.42, 0.65, 1.8, 0);
        }
        for (var ls = 0; ls < lightSources.length; ls++) {
          var src = lightSources[ls];
          if ((src.name === 'torch' || src.name === 'campfire') && rng() < 0.18) {
            spawnParticle(src.x + 0.5 + (rng() - 0.5) * 0.2, src.y + 0.65, src.z + 0.5 + (rng() - 0.5) * 0.2,
              (rng() - 0.5) * 0.5, 1.1 + rng() * 0.9, (rng() - 0.5) * 0.5, 1.0, 0.62, 0.18, 0.55, 0.65, -0.5);
          }
        }
      }

      var anyDirty = false;
      for (var i = 0; i < MAX_PARTICLES; i++) {
        var p = particles[i];
        if (p.life <= 0) continue;
        anyDirty = true;
        p.life -= dt;
        if (p.life <= 0) {
          dummy.position.set(0, -999, 0); dummy.scale.setScalar(0.001); dummy.updateMatrix();
          pInst.setMatrixAt(i, dummy.matrix);
          continue;
        }
        p.vy -= p.grav * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        var sc = p.size * Math.min(1, (p.life / p.max) * 1.6);
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(elapsed * 3 + i, elapsed * 2, 0);
        dummy.scale.setScalar(Math.max(0.02, sc));
        dummy.updateMatrix();
        pInst.setMatrixAt(i, dummy.matrix);
        pInst.setColorAt(i, pColor.setRGB(p.r, p.g, p.b));
      }
      if (anyDirty) {
        pInst.instanceMatrix.needsUpdate = true;
        if (pInst.instanceColor) pInst.instanceColor.needsUpdate = true;
      }
    }

    // ------------------------------------------------------------------ Physics, Camera & Raycasting
    E.on = function (ev, f) { (E.listeners[ev] = E.listeners[ev] || []).push(f); };
    function emit(ev, a) { (E.listeners[ev] || []).forEach(function (f) { try { f(a); } catch (err) { console.error(err); } }); }

    E.intersectsPlayer = function (x, y, z) {
      var p = E.player, hw = 0.3;
      return x + 1 > p.x - hw && x < p.x + hw && z + 1 > p.z - hw && z < p.z + hw && y + 1 > p.y && y < p.y + 1.75;
    };

    function collides(px, py, pz) {
      var hw = 0.30, x, y, z;
      for (x = Math.floor(px - hw); x <= Math.floor(px + hw); x++) {
        for (z = Math.floor(pz - hw); z <= Math.floor(pz + hw); z++) {
          for (y = Math.floor(py); y <= Math.floor(py + 1.72); y++) {
            if (solidBlock(x, y, z)) return true;
          }
        }
      }
      return false;
    }

    E.spawn = function (x, z) {
      var y = H - 1;
      while (y > 0 && !solidBlock(Math.floor(x), y - 1, Math.floor(z))) y--;
      var p = E.player;
      p.x = x; p.z = z; p.y = y + 0.01;
      p.vx = p.vy = p.vz = 0;
      p.ground = true;
    };

    var jumpReq = false;
    E.jump = function () { jumpReq = true; };
    E.toggleView = function () {
      E.cam.firstPerson = !E.cam.firstPerson;
      if (E.cam.firstPerson) E.cam.pitch = Math.max(-1.25, Math.min(1.25, E.cam.pitch));
      else E.cam.pitch = Math.max(0.08, Math.min(1.35, Math.abs(E.cam.pitch) || 0.34));
      return E.cam.firstPerson;
    };

    function stepPlayer(dt) {
      var p = E.player, k = E.keys;
      var ix = (k.d || k.ArrowRight ? 1 : 0) - (k.a || k.ArrowLeft ? 1 : 0) + E.joy.x;
      var iz = (k.s || k.ArrowDown ? 1 : 0) - (k.w || k.ArrowUp ? 1 : 0) + E.joy.y;
      var l = Math.hypot(ix, iz);
      if (l > 1) { ix /= l; iz /= l; }
      if (E.frozen || !E.canMove) { ix = iz = 0; l = 0; }

      var wantSprint = !!(k.Shift && l > 0.15 && p.canSprint !== false);
      p.sprinting = wantSprint;
      var sp = wantSprint ? 7.8 : 5.2;
      var cy = E.cam.yaw, fx = -Math.sin(cy), fz = -Math.cos(cy), rx = Math.cos(cy), rz = -Math.sin(cy);
      var tx = (rx * ix - fx * iz) * sp;
      var tz = (rz * ix - fz * iz) * sp;

      // Smooth responsive acceleration
      var accel = Math.min(1, dt * 16);
      p.vx += (tx - p.vx) * accel;
      p.vz += (tz - p.vz) * accel;
      if (E.cam.firstPerson) p.yaw = E.cam.yaw;
      else if (l > 0.05) p.yaw = Math.atan2(-tx, -tz);

      var wasGround = p.ground;
      p.vy -= 25 * dt;
      if (p.vy < -30) p.vy = -30;
      if ((jumpReq || k[' ']) && p.ground && !E.frozen) {
        p.vy = 8.4;
        p.ground = false;
        triggerSquash(1.15);
        emit('jump');
      }
      jumpReq = false;

      var nx = p.x + p.vx * dt, blocked = false;
      if (!collides(nx, p.y, p.z)) p.x = nx; else blocked = true;
      var nz = p.z + p.vz * dt;
      if (!collides(p.x, p.y, nz)) p.z = nz; else blocked = true;

      // Auto-step 1-block ledges smoothly when moving
      if (blocked && p.ground && l > 0.28 && !collides(p.x + p.vx * dt * 2.2, p.y + 1.02, p.z + p.vz * dt * 2.2)) {
        p.vy = 6.9;
        p.ground = false;
      }

      var ny = p.y + p.vy * dt;
      p.ground = false;
      if (!collides(p.x, ny, p.z)) {
        p.y = ny;
      } else {
        if (p.vy < -3.5 && !wasGround) {
          triggerSquash(0.88);
          emit('land');
        }
        if (p.vy < 0) {
          p.ground = true;
          var fl = Math.floor(ny) + 1;
          if (!collides(p.x, fl + 0.001, p.z)) p.y = fl + 0.001;
        }
        p.vy = 0;
      }

      p.x = Math.max(0.6, Math.min(W - 0.6, p.x));
      p.z = Math.max(0.6, Math.min(W - 0.6, p.z));
      if (l > 0.08 && p.ground) {
        p.walk += dt * (wantSprint ? 12.5 : 8.8);
        emit('step_tick', dt);
      }
      if (p.y < -10) emit('fell');
    }

    function stepMobs(dt, elapsed) {
      var p = E.player;
      for (var i = E.mobs.length - 1; i >= 0; i--) {
        var m = E.mobs[i];
        var v = m.vis;
        if (m.hitFlash > 0) {
          m.hitFlash = Math.max(0, m.hitFlash - dt * 4.5);
          v.bodyMat.emissive.setRGB(0.95 * m.hitFlash, 0.25 * m.hitFlash, 0.2 * m.hitFlash);
          v.bodyMat.emissiveIntensity = m.hitFlash * 1.8;
        }
        if (m.boss && m.hp < m.maxHp * 0.5 && m.phase === 1) {
          m.phase = 2;
          m.speed *= 1.25;
          m.windup = Math.max(0.55, m.windup * 0.82);
          emit('boss_phase2', m);
        }

        var dx = p.x - m.x, dz = p.z - m.z;
        var dist = Math.hypot(dx, dz) || 0.001;
        m.yaw = Math.atan2(-dx, -dz);

        if (m.state === 'windup') {
          m.timer -= dt;
          var prog = 1 - Math.max(0, m.timer / m.windup);
          v.teleMat.opacity = 0.22 + prog * 0.45;
          v.teleRing.scale.setScalar(0.6 + prog * 0.42);
          if (v.parts.armR) v.parts.armR.rotation.x = -1.25 * prog;
          if (v.parts.armL && v.parts.armL.rotation) v.parts.armL.rotation.x = -1.25 * prog;
          if (m.timer <= 0) {
            v.teleMat.opacity = 0;
            if (dist <= m.range + 0.35 && Math.abs(p.y - m.y) < 2.6) {
              emit('mob_hit_player', { mob: m, damage: m.damage });
            }
            if (m.boss) {
              E.addTrauma(0.38);
              E.burstHit(m.x, m.y, m.z, [56, 224, 212], 18);
            }
            m.state = 'cooldown';
            m.timer = m.cooldown;
          }
        } else if (m.state === 'cooldown') {
          v.teleMat.opacity = 0;
          m.timer -= dt;
          if (v.parts.armR) v.parts.armR.rotation.x *= 0.85;
          if (m.timer <= 0) m.state = 'chase';
        } else {
          v.teleMat.opacity = 0;
          if (dist <= m.range * 0.88 && Math.abs(p.y - m.y) < 2.4) {
            m.state = 'windup';
            m.timer = m.windup;
          } else if (dist < 26) {
            var sp = m.speed;
            var mx = (dx / dist) * sp * dt;
            var mz = (dz / dist) * sp * dt;
            var nextX = Math.max(1.5, Math.min(W - 1.5, m.x + mx));
            var nextZ = Math.max(1.5, Math.min(W - 1.5, m.z + mz));
            var gy = E.groundAt(nextX, nextZ);
            if (gy > 0 && gy - m.y <= 1.5) {
              m.x = nextX; m.z = nextZ; m.y += (gy - m.y) * Math.min(1, dt * 12);
            }
          }
        }

        // Apply knockback decay
        m.x = Math.max(1.2, Math.min(W - 1.2, m.x + m.vx * dt));
        m.z = Math.max(1.2, Math.min(W - 1.2, m.z + m.vz * dt));
        m.vx *= Math.pow(0.02, dt);
        m.vz *= Math.pow(0.02, dt);
        var floorY = E.groundAt(m.x, m.z);
        if (floorY > 0) m.y += (floorY - m.y) * Math.min(1, dt * 10);

        v.root.position.set(m.x, m.y, m.z);
        v.root.rotation.y = m.yaw;
        if (!E.reducedMotion) {
          if (v.parts.legs) {
            for (var l = 0; l < v.parts.legs.length; l++) {
              v.parts.legs[l].rotation.y = Math.sin(elapsed * 11 + l * 1.4) * 0.32;
            }
          }
          if (v.parts.orbit) v.parts.orbit.rotation.y = elapsed * 2.6;
          if (v.parts.halo1) {
            v.parts.halo1.rotation.z = elapsed * 1.1;
            v.parts.halo2.rotation.y = -elapsed * 1.6;
          }
        }
      }
    }

    var raycaster = new THREE.Raycaster();
    var ndcVec = new THREE.Vector2();

    E.ray = function (sx, sy) {
      var r = canvas.getBoundingClientRect();
      if (E.pointerLocked || sx === undefined || sy === undefined) {
        ndcVec.set(0, 0);
      } else {
        ndcVec.set(((sx - r.left) / Math.max(1, r.width)) * 2 - 1, -((sy - r.top) / Math.max(1, r.height)) * 2 + 1);
      }
      raycaster.setFromCamera(ndcVec, camera);
      return {
        o: [raycaster.ray.origin.x, raycaster.ray.origin.y, raycaster.ray.origin.z],
        d: [raycaster.ray.direction.x, raycaster.ray.direction.y, raycaster.ray.direction.z]
      };
    };

    E.pick = function (sx, sy, maxd) {
      var R = E.ray(sx, sy), o = R.o, d = R.d;
      var x = Math.floor(o[0]), y = Math.floor(o[1]), z = Math.floor(o[2]);
      var sx_ = d[0] > 0 ? 1 : -1, sy_ = d[1] > 0 ? 1 : -1, sz_ = d[2] > 0 ? 1 : -1;
      var td = [Math.abs(1 / (d[0] || 1e-9)), Math.abs(1 / (d[1] || 1e-9)), Math.abs(1 / (d[2] || 1e-9))];
      var tm = [
        ((d[0] > 0 ? x + 1 : x) - o[0]) / (d[0] || 1e-9),
        ((d[1] > 0 ? y + 1 : y) - o[1]) / (d[1] || 1e-9),
        ((d[2] > 0 ? z + 1 : z) - o[2]) / (d[2] || 1e-9)
      ];
      var face = [0, 0, 0], t = 0, lim = maxd || 28;
      for (var i = 0; i < 160; i++) {
        if (E.get(x, y, z) && t > 0.05) {
          return { hit: [x, y, z], face: face, name: E.getName(x, y, z), dist: t };
        }
        if (tm[0] < tm[1] && tm[0] < tm[2]) { x += sx_; t = tm[0]; tm[0] += td[0]; face = [-sx_, 0, 0]; }
        else if (tm[1] < tm[2]) { y += sy_; t = tm[1]; tm[1] += td[1]; face = [0, -sy_, 0]; }
        else { z += sz_; t = tm[2]; tm[2] += td[2]; face = [0, 0, -sz_]; }
        if (t > lim) break;
        if ((x < -1 || z < -1 || x > W || z > W || y < -1 || y > H + 2) && t > 4) break;
      }
      return null;
    };

    E.pickCenter = function (maxd) { return E.pick(undefined, undefined, maxd || 6.5); };

    E.pickMob = function (sx, sy, maxd) {
      var R = E.ray(sx, sy);
      var ox = R.o[0], oy = R.o[1], oz = R.o[2];
      var dx = R.d[0], dy = R.d[1], dz = R.d[2];
      var best = null, bestT = maxd || 4.8;
      for (var i = 0; i < E.mobs.length; i++) {
        var m = E.mobs[i];
        var cy = m.y + (m.boss ? 1.65 : 0.75);
        var rad = m.boss ? 1.35 : (m.kind === 'golem' ? 0.95 : 0.78);
        var vx = m.x - ox, vy = cy - oy, vz = m.z - oz;
        var proj = vx * dx + vy * dy + vz * dz;
        if (proj < 0 || proj > bestT) continue;
        var perp2 = (vx * vx + vy * vy + vz * vz) - proj * proj;
        if (perp2 <= rad * rad) { best = m; bestT = proj; }
      }
      // Fallback close melee cone around player forward so 3rd-person combat feels snappy & forgiving
      if (!best) {
        var p = E.player;
        var pfx = -Math.sin(E.cam.yaw), pfz = -Math.cos(E.cam.yaw);
        var bestD = 3.6;
        for (var j = 0; j < E.mobs.length; j++) {
          var m2 = E.mobs[j];
          var mdx = m2.x - p.x, mdz = m2.z - p.z;
          var md = Math.hypot(mdx, mdz);
          var reach = m2.boss ? 4.2 : 3.4;
          if (md < reach && md < bestD && Math.abs(m2.y - p.y) < 2.6) {
            var dot = (mdx / (md || 1)) * pfx + (mdz / (md || 1)) * pfz;
            if (dot > 0.25) { best = m2; bestD = md; }
          }
        }
      }
      return best;
    };

    var projVec = new THREE.Vector3();
    E.project = function (x, y, z) {
      projVec.set(x, y, z);
      projVec.project(camera);
      if (projVec.z > 1) return null;
      var r = canvas.getBoundingClientRect();
      var d = camera.position.distanceTo(new THREE.Vector3(x, y, z));
      return {
        x: (projVec.x * 0.5 + 0.5) * r.width,
        y: (1 - (projVec.y * 0.5 + 0.5)) * r.height,
        d: d
      };
    };

    // ------------------------------------------------------------------ Day/Night Lighting & Dynamic Scene Sync
    var colSkyDayTop = new THREE.Color(0x2352b8), colSkyDayHor = new THREE.Color(0xbce0fd);
    var colSkyDuskTop = new THREE.Color(0x312e81), colSkyDuskHor = new THREE.Color(0xf97316);
    var colSkyNightTop = new THREE.Color(0x060b19), colSkyNightHor = new THREE.Color(0x162447);
    var tmpTop = new THREE.Color(), tmpHor = new THREE.Color();

    function updateDayNight(elapsed) {
      var ang = E.dayTime * Math.PI * 2 - Math.PI * 0.5; // 0.25 = sunrise, 0.5 = noon, 0.75 = sunset, 0/1 = midnight
      var sy = Math.sin(ang), sx = Math.cos(ang);
      skyUniforms.uSunDir.value.set(sx * 0.82, sy, 0.42).normalize();
      skyMesh.position.copy(camera.position);

      var nightMix = Math.max(0, Math.min(1, (-sy + 0.12) / 0.42));
      var duskMix = Math.max(0, 1 - Math.abs(sy) / 0.28);
      skyUniforms.uNightMix.value = nightMix;

      tmpTop.copy(colSkyDayTop).lerp(colSkyDuskTop, duskMix * 0.75).lerp(colSkyNightTop, nightMix);
      tmpHor.copy(colSkyDayHor).lerp(colSkyDuskHor, duskMix * 0.82).lerp(colSkyNightHor, nightMix);
      skyUniforms.uTop.value.copy(tmpTop);
      skyUniforms.uHorizon.value.copy(tmpHor);
      skyUniforms.uSunColor.value.setHex(duskMix > 0.35 ? 0xffb36b : 0xfff3c4);

      scene.fog.color.copy(tmpHor);
      scene.background.copy(tmpHor);

      var p = E.player;
      var lightDir = sy >= -0.05 ? skyUniforms.uSunDir.value : skyUniforms.uSunDir.value.clone().negate();
      sunLight.position.set(p.x + lightDir.x * 46, p.y + Math.max(12, Math.abs(lightDir.y) * 48), p.z + lightDir.z * 46);
      sunLight.target.position.set(p.x, p.y, p.z);
      if (sy >= -0.05) {
        sunLight.color.setHex(duskMix > 0.35 ? 0xffb878 : 0xfff4d6);
        sunLight.intensity = 0.55 + Math.max(0, sy) * 1.95;
      } else {
        sunLight.color.setHex(0x7dd3fc);
        sunLight.intensity = 0.52;
      }
      hemiLight.intensity = 0.42 + (1 - nightMix) * 0.68;
      hemiLight.color.copy(tmpHor).lerp(new THREE.Color(0xffffff), 0.35);

      // Update nearest pooled PointLights with gentle flame flicker
      var sorted = lightSources.slice().sort(function (a, b) {
        var da = (a.x - p.x) * (a.x - p.x) + (a.z - p.z) * (a.z - p.z);
        var db = (b.x - p.x) * (b.x - p.x) + (b.z - p.z) * (b.z - p.z);
        return da - db;
      });
      for (var i = 0; i < pointPool.length; i++) {
        var pl2 = pointPool[i], src = sorted[i];
        if (!src) { pl2.visible = false; pl2.intensity = 0; continue; }
        pl2.visible = true;
        pl2.color.setHex(src.color);
        pl2.distance = src.r + 2;
        var flick = E.reducedMotion ? 1 : (0.92 + Math.sin(elapsed * 9.5 + i * 2.1) * 0.08);
        pl2.intensity = (nightMix * 1.3 + 1.1) * flick;
        pl2.position.set(src.x + 0.5, src.y + 0.85, src.z + 0.5);
      }

      // Gentle ocean shimmer
      waterMat.color.setHex(nightMix > 0.5 ? 0x0e3358 : 0x1d6fa5);
      if (!E.reducedMotion) {
        waterMesh.position.y = 2.52 + Math.sin(elapsed * 1.4) * 0.06;
      }
    }

    function syncVisualActors(realDt, animElapsed) {
      var p = E.player;
      syncEquippedTool();
      heroRig.matBody.color.copy(rgbColor(p.skin.body || [37, 80, 214]));
      heroRig.matSkin.color.copy(rgbColor(p.skin.head || [246, 214, 186]));
      heroRig.matAccent.color.copy(rgbColor(p.skin.accent || [13, 138, 114]));

      heroRig.root.visible = !E.cam.firstPerson;
      fpRig.root.visible = !!E.cam.firstPerson;

      heroRig.root.position.set(p.x, p.y, p.z);
      heroRig.root.rotation.y = p.yaw;

      if (squashT < 1) {
        squashT = Math.min(1, squashT + realDt / squashDur);
        var k = easeOutBack(squashT);
        var sy = squashFrom + (1 - squashFrom) * k;
        var sxz = 1 / Math.sqrt(Math.max(0.5, sy));
        heroRig.bodyGroup.scale.set(sxz, sy, sxz);
      } else {
        heroRig.bodyGroup.scale.set(1, 1, 1);
      }

      var sw = E.reducedMotion ? 0 : Math.sin(p.walk) * (p.sprinting ? 0.65 : 0.45);
      heroRig.legL.rotation.x = sw;
      heroRig.legR.rotation.x = -sw;
      heroRig.armL.rotation.x = -sw * 0.7;

      var swingAngle = 0;
      if (swingTimer > 0) {
        swingTimer = Math.max(0, swingTimer - realDt);
        var sp = 1 - swingTimer / swingDur;
        swingAngle = Math.sin(sp * Math.PI) * (swingKind === 'attack' ? 1.45 : 1.15);
      }
      heroRig.armR.rotation.x = sw * 0.7 - swingAngle;
      if (E.cam.firstPerson) {
        var bob = E.reducedMotion ? 0 : Math.sin(p.walk) * 0.025;
        fpRig.root.position.set(0.38 - swingAngle * 0.08, -0.34 + Math.abs(bob) - swingAngle * 0.06, -0.56 - swingAngle * 0.12);
        fpRig.root.rotation.set(0.15 - swingAngle * 0.85, -0.35 + swingAngle * 0.35, 0.1);
      }

      // Sync NPCs, Fragments, and Zone Markers
      var seenIds = {};
      E.entities.forEach(function (e, idx) {
        if (e.hidden) return;
        var key = e.kind + '_' + (e.id !== undefined ? e.id : idx);
        seenIds[key] = true;
        var m = npcMeshes.get(key);
        if (!m) {
          m = e.kind === 'npc' ? buildNpcMesh(e) : buildFragMesh(e.color);
          worldActorsGroup.add(m);
          npcMeshes.set(key, m);
        }
        if (e.kind === 'npc') {
          m.position.set(e.x, e.y, e.z);
          var dx = p.x - e.x, dz = p.z - e.z;
          m.rotation.y = Math.atan2(dx, dz);
          var qm = m.getObjectByName('questMark');
          if (qm) {
            qm.visible = !!e.mark;
            if (!E.reducedMotion) {
              qm.position.y = 2.28 + Math.sin(animElapsed * 3.8) * 0.12;
              qm.rotation.y = animElapsed * 2.2;
            }
          }
        } else {
          var fy = e.y + 0.55 + (E.reducedMotion ? 0 : Math.sin(animElapsed * 3.2 + idx) * 0.16);
          m.position.set(e.x, fy, e.z);
          if (!E.reducedMotion) m.rotation.y = animElapsed * 1.9;
        }
      });
      npcMeshes.forEach(function (mesh, key) {
        if (!seenIds[key]) {
          worldActorsGroup.remove(mesh);
          npcMeshes.delete(key);
        }
      });

      // Cursor highlight + crack progress
      if (E.cursor) {
        cursorGroup.visible = true;
        cursorGroup.position.set(E.cursor[0] + 0.5, E.cursor[1] + 0.5, E.cursor[2] + 0.5);
        var cc = E.cursorColor || [255, 255, 255];
        cursorEdges.material.color.setRGB(cc[0] / 255, cc[1] / 255, cc[2] / 255);
        if (E.crackProgress > 0.02) {
          crackBox.visible = true;
          crackBox.material.opacity = 0.25 + E.crackProgress * 0.65;
          crackBox.scale.setScalar(1.01 - E.crackProgress * 0.16);
        } else {
          crackBox.visible = false;
        }
      } else {
        cursorGroup.visible = false;
      }
    }

    function updateCamera(realDt) {
      var p = E.player, cm = E.cam;
      if (fovPunch > 0.001) {
        fovPunch *= Math.exp(-realDt / 0.18);
        if (fovPunch < 0.001) fovPunch = 0;
      }
      var sprintFov = p.sprinting && !E.reducedMotion ? 3.5 : 0;
      var targetFov = baseFov + fovPunch + sprintFov;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, realDt * 12);
        camera.updateProjectionMatrix();
      }

      if (cm.firstPerson) {
        var eyeY = p.y + 1.58 + (E.reducedMotion ? 0 : Math.sin(p.walk * 2) * 0.03);
        camera.position.set(p.x, eyeY, p.z);
        camera.rotation.order = 'YXZ';
        camera.rotation.y = cm.yaw;
        camera.rotation.x = -cm.pitch;
        camera.rotation.z = 0;
      } else {
        var cp = Math.cos(cm.pitch);
        var tgtX = p.x, tgtY = p.y + 1.32, tgtZ = p.z;
        var wantX = tgtX + Math.sin(cm.yaw) * cp * cm.dist;
        var wantY = tgtY + Math.sin(cm.pitch) * cm.dist;
        var wantZ = tgtZ + Math.cos(cm.yaw) * cp * cm.dist;
        var eye = [wantX, wantY, wantZ];
        for (var s = 0.2; s <= 1.0; s += 0.05) {
          var ex = tgtX + (wantX - tgtX) * s, ey = tgtY + (wantY - tgtY) * s, ez = tgtZ + (wantZ - tgtZ) * s;
          if (solidBlock(ex, ey, ez)) {
            var safe = Math.max(0.15, s - 0.06);
            eye = [tgtX + (wantX - tgtX) * safe, tgtY + (wantY - tgtY) * safe, tgtZ + (wantZ - tgtZ) * safe];
            break;
          }
        }
        camera.position.set(eye[0], eye[1], eye[2]);
        camera.lookAt(tgtX, tgtY, tgtZ);
      }

      // Trauma² deterministic screenshake AFTER base transform
      if (trauma > 0 && !E.reducedMotion) {
        shakeTime += realDt;
        trauma = Math.max(0, trauma - 1.5 * realDt);
        var sh = trauma * trauma;
        var fq = shakeTime * 30;
        camera.position.x += 0.42 * sh * pseudoNoise(fq, 1);
        camera.position.y += 0.42 * sh * pseudoNoise(fq, 2);
        camera.rotation.z += 0.065 * sh * pseudoNoise(fq, 3);
      }
    }

    function resize() {
      var r = canvas.getBoundingClientRect();
      var w = Math.max(2, Math.floor(r.width)), h = Math.max(2, Math.floor(r.height));
      var dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
    }

    var last = 0, raf = 0, alive = true, elapsed = 0, frameCount = 0, fc = 0, ft = 0;

    function renderFrame() {
      resize();
      renderer.render(scene, camera);
    }

    function frame(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      var realDt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016);
      last = ts;
      frameCount++;
      fc++; ft += realDt;
      if (ft >= 0.75) { E.fps = Math.round(fc / ft); fc = 0; ft = 0; }

      if (E.pausedForScreenshot) {
        flushDirty(16);
        updateDayNight(E.reducedMotion ? 0 : elapsed);
        syncVisualActors(0, E.reducedMotion ? 0 : elapsed);
        updateCamera(0);
        renderFrame();
        emit('frame', { dt: 0, realDt: 0, elapsed: elapsed, frame: frameCount, paused: true });
        return;
      }

      if (hitstopRem > 0) {
        hitstopRem -= realDt;
        if (hitstopRem <= 0) timeScale = 1;
      }
      var gameDt = realDt * timeScale;
      elapsed += gameDt;
      var animElapsed = E.reducedMotion ? 0 : elapsed;

      if (!E.frozen && !E.freezeDay) {
        E.dayTime = (E.dayTime + gameDt * E.daySpeed) % 1;
      }

      stepPlayer(gameDt);
      if (!E.frozen) stepMobs(gameDt, animElapsed);
      flushDirty(4);
      updateParticles(realDt, animElapsed);
      updateDayNight(animElapsed);
      syncVisualActors(realDt, animElapsed);
      updateCamera(realDt);
      renderFrame();

      emit('frame', { dt: gameDt, realDt: realDt, elapsed: elapsed, frame: frameCount, paused: false });
    }

    E.renderOnce = function () {
      flushDirty(64);
      updateDayNight(E.reducedMotion ? 0 : elapsed);
      syncVisualActors(0.016, E.reducedMotion ? 0 : elapsed);
      updateCamera(0.016);
      renderFrame();
    };

    E.setPausedForScreenshot = function (paused) {
      E.pausedForScreenshot = !!paused;
      if (paused) E.renderOnce();
    };

    E.setReducedMotion = function (enabled) {
      E.reducedMotion = !!enabled;
      if (enabled) { trauma = 0; fovPunch = 0; hitstopRem = 0; timeScale = 1; }
      E.renderOnce();
    };

    E.start = function () { if (!raf) { alive = true; last = 0; raf = requestAnimationFrame(frame); } };

    E.stats = function () {
      var info = renderer.info;
      var tris = 0;
      Object.keys(meshes).forEach(function (k) { if (meshes[k]) tris += meshes[k].tris || 0; });
      return {
        triangles: info.render.triangles || Math.round(tris),
        calls: info.render.calls,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
        fps: E.fps || 60,
        chunks: Object.keys(meshes).length,
        frame: frameCount,
        elapsed: elapsed,
        dpr: Math.min(window.devicePixelRatio || 1, maxDpr)
      };
    };

    E.screenshot = function () {
      E.renderOnce();
      return new Promise(function (res) { canvas.toBlob(res, 'image/png'); });
    };

    // ------------------------------------------------------------------ Input Listeners (Pointer-Lock + Drag-Orbit + Touch)
    var drag = null;
    function onPointerLockChange() {
      E.pointerLocked = document.pointerLockElement === canvas;
      emit('pointerlock', E.pointerLocked);
    }
    document.addEventListener('pointerlockchange', onPointerLockChange);

    E.requestPointerLock = function () {
      if (canvas.requestPointerLock && !isMobile) {
        try { canvas.requestPointerLock(); } catch (_) {}
      }
    };

    function down(e) {
      emit('gesture');
      if (E.pointerLocked) {
        emit('down', { x: undefined, y: undefined, button: e.button });
        emit('tap', { x: undefined, y: undefined, button: e.button });
        return;
      }
      if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (_) {} }
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, t: Date.now(), btn: e.button };
      emit('down', { x: e.clientX, y: e.clientY, button: e.button });
    }

    function move(e) {
      if (E.pointerLocked) {
        var mx = e.movementX || 0, my = e.movementY || 0;
        E.cam.yaw -= mx * 0.0028;
        if (E.cam.firstPerson) {
          E.cam.pitch = Math.max(-1.35, Math.min(1.35, E.cam.pitch - my * 0.0026));
        } else {
          E.cam.pitch = Math.max(0.06, Math.min(1.38, E.cam.pitch + my * 0.0026));
        }
        emit('hover', { x: undefined, y: undefined });
        return;
      }
      if (e.pointerType === 'mouse' && !drag) emit('hover', { x: e.clientX, y: e.clientY });
      if (!drag || drag.id !== e.pointerId) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.moved > 5) {
        E.cam.yaw -= dx * 0.006;
        if (E.cam.firstPerson) E.cam.pitch = Math.max(-1.32, Math.min(1.32, E.cam.pitch - dy * 0.005));
        else E.cam.pitch = Math.max(0.06, Math.min(1.38, E.cam.pitch + dy * 0.005));
      }
    }

    function up(e) {
      emit('up', { button: e.button });
      if (E.pointerLocked) return;
      if (!drag || drag.id !== e.pointerId) return;
      var d = drag; drag = null;
      if (d.moved <= 7 && Date.now() - d.t < 550) {
        emit('tap', { x: e.clientX, y: e.clientY, button: d.btn });
      }
    }

    function cancelPtr() {
      drag = null;
      emit('up', { button: 0 });
    }

    function wheel(e) {
      e.preventDefault();
      if (E.cam.firstPerson && e.deltaY > 0) { E.cam.firstPerson = false; E.cam.dist = 4.5; return; }
      E.cam.dist = Math.max(2.6, Math.min(22, E.cam.dist + e.deltaY * 0.01));
    }

    function kd(e) {
      if (/INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '')) return;
      var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') E.keys.Shift = true;
      E.keys[k] = true;
      if (k === ' ' || k.indexOf('Arrow') === 0) e.preventDefault();
      emit('gesture');
      emit('key', k);
    }

    function ku(e) {
      var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      E.keys[k] = false;
      if (k === 'Shift' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') E.keys.Shift = false;
    }

    function onBlur() {
      E.keys = {};
      E.joy.x = E.joy.y = 0;
      drag = null;
      emit('up', { button: 0 });
    }

    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', cancelPtr);
    canvas.addEventListener('lostpointercapture', cancelPtr);
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    canvas.style.touchAction = 'none';
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', onBlur);

    E.destroy = function () {
      alive = false;
      cancelAnimationFrame(raf);
      raf = 0;
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', onBlur);
      if (document.pointerLockElement === canvas && document.exitPointerLock) {
        try { document.exitPointerLock(); } catch (_) {}
      }
      E.clearMobs();
      Object.keys(meshes).forEach(function (k) { freeChunk(meshes[k]); });
      meshes = {};
      if (grassInst) { grassInst.dispose(); grassInst = null; }
      spireInst.dispose();
      pInst.dispose();
      waterGeo.dispose();
      renderer.dispose();
    };

    return E;
  }

  window.MTVoxel = { create: create };
})();
