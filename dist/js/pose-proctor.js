/**
 * MTPose — nhận diện tư thế bằng camera NGAY TRONG TRÌNH DUYỆT, hỗ trợ giám sát thi.
 * Port từ repo alert2.0 (pose_engine.py: analyze_person_pose) — cùng ngưỡng, cùng 3 luật:
 *   quay ra sau | liếc sang nhìn bài | cúi xuống.
 *
 * Khác bản Python (có chủ ý, theo nguyên tắc của MathTutor):
 *  - Hình ảnh KHÔNG rời khỏi máy học sinh, KHÔNG ghi hình, KHÔNG chụp ảnh minh chứng.
 *    Chỉ ghi tên sự kiện + thời điểm + thời lượng vào nhật ký thi (cùng chuỗi băm với các sự kiện khác).
 *  - Chỉ báo khi tình trạng KÉO DÀI ≥ sustainMs (bản Python báo từng khung hình) và có thời gian nghỉ (cooldown)
 *    giữa hai lần báo cùng loại → bớt báo nhầm do cử động thoáng qua.
 *  - Mọi sự kiện có mức "notice" (không tính vào số cảnh báo của quy chế). Không kết luận gian lận.
 *  - Chạy bằng CPU (WASM), không cần GPU; chạy ~4 khung/giây.
 *
 * Phần thuần logic (analyze, createTracker) không đụng DOM nên kiểm thử được bằng Node: tests/pose-proctor.js
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.MTPose = factory(root);
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  var CFG = {
    kptConf: 0.4,        // = KPT_CONF_THRESH (config.py)
    glanceFace: 0.12,    // face_span > 0.12 * body_w
    glanceNose: 0.12,    // nose_offset > 0.12 * body_w
    bowRatio: 0.10,      // nose_y > shoulder_mid_y + 0.10 * body_h
    sampleMs: 250,       // ~4 khung/giây
    sustainMs: 1500,     // phải kéo dài ít nhất ngần này mới báo
    cooldownMs: 8000,    // = ALERT_COOLDOWN_SECONDS (config.py)
    maxPeople: 2,        // bản gốc: 8 (lớp học). Một học sinh/một camera → 2 là đủ để vẫn thấy người thứ hai
    version: '0.10.21',  // phiên bản @mediapipe/tasks-vision (ghim cố định; đổi được bằng MT_CONFIG.poseVersion)
    model: 'vendor/mediapipe/pose_landmarker_lite.task'
  };

  // Nhãn của bản Python → loại sự kiện trong nhật ký thi
  var REASON_TO_EVENT = {
    'quay ra sau': 'pose_turn_back',
    'liếc sang nhìn bài': 'pose_glance',
    'cúi xuống': 'pose_bow'
  };
  var EVENT_TYPES = ['pose_turn_back', 'pose_glance', 'pose_bow'];

  // ---------------------------------------------------------------- LUẬT (port 1-1 từ pose_engine.py)
  /**
   * @param landmarks mảng 33 điểm {x,y,visibility} CHUẨN HÓA 0..1 (đầu ra của MediaPipe)
   * @param w,h kích thước khung hình (px) — bản Python tính theo px nên giữ y như vậy để cùng kết quả
   * @returns {reasons:[...], score:n}  (nhãn tiếng Việt như bản gốc)
   */
  function analyze(landmarks, w, h) {
    var kp = [], xs = [], ys = [], i;
    for (i = 0; i < 33; i++) {
      var lm = landmarks && landmarks[i];
      if (!lm) { kp.push({ x: 0, y: 0, c: 0 }); continue; }
      var x = lm.x * w, y = lm.y * h, c = lm.visibility === undefined ? 0 : lm.visibility;
      kp.push({ x: x, y: y, c: c });
      if (c > CFG.kptConf) { xs.push(x); ys.push(y); }
    }
    var bbox = xs.length ? [Math.trunc(Math.min.apply(null, xs)), Math.trunc(Math.min.apply(null, ys)), Math.trunc(Math.max.apply(null, xs)), Math.trunc(Math.max.apply(null, ys))] : [0, 0, 0, 0];
    function pt(idx) { var k = kp[idx]; return k.c <= CFG.kptConf ? null : [k.x, k.y]; }
    var nose = pt(0), leftEar = pt(8), rightEar = pt(7), ls = pt(11), rs = pt(12);
    // Không thấy rõ cả hai vai → không đủ dữ liệu để suy luận
    if (!(ls && rs)) return { reasons: [], score: 0 };
    var bodyW = Math.max(1, bbox[2] - bbox[0]), bodyH = Math.max(1, bbox[3] - bbox[1]);
    var midX = (ls[0] + rs[0]) / 2, midY = (ls[1] + rs[1]) / 2;
    var reasons = [];
    // Thấy vai nhưng không thấy mũi lẫn hai tai → mặt không hướng về camera
    if (!nose && !leftEar && !rightEar) return { reasons: ['quay ra sau'], score: 1 };
    if (nose && leftEar && rightEar) {
      var span = Math.abs(leftEar[0] - rightEar[0]), off = Math.abs(nose[0] - midX);
      if (span > CFG.glanceFace * bodyW && off > CFG.glanceNose * bodyW) reasons.push('liếc sang nhìn bài');
    }
    if (nose && nose[1] > midY + CFG.bowRatio * bodyH) reasons.push('cúi xuống');
    return { reasons: reasons, score: reasons.length };
  }

  /** Gộp kết quả của mọi người trong khung (bản Python phân tích từng người). */
  function analyzeFrame(people, w, h) {
    var set = {}, list = [];
    (people || []).forEach(function (p) { analyze(p, w, h).reasons.forEach(function (r) { if (!set[r]) { set[r] = 1; list.push(r); } }); });
    return list;
  }

  // ---------------------------------------------------------------- BỘ LỌC THEO THỜI GIAN
  /**
   * Nhận từng mẫu (reasons đang đúng tại thời điểm now) → trả về các sự kiện cần ghi.
   * Một lý do phải đúng liên tục ≥ sustainMs; sau khi báo, im lặng cooldownMs rồi mới báo lại.
   * Mẫu không có lý do nào → xóa bộ đếm (đứt quãng thì tính lại từ đầu).
   */
  function createTracker(opts) {
    opts = opts || {};
    var sustain = opts.sustainMs != null ? opts.sustainMs : CFG.sustainMs, cool = opts.cooldownMs != null ? opts.cooldownMs : CFG.cooldownMs;
    var since = {}, last = {};
    return {
      push: function (reasons, now) {
        var out = [];
        Object.keys(since).forEach(function (r) { if (reasons.indexOf(r) < 0) delete since[r]; });
        reasons.forEach(function (r) {
          if (since[r] === undefined) since[r] = now;
          var dur = now - since[r];
          if (dur >= sustain && (last[r] === undefined || now - last[r] >= cool)) {
            last[r] = now;
            out.push({ type: REASON_TO_EVENT[r] || 'pose_glance', reason: r, durationMs: Math.round(dur) });
          }
        });
        return out;
      },
      reset: function () { since = {}; last = {}; }
    };
  }

  // ---------------------------------------------------------------- CAMERA + MODEL (chỉ chạy trong trình duyệt)
  function conf() { return (root && root.MT_CONFIG) || {}; }
  function abs(u) { try { return new URL(u, document.baseURI).href; } catch (_) { return u; } }
  function supported() {
    return typeof navigator !== 'undefined' && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && (typeof isSecureContext === 'undefined' || !!root.isSecureContext);
  }

  var libPromise = null;
  /** Tải thư viện MediaPipe: ưu tiên bản tự lưu (vendor/mediapipe), sau đó CDN jsDelivr (phiên bản ghim). */
  function loadLib() {
    if (libPromise) return libPromise;
    var c = conf(), ver = c.poseVersion || CFG.version, bases = [];
    if (c.poseLibBase) bases.push(c.poseLibBase);
    bases.push('vendor/mediapipe');
    bases.push('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + ver);
    libPromise = (function next(i, lastErr) {
      if (i >= bases.length) return Promise.reject(lastErr || new Error('Không tải được thư viện nhận diện tư thế'));
      var base = abs(bases[i]).replace(/\/$/, '');
      return import(base + '/vision_bundle.mjs').then(function (m) {
        return m.FilesetResolver.forVisionTasks(base + '/wasm').then(function (fileset) { return { m: m, fileset: fileset }; });
      }).catch(function (e) { return next(i + 1, e); });
    })(0).catch(function (e) { libPromise = null; throw e; });
    return libPromise;
  }

  function createLandmarker(numPoses) {
    return loadLib().then(function (L) {
      return L.m.PoseLandmarker.createFromOptions(L.fileset, {
        baseOptions: { modelAssetPath: abs(conf().poseModel || CFG.model), delegate: 'CPU' },
        runningMode: 'VIDEO', numPoses: numPoses || CFG.maxPeople,
        minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5
      });
    });
  }

  /**
   * Bộ giám sát. cb.onEvent(type, meta) — sự kiện cần ghi; cb.onStatus(state, info) — 'loading'|'running'|'stopped'|'error'.
   * start() PHẢI gọi trong thao tác bấm của người dùng (Safari/iOS). Trả về Promise<{ok, reason?}>.
   */
  function createMonitor(cb) {
    cb = cb || {};
    var stream = null, video = null, landmarker = null, timer = null, running = false, tracker = createTracker(), lastTime = -1;
    function status(s, info) { try { if (cb.onStatus) cb.onStatus(s, info || {}); } catch (_) {} }
    function emit(t, m) { try { if (cb.onEvent) cb.onEvent(t, m || {}); } catch (_) {} }

    function loop() {
      if (!running) return;
      var next = function () { if (running) timer = setTimeout(loop, CFG.sampleMs); };
      if (document.hidden || !video || video.readyState < 2 || video.currentTime === lastTime) return next();
      lastTime = video.currentTime;
      try {
        var res = landmarker.detectForVideo(video, performance.now());
        var w = video.videoWidth || 640, h = video.videoHeight || 480;
        var reasons = analyzeFrame(res && res.landmarks, w, h);
        if (cb.onFrame) { try { cb.onFrame(reasons, (res && res.landmarks || []).length); } catch (_) {} }
        tracker.push(reasons, Date.now()).forEach(function (e) { emit(e.type, { reason: e.reason, ms: e.durationMs, people: (res.landmarks || []).length }); });
      } catch (e) {
        status('error', { message: String(e && e.message || e) }); stop('error'); return;
      }
      next();
    }

    function stop(why) {
      var was = running || !!stream;
      running = false; if (timer) { clearTimeout(timer); timer = null; }
      if (stream) { stream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} }); stream = null; }
      if (video) { try { video.srcObject = null; } catch (_) {} }
      if (landmarker) { try { landmarker.close(); } catch (_) {} landmarker = null; }
      tracker.reset();
      if (was) status('stopped', { why: why || 'user' });
    }

    function start(videoEl) {
      if (!supported()) return Promise.resolve({ ok: false, reason: 'unsupported' });
      video = videoEl; status('loading');
      var camP = navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      return camP.then(function (s) {
        stream = s; video.srcObject = s; video.muted = true; video.setAttribute('playsinline', '');
        s.getVideoTracks().forEach(function (t) { t.addEventListener('ended', function () { if (running) { stop('track_ended'); emit('camera_stop', { why: 'track_ended' }); } }); });
        return video.play().catch(function () {});
      }, function (e) {
        status('error', { message: e && e.name }); return Promise.reject({ stage: 'camera', error: e });
      }).then(function () {
        return createLandmarker().then(function (lm) { return lm; }, function (e) { return Promise.reject({ stage: 'model', error: e }); });
      }).then(function (lm) {
        if (!stream) { try { lm.close(); } catch (_) {} return { ok: false, reason: 'stopped' }; } // người dùng tắt trong lúc đang tải model
        landmarker = lm; running = true; lastTime = -1; status('running'); loop(); return { ok: true };
      }).catch(function (x) {
        var stage = x && x.stage || 'camera', name = x && x.error && x.error.name || '';
        stop('error'); status('error', { stage: stage, name: name });
        return { ok: false, reason: stage === 'camera' && (name === 'NotAllowedError' || name === 'SecurityError') ? 'denied' : stage === 'camera' ? 'camera' : 'model', name: name };
      });
    }
    return { start: start, stop: stop, isRunning: function () { return running; } };
  }

  return { CFG: CFG, EVENT_TYPES: EVENT_TYPES, REASON_TO_EVENT: REASON_TO_EVENT, analyze: analyze, analyzeFrame: analyzeFrame, createTracker: createTracker, createMonitor: createMonitor, supported: supported, loadLib: loadLib, createLandmarker: createLandmarker };
});
