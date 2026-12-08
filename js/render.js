/* Hiển thị Markdown rút gọn + LaTeX (KaTeX). Dùng chung cho trình duyệt và máy chủ (trang in).
   Mọi HTML trong nội dung đều bị escape; chỉ KaTeX và thẻ do bộ render này tạo ra mới được xuất. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.MDRender = factory(root.katex);
})(typeof self !== 'undefined' ? self : this, function (katex) {
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };

  // Chữ tiếng Việt trong \text{...} KaTeX_Main không có dấu thanh → dấu bị tách rời, lệch phông.
  // Giải pháp: thay bằng chỗ giữ chỗ ASCII khi render rồi trả lại bằng chữ HTML dùng phông giao diện.
  var VI_STYLE = "font-family:'Be Vietnam Pro',system-ui,-apple-system,'Segoe UI',sans-serif;font-style:normal;font-weight:400;font-size:.92em";
  function cleanTex(tex) {
    return String(tex == null ? '' : tex)
      .replace(/−/g, '-')
      .replace(/×/g, '\\times ')
      .replace(/≤/g, '\\le ')
      .replace(/≥/g, '\\ge ')
      .replace(/≠/g, '\\ne ')
      .replace(/±/g, '\\pm ')
      .replace(/∈/g, '\\in ')
      .replace(/ℝ/g, '\\mathbb{R}')
      .replace(/·/g, '\\cdot ')
      .replace(/\\infty\s*∞+/g, '\\infty')
      .replace(/∞+/g, '\\infty ')
      .replace(/\+{2,}\s*\\infty/g, '+\\infty')
      .replace(/-{2,}\s*\\infty/g, '-\\infty');
  }
  function math(tex, display) {
    var clean = cleanTex(tex);
    if (!katex) return '<code>' + esc(clean) + '</code>';
    var vi = [];
    var src = clean.replace(/\\(text|textrm|mathrm|textit)\{([^{}]*)\}/g, function (m, cmd, t) {
      if (!/[^\x00-\x7f]/.test(t)) return m;
      vi.push(t); return '\\text{QVI' + (vi.length - 1) + 'Q}';
    });
    try {
      var html = katex.renderToString(src, { displayMode: display, throwOnError: false, trust: false, strict: 'ignore', maxSize: 20, maxExpand: 500 });
      if (vi.length) {
        var cut = html.indexOf('<span class="katex-html"'); if (cut < 0) cut = html.length;
        html = html.slice(0, cut).replace(/QVI(\d+)Q/g, function (_, n) { return esc(vi[+n]); }) +
          html.slice(cut).replace(/QVI(\d+)Q/g, function (_, n) { return '<span class="vi" style="' + VI_STYLE + '">' + esc(vi[+n]) + '</span>'; });
      }
      return html;
    }
    catch (e) { return '<code>' + esc(clean) + '</code>'; }
  }
  function inline(s) {
    return s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>').replace(/`([^`]+)`/g, '<code>$1</code>');
  }
  var RE_BARE_INTERVAL = /([(\[]\s*(?:[-+−]*\s*(?:\\infty|∞)+|[-+]?\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)\s*[,;]\s*(?:[-+−]*\s*(?:\\infty|∞)+|[-+]?\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)\s*[)\]])/g;
  var RE_BARE_CMD = /\\(?:frac|dfrac|tfrac|sqrt|overrightarrow|overleftarrow|widehat|overline|underline|vec|bar|hat|tilde|mathbb|mathcal|mathbf|mathrm|text|textrm|textit|lim|int|sum|prod)(?:\s*\[[^\]\n]*\])?(?:\s*(?:_\{[^{}]+\}|\^\{[^{}]+\}))*(?:\s*\{[^{}]*\})+/g;
  var RE_BARE_SYM = /(?:[+\-−]{1,2}\s*)?\\infty(?:\s*∞)*|\\(?:le|leq|ge|geq|ne|neq|approx|equiv|pm|mp|times|cdot|div|iff|Leftrightarrow|Rightarrow|Leftarrow|rightarrow|leftarrow|to|mapsto|in|notin|subset|subseteq|supset|cup|cap|setminus|emptyset|varnothing|forall|exists|partial|nabla|perp|parallel|angle|triangle|pi|alpha|beta|gamma|delta|Delta|omega|Omega|theta|varphi)\b/g;

  function render(src) {
    src = String(src == null ? '' : src);
    var store = [];
    var pushMath = function (t, disp) { store.push(math(t, disp)); return '\u0000' + (store.length - 1) + '\u0000'; };
    var pushCode = function (raw) { store.push('<code>' + esc(raw) + '</code>'); return '\u0000' + (store.length - 1) + '\u0000'; };

    // Bảo vệ inline code `...` và dấu \$ thoát trước khi tách công thức
    src = src.replace(/`([^`\n]+)`/g, function (_, code) { return pushCode(code); });
    src = src.replace(/\\\$/g, '\u0001ESCDOLLAR\u0001');

    // Bảo vệ công thức có dấu phân cách chuẩn ($$...$$, \[...\], \(...\), $...$)
    src = src.replace(/\$\$([\s\S]+?)\$\$/g, function (_, t) { return pushMath(t, true); });
    src = src.replace(/\\\[([\s\S]+?)\\\]/g, function (_, t) { return pushMath(t, true); });
    src = src.replace(/\\\(([^\n]+?)\\\)/g, function (_, t) { return pushMath(t, false); });
    src = src.replace(/\$([^$\n]+?)\$/g, function (_, t) { return pushMath(t, false); });

    // Nhận diện LaTeX trần ngoài $...$ (như -\infty, (2; +\infty), \dfrac{1}{2}, \overrightarrow{AB}...)
    src = src.replace(RE_BARE_INTERVAL, function (m) {
      return (m.indexOf('\\infty') >= 0 || m.indexOf('∞') >= 0) ? pushMath(m, false) : m;
    });
    src = src.replace(RE_BARE_CMD, function (m) { return pushMath(m, false); });
    src = src.replace(RE_BARE_SYM, function (m) { return pushMath(m, false); });
    src = src.replace(/\u0001ESCDOLLAR\u0001/g, '$');

    var lines = esc(src).split('\n'); var out = []; var i = 0;
    while (i < lines.length) {
      var ln = lines[i];
      if (/^\s*\|.*\|\s*$/.test(ln) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
        var cells = function (l) { return l.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); }); };
        var head = cells(ln); i += 2; var rows = [];
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { rows.push(cells(lines[i])); i++; }
        out.push('<div class="tbl-wrap"><table><thead><tr>' + head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>');
        continue;
      }
      if (/^\s*[-*]\s+/.test(ln)) { var it = []; while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) { it.push('<li>' + inline(lines[i].replace(/^\s*[-*]\s+/, '')) + '</li>'); i++; } out.push('<ul>' + it.join('') + '</ul>'); continue; }
      if (/^\s*\d+[.)]\s+/.test(ln)) { var it2 = []; while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) { it2.push('<li>' + inline(lines[i].replace(/^\s*\d+[.)]\s+/, '')) + '</li>'); i++; } out.push('<ol>' + it2.join('') + '</ol>'); continue; }
      if (/^\s*>\s?/.test(ln)) { out.push('<blockquote>' + inline(ln.replace(/^\s*>\s?/, '')) + '</blockquote>'); i++; continue; }
      if (ln.trim() === '') { i++; continue; }
      var para = [];
      while (i < lines.length && lines[i].trim() !== '' && !/^\s*[-*]\s+/.test(lines[i]) && !/^\s*\d+[.)]\s+/.test(lines[i]) && !/^\s*\|.*\|\s*$/.test(lines[i])) { para.push(inline(lines[i])); i++; }
      out.push('<p>' + para.join('<br>') + '</p>');
    }
    return out.join('').replace(/\u0000(\d+)\u0000/g, function (_, n) { return store[+n]; });
  }
  render.escape = esc;
  return render;
});
