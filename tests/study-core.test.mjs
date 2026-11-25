import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Core = require('../js/mt-study-core.js');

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
// Seam 1: PrivilegeGateModule (6 Tiers @ 20% intervals + Concentric Plot + QA Simulation)
// ---------------------------------------------------------------------------
await test('PrivilegeGateModule maps boundary Account Perfection Rates to exact 6 Privilege Tiers', () => {
  const gate = Core.createPrivilegeGate();

  const t0a = gate.resolveGrant(0);
  assert.equal(t0a.tier, 0);
  assert.equal(t0a.sandboxUnlocked, false);
  assert.equal(t0a.activePlotSize, 0);
  assert.equal(t0a.maxStoryChapter, 0);
  assert.equal(t0a.nextTierMinPct, 20);
  assert.equal(t0a.pctToNextTier, 20);

  const t0b = gate.resolveGrant(19.9);
  assert.equal(t0b.tier, 0);
  assert.equal(t0b.sandboxUnlocked, false);
  assert.equal(t0b.pctToNextTier, 0.1);

  const t1 = gate.resolveGrant(20);
  assert.equal(t1.tier, 1);
  assert.equal(t1.sandboxUnlocked, true);
  assert.equal(t1.activePlotSize, 16);
  assert.equal(t1.canVisitMaps, false);
  assert.equal(t1.maxStoryChapter, 1);
  assert.deepEqual(t1.unlockedBlockTiers, ['basic']);

  const t2 = gate.resolveGrant(40);
  assert.equal(t2.tier, 2);
  assert.equal(t2.activePlotSize, 32);
  assert.equal(t2.canVisitMaps, true);
  assert.equal(t2.canLikeMaps, true);
  assert.equal(t2.canFlyCreative, false);
  assert.equal(t2.maxStoryChapter, 2);

  const t3 = gate.resolveGrant(60);
  assert.equal(t3.tier, 3);
  assert.equal(t3.activePlotSize, 32);
  assert.equal(t3.canFlyCreative, true);
  assert.equal(t3.canPublishMap, true);
  assert.equal(t3.canUsePortalsAndSignposts, false);
  assert.equal(t3.maxStoryChapter, 3);

  const t4 = gate.resolveGrant(80);
  assert.equal(t4.tier, 4);
  assert.equal(t4.activePlotSize, 64);
  assert.equal(t4.canUsePortalsAndSignposts, true);
  assert.equal(t4.canFightGuardianBoss, true);
  assert.equal(t4.canPlaceHallOfFameMonument, false);
  assert.equal(t4.maxStoryChapter, 4);

  const t5 = gate.resolveGrant(100);
  assert.equal(t5.tier, 5);
  assert.equal(t5.activePlotSize, 64);
  assert.equal(t5.canPlaceHallOfFameMonument, true);
  assert.equal(t5.allBlueprintsUnlocked, true);
  assert.equal(t5.hasLegendAura, true);
  assert.equal(t5.nextTierMinPct, null);
  assert.equal(t5.pctToNextTier, 0);
});

await test('PrivilegeGateModule enforces concentric plot bounds and generates actionable 10x CTA on locked features', () => {
  const gate = Core.createPrivilegeGate();
  const g16 = gate.resolveGrant(30); // 16x16 centered on 64x64 => [24..39]
  assert.equal(gate.canEditPlotCell(g16, 24, 24), true);
  assert.equal(gate.canEditPlotCell(g16, 39, 39), true);
  assert.equal(gate.canEditPlotCell(g16, 23, 24), false);
  assert.equal(gate.canEditPlotCell(g16, 40, 32), false);

  const denial = gate.checkAccess(g16, 'creative_flight', [
    { weaknessId: 'ex1::g12-dao-ham/cuc-tri', archetypeTitle: 'Cực trị của hàm số', correctProgress: 4 }
  ]);
  assert.equal(denial.allowed, false);
  assert.equal(denial.requiredTier, 3);
  assert.equal(denial.requiredPct, 60);
  assert.equal(denial.ctaHref, '#/remedial/ex1%3A%3Ag12-dao-ham%2Fcuc-tri');

  // QA Simulation Override (10%, 30%, 50%, 70%, 90%, 100%)
  gate.setSimulationOverride(70);
  const simGrant = gate.getEffectiveGrant(12);
  assert.equal(simGrant.tier, 3);
  assert.equal(simGrant.simulated, true);
  assert.equal(simGrant.canFlyCreative, true);
  gate.setSimulationOverride(null);
  assert.equal(gate.getEffectiveGrant(12).tier, 0);
});

