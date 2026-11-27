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
    try { ME = require('./mathexpr.js'); } catch (_) {}
    module.exports = factory(root, ME);
  } else {
    root.MTCustomMaterials = factory(root, root.MathExpr);
  }
})(typeof self !== 'undefined' ? self : this, function (root, MathExprRef) {
  'use strict';

  var NGUYEN_DU_MIDTERM_TITLE = 'Đề thi giữa kì lớp 12 trường THPT Nguyễn Du năm học 2026-2027';
  var NGUYEN_DU_TEMPLATE_CODE = 'thpt-nguyen-du-gk1-2026-2027';
  var NGUYEN_DU_CLOUD_EXAM_ID = 'official_nguyendu_gk1_2026_2027';

  var FORMAT_LABELS = {
    mcq: 'Phần I · Nhiều lựa chọn',
    tf: 'Phần II · Đúng/Sai (4 ý)',
    short: 'Phần III · Trả lời ngắn'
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
    short: 0.5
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

  function parseAnswerKeySection(fullText) {
    var mcqAnswers = {};
    var tfAnswers = {};
    var shortAnswers = {};

    var keyMatch = /(?:^|\n)\s*(?:BẢNG ĐÁP ÁN|ĐÁP ÁN THAM KHẢO|HƯỚNG DẪN CHẤM|ĐÁP ÁN PHẦN\s*[I1V]*)([^\n]*)\n([\s\S]*)$/i.exec(fullText);
    if (!keyMatch) return { bodyText: fullText, mcqAnswers: mcqAnswers, tfAnswers: tfAnswers, shortAnswers: shortAnswers };

    var headerHint = (keyMatch[0].split('\n')[0] || '').toLowerCase();
    var bodyText = fullText.slice(0, keyMatch.index).trim();
    var keyBlock = keyMatch[2] || '';

    var activeSection = /phần\s*ii\b/i.test(headerHint) ? 'tf' : /phần\s*iii\b/i.test(headerHint) ? 'short' : 'mcq';
    var lines = keyBlock.split(/\r?\n/);
    lines.forEach(function (ln) {
      if (/phần\s*i\b(?!i)/i.test(ln)) activeSection = 'mcq';
      else if (/phần\s*ii\b(?!i)/i.test(ln)) activeSection = 'tf';
      else if (/phần\s*iii\b/i.test(ln)) activeSection = 'short';

      // Match e.g. 1.B, 2-C, Câu 3: A
      var reMcq = /(?:Câu\s*)?(\d{1,3})\s*[.:\-)\s]\s*([ABCD])\b/gi;
      var m;
      if (activeSection === 'mcq') {
        while ((m = reMcq.exec(ln))) {
          mcqAnswers[Number(m[1])] = 'ABCD'.indexOf(m[2].toUpperCase());
        }
      }
      // Match TF e.g. 1: Đ-S-Đ-S or 1. TFFT
      var reTf = /(?:Câu\s*)?(\d{1,3})\s*[.:\-]\s*([ĐDSSTF](?:\s*[-,;]\s*[ĐDSSTF]){3}|[TFĐS]{4})/gi;
      while ((m = reTf.exec(ln))) {
        var rawTf = m[2].replace(/[\s\-,;]/g, '').toUpperCase();
        if (rawTf.length === 4) {
          tfAnswers[Number(m[1])] = rawTf.split('').map(function (ch) { return ch === 'Đ' || ch === 'D' || ch === 'T'; });
        }
      }
      if (activeSection === 'short') {
        var reSh = /(?:Câu\s*)?(\d{1,3})\s*[.:\-]\s*([-+]?\d+(?:[.,]\d+)?(?:\/\d+)?)/gi;
        while ((m = reSh.exec(ln))) {
          shortAnswers[Number(m[1])] = m[2].replace(',', '.');
        }
      }
    });

    return { bodyText: bodyText, mcqAnswers: mcqAnswers, tfAnswers: tfAnswers, shortAnswers: shortAnswers };
  }

  function parseSingleQuestionBlock(blockText, qNo, sectionFormat, answerMaps, defaultGrade) {
    var raw = normalizeMathDelimiters(blockText).trim();
    if (!raw) return null;

    // Extract Lời giải / Hướng dẫn giải if present
    var solutionMd = '';
    var solMatch = /(?:^|\n)\s*(?:Lời giải|Hướng dẫn(?:\s*giải)?|Giải)\s*[:.]?\s*([\s\S]*)$/i.exec(raw);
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

    // Detect if block has a) b) c) d) statements -> TF, or A. B. C. D. -> MCQ, else Short Answer
    var hasAbcdStatements = /(?:^|\n)\s*\*?[aA]\)\s+/.test(raw) && /(?:^|\n)\s*\*?[bB]\)\s+/.test(raw) && /(?:^|\n)\s*\*?[cC]\)\s+/.test(raw) && /(?:^|\n)\s*\*?[dD]\)\s+/.test(raw);
    var hasMcqChoices = /(?:^|\s|\n)\*{0,2}[A]\s*[.)]\s+/.test(raw) && /(?:^|\s|\n)\*{0,2}[B]\s*[.)]\s+/.test(raw) && /(?:^|\s|\n)\*{0,2}[C]\s*[.)]\s+/.test(raw) && /(?:^|\s|\n)\*{0,2}[D]\s*[.)]\s+/.test(raw);

    var type = sectionFormat || (hasAbcdStatements ? 'tf' : hasMcqChoices ? 'mcq' : 'short');
    if (hasAbcdStatements) type = 'tf';
    else if (hasMcqChoices && sectionFormat !== 'tf') type = 'mcq';

    var lvParsed = parseCognitiveLevelTag(raw, type);
    var workText = lvParsed.cleanedText;
    var level = lvParsed.level;

    var solutionSteps = solutionMd
      ? [{ no: 1, title: 'Lời giải chi tiết', md: solutionMd }]
      : [{ no: 1, title: 'Hướng dẫn giải', md: 'Xem lại kiến thức trọng tâm và kiểm tra đáp án của câu hỏi.' }];

    if (type === 'mcq') {
      // Split stem vs options A, B, C, D (supports inline or multi-line, with optional leading * for correct answer)
      var optRegex = /(?:^|\n|\s{2,})(\*{1,2})?([ABCD])\s*[.)]\s+/g;
      var matches = [];
      var m;
      while ((m = optRegex.exec(workText))) {
        var letterIdx = 'ABCD'.indexOf(m[2]);
        if (letterIdx === matches.length) {
          matches.push({ index: m.index, endOfMarker: optRegex.lastIndex, starred: !!m[1], letter: m[2] });
        }
      }
      if (matches.length === 4) {
        var stem = workText.slice(0, matches[0].index).trim();
        var starredIdx = -1;
        var options = matches.map(function (mt, idx) {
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
        if (correct < 0 && answerMaps.mcqAnswers[qNo] !== undefined) {
          correct = answerMaps.mcqAnswers[qNo];
        }
        if (correct < 0) correct = 0;

        var inf = inferTopicAndLesson(stem, defaultGrade);
        return {
          id: 'q_mcq_' + qNo + '_' + hashId(stem),
          type: 'mcq',
          level: level,
          lessonCode: inf.lessonCode,
          topic: inf.topic,
          points: DEFAULT_POINTS_BY_FORMAT.mcq,
          stem: stem,
          options: options,
          correct: correct,
          solution: solutionSteps
        };
      }
    }

    if (type === 'tf') {
      var stRegex = /(?:^|\n)\s*(\*)?([abcd])\)\s+/gi;
      var stMatches = [];
      var sm;
      while ((sm = stRegex.exec(workText))) {
        var sIdx = 'abcd'.indexOf(sm[2].toLowerCase());
        if (sIdx === stMatches.length) {
          stMatches.push({ index: sm.index, endOfMarker: stRegex.lastIndex, starred: !!sm[1] });
        }
      }
      if (stMatches.length === 4) {
        var tfStem = workText.slice(0, stMatches[0].index).trim();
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
        if (!truthArr && answerMaps.tfAnswers[qNo]) {
          truthArr = answerMaps.tfAnswers[qNo];
        }
        var anyStarred = stMatches.some(function (x) { return x.starred; });
        var statements = stMatches.map(function (smt, idx) {
          var endPos = idx + 1 < stMatches.length ? stMatches[idx + 1].index : workText.length;
          var txt = workText.slice(smt.endOfMarker, endPos).trim();
          var inlineEnd = /\s*\[(Đúng|Sai|Đ|S|True|False)\]\s*$/i.exec(txt);
          var tr = truthArr ? truthArr[idx] : (anyStarred ? smt.starred : idx % 2 === 0);
          if (inlineEnd) {
            tr = /^(đúng|đ|true)$/i.test(inlineEnd[1]);
            txt = txt.slice(0, inlineEnd.index).trim();
          }
          return {
            text: txt,
            truth: !!tr,
            explain: solutionMd ? 'Xem lời giải chung bên dưới.' : ('Theo đáp án: ' + (tr ? 'Đúng' : 'Sai') + '.')
          };
        });
        var infTf = inferTopicAndLesson(tfStem, defaultGrade);
        return {
          id: 'q_tf_' + qNo + '_' + hashId(tfStem),
          type: 'tf',
          level: level,
          lessonCode: infTf.lessonCode,
          topic: infTf.topic,
          points: DEFAULT_POINTS_BY_FORMAT.tf,
          stem: tfStem,
          statements: statements,
          solution: solutionSteps
        };
      }
    }

    // Short Answer (`short`)
    var ansStr = inlineAns || (answerMaps.shortAnswers[qNo] !== undefined ? String(answerMaps.shortAnswers[qNo]) : '');
    ansStr = String(ansStr || '').replace(/^\$+/, '').replace(/\$+$/, '').trim();
    var numMatch = /^[-+]?\d+(?:[.,]\d+)?(?:\/\d+)?/.exec(ansStr);
    var canonAns = numMatch ? numMatch[0].replace(',', '.') : (ansStr || '0');
    if (canonAns.indexOf('/') > 0) {
      var parts = canonAns.split('/');
      var numVal = Number(parts[0]) / Number(parts[1]);
      if (Number.isFinite(numVal)) canonAns = String(Math.round(numVal * 1e6) / 1e6);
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
      answer: canonAns,
      answerDisplay: ansStr || canonAns,
      tolerance: 1e-3,
      needsAnswerReview: !inlineAns && answerMaps.shortAnswers[qNo] === undefined,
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
    var normText = str.replace(/\r\n/g, '\n');
    var durMatch = /thời gian(?:\s*làm bài)?\s*[:\-]?\s*(\d{1,3})\s*phút/i.exec(normText);
    var durationMin = durMatch ? Math.max(5, Math.min(240, Number(durMatch[1]))) : 90;

    var firstLine = (normText.split('\n').find(function (l) { return l.trim().length > 3 && !/^phần\s+[iv1-4]/i.test(l.trim()) && !/^câu\s+\d/i.test(l.trim()); }) || '').trim();
    var inferredTitle = opts.fallbackTitle || (firstLine && firstLine.length <= 120 ? firstLine : 'Tài liệu Toán tải lên');

    var extractedKeys = parseAnswerKeySection(normText);
    var body = extractedKeys.bodyText;

    // Split by Phần I / Phần II / Phần III if present
    var sectionChunks = [];
    var secRe = /(?:^|\n)\s*(PHẦN\s+(?:I{1,3}|IV|[1-4])\b[^\n]*)/gi;
    var secMatches = [];
    var sm;
    while ((sm = secRe.exec(body))) {
      secMatches.push({ index: sm.index, header: sm[1], bodyStart: secRe.lastIndex });
    }

    if (secMatches.length) {
      secMatches.forEach(function (sec, idx) {
        var end = idx + 1 < secMatches.length ? secMatches[idx + 1].index : body.length;
        var h = sec.header.toLowerCase();
        var fmt = /đúng\s*[\/,\-]?\s*sai|phần\s+(?:ii|2)\b/i.test(h)
          ? 'tf'
          : /trả lời ngắn|tự luận|phần\s+(?:iii|iv|3|4)\b/i.test(h)
            ? 'short'
            : 'mcq';
        sectionChunks.push({ format: fmt, text: body.slice(sec.bodyStart, end) });
      });
    } else {
      sectionChunks.push({ format: null, text: body });
    }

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
        var parsedQ = parseSingleQuestionBlock(block, qItem.qNo, chunk.format, extractedKeys, defaultGrade);
        if (parsedQ) questions.push(parsedQ);
      });
    });

    if (!questions.length) {
      throw new Error('Chưa nhận diện được câu hỏi nào. Hãy bắt đầu mỗi câu bằng "Câu 1.", "Câu 2." (kèm A. B. C. D. hoặc a) b) c) d) hoặc Đáp án: ...).');
    }

    return {
      title: inferredTitle,
      durationMin: durationMin,
      grade: defaultGrade,
      matrix: deriveMatrixFromQuestions(questions, inferredTitle, durationMin),
      questions: questions
    };
  }

  // =========================================================================
  // Question Schema Validation & Normalization
  // =========================================================================
  function normalizeQuestion(raw, idx, defaultGrade) {
    raw = raw || {};
    var type = ['mcq', 'tf', 'short'].indexOf(raw.type) >= 0 ? raw.type : 'mcq';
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
      : [{ no: 1, title: 'Lời giải', md: normalizeMathDelimiters(String(raw.solutionMd || raw.explain || 'Đối chiếu đáp án và công thức trọng tâm.')) }];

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
    } else {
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
    if (['mcq', 'tf', 'short'].indexOf(q.type) < 0) errors.push(prefix + 'Loại câu phải là mcq, tf hoặc short');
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
      var fmt = ['mcq', 'tf', 'short'].indexOf(r.format) >= 0 ? r.format : 'mcq';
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
      var fmt = ['mcq', 'tf', 'short'].indexOf(q.type) >= 0 ? q.type : 'mcq';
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

    // Parse Markdown / TSV / CSV or natural lines: `Chuyên đề | Phần I/II/III | NB | TH | VD | VDC | Điểm/câu`
    var lines = s.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var rows = [];
    var currentFormat = 'mcq';
    var durMatch = /(\d{1,3})\s*phút/i.exec(s);
    var durationMin = durMatch ? Number(durMatch[1]) : 90;

    lines.forEach(function (ln) {
      if (/^[-|:+\s]+$/.test(ln)) return;
      if (/^phần\s*i\b(?!i)/i.test(ln)) { currentFormat = 'mcq'; return; }
      if (/^phần\s*ii\b(?!i)/i.test(ln)) { currentFormat = 'tf'; return; }
      if (/^phần\s*iii\b/i.test(ln)) { currentFormat = 'short'; return; }

      var cols = ln.indexOf('|') >= 0
        ? ln.split('|').map(function (c) { return c.trim(); }).filter(Boolean)
        : ln.indexOf('\t') >= 0
          ? ln.split('\t').map(function (c) { return c.trim(); }).filter(Boolean)
          : null;

      if (cols && cols.length >= 3 && !/chuyên đề|nội dung|nhận biết/i.test(cols[0])) {
        var topic = cols[0];
        var fmtCol = cols[1].toLowerCase();
        var fmt = /đúng|sai|tf|\biii\b/.test(fmtCol)
          ? (/\biii\b/.test(fmtCol) ? 'short' : 'tf')
          : /ngắn|short/.test(fmtCol)
            ? 'short'
            : /\bii\b/.test(fmtCol)
              ? 'tf'
              : /tn|mcq|lựa chọn|\bi\b/.test(fmtCol)
                ? 'mcq'
                : currentFormat;
        var numStart = /phần|\bi{1,3}\b|mcq|tf|short|đúng|sai|ngắn|lựa chọn|tn/i.test(fmtCol) ? 2 : 1;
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
      throw new Error('Chưa nhận diện được dòng ma trận. Hãy dùng định dạng bảng "Chuyên đề | Dạng (TN/ĐS/TLN) | NB | TH | VD | VDC" hoặc tự chỉnh trực tiếp trên bảng Ma trận.');
    }
    return normalizeMatrix({ title: 'Ma trận tải lên', durationMin: durationMin, rows: rows });
  }

  function computeMatrixSummary(matrix) {
    var m = normalizeMatrix(matrix);
    var byFormat = { mcq: 0, tf: 0, short: 0 };
    var byLevel = { 1: 0, 2: 0, 3: 0, 4: 0 };
    var totalQuestions = 0;
    var totalPoints = 0;

    m.rows.forEach(function (r) {
      var rowCount = (r.counts[1] || 0) + (r.counts[2] || 0) + (r.counts[3] || 0) + (r.counts[4] || 0);
      byFormat[r.format] = (byFormat[r.format] || 0) + rowCount;
      [1, 2, 3, 4].forEach(function (lv) { byLevel[lv] += (r.counts[lv] || 0); });
      totalQuestions += rowCount;
      totalPoints += rowCount * (Number(r.pointsEach) || DEFAULT_POINTS_BY_FORMAT[r.format]);
    });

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

    // Order rows in canonical THPT 2025 Part I -> Part II -> Part III order
    var formatOrder = { mcq: 0, tf: 1, short: 2 };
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
    var slots = [];
    var formatOrder = { mcq: 0, tf: 1, short: 2 };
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
  function packForFirestore(docObj, maxBytes) {
    var limitBytes = Math.max(32000, Number(maxBytes) || 700000);
    var MAX_INLINE_ITEMS = 400;
    var MAX_CHUNK_ITEMS = 180; // Strictly <= 200 enforced in firestore.rules
    var copy = JSON.parse(JSON.stringify(docObj));
    var questions = Array.isArray(copy.questions) ? copy.questions : [];
    delete copy.questions;

    var inlineTest = JSON.stringify(Object.assign({}, copy, { questionsInline: questions, chunkCount: 0 }));
    if (questions.length <= MAX_INLINE_ITEMS && inlineTest.length <= limitBytes) {
      copy.questionsInline = questions;
      copy.chunkCount = 0;
      return { mainDoc: copy, chunks: [] };
    }

    var chunks = [];
    var currentItems = [];
    var currentSize = 64;
    questions.forEach(function (q) {
      var qJson = JSON.stringify(q);
      if (currentItems.length > 0 && (currentItems.length >= MAX_CHUNK_ITEMS || (currentSize + qJson.length + 2) > limitBytes - 4096)) {
        chunks.push({ idx: chunks.length, items: currentItems });
        currentItems = [];
        currentSize = 64;
      }
      currentItems.push(q);
      currentSize += qJson.length + 2;
    });
    if (currentItems.length > 0) {
      chunks.push({ idx: chunks.length, items: currentItems });
    }

    copy.questionsInline = [];
    copy.chunkCount = chunks.length;
    return { mainDoc: copy, chunks: chunks };
  }

  function unpackFromFirestore(mainDoc, chunkDocs) {
    if (!mainDoc || typeof mainDoc !== 'object') return null;
    var out = JSON.parse(JSON.stringify(mainDoc));
    if (Number(out.chunkCount) > 0 && Array.isArray(chunkDocs) && chunkDocs.length) {
      var sorted = chunkDocs.slice().sort(function (a, b) { return (Number(a.idx) || 0) - (Number(b.idx) || 0); });
      var merged = [];
      sorted.forEach(function (ch) {
        if (Array.isArray(ch.items)) merged = merged.concat(ch.items);
      });
      out.questions = merged;
    } else {
      out.questions = Array.isArray(out.questionsInline) ? out.questionsInline : (Array.isArray(out.questions) ? out.questions : []);
    }
    delete out.questionsInline;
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
            : nq.statements.map(function (s, si) { return 'abcd'[si] + ') ' + (s.truth ? 'Đúng' : 'Sai'); }).join('; ')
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
        essay: 0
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
            var ocrSys = 'Bạn là bộ nhận diện đề Toán THPT Việt Nam chính xác cao. Hãy chép nguyên văn toàn bộ câu hỏi, phương án A/B/C/D, mệnh đề a/b/c/d và đáp án trong ảnh sang văn bản thuần kèm công thức LaTeX trong $...$. Giữ đúng nhãn "Câu 1.", "Câu 2."...';
            var ocrRes = await I.ai.chat({
              system: ocrSys,
              messages: [{ role: 'user', content: 'Chép chính xác toàn bộ nội dung đề Toán trong ảnh sau:', images: imgs }],
              maxTokens: 3500,
              env: I.env
            });
            return { status: 200, json: { text: ocrRes.text, model: ocrRes.model } };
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

  // =========================================================================
  // Browser File Reader (.txt, .md, .json, .csv, .docx, .pdf, images)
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

  function extractDocxText(arrayBuffer) {
    var u8 = new Uint8Array(arrayBuffer);
    var dv = new DataView(arrayBuffer);
    var i = u8.length - 22;
    while (i >= 0 && dv.getUint32(i, true) !== 0x06054b50) i--;
    if (i < 0) return Promise.reject(new Error('Tệp .docx không đúng cấu trúc ZIP.'));
    var n = dv.getUint16(i + 10, true);
    var off = dv.getUint32(i + 16, true);
    var found = null;
    for (var k = 0; k < n; k++) {
      var nl = dv.getUint16(off + 28, true);
      var el = dv.getUint16(off + 30, true);
      var cl = dv.getUint16(off + 32, true);
      var name = new TextDecoder().decode(u8.subarray(off + 46, off + 46 + nl));
      if (name === 'word/document.xml') {
        found = { m: dv.getUint16(off + 10, true), cs: dv.getUint32(off + 20, true), lo: dv.getUint32(off + 42, true) };
      }
      off += 46 + nl + el + cl;
    }
    if (!found) return Promise.reject(new Error('Không tìm thấy word/document.xml trong tệp .docx.'));
    var lnl = dv.getUint16(found.lo + 26, true);
    var lel = dv.getUint16(found.lo + 28, true);
    var ds = found.lo + 30 + lnl + lel;
    var data = u8.subarray(ds, ds + found.cs);
    var p = found.m === 0 ? Promise.resolve(data) : inflateRawBrowser(data);
    return p.then(function (xmlBytes) {
      var s = new TextDecoder().decode(xmlBytes);
      s = s
        .replace(/<w:tab\/>/g, '\t')
        .replace(/<\/w:p>/g, '\n')
        .replace(/<\/w:tr>/g, '\n')
        .replace(/<\/w:tc>/g, ' | ')
        .replace(/<w:br[^>]*\/>/g, '\n')
        .replace(/<m:t[^>]*>([^<]*)<\/m:t>/g, '$1')
        .replace(/<[^>]+>/g, '');
      return s
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, '&')
        .replace(/[ ]+/g, ' ')
        .replace(/ ?\n ?/g, '\n')
        .trim();
    });
  }

  var pdfLoaderPromise = null;
  function extractPdfText(arrayBuffer) {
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
    return pdfLoaderPromise
      .then(function (lib) { return lib.getDocument({ data: arrayBuffer }).promise; })
      .then(function (doc) {
        var pages = [];
        var chain = Promise.resolve();
        for (var pn = 1; pn <= doc.numPages; pn++) {
          (function (pageNo) {
            chain = chain
              .then(function () { return doc.getPage(pageNo); })
              .then(function (pg) { return pg.getTextContent(); })
              .then(function (tc) {
                var lines = [];
                var lastY = null;
                var cur = '';
                tc.items.forEach(function (it) {
                  var yy = Math.round(it.transform[5]);
                  if (lastY !== null && Math.abs(yy - lastY) > 3) {
                    lines.push(cur);
                    cur = '';
                  }
                  lastY = yy;
                  cur += (cur ? ' ' : '') + it.str;
                });
                if (cur) lines.push(cur);
                pages.push(lines.join('\n'));
              });
          })(pn);
        }
        return chain.then(function () { return pages.join('\n\n'); });
      });
  }

  function readUploadedFileInBrowser(file, appApi) {
    if (!file) return Promise.reject(new Error('Chưa chọn tệp.'));
    if (file.size > 15 * 1024 * 1024) return Promise.reject(new Error('Tệp vượt quá giới hạn 15 MB.'));
    var ext = (file.name.split('.').pop() || '').toLowerCase();
    if (['txt', 'md', 'json', 'csv', 'tsv', 'tex'].indexOf(ext) >= 0) {
      return file.text().then(function (t) { return { text: t, filename: file.name, kind: 'text' }; });
    }
    if (ext === 'docx') {
      return file.arrayBuffer().then(extractDocxText).then(function (t) { return { text: t, filename: file.name, kind: 'docx' }; });
    }
    if (ext === 'pdf') {
      return file.arrayBuffer().then(extractPdfText).then(function (t) { return { text: t, filename: file.name, kind: 'pdf' }; });
    }
    if (['png', 'jpg', 'jpeg', 'webp'].indexOf(ext) >= 0) {
      return new Promise(function (resolve, reject) {
        var fr = new FileReader();
        fr.onload = function () {
          var dataUrl = String(fr.result || '');
          var base64 = dataUrl.split(',')[1] || '';
          var mime = file.type || ('image/' + (ext === 'jpg' ? 'jpeg' : ext));
          if (appApi && appApi.post) {
            appApi.post('/api/materials/ocr-image', { images: [{ mime: mime, base64: base64 }] })
              .then(function (r) { resolve({ text: r.text || '', filename: file.name, kind: 'image_ocr' }); })
              .catch(function (err) {
                reject(new Error((err && err.message) || 'Không nhận diện được ảnh (hãy dán văn bản hoặc bật cổng /ai).'));
              });
          } else {
            reject(new Error('Chưa sẵn sàng cổng OCR cho ảnh; hãy dán văn bản/LaTeX hoặc tải tệp .docx/.txt.'));
          }
        };
        fr.onerror = function () { reject(new Error('Không đọc được tệp ảnh.')); };
        fr.readAsDataURL(file);
      });
    }
    return Promise.reject(new Error('Định dạng .' + ext + ' chưa hỗ trợ. Hãy chọn .pdf, .docx, .txt, .json hoặc ảnh (.png/.jpg).'));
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
    readUploadedFileInBrowser: readUploadedFileInBrowser
  };
});
