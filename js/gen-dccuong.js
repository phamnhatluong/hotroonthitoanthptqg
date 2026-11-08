/*
 * "Luyện theo đề cương": 210 câu của đề cương giữa kì I (21 dạng × 10 câu mẫu) được đưa nguyên bản vào ngân hàng câu hỏi.
 * Mỗi câu = ảnh chụp đúng đề (công thức, bảng biến thiên, đồ thị giữ nguyên) + đáp án đã đối chiếu thủ công. Phần IV (tự luận) không có đáp án
 * sẵn: AI nhận chính ảnh đề để chấm. Mã câu: dc.<Phần>-<dạng>-<số thứ tự câu mẫu>, ví dụ dc.I-01-03.
 * Được nạp TRƯỚC static-backend.js; g12.js gọi window.MT_DC_GEN(K).
 */
(function () {
  'use strict';
  window.MT_DC_GEN = function (K) {
    var mcq = K.mcq, short = K.short, pass = K.pass;
    var DATA = window.MT_DC_DATA || {}, LESSON = 'g12-ung-dung-dao-ham';
    var LEVEL = { I: [1, 1, 1, 2, 1, 1, 1, 1, 2, 2, 2, 2], II: [3, 3], III: [2, 3, 2, 2], IV: [2, 3, 3] }; // theo ma trận (đề cương III: 1=hệ số, 2=chuyển động, 3=cực trị, 4=tiệm cận xiên)
    var TYPE = { I: 'mcq', II: 'tf', III: 'short', IV: 'essay' };
    var LB = { I: 'Phần I', II: 'Phần II', III: 'Phần III', IV: 'Phần IV' };
    function mkParts(work) { return { restate: 'Câu hỏi lấy nguyên văn từ đề cương (xem hình).', given: ['Đề bài trong hình.'], ask: 'đáp án của câu hỏi.', terms: [], knowledge: [], why: 'Đáp án được đối chiếu thủ công với đề cương.', signs: '', work: work, check: [], casio: { note: 'Có thể dùng máy tính để kiểm tra lại số.' }, recap: 'Đọc kỹ hình, đối chiếu từng ý.', mistakes: [] }; }
    var out = [];
    Object.keys(DATA).forEach(function (id) {
      var m = /^(I|II|III|IV)-(\d+)-(\d+)$/.exec(id); if (!m) return;
      var part = m[1], row = Number(m[2]), j = Number(m[3]), d = DATA[id], type = TYPE[part], lvl = (LEVEL[part] || [])[row - 1] || 2;
      out.push({
        key: 'dc.' + id, grade: 12, lesson: LESSON, problemType: 'de-cuong', title: 'Đề cương – ' + LB[part] + ', dạng ' + row + ', câu mẫu ' + j,
        types: [type], levels: [1, 2, 3, 4],
        gen: function () {
          var o = { level: lvl, figure: { kind: 'image', src: 'img/dc/' + id + '.png', w: d[0], h: d[1], alt: 'Đề cương ' + LB[part] + ' – dạng ' + row + ', câu ' + j } };
          var key = d[2];
          var tag = ' *(Đề cương – dạng ' + row + ', câu mẫu ' + j + ')*';
          o.stem = type === 'essay' ? '**Tự luận.**' + tag + ' Xem đề trong hình và trình bày lời giải đầy đủ.' : type === 'tf' ? '**Đúng/Sai.**' + tag + ' Xem đề trong hình, chọn Đúng hoặc Sai cho từng ý a), b), c), d).' : type === 'short' ? '**Trả lời ngắn.**' + tag + ' Xem đề trong hình rồi nhập đáp số.' : '**Trắc nghiệm.**' + tag + ' Xem đề trong hình rồi chọn đáp án đúng.';
          if (type === 'mcq') {
            var idx = 'ABCD'.indexOf(key); if (idx < 0) throw new Error('thiếu đáp án ' + id);
            o.options = ['A', 'B', 'C', 'D'].map(function (x) { return { text: 'Đáp án ' + x }; }); o.correct = idx; o.finalMd = '**' + key + '**';
            o.parts = mkParts(['Đáp án đúng: **' + key + '**.']);
          } else if (type === 'tf') {
            if (!/^[TF]{4}$/.test(key || '')) throw new Error('thiếu đáp án ' + id);
            o.statements = key.split('').map(function (c, i) { return { text: 'Mệnh đề ' + 'abcd'[i] + ') trong hình', truth: c === 'T', explain: 'Theo đáp án đề cương: ' + (c === 'T' ? 'Đúng' : 'Sai') + '.' }; });
            o.finalMd = key.split('').map(function (c, i) { return 'abcd'[i] + ') ' + (c === 'T' ? 'Đúng' : 'Sai'); }).join('; ');
            o.parts = mkParts([o.finalMd]);
          } else if (type === 'short') {
            if (key == null) throw new Error('thiếu đáp án ' + id);
            if (/^-?\d+(\.\d+)?(\/\d+)?$/.test(key)) {
              var v = key.indexOf('/') > 0 ? Number(key.split('/')[0]) / Number(key.split('/')[1]) : Number(key);
              Object.assign(o, short(v, { tol: Number.isInteger(v) ? 1e-9 : (key.indexOf('.') > 0 ? 0.051 : 0.006) }));
            } else { o.answer = String(key); o.answerDisplay = String(key); o.tolerance = 0; }
            o.finalMd = '$' + (o.answerDisplay || key) + '$';
            o.parts = mkParts(['Đáp số: **' + (o.answerDisplay || key) + '**.']);
          } else {
            o.finalMd = ''; o.parts = mkParts(['Câu tự luận: lời giải được AI chấm dựa trên đề trong hình (hoặc bạn tự chấm).']);
          }
          o.ver = pass('đáp án đối chiếu thủ công với đề cương (không kiểm bằng máy)', '');
          o.hints = ['Đọc kỹ đề trong hình.'];
          return o;
        },
      });
    });
    return out;
  };
})();
