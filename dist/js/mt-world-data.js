/*
 * MathTutor World — Pure deterministic data & simulation rules (UMD: Browser + Node).
 * Powers BOTH the MathTutor Firestore island ecosystem ("THE LOST EQUATION") AND
 * the complete voxel survival & story campaign ("Echoes of the Shattered Realm").
 *
 * Backward-compatibility invariants preserved:
 * - W=64, H=32 (all legacy y in [0,24) decode identically), CH=16, NCH=4, CENTER=32.
 * - First 32 entries of ORDER match legacy 28 BLOCKS + 4 SPECIAL indices 1..32 so existing Firestore chunks decode intact.
 * - unlockedBlocks, groundHeight, terrainBlock, baseBlock, encodeChunk, decodeChunk, BLUEPRINTS, NPCS, FRAGS, STORY, pickSkill, nextChapter, fragCount, inZone preserved.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MTWorldData = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = 64, H = 32, CH = 16, NCH = 4, C = W / 2;

  // ------------------------------------------------------------------ Deterministic Seeded PRNG (Mulberry32)
  function createSeededRandom(seed) {
    var a = (Number(seed) || 1) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2(x, z, s) {
    var h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul((s || 0) | 0, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function hash3(x, y, z, s) {
    var h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 1442695041) + Math.imul(z | 0, 668265263) + Math.imul((s || 0) | 0, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function vnoise(x, z, s) {
    var xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
    var u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    var a = hash2(xi, zi, s), b = hash2(xi + 1, zi, s), c = hash2(xi, zi + 1, s), d = hash2(xi + 1, zi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  function fbm2(x, z, s) {
    return vnoise(x, z, s) * 0.58 + vnoise(x * 2.03, z * 2.03, s + 17) * 0.29 + vnoise(x * 4.11, z * 4.11, s + 43) * 0.13;
  }

  // ------------------------------------------------------------------ Blocks (Legacy 28 + Survival/Biome Additions)
  // hardness: base seconds with bare hands; minTier: 0=hand, 1=wood, 2=stone, 3=iron, 4=crystal
  // tex: procedural texture archetype used by PBR CanvasTexture generator
  var LEGACY_BLOCKS = {
    grass:     { name: 'Cỏ rừng',     c: [86, 158, 62],   hardness: 0.55, minTier: 0, drop: 'dirt',          tex: 'grass' },
    dirt:      { name: 'Đất mùn',     c: [132, 94, 64],   hardness: 0.50, minTier: 0, drop: 'dirt',          tex: 'dirt' },
    stone:     { name: 'Đá nguyên',   c: [128, 132, 140], hardness: 1.45, minTier: 1, drop: 'cobble',        tex: 'stone' },
    sand:      { name: 'Cát vàng',    c: [224, 204, 146], hardness: 0.45, minTier: 0, drop: 'sand',          tex: 'sand' },
    log:       { name: 'Thân gỗ sồi', c: [112, 78, 46],   hardness: 0.85, minTier: 0, drop: 'log',           tex: 'log' },
    leaves:    { name: 'Tán lá sồi',  c: [54, 134, 58],   hardness: 0.25, minTier: 0, drop: 'berry', dropChance: 0.38, tex: 'leaves' },
    snow:      { name: 'Tuyết đỉnh',  c: [238, 246, 254], hardness: 0.40, minTier: 0, drop: 'snow',          tex: 'snow' },
    cobble:    { name: 'Đá cuội',     c: [112, 115, 122], hardness: 1.25, minTier: 1, drop: 'cobble',        tex: 'cobble' },
    chalk:     { name: 'Bảng phấn',   c: [38, 72, 58],    hardness: 0.80, minTier: 0, drop: 'chalk',         tex: 'smooth' },
    grid:      { name: 'Giấy kẻ ô',   c: [236, 240, 250], hardness: 0.60, minTier: 0, drop: 'grid',          tex: 'grid' },
    wool_blue: { name: 'Len xanh',    c: [58, 110, 204],  hardness: 0.45, minTier: 0, drop: 'wool_blue',     tex: 'cloth' },
    wool_red:  { name: 'Len đỏ',      c: [202, 62, 64],   hardness: 0.45, minTier: 0, drop: 'wool_red',      tex: 'cloth' },
    plank:     { name: 'Ván gỗ',      c: [188, 146, 90],  hardness: 0.80, minTier: 0, drop: 'plank',         tex: 'plank', pack: 'pack_wood' },
    roof:      { name: 'Mái ngói',    c: [176, 70, 52],   hardness: 1.00, minTier: 0, drop: 'roof',          tex: 'brick', pack: 'pack_wood' },
    window:    { name: 'Cửa sổ',      c: [170, 214, 236], a: 0.52, hardness: 0.45, minTier: 0, drop: 'window', tex: 'glass', pack: 'pack_wood' },
    fence:     { name: 'Hàng rào',    c: [152, 112, 70],  hardness: 0.75, minTier: 0, drop: 'fence',         tex: 'plank', pack: 'pack_wood' },
    brick:     { name: 'Gạch đá',     c: [152, 152, 160], hardness: 1.50, minTier: 1, drop: 'brick',         tex: 'brick', pack: 'pack_stone' },
    pillar:    { name: 'Cột đá',      c: [210, 206, 196], hardness: 1.50, minTier: 1, drop: 'pillar',        tex: 'pillar', pack: 'pack_stone' },
    rampart:   { name: 'Tường thành', c: [102, 98, 108],  hardness: 1.70, minTier: 1, drop: 'rampart',       tex: 'brick', pack: 'pack_stone' },
    mossy:     { name: 'Đá rêu',      c: [92, 132, 84],   hardness: 1.35, minTier: 1, drop: 'mossy',         tex: 'mossy', pack: 'pack_stone' },
    glass:     { name: 'Kính trong',  c: [190, 228, 244], a: 0.38, hardness: 0.40, minTier: 0, drop: 'glass', tex: 'glass', pack: 'pack_glass' },
    concrete:  { name: 'Bê tông',     c: [174, 176, 180], hardness: 1.60, minTier: 1, drop: 'concrete',      tex: 'smooth', pack: 'pack_glass' },
    metal:     { name: 'Kim loại',    c: [152, 164, 178], hardness: 2.00, minTier: 2, drop: 'metal',         tex: 'metal', metalness: 0.72, roughness: 0.32, pack: 'pack_glass' },
    led:       { name: 'Đèn tinh thể',c: [110, 232, 255], glow: 1, light: 9, hardness: 0.70, minTier: 0, drop: 'led', tex: 'crystal', pack: 'pack_glass' },
    table:     { name: 'Bàn gỗ',      c: [152, 102, 62],  hardness: 0.85, minTier: 0, drop: 'table',         tex: 'plank', pack: 'pack_furniture' },
    chair:     { name: 'Ghế gỗ',      c: [170, 120, 80],  hardness: 0.75, minTier: 0, drop: 'chair',         tex: 'plank', pack: 'pack_furniture' },
    bed:       { name: 'Giường nghỉ', c: [216, 112, 140], hardness: 0.80, minTier: 0, drop: 'bed',           tex: 'cloth', pack: 'pack_furniture' },
    lamp:      { name: 'Đèn lồng ấm', c: [255, 218, 128], glow: 1, light: 11, hardness: 0.65, minTier: 0, drop: 'lamp', tex: 'lamp', pack: 'pack_furniture' }
  };

  var SPECIAL = {
    gate:         { name: 'Cổng Cổ Đại',      c: [88, 82, 124],   tex: 'ruin',    unbreakable: true },
    rune:         { name: 'Phiến Cổ Ngữ',     c: [132, 106, 214], glow: 1, light: 7, tex: 'rune', unbreakable: true },
    shard:        { name: 'Lõi Tinh Thể Vỡ',  c: [255, 216, 84],  glow: 1, light: 9, tex: 'crystal', unbreakable: true },
    altar:        { name: 'Bệ Tế Cõi Vỡ',     c: [164, 156, 148], tex: 'pillar',  unbreakable: true }
  };

  var SURVIVAL_BLOCKS = {
    coal_ore:      { name: 'Quặng Than',       c: [74, 78, 86],    hardness: 1.55, minTier: 1, drop: 'coal',          tex: 'coal_ore' },
    iron_ore:      { name: 'Quặng Sắt Cổ',     c: [156, 132, 116], hardness: 2.15, minTier: 2, drop: 'iron',          tex: 'iron_ore', metalness: 0.35 },
    crystal_ore:   { name: 'Quặng Pha Lê',     c: [68, 216, 206],  glow: 1, light: 8, hardness: 2.75, minTier: 2, drop: 'crystal', tex: 'crystal_ore', metalness: 0.25, roughness: 0.22 },
    workbench:     { name: 'Bàn Chế Tạo',      c: [164, 112, 62],  hardness: 0.95, minTier: 0, drop: 'workbench',     tex: 'workbench', interactive: 'workbench' },
    torch:         { name: 'Đuốc Thắp Sáng',   c: [255, 196, 84],  glow: 1, light: 12, hardness: 0.18, minTier: 0, drop: 'torch', tex: 'torch', shape: 'torch', solid: false },
    campfire:      { name: 'Lửa Trại Ấm',      c: [248, 142, 56],  glow: 1, light: 14, hardness: 0.70, minTier: 0, drop: 'campfire', tex: 'campfire', shape: 'campfire' },
    ancient_brick: { name: 'Đá Cổ Chạm Khắc',  c: [116, 122, 136], hardness: 1.85, minTier: 1, drop: 'ancient_brick', tex: 'ruin' },
    moss_ruin:     { name: 'Đá Phế Tích Rêu',  c: [86, 118, 92],   hardness: 1.65, minTier: 1, drop: 'moss_ruin',     tex: 'mossy' },
    obsidian:      { name: 'Hắc Diện Thạch',   c: [36, 32, 52],    hardness: 3.40, minTier: 3, drop: 'obsidian',      tex: 'obsidian', roughness: 0.18, metalness: 0.3 },
    berry_bush:    { name: 'Bụi Quả Mọng',     c: [72, 148, 66],   hardness: 0.22, minTier: 0, drop: 'berry', dropCount: 2, tex: 'berry_bush' },
    birch_log:     { name: 'Thân Bạch Dương',  c: [218, 214, 202], hardness: 0.80, minTier: 0, drop: 'log',           tex: 'birch' },
    birch_leaves:  { name: 'Lá Bạch Dương',    c: [118, 178, 76],  hardness: 0.24, minTier: 0, drop: 'berry', dropChance: 0.30, tex: 'leaves' },
    snow_stone:    { name: 'Đá Phủ Tuyết',     c: [188, 198, 212], hardness: 1.45, minTier: 1, drop: 'cobble',        tex: 'snow_stone' },
    lantern:       { name: 'Đèn Tinh Thạch',   c: [120, 236, 224], glow: 1, light: 13, hardness: 0.65, minTier: 0, drop: 'lantern', tex: 'lamp' }
  };

  var EXTRA_SPECIAL = {
    anchor_core:   { name: 'Mỏ Neo Thế Giới',  c: [64, 196, 255],  glow: 1, light: 14, tex: 'rune', unbreakable: true },
    lore_tablet:   { name: 'Phiến Cổ Thư',     c: [238, 192, 92],  glow: 1, light: 8,  tex: 'rune', unbreakable: true }
  };

  var BLOCKS = Object.assign({}, LEGACY_BLOCKS, SURVIVAL_BLOCKS);
  var ALL_SPECIAL = Object.assign({}, SPECIAL, EXTRA_SPECIAL);

  // Preserve exact indices 1..32 for legacy blocks + special, then append new survival & special blocks at 33+
  var ORDER = Object.keys(LEGACY_BLOCKS)
    .concat(Object.keys(SPECIAL))
    .concat(Object.keys(SURVIVAL_BLOCKS))
    .concat(Object.keys(EXTRA_SPECIAL));
  var IDX = {};
  ORDER.forEach(function (k, i) { IDX[k] = i + 1; });
  var BASE = Object.keys(BLOCKS).filter(function (k) { return !BLOCKS[k].pack; });

  function blockDef(name) {
    return BLOCKS[name] || ALL_SPECIAL[name] || null;
  }

  function unlockedBlocks(inventory) {
    inventory = inventory || {};
    return Object.keys(BLOCKS).filter(function (k) { return !BLOCKS[k].pack || inventory[BLOCKS[k].pack]; });
  }

  // ------------------------------------------------------------------ Tools, Items & Crafting Progression
  var TOOLS = {
    hand:            { id: 'hand',            name: 'Tay không',         tier: 0, speed: 1.0, damage: 8,  kind: 'hand',    color: '#e6c3a5', accent: '#94a3b8' },
    wood_pickaxe:    { id: 'wood_pickaxe',    name: 'Cuốc Gỗ',           tier: 1, speed: 1.9, damage: 12, kind: 'pickaxe', color: '#b78348', accent: '#7c5329' },
    wood_sword:      { id: 'wood_sword',      name: 'Kiếm Gỗ',           tier: 1, speed: 1.2, damage: 19, kind: 'sword',   color: '#c99355', accent: '#7c5329' },
    stone_pickaxe:   { id: 'stone_pickaxe',   name: 'Cuốc Đá',           tier: 2, speed: 2.9, damage: 16, kind: 'pickaxe', color: '#949ca8', accent: '#64748b' },
    stone_sword:     { id: 'stone_sword',     name: 'Đao Đá Cổ',         tier: 2, speed: 1.3, damage: 27, kind: 'sword',   color: '#a3abb8', accent: '#475569' },
    iron_pickaxe:    { id: 'iron_pickaxe',    name: 'Cuốc Sắt Rèn',      tier: 3, speed: 4.3, damage: 22, kind: 'pickaxe', color: '#dbe4ee', accent: '#3b82f6' },
    iron_sword:      { id: 'iron_sword',      name: 'Trọng Kiếm Sắt',    tier: 3, speed: 1.4, damage: 38, kind: 'sword',   color: '#e5edf7', accent: '#2563eb' },
    crystal_pickaxe: { id: 'crystal_pickaxe', name: 'Cuốc Tinh Thể',     tier: 4, speed: 6.8, damage: 30, kind: 'pickaxe', color: '#5eead4', accent: '#0d9488', glow: 1 },
    crystal_sword:   { id: 'crystal_sword',   name: 'Kiếm Tinh Vân',     tier: 4, speed: 1.6, damage: 56, kind: 'sword',   color: '#67e8f9', accent: '#0284c7', glow: 1 }
  };

  var ITEMS = {
    // Raw & refined resources / placeable blocks
    log:           { id: 'log',           name: 'Gỗ sồi',            kind: 'block', block: 'log',           c: [112, 78, 46],   desc: 'Gỗ tự nhiên chặt từ cây trong Rừng Ngọc.' },
    plank:         { id: 'plank',         name: 'Ván gỗ',            kind: 'block', block: 'plank',         c: [188, 146, 90],  desc: 'Vật liệu xây dựng và chế tạo cơ bản.' },
    stick:         { id: 'stick',         name: 'Cán gỗ',            kind: 'mat',                           c: [168, 126, 74],  desc: 'Dùng làm cán công cụ, vũ khí và đuốc.' },
    dirt:          { id: 'dirt',          name: 'Đất mùn',           kind: 'block', block: 'dirt',          c: [132, 94, 64],   desc: 'Khối đất cơ bản dễ đào đắp.' },
    sand:          { id: 'sand',          name: 'Cát vàng',          kind: 'block', block: 'sand',          c: [224, 204, 146], desc: 'Cát ven bờ đảo.' },
    snow:          { id: 'snow',          name: 'Tuyết đỉnh',        kind: 'block', block: 'snow',          c: [238, 246, 254], desc: 'Tuyết lạnh trên Đỉnh Đá Cao.' },
    cobble:        { id: 'cobble',        name: 'Đá cuội',           kind: 'block', block: 'cobble',        c: [112, 115, 122], desc: 'Đá khai thác bằng Cuốc Gỗ trở lên.' },
    coal:          { id: 'coal',          name: 'Than đá',           kind: 'mat',                           c: [48, 52, 60],    desc: 'Nhiên liệu làm đuốc, lửa trại và rèn sắt.' },
    iron:          { id: 'iron',          name: 'Phôi Sắt Cổ',       kind: 'mat',                           c: [208, 216, 228], desc: 'Kim loại bền khai thác ở Đỉnh Đá & Hang Ngầm.' },
    crystal:       { id: 'crystal',       name: 'Mảnh Pha Lê',       kind: 'mat',                           c: [72, 232, 218],  desc: 'Tinh thể cộng hưởng tìm thấy trong Hang Pha Lê & Cổ Thư.' },
    ancient_brick: { id: 'ancient_brick', name: 'Đá Cổ Chạm Khắc',   kind: 'block', block: 'ancient_brick', c: [116, 122, 136], desc: 'Gạch đá cổ kính từ khu Phế Tích.' },
    moss_ruin:     { id: 'moss_ruin',     name: 'Đá Phế Tích Rêu',   kind: 'block', block: 'moss_ruin',     c: [86, 118, 92],   desc: 'Khối đá phủ rêu phong cổ đại.' },
    obsidian:      { id: 'obsidian',      name: 'Hắc Diện Thạch',    kind: 'block', block: 'obsidian',      c: [36, 32, 52],    desc: 'Đá siêu cứng quanh Bệ Tế Cõi Vỡ.' },
    // Functional blocks
    workbench:     { id: 'workbench',     name: 'Bàn Chế Tạo',       kind: 'block', block: 'workbench',     c: [164, 112, 62],  desc: 'Đặt xuống đất (chuột phải) để mở công thức rèn nâng cao.' },
    torch:         { id: 'torch',         name: 'Đuốc Thắp Sáng',    kind: 'block', block: 'torch',         c: [255, 196, 84],  desc: 'Thắp sáng hang tối và ngăn quái vật xuất hiện trong bán kính 10m.' },
    campfire:      { id: 'campfire',      name: 'Lửa Trại Ấm',       kind: 'block', block: 'campfire',      c: [248, 142, 56],  desc: 'Tỏa sáng ấm và hồi máu nhanh khi đứng gần.' },
    lantern:       { id: 'lantern',       name: 'Đèn Tinh Thạch',    kind: 'block', block: 'lantern',       c: [120, 236, 224], desc: 'Đèn pha lê sáng rõ không sợ gió đêm.' },
    // Consumables & kits
    berry:         { id: 'berry',         name: 'Quả Mọng Rừng',     kind: 'food',  hunger: 18, heal: 6,    c: [228, 68, 96],   desc: 'Ăn ngay (chuột phải / phím F) hồi +18 Độ no, +6 Máu.' },
    ration:        { id: 'ration',        name: 'Khẩu Phần Đi Đường',kind: 'food',  hunger: 46, heal: 22,   c: [218, 152, 74],  desc: 'Bữa ăn giàu năng lượng: hồi +46 Độ no, +22 Máu.' },
    shelter_kit:   { id: 'shelter_kit',   name: 'Bộ Dựng Lều Trú Ẩn',kind: 'kit',   bp: 'shelter',          c: [176, 122, 76],  desc: 'Dựng nhanh một trạm trú ẩn gỗ có đuốc bảo vệ qua đêm.' },
    warden_shield: { id: 'warden_shield', name: 'Khiên Hộ Vệ',       kind: 'gear',  defense: 0.35,          c: [96, 145, 224],  desc: 'Giảm 35% sát thương nhận từ quái vật và Hộ Vệ Cổ Đại.' },
    // Story key items
    anchor_seal:   { id: 'anchor_seal',   name: 'Ấn Neo Thế Giới',   kind: 'key',                           c: [56, 198, 255],  desc: 'Vật phẩm cốt truyện: dùng để khôi phục các Mỏ Neo Thế Giới (E).' },
    guardian_sigil:{ id: 'guardian_sigil',name: 'Phù Hiệu Hộ Vệ',   kind: 'key',                           c: [250, 204, 68],  desc: 'Đánh thức Hộ Vệ Cõi Vỡ tại Bệ Tế và tăng +20% sát thương lên Trùm.' },
    realm_heart:   { id: 'realm_heart',   name: 'Trái Tim Cõi Vỡ',   kind: 'trophy',                        c: [124, 246, 212], desc: 'Chiến lợi phẩm huyền thoại sau khi thanh tẩy Hộ Vệ Cổ Đại.' }
  };
  Object.keys(TOOLS).forEach(function (k) {
    if (k === 'hand') return;
    var t = TOOLS[k];
    ITEMS[k] = { id: k, name: t.name, kind: 'tool', tool: k, c: hexToRgb(t.color), desc: (t.kind === 'pickaxe' ? 'Tốc độ đào ×' + t.speed + ' · Bậc ' + t.tier : 'Sát thương ' + t.damage + ' · Cận chiến') };
  });

  function hexToRgb(hex) {
    var m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '#94a3b8');
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [148, 163, 184];
  }

  var RECIPES = [
    // Hand crafting (available anywhere)
    { id: 'r_plank',       out: 'plank',          count: 4, bench: false, cost: { log: 1 },                         cat: 'Cơ bản',    desc: 'Xẻ 1 thân gỗ thành 4 ván gỗ.' },
    { id: 'r_stick',       out: 'stick',          count: 4, bench: false, cost: { plank: 2 },                       cat: 'Cơ bản',    desc: 'Chuốt 2 ván gỗ thành 4 cán công cụ.' },
    { id: 'r_workbench',   out: 'workbench',      count: 1, bench: false, cost: { plank: 4 },                       cat: 'Cơ bản',    desc: 'Đặt xuống đất để mở chế tạo công cụ đá, sắt, pha lê.' },
    { id: 'r_wood_pick',   out: 'wood_pickaxe',   count: 1, bench: false, cost: { plank: 3, stick: 2 },             cat: 'Công cụ',   desc: 'Khai thác được Đá nguyên và Quặng Than.' },
    { id: 'r_wood_sword',  out: 'wood_sword',     count: 1, bench: false, cost: { plank: 2, stick: 1 },             cat: 'Vũ khí',    desc: 'Vũ khí tự vệ đầu tiên trước sinh vật bóng đêm.' },
    { id: 'r_torch_coal',  out: 'torch',          count: 4, bench: false, cost: { stick: 1, coal: 1 },              cat: 'Sinh tồn',  desc: 'Thắp sáng hang tối & chặn quái xuất hiện.' },
    { id: 'r_torch_wood',  out: 'torch',          count: 2, bench: false, cost: { stick: 2, log: 1 },               cat: 'Sinh tồn',  desc: 'Đuốc nhựa cây khi chưa đào được than.' },
    { id: 'r_ration',      out: 'ration',         count: 2, bench: false, cost: { berry: 2, plank: 1 },             cat: 'Sinh tồn',  desc: 'Khẩu phần đi đường hồi mạnh Độ no & Máu.' },
    { id: 'r_shelter',     out: 'shelter_kit',    count: 1, bench: false, cost: { plank: 6, torch: 2 },             cat: 'Sinh tồn',  desc: 'Dựng trạm trú ẩn gỗ 5×4×3 ngay vị trí chỉ định.' },
    // Workbench crafting (requires standing near placed workbench)
    { id: 'r_stone_pick',  out: 'stone_pickaxe',  count: 1, bench: true,  cost: { cobble: 3, stick: 2 },            cat: 'Công cụ',   desc: 'Khai thác được Quặng Sắt và Quặng Pha Lê.' },
    { id: 'r_stone_sword', out: 'stone_sword',    count: 1, bench: true,  cost: { cobble: 2, stick: 1 },            cat: 'Vũ khí',    desc: 'Đao đá nặng với lực đẩy lùi tốt.' },
    { id: 'r_campfire',    out: 'campfire',       count: 1, bench: true,  cost: { log: 2, cobble: 3, coal: 1 },     cat: 'Sinh tồn',  desc: 'Lửa trại hồi máu & giữ ấm suốt đêm.' },
    { id: 'r_lantern',     out: 'lantern',        count: 2, bench: true,  cost: { iron: 1, crystal: 1 },            cat: 'Sinh tồn',  desc: 'Đèn tinh thạch chiếu sáng mạnh.' },
    { id: 'r_iron_pick',   out: 'iron_pickaxe',   count: 1, bench: true,  cost: { iron: 3, stick: 2, coal: 1 },     cat: 'Công cụ',   desc: 'Đào nhanh mọi loại đá cổ & Hắc Diện Thạch.' },
    { id: 'r_iron_sword',  out: 'iron_sword',     count: 1, bench: true,  cost: { iron: 2, stick: 1, coal: 1 },     cat: 'Vũ khí',    desc: 'Trọng kiếm sắt khắc chế Golem Phế Tích.' },
    { id: 'r_shield',      out: 'warden_shield',  count: 1, bench: true,  cost: { plank: 4, iron: 2 },              cat: 'Vũ khí',    desc: 'Tự động giảm 35% sát thương nhận vào.' },
    { id: 'r_anchor_seal', out: 'anchor_seal',    count: 1, bench: true,  cost: { iron: 1, crystal: 2, cobble: 2 }, cat: 'Cốt truyện',desc: 'Ấn cộng hưởng dùng để khôi phục 1 Mỏ Neo Thế Giới.' },
    { id: 'r_crys_pick',   out: 'crystal_pickaxe',count: 1, bench: true,  cost: { crystal: 3, iron: 1, stick: 2 },  cat: 'Công cụ',   desc: 'Cuốc bậc tối thượng, phá khối cực nhanh.' },
    { id: 'r_crys_sword',  out: 'crystal_sword',  count: 1, bench: true,  cost: { crystal: 3, iron: 1, stick: 1 },  cat: 'Vũ khí',    desc: 'Kiếm Tinh Vân phát sáng, sát thương cực đại.' },
    { id: 'r_sigil',       out: 'guardian_sigil', count: 1, bench: true,  cost: { crystal: 2, iron: 1, coal: 1 },   cat: 'Cốt truyện',desc: 'Triệu hồi Hộ Vệ Cõi Vỡ tại Bệ Tế & cộng +20% sát thương.' }
  ];

  function canCraft(recipe, bag, nearBench) {
    if (!recipe) return { ok: false, reason: 'Công thức không hợp lệ.' };
    if (recipe.bench && !nearBench) return { ok: false, reason: 'Cần đứng gần Bàn Chế Tạo.' };
    var keys = Object.keys(recipe.cost);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i], need = recipe.cost[k], have = (bag && bag[k]) || 0;
      if (have < need) return { ok: false, reason: 'Thiếu ' + ((ITEMS[k] && ITEMS[k].name) || k) + ' (' + have + '/' + need + ').' };
    }
    return { ok: true };
  }

  function miningDuration(blockName, toolId) {
    var b = blockDef(blockName);
    if (!b || b.unbreakable) return Infinity;
    var t = TOOLS[toolId] || TOOLS.hand;
    if ((b.minTier || 0) > t.tier) return -1; // tier too low
    var base = b.hardness || 0.7;
    var speed = t.kind === 'pickaxe' || (b.tex === 'log' || b.tex === 'plank' || b.tex === 'birch') ? t.speed : Math.max(1, t.speed * 0.55);
    return Math.max(0.12, base / speed);
  }

  // ------------------------------------------------------------------ Multi-Biome Seeded Terrain + Crystal Caverns + Landmarks
  // Radius expanded gracefully so Level 1 (r=22 -> 44x44), Level 2 (r=27 -> 54x54), Level 3 (r=31 -> 62x62) all hold 3 rich biomes
  var RADIUS = [0, 22, 27, 31];
  function islandRadius(level) {
    return RADIUS[Math.max(1, Math.min(3, level | 0))];
  }

  // World Landmarks (all within r <= 19 of CENTER=(32,32) so reachable even on Level 1 islands, with full grandeur on Level 3)
  var WORLD_ANCHORS = [
    { id: 'anchor_forest',    name: 'Mỏ Neo Rừng Ngọc',    biome: 'forest',    x: C - 11, z: C + 8,  color: [74, 222, 128] },
    { id: 'anchor_highlands', name: 'Mỏ Neo Đỉnh Đá',      biome: 'highlands', x: C - 10, z: C - 12, color: [96, 165, 250] },
    { id: 'anchor_ruins',     name: 'Mỏ Neo Phế Tích Cổ',  biome: 'ruins',     x: C + 12, z: C + 9,  color: [251, 191, 36] }
  ];

  var LORE_TABLETS = [
    { id: 'lore_1', title: 'Phiến I · Bản Giao Hưởng Cõi Xưa',     biome: 'forest',    x: C - 3,  z: C + 4,  reward: { crystal: 1 },
      text: 'Trước khi Cõi Vỡ phân tán thành quần đảo lơ lửng, Ba Mỏ Neo từng dệt ánh sáng giữ yên mặt đất và bầu trời. Khi Phương Trình Gốc rạn nứt, bóng tối bắt đầu trỗi dậy mỗi độ hoàng hôn.' },
    { id: 'lore_2', title: 'Phiến II · Ngọn Lửa Giữ Đêm',          biome: 'forest',    x: C - 13, z: C + 2,  reward: { coal: 2 },
      text: 'Sinh vật Hắc Ám sợ ánh lửa. Một ngọn Đuốc hay Lửa Trại không chỉ soi đường trong sương tối mà còn tạo vùng tịnh hóa rộng 10 bước chân, ngăn chúng trồi lên từ lòng đất.' },
    { id: 'lore_3', title: 'Phiến III · Bậc Thợ Rèn Đỉnh Đá',      biome: 'highlands', x: C - 4,  z: C - 13, reward: { iron: 1 },
      text: 'Tay trần chỉ bẻ được cành khô. Muốn tách Đá Nguyên phải có Cuốc Gỗ; muốn chạm tới Quặng Sắt và Pha Lê lấp lánh dưới lòng núi, người lữ hành buộc phải rèn Cuốc Đá trên Bàn Chế Tạo.' },
    { id: 'lore_4', title: 'Phiến IV · Tiếng Hát Hang Pha Lê',     biome: 'highlands', x: C + 5,  z: C - 13, reward: { crystal: 2 },
      text: 'Dưới chân Đỉnh Đá Cao là mạng lưới Hang Pha Lê rỗng. Tinh thể nơi đây tích tụ năng lượng sao rơi — nguyên liệu duy nhất kết tinh thành Ấn Neo Thế Giới.' },
    { id: 'lore_5', title: 'Phiến V · Giao Ước Ba Mỏ Neo',         biome: 'ruins',     x: C + 13, z: C + 2,  reward: { crystal: 2 },
      text: 'Hãy rèn đủ ba Ấn Neo Thế Giới từ Sắt Cổ, Đá Cuội và Pha Lê. Khi cả ba cột sáng Rừng Ngọc, Đỉnh Đá và Phế Tích cùng thức tỉnh, phong ấn tại Bệ Tế Cõi Vỡ sẽ mở ra.' },
    { id: 'lore_6', title: 'Phiến VI · Bí Mật Hộ Vệ Cổ Đại',      biome: 'ruins',     x: C + 11, z: C - 8,  reward: { ration: 2 },
      text: 'Hộ Vệ Cõi Vỡ không phải kẻ thù tà ác — nó là cỗ máy canh giữ bị nhiễm nhiễu loạn. Khi lõi vàng của nó tích tụ quầng sáng đỏ trên mặt đất, hãy lùi khỏi vòng chấn động rồi phản kích!' }
  ];

  var BOSS_ALTAR = { x: C + 11, z: C - 11, r: 4, name: 'Bệ Tế Cõi Vỡ' };
  var CAVE_ENTRANCE = { x: C - 6, z: C - 9, name: 'Cửa Hang Pha Lê' };
  var DAWN_SHRINE = { x: C, z: C + 1, name: 'Đài Bình Minh' };

  /** Returns 'forest' | 'highlands' | 'ruins' deterministically for (x,z,seed). */
  function biomeAt(x, z, seed) {
    var s = (seed | 0) || 0;
    var dx = x + 0.5 - C, dz = z + 0.5 - C;
    var d = Math.hypot(dx, dz);
    if (d < 6.2) return 'forest'; // central Dawn Sanctuary glade
    var warpX = dx + (vnoise(x / 8, z / 8, 31 + s) - 0.5) * 6.0;
    var warpZ = dz + (vnoise(x / 8, z / 8, 57 + s) - 0.5) * 6.0;
    var ang = Math.atan2(warpZ, warpX); // -PI..PI: -Y (north) is -PI/2, +X (east) is 0, +Z (south) is +PI/2
    if (ang < -0.35 && ang > -2.75) return 'highlands'; // North / NW / NE crags
    if (warpX > 2.5) return 'ruins';                     // East / SE ancient ruins
    return 'forest';                                     // West / SW / South emerald woods
  }

  function isFlatLandmark(x, z) {
    if (Math.hypot(x - C, z - C) < 5.5) return 6;
    if (Math.hypot(x - BOSS_ALTAR.x, z - BOSS_ALTAR.z) <= 4.6) return 8;
    for (var i = 0; i < WORLD_ANCHORS.length; i++) {
      var a = WORLD_ANCHORS[i];
      if (Math.hypot(x - a.x, z - a.z) <= 2.6) return a.biome === 'highlands' ? 10 : 7;
    }
    return 0;
  }

  function groundHeight(x, z, level, seed) {
    var s = (seed | 0) || 0;
    var R = islandRadius(level);
    var dx = x + 0.5 - C, dz = z + 0.5 - C, d = Math.sqrt(dx * dx + dz * dz);
    var wob = (vnoise(x / 5.5, z / 5.5, 11 + s) - 0.5) * 3.4;
    if (d > R - 0.8 + wob) return 0;

    var flat = isFlatLandmark(x, z);
    var biome = biomeAt(x, z, s);
    var n = fbm2(x / 10, z / 10, 5 + s);
    var h;
    if (biome === 'highlands') {
      var ridge = Math.pow(Math.max(0, vnoise(x / 6.5, z / 6.5, 91 + s)), 1.25);
      h = 7 + Math.floor(n * 5.5 + ridge * 6.2);
    } else if (biome === 'ruins') {
      h = 5 + Math.floor(n * 3.8);
    } else {
      h = 5 + Math.floor(n * 3.2);
    }
    if (flat) {
      h = Math.round(h * 0.25 + flat * 0.75);
    }
    if (d > R - 2.6 + wob) h = Math.min(h, 4); // gentle sandy shoreline
    return Math.max(3, Math.min(H - 6, h));
  }

  function isCaveCarved(x, y, z, h, seed) {
    if (y <= 1 || y >= h - 1) return false;
    var s = (seed | 0) || 0;
    // Entrance tunnel sloping down from CAVE_ENTRANCE into underground cavern
    var edx = x - CAVE_ENTRANCE.x, edz = z - CAVE_ENTRANCE.z;
    if (Math.abs(edx) <= 1.6 && edz >= -4 && edz <= 3) {
      var tunnelFloor = Math.max(2, Math.round(5 - (edz + 4) * 0.45));
      if (y >= tunnelFloor && y <= tunnelFloor + 3) return true;
    }
    if (y > h - 3) return false;
    // Connected Crystal Cavern chambers under Highlands & center-north
    var chamber = vnoise(x / 4.8, z / 4.8, 211 + s) + (y === 3 || y === 4 ? 0.18 : 0);
    return chamber > 0.66 && y >= 2 && y <= 6;
  }

  function terrainBlock(x, y, z, level, theme, seed) {
    var s = (seed | 0) || 0;
    var h = groundHeight(x, z, level, s);
    if (y >= h || h === 0) return null;
    if (y === 0) return 'obsidian';
    if (isCaveCarved(x, y, z, h, s)) return null;

    var biome = biomeAt(x, z, s);
    var R = islandRadius(level), dx = x + 0.5 - C, dz = z + 0.5 - C, d = Math.sqrt(dx * dx + dz * dz);

    // Boss Altar obsidian-trimmed platform
    var bDist = Math.hypot(x - BOSS_ALTAR.x, z - BOSS_ALTAR.z);
    if (bDist <= 4.3 && y === h - 1) {
      return bDist > 3.3 ? 'obsidian' : 'ancient_brick';
    }

    if (y === h - 1) {
      if (theme === 'snow') return 'snow';
      if (theme === 'desert') return 'sand';
      if (d > R - 2.8) return 'sand';
      if (biome === 'highlands') {
        if (h >= 14) return 'snow';
        if (h >= 11) return hash2(x, z, 71 + s) > 0.45 ? 'snow_stone' : 'stone';
        return hash2(x, z, 72 + s) > 0.35 ? 'stone' : 'grass';
      }
      if (biome === 'ruins') {
        var rn = hash2(x, z, 83 + s);
        return rn < 0.36 ? 'ancient_brick' : rn < 0.62 ? 'moss_ruin' : 'grass';
      }
      return 'grass';
    }

    if (y >= h - 2) {
      if (theme === 'desert') return 'sand';
      if (biome === 'highlands') return 'stone';
      if (biome === 'ruins' && hash2(x, z, 89 + s) < 0.4) return 'ancient_brick';
      return 'dirt';
    }

    // Underground ore veins (deterministic!)
    var oreRoll = hash3(x, y, z, 307 + s);
    if (y <= 5 && oreRoll > 0.945) return 'crystal_ore';
    if (y <= 9 && oreRoll > 0.91 && oreRoll <= 0.945) return 'iron_ore';
    if (biome === 'highlands' && y >= 7 && oreRoll > 0.925) return y >= 11 ? 'iron_ore' : 'coal_ore';
    if (oreRoll > 0.87 && oreRoll <= 0.91) return 'coal_ore';

    return 'stone';
  }

  function structureBlock(x, y, z, level, theme, seed) {
    var s = (seed | 0) || 0;
    var h = groundHeight(x, z, level, s);
    if (h === 0 || y < h) return null;
    var dy = y - h;

    // 1. Dawn Shrine centerpiece (small sacred arch + warm lamp)
    if (x === DAWN_SHRINE.x - 2 && z === DAWN_SHRINE.z && dy < 3) return 'pillar';
    if (x === DAWN_SHRINE.x + 2 && z === DAWN_SHRINE.z && dy < 3) return 'pillar';
    if (z === DAWN_SHRINE.z && Math.abs(x - DAWN_SHRINE.x) <= 2 && dy === 3) return 'ancient_brick';
    if (x === DAWN_SHRINE.x && z === DAWN_SHRINE.z && dy === 0) return 'altar';

    // 2. Three World Anchors (pedestal + glowing anchor_core)
    for (var i = 0; i < WORLD_ANCHORS.length; i++) {
      var a = WORLD_ANCHORS[i];
      if (a.x < 2 || a.z < 2 || a.x >= W - 2 || a.z >= W - 2) continue;
      var ah = groundHeight(a.x, a.z, level, s);
      if (!ah) continue;
      if (Math.abs(x - a.x) <= 1 && Math.abs(z - a.z) <= 1 && y === ah) {
        if (x === a.x && z === a.z) return 'anchor_core';
        if (Math.abs(x - a.x) === 1 && Math.abs(z - a.z) === 1) return 'pillar';
      }
    }

    // 3. Six Discoverable Lore Tablets
    for (var j = 0; j < LORE_TABLETS.length; j++) {
      var lt = LORE_TABLETS[j];
      var lh = groundHeight(lt.x, lt.z, level, s);
      if (lh && x === lt.x && z === lt.z) {
        if (y === lh) return 'lore_tablet';
      }
    }

    // 4. Boss Shattered Altar Arena pillars & center altar
    var bh = groundHeight(BOSS_ALTAR.x, BOSS_ALTAR.z, level, s);
    if (bh) {
      if (x === BOSS_ALTAR.x && z === BOSS_ALTAR.z && y === bh) return 'altar';
      if (Math.abs(x - BOSS_ALTAR.x) === 3 && Math.abs(z - BOSS_ALTAR.z) === 3) {
        if (y >= bh && y < bh + 3) return 'obsidian';
        if (y === bh + 3) return 'lantern';
      }
    }

    // 5. Ancient Ruins broken columns
    var biome = biomeAt(x, z, s);
    if (biome === 'ruins' && dy < 4 && (x % 6 === 0) && (z % 6 === 0)) {
      if (Math.hypot(x - BOSS_ALTAR.x, z - BOSS_ALTAR.z) > 5 && hash2(x, z, 401 + s) > 0.45) {
        var colH = 2 + Math.floor(hash2(x, z, 409 + s) * 3);
        if (dy < colH) return dy === colH - 1 ? 'moss_ruin' : 'pillar';
      }
    }
    return null;
  }

  function decoBlock(x, y, z, level, theme, seed) {
    var s = (seed | 0) || 0;
    var h = groundHeight(x, z, level, s);
    if (h === 0 || y < h || theme === 'desert') return null;
    var R = islandRadius(level), dx = x + 0.5 - C, dz = z + 0.5 - C, d = Math.sqrt(dx * dx + dz * dz);
    if (d < 6.8 || d > R - 3.2) return null;
    if (isFlatLandmark(x, z)) return null;

    var biome = biomeAt(x, z, s);
    var dy = y - h;

    // Berry bushes in forest & ruins edges
    if (dy === 0 && biome === 'forest' && hash2(x, z, 512 + s) > 0.955) {
      return 'berry_bush';
    }

    // Exposed coal/iron boulders on highlands
    if (dy === 0 && biome === 'highlands' && hash2(x, z, 523 + s) > 0.962) {
      return h >= 11 ? 'iron_ore' : 'coal_ore';
    }

    // Trees on 6x6 jittered grid (dense in forest, sparse in highlands/ruins)
    var cell = biome === 'forest' ? 6 : 8;
    var gx = Math.floor(x / cell), gz = Math.floor(z / cell);
    var tx = gx * cell + 1 + Math.floor(hash2(gx, gz, 21 + s) * (cell - 2));
    var tz = gz * cell + 1 + Math.floor(hash2(gx, gz, 22 + s) * (cell - 2));
    var density = biome === 'forest' ? 0.30 : biome === 'highlands' ? 0.68 : 0.78;
    if (hash2(gx, gz, 23 + s) < density) return null;
    if (isFlatLandmark(tx, tz)) return null;
    var th = groundHeight(tx, tz, level, s);
    if (th < 4 || th >= 14) return null;

    var isBirch = biome === 'forest' && hash2(gx, gz, 29 + s) > 0.66;
    var logName = isBirch ? 'birch_log' : 'log';
    var leafName = isBirch ? 'birch_leaves' : 'leaves';
    var trunkH = isBirch ? 5 : 4;
    var ddx = x - tx, ddz = z - tz, yy = y - th;
    if (ddx === 0 && ddz === 0 && yy >= 0 && yy < trunkH) return logName;
    if (yy >= trunkH - 2 && yy <= trunkH && Math.abs(ddx) + Math.abs(ddz) <= (yy === trunkH ? 1 : 2) && !(ddx === 0 && ddz === 0 && yy < trunkH)) {
      return leafName;
    }
    return null;
  }

  function baseBlock(x, y, z, level, theme, seed) {
    if (y < 0 || y >= H || x < 0 || z < 0 || x >= W || z >= W) return null;
    return terrainBlock(x, y, z, level, theme, seed) || structureBlock(x, y, z, level, theme, seed) || decoBlock(x, y, z, level, theme, seed);
  }

  // ------------------------------------------------------------------ Chunk Delta Encoding
  function chunkId(cx, cz) { return cx + '_' + cz; }
  function chunkOf(x, z) { return [Math.floor(x / CH), Math.floor(z / CH)]; }

  function encodeChunk(entries) {
    var out = [], n = 0;
    entries.forEach(function (e) {
      out.push(e[0].toString(36) + '.' + e[1].toString(36) + '.' + e[2].toString(36) + '.' + (e[3] ? (IDX[e[3]] || 0) : 0).toString(36));
      n++;
    });
    return { d: out.join(';'), n: n };
  }

  function decodeChunk(d) {
    var res = [];
    if (!d) return res;
    d.split(';').forEach(function (s) {
      var p = s.split('.');
      if (p.length !== 4) return;
      var x = parseInt(p[0], 36), y = parseInt(p[1], 36), z = parseInt(p[2], 36), i = parseInt(p[3], 36);
      if (!(x >= 0 && x < W && y >= 0 && y < H && z >= 0 && z < W) || !(i >= 0 && i <= ORDER.length)) return;
      res.push([x, y, z, i ? ORDER[i - 1] : 0]);
    });
    return res;
  }

  // ------------------------------------------------------------------ Blueprints (Legacy + Survival Shelter)
  function bpHouse() {
    var o = [], x, y, z;
    for (x = 0; x < 7; x++) for (z = 0; z < 5; z++) o.push([x, 0, z, 'plank']);
    for (y = 1; y <= 3; y++) for (x = 0; x < 7; x++) for (z = 0; z < 5; z++) {
      var edge = x === 0 || x === 6 || z === 0 || z === 4;
      if (!edge) continue;
      if (z === 0 && x === 3 && y <= 2) continue;
      if (y === 2 && ((z === 0 && (x === 1 || x === 5)) || (x === 0 && z === 2) || (x === 6 && z === 2))) { o.push([x, y, z, 'window']); continue; }
      o.push([x, y, z, 'plank']);
    }
    for (x = -1; x <= 7; x++) for (z = -1; z <= 5; z++) o.push([x, 4, z, 'roof']);
    return o;
  }
  function bpTower() {
    var o = [], y, a, b;
    for (y = 0; y < 12; y++) for (a = 0; a < 5; a++) for (b = 0; b < 5; b++) {
      var edge = a === 0 || a === 4 || b === 0 || b === 4;
      if (!edge) continue;
      if (y % 4 === 2 && a === 2 && (b === 0 || b === 4)) continue;
      o.push([a, y, b, y < 11 ? 'brick' : 'rampart']);
    }
    for (a = 0; a < 5; a++) for (b = 0; b < 5; b++) if ((a + b) % 2 === 0) o.push([a, 12, b, 'rampart']);
    return o;
  }
  function bpBridge() {
    var o = [], i, w;
    for (i = 0; i < 9; i++) {
      for (w = 0; w < 3; w++) o.push([i, 1 + (i > 0 && i < 8 ? 1 : 0), w, 'plank']);
      if (i === 0 || i === 8) for (w = 0; w < 3; w += 2) o.push([i, 0, w, 'log']);
    }
    for (i = 1; i < 8; i++) { o.push([i, 3, 0, 'fence']); o.push([i, 3, 2, 'fence']); }
    return o;
  }
  function bpShelter() {
    var o = [], x, y, z;
    for (x = -2; x <= 2; x++) for (z = -2; z <= 2; z++) {
      for (y = 0; y <= 2; y++) {
        var edge = Math.abs(x) === 2 || Math.abs(z) === 2;
        if (!edge) continue;
        if (z === 2 && x === 0 && y <= 1) continue; // doorway
        o.push([x, y, z, y === 0 ? 'cobble' : 'plank']);
      }
      o.push([x, 3, z, 'plank']);
    }
    o.push([-1, 1, 1, 'torch']);
    o.push([1, 0, -1, 'workbench']);
    return o;
  }

  var BLUEPRINTS = {
    house:   { name: 'Nhà nhỏ',       item: 'bp_house',  build: bpHouse },
    tower:   { name: 'Tháp canh',     item: 'bp_tower',  build: bpTower },
    bridge:  { name: 'Cầu vòm',       item: 'bp_bridge', build: bpBridge },
    shelter: { name: 'Lều trú ẩn',    item: null,        build: bpShelter }
  };

  // ------------------------------------------------------------------ Creatures & Boss Definitions
  var CREATURES = {
    crawler: {
      id: 'crawler',
      name: 'Nhện Hắc Ám',
      hp: 36,
      speed: 3.4,
      damage: 11,
      range: 1.65,
      windup: 0.42,
      cooldown: 1.25,
      xp: 15,
      drops: [{ item: 'coal', chance: 0.75, count: 1 }, { item: 'berry', chance: 0.45, count: 1 }],
      color: [38, 34, 52],
      eyeColor: [255, 62, 88]
    },
    golem: {
      id: 'golem',
      name: 'Golem Phế Tích',
      hp: 84,
      speed: 2.05,
      damage: 20,
      range: 2.25,
      windup: 0.68,
      cooldown: 1.85,
      xp: 35,
      drops: [{ item: 'iron', chance: 0.85, count: 1 }, { item: 'cobble', chance: 1.0, count: 2 }],
      color: [104, 112, 122],
      eyeColor: [251, 191, 36]
    },
    wisp: {
      id: 'wisp',
      name: 'Tinh Linh Hư Không',
      hp: 48,
      speed: 2.85,
      damage: 14,
      range: 2.1,
      windup: 0.50,
      cooldown: 1.45,
      xp: 25,
      drops: [{ item: 'crystal', chance: 0.80, count: 1 }, { item: 'coal', chance: 0.5, count: 1 }],
      color: [56, 189, 248],
      eyeColor: [192, 132, 252]
    },
    boss_guardian: {
      id: 'boss_guardian',
      name: 'Hộ Vệ Cõi Vỡ',
      hp: 260,
      speed: 2.35,
      damage: 26,
      range: 3.1,
      windup: 0.82,
      cooldown: 2.0,
      xp: 200,
      boss: true,
      drops: [{ item: 'realm_heart', chance: 1.0, count: 1 }, { item: 'crystal', chance: 1.0, count: 5 }],
      color: [46, 52, 78],
      eyeColor: [56, 224, 212]
    }
  };

  // ------------------------------------------------------------------ Multi-Chapter Survival & Narrative Campaign
  var CAMPAIGN = {
    title: 'ECHOES OF THE SHATTERED REALM',
    subtitle: 'Tiếng Vọng Cõi Vỡ',
    chapters: [
      {
        n: 1,
        id: 'ch1',
        title: 'Chương I · Thức Tỉnh Nơi Rừng Ngọc',
        summary: 'Thu thập gỗ, dựng Bàn Chế Tạo, rèn Cuốc Gỗ và đọc Phiến Cổ Thư đầu tiên gần Đài Bình Minh.',
        target: { x: DAWN_SHRINE.x - 3, z: DAWN_SHRINE.z + 3, label: 'Phiến Cổ Thư I' },
        goals: [
          { id: 'gather_wood', label: 'Đốn 2 khúc Gỗ sồi / Bạch dương', metric: 'gathered_log', need: 2 },
          { id: 'craft_bench', label: 'Chế tạo Bàn Chế Tạo (C)',         metric: 'crafted_workbench', need: 1 },
          { id: 'craft_wpick', label: 'Chế tạo Cuốc Gỗ (C)',             metric: 'crafted_wood_pickaxe', need: 1 },
          { id: 'read_lore1',  label: 'Đọc 1 Phiến Cổ Thư (E)',          metric: 'lore_read', need: 1 }
        ],
        reward: { torch: 4, ration: 2 },
        unlockNote: 'Mở khóa: Đuốc thắp sáng & khẩu phần vượt đêm đầu tiên!'
      },
      {
        n: 2,
        id: 'ch2',
        title: 'Chương II · Ngọn Lửa Giữ Đêm',
        summary: 'Đào Đá cuội, rèn Cuốc Đá trên Bàn Chế Tạo, cắm Đuốc bảo vệ và đẩy lùi sinh vật bóng đêm.',
        target: { x: C - 8, z: C - 6, label: 'Sườn Đỉnh Đá' },
        goals: [
          { id: 'mine_cobble',  label: 'Khai thác 4 Đá cuội bằng Cuốc Gỗ', metric: 'gathered_cobble', need: 4 },
          { id: 'place_torch',  label: 'Đặt 2 ngọn Đuốc hoặc Lửa Trại',    metric: 'torches_placed', need: 2 },
          { id: 'craft_spick',  label: 'Rèn Cuốc Đá tại Bàn Chế Tạo',      metric: 'crafted_stone_pickaxe', need: 1 },
          { id: 'slay_night',   label: 'Hạ gục 1 quái vật đêm / hang tối', metric: 'mobs_defeated', need: 1 }
        ],
        reward: { iron: 2, coal: 3 },
        unlockNote: 'Mở khóa: Phôi Sắt khởi đầu để tiến sâu vào Hang Pha Lê!'
      },
      {
        n: 3,
        id: 'ch3',
        title: 'Chương III · Bí Ẩn Hang Pha Lê',
        summary: 'Khám phá Đỉnh Đá & Hang Pha Lê, giải mã 3 Phiến Cổ Thư và thu thập Sắt cùng Pha Lê.',
        target: { x: CAVE_ENTRANCE.x, z: CAVE_ENTRANCE.z, label: 'Cửa Hang Pha Lê' },
        goals: [
          { id: 'mine_iron',    label: 'Thu thập 3 Phôi Sắt Cổ',           metric: 'total_iron', need: 3 },
          { id: 'mine_crystal', label: 'Thu thập 3 Mảnh Pha Lê',           metric: 'total_crystal', need: 3 },
          { id: 'read_lore3',   label: 'Giải mã 3/6 Phiến Cổ Thư',         metric: 'lore_read', need: 3 }
        ],
        reward: { crystal: 3, ration: 2 },
        unlockNote: 'Mở khóa: Đủ tinh thể để rèn Ấn Neo Thế Giới!'
      },
      {
        n: 4,
        id: 'ch4',
        title: 'Chương IV · Khôi Phục Ba Mỏ Neo',
        summary: 'Rèn Ấn Neo Thế Giới tại Bàn Chế Tạo và thắp sáng cả 3 Mỏ Neo ở Rừng Ngọc, Đỉnh Đá và Phế Tích.',
        target: { x: WORLD_ANCHORS[0].x, z: WORLD_ANCHORS[0].z, label: 'Mỏ Neo Thế Giới' },
        goals: [
          { id: 'restore_anchors', label: 'Khôi phục 3/3 Mỏ Neo Thế Giới (E)', metric: 'anchors_restored', need: 3 }
        ],
        reward: { crystal_sword: 1, guardian_sigil: 1 },
        unlockNote: 'Nhận Kiếm Tinh Vân & Phù Hiệu Hộ Vệ — Bệ Tế Cõi Vỡ đã sẵn sàng!'
      },
      {
        n: 5,
        id: 'ch5',
        title: 'Chương V · Hộ Vệ Cõi Vỡ',
        summary: 'Tiến tới Bệ Tế Cõi Vỡ ở khu Phế Tích, triệu hồi và đánh bại Hộ Vệ Cổ Đại để cứu thế giới.',
        target: { x: BOSS_ALTAR.x, z: BOSS_ALTAR.z, label: 'Bệ Tế Cõi Vỡ' },
        goals: [
          { id: 'defeat_boss', label: 'Đánh bại Hộ Vệ Cõi Vỡ tại Bệ Tế', metric: 'boss_defeated', need: 1 }
        ],
        reward: { realm_heart: 1 },
        unlockNote: 'Cõi Vỡ đã hồi sinh rực rỡ!'
      }
    ]
  };

  // ------------------------------------------------------------------ Legacy MathTutor NPCs & THE LOST EQUATION (100% intact)
  var NPCS = {
    numeris: { name: 'Trưởng lão Numeris', pos: [C, C + 5],      color: [235, 235, 245], accent: [250, 210, 60],  role: 'Người giữ Phương trình cổ & Đài Bình Minh' },
    luna:    { name: 'Luna',               pos: [C - 9, C - 1],  color: [90, 180, 120],  accent: [250, 120, 160], role: 'Nhà thực vật học Rừng Ngọc' },
    bran:    { name: 'Bran',               pos: [C + 9, C - 3],  color: [180, 120, 70],  accent: [60, 90, 160],   role: 'Bậc thầy rèn đúc Đỉnh Đá' },
    axiom:   { name: 'Axiom',              pos: [C, C - 10],     color: [150, 165, 190], accent: [120, 230, 255], role: 'Quan sát viên Phế Tích Cổ' }
  };
  var FRAGS = [[C + 12, C + 9], [C - 13, C + 7], [C + 3, C + 14], [C - 4, C - 14], [C + 14, C - 9]];
  var STORY = {
    title: 'THE LOST EQUATION',
    intro: 'Hòn đảo của bạn từng giữ một Phương trình cổ biết cách giữ cân bằng cho cả thế giới. Nó vỡ thành 5 mảnh. Hãy giải các bài toán thật để đánh thức cổ vật và khôi phục nó.',
    chapters: [
      { n: 1, id: 'c1', npc: 'numeris', title: 'Chương 1 · Tiếng gọi của cổ vật', grade: 9, need: 3, kind: 'main', lines: ['Cháu đến rồi. Cánh cổng cổ chỉ mở với người biết cân bằng hai vế.', 'Hãy giải 3 bài để đánh thức nó.'], done: 'Cánh cổng rung lên và sáng. Mảnh vỡ đầu tiên đã thức tỉnh!' },
      { n: 2, id: 'c2', npc: 'luna', title: 'Chương 2 · Cây cầu vỡ', grade: 10, need: 3, kind: 'main', build: { restore: true, need: 12 }, lines: ['Cây cầu bên rìa đảo hỏng rồi. Hãy sửa nó: đặt ít nhất 12 khối vào khu vực đánh dấu (ô sáng).', 'Rồi giải 3 bài của chị để hoàn tất.'], done: 'Cầu liền lại — Luna mỉm cười!' },
      { n: 3, id: 'c3', npc: 'bran', title: 'Chương 3 · Ngôi nhà cân bằng', grade: 11, need: 3, kind: 'main', build: { zone: true, need: 30 }, lines: ['Nhà này cần đo đạc chuẩn xác. Xây ít nhất 30 khối trong khu vực đánh dấu.', 'Rồi giải 3 bài về tính toán.'], done: 'Bran gật đầu: "Công trình vững như chứng minh vậy."' },
      { n: 4, id: 'c4', npc: 'axiom', title: 'Chương 4 · Tiên đề của Axiom', grade: 12, need: 4, kind: 'main', lines: ['Axiom: Mọi mảnh vỡ đều có dấu vết. Hãy chứng minh năng lực qua 4 bài.', 'Cần nhặt đủ 5 mảnh phương trình trên đảo (chói sáng màu vàng).'], needFrags: 3, done: 'Axiom: Tiên đề được thỏa mãn.' },
      { n: 5, id: 'c5', npc: 'numeris', title: 'Chương 5 · Phương trình trở lại', grade: 0, need: 5, kind: 'main', needFrags: 5, lines: ['Cháu đã gom đủ 5 mảnh. Giải 5 bài cuối để ghép lại Phương trình cổ.'], done: 'Phương trình cổ đã được khôi phục. Hòn đảo ổn định trở lại!' }
    ],
    side: [
      { id: 's1', npc: 'luna', title: 'Đo vườn hoa', grade: 10, need: 2 },
      { id: 's2', npc: 'bran', title: 'Tính vật liệu', grade: 9, need: 2 },
      { id: 's3', npc: 'axiom', title: 'Câu đố chớp nhoáng', grade: 11, need: 2 }
    ],
    zone: { name: 'Khu xây dựng của Bran', x0: C + 4, z0: C + 8, w: 8, d: 8 },
    bridgeZone: { name: 'Cây cầu vỡ', x0: C - 16, z0: C - 4, w: 3, d: 10 }
  };

  function pickSkill(skills, grade, mastered, seed) {
    var pool = skills.filter(function (s) { return !grade || s.grade === grade; });
    if (!pool.length) pool = skills;
    var open = pool.filter(function (s) { return !(mastered && mastered[s.id]); });
    if (open.length) pool = open;
    return pool[Math.abs(seed | 0) % pool.length];
  }
  function nextChapter(progress) {
    var d = (progress && progress.done) || {};
    for (var i = 0; i < STORY.chapters.length; i++) if (!d[STORY.chapters[i].id]) return STORY.chapters[i];
    return null;
  }
  function fragCount(progress) { return Object.keys((progress && progress.frags) || {}).length; }
  function inZone(z, x, zz) { return x >= z.x0 && x < z.x0 + z.w && zz >= z.z0 && zz < z.z0 + z.d; }

  return {
    W: W, H: H, CH: CH, NCH: NCH, CENTER: C,
    BLOCKS: BLOCKS, SPECIAL: ALL_SPECIAL, ORDER: ORDER, IDX: IDX, BASE: BASE,
    blockDef: blockDef, unlockedBlocks: unlockedBlocks,
    TOOLS: TOOLS, ITEMS: ITEMS, RECIPES: RECIPES, canCraft: canCraft, miningDuration: miningDuration,
    WORLD_ANCHORS: WORLD_ANCHORS, LORE_TABLETS: LORE_TABLETS, BOSS_ALTAR: BOSS_ALTAR, CAVE_ENTRANCE: CAVE_ENTRANCE, DAWN_SHRINE: DAWN_SHRINE,
    CREATURES: CREATURES, CAMPAIGN: CAMPAIGN,
    createSeededRandom: createSeededRandom, hash2: hash2, hash3: hash3, vnoise: vnoise, biomeAt: biomeAt,
    islandRadius: islandRadius, groundHeight: groundHeight, terrainBlock: terrainBlock, baseBlock: baseBlock,
    chunkId: chunkId, chunkOf: chunkOf, encodeChunk: encodeChunk, decodeChunk: decodeChunk,
    BLUEPRINTS: BLUEPRINTS, NPCS: NPCS, FRAGS: FRAGS, STORY: STORY,
    pickSkill: pickSkill, nextChapter: nextChapter, fragCount: fragCount, inZone: inZone
  };
});
