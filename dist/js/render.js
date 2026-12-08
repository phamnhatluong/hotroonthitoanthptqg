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
      .replace(/∖/g, '\\setminus ')
      .replace(/(\S)\s*\\\\\{([^{}]+)\\\}/g, '$1 \\setminus \\{$2\\}')
      .replace(/\\mathbb\{([A-Z])\}\s*\\\\\s*(?=\\?\{|[A-Z])/g, '\\mathbb{$1} \\setminus ')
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

  function autoBuildGroupedTables(srcText) {
    if (typeof window !== 'undefined' && window.MTCustomMaterials && typeof window.MTCustomMaterials.formatGroupedDataTables === 'function') {
      return window.MTCustomMaterials.formatGroupedDataTables(srcText);
    }
    var s = String(srcText == null ? '' : srcText).replace(/\r\n/g, '\n');
    if (s.indexOf('\n') < 0) return s;
    var lines = s.split('\n');
    var out = [];
    var reInterval = /^\$?\s*[\[\(]\s*[-+]?\d+(?:[.,]\d+)?\s*[;,]\s*[-+]?\d+(?:[.,]\d+)?\s*[\]\)]\s*\$?$/;
    var reNumCell = /^\$?\s*[-+]?\d+(?:[.,]\d+)?(?:\s*%|\s*\/\s*\d+)?\s*\$?$/;
    var reSkipLabel = /^(?:Câu|Bài|PHẦN\b|[ABCD]\s*[.)]|[abcd]\)|\|>|[-*]\s|\d+[.)]\s)/i;
    var reQuestionTail = /^(?:Khoảng|Tìm|Tính|Xác định|Chọn|Hãy|Biết|Hỏi|Số trung|Trung vị|Mốt|Tứ phân|Phương sai|Độ lệch)/i;
    var isLabel = function (line) {
      var t = String(line || '').trim();
      return !!t && t.length <= 72 && !reSkipLabel.test(t) && !reInterval.test(t) && !reNumCell.test(t) && /[A-Za-zÀ-ỹ]/.test(t);
    };
    var wrapCell = function (cell, isInt) {
      var c = String(cell || '').trim();
      if (!c || c.indexOf('$') >= 0) return c;
      if (isInt) return '$' + c.replace(/\s*[;,]\s*/g, '; ') + '$';
      return reNumCell.test(c) ? ('$' + c + '$') : c;
    };
    var i = 0;
    while (i < lines.length) {
      var hdr = (lines[i] || '').trim();
      if (isLabel(hdr) && !reQuestionTail.test(hdr) && i + 4 < lines.length) {
        var intervals = [], j = i + 1;
        while (j < lines.length && intervals.length < 15) {
          var cand = (lines[j] || '').trim();
          if (!cand && intervals.length === 0) { j++; continue; }
          if (!reInterval.test(cand)) break;
          intervals.push(wrapCell(cand, true));
          j++;
        }
        if (intervals.length >= 2) {
          var k = intervals.length, dataRows = [], scan = j;
          while (dataRows.length < 5 && scan < lines.length) {
            while (scan < lines.length && !(lines[scan] || '').trim()) scan++;
            if (scan >= lines.length) break;
            var rLbl = (lines[scan] || '').trim();
            if (!isLabel(rLbl) || reQuestionTail.test(rLbl)) break;
            var vals = [], vs = scan + 1;
            while (vs < lines.length && vals.length < k) {
              var vc = (lines[vs] || '').trim();
              if (!vc && vals.length === 0) { vs++; continue; }
              if (!reNumCell.test(vc)) break;
              vals.push(wrapCell(vc, false));
              vs++;
            }
            if (vals.length === k) { dataRows.push([rLbl].concat(vals)); scan = vs; }
            else break;
          }
          if (dataRows.length >= 1) {
            if (out.length && out[out.length - 1].trim() !== '') out.push('');
            out.push('| ' + [hdr].concat(intervals).join(' | ') + ' |');
            out.push('| ' + new Array(k + 1).fill('---').join(' | ') + ' |');
            dataRows.forEach(function (dr) { out.push('| ' + dr.join(' | ') + ' |'); });
            out.push('');
            i = scan;
            continue;
          }
        }
      }
      if ((lines[i] || '').indexOf('|') >= 0 && i + 1 < lines.length && (lines[i + 1] || '').indexOf('|') >= 0) {
        var parseP = function (ln) { return ln.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); }); };
        var c0 = parseP(lines[i]), c1raw = lines[i + 1].trim();
        var hasSep = /^\|\s*[-:]+(?:\s*\|\s*[-:]+)+\s*\|?$/.test(c1raw);
        if (!hasSep && c0.length >= 3 && !c0.some(function (x) { return /^[ABCD]\s*[.)]/.test(x) || /^Câu\s+\d/i.test(x); })) {
          var c1 = parseP(lines[i + 1]);
          if (c1.length === c0.length && (c0.some(function (x) { return reInterval.test(x); }) || c1.some(function (x) { return reNumCell.test(x); }))) {
            var rows = [c0, c1], tk = i + 2;
            while (tk < lines.length && lines[tk].indexOf('|') >= 0 && rows.length < 12) {
              var ct = parseP(lines[tk]); if (ct.length !== c0.length) break; rows.push(ct); tk++;
            }
            if (out.length && out[out.length - 1].trim() !== '') out.push('');
            out.push('| ' + rows[0].map(function (x) { return wrapCell(x, reInterval.test(x)); }).join(' | ') + ' |');
            out.push('| ' + new Array(c0.length).fill('---').join(' | ') + ' |');
            for (var r = 1; r < rows.length; r++) out.push('| ' + rows[r].map(function (x) { return wrapCell(x, reInterval.test(x)); }).join(' | ') + ' |');
            out.push('');
            i = tk;
            continue;
          }
        }
      }
      out.push(lines[i]); i++;
    }
    return out.join('\n').replace(/\n{3,}/g, '\n\n');
  }

  function render(src) {
    src = autoBuildGroupedTables(src);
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