// ---------------------------------------------------------------------------
// Seam 2: PerfectionEngineModule (Exam Attempt -> Pending Weakness -> 10x Drill -> 100% Recovery)
// ---------------------------------------------------------------------------
await test('PerfectionEngineModule tracks wrong archetypes, requires 10 correct answers to restore 100% Exam PR, and unlocks Tier 1 at 20%', async () => {
  const storage = Core.createInMemoryProgressAdapter();
  const engine = Core.createPerfectionEngine({ storage, nowFn: () => 1700000000000 });
  const learner = { uid: 'stu_1', name: 'Nguyễn Minh An', className: '12A1', school: 'THPT Nguyễn Du' };

  // Qualifying Exam #1: 10 questions, 7 right, 3 wrong (2 in cuc-tri, 1 in tiem-can)
  const items = [
    ...Array.from({ length: 7 }, (_, i) => ({
      questionId: i + 1,
      type: 'mcq',
      archetypeId: 'g12-ung-dung-dao-ham/tinh-don-dieu',
      archetypeTitle: 'Tính đơn điệu của hàm số',
      lessonCode: 'g12-ung-dung-dao-ham',
      problemType: 'tinh-don-dieu',
      correct: true,
      points: 1,
      score: 1,
      answered: true,
    })),
    {
      questionId: 8,
      type: 'mcq',
      archetypeId: 'g12-ung-dung-dao-ham/cuc-tri',
      archetypeTitle: 'Cực trị của hàm số',
      lessonCode: 'g12-ung-dung-dao-ham',
      problemType: 'cuc-tri',
      correct: false,
      points: 1,
      score: 0,
      answered: true,
    },
    {
      questionId: 9,
      type: 'short',
      archetypeId: 'g12-ung-dung-dao-ham/cuc-tri',
      archetypeTitle: 'Cực trị của hàm số',
      lessonCode: 'g12-ung-dung-dao-ham',
      problemType: 'cuc-tri',
      correct: false,
      points: 1,
      score: 0,
      answered: true,
    },
    {
      questionId: 10,
      type: 'tf',
      archetypeId: 'g12-khao-sat-ham-so/tiem-can',
      archetypeTitle: 'Đường tiệm cận',
      lessonCode: 'g12-khao-sat-ham-so',
      problemType: 'tiem-can',
      correct: false,
      points: 1,
      score: 0.5, // partial TF (< 1.0) counts as imperfect!
      answered: true,
    },
  ];

  const afterExam = await engine.recordExamAttempt(learner, {
    attemptId: 'att_101',
    examKey: 'tpl_thpt_01',
    examName: 'Đề thi thử THPT QG số 1',
    score10: 7.5,
    durationSec: 1200,
    items,
  });

  assert.equal(afterExam.qualifying, true);
  assert.equal(afterExam.examPerfectionRate, 70);
  // 70% / 5 campaign baseline = 14.0% => still Tier 0!
  assert.equal(afterExam.snapshot.accountPerfectionRate, 14);
  assert.equal(afterExam.snapshot.grant.tier, 0);
  assert.equal(afterExam.snapshot.pendingWeaknesses.length, 2);

  const wCucTri = afterExam.snapshot.pendingWeaknesses.find((w) => w.archetypeId === 'g12-ung-dung-dao-ham/cuc-tri');
  const wTiemCan = afterExam.snapshot.pendingWeaknesses.find((w) => w.archetypeId === 'g12-khao-sat-ham-so/tiem-can');
  assert.equal(wCucTri.missedQuestionCount, 2);
  assert.equal(wTiemCan.missedQuestionCount, 1);

  // Solve 6 correct in cuc-tri, then 1 wrong (must preserve 6/10 and reset streak!), duplicate replay ignored, then 4 more correct -> 10/10!
  for (let i = 1; i <= 6; i++) {
    await engine.submitRemedialStep(learner.uid, wCucTri.weaknessId, { fingerprint: `fp_ct_${i}`, correct: true });
  }
  const midWrong = await engine.submitRemedialStep(learner.uid, wCucTri.weaknessId, { fingerprint: 'fp_ct_wrong', correct: false });
  assert.equal(midWrong.weakness.correctProgress, 6);
  assert.equal(midWrong.snapshot.currentAccuracyStreak, 0);
  assert.equal(midWrong.snapshot.bestAccuracyStreak, 7);

  // Duplicate fingerprint replay must not advance progress
  const dup = await engine.submitRemedialStep(learner.uid, wCucTri.weaknessId, { fingerprint: 'fp_ct_1', correct: true });
  assert.equal(dup.weakness.correctProgress, 6);

  let step10;
  for (let i = 7; i <= 10; i++) {
    step10 = await engine.submitRemedialStep(learner.uid, wCucTri.weaknessId, { fingerprint: `fp_ct_${i}`, correct: true });
  }
  assert.equal(step10.weakness.status, 'cleared');
  // 7 initial + 2 recovered = 9/10 = 90% Exam PR => 90 / 5 = 18.0% Account PR
  assert.equal(step10.examRecord.examPerfectionRate, 90);
  assert.equal(step10.snapshot.accountPerfectionRate, 18);

  // Clear second weakness (tiem-can, 10 correct) -> Exam #1 hits 100% Perfected Exam -> Account PR hits 20.0% -> UNLOCKS TIER 1!
  let finalClear;
  for (let i = 1; i <= 10; i++) {
    finalClear = await engine.submitRemedialStep(learner.uid, wTiemCan.weaknessId, { fingerprint: `fp_tc_${i}`, correct: true });
  }
  assert.equal(finalClear.examRecord.examPerfectionRate, 100);
  assert.equal(finalClear.examRecord.isPerfected, true);
  assert.equal(finalClear.snapshot.accountPerfectionRate, 20);
  assert.equal(finalClear.tierUp, true);
  assert.equal(finalClear.snapshot.grant.tier, 1);
  assert.equal(finalClear.snapshot.grant.sandboxUnlocked, true);
});

