// Luồng tài khoản + lưu đám mây trong Chromium với FIREBASE GIẢ (auth + storage, mô phỏng rules "chỉ chủ tài khoản") và CLOUDINARY GIẢ.
// Không dùng key thật nên KHÔNG chứng minh chạy được với Firebase/Cloudinary thật (xem README-CLOUD.md mục kiểm tra).
// Chạy: python3 -m http.server 8123 rồi CHROME=... node tests/cloud-ui.js
const { chromium } = require('playwright'); const path = require('path');
const BASE = 'http://localhost:8123/'; let pass = 0, fail = 0; const ok = (c, n, x) => { c ? (pass++, console.log('PASS', n)) : (fail++, console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x).slice(0, 400))); };
const CONFIG = `window.MT_CLOUD={firebase:{apiKey:'fake',authDomain:'x.firebaseapp.com',projectId:'demo-proj',storageBucket:'demo.appspot.com',messagingSenderId:'1',appId:'1:1:web:1'},firebaseVersion:'10.14.1',enableGoogleLogin:true,cloudinary:{cloudName:'demo',uploadPreset:'unsigned1',folder:'mathtutor'},deleteEndpoint:'/cloud-delete'};`;
const FB = "const fb = (window.__fb = window.__fb || { users: {}, files: {}, cbs: [], cur: null, resets: [] });";
const APP = FB + "export const initializeApp = (c) => { fb.cfg = c; return { c }; };";
const AUTH = FB + `
const mk = (email, name) => ({ uid: 'uid' + btoa(email).replace(/[^A-Za-z0-9]/g, '').slice(0, 12), email, displayName: name || '', getIdToken: async () => 'TOKEN_' + 'uid' + btoa(email).replace(/[^A-Za-z0-9]/g, '').slice(0, 12) });
const notify = () => fb.cbs.forEach((cb) => cb(fb.cur));
export const getAuth = () => (fb.auth = fb.auth || { languageCode: '', get currentUser() { return fb.cur; } });
export const onAuthStateChanged = (a, cb) => { fb.cbs.push(cb); setTimeout(() => cb(fb.cur), 10); return () => {}; };
export const signInWithEmailAndPassword = async (a, e, p) => { const u = fb.users[e]; if (!u || u.pw !== p) throw { code: 'auth/invalid-credential' }; fb.cur = mk(e, u.name); notify(); return { user: fb.cur }; };
export const createUserWithEmailAndPassword = async (a, e, p) => { if (fb.users[e]) throw { code: 'auth/email-already-in-use' }; if (p.length < 6) throw { code: 'auth/weak-password' }; fb.users[e] = { pw: p, name: '' }; fb.cur = mk(e, ''); notify(); return { user: fb.cur }; };
export const updateProfile = async (u, o) => { fb.users[u.email].name = o.displayName; u.displayName = o.displayName; };
export class GoogleAuthProvider {}
export const signInWithPopup = async () => { fb.users['g@gmail.com'] = fb.users['g@gmail.com'] || { pw: '-', name: 'G User' }; fb.cur = mk('g@gmail.com', 'G User'); notify(); return { user: fb.cur }; };
export const signOut = async () => { fb.cur = null; notify(); };
export const sendPasswordResetEmail = async (a, e) => { fb.resets.push(e); };`;
const STORE = FB + `
const rule = (p) => { if (!fb.cur || !p.startsWith('users/' + fb.cur.uid + '/')) throw { code: 'storage/unauthorized' }; };   // mô phỏng storage.rules
export const getStorage = () => ({});
export const ref = (s, path) => ({ path, name: path.split('/').pop() });
export const uploadString = async (r, str, fmt, meta) => { rule(r.path); if (fmt !== 'raw' || !meta || meta.contentType !== 'application/json') throw new Error('sai kiểu'); fb.files[r.path] = str; };
export const listAll = async (r) => { rule(r.path + '/x'); return { items: Object.keys(fb.files).filter((p) => p.startsWith(r.path + '/')).map((p) => ({ name: p.split('/').pop() })) }; };
export const getBytes = async (r) => { rule(r.path); if (!(r.path in fb.files)) throw { code: 'storage/object-not-found' }; return new TextEncoder().encode(fb.files[r.path]).buffer; };
export const deleteObject = async (r) => { rule(r.path); delete fb.files[r.path]; };`;
const LM = `
const L = (x, y, v) => ({ x, y, visibility: v });
function pose(m) { const a = Array.from({ length: 33 }, () => L(0, 0, 0)); a[11] = L(0.35, 0.6, 0.95); a[12] = L(0.65, 0.6, 0.95);
  if (m === 'normal') { a[0] = L(0.5, 0.45, 0.95); a[7] = L(0.44, 0.43, 0.9); a[8] = L(0.56, 0.43, 0.9); }
  if (m === 'bow') { a[0] = L(0.5, 0.66, 0.95); a[7] = L(0.44, 0.55, 0.9); a[8] = L(0.56, 0.55, 0.9); } return a; }
export const FilesetResolver = { forVisionTasks: async () => ({}) };
export const PoseLandmarker = { createFromOptions: async () => ({ detectForVideo: (v) => { const m = window.__mode || (v.currentTime >= 2 && v.currentTime <= 7 ? 'bow' : 'normal'); return { landmarks: [pose(m)] }; }, close: () => {} }) };`;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

