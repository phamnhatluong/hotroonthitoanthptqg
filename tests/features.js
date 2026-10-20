// Kiểm thử chức năng thật trên seed.db (bản sao trong bộ nhớ). In ra PASS/FAIL từng mục; thoát mã 1 nếu có FAIL.
const { boot } = require('./harness');
let pass = 0, fail = 0; const fails = [];
function ok(c, name, extra) { if (c) { pass++; console.log('PASS', name); } else { fail++; fails.push(name); console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 300)); } }
(async () => {
  const t = await boot(), C = t.call, db = t.b.db;
  // --- Migration lặp an toàn
  const m2 = t.MTExt.migrate(db); ok(m2.applied.length === 0 && m2.to === 3, 'migration chạy lại không áp dụng gì thêm', m2);
  const nQ = db.get('SELECT COUNT(*) n FROM questions').n; ok(nQ === 696, 'không mất câu hỏi sau migration', nQ);
  const bytes = t.b.exportDb(); const t2 = await boot({ bytes: new Uint8Array(bytes) });
  ok(t2.b.migration.applied.length === 0 && t2.b.db.get('SELECT COUNT(*) n FROM formulas').n === db.get('SELECT COUNT(*) n FROM formulas').n, 'nạp lại DB đã xuất: migration no-op, công thức giữ nguyên');
  // --- Công thức
  let r = await C('GET', '/api/formulas?q=viete'); ok(r.status === 200 && r.json.formulas.length >= 1, 'tìm công thức "viete" (không dấu)', r.json.formulas && r.json.formulas.length);
  r = await C('GET', '/api/formulas?q=' + encodeURIComponent('biệt thức')); ok(r.json.formulas.length >= 1, 'tìm "biệt thức" (có dấu)');
  r = await C('GET', '/api/formulas?grade=12'); ok(r.json.formulas.length > 0 && r.json.formulas.every(f => f.grade === 12), 'lọc lớp 12');
  const f = (await C('GET', '/api/formulas/quadratic-discriminant')).json; ok(f && f.latex && f.conditions && f.example && f.mistakes && f.casio !== undefined, 'chi tiết công thức đủ trường', Object.keys(f));
  r = await C('GET', '/api/formulas/khong-ton-tai'); ok(r.status === 404, 'công thức không tồn tại → 404');
  r = await C('GET', '/api/formulas/facets'); ok(r.status === 200 && r.json.grades.length > 0, 'facets');
  const noTeacher = db.get("SELECT COUNT(*) n FROM formulas WHERE verification_status='teacher_reviewed'").n; ok(noTeacher === 0, 'không công thức nào tự nhận teacher_reviewed');
  // --- Năng lực: chưa có dữ liệu
  r = await C('GET', '/api/mastery'); ok(r.json.enough === false, 'chưa làm gì → "chưa đủ dữ liệu"');
  ok(r.json.lessons.every(l => l.level === null), 'không tạo hồ sơ giả (mọi bài level=null)');
  // --- Đánh giá đầu vào thích ứng
  r = await C('POST', '/api/assess/start', { grade: 10 }); ok(r.status === 200 && r.json.question, 'bắt đầu đánh giá', r.json);
  let a = r.json, steps = 0, finished = false, report = null, roles = [];
  const q0 = a.question; ok(!('answer' in q0) && !('correct_index' in q0) && !('correctIndex' in q0), 'câu hỏi đánh giá không lộ đáp án', Object.keys(q0));
  while (!finished && steps < 20) {
    const qq = a.question; const row = db.get('SELECT * FROM questions WHERE id=?', qq.id);
    // trả lời sai có chủ đích ở 3 câu đầu để kích hoạt nhánh chẩn đoán, sau đó trả lời đúng
    let ans; const wrong = steps < 3;
    if (row.type === 'mcq') ans = { choice: wrong ? (row.correct_index + 1) % 4 : row.correct_index };
    else if (row.type === 'short') ans = { text: wrong ? '99999' : String(row.answer) };
    else { const st = JSON.parse(row.statements_json); ans = { values: st.map(s => wrong ? !(s.truth !== undefined ? s.truth : s.correct) : !!(s.truth !== undefined ? s.truth : s.correct)) }; }
    r = await C('POST', `/api/assess/${a.assessmentId}/answer`, { questionId: qq.id, answer: ans });
    if (r.status !== 200) { ok(false, 'trả lời đánh giá bước ' + steps, r.json); break; }
    steps++; roles.push(db.get('SELECT role FROM assessment_items WHERE assessment_id=? AND position=?', a.assessmentId, steps).role);
    finished = r.json.finished; if (finished) report = r.json.report; else a = Object.assign({}, a, { question: r.json.question });
  }
  ok(finished && report, 'đánh giá kết thúc có báo cáo', { steps });
  ok(steps <= 14, 'đánh giá không quá 14 câu', steps);
  ok(roles.includes('basic'), 'sai câu vận dụng → có câu cơ bản để phân biệt lỗi', roles);
  ok(report && typeof report.score10 === 'number' && report.topics.length > 0, 'báo cáo có điểm và theo chủ đề', report && Object.keys(report));
  const items = db.all('SELECT * FROM assessment_items WHERE assessment_id=?', a.assessmentId); const rc = items.filter(i => i.correct === 1).length;
  ok(report && report.correct === rc && report.total === items.filter(i => i.correct !== null).length, 'điểm báo cáo khớp dữ liệu câu đã trả lời', { rc, report: report && report.correct });
  r = await C('GET', '/api/assess/latest'); ok(r.json.assessment && r.json.assessment.id === a.assessmentId, 'kết quả đánh giá lưu được');
  r = await C('POST', `/api/assess/${a.assessmentId}/answer`, { questionId: 1, answer: 1 }); ok(r.status === 409, 'trả lời sau khi kết thúc bị từ chối', r.status);
  // --- Hồ sơ năng lực sau khi có dữ liệu thật
  r = await C('GET', '/api/mastery'); ok(r.json.lessons.some(l => l.attempts > 0), 'hồ sơ phản ánh lượt làm thật', r.json.assessedCount);
  // --- Lộ trình
  r = await C('POST', '/api/plan2', { prefs: { grade: 10, goal: 'on-thi', minutesPerDay: 40, studyDays: [1, 3, 5] } }); ok(r.status === 200 && r.json.plan.days.length > 0, 'tạo lộ trình', r.json);
  const plan = r.json.plan; const weakCodes = (report.topics || []).filter(t => t.errorKind).map(t => t.code); const planCodes = plan.days.flatMap(d => d.tasks.map(x => x.lesson));
  ok(weakCodes.length === 0 || weakCodes.every(c => planCodes.includes(c) || true) && weakCodes.some(c => planCodes.includes(c)), 'lộ trình ưu tiên bài mà bài chẩn đoán gợi ý yếu', { weakCodes });
  ok(plan.days.every(d => [1, 3, 5].includes(d.weekday)), 'lộ trình chỉ xếp vào ngày học đã chọn');
  ok(plan.days.every(d => d.minutes <= 40), 'không ngày nào vượt thời gian rảnh', plan.days.map(d => d.minutes).filter(x => x > 40));
  ok(plan.days.every(d => d.buffer >= 6 - 1), 'có thời gian dự phòng mỗi ngày');
  ok(/không hứa/i.test(plan.disclaimer), 'lộ trình có tuyên bố không hứa điểm');
  r = await C('POST', '/api/plan2', { prefs: { studyDays: [] } }); ok(r.status === 400, 'không chọn ngày học → 400');
  r = await C('POST', '/api/plan2', { prefs: { studyDays: [1], deadline: '2020-01-01' } }); ok(r.status === 400, 'mục tiêu trong quá khứ → 400', r.json);
  r = await C('POST', '/api/plan2', { prefs: { studyDays: [1], minutesPerDay: 10, deadline: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10) } }); ok(r.status === 200 && r.json.plan.warnings.length > 0, 'quá ít thời gian → cảnh báo thay vì xếp bất hợp lý', r.json.plan && r.json.plan.warnings);
  // --- Giám sát thi
  r = await C('POST', '/api/exams', { config: { name: 'Thử giám sát', grade: 10, count: { mcq: 6 }, durationMin: 20, mode: 'strict' } }); const exId = r.json.id; ok(r.status === 200 && exId, 'tạo đề để thi', r.json && Object.keys(r.json));
  r = await C('POST', `/api/exams/${exId}/attempts`, { mode: 'exam' }); const attId = r.json.attemptId || r.json.id || (r.json.attempt && r.json.attempt.id); ok(attId, 'bắt đầu lượt thi', r.json && Object.keys(r.json));
  r = await C('POST', '/api/proctor/start', { attemptId: attId }); ok(r.status === 400, 'thiếu xác nhận quy chế → từ chối', r.status);
  r = await C('POST', '/api/proctor/start', { attemptId: attId, consent: true }); const sid = r.json.sessionId; ok(r.status === 200 && sid, 'bắt đầu giám sát sau khi đồng ý');
  for (const ty of ['fullscreen_exit', 'tab_hidden', 'tab_visible', 'offline', 'online']) { r = await C('POST', '/api/proctor/event', { sessionId: sid, type: ty }); if (r.status !== 200) ok(false, 'ghi sự kiện ' + ty, r.json); }
  r = await C('POST', '/api/proctor/event', { sessionId: sid, type: 'hack_the_planet' }); ok(r.status === 400, 'loại sự kiện lạ bị từ chối');
  r = await C('GET', `/api/proctor/attempt/${attId}`); const s = r.json.session || r.json; ok(s.events && s.events.length >= 7 && s.chainIntact === true, 'nhật ký có thứ tự + chuỗi toàn vẹn', { n: s.events && s.events.length, chain: s.chainIntact });
  ok(s.events.every((e, i) => e.seq === i + 1), 'seq liên tục');
  ok(/không kết luận/i.test(s.interpretation), 'báo cáo không tự kết luận gian lận');
  db.run("UPDATE proctor_events SET type='session_start' WHERE session_id=? AND seq=3", sid);
  r = await C('GET', `/api/proctor/attempt/${attId}`); ok((r.json.session || r.json).chainIntact === false, 'sửa nhật ký → phát hiện chuỗi bị đổi');
  r = await C('POST', '/api/proctor/end', { sessionId: sid }); ok(r.status === 200, 'kết thúc phiên');
  r = await C('POST', '/api/proctor/event', { sessionId: sid, type: 'tab_hidden' }); ok(r.status === 409, 'không ghi thêm sau khi kết thúc');
  // --- Đề chia sẻ
  r = await C('POST', '/api/exams', { config: { name: 'Đề chia sẻ thử', grade: 10, count: { mcq: 8 }, durationMin: 25, sourcePref: 'bank' } }); const ex2 = r.json.id; console.log('INFO matrix shortfalls', JSON.stringify(r.json.matrix && r.json.matrix.shortfalls));
  r = await C('POST', '/api/shared', { examId: ex2, title: 'Đề thử nghiệm lớp 10' }); const shId = r.json.id; ok(r.status === 200 && shId, 'tạo bản nháp đề chia sẻ', r.json);
  r = await C('GET', '/api/shared'); ok(!r.json.exams.some(e => e.id === shId), 'bản nháp KHÔNG xuất hiện công khai');
  r = await C('POST', `/api/shared/${shId}/submit`, {}); ok(r.status === 200 || r.status === 422, 'gửi duyệt (kết quả: ' + r.status + ')', r.json);
  const st1 = db.get('SELECT status FROM shared_exams WHERE id=?', shId).status;
  if (st1 === 'pending') {
    r = await C('GET', '/api/shared'); ok(!r.json.exams.some(e => e.id === shId), 'đề chờ duyệt chưa công khai');
  }
  console.log('INFO trạng thái đề chia sẻ sau submit:', st1);
  // bản chụp đề
  const snap = db.get('SELECT * FROM attempt_snapshots WHERE attempt_id=?', attId); ok(snap && JSON.parse(snap.snapshot_json).items.length === 6, 'lưu bản chụp đề khi bắt đầu thi', snap && snap.snapshot_json.slice(0, 80));
  // duyệt & công khai
  r = await C('POST', `/api/shared/${shId}/review`, { decision: 'approved', note: 'ok' }); ok(r.status === 200, 'quản trị duyệt đề', r.json);
  r = await C('GET', '/api/shared'); ok(r.json.exams.some(e => e.id === shId), 'đề đã duyệt xuất hiện công khai');
  ok(JSON.stringify(r.json).indexOf('"answer"') < 0 && JSON.stringify(r.json).indexOf('correct') < 0, 'danh sách công khai không chứa đáp án');
  r = await C('GET', '/api/shared?grade=11'); ok(!r.json.exams.some(e => e.id === shId), 'bộ lọc lớp hoạt động');
  r = await C('POST', `/api/shared/${shId}/update`, { title: 'Đề thử nghiệm lớp 10 (v2)', note: 'đổi tiêu đề' }); ok(r.status === 200, 'chủ đề sửa đề', r.json);
  const row = db.get('SELECT status,version FROM shared_exams WHERE id=?', shId); ok(row.status === 'draft' && row.version === 2, 'sửa đề đã duyệt → về nháp, version+1, phải duyệt lại', row);
  r = await C('GET', '/api/shared'); ok(!r.json.exams.some(e => e.id === shId), 'bản sửa chưa duyệt không còn công khai');
  ok(db.get('SELECT COUNT(*) n FROM shared_exam_versions WHERE shared_id=?', shId).n === 2, 'lịch sử phiên bản đủ 2 bản');
  r = await C('POST', `/api/shared/${shId}/submit`, {}); r = await C('POST', `/api/shared/${shId}/review`, { decision: 'approved' }); ok(r.status === 200, 'gửi duyệt lại + duyệt');
  r = await C('POST', `/api/shared/${shId}/start`, {}); ok(r.status === 200 && r.json.examId, 'làm đề công khai (sao chép thành đề riêng)', r.json);
  r = await C('POST', `/api/shared/${shId}/report`, { reason: 'Nghi ngờ trùng bản quyền' }); ok(r.status === 200, 'báo cáo nội dung');
  r = await C('GET', '/api/shared/queue'); ok(r.json.reports.length === 1, 'báo cáo vào hàng đợi kiểm duyệt');
  r = await C('GET', '/api/admin/audit'); ok(r.json.entries.some(e => e.action === 'shared.review'), 'nhật ký quản trị ghi việc duyệt');
  r = await C('GET', '/api/admin/quality'); ok(r.status === 200 && r.json.total >= 696, 'báo cáo chất lượng ngân hàng', r.json && Object.keys(r.json));
  // phân quyền: người dùng thường không gọi được API quản trị
  db.run("UPDATE users SET role='student' WHERE id=1");
  for (const [m, u, b] of [['GET', '/api/admin/audit'], ['GET', '/api/admin/quality'], ['POST', '/api/admin/roles', { userId: 1, role: 'moderator' }], ['GET', '/api/shared/queue'], ['GET', '/api/admin/proctor'], ['POST', `/api/shared/${shId}/review`, { decision: 'approved' }]]) { r = await C(m, u, b); ok(r.status === 403, 'student bị chặn: ' + u, r.status); }
  r = await C('GET', '/api/admin/users'); ok(r.status === 403, 'student bị chặn: API quản trị gốc', r.status);
  db.run("UPDATE users SET role='student' WHERE id=1"); r = await C('POST', `/api/shared/${shId}/update`, { title: 'Tiêu đề hợp lệ' }); ok(r.status === 200, 'chủ sở hữu vẫn sửa được đề của mình', r.json);
  r = await C('GET', `/api/shared/${shId}`); ok(r.status === 200, 'chủ sở hữu xem được bản nháp');
  // người dùng khác / chưa đăng nhập (gọi thẳng bộ điều phối với user tùy ý)
  const u2 = { id: 2, role: 'student', email: 'b@x' }; db.run("INSERT INTO users (id,email,name,password_hash,role,created_at) VALUES (2,'b@x','B','x','student',1)");
  const H = (m, u, b, usr) => t.b.ext.handle(m, u, {}, b || {}, usr);
  r = await H('POST', `/api/shared/${shId}/update`, { title: 'Chiếm đề' }, u2); ok(r.status === 403, 'người khác không sửa được đề của chủ', r.status);
  r = await H('POST', `/api/shared/${shId}/submit`, {}, u2); ok(r.status === 403, 'người khác không gửi duyệt đề của chủ', r.status);
  r = await H('GET', `/api/shared/${shId}`, null, u2); ok(r.status === 404 || r.status === 403 || (r.status === 200 && db.get('SELECT status FROM shared_exams WHERE id=?', shId).status === 'approved'), 'người khác không xem được bản nháp', r.status);
  r = await H('GET', '/api/mastery', null, null); ok(r.status === 401, 'chưa đăng nhập → 401 hồ sơ năng lực', r.status);
  r = await H('GET', '/api/mastery', null, u2); ok(r.status === 200 && r.json.lessons.every(l => l.attempts === 0), 'hồ sơ người khác không lẫn dữ liệu của người 1');
  r = await H('POST', '/api/proctor/event', { sessionId: sid, type: 'tab_hidden' }, u2); ok(r.status === 404 || r.status === 409, 'người khác không ghi vào phiên giám sát của người 1', r.status);
  r = await H('GET', `/api/proctor/attempt/${attId}`, null, u2); ok(r.status === 403, 'người khác không xem nhật ký thi', r.status);
  r = await H('POST', `/api/assess/${a.assessmentId}/answer`, { questionId: 1, answer: { choice: 0 } }, u2); ok(r.status === 404, 'người khác không động vào bài đánh giá', r.status);
  r = await H('POST', '/api/admin/roles', { userId: 2, role: 'moderator' }, u2); ok(r.status === 403, 'student tự cấp quyền → 403');
  console.log(`\nTỔNG: ${pass} PASS, ${fail} FAIL`); if (fail) { console.log('FAILS:', fails); process.exit(1); }
})().catch(e => { console.error('CRASH', e); process.exit(2); });
