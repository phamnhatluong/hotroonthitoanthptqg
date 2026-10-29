// Công cụ "Phát hiện gian lận thi cử" (#/cheat) trong Chromium: camera GIẢ + bộ nhận diện GIẢ (window.__mode: normal|bow|turn|none).
// Chạy: python3 -m http.server 8123 rồi CHROME=... node tests/cheat-ui.js
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const BASE = 'http://localhost:8123/'; let pass = 0, fail = 0; const ok = (c, n, x) => { c ? (pass++, console.log('PASS', n)) : (fail++, console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x).slice(0, 300))); };
const STUB = `
const L = (x, y, v) => ({ x, y, visibility: v });
function pose(m) { const a = Array.from({ length: 33 }, () => L(0, 0, 0)); a[11] = L(0.35, 0.6, 0.95); a[12] = L(0.65, 0.6, 0.95);
  if (m === 'normal') { a[0] = L(0.5, 0.45, 0.95); a[7] = L(0.44, 0.43, 0.9); a[8] = L(0.56, 0.43, 0.9); }
  if (m === 'bow') { a[0] = L(0.5, 0.66, 0.95); a[7] = L(0.44, 0.55, 0.9); a[8] = L(0.56, 0.55, 0.9); }
  if (m === 'turn') { /* thấy vai nhưng không thấy mặt */ }
  return a; }
export const FilesetResolver = { forVisionTasks: async () => ({}) };
export const PoseLandmarker = { createFromOptions: async () => ({
  detectForVideo: (v) => { const m = window.__mode || (v.currentTime >= 2 && v.currentTime <= 7 ? 'bow' : 'normal'); return { landmarks: m === 'none' ? [] : [pose(m)] }; },
  close: () => { window.__closed = (window.__closed || 0) + 1; } }) };`;
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await br.newContext({ viewport: { width: 1200, height: 900 }, permissions: ['camera'], acceptDownloads: true }); const pg = await ctx.newPage(); const errs = []; const posts = [];
  pg.on('pageerror', e => errs.push(String(e))); pg.on('request', r => { if (r.method() === 'POST' && !/localhost:8123/.test(r.url())) posts.push(r.url()); });
  await pg.route('**/vendor/mediapipe/vision_bundle.mjs', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: STUB }));
  await pg.goto(BASE + '#/'); await pg.waitForFunction(() => window.App && App.state && App.state.user, null, { timeout: 15000 });
  // đứng trong kho "Công cụ" ở thanh bên
  const nav = await pg.$$eval('nav a, .sidebar a, aside a', as => as.map(a => [a.textContent.trim(), a.getAttribute('href')]));
  ok(nav.some(([t, h]) => /Phát hiện gian lận/.test(t) && h === '#/cheat'), 'mục "Phát hiện gian lận" (trang đầy đủ tên: Phát hiện gian lận thi cử) nằm trong thanh bên Công cụ', nav.slice(0, 14));
  await pg.click('a[href="#/cheat"]'); await pg.waitForSelector('#cd-consent', { timeout: 10000 });
  ok(/Phát hiện gian lận thi cử/.test(await pg.innerText('h1')), 'trang có tiêu đề "Phát hiện gian lận thi cử"');
  ok(/KHÔNG phải kết luận gian lận/.test(await pg.innerText('#main')), 'có cảnh báo: chỉ là dấu hiệu, không phải kết luận');
  // chưa đồng ý → không mở camera
  await pg.evaluate(() => { window.__gum = 0; const o = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = function () { window.__gum++; return o.apply(null, arguments); }; });
  await pg.click('button.btn.pri:text-is("Bật camera")'); ok(await pg.evaluate(() => window.__gum === 0), 'chưa tích đồng ý → KHÔNG gọi getUserMedia');
  await pg.check('#cd-consent'); await pg.evaluate(() => { window.__mode = 'normal'; }); await pg.click('button.btn.pri:text-is("Bật camera")');
  await pg.waitForSelector('[role=status].tag.ok', { timeout: 15000 }); ok(await pg.evaluate(() => window.__gum === 1 && !!document.querySelector('.cd-v').srcObject && document.querySelector('.cd-v').srcObject.getAudioTracks().length === 0), 'bật camera: chỉ lấy hình, không lấy tiếng');
  ok(/Bình thường/.test(await pg.innerText('[role=status].tag')), 'tư thế bình thường → trạng thái "Bình thường"');
  // cúi thấp
  await pg.evaluate(() => { window.__mode = 'bow'; }); await pg.waitForFunction(() => /Cúi thấp/.test(document.querySelector('span.tag[role=status]').textContent), null, { timeout: 5000 }); ok(true, 'cúi → trạng thái tức thời "Cúi thấp khỏi bàn"');
  await pg.waitForSelector('table.t tbody tr', { timeout: 8000 }); let rows = await pg.$$eval('table.t tbody tr', t => t.map(r => [...r.children].map(c => c.innerText.trim())));
  ok(rows.length === 1 && rows[0][1] === 'Cúi thấp khỏi bàn', 'cúi kéo dài → ghi đúng 1 mốc "Cúi thấp khỏi bàn"', rows);
  // quay ra sau
  await pg.evaluate(() => { window.__mode = 'turn'; }); await pg.waitForFunction(() => [...document.querySelectorAll('table.t tbody tr')].some(r => /Quay ra sau/.test(r.textContent)), null, { timeout: 8000 }); ok(true, 'quay ra sau → ghi mốc "Quay ra sau / không thấy mặt"');
  await pg.evaluate(() => { window.__mode = 'none'; }); await pg.waitForFunction(() => /Không thấy người/.test(document.querySelector('span.tag[role=status]').textContent), null, { timeout: 5000 }); ok(true, 'không có ai trong khung → "Không thấy người trong khung"');
  const stat = await pg.innerText('#main'); ok(/Cúi thấp\s*\n?\s*1/.test(stat) && /Quay ra sau\s*\n?\s*1/.test(stat), 'thẻ thống kê đếm đúng (cúi 1, quay ra sau 1)');
  const [d] = await Promise.all([pg.waitForEvent('download'), pg.click('button:text-is("Tải CSV")')]); const csv = fs.readFileSync(await d.path(), 'utf8');
  ok(/cúi xuống/.test(csv) && /quay ra sau/.test(csv) && !/data:image/.test(csv), 'tải CSV được, không chứa ảnh');
  await pg.click('button.btn:text-is("Dừng")'); await pg.waitForTimeout(400);
  ok(await pg.evaluate(() => !document.querySelector('.cd-v').srcObject && window.__closed >= 1), 'bấm Dừng → tắt camera, đóng bộ nhận diện');
  // rời trang khi đang chạy → tự tắt camera
  await pg.evaluate(() => { window.__closed = 0; window.__mode = 'normal'; }); await pg.check('#cd-consent'); await pg.click('button.btn.pri:text-is("Bật camera")'); await pg.waitForSelector('[role=status].tag.ok', { timeout: 15000 });
  await pg.goto(BASE + '#/stats'); await pg.waitForTimeout(1500); ok(await pg.evaluate(() => window.__closed >= 1), 'đang chạy mà rời trang → camera tự tắt');
  // tab video quay sẵn dùng chung bộ phân tích
  await pg.goto(BASE + '#/cheat'); await pg.waitForSelector('#cd-consent'); await pg.click('button.btn:text-is("Video quay sẵn")'); await pg.waitForSelector('input[type=file]');
  await pg.evaluate(() => { delete window.__mode; }); await pg.setInputFiles('input[type=file]', path.join(__dirname, 'fixtures/test8s.webm')); await pg.click('button.btn.pri:text-is("Phân tích")'); await pg.waitForSelector('text=Tải CSV', { timeout: 90000 });
  rows = await pg.$$eval('table.t tbody tr', t => t.map(r => r.children[0].innerText.trim())); ok(rows.join() === '00:02,00:05', 'tab "Video quay sẵn" cho đúng 2 mốc 00:02 và 00:05', rows);
  // tab Quản trị vẫn dùng được (cùng bộ giao diện)
  await pg.goto(BASE + '#/admin/video'); await pg.waitForSelector('input[type=file]', { timeout: 15000 }); ok(/hoàn toàn trên trình duyệt/.test(await pg.innerText('#main')), 'Quản trị → Phân tích video vẫn hoạt động');
  ok(posts.length === 0, 'không có POST nào ra ngoài máy chủ', posts); ok(errs.length === 0, 'không có lỗi JS', errs);
  console.log(`\n${pass} PASS / ${fail} FAIL`); await br.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(1); });
