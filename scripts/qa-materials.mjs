#!/usr/bin/env node
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile, stat, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from '@playwright/test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');
const outDir = path.join(root, 'artifacts', 'materials-qa');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.db': 'application/octet-stream',
};

function buildMockAiExamResponse(reqBody) {
  const userContent =
    (Array.isArray(reqBody?.messages) && reqBody.messages[reqBody.messages.length - 1]?.content) || '';
  // Parse the requested slot list embedded in the prompt so the mock AI returns the exact requested count & types
  const mSlots = /\[\s*\{\s*"slotIndex"[\s\S]*?\}\s*\]/.exec(userContent);
  let slots = [
    { type: 'mcq', level: 1, lessonCode: 'g12-ung-dung-dao-ham', topic: 'Ứng dụng đạo hàm' },
    { type: 'tf', level: 2, lessonCode: 'g12-khao-sat-ham-so', topic: 'Khảo sát hàm số' },
    { type: 'short', level: 3, lessonCode: 'g12-ung-dung-dao-ham', topic: 'Tối ưu thực tế' },
  ];
  if (mSlots) {
    try {
      slots = JSON.parse(mSlots[0]);
    } catch {}
  }

  const questions = slots.map((sl, i) => {
    const k = i + 1;
    if (sl.type === 'tf') {
      return {
        type: 'tf',
        level: sl.level || 2,
        lessonCode: sl.lessonCode || 'g12-ung-dung-dao-ham',
        topic: sl.topic || 'Khảo sát hàm số',
        stem: `Cho hàm số $f(x) = x^3 - ${3 * k}x^2 + 2$ xác định trên $\\mathbb{R}$.`,
        statements: [
          { text: `Đạo hàm $f'(x) = 3x^2 - ${6 * k}x$.`, truth: true, explain: 'Đạo hàm đa thức bậc ba.' },
          { text: `Tại $x = 0$, $f(0) = 2$.`, truth: true, explain: 'Thay $x = 0$ vào $f(x)$.' },
          { text: `Hàm số đồng biến trên $(0; ${2 * k})$.`, truth: false, explain: `Trên $(0; ${2 * k})$ ta có $f'(x) < 0$.` },
          { text: `Đồ thị hàm số cắt trục tung tại $(0; 2)$.`, truth: true, explain: 'Tung độ giao điểm là $y = 2$.' },
        ],
        solution: [{ title: 'Phân tích từng mệnh đề', md: `Tính $f'(x) = 3x(x - ${2 * k})$ và xét dấu trên $\\mathbb{R}$.` }],
      };
    }
    if (sl.type === 'short') {
      const val = (k + 3) * (k + 3);
      return {
        type: 'short',
        level: sl.level || 3,
        lessonCode: sl.lessonCode || 'g12-ung-dung-dao-ham',
        topic: sl.topic || 'Tối ưu thực tế',
        stem: `Tìm giá trị lớn nhất của biểu thức $P(x) = -x^2 + ${2 * (k + 3)}x$ với $x \\in \\mathbb{R}$.`,
        answer: String(val),
        solution: [{ title: 'Hoàn bình phương', md: `Ta có $P(x) = -(x - ${k + 3})^2 + ${val} \\le ${val}$.` }],
      };
    }
    return {
      type: 'mcq',
      level: sl.level || 1,
      lessonCode: sl.lessonCode || 'g12-ung-dung-dao-ham',
      topic: sl.topic || 'Ứng dụng đạo hàm',
      stem: `Cho hàm số $y = \\dfrac{${k + 1}x - 1}{x + 2}$. Đường tiệm cận ngang của đồ thị hàm số là:`,
      options: [`$y = ${k + 1}$`, `$x = -2$`, `$y = -2$`, `$y = -\\dfrac{1}{2}$`],
      correct: 0,
      solution: [{ title: 'Tìm giới hạn vô cực', md: `$\\lim_{x \\to \\pm\\infty} y = ${k + 1} \\Rightarrow y = ${k + 1}$.` }],
    };
  });

  return {
    ok: true,
    model: 'gemini-2.5-flash-qa',
    text: JSON.stringify({ questions }),
  };
}

