/*
 * MTEco — lõi THUẦN (không DOM, không Firebase) của hệ sinh thái: kỹ năng, Perfect Rate (PR), cấp bậc, luật thưởng PP/WM,
 * danh mục cửa hàng, khóa idempotency. Dùng chung cho trình duyệt và Node (tests/eco-core.js).
 * MỌI con số cấu hình (thưởng, giá, cấp bậc) nằm trong file này — các nơi khác chỉ đọc từ MTEco.CFG; firestore.rules lặp lại
 * bảng số tiền/hạn mức ở PHÍA MÁY CHỦ (xem firestore.rules, khối "ECO") — khi đổi số ở đây phải đổi cả ở đó.
 */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.MTEco = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------------------------------------------------------------- Kỹ năng (lấy từ generator thật: bài học × dạng bài)
  // [id, lớp, trọng số, tên bài, tên dạng, mức khó có sẵn, loại câu có sẵn]
  var RAW = [["g09-phan-so/tinh-phan-so", 9, 1, "Phân số và các phép tính", "Cộng, trừ, nhân, chia phân số", [1, 2, 3], ["mcq", "short"]], ["g09-pt-bac-nhat/giai-pt-bac-nhat", 9, 1, "Phương trình bậc nhất một ẩn", "Giải phương trình bậc nhất một ẩn", [1, 2, 3], ["mcq", "short"]], ["g09-hang-dang-thuc/khai-trien-phan-tich", 9, 1, "Hằng đẳng thức và phân tích đa thức thành nhân tử", "Hằng đẳng thức và phân tích đa thức thành nhân tử", [1, 2, 3], ["mcq", "short"]], ["g09-can-bac-hai/rut-gon-can", 9, 1, "Căn bậc hai: rút gọn và trục căn thức", "Căn bậc hai: rút gọn và trục căn thức", [1, 2, 3], ["mcq", "short"]], ["g10-pt-bac-hai/giai-pt-bac-hai", 10, 1, "Phương trình bậc hai", "Giải phương trình bậc hai", [1, 2, 3], ["mcq", "short"]], ["g10-pt-bac-hai/dinh-ly-viete", 10, 1, "Phương trình bậc hai", "Tổng và tích hai nghiệm (Viète)", [1, 2, 3, 4], ["mcq", "short"]], ["g10-pt-quy-ve-bac-hai/pt-chua-can-bac-hai", 10, 1, "Phương trình chứa căn bậc hai", "Phương trình chứa căn bậc hai", [3, 4], ["mcq", "short"]], ["g10-ham-bac-hai/parabol-dinh-truc", 10, 1, "Hàm số bậc hai", "Parabol: trục đối xứng, đỉnh, giá trị lớn nhất / nhỏ nhất", [1, 2, 3, 4], ["mcq", "short"]], ["g10-ham-bac-hai/dung-sai-ham-bac-hai", 10, 1, "Hàm số bậc hai", "Đúng/Sai về hàm số bậc hai", [2, 3], ["tf"]], ["g10-bpt-bac-hai/giai-bpt-bac-hai", 10, 1, "Bất phương trình bậc hai", "Giải bất phương trình bậc hai", [1, 2, 3], ["mcq", "short"]], ["g10-he-pt/he-pt-bac-nhat-2-an", 10, 1, "Hệ phương trình bậc nhất hai ẩn", "Hệ phương trình bậc nhất hai ẩn", [1, 2, 3, 4], ["mcq", "short"]], ["g10-toa-do-mat-phang/vecto-toa-do-oxy", 10, 1, "Tọa độ vectơ trong mặt phẳng Oxy", "Tọa độ vectơ trong mặt phẳng Oxy", [1, 2, 3, 4], ["mcq", "short"]], ["g10-to-hop/hoan-vi-chinh-hop-to-hop", 10, 1, "Hoán vị, chỉnh hợp, tổ hợp", "Hoán vị, chỉnh hợp, tổ hợp", [1, 2, 3, 4], ["mcq", "short"]], ["g10-thong-ke/so-dac-trung-mau", 10, 1, "Số đặc trưng của mẫu số liệu", "Số đặc trưng của mẫu số liệu", [1, 2, 3, 4], ["mcq", "short"]], ["g11-cap-so-cong-nhan/cap-so-cong", 11, 1.25, "Cấp số cộng và cấp số nhân", "Cấp số cộng", [1, 2, 3, 4], ["mcq", "short"]], ["g11-cap-so-cong-nhan/cap-so-nhan", 11, 1.25, "Cấp số cộng và cấp số nhân", "Cấp số nhân", [1, 2, 3, 4], ["mcq", "short"]], ["g11-gioi-han/gioi-han-day-so", 11, 1.25, "Giới hạn của dãy số", "Giới hạn của dãy số", [1, 2, 3, 4], ["mcq", "short"]], ["g11-luong-giac/pt-luong-giac-co-ban", 11, 1.25, "Phương trình lượng giác cơ bản", "Phương trình lượng giác cơ bản", [1, 2, 3, 4], ["mcq", "short"]], ["g11-dao-ham/tinh-dao-ham", 11, 1.25, "Đạo hàm", "Tính đạo hàm", [1, 2, 3, 4], ["mcq", "short"]], ["g11-dao-ham/dung-sai-dao-ham", 11, 1.25, "Đạo hàm", "Đúng/Sai về đạo hàm", [2, 3], ["tf"]], ["g11-mu-logarit/pt-mu-logarit", 11, 1.25, "Phương trình mũ và lôgarit", "Phương trình mũ và lôgarit", [1, 2, 3, 4], ["mcq", "short"]], ["g11-xac-suat/xac-suat-co-dien", 11, 1.25, "Xác suất cổ điển", "Xác suất cổ điển", [1, 2, 3, 4], ["mcq", "short"]], ["g12-ung-dung-dao-ham/tinh-don-dieu", 12, 1.5, "Ứng dụng đạo hàm: đơn điệu, cực trị, GTLN-GTNN", "Tính đơn điệu của hàm số", [1, 2, 3, 4], ["mcq", "short"]], ["g12-ung-dung-dao-ham/cuc-tri", 12, 1.5, "Ứng dụng đạo hàm: đơn điệu, cực trị, GTLN-GTNN", "Cực trị của hàm số", [1, 2, 3, 4], ["mcq", "short"]], ["g12-ung-dung-dao-ham/gtln-gtnn", 12, 1.5, "Ứng dụng đạo hàm: đơn điệu, cực trị, GTLN-GTNN", "Giá trị lớn nhất, nhỏ nhất trên đoạn", [1, 2, 3, 4], ["mcq", "short"]], ["g12-khao-sat-ham-so/tiem-can", 12, 1.5, "Khảo sát hàm số: tiệm cận và hàm bậc ba", "Đường tiệm cận của đồ thị hàm số", [1, 2, 3], ["mcq", "short"]], ["g12-khao-sat-ham-so/dung-sai-ham-bac-ba", 12, 1.5, "Khảo sát hàm số: tiệm cận và hàm bậc ba", "Đúng/Sai về hàm bậc ba", [2, 3], ["tf"]], ["g12-nguyen-ham-tich-phan/nguyen-ham", 12, 1.5, "Nguyên hàm và tích phân", "Nguyên hàm", [1, 2, 3, 4], ["mcq", "short"]], ["g12-nguyen-ham-tich-phan/tich-phan", 12, 1.5, "Nguyên hàm và tích phân", "Tích phân", [1, 2, 3, 4], ["mcq", "short"]], ["g12-ung-dung-tich-phan/dien-tich-the-tich", 12, 1.5, "Ứng dụng tích phân: diện tích, thể tích", "Ứng dụng tích phân: diện tích, thể tích", [1, 2, 3, 4], ["mcq", "short"]], ["g12-toa-do-khong-gian/vecto-toa-do-oxyz", 12, 1.5, "Tọa độ vectơ và điểm trong không gian Oxyz", "Tọa độ vectơ và điểm trong không gian Oxyz", [1, 2, 3, 4], ["mcq", "short"]], ["g12-phuong-trinh-mat-phang-duong-thang/mat-phang-duong-thang", 12, 1.5, "Phương trình mặt phẳng và đường thẳng trong không gian", "Phương trình mặt phẳng và đường thẳng trong không gian", [1, 2, 3, 4], ["mcq", "short"]], ["g12-xac-suat-co-dieu-kien/xac-suat-co-dieu-kien", 12, 1.5, "Xác suất có điều kiện", "Xác suất có điều kiện", [1, 2, 3, 4], ["mcq", "short"]], ["g12-thong-ke-ghep-nhom/thong-ke-ghep-nhom", 12, 1.5, "Số đặc trưng của mẫu số liệu ghép nhóm", "Số đặc trưng của mẫu số liệu ghép nhóm", [1, 2, 3, 4], ["mcq", "short"]]];
  var SKILLS = RAW.map(function (r) { var p = r[0].split('/'); return { id: r[0], lesson: p[0], pt: p[1], grade: r[1], w: r[2], lessonName: r[3], name: r[4], levels: r[5], types: r[6] }; });
  var SKILL_BY_ID = {}; SKILLS.forEach(function (s) { SKILL_BY_ID[s.id] = s; });
  function skillKey(id) { return String(id).replace(/\//g, '__'); }      // id an toàn cho Firestore doc
  function skillFromKey(k) { return String(k).replace(/__/g, '/'); }
  function skillId(lesson, pt) { return lesson + '/' + pt; }

  // ---------------------------------------------------------------- Perfect Rate
  /** Mức làm chủ M_i ∈ [0,1]: mastered=1; r1 (qua vòng 1, chưa qua vòng 2)=0,5; còn lại 0. */
  var M_BY_STATE = { mastered: 1, r1: 0.5 };
  function masteryOf(rec) { return rec && M_BY_STATE[rec.state] !== undefined ? M_BY_STATE[rec.state] : 0; }
  /**
   * PR = Σ wᵢMᵢ / Σ wᵢ × 100, tổng chạy trên TOÀN BỘ kỹ năng của chương trình (mẫu số cố định) — không đổi mẫu số theo
   * số bài đã làm nên không thể tăng giả tạo. mastery = { [skillId]: {state} }. Trả về số 0..100 (làm tròn 1 chữ số).
   */
  function perfectRate(mastery, skills) {
    skills = skills || SKILLS; var num = 0, den = 0;
    skills.forEach(function (s) { num += s.w * masteryOf(mastery && mastery[s.id]); den += s.w; });
    return den ? Math.round(num / den * 1000) / 10 : 0;
  }
  /** Exam PR: mức làm chủ của RIÊNG một bài thi = trọng số theo số câu mỗi kỹ năng xuất hiện trong bài. counts = {skillId: số câu}. */
  function examPerfectRate(mastery, counts) {
    var num = 0, den = 0; Object.keys(counts || {}).forEach(function (id) { var s = SKILL_BY_ID[id]; if (!s) return; var w = s.w * counts[id]; num += w * masteryOf(mastery && mastery[id]); den += w; });
    return den ? Math.round(num / den * 1000) / 10 : 0;
  }

  // ---------------------------------------------------------------- Cấp bậc + đặc quyền
  var RANKS = [
    { n: 1, min: 0, name: 'Người khai phá', icon: 'leaf', color: '#64748b', perks: ['Đảo cá nhân', 'Vật liệu cơ bản', 'Khu vực hướng dẫn'], unlock: { islandLevel: 1, visit: false, publish: false, collab: false, advancedTools: false, challenges: false, hall: false } },
    { n: 2, min: 20, name: 'Nhà khám phá', icon: 'compass', color: '#0ea5e9', perks: ['Mở rộng đảo (cấp 2)', 'Tham quan thế giới công khai', 'Vật liệu trang trí mới'], unlock: { islandLevel: 2, visit: true, publish: false, collab: false, advancedTools: false, challenges: false, hall: false } },
    { n: 3, min: 40, name: 'Nhà kiến tạo', icon: 'hammer', color: '#16a34a', perks: ['Công khai thế giới cá nhân', 'Mở khóa vùng đất mới (đảo cấp 3)', 'Tham gia hoạt động sáng tạo'], unlock: { islandLevel: 3, visit: true, publish: true, collab: false, advancedTools: false, challenges: false, hall: false } },
    { n: 4, min: 60, name: 'Kiến trúc sư', icon: 'blueprint', color: '#d97706', perks: ['Công cụ xây dựng nâng cao (lấp đầy khối)', 'Mời người khác cộng tác', 'Công trình cao cấp'], unlock: { islandLevel: 3, visit: true, publish: true, collab: true, advancedTools: true, challenges: false, hall: false } },
    { n: 5, min: 80, name: 'Bậc thầy', icon: 'crown', color: '#7c3aed', perks: ['Tạo thử thách riêng cho khách tham quan', 'Tổ chức sự kiện theo quyền được cấp'], unlock: { islandLevel: 3, visit: true, publish: true, collab: true, advancedTools: true, challenges: true, hall: false } },
    { n: 6, min: 100, name: 'Huyền thoại hoàn hảo', icon: 'star', color: '#e11d48', perks: ['Đại sảnh Hoàn hảo', 'Viền avatar độc quyền', 'Danh hiệu huyền thoại', 'Hiệu ứng đặc biệt trong game'], unlock: { islandLevel: 3, visit: true, publish: true, collab: true, advancedTools: true, challenges: true, hall: true } }
  ];
  function rankOf(pr) { var r = RANKS[0]; RANKS.forEach(function (x) { if (pr >= x.min) r = x; }); return r; }
  function nextRank(pr) { for (var i = 0; i < RANKS.length; i++) if (pr < RANKS[i].min) return RANKS[i]; return null; }
  /** Đặc quyền theo cấp bậc ĐÃ ĐẠT TỐI ĐA (highestRank lưu lâu dài, nên PR có giảm cũng không mất quyền). */
  function unlocksFor(rankN) { return RANKS[Math.max(0, Math.min(RANKS.length, rankN) - 1)].unlock; }

  // ---------------------------------------------------------------- Luật thưởng (nguồn duy nhất của mọi số tiền)
  // scope: once = một lần cho mỗi "key"; daily = tối đa cap lần/ngày; weekly = một lần/tuần. cur: pp | wm.
  var EARN = {
    exam_first:     { cur: 'pp', amount: 10, scope: 'once',   label: 'Bài thi hợp lệ đầu tiên', desc: 'Hoàn thành bài thi hợp lệ đầu tiên của bạn.', icon: 'flag', go: '#/exam' },
    exam_pass:      { cur: 'pp', amount: 5,  scope: 'daily',  cap: 2, label: 'Hoàn thành bài thi đạt điều kiện', desc: 'Bài thi hợp lệ đạt từ 5,0/10. Tối đa 2 lần mỗi ngày.', icon: 'file', go: '#/exam' },
    skill:          { cur: 'pp', amount: 10, scope: 'once',   label: 'Làm chủ kỹ năng mới', desc: 'Qua Mastery Challenge (2 vòng 5/5). Mỗi kỹ năng chỉ nhận một lần.', icon: 'target', go: '#/rewards/mastery' },
    mc_done:        { cur: 'pp', amount: 5,  scope: 'once',   label: 'Hoàn thành Mastery Challenge', desc: 'Hoàn thành trọn thử thách khắc phục của một kỹ năng (một lần cho mỗi kỹ năng).', icon: 'check', go: '#/rewards/mastery' },
    full_exam:      { cur: 'pp', amount: 15, scope: 'once',   label: 'Làm chủ toàn bộ một đề', desc: 'Mọi kỹ năng xuất hiện trong một bài thi đều đã làm chủ. Mỗi bộ kỹ năng chỉ nhận một lần.', icon: 'trend', go: '#/exam' },
    weekly_goal:    { cur: 'pp', amount: 20, scope: 'weekly', label: 'Mục tiêu tuần', desc: 'Trong tuần: làm chủ 2 kỹ năng HOẶC hoàn thành 3 bài thi hợp lệ.', icon: 'cal', go: '#/rewards/mastery' },
    streak7:        { cur: 'pp', amount: 20, scope: 'weekly', label: 'Chuỗi học tập 7 ngày', desc: 'Học (thi hợp lệ hoặc Mastery) 7 ngày liên tiếp.', icon: 'sun', go: '#/exam' },
    improve:        { cur: 'pp', amount: 10, scope: 'weekly', label: 'Cải thiện điểm thi cá nhân', desc: 'Một bài thi hợp lệ cao hơn kỷ lục cá nhân ≥ 0,5 điểm (cần ≥ 3 bài thi trước đó). Mỗi tuần một lần.', icon: 'trend', go: '#/exam' },
    daily_learning: { cur: 'pp', amount: 3,  scope: 'daily',  cap: 1, label: 'Daily Learning', desc: 'Hoàn thành một vòng Mastery hoặc một bài thi hợp lệ hôm nay.', icon: 'bulb', go: '#/rewards/mastery' },
    // --- WM: chỉ từ hoạt động trong MathTutor World
    explore:        { cur: 'wm', amount: 10, scope: 'once',   label: 'Khám phá khu vực mới', desc: 'Đặt chân đến một khu vực chưa từng đến.', icon: 'compass', go: '#/world' },
    quest_side:     { cur: 'wm', amount: 5,  scope: 'once',   label: 'Hoàn thành nhiệm vụ phụ', desc: 'Mỗi nhiệm vụ phụ chỉ nhận một lần.', icon: 'list', go: '#/world' },
    quest_main:     { cur: 'wm', amount: 20, scope: 'once',   label: 'Hoàn thành nhiệm vụ chính', desc: 'Mỗi nhiệm vụ chính chỉ nhận một lần.', icon: 'flag', go: '#/world' },
    hidden:         { cur: 'wm', amount: 5,  scope: 'once',   label: 'Tìm vật phẩm ẩn', desc: 'Nhặt một vật phẩm ẩn trong thế giới.', icon: 'eye', go: '#/world' },
    restore:        { cur: 'wm', amount: 15, scope: 'once',   label: 'Khôi phục công trình', desc: 'Sửa chữa một công trình cổ trong cốt truyện.', icon: 'hammer', go: '#/world' },
    daily_world:    { cur: 'wm', amount: 5,  scope: 'daily',  cap: 1, label: 'Daily World', desc: 'Khám phá hoặc nhặt vật phẩm trong thế giới hôm nay.', icon: 'compass', go: '#/world' },
    daily_building: { cur: 'wm', amount: 5,  scope: 'daily',  cap: 1, label: 'Daily Building', desc: 'Đặt ít nhất 20 khối trên đảo của bạn hôm nay.', icon: 'hammer', go: '#/world' },
    weekly_adventure:{ cur: 'wm', amount: 20, scope: 'weekly', label: 'Weekly Adventure', desc: 'Hoàn thành 2 nhiệm vụ cốt truyện trong tuần.', icon: 'flag', go: '#/world' },
    weekly_community:{ cur: 'wm', amount: 10, scope: 'weekly', label: 'Weekly Community', desc: 'Tham quan 3 thế giới công khai khác nhau trong tuần.', icon: 'user', go: '#/world' }
  };

  // ---------------------------------------------------------------- Ngày/tuần (UTC; tuần bắt đầu Thứ Hai) và khóa idempotency
  var DAY = 86400000;
  function dayInt(ts) { var d = new Date(ts); return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); }
  function weekIdx(ts) { return Math.floor((Math.floor(ts / DAY) - 4) / 7); }            // epoch = Thứ Năm ⇒ Thứ Hai là ngày 4
  /** Khóa lượt thưởng. once: key tự chọn; daily: "<yyyymmdd>:<ô>"; weekly: "W<chỉ số tuần>". Trả { id, key }. id = nguồn + ':' + key (cũng là id tài liệu sổ cái). */
  function earnKey(source, ts, opt) {
    var r = EARN[source]; if (!r) throw new Error('Nguồn thưởng không tồn tại: ' + source);
    var key;
    if (r.scope === 'once') { key = String((opt && opt.key) || 'x').toLowerCase().replace(/[^a-z0-9_.\-]/g, '-').slice(0, 60); if (!key) key = 'x'; }
    else if (r.scope === 'daily') key = dayInt(ts) + ':' + String((opt && opt.slot) || 1);
    else key = 'W' + weekIdx(ts);
    return { id: source + ':' + key, key: key };
  }
  /** Các ô trong ngày còn có thể nhận (1..cap) — dùng để thử lần lượt vì id tài liệu = khóa, đã có thì bị từ chối. */
  function dailySlots(source) { var r = EARN[source]; var a = []; for (var i = 1; i <= ((r && r.cap) || 1); i++) a.push(i); return a; }
  function spendKey(itemId) { return 'shop:' + itemId; }

  // ---------------------------------------------------------------- Bài thi hợp lệ
  var VALID = { minQuestions: 8, minDurationSec: 180, minAnsweredRatio: 0.5, passScore10: 5, improveBy: 0.5, improveMinPrior: 3 };
  /** Bài thi "hợp lệ" để tính thành tích: đủ số câu, làm đủ lâu, trả lời ≥ 50% câu, không bị đánh dấu gian lận nặng. */
  function isValidExam(e) {
    if (!e) return false; if (e.flagged) return false;
    return e.questions >= VALID.minQuestions && e.durationSec >= VALID.minDurationSec && e.answered >= Math.ceil(e.questions * VALID.minAnsweredRatio);
  }
  /** Bộ kỹ năng của một bài thi → mã băm ổn định (khóa "làm chủ toàn bộ đề": mỗi bộ kỹ năng chỉ thưởng một lần). */
  function skillSetHash(ids) { var s = Array.from(new Set(ids)).sort().join('|'), h = 5381; for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + '-' + Array.from(new Set(ids)).length; }

  // ---------------------------------------------------------------- Mastery Challenge: máy trạng thái
  var MC = { perRound: 5, rounds: 2, need: 5 };
  /** r1 = số đúng vòng 1 (0..5), r2 = số đúng vòng 2 hoặc null nếu chưa làm. Trả trạng thái mới của kỹ năng. KHÔNG bao giờ hạ cấp "mastered". */
  function applyChallenge(prev, r1, r2) {
    var was = prev && prev.state; if (was === 'mastered') return { state: 'mastered', changed: false };
    if (r1 >= MC.need && r2 !== null && r2 >= MC.need) return { state: 'mastered', changed: true };
    if (r1 >= MC.need) return { state: 'r1', changed: was !== 'r1' };
    return { state: was === 'r1' ? 'r1' : 'none', changed: false };
  }
  /** Từ kết quả một bài thi: nhóm câu sai theo kỹ năng → danh sách cần khắc phục (chưa làm chủ), sắp theo số câu sai giảm dần. */
  function weakSkills(rows, mastery) {
    var by = {}; (rows || []).forEach(function (r) { if (!r.skill || !SKILL_BY_ID[r.skill]) return; var b = by[r.skill] = by[r.skill] || { skill: r.skill, n: 0, wrong: 0 }; b.n++; if (r.correct === false) b.wrong++; });
    return Object.keys(by).map(function (k) { return by[k]; }).filter(function (b) { return b.wrong > 0 && masteryOf(mastery && mastery[b.skill]) < 1; }).sort(function (a, b) { return b.wrong - a.wrong; });
  }
  function skillCounts(rows) { var c = {}; (rows || []).forEach(function (r) { if (r.skill && SKILL_BY_ID[r.skill]) c[r.skill] = (c[r.skill] || 0) + 1; }); return c; }

  // ---------------------------------------------------------------- Chuỗi ngày học (streak)
  /** days = mảng dayInt đã có hoạt động. Trả độ dài chuỗi liên tiếp kết thúc ở hôm nay hoặc hôm qua. */
  function streakLen(days, nowTs) {
    var set = {}; (days || []).forEach(function (d) { set[d] = 1; }); var n = 0, t = nowTs;
    if (!set[dayInt(t)]) { t -= DAY; if (!set[dayInt(t)]) return 0; }
    while (set[dayInt(t)]) { n++; t -= DAY; } return n;
  }

  // ---------------------------------------------------------------- Danh mục cửa hàng (giá khởi tạo theo yêu cầu; cấu hình được)
  // cat: frame | nameplate | background | effect | theme | badge | title | pack | blueprint | skin | pet | island | fx | upgrade | privilege
  // price: { pp, wm } ; minRank: cấp bậc tối thiểu ; slot: ô trang bị (nếu là mỹ phẩm) ; css/data: mô tả hiển thị thật.
  var CAT_LABEL = { frame: 'Viền avatar', nameplate: 'Bảng tên', background: 'Nền hồ sơ', effect: 'Hiệu ứng tên', theme: 'Màu chủ đề', badge: 'Huy hiệu', title: 'Danh hiệu', pack: 'Gói xây dựng', blueprint: 'Blueprint', skin: 'Skin nhân vật', pet: 'Thú cưng', island: 'Chủ đề đảo', fx: 'Hiệu ứng đặc biệt', privilege: 'Đặc quyền' };
  var GROUP = { 'Hồ sơ': ['frame', 'nameplate', 'background', 'effect', 'theme'], 'Thành tích': ['badge', 'title'], 'MathTutor World': ['pack', 'blueprint', 'skin', 'pet', 'island', 'fx'], 'Đặc quyền': ['privilege'] };
  function I(id, cat, name, pp, desc, o) { o = o || {}; return Object.assign({ id: id, cat: cat, name: name, price: { pp: pp, wm: o.wm || 0 }, minRank: o.minRank || 1, desc: desc, slot: o.slot || null, data: o.data || {} }, o.extra || {}); }
  var ITEMS = [
    I('frame_blue', 'frame', 'Khung Xanh dương', 100, 'Viền avatar cơ bản.', { slot: 'frame', data: { c1: '#3b82f6', c2: '#60a5fa' } }),
    I('frame_green', 'frame', 'Khung Xanh lá', 100, 'Viền avatar cơ bản.', { slot: 'frame', data: { c1: '#16a34a', c2: '#4ade80' } }),
    I('frame_gold', 'frame', 'Khung Vàng', 100, 'Viền avatar cơ bản.', { slot: 'frame', data: { c1: '#d97706', c2: '#fbbf24' } }),
    I('frame_glow_aqua', 'frame', 'Khung phát sáng Aqua', 250, 'Viền phát sáng nhấp nháy nhẹ.', { slot: 'frame', data: { c1: '#06b6d4', c2: '#22d3ee', glow: 1 } }),
    I('frame_glow_violet', 'frame', 'Khung phát sáng Tím', 250, 'Viền phát sáng nhấp nháy nhẹ.', { slot: 'frame', data: { c1: '#7c3aed', c2: '#c084fc', glow: 1 } }),
    I('frame_legend', 'frame', 'Khung Huyền thoại', 600, 'Viền cầu vồng xoay, dành cho người đã đạt cấp Kiến trúc sư.', { slot: 'frame', minRank: 4, data: { rainbow: 1, glow: 1 } }),
    I('frame_perfect', 'frame', 'Khung Hoàn hảo', 0, 'Độc quyền: tự động mở khi đạt Perfect Rate 100%.', { slot: 'frame', minRank: 6, data: { rainbow: 1, glow: 1, star: 1 }, extra: { grant: true } }),
    I('plate_paper', 'nameplate', 'Bảng tên Giấy kẻ ô', 200, 'Nền ô vuông như vở toán.', { slot: 'nameplate', data: { bg: 'repeating-linear-gradient(0deg,#fff 0 11px,#dbeafe 11px 12px),repeating-linear-gradient(90deg,#fff 0 11px,#dbeafe 11px 12px)', fg: '#1e3a8a' } }),
    I('plate_night', 'nameplate', 'Bảng tên Đêm sao', 200, 'Nền xanh đêm.', { slot: 'nameplate', data: { bg: 'linear-gradient(135deg,#0f172a,#312e81)', fg: '#e0e7ff' } }),
    I('bg_dawn', 'background', 'Nền Bình minh', 200, 'Nền hồ sơ chuyển sắc cam hồng.', { slot: 'background', data: { bg: 'linear-gradient(135deg,#fde68a,#fca5a5 55%,#c4b5fd)' } }),
    I('bg_ocean', 'background', 'Nền Đại dương', 200, 'Nền hồ sơ xanh biển.', { slot: 'background', data: { bg: 'linear-gradient(135deg,#bae6fd,#38bdf8 50%,#1d4ed8)' } }),
    I('bg_grid', 'background', 'Nền Lưới tọa độ', 200, 'Lưới Oxy mờ trên nền tối.', { slot: 'background', data: { bg: 'linear-gradient(#0f172a,#0f172a)', grid: 1 } }),
    I('name_gold', 'effect', 'Tên ánh vàng', 350, 'Tên hiển thị màu vàng kim.', { slot: 'effect', data: { color: '#b45309', shadow: '0 0 8px #fbbf24' } }),
    I('name_rainbow', 'effect', 'Tên cầu vồng', 350, 'Tên chuyển sắc cầu vồng.', { slot: 'effect', data: { rainbow: 1 } }),
    I('theme_forest', 'theme', 'Chủ đề Rừng xanh', 150, 'Màu nhấn hồ sơ: xanh lá.', { slot: 'theme', data: { accent: '#16a34a' } }),
    I('theme_sunset', 'theme', 'Chủ đề Hoàng hôn', 150, 'Màu nhấn hồ sơ: cam.', { slot: 'theme', data: { accent: '#ea580c' } }),
    I('badge_streak', 'badge', 'Huy hiệu Lửa học tập', 150, 'Huy hiệu hiển thị cạnh tên.', { slot: 'badge', data: { emoji: '🔥' } }),
    I('badge_owl', 'badge', 'Huy hiệu Cú thông thái', 150, 'Huy hiệu hiển thị cạnh tên.', { slot: 'badge', data: { emoji: '🦉' } }),
    I('title_young', 'title', 'Nhà Toán học trẻ', 300, 'Danh hiệu dưới tên.', { slot: 'title', data: { text: 'Nhà Toán học trẻ' } }),
    I('title_hunter', 'title', 'Thợ săn đáp án', 300, 'Danh hiệu dưới tên.', { slot: 'title', data: { text: 'Thợ săn đáp án' } }),
    I('title_core', 'title', 'Người giữ Perfect Core', 300, 'Danh hiệu dưới tên.', { slot: 'title', minRank: 3, data: { text: 'Người giữ Perfect Core' } }),
    I('title_legend', 'title', 'Huyền thoại hoàn hảo', 0, 'Độc quyền: tự động mở khi đạt Perfect Rate 100%.', { slot: 'title', minRank: 6, data: { text: 'Huyền thoại hoàn hảo' }, extra: { grant: true } }),
    // --- MathTutor World
    I('pack_wood', 'pack', 'Gói Gỗ & Làng quê', 250, 'Mở khóa khối: gỗ ván, mái ngói, cửa sổ, hàng rào.', { data: { blocks: ['plank', 'roof', 'window', 'fence'] } }),
    I('pack_stone', 'pack', 'Gói Đá & Lâu đài', 250, 'Mở khóa khối: gạch đá, cột đá, tường thành, đá rêu.', { data: { blocks: ['brick', 'pillar', 'rampart', 'mossy'] } }),
    I('pack_glass', 'pack', 'Gói Kính & Hiện đại', 250, 'Mở khóa khối: kính, bê tông, kim loại, đèn LED.', { data: { blocks: ['glass', 'concrete', 'metal', 'led'] } }),
    I('pack_furniture', 'pack', 'Gói Nội thất', 250, 'Mở khóa khối: bàn, ghế, giường, đèn.', { minRank: 2, data: { blocks: ['table', 'chair', 'bed', 'lamp'] } }),
    I('bp_house', 'blueprint', 'Blueprint Nhà nhỏ', 200, 'Đặt cả ngôi nhà 7×5 bằng một cú bấm (dùng vật liệu của bạn).', { data: { bp: 'house' } }),
    I('bp_tower', 'blueprint', 'Blueprint Tháp canh', 200, 'Tháp đá cao 12 khối.', { minRank: 2, data: { bp: 'tower' } }),
    I('bp_bridge', 'blueprint', 'Blueprint Cầu vòm', 200, 'Cầu gỗ dài 9 khối.', { minRank: 2, data: { bp: 'bridge' } }),
    I('island_snow', 'island', 'Đảo Tuyết', 350, 'Mặt đảo phủ tuyết.', { data: { grass: [235, 242, 250], dirt: [200, 215, 230] } }),
    I('island_desert', 'island', 'Đảo Sa mạc', 350, 'Mặt đảo cát vàng.', { data: { grass: [226, 196, 120], dirt: [190, 150, 90] } }),
    I('skin_astro', 'skin', 'Skin Phi hành gia', 400, 'Trang phục trắng, kính xanh.', { slot: 'skin', data: { body: [235, 235, 245], head: [250, 220, 190], accent: [60, 150, 230] } }),
    I('skin_knight', 'skin', 'Skin Hiệp sĩ', 400, 'Giáp xám, mũ đỏ.', { slot: 'skin', data: { body: [140, 150, 165], head: [250, 220, 190], accent: [200, 40, 50] } }),
    I('skin_wizard', 'skin', 'Skin Pháp sư Toán', 400, 'Áo choàng tím, mũ sao.', { slot: 'skin', data: { body: [110, 70, 170], head: [250, 220, 190], accent: [250, 210, 60] } }),
    I('pet_slime', 'pet', 'Thú cưng Slime Xanh', 800, 'Đi theo bạn trong thế giới.', { slot: 'pet', minRank: 2, data: { color: [90, 200, 120] } }),
    I('pet_cube', 'pet', 'Thú cưng Khối lập phương', 800, 'Khối vàng nhỏ lơ lửng theo bạn.', { slot: 'pet', minRank: 2, data: { color: [250, 200, 60], float: 1 } }),
    I('fx_sparkle', 'fx', 'Hiệu ứng Lấp lánh', 350, 'Hạt sáng quanh nhân vật.', { slot: 'fx', minRank: 3, data: { color: [255, 240, 150] } }),
    // --- Đặc quyền (PP)
    I('priv_slots', 'privilege', 'Thêm 2 ô lưu thế giới', 300, 'Tăng số bản sao lưu thế giới từ 3 lên 5.', { data: { backupSlots: 5 } }),
    I('priv_marks', 'privilege', 'Bộ cọc đánh dấu khu vực', 200, 'Mở công cụ đặt biển ghi chú trên đảo.', { minRank: 2, data: { tool: 'signs' } })
  ];
  var ITEM_BY_ID = {}; ITEMS.forEach(function (i) { ITEM_BY_ID[i.id] = i; });
  /** Nâng cấp thế giới mua bằng WM (có cấp; mỗi cấp một giao dịch). */
  var UPGRADES = {
    island_size: { name: 'Mở rộng đảo', icon: 'compass', desc: 'Tăng kích thước đảo cá nhân.', levels: [{ wm: 0, size: 32, label: '32×32 (mặc định)' }, { wm: 30, size: 48, label: '48×48', minRank: 2 }, { wm: 70, size: 64, label: '64×64', minRank: 3 }] },
    build_limit: { name: 'Nâng kho xây dựng', icon: 'hammer', desc: 'Tăng số khối tối đa đặt trên đảo.', levels: [{ wm: 0, cap: 4000, label: '4.000 khối' }, { wm: 40, cap: 8000, label: '8.000 khối' }, { wm: 90, cap: 16000, label: '16.000 khối' }] }
  };
  function upgradeCost(key, toLevel) { var u = UPGRADES[key]; var l = u && u.levels[toLevel]; return l ? l.wm : null; }

  var SEASON_DAYS = 28;
  function seasonId(ts) { return 'S' + Math.floor(Math.floor(ts / DAY) / SEASON_DAYS); }
  var CFG = { EARN: EARN, ITEMS: ITEMS, RANKS: RANKS, UPGRADES: UPGRADES, VALID: VALID, MC: MC, SEASON_DAYS: SEASON_DAYS, CAT_LABEL: CAT_LABEL, GROUP: GROUP };

  /** Kiểm tra mua: trả {ok, reason}. Server (rules) kiểm lại số dư/giá; đây là lớp kiểm tra giao diện + logic thuần. */
  function canBuy(item, wallet, rankN, owned) {
    if (!item) return { ok: false, reason: 'Vật phẩm không tồn tại.' };
    if (item.grant) return { ok: false, reason: 'Vật phẩm độc quyền, mở tự động khi đạt cấp bậc.' };
    if (owned && owned[item.id]) return { ok: false, reason: 'Bạn đã sở hữu vật phẩm này.' };
    if (rankN < item.minRank) return { ok: false, reason: 'Cần cấp bậc ' + RANKS[item.minRank - 1].name + ' trở lên.' };
    if ((wallet.pp || 0) < item.price.pp) return { ok: false, reason: 'Không đủ PP (cần ' + item.price.pp + ').' };
    if ((wallet.wm || 0) < item.price.wm) return { ok: false, reason: 'Không đủ WM (cần ' + item.price.wm + ').' };
    return { ok: true };
  }

  return { SKILLS: SKILLS, SKILL_BY_ID: SKILL_BY_ID, skillKey: skillKey, skillFromKey: skillFromKey, skillId: skillId, masteryOf: masteryOf, perfectRate: perfectRate, examPerfectRate: examPerfectRate,
    RANKS: RANKS, rankOf: rankOf, nextRank: nextRank, unlocksFor: unlocksFor, EARN: EARN, DAY: DAY, dayInt: dayInt, weekIdx: weekIdx, earnKey: earnKey, dailySlots: dailySlots, spendKey: spendKey,
    VALID: VALID, isValidExam: isValidExam, skillSetHash: skillSetHash, MC: MC, applyChallenge: applyChallenge, weakSkills: weakSkills, skillCounts: skillCounts, streakLen: streakLen,
    ITEMS: ITEMS, ITEM_BY_ID: ITEM_BY_ID, GROUP: GROUP, CAT_LABEL: CAT_LABEL, SEASON_DAYS: SEASON_DAYS, UPGRADES: UPGRADES, upgradeCost: upgradeCost, seasonId: seasonId, CFG: CFG, canBuy: canBuy };
});
