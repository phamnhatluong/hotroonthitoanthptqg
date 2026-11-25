/*
 * MTNorm — tự chuẩn hóa & phân loại TÊN LỚP và TÊN TRƯỜNG để cùng một lớp/trường nhưng gõ khác nhau vẫn được gộp thành MỘT.
 *   Lớp:   "12a1", "12 A1", "Lớp 12-A1", "12.a.1"  →  "12A1"
 *   Trường: "Trường THPT Nguyễn Du", "thpt nguyen du", "T.H.P.T Nguyễn Du", "Trung học phổ thông Nguyễn Du", "Nguyễn Du"  →  "THPT Nguyễn Du"
 * Dùng khi học sinh nhập hồ sơ (tự sửa về dạng chuẩn, gợi ý tên đã có) và ở trang quản trị (gộp dữ liệu cũ gõ lộn xộn khi lọc/thống kê).
 */
(function (root) {
  'use strict';
  function noAccent(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D'); }
  function cap(w) { w = w.toLocaleLowerCase('vi'); return w.charAt(0).toLocaleUpperCase('vi') + w.slice(1); }
  function accents(s) { return (String(s).normalize('NFD').match(/[\u0300-\u036f]/g) || []).length + (/[đĐ]/.test(s) ? 1 : 0); }

  // ---------- LỚP ----------
  function cls(raw) {
    var t = String(raw || '').normalize('NFC').trim().replace(/\s+/g, ' ');
    t = t.replace(/^l[ớo]p\s*/i, '').trim(); if (!t) return '';
    var up = t.toLocaleUpperCase('vi');
    var m = /^(\d{1,2})\s*[-_.]*\s*([A-ZĐ]{1,3})\s*[-_.]*\s*(\d{0,2})$/.exec(up);        // 12A1, 12 a 1, 10-B2
    if (m) return m[1] + m[2] + m[3].replace(/^0+(?=\d)/, '');
    m = /^(\d{1,2})\s*[\/\-.]\s*(\d{1,2})$/.exec(up); if (m) return m[1] + '/' + m[2];   // 12/1
    return up.replace(/\s*[-_.]+\s*/g, ' ').replace(/\s+/g, ' ');
  }
  function classKey(raw) { return noAccent(cls(raw)).toUpperCase().replace(/[^A-Z0-9]/g, ''); }

  // ---------- TRƯỜNG ----------
  var LEVELS = [
    [['trung', 'hoc', 'pho', 'thong'], 'THPT'], [['pho', 'thong', 'trung', 'hoc'], 'THPT'], [['t', 'h', 'p', 't'], 'THPT'], [['thpt'], 'THPT'], [['ptth'], 'THPT'],
    [['trung', 'hoc', 'co', 'so'], 'THCS'], [['t', 'h', 'c', 's'], 'THCS'], [['thcs'], 'THCS'], [['ptcs'], 'THCS'],
    [['pho', 'thong', 'dan', 'toc', 'noi', 'tru'], 'PTDTNT'], [['ptdtnt'], 'PTDTNT'], [['trung', 'tam', 'giao', 'duc', 'thuong', 'xuyen'], 'GDTX'], [['gdtx'], 'GDTX'],
  ];
  function parse(raw) {
    var t = String(raw || '').normalize('NFC').replace(/[().,;:_\/\\\-–—]+/g, ' ').replace(/\s+/g, ' ').trim(); if (!t) return null;
    var toks = t.split(' ').map(function (w) { return { w: w, n: noAccent(w).toLowerCase() }; }), level = '';
    if (toks.length && toks[0].n === 'truong') toks.shift();
    var changed = true;
    while (changed) {
      changed = false;
      for (var k = 0; k < LEVELS.length && !changed; k++) {
        var ph = LEVELS[k][0];
        for (var i = 0; i + ph.length <= toks.length; i++) {
          var ok = true; for (var j = 0; j < ph.length; j++) if (toks[i + j].n !== ph[j]) { ok = false; break; }
          if (ok) { if (!level) level = LEVELS[k][1]; toks.splice(i, ph.length); changed = true; break; }
        }
      }
    }
    toks = toks.filter(function (x) { return x.n !== 'truong' || toks.length === 1; });
    if (!toks.length) return null;
    return { level: level, key: toks.map(function (x) { return x.n; }).join(' '), core: toks.map(function (x) { return cap(x.w); }).join(' ') };
  }
  function fmt(p, level) { return (level ? level + ' ' : '') + p.core; }
  /** Dạng chuẩn của MỘT cách gõ (không tham chiếu dữ liệu khác). */
  function schoolLocal(raw) { var p = parse(raw); return p ? fmt(p, p.level) : String(raw || '').trim().replace(/\s+/g, ' '); }
  /**
   * Gom nhiều cách gõ thành các trường chuẩn: cùng phần tên (không dấu) thì cùng một trường; "Nguyễn Du" được gộp vào "THPT Nguyễn Du" nếu chỉ có một cấp học.
   * Trả về { canon(raw) → tên chuẩn, names: [{name, count}] } — tên chuẩn lấy cách viết có dấu đầy đủ nhất / phổ biến nhất.
   */
  function index(raws) {
    var groups = {};
    (raws || []).forEach(function (r) { var p = parse(r); if (!p) return; var g = groups[p.key] || (groups[p.key] = { items: [], levels: {} }); g.items.push(p); if (p.level) g.levels[p.level] = (g.levels[p.level] || 0) + 1; });
    var out = {}, names = [];
    Object.keys(groups).forEach(function (key) {
      var g = groups[key], lv = Object.keys(g.levels).sort(function (a, b) { return g.levels[b] - g.levels[a]; }), buckets = {};
      g.items.forEach(function (p) { var L = p.level || lv[0] || ''; (buckets[L] = buckets[L] || []).push(p); });
      Object.keys(buckets).forEach(function (L) {
        var cnt = {}; buckets[L].forEach(function (p) { cnt[p.core] = (cnt[p.core] || 0) + 1; });
        var best = Object.keys(cnt).sort(function (a, b) { return accents(b) - accents(a) || cnt[b] - cnt[a]; })[0];
        var name = (L ? L + ' ' : '') + best; names.push({ name: name, count: buckets[L].length }); out[key + '|' + L] = name;
      });
      out[key] = { levels: lv, sole: lv.length <= 1 ? (lv[0] || '') : null };
    });
    names.sort(function (a, b) { return b.count - a.count || a.name.localeCompare(b.name, 'vi'); });
    return {
      names: names,
      canon: function (raw) {
        var p = parse(raw); if (!p) return String(raw || '').trim();
        var g = out[p.key]; if (!g) return fmt(p, p.level);
        var L = p.level || g.sole || (g.levels && g.levels[0]) || ''; return out[p.key + '|' + L] || fmt(p, p.level);
      },
    };
  }
  /** Tên chuẩn của một cách gõ khi đã biết danh sách trường có sẵn (known = mảng tên chuẩn hoặc cách gõ bất kỳ). */
  function school(raw, known) { var all = (known || []).concat([raw]); return index(all).canon(raw); }
  function schoolKey(raw) { var p = parse(raw); return p ? p.key : noAccent(raw).toLowerCase().trim(); }

  root.MTNorm = { cls: cls, classKey: classKey, school: school, schoolLocal: schoolLocal, schoolKey: schoolKey, index: index, noAccent: noAccent };
  if (typeof module !== 'undefined') module.exports = root.MTNorm;
})(typeof window !== 'undefined' ? window : globalThis);
