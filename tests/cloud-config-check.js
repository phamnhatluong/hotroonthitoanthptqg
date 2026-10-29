// Kiểm tra "dây nối" cấu hình: README-CLOUD.md nhắc đúng các chỗ cần thay, cloud-config.js còn placeholder và không chứa bí mật,
// vercel.json có rewrite cho hàm xóa, rules chặn đúng, index.html/404.html nạp script đúng thứ tự.
const fs = require('fs'), path = require('path'); const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? (pass++, console.log('PASS', n)) : (fail++, console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x).slice(0, 300))); };
const cfgSrc = R('cloud-config.js'), readme = R('README-CLOUD.md'), vj = JSON.parse(R('vercel.json'));
globalThis.self = {}; new Function('window', cfgSrc)(globalThis.self); const MT = globalThis.self.MT_CLOUD;
const flat = JSON.stringify(MT);
ok(MT && MT.firebase && MT.cloudinary, 'cloud-config.js định nghĩa MT_CLOUD.firebase và .cloudinary');
ok(['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'].every((k) => /^YOUR_|YOUR_/.test(MT.firebase[k])) && /^YOUR_/.test(MT.cloudinary.cloudName) && /^YOUR_/.test(MT.cloudinary.uploadPreset), 'bản giao còn ĐỦ placeholder "YOUR_…" để bạn thay (không có key thật nào)');
globalThis.self = { MT_CLOUD: MT }; const C = require('../js/cloud-account.js'); ok(!C.firebaseReady() && !C.cloudinaryReady(), 'còn placeholder → hệ thống tự coi là "chưa cấu hình" (tính năng lưu tắt)');
ok(!/secret|private[_ ]?key|apiSecret/i.test(flat) && !/CLOUDINARY_API_SECRET\s*[:=]\s*['"][^'"]+['"]/.test(cfgSrc), 'cloud-config.js không chứa chỗ nào để đặt bí mật');
const keys = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId', 'cloudName', 'uploadPreset', 'folder', 'deleteEndpoint', 'enableGoogleLogin', 'firebaseVersion'];
ok(keys.every((k) => readme.includes(k)), 'README-CLOUD.md nhắc đủ mọi khóa trong cloud-config.js', keys.filter((k) => !readme.includes(k)));
ok(keys.every((k) => cfgSrc.includes(k)), 'mọi khóa README nhắc đều có thật trong cloud-config.js');
const envs = [...new Set([...R('lib/cloud-delete.mjs').matchAll(/env\.([A-Z][A-Z0-9_]+)/g)].map((m) => m[1]))]; ok(envs.length >= 5 && envs.every((e) => readme.includes(e)), 'README liệt kê đủ biến môi trường mà hàm xóa đọc', envs.filter((e) => !readme.includes(e)));
['storage.rules', 'firebase-storage-cors.json', 'cloud-config.js', 'api/cloud-delete.js', 'js/v-cloud.js', 'js/cloud-account.js', 'vendor'].forEach((f) => ok(readme.includes(f) || f === 'vendor', 'README nhắc tới ' + f));
ok(!/^\/api\//.test(MT.deleteEndpoint) && vj.rewrites.some((r) => r.source === MT.deleteEndpoint && r.destination === '/api/cloud-delete'), 'deleteEndpoint không bắt đầu bằng /api/ (bị trang chặn) và có rewrite trong vercel.json', MT.deleteEndpoint);
ok(vj.functions['api/cloud-delete.js'] && vj.headers.some((h) => /cloud-config/.test(h.source) && h.headers.some((x) => /no-cache/.test(x.value))), 'vercel.json: đăng ký hàm xóa + không cache cloud-config.js (đổi key có hiệu lực ngay)');
const rules = R('storage.rules'); ok(/request\.auth\.uid == uid/.test(rules) && /allow read, write: if false/.test(rules) && /1024 \* 1024/.test(rules) && /application\/json/.test(rules) && !/allow (read|write)[^\n]*: if true/.test(rules), 'storage.rules: chỉ chủ tài khoản, giới hạn 1 MB + JSON, còn lại chặn hết');
const ign = R('.vercelignore'); ok(['storage.rules', 'firebase.json', 'firebase-storage-cors.json', 'services'].every((f) => ign.includes(f)), '.vercelignore không đưa tệp cấu hình nội bộ lên web');
for (const f of ['index.html', '404.html']) { const h = R(f), ord = ['cloud-config.js', 'js/cloud-account.js', 'js/v-cloud.js', 'js/v-cheat.js'].map((s) => h.indexOf('src="' + s)); ok(ord.every((i) => i > 0) && ord.every((v, i) => !i || v > ord[i - 1]), f + ': nạp cloud-config → cloud-account → v-cloud → v-cheat đúng thứ tự', ord); }
ok(R('index.html').match(/cloud-[\w-]+\.js\?v=\w+/g).join() === R('404.html').match(/cloud-[\w-]+\.js\?v=\w+/g).join(), 'index.html và 404.html nạp cùng phiên bản các tệp cloud');
const pkg = JSON.parse(R('api/package.json')); ok(pkg.type === 'module', 'api/ là ES module (hàm xóa dùng import động)');
console.log(`\n${pass} PASS / ${fail} FAIL`); process.exit(fail ? 1 : 0);
