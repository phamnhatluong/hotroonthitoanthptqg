import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootDir = process.cwd();
const Materials = require('../js/mt-custom-materials.js');
const EduSkills = require('../js/mt-eduskills-vn.js');

// ---------------------------------------------------------------------------
// 1. Real-world Ministry / Sở GD&ĐT Hà Tĩnh 4-Part Exam Parser
//    (Phần I MCQ 2-col + MathType artifacts, Phần II S-Đ-Đ-S, Phần III spaced boxes,
//     Phần IV Tự luận + BẢNG ĐÁP ÁN + LỜI GIẢI CHI TIẾT without duplicating questions)
// ---------------------------------------------------------------------------
{
  const haTinhStyleExam = `
SỞ GD & ĐT HÀ TĨNH
ĐỀ KIỂM TRA CUỐI HỌC KỲ I NĂM HỌC 2026 - 2027
MÔN: TOÁN 12
Thời gian làm bài: 90 phút, không kể thời gian phát đề
Mã đề: 1221

PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn. Thí sinh trả lời từ câu 1 đến câu 2.
Câu 1. Cho hàm số $y = f(x)$ có bảng biến thiên như hình vẽ bên. Giá trị cực đại của hàm số đã cho bằng
A. $2$.   B. $-1$.
C. $3$.   D. $0$.

Câu 2. Trong không gian $Oxyz$, cho hai điểm $A(1; 2; -1)$ và $B(3; 0; 3)$. Tọa độ của vectơ uuu AB là
A. $(2; -2; 4)$.   B. $(4; 2; 2)$.   C. $(-2; 2; -4)$.   D. $(1; -1; 2)$.

PHẦN II. Câu trắc nghiệm đúng sai. Thí sinh trả lời từ câu 1 đến câu 2.
Câu 1. Cho hàm số $f(x) = x^3 - 3x^2 + 2$ có đồ thị $(C)$.
a) Đạo hàm của hàm số là $f'(x) = 3x^2 + 6x$.
b) Hàm số nghịch biến trên khoảng $(0; 2)$.
c) Giá trị cực đại của hàm số bằng $2$.
d) Đồ thị $(C)$ cắt trục hoành tại đúng $2$ điểm phân biệt.

Câu 2. Trong không gian $Oxyz$, cho $\\vec{a} = (1; 2; 0)$ và $\\vec{b} = (0; -1; 2)$.
a) Tọa độ $\\vec{a} + \\vec{b} = (1; 1; 2)$.
b) Tích vô hướng $\\vec{a} \\cdot \\vec{b} = -2$.
c) Độ dài $|\\vec{a}| = 5$.
d) Góc giữa hai vectơ là góc nhọn.

PHẦN III. Câu trắc nghiệm trả lời ngắn.
Câu 1. Một xưởng sản xuất tối ưu chi phí theo hàm $C(x) = x^2 - 30x + 975$ (triệu đồng). Chi phí thấp nhất bằng bao nhiêu triệu đồng?
Câu 2. Khoảng tứ phân vị của mẫu số liệu ghép nhóm thu được bằng bao nhiêu (làm tròn đến hàng phần trăm)?

PHẦN IV. Tự luận.
Câu 1. (1,0 điểm) Cho hàm số $y = x^3 - 3x + 2$ có đồ thị $(C)$. Khảo sát sự biến thiên và viết phương trình tiếp tuyến của $(C)$ tại điểm có hoành độ $x_0 = 2$.

-------------- HẾT --------------

BẢNG ĐÁP ÁN VÀ THANG ĐIỂM
PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn
1. C   2. A

PHẦN II. Câu trắc nghiệm đúng sai
Câu 1. a S b Đ c Đ d S   Câu 2. a Đ b Đ c S d S

PHẦN III. Câu trắc nghiệm trả lời ngắn
Câu 1: 750
Câu 2: 7 , 4 6

PHẦN IV. Tự luận
Câu 1 (1,0 điểm):
- Tính đúng đạo hàm $y' = 3x^2 - 3 = 0 \\iff x = \\pm 1$ và lập bảng biến thiên (0,5 điểm).
- Tính $y(2) = 4$, $y'(2) = 9$, viết đúng phương trình tiếp tuyến $y = 9(x - 2) + 4 = 9x - 14$ (0,5 điểm).

LỜI GIẢI CHI TIẾT VÀ HƯỚNG DẪN CHẤM
PHẦN I.
Câu 1. Chọn đáp án C. Dựa vào bảng biến thiên, tại $x = 0$ hàm số đạt cực đại $y_{CĐ} = 3$.
Câu 2. Chọn đáp án A. Ta có $\\overrightarrow{AB} = (3-1; 0-2; 3-(-1)) = (2; -2; 4)$.
PHẦN II.
Câu 1. a) Sai vì $f'(x) = 3x^2 - 6x$. b) Đúng. c) Đúng vì $f(0) = 2$. d) Sai vì phương trình $x^3 - 3x^2 + 2 = 0$ có $3$ nghiệm phân biệt.
`;

  const parsed = Materials.parseExamOrOutlineText(haTinhStyleExam, { defaultGrade: 12 });
  assert.equal(parsed.examCode, '1221', 'Should extract Mã đề: 1221');
  assert.equal(parsed.durationMin, 90);
  assert.equal(parsed.grade, 12);
  assert.equal(parsed.questions.length, 7, 'Must extract 2 MCQ + 2 TF + 2 Short + 1 Essay without duplicating LỜI GIẢI CHI TIẾT');

  // Verify MCQ + MathType vector cleanup + figure reminder detection
  assert.equal(parsed.questions[0].type, 'mcq');
  assert.equal(parsed.questions[0].correct, 2, '1. C -> index 2');
  assert.equal(Materials.questionNeedsFigure(parsed.questions[0]), true, 'Should detect "như hình vẽ bên" needs figure');
  assert.ok(parsed.questions[0].solution[0].md.includes('y_{CĐ} = 3'), 'Detailed solution for Q1 must merge from trailing LỜI GIẢI CHI TIẾT');

  assert.equal(parsed.questions[1].type, 'mcq');
  assert.equal(parsed.questions[1].correct, 0, '2. A -> index 0');
  assert.ok(parsed.questions[1].stem.includes('\\overrightarrow{AB}'), 'MathType uuu AB artifact must convert to \\overrightarrow{AB}');

  // Verify Phần II Hà Tĩnh compact format `Câu 1. a S b Đ c Đ d S`
  assert.equal(parsed.questions[2].type, 'tf');
  assert.deepEqual(parsed.questions[2].statements.map((s) => s.truth), [false, true, true, false]);
  assert.equal(parsed.questions[3].type, 'tf');
  assert.deepEqual(parsed.questions[3].statements.map((s) => s.truth), [true, true, false, false]);

  // Verify Phần III spaced boxes `7 , 4 6` -> `7.46`
  assert.equal(parsed.questions[4].type, 'short');
  assert.equal(parsed.questions[4].answer, '750');
  assert.equal(parsed.questions[5].type, 'short');
  assert.equal(parsed.questions[5].answer, '7.46');

  // Verify Phần IV Essay + points + rubric
  const essayQ = parsed.questions[6];
  assert.equal(essayQ.type, 'essay');
  assert.equal(essayQ.points, 1);
  assert.ok(essayQ.solution[0].md.includes('9x - 14'), 'Essay rubric must be attached to solution');

  const poolValid = Materials.validateQuestionPool(parsed.questions);
  assert.equal(poolValid.ok, true, JSON.stringify(poolValid.errors));

  // Verify Quick Answer Sheet override & Auto-Fix Question Pool
  const overridden = Materials.applyQuickAnswerSheetToQuestions(parsed.questions, '1B 2D\nPHẦN III: Câu 1: 800');
  assert.equal(overridden.questions[0].correct, 1);
  assert.equal(overridden.questions[1].correct, 3);
  assert.equal(overridden.questions[4].answer, '800');

  const brokenPool = [
    { ...parsed.questions[0], stem: 'Cho hàm số $y = \\frac{x+1}{x-1 có đồ thị:' },
    { ...parsed.questions[4], answer: '' },
  ];
  assert.equal(Materials.validateQuestionPool(brokenPool).ok, false);
  const fixedPool = Materials.autoFixQuestionPool(brokenPool);
  assert.ok(fixedPool.fixedCount >= 2);
  assert.equal(Materials.validateQuestionPool(fixedPool.questions).ok, true);
}

