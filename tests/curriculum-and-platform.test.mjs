import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Core = require('../js/mt-study-core.js');
const Curriculum = require('../js/mt-curriculum.js');

// Load sql.js + seed.db + verified generators (gen-nguyendu, dc-data, gen-dccuong, static-backend) in Node VM
const rootDir = process.cwd();
const initSqlJs = require(path.join(rootDir, 'vendor/sqljs/sql-wasm.js'));
const SQL = await initSqlJs({
  locateFile: (f) => path.join(rootDir, 'vendor/sqljs', f),
});

globalThis.window = globalThis;
globalThis.self = globalThis;

for (const rel of [
  'js/mathexpr.js',
  'js/graph-analyze.js',
  'js/gen-nguyendu.js',
  'js/gen-graph-family.js',
  'js/dc-data.js',
  'js/gen-dccuong.js',
  'js/static-backend.js',
]) {
  const code = fs.readFileSync(path.join(rootDir, rel), 'utf8');
  vm.runInThisContext(code, { filename: rel });
}

const seedBytes = new Uint8Array(fs.readFileSync(path.join(rootDir, 'seed.db')));
globalThis.MT_CUR = { email: 'hocsinh@nguyendu.edu.vn', name: 'Nguyễn Thảo Vy', role: 'student' };
const backend = globalThis.MTStatic.create(SQL, seedBytes, {});
const curMod = Curriculum.createFromStaticBackend(backend);

// 1. Verify archetypes catalog covers all curriculum lessons + Nguyễn Du School Outline
const archetypes = curMod.listArchetypes();
assert.ok(archetypes.length >= 34, `Expected >= 34 archetypes, got ${archetypes.length}`);

// 2. Compose a real Mock Exam via backend, submit partial wrong answers, extract PendingWeaknesses,
//    then generate 10 non-repeating verified Remedial Drill questions for each weakness and clear to 100%!
const created = await backend.request('POST', '/api/exams', {
  config: {
    name: 'Đề kiểm tra Đạo hàm & Hàm số',
    purpose: 'practice',
    grade: 12,
    lessons: ['g12-ung-dung-dao-ham', 'g12-khao-sat-ham-so'],
    count: { mcq: 8, tf: 1, short: 1, essay: 0 },
    levelMix: { 1: 0.4, 2: 0.4, 3: 0.2, 4: 0 },
    durationMin: 30,
    mode: 'practice',
    sourcePref: 'generate',
  },
});
assert.equal(created.status, 200, JSON.stringify(created.json));
const examId = created.json.id;

const started = await backend.request('POST', `/api/exams/${examId}/attempts`, { mode: 'practice' });
assert.equal(started.status, 200, JSON.stringify(started.json));
const attemptId = started.json.attempt.id;
const attemptData = (await backend.request('GET', `/api/attempts/${attemptId}`)).json;
assert.equal(attemptData.items.length, 10);

// Answer first 6 right using ground-truth DB answers, leave last 4 wrong/blank
for (let i = 0; i < 6; i++) {
  const qid = attemptData.items[i].question.id;
  const reveal = backend.internals.bank.getReveal(backend.db, qid);
  let ans = null;
  if (attemptData.items[i].question.type === 'mcq') ans = { choice: reveal.correct };
  else if (attemptData.items[i].question.type === 'tf') ans = { values: reveal.statements.map((s) => s.truth) };
  else if (attemptData.items[i].question.type === 'short') ans = { text: String(reveal.answerDisplay || reveal.answer) };
  await backend.request('PUT', `/api/attempts/${attemptId}/answer`, { questionId: qid, answer: ans, flagged: false });
}
// Put wrong answers on remaining 4 so answered >= 50%
for (let i = 6; i < 10; i++) {
  const q = attemptData.items[i].question;
  const wrongAns =
    q.type === 'mcq'
      ? { choice: 0 }
      : q.type === 'tf'
        ? { values: [false, false, false, false] }
        : { text: '-999999' };
  await backend.request('PUT', `/api/attempts/${attemptId}/answer`, { questionId: q.id, answer: wrongAns, flagged: false });
}

await backend.request('POST', `/api/attempts/${attemptId}/submit`, {});
const result = (await backend.request('GET', `/api/attempts/${attemptId}/result`)).json;
assert.ok(result.wrongQuestionIds.length >= 1, 'Should have at least 1 wrong question');

const engine = Core.createPerfectionEngine({ storage: Core.createInMemoryProgressAdapter() });
const mappedItems = curMod.mapGradedRowsToArchetypeItems(result.rows);
const rec = await engine.recordExamAttempt(
  { uid: 'stu_vy', name: 'Nguyễn Thảo Vy', className: '12A1', school: 'THPT Nguyễn Du' },
  {
    attemptId: String(attemptId),
    examKey: `exam_${examId}`,
    examName: result.exam.name,
    score10: result.attempt.score10,
    durationSec: 600,
    items: mappedItems,
  }
);

assert.equal(rec.qualifying, true);
assert.ok(rec.examPerfectionRate < 100);
assert.ok(rec.snapshot.pendingWeaknesses.length >= 1);

// For EVERY Pending Weakness, generate 10 fresh non-repeating questions and solve them with verified reveals!
for (const w of rec.snapshot.pendingWeaknesses) {
  const batch = curMod.generateRemedialBatch(w.archetypeId, 10, [], 12345);
  assert.equal(batch.length, 10);
  const uniqueFps = new Set(batch.map((q) => q.fingerprint));
  assert.equal(uniqueFps.size, 10, `All 10 remedial questions for ${w.archetypeId} must be unique`);

  for (const q of batch) {
    const rev = backend.internals.bank.getReveal(backend.db, q.id);
    const correctAns =
      q.type === 'mcq'
        ? { choice: rev.correct }
        : q.type === 'tf'
          ? { values: rev.statements.map((s) => s.truth) }
          : { text: String(rev.answerDisplay ?? rev.answer) };
    const graded = curMod.gradeQuestionAnswer(q.id, correctAns);
    assert.equal(graded.correct, true, `Generated question ${q.id} (${q.type}) must grade true with its verified reveal`);
    await engine.submitRemedialStep('stu_vy', w.weaknessId, {
      fingerprint: q.fingerprint,
      correct: graded.correct,
    });
  }
}

const finalSnap = await engine.getMasterySnapshot('stu_vy');
assert.equal(finalSnap.pendingWeaknesses.length, 0);
assert.equal(finalSnap.exams[0].examPerfectionRate, 100);
assert.equal(finalSnap.exams[0].isPerfected, true);
assert.equal(finalSnap.accountPerfectionRate, 20);
assert.equal(finalSnap.grant.tier, 1);

// Also test School Outline 'g12-ung-dung-dao-ham/de-cuong' fallback produces 10 non-repeating questions cleanly
const dcBatch = curMod.generateRemedialBatch('g12-ung-dung-dao-ham/de-cuong', 10, [], 777);
assert.equal(new Set(dcBatch.map((q) => q.fingerprint)).size, 10);

console.log('ALL PASSED (Curriculum + Real SQLite Exam -> 10x Remedial -> 100% Exam Perfection)');
