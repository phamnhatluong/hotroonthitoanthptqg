/*
 * Ma trận mặc định: "MA TRẬN ĐẶC TẢ ĐỀ KIỂM TRA GIỮA HỌC KỲ I – LỚP 12 – NĂM HỌC 2026–2027 – THPT Nguyễn Du" (file người dùng đã gửi).
 * level: 1 = Biết, 2 = Hiểu, 3 = Vận dụng. keys = mã bộ sinh (js/gen-nguyendu.js hoặc bộ sinh có sẵn). comp = mã năng lực theo ma trận.
 * Điểm: Phần I 12 câu × 0,25 = 3đ; Phần II 2 câu × 1 = 2đ; Phần III 4 câu × 0,5 = 2đ; Phần IV 3 câu × 1 = 3đ → 10 điểm.
 */
(function (root) {
  'use strict';
  var SPEC = {
    id: 'nguyen-du-gk1-2026', title: 'LUYỆN THI GIỮA KÌ 1 – TRƯỜNG THPT NGUYỄN DU (Toán 12, năm học 2026–2027)', durationMin: 90,
    sections: [
      { type: 'mcq', title: 'Phần I. Trắc nghiệm nhiều phương án lựa chọn (3 điểm)', pointEach: 0.25, items: [
        { no: 1, topic: 'Khoảng đồng biến, nghịch biến qua BBT hoặc đồ thị', level: 1, comp: 'TD1.3', keys: ['nd.mono_read', 'nd.gq_mono'] },
        { no: 2, topic: 'Điểm cực đại, cực tiểu qua BBT hoặc đồ thị', level: 1, comp: 'TD1.3', keys: ['nd.extrema_read', 'nd.gq_extrema'] },
        { no: 3, topic: 'Tiệm cận đứng/ngang của y=(ax+b)/(cx+d)', level: 1, comp: 'GQ2.1', keys: ['nd.asym_frac', 'nd.gq_asym'] },
        { no: 4, topic: 'Nhận dạng hàm số bậc ba từ đồ thị', level: 2, comp: 'TD1.3', keys: ['nd.recog_cubic', 'nd.gq_recog'] },
        { no: 5, topic: 'GTLN, GTNN trên một tập dựa vào đồ thị', level: 1, comp: 'TD1.3', keys: ['nd.maxmin_graph'] },
        { no: 6, topic: "Số cực trị khi cho bảng xét dấu của f'(x)", level: 1, comp: 'GQ2.1', keys: ['nd.sign_table'] },
        { no: 7, topic: 'Giao điểm của đồ thị với trục tung/trục hoành', level: 1, comp: 'TD1.2', keys: ['nd.intercepts'] },
        { no: 8, topic: 'Tâm đối xứng của đồ thị hàm bậc ba/phân thức', level: 1, comp: 'TD1.3', keys: ['nd.sym_center'] },
        { no: 9, topic: "Tính đơn điệu khi cho đồ thị hàm số f'(x)", level: 2, comp: 'GQ1.4', keys: ['nd.mono_fprime'] },
        { no: 10, topic: 'GTLN, GTNN của hàm số trên đoạn cho trước', level: 2, comp: 'GQ2.1', keys: ['g12.max_min'] },
        { no: 11, topic: 'Số đường tiệm cận khi cho BBT hoặc đồ thị', level: 2, comp: 'TD1.3', keys: ['nd.asym_count', 'nd.gq_asymcount'] },
        { no: 12, topic: 'Vận tốc tức thời của vật tại thời điểm t', level: 2, comp: 'GQ2.1', keys: ['nd.velocity'], rw: true },
      ] },
      { type: 'tf', title: 'Phần II. Câu hỏi đúng, sai (2 điểm)', pointEach: 1, items: [
        { no: 1, topic: 'Đơn điệu, cực trị, tiệm cận, GTLN-GTNN qua BBT', level: 3, comp: 'TD1.1 · TD2.1 · GQ2.2 · GQ1.4', keys: ['nd.tf_bbt'] },
        { no: 2, topic: 'Đơn điệu, cực trị, tiệm cận, GTLN-GTNN qua đồ thị', level: 3, comp: 'TD1.1 · TD2.1 · GQ2.1 · GQ2.2', keys: ['nd.tf_graph', 'nd.tf_graph_family'] },
      ] },
      { type: 'short', title: 'Phần III. Câu hỏi trả lời ngắn (2 điểm)', pointEach: 0.5, items: [
        { no: 1, topic: 'Giá trị biểu thức liên quan đến điểm cực trị, cực trị hàm bậc ba', level: 2, comp: 'TD3.2', keys: ['nd.short_cubic_expr'] },
        { no: 2, topic: 'Hệ số của tiệm cận xiên của đồ thị y=(ax²+bx+c)/(dx+e)', level: 2, comp: 'GQ2.1', keys: ['nd.short_slant'] },
        { no: 3, topic: 'Xác định hệ số của y=(ax+b)/(cx+d) khi biết đồ thị', level: 2, comp: 'GQ3.1', keys: ['nd.short_hyper', 'nd.short_quartic'] },
        { no: 4, topic: 'Bài toán chuyển động: thời điểm vận tốc lớn nhất', level: 3, comp: 'GQ3.2', keys: ['nd.short_motion'], rw: true },
      ] },
      { type: 'essay', title: 'Phần IV. Tự luận (3 điểm)', pointEach: 1, items: [
        { no: 1, topic: 'Tìm cực trị của hàm số y=(ax²+bx+c)/(dx+e)', level: 2, comp: 'TD3.2', keys: ['nd.essay_extrema_frac'] },
        { no: 2, topic: 'Bài toán tối ưu hoá đơn giản (thực tiễn)', level: 3, comp: 'MH2.2', keys: ['nd.essay_opt_simple'] },
        { no: 3, topic: 'Bài toán tối ưu hoá (thực tiễn)', level: 3, comp: 'MH2.2', keys: ['nd.essay_opt'] },
      ] },
    ],
  };
  root.MT_ND_SPEC = SPEC;
  if (typeof module !== 'undefined') module.exports = SPEC;
})(typeof window !== 'undefined' ? window : globalThis);

