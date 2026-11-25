/* Hiển thị Markdown rút gọn + LaTeX (KaTeX). Dùng chung cho trình duyệt và máy chủ (trang in).
   Mọi HTML trong nội dung đều bị escape; chỉ KaTeX và thẻ do bộ render này tạo ra mới được xuất. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.MDRender = factory(root.katex);
})(typeof self !== 'undefined' ? self : this, function (katex) {
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };

  // Chữ tiếng Việt trong \text{...} KaTeX_Main không có dấu thanh → dấu bị tách rời, lệch phông.
  // Giải pháp: thay bằng chỗ giữ chỗ ASCII khi render rồi trả lại bằng chữ HTML dùng phông giao diện.
  var VI_STYLE = "font-family:system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue','Noto Sans',Arial,sans-serif;font-style:normal;font-weight:400;font-size:.9em";
  function math(tex, display) {
    if (!katex) return '<code>' + esc(tex) + '</code>';
    var vi = [];
    var src = tex.replace(/\\(text|textrm|mathrm|textit)\{([^{}]*)\}/g, function (m, cmd, t) {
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
    catch (e) { return '<code>' + esc(tex) + '</code>'; }
  }
  function inline(s) {
    return s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>').replace(/`([^`]+)`/g, '<code>$1</code>');
  }
  function render(src) {
    src = String(src == null ? '' : src);
    var store = [];
    // bảo vệ công thức trước khi xử lý markdown
    src = src.replace(/\$\$([\s\S]+?)\$\$/g, function (_, t) { store.push(math(t, true)); return '\u0000' + (store.length - 1) + '\u0000'; });
    src = src.replace(/\$([^$\n]+?)\$/g, function (_, t) { store.push(math(t, false)); return '\u0000' + (store.length - 1) + '\u0000'; });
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
