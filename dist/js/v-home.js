/*
 * v-home.js — Trang chủ "The Lively Math Workbench" kết hợp Trung tâm Study-to-Unlock & Cổng phóng Trò chơi 3D.
 */
(function () {
  'use strict';
  var h = App.h;

  function greet(name) {
    var hr = new Date().getHours();
    var part = hr < 11 ? 'Chào buổi sáng' : hr < 14 ? 'Chào buổi trưa' : hr < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
    return part + (name ? ', ' + name.split(' ').slice(-1)[0] : '') + '!';
  }

  function tile(icon, title, text, href) {
    return h('a', { class: 'card lift tile', href: href },
      h('span', { class: 'ti' }, App.icon(icon)),
      h('div', null, h('h3', null, title), h('p', null, text))
    );
  }

  App.route('/', function () {
    var u = App.state.user;
    var dashP = u ? App.get('/api/dashboard').catch(function () { return null; }) : Promise.resolve(null);
    var snapP = window.MTPlatform ? window.MTPlatform.getMySnapshot().catch(function () { return null; }) : Promise.resolve(null);
    var campP = window.MTPlatform && window.MTPlatform.loadCampaignProgress ? window.MTPlatform.loadCampaignProgress().catch(function () { return null; }) : Promise.resolve(null);

    return Promise.all([dashP, snapP, campP]).then(function (pair) {
      var d = pair[0];
      var snap = pair[1];
      var camp = pair[2];
      var g = snap ? snap.grant : null;
      var topWeak = snap && snap.pendingWeaknesses && snap.pendingWeaknesses[0];
      var root = h('div', { class: 'stag hm-page' });
      var aiReady = App.state.status && App.state.status.ai.ready;

      // ---- 1. Hero Chào mừng & Hành động ưu tiên (#425 Pointer-lit CTA Card)
      var contHref = '#/learn', contLabel = 'Bắt đầu học', contSub = null;
      if (u) {
        if (d && d.openAttemptId) {
          contHref = '#/attempt/' + d.openAttemptId;
          contLabel = 'Tiếp tục đề đang làm';
        } else if (topWeak) {
          contHref = '#/remedial/' + encodeURIComponent(topWeak.weaknessId);
          contLabel = 'Khắc phục 10x (' + (topWeak.correctProgress || 0) + '/10)';
          contSub = 'Còn ' + snap.pendingWeaknesses.length + ' lỗ hổng chờ xóa từ đề thi gần nhất: ' + (topWeak.archetypeTitle || topWeak.archetypeId);
        } else if (d && d.recentLessons && d.recentLessons.length) {
          contHref = '#/lesson/' + d.recentLessons[0].code;
          contLabel = 'Tiếp tục học';
          contSub = 'Bạn đang học dở: ' + d.recentLessons[0].name;
        } else {
          contHref = '#/exams';
          contLabel = 'Làm đề mở khóa 3D';
        }
      }

      var now = new Date();
      var dayNames = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
      var dateLabel = dayNames[now.getDay()] + ', ' + String(now.getDate()).padStart(2, '0') + '/' + String(now.getMonth() + 1).padStart(2, '0') + '/' + now.getFullYear();
      var boardStrip = h('div', { class: 'sc-board-strip' },
        h('span', { class: 'sc-board-tag' }, App.icon('book'), 'Bảng lớp THPT · Sổ tay Toán học'),
        h('span', { class: 'sc-board-date' }, App.icon('cal'), dateLabel)
      );

      var arrSvg = h('span', { class: 'u425-arr', 'aria-hidden': 'true', html: '<svg viewBox="0 0 12 12" style="width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round"><path d="M2.5 6h7M6.5 3l3 3-3 3"/></svg>' });
      var hello = h('section', { class: 'hello ux u425-cd', 'aria-label': 'Chào mừng' },
        h('i', { class: 'b b1', 'aria-hidden': 'true' }),
        h('i', { class: 'b b2', 'aria-hidden': 'true' }),
        h('span', { class: 'u425-gl', 'aria-hidden': 'true' }),
        boardStrip,
        h('h1', null, u ? greet(u.name) : 'Học Toán từ con số 0 · Chinh phục Cõi Tri Thức'),
        h('p', null, u
          ? (contSub || 'Làm đề thi chuẩn, khắc phục triệt để từng dạng sai gấp 10 lần để đạt 100% Hoàn hảo và mở khóa Thế giới Voxel 3D.')
          : 'Nền tảng học Toán THPT miễn phí: giảng từng bước cho người mất gốc, xóa lỗ hổng gấp 10 lần và mở khóa thế giới sáng tạo 3D theo năng lực thật.'),
        h('div', { class: 'acts' },
          h('a', { class: 'u425-go', href: u ? contHref : '#/learn' }, contLabel, arrSvg),
          h('a', { class: 'btn lg', href: '#/exams' }, App.icon('file'), 'Thi thử'),
          h('a', { class: 'btn lg', href: '#/materials' }, App.icon('blueprint'), 'Tải đề & AI tạo đề'),
          h('a', { class: 'btn lg', href: '#/leaderboards' }, App.icon('trophy'), 'Bảng xếp hạng'),
          h('a', { class: 'btn lg', href: '#/world' }, App.icon('cube'), 'Thế Giới Minecraft 3D')
        )
      );
      if (window.LucianUI && LucianUI.attachHero) LucianUI.attachHero(hello);
      root.appendChild(hello);

      // ---- 2. Bảng Điều Khiển Study-to-Unlock (Perfection Rate + 10x Queue + 3D Game Launcher)
      if (snap && g) {
        var stuStrip = h('section', { class: 'hm-stu-grid', 'aria-label': 'Tiến độ hoàn hảo và cổng thế giới 3D' },
          // Cột trái: Tỷ lệ Hoàn hảo & Lỗ hổng 10x
          h('div', { class: 'card col hm-stu-mastery' },
            h('div', { class: 'row sp' },
              h('h2', { style: { margin: 0 } }, 'Độ Hoàn Hảo & Khắc Phục 10x'),
              h('span', { class: 'tag ' + (g.tier >= 1 ? 'ok' : '') }, 'Bậc ' + g.tier + ' · ' + g.tierName)
            ),
            h('div', { class: 'hm-pr-row' },
              h('div', { class: 'hm-pr-big' }, g.ratePct.toFixed(1) + '%'),
              h('div', { class: 'col', style: { gap: '4px', flex: 1, minWidth: 0 } },
                h('div', { class: 'small' },
                  g.nextTierMinPct !== null
                    ? ['Còn ', h('b', null, g.pctToNextTier.toFixed(1) + '%'), ' để mở ', h('b', null, 'Bậc ' + g.nextTier + ' (' + g.nextTierMinPct + '%)')]
                    : 'Đã đạt đỉnh 100% Huyền Thoại Tuyệt Đối!'
                ),
                h('div', { class: 'bar', role: 'progressbar', 'aria-valuenow': g.ratePct, 'aria-valuemin': 0, 'aria-valuemax': 100 },
                  h('i', { style: { width: Math.min(100, g.ratePct) + '%' } })
                ),
                h('div', { class: 'small muted' },
                  snap.perfectedExamsCount + '/' + Math.max(snap.qualifyingExamsCompleted, snap.campaignBaseline) + ' đề đạt 100% · ' +
                  snap.remedialDrillsCleared + ' lỗ hổng 10x đã xóa · ' +
                  snap.perfectionScore.toLocaleString('vi-VN') + ' điểm'
                )
              )
            ),
            topWeak
              ? h('div', { class: 'hm-weak-callout' },
                  h('div', { class: 'col', style: { gap: '2px', flex: 1, minWidth: 0 } },
                    h('b', null, 'Đang chờ khắc phục: ' + (topWeak.archetypeTitle || topWeak.archetypeId)),
                    h('span', { class: 'small muted' }, 'Tiến độ ' + (topWeak.correctProgress || 0) + '/10 câu đúng · Đề: ' + topWeak.examName)
                  ),
                  h('a', { class: 'btn sm pri', href: '#/remedial/' + encodeURIComponent(topWeak.weaknessId) }, App.icon('target'), 'Luyện 10x')
                )
              : h('div', { class: 'row', style: { gap: '8px', marginTop: 'auto' } },
                  h('a', { class: 'btn sm pri', href: '#/remedial' }, App.icon('target'), 'Mở Phòng Luyện 10x'),
                  h('a', { class: 'btn sm', href: '#/roadmap' }, App.icon('compass'), 'Chi tiết 6 bậc')
                )
          ),

          // Cột phải: Cổng Phóng Thế Giới Mở Minecraft 3D (Unrestricted Creativity + 4 Chapters + Dragon Egg)
          h('div', { class: 'card col hm-game-launcher' },
            h('div', { class: 'row sp' },
              h('h2', { style: { margin: 0 } }, 'Thế Giới Minecraft 3D'),
              h('span', { class: 'tag ok' },
                App.icon('cube'),
                camp && camp.hasDragonEgg
                  ? 'Sở hữu Trứng Rồng · 4/4 Chương'
                  : ('Sáng tạo tự do · Mở ' + ((camp && camp.unlockedChapters ? camp.unlockedChapters.length : 1)) + '/4 Chương')
              )
            ),
            h('p', { class: 'small muted', style: { margin: '2px 0 6px' } }, g.summaryVi),
            h('div', { class: 'hm-tier-chips' },
              [
                ['0%+', 'Sáng tạo tự do & Lớp 9 Overworld', true],
                ['20%', 'Gỗ/Đá/Quặng đa sắc', g.tier >= 1],
                ['40%', 'Tham quan & Thả tim', g.tier >= 2],
                ['60%', 'Bay 2×Space & Xuất bản', g.tier >= 3],
                ['80%', 'Khối Quý Hiếm & Biển Dịch Chuyển', g.tier >= 4],
                ['100%', 'Đài Danh Vọng Huyền Thoại', g.tier >= 5]
              ].map(function (m) {
                return h('span', { class: 'hm-chip' + (m[2] ? ' on' : '') },
                  App.icon(m[2] ? 'check' : 'lock'),
                  m[0] + ' · ' + m[1]
                );
              })
            ),
            h('div', { class: 'row sp', style: { marginTop: 'auto', paddingTop: '8px' } },
              h('a', { class: 'btn pri', href: '#/world' },
                App.icon('play'),
                camp && camp.hasDragonEgg ? 'Trứng Rồng: Dịch Chuyển Vào Minecraft' : 'Vào Thế Giới Minecraft 3D'
              ),
              h('a', { class: 'btn', href: '#/leaderboards' }, App.icon('trophy'), 'Bảng Xếp Hạng Trực Tuyến')
            )
          )
        );
        root.appendChild(stuStrip);
      }

      // ---- 3. Tiến độ học tập chi tiết hoặc Lộ trình Bắt đầu nhanh
      var dashEl = h('div', { class: 'dash' });
      var hasActivity = !!(d && (d.attempts > 0 || d.questionsPracticed > 0 || d.lessonsStarted > 0));
      if (d && hasActivity) {
        var pct = d.lessonsTotal ? Math.round(100 * (d.lessonsStarted || 0) / d.lessonsTotal) : 0;
        var kp = h('div', { class: 'kpis wide' });
        [['Lượt nộp đề', d.attempts], ['Điểm TB (/10)', d.avgScore10 === null || d.avgScore10 === undefined ? '–' : String(d.avgScore10).replace('.', ',')], ['Câu đã luyện', d.questionsPracticed], ['Phút làm bài', d.minutes === undefined ? '–' : d.minutes]].forEach(function (x) {
          kp.appendChild(h('div', { class: 'card kpi' }, h('div', { class: 'l' }, x[0]), h('div', { class: 'stat' }, x[1])));
        });
        dashEl.appendChild(kp);

        var prog = h('section', { class: 'card', 'aria-label': 'Tiến độ chương trình' }, h('h2', null, 'Tiến độ chương trình'),
          h('div', { class: 'row', style: { gap: '18px', flexWrap: 'nowrap' } },
            h('div', { class: 'ring', style: { '--p': pct }, role: 'img', 'aria-label': pct + '% bài học đã mở' }, h('b', null, pct + '%')),
            h('div', { class: 'col', style: { gap: '4px', minWidth: 0 } }, h('b', null, (d.lessonsStarted || 0) + '/' + (d.lessonsTotal || 0) + ' bài đã mở'),
              d.weakest && d.weakest.length ? h('div', { class: 'small muted' }, 'Cần ôn: ' + d.weakest.slice(0, 2).map(function (x) { return x.name; }).join(', ')) : h('div', { class: 'small muted' }, 'Tiếp tục luyện đề để hệ thống cập nhật điểm mạnh/yếu.'))),
          h('div', { class: 'row', style: { marginTop: '14px' } }, h('a', { class: 'btn sm', href: '#/stats' }, App.icon('chart'), 'Thống kê'), h('a', { class: 'btn sm', href: '#/plan' }, App.icon('cal'), 'Lộ trình học')));
        dashEl.appendChild(prog);

        var rec = h('section', { class: 'card', 'aria-label': 'Bài học gần đây' }, h('h2', null, 'Bài học gần đây'));
        if (d.recentLessons && d.recentLessons.length) {
          var ll = h('div', { class: 'list-links' });
          d.recentLessons.slice(0, 4).forEach(function (l) {
            ll.appendChild(h('a', { href: '#/lesson/' + l.code }, App.icon('book'), h('span', { style: { flex: 1, minWidth: 0 } }, l.name), App.icon('right')));
          });
          rec.appendChild(ll);
        } else {
          rec.appendChild(App.empty('book', 'Chưa mở bài học nào', 'Chọn một bài học nền tảng để nắm vững lý thuyết từng bước.', h('a', { class: 'btn sm pri', href: '#/learn' }, 'Chọn bài học')));
        }
        dashEl.appendChild(rec);
      } else if (u) {
        dashEl.appendChild(h('section', { class: 'card wide col', 'aria-label': 'Bắt đầu nhanh' },
          h('h2', { style: { margin: 0 } }, 'Ba bước khởi động lộ trình Hoàn Hảo'),
          h('p', { class: 'small muted', style: { margin: 0 } }, 'Chọn điểm xuất phát phù hợp nhất với mục tiêu ôn tập hôm nay của bạn:'),
          h('div', { class: 'grid g3' },
            tile('book', 'Học từ con số 0 (v2)', 'Bài giảng giải thích từng ký hiệu và ví dụ kiểm chứng cho người mất gốc.', '#/learn'),
            tile('blueprint', 'Tải đề & Đề cương của tôi', 'Tự tải đề cương, bảng ma trận hoặc đề thi có sẵn và nhờ AI sinh đề mới.', '#/materials'),
            tile('target', 'Thi thử & Nâng Bậc 20%', 'Hoàn hảo đề đầu tiên qua Luyện 10x để nhận thêm đặc quyền sáng tạo trong Thế Giới Minecraft 3D.', '#/exams'))));
      } else {
        dashEl.appendChild(h('div', { class: 'card wide row sp' },
          h('div', null, h('b', null, 'Đăng nhập để lưu Tỷ lệ Hoàn hảo & Bậc Đặc quyền'), h('div', { class: 'small muted' }, 'Tiến độ đề thi, bài Luyện 10x và ô đất 3D được đồng bộ theo tài khoản của bạn.')),
          h('div', { class: 'row' }, h('a', { class: 'btn pri', href: '#/login' }, 'Đăng nhập'), h('a', { class: 'btn', href: '#/register' }, 'Tạo tài khoản'))));
      }
      root.appendChild(dashEl);

      // ---- 4. Tạo đề nhanh bằng mô tả tự nhiên
      var ta = h('textarea', { placeholder: 'Ví dụ: Tạo đề 15 câu về hàm số và đạo hàm lớp 12, từ dễ đến khó.', maxlength: 1000, style: { minHeight: '88px' } });
      var presets = [
        'Tạo đề 15 câu hàm số lớp 12, từ dễ đến khó',
        'Luyện 10 câu phương trình bậc hai cho người mất gốc',
        'Tạo đề thi thử 90 phút chuẩn THPT 2025'
      ];
      var chips = h('div', { class: 'quick-chips', 'aria-label': 'Gợi ý mẫu đề' }, presets.map(function (txt) {
        return h('button', { type: 'button', onclick: function () { ta.value = txt; ta.focus(); } }, txt);
      }));
      var go = h('button', { class: 'btn pri', type: 'button', onclick: function () {
        if (!u) { App.go('#/login?next=' + encodeURIComponent('/')); return; }
        if (ta.value.trim().length < 5) { App.toast('Hãy mô tả đề bạn muốn hoặc chọn một gợi ý ở trên.', 'err'); return; }
        App.btnBusy(go, function () { return App.post('/api/exams/parse', { text: ta.value }); }).then(function (r) { App.confirmExam(r); }).catch(function (e) { App.toast(e.message, 'err'); });
      } }, App.icon('flask'), 'Phân tích & Tạo đề');
      root.appendChild(h('section', { class: 'card', style: { marginTop: '14px' }, 'aria-label': 'Tạo đề bằng lời' },
        h('h2', null, 'Tạo đề nhanh theo mô tả'), chips, App.field('Mô tả đề mong muốn', ta, 'Hệ thống chuyển thành ma trận đề và hỏi xác nhận trước khi tạo.'), go));

      // ---- 5. Công cụ trọng tâm
      root.appendChild(h('h2', { style: { margin: '22px 0 10px' } }, 'Kho học liệu & Công cụ hỗ trợ'));
      var t = h('div', { class: 'tiles' });
      t.appendChild(tile('list', 'Kho 55 công thức', 'Tra cứu nhanh công thức kèm điều kiện áp dụng và nhãn kiểm chứng.', '#/formulas'));
      t.appendChild(tile('bulb', 'Gia sư AI có kiểm soát', aiReady ? 'Gợi ý từng bước, giải thích từ gốc và tự thử lại kết quả số.' : 'Xem lời giải 7 bước có sẵn; nhập mã truy cập khi cần hỏi Gia sư AI.', '#/tutor'));
      t.appendChild(tile('blueprint', 'Tải đề & AI tạo đề mới', 'Tải đề cương kèm ma trận hoặc đề thi riêng lên Firebase để luyện và tạo đề mới.', '#/materials'));
      t.appendChild(tile('video', 'Phòng học nhóm & Share màn hình', 'Gọi thoại, bật camera, chia sẻ màn hình máy tính và vẽ bảng nháp Toán trực tiếp cùng bạn bè.', '#/rooms'));
      root.appendChild(t);
      root.appendChild(h('p', { class: 'small muted', style: { marginTop: '14px' } }, 'Mọi mức độ kiểm chứng nội dung, Casio và AI được công khai minh bạch tại ', h('a', { href: '#/status' }, 'Trạng thái & kiểm chứng'), '.'));
      return root;
    });
  });
})();