function startServer(dir) {
  const server = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url || '/', 'http://127.0.0.1');
      if (u.pathname === '/ai') {
        if (req.method === 'GET') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, ready: true, requireCode: false, valid: true, label: 'QA Proxy' }));
          return;
        }
        if (req.method === 'POST') {
          const chunks = [];
          for await (const c of req) chunks.push(c);
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(buildMockAiExamResponse(body)));
          return;
        }
      }

      let rel = decodeURIComponent(u.pathname);
      if (rel === '/') rel = '/index.html';
      const safePath = path.resolve(dir, '.' + rel);
      if (!safePath.startsWith(dir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      const st = await stat(safePath);
      const filePath = st.isDirectory() ? path.join(safePath, 'index.html') : safePath;
      const ext = path.extname(filePath).toLowerCase();
      const body = await readFile(filePath);
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

async function launchBrowser() {
  try {
    return await chromium.launch({ channel: 'chromium' });
  } catch {
    return await chromium.launch();
  }
}

const FB_APP = 'export const initializeApp=c=>({c});';
const FB_AUTH =
  'export const getAuth=()=>({currentUser:{uid:"uid_nhatluong",email:"nhatluonggamer@gmail.com",displayName:"Nhật Lương",isAnonymous:false}});' +
  'export const onAuthStateChanged=(a,cb)=>{cb({uid:"uid_nhatluong",email:"nhatluonggamer@gmail.com",emailVerified:true,displayName:"Nhật Lương",isAnonymous:false});};' +
  'export const signInAnonymously=async()=>({user:{uid:"uid_anon",isAnonymous:true}});export const signOut=async()=>{};export const updateProfile=async()=>{};' +
  'export class GoogleAuthProvider{}export const EmailAuthProvider={credential:(e,p)=>({e,p})};export const linkWithCredential=async(u)=>({user:u});export const linkWithPopup=async(u)=>({user:u});export const sendEmailVerification=async()=>{};';
const FB_ST = 'export const getStorage=()=>({});';
const FB_FS = `const db=(globalThis.__db=globalThis.__db||{
  'userProfiles/uid_nhatluong':{uid:'uid_nhatluong',name:'Nhật Lương',email:'nhatluonggamer@gmail.com',className:'12A1',school:'THPT Nguyễn Du',createdAt:1},
  'ecoPublic/uid_nhatluong':{uid:'uid_nhatluong',hidden:false,name:'Nhật Lương',className:'12A1',school:'THPT Nguyễn Du',hiRank:5,pr:88.5,rank:5,mastered:14,attempts:9,best10:9.6},
  'eco/uid_nhatluong':{pp:500,wm:200,ppTotal:500,ppSeason:0,season:'S0',updatedAt:1,createdAt:1},
  'user_exams/uexam_peer_minhkhoa':{
    id:'uexam_peer_minhkhoa',
    ownerId:'uid_minhkhoa',
    ownerName:'Trần Minh Khoa',
    title:'Đề giao lưu Đạo hàm Lớp 12 — Cùng giải cuối tuần',
    grade:12,
    durationMin:30,
    maxScore:0.5,
    sourceType:'uploaded_exam',
    parentOutlineId:null,
    parentExamId:null,
    matrixSnapshot:{id:'m_peer',title:'Ma trận giao lưu',durationMin:30,rows:[{id:'r1',topic:'Ứng dụng đạo hàm',lessonCode:'g12-ung-dung-dao-ham',format:'mcq',counts:{1:2,2:0,3:0,4:0},pointsEach:0.25}]},
    scoring:{mcq:0.25,tf:[0,0.1,0.25,0.5,1],short:0.5,essay:1},
    visibility:'public',
    questionCount:2,
    aiModel:'',
    repairedAttempts:0,
    shortfalls:[],
    relaxed:[],
    questionsInline:[
      {id:'peer_q1',type:'mcq',level:1,lessonCode:'g12-ung-dung-dao-ham',topic:'Cực trị',points:0.25,stem:'Hàm số $y = x^3 - 3x + 2$ đạt cực đại tại điểm nào?',options:['$x = -1$','$x = 1$','$x = 0$','$x = 2$'],correct:0,solution:[{no:1,title:'Lời giải',md:'$y\\x27 = 3x^2 - 3 = 0 \\\\iff x = \\\\pm 1$, đổi dấu $+$ sang $-$ qua $x = -1$.'}]},
      {id:'peer_q2',type:'mcq',level:1,lessonCode:'g12-khao-sat-ham-so',topic:'Tiệm cận',points:0.25,stem:'Tiệm cận ngang của đồ thị hàm số $y = \\\\dfrac{2x + 1}{x - 1}$ là:',options:['$y = 2$','$x = 1$','$y = -1$','$y = 1$'],correct:0,solution:[{no:1,title:'Lời giải',md:'$\\\\lim_{x \\\\to \\\\pm\\\\infty} y = 2$.'}]}
    ],
    chunkCount:0,
    createdAt:1795700000000,
    updatedAt:1795700000000
  },
  'user_exams/uexam_peer_minhkhoa/solvers/uid_minhkhoa':{
    uid:'uid_minhkhoa',
    examId:'uexam_peer_minhkhoa',
    userName:'Trần Minh Khoa',
    bestScore10:5,
    lastScore10:5,
    bestDurationSec:120,
    correctCount:1,
    totalQuestions:2,
    attemptsCount:1,
    updatedAt:1795700100000
  }
});
const P=a=>a.join('/');export const getFirestore=()=>({});export const doc=(d,...a)=>({k:a.length===1?a[0]:P(a)});export const collection=(d,...a)=>({c:P(a)});export const orderBy=(f,dir)=>({o:[f,dir]});export const limit=n=>({l:n});export const where=(f,op,v)=>({w:[f,op,v]});export const query=(c,...m)=>Object.assign({},c,{m});
const kids=c=>Object.keys(db).filter(k=>k.startsWith(c+'/')&&k.slice(c.length+1).indexOf('/')<0);
export const getDocs=async(q)=>{let ks=kids(q.c);let rows=ks.map(k=>({id:k.split('/').pop(),data:()=>db[k],ref:{k}}));if(q.m){for(const mod of q.m){if(mod&&mod.w){const[f,op,v]=mod.w;if(op==='==')rows=rows.filter(r=>r.data()&&r.data()[f]===v);}}}return{docs:rows,forEach:f=>rows.forEach(f),size:rows.length,empty:!rows.length};};
export const getDoc=async(r)=>({exists:()=>!!db[r.k],data:()=>db[r.k],id:r.k.split('/').pop()});
export const setDoc=async(r,d,o)=>{db[r.k]=(o&&o.merge)?Object.assign({},db[r.k]||{},d):d;};
export const deleteDoc=async(r)=>{delete db[r.k];};
export const updateDoc=async(r,d)=>{db[r.k]=Object.assign({},db[r.k]||{},d);};
export const serverTimestamp=()=>Date.now();
export const runTransaction=async(d,fn)=>{const tx={get:async r=>({exists:()=>!!db[r.k],data:()=>db[r.k],id:r.k.split('/').pop()}),set:(r,v,o)=>{db[r.k]=(o&&o.merge)?Object.assign({},db[r.k]||{},v):v;return tx;},update:(r,v)=>{db[r.k]=Object.assign({},db[r.k]||{},v);return tx;},delete:(r)=>{delete db[r.k];return tx;}};return await fn(tx);};
export const onSnapshot=(q,cb)=>{setTimeout(()=>cb({docs:[]}),20);return ()=>{};};
export const addDoc=async()=>({});export const getCountFromServer=async()=>({data:()=>({count:0})});export const writeBatch=()=>({set:()=>({}),update:()=>({}),delete:()=>({}),commit:async()=>{}});export const increment=n=>n;export const arrayUnion=(...a)=>a;export const startAfter=()=>({});`;

function installRouteMocks(context) {
  return context.route('**/*', (route) => {
    const u = route.request().url();
    if (u.includes('gstatic.com/firebasejs')) {
      const body = u.includes('firebase-app')
        ? FB_APP
        : u.includes('firebase-auth')
          ? FB_AUTH
          : u.includes('storage')
            ? FB_ST
            : FB_FS;
      return route.fulfill({
        status: 200,
        contentType: 'text/javascript',
        body,
        headers: { 'access-control-allow-origin': '*' },
      });
    }
    if (u.startsWith('http://127.0.0.1')) return route.continue();
    return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
  });
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const server = await startServer(distDir);
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const browser = await launchBrowser();
  const EXACT_TITLE = 'Đề thi giữa kì lớp 12 trường THPT Nguyễn Du năm học 2026-2027';

  try {
    // =========================================================================
    // 1. Desktop E2E Flow (1280x800): Nguyễn Du Exam + Retake + Outline Upload + Matrix + AI Generation
    // =========================================================================
    const deskCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await installRouteMocks(deskCtx);
    const page = await deskCtx.newPage();
    const deskErrors = [];
    const notFound = [];

    page.on('console', (m) => {
      if (m.type() === 'error' && !/fonts\.googleapis|fonts\.gstatic/i.test(m.text())) {
        deskErrors.push(m.text());
      }
    });
    page.on('pageerror', (e) => deskErrors.push(e.message));
    page.on('response', (r) => {
      if (r.url().startsWith(baseUrl) && r.status() >= 400) notFound.push(`${r.status()} ${r.url()}`);
    });

    // A. Open Exam Library (#/exams) & verify the 2 giant banners are removed while normal templates & exam table work cleanly
    await page.goto(`${baseUrl}/#/exams`, { waitUntil: 'networkidle' });
    await page.locator('table.t').waitFor({ state: 'visible', timeout: 15000 });
    assert.equal(await page.locator('.mat-featured-nd').count(), 0, 'Large featured banner 1 must be removed');
    assert.equal(await page.locator('.nd-hero').count(), 0, 'Large featured banner 2 (ndCard) must be removed');
    const examsPageText = await page.locator('#main').innerText();
    assert.ok(!examsPageText.includes('LUYỆN THI GIỮA KÌ 1 TRƯỜNG THPT NGUYỄN DU'), 'Legacy big Nguyễn Du banner must not appear on #/exams');
    assert.ok(examsPageText.includes(EXACT_TITLE), `Standard exam table must still list "${EXACT_TITLE}" normally`);
    await page.screenshot({ path: path.join(outDir, 'desktop-exams-nguyendu.png') });

    // B. Open `Đề thi giữa kì lớp 12 trường THPT Nguyễn Du năm học 2026-2027` from the normal "Đề của tôi" row and launch Focus Mode
    const ndRow = page.locator('table.t tbody tr', { hasText: EXACT_TITLE });
    await ndRow.locator('a', { hasText: 'Mở đề' }).click();
    await page.waitForURL(/#\/exam\/\d+/, { timeout: 10000 });
    await page.locator('button.pri', { hasText: 'Làm bài' }).click();
    await page.waitForURL(/#\/attempt\/\d+/, { timeout: 10000 });
    await page.locator('.xbar').waitFor({ state: 'visible' });
    const attemptHeader = await page.locator('.xbar').innerText();
    assert.ok(attemptHeader.includes(EXACT_TITLE), 'Focus Mode top bar must show exact Nguyễn Du exam title');

    // Pick first option on Q1, then submit exam
    const firstOpt = page.locator('.opt').first();
    if (await firstOpt.count()) await firstOpt.click();
    await page.locator('aside.side button', { hasText: 'Nộp bài' }).click();
    await page.locator('.modal button.pri', { hasText: 'Nộp bài' }).click();
    await page.waitForURL(/#\/result\/\d+/, { timeout: 10000 });
    await page.locator('.res-sum').waitFor({ state: 'visible' });

    // C. Trigger Retake ("Tự làm lại toàn bộ đề") and submit Attempt #2, then inspect Attempt Comparison Table
    await page.locator('button', { hasText: 'Tự làm lại toàn bộ đề' }).click();
    await page.waitForURL(/#\/attempt\/\d+/, { timeout: 10000 });
    await page.locator('aside.side button', { hasText: 'Nộp bài' }).click();
    await page.locator('.modal button.pri', { hasText: 'Nộp bài' }).click();
    await page.waitForURL(/#\/result\/\d+/, { timeout: 10000 });
    await page.locator('a', { hasText: 'Về đề' }).click();
    await page.waitForURL(/#\/exam\/\d+/, { timeout: 10000 });
    await page.locator('.mat-history-tbl').waitFor({ state: 'visible' });
    const historyRows = await page.locator('.mat-history-tbl tbody tr').count();
    assert.ok(historyRows >= 2, `Expected >= 2 attempt rows after retake, got ${historyRows}`);

    // D. Navigate to `#/materials` -> Upload Outline + Custom Matrix + KaTeX Preview + Save to Firebase
    await page.goto(`${baseUrl}/#/materials?tab=upload_outline`, { waitUntil: 'networkidle' });
    await page.locator('button', { hasText: 'Nạp mẫu Đề cương Toán 12' }).click();
    await page.locator('.mat-q-render .katex').first().waitFor({ state: 'visible', timeout: 10000 });
    // Sync matrix to parsed outline questions so counts match tightly
    await page.locator('button', { hasText: 'Đồng bộ Ma trận theo danh sách câu hỏi' }).click();
    await page.screenshot({ path: path.join(outDir, 'desktop-outline-preview.png'), fullPage: false });
    await page.locator('button', { hasText: 'Lưu Đề cương lên Firebase' }).click();

    // Switch to "Kho đề của tôi" tab and verify both Nguyễn Du exam and uploaded Outline are listed
    await page.goto(`${baseUrl}/#/materials`, { waitUntil: 'networkidle' });
    await page.locator('.mat-item-card').first().waitFor({ state: 'visible', timeout: 10000 });
    const allCardsText = await page.locator('.mat-page').innerText();
    assert.ok(allCardsText.includes(EXACT_TITLE));
    assert.ok(allCardsText.includes('Đề cương mẫu Chương I Toán 12'));

    // E. Trigger "AI tạo đề mới" on the uploaded Outline and verify Firebase `user_exams` save!
    const outlineCard = page.locator('.mat-item-card', { hasText: 'Đề cương mẫu Chương I Toán 12' });
    await outlineCard.locator('button', { hasText: 'AI tạo đề mới' }).click();
    await page.locator('.modal').waitFor({ state: 'visible' });
    await page.locator('.modal button.pri', { hasText: 'Bắt đầu tạo đề bằng AI' }).click();
    await page.locator('.modal button.pri', { hasText: 'Làm đề AI ngay' }).waitFor({ state: 'visible', timeout: 15000 });
    await page.screenshot({ path: path.join(outDir, 'desktop-ai-generated.png') });

    // Verify Firestore mock (`window.__db`) holds `user_outlines/*`, `user_exams/*` (official + AI), and `exam_attempts/*`!
    const dbKeys = await page.evaluate(() => Object.keys(window.__db || {}));
    assert.ok(dbKeys.some((k) => k.startsWith('user_outlines/')), 'Firestore must store user_outlines/*');
    assert.ok(dbKeys.includes('user_exams/official_nguyendu_gk1_2026_2027'), 'Firestore must store official Nguyễn Du exam');
    assert.ok(
      dbKeys.filter((k) => k.startsWith('user_exams/')).length >= 2,
      'Firestore must store newly generated AI exam alongside official exam'
    );
    assert.ok(dbKeys.some((k) => k.startsWith('exam_attempts/')), 'Firestore must store exam_attempts/*');

    // Launch the newly AI-generated exam straight into Focus Mode!
    await page.locator('.modal button.pri', { hasText: 'Làm đề AI ngay' }).click();
    await page.waitForURL(/#\/attempt\/\d+/, { timeout: 10000 });
    await page.locator('.katex').first().waitFor({ state: 'visible' });

    // F. Public / Private Upload & Multi-User Collaborative Solving Flow (#/materials?tab=community & #/shared-exam/:id)
    await page.goto(`${baseUrl}/#/materials?tab=community`, { waitUntil: 'networkidle' });
    await page.locator('.mat-item-card', { hasText: 'Đề giao lưu Đạo hàm Lớp 12' }).waitFor({ state: 'visible', timeout: 10000 });
    const commText = await page.locator('#main').innerText();
    assert.ok(commText.includes('Trần Minh Khoa'), 'Community tab must show peer author name');
    await page.screenshot({ path: path.join(outDir, 'desktop-community-exams.png') });

    // Open Shared Exam Room (#/shared-exam/uexam_peer_minhkhoa), solve it, and verify both solvers appear ranked!
    await page
      .locator('.mat-item-card', { hasText: 'Đề giao lưu Đạo hàm Lớp 12' })
      .locator('a', { hasText: 'Phòng đề & BXH' })
      .click();
    await page.waitForURL(/#\/shared-exam\/uexam_peer_minhkhoa/, { timeout: 10000 });
    await page.locator('.mat-solvers-tbl').waitFor({ state: 'visible' });
    await page.locator('button.pri', { hasText: 'Vào giải đề ngay' }).click();
    await page.waitForURL(/#\/attempt\/\d+/, { timeout: 10000 });
    // Answer Q1 & Q2 right (option 0 on both) and submit
    await page.locator('.opt').first().click();
    await page.locator('.xfoot button', { hasText: 'Câu sau' }).click();
    await page.locator('.opt').first().click();
    await page.locator('aside.side button', { hasText: 'Nộp bài' }).click();
    await page.locator('.modal button.pri', { hasText: 'Nộp bài' }).click();
    await page.waitForURL(/#\/result\/\d+/, { timeout: 10000 });

    // Jump straight from Result page to Shared Exam Leaderboard via "Phòng đề & BXH cùng giải"
    await page.locator('a', { hasText: 'Phòng đề & BXH cùng giải' }).click();
    await page.waitForURL(/#\/shared-exam\/uexam_peer_minhkhoa/, { timeout: 10000 });
    await page.locator('.mat-solvers-tbl').waitFor({ state: 'visible' });
    const solverRowsText = await page.locator('.mat-solvers-tbl').innerText();
    assert.ok(solverRowsText.includes('Nhật Lương') && solverRowsText.includes('Trần Minh Khoa'), 'Both collaborative solvers must appear on the shared exam leaderboard');
    await page.screenshot({ path: path.join(outDir, 'desktop-shared-exam-leaderboard.png') });

    // Upload user's own exam as Public ("Công khai (Cùng giải)") and test 1-click Private <-> Public toggle
    await page.goto(`${baseUrl}/#/materials?tab=upload_exam`, { waitUntil: 'networkidle' });
    await page.locator('.mat-vis-opt[data-vis="public"]').click();
    await page.locator('button', { hasText: 'Nạp mẫu Đề thi chuẩn 2025' }).click();
    await page.locator('.mat-q-render .katex').first().waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('button', { hasText: 'Lưu Đề thi lên Firebase' }).click();
    await page.waitForURL(/#\/shared-exam\/uexam_/, { timeout: 10000 });
    assert.ok((await page.locator('#main').innerText()).includes('Công khai · Mọi người cùng giải'));
    // Toggle to Private and back to Public
    await page.locator('button', { hasText: 'Đặt về Riêng tư' }).click();
    await page.locator('span.tag', { hasText: 'Riêng tư · Chỉ mình bạn xem được' }).waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('button', { hasText: 'Bật Công khai để cùng giải' }).click();
    await page.locator('span.tag', { hasText: 'Công khai · Mọi người cùng giải' }).waitFor({ state: 'visible', timeout: 10000 });

    assert.deepEqual(deskErrors, [], `Desktop console/page errors: ${JSON.stringify(deskErrors)}`);
    assert.deepEqual(notFound, [], `404/error responses: ${JSON.stringify(notFound)}`);
    await deskCtx.close();

    // =========================================================================
    // 2. Mobile Responsive & KaTeX Overflow Audit (375x812 iPhone Viewport)
    // =========================================================================
    const mobCtx = await browser.newContext({
      ...devices['iPhone 13 Mini'],
      viewport: { width: 375, height: 812 },
    });
    await installRouteMocks(mobCtx);
    const mobPage = await mobCtx.newPage();
    const mobErrors = [];
    mobPage.on('pageerror', (e) => mobErrors.push(e.message));

    await mobPage.goto(`${baseUrl}/#/materials`, { waitUntil: 'networkidle' });
    await mobPage.locator('.mat-item-card').first().waitFor({ state: 'visible', timeout: 15000 });
    const libOverflow = await mobPage.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    assert.ok(
      libOverflow.scrollWidth <= libOverflow.innerWidth + 1,
      `Mobile #/materials horizontal overflow: ${JSON.stringify(libOverflow)}`
    );
    await mobPage.screenshot({ path: path.join(outDir, 'mobile-materials-library.png') });

    await mobPage.goto(`${baseUrl}/#/materials?tab=upload_outline`, { waitUntil: 'networkidle' });
    await mobPage.locator('button', { hasText: 'Nạp mẫu Đề cương Toán 12' }).click();
    await mobPage.locator('.mat-q-render .katex').first().waitFor({ state: 'visible', timeout: 10000 });
    const previewOverflow = await mobPage.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    assert.ok(
      previewOverflow.scrollWidth <= previewOverflow.innerWidth + 1,
      `Mobile Outline + KaTeX preview horizontal overflow: ${JSON.stringify(previewOverflow)}`
    );
    await mobPage.screenshot({ path: path.join(outDir, 'mobile-matrix-katex.png') });
    assert.deepEqual(mobErrors, [], `Mobile page errors: ${JSON.stringify(mobErrors)}`);
    await mobCtx.close();

    const report = {
      passed: true,
      exactNguyenDuTitleVerified: EXACT_TITLE,
      retakeHistoryRows: historyRows,
      firestoreSavedKeys: dbKeys,
      mobileLibraryViewport: libOverflow,
      mobilePreviewViewport: previewOverflow,
    };
    await writeFile(path.join(outDir, 'materials-qa-report.json'), JSON.stringify(report, null, 2));
    console.log('MATERIALS_E2E_QA_PASSED:', JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
