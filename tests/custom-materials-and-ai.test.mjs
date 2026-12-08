import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootDir = process.cwd();

const Materials = require('../js/mt-custom-materials.js');
const Core = require('../js/mt-study-core.js');

// ---------------------------------------------------------------------------
// Seam 1: Parsing Vietnamese Outlines, Complete Exams (THPT 2025 Parts I/II/III),
//         and Attached / Custom Matrices with KaTeX Preservation
// ---------------------------------------------------------------------------
{
  const rawExamText = `
ĐỀ ÔN TẬP CHƯƠNG I — ỨNG DỤNG ĐẠO HÀM
Thời gian làm bài: 45 phút

PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.
Câu 1. [NB] Cho hàm số $y = x^3 - 3x + 2$. Giá trị cực đại của hàm số bằng:
A. $0$
*B. $4$
C. $2$
D. $-2$
Lời giải: Ta có $y' = 3x^2 - 3 = 0 \\iff x = \\pm 1$. Tại $x = -1$, $y_{CĐ} = 4$.

Câu 2. [TH] Đường tiệm cận ngang của đồ thị hàm số $y = \\dfrac{2x - 1}{x + 3}$ là:
A. $x = -3$   B. $y = -3$   C. $y = 2$   D. $y = -\\dfrac{1}{3}$

PHẦN II. Câu trắc nghiệm đúng sai.
Câu 1. [VD] Cho hàm số $f(x) = x^3 - 3x^2 + 4$.
a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6x$.
b) Hàm số đồng biến trên khoảng $(0; 2)$.
c) Điểm cực tiểu của đồ thị hàm số là $(2; 0)$.
d) Giá trị lớn nhất của hàm số trên đoạn $[0; 3]$ bằng $5$.
Đáp án: Đ-S-Đ-S
Lời giải: Xét $f'(x) = 3x(x-2)$, đổi dấu qua $0$ và $2$; trên $[0;3]$ có $f(0)=4, f(2)=0, f(3)=4$.

PHẦN III. Câu trắc nghiệm trả lời ngắn.
Câu 1. [VDC] Một vật chuyển động theo quy luật $s(t) = -t^3 + 6t^2 + 9t$ (mét). Vận tốc lớn nhất của vật bằng bao nhiêu m/s?
Đáp án: 21
Lời giải: $v(t) = s'(t) = -3t^2 + 12t + 9 = -3(t-2)^2 + 21 \\le 21$.

BẢNG ĐÁP ÁN PHẦN I:
1.B 2.C
`;

  const parsed = Materials.parseExamOrOutlineText(rawExamText, {
    defaultGrade: 12,
    kind: 'exam',
  });

  assert.equal(parsed.durationMin, 45);
  assert.equal(parsed.questions.length, 4, 'Should parse 2 MCQ + 1 TF + 1 Short Answer');

  const q1 = parsed.questions[0];
  assert.equal(q1.type, 'mcq');
  assert.equal(q1.level, 1);
  assert.equal(q1.correct, 1, 'Starred option *B must resolve to index 1');
  assert.equal(q1.options.length, 4);
  assert.ok(q1.stem.includes('$y = x^3 - 3x + 2$'), 'KaTeX formula in stem must be preserved');

  const q2 = parsed.questions[1];
  assert.equal(q2.type, 'mcq');
  assert.equal(q2.level, 2);
  assert.equal(q2.correct, 2, 'Trailing answer table 2.C must resolve to index 2');
  assert.equal(q2.lessonCode, 'g12-khao-sat-ham-so', 'Asymptote question should infer khảo sát hàm số topic');

  const q3 = parsed.questions[2];
  assert.equal(q3.type, 'tf');
  assert.equal(q3.level, 3);
  assert.equal(q3.statements.length, 4);
  assert.deepEqual(
    q3.statements.map((s) => s.truth),
    [true, false, true, false],
    'Đ-S-Đ-S must map to [true, false, true, false]'
  );

  const q4 = parsed.questions[3];
  assert.equal(q4.type, 'short');
  assert.equal(q4.level, 4);
  assert.equal(q4.answer, '21');

  const validation = Materials.validateQuestionPool(parsed.questions);
  assert.equal(validation.ok, true, JSON.stringify(validation.errors));

  // Verify `validateUserQuestion` also catches broken KaTeX inside `solution[].md`
  const brokenSol = Materials.validateUserQuestion({
    ...q1,
    solution: [{ title: 'Giải', md: 'Ta có $\\frac{1}{2 x = 0$' }],
  });
  assert.equal(brokenSol.ok, false, 'Unbalanced KaTeX brace inside solution must fail validation');

  // Verify `parseMatrixFromText` parses pipe/TSV attached matrix tables
  const parsedMat = Materials.parseMatrixFromText(
    'Thời gian: 60 phút\nỨng dụng đạo hàm | Phần I | 4 | 2 | 0 | 0 | 0.25\nKhảo sát hàm số | Phần II | 0 | 1 | 1 | 0 | 1.0\nTối ưu thực tế | Phần III | 0 | 0 | 1 | 1 | 0.5'
  );
  const parsedMatSum = Materials.computeMatrixSummary(parsedMat);
  assert.equal(parsedMat.durationMin, 60);
  assert.equal(parsedMatSum.totalQuestions, 10);
  assert.equal(parsedMatSum.totalPoints, 4.5);
}

