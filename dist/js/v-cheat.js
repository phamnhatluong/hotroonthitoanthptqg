/*
 * Công cụ "Phát hiện gian lận thi cử" (trang #/cheat trong mục Công cụ) — dùng bộ nhận diện tư thế của alert2.0 đã port sang trình duyệt.
 *  - Camera trực tiếp: nhận ra học sinh quay qua quay lại / liếc sang bên / cúi thấp khỏi bàn / quay ra sau (js/pose-proctor.js).
 *  - Video quay sẵn: tua qua video và liệt kê các mốc nghi vấn (js/video-analysis.js).
 * Mọi thứ chạy trên máy người dùng: không ghi hình, không tải video/hình lên đâu. Kết quả chỉ là DẤU HIỆU NGHI VẤN để giáo viên xem lại.
 * Chức năng giám sát khi làm bài thi (js/v-ext.js, cổng quy chế) giữ nguyên, không bị công cụ này thay đổi.
 */
(function () {
  'use strict';
  var h = App.h;
  var LABEL = { 'quay ra sau': 'Quay ra sau / không thấy mặt', 'liếc sang nhìn bài': 'Quay/liếc sang bên', 'cúi xuống': 'Cúi thấp khỏi bàn' };

  function dl(fn, mime, text) { var a = h('a', { href: URL.createObjectURL(new Blob([text], { type: mime })), download: fn }); document.body.appendChild(a); a.click(); a.remove(); }

  function cloudOn() { return !!(window.MTCloud && MTCloud.state.user && MTCloud.firebaseReady()); }
  function imgOn() { return cloudOn() && MTCloud.cloudinaryReady(); }
  function snapFromVideo(video, w) {
    return new Promise(function (resolve) {
      try {
        var vw = video.videoWidth || 640, vh = video.videoHeight || 480, tw = Math.min(w || 480, vw), c = document.createElement('canvas'); c.width = tw; c.height = Math.round(tw * vh / vw);
        c.getContext('2d').drawImage(video, 0, 0, c.width, c.height); var url = c.toDataURL('image/jpeg', 0.7);
        c.toBlob(function (b) { resolve(b ? { blob: b, url: url } : null); }, 'image/jpeg', 0.7);
      } catch (_) { resolve(null); }
    });
  }
  function dataUrlToBlob(u) { return fetch(u).then(function (r) { return r.blob(); }); }

  // ============================================================ VIDEO QUAY SẴN
  function videoPanel(withBar) {
      // Phân tích video đã quay sẵn NGAY TRONG TRÌNH DUYỆT (js/video-analysis.js). Video không được tải lên đâu cả.
      var root = h('div', { class: 'col' }), ctl = null, last = null, name = '';
      var url = (window.MT_CONFIG && window.MT_CONFIG.alertUrl || '').trim();
      var file = h('input', { type: 'file', accept: 'video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v', 'aria-label': 'Chọn video cần phân tích' });
      var go = h('button', { class: 'btn pri', type: 'button' }, 'Phân tích');
      var stop = h('button', { class: 'btn', type: 'button' }, 'Dừng'); stop.disabled = true;
      var bar = h('progress', { max: 1, value: 0, style: { width: '100%', display: 'none' } });
      var msg = h('div', { class: 'small muted', role: 'status' });
      var out = h('div', { class: 'col' });
      function save(fn, mime, text) { var a = h('a', { href: URL.createObjectURL(new Blob([text], { type: mime })), download: fn }); document.body.appendChild(a); a.click(); a.remove(); }
      function show(rep) {
        out.innerHTML = ''; last = rep;
        var stat = function (k, v) { return h('div', { class: 'card', style: { padding: '10px 12px', flex: '1 1 120px' } }, h('div', { class: 'small muted' }, k), h('b', null, String(v))); };
        out.appendChild(h('div', { class: 'row', style: { gap: '8px' } }, stat('Thời lượng', rep.duration_timecode), stat('Mốc nghi vấn', rep.total_alerts), stat('Mốc / phút', rep.alerts_per_minute), stat('Khung đã xét', rep.analyzed_frames)));
        var rc = Object.keys(rep.reason_counts).map(function (k) { return k + ': ' + rep.reason_counts[k]; }).join(' · ');
        if (!rep.events.length) { out.appendChild(h('div', { class: 'card' }, 'Không thấy dấu hiệu nào theo các luật hiện tại (quay ra sau, liếc sang bên, cúi thấp). Điều này không có nghĩa là không có vấn đề — nhận diện chỉ dựa trên vị trí đầu/vai.')); return; }
        out.appendChild(h('div', { class: 'small' }, 'Theo dấu hiệu — ' + rc));
        var rows = rep.events.map(function (e) {
          var img = e.thumb ? h('img', { src: e.thumb, alt: 'Ảnh tại ' + e.timecode, loading: 'lazy', style: { width: '120px', borderRadius: '8px', cursor: 'zoom-in', display: 'block' }, onclick: function (ev) { var t = ev.currentTarget; t.style.width = t.style.width === '120px' ? '100%' : '120px'; } }) : h('span', { class: 'muted small' }, '—');
          return h('tr', null, h('td', null, e.timecode), h('td', null, 'Người ' + (e.person_index + 1)), h('td', null, e.reasons.join(', ')), h('td', null, img));
        });
        out.appendChild(h('div', { class: 'tbl-wrap' }, h('table', { class: 't' }, h('thead', null, h('tr', null, h('th', null, 'Mốc'), h('th', null, 'Ai'), h('th', null, 'Dấu hiệu'), h('th', null, 'Ảnh (chỉ trên máy này)'))), h('tbody', null, rows))));
        out.appendChild(h('div', { class: 'row' },
          h('button', { class: 'btn sm', type: 'button', onclick: function () { save('bao-cao-video.csv', 'text/csv;charset=utf-8', MTVideo.toCsv(rep, name)); } }, 'Tải CSV'),
          h('button', { class: 'btn sm', type: 'button', onclick: function () { save('bao-cao-video.json', 'application/json', MTVideo.toJson(rep, name)); } }, 'Tải JSON'),
          h('span', { class: 'small muted' }, 'Báo cáo tải về không kèm ảnh.')));
        out.appendChild(cloudRow(rep));
      }
      go.addEventListener('click', function () {
        var f = file.files && file.files[0]; if (!f) { App.toast('Hãy chọn một tệp video trước.', 'err'); return; }
        if (!window.MTVideo) { App.toast('Chưa nạp được bộ phân tích video.', 'err'); return; }
        name = f.name; out.innerHTML = ''; ctl = new AbortController(); go.disabled = true; stop.disabled = false; bar.style.display = 'block'; bar.value = 0; msg.textContent = 'Đang tải bộ nhận diện…';
        MTVideo.analyzeFile(f, { signal: ctl.signal, onProgress: function (fr, info) {
          if (!root.isConnected) { ctl.abort(); return; }
          bar.value = fr; msg.textContent = 'Đã xét ' + Math.round(fr * 100) + '%' + (info.etaSec != null ? ' · còn khoảng ' + Math.max(1, Math.round(info.etaSec)) + ' giây' : '');
        } }).then(function (rep) { msg.textContent = 'Xong. Video chỉ được xử lý trên máy này.'; show(rep); })
          .catch(function (e) { msg.textContent = e && e.aborted ? 'Đã dừng.' : 'Không phân tích được: ' + (e && e.message || e); if (!(e && e.aborted)) App.toast(msg.textContent, 'err'); })
          .then(function () { go.disabled = false; stop.disabled = true; bar.style.display = 'none'; ctl = null; });
      });
      stop.addEventListener('click', function () { if (ctl) ctl.abort(); });
      function cloudRow(rep) {
        var box = h('div', { class: 'card col', style: { gap: '6px' } }), st = h('div', { class: 'small', role: 'status' });
        if (!window.MTCloud || !MTCloud.firebaseReady()) { box.appendChild(h('div', { class: 'small muted' }, 'Lưu theo tài khoản: chưa cấu hình Firebase (xem README-CLOUD.md).')); return box; }
        if (!cloudOn()) { box.appendChild(h('div', { class: 'small muted' }, 'Đăng nhập (khung "Tài khoản đám mây") rồi phân tích lại hoặc tải lại trang này để lưu báo cáo và ảnh vào tài khoản.')); return box; }
        var withImg = imgOn(), n = rep.events.filter(function (e) { return e.thumb; }).length;
        var b = h('button', { class: 'btn pri', type: 'button' }, withImg ? 'Lưu báo cáo + ' + n + ' ảnh vào tài khoản' : 'Lưu báo cáo vào tài khoản (không kèm ảnh)');
        b.addEventListener('click', function () {
          b.disabled = true; var done = 0; st.style.color = ''; st.textContent = withImg && n ? 'Đang tải ảnh lên… 0/' + n : 'Đang lưu báo cáo…';
          var ups = withImg ? rep.events.filter(function (e) { return e.thumb && !e.img; }).map(function (e) { return dataUrlToBlob(e.thumb).then(function (bl) { return MTCloud.uploadImage(bl); }).then(function (img) { e.img = img; done++; st.textContent = 'Đang tải ảnh lên… ' + done + '/' + n; }, function () { e.upErr = true; }); }) : [];
          Promise.all(ups).then(function () { st.textContent = 'Đang lưu báo cáo…'; return MTCloud.saveReport(MTCloud.buildReport('video', name, rep)); })
            .then(function () { var bad = rep.events.filter(function (e) { return e.upErr; }).length; st.textContent = 'Đã lưu vào tài khoản (tab "Đã lưu của tôi").' + (bad ? ' ' + bad + ' ảnh tải lên lỗi nên không kèm theo.' : ''); })
            .catch(function (e) { b.disabled = false; st.style.color = 'var(--bad)'; st.textContent = 'Không lưu được: ' + e.message; });
        });
        box.appendChild(h('div', { class: 'small muted' }, withImg ? 'Ảnh được tải lên Cloudinary (thư mục riêng của tài khoản), báo cáo lưu ở Firebase Storage.' : 'Cloudinary chưa cấu hình nên chỉ lưu được báo cáo, không kèm ảnh.')); box.appendChild(b); box.appendChild(st); return box;
      }
      if (withBar && window.MTCloudUI) root.appendChild(MTCloudUI.bar());
      root.appendChild(h('div', { class: 'alert warn' }, 'Video quay người là dữ liệu cá nhân: chỉ phân tích khi học sinh/phụ huynh đã được thông báo và đồng ý. Kết quả chỉ là gợi ý để giáo viên xem lại, không phải bằng chứng gian lận.'));
      root.appendChild(h('div', { class: 'card col', style: { gap: '8px' } },
        h('b', null, 'Phân tích video quay sẵn'),
        h('div', { class: 'small muted' }, 'Chạy hoàn toàn trên trình duyệt này: video KHÔNG được tải lên máy chủ nào. Ảnh minh chứng mặc định chỉ nằm trong bộ nhớ trang (mất khi đóng trang); chỉ khi bạn bấm "Lưu báo cáo + ảnh vào tài khoản" thì các ảnh nhỏ mới được tải lên Cloudinary của tài khoản bạn. Tốc độ phụ thuộc máy (video dài vài chục phút có thể mất vài phút). Dùng MP4 (H.264) hoặc WebM; AVI/MKV trình duyệt thường không đọc được.'),
        file, h('div', { class: 'row' }, go, stop), bar, msg));
      root.appendChild(out);
      if (/^https:\/\//i.test(url)) root.appendChild(h('div', { class: 'small muted' }, 'Cần AVI/MKV hoặc tệp rất lớn? Dùng dịch vụ Python riêng: ', h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, url)));
      return root;
  }

  // ============================================================ CAMERA TRỰC TIẾP
  function livePanel() {
    var root = h('div', { class: 'col' }), mon = null, t0 = 0, events = [], counts = {};
    var video = h('video', { class: 'cd-v', 'aria-label': 'Hình xem trước camera — không được ghi lại' }); video.muted = true; video.setAttribute('playsinline', '');
    var state = h('span', { class: 'tag', role: 'status' }, 'Chưa bật camera');
    var msg = h('div', { class: 'small muted', role: 'status' });
    var go = h('button', { class: 'btn pri', type: 'button' }, 'Bật camera');
    var stop = h('button', { class: 'btn', type: 'button' }, 'Dừng'); stop.disabled = true;
    var consent = h('input', { type: 'checkbox', id: 'cd-consent' });
    var saveImg = h('input', { type: 'checkbox', id: 'cd-saveimg' }), saveImgNote = h('span', { class: 'small muted' }), saveBtn = h('button', { class: 'btn sm', type: 'button' }, 'Lưu báo cáo vào tài khoản'), saveSt = h('div', { class: 'small', role: 'status' });
    function syncCloud() { var ok = imgOn(); saveImg.disabled = !ok; if (!ok) saveImg.checked = false; saveImgNote.textContent = ok ? '' : !window.MTCloud || !MTCloud.firebaseReady() ? '(cần cấu hình Firebase + Cloudinary — README-CLOUD.md)' : !cloudOn() ? '(cần đăng nhập)' : '(Cloudinary chưa cấu hình)'; saveBtn.style.display = cloudOn() && events.length ? '' : 'none'; }
    if (window.MTCloud) MTCloud.onAuth(function () { if (!root.isConnected && root.__seen) return; root.__seen = root.isConnected; syncCloud(); });
    var sum = h('div', { class: 'row', style: { gap: '8px' } });
    var out = h('div', { class: 'col' });
    var elapsed = function () { return Math.max(0, (Date.now() - t0) / 1000); };
    function setState(txt, cls) { state.textContent = txt; state.className = 'tag' + (cls ? ' ' + cls : ''); }
    function renderSum() {
      sum.innerHTML = '';
      var c = function (k, v) { return h('div', { class: 'card', style: { padding: '8px 12px', flex: '1 1 110px' } }, h('div', { class: 'small muted' }, k), h('b', null, String(v))); };
      sum.appendChild(c('Thời gian', MTVideo.timecode(elapsed()))); sum.appendChild(c('Cúi thấp', counts['cúi xuống'] || 0)); sum.appendChild(c('Quay/liếc sang bên', counts['liếc sang nhìn bài'] || 0)); sum.appendChild(c('Quay ra sau', counts['quay ra sau'] || 0));
    }
    function renderEvents() {
      syncCloud(); out.innerHTML = '';
      if (!events.length) { out.appendChild(h('div', { class: 'small muted' }, 'Chưa có dấu hiệu nghi vấn nào. Dấu hiệu chỉ được ghi khi tư thế kéo dài từ 1,5 giây trở lên.')); return; }
      var rows = events.slice().reverse().map(function (e) { return h('tr', null, h('td', null, e.timecode), h('td', null, LABEL[e.reasons[0]] || e.reasons[0]), h('td', null, '~' + Math.max(1, Math.round(e.ms / 1000)) + ' giây'), h('td', null, e.thumb ? h('div', null, h('img', { src: e.thumb, alt: 'Ảnh tại ' + e.timecode, style: { width: '96px', borderRadius: '6px', display: 'block' } }), h('span', { class: 'small muted' }, e.img ? '☁ đã lưu' : e.upErr ? 'lỗi tải lên' : 'đang tải lên…')) : h('span', { class: 'muted small' }, '—'))); });
      out.appendChild(h('div', { class: 'tbl-wrap' }, h('table', { class: 't' }, h('thead', null, h('tr', null, h('th', null, 'Mốc'), h('th', null, 'Dấu hiệu'), h('th', null, 'Kéo dài'), h('th', null, 'Ảnh'))), h('tbody', null, rows))));
      out.appendChild(h('div', { class: 'row' },
        h('button', { class: 'btn sm', type: 'button', onclick: function () { dl('bao-cao-camera.csv', 'text/csv;charset=utf-8', MTVideo.toCsv(rep(), 'camera trực tiếp')); } }, 'Tải CSV'),
        h('button', { class: 'btn sm', type: 'button', onclick: function () { dl('bao-cao-camera.json', 'application/json', MTVideo.toJson(rep(), 'camera trực tiếp')); } }, 'Tải JSON')));
    }
    function rep() { return { duration_sec: Math.round(elapsed() * 100) / 100, events: events.map(function (e) { return { timecode: e.timecode, time_sec: e.time_sec, person_index: 0, reasons: e.reasons, img: e.img }; }) }; }
    function end(why) {
      if (mon) { try { mon.stop(why || 'user'); } catch (_) {} mon = null; }
      go.disabled = false; stop.disabled = true; consent.disabled = false; setState('Camera đã tắt', ''); msg.textContent = why === 'leave' ? '' : 'Đã dừng. Không có hình ảnh nào được lưu hay gửi đi.';
    }
    saveBtn.addEventListener('click', function () {
      saveBtn.disabled = true; saveSt.style.color = ''; saveSt.textContent = 'Đang lưu…';
      Promise.all(events.map(function (e) { return e.up || null; })).then(function () { return MTCloud.saveReport(MTCloud.buildReport('camera', 'camera trực tiếp', rep())); })
        .then(function () { saveBtn.disabled = false; saveSt.textContent = 'Đã lưu vào tài khoản (tab "Đã lưu của tôi").'; }, function (e) { saveBtn.disabled = false; saveSt.style.color = 'var(--bad)'; saveSt.textContent = 'Không lưu được: ' + e.message; });
    });
    go.addEventListener('click', function () {
      if (!consent.checked) { App.toast('Hãy tích đồng ý bật camera trước.', 'err'); return; }
      if (!window.MTPose || !MTPose.supported()) { App.toast('Trình duyệt/địa chỉ này không cho dùng camera (cần HTTPS hoặc localhost).', 'err'); return; }
      events = []; counts = {}; t0 = Date.now(); go.disabled = true; stop.disabled = false; consent.disabled = true; setState('Đang mở camera…', 'warn'); msg.textContent = 'Đang tải bộ nhận diện (lần đầu có thể mất vài giây)…'; renderSum(); renderEvents();
      mon = MTPose.createMonitor({
        onFrame: function (reasons, people) {
          if (!root.isConnected) { end('leave'); return; }
          if (!people) setState('Không thấy người trong khung', 'warn');
          else if (!reasons.length) setState('Bình thường', 'ok');
          else setState(reasons.map(function (r) { return LABEL[r] || r; }).join(' + '), 'bad');
        },
        onEvent: function (type, m) {
          if (type === 'camera_stop') { end('track_ended'); return; }
          var r = m && m.reason; if (!r) return; counts[r] = (counts[r] || 0) + 1;
          var s = elapsed(), ev = { timecode: MTVideo.timecode(s), time_sec: Math.round(s * 100) / 100, reasons: [r], ms: m.ms || 0 }; events.push(ev); renderSum(); renderEvents();
          if (saveImg.checked && imgOn()) {   // chỉ khi người dùng bật "Lưu ảnh minh chứng": chụp 1 ảnh nhỏ rồi tải lên NỀN (không chặn vòng nhận diện)
            ev.up = snapFromVideo(video, 480).then(function (sn) { if (!sn) throw new Error('snap'); ev.thumb = sn.url; renderEvents(); return MTCloud.uploadImage(sn.blob); }).then(function (img) { ev.img = img; renderEvents(); }, function () { ev.upErr = true; renderEvents(); });
          }
        },
        onStatus: function (st) { if (st === 'running') { msg.textContent = 'Camera đang chạy trên máy này. Không ghi hình, không gửi ảnh đi.'; setState('Bình thường', 'ok'); } }
      });
      mon.start(video).then(function (res) {
        if (res.ok) return;
        var M = { denied: 'Bạn chưa cho phép dùng camera.', camera: 'Không mở được camera (đang bị ứng dụng khác dùng hoặc không có camera).', model: 'Không tải được bộ nhận diện tư thế (kiểm tra mạng).', unsupported: 'Trình duyệt này không hỗ trợ camera.' };
        mon = null; go.disabled = false; stop.disabled = true; consent.disabled = false; setState('Không bật được camera', 'bad'); msg.textContent = M[res.reason] || M.camera; App.toast(msg.textContent, 'err');
      });
    });
    stop.addEventListener('click', function () { end('user'); });
    var tick = setInterval(function () { if (!root.isConnected) { clearInterval(tick); end('leave'); } else if (mon) renderSum(); }, 1000);
    root.appendChild(h('div', { class: 'alert warn' }, 'Đây là công cụ phát hiện DẤU HIỆU nghi vấn (quay qua quay lại, cúi thấp khỏi bàn, quay ra sau). Nhận diện chỉ dựa trên vị trí đầu/vai nên có thể nhầm (ánh sáng, góc đặt máy, cúi nhìn nháp). Kết quả là gợi ý để giáo viên xem lại, KHÔNG phải kết luận gian lận.'));
    root.appendChild(h('div', { class: 'card col', style: { gap: '8px' } }, h('b', null, 'Camera trực tiếp'),
      h('div', { class: 'small muted' }, 'Đặt camera sao cho thấy rõ mặt và hai vai của người làm bài. Hình ảnh được xử lý trên máy này: không ghi hình, không gửi đi. MẶC ĐỊNH không chụp ảnh; chỉ khi bạn bật "Lưu ảnh minh chứng" bên dưới thì mỗi dấu hiệu sẽ chụp 1 ảnh nhỏ và tải lên Cloudinary của tài khoản bạn.'),
      h('label', { class: 'row', for: 'cd-consent', style: { flexWrap: 'nowrap' } }, consent, h('span', { style: { flex: '1', minWidth: '0' } }, 'Người xuất hiện trước camera đã được thông báo và đồng ý.')),
      h('label', { class: 'row', for: 'cd-saveimg', style: { flexWrap: 'nowrap' } }, saveImg, h('span', { style: { flex: '1', minWidth: '0' } }, 'Lưu ảnh minh chứng vào tài khoản của tôi (Cloudinary) ', saveImgNote)),
      h('div', { class: 'row' }, go, stop, state), msg, h('div', { class: 'cd-vw' }, video)));
    root.appendChild(sum); root.appendChild(out); root.appendChild(h('div', { class: 'row' }, saveBtn, saveSt)); renderSum(); renderEvents();
    return root;
  }

  window.MTCheatUI = { videoPanel: function () { return videoPanel(true); }, livePanel: livePanel };

  // ============================================================ TRANG CÔNG CỤ
  App.route('/cheat', function () {
    var root = h('div'), body = h('div'), tabs = h('div', { class: 'row' }), cur = null;
    root.appendChild(h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Phát hiện gian lận thi cử'), h('p', { class: 'muted' }, 'Nhận ra dấu hiệu học sinh quay qua quay lại, cúi thấp khỏi bàn, quay ra sau — qua camera trực tiếp hoặc video quay sẵn. Chạy hoàn toàn trên máy bạn.'))));
    var MODES = [['live', 'Camera trực tiếp', livePanel], ['video', 'Video quay sẵn', function () { return videoPanel(false); }], ['saved', 'Đã lưu của tôi', function () { return window.MTCloudUI ? MTCloudUI.historyPanel() : h('div'); }]];
    function pick(i) {
      App.clear(tabs); App.clear(body);
      MODES.forEach(function (m, j) { tabs.appendChild(h('button', { type: 'button', class: 'btn' + (i === j ? ' pri' : ''), 'aria-pressed': i === j ? 'true' : 'false', onclick: function () { if (cur !== j) { cur = j; pick(j); } } }, m[1])); });
      body.appendChild(MODES[i][2]());
    }
    cur = 0; pick(0);
    if (window.MTCloudUI) { root.appendChild(MTCloudUI.bar()); root.appendChild(h('div', { style: { height: '10px' } })); }
    root.appendChild(tabs); root.appendChild(h('div', { style: { height: '12px' } })); root.appendChild(body);
    root.appendChild(h('div', { class: 'small muted', style: { marginTop: '12px' } }, 'Khi làm bài thi có giám sát trong MathTutor, camera vẫn hoạt động như cũ (học sinh tự đồng ý, không ghi hình) — công cụ này chỉ là bản dùng riêng, không ghi vào nhật ký thi. Học sinh làm bài thi KHÔNG bị chụp/lưu ảnh nào.'));
    return root;
  });
})();
