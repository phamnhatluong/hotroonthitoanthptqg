// Logic thuần của js/cloud-account.js: URL ảnh, public_id, dựng/làm sạch báo cáo, hàng đợi tải lên, thông báo lỗi.
globalThis.self = { MT_CLOUD: { firebase: { apiKey: 'k', projectId: 'p', appId: 'a', storageBucket: 'b' }, cloudinary: { cloudName: 'demo', uploadPreset: 'pr', folder: 'mathtutor' } } };
const C = require('../js/cloud-account.js'); let pass = 0, fail = 0; const ok = (c, n, x) => { c ? (pass++, console.log('PASS', n)) : (fail++, console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x).slice(0, 300))); };
(async () => {
  ok(C.firebaseReady() && C.cloudinaryReady(), 'cấu hình thật được nhận là "sẵn sàng"');
  ok(C.isPlaceholder('YOUR_FIREBASE_API_KEY') && C.isPlaceholder('') && C.isPlaceholder('abc.YOUR_X.com') && !C.isPlaceholder('AIzaSyReal'), 'nhận biết placeholder "YOUR_…"');
  const good = 'https://res.cloudinary.com/demo/image/upload/v123/mathtutor/uid12345/cheat/abc.jpg';
  ok(C.validImageUrl(good), 'URL Cloudinary hợp lệ được chấp nhận');
  ['http://res.cloudinary.com/demo/image/upload/a.jpg', 'https://evil.com/image/upload/a.jpg', 'javascript:alert(1)', 'https://res.cloudinary.com/demo/image/upload/a" onerror="x', 'https://res.cloudinary.com.evil.com/demo/image/upload/a.jpg', 'data:image/png;base64,AAAA', '', null, 5].forEach((u, i) => ok(!C.validImageUrl(u), 'URL ảnh không an toàn bị từ chối #' + (i + 1), u));
  ok(C.thumbUrl(good, 240) === 'https://res.cloudinary.com/demo/image/upload/w_240,c_limit,q_auto,f_auto/v123/mathtutor/uid12345/cheat/abc.jpg' && C.thumbUrl('https://evil.com/x', 100) === '', 'thumbUrl chèn phép biến đổi nhỏ gọn; URL lạ → rỗng');
  ok(C.publicIdOk('mathtutor/uid12345/cheat/abcd1234', 'uid12345') && !C.publicIdOk('mathtutor/other99999/cheat/abcd1234', 'uid12345') && !C.publicIdOk('mathtutor/uid12345/cheat/../../x', 'uid12345') && !C.publicIdOk('mathtutor/uid12345/cheat/', 'uid12345') && !C.publicIdOk('mathtutor/uid12345/cheat/a/b', 'uid12345') && !C.publicIdOk('evil/uid12345/cheat/abcd1234', 'uid12345') && !C.publicIdOk('mathtutor/uid12345/cheat/abcd1234', '../x'), 'public_id chỉ hợp lệ trong thư mục của chính uid');
  const rep = { duration_sec: 12.5, events: [{ timecode: '00:02', time_sec: 2, person_index: 0, reasons: ['cúi xuống'], thumb: 'data:image/jpeg;base64,AAAA', img: { url: good, public_id: 'mathtutor/uid12345/cheat/abc', secret: 'x' } }, { timecode: '00:09', time_sec: 9, person_index: 1, reasons: ['quay ra sau'] }] };
  const r = C.buildReport('video', 'bai.mp4', rep), js = JSON.stringify(r);
  ok(r.v === 1 && r.kind === 'video' && r.total_alerts === 2 && !/data:image|base64|secret|thumb/.test(js) && r.events[0].img.url === good && !r.events[1].img, 'buildReport: không chứa ảnh gốc/dataURL, chỉ giữ url + public_id');
  const back = C.sanitizeReport(JSON.parse(js)); ok(back && back.events.length === 2 && back.events[0].img.url === good, 'sanitizeReport giữ dữ liệu hợp lệ');
  const evil = { v: 1, kind: 'x', source: '<img src=x onerror=1>', events: [{ timecode: 'a'.repeat(50), reasons: ['cúi xuống', '<script>'], img: { url: 'https://evil.com/p.png', public_id: 'x' } }, { reasons: 'oops' }, null], total_alerts: 99999 };
  const cl = C.sanitizeReport(evil); ok(cl && cl.kind === 'camera' && cl.events.length === 3 && cl.events[0].timecode.length === 12 && cl.events[0].reasons.length === 1 && !cl.events[0].img && cl.total_alerts === 3, 'sanitizeReport: loại URL lạ, lý do lạ, ép kiểu, tính lại số mốc', cl);
  ok(C.sanitizeReport(null) === null && C.sanitizeReport({ v: 2 }) === null && C.sanitizeReport('x') === null, 'sanitizeReport: dữ liệu sai định dạng → null');
  ok(C.sanitizeReport({ v: 1, events: Array.from({ length: 2000 }, () => ({ reasons: ['cúi xuống'] })) }).events.length === 500, 'giới hạn 500 mốc/báo cáo khi đọc');
  const n = C.reportName('video'), pn = C.parseReportName(n); ok(pn && pn.kind === 'video' && Math.abs(pn.at - Date.now()) < 5000, 'tên báo cáo sinh ra phân tích lại được', n);
  ok(!C.parseReportName('../../x.json') && !C.parseReportName('1-camera-abc.json') && !C.parseReportName('1700000000000-evil-abcdef.json') && !C.parseReportName('1700000000000-camera-abcdef.json/../x'), 'tên báo cáo lạ/đi lùi thư mục bị từ chối');
  // hàng đợi: tối đa 2 việc chạy cùng lúc, đủ 6 việc, một việc lỗi không làm kẹt hàng đợi
  const q = C.makeQueue(2); let cur = 0, max = 0, done = 0;
  const job = (i) => q.add(async () => { cur++; max = Math.max(max, cur); await new Promise(r => setTimeout(r, 15)); cur--; if (i === 3) throw new Error('lỗi'); done++; return i; });
  const res = await Promise.allSettled([0, 1, 2, 3, 4, 5].map(job));
  ok(max === 2 && done === 5 && res[3].status === 'rejected' && res[5].status === 'fulfilled', 'hàng đợi tải ảnh: tối đa 2 song song, việc lỗi không làm kẹt');
  ok(/không đúng/.test(C.errMsg({ code: 'auth/invalid-credential' })) && /yếu/.test(C.errMsg({ code: 'auth/weak-password' })) && C.errMsg(new Error('x'.repeat(500))).length <= 160, 'thông báo lỗi tiếng Việt, giới hạn độ dài');
  console.log(`\n${pass} PASS / ${fail} FAIL`); process.exit(fail ? 1 : 0);
})();
