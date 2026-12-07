(function () {
  'use strict';
  var h = App.h;

  App.verifyBadge = function (v) {
    if (!v) return h('span', { class: 'tag warn' }, 'Chưa có kết quả kiểm chứng');
    var ok = v.status === 'verified';
    return h('span', { class: 'tag ' + (ok ? 'ok' : 'warn'), title: v.method || '' }, ok ? App.icon('check') : v.status === 'failed' ? App.icon('x') : null, ok ? 'Đã kiểm chứng tự động' : v.status === 'failed' ? 'Kiểm chứng không đạt' : 'Chưa kiểm chứng được');
  };

  /** Hiển thị lời giải từng bước: mở dần từng bước, gợi ý trước đáp án, nút "Mình sai ở đâu?". */
  App.solutionView = function (reveal, opts) {
    opts = opts || {};
    var box = h('div', { class: 'steps' });
    if (!reveal || !reveal.solution) return h('div', { class: 'muted' }, 'Chưa có lời giải.');
    var steps = reveal.solution || [];
    var detailsEls = [];
    var revealedCount = 1;

    var btnNext = h('button', {
      class: 'btn sm pri',
      type: 'button',
      onclick: function () {
        if (revealedCount < detailsEls.length) {
          detailsEls[revealedCount].open = true;
          detailsEls[revealedCount].classList.add('is-hl');
          revealedCount++;
        }
        syncStepControls();
      }
    }, 'Mở bước tiếp theo');

    var btnAll = h('button', {
      class: 'btn sm',
      type: 'button',
      onclick: function () {
        var allOpen = detailsEls.every(function (d) { return d.open; });
        detailsEls.forEach(function (d) { d.open = !allOpen; });
        revealedCount = allOpen ? 0 : detailsEls.length;
        syncStepControls();
      }
    }, 'Hiện tất cả');

    var head = h('div', { class: 'row sp', style: { flexWrap: 'wrap', gap: '8px' } },
      h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } },
        App.verifyBadge(reveal.verification),
        reveal.verification && reveal.verification.method ? h('span', { class: 'small muted' }, 'Cách kiểm chứng: ', App.mdInline(reveal.verification.method)) : null
      ),
      h('div', { class: 'row', style: { gap: '6px' } }, btnNext, btnAll)
    );
    box.appendChild(head);

    steps.forEach(function (s, idx) {
      var isFirst = idx === 0 || s.no === 1;
      var d = h('details', { open: isFirst, class: isFirst ? 'step is-hl' : 'step' },
        h('summary', null, h('span', { class: 'n' }, s.no), h('span', null, s.title)),
        h('div', { class: 'body' }, App.md(s.md))
      );
      if (s.casioGuide) {
        d.querySelector('.body').appendChild(h('p', null, h('a', { class: 'btn sm', href: '#/casio?code=' + encodeURIComponent(s.casioGuide) }, 'Xem hướng dẫn Casio')));
      }
      d.addEventListener('toggle', function () {
        var openCount = 0;
        detailsEls.forEach(function (el) { if (el.open) openCount++; });
        revealedCount = openCount;
        syncStepControls();
      });
      detailsEls.push(d);
      box.appendChild(d);
    });

    var finalBox = null;
    var btnFinal = null;
    if (reveal.finalMd) {
      finalBox = h('div', { class: 'final', role: 'note', hidden: true }, h('b', null, 'Kết luận – đáp án: '), App.mdInline(reveal.finalMd));
      btnFinal = h('button', {
        class: 'btn sm',
        type: 'button',
        onclick: function () {
          finalBox.hidden = !finalBox.hidden;
          btnFinal.textContent = finalBox.hidden ? 'Xem đáp án cuối' : 'Ẩn đáp án cuối';
        }
      }, 'Xem đáp án cuối');
    }

    var actionRow = h('div', { class: 'row', style: { gap: '8px', marginTop: '10px', flexWrap: 'wrap' } },
      btnFinal,
      opts.questionId ? h('a', {
        class: 'btn sm',
        href: '#/tutor?q=' + encodeURIComponent(opts.questionId) + '&action=error'
      }, App.icon('bulb'), 'Mình sai ở đâu?') : null
    );
    if (btnFinal || opts.questionId) box.appendChild(actionRow);
    if (finalBox) box.appendChild(finalBox);

    function syncStepControls() {
      var remaining = detailsEls.filter(function (d) { return !d.open; }).length;
      btnNext.hidden = remaining === 0;
      btnAll.textContent = remaining === 0 ? 'Thu gọn tất cả' : 'Hiện tất cả';
    }
    syncStepControls();
    return box;
  };

  function compressPhotoFile(fileOrBlob, maxDim, quality) {
    if (window.MTCustomMaterials && window.MTCustomMaterials.compressImageInBrowser) {
      return window.MTCustomMaterials.compressImageInBrowser(fileOrBlob, { maxDim: maxDim || 1400, quality: quality || 0.82 });
    }
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () {
        var rawUrl = String(fr.result || '');
        var img = new Image();
        img.onload = function () {
          var w = img.naturalWidth || img.width || 800, hh = img.naturalHeight || img.height || 600;
          var cap = maxDim || 1400;
          if (w > cap || hh > cap) {
            var r = Math.min(cap / w, cap / hh);
            w = Math.round(w * r); hh = Math.round(hh * r);
          }
          var cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
          var ctx = cv.getContext('2d');
          ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, hh);
          ctx.drawImage(img, 0, 0, w, hh);
          var outUrl = cv.toDataURL('image/jpeg', quality || 0.82);
          resolve({ mime: 'image/jpeg', dataUrl: outUrl, base64: outUrl.split(',')[1] || '', width: w, height: hh });
        };
        img.onerror = function () { reject(new Error('Không đọc được ảnh.')); };
        img.src = rawUrl;
      };
      fr.onerror = function () { reject(new Error('Không đọc được tệp ảnh.')); };
      fr.readAsDataURL(fileOrBlob);
    });
  }
  App.compressPhotoFile = compressPhotoFile;

  App.openImageZoomModal = function (src, title) {
    var img = h('img', { src: src, alt: title || 'Ảnh bài làm', style: { width: '100%', maxHeight: '74vh', objectFit: 'contain', borderRadius: '10px', background: '#fff' } });
    App.modal(title || 'Xem ảnh bài làm tự luận', h('div', { style: { textAlign: 'center' } }, img), [{ label: 'Đóng', cls: 'pri' }]);
  };

  App.openCameraCaptureModal = function (onCaptured, fallbackInput) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (fallbackInput) fallbackInput.click();
      else App.toast('Thiết bị không hỗ trợ mở camera trực tiếp; hãy chọn tệp ảnh.', 'err');
      return;
    }
    var facing = 'environment';
    var streamRef = null;
    var video = h('video', { autoplay: true, playsinline: true, muted: true, class: 'essay-cam-video' });
    var errMsg = h('div', { class: 'alert warn small', hidden: true });

    function stopStream() {
      if (streamRef) {
        streamRef.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
        streamRef = null;
      }
    }

    function startStream() {
      stopStream();
      errMsg.hidden = true;
      navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 1600 }, height: { ideal: 1200 } },
        audio: false
      }).then(function (st) {
        streamRef = st;
        video.srcObject = st;
      }).catch(function () {
        stopStream();
        if (closeFn) closeFn();
        if (fallbackInput) fallbackInput.click();
        else App.toast('Không truy cập được Camera. Hãy cấp quyền hoặc chọn ảnh từ máy.', 'err');
      });
    }

    var flipBtn = h('button', {
      type: 'button',
      class: 'btn sm',
      onclick: function () {
        facing = facing === 'environment' ? 'user' : 'environment';
        startStream();
      }
    }, App.icon('refresh'), 'Đổi camera trước/sau');

    var body = h('div', { class: 'col', style: { gap: '10px' } },
      h('div', { class: 'small muted' }, 'Đặt trang vở tự luận đủ sáng, rõ chữ và công thức Toán rồi bấm "Chụp ảnh bài làm":'),
      errMsg,
      h('div', { class: 'essay-cam-stage' }, video),
      h('div', { class: 'row sp' }, flipBtn, fallbackInput ? h('button', {
        type: 'button',
        class: 'btn sm',
        onclick: function () { stopStream(); if (closeFn) closeFn(); fallbackInput.click(); }
      }, App.icon('image'), 'Chọn ảnh có sẵn từ máy') : null)
    );

    var closeFn = App.modal('Chụp ảnh bài làm tự luận', body, [
      { label: 'Hủy', onclick: function (c) { stopStream(); c(); } },
      {
        label: 'Chụp ảnh bài làm',
        cls: 'pri',
        onclick: function (c) {
          var vw = video.videoWidth || 1280, vh = video.videoHeight || 960;
          if (!streamRef || !vw) { App.toast('Camera đang khởi động, vui lòng đợi 1 giây.', 'err'); return; }
          var maxD = 1450;
          if (vw > maxD || vh > maxD) {
            var rt = Math.min(maxD / vw, maxD / vh);
            vw = Math.round(vw * rt); vh = Math.round(vh * rt);
          }
          var cv = document.createElement('canvas'); cv.width = vw; cv.height = vh;
          var ctx = cv.getContext('2d');
          ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, vw, vh);
          ctx.drawImage(video, 0, 0, vw, vh);
          var dataUrl = cv.toDataURL('image/jpeg', 0.84);
          stopStream();
          c();
          if (typeof onCaptured === 'function') {
            onCaptured({ mime: 'image/jpeg', dataUrl: dataUrl, base64: dataUrl.split(',')[1] || '', width: vw, height: vh });
          }
        }
      }
    ]);
    // Ensure camera stops even if user closes modal via Escape / backdrop / X button
    var obs = new MutationObserver(function () {
      if (!document.body.contains(video)) {
        stopStream();
        obs.disconnect();
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
    startStream();
  };

  /**
   * opts: {readOnly, onChange(answer), onFlag(flag), hints, result:{answer,correct,score,reveal}, onAsk(question), onReport(question)}
   */
  App.questionBlock = function (item, opts) {
    opts = opts || {}; var q = item.question; var res = opts.result || null;
    var ans = (item.saved && item.saved.answer) || (res && res.answer) || null;
    var flagged = !!(item.saved && item.saved.flagged);
    var el = h('section', { class: 'qwrap card', id: 'q' + (item.position || q.id), 'aria-label': 'Câu ' + (item.position || '') });
    var flagBtn = null;
    function changed() { if (opts.onChange) opts.onChange(ans); }
    var head = h('div', { class: 'qhead' }, item.position ? h('b', null, 'Câu ' + item.position) : null, h('span', { class: 'tag' }, App.TYPES[q.type]), h('span', { class: 'tag acc' }, App.LEVELS[q.level]), item.points ? h('span', { class: 'tag' }, item.points + ' đ') : null);
    if (opts.onFlag && !opts.readOnly) { flagBtn = h('button', { class: 'btn sm', type: 'button', 'aria-pressed': String(flagged), onclick: function () { flagged = !flagged; flagBtn.setAttribute('aria-pressed', String(flagged)); App.clear(flagBtn).appendChild(App.icon('flag')); flagBtn.appendChild(document.createTextNode(flagged ? ' Đã đánh dấu' : ' Đánh dấu xem lại')); flagBtn.classList.toggle('warn', flagged); opts.onFlag(flagged); } }, App.icon('flag'), flagged ? ' Đã đánh dấu' : ' Đánh dấu xem lại'); if (flagged) flagBtn.classList.add('warn'); flagBtn.style.marginLeft = 'auto'; head.appendChild(flagBtn); }
    el.appendChild(head);
    el.appendChild(App.md(q.stem, 'qstem'));
    var fig = App.figure(q.figure); if (fig) el.appendChild(fig);
    var area = h('div'); el.appendChild(area);
    var rv = res && res.reveal;

    if (q.type === 'mcq') {
      var btns = [];
      q.options.forEach(function (o, i) {
        var b = h('button', { class: 'opt', type: 'button', 'aria-pressed': String(!!ans && ans.choice === i), disabled: opts.readOnly || null, onclick: function () {
          ans = { choice: i }; btns.forEach(function (x, j) { x.setAttribute('aria-pressed', String(j === i)); }); changed();
        } }, h('span', { class: 'L' }, 'ABCD'[i]), h('span', null, App.mdInline(o.text)));
        if (rv) { if (rv.correct === i) b.classList.add('right'); else if (ans && ans.choice === i) b.classList.add('wrong'); }
        btns.push(b); area.appendChild(b);
      });
    } else if (q.type === 'tf') {
      var vals = (ans && ans.values) ? ans.values.slice() : [null, null, null, null];
      ans = { values: vals };
      q.statements.forEach(function (st, i) {
        var segs = h('div', { class: 'seg', role: 'group', 'aria-label': 'Ý ' + 'abcd'[i] });
        var bT = h('button', { type: 'button', 'aria-pressed': String(vals[i] === true), disabled: opts.readOnly || null, onclick: function () { vals[i] = true; bT.setAttribute('aria-pressed', 'true'); bF.setAttribute('aria-pressed', 'false'); changed(); } }, 'Đúng');
        var bF = h('button', { type: 'button', 'aria-pressed': String(vals[i] === false), disabled: opts.readOnly || null, onclick: function () { vals[i] = false; bF.setAttribute('aria-pressed', 'true'); bT.setAttribute('aria-pressed', 'false'); changed(); } }, 'Sai');
        segs.appendChild(bT); segs.appendChild(bF);
        var row = h('div', { class: 'tfrow' }, h('div', null, h('b', null, 'abcd'[i] + ') '), App.mdInline(st.text)), segs);
        area.appendChild(row);
        if (rv && rv.statements) {
          var t = rv.statements[i]; var ok = vals[i] === t.truth;
          area.appendChild(h('div', { class: 'small ' + (ok ? '' : 'muted'), style: { paddingBottom: '6px' } }, h('span', { class: 'tag ' + (ok ? 'ok' : 'bad') }, (ok ? 'Đúng: ' : 'Chưa đúng: ') + 'ý này ' + (t.truth ? 'ĐÚNG' : 'SAI')), ' ', App.mdInline(t.explain || '')));
        }
      });
    } else {
      if (q.type === 'essay') {
        var curText = (ans && ans.text) || '';
        var curImgs = (ans && Array.isArray(ans.images)) ? ans.images.slice(0, 2) : [];
        var inpEs = h('textarea', {
          'aria-label': 'Bài làm tự luận',
          rows: 4,
          placeholder: opts.readOnly ? 'Không có phần gõ chữ.' : 'Viết lời giải tự luận tại đây (hoặc chụp / tải ảnh trang vở viết tay bên dưới để Gia sư AI chấm điểm)…'
        });
        inpEs.value = curText;
        if (opts.readOnly) inpEs.disabled = true;

        var thumbsHost = h('div', { class: 'essay-thumbs' });
        function syncEssayAns(immediate) {
          ans = curImgs.length ? { text: inpEs.value, images: curImgs.slice(0, 2) } : { text: inpEs.value };
          if (immediate) changed();
        }
        function renderEssayThumbs() {
          App.clear(thumbsHost);
          thumbsHost.hidden = curImgs.length === 0;
          curImgs.forEach(function (im, idx) {
            var src = im.dataUrl || ('data:' + (im.mime || 'image/jpeg') + ';base64,' + im.base64);
            var card = h('div', { class: 'essay-thumb-card' },
              h('img', {
                src: src,
                alt: 'Ảnh bài làm trang ' + (idx + 1),
                onclick: function () { App.openImageZoomModal(src, 'Ảnh bài làm tự luận · Trang ' + (idx + 1)); }
              }),
              h('div', { class: 'essay-thumb-bar' },
                h('span', null, 'Trang ' + (idx + 1)),
                !opts.readOnly ? h('button', {
                  type: 'button',
                  class: 'essay-thumb-rm',
                  'aria-label': 'Xóa ảnh trang ' + (idx + 1),
                  onclick: function () {
                    curImgs.splice(idx, 1);
                    renderEssayThumbs();
                    syncEssayAns(true);
                  }
                }, App.icon('x')) : null
              )
            );
            thumbsHost.appendChild(card);
          });
        }

        function appendPhotoObj(photoObj) {
          if (!photoObj || !photoObj.base64) return;
          if (curImgs.length >= 2) {
            App.toast('Tối đa 2 ảnh cho mỗi câu tự luận (đã thay thế ảnh trang 2).', 'ok');
            curImgs[1] = { mime: photoObj.mime || 'image/jpeg', base64: photoObj.base64, dataUrl: photoObj.dataUrl };
          } else {
            curImgs.push({ mime: photoObj.mime || 'image/jpeg', base64: photoObj.base64, dataUrl: photoObj.dataUrl });
          }
          renderEssayThumbs();
          syncEssayAns(true);
        }

        function handlePhotoFiles(fileList) {
          var files = Array.prototype.slice.call(fileList || []).filter(function (f) { return f && /^image\//i.test(f.type || '') || /\.(png|jpe?g|webp)$/i.test((f && f.name) || ''); }).slice(0, 2);
          if (!files.length) return;
          Promise.all(files.map(function (f) { return compressPhotoFile(f, 1400, 0.82); }))
            .then(function (compressed) {
              compressed.forEach(appendPhotoObj);
              App.toast('Đã đính kèm ' + compressed.length + ' ảnh bài làm tự luận!', 'ok');
            })
            .catch(function (e) { App.toast(e.message || 'Không xử lý được ảnh.', 'err'); });
        }

        if (!opts.readOnly) {
          var esTimer = null;
          inpEs.addEventListener('input', function () {
            syncEssayAns(false);
            clearTimeout(esTimer);
            esTimer = setTimeout(changed, 500);
          });
          inpEs.addEventListener('blur', function () { if (ans) changed(); });

          var camFileInp = h('input', { type: 'file', accept: 'image/*', capture: 'environment', style: { display: 'none' } });
          var galFileInp = h('input', { type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' } });
          camFileInp.addEventListener('change', function () { handlePhotoFiles(camFileInp.files); camFileInp.value = ''; });
          galFileInp.addEventListener('change', function () { handlePhotoFiles(galFileInp.files); galFileInp.value = ''; });

          var isCoarseMobile = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
          var snapBtn = h('button', {
            type: 'button',
            class: 'btn sm pri',
            onclick: function () {
              if (isCoarseMobile) camFileInp.click();
              else App.openCameraCaptureModal(function (p) { appendPhotoObj(p); App.toast('Đã chụp ảnh bài làm tự luận!', 'ok'); }, camFileInp);
            }
          }, App.icon('camera'), 'Chụp ảnh bài làm');

          var uploadPhotoBtn = h('button', {
            type: 'button',
            class: 'btn sm',
            onclick: function () { galFileInp.click(); }
          }, App.icon('image'), 'Chọn ảnh từ máy (tối đa 2 trang)');

          var photoBox = h('div', { class: 'essay-photo-box' },
            h('div', { class: 'row sp', style: { gap: '8px', flexWrap: 'wrap' } },
              h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } }, snapBtn, uploadPhotoBtn, camFileInp, galFileInp),
              h('span', { class: 'small muted' }, 'Hoặc dán ảnh Ctrl+V · Gia sư AI tự đọc chữ viết tay & chấm điểm')
            ),
            thumbsHost
          );

          el.addEventListener('paste', function (ev) {
            var items = ev.clipboardData && ev.clipboardData.items;
            if (!items) return;
            var imgFiles = [];
            for (var pi = 0; pi < items.length; pi++) {
              if (items[pi].type && items[pi].type.indexOf('image/') === 0) {
                var blob = items[pi].getAsFile();
                if (blob) imgFiles.push(blob);
              }
            }
            if (imgFiles.length) {
              ev.preventDefault();
              handlePhotoFiles(imgFiles);
            }
          });

          if (curText || !opts.readOnly) area.appendChild(inpEs);
          area.appendChild(photoBox);
        } else {
          if (curText) area.appendChild(inpEs);
          else if (!curImgs.length) area.appendChild(h('div', { class: 'small muted' }, '(Chưa nộp nội dung hoặc ảnh bài làm tự luận)'));
          area.appendChild(thumbsHost);
        }
        renderEssayThumbs();
      } else {
        var inp = h('input', { type: 'text', inputmode: 'text', enterkeyhint: 'done', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Đáp số', placeholder: 'Nhập đáp số (số thập phân dùng , hoặc .; phân số dạng a/b)' });
        inp.value = (ans && ans.text) || ''; if (opts.readOnly) inp.disabled = true;
        var timer = null;
        inp.addEventListener('input', function () { ans = { text: inp.value }; clearTimeout(timer); timer = setTimeout(changed, 500); });
        inp.addEventListener('blur', function () { if (ans) changed(); });
        area.appendChild(inp);
        if (rv && q.type === 'short') area.appendChild(h('p', null, res.correct ? h('span', { class: 'tag ok' }, 'Đúng') : h('span', { class: 'tag bad' }, 'Chưa đúng'), ' Đáp án: ', h('b', null, rv.answerDisplay || rv.answer)));
      }
    }
    if (opts.hints && q.hints && q.hints.length) {
      var hbox = h('div', { class: 'col hintbox' }); var shown = 0;
      var hb = h('button', { class: 'btn sm', type: 'button', onclick: function () { if (shown < q.hints.length) { hbox.appendChild(h('div', { class: 'alert warn' }, h('b', null, 'Gợi ý ' + (shown + 1) + ': '), App.mdInline(q.hints[shown]))); shown++; if (shown >= q.hints.length) hb.disabled = true; } } }, App.icon('bulb'), 'Xem gợi ý');
      el.appendChild(h('div', null, hb, hbox));
    }
    if (res) {
      var sc = res.score;
      el.appendChild(h('div', { class: 'row', style: { marginTop: '8px' } }, res.correct === null ? h('span', { class: 'tag warn' }, 'Tự chấm') : h('span', { class: 'tag ' + (res.correct ? 'ok' : 'bad') }, res.correct ? 'Đúng' : (sc > 0 ? 'Đúng một phần' : 'Sai')), sc !== null && sc !== undefined ? h('span', { class: 'tag' }, (Math.round(sc * 100) / 100) + '/' + item.points + ' điểm') : null));
      if (rv) {
        var det = h('details', { class: 'acc-d', style: { marginTop: '12px' } }, h('summary', null, 'Xem lời giải chi tiết'), h('div', { class: 'body' }, App.solutionView(rv, { questionId: q.id }))); el.appendChild(det);
      }
    }
    var acts = h('div', { class: 'row', style: { marginTop: '8px' } });
    if (opts.onAsk) acts.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: function () { opts.onAsk(q); } }, App.icon('chat'), 'Hỏi gia sư về câu này'));
    if (opts.onReport) acts.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: function () { App.reportDialog(q.id); } }, App.icon('alert'), 'Báo lỗi câu hỏi'));
    if (acts.childNodes.length) el.appendChild(acts);
    return { el: el, getAnswer: function () { return ans; }, isFlagged: function () { return flagged; } };
  };

  App.reportDialog = function (qid) {
    var kind = h('select', null, h('option', { value: 'question' }, 'Đề bài/đáp án sai'), h('option', { value: 'solution' }, 'Lời giải sai hoặc khó hiểu'), h('option', { value: 'casio' }, 'Hướng dẫn Casio sai'), h('option', { value: 'other' }, 'Khác'));
    var msg = h('textarea', { placeholder: 'Mô tả ngắn lỗi bạn thấy…' });
    App.modal('Báo lỗi câu hỏi', h('div', null, App.field('Loại lỗi', kind), App.field('Mô tả', msg)), [
      { label: 'Hủy' },
      { label: 'Gửi', cls: 'pri', onclick: function (close) { App.post('/api/reports', { questionId: qid, kind: kind.value, message: msg.value }).then(function () { App.toast('Đã gửi báo lỗi. Cảm ơn bạn!', 'ok'); close(); }).catch(function (e) { App.toast(e.message, 'err'); }); } },
    ]);
  };
})();
