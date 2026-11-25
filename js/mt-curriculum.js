/*
 * MTCurriculum — Deep MathCurriculumModule wrapping verified parameterized generators,
 * Grade 9–12 lessons, 55 formulas, and 210 Trường THPT Nguyễn Du School Outline items.
 *
 * Works in both Browser (via loaded backend / App.get) and Node (directly wrapping MTStatic instance).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MTCurriculum = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function hashStem(str) {
    var s = String(str || '').replace(/\s+/g, ' ').trim();
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'fp_' + (h >>> 0).toString(36);
  }

  /**
   * Maps any graded exam row from MTStatic resultView into a canonical Question Archetype item
   * ready for PerfectionEngineModule.recordExamAttempt().
   */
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
      var archetypeTitle = titleByArch[archetypeId] || (lessonName + (pt && pt !== 'de-cuong' ? ' · ' + pt : ''));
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

  /**
   * Node / Direct Backend Wrapper: creates a clean MathCurriculumModule over an MTStatic instance.
   */
  function createFromStaticBackend(backend) {
    var db = backend.db;
    var I = backend.internals;
    var G = I.G;
    var bank = I.bank;
    var E = I.E;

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
      // Prefer parameterized (non-static-dc) generators of exact (lesson, problemType) first so 10x drills never run out of fresh variants
      var exactParam = G.GENERATORS.filter(function (g) {
        return g.lesson === lesson && g.problemType === pt && g.key.indexOf('dc.') !== 0 && g.types.some(function (t) { return t !== 'essay'; });
      });
      if (exactParam.length) return exactParam;

      // Fallback 1: exact (lesson, problemType) including dc.* + parameterized siblings in same lesson
      var sameLessonParam = G.GENERATORS.filter(function (g) {
        return g.lesson === lesson && g.key.indexOf('dc.') !== 0 && g.types.some(function (t) { return t !== 'essay'; });
      });
      var exactAny = G.GENERATORS.filter(function (g) {
        return g.lesson === lesson && g.problemType === pt && g.types.some(function (t) { return t !== 'essay'; });
      });
      if (exactAny.length || sameLessonParam.length) {
        return exactAny.concat(sameLessonParam);
      }

      // Fallback 2: any non-essay parameterized generator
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

      // Progressive difficulty ramp across 10 questions: L1 -> L2 -> L3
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
        } catch (_) {
          // Try next seed/candidate
        }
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
          seed: (Number(seed) || 20261125) + i * 997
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
      listArchetypes: listArchetypes,
      generateRemedialQuestion: generateRemedialQuestion,
      generateRemedialBatch: generateRemedialBatch,
      gradeQuestionAnswer: gradeQuestionAnswer,
      mapGradedRowsToArchetypeItems: function (rows) {
        return mapGradedRowsToArchetypeItems(rows, G.listGenerators());
      }
    };
  }

  /**
   * Browser client helper: uses App.get / App.post cleanly behind one module interface
   * so views never scatter raw endpoint strings or duplicate archetype extraction.
   */
  function createBrowserClient(appRef) {
    function parseArchetype(archetypeId) {
      var s = String(archetypeId || '');
      var idx = s.indexOf('/');
      if (idx < 0) return { lesson: s || 'g12-ung-dung-dao-ham', problemType: '' };
      return { lesson: s.slice(0, idx), problemType: s.slice(idx + 1) };
    }

    async function nextRemedialQuestion(archetypeId, excludeFingerprints, stepIndex) {
      var parsed = parseArchetype(archetypeId);
      var seen = new Set(excludeFingerprints || []);
      var levels = [1, 2, 2, 3, 2, 3, 1, 2, 3, 3];
      var types = ['mcq', 'short', 'tf'];
      var targetLv = levels[(Number(stepIndex) || 0) % levels.length];

      for (var tries = 0; tries < 16; tries++) {
        var lv = tries < 8 ? targetLv : ((tries % 3) + 1);
        var tp = types[(tries + (Number(stepIndex) || 0)) % types.length];
        // When problemType is 'de-cuong' (static school outline), pull parameterized questions from the same lesson after first attempts
        var ptParam = (parsed.problemType && parsed.problemType !== 'de-cuong' && tries < 10)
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
        } catch (_) {
          // Try next type/level combination
        }
      }
      throw new Error('Chưa tạo được câu hỏi khắc phục cho chủ đề này. Hãy thử lại.');
    }

    async function checkRemedialAnswer(question, answer) {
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

    return {
      hashStem: hashStem,
      mapGradedRowsToArchetypeItems: mapGradedRowsToArchetypeItems,
      nextRemedialQuestion: nextRemedialQuestion,
      checkRemedialAnswer: checkRemedialAnswer
    };
  }

  return {
    hashStem: hashStem,
    mapGradedRowsToArchetypeItems: mapGradedRowsToArchetypeItems,
    createFromStaticBackend: createFromStaticBackend,
    createBrowserClient: createBrowserClient
  };
});
