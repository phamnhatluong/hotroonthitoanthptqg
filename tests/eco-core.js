// Kiểm thử lõi hệ sinh thái (Node): node tests/eco-core.js
const E = require('../js/mt-eco-core.js'); let bad = 0, n = 0;
function ok(c, m) { n++; if (!c) { bad++; console.log('FAIL', m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' → ' + JSON.stringify(a) + ' ≠ ' + JSON.stringify(b)); }
const all = (st) => Object.fromEntries(E.SKILLS.map(s => [s.id, { state: st }]));
// Perfect Rate
eq(E.perfectRate({}), 0, 'PR rỗng = 0');
eq(E.perfectRate(all('mastered')), 100, 'PR đủ = 100');
const half = Object.fromEntries(E.SKILLS.map(s => [s.id, { state: 'r1' }])); eq(E.perfectRate(half), 50, 'toàn bộ r1 = 50');
const totW = E.SKILLS.reduce((a, s) => a + s.w, 0), s0 = E.SKILLS[0];
eq(E.perfectRate({ [s0.id]: { state: 'mastered' } }), Math.round(s0.w / totW * 1000) / 10, 'một kỹ năng = w/Σw');
// mẫu số cố định: kỹ năng lạ/null không làm đổi PR
const m1 = { [s0.id]: { state: 'mastered' } }; const m2 = Object.assign({ 'zzz/unknown': { state: 'mastered' } }, m1);
eq(E.perfectRate(m1), E.perfectRate(m2), 'kỹ năng ngoài chương trình không làm tăng PR');
ok(E.perfectRate(Object.fromEntries(E.SKILLS.slice(0, 33).map(s => [s.id, { state: 'mastered' }]))) < 100, '33/34 chưa phải 100%');
// Exam PR
const cnt = { [E.SKILLS[0].id]: 3, [E.SKILLS[1].id]: 1 };
eq(E.examPerfectRate({ [E.SKILLS[0].id]: { state: 'mastered' } }, cnt), Math.round(E.SKILLS[0].w * 3 / (E.SKILLS[0].w * 3 + E.SKILLS[1].w) * 1000) / 10, 'Exam PR theo số câu');
eq(E.examPerfectRate({}, {}), 0, 'Exam PR rỗng');
// Cấp bậc đúng mốc spec
[[0, 1], [19.9, 1], [20, 2], [39.9, 2], [40, 3], [59.9, 3], [60, 4], [79.9, 4], [80, 5], [99.9, 5], [100, 6]].forEach(([pr, n]) => eq(E.rankOf(pr).n, n, 'rank ' + pr));
eq(E.RANKS.map(r => r.name), ['Người khai phá', 'Nhà khám phá', 'Nhà kiến tạo', 'Kiến trúc sư', 'Bậc thầy', 'Huyền thoại hoàn hảo'], 'tên cấp bậc');
eq(E.nextRank(100), null, 'hết cấp'); eq(E.nextRank(25).n, 3, 'cấp kế');
ok(E.unlocksFor(3).publish && !E.unlocksFor(2).publish && E.unlocksFor(2).visit && !E.unlocksFor(1).visit, 'đặc quyền theo cấp');
ok(E.unlocksFor(4).collab && !E.unlocksFor(3).collab && E.unlocksFor(6).hall && !E.unlocksFor(5).hall, 'đặc quyền cộng tác/đại sảnh');
// Mastery Challenge: máy trạng thái
eq(E.applyChallenge(null, 5, 5).state, 'mastered', '5/5 + 5/5 = làm chủ');
eq(E.applyChallenge(null, 5, 4).state, 'r1', '5/5 + 4/5 = r1');
eq(E.applyChallenge(null, 4, null).state, 'none', '4/5 vòng 1 = chưa');
eq(E.applyChallenge({ state: 'mastered' }, 0, 0).state, 'mastered', 'không bao giờ hạ cấp mastered');
eq(E.applyChallenge({ state: 'r1' }, 2, null).state, 'r1', 'r1 giữ nguyên khi thất bại');
// kỹ năng yếu
const rows = [{ skill: s0.id, correct: false }, { skill: s0.id, correct: false }, { skill: E.SKILLS[1].id, correct: true }, { skill: E.SKILLS[2].id, correct: false }, { skill: 'x/y', correct: false }, { skill: null, correct: false }];
const ws = E.weakSkills(rows, {}); eq(ws.map(x => x.skill + ':' + x.wrong), [s0.id + ':2', E.SKILLS[2].id + ':1'], 'weakSkills nhóm + sắp xếp + bỏ kỹ năng lạ');
eq(E.weakSkills(rows, { [s0.id]: { state: 'mastered' } }).map(x => x.skill), [E.SKILLS[2].id], 'bỏ kỹ năng đã làm chủ');
// Luật thưởng & khóa idempotency
const T = Date.UTC(2026, 10, 23, 5, 0, 0);
eq(E.earnKey('skill', T, { key: s0.id }).id, 'skill:' + s0.id.toLowerCase().replace(/[^a-z0-9_.\-]/g, '-'), 'khóa once');
eq(E.earnKey('exam_pass', T, { slot: 2 }).id, 'exam_pass:20261123:2', 'khóa daily');
ok(/^weekly_goal:W\d+$/.test(E.earnKey('weekly_goal', T).id), 'khóa weekly');
eq(E.earnKey('weekly_goal', T).id, E.earnKey('weekly_goal', T + 3 * 86400000 - 1 - 5 * 3600000).id, 'cùng tuần cùng khóa');
// 23/11/2026 là Thứ Hai: tuần mới bắt đầu đúng Thứ Hai
eq(new Date(T).getUTCDay(), 1, '23/11/2026 là Thứ Hai');
const monStart = Date.UTC(2026, 10, 23); ok(E.weekIdx(monStart) !== E.weekIdx(monStart - 1), 'tuần đổi vào 00:00 UTC Thứ Hai'); ok(E.weekIdx(monStart) === E.weekIdx(monStart + 6 * 86400000 + 86399999), 'tuần kéo đủ 7 ngày');
let threw = false; try { E.earnKey('nope', T); } catch (e) { threw = true; } ok(threw, 'nguồn lạ bị từ chối');
eq(E.dailySlots('exam_pass'), [1, 2], 'exam_pass tối đa 2 ô/ngày'); eq(E.dailySlots('daily_learning'), [1], 'daily_learning 1 ô');
// Spec: PP nhận/WM nhận
const E_ = E.EARN; eq([E_.exam_first.amount, E_.exam_pass.amount, E_.skill.amount, E_.mc_done.amount, E_.full_exam.amount, E_.weekly_goal.amount, E_.streak7.amount, E_.improve.amount], [10, 5, 10, 5, 15, 20, 20, 10], 'bảng PP đúng yêu cầu');
eq([E_.explore.amount, E_.quest_side.amount, E_.quest_main.amount, E_.hidden.amount, E_.restore.amount], [10, 5, 20, 5, 15], 'bảng WM đúng yêu cầu');
ok(Object.keys(E_).every(k => E_[k].cur === 'pp' || E_[k].cur === 'wm'), 'mọi luật có đơn vị');
ok(['explore', 'quest_side', 'quest_main', 'hidden', 'restore', 'daily_world', 'daily_building', 'weekly_adventure', 'weekly_community'].every(k => E_[k].cur === 'wm') && ['exam_first', 'exam_pass', 'skill', 'mc_done', 'full_exam', 'weekly_goal', 'streak7', 'improve', 'daily_learning'].every(k => E_[k].cur === 'pp'), 'PP chỉ từ học tập, WM chỉ từ game');
// Giá theo yêu cầu
const P = (id) => E.ITEM_BY_ID[id].price.pp;
eq([P('frame_blue'), P('frame_glow_aqua'), P('frame_legend'), P('bg_dawn'), P('title_young'), P('name_gold'), P('pack_wood'), P('bp_house'), P('skin_astro'), P('pet_slime')], [100, 250, 600, 200, 300, 350, 250, 200, 400, 800], 'bảng giá đúng yêu cầu');
ok(E.ITEMS.every(i => i.price.pp >= 0 && i.price.wm >= 0) && new Set(E.ITEMS.map(i => i.id)).size === E.ITEMS.length, 'id duy nhất, giá hợp lệ');
ok(E.ITEMS.filter(i => i.grant).every(i => i.price.pp === 0 && i.minRank === 6), 'vật phẩm độc quyền chỉ cấp ở rank 6');
ok(!E.ITEMS.some(i => /điểm thi|gian lận|tăng PR|tăng điểm/i.test(i.name + i.desc)), 'không bán lợi thế học thuật');
// canBuy
ok(!E.canBuy(E.ITEM_BY_ID.frame_blue, { pp: 99, wm: 0 }, 1, {}).ok, 'thiếu PP'); ok(E.canBuy(E.ITEM_BY_ID.frame_blue, { pp: 100, wm: 0 }, 1, {}).ok, 'đủ PP');
ok(!E.canBuy(E.ITEM_BY_ID.pet_slime, { pp: 9999, wm: 0 }, 1, {}).ok, 'thiếu cấp bậc'); ok(!E.canBuy(E.ITEM_BY_ID.frame_blue, { pp: 500 }, 1, { frame_blue: 1 }).ok, 'đã sở hữu');
ok(!E.canBuy(E.ITEM_BY_ID.frame_perfect, { pp: 9999 }, 6, {}).ok, 'không mua được vật phẩm cấp tự động');
// Bài thi hợp lệ + streak + hash
ok(E.isValidExam({ questions: 12, durationSec: 600, answered: 12 }) && !E.isValidExam({ questions: 12, durationSec: 20, answered: 12 }) && !E.isValidExam({ questions: 12, durationSec: 600, answered: 3 }) && !E.isValidExam({ questions: 3, durationSec: 600, answered: 3 }) && !E.isValidExam({ questions: 12, durationSec: 600, answered: 12, flagged: true }), 'bài thi hợp lệ');
eq(E.skillSetHash(['b', 'a', 'a']), E.skillSetHash(['a', 'b']), 'hash không phụ thuộc thứ tự/trùng');
const D = (k) => E.dayInt(T - k * 86400000);
eq(E.streakLen([D(0), D(1), D(2), D(4)], T), 3, 'streak 3'); eq(E.streakLen([D(1), D(2)], T), 2, 'streak tính từ hôm qua'); eq(E.streakLen([D(3)], T), 0, 'đứt chuỗi');
// Nâng cấp WM + mùa
eq([E.upgradeCost('island_size', 1), E.upgradeCost('island_size', 2), E.upgradeCost('build_limit', 1), E.upgradeCost('x', 1)], [30, 70, 40, null], 'giá nâng cấp WM');
ok(E.seasonId(T) === E.seasonId(T + 86400000) && E.seasonId(T) !== E.seasonId(T + 28 * 86400000), 'mùa 28 ngày');
ok(E.SKILLS.length === 34 && E.skillFromKey(E.skillKey(s0.id)) === s0.id, 'khóa kỹ năng an toàn cho Firestore');
console.log(bad ? 'FAILS ' + bad + '/' + n : 'ALL PASS ' + n); process.exit(bad ? 1 : 0);
