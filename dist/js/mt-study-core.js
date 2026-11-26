/*
 * MTStudyCore — Core Domain Engine for MathTutor's Firebase Perfection Rate,
 * Additive 20%-Tier Privileges (unrestricted creative building in all chapters),
 * 10x Remedial Mastery, Live Multi-Collection Firebase Leaderboard Merger, & Map Codec.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MTStudyCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CAMPAIGN_EXAM_BASELINE = 5;
  var REMEDIAL_REQUIRED_CORRECT = 10;
  var WORLD_GRID_SIZE = 64;

  // CRITICAL CREATIVITY RULE: Every tier (0%..100%) grants full unrestricted survival/creative building
  // across all unlocked chapters. Each 20% Perfection Rate tier adds bonus palettes, speed, & social features!
  var TIERS = [
    {
      tier: 0,
      minPct: 0,
      maxPct: 19.9,
      name: 'Người Khởi Hành',
      enName: 'Core Builder',
      icon: 'cube',
      color: '#0D8A72',
      sandboxUnlocked: true,
      activePlotSize: 64,
      miningSpeedMultiplier: 1.0,
      saveSlots: 1,
      canVisitMaps: false,
      canLikeMaps: false,
      canFlyCreative: false,
      canPublishMap: false,
      canUsePortalsAndSignposts: false,
      maxStoryChapter: 4,
      canFightGuardianBoss: true,
      canPlaceHallOfFameMonument: false,
      allBlueprintsUnlocked: false,
      hasLegendAura: false,
      unlockedBlockTiers: ['core'],
      summaryVi: 'Tự do đào phá & xây dựng sáng tạo không giới hạn ở mọi chương đã mở khóa cùng bộ khối Minecraft cốt lõi.',
      perksVi: [
        'Xây dựng & sinh tồn tự do không giới hạn trên mọi chiều không gian đã mở',
        'Bộ khối Minecraft gói tài nguyên cơ bản (cỏ, đất, đá, gỗ sồi, bàn chế tạo, lò nung, đuốc, nước)',
        'Tham gia trọn vẹn cốt truyện 4 chương theo tiến độ học Toán'
      ]
    },
    {
      tier: 1,
      minPct: 20,
      maxPct: 39.9,
      name: 'Thợ Mỏ Tinh Anh',
      enName: 'Expanded Palette & Fast Mine',
      icon: 'leaf',
      color: '#16A34A',
      sandboxUnlocked: true,
      activePlotSize: 64,
      miningSpeedMultiplier: 1.35,
      saveSlots: 3,
      canVisitMaps: false,
      canLikeMaps: false,
      canFlyCreative: false,
      canPublishMap: false,
      canUsePortalsAndSignposts: false,
      maxStoryChapter: 4,
      canFightGuardianBoss: true,
      canPlaceHallOfFameMonument: false,
      allBlueprintsUnlocked: false,
      hasLegendAura: false,
      unlockedBlockTiers: ['core', 'variants'],
      summaryVi: 'Mở rộng bảng khối (nhiều loại gỗ, gạch đá, quặng, kính, băng), tăng 35% tốc độ đào và 3 ô lưu cá nhân.',
      perksVi: [
        'Mở khóa biến thể gỗ (Bạch dương, Vân sam, Anh đào), gạch đá rêu/nứt, kính, băng & quặng',
        'Tăng tốc độ khai thác khối (+35%)',
        'Mở khóa 3 ô sao lưu thế giới cá nhân'
      ]
    },
    {
      tier: 2,
      minPct: 40,
      maxPct: 59.9,
      name: 'Nhà Thám Hiểm',
      enName: 'Visit Mode & Decor',
      icon: 'compass',
      color: '#2550D6',
      sandboxUnlocked: true,
      activePlotSize: 64,
      miningSpeedMultiplier: 1.55,
      saveSlots: 3,
      canVisitMaps: true,
      canLikeMaps: true,
      canFlyCreative: false,
      canPublishMap: false,
      canUsePortalsAndSignposts: false,
      maxStoryChapter: 4,
      canFightGuardianBoss: true,
      canPlaceHallOfFameMonument: false,
      allBlueprintsUnlocked: false,
      hasLegendAura: false,
      unlockedBlockTiers: ['core', 'variants', 'decorative'],
      summaryVi: 'Mở khóa Chế độ Tham quan thế giới người chơi khác trên Firebase (+ Thích) và bộ khối trang trí nội thất.',
      perksVi: [
        'Tham quan thế giới chia sẻ trên Firebase & Bản đồ Mẫu (+ thả Thích)',
        'Mở khóa Kệ sách, Thùng gỗ, Bí ngô phát sáng, Kiện rơm, Dưa hấu, Cửa & Hoa rừng',
        'Tăng tốc độ khai thác khối (+55%)'
      ]
    },
    {
      tier: 3,
      minPct: 60,
      maxPct: 79.9,
      name: 'Kiến Trúc Sư Bầu Trời',
      enName: 'Creative Flight & World Publish',
      icon: 'hammer',
      color: '#D97706',
      sandboxUnlocked: true,
      activePlotSize: 64,
      miningSpeedMultiplier: 1.85,
      saveSlots: 5,
      canVisitMaps: true,
      canLikeMaps: true,
      canFlyCreative: true,
      canPublishMap: true,
      canUsePortalsAndSignposts: false,
      maxStoryChapter: 4,
      canFightGuardianBoss: true,
      canPlaceHallOfFameMonument: false,
      allBlueprintsUnlocked: false,
      hasLegendAura: false,
      unlockedBlockTiers: ['core', 'variants', 'decorative', 'emissive_arch'],
      summaryVi: 'Mở khóa Bay Sáng tạo (nhấn đúp Space), khối kiến trúc phát sáng hiếm và Xuất bản Thế giới lên Firebase.',
      perksVi: [
        'Chế độ Bay Sáng tạo (nhấn đúp Space)',
        'Mở khóa Đá phát sáng (Glowstone), Thạch anh tím (Amethyst), Hắc diện thạch khóc & Gạch Thạch anh',
        'Xuất bản thế giới cá nhân lên thư viện cộng đồng Firebase'
      ]
    },
    {
      tier: 4,
      minPct: 80,
      maxPct: 99.9,
      name: 'Bậc Thầy Kiến Tạo',
      enName: 'Master Blocks & Warp Beacons',
      icon: 'crown',
      color: '#7C3AED',
      sandboxUnlocked: true,
      activePlotSize: 64,
      miningSpeedMultiplier: 2.25,
      saveSlots: 5,
      canVisitMaps: true,
      canLikeMaps: true,
      canFlyCreative: true,
      canPublishMap: true,
      canUsePortalsAndSignposts: true,
      maxStoryChapter: 4,
      canFightGuardianBoss: true,
      canPlaceHallOfFameMonument: false,
      allBlueprintsUnlocked: false,
      hasLegendAura: false,
      unlockedBlockTiers: ['core', 'variants', 'decorative', 'emissive_arch', 'rare_crystal'],
      summaryVi: 'Mở rộng bán kính xây dựng cao cấp, khối Kim cương / Ngọc lục bảo / Netherite và Biển dịch chuyển tùy chỉnh.',
      perksVi: [
        'Mở khóa Khối Kim cương, Ngọc lục bảo, Vàng, Sắt, Netherite & Mảnh vỡ cổ đại',
        'Đặt Biển chỉ dẫn & Đèn hiệu dịch chuyển tùy chỉnh trên thế giới riêng',
        'Tăng tốc độ khai thác tối đa (+125%)'
      ]
    },
    {
      tier: 5,
      minPct: 100,
      maxPct: 100,
      name: 'Huyền Thoại Tuyệt Đối',
      enName: 'Absolute Legend',
      icon: 'star',
      color: '#E11D48',
      sandboxUnlocked: true,
      activePlotSize: 64,
      miningSpeedMultiplier: 2.6,
      saveSlots: 5,
      canVisitMaps: true,
      canLikeMaps: true,
      canFlyCreative: true,
      canPublishMap: true,
      canUsePortalsAndSignposts: true,
      maxStoryChapter: 4,
      canFightGuardianBoss: true,
      canPlaceHallOfFameMonument: true,
      allBlueprintsUnlocked: true,
      hasLegendAura: true,
      unlockedBlockTiers: ['core', 'variants', 'decorative', 'emissive_arch', 'rare_crystal', 'legend'],
      summaryVi: '100% Điểm Hoàn Hảo: dựng Đài Danh Vọng tại Sảnh Overworld, mở toàn bộ khối đặc biệt và Hào quang Huyền Thoại.',
      perksVi: [
        'Dựng Đài Danh Vọng cá nhân tại Thánh Địa Cổng Overworld',
        'Mở khóa toàn bộ khối đặc biệt, công trình mẫu & trang phục',
        'Hào quang Huyền Thoại trên Bảng Xếp Hạng Firebase & trong thế giới 3D'
      ]
    }
  ];

  var FEATURE_REQ = {
    sandbox: { minTier: 0, labelVi: 'Xây dựng & Sinh tồn tự do' },
    variants: { minTier: 1, labelVi: 'Bộ khối biến thể & Đào nhanh' },
    visit_mode: { minTier: 2, labelVi: 'Chế độ Tham quan thế giới Firebase' },
    like_map: { minTier: 2, labelVi: 'Thả Thích thế giới cộng đồng' },
    creative_flight: { minTier: 3, labelVi: 'Bay Sáng tạo (nhấn đúp Space)' },
    publish_map: { minTier: 3, labelVi: 'Xuất bản Thế giới lên Firebase' },
    portals_signposts: { minTier: 4, labelVi: 'Biển chỉ dẫn & Điểm dịch chuyển tùy chỉnh' },
    hall_of_fame: { minTier: 5, labelVi: 'Đài Danh Vọng 100% Hoàn Hảo' }
  };

  function clampPct(v) {
    var n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(100, Math.round(n * 10) / 10));
  }

  function round1(v) {
    return Math.round(Number(v || 0) * 10) / 10;
  }

  function plotBoundsForSize(size) {
    var s = Math.max(16, Math.min(WORLD_GRID_SIZE, Number(size) || WORLD_GRID_SIZE));
    var min = Math.floor((WORLD_GRID_SIZE - s) / 2);
    var max = min + s - 1;
    return { size: s, minX: min, maxX: max, minZ: min, maxZ: max };
  }

  // =========================================================================
  // 1. PrivilegeGateModule (Unrestricted Creativity + 20% Additive Perks)
  // =========================================================================
  function createPrivilegeGate() {
    var simulatedPct = null;
    var listeners = [];

    function resolveGrant(ratePct, isSim) {
      var pct = clampPct(ratePct);
      var spec = TIERS[0];
      if (pct >= 100) spec = TIERS[5];
      else if (pct >= 80) spec = TIERS[4];
      else if (pct >= 60) spec = TIERS[3];
      else if (pct >= 40) spec = TIERS[2];
      else if (pct >= 20) spec = TIERS[1];

      var nextSpec = spec.tier < 5 ? TIERS[spec.tier + 1] : null;
      var nextMin = nextSpec ? nextSpec.minPct : null;
      var bracketSpan = nextSpec ? nextMin - spec.minPct : 20;
      var bracketProgress = nextSpec
        ? Math.max(0, Math.min(100, round1(((pct - spec.minPct) / Math.max(1, bracketSpan)) * 100)))
        : 100;

      return Object.freeze({
        tier: spec.tier,
        tierName: spec.name,
        tierEnName: spec.enName,
        icon: spec.icon,
        color: spec.color,
        ratePct: pct,
        simulated: !!isSim,
        sandboxUnlocked: true,
        activePlotSize: spec.activePlotSize,
        plotBounds: plotBoundsForSize(spec.activePlotSize),
        miningSpeedMultiplier: spec.miningSpeedMultiplier,
        saveSlots: spec.saveSlots,
        canVisitMaps: spec.canVisitMaps,
        canLikeMaps: spec.canLikeMaps,
        canFlyCreative: spec.canFlyCreative,
        canPublishMap: spec.canPublishMap,
        canUsePortalsAndSignposts: spec.canUsePortalsAndSignposts,
        maxStoryChapter: spec.maxStoryChapter,
        canFightGuardianBoss: spec.canFightGuardianBoss,
        canPlaceHallOfFameMonument: spec.canPlaceHallOfFameMonument,
        allBlueprintsUnlocked: spec.allBlueprintsUnlocked,
        hasLegendAura: spec.hasLegendAura,
        unlockedBlockTiers: spec.unlockedBlockTiers.slice(),
        summaryVi: spec.summaryVi,
        perksVi: spec.perksVi.slice(),
        nextTier: nextSpec ? nextSpec.tier : null,
        nextTierName: nextSpec ? nextSpec.name : null,
        nextTierMinPct: nextMin,
        pctToNextTier: nextSpec ? round1(nextMin - pct) : 0,
        bracketProgressPct: bracketProgress
      });
    }

    // Unrestricted building in any unlocked world within world grid bounds [0..63]
    function canEditPlotCell(grant, x, z) {
      var ix = Math.floor(Number(x));
      var iz = Math.floor(Number(z));
      return ix >= 0 && ix < WORLD_GRID_SIZE && iz >= 0 && iz < WORLD_GRID_SIZE;
    }

    function checkAccess(grant, featureKey, pendingWeaknesses) {
      var g = grant || resolveGrant(0, false);
      var req = FEATURE_REQ[featureKey] || { minTier: 0, labelVi: 'Đặc quyền này' };
      if (g.tier >= req.minTier) return { allowed: true, grant: g };

      var reqTierSpec = TIERS[req.minTier] || TIERS[1];
      var list = Array.isArray(pendingWeaknesses) ? pendingWeaknesses : [];
      var top = list.filter(function (w) { return w && w.status !== 'cleared'; })[0] || null;
      var ctaHref = top ? '#/remedial/' + encodeURIComponent(top.weaknessId) : '#/exams';
      var ctaLabel = top
        ? 'Khắc phục 10x: ' + (top.archetypeTitle || top.archetypeId) + ' (' + (top.correctProgress || 0) + '/10)'
        : 'Làm Đề Thi để tăng Tỷ lệ Hoàn hảo';
      var needed = round1(Math.max(0.1, reqTierSpec.minPct - g.ratePct));

      return {
        allowed: false,
        feature: featureKey,
        requiredTier: reqTierSpec.tier,
        requiredTierName: reqTierSpec.name,
        requiredPct: reqTierSpec.minPct,
        missingPct: needed,
        headlineVi: req.labelVi + ' mở khóa ở Bậc ' + reqTierSpec.tier + ' (' + reqTierSpec.minPct + '% Tỷ lệ Hoàn hảo)',
        detailVi: 'Bạn vẫn được xây dựng tự do mọi nơi! Tăng thêm ' + needed.toFixed(1) + '% Tỷ lệ Hoàn hảo để nhận đặc quyền cộng thêm này.',
        ctaHref: ctaHref,
        ctaLabel: ctaLabel,
        recommendedWeakness: top
      };
    }

    function setSimulationOverride(pctOrNull) {
      if (pctOrNull === null || pctOrNull === undefined || pctOrNull === '') simulatedPct = null;
      else simulatedPct = clampPct(pctOrNull);
      listeners.slice().forEach(function (fn) { try { fn(simulatedPct); } catch (_) {} });
      return simulatedPct;
    }

    function getSimulationOverride() { return simulatedPct; }
    function getEffectiveGrant(realRatePct) {
      return simulatedPct !== null ? resolveGrant(simulatedPct, true) : resolveGrant(realRatePct, false);
    }
    function onSimulationChange(fn) {
      if (typeof fn !== 'function') return function () {};
      listeners.push(fn);
      return function () { listeners = listeners.filter(function (x) { return x !== fn; }); };
    }

    return {
      TIERS: TIERS,
      resolveGrant: function (pct) { return resolveGrant(pct, false); },
      canEditPlotCell: canEditPlotCell,
      checkAccess: checkAccess,
      setSimulationOverride: setSimulationOverride,
      getSimulationOverride: getSimulationOverride,
      getEffectiveGrant: getEffectiveGrant,
      onSimulationChange: onSimulationChange,
      plotBoundsForSize: plotBoundsForSize
    };
  }

  // =========================================================================
  // 2. PerfectionEngineModule + Firebase Leaderboard Merger
  // =========================================================================
  function emptyProfileState(uid) {
    return {
      uid: String(uid || 'anonymous'),
      name: 'Học sinh',
      className: '',
      school: '',
      avatarUrl: '',
      exams: {},
      weaknesses: {},
      drillsCleared: 0,
      qualifyingAttempts: 0,
      currentAccuracyStreak: 0,
      bestAccuracyStreak: 0,
      accountPerfectionRate: 0,
      perfectionScore: 0,
      externalPr: 0,
      tier: 0,
      updatedAt: 0
    };
  }

  /**
   * Merges real Firebase Firestore documents from `ecoPublic`, `studyPublic`, `examScores`, and `publicUsers`
   * into unified learner records for all 3 Leaderboard tabs — ZERO fake/sample rows.
   */
  function mergeFirebaseLeaderboardDocs(sources) {
    sources = sources || {};
    var byUid = {};

    function ensure(uid) {
      if (!byUid[uid]) byUid[uid] = emptyProfileState(uid);
      return byUid[uid];
    }

    (sources.publicUserDocs || []).forEach(function (u) {
      if (!u || !u.uid) return;
      var r = ensure(u.uid);
      if (u.name) r.name = u.name;
      if (u.className) r.className = u.className;
      if (u.school) r.school = u.school;
      if (u.avatarUrl) r.avatarUrl = u.avatarUrl;
    });

    (sources.ecoPublicDocs || []).forEach(function (d) {
      if (!d || !d.uid || d.hidden) return;
      var r = ensure(d.uid);
      if (d.name) r.name = d.name;
      if (d.className) r.className = d.className;
      if (d.school) r.school = d.school;
      r.externalPr = Math.max(r.externalPr || 0, clampPct(d.pr || 0));
      r.accountPerfectionRate = Math.max(r.accountPerfectionRate || 0, r.externalPr);
      r.qualifyingAttempts = Math.max(r.qualifyingAttempts || 0, Number(d.attempts) || 0);
      r.drillsCleared = Math.max(r.drillsCleared || 0, Number(d.mastered) || 0);
      r.equipped = d.equipped || r.equipped || {};
      r.updatedAt = Math.max(r.updatedAt || 0, Number(d.updatedAt) || 0);
      if (Number(d.best10) > 0 && !Object.keys(r.exams).length) {
        r.exams.firebase_best = {
          examKey: 'firebase_best',
          examName: 'Kỷ lục bài thi hợp lệ (Firebase)',
          qualifying: true,
          gradableCount: 10,
          initialCorrectCount: Math.round(Number(d.best10)),
          recoveredCount: 0,
          examPerfectionRate: clampPct(d.pr || (Number(d.best10) * 10)),
          isPerfected: Number(d.best10) >= 9.99 || Number(d.pr) >= 100,
          bestScore10: Number(d.best10) || 0,
          fastestDurationSec: 900,
          weaknessIds: []
        };
      }
    });

    (sources.studyPublicDocs || []).forEach(function (s) {
      if (!s || !s.uid || s.hidden) return;
      var r = ensure(s.uid);
      if (s.name) r.name = s.name;
      if (s.className) r.className = s.className;
      if (s.school) r.school = s.school;
      if (s.avatarUrl) r.avatarUrl = s.avatarUrl;
      if (s.exams && typeof s.exams === 'object') {
        Object.keys(s.exams).forEach(function (ek) {
          if (ek === 'firebase_best') return;
          r.exams[ek] = s.exams[ek];
        });
        if (Object.keys(r.exams).length > 1) delete r.exams.firebase_best;
      }
      r.externalPr = Math.max(r.externalPr || 0, clampPct(s.accountPerfectionRate || 0));
      r.accountPerfectionRate = Math.max(r.accountPerfectionRate || 0, r.externalPr);
      r.perfectionScore = Math.max(r.perfectionScore || 0, Number(s.perfectionScore) || 0);
      r.qualifyingAttempts = Math.max(r.qualifyingAttempts || 0, Number(s.qualifyingAttempts) || 0);
      r.drillsCleared = Math.max(r.drillsCleared || 0, Number(s.drillsCleared) || 0);
      r.bestAccuracyStreak = Math.max(r.bestAccuracyStreak || 0, Number(s.bestAccuracyStreak) || 0);
      r.updatedAt = Math.max(r.updatedAt || 0, Number(s.updatedAt) || 0);
    });

    (sources.examScoreDocs || []).forEach(function (sc) {
      if (!sc || !sc.uid) return;
      var r = ensure(sc.uid);
      if (sc.name && r.name === 'Học sinh') r.name = sc.name;
      if (sc.className && !r.className) r.className = sc.className;
      if (sc.school && !r.school) r.school = sc.school;
      delete r.exams.firebase_best;

      var ek = 'exam_' + String(sc.examName || sc.examId || 'thpt').toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 48);
      var prev = r.exams[ek];
      var score10 = Math.max(0, Math.min(10, Number(sc.score10) || 0));
      var dur = Math.max(1, Number(sc.durationSec) || 600);
      var pct = clampPct(sc.percent !== undefined ? sc.percent : score10 * 10);
      if (!prev) {
        r.exams[ek] = {
          examKey: ek,
          examName: String(sc.examName || ('Đề #' + sc.examId)),
          qualifying: true,
          gradableCount: Number(sc.questions) || 10,
          initialCorrectCount: Number(sc.fullMark) || Math.round(score10),
          recoveredCount: 0,
          examPerfectionRate: pct,
          isPerfected: pct >= 99.9 || score10 >= 9.99,
          bestScore10: score10,
          fastestDurationSec: dur,
          weaknessIds: pct >= 99.9 ? [] : ['pending_cloud']
        };
      } else {
        if (score10 > prev.bestScore10) {
          prev.bestScore10 = score10;
          prev.fastestDurationSec = dur;
        } else if (score10 === prev.bestScore10 && dur < prev.fastestDurationSec) {
          prev.fastestDurationSec = dur;
        }
        prev.examPerfectionRate = Math.max(prev.examPerfectionRate || 0, pct);
        if (prev.examPerfectionRate >= 99.9) {
          prev.examPerfectionRate = 100;
          prev.isPerfected = true;
          prev.weaknessIds = [];
        }
      }
      r.updatedAt = Math.max(r.updatedAt || 0, Number(sc.submittedAt) || 0);
    });

    return Object.keys(byUid).map(function (uid) { return byUid[uid]; });
  }

  function createInMemoryProgressAdapter(seedProfiles) {
    var store = new Map();
    if (Array.isArray(seedProfiles)) {
      seedProfiles.forEach(function (p) {
        if (p && p.uid) store.set(p.uid, JSON.parse(JSON.stringify(p)));
      });
    }
    return {
      kind: 'memory',
      async getLearnerRecord(uid) {
        var cur = store.get(uid);
        return cur ? JSON.parse(JSON.stringify(cur)) : null;
      },
      async saveLearnerRecord(uid, record) {
        var copy = JSON.parse(JSON.stringify(record));
        store.set(uid, copy);
        return copy;
      },
      async listAllLearnerRecords() {
        return Array.from(store.values()).map(function (r) {
          return JSON.parse(JSON.stringify(r));
        });
      }
    };
  }

  function isQualifyingSubmission(sub) {
    if (!sub || sub.flagged) return false;
    var items = Array.isArray(sub.items) ? sub.items : [];
    var gradable = items.filter(function (it) { return it && it.type !== 'essay'; });
    var totalQ = Number(sub.totalQuestions) || gradable.length || items.length;
    if (totalQ < 10 && !sub.isOfficialTemplate) return false;
    var answered = items.filter(function (it) { return it && it.answered !== false; }).length;
    if (answered < Math.ceil(totalQ * 0.5)) return false;
    var dur = Number(sub.durationSec);
    if (!sub.allowFastTest && Number.isFinite(dur) && dur < 180) return false;
    return gradable.length > 0;
  }

  function recomputeExamPerfection(examRec, weaknessesMap) {
    if (examRec.weaknessIds && examRec.weaknessIds[0] === 'pending_cloud') {
      return examRec;
    }
    var total = Math.max(1, Number(examRec.gradableCount) || 1);
    var initialCorrect = Number(examRec.initialCorrectCount) || 0;
    var recovered = 0;
    (examRec.weaknessIds || []).forEach(function (wid) {
      var w = weaknessesMap && weaknessesMap[wid];
      if (w && w.status === 'cleared') recovered += Number(w.missedQuestionCount) || 0;
    });
    var effectiveCorrect = Math.min(total, initialCorrect + recovered);
    var pr = round1((effectiveCorrect / total) * 100);
    examRec.recoveredCount = recovered;
    examRec.examPerfectionRate = pr;
    examRec.isPerfected = pr >= 100 || ((examRec.weaknessIds || []).length > 0 && (examRec.weaknessIds || []).every(function (wid) {
      return weaknessesMap && weaknessesMap[wid] && weaknessesMap[wid].status === 'cleared';
    }) && initialCorrect + recovered >= total);
    if (examRec.isPerfected) examRec.examPerfectionRate = 100;
    return examRec;
  }

  function recomputeLearnerTotals(state, gate) {
    var examKeys = Object.keys(state.exams || {});
    var qualifyingExams = examKeys
      .map(function (k) { return state.exams[k]; })
      .filter(function (e) { return e && e.qualifying !== false; });

    qualifyingExams.forEach(function (e) {
      recomputeExamPerfection(e, state.weaknesses || {});
    });

    var sumExamPr = qualifyingExams.reduce(function (acc, e) {
      return acc + (Number(e.examPerfectionRate) || 0);
    }, 0);
    var denom = Math.max(qualifyingExams.length, CAMPAIGN_EXAM_BASELINE);
    var computedPr = qualifyingExams.length ? clampPct(sumExamPr / denom) : 0;
    var accountPr = state.externalPr ? Math.max(computedPr, clampPct(state.externalPr)) : computedPr;

    var perfectedCount = qualifyingExams.filter(function (e) { return e.isPerfected; }).length;
    var sumBestScorePts = qualifyingExams.reduce(function (acc, e) {
      return acc + Math.round(10 * (Number(e.bestScore10) || 0));
    }, 0);
    var streakCap = Math.min(100, Number(state.bestAccuracyStreak) || 0);
    var computedScore =
      1000 * perfectedCount +
      150 * (Number(state.drillsCleared) || 0) +
      sumBestScorePts +
      25 * streakCap +
      (state.externalPr && !perfectedCount ? Math.round(state.externalPr * 25) : 0);

    state.accountPerfectionRate = accountPr;
    state.perfectionScore = Math.max(Number(state.perfectionScore) || 0, Math.round(computedScore));
    if (qualifyingExams.length && !state.externalPr) {
      state.perfectionScore = Math.round(computedScore);
    }
    var grant = gate.getEffectiveGrant(accountPr);
    state.tier = grant.tier;
    return grant;
  }

  function buildMasterySnapshot(state, gate) {
    var realGrant = gate.resolveGrant(state.accountPerfectionRate || 0);
    var effectiveGrant = gate.getEffectiveGrant(state.accountPerfectionRate || 0);
    var allWeaknesses = Object.keys(state.weaknesses || {}).map(function (k) { return state.weaknesses[k]; });
    var pending = allWeaknesses
      .filter(function (w) { return w && w.status !== 'cleared'; })
      .sort(function (a, b) {
        return (b.missedQuestionCount - a.missedQuestionCount) || (b.correctProgress - a.correctProgress) || ((a.createdAt || 0) - (b.createdAt || 0));
      });
    var cleared = allWeaknesses
      .filter(function (w) { return w && w.status === 'cleared'; })
      .sort(function (a, b) { return (b.clearedAt || 0) - (a.clearedAt || 0); });
    var examsList = Object.keys(state.exams || {})
      .map(function (k) { return state.exams[k]; })
      .sort(function (a, b) { return (b.lastAttemptAt || 0) - (a.lastAttemptAt || 0); });

    return {
      uid: state.uid,
      name: state.name,
      className: state.className,
      school: state.school,
      avatarUrl: state.avatarUrl || '',
      accountPerfectionRate: state.accountPerfectionRate || 0,
      perfectionScore: state.perfectionScore || 0,
      qualifyingExamsCompleted: examsList.filter(function (e) { return e.qualifying !== false; }).length,
      perfectedExamsCount: examsList.filter(function (e) { return e.qualifying !== false && e.isPerfected; }).length,
      remedialDrillsCleared: state.drillsCleared || 0,
      currentAccuracyStreak: state.currentAccuracyStreak || 0,
      bestAccuracyStreak: state.bestAccuracyStreak || 0,
      campaignBaseline: CAMPAIGN_EXAM_BASELINE,
      realGrant: realGrant,
      grant: effectiveGrant,
      exams: examsList,
      pendingWeaknesses: pending,
      clearedWeaknesses: cleared,
      updatedAt: state.updatedAt || 0
    };
  }

  function createPerfectionEngine(opts) {
    opts = opts || {};
    var storage = opts.storage || createInMemoryProgressAdapter();
    var gate = opts.gate || createPrivilegeGate();
    var nowFn = opts.nowFn || function () { return Date.now(); };
    var subscribers = [];

    function notify(snapshot) {
      subscribers.slice().forEach(function (fn) { try { fn(snapshot); } catch (_) {} });
    }

    gate.onSimulationChange(function () {
      subscribers.slice().forEach(function (fn) {
        try { fn({ simulationChanged: true, override: gate.getSimulationOverride() }); } catch (_) {}
      });
    });

    async function loadOrInit(learner) {
      var uid = typeof learner === 'string' ? learner : (learner && learner.uid) || 'local_learner';
      var rec = await storage.getLearnerRecord(uid);
      if (!rec) rec = emptyProfileState(uid);
      if (learner && typeof learner === 'object') {
        if (learner.name) rec.name = String(learner.name).slice(0, 80);
        if (learner.className !== undefined) rec.className = String(learner.className || '').slice(0, 40);
        if (learner.school !== undefined) rec.school = String(learner.school || '').slice(0, 100);
        if (learner.avatarUrl) rec.avatarUrl = String(learner.avatarUrl);
      }
      return rec;
    }

    async function recordExamAttempt(learner, submission) {
      var ts = nowFn();
      var state = await loadOrInit(learner);
      var tierBefore = gate.resolveGrant(state.accountPerfectionRate || 0).tier;
      var examKey = String(submission.examKey || ('exam_' + submission.examId || 'custom')).trim();
      var qualifying = isQualifyingSubmission(submission);
      var items = Array.isArray(submission.items) ? submission.items : [];
      var gradable = items.filter(function (it) { return it && it.type !== 'essay'; });
      var totalGradable = Math.max(1, gradable.length);

      gradable.forEach(function (it) {
        var fullItemCorrect = it.correct === true && (it.points === undefined || Number(it.score) >= Number(it.points) - 1e-9);
        if (fullItemCorrect) {
          state.currentAccuracyStreak = (state.currentAccuracyStreak || 0) + 1;
          if (state.currentAccuracyStreak > (state.bestAccuracyStreak || 0)) {
            state.bestAccuracyStreak = state.currentAccuracyStreak;
          }
        } else {
          state.currentAccuracyStreak = 0;
        }
      });

      if (!qualifying) {
        recomputeLearnerTotals(state, gate);
        state.updatedAt = ts;
        await storage.saveLearnerRecord(state.uid, state);
        var snapNonQual = buildMasterySnapshot(state, gate);
        notify(snapNonQual);
        return {
          qualifying: false,
          reasonVi: 'Đề thi cần tối thiểu 10 câu (hoặc đề chuẩn), làm tối thiểu 3 phút và trả lời ít nhất 50% số câu để tính vào Tỷ lệ Hoàn hảo & Bảng xếp hạng Firebase.',
          examPerfectionRate: null,
          tierBefore: tierBefore,
          tierAfter: snapNonQual.grant.tier,
          tierUp: false,
          snapshot: snapNonQual
        };
      }

      var wrongByArch = {};
      var correctCount = 0;
      gradable.forEach(function (it) {
        var isPerfectItem = it.correct === true && (it.points === undefined || Number(it.score) >= Number(it.points) - 1e-9);
        if (isPerfectItem) {
          correctCount++;
          return;
        }
        var archId = String(it.archetypeId || ((it.lessonCode || 'general') + '/' + (it.problemType || 'practice')));
        if (!wrongByArch[archId]) {
          wrongByArch[archId] = {
            archetypeId: archId,
            archetypeTitle: it.archetypeTitle || archId,
            lessonCode: it.lessonCode || archId.split('/')[0] || '',
            problemType: it.problemType || archId.split('/')[1] || '',
            missedCount: 0
          };
        }
        wrongByArch[archId].missedCount++;
      });

      var prevExam = state.exams[examKey] || null;
      var attemptId = String(submission.attemptId || ('att_' + ts));
      if (!prevExam || prevExam.lastAttemptId !== attemptId) {
        state.qualifyingAttempts = (state.qualifyingAttempts || 0) + 1;
      }

      var durSec = Math.max(1, Math.round(Number(submission.durationSec) || 0));
      var rawScore10 = Math.max(0, Math.min(10, Math.round(Number(submission.score10 || 0) * 100) / 100));
      var newInitialRatio = correctCount / totalGradable;
      var prevEffectiveRatio = prevExam ? (prevExam.examPerfectionRate || 0) / 100 : -1;

      var examRec = prevExam || {
        examKey: examKey,
        examId: submission.examId || examKey,
        examName: String(submission.examName || 'Đề thi thử').slice(0, 160),
        qualifying: true,
        gradableCount: totalGradable,
        initialCorrectCount: correctCount,
        recoveredCount: 0,
        examPerfectionRate: 0,
        isPerfected: false,
        bestScore10: rawScore10,
        fastestDurationSec: durSec,
        attemptsCount: 0,
        weaknessIds: [],
        lastAttemptId: '',
        lastAttemptAt: ts
      };

      examRec.examName = String(submission.examName || examRec.examName).slice(0, 160);
      if (examRec.lastAttemptId !== attemptId) {
        examRec.attemptsCount = (examRec.attemptsCount || 0) + 1;
        examRec.lastAttemptId = attemptId;
      }
      examRec.lastAttemptAt = ts;
      if (rawScore10 > (examRec.bestScore10 || 0)) {
        examRec.bestScore10 = rawScore10;
        examRec.fastestDurationSec = durSec;
      } else if (rawScore10 === examRec.bestScore10 && durSec < (examRec.fastestDurationSec || Infinity)) {
        examRec.fastestDurationSec = durSec;
      }

      if (!prevExam || newInitialRatio >= prevEffectiveRatio) {
        examRec.gradableCount = totalGradable;
        examRec.initialCorrectCount = correctCount;
        var nextWeakIds = [];
        Object.keys(wrongByArch).forEach(function (archId) {
          var info = wrongByArch[archId];
          var wid = examKey + '::' + archId;
          nextWeakIds.push(wid);
          var existingW = state.weaknesses[wid];
          if (existingW) {
            existingW.missedQuestionCount = info.missedCount;
            existingW.archetypeTitle = info.archetypeTitle || existingW.archetypeTitle;
            if (existingW.status === 'cleared') {
              existingW.status = 'pending';
              existingW.correctProgress = 0;
            }
            existingW.updatedAt = ts;
          } else {
            state.weaknesses[wid] = {
              weaknessId: wid,
              examKey: examKey,
              examName: examRec.examName,
              archetypeId: archId,
              archetypeTitle: info.archetypeTitle,
              lessonCode: info.lessonCode,
              problemType: info.problemType,
              missedQuestionCount: info.missedCount,
              correctProgress: 0,
              requiredCorrect: REMEDIAL_REQUIRED_CORRECT,
              status: 'pending',
              seenFingerprints: [],
              createdAt: ts,
              updatedAt: ts,
              clearedAt: null
            };
          }
        });
        (examRec.weaknessIds || []).forEach(function (oldWid) {
          if (nextWeakIds.indexOf(oldWid) < 0 && state.weaknesses[oldWid] && state.weaknesses[oldWid].status !== 'cleared') {
            state.weaknesses[oldWid].status = 'cleared';
            state.weaknesses[oldWid].correctProgress = REMEDIAL_REQUIRED_CORRECT;
            state.weaknesses[oldWid].clearedAt = ts;
          }
        });
        examRec.weaknessIds = nextWeakIds;
      }

      state.exams[examKey] = examRec;
      recomputeLearnerTotals(state, gate);
      state.updatedAt = ts;
      await storage.saveLearnerRecord(state.uid, state);

      var snap = buildMasterySnapshot(state, gate);
      var tierAfter = snap.realGrant.tier;
      notify(snap);
      return {
        qualifying: true,
        examPerfectionRate: examRec.examPerfectionRate,
        examRecord: examRec,
        tierBefore: tierBefore,
        tierAfter: tierAfter,
        tierUp: tierAfter > tierBefore,
        tierDip: tierAfter < tierBefore,
        snapshot: snap
      };
    }

    async function submitRemedialStep(uid, weaknessId, stepResult) {
      var ts = nowFn();
      var state = await loadOrInit(uid);
      var w = state.weaknesses[weaknessId];
      if (!w) throw new Error('Không tìm thấy lỗ hổng cần khắc phục: ' + weaknessId);

      var tierBefore = gate.resolveGrant(state.accountPerfectionRate || 0).tier;
      var fp = String((stepResult && stepResult.fingerprint) || ('q_' + ts));
      var seen = Array.isArray(w.seenFingerprints) ? w.seenFingerprints : (w.seenFingerprints = []);
      var alreadySeen = seen.indexOf(fp) >= 0;

      var wasCleared = w.status === 'cleared';
      if (!alreadySeen && !wasCleared) {
        seen.push(fp);
        if (seen.length > 250) seen.splice(0, seen.length - 250);
        if (stepResult && stepResult.correct) {
          w.correctProgress = Math.min(REMEDIAL_REQUIRED_CORRECT, (Number(w.correctProgress) || 0) + 1);
          state.currentAccuracyStreak = (state.currentAccuracyStreak || 0) + 1;
          if (state.currentAccuracyStreak > (state.bestAccuracyStreak || 0)) {
            state.bestAccuracyStreak = state.currentAccuracyStreak;
          }
          if (w.correctProgress >= REMEDIAL_REQUIRED_CORRECT) {
            w.status = 'cleared';
            w.clearedAt = ts;
            state.drillsCleared = (state.drillsCleared || 0) + 1;
          }
        } else {
          state.currentAccuracyStreak = 0;
        }
        w.updatedAt = ts;
      }

      var examRec = state.exams[w.examKey] || null;
      recomputeLearnerTotals(state, gate);
      state.updatedAt = ts;
      await storage.saveLearnerRecord(state.uid, state);

      var snap = buildMasterySnapshot(state, gate);
      var tierAfter = snap.realGrant.tier;
      notify(snap);
      return {
        duplicate: alreadySeen,
        justCleared: !wasCleared && w.status === 'cleared',
        weakness: JSON.parse(JSON.stringify(w)),
        examRecord: examRec ? JSON.parse(JSON.stringify(examRec)) : null,
        tierBefore: tierBefore,
        tierAfter: tierAfter,
        tierUp: tierAfter > tierBefore,
        snapshot: snap
      };
    }

    async function getMasterySnapshot(learner) {
      var state = await loadOrInit(learner);
      recomputeLearnerTotals(state, gate);
      return buildMasterySnapshot(state, gate);
    }

    function subscribe(fn) {
      if (typeof fn !== 'function') return function () {};
      subscribers.push(fn);
      return function () { subscribers = subscribers.filter(function (x) { return x !== fn; }); };
    }

    return {
      gate: gate,
      recordExamAttempt: recordExamAttempt,
      submitRemedialStep: submitRemedialStep,
      getMasterySnapshot: getMasterySnapshot,
      subscribe: subscribe
    };
  }

  // =========================================================================
  // 3. LeaderboardModule (3 Competitive Tabs)
  // =========================================================================
  function createLeaderboardModule(opts) {
    opts = opts || {};
    var storage = opts.storage || createInMemoryProgressAdapter();
    var gate = opts.gate || createPrivilegeGate();

    async function queryBoard(query) {
      query = query || {};
      var tab = query.tab || 'perfection';
      var school = String(query.school || '').trim().toLowerCase();
      var cls = String(query.className || '').trim().toLowerCase();
      var limit = Math.max(1, Math.min(200, Number(query.limit) || 100));
      var viewerId = query.viewerId || null;

      var all = await storage.listAllLearnerRecords();
      all.forEach(function (r) { recomputeLearnerTotals(r, gate); });

      var examCatalogMap = {};
      all.forEach(function (r) {
        Object.keys(r.exams || {}).forEach(function (ek) {
          var ex = r.exams[ek];
          if (ex && ex.qualifying !== false && !examCatalogMap[ek]) {
            examCatalogMap[ek] = { examKey: ek, examName: ex.examName || ek };
          }
        });
      });
      var availableExams = Object.keys(examCatalogMap).map(function (k) { return examCatalogMap[k]; });
      var activeExamKey = query.examKey || (availableExams[0] && availableExams[0].examKey) || '';

      var filtered = all.filter(function (r) {
        if (school && String(r.school || '').toLowerCase() !== school) return false;
        if (cls && String(r.className || '').toLowerCase() !== cls) return false;
        return true;
      });

      var rows = [];
      if (tab === 'perfection') {
        rows = filtered
          .filter(function (r) {
            return (r.accountPerfectionRate > 0 || Object.keys(r.exams || {}).length > 0 || (r.qualifyingAttempts || 0) > 0 || r.uid === viewerId);
          })
          .map(function (r) {
            var g = gate.resolveGrant(r.accountPerfectionRate || 0);
            var examsLen = Math.max(Object.keys(r.exams || {}).length, Number(r.qualifyingAttempts) || 0);
            var perfCount = Object.keys(r.exams || {}).filter(function (k) { return r.exams[k].isPerfected; }).length;
            return {
              uid: r.uid,
              name: r.name || 'Học sinh',
              className: r.className || '',
              school: r.school || '',
              avatarUrl: r.avatarUrl || '',
              accountPerfectionRate: r.accountPerfectionRate || 0,
              perfectionScore: r.perfectionScore || 0,
              perfectedExamsCount: perfCount,
              qualifyingExamsCompleted: examsLen,
              remedialDrillsCleared: r.drillsCleared || 0,
              tier: g.tier,
              tierName: g.tierName,
              tierColor: g.color,
              hasLegendAura: g.hasLegendAura,
              updatedAt: r.updatedAt || 0
            };
          })
          .sort(function (a, b) {
            return (
              b.accountPerfectionRate - a.accountPerfectionRate ||
              b.perfectionScore - a.perfectionScore ||
              (a.updatedAt || 0) - (b.updatedAt || 0) ||
              a.name.localeCompare(b.name, 'vi')
            );
          });
      } else if (tab === 'activity') {
        rows = filtered
          .filter(function (r) {
            return ((r.qualifyingAttempts || Object.keys(r.exams || {}).length || r.drillsCleared) > 0 || r.uid === viewerId);
          })
          .map(function (r) {
            var g = gate.resolveGrant(r.accountPerfectionRate || 0);
            var examsDone = Math.max(Number(r.qualifyingAttempts) || 0, Object.keys(r.exams || {}).length);
            var drills = Number(r.drillsCleared) || 0;
            return {
              uid: r.uid,
              name: r.name || 'Học sinh',
              className: r.className || '',
              school: r.school || '',
              avatarUrl: r.avatarUrl || '',
              qualifyingExamsCompleted: examsDone,
              remedialDrillsCleared: drills,
              activityIndex: drills * 2 + examsDone,
              accountPerfectionRate: r.accountPerfectionRate || 0,
              bestAccuracyStreak: r.bestAccuracyStreak || 0,
              tier: g.tier,
              tierName: g.tierName,
              tierColor: g.color,
              hasLegendAura: g.hasLegendAura
            };
          })
          .sort(function (a, b) {
            return (
              b.activityIndex - a.activityIndex ||
              b.remedialDrillsCleared - a.remedialDrillsCleared ||
              b.qualifyingExamsCompleted - a.qualifyingExamsCompleted ||
              b.accountPerfectionRate - a.accountPerfectionRate ||
              a.name.localeCompare(b.name, 'vi')
            );
          });
      } else {
        rows = filtered
          .filter(function (r) { return activeExamKey && r.exams && r.exams[activeExamKey]; })
          .map(function (r) {
            var ex = r.exams[activeExamKey];
            var g = gate.resolveGrant(r.accountPerfectionRate || 0);
            return {
              uid: r.uid,
              name: r.name || 'Học sinh',
              className: r.className || '',
              school: r.school || '',
              avatarUrl: r.avatarUrl || '',
              examKey: activeExamKey,
              examName: ex.examName,
              bestScore10: ex.bestScore10 || 0,
              fastestDurationSec: ex.fastestDurationSec || 0,
              examPerfectionRate: ex.examPerfectionRate || 0,
              isPerfected: !!ex.isPerfected,
              tier: g.tier,
              tierName: g.tierName,
              tierColor: g.color,
              hasLegendAura: g.hasLegendAura
            };
          })
          .sort(function (a, b) {
            return (
              b.bestScore10 - a.bestScore10 ||
              a.fastestDurationSec - b.fastestDurationSec ||
              b.examPerfectionRate - a.examPerfectionRate ||
              a.name.localeCompare(b.name, 'vi')
            );
          });
      }

      rows.forEach(function (row, idx) { row.rank = idx + 1; });

      var viewerRecord = viewerId ? all.find(function (r) { return r.uid === viewerId; }) : null;
      var viewerGrant = gate.getEffectiveGrant(viewerRecord ? viewerRecord.accountPerfectionRate : 0);
      var viewerRow = viewerId ? rows.find(function (r) { return r.uid === viewerId; }) || null : null;

      return {
        tab: tab,
        activeExamKey: activeExamKey,
        availableExams: availableExams,
        rows: rows.slice(0, limit),
        totalCount: rows.length,
        viewerRow: viewerRow,
        viewerProgress: viewerGrant
      };
    }

    return { queryBoard: queryBoard };
  }

  // =========================================================================
  // 4. RealmMapCodec & RealmMapRepositoryModule
  // =========================================================================
  function crc32(str) {
    var crc = -1;
    for (var i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i);
      for (var j = 0; j < 8; j++) crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
    }
    return (crc ^ -1) >>> 0;
  }

  function sanitizePlainText(text, maxLen) {
    return String(text || '')
      .replace(/<[^>]*>/g, '')
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen || 140);
  }

  function utf8ToBase64Url(str) {
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(str, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    var bytes = new TextEncoder().encode(str);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function base64UrlToUtf8(b64url) {
    var b64 = String(b64url || '').replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    if (typeof Buffer !== 'undefined') return Buffer.from(b64, 'base64').toString('utf8');
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function encodeMapSnapshot(snapshot) {
    snapshot = snapshot || {};
    var palette = [];
    var palIdx = {};
    var packedBlocks = [];
    (snapshot.blocks || []).slice(0, 24000).forEach(function (b) {
      var x = Math.max(0, Math.min(63, Math.floor(Number(b[0]) || 0)));
      var y = Math.max(0, Math.min(47, Math.floor(Number(b[1]) || 0)));
      var z = Math.max(0, Math.min(63, Math.floor(Number(b[2]) || 0)));
      var name = sanitizePlainText(b[3] || 'air', 40) || 'air';
      if (palIdx[name] === undefined) {
        palIdx[name] = palette.length;
        palette.push(name);
      }
      var coord = x + z * 64 + y * 4096;
      packedBlocks.push([coord, palIdx[name]]);
    });
    packedBlocks.sort(function (a, b) { return a[0] - b[0]; });

    var rle = [];
    for (var i = 0; i < packedBlocks.length; i++) {
      var cur = packedBlocks[i];
      var run = 1;
      while (
        i + 1 < packedBlocks.length &&
        packedBlocks[i + 1][1] === cur[1] &&
        packedBlocks[i + 1][0] === cur[0] + run &&
        run < 256
      ) {
        run++;
        i++;
      }
      rle.push(run > 1 ? [cur[0], cur[1], run] : [cur[0], cur[1]]);
    }

    var signposts = (snapshot.signposts || []).slice(0, 32).map(function (s) {
      return {
        x: Math.max(0, Math.min(63, Math.floor(Number(s.x) || 32))),
        y: Math.max(1, Math.min(47, Math.floor(Number(s.y) || 6))),
        z: Math.max(0, Math.min(63, Math.floor(Number(s.z) || 32))),
        text: sanitizePlainText(s.text, 140)
      };
    });

    var portals = (snapshot.portals || []).slice(0, 16).map(function (p) {
      return {
        x: Math.max(0, Math.min(63, Math.floor(Number(p.x) || 32))),
        y: Math.max(1, Math.min(47, Math.floor(Number(p.y) || 6))),
        z: Math.max(0, Math.min(63, Math.floor(Number(p.z) || 32))),
        targetX: Math.max(0, Math.min(63, Math.floor(Number(p.targetX) || 32))),
        targetY: Math.max(1, Math.min(47, Math.floor(Number(p.targetY) || 6))),
        targetZ: Math.max(0, Math.min(63, Math.floor(Number(p.targetZ) || 32))),
        label: sanitizePlainText(p.label || 'Cổng Dịch Chuyển', 60)
      };
    });

    var payloadObj = {
      v: 1,
      t: sanitizePlainText(snapshot.title || 'Thế Giới Minecraft Toán Học', 60),
      d: sanitizePlainText(snapshot.desc || '', 160),
      th: sanitizePlainText(snapshot.theme || 'overworld', 24),
      s: Number(snapshot.seed) || 42,
      p: palette,
      b: rle,
      sp: signposts,
      pt: portals
    };
    var json = JSON.stringify(payloadObj);
    var sum = crc32(json).toString(36);
    return 'MTRM1.' + sum + '.' + utf8ToBase64Url(json);
  }

  function decodeMapSnapshot(code) {
    var raw = String(code || '').trim();
    var m = /^MTRM1\.([a-z0-9]+)\.([A-Za-z0-9_-]+)$/.exec(raw);
    if (!m) throw new Error('Mã bản đồ không đúng định dạng MTRM1.');
    var expectedCrc = m[1];
    var json = base64UrlToUtf8(m[2]);
    var actualCrc = crc32(json).toString(36);
    if (actualCrc !== expectedCrc) throw new Error('Mã bản đồ bị hỏng hoặc sai mã kiểm tra CRC.');
    var obj = JSON.parse(json);
    if (!obj || obj.v !== 1 || !Array.isArray(obj.p) || !Array.isArray(obj.b)) {
      throw new Error('Phiên bản bản đồ không tương thích.');
    }
    var blocks = [];
    obj.b.forEach(function (entry) {
      var start = Number(entry[0]) || 0;
      var pal = obj.p[Number(entry[1]) || 0] || 'stone';
      var run = Number(entry[2]) || 1;
      for (var k = 0; k < run; k++) {
        var c = start + k;
        var x = c % 64;
        var z = Math.floor(c / 64) % 64;
        var y = Math.floor(c / 4096);
        blocks.push([x, y, z, pal]);
      }
    });
    return {
      version: 1,
      title: sanitizePlainText(obj.t, 60),
      desc: sanitizePlainText(obj.d, 160),
      theme: obj.th || 'overworld',
      seed: Number(obj.s) || 42,
      blocks: blocks,
      signposts: Array.isArray(obj.sp) ? obj.sp : [],
      portals: Array.isArray(obj.pt) ? obj.pt : []
    };
  }

  function buildShowcaseMaps() {
    var b1 = [];
    for (var x = 26; x <= 38; x++) {
      for (var z = 26; z <= 38; z++) {
        b1.push([x, 6, z, (x + z) % 2 === 0 ? 'stone_bricks' : 'quartz_bricks']);
        if ((x === 26 || x === 38) && (z === 26 || z === 38)) {
          for (var y = 7; y <= 12; y++) b1.push([x, y, z, 'quartz_pillar']);
          b1.push([x, 13, z, 'glowstone']);
        }
      }
    }
    b1.push([32, 7, 32, 'bookshelf']);
    b1.push([33, 7, 32, 'crafting_table']);

    var b2 = [];
    for (var t = 0; t < 14; t++) {
      var sx = 32 + Math.round(Math.cos(t * 0.55) * 4);
      var sz = 32 + Math.round(Math.sin(t * 0.55) * 4);
      b2.push([sx, 6 + t, sz, 'end_stone_bricks']);
      if (t % 3 === 0) b2.push([sx, 7 + t, sz, 'torch']);
    }
    for (var px = 29; px <= 35; px++) {
      for (var pz = 29; pz <= 35; pz++) b2.push([px, 19, pz, 'glass']);
    }
    b2.push([32, 20, 32, 'amethyst_block']);

    var b3 = [];
    for (var i = -6; i <= 6; i++) {
      b3.push([32 + i, 7, 32, 'emerald_block']);
      b3.push([32, 7, 32 + i, 'diamond_block']);
      if (i >= 0) b3.push([32, 7 + i, 32, 'gold_block']);
    }

    var rawList = [
      {
        mapId: 'showcase_geometry_library',
        ownerId: 'showcase_curator',
        ownerName: 'Thư Viện Mẫu MathTutor',
        isShowcase: true,
        title: 'Thư Viện Hình Học Cổ Đại',
        desc: 'Đền thờ gạch đá và cột thạch anh đối xứng tâm với kệ sách Toán học.',
        theme: 'overworld',
        seed: 101,
        likes: 12,
        blocks: b1,
        signposts: [{ x: 32, y: 7, z: 27, text: 'Thư Viện Hình Học Cổ — Mở khóa Tham quan từ 40% Tỷ lệ Hoàn hảo!' }],
        portals: []
      },
      {
        mapId: 'showcase_calculus_observatory',
        ownerId: 'showcase_curator',
        ownerName: 'Thư Viện Mẫu MathTutor',
        isShowcase: true,
        title: 'Đài Thiên Văn Đạo Hàm',
        desc: 'Tháp gạch End xoắn ốc vươn lên tầng mây với sàn kính quan sát.',
        theme: 'overworld',
        seed: 202,
        likes: 18,
        blocks: b2,
        signposts: [{ x: 32, y: 7, z: 29, text: 'Đài Thiên Văn Đạo Hàm — Đỉnh kính tầng 19!' }],
        portals: [{ x: 32, y: 7, z: 30, targetX: 32, targetY: 20, targetZ: 30, label: 'Lên Đài Kính' }]
      },
      {
        mapId: 'showcase_oxyz_crystal',
        ownerId: 'showcase_curator',
        ownerName: 'Thư Viện Mẫu MathTutor',
        isShowcase: true,
        title: 'Hệ Trục Không Gian Oxyz',
        desc: 'Mô hình ba trục tọa độ Ox, Oy, Oz từ khối Ngọc lục bảo, Kim cương và Vàng.',
        theme: 'overworld',
        seed: 303,
        likes: 25,
        blocks: b3,
        signposts: [{ x: 32, y: 8, z: 33, text: 'Gốc tọa độ O(32, 7, 32) trong không gian ba chiều Oxyz.' }],
        portals: []
      }
    ];

    return rawList.map(function (m) {
      return {
        mapId: m.mapId,
        ownerId: m.ownerId,
        ownerName: m.ownerName,
        isShowcase: true,
        title: m.title,
        desc: m.desc,
        theme: m.theme,
        seed: m.seed,
        likes: m.likes,
        snapshotCode: encodeMapSnapshot(m),
        updatedAt: 1700000000000
      };
    });
  }

  var SHOWCASE_MAPS = buildShowcaseMaps();

  function createInMemoryRealmAdapter() {
    var published = new Map();
    var likes = new Map();
    var monuments = new Map();
    SHOWCASE_MAPS.forEach(function (m) { published.set(m.mapId, JSON.parse(JSON.stringify(m))); });

    return {
      kind: 'memory',
      async listPublishedMaps() {
        return Array.from(published.values()).map(function (m) { return JSON.parse(JSON.stringify(m)); });
      },
      async upsertPublishedMap(mapDoc) {
        var copy = JSON.parse(JSON.stringify(mapDoc));
        published.set(copy.mapId, copy);
        return copy;
      },
      async toggleLike(uid, mapId) {
        var m = published.get(mapId);
        if (!m) throw new Error('Không tìm thấy bản đồ: ' + mapId);
        var key = mapId + '::' + uid;
        var liked;
        if (likes.has(key)) {
          likes.delete(key);
          m.likes = Math.max(0, (Number(m.likes) || 0) - 1);
          liked = false;
        } else {
          likes.set(key, true);
          m.likes = (Number(m.likes) || 0) + 1;
          liked = true;
        }
        return { liked: liked, likes: m.likes };
      },
      async hasLiked(uid, mapId) { return likes.has(mapId + '::' + uid); },
      async upsertMonument(monumentDoc) {
        var copy = JSON.parse(JSON.stringify(monumentDoc));
        monuments.set(copy.ownerId, copy);
        return copy;
      },
      async listMonuments() {
        return Array.from(monuments.values()).map(function (m) { return JSON.parse(JSON.stringify(m)); });
      }
    };
  }

  function createRealmMapRepository(opts) {
    opts = opts || {};
    var storage = opts.storage || createInMemoryRealmAdapter();
    var gate = opts.gate || createPrivilegeGate();

    async function listVisitableMaps(viewerId) {
      var list = await storage.listPublishedMaps();
      var byId = {};
      list.forEach(function (m) { byId[m.mapId] = m; });
      SHOWCASE_MAPS.forEach(function (sm) {
        if (!byId[sm.mapId]) byId[sm.mapId] = JSON.parse(JSON.stringify(sm));
      });
      var merged = Object.keys(byId).map(function (k) { return byId[k]; });
      merged.sort(function (a, b) {
        return (a.isShowcase === b.isShowcase ? 0 : a.isShowcase ? 1 : -1) || (b.likes || 0) - (a.likes || 0) || (b.updatedAt || 0) - (a.updatedAt || 0);
      });
      if (viewerId && storage.hasLiked) {
        for (var i = 0; i < merged.length; i++) {
          merged[i].viewerLiked = await storage.hasLiked(viewerId, merged[i].mapId);
        }
      }
      return merged;
    }

    async function publishMap(ownerId, payload, grant) {
      var g = grant || gate.resolveGrant(0);
      if (!g.canPublishMap) {
        throw new Error('Cần đạt Bậc 3 (60% Tỷ lệ Hoàn hảo) trở lên để xuất bản bản đồ lên cộng đồng Firebase.');
      }
      var decoded = decodeMapSnapshot(payload.snapshotCode);
      var doc = {
        mapId: payload.mapId || ('map_' + ownerId),
        ownerId: ownerId,
        ownerName: sanitizePlainText(payload.ownerName || 'Kiến Trúc Sư', 60),
        isShowcase: false,
        title: sanitizePlainText(payload.title || decoded.title || 'Thế Giới Cõi Tri Thức', 60),
        desc: sanitizePlainText(payload.desc || decoded.desc || '', 160),
        theme: decoded.theme || 'overworld',
        seed: decoded.seed || 42,
        likes: Number(payload.likes) || 0,
        snapshotCode: payload.snapshotCode,
        updatedAt: Date.now()
      };
      return storage.upsertPublishedMap(doc);
    }

    async function toggleMapLike(viewerId, mapId, grant) {
      var g = grant || gate.resolveGrant(0);
      if (!g.canLikeMaps) {
        throw new Error('Cần đạt Bậc 2 (40% Tỷ lệ Hoàn hảo) trở lên để thích bản đồ.');
      }
      return storage.toggleLike(viewerId, mapId);
    }

    async function placeHallOfFameMonument(ownerId, spec, grant) {
      var g = grant || gate.resolveGrant(0);
      if (!g.canPlaceHallOfFameMonument) {
        throw new Error('Chỉ Huyền Thoại Tuyệt Đối đạt 100% Tỷ lệ Hoàn hảo mới được dựng Đài Danh Vọng.');
      }
      var doc = {
        ownerId: ownerId,
        ownerName: sanitizePlainText(spec.ownerName || 'Huyền Thoại Toán Học', 60),
        school: sanitizePlainText(spec.school || '', 80),
        inscription: sanitizePlainText(spec.inscription || 'Chinh phục 100% Cõi Tri Thức', 120),
        style: sanitizePlainText(spec.style || 'crystal_obelisk', 32),
        placedAt: Date.now()
      };
      return storage.upsertMonument(doc);
    }

    async function listHallOfFameMonuments() {
      return storage.listMonuments();
    }

    return {
      SHOWCASE_MAPS: SHOWCASE_MAPS,
      listVisitableMaps: listVisitableMaps,
      publishMap: publishMap,
      toggleMapLike: toggleMapLike,
      placeHallOfFameMonument: placeHallOfFameMonument,
      listHallOfFameMonuments: listHallOfFameMonuments
    };
  }

  return {
    CAMPAIGN_EXAM_BASELINE: CAMPAIGN_EXAM_BASELINE,
    REMEDIAL_REQUIRED_CORRECT: REMEDIAL_REQUIRED_CORRECT,
    WORLD_GRID_SIZE: WORLD_GRID_SIZE,
    TIERS: TIERS,
    SHOWCASE_MAPS: SHOWCASE_MAPS,
    clampPct: clampPct,
    round1: round1,
    plotBoundsForSize: plotBoundsForSize,
    sanitizePlainText: sanitizePlainText,
    encodeMapSnapshot: encodeMapSnapshot,
    decodeMapSnapshot: decodeMapSnapshot,
    mergeFirebaseLeaderboardDocs: mergeFirebaseLeaderboardDocs,
    createPrivilegeGate: createPrivilegeGate,
    createInMemoryProgressAdapter: createInMemoryProgressAdapter,
    createPerfectionEngine: createPerfectionEngine,
    createLeaderboardModule: createLeaderboardModule,
    createInMemoryRealmAdapter: createInMemoryRealmAdapter,
    createRealmMapRepository: createRealmMapRepository
  };
});
