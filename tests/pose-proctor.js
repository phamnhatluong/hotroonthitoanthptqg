// Kiểm thử phần camera tư thế tích hợp từ alert2.0 (không cần trình duyệt/camera):
//  1) js/pose-proctor.js cho CÙNG kết quả với hàm gốc analyze_person_pose (Python) trên 900 bộ landmark (tests/fixtures/pose-parity.json)
//  2) bộ lọc thời gian: kéo dài ≥ 1,5 s mới báo; cooldown 8 s; đứt quãng thì tính lại
//  3) backend nhận các loại sự kiện mới ở mức "notice" (không tính vào cảnh báo), vẫn từ chối loại lạ, chuỗi băm còn nguyên
const fs = require('fs'), path = require('path');
const { boot } = require('./harness');
const P = require('../js/pose-proctor.js');
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? (pass++, console.log('PASS', n)) : (fail++, console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x))); };

(async () => {
  // 1) tương đương với bản Python
  const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/pose-parity.json'), 'utf8'));
  let bad = 0, firstBad = null; const seen = {};
  fx.cases.forEach((c, i) => {
    const lm = c.lm.map(a => ({ x: a[0], y: a[1], visibility: a[2] }));
    const got = P.analyze(lm, fx.width, fx.height).reasons;
    const key = c.reasons.join('+') || '(none)'; seen[key] = (seen[key] || 0) + 1;
    if (JSON.stringify(got) !== JSON.stringify(c.reasons)) { bad++; if (!firstBad) firstBad = { i, got, want: c.reasons }; }
  });
  ok(bad === 0, `JS = Python trên ${fx.cases.length} ca (${Object.entries(seen).map(([k, v]) => k + ':' + v).join(', ')})`, firstBad);
  ok(['quay ra sau', 'liếc sang nhìn bài', 'cúi xuống', '(none)'].every(k => seen[k] > 20), 'fixture phủ đủ cả 3 luật và ca bình thường', seen);
  ok(P.analyze([], 640, 480).reasons.length === 0 && P.analyze(null, 640, 480).reasons.length === 0, 'không có landmark → không báo gì');
  ok(P.analyzeFrame([[], null], 640, 480).length === 0, 'khung không có người → không báo');

  // 2) bộ lọc thời gian
  let t = P.createTracker(); const T0 = 1e6;
  ok(t.push(['cúi xuống'], T0).length === 0, 'vừa thấy → chưa báo');
  ok(t.push(['cúi xuống'], T0 + 1000).length === 0, '1,0 s → chưa báo');
  let e = t.push(['cúi xuống'], T0 + 1500); ok(e.length === 1 && e[0].type === 'pose_bow' && e[0].durationMs === 1500, 'đủ 1,5 s → báo pose_bow kèm thời lượng', e);
  ok(t.push(['cúi xuống'], T0 + 3000).length === 0 && t.push(['cúi xuống'], T0 + 9000).length === 0, 'trong 8 s cooldown → không báo lại');
  e = t.push(['cúi xuống'], T0 + 9600); ok(e.length === 1, 'hết cooldown mà vẫn kéo dài → báo lại', e);
  t = P.createTracker(); t.push(['liếc sang nhìn bài'], T0); t.push([], T0 + 1000); t.push(['liếc sang nhìn bài'], T0 + 1400);
  ok(t.push(['liếc sang nhìn bài'], T0 + 2600).length === 0, 'đứt quãng giữa chừng → tính lại từ đầu (không báo nhầm)');
  ok(t.push(['liếc sang nhìn bài'], T0 + 2900).length === 1, 'sau khi liên tục đủ 1,5 s kể từ lúc đứt → báo');
  t = P.createTracker(); t.push(['quay ra sau', 'cúi xuống'], T0); e = t.push(['quay ra sau', 'cúi xuống'], T0 + 1600);
  ok(e.length === 2 && e.map(x => x.type).sort().join() === 'pose_bow,pose_turn_back', 'hai lý do cùng lúc → hai sự kiện riêng', e);
  ok(P.EVENT_TYPES.every(x => /^pose_/.test(x)) && Object.values(P.REASON_TO_EVENT).every(x => P.EVENT_TYPES.includes(x)), 'bảng loại sự kiện nhất quán');
  ok(typeof P.supported() === 'boolean' && P.supported() === false, 'Node (không có camera) → supported() = false, không ném lỗi');

  // 3) backend (cùng luồng với tests/features.js: tạo đề nghiêm túc → lượt thi → phiên giám sát)
  const b = await boot(), C = b.call, db = b.b.db;
  let r = await C('POST', '/api/exams', { config: { name: 'Thử camera', grade: 10, count: { mcq: 6 }, durationMin: 20, mode: 'strict' } });
  const exId = r.json.id; ok(r.status === 200 && exId, 'tạo đề nghiêm túc', r.json && Object.keys(r.json));
  r = await C('POST', `/api/exams/${exId}/attempts`, { mode: 'exam' }); const attId = r.json.attemptId || r.json.id || (r.json.attempt && r.json.attempt.id); ok(attId, 'bắt đầu lượt thi');
  r = await C('POST', '/api/proctor/start', { attemptId: attId, consent: true }); const sid = r.json.sessionId; ok(r.status === 200 && sid, 'bắt đầu phiên giám sát');
  ok(r.json.policy && r.json.policy.camera && r.json.policy.camera.optional === true && r.json.policy.camera.recordsVideo === false && r.json.policy.camera.uploadsFrames === false, 'chính sách ghi rõ camera tùy chọn, không ghi hình, không gửi ảnh', r.json.policy);
  r = await C('GET', '/api/proctor/policy'); ok(r.json.eventTypes.includes('pose_glance') && /camera/i.test(r.json.limits.join(' ')), 'policy liệt kê loại sự kiện camera + giới hạn của nhận diện tư thế');
  const NEW = ['camera_start', 'camera_denied', 'camera_error', 'pose_glance', 'pose_bow', 'pose_turn_back', 'camera_stop'];
  for (const ty of NEW) { r = await C('POST', '/api/proctor/event', { sessionId: sid, type: ty, meta: ty.startsWith('pose_') ? { reason: 'x', ms: 1800, people: 1 } : { consent: true } }); if (r.status !== 200) ok(false, 'ghi sự kiện ' + ty, r.json); }
  r = await C('GET', `/api/proctor/attempt/${attId}`); const sum = r.json.session || r.json;
  const rows = sum.events.filter(e => NEW.includes(e.type));
  ok(rows.length === NEW.length, 'cả ' + NEW.length + ' loại sự kiện camera đều được ghi', rows.length);
  ok(rows.filter(e => e.type.startsWith('pose_') || e.type === 'camera_denied' || e.type === 'camera_error').every(e => e.severity === 'notice'), 'sự kiện tư thế/lỗi camera ở mức notice');
  ok(sum.warnings === 0, 'sự kiện camera KHÔNG tính vào số cảnh báo của quy chế', sum.warnings);
  ok(sum.chainIntact === true, 'chuỗi băm toàn vẹn sau khi ghi sự kiện camera');
  r = await C('POST', '/api/proctor/event', { sessionId: sid, type: 'pose_teleport' }); ok(r.status === 400, 'loại sự kiện camera lạ vẫn bị từ chối');
  // thử bơm nhiều sự kiện nhanh: giới hạn tốc độ của máy chủ vẫn hoạt động
  let last; for (let i = 0; i < 45; i++) last = await C('POST', '/api/proctor/event', { sessionId: sid, type: 'pose_bow', meta: {} }); ok(last.status === 429, 'dồn sự kiện quá nhanh → 429 (giới hạn tốc độ vẫn còn)', last.status);
  r = await C('POST', '/api/proctor/end', { sessionId: sid }); ok(r.status === 200, 'kết thúc phiên');

  console.log(`\n${pass} PASS / ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(1); });
