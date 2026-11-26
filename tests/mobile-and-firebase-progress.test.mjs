import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const FBProg = require('../js/firebaseProgressService.js');
const Core = require('../js/mt-study-core.js');
const MobileControls = require('../js/mobileControls.js');

// Helper: In-memory Storage mock (`localStorage`)
function createMockStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
  };
}

// Helper: Mock Window + Document lifecycle (`visibilitychange`, `pagehide`, `online`, `offline`)
function createMockWindow({ coarse = false, touchPoints = 0, online = true } = {}) {
  const winListeners = new Map();
  const docListeners = new Map();
  const doc = {
    visibilityState: 'visible',
    addEventListener(ev, fn) {
      if (!docListeners.has(ev)) docListeners.set(ev, []);
      docListeners.get(ev).push(fn);
    },
    emit(ev) {
      for (const fn of docListeners.get(ev) || []) fn();
    },
  };
  const win = {
    innerWidth: coarse ? 390 : 1280,
    innerHeight: coarse ? 844 : 800,
    navigator: { maxTouchPoints: touchPoints, onLine: online },
    document: doc,
    matchMedia(q) {
      if (q === '(pointer: coarse)') return { matches: coarse };
      return { matches: false };
    },
    addEventListener(ev, fn) {
      if (!winListeners.has(ev)) winListeners.set(ev, []);
      winListeners.get(ev).push(fn);
    },
    emit(ev) {
      for (const fn of winListeners.get(ev) || []) fn();
    },
  };
  return win;
}

// ---------------------------------------------------------------------------
// 1. Touch Hardware Detection & Default Mobile vs Desktop Progress Schema
// ---------------------------------------------------------------------------
{
  const mobWin = createMockWindow({ coarse: true, touchPoints: 5 });
  const deskWin = createMockWindow({ coarse: false, touchPoints: 0 });

  assert.equal(MobileControls.detectTouchHardware(mobWin), true);
  assert.equal(MobileControls.detectTouchHardware(deskWin), false);
  assert.equal(FBProg.detectDeviceType(mobWin), 'mobile');
  assert.equal(FBProg.detectDeviceType(deskWin), 'desktop');

  const mobDefault = FBProg.createDefaultProgress('u_mob', 'Học Sinh Mobile', 'mobile');
  assert.equal(mobDefault.meta.schemaVersion, 1);
  assert.equal(mobDefault.playerState.settings.autoJump, true, 'Mobile should enable Auto-Jump by default');
  assert.equal(mobDefault.playerState.settings.renderDistanceChunks, 4, 'Mobile should default to 4 chunks');
  assert.equal(mobDefault.playerState.settings.graphicsPreset, 'medium');

  const deskDefault = FBProg.createDefaultProgress('u_desk', 'Học Sinh PC', 'desktop');
  assert.equal(deskDefault.playerState.settings.autoJump, false);
  assert.equal(deskDefault.playerState.settings.renderDistanceChunks, 6);
  assert.equal(deskDefault.playerState.settings.graphicsPreset, 'high');

  assert.deepEqual(
    [0, 19.9, 20, 39.9, 40, 60, 80, 100].map(FBProg.privilegeMilestoneForRate),
    [0, 0, 20, 20, 40, 60, 80, 100]
  );
}

