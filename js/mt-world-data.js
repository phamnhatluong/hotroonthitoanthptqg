/*
 * MathTutor World — dữ liệu & logic thuần (không DOM, không Firebase) → kiểm thử được bằng Node.
 * Gồm: bảng khối (28), địa hình sinh theo công thức, mã hóa/giải mã chunk, blueprint, cốt truyện "THE LOST EQUATION".
 * Quy ước thế giới: lưới 64×64 ô (x,z ∈ [0,64)), cao tối đa 24 (y ∈ [0,24)). Chia 4×4 chunk, mỗi chunk 16×16.
 * Đảo luôn tâm (32,32): cấp 1 bán kính 16 (32×32), cấp 2: 24 (48×48), cấp 3: 32 (64×64) → mở rộng không làm trôi công trình cũ.
 * Chỉ lưu "thay đổi so với địa hình sinh sẵn": khối người chơi đặt (id>0) và ô địa hình bị phá (id 0).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.MTWorldData = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var W = 64, H = 24, CH = 16, NCH = 4;

  // c = màu RGB; a = độ trong suốt (1 = đặc); glow = tự phát sáng; solid=false → đi xuyên qua (không dùng hiện tại); pack = tên vật phẩm cửa hàng cần có (không có = miễn phí)
  var BLOCKS = {
    grass: { name: 'Cỏ', c: [96, 160, 64] }, dirt: { name: 'Đất', c: [134, 96, 67] }, stone: { name: 'Đá', c: [128, 128, 132] }, sand: { name: 'Cát', c: [226, 208, 150] },
    log: { name: 'Thân gỗ', c: [110, 80, 50] }, leaves: { name: 'Lá', c: [60, 130, 60] }, snow: { name: 'Tuyết', c: [240, 246, 252] }, cobble: { name: 'Đá cuội', c: [110, 110, 112] },
    chalk: { name: 'Bảng phấn', c: [38, 70, 58] }, grid: { name: 'Giấy kẻ ô', c: [236, 240, 250] }, wool_blue: { name: 'Len xanh', c: [60, 110, 200] }, wool_red: { name: 'Len đỏ', c: [200, 64, 64] },
    plank: { name: 'Ván gỗ', c: [188, 148, 92], pack: 'pack_wood' }, roof: { name: 'Mái ngói', c: [176, 70, 52], pack: 'pack_wood' }, window: { name: 'Cửa sổ', c: [170, 210, 230], a: 0.55, pack: 'pack_wood' }, fence: { name: 'Hàng rào', c: [150, 110, 70], pack: 'pack_wood' },
    brick: { name: 'Gạch đá', c: [150, 150, 156], pack: 'pack_stone' }, pillar: { name: 'Cột đá', c: [208, 204, 196], pack: 'pack_stone' }, rampart: { name: 'Tường thành', c: [100, 96, 104], pack: 'pack_stone' }, mossy: { name: 'Đá rêu', c: [96, 130, 88], pack: 'pack_stone' },
    glass: { name: 'Kính', c: [190, 225, 240], a: 0.4, pack: 'pack_glass' }, concrete: { name: 'Bê tông', c: [172, 172, 176], pack: 'pack_glass' }, metal: { name: 'Kim loại', c: [150, 160, 172], pack: 'pack_glass' }, led: { name: 'Đèn LED', c: [120, 230, 255], glow: 1, pack: 'pack_glass' },
    table: { name: 'Bàn', c: [150, 100, 60], pack: 'pack_furniture' }, chair: { name: 'Ghế', c: [170, 120, 80], pack: 'pack_furniture' }, bed: { name: 'Giường', c: [220, 120, 150], pack: 'pack_furniture' }, lamp: { name: 'Đèn', c: [255, 224, 140], glow: 1, pack: 'pack_furniture' }
  };
  // Khối "nhiệm vụ" chỉ dùng trong cốt truyện (không đặt được): cổng, mảnh phương trình, bệ NPC.
  var SPECIAL = { gate: { name: 'Cổng cổ', c: [90, 84, 120] }, rune: { name: 'Phiến chữ', c: [140, 110, 200], glow: 1 }, shard: { name: 'Mảnh phương trình', c: [255, 220, 90], glow: 1 }, altar: { name: 'Bệ đá', c: [168, 160, 150] } };
  var ORDER = Object.keys(BLOCKS).concat(Object.keys(SPECIAL));      // chỉ số 1.. = ORDER[i-1]; 0 = không khí/đã phá
  var IDX = {}; ORDER.forEach(function (k, i) { IDX[k] = i + 1; });
  var BASE = Object.keys(BLOCKS).filter(function (k) { return !BLOCKS[k].pack; });

  /** Danh sách khối người chơi dùng được, theo kho đồ (inventory: {itemId:...}). */
  function unlockedBlocks(inventory) { inventory = inventory || {}; return Object.keys(BLOCKS).filter(function (k) { return !BLOCKS[k].pack || inventory[BLOCKS[k].pack]; }); }

  // -------------------------------------------------------------------------------- địa hình
  function hash2(x, z, s) { var h = (x * 374761393 + z * 668265263 + (s || 0) * 1274126177) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function vnoise(x, z, s) { var xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    var a = hash2(xi, zi, s), b = hash2(xi + 1, zi, s), c = hash2(xi, zi + 1, s), d = hash2(xi + 1, zi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
  var RADIUS = [0, 16, 24, 32];
  function islandRadius(level) { return RADIUS[Math.max(1, Math.min(3, level | 0))]; }
  /** Chiều cao cột đất tại (x,z) (0 = nước/ngoài đảo). Chiều cao là hàm thuần của (x,z,cấp đảo) ⇒ mọi người xem cùng một đảo. */
  function groundHeight(x, z, level) {
    var R = islandRadius(level), dx = x + 0.5 - W / 2, dz = z + 0.5 - W / 2, d = Math.sqrt(dx * dx + dz * dz), wob = (vnoise(x / 5, z / 5, 11) - 0.5) * 3.2;
    if (d > R - 1 + wob) return 0;
    var base = 3 + Math.floor(vnoise(x / 9, z / 9, 5) * 2.6);
    return d > R - 2.5 + wob ? Math.min(base, 3) : base;                 // bờ phẳng để dễ xây
  }
  /** Khối địa hình sinh sẵn tại (x,y,z) hoặc null. theme: 'meadow' | 'snow' | 'desert'. */
  function terrainBlock(x, y, z, level, theme) {
    var h = groundHeight(x, z, level); if (y >= h || h === 0) return null;
    if (y === h - 1) { if (theme === 'snow') return 'snow'; if (theme === 'desert') return 'sand'; var R = islandRadius(level), dx = x + 0.5 - W / 2, dz = z + 0.5 - W / 2; return Math.sqrt(dx * dx + dz * dz) > R - 3 ? 'sand' : 'grass'; }
    if (y >= h - 3) return theme === 'desert' ? 'sand' : 'dirt';
    return 'stone';
  }
  /** Cây/đá trang trí (sinh sẵn, thay đổi được như địa hình). */
  function decoBlock(x, y, z, level, theme) {
    var h = groundHeight(x, z, level); if (h === 0 || y < h) return null;
    var R = islandRadius(level), dx = x + 0.5 - W / 2, dz = z + 0.5 - W / 2, d = Math.sqrt(dx * dx + dz * dz);
    if (d < 7 || d > R - 4 || theme === 'desert') return null;                                  // chừa sân giữa đảo cho NPC
    // cây thưa: lưới 7×7, lệch ngẫu nhiên
    var gx = Math.floor(x / 7), gz = Math.floor(z / 7), tx = gx * 7 + 1 + Math.floor(hash2(gx, gz, 21) * 5), tz = gz * 7 + 1 + Math.floor(hash2(gx, gz, 22) * 5);
    if (hash2(gx, gz, 23) < 0.45 || groundHeight(tx, tz, level) < 3) return null;
    var th = groundHeight(tx, tz, level), ddx = x - tx, ddz = z - tz, yy = y - th;
    if (ddx === 0 && ddz === 0 && yy >= 0 && yy < 4) return 'log';
    if (yy >= 2 && yy <= 4 && Math.abs(ddx) + Math.abs(ddz) <= (yy === 4 ? 1 : 2) && !(ddx === 0 && ddz === 0 && yy < 4)) return 'leaves';
    return null;
  }
  function baseBlock(x, y, z, level, theme) { if (y < 0 || y >= H || x < 0 || z < 0 || x >= W || z >= W) return null; return terrainBlock(x, y, z, level, theme) || decoBlock(x, y, z, level, theme); }

  // -------------------------------------------------------------------------------- chunk
  function chunkId(cx, cz) { return cx + '_' + cz; }
  function chunkOf(x, z) { return [Math.floor(x / CH), Math.floor(z / CH)]; }
  /** delta: bản đồ "x,y,z" → tên khối | 0 (đã phá). Trả chuỗi 'x.y.z.i;…' (base36), n = số mục. */
  function encodeChunk(entries) {
    var out = [], n = 0; entries.forEach(function (e) { out.push(e[0].toString(36) + '.' + e[1].toString(36) + '.' + e[2].toString(36) + '.' + (e[3] ? IDX[e[3]] : 0).toString(36)); n++; });
    return { d: out.join(';'), n: n };
  }
  function decodeChunk(d) {
    var res = []; if (!d) return res;
    d.split(';').forEach(function (s) { var p = s.split('.'); if (p.length !== 4) return; var x = parseInt(p[0], 36), y = parseInt(p[1], 36), z = parseInt(p[2], 36), i = parseInt(p[3], 36);
      if (!(x >= 0 && x < W && y >= 0 && y < H && z >= 0 && z < W) || !(i >= 0 && i <= ORDER.length)) return; res.push([x, y, z, i ? ORDER[i - 1] : 0]); });
    return res;
  }

  // -------------------------------------------------------------------------------- blueprint (dx,dy,dz,block), gốc ở góc dưới-trái-trước
  function bpHouse() { var o = [], x, y, z; for (x = 0; x < 7; x++) for (z = 0; z < 5; z++) { o.push([x, 0, z, 'plank']); }
    for (y = 1; y <= 3; y++) for (x = 0; x < 7; x++) for (z = 0; z < 5; z++) { var edge = x === 0 || x === 6 || z === 0 || z === 4; if (!edge) continue;
      if (z === 0 && x === 3 && y <= 2) continue; if (y === 2 && ((z === 0 && (x === 1 || x === 5)) || (x === 0 && z === 2) || (x === 6 && z === 2))) { o.push([x, y, z, 'window']); continue; } o.push([x, y, z, 'plank']); }
    for (x = -1; x <= 7; x++) for (z = -1; z <= 5; z++) o.push([x, 4, z, 'roof']); return o; }
  function bpTower() { var o = [], y, a; for (y = 0; y < 12; y++) { for (a = 0; a < 5; a++) for (var b = 0; b < 5; b++) { var edge = a === 0 || a === 4 || b === 0 || b === 4; if (!edge) continue; if (y % 4 === 2 && a === 2 && (b === 0 || b === 4)) continue; o.push([a, y, b, y < 11 ? 'brick' : 'rampart']); } }
    for (a = 0; a < 5; a++) for (b = 0; b < 5; b++) if ((a + b) % 2 === 0) o.push([a, 12, b, 'rampart']); return o; }
  function bpBridge() { var o = [], i; for (i = 0; i < 9; i++) { for (var w = 0; w < 3; w++) o.push([i, 1 + (i > 0 && i < 8 ? 1 : 0), w, 'plank']); if (i === 0 || i === 8) for (w = 0; w < 3; w += 2) o.push([i, 0, w, 'log']); }
    for (i = 1; i < 8; i++) { o.push([i, 3, 0, 'fence']); o.push([i, 3, 2, 'fence']); } return o; }
  var BLUEPRINTS = { house: { name: 'Nhà nhỏ', item: 'bp_house', build: bpHouse }, tower: { name: 'Tháp canh', item: 'bp_tower', build: bpTower }, bridge: { name: 'Cầu vòm', item: 'bp_bridge', build: bpBridge } };

  // -------------------------------------------------------------------------------- cốt truyện
  var C = W / 2;                                                       // tâm đảo
  var NPCS = {
    numeris: { name: 'Trưởng lão Numeris', pos: [C, C + 5], color: [235, 235, 245], accent: [250, 210, 60], role: 'Người giữ Phương trình cổ' },
    luna: { name: 'Luna', pos: [C - 9, C - 1], color: [90, 180, 120], accent: [250, 120, 160], role: 'Nhà thực vật học, thích hình học' },
    bran: { name: 'Bran', pos: [C + 9, C - 3], color: [180, 120, 70], accent: [60, 90, 160], role: 'Thợ xây, cần tính toán chính xác' },
    axiom: { name: 'Axiom', pos: [C, C - 10], color: [150, 165, 190], accent: [120, 230, 255], role: 'Robot quan sát, nói bằng tiên đề' }
  };
  var FRAGS = [[C + 12, C + 9], [C - 13, C + 7], [C + 3, C + 14], [C - 4, C - 14], [C + 14, C - 9]];   // 5 mảnh phương trình (vị trí cố định)
  var STORY = {
    title: 'THE LOST EQUATION',
    intro: 'Hòn đảo của bạn từng giữ một Phương trình cổ biết cách giữ cân bằng cho cả thế giới. Nó vỡ thành 5 mảnh. Hãy giải các bài toán thật để đánh thức cổ vật và khôi phục nó.',
    // need = số câu đúng liên tiếp cần giải (câu hỏi sinh từ ngân hàng đã kiểm chứng theo lớp/kỹ năng); kind: main/side/restore
    chapters: [
      { n: 1, id: 'c1', npc: 'numeris', title: 'Chương 1 · Tiếng gọi của cổ vật', grade: 9, need: 3, kind: 'main', lines: ['Cháu đến rồi. Cánh cổng cổ chỉ mở với người biết cân bằng hai vế.', 'Hãy giải 3 bài để đánh thức nó.'], done: 'Cánh cổng rung lên và sáng. Mảnh vỡ đầu tiên đã thức tỉnh!' },
      { n: 2, id: 'c2', npc: 'luna', title: 'Chương 2 · Cây cầu vỡ', grade: 10, need: 3, kind: 'main', build: { restore: true, need: 12 }, lines: ['Cây cầu bên rìa đảo hỏng rồi. Hãy sửa nó: đặt ít nhất 12 khối vào khu vực đánh dấu (ô sáng).', 'Rồi giải 3 bài của chị để hoàn tất.'], done: 'Cầu liền lại — Luna mỉm cười!' },
      { n: 3, id: 'c3', npc: 'bran', title: 'Chương 3 · Ngôi nhà cân bằng', grade: 11, need: 3, kind: 'main', build: { zone: true, need: 30 }, lines: ['Nhà này cần đo đạc chuẩn xác. Xây ít nhất 30 khối trong khu vực đánh dấu.', 'Rồi giải 3 bài về tính toán.'], done: 'Bran gật đầu: "Công trình vững như chứng minh vậy."' },
      { n: 4, id: 'c4', npc: 'axiom', title: 'Chương 4 · Tiên đề của Axiom', grade: 12, need: 4, kind: 'main', lines: ['Axiom: Mọi mảnh vỡ đều có dấu vết. Hãy chứng minh năng lực qua 4 bài.', 'Cần nhặt đủ 5 mảnh phương trình trên đảo (chói sáng màu vàng).'], needFrags: 3, done: 'Axiom: Tiên đề được thỏa mãn.' },
      { n: 5, id: 'c5', npc: 'numeris', title: 'Chương 5 · Phương trình trở lại', grade: 0, need: 5, kind: 'main', needFrags: 5, lines: ['Cháu đã gom đủ 5 mảnh. Giải 5 bài cuối để ghép lại Phương trình cổ.'], done: 'Phương trình cổ đã được khôi phục. Hòn đảo ổn định trở lại!' }
    ],
    // nhiệm vụ phụ (mỗi cái một lần): kỹ năng/độ khó lấy từ ngân hàng sinh đề, số câu đúng cần có
    side: [
      { id: 's1', npc: 'luna', title: 'Đo vườn hoa', grade: 10, need: 2 }, { id: 's2', npc: 'bran', title: 'Tính vật liệu', grade: 9, need: 2 }, { id: 's3', npc: 'axiom', title: 'Câu đố chớp nhoáng', grade: 11, need: 2 }
    ],
    zone: { name: 'Khu xây dựng của Bran', x0: C + 4, z0: C + 8, w: 8, d: 8 },
    bridgeZone: { name: 'Cây cầu vỡ', x0: C - 16, z0: C - 4, w: 3, d: 10 }
  };
  /** Chọn kỹ năng của một chương/nhiệm vụ từ danh sách SKILLS (lọc theo lớp; grade 0 = mọi lớp), ưu tiên kỹ năng chưa làm chủ. */
  function pickSkill(skills, grade, mastered, seed) {
    var pool = skills.filter(function (s) { return !grade || s.grade === grade; }); if (!pool.length) pool = skills;
    var open = pool.filter(function (s) { return !(mastered && mastered[s.id]); }); if (open.length) pool = open;
    return pool[Math.abs(seed | 0) % pool.length];
  }
  /** Chương kế tiếp chưa xong. progress = { done: {id: ts}, frags: {i:1} }. */
  function nextChapter(progress) { var d = (progress && progress.done) || {}; for (var i = 0; i < STORY.chapters.length; i++) if (!d[STORY.chapters[i].id]) return STORY.chapters[i]; return null; }
  function fragCount(progress) { return Object.keys((progress && progress.frags) || {}).length; }
  function inZone(z, x, zz) { return x >= z.x0 && x < z.x0 + z.w && zz >= z.z0 && zz < z.z0 + z.d; }

  return { W: W, H: H, CH: CH, NCH: NCH, BLOCKS: BLOCKS, SPECIAL: SPECIAL, ORDER: ORDER, IDX: IDX, BASE: BASE, unlockedBlocks: unlockedBlocks, islandRadius: islandRadius, groundHeight: groundHeight, terrainBlock: terrainBlock,
    baseBlock: baseBlock, chunkId: chunkId, chunkOf: chunkOf, encodeChunk: encodeChunk, decodeChunk: decodeChunk, BLUEPRINTS: BLUEPRINTS, NPCS: NPCS, FRAGS: FRAGS, STORY: STORY, pickSkill: pickSkill,
    nextChapter: nextChapter, fragCount: fragCount, inZone: inZone, hash2: hash2, CENTER: C };
});
