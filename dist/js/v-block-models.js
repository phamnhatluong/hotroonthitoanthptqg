/*
 * v-block-models.js — Authentic Minecraft Block Model Registry, Biome Tinter,
 * Animated `.mcmeta` Strip Frame Slicer, Padded WebGL Texture Atlas Baker,
 * & Crisp Hotbar Icon Renderer powered by `./assets/resourcepack/assets/minecraft/textures/`.
 *
 * Dual UMD export (`window.MTBlockModels` in Browser, `module.exports` in Node for zero-404 tests).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MTBlockModels = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var BASE_BLOCK_TEX = './assets/resourcepack/assets/minecraft/textures/block/';
  var BASE_PANORAMA_TEX = './assets/resourcepack/assets/minecraft/textures/gui/title/background/';

  var PANORAMA_PATHS = [
    BASE_PANORAMA_TEX + 'panorama_1.png', // +X (right)
    BASE_PANORAMA_TEX + 'panorama_3.png', // -X (left)
    BASE_PANORAMA_TEX + 'panorama_4.png', // +Y (top)
    BASE_PANORAMA_TEX + 'panorama_5.png', // -Y (bottom)
    BASE_PANORAMA_TEX + 'panorama_0.png', // +Z (front)
    BASE_PANORAMA_TEX + 'panorama_2.png'  // -Z (back)
  ];

  // Grayscale vegetation textures that require lush green biome multiplication (#79C05A)
  var BIOME_GREEN_TINT_SET = new Set([
    'grass_block_top.png',
    'grass_block_side_overlay.png',
    'oak_leaves.png',
    'birch_leaves.png',
    'spruce_leaves.png',
    'dark_oak_leaves.png',
    'acacia_leaves.png',
    'jungle_leaves.png',
    'mangrove_leaves.png',
    'short_grass.png',
    'tall_grass_bottom.png',
    'tall_grass_top.png',
    'fern.png',
    'vine.png',
    'bush.png',
    'sugar_cane.png'
  ]);

  // Grayscale water strips tinted rich ocean blue (#3F76E4)
  var WATER_BLUE_TINT_SET = new Set([
    'water_still.png',
    'water_flow.png'
  ]);

  // Vertical `.mcmeta` animation strips sliced into 16x16 square frames
  var ANIMATED_STRIP_SET = new Set([
    'water_still.png',
    'water_flow.png',
    'fire_0.png',
    'fire_1.png',
    'seagrass.png',
    'blast_furnace_front_on.png'
  ]);

  function isBiomeTinted(file) {
    var clean = String(file || '').split('/').pop().replace(/^composite:/, '');
    return BIOME_GREEN_TINT_SET.has(clean);
  }

  function isWaterTinted(file) {
    var clean = String(file || '').split('/').pop();
    return WATER_BLUE_TINT_SET.has(clean);
  }

  function isAnimatedStrip(file) {
    var clean = String(file || '').split('/').pop();
    return ANIMATED_STRIP_SET.has(clean);
  }

  // Helper builders for block model definitions
  function cubeAll(id, nameVi, file, opts) {
    opts = opts || {};
    return Object.assign({
      id: id,
      name: nameVi,
      model: 'cube',
      faces: { top: file, bottom: file, north: file, south: file, east: file, west: file },
      tierGroup: opts.tierGroup || 'core',
      hardness: opts.hardness !== undefined ? opts.hardness : 1.2,
      solid: opts.solid !== undefined ? opts.solid : true,
      opaque: !opts.cutout && !opts.translucent,
      cutout: !!opts.cutout,
      translucent: !!opts.translucent,
      opacity: opts.opacity !== undefined ? opts.opacity : 1.0,
      light: opts.light || 0,
      lightColor: opts.lightColor || 0xffcc77,
      fallbackRgb: opts.fallbackRgb || [140, 140, 140]
    }, opts.extra || {});
  }

  function cubeColumn(id, nameVi, topFile, sideFile, opts) {
    opts = opts || {};
    var botFile = opts.bottomFile || topFile;
    return Object.assign({
      id: id,
      name: nameVi,
      model: 'cube',
      faces: { top: topFile, bottom: botFile, north: sideFile, south: sideFile, east: sideFile, west: sideFile },
      tierGroup: opts.tierGroup || 'core',
      hardness: opts.hardness !== undefined ? opts.hardness : 1.5,
      solid: true,
      opaque: true,
      cutout: false,
      translucent: false,
      opacity: 1.0,
      light: opts.light || 0,
      lightColor: opts.lightColor || 0xffcc77,
      fallbackRgb: opts.fallbackRgb || [130, 110, 85]
    }, opts.extra || {});
  }

  function cubeMulti(id, nameVi, faces, opts) {
    opts = opts || {};
    return Object.assign({
      id: id,
      name: nameVi,
      model: 'cube',
      faces: {
        top: faces.top,
        bottom: faces.bottom || faces.top,
        north: faces.front || faces.north || faces.side,
        south: faces.south || faces.side,
        east: faces.east || faces.side,
        west: faces.west || faces.side
      },
      tierGroup: opts.tierGroup || 'core',
      hardness: opts.hardness !== undefined ? opts.hardness : 1.5,
      solid: true,
      opaque: true,
      cutout: false,
      translucent: false,
      opacity: 1.0,
      light: opts.light || 0,
      lightColor: opts.lightColor || 0xffaa44,
      fallbackRgb: opts.fallbackRgb || [150, 120, 90]
    }, opts.extra || {});
  }

  function crossQuad(id, nameVi, file, opts) {
    opts = opts || {};
    return {
      id: id,
      name: nameVi,
      model: 'cross_quad',
      faces: { top: file, bottom: file, north: file, south: file, east: file, west: file },
      tierGroup: opts.tierGroup || 'core',
      hardness: opts.hardness !== undefined ? opts.hardness : 0.12,
      solid: false,
      opaque: false,
      cutout: true,
      translucent: false,
      opacity: 1.0,
      light: opts.light || 0,
      lightColor: opts.lightColor || 0xff8822,
      fallbackRgb: opts.fallbackRgb || [90, 170, 75]
    };
  }

  function customModel(id, nameVi, modelType, faces, opts) {
    opts = opts || {};
    return {
      id: id,
      name: nameVi,
      model: modelType,
      faces: faces,
      tierGroup: opts.tierGroup || 'variants',
      hardness: opts.hardness !== undefined ? opts.hardness : 0.8,
      solid: opts.solid !== undefined ? opts.solid : false,
      opaque: false,
      cutout: opts.cutout !== undefined ? opts.cutout : true,
      translucent: !!opts.translucent,
      opacity: opts.opacity !== undefined ? opts.opacity : 1.0,
      light: opts.light || 0,
      lightColor: opts.lightColor || 0xffbb55,
      fallbackRgb: opts.fallbackRgb || [180, 150, 100]
    };
  }

  // Note: `@grass_side_composite` is a special virtual tile compositing `grass_block_side.png`
  // + green-tinted `grass_block_side_overlay.png` on an offscreen canvas!
  var REGISTRY_LIST = [
    // --- Core Terrain & Multi-face Grass ---
    cubeMulti('grass_block', 'Khối Cỏ', {
      top: 'grass_block_top.png',
      bottom: 'dirt.png',
      side: '@grass_side_composite'
    }, { tierGroup: 'core', hardness: 0.7, fallbackRgb: [106, 176, 76] }),
    cubeAll('dirt', 'Đất', 'dirt.png', { tierGroup: 'core', hardness: 0.6, fallbackRgb: [134, 96, 67] }),
    cubeColumn('dirt_path', 'Đường Đất', 'dirt_path_top.png', 'dirt_path_side.png', { bottomFile: 'dirt.png', tierGroup: 'core', hardness: 0.65, fallbackRgb: [162, 132, 82] }),
    cubeAll('stone', 'Đá', 'stone.png', { tierGroup: 'core', hardness: 1.8, fallbackRgb: [125, 125, 125] }),
    cubeAll('cobblestone', 'Đá Cuội', 'cobblestone.png', { tierGroup: 'core', hardness: 2.0, fallbackRgb: [115, 115, 115] }),
    cubeAll('mossy_cobblestone', 'Đá Cuội Rêu', 'mossy_cobblestone.png', { tierGroup: 'variants', hardness: 2.0, fallbackRgb: [95, 125, 95] }),
    cubeAll('stone_bricks', 'Gạch Đá', 'stone_bricks.png', { tierGroup: 'variants', hardness: 2.0, fallbackRgb: [120, 120, 124] }),
    cubeAll('cracked_stone_bricks', 'Gạch Đá Nứt', 'cracked_stone_bricks.png', { tierGroup: 'variants', hardness: 1.9, fallbackRgb: [112, 112, 116] }),
    cubeAll('mossy_stone_bricks', 'Gạch Đá Rêu', 'mossy_stone_bricks.png', { tierGroup: 'variants', hardness: 2.0, fallbackRgb: [104, 128, 102] }),
    cubeAll('chiseled_stone_bricks', 'Gạch Đá Chạm Khắc', 'chiseled_stone_bricks.png', { tierGroup: 'variants', hardness: 2.0, fallbackRgb: [122, 122, 126] }),
    cubeColumn('deepslate', 'Đá Bảng Sâu', 'deepslate_top.png', 'deepslate.png', { tierGroup: 'rare_crystal', hardness: 2.8, fallbackRgb: [72, 72, 78] }),
    cubeAll('sand', 'Cát', 'sand.png', { tierGroup: 'core', hardness: 0.6, fallbackRgb: [219, 211, 160] }),
    cubeAll('red_sand', 'Cát Đỏ', 'red_sand.png', { tierGroup: 'variants', hardness: 0.6, fallbackRgb: [190, 102, 44] }),
    cubeAll('gravel', 'Sỏi', 'gravel.png', { tierGroup: 'core', hardness: 0.7, fallbackRgb: [130, 126, 124] }),

    // --- Planks ---
    cubeAll('oak_planks', 'Ván Gỗ Sồi', 'oak_planks.png', { tierGroup: 'core', hardness: 1.2, fallbackRgb: [162, 130, 78] }),
    cubeAll('birch_planks', 'Ván Gỗ Bạch Dương', 'birch_planks.png', { tierGroup: 'variants', hardness: 1.2, fallbackRgb: [196, 179, 123] }),
    cubeAll('spruce_planks', 'Ván Gỗ Vân Sam', 'spruce_planks.png', { tierGroup: 'variants', hardness: 1.2, fallbackRgb: [114, 84, 48] }),
    cubeAll('cherry_planks', 'Ván Gỗ Anh Đào', 'cherry_planks.png', { tierGroup: 'variants', hardness: 1.2, fallbackRgb: [226, 178, 172] }),
    cubeAll('crimson_planks', 'Ván Gỗ Đỏ Thẫm', 'crimson_planks.png', { tierGroup: 'emissive_arch', hardness: 1.4, fallbackRgb: [101, 48, 70] }),
    cubeAll('warped_planks', 'Ván Gỗ Kỳ Dị', 'warped_planks.png', { tierGroup: 'emissive_arch', hardness: 1.4, fallbackRgb: [43, 104, 99] }),

    // --- Logs & Leaves ---
    cubeColumn('oak_log', 'Thân Gỗ Sồi', 'oak_log_top.png', 'oak_log.png', { tierGroup: 'core', hardness: 1.5, fallbackRgb: [102, 81, 51] }),
    cubeColumn('birch_log', 'Thân Gỗ Bạch Dương', 'birch_log_top.png', 'birch_log.png', { tierGroup: 'variants', hardness: 1.5, fallbackRgb: [216, 214, 208] }),
    cubeColumn('spruce_log', 'Thân Gỗ Vân Sam', 'spruce_log_top.png', 'spruce_log.png', { tierGroup: 'variants', hardness: 1.5, fallbackRgb: [58, 37, 16] }),
    cubeColumn('dark_oak_log', 'Thân Gỗ Sồi Sẫm', 'dark_oak_log_top.png', 'dark_oak_log.png', { tierGroup: 'variants', hardness: 1.5, fallbackRgb: [60, 46, 26] }),
    cubeColumn('cherry_log', 'Thân Gỗ Anh Đào', 'cherry_log_top.png', 'cherry_log.png', { tierGroup: 'variants', hardness: 1.5, fallbackRgb: [54, 33, 44] }),
    cubeColumn('acacia_log', 'Thân Gỗ Keo', 'acacia_log_top.png', 'acacia_log.png', { tierGroup: 'variants', hardness: 1.5, fallbackRgb: [103, 96, 86] }),
    cubeColumn('jungle_log', 'Thân Gỗ Rừng', 'jungle_log_top.png', 'jungle_log.png', { tierGroup: 'variants', hardness: 1.5, fallbackRgb: [85, 68, 27] }),
    cubeColumn('mangrove_log', 'Thân Gỗ Đước', 'mangrove_log_top.png', 'mangrove_log.png', { tierGroup: 'variants', hardness: 1.5, fallbackRgb: [84, 66, 42] }),

    cubeAll('oak_leaves', 'Lá Sồi', 'oak_leaves.png', { tierGroup: 'core', hardness: 0.3, cutout: true, fallbackRgb: [72, 156, 52] }),
    cubeAll('birch_leaves', 'Lá Bạch Dương', 'birch_leaves.png', { tierGroup: 'variants', hardness: 0.3, cutout: true, fallbackRgb: [104, 168, 78] }),
    cubeAll('spruce_leaves', 'Lá Vân Sam', 'spruce_leaves.png', { tierGroup: 'variants', hardness: 0.3, cutout: true, fallbackRgb: [62, 118, 68] }),
    cubeAll('cherry_leaves', 'Lá Hoa Anh Đào', 'flowering_azalea_leaves.png', { tierGroup: 'variants', hardness: 0.3, cutout: true, fallbackRgb: [236, 164, 192] }),

    // --- Ores ---
    cubeAll('coal_ore', 'Quặng Than', 'coal_ore.png', { tierGroup: 'variants', hardness: 2.2, fallbackRgb: [96, 96, 96] }),
    cubeAll('iron_ore', 'Quặng Sắt', 'iron_ore.png', { tierGroup: 'variants', hardness: 2.5, fallbackRgb: [136, 120, 108] }),
    cubeAll('gold_ore', 'Quặng Vàng', 'gold_ore.png', { tierGroup: 'variants', hardness: 2.8, fallbackRgb: [164, 148, 84] }),
    cubeAll('diamond_ore', 'Quặng Kim Cương', 'diamond_ore.png', { tierGroup: 'rare_crystal', hardness: 3.2, fallbackRgb: [92, 188, 196] }),
    cubeAll('emerald_ore', 'Quặng Ngọc Lục Bảo', 'emerald_ore.png', { tierGroup: 'rare_crystal', hardness: 3.2, fallbackRgb: [72, 184, 104] }),
    cubeAll('lapis_ore', 'Quặng Lưu Ly', 'lapis_ore.png', { tierGroup: 'variants', hardness: 2.5, fallbackRgb: [64, 92, 164] }),
    cubeAll('redstone_ore', 'Quặng Đá Đỏ', 'redstone_ore.png', { tierGroup: 'variants', hardness: 2.6, light: 4, lightColor: 0xff3333, fallbackRgb: [154, 72, 72] }),
    cubeAll('nether_gold_ore', 'Quặng Vàng Nether', 'nether_gold_ore.png', { tierGroup: 'emissive_arch', hardness: 2.4, fallbackRgb: [148, 72, 56] }),

    // --- Nether, End & Precious Blocks ---
    cubeAll('obsidian', 'Hắc Diện Thạch', 'obsidian.png', { tierGroup: 'emissive_arch', hardness: 4.5, fallbackRgb: [24, 18, 36] }),
    cubeAll('crying_obsidian', 'Hắc Diện Thạch Khóc', 'crying_obsidian.png', { tierGroup: 'emissive_arch', hardness: 4.5, light: 10, lightColor: 0x9b4dff, fallbackRgb: [58, 24, 98] }),
    cubeAll('netherrack', 'Đá Địa Ngục (Netherrack)', 'netherrack.png', { tierGroup: 'emissive_arch', hardness: 0.8, fallbackRgb: [112, 44, 44] }),
    cubeAll('soul_sand', 'Cát Linh Hồn', 'soul_sand.png', { tierGroup: 'emissive_arch', hardness: 0.8, fallbackRgb: [84, 64, 52] }),
    cubeMulti('warped_nylium', 'Khuẩn Ty Kỳ Dị', {
      top: 'warped_planks.png',
      bottom: 'netherrack.png',
      side: 'warped_nylium_side.png'
    }, { tierGroup: 'emissive_arch', hardness: 1.0, fallbackRgb: [43, 118, 108] }),
    cubeColumn('ancient_debris', 'Mảnh Vỡ Cổ Đại', 'ancient_debris_top.png', 'ancient_debris_side.png', { tierGroup: 'rare_crystal', hardness: 4.8, fallbackRgb: [98, 74, 66] }),
    cubeAll('glowstone', 'Đá Phát Sáng (Glowstone)', 'glowstone.png', { tierGroup: 'emissive_arch', hardness: 0.8, light: 15, lightColor: 0xffdd77, fallbackRgb: [238, 198, 108] }),
    cubeAll('end_stone', 'Đá End', 'end_stone.png', { tierGroup: 'emissive_arch', hardness: 2.6, fallbackRgb: [222, 224, 170] }),
    cubeAll('end_stone_bricks', 'Gạch Đá End', 'end_stone_bricks.png', { tierGroup: 'emissive_arch', hardness: 2.8, fallbackRgb: [216, 220, 162] }),
    cubeAll('amethyst_block', 'Khối Thạch Anh Tím', 'amethyst_block.png', { tierGroup: 'emissive_arch', hardness: 1.8, light: 7, lightColor: 0xb377ff, fallbackRgb: [138, 96, 196] }),
    cubeAll('quartz_bricks', 'Gạch Thạch Anh', 'quartz_bricks.png', { tierGroup: 'emissive_arch', hardness: 1.8, fallbackRgb: [236, 232, 224] }),
    cubeColumn('quartz_pillar', 'Cột Thạch Anh', 'quartz_pillar_top.png', 'quartz_pillar.png', { tierGroup: 'emissive_arch', hardness: 1.8, fallbackRgb: [234, 230, 222] }),
    cubeAll('diamond_block', 'Khối Kim Cương', 'diamond_block.png', { tierGroup: 'rare_crystal', hardness: 3.5, light: 5, lightColor: 0x55f2ff, fallbackRgb: [98, 236, 228] }),
    cubeAll('emerald_block', 'Khối Ngọc Lục Bảo', 'emerald_block.png', { tierGroup: 'rare_crystal', hardness: 3.5, light: 5, lightColor: 0x33ee77, fallbackRgb: [42, 204, 92] }),
    cubeAll('gold_block', 'Khối Vàng', 'gold_block.png', { tierGroup: 'rare_crystal', hardness: 3.0, fallbackRgb: [246, 208, 62] }),
    cubeAll('iron_block', 'Khối Sắt', 'iron_block.png', { tierGroup: 'rare_crystal', hardness: 3.2, fallbackRgb: [220, 220, 220] }),
    cubeAll('netherite_block', 'Khối Netherite', 'netherite_block.png', { tierGroup: 'rare_crystal', hardness: 5.0, fallbackRgb: [66, 60, 64] }),

    // --- Functional & Decorative Multi-face Blocks ---
    cubeMulti('crafting_table', 'Bàn Chế Tạo', {
      top: 'crafting_table_top.png',
      bottom: 'oak_planks.png',
      front: 'crafting_table_front.png',
      south: 'crafting_table_side.png',
      east: 'crafting_table_side.png',
      west: 'crafting_table_front.png'
    }, { tierGroup: 'core', hardness: 1.4, fallbackRgb: [152, 108, 68] }),
    cubeMulti('furnace', 'Lò Nung', {
      top: 'furnace_top.png',
      bottom: 'furnace_top.png',
      front: 'furnace_front.png',
      side: 'furnace_side.png'
    }, { tierGroup: 'core', hardness: 2.2, fallbackRgb: [118, 118, 118] }),
    cubeMulti('blast_furnace', 'Lò Luyện Kim (Đang Đốt)', {
      top: 'blast_furnace_top.png',
      bottom: 'blast_furnace_top.png',
      front: 'blast_furnace_front_on.png',
      side: 'blast_furnace_side.png'
    }, { tierGroup: 'decorative', hardness: 2.4, light: 12, lightColor: 0xff9933, fallbackRgb: [108, 108, 114] }),
    cubeColumn('bookshelf', 'Kệ Sách Tri Thức', 'oak_planks.png', 'bookshelf.png', { tierGroup: 'decorative', hardness: 1.2, fallbackRgb: [142, 108, 68] }),
    cubeMulti('barrel', 'Thùng Gỗ', {
      top: 'barrel_top.png',
      bottom: 'barrel_bottom.png',
      side: 'barrel_side.png'
    }, { tierGroup: 'decorative', hardness: 1.4, fallbackRgb: [134, 100, 62] }),
    cubeMulti('tnt', 'Khối Thuốc Nổ TNT', {
      top: 'tnt_top.png',
      bottom: 'tnt_bottom.png',
      side: 'tnt_side.png'
    }, { tierGroup: 'decorative', hardness: 0.4, fallbackRgb: [208, 56, 44] }),
    cubeColumn('hay_block', 'Kiện Rơm', 'hay_block_top.png', 'hay_block_side.png', { tierGroup: 'decorative', hardness: 0.6, fallbackRgb: [204, 174, 52] }),
    cubeMulti('pumpkin', 'Bí Ngô Chạm Khắc', {
      top: 'pumpkin_top.png',
      bottom: 'pumpkin_top.png',
      front: 'carved_pumpkin.png',
      side: 'pumpkin_side.png'
    }, { tierGroup: 'decorative', hardness: 1.0, fallbackRgb: [212, 126, 32] }),
    cubeMulti('jack_o_lantern', 'Đèn Bí Ngô Phát Sáng', {
      top: 'pumpkin_top.png',
      bottom: 'pumpkin_top.png',
      front: 'jack_o_lantern.png',
      side: 'pumpkin_side.png'
    }, { tierGroup: 'decorative', hardness: 1.0, light: 14, lightColor: 0xffaa33, fallbackRgb: [232, 148, 38] }),
    cubeColumn('melon', 'Quả Dưa Hấu', 'melon_top.png', 'melon_side.png', { tierGroup: 'decorative', hardness: 0.9, fallbackRgb: [126, 168, 44] }),

    // --- Glass, Ice & Animated Water ---
    cubeAll('glass', 'Kính Trong Suốt', 'glass.png', { tierGroup: 'variants', hardness: 0.5, cutout: true, fallbackRgb: [210, 238, 248] }),
    cubeAll('ice', 'Băng Mờ', 'ice.png', { tierGroup: 'variants', hardness: 0.6, translucent: true, opacity: 0.78, fallbackRgb: [146, 192, 248] }),
    customModel('water', 'Nước Chảy', 'liquid', {
      top: 'water_still.png',
      bottom: 'water_still.png',
      north: 'water_flow.png',
      south: 'water_flow.png',
      east: 'water_flow.png',
      west: 'water_flow.png'
    }, { tierGroup: 'core', hardness: 99, solid: false, cutout: false, translucent: true, opacity: 0.74, fallbackRgb: [63, 118, 228] }),

    // --- Non-Cube Flora, Fire, Torch, Doors, Trapdoors, Ladder & Rails ---
    crossQuad('short_grass', 'Cỏ Ngắn', 'short_grass.png', { tierGroup: 'core' }),
    crossQuad('fern', 'Dương Xỉ', 'fern.png', { tierGroup: 'decorative' }),
    crossQuad('dandelion', 'Hoa Bồ Công Anh', 'dandelion.png', { tierGroup: 'core', fallbackRgb: [244, 220, 56] }),
    crossQuad('poppy', 'Hoa Anh Túc Đỏ', 'poppy.png', { tierGroup: 'core', fallbackRgb: [224, 48, 44] }),
    crossQuad('cornflower', 'Hoa Thanh Cúc', 'cornflower.png', { tierGroup: 'decorative', fallbackRgb: [68, 108, 226] }),
    crossQuad('oxeye_daisy', 'Hoa Cúc Trắng', 'oxeye_daisy.png', { tierGroup: 'decorative', fallbackRgb: [238, 238, 232] }),
    crossQuad('bush', 'Bụi Cây', 'bush.png', { tierGroup: 'decorative' }),
    crossQuad('sugar_cane', 'Cây Mía', 'sugar_cane.png', { tierGroup: 'decorative' }),
    crossQuad('cobweb', 'Mạng Nhện', 'cobweb.png', { tierGroup: 'decorative', fallbackRgb: [225, 225, 225] }),
    crossQuad('wildflowers', 'Hoa Dại', 'wildflowers.png', { tierGroup: 'decorative', fallbackRgb: [232, 188, 92] }),
    crossQuad('seagrass', 'Cỏ Biển', 'seagrass.png', { tierGroup: 'decorative' }),
    crossQuad('fire', 'Ngọn Lửa Bập Bùng', 'fire_0.png', { tierGroup: 'emissive_arch', light: 15, lightColor: 0xff6e22, fallbackRgb: [255, 126, 28] }),

    customModel('torch', 'Đuốc Thắp Sáng', 'torch', {
      top: 'torch.png', bottom: 'torch.png', north: 'torch.png', south: 'torch.png', east: 'torch.png', west: 'torch.png'
    }, { tierGroup: 'core', hardness: 0.1, solid: false, cutout: true, light: 14, lightColor: 0xffbb55, fallbackRgb: [255, 196, 84] }),

    customModel('oak_trapdoor', 'Cửa Sập Gỗ Sồi', 'trapdoor', {
      top: 'oak_trapdoor.png', bottom: 'oak_trapdoor.png', north: 'oak_trapdoor.png', south: 'oak_trapdoor.png', east: 'oak_trapdoor.png', west: 'oak_trapdoor.png'
    }, { tierGroup: 'variants', hardness: 1.0, solid: true, cutout: true }),
    customModel('iron_trapdoor', 'Cửa Sập Sắt', 'trapdoor', {
      top: 'iron_trapdoor.png', bottom: 'iron_trapdoor.png', north: 'iron_trapdoor.png', south: 'iron_trapdoor.png', east: 'iron_trapdoor.png', west: 'iron_trapdoor.png'
    }, { tierGroup: 'variants', hardness: 2.0, solid: true, cutout: true }),

    customModel('birch_door', 'Cửa Gỗ Bạch Dương', 'door', {
      top: 'birch_door_top.png', bottom: 'birch_door_bottom.png', north: 'birch_door_top.png', south: 'birch_door_bottom.png', east: 'birch_door_top.png', west: 'birch_door_bottom.png'
    }, { tierGroup: 'decorative', hardness: 1.2, solid: false, cutout: true }),
    customModel('cherry_door', 'Cửa Gỗ Anh Đào', 'door', {
      top: 'cherry_door_top.png', bottom: 'cherry_door_bottom.png', north: 'cherry_door_top.png', south: 'cherry_door_bottom.png', east: 'cherry_door_top.png', west: 'cherry_door_bottom.png'
    }, { tierGroup: 'decorative', hardness: 1.2, solid: false, cutout: true }),
    customModel('warped_door', 'Cửa Gỗ Kỳ Dị', 'door', {
      top: 'warped_door_top.png', bottom: 'warped_door_bottom.png', north: 'warped_door_top.png', south: 'warped_door_bottom.png', east: 'warped_door_top.png', west: 'warped_door_bottom.png'
    }, { tierGroup: 'emissive_arch', hardness: 1.4, solid: false, cutout: true }),

    customModel('ladder', 'Thang Leo', 'ladder', {
      top: 'ladder.png', bottom: 'ladder.png', north: 'ladder.png', south: 'ladder.png', east: 'ladder.png', west: 'ladder.png'
    }, { tierGroup: 'variants', hardness: 0.5, solid: false, cutout: true }),
    customModel('rail', 'Đường Ray Thẳng', 'rail', {
      top: 'rail.png', bottom: 'rail.png', north: 'rail.png', south: 'rail.png', east: 'rail.png', west: 'rail.png'
    }, { tierGroup: 'variants', hardness: 0.5, solid: false, cutout: true }),
    customModel('rail_corner', 'Đường Ray Cong', 'rail', {
      top: 'rail_corner.png', bottom: 'rail_corner.png', north: 'rail_corner.png', south: 'rail_corner.png', east: 'rail_corner.png', west: 'rail_corner.png'
    }, { tierGroup: 'variants', hardness: 0.5, solid: false, cutout: true }),

    // --- Endgame Collectible & Portal Signpost ---
    customModel('signpost', 'Biển Chỉ Dẫn Khắc Chữ', 'signpost', {
      top: 'oak_planks.png', bottom: 'oak_log.png', north: 'oak_planks.png', south: 'oak_planks.png', east: 'oak_planks.png', west: 'oak_planks.png'
    }, { tierGroup: 'rare_crystal', hardness: 1.0, solid: false, cutout: false, fallbackRgb: [162, 130, 78] }),
    customModel('dragon_egg', 'Trứng Rồng (Cổng Thực Tại)', 'dragon_egg', {
      top: 'crying_obsidian.png', bottom: 'obsidian.png', north: 'crying_obsidian.png', south: 'obsidian.png', east: 'crying_obsidian.png', west: 'obsidian.png'
    }, { tierGroup: 'legend', hardness: 3.0, solid: true, cutout: false, light: 14, lightColor: 0xc066ff, fallbackRgb: [88, 28, 135] })
  ];

  // Legacy block name aliases so old saved maps/blueprints (`grass`, `wood`, `log`, `leaves`, `brick`, `plank`, `lantern`, `crystal`) resolve seamlessly!
  var LEGACY_ALIASES = {
    grass: 'grass_block',
    wood: 'oak_planks',
    plank: 'oak_planks',
    log: 'oak_log',
    leaves: 'oak_leaves',
    brick: 'stone_bricks',
    mossy: 'mossy_cobblestone',
    pillar: 'quartz_pillar',
    rampart: 'chiseled_stone_bricks',
    roof: 'cherry_planks',
    window: 'glass',
    fence: 'oak_trapdoor',
    concrete: 'quartz_bricks',
    metal: 'iron_block',
    led: 'glowstone',
    lantern: 'jack_o_lantern',
    lamp: 'glowstone',
    crystal: 'amethyst_block',
    table: 'crafting_table',
    chair: 'oak_trapdoor',
    bed: 'hay_block'
  };

  var BLOCKS = {};
  var BLOCK_ORDER = ['air'];
  var IDX_BY_ID = { air: 0 };

  REGISTRY_LIST.forEach(function (b, i) {
    var numId = i + 1;
    b.numId = numId;
    BLOCKS[b.id] = b;
    BLOCK_ORDER.push(b.id);
    IDX_BY_ID[b.id] = numId;
  });

  function resolveBlockId(nameOrAlias) {
    if (!nameOrAlias || nameOrAlias === 'air') return null;
    var s = String(nameOrAlias);
    if (BLOCKS[s]) return s;
    if (LEGACY_ALIASES[s] && BLOCKS[LEGACY_ALIASES[s]]) return LEGACY_ALIASES[s];
    return BLOCKS.stone ? 'stone' : null;
  }

  function collectUniqueTileKeys() {
    var set = new Set();
    REGISTRY_LIST.forEach(function (b) {
      Object.keys(b.faces).forEach(function (fk) {
        set.add(b.faces[fk]);
      });
    });
    // Also ensure fire_1.png is preloaded for dual-layer fire
    set.add('fire_1.png');
    return Array.from(set);
  }

  function getAllTexturePaths() {
    var files = new Set();
    collectUniqueTileKeys().forEach(function (tileKey) {
      if (tileKey === '@grass_side_composite') {
        files.add(BASE_BLOCK_TEX + 'grass_block_side.png');
        files.add(BASE_BLOCK_TEX + 'grass_block_side_overlay.png');
      } else {
        files.add(BASE_BLOCK_TEX + tileKey);
      }
    });
    PANORAMA_PATHS.forEach(function (p) { files.add(p); });
    return Array.from(files);
  }

  // =========================================================================
  // Browser WebGL Padded Texture Atlas Baker + Animated Strip Updater + Icons
  // =========================================================================
  function loadImageElement(src) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.decoding = 'async';
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }

  function tintCanvas16(sourceImg, sy, rMul, gMul, bMul, srcSize) {
    var sDim = srcSize || Math.min(16, sourceImg.width || 16);
    var c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    var cx = c.getContext('2d', { willReadFrequently: true });
    cx.imageSmoothingEnabled = false;
    cx.drawImage(sourceImg, 0, sy || 0, sDim, sDim, 0, 0, 16, 16);
    var imgData = cx.getImageData(0, 0, 16, 16);
    var d = imgData.data;
    for (var i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      d[i] = Math.min(255, Math.round((d[i] * rMul) / 255));
      d[i + 1] = Math.min(255, Math.round((d[i + 1] * gMul) / 255));
      d[i + 2] = Math.min(255, Math.round((d[i + 2] * bMul) / 255));
    }
    cx.putImageData(imgData, 0, 0);
    return c;
  }

  function makeFallbackTile16(rgb, seedStr) {
    var c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    var cx = c.getContext('2d');
    var h = 2166136261;
    for (var i = 0; i < seedStr.length; i++) h = Math.imul(h ^ seedStr.charCodeAt(i), 16777619);
    for (var y = 0; y < 16; y++) {
      for (var x = 0; x < 16; x++) {
        h = Math.imul(h ^ (x * 37 + y * 91), 2654435761);
        var jitter = ((h >>> 24) % 22) - 11;
        var r = Math.max(0, Math.min(255, rgb[0] + jitter));
        var g = Math.max(0, Math.min(255, rgb[1] + jitter));
        var b = Math.max(0, Math.min(255, rgb[2] + jitter));
        cx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
        cx.fillRect(x, y, 1, 1);
      }
    }
    return c;
  }

  /**
   * Stamps a 16x16 frame into a 20x20 cell on `atlasCtx` with 2px edge-clamped padding on all 4 sides
   * so NearestFilter & grazing angles NEVER bleed neighboring tiles!
   */
  function stampPaddedCell(atlasCtx, cellX, cellY, frameCanvas16) {
    var ox = cellX * 20 + 2;
    var oy = cellY * 20 + 2;
    atlasCtx.clearRect(cellX * 20, cellY * 20, 20, 20);
    atlasCtx.drawImage(frameCanvas16, ox, oy);
    // Top & bottom 2px edge extrusion
    atlasCtx.drawImage(frameCanvas16, 0, 0, 16, 1, ox, oy - 1, 16, 1);
    atlasCtx.drawImage(frameCanvas16, 0, 0, 16, 1, ox, oy - 2, 16, 1);
    atlasCtx.drawImage(frameCanvas16, 0, 15, 16, 1, ox, oy + 16, 16, 1);
    atlasCtx.drawImage(frameCanvas16, 0, 15, 16, 1, ox, oy + 17, 16, 1);
    // Left & right 2px edge extrusion (including corners)
    atlasCtx.drawImage(atlasCtx.canvas, ox, oy - 2, 1, 20, ox - 1, oy - 2, 1, 20);
    atlasCtx.drawImage(atlasCtx.canvas, ox, oy - 2, 1, 20, ox - 2, oy - 2, 1, 20);
    atlasCtx.drawImage(atlasCtx.canvas, ox + 15, oy - 2, 1, 20, ox + 16, oy - 2, 1, 20);
    atlasCtx.drawImage(atlasCtx.canvas, ox + 15, oy - 2, 1, 20, ox + 17, oy - 2, 1, 20);
  }

  async function buildTextureAtlas(THREE) {
    var tileKeys = collectUniqueTileKeys();
    var rawFiles = new Set();
    tileKeys.forEach(function (tk) {
      if (tk === '@grass_side_composite') {
        rawFiles.add('grass_block_side.png');
        rawFiles.add('grass_block_side_overlay.png');
      } else {
        rawFiles.add(tk);
      }
    });

    var loadedImages = {};
    await Promise.all(Array.from(rawFiles).map(function (fn) {
      return loadImageElement(BASE_BLOCK_TEX + fn).then(function (img) {
        loadedImages[fn] = img;
      });
    }));

    var COLS = 16;
    var ATLAS_W = 512; // 16 * 20 = 320 <= 512 power-of-two
    var ATLAS_H = 512;
    var atlasCanvas = document.createElement('canvas');
    atlasCanvas.width = ATLAS_W;
    atlasCanvas.height = ATLAS_H;
    var atlasCtx = atlasCanvas.getContext('2d');
    atlasCtx.imageSmoothingEnabled = false;

    var uvByTile = {};
    var framesByTile = {};
    var animatedSlots = [];

    tileKeys.forEach(function (tk, idx) {
      var col = idx % COLS;
      var row = Math.floor(idx / COLS);
      var frames = [];

      if (tk === '@grass_side_composite') {
        var baseSide = loadedImages['grass_block_side.png'];
        var overSide = loadedImages['grass_block_side_overlay.png'];
        var comp = document.createElement('canvas');
        comp.width = 16;
        comp.height = 16;
        var ccx = comp.getContext('2d');
        ccx.imageSmoothingEnabled = false;
        if (baseSide) ccx.drawImage(baseSide, 0, 0, 16, 16);
        else ccx.drawImage(makeFallbackTile16([134, 96, 67], tk), 0, 0);
        if (overSide) {
          var tintedOverlay = tintCanvas16(overSide, 0, 118, 196, 82);
          ccx.drawImage(tintedOverlay, 0, 0);
        }
        frames.push(comp);
      } else {
        var img = loadedImages[tk];
        if (!img) {
          var ownerBlock = REGISTRY_LIST.find(function (b) { return Object.values(b.faces).indexOf(tk) >= 0; });
          frames.push(makeFallbackTile16((ownerBlock && ownerBlock.fallbackRgb) || [140, 140, 140], tk));
        } else {
          var frameSize = Math.max(1, img.width);
          var frameCount = isAnimatedStrip(tk) ? Math.max(1, Math.floor(img.height / frameSize)) : 1;
          for (var f = 0; f < frameCount; f++) {
            var sy = f * frameSize;
            if (isBiomeTinted(tk)) {
              frames.push(tintCanvas16(img, sy, 118, 196, 82, frameSize));
            } else if (isWaterTinted(tk)) {
              frames.push(tintCanvas16(img, sy, 63, 128, 238, frameSize));
            } else {
              var fc = document.createElement('canvas');
              fc.width = 16;
              fc.height = 16;
              var fcx = fc.getContext('2d');
              fcx.imageSmoothingEnabled = false;
              fcx.drawImage(img, 0, sy, frameSize, Math.min(frameSize, img.height - sy), 0, 0, 16, 16);
              frames.push(fc);
            }
          }
        }
      }

      framesByTile[tk] = frames;
      stampPaddedCell(atlasCtx, col, row, frames[0]);

      if (frames.length > 1) {
        animatedSlots.push({
          tileKey: tk,
          col: col,
          row: row,
          frames: frames,
          curFrame: 0,
          fps: tk.indexOf('fire') === 0 ? 12 : 7
        });
      }

      // Compute UV rect in Three.js flipY=true texture space
      var px0 = col * 20 + 2 + 0.04;
      var px1 = col * 20 + 18 - 0.04;
      var pyTop = row * 20 + 2 + 0.04;
      var pyBot = row * 20 + 18 - 0.04;
      uvByTile[tk] = {
        u0: px0 / ATLAS_W,
        u1: px1 / ATLAS_W,
        vTop: 1 - pyTop / ATLAS_H,
        vBot: 1 - pyBot / ATLAS_H
      };
    });

    var texture = new THREE.CanvasTexture(atlasCanvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;

    // Generate crisp 32x32 isometric/item preview icons for every block directly from the baked frames!
    var iconUrls = {};
    REGISTRY_LIST.forEach(function (b) {
      var ic = document.createElement('canvas');
      ic.width = 32;
      ic.height = 32;
      var ix = ic.getContext('2d');
      ix.imageSmoothingEnabled = false;

      if (b.model === 'cross_quad' || b.model === 'torch' || b.model === 'ladder' || b.model === 'rail' || b.model === 'door') {
        var flatFrame = (framesByTile[b.faces.north] || framesByTile[b.faces.top])[0];
        if (flatFrame) ix.drawImage(flatFrame, 0, 0, 16, 16, 4, 4, 24, 24);
      } else {
        // Crisp 3-face isometric Minecraft block icon!
        var fTop = (framesByTile[b.faces.top] || [])[0];
        var fLeft = (framesByTile[b.faces.north] || [])[0];
        var fRight = (framesByTile[b.faces.east] || [])[0];
        if (fTop) {
          ix.save();
          ix.setTransform(0.86, 0.44, -0.86, 0.44, 16, 2);
          ix.drawImage(fTop, 0, 0, 16, 16);
          ix.restore();
        }
        if (fLeft) {
          ix.save();
          ix.setTransform(0.86, 0.44, 0, 0.92, 2.2, 9);
          ix.drawImage(fLeft, 0, 0, 16, 16);
          ix.fillStyle = 'rgba(0,0,0,0.12)';
          ix.fillRect(0, 0, 16, 16);
          ix.restore();
        }
        if (fRight) {
          ix.save();
          ix.setTransform(0.86, -0.44, 0, 0.92, 16, 16);
          ix.drawImage(fRight, 0, 0, 16, 16);
          ix.fillStyle = 'rgba(0,0,0,0.26)';
          ix.fillRect(0, 0, 16, 16);
          ix.restore();
        }
      }
      iconUrls[b.id] = ic.toDataURL('image/png');
    });

    function tickAnimations(elapsedSec) {
      var changed = false;
      for (var i = 0; i < animatedSlots.length; i++) {
        var slot = animatedSlots[i];
        var nextFrame = Math.floor(elapsedSec * slot.fps) % slot.frames.length;
        if (nextFrame !== slot.curFrame) {
          slot.curFrame = nextFrame;
          stampPaddedCell(atlasCtx, slot.col, slot.row, slot.frames[nextFrame]);
          changed = true;
        }
      }
      if (changed) texture.needsUpdate = true;
    }

    return {
      texture: texture,
      uvByTile: uvByTile,
      iconUrls: iconUrls,
      tickAnimations: tickAnimations,
      loadedTextureCount: Object.keys(loadedImages).filter(function (k) { return !!loadedImages[k]; }).length,
      totalTextureCount: Object.keys(loadedImages).length
    };
  }

  async function loadPanoramaCubeTexture(THREE) {
    var imgs = await Promise.all(PANORAMA_PATHS.map(loadImageElement));
    if (imgs.some(function (im) { return !im; })) return null;
    var cube = new THREE.CubeTexture(imgs);
    cube.colorSpace = THREE.SRGBColorSpace;
    cube.needsUpdate = true;
    return cube;
  }

  function isBlockUnlockedForGrant(blockId, grant) {
    var b = BLOCKS[resolveBlockId(blockId)];
    if (!b) return false;
    var tiers = (grant && grant.unlockedBlockTiers) || ['core'];
    if (tiers.indexOf('legend') >= 0) return true;
    return tiers.indexOf(b.tierGroup) >= 0;
  }

  function getPaletteForGrant(grant) {
    return REGISTRY_LIST.filter(function (b) {
      return isBlockUnlockedForGrant(b.id, grant);
    });
  }

  return {
    BASE_BLOCK_TEX: BASE_BLOCK_TEX,
    PANORAMA_PATHS: PANORAMA_PATHS,
    BLOCKS: BLOCKS,
    BLOCK_ORDER: BLOCK_ORDER,
    IDX_BY_ID: IDX_BY_ID,
    LEGACY_ALIASES: LEGACY_ALIASES,
    resolveBlockId: resolveBlockId,
    isBiomeTinted: isBiomeTinted,
    isWaterTinted: isWaterTinted,
    isAnimatedStrip: isAnimatedStrip,
    getAllTexturePaths: getAllTexturePaths,
    isBlockUnlockedForGrant: isBlockUnlockedForGrant,
    getPaletteForGrant: getPaletteForGrant,
    buildTextureAtlas: buildTextureAtlas,
    loadPanoramaCubeTexture: loadPanoramaCubeTexture
  };
});