await test('PerfectionEngineModule climbs 20/40/60/80/100% across 5 exams and handles 6th unperfected exam dip & recovery', async () => {
  const storage = Core.createInMemoryProgressAdapter();
  const engine = Core.createPerfectionEngine({ storage, nowFn: () => 1700005000000 });
  const learner = { uid: 'stu_legend', name: 'Trần Bảo Ngọc', className: '12A2', school: 'THPT Nguyễn Du' };

  const makeFlawlessItems = () =>
    Array.from({ length: 10 }, (_, i) => ({
      questionId: i + 1,
      type: 'mcq',
      archetypeId: 'g12-nguyen-ham-tich-phan/tich-phan',
      archetypeTitle: 'Tích phân',
      lessonCode: 'g12-nguyen-ham-tich-phan',
      problemType: 'tich-phan',
      correct: true,
      points: 1,
      score: 1,
      answered: true,
    }));

  const expectedRates = [20, 40, 60, 80, 100];
  const expectedTiers = [1, 2, 3, 4, 5];

  for (let k = 0; k < 5; k++) {
    const res = await engine.recordExamAttempt(learner, {
      attemptId: `att_flawless_${k + 1}`,
      examKey: `tpl_official_${k + 1}`,
      examName: `Đề chuẩn số ${k + 1}`,
      score10: 10,
      durationSec: 900 - k * 30,
      items: makeFlawlessItems(),
    });
    assert.equal(res.snapshot.accountPerfectionRate, expectedRates[k]);
    assert.equal(res.snapshot.grant.tier, expectedTiers[k]);
  }

  // 6th exam with 6/10 (60%): (500 + 60) / 6 = 93.3% => dips from Tier 5 (100%) to Tier 4 (93.3%)
  const sixthItems = makeFlawlessItems().map((it, idx) =>
    idx >= 6 ? { ...it, correct: false, score: 0, archetypeId: 'g12-toa-do-khong-gian/vecto-toa-do-oxyz' } : it
  );
  const dip = await engine.recordExamAttempt(learner, {
    attemptId: 'att_6',
    examKey: 'tpl_official_6',
    examName: 'Đề chuẩn số 6',
    score10: 6,
    durationSec: 1100,
    items: sixthItems,
  });
  assert.equal(dip.snapshot.accountPerfectionRate, 93.3);
  assert.equal(dip.snapshot.grant.tier, 4);

  // Clear the single 10x weakness on Exam #6 -> back to 600 / 6 = 100% (Tier 5) with higher Perfection Score!
  const w6 = dip.snapshot.pendingWeaknesses[0];
  let rec;
  for (let i = 1; i <= 10; i++) {
    rec = await engine.submitRemedialStep(learner.uid, w6.weaknessId, { fingerprint: `oxyz_${i}`, correct: true });
  }
  assert.equal(rec.snapshot.accountPerfectionRate, 100);
  assert.equal(rec.snapshot.grant.tier, 5);
  assert.ok(rec.snapshot.perfectionScore > 6000);
});

