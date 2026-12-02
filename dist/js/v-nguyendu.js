/*
 * Mục "LUYỆN THI GIỮA KÌ 1 TRƯỜNG THPT NGUYỄN DU" trong phần Đề thi (#/exams/nguyen-du).
 *  1) Tạo đề mới đúng ma trận mặc định (12 TN + 2 Đ/S + 4 TLN + 3 tự luận = 10 điểm), mỗi lần ra đề khác nhau.
 *  2) Người dùng tải đề cương + ma trận (.docx / .pdf / .txt / .json) → web đọc, đề xuất bộ sinh cho từng câu → người dùng chỉnh → tạo đề.
 *  3) Quản trị: dùng AI tạo thêm bài toán thực tế bám đề cương (chờ duyệt; câu đã duyệt tự chèn vào đề).
 */
(function () {
  'use strict';
  var h = App.h;
  var SPEC = window.MT_ND_SPEC;
  var LV = { 1: 'Biết', 2: 'Hiểu', 3: 'Vận dụng', 4: 'Vận dụng cao' };
  var TYPE_NAME = { mcq: 'Trắc nghiệm', tf: 'Đúng/Sai', short: 'Trả lời ngắn', essay: 'Tự luận' };

  // ---------------- lưu trữ cục bộ theo tài khoản ----------------
  function uid() { var u = App.state.user; return (u && (u.uid || u.id)) || 'anon'; }
  function loadJ(k, d) { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (_) { return d; } }
  function saveJ(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { App.toast('Bộ nhớ trình duyệt đã đầy.', 'err'); } }
  var keySpecs = function () { return 'mt_nd_specs_' + uid(); }, keySyl = function () { return 'mt_nd_syl_' + uid(); };

  // ---------------- đọc tệp: txt/json/docx/pdf ----------------
  function inflateRaw(u8) {
    if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('Trình duyệt chưa hỗ trợ giải nén .docx; hãy dán nội dung vào ô văn bản hoặc dùng Chrome/Edge/Safari mới.'));
    var ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(); w.write(u8); w.close();
    return new Response(ds.readable).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function readDocx(buf) {
    var u8 = new Uint8Array(buf), dv = new DataView(buf), i = u8.length - 22;
    while (i >= 0 && dv.getUint32(i, true) !== 0x06054b50) i--;
    if (i < 0) return Promise.reject(new Error('Tệp .docx không hợp lệ.'));
    var n = dv.getUint16(i + 10, true), off = dv.getUint32(i + 16, true), found = null;
    for (var k = 0; k < n; k++) {
      var nl = dv.getUint16(off + 28, true), el = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true);
      var name = new TextDecoder().decode(u8.subarray(off + 46, off + 46 + nl));
      if (name === 'word/document.xml') found = { m: dv.getUint16(off + 10, true), cs: dv.getUint32(off + 20, true), lo: dv.getUint32(off + 42, true) };
      off += 46 + nl + el + cl;
    }
    if (!found) return Promise.reject(new Error('Không tìm thấy nội dung trong tệp .docx.'));
    var lnl = dv.getUint16(found.lo + 26, true), lel = dv.getUint16(found.lo + 28, true), ds = found.lo + 30 + lnl + lel, data = u8.subarray(ds, ds + found.cs);
    var p = found.m === 0 ? Promise.resolve(data) : inflateRaw(data);
    return p.then(function (xml) {
      var s = new TextDecoder().decode(xml);
      s = s.replace(/<w:tab\/>/g, ' ').replace(/<\/w:p>/g, '\n').replace(/<\/w:tc>/g, ' | ').replace(/<w:br[^>]*\/>/g, '\n').replace(/<m:t[^>]*>([^<]*)<\/m:t>/g, ' $1 ').replace(/<[^>]+>/g, '');
      return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n');
    });
  }
  var pdfP = null;
  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfP) return pdfP;
    pdfP = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      s.onload = function () { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'; res(window.pdfjsLib); };
      s.onerror = function () { pdfP = null; rej(new Error('Không tải được bộ đọc PDF (cần mạng). Hãy dán nội dung vào ô văn bản hoặc dùng tệp .docx.')); };
      document.head.appendChild(s);
    });
    return pdfP;
  }
  function readPdf(buf) {
    return loadPdfJs().then(function (lib) { return lib.getDocument({ data: buf }).promise; }).then(function (doc) {
      var out = [], chain = Promise.resolve();
      for (var p = 1; p <= doc.numPages; p++) (function (pn) {
        chain = chain.then(function () { return doc.getPage(pn); }).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
          var lines = [], y = null, cur = '';
          tc.items.forEach(function (it) { var yy = Math.round(it.transform[5]); if (y !== null && Math.abs(yy - y) > 3) { lines.push(cur); cur = ''; } y = yy; cur += (cur ? ' ' : '') + it.str; });
          lines.push(cur); out.push(lines.join('\n'));
        });
      })(p);
      return chain.then(function () { return out.join('\n'); });
    });
  }
  function readFile(f) {
    if (f.size > 15 * 1024 * 1024) return Promise.reject(new Error('Tệp quá lớn (tối đa 15 MB).'));
    var ext = (f.name.split('.').pop() || '').toLowerCase();
    if (ext === 'txt' || ext === 'md' || ext === 'json' || ext === 'csv') return f.text();
    if (ext === 'docx') return f.arrayBuffer().then(readDocx);
    if (ext === 'pdf') return f.arrayBuffer().then(readPdf);
    return Promise.reject(new Error('Định dạng .' + ext + ' chưa được hỗ trợ. Hãy dùng .docx, .pdf, .txt hoặc .json (.doc cũ: lưu lại thành .docx).'));
  }

  // ---------------- nhận diện dạng toán ----------------
  var RULES = [
    ['mcq', /đơn điệu.*(f\s*x?\s*['′]|['′]\s*\(\s*x?\s*\)?\s*f)|(f\s*x?\s*['′]|['′]\s*\(\s*\)?\s*f\s*x).*đơn điệu|đạo hàm.*đơn điệu/i, 'nd.mono_fprime'],
    ['mcq', /bảng xét dấu/i, 'nd.sign_table'],
    ['mcq', /số đường tiệm cận/i, 'nd.asym_count'],
    ['mcq', /tiệm cận (đứng|ngang)|tcđ|tcn/i, 'nd.asym_frac'],
    ['mcq', /đồng biến|nghịch biến|đơn điệu/i, 'nd.mono_read'],
    ['mcq', /cực đại|cực tiểu|điểm cđ|\bcđ\b|\bct\b/i, 'nd.extrema_read'],
    ['mcq', /nhận dạng/i, 'nd.recog_cubic'],
    ['mcq', /tâm đối xứng/i, 'nd.sym_center'],
    ['mcq', /giao điểm|trục tung|trục hoành/i, 'nd.intercepts'],
    ['mcq', /(lớn nhất|nhỏ nhất|gtln|gtnn).*(đồ thị)|(đồ thị).*(lớn nhất|nhỏ nhất)/i, 'nd.maxmin_graph'],
    ['mcq', /lớn nhất|nhỏ nhất|gtln|gtnn/i, 'g12.max_min'],
    ['mcq', /vận tốc|chuyển động/i, 'nd.velocity'],
    ['tf', /bảng biến thiên|bbt/i, 'nd.tf_bbt'], ['tf', /đồ thị/i, 'nd.tf_graph'],
    ['short', /tiệm cận xiên/i, 'nd.short_slant'], ['short', /xác định các hệ số|hệ số.*hàm số/i, 'nd.short_hyper'], ['short', /vận tốc|chuyển động/i, 'nd.short_motion'], ['short', /biểu thức|cực trị|điểm cực/i, 'nd.short_cubic_expr'],
    ['essay', /tối ưu\s*ho[áa]\s*đơn giản/i, 'nd.essay_opt_simple'], ['essay', /tối ưu|thực tiễn|thực tế/i, 'nd.essay_opt'], ['essay', /cực trị|phân thức|dx\s*\+?\s*e/i, 'nd.essay_extrema_frac'],
  ];
  var DEFAULT_KEY = { mcq: 'nd.mono_read', tf: 'nd.tf_bbt', short: 'nd.short_cubic_expr', essay: 'nd.essay_extrema_frac' };
  function guessKey(topic, type) { for (var i = 0; i < RULES.length; i++) if (RULES[i][0] === type && RULES[i][1].test(topic)) return RULES[i][2]; return DEFAULT_KEY[type]; }
  function guessLevel(topic, type) {
    if (type === 'tf') return 3;
    if (/tối ưu|thực tiễn|vận dụng|chuyển động.*lớn nhất/i.test(topic)) return 3;
    if (type === 'mcq' && /nhận biết|xác định|nhận dạng|giao điểm|tâm đối xứng|đọc|cực đại|cực tiểu|đồng biến|nghịch biến|tiệm cận (đứng|ngang)/i.test(topic) && !/số đường|f\s*x?\s*['′]/i.test(topic)) return 1;
    return 2;
  }

  // ---------------- phân tích ma trận từ văn bản ----------------
  var HEADWORDS = /(Câu hỏi\s+Chủ đề|Năng lực toán học|NL tư duy và lập luận toán học|NL giải quyết vấn đề toán học|NL mô hình hoá toán học|Tư duy và lập luận toán\s*học \(TD\)|Giải quyết vấn đề toán\s*học \(GQ\)|Mô hình hóa toán học \(MH\)|Cấp độ tư duy|(?:Biết\s+Hiểu\s+Vận\s*dụng\s*)+|MA TRẬN ĐẶC TẢ[^\n]*|Môn Toán[^\n]*)/g;

  var STARTERS = /(Nhận biết được|Nhận biết|Nhận dạng|Xác định được|Xác định|Tìm được|Tìm|Dựa vào|Giải bài|Giải|Tính|Vận dụng|Xét|Đọc)(?=\s)/g;
  var CONNECT = /(?:\b(?:và|hoặc|của|là|khi|để|có|các|cho|được|dựa|theo|trên|với|ở|qua|thông|số|giá trị|điểm|hàm|tâm))\s*$/i;
  /** PDF thường xen nhãn "Câu N" vào GIỮA ô nên văn bản của một câu nằm cả hai phía nhãn. Bỏ nhãn đi rồi tách lại theo câu mục tiêu (n câu). */
  function splitTopics(body, n) {
    var t = body.replace(/(?:^|\n)\s*Câu\s*\d+\s*[:.]?\s*(?!hỏi)/gi, '\n').replace(HEADWORDS, ' ');
    var codes = (t.match(/\b(?:TD|GQ|MH)\s?\d\.\d\b/g) || []).map(function (x) { return x.replace(/\s/g, ''); });
    t = t.replace(/\b(?:TD|GQ|MH)\s?\d\.\d\b/g, ' ').replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim();
    var cuts = [], m; STARTERS.lastIndex = 0;
    while ((m = STARTERS.exec(t))) { var before = t.slice(0, m.index).trimEnd(); var strong = before === '' || /[.;]$/.test(before); if (strong || !CONNECT.test(before)) cuts.push({ at: m.index, strong: strong }); }
    if (!cuts.length || cuts[0].at !== 0) cuts.unshift({ at: 0, strong: true });
    if (cuts.length < n) return null;
    while (cuts.length > n) { var k = -1; for (var i = cuts.length - 1; i > 0; i--) if (!cuts[i].strong) { k = i; break; } if (k < 0) k = cuts.length - 1; cuts.splice(k, 1); }
    var segs = cuts.map(function (c, i) { return t.slice(c.at, i + 1 < cuts.length ? cuts[i + 1].at : t.length).replace(/^[\s:.\-–]+/, '').trim(); });
    return segs.every(function (x) { return x.length >= 8; }) ? { topics: segs, codes: codes.length === n ? codes : null } : null;
  }
  function parseMatrix(text) {
    text = String(text || '').replace(/\r/g, '');
    var jsonTry = null; try { jsonTry = JSON.parse(text); } catch (_) {}
    if (jsonTry && jsonTry.sections) return normalizeSpec(jsonTry);
    var chunks = text.split(/\n(?=\s*Ph[ầa]n\s+(?:IV|III|II|I)\b)/i).filter(function (c) { return /^\s*Ph[ầa]n\s+(IV|III|II|I)\b/i.test(c); });
    var sections = [];
    chunks.forEach(function (c) {
      var head = c.split('\n')[0], type = /tự luận/i.test(head) ? 'essay' : /trả lời ngắn/i.test(head) ? 'short' : /đúng.{0,8}sai/i.test(head) ? 'tf' : 'mcq';
      var pm = /\((\d+(?:[.,]\d+)?)\s*điểm\)/i.exec(head), pts = pm ? Number(pm[1].replace(',', '.')) : null;
      var body = c.slice(head.length), parts = body.split(/(?:^|\n)\s*Câu\s*(\d+)\s*[:.]?\s*/i), items = [];
      var nums = []; for (var q = 1; q < parts.length; q += 2) if (nums.indexOf(Number(parts[q])) < 0) nums.push(Number(parts[q]));
      var sp2 = (type !== 'tf' && nums.length >= 2) ? splitTopics(body, nums.length) : null;
      if (sp2) { sp2.topics.forEach(function (tp, ix) { items.push({ no: nums[ix], topic: tp.slice(0, 170), level: guessLevel(tp, type), comp: sp2.codes ? sp2.codes[ix] : '', keys: [guessKey(tp, type)], rw: /vận tốc|chuyển động|tối ưu|thực tiễn/i.test(tp) && (type === 'mcq' || type === 'short') }); }); parts = []; }
      for (var i = 1; i < parts.length; i += 2) {
        var raw = parts[i + 1] || '', no = Number(parts[i]);
        var comps = (raw.match(/\b(?:TD|GQ|MH)\s?\d\.\d\b/g) || []).map(function (x) { return x.replace(/\s/g, ''); });
        var topic = raw.replace(HEADWORDS, ' ').replace(/\b(?:TD|GQ|MH)\s?\d\.\d\b/g, ' ').replace(/(^|\s)[a-d](?=\s|$)/g, ' ').replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').replace(/^[\s:.\-–]+/, '').trim().slice(0, 170);
        if (topic.length < 6) continue;
        if (items.some(function (x) { return x.no === no; })) continue;
        items.push({ no: no, topic: topic, level: guessLevel(topic, type), comp: comps.filter(function (x, k) { return comps.indexOf(x) === k; }).join(' · '), keys: [guessKey(topic, type)], rw: /vận tốc|chuyển động|tối ưu|thực tiễn/i.test(topic) && (type === 'mcq' || type === 'short') });
      }
      if (items.length) sections.push({ type: type, title: head.trim().slice(0, 100), pointEach: pts ? Math.round(pts / items.length * 1000) / 1000 : { mcq: 0.25, tf: 1, short: 0.5, essay: 1 }[type], items: items });
    });
    if (!sections.length) throw new Error('Chưa nhận ra cấu trúc "Phần I/II/III/IV … Câu 1, Câu 2…" trong ma trận. Bạn có thể sửa nội dung trong ô văn bản (mỗi phần bắt đầu bằng "Phần I:", mỗi câu bằng "Câu 1").');
    return { id: 'custom-' + Date.now().toString(36), title: 'Ma trận của tôi', durationMin: 90, sections: sections };
  }
  function normalizeSpec(sp) {
    sp.sections = (sp.sections || []).filter(function (s) { return TYPE_NAME[s.type] && Array.isArray(s.items); }).map(function (s) { return { type: s.type, title: s.title || TYPE_NAME[s.type], pointEach: Number(s.pointEach) || 1, items: s.items.map(function (it, i) { return { no: it.no || i + 1, topic: String(it.topic || ''), level: Number(it.level) || 2, comp: it.comp || '', keys: Array.isArray(it.keys) && it.keys.length ? it.keys : [guessKey(String(it.topic || ''), s.type)], rw: !!it.rw }; }) }; });
    sp.id = sp.id || 'custom-' + Date.now().toString(36); sp.title = sp.title || 'Ma trận của tôi'; sp.durationMin = Number(sp.durationMin) || 90;
    return sp;
  }
  function totalPoints(sp) { return Math.round(sp.sections.reduce(function (s, x) { return s + x.items.length * (Number(x.pointEach) || 0); }, 0) * 100) / 100; }

  App.ndParseMatrix = parseMatrix;

  // ---------------- giao diện ----------------
  var infoCache = null;
  function getInfo() { return infoCache ? Promise.resolve(infoCache) : App.get('/api/nd/info').then(function (r) { infoCache = r; return r; }); }

  function specTable(sp) {
    var t = h('table', { class: 't matrix' }, h('thead', null, h('tr', null, ['Câu', 'Chủ đề / yêu cầu cần đạt', 'Mức độ', 'Năng lực'].map(function (x) { return h('th', null, x); }))));
    var tb = h('tbody');
    sp.sections.forEach(function (s) {
      tb.appendChild(h('tr', null, h('th', { colspan: 4, style: { textAlign: 'left', background: 'var(--surface2)' } }, s.title + ' — ' + s.items.length + ' câu × ' + String(s.pointEach).replace('.', ',') + ' đ')));
      s.items.forEach(function (it) { tb.appendChild(h('tr', null, h('td', null, h('b', null, 'Câu ' + it.no)), h('td', null, it.topic), h('td', null, h('span', { class: 'tag' }, LV[it.level] || it.level)), h('td', { class: 'small muted' }, it.comp || ''))); });
    });
    t.appendChild(tb); return h('div', { class: 'tbl-wrap' }, t);
  }

  function buildExam(btn, sp, name) {
    return App.btnBusy(btn, function () { return App.post('/api/nd/build', { spec: sp, name: name || sp.title }); }).then(function (r) {
      var warn = r.matrix.shortfalls && r.matrix.shortfalls.length;
      App.toast('Đã tạo đề ' + r.maxScore + ' điểm' + (warn ? ' (có ' + r.matrix.shortfalls.length + ' câu chưa tạo được)' : ''), warn ? 'err' : 'ok');
      App.go('#/exam/' + r.id);
    }).catch(function (e) { App.toast(e.message, 'err'); });
  }

  /** Thẻ nổi bật đặt trên trang Đề thi. */
  App.ndCard = function () {
    return h('a', { class: 'card nd-hero lift', href: '#/exams/nguyen-du' },
      h('div', { class: 'nd-badge' }, 'MỚI · MA TRẬN GIỮA KÌ 1'),
      h('h2', { style: { margin: '6px 0' } }, 'LUYỆN THI GIỮA KÌ 1 TRƯỜNG THPT NGUYỄN DU'),
      h('p', { class: 'muted', style: { margin: 0 } }, 'Toán 12 · Ứng dụng đạo hàm · 12 trắc nghiệm + 2 đúng/sai + 4 trả lời ngắn + 3 tự luận (10 điểm). Đề mới mỗi lần, bám ma trận và đề cương.'),
      h('span', { class: 'btn pri sm', style: { marginTop: '10px', alignSelf: 'flex-start' } }, 'Vào luyện thi', App.icon('right')));
  };

  function myExamsCard() {
    var box = h('div', { class: 'card col' }, h('h2', { style: { margin: 0 } }, 'Đề đã tạo theo ma trận'), App.loading(1));
    App.get('/api/exams').then(function (r) {
      var list = r.exams.filter(function (e) { return e.config && e.config.matrixSpec; });
      App.clear(box); box.appendChild(h('h2', { style: { margin: 0 } }, 'Đề đã tạo theo ma trận'));
      if (!list.length) { box.appendChild(h('p', { class: 'muted' }, 'Bạn chưa tạo đề nào. Bấm "Tạo đề mới theo ma trận" ở trên.')); return; }
      var tb = h('tbody'); list.slice(0, 15).forEach(function (e) { tb.appendChild(h('tr', null, h('td', null, h('a', { href: '#/exam/' + e.id }, e.name)), h('td', null, e.count + ' câu'), h('td', null, App.dt(e.createdAt)))); });
      box.appendChild(h('div', { class: 'tbl-wrap' }, h('table', { class: 't' }, h('thead', null, h('tr', null, ['Tên đề', 'Số câu', 'Ngày tạo'].map(function (x) { return h('th', null, x); }))), tb)));
    }).catch(function (e) { App.clear(box).appendChild(App.errorBox(e)); });
    return box;
  }

  // --- bộ chỉnh ma trận tùy chỉnh
  function specEditor(sp, gens, onBuild, onSave) {
    var wrap = h('div', { class: 'col' });
    var nameIn = h('input', { type: 'text', value: sp.title, 'aria-label': 'Tên đề' });
    var durIn = h('input', { type: 'number', min: 5, max: 240, value: sp.durationMin, style: { maxWidth: '110px' }, 'aria-label': 'Thời gian (phút)' });
    var total = h('b', null);
    var upd = function () { total.textContent = String(totalPoints(sp)).replace('.', ',') + ' điểm'; };
    wrap.appendChild(h('div', { class: 'grid g2' }, App.field('Tên đề', nameIn), App.field('Thời gian (phút)', durIn)));
    sp.sections.forEach(function (s) {
      var opts = gens.filter(function (g) { return g.types.indexOf(s.type) >= 0; });
      var pe = h('input', { type: 'number', step: '0.05', min: 0.05, max: 10, value: s.pointEach, style: { maxWidth: '90px' }, 'aria-label': 'Điểm mỗi câu' });
      pe.addEventListener('input', function () { s.pointEach = Number(pe.value) || 0; upd(); });
      wrap.appendChild(h('div', { class: 'row', style: { alignItems: 'center', gap: '10px', marginTop: '10px', flexWrap: 'wrap' } }, h('b', null, s.title), h('span', { class: 'small muted' }, 'Điểm/câu:'), pe));
      var tb = h('tbody');
      s.items.forEach(function (it) {
        var topic = h('input', { type: 'text', value: it.topic, 'aria-label': 'Chủ đề câu ' + it.no, style: { minWidth: '200px' } });
        topic.addEventListener('input', function () { it.topic = topic.value; });
        var lv = h('select', { 'aria-label': 'Mức độ câu ' + it.no }, [1, 2, 3, 4].map(function (l) { return h('option', { value: l, selected: it.level === l || null }, LV[l]); }));
        lv.addEventListener('change', function () { it.level = Number(lv.value); });
        var key = h('select', { 'aria-label': 'Dạng toán câu ' + it.no }, opts.map(function (g) { return h('option', { value: g.key, selected: it.keys[0] === g.key || null }, g.title); }));
        key.addEventListener('change', function () { it.keys = [key.value]; });
        var rw = h('input', { type: 'checkbox', checked: it.rw || null, 'aria-label': 'Ưu tiên bài toán thực tế do AI tạo' });
        rw.addEventListener('change', function () { it.rw = rw.checked; });
        tb.appendChild(h('tr', null, h('td', null, h('b', null, it.no)), h('td', null, topic), h('td', null, lv), h('td', null, key), h('td', { style: { textAlign: 'center' } }, (s.type === 'mcq' || s.type === 'short') ? rw : '')));
      });
      wrap.appendChild(h('div', { class: 'tbl-wrap' }, h('table', { class: 't' }, h('thead', null, h('tr', null, ['Câu', 'Chủ đề', 'Mức độ', 'Dạng toán sẽ sinh', 'Ưu tiên bài thực tế (AI)'].map(function (x) { return h('th', null, x); }))), tb)));
    });
    upd();
    var bBuild = h('button', { class: 'btn pri', type: 'button', onclick: function () { sp.title = nameIn.value.trim() || sp.title; sp.durationMin = Number(durIn.value) || 90; onBuild(bBuild, sp); } }, 'Tạo đề theo ma trận này');
    var bSave = h('button', { class: 'btn', type: 'button', onclick: function () { sp.title = nameIn.value.trim() || sp.title; sp.durationMin = Number(durIn.value) || 90; onSave(sp); } }, 'Lưu ma trận');
    wrap.appendChild(h('div', { class: 'row', style: { alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginTop: '10px' } }, bBuild, bSave, h('span', { class: 'small muted' }, 'Tổng: '), total));
    return wrap;
  }

  function uploadCard(gens) {
    var card = h('div', { class: 'card col' });
    card.appendChild(h('h2', { style: { margin: 0 } }, 'Tải đề cương và ma trận của bạn'));
    card.appendChild(h('p', { class: 'muted', style: { margin: 0 } }, 'Đăng tải đề cương (.docx, .pdf, .txt) và ma trận đặc tả (.docx, .pdf, .txt, .json). Web đọc ma trận (Phần I–IV, Câu 1, 2…), đoán dạng toán cho từng câu để bạn kiểm tra rồi tạo đề. Tệp chỉ được đọc ngay trên máy bạn, không gửi đi đâu.'));
    var status = h('div', { class: 'small', role: 'status' });
    var syl = loadJ(keySyl(), null), specs = loadJ(keySpecs(), []);
    var sylBox = h('div'), edBox = h('div'), savedBox = h('div');
    var fSyl = h('input', { type: 'file', accept: '.docx,.pdf,.txt,.md', 'aria-label': 'Tải đề cương' }), fMat = h('input', { type: 'file', accept: '.docx,.pdf,.txt,.json', 'aria-label': 'Tải ma trận' });
    var paste = h('textarea', { rows: 5, placeholder: 'Hoặc dán văn bản ma trận vào đây (Phần I: … Câu 1 …) rồi bấm "Phân tích văn bản".', 'aria-label': 'Dán ma trận' });
    function drawSyl() {
      App.clear(sylBox); if (!syl) return;
      var counts = []; RULES.forEach(function (r) { var m = (syl.text.match(new RegExp(r[1].source, 'gi')) || []).length; if (m) counts.push([r[2], m]); });
      var seen = {}; counts = counts.filter(function (c) { if (seen[c[0]]) return false; seen[c[0]] = 1; return true; });
      var title = function (k) { var g = gens.filter(function (x) { return x.key === k; })[0]; return g ? g.title : k; };
      sylBox.appendChild(h('div', { class: 'alert' }, h('b', null, 'Đề cương: '), syl.name + ' (' + syl.text.length + ' ký tự). ', counts.length ? 'Các dạng toán nhận diện được: ' : 'Chưa nhận diện được dạng toán cụ thể.', counts.map(function (c) { return h('span', { class: 'tag', style: { marginRight: '4px' } }, title(c[0]) + ' ×' + c[1]); }), ' ', h('button', { class: 'btn sm', type: 'button', onclick: function () { syl = null; try { localStorage.removeItem(keySyl()); } catch (_) {} drawSyl(); } }, 'Gỡ')));
    }
    function setSyl(name, text) { syl = { name: name, text: text.slice(0, 60000) }; saveJ(keySyl(), syl); drawSyl(); }
    function showSpec(sp) {
      App.clear(edBox);
      edBox.appendChild(h('h3', null, 'Kiểm tra lại ma trận trước khi tạo đề'));
      edBox.appendChild(h('div', { class: 'alert warn small' }, 'Web đã đoán mức độ và dạng toán dựa trên chữ trong ma trận (công thức trong PDF thường mất khi đọc). Hãy rà từng dòng và sửa nếu cần.'));
      edBox.appendChild(specEditor(sp, gens, function (btn, s) { buildExam(btn, s, s.title); }, function (s) {
        var i = specs.findIndex(function (x) { return x.spec.id === s.id; }); var rec = { spec: s, savedAt: Date.now() };
        if (i >= 0) specs[i] = rec; else specs.unshift(rec); specs = specs.slice(0, 8); saveJ(keySpecs(), specs); drawSaved(); App.toast('Đã lưu ma trận', 'ok');
      }));
      edBox.scrollIntoView && edBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    function drawSaved() {
      App.clear(savedBox); if (!specs.length) return;
      savedBox.appendChild(h('h3', null, 'Ma trận đã lưu'));
      specs.forEach(function (rec, i) {
        var b1 = h('button', { class: 'btn sm pri', type: 'button', onclick: function () { buildExam(b1, rec.spec, rec.spec.title); } }, 'Tạo đề');
        savedBox.appendChild(h('div', { class: 'row sp', style: { alignItems: 'center', padding: '6px 0', borderBottom: '1px solid var(--line)', flexWrap: 'wrap', gap: '8px' } }, h('span', null, h('b', null, rec.spec.title), h('span', { class: 'small muted' }, ' · ' + totalPoints(rec.spec) + ' điểm · ' + App.dt(rec.savedAt))),
          h('span', { class: 'row', style: { gap: '6px' } }, b1, h('button', { class: 'btn sm', type: 'button', onclick: function () { showSpec(JSON.parse(JSON.stringify(rec.spec))); } }, 'Sửa'), h('button', { class: 'btn sm', type: 'button', onclick: function () { specs.splice(i, 1); saveJ(keySpecs(), specs); drawSaved(); } }, 'Xóa'))));
      });
    }
    function handle(f, kind) {
      if (!f) return; status.textContent = 'Đang đọc ' + f.name + '…';
      readFile(f).then(function (text) {
        if (!text || text.trim().length < 20) throw new Error('Không đọc được chữ trong tệp (có thể là PDF dạng ảnh scan). Hãy dùng bản .docx/.txt hoặc dán nội dung vào ô văn bản.');
        if (kind === 'syl') { setSyl(f.name, text); status.textContent = 'Đã đọc đề cương ' + f.name + '.'; }
        else { var sp = parseMatrix(text); sp.title = f.name.replace(/\.[^.]+$/, ''); status.textContent = 'Đã đọc ma trận ' + f.name + ': ' + sp.sections.map(function (s) { return s.items.length + ' câu ' + TYPE_NAME[s.type]; }).join(', ') + '.'; showSpec(sp); }
      }).catch(function (e) { status.textContent = ''; App.toast(e.message, 'err'); });
    }
    fSyl.addEventListener('change', function () { handle(fSyl.files[0], 'syl'); fSyl.value = ''; });
    fMat.addEventListener('change', function () { handle(fMat.files[0], 'mat'); fMat.value = ''; });
    card.appendChild(h('div', { class: 'grid g2' }, App.field('1) Đề cương', fSyl, '.docx, .pdf, .txt'), App.field('2) Ma trận đặc tả', fMat, '.docx, .pdf, .txt, .json')));
    card.appendChild(paste);
    card.appendChild(h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } }, h('button', { class: 'btn', type: 'button', onclick: function () { try { var sp = parseMatrix(paste.value); status.textContent = 'Đã phân tích văn bản dán vào.'; showSpec(sp); } catch (e) { App.toast(e.message, 'err'); } } }, 'Phân tích văn bản'), h('button', { class: 'btn', type: 'button', onclick: function () { var sp = JSON.parse(JSON.stringify(SPEC)); sp.id = 'custom-' + Date.now().toString(36); sp.title = 'Bản sao ma trận Nguyễn Du'; showSpec(sp); } }, 'Bắt đầu từ ma trận Nguyễn Du')));
    card.appendChild(status); card.appendChild(sylBox); card.appendChild(edBox); card.appendChild(savedBox);
    drawSyl(); drawSaved();
    card.getSyllabusText = function () { return syl ? syl.text : ''; };
    return card;
  }

  // --- AI tạo bài toán thực tế (quản trị)
  var THEMES = ['Tối ưu hoá: làm hộp/thùng chứa từ tấm vật liệu, tiết kiệm vật liệu', 'Tối ưu hoá: rào vườn, diện tích lớn nhất với chu vi cho trước', 'Chuyển động: quãng đường – vận tốc – gia tốc, tìm thời điểm vận tốc lớn nhất', 'Kinh tế: lợi nhuận, doanh thu, chi phí theo giá bán hoặc số lượng', 'Kỹ thuật/y học: nồng độ thuốc theo thời gian, thời điểm đạt cực đại', 'Giao thông, xây dựng: quãng đường ngắn nhất, thời gian ít nhất'];
  function aiCard(getSyl) {
    var card = h('div', { class: 'card col' }), poolBox = h('div', { class: 'small muted' });
    card.appendChild(h('h2', { style: { margin: 0 } }, 'AI tạo bài toán thực tế bám đề cương ', h('span', { class: 'tag ok' }, 'Quản trị')));
    card.appendChild(h('p', { class: 'muted', style: { margin: 0 } }, 'AI sinh bài toán có lời văn thực tế, kèm phép thử số tự động. Câu mới ở trạng thái chờ duyệt; sau khi quản trị viên duyệt, câu được tự chèn vào đề ở các câu đánh dấu "thực tế" (Phần I câu 12, Phần III câu 4).'));
    var theme = h('select', { 'aria-label': 'Chủ đề thực tế' }, THEMES.map(function (t) { return h('option', { value: t }, t); }));
    var type = h('select', { 'aria-label': 'Dạng câu' }, h('option', { value: 'short' }, 'Trả lời ngắn'), h('option', { value: 'mcq' }, 'Trắc nghiệm'));
    var level = h('select', { 'aria-label': 'Mức độ' }, [2, 3, 4].map(function (l) { return h('option', { value: l, selected: l === 3 || null }, LV[l]); }));
    var n = h('input', { type: 'number', min: 1, max: 5, value: 3, 'aria-label': 'Số câu' });
    var out = h('div', { class: 'col', style: { gap: '6px' } });
    function refreshPool() { getInfo().then(function () { infoCache = null; return getInfo(); }).then(function (i) { var rw = i.realWorld || {}; poolBox.textContent = 'Kho bài thực tế do AI tạo — đã duyệt: ' + (rw.approved || 0) + ' · chờ duyệt: ' + (rw.pending || 0); }).catch(function () {}); }
    var go = h('button', { class: 'btn pri', type: 'button', onclick: function () {
      var syl = getSyl(), extra = theme.value + (syl ? '. Mẫu từ đề cương: ' + syl.replace(/\s+/g, ' ').slice(0, 450) : '');
      App.clear(out);
      App.btnBusy(go, function () { return App.post('/api/admin/bank/ai-generate', { lesson: 'g12-ung-dung-dao-ham', level: Number(level.value), type: type.value, n: Number(n.value) || 1, extra: extra, realWorld: true }); }).then(function (r) {
        var res = r.results || r.items || r.questions || r.out || []; var okN = 0;
        (Array.isArray(res) ? res : []).forEach(function (x) { if (x.saved || x.id) okN++; out.appendChild(h('div', { class: 'small ' + ((x.saved || x.id) ? '' : 'muted') }, (x.saved || x.id) ? 'Đã lưu chờ duyệt' + (x.verification && x.verification.status ? ' (kiểm chứng: ' + x.verification.status + ')' : '') : '✖ Bỏ qua: ' + (x.errors || []).join('; '))); });
        if (!res.length) out.appendChild(h('div', { class: 'small' }, JSON.stringify(r).slice(0, 300)));
        out.appendChild(h('a', { class: 'btn sm', href: '#/admin/bank' }, 'Mở Quản trị → Ngân hàng để duyệt')); refreshPool();
      }).catch(function (e) { out.appendChild(App.errorBox(e)); });
    } }, 'Tạo bài toán thực tế');
    card.appendChild(h('div', { class: 'grid g2' }, App.field('Chủ đề thực tế', theme), App.field('Dạng câu', type), App.field('Mức độ', level), App.field('Số câu (1–5)', n)));
    card.appendChild(h('div', { class: 'row', style: { gap: '10px', alignItems: 'center', flexWrap: 'wrap' } }, go, poolBox)); card.appendChild(out); refreshPool();
    return card;
  }

  App.route('/exams/nguyen-du', function () {
    return getInfo().then(function (info) {
      var gens = info.generators.filter(function (g) { return g.key.indexOf('nd.') === 0 || g.key === 'g12.max_min'; }).map(function (g) { return { key: g.key, title: g.title, types: g.types }; });
      if (!gens.some(function (g) { return g.key === 'g12.max_min'; })) gens.push({ key: 'g12.max_min', title: 'GTLN, GTNN trên đoạn (bộ sinh có sẵn)', types: ['mcq'] });
      var root = h('div');
      root.appendChild(h('div', { class: 'page-head' }, h('div', null, h('a', { class: 'small back-link', href: '#/exams' }, App.icon('left'), 'Đề thi'), h('h1', { style: { margin: '4px 0 0' } }, SPEC.title))));
      var hero = h('div', { class: 'card col nd-hero' }, h('p', { style: { margin: 0 } }, 'Mọi đề đều theo đúng ma trận: ', h('b', null, '21 câu / 10 điểm / ' + SPEC.durationMin + ' phút'), ' — 12 trắc nghiệm (3đ) · 2 đúng/sai (2đ) · 4 trả lời ngắn (2đ) · 3 tự luận (3đ). Câu tự luận được AI chấm ngay sau khi nộp.'));
      var dcBox = h('div', { class: 'col', style: { gap: '8px', display: 'none' } });
      var dcBtn = h('button', { class: 'btn pri nd-bigbtn', type: 'button', 'aria-expanded': 'false', onclick: function () { var on = dcBox.style.display === 'none'; dcBox.style.display = on ? 'flex' : 'none'; dcBtn.setAttribute('aria-expanded', on ? 'true' : 'false'); } },
        h('span', { class: 'nd-bt' }, '1. Luyện theo đề cương'), h('span', { class: 'nd-bs' }, 'Đề đúng như trong đề cương và ma trận: giữ nguyên số liệu, bảng biến thiên và đồ thị. Có 10 đề (Đề 1 – Đề 10).'));
      var aiBtn = h('button', { class: 'btn nd-bigbtn', type: 'button', onclick: function () {
        var sp = JSON.parse(JSON.stringify(SPEC)); // bài toán thực tế luôn bật: câu 12 Phần I và câu 4 Phần III ưu tiên bài thực tế đã duyệt, hai câu tự luận cuối luôn là bài thực tế
        buildExam(aiBtn, sp, 'AI tạo đề theo đề cương – ' + new Date().toLocaleDateString('vi-VN') + ' ' + new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }));
      } }, h('span', { class: 'nd-bt' }, '2. AI tạo đề theo đề cương'), h('span', { class: 'nd-bs' }, 'Đúng form đề cương và ma trận nhưng đổi số liệu: dạng bài giữ nguyên, mỗi lần bấm ra một đề mới (kèm bài toán thực tế).'));
      hero.appendChild(h('div', { class: 'nd-main-btns' }, dcBtn, aiBtn));
      var pick = h('div', { class: 'nd-pick' });
      for (var dk = 1; dk <= 10; dk++) (function (k) { var b = h('button', { class: 'btn', type: 'button', onclick: function () { buildExam(b, window.MT_DC_SPEC(k), 'Luyện theo đề cương – Đề số ' + k); } }, 'Đề ' + k); pick.appendChild(b); })(dk);
      var rb = h('button', { class: 'btn', type: 'button', onclick: function () { buildExam(rb, window.MT_DC_SPEC('random'), 'Luyện theo đề cương – Đề ngẫu nhiên'); } }, 'Ngẫu nhiên');
      pick.appendChild(rb);
      dcBox.appendChild(h('div', { class: 'small muted' }, 'Chọn một đề: Đề k gồm câu mẫu thứ k của từng dạng trong đề cương (đúng nguyên văn). "Ngẫu nhiên" lấy mỗi dạng một câu mẫu bất kỳ.'));
      dcBox.appendChild(pick); hero.appendChild(dcBox);
      root.appendChild(hero);
      root.appendChild(h('details', { class: 'card', style: { marginTop: '14px' } }, h('summary', { style: { fontWeight: 700 } }, 'Xem ma trận đặc tả'), specTable(SPEC)));
      var grid = h('div', { class: 'col', style: { gap: '14px', marginTop: '14px' } });
      var up = uploadCard(gens); grid.appendChild(up);
      if (App.state.user && App.state.user.role === 'admin') grid.appendChild(aiCard(function () { return up.getSyllabusText(); }));
      grid.appendChild(myExamsCard()); root.appendChild(grid);
      return root;
    });
  }, { auth: true });
})();
