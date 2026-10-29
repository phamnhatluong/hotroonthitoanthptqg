// js/video-analysis.js (createScanner) cho CÙNG báo cáo với video_analyzer.analyze_video của alert2.0 (chạy thật bằng Python trên video tổng hợp 60 s).
const fs = require('fs'), path = require('path'); const V = require('../js/video-analysis.js');
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? (pass++, console.log('PASS', n)) : (fail++, console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x).slice(0, 400))); };
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/video-parity.json'), 'utf8'));
const sc = V.createScanner(); fx.sample_frames.forEach(fi => sc.frame(fi / fx.fps, fi, fx.schedule[String(fi)]));
const rep = sc.report(fx.duration_sec, fx.fps), want = fx.expected;
const slim = e => ({ time_sec: e.time_sec, frame_index: e.frame_index, person_index: e.person_index, reasons: e.reasons, timecode: e.timecode });
ok(want.total_alerts > 20, 'kịch bản đủ phong phú (' + want.total_alerts + ' mốc)');
ok(JSON.stringify(rep.events.map(slim)) === JSON.stringify(want.events), 'danh sách mốc (thời điểm, khung, người, dấu hiệu) giống hệt bản Python', rep.events.slice(0, 2).map(slim));
ok(JSON.stringify(rep.reason_counts) === JSON.stringify(want.reason_counts), 'thống kê theo loại giống hệt', [rep.reason_counts, want.reason_counts]);
ok(rep.analyzed_frames === want.analyzed_frames && rep.total_alerts === want.total_alerts && rep.alerts_per_minute === fx.alerts_per_minute, 'số khung / số mốc / mốc mỗi phút giống hệt');
// giới hạn ảnh minh chứng
const s2 = V.createScanner({ maxSnapshots: 3 }); let snaps = 0; for (let i = 0; i < 40; i++) s2.frame(i * 4, i, [['cúi xuống']]).forEach(e => { if (e.wantSnapshot) snaps++; });
ok(snaps === 3 && s2.report(160, 6).total_alerts === 40, 'ảnh minh chứng bị chặn ở mức tối đa nhưng mốc vẫn được ghi');
// cooldown 3 s theo từng người
const s3 = V.createScanner(); const n = (t, p) => s3.frame(t, 0, p).length;
ok(n(0, [['cúi xuống'], ['cúi xuống']]) === 2 && n(1, [['cúi xuống'], []]) === 0 && n(2.99, [['cúi xuống']]) === 0 && n(3, [['cúi xuống']]) === 1 && n(3.5, [['cúi xuống'], ['cúi xuống']]) === 1, 'cooldown 3 s tính riêng từng người (người 1 chưa báo từ giây 0 nên báo được ở 3,5 s; người 0 vừa báo ở 3 s thì chưa)');
ok(V.timecode(59.9) === '00:59' && V.timecode(61) === '01:01' && V.timecode(3725) === '01:02:05' && V.timecode(-5) === '00:00', 'định dạng mốc thời gian');
// xuất báo cáo
const r2 = { events: [{ timecode: '00:05', time_sec: 5, person_index: 0, reasons: ['cúi xuống'], thumb: 'data:image/jpeg;base64,AAAA', wantSnapshot: true }] , duration_sec: 10 };
const csv = V.toCsv(r2, '=HYPERLINK("x")'); ok(csv.includes('"\'=HYPERLINK(""x"")"') && !/(^|,)=/.test(csv.split('\r\n')[1]), 'CSV chống tiêm công thức (ô bắt đầu bằng =)', csv);
const js = V.toJson(r2, 'a.mp4'); ok(!/data:image|base64|wantSnapshot/.test(js) && /gợi ý/.test(js), 'JSON không chứa ảnh, có ghi chú "chỉ là gợi ý"');
console.log(`\n${pass} PASS / ${fail} FAIL`); process.exit(fail ? 1 : 0);
