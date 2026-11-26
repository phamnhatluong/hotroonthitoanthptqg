/*
 * mobileControls.js — Authentic Minecraft Bedrock PE Multi-Touch Controller & Adaptive Mobile HUD.
 *
 * Features:
 * - Independent `pointerId` tracking via Pointer Events (Zero mouse event conflicts; simultaneous
 *   Left Joystick + Sprint Lock, Right Free Camera Look, and Thumb-Arc Action Hold/Tap!).
 * - Auto-detection (`pointer: coarse` || `navigator.maxTouchPoints > 0`) + manual override (`auto` | `on` | `off`).
 * - Thumb-Arc Right Cluster: Large Jump (`Nhảy`), Hold-to-Break/Attack (`Đập`), Place/Use (`Đặt`),
 *   Crouch/Sneak (`Ngồi`), and conditional Fly Up / Fly Down (`Bay lên` / `Hạ xuống` when flight unlocked).
 * - Portrait-to-Landscape gentle dismissible hint banner & instant Exam-Mode touch suspension.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MTMobileControls = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function detectTouchHardware(win) {
    win = win || (typeof window !== 'undefined' ? window : null);
    if (!win) return false;
    var coarse = !!(win.matchMedia && win.matchMedia('(pointer: coarse)').matches);
    var pts = (win.navigator && Number(win.navigator.maxTouchPoints)) || 0;
    return coarse || pts > 0;
  }

  function svgEl(markup) {
    var span = document.createElement('span');
    span.className = 'pe-ic';
    span.setAttribute('aria-hidden', 'true');
    span.innerHTML = markup;
    return span;
  }

  var PE_SVGS = {
    jump:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/></svg>',
    mine:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 3.5c3 1 5 3 6 6l-3 3-6-6 3-3z"/><path d="M13 8L4 17l3 3 9-9"/></svg>',
    place:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l8 4.5v9L12 20l-8-4.5v-9L12 2z"/><path d="M12 11v9"/><path d="M20 6.5l-8 4.5-8-4.5"/></svg>',
    crouch:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="6" r="2.5"/><path d="M7 15l5-4 5 4"/><path d="M8 20h8"/></svg>',
    flyUp:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 11 12 6 7 11"/><polyline points="17 18 12 13 7 18"/></svg>',
    flyDown:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="7 13 12 18 17 13"/><polyline points="7 6 12 11 17 6"/></svg>',
    rotate:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="6" width="16" height="12" rx="2"/><path d="M9 22h6"/></svg>'
  };

  function create(opts) {
    opts = opts || {};
    var stage = opts.stage;
    var eng = opts.eng;
    var onAudioUnlock = opts.onAudioUnlock || function () {};
    var onHoldBreakChange = opts.onHoldBreakChange || function () {};
    var onTapBreak = opts.onTapBreak || function () {};
    var onPlaceOrUse = opts.onPlaceOrUse || function () {};
    var onCrouchChange = opts.onCrouchChange || function () {};

    var touchMode = opts.touchMode || 'auto'; // 'auto' | 'on' | 'off'
    var touchSensitivity = Number(opts.touchSensitivity) || 1.0;
    var canFly = !!opts.canFly;
    var examOpen = false;
    var portraitDismissed = false;

    // Independent Multi-Touch Pointer Tracking State
    var joyPtrId = null;
    var lookPtrId = null;
    var breakPtrId = null;
    var flyUpPtrId = null;
    var flyDownPtrId = null;
    var lastLookX = 0;
    var lastLookY = 0;
    var sprintLocked = false;
    var breakHoldTimer = 0;
    var breakDidHold = false;

    // 1. Build Bedrock PE Left Virtual Joystick (Semi-transparent 45% + Sprint Lock!)
    var root = document.createElement('div');
    root.className = 'pe-controls-layer';

    var joyZone = document.createElement('div');
    joyZone.className = 'pe-joy-zone';
    joyZone.id = 'touch-stick';
    var joyBase = document.createElement('div');
    joyBase.className = 'pe-joy-base';
    var joyKnob = document.createElement('div');
    joyKnob.className = 'pe-joy-knob';
    joyKnob.id = 'touch-knob';
    var sprintBadge = document.createElement('div');
    sprintBadge.className = 'pe-sprint-badge';
    sprintBadge.textContent = 'KHÓA CHẠY NHANH';
    joyBase.appendChild(joyKnob);
    joyZone.appendChild(sprintBadge);
    joyZone.appendChild(joyBase);

    // 2. Right-Half Dedicated Touch Look Pad (behind thumb-arc buttons, zero interference with mouse Pointer Lock!)
    var lookZone = document.createElement('div');
    lookZone.className = 'pe-look-zone';

    // 3. Bedrock PE Thumb-Arc Right Action Cluster
    var arcCluster = document.createElement('div');
    arcCluster.className = 'pe-arc-cluster';

    function makeArcBtn(cls, labelVi, svgMarkup, ariaLabel) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pe-btn ' + cls;
      b.setAttribute('aria-label', ariaLabel || labelVi);
      b.appendChild(svgEl(svgMarkup));
      var lbl = document.createElement('span');
      lbl.className = 'pe-btn-lbl';
      lbl.textContent = labelVi;
      b.appendChild(lbl);
      return b;
    }

    var btnJump = makeArcBtn('pe-btn-jump', 'Nhảy', PE_SVGS.jump, 'Nhảy (nhấn đúp để Bay)');
    btnJump.id = 'pe-btn-jump';
    var btnBreak = makeArcBtn('pe-btn-break', 'Đập', PE_SVGS.mine, 'Đập khối hoặc Tấn công (giữ để đập liên tục)');
    btnBreak.id = 'pe-btn-break';
    var btnPlace = makeArcBtn('pe-btn-place', 'Đặt', PE_SVGS.place, 'Đặt khối hoặc Tương tác');
    btnPlace.id = 'pe-btn-place';
    var btnCrouch = makeArcBtn('pe-btn-crouch', 'Ngồi', PE_SVGS.crouch, 'Ngồi lén giữ mép khối');
    btnCrouch.id = 'pe-btn-crouch';
    var btnFlyUp = makeArcBtn('pe-btn-fly-up', 'Lên', PE_SVGS.flyUp, 'Bay lên');
    var btnFlyDown = makeArcBtn('pe-btn-fly-down', 'Xuống', PE_SVGS.flyDown, 'Hạ xuống');

    var flightStack = document.createElement('div');
    flightStack.className = 'pe-flight-stack';
    flightStack.appendChild(btnFlyUp);
    flightStack.appendChild(btnFlyDown);

    arcCluster.appendChild(btnBreak);
    arcCluster.appendChild(btnPlace);
    arcCluster.appendChild(btnCrouch);
    arcCluster.appendChild(btnJump);
    arcCluster.appendChild(flightStack);

    // 4. Portrait Orientation Gentle Hint Banner
    var portraitBanner = document.createElement('div');
    portraitBanner.className = 'pe-portrait-hint';
    portraitBanner.setAttribute('role', 'status');
    var pTxt = document.createElement('span');
    pTxt.textContent = 'Gợi ý: Xoay ngang màn hình (Landscape) để điều khiển 3D rộng rãi hơn';
    var pClose = document.createElement('button');
    pClose.type = 'button';
    pClose.className = 'pe-portrait-close';
    pClose.textContent = 'Đóng';
    pClose.onclick = function (e) {
      e.stopPropagation();
      portraitDismissed = true;
      syncVisibility();
    };
    portraitBanner.appendChild(svgEl(PE_SVGS.rotate));
    portraitBanner.appendChild(pTxt);
    portraitBanner.appendChild(pClose);

    root.appendChild(lookZone);
    root.appendChild(joyZone);
    root.appendChild(arcCluster);
    stage.appendChild(root);
    stage.appendChild(portraitBanner);

    function isActive() {
      if (touchMode === 'on') return true;
      if (touchMode === 'off') return false;
      return detectTouchHardware(window);
    }

    function syncVisibility() {
      var active = isActive();
      stage.classList.toggle('is-touch-pe', active);
      stage.classList.toggle('is-exam-open', examOpen);
      root.style.display = (active && !examOpen) ? '' : 'none';
      flightStack.style.display = canFly ? 'flex' : 'none';

      var isPortrait = (window.innerHeight || 0) > (window.innerWidth || 0);
      portraitBanner.style.display = (active && !examOpen && !portraitDismissed && isPortrait) ? 'flex' : 'none';
    }

    // --- Joystick Pointer Handler (Isolated by `joyPtrId`) ---
    function updateJoystickFromEvent(e) {
      var r = joyBase.getBoundingClientRect();
      var cx = r.left + r.width / 2;
      var cy = r.top + r.height / 2;
      var maxR = Math.max(24, r.width / 2);
      var rawDx = (e.clientX - cx) / maxR;
      var rawDy = (e.clientY - cy) / maxR;
      var mag = Math.hypot(rawDx, rawDy);

      // Sprint Lock when thumb pushes past 1.15x upward!
      if (rawDy < -1.14 && mag > 1.14) {
        sprintLocked = true;
      } else if (mag < 0.22) {
        sprintLocked = false;
      }

      var clampedDx = mag > 1 ? rawDx / mag : rawDx;
      var clampedDy = mag > 1 ? rawDy / mag : rawDy;
      eng.joy.x = clampedDx;
      eng.joy.y = clampedDy;
      eng.keys.__touchSprint = sprintLocked;

      joyZone.classList.toggle('is-active', true);
      joyZone.classList.toggle('is-sprint-locked', sprintLocked);
      joyKnob.style.transform = 'translate(' + (clampedDx * (maxR * 0.56)).toFixed(1) + 'px,' + (clampedDy * (maxR * 0.56)).toFixed(1) + 'px)';
    }

    function releaseJoystick() {
      joyPtrId = null;
      sprintLocked = false;
      eng.joy.x = 0;
      eng.joy.y = 0;
      eng.keys.__touchSprint = false;
      joyZone.classList.remove('is-active', 'is-sprint-locked');
      joyKnob.style.transform = '';
    }

    joyZone.addEventListener('pointerdown', function (e) {
      if (examOpen || !isActive()) return;
      e.preventDefault();
      e.stopPropagation();
      onAudioUnlock();
      if (joyPtrId !== null) return;
      joyPtrId = e.pointerId;
      if (joyZone.setPointerCapture) {
        try { joyZone.setPointerCapture(e.pointerId); } catch (_) {}
      }
      updateJoystickFromEvent(e);
    });

    joyZone.addEventListener('pointermove', function (e) {
      if (e.pointerId !== joyPtrId) return;
      e.preventDefault();
      updateJoystickFromEvent(e);
    });

    function onJoyEnd(e) {
      if (e.pointerId === joyPtrId) releaseJoystick();
    }
    joyZone.addEventListener('pointerup', onJoyEnd);
    joyZone.addEventListener('pointercancel', onJoyEnd);
    joyZone.addEventListener('lostpointercapture', onJoyEnd);

    // --- Right-Half Free Camera Look Handler (Isolated by `lookPtrId`) ---
    lookZone.addEventListener('pointerdown', function (e) {
      if (examOpen || !isActive()) return;
      e.preventDefault();
      e.stopPropagation();
      onAudioUnlock();
      if (lookPtrId !== null) return;
      lookPtrId = e.pointerId;
      lastLookX = e.clientX;
      lastLookY = e.clientY;
      if (lookZone.setPointerCapture) {
        try { lookZone.setPointerCapture(e.pointerId); } catch (_) {}
      }
    });

    lookZone.addEventListener('pointermove', function (e) {
      if (e.pointerId !== lookPtrId || examOpen) return;
      e.preventDefault();
      var dx = e.clientX - lastLookX;
      var dy = e.clientY - lastLookY;
      lastLookX = e.clientX;
      lastLookY = e.clientY;
      eng.applyLookDelta(dx * 1.55 * touchSensitivity, dy * 1.55 * touchSensitivity);
    });

    function onLookEnd(e) {
      if (e.pointerId === lookPtrId) lookPtrId = null;
    }
    lookZone.addEventListener('pointerup', onLookEnd);
    lookZone.addEventListener('pointercancel', onLookEnd);
    lookZone.addEventListener('lostpointercapture', onLookEnd);

    // --- Thumb-Arc Action Buttons (Each isolated by its own pointer interaction!) ---
    btnJump.addEventListener('pointerdown', function (e) {
      if (examOpen) return;
      e.preventDefault();
      e.stopPropagation();
      onAudioUnlock();
      btnJump.classList.add('is-pressed');
      eng.keys.Space = true;
      eng.handleSpaceTap();
    });
    function releaseJump(e) {
      e.stopPropagation();
      btnJump.classList.remove('is-pressed');
      eng.keys.Space = false;
    }
    btnJump.addEventListener('pointerup', releaseJump);
    btnJump.addEventListener('pointercancel', releaseJump);

    // Break / Attack: Instant tap for entity/crystal hit + continuous hold-to-mine!
    btnBreak.addEventListener('pointerdown', function (e) {
      if (examOpen) return;
      e.preventDefault();
      e.stopPropagation();
      onAudioUnlock();
      breakPtrId = e.pointerId;
      breakDidHold = false;
      btnBreak.classList.add('is-pressed');
      if (btnBreak.setPointerCapture) {
        try { btnBreak.setPointerCapture(e.pointerId); } catch (_) {}
      }
      onHoldBreakChange(true);
      clearTimeout(breakHoldTimer);
      breakHoldTimer = setTimeout(function () { breakDidHold = true; }, 160);
    });

    function releaseBreak(e) {
      if (breakPtrId !== null && e && e.pointerId !== breakPtrId) return;
      clearTimeout(breakHoldTimer);
      var wasQuickTap = breakPtrId !== null && !breakDidHold;
      breakPtrId = null;
      btnBreak.classList.remove('is-pressed');
      onHoldBreakChange(false);
      if (wasQuickTap && !examOpen) onTapBreak();
    }
    btnBreak.addEventListener('pointerup', releaseBreak);
    btnBreak.addEventListener('pointercancel', releaseBreak);
    btnBreak.addEventListener('lostpointercapture', releaseBreak);

    // Place / Use
    btnPlace.addEventListener('pointerdown', function (e) {
      if (examOpen) return;
      e.preventDefault();
      e.stopPropagation();
      onAudioUnlock();
      btnPlace.classList.add('is-pressed');
      onPlaceOrUse();
    });
    btnPlace.addEventListener('pointerup', function () { btnPlace.classList.remove('is-pressed'); });
    btnPlace.addEventListener('pointercancel', function () { btnPlace.classList.remove('is-pressed'); });

    // Crouch / Sneak Toggle
    btnCrouch.addEventListener('pointerdown', function (e) {
      if (examOpen) return;
      e.preventDefault();
      e.stopPropagation();
      onAudioUnlock();
      var nextCrouch = !eng.keys.__touchSneak;
      eng.keys.__touchSneak = nextCrouch;
      btnCrouch.classList.toggle('is-toggled', nextCrouch);
      onCrouchChange(nextCrouch);
    });

    // Conditional Flight Up / Down Hold Buttons
    btnFlyUp.addEventListener('pointerdown', function (e) {
      if (examOpen || !canFly) return;
      e.preventDefault();
      e.stopPropagation();
      flyUpPtrId = e.pointerId;
      eng.player.flying = true;
      eng.keys.__touchFlyUp = true;
      btnFlyUp.classList.add('is-pressed');
    });
    function releaseFlyUp(e) {
      if (flyUpPtrId !== null && (!e || e.pointerId === flyUpPtrId)) {
        flyUpPtrId = null;
        eng.keys.__touchFlyUp = false;
        btnFlyUp.classList.remove('is-pressed');
      }
    }
    btnFlyUp.addEventListener('pointerup', releaseFlyUp);
    btnFlyUp.addEventListener('pointercancel', releaseFlyUp);

    btnFlyDown.addEventListener('pointerdown', function (e) {
      if (examOpen || !canFly) return;
      e.preventDefault();
      e.stopPropagation();
      flyDownPtrId = e.pointerId;
      eng.keys.__touchFlyDown = true;
      btnFlyDown.classList.add('is-pressed');
    });
    function releaseFlyDown(e) {
      if (flyDownPtrId !== null && (!e || e.pointerId === flyDownPtrId)) {
        flyDownPtrId = null;
        eng.keys.__touchFlyDown = false;
        btnFlyDown.classList.remove('is-pressed');
      }
    }
    btnFlyDown.addEventListener('pointerup', releaseFlyDown);
    btnFlyDown.addEventListener('pointercancel', releaseFlyDown);

    function resetAllActiveTouches() {
      releaseJoystick();
      lookPtrId = null;
      clearTimeout(breakHoldTimer);
      breakPtrId = null;
      flyUpPtrId = null;
      flyDownPtrId = null;
      eng.keys.Space = false;
      eng.keys.__touchFlyUp = false;
      eng.keys.__touchFlyDown = false;
      onHoldBreakChange(false);
      btnJump.classList.remove('is-pressed');
      btnBreak.classList.remove('is-pressed');
      btnPlace.classList.remove('is-pressed');
    }

    function onWindowResize() {
      syncVisibility();
    }
    window.addEventListener('resize', onWindowResize);
    window.addEventListener('orientationchange', onWindowResize);
    syncVisibility();

    return {
      isActive: isActive,
      setTouchMode: function (mode) {
        touchMode = ['auto', 'on', 'off'].indexOf(mode) >= 0 ? mode : 'auto';
        if (!isActive()) resetAllActiveTouches();
        syncVisibility();
      },
      getTouchMode: function () { return touchMode; },
      setTouchSensitivity: function (val) {
        touchSensitivity = Math.max(0.3, Math.min(2.5, Number(val) || 1.0));
      },
      setCanFly: function (allowed) {
        canFly = !!allowed;
        syncVisibility();
      },
      setExamOverlayActive: function (open) {
        examOpen = !!open;
        if (examOpen) resetAllActiveTouches();
        syncVisibility();
      },
      destroy: function () {
        resetAllActiveTouches();
        window.removeEventListener('resize', onWindowResize);
        window.removeEventListener('orientationchange', onWindowResize);
        if (root.parentNode) root.parentNode.removeChild(root);
        if (portraitBanner.parentNode) portraitBanner.parentNode.removeChild(portraitBanner);
      }
    };
  }

  return {
    detectTouchHardware: detectTouchHardware,
    create: create
  };
});
