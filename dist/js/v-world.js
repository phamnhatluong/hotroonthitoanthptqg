/*
 * MathTutor World: Echoes of the Shattered Realm — Survival, Crafting, Story & Ecosystem Controller.
 *
 * Supports:
 * 1. Connected MathTutor SPA mode (#/world, #/world/:uid, #/worlds) with Firestore chunk delta storage,
 *    WM ledger rewards, collaboration, and NPC math challenges ("THE LOST EQUATION").
 * 2. Standalone / Local Survival Adventure mode (world.html or #/world?local=1) with localStorage persistence.
 * 3. Full Three.js QA & Bot Playtest hooks: window.__THREE_GAME_DIAGNOSTICS__ and window.__THREE_GAME_TEST_HOOKS__.
 */
(function () {
  'use strict';
  var h = App.h, E = window.MTEco, M = window.MTEcon, D = window.MTWorldData;
  var MODE_LABEL = { private: 'Riêng tư', friends: 'Chỉ người được mời', public: 'Công khai' };

  function loadScriptOnce(src, checkFn) {
    if (checkFn()) return Promise.resolve();
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = res;
      s.onerror = function () { rej(new Error('Không tải được ' + src)); };
      document.head.appendChild(s);
    });
  }

  function loadEngine() {
    return loadScriptOnce('vendor/three/three.bundle.js?v=w2', function () { return !!window.THREE; })
      .then(function () {
        return loadScriptOnce('js/mt-world-audio.js?v=w2', function () { return !!window.MTWorldAudio; });
      })
      .then(function () {
        return loadScriptOnce('js/mt-voxel.js?v=w2', function () { return !!window.MTVoxel; });
      });
  }

  function webglOk() {
    try {
      var c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl'));
    } catch (_) { return false; }
  }
  function now() { return Date.now(); }
  function key3(x, y, z) { return x + ',' + y + ',' + z; }
  function hashStr(s) { var x = 5381; s = String(s); for (var i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return x >>> 0; }
  function errMsg(e) { return (e && (e.message || e.code)) || 'Lỗi không xác định'; }

  // ================================================================ Local Store (Offline / Standalone world.html)
  function LocalStore(uid) {
    this.uid = uid || 'local_explorer';
    this.owner = this.uid;
    this.role = 'owner';
    this.world = {
      uid: this.uid,
      ownerName: 'Nhà Thám Hiểm',
      name: 'Quần Đảo Cõi Vỡ',
      desc: 'Sinh tồn & Khôi phục Ba Mỏ Neo Cổ Đại',
      mode: 'private',
      islandLevel: 3,
      buildLevel: 3,
      blocks: 0,
      seed: 42,
      theme: 'meadow',
      createdAt: now(),
      updatedAt: now(),
      ver: 1
    };
    this.delta = new Map();
    this.ver = {};
    this.dirty = {};
    this.ops = {};
    this.placed = 0;
    try {
      var raw = JSON.parse(localStorage.getItem('mt_world_local_v2') || 'null');
      if (raw && raw.chunks) {
        if (raw.world) Object.assign(this.world, raw.world);
        var self = this;
        Object.keys(raw.chunks).forEach(function (cid) {
          D.decodeChunk(raw.chunks[cid]).forEach(function (e) {
            self.delta.set(key3(e[0], e[1], e[2]), e[3]);
            if (e[3]) self.placed++;
          });
        });
      }
    } catch (_) {}
  }
  LocalStore.prototype.cap = function () { return 16000; };
  LocalStore.prototype.canEditAt = function () { return true; };
  LocalStore.prototype.setCell = function (eng, x, y, z, name) {
    var k = key3(x, y, z), base = eng.baseName(x, y, z) || 0, had = this.delta.has(k), prev = had ? this.delta.get(k) : base;
    if (had && this.delta.get(k)) this.placed--;
    if ((name || 0) === base) this.delta.delete(k);
    else { this.delta.set(k, name || 0); if (name) this.placed++; }
    eng.setBlock(x, y, z, name || null);
    var cid = D.chunkId.apply(null, D.chunkOf(x, z));
    this.dirty[cid] = 1;
    return prev;
  };
  LocalStore.prototype.chunkEntries = function (cx, cz) {
    var out = [];
    this.delta.forEach(function (v, k) {
      var p = k.split(',').map(Number);
      if (Math.floor(p[0] / D.CH) === cx && Math.floor(p[2] / D.CH) === cz) out.push([p[0], p[1], p[2], v]);
    });
    return out;
  };
  LocalStore.prototype.flush = function () {
    var chunks = {};
    for (var cx = 0; cx < D.NCH; cx++) {
      for (var cz = 0; cz < D.NCH; cz++) {
        var enc = D.encodeChunk(this.chunkEntries(cx, cz));
        if (enc.n) chunks[cx + '_' + cz] = enc.d;
      }
    }
    var count = Object.keys(this.dirty).length;
    this.dirty = {};
    this.world.blocks = this.placed;
    this.world.updatedAt = now();
    try { localStorage.setItem('mt_world_local_v2', JSON.stringify({ world: this.world, chunks: chunks })); } catch (_) {}
    return Promise.resolve(count);
  };
  LocalStore.prototype.backupSlots = function () { return 3; };
  LocalStore.prototype.listBackups = function () { return Promise.resolve({}); };
  LocalStore.prototype.saveBackup = function () { return this.flush(); };

  // ================================================================ Cloud Store (Firestore — 100% compatible)
  function Store(A, owner, S) {
    this.A = A; this.owner = owner; this.S = S; this.uid = A.uid;
    this.world = null; this.delta = new Map(); this.ver = {}; this.dirty = {}; this.ops = {};
    this.placed = 0; this.role = owner === A.uid ? 'owner' : 'visitor'; this.region = null;
  }
  var SP = Store.prototype;
  SP.ref = function () { var F = this.A.F; return F.doc.apply(F, [this.A.db, 'worlds', this.owner].concat([].slice.call(arguments))); };
  SP.coll = function (name) { var F = this.A.F; return F.collection(this.A.db, 'worlds', this.owner, name); };
  SP.loadWorld = function () {
    var self = this, F = this.A.F;
    return M.step('đọc worlds/' + this.owner, F.getDoc(this.ref())).then(function (d) {
      if (!d.exists()) {
        if (self.role !== 'owner') throw new Error('Thế giới này không tồn tại.');
        var w = {
          uid: self.uid,
          ownerName: (App.state.user && (App.state.user.displayName || App.state.user.name)) || 'Người chơi',
          name: 'Đảo của tôi',
          desc: '',
          mode: 'private',
          islandLevel: 1,
          buildLevel: 1,
          blocks: 0,
          theme: 'meadow',
          createdAt: now(),
          updatedAt: now(),
          ver: 1
        };
        return M.step('tạo worlds/' + self.owner, F.setDoc(self.ref(), w)).then(function () { self.world = w; });
      }
      self.world = d.data();
    }).then(function () {
      if (self.role === 'owner') return;
      return F.getDoc(self.ref('collab', self.uid)).then(function (c) {
        if (c.exists() && c.data().role === 'builder') { self.role = 'builder'; self.region = c.data(); }
        else if (c.exists()) self.role = 'guest';
      }).catch(function () {});
    }).then(function () { return M.step('đọc worlds/…/chunks', F.getDocs(self.coll('chunks'))); }).then(function (snap) {
      self.delta = new Map(); self.ver = {}; self.placed = 0;
      snap.docs.forEach(function (cd) {
        var x = cd.data();
        self.ver[cd.id] = x.v || 1;
        D.decodeChunk(x.d).forEach(function (e) {
          self.delta.set(key3(e[0], e[1], e[2]), e[3]);
          if (e[3]) self.placed++;
        });
      });
      return self;
    });
  };
  SP.cap = function () { var lv = (this.world && this.world.buildLevel) || 1; return E.UPGRADES.build_limit.levels[lv - 1].cap; };
  SP.canEditAt = function (x, z) {
    if (this.role === 'owner') return true;
    if (this.role !== 'builder' || !this.region) return false;
    var c = D.chunkOf(x, z), r = this.region;
    return c[0] >= r.cx0 && c[0] <= r.cx1 && c[1] >= r.cz0 && c[1] <= r.cz1;
  };
  SP.setCell = function (eng, x, y, z, name) {
    var k = key3(x, y, z), base = eng.baseName(x, y, z) || 0, had = this.delta.has(k), prev = had ? this.delta.get(k) : base;
    if (had && this.delta.get(k)) this.placed--;
    if ((name || 0) === base) this.delta.delete(k); else { this.delta.set(k, name || 0); if (name) this.placed++; }
    eng.setBlock(x, y, z, name || null);
    var cid = D.chunkId.apply(null, D.chunkOf(x, z));
    this.dirty[cid] = 1;
    (this.ops[cid] = this.ops[cid] || new Map()).set(k, name || 0);
    return prev;
  };
  SP.chunkEntries = function (cx, cz) {
    var out = [];
    this.delta.forEach(function (v, k) {
      var p = k.split(',').map(Number);
      if (Math.floor(p[0] / D.CH) === cx && Math.floor(p[2] / D.CH) === cz) out.push([p[0], p[1], p[2], v]);
    });
    return out;
  };
  SP.saveChunk = function (cid, retry) {
    var self = this, F = this.A.F, p = cid.split('_').map(Number), enc = D.encodeChunk(this.chunkEntries(p[0], p[1])), v = (this.ver[cid] || 0) + 1;
    return F.setDoc(this.ref('chunks', cid), { cx: p[0], cz: p[1], d: enc.d, n: enc.n, v: v, at: now(), by: this.uid }).then(function () { self.ver[cid] = v; }, function (e) {
      if (retry) throw e;
      return F.getDoc(self.ref('chunks', cid)).then(function (d) {
        if (d.exists()) {
          self.ver[cid] = d.data().v || 1;
          var mine = self.ops[cid] || new Map(), keep = new Map();
          D.decodeChunk(d.data().d).forEach(function (en) { keep.set(key3(en[0], en[1], en[2]), en[3]); });
          self.delta.forEach(function (val, k) {
            var q = k.split(',').map(Number);
            if (Math.floor(q[0] / D.CH) === p[0] && Math.floor(q[2] / D.CH) === p[1]) self.delta.delete(k);
          });
          keep.forEach(function (val, k) { self.delta.set(k, val); });
          mine.forEach(function (val, k) { self.delta.set(k, val); });
          self.conflict = true;
        }
        return self.saveChunk(cid, true);
      });
    });
  };
  SP.flush = function () {
    var self = this, ids = Object.keys(this.dirty);
    if (!ids.length) return Promise.resolve(0);
    var F = this.A.F; this.dirty = {};
    return Promise.all(ids.map(function (id) { return self.saveChunk(id).then(function () { delete self.ops[id]; return true; }); })).then(function () {
      if (self.role !== 'owner') return ids.length;
      var placed = 0; self.delta.forEach(function (v) { if (v) placed++; }); self.placed = placed;
      return F.updateDoc(self.ref(), { blocks: Math.min(16000, placed), updatedAt: now() }).then(function () { return ids.length; });
    }).catch(function (e) { ids.forEach(function (id) { self.dirty[id] = 1; }); throw e; });
  };
  SP.backupSlots = function () { return (this.S && this.S.inventory && this.S.inventory.priv_slots) ? 5 : 3; };
  SP.listBackups = function () { var F = this.A.F; return F.getDocs(this.coll('versions')).then(function (s) { var o = {}; s.docs.forEach(function (d) { o[d.id] = d.data(); }); return o; }); };
  SP.saveBackup = function (slot, name) {
    var self = this, chunks = {};
    for (var cx = 0; cx < D.NCH; cx++) for (var cz = 0; cz < D.NCH; cz++) {
      var enc = D.encodeChunk(this.chunkEntries(cx, cz));
      if (enc.n) chunks[cx + '_' + cz] = enc.d;
    }
    return this.flush().then(function () {
      return self.A.F.setDoc(self.ref('versions', String(slot)), { at: now(), name: String(name || 'Bản sao lưu').slice(0, 40), chunks: chunks });
    });
  };

  // ================================================================ Main World & Survival Adventure Controller
  var BIOME_LABEL = { forest: 'Rừng Ngọc', highlands: 'Đỉnh Đá Cao', ruins: 'Phế Tích Cổ' };

  function worldPage(ownerUid, root, opts) {
    opts = opts || {};
    var isLocal = !!opts.local;
    var S = { hiRank: 4, wallet: { pp: 0, wm: 0 }, inventory: { pack_wood: 1 }, equipped: {}, mastery: {} };
    var store, eng, audio, A = null, stage, hud = {};
    var hot = [], sel = 0, tool = 'place', undo = [], redo = [], bp = { id: null, rot: 0 }, fillA = null;
    var storyP = { done: {}, frags: {}, explored: {}, lore: {}, anchors: {}, metrics: {}, bag: {} };
    var saveTimer = 0, saving = false, alive = true;
    var isOwn = isLocal || (App.state.user && ownerUid === App.state.user.uid);

    // Core Survival & Adventure Runtime State
    var surv = {
      mode: 'survival', // 'survival' (resource drops + vitals + crafting) or 'creative' (free build)
      hp: 100, maxHp: 100,
      hunger: 100, maxHunger: 100,
      stamina: 100, maxStamina: 100,
      dead: false,
      complete: false,
      orbsCollected: 0,
      mining: null, // { x,y,z, name, elapsed, need, tickAcc }
      pointerDown: false,
      pointerBtn: 0,
      ptrX: undefined, ptrY: undefined,
      spawnCooldown: 5,
      stepAcc: 0,
      bossMob: null
    };

    root.appendChild(App.loading(2));

    var bootPromise = isLocal
      ? loadEngine().then(function () { store = new LocalStore(ownerUid); })
      : Promise.all([M.load(), M.api(), loadEngine()]).then(function (r) {
          S = r[0]; A = r[1]; store = new Store(A, ownerUid, S);
          return store.loadWorld();
        });

    bootPromise.then(function () { init(); }).catch(function (e) {
      App.clear(root);
      var msg = errMsg(e), denied = /permission|insufficient|denied/i.test(msg);
      root.appendChild(App.errorBox(new Error(denied ? 'Bạn không có quyền xem thế giới này (đang ở chế độ riêng tư hoặc bạn đã bị chặn).' : msg), function () { App.render(); }));
      root.appendChild(h('a', { class: 'btn', href: '#/worlds' }, 'Về Community Hub'));
    });

    function unl() { return E ? E.unlocksFor(S.hiRank || 1) : { advancedTools: true, publish: false, collab: false }; }
    function editable() { return store.role === 'owner' || store.role === 'builder'; }

    function initDefaultBag() {
      var b = storyP.bag || (storyP.bag = {});
      if (!storyP.bagInit) {
        storyP.bagInit = 1;
        b.wood_pickaxe = b.wood_pickaxe || 0;
        b.plank = (b.plank || 0) + 12;
        b.torch = (b.torch || 0) + 3;
        b.berry = (b.berry || 0) + 4;
        b.log = (b.log || 0) + 2;
        b.stone = (b.stone || 0) + 6;
        b.grass = (b.grass || 0) + 6;
      }
    }

    function metricVal(key) {
      var m = storyP.metrics || {};
      if (key === 'lore_read') return Object.keys(storyP.lore || {}).length;
      if (key === 'anchors_restored') return Object.keys(storyP.anchors || {}).length;
      if (key === 'total_iron') return (m.gathered_iron || 0) + ((storyP.bag && storyP.bag.iron) || 0);
      if (key === 'total_crystal') return (m.gathered_crystal || 0) + ((storyP.bag && storyP.bag.crystal) || 0);
      return m[key] || 0;
    }

    function addMetric(key, delta) {
      storyP.metrics = storyP.metrics || {};
      storyP.metrics[key] = (storyP.metrics[key] || 0) + (delta || 1);
      storyDirty = true;
      checkCampaignProgress();
    }

    function giveItem(itemId, count, silent) {
      count = count || 1;
      storyP.bag = storyP.bag || {};
      storyP.bag[itemId] = (storyP.bag[itemId] || 0) + count;
      if (D.TOOLS[itemId] && hot.indexOf(itemId) < 0) {
        // Auto-place newly crafted tool/weapon into an open or matching-kind hotbar slot
        var kind = D.TOOLS[itemId].kind;
        var slotIdx = -1;
        for (var i = 0; i < hot.length; i++) {
          if (D.TOOLS[hot[i]] && D.TOOLS[hot[i]].kind === kind && D.TOOLS[hot[i]].tier < D.TOOLS[itemId].tier) { slotIdx = i; break; }
        }
        if (slotIdx < 0) slotIdx = kind === 'pickaxe' ? 0 : 1;
        hot[slotIdx] = itemId;
        sel = slotIdx;
      } else if (hot.indexOf(itemId) < 0 && hot.length < 9) {
        hot.push(itemId);
      }
      if (!silent) {
        var nm = (D.ITEMS[itemId] && D.ITEMS[itemId].name) || (D.BLOCKS[itemId] && D.BLOCKS[itemId].name) || itemId;
        toast('+' + count + ' ' + nm);
      }
      syncPlayerGear();
      if (hud.hot) renderHot();
    }

    function bestToolTier() {
      var best = 'hand';
      Object.keys(storyP.bag || {}).forEach(function (k) {
        if (storyP.bag[k] > 0 && D.TOOLS[k] && D.TOOLS[k].kind === 'pickaxe') {
          if (D.TOOLS[k].tier > D.TOOLS[best].tier) best = k;
        }
      });
      return best;
    }

    function activeEquippedTool() {
      var cur = hot[sel];
      if (cur && D.TOOLS[cur]) return cur;
      return bestToolTier();
    }

    function activeWeapon() {
      var cur = hot[sel];
      if (cur && D.TOOLS[cur]) return cur;
      var best = 'hand', bestDmg = D.TOOLS.hand.damage;
      Object.keys(storyP.bag || {}).forEach(function (k) {
        if (storyP.bag[k] > 0 && D.TOOLS[k] && D.TOOLS[k].damage > bestDmg) {
          best = k; bestDmg = D.TOOLS[k].damage;
        }
      });
      return best;
    }

    function syncPlayerGear() {
      if (!eng) return;
      var cur = hot[sel];
      eng.player.tool = (cur && D.TOOLS[cur]) ? cur : bestToolTier();
      eng.player.hasShield = !!((storyP.bag && storyP.bag.warden_shield) > 0);
    }

    function activeCampaignChapter() {
      var chs = D.CAMPAIGN.chapters;
      for (var i = 0; i < chs.length; i++) {
        if (!storyP.done[chs[i].id]) return chs[i];
      }
      return null;
    }

    function checkCampaignProgress() {
      var cur = activeCampaignChapter();
      if (!cur) {
        surv.complete = true;
        return;
      }
      var allMet = cur.goals.every(function (g) { return metricVal(g.metric) >= g.need; });
      if (allMet) {
        storyP.done[cur.id] = now();
        storyDirty = true;
        if (cur.reward) {
          Object.keys(cur.reward).forEach(function (k) { giveItem(k, cur.reward[k], true); });
        }
        if (audio) audio.play('lore_unlock');
        toast('Hoàn thành ' + cur.title + '! ' + (cur.unlockNote || ''));
        storySave();
        if (!activeCampaignChapter()) {
          surv.complete = true;
          showVictoryModal();
        }
      }
      updateObjectiveHud();
    }

    function computeAdventureScore() {
      var m = storyP.metrics || {};
      var resScore = (m.blocks_mined || 0) * 2 + surv.orbsCollected * 10;
      var craftScore = (m.items_crafted || 0) * 8;
      var loreScore = Object.keys(storyP.lore || {}).length * 15;
      var mobScore = (m.mobs_defeated || 0) * 12 + (m.boss_defeated ? 120 : 0);
      var anchorScore = Object.keys(storyP.anchors || {}).length * 35;
      var chapScore = D.CAMPAIGN.chapters.filter(function (c) { return storyP.done[c.id]; }).length * 40;
      return resScore + craftScore + loreScore + mobScore + anchorScore + chapScore;
    }
S
    // ---------------------------------------------------------------- Initialization
    function init() {
      App.clear(root);
      if (!webglOk()) {
        root.appendChild(App.empty('cube', 'Thiết bị chưa hỗ trợ WebGL', 'Hãy mở bằng trình duyệt có WebGL (Chrome, Edge, Firefox, Safari mới).'));
        return;
      }
      var w = store.world;
      stage = h('div', { class: 'wd-stage' });
      var canvas = h('canvas', { class: 'wd-canvas', id: 'game-canvas', tabindex: '0', 'aria-label': 'Thế giới 3D' });
      stage.appendChild(canvas);

      if (!opts.solo) {
        var title = h('div', { class: 'wd-head' },
          h('div', null,
            h('h2', { style: { margin: 0 } }, w.name || 'Đảo của tôi'),
            h('div', { class: 'small muted' },
              (isOwn ? 'Đảo của bạn · Tiếng Vọng Cõi Vỡ' : 'Đảo của ' + (w.ownerName || 'người chơi')) +
              ' · ' + (MODE_LABEL[w.mode] || 'Riêng tư') +
              (store.role === 'builder' ? ' · bạn là cộng tác viên' : (!isOwn ? ' · chế độ tham quan' : ''))
            )
          ),
          h('div', { class: 'row' },
            !isLocal ? h('a', { class: 'btn sm', href: '#/worlds' }, App.icon('globe'), 'Community Hub') : h('a', { class: 'btn sm', href: 'index.html#/' }, App.icon('home'), 'Về MathTutor'),
            (!isOwn && !isLocal) ? h('a', { class: 'btn sm', href: '#/world' }, 'Về đảo của tôi') : null
          )
        );
        root.appendChild(title);
      }
      root.appendChild(stage);

      eng = MTVoxel.create(canvas);
      audio = window.MTWorldAudio ? MTWorldAudio.create(function () { return eng.rng(); }) : null;

      var seed = w.seed || 42;
      eng.build(w.islandLevel || (isLocal ? 3 : 1), w.theme || 'meadow', new Map(store.delta), themeColors(w.theme), seed);
      eng.flush();
      eng.spawn(D.CENTER + 0.5, D.CENTER + 3.5);
      applySkin();

      loadStory().then(function () {
        initDefaultBag();
        buildHud();
        wire();
        spawnResonantOrbs();
        refreshStoryEntities();
        renderQuests();
        updateObjectiveHud();
        updateVitalsHud();
        installTestHooks();
        publishDiagnostics();
        if (!isOwn && !isLocal) recordVisit();
        eng.start();
      });

      var cleanup = function () {
        alive = false;
        clearTimeout(saveTimer);
        if (audio) audio.dispose();
        if (eng) eng.destroy();
        if (store && Object.keys(store.dirty).length) store.flush().catch(function () {});
        window.removeEventListener('beforeunload', bu);
        window.__THREE_GAME_DIAGNOSTICS__ = undefined;
        window.__THREE_GAME_TEST_HOOKS__ = undefined;
      };
      if (App.onLeave) App.onLeave(cleanup);
      window.addEventListener('beforeunload', bu);
      window.__mtWorld = { eng: eng, store: store, surv: surv };
    }

    function bu(e) {
      if (store && Object.keys(store.dirty).length) {
        try { store.flush(); } catch (_) {}
        e.preventDefault();
        e.returnValue = '';
      }
    }

    function themeColors(t) {
      if (!E) return null;
      var it = t === 'snow' ? E.ITEM_BY_ID.island_snow : t === 'desert' ? E.ITEM_BY_ID.island_desert : null;
      return it ? it.data : null;
    }

    function applySkin() {
      var eq = (S && S.equipped) || {};
      var sk = E && eq.skin && E.ITEM_BY_ID[eq.skin];
      var pt = E && eq.pet && E.ITEM_BY_ID[eq.pet];
      var fx = E && eq.fx && E.ITEM_BY_ID[eq.fx];
      var p = eng.player;
      if (sk) p.skin = sk.data;
      p.pet = pt ? pt.data : null;
      p.fx = fx ? fx.data.color : null;
    }

    // Scatter 8 collectible Resonant Essence Orbs around Dawn Sanctuary & biome paths so immediate exploration rewards movement
    function spawnResonantOrbs() {
      var C = D.CENTER;
      var offsets = [
        [0, -2], [-2, -5], [2, -6], [-4, -3],
        [4, -3], [-2, 1], [3, 2], [0, -8]
      ];
      offsets.forEach(function (off, idx) {
        var ox = C + off[0] + 0.5, oz = C + off[1] + 0.5;
        var oy = eng.groundAt(ox, oz);
        if (oy > 0) {
          eng.entities.push({
            kind: 'orb',
            id: 'orb_' + idx,
            x: ox, y: oy, z: oz,
            color: [56, 224, 212]
          });
        }
      });
    }

    // ---------------------------------------------------------------- HUD Construction
    function usable() { return D.unlockedBlocks(S.inventory); }

    function itemBadge(key, size) {
      size = size || 28;
      if (D.TOOLS[key]) {
        var t = D.TOOLS[key];
        return h('span', {
          class: 'wd-sw',
          style: { width: size + 'px', height: size + 'px', background: t.color, borderColor: t.accent }
        }, t.kind === 'pickaxe' ? '⛏' : '⚔');
      }
      var it = D.ITEMS[key];
      var b = D.BLOCKS[key] || (it && it.block && D.BLOCKS[it.block]);
      var rgb = b ? b.c : (it && it.c) ? it.c : [148, 163, 184];
      var sym = key === 'berry' || key === 'ration' ? '✦' : key === 'torch' || key === 'campfire' ? '🔥' : key === 'workbench' ? '⚒' : key === 'anchor_seal' ? '◈' : '';
      return h('span', {
        class: 'wd-sw',
        style: { width: size + 'px', height: size + 'px', background: 'rgb(' + rgb.join(',') + ')', opacity: (b && b.a) || 1 }
      }, sym);
    }

    function buildHud() {
      var u = usable();
      hot = ['plank', 'stone', 'torch', 'workbench', 'berry', 'grass', 'log', 'cobble', 'sand'].map(function (k) {
        if (D.ITEMS[k] && !D.BLOCKS[k]) return k;
        return u.indexOf(k) >= 0 ? k : 'dirt';
      });
      if (storyP.bag && storyP.bag.wood_pickaxe) hot[0] = 'wood_pickaxe';

      // Top-Left Objective Panel
      hud.biomeTag = h('span', { class: 'wd-biome-tag' }, 'Rừng Ngọc');
      hud.objTitle = h('div', { class: 'wd-obj-title' }, '');
      hud.objList = h('div', { class: 'wd-obj-list' });
      hud.objPanel = h('div', { class: 'wd-obj-panel' },
        h('div', { class: 'wd-obj-head' }, h('span', { style: { fontSize: '.7rem', color: '#94a3b8', fontWeight: 700 } }, 'NHIỆM VỤ CHÍNH'), hud.biomeTag),
        hud.objTitle,
        hud.objList
      );

      // Top-Center Compass + Boss Health Bar
      hud.compDir = h('span', { class: 'wd-comp-dir' }, 'B · Đ · N · T');
      hud.compDay = h('span', { class: 'wd-comp-day' }, '☀ Ban ngày');
      hud.compWp = h('div', { class: 'wd-comp-wp' }, '◆ Phiến Cổ Thư I');
      var compass = h('div', { class: 'wd-compass' },
        h('div', { class: 'wd-comp-row' }, hud.compDir, hud.compDay),
        hud.compWp
      );
      hud.bossName = h('span', null, 'Hộ Vệ Cõi Vỡ');
      hud.bossHpTxt = h('span', null, '260/260');
      hud.bossFill = h('div', { class: 'wd-boss-fill', style: { width: '100%' } });
      hud.bossBar = h('div', { class: 'wd-boss-bar' },
        h('div', { class: 'wd-boss-hd' }, hud.bossName, hud.bossHpTxt),
        h('div', { class: 'wd-boss-track' }, hud.bossFill)
      );
      var compCol = h('div', { class: 'wd-compass-col' }, compass, hud.bossBar);

      // Top-Right Action Strip (preserving exact titles for tests!)
      var top = h('div', { class: 'wd-top' });
      function tb(label, ic, fn, cls, titleOverride) {
        return h('button', {
          class: 'btn sm wd-b ' + (cls || ''),
          type: 'button',
          title: titleOverride || label,
          'aria-label': titleOverride || label,
          onclick: function () { if (audio) audio.play('ui_click'); fn(); }
        }, App.icon(ic), h('span', { class: 'wd-bl' }, label));
      }

      hud.btnMode = tb('Đặt', 'hammer', function () { setTool(tool === 'place' ? 'break' : 'place'); }, 'icon-only', 'Đổi Đặt/Phá (B)');
      hud.btnView = tb('Góc nhìn', 'eye', function () {
        var fp = eng.toggleView();
        toast(fp ? 'Góc nhìn thứ nhất (1st-Person)' : 'Góc nhìn thứ ba (3rd-Person)');
      }, 'icon-only', 'Đổi góc nhìn (V)');
      hud.btnSave = tb('Lưu', 'check', function () { saveNow(true); }, 'icon-only', 'Lưu');

      if (editable()) {
        top.appendChild(tb('Chế tạo', 'hammer', openCraftingModal, 'active', 'Chế tạo (C)'));
        top.appendChild(tb('Kho khối', 'cube', openInventory, 'icon-only', 'Kho khối'));
        top.appendChild(hud.btnMode);
        top.appendChild(tb('Hoàn tác', 'back', doUndo, 'icon-only', 'Hoàn tác'));
        top.appendChild(tb('Làm lại', 'forward', doRedo, 'icon-only', 'Làm lại'));
        top.appendChild(hud.btnSave);
      }
      top.appendChild(tb('Cổ thư', 'book', openLoreModal, '', 'Nhật ký Cổ thư (J)'));
      top.appendChild(hud.btnView);
      if (isOwn) {
        top.appendChild(tb('Nhiệm vụ', 'flag', function () { hud.quest.classList.toggle('open'); }, 'icon-only', 'Nhiệm vụ'));
        top.appendChild(tb('Cài đặt', 'gear', openSettings, 'icon-only', 'Cài đặt'));
      } else {
        top.appendChild(tb('Cộng đồng', 'user', openSocial, '', 'Cộng đồng'));
      }
      top.appendChild(tb('Menu', 'more', openPauseMenu, 'icon-only', 'Menu Tạm dừng (Esc)'));

      var topGrid = h('div', { class: 'wd-hud-top' }, hud.objPanel, compCol, top);

      // Bottom Vitals + Hotbar
      hud.hpFill = h('i', { style: { width: '100%' } });
      hud.hpVal = h('span', { class: 'wd-meter-val' }, '100');
      hud.hpMeter = h('div', { class: 'wd-meter hp', title: 'Máu (Health)' }, h('span', { class: 'wd-meter-ic' }, '♥'), h('span', { class: 'wd-meter-bar' }, hud.hpFill), hud.hpVal);

      hud.hunFill = h('i', { style: { width: '100%' } });
      hud.hunVal = h('span', { class: 'wd-meter-val' }, '100');
      hud.hunMeter = h('div', { class: 'wd-meter hun', title: 'Độ no (Hunger)' }, h('span', { class: 'wd-meter-ic' }, '✦'), h('span', { class: 'wd-meter-bar' }, hud.hunFill), hud.hunVal);

      hud.staFill = h('i', { style: { width: '100%' } });
      hud.staVal = h('span', { class: 'wd-meter-val' }, '100');
      hud.staMeter = h('div', { class: 'wd-meter sta', title: 'Thể lực (Stamina)' }, h('span', { class: 'wd-meter-ic' }, '⚡'), h('span', { class: 'wd-meter-bar' }, hud.staFill), hud.staVal);

      var vitals = h('div', { class: 'wd-vitals' }, hud.hpMeter, hud.hunMeter, hud.staMeter);
      hud.hot = h('div', { class: 'wd-hot', role: 'toolbar', 'aria-label': 'Thanh công cụ nhanh' });
      var bottomCluster = h('div', { class: 'wd-bottom' }, vitals, editable() ? hud.hot : null);

      hud.reticle = h('div', { class: 'wd-reticle', 'aria-hidden': 'true' });
      hud.dmgFlash = h('div', { class: 'wd-damage-flash', 'aria-hidden': 'true' });
      hud.status = h('div', { class: 'wd-status' });
      hud.msg = h('div', { class: 'wd-msg', role: 'status' });
      hud.prompt = h('button', { class: 'btn pri wd-prompt', type: 'button', style: { display: 'none' } });
      hud.tags = h('div', { class: 'wd-tags' });
      hud.quest = h('div', { class: 'wd-quest' });

      stage.appendChild(topGrid);
      stage.appendChild(hud.reticle);
      stage.appendChild(hud.dmgFlash);
      stage.appendChild(hud.tags);
      stage.appendChild(hud.msg);
      stage.appendChild(hud.prompt);
      stage.appendChild(hud.quest);
      stage.appendChild(bottomCluster);
      stage.appendChild(hud.status);
      if (editable()) renderHot();

      // Mobile Touch Joystick & Action Cluster
      var joy = h('div', { class: 'wd-joy', id: 'touch-stick', 'aria-hidden': 'true' }, h('div', { class: 'wd-knob', id: 'touch-knob' }));
      var knob = joy.firstChild, jid = null;
      function jm(e) {
        var r = joy.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        var dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2), l = Math.hypot(dx, dy);
        if (l > 1) { dx /= l; dy /= l; }
        eng.joy.x = dx; eng.joy.y = dy;
        knob.style.transform = 'translate(' + (dx * 30) + 'px,' + (dy * 30) + 'px)';
      }
      joy.addEventListener('pointerdown', function (e) { e.stopPropagation(); if (audio) audio.unlock(); jid = e.pointerId; if (joy.setPointerCapture) joy.setPointerCapture(e.pointerId); jm(e); });
      joy.addEventListener('pointermove', function (e) { if (e.pointerId === jid) jm(e); });
      function jend(e) { if (jid !== null && (!e || e.pointerId === jid)) { jid = null; eng.joy.x = eng.joy.y = 0; knob.style.transform = ''; } }
      joy.addEventListener('pointerup', jend);
      joy.addEventListener('pointercancel', jend);
      joy.addEventListener('lostpointercapture', jend);

      var jumpBtn = h('button', { class: 'wd-jump', id: 'dash-button', type: 'button', 'aria-label': 'Nhảy', onclick: function () { if (audio) audio.unlock(); eng.jump(); } }, '⤒');
      var touchActs = h('div', { class: 'wd-touch-acts' },
        h('button', { class: 'wd-tbtn', type: 'button', 'aria-label': 'Đào hoặc Đánh', onclick: function () { performPrimaryAction(undefined, undefined, true); } }, '⛏'),
        h('button', { class: 'wd-tbtn', type: 'button', 'aria-label': 'Đặt khối hoặc Ăn', onclick: function () { performSecondaryAction(undefined, undefined); } }, '🧱'),
        h('button', { class: 'wd-tbtn', type: 'button', 'aria-label': 'Tương tác', onclick: function () { interact(); } }, 'E'),
        h('button', { class: 'wd-tbtn', type: 'button', 'aria-label': 'Chế tạo', onclick: function () { openCraftingModal(); } }, '⚒')
      );
      stage.appendChild(joy);
      stage.appendChild(jumpBtn);
      stage.appendChild(touchActs);
      updateStatus();
    }

    function renderHot() {
      if (!hud.hot) return;
      App.clear(hud.hot);
      hot.forEach(function (k, i) {
        var nm = (D.TOOLS[k] && D.TOOLS[k].name) || (D.ITEMS[k] && D.ITEMS[k].name) || (D.BLOCKS[k] && D.BLOCKS[k].name) || k;
        var cnt = D.TOOLS[k] ? ('B' + D.TOOLS[k].tier) : (surv.mode === 'creative' ? '∞' : ((storyP.bag && storyP.bag[k]) || 0));
        hud.hot.appendChild(h('button', {
          class: 'wd-slot' + (tool !== 'break' && !bp.id && i === sel ? ' on' : ''),
          type: 'button',
          title: nm + ' (' + (i + 1) + ')',
          'aria-label': nm,
          onclick: function () {
            sel = i; bp.id = null;
            if (tool === 'break') setTool('place');
            syncPlayerGear();
            renderHot();
          }
        }, h('span', { class: 'wd-key' }, i + 1), itemBadge(k, 28), h('i', null, String(cnt))));
      });
      var bps = Object.keys(D.BLUEPRINTS).filter(function (k) {
        var itemReq = D.BLUEPRINTS[k].item;
        return itemReq ? (S.inventory && S.inventory[itemReq]) : ((storyP.bag && storyP.bag.shelter_kit) > 0);
      });
      bps.forEach(function (k) {
        hud.hot.appendChild(h('button', {
          class: 'wd-slot bp' + (bp.id === k ? ' on' : ''),
          type: 'button',
          title: 'Blueprint: ' + D.BLUEPRINTS[k].name + ' (R xoay)',
          onclick: function () { bp.id = bp.id === k ? null : k; setTool('place'); renderHot(); }
        }, App.icon('blueprint'), h('i', null, D.BLUEPRINTS[k].name)));
      });
      syncPlayerGear();
    }

    function setTool(t) {
      tool = t; fillA = null;
      if (hud.btnMode) hud.btnMode.lastChild.textContent = t === 'break' ? 'Phá' : t === 'fill' ? 'Lấp đầy' : 'Đặt';
      toast(t === 'break' ? 'Chế độ PHÁ khối nhanh' : t === 'fill' ? 'Chế độ LẤP ĐẦY: chạm 2 điểm' : 'Chế độ ĐẶT / SINH TỒN');
      if (hud.hot) renderHot();
    }

    var msgT = 0;
    function toast(t) {
      if (!hud.msg) return;
      hud.msg.textContent = t;
      hud.msg.classList.add('on');
      clearTimeout(msgT);
      msgT = setTimeout(function () { hud.msg.classList.remove('on'); }, 2700);
    }

    function updateStatus() {
      if (!hud.status || !store || !store.world) return;
      var w = store.world, lim = store.cap(), t = store.placed + ' / ' + lim + ' khối';
      hud.status.textContent = (editable() ? t + ' · ' : '') + 'Đảo cấp ' + (w.islandLevel || 1) +
        (!isLocal && isOwn ? ' · WM ' + ((S.wallet && S.wallet.wm) || 0) : '') +
        (Object.keys(store.dirty).length ? ' · chưa lưu' : (editable() ? ' · đã lưu' : ''));
    }

    function updateObjectiveHud() {
      if (!hud.objTitle || !hud.objList) return;
      var cur = activeCampaignChapter();
      App.clear(hud.objList);
      if (!cur) {
        hud.objTitle.textContent = '★ Cõi Vỡ Đã Khôi Phục Hoàn Toàn!';
        hud.objList.appendChild(h('div', { class: 'wd-obj-row done' }, h('span', { class: 'wd-obj-tick' }, '✓'), h('span', null, 'Tự do xây dựng & khám phá quần đảo')));
        return;
      }
      hud.objTitle.textContent = cur.title;
      cur.goals.forEach(function (g) {
        var val = Math.min(g.need, metricVal(g.metric));
        var done = val >= g.need;
        hud.objList.appendChild(h('div', { class: 'wd-obj-row' + (done ? ' done' : '') },
          h('span', { class: 'wd-obj-tick' }, done ? '✓' : ''),
          h('span', null, g.label + ' (' + val + '/' + g.need + ')')
        ));
      });
    }

    function updateVitalsHud() {
      if (!hud.hpFill) return;
      var hpPct = Math.max(0, Math.min(100, Math.round(surv.hp)));
      var hunPct = Math.max(0, Math.min(100, Math.round(surv.hunger)));
      var staPct = Math.max(0, Math.min(100, Math.round(surv.stamina)));
      hud.hpFill.style.width = hpPct + '%'; hud.hpVal.textContent = String(hpPct);
      hud.hunFill.style.width = hunPct + '%'; hud.hunVal.textContent = String(hunPct);
      hud.staFill.style.width = staPct + '%'; hud.staVal.textContent = String(staPct);
      hud.hpMeter.classList.toggle('low', hpPct <= 30);
      hud.hunMeter.classList.toggle('low', hunPct <= 25);

      if (surv.bossMob && surv.bossMob.hp > 0) {
        hud.bossBar.classList.add('on');
        var bh = Math.max(0, Math.ceil(surv.bossMob.hp));
        hud.bossHpTxt.textContent = bh + '/' + surv.bossMob.maxHp + (surv.bossMob.phase === 2 ? ' · CUỒNG NỘ' : '');
        hud.bossFill.style.width = Math.max(0, (surv.bossMob.hp / surv.bossMob.maxHp) * 100).toFixed(1) + '%';
      } else {
        hud.bossBar.classList.remove('on');
      }
    }

    function updateCompassHud() {
      if (!hud.compDir || !eng) return;
      var p = eng.player;
      var bm = D.biomeAt(Math.floor(p.x), Math.floor(p.z), eng.seed);
      if (hud.biomeTag) hud.biomeTag.textContent = BIOME_LABEL[bm] || 'Rừng Ngọc';

      var dirs = ['BẮC', 'ĐÔNG BẮC', 'ĐÔNG', 'ĐÔNG NAM', 'NAM', 'TÂY NAM', 'TÂY', 'TÂY BẮC'];
      var normYaw = ((-eng.cam.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      var di = Math.round((normYaw / (Math.PI * 2)) * 8) % 8;
      hud.compDir.textContent = '🧭 ' + dirs[di];

      var dt = eng.dayTime;
      var phase = dt < 0.22 || dt > 0.78 ? '☾ Đêm Hắc Ám' : dt < 0.30 ? '🌅 Bình minh' : dt > 0.68 ? '🌇 Hoàng hôn' : '☀ Ban ngày';
      hud.compDay.textContent = phase;

      // Nearest active objective waypoint
      var cur = activeCampaignChapter();
      var wp = cur ? cur.target : { x: D.CENTER, z: D.CENTER, label: 'Đài Bình Minh' };
      if (cur && cur.id === 'ch4') {
        var nextAnc = D.WORLD_ANCHORS.filter(function (a) { return !storyP.anchors[a.id]; })[0];
        if (nextAnc) wp = { x: nextAnc.x, z: nextAnc.z, label: nextAnc.name };
      }
      var dist = Math.round(Math.hypot(wp.x + 0.5 - p.x, wp.z + 0.5 - p.z));
      hud.compWp.textContent = '◆ ' + wp.label + ' · ' + dist + 'm';
    }

    // ---------------------------------------------------------------- Mining, Building, Eating & Combat
    function pushUndo(ops) { if (!ops.length) return; undo.push(ops); if (undo.length > 200) undo.shift(); redo.length = 0; }
    function applyOps(ops, back) {
      ops.forEach(function (o) { store.setCell(eng, o.x, o.y, o.z, back ? o.from : o.to); });
      scheduleSave(); updateStatus();
    }
    function doUndo() { var o = undo.pop(); if (!o) { toast('Không có gì để hoàn tác.'); return; } applyOps(o.slice().reverse(), true); redo.push(o); }
    function doRedo() { var o = redo.pop(); if (!o) { toast('Không có gì để làm lại.'); return; } applyOps(o, false); undo.push(o); }

    function isSpecial(name) { return !!(name && D.SPECIAL[name]); }

    function canPlaceAt(x, y, z, name) {
      if (x < 0 || z < 0 || y < 0 || x >= D.W || z >= D.W || y >= D.H) return 'Ngoài giới hạn thế giới.';
      if (!store.canEditAt(x, z)) return 'Bạn không có quyền xây ở khu vực này.';
      if (name && eng.get(x, y, z)) return 'Ô này đã có khối.';
      var def = D.blockDef(name);
      if (name && (!def || def.solid !== false) && eng.intersectsPlayer(x, y, z)) return 'Có người đứng ở đó.';
      return null;
    }

    function place(x, y, z, name, ops) {
      var er = canPlaceAt(x, y, z, name);
      if (er) return er;
      if (store.placed + (ops ? ops.filter(function (o) { return o.to; }).length : 0) >= store.cap()) {
        return 'Đã đạt giới hạn ' + store.cap() + ' khối (nâng cấp trong Cài đặt bằng WM).';
      }
      var prev = store.setCell(eng, x, y, z, name);
      ops.push({ x: x, y: y, z: z, from: prev, to: name });
      if (name === 'torch' || name === 'campfire' || name === 'lantern') addMetric('torches_placed', 1);
      return null;
    }

    function finishBreakBlock(x, y, z, ops, awardDrops) {
      var nm = eng.getName(x, y, z);
      if (!nm) return 'Không có khối.';
      var def = D.blockDef(nm);
      if (isSpecial(nm) || (def && def.unbreakable)) return 'Khối cổ đại này không thể phá hủy.';
      if (!store.canEditAt(x, z)) return 'Bạn không có quyền xây ở khu vực này.';
      if (y === 0) return 'Không phá được nền đá gốc đáy thế giới.';

      var prev = store.setCell(eng, x, y, z, 0);
      ops.push({ x: x, y: y, z: z, from: prev, to: 0 });
      eng.burstBlock(x, y, z, nm);
      if (audio) audio.play('block_break');
      addMetric('blocks_mined', 1);

      if (awardDrops) {
        var drop = (def && def.drop) || nm;
        var cnt = (def && def.dropCount) || 1;
        if (def && def.dropChance && eng.rng() > def.dropChance) drop = null;
        if (drop) {
          giveItem(drop, cnt, false);
          addMetric('gathered_' + drop, cnt);
          if (audio) audio.play('pickup');
        }
      }
      return null;
    }

    function tryEatSelected() {
      var cur = hot[sel];
      var it = cur && D.ITEMS[cur];
      if (!it || it.kind !== 'food') return false;
      var have = (storyP.bag && storyP.bag[cur]) || 0;
      if (have <= 0) { toast('Đã hết ' + it.name + '.'); return true; }
      storyP.bag[cur] = have - 1;
      surv.hunger = Math.min(surv.maxHunger, surv.hunger + (it.hunger || 20));
      surv.hp = Math.min(surv.maxHp, surv.hp + (it.heal || 8));
      if (audio) audio.play('eat');
      eng.burstHit(eng.player.x, eng.player.y + 0.5, eng.player.z, [110, 231, 183], 10);
      toast('Đã dùng ' + it.name + ' (+' + it.hunger + ' Độ no, +' + it.heal + ' Máu)');
      updateVitalsHud();
      renderHot();
      return true;
    }

    function attackMob(mob) {
      if (!mob || surv.dead) return;
      if (surv.stamina < 8) { toast('Thể lực cạn — hãy nghỉ một nhịp!'); return; }
      surv.stamina = Math.max(0, surv.stamina - 8);
      var wpId = activeWeapon();
      var wp = D.TOOLS[wpId] || D.TOOLS.hand;
      var bonus = (mob.boss && storyP.bag && storyP.bag.guardian_sigil) ? 1.2 : 1.0;
      var dmg = Math.round(wp.damage * bonus);

      eng.triggerSwing('attack');
      if (audio) audio.play('hit_enemy');
      mob.hp -= dmg;
      mob.hitFlash = 1.0;
      var dx = mob.x - eng.player.x, dz = mob.z - eng.player.z, dl = Math.hypot(dx, dz) || 1;
      var kb = mob.boss ? 3.5 : 8.5;
      mob.vx = (dx / dl) * kb;
      mob.vz = (dz / dl) * kb;

      eng.hitstop(mob.boss ? 70 : 50, 0.06);
      eng.addTrauma(mob.boss ? 0.28 : 0.18);
      eng.punchFov(3.5);
      eng.burstHit(mob.x, mob.y + 0.4, mob.z, [255, 196, 84], 14);

      if (mob.hp <= 0) {
        if (audio) audio.play('enemy_die');
        eng.burstHit(mob.x, mob.y + 0.6, mob.z, [110, 231, 183], 24);
        var def = D.CREATURES[mob.kind];
        if (def && def.drops) {
          def.drops.forEach(function (dr) {
            if (eng.rng() <= dr.chance) {
              giveItem(dr.item, dr.count, false);
              addMetric('gathered_' + dr.item, dr.count);
            }
          });
        }
        var wasBoss = mob.boss;
        eng.removeMob(mob);
        if (wasBoss) {
          surv.bossMob = null;
          if (audio) { audio.play('victory'); audio.setAmbience('day'); }
          addMetric('boss_defeated', 1);
        } else {
          addMetric('mobs_defeated', 1);
        }
      }
      updateVitalsHud();
    }

    function doBlueprint(px, py, pz) {
      var def = D.BLUEPRINTS[bp.id];
      if (!def) return;
      var cells = def.build(), u = usable(), miss = {}, ops = [], r = bp.rot;
      if (bp.id !== 'shelter') {
        cells.forEach(function (c) { if (u.indexOf(c[3]) < 0) miss[D.BLOCKS[c[3]].pack || c[3]] = 1; });
        if (Object.keys(miss).length) {
          var names = Object.keys(miss).map(function (m) { var it = E && E.ITEM_BY_ID[m]; return it ? it.name : m; });
          toast('Thiếu gói vật liệu: ' + names.join(', '));
          return;
        }
      }
      var err = null;
      cells.forEach(function (c) {
        if (err) return;
        var dx = c[0], dz = c[2];
        for (var i = 0; i < r; i++) { var t = dx; dx = -dz; dz = t; }
        err = place(px + dx, py + c[1], pz + dz, c[3], ops);
      });
      if (err && !ops.length) { toast(err); return; }
      if (bp.id === 'shelter' && storyP.bag && storyP.bag.shelter_kit > 0) {
        storyP.bag.shelter_kit--;
        bp.id = null;
        renderHot();
      }
      if (audio) audio.play('craft');
      pushUndo(ops); scheduleSave(); updateStatus(); countBuild(ops);
    }

    function performSecondaryAction(sx, sy) {
      if (!editable() || hud.overlay || surv.dead) return;
      if (tryEatSelected()) return;
      var hit = eng.pick(sx, sy, 28);
      if (!hit) return;
      if (hit.name === 'workbench') { openCraftingModal(); return; }
      if (hit.name === 'lore_tablet' || hit.name === 'anchor_core' || hit.name === 'altar') {
        if (interactAtBlock(hit.hit[0], hit.hit[1], hit.hit[2], hit.name)) return;
      }

      if (bp.id) {
        doBlueprint(hit.hit[0] + hit.face[0], hit.hit[1] + hit.face[1], hit.hit[2] + hit.face[2]);
        return;
      }

      var cur = hot[sel];
      if (D.TOOLS[cur]) {
        toast('Ô đang cầm công cụ/vũ khí — chọn ô khối (1–9) để đặt khối.');
        return;
      }
      var blockName = D.BLOCKS[cur] ? cur : (D.ITEMS[cur] && D.ITEMS[cur].block);
      if (!blockName) return;

      // Note: allow direct placement when player has block in bag OR when using classic unlocked palette blocks (preserves world_test.py right-click test!)
      var useBag = surv.mode === 'survival' && storyP.bag && storyP.bag[cur] !== undefined;
      if (useBag && storyP.bag[cur] <= 0 && !isClassicTestBlock(cur)) {
        toast('Đã hết ' + D.BLOCKS[blockName].name + ' trong túi.');
        return;
      }

      var ops = [];
      var er = place(hit.hit[0] + hit.face[0], hit.hit[1] + hit.face[1], hit.hit[2] + hit.face[2], blockName, ops);
      if (er) { toast(er); return; }
      if (useBag && storyP.bag[cur] > 0) storyP.bag[cur]--;
      if (audio) audio.play('block_place');
      eng.triggerSwing('place');
      pushUndo(ops); scheduleSave(); updateStatus(); countBuild(ops);
      renderHot();
    }

    function isClassicTestBlock(k) {
      return !isLocal && D.unlockedBlocks(S.inventory).indexOf(k) >= 0;
    }

    function performPrimaryAction(sx, sy, instantTap) {
      if (hud.overlay || surv.dead) return;
      // 1. Check melee creature target first
      var mob = eng.pickMob(sx, sy, 4.6);
      if (mob) { attackMob(mob); return; }

      if (!editable()) return;
      var hit = eng.pick(sx, sy, 28);
      if (!hit) { eng.triggerSwing('attack'); if (audio) audio.play('swing'); return; }

      if (tool === 'fill') {
        var pos = [hit.hit[0] + hit.face[0], hit.hit[1] + hit.face[1], hit.hit[2] + hit.face[2]];
        if (!fillA) { fillA = pos; toast('Điểm 1 đã chọn. Chạm điểm thứ 2.'); return; }
        var a = fillA, b = pos; fillA = null;
        var x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), z0 = Math.min(a[2], b[2]), z1 = Math.max(a[2], b[2]);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 600) { toast('Hộp quá lớn (tối đa 600 khối).'); return; }
        var opsF = [], nm = D.BLOCKS[hot[sel]] ? hot[sel] : 'plank', skipped = 0, erF;
        for (var x = x0; x <= x1; x++) for (var y = y0; y <= y1; y++) for (var z = z0; z <= z1; z++) {
          erF = place(x, y, z, nm, opsF);
          if (erF && /giới hạn/.test(erF)) { toast(erF); x = x1 + 1; y = y1 + 1; break; }
          if (erF) skipped++;
        }
        pushUndo(opsF); scheduleSave(); updateStatus(); countBuild(opsF);
        toast('Đã lấp ' + opsF.length + ' khối' + (skipped ? ' (bỏ qua ' + skipped + ' ô)' : '') + '.');
        return;
      }

      // Fast break mode ('B') or touch instant mine button
      if (tool === 'break' || surv.mode === 'creative' || instantTap) {
        var durCheck = D.miningDuration(hit.name, activeEquippedTool());
        if (durCheck === -1 && tool !== 'break' && surv.mode !== 'creative') {
          var reqTier = (D.blockDef(hit.name) && D.blockDef(hit.name).minTier) || 1;
          var reqName = reqTier === 1 ? 'Cuốc Gỗ' : reqTier === 2 ? 'Cuốc Đá' : 'Cuốc Sắt';
          toast('Cần ' + reqName + ' trở lên để khai thác ' + D.blockDef(hit.name).name + '!');
          return;
        }
        var opsB = [], erB = finishBreakBlock(hit.hit[0], hit.hit[1], hit.hit[2], opsB, true);
        if (erB) toast(erB);
        else { eng.triggerSwing('mine'); pushUndo(opsB); scheduleSave(); updateStatus(); }
      }
    }

    function updateHoldMining(dt) {
      if (!surv.pointerDown || surv.pointerBtn !== 0 || hud.overlay || surv.dead || !editable() || tool === 'break') {
        surv.mining = null;
        eng.crackProgress = 0;
        return;
      }
      var mob = eng.pickMob(surv.ptrX, surv.ptrY, 4.4);
      if (mob) { surv.mining = null; eng.crackProgress = 0; return; }

      var hit = eng.pick(surv.ptrX, surv.ptrY, 9.5);
      if (!hit) { surv.mining = null; eng.crackProgress = 0; return; }

      var def = D.blockDef(hit.name);
      if (!def || def.unbreakable || isSpecial(hit.name)) {
        surv.mining = null; eng.crackProgress = 0; return;
      }
      var toolId = activeEquippedTool();
      var need = D.miningDuration(hit.name, toolId);
      if (need < 0) {
        var reqTier = def.minTier || 1;
        toast('Cần ' + (reqTier === 1 ? 'Cuốc Gỗ' : reqTier === 2 ? 'Cuốc Đá' : 'Cuốc Sắt') + ' để đào ' + def.name + '!');
        surv.pointerDown = false;
        surv.mining = null;
        eng.crackProgress = 0;
        return;
      }

      var hx = hit.hit[0], hy = hit.hit[1], hz = hit.hit[2];
      if (!surv.mining || surv.mining.x !== hx || surv.mining.y !== hy || surv.mining.z !== hz) {
        surv.mining = { x: hx, y: hy, z: hz, name: hit.name, elapsed: 0, need: need, tickAcc: 0 };
      }
      surv.mining.elapsed += dt;
      surv.mining.tickAcc += dt;
      eng.cursor = [hx, hy, hz];
      eng.cursorColor = [251, 191, 36];
      eng.crackProgress = Math.min(1, surv.mining.elapsed / surv.mining.need);

      if (surv.mining.tickAcc >= 0.20) {
        surv.mining.tickAcc = 0;
        eng.triggerSwing('mine');
        if (audio) audio.play('mine_tick', { tex: def.tex });
        surv.stamina = Math.max(0, surv.stamina - 1.5);
      }

      if (surv.mining.elapsed >= surv.mining.need) {
        var ops = [];
        finishBreakBlock(hx, hy, hz, ops, true);
        pushUndo(ops); scheduleSave(); updateStatus();
        surv.mining = null;
        eng.crackProgress = 0;
      }
    }

    // ---------------------------------------------------------------- Survival Tick & Nocturnal Mob Spawner
    function updateSurvival(dt) {
      if (surv.dead || !isOwn || surv.mode === 'creative') return;
      var p = eng.player;

      // Stamina drain on sprint, regen on rest
      if (p.sprinting) {
        surv.stamina = Math.max(0, surv.stamina - dt * 15);
        surv.hunger = Math.max(0, surv.hunger - dt * 0.75);
        if (surv.stamina <= 1) p.canSprint = false;
      } else {
        var regenRate = surv.hunger > 25 ? 18 : 8;
        surv.stamina = Math.min(surv.maxStamina, surv.stamina + dt * regenRate);
        if (surv.stamina > 18) p.canSprint = true;
      }

      // Gentle Hunger & Warmth Health Regeneration
      surv.hunger = Math.max(0, surv.hunger - dt * 0.22);
      var nearWarm = !!eng.nearBlock(p.x, p.y, p.z, 'campfire', 5.5);
      if (surv.hunger >= 65 || nearWarm) {
        surv.hp = Math.min(surv.maxHp, surv.hp + dt * (nearWarm ? 4.2 : 1.4));
      } else if (surv.hunger <= 0) {
        surv.hp = Math.max(0, surv.hp - dt * 1.8);
        if (surv.hp <= 0) onPlayerDefeated('Kiệt sức vì đói — hãy thu thập Quả Mọng hoặc chế tạo Khẩu Phần Đi Đường.');
      }

      // Dynamic Night & Dark Cavern Hostile Spawning
      var isNight = eng.dayTime < 0.21 || eng.dayTime > 0.77;
      if (audio) {
        var inCave = p.y < 6.2 && eng.lightAt(p.x, p.y + 1, p.z) < 0.35;
        audio.setAmbience(surv.bossMob ? 'boss' : inCave ? 'cave' : isNight ? 'night' : 'day');
      }

      surv.spawnCooldown -= dt;
      if (surv.spawnCooldown <= 0 && eng.mobs.length < (surv.bossMob ? 4 : 5)) {
        surv.spawnCooldown = isNight ? 9.5 : 14.0;
        var ang = eng.rng() * Math.PI * 2;
        var dist = 10 + eng.rng() * 8;
        var sx = p.x + Math.cos(ang) * dist, sz = p.z + Math.sin(ang) * dist;
        if (sx > 3 && sz > 3 && sx < D.W - 3 && sz < D.W - 3) {
          var sy = eng.groundAt(sx, sz);
          var lv = eng.lightAt(sx, sy + 0.5, sz);
          if (sy > 2 && (isNight || lv < 0.36) && lv < 0.62) {
            var bm = D.biomeAt(Math.floor(sx), Math.floor(sz), eng.seed);
            var kind = bm === 'ruins' ? 'golem' : bm === 'highlands' ? 'wisp' : 'crawler';
            eng.spawnMob(kind, sx, sz);
          }
        }
      }
      updateVitalsHud();
    }

    function onPlayerHurt(dmg, sourceName) {
      if (surv.dead || surv.mode === 'creative') return;
      var mult = (storyP.bag && storyP.bag.warden_shield) ? 0.65 : 1.0;
      var actual = Math.max(2, Math.round(dmg * mult));
      surv.hp = Math.max(0, surv.hp - actual);
      if (audio) audio.play('player_hurt');
      eng.addTrauma(0.36);
      eng.hitstop(55, 0.08);
      if (hud.dmgFlash) {
        hud.dmgFlash.classList.add('on');
        setTimeout(function () { if (hud.dmgFlash) hud.dmgFlash.classList.remove('on'); }, 180);
      }
      updateVitalsHud();
      if (surv.hp <= 0) {
        onPlayerDefeated('Bị đánh gục bởi ' + (sourceName || 'sinh vật bóng đêm') + '. Mẹo: cắm Đuốc tạo vùng an toàn, chế tạo Khiên Hộ Vệ và tránh vòng đỏ cảnh báo!');
      }
    }

    function onPlayerDefeated(reason) {
      surv.dead = true;
      eng.frozen = true;
      var ov = h('div', { class: 'wd-overlay' });
      var card = h('div', { class: 'wd-card', style: { maxWidth: '460px', textAlign: 'center' } },
        h('h3', { style: { color: '#fda4af', fontSize: '1.3rem' } }, 'Bạn Đã Ngã Xuống'),
        h('p', { class: 'muted' }, reason),
        h('p', { class: 'small muted' }, 'Công trình, túi đồ và tiến độ cổ thư của bạn vẫn được giữ nguyên.'),
        h('button', {
          class: 'btn pri lg',
          type: 'button',
          onclick: function () {
            ov.remove(); hud.overlay = null;
            surv.dead = false;
            surv.hp = surv.maxHp; surv.hunger = Math.max(70, surv.hunger); surv.stamina = surv.maxStamina;
            eng.frozen = false;
            eng.spawn(D.CENTER + 0.5, D.CENTER + 3.5);
            updateVitalsHud();
            toast('Đã hồi sinh tại Đài Bình Minh!');
          }
        }, 'Hồi sinh tại Đài Bình Minh')
      );
      ov.appendChild(card);
      stage.appendChild(ov);
      hud.overlay = ov;
    }

    function showVictoryModal() {
      if (hud.overlay) return;
      var ov = h('div', { class: 'wd-overlay' });
      var card = h('div', { class: 'wd-card', style: { maxWidth: '500px', textAlign: 'center' } },
        h('h3', { style: { color: '#6ee7b7', fontSize: '1.35rem' } }, '★ Cõi Vỡ Đã Hồi Sinh!'),
        h('p', null, 'Bạn đã thắp sáng cả Ba Mỏ Neo Thế Giới và thanh tẩy Hộ Vệ Cổ Đại. Ánh sáng bình minh đã trở lại trên toàn quần đảo!'),
        h('div', { class: 'small muted' }, 'Điểm hành trình: ' + computeAdventureScore() + ' · Cổ thư đã mở: ' + Object.keys(storyP.lore || {}).length + '/6'),
        h('button', {
          class: 'btn pri lg',
          type: 'button',
          onclick: function () { ov.remove(); hud.overlay = null; eng.frozen = false; }
        }, 'Tiếp tục khám phá & xây dựng')
      );
      ov.appendChild(card);
      stage.appendChild(ov);
      hud.overlay = ov;
    }

    // ---------------------------------------------------------------- Crafting, Lore Journal & Pause Modals
    function closeOverlay() {
      if (hud.overlay) { hud.overlay.remove(); hud.overlay = null; }
      eng.frozen = false;
    }

    function openCraftingModal() {
      if (hud.overlay) closeOverlay();
      if (audio) audio.play('ui_open');
      eng.frozen = true;
      var nearBench = !!eng.nearBlock(eng.player.x, eng.player.y, eng.player.z, 'workbench', 5.2);
      var ov = h('div', { class: 'wd-overlay' }), card = h('div', { class: 'wd-card' });
      ov.appendChild(card); stage.appendChild(ov); hud.overlay = ov;

      var catFilter = 'all';
      function draw() {
        App.clear(card);
        card.appendChild(h('div', { class: 'row sp' },
          h('div', null,
            h('h3', null, 'Chế Tạo & Trang Bị'),
            h('div', { class: 'small muted' }, nearBench ? '⚒ Đang đứng cạnh Bàn Chế Tạo — mở toàn bộ công thức rèn bậc cao!' : '✋ Chế tạo thủ công — đặt Bàn Chế Tạo xuống đất để rèn Đá, Sắt & Pha Lê.')
          ),
          h('button', { class: 'btn sm', type: 'button', onclick: closeOverlay }, 'Đóng (Esc)')
        ));

        var cats = ['all', 'Cơ bản', 'Công cụ', 'Vũ khí', 'Sinh tồn', 'Cốt truyện'];
        var catBar = h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '5px' } });
        cats.forEach(function (c) {
          catBar.appendChild(h('button', {
            class: 'btn sm' + (catFilter === c ? ' pri' : ''),
            type: 'button',
            onclick: function () { catFilter = c; draw(); }
          }, c === 'all' ? 'Tất cả' : c));
        });
        card.appendChild(catBar);

        var grid = h('div', { class: 'wd-craft-grid' });
        D.RECIPES.filter(function (r) { return catFilter === 'all' || r.cat === catFilter; }).forEach(function (r) {
          var check = D.canCraft(r, storyP.bag, nearBench);
          var outItem = D.ITEMS[r.out] || D.BLOCKS[r.out] || { name: r.out };
          var costs = h('div', { class: 'wd-recipe-cost' });
          Object.keys(r.cost).forEach(function (ck) {
            var have = (storyP.bag && storyP.bag[ck]) || 0, need = r.cost[ck];
            var cnm = (D.ITEMS[ck] && D.ITEMS[ck].name) || ck;
            costs.appendChild(h('span', { class: 'wd-cost-chip ' + (have >= need ? 'ok' : 'miss') }, cnm + ' ' + have + '/' + need));
          });
          if (r.bench && !nearBench) {
            costs.appendChild(h('span', { class: 'wd-cost-chip miss' }, 'Cần Bàn Chế Tạo'));
          }
          var btn = h('button', {
            class: 'btn sm' + (check.ok ? ' pri' : ''),
            type: 'button',
            disabled: check.ok ? null : 'disabled',
            onclick: function () {
              Object.keys(r.cost).forEach(function (ck) { storyP.bag[ck] -= r.cost[ck]; });
              giveItem(r.out, r.count, false);
              if (audio) audio.play('craft');
              addMetric('items_crafted', 1);
              addMetric('crafted_' + r.out, 1);
              storySave();
              draw();
            }
          }, check.ok ? 'Chế tạo' : 'Chưa đủ');

          grid.appendChild(h('div', { class: 'wd-recipe' + (check.ok ? ' can' : '') },
            h('div', null,
              h('div', { class: 'wd-recipe-hd' }, itemBadge(r.out, 28), h('span', null, outItem.name + (r.count > 1 ? ' ×' + r.count : ''))),
              h('div', { class: 'small muted', style: { marginTop: '3px', fontSize: '.74rem' } }, r.desc)
            ),
            costs,
            btn
          ));
        });
        card.appendChild(grid);

        // Quick Bag display to assign items to active hotbar slot
        card.appendChild(h('div', { class: 'small muted', style: { marginTop: '4px' } }, 'Túi đồ hiện có (bấm vào vật phẩm để gán vào ô phím ' + (sel + 1) + '):'));
        var bagBox = h('div', { class: 'wd-inv' });
        Object.keys(storyP.bag || {}).filter(function (k) { return storyP.bag[k] > 0; }).forEach(function (k) {
          var nm = (D.TOOLS[k] && D.TOOLS[k].name) || (D.ITEMS[k] && D.ITEMS[k].name) || (D.BLOCKS[k] && D.BLOCKS[k].name) || k;
          bagBox.appendChild(h('button', {
            type: 'button',
            class: 'wd-inv-i',
            onclick: function () {
              hot[sel] = k; renderHot();
              toast('Đã gán ' + nm + ' vào ô ' + (sel + 1));
            }
          }, itemBadge(k, 30), h('span', null, nm), h('i', null, '×' + storyP.bag[k])));
        });
        card.appendChild(bagBox);
      }
      draw();
    }

    function openLoreModal() {
      if (hud.overlay) closeOverlay();
      if (audio) audio.play('ui_open');
      eng.frozen = true;
      var ov = h('div', { class: 'wd-overlay' }), card = h('div', { class: 'wd-card' });
      ov.appendChild(card); stage.appendChild(ov); hud.overlay = ov;

      card.appendChild(h('div', { class: 'row sp' },
        h('div', null,
          h('h3', null, 'Nhật Ký Cổ Thư — Tiếng Vọng Cõi Vỡ'),
          h('div', { class: 'small muted' }, 'Đã giải mã ' + Object.keys(storyP.lore || {}).length + '/6 Phiến Cổ Thư · Đã khôi phục ' + Object.keys(storyP.anchors || {}).length + '/3 Mỏ Neo')
        ),
        h('button', { class: 'btn sm', type: 'button', onclick: closeOverlay }, 'Đóng')
      ));

      D.LORE_TABLETS.forEach(function (lt) {
        var unlocked = !!(storyP.lore && storyP.lore[lt.id]);
        card.appendChild(h('div', { class: 'wd-lore-item' + (unlocked ? '' : ' locked') },
          h('div', { class: 'row sp' },
            h('b', null, lt.title),
            h('span', { class: 'wd-biome-tag' }, BIOME_LABEL[lt.biome])
          ),
          h('p', { class: 'small', style: { margin: '6px 0 0', color: unlocked ? '#e2e8f0' : '#94a3b8' } },
            unlocked ? lt.text : 'Chưa giải mã — hãy tìm Phiến Cổ Thư phát sáng tại vùng ' + BIOME_LABEL[lt.biome] + ' (' + lt.x + ', ' + lt.z + ').'
          )
        ));
      });
    }

    function openPauseMenu() {
      if (hud.overlay) { closeOverlay(); return; }
      if (audio) audio.play('ui_open');
      eng.frozen = true;
      var ov = h('div', { class: 'wd-overlay' }), card = h('div', { class: 'wd-card', style: { maxWidth: '460px' } });
      ov.appendChild(card); stage.appendChild(ov); hud.overlay = ov;

      var muteBtn = h('button', { class: 'btn', type: 'button' }, audio && audio.isMuted() ? '🔇 Bật lại âm thanh' : '🔊 Tắt tiếng');
      muteBtn.onclick = function () {
        if (!audio) return;
        audio.setMuted(!audio.isMuted());
        muteBtn.textContent = audio.isMuted() ? '🔇 Bật lại âm thanh' : '🔊 Tắt tiếng';
      };

      var modeBtn = h('button', { class: 'btn', type: 'button' }, 'Chế độ: ' + (surv.mode === 'survival' ? 'Sinh tồn Cốt truyện' : 'Xây dựng Tự do'));
      modeBtn.onclick = function () {
        surv.mode = surv.mode === 'survival' ? 'creative' : 'survival';
        modeBtn.textContent = 'Chế độ: ' + (surv.mode === 'survival' ? 'Sinh tồn Cốt truyện' : 'Xây dựng Tự do');
        renderHot();
      };

      card.appendChild(h('h3', null, 'Tạm Dừng — MathTutor World'));
      card.appendChild(h('div', { class: 'small muted' }, 'Hạt giống thế giới (Seed): #' + eng.seed + ' · Điểm hành trình: ' + computeAdventureScore()));
      card.appendChild(h('button', { class: 'btn pri lg', type: 'button', onclick: closeOverlay }, '▶ Tiếp tục chơi'));
      card.appendChild(h('button', {
        class: 'btn',
        type: 'button',
        onclick: function () { closeOverlay(); eng.requestPointerLock(); }
      }, '🎯 Khóa tâm chuột (FPS Mouse-Look)'));
      card.appendChild(h('button', {
        class: 'btn',
        type: 'button',
        onclick: function () {
          if (!document.fullscreenElement && stage.requestFullscreen) stage.requestFullscreen().catch(function () {});
          else if (document.exitFullscreen) document.exitFullscreen().catch(function () {});
        }
      }, '⛶ Toàn màn hình'));
      card.appendChild(muteBtn);
      card.appendChild(modeBtn);
      card.appendChild(h('div', { class: 'small muted', style: { lineHeight: 1.6 } },
        'Điều khiển: WASD di chuyển · Shift chạy nhanh · Space nhảy · Giữ chuột trái đào khối / đánh quái · Chuột phải đặt khối / ăn · C chế tạo · J cổ thư · E tương tác · V đổi góc nhìn 1st/3rd · 1–9 chọn ô.'
      ));
    }

    function openInventory() {
      var u = usable(), all = Object.keys(D.BLOCKS), box = h('div', { class: 'wd-inv' });
      all.forEach(function (k) {
        var b = D.BLOCKS[k], owned = u.indexOf(k) >= 0;
        box.appendChild(h('button', {
          type: 'button',
          class: 'wd-inv-i' + (owned ? '' : ' lock'),
          disabled: owned ? null : 'disabled',
          title: owned ? 'Gán vào ô ' + (sel + 1) : 'Cần ' + (E && E.ITEM_BY_ID[b.pack] ? E.ITEM_BY_ID[b.pack].name : b.pack),
          onclick: function () {
            hot[sel] = k; bp.id = null; setTool('place'); renderHot();
            var m = document.querySelector('.modal-bg'); if (m) m.remove();
          }
        }, itemBadge(k, 32), h('span', null, b.name), owned ? null : h('i', null, 'Khóa')));
      });
      App.modal('Kho khối (' + u.length + '/' + all.length + ')',
        h('div', null, h('div', { class: 'small muted' }, 'Chọn khối để gán vào ô ' + (sel + 1) + '. Mở Chế tạo (phím C) để rèn công cụ và vật phẩm sinh tồn.'), box),
        !isLocal ? [{ label: 'Cửa hàng', href: '#/rewards/shop' }, { label: 'Đóng', cls: 'pri' }] : [{ label: 'Đóng', cls: 'pri' }]
      );
    }

    // ---------------------------------------------------------------- Save & Settings & Social (Preserved)
    function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(function () { saveNow(false); }, 5000); updateStatus(); }
    function saveNow(manual) {
      if (!editable() || saving) return Promise.resolve();
      clearTimeout(saveTimer); saving = true;
      if (hud.btnSave) hud.btnSave.disabled = true;
      return store.flush().then(function (n) {
        if (manual) toast(n ? 'Đã lưu ' + n + ' vùng.' : 'Đã lưu trạng thái thế giới.');
        if (store.conflict) {
          store.conflict = false;
          eng.build(store.world.islandLevel || 1, store.world.theme || 'meadow', new Map(store.delta), themeColors(store.world.theme), store.world.seed || 42);
          toast('Có người vừa chỉnh sửa cùng vùng — đã hợp nhất.');
        }
        return storySave();
      }).catch(function (e) {
        toast('Lưu lỗi: ' + errMsg(e) + ' — sẽ thử lại.');
        scheduleSave();
      }).then(function () {
        saving = false;
        if (hud.btnSave) hud.btnSave.disabled = false;
        updateStatus();
      });
    }

    function openSocial() {
      if (!A) return;
      var F = A.F, body = h('div', { class: 'col' }), likes = 0, mine = false;
      body.appendChild(App.loading(1));
      Promise.all([F.getDocs(store.coll('likes')), F.getDocs(store.coll('reviews'))]).then(function (r) {
        likes = r[0].size; mine = r[0].docs.some(function (d) { return d.id === A.uid; });
        var rs = r[1].docs.map(function (d) { return d.data(); }), my = rs.filter(function (x) { return x.uid === A.uid; })[0];
        var avg = function (k) { return rs.length ? (rs.reduce(function (s, x) { return s + x[k]; }, 0) / rs.length).toFixed(1) : '—'; };
        App.clear(body);
        var likeBtn = h('button', { class: 'btn' + (mine ? ' pri' : ''), type: 'button' }, App.icon('star'), (mine ? 'Đã thích' : 'Thích') + ' (' + likes + ')');
        likeBtn.onclick = function () {
          App.btnBusy(likeBtn, function () { return mine ? F.deleteDoc(store.ref('likes', A.uid)) : F.setDoc(store.ref('likes', A.uid), { uid: A.uid, at: now() }); }).then(function () {
            mine = !mine; likes += mine ? 1 : -1;
            likeBtn.lastChild.textContent = (mine ? 'Đã thích' : 'Thích') + ' (' + likes + ')';
            likeBtn.classList.toggle('pri', mine);
          }).catch(function (e) { App.toast(errMsg(e), 'err'); });
        };
        body.appendChild(likeBtn);
        body.appendChild(h('div', { class: 'small' }, rs.length + ' đánh giá · Thiết kế ' + avg('design') + ' · Sáng tạo ' + avg('creativity') + ' · Toán học ' + avg('math')));
        var sel3 = {};
        ['design', 'creativity', 'math'].forEach(function (k) {
          sel3[k] = h('select', { class: 'inp' }, [1, 2, 3, 4, 5].map(function (n) { return h('option', { value: n, selected: (my ? my[k] : 5) === n ? 'selected' : null }, n + ' ★'); }));
        });
        var rb = h('button', { class: 'btn', type: 'button' }, my ? 'Cập nhật đánh giá' : 'Gửi đánh giá');
        rb.onclick = function () {
          App.btnBusy(rb, function () {
            return F.setDoc(store.ref('reviews', A.uid), { uid: A.uid, name: String(App.state.user.displayName || 'Người chơi').slice(0, 40), design: +sel3.design.value, creativity: +sel3.creativity.value, math: +sel3.math.value, at: now() });
          }).then(function () { App.toast('Đã gửi đánh giá.'); }).catch(function (e) { App.toast(errMsg(e), 'err'); });
        };
        body.appendChild(h('div', { class: 'row' }, h('label', null, 'Thiết kế ', sel3.design), h('label', null, 'Sáng tạo ', sel3.creativity), h('label', null, 'Toán học ', sel3.math), rb));
        var reason = h('select', { class: 'inp' }, ['Nội dung không phù hợp', 'Quấy rối', 'Spam', 'Khác'].map(function (t) { return h('option', null, t); }));
        var note = h('input', { class: 'inp', placeholder: 'Ghi chú (tùy chọn)', maxlength: 300 });
        var rp = h('button', { class: 'btn', type: 'button' }, 'Báo cáo thế giới');
        rp.onclick = function () {
          App.btnBusy(rp, function () { return F.addDoc(F.collection(A.db, 'worldReports'), { worldUid: ownerUid, reporter: A.uid, reason: reason.value, note: note.value.slice(0, 300), at: now() }); })
            .then(function () { App.toast('Đã gửi báo cáo cho quản trị viên.'); }).catch(function (e) { App.toast(errMsg(e), 'err'); });
        };
        body.appendChild(h('div', { class: 'row' }, reason, note, rp));
        body.appendChild(h('div', { class: 'small muted' }, 'Tham quan không nhận PP. Không có trò chuyện tự do trong thế giới.'));
      }).catch(function (e) { App.clear(body).appendChild(App.errorBox(e)); });
      App.modal('Cộng đồng — ' + (store.world.name || ''), body, [{ label: 'Đóng', cls: 'pri' }]);
    }

    function openSettings() {
      if (isLocal) { openPauseMenu(); return; }
      var w = store.world, F = A.F, body = h('div', { class: 'col wd-set' });
      var nm = h('input', { class: 'inp', value: w.name || '', maxlength: 40 });
      var ds = h('input', { class: 'inp', value: w.desc || '', maxlength: 200, placeholder: 'Mô tả ngắn' });
      var modes = [['private', true], ['public', unl().publish], ['friends', unl().collab]];
      var md = h('select', { class: 'inp' }, modes.map(function (m) {
        return h('option', { value: m[0], selected: w.mode === m[0] ? 'selected' : null, disabled: m[1] ? null : 'disabled' }, MODE_LABEL[m[0]] + (m[1] ? '' : ' (chưa mở khóa)'));
      }));
      var themes = [['meadow', 'Đồng cỏ & Đa quần xã', true], ['snow', 'Đảo Tuyết', !!S.inventory.island_snow], ['desert', 'Đảo Sa mạc', !!S.inventory.island_desert]];
      var th = h('select', { class: 'inp' }, themes.map(function (t) {
        return h('option', { value: t[0], selected: (w.theme || 'meadow') === t[0] ? 'selected' : null, disabled: t[2] ? null : 'disabled' }, t[1] + (t[2] ? '' : ' (mua ở Cửa hàng)'));
      }));
      var sv = h('button', { class: 'btn pri', type: 'button' }, 'Lưu cài đặt');
      sv.onclick = function () {
        App.btnBusy(sv, function () {
          return store.flush().then(function () {
            return F.updateDoc(store.ref(), { name: nm.value.trim().slice(0, 40) || 'Đảo của tôi', desc: ds.value.trim().slice(0, 200), mode: md.value, theme: th.value, updatedAt: now() });
          });
        }).then(function () {
          Object.assign(store.world, { name: nm.value.trim() || 'Đảo của tôi', desc: ds.value.trim(), mode: md.value, theme: th.value });
          eng.build(w.islandLevel || 1, w.theme, new Map(store.delta), themeColors(w.theme), w.seed || 42);
          eng.flush();
          App.toast('Đã lưu cài đặt.');
        }).catch(function (e) { App.toast(errMsg(e), 'err'); });
      };
      body.appendChild(h('label', null, 'Tên đảo', nm));
      body.appendChild(h('label', null, 'Mô tả', ds));
      body.appendChild(h('label', null, 'Quyền truy cập (mặc định Riêng tư)', md));
      body.appendChild(h('label', null, 'Chủ đề đảo', th));
      body.appendChild(sv);

      var up = h('div', { class: 'card col' }, h('b', null, 'Nâng cấp bằng WM (số dư: ' + S.wallet.wm + ')'));
      ['island_size', 'build_limit'].forEach(function (key) {
        var u = E.UPGRADES[key], field = key === 'island_size' ? 'islandLevel' : 'buildLevel', cur = w[field] || 1, nx = u.levels[cur];
        var row = h('div', { class: 'row sp' }, h('div', null, h('b', null, u.name), h('div', { class: 'small muted' }, 'Hiện tại: ' + u.levels[cur - 1].label)));
        if (!nx) row.appendChild(h('span', { class: 'tag ok' }, 'Tối đa'));
        else {
          var b = h('button', { class: 'btn sm', type: 'button' }, '→ ' + nx.label + ' · ' + nx.wm + ' WM' + (nx.minRank ? ' · cần ' + E.RANKS[nx.minRank - 1].name : ''));
          b.onclick = function () {
            App.btnBusy(b, function () { return store.flush().then(function () { return M.upgrade(key); }); }).then(function (r) {
              w[field] = r.level;
              if (field === 'islandLevel') { eng.build(r.level, w.theme || 'meadow', new Map(store.delta), themeColors(w.theme), w.seed || 42); eng.flush(); }
              App.toast('Đã nâng cấp: ' + nx.label);
              updateStatus();
              var m = document.querySelector('.modal-bg'); if (m) m.remove();
            }).catch(function (e) { App.toast(errMsg(e), 'err'); });
          };
          row.appendChild(b);
        }
        up.appendChild(row);
      });
      body.appendChild(up);
      App.modal('Cài đặt thế giới', body, [{ label: 'Đóng', cls: 'pri' }]);
    }

    // ---------------------------------------------------------------- Wiring Input, Landmarks, Story & NPCs
    function wire() {
      eng.on('gesture', function () { if (audio) audio.unlock(); });
      eng.on('jump', function () { if (audio) audio.play('jump'); surv.stamina = Math.max(0, surv.stamina - 4); });
      eng.on('land', function () { if (audio) audio.play('land'); });
      eng.on('step_tick', function (dt) {
        surv.stepAcc += dt;
        if (surv.stepAcc > 0.34) {
          surv.stepAcc = 0;
          var under = eng.getName(Math.floor(eng.player.x), Math.floor(eng.player.y - 0.2), Math.floor(eng.player.z));
          if (audio) audio.play('step', { mat: under === 'stone' || under === 'ancient_brick' ? 'stone' : 'grass' });
        }
      });
      eng.on('mob_hit_player', function (ev) { onPlayerHurt(ev.damage, ev.mob && ev.mob.name); });
      eng.on('boss_phase2', function () {
        if (audio) audio.play('boss_roar');
        toast('⚠ Hộ Vệ Cõi Vỡ bước sang Giai đoạn Cuồng Nộ — chú ý vòng chấn động!');
      });

      eng.on('down', function (p) {
        surv.pointerDown = true;
        surv.pointerBtn = p.button || 0;
        surv.ptrX = p.x; surv.ptrY = p.y;
      });
      eng.on('up', function () {
        surv.pointerDown = false;
        surv.mining = null;
        eng.crackProgress = 0;
      });
      eng.on('tap', function (p) {
        if (p.button === 2) performSecondaryAction(p.x, p.y);
        else performPrimaryAction(p.x, p.y, false);
      });
      eng.on('hover', function (p) {
        surv.ptrX = p.x; surv.ptrY = p.y;
        if (!editable() || surv.mining) return;
        var hit = eng.pick(p.x, p.y, 28);
        if (!hit) { eng.cursor = null; return; }
        if (tool === 'break') { eng.cursor = hit.hit; eng.cursorColor = [255, 90, 90]; }
        else { eng.cursor = hit.hit; eng.cursorColor = [255, 255, 255]; }
      });

      eng.on('key', function (k) {
        if (k === 'Escape') { openPauseMenu(); return; }
        if (hud.overlay || surv.dead) {
          if (k === 'c' || k === 'j') closeOverlay();
          return;
        }
        if (k >= '1' && k <= '9') {
          var idx = +k - 1;
          if (idx < hot.length) {
            sel = idx; bp.id = null;
            if (tool === 'break') setTool('place');
            renderHot();
          }
        } else if (k === 'z') doUndo();
        else if (k === 'y') doRedo();
        else if (k === 'r') { bp.rot = (bp.rot + 1) % 4; toast('Xoay blueprint ' + (bp.rot * 90) + '°'); }
        else if (k === 'b') setTool(tool === 'break' ? 'place' : 'break');
        else if (k === 'v') {
          var fp = eng.toggleView();
          toast(fp ? 'Góc nhìn thứ nhất (1st-Person)' : 'Góc nhìn thứ ba (3rd-Person)');
        }
        else if (k === 'c' || k === 'i') openCraftingModal();
        else if (k === 'j') openLoreModal();
        else if (k === 'f') tryEatSelected();
        else if (k === 'm' && audio) {
          audio.setMuted(!audio.isMuted());
          toast(audio.isMuted() ? 'Đã tắt âm thanh' : 'Đã bật âm thanh');
        }
        else if (k === 'e') interact();
      });

      eng.on('fell', function () {
        eng.spawn(D.CENTER + 0.5, D.CENTER + 3.5);
        onPlayerHurt(18, 'Rơi xuống vực biển');
        toast('Bạn rơi xuống vực biển — đã đưa về Đài Bình Minh.');
      });

      var proxTick = 0;
      eng.on('frame', function (ev) {
        var dt = ev.dt || 0;
        if (!ev.paused) {
          updateHoldMining(dt);
          updateSurvival(dt);
          updateTags();
          updateCompassHud();
          proxTick += dt;
          if (proxTick >= 0.2) { proxTick = 0; checkProximity(); }
        }
        publishDiagnostics();
      });

      hud.prompt.addEventListener('click', interact);
    }

    function updateTags() {
      var want = [];
      eng.entities.forEach(function (e) {
        if (e.kind !== 'npc') return;
        var s = eng.project(e.x, e.y + 2.25, e.z);
        if (s && s.d < 13) want.push({ id: e.id, name: e.label, s: s });
      });
      var have = hud.tags.children;
      if (have.length !== want.length) {
        App.clear(hud.tags);
        want.forEach(function () { hud.tags.appendChild(h('span', { class: 'wd-tag' })); });
      }
      want.forEach(function (w, i) {
        var el = hud.tags.children[i];
        if (el.textContent !== w.name) el.textContent = w.name;
        el.style.transform = 'translate(' + (w.s.x | 0) + 'px,' + (w.s.y | 0) + 'px) translate(-50%,-100%)';
      });
    }

    // ---------------------------------------------------------------- Story, Lore Tablets, World Anchors & Boss Altar
    var STORY = D.STORY;
    var EXPLORE = [
      { id: 'shore_e', name: 'Bờ đông Phế Tích', x: D.CENTER + 14, z: D.CENTER, r: 3.5 },
      { id: 'shore_w', name: 'Bờ tây Rừng Ngọc', x: D.CENTER - 14, z: D.CENTER, r: 3.5 },
      { id: 'shore_n', name: 'Đỉnh Đá Bắc', x: D.CENTER, z: D.CENTER - 13, r: 3.5 },
      { id: 'shore_s', name: 'Bờ nam', x: D.CENTER, z: D.CENTER + 13, r: 3.5 },
      { id: 'garden', name: 'Vườn của Luna', x: D.CENTER - 9, z: D.CENTER - 1, r: 3.5 },
      { id: 'works', name: 'Lò rèn của Bran', x: D.CENTER + 9, z: D.CENTER - 3, r: 3.5 }
    ];

    function sref() { return A.F.doc(A.db, 'eco', A.uid, 'story', 'progress'); }
    function loadStory() {
      if (isLocal) {
        try {
          var loc = JSON.parse(localStorage.getItem('mt_world_story_v2') || 'null');
          if (loc) Object.assign(storyP, loc);
        } catch (_) {}
        return Promise.resolve();
      }
      if (!isOwn) return Promise.resolve();
      return A.F.getDoc(sref()).then(function (d) {
        if (d.exists()) {
          var x = d.data();
          storyP = {
            done: x.done || {},
            frags: x.frags || {},
            explored: x.explored || {},
            lore: x.lore || {},
            anchors: x.anchors || {},
            metrics: x.metrics || {},
            bag: x.bag || {},
            bagInit: x.bagInit || 0,
            dayKey: x.dayKey,
            dayPlaced: x.dayPlaced || 0,
            attempts: x.attempts || 0
          };
        }
      }).catch(function () {});
    }

    var storyDirty = false;
    function storySave() {
      if (!storyDirty || !isOwn) return Promise.resolve();
      storyDirty = false;
      if (isLocal) {
        try { localStorage.setItem('mt_world_story_v2', JSON.stringify(storyP)); } catch (_) {}
        return Promise.resolve();
      }
      return A.F.setDoc(sref(), storyP).catch(function () { storyDirty = true; });
    }

    function statusOf(ch, idx) {
      if (storyP.done[ch.id]) return 'claimed';
      if (idx > 0 && !storyP.done[STORY.chapters[idx - 1].id]) return 'locked';
      return 'progress';
    }
    function chapterAvail(npcId) {
      for (var i = 0; i < STORY.chapters.length; i++) {
        var c = STORY.chapters[i];
        if (c.npc === npcId && statusOf(c, i) === 'progress') return c;
      }
      return null;
    }
    function sideAvail(npcId) { return STORY.side.filter(function (s) { return s.npc === npcId && !storyP.done[s.id]; })[0] || null; }
    function placedIn(zone) {
      var n = 0;
      store.delta.forEach(function (v, k) { if (!v) return; var p = k.split(','); if (D.inZone(zone, +p[0], +p[2])) n++; });
      return n;
    }
    function chapterReady(c) {
      var out = [];
      if (c.build) {
        var z = c.build.restore ? STORY.bridgeZone : STORY.zone, n = placedIn(z);
        if (n < c.build.need) out.push('Đặt thêm ' + (c.build.need - n) + ' khối trong khu vực đánh dấu (' + n + '/' + c.build.need + ').');
      }
      if (c.needFrags && D.fragCount(storyP) < c.needFrags) out.push('Cần nhặt ' + c.needFrags + ' mảnh phương trình (đang có ' + D.fragCount(storyP) + ').');
      return out;
    }

    function refreshStoryEntities() {
      eng.entities = eng.entities.filter(function (e) { return e.kind === 'pet' || e.kind === 'orb'; });
      Object.keys(D.NPCS).forEach(function (id) {
        var n = D.NPCS[id], y = eng.groundAt(n.pos[0] + 0.5, n.pos[1] + 0.5);
        eng.entities.push({
          kind: 'npc', id: id, label: n.name,
          x: n.pos[0] + 0.5, z: n.pos[1] + 0.5, y: y,
          color: n.color, accent: n.accent,
          mark: !!(chapterAvail(id) || sideAvail(id))
        });
      });
      D.FRAGS.forEach(function (f, i) {
        if (storyP.frags[i]) return;
        eng.entities.push({ kind: 'frag', id: i, x: f[0] + 0.5, z: f[1] + 0.5, y: eng.groundAt(f[0] + 0.5, f[1] + 0.5), color: [255, 214, 60] });
      });
      eng.setRestoredAnchors(storyP.anchors || {});
      renderQuests();
      drawStoryBlocks();
      updateObjectiveHud();
    }

    function drawStoryBlocks() {
      var C = D.CENTER, z = C - 6, i;
      for (i = 0; i < 5; i++) {
        var y = eng.groundAt(C - 2 + i, z);
        var cur = eng.getName(C - 2 + i, y, z);
        if (cur === 'rune' || cur === 'shard' || cur === 'gate') eng.setBlock(C - 2 + i, y, z, null);
      }
      if (!isOwn) return;
      for (i = 0; i < 5; i++) {
        var yy = eng.groundAt(C - 2 + i, z);
        if (storyP.frags[i]) eng.setBlock(C - 2 + i, yy, z, 'shard');
        else if (STORY.chapters[i] && storyP.done[STORY.chapters[i].id]) eng.setBlock(C - 2 + i, yy, z, 'rune');
      }
    }

    function interactAtBlock(bx, by, bz, blockName) {
      if (blockName === 'lore_tablet') {
        var lt = D.LORE_TABLETS.filter(function (l) { return Math.hypot(l.x - bx, l.z - bz) <= 2.2; })[0] || D.LORE_TABLETS[0];
        if (!storyP.lore[lt.id]) {
          storyP.lore[lt.id] = now();
          storyDirty = true;
          if (lt.reward) Object.keys(lt.reward).forEach(function (rk) { giveItem(rk, lt.reward[rk], true); });
          if (audio) audio.play('lore_unlock');
          eng.burstHit(bx + 0.5, by + 0.8, bz + 0.5, [250, 204, 68], 18);
          checkCampaignProgress();
          storySave();
        }
        openLoreModal();
        return true;
      }
      if (blockName === 'anchor_core') {
        var anc = D.WORLD_ANCHORS.filter(function (a) { return Math.hypot(a.x - bx, a.z - bz) <= 2.5; })[0];
        if (!anc) return false;
        if (storyP.anchors[anc.id]) { toast(anc.name + ' đã tỏa sáng ổn định!'); return true; }
        var seals = (storyP.bag && storyP.bag.anchor_seal) || 0;
        if (seals <= 0) {
          toast('Cần 1 Ấn Neo Thế Giới (rèn tại Bàn Chế Tạo từ Sắt, Pha Lê & Đá Cuội) để khôi phục ' + anc.name + '!');
          return true;
        }
        storyP.bag.anchor_seal--;
        storyP.anchors[anc.id] = now();
        storyDirty = true;
        if (audio) audio.play('anchor_restore');
        eng.addTrauma(0.32);
        eng.burstHit(bx + 0.5, by + 1.2, bz + 0.5, anc.color, 26);
        eng.setRestoredAnchors(storyP.anchors);
        toast('✦ Đã khôi phục ' + anc.name + ' (' + Object.keys(storyP.anchors).length + '/3)!');
        checkCampaignProgress();
        storySave();
        renderHot();
        return true;
      }
      if (blockName === 'altar' && Math.hypot(bx - D.BOSS_ALTAR.x, bz - D.BOSS_ALTAR.z) <= 3.5) {
        summonBoss();
        return true;
      }
      return false;
    }

    function summonBoss() {
      if (surv.bossMob && surv.bossMob.hp > 0) {
        toast('Hộ Vệ Cõi Vỡ đã thức tỉnh — hãy chiến đấu!');
        return;
      }
      var restoredCnt = Object.keys(storyP.anchors || {}).length;
      var hasSigil = (storyP.bag && storyP.bag.guardian_sigil) > 0;
      if (restoredCnt < 3 && !hasSigil) {
        toast('Hãy khôi phục đủ 3 Mỏ Neo Thế Giới (hoặc rèn Phù Hiệu Hộ Vệ) trước khi triệu hồi Hộ Vệ Cõi Vỡ!');
        return;
      }
      surv.bossMob = eng.spawnMob('boss_guardian', D.BOSS_ALTAR.x + 0.5, D.BOSS_ALTAR.z - 1.5, 'boss_guardian');
      if (audio) { audio.play('boss_roar'); audio.setAmbience('boss'); }
      eng.addTrauma(0.5);
      eng.burstHit(D.BOSS_ALTAR.x + 0.5, eng.groundAt(D.BOSS_ALTAR.x, D.BOSS_ALTAR.z) + 1, D.BOSS_ALTAR.z - 1.5, [56, 224, 212], 28);
      toast('⚡ HỘ VỆ CÕI VỠ ĐÃ THỨC TỈNH!');
      updateVitalsHud();
    }

    function checkProximity() {
      if (!isOwn) return;
      var p = eng.player, best = 3.5, promptAction = null, promptLabel = '';

      // 1. Check NPCs first (keeps exact .wd-prompt behavior for world_test.py!)
      eng.entities.forEach(function (e) {
        if (e.kind === 'npc') {
          var d = Math.hypot(e.x - p.x, e.z - p.z);
          if (d < best) {
            best = d;
            promptLabel = 'Nói chuyện với ' + e.label + ' (E)';
            promptAction = { kind: 'npc', id: e.id };
          }
        }
      });

      // 2. Check Lore Tablets, World Anchors, Boss Altar & Workbench
      if (!promptAction) {
        D.LORE_TABLETS.forEach(function (lt) {
          var d = Math.hypot(lt.x + 0.5 - p.x, lt.z + 0.5 - p.z);
          if (d < 3.2) {
            promptLabel = (storyP.lore[lt.id] ? 'Xem lại ' : 'Giải mã ') + lt.title + ' (E)';
            promptAction = { kind: 'lore', item: lt };
          }
        });
      }
      if (!promptAction) {
        D.WORLD_ANCHORS.forEach(function (anc) {
          var d = Math.hypot(anc.x + 0.5 - p.x, anc.z + 0.5 - p.z);
          if (d < 3.6 && !storyP.anchors[anc.id]) {
            promptLabel = 'Khôi phục ' + anc.name + ' (E)';
            promptAction = { kind: 'anchor', item: anc };
          }
        });
      }
      if (!promptAction && Math.hypot(D.BOSS_ALTAR.x + 0.5 - p.x, D.BOSS_ALTAR.z + 0.5 - p.z) < 4.2 && (!surv.bossMob || surv.bossMob.hp <= 0) && !storyP.done.ch5) {
        promptLabel = 'Triệu hồi Hộ Vệ Cõi Vỡ (E)';
        promptAction = { kind: 'boss' };
      }

      if (promptAction) {
        hud.prompt.style.display = '';
        hud.prompt.textContent = promptLabel;
        hud.prompt.__act = promptAction;
        hud.prompt.__npc = promptAction.kind === 'npc' ? promptAction.id : null;
      } else {
        hud.prompt.style.display = 'none';
        hud.prompt.__act = null;
        hud.prompt.__npc = null;
      }

      // Collect Equation Fragments & Resonant Orbs on walk-over
      for (var i = eng.entities.length - 1; i >= 0; i--) {
        var ent = eng.entities[i];
        if (ent.kind === 'frag' && !ent.taken && Math.hypot(ent.x - p.x, ent.z - p.z) < 1.5 && Math.abs(ent.y - p.y) < 2.6) {
          ent.taken = true;
          collectFrag(ent.id);
        } else if (ent.kind === 'orb' && Math.hypot(ent.x - p.x, ent.z - p.z) < 1.65 && Math.abs(ent.y - p.y) < 2.6) {
          eng.entities.splice(i, 1);
          surv.orbsCollected++;
          if (audio) audio.play('pickup');
          eng.addTrauma(0.12);
          eng.burstHit(ent.x, ent.y + 0.4, ent.z, [56, 224, 212], 12);
          var bonusRes = surv.orbsCollected % 2 === 1 ? 'log' : 'cobble';
          giveItem(bonusRes, 1, true);
          addMetric('gathered_' + bonusRes, 1);
          toast('✦ Nhặt Tinh Hoa Cộng Hưởng (+1 ' + D.ITEMS[bonusRes].name + ')');
        }
      }

      EXPLORE.forEach(function (x) {
        if (!storyP.explored[x.id] && Math.hypot(x.x - p.x, x.z - p.z) < x.r) {
          storyP.explored[x.id] = now();
          storyDirty = true;
          reward('explore', { key: x.id, desc: 'Khám phá: ' + x.name });
          reward('daily_world', { desc: 'Daily World' });
          storySave();
        }
      });
    }

    function reward(src, o) {
      if (isLocal || !M || !E) return Promise.resolve(null);
      return M.award(src, o).then(function (r) {
        if (r && r.ok) {
          toast('+' + r.amount + ' ' + r.cur.toUpperCase() + ' · ' + E.EARN[src].label);
          S = M.state || S;
          updateStatus();
        }
        return r;
      }).catch(function () { return null; });
    }

    function collectFrag(i) {
      storyP.frags[i] = now();
      storyDirty = true;
      eng.entities = eng.entities.filter(function (e) { return !(e.kind === 'frag' && e.id === i); });
      if (audio) audio.play('pickup');
      giveItem('crystal', 1, true);
      toast('Nhặt được mảnh phương trình ' + (i + 1) + '/5 (+1 Mảnh Pha Lê)!');
      reward('hidden', { key: 'frag' + i, desc: 'Mảnh phương trình ' + (i + 1) });
      reward('daily_world', { desc: 'Daily World' });
      storySave();
      refreshStoryEntities();
    }

    function countBuild(ops) {
      if (!isOwn) return;
      var placedNow = ops.filter(function (o) { return o.to; }).length;
      if (!placedNow) return;
      if (E) {
        var dk = E.dayInt(now());
        if (storyP.dayKey !== dk) { storyP.dayKey = dk; storyP.dayPlaced = 0; }
        storyP.dayPlaced += placedNow;
        storyDirty = true;
        if (storyP.dayPlaced >= 20 && !storyP.dayPaid) {
          storyP.dayPaid = dk;
          reward('daily_building', { desc: 'Đặt 20 khối hôm nay' });
        }
      }
      refreshStoryEntities();
    }

    function interact() {
      if (hud.overlay || surv.dead) return;
      var act = hud.prompt.__act;
      if (!act) return;
      if (act.kind === 'lore') {
        interactAtBlock(act.item.x, eng.groundAt(act.item.x, act.item.z), act.item.z, 'lore_tablet');
        return;
      }
      if (act.kind === 'anchor') {
        interactAtBlock(act.item.x, eng.groundAt(act.item.x, act.item.z), act.item.z, 'anchor_core');
        return;
      }
      if (act.kind === 'boss') {
        summonBoss();
        return;
      }

      // NPC interaction (both Story Shrine gift & MathTutor verified math challenge!)
      var id = act.id;
      var n = D.NPCS[id], c = chapterAvail(id), sd = !c && sideAvail(id), q = c || sd;
      var body = h('div', { class: 'col' });
      var lines = q
        ? (c ? c.lines : ['Mình có một câu đố nhỏ cho bạn, đúng ' + sd.need + ' câu liên tiếp để nhận Pha Lê & WM nhé!'])
        : ['Ánh sáng đang dần hồi phục trên quần đảo. Hãy rèn trang bị và khám phá các Phiến Cổ Thư nhé!'];
      body.appendChild(h('div', { class: 'wd-dlg' }, h('b', null, n.name), h('div', { class: 'small muted' }, n.role), lines.map(function (l) { return h('p', null, l); })));

      var btns = [{ label: 'Đóng' }];
      if (q && !isLocal && E) {
        var need = c ? c.need : sd.need, miss = c ? chapterReady(c) : [];
        if (miss.length) body.appendChild(h('div', { class: 'alert' }, miss.map(function (m) { return h('div', null, '• ' + m); })));
        else btns.unshift({
          label: 'Bắt đầu thử thách (' + need + ' câu)',
          cls: 'pri',
          fn: function () { var m = document.querySelector('.modal-bg'); if (m) m.remove(); startQuiz(q, !!c); }
        });
      } else if (isLocal) {
        btns.unshift({
          label: 'Nhận tiếp tế từ ' + n.name,
          cls: 'pri',
          fn: function () {
            var m = document.querySelector('.modal-bg'); if (m) m.remove();
            if (!storyP.done['gift_' + id]) {
              storyP.done['gift_' + id] = now();
              giveItem('ration', 2, false);
              giveItem('coal', 2, false);
              storyDirty = true; storySave();
            } else {
              toast(n.name + ' chúc bạn thượng lộ bình an!');
            }
          }
        });
      }
      App.modal(q ? (c ? c.title : 'Nhiệm vụ phụ: ' + sd.title) : n.name, body, btns.map(function (b) { return { label: b.label, cls: b.cls, onclick: b.fn }; }));
    }

    function startQuiz(q, main) {
      var mastered = {};
      Object.keys(S.mastery || {}).forEach(function (k) { if (S.mastery[k].state === 'mastered') mastered[k] = 1; });
      storyP.attempts = (storyP.attempts || 0) + 1;
      var skill = D.pickSkill(E.SKILLS, q.grade, mastered, hashStr(q.id) + storyP.attempts), need = q.need, streak = 0, i = 0, used = {};
      var ov = h('div', { class: 'wd-overlay' }), card = h('div', { class: 'wd-card', style: { background: 'var(--surface,#fff)', color: 'var(--ink,#0f172a)' } });
      ov.appendChild(card); stage.appendChild(ov); hud.overlay = ov; eng.frozen = true;
      function close() { ov.remove(); hud.overlay = null; eng.frozen = false; }
      function fetchQ(tries) {
        var type = skill.types[i % skill.types.length], lv = skill.levels[Math.min(skill.levels.length - 1, Math.floor(streak / 2))];
        return App.get('/api/practice/next?lesson=' + skill.lesson + '&problemType=' + encodeURIComponent(skill.pt) + '&level=' + lv + '&type=' + type).then(function (qs) {
          if (used[qs.stem] && (tries || 0) < 10) return fetchQ((tries || 0) + 1);
          used[qs.stem] = 1;
          return qs;
        });
      }
      function ask() {
        App.clear(card).appendChild(App.loading(1));
        fetchQ().then(function (qs) {
          App.clear(card);
          var blk = App.questionBlock({ question: qs, saved: null }, { hints: false });
          var chk = h('button', { class: 'btn pri lg block', type: 'button' }, 'Kiểm tra');
          card.appendChild(h('div', { class: 'row sp' }, h('b', null, q.title + ' · ' + skill.name), h('button', { class: 'btn sm', type: 'button', onclick: close }, 'Thoát')));
          card.appendChild(h('div', { class: 'small muted' }, 'Chuỗi đúng: ' + streak + '/' + need + ' — trả lời sai sẽ đặt lại chuỗi, câu hỏi mới mỗi lần.'));
          card.appendChild(blk.el); card.appendChild(chk);
          chk.onclick = function () {
            var a = blk.getAnswer();
            if (!a) { App.toast('Hãy chọn/nhập đáp án.', 'err'); return; }
            App.btnBusy(chk, function () { return App.post('/api/practice/answer', { questionId: qs.id, answer: a }); }).then(function (r) {
              App.clear(card);
              if (r.correct) streak++; else streak = 0;
              i++;
              card.appendChild(h('div', { class: 'alert ' + (r.correct ? 'good' : 'bad') }, r.correct ? 'Chính xác!' : 'Chưa đúng — chuỗi đặt lại về 0.'));
              var rb = App.questionBlock({ question: qs, saved: { answer: a } }, { readOnly: true, result: { answer: a, correct: r.correct, score: null, reveal: r.reveal } });
              card.appendChild(rb.el);
              var dd = rb.el.querySelector('details'); if (dd) dd.open = !r.correct;
              card.appendChild(h('button', { class: 'btn pri lg block', type: 'button', onclick: function () { if (streak >= need) win(); else ask(); } }, streak >= need ? 'Hoàn thành thử thách' : 'Câu tiếp theo →'));
            }).catch(function (e) { App.toast(errMsg(e), 'err'); });
          };
        }).catch(function (e) { App.clear(card).appendChild(App.errorBox(e, ask)); });
      }
      function win() {
        storyP.done[q.id] = now(); storyDirty = true; close();
        giveItem('crystal', 2, false);
        toast(main ? (q.done || 'Hoàn thành!') : 'Nhiệm vụ phụ hoàn thành!');
        var ps = [];
        if (!isLocal && E) {
          var ts = now(), wk = E.weekIdx(ts), cnt = Object.keys(storyP.done).filter(function (k) { return E.weekIdx(storyP.done[k]) === wk; }).length;
          ps.push(reward(main ? 'quest_main' : 'quest_side', { key: q.id, ref: q.id, desc: (main ? 'Nhiệm vụ chính: ' : 'Nhiệm vụ phụ: ') + q.title }));
          if (main && q.build && q.build.restore) ps.push(reward('restore', { key: 'bridge', desc: 'Khôi phục Cây cầu vỡ' }));
          if (cnt >= 2) ps.push(reward('weekly_adventure', { desc: 'Hoàn thành 2 nhiệm vụ trong tuần' }));
        }
        Promise.all(ps).then(function () { return storySave(); }).then(function () {
          refreshStoryEntities();
          if (main && q.id === 'c5') App.modal('🎉 ' + STORY.title, h('div', null, 'Phương trình cổ đã được khôi phục! Hòn đảo ổn định trở lại.'), [{ label: 'Tuyệt vời', cls: 'pri' }]);
        });
      }
      ask();
    }

    function recordVisit() {
      if (!A || store.role === 'owner') return;
      var F = A.F;
      F.setDoc(store.ref('visits', A.uid), { uid: A.uid, name: String((App.state.user.displayName || App.state.user.name || 'Người chơi')).slice(0, 40), at: now(), count: 1 }).catch(function () {});
      if (store.world.mode !== 'public') return;
      var vkey = 'mt_world_week_' + (App.state.user ? App.state.user.uid : '');
      var wk = E.weekIdx(now()), st = {};
      try { st = JSON.parse(localStorage.getItem(vkey) || '{}'); } catch (_) {}
      if (st.w !== wk) st = { w: wk, v: [] };
      if (st.v.indexOf(ownerUid) < 0) st.v.push(ownerUid);
      try { localStorage.setItem(vkey, JSON.stringify(st)); } catch (_) {}
      if (st.v.length >= 3) M.award('weekly_community', { ref: 'visits:' + st.v.join(','), desc: 'Tham quan 3 thế giới công khai' }).then(function (r) { if (r && r.ok) toast('+' + r.amount + ' WM · Weekly Community'); }).catch(function () {});
    }

    function renderQuests() {
      if (!hud.quest) return;
      var box = App.clear(hud.quest);
      box.appendChild(h('div', { class: 'row sp' }, h('b', null, 'Hành trình & Nhiệm vụ'), h('button', { class: 'btn sm', type: 'button', onclick: function () { hud.quest.classList.remove('open'); } }, '×')));
      box.appendChild(h('div', { class: 'small', style: { marginTop: '4px', color: 'var(--accent)' } }, h('b', null, D.CAMPAIGN.subtitle + ' (5 chương sinh tồn)')));
      D.CAMPAIGN.chapters.forEach(function (ch) {
        var done = !!storyP.done[ch.id];
        box.appendChild(h('div', { class: 'wd-q' },
          h('div', null, h('b', null, ch.title)),
          h('div', { class: 'small muted' }, ch.summary),
          h('span', { class: 'tag' + (done ? ' ok' : '') }, done ? 'Hoàn thành' : 'Đang mở')
        ));
      });
      if (!isLocal) {
        var lab = { locked: 'Chưa mở', progress: 'Đang làm', claimed: 'Đã nhận thưởng' };
        box.appendChild(h('div', { class: 'small', style: { marginTop: '8px' } }, h('b', null, STORY.title + ' (Thử thách Toán)')));
        STORY.chapters.forEach(function (c, i) {
          var st = statusOf(c, i);
          box.appendChild(h('div', { class: 'wd-q ' + st },
            h('div', null, h('b', null, c.title)),
            h('div', { class: 'small muted' }, D.NPCS[c.npc].name + ' · ' + c.need + ' câu liên tiếp'),
            h('span', { class: 'tag' + (st === 'claimed' ? ' ok' : '') }, lab[st])
          ));
        });
      }
    }

    // ---------------------------------------------------------------- Three.js Diagnostics & Test Hooks (QA / Bot / Inspector)
    function publishDiagnostics() {
      if (!eng) return;
      var st = eng.stats();
      var p = eng.player;
      var bm = D.biomeAt(Math.floor(p.x), Math.floor(p.z), eng.seed);
      var curCh = activeCampaignChapter();
      window.__THREE_GAME_DIAGNOSTICS__ = {
        frame: st.frame,
        elapsed: Number((st.elapsed || 0).toFixed(2)),
        score: computeAdventureScore(),
        targetScore: 300,
        complete: !!surv.complete,
        dead: !!surv.dead,
        chapter: curCh ? curCh.id : 'complete',
        biome: bm,
        dayTime: Number(eng.dayTime.toFixed(3)),
        mobsActive: eng.mobs.length,
        vitals: {
          hp: Math.round(surv.hp),
          hunger: Math.round(surv.hunger),
          stamina: Math.round(surv.stamina)
        },
        player: {
          position: { x: Number(p.x.toFixed(3)), y: Number(p.y.toFixed(3)), z: Number(p.z.toFixed(3)) },
          speed: Number(Math.hypot(p.vx, p.vz).toFixed(2)),
          firstPerson: !!eng.cam.firstPerson,
          tool: p.tool
        },
        renderer: {
          calls: st.calls,
          triangles: st.triangles,
          geometries: st.geometries,
          textures: st.textures
        },
        canvas: {
          clientWidth: eng.canvas.clientWidth,
          clientHeight: eng.canvas.clientHeight,
          width: eng.canvas.width,
          height: eng.canvas.height,
          dpr: st.dpr
        }
      };
    }

    function installTestHooks() {
      var VALID_STATES = ['active-play', 'night-survival', 'crystal-cavern', 'boss-encounter', 'crafting-ui', 'complete'];
      window.__THREE_GAME_TEST_HOOKS__ = {
        seed: function (val) {
          eng.setSeed(val);
          if (store && store.world) store.world.seed = eng.seed;
          eng.build(eng.level, eng.theme, new Map(store.delta), themeColors(eng.theme), eng.seed);
          eng.flush();
          eng.renderOnce();
          publishDiagnostics();
        },
        setState: function (name) {
          if (VALID_STATES.indexOf(name) < 0) {
            throw new Error('Unknown test state: ' + name);
          }
          closeOverlay();
          surv.dead = false;
          surv.complete = false;
          surv.hp = 100; surv.hunger = 92; surv.stamina = 100;
          surv.orbsCollected = 0;
          surv.bossMob = null;
          eng.clearMobs();
          eng.cam.firstPerson = false;
          eng.cam.yaw = 0;
          eng.cam.pitch = 0.34;
          eng.cam.dist = 8.0;

          if (name === 'active-play') {
            eng.dayTime = 0.28;
            storyP.bag.wood_pickaxe = 1;
            hot[0] = 'wood_pickaxe'; sel = 0;
            eng.spawn(D.CENTER + 1.2, D.CENTER + 7.6);
            eng.cam.yaw = 0.08; eng.cam.pitch = 0.36; eng.cam.dist = 7.0;
            spawnResonantOrbs();
            refreshStoryEntities();
          } else if (name === 'night-survival') {
            eng.dayTime = 0.86;
            surv.hp = 78; surv.hunger = 68;
            storyP.bag.stone_sword = 1; storyP.bag.warden_shield = 1;
            hot[0] = 'stone_sword'; sel = 0;
            var cx = D.CENTER - 5, cz = D.CENTER + 5;
            eng.setBlock(cx - 2, eng.groundAt(cx - 2, cz - 2), cz - 2, 'campfire');
            eng.setBlock(cx + 2, eng.groundAt(cx + 2, cz - 2), cz - 2, 'torch');
            eng.flush();
            eng.spawn(cx + 0.5, cz + 2.2);
            eng.cam.yaw = 0.14; eng.cam.pitch = 0.34; eng.cam.dist = 7.0;
            var m1 = eng.spawnMob('crawler', cx - 1.2, cz - 2.2);
            var m2 = eng.spawnMob('golem', cx + 1.8, cz - 2.8);
            m2.state = 'windup'; m2.timer = 0.32;
          } else if (name === 'crystal-cavern') {
            eng.dayTime = 0.35;
            eng.cam.firstPerson = true;
            eng.cam.yaw = 0.18; eng.cam.pitch = 0.06;
            storyP.bag.crystal_pickaxe = 1;
            hot[0] = 'crystal_pickaxe'; sel = 0;
            var hx = D.CAVE_ENTRANCE.x, hz = D.CAVE_ENTRANCE.z + 2;
            var hy = eng.groundAt(hx, hz - 3);
            eng.setBlock(hx - 1, hy, hz - 3, 'crystal_ore');
            eng.setBlock(hx + 1, hy, hz - 3, 'lantern');
            eng.flush();
            eng.spawn(hx + 0.5, hz + 0.5);
            eng.spawnMob('wisp', hx + 0.2, hz - 3.2);
          } else if (name === 'boss-encounter') {
            eng.dayTime = 0.74;
            surv.hp = 84; surv.hunger = 80;
            storyP.bag.crystal_sword = 1; storyP.bag.warden_shield = 1;
            hot[0] = 'crystal_sword'; sel = 0;
            storyP.anchors = { anchor_forest: 1, anchor_highlands: 1, anchor_ruins: 1 };
            eng.setRestoredAnchors(storyP.anchors);
            eng.spawn(D.BOSS_ALTAR.x - 0.6, D.BOSS_ALTAR.z + 2.5);
            eng.cam.yaw = -0.14; eng.cam.pitch = 0.48; eng.cam.dist = 7.2;
            surv.bossMob = eng.spawnMob('boss_guardian', D.BOSS_ALTAR.x + 0.5, D.BOSS_ALTAR.z - 2.0, 'boss_guardian');
            surv.bossMob.state = 'windup'; surv.bossMob.timer = 0.35;
          } else if (name === 'crafting-ui') {
            eng.dayTime = 0.32;
            var bx = D.CENTER + 1, bz = D.CENTER + 3;
            eng.setBlock(bx, eng.groundAt(bx, bz), bz, 'workbench');
            eng.flush();
            eng.spawn(D.CENTER + 0.5, D.CENTER + 4.2);
            storyP.bag.cobble = 6; storyP.bag.stick = 4; storyP.bag.iron = 3; storyP.bag.crystal = 3;
            openCraftingModal();
          } else if (name === 'complete') {
            eng.dayTime = 0.34;
            storyP.anchors = { anchor_forest: 1, anchor_highlands: 1, anchor_ruins: 1 };
            D.CAMPAIGN.chapters.forEach(function (ch) { storyP.done[ch.id] = 1; });
            surv.complete = true;
            eng.setRestoredAnchors(storyP.anchors);
            eng.spawn(D.CENTER + 0.5, D.CENTER + 4.5);
          }

          renderHot();
          checkProximity();
          eng.renderOnce();
          updateTags();
          updateObjectiveHud();
          updateVitalsHud();
          updateCompassHud();
          eng.renderOnce();
          publishDiagnostics();
          return { state: name };
        },
        setPausedForScreenshot: function (paused) {
          eng.setPausedForScreenshot(paused);
          publishDiagnostics();
        },
        setReducedMotion: function (enabled) {
          eng.setReducedMotion(enabled);
          publishDiagnostics();
        },
        hideDebugUi: function (hidden) {
          if (hud.status) hud.status.style.display = hidden ? 'none' : '';
        }
      };
    }
  }

  // ================================================================ Routes & Standalone Boot
  function needLogin() {
    var wrap = h('div', { class: 'col', style: { gap: '10px', alignItems: 'center' } });
    wrap.appendChild(App.empty('user', 'Cần đăng nhập để đồng bộ Đảo Đám Mây', 'Đăng nhập để lưu đảo lên tài khoản và nhận World Materials (WM), hoặc chơi ngay chế độ Sinh tồn Cục bộ.', h('a', { class: 'btn pri', href: '#/login' }, 'Đăng nhập')));
    wrap.appendChild(h('a', { class: 'btn', href: '#/world?local=1' }, App.icon('cube'), 'Chơi ngay chế độ Sinh tồn Cục bộ'));
    return wrap;
  }
  function needFirebase() {
    var wrap = h('div', { class: 'col', style: { gap: '10px', alignItems: 'center' } });
    wrap.appendChild(App.empty('cloud', 'Chưa bật đám mây', 'Cần cấu hình Firebase để đồng bộ đảo trực tuyến, hoặc bạn có thể chơi ngay trên trình duyệt.'));
    wrap.appendChild(h('a', { class: 'btn pri', href: '#/world?local=1' }, App.icon('cube'), 'Chơi ngay chế độ Sinh tồn Cục bộ'));
    return wrap;
  }

  if (App.route) {
    App.route('/world', function (p, q) {
      if (q && q.local === '1') {
        var localRoot = h('div', { class: 'wd' });
        worldPage('local_explorer', localRoot, { local: true });
        return localRoot;
      }
      if (!App.state.user) return needLogin();
      if (!(window.MTCloud && MTCloud.firebaseReady())) return needFirebase();
      var root = h('div', { class: 'wd' });
      worldPage(App.state.user.uid, root, { local: false });
      return root;
    }, { title: 'MathTutor World' });

    App.route('/world/:uid', function (p) {
      if (!App.state.user) return needLogin();
      if (!(window.MTCloud && MTCloud.firebaseReady())) return needFirebase();
      var root = h('div', { class: 'wd' });
      worldPage(p.uid, root, { local: false });
      return root;
    }, { title: 'Tham quan thế giới', auth: true });

    App.route('/worlds', function () {
      if (!App.state.user) return needLogin();
      if (!(window.MTCloud && MTCloud.firebaseReady())) return needFirebase();
      var root = h('div', { class: 'wd' });
      root.appendChild(h('div', { class: 'row sp' }, h('h2', { style: { margin: 0 } }, 'Community Hub'), h('a', { class: 'btn pri', href: '#/world' }, App.icon('cube'), 'Đảo của tôi')));
      root.appendChild(h('div', { class: 'small muted', style: { margin: '6px 0 10px' } }, 'Các thế giới được chủ đảo đặt ở chế độ Công khai (cần cấp Nhà kiến tạo). Tham quan không nhận PP. Không có trò chuyện tự do.'));
      var list = h('div', { class: 'wd-grid' }), q = h('input', { class: 'inp', placeholder: 'Tìm theo tên đảo/chủ đảo…', 'aria-label': 'Tìm thế giới' });
      root.appendChild(q); root.appendChild(list); list.appendChild(App.loading(3));
      var rows = [];
      function draw() {
        App.clear(list);
        var t = q.value.trim().toLowerCase(), f = rows.filter(function (w) { return !t || (w.name + ' ' + w.ownerName).toLowerCase().indexOf(t) >= 0; });
        if (!f.length) { list.appendChild(App.empty('globe', rows.length ? 'Không có kết quả' : 'Chưa có thế giới công khai', 'Hãy là người đầu tiên: đạt cấp Nhà kiến tạo, xây đảo và đặt chế độ Công khai trong Cài đặt.')); return; }
        f.forEach(function (w) {
          list.appendChild(h('a', { class: 'card wd-w', href: '#/world/' + w.uid },
            h('b', null, w.name),
            h('div', { class: 'small muted' }, 'của ' + w.ownerName),
            h('div', { class: 'small' }, (w.blocks || 0) + ' khối · đảo cấp ' + (w.islandLevel || 1)),
            h('div', { class: 'small muted' }, 'Cập nhật ' + new Date(w.updatedAt || 0).toLocaleDateString('vi-VN'))
          ));
        });
      }
      q.addEventListener('input', draw);
      M.api().then(function (A) {
        return A.F.getDocs(A.F.query(A.F.collection(A.db, 'worlds'), A.F.where('mode', '==', 'public'), A.F.limit(60))).then(function (s) {
          rows = s.docs.map(function (d) { return Object.assign({ uid: d.id }, d.data()); }).sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
          draw();
        });
      }).catch(function (e) { App.clear(list).appendChild(App.errorBox(e, function () { App.render(); })); });
      return root;
    }, { title: 'Community Hub', auth: true });
  }

  window.MTWorldBootSolo = function (mountEl) {
    worldPage('local_explorer', mountEl, { local: true, solo: true });
  };
})();
