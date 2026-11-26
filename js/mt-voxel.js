/*
 * MTVoxel — Authentic Minecraft Resource-Pack Voxel Renderer, True Ledge-Lock Sneak Physics,
 * Creative Flight, Inter-Dimensional Portals, Curriculum NPCs & Swooping 3D Ender Dragon Engine.
 *
 * Powered by Three.js + `./assets/resourcepack/assets/minecraft/textures/` (`window.MTBlockModels`).
 */
(function () {
  'use strict';

  var BM = window.MTBlockModels;
  var D = window.MTWorldData;
  var W = D.W, H = D.H, CH = D.CH;

  // Exact right-handed CCW face definitions so all 6 faces render upright & un-mirrored!
  // Corners 0..3 correspond to: bottom-left (u0,vBot), bottom-right (u1,vBot), top-right (u1,vTop), top-left (u0,vTop).
  var CUBE_FACES = [
    { key: 'east',   n: [ 1,  0,  0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.76 },
    { key: 'west',   n: [-1,  0,  0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.76 },
    { key: 'top',    n: [ 0,  1,  0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], shade: 1.00 },
    { key: 'bottom', n: [ 0, -1,  0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.54 },
    { key: 'south',  n: [ 0,  0,  1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.88 },
    { key: 'north',  n: [ 0,  0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.84 }
  ];

  var QUAD_INDICES = [0, 1, 2, 0, 2, 3];

  function createSeededRng(seed) {
    var s = (Number(seed) || 42) >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function create(canvas, opt) {
    opt = opt || {};
    var THREE = window.THREE;
    if (!THREE) throw new Error('Three.js chưa được nạp (vendor/three/three.bundle.js).');
    BM = window.MTBlockModels;
    D = window.MTWorldData;

    var isMobile = (window.innerWidth || 1280) < 860 ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
      ((window.navigator && Number(window.navigator.maxTouchPoints)) > 0);
    var maxDpr = isMobile ? 1.25 : 2.0;
    var renderDistChunks = isMobile ? 4 : 6;
    var activeMaxLights = isMobile ? 4 : 8;

    var renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: !isMobile,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = !isMobile;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    var scene = new THREE.Scene();
    var fogColor = new THREE.Color(0xbbe0ff);
    scene.background = fogColor.clone();
    var initMaxDist = renderDistChunks * CH;
    scene.fog = new THREE.Fog(0xbbe0ff, initMaxDist * 0.46, initMaxDist * 1.04);

    if (THREE.RoomEnvironment) {
      var pmrem = new THREE.PMREMGenerator(renderer);
      var roomEnv = new THREE.RoomEnvironment();
      scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
      scene.environmentIntensity = 0.28;
      roomEnv.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      pmrem.dispose();
    }

    var baseFov = isMobile ? 68 : 65;
    var camera = new THREE.PerspectiveCamera(baseFov, 1.6, 0.1, 260);
    camera.rotation.order = 'YXZ';
    scene.add(camera);

    // ------------------------------------------------------------------ Sky Dome + Dimension Atmosphere
    var skyUniforms = {
      uTop:      { value: new THREE.Color(0x3b78e7) },
      uHorizon:  { value: new THREE.Color(0xbbe0ff) },
      uSunColor: { value: new THREE.Color(0xfff4cc) },
      uSunDir:   { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() },
      uStarMix:  { value: 0.0 }
    };
    var skyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(200, 24, 16),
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
          'uniform float uStarMix;\n' +
          'float shash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' +
          'void main(){\n' +
          '  vec3 d = normalize(vDir);\n' +
          '  float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);\n' +
          '  vec3 col = mix(uHorizon, uTop, pow(h, 0.62));\n' +
          '  float sd = clamp(dot(d, normalize(uSunDir)), 0.0, 1.0);\n' +
          '  col += uSunColor * (smoothstep(0.996, 0.9992, sd) * (1.2 - uStarMix * 0.9) + pow(sd, 10.0) * 0.18);\n' +
          '  if (uStarMix > 0.05 && abs(d.y) > 0.04) {\n' +
          '    vec2 sg = floor(d.xz / max(0.24, abs(d.y)) * 48.0);\n' +
          '    float st = step(0.984, shash(sg)) * uStarMix * smoothstep(0.04, 0.32, abs(d.y));\n' +
          '    col += vec3(0.86, 0.78, 1.0) * st;\n' +
          '  }\n' +
          '  gl_FragColor = vec4(col, 1.0);\n' +
          '}'
      })
    );
    skyMesh.frustumCulled = false;
    scene.add(skyMesh);

    var hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x3f4d3b, 1.15);
    scene.add(hemiLight);

    var sunLight = new THREE.DirectionalLight(0xfff5dc, 2.05);
    sunLight.castShadow = !isMobile;
    var shadowRes = isMobile ? 1024 : 2048;
    sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 120;
    var sBound = 32;
    sunLight.shadow.camera.left = -sBound;
    sunLight.shadow.camera.right = sBound;
    sunLight.shadow.camera.top = sBound;
    sunLight.shadow.camera.bottom = -sBound;
    sunLight.shadow.bias = -0.0006;
    scene.add(sunLight);
    scene.add(sunLight.target);

    // Pooled flickering PointLights for torches, glowstone, crying obsidian, portals & crystals
    var maxPointLights = isMobile ? 5 : 8;
    var pointPool = [];
    for (var pl = 0; pl < maxPointLights; pl++) {
      var pt = new THREE.PointLight(0xffbb55, 0, 12, 1.6);
      pt.visible = false;
      scene.add(pt);
      pointPool.push(pt);
    }

    // Distant ocean / lava / void plane outside the 64x64 chunk island
    var horizonPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 420),
      new THREE.MeshStandardMaterial({
        color: 0x2a66c8,
        roughness: 0.22,
        metalness: 0.08,
        transparent: true,
        opacity: 0.86
      })
    );
    horizonPlane.rotation.x = -Math.PI / 2;
    horizonPlane.position.set(W / 2, 4.82, W / 2);
    scene.add(horizonPlane);

    // Placeholder 1x1 white texture until `MTBlockModels.buildTextureAtlas(THREE)` resolves (~25ms)
    var placeholderCanvas = document.createElement('canvas');
    placeholderCanvas.width = placeholderCanvas.height = 4;
    var pctx = placeholderCanvas.getContext('2d');
    pctx.fillStyle = '#ffffff';
    pctx.fillRect(0, 0, 4, 4);
    var placeholderTex = new THREE.CanvasTexture(placeholderCanvas);
    placeholderTex.magFilter = THREE.NearestFilter;
    placeholderTex.minFilter = THREE.NearestFilter;

    var matOpaque = new THREE.MeshStandardMaterial({
      map: placeholderTex,
      vertexColors: true,
      roughness: 0.90,
      metalness: 0.02
    });
    var matCutout = new THREE.MeshStandardMaterial({
      map: placeholderTex,
      vertexColors: true,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0.02
    });
    var matTranslucent = new THREE.MeshStandardMaterial({
      map: placeholderTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
      side: THREE.DoubleSide,
      roughness: 0.18,
      metalness: 0.08
    });

    // ------------------------------------------------------------------ Engine State
    var E = {
      canvas: canvas,
      renderer: renderer,
      scene: scene,
      camera: camera,
      atlas: null,
      panoramaCube: null,
      dimension: 'overworld',
      seed: 42,
      dayTime: 0.30,
      daySpeed: 1 / 300,
      freezeDay: false,
      canFlyCreative: false,
      autoJump: isMobile,
      graphicsPreset: isMobile ? 'medium' : 'high',
      renderDistanceChunks: renderDistChunks,
      invertY: false,
      sensitivity: 1.0,
      reducedMotion: false,
      pausedForScreenshot: false,
      frozen: false,
      pointerLocked: false,
      keys: {},
      joy: { x: 0, y: 0 },
      listeners: {},
      npcs: [],
      crystals: [],
      portals: [],
      dragonActive: false,
      dragonVulnerable: false,
      portalCooldown: 0,
      cursor: null,
      crackProgress: 0,
      fps: 60
    };

    var rng = createSeededRng(E.seed);
    E.setSeed = function (s) {
      E.seed = (Number(s) || 42) | 0;
      rng = createSeededRng(E.seed);
    };
    E.rng = function () { return rng(); };

    function on(ev, fn) {
      (E.listeners[ev] = E.listeners[ev] || []).push(fn);
    }
    function emit(ev, payload) {
      (E.listeners[ev] || []).forEach(function (fn) {
        try { fn(payload); } catch (err) { console.error(err); }
      });
    }
    E.on = on;
    E.emit = emit;

    // Load resource-pack Texture Atlas & optional Title Panorama asynchronously
    E.ready = BM.buildTextureAtlas(THREE).then(function (built) {
      E.atlas = built;
      matOpaque.map = built.texture;
      matCutout.map = built.texture;
      matTranslucent.map = built.texture;
      matOpaque.needsUpdate = true;
      matCutout.needsUpdate = true;
      matTranslucent.needsUpdate = true;
      markAllChunksDirty();
      flushDirty(100);
      BM.loadPanoramaCubeTexture(THREE).then(function (cube) {
        E.panoramaCube = cube;
      }).catch(function () {});
      return built;
    });

    // ------------------------------------------------------------------ Voxel Grid & Base Terrain Storage
    var grid = new Uint8Array(W * H * W);
    var baseGrid = new Uint8Array(W * H * W);
    var BLOCKS = BM.BLOCKS;
    var ORDER = BM.BLOCK_ORDER;
    var IDX = BM.IDX_BY_ID;
    var lightSources = [];

    function gi(x, y, z) { return (y * W + z) * W + x; }
    function inb(x, y, z) { return x >= 0 && y >= 0 && z >= 0 && x < W && y < H && z < W; }

    function blockDefByNum(numId) {
      if (!numId) return null;
      var id = ORDER[numId];
      return id ? BLOCKS[id] : null;
    }

    E.get = function (x, y, z) { return inb(x, y, z) ? grid[gi(x, y, z)] : 0; };
    E.getName = function (x, y, z) {
      var n = E.get(x, y, z);
      return n ? ORDER[n] : null;
    };
    E.baseName = function (x, y, z) {
      if (!inb(x, y, z)) return null;
      var n = baseGrid[gi(x, y, z)];
      return n ? ORDER[n] : null;
    };

    function isSolidAt(x, y, z) {
      var xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
      var num = E.get(xi, yi, zi);
      if (!num) return false;
      var def = blockDefByNum(num);
      return !!(def && def.solid);
    }
    E.solid = isSolidAt;

    E.groundAt = function (x, z) {
      var xi = Math.max(0, Math.min(W - 1, Math.floor(x)));
      var zi = Math.max(0, Math.min(W - 1, Math.floor(z)));
      for (var y = H - 1; y >= 0; y--) {
        var num = E.get(xi, y, zi);
        if (num) {
          var def = blockDefByNum(num);
          if (def && def.solid) return y + 1;
        }
      }
      return 0;
    };

    // ------------------------------------------------------------------ Chunk Mesher (Cubes + Custom Non-Cube Models)
    var chunkGroup = new THREE.Group();
    scene.add(chunkGroup);
    var dirty = {};
    var meshes = {};

    function markAllChunksDirty() {
      for (var cx = 0; cx < W / CH; cx++) {
        for (var cz = 0; cz < W / CH; cz++) {
          dirty[cx + '_' + cz] = [cx, cz];
        }
      }
    }

    function uvOf(tileKey) {
      if (E.atlas && E.atlas.uvByTile && E.atlas.uvByTile[tileKey]) {
        return E.atlas.uvByTile[tileKey];
      }
      return { u0: 0, u1: 1, vTop: 1, vBot: 0 };
    }

    function pushQuad(bucket, p0, p1, p2, p3, nrm, u0, u1, vBot, vTop, r, g, b) {
      var pts = [p0, p1, p2, p3];
      var uvs = [[u0, vBot], [u1, vBot], [u1, vTop], [u0, vTop]];
      for (var i = 0; i < 6; i++) {
        var idx = QUAD_INDICES[i];
        var P = pts[idx], U = uvs[idx];
        bucket.pos.push(P[0], P[1], P[2]);
        bucket.nrm.push(nrm[0], nrm[1], nrm[2]);
        bucket.uv.push(U[0], U[1]);
        bucket.col.push(r, g, b);
      }
    }

    function pushBoxElement(bucket, x0, y0, z0, x1, y1, z1, facesUv, brightness) {
      var br = brightness || 1.0;
      for (var f = 0; f < 6; f++) {
        var F = CUBE_FACES[f];
        var uv = facesUv[F.key] || facesUv.north;
        var sh = Math.min(1.15, F.shade * br);
        var pts = F.c.map(function ( corner ) {
          return [
            corner[0] ? x1 : x0,
            corner[1] ? y1 : y0,
            corner[2] ? z1 : z0
          ];
        });
        pushQuad(bucket, pts[0], pts[1], pts[2], pts[3], F.n, uv.u0, uv.u1, uv.vBot, uv.vTop, sh, sh, sh);
      }
    }

    function vertexAO(x, y, z, n, corner) {
      var dx = corner[0] ? 1 : -1;
      var dy = corner[1] ? 1 : -1;
      var dz = corner[2] ? 1 : -1;
      var s1 = 0, s2 = 0, sc = 0;
      if (n[0] !== 0) {
        s1 = isSolidAt(x + n[0], y + dy, z) ? 1 : 0;
        s2 = isSolidAt(x + n[0], y, z + dz) ? 1 : 0;
        sc = isSolidAt(x + n[0], y + dy, z + dz) ? 1 : 0;
      } else if (n[1] !== 0) {
        s1 = isSolidAt(x + dx, y + n[1], z) ? 1 : 0;
        s2 = isSolidAt(x, y + n[1], z + dz) ? 1 : 0;
        sc = isSolidAt(x + dx, y + n[1], z + dz) ? 1 : 0;
      } else {
        s1 = isSolidAt(x + dx, y, z + n[2]) ? 1 : 0;
        s2 = isSolidAt(x, y + dy, z + n[2]) ? 1 : 0;
        sc = isSolidAt(x + dx, y + dy, z + n[2]) ? 1 : 0;
      }
      var occ = (s1 && s2) ? 3 : (s1 + s2 + sc);
      return [1.0, 0.86, 0.72, 0.56][occ];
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
      var cut = { pos: [], nrm: [], uv: [], col: [] };
      var tr = { pos: [], nrm: [], uv: [], col: [] };
      var chunkLights = [];
      var x0 = cx * CH, z0 = cz * CH;

      for (var x = x0; x < x0 + CH; x++) {
        for (var z = z0; z < z0 + CH; z++) {
          for (var y = 0; y < H; y++) {
            var num = grid[gi(x, y, z)];
            if (!num) continue;
            var def = blockDefByNum(num);
            if (!def) continue;

            if (def.light >= 8) {
              chunkLights.push({
                x: x + 0.5,
                y: y + 0.55,
                z: z + 0.5,
                light: def.light,
                color: def.lightColor || 0xffbb55,
                id: def.id
              });
            }

            var model = def.model;
            if (model === 'cube') {
              var bucket = def.translucent ? tr : def.cutout ? cut : op;
              var isGlow = def.light >= 10;
              for (var f = 0; f < 6; f++) {
                var F = CUBE_FACES[f];
                if (y === 0 && f === 3) continue;
                var nbNum = E.get(x + F.n[0], y + F.n[1], z + F.n[2]);
                if (nbNum) {
                  var nbDef = blockDefByNum(nbNum);
                  if (nbDef) {
                    if (nbDef.opaque) continue;
                    if ((def.id === 'glass' || def.id === 'ice') && nbNum === num) continue;
                  }
                }
                var uv = uvOf(def.faces[F.key]);
                var uvs = [[uv.u0, uv.vBot], [uv.u1, uv.vBot], [uv.u1, uv.vTop], [uv.u0, uv.vTop]];
                for (var k = 0; k < 6; k++) {
                  var ci = QUAD_INDICES[k];
                  var C = F.c[ci];
                  var U = uvs[ci];
                  var sh = isGlow ? 1.08 : (vertexAO(x, y, z, F.n, C) * F.shade);
                  bucket.pos.push(x + C[0], y + C[1], z + C[2]);
                  bucket.nrm.push(F.n[0], F.n[1], F.n[2]);
                  bucket.uv.push(U[0], U[1]);
                  bucket.col.push(sh, sh, sh);
                }
              }
            } else if (model === 'liquid') {
              // Animated blue-tinted water (`14/16` top height when exposed to air)
              var aboveWater = E.get(x, y + 1, z) === num;
              var yTop = aboveWater ? y + 1.0 : y + 0.875;
              var uvStill = uvOf(def.faces.top);
              var uvFlow = uvOf(def.faces.north);
              if (!aboveWater) {
                pushQuad(tr, [x, yTop, z + 1], [x + 1, yTop, z + 1], [x + 1, yTop, z], [x, yTop, z], [0, 1, 0], uvStill.u0, uvStill.u1, uvStill.vBot, uvStill.vTop, 0.98, 0.98, 1.0);
              }
              for (var wf = 0; wf < 6; wf++) {
                if (wf === 2 || wf === 3) continue;
                var WF = CUBE_FACES[wf];
                var wnb = E.get(x + WF.n[0], y + WF.n[1], z + WF.n[2]);
                if (wnb === num) continue;
                var wnbDef = blockDefByNum(wnb);
                if (wnbDef && wnbDef.opaque) continue;
                var wpts = WF.c.map(function (c) {
                  return [x + c[0], c[1] ? yTop : y, z + c[2]];
                });
                pushQuad(tr, wpts[0], wpts[1], wpts[2], wpts[3], WF.n, uvFlow.u0, uvFlow.u1, uvFlow.vBot, uvFlow.vTop, 0.86, 0.90, 0.98);
              }
            } else if (model === 'cross_quad') {
              var uvA = uvOf(def.faces.north);
              var uvB = def.id === 'fire' ? uvOf('fire_1.png') : uvA;
              var cSh = def.light > 0 ? 1.12 : 0.94;
              pushQuad(cut,
                [x + 0.08, y, z + 0.08], [x + 0.92, y, z + 0.92],
                [x + 0.92, y + 1, z + 0.92], [x + 0.08, y + 1, z + 0.08],
                [0, 1, 0], uvA.u0, uvA.u1, uvA.vBot, uvA.vTop, cSh, cSh, cSh
              );
              pushQuad(cut,
                [x + 0.08, y, z + 0.92], [x + 0.92, y, z + 0.08],
                [x + 0.92, y + 1, z + 0.08], [x + 0.08, y + 1, z + 0.92],
                [0, 1, 0], uvB.u0, uvB.u1, uvB.vBot, uvB.vTop, cSh, cSh, cSh
              );
            } else if (model === 'torch') {
              // Authentic Minecraft 2/16 x 10/16 x 2/16 centered torch mapped to center texels of `torch.png`!
              var tuv = uvOf('torch.png');
              var uSpan = tuv.u1 - tuv.u0;
              var vSpan = tuv.vTop - tuv.vBot;
              var sideSub = {
                u0: tuv.u0 + uSpan * (7 / 16),
                u1: tuv.u0 + uSpan * (9 / 16),
                vBot: tuv.vBot,
                vTop: tuv.vBot + vSpan * (10 / 16)
              };
              var topSub = {
                u0: tuv.u0 + uSpan * (7 / 16),
                u1: tuv.u0 + uSpan * (9 / 16),
                vBot: tuv.vBot + vSpan * (8 / 16),
                vTop: tuv.vBot + vSpan * (10 / 16)
              };
              pushBoxElement(cut, x + 0.4375, y, z + 0.4375, x + 0.5625, y + 0.625, z + 0.5625, {
                top: topSub, bottom: sideSub, north: sideSub, south: sideSub, east: sideSub, west: sideSub
              }, 1.15);
            } else if (model === 'trapdoor') {
              var trUv = uvOf(def.faces.top);
              pushBoxElement(cut, x, y, z, x + 1, y + 0.1875, z + 1, {
                top: trUv, bottom: trUv, north: trUv, south: trUv, east: trUv, west: trUv
              }, 0.95);
            } else if (model === 'door') {
              var dBotUv = uvOf(def.faces.bottom);
              var dTopUv = uvOf(def.faces.top);
              pushBoxElement(cut, x, y, z + 0.406, x + 1, y + 1, z + 0.594, {
                top: dBotUv, bottom: dBotUv, north: dBotUv, south: dBotUv, east: dBotUv, west: dBotUv
              }, 0.95);
              pushBoxElement(cut, x, y + 1, z + 0.406, x + 1, y + 2, z + 0.594, {
                top: dTopUv, bottom: dTopUv, north: dTopUv, south: dTopUv, east: dTopUv, west: dTopUv
              }, 0.95);
            } else if (model === 'ladder') {
              var lUv = uvOf('ladder.png');
              if (isSolidAt(x - 1, y, z)) {
                var lxW = x + 0.06;
                pushQuad(cut, [lxW, y, z], [lxW, y, z + 1], [lxW, y + 1, z + 1], [lxW, y + 1, z], [1, 0, 0], lUv.u0, lUv.u1, lUv.vBot, lUv.vTop, 0.95, 0.95, 0.95);
              } else if (isSolidAt(x + 1, y, z)) {
                var lxE = x + 0.94;
                pushQuad(cut, [lxE, y, z + 1], [lxE, y, z], [lxE, y + 1, z], [lxE, y + 1, z + 1], [-1, 0, 0], lUv.u0, lUv.u1, lUv.vBot, lUv.vTop, 0.95, 0.95, 0.95);
              } else {
                var lz = isSolidAt(x, y, z - 1) ? z + 0.06 : isSolidAt(x, y, z + 1) ? z + 0.94 : z + 0.08;
                pushQuad(cut, [x, y, lz], [x + 1, y, lz], [x + 1, y + 1, lz], [x, y + 1, lz], [0, 0, 1], lUv.u0, lUv.u1, lUv.vBot, lUv.vTop, 0.95, 0.95, 0.95);
              }
            } else if (model === 'rail') {
              var rUv = uvOf(def.faces.top);
              var ry = y + 0.0625;
              pushQuad(cut, [x, ry, z + 1], [x + 1, ry, z + 1], [x + 1, ry, z], [x, ry, z], [0, 1, 0], rUv.u0, rUv.u1, rUv.vBot, rUv.vTop, 0.95, 0.95, 0.95);
            } else if (model === 'signpost') {
              var pUv = uvOf('oak_log.png');
              var bUv = uvOf('oak_planks.png');
              pushBoxElement(op, x + 0.43, y, z + 0.43, x + 0.57, y + 0.56, z + 0.57, { north: pUv, south: pUv, east: pUv, west: pUv, top: pUv, bottom: pUv }, 0.92);
              pushBoxElement(op, x + 0.08, y + 0.48, z + 0.43, x + 0.92, y + 0.94, z + 0.57, { north: bUv, south: bUv, east: bUv, west: bUv, top: bUv, bottom: bUv }, 1.0);
            } else if (model === 'dragon_egg') {
              var eUv1 = uvOf('crying_obsidian.png');
              var eUv2 = uvOf('obsidian.png');
              var eFaces1 = { top: eUv1, bottom: eUv2, north: eUv1, south: eUv2, east: eUv2, west: eUv1 };
              var eFaces2 = { top: eUv2, bottom: eUv2, north: eUv2, south: eUv1, east: eUv1, west: eUv2 };
              pushBoxElement(op, x + 0.14, y,        z + 0.14, x + 0.86, y + 0.28, z + 0.86, eFaces2, 1.05);
              pushBoxElement(op, x + 0.20, y + 0.28, z + 0.20, x + 0.80, y + 0.58, z + 0.80, eFaces1, 1.12);
              pushBoxElement(op, x + 0.27, y + 0.58, z + 0.27, x + 0.73, y + 0.82, z + 0.73, eFaces2, 1.12);
              pushBoxElement(op, x + 0.36, y + 0.82, z + 0.36, x + 0.64, y + 0.98, z + 0.64, eFaces1, 1.18);
            }
          }
        }
      }

      return {
        cx: cx,
        cz: cz,
        op: makeSubMesh(op, matOpaque, true),
        cut: makeSubMesh(cut, matCutout, true),
        tr: makeSubMesh(tr, matTranslucent, false),
        lights: chunkLights
      };
    }

    function freeChunk(m) {
      if (!m) return;
      ['op', 'cut', 'tr'].forEach(function (k) {
        if (m[k]) {
          chunkGroup.remove(m[k]);
          m[k].geometry.dispose();
        }
      });
    }

    function rebuildLightList() {
      lightSources = [];
      Object.keys(meshes).forEach(function (cid) {
        var m = meshes[cid];
        if (m && m.lights) {
          for (var i = 0; i < m.lights.length; i++) lightSources.push(m.lights[i]);
        }
      });
    }

    function flushDirty(maxCount) {
      var keys = Object.keys(dirty);
      if (!keys.length) return;
      var limit = maxCount || 8;
      for (var i = 0; i < keys.length && i < limit; i++) {
        var cid = keys[i];
        var coords = dirty[cid];
        freeChunk(meshes[cid]);
        meshes[cid] = buildChunk(coords[0], coords[1]);
        delete dirty[cid];
      }
      rebuildLightList();
    }
    E.flush = function () { flushDirty(1000); };

    function syncFogDistances(dimension) {
      var distMeters = Math.max(2, E.renderDistanceChunks || renderDistChunks) * CH;
      var nearRatio = dimension === 'nether' ? 0.30 : 0.48;
      var farRatio = dimension === 'nether' ? 0.88 : 1.06;
      scene.fog.near = distMeters * nearRatio;
      scene.fog.far = distMeters * farRatio;
      camera.far = Math.max(96, distMeters * 1.75);
      camera.updateProjectionMatrix();
    }

    function updateChunkDistanceCulling() {
      var maxDist = Math.max(2, E.renderDistanceChunks || renderDistChunks) * CH + 11.5;
      var maxDistSq = maxDist * maxDist;
      var px = E.player.x, pz = E.player.z;
      Object.keys(meshes).forEach(function (cid) {
        var m = meshes[cid];
        if (!m) return;
        var dx = (m.cx * CH + CH * 0.5) - px;
        var dz = (m.cz * CH + CH * 0.5) - pz;
        var vis = (dx * dx + dz * dz) <= maxDistSq;
        if (m.op) m.op.visible = vis;
        if (m.cut) m.cut.visible = vis;
        if (m.tr) m.tr.visible = vis;
      });
    }

    E.setGraphicsOptions = function (gOpts) {
      gOpts = gOpts || {};
      var preset = ['low', 'medium', 'high'].indexOf(gOpts.preset) >= 0 ? gOpts.preset : (E.graphicsPreset || 'medium');
      E.graphicsPreset = preset;
      if (gOpts.renderDistanceChunks !== undefined) {
        E.renderDistanceChunks = Math.max(2, Math.min(8, Math.round(Number(gOpts.renderDistanceChunks) || 4)));
      }
      renderDistChunks = E.renderDistanceChunks;

      if (preset === 'low') {
        maxDpr = 1.0;
        activeMaxLights = 2;
        renderer.shadowMap.enabled = false;
        sunLight.castShadow = false;
      } else if (preset === 'medium') {
        maxDpr = isMobile ? 1.25 : 1.5;
        activeMaxLights = isMobile ? 4 : 6;
        renderer.shadowMap.enabled = !isMobile;
        sunLight.castShadow = !isMobile;
      } else {
        // 'high' — still strictly cap mobile DPR at 1.5 and disable heavy dynamic shadow maps on mobile GPUs!
        maxDpr = isMobile ? 1.5 : 2.0;
        activeMaxLights = isMobile ? 5 : 8;
        renderer.shadowMap.enabled = !isMobile;
        sunLight.castShadow = !isMobile;
      }
      renderer.shadowMap.needsUpdate = true;
      syncFogDistances(E.dimension);
      updateChunkDistanceCulling();
      // Force pixel-ratio refresh
      var w = Math.max(1, canvas.clientWidth || window.innerWidth || 1280);
      var h = Math.max(1, canvas.clientHeight || window.innerHeight || 720);
      renderer.setPixelRatio(Math.min(maxDpr, window.devicePixelRatio || 1));
      renderer.setSize(w, h, false);
    };

    // ------------------------------------------------------------------ Dimension Loading & Unrestricted Block Edits
    function applyDimensionAtmosphere(dimension) {
      var chNum = D.DIMENSION_TO_CHAPTER[dimension] || 1;
      var ch = D.CHAPTERS[chNum] || D.CHAPTERS[1];
      skyUniforms.uTop.value.setHex(ch.skyTop);
      skyUniforms.uHorizon.value.setHex(ch.skyHorizon);
      scene.background.setHex(ch.fogColor);
      scene.fog.color.setHex(ch.fogColor);
      syncFogDistances(dimension);

      if (dimension === 'overworld') {
        skyUniforms.uStarMix.value = 0.0;
        sunLight.color.setHex(0xfff4d4);
        sunLight.intensity = 2.05;
        hemiLight.color.setHex(0xe0f2fe);
        hemiLight.groundColor.setHex(0x3f523a);
        hemiLight.intensity = 1.12;
        horizonPlane.visible = true;
        horizonPlane.position.y = 4.82;
        horizonPlane.material.color.setHex(0x2d6cdf);
        horizonPlane.material.emissive.setHex(0x000000);
      } else if (dimension === 'nether') {
        skyUniforms.uStarMix.value = 0.0;
        sunLight.color.setHex(0xff7844);
        sunLight.intensity = 1.25;
        hemiLight.color.setHex(0xff9966);
        hemiLight.groundColor.setHex(0x3b0d0c);
        hemiLight.intensity = 1.05;
        horizonPlane.visible = true;
        horizonPlane.position.y = 3.2;
        horizonPlane.material.color.setHex(0xd9480f);
        horizonPlane.material.emissive.setHex(0x7c2d12);
      } else {
        // The End & Dragon Arena: Starry Void!
        skyUniforms.uStarMix.value = 1.0;
        sunLight.color.setHex(0xd8b4fe);
        sunLight.intensity = 1.55;
        hemiLight.color.setHex(0xc4b5fd);
        hemiLight.groundColor.setHex(0x140c24);
        hemiLight.intensity = 1.05;
        horizonPlane.visible = false;
      }
    }

    E.buildDimension = function (dimension, seed, campaignState, gradeTopics, deltaMap) {
      E.dimension = dimension || 'overworld';
      if (seed !== undefined) E.setSeed(seed);
      grid.fill(0);
      baseGrid.fill(0);

      D.populateDimensionGrid(baseGrid, function (x, y, z, blockName) {
        if (!inb(x, y, z)) return;
        var resolved = BM.resolveBlockId(blockName);
        var num = resolved ? (IDX[resolved] || 0) : 0;
        baseGrid[gi(x, y, z)] = num;
        grid[gi(x, y, z)] = num;
      }, E.dimension, E.seed, campaignState, gradeTopics);

      if (deltaMap && typeof deltaMap.forEach === 'function') {
        deltaMap.forEach(function (blockName, key) {
          var p = String(key).split(',');
          var bx = +p[0], by = +p[1], bz = +p[2];
          if (!inb(bx, by, bz)) return;
          if (!blockName) {
            grid[gi(bx, by, bz)] = 0;
          } else {
            var res = BM.resolveBlockId(blockName);
            grid[gi(bx, by, bz)] = res ? (IDX[res] || 0) : 0;
          }
        });
      }

      applyDimensionAtmosphere(E.dimension);
      markAllChunksDirty();
      flushDirty(100);
    };

    // Backward-compatible `.build(...)` wrapper for legacy callers / Visit Mode
    E.build = function (level, theme, deltaMap, colors, seed) {
      var dim = theme === 'nether' || theme === 'end' || theme === 'dragon_arena' ? theme : 'overworld';
      E.buildDimension(dim, seed || 42, D.createInitialCampaignState(), [], deltaMap);
    };

    E.setBlock = function (x, y, z, blockName) {
      if (!inb(x, y, z)) return false;
      var resolved = blockName ? BM.resolveBlockId(blockName) : null;
      grid[gi(x, y, z)] = resolved ? (IDX[resolved] || 0) : 0;
      var cx = Math.floor(x / CH), cz = Math.floor(z / CH);
      dirty[cx + '_' + cz] = [cx, cz];
      if (x % CH === 0 && cx > 0) dirty[(cx - 1) + '_' + cz] = [cx - 1, cz];
      if (x % CH === CH - 1 && cx < W / CH - 1) dirty[(cx + 1) + '_' + cz] = [cx + 1, cz];
      if (z % CH === 0 && cz > 0) dirty[cx + '_' + (cz - 1)] = [cx, cz - 1];
      if (z % CH === CH - 1 && cz < W / CH - 1) dirty[cx + '_' + (cz + 1)] = [cx, cz + 1];
      return true;
    };

    // ------------------------------------------------------------------ Player Rig, 1st-Person Hand & Highlight Box
    E.player = {
      x: 32.5,
      y: 9.0,
      z: 34.5,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      ground: false,
      sneaking: false,
      sprinting: false,
      flying: false,
      eyeHeight: 1.62,
      walkPhase: 0,
      heldBlock: 'grass_block',
      skin: { body: [37, 99, 235], head: [244, 208, 178], legs: [30, 58, 138] }
    };
    E.cam = {
      yaw: 0,      // 0 = looking North (-Z) directly towards Sanctuary Portals!
      pitch: -0.08, // > 0 = UP, < 0 = DOWN
      dist: 5.8,
      firstPerson: true,
      fov: baseFov
    };

    var heroRig = (function () {
      var root = new THREE.Group();
      var skinMat = new THREE.MeshStandardMaterial({ color: 0xf4d0b2, roughness: 0.8 });
      var shirtMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.75 });
      var pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.8 });
      var hairMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.85 });

      var legL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.24), pantsMat);
      legL.position.set(-0.13, 0.36, 0);
      var legR = legL.clone();
      legR.position.x = 0.13;

      var torso = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.72, 0.26), shirtMat);
      torso.position.y = 1.08;

      var armL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.70, 0.22), shirtMat);
      armL.position.set(-0.37, 1.08, 0);
      var armR = armL.clone();
      armR.position.x = 0.37;

      var head = new THREE.Group();
      head.position.y = 1.68;
      var skull = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), skinMat);
      var hair = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.16, 0.50), hairMat);
      hair.position.y = 0.18;
      head.add(skull, hair);

      root.add(legL, legR, torso, armL, armR, head);
      root.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
      scene.add(root);
      return { root: root, legL: legL, legR: legR, armL: armL, armR: armR, torso: torso, head: head };
    })();

    // 1st-person right-hand mini block/arm viewmodel attached to `camera`
    var fpHand = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.24, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xf4d0b2, roughness: 0.75 })
    );
    fpHand.position.set(0.42, -0.34, -0.62);
    fpHand.rotation.set(0.2, -0.45, 0.1);
    camera.add(fpHand);
    var swingTimer = 0;
    E.swingHand = function () { swingTimer = 0.22; };

    // Crisp Minecraft black/white wireframe selection box + progressive mining crack box
    var wireGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.008, 1.008, 1.008));
    var wireMat = new THREE.LineBasicMaterial({ color: 0x111827, transparent: true, opacity: 0.85 });
    var cursorWire = new THREE.LineSegments(wireGeo, wireMat);
    cursorWire.visible = false;
    scene.add(cursorWire);

    var crackMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.014, 1.014, 1.014),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, wireframe: true, transparent: true, opacity: 0 })
    );
    crackMesh.visible = false;
    scene.add(crackMesh);

    // ------------------------------------------------------------------ 3D Entities: NPCs, Portals, End Crystals & Ender Dragon
    var entityGroup = new THREE.Group();
    scene.add(entityGroup);
    var npcMeshes = [];
    var crystalMeshes = [];
    var portalMeshes = [];

    function clearGroup(grp) {
      while (grp.children.length) {
        var ch = grp.children[0];
        grp.remove(ch);
        ch.traverse(function (o) {
          if (o.geometry) o.geometry.dispose();
          if (o.material) {
            if (Array.isArray(o.material)) o.material.forEach(function (m) { m.dispose(); });
            else o.material.dispose();
          }
        });
      }
    }

    function createVoxelNpcMesh(npc) {
      var g = new THREE.Group();
      g.position.set(npc.x, npc.y, npc.z);
      var robeHex = new THREE.Color(npc.robeColor[0] / 255, npc.robeColor[1] / 255, npc.robeColor[2] / 255);
      var robeMat = new THREE.MeshStandardMaterial({ color: robeHex, roughness: 0.72 });
      var skinMat = new THREE.MeshStandardMaterial({ color: npc.chapter === 3 ? 0x312e81 : 0xf1c29b, roughness: 0.78 });
      var trimMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.4, metalness: 0.3 });
      var eyeMat = new THREE.MeshBasicMaterial({ color: npc.chapter === 3 ? 0xe879f9 : 0x1e293b });

      var robeBase = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.86, 0.34), robeMat);
      robeBase.position.y = 0.43;
      var sash = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 0.36), trimMat);
      sash.position.y = 0.62;
      var arms = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.26, 0.32), robeMat);
      arms.position.set(0, 0.74, -0.06);
      var head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.52, 0.48), skinMat);
      head.position.y = 1.14;
      var brow = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.50), trimMat);
      brow.position.y = 1.24;
      var eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.04), eyeMat);
      eyeL.position.set(-0.11, 1.14, -0.25);
      var eyeR = eyeL.clone();
      eyeR.position.x = 0.11;

      var badgeGeo = npc.mastered
        ? new THREE.OctahedronGeometry(0.18, 0)
        : new THREE.BoxGeometry(0.24, 0.24, 0.24);
      var badgeMat = new THREE.MeshStandardMaterial({
        color: npc.mastered ? 0x10b981 : 0xfbbf24,
        emissive: npc.mastered ? 0x059669 : 0xd97706,
        emissiveIntensity: 0.9,
        roughness: 0.25
      });
      var badge = new THREE.Mesh(badgeGeo, badgeMat);
      badge.position.y = 1.72;

      g.add(robeBase, sash, arms, head, brow, eyeL, eyeR, badge);
      g.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
      return { group: g, badge: badge, data: npc };
    }

    function createEndCrystalMesh(crystal) {
      var g = new THREE.Group();
      g.position.set(crystal.x, crystal.y, crystal.z);

      var outerMat = new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        emissive: 0xc026d3,
        emissiveIntensity: 1.1,
        transparent: true,
        opacity: 0.78,
        roughness: 0.15
      });
      var coreMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xe879f9,
        emissiveIntensity: 1.6,
        roughness: 0.1
      });
      var outer = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.92, 0.92), outerMat);
      outer.rotation.set(0.6, 0.4, 0.5);
      var inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), coreMat);
      g.add(outer, inner);

      // Healing beam connecting crystal straight to the Ender Dragon!
      var beamGeo = new THREE.CylinderGeometry(0.09, 0.14, 1, 6, 1, true);
      var beamMat = new THREE.MeshBasicMaterial({
        color: 0xe879f9,
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      var beam = new THREE.Mesh(beamGeo, beamMat);
      entityGroup.add(beam);

      return { group: g, outer: outer, inner: inner, beam: beam, data: crystal };
    }

    function createPortalShimmerMesh(p) {
      var g = new THREE.Group();
      g.position.set(p.x + 0.5, p.y || 10.5, p.z + 0.5);
      var shimmerMat = new THREE.MeshBasicMaterial({
        color: p.colorHex || 0xa855f7,
        transparent: true,
        opacity: p.unlocked ? 0.62 : 0.10,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      var w = p.width || 2.0;
      var h = p.height || 3.0;
      var plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), shimmerMat);
      if (p.horizontal) plane.rotation.x = -Math.PI / 2;
      g.add(plane);
      return { group: g, plane: plane, mat: shimmerMat, data: p };
    }

    // Authored Multi-Part Articulated 3D Ender Dragon Rig!
    var dragonRig = (function () {
      var root = new THREE.Group();
      root.visible = false;
      var scaleMat = new THREE.MeshStandardMaterial({ color: 0x13111c, roughness: 0.65, metalness: 0.15 });
      var spineMat = new THREE.MeshStandardMaterial({ color: 0x9333ea, emissive: 0x6b21a8, emissiveIntensity: 0.85, roughness: 0.35 });
      var wingBoneMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.7 });
      var wingMemMat = new THREE.MeshStandardMaterial({
        color: 0x2e1065,
        emissive: 0x4c1d95,
        emissiveIntensity: 0.45,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
        roughness: 0.5
      });
      var eyeMat = new THREE.MeshBasicMaterial({ color: 0xf0abfc });

      var body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.05, 3.1), scaleMat);
      root.add(body);
      for (var sp = 0; sp < 4; sp++) {
        var ridge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.42), spineMat);
        ridge.position.set(0, 0.66, -1.0 + sp * 0.68);
        root.add(ridge);
      }

      var headGroup = new THREE.Group();
      headGroup.position.set(0, 0.32, 2.15);
      var neck = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 1.1), scaleMat);
      neck.position.set(0, -0.08, -0.45);
      var cranium = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.86, 1.15), scaleMat);
      var snout = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.95), scaleMat);
      snout.position.set(0, -0.06, 0.92);
      var jaw = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.22, 0.90), scaleMat);
      jaw.position.set(0, -0.34, 0.88);
      var hornL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.46), spineMat);
      hornL.position.set(-0.32, 0.54, -0.22);
      var hornR = hornL.clone();
      hornR.position.x = 0.32;
      var dEyeL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.08), eyeMat);
      dEyeL.position.set(-0.36, 0.14, 0.58);
      var dEyeR = dEyeL.clone();
      dEyeR.position.x = 0.36;
      headGroup.add(neck, cranium, snout, jaw, hornL, hornR, dEyeL, dEyeR);
      root.add(headGroup);

      function makeWing(sign) {
        var wg = new THREE.Group();
        wg.position.set(sign * 0.75, 0.35, 0.3);
        var bone = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 0.22), wingBoneMat);
        bone.position.set(sign * 1.7, 0, 0.65);
        var mem = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.3), wingMemMat);
        mem.rotation.x = -Math.PI / 2;
        mem.position.set(sign * 1.7, -0.04, -0.35);
        wg.add(bone, mem);
        return wg;
      }
      var wingL = makeWing(-1);
      var wingR = makeWing(1);
      root.add(wingL, wingR);

      var tailSegs = [];
      for (var ti = 0; ti < 3; ti++) {
        var ts = new THREE.Mesh(new THREE.BoxGeometry(0.72 - ti * 0.14, 0.56 - ti * 0.10, 1.05), scaleMat);
        ts.position.set(0, 0.05, -2.05 - ti * 1.02);
        var tFin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.36), spineMat);
        tFin.position.y = 0.36;
        ts.add(tFin);
        root.add(ts);
        tailSegs.push(ts);
      }

      scene.add(root);
      return { root: root, headGroup: headGroup, jaw: jaw, wingL: wingL, wingR: wingR, tailSegs: tailSegs };
    })();

    E.syncWorldEntities = function (spec) {
      spec = spec || {};
      clearGroup(entityGroup);
      npcMeshes = [];
      crystalMeshes = [];
      portalMeshes = [];

      E.npcs = spec.npcs || [];
      E.crystals = spec.crystals || [];
      E.portals = spec.portals || [];
      E.dragonActive = !!spec.dragonActive;
      E.dragonVulnerable = !!spec.dragonVulnerable;

      E.npcs.forEach(function (n) {
        var nm = createVoxelNpcMesh(n);
        entityGroup.add(nm.group);
        npcMeshes.push(nm);
      });

      E.crystals.forEach(function (c) {
        if (c.shattered) return;
        var cm = createEndCrystalMesh(c);
        entityGroup.add(cm.group);
        crystalMeshes.push(cm);
      });

      E.portals.forEach(function (p) {
        var pm = createPortalShimmerMesh(p);
        entityGroup.add(pm.group);
        portalMeshes.push(pm);
      });

      dragonRig.root.visible = E.dragonActive;
      if (E.dragonActive) {
        dragonRig.root.position.set(32.5, E.dragonVulnerable ? 12.6 : 19.5, E.dragonVulnerable ? 29.5 : 32.5);
      }
    };

    // ------------------------------------------------------------------ Particle Burst System & Trauma Shake
    var MAX_PARTICLES = 180;
    var pGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    var pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    var pInst = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    pInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    pInst.frustumCulled = false;
    scene.add(pInst);
    var particles = [];
    var pDummy = new THREE.Object3D();
    var pColor = new THREE.Color();
    var trauma = 0;

    E.addTrauma = function (amt) {
      if (E.reducedMotion) return;
      trauma = Math.min(1, trauma + (amt || 0.2));
    };

    E.burstBlockParticles = function (wx, wy, wz, blockId, count) {
      var def = BLOCKS[BM.resolveBlockId(blockId) || 'stone'] || BLOCKS.stone;
      var rgb = def ? def.fallbackRgb : [160, 160, 160];
      E.burstHit(wx, wy, wz, rgb, count || 14);
    };

    E.burstHit = function (wx, wy, wz, rgb, count) {
      var n = E.reducedMotion ? Math.min(4, count || 8) : (count || 14);
      for (var i = 0; i < n; i++) {
        if (particles.length >= MAX_PARTICLES) particles.shift();
        particles.push({
          x: wx + (rng() - 0.5) * 0.5,
          y: wy + (rng() - 0.5) * 0.5,
          z: wz + (rng() - 0.5) * 0.5,
          vx: (rng() - 0.5) * 4.8,
          vy: 1.6 + rng() * 3.8,
          vz: (rng() - 0.5) * 4.8,
          life: 0.45 + rng() * 0.35,
          maxLife: 0.8,
          rgb: rgb || [255, 255, 255]
        });
      }
    };

    function tickParticles(dt) {
      for (var i = particles.length - 1; i >= 0; i--) {
        var pt = particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        pt.vy -= 12.5 * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.z += pt.vz * dt;
      }
      for (var k = 0; k < MAX_PARTICLES; k++) {
        if (k < particles.length) {
          var q = particles[k];
          var sc = Math.max(0.1, q.life / q.maxLife);
          pDummy.position.set(q.x, q.y, q.z);
          pDummy.scale.set(sc, sc, sc);
          pDummy.rotation.set(q.life * 4, q.life * 3, 0);
          pDummy.updateMatrix();
          pInst.setMatrixAt(k, pDummy.matrix);
          pColor.setRGB(q.rgb[0] / 255, q.rgb[1] / 255, q.rgb[2] / 255);
          pInst.setColorAt(k, pColor);
        } else {
          pDummy.position.set(0, -999, 0);
          pDummy.scale.set(0.001, 0.001, 0.001);
          pDummy.updateMatrix();
          pInst.setMatrixAt(k, pDummy.matrix);
        }
      }
      pInst.instanceMatrix.needsUpdate = true;
      if (pInst.instanceColor) pInst.instanceColor.needsUpdate = true;
    }

    // ------------------------------------------------------------------ Raycasting: Blocks + NPCs + End Crystals + Dragon
    function getCameraRay(screenX, screenY) {
      if (screenX !== undefined && screenY !== undefined) {
        var rect = canvas.getBoundingClientRect();
        var ndc = new THREE.Vector2(
          ((screenX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
          -(((screenY - rect.top) / Math.max(1, rect.height)) * 2 - 1)
        );
        var rc = new THREE.Raycaster();
        rc.setFromCamera(ndc, camera);
        return { origin: rc.ray.origin.clone(), dir: rc.ray.direction.clone() };
      }
      var cp = Math.cos(E.cam.pitch), sp = Math.sin(E.cam.pitch);
      var sy = Math.sin(E.cam.yaw), cy = Math.cos(E.cam.yaw);
      var dir = new THREE.Vector3(-sy * cp, sp, -cy * cp).normalize();
      var eye = new THREE.Vector3(E.player.x, E.player.y + E.player.eyeHeight, E.player.z);
      return { origin: eye, dir: dir };
    }

    E.raycastEntity = function (screenX, screenY, maxDist) {
      var r = getCameraRay(screenX, screenY);
      var bestDist = maxDist || 6.5;
      var bestHit = null;

      function testSphere(cx, cy, cz, rad, payload) {
        var ocX = cx - r.origin.x, ocY = cy - r.origin.y, ocZ = cz - r.origin.z;
        var t = ocX * r.dir.x + ocY * r.dir.y + ocZ * r.dir.z;
        if (t < 0 || t > bestDist) return;
        var d2 = (ocX * ocX + ocY * ocY + ocZ * ocZ) - t * t;
        if (d2 <= rad * rad) {
          bestDist = t;
          bestHit = payload;
        }
      }

      for (var i = 0; i < E.npcs.length; i++) {
        var n = E.npcs[i];
        testSphere(n.x, n.y + 0.9, n.z, 0.85, { kind: 'npc', entity: n, dist: bestDist });
      }
      for (var k = 0; k < E.crystals.length; k++) {
        var c = E.crystals[k];
        if (!c.shattered) testSphere(c.x, c.y, c.z, 1.25, { kind: 'end_crystal', entity: c, dist: bestDist });
      }
      if (E.dragonActive) {
        var dp = dragonRig.root.position;
        testSphere(dp.x, dp.y, dp.z, 2.8, { kind: 'ender_dragon', entity: { name: 'Rồng Ender' }, dist: bestDist });
      }
      return bestHit;
    };

    E.pick = function (screenX, screenY, maxReach) {
      var r = getCameraRay(screenX, screenY);
      var reach = maxReach || 6.2;
      var step = 0.05;
      var prevX = Math.floor(r.origin.x);
      var prevY = Math.floor(r.origin.y);
      var prevZ = Math.floor(r.origin.z);

      for (var t = 0.1; t <= reach; t += step) {
        var px = r.origin.x + r.dir.x * t;
        var py = r.origin.y + r.dir.y * t;
        var pz = r.origin.z + r.dir.z * t;
        var bx = Math.floor(px), by = Math.floor(py), bz = Math.floor(pz);
        if (bx === prevX && by === prevY && bz === prevZ) continue;
        if (inb(bx, by, bz)) {
          var num = grid[gi(bx, by, bz)];
          if (num) {
            var def = blockDefByNum(num);
            if (def && def.id !== 'water') {
              return {
                x: bx,
                y: by,
                z: bz,
                name: def.id,
                def: def,
                adj: [prevX, prevY, prevZ],
                dist: t
              };
            }
          }
        }
        prevX = bx; prevY = by; prevZ = bz;
      }
      return null;
    };

    E.overlapsPlayer = function (bx, by, bz) {
      var def = BLOCKS[BM.resolveBlockId(E.getName(bx, by, bz) || 'stone')];
      if (def && !def.solid) return false;
      var p = E.player, R = 0.29;
      return (p.x + R > bx && p.x - R < bx + 1) &&
             (p.z + R > bz && p.z - R < bz + 1) &&
             (p.y + 1.78 > by && p.y < by + 1);
    };

    // ------------------------------------------------------------------ Authentic Minecraft Physics & True Ledge-Lock Sneak
    var PLAYER_RADIUS = 0.29;
    var PLAYER_HEIGHT = 1.78;

    function collidesSolid(px, py, pz) {
      var x0 = Math.floor(px - PLAYER_RADIUS), x1 = Math.floor(px + PLAYER_RADIUS);
      var y0 = Math.floor(py + 0.001),         y1 = Math.floor(py + PLAYER_HEIGHT - 0.001);
      var z0 = Math.floor(pz - PLAYER_RADIUS), z1 = Math.floor(pz + PLAYER_RADIUS);
      for (var y = y0; y <= y1; y++) {
        for (var z = z0; z <= z1; z++) {
          for (var x = x0; x <= x1; x++) {
            if (isSolidAt(x, y, z)) return true;
          }
        }
      }
      return false;
    }

    function hasGroundSupport(px, py, pz) {
      var yBelow = Math.floor(py - 0.08);
      var x0 = Math.floor(px - PLAYER_RADIUS), x1 = Math.floor(px + PLAYER_RADIUS);
      var z0 = Math.floor(pz - PLAYER_RADIUS), z1 = Math.floor(pz + PLAYER_RADIUS);
      for (var z = z0; z <= z1; z++) {
        for (var x = x0; x <= x1; x++) {
          if (isSolidAt(x, yBelow, z)) return true;
        }
      }
      return false;
    }
    E.hasGroundSupport = hasGroundSupport;

    function inBlockType(px, py, pz, targetId) {
      return E.getName(Math.floor(px), Math.floor(py + 0.5), Math.floor(pz)) === targetId ||
             E.getName(Math.floor(px), Math.floor(py + 1.2), Math.floor(pz)) === targetId;
    }

    E.spawn = function (x, z, optionalY) {
      var sx = x !== undefined ? x : 32.5;
      var sz = z !== undefined ? z : 34.5;
      var sy = optionalY !== undefined ? optionalY : (E.groundAt(sx, sz) || 9);
      E.player.x = sx;
      E.player.y = sy + 0.02;
      E.player.z = sz;
      E.player.vx = 0;
      E.player.vy = 0;
      E.player.vz = 0;
      E.player.flying = false;
      E.portalCooldown = 2.2;
    };

    var lastSpaceDownAt = 0;
    E.handleSpaceTap = function () {
      var nowMs = performance.now();
      if (E.canFlyCreative && nowMs - lastSpaceDownAt <= 320) {
        E.player.flying = !E.player.flying;
        E.player.vy = 0;
        lastSpaceDownAt = 0;
        emit('fly_toggle', { flying: E.player.flying });
        return;
      }
      lastSpaceDownAt = nowMs;
      if (!E.player.flying) E.jump();
    };

    E.jump = function () {
      if (E.frozen) return;
      if (E.player.flying) {
        E.player.vy = 7.2;
        return;
      }
      if (E.player.ground) {
        E.player.vy = 8.35;
        E.player.ground = false;
        emit('jump');
      } else if (inBlockType(E.player.x, E.player.y, E.player.z, 'water')) {
        E.player.vy = 4.6;
      }
    };

    E.toggleView = function () {
      E.cam.firstPerson = !E.cam.firstPerson;
      return E.cam.firstPerson;
    };

    E.applyLookDelta = function (dxPx, dyPx) {
      var sens = 0.0024 * (E.sensitivity || 1.0);
      // Horizontal: mouse right (dxPx > 0) turns right (decreases yaw)
      E.cam.yaw -= dxPx * sens;
      // Vertical (`fix đảo chuột`): mouse UP (dyPx < 0) INCREASES pitch (>0 = looking UP) in BOTH 1st & 3rd person!
      var signY = E.invertY ? -1 : 1;
      E.cam.pitch = Math.max(-1.48, Math.min(1.48, E.cam.pitch + (-dyPx) * sens * signY));
    };

    function stepPhysics(dt) {
      if (E.frozen) return;
      var p = E.player;
      var k = E.keys;
      if (!E.canFlyCreative && p.flying) p.flying = false;

      var inWater = inBlockType(p.x, p.y, p.z, 'water');
      var onLadder = inBlockType(p.x, p.y, p.z, 'ladder');

      p.sneaking = !p.flying && !!(k.ShiftLeft || k.ShiftRight || k.__touchSneak);
      var wantSprint = !p.sneaking && !!(k.ControlLeft || k.ControlRight || k.__touchSprint);

      var fwdInput = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) - E.joy.y;
      var strInput = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) + E.joy.x;
      var len = Math.hypot(fwdInput, strInput);
      if (len > 1) { fwdInput /= len; strInput /= len; }

      p.sprinting = wantSprint && fwdInput > 0.2;

      var sy = Math.sin(E.cam.yaw), cy = Math.cos(E.cam.yaw);
      var fwdX = -sy, fwdZ = -cy;
      var rgtX = cy,  rgtZ = -sy;

      var baseSpeed = p.flying ? (p.sprinting ? 13.5 : 9.2)
                    : p.sneaking ? 2.15
                    : p.sprinting ? 7.35
                    : inWater ? 3.4
                    : 5.2;

      var targetVx = (fwdX * fwdInput + rgtX * strInput) * baseSpeed;
      var targetVz = (fwdZ * fwdInput + rgtZ * strInput) * baseSpeed;
      var accel = p.ground || p.flying ? 18 : 8;
      p.vx += (targetVx - p.vx) * Math.min(1, accel * dt);
      p.vz += (targetVz - p.vz) * Math.min(1, accel * dt);

      if (len > 0.05) p.yaw = Math.atan2(-targetVx, -targetVz);
      else if (E.cam.firstPerson) p.yaw = E.cam.yaw;

      // Vertical velocity
      if (p.flying) {
        var flyUp = (k.Space || k.__touchFlyUp ? 1 : 0) - (k.ShiftLeft || k.ShiftRight || k.__touchSneak || k.__touchFlyDown ? 1 : 0);
        p.vy += (flyUp * 7.6 - p.vy) * Math.min(1, 14 * dt);
      } else if (onLadder) {
        if (k.Space || fwdInput > 0.2) p.vy = 3.9;
        else if (p.sneaking) p.vy = 0;
        else p.vy = -2.2;
      } else if (inWater) {
        p.vy -= 6.5 * dt;
        if (k.Space) p.vy = 3.8;
        p.vy = Math.max(-3.5, p.vy);
      } else {
        p.vy = Math.max(-34, p.vy - 25.0 * dt);
      }

      // --- Horizontal Move with Authentic `Left Shift` Ledge-Lock & Bedrock PE 1-Block Auto-Jump! ---
      var dx = p.vx * dt;
      var dz = p.vz * dt;
      var supportedBefore = p.ground && hasGroundSupport(p.x, p.y, p.z);
      var blockedStepUp = false;

      if (dx !== 0) {
        if (p.sneaking && supportedBefore && !hasGroundSupport(p.x + dx, p.y, p.z)) {
          dx = 0;
          p.vx = 0;
        } else if (!collidesSolid(p.x + dx, p.y, p.z)) {
          p.x += dx;
        } else {
          if (E.autoJump && p.ground && !p.sneaking && !p.flying && len > 0.2 &&
              !collidesSolid(p.x, p.y + 1.06, p.z) &&
              !collidesSolid(p.x + Math.sign(dx) * 0.24, p.y + 1.06, p.z)) {
            blockedStepUp = true;
          }
          p.vx = 0;
        }
      }

      if (dz !== 0) {
        if (p.sneaking && supportedBefore && !hasGroundSupport(p.x, p.y, p.z + dz)) {
          dz = 0;
          p.vz = 0;
        } else if (!collidesSolid(p.x, p.y, p.z + dz)) {
          p.z += dz;
        } else {
          if (E.autoJump && p.ground && !p.sneaking && !p.flying && len > 0.2 &&
              !collidesSolid(p.x, p.y + 1.06, p.z) &&
              !collidesSolid(p.x, p.y + 1.06, p.z + Math.sign(dz) * 0.24)) {
            blockedStepUp = true;
          }
          p.vz = 0;
        }
      }

      if (blockedStepUp && p.ground) {
        p.vy = 7.65;
        p.ground = false;
      }

      // Clamp to island world bounds [0.6 .. W - 0.6]
      p.x = Math.max(0.6, Math.min(W - 0.6, p.x));
      p.z = Math.max(0.6, Math.min(W - 0.6, p.z));

      // --- Vertical Move ---
      var dy = p.vy * dt;
      var wasGround = p.ground;
      if (dy !== 0) {
        if (!collidesSolid(p.x, p.y + dy, p.z)) {
          p.y += dy;
          p.ground = false;
        } else {
          if (dy < 0) {
            p.y = Math.floor(p.y + dy) + 1.0001;
            p.ground = true;
            if (p.flying && (k.ShiftLeft || k.ShiftRight)) p.flying = false;
            if (!wasGround && p.vy < -6.5) emit('land', { blockId: E.getName(Math.floor(p.x), Math.floor(p.y - 0.2), Math.floor(p.z)) });
          }
          p.vy = 0;
        }
      } else {
        p.ground = hasGroundSupport(p.x, p.y, p.z);
      }

      // Void rescue in The End / Dragon Arena: respawn safely on island plaza without losing inventory or edits!
      if (p.y < -8) {
        E.spawn(32.5, 34.5);
        emit('void_rescue');
      }

      // Smooth sneak eye-height & sprint FOV kick (respecting reducedMotion)
      var targetEye = p.sneaking ? 1.38 : 1.62;
      p.eyeHeight += (targetEye - p.eyeHeight) * (E.reducedMotion ? 1 : Math.min(1, 14 * dt));
      var targetFov = baseFov + (E.reducedMotion ? 0 : ((p.sprinting ? 5.5 : 0) + (p.flying ? 3.0 : 0)));
      camera.fov += (targetFov - camera.fov) * (E.reducedMotion ? 1 : Math.min(1, 10 * dt));
      camera.updateProjectionMatrix();

      // Portal walk-in detection
      if (E.portalCooldown > 0) {
        E.portalCooldown = Math.max(0, E.portalCooldown - dt);
      } else {
        for (var pi = 0; pi < E.portals.length; pi++) {
          var prt = E.portals[pi];
          if (!prt.unlocked) continue;
          var distP = Math.hypot((prt.x + 0.5) - p.x, (prt.z + 0.5) - p.z);
          var dyP = Math.abs((prt.y || 9.5) - (p.y + 1.0));
          if (distP < 1.35 && dyP < 2.6) {
            E.portalCooldown = 2.6;
            emit('portal_enter', prt);
            break;
          }
        }
      }

      var hSpeed = Math.hypot(p.vx, p.vz);
      if (p.ground && hSpeed > 0.35) {
        p.walkPhase += hSpeed * dt * 2.1;
      }
    }
    E.stepPhysics = stepPhysics;

    // ------------------------------------------------------------------ Frame Update: Camera, Dragon Swoop, Portals & Lights
    var elapsed = 0;
    var frameCount = 0;

    function updateCameraAndRigs(dt) {
      var p = E.player;

      // Update Hero 3rd-person mesh
      heroRig.root.visible = !E.cam.firstPerson;
      fpHand.visible = !!E.cam.firstPerson;
      heroRig.root.position.set(p.x, p.y, p.z);
      heroRig.root.rotation.y = Math.PI + p.yaw;
      var swing = Math.sin(p.walkPhase) * Math.min(1, Math.hypot(p.vx, p.vz) / 4.5);
      heroRig.legL.rotation.x = swing * 0.65;
      heroRig.legR.rotation.x = -swing * 0.65;
      heroRig.armL.rotation.x = -swing * 0.55;
      heroRig.armR.rotation.x = swing * 0.55;
      heroRig.torso.rotation.x = p.sneaking ? 0.28 : 0;
      heroRig.head.position.y = p.sneaking ? 1.54 : 1.68;

      if (swingTimer > 0) {
        swingTimer = Math.max(0, swingTimer - dt);
        var sw = Math.sin((1 - swingTimer / 0.22) * Math.PI);
        fpHand.position.set(0.42 - sw * 0.14, -0.34 + sw * 0.12, -0.62 - sw * 0.16);
        fpHand.rotation.set(0.2 - sw * 0.75, -0.45 + sw * 0.3, 0.1);
      } else {
        var bob = E.reducedMotion ? 0 : Math.sin(p.walkPhase * 1.2) * 0.015 * Math.min(1, Math.hypot(p.vx, p.vz) / 5);
        fpHand.position.set(0.42, -0.34 + bob, -0.62);
        fpHand.rotation.set(0.2, -0.45, 0.1);
      }

      // Camera placement (Non-inverted pitch in BOTH 1st-person and 3rd-person!)
      trauma = Math.max(0, trauma - dt * 1.7);
      var shake = trauma * trauma * (E.reducedMotion ? 0 : 0.18);
      var sx = Math.sin(elapsed * 43) * shake;
      var sy2 = Math.cos(elapsed * 51) * shake;

      var eyeX = p.x, eyeY = p.y + p.eyeHeight, eyeZ = p.z;
      var cp = Math.cos(E.cam.pitch), sp = Math.sin(E.cam.pitch);
      var sYaw = Math.sin(E.cam.yaw), cYaw = Math.cos(E.cam.yaw);
      var viewDirX = -sYaw * cp, viewDirY = sp, viewDirZ = -cYaw * cp;

      if (E.cam.firstPerson) {
        camera.position.set(eyeX + sx, eyeY + sy2, eyeZ);
        camera.rotation.order = 'YXZ';
        camera.rotation.y = E.cam.yaw;
        camera.rotation.x = E.cam.pitch;
        camera.rotation.z = sx * 0.15;
      } else {
        // Place camera behind player along `-viewDir`, ray-clamped so it doesn't clip into terrain
        var maxDist = E.cam.dist;
        var safeDist = maxDist;
        for (var d = 0.6; d <= maxDist; d += 0.35) {
          var tx = eyeX - viewDirX * d;
          var ty = eyeY - viewDirY * d;
          var tz = eyeZ - viewDirZ * d;
          if (isSolidAt(tx, ty, tz)) {
            safeDist = Math.max(0.8, d - 0.4);
            break;
          }
        }
        camera.position.set(
          eyeX - viewDirX * safeDist + sx,
          eyeY - viewDirY * safeDist + sy2,
          eyeZ - viewDirZ * safeDist
        );
        camera.lookAt(eyeX + viewDirX * 6, eyeY + viewDirY * 6, eyeZ + viewDirZ * 6);
      }

      skyMesh.position.copy(camera.position);
      sunLight.target.position.set(p.x, p.y, p.z);
      sunLight.position.set(p.x + 22, p.y + 36, p.z + 18);

      // Update selection wireframe & mining crack box
      if (E.cursor) {
        cursorWire.visible = true;
        cursorWire.position.set(E.cursor.x + 0.5, E.cursor.y + 0.5, E.cursor.z + 0.5);
        if (E.crackProgress > 0.02) {
          crackMesh.visible = true;
          crackMesh.position.copy(cursorWire.position);
          crackMesh.material.opacity = Math.min(0.82, E.crackProgress * 0.85);
        } else {
          crackMesh.visible = false;
        }
      } else {
        cursorWire.visible = false;
        crackMesh.visible = false;
      }

      // Animate NPC floating badges
      for (var ni = 0; ni < npcMeshes.length; ni++) {
        var nm = npcMeshes[ni];
        nm.badge.rotation.y = elapsed * 2.1 + ni;
        nm.badge.position.y = 1.72 + Math.sin(elapsed * 2.6 + ni) * 0.08;
        // Face player gently when nearby
        var dxN = p.x - nm.data.x, dzN = p.z - nm.data.z;
        if (dxN * dxN + dzN * dzN < 80) {
          nm.group.rotation.y = Math.atan2(-dxN, -dzN);
        }
      }

      // Animate Swooping 3D Ender Dragon & End Crystal Healing Beams!
      if (E.dragonActive) {
        var dr = dragonRig.root;
        if (E.dragonVulnerable) {
          // Shield broken! Perches/hovers low near Central Fountain (32.5, 12.6, 29.5) ready for final THPTQG blow!
          dr.position.set(
            32.5 + Math.sin(elapsed * 1.4) * 1.2,
            12.4 + Math.sin(elapsed * 2.8) * 0.45,
            29.5 + Math.cos(elapsed * 1.4) * 0.8
          );
          dr.rotation.set(0.08, Math.atan2(p.x - dr.position.x, p.z - dr.position.z), 0);
        } else {
          // Swoops majestically on a 3D orbital path above the Obsidian Pillars!
          var tOrb = elapsed * 0.48;
          var rx = 32.5 + Math.cos(tOrb) * 13.5;
          var rz = 32.5 + Math.sin(tOrb * 2) * 8.5 + Math.sin(tOrb) * 5.0;
          var ry = 18.8 + Math.sin(tOrb * 2.2) * 2.4;
          var nextT = tOrb + 0.05;
          var nrx = 32.5 + Math.cos(nextT) * 13.5;
          var nrz = 32.5 + Math.sin(nextT * 2) * 8.5 + Math.sin(nextT) * 5.0;
          dr.position.set(rx, ry, rz);
          dr.rotation.set(
            Math.sin(tOrb * 2.2) * -0.14,
            Math.atan2(nrx - rx, nrz - rz),
            Math.sin(tOrb) * 0.24
          );
        }
        var flap = Math.sin(elapsed * (E.dragonVulnerable ? 5.5 : 4.1)) * 0.52;
        dragonRig.wingL.rotation.z = flap;
        dragonRig.wingR.rotation.z = -flap;
        dragonRig.jaw.rotation.x = 0.14 + Math.max(0, Math.sin(elapsed * 3.2)) * 0.22;
        for (var ti = 0; ti < dragonRig.tailSegs.length; ti++) {
          dragonRig.tailSegs[ti].rotation.y = Math.sin(elapsed * 3.5 - ti * 0.7) * 0.16;
        }
      }

      for (var ci = 0; ci < crystalMeshes.length; ci++) {
        var cm = crystalMeshes[ci];
        cm.outer.rotation.y = elapsed * 1.7 + ci;
        cm.outer.rotation.x = elapsed * 1.1;
        cm.inner.rotation.y = -elapsed * 2.4;
        cm.group.position.y = cm.data.y + Math.sin(elapsed * 2.4 + ci) * 0.18;

        if (E.dragonActive && !E.dragonVulnerable) {
          cm.beam.visible = true;
          var cPos = cm.group.position;
          var dPos = dragonRig.root.position;
          var midX = (cPos.x + dPos.x) * 0.5;
          var midY = (cPos.y + dPos.y) * 0.5;
          var midZ = (cPos.z + dPos.z) * 0.5;
          var distB = cPos.distanceTo(dPos);
          cm.beam.position.set(midX, midY, midZ);
          cm.beam.scale.set(1, distB, 1);
          cm.beam.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3(dPos.x - cPos.x, dPos.y - cPos.y, dPos.z - cPos.z).normalize()
          );
          cm.beam.material.opacity = 0.42 + Math.sin(elapsed * 6 + ci) * 0.16;
        } else {
          cm.beam.visible = false;
        }
      }

      // Shimmer active Portals
      for (var pr = 0; pr < portalMeshes.length; pr++) {
        var pm = portalMeshes[pr];
        if (pm.data.unlocked) {
          pm.mat.opacity = E.reducedMotion ? 0.56 : (0.54 + Math.sin(elapsed * 3.6 + pr) * 0.14);
        }
      }

      // Assign nearest pooled PointLights to torches / glowstone / dragon egg
      lightSources.sort(function (a, b) {
        var da = (a.x - p.x) * (a.x - p.x) + (a.z - p.z) * (a.z - p.z);
        var db = (b.x - p.x) * (b.x - p.x) + (b.z - p.z) * (b.z - p.z);
        return da - db;
      });
      for (var li = 0; li < pointPool.length; li++) {
        var plObj = pointPool[li];
        if (li < Math.min(activeMaxLights, lightSources.length)) {
          var src = lightSources[li];
          plObj.visible = true;
          plObj.position.set(src.x, src.y, src.z);
          plObj.color.setHex(src.color);
          var flick = (!E.reducedMotion && (src.id === 'torch' || src.id === 'fire')) ? (0.92 + Math.sin(elapsed * 13 + li * 2.1) * 0.12) : 1.0;
          plObj.intensity = (src.light / 15) * 2.1 * flick;
        } else {
          plObj.visible = false;
        }
      }
      updateChunkDistanceCulling();
    }

    // Project 3D world position to 2D screen coordinates for crisp Vietnamese HUD nameplates
    E.project = function (wx, wy, wz) {
      var v = new THREE.Vector3(wx, wy, wz);
      v.project(camera);
      if (v.z > 1) return null;
      return {
        x: (v.x * 0.5 + 0.5) * canvas.clientWidth,
        y: (-v.y * 0.5 + 0.5) * canvas.clientHeight,
        z: v.z
      };
    };

    function resize() {
      var w = Math.max(1, canvas.clientWidth || window.innerWidth || 1280);
      var h = Math.max(1, canvas.clientHeight || window.innerHeight || 720);
      var dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
    }

    E.renderOnce = function () {
      resize();
      flushDirty(64);
      updateCameraAndRigs(0);
      renderer.render(scene, camera);
    };

    var rafId = 0;
    var lastTime = performance.now();
    var running = false;

    function loop(nowMs) {
      if (!running) return;
      rafId = requestAnimationFrame(loop);
      var rawDt = Math.min(0.05, Math.max(0.001, (nowMs - lastTime) / 1000));
      lastTime = nowMs;
      E.fps = Math.round(1 / rawDt);

      resize();
      flushDirty(6);

      if (!E.pausedForScreenshot) {
        elapsed += rawDt;
        if (E.atlas && E.atlas.tickAnimations) E.atlas.tickAnimations(elapsed);
        stepPhysics(rawDt);
        tickParticles(rawDt);
        updateCameraAndRigs(rawDt);
        emit('tick', rawDt);
      } else {
        updateCameraAndRigs(0);
      }

      renderer.render(scene, camera);
      frameCount++;
    }

    E.start = function () {
      if (running) return;
      running = true;
      lastTime = performance.now();
      rafId = requestAnimationFrame(loop);
    };

    E.setPausedForScreenshot = function (paused) {
      E.pausedForScreenshot = !!paused;
      if (paused) E.renderOnce();
    };

    E.setReducedMotion = function (rm) {
      E.reducedMotion = !!rm;
    };

    E.stats = function () {
      var info = renderer.info;
      return {
        frame: frameCount,
        elapsed: elapsed,
        fps: E.fps,
        dpr: renderer.getPixelRatio(),
        calls: info && info.render ? info.render.calls : 0,
        triangles: info && info.render ? info.render.triangles : 0,
        geometries: info && info.memory ? info.memory.geometries : 0,
        textures: info && info.memory ? info.memory.textures : 0,
        loadedTextures: E.atlas ? E.atlas.loadedTextureCount : 0,
        totalTextures: E.atlas ? E.atlas.totalTextureCount : 0
      };
    };

    E.destroy = function () {
      running = false;
      if (rafId) cancelAnimationFrame(rafId);
      Object.keys(meshes).forEach(function (k) { freeChunk(meshes[k]); });
      clearGroup(entityGroup);
      if (E.atlas && E.atlas.texture) E.atlas.texture.dispose();
      if (E.panoramaCube) E.panoramaCube.dispose();
      if (placeholderTex) placeholderTex.dispose();
      if (scene.environment) scene.environment.dispose();
      matOpaque.dispose();
      matCutout.dispose();
      matTranslucent.dispose();
      pInst.dispose();
      pGeo.dispose();
      pMat.dispose();
      wireGeo.dispose();
      wireMat.dispose();
      scene.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach(function (m) { m.dispose(); });
          else o.material.dispose();
        }
      });
      renderer.dispose();
    };

    return E;
  }

  window.MTVoxel = { create: create };
})();