/*
 * "Luyện theo đề cương": đề ghép từ 210 câu của đề cương theo đúng ma trận (21 câu / 10 điểm). variant = 1..10 → "Đề số k" (mọi dạng lấy câu mẫu thứ k, giữ nguyên số liệu và hình);
 * variant = 'random' → mỗi dạng bốc ngẫu nhiên một trong 10 câu mẫu. Ánh xạ ma trận → dạng trong đề cương: Phần III (đề cương) = 1: hệ số, 2: chuyển động, 3: cực trị, 4: tiệm cận xiên.
 */
(function (root) {
  'use strict';
  var ROW = { mcq: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (r) { return ['I', r]; }), tf: [['II', 1], ['II', 2]], short: [['III', 3], ['III', 4], ['III', 1], ['III', 2]], essay: [['IV', 1], ['IV', 2], ['IV', 3]] };
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  root.MT_DC_SPEC = function (variant) {
    var base = root.MT_ND_SPEC, rnd = variant === 'random';
    var sp = JSON.parse(JSON.stringify(base));
    sp.id = 'dc-' + (rnd ? 'random' : variant); sp.fixedDc = true;
    sp.title = 'LUYỆN THEO ĐỀ CƯƠNG – ' + (rnd ? 'Đề ngẫu nhiên (mỗi dạng một câu mẫu)' : 'Đề số ' + variant);
    sp.sections.forEach(function (sec) {
      sec.items.forEach(function (it, i) {
        var pr = ROW[sec.type][i]; if (!pr) return;
        var keys = []; for (var j = 1; j <= 10; j++) if (rnd || j === variant) keys.push('dc.' + pr[0] + '-' + pad(pr[1]) + '-' + pad(j));
        it.keys = keys; it.rw = false; it.dc = pr[0] + '-' + pad(pr[1]);
      });
    });
    return sp;
  };
})(typeof window !== 'undefined' ? window : globalThis);