// ---------------------------------------------------------------------------
// 2. Word .docx OMML (<m:oMath>) Equations + Embedded Media Images Extraction
// ---------------------------------------------------------------------------
{
  function makeStoredZip(files) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const f of files) {
      const nameBytes = Buffer.from(f.name, 'utf8');
      const dataBytes = Buffer.isBuffer(f.data) ? f.data : Buffer.from(f.data, 'utf8');
      const rawDeflated = zlib.deflateRawSync(dataBytes);
      const localHdr = Buffer.alloc(30);
      localHdr.writeUInt32LE(0x04034b50, 0);
      localHdr.writeUInt16LE(20, 4);
      localHdr.writeUInt16LE(0, 6);
      localHdr.writeUInt16LE(8, 8); // deflate
      localHdr.writeUInt32LE(rawDeflated.length, 18);
      localHdr.writeUInt32LE(dataBytes.length, 22);
      localHdr.writeUInt16LE(nameBytes.length, 26);
      localHdr.writeUInt16LE(0, 28);

      const centralHdr = Buffer.alloc(46);
      centralHdr.writeUInt32LE(0x02014b50, 0);
      centralHdr.writeUInt16LE(20, 4);
      centralHdr.writeUInt16LE(20, 6);
      centralHdr.writeUInt16LE(8, 10);
      centralHdr.writeUInt32LE(rawDeflated.length, 20);
      centralHdr.writeUInt32LE(dataBytes.length, 24);
      centralHdr.writeUInt16LE(nameBytes.length, 28);
      centralHdr.writeUInt32LE(offset, 42);

      localParts.push(localHdr, nameBytes, rawDeflated);
      centralParts.push(centralHdr, nameBytes);
      offset += localHdr.length + nameBytes.length + rawDeflated.length;
    }

    const centralBuf = Buffer.concat(centralParts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(files.length, 8);
    eocd.writeUInt16LE(files.length, 10);
    eocd.writeUInt32LE(centralBuf.length, 12);
    eocd.writeUInt32LE(offset, 16);

    const full = Buffer.concat([...localParts, centralBuf, eocd]);
    return full.buffer.slice(full.byteOffset, full.byteOffset + full.byteLength);
  }

  // Provide DecompressionStream polyfill in Node if missing (Node 18+ has it natively)
  const docXml = `<?xml version="1.0" encoding="UTF-8"?>
  <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
              xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"
              xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
              xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
    <w:body>
      <w:p><w:r><w:t>PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.</w:t></w:r></w:p>
      <w:p>
        <w:r><w:t>Câu 1. Cho hàm số y = </w:t></w:r>
        <m:oMath>
          <m:f>
            <m:num><m:sSup><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup><m:r><m:t>+1</m:t></m:r></m:num>
            <m:den><m:r><m:t>x-1</m:t></m:r></m:den>
          </m:f>
        </m:oMath>
        <w:r><w:t> có đồ thị như hình vẽ:</w:t></w:r>
        <a:blip r:embed="rIdImg1"/>
      </w:p>
      <w:p><w:r><w:t>*A. 2   B. 1   C. 0   D. -1</w:t></w:r></w:p>
    </w:body>
  </w:document>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8"?>
  <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="rIdImg1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>
  </Relationships>`;

  const fakePng = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082', 'hex');
  const zipAb = makeStoredZip([
    { name: 'word/document.xml', data: docXml },
    { name: 'word/_rels/document.xml.rels', data: relsXml },
    { name: 'word/media/image1.png', data: fakePng },
  ]);

  const docxRes = await Materials.extractDocxData(zipAb);
  assert.ok(docxRes.text.includes('\\dfrac{x^{2}+1}{x-1}'), `OMML fraction + sup must convert to LaTeX, got: ${docxRes.text}`);
  assert.equal(docxRes.extractedImages.length, 1);

  const parsedDocx = Materials.parseExamOrOutlineText(docxRes.text, {
    defaultGrade: 12,
    extractedImagesMap: docxRes.extractedImagesMap,
  });
  assert.equal(parsedDocx.questions.length, 1);
  assert.ok(parsedDocx.questions[0].figure && parsedDocx.questions[0].figure.src.startsWith('data:image/png;base64,'), 'Embedded Word image must auto-attach to q.figure');
  assert.ok(!parsedDocx.questions[0].stem.includes('DOCX_IMG'), 'Image placeholder token must be stripped from stem');

  // Auto-convert .docx to valid %PDF-1.4 before analysis
  const docxPdfRes = await Materials.readUploadedFileInBrowser({
    name: 'de-on-tap-toan-12.docx',
    size: zipAb.byteLength,
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    arrayBuffer: async () => zipAb,
  });
  assert.equal(docxPdfRes.convertedToPdf, true);
  assert.equal(docxPdfRes.convertedFrom, 'docx');
  assert.equal(docxPdfRes.filename, 'de-on-tap-toan-12.pdf');
  assert.equal(docxPdfRes.originalFilename, 'de-on-tap-toan-12.docx');
  assert.ok(docxPdfRes.pdfBuffer instanceof ArrayBuffer && docxPdfRes.pdfBuffer.byteLength > 200);
  const docxPdfAscii = Buffer.from(docxPdfRes.pdfBuffer).toString('latin1');
  assert.ok(docxPdfAscii.startsWith('%PDF-1.4'), 'Converted DOCX must produce valid %PDF-1.4 header');
  assert.ok(docxPdfAscii.includes('/Type /Page') && docxPdfAscii.includes('xref') && docxPdfAscii.includes('%%EOF'));
  assert.ok(docxPdfRes.text.includes('\\dfrac{x^{2}+1}{x-1}'), 'Converted DOCX must preserve OMML text for parsing');
  assert.equal(docxPdfRes.extractedImages.length, 1);
}

