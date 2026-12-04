/* =========================================================
   CRACK SANTY — 3D stage (three.js)
   A scroll-driven snack pouch that tears open AT THE TOP the
   way a Lays-style bag does: the crimped lid peels back, the
   torn lip gapes wide, and the crunch pours out of the mouth.

   Public API (used by app.js):
     CrackSantyScene.setMetrics(m)  – section offsets from the DOM
     CrackSantyScene.resize()
     CrackSantyScene.update(y, dt)  – call every frame
   Dispatches 'cs:thumbs' with rendered pack images for the cards.
   ========================================================= */
(function () {
  'use strict';

  const T = window.THREE;
  const DATA = window.CS_DATA || { FLAV: {}, FLAVOURS: [], PRODUCTS: [] };
  const root = document.documentElement;
  const canvas = document.getElementById('gl');
  if (!T || !canvas) { root.classList.add('no-gl'); return; }

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const V3 = T.Vector3;
  const clamp = T.MathUtils.clamp;
  const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const DISPLAY = '"Unbounded","Arial Black",system-ui,sans-serif';
  const BODY = '"Outfit",system-ui,sans-serif';

  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (err) {
    root.classList.add('no-gl');
    return;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());

  /* ---------- helpers ---------- */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function outBack(t) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
  function wrap(v, lo, hi) { const r = hi - lo; return ((v - lo) % r + r) % r + lo; }

  /* ---------- the pouch ---------- */
  const PACK = { W: 1.66, H: 2.34, TH: 0.62, MOUTH: 0.58 };
  const HINGE_Y = PACK.MOUTH * PACK.H * 0.5;

  // zig-zag tear across the top of the pack (u runs -1..1 across the width)
  function zig(u) {
    const t = (u + 1) / 0.2;
    const k = Math.min(9, Math.floor(t + 1e-6));
    const f = t - k;
    const a = (k % 2 === 0) ? 1 : -1;
    return a - 2 * a * f;
  }
  // normalised height of the torn edge (mouth line)
  function tearV(u) { return PACK.MOUTH + 0.021 * zig(u); }

  // thickness profile down the bag: flat crimped bottom, full body, crimped lid
  function bulge(v) {
    const s = clamp((v + 1) / 2, 0, 1);
    const bot = smoothstep(0, 0.16, s);
    const top = 1 - 0.98 * smoothstep(0.90, 1.0, s);
    const mid = 0.86 + 0.14 * Math.sin(Math.PI * clamp((s - 0.1) / 0.8, 0, 1));
    return Math.max(0.015, bot * top * mid);
  }

  /* ---------- pack label artwork (canvas 2D) ---------- */
  function fitFont(g, text, weight, family, maxW, size) {
    g.font = weight + ' ' + size + 'px ' + family;
    const w = g.measureText(text).width;
    if (w > maxW) { size = Math.floor(size * maxW / w); g.font = weight + ' ' + size + 'px ' + family; }
    return size;
  }
  function spaced(g, text, x, y, sp) {
    const chars = Array.from(text);
    const ws = chars.map(c => g.measureText(c).width);
    const total = ws.reduce((s, w) => s + w, 0) + sp * (chars.length - 1);
    const prev = g.textAlign; g.textAlign = 'left';
    let cx = x - total / 2;
    for (let i = 0; i < chars.length; i++) { g.fillText(chars[i], cx, y); cx += ws[i] + sp; }
    g.textAlign = prev;
  }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function rays(g, W, H, cy, color) {
    g.save(); g.translate(W / 2, cy); g.fillStyle = color;
    for (let i = 0; i < 20; i += 2) {
      g.rotate(Math.PI * 2 / 20);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(-W * 0.13, -H * 1.4); g.lineTo(W * 0.13, -H * 1.4); g.closePath(); g.fill();
    }
    g.restore();
  }
  function seals(g, W, H) {
    const sh = H * 0.062;
    g.fillStyle = 'rgba(0,0,0,.24)'; g.fillRect(0, 0, W, sh); g.fillRect(0, H - sh, W, sh);
    g.fillStyle = 'rgba(255,255,255,.18)';
    const step = W / 96;
    for (let x = 0; x < W; x += step) { g.fillRect(x, 0, step / 2, sh); g.fillRect(x, H - sh, step / 2, sh); }
    g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(0, sh - 2, W, 3);
  }
  // crimped seam where the lid is folded over the bag
  function crimpSeam(g, W, H) {
    const y = (1 - PACK.MOUTH) / 2 * H - H * 0.012;
    g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = Math.max(1, W * 0.014);
    g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.42)'; g.lineWidth = Math.max(1, W * 0.005);
    g.setLineDash([W * 0.02, W * 0.016]);
    g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
    g.setLineDash([]);
  }
  // shadowed inner rim: rendered in 3D so it only appears once the lid is torn away
  function makeRimTexture() {
    const c = makeCanvas(8, 128), g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 128, 0, 0);
    grd.addColorStop(0.00, 'rgba(255,246,233,.95)');
    grd.addColorStop(0.09, 'rgba(255,214,150,.5)');
    grd.addColorStop(0.24, 'rgba(22,9,36,.85)');
    grd.addColorStop(0.60, 'rgba(16,6,28,.45)');
    grd.addColorStop(1.00, 'rgba(12,4,22,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 8, 128);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }
  // foil sheen so the pack reads as a curved, glossy pouch
  function sheen(g, W, H) {
    let grd = g.createLinearGradient(0, 0, W, 0);
    grd.addColorStop(0, 'rgba(255,255,255,.22)');
    grd.addColorStop(0.16, 'rgba(255,255,255,.04)');
    grd.addColorStop(0.46, 'rgba(0,0,0,.10)');
    grd.addColorStop(0.78, 'rgba(255,255,255,.05)');
    grd.addColorStop(1, 'rgba(255,255,255,.20)');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, 'rgba(255,255,255,.14)');
    grd.addColorStop(0.45, 'rgba(0,0,0,0)');
    grd.addColorStop(1, 'rgba(0,0,0,.20)');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
  }

  function drawFront(g, W, H, f, weight) {
    const print = f.print || f.ink;
    let grd = g.createLinearGradient(0, 0, W, H);
    grd.addColorStop(0, f.c1); grd.addColorStop(1, f.c2);
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    rays(g, W, H, H * 0.44, f.ray);

    g.fillStyle = f.dot;
    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 24; x++) {
        const px = (x + (y % 2) * 0.5) * W / 22, py = H * 0.745 + y * H * 0.022;
        g.beginPath(); g.arc(px, py, (y / 9) * W * 0.013, 0, Math.PI * 2); g.fill();
      }
    }
    seals(g, W, H);
    crimpSeam(g, W, H);
    sheen(g, W, H);

    g.textAlign = 'center'; g.textBaseline = 'middle';

    // CRACK pill
    const pw = W * 0.36, ph = H * 0.046, px = W / 2 - pw / 2, py = H * 0.265 - ph / 2;
    g.fillStyle = f.pill; roundRect(g, px, py, pw, ph, ph / 2); g.fill();
    g.fillStyle = f.pillText; g.font = '800 ' + Math.round(W * 0.04) + 'px ' + DISPLAY;
    spaced(g, 'CRACK', W / 2, H * 0.266 + W * 0.002, W * 0.012);

    // SANTY wordmark with a chunky extrusion
    g.save(); g.translate(W / 2, H * 0.425); g.rotate(-0.085);
    fitFont(g, 'SANTY', 900, DISPLAY, W * 0.88, W * 0.235);
    const depth = Math.round(W * 0.015);
    g.fillStyle = f.shadow;
    for (let i = depth; i > 0; i--) g.fillText('SANTY', i * 0.85, i * 0.85);
    g.fillStyle = f.word; g.fillText('SANTY', 0, 0);
    g.restore();

    // flavour ribbon
    g.save(); g.translate(W / 2, H * 0.645); g.rotate(-0.045);
    const rw = W * 0.96, rh = H * 0.082;
    g.fillStyle = f.band; g.fillRect(-rw / 2, -rh / 2, rw, rh);
    g.fillStyle = f.bandText; fitFont(g, f.name, 800, DISPLAY, rw * 0.88, W * 0.07);
    spaced(g, f.name, 0, W * 0.003, W * 0.004);
    g.restore();

    g.fillStyle = print; g.font = '800 ' + Math.round(W * 0.026) + 'px ' + BODY;
    spaced(g, "ONCE YOU CRACK, YOU CAN'T STOP", W / 2, H * 0.725, W * 0.005);

    // bottom row
    const by = H * 0.845, br = W * 0.092;
    g.fillStyle = f.pill; g.beginPath(); g.arc(W * 0.17, by, br, 0, Math.PI * 2); g.fill();
    g.fillStyle = f.pillText; g.font = '800 ' + Math.round(W * 0.04) + 'px ' + DISPLAY;
    g.fillText(String(weight).toUpperCase(), W * 0.17, by + W * 0.002);

    g.strokeStyle = print; g.lineWidth = W * 0.006; g.beginPath(); g.arc(W * 0.83, by, br, 0, Math.PI * 2); g.stroke();
    g.fillStyle = print; g.font = '800 ' + Math.round(W * 0.034) + 'px ' + DISPLAY;
    g.fillText('100%', W * 0.83, by - W * 0.02);
    g.font = '800 ' + Math.round(W * 0.026) + 'px ' + DISPLAY;
    g.fillText('HALAL', W * 0.83, by + W * 0.024);

    g.font = '800 ' + Math.round(W * 0.028) + 'px ' + DISPLAY;
    g.fillStyle = print;
    g.fillText('FRESH', W / 2, by - W * 0.028);
    g.fillText('DESI', W / 2, by + W * 0.012);
    g.fillText('CRUNCHY', W / 2, by + W * 0.052);
  }

  function drawBack(g, W, H) {
    let grd = g.createLinearGradient(0, 0, W, H);
    grd.addColorStop(0, '#2B1152'); grd.addColorStop(1, '#0A0412');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    rays(g, W, H, H * 0.38, 'rgba(255,61,154,.10)');
    seals(g, W, H);
    crimpSeam(g, W, H);
    sheen(g, W, H);
    g.textAlign = 'center'; g.textBaseline = 'middle';

    g.fillStyle = '#FFC21A'; g.font = '800 ' + Math.round(W * 0.05) + 'px ' + DISPLAY;
    spaced(g, 'CRACK', W / 2, H * 0.265, W * 0.03);
    fitFont(g, 'SANTY', 900, DISPLAY, W * 0.8, W * 0.2);
    grd = g.createLinearGradient(W * 0.1, 0, W * 0.9, 0);
    grd.addColorStop(0, '#FFC21A'); grd.addColorStop(0.5, '#FF6A1F'); grd.addColorStop(1, '#FF3D9A');
    g.fillStyle = grd; g.fillText('SANTY', W / 2, H * 0.395);
    g.fillStyle = 'rgba(255,246,233,.92)'; g.font = '700 ' + Math.round(W * 0.037) + 'px ' + BODY;
    g.fillText("Once you crack, you can't stop.", W / 2, H * 0.49);

    g.strokeStyle = 'rgba(255,246,233,.26)'; g.lineWidth = 2;
    roundRect(g, W * 0.12, H * 0.55, W * 0.76, H * 0.2, 18); g.stroke();
    g.fillStyle = 'rgba(255,246,233,.3)';
    for (let i = 0; i < 6; i++) g.fillRect(W * 0.17, H * (0.575 + i * 0.03), W * (i === 5 ? 0.3 : 0.66), H * 0.011);

    const r = rng(77);
    g.fillStyle = 'rgba(255,246,233,.82)';
    let bx = W * 0.3;
    while (bx < W * 0.7) { const bw = 2 + Math.floor(r() * 3) * 2; g.fillRect(bx, H * 0.795, bw, H * 0.05); bx += bw + 2 + Math.floor(r() * 3) * 2; }
    g.fillStyle = 'rgba(255,246,233,.74)'; g.font = '700 ' + Math.round(W * 0.03) + 'px ' + BODY;
    spaced(g, 'MADE IN PAKISTAN', W / 2, H * 0.885, W * 0.008);
    g.fillStyle = 'rgba(255,246,233,.4)'; g.font = '500 ' + Math.round(W * 0.023) + 'px ' + BODY;
    g.fillText('Design mock-up · real pack shots coming soon', W / 2, H * 0.925);
  }

  function makeBump() {
    const c = makeCanvas(256, 384), g = c.getContext('2d');
    g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 384);
    const r = rng(11);
    g.lineCap = 'round';
    for (let i = 0; i < 80; i++) {
      const x = r() * 256, y = 40 + r() * 304, len = 10 + r() * 46, a = r() * Math.PI;
      g.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.18)';
      g.lineWidth = 1 + r() * 2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
    }
    const sh = 384 * 0.062;
    for (let x = 0; x < 256; x += 4) {
      g.fillStyle = (x / 4) % 2 ? '#bdbdbd' : '#4a4a4a';
      g.fillRect(x, 0, 4, sh); g.fillRect(x, 384 - sh, 4, sh);
    }
    return new T.CanvasTexture(c);
  }

  function makeSpeckle() {
    const c = makeCanvas(128, 128), g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
    const r = rng(5), cols = ['#B5451B', '#7A3B12', '#E2571C', '#FFD45C', '#9C2A12'];
    for (let i = 0; i < 260; i++) {
      g.fillStyle = cols[Math.floor(r() * cols.length)]; g.globalAlpha = 0.3 + r() * 0.5;
      g.beginPath(); g.arc(r() * 128, r() * 128, 0.6 + r() * 2.2, 0, Math.PI * 2); g.fill();
    }
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    return tex;
  }

  function makeGlow() {
    const c = makeCanvas(128, 128), g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.35, 'rgba(255,255,255,.55)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  /* ---------- scene, camera, lights, environment ---------- */
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(32, 1, 0.1, 100);
  const DIST = 10;
  cam.position.set(0, 0, DIST);

  let vw = 1, vh = 1, visW = 1, visH = 1;
  function resize() {
    vw = window.innerWidth; vh = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(vw, vh, false);
    cam.aspect = vw / vh; cam.updateProjectionMatrix();
    visH = 2 * DIST * Math.tan(T.MathUtils.degToRad(cam.fov / 2));
    visW = visH * cam.aspect;
  }

  function makeEnvironment() {
    const s = new T.Scene();
    const c = makeCanvas(8, 256), g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, '#3a1a66'); grd.addColorStop(0.5, '#1a0b33'); grd.addColorStop(1, '#0a0412');
    g.fillStyle = grd; g.fillRect(0, 0, 8, 256);
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    s.add(new T.Mesh(new T.SphereGeometry(30, 32, 16), new T.MeshBasicMaterial({ map: tex, side: T.BackSide })));
    const box = (color, power, x, y, z, w, h) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
    };
    box('#ffffff', 5, 0, 7, 9, 12, 7);     // key softbox, front-top
    box('#ff2e93', 5, -11, 1, 4, 7, 11);   // magenta, left
    box('#ffc21a', 5, 11, 0, 4, 7, 11);    // turmeric, right
    box('#19d3ff', 4, 0, 3, -11, 14, 6);   // cyan, behind
    box('#ffffff', 2, 0, -10, 4, 12, 5);   // floor fill
    const pm = new T.PMREMGenerator(renderer);
    const rt = pm.fromScene(s, 0.03);
    pm.dispose();
    return rt.texture;
  }
  const env = makeEnvironment();
  scene.environment = env;
  scene.environmentIntensity = 0.95;

  function addLights(scn) {
    const key = new T.DirectionalLight('#ffffff', 2.4); key.position.set(3, 5, 7);
    const fill = new T.DirectionalLight('#ff8ad8', 0.9); fill.position.set(-6, 1, 4);
    const rim = new T.DirectionalLight('#5fdcff', 1.3); rim.position.set(0, 3, -7);
    scn.add(key, fill, rim);
  }
  addLights(scene);
  const ptrLight = new T.PointLight('#ffe2a8', 9, 9, 2);
  ptrLight.position.set(0, 0, 3);
  scene.add(ptrLight);

  /* ---------- pouch geometry ---------- */
  // Builds the two-panel shell between two height functions (may depend on u).
  function buildShell(vLo, vHi, yBase, NU, NT) {
    const e = 1e-3;
    const pos = [], nor = [], uv = [], idxF = [], idxB = [];
    const p = new V3(), a = new V3(), b = new V3(), c = new V3(), d = new V3(), n = new V3();

    const loAt = typeof vLo === 'function' ? vLo : () => vLo;
    const hiAt = typeof vHi === 'function' ? vHi : () => vHi;

    const surf = (u, t, sg, out) => {
      const v = loAt(u) + (hiAt(u) - loAt(u)) * t;
      const side = Math.sqrt(Math.max(0, 1 - u * u));
      const z = 0.5 * PACK.TH * side * bulge(v) * (1 + 0.10 * (0.5 - v * 0.5)) + 0.004;
      return out.set(u * PACK.W * 0.5 * (1 + 0.03 * (1 - v * v)), (v - yBase) * PACK.H * 0.5, sg * z);
    };
    const surfN = (u, t, sg, out) => {
      surf(u + e, t, sg, a); surf(u - e, t, sg, b); a.sub(b);
      surf(u, Math.min(1, t + e), sg, c); surf(u, Math.max(0, t - e), sg, d); c.sub(d);
      out.crossVectors(a, c);
      if (out.lengthSq() < 1e-16) out.set(0, 0, sg); else out.normalize();
      if (sg < 0) out.negate();
    };

    for (let j = 0; j <= NT; j++) {
      for (let i = 0; i <= NU; i++) {
        const u = -1 + (2 * i) / NU;
        const t = j / NT;
        const v = loAt(u) + (hiAt(u) - loAt(u)) * t;
        for (let k = 0; k < 2; k++) {
          const sg = k === 0 ? 1 : -1;
          surf(u, t, sg, p); surfN(u, t, sg, n);
          pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z);
          uv.push(sg > 0 ? (u + 1) / 2 : (1 - u) / 2, (v + 1) / 2);
        }
      }
    }
    const at = (i, j, k) => (j * (NU + 1) + i) * 2 + k;
    for (let j = 0; j < NT; j++) {
      for (let i = 0; i < NU; i++) {
        const a0 = at(i, j, 0), b0 = at(i + 1, j, 0), c0 = at(i, j + 1, 0), d0 = at(i + 1, j + 1, 0);
        idxF.push(a0, b0, d0, a0, d0, c0);
        const a1 = at(i, j, 1), b1 = at(i + 1, j, 1), c1 = at(i, j + 1, 1), d1 = at(i + 1, j + 1, 1);
        idxB.push(a1, d1, b1, a1, c1, d1);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idxF.concat(idxB));
    geo.addGroup(0, idxF.length, 0);
    geo.addGroup(idxF.length, idxB.length, 1);
    return geo;
  }

  const geoBody = buildShell(-1, u => tearV(u), 0, 76, 46);
  const geoLid = buildShell(u => tearV(u), 1, PACK.MOUTH, 76, 16);
  // dark inner liner (inset copy of the body) so the open mouth reads as a cavity
  const geoLiner = buildShell(-1, u => tearV(u) + 0.06, 0, 76, 46);
  (function () {
    const p = geoLiner.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * 0.86);
    geoLiner.computeVertexNormals();
  })();

  // torn rim: a strip hugging the ripped edge that fades in as the bag opens
  function buildRim() {
    const NU = 76, NT = 4, e = 1e-3;
    const pos = [], nor = [], uv = [], idxF = [], idxB = [];
    const p = new V3(), a = new V3(), b = new V3(), c = new V3(), d = new V3(), n = new V3();
    const surf = (u, t, sg, out) => {
      const v = tearV(u) - 0.15 * t;
      const side = Math.sqrt(Math.max(0, 1 - u * u));
      const z = (0.5 * PACK.TH * side * bulge(v) * (1 + 0.10 * (0.5 - v * 0.5)) + 0.004) * 1.03;
      return out.set(u * PACK.W * 0.5 * (1 + 0.03 * (1 - v * v)), v * PACK.H * 0.5, sg * z);
    };
    const surfN = (u, t, sg, out) => {
      surf(u + e, t, sg, a); surf(u - e, t, sg, b); a.sub(b);
      surf(u, Math.min(1, t + e), sg, c); surf(u, Math.max(0, t - e), sg, d); c.sub(d);
      out.crossVectors(a, c);
      if (out.lengthSq() < 1e-16) out.set(0, 0, sg); else out.normalize();
      if (sg < 0) out.negate();
    };
    for (let j = 0; j <= NT; j++) {
      for (let i = 0; i <= NU; i++) {
        const u = -1 + (2 * i) / NU, t = j / NT;
        for (let k = 0; k < 2; k++) {
          const sg = k === 0 ? 1 : -1;
          surf(u, t, sg, p); surfN(u, t, sg, n);
          pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z);
          uv.push(sg > 0 ? (u + 1) / 2 : (1 - u) / 2, t);
        }
      }
    }
    const at = (i, j, k) => (j * (NU + 1) + i) * 2 + k;
    for (let j = 0; j < NT; j++) {
      for (let i = 0; i < NU; i++) {
        const a0 = at(i, j, 0), b0 = at(i + 1, j, 0), c0 = at(i, j + 1, 0), d0 = at(i + 1, j + 1, 0);
        idxF.push(a0, b0, d0, a0, d0, c0);
        const a1 = at(i, j, 1), b1 = at(i + 1, j, 1), c1 = at(i, j + 1, 1), d1 = at(i + 1, j + 1, 1);
        idxB.push(a1, d1, b1, a1, c1, d1);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idxF.concat(idxB));
    geo.addGroup(0, idxF.length, 0);
    geo.addGroup(idxF.length, idxB.length, 1);
    return geo;
  }
  const geoRim = buildRim();

  function makeRoughnessMap() {
    const c = makeCanvas(256, 256), g = c.getContext('2d');
    g.fillStyle = '#a8a8a8'; g.fillRect(0, 0, 256, 256); // matte printed pouch body
    g.fillStyle = '#2e2e2e'; g.fillRect(28, 86, 200, 62); // glossy foil Santy logo band
    g.fillStyle = '#404040'; g.fillRect(0, 0, 256, 20); g.fillRect(0, 236, 256, 20); // metallic crimp seals
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping;
    return tex;
  }

  const bumpTex = makeBump();
  const roughTex = makeRoughnessMap();
  const frontMat = new T.MeshPhysicalMaterial({
    metalness: 0.42, roughness: 0.55, roughnessMap: roughTex, clearcoat: 0.8, clearcoatRoughness: 0.22,
    bumpMap: bumpTex, bumpScale: 1.5, side: T.FrontSide
  });
  const backMat = frontMat.clone();
  const lidMat = frontMat.clone();
  const foilMat = new T.MeshStandardMaterial({ color: '#c2c6d2', metalness: 0.82, roughness: 0.46, envMapIntensity: 0.3, side: T.FrontSide });
  const linerMat = new T.MeshStandardMaterial({ color: '#0C0616', metalness: 0, roughness: 1, envMapIntensity: 0.18, side: T.DoubleSide });
  const rimMat = new T.MeshStandardMaterial({ map: makeRimTexture(), transparent: true, depthWrite: false, opacity: 0, roughness: 0.5, metalness: 0.15, side: T.FrontSide });
  const glowMat = new T.MeshBasicMaterial({ map: makeGlow(), color: '#ffd98a', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false });
  const glowGeo = new T.PlaneGeometry(2.6, 1.8);

  /* ---------- the mouth gapes open (shader) ---------- */
  const uOpen = { value: 0 };
  function gape(mat) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uOpen = uOpen;
      shader.uniforms.uHalfH = { value: PACK.H * 0.5 };
      shader.uniforms.uMouth = { value: PACK.MOUTH };
      shader.vertexShader = 'uniform float uOpen;\nuniform float uHalfH;\nuniform float uMouth;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        'float _v = position.y / uHalfH;',
        'float _t = smoothstep(uMouth - 0.32, uMouth + 0.004, _v);',
        'float _s = clamp(position.z / 0.16, -1.0, 1.0);',
        'transformed.z += _s * uOpen * _t * 0.42;',
        'transformed.y -= uOpen * _t * _t * 0.12;'
      ].join('\n'));
    };
    mat.customProgramCacheKey = () => 'gape';
    return mat;
  }
  gape(frontMat); gape(backMat); gape(linerMat); gape(rimMat);

  function makePack(frontMaterial, lidMaterial) {
    const g = new T.Group(), tilt = new T.Group();
    g.add(tilt);

    const body = new T.Group();
    body.add(new T.Mesh(geoBody, [frontMaterial, backMat]));
    body.add(new T.Mesh(geoLiner, linerMat));
    body.add(new T.Mesh(geoRim, rimMat));
    tilt.add(body);

    // the torn-off crimped lid
    const lid = new T.Group();
    lid.position.y = HINGE_Y;
    lid.add(new T.Mesh(geoLid, [lidMaterial, foilMat]));
    tilt.add(lid);

    const glow = new T.Mesh(glowGeo, glowMat);
    glow.position.set(0, HINGE_Y, 0.12);
    tilt.add(glow);
    return { root: g, tilt, body, lid, glow };
  }
  const pack = makePack(frontMat, lidMat);
  scene.add(pack.root);

  /* ---------- label textures ---------- */
  const labels = {};
  let backTex = null;
  const texW = window.innerWidth > 900 ? 768 : 512, texH = Math.round(texW * 1.5);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  function drawLabels() {
    const weightFor = {};
    DATA.PRODUCTS.forEach(p => { weightFor[p.label] = p.weight; });
    Object.keys(DATA.FLAV).forEach(key => {
      const f = DATA.FLAV[key];
      const c = makeCanvas(texW, texH);
      drawFront(c.getContext('2d'), texW, texH, f, weightFor[key] || '200 g');
      const tex = new T.CanvasTexture(c);
      tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = aniso;
      if (labels[key]) labels[key].dispose();
      labels[key] = tex;
    });
    const c = makeCanvas(texW, texH);
    drawBack(c.getContext('2d'), texW, texH);
    backTex = new T.CanvasTexture(c);
    backTex.colorSpace = T.SRGBColorSpace; backTex.anisotropy = aniso;
    backMat.map = backTex;
    frontMat.map = labels.classic;
    lidMat.map = labels.classic;
  }

  /* ---------- real namkeen pieces ----------
     Every object is based on a recognisable part of a Pakistani mix:
     two kinds of sev, peanut halves, chana dal, papri, poha, moong,
     chilli flakes and curry leaves. They use irregular geometry,
     browned edges and spice-speckled rough surfaces instead of generic
     spheres so the opened bag reads as food rather than confetti. */
  function snackTexture(seed, a, b, density) {
    const c = makeCanvas(192, 192), g = c.getContext('2d'), r = rng(seed);
    g.fillStyle = '#f3e7cc'; g.fillRect(0, 0, 192, 192);
    // fine fried surface variation
    for (let i = 0; i < 2600; i++) {
      const v = 212 + Math.floor(r() * 36);
      g.fillStyle = 'rgba(' + v + ',' + Math.max(120, v - 28) + ',' + Math.max(70, v - 64) + ',' + (0.025 + r() * 0.07) + ')';
      g.fillRect(r() * 192, r() * 192, 0.8 + r() * 1.5, 0.8 + r() * 1.5);
    }
    for (let i = 0; i < density; i++) {
      g.fillStyle = r() < 0.58 ? a : b;
      g.globalAlpha = 0.28 + r() * 0.55;
      g.beginPath(); g.arc(r() * 192, r() * 192, 0.5 + r() * 2.3, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(1.8, 1.8);
    return tex;
  }
  function papriTexture(seed) {
    const c = makeCanvas(256, 256), g = c.getContext('2d'), r = rng(seed);
    const gr = g.createRadialGradient(128, 128, 16, 128, 128, 128);
    gr.addColorStop(0, '#f4d37c');
    gr.addColorStop(0.62, '#e2a946');
    gr.addColorStop(0.88, '#c57924');
    gr.addColorStop(1, '#9b4f14');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    // puffed fried dough blisters
    for (let i = 0; i < 42; i++) {
      const x = 24 + r() * 208, y = 24 + r() * 208, rad = 4 + r() * 14;
      const bg = g.createRadialGradient(x - rad * 0.25, y - rad * 0.25, 1, x, y, rad);
      bg.addColorStop(0, 'rgba(255,240,196,0.72)');
      bg.addColorStop(0.6, 'rgba(222,162,64,0.35)');
      bg.addColorStop(1, 'rgba(130,58,16,0.45)');
      g.fillStyle = bg;
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
    // crispy fork-prick pores & fine masala specks
    for (let i = 0; i < 160; i++) {
      g.fillStyle = r() < 0.65 ? '#8a3512' : '#c62814';
      g.globalAlpha = 0.22 + r() * 0.45;
      g.beginPath(); g.arc(r() * 256, r() * 256, 0.6 + r() * 1.6, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }
  function foodMat(seed, spotA, spotB, density, rough) {
    const tex = snackTexture(seed, spotA, spotB, density);
    return new T.MeshStandardMaterial({
      map: tex,
      roughness: rough, metalness: 0, envMapIntensity: 0.55
    });
  }
  function peanutGeometry() {
    const g = new T.SphereGeometry(0.068, 12, 8), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const nx = Math.min(1, Math.abs(x) / 0.068);
      const waist = 0.62 + nx * 0.42;
      x *= 1.72; y *= 0.88 * waist; z *= 0.9 * waist;
      // subtle natural bend and the peanut's central waist
      y += Math.sin((x / 0.118) * Math.PI) * 0.006;
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals(); return g;
  }
  function lentilGeometry(r, flat) {
    const g = new T.SphereGeometry(r, 12, 8), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const d = Math.sqrt(x * x + z * z) / r;
      p.setXYZ(i, x * (1 + 0.04 * Math.sin(i * 2.17)), y * flat - Math.max(0, 1 - d) * r * 0.08, z);
    }
    g.computeVertexNormals(); return g;
  }
  function papriGeometry(r, seed) {
    const g = new T.CylinderGeometry(r, r * 0.98, 0.016, 20, 1), p = g.attributes.position;
    const r0 = rng(seed);
    const phase = r0() * 6.28;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const a = Math.atan2(z, x), rr = Math.sqrt(x * x + z * z);
      if (rr > r * 0.2) {
        const edge = 1 + Math.sin(a * 5 + phase) * 0.035 + Math.sin(a * 9 - phase) * 0.022;
        x *= edge; z *= edge;
        y += Math.sin(a * 3 + phase) * 0.006 * (rr / r);
      }
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals(); return g;
  }
  function flakeGeometry() {
    const g = new T.SphereGeometry(0.085, 12, 7), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      x *= 1.55; y = y * 0.12 + Math.sin(x * 48 + z * 33) * 0.004; z *= 0.68;
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals(); return g;
  }
  function leafGeometry() {
    const g = new T.SphereGeometry(0.075, 12, 7), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      x *= 1.75; y = y * 0.08 + Math.sin(x * 25) * 0.005; z *= 0.7;
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals(); return g;
  }
  function wavyChip(r) {
    const g = new T.CylinderGeometry(r, r * 0.96, 0.015, 20, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const a = Math.atan2(z, x), rr = Math.sqrt(x * x + z * z) / r;
      const edge = 1 + Math.sin(a * 7) * 0.025;
      x *= edge; z *= edge;
      y += (Math.sin(a * 3 + rr * 4) * 0.012 + Math.cos(x * 36) * 0.005) * rr;
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals(); return g;
  }

  const MAT_GOLD = foodMat(14, '#a63d17', '#6e2b12', 165, 0.68);
  const MAT_TOAST = foodMat(22, '#7b2911', '#cb561c', 205, 0.74);
  const MAT_PALE = foodMat(31, '#b06520', '#71401d', 90, 0.78);
  const MAT_SPICE = foodMat(47, '#9d160b', '#e3a31d', 260, 0.74);
  const papriTex = papriTexture(72);
  const MAT_PAPRI = new T.MeshStandardMaterial({ map: papriTex, bumpMap: papriTex, bumpScale: 0.7, roughness: 0.62, metalness: 0, envMapIntensity: 0.55 });
  const MAT_LEAF = new T.MeshStandardMaterial({ color: '#345b24', roughness: 0.82, metalness: 0, envMapIntensity: 0.35 });
  const MAT_CHILLI = new T.MeshStandardMaterial({ color: '#a92816', roughness: 0.88, metalness: 0, envMapIntensity: 0.3 });

  const SHAPES = [
    { key: 'sev', n: 42, color: '#EAA927', mat: MAT_GOLD, make: () => new T.TorusGeometry(0.084, 0.018, 6, 12, Math.PI * 1.28) },
    { key: 'masala-sev', n: 28, color: '#D97A1D', mat: MAT_SPICE, make: () => new T.TorusGeometry(0.068, 0.014, 6, 12, Math.PI * 1.58) },
    { key: 'peanut', n: 28, color: '#C87532', mat: MAT_TOAST, make: peanutGeometry },
    { key: 'chana-dal', n: 34, color: '#E7A72E', mat: MAT_SPICE, make: () => lentilGeometry(0.062, 0.48) },
    { key: 'papri', n: 22, color: '#EBC66C', mat: MAT_PAPRI, make: () => papriGeometry(0.116, 72) },
    { key: 'rice-flake', n: 28, color: '#E8D8A8', mat: MAT_PALE, make: flakeGeometry },
    { key: 'moong', n: 24, color: '#DCA838', mat: MAT_TOAST, make: () => lentilGeometry(0.048, 0.6) },
    { key: 'mini-papri', n: 18, color: '#E7B94A', mat: MAT_PAPRI, make: () => wavyChip(0.092) },
    { key: 'chilli', n: 13, color: '#B52B18', mat: MAT_CHILLI, make: () => { const g = new T.CylinderGeometry(0.052, 0.046, 0.009, 3, 1); g.scale(1.25, 1, 0.55); return g; } },
    { key: 'curry-leaf', n: 11, color: '#456A2D', mat: MAT_LEAF, make: leafGeometry }
  ];
  const groups = [], fillGroups = [];
  (function buildPieces() {
    const mul = window.innerWidth < 820 ? 0.53 : 1;
    const r = rng(2024);
    for (const s of SHAPES) {
      s.geo = s.make();
      const n = Math.max(4, Math.round(s.n * mul));
      const mesh = new T.InstancedMesh(s.geo, s.mat, n);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled = false;
      const items = [], base = new T.Color(s.color);
      for (let i = 0; i < n; i++) {
        mesh.setColorAt(i, base.clone().offsetHSL((r() - 0.5) * 0.025, (r() - 0.5) * 0.12, (r() - 0.5) * 0.1));
        items.push({
          a: r() * Math.PI * 2, r: 1.2 + r() * 1.2, y: (r() - 0.5) * 2.5,
          w: (0.1 + r() * 0.2) * (r() < 0.5 ? -1 : 1), ph: r() * Math.PI * 2,
          ax: new V3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(),
          q0: new T.Quaternion().setFromEuler(new T.Euler(r() * 6.283, r() * 6.283, r() * 6.283)),
          spin: 0.25 + r() * 0.8, size: 0.72 + r() * 0.7,
          fx: r() * 2 - 1, fy: r() * 2 - 1, fz: r() * 2 - 1,
          bd: new V3(r() * 2 - 1, r() * 2 - 1, r() * 1.5 - 0.5).normalize(),
          bdist: 1.1 + r() * 2.4, h: r(), p: new V3()
        });
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      scene.add(mesh); groups.push({ mesh, items });
    }

    // A dense, separate handful stays in the bag and becomes visible through
    // the open mouth. This is what gives the tear moment believable depth.
    const inside = SHAPES.slice(0, 8);
    inside.forEach((s, gi) => {
      const n = window.innerWidth < 820 ? 5 : 9;
      const mesh = new T.InstancedMesh(s.geo, s.mat, n);
      const base = new T.Color(s.color), mtx = new T.Matrix4(), q0 = new T.Quaternion(), scl = new V3(), pos = new V3();
      for (let i = 0; i < n; i++) {
        const layer = (i + gi * 0.37) / n;
        pos.set((r() - 0.5) * 1.05, HINGE_Y - 0.18 + r() * 0.22, -0.06 + r() * 0.22);
        q0.setFromEuler(new T.Euler(r() * 6.28, r() * 6.28, r() * 6.28));
        scl.setScalar((0.68 + r() * 0.48) * (0.9 + layer * 0.1));
        mtx.compose(pos, q0, scl); mesh.setMatrixAt(i, mtx);
        mesh.setColorAt(i, base.clone().offsetHSL(0, (r() - 0.5) * 0.1, (r() - 0.5) * 0.08));
      }
      mesh.visible = false; mesh.frustumCulled = false;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      pack.tilt.add(mesh); fillGroups.push(mesh);
    });
  })();

  /* ---------- pointer + drag ---------- */
  const ptr = { x: 0, y: 0 }, ptrS = { x: 0, y: 0 };
  const drag = { x: 0, y: 0, tx: 0, ty: 0, on: false };
  window.addEventListener('pointermove', e => {
    ptr.x = (e.clientX / vw) * 2 - 1;
    ptr.y = -((e.clientY / vh) * 2 - 1);
  }, { passive: true });
  document.addEventListener('mouseleave', () => { ptr.x = 0; ptr.y = 0; });

  const heroStage = document.getElementById('heroStage');
  if (heroStage) {
    let lx = 0, ly = 0;
    heroStage.addEventListener('pointerdown', e => {
      drag.on = true; lx = e.clientX; ly = e.clientY;
      try { heroStage.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    });
    heroStage.addEventListener('pointermove', e => {
      if (!drag.on) return;
      drag.tx += (e.clientX - lx) * 0.012;
      drag.ty = clamp(drag.ty + (e.clientY - ly) * 0.012, -1.2, 1.2);
      lx = e.clientX; ly = e.clientY;
    });
    const end = () => { drag.on = false; };
    heroStage.addEventListener('pointerup', end);
    heroStage.addEventListener('pointercancel', end);
  }

  /* ---------- scroll timeline ---------- */
  const NUM = ['px', 'py', 'pz', 'ps', 'prx', 'pry', 'prz', 'op', 'cx', 'cy', 'cz', 'sp', 'fs'];
  const DEF = { px: 0, py: 0, pz: 0, ps: 0, prx: 0, pry: 0, prz: 0, op: 0, cx: 0, cy: 0, cz: 0, sp: 1, fs: 1 };
  const cur = Object.assign({ w: [0, 0, 1, 0, 0, 0] }, DEF);
  const tgt = Object.assign({ w: [0, 0, 1, 0, 0, 0] }, DEF);
  let keys = [], M = null, L = null;

  function anchorWorld(el, atY, fit) {
    if (!el) return { x: 0, y: 0, s: 1 };
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + window.scrollY - atY + r.height / 2;
    const s = fit ? clamp(((r.height / vh) * visH) / PACK.H * 0.72, 0.55, 1.25) : 1;
    return { x: (cx / vw - 0.5) * visW, y: -((cy / vh) - 0.5) * visH, s: s, px: cx, py: cy };
  }
  function layout() {
    if (!M) return;
    const isS = vw < 900;
    L = {
      hero: (function () { const h = anchorWorld(document.getElementById('heroStage'), 0, true); if (!isS) h.x += visW * 0.02; return h; })(),
      flav: isS ? { x: 0, y: visH * 0.17, s: 0.72 } : { x: visW * 0.215, y: -visH * 0.01, s: 1.02 },
      deal: anchorWorld(document.getElementById('dealStage'), isS ? M.bundles.top : M.bundles.top + M.bundles.h / 2 - M.vh / 2, true),
      proc: isS ? { x: 0, y: 0 } : anchorWorld(document.getElementById('procStage'), M.story.top + M.story.h / 2 - M.vh / 2, false),
      ps: isS ? 0.86 : 1,
      fs: isS ? 0.7 : 1
    };
  }

  function buildKeys() {
    if (!M || !L) return;
    const K = [];
    const add = (y, o) => { const k = Object.assign({}, DEF, o, { y: y }); k.w = (o.w || [0, 0, 1, 0, 0, 0]).slice(); K.push(k); };
    const vh = M.vh;
    const cs = M.crack.top, cp = M.crack.pin;
    const f0 = M.flavours.top, fp = M.flavours.pin;
    const hero = L.hero, flav = L.flav, deal = L.deal, proc = L.proc, PS = L.ps, FS = L.fs;
    const ORBIT = [1, 0, 0, 0, 0, 0], POUR = [0, 1, 0, 0, 0, 0], FIELD = [0, 0, 1, 0, 0, 0];
    const RING = [0, 0, 0, 1, 0, 0], VORTEX = [0, 0, 0, 0, 1, 0], RAIN = [0, 0, 0, 0, 0, 1];
    const TAU = Math.PI * 2;

    /* hero → the tear */
    add(0, { px: hero.x, py: hero.y, ps: hero.s, pry: -0.62, prx: 0.1, prz: -0.08, w: ORBIT, cx: hero.x, cy: hero.y, fs: FS });
    add(cs, { ps: 1.06 * PS, pry: 0, prx: 0.03, w: ORBIT, sp: 1.1, fs: FS });
    add(cs + cp * 0.30, { ps: 1.16 * PS, pry: 0.22, prx: 0.02, w: ORBIT, sp: 1.15, fs: FS });
    // lid peels back
    add(cs + cp * 0.42, { ps: 1.2 * PS, pry: 0.3, prx: -0.06, op: 0, w: ORBIT, sp: 1.0, fs: FS });
    add(cs + cp * 0.54, { ps: 1.22 * PS, pry: 0.36, prx: -0.34, op: 0.6, w: ORBIT, sp: 0.85, fs: FS, ease: 1 });
    // lid tears away, mouth gapes open toward the camera
    add(cs + cp * 0.64, { ps: 1.12 * PS, py: visH * 0.07, pry: 0.42, prx: -0.54, op: 1, w: [0, 0.32, 0, 0, 0, 0], sp: 0.95, fs: FS, ease: 1 });
    // the pour
    add(cs + cp * 0.74, { ps: 0.9 * PS, py: visH * 0.12, pry: 0.5, prx: -0.6, op: 1, w: [0, 0.95, 0, 0, 0, 0], sp: 1.35, fs: FS, ease: 1 });
    add(cs + cp * 0.86, { ps: 0.4 * PS, py: visH * 0.19, pry: 0.62, prx: -0.46, op: 1, w: [0, 0.4, 0.6, 0, 0, 0], sp: 1.3, fs: FS });
    add(cs + cp, { ps: 0, op: 1, w: FIELD, fs: FS * 0.9 });

    /* flavours: the pack arrives, holds, then flips once per flavour */
    const fb = { px: flav.x, py: flav.y, prx: 0.04, w: FIELD, cx: flav.x * 0.55, cy: flav.y * 0.55, fs: FS * 0.8, op: 0 };
    add(f0, Object.assign({}, fb, { ps: 0, pry: -1.1, prz: -0.1 }));
    add(f0 + fp * 0.03, Object.assign({}, fb, { ps: flav.s, pry: 0, prz: -0.05, ease: 1 }));
    for (let i = 1; i < 4; i++) {
      add(f0 + fp * ((i + 0.1) / 4), Object.assign({}, fb, { ps: flav.s, pry: TAU * (i - 1), prz: -0.05 }));
      add(f0 + fp * ((i + 0.45) / 4), Object.assign({}, fb, { ps: flav.s * 0.88, pry: TAU * (i - 1) + Math.PI, prz: 0.05, ease: 2 }));
      add(f0 + fp * ((i + 0.8) / 4), Object.assign({}, fb, { ps: flav.s, pry: TAU * i, prz: -0.05, ease: 2 }));
    }
    add(f0 + fp, Object.assign({}, fb, { ps: flav.s, pry: TAU * 3, prz: -0.05 }));
    add(f0 + fp + vh * 0.5, { px: flav.x, py: flav.y, ps: 0, pry: TAU * 3, w: FIELD, cx: flav.x * 0.4, cy: flav.y * 0.4, fs: FS * 0.55, op: 0 });

    /* products */
    add(M.products.top + M.products.h * 0.5, { ps: 0, w: FIELD, fs: FS * 0.5, op: 0 });

    /* process: a swirling kadhai of snacks */
    const vb = { ps: 0, w: VORTEX, cx: proc.x, cy: proc.y, sp: 1, fs: FS, op: 0 };
    add(M.story.top - vh * 0.2, vb);
    add(M.story.top + M.story.h * 0.5, vb);
    add(M.bundles.top - vh * 0.5, vb);

    /* deal: pack with a ring of snacks */
    const db = { px: deal.x, py: deal.y, ps: deal.s, pry: -0.6, prx: 0.06, prz: -0.06, w: RING, cx: deal.x, cy: deal.y, fs: FS, op: 0 };
    add(M.bundles.top + vh * 0.05, db);
    add(M.bundles.top + M.bundles.h - vh * 0.6, Object.assign({}, db, { pry: -0.15 }));
    add(M.reviews.top - vh * 0.15, { px: deal.x, py: deal.y, ps: 0, pry: 0.3, w: RAIN, fs: FS, op: 0 });
    add(M.foot.top, { ps: 0, w: RAIN, fs: FS * 0.6, op: 0 });
    add(M.foot.top + M.foot.h, { ps: 0, w: RAIN, fs: FS * 0.6, op: 0 });

    for (let i = 1; i < K.length; i++) if (K[i].y < K[i - 1].y) K[i].y = K[i - 1].y;
    keys = K;
  }

  function evalKeys(y) {
    const K = keys, n = K.length;
    if (!n) return;
    let a, b, t;
    if (y <= K[0].y) { a = b = K[0]; t = 0; }
    else if (y >= K[n - 1].y) { a = b = K[n - 1]; t = 0; }
    else {
      let i = 0;
      while (i < n - 2 && y > K[i + 1].y) i++;
      a = K[i]; b = K[i + 1];
      t = b.y > a.y ? (y - a.y) / (b.y - a.y) : 1;
      if (b.ease === 1) t = 1 - Math.pow(1 - t, 3);
      else if (b.ease === 2) t = t * t * (3 - 2 * t);
    }
    for (let i = 0; i < NUM.length; i++) { const k = NUM[i]; tgt[k] = a[k] + (b[k] - a[k]) * t; }
    for (let i = 0; i < 6; i++) tgt.w[i] = a.w[i] + (b.w[i] - a.w[i]) * t;
  }

  function labelFor(y) {
    if (!M) return 'classic';
    if (y >= M.bundles.top - M.vh * 0.6) return 'family';
    if (y >= M.flavours.top) {
      const u = ((y - M.flavours.top) / M.flavours.pin) * 4;
      const i = clamp(Math.floor(u), 0, 3);
      return DATA.FLAVOURS[i === 0 ? 0 : (u - i < 0.45 ? i - 1 : i)].key;
    }
    return 'classic';
  }

  /* ---------- per-frame update ---------- */
  let ready = false, time = 0, introT = 0, lastOpen = 0, kick = 0, lastGap = 0, kickAngle = 0, snapped = false, curLabel = '';
  const q = new T.Quaternion(), sc = new V3(), mat = new T.Matrix4();
  const mouthWorld = new V3();

  function updatePack() {
    const bob = reduced ? 0 : Math.sin(time * 0.9) * 0.05;
    const shake = kick * Math.sin(time * 70) * 0.035;
    pack.root.position.set(cur.px, cur.py + bob, cur.pz);
    pack.root.scale.setScalar(Math.max(cur.ps, 0.0001));
    pack.root.visible = cur.ps > 0.003;
    pack.tilt.rotation.set(
      cur.prx - ptrS.y * 0.26 + drag.y * 0.6,
      cur.pry + ptrS.x * 0.4 + drag.x,
      cur.prz + (reduced ? 0 : Math.sin(time * 0.7) * 0.012) + shake
    );

    const op = clamp(cur.op, 0, 1);
    uOpen.value = op;

    // The crimped strip peels from the top, tears free and keeps its real size.
    // It travels out of frame rather than shrinking away like a graphic effect.
    const peel = smoothstep(0, 0.5, op);
    const detach = smoothstep(0.5, 1, op);
    const flap = reduced ? 0 : Math.sin(time * 5.5) * 0.055 * peel;
    pack.lid.rotation.set(-0.72 * peel - 1.7 * detach + flap, 0.78 * detach, -0.72 * detach + flap * 0.5);
    pack.lid.position.set(
      -2.7 * detach * detach,
      HINGE_Y + 1.75 * detach * detach,
      -0.4 * detach + 0.7 * detach * detach
    );
    pack.lid.scale.setScalar(1 - detach * 0.12);

    // The opening is a shadowed foil cavity, with just enough warm bounce light
    // to reveal the actual mix packed beneath the torn rim.
    glowMat.opacity = op * 0.14;
    pack.glow.position.set(0, HINGE_Y + 0.02 + op * 0.05, 0.08 + op * 0.12);
    pack.glow.scale.setScalar(0.38 + op * 0.4);
    rimMat.opacity = op;
    rimMat.visible = op > 0.01;
    fillGroups.forEach(mesh => { mesh.visible = op > 0.08 && cur.ps > 0.01; });

    // world position of the open mouth (for the pour)
    mouthWorld.set(0, HINGE_Y, 0);
    mouthWorld.applyQuaternion(pack.tilt.quaternion);
    mouthWorld.multiplyScalar(cur.ps).add(pack.root.position);
  }

  function updatePieces(scrollSpin) {
    const w = cur.w, sum = w[0] + w[1] + w[2] + w[3] + w[4] + w[5] || 1;
    const k = reduced ? 1 : 1 - Math.exp(-dtLast * 15);
    // nothing to draw when every formation has faded out — skip the work
    let active = false;
    for (let i = 0; i < 6; i++) if (w[i] > 0.003) { active = true; break; }
    piecesActive = active;
    for (let gi = 0; gi < groups.length; gi++) groups[gi].mesh.visible = active;
    if (!active) return;
    const cx = cur.cx, cy = cur.cy, cz = cur.cz, sp = cur.sp;
    const fxv = visW * 0.47, fyv = visH * 0.47;
    const px = ptr.x * visW * 0.5, py = ptr.y * visH * 0.5;
    const mx = mouthWorld.x, my = mouthWorld.y, mz = mouthWorld.z;
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi], items = g.items, mesh = g.mesh;
      for (let i = 0; i < items.length; i++) {
        const s = items[i];
        let tx = 0, ty = 0, tz = 0;
        if (w[0] > 0.001) {                                   // orbit around the pack
          const a = s.a + time * s.w + scrollSpin, r = s.r * sp;
          tx += w[0] * (cx + Math.cos(a) * r);
          ty += w[0] * (cy + s.y * 0.9 * sp + Math.sin(time * 0.6 + s.ph) * 0.14);
          tz += w[0] * (cz + Math.sin(a) * r * 0.8);
        }
        if (w[1] > 0.001) {                                   // pour out of the mouth
          const travel = (time * (0.30 + s.h * 0.24) + s.h * 5.7) % 1;
          const scale = clamp(w[1] / 0.85, 0.06, 1);
          const d = travel * scale;
          const rise = 3.8 * travel * (1 - travel) - 2.2 * travel * travel;
          tx += w[1] * (mx + s.fx * (0.14 + 1.15 * d) * sp);
          ty += w[1] * (my + rise * scale * sp);
          tz += w[1] * (mz + 0.28 + 1.35 * d * sp + s.fz * 0.22 * sp);
        }
        if (w[2] > 0.001) {                                   // drifting field
          tx += w[2] * (cx + s.fx * fxv * sp + Math.sin(time * 0.25 + s.ph) * 0.2);
          ty += w[2] * (cy + s.fy * fyv * sp + Math.cos(time * 0.21 + s.ph * 1.7) * 0.2);
          tz += w[2] * (s.fz * 1.5);
        }
        if (w[3] > 0.001) {                                   // tilted ring
          const a = s.a + time * s.w * 0.5 + scrollSpin * 1.4;
          const r = (2.0 + (s.r - 2.1) * 0.3) * sp;
          const x0 = Math.cos(a) * r, z0 = Math.sin(a) * r, y0 = Math.sin(a * 2 + time * 0.5 + s.ph) * 0.07;
          const y1 = y0 * 0.913 - z0 * 0.408, z1 = y0 * 0.408 + z0 * 0.913;
          tx += w[3] * (cx + x0 * 0.98 + y1 * 0.199);
          ty += w[3] * (cy - x0 * 0.199 + y1 * 0.98);
          tz += w[3] * (cz + z1);
        }
        if (w[4] > 0.001) {                                   // vortex
          const h = s.h, r = (0.42 + h * 1.55 + (s.r - 2.1) * 0.12) * sp;
          const a = s.a + time * 0.4 * (1.5 - h) + h * 4 + scrollSpin;
          tx += w[4] * (cx + Math.cos(a) * r);
          ty += w[4] * (cy + (h - 0.5) * 3.5 * sp);
          tz += w[4] * (cz + Math.sin(a) * r);
        }
        if (w[5] > 0.001) {                                   // gentle rain
          tx += w[5] * (s.fx * fxv * 1.05 + Math.sin(time * 0.3 + s.ph) * 0.15);
          ty += w[5] * wrap(s.fy * fyv * 1.2 - time * 0.32 * (0.5 + s.h), -fyv * 1.25, fyv * 1.25);
          tz += w[5] * (s.fz * 1.6);
        }
        tx /= sum; ty /= sum; tz /= sum;

        const dx = tx - px, dy = ty - py, d2 = dx * dx + dy * dy;   // push away from the pointer
        if (d2 < 1.1 && d2 > 1e-5) {
          const d = Math.sqrt(d2), push = (1.05 - d) * 0.55;
          tx += (dx / d) * push; ty += (dy / d) * push;
        }
        s.p.x += (tx - s.p.x) * k; s.p.y += (ty - s.p.y) * k; s.p.z += (tz - s.p.z) * k;

        q.setFromAxisAngle(s.ax, time * s.spin + scrollSpin * (1 + s.h) + kickAngle * (0.6 + s.h));
        q.multiply(s.q0);
        const pop = outBack(clamp((introT - 0.1 - s.h * 0.7) / 0.6, 0, 1));
        const scl = s.size * cur.fs * pop;
        sc.set(scl, scl, scl);
        mat.compose(s.p, q, sc);
        mesh.setMatrixAt(i, mat);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  let dtLast = 0.016;
  let piecesActive = false;
  let slowFrames = 0, lowTier = false;
  function update(y, dt) {
    if (!lowTier && dt > 0.038) {
      if (++slowFrames > 18) {
        lowTier = true;
        renderer.setPixelRatio(1);
      }
    } else {
      slowFrames = 0;
    }
    if (!ready) return;
    dtLast = dt;
    time += reduced ? 0 : dt;
    introT += dt;
    evalKeys(y);
    if (!snapped) { for (let i = 0; i < NUM.length; i++) cur[NUM[i]] = tgt[NUM[i]]; for (let i = 0; i < 6; i++) cur.w[i] = tgt.w[i]; snapped = true; }
    const a = 1 - Math.exp(-dt * 11);
    for (let i = 0; i < NUM.length; i++) { const k = NUM[i]; cur[k] += (tgt[k] - cur[k]) * a; }
    for (let i = 0; i < 6; i++) cur.w[i] += (tgt.w[i] - cur.w[i]) * a;

    const pa = 1 - Math.exp(-dt * 6);
    ptrS.x += (ptr.x - ptrS.x) * pa; ptrS.y += (ptr.y - ptrS.y) * pa;
    if (!drag.on) { const d = Math.exp(-dt * 2.2); drag.tx *= d; drag.ty *= d; }
    const da = 1 - Math.exp(-dt * 14);
    drag.x += (drag.tx - drag.x) * da; drag.y += (drag.ty - drag.y) * da;

    if (cur.op > 0.5 && lastOpen <= 0.5) kick = 1;
    lastOpen = cur.op;
    kick *= Math.exp(-dt * 2.4);
    kickAngle += dt * 11 * kick;

    const lab = labelFor(y);
    if (lab !== curLabel && labels[lab]) {
      curLabel = lab;
      frontMat.map = labels[lab];
      lidMat.map = labels[lab];
    }

    cam.position.x = ptrS.x * 0.18; cam.position.y = ptrS.y * 0.1;
    cam.lookAt(0, 0, 0);
    ptrLight.position.set(ptr.x * visW * 0.5, ptr.y * visH * 0.5, 3);

    updatePack();
    updatePieces(y * 0.0035);
    // the pack and its namkeen are hidden between stages — no need to draw then
    if (cur.ps > 0.004 || piecesActive) renderer.render(scene, cam);
  }

  /* ---------- pack renders for the product cards ---------- */
  function renderThumbs() {
    const size = renderer.getSize(new T.Vector2()), pr = renderer.getPixelRatio();
    const W = 440, H = 560;
    const sT = new T.Scene();
    sT.environment = env; sT.environmentIntensity = 0.6;
    addLights(sT);
    const camT = new T.PerspectiveCamera(26, W / H, 0.1, 50);
    camT.position.set(0, 0, 6.5);
    const thumbMat = frontMat.clone();
    thumbMat.clearcoat = 0.45; thumbMat.envMapIntensity = 0.8;
    const thumb = makePack(thumbMat, lidMat);
    thumb.tilt.rotation.set(0.08, -0.32, -0.06);
    sT.add(thumb.root);
    renderer.setPixelRatio(1); renderer.setSize(W, H, false);
    const out = {};
    for (const p of DATA.PRODUCTS) {
      if (!labels[p.label]) continue;
      thumbMat.map = labels[p.label];
      lidMat.map = labels[p.label];
      renderer.render(sT, camT);
      out[p.id] = canvas.toDataURL('image/png');
    }
    renderer.setPixelRatio(pr); renderer.setSize(size.x, size.y, false);
    return out;
  }

  /* ---------- boot ---------- */
  resize();
  (async function init() {
    try {
      if (document.fonts && document.fonts.load) {
        await Promise.race([
          Promise.all([
            document.fonts.load('900 64px "Unbounded"'),
            document.fonts.load('800 20px "Outfit"'),
            document.fonts.load('700 20px "Outfit"')
          ]),
          new Promise(r => setTimeout(r, 1500))
        ]);
      }
    } catch (_) { /* fall back to system fonts */ }
    drawLabels();
    let thumbs = {};
    try { thumbs = renderThumbs(); } catch (_) { /* cards keep their CSS fallback */ }
    window.CrackSantyThumbs = thumbs;
    ready = true;
    document.dispatchEvent(new CustomEvent('cs:thumbs', { detail: thumbs }));
    document.dispatchEvent(new CustomEvent('cs:ready'));
  })();

  window.CrackSantyScene = {
    setMetrics: function (m) { M = m; layout(); buildKeys(); },
    resize: function () { resize(); layout(); buildKeys(); },
    update: update
  };
})();