// ---------------------------------------------------------------------------
// Seam 3: LeaderboardModule (Perfection, Activity, and Per-Exam High-Score Tabs)
// ---------------------------------------------------------------------------
await test('LeaderboardModule ranks Learners accurately across Perfection, Activity, and Exam High-Score tabs', async () => {
  const storage = Core.createInMemoryProgressAdapter();
  const engine = Core.createPerfectionEngine({ storage, nowFn: () => 1700010000000 });
  const boards = Core.createLeaderboardModule({ storage });

  const mkItems = (rightCount) =>
    Array.from({ length: 10 }, (_, i) => ({
      questionId: i + 1,
      type: 'mcq',
      archetypeId: 'g11-dao-ham/tinh-dao-ham',
      archetypeTitle: 'Tính đạo hàm',
      lessonCode: 'g11-dao-ham',
      problemType: 'tinh-dao-ham',
      correct: i < rightCount,
      points: 1,
      score: i < rightCount ? 1 : 0,
      answered: true,
    }));

  // Learner A: 2 flawless exams => 40% PR, 0 drills cleared, faster on exam_1 (600s, 10.0)
  await engine.recordExamAttempt(
    { uid: 'uA', name: 'Lê Hoàng A', className: '12A1', school: 'THPT Nguyễn Du' },
    { attemptId: 'a1', examKey: 'exam_1', examName: 'Đề 1', score10: 10, durationSec: 600, items: mkItems(10) }
  );
  await engine.recordExamAttempt(
    { uid: 'uA', name: 'Lê Hoàng A', className: '12A1', school: 'THPT Nguyễn Du' },
    { attemptId: 'a2', examKey: 'exam_2', examName: 'Đề 2', score10: 10, durationSec: 700, items: mkItems(10) }
  );

  // Learner B: 1 imperfect exam recovered via 10x drill + 2 more imperfect exams recovered => 3 exams + 3 drills cleared => 60% PR!
  for (let e = 1; e <= 3; e++) {
    const r = await engine.recordExamAttempt(
      { uid: 'uB', name: 'Phạm Thảo B', className: '12A2', school: 'THPT Nguyễn Du' },
      { attemptId: `b${e}`, examKey: `exam_${e}`, examName: `Đề ${e}`, score10: 9, durationSec: 500, items: mkItems(9) }
    );
    const w = r.snapshot.pendingWeaknesses[0];
    for (let k = 1; k <= 10; k++) {
      await engine.submitRemedialStep('uB', w.weaknessId, { fingerprint: `b_${e}_${k}`, correct: true });
    }
  }

  const pBoard = await boards.queryBoard({ tab: 'perfection', viewerId: 'uA' });
  assert.equal(pBoard.rows[0].uid, 'uB'); // 60% > 40%
  assert.equal(pBoard.rows[1].uid, 'uA');
  assert.equal(pBoard.viewerProgress.nextTierMinPct, 60); // uA is at 40% (Tier 2), next is 60%

  const aBoard = await boards.queryBoard({ tab: 'activity', viewerId: 'uB' });
  assert.equal(aBoard.rows[0].uid, 'uB'); // 3 exams + 3 drills > 2 exams + 0 drills
  assert.equal(aBoard.rows[0].remedialDrillsCleared, 3);

  const eBoard = await boards.queryBoard({ tab: 'exam_highscore', examKey: 'exam_1', viewerId: 'uA' });
  assert.equal(eBoard.rows[0].uid, 'uA'); // score 10.0 beats score 9.0 on exam_1
  assert.equal(eBoard.rows[0].isPerfected, true);
  assert.equal(eBoard.rows[1].uid, 'uB'); // score 9.0, ALSO isPerfected=true after 10x drill!
  assert.equal(eBoard.rows[1].isPerfected, true);
});