// ---------------------------------------------------------------------------
// Seam 2: Custom Matrix Normalization, Live Totals & Exact Outline -> Exam Assembly
// ---------------------------------------------------------------------------
{
  const customMatrix = Materials.normalizeMatrix({
    title: 'Ma trận kiểm tra 15 câu chuẩn 2025',
    durationMin: 45,
    rows: [
      { topic: 'Ứng dụng đạo hàm', lessonCode: 'g12-ung-dung-dao-ham', format: 'mcq', counts: { 1: 2, 2: 2, 3: 0, 4: 0 }, pointsEach: 0.5 },
      { topic: 'Khảo sát hàm số', lessonCode: 'g12-khao-sat-ham-so', format: 'mcq', counts: { 1: 1, 2: 1, 3: 0, 4: 0 }, pointsEach: 0.5 },
      { topic: 'Ứng dụng đạo hàm', lessonCode: 'g12-ung-dung-dao-ham', format: 'tf', counts: { 1: 0, 2: 1, 3: 1, 4: 0 }, pointsEach: 2.0 },
      { topic: 'Bài toán thực tế tối ưu', lessonCode: 'g12-ung-dung-dao-ham', format: 'short', counts: { 1: 0, 2: 0, 3: 1, 4: 1 }, pointsEach: 1.5 },
    ],
  });

  const summary = Materials.computeMatrixSummary(customMatrix);
  assert.equal(summary.totalQuestions, 10);
  assert.equal(summary.totalPoints, 10);
  assert.deepEqual(summary.byFormat, { mcq: 6, tf: 2, short: 2 });
  assert.deepEqual(summary.byLevel, { 1: 3, 2: 4, 3: 2, 4: 1 });
  assert.deepEqual(summary.levelPct, { 1: 30, 2: 40, 3: 20, 4: 10 });

  // Build an Outline pool with 20 distinct questions covering those exact slots
  const pool = [];
  for (let i = 1; i <= 4; i++) {
    pool.push({
      id: `ow_mcq_dh_l1_${i}`,
      type: 'mcq',
      level: 1,
      lessonCode: 'g12-ung-dung-dao-ham',
      topic: 'Ứng dụng đạo hàm',
      stem: `Cho hàm số $y = x^3 - ${3 * i}x$. Đạo hàm $y'$ tại $x=0$ bằng:`,
      options: [`$-${3 * i}$`, `$${3 * i}$`, `$0$`, `$1$`],
      correct: 0,
      solution: [{ title: 'Tính đạo hàm', md: `$y'(0) = -${3 * i}$.` }],
    });
    pool.push({
      id: `ow_mcq_dh_l2_${i}`,
      type: 'mcq',
      level: 2,
      lessonCode: 'g12-ung-dung-dao-ham',
      topic: 'Ứng dụng đạo hàm',
      stem: `Số điểm cực trị của hàm số $y = x^3 - ${3 * i}x^2 + 1$ là:`,
      options: [`$0$`, `$1$`, `$2$`, `$3$`],
      correct: 2,
      solution: [{ title: 'Xét nghiệm đạo hàm', md: `$y' = 3x(x - ${2 * i})$ có 2 nghiệm đơn.` }],
    });
  }
  for (let i = 1; i <= 2; i++) {
    pool.push({
      id: `ow_mcq_ks_l${i}`,
      type: 'mcq',
      level: i,
      lessonCode: 'g12-khao-sat-ham-so',
      topic: 'Khảo sát hàm số',
      stem: `Tiệm cận đứng của đồ thị hàm số $y = \\dfrac{x+1}{x-${i + 1}}$ là:`,
      options: [`$x=${i + 1}$`, `$x=-${i + 1}$`, `$y=1$`, `$y=-1$`],
      correct: 0,
      solution: [{ title: 'Tiệm cận đứng', md: `Nghiệm mẫu số $x=${i + 1}$.` }],
    });
  }
  for (const lv of [2, 3]) {
    pool.push({
      id: `ow_tf_dh_l${lv}`,
      type: 'tf',
      level: lv,
      lessonCode: 'g12-ung-dung-dao-ham',
      topic: 'Ứng dụng đạo hàm',
      stem: `Xét hàm số $f(x) = x^2 - ${2 * lv}x + 1$ trên $\\mathbb{R}$.`,
      statements: [
        { text: `$f'(x) = 2x - ${2 * lv}$.`, truth: true, explain: 'Đạo hàm bậc hai.' },
        { text: `Hàm số đạt cực tiểu tại $x = ${lv}$.`, truth: true, explain: 'Hệ số $a=1>0$.' },
        { text: `Hàm số nghịch biến trên $(${lv}; +\\infty)$.`, truth: false, explain: '$f\'(x) > 0$ khi $x > ' + lv + '$.' },
        { text: `$f(0) = 1$.`, truth: true, explain: 'Thay $x=0$.' },
      ],
      solution: [{ title: 'Phân tích từng mệnh đề', md: 'Áp dụng quy tắc xét dấu đạo hàm.' }],
    });
  }
  for (const lv of [3, 4]) {
    pool.push({
      id: `ow_short_dh_l${lv}`,
      type: 'short',
      level: lv,
      lessonCode: 'g12-ung-dung-dao-ham',
      topic: 'Bài toán thực tế tối ưu',
      stem: `Tìm giá trị lớn nhất của biểu thức $P = -x^2 + ${2 * lv}x$ trên $\\mathbb{R}$.`,
      answer: String(lv * lv),
      solution: [{ title: 'Hoàn bình phương', md: `$P = -(x-${lv})^2 + ${lv * lv} \\le ${lv * lv}$.` }],
    });
  }

  const outlineDoc = Materials.createOutlineDocument({
    ownerId: 'uid_teacher_1',
    ownerName: 'Cô Lan',
    title: 'Đề cương Chương 1 Lớp 12',
    grade: 12,
    questions: pool,
    matrix: customMatrix,
  });

  const assembled = Materials.assembleExamFromOutline(outlineDoc, customMatrix, { seed: 2026 });
  assert.equal(assembled.sourceType, 'assembled_from_outline');
  assert.equal(assembled.parentOutlineId, outlineDoc.id);
  assert.equal(assembled.questions.length, 10);
  assert.equal(assembled.maxScore, 10);
  assert.equal(assembled.shortfalls.length, 0);
  assert.equal(assembled.questions.filter((q) => q.type === 'mcq').length, 6);
  assert.equal(assembled.questions.filter((q) => q.type === 'tf').length, 2);
  assert.equal(assembled.questions.filter((q) => q.type === 'short').length, 2);
}

