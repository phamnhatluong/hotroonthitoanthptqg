// firestore.eco.rules phải khớp cấu hình lõi (số tiền, hạn mức, giá, cấp bậc) và cân bằng ngoặc. node tests/eco-rules-sync.js
const fs = require('fs'), path = require('path'); const E = require('../js/mt-eco-core.js'); const { build } = require('../tools/gen-eco-rules.js');
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const file = fs.readFileSync(path.join(__dirname, '..', 'firestore.eco.rules'), 'utf8');
ok(file === build(), 'firestore.eco.rules đã lỗi thời — chạy: node tools/gen-eco-rules.js');
// cân bằng ngoặc (bỏ nội dung chuỗi)
const stripped = file.replace(/\/\/.*$/gm, '').replace(/'(?:[^'\\]|\\.)*'/g, "''");
for (const [o, c] of [['{', '}'], ['(', ')'], ['[', ']']]) ok((stripped.split(o).length - 1) === (stripped.split(c).length - 1), 'ngoặc ' + o + c + ' không cân bằng');
// mọi nguồn thưởng có mặt đúng số tiền
Object.entries(E.EARN).forEach(([k, r]) => ok(new RegExp("'" + k + "': " + r.amount + '[,}]').test(file), 'thiếu/sai số tiền nguồn ' + k));
E.ITEMS.filter(i => i.price.pp > 0).forEach(i => ok(file.includes("'" + i.id + "': " + i.price.pp), 'thiếu giá ' + i.id));
E.ITEMS.filter(i => i.grant).forEach(i => ok(file.includes("'" + i.id + "'"), 'thiếu vật phẩm độc quyền ' + i.id));
ok(file.includes("'island_size:2': 30") && file.includes("'build_limit:3': 90"), 'giá nâng cấp WM');
// hạn mức theo ngày khớp cấu hình
ok(/d\.src in \['exam_pass'\] && \(d\.key == string\(ecoDayNow\(\)\) \+ ':1' \|\| d\.key == string\(ecoDayNow\(\)\) \+ ':2'\)/.test(file), 'exam_pass tối đa 2/ngày');
// mỗi nguồn thuộc đúng một nhóm phạm vi
Object.entries(E.EARN).forEach(([k, r]) => { const re = new RegExp("d\\.src in \\[[^\\]]*'" + k + "'[^\\]]*\\]", 'g'); const m = (file.match(re) || []).length; ok(m === 1, 'nguồn ' + k + ' xuất hiện ở ' + m + ' nhóm phạm vi (cần 1)'); });
// không có số tiền dương nào cho nguồn lạ; chỉ ba loại giao dịch
ok(/earnOk\(d\) \|\| shopOk\(d\) \|\| upgOk\(d\)/.test(file), 'chỉ 3 loại giao dịch hợp lệ');
// Study-to-Unlock 6-tier rules sync
ok(file.includes('match /studyPublic/{uid}') && file.includes('studyRate(request.auth.uid) >= 60') && file.includes('studyRate(u) >= 40') && file.includes('studyRate(uid) >= 100'), 'luật Study-to-Unlock 40%/60%/100% khớp cấu hình');
ok(file.includes('match /user_outlines/{outlineId}') && file.includes('match /user_exams/{examId}') && file.includes('match /exam_attempts/{attemptId}') && file.includes('official_nguyendu_gk1_2026_2027'), 'luật user_outlines / user_exams / exam_attempts & đề THPT Nguyễn Du');
console.log(bad ? 'FAILS ' + bad + '/' + n : 'ALL PASS ' + n); process.exit(bad ? 1 : 0);