// ---------------------------------------------------------------------------
// 2. Auto-Migration from Legacy `localStorage` -> Firebase `users/{uid}/progress/main` + Cleanup
// ---------------------------------------------------------------------------
{
  const legacyStorage = createMockStorage({
    'mt_stu_progress_v2:guest_local': JSON.stringify({
      uid: 'guest_local',
      name: 'Nguyễn Minh Khôi',
      accountPerfectionRate: 45,
      perfectionScore: 480,
      qualifyingAttempts: 3,
      drillsCleared: 2,
      bestAccuracyStreak: 8,
      exams: {
        exam_de1: {
          examKey: 'exam_de1',
          examId: 101,
          examName: 'Đề thi thử Lớp 10',
          bestScore10: 8.5,
          fastestDurationSec: 420,
          gradableCount: 10,
          initialCorrectCount: 8,
          recoveredCount: 1,
          examPerfectionRate: 90,
          isPerfected: false,
          attemptsCount: 2,
        },
      },
      weaknesses: {
        'exam_de1::g10-ham-so-bac-hai': {
          weaknessId: 'exam_de1::g10-ham-so-bac-hai',
          examKey: 'exam_de1',
          examName: 'Đề thi thử Lớp 10',
          archetypeId: 'g10-ham-so-bac-hai/cuc-tri-parabol',
          archetypeTitle: 'Đỉnh & trục đối xứng Parabol',
          lessonCode: 'g10-ham-so-bac-hai',
          missedQuestionCount: 1,
          requiredCorrect: 10,
          correctProgress: 6,
          status: 'pending',
          seenFingerprints: ['fp1', 'fp2'],
        },
      },
    }),
    'mt_mc_campaign_v2:guest_local': JSON.stringify({
      currentDimension: 'nether',
      unlockedChapters: [1, 2],
      masteredTopics: ['g9-phuong-trinh-bac-hai'],
      shatteredCrystals: ['g12-nguyen-ham-tich-phan'],
      clearedGradeExams: [9],
      dragonDefeated: false,
      dimensionDeltasJson: JSON.stringify({
        overworld: { '12,9,12': 'oak_planks', '13,8,12': null },
        nether: { '20,10,20': 'glowstone' },
      }),
    }),
    'mt_world_input_prefs_v2': JSON.stringify({
      invertY: false,
      sensitivity: 1.35,
      firstPerson: false,
      muted: true,
    }),
  });

  const remoteCloud = new Map();
  let leaderboardSyncedCount = 0;
  const mockWin = createMockWindow({ coarse: true, touchPoints: 5 });

  const svc = FBProg.createProgressService({
    window: mockWin,
    localStorage: legacyStorage,
    now: () => 1700000000000,
    debounceMs: 50,
    backend: {
      isOnline: () => true,
      ensureUid: async (uid, name) => ({ uid: uid || 'uid_khoi', displayName: name || 'Minh Khôi' }),
      readRemote: async (uid) => remoteCloud.get(`users/${uid}/progress/main`) || null,
      writeRemote: async (uid, doc, syncLb) => {
        remoteCloud.set(`users/${uid}/progress/main`, JSON.parse(JSON.stringify(doc)));
        if (syncLb) leaderboardSyncedCount++;
        return doc;
      },
    },
  });

  const loaded = await svc.ensureLoaded('uid_khoi', 'Nguyễn Minh Khôi');
  assert.equal(loaded.uid, 'uid_khoi');
  assert.equal(loaded.story.currentDimension, 'nether');
  assert.deepEqual(loaded.story.unlockedChapters, [1, 2]);
  assert.equal(loaded.story.unlockedPortals.nether, true);
  assert.equal(loaded.mathProgress.perfectionRate, 45);
  assert.equal(loaded.playerState.privilegeTier, 40);
  assert.equal(loaded.playerState.settings.sensitivity, 1.35);
  assert.equal(loaded.playerState.settings.firstPerson, false);
  assert.equal(loaded.worldEdits.overworld['12,9,12'], 'oak_planks');
  assert.equal(loaded.worldEdits.overworld['13,8,12'], 0);
  assert.equal(loaded.worldEdits.nether['20,10,20'], 'glowstone');
  assert.equal(loaded.mathProgress.retryQueues['exam_de1::g10-ham-so-bac-hai'].completed, 6);
  assert.equal(loaded.mathProgress.retryQueues['exam_de1::g10-ham-so-bac-hai'].target, 10);

  // Verify migrated to remote Firestore AND legacy localStorage keys were cleaned up!
  assert.ok(remoteCloud.has('users/uid_khoi/progress/main'), 'Migrated doc must be written to Firebase');
  assert.equal(leaderboardSyncedCount, 1);
  assert.equal(legacyStorage.getItem('mt_stu_progress_v2:guest_local'), null, 'Legacy math key must be deleted');
  assert.equal(legacyStorage.getItem('mt_mc_campaign_v2:guest_local'), null, 'Legacy campaign key must be deleted');
  assert.equal(legacyStorage.getItem('mt_world_input_prefs_v2'), null, 'Legacy prefs key must be deleted');
  assert.ok(legacyStorage.getItem('mt_fb_migrated_v1:uid_khoi'), 'Migration flag must be recorded');
}

