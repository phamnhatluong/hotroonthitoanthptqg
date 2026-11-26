/*
 * MTWorldAudio — Dimension-Aware Procedural Web Audio Synthesizer for MathTutor Minecraft World.
 *
 * Features:
 * - Volume groups: master, sfx, ui, ambience, music
 * - Safe user-gesture AudioContext unlock (zero autoplay errors)
 * - Authentic voxel dig/place pops (grass, wood, stone, glass, amethyst), portal shimmer warp,
 *   End Crystal shatter explosion, Ender Dragon wingbeat & roar, and Dragon Egg harmonic chime
 * - Dimension-specific ambient beds: Overworld breeze, Nether rumble/crackle, End void choir, Dragon Boss tension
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
    var ambState = { mode: null, timer: 0 };
    var lastAt = {};
    var volumes = { master: 0.72, sfx: 0.85, ui: 0.58, ambience: 0.40, music: 0.32 };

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

    function noiseBurst(dur, filterFreq, filterType, vol, group, delay) {
      var c = ctx;
      var t0 = c.currentTime + (delay || 0);
      var len = Math.max(64, Math.floor(c.sampleRate * dur));
      var buf = c.createBuffer(1, len, c.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) {
        var env = Math.pow(1 - i / len, 1.75);
        data[i] = (((i * 9301 + 49297) % 233280) / 116640 - 1) * env;
      }
      var src = c.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = vary(1, 0.14);
      var flt = c.createBiquadFilter();
      flt.type = filterType || 'bandpass';
      flt.frequency.value = vary(filterFreq || 900, 0.16);
      flt.Q.value = 1.35;
      var g = c.createGain();
      g.gain.setValueAtTime(vol || 0.25, t0);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      src.connect(flt);
      flt.connect(g);
      g.connect(gains[group || 'sfx'] || gains.master);
      src.start(t0);
    }

    function tone(freq0, freq1, dur, type, vol, group, delay) {
      var c = ctx;
      var t0 = c.currentTime + (delay || 0);
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(Math.max(22, freq0), t0);
      if (freq1 && freq1 !== freq0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(22, freq1), t0 + dur);
      }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol || 0.20, t0 + Math.min(0.015, dur * 0.24));
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      osc.connect(g);
      g.connect(gains[group || 'sfx'] || gains.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }

    function classifyBlockSound(blockId) {
      var s = String(blockId || '');
      if (/amethyst|diamond|emerald|crystal/.test(s)) return 'chime';
      if (/glass|ice/.test(s)) return 'glass';
      if (/grass|leaves|dirt|sand|gravel|soul_sand|short_grass|fern|flower|poppy|dandelion|bush/.test(s)) return 'foliage';
      if (/planks|log|crafting|bookshelf|barrel|door|trapdoor|ladder|signpost/.test(s)) return 'wood';
      return 'stone';
    }

    function play(event, detail) {
      detail = detail || {};
      var kind = classifyBlockSound(detail.blockId || detail.mat || '');
      switch (event) {
        case 'ui_click':
          if (!canPlay('ui_click', 35)) return;
          tone(vary(680, 0.06), 900, 0.06, 'sine', 0.15, 'ui');
          break;
        case 'ui_open':
          if (!canPlay('ui_open', 60)) return;
          tone(440, 660, 0.09, 'triangle', 0.16, 'ui');
          tone(660, 880, 0.11, 'sine', 0.12, 'ui', 0.045);
          break;
        case 'step':
          if (!canPlay('step', 195)) return;
          if (kind === 'foliage') noiseBurst(0.06, 540, 'bandpass', 0.09, 'sfx');
          else if (kind === 'wood') { noiseBurst(0.05, 760, 'lowpass', 0.09, 'sfx'); tone(180, 120, 0.05, 'triangle', 0.08, 'sfx'); }
          else noiseBurst(0.05, 1380, 'bandpass', 0.09, 'sfx');
          break;
        case 'jump':
          if (!canPlay('jump', 120)) return;
          tone(vary(195, 0.08), 335, 0.12, 'sine', 0.16, 'sfx');
          break;
        case 'land':
          if (!canPlay('land', 120)) return;
          noiseBurst(0.08, 380, 'lowpass', 0.18, 'sfx');
          tone(115, 64, 0.08, 'sine', 0.14, 'sfx');
          break;
        case 'fly_toggle':
          if (!canPlay('fly_toggle', 100)) return;
          tone(330, 660, 0.16, 'sine', 0.18, 'ui');
          noiseBurst(0.12, 1200, 'highpass', 0.10, 'sfx');
          break;
        case 'mine_tick':
          if (!canPlay('mine_tick', 105)) return;
          if (kind === 'chime') tone(vary(980, 0.16), 1320, 0.12, 'sine', 0.16, 'sfx');
          else if (kind === 'wood') { noiseBurst(0.05, 820, 'bandpass', 0.15, 'sfx'); tone(vary(240, 0.12), 165, 0.055, 'triangle', 0.14, 'sfx'); }
          else if (kind === 'foliage') noiseBurst(0.055, 640, 'bandpass', 0.14, 'sfx');
          else { noiseBurst(0.055, 1780, 'bandpass', 0.15, 'sfx'); tone(vary(490, 0.14), 340, 0.05, 'triangle', 0.13, 'sfx'); }
          break;
        case 'block_break':
          if (!canPlay('block_break', 40)) return;
          if (kind === 'glass') {
            noiseBurst(0.14, 3200, 'highpass', 0.24, 'sfx');
            tone(1480, 880, 0.11, 'sine', 0.18, 'sfx');
            tone(1960, 1120, 0.09, 'triangle', 0.14, 'sfx', 0.03);
          } else if (kind === 'chime') {
            [784, 1046.5, 1318.5].forEach(function (f, i) { tone(vary(f, 0.04), f * 1.01, 0.28, 'sine', 0.18, 'sfx', i * 0.04); });
          } else if (kind === 'foliage') {
            noiseBurst(0.14, 620, 'bandpass', 0.26, 'sfx');
            tone(vary(210, 0.1), 110, 0.11, 'triangle', 0.14, 'sfx');
          } else {
            noiseBurst(0.15, 860, 'bandpass', 0.28, 'sfx');
            tone(vary(250, 0.12), 96, 0.14, 'sawtooth', 0.18, 'sfx');
          }
          break;
        case 'block_place':
          if (!canPlay('block_place', 40)) return;
          if (kind === 'chime') {
            tone(vary(880, 0.08), 1174, 0.18, 'sine', 0.18, 'sfx');
          } else if (kind === 'wood') {
            noiseBurst(0.06, 720, 'lowpass', 0.18, 'sfx');
            tone(vary(260, 0.08), 320, 0.07, 'triangle', 0.18, 'sfx');
          } else {
            noiseBurst(0.065, 920, 'lowpass', 0.18, 'sfx');
            tone(vary(300, 0.1), 370, 0.07, 'triangle', 0.17, 'sfx');
          }
          break;
        case 'portal_warp':
          if (!canPlay('portal_warp', 350)) return;
          noiseBurst(0.65, 580, 'bandpass', 0.26, 'sfx');
          tone(196, 523.25, 0.62, 'sine', 0.24, 'sfx');
          tone(293.66, 783.99, 0.58, 'triangle', 0.18, 'sfx', 0.08);
          break;
        case 'crystal_shatter':
          if (!canPlay('crystal_shatter', 160)) return;
          noiseBurst(0.45, 420, 'lowpass', 0.38, 'sfx');
          noiseBurst(0.28, 2800, 'highpass', 0.24, 'sfx', 0.02);
          tone(160, 44, 0.48, 'sawtooth', 0.32, 'sfx');
          [880, 1174.6, 1567.9].forEach(function (f, idx) {
            tone(f, f * 0.96, 0.26, 'sine', 0.16, 'sfx', 0.04 + idx * 0.05);
          });
          break;
        case 'npc_mastered':
        case 'lore_unlock':
          if (!canPlay('npc_mastered', 150)) return;
          [440, 554.37, 659.25, 880].forEach(function (f, idx) {
            tone(f, f * 1.01, 0.26, 'triangle', 0.19, 'ui', idx * 0.065);
          });
          break;
        case 'chapter_unlock':
          if (!canPlay('chapter_unlock', 250)) return;
          [261.63, 329.63, 392.0, 523.25, 659.25].forEach(function (f, idx) {
            tone(f, f * 1.01, 0.42, 'triangle', 0.22, 'music', idx * 0.08);
          });
          break;
        case 'boss_roar':
          if (!canPlay('boss_roar', 350)) return;
          noiseBurst(0.62, 260, 'lowpass', 0.38, 'sfx');
          tone(118, 42, 0.65, 'sawtooth', 0.32, 'sfx');
          tone(174, 62, 0.58, 'triangle', 0.24, 'sfx', 0.06);
          break;
        case 'dragon_egg':
          if (!canPlay('dragon_egg', 250)) return;
          [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach(function (f, idx) {
            tone(f, f * 1.005, 0.55, 'sine', 0.20, 'music', idx * 0.085);
          });
          break;
        case 'victory':
          if (!canPlay('victory', 400)) return;
          [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5].forEach(function (f, idx) {
            tone(f, f, 0.52, 'triangle', 0.23, 'music', idx * 0.095);
          });
          break;
      }
    }

    var SCALES = {
      overworld:    [261.63, 293.66, 329.63, 392.00, 440.00, 523.25], // Calm C-major piano/harp feel
      nether:       [130.81, 138.59, 164.81, 196.00, 207.65, 246.94], // Deep C-phrygian ember drone
      end:          [220.00, 261.63, 311.13, 329.63, 415.30, 493.88], // Ethereal void shimmer
      dragon_arena: [146.83, 155.56, 196.00, 220.00, 233.08, 293.66]  // Urgent D-minor boss pulse
    };
    var noteIdx = 0;

    function stopAmbience() {
      if (ambState.timer) {
        clearInterval(ambState.timer);
        ambState.timer = 0;
      }
      ambState.mode = null;
    }

    function setAmbience(mode) {
      if (ambState.mode === mode && ambState.timer) return;
      ambState.mode = mode;
      if (ambState.timer) clearInterval(ambState.timer);
      if (!mode) { stopAmbience(); return; }
      var intervalMs = mode === 'dragon_arena' ? 680 : mode === 'nether' ? 1350 : 1650;
      ambState.timer = setInterval(function () {
        if (muted || paused || !ctx || ctx.state !== 'running') return;
        var scale = SCALES[ambState.mode] || SCALES.overworld;
        var f = scale[(noteIdx * 3 + Math.floor(rng() * 2)) % scale.length];
        noteIdx = (noteIdx + 1) % 16;
        var wave = ambState.mode === 'dragon_arena' ? 'sawtooth' : ambState.mode === 'nether' ? 'triangle' : 'sine';
        var vol = ambState.mode === 'dragon_arena' ? 0.10 : 0.075;
        tone(f, f * 1.003, ambState.mode === 'dragon_arena' ? 0.55 : 1.45, wave, vol, 'music');
        if (noteIdx % 2 === 0) {
          var fltFreq = ambState.mode === 'nether' ? 280 : ambState.mode === 'end' ? 420 : 680;
          noiseBurst(0.72, fltFreq, 'lowpass', 0.04, 'ambience');
        }
      }, intervalMs);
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
