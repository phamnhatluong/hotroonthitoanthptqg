/*
 * MTWorldAudio — Procedural Web Audio API SFX, Ambience & Adaptive Music Synthesizer.
 * Follows threejs-audio-generator workflows:
 * - Volume groups: master, sfx, ui, ambience, music
 * - User-gesture AudioContext unlock (no autoplay errors)
 * - Deterministic pitch variance via injected seeded RNG + ducking during hitstop
 * - Clean loop start/stop on pause, mute, visibility change, and scene teardown
 */
(function () {
  'use strict';

  function create(rngFn) {
    var rng = typeof rngFn === 'function' ? rngFn : function () { return 0.5; };
    var ctx = null;
    var gains = {};
    var muted = false;
    var paused = false;
    var duck = 1.0;
    var ambState = { mode: null, timer: 0, nodes: [] };
    var lastAt = {};
    var volumes = { master: 0.72, sfx: 0.85, ui: 0.55, ambience: 0.42, music: 0.34 };

    function ensureCtx() {
      if (ctx) return ctx;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        gains.master = ctx.createGain();
        gains.master.gain.value = muted ? 0 : volumes.master;
        gains.master.connect(ctx.destination);
        ['sfx', 'ui', 'ambience', 'music'].forEach(function (g) {
          gains[g] = ctx.createGain();
          gains[g].gain.value = volumes[g];
          gains[g].connect(gains.master);
        });
      } catch (_) {
        ctx = null;
      }
      return ctx;
    }

    function unlock() {
      var c = ensureCtx();
      if (!c) return Promise.resolve(false);
      if (c.state === 'suspended') {
        return c.resume().then(function () { return true; }).catch(function () { return false; });
      }
      return Promise.resolve(c.state === 'running');
    }

    function syncVolumes() {
      if (!ctx || !gains.master) return;
      var now = ctx.currentTime;
      gains.master.gain.setTargetAtTime(muted || paused ? 0.0001 : volumes.master, now, 0.04);
      gains.sfx.gain.setTargetAtTime(volumes.sfx, now, 0.03);
      gains.ui.gain.setTargetAtTime(volumes.ui, now, 0.03);
      gains.ambience.gain.setTargetAtTime(volumes.ambience * duck, now, 0.08);
      gains.music.gain.setTargetAtTime(volumes.music * duck, now, 0.08);
    }

    function canPlay(id, minGapMs) {
      if (muted || paused) return false;
      var c = ensureCtx();
      if (!c || c.state !== 'running') return false;
      var t = performance.now();
      if (minGapMs && lastAt[id] && t - lastAt[id] < minGapMs) return false;
      lastAt[id] = t;
      return true;
    }

    function vary(base, spread) {
      return base * (1 + (rng() - 0.5) * (spread || 0.12));
    }

    function noiseBurst(dur, filterFreq, filterType, vol, group) {
      var c = ctx;
      var len = Math.max(64, Math.floor(c.sampleRate * dur));
      var buf = c.createBuffer(1, len, c.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) {
        var env = Math.pow(1 - i / len, 1.8);
        data[i] = ((i * 9301 + 49297) % 233280 / 116640 - 1) * env;
      }
      var src = c.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = vary(1, 0.16);
      var flt = c.createBiquadFilter();
      flt.type = filterType || 'bandpass';
      flt.frequency.value = vary(filterFreq || 900, 0.18);
      flt.Q.value = 1.4;
      var g = c.createGain();
      g.gain.setValueAtTime(vol || 0.3, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      src.connect(flt);
      flt.connect(g);
      g.connect(gains[group || 'sfx'] || gains.master);
      src.start();
    }

    function tone(freq0, freq1, dur, type, vol, group, delay) {
      var c = ctx;
      var t0 = c.currentTime + (delay || 0);
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(Math.max(24, freq0), t0);
      if (freq1 && freq1 !== freq0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(24, freq1), t0 + dur);
      }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol || 0.22, t0 + Math.min(0.015, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      osc.connect(g);
      g.connect(gains[group || 'sfx'] || gains.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }

    function play(event, detail) {
      detail = detail || {};
      switch (event) {
        case 'ui_click':
          if (!canPlay('ui_click', 35)) return;
          tone(vary(660, 0.06), 880, 0.065, 'sine', 0.16, 'ui');
          break;
        case 'ui_open':
          if (!canPlay('ui_open', 60)) return;
          tone(420, 640, 0.09, 'triangle', 0.16, 'ui');
          tone(640, 860, 0.11, 'sine', 0.12, 'ui', 0.045);
          break;
        case 'step':
          if (!canPlay('step', 190)) return;
          noiseBurst(0.055, detail.mat === 'stone' ? 1350 : 620, 'bandpass', 0.10, 'sfx');
          break;
        case 'jump':
          if (!canPlay('jump', 120)) return;
          tone(vary(190, 0.08), 340, 0.13, 'sine', 0.18, 'sfx');
          break;
        case 'land':
          if (!canPlay('land', 120)) return;
          noiseBurst(0.09, 360, 'lowpass', 0.20, 'sfx');
          tone(110, 62, 0.09, 'sine', 0.16, 'sfx');
          break;
        case 'mine_tick':
          if (!canPlay('mine_tick', 110)) return;
          var hard = detail.tex === 'stone' || detail.tex === 'crystal_ore' || detail.tex === 'iron_ore';
          noiseBurst(0.06, hard ? 1850 : 880, 'bandpass', 0.16, 'sfx');
          tone(vary(hard ? 520 : 260, 0.14), hard ? 380 : 180, 0.055, 'triangle', 0.14, 'sfx');
          break;
        case 'block_break':
          if (!canPlay('block_break', 40)) return;
          noiseBurst(0.16, 780, 'bandpass', 0.30, 'sfx');
          tone(vary(240, 0.12), 98, 0.15, 'sawtooth', 0.18, 'sfx');
          break;
        case 'block_place':
          if (!canPlay('block_place', 45)) return;
          noiseBurst(0.07, 680, 'lowpass', 0.18, 'sfx');
          tone(vary(280, 0.1), 350, 0.075, 'triangle', 0.18, 'sfx');
          break;
        case 'pickup':
          if (!canPlay('pickup', 40)) return;
          tone(vary(587, 0.08), 880, 0.11, 'sine', 0.20, 'sfx');
          tone(880, 1174, 0.13, 'triangle', 0.15, 'sfx', 0.05);
          break;
        case 'craft':
          if (!canPlay('craft', 80)) return;
          tone(392, 523, 0.10, 'triangle', 0.22, 'ui');
          tone(523, 659, 0.11, 'triangle', 0.20, 'ui', 0.07);
          tone(659, 784, 0.18, 'sine', 0.22, 'ui', 0.14);
          break;
        case 'eat':
          if (!canPlay('eat', 100)) return;
          noiseBurst(0.08, 950, 'bandpass', 0.18, 'sfx');
          tone(330, 494, 0.14, 'sine', 0.16, 'sfx', 0.06);
          break;
        case 'swing':
          if (!canPlay('swing', 90)) return;
          noiseBurst(0.09, 1400, 'highpass', 0.16, 'sfx');
          tone(vary(320, 0.12), 150, 0.10, 'sine', 0.14, 'sfx');
          break;
        case 'hit_enemy':
          if (!canPlay('hit_enemy', 55)) return;
          noiseBurst(0.11, 1100, 'bandpass', 0.28, 'sfx');
          tone(vary(180, 0.14), 76, 0.13, 'sawtooth', 0.24, 'sfx');
          break;
        case 'enemy_die':
          if (!canPlay('enemy_die', 60)) return;
          noiseBurst(0.22, 620, 'lowpass', 0.30, 'sfx');
          tone(280, 72, 0.24, 'sawtooth', 0.24, 'sfx');
          tone(523, 784, 0.16, 'sine', 0.16, 'sfx', 0.08);
          break;
        case 'player_hurt':
          if (!canPlay('player_hurt', 120)) return;
          noiseBurst(0.16, 480, 'lowpass', 0.34, 'sfx');
          tone(165, 68, 0.20, 'sawtooth', 0.28, 'sfx');
          break;
        case 'anchor_restore':
          if (!canPlay('anchor_restore', 200)) return;
          [261.6, 329.6, 392.0, 523.2, 659.3].forEach(function (f, idx) {
            tone(f, f * 1.02, 0.42, 'sine', 0.20, 'sfx', idx * 0.075);
          });
          break;
        case 'lore_unlock':
          if (!canPlay('lore_unlock', 160)) return;
          [440, 554.4, 659.3, 880].forEach(function (f, idx) {
            tone(f, f, 0.24, 'triangle', 0.17, 'ui', idx * 0.065);
          });
          break;
        case 'boss_roar':
          if (!canPlay('boss_roar', 300)) return;
          noiseBurst(0.55, 280, 'lowpass', 0.38, 'sfx');
          tone(110, 46, 0.60, 'sawtooth', 0.32, 'sfx');
          tone(164, 68, 0.55, 'triangle', 0.24, 'sfx', 0.06);
          break;
        case 'victory':
          if (!canPlay('victory', 300)) return;
          [261.6, 329.6, 392.0, 523.2, 659.3, 784.0].forEach(function (f, idx) {
            tone(f, f, 0.48, 'triangle', 0.22, 'music', idx * 0.09);
          });
          break;
      }
    }

    // Gentle procedural ambient + musical arpeggio bed that adapts to Day / Night / Cave / Boss
    var SCALES = {
      day:   [261.6, 293.7, 329.6, 392.0, 440.0, 523.2],
      night: [220.0, 246.9, 261.6, 329.6, 349.2, 440.0],
      cave:  [196.0, 233.1, 261.6, 293.7, 392.0, 466.2],
      boss:  [146.8, 155.6, 196.0, 220.0, 233.1, 293.7]
    };
    var noteIdx = 0;

    function stopAmbience() {
      if (ambState.timer) { clearInterval(ambState.timer); ambState.timer = 0; }
      ambState.nodes.forEach(function (n) { try { n.stop(); n.disconnect(); } catch (_) {} });
      ambState.nodes = [];
      ambState.mode = null;
    }

    function setAmbience(mode) {
      if (ambState.mode === mode && ambState.timer) return;
      ambState.mode = mode;
      if (ambState.timer) clearInterval(ambState.timer);
      if (!mode) { stopAmbience(); return; }
      ambState.timer = setInterval(function () {
        if (muted || paused || !ctx || ctx.state !== 'running') return;
        var scale = SCALES[ambState.mode] || SCALES.day;
        var f = scale[(noteIdx * 3 + Math.floor(rng() * 2)) % scale.length];
        noteIdx = (noteIdx + 1) % 16;
        // Soft wind shimmer + sparse melodic note
        tone(f, f * 1.003, ambState.mode === 'boss' ? 0.55 : 1.35, ambState.mode === 'boss' ? 'sawtooth' : 'sine', ambState.mode === 'boss' ? 0.11 : 0.08, 'music');
        if (noteIdx % 2 === 0) {
          noiseBurst(0.75, ambState.mode === 'cave' ? 320 : ambState.mode === 'night' ? 460 : 680, 'lowpass', 0.045, 'ambience');
        }
      }, mode === 'boss' ? 620 : 1450);
    }

    function setDuck(v) {
      duck = Math.max(0.2, Math.min(1, v));
      syncVolumes();
    }

    function setMuted(m) {
      muted = !!m;
      syncVolumes();
    }

    function setPaused(p) {
      paused = !!p;
      syncVolumes();
    }

    function setVolume(group, v) {
      if (volumes[group] === undefined) return;
      volumes[group] = Math.max(0, Math.min(1, Number(v)));
      syncVolumes();
    }

    function setRng(fn) {
      if (typeof fn === 'function') rng = fn;
    }

    function dispose() {
      stopAmbience();
      if (ctx) {
        try { ctx.close(); } catch (_) {}
        ctx = null;
      }
    }

    return {
      unlock: unlock,
      play: play,
      setAmbience: setAmbience,
      stopAmbience: stopAmbience,
      setDuck: setDuck,
      setMuted: setMuted,
      setPaused: setPaused,
      setVolume: setVolume,
      setRng: setRng,
      isMuted: function () { return muted; },
      volumes: volumes,
      dispose: dispose
    };
  }

  window.MTWorldAudio = { create: create };
})();