// ---------------------------------------------------------------------------
// 3. End-to-End Essay Handwritten Photo Capture -> Gia sư AI Grading (`/api/nd/ai-grade`)
//    + `/api/materials/ai-parse-exam` Smart AI Normalization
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
    'js/mt-eduskills-vn.js',
    'js/static-backend.js',
    'js/ext-backend.js',
    'js/nd-backend.js',
  ]) {
    const code = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    vm.runInThisContext(code, { filename: rel });
  }

  const seedBytes = new Uint8Array(fs.readFileSync(path.join(rootDir, 'seed.db')));
  globalThis.MT_CUR = { email: 'hocsinh@nguyendu.edu.vn', name: 'Trần Minh Anh', role: 'student' };
  const backend = globalThis.MTStatic.create(SQL, seedBytes, {});
  globalThis.MTExt.install(backend);
  globalThis.MTND.install(backend);
  Materials.installBackendRoutes(backend);

  // Mock AI Gateway (`backend.internals.ai`) to inspect vision payloads
  const capturedAiCalls = [];
  backend.internals.ai.status = () => ({ ready: true, provider: 'gemini', model: 'gemini-2.5-flash' });
  const routerMockChat = async (opts) => {
    capturedAiCalls.push(opts);
    const sys = String(opts.system || '');
    if (sys.includes('số hóa đề thi')) {
      return {
        model: 'gemini-2.5-flash',
        text: JSON.stringify({
          examCode: '204',
          title: 'Đề AI Chuẩn Hóa Học Kỳ 1',
          durationMin: 90,
          grade: 12,
          pedagogyNotes: 'Phạm vi GDPT 2018 HK1: Ch.1 Ứng dụng đạo hàm.',
          questions: [
            {
              type: 'mcq',
              level: 1,
              stem: 'Đạo hàm của $y = x^3$ là:',
              options: ['$3x^2$', '$x^2$', '$3x$', '$x^3$'],
              correct: 0,
              points: 0.25,
              solution: [{ no: 1, title: 'Lời giải', md: 'Áp dụng $(x^n)\' = n x^{n-1} \\Rightarrow y\' = 3x^2$.' }],
            },
            {
              type: 'essay',
              level: 3,
              stem: 'Tìm giá trị nhỏ nhất của hàm số $y = x + \\dfrac{4}{x}$ trên khoảng $(0; +\\infty)$.',
              answer: '4',
              points: 1.0,
              solution: [{ no: 1, title: 'Hướng dẫn chấm', md: 'Áp dụng BĐT Cauchy cho $x > 0$: $x + \\dfrac{4}{x} \\ge 2\\sqrt{4} = 4$. Dấu bằng tại $x = 2$.' }],
            },
          ],
        }),
      };
    }
    if (sys.includes('Chuyên gia khảo thí')) {
      return {
        model: 'gemini-2.5-flash',
        text: JSON.stringify({
          matrix: {
            title: 'Ma trận Giữa kì 1 Toán 12 chuẩn EduSkills-VN',
            durationMin: 90,
            rows: [
              { lessonCode: 'g12-ung-dung-dao-ham', topic: 'Đơn điệu & Cực trị hàm số', format: 'mcq', pointsEach: 0.25, counts: { 1: 4, 2: 2, 3: 0, 4: 0 } },
              { lessonCode: 'g12-toa-do-khong-gian', topic: 'Vectơ & Oxyz', format: 'tf', pointsEach: 1.0, counts: { 1: 0, 2: 1, 3: 1, 4: 0 } },
              { lessonCode: 'g12-ung-dung-dao-ham', topic: 'Bài toán tối ưu thực tiễn', format: 'short', pointsEach: 0.5, counts: { 1: 0, 2: 0, 3: 2, 4: 0 } },
            ],
          },
          analysis: {
            grade: 12,
            semester: 'HK1',
            chapters: ['Ch.1: Ứng dụng đạo hàm', 'Ch.2: Vectơ và Oxyz'],
            qd764Match: false,
            levelRatio: { 1: 4, 2: 3, 3: 3, 4: 0 },
            warnings: ['Ôn giữa kì I Toán 12 đúng ranh giới Ch.1-3, không tràn sang Tích phân.'],
            teachingTips: ['Nhấn mạnh phân biệt điểm cực trị x0 và giá trị cực trị y0.'],
          },
        }),
      };
    }
    // Vision Essay Grading response
    return {
      model: 'gemini-2.5-flash',
      text: JSON.stringify({
        fraction: 0.75,
        transcribed: 'Ta có $y\' = 1 - \\frac{4}{x^2} = 0 \\iff x = 2$ (vì $x > 0$). Suy ra $\\min_{(0;+\\infty)} y = y(2) = 4$.',
        stepBreakdown: [
          { step: 'ĐKXĐ & Tính đạo hàm', status: 'ok', note: 'Tính đúng $y\' = 1 - 4/x^2$ và tìm $x = 2$.' },
          { step: 'Bảng biến thiên & Kết luận', status: 'partial', note: 'Thiếu lập bảng biến thiên trên $(0; +\\infty)$.' },
        ],
        comment: 'Bạn biến đổi đạo hàm và tìm đúng $\\min y = 4$ tại $x = 2$, nhưng chưa lập bảng biến thiên để kết luận chặt chẽ trên $(0; +\\infty)$.',
        errors: ['Thiếu bảng biến thiên hoặc xét dấu $y\'$ trên $(0; +\\infty)$ (-0,25 điểm).'],
        nextTip: 'Khi tìm GTNN trên khoảng mở $(0; +\\infty)$, luôn kiểm tra dấu của $y\'$ bằng BBT.',
      }),
    };
  };
  backend.internals.ai.chat = routerMockChat;

  // Test 3A: `/api/materials/ai-parse-exam`
  const aiParseRes = await backend.request('POST', '/api/materials/ai-parse-exam', {
    rawText: 'Câu 1 đạo hàm x^3... Câu tự luận tìm GTNN y = x + 4/x...',
    grade: 12,
  });
  assert.equal(aiParseRes.status, 200);
  assert.equal(aiParseRes.json.questions.length, 2);
  assert.equal(aiParseRes.json.questions[1].type, 'essay');

  // Test 3B: Materialize exam with MCQ (4 pts) + Essay (6 pts) = 10 pts total
  const examWithEssay = Materials.createExamDocument({
    ownerId: 'uid_minh_anh',
    ownerName: 'Trần Minh Anh',
    title: 'Đề Kiểm Tra Tự Luận Chụp Ảnh AI',
    durationMin: 45,
    sourceType: 'uploaded_exam',
    questions: [
      {
        type: 'mcq',
        level: 1,
        points: 4,
        stem: 'Đạo hàm của $y = x^2$ là:',
        options: ['$2x$', '$x$', '$2$', '$x^2$'],
        correct: 0,
        solution: [{ no: 1, title: 'Giải', md: '$y\' = 2x$.' }],
      },
      {
        type: 'essay',
        level: 3,
        points: 6,
        stem: 'Tìm giá trị nhỏ nhất của $y = x + \\dfrac{4}{x}$ với $x > 0$ (xem gợi ý minh họa bên).',
        figure: {
          kind: 'image',
          src: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/',
          alt: 'Đồ thị minh họa',
        },
        answer: '4',
        solution: [{ no: 1, title: 'Hướng dẫn chấm', md: 'Tính $y\' = 1 - 4/x^2 = 0 \\iff x = 2$ (3đ); lập BBT kết luận GTNN bằng $4$ (3đ).' }],
      },
    ],
  });

  const matRes = await backend.request('POST', '/api/materials/materialize-exam', { exam: examWithEssay });
  assert.equal(matRes.status, 200, JSON.stringify(matRes.json));
  assert.equal(matRes.json.maxScore, 10);

  const startRes = await backend.request('POST', `/api/exams/${matRes.json.sqlExamId}/attempts`, { mode: 'practice' });
  assert.equal(startRes.status, 200);
  const attId = startRes.json.attempt.id;
  const mcqItem = startRes.json.items.find((x) => x.question.type === 'mcq');
  const essayItem = startRes.json.items.find((x) => x.question.type === 'essay');
  assert.ok(mcqItem && essayItem);

  // Answer MCQ right (4 pts) and upload 2 handwritten photos for Essay (no typed text needed!)
  await backend.request('PUT', `/api/attempts/${attId}/answer`, {
    questionId: mcqItem.question.id,
    answer: { choice: 0 },
  });
  const fakeHandwrittenPage1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const fakeHandwrittenPage2 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  const putEssayRes = await backend.request('PUT', `/api/attempts/${attId}/answer`, {
    questionId: essayItem.question.id,
    answer: {
      text: '',
      images: [
        { mime: 'image/png', base64: fakeHandwrittenPage1, dataUrl: 'data:image/png;base64,' + fakeHandwrittenPage1 },
        { mime: 'image/png', base64: fakeHandwrittenPage2, dataUrl: 'data:image/png;base64,' + fakeHandwrittenPage2 },
      ],
    },
  });
  assert.equal(putEssayRes.status, 200);

  // Submit attempt -> MCQ = 4/10, Essay pending self/AI grade
  const subRes = await backend.request('POST', `/api/attempts/${attId}/submit`, {});
  assert.equal(subRes.status, 200);
  assert.equal(subRes.json.attempt.score, 4);
  assert.equal(subRes.json.pendingSelfGrade, 1);
  // Verify saved handwritten images survive round-trip in result rows!
  const subEssayRow = subRes.json.rows.find((r) => r.question.id === essayItem.question.id);
  assert.equal(subEssayRow.answer.images.length, 2, 'Submitted essay answer must retain both handwritten photos');

  // Call Gia sư AI Grading (`/api/nd/ai-grade`)
  capturedAiCalls.length = 0;
  const gradeRes = await backend.request('POST', '/api/nd/ai-grade', {
    attemptId: attId,
    questionId: essayItem.question.id,
  });
  assert.equal(gradeRes.status, 200);
  assert.equal(gradeRes.json.fraction, 0.75);
  assert.equal(gradeRes.json.score, 4.5, '0.75 * 6 points = 4.5 points');
  assert.ok(gradeRes.json.transcribed.includes('\\min'), 'Must return transcribed handwriting from AI Tutor');
  assert.equal(gradeRes.json.errors.length, 1);

  // Verify Vision AI received <= 2 images per message (question figure in msg 1, 2 student photos in msg 2)
  assert.equal(capturedAiCalls.length, 1);
  const visionMsgs = capturedAiCalls[0].messages;
  assert.ok(visionMsgs.every((m) => !m.images || m.images.length <= 2), 'Every AI message must respect <= 2 images gateway limit');
  const totalSentImages = visionMsgs.reduce((s, m) => s + ((m.images && m.images.length) || 0), 0);
  assert.equal(totalSentImages, 3, '1 question figure + 2 handwritten student pages must all reach AI Tutor');

  // Verify total attempt score updated from 4 -> 8.5 / 10 and pendingSelfGrade dropped to 0!
  const afterResult = await backend.request('GET', `/api/attempts/${attId}/result`);
  assert.equal(afterResult.status, 200);
  assert.equal(afterResult.json.attempt.score, 8.5);
  assert.equal(afterResult.json.attempt.score10, 8.5);
  assert.equal(afterResult.json.pendingSelfGrade, 0);

  // Verify GET `/api/nd/ai-grades` returns persisted `transcribed`
  const listGrades = await backend.request('GET', `/api/nd/ai-grades?attemptId=${attId}`);
  assert.equal(listGrades.status, 200);
  assert.equal(listGrades.json.grades.length, 1);
  assert.ok(listGrades.json.grades[0].transcribed.includes('y(2) = 4'));

  // Test 3C: Post-submission photo re-capture (`updateAnswer` + `forceRegrade: true`) with 100% solution!
  backend.internals.ai.chat = async () => ({
    model: 'gemini-2.5-flash',
    text: JSON.stringify({
      fraction: 1,
      transcribed: 'Đã bổ sung bảng biến thiên đầy đủ trên $(0; +\\infty)$, kết luận $\\min y = 4$ tại $x = 2$.',
      comment: 'Lời giải viết tay bổ sung đầy đủ bảng biến thiên và kết luận chính xác tuyệt đối!',
      errors: [],
    }),
  });

  const regradeRes = await backend.request('POST', '/api/nd/ai-grade', {
    attemptId: attId,
    questionId: essayItem.question.id,
    forceRegrade: true,
    updateAnswer: {
      text: 'Em gửi lại ảnh bổ sung bảng biến thiên ạ.',
      images: [{ mime: 'image/png', base64: fakeHandwrittenPage1 }],
    },
  });
  assert.equal(regradeRes.status, 200);
  assert.equal(regradeRes.json.fraction, 1);
  assert.equal(regradeRes.json.score, 6);

  const finalResult = await backend.request('GET', `/api/attempts/${attId}/result`);
  assert.equal(finalResult.json.attempt.score10, 10, 'After full-credit regrade, total exam score must update to 10/10');

  // ---------------------------------------------------------------------------
  // 4. EduSkills-VN Integration: Multi-Code Answer Isolation, AI Matrix Analysis & Exam Code Parsing
  // ---------------------------------------------------------------------------
  assert.ok(EduSkills.GDPT_2018_MAP[12].hk1.length === 3);
  assert.equal(EduSkills.QD764_MATH_STRUCTURE.totalQuestions, 22);
  assert.ok(EduSkills.buildEssayGradingPrompt().includes('AM-GM'));

  const multiCodeKey = `
BẢNG ĐÁP ÁN CÁC MÃ ĐỀ
MÃ ĐỀ 101
PHẦN I: 1A 2B
PHẦN II: Câu 1. Đ-S-Đ-S
PHẦN III: Câu 1: 15

MÃ ĐỀ 102
PHẦN I: 1C 2D
PHẦN II: Câu 1. S-Đ-S-Đ
PHẦN III: Câu 1: 42
`;
  const isolated102 = Materials.parseQuickAnswerSheet(multiCodeKey, '102');
  assert.equal(isolated102.mcqAnswers[1], 2, 'Code 102 Q1 must be C (2), not A (0) from Code 101');
  assert.equal(isolated102.mcqAnswers[2], 3, 'Code 102 Q2 must be D (3)');
  assert.deepEqual(isolated102.tfAnswers[1], [false, true, false, true]);
  assert.equal(isolated102.shortAnswers[1], '42');

  const multiExamText = `
TRƯỜNG THPT NGUYỄN DU
ĐỀ THI THỬ GIỮA KÌ 1 TOÁN 12
Mã đề: 0102
Thời gian làm bài: 60 phút
PHẦN I.
Câu 1. Đạo hàm của $x^2$ là: A. $x$  B. $2$  C. $2x$  D. $x^3$
Câu 2. Giá trị $\\ln e$ bằng: A. $0$  B. $e$  C. $2$  D. $1$
PHẦN II.
Câu 1. Xét $f(x)=x^2$: a) $f(0)=1$. b) $f'(x)=2x$. c) $f(-1)=0$. d) $f(2)=4$.
PHẦN III.
Câu 1. Tính $6 \\times 7$.
`;
  const parsedMulti = Materials.parseExamOrOutlineText(multiExamText, {
    extraAnswerKeyText: multiCodeKey,
  });
  assert.equal(parsedMulti.examCode, '0102');
  assert.equal(parsedMulti.questions[0].correct, 2, '0102 must match Mã đề 102 Q1=C');
  assert.equal(parsedMulti.questions[1].correct, 3, '0102 must match Mã đề 102 Q2=D');
  assert.equal(parsedMulti.questions[3].answer, '42', '0102 must match Mã đề 102 Short Q1=42');

  // Test `/api/materials/ai-parse-exam` returns examCode + pedagogyNotes
  backend.internals.ai.chat = routerMockChat;
  const aiParseCodeRes = await backend.request('POST', '/api/materials/ai-parse-exam', {
    rawText: 'Mã đề: 204\nCâu 1. Đạo hàm x^3...',
    examCode: '204',
    grade: 12,
  });
  assert.equal(aiParseCodeRes.status, 200);
  assert.equal(aiParseCodeRes.json.examCode, '204');
  assert.ok(aiParseCodeRes.json.pedagogyNotes.includes('GDPT 2018'));

  // Test `/api/materials/ai-parse-matrix` with image matrix capture
  const matAiRes = await backend.request('POST', '/api/materials/ai-parse-matrix', {
    rawText: 'Chuyên đề Đạo hàm | Phần I | 4 | 2 | 0 | 0 | 0.25',
    images: [{ mime: 'image/png', base64: fakeHandwrittenPage1 }],
    grade: 12,
    title: 'Ma trận test',
  });
  assert.equal(matAiRes.status, 200, JSON.stringify(matAiRes.json));
  assert.equal(matAiRes.json.matrix.rows.length, 3);
  assert.equal(matAiRes.json.analysis.semester, 'HK1');
  assert.ok(matAiRes.json.analysis.warnings.length >= 1);

  // ---------------------------------------------------------------------------
  // 5. Standalone Per-Question Photo Essay Grading (`/api/nd/ai-grade-standalone`)
  // ---------------------------------------------------------------------------
  const emptyStandalone = await backend.request('POST', '/api/nd/ai-grade-standalone', {
    questionNo: 1,
    maxPoints: 2.0,
    stem: 'Giải phương trình $x^2 - 5x + 6 = 0$.',
    answerText: '',
    studentImages: [],
  });
  assert.equal(emptyStandalone.status, 400, 'Must reject standalone essay grade when neither photo nor text is provided');

  backend.internals.ai.chat = async (opts) => {
    capturedAiCalls.push(opts);
    return {
      model: 'gemini-2.5-flash',
      text: JSON.stringify({
        fraction: 0.75,
        transcribed: '$y\' = 1 - \\frac{4}{x^2} = 0 \\iff x = 2$',
        stepBreakdown: [
          { step: 'Tính đạo hàm & nghiệm', status: 'ok', note: 'Đúng hoàn toàn.' },
          { step: 'Lập BBT & kết luận', status: 'partial', note: 'Thiếu BBT.' },
        ],
        comment: 'Làm đúng hướng, cần bổ sung bảng biến thiên.',
        errors: ['Thiếu bảng biến thiên (-0,5đ).'],
        nextTip: 'Kiểm tra dấu đạo hàm trên từng khoảng.',
      }),
    };
  };

  capturedAiCalls.length = 0;
  const standaloneRes = await backend.request('POST', '/api/nd/ai-grade-standalone', {
    questionNo: 2,
    maxPoints: 2.0,
    stem: '',
    promptImages: [{ mime: 'image/png', base64: fakeHandwrittenPage1 }],
    answerText: '',
    studentImages: [
      { mime: 'image/png', base64: fakeHandwrittenPage1 },
      { mime: 'image/png', base64: fakeHandwrittenPage2 },
    ],
  });
  assert.equal(standaloneRes.status, 200, JSON.stringify(standaloneRes.json));
  assert.equal(standaloneRes.json.questionNo, 2);
  assert.equal(standaloneRes.json.score, 1.5, '0.75 * 2.0 points = 1.5 points');
  assert.equal(standaloneRes.json.maxPoints, 2.0);
  assert.equal(standaloneRes.json.stepBreakdown.length, 2);
  assert.ok(standaloneRes.json.nextTip.includes('đạo hàm'));
  assert.equal(capturedAiCalls.length, 1);
  assert.ok(capturedAiCalls[0].messages.every((m) => !m.images || m.images.length <= 2));

  // ---------------------------------------------------------------------------
  // 6. KaTeX Rendering for Bare LaTeX (`-\infty`, `(2; +\infty)`, `\dfrac`) & PDF Cleaning
  // ---------------------------------------------------------------------------
  const katexLib = require(path.join(rootDir, 'vendor/katex/katex.min.js'));
  const makeRender = require('../js/render.js');
  const mdRender = makeRender(katexLib);

  const bareInput = 'Bảng biến thiên: -\\infty đến +\\infty, ++\\infty∞, nghịch biến trên (-\\infty; -1) và (2; +\\infty), phân số \\dfrac{1}{2}, vectơ \\overrightarrow{AB}, \\(x^2 + 1\\).';
  const renderedHtml = mdRender(bareInput);
  const renderedVisible = renderedHtml.replace(/<annotation[\s\S]*?<\/annotation>/g, '');
  assert.ok(renderedHtml.includes('class="katex"'), 'Must render KaTeX spans for bare LaTeX and delimiters');
  assert.equal(renderedVisible.includes('\\infty'), false, 'Rendered visible HTML must not leak raw \\infty');
  assert.equal(renderedVisible.includes('\\dfrac'), false, 'Rendered visible HTML must not leak raw \\dfrac');
  assert.equal(renderedVisible.includes('\\overrightarrow'), false, 'Rendered visible HTML must not leak raw \\overrightarrow');

  const cleanedPdf = Materials.cleanExtractedExamText('Bảng biến thiên x −∞ -1 2 +∞ và ++∞∞ và $(-\\infty; 0)$.\nA. (-\\infty; -1)   B. (2; +\\infty)');
  assert.ok(cleanedPdf.includes('$-\\infty$'), 'Bare −∞ must be wrapped in $...$');
  assert.ok(cleanedPdf.includes('$+\\infty$'), 'Bare +∞ must be wrapped in $...$');
  assert.ok(cleanedPdf.includes('$(-\\infty; -1)$'), 'Bare interval (-∞; -1) must be wrapped in $...$ without nested $');
  assert.ok(cleanedPdf.includes('$(-\\infty; 0)$'), 'Already wrapped $(-\\infty; 0)$ must stay single-wrapped');
  assert.equal(/\$\([^)$]*\$[^)]*\)/.test(cleanedPdf), false, 'Must never produce nested $ inside wrapped interval');

  // ---------------------------------------------------------------------------
  // 7. Auto-Convert Non-PDF Files (.txt, .html, multi-page JPEG) to Valid PDF
  // ---------------------------------------------------------------------------
  const multiPdfAb = Materials.buildPdfFromJpegPages([
    { base64: fakeHandwrittenPage1, width: 800, height: 1100 },
    { base64: fakeHandwrittenPage2, width: 800, height: 1100 },
  ]);
  const multiPdfStr = Buffer.from(multiPdfAb).toString('latin1');
  assert.ok(multiPdfStr.startsWith('%PDF-1.4'));
  assert.ok(multiPdfStr.includes('/Count 2'));
  assert.ok(multiPdfStr.includes('/Filter /DCTDecode'));
  assert.ok(multiPdfStr.includes('%%EOF'));

  const htmlSample = '<html><body><h1>ĐỀ THI</h1><p>Câu 1. Tính $1+1$.<br>A. 1 &nbsp; B. 2</p></body></html>';
  const htmlPdfRes = await Materials.readUploadedFileInBrowser({
    name: 'de-thi.html',
    size: htmlSample.length,
    type: 'text/html',
    text: async () => htmlSample,
  });
  assert.equal(htmlPdfRes.convertedToPdf, true);
  assert.equal(htmlPdfRes.convertedFrom, 'html');
  assert.equal(htmlPdfRes.filename, 'de-thi.pdf');
  assert.ok(Buffer.from(htmlPdfRes.pdfBuffer).toString('latin1').startsWith('%PDF-1.4'));
  assert.ok(htmlPdfRes.text.includes('Câu 1. Tính $1+1$.'));
}

