/* Trình phát nhạc nền ôn thi in-web (Zing MP3 v2 · NhacCuaTui Full · Spotify Web API/Embed · Playlist tài khoản · Tập trung).
   Nút nhạc đặt ngay dưới ảnh đại diện ở thanh đầu trang; TỰ ĐỘNG TẮT & KHÓA HOÀN TOÀN khi Thi nghiêm túc (strict). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MTMusic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PREFS_KEY = 'mt_music_prefs_v1';

  var SPOTIFY_CURATED = [
    {
      id: '37i9dQZF1DWWQRwui0ExPn',
      provider: 'spotify',
      mediaType: 'playlist',
      title: 'Lofi Beats — Ôn thi tập trung',
      artist: 'Spotify Editorial',
      embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DWWQRwui0ExPn?utm_source=generator&theme=0',
      externalUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn',
    },
    {
      id: '37i9dQZF1DX4sWSpwq3LiO',
      provider: 'spotify',
      mediaType: 'playlist',
      title: 'Peaceful Piano — Giải Toán sâu',
      artist: 'Spotify Editorial',
      embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX4sWSpwq3LiO?utm_source=generator&theme=0',
      externalUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO',
    },
    {
      id: '37i9dQZF1DWZeKCadgRdKQ',
      provider: 'spotify',
      mediaType: 'playlist',
      title: 'Deep Focus — Không lời',
      artist: 'Spotify Editorial',
      embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DWZeKCadgRdKQ?utm_source=generator&theme=0',
      externalUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWZeKCadgRdKQ',
    },
    {
      id: '37i9dQZF1DX8Uebhn9wzrS',
      provider: 'spotify',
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
    return {
      provider: 'zing',
      mediaType: /\/(?:album|playlist)\//i.test(s) ? 'playlist' : 'song',
      id: m[1].toUpperCase(),
      canonicalUrl: s,
    };
  }

  function parseNctInput(raw) {
    var s = String(raw || '').trim();
    var m = /^https?:\/\/(?:www\.|m\.|beta\.)?nhaccuatui\.com\/(?:bai-hat|playlist|nghe)\/[^?#]*?\.([A-Za-z0-9]{8,20})\.html/i.exec(s)
      || /^https?:\/\/(?:www\.|m\.|beta\.)?nhaccuatui\.com\/(?:bai-hat|playlist)\/[^/?#]+-([A-Za-z0-9]{8,20})\.html/i.exec(s);
    if (m) {
      return {
        provider: 'nct',
        mediaType: /\/playlist\//i.test(s) ? 'playlist' : 'song',
        id: m[1],
        canonicalUrl: s,
      };
    }
    var nuxtM = /^https?:\/\/(?:www\.|m\.|beta\.)?nhaccuatui\.com\/(playlist|album|song)\/([A-Za-z0-9]{8,24})(?:[/?#]|$)/i.exec(s);
    if (nuxtM) {
      var nType = nuxtM[1].toLowerCase();
      return {
        provider: 'nct',
        mediaType: nType === 'song' ? 'song' : 'playlist',
        isAlbum: nType === 'album',
        id: nuxtM[2],
        canonicalUrl: 'https://www.nhaccuatui.com/' + nType + '/' + nuxtM[2],
      };
    }
    return null;
  }

  function parseAccountInput(raw) {
    var s = String(raw || '').trim();
    if (!s) return null;
    var spU = /^https?:\/\/(?:open|play)\.spotify\.com\/(?:intl-[a-z]{2,5}\/)?user\/([A-Za-z0-9._-]{2,64})/i.exec(s)
      || /^spotify:user:([A-Za-z0-9._-]{2,64})$/i.exec(s);
    if (spU) return { provider: 'spotify', kind: 'user', id: spU[1] };
    var nctU = /^https?:\/\/(?:www\.|m\.|beta\.)?nhaccuatui\.com\/user\/([A-Za-z0-9._-]{2,64}?)(?:\.playlist)?\.html(?:[?#].*)?$/i.exec(s)
      || /^https?:\/\/(?:www\.|m\.|beta\.)?nhaccuatui\.com\/user\/([A-Za-z0-9._-]{2,64})(?:[/?#]|$)/i.exec(s);
    if (nctU) return { provider: 'nct', kind: 'user', id: nctU[1] };
    var parsed = parseSpotifyInput(s) || parseZingInput(s) || parseNctInput(s);
    return parsed ? Object.assign({ kind: parsed.mediaType }, parsed) : null;
  }

  function resolveMusicEndpoint(cfg, customServerUrl) {
    var overrideUrl = String(customServerUrl || '').trim();
    if (/^https?:\/\//i.test(overrideUrl)) return overrideUrl.replace(/\/+$/, '');
    cfg = cfg || (typeof window !== 'undefined' && window.MT_CONFIG) || {};
    var explicit = String(cfg.musicProxyUrl || '').trim();
    if (explicit) return explicit.replace(/\/+$/, '');
    var ai = String(cfg.aiProxyUrl || '').trim();
    if (/^https?:\/\//i.test(ai)) {
      return ai.replace(/\/ai\/?$/, '/music');
    }
    return '/music';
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
        if (['spotify', 'zing', 'nct', 'playlists', 'ambient'].indexOf(t) >= 0) state.activeTab = t;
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

  // ---------------- DOM UI & State ----------------
  var dom = {
    inited: false,
    fab: null,
    panel: null,
    audio: null,
    ambient: null,
    spotifyHost: null,
    spotifyIframe: null,
    listHost: null,
    searchForm: null,
    searchInp: null,
    searchBtn: null,
    plBox: null,
    plProvBtns: {},
    plProv: 'spotify',
    plInp: null,
    plChips: null,
    plServerInp: null,
    plTokenInp: null,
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

  function getSavedPlaylists() {
    var p = loadPrefs();
    return Array.isArray(p.savedPlaylists) ? p.savedPlaylists : [];
  }

  function addSavedPlaylist(pl) {
    if (!pl || !pl.id) return getSavedPlaylists();
    var list = getSavedPlaylists().filter(function (x) {
      return !(x && x.provider === pl.provider && x.id === pl.id);
    });
    list.unshift({
      provider: pl.provider,
      mediaType: 'playlist',
      id: pl.id,
      title: pl.title || 'Playlist',
      artist: pl.artist || providerLabel(pl.provider),
      thumb: pl.thumb || '',
      trackCount: Number(pl.trackCount) || 0,
      embedUrl: pl.embedUrl || '',
      externalUrl: pl.externalUrl || '',
    });
    var trimmed = list.slice(0, 24);
    savePrefs({ savedPlaylists: trimmed });
    return trimmed;
  }

  function removeSavedPlaylist(provider, id) {
    var trimmed = getSavedPlaylists().filter(function (x) {
      return !(x && x.provider === provider && x.id === id);
    });
    savePrefs({ savedPlaylists: trimmed });
    return trimmed;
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

  function mountFabToSlot() {
    if (typeof document === 'undefined' || !dom.fab || !document.body) return;
    var isFocus = document.body.classList.contains('focus');
    var slot = !isFocus ? document.getElementById('mt-music-slot') : null;
    if (slot) {
      if (dom.fab.parentNode !== slot) slot.appendChild(dom.fab);
      dom.fab.classList.add('is-under-avatar');
    } else {
      if (dom.fab.parentNode !== document.body) document.body.appendChild(dom.fab);
      dom.fab.classList.remove('is-under-avatar');
    }
  }

  function syncVisibility() {
    if (typeof document === 'undefined' || !dom.fab) return;
    mountFabToSlot();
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
    if (p === 'playlists') return 'Playlist';
    return 'Tập trung';
  }

  function renderPlayState() {
    if (!dom.fab) return;
    var isPlaying = ctrl.state.playing || !!ctrl.state.spotifyEmbedUrl;
    dom.fab.classList.toggle('is-playing', isPlaying);
    var tr = ctrl.state.currentTrack;
    dom.fab.title = isPlaying && tr
      ? ('Đang phát: ' + tr.title + ' (Bấm để mở trình phát)')
      : 'Nghe nhạc ôn thi (Spotify · Zing MP3 · NhacCuaTui)';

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
    var prefs = loadPrefs();
    var base = resolveMusicEndpoint(null, prefs.musicServerUrl);
    var qs = new URLSearchParams(params);
    var url = base + (base.indexOf('?') >= 0 ? '&' : '?') + qs.toString();
    var headers = {};
    if (prefs.spotifyToken && String(prefs.spotifyToken).trim().length >= 20) {
      headers['x-spotify-token'] = String(prefs.spotifyToken).trim();
    }
    var resp = await fetch(url, { method: 'GET', headers: headers });
    if (resp.status === 404 && base.indexOf('/api/music') >= 0) {
      resp = await fetch('/music?' + qs.toString(), { method: 'GET', headers: headers });
    }
    var data = await resp.json().catch(function () { return null; });
    if (!resp.ok) {
      var errMsg = (data && data.error) || (
        resp.status === 404
          ? 'Không tìm thấy cổng /music (HTTP 404). Hãy chạy bằng "npm run dev", triển khai lên Vercel có thư mục api/, hoặc dán URL máy chủ ở mục Playlist -> Cài đặt máy chủ.'
          : ('Máy chủ nhạc phản hồi HTTP ' + resp.status)
      );
      if (resp.status === 404 && data && data.error === 'Không tìm thấy') {
        errMsg = 'Không tìm thấy cổng /music (HTTP 404). Hãy chạy bằng "npm run dev" hoặc triển khai Vercel có api/music.js.';
      }
      var e = new Error(errMsg);
      e.data = data;
      e.status = resp.status;
      e.isMissingEndpoint = resp.status === 404;
      throw e;
    }
    return data;
  }

  async function fetchSpotifyDirect(apiPath, userToken) {
    var tok = String(userToken || '').replace(/^Bearer\s+/i, '').trim();
    if (tok.length < 20) return null;
    var resp = await fetch('https://api.spotify.com/v1/' + apiPath.replace(/^\/+/, ''), {
      headers: { authorization: 'Bearer ' + tok, accept: 'application/json' },
    });
    if (!resp.ok) {
      var err = new Error('Spotify API trả về HTTP ' + resp.status);
      err.status = resp.status;
      throw err;
    }
    return resp.json();
  }

  function normalizeSpotifyPlBrowser(pl) {
    if (!pl || !pl.id) return null;
    var imgs = pl.images || [];
    return {
      provider: 'spotify',
      mediaType: 'playlist',
      id: pl.id,
      title: String(pl.name || 'Playlist Spotify').trim(),
      artist: String((pl.owner && (pl.owner.display_name || pl.owner.id)) || 'Spotify').trim(),
      thumb: (imgs[0] && imgs[0].url) || '',
      trackCount: Number((pl.tracks && pl.tracks.total) || 0) || 0,
      embedUrl: 'https://open.spotify.com/embed/playlist/' + pl.id + '?utm_source=generator&theme=0',
      externalUrl: (pl.external_urls && pl.external_urls.spotify) || ('https://open.spotify.com/playlist/' + pl.id),
    };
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

  async function loadPlaylistTracks(plItem) {
    if (!plItem) return;
    if (plItem.provider === 'spotify') {
      var spTrack = Object.assign({
        provider: 'spotify',
        mediaType: 'playlist',
        embedUrl: plItem.embedUrl || ('https://open.spotify.com/embed/playlist/' + plItem.id + '?utm_source=generator&theme=0'),
      }, plItem);
      switchTab('spotify', true);
      renderTrackList([spTrack].concat(SPOTIFY_CURATED));
      mountSpotifyEmbed(spTrack);
      return;
    }
    setStatus('Đang tải danh sách bài từ playlist "' + plItem.title + '"…', false);
    try {
      var r = await apiMusic({ provider: plItem.provider, action: 'playlist', id: plItem.id });
      var songs = (r && r.items) || [];
      if (!songs.length) {
        setStatus('Playlist này chưa có bài hát công khai.', true);
        return;
      }
      setStatus('Đã nạp playlist "' + (r.title || plItem.title) + '" (' + songs.length + ' bài).', false);
      renderTrackList(songs);
      playQueueItem(0);
    } catch (e) {
      setStatus(e.message || 'Không tải được bài hát trong playlist.', true);
    }
  }

  async function playQueueItem(idx) {
    if (!ctrl.assertUnlocked('play')) return;
    var item = dom.queue[idx];
    if (!item) return;

    if (item.mediaType === 'playlist' && item.provider !== 'spotify') {
      await loadPlaylistTracks(item);
      return;
    }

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
      else if (item.streamUrl || item.previewUrl) await playAudioDirect(item, item.streamUrl || item.previewUrl);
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
      if (!e.isMissingEndpoint) toast(e.message || 'Không phát được bài hát.', 'err');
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

  function renderTrackList(list, opts) {
    opts = opts || {};
    if (!dom.listHost) return;
    while (dom.listHost.firstChild) dom.listHost.removeChild(dom.listHost.firstChild);
    dom.queue = Array.isArray(list) ? list : [];

    if (!dom.queue.length) {
      var empty = document.createElement('div');
      empty.className = 'mt-music-empty small muted';
      empty.textContent = opts.emptyText || 'Nhập tên bài hát để tìm kiếm, dán link trực tiếp hoặc chọn gợi ý.';
      dom.listHost.appendChild(empty);
      return;
    }

    var savedMap = {};
    getSavedPlaylists().forEach(function (sp) {
      savedMap[sp.provider + ':' + sp.id] = true;
    });

    dom.queue.forEach(function (item, idx) {
      if (item && item._section) {
        var hdr = document.createElement('div');
        hdr.className = 'mt-music-sect';
        hdr.textContent = item._section;
        dom.listHost.appendChild(hdr);
        return;
      }

      var row = document.createElement('div');
      row.className = 'mt-music-item-row';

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
        badge.textContent = item.provider === 'ambient' ? '🌿' : (item.mediaType === 'playlist' ? '☰' : '♪');
      }

      var meta = document.createElement('span');
      meta.className = 'mt-music-meta';
      var tEl = document.createElement('b');
      tEl.textContent = item.title;
      var sEl = document.createElement('small');
      var subExtra = item.trackCount ? (' · ' + item.trackCount + ' bài') : (item.durationSec ? (' · ' + fmtTime(item.durationSec)) : '');
      sEl.textContent = (item.artist || providerLabel(item.provider)) + subExtra;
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
      row.appendChild(btn);

      if (item.mediaType === 'playlist') {
        var key = item.provider + ':' + item.id;
        var actBtn = document.createElement('button');
        actBtn.type = 'button';
        actBtn.className = 'mt-music-item-act';
        if (item._savedRow) {
          actBtn.textContent = 'Xóa';
          actBtn.title = 'Xóa khỏi danh sách đã lưu';
          actBtn.onclick = function () {
            removeSavedPlaylist(item.provider, item.id);
            renderSavedPlaylistsIntoQueue();
          };
        } else {
          actBtn.textContent = savedMap[key] ? 'Đã lưu' : 'Lưu';
          actBtn.disabled = !!savedMap[key];
          actBtn.onclick = function () {
            addSavedPlaylist(item);
            actBtn.textContent = 'Đã lưu';
            actBtn.disabled = true;
            toast('Đã lưu playlist "' + item.title + '" vào máy!', 'ok');
          };
        }
        row.appendChild(actBtn);
      }

      dom.listHost.appendChild(row);
    });
  }

  function renderSavedPlaylistsIntoQueue(fetchedItems) {
    var saved = getSavedPlaylists().map(function (pl) {
      return Object.assign({}, pl, { _savedRow: true });
    });
    var rows = [];
    if (Array.isArray(fetchedItems) && fetchedItems.length) {
      rows.push({ _section: 'Playlist từ tài khoản' });
      rows = rows.concat(fetchedItems);
    }
    if (saved.length) {
      rows.push({ _section: 'Playlist đã lưu của bạn (' + saved.length + ')' });
      rows = rows.concat(saved);
    } else if (!rows.length) {
      rows = SPOTIFY_CURATED.map(function (s) { return Object.assign({}, s); });
    }
    renderTrackList(rows, {
      emptyText: 'Chọn Spotify / Zing MP3 / NhacCuaTui rồi nhập User ID, link hồ sơ hoặc link playlist để nạp.',
    });
  }

  async function fetchAccountPlaylists() {
    var prov = dom.plProv || 'spotify';
    var raw = dom.plInp ? dom.plInp.value.trim() : '';
    var prefs = loadPrefs();
    var acct = parseAccountInput(raw);
    if (acct && acct.provider && ['spotify', 'zing', 'nct'].indexOf(acct.provider) >= 0) {
      prov = acct.provider;
      setPlaylistProvider(prov);
    }

    if (!raw && !(prov === 'spotify' && prefs.spotifyToken && prefs.spotifyToken.length >= 20)) {
      setStatus('Hãy nhập tên playlist, User ID hoặc dán link hồ sơ / playlist để tải.', true);
      return;
    }

    setStatus('Đang tải playlist từ ' + providerLabel(prov) + '…', false);
    try {
      var kind = acct && (acct.kind || acct.mediaType);
      var params = { provider: prov, action: 'playlists' };
      if (kind === 'user') params.user = acct.id;
      else if (kind === 'playlist' || kind === 'album') params.url = raw;
      else if (prov === 'spotify') params.user = raw || 'me';
      else params.q = raw;

      var r = await apiMusic(params);
      if (r && Array.isArray(r.tracks) && r.tracks.length && r.items && r.items[0]) {
        addSavedPlaylist(r.items[0]);
        setStatus('Đã nạp playlist "' + r.items[0].title + '" (' + r.tracks.length + ' bài).', false);
        renderTrackList(r.tracks);
        playQueueItem(0);
        return;
      }
      var items = (r && r.items) || [];
      if (items.length === 1 && prov === 'spotify' && (kind === 'playlist' || kind === 'album')) {
        addSavedPlaylist(items[0]);
        renderSavedPlaylistsIntoQueue(items);
        mountSpotifyEmbed(items[0]);
        return;
      }
      if (r && r.note) {
        setStatus(r.note, !items.length);
      } else {
        setStatus(
          items.length
            ? ('Tìm thấy ' + items.length + ' playlist trên ' + providerLabel(prov) + '.')
            : ('Không tìm thấy playlist công khai trên ' + providerLabel(prov) + '.'),
          !items.length
        );
      }
      renderSavedPlaylistsIntoQueue(items);
    } catch (e) {
      // Browser fallback for Spotify if user supplied a Spotify Access Token directly
      if (prov === 'spotify' && prefs.spotifyToken && prefs.spotifyToken.length >= 20) {
        try {
          var targetUser = (acct && acct.provider === 'spotify' && (acct.kind === 'user') && acct.id) || (raw && raw.toLowerCase() !== 'me' ? raw : '');
          var spData = await fetchSpotifyDirect(
            targetUser ? ('users/' + encodeURIComponent(targetUser) + '/playlists?limit=30') : 'me/playlists?limit=30',
            prefs.spotifyToken
          );
          var spItems = ((spData && spData.items) || []).map(normalizeSpotifyPlBrowser).filter(Boolean);
          setStatus(spItems.length ? ('Đã tải ' + spItems.length + ' playlist trực tiếp từ Spotify.') : 'Tài khoản chưa có playlist công khai.', !spItems.length);
          renderSavedPlaylistsIntoQueue(spItems);
          return;
        } catch (spErr) {
          setStatus(spErr.message || e.message, true);
          return;
        }
      }
      // Fallback: if user pasted a direct Spotify playlist link while offline from /music
      var spDirect = parseSpotifyInput(raw);
      if (spDirect) {
        var directPl = Object.assign({ title: 'Playlist Spotify đã dán', artist: 'Spotify Link' }, spDirect);
        addSavedPlaylist(directPl);
        renderSavedPlaylistsIntoQueue([directPl]);
        mountSpotifyEmbed(directPl);
        return;
      }
      setStatus(e.message || 'Không tải được playlist.', true);
    }
  }

  async function runSearchOrResolve() {
    var raw = dom.searchInp ? dom.searchInp.value.trim() : '';
    if (!raw) { loadTabDefaults(ctrl.state.activeTab); return; }

    var acct = parseAccountInput(raw);
    if (acct && acct.kind === 'user') {
      switchTab('playlists', true);
      setPlaylistProvider(acct.provider);
      if (dom.plInp) dom.plInp.value = raw;
      fetchAccountPlaylists();
      return;
    }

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
        if (r && r.item) {
          renderTrackList([r.item]);
          playQueueItem(0);
        } else if (r && Array.isArray(r.items) && r.items.length) {
          renderTrackList(r.items);
          playQueueItem(0);
          setStatus('Đã nạp playlist "' + (r.title || providerLabel(prov)) + '" (' + r.items.length + ' bài).', false);
        }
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
      renderTrackList((sr && sr.items) || []);
      if (!sr || !sr.items || !sr.items.length) setStatus('Không tìm thấy bài phù hợp trên ' + providerLabel(tab) + '.', false);
      else setStatus((sr && sr.note) || '', false);
    } catch (e2) {
      var prefs = loadPrefs();
      if (tab === 'spotify' && prefs.spotifyToken && prefs.spotifyToken.length >= 20) {
        try {
          var sRes = await fetchSpotifyDirect('search?q=' + encodeURIComponent(raw) + '&type=track,playlist&limit=8&market=VN', prefs.spotifyToken);
          var trs = ((sRes && sRes.tracks && sRes.tracks.items) || []).map(function (t) {
            return {
              provider: 'spotify',
              id: t.id,
              mediaType: 'track',
              title: t.name,
              artist: (t.artists || []).map(function (a) { return a.name; }).join(', ') || 'Spotify',
              thumb: (t.album && t.album.images && t.album.images[0] && t.album.images[0].url) || '',
              durationSec: t.duration_ms ? Math.round(t.duration_ms / 1000) : 0,
              embedUrl: 'https://open.spotify.com/embed/track/' + t.id + '?utm_source=generator&theme=0',
            };
          });
          var pls = ((sRes && sRes.playlists && sRes.playlists.items) || []).map(normalizeSpotifyPlBrowser).filter(Boolean);
          setStatus('', false);
          renderTrackList(trs.concat(pls));
          return;
        } catch (_) {}
      }
      if (tab === 'spotify' && e2.isMissingEndpoint) {
        var ql = raw.toLowerCase();
        var pool = SPOTIFY_CURATED.concat(getSavedPlaylists().filter(function (x) { return x.provider === 'spotify'; }));
        var matches = pool.filter(function (x) { return (x.title + ' ' + x.artist).toLowerCase().indexOf(ql) >= 0; });
        renderTrackList(matches.length ? matches : pool);
        setStatus('Tìm kiếm trực tuyến Spotify cần cổng /music (hoặc nhập Spotify Token ở tab Playlist). Hiện có thể dán trực tiếp link open.spotify.com/... để phát ngay!', false);
        return;
      }
      setStatus(e2.message || 'Chưa kết nối được cổng nhạc /music (hãy chọn Tab Spotify hoặc Tập trung).', true);
    }
  }

  async function loadTabDefaults(tab) {
    setStatus('', false);
    if (dom.spotifyHost) dom.spotifyHost.hidden = !(tab === 'spotify' && ctrl.state.spotifyEmbedUrl);
    if (dom.searchForm) dom.searchForm.hidden = (tab === 'playlists');
    if (dom.plBox) dom.plBox.hidden = (tab !== 'playlists');

    if (tab === 'ambient') { renderTrackList(AMBIENT_PRESETS); return; }
    if (tab === 'spotify') {
      var spSaved = getSavedPlaylists().filter(function (x) { return x.provider === 'spotify'; });
      renderTrackList(spSaved.concat(SPOTIFY_CURATED));
      return;
    }
    if (tab === 'playlists') {
      renderSavedPlaylistsIntoQueue();
      return;
    }

    setStatus('Đang tải gợi ý từ ' + providerLabel(tab) + '…', false);
    try {
      var res = await apiMusic({ provider: tab, action: 'chart' });
      setStatus('', false);
      renderTrackList((res && res.items) || []);
    } catch (e) {
      renderTrackList([]);
      setStatus(e.message || 'Cổng ' + providerLabel(tab) + ' cần triển khai /music (Vercel). Bạn vẫn có thể nghe Spotify & Tập trung ngay!', true);
    }
  }

  function setPlaylistProvider(prov) {
    dom.plProv = prov;
    Object.keys(dom.plProvBtns).forEach(function (k) {
      dom.plProvBtns[k].setAttribute('aria-pressed', String(k === prov));
    });
    if (dom.plInp) {
      dom.plInp.placeholder = prov === 'spotify'
        ? 'Dán link playlist / hồ sơ open.spotify.com/... hoặc User ID'
        : prov === 'zing'
          ? 'Dán link playlist zingmp3.vn/... hoặc nhập tên playlist (VD: lofi, chill)'
          : 'Dán link nhaccuatui.com/playlist/... hoặc nhập tên playlist (VD: lofi, piano)';
    }
    if (dom.plChips) {
      dom.plChips.hidden = !(prov === 'nct' || prov === 'zing');
    }
  }

  function switchTab(tab, skipAutoLoad) {
    ctrl.setTab(tab);
    savePrefs({ activeTab: tab });
    Object.keys(dom.tabBtns).forEach(function (k) { dom.tabBtns[k].setAttribute('aria-pressed', String(k === tab)); });
    if (dom.searchForm) dom.searchForm.hidden = (tab === 'playlists');
    if (dom.plBox) dom.plBox.hidden = (tab !== 'playlists');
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

    // Nút nhạc gắn ngay dưới ảnh đại diện người dùng (#mt-music-slot)
    var fab = document.createElement('button');
    fab.id = 'mt-music-fab';
    fab.type = 'button';
    fab.className = 'mt-music-fab';
    fab.setAttribute('aria-label', 'Trình phát nhạc ôn thi');
    fab.innerHTML =
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>' +
      '<span class="mt-music-eq" aria-hidden="true"><i></i><i></i><i></i></span>';

    fab.addEventListener('click', function () {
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
    hTitle.innerHTML = '<b>Nhạc ôn thi & Playlist</b><small>Tự tắt khi Thi nghiêm túc</small>';
    var headActs = document.createElement('div');
    headActs.className = 'row';
    headActs.style.gap = '6px';
    var bgQuickBtn = document.createElement('button');
    bgQuickBtn.type = 'button';
    bgQuickBtn.className = 'btn sm';
    bgQuickBtn.textContent = 'Ảnh nền';
    bgQuickBtn.title = 'Tùy chỉnh ảnh nền & độ mờ trang';
    bgQuickBtn.onclick = function () {
      if (typeof window !== 'undefined' && window.MTUserPalette && window.MTUserPalette.openModal) {
        window.MTUserPalette.openModal('bg');
      }
    };
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'hbtn';
    closeBtn.setAttribute('aria-label', 'Thu gọn trình phát nhạc');
    closeBtn.textContent = '×';
    closeBtn.onclick = function () { ctrl.closePanel(); syncVisibility(); };
    headActs.appendChild(bgQuickBtn); headActs.appendChild(closeBtn);
    head.appendChild(hTitle); head.appendChild(headActs);
    panel.appendChild(head);

    var tabsRow = document.createElement('div');
    tabsRow.className = 'mt-music-tabs';
    tabsRow.setAttribute('role', 'tablist');
    [['spotify', 'Spotify'], ['zing', 'Zing MP3'], ['nct', 'NhacCuaTui'], ['playlists', 'Playlist'], ['ambient', 'Tập trung']].forEach(function (pair) {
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
    inp.type = 'text'; inp.placeholder = 'Tìm bài hát hoặc dán link nhạc…';
    inp.setAttribute('aria-label', 'Tìm bài hát hoặc dán liên kết nhạc');
    var goBtn = document.createElement('button');
    goBtn.type = 'submit'; goBtn.className = 'btn sm pri'; goBtn.textContent = 'Tìm';
    searchRow.appendChild(inp); searchRow.appendChild(goBtn);
    searchRow.onsubmit = function (ev) { ev.preventDefault(); runSearchOrResolve(); };
    dom.searchForm = searchRow; dom.searchInp = inp; dom.searchBtn = goBtn;
    panel.appendChild(searchRow);

    // Tab Playlist tài khoản (Spotify / Zing MP3 / NhacCuaTui)
    var plBox = document.createElement('div');
    plBox.className = 'mt-music-pl-box';
    plBox.hidden = true;
    var plProvRow = document.createElement('div');
    plProvRow.className = 'mt-pl-providers';
    [['spotify', 'Spotify'], ['zing', 'Zing MP3'], ['nct', 'NhacCuaTui']].forEach(function (pair) {
      var pb = document.createElement('button');
      pb.type = 'button'; pb.className = 'mt-pl-prov-btn'; pb.textContent = pair[1];
      pb.setAttribute('aria-pressed', String(pair[0] === dom.plProv));
      pb.onclick = function () { setPlaylistProvider(pair[0]); };
      dom.plProvBtns[pair[0]] = pb;
      plProvRow.appendChild(pb);
    });
    plBox.appendChild(plProvRow);

    var plForm = document.createElement('form');
    plForm.className = 'mt-pl-row';
    var plInp = document.createElement('input');
    plInp.type = 'text';
    plInp.setAttribute('aria-label', 'Tài khoản hoặc liên kết playlist');
    var plGoBtn = document.createElement('button');
    plGoBtn.type = 'submit'; plGoBtn.className = 'btn sm pri'; plGoBtn.textContent = 'Tải playlist';
    plForm.appendChild(plInp); plForm.appendChild(plGoBtn);
    plForm.onsubmit = function (ev) { ev.preventDefault(); fetchAccountPlaylists(); };
    dom.plInp = plInp;
    plBox.appendChild(plForm);

    var plChips = document.createElement('div');
    plChips.className = 'mt-pl-chips';
    ['Lofi ôn thi', 'Piano không lời', 'Nhạc trẻ Chill', 'Sơn Tùng'].forEach(function (kw) {
      var cb = document.createElement('button');
      cb.type = 'button';
      cb.className = 'mt-pl-chip';
      cb.textContent = kw;
      cb.onclick = function () {
        if (dom.plInp) dom.plInp.value = kw;
        fetchAccountPlaylists();
      };
      plChips.appendChild(cb);
    });
    dom.plChips = plChips;
    plBox.appendChild(plChips);

    var plSettings = document.createElement('details');
    plSettings.className = 'mt-pl-settings';
    var plSum = document.createElement('summary');
    plSum.textContent = 'Cài đặt máy chủ nhạc (/music) & Spotify Token';
    var plBody = document.createElement('div');
    plBody.className = 'mt-pl-settings-body';
    var srvInp = document.createElement('input');
    srvInp.type = 'url';
    srvInp.placeholder = 'URL máy chủ nhạc (VD: https://ten-web.vercel.app/music) — để trống = tự động';
    srvInp.value = prefs.musicServerUrl || '';
    var tokInp = document.createElement('input');
    tokInp.type = 'password';
    tokInp.placeholder = 'Spotify Access Token (tùy chọn — để lấy playlist riêng tư /v1/me/playlists)';
    tokInp.value = prefs.spotifyToken || '';
    var saveCfgBtn = document.createElement('button');
    saveCfgBtn.type = 'button'; saveCfgBtn.className = 'btn sm'; saveCfgBtn.textContent = 'Lưu cài đặt kết nối';
    saveCfgBtn.onclick = function () {
      savePrefs({
        musicServerUrl: srvInp.value.trim(),
        spotifyToken: tokInp.value.trim(),
      });
      toast('Đã lưu cấu hình máy chủ nhạc & Spotify Token!', 'ok');
    };
    dom.plServerInp = srvInp;
    dom.plTokenInp = tokInp;
    plBody.appendChild(srvInp);
    plBody.appendChild(tokInp);
    plBody.appendChild(saveCfgBtn);
    plSettings.appendChild(plSum);
    plSettings.appendChild(plBody);
    plBox.appendChild(plSettings);
    dom.plBox = plBox;
    panel.appendChild(plBox);
    setPlaylistProvider('spotify');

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
    mountFabToSlot();
    if (typeof window !== 'undefined' && window.App && typeof window.App.onHeaderRender === 'function') {
      window.App.onHeaderRender(syncVisibility);
    }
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
    parseAccountInput: parseAccountInput,
    resolveMusicEndpoint: resolveMusicEndpoint,
    createMusicController: createMusicController,
    openMusicPanel: function () {
      if (!ctrl.assertUnlocked('open')) return false;
      ctrl.openPanel();
      syncVisibility();
      if (!dom.queue.length) loadTabDefaults(ctrl.state.activeTab);
      return true;
    },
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
