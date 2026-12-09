/* Nhạc nền ôn thi in-web: Zing MP3 v2 · NhacCuaTui v2 · Spotify Web API/Embed · Âm thanh Tập trung ngoại tuyến.
   Hoạt động ở chế độ Ôn thi / Luyện đề (practice); TỰ ĐỘNG TẮT & KHÓA HOÀN TOÀN khi Thi nghiêm túc (strict). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MTMusic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PREFS_KEY = 'mt_music_prefs_v1';

  var SPOTIFY_CURATED = [
    {
      id: '37i9dQZF1DWWQRwui0ExPn',
      mediaType: 'playlist',
      title: 'Lofi Beats — Ôn thi tập trung',
      artist: 'Spotify Editorial',
      embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DWWQRwui0ExPn?utm_source=generator&theme=0',
      externalUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn',
    },
    {
      id: '37i9dQZF1DX4sWSpwq3LiO',
      mediaType: 'playlist',
      title: 'Peaceful Piano — Giải Toán sâu',
      artist: 'Spotify Editorial',
      embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX4sWSpwq3LiO?utm_source=generator&theme=0',
      externalUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO',
    },
    {
      id: '37i9dQZF1DWZeKCadgRdKQ',
      mediaType: 'playlist',
      title: 'Deep Focus — Không lời',
      artist: 'Spotify Editorial',
      embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DWZeKCadgRdKQ?utm_source=generator&theme=0',
      externalUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWZeKCadgRdKQ',
    },
    {
      id: '37i9dQZF1DX8Uebhn9wzrS',
      mediaType: 'playlist',
      title: 'Chill Lofi Study Beats',
      artist: 'Spotify Editorial',
      embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX8Uebhn9wzrS?utm_source=generator&theme=0',
      externalUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX8Uebhn9wzrS',
    },
  ];

  var AMBIENT_PRESETS = [
    { id: 'brown', provider: 'ambient', title: 'Tiếng ồn nâu — Tĩnh tâm giải đề', artist: 'Âm thanh tập trung · Ngoại tuyến', kind: 'brown' },
    { id: 'rain', provider: 'ambient', title: 'Mưa rơi nhẹ bên cửa sổ', artist: 'Âm thanh tập trung · Ngoại tuyến', kind: 'rain' },
    { id: 'lofi', provider: 'ambient', title: 'Hợp âm Piano Lo-fi êm dịu', artist: 'Nhạc nền không lời · Ngoại tuyến', kind: 'lofi' },
    { id: 'alpha', provider: 'ambient', title: 'Nhịp thư giãn nhẹ (không lời)', artist: 'Âm thanh nền · Ngoại tuyến', kind: 'alpha' },
  ];

  function parseSpotifyInput(raw) {
    var s = String(raw || '').trim();
    if (!s) return null;
    var uri = /^spotify:(track|playlist|album|episode):([A-Za-z0-9]{10,40})$/i.exec(s);
    if (uri) {
      var mt = uri[1].toLowerCase();
      return {
        provider: 'spotify',
        mediaType: mt,
        id: uri[2],
        embedUrl: 'https://open.spotify.com/embed/' + mt + '/' + uri[2] + '?utm_source=generator&theme=0',
        externalUrl: 'https://open.spotify.com/' + mt + '/' + uri[2],
      };
    }
    var web = /^https?:\/\/(?:open|play)\.spotify\.com\/(?:intl-[a-z]{2,5}\/)?(track|playlist|album|episode)\/([A-Za-z0-9]{10,40})/i.exec(s);
    if (web) {
      var mt2 = web[1].toLowerCase();
      return {
        provider: 'spotify',
        mediaType: mt2,
        id: web[2],
        embedUrl: 'https://open.spotify.com/embed/' + mt2 + '/' + web[2] + '?utm_source=generator&theme=0',
        externalUrl: 'https://open.spotify.com/' + mt2 + '/' + web[2],
      };
    }
    return null;
  }

  function parseZingInput(raw) {
    var s = String(raw || '').trim();
    var m = /^https?:\/\/(?:m\.)?zingmp3\.vn\/(?:bai-hat|album|playlist)\/[^?#]*\/([A-Z0-9]{6,12})\.html/i.exec(s);
    if (!m) return null;
    return { provider: 'zing', id: m[1].toUpperCase(), canonicalUrl: s };
  }

  function parseNctInput(raw) {
    var s = String(raw || '').trim();
    var m = /^https?:\/\/(?:www\.|m\.|beta\.)?nhaccuatui\.com\/(?:bai-hat|playlist|nghe)\/[^?#]*?\.([A-Za-z0-9]{8,20})\.html/i.exec(s)
      || /^https?:\/\/(?:www\.|m\.|beta\.)?nhaccuatui\.com\/(?:bai-hat|playlist)\/[^/?#]+-([A-Za-z0-9]{8,20})\.html/i.exec(s);
    if (!m) return null;
    return { provider: 'nct', id: m[1], canonicalUrl: s };
  }

  function resolveMusicEndpoint(cfg) {
    cfg = cfg || (typeof window !== 'undefined' && window.MT_CONFIG) || {};
    var explicit = String(cfg.musicProxyUrl || '').trim();
    if (explicit) return explicit.replace(/\/+$/, '');
    var ai = String(cfg.aiProxyUrl || '').trim();
    if (/^https?:\/\//i.test(ai)) {
      return ai.replace(/\/ai\/?$/, '/api/music');
    }
    return '/api/music';
  }

  function fmtTime(sec) {
    var s = Math.max(0, Math.floor(Number(sec) || 0));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  function createMusicController(hooks) {
    hooks = hooks || {};
    var state = {
      examMode: null,
      strictLocked: false,
      open: false,
      playing: false,
      provider: 'ambient',
      activeTab: 'spotify',
      currentTrack: null,
      spotifyEmbedUrl: '',
      volume: 0.55,
      loop: true,
    };

    function setExamMode(mode) {
      var prevLocked = state.strictLocked;
      var wasActive = state.playing || !!state.spotifyEmbedUrl || state.open;
      state.examMode = mode || null;
      state.strictLocked = mode === 'strict';
      if (state.strictLocked) {
        state.open = false;
        state.playing = false;
        state.spotifyEmbedUrl = '';
        if (hooks.onStrictLock) hooks.onStrictLock({ wasActive: wasActive, newlyLocked: !prevLocked });
      } else if (hooks.onUnlock && prevLocked) {
        hooks.onUnlock();
      }
      return state.strictLocked;
    }

    function assertUnlocked(actionLabel) {
      if (state.strictLocked) {
        if (hooks.onBlocked) hooks.onBlocked(actionLabel || 'play');
        return false;
      }
      return true;
    }

    function openPanel() {
      if (!assertUnlocked('open')) return false;
      state.open = true;
      return true;
    }

    function closePanel() {
      state.open = false;
      return true;
    }

    function startTrack(track) {
      if (!assertUnlocked('play')) return false;
      state.currentTrack = track || null;
      state.playing = !!(track && track.provider !== 'spotify');
      if (track && track.provider === 'spotify' && track.embedUrl) {
        state.spotifyEmbedUrl = track.embedUrl;
      }
      state.provider = (track && track.provider) || state.provider;
      return true;
    }

    function stopAll() {
      state.playing = false;
      state.spotifyEmbedUrl = '';
      if (hooks.onStopAll) hooks.onStopAll();
    }

    return {
      state: state,
      setExamMode: setExamMode,
      isStrictLocked: function () { return state.strictLocked; },
      assertUnlocked: assertUnlocked,
      openPanel: openPanel,
      closePanel: closePanel,
      startTrack: startTrack,
      stopAll: stopAll,
      setTab: function (t) {
        if (['spotify', 'zing', 'nct', 'ambient'].indexOf(t) >= 0) state.activeTab = t;
      },
      setVolume: function (v) {
        state.volume = Math.max(0, Math.min(1, Number(v)));
      },
      setLoop: function (b) {
        state.loop = !!b;
      },
    };
  }

  function createAmbientEngine() {
    var ctx = null;
    var master = null;
    var stopNodes = null;
    var chordTimer = null;

    function ensureCtx() {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new Error('Trình duyệt không hỗ trợ Web Audio API.');
      if (!ctx) {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.55;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume().catch(function () {});
      return ctx;
    }

    function stop() {
      if (chordTimer) { clearInterval(chordTimer); chordTimer = null; }
      if (stopNodes) {
        try { stopNodes(); } catch (_) {}
        stopNodes = null;
      }
    }

    function start(kind, vol) {
      stop();
      var ac = ensureCtx();
      master.gain.setTargetAtTime(Math.max(0, Math.min(1, Number(vol) || 0.5)), ac.currentTime, 0.05);

      if (kind === 'brown' || kind === 'rain') {
        var len = ac.sampleRate * 3;
        var buf = ac.createBuffer(1, len, ac.sampleRate);
        var ch = buf.getChannelData(0);
        var last = 0;
        for (var i = 0; i < len; i++) {
          var w = Math.random() * 2 - 1;
          if (kind === 'brown') {
            last = (last + 0.02 * w) / 1.02;
            ch[i] = last * 3.0;
          } else {
            last = last * 0.65 + w * 0.35;
            ch[i] = last * 0.55;
          }
        }
        var src = ac.createBufferSource();
        src.buffer = buf;
        src.loop = true;

        var filter = ac.createBiquadFilter();
        filter.type = kind === 'brown' ? 'lowpass' : 'bandpass';
        filter.frequency.value = kind === 'brown' ? 420 : 1250;
        if (kind === 'rain') filter.Q.value = 0.65;

        var g = ac.createGain();
        g.gain.value = kind === 'brown' ? 0.42 : 0.28;
        src.connect(filter);
        filter.connect(g);
        g.connect(master);
        src.start();
        stopNodes = function () {
          try { src.stop(); } catch (_) {}
          src.disconnect();
          filter.disconnect();
          g.disconnect();
        };
        return;
      }

      if (kind === 'lofi') {
        var progressions = [
          [261.63, 329.63, 392.0, 493.88],
          [220.0, 261.63, 329.63, 392.0],
          [174.61, 220.0, 261.63, 329.63],
          [196.0, 246.94, 293.66, 329.63],
        ];
        var step = 0;
        var playChord = function () {
          if (!ctx || ctx.state === 'closed') return;
          var notes = progressions[step % progressions.length];
          step++;
          var t0 = ac.currentTime;
          notes.forEach(function (freq, ni) {
            var osc = ac.createOscillator();
            var lp = ac.createBiquadFilter();
            var g = ac.createGain();
            osc.type = 'triangle';
            osc.frequency.value = freq;
            lp.type = 'lowpass';
            lp.frequency.value = 950;
            g.gain.setValueAtTime(0.0001, t0 + ni * 0.04);
            g.gain.exponentialRampToValueAtTime(0.065, t0 + ni * 0.04 + 0.18);
            g.gain.exponentialRampToValueAtTime(0.0008, t0 + 3.6);
            osc.connect(lp);
            lp.connect(g);
            g.connect(master);
            osc.start(t0 + ni * 0.04);
            osc.stop(t0 + 3.7);
          });
        };
        playChord();
        chordTimer = setInterval(playChord, 3800);
        stopNodes = function () {
          if (chordTimer) { clearInterval(chordTimer); chordTimer = null; }
        };
        return;
      }

      var o1 = ac.createOscillator();
      var o2 = ac.createOscillator();
      var gA = ac.createGain();
      o1.type = 'sine';
      o2.type = 'sine';
      o1.frequency.value = 196;
      o2.frequency.value = 294;
      gA.gain.value = 0.08;
      o1.connect(gA);
      o2.connect(gA);
      gA.connect(master);
      o1.start();
      o2.start();
      stopNodes = function () {
        try { o1.stop(); o2.stop(); } catch (_) {}
        o1.disconnect();
        o2.disconnect();
        gA.disconnect();
      };
    }

    function setVolume(v) {
      if (master && ctx) master.gain.setTargetAtTime(Math.max(0, Math.min(1, Number(v))), ctx.currentTime, 0.04);
    }

    return { start: start, stop: stop, setVolume: setVolume };
  }

  var dom = {
    inited: false,
    fab: null,
    panel: null,
    audio: null,
    ambient: null,
    spotifyHost: null,
    spotifyIframe: null,
    listHost: null,
    searchInp: null,
    searchBtn: null,
    statusLine: null,
    nowTitle: null,
    nowSub: null,
    playBtn: null,
    seekInp: null,
    timeEl: null,
    volInp: null,
    loopBtn: null,
    tabBtns: {},
    queue: [],
    queueIdx: -1,
    seeking: false,
  };

  function toast(msg, type) {
    if (typeof window !== 'undefined' && window.App && typeof window.App.toast === 'function') {
      window.App.toast(msg, type);
    }
  }

  function loadPrefs() {
    try { return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {}; }
    catch (_) { return {}; }
  }

  function savePrefs(patch) {
    try {
      var cur = loadPrefs();
      Object.assign(cur, patch || {});
      localStorage.setItem(PREFS_KEY, JSON.stringify(cur));
    } catch (_) {}
  }

  var ctrl = createMusicController({
    onStrictLock: function (info) {
      hardStopMedia();
      if (typeof document !== 'undefined' && document.body) {
        document.body.classList.add('exam-strict');
      }
      renderPlayState();
      syncVisibility();
      if (info && info.wasActive && info.newlyLocked) {
        toast('Đã tự động tắt nhạc — không thể bật nhạc trong chế độ Thi nghiêm túc.', 'warn');
      }
    },
    onUnlock: function () {
      if (typeof document !== 'undefined' && document.body) {
        document.body.classList.remove('exam-strict');
      }
      syncVisibility();
    },
    onBlocked: function () {
      toast('Đang trong chế độ Thi nghiêm túc — tính năng nghe nhạc bị khóa.', 'err');
    },
    onStopAll: function () {
      hardStopMedia();
      renderPlayState();
    },
  });

  function hardStopMedia() {
    if (dom.audio) {
      try { dom.audio.pause(); } catch (_) {}
      try { dom.audio.removeAttribute('src'); dom.audio.load(); } catch (_) {}
    }
    if (dom.ambient) dom.ambient.stop();
    if (dom.spotifyIframe) {
      try { dom.spotifyIframe.src = 'about:blank'; } catch (_) {}
      dom.spotifyIframe.remove();
      dom.spotifyIframe = null;
    }
    if (dom.spotifyHost) dom.spotifyHost.hidden = true;
    ctrl.state.playing = false;
    ctrl.state.spotifyEmbedUrl = '';
  }

  function syncVisibility() {
    if (typeof document === 'undefined' || !dom.fab) return;
    var b = document.body;
    var isStrict = ctrl.isStrictLocked() || (b && b.classList.contains('exam-strict'));
    var isGate = !!(b && b.classList.contains('gate'));
    var hash = (typeof location !== 'undefined' && location.hash) || '';
    var hideRoute = isGate || isStrict || /^#\/(?:login|register|setup)\b/.test(hash);

    dom.fab.hidden = hideRoute;
    dom.fab.setAttribute('aria-disabled', String(isStrict));
    if (dom.panel) {
      if (hideRoute || !ctrl.state.open) {
        dom.panel.classList.remove('is-open');
        dom.panel.setAttribute('aria-hidden', 'true');
      } else {
        dom.panel.classList.add('is-open');
        dom.panel.setAttribute('aria-hidden', 'false');
      }
    }
  }

  function providerLabel(p) {
    if (p === 'zing') return 'Zing MP3';
    if (p === 'nct') return 'NhacCuaTui';
    if (p === 'spotify') return 'Spotify';
    return 'Tập trung';
  }

  function renderPlayState() {
    if (!dom.fab) return;
    var isPlaying = ctrl.state.playing || !!ctrl.state.spotifyEmbedUrl;
    dom.fab.classList.toggle('is-playing', isPlaying);
    var tr = ctrl.state.currentTrack;
    dom.fab.title = isPlaying && tr
      ? ('Đang phát: ' + tr.title + ' (Bấm để mở trình phát)')
      : 'Nghe nhạc ôn thi (Zing MP3 · NhacCuaTui · Spotify)';

    if (dom.nowTitle) dom.nowTitle.textContent = tr ? tr.title : 'Chưa chọn bài nhạc';
    if (dom.nowSub) dom.nowSub.textContent = tr ? (tr.artist + ' · ' + providerLabel(tr.provider)) : 'Chọn bài hoặc mở Spotify để vừa học vừa nghe';
    if (dom.playBtn) {
      dom.playBtn.textContent = ctrl.state.playing ? 'Tạm dừng' : 'Phát';
      dom.playBtn.disabled = !tr || tr.provider === 'spotify';
    }
    if (dom.loopBtn) dom.loopBtn.setAttribute('aria-pressed', String(ctrl.state.loop));
  }

  function setStatus(msg, isErr) {
    if (!dom.statusLine) return;
    dom.statusLine.textContent = msg || '';
    dom.statusLine.className = 'mt-music-status' + (isErr ? ' is-err' : '');
    dom.statusLine.hidden = !msg;
  }

  async function apiMusic(params) {
    var base = resolveMusicEndpoint();
    var qs = new URLSearchParams(params);
    var url = base + (base.indexOf('?') >= 0 ? '&' : '?') + qs.toString();
    var resp = await fetch(url, { method: 'GET' });
    var data = await resp.json().catch(function () { return null; });
    if (!resp.ok) {
      var errMsg = (data && data.error) || ('Máy chủ nhạc phản hồi HTTP ' + resp.status);
      var e = new Error(errMsg);
      e.data = data;
      e.status = resp.status;
      throw e;
    }
    return data;
  }

  function mountSpotifyEmbed(track) {
    if (!ctrl.assertUnlocked('play')) return;
    if (dom.audio) dom.audio.pause();
    if (dom.ambient) dom.ambient.stop();
    ctrl.startTrack(track);

    if (!dom.spotifyHost) return;
    dom.spotifyHost.hidden = false;
    if (!dom.spotifyIframe) {
      dom.spotifyIframe = document.createElement('iframe');
      dom.spotifyIframe.className = 'mt-music-spotify-frame';
      dom.spotifyIframe.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
      dom.spotifyIframe.loading = 'lazy';
      dom.spotifyHost.appendChild(dom.spotifyIframe);
    }
    if (dom.spotifyIframe.src !== track.embedUrl) {
      dom.spotifyIframe.src = track.embedUrl;
    }
    setStatus('Đang mở trình phát nhúng Spotify — bấm Play trên khung Spotify để nghe.', false);
    renderPlayState();
  }

  async function playQueueItem(idx) {
    if (!ctrl.assertUnlocked('play')) return;
    var item = dom.queue[idx];
    if (!item) return;
    dom.queueIdx = idx;
    renderTrackList(dom.queue);

    if (item.provider === 'ambient') {
      if (dom.audio) dom.audio.pause();
      if (dom.spotifyIframe) { dom.spotifyIframe.src = 'about:blank'; dom.spotifyIframe.remove(); dom.spotifyIframe = null; }
      if (dom.spotifyHost) dom.spotifyHost.hidden = true;
      ctrl.startTrack(item);
      dom.ambient.start(item.kind, ctrl.state.volume);
      if (dom.seekInp) { dom.seekInp.value = 0; dom.seekInp.disabled = true; }
      if (dom.timeEl) dom.timeEl.textContent = 'Liên tục';
      setStatus('Đang phát âm thanh tập trung ngoại tuyến.', false);
      renderPlayState();
      return;
    }

    if (item.provider === 'spotify') {
      if (item.embedUrl) mountSpotifyEmbed(item);
      else if (item.previewUrl) await playAudioDirect(item, item.previewUrl);
      return;
    }

    if (item.streamUrl) {
      await playAudioDirect(item, item.streamUrl);
      return;
    }

    setStatus('Đang lấy luồng phát từ ' + providerLabel(item.provider) + '…', false);
    try {
      var res = await apiMusic({ provider: item.provider, action: 'stream', id: item.id });
      if (!ctrl.assertUnlocked('play')) return;
      if (!res || !res.streamUrl) throw new Error('Không tìm thấy liên kết phát trực tiếp.');
      item.streamUrl = res.streamUrl;
      await playAudioDirect(item, res.streamUrl);
    } catch (e) {
      ctrl.state.playing = false;
      renderPlayState();
      setStatus(e.message || 'Không phát được bài này.', true);
      toast(e.message || 'Không phát được bài hát.', 'err');
    }
  }

  async function playAudioDirect(track, streamUrl) {
    if (!ctrl.assertUnlocked('play')) return;
    if (dom.ambient) dom.ambient.stop();
    if (dom.spotifyIframe) { dom.spotifyIframe.src = 'about:blank'; dom.spotifyIframe.remove(); dom.spotifyIframe = null; }
    if (dom.spotifyHost) dom.spotifyHost.hidden = true;

    if (!dom.audio) return;
    dom.audio.volume = ctrl.state.volume;
    dom.audio.loop = ctrl.state.loop;
    dom.audio.src = streamUrl;
    ctrl.startTrack(track);
    if (dom.seekInp) { dom.seekInp.disabled = false; dom.seekInp.value = 0; }
    try {
      await dom.audio.play();
      setStatus('', false);
    } catch (_) {
      ctrl.state.playing = false;
      setStatus('Trình duyệt chặn phát tự động hoặc luồng lỗi — hãy bấm Phát.', true);
    }
    renderPlayState();
  }

  function renderTrackList(list) {
    if (!dom.listHost) return;
    while (dom.listHost.firstChild) dom.listHost.removeChild(dom.listHost.firstChild);
    dom.queue = Array.isArray(list) ? list : [];

    if (!dom.queue.length) {
      var empty = document.createElement('div');
      empty.className = 'mt-music-empty small muted';
      empty.textContent = 'Nhập tên bài hát để tìm kiếm, dán link trực tiếp hoặc chọn gợi ý.';
      dom.listHost.appendChild(empty);
      return;
    }

    dom.queue.forEach(function (item, idx) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mt-music-item' + (dom.queueIdx === idx && (ctrl.state.playing || ctrl.state.spotifyEmbedUrl) ? ' is-active' : '');
      btn.onclick = function () { playQueueItem(idx); };

      var badge = document.createElement('span');
      badge.className = 'mt-music-thumb';
      if (item.thumb) {
        var img = document.createElement('img');
        img.src = item.thumb;
        img.alt = '';
        img.loading = 'lazy';
        badge.appendChild(img);
      } else {
        badge.textContent = item.provider === 'ambient' ? '🌿' : '♪';
      }

      var meta = document.createElement('span');
      meta.className = 'mt-music-meta';
      var tEl = document.createElement('b');
      tEl.textContent = item.title;
      var sEl = document.createElement('small');
      sEl.textContent = item.artist + (item.durationSec ? (' · ' + fmtTime(item.durationSec)) : '');
      meta.appendChild(tEl);
      meta.appendChild(sEl);

      btn.appendChild(badge);
      btn.appendChild(meta);
      if (item.isVip) {
        var vip = document.createElement('span');
        vip.className = 'tag warn';
        vip.textContent = 'VIP';
        btn.appendChild(vip);
      }
      dom.listHost.appendChild(btn);
    });
  }

  async function runSearchOrResolve() {
    var raw = dom.searchInp ? dom.searchInp.value.trim() : '';
    if (!raw) { loadTabDefaults(ctrl.state.activeTab); return; }

    var sp = parseSpotifyInput(raw);
    if (sp) {
      switchTab('spotify', true);
      renderTrackList([Object.assign({ title: 'Spotify (' + sp.mediaType + ')', artist: 'Spotify Link' }, sp)].concat(SPOTIFY_CURATED));
      playQueueItem(0);
      return;
    }
    var zg = parseZingInput(raw);
    var nct = parseNctInput(raw);
    if (zg || nct) {
      var prov = zg ? 'zing' : 'nct';
      switchTab(prov, true);
      setStatus('Đang phân tích liên kết ' + providerLabel(prov) + '…', false);
      try {
        var r = await apiMusic({ action: 'resolve', url: raw });
        if (r && r.item) { renderTrackList([r.item]); playQueueItem(0); }
      } catch (e) { setStatus(e.message, true); }
      return;
    }

    var tab = ctrl.state.activeTab;
    if (tab === 'ambient') {
      var qLow = raw.toLowerCase();
      var filt = AMBIENT_PRESETS.filter(function (x) { return (x.title + ' ' + x.artist).toLowerCase().indexOf(qLow) >= 0; });
      renderTrackList(filt.length ? filt : AMBIENT_PRESETS);
      return;
    }

    setStatus('Đang tìm "' + raw + '" trên ' + providerLabel(tab) + '…', false);
    try {
      var sr = await apiMusic({ provider: tab, action: 'search', q: raw });
      setStatus('', false);
      renderTrackList((sr && sr.items) || []);
      if (!sr || !sr.items || !sr.items.length) setStatus('Không tìm thấy bài phù hợp trên ' + providerLabel(tab) + '.', false);
    } catch (e2) {
      setStatus(e2.message || 'Chưa kết nối được cổng nhạc /api/music (hãy chọn Tab Spotify hoặc Tập trung).', true);
    }
  }

  async function loadTabDefaults(tab) {
    setStatus('', false);
    if (dom.spotifyHost) dom.spotifyHost.hidden = !(tab === 'spotify' && ctrl.state.spotifyEmbedUrl);
    if (tab === 'ambient') { renderTrackList(AMBIENT_PRESETS); return; }
    if (tab === 'spotify') { renderTrackList(SPOTIFY_CURATED); return; }

    setStatus('Đang tải gợi ý từ ' + providerLabel(tab) + '…', false);
    try {
      var res = await apiMusic({ provider: tab, action: 'chart' });
      setStatus('', false);
      renderTrackList((res && res.items) || []);
    } catch (e) {
      renderTrackList([]);
      setStatus(e.message || 'Cổng ' + providerLabel(tab) + ' cần backend /api/music (Vercel). Bạn vẫn có thể nghe Spotify & Tập trung ngay!', true);
    }
  }

  function switchTab(tab, skipAutoLoad) {
    ctrl.setTab(tab);
    savePrefs({ activeTab: tab });
    Object.keys(dom.tabBtns).forEach(function (k) { dom.tabBtns[k].setAttribute('aria-pressed', String(k === tab)); });
    if (dom.searchInp) {
      dom.searchInp.placeholder =
        tab === 'spotify'
          ? 'Tìm trên Spotify hoặc dán link open.spotify.com/...'
          : tab === 'zing'
            ? 'Tìm bài Zing MP3 hoặc dán link zingmp3.vn/...'
            : tab === 'nct'
              ? 'Tìm bài NhacCuaTui hoặc dán link nhaccuatui.com/...'
              : 'Lọc âm thanh tập trung ngoại tuyến…';
    }
    if (!skipAutoLoad) loadTabDefaults(tab);
  }

  function buildUI() {
    if (typeof document === 'undefined' || dom.fab) return;
    var prefs = loadPrefs();
    if (Number.isFinite(Number(prefs.volume))) ctrl.setVolume(Number(prefs.volume));
    if (typeof prefs.loop === 'boolean') ctrl.setLoop(prefs.loop);
    if (prefs.activeTab) ctrl.setTab(prefs.activeTab);

    dom.ambient = createAmbientEngine();
    dom.audio = document.createElement('audio');
    dom.audio.preload = 'none';
    dom.audio.addEventListener('timeupdate', function () {
      if (dom.seeking || !dom.audio.duration || !dom.seekInp) return;
      dom.seekInp.value = Math.round((dom.audio.currentTime / dom.audio.duration) * 100);
      if (dom.timeEl) dom.timeEl.textContent = fmtTime(dom.audio.currentTime) + ' / ' + fmtTime(dom.audio.duration);
    });
    dom.audio.addEventListener('ended', function () {
      if (!ctrl.state.loop && dom.queueIdx + 1 < dom.queue.length) playQueueItem(dom.queueIdx + 1);
      else if (!ctrl.state.loop) { ctrl.state.playing = false; renderPlayState(); }
    });
    dom.audio.addEventListener('error', function () {
      ctrl.state.playing = false;
      renderPlayState();
      setStatus('Không tải được luồng âm thanh (có thể link hết hạn hoặc bị chặn CORS).', true);
    });

    var fab = document.createElement('button');
    fab.id = 'mt-music-fab';
    fab.type = 'button';
    fab.className = 'mt-music-fab';
    fab.setAttribute('aria-label', 'Trình phát nhạc ôn thi');
    fab.innerHTML =
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>' +
      '<span class="mt-music-eq" aria-hidden="true"><i></i><i></i><i></i></span>';

    if (prefs.posLeft && prefs.posBottom) {
      fab.style.left = prefs.posLeft;
      fab.style.bottom = prefs.posBottom;
    }

    var drag = { active: false, moved: false, sx: 0, sy: 0, sl: 16, sb: 18 };
    fab.addEventListener('pointerdown', function (ev) {
      if (ctrl.isStrictLocked()) return;
      var rect = fab.getBoundingClientRect();
      drag.active = true; drag.moved = false;
      drag.sx = ev.clientX; drag.sy = ev.clientY;
      drag.sl = rect.left; drag.sb = window.innerHeight - rect.bottom;
    });
    window.addEventListener('pointermove', function (ev) {
      if (!drag.active) return;
      var dx = ev.clientX - drag.sx, dy = ev.clientY - drag.sy;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) drag.moved = true;
      if (!drag.moved) return;
      fab.style.left = Math.max(10, Math.min(window.innerWidth - 60, drag.sl + dx)) + 'px';
      fab.style.bottom = Math.max(12, Math.min(window.innerHeight - 60, drag.sb - dy)) + 'px';
    });
    window.addEventListener('pointerup', function () {
      if (!drag.active) return;
      drag.active = false;
      if (drag.moved) savePrefs({ posLeft: fab.style.left, posBottom: fab.style.bottom });
    });
    fab.addEventListener('click', function () {
      if (drag.moved) { drag.moved = false; return; }
      if (!ctrl.assertUnlocked('open')) return;
      if (ctrl.state.open) ctrl.closePanel(); else ctrl.openPanel();
      syncVisibility();
      if (ctrl.state.open && !dom.queue.length) loadTabDefaults(ctrl.state.activeTab);
    });

    var panel = document.createElement('section');
    panel.id = 'mt-music-panel';
    panel.className = 'mt-music-panel card';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Nhạc nền ôn thi');
    panel.setAttribute('aria-hidden', 'true');

    var head = document.createElement('div');
    head.className = 'mt-music-head';
    var hTitle = document.createElement('div');
    hTitle.className = 'mt-music-head-t';
    hTitle.innerHTML = '<b>Nhạc ôn thi</b><small>Tự tắt khi Thi nghiêm túc</small>';
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'hbtn';
    closeBtn.setAttribute('aria-label', 'Thu gọn trình phát nhạc');
    closeBtn.textContent = '×';
    closeBtn.onclick = function () { ctrl.closePanel(); syncVisibility(); };
    head.appendChild(hTitle); head.appendChild(closeBtn);
    panel.appendChild(head);

    var tabsRow = document.createElement('div');
    tabsRow.className = 'mt-music-tabs';
    tabsRow.setAttribute('role', 'tablist');
    [['spotify', 'Spotify'], ['zing', 'Zing MP3'], ['nct', 'NhacCuaTui'], ['ambient', 'Tập trung']].forEach(function (pair) {
      var tb = document.createElement('button');
      tb.type = 'button'; tb.className = 'mt-music-tab'; tb.textContent = pair[1];
      tb.setAttribute('aria-pressed', String(pair[0] === ctrl.state.activeTab));
      tb.onclick = function () { switchTab(pair[0]); };
      dom.tabBtns[pair[0]] = tb;
      tabsRow.appendChild(tb);
    });
    panel.appendChild(tabsRow);

    var searchRow = document.createElement('form');
    searchRow.className = 'mt-music-search';
    var inp = document.createElement('input');
    inp.type = 'text'; inp.placeholder = 'Tìm bài hát hoặc dán link…';
    inp.setAttribute('aria-label', 'Tìm bài hát hoặc dán liên kết nhạc');
    var goBtn = document.createElement('button');
    goBtn.type = 'submit'; goBtn.className = 'btn sm pri'; goBtn.textContent = 'Tìm';
    searchRow.appendChild(inp); searchRow.appendChild(goBtn);
    searchRow.onsubmit = function (ev) { ev.preventDefault(); runSearchOrResolve(); };
    dom.searchInp = inp; dom.searchBtn = goBtn;
    panel.appendChild(searchRow);

    var statusEl = document.createElement('div');
    statusEl.className = 'mt-music-status'; statusEl.hidden = true;
    dom.statusLine = statusEl;
    panel.appendChild(statusEl);

    var spHost = document.createElement('div');
    spHost.className = 'mt-music-spotify-host'; spHost.hidden = true;
    dom.spotifyHost = spHost;
    panel.appendChild(spHost);

    var listHost = document.createElement('div');
    listHost.className = 'mt-music-list';
    dom.listHost = listHost;
    panel.appendChild(listHost);

    var foot = document.createElement('div');
    foot.className = 'mt-music-foot';
    var nowRow = document.createElement('div');
    nowRow.className = 'mt-music-now';
    var nt = document.createElement('b'); nt.textContent = 'Chưa chọn bài nhạc';
    var ns = document.createElement('small'); ns.textContent = 'Chọn bài hoặc mở Spotify để vừa học vừa nghe';
    dom.nowTitle = nt; dom.nowSub = ns;
    nowRow.appendChild(nt); nowRow.appendChild(ns);
    foot.appendChild(nowRow);

    var seekRow = document.createElement('div');
    seekRow.className = 'mt-music-seek-row';
    var seek = document.createElement('input');
    seek.type = 'range'; seek.min = '0'; seek.max = '100'; seek.value = '0';
    seek.setAttribute('aria-label', 'Tua thời lượng');
    seek.addEventListener('pointerdown', function () { dom.seeking = true; });
    seek.addEventListener('change', function () {
      dom.seeking = false;
      if (dom.audio && dom.audio.duration) dom.audio.currentTime = (Number(seek.value) / 100) * dom.audio.duration;
    });
    var tm = document.createElement('small'); tm.textContent = '0:00';
    dom.seekInp = seek; dom.timeEl = tm;
    seekRow.appendChild(seek); seekRow.appendChild(tm);
    foot.appendChild(seekRow);

    var ctrlRow = document.createElement('div');
    ctrlRow.className = 'mt-music-ctrls';
    var prevB = document.createElement('button');
    prevB.type = 'button'; prevB.className = 'btn sm'; prevB.textContent = '⏮'; prevB.title = 'Bài trước';
    prevB.onclick = function () { if (dom.queueIdx > 0) playQueueItem(dom.queueIdx - 1); };

    var playB = document.createElement('button');
    playB.type = 'button'; playB.className = 'btn sm pri'; playB.textContent = 'Phát';
    playB.onclick = function () {
      if (!ctrl.assertUnlocked('play')) return;
      var tr = ctrl.state.currentTrack;
      if (!tr || tr.provider === 'spotify') return;
      if (tr.provider === 'ambient') {
        if (ctrl.state.playing) { dom.ambient.stop(); ctrl.state.playing = false; }
        else { dom.ambient.start(tr.kind, ctrl.state.volume); ctrl.state.playing = true; }
        renderPlayState();
        return;
      }
      if (dom.audio) {
        if (dom.audio.paused) dom.audio.play().then(function () { ctrl.state.playing = true; renderPlayState(); }).catch(function () {});
        else { dom.audio.pause(); ctrl.state.playing = false; renderPlayState(); }
      }
    };
    dom.playBtn = playB;

    var nextB = document.createElement('button');
    nextB.type = 'button'; nextB.className = 'btn sm'; nextB.textContent = '⏭'; nextB.title = 'Bài tiếp';
    nextB.onclick = function () { if (dom.queueIdx + 1 < dom.queue.length) playQueueItem(dom.queueIdx + 1); };

    var loopB = document.createElement('button');
    loopB.type = 'button'; loopB.className = 'btn sm'; loopB.textContent = '↻'; loopB.title = 'Lặp lại';
    loopB.setAttribute('aria-pressed', String(ctrl.state.loop));
    loopB.onclick = function () {
      ctrl.setLoop(!ctrl.state.loop);
      savePrefs({ loop: ctrl.state.loop });
      if (dom.audio) dom.audio.loop = ctrl.state.loop;
      renderPlayState();
    };
    dom.loopBtn = loopB;

    var vol = document.createElement('input');
    vol.type = 'range'; vol.className = 'mt-music-vol'; vol.min = '0'; vol.max = '1'; vol.step = '0.05';
    vol.value = String(ctrl.state.volume); vol.title = 'Âm lượng'; vol.setAttribute('aria-label', 'Âm lượng nhạc');
    vol.oninput = function () {
      var v = Number(vol.value);
      ctrl.setVolume(v); savePrefs({ volume: v });
      if (dom.audio) dom.audio.volume = v;
      if (dom.ambient) dom.ambient.setVolume(v);
    };
    dom.volInp = vol;

    ctrlRow.appendChild(prevB); ctrlRow.appendChild(playB); ctrlRow.appendChild(nextB);
    ctrlRow.appendChild(loopB); ctrlRow.appendChild(vol);
    foot.appendChild(ctrlRow);
    panel.appendChild(foot);

    dom.fab = fab; dom.panel = panel;
    document.body.appendChild(panel);
    document.body.appendChild(fab);
    switchTab(ctrl.state.activeTab, true);
    renderPlayState();
    syncVisibility();
  }

  function init() {
    if (dom.inited) return;
    dom.inited = true;
    buildUI();
  }

  return {
    SPOTIFY_CURATED: SPOTIFY_CURATED,
    AMBIENT_PRESETS: AMBIENT_PRESETS,
    parseSpotifyInput: parseSpotifyInput,
    parseZingInput: parseZingInput,
    parseNctInput: parseNctInput,
    resolveMusicEndpoint: resolveMusicEndpoint,
    createMusicController: createMusicController,
    init: init,
    setExamMode: function (mode) {
      var locked = ctrl.setExamMode(mode);
      syncVisibility();
      return locked;
    },
    isStrictLocked: function () { return ctrl.isStrictLocked(); },
    stopAllAudio: function () { ctrl.stopAll(); },
    syncVisibility: syncVisibility,
  };
});