// ---------------------------------------------------------------------------
// Seam 4: RealmMapCodec & Tier-Gated Map Publishing / Visiting / Likes / Hall of Fame
// ---------------------------------------------------------------------------
await test('RealmMapRepositoryModule compresses chunk snapshots losslessly and enforces Tier 2/3/5 gates', async () => {
  const gate = Core.createPrivilegeGate();
  const realmStore = Core.createInMemoryRealmAdapter();
  const repo = Core.createRealmMapRepository({ storage: realmStore, gate });

  // Built-in Showcase Maps are always available for Tier 2+ Visit Mode even before any community publish
  const initialMaps = await repo.listVisitableMaps();
  assert.ok(initialMaps.length >= 3);

  // Codec round-trip with blocks + sanitized Signpost + Portal
  const rawSnapshot = {
    title: 'Pháo Đài Toán Học',
    theme: 'meadow',
    seed: 2026,
    blocks: [
      [30, 5, 30, 'stone'],
      [30, 6, 30, 'lantern'],
      [31, 5, 30, 'crystal'],
    ],
    signposts: [{ x: 30, y: 6, z: 31, text: '<b>Chào mừng</b> tới đảo Đạo Hàm!' }],
    portals: [{ x: 32, y: 5, z: 32, targetX: 28, targetY: 6, targetZ: 28, label: 'Cổng Đỉnh Tháp' }],
  };
  const code = Core.encodeMapSnapshot(rawSnapshot);
  assert.ok(code.startsWith('MTRM1.'));
  const decoded = Core.decodeMapSnapshot(code);
  assert.equal(decoded.title, 'Pháo Đài Toán Học');
  assert.equal(decoded.blocks.length, 3);
  assert.equal(decoded.signposts[0].text, 'Chào mừng tới đảo Đạo Hàm!'); // HTML tags stripped!
  assert.equal(decoded.portals[0].targetX, 28);

  // Tier 2 (50%) cannot publish map (requires Tier 3 = 60%), but CAN like a Showcase Map
  const g50 = gate.resolveGrant(50);
  await assert.rejects(() => repo.publishMap('u_t2', { title: 'Đảo Nhỏ', snapshotCode: code }, g50), /60%/);
  const likeRes = await repo.toggleMapLike('u_t2', initialMaps[0].mapId, g50);
  assert.equal(likeRes.liked, true);

  // Tier 3 (70%) CAN publish map
  const g70 = gate.resolveGrant(70);
  const pub = await repo.publishMap('u_t3', { ownerName: 'Kiến Trúc Sư An', title: 'Pháo Đài Toán Học', snapshotCode: code }, g70);
  assert.ok(pub.mapId);

  // Tier 4 (90%) cannot place Hall of Fame Monument (requires Tier 5 = 100%); Tier 5 (100%) CAN!
  const g90 = gate.resolveGrant(90);
  await assert.rejects(() => repo.placeHallOfFameMonument('u_t4', { ownerName: 'Bậc Thầy', inscription: 'Chinh phục 90%' }, g90), /100%/);
  const g100 = gate.resolveGrant(100);
  const mon = await repo.placeHallOfFameMonument('u_t5', { ownerName: 'Huyền Thoại Ngọc', inscription: '100% Hoàn Hảo!' }, g100);
  assert.equal(mon.ownerId, 'u_t5');
  const monuments = await repo.listHallOfFameMonuments();
  assert.ok(monuments.some((m) => m.ownerId === 'u_t5'));
});

console.log(failed ? `FAILED ${failed}/${passed + failed}` : `ALL PASSED (${passed} suites)`);
process.exit(failed ? 1 : 0);
