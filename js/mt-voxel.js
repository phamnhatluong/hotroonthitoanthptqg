/*
 * MTVoxel — bộ máy voxel 3D viết bằng WebGL thuần (không thư viện ngoài), tải theo yêu cầu khi vào #/world.
 * Chỉ lo: lưới khối 64×24×64, dựng mặt (cắt mặt khuất), camera góc nhìn thứ ba, vật lý nhân vật, chọn khối bằng tia, thực thể (NPC, mảnh, thú cưng).
 * Không biết gì về Firebase/thưởng — giao diện (v-world.js) điều khiển qua API bên dưới.
 */
(function () {
  'use strict';
  var D = window.MTWorldData;
  var W = D.W, H = D.H, CH = D.CH;

  // ------------------------------------------------------------------ toán 4×4 (cột ưu tiên, như WebGL)
  function perspective(fov, asp, n, f) { var t = 1 / Math.tan(fov / 2), m = new Float32Array(16); m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f); return m; }
  function lookAt(e, c, u) {
    var zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2], zl = Math.hypot(zx, zy, zz); zx /= zl; zy /= zl; zz /= zl;
    var xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx, xl = Math.hypot(xx, xy, xz); xx /= xl; xy /= xl; xz /= xl;
    var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx, m = new Float32Array(16);
    m[0] = xx; m[1] = yx; m[2] = zx; m[4] = xy; m[5] = yy; m[6] = zy; m[8] = xz; m[9] = yz; m[10] = zz;
    m[12] = -(xx * e[0] + xy * e[1] + xz * e[2]); m[13] = -(yx * e[0] + yy * e[1] + yz * e[2]); m[14] = -(zx * e[0] + zy * e[1] + zz * e[2]); m[15] = 1; return m;
  }
  function mul(a, b) { var o = new Float32Array(16); for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { var s = 0; for (var k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; }

  var VS = 'attribute vec3 p;attribute vec4 c;uniform mat4 m;uniform vec3 cam;varying vec4 vc;varying float fd;void main(){gl_Position=m*vec4(p,1.0);vc=c;fd=length(p-cam);}';
  var FS = 'precision mediump float;varying vec4 vc;varying float fd;uniform vec3 fog;void main(){float f=clamp((fd-38.0)/50.0,0.0,1.0);gl_FragColor=vec4(mix(vc.rgb,fog,f),vc.a);}';
  var FACES = [ // [normal, 4 góc theo thứ tự (x,y,z) đơn vị, độ sáng]
    { n: [1, 0, 0], v: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], s: 0.82 }, { n: [-1, 0, 0], v: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]], s: 0.82 },
    { n: [0, 1, 0], v: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], s: 1 }, { n: [0, -1, 0], v: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]], s: 0.55 },
    { n: [0, 0, 1], v: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]], s: 0.9 }, { n: [0, 0, -1], v: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], s: 0.9 }
  ];

  function create(canvas, opt) {
    opt = opt || {};
    var gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: true }) || canvas.getContext('experimental-webgl', { preserveDrawingBuffer: true });
    if (!gl) throw new Error('Trình duyệt không hỗ trợ WebGL.');
    var E = { canvas: canvas, gl: gl, level: 1, theme: 'meadow', fog: [0.62, 0.8, 0.95], listeners: {} };
    var grid = new Uint8Array(W * H * W), IDX = D.IDX, ORDER = D.ORDER;
    var colorOf = {}; ORDER.forEach(function (k, i) { var b = D.BLOCKS[k] || D.SPECIAL[k]; colorOf[i + 1] = { c: b.c, a: b.a || 1, glow: b.glow ? 1 : 0 }; });
    var themeColors = null;   // {grass:[r,g,b], dirt:[...]} ghi đè màu cho theme đảo
    function gi(x, y, z) { return (y * W + z) * W + x; }
    function inb(x, y, z) { return x >= 0 && y >= 0 && z >= 0 && x < W && y < H && z < W; }
    E.get = function (x, y, z) { return inb(x, y, z) ? grid[gi(x, y, z)] : 0; };
    E.getName = function (x, y, z) { var i = E.get(x, y, z); return i ? ORDER[i - 1] : null; };
    function solid(x, y, z) { return E.get(Math.floor(x), Math.floor(y), Math.floor(z)) > 0; }
    E.solid = solid;

    // ---------------------------------------------------------------- dựng lưới từ địa hình sinh sẵn + thay đổi (delta)
    /** delta: Map "x,y,z" → tên khối | 0. */
    E.build = function (level, theme, delta, colors) {
      E.level = level; E.theme = theme; themeColors = colors || null; grid.fill(0);
      for (var x = 0; x < W; x++) for (var z = 0; z < W; z++) { var h = D.groundHeight(x, z, level); for (var y = 0; y < Math.min(H, h + 6); y++) { var b = D.baseBlock(x, y, z, level, theme); if (b) grid[gi(x, y, z)] = IDX[b]; } }
      if (delta) delta.forEach(function (v, k) { var p = k.split(','); var x = +p[0], y = +p[1], z = +p[2]; if (inb(x, y, z)) grid[gi(x, y, z)] = v ? IDX[v] : 0; });
      for (var cx = 0; cx < W / CH; cx++) for (var cz = 0; cz < W / CH; cz++) dirty[cx + '_' + cz] = [cx, cz];
    };
    E.baseName = function (x, y, z) { return D.baseBlock(x, y, z, E.level, E.theme); };
    E.setBlock = function (x, y, z, name) {
      if (!inb(x, y, z)) return false; grid[gi(x, y, z)] = name ? IDX[name] : 0;
      var cx = Math.floor(x / CH), cz = Math.floor(z / CH); dirty[cx + '_' + cz] = [cx, cz];
      if (x % CH === 0 && cx > 0) dirty[(cx - 1) + '_' + cz] = [cx - 1, cz]; if (x % CH === CH - 1 && cx < W / CH - 1) dirty[(cx + 1) + '_' + cz] = [cx + 1, cz];
      if (z % CH === 0 && cz > 0) dirty[cx + '_' + (cz - 1)] = [cx, cz - 1]; if (z % CH === CH - 1 && cz < W / CH - 1) dirty[cx + '_' + (cz + 1)] = [cx, cz + 1];
      return true;
    };

    // ---------------------------------------------------------------- chương trình + mesh theo chunk
    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(o)); return o; }
    var prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('Không liên kết được shader.');
    var aP = gl.getAttribLocation(prog, 'p'), aC = gl.getAttribLocation(prog, 'c'), uM = gl.getUniformLocation(prog, 'm'), uCam = gl.getUniformLocation(prog, 'cam'), uFog = gl.getUniformLocation(prog, 'fog');
    var dirty = {}, meshes = {};
    function tint(i, x, y, z) {
      var c = colorOf[i], base = c.c;
      if (themeColors && D.ORDER[i - 1] === 'grass') base = themeColors.grass; else if (themeColors && D.ORDER[i - 1] === 'dirt') base = themeColors.dirt;
      var n = (D.hash2(x, z * 3 + y, 7) - 0.5) * 0.1; return [base[0] / 255 * (1 + n), base[1] / 255 * (1 + n), base[2] / 255 * (1 + n)];
    }
    function buildChunk(cx, cz) {
      var op = [], tr = [], x0 = cx * CH, z0 = cz * CH;
      for (var x = x0; x < x0 + CH; x++) for (var z = z0; z < z0 + CH; z++) for (var y = 0; y < H; y++) {
        var i = grid[gi(x, y, z)]; if (!i) continue; var c = colorOf[i], col = tint(i, x, y, z), a = c.a;
        for (var f = 0; f < 6; f++) {
          var F = FACES[f], j = E.get(x + F.n[0], y + F.n[1], z + F.n[2]);
          if (j) { if (j === i) continue; if (colorOf[j].a >= 1) continue; if (a < 1 && colorOf[j].a < 1) continue; }
          if (y === 0 && f === 3) continue;
          var s = c.glow ? 1.15 : F.s, out = a < 1 ? tr : op, r = Math.min(1, col[0] * s), g = Math.min(1, col[1] * s), b = Math.min(1, col[2] * s), v = F.v, q = [0, 1, 2, 0, 2, 3];
          for (var k = 0; k < 6; k++) { var P = v[q[k]]; out.push(x + P[0], y + P[1], z + P[2], r, g, b, a); }
        }
      }
      return { op: upload(op), tr: upload(tr) };
    }
    function upload(arr) { if (!arr.length) return null; var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); return { buf: buf, n: arr.length / 7 }; }
    function free(m) { if (!m) return; if (m.op) gl.deleteBuffer(m.op.buf); if (m.tr) gl.deleteBuffer(m.tr.buf); }
    function flushDirty(max) {
      var ks = Object.keys(dirty), n = 0; for (var i = 0; i < ks.length && n < max; i++, n++) { var d = dirty[ks[i]]; free(meshes[ks[i]]); meshes[ks[i]] = buildChunk(d[0], d[1]); delete dirty[ks[i]]; }
    }
    E.flush = function () { flushDirty(1e9); };

    // thực thể: hộp màu vẽ động mỗi khung hình
    var dyn = gl.createBuffer(), boxes = [];
    function box(cx, cy, cz, sx, sy, sz, col, a, glow) { // tâm đáy (cx,cy,cz), kích thước (sx,sy,sz)
      for (var f = 0; f < 6; f++) { var F = FACES[f], s = glow ? 1.1 : F.s, q = [0, 1, 2, 0, 2, 3];
        for (var k = 0; k < 6; k++) { var P = F.v[q[k]]; boxes.push(cx + (P[0] - 0.5) * sx, cy + P[1] * sy, cz + (P[2] - 0.5) * sz, Math.min(1, col[0] / 255 * s), Math.min(1, col[1] / 255 * s), Math.min(1, col[2] / 255 * s), a === undefined ? 1 : a); } }
    }
    E.entities = [];   // {kind:'npc'|'frag'|'pet'|'item', x,y,z, color, accent, id}
    E.player = { x: 32, y: 8, z: 32, vx: 0, vy: 0, vz: 0, yaw: 0, ground: false, skin: { body: [60, 110, 200], head: [250, 220, 190], accent: [250, 210, 60] }, fx: null, pet: null, walk: 0 };
    E.cam = { yaw: Math.PI * 0.75, pitch: 0.45, dist: 11 };
    E.keys = {}; E.joy = { x: 0, y: 0 }; E.frozen = false; E.canMove = true;
    E.on = function (ev, f) { (E.listeners[ev] = E.listeners[ev] || []).push(f); }; function emit(ev, a) { (E.listeners[ev] || []).forEach(function (f) { try { f(a); } catch (e) { console.error(e); } }); }
    var markers = [];  E.markers = markers;   // vùng đánh dấu {x0,z0,w,d,color}

    function intersects(px, py, pz) { var p = E.player, hw = 0.3; return px + hw > p.x - hw && px < p.x + hw && pz + 1 > p.z - hw && pz < p.z + hw && py + 1 > p.y && py < p.y + 1.75; }
    E.intersectsPlayer = function (x, y, z) { var p = E.player, hw = 0.3; return x + 1 > p.x - hw && x < p.x + hw && z + 1 > p.z - hw && z < p.z + hw && y + 1 > p.y && y < p.y + 1.75; };
    function collides(px, py, pz) {
      var hw = 0.3, x, y, z; for (x = Math.floor(px - hw); x <= Math.floor(px + hw); x++) for (z = Math.floor(pz - hw); z <= Math.floor(pz + hw); z++) for (y = Math.floor(py); y <= Math.floor(py + 1.74); y++) if (E.get(x, y, z)) return true; return false;
    }
    E.spawn = function (x, z) {
      var y = H - 1; while (y > 0 && !E.get(Math.floor(x), y - 1, Math.floor(z))) y--; var p = E.player; p.x = x; p.z = z; p.y = y + 0.01; p.vx = p.vy = p.vz = 0;
    };
    var jumpReq = false; E.jump = function () { jumpReq = true; };
    function physics(dt) {
      var p = E.player, k = E.keys, ix = (k.d || k.ArrowRight ? 1 : 0) - (k.a || k.ArrowLeft ? 1 : 0) + E.joy.x, iz = (k.s || k.ArrowDown ? 1 : 0) - (k.w || k.ArrowUp ? 1 : 0) + E.joy.y;
      var l = Math.hypot(ix, iz); if (l > 1) { ix /= l; iz /= l; } if (E.frozen || !E.canMove) { ix = iz = 0; }
      var sp = (k.Shift ? 8 : 5), cy = E.cam.yaw, fx = -Math.sin(cy), fz = -Math.cos(cy), rx = Math.cos(cy), rz = -Math.sin(cy);
      var tx = (rx * ix - fx * iz) * sp, tz = (rz * ix - fz * iz) * sp; // iz>0 = lùi (trục z màn hình xuống)
      p.vx = tx; p.vz = tz; if (l > 0.05) p.yaw = Math.atan2(-tx, -tz);
      p.vy -= 26 * dt; if (p.vy < -30) p.vy = -30;
      if ((jumpReq || k[' ']) && p.ground && !E.frozen) { p.vy = 8.3; p.ground = false; } jumpReq = false;
      var nx = p.x + p.vx * dt, blocked = false;
      if (!collides(nx, p.y, p.z)) p.x = nx; else blocked = true;
      var nz = p.z + p.vz * dt; if (!collides(p.x, p.y, nz)) p.z = nz; else blocked = true;
      if (blocked && p.ground && l > 0.3 && !collides(p.x + p.vx * dt * 2, p.y + 1.01, p.z + p.vz * dt * 2)) { p.vy = 8.3; p.ground = false; }
      var ny = p.y + p.vy * dt; p.ground = false;
      if (!collides(p.x, ny, p.z)) p.y = ny; else { if (p.vy < 0) { p.ground = true; var fl = Math.floor(ny) + 1; if (!collides(p.x, fl + 0.001, p.z)) p.y = fl + 0.001; } p.vy = 0; }
      p.x = Math.max(0.5, Math.min(W - 0.5, p.x)); p.z = Math.max(0.5, Math.min(W - 0.5, p.z));
      if (l > 0.05 && p.ground) p.walk += dt * 9;
      if (p.y < -12) { emit('fell'); }
    }

    // ---------------------------------------------------------------- tia chọn khối (DDA)
    var view = { eye: [0, 0, 0], fwd: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0], mvp: null, fov: 0.9 };
    E.ray = function (sx, sy) {
      var r = canvas.getBoundingClientRect(), nx = ((sx - r.left) / r.width) * 2 - 1, ny = 1 - ((sy - r.top) / r.height) * 2, t = Math.tan(view.fov / 2), asp = r.width / r.height;
      var d = [view.fwd[0] + view.right[0] * nx * t * asp + view.up[0] * ny * t, view.fwd[1] + view.right[1] * nx * t * asp + view.up[1] * ny * t, view.fwd[2] + view.right[2] * nx * t * asp + view.up[2] * ny * t];
      var l = Math.hypot(d[0], d[1], d[2]); return { o: view.eye.slice(), d: [d[0] / l, d[1] / l, d[2] / l] };
    };
    E.pick = function (sx, sy, maxd) {
      var R = E.ray(sx, sy), o = R.o, d = R.d, x = Math.floor(o[0]), y = Math.floor(o[1]), z = Math.floor(o[2]);
      var sx_ = d[0] > 0 ? 1 : -1, sy_ = d[1] > 0 ? 1 : -1, sz_ = d[2] > 0 ? 1 : -1;
      var td = [Math.abs(1 / (d[0] || 1e-9)), Math.abs(1 / (d[1] || 1e-9)), Math.abs(1 / (d[2] || 1e-9))];
      var tm = [((d[0] > 0 ? x + 1 : x) - o[0]) / (d[0] || 1e-9), ((d[1] > 0 ? y + 1 : y) - o[1]) / (d[1] || 1e-9), ((d[2] > 0 ? z + 1 : z) - o[2]) / (d[2] || 1e-9)], face = [0, 0, 0], t = 0;
      for (var i = 0; i < 160; i++) {
        if (E.get(x, y, z) && t > 0.01) return { hit: [x, y, z], face: face, name: E.getName(x, y, z) };
        if (tm[0] < tm[1] && tm[0] < tm[2]) { x += sx_; t = tm[0]; tm[0] += td[0]; face = [-sx_, 0, 0]; } else if (tm[1] < tm[2]) { y += sy_; t = tm[1]; tm[1] += td[1]; face = [0, -sy_, 0]; } else { z += sz_; t = tm[2]; tm[2] += td[2]; face = [0, 0, -sz_]; }
        if (t > (maxd || 40)) break; if (x < -1 || z < -1 || x > W || z > W || y < -1 || y > H + 2) { if (t > 3) break; }
      }
      return null;
    };
    E.project = function (x, y, z) {
      var m = view.mvp; if (!m) return null; var cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (cw <= 0.1) return null; var r = canvas.getBoundingClientRect(); return { x: (cx / cw * 0.5 + 0.5) * r.width, y: (1 - (cy / cw * 0.5 + 0.5)) * r.height, d: cw };
    };

    // ---------------------------------------------------------------- vẽ
    function addEntities(t) {
      var p = E.player, sk = p.skin, sw = Math.sin(p.walk) * 0.45, bob = 0;
      box(p.x, p.y + 0.6, p.z, 0.55, 0.7, 0.32, sk.body); box(p.x, p.y + 1.3, p.z, 0.46, 0.46, 0.46, sk.head);
      var lx = Math.cos(p.yaw) * 0.14, lz = -Math.sin(p.yaw) * 0.14;
      box(p.x - lx, p.y, p.z - lz + sw * 0.1 * Math.cos(p.yaw), 0.2, 0.6, 0.22, sk.accent); box(p.x + lx, p.y, p.z + lz - sw * 0.1 * Math.cos(p.yaw), 0.2, 0.6, 0.22, sk.accent);
      box(p.x - Math.sin(p.yaw) * 0.2, p.y + 1.3, p.z - Math.cos(p.yaw) * 0.2, 0.34, 0.12, 0.2, sk.accent);   // "mặt nạ/kính" chỉ hướng nhìn
      if (p.fx) for (var i = 0; i < 6; i++) { var a = t * 0.002 + i * 1.05, r = 0.9 + 0.2 * Math.sin(t * 0.003 + i); box(p.x + Math.cos(a) * r, p.y + 0.9 + Math.sin(t * 0.004 + i * 2) * 0.5, p.z + Math.sin(a) * r, 0.12, 0.12, 0.12, p.fx, 0.9, true); }
      if (p.pet) { var pa = t * 0.0015, px = p.x + Math.cos(pa) * 1.4, pz = p.z + Math.sin(pa) * 1.4, py = p.pet.float ? p.y + 1.2 + Math.sin(t * 0.004) * 0.15 : E.groundAt(px, pz) + Math.abs(Math.sin(t * 0.006)) * 0.15; box(px, py, pz, 0.5, p.pet.float ? 0.5 : 0.4, 0.5, p.pet.color); box(px, py + 0.2, pz - 0.26, 0.2, 0.1, 0.05, [30, 30, 40]); }
      E.entities.forEach(function (e) {
        if (e.hidden) return;
        if (e.kind === 'npc') { var c = e.color, ac = e.accent, y = e.y; box(e.x, y, e.z, 0.7, 1.0, 0.45, c); box(e.x, y + 1.0, e.z, 0.5, 0.5, 0.5, [250, 225, 200]); box(e.x, y + 1.5, e.z, 0.56, 0.18, 0.56, ac); if (e.mark) box(e.x, y + 2.3 + Math.sin(t * 0.005) * 0.15, e.z, 0.25, 0.25, 0.25, [255, 220, 40], 1, true); }
        else if (e.kind === 'frag') { var hy = e.y + 0.5 + Math.sin(t * 0.004 + e.x) * 0.2, a2 = t * 0.003; box(e.x, hy, e.z, 0.5 + 0.1 * Math.sin(a2), 0.5, 0.5, [255, 214, 60], 1, true); box(e.x, hy + 0.25, e.z, 0.2, 0.9, 0.2, [255, 244, 170], 0.8, true); }
        else if (e.kind === 'beacon') box(e.x, e.y, e.z, 0.12, 6, 0.12, e.color || [255, 255, 255], 0.55, true);
      });
      markers.forEach(function (m) { // viền vùng đánh dấu nằm trên mặt đất
        var yy = m.y; for (var i = 0; i < m.w; i++) { box(m.x0 + i + 0.5, yy, m.z0 + 0.5, 0.9, 0.1, 0.12, m.color, 0.9, true); box(m.x0 + i + 0.5, yy, m.z0 + m.d - 0.5, 0.9, 0.1, 0.12, m.color, 0.9, true); }
        for (var j = 1; j < m.d - 1; j++) { box(m.x0 + 0.5, yy, m.z0 + j + 0.5, 0.12, 0.1, 0.9, m.color, 0.9, true); box(m.x0 + m.w - 0.5, yy, m.z0 + j + 0.5, 0.12, 0.1, 0.9, m.color, 0.9, true); }
      });
      if (E.cursor) { var c2 = E.cursor; box(c2[0] + 0.5, c2[1] - 0.01, c2[2] + 0.5, 1.02, 1.02, 1.02, E.cursorColor || [255, 255, 255], 0.28, true); }
    }
    E.groundAt = function (x, z) { var xi = Math.floor(x), zi = Math.floor(z); for (var y = H - 1; y >= 0; y--) if (E.get(xi, y, zi)) return y + 1; return 0; };

    var last = 0, raf = 0, alive = true, waterBuf = gl.createBuffer(), fps = 0, fc = 0, ft = 0;
    function resize() { var r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2); var w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr)); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } }
    function frame(ts) {
      if (!alive) return; raf = requestAnimationFrame(frame); var dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts; fc++; ft += dt; if (ft > 1) { fps = fc / ft; fc = 0; ft = 0; E.fps = fps; }
      resize(); physics(dt); flushDirty(3);
      var p = E.player, cm = E.cam, cp = Math.cos(cm.pitch), tgt = [p.x, p.y + 1.2, p.z];
      var eye = [tgt[0] + Math.sin(cm.yaw) * cp * cm.dist, tgt[1] + Math.sin(cm.pitch) * cm.dist, tgt[2] + Math.cos(cm.yaw) * cp * cm.dist];
      // không cho camera chui vào khối: kéo lại gần nhân vật
      for (var s = 1; s > 0.12; s -= 0.04) { var ex = tgt[0] + (eye[0] - tgt[0]) * s, ey = tgt[1] + (eye[1] - tgt[1]) * s, ez = tgt[2] + (eye[2] - tgt[2]) * s; if (!solid(ex, ey, ez)) { eye = [ex, ey, ez]; break; } }
      var fwd = [tgt[0] - eye[0], tgt[1] - eye[1], tgt[2] - eye[2]], fl = Math.hypot(fwd[0], fwd[1], fwd[2]); fwd = [fwd[0] / fl, fwd[1] / fl, fwd[2] / fl];
      var rx = fwd[1] * 0 - fwd[2] * 1 * 0, right = [-fwd[2], 0, fwd[0]], rl = Math.hypot(right[0], right[2]) || 1; right = [right[0] / rl, 0, right[2] / rl]; var up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
      view.eye = eye; view.fwd = fwd; view.right = right; view.up = up;
      var asp = canvas.width / canvas.height, mvp = mul(perspective(view.fov, asp, 0.1, 160), lookAt(eye, tgt, [0, 1, 0])); view.mvp = mvp;
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(E.fog[0], E.fog[1], E.fog[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      gl.useProgram(prog); gl.uniformMatrix4fv(uM, false, mvp); gl.uniform3f(uCam, eye[0], eye[1], eye[2]); gl.uniform3f(uFog, E.fog[0], E.fog[1], E.fog[2]); gl.enableVertexAttribArray(aP); gl.enableVertexAttribArray(aC);
      function draw(b) { gl.bindBuffer(gl.ARRAY_BUFFER, b.buf); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(aC, 4, gl.FLOAT, false, 28, 12); gl.drawArrays(gl.TRIANGLES, 0, b.n); }
      Object.keys(meshes).forEach(function (k) { if (meshes[k] && meshes[k].op) draw(meshes[k].op); });
      boxes = []; addEntities(ts); gl.disable(gl.CULL_FACE);
      // nước: mặt phẳng lớn ở y=2.6
      var wq = [], wy = 2.6, S = 300, wc = [0.24, 0.5, 0.78, 0.72]; [[-S, -S], [S + W, -S], [S + W, S + W], [-S, -S], [S + W, S + W], [-S, S + W]].forEach(function (P) { wq.push(P[0], wy, P[1], wc[0], wc[1], wc[2], wc[3]); });
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.bindBuffer(gl.ARRAY_BUFFER, waterBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(wq), gl.DYNAMIC_DRAW); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(aC, 4, gl.FLOAT, false, 28, 12); gl.drawArrays(gl.TRIANGLES, 0, 6);
      Object.keys(meshes).forEach(function (k) { if (meshes[k] && meshes[k].tr) draw(meshes[k].tr); });
      gl.depthMask(true);
      if (boxes.length) { gl.bindBuffer(gl.ARRAY_BUFFER, dyn); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(boxes), gl.DYNAMIC_DRAW); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(aC, 4, gl.FLOAT, false, 28, 12); gl.drawArrays(gl.TRIANGLES, 0, boxes.length / 7); }
      gl.disable(gl.BLEND);
      emit('frame', dt);
    }
    E.start = function () { if (!raf) { alive = true; raf = requestAnimationFrame(frame); } };
    E.destroy = function () { alive = false; cancelAnimationFrame(raf); raf = 0; Object.keys(meshes).forEach(function (k) { free(meshes[k]); }); meshes = {}; try { var ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); } catch (_) {} };
    E.view = view; E.stats = function () { var n = 0; Object.keys(meshes).forEach(function (k) { if (meshes[k]) n += (meshes[k].op ? meshes[k].op.n : 0) + (meshes[k].tr ? meshes[k].tr.n : 0); }); return { triangles: n / 3, fps: E.fps || 0, chunks: Object.keys(meshes).length }; };
    E.screenshot = function () { return new Promise(function (res) { canvas.toBlob(res, 'image/png'); }); };

    // ---------------------------------------------------------------- điều khiển (chuột/phím/cảm ứng) — gắn vào canvas
    var drag = null;
    function down(e) { canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: 0, t: Date.now(), btn: e.button }; }
    function move(e) {
      var r = canvas.getBoundingClientRect(); if (e.pointerType === 'mouse' && !drag) emit('hover', { x: e.clientX, y: e.clientY });
      if (!drag || drag.id !== e.pointerId) return; var dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.moved > 6) { E.cam.yaw -= dx * 0.006; E.cam.pitch = Math.max(0.05, Math.min(1.4, E.cam.pitch + dy * 0.005)); }
    }
    function up(e) { if (!drag || drag.id !== e.pointerId) return; var d = drag; drag = null; if (d.moved <= 6 && Date.now() - d.t < 500) emit('tap', { x: e.clientX, y: e.clientY, button: d.btn }); }
    function wheel(e) { e.preventDefault(); E.cam.dist = Math.max(3, Math.min(24, E.cam.dist + e.deltaY * 0.01)); }
    function kd(e) { if (/INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '')) return; var k = e.key.length === 1 ? e.key.toLowerCase() : e.key; E.keys[k] = true; if (k === ' ' || k.indexOf('Arrow') === 0) e.preventDefault(); emit('key', k); }
    function ku(e) { var k = e.key.length === 1 ? e.key.toLowerCase() : e.key; E.keys[k] = false; if (k === 'Shift') E.keys.Shift = false; }
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', function () { drag = null; });
    canvas.addEventListener('wheel', wheel, { passive: false }); canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); }); canvas.style.touchAction = 'none';
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    var d0 = E.destroy; E.destroy = function () { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); d0(); };
    return E;
  }
  window.MTVoxel = { create: create };
})();
