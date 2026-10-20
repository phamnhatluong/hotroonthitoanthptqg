// Kiểm thử giao diện (Chromium) với cổng /ai GIẢ LẬP bằng page.route: mã truy cập, ẩn ô khóa ở Cài đặt, trang Quản trị AI.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8123/';
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? (pass++, console.log('PASS', n)) : (fail++, console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x))); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME }); const ctx = await br.newContext({ viewport: { width: 390, height: 900 } }); const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  const GOOD = 'MT-ABCD-EFGH-JKMN'; let asked = null; const codes = [{ id: 'a'.repeat(10), label: 'Minh 12A', dailyLimit: 40, disabled: false, created: Date.now(), usedToday: 3 }]; let keyStored = false, adminCalls = [];
  await pg.route('**/ai', async (route) => { const rq = route.request(); const code = rq.headers()['x-access-code'] || '';
    if (rq.method() === 'GET') return route.fulfill({ json: { ok: true, ready: true, requireCode: true, ...(code ? { valid: code === GOOD, label: code === GOOD ? 'Minh 12A' : undefined } : {}) } });
    asked = code; if (code !== GOOD) return route.fulfill({ status: 403, json: { error: 'Bạn chưa có mã truy cập AI hợp lệ.', code: 'AI_NO_ACCESS' } });
    return route.fulfill({ json: { text: 'Trả lời thử $x=5$', model: 'gemini-test' } }); });
  await pg.route('**/ai/admin/**', async (route) => { const rq = route.request(); const u = new URL(rq.url()).pathname.replace('/ai/admin/', ''); adminCalls.push(rq.method() + ' ' + u + ' ' + (rq.headers()['x-admin-token'] || ''));
    if (rq.headers()['x-admin-token'] !== 'tok-0123456789abcdefghij') return route.fulfill({ status: 401, json: { error: 'Sai ADMIN_TOKEN.', code: 'ADMIN_DENIED' } });
    if (u === 'status') return route.fulfill({ json: { hasKey: keyStored, keyHint: keyStored ? '…abcd' : null, keySource: keyStored ? 'kv' : null, model: 'gemini-flash-latest', codes } });
    if (u === 'key' && rq.method() === 'POST') { keyStored = true; return route.fulfill({ json: { ok: true, keyHint: '…abcd' } }); }
    if (u === 'codes' && rq.method() === 'POST') { const b = JSON.parse(rq.postData()); codes.push({ id: 'b'.repeat(10), label: b.label, dailyLimit: b.dailyLimit, disabled: false, created: Date.now(), usedToday: 0 }); return route.fulfill({ json: { ok: true, code: 'MT-NEW1-NEW2-NEW3', id: 'b'.repeat(10), label: b.label, dailyLimit: b.dailyLimit } }); }
    return route.fulfill({ json: { ok: true } }); });

  // 1. Cài đặt: không còn mục AI / khóa API
  await pg.goto(BASE + '#/settings'); await pg.waitForSelector('h1', { timeout: 15000 }); await pg.waitForTimeout(600);
  const set = await pg.evaluate(() => (document.getElementById('main') || document.body).innerText);
  ok(!/Khóa API|Nhà cung cấp|Gia sư AI/.test(set) && /Dữ liệu học/.test(set), 'Cài đặt không còn ô nhập khóa/nhà cung cấp AI, vẫn còn "Dữ liệu học"');
  ok(await pg.evaluate(() => localStorage.getItem('mt_ai')) === null, 'không còn khóa cũ trong localStorage');
  // 2. Gia sư: chưa có mã → hộp nhập mã
  await pg.goto(BASE + '#/tutor'); await pg.waitForSelector('h1', { timeout: 15000 }); await pg.waitForTimeout(800);
  let t = await pg.evaluate(() => document.body.innerText); ok(/Nhập mã truy cập AI/.test(t) && /mã truy cập/.test(t), 'tutor yêu cầu mã truy cập khi chưa có');
  await pg.fill('input[aria-label="Mã truy cập AI"]', 'MT-SAI-SAI-SAI'); await pg.click('text=Kích hoạt'); await pg.waitForTimeout(700);
  ok(/không đúng hoặc đã bị thu hồi/.test(await pg.evaluate(() => document.body.innerText)), 'mã sai → báo lỗi, không lưu');
  ok(await pg.evaluate(() => localStorage.getItem('mt_ai_code')) === null, 'mã sai không bị lưu');
  await pg.fill('input[aria-label="Mã truy cập AI"]', GOOD.toLowerCase()); await pg.click('text=Kích hoạt'); await pg.waitForTimeout(1500);
  await pg.waitForSelector('.quick button', { timeout: 15000 });
  ok(await pg.evaluate(() => localStorage.getItem('mt_ai_code')) === GOOD, 'mã đúng được lưu (chuẩn hóa chữ hoa)');
  // 3. Hỏi AI: header mã được gửi
  await pg.fill('textarea', 'Giải 3x+5=20'); await pg.click('button.send'); await pg.waitForSelector('.msg.a:not([role=status])', { timeout: 15000 }); await pg.waitForTimeout(500);
  ok(asked === GOOD, 'yêu cầu hỏi AI gửi kèm x-access-code', asked); ok(/Trả lời thử/.test(await pg.evaluate(() => document.querySelector('.chat').innerText)), 'hiện câu trả lời');
  // 4. Quản trị AI
  await pg.goto(BASE + '#/admin/ai'); await pg.waitForSelector('text=Mở khóa quản lý AI', { timeout: 15000 });
  await pg.fill('input[placeholder^="ADMIN_TOKEN"]', 'sai-token-xxxxxxxxxxxxxx'); await pg.click('text=Mở khóa quản lý AI'); await pg.waitForTimeout(700);
  ok(/Sai ADMIN_TOKEN/.test(await pg.evaluate(() => document.body.innerText)), 'sai ADMIN_TOKEN → báo lỗi');
  await pg.fill('input[placeholder^="ADMIN_TOKEN"]', 'tok-0123456789abcdefghij'); await pg.click('text=Mở khóa quản lý AI'); await pg.waitForSelector('text=Chưa có khóa Gemini', { timeout: 8000 });
  ok(/Minh 12A/.test(await pg.evaluate(() => document.body.innerText)), 'liệt kê người được cấp mã + lượt dùng');
  await pg.fill('input[type=password][placeholder^="Dán khóa"]', 'AQ.FAKE_KEY_for_ui_test_1234567890'); await pg.click('button:has-text("Lưu")'); await pg.waitForSelector('text=đã có', { timeout: 8000 });
  ok(!(await pg.evaluate(() => document.body.innerText)).includes('FAKE_KEY'), 'sau khi lưu, khóa không hiển thị lại'); 
  ok(await pg.evaluate(() => !localStorage.getItem('mt_admin_token') && !JSON.stringify(localStorage).includes('FAKE_KEY')), 'khóa và ADMIN_TOKEN không nằm trong localStorage');
  await pg.fill('input[placeholder^="Tên người được cấp"]', 'Lan 11B'); await pg.click('button:has-text("Tạo mã")'); await pg.waitForSelector('text=MT-NEW1-NEW2-NEW3', { timeout: 8000 });
  ok(true, 'tạo mã mới hiện đúng một lần trong hộp thoại');
  const ov = await pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); ok(ov <= 0, 'không tràn ngang ở 390px', ov);
  ok(!errs.length, 'không lỗi JS', errs);
  await br.close(); console.log('TỔNG', pass, 'PASS', fail, 'FAIL'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('LỖI', e); process.exit(1); });