// ---------------------------------------------------------------------------
// Seam 3: AI Exam Generation with Strict Validation & Bounded Auto-Repair
// ---------------------------------------------------------------------------
{
  const smallMatrix = Materials.normalizeMatrix({
    title: 'Ma trận mini AI',
    durationMin: 20,
    rows: [
      { topic: 'Cực trị hàm số', lessonCode: 'g12-ung-dung-dao-ham', format: 'mcq', counts: { 1: 1, 2: 0, 3: 0, 4: 0 }, pointsEach: 2 },
      { topic: 'Bảng biến thiên', lessonCode: 'g12-khao-sat-ham-so', format: 'tf', counts: { 1: 0, 2: 1, 3: 0, 4: 0 }, pointsEach: 4 },
      { topic: 'Tối ưu thực tế', lessonCode: 'g12-ung-dung-dao-ham', format: 'short', counts: { 1: 0, 2: 0, 3: 1, 4: 0 }, pointsEach: 4 },
    ],
  });

  let callCount = 0;
  const stepLog = [];
  // First AI call returns malformed output (only 3 options on MCQ + broken KaTeX brace + non-numeric short answer)
  // Second AI call (bounded repair) returns valid, clean THPT 2025 JSON!
  const mockAiCaller = async ({ messages }) => {
    callCount++;
    if (callCount === 1) {
      return {
        model: 'gemini-flash-test',
        text: JSON.stringify({
          questions: [
            {
              type: 'mcq',
              level: 1,
              lessonCode: 'g12-ung-dung-dao-ham',
              stem: 'Cho hàm số $y = \\frac{1}{2 x^2$. Đạo hàm là:', // Broken KaTeX brace + only 3 options!
              options: ['$x$', '$2x$', '$3x$'],
              correct: 0,
              solution: [{ title: 'Giải', md: 'Tính đạo hàm.' }],
            },
          ],
        }),
      };
    }
    // Verify the repair prompt explicitly cites the validation errors
    const lastMsg = messages[messages.length - 1].content;
    assert.ok(lastMsg.includes('SỬA LỖI'), 'Repair prompt must ask AI to fix specific schema/KaTeX errors');
    return {
      model: 'gemini-flash-test',
      text: '```json\n' + JSON.stringify({
        questions: [
          {
            type: 'mcq',
            level: 1,
            lessonCode: 'g12-ung-dung-dao-ham',
            topic: 'Cực trị hàm số',
            stem: 'Cho hàm số $y = x^3 - 3x + 1$. Số điểm cực trị của hàm số là:',
            options: ['$0$', '$1$', '$2$', '$3$'],
            correct: 2,
            solution: [{ title: 'Tính đạo hàm', md: '$y\' = 3x^2 - 3 = 0 \\iff x = \\pm 1$ (2 nghiệm đơn).' }],
            checks: [{ expr: '3*(1)^2 - 3', expect: 0, tol: 1e-6 }],
          },
          {
            type: 'tf',
            level: 2,
            lessonCode: 'g12-khao-sat-ham-so',
            topic: 'Bảng biến thiên',
            stem: 'Cho hàm số $y = \\dfrac{x - 1}{x + 1}$ có đồ thị $(C)$.',
            statements: [
              { text: 'Tập xác định của hàm số là $D = \\mathbb{R} \\setminus \\{-1\\}$.', truth: true, explain: 'Mẫu số $x+1 \\ne 0$.' },
              { text: 'Đạo hàm $y\' = \\dfrac{2}{(x+1)^2} > 0, \\forall x \\ne -1$.', truth: true, explain: 'Quy tắc đạo hàm phân thức bậc nhất.' },
              { text: 'Đồ thị $(C)$ có tiệm cận ngang $y = -1$.', truth: false, explain: '$\\lim_{x \\to \\pm\\infty} y = 1$, nên TCN là $y = 1$.' },
              { text: 'Đồ thị $(C)$ cắt trục tung tại điểm $(0; -1)$.', truth: true, explain: 'Thay $x = 0 \\Rightarrow y = -1$.' },
            ],
            solution: [{ title: 'Khảo sát phân thức', md: 'Kiểm tra TXĐ, đạo hàm, tiệm cận và giao điểm.' }],
          },
          {
            type: 'short',
            level: 3,
            lessonCode: 'g12-ung-dung-dao-ham',
            topic: 'Tối ưu thực tế',
            stem: 'Một mảnh vườn hình chữ nhật có chu vi $40$ m. Diện tích lớn nhất của mảnh vườn bằng bao nhiêu $\\text{m}^2$?',
            answer: '100',
            solution: [{ title: 'Bất đẳng thức / Đạo hàm', md: 'Nửa chu vi $20$ m; $S(x) = x(20-x) \\le 100$ khi $x = 10$.' }],
            checks: [{ expr: '10 * (20 - 10)', expect: 100, tol: 1e-6 }],
          },
        ],
      }) + '\n```',
    };
  };

  const aiExam = await Materials.generateExamWithAI({
    ownerId: 'uid_stu_1',
    ownerName: 'Minh Anh',
    title: 'Đề AI tạo mới số 1',
    matrix: smallMatrix,
    aiCaller: mockAiCaller,
    maxRepairs: 2,
    onStep: (st) => stepLog.push(st.step),
  });

  assert.equal(callCount, 2, 'Should perform 1 automatic repair retry and succeed on attempt 2');
  assert.equal(aiExam.sourceType, 'ai_generated');
  assert.equal(aiExam.questions.length, 3);
  assert.equal(aiExam.maxScore, 10);
  assert.equal(aiExam.repairedAttempts, 1);
  assert.ok(stepLog.length >= 3);

  // Verify bounded repair exhaustion throws clear Vietnamese error with `validationErrors`
  await assert.rejects(
    () =>
      Materials.generateExamWithAI({
        ownerId: 'uid_stu_1',
        title: 'Đề lỗi',
        matrix: smallMatrix,
        maxRepairs: 1,
        aiCaller: async () => ({ model: 'bad-ai', text: '{"questions":[{"type":"mcq","stem":"$x","options":["1"],"correct":0}]}' }),
      }),
    (err) => err.message.includes('AI chưa tạo được đề đạt chuẩn') && Array.isArray(err.validationErrors)
  );
}

