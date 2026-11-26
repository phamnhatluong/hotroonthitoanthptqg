import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootDir = process.cwd();

const Core = require('../js/mt-study-core.js');
const Curriculum = require('../js/mt-curriculum.js');
const BlockModels = require('../js/v-block-models.js');
const WorldData = require('../js/mt-world-data.js');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed++;
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}\n  ${err.stack || err.message}`);
  }
}

// ---------------------------------------------------------------------------
// 1. Additive Perfection Rate Privileges (NEVER restricts creative building!)
// ---------------------------------------------------------------------------
await test('Perfection Rate 0%-100% grants additive 20% privileges while keeping creative building unrestricted in all chapters', () => {
  const gate = Core.createPrivilegeGate();

  const t0 = gate.resolveGrant(0);
  assert.equal(t0.tier, 0);
  assert.equal(t0.sandboxUnlocked, true, '0%-19% must allow full unrestricted creative/survival building');
  assert.equal(gate.canEditPlotCell(t0, 5, 5), true, 'Building must never be restricted at Tier 0');
  assert.equal(t0.canVisitMaps, false);
  assert.equal(t0.canFlyCreative, false);

  const t1 = gate.resolveGrant(25);
  assert.equal(t1.tier, 1);
  assert.equal(t1.sandboxUnlocked, true);
  assert.ok(t1.miningSpeedMultiplier > 1.0, '20%-39% unlocks faster mining tier');
  assert.ok(t1.saveSlots >= 3, '20%-39% unlocks personal save slots');
  assert.ok(t1.unlockedBlockTiers.includes('variants'));

  const t2 = gate.resolveGrant(45);
  assert.equal(t2.tier, 2);
  assert.equal(t2.canVisitMaps, true, '40%-59% unlocks Visit Mode');
  assert.equal(t2.canLikeMaps, true);
  assert.ok(t2.unlockedBlockTiers.includes('decorative'));

  const t3 = gate.resolveGrant(65);
  assert.equal(t3.tier, 3);
  assert.equal(t3.canFlyCreative, true, '60%-79% unlocks Creative Flight');
  assert.equal(t3.canPublishMap, true, '60%-79% unlocks Publish World');
  assert.ok(t3.unlockedBlockTiers.includes('emissive_arch'));

  const t4 = gate.resolveGrant(85);
  assert.equal(t4.tier, 4);
  assert.equal(t4.canUsePortalsAndSignposts, true, '80%-99% unlocks custom warp signposts/beacons');
  assert.ok(t4.unlockedBlockTiers.includes('rare_crystal'));

  const t5 = gate.resolveGrant(100);
  assert.equal(t5.tier, 5);
  assert.equal(t5.canPlaceHallOfFameMonument, true, '100% unlocks Hall of Fame monument');
  assert.equal(t5.hasLegendAura, true, '100% unlocks Legend aura');
});

// ---------------------------------------------------------------------------
// 2. Block Model Registry Completeness & Zero-404 Resource-Pack File Check
// ---------------------------------------------------------------------------
await test('Block Model Registry maps all required cube_all, multi-face, cross_quad, torch, door/trapdoor, ladder/rail, water/fire, and dragon_egg blocks to real PNGs on disk', () => {
  const blocks = BlockModels.BLOCKS;
  const requiredIds = [
    // cube_all & ores
    'dirt', 'stone', 'cobblestone', 'mossy_cobblestone', 'stone_bricks', 'cracked_stone_bricks',
    'sand', 'red_sand', 'gravel',
    'oak_planks', 'birch_planks', 'spruce_planks', 'cherry_planks', 'crimson_planks', 'warped_planks',
    'obsidian', 'crying_obsidian', 'netherrack', 'soul_sand', 'glowstone', 'end_stone', 'end_stone_bricks',
    'amethyst_block', 'diamond_block', 'emerald_block', 'gold_block', 'iron_block', 'netherite_block',
    'glass', 'ice',
    'coal_ore', 'iron_ore', 'gold_ore', 'diamond_ore', 'emerald_ore', 'lapis_ore', 'redstone_ore', 'nether_gold_ore',
    // multi-face / column
    'grass_block',
    'oak_log', 'birch_log', 'spruce_log', 'dark_oak_log', 'cherry_log', 'acacia_log', 'jungle_log', 'mangrove_log',
    'crafting_table', 'furnace', 'blast_furnace', 'bookshelf', 'barrel', 'tnt', 'hay_block',
    'pumpkin', 'jack_o_lantern', 'melon', 'quartz_pillar', 'quartz_bricks', 'ancient_debris', 'deepslate', 'dirt_path', 'warped_nylium',
    // non-cube custom models
    'short_grass', 'fern', 'dandelion', 'poppy', 'cornflower', 'oxeye_daisy', 'bush', 'sugar_cane', 'cobweb', 'wildflowers', 'fire',
    'torch', 'oak_trapdoor', 'iron_trapdoor', 'birch_door', 'cherry_door', 'warped_door',
    'ladder', 'rail', 'rail_corner', 'water', 'dragon_egg'
  ];

  for (const id of requiredIds) {
    assert.ok(blocks[id], `Missing block definition for "${id}"`);
  }

  // Every single texture path referenced by BlockModels MUST exist on disk under ./assets/resourcepack/...
  const texPaths = BlockModels.getAllTexturePaths();
  assert.ok(texPaths.length >= 60, `Expected >= 60 distinct PNG textures, got ${texPaths.length}`);
  for (const relUrl of texPaths) {
    assert.ok(relUrl.startsWith('./assets/resourcepack/assets/minecraft/textures/'), `Texture path must be relative: ${relUrl}`);
    const abs = path.join(rootDir, relUrl.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(abs), `Texture file missing on disk (would 404!): ${relUrl}`);
  }

  // Verify biome tint flags and animated strip metadata
  assert.equal(BlockModels.isBiomeTinted('grass_block_top.png'), true);
  assert.equal(BlockModels.isBiomeTinted('oak_leaves.png'), true);
  assert.equal(BlockModels.isWaterTinted('water_still.png'), true);
  assert.equal(BlockModels.isAnimatedStrip('water_still.png'), true);
  assert.equal(BlockModels.isAnimatedStrip('fire_0.png'), true);
});

// ---------------------------------------------------------------------------
// 3. Dynamic Curriculum NPCs (Grades 9, 10, 11) & Grade 12 End Crystals
// ---------------------------------------------------------------------------
await test('WorldData spawns exact NPC and End Crystal counts matching dynamic curriculum topics per grade (zero hardcoding)', () => {
  const defaultTopics = Curriculum.getCurriculumByGrade();
  assert.ok(defaultTopics[9].length >= 4);
  assert.ok(defaultTopics[10].length >= 6);
  assert.ok(defaultTopics[11].length >= 5);
  assert.ok(defaultTopics[12].length >= 6);

  const ch1Actors = WorldData.buildChapterEntities(1, defaultTopics[9], {});
  assert.equal(ch1Actors.npcs.length, defaultTopics[9].length, 'Ch.1 Overworld NPC count must match Grade 9 topics');

  const ch2Actors = WorldData.buildChapterEntities(2, defaultTopics[10], {});
  assert.equal(ch2Actors.npcs.length, defaultTopics[10].length, 'Ch.2 Nether NPC count must match Grade 10 topics');

  const ch3Actors = WorldData.buildChapterEntities(3, defaultTopics[11], {});
  assert.equal(ch3Actors.npcs.length, defaultTopics[11].length, 'Ch.3 End Resident NPC count must match Grade 11 topics');

  const ch4Actors = WorldData.buildChapterEntities(4, defaultTopics[12], {});
  assert.equal(ch4Actors.crystals.length, defaultTopics[12].length, 'Ch.4 End Crystal count must match Grade 12 topics');

  // Prove zero hardcoding: pass a synthetic 5-topic Grade 12 curriculum and verify exactly 5 End Crystals spawn!
  const customG12 = Array.from({ length: 5 }, (_, i) => ({
    id: `custom-g12-${i + 1}`,
    grade: 12,
    title: `Chuyên đề thử nghiệm ${i + 1}`,
  }));
  const customArena = WorldData.buildChapterEntities(4, customG12, {});
  assert.equal(customArena.crystals.length, 5, 'Must dynamically spawn 5 End Crystals when curriculum has 5 topics');
});

// ---------------------------------------------------------------------------
// 4. 4-Chapter Progression, Portals, End Crystal -> Ender Dragon -> Dragon Egg Flow
// ---------------------------------------------------------------------------
await test('Story progression unlocks Overworld Portals, shatters Grade 12 End Crystals, defeats Ender Dragon via THPTQG exam, and awards Dragon Egg', () => {
  const topics = Curriculum.getCurriculumByGrade();
  let state = WorldData.createInitialCampaignState();

  assert.deepEqual(state.unlockedChapters, [1]);
  assert.equal(WorldData.getActiveOverworldPortals(state).length, 0);

  // Pass Grade 9 mock exam -> unlocks Chapter 2 & Nether Portal in Overworld
  state = WorldData.recordChapterExamCleared(state, 9);
  assert.ok(state.unlockedChapters.includes(2));
  assert.ok(WorldData.getActiveOverworldPortals(state).some((p) => p.targetDimension === 'nether'));

  // Pass Grade 10 mock exam -> unlocks Chapter 3 & End Portal
  state = WorldData.recordChapterExamCleared(state, 10);
  assert.ok(state.unlockedChapters.includes(3));
  assert.ok(WorldData.getActiveOverworldPortals(state).some((p) => p.targetDimension === 'end'));

  // Pass Grade 11 mock exam -> unlocks Chapter 4 & Dragon Sanctum Portal
  state = WorldData.recordChapterExamCleared(state, 11);
  assert.ok(state.unlockedChapters.includes(4));
  assert.ok(WorldData.getActiveOverworldPortals(state).some((p) => p.targetDimension === 'dragon_arena'));

  // Before shattering all Grade 12 End Crystals, Dragon is shielded!
  assert.equal(WorldData.isDragonVulnerable(state, topics[12]), false);

  // Shatter every Grade 12 End Crystal 1-by-1
  for (const t of topics[12]) {
    state = WorldData.recordCrystalShattered(state, t.id);
  }
  assert.equal(WorldData.isDragonVulnerable(state, topics[12]), true);
  assert.equal(state.dragonDefeated, false);

  // Final blow: pass THPTQG exam -> defeats Ender Dragon & drops Dragon Egg + Reality Pedestal Portal!
  state = WorldData.recordDragonDefeated(state);
  assert.equal(state.dragonDefeated, true);
  assert.equal(state.hasDragonEgg, true);
  assert.ok(WorldData.getActiveOverworldPortals(state).some((p) => p.targetDimension === 'reality'));
});

// ---------------------------------------------------------------------------
// 5. Direct Firebase Leaderboard Aggregation (ecoPublic + studyPublic + examScores, zero fake rows)
// ---------------------------------------------------------------------------
await test('Firebase Leaderboard merger combines live ecoPublic, studyPublic, and examScores documents with zero fake sample users', async () => {
  const merged = Core.mergeFirebaseLeaderboardDocs({
    ecoPublicDocs: [
      { uid: 'fb_u1', name: 'Nguyễn Minh Quân', className: '12A1', school: 'THPT Nguyễn Du', pr: 64.5, attempts: 4, mastered: 12, best10: 9.25, updatedAt: 1000 },
      { uid: 'fb_u2', name: 'Lê Bảo Châu', className: '11A2', school: 'THPT Nguyễn Du', pr: 82.0, attempts: 6, mastered: 22, best10: 9.75, updatedAt: 2000 },
    ],
    studyPublicDocs: [
      { uid: 'fb_u1', name: 'Nguyễn Minh Quân', className: '12A1', school: 'THPT Nguyễn Du', accountPerfectionRate: 80.0, perfectionScore: 4850, qualifyingAttempts: 5, drillsCleared: 7, updatedAt: 3000 },
    ],
    examScoreDocs: [
      { uid: 'fb_u1', name: 'Nguyễn Minh Quân', examId: 10, examName: 'Đề thi thử THPTQG 2026', score10: 9.5, percent: 100, durationSec: 2100, submittedAt: 3100 },
      { uid: 'fb_u2', name: 'Lê Bảo Châu', examId: 10, examName: 'Đề thi thử THPTQG 2026', score10: 9.75, percent: 97.5, durationSec: 2400, submittedAt: 3200 },
    ],
  });

  assert.equal(merged.length, 2, 'Must contain only the 2 real Firebase users, zero fake sample bots');
  const storage = Core.createInMemoryProgressAdapter(merged);
  const lb = Core.createLeaderboardModule({ storage });

  const perf = await lb.queryBoard({ tab: 'perfection' });
  assert.equal(perf.rows[0].uid, 'fb_u2'); // 82.0% > 80.0%
  assert.equal(perf.rows[1].uid, 'fb_u1');

  const examHigh = await lb.queryBoard({ tab: 'exam_highscore' });
  assert.equal(examHigh.rows[0].uid, 'fb_u2'); // 9.75 > 9.5
});

console.log(failed ? `FAILED ${failed}/${passed + failed}` : `ALL PASSED (${passed} suites)`);
process.exit(failed ? 1 : 0);