async function mkCtx(br, configured, st) {
  const ctx = await br.newContext({ viewport: { width: 1200, height: 900 }, permissions: ['camera'] }); const pg = await ctx.newPage(); st.errs = []; st.hosts = new Set(); st.uploads = []; st.deletes = []; st.dialogs = []; st.failDelete = false; st.acceptDialog = [];
  pg.on('pageerror', (e) => st.errs.push(String(e))); pg.on('request', (r) => { try { const u = new URL(r.url()); if (u.hostname !== 'localhost') st.hosts.add(u.hostname); } catch (_) {} });
  pg.on('dialog', (d) => { st.dialogs.push(d.message().slice(0, 220)); const a = st.acceptDialog.length ? st.acceptDialog.shift() : true; a ? d.accept() : d.dismiss(); });
  await pg.route('**/vendor/mediapipe/vision_bundle.mjs', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: LM }));
  if (configured) {
    await pg.route('**/cloud-config.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: CONFIG }));
    const js = (b) => (r) => r.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: b });
    await pg.route('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js', js(APP)); await pg.route('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js', js(AUTH)); await pg.route('https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js', js(STORE));
    await pg.route('https://api.cloudinary.com/**', (r) => { const buf = r.request().postDataBuffer() || Buffer.alloc(0), t = buf.toString('latin1'); const f = (n) => { const m = new RegExp('name="' + n + '"\\r\\n\\r\\n([^\\r]*)').exec(t); return m ? m[1] : null; };
      const pid = f('public_id'); st.uploads.push({ url: r.request().url(), public_id: pid, preset: f('upload_preset'), tags: f('tags'), size: buf.length }); r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/' + pid + '.jpg', public_id: pid }) }); });
    await pg.route('https://res.cloudinary.com/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
    await pg.route('**/cloud-delete', (r) => { const b = JSON.parse(r.request().postData() || '{}'); st.deletes.push(b); st.failDelete ? r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Máy chủ chưa cấu hình xóa ảnh Cloudinary.', code: 'NOT_CONFIGURED' }) }) : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ deleted: b.publicIds, not_found: [] }) }); });
  }
  await pg.goto(BASE + '#/'); await pg.waitForFunction(() => window.App && App.state && App.state.user, null, { timeout: 15000 }); return { ctx, pg };
}

(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });

  // ===== A. Chưa cấu hình key (đúng như bản giao ban đầu)
  { const st = {}; const { ctx, pg } = await mkCtx(br, false, st);
    await pg.goto(BASE + '#/cheat'); await pg.waitForSelector('#cd-consent');
    ok(/Chưa cấu hình Firebase/.test(await pg.innerText('#main')), 'A: chưa thay key → thông báo "Chưa cấu hình Firebase", công cụ vẫn hiện');
    ok(await pg.$eval('#cd-saveimg', (e) => e.disabled), 'A: ô "Lưu ảnh minh chứng" bị khóa khi chưa cấu hình');
    await pg.click('button.btn:text-is("Đã lưu của tôi")'); ok(/Chưa cấu hình Firebase/.test(await pg.innerText('#main')), 'A: tab "Đã lưu của tôi" nói rõ chưa cấu hình');
    await pg.goto(BASE + '#/account'); await pg.waitForSelector('text=Tài khoản đám mây'); ok(true, 'A: trang Tài khoản có thẻ "Tài khoản đám mây"');
    ok(st.hosts.size === 0 && st.errs.length === 0, 'A: chưa cấu hình thì KHÔNG gọi mạng ngoài nào và không lỗi JS', [...st.hosts, ...st.errs]); await ctx.close(); }

  // ===== B. Đã cấu hình (key giả)
  const st = {}; const { ctx, pg } = await mkCtx(br, true, st); const fbs = () => pg.evaluate(() => ({ files: Object.keys(window.__fb.files), users: Object.keys(window.__fb.users), resets: window.__fb.resets }));
  const signUp = async (email, pw, name) => { await pg.click('button.btn:text-is("Chưa có? Tạo tài khoản")'); await pg.fill('input[type=email]', email); await pg.fill('input[type=password]', pw); if (name) await pg.fill('input[placeholder^="Tên hiển thị"]', name); await pg.click('button.btn.pri:text-is("Tạo tài khoản")'); };
  await pg.goto(BASE + '#/cheat'); await pg.waitForSelector('input[type=email]', { timeout: 15000 }); ok(true, 'B: đã cấu hình → hiện form đăng nhập');
  await pg.click('button.btn:text-is("Chưa có? Tạo tài khoản")'); await pg.fill('input[type=email]', 'an@test.vn'); await pg.fill('input[type=password]', '123'); await pg.click('button.btn.pri:text-is("Tạo tài khoản")');
  await pg.waitForSelector('text=Mật khẩu quá yếu'); ok(true, 'B: mật khẩu yếu → báo lỗi tiếng Việt');
  await pg.fill('input[type=password]', 'matkhau1'); await pg.fill('input[placeholder^="Tên hiển thị"]', 'Cô An'); await pg.click('button.btn.pri:text-is("Tạo tài khoản")'); await pg.waitForSelector('text=Đã đăng nhập: Cô An', { timeout: 10000 }); ok(true, 'B: tạo tài khoản + đặt tên → "Đã đăng nhập: Cô An"');
  const uidA = await pg.evaluate(() => MTCloud.state.user.uid);

  // B2. camera trực tiếp: lưu ảnh lên Cloudinary + lưu báo cáo
  await pg.evaluate(() => { window.__mode = 'normal'; });
  ok(await pg.$eval('#cd-saveimg', (e) => !e.disabled), 'B: đã đăng nhập → ô "Lưu ảnh minh chứng" mở khóa');
  await pg.check('#cd-consent'); await pg.check('#cd-saveimg'); await pg.click('button.btn.pri:text-is("Bật camera")'); await pg.waitForSelector('span.tag.ok[role=status]', { timeout: 15000 });
  await pg.evaluate(() => { window.__mode = 'bow'; }); await pg.waitForSelector('text=☁ đã lưu', { timeout: 15000 });
  ok(st.uploads.length === 1 && st.uploads[0].public_id.startsWith('mathtutor/' + uidA + '/cheat/') && st.uploads[0].tags === 'mathtutor,uid_' + uidA && st.uploads[0].preset === 'unsigned1' && /api\.cloudinary\.com\/v1_1\/demo\/image\/upload/.test(st.uploads[0].url) && st.uploads[0].size > 800, 'B: ảnh tải lên Cloudinary đúng thư mục/tag của tài khoản, đúng preset, có dữ liệu ảnh', st.uploads);
  await pg.evaluate(() => { window.__mode = 'normal'; }); await pg.click('button.btn:text-is("Dừng")');
  await pg.click('button:text-is("Lưu báo cáo vào tài khoản")'); await pg.waitForSelector('text=Đã lưu vào tài khoản', { timeout: 10000 });
  let s = await fbs(); const repKey = s.files.find((k) => /\/cheat-reports\/\d+-camera-/.test(k));
  ok(s.files.length === 1 && repKey && repKey.startsWith('users/' + uidA + '/cheat-reports/'), 'B: báo cáo camera nằm ở users/<uid>/cheat-reports/', s.files);
  const rep1 = await pg.evaluate((k) => JSON.parse(window.__fb.files[k]), repKey);
  ok(rep1.v === 1 && rep1.kind === 'camera' && rep1.events.length === 1 && /^https:\/\/res\.cloudinary\.com\/demo\/image\/upload\//.test(rep1.events[0].img.url) && !/data:image|base64/.test(JSON.stringify(rep1)), 'B: báo cáo chỉ chứa link ảnh Cloudinary, không chứa ảnh gốc', rep1);

  // B3. xem lại
  await pg.click('button.btn:text-is("Đã lưu của tôi")'); await pg.waitForSelector('button.btn.sm:text-is("Xem")'); await pg.click('button.btn.sm:text-is("Xem")'); await pg.waitForSelector('table.t img');
  ok(await pg.$eval('table.t img', (i) => /w_240,c_limit,q_auto,f_auto/.test(i.src) && i.naturalWidth > 0 && i.referrerPolicy === 'no-referrer'), 'B: xem lại báo cáo: ảnh dùng bản thu nhỏ (w_240,q_auto,f_auto) của Cloudinary để đỡ lag');

  // B4. video quay sẵn → lưu báo cáo + ảnh
  await pg.evaluate(() => { delete window.__mode; }); await pg.click('button.btn:text-is("Video quay sẵn")'); await pg.waitForSelector('input[type=file]'); await pg.setInputFiles('input[type=file]', path.join(__dirname, 'fixtures/test8s.webm')); await pg.click('button.btn.pri:text-is("Phân tích")');
  await pg.waitForSelector('button:text-is("Lưu báo cáo + 2 ảnh vào tài khoản")', { timeout: 90000 }); await pg.click('button:text-is("Lưu báo cáo + 2 ảnh vào tài khoản")'); await pg.waitForSelector('text=Đã lưu vào tài khoản', { timeout: 15000 });
  s = await fbs(); ok(st.uploads.length === 3 && s.files.length === 2 && s.files.some((k) => /-video-/.test(k)), 'B: video: tải 2 ảnh + lưu báo cáo (tổng 3 ảnh, 2 báo cáo)', { up: st.uploads.length, f: s.files });
  await pg.click('button.btn:text-is("Đã lưu của tôi")'); await pg.waitForFunction(() => [...document.querySelectorAll('button.btn.sm')].filter((b) => b.textContent === 'Xem').length === 2); ok((await pg.$$('button.btn.sm:text-is("Xem")')).length === 2, 'B: danh sách "Đã lưu của tôi" có 2 báo cáo');

  // B5. cách ly giữa các tài khoản
  await pg.click('button.btn.sm:text-is("Đăng xuất")'); await pg.waitForSelector('input[type=email]'); await pg.click('button.btn:text-is("Đã lưu của tôi")');
  ok(/Đăng nhập ở khung/.test(await pg.innerText('#main')), 'B: đăng xuất → tab đã lưu yêu cầu đăng nhập, không lộ dữ liệu');
  await signUp('binh@test.vn', 'matkhau2', 'Bình'); await pg.waitForSelector('text=Đã đăng nhập: Bình'); await pg.click('button.btn:text-is("Đã lưu của tôi")'); await pg.waitForSelector('text=Chưa có báo cáo nào được lưu');
  ok(true, 'B: tài khoản khác (Bình) thấy danh sách TRỐNG, không thấy báo cáo của Cô An');
  const cross = await pg.evaluate(async (name) => { try { await MTCloud.getReport(name); return 'đọc được'; } catch (e) { return e.message; } }, repKey.split('/').pop());
  ok(cross !== 'đọc được', 'B: Bình đọc thẳng tên báo cáo của Cô An → bị từ chối', cross);
  const direct = await pg.evaluate(async (k) => { try { const m = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js'); await m.getBytes(m.ref({}, k)); return 'đọc được'; } catch (e) { return e.code; } }, repKey);
  ok(direct === 'storage/unauthorized', 'B: Bình đọc thẳng đường dẫn của Cô An ở tầng Storage → storage/unauthorized (mô phỏng rules)', direct);
  await pg.click('button.btn.sm:text-is("Đăng xuất")'); await pg.waitForSelector('input[type=email]');

  // B6. đăng nhập lại, sai mật khẩu, xóa
  await pg.fill('input[type=email]', 'an@test.vn'); await pg.fill('input[type=password]', 'saimatkhau'); await pg.click('button.btn.pri:text-is("Đăng nhập")'); await pg.waitForSelector('text=Email hoặc mật khẩu không đúng'); ok(true, 'B: sai mật khẩu → báo lỗi tiếng Việt');
  await pg.fill('input[type=password]', 'matkhau1'); await pg.click('button.btn.pri:text-is("Đăng nhập")'); await pg.waitForSelector('text=Đã đăng nhập: Cô An'); await pg.click('button.btn:text-is("Đã lưu của tôi")'); await pg.waitForSelector('button.btn.sm:text-is("Xóa")');
  ok((await pg.$$('button.btn.sm:text-is("Xóa")')).length === 2, 'B: đăng nhập lại → thấy lại 2 báo cáo của mình');
  await pg.waitForFunction(() => [...document.querySelectorAll('button.btn.sm')].filter((b) => b.textContent === 'Xóa').length === 2); await pg.click('div.card.row:has-text("Video quay sẵn") button.btn.sm:text-is("Xóa")'); await pg.waitForFunction(() => [...document.querySelectorAll('button.btn.sm')].filter((b) => b.textContent === 'Xóa').length === 1, null, { timeout: 10000 });
  s = await fbs(); ok(st.deletes.length === 1 && st.deletes[0].idToken === 'TOKEN_' + uidA && st.deletes[0].publicIds.length === 2 && st.deletes[0].publicIds.every((i) => i.startsWith('mathtutor/' + uidA + '/cheat/')) && s.files.length === 1, 'B: xóa báo cáo video → gọi hàm xóa ảnh với idToken của chủ + 2 public_id của mình, rồi xóa báo cáo', { d: st.deletes, f: s.files, dialogs: st.dialogs });
  st.failDelete = true; st.acceptDialog = [true, false]; await pg.click('button.btn.sm:text-is("Xóa")'); await pg.waitForTimeout(800); s = await fbs();
  ok(s.files.length === 1 && st.dialogs.length >= 3, 'B: xóa ảnh thất bại + người dùng KHÔNG đồng ý "chỉ xóa báo cáo" → báo cáo được giữ nguyên', st.dialogs);
  st.acceptDialog = [true, true]; await pg.click('button.btn.sm:text-is("Xóa")'); await pg.waitForSelector('text=Chưa có báo cáo nào được lưu', { timeout: 10000 }); s = await fbs(); ok(s.files.length === 0, 'B: đồng ý "chỉ xóa báo cáo" → xóa được, báo rõ ảnh còn trên Cloudinary');

  // B7. không bật lưu ảnh → không chụp, không tải gì lên
  await pg.click('button.btn:text-is("Camera trực tiếp")'); await pg.waitForSelector('#cd-consent'); const up0 = st.uploads.length; await pg.evaluate(() => { window.__mode = 'normal'; });
  await pg.check('#cd-consent'); await pg.click('button.btn.pri:text-is("Bật camera")'); await pg.waitForSelector('span.tag.ok[role=status]', { timeout: 15000 }); await pg.evaluate(() => { window.__mode = 'bow'; }); await pg.waitForSelector('table.t tbody tr', { timeout: 10000 }); await pg.waitForTimeout(800);
  ok(st.uploads.length === up0 && (await pg.$$('table.t tbody img')).length === 0, 'B: không tích "Lưu ảnh minh chứng" → không chụp ảnh, không tải gì lên Cloudinary'); await pg.click('button.btn:text-is("Dừng")');

  // B8. Google + quên mật khẩu
  await pg.click('button.btn.sm:text-is("Đăng xuất")'); await pg.waitForSelector('input[type=email]'); await pg.click('button.btn.sm:text-is("Đăng nhập bằng Google")'); await pg.waitForSelector('text=Đã đăng nhập: G User'); ok(true, 'B: đăng nhập bằng Google hoạt động');
  await pg.click('button.btn.sm:text-is("Đăng xuất")'); await pg.waitForSelector('input[type=email]'); await pg.fill('input[type=email]', 'an@test.vn'); await pg.click('button.btn.sm:text-is("Quên mật khẩu")'); await pg.waitForSelector('text=Đã gửi thư đặt lại mật khẩu'); s = await fbs(); ok(s.resets.includes('an@test.vn'), 'B: quên mật khẩu → gửi thư đặt lại');
  await pg.goto(BASE + '#/account'); await pg.waitForSelector('text=Tài khoản đám mây'); ok(true, 'B: thẻ tài khoản đám mây cũng có ở trang Tài khoản');
  ok([...st.hosts].every((h) => ['api.cloudinary.com', 'res.cloudinary.com', 'www.gstatic.com'].includes(h)), 'B: chỉ liên lạc gstatic (SDK) và Cloudinary — không máy chủ lạ nào', [...st.hosts]);
  ok(st.errs.length === 0, 'B: không có lỗi JS', st.errs);
  console.log(`\n${pass} PASS / ${fail} FAIL`); await br.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