// ---------------------------------------------------------------------------
// 8. MathType OLE2 + MTEF Decoder, Empty-Option Phần I/II Classification & Table Answer Keys
// ---------------------------------------------------------------------------
{
  function mtefChar(codePoint) {
    const buf = Buffer.alloc(5);
    buf[0] = 2; // CHAR
    buf[1] = 0; // opts
    buf[2] = 3; // typeface
    buf.writeUInt16LE(codePoint, 3);
    return buf;
  }

  // Build synthetic MTEF v5 payload: y=\dfrac{1}{2}(-\infty;2)
  const mtefPayload = Buffer.concat([
    Buffer.from([0x1C, 0x00]), Buffer.alloc(26), // 28-byte EQNOLEFILEHDR
    Buffer.from([5, 1, 0, 5, 0]),                // MTEF v5 header
    Buffer.from('DSMT4\0', 'ascii'),             // application key
    Buffer.from([1]),                            // equation options
    Buffer.from([1, 0]),                         // outer LINE
    mtefChar(0x79),                              // 'y'
    mtefChar(0x3D),                              // '='
    Buffer.from([3, 0, 11, 0, 0]),               // TMPL tmFRACT (11)
    Buffer.from([1, 0]), mtefChar(0x31), Buffer.from([0]), // num '1'
    Buffer.from([1, 0]), mtefChar(0x32), Buffer.from([0]), // den '2'
    Buffer.from([0]),                            // end TMPL
    Buffer.from([3, 0, 1, 0, 0]),                // TMPL tmPAREN (1)
    Buffer.from([1, 0]),
    mtefChar(0x2D), mtefChar(0x221E), mtefChar(0x3B), mtefChar(0x32), // -\infty;2
    Buffer.from([0]),                            // end slot
    Buffer.from([0]),                            // end TMPL
    Buffer.from([0]),                            // end LINE
    Buffer.from([0]),                            // end stream
  ]);

  // Wrap mtefPayload inside an OLE2 Compound Binary File stored in MiniStream
  function buildOle2WithEquationNative(streamBytes) {
    const sectorSize = 512;
    const FREESECT = 0xFFFFFFFF;
    const ENDOFCHAIN = 0xFFFFFFFE;
    const FATSECT = 0xFFFFFFFD;

    // Sectors layout: header | 0: FAT | 1: Directory | 2: MiniFAT | 3+: MiniStream (Root)
    const miniChunks = Math.max(1, Math.ceil(streamBytes.length / 64));
    const miniStreamLen = Math.ceil((miniChunks * 64) / sectorSize) * sectorSize;
    const miniStreamSecs = miniStreamLen / sectorSize;
    const totalSecs = 3 + miniStreamSecs;
    const ole = Buffer.alloc((1 + totalSecs) * sectorSize, 0);

    // Header
    Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]).copy(ole, 0);
    ole.writeUInt16LE(0xFFFE, 28); // BOM
    ole.writeUInt16LE(9, 30);      // sectorShift = 512
    ole.writeUInt16LE(6, 32);      // miniSectorShift = 64
    ole.writeUInt32LE(1, 44);      // numFatSectors
    ole.writeUInt32LE(1, 48);      // firstDirSector = 1
    ole.writeUInt32LE(4096, 56);   // miniStreamCutoff
    ole.writeUInt32LE(2, 60);      // firstMiniFatSector = 2
    ole.writeUInt32LE(1, 64);      // numMiniFatSectors = 1
    ole.writeUInt32LE(ENDOFCHAIN, 68);
    ole.writeUInt32LE(0, 76);      // FAT[0] at sector 0
    for (let i = 1; i < 109; i++) ole.writeUInt32LE(FREESECT, 76 + i * 4);

    // Sector 0: FAT
    const fatOff = 1 * sectorSize;
    ole.fill(0xFF, fatOff, fatOff + sectorSize);
    ole.writeUInt32LE(FATSECT, fatOff + 0 * 4);
    ole.writeUInt32LE(ENDOFCHAIN, fatOff + 1 * 4); // Dir
    ole.writeUInt32LE(ENDOFCHAIN, fatOff + 2 * 4); // MiniFAT
    for (let s = 0; s < miniStreamSecs; s++) {
      ole.writeUInt32LE(s + 1 < miniStreamSecs ? (3 + s + 1) : ENDOFCHAIN, fatOff + (3 + s) * 4);
    }

    // Sector 1: Directory (Entry 0 = Root Entry, Entry 1 = Equation Native)
    const dirOff = 2 * sectorSize;
    function writeDirEntry(slot, name, type, startSec, size) {
      const eOff = dirOff + slot * 128;
      const utf16 = Buffer.from(name + '\0', 'utf16le');
      utf16.copy(ole, eOff);
      ole.writeUInt16LE(utf16.length, eOff + 64);
      ole[eOff + 66] = type;
      ole.writeUInt32LE(startSec, eOff + 116);
      ole.writeUInt32LE(size, eOff + 120);
    }
    writeDirEntry(0, 'Root Entry', 5, 3, miniStreamLen);
    writeDirEntry(1, 'Equation Native', 2, 0, streamBytes.length);

    // Sector 2: MiniFAT
    const mfatOff = 3 * sectorSize;
    ole.fill(0xFF, mfatOff, mfatOff + sectorSize);
    for (let m = 0; m < miniChunks; m++) {
      ole.writeUInt32LE(m + 1 < miniChunks ? m + 1 : ENDOFCHAIN, mfatOff + m * 4);
    }

    // Sector 3+: MiniStream
    streamBytes.copy(ole, 4 * sectorSize);
    return ole;
  }

  const oleBuf = buildOle2WithEquationNative(mtefPayload);
  const extractedEq = Materials.extractOle2Stream(oleBuf, 'Equation Native');
  assert.ok(extractedEq && extractedEq.length === mtefPayload.length, 'extractOle2Stream should recover Equation Native from MiniStream');
  const decodedLatex = Materials.decodeMtefToLatex(extractedEq);
  assert.ok(decodedLatex.includes('\\dfrac{1}{2}'), 'Must decode fraction: ' + decodedLatex);
  assert.ok(decodedLatex.includes('\\infty'), 'Must decode infinity symbol: ' + decodedLatex);

  // Build minimal DOCX containing <w:object><o:OLEObject r:id="rId9"/></w:object> and stray empty table pipes
  function makeZipBuf(files) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    for (const f of files) {
      const nameBytes = Buffer.from(f.name, 'utf8');
      const dataBytes = Buffer.isBuffer(f.data) ? f.data : Buffer.from(f.data, 'utf8');
      const rawDeflated = zlib.deflateRawSync(dataBytes);
      const localHdr = Buffer.alloc(30);
      localHdr.writeUInt32LE(0x04034b50, 0);
      localHdr.writeUInt16LE(20, 4);
      localHdr.writeUInt16LE(8, 8);
      localHdr.writeUInt32LE(rawDeflated.length, 18);
      localHdr.writeUInt32LE(dataBytes.length, 22);
      localHdr.writeUInt16LE(nameBytes.length, 26);

      const centralHdr = Buffer.alloc(46);
      centralHdr.writeUInt32LE(0x02014b50, 0);
      centralHdr.writeUInt16LE(20, 4);
      centralHdr.writeUInt16LE(20, 6);
      centralHdr.writeUInt16LE(8, 10);
      centralHdr.writeUInt32LE(rawDeflated.length, 20);
      centralHdr.writeUInt32LE(dataBytes.length, 24);
      centralHdr.writeUInt16LE(nameBytes.length, 28);
      centralHdr.writeUInt32LE(offset, 42);

      localParts.push(localHdr, nameBytes, rawDeflated);
      centralParts.push(centralHdr, nameBytes);
      offset += localHdr.length + nameBytes.length + rawDeflated.length;
    }
    const cdBuf = Buffer.concat(centralParts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(files.length, 8);
    eocd.writeUInt16LE(files.length, 10);
    eocd.writeUInt32LE(cdBuf.length, 12);
    eocd.writeUInt32LE(offset, 16);
    return Buffer.concat([...localParts, cdBuf, eocd]);
  }

  const oleDocx = makeZipBuf([
    {
      name: 'word/_rels/document.xml.rels',
      data: '<Relationships><Relationship Target="embeddings/oleObject1.bin" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/oleObject" Id="rId9"/></Relationships>',
    },
    {
      name: 'word/embeddings/oleObject1.bin',
      data: oleBuf,
    },
    {
      name: 'word/document.xml',
      data: `<w:document><w:body>
        <w:p><w:r><w:t>PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.</w:t></w:r></w:p>
        <w:p><w:r><w:t>Câu 1. Cho hàm số </w:t></w:r><w:object><o:OLEObject ProgID="Equation.DSMT4" r:id="rId9"/></w:object></w:p>
        <w:p><w:r><w:t>A. 1   B. 2   C. 3   D. 4</w:t></w:r></w:p>
        <w:tbl><w:tr><w:tc><w:p/></w:tc></w:tr></w:tbl>
      </w:body></w:document>`,
    },
  ]);

  const oleDocxRes = await Materials.extractDocxData(
    oleDocx.buffer.slice(oleDocx.byteOffset, oleDocx.byteOffset + oleDocx.byteLength)
  );
  assert.equal(oleDocxRes.mathTypeStats.total, 1);
  assert.equal(oleDocxRes.mathTypeStats.decoded, 1);
  assert.ok(oleDocxRes.text.includes('\\dfrac{1}{2}'), 'DOCX text must embed decoded MathType LaTeX');
  assert.equal(/^\s*\|\s*$/m.test(oleDocxRes.text), false, 'Stray single-pipe lines must be cleaned');

  // Empty-option PHẦN I & PHẦN II must NEVER collapse into PHẦN III `short` (`answer: 0`)
  const brokenMathTypeDocxText = `
Mã đề: 1221
PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.
Câu 1. Cho hàm số có bảng biến thiên như hình vẽ. Hàm số đã cho đồng biến trên khoảng nào dưới đây?
A.   B.
C.   D.

PHẦN II. Câu trắc nghiệm đúng sai.
Câu 1. Cho hàm số như hình vẽ. Xét tính đúng sai:
`;
  const missingOptsParsed = Materials.parseExamOrOutlineText(brokenMathTypeDocxText, { defaultGrade: 12 });
  assert.equal(missingOptsParsed.questions[0].type, 'mcq', 'PHẦN I question with empty A/B/C/D must stay mcq, NOT short');
  assert.equal(missingOptsParsed.questions[0].needsAnswerReview, true);
  assert.equal(missingOptsParsed.questions[1].type, 'tf', 'PHẦN II question without statements must stay tf, NOT short');
  assert.equal(missingOptsParsed.questions[1].needsAnswerReview, true);

  // Table answer key with leading label cells & examCode isolation
  const validNoKeyExam = `
Mã đề: 1221
PHẦN I.
Câu 1. Hàm số $y=x^3$ có mấy cực trị?
A. 0   B. 1   C. 2   D. 3
Câu 2. Đạo hàm của $x^2$ là:
A. $2x$   B. $x$   C. $1$   D. $x^2$
PHẦN II.
Câu 1. Xét hàm số $f(x)=x^2$:
a) $f(0)=0$.
b) $f(1)=2$.
c) $f'(x)=2x$.
d) Hàm số đồng biến trên $\\mathbb{R}$.
PHẦN III.
Câu 1. Giá trị nhỏ nhất của $x^2 + 5$ bằng bao nhiêu?
`;
  const preKey = Materials.parseExamOrOutlineText(validNoKeyExam);
  assert.equal(preKey.questions[0].needsAnswerReview, true);
  assert.equal(preKey.questions[2].needsAnswerReview, true);
  assert.equal(preKey.questions[3].needsAnswerReview, true);

  const tableAnswerKey = `
Mã đề 1221
PHẦN I
Câu | 1 | 2
Đáp án | A | A
PHẦN II
Câu | 1
Đáp án | ĐSĐS
PHẦN III
Câu | 1 | 2
Đáp án | 5 | -1,5

Mã đề 1222
PHẦN I
Câu | 1 | 2
Đáp án | D | D
`;
  const appliedKey = Materials.applyQuickAnswerSheetToQuestions(preKey.questions, tableAnswerKey, '1221');
  assert.equal(appliedKey.updatedCount, 4);
  assert.equal(appliedKey.questions[0].correct, 0);
  assert.equal(appliedKey.questions[1].correct, 0);
  assert.equal(appliedKey.questions[0].needsAnswerReview, undefined);
  assert.deepEqual(appliedKey.questions[2].statements.map((s) => s.truth), [true, false, true, false]);
  assert.equal(appliedKey.questions[2].needsAnswerReview, undefined);
  assert.equal(appliedKey.questions[3].answer, '5');
  assert.equal(appliedKey.questions[3].needsAnswerReview, undefined);

  // ---------------------------------------------------------------------------
  // 9. Firestore 1,048,487-Byte Limit Guard (Single Question > 1.3 MB Image) + MTEF Punctuation Polish
  // ---------------------------------------------------------------------------
  const hugePngDataUrl = 'data:image/png;base64,' + 'A'.repeat(1350000);
  const oversizedExamDoc = Materials.createExamDocument({
    ownerId: 'u_huge',
    title: 'Đề chứa hình vẽ dung lượng > 1.3MB',
    questions: [
      {
        type: 'mcq',
        level: 1,
        stem: 'Câu 1 có hình vẽ lớn hơn 1MB:',
        figure: { kind: 'image', src: hugePngDataUrl, alt: 'BBT lớn' },
        options: ['$M(-2; 3; -4).$', '$M(2; 3; 4).$', '$M(4; -3; 2).$', '$M(2; -3; 4).$'],
        correct: 0,
      },
      {
        type: 'short',
        level: 2,
        stem: 'Câu 2 bình thường',
        answer: '42',
      },
    ],
  });

  const packedHuge = Materials.packForFirestore(oversizedExamDoc);
  assert.ok(packedHuge.chunks.length >= 2, 'Oversized question must be split across multiple subcollection chunks');
  assert.ok(Buffer.byteLength(JSON.stringify(packedHuge.mainDoc), 'utf8') < 1048487, 'mainDoc must stay strictly < 1,048,487 bytes');
  packedHuge.chunks.forEach((ch, ci) => {
    const chBytes = Buffer.byteLength(JSON.stringify(ch), 'utf8');
    assert.ok(chBytes < 1048487, `Chunk ${ci} exceeds Firestore limit: ${chBytes}`);
    assert.ok(ch.items.every((s) => typeof s === 'string' && Buffer.byteLength(s, 'utf8') < 550000), `Every string in chunk ${ci} must stay < 550 KB`);
  });

  const unpackedHuge = Materials.unpackFromFirestore(packedHuge.mainDoc, packedHuge.chunks);
  assert.equal(unpackedHuge.questions.length, 2);
  assert.equal(unpackedHuge.questions[0].figure.src, hugePngDataUrl, 'Reassembled huge image must match byte-for-byte');
  assert.equal(unpackedHuge.questions[1].answer, '42');

  // Verify MTEF punctuation & semicolon formatting: `M(-2;3;-4).` -> `$M(-2; 3; -4)$.`
  const coordMtef = Buffer.concat([
    Buffer.from([0x1C, 0x00]), Buffer.alloc(26),
    Buffer.from([5, 1, 0, 5, 0]),
    Buffer.from('DSMT4\0', 'ascii'),
    Buffer.from([1, 1, 0]),
    ...'M(-2;3;-4).'.split('').map((ch) => mtefChar(ch.charCodeAt(0))),
    Buffer.from([0, 0]),
  ]);
  const coordLatex = Materials.decodeMtefToLatex(coordMtef);
  assert.equal(coordLatex, '$M(-2; 3; -4)$.');

  const katexLib2 = require(path.join(rootDir, 'vendor/katex/katex.min.js'));
  const makeRender2 = require('../js/render.js');
  const mdRender2 = makeRender2(katexLib2);
  const coordHtml = mdRender2(coordLatex);
  assert.ok(coordHtml.includes('class="katex"'));
  assert.equal(coordHtml.replace(/<[^>]+>/g, '').includes('$'), false, 'Rendered KaTeX output must not expose raw $ signs');

  // ---------------------------------------------------------------------------
  // 10. Grouped Frequency Table Auto-Builder, Word <w:tbl> Preservation & Set-Difference (`\\{1\}`) Fix
  // ---------------------------------------------------------------------------
  const verticalGroupedStem = `Khảo sát thời gian tập thể dục trong ngày (đơn vị: phút) của một số học sinh khối 12 thu được mẫu số liệu ghép nhóm như sau:
Thời gian (phút)
[0; 20)
[20; 40)
[40; 60)
[60; 80)
[80; 100)
Số học sinh
5
12
15
8
2
Khoảng biến thiên của mẫu số liệu ghép nhóm trên bằng`;

  const formattedMd = Materials.formatGroupedDataTables(verticalGroupedStem);
  assert.ok(formattedMd.includes('| Thời gian (phút) | $[0; 20)$ | $[20; 40)$ | $[40; 60)$ | $[60; 80)$ | $[80; 100)$ |'));
  assert.ok(formattedMd.includes('| Số học sinh | $5$ | $12$ | $15$ | $8$ | $2$ |'));

  const renderedGroupedHtml = mdRender2(verticalGroupedStem);
  assert.ok(renderedGroupedHtml.includes('<div class="tbl-wrap"><table>'), 'Vertical grouped data must auto-render as HTML table');
  assert.ok(renderedGroupedHtml.includes('Thời gian (phút)'));
  assert.ok(renderedGroupedHtml.includes('Số học sinh'));

  // Word <w:tbl> horizontal table extraction check
  const tblDocx = makeZipBuf([
    { name: 'word/_rels/document.xml.rels', data: '<Relationships/>' },
    {
      name: 'word/document.xml',
      data: `<w:document><w:body>
        <w:p><w:r><w:t>PHẦN I.</w:t></w:r></w:p>
        <w:p><w:r><w:t>Câu 11. Cho mẫu số liệu ghép nhóm:</w:t></w:r></w:p>
        <w:tbl>
          <w:tr><w:tc><w:p><w:r><w:t>Thời gian (phút)</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>[0; 20)</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>[20; 40)</w:t></w:r></w:p></w:tc></w:tr>
          <w:tr><w:tc><w:p><w:r><w:t>Số học sinh</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>5</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>12</w:t></w:r></w:p></w:tc></w:tr>
        </w:tbl>
        <w:p><w:r><w:t>A. 20   B. 40   C. 60   D. 80</w:t></w:r></w:p>
      </w:body></w:document>`,
    },
  ]);
  const tblDocxRes = await Materials.extractDocxData(
    tblDocx.buffer.slice(tblDocx.byteOffset, tblDocx.byteOffset + tblDocx.byteLength)
  );
  assert.ok(tblDocxRes.text.includes('| Thời gian (phút) | [0; 20) | [20; 40) |'), 'Word <w:tbl> grouped table must stay horizontal with GFM separator');
  assert.ok(tblDocxRes.text.includes('| --- | --- | --- |'));

  // Set-difference `D=\mathbb{R}\\{1\}` KaTeX repair + MTEF 0x5C mapping
  const setDiffHtml = mdRender2('Tập xác định của hàm số đã cho là $D=\\mathbb{R}\\\\{1\\}$.');
  assert.ok(setDiffHtml.includes('class="katex"'), 'Set difference must render via KaTeX');
  assert.equal(setDiffHtml.includes('katex-error'), false, 'Must not produce katex-error');
  assert.equal(setDiffHtml.includes('#cc0000'), false, 'Must not fall back to raw red KaTeX error text');
  assert.ok(setDiffHtml.includes('\\setminus'), 'MathML annotation must use \\setminus');

  const setDiffMtef = Buffer.concat([
    Buffer.from([0x1C, 0x00]), Buffer.alloc(26),
    Buffer.from([5, 1, 0, 5, 0]),
    Buffer.from('DSMT4\0', 'ascii'),
    Buffer.from([1, 1, 0]),
    mtefChar(0x44), mtefChar(0x3D), mtefChar(0x211D), mtefChar(0x5C), // D = R \
    Buffer.from([3, 0, 2, 0, 0]), // TMPL tmBRACE (2)
    Buffer.from([1, 0]), mtefChar(0x31), Buffer.from([0]), // {1}
    Buffer.from([0]),
    Buffer.from([0, 0]),
  ]);
  const setDiffLatex = Materials.decodeMtefToLatex(setDiffMtef);
  assert.ok(setDiffLatex.includes('\\setminus'), 'MTEF backslash between sets must decode to \\setminus: ' + setDiffLatex);
}

console.log('ALL EXAM UPLOAD & ESSAY AI GRADING TESTS PASSED!');