// ---------------------------------------------------------------------------
// 3. Strict Delta-Only `worldEdits` + `visibilitychange` (`hidden`) Immediate Flush
// ---------------------------------------------------------------------------
{
  const remoteCloud = new Map();
  let writeCalls = 0;
  let nowTs = 2000;
  const mockWin = createMockWindow({ coarse: true, touchPoints: 5 });

  const svc = FBProg.createProgressService({
    window: mockWin,
    localStorage: createMockStorage(),
    now: () => ++nowTs,
    debounceMs: 10000, // Long debounce so we prove `visibilitychange` flushes immediately without waiting!
    backend: {
      isOnline: () => true,
      ensureUid: async () => ({ uid: 'uid_builder', displayName: 'Kiến Trúc Sư' }),
      readRemote: async (uid) => remoteCloud.get(uid) || null,
      writeRemote: async (uid, doc) => {
        writeCalls++;
        remoteCloud.set(uid, JSON.parse(JSON.stringify(doc)));
        return doc;
      },
    },
  });

  await svc.ensureLoaded();
  const writesAfterInit = writeCalls;

  // Place custom block over air (`baseBlock = null`) -> stored
  svc.setBlockDeltaInMemory('overworld', 25, 11, 25, 'diamond_block', null);
  // Break original terrain (`newBlock = null`, `baseBlock = 'grass_block'`) -> stored as `0`
  svc.setBlockDeltaInMemory('overworld', 26, 8, 25, null, 'grass_block');
  // Restore original terrain (`newBlock = 'grass_block'`, `baseBlock = 'grass_block'`) -> deleted from delta!
  svc.setBlockDeltaInMemory('overworld', 27, 8, 25, null, 'stone');
  svc.setBlockDeltaInMemory('overworld', 27, 8, 25, 'stone', 'stone');

  // Update player pose in memory (debounced)
  svc.updatePlayerPoseDebounced({
    position: { x: 25.456, y: 12.02, z: 25.789 },
    rotation: { yaw: 1.2345, pitch: -0.25 },
    selectedHotbarSlot: 4,
  });

  assert.equal(writeCalls, writesAfterInit, 'Debounced edits must not spam Firestore on every block tap');

  // Simulate user switching app on phone (`visibilityState = 'hidden'`) -> must flush immediately!
  mockWin.document.visibilityState = 'hidden';
  mockWin.document.emit('visibilitychange');
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(writeCalls, writesAfterInit + 1, 'visibilitychange -> hidden must immediately flush pending progress');
  const saved = remoteCloud.get('uid_builder');
  assert.equal(saved.worldEdits.overworld['25,11,25'], 'diamond_block');
  assert.equal(saved.worldEdits.overworld['26,8,25'], 0);
  assert.equal('27,8,25' in saved.worldEdits.overworld, false, 'Restored base block must be omitted from delta');
  assert.deepEqual(saved.playerState.position, { x: 25.46, y: 12.02, z: 25.79 });
  assert.equal(saved.playerState.selectedHotbarSlot, 4);
}

