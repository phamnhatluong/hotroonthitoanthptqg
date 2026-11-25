(function () {
  'use strict';
  var h = App.h;

  function greet(name) {
    var hr = new Date().getHours();
    var part = hr < 11 ? 'Chào buổi sáng' : hr < 14 ? 'Chào buổi trưa' : hr < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
    return part + (name ? ', ' + name.split(' ').slice(-1)[0] : '') + '!';
  }
  function tile(icon, title, text, href) {
    return h('a', { class: 'card lift tile', href: href }, h('span', { class: 'ti' }, App.icon(icon)), h('div', null, h('h3', null, title), h('p', null, text)));
  }

  App.route('/', function () {
    var u = App.state.user;
    var dash = u ? App.get('/api/dashboard').catch(function () { return null; }) : Promise.resolve(null);
    return dash.then(function (d) {
      var root = h('div', { class: 'stag' });
      var aiReady = App.state.status && App.state.status.ai.ready;

      // ---- Khu chào mừng + hành động chính
      var contHref = '#/learn', contLabel = 'Tiếp tục học', contSub = null;
      if (d && d.openAttemptId) { contHref = '#/attempt/' + d.openAttemptId; contLabel = 'Tiếp tục bài đang làm'; }
      else if (d && d.recentLessons && d.recentLessons.length) { contHref = '#/lesson/' + d.recentLessons[0].code; contSub = d.recentLessons[0].name; }
      var arrSvg = h('span', { class: 'u425-arr', 'aria-hidden': 'true', html: '<svg viewBox="0 0 12 12" style="width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round"><path d="M2.5 6h7M6.5 3l3 3-3 3"/></svg>' });
      var hello = h('section', { class: 'hello ux u425-cd', 'aria-label': 'Chào mừng' },
        h('i', { class: 'b b1', 'aria-hidden': 'true' }),
        h('i', { class: 'b b2', 'aria-hidden': 'true' }),
        h('span', { class: 'u425-gl', 'aria-hidden': 'true' }),
        h('h1', null, u ? greet(u.name) : 'Học Toán từ con số 0'),
        h('p', null, u ? (contSub ? 'Bạn đang học dở: ' + contSub : 'Hôm nay mình học gì nào?') : 'Tạo đề thi thử theo ma trận, luyện theo dạng và được giảng từng bước — kể cả khi bạn đã mất gốc.'),
        h('div', { class: 'acts' },
          h('a', { class: 'u425-go', href: u ? contHref : '#/learn' }, u ? contLabel : 'Bắt đầu học', arrSvg),
          h('a', { class: 'btn lg', href: '#/practice' }, App.icon('target'), 'Luyện tập'),
          h('a', { class: 'btn lg', href: '#/exams' }, App.icon('clock'), 'Thi thử')));
      if (window.LucianUI && LucianUI.attachHero) LucianUI.attachHero(hello);
      root.appendChild(hello);

      // ---- KPI & Tiến độ (chỉ hiện KPI khi đã có hoạt động thật; người mới thấy lộ trình bắt đầu nhanh)
      var dashEl = h('div', { class: 'dash' });
      var hasActivity = !!(d && (d.attempts > 0 || d.questionsPracticed > 0 || d.lessonsStarted > 0));
      if (d && hasActivity) {
        var pct = d.lessonsTotal ? Math.round(100 * (d.lessonsStarted || 0) / d.lessonsTotal) : 0;
        var kp = h('div', { class: 'kpis wide' });
        [['Bài đã nộp', d.attempts], ['Điểm TB (/10)', d.avgScore10 === null || d.avgScore10 === undefined ? '–' : String(d.avgScore10).replace('.', ',')], ['Câu đã luyện', d.questionsPracticed], ['Phút làm bài', d.minutes === undefined ? '–' : d.minutes]].forEach(function (x) {
          kp.appendChild(h('div', { class: 'card kpi' }, h('div', { class: 'l' }, x[0]), h('div', { class: 'stat' }, x[1])));
        });
        dashEl.appendChild(kp);

        var prog = h('section', { class: 'card', 'aria-label': 'Tiến độ học tập' }, h('h2', null, 'Tiến độ học tập'),
          h('div', { class: 'row', style: { gap: '18px', flexWrap: 'nowrap' } },
            h('div', { class: 'ring', style: { '--p': pct }, role: 'img', 'aria-label': pct + '% bài học đã mở' }, h('b', null, pct + '%')),
            h('div', { class: 'col', style: { gap: '4px', minWidth: 0 } }, h('b', null, (d.lessonsStarted || 0) + '/' + (d.lessonsTotal || 0) + ' bài đã mở'),
              d.weakest && d.weakest.length ? h('div', { class: 'small muted' }, 'Cần ôn: ' + d.weakest.slice(0, 2).map(function (x) { return x.name; }).join(', ')) : h('div', { class: 'small muted' }, 'Làm thêm bài để hệ thống phát hiện điểm yếu.'))),
          h('div', { class: 'row', style: { marginTop: '14px' } }, h('a', { class: 'btn sm', href: '#/stats' }, App.icon('chart'), 'Thống kê'), h('a', { class: 'btn sm', href: '#/plan' }, App.icon('cal'), 'Lộ trình')));
        dashEl.appendChild(prog);

        var rec = h('section', { class: 'card', 'aria-label': 'Bài học gần đây' }, h('h2', null, 'Bài học gần đây'));
        if (d.recentLessons && d.recentLessons.length) { var ll = h('div', { class: 'list-links' }); d.recentLessons.slice(0, 4).forEach(function (l) { ll.appendChild(h('a', { href: '#/lesson/' + l.code }, App.icon('book'), h('span', { style: { flex: 1, minWidth: 0 } }, l.name), App.icon('right'))); }); rec.appendChild(ll); }
        else rec.appendChild(App.empty('book', 'Chưa có bài nào', 'Mở bài học đầu tiên để bắt đầu theo dõi tiến độ.', h('a', { class: 'btn sm pri', href: '#/learn' }, 'Chọn bài')));
        dashEl.appendChild(rec);

        if (d.history && d.history.length) {
          var bars = h('div', { class: 'minibars', role: 'img', 'aria-label': 'Điểm các bài gần đây' });
          d.history.slice(0, 10).reverse().forEach(function (x) { bars.appendChild(h('a', { href: '#/result/' + x.id, title: x.name + ': ' + x.score10, 'aria-label': x.name + ': ' + x.score10 + ' điểm' }, h('span', null, String(x.score10).replace('.', ',')), h('i', { style: { height: Math.max(4, x.score10 * 9) + '%' } }))); });
          dashEl.appendChild(h('section', { class: 'card wide', 'aria-label': 'Điểm gần đây' }, h('h2', null, 'Điểm các bài gần đây'), bars));
        }
      } else if (u) {
        dashEl.appendChild(h('section', { class: 'card wide col', 'aria-label': 'Bắt đầu nhanh' },
          h('h2', { style: { margin: 0 } }, 'Bắt đầu nhanh cho người mới'),
          h('p', { class: 'small muted', style: { margin: 0 } }, 'Chọn một bước phù hợp nhất với trình độ hiện tại của bạn:'),
          h('div', { class: 'grid g3' },
            tile('target', 'Kiểm tra gốc 5 phút', 'Xác định nhanh lỗ hổng kiến thức và gợi ý lộ trình 7 ngày.', '#/assess'),
            tile('book', 'Học từ con số 0 (v2)', '6 bài nền tảng giải thích từng ký hiệu và ví dụ chi tiết.', '#/learn'),
            tile('file', 'Luyện đề THPT Nguyễn Du', '210 câu đề cương nguyên bản hoặc đề sinh mới đúng ma trận.', '#/exams/nguyen-du'))));
      } else {
        dashEl.appendChild(h('div', { class: 'card wide row sp' }, h('div', null, h('b', null, 'Đăng nhập để lưu tiến độ'), h('div', { class: 'small muted' }, 'Bài làm, điểm số và lộ trình cá nhân được lưu theo tài khoản.')), h('div', { class: 'row' }, h('a', { class: 'btn pri', href: '#/login' }, 'Đăng nhập'), h('a', { class: 'btn', href: '#/register' }, 'Tạo tài khoản'))));
      }
      root.appendChild(dashEl);

      // ---- Tạo đề bằng lời (kèm mẫu bấm nhanh)
      var ta = h('textarea', { placeholder: 'Ví dụ: Tạo đề 15 câu về hàm số và đạo hàm, từ dễ đến khó.', maxlength: 1000, style: { minHeight: '92px' } });
      var presets = [
        'Tạo đề 15 câu hàm số lớp 12, từ dễ đến khó',
        'Luyện 10 câu phương trình bậc hai cho người mất gốc',
        'Tạo đề 20 câu thi thử 45 phút có lời giải chi tiết'
      ];
      var chips = h('div', { class: 'quick-chips', 'aria-label': 'Gợi ý mẫu đề' }, presets.map(function (txt) {
        return h('button', { type: 'button', onclick: function () { ta.value = txt; ta.focus(); } }, txt);
      }));
      var go = h('button', { class: 'btn pri', type: 'button', onclick: function () {
        if (!u) { App.go('#/login?next=' + encodeURIComponent('/')); return; }
        if (ta.value.trim().length < 5) { App.toast('Hãy mô tả đề bạn muốn hoặc chọn một gợi ý ở trên.', 'err'); return; }
        App.btnBusy(go, function () { return App.post('/api/exams/parse', { text: ta.value }); }).then(function (r) { App.confirmExam(r); }).catch(function (e) { App.toast(e.message, 'err'); });
      } }, App.icon('flask'), 'Phân tích yêu cầu');
      root.appendChild(h('section', { class: 'card', style: { marginTop: '14px' }, 'aria-label': 'Tạo đề bằng lời' },
        h('h2', null, 'Tạo đề nhanh theo mô tả'), chips, App.field('Mô tả đề mong muốn', ta, 'Hệ thống chuyển thành ma trận đề và hỏi xác nhận trước khi tạo.'), go));

      // ---- Lối tắt trọng tâm (không lặp lại 6 mục đã có sẵn trên thanh bên)
      root.appendChild(h('h2', { style: { margin: '20px 0 10px' } }, 'Công cụ thường dùng'));
      var t = h('div', { class: 'tiles' });
      t.appendChild(tile('list', 'Kho công thức', '55 công thức cốt lõi có điều kiện dùng và trạng thái kiểm chứng.', '#/formulas'));
      t.appendChild(tile('bulb', 'Gia sư AI', aiReady ? 'Gợi ý từng bước, giải thích khái niệm và hướng dẫn bấm Casio.' : 'Xem lời giải 7 bước có sẵn; bật mã truy cập để hỏi Gia sư AI.', '#/tutor'));
      t.appendChild(tile('file', 'Đề cương THPT Nguyễn Du', 'Luyện 210 câu đề cương nguyên bản hoặc sinh đề đúng ma trận.', '#/exams/nguyen-du'));
      root.appendChild(t);
      root.appendChild(h('p', { class: 'small muted', style: { marginTop: '14px' } }, 'Mọi mức độ kiểm chứng nội dung, Casio và AI được công khai tại ', h('a', { href: '#/status' }, 'Trạng thái & kiểm chứng'), '.'));
      return root;
    });
  });
})();
