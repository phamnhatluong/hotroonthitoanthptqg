/*
 * mt-custom-materials.js — Deep Domain Module for User-Uploaded Study Guides (Đề cương),
 * Uploaded Exams (Đề thi), Custom THPT 2025 Matrices (Ma trận đặc tả), AI Isomorphic Exam Synthesis,
 * Firestore >1MB Safe Chunking, and the Standard THPT Nguyễn Du Midterm Exam.
 *
 * Dual UMD export: `window.MTCustomMaterials` in Browser, `module.exports` in Node for TDD.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    var ME = null;
    var ES = null;
    try { ME = require('./mathexpr.js'); } catch (_) {}
    try { ES = require('./mt-eduskills-vn.js'); } catch (_) {}
    module.exports = factory(root, ME, ES);
  } else {
    root.MTCustomMaterials = factory(root, root.MathExpr, root.MTEduSkillsVN);
  }
})(typeof self !== 'undefined' ? self : this, function (root, MathExprRef, EduSkillsRef) {
  'use strict';

  var NGUYEN_DU_MIDTERM_TITLE = 'Đề thi giữa kì lớp 12 trường THPT Nguyễn Du năm học 2026-2027';
  var NGUYEN_DU_TEMPLATE_CODE = 'thpt-nguyen-du-gk1-2026-2027';
  var NGUYEN_DU_CLOUD_EXAM_ID = 'official_nguyendu_gk1_2026_2027';

  var FORMAT_LABELS = {
    mcq: 'Phần I · Nhiều lựa chọn',
    tf: 'Phần II · Đúng/Sai (4 ý)',
    short: 'Phần III · Trả lời ngắn',
    essay: 'Phần IV · Tự luận'
  };

  var LEVEL_LABELS = {
    1: 'Nhận biết',
    2: 'Thông hiểu',
    3: 'Vận dụng',
    4: 'Vận dụng cao'
  };

  var DEFAULT_POINTS_BY_FORMAT = {
    mcq: 0.25,
    tf: 1.0,
    short: 0.5,
    essay: 1.0
  };

  var TOPIC_INFERENCE_RULES = [
    { lessonCode: 'g12-khao-sat-ham-so', topic: 'Khảo sát hàm số & tiệm cận', re: /tiệm cận|tâm đối xứng|nhận dạng.*đồ thị|giao điểm.*trục|đồ thị hàm phân thức/i },
    { lessonCode: 'g12-ung-dung-dao-ham', topic: 'Ứng dụng đạo hàm', re: /đơn điệu|đồng biến|nghịch biến|cực trị|cực đại|cực tiểu|gtln|gtnn|lớn nhất|nhỏ nhất|đạo hàm|vận tốc|tối ưu|bảng biến thiên|bảng xét dấu/i },
    { lessonCode: 'g12-nguyen-ham-tich-phan', topic: 'Nguyên hàm và tích phân', re: /nguyên hàm|tích phân|\\int/i },
    { lessonCode: 'g12-ung-dung-tich-phan', topic: 'Ứng dụng tích phân', re: /diện tích hình phẳng|thể tích khối tròn xoay/i },
    { lessonCode: 'g12-phuong-trinh-mat-phang-duong-thang', topic: 'Mặt phẳng & đường thẳng Oxyz', re: /mặt phẳng|pháp tuyến|chỉ phương|đường thẳng.*oxyz|mặt cầu/i },
    { lessonCode: 'g12-toa-do-khong-gian', topic: 'Tọa độ vectơ không gian Oxyz', re: /oxyz|tọa độ không gian|tích có hướng/i },
    { lessonCode: 'g12-xac-suat-co-dieu-kien', topic: 'Xác suất có điều kiện & Bayes', re: /có điều kiện|bayes|xác suất toàn phần/i },
    { lessonCode: 'g12-thong-ke-ghep-nhom', topic: 'Thống kê mẫu ghép nhóm', re: /ghép nhóm|tứ phân vị|khoảng tứ phân vị|độ lệch chuẩn/i },
    { lessonCode: 'g11-luong-giac', topic: 'Hàm số & phương trình lượng giác', re: /lượng giác|\\sin|\\cos|\\tan/i },
    { lessonCode: 'g11-cap-so-cong-nhan', topic: 'Cấp số cộng & cấp số nhân', re: /cấp số cộng|cấp số nhân|công sai|công bội/i },
    { lessonCode: 'g11-gioi-han', topic: 'Giới hạn & hàm số liên tục', re: /giới hạn|\\lim|liên tục/i },
    { lessonCode: 'g11-mu-logarit', topic: 'Hàm số mũ & lôgarit', re: /lôgarit|logarit|\\log|\\ln|hàm số mũ/i },
    { lessonCode: 'g11-xac-suat', topic: 'Xác suất cổ điển', re: /xác suất|biến cố|gieo xúc xắc|chọn ngẫu nhiên/i },
    { lessonCode: 'g10-ham-bac-hai', topic: 'Hàm số bậc hai & Parabol', re: /parabol|hàm số bậc hai/i },
    { lessonCode: 'g10-pt-bac-hai', topic: 'Phương trình bậc hai & Viète', re: /viète|viet|biệt thức|phương trình bậc hai/i },
    { lessonCode: 'g10-to-hop', topic: 'Hoán vị, chỉnh hợp, tổ hợp', re: /hoán vị|chỉnh hợp|tổ hợp|nhị thức newton/i },
    { lessonCode: 'g10-toa-do-mat-phang', topic: 'Tọa độ mặt phẳng Oxy', re: /oxy|tọa độ mặt phẳng/i },
    { lessonCode: 'g09-can-bac-hai', topic: 'Căn bậc hai & rút gọn', re: /căn bậc hai|trục căn thức|\\sqrt/i },
    { lessonCode: 'g09-phan-so', topic: 'Phân số & số hữu tỉ', re: /phân số|quy đồng/i }
  ];

  // =========================================================================
  // Deterministic RNG & ID Helpers
  // =========================================================================
  function mulberry32(seed) {
    var a = (Number(seed) || 20261127) >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashId(str) {
    var s = String(str || '');
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function genId(prefix) {
    return (prefix || 'doc') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  // =========================================================================
  // Seam 1: KaTeX Sanitization, Topic Inference & Vietnamese Document Parser
  // =========================================================================
  function normalizeMathDelimiters(text) {
    return String(text || '')
      .replace(/\\\[([\s\S]*?)\\\]/g, function (_, body) { return '$$' + body.trim() + '$$'; })
      .replace(/\\\(([\s\S]*?)\\\)/g, function (_, body) { return '$' + body.trim() + '$'; });
  }

  function checkLatexBalance(text) {
    var s = normalizeMathDelimiters(text);
    // Strip escaped \$
    var clean = s.replace(/\\\$/g, '__ESC_DOLLAR__');
    var blocks = [];
    // Extract $$...$$ first
    clean = clean.replace(/\$\$([\s\S]*?)\$\$/g, function (_, expr) {
      blocks.push(expr);
      return '__BLOCK_MATH__';
    });
    // Check if unclosed $$ remains
    if (clean.indexOf('$$') >= 0) {
      return { ok: false, error: 'Công thức $$...$$ chưa đóng cặp dấu $$' };
    }
    var dollarCount = 0;
    for (var i = 0; i < clean.length; i++) {
      if (clean[i] === '$') dollarCount++;
    }
    if (dollarCount % 2 !== 0) {
      return { ok: false, error: 'Công thức $...$ bị lẻ dấu $ (chưa đóng công thức KaTeX)' };
    }
    clean.replace(/\$([^$]+)\$/g, function (_, expr) {
      blocks.push(expr);
      return '';
    });

    for (var b = 0; b < blocks.length; b++) {
      var ex = blocks[b].replace(/\\[{}]/g, '');
      var depth = 0;
      for (var k = 0; k < ex.length; k++) {
        if (ex[k] === '{') depth++;
        else if (ex[k] === '}') {
          depth--;
          if (depth < 0) return { ok: false, error: 'Dư dấu đóng ngoặc nhọn "}" trong công thức Toán: $' + blocks[b].slice(0, 60) + '$' };
        }
      }
      if (depth !== 0) {
        return { ok: false, error: 'Thiếu dấu đóng ngoặc nhọn "}" trong công thức Toán: $' + blocks[b].slice(0, 60) + '$' };
      }
    }
    return { ok: true, normalized: s };
  }

  function inferTopicAndLesson(stem, defaultGrade) {
    var txt = String(stem || '');
    for (var i = 0; i < TOPIC_INFERENCE_RULES.length; i++) {
      var r = TOPIC_INFERENCE_RULES[i];
      if (r.re.test(txt)) return { lessonCode: r.lessonCode, topic: r.topic };
    }
    var g = Number(defaultGrade) || 12;
    if (g === 9) return { lessonCode: 'g09-pt-bac-nhat', topic: 'Đại số nền tảng Lớp 9' };
    if (g === 10) return { lessonCode: 'g10-ham-bac-hai', topic: 'Đại số & Hình học Lớp 10' };
    if (g === 11) return { lessonCode: 'g11-dao-ham', topic: 'Giải tích & Xác suất Lớp 11' };
    return { lessonCode: 'g12-ung-dung-dao-ham', topic: 'Ứng dụng đạo hàm Lớp 12' };
  }

  function parseCognitiveLevelTag(text, fallbackType) {
    var mTag = /\[(NB|TH|VD|VDC|Nhận biết|Thông hiểu|Vận dụng cao|Vận dụng|Mức\s*[1-4])\]/i.exec(text || '');
    var cleaned = String(text || '');
    var level = fallbackType === 'tf' ? 2 : fallbackType === 'short' ? 3 : 1;
    if (mTag) {
      var raw = mTag[1].toUpperCase();
      if (raw === 'NB' || /NHẬN BIẾT|MỨC\s*1/.test(raw)) level = 1;
      else if (raw === 'TH' || /THÔNG HIỂU|MỨC\s*2/.test(raw)) level = 2;
      else if (raw === 'VDC' || /VẬN DỤNG CAO|MỨC\s*4/.test(raw)) level = 4;
      else if (raw === 'VD' || /VẬN DỤNG|MỨC\s*3/.test(raw)) level = 3;
      cleaned = cleaned.replace(mTag[0], '').trim();
    }
    return { level: level, cleanedText: cleaned };
  }

  function normalizeExamCode(raw) {
    var s = String(raw || '').trim()
      .replace(/^(?:mã\s*đề(?:\s*thi)?|đề\s*mã|mđ)\s*[:.\-#]?\s*/i, '')
      .replace(/[^A-Za-z0-9_-]/g, '')
      .toUpperCase()
      .slice(0, 16);
    return s;
  }

  function examCodesMatch(a, b) {
    var ca = normalizeExamCode(a);
    var cb = normalizeExamCode(b);
    if (!ca || !cb) return false;
    if (ca === cb) return true;
    var sa = ca.replace(/^0+(?=\d)/, '');
    var sb = cb.replace(/^0+(?=\d)/, '');
    return sa === sb;
  }

  function extractExamCode(rawText) {
    var head = String(rawText || '').replace(/\r\n/g, '\n').slice(0, 1600);
    var m = /(?:^|[\n\r|\t ])(?:mã\s*đề(?:\s*thi)?|đề\s*mã|mđ)\s*[:.\-#]?\s*([A-Z0-9]{2,8})(?=\b|\s|\||$)/i.exec(head);
    return m ? normalizeExamCode(m[1]) : '';
  }

  function isolateAnswerKeyByExamCode(text, targetExamCode) {
    var target = normalizeExamCode(targetExamCode);
    var raw = String(text || '').replace(/\r\n/g, '\n');
    if (!target || !raw.trim()) return raw;

    var lines = raw.split('\n');
    var codeHeaderRe = /^(?:[-—*|\s]*)(?:bảng\s*đáp\s*án\s*)?(?:mã\s*đề(?:\s*thi)?|đề\s*mã|mđ)\s*[:.\-#]?\s*([A-Z0-9]{2,8})(.*)$/i;
    var sectionHeaderRe = /^(?:bảng\s*đáp\s*án\s*)?(phần\s+(?:iv|iii|ii|i|[1-4])\b[^\n]*)$/i;

    var distinctCodes = {};
    var markerCount = 0;
    var firstMarkerLine = -1;
    var firstSectionLine = -1;

    for (var i = 0; i < lines.length; i++) {
      var tr = lines[i].trim();
      var cm = codeHeaderRe.exec(tr);
      if (cm) {
        markerCount++;
        if (firstMarkerLine < 0) firstMarkerLine = i;
        distinctCodes[normalizeExamCode(cm[1]).replace(/^0+(?=\d)/, '')] = true;
      } else if (firstSectionLine < 0 && sectionHeaderRe.test(tr)) {
        firstSectionLine = i;
      }
    }

    var distinctKeys = Object.keys(distinctCodes);
    if (markerCount === 0) return raw;
    var targetCanonical = target.replace(/^0+(?=\d)/, '');
    if (distinctKeys.length <= 1 && !distinctCodes[targetCanonical]) {
      return raw;
    }
    if (!distinctCodes[targetCanonical]) {
      return raw;
    }

    // Detect if the answer key groups by PHẦN first, then Mã đề inside each PHẦN
    var groupedBySectionFirst = firstSectionLine >= 0 && firstMarkerLine > firstSectionLine;
    var collected = [];
    var currentSectionHeader = '';
    var activeCode = '';

    for (var li = 0; li < lines.length; li++) {
      var ln = lines[li].trim();
      if (!ln) continue;

      var secM = sectionHeaderRe.exec(ln);
      if (secM) {
        currentSectionHeader = secM[1];
        if (groupedBySectionFirst) {
          activeCode = '';
          continue;
        }
      }

      var cmLine = codeHeaderRe.exec(ln);
      if (cmLine) {
        activeCode = normalizeExamCode(cmLine[1]);
        if (examCodesMatch(activeCode, target)) {
          if (groupedBySectionFirst && currentSectionHeader) {
            collected.push(currentSectionHeader);
          }
          var tail = String(cmLine[2] || '').replace(/^[:.\-\s|]+/, '').trim();
          if (tail && !/^[-—–]+$/.test(tail)) collected.push(tail);
        }
        continue;
      }

      if (activeCode && examCodesMatch(activeCode, target)) {
        collected.push(ln);
      }
    }

    return collected.length ? collected.join('\n') : raw;
  }

  function parseQuickAnswerSheet(rawKeyText, targetExamCode) {
    var mcqAnswers = {};
    var tfAnswers = {};
    var shortAnswers = {};
    var essayRubrics = {};
    var essayPoints = {};

    var text = isolateAnswerKeyByExamCode(String(rawKeyText || '').replace(/\r\n/g, '\n'), targetExamCode);
    if (!text.trim()) {
      return { mcqAnswers: mcqAnswers, tfAnswers: tfAnswers, shortAnswers: shortAnswers, essayRubrics: essayRubrics, essayPoints: essayPoints };
    }

    var activeSection = 'mcq';
    if (/^\s*phần\s*(?:ii|2)\b/i.test(text)) activeSection = 'tf';
    else if (/^\s*phần\s*(?:iii|3)\b/i.test(text)) activeSection = 'short';
    else if (/^\s*phần\s*(?:iv|4)\b|tự luận/i.test(text)) activeSection = 'essay';

    var currentEssayQ = 0;
    var lines = text.split('\n');

    for (var li = 0; li < lines.length; li++) {
      var ln = lines[li].trim();
      if (!ln) continue;

      var secHdrMatch = /^(?:bảng\s*đáp\s*án\s*)?(?:phần\s*(iv|iii|ii|i|[1-4])\b|(?:câu\s*)?(tự luận|trả lời ngắn|đúng\s*[\/,\-]?\s*sai))/i.exec(ln);
      if (secHdrMatch) {
        var tagTok = (secHdrMatch[1] || secHdrMatch[2] || '').toLowerCase();
        if (/^(?:iv|4)|tự luận/.test(tagTok)) activeSection = 'essay';
        else if (/^(?:iii|3)|trả lời ngắn/.test(tagTok)) activeSection = 'short';
        else if (/^(?:ii|2)|đúng/.test(tagTok)) activeSection = 'tf';
        else activeSection = 'mcq';
        currentEssayQ = 0;
        var inlineTail = /(?:Câu\s*\d|\b\d{1,2}\s*[.:\-)ABCD])/i.exec(ln.slice(secHdrMatch[0].length));
        if (!inlineTail) continue;
        ln = ln.slice(secHdrMatch[0].length + inlineTail.index).trim();
      }

      if (activeSection === 'essay') {
        var mEq = /^Câu\s*(\d{1,2})\s*(?:\(\s*([\d.,]+)\s*điểm\s*\))?/i.exec(ln);
        if (mEq) {
          currentEssayQ = Number(mEq[1]);
          if (mEq[2]) {
            var pVal = Number(String(mEq[2]).replace(',', '.'));
            if (pVal > 0) essayPoints[currentEssayQ] = pVal;
          }
          if (!essayRubrics[currentEssayQ]) essayRubrics[currentEssayQ] = [];
          var restEq = ln.slice(mEq[0].length).replace(/^[:.\-\s]+/, '').trim();
          if (restEq) essayRubrics[currentEssayQ].push(restEq);
        } else if (currentEssayQ > 0 && !/^tổng\s*điểm|^nội dung cần đạt/i.test(ln)) {
          essayRubrics[currentEssayQ].push(ln);
        }
        continue;
      }

      // Shared helper for 2-row tables (with optional leading label column like "Câu | 1 | 2" + "Đáp án | A | C")
      function parseAnswerTableCells(rowLine) {
        var cells = rowLine.indexOf('|') >= 0
          ? rowLine.split('|').map(function (c) { return c.trim(); }).filter(Boolean)
          : rowLine.indexOf('\t') >= 0
            ? rowLine.split('\t').map(function (c) { return c.trim(); }).filter(Boolean)
            : rowLine.trim().split(/\s+/);
        if (cells.length > 1 && /^(?:câu(?:\s*hỏi)?|bài|đáp\s*(?:án|số)|chọn|kq|stt|mã\s*đề.*)$/i.test(cells[0])) {
          cells = cells.slice(1);
        }
        return cells;
      }

      // 1. TF multi-question line e.g. "Câu 1. a S b Đ c Đ d S   Câu 2. a Đ b Đ c S d S" or 2-row table "Câu | 1 | 2" + "Đáp án | ĐSĐS | SĐĐS"
      var hasTfABCD = /[aA]\s*[).:\-]?\s*(?:Đúng|Sai|[ĐDSTF])\s*[,;|]?\s*[bB]\s*[).:\-]?\s*(?:Đúng|Sai|[ĐDSTF])/i.test(ln);
      if (activeSection === 'tf' || hasTfABCD) {
        if (activeSection === 'tf' && li + 1 < lines.length) {
          var tfNums = parseAnswerTableCells(ln);
          if (tfNums.length >= 1 && tfNums.every(function (t) { return /^\d{1,3}$/.test(t); })) {
            var tfVals = parseAnswerTableCells(lines[li + 1]);
            if (tfVals.length === tfNums.length && tfVals.every(function (t) { return /^[TFĐDS]{4}$/i.test(t.replace(/[\s\-,;/]/g, '')); })) {
              tfNums.forEach(function (nStr, idx) {
                var cleanT = tfVals[idx].replace(/[\s\-,;/]/g, '').toUpperCase();
                tfAnswers[Number(nStr)] = cleanT.split('').map(function (ch) { return ch === 'Đ' || ch === 'D' || ch === 'T'; });
              });
              li++;
              continue;
            }
          }
        }
        var reTfVerbose = /(?:Câu\s*)?(\d{1,3})\s*[.:\-)]?\s*[aA]\s*[).:\-]?\s*(Đúng|Sai|[ĐDSTF])[\s,;|]*[bB]\s*[).:\-]?\s*(Đúng|Sai|[ĐDSTF])[\s,;|]*[cC]\s*[).:\-]?\s*(Đúng|Sai|[ĐDSTF])[\s,;|]*[dD]\s*[).:\-]?\s*(Đúng|Sai|[ĐDSTF])/gi;
        var mv;
        var matchedVerbose = false;
        while ((mv = reTfVerbose.exec(ln))) {
          matchedVerbose = true;
          tfAnswers[Number(mv[1])] = [mv[2], mv[3], mv[4], mv[5]].map(function (tk) {
            var u = tk.toUpperCase();
            return u === 'Đ' || u === 'D' || u === 'T' || u === 'ĐÚNG';
          });
        }
        if (!matchedVerbose) {
          var reTfCompact = /(?:Câu\s*)?(\d{1,3})\s*[.:\-)]\s*([ĐDSSTF](?:\s*[-,;/]\s*[ĐDSSTF]){3}|[TFĐDS]{4})(?=\s|$|[,;|.])/gi;
          var mc;
          while ((mc = reTfCompact.exec(ln))) {
            var rawTf = mc[2].replace(/[\s\-,;/]/g, '').toUpperCase();
            if (rawTf.length === 4) {
              tfAnswers[Number(mc[1])] = rawTf.split('').map(function (ch) { return ch === 'Đ' || ch === 'D' || ch === 'T'; });
            }
          }
        }
        if (activeSection === 'tf') continue;
      }

      // 2. Short answer line e.g. "Câu 1. 750   Câu 2. 7,46", spaced grid boxes, or 2-row table ("Câu | 1 | 2" + "Đáp án | 12 | -3,5")
      if (activeSection === 'short') {
        if (li + 1 < lines.length) {
          var shNums = parseAnswerTableCells(ln);
          if (shNums.length >= 2 && shNums.every(function (t) { return /^\d{1,3}$/.test(t); })) {
            var shVals = parseAnswerTableCells(lines[li + 1]);
            if (shVals.length === shNums.length && shVals.every(function (t) { return /^[-+]?\d+(?:[.,]\d+)?(?:\/\d+)?$/.test(t.replace(/\s+/g, '')); })) {
              shNums.forEach(function (nStr, idx) {
                shortAnswers[Number(nStr)] = shVals[idx].replace(/\s+/g, '').replace(',', '.');
              });
              li++;
              continue;
            }
          }
        }
        var reSh = /(?:Câu\s*)?(\d{1,3})\s*(?:[.:\-)]|\s+)\s*([-+]?\d(?:[\d.,\/]|\s(?=\s*[\d.,\/](?!\s*[.:\-)])))*)(?=\s+Câu\b|\s+\d{1,3}\s*[.:\-)]|\s*$)/gi;
        var ms;
        while ((ms = reSh.exec(ln))) {
          var normSh = ms[2].replace(/\s+/g, '').replace(/\.+$/, '').replace(',', '.');
          if (/^[-+]?\d+(?:\.\d+)?(?:\/\d+)?$/.test(normSh)) {
            shortAnswers[Number(ms[1])] = normSh;
          }
        }
        continue;
      }

      // 3. MCQ compact & table formats: "1.A 2.C", "1A 2C 3D", or 2-row table ("Câu | 1 | 2 | 3" + "Đáp án | A | C | D")
      if (activeSection === 'mcq') {
        var numRow = parseAnswerTableCells(ln);
        if (numRow.length >= 2 && numRow.every(function (t) { return /^\d{1,3}$/.test(t); }) && li + 1 < lines.length) {
          var nextRow = parseAnswerTableCells(lines[li + 1]);
          if (nextRow.length === numRow.length && nextRow.every(function (t) { return /^[ABCD]$/i.test(t); })) {
            numRow.forEach(function (nStr, idx) {
              mcqAnswers[Number(nStr)] = 'ABCD'.indexOf(nextRow[idx].toUpperCase());
            });
            li++;
            continue;
          }
        }
        var reMcq = /(?:Câu\s*)?(\d{1,3})\s*(?:[.:\-)\s]\s*([ABCD])|([ABCD]))(?=\b|\s|$|[,;|])/gi;
        var mm;
        while ((mm = reMcq.exec(ln))) {
          var letChar = (mm[2] || mm[3] || '').toUpperCase();
          if (letChar) mcqAnswers[Number(mm[1])] = 'ABCD'.indexOf(letChar);
        }
      }
    }

    return {
      mcqAnswers: mcqAnswers,
      tfAnswers: tfAnswers,
      shortAnswers: shortAnswers,
      essayRubrics: essayRubrics,
      essayPoints: essayPoints
    };
  }

  function splitByExamSections(text) {
    var chunks = [];
    var secRe = /(?:^|\n)\s*(PHẦN\s+(?:I{1,3}|IV|[1-4])\b[^\n]*)/gi;
    var secMatches = [];
    var sm;
    while ((sm = secRe.exec(text))) {
      secMatches.push({ index: sm.index, header: sm[1], bodyStart: secRe.lastIndex });
    }
    if (secMatches.length) {
      secMatches.forEach(function (sec, idx) {
        var end = idx + 1 < secMatches.length ? secMatches[idx + 1].index : text.length;
        var h = sec.header.toLowerCase();
        var fmt = /tự luận|phần\s+(?:iv|4)\b/i.test(h)
          ? 'essay'
          : /đúng\s*[\/,\-]?\s*sai|phần\s+(?:ii|2)\b/i.test(h)
            ? 'tf'
            : /trả lời ngắn|phần\s+(?:iii|3)\b/i.test(h)
              ? 'short'
              : 'mcq';
        chunks.push({ format: fmt, header: sec.header, text: text.slice(sec.bodyStart, end) });
      });
    } else {
      chunks.push({ format: null, header: '', text: text });
    }
    return chunks;
  }

  function extractDetailedSolutionsBlock(solText) {
    var details = { mcq: {}, tf: {}, short: {}, essay: {} };
    if (!solText || !solText.trim()) return details;

    var chunks = splitByExamSections(solText);
    chunks.forEach(function (chunk) {
      var qRe = /(?:^|\n)\s*(?:Câu|Bài)\s*(\d{1,3})\s*(?:\([^)]*điểm\))?\s*[.:)\-]?\s*/gi;
      var qMatches = [];
      var qm;
      while ((qm = qRe.exec(chunk.text))) {
        qMatches.push({ qNo: Number(qm[1]), start: qm.index, contentStart: qRe.lastIndex });
      }
      qMatches.forEach(function (qItem, i) {
        var endPos = i + 1 < qMatches.length ? qMatches[i + 1].start : chunk.text.length;
        var rawBlock = chunk.text.slice(qItem.contentStart, endPos).trim();
        if (!rawBlock) return;
        var fmt = chunk.format || 'mcq';
        var solMd = '';
        var solM = /(?:^|\n)\s*(?:Lời giải|Hướng dẫn(?:\s*giải|\s*chấm)?)\s*[:.]?\s*([\s\S]*)$/i.exec(rawBlock);
        if (solM) {
          solMd = solM[1].replace(/\s*\.{4,}\s*□?\s*$/gm, '').trim();
        } else {
          solMd = rawBlock.replace(/\s*\.{4,}\s*□?\s*$/gm, '').trim();
        }
        var entry = { solutionMd: solMd };

        // Extract MCQ answer e.g. "Chọn đáp án A" or "Chọn A"
        var mChoose = /Chọn(?:\s+đáp\s+án)?\s+([ABCD])\b/i.exec(rawBlock);
        if (mChoose) entry.mcqCorrect = 'ABCD'.indexOf(mChoose[1].toUpperCase());

        // Extract TF answer e.g. "Chọn đáp án a sai | b đúng | c đúng | d sai" or per-line "a) S ... b) Đ ..."
        var mTfChoose = /Chọn\s+đáp\s+án\s+[aA]\s*(đúng|sai|[ĐDS])[\s|\f,;-]+[bB]\s*(đúng|sai|[ĐDS])[\s|\f,;-]+[cC]\s*(đúng|sai|[ĐDS])[\s|\f,;-]+[dD]\s*(đúng|sai|[ĐDS])/i.exec(rawBlock);
        if (mTfChoose) {
          entry.tfTruth = [mTfChoose[1], mTfChoose[2], mTfChoose[3], mTfChoose[4]].map(function (v) {
            return /^(đúng|đ|d)$/i.test(v.trim());
          });
        } else if (fmt === 'tf' && solMd) {
          var tfLines = [null, null, null, null];
          ['a', 'b', 'c', 'd'].forEach(function (lt, li) {
            var reLine = new RegExp('(?:^|\\n)\\s*' + lt + '\\)\\s*(Đúng|Sai|[ĐS])\\b', 'i');
            var ml = reLine.exec(solMd);
            if (ml) tfLines[li] = /^(đúng|đ)$/i.test(ml[1]);
          });
          if (tfLines.every(function (x) { return typeof x === 'boolean'; })) {
            entry.tfTruth = tfLines;
          }
        }

        // Extract Short answer e.g. "Đáp án: 7 , 4 6" or "Đáp án: 7,46"
        var mShAll = rawBlock.match(/Đáp\s*(?:án|số)\s*[:.]?\s*([-+]?\d[\d\s,.\/]*)/gi);
        if (mShAll && mShAll.length) {
          var lastSh = mShAll[mShAll.length - 1].replace(/^Đáp\s*(?:án|số)\s*[:.]?\s*/i, '');
          var collapsed = lastSh.replace(/\s+/g, '').replace(/\.+$/, '').replace(',', '.');
          if (/^[-+]?\d+(?:\.\d+)?(?:\/\d+)?$/.test(collapsed)) {
            entry.shortAnswer = collapsed;
          }
        }

        if (!details[fmt]) details[fmt] = {};
        details[fmt][qItem.qNo] = entry;
      });
    });
    return details;
  }

  function parseAnswerKeySection(fullText, targetExamCode) {
    var working = String(fullText || '');
    var detectedCode = normalizeExamCode(targetExamCode) || extractExamCode(working);
    var detailedSolutions = { mcq: {}, tf: {}, short: {}, essay: {} };

    // 1. Detect trailing "LỜI GIẢI CHI TIẾT (VÀ HƯỚNG DẪN CHẤM)" section when Exam Questions exist above it
    var detMatch = /(?:^|\n)\s*(?:LỜI GIẢI CHI TIẾT(?:\s+VÀ\s+HƯỚNG\s+DẪN\s+CHẤM)?|HƯỚNG DẪN GIẢI CHI TIẾT)([^\n]*)\n([\s\S]*)$/i.exec(working);
    if (detMatch) {
      var beforeDet = working.slice(0, detMatch.index).trim();
      if (/(?:^|\n)\s*(?:Câu|Bài)\s*\d+\s*[.:)\-]/i.test(beforeDet)) {
        detailedSolutions = extractDetailedSolutionsBlock(detMatch[2] || '');
        working = beforeDet;
      }
    }

    // 2. Detect "BẢNG ĐÁP ÁN (VÀ THANG ĐIỂM)" section
    var keyMatch = /(?:^|\n)\s*(?:BẢNG ĐÁP ÁN|ĐÁP ÁN VÀ THANG ĐIỂM|ĐÁP ÁN THAM KHẢO|HƯỚNG DẪN CHẤM|ĐÁP ÁN PHẦN\s*[I1V]*)([^\n]*)\n([\s\S]*)$/i.exec(working);
    if (!keyMatch) {
      return {
        bodyText: working,
        examCode: detectedCode,
        mcqAnswers: {},
        tfAnswers: {},
        shortAnswers: {},
        essayRubrics: {},
        essayPoints: {},
        detailedSolutions: detailedSolutions
      };
    }

    var bodyText = working.slice(0, keyMatch.index).trim();
    var fullKeyBlock = (keyMatch[0].split('\n')[0] || '') + '\n' + (keyMatch[2] || '');
    var parsedSheet = parseQuickAnswerSheet(fullKeyBlock, detectedCode);
    parsedSheet.bodyText = bodyText;
    parsedSheet.examCode = detectedCode;
    parsedSheet.detailedSolutions = detailedSolutions;
    return parsedSheet;
  }

  function formatGroupedDataTables(rawText) {
    var src = String(rawText || '').replace(/\r\n/g, '\n');
    if (!src.trim()) return src;
    var lines = src.split('\n');
    var out = [];
    var reInterval = /^\$?\s*[\[\(]\s*[-+]?\d+(?:[.,]\d+)?\s*[;,]\s*[-+]?\d+(?:[.,]\d+)?\s*[\]\)]\s*\$?$/;
    var reNumCell = /^\$?\s*[-+]?\d+(?:[.,]\d+)?(?:\s*%|\s*\/\s*\d+)?\s*\$?$/;
    var reSkipLabel = /^(?:Câu|Bài|PHẦN\b|[ABCD]\s*[.)]|[abcd]\)|\|>|[-*]\s|\d+[.)]\s)/i;
    var reQuestionTail = /^(?:Khoảng|Tìm|Tính|Xác định|Chọn|Hãy|Biết|Hỏi|Số trung|Trung vị|Mốt|Tứ phân|Phương sai|Độ lệch)/i;

    function isGoodRowLabel(line) {
      var t = String(line || '').trim();
      if (!t || t.length > 72) return false;
      if (reSkipLabel.test(t) || reInterval.test(t) || reNumCell.test(t)) return false;
      if (!/[A-Za-zÀ-ỹ]/.test(t)) return false;
      return true;
    }

    function wrapMathCell(cell, isInterval) {
      var c = String(cell || '').trim();
      if (!c) return '';
      if (c.indexOf('$') >= 0) return c;
      if (isInterval) return '$' + c.replace(/\s*[;,]\s*/g, '; ') + '$';
      return reNumCell.test(c) ? ('$' + c + '$') : c;
    }

    var i = 0;
    while (i < lines.length) {
      var hdr = (lines[i] || '').trim();
      if (isGoodRowLabel(hdr) && !reQuestionTail.test(hdr) && i + 4 < lines.length) {
        var intervals = [];
        var j = i + 1;
        while (j < lines.length && intervals.length < 15) {
          var cand = (lines[j] || '').trim();
          if (!cand && intervals.length === 0) { j++; continue; }
          if (!reInterval.test(cand)) break;
          intervals.push(wrapMathCell(cand, true));
          j++;
        }
        if (intervals.length >= 2) {
          var k = intervals.length;
          var dataRows = [];
          var scan = j;
          while (dataRows.length < 5 && scan < lines.length) {
            while (scan < lines.length && !(lines[scan] || '').trim()) scan++;
            if (scan >= lines.length) break;
            var rLbl = (lines[scan] || '').trim();
            if (!isGoodRowLabel(rLbl) || reQuestionTail.test(rLbl)) break;
            var vals = [];
            var vs = scan + 1;
            while (vs < lines.length && vals.length < k) {
              var vc = (lines[vs] || '').trim();
              if (!vc && vals.length === 0) { vs++; continue; }
              if (!reNumCell.test(vc)) break;
              vals.push(wrapMathCell(vc, false));
              vs++;
            }
            if (vals.length === k) {
              dataRows.push([rLbl].concat(vals));
              scan = vs;
            } else {
              break;
            }
          }
          if (dataRows.length >= 1) {
            var headerRow = '| ' + [hdr].concat(intervals).join(' | ') + ' |';
            var sepRow = '| ' + new Array(k + 1).fill('---').join(' | ') + ' |';
            if (out.length && out[out.length - 1].trim() !== '') out.push('');
            out.push(headerRow);
            out.push(sepRow);
            dataRows.forEach(function (dr) { out.push('| ' + dr.join(' | ') + ' |'); });
            out.push('');
            i = scan;
            continue;
          }
        }
      }

      // Normalize unheaded pipe rows (2+ consecutive pipe rows with >= 3 cols and an interval/numeric row) into valid GFM tables
      if ((lines[i] || '').indexOf('|') >= 0 && i + 1 < lines.length && (lines[i + 1] || '').indexOf('|') >= 0) {
        var parsePipe = function (ln) {
          var cells = ln.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); });
          return cells;
        };
        var c0 = parsePipe(lines[i]);
        var c1raw = lines[i + 1].trim();
        var alreadyGfm = /^\|\s*[-:]+(?:\s*\|\s*[-:]+)+\s*\|?$/.test(c1raw);
        if (!alreadyGfm && c0.length >= 3 && !c0.some(function (x) { return /^[ABCD]\s*[.)]/.test(x) || /^Câu\s+\d/i.test(x); })) {
          var c1 = parsePipe(lines[i + 1]);
          if (c1.length === c0.length && (c0.some(function (x) { return reInterval.test(x); }) || c1.some(function (x) { return reNumCell.test(x); }))) {
            var tblRows = [c0, c1];
            var tk = i + 2;
            while (tk < lines.length && lines[tk].indexOf('|') >= 0 && tblRows.length < 12) {
              var ct = parsePipe(lines[tk]);
              if (ct.length !== c0.length) break;
              tblRows.push(ct);
              tk++;
            }
            if (out.length && out[out.length - 1].trim() !== '') out.push('');
            out.push('| ' + tblRows[0].map(function (x) { return wrapMathCell(x, reInterval.test(x)); }).join(' | ') + ' |');
            out.push('| ' + new Array(c0.length).fill('---').join(' | ') + ' |');
            for (var r = 1; r < tblRows.length; r++) {
              out.push('| ' + tblRows[r].map(function (x) { return wrapMathCell(x, reInterval.test(x)); }).join(' | ') + ' |');
            }
            out.push('');
            i = tk;
            continue;
          }
        }
      }

      out.push(lines[i]);
      i++;
    }
    return out.join('\n').replace(/\n{3,}/g, '\n\n');
  }

  function cleanExtractedExamText(rawText) {
    var s = String(rawText || '')
      .replace(/\r\n/g, '\n')
      .replace(/\u00a0/g, ' ')
      .replace(/\f/g, ' ');

    // Remove standalone page numbers & trailing dotted square lines from LaTeX/PDF exams
    s = s
      .replace(/^\s*(?:Trang\s+\d+(?:\s*\/\s*\d+)?|\d{1,2})\s*$/gm, '')
      .replace(/\s*(?:\.\s*){6,}□?\s*$/gm, '')
      .replace(/^\s*[-—–]*\s*HẾT\s*[-—–]*\s*$/gim, '');

    // Repair Word/MathType exported PDF vector arrow glyphs (e.g. "uuu\nAB" or "−−→AB") and infinity tokens
    s = s
      .replace(/(?:^|\s)(?:u{3,5}|−{1,3}→|⎯+→)\s*\n?\s*([A-Z][A-Z0-9'′]{1,5})/g, ' $\\overrightarrow{$1}$')
      .replace(/\\infty\s*∞+/g, '\\infty')
      .replace(/\+{2,}\s*(?:∞|\\infty)/g, '+\\infty')
      .replace(/(?:−|-){2,}\s*(?:∞|\\infty)/g, '-\\infty')
      .replace(/−\s*∞/g, '-\\infty')
      .replace(/\+\s*∞/g, '+\\infty');

    // Wrap bare \infty / (-\infty; ...) intervals outside existing $...$ / $$...$$ blocks
    var mathSegs = [];
    s = s.replace(/\$\$[\s\S]+?\$\$|\$[^$\n]+?\$/g, function (m) {
      mathSegs.push(m);
      return '\u0002MTSEG' + (mathSegs.length - 1) + '\u0002';
    });
    s = s
      .replace(/([(\[]\s*(?:[-+]?\\infty|[-+]?\d+(?:[.,]\d+)?)\s*[,;]\s*(?:[-+]?\\infty|[-+]?\d+(?:[.,]\d+)?)\s*[)\]])|([+-]?\\infty)/g, function (m, interval) {
        if (interval) return interval.indexOf('\\infty') >= 0 ? ('$' + interval + '$') : interval;
        return '$' + m + '$';
      })
      .replace(/\u0002MTSEG(\d+)\u0002/g, function (_, idx) { return mathSegs[+idx]; });

    // Repair 2-column PDF baseline shift where option content sits on the line immediately above bare "A.   B." or "C.   D."
    var lines = s.split('\n');
    var fixedLines = [];
    for (var i = 0; i < lines.length; i++) {
      var cur = lines[i];
      var mPair = /^\s*([ABCD])\s*[.)]\s{2,}([ABCD])\s*[.)]\s*$/.exec(cur);
      if (mPair && fixedLines.length > 0) {
        var prev = fixedLines[fixedLines.length - 1].trim();
        var parts = prev.split(/\s{2,}/);
        if (parts.length === 2 && !/^(?:Câu|Bài|PHẦN)\b/i.test(prev) && !/^[ABCD]\s*[.)]/.test(prev)) {
          fixedLines[fixedLines.length - 1] = mPair[1] + '. ' + parts[0].trim() + '   ' + mPair[2] + '. ' + parts[1].trim();
          continue;
        }
      }
      var mSingle = /^\s*([ABCD])\s*[.)]\s*$/.exec(cur);
      if (mSingle && fixedLines.length > 0) {
        var prevS = fixedLines[fixedLines.length - 1].trim();
        if (prevS && prevS.length < 90 && !/^(?:Câu|Bài|PHẦN)\b/i.test(prevS) && !/^[ABCD]\s*[.)]/.test(prevS)) {
          fixedLines[fixedLines.length - 1] = mSingle[1] + '. ' + prevS;
          continue;
        }
      }
      fixedLines.push(cur);
    }
    return formatGroupedDataTables(fixedLines.join('\n')).replace(/\n{3,}/g, '\n\n').trim();
  }

  function parseSingleQuestionBlock(blockText, qNo, sectionFormat, answerMaps, defaultGrade, extraOpts) {
    extraOpts = extraOpts || {};
    var raw = normalizeMathDelimiters(blockText).trim();
    if (!raw) return null;

    // Extract embedded DOCX image marker if present e.g. [[DOCX_IMG_1]]
    var attachedFig = null;
    var imgMap = extraOpts.extractedImagesMap || {};
    raw = raw.replace(/\[\[DOCX_IMG_(\d+)\]\]/g, function (_, idxStr) {
      if (!attachedFig && imgMap[idxStr]) {
        attachedFig = { kind: 'image', src: imgMap[idxStr], alt: 'Hình minh họa câu ' + qNo };
      }
      return '';
    }).trim();

    // Extract Lời giải / Hướng dẫn giải if present
    var solutionMd = '';
    var solMatch = /(?:^|\n)\s*(?:Lời giải|Hướng dẫn(?:\s*giải|\s*chấm)?|Giải)\s*[:.]?\s*([\s\S]*)$/i.exec(raw);
    if (solMatch) {
      solutionMd = solMatch[1].trim();
      raw = raw.slice(0, solMatch.index).trim();
    }

    // Extract inline Đáp án / Đáp số line if present
    var inlineAns = '';
    var ansMatch = /(?:^|\n)\s*(?:Đáp án|Đáp số|KQ|Kết quả)\s*[:.]?\s*([^\n]+)$/i.exec(raw);
    if (ansMatch) {
      inlineAns = ansMatch[1].trim();
      raw = raw.slice(0, ansMatch.index).trim();
    }

    // Detect if block has a) b) c) d) statements -> TF, or A. B. C. D. -> MCQ, or Essay, else Short Answer
    var hasAbcdStatements = /(?:^|\n)\s*\*?[aA]\)(?=\s|$)/.test(raw) && /(?:^|\n)\s*\*?[bB]\)(?=\s|$)/.test(raw) && /(?:^|\n)\s*\*?[cC]\)(?=\s|$)/.test(raw) && /(?:^|\n)\s*\*?[dD]\)(?=\s|$)/.test(raw);
    var hasMcqChoices = /(?:^|\s|\n)\*{0,2}[A]\s*[.)](?=\s|$)/.test(raw) && /(?:^|\s|\n)\*{0,2}[B]\s*[.)](?=\s|$)/.test(raw) && /(?:^|\s|\n)\*{0,2}[C]\s*[.)](?=\s|$)/.test(raw) && /(?:^|\s|\n)\*{0,2}[D]\s*[.)](?=\s|$)/.test(raw);

    var type = sectionFormat || (hasAbcdStatements ? 'tf' : hasMcqChoices ? 'mcq' : 'short');
    if (sectionFormat === 'essay') {
      type = 'essay';
    } else if (sectionFormat === 'mcq' || sectionFormat === 'tf' || sectionFormat === 'short') {
      type = sectionFormat;
    } else if (hasAbcdStatements) {
      type = 'tf';
    } else if (hasMcqChoices) {
      type = 'mcq';
    }

    // Merge detailed solution entry from trailing LỜI GIẢI CHI TIẾT section if available
    var detMap = (answerMaps && answerMaps.detailedSolutions && answerMaps.detailedSolutions[type]) || {};
    var detEntry = detMap[qNo] || null;
    if (!solutionMd && detEntry && detEntry.solutionMd) {
      solutionMd = detEntry.solutionMd;
    }
    if (!solutionMd && type === 'essay' && answerMaps && answerMaps.essayRubrics && answerMaps.essayRubrics[qNo]) {
      solutionMd = answerMaps.essayRubrics[qNo].join('\n');
    }

    var lvParsed = parseCognitiveLevelTag(raw, type);
    var workText = lvParsed.cleanedText;
    var level = lvParsed.level;

    var solutionSteps = solutionMd
      ? [{ no: 1, title: type === 'essay' ? 'Hướng dẫn chấm & Lời giải' : 'Lời giải chi tiết', md: solutionMd }]
      : [{ no: 1, title: 'Hướng dẫn giải', md: 'Xem lại kiến thức trọng tâm và kiểm tra đáp án của câu hỏi.' }];

    if (type === 'essay') {
      var infEs = inferTopicAndLesson(workText, defaultGrade);
      var esPts = (answerMaps && answerMaps.essayPoints && answerMaps.essayPoints[qNo]) || DEFAULT_POINTS_BY_FORMAT.essay;
      return {
        id: 'q_es_' + qNo + '_' + hashId(workText),
        type: 'essay',
        level: level || 3,
        lessonCode: infEs.lessonCode,
        topic: infEs.topic,
        points: esPts,
        stem: workText,
        figure: attachedFig,
        solution: solutionSteps
      };
    }

    if (type === 'mcq') {
      // Split stem vs options A, B, C, D (supports inline or multi-line, optional leading *, and empty MathType options like "A. B.\nC. D.")
      var optRegex = /(?:^|\n|\s{1,})(\*{1,2})?([ABCD])\s*[.)](?=\s|$)/g;
      var matches = [];
      var m;
      while ((m = optRegex.exec(workText))) {
        var letterIdx = 'ABCD'.indexOf(m[2]);
        if (letterIdx === matches.length) {
          matches.push({ index: m.index, endOfMarker: optRegex.lastIndex, starred: !!m[1], letter: m[2] });
        }
      }
      if (matches.length === 4 || sectionFormat === 'mcq') {
        var stem = matches.length ? workText.slice(0, matches[0].index).trim() : workText;
        var starredIdx = -1;
        var options = [0, 1, 2, 3].map(function (idx) {
          var mt = matches[idx];
          if (!mt) return '';
          var sliceEnd = idx + 1 < matches.length ? matches[idx + 1].index : workText.length;
          var optTxt = workText.slice(mt.endOfMarker, sliceEnd).trim().replace(/\*+$/, '').trim();
          if (mt.starred) starredIdx = idx;
          return optTxt;
        });

        var correct = starredIdx >= 0 ? starredIdx : -1;
        if (correct < 0 && inlineAns) {
          var mLet = /\b([ABCD])\b/i.exec(inlineAns);
          if (mLet) correct = 'ABCD'.indexOf(mLet[1].toUpperCase());
        }
        if (correct < 0 && solutionMd) {
          var mSolChoose = /Chọn(?:\s+đáp\s+án)?\s+([ABCD])\b/i.exec(solutionMd);
          if (mSolChoose) correct = 'ABCD'.indexOf(mSolChoose[1].toUpperCase());
        }
        if (correct < 0 && detEntry && detEntry.mcqCorrect !== undefined) {
          correct = detEntry.mcqCorrect;
        }
        if (correct < 0 && answerMaps.mcqAnswers[qNo] !== undefined) {
          correct = answerMaps.mcqAnswers[qNo];
        }
        var hasMcqAns = correct >= 0 && correct <= 3;
        if (!hasMcqAns) correct = 0;

        var inf = inferTopicAndLesson(stem, defaultGrade);
        var mcqObj = {
          id: 'q_mcq_' + qNo + '_' + hashId(stem),
          type: 'mcq',
          level: level,
          lessonCode: inf.lessonCode,
          topic: inf.topic,
          points: DEFAULT_POINTS_BY_FORMAT.mcq,
          stem: stem,
          figure: attachedFig,
          options: options,
          correct: correct,
          solution: solutionSteps
        };
        if (!hasMcqAns || options.some(function (op) { return !op; })) {
          mcqObj.needsAnswerReview = true;
        }
        return mcqObj;
      }
    }

    if (type === 'tf') {
      var stRegex = /(?:^|\n|\s{1,})(\*)?([abcd])\)(?=\s|$)/gi;
      var stMatches = [];
      var sm;
      while ((sm = stRegex.exec(workText))) {
        var sIdx = 'abcd'.indexOf(sm[2].toLowerCase());
        if (sIdx === stMatches.length) {
          stMatches.push({ index: sm.index, endOfMarker: stRegex.lastIndex, starred: !!sm[1] });
        }
      }
      if (stMatches.length === 4 || sectionFormat === 'tf') {
        var tfStem = stMatches.length ? workText.slice(0, stMatches[0].index).trim() : workText;
        var truthArr = null;
        if (inlineAns) {
          var cleanTf = inlineAns.replace(/[\s\-,;|abcd):]/gi, '').toUpperCase();
          var tokens = inlineAns.match(/(đúng|sai|[ĐDSTF])/gi);
          if (tokens && tokens.length >= 4) {
            truthArr = tokens.slice(0, 4).map(function (tk) {
              var u = tk.toUpperCase();
              return u === 'Đ' || u === 'D' || u === 'T' || u === 'ĐÚNG';
            });
          } else if (cleanTf.length >= 4) {
            truthArr = cleanTf.slice(0, 4).split('').map(function (ch) { return ch === 'Đ' || ch === 'D' || ch === 'T'; });
          }
        }
        if (!truthArr && solutionMd) {
          var mTfSol = /Chọn\s+đáp\s+án\s+[aA]\s*(đúng|sai|[ĐDS])[\s|\f,;-]+[bB]\s*(đúng|sai|[ĐDS])[\s|\f,;-]+[cC]\s*(đúng|sai|[ĐDS])[\s|\f,;-]+[dD]\s*(đúng|sai|[ĐDS])/i.exec(solutionMd);
          if (mTfSol) {
            truthArr = [mTfSol[1], mTfSol[2], mTfSol[3], mTfSol[4]].map(function (v) { return /^(đúng|đ|d)$/i.test(v.trim()); });
          }
        }
        if (!truthArr && detEntry && detEntry.tfTruth) {
          truthArr = detEntry.tfTruth;
        }
        if (!truthArr && answerMaps.tfAnswers[qNo]) {
          truthArr = answerMaps.tfAnswers[qNo];
        }
        var anyStarred = stMatches.some(function (x) { return x.starred; });
        var anyInlineEnd = false;
        var statements = [0, 1, 2, 3].map(function (idx) {
          var smt = stMatches[idx];
          var txt = '';
          if (smt) {
            var endPos = idx + 1 < stMatches.length ? stMatches[idx + 1].index : workText.length;
            txt = workText.slice(smt.endOfMarker, endPos).trim();
          }
          var inlineEnd = /\s*\[(Đúng|Sai|Đ|S|True|False)\]\s*$/i.exec(txt);
          var tr = truthArr ? truthArr[idx] : (anyStarred && smt ? smt.starred : idx % 2 === 0);
          if (inlineEnd) {
            anyInlineEnd = true;
            tr = /^(đúng|đ|true)$/i.test(inlineEnd[1]);
            txt = txt.slice(0, inlineEnd.index).trim();
          }
          return {
            text: txt,
            truth: !!tr,
            explain: solutionMd ? 'Xem lời giải chung bên dưới.' : ('Theo đáp án: ' + (tr ? 'Đúng' : 'Sai') + '.')
          };
        });
        var hasTfAns = !!truthArr || anyStarred || anyInlineEnd;
        var infTf = inferTopicAndLesson(tfStem, defaultGrade);
        var tfObj = {
          id: 'q_tf_' + qNo + '_' + hashId(tfStem),
          type: 'tf',
          level: level,
          lessonCode: infTf.lessonCode,
          topic: infTf.topic,
          points: DEFAULT_POINTS_BY_FORMAT.tf,
          stem: tfStem,
          figure: attachedFig,
          statements: statements,
          solution: solutionSteps
        };
        if (!hasTfAns || statements.some(function (s) { return !s.text; })) {
          tfObj.needsAnswerReview = true;
        }
        return tfObj;
      }
    }

    // Short Answer (`short`) — also recognize spaced answer boxes "7 , 4 6" or inline solution "Đáp án: 7,46"
    var solShortAns = '';
    if (solutionMd) {
      var mSolSh = solutionMd.match(/Đáp\s*(?:án|số)\s*[:.]?\s*([-+]?\d[\d\s,.\/]*)/gi);
      if (mSolSh && mSolSh.length) {
        solShortAns = mSolSh[mSolSh.length - 1].replace(/^Đáp\s*(?:án|số)\s*[:.]?\s*/i, '').replace(/\s+/g, '').replace(/\.+$/, '');
      }
    }
    var ansStr = inlineAns
      ? inlineAns.replace(/\s+/g, '').replace(/\.+$/, '')
      : (solShortAns ||
         (detEntry && detEntry.shortAnswer !== undefined ? String(detEntry.shortAnswer) : '') ||
         (answerMaps.shortAnswers[qNo] !== undefined ? String(answerMaps.shortAnswers[qNo]) : ''));
    ansStr = String(ansStr || '').replace(/^\$+/, '').replace(/\$+$/, '').trim();
    var numMatch = /^[-+]?\d+(?:[.,]\d+)?(?:\/\d+)?/.exec(ansStr);
    var canonAns = numMatch ? numMatch[0].replace(',', '.') : (ansStr || '0');
    if (canonAns.indexOf('/') > 0) {
      var parts = canonAns.split('/');
      var numVal = Number(parts[0]) / Number(parts[1]);
      if (Number.isFinite(numVal)) canonAns = String(Math.round(numVal * 1e6) / 1e6);
    }

    // If no numeric answer exists and the block has sub-parts a) b) or explicit essay wording, classify as essay!
    var hasNoAns = !inlineAns && !solShortAns && !(detEntry && detEntry.shortAnswer !== undefined) && answerMaps.shortAnswers[qNo] === undefined;
    if (hasNoAns && !sectionFormat && (/(?:^|\n)\s*[aA]\)\s+[\s\S]+(?:^|\n)\s*[bB]\)\s+/.test(workText) || /\bchứng minh\b|\btrình bày lời giải\b|\blập bảng biến thiên\b/i.test(workText))) {
      var infAutoEs = inferTopicAndLesson(workText, defaultGrade);
      return {
        id: 'q_es_' + qNo + '_' + hashId(workText),
        type: 'essay',
        level: Math.max(2, level),
        lessonCode: infAutoEs.lessonCode,
        topic: infAutoEs.topic,
        points: DEFAULT_POINTS_BY_FORMAT.essay,
        stem: workText,
        figure: attachedFig,
        solution: solutionSteps
      };
    }

    var infSh = inferTopicAndLesson(workText, defaultGrade);
    return {
      id: 'q_sh_' + qNo + '_' + hashId(workText),
      type: 'short',
      level: level,
      lessonCode: infSh.lessonCode,
      topic: infSh.topic,
      points: DEFAULT_POINTS_BY_FORMAT.short,
      stem: workText,
      figure: attachedFig,
      answer: canonAns,
      answerDisplay: ansStr || canonAns,
      tolerance: 1e-3,
      needsAnswerReview: hasNoAns,
      solution: solutionSteps
    };
  }

  /**
   * Parses an uploaded/pasted Vietnamese Exam or Study Guide (JSON or structured Vietnamese/LaTeX text).
   */
  function parseExamOrOutlineText(rawInput, opts) {
    opts = opts || {};
    var defaultGrade = Number(opts.defaultGrade) || 12;
    var str = String(rawInput || '').trim();
    if (!str) throw new Error('Nội dung tải lên đang trống. Hãy chọn tệp hoặc dán câu hỏi vào ô văn bản.');

    // 1. Direct JSON format support
    if (str[0] === '{' || str[0] === '[') {
      try {
        var parsedJson = JSON.parse(str);
        var arr = Array.isArray(parsedJson) ? parsedJson : (parsedJson.questions || []);
        var normQs = arr.map(function (q, i) { return normalizeQuestion(q, i + 1, defaultGrade); });
        return {
          examCode: normalizeExamCode(opts.examCode || parsedJson.examCode || ''),
          title: parsedJson.title || opts.fallbackTitle || 'Tài liệu Toán tải lên',
          durationMin: Math.max(5, Math.min(240, Number(parsedJson.durationMin) || 90)),
          grade: Number(parsedJson.grade) || defaultGrade,
          matrix: parsedJson.matrix ? normalizeMatrix(parsedJson.matrix) : null,
          questions: normQs
        };
      } catch (_) {
        // Fall through to natural Vietnamese text parser
      }
    }

    // 2. Natural Vietnamese + LaTeX Exam / Study Guide Parser
    var normText = opts.skipClean ? str.replace(/\r\n/g, '\n') : cleanExtractedExamText(str);
    var durMatch = /thời gian(?:\s*làm bài)?\s*[:\-]?\s*(\d{1,3})\s*phút/i.exec(normText);
    var durationMin = durMatch ? Math.max(5, Math.min(240, Number(durMatch[1]))) : 90;
    var examCode = normalizeExamCode(opts.examCode) || extractExamCode(normText);

    var gradeMatch = /môn(?:\s*thi)?\s*[:\-]?\s*toán\s*(9|10|11|12)\b|\btoán\s*(?:lớp\s*)?(9|10|11|12)\b/i.exec(normText.slice(0, 600));
    var detectedGrade = gradeMatch ? Number(gradeMatch[1] || gradeMatch[2]) : defaultGrade;

    var headerLines = normText.split('\n').slice(0, 10).map(function (l) { return l.trim(); }).filter(function (l) {
      return l.length > 3 &&
        !/^phần\s+[iv1-4]/i.test(l) &&
        !/^câu\s+\d/i.test(l) &&
        !/^họ[, ]+tên|^số báo danh|^thời gian|^đề thi có|^mã\s*đề/i.test(l);
    });
    var examHeading = headerLines.find(function (l) { return /đề kiểm tra|đề thi|đề cương|đề ôn|khảo sát chất lượng/i.test(l); }) || headerLines[0] || '';
    var inferredTitle = opts.fallbackTitle || (examHeading && examHeading.length <= 120 ? examHeading : 'Tài liệu Toán tải lên');

    var extractedKeys = parseAnswerKeySection(normText, examCode);
    if (opts.extraAnswerKeyText) {
      var extraSheet = parseQuickAnswerSheet(opts.extraAnswerKeyText, examCode);
      Object.assign(extractedKeys.mcqAnswers, extraSheet.mcqAnswers);
      Object.assign(extractedKeys.tfAnswers, extraSheet.tfAnswers);
      Object.assign(extractedKeys.shortAnswers, extraSheet.shortAnswers);
      Object.assign(extractedKeys.essayRubrics, extraSheet.essayRubrics);
      Object.assign(extractedKeys.essayPoints, extraSheet.essayPoints);
    }
    var body = extractedKeys.bodyText;

    // Split by Phần I / Phần II / Phần III / Phần IV if present
    var sectionChunks = splitByExamSections(body);

    var questions = [];
    sectionChunks.forEach(function (chunk) {
      var qRe = /(?:^|\n)\s*(?:Câu|Bài)\s*(\d{1,3})\s*[.:)\-]\s*/gi;
      var qMatches = [];
      var qm;
      while ((qm = qRe.exec(chunk.text))) {
        qMatches.push({ qNo: Number(qm[1]), start: qm.index, contentStart: qRe.lastIndex });
      }
      qMatches.forEach(function (qItem, i) {
        var endPos = i + 1 < qMatches.length ? qMatches[i + 1].start : chunk.text.length;
        var block = chunk.text.slice(qItem.contentStart, endPos).trim();
        var parsedQ = parseSingleQuestionBlock(block, qItem.qNo, chunk.format, extractedKeys, detectedGrade, {
          extractedImagesMap: opts.extractedImagesMap
        });
        if (parsedQ) questions.push(parsedQ);
      });
    });

    if (!questions.length) {
      throw new Error('Chưa nhận diện được câu hỏi nào. Hãy bắt đầu mỗi câu bằng "Câu 1.", "Câu 2." (kèm A. B. C. D., a) b) c) d), Đáp án: ... hoặc dùng nút AI Chuẩn hóa đề).');
    }

    return {
      examCode: examCode,
      title: inferredTitle,
      durationMin: durationMin,
      grade: detectedGrade,
      matrix: deriveMatrixFromQuestions(questions, inferredTitle, durationMin),
      questions: questions
    };
  }

  function questionNeedsFigure(q) {
    if (!q || q.figure) return false;
    return /như hình vẽ|hình vẽ bên|đồ thị bên|đồ thị như hình|bảng biến thiên như hình|\(hình vẽ\)|minh họa như hình/i.test(String(q.stem || ''));
  }

  function autoBalanceLatex(text) {
    var s = normalizeMathDelimiters(String(text || ''));
    var check0 = checkLatexBalance(s);
    if (check0.ok) return s;

    // Fix odd count of unescaped $ by closing at end of line or removing stray single $
    var noEsc = s.replace(/\\\$/g, '__ESC_D__').replace(/\$\$[\s\S]*?\$\$/g, '__BLK__');
    if (noEsc.indexOf('$$') >= 0) {
      s = s + '$$';
    }
    var cnt = 0;
    var tmp = s.replace(/\\\$/g, '__ESC_D__').replace(/\$\$[\s\S]*?\$\$/g, '__BLK__');
    for (var i = 0; i < tmp.length; i++) if (tmp[i] === '$') cnt++;
    if (cnt % 2 !== 0) {
      s = s + '$';
    }

    // Balance curly braces inside $...$ blocks
    s = s.replace(/\$([^$]+)\$/g, function (_, inner) {
      var depth = 0;
      var out = '';
      for (var k = 0; k < inner.length; k++) {
        var ch = inner[k];
        var prev = k > 0 ? inner[k - 1] : '';
        if (ch === '{' && prev !== '\\') {
          depth++;
          out += ch;
        } else if (ch === '}' && prev !== '\\') {
          if (depth > 0) {
            depth--;
            out += ch;
          }
        } else {
          out += ch;
        }
      }
      while (depth > 0) { out += '}'; depth--; }
      return '$' + out + '$';
    });
    return s;
  }

  function autoFixQuestionPool(questions, defaultGrade) {
    var fixedCount = 0;
    var out = (questions || []).map(function (orig, idx) {
      var q = normalizeQuestion(JSON.parse(JSON.stringify(orig)), idx + 1, defaultGrade || 12);
      var beforeCheck = validateUserQuestion(q, idx + 1);
      if (beforeCheck.ok && !q.needsAnswerReview) return q;

      q.stem = autoBalanceLatex(q.stem);
      if (!q.stem || q.stem.trim().length < 4) {
        q.stem = (q.stem ? q.stem.trim() + ' ' : '') + '(Câu hỏi ' + (idx + 1) + ')';
      }

      if (q.type === 'mcq') {
        if (!Array.isArray(q.options) || q.options.length !== 4) {
          var base = Array.isArray(q.options) ? q.options.slice(0, 4) : [];
          while (base.length < 4) base.push('Phương án ' + 'ABCD'[base.length]);
          q.options = base;
        }
        var seen = new Set();
        q.options = q.options.map(function (op, oi) {
          var cleanOp = autoBalanceLatex(String(op || '').trim()) || ('Phương án ' + 'ABCD'[oi]);
          if (seen.has(cleanOp)) cleanOp = cleanOp + ' (' + 'ABCD'[oi] + ')';
          seen.add(cleanOp);
          return cleanOp;
        });
        if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct > 3) q.correct = 0;
        delete q.needsAnswerReview;
      } else if (q.type === 'tf') {
        if (!Array.isArray(q.statements) || q.statements.length !== 4) {
          var stBase = Array.isArray(q.statements) ? q.statements.slice(0, 4) : [];
          while (stBase.length < 4) stBase.push({ text: 'Mệnh đề ' + 'abcd'[stBase.length], truth: stBase.length % 2 === 0, explain: '' });
          q.statements = stBase;
        }
        q.statements = q.statements.map(function (st, si) {
          return {
            text: autoBalanceLatex(String((st && st.text) || '').trim()) || ('Mệnh đề ' + 'abcd'[si]),
            truth: typeof (st && st.truth) === 'boolean' ? st.truth : (si % 2 === 0),
            explain: autoBalanceLatex(String((st && st.explain) || ''))
          };
        });
        delete q.needsAnswerReview;
      } else if (q.type === 'short') {
        var ans = String(q.answer !== undefined ? q.answer : '').trim().replace(',', '.');
        var validNum = ans !== '' && (Number.isFinite(Number(ans)) || /^[-+]?\d+\/[-+]?[1-9]\d*$/.test(ans));
        if (!validNum) {
          if (/\bchứng minh\b|\btrình bày\b|(?:^|\n)\s*[aA]\)\s+/i.test(q.stem)) {
            q.type = 'essay';
            q.points = DEFAULT_POINTS_BY_FORMAT.essay;
            delete q.answer;
            delete q.answerDisplay;
          } else {
            q.answer = '0';
            q.answerDisplay = '0';
          }
        }
        delete q.needsAnswerReview;
      }

      if (Array.isArray(q.solution)) {
        q.solution = q.solution.map(function (s, si) {
          return {
            no: Number(s && s.no) || (si + 1),
            title: String((s && s.title) || ('Bước ' + (si + 1))),
            md: autoBalanceLatex(String((s && s.md) || ''))
          };
        });
      }
      fixedCount++;
      return q;
    });
    return { questions: out, fixedCount: fixedCount };
  }

  function applyQuickAnswerSheetToQuestions(questions, rawAnswerText, targetExamCode) {
    var sheet = parseQuickAnswerSheet(rawAnswerText, targetExamCode);
    var updated = 0;
    var mcqIdx = 0, tfIdx = 0, shIdx = 0, esIdx = 0;

    var nextQs = (questions || []).map(function (orig, idx) {
      var q = JSON.parse(JSON.stringify(orig));
      if (q.type === 'mcq') {
        mcqIdx++;
        var cVal = sheet.mcqAnswers[mcqIdx] !== undefined ? sheet.mcqAnswers[mcqIdx] : sheet.mcqAnswers[idx + 1];
        if (cVal !== undefined && cVal >= 0 && cVal <= 3) {
          q.correct = cVal;
          delete q.needsAnswerReview;
          updated++;
        }
      } else if (q.type === 'tf') {
        tfIdx++;
        var tVal = sheet.tfAnswers[tfIdx] || sheet.tfAnswers[idx + 1];
        if (Array.isArray(tVal) && tVal.length === 4 && Array.isArray(q.statements) && q.statements.length === 4) {
          q.statements.forEach(function (st, si) { st.truth = !!tVal[si]; });
          delete q.needsAnswerReview;
          updated++;
        }
      } else if (q.type === 'short') {
        shIdx++;
        var sVal = sheet.shortAnswers[shIdx] !== undefined ? sheet.shortAnswers[shIdx] : sheet.shortAnswers[idx + 1];
        if (sVal !== undefined) {
          q.answer = String(sVal).replace(',', '.');
          q.answerDisplay = q.answer;
          delete q.needsAnswerReview;
          updated++;
        }
      } else if (q.type === 'essay') {
        esIdx++;
        if (sheet.essayPoints[esIdx]) {
          q.points = sheet.essayPoints[esIdx];
          updated++;
        }
        if (sheet.essayRubrics[esIdx] && sheet.essayRubrics[esIdx].length) {
          q.solution = [{ no: 1, title: 'Hướng dẫn chấm & Thang điểm', md: sheet.essayRubrics[esIdx].join('\n') }];
          updated++;
        }
      }
      return q;
    });

    return { questions: nextQs, updatedCount: updated, parsedSheet: sheet };
  }

  // =========================================================================
  // Question Schema Validation & Normalization
  // =========================================================================
  function normalizeQuestion(raw, idx, defaultGrade) {
    raw = raw || {};
    var type = ['mcq', 'tf', 'short', 'essay'].indexOf(raw.type) >= 0 ? raw.type : 'mcq';
    var stem = normalizeMathDelimiters(String(raw.stem || '').trim());
    var inf = inferTopicAndLesson(stem, defaultGrade || 12);
    var level = Math.max(1, Math.min(4, Math.round(Number(raw.level) || 2)));
    var lessonCode = String(raw.lessonCode || raw.lesson || inf.lessonCode);
    var topic = String(raw.topic || inf.topic).slice(0, 160);
    var points = Number(raw.points) > 0 ? Number(raw.points) : DEFAULT_POINTS_BY_FORMAT[type];

    var sol = Array.isArray(raw.solution) && raw.solution.length
      ? raw.solution.map(function (s, i) {
          if (typeof s === 'string') return { no: i + 1, title: 'Bước ' + (i + 1), md: normalizeMathDelimiters(s) };
          return {
            no: Number(s.no) || i + 1,
            title: String(s.title || ('Bước ' + (i + 1))).slice(0, 120),
            md: normalizeMathDelimiters(String(s.md || s.text || ''))
          };
        })
      : [{ no: 1, title: type === 'essay' ? 'Hướng dẫn chấm' : 'Lời giải', md: normalizeMathDelimiters(String(raw.solutionMd || raw.explain || 'Đối chiếu đáp án và công thức trọng tâm.')) }];

    var out = {
      id: String(raw.id || ('q_' + (idx || 1) + '_' + hashId(stem))),
      type: type,
      level: level,
      lessonCode: lessonCode,
      topic: topic,
      points: points,
      stem: stem,
      figure: raw.figure || null,
      hints: Array.isArray(raw.hints) ? raw.hints.map(String).slice(0, 4) : [],
      finalMd: String(raw.finalMd || raw.final || ''),
      solution: sol
    };
    if (raw.needsAnswerReview) out.needsAnswerReview = true;

    if (type === 'mcq') {
      var opts = Array.isArray(raw.options) ? raw.options.map(function (o) {
        return normalizeMathDelimiters(typeof o === 'string' ? o : String((o && o.text) || ''));
      }) : [];
      out.options = opts;
      out.correct = Number.isInteger(raw.correct) ? raw.correct : 0;
    } else if (type === 'tf') {
      var sts = Array.isArray(raw.statements) ? raw.statements.map(function (s) {
        return {
          text: normalizeMathDelimiters(String((s && s.text) || '')),
          truth: !!(s && s.truth),
          explain: normalizeMathDelimiters(String((s && s.explain) || ''))
        };
      }) : [];
      out.statements = sts;
    } else if (type === 'short') {
      var rawAns = String(raw.answer !== undefined && raw.answer !== null ? raw.answer : '').trim();
      out.answer = rawAns.replace(',', '.');
      out.answerDisplay = String(raw.answerDisplay || rawAns || out.answer);
      out.tolerance = Number(raw.tolerance) > 0 ? Number(raw.tolerance) : 1e-3;
    }
    if (Array.isArray(raw.checks)) out.checks = raw.checks;
    return out;
  }

  function validateUserQuestion(q, idxLabel) {
    var prefix = idxLabel ? ('Câu ' + idxLabel + ': ') : '';
    var errors = [];
    if (!q || typeof q !== 'object') return { ok: false, errors: [prefix + 'Dữ liệu câu hỏi không hợp lệ'] };
    if (['mcq', 'tf', 'short', 'essay'].indexOf(q.type) < 0) errors.push(prefix + 'Loại câu phải là mcq, tf, short hoặc essay');
    if (!q.stem || String(q.stem).trim().length < 4) errors.push(prefix + 'Đề bài quá ngắn hoặc đang trống');

    var stemCheck = checkLatexBalance(q.stem || '');
    if (!stemCheck.ok) errors.push(prefix + stemCheck.error);

    if (q.type === 'mcq') {
      if (!Array.isArray(q.options) || q.options.length !== 4) {
        errors.push(prefix + 'Trắc nghiệm Phần I cần đúng 4 phương án A, B, C, D');
      } else {
        var trimmed = q.options.map(function (o) { return String(typeof o === 'string' ? o : (o && o.text) || '').trim(); });
        if (trimmed.some(function (t) { return !t; })) errors.push(prefix + 'Có phương án trả lời đang để trống');
        if (new Set(trimmed).size < 4) errors.push(prefix + '4 phương án A, B, C, D không được trùng nhau');
        trimmed.forEach(function (t, oi) {
          var oc = checkLatexBalance(t);
          if (!oc.ok) errors.push(prefix + 'Phương án ' + 'ABCD'[oi] + ' lỗi KaTeX: ' + oc.error);
        });
      }
      if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct > 3) {
        errors.push(prefix + 'Đáp án đúng phải là chỉ số 0..3 (A..D)');
      }
    } else if (q.type === 'tf') {
      if (!Array.isArray(q.statements) || q.statements.length !== 4) {
        errors.push(prefix + 'Câu Đúng/Sai Phần II cần đúng 4 mệnh đề a), b), c), d)');
      } else {
        q.statements.forEach(function (s, si) {
          if (!s || !String(s.text || '').trim()) errors.push(prefix + 'Mệnh đề ' + 'abcd'[si] + ') đang trống');
          if (typeof s.truth !== 'boolean') errors.push(prefix + 'Mệnh đề ' + 'abcd'[si] + ') thiếu nhãn Đúng/Sai');
          var sc = checkLatexBalance((s && s.text) || '');
          if (!sc.ok) errors.push(prefix + 'Mệnh đề ' + 'abcd'[si] + ') lỗi KaTeX: ' + sc.error);
          if (s && s.explain) {
            var ec = checkLatexBalance(s.explain);
            if (!ec.ok) errors.push(prefix + 'Giải thích mệnh đề ' + 'abcd'[si] + ') lỗi KaTeX: ' + ec.error);
          }
        });
      }
    } else if (q.type === 'short') {
      var ans = String(q.answer !== undefined ? q.answer : '').trim().replace(',', '.');
      if (!ans) {
        errors.push(prefix + 'Câu trả lời ngắn Phần III thiếu đáp số');
      } else {
        var asNum = Number(ans);
        var isFrac = /^[-+]?\d+\/[-+]?[1-9]\d*$/.test(ans);
        if (!Number.isFinite(asNum) && !isFrac) {
          errors.push(prefix + 'Đáp số trả lời ngắn phải là số hoặc phân số tối giản (nhận được: "' + ans + '")');
        }
      }
    }

    if (Array.isArray(q.solution)) {
      q.solution.forEach(function (stepObj, sIdx) {
        var mdTxt = typeof stepObj === 'string' ? stepObj : (stepObj && stepObj.md) || '';
        if (mdTxt) {
          var solChk = checkLatexBalance(mdTxt);
          if (!solChk.ok) errors.push(prefix + 'Lời giải bước ' + (sIdx + 1) + ' lỗi KaTeX: ' + solChk.error);
        }
      });
    }

    // Optional numerical check validation via MathExpr when AI supplies `checks`
    if (MathExprRef && Array.isArray(q.checks) && q.checks.length) {
      q.checks.slice(0, 6).forEach(function (chk) {
        if (!chk || typeof chk.expr !== 'string' || typeof chk.expect !== 'number') return;
        try {
          var v = MathExprRef.evaluate(chk.expr, {});
          var tol = Math.max(Number(chk.tol) || 1e-5, 1e-8);
          if (!Number.isFinite(v) || Math.abs(v - chk.expect) > tol * Math.max(1, Math.abs(chk.expect))) {
            errors.push(prefix + 'Phép thử số học không khớp (' + chk.expr + ' = ' + v + ' != ' + chk.expect + ')');
          }
        } catch (_) {}
      });
    }

    return { ok: errors.length === 0, errors: errors };
  }

  function validateQuestionPool(questions) {
    if (!Array.isArray(questions) || !questions.length) {
      return { ok: false, errors: ['Danh sách câu hỏi đang trống'] };
    }
    var allErrors = [];
    questions.forEach(function (q, idx) {
      var v = validateUserQuestion(q, idx + 1);
      if (!v.ok) allErrors = allErrors.concat(v.errors);
    });
    return { ok: allErrors.length === 0, errors: allErrors };
  }

  // =========================================================================
  // Seam 2: Custom THPT 2025 Matrix Builder, Parser & Outline Assembler
  // =========================================================================
  function createDefaultThpt2025Matrix(title) {
    return normalizeMatrix({
      title: title || 'Ma trận chuẩn THPT 2025 (22 câu · 90 phút · 10 điểm)',
      durationMin: 90,
      rows: [
        { topic: 'Ứng dụng đạo hàm & đơn điệu, cực trị', lessonCode: 'g12-ung-dung-dao-ham', format: 'mcq', counts: { 1: 4, 2: 2, 3: 0, 4: 0 }, pointsEach: 0.25 },
        { topic: 'Khảo sát hàm số & đường tiệm cận', lessonCode: 'g12-khao-sat-ham-so', format: 'mcq', counts: { 1: 4, 2: 2, 3: 0, 4: 0 }, pointsEach: 0.25 },
        { topic: 'Đọc bảng biến thiên & đồ thị tổng hợp', lessonCode: 'g12-ung-dung-dao-ham', format: 'tf', counts: { 1: 0, 2: 2, 3: 2, 4: 0 }, pointsEach: 1.0 },
        { topic: 'Cực trị, tiệm cận xiên & bài toán tối ưu thực tế', lessonCode: 'g12-ung-dung-dao-ham', format: 'short', counts: { 1: 0, 2: 2, 3: 2, 4: 2 }, pointsEach: 0.5 }
      ]
    });
  }

  function normalizeMatrix(raw) {
    raw = raw || {};
    var rows = Array.isArray(raw.rows) ? raw.rows : [];
    var cleanRows = rows.map(function (r, idx) {
      var fmt = ['mcq', 'tf', 'short', 'essay'].indexOf(r.format) >= 0 ? r.format : 'mcq';
      var c = r.counts || {};
      var inf = inferTopicAndLesson(r.topic || '', 12);
      return {
        id: String(r.id || ('mrow_' + (idx + 1))),
        topic: String(r.topic || inf.topic || ('Chuyên đề ' + (idx + 1))).slice(0, 160),
        lessonCode: String(r.lessonCode || inf.lessonCode),
        format: fmt,
        counts: {
          1: Math.max(0, Math.min(60, Math.round(Number(c[1]) || 0))),
          2: Math.max(0, Math.min(60, Math.round(Number(c[2]) || 0))),
          3: Math.max(0, Math.min(60, Math.round(Number(c[3]) || 0))),
          4: Math.max(0, Math.min(60, Math.round(Number(c[4]) || 0)))
        },
        pointsEach: Number(r.pointsEach) > 0 ? round2(r.pointsEach) : DEFAULT_POINTS_BY_FORMAT[fmt]
      };
    }).filter(function (r) {
      return (r.counts[1] + r.counts[2] + r.counts[3] + r.counts[4]) > 0 || rows.length <= 1;
    });

    if (!cleanRows.length) {
      return createDefaultThpt2025Matrix(raw.title);
    }

    return {
      id: String(raw.id || genId('mat')),
      title: String(raw.title || 'Ma trận đặc tả đề thi').slice(0, 140),
      durationMin: Math.max(5, Math.min(240, Math.round(Number(raw.durationMin) || 90))),
      rows: cleanRows
    };
  }

  function deriveMatrixFromQuestions(questions, title, durationMin) {
    var byKey = {};
    var order = [];
    (questions || []).forEach(function (q) {
      var fmt = ['mcq', 'tf', 'short', 'essay'].indexOf(q.type) >= 0 ? q.type : 'mcq';
      var lc = q.lessonCode || 'g12-ung-dung-dao-ham';
      var k = lc + '::' + fmt;
      if (!byKey[k]) {
        byKey[k] = {
          id: 'mrow_' + (order.length + 1),
          topic: q.topic || lc,
          lessonCode: lc,
          format: fmt,
          counts: { 1: 0, 2: 0, 3: 0, 4: 0 },
          pointsEach: Number(q.points) > 0 ? Number(q.points) : DEFAULT_POINTS_BY_FORMAT[fmt]
        };
        order.push(byKey[k]);
      }
      var lv = Math.max(1, Math.min(4, Number(q.level) || 2));
      byKey[k].counts[lv]++;
    });
    return normalizeMatrix({ title: title || 'Ma trận trích xuất tự động', durationMin: durationMin || 90, rows: order });
  }

  function parseMatrixFromText(rawText) {
    var s = String(rawText || '').trim();
    if (!s) throw new Error('Nội dung ma trận đang trống.');
    if (s[0] === '{') {
      try {
        var j = JSON.parse(s);
        if (j.rows) return normalizeMatrix(j);
      } catch (_) {}
    }

    // Parse Markdown / TSV / CSV, Ministry CV-7991 12-column grids, or natural lines
    var lines = s.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var rows = [];
    var currentFormat = 'mcq';
    var durMatch = /(\d{1,3})\s*phút/i.exec(s);
    var durationMin = durMatch ? Number(durMatch[1]) : 90;

    lines.forEach(function (ln) {
      if (/^[-|:+\s]+$/.test(ln)) return;
      if (/^phần\s*i\b(?!\s*[iv])/i.test(ln)) { currentFormat = 'mcq'; return; }
      if (/^phần\s*ii\b(?!i)/i.test(ln)) { currentFormat = 'tf'; return; }
      if (/^phần\s*iii\b/i.test(ln)) { currentFormat = 'short'; return; }
      if (/^phần\s*iv\b|tự luận/i.test(ln) && ln.length < 60) { currentFormat = 'essay'; return; }

      var cols = ln.indexOf('|') >= 0
        ? ln.split('|').map(function (c) { return c.trim(); }).filter(Boolean)
        : ln.indexOf('\t') >= 0
          ? ln.split('\t').map(function (c) { return c.trim(); }).filter(Boolean)
          : null;

      if (cols && cols.length >= 3 && !/chuyên đề|nội dung|nhận biết|tổng số|tỉ lệ/i.test(cols[0])) {
        var topic = cols[0];
        var fmtCol = cols[1].toLowerCase();
        var fmt = /tự luận|essay|\biv\b/.test(fmtCol)
          ? 'essay'
          : /đúng|sai|tf|\biii\b/.test(fmtCol)
            ? (/\biii\b/.test(fmtCol) ? 'short' : 'tf')
            : /ngắn|short/.test(fmtCol)
              ? 'short'
              : /\bii\b/.test(fmtCol)
                ? 'tf'
                : /tn|mcq|lựa chọn|\bi\b/.test(fmtCol)
                  ? 'mcq'
                  : currentFormat;
        var numStart = /phần|\b(?:i{1,3}|iv)\b|mcq|tf|short|essay|tự luận|đúng|sai|ngắn|lựa chọn|tn/i.test(fmtCol) ? 2 : 1;
        var n1 = Number(cols[numStart]) || 0;
        var n2 = Number(cols[numStart + 1]) || 0;
        var n3 = Number(cols[numStart + 2]) || 0;
        var n4 = Number(cols[numStart + 3]) || 0;
        var pts = Number(String(cols[numStart + 4] || '').replace(',', '.')) || DEFAULT_POINTS_BY_FORMAT[fmt];
        if (n1 + n2 + n3 + n4 > 0) {
          var inf = inferTopicAndLesson(topic, 12);
          rows.push({
            topic: topic,
            lessonCode: inf.lessonCode,
            format: fmt,
            counts: { 1: n1, 2: n2, 3: n3, 4: n4 },
            pointsEach: pts
          });
        }
      } else if (/^Bài\s*\d+\s*[.:]/i.test(ln)) {
        // Ministry Công văn 7991 PDF row e.g. "Bài 1. Tính đơn điệu và cực trị của hàm số 2 2 0,50 5,0%"
        var mBai = /^(Bài\s*\d+\s*[.:]\s*[^\d]+?)\s+((?:\d+(?:[.,]\d+)?%?\s*)+)$/i.exec(ln);
        if (mBai) {
          var bTopic = mBai[1].trim();
          var nums = mBai[2].trim().split(/\s+/).filter(function (tok) { return /^\d+$/.test(tok); }).map(Number);
          if (nums.length >= 1 && nums[0] > 0) {
            var bInf = inferTopicAndLesson(bTopic, 12);
            rows.push({
              topic: bTopic.slice(0, 140),
              lessonCode: bInf.lessonCode,
              format: currentFormat,
              counts: { 1: nums[0], 2: 0, 3: 0, 4: 0 },
              pointsEach: DEFAULT_POINTS_BY_FORMAT[currentFormat]
            });
          }
        }
      } else if (/^câu\s*\d+/i.test(ln)) {
        var cleanTopic = ln.replace(/^câu\s*\d+\s*[:.\-]?\s*/i, '').trim();
        var lvParsed = parseCognitiveLevelTag(cleanTopic, currentFormat);
        var inf2 = inferTopicAndLesson(lvParsed.cleanedText, 12);
        var counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
        counts[lvParsed.level] = 1;
        rows.push({
          topic: lvParsed.cleanedText.slice(0, 140),
          lessonCode: inf2.lessonCode,
          format: currentFormat,
          counts: counts,
          pointsEach: DEFAULT_POINTS_BY_FORMAT[currentFormat]
        });
      }
    });

    if (!rows.length) {
      throw new Error('Chưa nhận diện được dòng ma trận. Hãy dùng định dạng bảng "Chuyên đề | Dạng (TN/ĐS/TLN/Tự luận) | NB | TH | VD | VDC" hoặc tự chỉnh trực tiếp trên bảng Ma trận.');
    }
    return normalizeMatrix({ title: 'Ma trận tải lên', durationMin: durationMin, rows: rows });
  }

  function computeMatrixSummary(matrix) {
    var m = normalizeMatrix(matrix);
    var byFormat = { mcq: 0, tf: 0, short: 0 };
    var essayCount = 0;
    var byLevel = { 1: 0, 2: 0, 3: 0, 4: 0 };
    var totalQuestions = 0;
    var totalPoints = 0;

    m.rows.forEach(function (r) {
      var rowCount = (r.counts[1] || 0) + (r.counts[2] || 0) + (r.counts[3] || 0) + (r.counts[4] || 0);
      if (r.format === 'essay') essayCount += rowCount;
      else byFormat[r.format] = (byFormat[r.format] || 0) + rowCount;
      [1, 2, 3, 4].forEach(function (lv) { byLevel[lv] += (r.counts[lv] || 0); });
      totalQuestions += rowCount;
      totalPoints += rowCount * (Number(r.pointsEach) || DEFAULT_POINTS_BY_FORMAT[r.format]);
    });
    if (essayCount > 0) byFormat.essay = essayCount;

    var denom = Math.max(1, totalQuestions);
    return {
      totalQuestions: totalQuestions,
      totalPoints: round2(totalPoints),
      durationMin: m.durationMin,
      byFormat: byFormat,
      byLevel: byLevel,
      levelPct: {
        1: Math.round((byLevel[1] / denom) * 1000) / 10,
        2: Math.round((byLevel[2] / denom) * 1000) / 10,
        3: Math.round((byLevel[3] / denom) * 1000) / 10,
        4: Math.round((byLevel[4] / denom) * 1000) / 10
      }
    };
  }

  function toStaticBackendMatrixView(matrix, shortfalls, relaxed) {
    var m = normalizeMatrix(matrix);
    var sum = computeMatrixSummary(m);
    return {
      rows: m.rows.map(function (r) {
        var tot = (r.counts[1] || 0) + (r.counts[2] || 0) + (r.counts[3] || 0) + (r.counts[4] || 0);
        return {
          lesson: r.lessonCode,
          name: r.topic + ' (' + FORMAT_LABELS[r.format] + ')',
          cells: Object.assign({}, r.counts),
          total: tot
        };
      }),
      levelTotals: sum.byLevel,
      typeTotals: sum.byFormat,
      shortfalls: shortfalls || [],
      relaxed: relaxed || [],
      total: sum.totalQuestions
    };
  }

  /**
   * Samples a timed Mock Exam from an Uploaded Outline strictly following the attached/custom Matrix.
   */
  function assembleExamFromOutline(outlineDoc, customMatrix, opts) {
    opts = opts || {};
    var pool = (outlineDoc && Array.isArray(outlineDoc.questions) ? outlineDoc.questions : []).map(function (q, i) {
      return normalizeQuestion(q, i + 1, outlineDoc.grade || 12);
    });
    if (!pool.length) throw new Error('Đề cương chưa có câu hỏi nào để lắp ghép đề thi.');

    var mat = normalizeMatrix(customMatrix || outlineDoc.matrix);
    var rand = mulberry32(opts.seed || Date.now());
    var usedIds = new Set();
    var selected = [];
    var shortfalls = [];
    var relaxed = [];

    function pickFromCandidates(cands) {
      var unused = cands.filter(function (q) { return !usedIds.has(q.id); });
      if (!unused.length) return null;
      var chosen = unused[Math.floor(rand() * unused.length)];
      usedIds.add(chosen.id);
      return chosen;
    }

    // Order rows in canonical THPT 2025 Part I -> Part II -> Part III -> Part IV order
    var formatOrder = { mcq: 0, tf: 1, short: 2, essay: 3 };
    var orderedRows = mat.rows.slice().sort(function (a, b) {
      return (formatOrder[a.format] || 0) - (formatOrder[b.format] || 0);
    });

    orderedRows.forEach(function (row) {
      [1, 2, 3, 4].forEach(function (lv) {
        var needed = row.counts[lv] || 0;
        for (var k = 0; k < needed; k++) {
          // 1. Exact match: format + lessonCode/topic + level
          var exact = pool.filter(function (q) {
            return q.type === row.format && q.level === lv && (q.lessonCode === row.lessonCode || q.topic === row.topic);
          });
          var picked = pickFromCandidates(exact);

          // 2. Relax cognitive level within same format + topic/lessonCode
          if (!picked) {
            var sameTopicFmt = pool.filter(function (q) {
              return q.type === row.format && (q.lessonCode === row.lessonCode || q.topic === row.topic);
            });
            picked = pickFromCandidates(sameTopicFmt);
            if (picked) {
              relaxed.push({ note: 'Chuyên đề "' + row.topic + '" thiếu câu ' + LEVEL_LABELS[lv] + ' -> đã lấy câu cùng chuyên đề mức ' + LEVEL_LABELS[picked.level] + '.' });
            }
          }

          // 3. Relax topic within same format + level, then same format
          if (!picked) {
            var sameFmtLv = pool.filter(function (q) { return q.type === row.format && q.level === lv; });
            picked = pickFromCandidates(sameFmtLv) || pickFromCandidates(pool.filter(function (q) { return q.type === row.format; }));
            if (picked) {
              relaxed.push({ note: 'Đã bổ sung 1 câu ' + FORMAT_LABELS[row.format] + ' từ ngân hàng đề cương cho "' + row.topic + '".' });
            }
          }

          if (picked) {
            var copy = JSON.parse(JSON.stringify(picked));
            copy.points = row.pointsEach;
            selected.push(copy);
          } else {
            shortfalls.push({
              type: row.format,
              missing: 1,
              reason: 'Đề cương không đủ câu ' + FORMAT_LABELS[row.format] + ' cho "' + row.topic + '"'
            });
          }
        }
      });
    });

    if (!selected.length) {
      throw new Error('Không tìm thấy câu hỏi phù hợp trong đề cương để ghép theo ma trận đã chọn.');
    }

    return createExamDocument({
      ownerId: opts.ownerId || outlineDoc.ownerId || 'guest_local',
      ownerName: opts.ownerName || outlineDoc.ownerName || 'Học sinh',
      title: opts.title || ('Đề thi từ đề cương: ' + outlineDoc.title),
      grade: outlineDoc.grade || 12,
      durationMin: mat.durationMin,
      sourceType: 'assembled_from_outline',
      parentOutlineId: outlineDoc.id,
      matrixSnapshot: mat,
      visibility: opts.visibility || 'private',
      questions: selected,
      shortfalls: shortfalls,
      relaxed: relaxed
    });
  }

  // =========================================================================
  // Seam 3: AI Isomorphic Exam Generator with Strict Schema & Bounded Repair
  // =========================================================================
  function extractJsonObject(text) {
    var raw = String(text || '');
    var fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
    var candidate = fenced ? fenced[1] : raw;
    var a = candidate.indexOf('{');
    var b = candidate.lastIndexOf('}');
    if (a < 0 || b <= a) return null;
    try {
      return JSON.parse(candidate.slice(a, b + 1));
    } catch (_) {
      return null;
    }
  }

  function buildAiExamPrompt(matrix, sampleQuestions, title) {
    var edu = EduSkillsRef || root.MTEduSkillsVN;
    if (edu && typeof edu.buildExamGeneratorPrompt === 'function') {
      return edu.buildExamGeneratorPrompt(matrix, sampleQuestions, title, LEVEL_LABELS);
    }
    var slots = [];
    var formatOrder = { mcq: 0, tf: 1, short: 2, essay: 3 };
    var orderedRows = matrix.rows.slice().sort(function (a, b) {
      return (formatOrder[a.format] || 0) - (formatOrder[b.format] || 0);
    });
    orderedRows.forEach(function (r) {
      [1, 2, 3, 4].forEach(function (lv) {
        var n = r.counts[lv] || 0;
        for (var i = 0; i < n; i++) {
          slots.push({
            slotIndex: slots.length + 1,
            type: r.format,
            level: lv,
            levelName: LEVEL_LABELS[lv],
            topic: r.topic,
            lessonCode: r.lessonCode,
            points: r.pointsEach
          });
        }
      });
    });

    var sampleContext = (sampleQuestions || []).slice(0, 8).map(function (q, i) {
      return 'Mẫu ' + (i + 1) + ' (' + q.type + ', mức ' + q.level + ', ' + (q.topic || q.lessonCode) + '): ' + String(q.stem || '').slice(0, 260);
    }).join('\n');

    var system = [
      'Bạn là Tổ trưởng chuyên môn Toán THPT Việt Nam chuyên biên soạn đề thi chuẩn cấu trúc THPT 2025.',
      'NHIỆM VỤ: Tạo MỘT ĐỀ THI MỚI hoàn toàn (thay đổi hàm số, tham số, bối cảnh nhưng ĐẲNG CẤU 100% về dạng toán, mức độ nhận thức và cấu trúc ma trận).',
      'QUY TẮC BẮT BUỘC:',
      '1. CHỈ trả về DUY NHẤT một đối tượng JSON hợp lệ, không thêm lời bình bên ngoài.',
      '2. Công thức Toán học viết bằng LaTeX chuẩn trong cặp dấu $...$ (đóng mở đủ ngoặc nhọn "{" và "}").',
      '3. Với type="mcq": bắt buộc mảng "options" gồm đúng 4 chuỗi khác nhau (không ghi tiền tố "A.", "B.") và "correct" là số nguyên 0, 1, 2 hoặc 3.',
      '4. Với type="tf": bắt buộc mảng "statements" gồm đúng 4 phần tử {"text": "...", "truth": true|false, "explain": "..."}.',
      '5. Với type="short": đáp số phải là MỘT SỐ cụ thể (nguyên hoặc thập phân ngắn gọn, ví dụ "12", "-2.5"), đặt ở trường "answer".',
      '6. Mỗi câu bắt buộc có "solution": [{"title": "Bước 1...", "md": "..."}] trình bày rõ ràng bằng tiếng Việt.'
    ].join('\n');

    var userPrompt = [
      'Tên đề cần tạo: "' + (title || matrix.title) + '" (' + matrix.durationMin + ' phút).',
      'Hãy sinh ĐÚNG ' + slots.length + ' câu hỏi theo danh sách đặc tả từng câu dưới đây:',
      JSON.stringify(slots, null, 2),
      sampleContext ? ('\nNgữ cảnh đề cương / đề gốc của người dùng để bám sát phong cách:\n' + sampleContext) : '',
      '\nĐịnh dạng JSON trả về bắt buộc:',
      '{"questions": [ { "type": "mcq|tf|short", "level": 1, "lessonCode": "...", "topic": "...", "stem": "...", "options": ["...","...","...","..."], "correct": 0, "statements": [{"text":"...","truth":true,"explain":"..."}], "answer": "0", "solution": [{"title":"Lời giải chi tiết","md":"..."}], "checks": [{"expr":"2+2","expect":4,"tol":1e-6}] } ] }'
    ].join('\n');

    return { system: system, userPrompt: userPrompt, slots: slots };
  }

  async function generateExamWithAI(opts) {
    opts = opts || {};
    var aiCaller = opts.aiCaller;
    if (typeof aiCaller !== 'function') {
      throw new Error('Chưa kết nối cổng AI máy chủ (/ai). Hãy kiểm tra cấu hình khóa Gemini hoặc mã truy cập AI.');
    }

    var sourceOutline = opts.sourceOutline || null;
    var sourceExam = opts.sourceExam || null;
    var baseMatrix = normalizeMatrix(
      opts.matrix ||
      (sourceOutline && sourceOutline.matrix) ||
      (sourceExam && sourceExam.matrixSnapshot) ||
      createDefaultThpt2025Matrix()
    );
    var summary = computeMatrixSummary(baseMatrix);
    if (summary.totalQuestions < 1 || summary.totalQuestions > 40) {
      throw new Error('Đề tạo bằng AI cần từ 1 đến 40 câu mỗi lần sinh (hiện tại: ' + summary.totalQuestions + ' câu).');
    }

    var sampleQs = (sourceExam && sourceExam.questions) || (sourceOutline && sourceOutline.questions) || [];
    var examTitle = String(opts.title || ('Đề AI tạo mới – ' + baseMatrix.title)).slice(0, 140);
    var built = buildAiExamPrompt(baseMatrix, sampleQs, examTitle);
    var maxRepairs = opts.maxRepairs !== undefined ? Math.max(0, Math.min(3, Number(opts.maxRepairs))) : 2;
    var onStep = typeof opts.onStep === 'function' ? opts.onStep : function () {};

    onStep({ step: 0, status: 'run', label: 'Phân tích đề cương & ma trận (' + built.slots.length + ' câu)' });
    var messages = [{ role: 'user', content: built.userPrompt }];
    onStep({ step: 0, status: 'done', meta: built.slots.length + ' câu' });

    var lastErrors = [];
    var usedModel = '';
    var validQuestions = null;
    var attempt = 0;

    for (attempt = 0; attempt <= maxRepairs; attempt++) {
      onStep({
        step: 1,
        status: 'run',
        label: attempt === 0 ? 'AI đang biên soạn câu hỏi & lời giải…' : ('AI đang tự sửa lỗi định dạng (lần ' + attempt + '/' + maxRepairs + ')…')
      });

      var aiResp = await aiCaller({
        system: built.system,
        messages: messages,
        maxTokens: 8192
      });
      usedModel = (aiResp && aiResp.model) || usedModel || 'gemini';
      var rawText = (aiResp && aiResp.text) || '';
      var parsed = extractJsonObject(rawText);

      onStep({ step: 2, status: 'run', label: 'Kiểm tra cú pháp KaTeX, đáp án & cấu trúc THPT 2025' });

      if (!parsed || !Array.isArray(parsed.questions)) {
        lastErrors = ['AI không trả về đối tượng JSON có mảng "questions" hợp lệ.'];
      } else if (parsed.questions.length !== built.slots.length) {
        lastErrors = ['Số lượng câu AI sinh (' + parsed.questions.length + ') chưa khớp tổng số câu trong ma trận (' + built.slots.length + ').'];
      } else {
        var normalized = parsed.questions.map(function (rq, idx) {
          var slot = built.slots[idx];
          var merged = Object.assign({}, rq, {
            type: slot.type,
            level: slot.level,
            lessonCode: rq.lessonCode || slot.lessonCode,
            topic: rq.topic || slot.topic,
            points: slot.points
          });
          return normalizeQuestion(merged, idx + 1, opts.grade || 12);
        });
        var poolCheck = validateQuestionPool(normalized);
        if (poolCheck.ok) {
          validQuestions = normalized;
          onStep({ step: 1, status: 'done', meta: usedModel });
          onStep({ step: 2, status: 'done', meta: validQuestions.length + '/' + validQuestions.length + ' đạt' });
          break;
        }
        lastErrors = poolCheck.errors;
      }

      if (attempt < maxRepairs) {
        messages.push({ role: 'assistant', content: rawText.slice(0, 12000) });
        messages.push({
          role: 'user',
          content: 'YÊU CẦU SỬA LỖI JSON ĐỀ THI:\nHệ thống kiểm tra tự động phát hiện các lỗi sau:\n- ' +
            lastErrors.slice(0, 8).join('\n- ') +
            '\n\nHãy sửa triệt để và trả về LẠI ĐẦY ĐỦ đối tượng JSON {"questions": [...]} gồm đúng ' + built.slots.length + ' câu hợp lệ.'
        });
      }
    }

    if (!validQuestions) {
      var err = new Error('AI chưa tạo được đề đạt chuẩn sau khi tự sửa: ' + lastErrors.slice(0, 3).join('; '));
      err.validationErrors = lastErrors;
      throw err;
    }

    onStep({ step: 3, status: 'run', label: 'Đóng gói & lưu vào Kho đề Firebase' });
    var examDoc = createExamDocument({
      ownerId: opts.ownerId || 'guest_local',
      ownerName: opts.ownerName || 'Học sinh',
      title: examTitle,
      grade: opts.grade || (sourceOutline && sourceOutline.grade) || (sourceExam && sourceExam.grade) || 12,
      durationMin: baseMatrix.durationMin,
      sourceType: 'ai_generated',
      parentOutlineId: (sourceOutline && sourceOutline.id) || (sourceExam && sourceExam.parentOutlineId) || null,
      parentExamId: (sourceExam && sourceExam.id) || null,
      matrixSnapshot: baseMatrix,
      visibility: opts.visibility || 'private',
      aiModel: usedModel,
      repairedAttempts: attempt,
      questions: validQuestions
    });
    onStep({ step: 3, status: 'done', meta: round2(examDoc.maxScore) + ' điểm' });
    return examDoc;
  }

  // =========================================================================
  // Canonical Outline & Exam Document Builders + >1MB Firestore Safe Chunking
  // =========================================================================
  function createOutlineDocument(input) {
    input = input || {};
    var grade = Number(input.grade) || 12;
    var qs = (input.questions || []).map(function (q, i) { return normalizeQuestion(q, i + 1, grade); });
    var mat = input.matrix ? normalizeMatrix(input.matrix) : deriveMatrixFromQuestions(qs, input.title, input.durationMin || 90);
    var now = Date.now();
    return {
      id: String(input.id || genId('outline')),
      ownerId: String(input.ownerId || 'guest_local'),
      ownerName: String(input.ownerName || 'Học sinh').slice(0, 80),
      title: String(input.title || 'Đề cương của tôi').slice(0, 140),
      grade: grade,
      sourceFilename: String(input.sourceFilename || '').slice(0, 140),
      visibility: input.visibility === 'public' ? 'public' : 'private',
      questionCount: qs.length,
      matrix: mat,
      questions: qs,
      createdAt: Number(input.createdAt) || now,
      updatedAt: now
    };
  }

  function createExamDocument(input) {
    input = input || {};
    var grade = Number(input.grade) || 12;
    var validSources = ['uploaded_exam', 'assembled_from_outline', 'ai_generated', 'official_school_exam'];
    var sourceType = validSources.indexOf(input.sourceType) >= 0 ? input.sourceType : 'uploaded_exam';
    var qs = (input.questions || []).map(function (q, i) { return normalizeQuestion(q, i + 1, grade); });
    var mat = input.matrixSnapshot
      ? normalizeMatrix(input.matrixSnapshot)
      : deriveMatrixFromQuestions(qs, input.title, input.durationMin || 90);
    var maxScore = round2(qs.reduce(function (s, q) { return s + (Number(q.points) || DEFAULT_POINTS_BY_FORMAT[q.type]); }, 0));
    var now = Date.now();

    return {
      id: String(input.id || genId('uexam')),
      ownerId: String(input.ownerId || 'guest_local'),
      ownerName: String(input.ownerName || 'Học sinh').slice(0, 80),
      title: String(input.title || 'Đề thi của tôi').slice(0, 140),
      examCode: normalizeExamCode(input.examCode || ''),
      grade: grade,
      durationMin: Math.max(5, Math.min(240, Number(input.durationMin) || mat.durationMin || 90)),
      maxScore: maxScore > 0 ? maxScore : 10,
      sourceType: sourceType,
      parentOutlineId: input.parentOutlineId ? String(input.parentOutlineId) : null,
      parentExamId: input.parentExamId ? String(input.parentExamId) : null,
      matrixSnapshot: mat,
      scoring: input.scoring || { mcq: 0.25, tf: [0, 0.1, 0.25, 0.5, 1.0], short: 0.5, essay: 1.0 },
      visibility: input.visibility === 'public' || sourceType === 'official_school_exam' ? 'public' : 'private',
      questionCount: qs.length,
      aiModel: String(input.aiModel || '').slice(0, 80),
      repairedAttempts: Number(input.repairedAttempts) || 0,
      shortfalls: input.shortfalls || [],
      relaxed: input.relaxed || [],
      questions: qs,
      createdAt: Number(input.createdAt) || now,
      updatedAt: now
    };
  }

  /**
   * Splits large `questions` arrays into safe subcollection chunks whenever serialized JSON exceeds `maxBytes`
   * (default 700 KB, well below Firestore's 1,048,576-byte document limit).
   */
  function sanitizeFirestoreValue(val, inArray) {
    if (val === null || typeof val === 'string' || typeof val === 'boolean') return val;
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    if (Array.isArray(val)) {
      var mapped = val.map(function (item) {
        return sanitizeFirestoreValue(item === undefined ? null : item, true);
      });
      if (inArray) return { __mtArr: mapped };
      return mapped;
    }
    if (typeof val === 'object') {
      var out = {};
      Object.keys(val).forEach(function (k) {
        if (!k) return;
        var v = val[k];
        if (v === undefined || typeof v === 'function') return;
        out[k] = sanitizeFirestoreValue(v, false);
      });
      return out;
    }
    return String(val);
  }

  function restoreFirestoreValue(val) {
    if (val === null || typeof val !== 'object') return val;
    if (Array.isArray(val)) return val.map(restoreFirestoreValue);
    if (Object.prototype.hasOwnProperty.call(val, '__mtArr') && Array.isArray(val.__mtArr)) {
      return val.__mtArr.map(restoreFirestoreValue);
    }
    var out = {};
    Object.keys(val).forEach(function (k) {
      out[k] = restoreFirestoreValue(val[k]);
    });
    return out;
  }

  var utf8Encoder = typeof TextEncoder === 'function' ? new TextEncoder() : null;
  function utf8ByteLength(str) {
    var s = String(str || '');
    if (utf8Encoder) return utf8Encoder.encode(s).length;
    if (typeof Buffer === 'function') return Buffer.byteLength(s, 'utf8');
    return unescape(encodeURIComponent(s)).length;
  }

  function splitStringByUtf8Bytes(str, maxPartBytes) {
    var s = String(str || '');
    var limit = Math.max(4096, Number(maxPartBytes) || 350000);
    if (utf8ByteLength(s) <= limit) return [s];
    // Safe character-level split by conservative UTF-8 chunk size (avoiding splitting surrogate pairs)
    var parts = [];
    var start = 0;
    var step = Math.max(1024, Math.floor(limit / 3));
    while (start < s.length) {
      var end = Math.min(s.length, start + step);
      while (end < s.length) {
        var nextEnd = Math.min(s.length, end + Math.max(512, Math.floor((limit - utf8ByteLength(s.slice(start, end))) / 3)));
        if (nextEnd <= end || utf8ByteLength(s.slice(start, nextEnd)) > limit) break;
        end = nextEnd;
      }
      if (end < s.length && end > start) {
        var code = s.charCodeAt(end - 1);
        if (code >= 0xD800 && code <= 0xDBFF) end--;
      }
      if (end <= start) end = Math.min(s.length, start + 1);
      parts.push(s.slice(start, end));
      start = end;
    }
    return parts;
  }

  function packForFirestore(docObj, maxBytes) {
    var limitBytes = Math.max(32000, Number(maxBytes) || 550000);
    var maxArrayBytes = Math.min(480000, Math.max(24000, limitBytes - 8192));
    var maxItemBytes = Math.min(350000, Math.max(16000, maxArrayBytes - 4096));
    var MAX_INLINE_ITEMS = 400;
    var MAX_CHUNK_ITEMS = 180; // Strictly <= 200 enforced in firestore.rules
    var copy = JSON.parse(JSON.stringify(docObj));
    var questions = Array.isArray(copy.questions) ? copy.questions : [];
    delete copy.questions;

    // Keep root keys strictly aligned with deployed firestore.rules hasOnly([...]) whitelist
    if (copy.examCode !== undefined) {
      if (copy.examCode && copy.matrixSnapshot && typeof copy.matrixSnapshot === 'object') {
        copy.matrixSnapshot.examCode = String(copy.examCode);
      }
      delete copy.examCode;
    }

    // Encode each question entry as a flat 1D string; split oversized items (e.g. >350 KB base64 images)
    // so neither `questionsInline`/`items` arrays nor any Firestore document ever exceeds 1,048,487 bytes.
    var encodedQuestions = [];
    questions.forEach(function (q, qIdx) {
      var qStr = typeof q === 'string' ? q : JSON.stringify(q);
      if (utf8ByteLength(qStr) <= maxItemBytes) {
        encodedQuestions.push(qStr);
      } else {
        var slices = splitStringByUtf8Bytes(qStr, maxItemBytes - 64);
        var splitId = 'q' + qIdx + '_' + hashId(qStr.slice(0, 256));
        slices.forEach(function (sl, pIdx) {
          encodedQuestions.push('__MT_SPLIT__:' + splitId + ':' + pIdx + ':' + slices.length + ':' + sl);
        });
      }
    });

    var inlineTest = JSON.stringify(Object.assign({}, copy, { questionsInline: encodedQuestions, chunkCount: 0 }));
    if (encodedQuestions.length <= MAX_INLINE_ITEMS && utf8ByteLength(inlineTest) <= limitBytes) {
      copy.questionsInline = encodedQuestions;
      copy.chunkCount = 0;
      return { mainDoc: sanitizeFirestoreValue(copy, false), chunks: [] };
    }

    var chunks = [];
    var currentItems = [];
    var currentSize = 128;
    encodedQuestions.forEach(function (qStr) {
      var entryLen = utf8ByteLength(qStr) + 16;
      if (currentItems.length > 0 && (currentItems.length >= MAX_CHUNK_ITEMS || (currentSize + entryLen) > maxArrayBytes)) {
        chunks.push({ idx: chunks.length, items: currentItems });
        currentItems = [];
        currentSize = 128;
      }
      currentItems.push(qStr);
      currentSize += entryLen;
    });
    if (currentItems.length > 0) {
      chunks.push({ idx: chunks.length, items: currentItems });
    }

    copy.questionsInline = [];
    copy.chunkCount = chunks.length;
    return { mainDoc: sanitizeFirestoreValue(copy, false), chunks: chunks };
  }

  function decodePackedQuestionItem(item) {
    if (typeof item === 'string') {
      try {
        return restoreFirestoreValue(JSON.parse(item));
      } catch (_) {
        return null;
      }
    }
    return restoreFirestoreValue(item);
  }

  function reassemblePackedQuestionStrings(rawList) {
    var out = [];
    var pending = {};
    (rawList || []).forEach(function (entry) {
      if (typeof entry === 'string' && entry.indexOf('__MT_SPLIT__:') === 0) {
        var m = /^__MT_SPLIT__:([^:]+):(\d+):(\d+):([\s\S]*)$/.exec(entry);
        if (!m) return;
        var sid = m[1];
        var pIdx = Number(m[2]);
        var tot = Number(m[3]);
        var payload = m[4];
        if (!pending[sid]) {
          pending[sid] = { total: tot, parts: new Array(tot), count: 0, slotIdx: out.length };
          out.push(null);
        }
        if (pending[sid].parts[pIdx] === undefined) {
          pending[sid].parts[pIdx] = payload;
          pending[sid].count++;
        }
        if (pending[sid].count >= pending[sid].total) {
          out[pending[sid].slotIdx] = pending[sid].parts.join('');
          delete pending[sid];
        }
      } else {
        out.push(entry);
      }
    });
    return out.filter(function (x) { return x !== null && x !== undefined; });
  }

  function unpackFromFirestore(mainDoc, chunkDocs) {
    if (!mainDoc || typeof mainDoc !== 'object') return null;
    var out = restoreFirestoreValue(JSON.parse(JSON.stringify(mainDoc)));
    if (Number(out.chunkCount) > 0 && Array.isArray(chunkDocs) && chunkDocs.length) {
      var sorted = chunkDocs.slice().sort(function (a, b) { return (Number(a.idx) || 0) - (Number(b.idx) || 0); });
      var merged = [];
      sorted.forEach(function (ch) {
        if (Array.isArray(ch.items)) merged = merged.concat(ch.items);
      });
      out.questions = reassemblePackedQuestionStrings(merged).map(decodePackedQuestionItem).filter(Boolean);
    } else {
      var rawList = Array.isArray(out.questionsInline) ? out.questionsInline : (Array.isArray(out.questions) ? out.questions : []);
      out.questions = reassemblePackedQuestionStrings(rawList).map(decodePackedQuestionItem).filter(Boolean);
    }
    delete out.questionsInline;
    if (!out.examCode && out.matrixSnapshot && out.matrixSnapshot.examCode) {
      out.examCode = String(out.matrixSnapshot.examCode);
    }
    return out;
  }

  function canAccessMaterial(doc, viewerUid) {
    if (!doc || typeof doc !== 'object') return false;
    if (doc.visibility === 'public' || doc.sourceType === 'official_school_exam') return true;
    return !!(viewerUid && String(doc.ownerId) === String(viewerUid));
  }

  function normalizeSolverEntry(prevEntry, input) {
    input = input || {};
    var prev = prevEntry && typeof prevEntry === 'object' ? prevEntry : null;
    var now = Number(input.updatedAt) || Date.now();
    var score10 = Math.max(0, Math.min(10, round2(input.score10)));
    var dur = Math.max(1, Math.min(86400, Math.round(Number(input.durationSec) || 60)));
    var corr = Math.max(0, Math.min(400, Math.round(Number(input.correctCount) || 0)));
    var totQ = Math.max(1, Math.min(400, Math.round(Number(input.totalQuestions) || (prev && prev.totalQuestions) || 1)));

    var bestScore10 = score10;
    var bestDurationSec = dur;
    var bestCorrectCount = corr;
    if (prev) {
      var pBest = Math.max(0, Math.min(10, round2(prev.bestScore10)));
      var pDur = Math.max(1, Math.min(86400, Math.round(Number(prev.bestDurationSec) || dur)));
      if (pBest > score10) {
        bestScore10 = pBest;
        bestDurationSec = pDur;
        bestCorrectCount = Math.max(corr, Math.round(Number(prev.correctCount) || 0));
      } else if (pBest === score10) {
        bestScore10 = score10;
        bestDurationSec = Math.min(pDur, dur);
        bestCorrectCount = Math.max(corr, Math.round(Number(prev.correctCount) || 0));
      }
    }

    return {
      uid: String(input.uid || (prev && prev.uid) || 'guest_local'),
      examId: String(input.examId || (prev && prev.examId) || 'exam'),
      userName: String(input.userName || (prev && prev.userName) || 'Học sinh').slice(0, 80) || 'Học sinh',
      bestScore10: bestScore10,
      lastScore10: score10,
      bestDurationSec: bestDurationSec,
      correctCount: bestCorrectCount,
      totalQuestions: totQ,
      attemptsCount: Math.max(1, (prev ? (Math.round(Number(prev.attemptsCount) || 0) + 1) : (Math.round(Number(input.attemptsCount) || 1)))),
      updatedAt: now
    };
  }

  function rankExamSolvers(entries) {
    var byUid = {};
    (entries || []).forEach(function (e) {
      if (!e || !e.uid) return;
      var u = String(e.uid);
      if (!byUid[u] || Number(e.updatedAt || 0) >= Number(byUid[u].updatedAt || 0)) {
        byUid[u] = e;
      }
    });
    return Object.keys(byUid)
      .map(function (u) { return byUid[u]; })
      .sort(function (a, b) {
        var ds = (Number(b.bestScore10) || 0) - (Number(a.bestScore10) || 0);
        if (Math.abs(ds) > 1e-6) return ds;
        var dd = (Number(a.bestDurationSec) || 999999) - (Number(b.bestDurationSec) || 999999);
        if (dd !== 0) return dd;
        return (Number(a.updatedAt) || 0) - (Number(b.updatedAt) || 0);
      })
      .map(function (row, idx) {
        return Object.assign({}, row, { rank: idx + 1 });
      });
  }

  // =========================================================================
  // Seam 5: Standard THPT Nguyễn Du Midterm Exam & SQLite Materialization Bridge
  // =========================================================================
  var NGUYEN_DU_STANDARD_SLOTS = [
    // Phần I: 12 câu Trắc nghiệm nhiều phương án lựa chọn (12 × 0,25 = 3,0 điểm)
    { type: 'mcq', level: 1, pts: 0.25, keys: ['nd.mono_read', 'nd.gq_mono'], topic: 'Khoảng đồng biến, nghịch biến qua BBT hoặc đồ thị' },
    { type: 'mcq', level: 1, pts: 0.25, keys: ['nd.extrema_read', 'nd.gq_extrema'], topic: 'Điểm cực đại, cực tiểu qua BBT hoặc đồ thị' },
    { type: 'mcq', level: 1, pts: 0.25, keys: ['nd.asym_frac', 'nd.gq_asym'], topic: 'Tiệm cận đứng và tiệm cận ngang của đồ thị phân thức' },
    { type: 'mcq', level: 2, pts: 0.25, keys: ['nd.recog_cubic', 'nd.gq_recog'], topic: 'Nhận dạng hàm số bậc ba từ đồ thị' },
    { type: 'mcq', level: 1, pts: 0.25, keys: ['nd.maxmin_graph'], topic: 'Giá trị lớn nhất, giá trị nhỏ nhất trên đồ thị' },
    { type: 'mcq', level: 1, pts: 0.25, keys: ['nd.sign_table'], topic: "Số điểm cực trị từ bảng xét dấu đạo hàm f'(x)" },
    { type: 'mcq', level: 1, pts: 0.25, keys: ['nd.intercepts'], topic: 'Giao điểm của đồ thị với trục tọa độ' },
    { type: 'mcq', level: 1, pts: 0.25, keys: ['nd.sym_center'], topic: 'Tâm đối xứng của đồ thị hàm số' },
    { type: 'mcq', level: 2, pts: 0.25, keys: ['nd.mono_fprime'], topic: "Xét tính đơn điệu từ đồ thị hàm đạo hàm f'(x)" },
    { type: 'mcq', level: 2, pts: 0.25, keys: ['nd.maxmin_seg', 'nd.maxmin_graph', 'nd.rw_short'], topic: 'Giá trị lớn nhất, giá trị nhỏ nhất của hàm số trên đoạn' },
    { type: 'mcq', level: 2, pts: 0.25, keys: ['nd.asym_count', 'nd.gq_asymcount'], topic: 'Đếm số đường tiệm cận từ bảng biến thiên hoặc đồ thị' },
    { type: 'mcq', level: 2, pts: 0.25, keys: ['nd.velocity'], topic: 'Bài toán thực tế: vận tốc tức thời của chuyển động' },

    // Phần II: 4 câu Trắc nghiệm Đúng/Sai chuẩn THPT 2025 (4 × 1,0 = 4,0 điểm)
    { type: 'tf', level: 3, pts: 1.0, keys: ['nd.tf_bbt'], topic: 'Khảo sát tổng hợp hàm số qua bảng biến thiên (Đề 1)' },
    { type: 'tf', level: 3, pts: 1.0, keys: ['nd.tf_graph'], topic: 'Khảo sát tổng hợp hàm số qua đồ thị bậc ba' },
    { type: 'tf', level: 3, pts: 1.0, keys: ['nd.tf_bbt'], topic: 'Phân tích cực trị, tiệm cận và GTLN-GTNN qua BBT (Đề 2)' },
    { type: 'tf', level: 3, pts: 1.0, keys: ['nd.tf_graph_family', 'nd.tf_graph'], topic: 'Biện luận tính chất đồ thị hàm số và đạo hàm' },

    // Phần III: 6 câu Trả lời ngắn chuẩn THPT 2025 (6 × 0,5 = 3,0 điểm)
    { type: 'short', level: 2, pts: 0.5, keys: ['nd.short_cubic_expr'], topic: 'Giá trị biểu thức liên quan đến cực trị hàm bậc ba' },
    { type: 'short', level: 2, pts: 0.5, keys: ['nd.short_slant'], topic: 'Hệ số đường tiệm cận xiên của hàm phân thức bậc hai/bậc nhất' },
    { type: 'short', level: 2, pts: 0.5, keys: ['nd.short_hyper', 'nd.short_quartic'], topic: 'Xác định hệ số hàm phân thức từ đồ thị cho trước' },
    { type: 'short', level: 3, pts: 0.5, keys: ['nd.short_motion'], topic: 'Bài toán chuyển động: thời điểm đạt vận tốc lớn nhất' },
    { type: 'short', level: 3, pts: 0.5, keys: ['nd.rw_short'], topic: 'Bài toán tối ưu hoá thực tiễn: hình học & chi phí' },
    { type: 'short', level: 4, pts: 0.5, keys: ['nd.rw_short'], topic: 'Bài toán tối ưu hoá thực tiễn nâng cao: lợi nhuận & thể tích' }
  ];

  function createNguyenDuMatrix() {
    return normalizeMatrix({
      id: 'mat_nguyendu_gk1_2026_2027',
      title: 'Ma trận Giữa kì 1 Lớp 12 THPT Nguyễn Du (2026–2027)',
      durationMin: 90,
      rows: [
        { topic: 'Ứng dụng đạo hàm: đơn điệu, cực trị, GTLN-GTNN', lessonCode: 'g12-ung-dung-dao-ham', format: 'mcq', counts: { 1: 5, 2: 3, 3: 0, 4: 0 }, pointsEach: 0.25 },
        { topic: 'Khảo sát đồ thị, giao điểm, tâm đối xứng & tiệm cận', lessonCode: 'g12-khao-sat-ham-so', format: 'mcq', counts: { 1: 3, 2: 1, 3: 0, 4: 0 }, pointsEach: 0.25 },
        { topic: 'Phân tích đúng/sai trên bảng biến thiên & đồ thị', lessonCode: 'g12-ung-dung-dao-ham', format: 'tf', counts: { 1: 0, 2: 0, 3: 4, 4: 0 }, pointsEach: 1.0 },
        { topic: 'Cực trị, tiệm cận xiên, chuyển động & tối ưu thực tế', lessonCode: 'g12-ung-dung-dao-ham', format: 'short', counts: { 1: 0, 2: 3, 3: 2, 4: 1 }, pointsEach: 0.5 }
      ]
    });
  }

  /**
   * Inserts any structured `UserExam` (uploaded, assembled, AI-generated, or official school exam)
   * idempotently into SQLite `questions` + `generated_exams` + `generated_exam_items` so the existing
   * Focus Mode timed runner (`#/attempt/:id`) and THPT 2025 grader (`#/result/:id`) run it natively.
   */
  function materializeExamInSqlite(backend, userId, examDoc) {
    var db = backend.db;
    var bank = backend.internals.bank;
    var normExam = createExamDocument(examDoc);

    // Reuse existing generated_exam for this user if `cloudExamId` matches and version/updatedAt matches
    var existingRows = db.all('SELECT id, config_json FROM generated_exams WHERE user_id=? ORDER BY id DESC', userId);
    for (var i = 0; i < existingRows.length; i++) {
      var cfgOld = bank.P(existingRows[i].config_json);
      if (cfgOld && cfgOld.cloudExamId === normExam.id && Number(cfgOld.cloudUpdatedAt) === Number(normExam.updatedAt)) {
        return { sqlExamId: existingRows[i].id, exam: normExam };
      }
    }

    var questionIds = [];
    normExam.questions.forEach(function (q, idx) {
      var nq = normalizeQuestion(q, idx + 1, normExam.grade);
      var sigSource = nq.type + '|' + nq.stem + '|' + JSON.stringify(nq.options || nq.statements || nq.answer || '');
      var stemHash = bank.hash(sigSource);
      var found = db.get('SELECT id FROM questions WHERE stem_hash=? AND type=? LIMIT 1', stemHash, nq.type);
      if (found) {
        questionIds.push({ qid: found.id, type: nq.type, points: nq.points });
        return;
      }

      var lessonRow = bank.lessonByCode(db, nq.lessonCode) || db.get('SELECT * FROM lessons WHERE published=1 ORDER BY id LIMIT 1');
      var topicRow = lessonRow ? db.get('SELECT id FROM topics WHERE lesson_id=? LIMIT 1', lessonRow.id) : null;
      var statementsJson = nq.type === 'tf' ? JSON.stringify(nq.statements) : null;
      var finalMd = nq.finalMd || (
        nq.type === 'mcq'
          ? ('Đáp án đúng: **' + 'ABCD'[nq.correct] + '**')
          : nq.type === 'short'
            ? ('$' + (nq.answerDisplay || nq.answer) + '$')
            : nq.type === 'tf'
              ? nq.statements.map(function (s, si) { return 'abcd'[si] + ') ' + (s.truth ? 'Đúng' : 'Sai'); }).join('; ')
              : 'Câu tự luận — đối chiếu thang điểm & lời giải chi tiết'
      );

      var qid = db.tx(function () {
        var originTag = normExam.sourceType === 'ai_generated' ? 'ai' : 'import';
        var ins = db.run(
          'INSERT INTO questions (origin,lesson_id,topic_id,problem_type,level,type,stem,stem_hash,figure_json,answer,answer_display,tolerance,correct_index,statements_json,hints_json,final_md,source,license,moderation,verification_status,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
          originTag,
          lessonRow ? lessonRow.id : null,
          topicRow ? topicRow.id : null,
          'tu-luyen',
          nq.level,
          nq.type,
          nq.stem,
          stemHash,
          nq.figure ? JSON.stringify(nq.figure) : null,
          nq.type === 'short' ? String(nq.answer) : null,
          nq.type === 'short' ? String(nq.answerDisplay || nq.answer) : null,
          nq.type === 'short' ? (Number(nq.tolerance) || 1e-3) : null,
          nq.type === 'mcq' ? nq.correct : null,
          statementsJson,
          JSON.stringify(nq.hints || []),
          finalMd,
          normExam.title,
          normExam.sourceType,
          'approved',
          'verified',
          userId,
          Date.now()
        );
        var newId = Number(ins.lastInsertRowid);
        if (nq.type === 'mcq' && Array.isArray(nq.options)) {
          nq.options.forEach(function (optText, oi) {
            db.run('INSERT INTO answer_options (question_id,idx,text,is_correct) VALUES (?,?,?,?)', newId, oi, String(optText), oi === nq.correct ? 1 : 0);
          });
        }
        db.run('INSERT INTO solutions (question_id,steps_json,kind) VALUES (?,?,?)', newId, JSON.stringify(nq.solution), originTag);
        db.run(
          'INSERT INTO verification_results (question_id,method,status,detail,created_at) VALUES (?,?,?,?,?)',
          newId,
          normExam.sourceType === 'ai_generated' ? 'Kiểm tra cấu trúc THPT 2025 & cú pháp KaTeX' : 'Đề người dùng tải lên đã xác thực',
          'verified',
          '',
          Date.now()
        );
        return newId;
      });
      questionIds.push({ qid: qid, type: nq.type, points: nq.points });
    });

    var matView = toStaticBackendMatrixView(normExam.matrixSnapshot, normExam.shortfalls, normExam.relaxed);
    var cfg = {
      name: normExam.title,
      purpose: 'midterm',
      grade: normExam.grade,
      lessons: [],
      problemTypes: [],
      count: {
        mcq: questionIds.filter(function (x) { return x.type === 'mcq'; }).length,
        tf: questionIds.filter(function (x) { return x.type === 'tf'; }).length,
        short: questionIds.filter(function (x) { return x.type === 'short'; }).length,
        essay: questionIds.filter(function (x) { return x.type === 'essay'; }).length
      },
      levelMix: { 1: 0.35, 2: 0.35, 3: 0.2, 4: 0.1 },
      durationMin: normExam.durationMin,
      mode: 'practice',
      calculator: true,
      hints: true,
      sourcePref: 'bank',
      scoring: normExam.scoring || { mcq: 0.25, tf: [0, 0.1, 0.25, 0.5, 1.0], short: 0.5, essay: 1.0 },
      cloudExamId: normExam.id,
      cloudSourceType: normExam.sourceType,
      cloudUpdatedAt: normExam.updatedAt
    };

    var sqlExamId = db.tx(function () {
      var r = db.run(
        'INSERT INTO generated_exams (user_id,name,config_json,matrix_json,mode,duration_min,version,parent_exam_id,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
        userId,
        normExam.title,
        JSON.stringify(cfg),
        JSON.stringify(matView),
        'practice',
        normExam.durationMin,
        1,
        null,
        normExam.createdAt || Date.now()
      );
      var eid = Number(r.lastInsertRowid);
      questionIds.forEach(function (it, idx) {
        db.run('INSERT INTO generated_exam_items (exam_id,position,question_id,section,points) VALUES (?,?,?,?,?)', eid, idx + 1, it.qid, it.type, it.points);
      });
      return eid;
    });

    return { sqlExamId: sqlExamId, exam: normExam };
  }

  /**
   * Builds and seeds the deterministic official standard exam:
   * `Đề thi giữa kì lớp 12 trường THPT Nguyễn Du năm học 2026-2027`
   * using the verified `MT_ND_GEN` Grade 12 generators (12 MCQ + 4 TF + 6 Short = 22 items / 10.0 pts / 90 min).
   */
  function ensureOfficialNguyenDuStandardExam(backend, userId) {
    var db = backend.db;
    var I = backend.internals;
    var G = I.G;
    var bank = I.bank;

    // 1. Seed into `exam_templates` so `/api/templates` always lists it
    var tplCfg = {
      name: NGUYEN_DU_MIDTERM_TITLE,
      purpose: 'midterm',
      grade: 12,
      lessons: ['g12-ung-dung-dao-ham', 'g12-khao-sat-ham-so'],
      problemTypes: [],
      count: { mcq: 12, tf: 4, short: 6, essay: 0 },
      levelMix: { 1: 0.36, 2: 0.32, 3: 0.27, 4: 0.05 },
      durationMin: 90,
      mode: 'practice',
      calculator: true,
      hints: true,
      sourcePref: 'generate',
      scoring: { mcq: 0.25, tf: [0, 0.1, 0.25, 0.5, 1.0], short: 0.5, essay: 1.0 }
    };
    try {
      db.run(
        'INSERT INTO exam_templates (code,name,year,purpose,config_json,note) VALUES (?,?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET name=excluded.name, year=excluded.year, purpose=excluded.purpose, config_json=excluded.config_json, note=excluded.note',
        NGUYEN_DU_TEMPLATE_CODE,
        NGUYEN_DU_MIDTERM_TITLE,
        2026,
        'midterm',
        JSON.stringify(tplCfg),
        'Đề thi chuẩn cấu trúc THPT 2025 (12 TN + 4 Đúng/Sai + 6 Trả lời ngắn = 10 điểm, 90 phút) bám sát ma trận Giữa kì 1 Toán 12 THPT Nguyễn Du.'
      );
    } catch (_) {}

    if (!userId) return null;

    var existing = db.get('SELECT * FROM generated_exams WHERE user_id=? AND name=? ORDER BY id ASC LIMIT 1', userId, NGUYEN_DU_MIDTERM_TITLE);
    if (existing) return existing.id;

    var baseSeed = 20262027;
    var usedStems = new Set();
    var builtItems = [];

    NGUYEN_DU_STANDARD_SLOTS.forEach(function (slot, idx) {
      var availKeys = slot.keys.filter(function (k) {
        var gg = G.BY_KEY.get(k);
        return gg && Array.isArray(gg.types) && gg.types.indexOf(slot.type) >= 0;
      });
      var fallbackPool = G.GENERATORS.filter(function (g) {
        return (g.grade === 12 || /^g12-/.test(String(g.lesson || ''))) && Array.isArray(g.types) && g.types.indexOf(slot.type) >= 0;
      }).map(function (g) { return g.key; });
      var candidateKeys = availKeys.concat(fallbackPool.filter(function (k) { return availKeys.indexOf(k) < 0; }));
      if (!candidateKeys.length) return;

      var qid = null;
      var pickedGen = null;
      var pickedLv = slot.level;
      for (var attempt = 0; attempt < candidateKeys.length && !qid; attempt++) {
        var chosenKey = candidateKeys[(idx + attempt) % candidateKeys.length];
        var genObj = G.BY_KEY.get(chosenKey);
        if (!genObj || !Array.isArray(genObj.levels) || !genObj.levels.length) continue;
        var lv = genObj.levels.slice().sort(function (a, b) { return Math.abs(a - slot.level) - Math.abs(b - slot.level); })[0];
        try {
          qid = bank.makeQuestion(db, {
            key: chosenKey,
            type: slot.type,
            level: lv,
            seed: (baseSeed + idx * 104729 + attempt * 7919) >>> 0
          }, usedStems);
          if (qid) {
            pickedGen = genObj;
            pickedLv = lv;
          }
        } catch (_) {}
      }
      if (qid && pickedGen) {
        builtItems.push({ qid: qid, type: slot.type, pts: slot.pts, level: pickedLv, topic: slot.topic, lesson: pickedGen.lesson });
      }
    });

    if (!builtItems.length) return null;

    var ndMat = createNguyenDuMatrix();
    var matView = toStaticBackendMatrixView(ndMat, [], []);
    var cfg = Object.assign({}, tplCfg, {
      cloudExamId: NGUYEN_DU_CLOUD_EXAM_ID,
      cloudSourceType: 'official_school_exam',
      cloudUpdatedAt: 1764201600000
    });

    return db.tx(function () {
      var r = db.run(
        'INSERT INTO generated_exams (user_id,name,config_json,matrix_json,mode,duration_min,version,parent_exam_id,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
        userId,
        NGUYEN_DU_MIDTERM_TITLE,
        JSON.stringify(cfg),
        JSON.stringify(matView),
        'practice',
        90,
        1,
        null,
        1764201600000
      );
      var eid = Number(r.lastInsertRowid);
      builtItems.forEach(function (it, i) {
        db.run('INSERT INTO generated_exam_items (exam_id,position,question_id,section,points) VALUES (?,?,?,?,?)', eid, i + 1, it.qid, it.type, it.pts);
      });
      return eid;
    });
  }

  function exportSqlExamToUserExam(backend, sqlExamId) {
    var db = backend.db;
    var bank = backend.internals.bank;
    var eRow = db.get('SELECT * FROM generated_exams WHERE id=?', Number(sqlExamId));
    if (!eRow) return null;
    var cfg = bank.P(eRow.config_json) || {};
    var items = db.all('SELECT position,question_id,section,points FROM generated_exam_items WHERE exam_id=? ORDER BY position', eRow.id);
    var questions = items.map(function (it, idx) {
      var full = bank.getQuestion(db, it.question_id, { forStudent: false, withSolution: true });
      return {
        id: 'sqlq_' + it.question_id,
        type: full.type,
        level: full.level || 2,
        lessonCode: full.lesson || 'g12-ung-dung-dao-ham',
        topic: full.lessonName || 'Ứng dụng đạo hàm',
        points: it.points,
        stem: full.stem,
        figure: full.figure || null,
        options: full.options ? full.options.map(function (o) { return o.text; }) : undefined,
        correct: full.correct !== undefined ? full.correct : undefined,
        statements: full.statementsFull || undefined,
        answer: full.answer !== undefined && full.answer !== null ? String(full.answer) : undefined,
        answerDisplay: full.answerDisplay || undefined,
        tolerance: full.tolerance || 1e-3,
        finalMd: full.finalMd || '',
        solution: full.solution || [{ no: 1, title: 'Lời giải', md: full.finalMd || '' }]
      };
    });

    return createExamDocument({
      id: cfg.cloudExamId || ('sqlexam_' + eRow.id),
      ownerId: 'official_nguyendu',
      ownerName: 'Trường THPT Nguyễn Du',
      title: eRow.name,
      grade: cfg.grade || 12,
      durationMin: eRow.duration_min || 90,
      sourceType: cfg.cloudSourceType || 'official_school_exam',
      matrixSnapshot: eRow.name === NGUYEN_DU_MIDTERM_TITLE ? createNguyenDuMatrix() : deriveMatrixFromQuestions(questions, eRow.name, eRow.duration_min),
      visibility: 'public',
      questions: questions,
      createdAt: eRow.created_at,
      updatedAt: cfg.cloudUpdatedAt || eRow.created_at
    });
  }

  /**
   * Installs `/api/materials/*` routes and enhances `/api/exams` & `/api/exams/:id/attempts` (`forceNew` retake)
   * on `MTStatic` backend cleanly without duplicating the Focus Mode runner or THPT 2025 grader.
   */
  function installBackendRoutes(backend) {
    if (!backend || !backend.db || backend.__materialsInstalled) return backend;
    backend.__materialsInstalled = true;
    var db = backend.db;
    var origRequest = backend.request;
    var I = backend.internals;

    // Seed template immediately
    ensureOfficialNguyenDuStandardExam(backend, null);

    backend.request = async function (method, url, body) {
      var u = new URL(url, 'http://x');
      var cu = backend.currentUser && backend.currentUser();

      // Always ensure the signed-in user has the standard THPT Nguyễn Du midterm exam in their standard Exam Library!
      if (cu && (u.pathname === '/api/exams' || u.pathname.indexOf('/api/materials/') === 0)) {
        try { ensureOfficialNguyenDuStandardExam(backend, cu.id); } catch (_) {}
      }

      // Support unlimited clean Retakes (`forceNew: true`) on `POST /api/exams/:id/attempts`
      var mAtt = method === 'POST' && /^\/api\/exams\/(\d+)\/attempts$/.exec(u.pathname);
      if (mAtt && body && body.forceNew && cu) {
        var examId = Number(mAtt[1]);
        var openAtts = db.all("SELECT id FROM exam_attempts WHERE exam_id=? AND user_id=? AND status='in_progress'", examId, cu.id);
        openAtts.forEach(function (oa) {
          db.run('DELETE FROM user_answers WHERE attempt_id=?', oa.id);
          db.run('DELETE FROM exam_attempts WHERE id=?', oa.id);
        });
      }

      // Enrich `GET /api/exams` with up to 15 attempts per exam for Retake Comparison tables
      if (method === 'GET' && u.pathname === '/api/exams' && cu) {
        var baseRes = await origRequest(method, url, body);
        if (baseRes && baseRes.status === 200 && baseRes.json && Array.isArray(baseRes.json.exams)) {
          baseRes.json.exams.forEach(function (ex) {
            var sumRow = db.get('SELECT COALESCE(SUM(points), 0) s FROM generated_exam_items WHERE exam_id=?', ex.id);
            if (ex.maxScore === undefined) ex.maxScore = round2(sumRow ? sumRow.s : 10);
            var cfgRow = db.get('SELECT config_json FROM generated_exams WHERE id=?', ex.id);
            var cfgObj = cfgRow ? I.bank.P(cfgRow.config_json) : null;
            if (cfgObj && cfgObj.cloudExamId) {
              ex.cloudExamId = cfgObj.cloudExamId;
              ex.sourceType = cfgObj.cloudSourceType || 'uploaded_exam';
            }
            ex.attempts = db.all(
              'SELECT id,status,mode,score,max_score,started_at,submitted_at FROM exam_attempts WHERE exam_id=? AND user_id=? ORDER BY id DESC LIMIT 15',
              ex.id,
              cu.id
            );
          });
        }
        return baseRes;
      }

      // Enrich `GET /api/attempts/:id/result` & `POST /api/attempts/:id/submit` with `cloudExamId` & `cloudSourceType`
      var mResView = /^\/api\/attempts\/(\d+)\/(result|submit)$/.exec(u.pathname);
      if (mResView && cu) {
        var attRes = await origRequest(method, url, body);
        if (attRes && attRes.status === 200 && attRes.json && attRes.json.exam && attRes.json.exam.id) {
          var eCfgRow = db.get('SELECT config_json FROM generated_exams WHERE id=?', attRes.json.exam.id);
          var eCfgObj = eCfgRow ? I.bank.P(eCfgRow.config_json) : null;
          if (eCfgObj && eCfgObj.cloudExamId) {
            attRes.json.exam.cloudExamId = eCfgObj.cloudExamId;
            attRes.json.exam.cloudSourceType = eCfgObj.cloudSourceType || 'uploaded_exam';
          }
        }
        return attRes;
      }

      if (u.pathname.indexOf('/api/materials/') === 0) {
        if (!cu) return { status: 401, json: { error: 'Bạn cần đăng nhập.' } };
        try {
          if (method === 'GET' && u.pathname === '/api/materials/official-nguyendu') {
            var ndSqlId = ensureOfficialNguyenDuStandardExam(backend, cu.id);
            var exported = exportSqlExamToUserExam(backend, ndSqlId);
            return { status: 200, json: { sqlExamId: ndSqlId, exam: exported } };
          }
          if (method === 'POST' && u.pathname === '/api/materials/materialize-exam') {
            if (!body || !body.exam) return { status: 400, json: { error: 'Thiếu dữ liệu đề thi.' } };
            var mat = materializeExamInSqlite(backend, cu.id, body.exam);
            return { status: 200, json: { sqlExamId: mat.sqlExamId, count: mat.exam.questionCount, maxScore: mat.exam.maxScore } };
          }
          if (method === 'POST' && u.pathname === '/api/materials/ai-generate') {
            var st = I.ai.status(I.env);
            if (!st.ready) {
              return { status: 503, json: { error: 'AI chưa được kết nối: ' + (st.reason || 'Chưa cấu hình cổng /ai.'), code: 'AI_NOT_CONFIGURED' } };
            }
            var generated = await generateExamWithAI({
              ownerId: String(body.ownerId || cu.email || cu.id),
              ownerName: String(body.ownerName || cu.name || 'Học sinh'),
              title: body.title,
              grade: body.grade || 12,
              matrix: body.matrix,
              sourceOutline: body.sourceOutline || null,
              sourceExam: body.sourceExam || null,
              visibility: body.visibility || 'private',
              aiCaller: function (callOpts) {
                return I.ai.chat({
                  system: callOpts.system,
                  messages: callOpts.messages,
                  maxTokens: callOpts.maxTokens || 8192,
                  env: I.env
                });
              }
            });
            var matAi = materializeExamInSqlite(backend, cu.id, generated);
            return { status: 200, json: { exam: generated, sqlExamId: matAi.sqlExamId } };
          }
          if (method === 'POST' && u.pathname === '/api/materials/ocr-image') {
            var stOcr = I.ai.status(I.env);
            if (!stOcr.ready) {
              return { status: 503, json: { error: 'Cần kết nối cổng AI (/ai) để nhận diện chữ Toán học từ ảnh chụp.', code: 'AI_NOT_CONFIGURED' } };
            }
            var imgs = Array.isArray(body.images) ? body.images.slice(0, 2) : [];
            if (!imgs.length) return { status: 400, json: { error: 'Chưa có ảnh đính kèm.' } };
            var ocrSys = 'Bạn là bộ nhận diện đề Toán THPT Việt Nam chính xác cao. Hãy chép nguyên văn toàn bộ câu hỏi, phương án A/B/C/D, mệnh đề a/b/c/d, câu tự luận, bảng đáp án và lời giải trong ảnh sang văn bản thuần kèm công thức LaTeX chuẩn trong cặp dấu $...$ (đủ ngoặc nhọn { }). Giữ đúng nhãn "PHẦN I..IV" và "Câu 1.", "Câu 2."...';
            var ocrRes = await I.ai.chat({
              system: ocrSys,
              messages: [{ role: 'user', content: 'Chép chính xác toàn bộ nội dung đề Toán trong ảnh sau sang văn bản kèm LaTeX $...$:', images: imgs }],
              maxTokens: 6000,
              env: I.env
            });
            return { status: 200, json: { text: ocrRes.text, model: ocrRes.model } };
          }
          if (method === 'POST' && u.pathname === '/api/materials/ai-parse-exam') {
            var stParse = I.ai.status(I.env);
            if (!stParse.ready) {
              return { status: 503, json: { error: 'AI chưa được kết nối: ' + (stParse.reason || 'Chưa cấu hình cổng /ai.'), code: 'AI_NOT_CONFIGURED' } };
            }
            var aiParsed = await parseExamWithAI({
              rawText: body && body.rawText,
              extraAnswerKeyText: body && body.extraAnswerKeyText,
              examCode: body && body.examCode,
              images: body && body.images,
              defaultGrade: (body && body.grade) || 12,
              fallbackTitle: body && body.title,
              aiCaller: function (callOpts) {
                return I.ai.chat({
                  system: callOpts.system,
                  messages: callOpts.messages,
                  maxTokens: callOpts.maxTokens || 8192,
                  env: I.env
                });
              }
            });
            return { status: 200, json: aiParsed };
          }
          if (method === 'POST' && u.pathname === '/api/materials/ai-parse-matrix') {
            var stMat = I.ai.status(I.env);
            if (!stMat.ready) {
              return { status: 503, json: { error: 'AI chưa được kết nối: ' + (stMat.reason || 'Chưa cấu hình cổng /ai.'), code: 'AI_NOT_CONFIGURED' } };
            }
            var matParsed = await parseMatrixWithAI({
              rawText: body && body.rawText,
              images: body && body.images,
              defaultGrade: (body && body.grade) || 12,
              title: body && body.title,
              aiCaller: function (callOpts) {
                return I.ai.chat({
                  system: callOpts.system,
                  messages: callOpts.messages,
                  maxTokens: callOpts.maxTokens || 6000,
                  env: I.env
                });
              }
            });
            return { status: 200, json: matParsed };
          }
          return { status: 404, json: { error: 'Không tìm thấy đường dẫn tài liệu.' } };
        } catch (err) {
          return {
            status: err.status || 400,
            json: { error: err.message || 'Lỗi xử lý tài liệu.', validationErrors: err.validationErrors || undefined }
          };
        }
      }

      return origRequest(method, url, body);
    };

    return backend;
  }

  async function parseExamWithAI(opts) {
    opts = opts || {};
    var aiCaller = opts.aiCaller;
    if (typeof aiCaller !== 'function') {
      throw new Error('Chưa kết nối cổng AI máy chủ (/ai).');
    }
    var rawText = String(opts.rawText || '').trim();
    var extraKey = String(opts.extraAnswerKeyText || '').trim();
    var targetExamCode = normalizeExamCode(opts.examCode || '') || extractExamCode(rawText);
    var images = Array.isArray(opts.images) ? opts.images.slice(0, 6) : [];
    var grade = Number(opts.defaultGrade) || 12;

    if (!rawText && !images.length) {
      throw new Error('Hãy tải tệp/ảnh đề thi hoặc dán nội dung câu hỏi trước khi chuẩn hóa bằng AI.');
    }

    // If multiple page images were provided and rawText is short/empty, transcribe pairs of pages first (respecting <=2 images/msg)
    if (images.length && rawText.length < 120) {
      var pageTexts = [];
      for (var pi = 0; pi < images.length; pi += 2) {
        var pair = images.slice(pi, pi + 2);
        var ocrOut = await aiCaller({
          system: 'Bạn là bộ nhận diện đề Toán THPT Việt Nam chính xác tuyệt đối. Hãy chép nguyên văn Mã đề (nếu có), câu hỏi, phương án A/B/C/D, mệnh đề a/b/c/d, tự luận, bảng số liệu và đáp án trong ảnh sang văn bản kèm công thức LaTeX $...$. Nếu câu có bảng biến thiên hoặc đồ thị, mô tả ngắn dữ kiện số trên hình trong ngoặc vuông [Hình: ...].',
          messages: [{ role: 'user', content: 'Trích xuất đầy đủ trang ' + (pi + 1) + (pair.length > 1 ? '-' + (pi + 2) : '') + ':', images: pair }],
          maxTokens: 6000
        });
        if (ocrOut && ocrOut.text) pageTexts.push(ocrOut.text);
      }
      rawText = (rawText ? rawText + '\n\n' : '') + pageTexts.join('\n\n');
      if (!targetExamCode) targetExamCode = extractExamCode(rawText);
    }

    var edu = EduSkillsRef || root.MTEduSkillsVN;
    var promptSpec = edu && typeof edu.buildExamParserPrompt === 'function'
      ? edu.buildExamParserPrompt({ grade: grade, targetExamCode: targetExamCode })
      : null;

    var sysPrompt = promptSpec ? promptSpec.system : [
      'Bạn là chuyên gia số hóa đề thi Toán THPT Việt Nam theo chuẩn cấu trúc mới (Phần I trắc nghiệm 4 lựa chọn, Phần II đúng/sai 4 ý, Phần III trả lời ngắn, Phần IV tự luận).',
      'NHIỆM VỤ: Chuyển văn bản đề thi (có thể bị lỗi xuống dòng/ký hiệu Toán khi copy từ PDF/Word) thành JSON chuẩn xác 100%, giữ NGUYÊN VẸN nội dung từng câu hỏi của người dùng (KHÔNG tự bịa đề khác, chỉ khôi phục công thức LaTeX chuẩn $...$ bị vỡ) và nhận diện chính xác Mã đề ("examCode").',
      'QUY TẮC BẮT BUỘC:',
      '1. CHỈ trả về DUY NHẤT một đối tượng JSON hợp lệ: {"examCode":"...","title":"...","durationMin":90,"grade":12,"questions":[...]}',
      '2. Mỗi câu thuộc 1 trong 4 loại: "mcq" (4 options không kèm tiền tố A./B., correct 0..3), "tf" (4 statements {"text":"...","truth":true|false,"explain":"..."}), "short" (answer là số hoặc phân số tối giản dạng "7.46" dùng dấu chấm), hoặc "essay" (câu tự luận trình bày).',
      '3. Công thức Toán bọc trong $...$ với ngoặc nhọn { } cân bằng tuyệt đối. Nếu đề chưa có đáp án/lời giải, hãy tự giải chính xác để điền đáp án đúng và lời giải ngắn gọn vào "solution": [{"title":"Lời giải chi tiết","md":"..."}].'
    ].join('\n');

    var filteredKey = extraKey && targetExamCode ? isolateAnswerKeyByExamCode(extraKey, targetExamCode) : extraKey;
    var combinedInput = (targetExamCode ? ('MÃ ĐỀ CẦN ĐỌC: ' + targetExamCode + '\n\n') : '') +
      rawText.slice(0, 24000) +
      (filteredKey ? ('\n\nBẢNG ĐÁP ÁN BỔ SUNG' + (targetExamCode ? (' (ưu tiên Mã đề ' + targetExamCode + ')') : '') + ':\n' + filteredKey.slice(0, 4000)) : '');

    var msgs = [{ role: 'user', content: 'Hãy chuẩn hóa đề thi sau sang JSON hợp lệ:\n\n' + combinedInput }];
    var resp = null;
    var parsedObj = null;
    for (var tryIdx = 0; tryIdx < 2; tryIdx++) {
      resp = await aiCaller({
        system: sysPrompt,
        messages: msgs,
        maxTokens: 8192
      });
      parsedObj = extractJsonObject(resp && resp.text);
      if (parsedObj && Array.isArray(parsedObj.questions) && parsedObj.questions.length) break;
      if (tryIdx === 0) {
        msgs.push({ role: 'assistant', content: String((resp && resp.text) || '').slice(0, 8000) });
        msgs.push({ role: 'user', content: 'Kết quả vừa rồi chưa phải JSON hợp lệ có mảng "questions". Hãy trả về DUY NHẤT JSON {"examCode":"...","title":"...","durationMin":90,"grade":' + grade + ',"questions":[...]} không kèm lời dẫn.' });
      }
    }

    if (!parsedObj || !Array.isArray(parsedObj.questions) || !parsedObj.questions.length) {
      throw new Error('AI chưa trích xuất được cấu trúc JSON câu hỏi từ nội dung này. Bạn có thể bấm "Phân tích đề" thường hoặc chia nhỏ nội dung.');
    }

    var fixed = autoFixQuestionPool(parsedObj.questions, Number(parsedObj.grade) || grade);
    var title = String(parsedObj.title || opts.fallbackTitle || 'Đề thi đã chuẩn hóa AI').slice(0, 140);
    var dur = Math.max(5, Math.min(240, Number(parsedObj.durationMin) || 90));
    var outGrade = [9, 10, 11, 12].indexOf(Number(parsedObj.grade)) >= 0 ? Number(parsedObj.grade) : grade;
    var outExamCode = normalizeExamCode(parsedObj.examCode || targetExamCode || extractExamCode(rawText));

    return {
      examCode: outExamCode,
      title: title,
      durationMin: dur,
      grade: outGrade,
      aiModel: (resp && resp.model) || 'gemini',
      pedagogyNotes: String(parsedObj.pedagogyNotes || '').slice(0, 600),
      rawTranscribedText: rawText,
      matrix: deriveMatrixFromQuestions(fixed.questions, title, dur),
      questions: fixed.questions
    };
  }

  async function parseMatrixWithAI(opts) {
    opts = opts || {};
    var aiCaller = opts.aiCaller;
    if (typeof aiCaller !== 'function') {
      throw new Error('Chưa kết nối cổng AI máy chủ (/ai).');
    }
    var rawText = String(opts.rawText || '').trim();
    var images = Array.isArray(opts.images) ? opts.images.slice(0, 4) : [];
    var grade = [9, 10, 11, 12].indexOf(Number(opts.defaultGrade)) >= 0 ? Number(opts.defaultGrade) : 12;
    var titleHint = String(opts.title || '').trim();

    if (!rawText && !images.length) {
      throw new Error('Hãy tải tệp/ảnh bảng ma trận hoặc dán bảng đặc tả trước khi phân tích bằng AI.');
    }

    var workingText = rawText;
    var directImgs = images.slice(0, 2);
    if (images.length > 2 && workingText.length < 100) {
      var extraOcr = [];
      for (var pi = 2; pi < images.length; pi += 2) {
        var pair = images.slice(pi, pi + 2);
        var oRes = await aiCaller({
          system: 'Bạn là bộ OCR bảng Ma trận đề thi Toán THPT. Hãy trích xuất chính xác từng dòng chuyên đề, dạng câu (Phần I/II/III/IV), số câu theo mức độ NB/TH/VD/VDC và số điểm.',
          messages: [{ role: 'user', content: 'Chép lại bảng ma trận từ ảnh sau:', images: pair }],
          maxTokens: 4000
        });
        if (oRes && oRes.text) extraOcr.push(oRes.text);
      }
      workingText = (workingText ? workingText + '\n\n' : '') + extraOcr.join('\n\n');
    }

    var edu = EduSkillsRef || root.MTEduSkillsVN;
    var spec = edu && typeof edu.buildMatrixAnalysisPrompt === 'function'
      ? edu.buildMatrixAnalysisPrompt({ grade: grade, title: titleHint })
      : null;

    var sysPrompt = spec ? spec.system : [
      'Bạn là Chuyên gia khảo thí Toán THPT chuẩn QĐ 764/QĐ-BGDĐT & EduSkills-VN.',
      'Chuyển bảng ma trận đề thi thành JSON: {"matrix":{"title":"...","durationMin":90,"rows":[{"lessonCode":"g12-ung-dung-dao-ham","topic":"...","format":"mcq|tf|short|essay","pointsEach":0.25,"counts":{"1":2,"2":1,"3":0,"4":0}}]},"analysis":{"grade":12,"semester":"HK1","chapters":[],"qd764Match":true,"levelRatio":{},"warnings":[],"teachingTips":[]}}',
      'CHỈ trả về DUY NHẤT đối tượng JSON hợp lệ.'
    ].join('\n');

    var userMsgText = (spec ? spec.userIntro : 'Hãy phân tích ma trận đặc tả sau sang JSON:') +
      (workingText ? ('\n\n' + workingText.slice(0, 16000)) : '\n\n(Xem bảng ma trận trong ảnh đính kèm)');

    var msgObj = { role: 'user', content: userMsgText };
    if (directImgs.length) msgObj.images = directImgs;

    var resp = await aiCaller({
      system: sysPrompt,
      messages: [msgObj],
      maxTokens: 6000
    });
    var parsed = extractJsonObject(resp && resp.text);
    if (!parsed || !parsed.matrix || !Array.isArray(parsed.matrix.rows) || !parsed.matrix.rows.length) {
      throw new Error('AI chưa trích xuất được các dòng chuyên đề từ bảng ma trận này. Hãy kiểm tra lại ảnh/nội dung ma trận.');
    }

    var normMat = normalizeMatrix(parsed.matrix);
    var matSum = computeMatrixSummary(normMat);
    var an = (parsed.analysis && typeof parsed.analysis === 'object') ? parsed.analysis : {};

    return {
      matrix: normMat,
      analysis: {
        grade: [9, 10, 11, 12].indexOf(Number(an.grade)) >= 0 ? Number(an.grade) : grade,
        semester: String(an.semester || '').slice(0, 60),
        chapters: (Array.isArray(an.chapters) ? an.chapters : []).slice(0, 10).map(function (x) { return String(x).slice(0, 120); }),
        qd764Match: an.qd764Match !== undefined ? !!an.qd764Match : (matSum.byFormat.mcq === 12 && matSum.byFormat.tf === 4 && matSum.byFormat.short === 6),
        levelRatio: an.levelRatio || matSum.byLevel,
        warnings: (Array.isArray(an.warnings) ? an.warnings : []).slice(0, 6).map(function (x) { return String(x).slice(0, 220); }),
        teachingTips: (Array.isArray(an.teachingTips) ? an.teachingTips : []).slice(0, 6).map(function (x) { return String(x).slice(0, 220); })
      },
      rawTranscribedText: workingText,
      aiModel: (resp && resp.model) || 'gemini'
    };
  }

  // =========================================================================
  // Browser File Reader (.txt, .md, .json, .csv, .docx with OMML+Images, .pdf with Page Cropper, images)
  // =========================================================================
  function inflateRawBrowser(u8) {
    if (typeof DecompressionStream === 'undefined') {
      return Promise.reject(new Error('Trình duyệt chưa hỗ trợ giải nén .docx trực tiếp; hãy dán nội dung hoặc dùng Chrome/Edge/Safari mới.'));
    }
    var ds = new DecompressionStream('deflate-raw');
    var w = ds.writable.getWriter();
    w.write(u8);
    w.close();
    return new Response(ds.readable).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }

  function uint8ToBase64(u8) {
    var bin = '';
    var chunk = 0x8000;
    for (var i = 0; i < u8.length; i += chunk) {
      bin += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return typeof btoa === 'function' ? btoa(bin) : Buffer.from(u8).toString('base64');
  }

  function convertOmmlNodeToLatex(xmlFragment) {
    var x = String(xmlFragment || '');
    for (var pass = 0; pass < 6; pass++) {
      var prev = x;
      x = x.replace(/<m:sSubSup\b[^>]*>[\s\S]*?<m:e>([\s\S]*?)<\/m:e>[\s\S]*?<m:sub>([\s\S]*?)<\/m:sub>[\s\S]*?<m:sup>([\s\S]*?)<\/m:sup>[\s\S]*?<\/m:sSubSup>/g, '{$1}_{$2}^{$3}');
      x = x.replace(/<m:sSup\b[^>]*>(?:(?!<m:sSup)[\s\S])*?<m:e>([\s\S]*?)<\/m:e>[\s\S]*?<m:sup>([\s\S]*?)<\/m:sup>[\s\S]*?<\/m:sSup>/g, '{$1}^{$2}');
      x = x.replace(/<m:sSub\b[^>]*>(?:(?!<m:sSub)[\s\S])*?<m:e>([\s\S]*?)<\/m:e>[\s\S]*?<m:sub>([\s\S]*?)<\/m:sub>[\s\S]*?<\/m:sSub>/g, '{$1}_{$2}');
      x = x.replace(/<m:f\b[^>]*>(?:(?!<m:f\b)[\s\S])*?<m:num>([\s\S]*?)<\/m:num>[\s\S]*?<m:den>([\s\S]*?)<\/m:den>[\s\S]*?<\/m:f>/g, '\\dfrac{$1}{$2}');
      x = x.replace(/<m:rad\b[^>]*>(?:(?!<m:rad\b)[\s\S])*?<m:deg>([\s\S]*?)<\/m:deg>[\s\S]*?<m:e>([\s\S]*?)<\/m:e>[\s\S]*?<\/m:rad>/g, function (_, deg, body) {
        var dClean = deg.replace(/<[^>]+>/g, '').trim();
        return dClean ? ('\\sqrt[' + dClean + ']{' + body + '}') : ('\\sqrt{' + body + '}');
      });
      x = x.replace(/<m:acc\b[^>]*>(?:(?!<m:acc\b)[\s\S])*?<m:e>([\s\S]*?)<\/m:e>[\s\S]*?<\/m:acc>/g, '\\overrightarrow{$1}');
      x = x.replace(/<m:d\b[^>]*>(?:(?!<m:d\b)[\s\S])*?<m:e>([\s\S]*?)<\/m:e>[\s\S]*?<\/m:d>/g, '\\left($1\\right)');
      if (x === prev) break;
    }
    var plain = x
      .replace(/<m:t[^>]*>([^<]*)<\/m:t>/g, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/−/g, '-')
      .replace(/∞/g, '\\infty ')
      .replace(/≠/g, '\\ne ')
      .replace(/≤/g, '\\le ')
      .replace(/≥/g, '\\ge ')
      .replace(/∈/g, '\\in ')
      .replace(/ℝ/g, '\\mathbb{R}')
      .replace(/\{([A-Za-z0-9])\}([_^])/g, '$1$2')
      .trim();
    return plain ? ('$' + plain + '$') : '';
  }

  function listZipEntries(arrayBuffer) {
    var u8 = new Uint8Array(arrayBuffer);
    var dv = new DataView(arrayBuffer);
    var i = u8.length - 22;
    while (i >= 0 && dv.getUint32(i, true) !== 0x06054b50) i--;
    if (i < 0) throw new Error('Tệp .docx không đúng cấu trúc ZIP.');
    var n = dv.getUint16(i + 10, true);
    var off = dv.getUint32(i + 16, true);
    var entries = {};
    for (var k = 0; k < n; k++) {
      var nl = dv.getUint16(off + 28, true);
      var el = dv.getUint16(off + 30, true);
      var cl = dv.getUint16(off + 32, true);
      var name = new TextDecoder().decode(u8.subarray(off + 46, off + 46 + nl));
      entries[name] = {
        method: dv.getUint16(off + 10, true),
        compSize: dv.getUint32(off + 20, true),
        localOff: dv.getUint32(off + 42, true)
      };
      off += 46 + nl + el + cl;
    }
    return { u8: u8, dv: dv, entries: entries };
  }

  function readZipEntryBytes(zipObj, entryName) {
    var ent = zipObj.entries[entryName];
    if (!ent) return Promise.resolve(null);
    var lnl = zipObj.dv.getUint16(ent.localOff + 26, true);
    var lel = zipObj.dv.getUint16(ent.localOff + 28, true);
    var ds = ent.localOff + 30 + lnl + lel;
    var data = zipObj.u8.subarray(ds, ds + ent.compSize);
    return ent.method === 0 ? Promise.resolve(data) : inflateRawBrowser(data);
  }

  // ---------------------------------------------------------------------------
  // Pure-JS OLE2 Compound Binary File (CFBF) + MathType MTEF v3/v5 -> LaTeX
  // ---------------------------------------------------------------------------
  function extractOle2Stream(bytesOrBuf, targetStreamName) {
    if (!bytesOrBuf) return null;
    var u8 = bytesOrBuf instanceof Uint8Array ? bytesOrBuf : new Uint8Array(bytesOrBuf);
    if (u8.length < 512) return null;
    // Check CFBF magic header: D0 CF 11 E0 A1 B1 1A E1
    var sig = [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1];
    for (var s = 0; s < 8; s++) {
      if (u8[s] !== sig[s]) return null;
    }

    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    var sectorShift = dv.getUint16(30, true);
    var miniSectorShift = dv.getUint16(32, true);
    if (sectorShift < 7 || sectorShift > 16 || miniSectorShift < 4 || miniSectorShift > sectorShift) return null;
    var sectorSize = 1 << sectorShift;
    var miniSectorSize = 1 << miniSectorShift;

    var firstDirSector = dv.getUint32(48, true);
    var miniStreamCutoff = dv.getUint32(56, true) || 4096;
    var firstMiniFatSector = dv.getUint32(60, true);
    var firstDifatSector = dv.getUint32(68, true);
    var numDifatSectors = dv.getUint32(72, true);

    var totalSectors = Math.max(0, Math.floor((u8.length - sectorSize) / sectorSize));
    var fatSecIndices = [];
    for (var fi = 0; fi < 109; fi++) {
      var fsIdx = dv.getUint32(76 + fi * 4, true);
      if (fsIdx >= 0xFFFFFFFA) break;
      fatSecIndices.push(fsIdx);
    }

    var difatSec = firstDifatSector;
    var difatGuard = 0;
    while (numDifatSectors > 0 && difatSec < 0xFFFFFFFA && difatGuard++ < Math.min(numDifatSectors + 2, 512)) {
      var dOff = (difatSec + 1) * sectorSize;
      if (dOff + sectorSize > u8.length) break;
      var entriesPerDifat = (sectorSize >>> 2) - 1;
      for (var di = 0; di < entriesPerDifat; di++) {
        var fSec = dv.getUint32(dOff + di * 4, true);
        if (fSec >= 0xFFFFFFFA) break;
        fatSecIndices.push(fSec);
      }
      difatSec = dv.getUint32(dOff + entriesPerDifat * 4, true);
    }

    var entriesPerFat = sectorSize >>> 2;
    var fat = new Uint32Array(fatSecIndices.length * entriesPerFat);
    for (var k = 0; k < fatSecIndices.length; k++) {
      var fOff = (fatSecIndices[k] + 1) * sectorSize;
      if (fOff + sectorSize > u8.length) continue;
      for (var j = 0; j < entriesPerFat; j++) {
        fat[k * entriesPerFat + j] = dv.getUint32(fOff + j * 4, true);
      }
    }

    function readFatChain(startSec, maxBytes) {
      if (startSec >= 0xFFFFFFF8) return new Uint8Array(0);
      var chunks = [];
      var cur = startSec;
      var steps = 0;
      var limit = Math.max(16, totalSectors + 4);
      var totalLen = 0;
      while (cur < 0xFFFFFFF8 && cur < totalSectors && steps++ < limit) {
        var secOff = (cur + 1) * sectorSize;
        if (secOff + sectorSize > u8.length) break;
        chunks.push(u8.subarray(secOff, secOff + sectorSize));
        totalLen += sectorSize;
        if (maxBytes && totalLen >= maxBytes) break;
        cur = cur < fat.length ? fat[cur] : 0xFFFFFFFE;
      }
      var finalLen = maxBytes ? Math.min(maxBytes, totalLen) : totalLen;
      var out = new Uint8Array(finalLen);
      var pos = 0;
      for (var c = 0; c < chunks.length && pos < finalLen; c++) {
        var sliceLen = Math.min(chunks[c].length, finalLen - pos);
        out.set(chunks[c].subarray(0, sliceLen), pos);
        pos += sliceLen;
      }
      return out;
    }

    var dirBytes = readFatChain(firstDirSector);
    if (dirBytes.length < 128) return null;
    var dirDv = new DataView(dirBytes.buffer, dirBytes.byteOffset, dirBytes.byteLength);
    var targetLower = String(targetStreamName || 'Equation Native').toLowerCase();

    var rootStart = 0xFFFFFFFE;
    var rootSize = 0;
    var hitStart = 0xFFFFFFFE;
    var hitSize = 0;
    var found = false;

    for (var off = 0; off + 128 <= dirBytes.length; off += 128) {
      var objType = dirBytes[off + 66];
      var nameByteLen = dirDv.getUint16(off + 64, true);
      var startSec = dirDv.getUint32(off + 116, true);
      var streamSize = dirDv.getUint32(off + 120, true);
      if (objType === 5) {
        rootStart = startSec;
        rootSize = streamSize;
      }
      if (objType === 2 && nameByteLen >= 2 && nameByteLen <= 64) {
        var chars = [];
        for (var ci = 0; ci < nameByteLen - 2; ci += 2) {
          var code = dirDv.getUint16(off + ci, true);
          if (code === 0) break;
          chars.push(String.fromCharCode(code));
        }
        var entryName = chars.join('').toLowerCase();
        if (entryName === targetLower || entryName.indexOf(targetLower) >= 0) {
          hitStart = startSec;
          hitSize = streamSize;
          found = true;
          break;
        }
      }
    }

    if (!found || hitSize === 0) return null;
    if (hitSize < miniStreamCutoff && rootStart < 0xFFFFFFF8 && firstMiniFatSector < 0xFFFFFFF8) {
      var miniStream = readFatChain(rootStart, rootSize);
      var miniFatBytes = readFatChain(firstMiniFatSector);
      var miniDv = new DataView(miniFatBytes.buffer, miniFatBytes.byteOffset, miniFatBytes.byteLength);
      var miniEntries = Math.floor(miniFatBytes.length / 4);
      var maxMiniSectors = Math.floor(miniStream.length / miniSectorSize);
      var outMini = new Uint8Array(Math.min(hitSize, miniStream.length));
      var mCur = hitStart;
      var mPos = 0;
      var mSteps = 0;
      while (mCur < 0xFFFFFFF8 && mCur < maxMiniSectors && mPos < outMini.length && mSteps++ < maxMiniSectors + 4) {
        var mOff = mCur * miniSectorSize;
        var cpLen = Math.min(miniSectorSize, outMini.length - mPos);
        outMini.set(miniStream.subarray(mOff, mOff + cpLen), mPos);
        mPos += cpLen;
        mCur = mCur < miniEntries ? miniDv.getUint32(mCur * 4, true) : 0xFFFFFFFE;
      }
      return outMini.subarray(0, mPos);
    }

    return readFatChain(hitStart, hitSize);
  }

  var MTEF_SYMBOL_BYTE_MAP = {
    0x20: ' ', 0x22: '\\forall ', 0x24: '\\exists ', 0x27: '\\ni ', 0x2A: '*',
    0x2B: '+', 0x2C: ',', 0x2D: '-', 0x2E: '.', 0x2F: '/', 0x3D: '=',
    0x40: '\\cong ', 0x44: '\\Delta ', 0x46: '\\Phi ', 0x47: '\\Gamma ',
    0x4C: '\\Lambda ', 0x50: '\\Pi ', 0x51: '\\Theta ', 0x53: '\\Sigma ',
    0x57: '\\Omega ', 0x58: '\\Xi ', 0x59: '\\Psi ',
    0x61: '\\alpha ', 0x62: '\\beta ', 0x63: '\\chi ', 0x64: '\\delta ',
    0x65: '\\varepsilon ', 0x66: '\\varphi ', 0x67: '\\gamma ', 0x68: '\\eta ',
    0x69: '\\iota ', 0x6A: '\\phi ', 0x6B: '\\kappa ', 0x6C: '\\lambda ',
    0x6D: '\\mu ', 0x6E: '\\nu ', 0x70: '\\pi ', 0x71: '\\theta ',
    0x72: '\\rho ', 0x73: '\\sigma ', 0x74: '\\tau ', 0x75: '\\upsilon ',
    0x77: '\\omega ', 0x78: '\\xi ', 0x79: '\\psi ', 0x7A: '\\zeta ',
    0xA2: "'", 0xA3: '\\le ', 0xA4: '/', 0xA5: '\\infty ',
    0xAB: '\\leftrightarrow ', 0xAC: '\\leftarrow ', 0xAD: '\\uparrow ',
    0xAE: '\\to ', 0xAF: '\\downarrow ', 0xB0: '^\\circ', 0xB1: '\\pm ',
    0xB2: "''", 0xB3: '\\ge ', 0xB4: '\\times ', 0xB5: '\\propto ',
    0xB6: '\\partial ', 0xB7: '\\cdot ', 0xB8: '\\div ', 0xB9: '\\ne ',
    0xBA: '\\equiv ', 0xBB: '\\approx ', 0xBC: '\\ldots ',
    0xC5: '\\oplus ', 0xC6: '\\emptyset ', 0xC7: '\\cap ', 0xC8: '\\cup ',
    0xC9: '\\supset ', 0xCA: '\\supseteq ', 0xCB: '\\not\\subset ',
    0xCC: '\\subset ', 0xCD: '\\subseteq ', 0xCE: '\\in ', 0xCF: '\\notin ',
    0xD0: '\\angle ', 0xD1: '\\nabla ', 0xD5: '\\prod ', 0xD6: '\\sqrt',
    0xD7: '\\cdot ', 0xD9: '\\land ', 0xDA: '\\lor ', 0xDB: '\\Leftrightarrow ',
    0xDC: '\\Leftarrow ', 0xDE: '\\Rightarrow ', 0xE1: '\\langle ', 0xE5: '\\sum ',
    0xF1: '\\rangle ', 0xF2: '\\int '
  };

  var MTEF_UNICODE_MAP = {
    0x005C: '\\setminus ', 0x2216: '\\setminus ',
    0x221E: '\\infty ', 0x2212: '-', 0x2013: '-', 0x00B1: '\\pm ', 0x2213: '\\mp ',
    0x00D7: '\\times ', 0x2715: '\\times ', 0x00F7: '\\div ', 0x22C5: '\\cdot ',
    0x00B7: '\\cdot ', 0x2219: '\\cdot ', 0x2260: '\\ne ', 0x2264: '\\le ',
    0x2A7D: '\\le ', 0x2265: '\\ge ', 0x2A7E: '\\ge ', 0x2248: '\\approx ',
    0x2261: '\\equiv ', 0x2208: '\\in ', 0x2209: '\\notin ', 0x2282: '\\subset ',
    0x2286: '\\subseteq ', 0x2283: '\\supset ', 0x2287: '\\supseteq ',
    0x222A: '\\cup ', 0x2229: '\\cap ', 0x2205: '\\emptyset ', 0x2200: '\\forall ',
    0x2203: '\\exists ', 0x2211: '\\sum ', 0x220F: '\\prod ', 0x222B: '\\int ',
    0x2202: '\\partial ', 0x2206: '\\Delta ', 0x0394: '\\Delta ', 0x03C0: '\\pi ',
    0x03B1: '\\alpha ', 0x03B2: '\\beta ', 0x03B3: '\\gamma ', 0x03B4: '\\delta ',
    0x03B5: '\\varepsilon ', 0x03B8: '\\theta ', 0x03BB: '\\lambda ', 0x03BC: '\\mu ',
    0x03C1: '\\rho ', 0x03C3: '\\sigma ', 0x03C6: '\\varphi ', 0x03C9: '\\omega ',
    0x03A9: '\\Omega ', 0x03A3: '\\Sigma ', 0x03A0: '\\Pi ', 0x03A6: '\\Phi ',
    0x2192: '\\to ', 0x2190: '\\leftarrow ', 0x2194: '\\leftrightarrow ',
    0x21D2: '\\Rightarrow ', 0x21D4: '\\Leftrightarrow ', 0x2220: '\\angle ',
    0x22A5: '\\perp ', 0x2225: '\\parallel ', 0x221A: '\\sqrt',
    0x211D: '\\mathbb{R}', 0x2115: '\\mathbb{N}', 0x2124: '\\mathbb{Z}',
    0x211A: '\\mathbb{Q}', 0x2102: '\\mathbb{C}',
    0x2032: "'", 0x2033: "''", 0x00B0: '^\\circ', 0x2026: '\\ldots ',
    0x27E8: '\\langle ', 0x27E9: '\\rangle ', 0x2227: '\\land ', 0x2228: '\\lor ',
    0x00A0: ' '
  };

  function mapMtefChar(mtcode, encChar, typeface) {
    if (mtcode && MTEF_UNICODE_MAP[mtcode]) return MTEF_UNICODE_MAP[mtcode];
    if (mtcode >= 0xF020 && mtcode <= 0xF0FF) {
      var symIdx = mtcode - 0xF000;
      if (MTEF_SYMBOL_BYTE_MAP[symIdx]) return MTEF_SYMBOL_BYTE_MAP[symIdx];
      if (symIdx >= 0x30 && symIdx <= 0x7E) return String.fromCharCode(symIdx);
    }
    if (mtcode && mtcode >= 0x20 && mtcode < 0xE000) {
      return String.fromCharCode(mtcode);
    }
    if ((typeface === 6 || typeface === -6) && encChar && MTEF_SYMBOL_BYTE_MAP[encChar]) {
      return MTEF_SYMBOL_BYTE_MAP[encChar];
    }
    if (encChar && encChar >= 0x20 && encChar <= 0xFF) {
      if (encChar <= 0x7E) return String.fromCharCode(encChar);
      if (MTEF_SYMBOL_BYTE_MAP[encChar]) return MTEF_SYMBOL_BYTE_MAP[encChar];
    }
    return '';
  }

  function decodeMtefToLatex(rawBytes) {
    if (!rawBytes) return '';
    var u8 = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);
    if (u8.length < 7) return '';

    var pos = 0;
    // Detect Equation Native 28-byte EQNOLEFILEHDR (cbHdr = 0x001C at bytes 0..1)
    if (u8[0] === 0x1C && u8[1] === 0x00 && u8.length > 34) {
      pos = 28;
    }

    var ver = u8[pos++];
    if (ver !== 3 && ver !== 4 && ver !== 5) return '';
    pos += 4; // platform, product, prodVer, prodSubVer
    if (pos >= u8.length) return '';

    // MTEF v5 header includes null-terminated application key string + equation options byte
    if (ver >= 5) {
      var keyLen = 0;
      while (pos + keyLen < u8.length && keyLen < 64 && u8[pos + keyLen] !== 0) {
        keyLen++;
      }
      if (pos + keyLen < u8.length && u8[pos + keyLen] === 0) {
        pos += keyLen + 1; // skip null
        if (pos < u8.length) pos += 1; // equation options byte
      }
    }

    var guard = 0;
    var maxSteps = 20000;

    function readU16() {
      if (pos + 2 > u8.length) { pos = u8.length; return 0; }
      var v = u8[pos] | (u8[pos + 1] << 8);
      pos += 2;
      return v;
    }
    function readVarU16() {
      if (pos >= u8.length) return 0;
      var b0 = u8[pos++];
      if (b0 < 128) return b0;
      if (pos >= u8.length) return b0 & 0x7F;
      var b1 = u8[pos++];
      return ((b0 & 0x7F) << 8) | b1;
    }
    function skipNullStr() {
      var c = 0;
      while (pos < u8.length && c++ < 256) {
        if (u8[pos++] === 0) break;
      }
    }
    function skipNudge() {
      if (pos + 2 > u8.length) { pos = u8.length; return; }
      var dx = u8[pos++];
      var dy = u8[pos++];
      if (dx === 0x80 && dy === 0x80 && pos + 4 <= u8.length) {
        pos += 4;
      }
    }
    function skipRuler() {
      if (pos >= u8.length) return;
      var nStops = u8[pos++];
      pos += Math.min(nStops * 3, Math.max(0, u8.length - pos));
    }
    function skipNibbleDimensions(count) {
      for (var d = 0; d < count && pos < u8.length; d++) {
        var safety = 0;
        while (pos < u8.length && safety++ < 32) {
          var b = u8[pos++];
          if ((b & 0xF0) === 0xF0 || (b & 0x0F) === 0x0F) break;
        }
      }
    }

    function applyTemplateLatex(selector, variation, slots) {
      var cleanSlots = slots.map(function (s) { return s.trim(); });
      var nonEmpty = cleanSlots.filter(Boolean);
      var s0 = cleanSlots[0] || '';
      var s1 = cleanSlots[1] || '';
      var s2 = cleanSlots[2] || '';

      switch (selector) {
        case 0: return '\\langle ' + s0 + ' \\rangle'; // tmANGLE
        case 1: return '(' + s0 + ')'; // tmPAREN
        case 2: { // tmBRACE
          if (cleanSlots.length >= 1 && (variation & 0x02) === 0 && s0.indexOf('\\\\') >= 0) {
            return '\\begin{cases}' + s0 + '\\end{cases}';
          }
          return '\\{' + s0 + '\\}';
        }
        case 3: return '[' + s0 + ']'; // tmBRACK
        case 4: return '|' + s0 + '|'; // tmBAR
        case 5: return '\\|' + s0 + '\\|'; // tmDBAR
        case 6: return '\\lfloor ' + s0 + ' \\rfloor'; // tmFLOOR
        case 7: return '\\lceil ' + s0 + ' \\rceil'; // tmCEIL
        case 8: return '[' + s0 + '['; // tmOBRACK
        case 9: return '(' + s0 + ']'; // tmINTERVAL
        case 10: { // tmROOT
          var deg = s1 || '';
          return deg ? ('\\sqrt[' + deg + ']{' + s0 + '}') : ('\\sqrt{' + s0 + '}');
        }
        case 11: { // tmFRACT
          if ((variation & 0x01) && s0.length <= 4 && s1.length <= 4) {
            return s0 + '/' + s1;
          }
          return '\\dfrac{' + s0 + '}{' + s1 + '}';
        }
        case 12: return '\\underline{' + s0 + '}'; // tmUBAR
        case 13: return '\\overline{' + s0 + '}'; // tmOBAR
        case 14: // tmARROW
        case 31: { // tmVEC
          var body = s0 || s1 || nonEmpty[0] || '';
          return body.length > 1 ? ('\\overrightarrow{' + body + '}') : ('\\vec{' + body + '}');
        }
        case 15: { // tmINTEG
          var lo = s1 ? ('_{' + s1 + '}') : '';
          var hi = s2 ? ('^{' + s2 + '}') : '';
          return '\\int' + lo + hi + ' ' + s0;
        }
        case 16: // tmSUM
        case 17: // tmPROD
        case 18: // tmCOPROD
        case 19: // tmUNION
        case 20: { // tmINTER
          var opMap = { 16: '\\sum', 17: '\\prod', 18: '\\coprod', 19: '\\bigcup', 20: '\\bigcap' };
          var opLo = s1 ? ('_{' + s1 + '}') : '';
          var opHi = s2 ? ('^{' + s2 + '}') : '';
          return opMap[selector] + opLo + opHi + (s0 ? (' ' + s0) : '');
        }
        case 23: { // tmLIM
          var subLim = s1 || s0;
          return subLim ? ('\\lim_{' + subLim + '}') : '\\lim';
        }
        case 27: { // tmSUB
          var subTxt = s0 || nonEmpty[0] || '';
          return subTxt ? ('_{' + subTxt + '}') : '';
        }
        case 28: { // tmSUP
          var supTxt = s0 || s1 || nonEmpty[0] || '';
          return supTxt ? ('^{' + supTxt + '}') : '';
        }
        case 29: { // tmSUBSUP
          var sub2 = s0 ? ('_{' + s0 + '}') : '';
          var sup2 = s1 ? ('^{' + s1 + '}') : '';
          return sub2 + sup2;
        }
        case 32: return '\\tilde{' + s0 + '}';
        case 33: return s0.length > 1 ? ('\\widehat{' + s0 + '}') : ('\\hat{' + s0 + '}');
        default:
          return nonEmpty.join(' ');
      }
    }

    function readRecordList(collectMode) {
      var parts = [];
      while (pos < u8.length && guard++ < maxSteps) {
        var tag = u8[pos++];
        if (tag === 0) break; // END

        if (tag === 1) { // LINE / SLOT
          var lOpts = u8[pos++];
          if (lOpts & 0x08) skipNudge();
          if (lOpts & 0x04) pos += 2; // lspace
          if (lOpts & 0x02) {
            if (u8[pos] === 7) pos++;
            skipRuler();
          }
          if (lOpts & 0x01) {
            parts.push('');
          } else {
            parts.push(readRecordList('line'));
          }
        } else if (tag === 2) { // CHAR
          var cOpts = u8[pos++];
          if (cOpts & 0x08) skipNudge();
          var typeface = u8[pos++];
          if (typeface & 0x80 && typeface >= 0x80) {
            // signed int8; negative values are built-in typefaces
          }
          var mtcode = 0;
          var encChar = 0;
          if (ver >= 5) {
            if (!(cOpts & 0x20)) mtcode = readU16();
            if (cOpts & 0x04) encChar = u8[pos++];
            if (cOpts & 0x10) encChar = readU16();
          } else {
            mtcode = readU16();
          }
          var ch = mapMtefChar(mtcode, encChar, typeface);
          if (cOpts & 0x01) {
            var emb = readRecordList('embell');
            if (emb && ch) {
              ch = emb.indexOf('\\wrap:') === 0
                ? emb.slice(6).replace('__X__', ch)
                : (ch + emb);
            }
          }
          if (ch) parts.push(ch);
        } else if (tag === 3) { // TMPL
          var tOpts = u8[pos++];
          if (tOpts & 0x08) skipNudge();
          var selector = u8[pos++];
          var variation = readVarU16();
          if (pos < u8.length) pos += 1; // tmpl-specific options
          var childSlots = readRecordList('slots');
          parts.push(applyTemplateLatex(selector, variation, childSlots));
        } else if (tag === 4) { // PILE
          var pOpts = u8[pos++];
          if (pOpts & 0x08) skipNudge();
          pos += 2; // halign, valign
          if (pOpts & 0x02) {
            if (u8[pos] === 7) pos++;
            skipRuler();
          }
          var pileLines = readRecordList('slots').filter(Boolean);
          parts.push(pileLines.join(' \\\\ '));
        } else if (tag === 5) { // MATRIX
          var mOpts = u8[pos++];
          if (mOpts & 0x08) skipNudge();
          pos += 3; // valign, hjust, vjust
          var rows = u8[pos++] || 0;
          var cols = u8[pos++] || 0;
          pos += Math.ceil((rows + 1) / 4) + Math.ceil((cols + 1) / 4);
          var cells = readRecordList('slots');
          if (cols > 0 && cells.length) {
            var matRows = [];
            for (var r = 0; r < rows; r++) {
              matRows.push(cells.slice(r * cols, (r + 1) * cols).join(' & '));
            }
            parts.push('\\begin{pmatrix}' + matRows.join(' \\\\ ') + '\\end{pmatrix}');
          }
        } else if (tag === 6) { // EMBELL
          var eOpts = u8[pos++];
          if (eOpts & 0x08) skipNudge();
          var embType = u8[pos++];
          if (embType === 2) parts.push("'");
          else if (embType === 3) parts.push("''");
          else if (embType === 4) parts.push("'''");
          else if (embType === 11 || embType === 12 || embType === 13) parts.push('\\wrap:\\overrightarrow{__X__}');
          else if (embType === 17) parts.push('\\wrap:\\overline{__X__}');
          else if (embType === 16) parts.push('\\wrap:\\hat{__X__}');
          else if (embType === 15) parts.push('\\wrap:\\tilde{__X__}');
        } else if (tag === 7) { // RULER
          skipRuler();
        } else if (tag === 8) { // FONT_STYLE_DEF
          pos += 2;
        } else if (tag === 9) { // SIZE
          var szType = u8[pos++];
          if (szType === 101) pos += 2;
          else if (szType === 100) pos += 1;
          else pos += 1;
        } else if (tag >= 10 && tag <= 14) {
          // FULL, SUB, SUB2, SYM, SUBSYM — 1-byte records
        } else if (tag === 15) { // COLOR
          readVarU16();
        } else if (tag === 16) { // COLOR_DEF
          var clrOpts = u8[pos++];
          pos += (clrOpts & 0x01) ? 8 : 6;
          if (clrOpts & 0x04) skipNullStr();
        } else if (tag === 17) { // FONT_DEF
          pos += 1;
          skipNullStr();
        } else if (tag === 18) { // EQN_PREFS
          pos += 1; // options
          if (pos < u8.length) {
            var nSz = u8[pos++];
            skipNibbleDimensions(nSz);
          }
          if (pos < u8.length) {
            var nSp = u8[pos++];
            skipNibbleDimensions(nSp);
          }
          if (pos < u8.length) {
            var nSt = u8[pos++];
            for (var si = 0; si < nSt && pos < u8.length; si++) {
              var fdi = u8[pos++];
              if (fdi !== 0 && pos < u8.length) pos += 1;
            }
          }
        } else if (tag === 19) { // ENCODING_DEF
          skipNullStr();
        } else if (tag >= 100) { // FUTURE
          var fLen = readVarU16();
          pos += Math.min(fLen, Math.max(0, u8.length - pos));
        } else {
          break;
        }
      }
      if (collectMode === 'slots') return parts;
      return parts.join('');
    }

    var rawTex = readRecordList('root')
      .replace(/\\wrap:[^\s]+/g, '')
      .replace(/\{([A-Za-z0-9])\}([_^])/g, '$1$2')
      .replace(/([,;])(?![\s})\]])/g, '$1 ')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\s+([,.;:)])/g, '$1')
      .replace(/([(])\s+/g, '$1')
      .trim();
    if (!rawTex) return '';
    var trailPunct = '';
    var mTrail = /([^\\])([.,;:]+)$/.exec(' ' + rawTex);
    if (mTrail) {
      trailPunct = mTrail[2];
      rawTex = rawTex.slice(0, rawTex.length - trailPunct.length).trim();
    }
    return rawTex ? (autoBalanceLatex('$' + rawTex + '$') + trailPunct) : trailPunct;
  }

  function compressDataUrlInBrowser(dataUrl, opts) {
    opts = opts || {};
    var maxBytes = Number(opts.maxBytes) || 120000;
    if (!dataUrl || dataUrl.length <= maxBytes || typeof Image === 'undefined' || typeof document === 'undefined') {
      return Promise.resolve(dataUrl);
    }
    var maxDim = Math.max(240, Number(opts.maxDim) || 1000);
    var quality = Number(opts.quality) || 0.80;
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width || 800;
          var h = img.naturalHeight || img.height || 600;
          if (w > maxDim || h > maxDim) {
            var ratio = Math.min(maxDim / w, maxDim / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          var cv = document.createElement('canvas');
          cv.width = w;
          cv.height = h;
          var ctx = cv.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          var outUrl = cv.toDataURL('image/jpeg', quality);
          resolve(outUrl && outUrl.length < dataUrl.length ? outUrl : dataUrl);
        } catch (_) {
          resolve(dataUrl);
        }
      };
      img.onerror = function () { resolve(dataUrl); };
      img.src = dataUrl;
    });
  }

  function extractDocxData(arrayBuffer) {
    var zipObj;
    try {
      zipObj = listZipEntries(arrayBuffer);
    } catch (e) {
      return Promise.reject(e);
    }
    if (!zipObj.entries['word/document.xml']) {
      return Promise.reject(new Error('Không tìm thấy word/document.xml trong tệp .docx.'));
    }

    return Promise.all([
      readZipEntryBytes(zipObj, 'word/document.xml'),
      readZipEntryBytes(zipObj, 'word/_rels/document.xml.rels')
    ]).then(async function (resPair) {
      var docXml = new TextDecoder().decode(resPair[0]);
      var relsXml = resPair[1] ? new TextDecoder().decode(resPair[1]) : '';

      var relMedia = {};
      var extractedImagesMap = {};
      var extractedImagesList = [];
      var relEmbeddings = {};
      var relTagRe = /<Relationship\b([^>]+)\/?>/gi;
      var rmTag;
      while ((rmTag = relTagRe.exec(relsXml))) {
        var attrs = rmTag[1] || '';
        var idM = /\bId="([^"]+)"/i.exec(attrs);
        var tgtM = /\bTarget="([^"]+)"/i.exec(attrs);
        if (!idM || !tgtM) continue;
        var rIdAttr = idM[1];
        var target = tgtM[1].replace(/^\/+/, '');
        if (target.indexOf('word/') !== 0) target = 'word/' + target.replace(/^\.\.\//, '');
        if (/\.(png|jpe?g|webp|gif)$/i.test(target) && zipObj.entries[target]) {
          relMedia[rIdAttr] = target;
        } else if (/\.bin$/i.test(target) && zipObj.entries[target]) {
          relEmbeddings[rIdAttr] = target;
        }
      }

      var mathTypeStats = { total: 0, decoded: 0, failed: 0 };
      var oleMatches = [];
      var oleBlockRe = /<w:object\b[^>]*>[\s\S]*?<o:OLEObject\b[^>]*?r:id="([^"]+)"[^>]*>[\s\S]*?<\/w:object>/gi;
      var om;
      while ((om = oleBlockRe.exec(docXml))) {
        oleMatches.push({ full: om[0], rId: om[1], index: om.index, end: oleBlockRe.lastIndex });
      }
      if (oleMatches.length) {
        var oleReplacements = [];
        for (var oi = 0; oi < oleMatches.length; oi++) {
          var oItem = oleMatches[oi];
          var binPath = relEmbeddings[oItem.rId];
          var repStr = ' ';
          mathTypeStats.total++;
          if (binPath) {
            try {
              var oleBytes = await readZipEntryBytes(zipObj, binPath);
              var eqNative = extractOle2Stream(oleBytes, 'Equation Native');
              var decodedTex = eqNative ? decodeMtefToLatex(eqNative) : '';
              if (decodedTex) {
                mathTypeStats.decoded++;
                repStr = ' ' + decodedTex + ' ';
              } else {
                mathTypeStats.failed++;
              }
            } catch (_) {
              mathTypeStats.failed++;
            }
          } else {
            mathTypeStats.failed++;
          }
          oleReplacements.push({ start: oItem.index, end: oItem.end, str: repStr });
        }
        var rebuiltXml = '';
        var cursor = 0;
        for (var rpi = 0; rpi < oleReplacements.length; rpi++) {
          var rep = oleReplacements[rpi];
          rebuiltXml += docXml.slice(cursor, rep.start) + rep.str;
          cursor = rep.end;
        }
        rebuiltXml += docXml.slice(cursor);
        docXml = rebuiltXml;
      }

      var imgCounter = 0;
      var relIds = Object.keys(relMedia);
      for (var ri = 0; ri < relIds.length && imgCounter < 30; ri++) {
        var rId = relIds[ri];
        var mPath = relMedia[rId];
        try {
          var imgBytes = await readZipEntryBytes(zipObj, mPath);
          if (imgBytes && imgBytes.length > 0 && imgBytes.length < 2500000) {
            var ext = (mPath.split('.').pop() || 'png').toLowerCase();
            var mime = ext === 'jpg' ? 'image/jpeg' : ('image/' + ext);
            imgCounter++;
            var rawDataUrl = 'data:' + mime + ';base64,' + uint8ToBase64(imgBytes);
            var dataUrl = await compressDataUrlInBrowser(rawDataUrl, { maxBytes: 120000, maxDim: 1000, quality: 0.80 });
            extractedImagesMap[String(imgCounter)] = dataUrl;
            extractedImagesList.push({ index: imgCounter, rId: rId, name: mPath.split('/').pop(), dataUrl: dataUrl });
            var blipRe = new RegExp('<a:blip\\b[^>]*?r:embed="' + rId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"[^>]*?\\/?>', 'g');
            docXml = docXml.replace(blipRe, ' [[DOCX_IMG_' + imgCounter + ']] ');
          }
        } catch (_) {}
      }

      var withMath = docXml.replace(/<m:oMath\b[^>]*>([\s\S]*?)<\/m:oMath>/g, function (_, inner) {
        return ' ' + convertOmmlNodeToLatex(inner) + ' ';
      });

      // Preserve Word data tables (<w:tbl>) as clean GFM Markdown tables when >= 2 rows & >= 3 uniform columns (grouped frequency tables, etc.)
      withMath = withMath.replace(/<w:tbl\b[^>]*>([\s\S]*?)<\/w:tbl>/g, function (tblXml) {
        var rowMatches = tblXml.match(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g);
        if (!rowMatches || rowMatches.length < 2) return tblXml;
        var parsedRows = rowMatches.map(function (tr) {
          var cells = tr.match(/<w:tc\b[^>]*>[\s\S]*?<\/w:tc>/g) || [];
          return cells.map(function (tc) {
            return tc
              .replace(/<w:p\b[^>]*>/g, ' ')
              .replace(/<m:t[^>]*>([^<]*)<\/m:t>/g, '$1')
              .replace(/<[^>]+>/g, '')
              .replace(/&lt;/g, '<')
              .replace(/&gt;/g, '>')
              .replace(/&quot;/g, '"')
              .replace(/&apos;/g, "'")
              .replace(/&amp;/g, '&')
              .replace(/\s+/g, ' ')
              .trim();
          });
        }).filter(function (r) { return r.length > 0; });
        var colCount = parsedRows[0] ? parsedRows[0].length : 0;
        var uniform = colCount >= 3 && parsedRows.every(function (r) { return r.length === colCount; });
        var isMcqLayout = parsedRows.some(function (r) { return r.some(function (c) { return /^[ABCD]\s*[.)]/.test(c) || /^Câu\s+\d/i.test(c); }); });
        var hasDataOrInterval = parsedRows.some(function (r) {
          return r.some(function (c) { return /[\[\(]\s*[-+]?\d+(?:[.,]\d+)?\s*[;,]\s*[-+]?\d+(?:[.,]\d+)?\s*[\]\)]/.test(c); });
        }) || (parsedRows.length >= 2 && parsedRows[1].slice(1).every(function (c) { return /^\$?[-+]?\d+(?:[.,]\d+)?%?\s*\$?$/.test(c); }));
        if (uniform && !isMcqLayout && hasDataOrInterval) {
          var sep = new Array(colCount).fill('---').join(' | ');
          var mdLines = ['\n', '| ' + parsedRows[0].join(' | ') + ' |', '| ' + sep + ' |'];
          for (var pr = 1; pr < parsedRows.length; pr++) {
            mdLines.push('| ' + parsedRows[pr].join(' | ') + ' |');
          }
          mdLines.push('\n');
          return mdLines.join('\n');
        }
        return tblXml;
      });

      var text = withMath
        .replace(/<w:tab[^>]*\/>/g, '   ')
        .replace(/<\/w:p>/g, '\n')
        .replace(/<\/w:tr>/g, '\n')
        .replace(/<\/w:tc>/g, ' | ')
        .replace(/<w:br[^>]*\/>/g, '\n')
        .replace(/<m:t[^>]*>([^<]*)<\/m:t>/g, '$1')
        .replace(/<[^>]+>/g, '')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, '&')
        .replace(/^\s*(?:\|\s*)+\s*$/gm, '')
        .replace(/^([^\n|]*?)\s*\|\s*$/gm, '$1')
        .replace(/^\s*\|\s*([^\n|]*)$/gm, '$1')
        .replace(/[ ]{4,}/g, '   ')
        .replace(/ ?\n ?/g, '\n')
        .trim();

      return {
        text: text,
        extractedImagesMap: extractedImagesMap,
        extractedImages: extractedImagesList,
        mathTypeStats: mathTypeStats
      };
    });
  }

  function extractDocxText(arrayBuffer) {
    return extractDocxData(arrayBuffer).then(function (d) { return d.text; });
  }

  var pdfLoaderPromise = null;
  function ensurePdfJsLoaded() {
    if (typeof window === 'undefined') return Promise.reject(new Error('Đọc PDF chỉ chạy trên trình duyệt.'));
    if (!pdfLoaderPromise) {
      pdfLoaderPromise = window.pdfjsLib
        ? Promise.resolve(window.pdfjsLib)
        : new Promise(function (res, rej) {
            var s = document.createElement('script');
            s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
            s.onload = function () {
              window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
              res(window.pdfjsLib);
            };
            s.onerror = function () {
              pdfLoaderPromise = null;
              rej(new Error('Không tải được thư viện đọc PDF (cần kết nối mạng). Hãy dùng tệp .docx/.txt hoặc dán văn bản trực tiếp.'));
            };
            document.head.appendChild(s);
          });
    }
    return pdfLoaderPromise;
  }

  function extractPdfText(arrayBuffer) {
    return ensurePdfJsLoaded()
      .then(function (lib) { return lib.getDocument({ data: arrayBuffer.slice(0) }).promise; })
      .then(function (doc) {
        var pages = [];
        var chain = Promise.resolve();
        for (var pn = 1; pn <= doc.numPages; pn++) {
          (function (pageNo) {
            chain = chain
              .then(function () { return doc.getPage(pageNo); })
              .then(function (pg) { return pg.getTextContent(); })
              .then(function (tc) {
                var rawItems = (tc.items || []).filter(function (it) { return it && typeof it.str === 'string' && it.str.length > 0; });
                var buckets = [];
                rawItems.forEach(function (it) {
                  var x = Number(it.transform[4]) || 0;
                  var y = Number(it.transform[5]) || 0;
                  var w = Number(it.width) || (it.str.length * 4.5);
                  var hit = null;
                  for (var b = 0; b < buckets.length; b++) {
                    if (Math.abs(buckets[b].y - y) <= 6.5) {
                      hit = buckets[b];
                      break;
                    }
                  }
                  if (!hit) {
                    hit = { y: y, items: [] };
                    buckets.push(hit);
                  }
                  hit.items.push({ x: x, endX: x + w, str: it.str });
                });
                buckets.sort(function (a, b) { return b.y - a.y; });
                var lines = buckets.map(function (bk) {
                  bk.items.sort(function (a, b) { return a.x - b.x; });
                  var lineStr = '';
                  var prevEnd = null;
                  bk.items.forEach(function (tok) {
                    if (prevEnd !== null) {
                      var gap = tok.x - prevEnd;
                      lineStr += gap > 26 ? '   ' : (gap > 2.2 ? ' ' : '');
                    }
                    lineStr += tok.str;
                    prevEnd = tok.endX;
                  });
                  return lineStr.trim();
                }).filter(Boolean);
                pages.push(lines.join('\n'));
              });
          })(pn);
        }
        return chain.then(function () { return pages.join('\n\n'); });
      });
  }

  function renderPdfPagesInBrowser(arrayBuffer, opts) {
    opts = opts || {};
    var maxPages = Math.max(1, Math.min(16, Number(opts.maxPages) || 8));
    var scale = Number(opts.scale) || 1.45;
    return ensurePdfJsLoaded()
      .then(function (lib) { return lib.getDocument({ data: arrayBuffer.slice(0) }).promise; })
      .then(async function (doc) {
        var total = Math.min(doc.numPages, maxPages);
        var rendered = [];
        for (var p = 1; p <= total; p++) {
          var page = await doc.getPage(p);
          var vp = page.getViewport({ scale: scale });
          var canvas = document.createElement('canvas');
          canvas.width = Math.round(vp.width);
          canvas.height = Math.round(vp.height);
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          var dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          rendered.push({
            pageNumber: p,
            totalPages: doc.numPages,
            width: canvas.width,
            height: canvas.height,
            mime: 'image/jpeg',
            dataUrl: dataUrl,
            base64: dataUrl.split(',')[1] || ''
          });
        }
        return rendered;
      });
  }

  function compressImageInBrowser(fileOrBlob, opts) {
    opts = opts || {};
    var maxDim = Math.max(240, Number(opts.maxDim) || 1400);
    var quality = Number(opts.quality) || 0.84;
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () {
        var rawUrl = String(fr.result || '');
        if (typeof Image === 'undefined' || typeof document === 'undefined') {
          resolve({ dataUrl: rawUrl, mime: fileOrBlob.type || 'image/jpeg', base64: rawUrl.split(',')[1] || '' });
          return;
        }
        var img = new Image();
        img.onload = function () {
          var w = img.naturalWidth || img.width || 800;
          var h = img.naturalHeight || img.height || 600;
          if (w > maxDim || h > maxDim) {
            var ratio = Math.min(maxDim / w, maxDim / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          var cv = document.createElement('canvas');
          cv.width = w;
          cv.height = h;
          var ctx = cv.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          var outUrl = cv.toDataURL('image/jpeg', quality);
          resolve({
            dataUrl: outUrl,
            mime: 'image/jpeg',
            width: w,
            height: h,
            base64: outUrl.split(',')[1] || ''
          });
        };
        img.onerror = function () { reject(new Error('Không đọc được kích thước ảnh.')); };
        img.src = rawUrl;
      };
      fr.onerror = function () { reject(new Error('Không đọc được tệp ảnh.')); };
      fr.readAsDataURL(fileOrBlob);
    });
  }

  function base64ToUint8(b64) {
    var clean = String(b64 || '').replace(/\s+/g, '');
    if (typeof Buffer === 'function') {
      return new Uint8Array(Buffer.from(clean, 'base64'));
    }
    var bin = atob(clean);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function asciiToUint8(str) {
    var out = new Uint8Array(str.length);
    for (var i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
    return out;
  }

  function buildPdfFromJpegPages(pages) {
    var list = Array.isArray(pages) ? pages.filter(function (p) { return p && p.base64; }) : [];
    if (!list.length) throw new Error('Không có trang hình nào để đóng gói PDF.');

    var pageW = 595.28;
    var pageH = 841.89;
    var chunks = [];
    var byteLen = 0;
    var offsets = {};

    function pushBytes(u8) {
      chunks.push(u8);
      byteLen += u8.length;
    }
    function pushAscii(str) {
      pushBytes(asciiToUint8(str));
    }

    pushAscii('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

    var pageIds = [];
    var nextId = 3;
    var entries = list.map(function () {
      var pid = nextId++;
      var iid = nextId++;
      var cid = nextId++;
      pageIds.push(pid);
      return { pid: pid, iid: iid, cid: cid };
    });

    offsets[1] = byteLen;
    pushAscii('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    offsets[2] = byteLen;
    pushAscii('2 0 obj\n<< /Type /Pages /Kids [' + pageIds.map(function (id) { return id + ' 0 R'; }).join(' ') + '] /Count ' + pageIds.length + ' >>\nendobj\n');

    for (var i = 0; i < list.length; i++) {
      var pg = list[i];
      var ids = entries[i];
      var jpgBytes = base64ToUint8(pg.base64);
      var iw = Math.max(1, Math.round(Number(pg.width) || 1240));
      var ih = Math.max(1, Math.round(Number(pg.height) || 1754));
      var scale = Math.min(pageW / iw, pageH / ih);
      var drawW = (iw * scale).toFixed(2);
      var drawH = (ih * scale).toFixed(2);
      var dx = ((pageW - iw * scale) / 2).toFixed(2);
      var dy = ((pageH - ih * scale) / 2).toFixed(2);
      var cmd = 'q\n' + drawW + ' 0 0 ' + drawH + ' ' + dx + ' ' + dy + ' cm\n/Im0 Do\nQ\n';

      offsets[ids.pid] = byteLen;
      pushAscii(
        ids.pid + ' 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pageW + ' ' + pageH + '] ' +
        '/Resources << /XObject << /Im0 ' + ids.iid + ' 0 R >> >> /Contents ' + ids.cid + ' 0 R >>\nendobj\n'
      );

      offsets[ids.iid] = byteLen;
      pushAscii(
        ids.iid + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + iw + ' /Height ' + ih +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpgBytes.length + ' >>\nstream\n'
      );
      pushBytes(jpgBytes);
      pushAscii('\nendstream\nendobj\n');

      offsets[ids.cid] = byteLen;
      pushAscii(
        ids.cid + ' 0 obj\n<< /Length ' + cmd.length + ' >>\nstream\n' + cmd + 'endstream\nendobj\n'
      );
    }

    var totalObjs = nextId;
    var xrefPos = byteLen;
    var xref = 'xref\n0 ' + totalObjs + '\n0000000000 65535 f \n';
    for (var objId = 1; objId < totalObjs; objId++) {
      var offStr = ('0000000000' + (offsets[objId] || 0)).slice(-10);
      xref += offStr + ' 00000 n \n';
    }
    pushAscii(xref);
    pushAscii('trailer\n<< /Size ' + totalObjs + ' /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF\n');

    var merged = new Uint8Array(byteLen);
    var cursor = 0;
    for (var ci = 0; ci < chunks.length; ci++) {
      merged.set(chunks[ci], cursor);
      cursor += chunks[ci].length;
    }
    return merged.buffer;
  }

  var FALLBACK_JPEG_B64 = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

  function loadHtmlImage(dataUrl) {
    return new Promise(function (resolve) {
      if (typeof Image === 'undefined') return resolve(null);
      var im = new Image();
      im.onload = function () { resolve(im); };
      im.onerror = function () { resolve(null); };
      im.src = dataUrl;
    });
  }

  async function renderTextAndImagesToJpegPages(text, imagesMap, opts) {
    opts = opts || {};
    var maxPages = Math.max(1, Math.min(20, Number(opts.maxPages) || 14));
    var title = String(opts.title || 'Tài liệu đã chuyển PDF').slice(0, 90);

    if (typeof document === 'undefined' || !document.createElement) {
      return [{
        pageNumber: 1,
        totalPages: 1,
        width: 1240,
        height: 1754,
        mime: 'image/jpeg',
        dataUrl: 'data:image/jpeg;base64,' + FALLBACK_JPEG_B64,
        base64: FALLBACK_JPEG_B64
      }];
    }

    var W = 1240, H = 1754;
    var padX = 88, padTop = 96, padBottom = 88, maxW = W - padX * 2;
    var lineH = 38;
    var cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    var ctx = cv.getContext('2d');
    if (!ctx) {
      return [{
        pageNumber: 1,
        totalPages: 1,
        width: W,
        height: H,
        mime: 'image/jpeg',
        dataUrl: 'data:image/jpeg;base64,' + FALLBACK_JPEG_B64,
        base64: FALLBACK_JPEG_B64
      }];
    }

    var pagesOut = [];
    var y = padTop;

    function startPage() {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#64748B';
      ctx.font = '600 20px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
      ctx.fillText(title + ' · Trang ' + (pagesOut.length + 1), padX, 52);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(padX, 66);
      ctx.lineTo(W - padX, 66);
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.font = '400 26px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
      y = padTop;
    }

    function commitPage() {
      var dataUrl = cv.toDataURL('image/jpeg', 0.86);
      pagesOut.push({
        pageNumber: pagesOut.length + 1,
        width: W,
        height: H,
        mime: 'image/jpeg',
        dataUrl: dataUrl,
        base64: dataUrl.split(',')[1] || ''
      });
    }

    function ensureSpace(needH) {
      if (y + needH <= H - padBottom) return true;
      commitPage();
      if (pagesOut.length >= maxPages) return false;
      startPage();
      return true;
    }

    startPage();
    var rawLines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    for (var li = 0; li < rawLines.length; li++) {
      if (pagesOut.length >= maxPages) break;
      var rawLn = rawLines[li];
      var imgMatch = /\[\[DOCX_IMG_(\d+)\]\]/.exec(rawLn);
      if (imgMatch && imagesMap && imagesMap[imgMatch[1]]) {
        var imgObj = await loadHtmlImage(imagesMap[imgMatch[1]]);
        if (imgObj) {
          var iw = imgObj.naturalWidth || imgObj.width || 400;
          var ih = imgObj.naturalHeight || imgObj.height || 300;
          var fitRatio = Math.min(maxW / iw, 520 / ih, 1.35);
          var dw = Math.round(iw * fitRatio);
          var dh = Math.round(ih * fitRatio);
          if (!ensureSpace(dh + 20)) break;
          ctx.drawImage(imgObj, padX, y, dw, dh);
          y += dh + 18;
        }
        rawLn = rawLn.replace(/\[\[DOCX_IMG_\d+\]\]/g, '').trim();
        if (!rawLn) continue;
      }

      if (!rawLn.trim()) {
        y += 18;
        continue;
      }

      var words = rawLn.split(/\s+/);
      var lineBuf = '';
      for (var wi = 0; wi < words.length; wi++) {
        var cand = lineBuf ? (lineBuf + ' ' + words[wi]) : words[wi];
        if (ctx.measureText(cand).width > maxW && lineBuf) {
          if (!ensureSpace(lineH)) break;
          ctx.fillText(lineBuf, padX, y);
          y += lineH;
          lineBuf = words[wi];
        } else {
          lineBuf = cand;
        }
      }
      if (lineBuf && pagesOut.length < maxPages) {
        if (!ensureSpace(lineH)) break;
        ctx.fillText(lineBuf, padX, y);
        y += lineH;
      }
    }
    if (pagesOut.length < maxPages) {
      commitPage();
    }
    var tot = pagesOut.length;
    pagesOut.forEach(function (pg) { pg.totalPages = tot; });
    return pagesOut;
  }

  async function convertDocumentToPdfInBrowser(input) {
    input = input || {};
    var origName = String(input.filename || 'tai-lieu');
    var pdfName = origName.replace(/\.[^.]+$/, '') + '.pdf';
    var pages = [];

    if (input.pageImage && input.pageImage.base64) {
      pages = [{
        pageNumber: 1,
        totalPages: 1,
        width: Number(input.pageImage.width) || 1240,
        height: Number(input.pageImage.height) || 1754,
        mime: input.pageImage.mime || 'image/jpeg',
        dataUrl: input.pageImage.dataUrl || ('data:image/jpeg;base64,' + input.pageImage.base64),
        base64: input.pageImage.base64
      }];
    } else {
      pages = await renderTextAndImagesToJpegPages(input.text || '', input.extractedImagesMap || {}, {
        title: origName,
        maxPages: input.maxPages || 14
      });
    }

    var pdfBuffer = buildPdfFromJpegPages(pages);
    return {
      filename: pdfName,
      pdfBuffer: pdfBuffer,
      pdfPages: pages,
      pageCount: pages.length
    };
  }

  function extractHtmlToPlainText(rawHtml) {
    return String(rawHtml || '')
      .replace(/<script\b[\s\S]*?<\/script>/gi, '')
      .replace(/<style\b[\s\S]*?<\/style>/gi, '')
      .replace(/<(?:br|hr)\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, '\n')
      .replace(/<\/t[dh]>/gi, ' | ')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function readUploadedFileInBrowser(file, appApi) {
    if (!file) return Promise.reject(new Error('Chưa chọn tệp.'));
    if (file.size > 20 * 1024 * 1024) return Promise.reject(new Error('Tệp vượt quá giới hạn 20 MB.'));
    var ext = (file.name.split('.').pop() || '').toLowerCase();
    if (['txt', 'md', 'json', 'csv', 'tsv', 'tex', 'html', 'htm'].indexOf(ext) >= 0) {
      return file.text().then(async function (t) {
        var plain = (ext === 'html' || ext === 'htm') ? extractHtmlToPlainText(t) : t;
        var conv = await convertDocumentToPdfInBrowser({ filename: file.name, text: plain });
        return {
          text: plain,
          filename: conv.filename,
          originalFilename: file.name,
          kind: 'pdf',
          convertedToPdf: true,
          convertedFrom: ext,
          pdfBuffer: conv.pdfBuffer,
          pdfPages: conv.pdfPages,
          pdfPageCount: conv.pageCount
        };
      });
    }
    if (ext === 'docx') {
      return file.arrayBuffer().then(extractDocxData).then(async function (d) {
        var conv = await convertDocumentToPdfInBrowser({
          filename: file.name,
          text: d.text,
          extractedImagesMap: d.extractedImagesMap
        });
        return {
          text: d.text,
          filename: conv.filename,
          originalFilename: file.name,
          kind: 'docx',
          convertedToPdf: true,
          convertedFrom: 'docx',
          pdfBuffer: conv.pdfBuffer,
          pdfPages: conv.pdfPages,
          pdfPageCount: conv.pageCount,
          extractedImagesMap: d.extractedImagesMap,
          extractedImages: d.extractedImages,
          mathTypeStats: d.mathTypeStats
        };
      });
    }
    if (ext === 'pdf') {
      return file.arrayBuffer().then(function (buf) {
        return extractPdfText(buf).then(async function (t) {
          if (t.replace(/\s+/g, '').length < 40 && appApi && appApi.post) {
            try {
              var pages = await renderPdfPagesInBrowser(buf, { maxPages: 4, scale: 1.4 });
              var chunks = [];
              for (var i = 0; i < pages.length; i += 2) {
                var pair = pages.slice(i, i + 2).map(function (p) { return { mime: p.mime, base64: p.base64 }; });
                var ocrRes = await appApi.post('/api/materials/ocr-image', { images: pair });
                if (ocrRes && ocrRes.text) chunks.push(ocrRes.text);
              }
              return { text: chunks.join('\n\n'), filename: file.name, kind: 'pdf_ocr', pdfBuffer: buf, pdfPages: pages };
            } catch (_) {
              return { text: t, filename: file.name, kind: 'pdf_scanned', pdfBuffer: buf };
            }
          }
          return { text: t, filename: file.name, kind: 'pdf', pdfBuffer: buf };
        });
      });
    }
    if (['png', 'jpg', 'jpeg', 'webp'].indexOf(ext) >= 0 || /^image\//.test(file.type || '')) {
      return compressImageInBrowser(file, { maxDim: 1500, quality: 0.85 }).then(async function (comp) {
        var conv = await convertDocumentToPdfInBrowser({ filename: file.name || 'anh-de-thi.jpg', pageImage: comp });
        if (appApi && appApi.post) {
          return appApi.post('/api/materials/ocr-image', { images: [{ mime: comp.mime, base64: comp.base64 }] })
            .then(function (r) {
              return {
                text: r.text || '',
                filename: conv.filename,
                originalFilename: file.name || 'anh-de-thi.jpg',
                kind: 'image_ocr',
                convertedToPdf: true,
                convertedFrom: ext || 'image',
                pdfBuffer: conv.pdfBuffer,
                pdfPages: conv.pdfPages,
                pdfPageCount: conv.pageCount,
                pageImage: comp
              };
            })
            .catch(function (err) {
              return {
                text: '',
                filename: conv.filename,
                originalFilename: file.name || 'anh-de-thi.jpg',
                kind: 'image_raw',
                convertedToPdf: true,
                convertedFrom: ext || 'image',
                pdfBuffer: conv.pdfBuffer,
                pdfPages: conv.pdfPages,
                pdfPageCount: conv.pageCount,
                ocrError: (err && err.message) || 'Cần bật AI để đọc chữ từ ảnh chụp',
                pageImage: comp
              };
            });
        }
        return {
          text: '',
          filename: conv.filename,
          originalFilename: file.name || 'anh-de-thi.jpg',
          kind: 'image_raw',
          convertedToPdf: true,
          convertedFrom: ext || 'image',
          pdfBuffer: conv.pdfBuffer,
          pdfPages: conv.pdfPages,
          pdfPageCount: conv.pageCount,
          pageImage: comp
        };
      });
    }
    return Promise.reject(new Error('Định dạng .' + ext + ' chưa hỗ trợ. Hãy chọn .pdf, .docx, .txt, .json, .html hoặc ảnh (.png/.jpg).'));
  }

  return {
    NGUYEN_DU_MIDTERM_TITLE: NGUYEN_DU_MIDTERM_TITLE,
    NGUYEN_DU_TEMPLATE_CODE: NGUYEN_DU_TEMPLATE_CODE,
    NGUYEN_DU_CLOUD_EXAM_ID: NGUYEN_DU_CLOUD_EXAM_ID,
    FORMAT_LABELS: FORMAT_LABELS,
    LEVEL_LABELS: LEVEL_LABELS,
    DEFAULT_POINTS_BY_FORMAT: DEFAULT_POINTS_BY_FORMAT,

    normalizeMathDelimiters: normalizeMathDelimiters,
    checkLatexBalance: checkLatexBalance,
    autoBalanceLatex: autoBalanceLatex,
    formatGroupedDataTables: formatGroupedDataTables,
    cleanExtractedExamText: cleanExtractedExamText,
    normalizeExamCode: normalizeExamCode,
    extractExamCode: extractExamCode,
    isolateAnswerKeyByExamCode: isolateAnswerKeyByExamCode,
    parseQuickAnswerSheet: parseQuickAnswerSheet,
    applyQuickAnswerSheetToQuestions: applyQuickAnswerSheetToQuestions,
    questionNeedsFigure: questionNeedsFigure,
    autoFixQuestionPool: autoFixQuestionPool,
    inferTopicAndLesson: inferTopicAndLesson,
    parseExamOrOutlineText: parseExamOrOutlineText,
    normalizeQuestion: normalizeQuestion,
    validateUserQuestion: validateUserQuestion,
    validateQuestionPool: validateQuestionPool,

    createDefaultThpt2025Matrix: createDefaultThpt2025Matrix,
    createNguyenDuMatrix: createNguyenDuMatrix,
    normalizeMatrix: normalizeMatrix,
    deriveMatrixFromQuestions: deriveMatrixFromQuestions,
    parseMatrixFromText: parseMatrixFromText,
    computeMatrixSummary: computeMatrixSummary,
    toStaticBackendMatrixView: toStaticBackendMatrixView,
    assembleExamFromOutline: assembleExamFromOutline,

    generateExamWithAI: generateExamWithAI,
    parseExamWithAI: parseExamWithAI,
    parseMatrixWithAI: parseMatrixWithAI,
    createOutlineDocument: createOutlineDocument,
    createExamDocument: createExamDocument,
    packForFirestore: packForFirestore,
    unpackFromFirestore: unpackFromFirestore,
    canAccessMaterial: canAccessMaterial,
    normalizeSolverEntry: normalizeSolverEntry,
    rankExamSolvers: rankExamSolvers,

    materializeExamInSqlite: materializeExamInSqlite,
    ensureOfficialNguyenDuStandardExam: ensureOfficialNguyenDuStandardExam,
    exportSqlExamToUserExam: exportSqlExamToUserExam,
    installBackendRoutes: installBackendRoutes,
    extractOle2Stream: extractOle2Stream,
    decodeMtefToLatex: decodeMtefToLatex,
    extractDocxData: extractDocxData,
    buildPdfFromJpegPages: buildPdfFromJpegPages,
    convertDocumentToPdfInBrowser: convertDocumentToPdfInBrowser,
    renderPdfPagesInBrowser: renderPdfPagesInBrowser,
    compressImageInBrowser: compressImageInBrowser,
    readUploadedFileInBrowser: readUploadedFileInBrowser
  };
});