// ---------------------------------------------------------------------------
// Seam 4: Firestore >1MB Chunking Safety & Reassembly
// ---------------------------------------------------------------------------
{
  const bigQuestions = Array.from({ length: 180 }, (_, idx) => ({
    id: `big_q_${idx}`,
    type: 'mcq',
    level: (idx % 4) + 1,
    lessonCode: 'g12-ung-dung-dao-ham',
    topic: 'Ứng dụng đạo hàm',
    stem: `Câu hỏi lớn thứ ${idx + 1}: Cho hàm số $f(x) = x^4 - ${2 * (idx + 1)}x^2 + 5$. ` + 'Giải thích bổ sung chi tiết '.repeat(120),
    options: ['$1$', '$2$', '$3$', '$4$'],
    correct: 2,
    solution: [{ title: 'Lời giải chi tiết', md: 'Bước biến đổi đại số '.repeat(140) }],
  }));

  const packed = Materials.packForFirestore({ id: 'out_big', title: 'Đề cương lớn', questions: bigQuestions }, 250000);
  assert.ok(packed.chunks.length >= 2, `Expected multiple chunks under 250KB cap, got ${packed.chunks.length}`);
  assert.equal(packed.mainDoc.questionsInline.length, 0);
  assert.equal(packed.mainDoc.chunkCount, packed.chunks.length);
  for (const ch of packed.chunks) {
    assert.ok(JSON.stringify(ch).length <= 260000, 'Every Firestore chunk must stay safely below byte cap');
  }

  const unpacked = Materials.unpackFromFirestore(packed.mainDoc, packed.chunks);
  assert.equal(unpacked.questions.length, 180);
  assert.equal(unpacked.questions[179].id, 'big_q_179');

  // Verify item-count caps (`>400` inline items split into chunks of `<= 180` even if byte size is tiny!)
  const tiny450 = Array.from({ length: 450 }, (_, i) => ({ id: `t_${i}`, type: 'short', stem: '$x=1$', answer: '1' }));
  const packedCountCap = Materials.packForFirestore({ id: 'out_450', questions: tiny450 }, 900000);
  assert.equal(packedCountCap.mainDoc.questionsInline.length, 0, '>400 questions must never stay inline');
  assert.ok(packedCountCap.chunks.every((c) => c.items.length <= 200), 'Every chunk must stay <= 200 items per firestore.rules');

  // Verify zero nested arrays / invalid nested entities in Firestore payloads & full round-trip + legacy object compatibility
  function assertNoNestedArrays(val, inArray = false) {
    if (Array.isArray(val)) {
      assert.equal(inArray, false, 'Firestore rejects array directly inside array');
      for (const item of val) {
        if (item && typeof item === 'object') {
          assert.equal(inArray, false);
        }
        assertNoNestedArrays(item, true);
      }
      return;
    }
    if (val && typeof val === 'object') {
      for (const k of Object.keys(val)) {
        assert.notEqual(val[k], undefined);
        assertNoNestedArrays(val[k], false);
      }
    }
  }

  const nestedDoc = Materials.createExamDocument({
    ownerId: 'u_test',
    title: 'Đề chứa hình vẽ mảng 2 chiều & Mã đề',
    examCode: '105',
    questions: [
      {
        type: 'mcq',
        level: 2,
        stem: 'Đồ thị như hình vẽ:',
        figure: { kind: 'axes', points: [[0, 1], [1, 3]], extra: undefined },
        options: ['$1$', '$2$', '$3$', '$4$'],
        correct: 1,
        checks: [[1, 2], [3, 4]],
      },
    ],
  });
  nestedDoc.matrixSnapshot.nestedExtra = [[10, 20], [30, 40]];
  const packedNested = Materials.packForFirestore(nestedDoc);
  assertNoNestedArrays(packedNested.mainDoc);
  assert.equal('examCode' in packedNested.mainDoc, false, 'Root doc must keep keys inside deployed hasOnly schema');
  assert.ok(packedNested.mainDoc.questionsInline.every((x) => typeof x === 'string'), 'questionsInline must be flat list<string>');
  const unpackedNested = Materials.unpackFromFirestore(packedNested.mainDoc, packedNested.chunks);
  assert.equal(unpackedNested.examCode, '105');
  assert.deepEqual(unpackedNested.questions[0].figure.points, [[0, 1], [1, 3]]);
  assert.deepEqual(unpackedNested.matrixSnapshot.nestedExtra, [[10, 20], [30, 40]]);

  // Legacy object-based Firestore document must still unpack cleanly
  const legacyUnpacked = Materials.unpackFromFirestore({
    id: 'legacy_1',
    chunkCount: 0,
    questionsInline: [{ id: 'lq_1', type: 'short', stem: '$1+1=?$', answer: '2' }],
  });
  assert.equal(legacyUnpacked.questions[0].id, 'lq_1');
  assert.equal(legacyUnpacked.questions[0].answer, '2');
}