// ---------------------------------------------------------------------------
// 4. Multi-Device `clientUpdatedAt` Conflict Guard + `MTStudyCore` 10x Remedial Sync
// ---------------------------------------------------------------------------
{
  const remoteCloud = new Map();
  let clock = 1000;
  const svc = FBProg.createProgressService({
    window: createMockWindow({ coarse: false }),
    localStorage: createMockStorage(),
    now: () => clock,
    debounceMs: 20,
    backend: {
      isOnline: () => true,
      ensureUid: async () => ({ uid: 'uid_sync', displayName: 'Thảo Vy' }),
      readRemote: async (uid) => remoteCloud.get(uid) || null,
      writeRemote: async (uid, doc) => {
        remoteCloud.set(uid, JSON.parse(JSON.stringify(doc)));
        return doc;
      },
    },
  });

  await svc.ensureLoaded();
  svc.setBlockDeltaInMemory('overworld', 10, 10, 10, 'bookshelf', null);

  // Simulate another device (e.g. phone) saving newer math progress (`clientUpdatedAt = 9000`, `perfectionRate = 80`)
  const newerPhoneDoc = FBProg.createDefaultProgress('uid_sync', 'Thảo Vy', 'mobile');
  newerPhoneDoc.meta.clientUpdatedAt = 9000;
  newerPhoneDoc.mathProgress.perfectionRate = 80;
  newerPhoneDoc.worldEdits.overworld['40,10,40'] = 'emerald_block';
  remoteCloud.set('uid_sync', newerPhoneDoc);

  clock = 2000; // Older local timestamp than phone's 9000!
  const merged = await svc.flushNow(false);

  assert.equal(merged.mathProgress.perfectionRate, 80, 'Conflict guard must NOT overwrite newer phone perfectionRate');
  assert.equal(merged.worldEdits.overworld['40,10,40'], 'emerald_block', 'Must preserve phone worldEdits');
  assert.equal(merged.worldEdits.overworld['10,10,10'], 'bookshelf', 'Must merge local worldEdits cleanly');

  // Verify `MTStudyCore` 10x Remedial Mastery Engine round-trips cleanly with `FBProg`
  const adapter = {
    async getLearnerRecord(uid) {
      const d = await svc.ensureLoaded(uid);
      return FBProg.progressToLearnerRecord(d);
    },
    async saveLearnerRecord(uid, rec) {
      await svc.updateAndSyncImmediate((d) => {
        FBProg.applyLearnerRecordToProgress(d, rec);
      });
      return rec;
    },
    async listAllLearnerRecords() {
      return [FBProg.progressToLearnerRecord(svc.getCached())];
    },
  };
  const engine = Core.createPerfectionEngine({ storage: adapter });
  const attemptRes = await engine.recordExamAttempt(
    { uid: 'uid_sync', name: 'Thảo Vy' },
    {
      attemptId: 'att_1',
      examKey: 'exam_g12_1',
      examName: 'Đề Minh Họa THPTQG',
      score10: 9,
      durationSec: 500,
      items: [
        ...Array.from({ length: 9 }, (_, i) => ({
          questionId: `q_${i}`,
          archetypeId: 'g12-khao-sat-ham-so/cuc-tri',
          archetypeTitle: 'Cực trị hàm số',
          correct: true,
        })),
        {
          questionId: 'q_miss',
          archetypeId: 'g12-logarit/phuong-trinh-mu-log',
          archetypeTitle: 'Phương trình mũ & logarit',
          correct: false,
        },
      ],
    }
  );
  assert.equal(attemptRes.snapshot.pendingWeaknesses.length, 1);
  const wId = attemptRes.snapshot.pendingWeaknesses[0].weaknessId;
  assert.equal(remoteCloud.get('uid_sync').mathProgress.retryQueues[wId].completed, 0);

  for (let step = 1; step <= 10; step++) {
    await engine.submitRemedialStep('uid_sync', wId, { fingerprint: `fp_${step}`, correct: true });
  }
  const finalCloud = remoteCloud.get('uid_sync');
  assert.equal(finalCloud.mathProgress.retryQueues[wId].completed, 10);
  assert.equal(finalCloud.mathProgress.retryQueues[wId].mastered, true);
  assert.equal(finalCloud.mathProgress.completedExams.exam_g12_1.isPerfected, true);
}

console.log('ALL PASSED (Bedrock PE Touch Hardware + Unified Firebase Progress Service + Auto-Migration + Delta Sync)');
