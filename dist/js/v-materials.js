/*
 * v-materials.js — Không gian "Tải đề & Đề cương của tôi" (#/materials)
 * Hỗ trợ:
 *   1. Flow A: Đăng tải Đề cương (.pdf/.docx/.txt/.json/ảnh/LaTeX) + Kèm ma trận / Tự cài ma trận
 *   2. Flow B: Đăng tải Đề thi hoàn chỉnh + Đáp án / Lời giải
 *   3. Xem trước KaTeX, chỉnh sửa câu hỏi & kiểm tra hợp lệ trước khi lưu Firebase
 *   4. Kho đề của tôi: Làm bài ngay (Focus Mode), Làm lại không giới hạn, Chỉnh ma trận, AI tạo đề mới
 */
(function () {
  'use strict';
  var h = App.h;

  var LESSON_OPTIONS = [
    ['g12-ung-dung-dao-ham', 'Lớp 12 · Ứng dụng đạo hàm (đơn điệu, cực trị, GTLN-GTNN)'],
    ['g12-khao-sat-ham-so', 'Lớp 12 · Khảo sát hàm số & đường tiệm cận'],
    ['g12-nguyen-ham-tich-phan', 'Lớp 12 · Nguyên hàm và tích phân'],
    ['g12-ung-dung-tich-phan', 'Lớp 12 · Ứng dụng hình học của tích phân'],
    ['g12-toa-do-khong-gian', 'Lớp 12 · Tọa độ vectơ không gian Oxyz'],
    ['g12-phuong-trinh-mat-phang-duong-thang', 'Lớp 12 · Mặt phẳng, đường thẳng & mặt cầu Oxyz'],
    ['g12-thong-ke-ghep-nhom', 'Lớp 12 · Thống kê mẫu số liệu ghép nhóm'],
    ['g12-xac-suat-co-dieu-kien', 'Lớp 12 · Xác suất có điều kiện & công thức Bayes'],
    ['g11-luong-giac', 'Lớp 11 · Hàm số & phương trình lượng giác'],
    ['g11-cap-so-cong-nhan', 'Lớp 11 · Cấp số cộng & cấp số nhân'],
    ['g11-gioi-han', 'Lớp 11 · Giới hạn & hàm số liên tục'],
    ['g11-dao-ham', 'Lớp 11 · Đạo hàm'],
    ['g11-mu-logarit', 'Lớp 11 · Hàm số mũ & lôgarit'],
    ['g11-xac-suat', 'Lớp 11 · Quy tắc tính xác suất'],
    ['g10-ham-bac-hai', 'Lớp 10 · Hàm số bậc hai & đồ thị'],
    ['g10-pt-bac-hai', 'Lớp 10 · Phương trình bậc hai & định lý Viète'],
    ['g10-to-hop', 'Lớp 10 · Đại số tổ hợp'],
    ['g10-toa-do-mat-phang', 'Lớp 10 · Phương pháp tọa độ trong mặt phẳng'],
    ['g09-pt-bac-nhat', 'Lớp 9 · Phương trình & hệ phương trình'],
    ['g09-can-bac-hai', 'Lớp 9 · Căn bậc hai & rút gọn biểu thức']
  ];

  var SAMPLE_OUTLINE_TEXT = [
    'ĐỀ CƯƠNG ÔN TẬP GIỮA KÌ 1 TOÁN 12 — CHƯƠNG I: ỨNG DỤNG ĐẠO HÀM',
    'Thời gian làm bài: 45 phút',
    '',
    'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.',
    'Câu 1. [NB] Cho hàm số $y = x^3 - 3x + 2$. Điểm cực đại của hàm số là:',
    '*A. $x = -1$',
    'B. $x = 1$',
    'C. $y = 4$',
    'D. $x = 0$',
    'Lời giải: Ta có $y\' = 3x^2 - 3 = 0 \\iff x = \\pm 1$. Bảng xét dấu cho thấy $y\'$ đổi dấu từ $+$ sang $-$ qua $x = -1$.',
    '',
    'Câu 2. [NB] Đường tiệm cận ngang của đồ thị hàm số $y = \\dfrac{3x - 2}{x + 1}$ là:',
    'A. $x = -1$   *B. $y = 3$   C. $y = -2$   D. $x = 3$',
    'Lời giải: $\\lim_{x \\to \\pm\\infty} \\dfrac{3x - 2}{x + 1} = 3 \\Rightarrow$ tiệm cận ngang là $y = 3$.',
    '',
    'Câu 3. [TH] Giá trị lớn nhất của hàm số $f(x) = x^3 - 3x^2 + 1$ trên đoạn $[0; 3]$ bằng:',
    'A. $-3$   *B. $1$   C. $3$   D. $0$',
    'Lời giải: $f\'(x) = 3x^2 - 6x = 0 \\iff x = 0$ hoặc $x = 2$. Tính $f(0) = 1$, $f(2) = -3$, $f(3) = 1 \\Rightarrow \\max_{[0;3]} f(x) = 1$.',
    '',
    'Câu 4. [TH] Đường tiệm cận đứng của đồ thị hàm số $y = \\dfrac{2x + 1}{x - 4}$ là:',
    '*A. $x = 4$   B. $y = 2$   C. $x = -4$   D. $y = -4$',
    'Lời giải: Tập xác định $D = \\mathbb{R} \\setminus \\{4\\}$ và $\\lim_{x \\to 4^+} y = +\\infty$ nên TCĐ là $x = 4$.',
    '',
    'PHẦN II. Câu trắc nghiệm đúng sai.',
    'Câu 1. [VD] Cho hàm số $f(x) = x^3 - 3x^2 + 4$ có đồ thị $(C)$.',
    'a) Đạo hàm của hàm số là $f\'(x) = 3x^2 - 6x$.',
    'b) Hàm số đồng biến trên khoảng $(0; 2)$.',
    'c) Điểm cực tiểu của đồ thị $(C)$ là $M(2; 0)$.',
    'd) Giá trị nhỏ nhất của hàm số trên đoạn $[-1; 3]$ bằng $0$.',
    'Đáp án: Đ-S-Đ-Đ',
    'Lời giải: $f\'(x) = 3x(x-2) < 0$ trên $(0;2)$ nên b) Sai; $f(2)=0$ là điểm cực tiểu; trên $[-1;3]$ có $f(-1)=0, f(2)=0, f(3)=4$ nên GTNN bằng $0$.',
    '',
    'PHẦN III. Câu trắc nghiệm trả lời ngắn.',
    'Câu 1. [VD] Một chất điểm chuyển động theo phương trình $s(t) = -t^3 + 6t^2 + 15t$ ($t$ tính bằng giây, $s$ tính bằng mét). Vận tốc lớn nhất của chất điểm bằng bao nhiêu m/s?',
    'Đáp án: 27',
    'Lời giải: $v(t) = s\'(t) = -3t^2 + 12t + 15 = -3(t - 2)^2 + 27 \\le 27$ (m/s) đạt tại $t = 2$ giây.',
    '',
    'Câu 2. [VDC] Bác An dùng $60$ m lưới rào thành một mảnh vườn hình chữ nhật có một cạnh tựa vào tường (không cần rào cạnh giáp tường). Diện tích lớn nhất của mảnh vườn bằng bao nhiêu $\\text{m}^2$?',
    'Đáp án: 450',
    'Lời giải: Gọi $x$ là chiều rộng vuông góc tường ($0 < x < 30$), chiều dài song song tường là $60 - 2x$. Diện tích $S(x) = x(60 - 2x) = -2(x - 15)^2 + 450 \\le 450$ ($\\text{m}^2$).'
  ].join('\n');

  var SAMPLE_MATRIX_TABLE = [
    'Ứng dụng đạo hàm (đơn điệu, cực trị, GTLN-GTNN) | Phần I | 1 | 1 | 0 | 0 | 1',
    'Khảo sát hàm số & tiệm cận | Phần I | 1 | 1 | 0 | 0 | 1',
    'Phân tích hàm số qua đạo hàm & đồ thị | Phần II | 0 | 0 | 1 | 0 | 3',
    'Bài toán vận tốc & tối ưu thực tiễn | Phần III | 0 | 0 | 1 | 1 | 1.5'
  ].join('\n');

  var SOURCE_LABELS = {
    official_school_exam: 'Đề chính thức nhà trường',
    uploaded_exam: 'Đề thi đã tải',
    assembled_from_outline: 'Đề ghép từ ma trận',
    ai_generated: 'Đề AI tạo mới'
  };

  function getMaterialsMod() {
    return window.MTCustomMaterials;
  }

  function getRepo() {
    return window.MTPlatform && window.MTPlatform.materialsRepo;
  }

  function getLearner() {
    return (window.MTPlatform && window.MTPlatform.currentLearner && window.MTPlatform.currentLearner()) || {
      uid: 'guest_local',
      name: (App.state.user && App.state.user.name) || 'Học sinh',
      signedIn: !!App.state.user
    };
  }

  function fmtScore10(val) {
    return String(Math.round((Number(val) || 0) * 100) / 100).replace('.', ',');
  }

  // ---------- Phóng bất kỳ UserExam nào vào Phòng Thi Tập Trung (Focus Mode) ----------
  function launchCloudExam(examDoc, opts) {
    opts = opts || {};
    var mode = opts.mode || 'practice';
    var forceNew = !!opts.forceNew;
    return App.post('/api/materials/materialize-exam', { exam: examDoc })
      .then(function (mat) {
        return App.post('/api/exams/' + mat.sqlExamId + '/attempts', {
          mode: mode,
          forceNew: forceNew
        });
      })
      .then(function (attRes) {
        App.go('#/attempt/' + attRes.attempt.id);
        return attRes;
      });
  }

  // ---------- Bảng Chỉnh Sửa Ma Trận Đặc Tả (Live Totals + Tỷ lệ NB/TH/VD/VDC) ----------
  function createMatrixEditorWidget(initialMatrix, onChange) {
    var CM = getMaterialsMod();
    var mat = CM.normalizeMatrix(initialMatrix || CM.createDefaultThpt2025Matrix());
    var wrap = h('div', { class: 'mat-matrix-box' });
    var kpiStrip = h('div', { class: 'mat-summary-strip' });
    var ratioBar = h('div', { class: 'mat-ratio-bar', 'aria-hidden': 'true' });
    var ratioLegend = h('div', { class: 'small muted', style: { fontVariantNumeric: 'tabular-nums' } });
    var tableHost = h('div', { class: 'tbl-wrap' });

    var titleInp = h('input', {
      type: 'text',
      value: mat.title,
      maxlength: 140,
      oninput: function () { mat.title = titleInp.value.trim() || 'Ma trận đặc tả'; notify(); }
    });
    var durInp = h('input', {
      type: 'number',
      min: 5,
      max: 240,
      value: mat.durationMin,
      oninput: function () {
        mat.durationMin = Math.max(5, Math.min(240, Math.round(Number(durInp.value) || 90)));
        refreshTotals();
        notify();
      }
    });

    function notify() {
      if (typeof onChange === 'function') onChange(CM.normalizeMatrix(mat));
    }

    function refreshTotals() {
      var sum = CM.computeMatrixSummary(mat);
      App.clear(kpiStrip);
      [
        ['Tổng số câu', sum.totalQuestions + ' câu'],
        ['Tổng điểm toàn đề', fmtScore10(sum.totalPoints) + ' điểm'],
        ['Thời gian làm bài', sum.durationMin + ' phút'],
        ['Cấu trúc phần', 'I: ' + sum.byFormat.mcq + ' · II: ' + sum.byFormat.tf + ' · III: ' + sum.byFormat.short]
      ].forEach(function (pair) {
        kpiStrip.appendChild(h('div', { class: 'mat-kpi' }, h('small', null, pair[0]), h('b', null, pair[1])));
      });

      App.clear(ratioBar);
      [1, 2, 3, 4].forEach(function (lv) {
        var pct = sum.levelPct[lv] || 0;
        if (pct > 0) ratioBar.appendChild(h('span', { class: 'lv' + lv, style: { width: pct + '%' } }));
      });
      ratioLegend.textContent =
        'Tỷ lệ mức độ nhận thức — Nhận biết: ' + sum.levelPct[1] + '% (' + sum.byLevel[1] + ' câu) · ' +
        'Thông hiểu: ' + sum.levelPct[2] + '% (' + sum.byLevel[2] + ' câu) · ' +
        'Vận dụng: ' + sum.levelPct[3] + '% (' + sum.byLevel[3] + ' câu) · ' +
        'Vận dụng cao: ' + sum.levelPct[4] + '% (' + sum.byLevel[4] + ' câu)';
    }

    function rebuildRows() {
      App.clear(tableHost);
      var tbl = h('table', { class: 't mat-matrix-tbl' },
        h('thead', null, h('tr', null,
          h('th', null, 'Chuyên đề / Nội dung kiến thức'),
          h('th', null, 'Dạng câu THPT 2025'),
          h('th', null, 'NB'),
          h('th', null, 'TH'),
          h('th', null, 'VD'),
          h('th', null, 'VDC'),
          h('th', null, 'Điểm/câu'),
          h('th', null, 'Tổng dòng'),
          h('th', null, '')
        ))
      );
      var tb = h('tbody');

      mat.rows.forEach(function (row, rIdx) {
        var topicInp = h('input', {
          type: 'text',
          value: row.topic,
          placeholder: 'Nhập tên chuyên đề…',
          oninput: function () {
            row.topic = topicInp.value;
            row.lessonCode = CM.inferTopicAndLesson(row.topic, 12).lessonCode;
            notify();
          }
        });

        var fmtSel = h('select', {
          onchange: function () {
            row.format = fmtSel.value;
            row.pointsEach = CM.DEFAULT_POINTS_BY_FORMAT[row.format];
            ptsInp.value = row.pointsEach;
            updateRowCell();
            refreshTotals();
            notify();
          }
        },
          Object.keys(CM.FORMAT_LABELS).map(function (fk) {
            return h('option', { value: fk, selected: row.format === fk || null }, CM.FORMAT_LABELS[fk]);
          })
        );

        var rowSumEl = h('b', null, '0');
        function updateRowCell() {
          var cnt = (row.counts[1] || 0) + (row.counts[2] || 0) + (row.counts[3] || 0) + (row.counts[4] || 0);
          var pts = Math.round(cnt * (Number(row.pointsEach) || 0) * 100) / 100;
          rowSumEl.textContent = cnt + ' câu (' + fmtScore10(pts) + 'đ)';
        }

        var lvCells = [1, 2, 3, 4].map(function (lv) {
          var inp = h('input', {
            type: 'number',
            class: 'mat-num',
            min: 0,
            max: 60,
            value: row.counts[lv] || 0,
            'aria-label': CM.LEVEL_LABELS[lv],
            oninput: function () {
              row.counts[lv] = Math.max(0, Math.min(60, Math.round(Number(inp.value) || 0)));
              updateRowCell();
              refreshTotals();
              notify();
            }
          });
          return h('td', null, inp);
        });

        var ptsInp = h('input', {
          type: 'number',
          class: 'mat-num',
          min: 0.05,
          max: 10,
          step: 0.05,
          value: row.pointsEach,
          'aria-label': 'Điểm mỗi câu',
          oninput: function () {
            row.pointsEach = Math.max(0.05, Math.min(10, Number(ptsInp.value) || 0.25));
            updateRowCell();
            refreshTotals();
            notify();
          }
        });

        var delBtn = h('button', {
          type: 'button',
          class: 'btn sm',
          'aria-label': 'Xóa dòng ma trận',
          onclick: function () {
            if (mat.rows.length <= 1) {
              App.toast('Ma trận cần tối thiểu 1 dòng chuyên đề.', 'err');
              return;
            }
            mat.rows.splice(rIdx, 1);
            rebuildRows();
            refreshTotals();
            notify();
          }
        }, App.icon('x'));

        updateRowCell();
        tb.appendChild(h('tr', null,
          h('td', null, topicInp),
          h('td', null, fmtSel),
          lvCells,
          h('td', null, ptsInp),
          h('td', null, rowSumEl),
          h('td', null, delBtn)
        ));
      });

      tbl.appendChild(tb);
      tableHost.appendChild(tbl);
    }

    var addRowBtn = h('button', {
      type: 'button',
      class: 'btn sm',
      onclick: function () {
        mat.rows.push({
          id: 'mrow_' + (mat.rows.length + 1) + '_' + Date.now().toString(36),
          topic: 'Chuyên đề mới',
          lessonCode: 'g12-ung-dung-dao-ham',
          format: 'mcq',
          counts: { 1: 2, 2: 1, 3: 0, 4: 0 },
          pointsEach: 0.25
        });
        rebuildRows();
        refreshTotals();
        notify();
      }
    }, App.icon('plus'), 'Thêm dòng chuyên đề');

    var stdPresetBtn = h('button', {
      type: 'button',
      class: 'btn sm',
      onclick: function () {
        mat = CM.createDefaultThpt2025Matrix();
        titleInp.value = mat.title;
        durInp.value = mat.durationMin;
        rebuildRows();
        refreshTotals();
        notify();
        App.toast('Đã áp dụng ma trận chuẩn THPT 2025 (22 câu · 90 phút · 10 điểm)', 'ok');
      }
    }, App.icon('blueprint'), 'Mẫu chuẩn THPT 2025 (22 câu · 10đ)');

    var ndPresetBtn = h('button', {
      type: 'button',
      class: 'btn sm',
      onclick: function () {
        mat = CM.createNguyenDuMatrix();
        titleInp.value = mat.title;
        durInp.value = mat.durationMin;
        rebuildRows();
        refreshTotals();
        notify();
        App.toast('Đã áp dụng ma trận Giữa kì 1 THPT Nguyễn Du', 'ok');
      }
    }, App.icon('book'), 'Mẫu Giữa kì 1 THPT Nguyễn Du');

    wrap.appendChild(h('div', { class: 'grid g2' },
      App.field('Tên ma trận đặc tả', titleInp),
      App.field('Thời gian làm bài (phút)', durInp)
    ));
    wrap.appendChild(kpiStrip);
    wrap.appendChild(ratioBar);
    wrap.appendChild(ratioLegend);
    wrap.appendChild(tableHost);
    wrap.appendChild(h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } }, addRowBtn, stdPresetBtn, ndPresetBtn));

    rebuildRows();
    refreshTotals();

    return {
      el: wrap,
      getMatrix: function () { return CM.normalizeMatrix(mat); },
      setMatrix: function (nextMat) {
        mat = CM.normalizeMatrix(nextMat);
        titleInp.value = mat.title;
        durInp.value = mat.durationMin;
        rebuildRows();
        refreshTotals();
        notify();
      }
    };
  }

  // ---------- Màn Hình Xem Trước KaTeX, Chỉnh Sửa Câu Hỏi & Kiểm Tra Hợp Lệ ----------
  function createQuestionPoolReviewWidget(initialQuestions, grade, onPoolChanged) {
    var CM = getMaterialsMod();
    var questions = (initialQuestions || []).map(function (q, i) { return CM.normalizeQuestion(q, i + 1, grade || 12); });
    var root = h('div', { class: 'mat-preview-wrap' });
    var statusBanner = h('div');
    var listBox = h('div', { class: 'col', style: { gap: '12px' } });

    function refreshValidationBanner() {
      App.clear(statusBanner);
      var check = CM.validateQuestionPool(questions);
      if (check.ok) {
        statusBanner.appendChild(h('div', { class: 'alert good', role: 'status' },
          App.icon('check'), ' ',
          h('b', null, 'Đã kiểm tra hợp lệ ' + questions.length + ' câu hỏi: '),
          'Cú pháp công thức KaTeX cân bằng, đủ phương án/mệnh đề/đáp số chấm tự động.'
        ));
      } else {
        statusBanner.appendChild(h('div', { class: 'alert bad', role: 'alert' },
          h('b', null, 'Cần chỉnh sửa ' + check.errors.length + ' mục trước khi lưu lên Firebase:'),
          h('ul', { style: { margin: '6px 0 0 18px' } },
            check.errors.slice(0, 6).map(function (er) { return h('li', null, er); })
          )
        ));
      }
      if (typeof onPoolChanged === 'function') onPoolChanged(questions, check);
    }

    function renderQuestionCards() {
      App.clear(listBox);
      questions.forEach(function (q, idx) {
        var qCheck = CM.validateUserQuestion(q, idx + 1);
        var card = h('div', { class: 'mat-q-editor' + (qCheck.ok ? '' : ' has-err') });
        var previewEl = h('div', { class: 'mat-q-render' });

        function paintKaTeXPreview() {
          App.clear(previewEl);
          previewEl.appendChild(h('div', { class: 'small muted', style: { marginBottom: '4px', fontWeight: 600 } },
            'Xem trước hiển thị KaTeX — Câu ' + (idx + 1) + ' (' + CM.FORMAT_LABELS[q.type] + ' · ' + CM.LEVEL_LABELS[q.level] + ' · ' + fmtScore10(q.points) + 'đ)'
          ));
          previewEl.appendChild(App.md(q.stem || '*(Chưa nhập đề bài)*'));
          if (q.type === 'mcq' && Array.isArray(q.options)) {
            var optPreview = h('div', { class: 'grid g2', style: { marginTop: '6px', gap: '6px' } });
            q.options.forEach(function (op, oi) {
              optPreview.appendChild(h('div', { class: 'small', style: { fontWeight: oi === q.correct ? 700 : 400, color: oi === q.correct ? 'var(--ok)' : 'inherit' } },
                h('b', null, 'ABCD'[oi] + '. '), App.mdInline(op || '')
              ));
            });
            previewEl.appendChild(optPreview);
          } else if (q.type === 'tf' && Array.isArray(q.statements)) {
            var tfPreview = h('div', { class: 'col', style: { marginTop: '6px', gap: '4px' } });
            q.statements.forEach(function (st, si) {
              tfPreview.appendChild(h('div', { class: 'small' },
                h('b', null, 'abcd'[si] + ') '), App.mdInline(st.text || ''), ' — ',
                h('span', { class: 'tag ' + (st.truth ? 'ok' : 'warn') }, st.truth ? 'Đúng' : 'Sai')
              ));
            });
            previewEl.appendChild(tfPreview);
          } else if (q.type === 'short') {
            previewEl.appendChild(h('div', { class: 'small', style: { marginTop: '6px' } },
              h('b', null, 'Đáp số chấm tự động: '), h('span', { class: 'tag ok' }, q.answer || '(trống)')
            ));
          }
        }

        var typeSel = h('select', {
          onchange: function () {
            var nt = typeSel.value;
            q.type = nt;
            q.points = CM.DEFAULT_POINTS_BY_FORMAT[nt];
            if (nt === 'mcq' && (!Array.isArray(q.options) || q.options.length !== 4)) {
              q.options = ['$1$', '$2$', '$3$', '$4$'];
              q.correct = 0;
            } else if (nt === 'tf' && (!Array.isArray(q.statements) || q.statements.length !== 4)) {
              q.statements = [
                { text: 'Mệnh đề a', truth: true, explain: '' },
                { text: 'Mệnh đề b', truth: false, explain: '' },
                { text: 'Mệnh đề c', truth: true, explain: '' },
                { text: 'Mệnh đề d', truth: false, explain: '' }
              ];
            } else if (nt === 'short' && !q.answer) {
              q.answer = '0';
            }
            renderQuestionCards();
            refreshValidationBanner();
          }
        }, Object.keys(CM.FORMAT_LABELS).map(function (fk) {
          return h('option', { value: fk, selected: q.type === fk || null }, CM.FORMAT_LABELS[fk]);
        }));

        var lvSel = h('select', {
          onchange: function () {
            q.level = Number(lvSel.value) || 1;
            paintKaTeXPreview();
            refreshValidationBanner();
          }
        }, [1, 2, 3, 4].map(function (lv) {
          return h('option', { value: lv, selected: q.level === lv || null }, CM.LEVEL_LABELS[lv]);
        }));

        var lessonSel = h('select', {
          onchange: function () {
            q.lessonCode = lessonSel.value;
            var hit = LESSON_OPTIONS.find(function (lo) { return lo[0] === q.lessonCode; });
            if (hit) q.topic = hit[1].split('· ')[1] || hit[1];
            refreshValidationBanner();
          }
        }, LESSON_OPTIONS.map(function (lo) {
          return h('option', { value: lo[0], selected: q.lessonCode === lo[0] || null }, lo[1]);
        }));

        var stemTa = h('textarea', {
          rows: 2,
          value: q.stem,
          oninput: function () {
            q.stem = stemTa.value;
            paintKaTeXPreview();
            refreshValidationBanner();
          }
        });

        var answerEditor = h('div');
        if (q.type === 'mcq') {
          var optGrid = h('div', { class: 'mat-opt-grid' });
          (q.options || ['', '', '', '']).forEach(function (optVal, oi) {
            var radio = h('input', {
              type: 'radio',
              name: 'mcq_ans_' + idx + '_' + q.id,
              checked: q.correct === oi || null,
              'aria-label': 'Chọn đáp án đúng ' + 'ABCD'[oi],
              onchange: function () {
                q.correct = oi;
                paintKaTeXPreview();
                refreshValidationBanner();
              }
            });
            var optInp = h('input', {
              type: 'text',
              value: optVal,
              placeholder: 'Phương án ' + 'ABCD'[oi],
              oninput: function () {
                q.options[oi] = optInp.value;
                paintKaTeXPreview();
                refreshValidationBanner();
              }
            });
            optGrid.appendChild(h('div', { class: 'mat-opt-item' }, radio, h('b', null, 'ABCD'[oi] + '.'), optInp));
          });
          answerEditor.appendChild(h('div', { class: 'small muted', style: { marginBottom: '4px' } }, 'Tích chọn 1 đáp án đúng và nhập nội dung 4 phương án (hỗ trợ $...$):'));
          answerEditor.appendChild(optGrid);
        } else if (q.type === 'tf') {
          var tfBox = h('div', { class: 'col', style: { gap: '6px' } });
          (q.statements || []).forEach(function (st, si) {
            var stInp = h('input', {
              type: 'text',
              value: st.text,
              oninput: function () {
                st.text = stInp.value;
                paintKaTeXPreview();
                refreshValidationBanner();
              }
            });
            var trSel = h('select', {
              onchange: function () {
                st.truth = trSel.value === 'true';
                paintKaTeXPreview();
                refreshValidationBanner();
              }
            },
              h('option', { value: 'true', selected: st.truth || null }, 'Đúng'),
              h('option', { value: 'false', selected: !st.truth || null }, 'Sai')
            );
            tfBox.appendChild(h('div', { class: 'mat-tf-row' }, h('b', null, 'abcd'[si] + ')'), stInp, trSel));
          });
          answerEditor.appendChild(tfBox);
        } else {
          var ansInp = h('input', {
            type: 'text',
            value: q.answer || '',
            placeholder: 'Ví dụ: 12 hoặc -2.5',
            oninput: function () {
              q.answer = ansInp.value.trim().replace(',', '.');
              q.answerDisplay = q.answer;
              paintKaTeXPreview();
              refreshValidationBanner();
            }
          });
          answerEditor.appendChild(App.field('Đáp số trả lời ngắn (số nguyên / số thập phân)', ansInp));
        }

        var solVal = (q.solution && q.solution[0] && q.solution[0].md) || '';
        var solTa = h('textarea', {
          rows: 2,
          value: solVal,
          placeholder: 'Nhập lời giải chi tiết từng bước (hỗ trợ KaTeX $...$)',
          oninput: function () {
            q.solution = [{ no: 1, title: 'Lời giải chi tiết', md: solTa.value }];
          }
        });

        var rmBtn = h('button', {
          type: 'button',
          class: 'btn sm',
          onclick: function () {
            if (questions.length <= 1) {
              App.toast('Cần giữ ít nhất 1 câu hỏi.', 'err');
              return;
            }
            questions.splice(idx, 1);
            renderQuestionCards();
            refreshValidationBanner();
          }
        }, App.icon('x'), 'Xóa câu');

        paintKaTeXPreview();
        card.appendChild(h('div', { class: 'row sp', style: { flexWrap: 'wrap', gap: '8px' } },
          h('b', null, 'Câu ' + (idx + 1)),
          h('div', { class: 'row', style: { gap: '6px', flexWrap: 'wrap' } }, typeSel, lvSel, lessonSel, rmBtn)
        ));
        card.appendChild(previewEl);
        card.appendChild(App.field('Đề bài (hỗ trợ công thức LaTeX trong $...$)', stemTa));
        card.appendChild(answerEditor);
        card.appendChild(App.field('Lời giải / Hướng dẫn chấm', solTa));
        listBox.appendChild(card);
      });
    }

    var addQBtn = h('button', {
      type: 'button',
      class: 'btn',
      onclick: function () {
        questions.push(CM.normalizeQuestion({
          type: 'mcq',
          level: 1,
          lessonCode: 'g12-ung-dung-dao-ham',
          topic: 'Ứng dụng đạo hàm',
          stem: 'Cho hàm số $y = x^2 - 4x + 3$. Giá trị nhỏ nhất của hàm số bằng:',
          options: ['$-1$', '$3$', '$2$', '$0$'],
          correct: 0,
          solution: [{ no: 1, title: 'Lời giải chi tiết', md: 'Ta có $y = (x-2)^2 - 1 \\ge -1$ với mọi $x \\in \\mathbb{R}$.' }]
        }, questions.length + 1, grade || 12));
        renderQuestionCards();
        refreshValidationBanner();
      }
    }, App.icon('plus'), 'Thêm 1 câu hỏi mới');

    root.appendChild(statusBanner);
    root.appendChild(listBox);
    root.appendChild(h('div', { class: 'row' }, addQBtn));

    renderQuestionCards();
    refreshValidationBanner();

    return {
      el: root,
      getQuestions: function () { return questions.slice(); },
      setQuestions: function (qs) {
        questions = (qs || []).map(function (q, i) { return CM.normalizeQuestion(q, i + 1, grade || 12); });
        renderQuestionCards();
        refreshValidationBanner();
      }
    };
  }

  // ---------- Hộp Thoại AI Tạo Đề Mới Đẳng Cấu (Lucian #454 Live Stepper) ----------
  function openAiGeneratorModal(opts) {
    opts = opts || {};
    var CM = getMaterialsMod();
    var repo = getRepo();
    var learner = getLearner();
    var sourceOutline = opts.sourceOutline || null;
    var sourceExam = opts.sourceExam || null;
    var baseMat = CM.normalizeMatrix(
      opts.matrix ||
      (sourceOutline && sourceOutline.matrix) ||
      (sourceExam && sourceExam.matrixSnapshot) ||
      CM.createDefaultThpt2025Matrix()
    );

    var defaultTitle = 'Đề AI tạo mới – ' + ((sourceOutline && sourceOutline.title) || (sourceExam && sourceExam.title) || baseMat.title);
    var titleInp = h('input', { type: 'text', value: defaultTitle.slice(0, 120), maxlength: 140 });
    var visSel = h('select', null,
      h('option', { value: 'private' }, 'Cá nhân (chỉ mình tôi)'),
      h('option', { value: 'public' }, 'Chia sẻ công khai trong thư viện')
    );

    var matSum = CM.computeMatrixSummary(baseMat);
    var body = h('div', { class: 'col', style: { gap: '12px' } });
    body.appendChild(h('div', { class: 'small muted' },
      'AI sẽ biên soạn một đề thi hoàn toàn mới (đổi hàm số, số liệu và bối cảnh) nhưng giữ nguyên cấu trúc ma trận: ',
      h('b', null, matSum.totalQuestions + ' câu · ' + fmtScore10(matSum.totalPoints) + ' điểm · ' + matSum.durationMin + ' phút'),
      ' (Phần I: ' + matSum.byFormat.mcq + ', Phần II: ' + matSum.byFormat.tf + ', Phần III: ' + matSum.byFormat.short + ').'
    ));

    body.appendChild(App.field('Tên đề thi AI mới', titleInp));
    body.appendChild(App.field('Quyền hiển thị trên Firebase', visSel));

    // Kiểm tra trạng thái cổng AI (/ai) & mã truy cập nếu quản trị viên bật giới hạn mã
    var aiState = window.MTAi && window.MTAi.state ? window.MTAi.state() : { ready: true, needsCode: false, valid: true };
    if (window.MTAi && aiState.needsCode && !aiState.valid) {
      var codeInp = h('input', { type: 'text', placeholder: 'Nhập mã truy cập AI do quản trị viên cấp…' });
      var codeBtn = h('button', {
        type: 'button',
        class: 'btn sm pri',
        onclick: function () {
          App.btnBusy(codeBtn, function () { return window.MTAi.setCode(codeInp.value); }).then(function (st) {
            if (st.valid) App.toast('Đã kích hoạt mã truy cập AI thành công!', 'ok');
            else App.toast('Mã truy cập AI chưa hợp lệ.', 'err');
          });
        }
      }, 'Kích hoạt mã');
      body.appendChild(h('div', { class: 'alert warn' },
        h('b', null, 'Cổng AI yêu cầu mã truy cập: '),
        h('div', { class: 'row', style: { gap: '8px', marginTop: '6px' } }, codeInp, codeBtn)
      ));
    }

    var stepperHost = h('div', { hidden: true });
    var errBox = h('div', { class: 'alert bad', role: 'alert', hidden: true });
    var resultActs = h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' }, hidden: true });
    body.appendChild(stepperHost);
    body.appendChild(errBox);
    body.appendChild(resultActs);

    var running = false;
    var stepper = window.LucianUI && window.LucianUI.agentSteps454
      ? window.LucianUI.agentSteps454({
          steps: [
            'Phân tích đề cương, đề gốc & ma trận đặc tả (' + matSum.totalQuestions + ' câu)',
            'AI biên soạn câu hỏi mới & lời giải từng bước bằng tiếng Việt',
            'Kiểm tra tự động cú pháp KaTeX, đáp án & sửa lỗi định dạng JSON',
            'Lưu đề thi mới lên Firebase (user_exams) & sẵn sàng làm bài'
          ],
          onRetry: function () { triggerGeneration(); }
        })
      : null;
    if (stepper) stepperHost.appendChild(stepper.el);

    var closeModalRef = null;

    function triggerGeneration() {
      if (running) return;
      running = true;
      errBox.hidden = true;
      resultActs.hidden = true;
      stepperHost.hidden = false;
      if (stepper) {
        stepper.reset();
        stepper.setStep(0, 'done', matSum.totalQuestions + ' câu');
        stepper.setStep(1, 'run', '');
      }

      App.post('/api/materials/ai-generate', {
        ownerId: learner.uid,
        ownerName: learner.name,
        title: titleInp.value.trim() || defaultTitle,
        grade: (sourceOutline && sourceOutline.grade) || (sourceExam && sourceExam.grade) || 12,
        matrix: baseMat,
        sourceOutline: sourceOutline ? { id: sourceOutline.id, title: sourceOutline.title, grade: sourceOutline.grade, questions: (sourceOutline.questions || []).slice(0, 8) } : null,
        sourceExam: sourceExam ? { id: sourceExam.id, title: sourceExam.title, grade: sourceExam.grade, parentOutlineId: sourceExam.parentOutlineId, questions: (sourceExam.questions || []).slice(0, 8) } : null,
        visibility: visSel.value
      })
        .then(function (res) {
          if (stepper) {
            stepper.setStep(1, 'done', res.exam.aiModel || 'AI');
            stepper.setStep(2, 'done', res.exam.questionCount + '/' + res.exam.questionCount + ' đạt');
            stepper.setStep(3, 'run', '');
          }
          return (repo ? repo.saveExam(learner.uid, res.exam) : Promise.resolve({ exam: res.exam, syncedCloud: false }))
            .then(function (savedPack) {
              return { exam: savedPack.exam, sqlExamId: res.sqlExamId, syncedCloud: savedPack.syncedCloud };
            });
        })
        .then(function (pack) {
          running = false;
          if (stepper) {
            stepper.setStep(3, 'done', pack.syncedCloud ? 'Đã lưu Firebase' : 'Đã lưu cục bộ');
            stepper.finish('· Sẵn sàng ' + pack.exam.questionCount + ' câu (' + fmtScore10(pack.exam.maxScore) + ' điểm)');
          }
          App.toast('Đã tạo đề AI mới và lưu vào Kho đề của tôi!', 'ok');
          App.clear(resultActs);
          resultActs.hidden = false;
          resultActs.appendChild(h('button', {
            type: 'button',
            class: 'btn pri',
            onclick: function () {
              if (closeModalRef) closeModalRef();
              launchCloudExam(pack.exam, { mode: 'practice', forceNew: true }).catch(function (e) { App.toast(e.message, 'err'); });
            }
          }, App.icon('play'), 'Làm đề AI ngay'));
          resultActs.appendChild(h('button', {
            type: 'button',
            class: 'btn',
            onclick: function () {
              if (closeModalRef) closeModalRef();
              if (typeof opts.onCreated === 'function') opts.onCreated(pack.exam);
              else App.go('#/materials');
            }
          }, App.icon('file'), 'Xem trong Kho đề của tôi'));
        })
        .catch(function (err) {
          running = false;
          if (stepper) {
            stepper.setStep(1, 'fail', 'Cần kiểm tra');
            stepper.fail('Chưa hoàn tất');
          }
          errBox.textContent = (err && err.message) || 'Không tạo được đề bằng AI. Hãy kiểm tra kết nối cổng /ai rồi thử lại.';
          errBox.hidden = false;
        });
    }

    closeModalRef = App.modal('AI tạo đề mới theo Ma trận', body, [
      { label: 'Đóng' },
      {
        label: 'Bắt đầu tạo đề bằng AI',
        cls: 'pri',
        onclick: function () { triggerGeneration(); }
      }
    ]);
  }

  // ---------- Hộp Thoại Chỉnh Ma Trận Của Đề Cương / Đề Thi Đã Lưu ----------
  function openMatrixEditorModal(itemDoc, kind, onSaved) {
    var CM = getMaterialsMod();
    var repo = getRepo();
    var learner = getLearner();
    var initialMat = kind === 'outline' ? itemDoc.matrix : itemDoc.matrixSnapshot;
    var editor = createMatrixEditorWidget(initialMat || CM.createDefaultThpt2025Matrix());
    var body = h('div', { class: 'col', style: { gap: '12px' } }, editor.el);

    App.modal('Chỉnh ma trận: ' + itemDoc.title, body, [
      { label: 'Hủy' },
      {
        label: 'AI tạo đề mới theo ma trận này',
        onclick: function (close) {
          var nextMat = editor.getMatrix();
          close();
          openAiGeneratorModal({
            sourceOutline: kind === 'outline' ? itemDoc : null,
            sourceExam: kind === 'exam' ? itemDoc : null,
            matrix: nextMat,
            onCreated: onSaved
          });
        }
      },
      {
        label: kind === 'outline' ? 'Lưu ma trận & Ghép đề thi' : 'Lưu cập nhật ma trận',
        cls: 'pri',
        onclick: function (close) {
          var nextMat = editor.getMatrix();
          if (kind === 'outline') {
            var updatedOutline = Object.assign({}, itemDoc, { matrix: nextMat, updatedAt: Date.now() });
            repo.saveOutline(learner.uid, updatedOutline).then(function (saved) {
              var assembled = CM.assembleExamFromOutline(saved.outline, nextMat, {
                ownerId: learner.uid,
                ownerName: learner.name
              });
              return repo.saveExam(learner.uid, assembled);
            }).then(function (savedEx) {
              close();
              App.toast('Đã lưu ma trận và ghép đề thi mới!', 'ok');
              if (typeof onSaved === 'function') onSaved(savedEx.exam);
            }).catch(function (e) { App.toast(e.message, 'err'); });
          } else {
            var updatedExam = Object.assign({}, itemDoc, {
              matrixSnapshot: nextMat,
              durationMin: nextMat.durationMin,
              updatedAt: Date.now()
            });
            if (updatedExam.sourceType === 'official_school_exam') {
              // Bản chính thức bất biến -> lưu thành bản sao cá nhân của học sinh
              updatedExam.id = 'uexam_custom_' + Date.now().toString(36);
              updatedExam.sourceType = 'uploaded_exam';
              updatedExam.title = itemDoc.title + ' (Ma trận tùy chỉnh)';
            }
            repo.saveExam(learner.uid, updatedExam).then(function (saved) {
              close();
              App.toast('Đã lưu cấu hình ma trận lên Firebase!', 'ok');
              if (typeof onSaved === 'function') onSaved(saved.exam);
            }).catch(function (e) { App.toast(e.message, 'err'); });
          }
        }
      }
    ]);
  }

  // ---------- Bảng Đối Chiếu Lịch Sử Các Lần Làm Bài & Làm Lại ----------
  function buildAttemptComparisonTable(attempts) {
    if (!attempts || !attempts.length) {
      return h('div', { class: 'small muted' }, 'Chưa có lượt nộp bài nào cho đề này.');
    }
    var chron = attempts.slice().sort(function (a, b) {
      return (a.submittedAt || a.submitted_at || a.startedAt || 0) - (b.submittedAt || b.submitted_at || b.startedAt || 0);
    });
    var tbl = h('table', { class: 't mat-history-tbl' },
      h('thead', null, h('tr', null,
        h('th', null, 'Lần thi'),
        h('th', null, 'Thời điểm nộp'),
        h('th', null, 'Điểm (thang 10)'),
        h('th', null, 'Tiến bộ'),
        h('th', null, 'Thời gian'),
        h('th', null, '')
      ))
    );
    var tb = h('tbody');
    chron.forEach(function (att, idx) {
      var s10 = att.score10 !== undefined
        ? Number(att.score10)
        : (att.max_score > 0 ? Math.round((Number(att.score) / Number(att.max_score)) * 1000) / 100 : 0);
      var prevS10 = idx > 0
        ? (chron[idx - 1].score10 !== undefined
            ? Number(chron[idx - 1].score10)
            : (chron[idx - 1].max_score > 0 ? Math.round((Number(chron[idx - 1].score) / Number(chron[idx - 1].max_score)) * 1000) / 100 : 0))
        : null;
      var diff = prevS10 !== null ? Math.round((s10 - prevS10) * 100) / 100 : null;
      var deltaNode = diff === null
        ? h('span', { class: 'muted small' }, 'Lần đầu')
        : diff > 0
          ? h('span', { class: 'mat-delta-up' }, '+' + fmtScore10(diff) + 'đ')
          : diff < 0
            ? h('span', { class: 'mat-delta-down' }, fmtScore10(diff) + 'đ')
            : h('span', { class: 'muted small' }, 'Giữ nguyên');

      var sqlAttId = att.sqlAttemptId || att.id;
      var durText = att.durationSec ? App.mmss(att.durationSec) : '–';
      tb.appendChild(h('tr', null,
        h('td', null, h('b', null, 'Lần ' + (idx + 1))),
        h('td', null, App.dt(att.submittedAt || att.submitted_at || att.createdAt)),
        h('td', null, h('b', null, fmtScore10(s10) + ' / 10')),
        h('td', null, deltaNode),
        h('td', null, durText),
        h('td', null, typeof sqlAttId === 'number' || /^\d+$/.test(String(sqlAttId))
          ? h('a', { class: 'btn sm', href: '#/result/' + sqlAttId }, 'Xem lời giải')
          : null)
      ));
    });
    tbl.appendChild(tb);
    return h('div', { class: 'tbl-wrap' }, tbl);
  }

  // ---------- Tuyến Đường Chính: #/materials ("Tải đề & Đề cương của tôi") ----------
  App.route('/materials', function (_params, query) {
    var CM = getMaterialsMod();
    var repo = getRepo();
    var learner = getLearner();

    return Promise.all([
      App.get('/api/materials/official-nguyendu').catch(function () { return null; }),
      repo ? repo.listOutlines(learner.uid).catch(function () { return []; }) : Promise.resolve([]),
      repo ? repo.listExams(learner.uid).catch(function () { return []; }) : Promise.resolve([]),
      App.get('/api/exams').catch(function () { return { exams: [] }; })
    ]).then(async function (resArr) {
      var offNd = resArr[0] && resArr[0].exam;
      var outlines = resArr[1] || [];
      var exams = resArr[2] || [];
      var sqlExams = (resArr[3] && resArr[3].exams) || [];

      if (offNd && repo) {
        try {
          await repo.syncOfficialNguyenDuExam(learner.uid, offNd);
          if (!exams.some(function (x) { return x.id === offNd.id; })) {
            exams = [offNd].concat(exams);
          }
        } catch (_) {}
      }

      var root = h('div', { class: 'mat-page stag' });
      var fbSigned = window.MTPlatform && window.MTPlatform.isFirebaseSignedIn && window.MTPlatform.isFirebaseSignedIn();

      root.appendChild(h('div', { class: 'page-head' },
        h('div', null,
          h('h1', null, 'Tải đề & Đề cương của tôi'),
          h('p', { class: 'mat-head-sub' }, 'Đăng tải đề cương kèm ma trận hoặc đề thi hoàn chỉnh, kiểm tra công thức KaTeX, lưu trữ Firebase, làm bài ngay trong phòng thi tập trung và tạo đề mới bằng AI.')
        ),
        h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } },
          h('span', { class: 'tag ' + (fbSigned ? 'ok' : '') }, fbSigned ? 'Đã đồng bộ Firebase' : 'Lưu bộ nhớ đệm trình duyệt'),
          h('a', { class: 'btn', href: '#/exams' }, App.icon('file'), 'Danh sách đề thi')
        )
      ));

      var activeTab = ['library', 'upload_outline', 'upload_exam'].indexOf(query.tab) >= 0 ? query.tab : 'library';
      var tabStage = h('div');
      var mainTabs = App.seg([
        ['library', 'Kho đề của tôi (' + (exams.length + outlines.length) + ')'],
        ['upload_outline', 'Tải Đề cương + Ma trận'],
        ['upload_exam', 'Tải Đề thi']
      ], activeTab, function (nextTab) {
        activeTab = nextTab;
        renderActiveTab();
      }, 'Chế độ quản lý đề và đề cương');

      root.appendChild(h('div', { class: 'mat-toolbar' }, mainTabs));
      root.appendChild(tabStage);

      // =====================================================================
      // TAB 1: KHO ĐỀ CỦA TÔI
      // =====================================================================
      var activeFilter = 'all';
      function renderLibraryTab() {
        App.clear(tabStage);
        var box = h('div', { class: 'col', style: { gap: '18px' } });

        var filterDefs = [
          ['all', 'Tất cả'],
          ['official_school_exam', 'Đề chính thức'],
          ['outline', 'Đề cương đã tải (' + outlines.length + ')'],
          ['uploaded_exam', 'Đề thi đã tải'],
          ['assembled_from_outline', 'Đề ghép ma trận'],
          ['ai_generated', 'Đề AI tạo mới']
        ];
        var filterRow = h('div', { class: 'mat-filters', role: 'group', 'aria-label': 'Lọc kho tài liệu' });
        filterDefs.forEach(function (fd) {
          filterRow.appendChild(h('button', {
            type: 'button',
            class: 'mat-chip',
            'aria-pressed': String(activeFilter === fd[0]),
            onclick: function () {
              activeFilter = fd[0];
              renderLibraryTab();
            }
          }, fd[1]));
        });
        box.appendChild(filterRow);

        // 1. Khu Đề thi (Chính thức + Đã tải + Ghép ma trận + AI tạo mới)
        if (activeFilter !== 'outline') {
          var filteredExams = exams.filter(function (ex) {
            return activeFilter === 'all' || ex.sourceType === activeFilter;
          });
          box.appendChild(h('div', { class: 'row sp', style: { flexWrap: 'wrap', gap: '8px' } },
            h('h2', { style: { margin: 0 } }, 'Đề thi sẵn sàng làm bài (' + filteredExams.length + ')'),
            h('div', { class: 'row', style: { gap: '8px' } },
              h('button', {
                type: 'button',
                class: 'btn sm pri',
                onclick: function () {
                  openAiGeneratorModal({
                    sourceExam: offNd || exams[0] || null,
                    onCreated: function () { App.render(); }
                  });
                }
              }, App.icon('bulb'), 'AI tạo đề mới ngay')
            )
          ));

          if (!filteredExams.length) {
            box.appendChild(h('div', { class: 'card' },
              App.empty('file', 'Chưa có đề thi thuộc nhóm này', 'Hãy tải đề thi từ máy tính, ghép đề từ đề cương hoặc dùng AI tạo đề mới.',
                h('button', {
                  type: 'button',
                  class: 'btn pri',
                  onclick: function () { activeTab = 'upload_exam'; renderActiveTab(); }
                }, App.icon('plus'), 'Tải Đề thi lên'))
            ));
          } else {
            var examGrid = h('div', { class: 'mat-cards' });
            filteredExams.forEach(function (ex) {
              var isOfficial = ex.sourceType === 'official_school_exam';
              var matchSql = sqlExams.find(function (se) { return se.cloudExamId === ex.id || se.name === ex.title; });
              var sqlAttempts = (matchSql && matchSql.attempts) ? matchSql.attempts.filter(function (a) { return a.status !== 'in_progress'; }) : [];
              var bestScore = sqlAttempts.length
                ? Math.max.apply(null, sqlAttempts.map(function (a) { return a.max_score > 0 ? (a.score / a.max_score) * 10 : 0; }))
                : null;

              var historySlot = h('div', { hidden: true, style: { marginTop: '8px' } });
              var card = h('article', { class: 'mat-item-card' + (isOfficial ? ' is-official' : '') },
                h('div', { class: 'mat-item-top' },
                  h('span', { class: 'tag ' + (isOfficial ? 'ok' : ex.sourceType === 'ai_generated' ? 'warn' : '') }, SOURCE_LABELS[ex.sourceType] || 'Đề thi'),
                  h('span', { class: 'tag' }, ex.visibility === 'public' ? 'Công khai' : 'Cá nhân')
                ),
                h('h3', { class: 'mat-item-title' }, ex.title),
                h('div', { class: 'mat-meta-row' },
                  h('span', null, (ex.questionCount || (ex.questions && ex.questions.length) || 0) + ' câu'),
                  h('span', null, '· ' + (ex.durationMin || 90) + ' phút'),
                  h('span', null, '· Thang ' + fmtScore10(ex.maxScore || 10) + ' điểm'),
                  bestScore !== null ? h('span', null, '· Cao nhất: ' + fmtScore10(bestScore) + '/10 (' + sqlAttempts.length + ' lần)') : null
                ),
                h('div', { class: 'mat-quick-acts' },
                  h('button', {
                    type: 'button',
                    class: 'btn sm pri',
                    onclick: function (ev) {
                      App.btnBusy(ev.currentTarget, function () {
                        return launchCloudExam(ex, { mode: 'practice', forceNew: false });
                      }).catch(function (e) { App.toast(e.message, 'err'); });
                    }
                  }, App.icon('play'), 'Làm bài ngay'),
                  h('button', {
                    type: 'button',
                    class: 'btn sm',
                    onclick: function (ev) {
                      App.btnBusy(ev.currentTarget, function () {
                        return launchCloudExam(ex, { mode: 'practice', forceNew: true });
                      }).catch(function (e) { App.toast(e.message, 'err'); });
                    }
                  }, App.icon('refresh'), 'Làm lại'),
                  h('button', {
                    type: 'button',
                    class: 'btn sm',
                    onclick: function () {
                      openMatrixEditorModal(ex, 'exam', function () { App.render(); });
                    }
                  }, App.icon('blueprint'), 'Chỉnh ma trận'),
                  h('button', {
                    type: 'button',
                    class: 'btn sm',
                    onclick: function () {
                      openAiGeneratorModal({
                        sourceExam: ex,
                        matrix: ex.matrixSnapshot,
                        onCreated: function () { App.render(); }
                      });
                    }
                  }, App.icon('bulb'), 'AI tạo đề mới'),
                  h('button', {
                    type: 'button',
                    class: 'btn sm',
                    onclick: function () {
                      if (!historySlot.hidden) { historySlot.hidden = true; return; }
                      historySlot.hidden = false;
                      App.clear(historySlot).appendChild(h('div', { class: 'small muted' }, 'Đang tải lịch sử làm bài…'));
                      (repo ? repo.listAttemptsForExam(learner.uid, ex.id) : Promise.resolve([])).then(function (cloudAtts) {
                        var combined = cloudAtts.length ? cloudAtts : sqlAttempts;
                        App.clear(historySlot).appendChild(buildAttemptComparisonTable(combined));
                      });
                    }
                  }, App.icon('chart'), 'Lịch sử'),
                  !isOfficial && ex.ownerId === learner.uid
                    ? h('button', {
                        type: 'button',
                        class: 'btn sm',
                        'aria-label': 'Xóa đề thi',
                        onclick: function () {
                          App.modal('Xóa đề thi?', h('p', null, 'Bạn có chắc muốn xóa "' + ex.title + '" khỏi Kho đề Firebase?'), [
                            { label: 'Hủy' },
                            {
                              label: 'Xóa đề',
                              cls: 'bad',
                              onclick: function (close) {
                                repo.deleteExam(learner.uid, ex.id).then(function () {
                                  close();
                                  App.toast('Đã xóa đề thi.', 'ok');
                                  App.render();
                                });
                              }
                            }
                          ]);
                        }
                      }, App.icon('x'))
                    : null
                ),
                historySlot
              );
              examGrid.appendChild(card);
            });
            box.appendChild(examGrid);
          }
        }

        // 2. Khu Đề cương & Ngân hàng câu hỏi đã tải
        if (activeFilter === 'all' || activeFilter === 'outline') {
          box.appendChild(h('div', { class: 'row sp', style: { marginTop: '8px', flexWrap: 'wrap', gap: '8px' } },
            h('h2', { style: { margin: 0 } }, 'Đề cương & Ma trận đã tải (' + outlines.length + ')'),
            h('button', {
              type: 'button',
              class: 'btn sm',
              onclick: function () { activeTab = 'upload_outline'; renderActiveTab(); }
            }, App.icon('plus'), 'Đăng tải Đề cương mới')
          ));

          if (!outlines.length) {
            box.appendChild(h('div', { class: 'card' },
              App.empty('book', 'Bạn chưa đăng tải đề cương nào', 'Tải tệp .pdf, .docx, .txt, ảnh hoặc dán câu hỏi LaTeX kèm ma trận để tự động ghép đề thi và tạo đề mới bằng AI.',
                h('button', {
                  type: 'button',
                  class: 'btn pri',
                  onclick: function () { activeTab = 'upload_outline'; renderActiveTab(); }
                }, App.icon('plus'), 'Tải Đề cương đầu tiên'))
            ));
          } else {
            var outGrid = h('div', { class: 'mat-cards' });
            outlines.forEach(function (outDoc) {
              var mSum = CM.computeMatrixSummary(outDoc.matrix || CM.createDefaultThpt2025Matrix());
              outGrid.appendChild(h('article', { class: 'mat-item-card' },
                h('div', { class: 'mat-item-top' },
                  h('span', { class: 'tag ok' }, 'Đề cương · Lớp ' + (outDoc.grade || 12)),
                  h('span', { class: 'tag' }, outDoc.visibility === 'public' ? 'Công khai' : 'Cá nhân')
                ),
                h('h3', { class: 'mat-item-title' }, outDoc.title),
                h('div', { class: 'mat-meta-row' },
                  h('span', null, 'Ngân hàng: ' + (outDoc.questionCount || (outDoc.questions && outDoc.questions.length) || 0) + ' câu'),
                  h('span', null, '· Ma trận: ' + mSum.totalQuestions + ' câu / ' + fmtScore10(mSum.totalPoints) + 'đ / ' + mSum.durationMin + ' phút')
                ),
                h('div', { class: 'mat-quick-acts' },
                  h('button', {
                    type: 'button',
                    class: 'btn sm pri',
                    onclick: function (ev) {
                      App.btnBusy(ev.currentTarget, function () {
                        var assembled = CM.assembleExamFromOutline(outDoc, outDoc.matrix, {
                          ownerId: learner.uid,
                          ownerName: learner.name
                        });
                        return repo.saveExam(learner.uid, assembled).then(function (saved) {
                          return launchCloudExam(saved.exam, { mode: 'practice', forceNew: true });
                        });
                      }).catch(function (e) { App.toast(e.message, 'err'); });
                    }
                  }, App.icon('play'), 'Làm bài ngay (Ghép theo ma trận)'),
                  h('button', {
                    type: 'button',
                    class: 'btn sm',
                    onclick: function (ev) {
                      App.btnBusy(ev.currentTarget, function () {
                        var allExam = CM.createExamDocument({
                          ownerId: learner.uid,
                          ownerName: learner.name,
                          title: 'Luyện toàn bộ: ' + outDoc.title,
                          grade: outDoc.grade || 12,
                          durationMin: Math.max(30, (outDoc.questions || []).length * 3),
                          sourceType: 'assembled_from_outline',
                          parentOutlineId: outDoc.id,
                          questions: outDoc.questions || []
                        });
                        return launchCloudExam(allExam, { mode: 'practice', forceNew: true });
                      }).catch(function (e) { App.toast(e.message, 'err'); });
                    }
                  }, App.icon('list'), 'Luyện toàn bộ đề cương'),
                  h('button', {
                    type: 'button',
                    class: 'btn sm',
                    onclick: function () {
                      openMatrixEditorModal(outDoc, 'outline', function () { App.render(); });
                    }
                  }, App.icon('blueprint'), 'Chỉnh ma trận'),
                  h('button', {
                    type: 'button',
                    class: 'btn sm',
                    onclick: function () {
                      openAiGeneratorModal({
                        sourceOutline: outDoc,
                        matrix: outDoc.matrix,
                        onCreated: function () { App.render(); }
                      });
                    }
                  }, App.icon('bulb'), 'AI tạo đề mới'),
                  outDoc.ownerId === learner.uid
                    ? h('button', {
                        type: 'button',
                        class: 'btn sm',
                        'aria-label': 'Xóa đề cương',
                        onclick: function () {
                          repo.deleteOutline(learner.uid, outDoc.id).then(function () {
                            App.toast('Đã xóa đề cương.', 'ok');
                            App.render();
                          });
                        }
                      }, App.icon('x'))
                    : null
                )
              ));
            });
            box.appendChild(outGrid);
          }
        }

        tabStage.appendChild(box);
      }

      // =====================================================================
      // TAB 2 & TAB 3: TẢI ĐỀ CƯƠNG (FLOW A) HOẶC TẢI ĐỀ THI (FLOW B)
      // =====================================================================
      function renderUploadFlow(flowKind) {
        App.clear(tabStage);
        var isOutline = flowKind === 'outline';
        var sourceFilename = '';
        var box = h('div', { class: 'col', style: { gap: '16px' } });

        var titleInp = h('input', {
          type: 'text',
          placeholder: isOutline ? 'Ví dụ: Đề cương Giữa kì 1 Toán 12 Chương Đạo hàm' : 'Ví dụ: Đề thi thử Lần 1 Trường THPT Chuyên…',
          maxlength: 140
        });
        var gradeSel = h('select', null,
          [12, 11, 10, 9].map(function (g) { return h('option', { value: g }, 'Toán Lớp ' + g); })
        );
        var visSel = h('select', null,
          h('option', { value: 'private' }, 'Cá nhân (chỉ mình tôi)'),
          h('option', { value: 'public' }, 'Chia sẻ công khai')
        );
        var durInp = h('input', { type: 'number', min: 5, max: 240, value: 90 });

        var rawTa = h('textarea', {
          class: 'mat-paste-area',
          placeholder: 'Dán nội dung câu hỏi vào đây (hỗ trợ LaTeX $...$, đánh dấu *A. cho đáp án đúng hoặc kèm mục "BẢNG ĐÁP ÁN" và "Lời giải:" ở cuối)…'
        });

        var dz = window.LucianUI && window.LucianUI.dropzone032
          ? window.LucianUI.dropzone032({
              titlePrefix: isOutline ? 'Kéo thả tệp Đề cương vào đây hoặc ' : 'Kéo thả tệp Đề thi vào đây hoặc ',
              titleAction: 'chọn tệp từ máy',
              subtitle: 'Hỗ trợ .pdf, .docx, .txt, .json hoặc ảnh chụp (.png, .jpg) · tối đa 15 MB',
              onFile: function (file) {
                return CM.readUploadedFileInBrowser(file, App).then(function (extracted) {
                  sourceFilename = extracted.filename;
                  rawTa.value = extracted.text;
                  if (!titleInp.value.trim()) {
                    titleInp.value = file.name.replace(/\.[^.]+$/, '');
                  }
                  runParseAndPreview();
                  return 'Đã trích xuất văn bản';
                });
              }
            })
          : null;

        var loadSampleBtn = h('button', {
          type: 'button',
          class: 'btn sm',
          onclick: function () {
            rawTa.value = SAMPLE_OUTLINE_TEXT;
            if (!titleInp.value.trim()) {
              titleInp.value = isOutline ? 'Đề cương mẫu Chương I Toán 12 (Ứng dụng đạo hàm)' : 'Đề kiểm tra mẫu Chương I Toán 12 (45 phút)';
            }
            durInp.value = 45;
            runParseAndPreview();
            App.toast('Đã nạp nội dung mẫu chuẩn THPT 2025!', 'ok');
          }
        }, App.icon('flask'), isOutline ? 'Nạp mẫu Đề cương Toán 12' : 'Nạp mẫu Đề thi chuẩn 2025');

        var step1Card = h('section', { class: 'card col', style: { gap: '12px' } },
          h('div', { class: 'row sp', style: { flexWrap: 'wrap', gap: '8px' } },
            h('h2', { style: { margin: 0 } }, isOutline ? 'Bước 1 · Tải tệp hoặc dán câu hỏi Đề cương' : 'Bước 1 · Tải tệp hoặc dán Đề thi hoàn chỉnh'),
            loadSampleBtn
          ),
          h('div', { class: 'grid ' + (isOutline ? 'g3' : 'g4') },
            App.field(isOutline ? 'Tên đề cương' : 'Tên đề thi', titleInp),
            App.field('Khối lớp', gradeSel),
            !isOutline ? App.field('Thời gian (phút)', durInp) : null,
            App.field('Quyền hiển thị', visSel)
          ),
          h('div', { class: 'mat-upload-grid' },
            dz ? dz.el : h('div'),
            App.field('Hoặc dán trực tiếp câu hỏi / công thức LaTeX ($...$)', rawTa)
          )
        );
        box.appendChild(step1Card);

        // Bước 2 (Dành cho Flow A — Đề cương): Kèm ma trận HOẶC Tự cài ma trận
        var matrixEditor = createMatrixEditorWidget(CM.createDefaultThpt2025Matrix());
        if (isOutline) {
          var matrixMode = 'custom';
          var matrixPasteTa = h('textarea', {
            rows: 4,
            placeholder: 'Dán bảng ma trận theo dạng: Chuyên đề | Phần I/II/III | NB | TH | VD | VDC | Điểm/câu\nVí dụ:\nỨng dụng đạo hàm | Phần I | 4 | 2 | 0 | 0 | 0.25'
          });
          var matrixFileInp = h('input', { type: 'file', accept: '.txt,.md,.csv,.tsv,.json,.docx', style: { display: 'none' } });
          matrixFileInp.addEventListener('change', function () {
            var f = matrixFileInp.files && matrixFileInp.files[0];
            if (!f) return;
            CM.readUploadedFileInBrowser(f, App).then(function (ext) {
              matrixPasteTa.value = ext.text;
              var parsedMat = CM.parseMatrixFromText(ext.text);
              matrixEditor.setMatrix(parsedMat);
              App.toast('Đã đọc tệp ma trận đính kèm vào bảng cấu hình!', 'ok');
            }).catch(function (e) { App.toast(e.message, 'err'); });
            matrixFileInp.value = '';
          });

          var attachBox = h('div', { class: 'col', style: { gap: '10px' }, hidden: true },
            h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } },
              h('button', { type: 'button', class: 'btn sm', onclick: function () { matrixFileInp.click(); } }, App.icon('clip'), 'Chọn tệp ma trận (.docx/.csv/.txt/.json)'),
              h('button', {
                type: 'button',
                class: 'btn sm',
                onclick: function () {
                  matrixPasteTa.value = SAMPLE_MATRIX_TABLE;
                  matrixEditor.setMatrix(CM.parseMatrixFromText(SAMPLE_MATRIX_TABLE));
                  App.toast('Đã nạp bảng ma trận mẫu vào trình chỉnh sửa!', 'ok');
                }
              }, 'Dán mẫu bảng ma trận'),
              h('button', {
                type: 'button',
                class: 'btn sm pri',
                onclick: function () {
                  try {
                    var pm = CM.parseMatrixFromText(matrixPasteTa.value);
                    matrixEditor.setMatrix(pm);
                    App.toast('Đã chuyển bảng ma trận thành các dòng cấu hình!', 'ok');
                  } catch (e) { App.toast(e.message, 'err'); }
                }
              }, App.icon('check'), 'Phân tích ma trận vào bảng'),
              matrixFileInp
            ),
            matrixPasteTa
          );

          var matModeSeg = App.seg([
            ['custom', 'Tự cài ma trận trực quan'],
            ['attached', 'Kèm ma trận (tải tệp / dán bảng)']
          ], matrixMode, function (m) {
            matrixMode = m;
            attachBox.hidden = m !== 'attached';
          }, 'Cách thiết lập ma trận');

          box.appendChild(h('section', { class: 'card col', style: { gap: '12px' } },
            h('div', { class: 'row sp', style: { flexWrap: 'wrap', gap: '8px' } },
              h('h2', { style: { margin: 0 } }, 'Bước 2 · Thiết lập Ma trận đặc tả đề thi'),
              matModeSeg
            ),
            attachBox,
            matrixEditor.el
          ));
        }

        // Bước Xem trước KaTeX, chỉnh sửa & Lưu lên Firebase
        var reviewSection = h('section', { class: 'card col', style: { gap: '14px' }, hidden: true });
        var reviewWidget = null;

        function runParseAndPreview() {
          try {
            var parsed = CM.parseExamOrOutlineText(rawTa.value, {
              defaultGrade: Number(gradeSel.value) || 12,
              fallbackTitle: titleInp.value.trim() || (isOutline ? 'Đề cương Toán tải lên' : 'Đề thi Toán tải lên')
            });
            if (!titleInp.value.trim()) titleInp.value = parsed.title;
            if (!isOutline && parsed.durationMin) durInp.value = parsed.durationMin;
            if (isOutline && parsed.questions.length) {
              // Nếu người dùng chưa sửa ma trận thủ công thì gợi ý đồng bộ
            }

            App.clear(reviewSection);
            reviewSection.hidden = false;
            reviewSection.appendChild(h('div', { class: 'row sp', style: { flexWrap: 'wrap', gap: '8px' } },
              h('h2', { style: { margin: 0 } }, (isOutline ? 'Bước 3' : 'Bước 2') + ' · Xem trước công thức KaTeX, Chỉnh sửa & Lưu Firebase'),
              isOutline
                ? h('button', {
                    type: 'button',
                    class: 'btn sm',
                    onclick: function () {
                      if (!reviewWidget) return;
                      var derived = CM.deriveMatrixFromQuestions(reviewWidget.getQuestions(), titleInp.value.trim(), matrixEditor.getMatrix().durationMin);
                      matrixEditor.setMatrix(derived);
                      App.toast('Đã đồng bộ số câu trong Ma trận khớp với các câu vừa phân tích!', 'ok');
                    }
                  }, App.icon('refresh'), 'Đồng bộ Ma trận theo danh sách câu hỏi')
                : null
            ));

            var saveBar = h('div', { class: 'row', style: { gap: '10px', flexWrap: 'wrap' } });
            var saveOnlyBtn = h('button', {
              type: 'button',
              class: 'btn lg',
              onclick: function () { persistDocument(false, saveOnlyBtn); }
            }, App.icon('check'), isOutline ? 'Lưu Đề cương lên Firebase' : 'Lưu Đề thi lên Firebase');

            var saveAndPlayBtn = h('button', {
              type: 'button',
              class: 'btn pri lg',
              onclick: function () { persistDocument(true, saveAndPlayBtn); }
            }, App.icon('play'), isOutline ? 'Lưu & Ghép đề làm ngay' : 'Lưu & Vào làm bài ngay');

            reviewWidget = createQuestionPoolReviewWidget(parsed.questions, Number(gradeSel.value) || 12, function (_qs, check) {
              saveOnlyBtn.disabled = !check.ok;
              saveAndPlayBtn.disabled = !check.ok;
            });

            reviewSection.appendChild(reviewWidget.el);
            saveBar.appendChild(saveAndPlayBtn);
            saveBar.appendChild(saveOnlyBtn);
            reviewSection.appendChild(saveBar);
          } catch (err) {
            App.toast(err.message || 'Không phân tích được nội dung.', 'err');
          }
        }

        function persistDocument(launchAfter, btnEl) {
          if (!reviewWidget) return;
          var qs = reviewWidget.getQuestions();
          var check = CM.validateQuestionPool(qs);
          if (!check.ok) {
            App.toast(check.errors[0], 'err');
            return;
          }
          App.btnBusy(btnEl, function () {
            if (isOutline) {
              var mat = matrixEditor.getMatrix();
              return repo.saveOutline(learner.uid, {
                ownerName: learner.name,
                title: titleInp.value.trim() || 'Đề cương của tôi',
                grade: Number(gradeSel.value) || 12,
                sourceFilename: sourceFilename,
                visibility: visSel.value,
                matrix: mat,
                questions: qs
              }).then(function (savedOut) {
                App.toast('Đã lưu Đề cương & Ma trận vào Firebase!', 'ok');
                if (!launchAfter) {
                  App.render();
                  return;
                }
                var assembled = CM.assembleExamFromOutline(savedOut.outline, mat, {
                  ownerId: learner.uid,
                  ownerName: learner.name
                });
                return repo.saveExam(learner.uid, assembled).then(function (savedEx) {
                  return launchCloudExam(savedEx.exam, { mode: 'practice', forceNew: true });
                });
              });
            } else {
              var durVal = Math.max(5, Math.min(240, Number(durInp.value) || 90));
              var derivedMat = CM.deriveMatrixFromQuestions(qs, titleInp.value.trim(), durVal);
              return repo.saveExam(learner.uid, {
                ownerName: learner.name,
                title: titleInp.value.trim() || 'Đề thi tải lên',
                grade: Number(gradeSel.value) || 12,
                durationMin: durVal,
                sourceType: 'uploaded_exam',
                matrixSnapshot: derivedMat,
                visibility: visSel.value,
                questions: qs
              }).then(function (savedEx) {
                App.toast('Đã lưu Đề thi vào Kho đề Firebase!', 'ok');
                if (!launchAfter) {
                  App.render();
                  return;
                }
                return launchCloudExam(savedEx.exam, { mode: 'practice', forceNew: true });
              });
            }
          }).catch(function (err) {
            App.toast(err.message || 'Không lưu được tài liệu.', 'err');
          });
        }

        var parseBtn = h('button', {
          type: 'button',
          class: 'btn pri lg',
          onclick: runParseAndPreview
        }, App.icon('eye'), isOutline ? 'Phân tích Đề cương & Xem trước KaTeX' : 'Phân tích Đề thi & Xem trước KaTeX');

        box.appendChild(h('div', { class: 'row' }, parseBtn));
        box.appendChild(reviewSection);
        tabStage.appendChild(box);
      }

      function renderActiveTab() {
        if (activeTab === 'upload_outline') renderUploadFlow('outline');
        else if (activeTab === 'upload_exam') renderUploadFlow('exam');
        else renderLibraryTab();
      }

      renderActiveTab();
      return root;
    });
  }, { auth: true });

  window.MTMaterialsUI = {
    launchCloudExam: launchCloudExam,
    openAiGeneratorModal: openAiGeneratorModal,
    openMatrixEditorModal: openMatrixEditorModal,
    buildAttemptComparisonTable: buildAttemptComparisonTable
  };
})();
