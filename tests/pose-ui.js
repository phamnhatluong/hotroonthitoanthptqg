// Kiểm thử giao diện camera tư thế trong Chromium: camera GIẢ của Chromium + bộ nhận diện GIẢ (thay vision_bundle.mjs bằng page.route).
// Chạy: python3 -m http.server 8123  rồi  CHROME=/đường/dẫn/chrome node tests/pose-ui.js
// Không kiểm thử được: model MediaPipe thật, camera thật, độ chính xác nhận diện (xem TEST-REPORT.md).
const { chromium } = require('playwright');
const BASE = 'http://localhost:8123/';
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? (pass++, console.log('PASS', n)) : (fail++, console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x))); };

// Bộ nhận diện giả: trả 1 người; chế độ do window.__mode quyết định (normal | bow | none)
const STUB = `
const L = (x, y, v) => ({ x, y, visibility: v });
function pose(mode) {
  const a = Array.from({ length: 33 }, () => L(0, 0, 0));
  a[11] = L(0.35, 0.6, 0.95); a[12] = L(0.65, 0.6, 0.95);
  if (mode === 'normal') { a[0] = L(0.5, 0.45, 0.95); a[7] = L(0.44, 0.43, 0.9); a[8] = L(0.56, 0.43, 0.9); }
  if (mode === 'bow')    { a[0] = L(0.5, 0.66, 0.95); a[7] = L(0.44, 0.55, 0.9); a[8] = L(0.56, 0.55, 0.9); }
  return a;
}
export const FilesetResolver = { forVisionTasks: async (p) => { (window.__stubLog = window.__stubLog || []).push('wasm:' + p); return {}; } };
export const PoseLandmarker = { createFromOptions: async (fs, o) => { (window.__stubLog = window.__stubLog || []).push('opts:' + JSON.stringify({ n: o.numPoses, d: o.baseOptions.delegate, m: o.baseOptions.modelAssetPath.split('/').slice(-3).join('/'), r: o.runningMode }));
  return { detectForVideo: () => { const m = window.__mode || 'normal'; return { landmarks: m === 'none' ? [] : [pose(m)] }; }, close: () => { window.__closed = true; } }; } };
`;

