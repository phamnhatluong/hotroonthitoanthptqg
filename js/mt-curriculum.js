/*
 * MTCurriculum — Deep MathCurriculumModule exposing dynamic Grade 9, 10, 11, 12
 * curriculum topics (driving exact NPC & End Crystal counts in the 3D Voxel World),
 * verified parameterized generators, THPT 2025 grading, and 10x Remedial drills.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MTCurriculum = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Canonical curriculum topics derived 1-to-1 from seed.db `lessons` & `mt-eco-core.js` generators.
  // Dynamically overridden whenever live `/api/curriculum` or `MTStatic` DB is queried!
  var SEEDED_CURRICULUM_TOPICS = [
    // Lớp 9 — Khởi Nguyên (Overworld)
    { id: 'g09-phan-so', code: 'g09-phan-so', grade: 9, title: 'Phân số và các phép tính', problemTypes: ['tinh-phan-so'] },
    { id: 'g09-pt-bac-nhat', code: 'g09-pt-bac-nhat', grade: 9, title: 'Phương trình bậc nhất một ẩn', problemTypes: ['giai-pt-bac-nhat'] },
    { id: 'g09-hang-dang-thuc', code: 'g09-hang-dang-thuc', grade: 9, title: 'Hằng đẳng thức và phân tích đa thức thành nhân tử', problemTypes: ['khai-trien-phan-tich'] },
    { id: 'g09-can-bac-hai', code: 'g09-can-bac-hai', grade: 9, title: 'Căn bậc hai: rút gọn và trục căn thức', problemTypes: ['rut-gon-can'] },

    // Lớp 10 — Địa Ngục (The Nether)
    { id: 'g10-pt-bac-hai', code: 'g10-pt-bac-hai', grade: 10, title: 'Phương trình bậc hai & Định lý Viète', problemTypes: ['giai-pt-bac-hai', 'dinh-ly-viete'] },
    { id: 'g10-pt-quy-ve-bac-hai', code: 'g10-pt-quy-ve-bac-hai', grade: 10, title: 'Phương trình chứa căn bậc hai', problemTypes: ['pt-chua-can-bac-hai'] },
    { id: 'g10-ham-bac-hai', code: 'g10-ham-bac-hai', grade: 10, title: 'Hàm số bậc hai và đồ thị Parabol', problemTypes: ['parabol-dinh-truc', 'dung-sai-ham-bac-hai'] },
    { id: 'g10-bpt-bac-hai', code: 'g10-bpt-bac-hai', grade: 10, title: 'Bất phương trình bậc hai một ẩn', problemTypes: ['giai-bpt-bac-hai'] },
    { id: 'g10-he-pt', code: 'g10-he-pt', grade: 10, title: 'Hệ phương trình bậc nhất hai ẩn', problemTypes: ['he-pt-bac-nhat-2-an'] },
    { id: 'g10-toa-do-mat-phang', code: 'g10-toa-do-mat-phang', grade: 10, title: 'Tọa độ vectơ trong mặt phẳng Oxy', problemTypes: ['vecto-toa-do-oxy'] },
    { id: 'g10-to-hop', code: 'g10-to-hop', grade: 10, title: 'Hoán vị, chỉnh hợp, tổ hợp', problemTypes: ['hoan-vi-chinh-hop-to-hop'] },
    { id: 'g10-thong-ke', code: 'g10-thong-ke', grade: 10, title: 'Số đặc trưng của mẫu số liệu', problemTypes: ['so-dac-trung-mau'] },

    // Lớp 11 — Vùng Tận Cùng (The End)
    { id: 'g11-cap-so-cong-nhan', code: 'g11-cap-so-cong-nhan', grade: 11, title: 'Cấp số cộng và cấp số nhân', problemTypes: ['cap-so-cong', 'cap-so-nhan'] },
    { id: 'g11-gioi-han', code: 'g11-gioi-han', grade: 11, title: 'Giới hạn của dãy số và hàm số', problemTypes: ['gioi-han-day-so'] },
    { id: 'g11-luong-giac', code: 'g11-luong-giac', grade: 11, title: 'Phương trình lượng giác cơ bản', problemTypes: ['pt-luong-giac-co-ban'] },
    { id: 'g11-dao-ham', code: 'g11-dao-ham', grade: 11, title: 'Đạo hàm và quy tắc tính đạo hàm', problemTypes: ['tinh-dao-ham', 'dung-sai-dao-ham'] },
    { id: 'g11-mu-logarit', code: 'g11-mu-logarit', grade: 11, title: 'Phương trình mũ và lôgarit', problemTypes: ['pt-mu-logarit'] },
    { id: 'g11-xac-suat', code: 'g11-xac-suat', grade: 11, title: 'Xác suất cổ điển và biến cố', problemTypes: ['xac-suat-co-dien'] },

    // Lớp 12 — Rồng Ender & THPTQG (End Citadel Crystals)
    { id: 'g12-ung-dung-dao-ham', code: 'g12-ung-dung-dao-ham', grade: 12, title: 'Ứng dụng đạo hàm: đơn điệu, cực trị, GTLN-GTNN', problemTypes: ['tinh-don-dieu', 'cuc-tri', 'gtln-gtnn'] },
    { id: 'g12-khao-sat-ham-so', code: 'g12-khao-sat-ham-so', grade: 12, title: 'Khảo sát hàm số: tiệm cận và đồ thị bậc ba', problemTypes: ['tiem-can', 'dung-sai-ham-bac-ba'] },
    { id: 'g12-nguyen-ham-tich-phan', code: 'g12-nguyen-ham-tich-phan', grade: 12, title: 'Nguyên hàm và tích phân', problemTypes: ['nguyen-ham', 'tich-phan'] },
    { id: 'g12-ung-dung-tich-phan', code: 'g12-ung-dung-tich-phan', grade: 12, title: 'Ứng dụng tích phân: diện tích, thể tích', problemTypes: ['dien-tich-the-tich'] },
    { id: 'g12-toa-do-khong-gian', code: 'g12-toa-do-khong-gian', grade: 12, title: 'Tọa độ vectơ và điểm trong không gian Oxyz', problemTypes: ['vecto-toa-do-oxyz'] },
    { id: 'g12-phuong-trinh-mat-phang-duong-thang', code: 'g12-phuong-trinh-mat-phang-duong-thang', grade: 12, title: 'Phương trình mặt phẳng và đường thẳng Oxyz', problemTypes: ['mat-phang-duong-thang'] },
    { id: 'g12-xac-suat-co-dieu-kien', code: 'g12-xac-suat-co-dieu-kien', grade: 12, title: 'Xác suất có điều kiện và công thức Bayes', problemTypes: ['xac-suat-co-dieu-kien'] },
    { id: 'g12-thong-ke-ghep-nhom', code: 'g12-thong-ke-ghep-nhom', grade: 12, title: 'Số đặc trưng của mẫu số liệu ghép nhóm', problemTypes: ['thong-ke-ghep-nhom'] }
  ];

  var liveCurriculumByGrade = null;

  function groupTopicsByGrade(topicList) {
    var out = { 9: [], 10: [], 11: [], 12: [] };
    (topicList || SEEDED_CURRICULUM_TOPICS).forEach(function (t) {
      var g = Number(t.grade);
      if (!out[g]) out[g] = [];
      out[g].push({
        id: String(t.id || t.code),
        code: String(t.code || t.id),
        grade: g,
        title: String(t.title || t.name || t.code),
        chapterName: String(t.chapterName || ''),
        problemTypes: Array.isArray(t.problemTypes) ? t.problemTypes.slice() : []
      });
    });
    return out;
  }

  function getCurriculumByGrade(customTopicList) {
    if (Array.isArray(customTopicList)) return groupTopicsByGrade(customTopicList);
    if (liveCurriculumByGrade) return liveCurriculumByGrade;
    // Also inspect window.MTEco.SKILLS dynamically if available so additions in MTEco are reflected automatically
    if (typeof window !== 'undefined' && window.MTEco && Array.isArray(window.MTEco.SKILLS)) {
      var byLesson = {};
      var dynamicList = [];
      window.MTEco.SKILLS.forEach(function (sk) {
        if (!byLesson[sk.lesson]) {
          byLesson[sk.lesson] = {
            id: sk.lesson,
            code: sk.lesson,
            grade: sk.grade,
            title: sk.lessonName || sk.name,
            problemTypes: []
          };
          dynamicList.push(byLesson[sk.lesson]);
        }
        if (sk.pt && byLesson[sk.lesson].problemTypes.indexOf(sk.pt) < 0) {
          byLesson[sk.lesson].problemTypes.push(sk.pt);
        }
      });
      if (dynamicList.length) return groupTopicsByGrade(dynamicList);
    }
    return groupTopicsByGrade(SEEDED_CURRICULUM_TOPICS);
  }

  function getTopicsForGrade(grade, customTopicList) {
    var grouped = getCurriculumByGrade(customTopicList);
    return (grouped[Number(grade)] || []).slice();
  }

  function hashStem(str) {
    var s = String(str || '').replace(/\s+/g, ' ').trim();
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'fp_' + (h >>> 0).toString(36);
  }

  function mapGradedRowsToArchetypeItems(rows, generatorCatalog) {
    var titleByArch = {};
    (generatorCatalog || []).forEach(function (g) {
      var aid = g.lesson + '/' + g.problemType;
      if (!titleByArch[aid]) titleByArch[aid] = g.title;
    });

    return (rows || []).map(function (row, idx) {
      var q = row.question || {};
      var lessonCode = (row.lesson && row.lesson.code) || q.lessonCode || 'g12-ung-dung-dao-ham';
      var lessonName = (row.lesson && row.lesson.name) || lessonCode;
      var pt = q.problemType || 'luyen-tap';
      var archetypeId = lessonCode + '/' + pt;
      var genericPt = pt === 'de-cuong' || pt === 'tu-luyen' || pt === 'luyen-tap';
      var archetypeTitle = titleByArch[archetypeId] || (lessonName + (pt && !genericPt ? ' · ' + pt : ''));
      var answered = row.answer !== null && row.answer !== undefined;
      var pts = Number(row.points) || 1;
      var sc = row.score === null || row.score === undefined ? 0 : Number(row.score);
      var fullCorrect = row.correct === true && sc >= pts - 1e-9;

      return {
        position: row.position || idx + 1,
        questionId: q.id,
        type: q.type || 'mcq',
        archetypeId: archetypeId,
        archetypeTitle: archetypeTitle,
        lessonCode: lessonCode,
        lessonName: lessonName,
        problemType: pt,
        points: pts,
        score: sc,
        correct: fullCorrect,
        answered: answered
      };
    });
  }

  function createFromStaticBackend(backend) {
    var db = backend.db;
    var I = backend.internals;
    var G = I.G;
    var bank = I.bank;
    var E = I.E;

    function listTopicsFromDb() {
      var rows = db.all(
        'SELECT g.number grade, c.name cname, l.code code, l.name name FROM lessons l JOIN chapters c ON c.id=l.chapter_id JOIN semesters s ON s.id=c.semester_id JOIN grades g ON g.id=s.grade_id WHERE l.published=1 ORDER BY g.number, s.number, c.position, l.position'
      );
      return rows.map(function (r) {
        var pts = G.GENERATORS.filter(function (gen) { return gen.lesson === r.code; }).map(function (gen) { return gen.problemType; });
        return {
          id: r.code,
          code: r.code,
          grade: r.grade,
          title: r.name,
          chapterName: r.cname,
          problemTypes: Array.from(new Set(pts))
        };
      });
    }

    function listArchetypes() {
      var map = {};
      G.listGenerators().forEach(function (g) {
        var id = g.lesson + '/' + g.problemType;
        if (!map[id]) {
          map[id] = {
            archetypeId: id,
            lessonCode: g.lesson,
            problemType: g.problemType,
            grade: g.grade,
            title: g.title,
            keys: [],
            types: new Set(),
            levels: new Set()
          };
        }
        map[id].keys.push(g.key);
        g.types.forEach(function (t) { map[id].types.add(t); });
        g.levels.forEach(function (l) { map[id].levels.add(l); });
      });
      return Object.keys(map).map(function (k) {
        var m = map[k];
        return {
          archetypeId: m.archetypeId,
          lessonCode: m.lessonCode,
          problemType: m.problemType,
          grade: m.grade,
          title: m.title,
          keys: m.keys,
          types: Array.from(m.types),
          levels: Array.from(m.levels).sort()
        };
      });
    }

    function pickCandidateGenerators(archetypeId) {
      var parts = String(archetypeId || '').split('/');
      var lesson = parts[0];
      var pt = parts.slice(1).join('/');
      var exactParam = G.GENERATORS.filter(function (g) {
        return g.lesson === lesson && (!pt || g.problemType === pt) && g.key.indexOf('dc.') !== 0 && g.types.some(function (t) { return t !== 'essay'; });
      });
      if (exactParam.length) return exactParam;

      var sameLessonParam = G.GENERATORS.filter(function (g) {
        return g.lesson === lesson && g.key.indexOf('dc.') !== 0 && g.types.some(function (t) { return t !== 'essay'; });
      });
      var exactAny = G.GENERATORS.filter(function (g) {
        return g.lesson === lesson && (!pt || g.problemType === pt) && g.types.some(function (t) { return t !== 'essay'; });
      });
      if (exactAny.length || sameLessonParam.length) return exactAny.concat(sameLessonParam);

      return G.GENERATORS.filter(function (g) {
        return g.key.indexOf('dc.') !== 0 && g.types.some(function (t) { return t !== 'essay'; });
      });
    }

    function generateRemedialQuestion(archetypeId, opts) {
      opts = opts || {};
      var seen = new Set(opts.excludeFingerprints || []);
      var stepIndex = Number(opts.stepIndex) || 0;
      var baseSeed = (Number(opts.seed) || Date.now()) >>> 0;
      var cands = pickCandidateGenerators(archetypeId);
      if (!cands.length) throw new Error('Không tìm thấy bộ sinh cho dạng bài: ' + archetypeId);

      var targetLevel = stepIndex < 3 ? 1 : stepIndex < 7 ? 2 : 3;
      var bestQuestion = null;

      for (var attempt = 0; attempt < 48; attempt++) {
        var g = cands[(stepIndex + attempt) % cands.length];
        var gradableTypes = g.types.filter(function (t) { return t === 'mcq' || t === 'short' || t === 'tf'; });
        if (!gradableTypes.length) continue;
        var type = gradableTypes[(stepIndex + attempt) % gradableTypes.length];
        var level = g.levels.slice().sort(function (a, b) {
          return Math.abs(a - targetLevel) - Math.abs(b - targetLevel);
        })[0];
        var seed = (Math.imul(baseSeed + stepIndex * 7919 + attempt * 104729, 2654435761)) >>> 0;
        try {
          var qid = bank.makeQuestion(db, { key: g.key, type: type, level: level, seed: seed }, null);
          if (!qid) continue;
          var q = bank.getQuestion(db, qid, { forStudent: true });
          var fp = hashStem(q.stem + '|' + JSON.stringify(q.options || q.statements || q.figure || ''));
          q.fingerprint = fp;
          q.archetypeId = archetypeId;
          bestQuestion = q;
          if (!seen.has(fp)) return q;
        } catch (_) {}
      }
      if (bestQuestion) return bestQuestion;
      throw new Error('Không thể sinh câu hỏi mới cho dạng: ' + archetypeId);
    }

    function generateRemedialBatch(archetypeId, count, excludeFingerprints, seed) {
      var n = Math.max(1, Math.min(20, Number(count) || 10));
      var seen = (excludeFingerprints || []).slice();
      var out = [];
      for (var i = 0; i < n; i++) {
        var q = generateRemedialQuestion(archetypeId, {
          excludeFingerprints: seen,
          stepIndex: i,
          seed: (Number(seed) || 20261126) + i * 997
        });
        seen.push(q.fingerprint);
        out.push(q);
      }
      return out;
    }

    function gradeQuestionAnswer(questionId, answer) {
      var qRow = db.get('SELECT * FROM questions WHERE id=?', Number(questionId));
      if (!qRow) throw new Error('Không tìm thấy câu hỏi #' + questionId);
      var g = E.gradeOne(qRow, answer || null, { tf: [0, 0.1, 0.25, 0.5, 1] });
      var fullCorrect = g.correct === true && (g.partial === undefined || g.partial >= 1 - 1e-9);
      return {
        correct: fullCorrect,
        partial: g.partial === undefined ? null : g.partial,
        detail: g.detail || null,
        reveal: bank.getReveal(db, Number(questionId))
      };
    }

    return {
      hashStem: hashStem,
      listTopicsFromDb: listTopicsFromDb,
      getCurriculumByGrade: function () { return groupTopicsByGrade(listTopicsFromDb()); },
      listArchetypes: listArchetypes,
      generateRemedialQuestion: generateRemedialQuestion,
      generateRemedialBatch: generateRemedialBatch,
      gradeQuestionAnswer: gradeQuestionAnswer,
      mapGradedRowsToArchetypeItems: function (rows) {
        return mapGradedRowsToArchetypeItems(rows, G.listGenerators());
      }
    };
  }

  function createBrowserClient(appRef) {
    function parseArchetype(archetypeId) {
      var s = String(archetypeId || '');
      var idx = s.indexOf('/');
      if (idx < 0) return { lesson: s || 'g12-ung-dung-dao-ham', problemType: '' };
      return { lesson: s.slice(0, idx), problemType: s.slice(idx + 1) };
    }

    function hasMountedApi() {
      if (!appRef || !appRef.get) return false;
      if (typeof window === 'undefined') return true;
      return !!(window.MTStatic || window.MT_HAS_API_BACKEND);
    }

    async function loadLiveCurriculumByGrade() {
      if (liveCurriculumByGrade) return liveCurriculumByGrade;
      if (!hasMountedApi()) return getCurriculumByGrade();
      try {
        var res = await appRef.get('/api/curriculum');
        if (res && Array.isArray(res.grades) && res.grades.length) {
          var flat = [];
          res.grades.forEach(function (g) {
            (g.chapters || []).forEach(function (ch) {
              (ch.lessons || []).forEach(function (l) {
                flat.push({
                  id: l.code,
                  code: l.code,
                  grade: g.grade,
                  title: l.name,
                  chapterName: ch.name
                });
              });
            });
          });
          if (flat.length) {
            liveCurriculumByGrade = groupTopicsByGrade(flat);
            return liveCurriculumByGrade;
          }
        }
      } catch (_) {}
      return getCurriculumByGrade();
    }

    async function nextRemedialQuestion(archetypeId, excludeFingerprints, stepIndex) {
      var parsed = parseArchetype(archetypeId);
      var seen = new Set(excludeFingerprints || []);
      var levels = [1, 2, 2, 3, 2, 3, 1, 2, 3, 3];
      var types = ['mcq', 'short', 'tf'];
      var targetLv = levels[(Number(stepIndex) || 0) % levels.length];

      // Standalone world.html / static subpath fallback when static-backend SQLite API is not mounted
      if (!hasMountedApi()) {
        return buildStandaloneVerifiedQuestion(parsed.lesson, stepIndex);
      }

      for (var tries = 0; tries < 16; tries++) {
        var lv = tries < 8 ? targetLv : ((tries % 3) + 1);
        var tp = types[(tries + (Number(stepIndex) || 0)) % types.length];
        var isGenericPt = !parsed.problemType || parsed.problemType === 'de-cuong' || parsed.problemType === 'tu-luyen' || parsed.problemType === 'luyen-tap';
        var ptParam = (!isGenericPt && tries < 10)
          ? '&problemType=' + encodeURIComponent(parsed.problemType)
          : '';
        try {
          var q = await appRef.get(
            '/api/practice/next?lesson=' + encodeURIComponent(parsed.lesson) +
            ptParam +
            '&level=' + lv +
            '&type=' + tp
          );
          if (!q || !q.id) continue;
          var fp = hashStem(q.stem + '|' + JSON.stringify(q.options || q.statements || q.figure || ''));
          q.fingerprint = fp;
          q.archetypeId = archetypeId;
          if (!seen.has(fp) || tries >= 12) return q;
        } catch (_) {}
      }
      return buildStandaloneVerifiedQuestion(parsed.lesson, stepIndex);
    }

    function buildStandaloneVerifiedQuestion(lessonCode, stepIndex) {
      var topicObj = SEEDED_CURRICULUM_TOPICS.find(function (t) { return t.id === lessonCode || t.code === lessonCode; });
      var titleVi = topicObj ? topicObj.title : 'Toán THPT';
      var k = ((Number(stepIndex) || 0) % 9) + 2;
      var a = k + 1;
      var b = k * 2 + 3;
      var x = k;
      var rhs = a * x + b;
      var opts = [String(x), String(x + 1), String(x - 1), String(x + 2)];
      return {
        id: 'standalone_' + lessonCode + '_' + k,
        standalone: true,
        correctChoice: 0,
        type: 'mcq',
        lessonCode: lessonCode,
        stem: 'Giải phương trình kiểm tra nhanh cho chuyên đề **' + titleVi + '**: $' + a + 'x + ' + b + ' = ' + rhs + '$. Giá trị của $x$ bằng bao nhiêu?',
        options: opts.map(function (t) { return { text: '$' + t + '$' }; }),
        fingerprint: 'fp_standalone_' + lessonCode + '_' + k,
        reveal: {
          correct: 0,
          finalMd: '$x = ' + x + '$',
          parts: { work: ['Chuyển vế: $' + a + 'x = ' + (rhs - b) + ' \\Rightarrow x = ' + x + '$.'] }
        }
      };
    }

    async function checkRemedialAnswer(question, answer) {
      if (question && question.standalone) {
        var ok = !!(answer && Number(answer.choice) === Number(question.correctChoice));
        return {
          correct: ok,
          partial: ok ? 1 : 0,
          reveal: question.reveal,
          fingerprint: question.fingerprint
        };
      }
      var res = await appRef.post('/api/practice/answer', {
        questionId: question.id,
        answer: answer
      });
      var isFullCorrect = res.correct === true && (res.partial === null || res.partial === undefined || res.partial >= 1 - 1e-9);
      return {
        correct: isFullCorrect,
        partial: res.partial,
        reveal: res.reveal,
        fingerprint: question.fingerprint || hashStem(question.stem)
      };
    }

    async function startChapterGateExam(gradeOrThpt) {
      var isThpt = gradeOrThpt === 'thptqg' || Number(gradeOrThpt) === 12;
      var g = isThpt ? 12 : Number(gradeOrThpt) || 9;
      var name = isThpt ? 'Đề thi thử THPTQG' : ('Đề tổng hợp kiến thức Lớp ' + g);
      if (!appRef || !appRef.post) return null;
      var cfg = {
        name: name,
        purpose: isThpt ? 'thpt' : 'chapter',
        grade: g,
        lessons: [],
        count: isThpt ? { mcq: 12, tf: 2, short: 4, essay: 0 } : { mcq: 8, tf: 1, short: 2, essay: 0 },
        levelMix: { 1: 0.35, 2: 0.35, 3: 0.2, 4: 0.1 },
        durationMin: isThpt ? 45 : 25,
        mode: 'practice',
        hints: false,
        calculator: true,
        sourcePref: 'generate'
      };
      var created = await appRef.post('/api/exams', { config: cfg });
      return created && created.id ? created : null;
    }

    return {
      hashStem: hashStem,
      loadLiveCurriculumByGrade: loadLiveCurriculumByGrade,
      getCurriculumByGrade: getCurriculumByGrade,
      getTopicsForGrade: getTopicsForGrade,
      mapGradedRowsToArchetypeItems: mapGradedRowsToArchetypeItems,
      nextRemedialQuestion: nextRemedialQuestion,
      checkRemedialAnswer: checkRemedialAnswer,
      startChapterGateExam: startChapterGateExam
    };
  }

  return {
    SEEDED_CURRICULUM_TOPICS: SEEDED_CURRICULUM_TOPICS,
    hashStem: hashStem,
    getCurriculumByGrade: getCurriculumByGrade,
    getTopicsForGrade: getTopicsForGrade,
    mapGradedRowsToArchetypeItems: mapGradedRowsToArchetypeItems,
    createFromStaticBackend: createFromStaticBackend,
    createBrowserClient: createBrowserClient
  };
});
