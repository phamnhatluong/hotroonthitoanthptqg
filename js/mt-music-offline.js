/* Kho nhạc Offline & Playlist tự tạo trong trình duyệt (IndexedDB Blob storage theo từng tài khoản).
   Hỗ trợ tải tệp nhạc từ máy (.mp3, .m4a, .wav, .ogg, .flac, .aac, .webm, .opus), lưu bài hát online (NCT/Zing/Deezer) về nghe ngoại tuyến và tự tạo playlist. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MTMusicOffline = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DB_NAME = 'mt_offline_music_v1';
  var DB_VERSION = 1;
  var STORE_TRACKS = 'tracks';
  var STORE_PLAYLISTS = 'playlists';
  var MAX_FILE_BYTES = 30 * 1024 * 1024;
  var ALLOWED_EXT_RE = /\.(mp3|m4a|wav|ogg|flac|aac|webm|opus)$/i;

  function sanitizeUid(uid) {
    var s = String(uid || '').trim();
    if (!s) return 'guest';
    return s.replace(/[^a-zA-Z0-9_:@.-]/g, '_').slice(0, 96) || 'guest';
  }

  function formatBytes(bytes) {
    var b = Math.max(0, Number(bytes) || 0);
    if (b >= 1024 * 1024) return (b / (1024 * 1024)).toFixed(1) + ' MB';
    if (b >= 1024) return Math.round(b / 1024) + ' KB';
    return b + ' B';
  }

  function parseAudioFilename(filename) {
    var raw = String(filename || 'Nhạc tải lên').trim();
    var base = raw.replace(/\.[a-z0-9]{1,8}$/i, '').replace(/[_]+/g, ' ').trim() || 'Nhạc tải lên';
    var sep = base.indexOf(' - ');
    if (sep > 0 && sep < base.length - 3) {
      var artist = base.slice(0, sep).trim().slice(0, 80);
      var title = base.slice(sep + 3).trim().slice(0, 120);
      if (artist && title) return { title: title, artist: artist };
    }
    return { title: base.slice(0, 120), artist: 'Nhạc của tôi' };
  }

  function isSupportedAudioFile(file) {
    if (!file || typeof file !== 'object') return false;
    if (/^audio\//i.test(String(file.type || ''))) return true;
    return ALLOWED_EXT_RE.test(String(file.name || ''));
  }

  function uidNow(prefix) {
    return (prefix || 'mt') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function stripTrackBlob(rec) {
    if (!rec) return null;
    return {
      id: rec.id,
      ownerUid: rec.ownerUid,
      provider: 'offline',
      mediaType: 'song',
      isOffline: true,
      title: rec.title || 'Nhạc Offline',
      artist: rec.artist || 'Nhạc của tôi',
      source: rec.source || 'upload',
      sourceId: rec.sourceId || '',
      mimeType: rec.mimeType || 'audio/mpeg',
      sizeBytes: Number(rec.sizeBytes) || 0,
      durationSec: Number(rec.durationSec) || 0,
      thumb: rec.thumb || '',
      createdAt: Number(rec.createdAt) || 0,
    };
  }

  function probeAudioDuration(file) {
    if (typeof Audio !== 'function' || typeof URL !== 'object' || typeof URL.createObjectURL !== 'function') {
      return Promise.resolve(0);
    }
    return new Promise(function (resolve) {
      var done = false;
      var url = '';
      var timer = null;
      var finish = function (sec) {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        if (url) try { URL.revokeObjectURL(url); } catch (_) {}
        resolve(Number.isFinite(sec) && sec > 0 ? Math.round(sec) : 0);
      };
      try {
        url = URL.createObjectURL(file);
        var a = new Audio();
        a.preload = 'metadata';
        a.onloadedmetadata = function () { finish(a.duration); };
        a.onerror = function () { finish(0); };
        timer = setTimeout(function () { finish(0); }, 1500);
        a.src = url;
      } catch (_) {
        finish(0);
      }
    });
  }

  function createMemoryBackend() {
    var stores = {
      tracks: new Map(),
      playlists: new Map(),
    };
    return {
      getAll: function (storeName) {
        var m = stores[storeName];
        return Promise.resolve(m ? Array.from(m.values()).map(function (v) { return Object.assign({}, v); }) : []);
      },
      get: function (storeName, id) {
        var m = stores[storeName];
        var v = m ? m.get(id) : null;
        return Promise.resolve(v ? Object.assign({}, v) : null);
      },
      put: function (storeName, record) {
        var m = stores[storeName];
        if (!m || !record || !record.id) return Promise.reject(new Error('Invalid store record'));
        m.set(record.id, Object.assign({}, record));
        return Promise.resolve(record);
      },
      del: function (storeName, id) {
        var m = stores[storeName];
        if (m) m.delete(id);
        return Promise.resolve();
      },
    };
  }

  function createIdbBackend(indexedDBImpl) {
    var idb = indexedDBImpl || (typeof indexedDB !== 'undefined' ? indexedDB : null);
    var dbPromise = null;

    function openDb() {
      if (!idb) return Promise.reject(new Error('Trình duyệt không hỗ trợ IndexedDB để lưu nhạc Offline.'));
      if (dbPromise) return dbPromise;
      dbPromise = new Promise(function (resolve, reject) {
        var req = idb.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = function () {
          var db = req.result;
          if (!db.objectStoreNames.contains(STORE_TRACKS)) {
            db.createObjectStore(STORE_TRACKS, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(STORE_PLAYLISTS)) {
            db.createObjectStore(STORE_PLAYLISTS, { keyPath: 'id' });
          }
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () {
          dbPromise = null;
          reject(req.error || new Error('Không mở được kho IndexedDB.'));
        };
      });
      return dbPromise;
    }

    function runTx(storeName, mode, fn) {
      return openDb().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(storeName, mode);
          var store = tx.objectStore(storeName);
          var req = fn(store);
          var result;
          if (req && typeof req === 'object' && 'onsuccess' in req) {
            req.onsuccess = function () { result = req.result; };
            req.onerror = function () { reject(req.error || new Error('Lỗi đọc/ghi IndexedDB.')); };
          }
          tx.oncomplete = function () { resolve(result); };
          tx.onerror = function () { reject(tx.error || new Error('Giao dịch IndexedDB thất bại.')); };
        });
      });
    }

    return {
      getAll: function (storeName) {
        return runTx(storeName, 'readonly', function (s) { return s.getAll(); }).then(function (rows) {
          return Array.isArray(rows) ? rows : [];
        });
      },
      get: function (storeName, id) {
        return runTx(storeName, 'readonly', function (s) { return s.get(id); }).then(function (row) {
          return row || null;
        });
      },
      put: function (storeName, record) {
        return runTx(storeName, 'readwrite', function (s) { return s.put(record); }).then(function () {
          return record;
        });
      },
      del: function (storeName, id) {
        return runTx(storeName, 'readwrite', function (s) { return s.delete(id); });
      },
    };
  }

  function createOfflineMusicStore(opts) {
    opts = opts || {};
    var backend = opts.backend || ((typeof indexedDB !== 'undefined' && indexedDB) ? createIdbBackend(indexedDB) : createMemoryBackend());
    var win = opts.window || (typeof window !== 'undefined' ? window : null);

    function resolveUid(explicitUid) {
      if (explicitUid !== undefined && explicitUid !== null && String(explicitUid).trim() !== '') {
        return sanitizeUid(explicitUid);
      }
      if (win) {
        var uApp = win.App && win.App.state && win.App.state.user;
        if (uApp && (uApp.uid || uApp.id)) return sanitizeUid(uApp.uid || uApp.id);
        if (win.MT_CUR && win.MT_CUR.uid) return sanitizeUid(win.MT_CUR.uid);
        var uCloud = win.MTCloud && win.MTCloud.state && win.MTCloud.state.user;
        if (uCloud && uCloud.uid) return sanitizeUid(uCloud.uid);
      }
      return 'guest';
    }

    function addTrackToPlaylist(playlistId, trackId) {
      return backend.get(STORE_PLAYLISTS, playlistId).then(function (pl) {
        if (!pl) throw new Error('Không tìm thấy playlist.');
        var ids = Array.isArray(pl.trackIds) ? pl.trackIds.slice() : [];
        if (ids.indexOf(trackId) < 0) ids.push(trackId);
        pl.trackIds = ids;
        pl.updatedAt = Date.now();
        return backend.put(STORE_PLAYLISTS, pl);
      });
    }

    function removeTrackFromPlaylist(playlistId, trackId) {
      return backend.get(STORE_PLAYLISTS, playlistId).then(function (pl) {
        if (!pl) return null;
        var ids = (Array.isArray(pl.trackIds) ? pl.trackIds : []).filter(function (id) { return id !== trackId; });
        pl.trackIds = ids;
        pl.updatedAt = Date.now();
        return backend.put(STORE_PLAYLISTS, pl);
      });
    }

    function listTracks(explicitUid) {
      var uid = resolveUid(explicitUid);
      return backend.getAll(STORE_TRACKS).then(function (rows) {
        return rows
          .filter(function (r) { return r && r.ownerUid === uid; })
          .map(stripTrackBlob)
          .sort(function (a, b) { return b.createdAt - a.createdAt; });
      });
    }

    function findBySource(source, sourceId, explicitUid) {
      var src = String(source || '').trim();
      var sid = String(sourceId || '').trim();
      if (!src || !sid) return Promise.resolve(null);
      var uid = resolveUid(explicitUid);
      return backend.getAll(STORE_TRACKS).then(function (rows) {
        for (var i = 0; i < rows.length; i++) {
          var r = rows[i];
          if (r && r.ownerUid === uid && r.source === src && r.sourceId === sid) return stripTrackBlob(r);
        }
        return null;
      });
    }

    async function addUploadedFiles(files, addOpts) {
      addOpts = addOpts || {};
      var uid = resolveUid(addOpts.uid);
      var arr = Array.from(files || []);
      var added = [];
      var skipped = [];
      for (var i = 0; i < arr.length; i++) {
        var f = arr[i];
        if (!isSupportedAudioFile(f)) {
          skipped.push({ name: (f && f.name) || 'unknown', reason: 'Định dạng không phải tệp âm thanh.' });
          continue;
        }
        var size = Number(f.size) || 0;
        if (size <= 0 || size > MAX_FILE_BYTES) {
          skipped.push({ name: f.name || 'audio', reason: 'Kích thước vượt quá ' + formatBytes(MAX_FILE_BYTES) + '.' });
          continue;
        }
        var parsed = parseAudioFilename(f.name);
        var dur = await probeAudioDuration(f);
        var rec = {
          id: uidNow('trk'),
          ownerUid: uid,
          title: parsed.title,
          artist: parsed.artist,
          source: 'upload',
          sourceId: '',
          mimeType: String(f.type || 'audio/mpeg'),
          sizeBytes: size,
          durationSec: dur,
          thumb: '',
          createdAt: Date.now() + i,
          blob: f,
        };
        await backend.put(STORE_TRACKS, rec);
        if (addOpts.playlistId) {
          await addTrackToPlaylist(addOpts.playlistId, rec.id).catch(function () {});
        }
        added.push(stripTrackBlob(rec));
      }
      return { added: added, skipped: skipped };
    }

    async function saveRemoteTrackBlob(trackMeta, blob, saveOpts) {
      saveOpts = saveOpts || {};
      var meta = trackMeta || {};
      var uid = resolveUid(saveOpts.uid);
      var size = (blob && Number(blob.size)) || 0;
      if (!blob || size <= 0 || size > MAX_FILE_BYTES) {
        throw new Error('Dữ liệu nhạc tải về không hợp lệ hoặc vượt quá ' + formatBytes(MAX_FILE_BYTES) + '.');
      }
      var src = String(meta.source || 'remote').trim() || 'remote';
      var sid = String(meta.sourceId || '').trim();
      var existing = sid ? await findBySource(src, sid, uid) : null;
      var rec = {
        id: existing ? existing.id : uidNow('trk'),
        ownerUid: uid,
        title: String(meta.title || 'Nhạc đã tải').trim().slice(0, 140),
        artist: String(meta.artist || 'Offline').trim().slice(0, 120),
        source: src,
        sourceId: sid,
        mimeType: String(blob.type || meta.mimeType || 'audio/mpeg'),
        sizeBytes: size,
        durationSec: Math.max(0, Math.round(Number(meta.durationSec) || 0)),
        thumb: String(meta.thumb || '').trim(),
        createdAt: existing ? existing.createdAt : Date.now(),
        blob: blob,
      };
      await backend.put(STORE_TRACKS, rec);
      if (saveOpts.playlistId) {
        await addTrackToPlaylist(saveOpts.playlistId, rec.id).catch(function () {});
      }
      return stripTrackBlob(rec);
    }

    function getTrackBlob(trackId) {
      return backend.get(STORE_TRACKS, trackId).then(function (rec) {
        return (rec && rec.blob) || null;
      });
    }

    async function deleteTrack(trackId) {
      await backend.del(STORE_TRACKS, trackId);
      var pls = await backend.getAll(STORE_PLAYLISTS);
      for (var i = 0; i < pls.length; i++) {
        var pl = pls[i];
        if (pl && Array.isArray(pl.trackIds) && pl.trackIds.indexOf(trackId) >= 0) {
          pl.trackIds = pl.trackIds.filter(function (id) { return id !== trackId; });
          pl.updatedAt = Date.now();
          await backend.put(STORE_PLAYLISTS, pl);
        }
      }
    }

    async function createPlaylist(title, plOpts) {
      plOpts = plOpts || {};
      var clean = String(title || '').trim().slice(0, 80);
      if (!clean) throw new Error('Hãy nhập tên playlist.');
      var uid = resolveUid(plOpts.uid);
      var trackIds = [];
      if (Array.isArray(plOpts.trackIds)) {
        plOpts.trackIds.forEach(function (tid) {
          if (tid && trackIds.indexOf(tid) < 0) trackIds.push(String(tid));
        });
      }
      var now = Date.now();
      var pl = {
        id: uidNow('mpl'),
        ownerUid: uid,
        title: clean,
        trackIds: trackIds,
        createdAt: now,
        updatedAt: now,
      };
      await backend.put(STORE_PLAYLISTS, pl);
      return Object.assign({}, pl, {
        provider: 'offline',
        mediaType: 'playlist',
        artist: 'Playlist của tôi · Offline',
        trackCount: trackIds.length,
      });
    }

    async function renamePlaylist(playlistId, newTitle) {
      var clean = String(newTitle || '').trim().slice(0, 80);
      if (!clean) throw new Error('Tên playlist không được để trống.');
      var pl = await backend.get(STORE_PLAYLISTS, playlistId);
      if (!pl) throw new Error('Không tìm thấy playlist.');
      pl.title = clean;
      pl.updatedAt = Date.now();
      await backend.put(STORE_PLAYLISTS, pl);
      return pl;
    }

    function deletePlaylist(playlistId) {
      return backend.del(STORE_PLAYLISTS, playlistId);
    }

    async function listPlaylists(explicitUid) {
      var uid = resolveUid(explicitUid);
      var results = await Promise.all([backend.getAll(STORE_PLAYLISTS), backend.getAll(STORE_TRACKS)]);
      var pls = results[0];
      var trks = results[1];
      var validIds = new Set();
      for (var t = 0; t < trks.length; t++) {
        if (trks[t] && trks[t].ownerUid === uid) validIds.add(trks[t].id);
      }
      return pls
        .filter(function (pl) { return pl && pl.ownerUid === uid; })
        .map(function (pl) {
          var liveIds = (Array.isArray(pl.trackIds) ? pl.trackIds : []).filter(function (id) { return validIds.has(id); });
          return {
            id: pl.id,
            ownerUid: pl.ownerUid,
            provider: 'offline',
            mediaType: 'playlist',
            isOffline: true,
            title: pl.title,
            artist: 'Playlist của tôi · Offline',
            thumb: '',
            trackIds: liveIds,
            trackCount: liveIds.length,
            createdAt: Number(pl.createdAt) || 0,
            updatedAt: Number(pl.updatedAt) || 0,
          };
        })
        .sort(function (a, b) { return (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt); });
    }

    async function getPlaylistTracks(playlistId) {
      var results = await Promise.all([backend.get(STORE_PLAYLISTS, playlistId), backend.getAll(STORE_TRACKS)]);
      var pl = results[0];
      var trks = results[1];
      if (!pl || !Array.isArray(pl.trackIds)) return [];
      var byId = new Map();
      for (var i = 0; i < trks.length; i++) {
        if (trks[i] && trks[i].ownerUid === pl.ownerUid) byId.set(trks[i].id, trks[i]);
      }
      var out = [];
      for (var j = 0; j < pl.trackIds.length; j++) {
        var rec = byId.get(pl.trackIds[j]);
        if (rec) {
          var norm = stripTrackBlob(rec);
          norm._fromPlaylistId = pl.id;
          out.push(norm);
        }
      }
      return out;
    }

    async function getStorageSummary(explicitUid) {
      var uid = resolveUid(explicitUid);
      var results = await Promise.all([listTracks(uid), listPlaylists(uid)]);
      var tracks = results[0];
      var playlists = results[1];
      var totalBytes = 0;
      for (var i = 0; i < tracks.length; i++) totalBytes += Number(tracks[i].sizeBytes) || 0;
      return {
        trackCount: tracks.length,
        playlistCount: playlists.length,
        totalBytes: totalBytes,
        formattedSize: formatBytes(totalBytes),
      };
    }

    async function clearAllOffline(explicitUid) {
      var uid = resolveUid(explicitUid);
      var results = await Promise.all([backend.getAll(STORE_TRACKS), backend.getAll(STORE_PLAYLISTS)]);
      var tracks = results[0];
      var pls = results[1];
      for (var i = 0; i < tracks.length; i++) {
        if (tracks[i] && tracks[i].ownerUid === uid) await backend.del(STORE_TRACKS, tracks[i].id);
      }
      for (var j = 0; j < pls.length; j++) {
        if (pls[j] && pls[j].ownerUid === uid) await backend.del(STORE_PLAYLISTS, pls[j].id);
      }
    }

    return {
      resolveUid: resolveUid,
      addUploadedFiles: addUploadedFiles,
      saveRemoteTrackBlob: saveRemoteTrackBlob,
      findBySource: findBySource,
      listTracks: listTracks,
      getTrackBlob: getTrackBlob,
      deleteTrack: deleteTrack,
      createPlaylist: createPlaylist,
      renamePlaylist: renamePlaylist,
      deletePlaylist: deletePlaylist,
      addTrackToPlaylist: addTrackToPlaylist,
      removeTrackFromPlaylist: removeTrackFromPlaylist,
      listPlaylists: listPlaylists,
      getPlaylistTracks: getPlaylistTracks,
      getStorageSummary: getStorageSummary,
      clearAllOffline: clearAllOffline,
    };
  }

  var singleton = (typeof window !== 'undefined') ? createOfflineMusicStore({ window: window }) : createOfflineMusicStore({});
  singleton.DB_NAME = DB_NAME;
  singleton.MAX_FILE_BYTES = MAX_FILE_BYTES;
  singleton.sanitizeUid = sanitizeUid;
  singleton.formatBytes = formatBytes;
  singleton.parseAudioFilename = parseAudioFilename;
  singleton.isSupportedAudioFile = isSupportedAudioFile;
  singleton.createMemoryBackend = createMemoryBackend;
  singleton.createOfflineMusicStore = createOfflineMusicStore;
  return singleton;
});
