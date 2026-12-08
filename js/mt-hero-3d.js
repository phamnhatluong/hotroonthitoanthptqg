(function () {
  'use strict';

  var threePromise = null;

  function loadThree() {
    if (window.THREE && window.THREE.WebGLRenderer) {
      return Promise.resolve(window.THREE);
    }
    if (threePromise) return threePromise;
    threePromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'vendor/three/three.bundle.js';
      s.async = true;
      s.onload = function () {
        if (window.THREE && window.THREE.WebGLRenderer) resolve(window.THREE);
        else reject(new Error('THREE bundle unavailable'));
      };
      s.onerror = function () {
        threePromise = null;
        reject(new Error('Failed to load vendor/three/three.bundle.js'));
      };
      document.head.appendChild(s);
    });
    return threePromise;
  }

  function reducedMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (_) {
      return false;
    }
  }

  function cssVar(name, fallback) {
    try {
      var val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return val || fallback;
    } catch (_) {
      return fallback;
    }
  }

  function isHeroDarkBg() {
    var root = document.documentElement;
    var heroBg = cssVar('--sc-hero-bg', '');
    if (heroBg) return true;
    var ink = cssVar('--sc-hero-ink', '') || cssVar('--ink', '#1A2233');
    var m = /^#([0-9a-f]{6})$/i.exec(ink);
    if (m) {
      var r = parseInt(m[1].slice(0, 2), 16);
      var g = parseInt(m[1].slice(2, 4), 16);
      var b = parseInt(m[1].slice(4, 6), 16);
      if ((0.2126 * r + 0.7152 * g + 0.0722 * b) > 135) return true;
    }
    return root.getAttribute('data-theme') === 'dark' && !/^#0/i.test(cssVar('--surface', ''));
  }

  function resolveStageColors() {
    var darkSurface = isHeroDarkBg();
    var accent = cssVar('--accent', '#1B5E43');
    var accent2 = cssVar('--accent2', '#1D4ED8');
    return {
      primary: darkSurface ? '#6EE7B7' : accent,
      secondary: darkSurface ? '#93C5FD' : accent2,
      wire: darkSurface ? '#F8FAFC' : accent,
      vertex: darkSurface ? '#FDE047' : accent2,
      axis: darkSurface ? 'rgba(255,254,250,0.55)' : 'rgba(26,34,51,0.42)'
    };
  }

  function pauseSvg(paused) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('width', '14');
    svg.setAttribute('height', '14');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('aria-hidden', 'true');
    if (paused) {
      var poly = document.createElementNS(ns, 'polygon');
      poly.setAttribute('points', '4,2.5 13,8 4,13.5');
      svg.appendChild(poly);
    } else {
      var r1 = document.createElementNS(ns, 'rect');
      r1.setAttribute('x', '3.5');
      r1.setAttribute('y', '2.5');
      r1.setAttribute('width', '3');
      r1.setAttribute('height', '11');
      r1.setAttribute('rx', '1');
      var r2 = document.createElementNS(ns, 'rect');
      r2.setAttribute('x', '9.5');
      r2.setAttribute('y', '2.5');
      r2.setAttribute('width', '3');
      r2.setAttribute('height', '11');
      r2.setAttribute('rx', '1');
      svg.appendChild(r1);
      svg.appendChild(r2);
    }
    return svg;
  }

  function renderFallbackSvg(canvasWrap) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 220 180');
    svg.setAttribute('class', 'hello-3d-fallback');
    svg.setAttribute('aria-hidden', 'true');
    var shapes = [
      { tag: 'polygon', attrs: { points: '110,18 42,130 128,154 178,116', fill: 'currentColor', 'fill-opacity': '0.12', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linejoin': 'round' } },
      { tag: 'line', attrs: { x1: '110', y1: '18', x2: '128', y2: '154', stroke: 'currentColor', 'stroke-width': '1.6' } },
      { tag: 'line', attrs: { x1: '42', y1: '130', x2: '178', y2: '116', stroke: 'currentColor', 'stroke-width': '1.2', 'stroke-dasharray': '4 4', opacity: '0.65' } },
      { tag: 'line', attrs: { x1: '110', y1: '18', x2: '110', y2: '125', stroke: '#F59E0B', 'stroke-width': '1.4', 'stroke-dasharray': '3 3' } }
    ];
    shapes.forEach(function (item) {
      var el = document.createElementNS(ns, item.tag);
      Object.keys(item.attrs).forEach(function (k) { el.setAttribute(k, item.attrs[k]); });
      svg.appendChild(el);
    });
    canvasWrap.innerHTML = '';
    canvasWrap.appendChild(svg);
  }

  var SHAPES = [
    { id: 'pyramid', label: 'Chóp S.ABCD' },
    { id: 'sphere', label: 'Mặt cầu Oxyz' },
    { id: 'octahedron', label: 'Bát diện' },
    { id: 'cone', label: 'Hình nón' }
  ];

  function buildSolidGroup(THREE, shapeId, palette) {
    var group = new THREE.Group();
    var geom;
    var vertexCoords = [];

    if (shapeId === 'sphere') {
      geom = new THREE.SphereGeometry(0.96, 24, 18);
      vertexCoords = [
        [0, 0, 0],
        [0.96, 0, 0],
        [0, 0.96, 0],
        [0, 0, 0.96]
      ];
    } else if (shapeId === 'octahedron') {
      geom = new THREE.OctahedronGeometry(1.12, 0);
      vertexCoords = [
        [0, 1.12, 0], [0, -1.12, 0],
        [1.12, 0, 0], [-1.12, 0, 0],
        [0, 0, 1.12], [0, 0, -1.12]
      ];
    } else if (shapeId === 'cone') {
      geom = new THREE.ConeGeometry(0.95, 1.82, 24, 1);
      vertexCoords = [
        [0, 0.91, 0],
        [0, -0.91, 0],
        [0.95, -0.91, 0]
      ];
    } else {
      // Khối chóp tứ giác đều S.ABCD
      geom = new THREE.ConeGeometry(1.12, 1.72, 4, 1);
      geom.rotateY(Math.PI / 4);
      var r = 1.12 / Math.SQRT2;
      vertexCoords = [
        [0, 0.86, 0],
        [r, -0.86, r],
        [-r, -0.86, r],
        [-r, -0.86, -r],
        [r, -0.86, -r]
      ];
    }

    var bodyMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(palette.primary),
      roughness: 0.24,
      metalness: 0.08,
      transmission: 0.28,
      transparent: true,
      opacity: 0.44,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
      side: THREE.DoubleSide
    });
    var mesh = new THREE.Mesh(geom, bodyMat);
    mesh.userData.role = 'body';
    group.add(mesh);

    var wireGeom = shapeId === 'sphere'
      ? new THREE.WireframeGeometry(new THREE.SphereGeometry(0.964, 12, 8))
      : new THREE.EdgesGeometry(geom, 14);
    var wireMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(palette.wire),
      transparent: true,
      opacity: 0.92
    });
    var lines = new THREE.LineSegments(wireGeom, wireMat);
    lines.userData.role = 'wire';
    group.add(lines);

    // Điểm đỉnh / tâm mặt cầu nổi bật
    var dotGeom = new THREE.SphereGeometry(0.062, 12, 10);
    var dotMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette.vertex),
      emissive: new THREE.Color(palette.secondary),
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.2
    });
    vertexCoords.forEach(function (pt) {
      var dot = new THREE.Mesh(dotGeom, dotMat);
      dot.position.set(pt[0], pt[1], pt[2]);
      dot.userData.role = 'vertex';
      group.add(dot);
    });

    // Vòng quỹ đạo / trục tọa độ Oxyz nhẹ phía dưới
    var ringGeom = new THREE.RingGeometry(1.26, 1.29, 48);
    ringGeom.rotateX(-Math.PI / 2);
    var ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(palette.secondary),
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide
    });
    var ring = new THREE.Mesh(ringGeom, ringMat);
    ring.position.y = -0.96;
    ring.userData.role = 'ring';
    group.add(ring);

    if (shapeId === 'sphere' || shapeId === 'pyramid') {
      var axisLen = 1.48;
      var axisPts = [
        new THREE.Vector3(-axisLen, 0, 0), new THREE.Vector3(axisLen, 0, 0),
        new THREE.Vector3(0, -1.12, 0), new THREE.Vector3(0, axisLen, 0),
        new THREE.Vector3(0, 0, -axisLen), new THREE.Vector3(0, 0, axisLen)
      ];
      var axisGeom = new THREE.BufferGeometry().setFromPoints(axisPts);
      var axisMat = new THREE.LineBasicMaterial({
        color: new THREE.Color(palette.wire),
        transparent: true,
        opacity: 0.34
      });
      var axes = new THREE.LineSegments(axisGeom, axisMat);
      axes.userData.role = 'axis';
      group.add(axes);
    }

    return group;
  }

  function disposeObjectTree(obj) {
    if (!obj) return;
    obj.traverse(function (child) {
      if (child.geometry && typeof child.geometry.dispose === 'function') {
        child.geometry.dispose();
      }
      if (child.material) {
        if (Array.isArray(child.material)) {
          child.material.forEach(function (m) { if (m && m.dispose) m.dispose(); });
        } else if (typeof child.material.dispose === 'function') {
          child.material.dispose();
        }
      }
    });
  }

  function mount(container) {
    if (!container || container.getAttribute('data-3d-mounted') === '1') return;
    container.setAttribute('data-3d-mounted', '1');
    container.innerHTML = '';

    var wrap = document.createElement('div');
    wrap.className = 'hello-3d-canvas';
    wrap.setAttribute('title', 'Kéo để xoay mô hình 3D');

    var caption = document.createElement('div');
    caption.className = 'hello-3d-badge';
    caption.textContent = 'Hình học 3D';

    var controls = document.createElement('div');
    controls.className = 'hello-3d-controls';
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'Chọn khối hình học 3D');

    var curShape = 'pyramid';
    var autoSpin = !reducedMotion();
    var shapeBtns = [];

    var toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'hello-3d-chip is-toggle';
    toggleBtn.setAttribute('aria-pressed', String(autoSpin));
    toggleBtn.setAttribute('aria-label', autoSpin ? 'Tạm dừng xoay 3D' : 'Tiếp tục xoay 3D');
    toggleBtn.title = autoSpin ? 'Tạm dừng xoay' : 'Tự động xoay';
    toggleBtn.appendChild(pauseSvg(!autoSpin));

    SHAPES.forEach(function (sp) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hello-3d-chip';
      btn.textContent = sp.label;
      btn.setAttribute('data-shape', sp.id);
      btn.setAttribute('aria-pressed', String(sp.id === curShape));
      controls.appendChild(btn);
      shapeBtns.push(btn);
    });
    controls.appendChild(toggleBtn);

    container.appendChild(wrap);
    container.appendChild(caption);
    container.appendChild(controls);

    var destroyed = false;
    var rafId = 0;
    var isVisible = true;
    var renderer = null;
    var scene = null;
    var camera = null;
    var solidGroup = null;
    var pmrem = null;
    var envRT = null;
    var ro = null;
    var io = null;
    var unsubPalette = null;

    var rotX = 0.26;
    var rotY = -0.58;
    var velX = 0;
    var velY = 0;
    var dragging = false;
    var lastX = 0;
    var lastY = 0;

    function syncPauseBtn() {
      toggleBtn.innerHTML = '';
      toggleBtn.appendChild(pauseSvg(!autoSpin));
      toggleBtn.setAttribute('aria-pressed', String(autoSpin));
      toggleBtn.setAttribute('aria-label', autoSpin ? 'Tạm dừng xoay 3D' : 'Tiếp tục xoay 3D');
      toggleBtn.title = autoSpin ? 'Tạm dừng xoay' : 'Tự động xoay';
    }

    function renderFrame() {
      if (destroyed || !renderer || !scene || !camera) return;
      if (solidGroup) {
        solidGroup.rotation.x = rotX;
        solidGroup.rotation.y = rotY;
      }
      renderer.render(scene, camera);
    }

    function tick() {
      rafId = 0;
      if (destroyed || !container.isConnected) {
        cleanup();
        return;
      }
      if (!isVisible || document.hidden) return;
      if (!dragging) {
        if (autoSpin) {
          rotY += 0.0065;
        } else if (Math.abs(velX) > 0.0004 || Math.abs(velY) > 0.0004) {
          rotY += velX;
          rotX = Math.max(-1.15, Math.min(1.15, rotX + velY));
          velX *= 0.92;
          velY *= 0.92;
        }
      }
      renderFrame();
      if (autoSpin || dragging || Math.abs(velX) > 0.0004 || Math.abs(velY) > 0.0004) {
        rafId = requestAnimationFrame(tick);
      }
    }

    function ensureLoop() {
      if (destroyed || rafId || !renderer) return;
      if (isVisible && !document.hidden) {
        rafId = requestAnimationFrame(tick);
      }
    }

    function rebuildModel() {
      if (!window.THREE || !scene) return;
      if (solidGroup) {
        scene.remove(solidGroup);
        disposeObjectTree(solidGroup);
      }
      solidGroup = buildSolidGroup(window.THREE, curShape, resolveStageColors());
      scene.add(solidGroup);
      renderFrame();
    }

    function onVisibility() {
      if (!document.hidden && autoSpin) ensureLoop();
    }

    function onHashChange() {
      if (!container.isConnected) cleanup();
    }

    function cleanup() {
      if (destroyed) return;
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('hashchange', onHashChange);
      if (unsubPalette) {
        try { unsubPalette(); } catch (_) {}
        unsubPalette = null;
      }
      if (ro) { ro.disconnect(); ro = null; }
      if (io) { io.disconnect(); io = null; }
      if (solidGroup) {
        disposeObjectTree(solidGroup);
        solidGroup = null;
      }
      if (envRT && envRT.dispose) envRT.dispose();
      if (pmrem && pmrem.dispose) pmrem.dispose();
      if (renderer) {
        renderer.dispose();
        renderer = null;
      }
    }

    loadThree().then(function (THREE) {
      if (destroyed || !container.isConnected) return;
      var w = Math.max(wrap.clientWidth || 260, 200);
      var h = Math.max(wrap.clientHeight || 220, 180);

      try {
        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
      } catch (_) {
        renderFallbackSvg(wrap);
        return;
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
        renderer.outputColorSpace = THREE.SRGBColorSpace;
      }
      wrap.innerHTML = '';
      wrap.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 40);
      camera.position.set(0, 0.25, 4.15);
      camera.lookAt(0, 0, 0);

      if (THREE.RoomEnvironment && THREE.PMREMGenerator) {
        try {
          pmrem = new THREE.PMREMGenerator(renderer);
          envRT = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04);
          scene.environment = envRT.texture;
        } catch (_) {}
      }

      var hemi = new THREE.HemisphereLight(0xffffff, 0x1e293b, 0.95);
      scene.add(hemi);
      var dir = new THREE.DirectionalLight(0xffffff, 1.35);
      dir.position.set(3.2, 4.5, 3.8);
      scene.add(dir);

      rebuildModel();

      if (typeof ResizeObserver === 'function') {
        ro = new ResizeObserver(function () {
          if (destroyed || !renderer || !camera) return;
          var nw = wrap.clientWidth;
          var nh = wrap.clientHeight;
          if (!nw || !nh) return;
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh, false);
          renderFrame();
        });
        ro.observe(wrap);
      }

      if (typeof IntersectionObserver === 'function') {
        io = new IntersectionObserver(function (entries) {
          isVisible = !!(entries[0] && entries[0].isIntersecting);
          if (isVisible && autoSpin) ensureLoop();
        }, { threshold: 0.05 });
        io.observe(container);
      }

      wrap.addEventListener('pointerdown', function (e) {
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        velX = 0;
        velY = 0;
        wrap.classList.add('is-dragging');
        if (wrap.setPointerCapture) {
          try { wrap.setPointerCapture(e.pointerId); } catch (_) {}
        }
        ensureLoop();
      });

      wrap.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        var dx = e.clientX - lastX;
        var dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        velX = dx * 0.011;
        velY = dy * 0.009;
        rotY += velX;
        rotX = Math.max(-1.15, Math.min(1.15, rotX + velY));
        renderFrame();
      });

      function stopDrag(e) {
        if (!dragging) return;
        dragging = false;
        wrap.classList.remove('is-dragging');
        if (wrap.releasePointerCapture && e && e.pointerId !== undefined) {
          try { wrap.releasePointerCapture(e.pointerId); } catch (_) {}
        }
        ensureLoop();
      }
      wrap.addEventListener('pointerup', stopDrag);
      wrap.addEventListener('pointercancel', stopDrag);

      shapeBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          curShape = btn.getAttribute('data-shape') || 'pyramid';
          shapeBtns.forEach(function (b) {
            b.setAttribute('aria-pressed', String(b === btn));
          });
          rebuildModel();
        });
      });

      toggleBtn.addEventListener('click', function () {
        autoSpin = !autoSpin;
        syncPauseBtn();
        if (autoSpin) ensureLoop();
      });

      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('hashchange', onHashChange);

      if (window.MTUserPalette && window.MTUserPalette.onChange) {
        unsubPalette = window.MTUserPalette.onChange(function () {
          if (!container.isConnected) {
            cleanup();
            return;
          }
          rebuildModel();
        });
      }

      renderFrame();
      if (autoSpin) ensureLoop();
    }).catch(function () {
      if (!destroyed && container.isConnected) {
        renderFallbackSvg(wrap);
      }
    });
  }

  function attachCardTilt(rootEl) {
    if (!rootEl || reducedMotion()) return;
    try {
      if (!window.matchMedia || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        return;
      }
    } catch (_) {
      return;
    }
    var cards = rootEl.querySelectorAll('.dash .card, .tiles .tile');
    for (var i = 0; i < cards.length; i++) {
      (function (el) {
        if (el.getAttribute('data-tilt-bound') === '1') return;
        el.setAttribute('data-tilt-bound', '1');
        el.classList.add('mt-tilt-card');
        el.addEventListener('pointermove', function (e) {
          if (reducedMotion()) return;
          var rect = el.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          var nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
          var ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
          el.style.setProperty('--rx', (ny * -2.8).toFixed(2) + 'deg');
          el.style.setProperty('--ry', (nx * 3.2).toFixed(2) + 'deg');
        });
        el.addEventListener('pointerleave', function () {
          el.style.removeProperty('--rx');
          el.style.removeProperty('--ry');
        });
      })(cards[i]);
    }
  }

  window.MTHero3D = {
    mount: mount,
    attachCardTilt: attachCardTilt
  };
})();
