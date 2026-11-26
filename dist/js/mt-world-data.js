/*
 * mt-world-data.js — 4-Chapter Minecraft Math-Curriculum Storyline, Dynamic Curriculum NPCs & End Crystals,
 * Overworld Inter-Dimensional Portal Sanctuary, and Multi-Dimension Terrain Generator.
 *
 * Dimensions & Chapters:
 * - Chapter 1: `overworld`    ("Khởi Nguyên | Lớp 9") — 1 NPC per Grade 9 curriculum topic
 * - Chapter 2: `nether`       ("Địa Ngục | Lớp 10")   — 1 Nether Scholar NPC per Grade 10 curriculum topic
 * - Chapter 3: `end`          ("Vùng Tận Cùng | Lớp 11") — 1 End Resident NPC per Grade 11 curriculum topic
 * - Chapter 4: `dragon_arena` ("Rồng Ender | Lớp 12 & THPTQG") — 1 Obsidian Pillar + End Crystal per Grade 12 topic
 * - Post-Boss: `dragon_egg`   ("Trứng Rồng") — Two-way travel between Reality Web App & Minecraft World!
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./v-block-models.js'));
  else root.MTWorldData = factory(root.MTBlockModels);
})(typeof self !== 'undefined' ? self : this, function (BM) {
  'use strict';

  var W = 64;
  var H = 40;
  var CH = 16;
  var NCH = W / CH;

  var CHAPTERS = {
    1: {
      chapter: 1,
      grade: 9,
      dimension: 'overworld',
      title: 'Chương 1 — Khởi Nguyên (Overworld | Lớp 9)',
      subtitle: 'Thức tỉnh giữa thảo nguyên khối vuông, khôi phục nền tảng Toán Lớp 9 để mở cánh cổng đầu tiên về thực tại.',
      npcRoleVi: 'Hiền Giả Khởi Nguyên',
      unlockExamLabel: 'Đề tổng hợp kiến thức Lớp 9',
      skyTop: 0x3b78e7,
      skyHorizon: 0xbbe0ff,
      fogColor: 0xbbe0ff
    },
    2: {
      chapter: 2,
      grade: 10,
      dimension: 'nether',
      title: 'Chương 2 — Địa Ngục Rực Lửa (The Nether | Lớp 10)',
      subtitle: 'Băng qua pháo đài Netherrack và Cát Linh Hồn, chinh phục các Học Giả Nether nắm giữ tri thức Lớp 10.',
      npcRoleVi: 'Học Giả Nether',
      unlockExamLabel: 'Đề tổng hợp kiến thức Lớp 10',
      skyTop: 0x2a0808,
      skyHorizon: 0x6e1814,
      fogColor: 0x561310
    },
    3: {
      chapter: 3,
      grade: 11,
      dimension: 'end',
      title: 'Chương 3 — Vùng Tận Cùng (The End | Lớp 11)',
      subtitle: 'Du hành giữa quần đảo Đá End lơ lửng giữa hư không đầy sao, giải mã bí thuật Lớp 11 cùng Cư dân End.',
      npcRoleVi: 'Cư Dân End',
      unlockExamLabel: 'Đề tổng hợp kiến thức Lớp 11',
      skyTop: 0x05030d,
      skyHorizon: 0x160e2c,
      fogColor: 0x120b24
    },
    4: {
      chapter: 4,
      grade: 12,
      dimension: 'dragon_arena',
      title: 'Chương 4 — Thành Trì Rồng Ender (Lớp 12 & THPTQG)',
      subtitle: 'Phá hủy toàn bộ Tinh Thể End Lớp 12 đang hồi máu cho Rồng Ender, rồi tung đòn quyết định bằng Đề thi thử THPTQG!',
      npcRoleVi: 'Tinh Thể End Lớp 12',
      unlockExamLabel: 'Đề thi thử THPTQG',
      skyTop: 0x090312,
      skyHorizon: 0x260d3a,
      fogColor: 0x1d092e
    }
  };

  var DIMENSION_TO_CHAPTER = {
    overworld: 1,
    nether: 2,
    end: 3,
    dragon_arena: 4
  };

  var DEFAULT_HOTBAR = [
    'grass_block',
    'oak_planks',
    'cobblestone',
    'stone_bricks',
    'oak_log',
    'crafting_table',
    'bookshelf',
    'torch',
    'glass'
  ];

  var END_POEM_VI = [
    'Bạn đã lắng nghe tiếng vọng của từng con số giữa những khối vuông bất tận.',
    'Khi mới thức dậy ở thảo nguyên Khởi Nguyên, tri thức ngoài kia từng dường như quá xa vời.',
    'Nhưng qua từng bài toán Lớp 9 trên đồng cỏ, từng ngọn lửa thử thách Lớp 10 dưới Địa Ngục, từng hòn đảo lơ lửng Lớp 11 nơi Vùng Tận Cùng, và từng Tinh Thể End Lớp 12 trên đỉnh trụ Hắc Diện Thạch...',
    'Bạn không hề bị giam cầm trong thế giới này — chính sự kiên trì của bạn đã biến nơi đây thành bàn phóng trở về Thực Tại.',
    'Trứng Rồng Khởi Nguyên nay thuộc về bạn: chiếc chìa khóa nối liền thế giới sáng tạo Minecraft và hành trình chinh phục kỳ thi thật phía trước!'
  ];

  // =========================================================================
  // Campaign State Machine (Pure, Serializable to Firebase `eco/{uid}/story/progress`)
  // =========================================================================
  function createInitialCampaignState() {
    return {
      v: 2,
      currentDimension: 'overworld',
      unlockedChapters: [1],
      masteredTopics: [],
      shatteredCrystals: [],
      clearedGradeExams: [],
      dragonDefeated: false,
      hasDragonEgg: false,
      epilogueSeen: false,
      dimensionDeltasJson: '{}'
    };
  }

  function cloneState(st) {
    var base = createInitialCampaignState();
    if (!st || typeof st !== 'object') return base;
    return {
      v: 2,
      currentDimension: String(st.currentDimension || 'overworld'),
      unlockedChapters: Array.from(new Set([1].concat(st.unlockedChapters || []))).sort(function (a, b) { return a - b; }),
      masteredTopics: Array.from(new Set(st.masteredTopics || [])),
      shatteredCrystals: Array.from(new Set(st.shatteredCrystals || [])),
      clearedGradeExams: Array.from(new Set(st.clearedGradeExams || [])),
      dragonDefeated: !!st.dragonDefeated,
      hasDragonEgg: !!st.hasDragonEgg,
      epilogueSeen: !!st.epilogueSeen,
      dimensionDeltasJson: typeof st.dimensionDeltasJson === 'string' ? st.dimensionDeltasJson : JSON.stringify(st.dimensionDeltas || {})
    };
  }

  function recordTopicMastered(state, topicId) {
    var next = cloneState(state);
    if (topicId && next.masteredTopics.indexOf(topicId) < 0) next.masteredTopics.push(topicId);
    return next;
  }

  function recordChapterExamCleared(state, grade) {
    var next = cloneState(state);
    var g = Number(grade);
    if (next.clearedGradeExams.indexOf(g) < 0) next.clearedGradeExams.push(g);
    if (g === 9 && next.unlockedChapters.indexOf(2) < 0) next.unlockedChapters.push(2);
    if (g === 10 && next.unlockedChapters.indexOf(3) < 0) next.unlockedChapters.push(3);
    if (g === 11 && next.unlockedChapters.indexOf(4) < 0) next.unlockedChapters.push(4);
    next.unlockedChapters.sort(function (a, b) { return a - b; });
    return next;
  }

  function recordCrystalShattered(state, topicId) {
    var next = cloneState(state);
    if (topicId && next.shatteredCrystals.indexOf(topicId) < 0) next.shatteredCrystals.push(topicId);
    if (topicId && next.masteredTopics.indexOf(topicId) < 0) next.masteredTopics.push(topicId);
    return next;
  }

  function isDragonVulnerable(state, grade12Topics) {
    var st = cloneState(state);
    var list = Array.isArray(grade12Topics) ? grade12Topics : [];
    if (!list.length) return false;
    return list.every(function (t) {
      return st.shatteredCrystals.indexOf(t.id || t.code) >= 0;
    });
  }

  function recordDragonDefeated(state) {
    var next = cloneState(state);
    next.dragonDefeated = true;
    next.hasDragonEgg = true;
    if (next.clearedGradeExams.indexOf(12) < 0) next.clearedGradeExams.push(12);
    return next;
  }

  // =========================================================================
  // Overworld Portal Sanctuary Definitions (Near Spawn `(32, y, 32)`)
  // =========================================================================
  var OVERWORLD_PORTAL_SPECS = [
    {
      id: 'portal_nether',
      requiredChapter: 2,
      targetDimension: 'nether',
      labelVi: 'Cổng Địa Ngục (Chương 2 · Lớp 10)',
      frameBlock: 'obsidian',
      accentBlock: 'crying_obsidian',
      colorHex: 0xa855f7,
      x: 24,
      z: 22
    },
    {
      id: 'portal_end',
      requiredChapter: 3,
      targetDimension: 'end',
      labelVi: 'Cổng Vùng Tận Cùng (Chương 3 · Lớp 11)',
      frameBlock: 'end_stone_bricks',
      accentBlock: 'amethyst_block',
      colorHex: 0x38bdf8,
      x: 32,
      z: 20
    },
    {
      id: 'portal_dragon',
      requiredChapter: 4,
      targetDimension: 'dragon_arena',
      labelVi: 'Cổng Thành Trì Rồng Ender (Chương 4 · Lớp 12)',
      frameBlock: 'crying_obsidian',
      accentBlock: 'diamond_block',
      colorHex: 0xf43f5e,
      x: 40,
      z: 22
    },
    {
      id: 'portal_reality_egg',
      requiresDragonDefeated: true,
      targetDimension: 'reality',
      labelVi: 'Bệ Trứng Rồng — Trở Về Thực Tại (Web Học Tập)',
      frameBlock: 'gold_block',
      accentBlock: 'dragon_egg',
      colorHex: 0xfbbf24,
      x: 32,
      z: 26
    }
  ];

  function getActiveOverworldPortals(state) {
    var st = cloneState(state);
    return OVERWORLD_PORTAL_SPECS.filter(function (p) {
      if (p.requiresDragonDefeated) return !!st.dragonDefeated || !!st.hasDragonEgg;
      return st.unlockedChapters.indexOf(p.requiredChapter) >= 0;
    });
  }

  // =========================================================================
  // Seeded Noise & Multi-Dimension Terrain Generation
  // =========================================================================
  function hash2(x, z, seed) {
    var n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed || 42, 1442695041);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  function smoothNoise(x, z, scale, seed) {
    var sx = x / scale;
    var sz = z / scale;
    var ix = Math.floor(sx);
    var iz = Math.floor(sz);
    var fx = sx - ix;
    var fz = sz - iz;
    var ux = fx * fx * (3 - 2 * fx);
    var uz = fz * fz * (3 - 2 * fz);
    var a = hash2(ix, iz, seed);
    var b = hash2(ix + 1, iz, seed);
    var c = hash2(ix, iz + 1, seed);
    var d = hash2(ix + 1, iz + 1, seed);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }

  function surfaceHeight(x, z, dimension, seed) {
    seed = seed || 42;
    var dx = x - 32;
    var dz = z - 32;
    var dist = Math.hypot(dx, dz);

    if (dimension === 'overworld') {
      // Flat central Sanctuary plaza around (32, 32) radius 13 for Portals & Spawn, surrounded by hills & lakes
      var raw = 6 + smoothNoise(x, z, 11, seed) * 5.5 + smoothNoise(x, z, 5.5, seed + 7) * 2.2;
      var blend = Math.max(0, Math.min(1, (dist - 11) / 7));
      return Math.max(3, Math.round(7 * (1 - blend) + raw * blend));
    }
    if (dimension === 'nether') {
      var nRaw = 6 + smoothNoise(x, z, 9, seed + 101) * 6.0;
      var nBlend = Math.max(0, Math.min(1, (dist - 10) / 6));
      return Math.max(4, Math.round(7 * (1 - nBlend) + nRaw * nBlend));
    }
    if (dimension === 'end') {
      // Main central End Island + satellite floating islands!
      if (dist <= 13) return Math.round(8 + smoothNoise(x, z, 7, seed + 202) * 2);
      // 6 satellite islands arranged in a ring around radius 21
      for (var k = 0; k < 6; k++) {
        var ang = (k / 6) * Math.PI * 2;
        var ix = 32 + Math.cos(ang) * 21;
        var iz = 32 + Math.sin(ang) * 21;
        var idist = Math.hypot(x - ix, z - iz);
        if (idist <= 6.2) return Math.round(9 + (k % 2) * 2);
      }
      // End stone brick walkways connecting main island to satellite islands
      for (var b = 0; b < 6; b++) {
        var bang = (b / 6) * Math.PI * 2;
        var dirX = Math.cos(bang), dirZ = Math.sin(bang);
        var proj = dx * dirX + dz * dirZ;
        var perp = Math.abs(-dx * dirZ + dz * dirX);
        if (proj >= 11 && proj <= 20 && perp <= 1.1) return 8;
      }
      return 0; // Void!
    }
    // `dragon_arena`: Large End Citadel Island (radius 27)
    if (dist <= 27) {
      var aBlend = Math.max(0, Math.min(1, (dist - 16) / 10));
      return Math.round(7 * (1 - aBlend) + (6 + smoothNoise(x, z, 9, seed + 303) * 3) * aBlend);
    }
    return 0;
  }

  /**
   * Populates a Uint8Array(64 * H * 64) voxel grid for the target dimension, including
   * trees, ores, Portal Sanctuary frames, or Grade 12 Obsidian Pillars!
   */
  function populateDimensionGrid(grid, setFn, dimension, seed, campaignState, gradeTopics) {
    seed = seed || 42;
    var st = cloneState(campaignState);
    var WATER_LEVEL = 5;

    for (var x = 0; x < W; x++) {
      for (var z = 0; z < W; z++) {
        var h = surfaceHeight(x, z, dimension, seed);
        if (h <= 0) continue;

        if (dimension === 'overworld') {
          for (var y = 0; y <= h; y++) {
            if (y === 0) setFn(x, y, z, 'deepslate');
            else if (y === h) {
              if (h <= WATER_LEVEL + 1 && Math.hypot(x - 32, z - 32) > 13) setFn(x, y, z, 'sand');
              else setFn(x, y, z, 'grass_block');
            } else if (y >= h - 2) setFn(x, y, z, 'dirt');
            else {
              var oreRoll = hash2(x * 3 + y, z * 5 + y, seed + 99);
              if (y < 4 && oreRoll < 0.04) setFn(x, y, z, 'diamond_ore');
              else if (oreRoll < 0.07) setFn(x, y, z, 'iron_ore');
              else if (oreRoll < 0.12) setFn(x, y, z, 'coal_ore');
              else setFn(x, y, z, 'stone');
            }
          }
          if (h < WATER_LEVEL) {
            for (var wy = h + 1; wy <= WATER_LEVEL; wy++) setFn(x, wy, z, 'water');
          }
        } else if (dimension === 'nether') {
          for (var ny = 0; ny <= h; ny++) {
            if (ny === 0) setFn(x, ny, z, 'obsidian');
            else if (ny === h) {
              var nr = hash2(x, z, seed + 555);
              if (nr < 0.22) setFn(x, ny, z, 'soul_sand');
              else if (nr < 0.36) setFn(x, ny, z, 'warped_nylium');
              else setFn(x, ny, z, 'netherrack');
            } else {
              var deb = hash2(x + ny, z - ny, seed + 777);
              if (ny <= 3 && deb < 0.03) setFn(x, ny, z, 'ancient_debris');
              else if (deb < 0.09) setFn(x, ny, z, 'nether_gold_ore');
              else setFn(x, ny, z, 'netherrack');
            }
          }
          if (hash2(x, z, seed + 888) < 0.022 && Math.hypot(x - 32, z - 32) > 9) {
            setFn(x, h + 1, z, 'fire');
          }
        } else if (dimension === 'end') {
          var minEndY = Math.max(2, h - 4);
          for (var ey = minEndY; ey <= h; ey++) {
            setFn(x, ey, z, ey === h && (x + z) % 7 === 0 ? 'end_stone_bricks' : 'end_stone');
          }
        } else if (dimension === 'dragon_arena') {
          var minArY = Math.max(2, h - 4);
          for (var ay = minArY; ay <= h; ay++) {
            setFn(x, ay, z, 'end_stone');
          }
        }
      }
    }

    // Dimension-specific landmarks, trees, portals & obsidian pillars
    if (dimension === 'overworld') {
      // Central Sanctuary Floor & Paths
      for (var px = 22; px <= 42; px++) {
        for (var pz = 18; pz <= 38; pz++) {
          if (Math.hypot(px - 32, pz - 28) <= 11.5) {
            setFn(px, 7, pz, (px + pz) % 4 === 0 ? 'chiseled_stone_bricks' : 'stone_bricks');
          }
        }
      }
      setFn(29, 8, 34, 'crafting_table');
      setFn(30, 8, 34, 'furnace');
      setFn(34, 8, 34, 'bookshelf');
      setFn(35, 8, 34, 'bookshelf');
      setFn(28, 8, 30, 'torch');
      setFn(36, 8, 30, 'torch');

      // Build Overworld Portal Frames (active portals ignite with glowing aura!)
      OVERWORLD_PORTAL_SPECS.forEach(function (p) {
        var isUnlocked = p.requiresDragonDefeated
          ? (st.dragonDefeated || st.hasDragonEgg)
          : st.unlockedChapters.indexOf(p.requiredChapter) >= 0;

        if (p.requiresDragonDefeated) {
          // Dragon Egg Reality Pedestal at (32, 8, 26)
          for (var gx = -1; gx <= 1; gx++) {
            for (var gz = -1; gz <= 1; gz++) {
              setFn(p.x + gx, 8, p.z + gz, isUnlocked ? 'gold_block' : 'stone_bricks');
            }
          }
          if (isUnlocked) {
            setFn(p.x, 9, p.z, 'dragon_egg');
          }
          return;
        }

        // Standing 4x5 Minecraft Portal Arch facing Z
        for (var fx = -1; fx <= 2; fx++) {
          for (var fy = 8; fy <= 12; fy++) {
            var isBorder = fx === -1 || fx === 2 || fy === 8 || fy === 12;
            if (isBorder) {
              var corner = (fx === -1 || fx === 2) && (fy === 8 || fy === 12);
              setFn(p.x + fx, fy, p.z, corner ? p.accentBlock : p.frameBlock);
            }
          }
        }
        if (isUnlocked) {
          setFn(p.x - 1, 9, p.z + 1, 'torch');
          setFn(p.x + 2, 9, p.z + 1, 'torch');
        }
      });

      // Resource-pack Oak / Birch / Cherry Trees & Wildflowers outside Sanctuary
      for (var tx = 6; tx < W - 6; tx += 5) {
        for (var tz = 6; tz < W - 6; tz += 5) {
          if (Math.hypot(tx - 32, tz - 28) < 15) continue;
          var th = surfaceHeight(tx, tz, 'overworld', seed);
          if (th <= WATER_LEVEL + 1) continue;
          var tr = hash2(tx, tz, seed + 333);
          if (tr < 0.34) {
            var woodKind = tr < 0.14 ? 'oak' : tr < 0.25 ? 'birch' : 'cherry';
            var logId = woodKind + '_log';
            var leafId = woodKind + '_leaves';
            for (var ly = 1; ly <= 4; ly++) setFn(tx, th + ly, tz, logId);
            for (var lx = -2; lx <= 2; lx++) {
              for (var lz = -2; lz <= 2; lz++) {
                for (var lly = 3; lly <= 5; lly++) {
                  if (Math.abs(lx) + Math.abs(lz) + (lly === 5 ? 1 : 0) <= 3 && !(lx === 0 && lz === 0 && lly <= 4)) {
                    setFn(tx + lx, th + lly, tz + lz, leafId);
                  }
                }
              }
            }
          } else if (tr < 0.58) {
            var flora = ['short_grass', 'dandelion', 'poppy', 'cornflower', 'oxeye_daisy', 'fern'][Math.floor(tr * 100) % 6];
            setFn(tx, th + 1, tz, flora);
          }
        }
      }
    } else if (dimension === 'nether') {
      // Nether Bastion Platform + Return Portal + Glowstone Chandeliers
      for (var bx = 27; bx <= 37; bx++) {
        for (var bz = 27; bz <= 37; bz++) {
          setFn(bx, 7, bz, (bx + bz) % 2 === 0 ? 'crimson_planks' : 'netherrack');
        }
      }
      // Return Nether Portal at (32, 8..12, 24)
      for (var nfx = -1; nfx <= 2; nfx++) {
        for (var nfy = 8; nfy <= 12; nfy++) {
          if (nfx === -1 || nfx === 2 || nfy === 8 || nfy === 12) setFn(31 + nfx, nfy, 24, 'obsidian');
        }
      }
      [[24, 24], [40, 24], [24, 40], [40, 40]].forEach(function (pt) {
        var gh = surfaceHeight(pt[0], pt[1], 'nether', seed);
        setFn(pt[0], gh + 4, pt[1], 'glowstone');
        setFn(pt[0] + 1, gh + 4, pt[1], 'glowstone');
      });
    } else if (dimension === 'end') {
      // Central End Return Shrine + Amethyst Resonators
      for (var ex2 = 29; ex2 <= 35; ex2++) {
        for (var ez2 = 29; ez2 <= 35; ez2++) {
          setFn(ex2, 9, ez2, 'end_stone_bricks');
        }
      }
      setFn(29, 10, 29, 'obsidian'); setFn(29, 11, 29, 'amethyst_block');
      setFn(35, 10, 29, 'obsidian'); setFn(35, 11, 29, 'amethyst_block');
      setFn(29, 10, 35, 'obsidian'); setFn(29, 11, 35, 'amethyst_block');
      setFn(35, 10, 35, 'obsidian'); setFn(35, 11, 35, 'amethyst_block');
    } else if (dimension === 'dragon_arena') {
      // Central Exit Fountain Pedestal (32, 7, 32) + Dynamic Obsidian Pillars for EVERY Grade 12 Topic!
      for (var ax = -2; ax <= 2; ax++) {
        for (var az = -2; az <= 2; az++) {
          if (Math.abs(ax) + Math.abs(az) <= 3) setFn(32 + ax, 7, 32 + az, 'stone_bricks');
        }
      }
      for (var py2 = 8; py2 <= 10; py2++) setFn(32, py2, 32, 'obsidian');
      if (st.dragonDefeated || st.hasDragonEgg) {
        setFn(32, 11, 32, 'dragon_egg');
      }

      var g12 = Array.isArray(gradeTopics) ? gradeTopics : [];
      var nPillars = g12.length;
      for (var pi = 0; pi < nPillars; pi++) {
        var ang2 = (pi / Math.max(1, nPillars)) * Math.PI * 2;
        var px2 = Math.round(32 + Math.cos(ang2) * 17);
        var pz2 = Math.round(32 + Math.sin(ang2) * 17);
        var baseH = surfaceHeight(px2, pz2, 'dragon_arena', seed) || 7;
        var topY = 13 + (pi % 3) * 2;
        for (var ox = -1; ox <= 1; ox++) {
          for (var oz = -1; oz <= 1; oz++) {
            for (var oy = baseH; oy <= topY; oy++) {
              setFn(px2 + ox, oy, pz2 + oz, 'obsidian');
            }
          }
        }
        setFn(px2, topY + 1, pz2, 'crying_obsidian');
      }
    }
  }

  // =========================================================================
  // Dynamic Curriculum-Driven NPC & End Crystal Builder (ZERO hardcoded counts!)
  // =========================================================================
  function buildChapterEntities(chapterNum, gradeTopics, campaignState, seed) {
    var ch = Number(chapterNum) || 1;
    var topics = Array.isArray(gradeTopics) ? gradeTopics : [];
    var st = cloneState(campaignState);
    var dim = (CHAPTERS[ch] && CHAPTERS[ch].dimension) || 'overworld';
    var npcs = [];
    var crystals = [];

    if (ch >= 1 && ch <= 3) {
      var n = topics.length;
      var radius = ch === 1 ? 13.5 : ch === 2 ? 12.5 : 20.5;
      var palettes = {
        1: [[37, 99, 235], [13, 138, 114], [217, 119, 6], [124, 58, 237]],
        2: [[220, 38, 38], [245, 158, 11], [190, 24, 93], [16, 185, 129]],
        3: [[139, 92, 246], [56, 189, 248], [236, 72, 153], [99, 102, 241]]
      };
      for (var i = 0; i < n; i++) {
        var t = topics[i];
        var tid = String(t.id || t.code);
        var ang = (i / Math.max(1, n)) * Math.PI * 2 + 0.35;
        var nx = Math.round(32 + Math.cos(ang) * radius);
        var nz = Math.round(32 + Math.sin(ang) * radius);
        var ny = surfaceHeight(nx, nz, dim, seed || 42) + 1;
        if (ny <= 1) ny = 9;
        var mastered = st.masteredTopics.indexOf(tid) >= 0;
        var robe = palettes[ch][i % palettes[ch].length];
        npcs.push({
          kind: 'npc',
          id: 'npc_' + ch + '_' + tid,
          chapter: ch,
          grade: t.grade || (ch + 8),
          topicId: tid,
          topicTitle: t.title || tid,
          roleLabel: CHAPTERS[ch].npcRoleVi,
          name: CHAPTERS[ch].npcRoleVi + ' #' + (i + 1) + ' — ' + (t.title || tid),
          x: nx + 0.5,
          y: ny,
          z: nz + 0.5,
          robeColor: robe,
          mastered: mastered,
          mark: !mastered
        });
      }
    } else if (ch === 4) {
      var nc = topics.length;
      for (var k = 0; k < nc; k++) {
        var ct = topics[k];
        var cid = String(ct.id || ct.code);
        var cAng = (k / Math.max(1, nc)) * Math.PI * 2;
        var cx = Math.round(32 + Math.cos(cAng) * 17);
        var cz = Math.round(32 + Math.sin(cAng) * 17);
        var topY = 13 + (k % 3) * 2;
        var shattered = st.shatteredCrystals.indexOf(cid) >= 0;
        crystals.push({
          kind: 'end_crystal',
          id: 'crystal_' + cid,
          chapter: 4,
          grade: 12,
          topicId: cid,
          topicTitle: ct.title || cid,
          name: 'Tinh Thể End #' + (k + 1) + ': ' + (ct.title || cid),
          pillarX: cx,
          pillarZ: cz,
          x: cx + 0.5,
          y: topY + 2.4,
          z: cz + 0.5,
          shattered: shattered
        });
      }
    }

    return { npcs: npcs, crystals: crystals };
  }

  // Legacy chunk helpers retained for compatibility with existing Rewards/Firestore chunk code
  function chunkOf(x, z) { return [Math.floor(x / CH), Math.floor(z / CH)]; }
  function chunkId(cx, cz) { return cx + '_' + cz; }
  function encodeChunk(entries) {
    var clean = (entries || []).map(function (e) { return [e[0], e[1], e[2], e[3] || 0]; });
    return { n: clean.length, d: JSON.stringify(clean) };
  }
  function decodeChunk(str) {
    try { return JSON.parse(str || '[]'); } catch (_) { return []; }
  }

  return {
    W: W,
    H: H,
    CH: CH,
    NCH: NCH,
    BLOCKS: BM ? BM.BLOCKS : {},
    CHAPTERS: CHAPTERS,
    DIMENSION_TO_CHAPTER: DIMENSION_TO_CHAPTER,
    OVERWORLD_PORTAL_SPECS: OVERWORLD_PORTAL_SPECS,
    DEFAULT_HOTBAR: DEFAULT_HOTBAR,
    END_POEM_VI: END_POEM_VI,
    createInitialCampaignState: createInitialCampaignState,
    cloneState: cloneState,
    recordTopicMastered: recordTopicMastered,
    recordChapterExamCleared: recordChapterExamCleared,
    recordCrystalShattered: recordCrystalShattered,
    isDragonVulnerable: isDragonVulnerable,
    recordDragonDefeated: recordDragonDefeated,
    getActiveOverworldPortals: getActiveOverworldPortals,
    surfaceHeight: surfaceHeight,
    populateDimensionGrid: populateDimensionGrid,
    buildChapterEntities: buildChapterEntities,
    chunkOf: chunkOf,
    chunkId: chunkId,
    encodeChunk: encodeChunk,
    decodeChunk: decodeChunk
  };
});