(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await br.newContext({ viewport: { width: 390, height: 900 }, permissions: ['camera'] }); const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  let framesLeft = 0; pg.on('request', rq => { if (rq.method() === 'POST' && /\/(ai|upload|frame|live)/.test(new URL(rq.url()).pathname)) framesLeft++; });
  await pg.route('**/vendor/mediapipe/vision_bundle.mjs', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: STUB }));
  await pg.goto(BASE + '#/'); await pg.waitForFunction(() => window.App && App.state && App.state.user, null, { timeout: 15000 });
  const mk = () => pg.evaluate(async () => {
    const ex = await App.post('/api/exams', { config: { name: 'Thi thử camera', grade: 10, count: { mcq: 6 }, durationMin: 20, mode: 'strict' } });
    const at = await App.post('/api/exams/' + ex.id + '/attempts', { mode: 'exam' }); return at.attemptId || at.id || (at.attempt && at.attempt.id);
  });
  const events = (aid) => pg.evaluate(async (id) => { const r = await App.get('/api/proctor/attempt/' + id); const s = r.session || r; return { types: s.events.map(e => e.type), warnings: s.warnings, chain: s.chainIntact, ev: s.events }; }, aid);

  // ---- A. Có đồng ý camera
  let aid = await mk(); await pg.goto(BASE + '#/attempt/' + aid); await pg.waitForSelector('#prc', { timeout: 15000 });
  const gateTxt = await pg.evaluate(() => document.getElementById('main').innerText);
  ok(/Camera hỗ trợ giám sát \(tùy chọn\)/.test(gateTxt) && /không được ghi hình, lưu hay gửi đi/i.test(gateTxt), 'màn quy chế có khối đồng ý camera, nói rõ không ghi hình/không gửi ảnh');
  ok(await pg.evaluate(() => !document.getElementById('prcam-chk').checked), 'ô đồng ý camera mặc định TẮT (không tích sẵn)');
  await pg.check('#prc'); await pg.check('#prcam-chk'); await pg.click('button:has-text("Tôi đã hiểu, vào thi")');
  await pg.waitForSelector('.prcam[data-s=running]', { timeout: 15000 }); ok(true, 'camera chạy: khung xem trước hiện, trạng thái running');
  ok(/không ghi hình/.test(await pg.evaluate(() => document.querySelector('.prcam').textContent + ' ' + document.querySelector('.prcam').title)), 'khung xem trước (nhãn/tooltip) ghi rõ "không ghi hình"');
  const stubLog = await pg.evaluate(() => window.__stubLog || []);
  ok(stubLog.some(x => /"d":"CPU"/.test(x) && /"n":2/.test(x) && /vendor\/mediapipe\/pose_landmarker_lite\.task/.test(x) && /VIDEO/.test(x)), 'dùng CPU, tối đa 2 người, model vendor/mediapipe/pose_landmarker_lite.task, chế độ VIDEO', stubLog);
  ok(await pg.evaluate(() => { const v = document.querySelector('.prcam-v'); return !!v.srcObject && v.srcObject.getVideoTracks().length === 1 && v.srcObject.getAudioTracks().length === 0; }), 'chỉ lấy hình, KHÔNG lấy âm thanh');
  await pg.waitForTimeout(900); let ev = await events(aid);
  ok(ev.types.includes('camera_start') && ev.ev.find(e => e.type === 'camera_start').meta.consent === true, 'ghi camera_start kèm consent=true', ev.types);
  ok(!ev.types.some(t => t.startsWith('pose_')), 'tư thế bình thường → không có sự kiện pose_*', ev.types);
  await pg.evaluate(() => { window.__mode = 'bow'; }); await pg.waitForTimeout(2600); ev = await events(aid);
  const bows = ev.types.filter(t => t === 'pose_bow').length; ok(bows === 1, 'cúi kéo dài > 1,5 s → đúng 1 sự kiện pose_bow (không dồn nhiều)', ev.types);
  const be = ev.ev.find(e => e.type === 'pose_bow'); ok(be && be.severity === 'notice' && be.meta.ms >= 1500 && be.meta.people === 1 && !JSON.stringify(be.meta).match(/data:image|base64/), 'sự kiện pose_bow: mức notice, có thời lượng, KHÔNG chứa ảnh', be);
  ok(ev.warnings === 0 && ev.chain === true, 'sự kiện camera không tăng số cảnh báo; chuỗi băm còn nguyên', { w: ev.warnings, c: ev.chain });
  await pg.evaluate(() => { window.__mode = 'normal'; }); await pg.waitForTimeout(600);
  await pg.click('.prcam button:has-text("Tắt")'); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => !document.querySelector('.prcam') && window.__closed === true), 'bấm Tắt: khung camera biến mất, bộ nhận diện được đóng');
  ev = await events(aid); ok(ev.types.includes('camera_stop'), 'việc tắt camera được ghi vào nhật ký (camera_stop)', ev.types);
  ok(framesLeft === 0, 'không có yêu cầu mạng nào gửi hình/khung ảnh đi', framesLeft);

  // ---- B. Rời bài thi → camera tự tắt
  aid = await mk(); await pg.goto(BASE + '#/attempt/' + aid); await pg.waitForSelector('#prc', { timeout: 15000 });
  await pg.evaluate(() => { window.__closed = false; window.__mode = 'normal'; }); await pg.check('#prc'); await pg.check('#prcam-chk'); await pg.click('button:has-text("Tôi đã hiểu, vào thi")');
  await pg.waitForSelector('.prcam[data-s=running]', { timeout: 15000 });
  await pg.goto(BASE + '#/'); await pg.waitForTimeout(800);
  ok(await pg.evaluate(() => !document.querySelector('.prcam') && window.__closed === true), 'rời trang làm bài → camera tự tắt, khung xem trước bị gỡ');

  // ---- C. Không tích camera → không xin camera
  aid = await mk(); await pg.goto(BASE + '#/attempt/' + aid); await pg.waitForSelector('#prc', { timeout: 15000 });
  await pg.evaluate(() => { window.__gum = 0; const o = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = function () { window.__gum++; return o.apply(null, arguments); }; });
  await pg.check('#prc'); await pg.click('button:has-text("Tôi đã hiểu, vào thi")'); await pg.waitForTimeout(1500);
  ok(await pg.evaluate(() => window.__gum === 0 && !document.querySelector('.prcam')), 'không tích đồng ý → KHÔNG gọi getUserMedia, không có khung camera');
  ev = await events(aid); ok(!ev.types.some(t => t.startsWith('camera_') || t.startsWith('pose_')), 'không có sự kiện camera nào trong nhật ký', ev.types);

  // ---- D. Bị từ chối quyền → bài thi vẫn tiếp tục, ghi camera_denied
  const ctx2 = await br.newContext({ viewport: { width: 390, height: 900 } }); const p2 = await ctx2.newPage(); p2.on('pageerror', e => errs.push(String(e)));
  await p2.route('**/vendor/mediapipe/vision_bundle.mjs', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: STUB }));
  await p2.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })); });
  await p2.goto(BASE + '#/'); await p2.waitForFunction(() => window.App && App.state && App.state.user, null, { timeout: 15000 });
  aid = await p2.evaluate(async () => { const ex = await App.post('/api/exams', { config: { name: 'Thi thử từ chối', grade: 10, count: { mcq: 6 }, durationMin: 20, mode: 'strict' } }); const at = await App.post('/api/exams/' + ex.id + '/attempts', { mode: 'exam' }); return at.attemptId || at.id || (at.attempt && at.attempt.id); });
  await p2.goto(BASE + '#/attempt/' + aid); await p2.waitForSelector('#prc', { timeout: 15000 }); await p2.check('#prc'); await p2.check('#prcam-chk'); await p2.click('button:has-text("Tôi đã hiểu, vào thi")');
  await p2.waitForSelector('.timer', { timeout: 15000 }); await p2.waitForTimeout(1200);
  ok(await p2.evaluate(() => !document.querySelector('.prcam')), 'bị từ chối quyền: bài thi vẫn mở được, khung camera được gỡ');
  const e2 = await p2.evaluate(async (id) => { const r = await App.get('/api/proctor/attempt/' + id); return (r.session || r).events.map(e => e.type); }, aid); ok(e2.includes('camera_denied'), 'ghi camera_denied vào nhật ký', e2);

  ok(errs.length === 0, 'không có lỗi JS trên trang', errs);
  console.log(`\n${pass} PASS / ${fail} FAIL`); await br.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(1); });