// ---------------------------------------------------------------------------
// Seam 5: Standard Playable Exam `Đề thi giữa kì lớp 12 trường THPT Nguyễn Du năm học 2026-2027`
//         in SQLite `MTStatic` + THPT 2025 Grading + Unlimited Retakes + Perfection Engine
// ---------------------------------------------------------------------------
{
  const initSqlJs = require(path.join(rootDir, 'vendor/sqljs/sql-wasm.js'));
  const SQL = await initSqlJs({ locateFile: (f) => path.join(rootDir, 'vendor/sqljs', f) });

  globalThis.window = globalThis;
  globalThis.self = globalThis;

  for (const rel of [
    'js/mathexpr.js',
    'js/graph-analyze.js',
    'js/nd-spec.js',
    'js/gen-nguyendu.js',
    'js/gen-graph-family.js',
    'js/dc-data.js',
    'js/gen-dccuong.js',
    'js/static-backend.js',
    'js/ext-backend.js',
    'js/nd-backend.js',
  ]) {
    const code = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    vm.runInThisContext(code, { filename: rel });
  }

  const seedBytes = new Uint8Array(fs.readFileSync(path.join(rootDir, 'seed.db')));
  globalThis.MT_CUR = { email: 'hocsinh@nguyendu.edu.vn', name: 'Lê Hoàng Nam', role: 'student' };
  const backend = globalThis.MTStatic.create(SQL, seedBytes, {});
  globalThis.MTExt.install(backend);
  globalThis.MTND.install(backend);
  Materials.installBackendRoutes(backend);

  const EXACT_TITLE = 'Đề thi giữa kì lớp 12 trường THPT Nguyễn Du năm học 2026-2027';

  // 1. Appears in standard `/api/exams` AND `/api/templates` immediately!
  const examsRes = await backend.request('GET', '/api/exams');
  assert.equal(examsRes.status, 200);
  const ndExam = examsRes.json.exams.find((e) => e.name === EXACT_TITLE);
  assert.ok(ndExam, `Standard exam library must contain exact title "${EXACT_TITLE}"`);
  assert.equal(ndExam.durationMin, 90);
  assert.equal(ndExam.maxScore, 10);
  assert.ok(ndExam.count >= 20, `Expected >= 20 THPT 2025 questions, got ${ndExam.count}`);

  const tplRes = await backend.request('GET', '/api/templates');
  assert.ok(
    tplRes.json.templates.some((t) => t.name === EXACT_TITLE),
    `Exam templates catalog must also list "${EXACT_TITLE}"`
  );

  // 2. Start Attempt #1, answer every question using ground-truth reveal, submit, and verify 10/10 THPT 2025 score!
  const att1Start = await backend.request('POST', `/api/exams/${ndExam.id}/attempts`, { mode: 'practice' });
  assert.equal(att1Start.status, 200);
  const att1Id = att1Start.json.attempt.id;
  for (const item of att1Start.json.items) {
    const q = item.question;
    const rev = backend.internals.bank.getReveal(backend.db, q.id);
    const ans =
      q.type === 'mcq'
        ? { choice: rev.correct }
        : q.type === 'tf'
          ? { values: rev.statements.map((s) => s.truth) }
          : { text: String(rev.answerDisplay ?? rev.answer) };
    const putRes = await backend.request('PUT', `/api/attempts/${att1Id}/answer`, { questionId: q.id, answer: ans, flagged: false });
    assert.equal(putRes.status, 200);
  }
  const sub1 = await backend.request('POST', `/api/attempts/${att1Id}/submit`, {});
  assert.equal(sub1.status, 200);
  assert.equal(sub1.json.attempt.score10, 10, 'All ground-truth answers must grade to 10/10');
  assert.equal(sub1.json.pendingSelfGrade, 0, 'Standard THPT 2025 exam must auto-grade 100% with 0 pending essays');

  // 3. Unlimited Retake ("Tự làm lại") on the exact same exam creates Attempt #2 cleanly and compares history!
  const att2Start = await backend.request('POST', `/api/exams/${ndExam.id}/attempts`, { mode: 'practice', forceNew: true });
  assert.equal(att2Start.status, 200);
  const att2Id = att2Start.json.attempt.id;
  assert.notEqual(att2Id, att1Id, 'Retake must start a distinct new attempt');
  const sub2 = await backend.request('POST', `/api/attempts/${att2Id}/submit`, {});
  assert.equal(sub2.status, 200);
  assert.equal(sub2.json.attempt.score10, 0);

  // 4. Materialize a custom Uploaded Exam into SQLite via `/api/materials/materialize-exam` and take it!
  const customExam = Materials.createExamDocument({
    ownerId: 'uid_nam',
    ownerName: 'Lê Hoàng Nam',
    title: 'Đề tải lên của Nam',
    durationMin: 30,
    sourceType: 'uploaded_exam',
    questions: [
      {
        type: 'mcq',
        level: 1,
        lessonCode: 'g12-ung-dung-dao-ham',
        topic: 'Đạo hàm',
        points: 5,
        stem: 'Đạo hàm của $y = x^2 + 1$ là:',
        options: ['$2x$', '$x$', '$2$', '$x^2$'],
        correct: 0,
        solution: [{ title: 'Giải', md: '$(x^2+1)\' = 2x$.' }],
      },
      {
        type: 'short',
        level: 2,
        lessonCode: 'g12-ung-dung-dao-ham',
        topic: 'Cực trị',
        points: 5,
        stem: 'Giá trị nhỏ nhất của $y = (x-3)^2 + 7$ trên $\\mathbb{R}$ bằng bao nhiêu?',
        answer: '7',
        solution: [{ title: 'Giải', md: '$(x-3)^2 \\ge 0 \\Rightarrow y \\ge 7$.' }],
      },
    ],
  });

  const matRes = await backend.request('POST', '/api/materials/materialize-exam', { exam: customExam });
  assert.equal(matRes.status, 200);
  const customAtt = await backend.request('POST', `/api/exams/${matRes.json.sqlExamId}/attempts`, { mode: 'practice' });
  assert.equal(customAtt.status, 200);
  assert.equal(customAtt.json.items.length, 2);

  // 5. Verify Official Nguyễn Du Cloud Export + Firestore Repository + Least-Privilege Rules Simulator
  const Persistence = require('../js/mt-persistence.js');
  const offExport = await backend.request('GET', '/api/materials/official-nguyendu');
  assert.equal(offExport.status, 200);
  assert.equal(offExport.json.exam.id, 'official_nguyendu_gk1_2026_2027');
  assert.equal(offExport.json.exam.title, EXACT_TITLE);
  assert.equal(offExport.json.exam.sourceType, 'official_school_exam');
  assert.equal(offExport.json.exam.questions.length, 22);

  const rulesText = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
  assert.ok(rulesText.includes('match /user_outlines/{outlineId}'));
  assert.ok(rulesText.includes('match /user_exams/{examId}'));
  assert.ok(rulesText.includes('match /exam_attempts/{attemptId}'));
  assert.ok(rulesText.includes('Đề thi giữa kì lớp 12 trường THPT Nguyễn Du năm học 2026-2027'));

  const dbDocs = { user_outlines: {}, user_exams: {}, exam_attempts: {} };
  const dbChunks = { user_outlines: {}, user_exams: {} };
  let activeAuthUid = 'uid_nam';

  function makeRuledCloudStore() {
    return {
      async writeChunkedDoc(col, id, packed) {
        if (!activeAuthUid) throw new Error('PERMISSION_DENIED: unauthenticated');
        const d = packed.mainDoc;
        if (JSON.stringify(d).length > 1000000) throw new Error('PAYLOAD_TOO_LARGE');
        const existing = dbDocs[col][id];
        if (col === 'user_outlines') {
          if (d.ownerId !== activeAuthUid) throw new Error('PERMISSION_DENIED: outline owner mismatch');
          if (existing && existing.ownerId !== activeAuthUid) throw new Error('PERMISSION_DENIED: not owner');
        } else if (col === 'user_exams') {
          if (d.sourceType === 'official_school_exam') {
            if (existing) throw new Error('PERMISSION_DENIED: official exam immutable by non-admin');
            if (id !== 'official_nguyendu_gk1_2026_2027' || d.title !== EXACT_TITLE || d.visibility !== 'public') {
              throw new Error('PERMISSION_DENIED: invalid official exam seed');
            }
          } else {
            if (d.ownerId !== activeAuthUid) throw new Error('PERMISSION_DENIED: exam owner mismatch');
            if (existing && existing.ownerId !== activeAuthUid) throw new Error('PERMISSION_DENIED: not owner');
          }
        }
        dbDocs[col][id] = JSON.parse(JSON.stringify(d));
        dbChunks[col][id] = {};
        for (const ch of packed.chunks || []) {
          if (JSON.stringify(ch).length > 1000000) throw new Error('CHUNK_TOO_LARGE');
          dbChunks[col][id][String(ch.idx)] = JSON.parse(JSON.stringify(ch));
        }
        return true;
      },
      async readChunkedDoc(col, id) {
        const d = dbDocs[col][id];
        if (!d) return null;
        const canRead = d.visibility === 'public' || d.sourceType === 'official_school_exam' || (activeAuthUid && d.ownerId === activeAuthUid);
        if (!canRead) throw new Error('PERMISSION_DENIED: private document');
        const chunks = Object.values(dbChunks[col][id] || {});
        return Materials.unpackFromFirestore(d, chunks);
      },
      async queryCollection(col, field, _op, val) {
        return Object.values(dbDocs[col])
          .filter((d) => d[field] === val && (d.visibility === 'public' || d.sourceType === 'official_school_exam' || (activeAuthUid && d.ownerId === activeAuthUid)))
          .map((d) => Materials.unpackFromFirestore(d, Object.values(dbChunks[col][d.id] || {})));
      },
      async deleteChunkedDoc(col, id) {
        const existing = dbDocs[col][id];
        if (!existing) return true;
        if (!activeAuthUid || existing.ownerId !== activeAuthUid || existing.sourceType === 'official_school_exam') {
          throw new Error('PERMISSION_DENIED: cannot delete');
        }
        delete dbDocs[col][id];
        delete dbChunks[col][id];
        return true;
      },
      async writeAttempt(id, payload) {
        if (!activeAuthUid || payload.uid !== activeAuthUid) throw new Error('PERMISSION_DENIED: attempt uid mismatch');
        dbDocs.exam_attempts[id] = JSON.parse(JSON.stringify(payload));
        return true;
      },
      async listUserAttempts(uid, examId) {
        if (!activeAuthUid || uid !== activeAuthUid) throw new Error('PERMISSION_DENIED: cannot read other user attempts');
        return Object.values(dbDocs.exam_attempts).filter((a) => a.uid === uid && (!examId || a.examId === examId));
      },
      async readExamSolver(examId, solverUid) {
        const exam = dbDocs.user_exams[examId];
        if (!exam) return null;
        const canRead =
          exam.visibility === 'public' ||
          exam.sourceType === 'official_school_exam' ||
          (activeAuthUid && (solverUid === activeAuthUid || exam.ownerId === activeAuthUid));
        if (!canRead) throw new Error('PERMISSION_DENIED: private solver entry');
        return (dbDocs.exam_solvers && dbDocs.exam_solvers[`${examId}::${solverUid}`]) || null;
      },
      async writeExamSolver(examId, solverUid, payload) {
        if (!activeAuthUid || solverUid !== activeAuthUid) throw new Error('PERMISSION_DENIED: solver uid mismatch');
        const exam = dbDocs.user_exams[examId];
        if (!exam) throw new Error('NOT_FOUND');
        const canSolve = exam.visibility === 'public' || exam.sourceType === 'official_school_exam' || exam.ownerId === activeAuthUid;
        if (!canSolve) throw new Error('PERMISSION_DENIED: cannot submit solver to private exam');
        dbDocs.exam_solvers = dbDocs.exam_solvers || {};
        dbDocs.exam_solvers[`${examId}::${solverUid}`] = JSON.parse(JSON.stringify(payload));
        return true;
      },
      async listExamSolvers(examId) {
        const exam = dbDocs.user_exams[examId];
        if (!exam) return [];
        const canRead =
          exam.visibility === 'public' ||
          exam.sourceType === 'official_school_exam' ||
          (activeAuthUid && exam.ownerId === activeAuthUid);
        if (!canRead) throw new Error('PERMISSION_DENIED: cannot list private exam solvers');
        dbDocs.exam_solvers = dbDocs.exam_solvers || {};
        return Object.entries(dbDocs.exam_solvers)
          .filter(([k]) => k.startsWith(`${examId}::`))
          .map(([, v]) => v);
      },
    };
  }

  const repo = Persistence.createMaterialsRepository({
    cloudStore: makeRuledCloudStore(),
    maxChunkBytes: 40000,
  });

  const largeQs = Array.from({ length: 45 }, (_, k) => ({
    type: 'mcq',
    level: (k % 4) + 1,
    lessonCode: 'g12-ung-dung-dao-ham',
    topic: 'Đạo hàm',
    stem: `Câu đề cương số ${k + 1}: Cho $y = x^3 - ${k + 1}x$. ` + 'Chi tiết bổ sung '.repeat(80),
    options: ['$1$', '$2$', '$3$', '$4$'],
    correct: 0,
    solution: [{ title: 'Giải', md: 'Áp dụng quy tắc đạo hàm đa thức.' }],
  }));
  const savedOut = await repo.saveOutline('uid_nam', {
    title: 'Đề cương lớn đã tách chunk',
    grade: 12,
    visibility: 'private',
    questions: largeQs,
  });
  assert.equal(savedOut.syncedCloud, true);
  assert.ok(dbDocs.user_outlines[savedOut.outline.id].chunkCount >= 2, 'Must split into Firestore chunks');

  activeAuthUid = 'uid_intruder';
  await assert.rejects(() => makeRuledCloudStore().readChunkedDoc('user_outlines', savedOut.outline.id), /PERMISSION_DENIED/);

  activeAuthUid = 'uid_nam';
  const syncedNd = await repo.syncOfficialNguyenDuExam('uid_nam', offExport.json.exam);
  assert.equal(syncedNd.title, EXACT_TITLE);
  activeAuthUid = null;
  const guestReadNd = await makeRuledCloudStore().readChunkedDoc('user_exams', 'official_nguyendu_gk1_2026_2027');
  assert.equal(guestReadNd.title, EXACT_TITLE);
  assert.equal(guestReadNd.questions.length, 22);

  activeAuthUid = 'uid_nam';
  const recAtt1 = await repo.recordAttemptFromResult('uid_nam', 'Lê Hoàng Nam', sub1.json);
  assert.equal(recAtt1.syncedCloud, true);
  assert.equal(recAtt1.attempt.score10, 10);
  const recAtt2 = await repo.recordAttemptFromResult('uid_nam', 'Lê Hoàng Nam', sub2.json);
  assert.equal(recAtt2.attempt.score10, 0);
  const history = await repo.listAttemptsForExam('uid_nam', 'official_nguyendu_gk1_2026_2027');
  assert.equal(history.length, 2, 'Both initial attempt and retake must be persisted in exam_attempts');

  // 6. Verify Custom Uploaded Exam `/api/attempts/:id/result` preserves `cloudExamId` & `cloudSourceType`
  //    AND feeds `MTStudyCore` Perfection Rate + 10x Remedial Weakness loop!
  const customSub = await backend.request('POST', `/api/attempts/${customAtt.json.attempt.id}/submit`, {});
  assert.equal(customSub.status, 200);
  const customResView = await backend.request('GET', `/api/attempts/${customAtt.json.attempt.id}/result`);
  assert.equal(customResView.json.exam.cloudExamId, customExam.id, 'Result view must carry exact UserExam id');
  assert.equal(customResView.json.exam.cloudSourceType, 'uploaded_exam');

  const recCustomAtt = await repo.recordAttemptFromResult('uid_nam', 'Lê Hoàng Nam', customResView.json);
  assert.equal(recCustomAtt.attempt.examId, customExam.id);
  const customHistory = await repo.listAttemptsForExam('uid_nam', customExam.id);
  assert.equal(customHistory.length, 1, 'Cloud exam_attempts lookup by UserExam.id must match');

  // Verify Perfection Engine records wrong answers on `Đề thi giữa kì lớp 12 trường THPT Nguyễn Du năm học 2026-2027`
  const Curriculum = require('../js/mt-curriculum.js');
  const curMod = Curriculum.createFromStaticBackend(backend);
  const memRecords = {};
  const perfEngine = Core.createPerfectionEngine({
    storage: {
      async getLearnerRecord(uid) { return memRecords[uid] || { uid, exams: {}, weaknesses: {} }; },
      async saveLearnerRecord(uid, rec) { memRecords[uid] = rec; return rec; },
      async listAllLearnerRecords() { return Object.values(memRecords); },
    },
    gate: Core.createPrivilegeGate(),
  });
  // Answer 15/22 right on a fresh Nguyễn Du attempt so it qualifies (>= 50% answered) and generates 10x remedial tasks
  const att3Start = await backend.request('POST', `/api/exams/${ndExam.id}/attempts`, { mode: 'practice', forceNew: true });
  for (let i = 0; i < att3Start.json.items.length; i++) {
    const it = att3Start.json.items[i];
    const q = it.question;
    const rev = backend.internals.bank.getReveal(backend.db, q.id);
    const ans =
      i < 15
        ? q.type === 'mcq'
          ? { choice: rev.correct }
          : q.type === 'tf'
            ? { values: rev.statements.map((s) => s.truth) }
            : { text: String(rev.answerDisplay ?? rev.answer) }
        : q.type === 'mcq'
          ? { choice: (rev.correct + 1) % 4 }
          : q.type === 'tf'
            ? { values: rev.statements.map((s) => !s.truth) }
            : { text: '999999' };
    await backend.request('PUT', `/api/attempts/${att3Start.json.attempt.id}/answer`, { questionId: q.id, answer: ans, flagged: false });
  }
  const sub3 = await backend.request('POST', `/api/attempts/${att3Start.json.attempt.id}/submit`, {});
  const res3 = (await backend.request('GET', `/api/attempts/${att3Start.json.attempt.id}/result`)).json;
  const tr3 = await perfEngine.recordExamAttempt(
    { uid: 'uid_nam', name: 'Lê Hoàng Nam' },
    {
      attemptId: String(res3.attempt.id),
      examId: res3.exam.id,
      examKey: 'exam_nguyendu_gk1',
      examName: res3.exam.name,
      score10: res3.attempt.score10,
      durationSec: 1200,
      isOfficialTemplate: true,
      items: curMod.mapGradedRowsToArchetypeItems(res3.rows, null),
    }
  );
  assert.equal(tr3.qualifying, true);
  assert.ok(tr3.snapshot.pendingWeaknesses.length >= 1, 'Missed questions in Nguyễn Du exam must create 10x Remedial weaknesses');

  // 7. Public vs Private Sharing, Ownership Enforcement & Multi-User Collaborative Solver Leaderboard
  const rulesSrc = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
  assert.ok(rulesSrc.includes('function validExamSolver('), 'firestore.rules must validate per-exam solver entries');
  assert.ok(rulesSrc.includes('match /solvers/{solverUid}'), 'firestore.rules must define /user_exams/{examId}/solvers/{solverUid}');

  activeAuthUid = 'uid_nam';
  const sharedSave = await repo.saveExam('uid_nam', {
    ownerName: 'Lê Hoàng Nam',
    title: 'Đề ôn thi thử Đạo hàm — Cùng giải cuối tuần',
    grade: 12,
    durationMin: 45,
    sourceType: 'uploaded_exam',
    visibility: 'private',
    questions: [
      {
        type: 'mcq',
        level: 2,
        lessonCode: 'g12-ung-dung-dao-ham',
        topic: 'Cực trị hàm số',
        stem: 'Hàm số $y = x^3 - 3x$ đạt cực đại tại:',
        options: ['$x = -1$', '$x = 1$', '$x = 0$', '$x = 2$'],
        correct: 0,
        solution: [{ title: 'Giải', md: '$y\' = 3x^2 - 3 = 0 \\iff x = \\pm 1$; $x = -1$ là điểm cực đại.' }],
      },
    ],
  });
  const sharedId = sharedSave.exam.id;
  assert.equal(sharedSave.exam.visibility, 'private');

  // While private: another student (`uid_lan`) MUST NOT see it in public feed or read it by ID
  activeAuthUid = 'uid_lan';
  assert.equal(await repo.getExam('uid_lan', sharedId), null, 'Private exam must be hidden from other users');
  const lanPubBefore = await repo.listExams('uid_lan', { scope: 'public', excludeOfficial: true });
  assert.ok(!lanPubBefore.some((e) => e.id === sharedId), 'Private exam must not appear in community public feed');
  await assert.rejects(
    () => repo.setExamVisibility('uid_lan', sharedId, 'public'),
    /Không tìm thấy|Chỉ người đăng tải/
  );

  // Owner (`uid_nam`) switches exam to `public` -> `uid_lan` and `uid_khoa` can immediately discover and solve it together!
  activeAuthUid = 'uid_nam';
  const toggledPub = await repo.setExamVisibility('uid_nam', sharedId, 'public');
  assert.equal(toggledPub.exam.visibility, 'public');

  activeAuthUid = 'uid_lan';
  const lanPubAfter = await repo.listExams('uid_lan', { scope: 'public', excludeOfficial: true });
  assert.ok(lanPubAfter.some((e) => e.id === sharedId && e.ownerName === 'Lê Hoàng Nam'), 'Public exam must appear in community feed with author name');
  const lanLoaded = await repo.getExam('uid_lan', sharedId);
  assert.equal(lanLoaded.title, 'Đề ôn thi thử Đạo hàm — Cùng giải cuối tuần');

  // Three students solve the public exam together:
  // - Nam: 8.5/10 in 300s
  // - Lan: 10/10 in 240s, then retakes in 180s (bestDurationSec updates to 180s, attemptsCount = 2)
  // - Khoa: 10/10 in 210s
  activeAuthUid = 'uid_nam';
  await repo.recordAttempt('uid_nam', {
    userName: 'Lê Hoàng Nam',
    examId: sharedId,
    examTitle: lanLoaded.title,
    score: 8.5,
    maxScore: 10,
    score10: 8.5,
    correctCount: 17,
    totalQuestions: 20,
    durationSec: 300,
    submittedAt: 1000,
  });

  activeAuthUid = 'uid_lan';
  await repo.recordAttempt('uid_lan', {
    userName: 'Nguyễn Ngọc Lan',
    examId: sharedId,
    examTitle: lanLoaded.title,
    score: 10,
    maxScore: 10,
    score10: 10,
    correctCount: 20,
    totalQuestions: 20,
    durationSec: 240,
    submittedAt: 2000,
  });
  await repo.recordAttempt('uid_lan', {
    userName: 'Nguyễn Ngọc Lan',
    examId: sharedId,
    examTitle: lanLoaded.title,
    score: 10,
    maxScore: 10,
    score10: 10,
    correctCount: 20,
    totalQuestions: 20,
    durationSec: 180,
    submittedAt: 2500,
  });

  activeAuthUid = 'uid_khoa';
  await repo.recordAttempt('uid_khoa', {
    userName: 'Trần Minh Khoa',
    examId: sharedId,
    examTitle: lanLoaded.title,
    score: 10,
    maxScore: 10,
    score10: 10,
    correctCount: 20,
    totalQuestions: 20,
    durationSec: 210,
    submittedAt: 3000,
  });

  const rankedSolvers = await repo.listExamSolvers('uid_lan', sharedId);
  assert.equal(rankedSolvers.length, 3, 'All 3 collaborative solvers must appear on the shared exam leaderboard');
  assert.equal(rankedSolvers[0].uid, 'uid_lan', 'Lan (10/10 in 180s) must rank #1');
  assert.equal(rankedSolvers[0].rank, 1);
  assert.equal(rankedSolvers[0].bestDurationSec, 180);
  assert.equal(rankedSolvers[0].attemptsCount, 2);
  assert.equal(rankedSolvers[1].uid, 'uid_khoa', 'Khoa (10/10 in 210s) must rank #2');
  assert.equal(rankedSolvers[1].rank, 2);
  assert.equal(rankedSolvers[2].uid, 'uid_nam', 'Nam (8.5/10) must rank #3');
  assert.equal(rankedSolvers[2].rank, 3);

  // Non-owner cannot delete Nam's public exam
  await assert.rejects(() => repo.deleteExam('uid_khoa', sharedId), /Chỉ người đăng tải/);

  // Owner switches exam back to `private` -> immediately disappears from other users' public list & solver view!
  activeAuthUid = 'uid_nam';
  await repo.setExamVisibility('uid_nam', sharedId, 'private');
  activeAuthUid = 'uid_lan';
  assert.equal(await repo.getExam('uid_lan', sharedId), null, 'Re-privatized exam must immediately become inaccessible to others');
  const lanPubRepriv = await repo.listExams('uid_lan', { scope: 'public', excludeOfficial: true });
  assert.ok(!lanPubRepriv.some((e) => e.id === sharedId), 'Re-privatized exam must be evicted from public cache & feed');
  assert.deepEqual(await repo.listExamSolvers('uid_lan', sharedId), [], 'Private exam solvers must be hidden from non-owners');
}

console.log('ALL PASSED (Custom Materials Parser + Matrix Builder + AI Exam Repair + Firestore Chunking + Public/Private Collaborative Solving + Firestore Rules)');
