(function () {
  'use strict';

  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isCoarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const isStackedMode = () => window.innerWidth <= 900 || window.innerHeight <= 620;

  /* =========================================================================
     1. INTERACTIVE VEST COMPONENTS & POPUP (Isolated Vest Cutout)
     ========================================================================= */
  const DATASHEET = 'Power figure is a typical datasheet value.';
  const COMPONENTS = [
    {
      id: 'electrodes', name: 'ECG Electrodes', kicker: 'Sensing · 3-electrode set',
      desc: 'Three gel electrodes stick to the chest and pick up the heart’s electrical activity. They feed the AD8232 through the grey lead cable.',
      power: 'None (passive)', price: '225 EGP', qty: 'for 9 electrodes', x: 71.5, y: 18.5, note: ''
    },
    {
      id: 'pico', name: 'Raspberry Pi Pico 2 W', kicker: 'Microcontroller',
      desc: 'Runs the whole prototype. Reads the ECG on its GP26 ADC pin at 250 Hz, watches GP16/GP17 for loose electrodes, and streams data over Wi-Fi.',
      power: '5 V via USB', price: '1,200 EGP', x: 60.5, y: 57.5, note: DATASHEET
    },
    {
      id: 'ad8232', name: 'AD8232 ECG Module', kicker: 'Signal conditioning',
      desc: 'Single-lead ECG front end. Amplifies and filters the microvolt heart signal so the Pico can read it, calibrated to clinical millivolt scales.',
      power: '3.3 V · ~170 µA', price: '370 EGP', x: 49.5, y: 67.5, note: DATASHEET
    },
    {
      id: 'powerbank', name: 'Power Bank', kicker: 'Isolated power source',
      desc: 'Vest-mounted 5 V LiPo battery pack feeding the Pico 2 W through a short white USB tether — keeping the garment isolated from wall mains.',
      power: '5 V USB output', price: '350 EGP', x: 58.5, y: 78.5, note: 'Rotate the 3D vest right to inspect the strapped 5 V LiPo pack.'
    },
    {
      id: 'gps', name: 'GPS / GNSS Module', kicker: 'Location · NEO-6M',
      desc: 'Satellite positioning receiver with a ceramic patch antenna capturing live coordinates for critical cardiac emergency alerts.',
      power: '3.3–5 V · ~45 mA', price: '450 EGP', x: null, y: null, note: DATASHEET
    },
    {
      id: 'vest', name: 'The Vest', kicker: 'Wearable garment',
      desc: 'Close-fitting compression garment that holds the sensors and electronics snugly against the chest to minimize motion artifacts.',
      power: 'None', price: '200 EGP', x: 26, y: 42, note: 'Rotate 360° to view the athletic back cut & inner chest electrodes.'
    }
  ];

  const stage = document.getElementById('stage');
  const vestViewport = document.getElementById('vestViewport');
  const vest3dCanvas = document.getElementById('vest3dCanvas');
  const vestPhotoImg = document.getElementById('vestPhotoImg');
  const hotspotsEl = document.getElementById('hotspots');
  const listEl = document.getElementById('compList');
  const pop = document.getElementById('pop');
  const vestHint = document.getElementById('vestHint');
  const vestSpinBtns = document.getElementById('vestSpinBtns');
  let activeCompId = null;
  let vestMode = '3d'; // '3d' | 'photo'
  let latestProj3D = {};

  // Initialize Real-Time 360° WebGL 3D Vest Digital Twin
  const vest3D = window.initVest3D
    ? window.initVest3D(vest3dCanvas, { onSelectComponent: (id) => toggleComp(id) })
    : null;
  if (!vest3D) {
    vestMode = 'photo';
    if (vest3dCanvas) vest3dCanvas.hidden = true;
    if (vestPhotoImg) vestPhotoImg.hidden = false;
  }

  const hotspotButtons = {};
  COMPONENTS.forEach((c, i) => {
    const num = String(i + 1);
    const b = document.createElement('button');
    b.className = 'hotspot';
    b.textContent = num;
    b.dataset.id = c.id;
    b.setAttribute('aria-label', c.name);
    b.addEventListener('click', (e) => { e.stopPropagation(); toggleComp(c.id); });
    hotspotsEl.appendChild(b);
    hotspotButtons[c.id] = b;

    const li = document.createElement('li');
    li.innerHTML = `<button data-id="${c.id}"><span>${num}. ${c.name}</span><span>${c.price}</span></button>`;
    li.firstChild.addEventListener('click', (e) => { e.stopPropagation(); toggleComp(c.id); });
    listEl.appendChild(li);
  });

  function syncPhotoHotspots() {
    if (vestMode !== 'photo') return;
    const vpRect = vestViewport.getBoundingClientRect();
    const imRect = vestPhotoImg.getBoundingClientRect();
    COMPONENTS.forEach((c) => {
      const btn = hotspotButtons[c.id];
      if (!btn) return;
      if (c.x === null) {
        btn.style.display = 'none';
      } else {
        btn.style.display = 'grid';
        btn.classList.remove('is-back');
        const px = (imRect.left - vpRect.left) + (c.x / 100) * imRect.width;
        const py = (imRect.top - vpRect.top) + (c.y / 100) * imRect.height;
        btn.style.left = px + 'px';
        btn.style.top = py + 'px';
      }
    });
  }

  function setVestMode(mode) {
    if (mode === '3d' && !vest3D) return;
    vestMode = mode;
    document.querySelectorAll('[data-vest-mode]').forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute('data-vest-mode') === mode);
    });
    const is3D = mode === '3d';
    vest3dCanvas.hidden = !is3D;
    vestPhotoImg.hidden = is3D;
    if (vestSpinBtns) vestSpinBtns.style.display = is3D ? 'inline-flex' : 'none';
    if (vestHint) vestHint.textContent = is3D ? 'Drag to rotate 360°' : 'Prototype photo';
    if (!is3D) requestAnimationFrame(syncPhotoHotspots);
    if (activeCompId) positionPopup(activeCompId);
  }

  document.querySelectorAll('[data-vest-mode]').forEach((b) => {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      setVestMode(b.getAttribute('data-vest-mode'));
    });
  });

  const spinL = document.getElementById('spinLeftBtn');
  const spinR = document.getElementById('spinRightBtn');
  const spinReset = document.getElementById('spinResetBtn');
  if (spinL) spinL.addEventListener('click', (e) => { e.stopPropagation(); if (vest3D) vest3D.rotateStep(-0.62); });
  if (spinR) spinR.addEventListener('click', (e) => { e.stopPropagation(); if (vest3D) vest3D.rotateStep(0.62); });
  if (spinReset) spinReset.addEventListener('click', (e) => { e.stopPropagation(); if (vest3D) vest3D.resetView(); });

  function toggleComp(id) { activeCompId === id ? closeComp() : openComp(id); }

  function positionPopup(id) {
    const c = COMPONENTS.find((x) => x.id === id);
    if (!c) return;
    const stageRect = stage.getBoundingClientRect();
    const vpRect = vestViewport.getBoundingClientRect();
    const sw = stage.clientWidth, sh = stage.clientHeight;
    const pw = pop.offsetWidth, ph = pop.offsetHeight;
    const gap = 26;
    let hx = sw * 0.5, hy = sh * 0.45, onRightHalf = true;

    if (vestMode === '3d' && latestProj3D[id] && latestProj3D[id].visible) {
      hx = (vpRect.left - stageRect.left) + latestProj3D[id].x;
      hy = (vpRect.top - stageRect.top) + latestProj3D[id].y;
      onRightHalf = latestProj3D[id].x >= vpRect.width * 0.46;
    } else if (c.x !== null) {
      const imRect = vestPhotoImg.getBoundingClientRect();
      hx = (imRect.left - stageRect.left) + (c.x / 100) * imRect.width;
      hy = (imRect.top - stageRect.top) + (c.y / 100) * imRect.height;
      onRightHalf = c.x >= 45;
    }

    let left = onRightHalf ? hx - pw - gap : hx + gap;
    let top = hy - ph / 2;
    left = Math.max(6, Math.min(sw - pw - 6, left));
    top = Math.max(6, Math.min(sh - ph - 52, top));
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
  }

  function openComp(id) {
    const c = COMPONENTS.find((x) => x.id === id);
    if (!c) return;
    activeCompId = id;
    if (vest3D && vestMode === '3d') vest3D.focusComponent(id);
    document.querySelectorAll('[data-id]').forEach((el) => el.classList.toggle('is-active', el.dataset.id === id));

    document.getElementById('popKicker').textContent = c.kicker;
    document.getElementById('popTitle').textContent = c.name;
    document.getElementById('popDesc').textContent = c.desc;
    document.getElementById('popPower').textContent = c.power;
    document.getElementById('popPrice').textContent = c.price + (c.qty ? ' ' + c.qty : '');
    document.getElementById('popNote').textContent = c.note;

    pop.classList.remove('is-open');
    pop.hidden = false;
    requestAnimationFrame(() => {
      positionPopup(id);
      requestAnimationFrame(() => pop.classList.add('is-open'));
    });
  }

  function closeComp() {
    if (!activeCompId) return;
    activeCompId = null;
    if (vest3D) vest3D.clearFocus();
    pop.classList.remove('is-open');
    document.querySelectorAll('[data-id]').forEach((el) => el.classList.remove('is-active'));
    setTimeout(() => { if (!activeCompId) pop.hidden = true; }, 340);
  }

  document.getElementById('popClose').addEventListener('click', closeComp);
  document.addEventListener('click', (e) => { if (activeCompId && !pop.contains(e.target)) closeComp(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeComp(); });

  // Cursor 3D tracking for global spatial canvas parallax
  let mouseNX = 0, mouseNY = 0, smoothMX = 0, smoothMY = 0;
  window.addEventListener('mousemove', (e) => {
    mouseNX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    mouseNY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
  }, { passive: true });

  /* =========================================================================
     2. INLINE SVG SENSOR & AI CHARTS (Exact Poster Metrics from 21304T.pdf)
     ========================================================================= */
  const C = { teal: '#0F4C55', teal2: '#2C7A7B', beige: '#D8C9B0', muted: '#5F6C6E', grid: 'rgba(15,76,85,0.10)' };
  const txt = (x, y, s, o = {}) =>
    `<text x="${x}" y="${y}" font-family="Inter, sans-serif" font-size="${o.size || 11}" fill="${o.fill || C.muted}" text-anchor="${o.anchor || 'middle'}" ${o.weight ? `font-weight="${o.weight}"` : ''} ${o.cls ? `class="${o.cls}"` : ''}>${s}</text>`;

  // Chart 1: Sensor Calibration (Figure 1)
  (function () {
    const W = 460, H = 220, L = 42, R = 16, T = 12, B = 36;
    const sx = (v) => L + ((v + 1) / 2) * (W - L - R);
    const sy = (v) => T + (1 - (v + 1) / 2) * (H - T - B);
    let g = '';
    [-1, -0.5, 0, 0.5, 1].forEach((v) => {
      g += `<line x1="${L}" x2="${W - R}" y1="${sy(v)}" y2="${sy(v)}" stroke="${C.grid}"/>`;
      g += txt(L - 8, sy(v) + 4, v.toFixed(1), { anchor: 'end' });
      g += txt(sx(v), H - B + 16, v.toFixed(1));
    });
    g += txt((L + W - R) / 2, H - 3, 'Sensor voltage (mV)', { size: 10.5 });
    g += `<line x1="${sx(-1)}" y1="${sy(-1)}" x2="${sx(1)}" y2="${sy(1)}" stroke="${C.beige}" stroke-width="2" stroke-dasharray="5 5"/>`;
    const f = (v) => 1.04 * v - 0.018;
    g += `<line class="draw" x1="${sx(-1)}" y1="${sy(f(-1))}" x2="${sx(1)}" y2="${sy(f(1))}" stroke="${C.teal}" stroke-width="2.6" stroke-linecap="round"/>`;
    const px = sx(0.5), py = sy(0.502);
    g += `<g class="fade"><circle cx="${px}" cy="${py}" r="10" fill="rgba(44,122,123,0.18)"/><circle cx="${px}" cy="${py}" r="4.8" fill="${C.teal2}" stroke="#fff" stroke-width="2"/>`;
    g += txt(px - 12, py - 14, '0.500 → 0.502 mV', { anchor: 'end', fill: C.teal, weight: 600 }) + '</g>';
    g += `<g transform="translate(${L + 10},${T + 12})"><line x1="0" x2="18" y1="0" y2="0" stroke="${C.beige}" stroke-width="2" stroke-dasharray="4 4"/>${txt(25, 4, 'No correction', { anchor: 'start' })}<line x1="0" x2="18" y1="16" y2="16" stroke="${C.teal}" stroke-width="2.6"/>${txt(25, 20, 'Calibration fit', { anchor: 'start' })}</g>`;
    document.getElementById('chartCalib').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Calibration chart">${g}</svg>`;
  })();

  // Chart 2: Noise Filtering Impact (Figure 7, Tables 3 & 4)
  (function () {
    const data = [
      ['Accuracy', 87.09, 88.74], ['Balanced acc.', 86.17, 87.91],
      ['Sensitivity', 85.11, 87.18], ['Specificity', 87.22, 88.64]
    ];
    const W = 460, H = 220, L = 34, R = 8, T = 20, B = 30, min = 80, max = 90;
    const sy = (v) => T + (1 - (v - min) / (max - min)) * (H - T - B);
    const gw = (W - L - R) / data.length, bw = 28;
    let g = '';
    [80, 82, 84, 86, 88, 90].forEach((v) => {
      g += `<line x1="${L}" x2="${W - R}" y1="${sy(v)}" y2="${sy(v)}" stroke="${C.grid}"/>` + txt(L - 7, sy(v) + 4, v, { anchor: 'end' });
    });
    data.forEach(([name, b, a], i) => {
      const cx = L + gw * i + gw / 2;
      [[b, C.beige, cx - bw - 3], [a, C.teal, cx + 3]].forEach(([v, col, x], j) => {
        g += `<rect class="bar" style="transition-delay:${i * 0.08 + j * 0.06}s" x="${x}" y="${sy(v)}" width="${bw}" height="${sy(min) - sy(v)}" rx="5" fill="${col}"/>`;
        g += txt(x + bw / 2, sy(v) - 5, v.toFixed(2), { size: 9.8, fill: j ? C.teal : C.muted, weight: j ? 600 : 400, cls: 'fade' });
      });
      g += txt(cx, H - B + 18, name, { size: 11, fill: '#1C2729' });
    });
    g += txt(L - 7, 10, '%', { anchor: 'end', size: 9.5 });
    document.getElementById('chartFilter').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Test metrics before and after noise filtering">${g}</svg>`;
  })();

  // Chart 3: Accuracy by Pattern (Table 2)
  (function () {
    const data = [
      ['Abnormal ECG', 94.88, 0.9448], ['MI Pattern', 85.11, 0.9158], ['ST-T Abnormality', 85.6, 0.9232],
      ['Conduction Disorder', 85.02, 0.9318], ['Hypertrophy', 84.84, 0.8951]
    ];
    const W = 460, H = 220, L = 126, R = 58, T = 4, rowH = 38;
    const sx = (v) => L + (v / 100) * (W - L - R);
    let g = '';
    [0, 50, 80, 100].forEach((v) => {
      g += `<line x1="${sx(v)}" x2="${sx(v)}" y1="${T}" y2="${T + rowH * data.length}" stroke="${v === 80 ? 'rgba(180,71,58,0.38)' : C.grid}" ${v === 80 ? 'stroke-dasharray="4 4"' : ''}/>`;
      g += txt(sx(v), T + rowH * data.length + 15, v === 80 ? '80% target' : v + '%', { size: 9.8, fill: v === 80 ? '#B4473A' : C.muted });
    });
    data.forEach(([name, acc, auc], i) => {
      const y = T + rowH * i + 8;
      g += txt(L - 10, y + 14, name, { anchor: 'end', size: 11.5, fill: '#1C2729' });
      g += `<rect x="${sx(0)}" y="${y}" width="${sx(100) - sx(0)}" height="20" rx="5" fill="rgba(216,201,176,0.42)"/>`;
      g += `<rect class="hbar" style="transition-delay:${i * 0.08}s" x="${sx(0)}" y="${y}" width="${sx(acc) - sx(0)}" height="20" rx="5" fill="${i === 0 ? C.teal : C.teal2}"/>`;
      g += txt(sx(acc) - 7, y + 14, acc.toFixed(2) + '%', { anchor: 'end', size: 10.5, fill: '#fff', weight: 600, cls: 'fade' });
      g += txt(W - R + 8, y + 14, auc.toFixed(4), { anchor: 'start', size: 10.5, fill: C.teal, cls: 'fade' });
    });
    document.getElementById('chartPatterns').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Accuracy by cardiac pattern">${g}</svg>`;
  })();

  // Chart 4: 12-Lead Correlation Heatmap (Figure 5)
  (function () {
    const leads = [['I', .908], ['II', 1], ['III', .851], ['aVR', .974], ['aVL', .782], ['aVF', .962],
      ['V1', .891], ['V2', .843], ['V3', .874], ['V4', .926], ['V5', .945], ['V6', .937]];
    const mix = (t) => {
      const a = [234, 224, 206], b = [15, 76, 85];
      return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
    };
    document.getElementById('chartLeads').innerHTML = leads.map(([n, r], i) => {
      const t = Math.max(0, Math.min(1, (r - 0.75) / 0.25));
      return `<div class="lead-cell" style="background:${mix(t)};color:${t > 0.45 ? '#fff' : '#1C2729'};transition-delay:${i * 0.04}s">
        <b>${n}</b><span>${r.toFixed(3)}</span></div>`;
    }).join('');
  })();

  /* =========================================================================
     3. 3D MORPHING PARTICLE SCULPTURES, Z-TUNNEL & LIQUID PORTAL ENGINE
        Inspired by igloo.inc's spatial WebGL transitions
     ========================================================================= */
  const canvas = document.getElementById('spatialCanvas');
  const ctx = canvas.getContext('2d');
  let cw = window.innerWidth, ch = window.innerHeight, dpr = Math.min(2, window.devicePixelRatio || 1);

  function resizeCanvas() {
    cw = window.innerWidth;
    ch = window.innerHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(cw * dpr);
    canvas.height = Math.floor(ch * dpr);
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  // Precompute 780 particles across 5 distinct 3D mathematical sculptures!
  const N_PARTICLES = 780;
  const shapes = [[], [], [], [], []];
  const pSeeds = [];

  for (let i = 0; i < N_PARTICLES; i++) {
    const f = i / N_PARTICLES;
    const ga = i * 2.39996323; // Golden angle
    pSeeds.push({ phase: Math.random() * Math.PI * 2, size: 1.0 + (i % 5) * 0.36, warm: i % 3 === 0 });

    // SHAPE 0 (Hero): 3D Parametric Anatomical Heart + Equatorial ECG Ring
    if (i < N_PARTICLES * 0.76) {
      const u = (i / (N_PARTICLES * 0.76)) * Math.PI * 2;
      const v = ((i * 0.618034) % 1 - 0.5) * Math.PI;
      const cosV = Math.cos(v);
      const hx = 16 * Math.pow(Math.sin(u), 3) * cosV;
      const hy = -(13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u)) * cosV;
      const hz = 10 * Math.sin(v);
      shapes[0].push([hx * 11.5, hy * 11.5 - 15, hz * 14]);
    } else {
      const ang = f * Math.PI * 8;
      const rad = 285 + (i % 7) * 8;
      const ecgSpike = Math.exp(-Math.pow(((ang % (Math.PI / 2)) - 0.7) * 7, 2)) * 55;
      shapes[0].push([Math.cos(ang) * rad, -ecgSpike + Math.sin(ang * 3) * 10, Math.sin(ang) * rad]);
    }

    // SHAPE 1 (The Vest): 3D Triple-Axis Gyroscope Rings Cradling the Floating Vest (right-shifted)
    {
      const ring = i % 3;
      const ang = f * Math.PI * 6 + ring * 1.1;
      const rad = ring === 0 ? 250 : ring === 1 ? 310 : 195;
      const spread = ((i % 11) - 5) * 5;
      let x = Math.cos(ang) * (rad + spread);
      let y = Math.sin(ang) * (rad + spread);
      let z = ((i % 9) - 4) * 14;
      // Tilt each gyro ring in 3D
      const tiltX = ring === 0 ? 0.35 : ring === 1 ? -0.55 : 1.05;
      const tiltY = ring === 0 ? -0.25 : ring === 1 ? 0.45 : -0.4;
      const y1 = y * Math.cos(tiltX) - z * Math.sin(tiltX);
      const z1 = y * Math.sin(tiltX) + z * Math.cos(tiltX);
      const x2 = x * Math.cos(tiltY) + z1 * Math.sin(tiltY);
      const z2 = -x * Math.sin(tiltY) + z1 * Math.cos(tiltY);
      shapes[1].push([x2 + 190, y1 + 10, z2]);
    }

    // SHAPE 2 (How It Works): 3D Double-Helix Neural Signal Wave Conduit
    {
      const strand = i % 2 === 0 ? 1 : -1;
      const t = (f - 0.5) * 2; // [-1, 1]
      const x = t * 560;
      const twist = t * Math.PI * 3.2 + (strand > 0 ? 0 : Math.PI);
      const radius = 145 + Math.sin(t * Math.PI * 2) * 28;
      const y = Math.sin(twist) * radius + ((i % 7) - 3) * 6;
      const z = Math.cos(twist) * radius + ((i % 5) - 2) * 8;
      shapes[2].push([x, y + 15, z]);
    }

    // SHAPE 3 (Results Graphs): 3D Topographical 12-Lead ECG Horizon Grid
    {
      const cols = 30, rows = Math.ceil(N_PARTICLES / cols);
      const col = i % cols, row = Math.floor(i / cols);
      const nx = (col / (cols - 1) - 0.5) * 2;
      const nz = (row / Math.max(1, rows - 1) - 0.5) * 2;
      const x = nx * 620;
      const z = nz * 380;
      const qrs = Math.exp(-Math.pow((nx + 0.15) * 9, 2)) * 95 - Math.exp(-Math.pow((nx + 0.04) * 14, 2)) * 35;
      const y = 185 - qrs * Math.cos(nz * 1.4) + Math.sin(nx * 5 + nz * 3) * 16;
      shapes[3].push([x, y, z]);
    }

    // SHAPE 4 (Colophon): 3D Serene Horizon Crown & Expanding Rings
    {
      const r = 180 + Math.sqrt(f) * 380;
      const x = Math.cos(ga) * r;
      const z = Math.sin(ga) * r;
      const y = Math.sin(r * 0.025) * 42 + ((i % 5) - 2) * 12;
      shapes[4].push([x, y, z]);
    }
  }

  // Smooth multi-lobed Bezier/harmonic liquid portal path
  function traceLiquidPortal(ctx2, cx, cy, baseR, time, morphAmt, twist) {
    const steps = 72;
    ctx2.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const wobble =
        Math.sin(a * 3 + time * 1.7 + twist) * 0.085 +
        Math.cos(a * 5 - time * 2.1) * 0.052 +
        Math.sin(a * 7 + time * 1.3 - twist) * 0.028;
      const r = Math.max(0, baseR * (1 + wobble * morphAmt));
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx2.moveTo(px, py);
      else ctx2.lineTo(px, py);
    }
    ctx2.closePath();
  }

  function fillWarmStudio(ctx2, cx, cy, maxDiag) {
    const g = ctx2.createRadialGradient(cx, cy, 10, cx, cy, maxDiag);
    g.addColorStop(0, '#FFFDF9');
    g.addColorStop(0.55, '#F6F2EA');
    g.addColorStop(1, '#E8DEC9');
    ctx2.fillStyle = g;
    ctx2.fillRect(0, 0, cw, ch);
  }

  /* =========================================================================
     4. CAMERA TIMELINE MAPPING & DEEP 3D DOM TRANSITIONS
     ========================================================================= */
  const TOTAL_STOPS = 5; // Chambers 0..4 => timeline u in [0, 4]
  const chaptersMeta = [
    ['CHAMBER 01 // CARDIAC FOREWARNING', 'SCROLL TO FLY THROUGH'],
    ['CHAMBER 02 // THE WEARABLE PROTOTYPE', 'CLICK HOTSPOTS · SCROLL TO ZOOM OUT'],
    ['CHAMBER 03 // TWO-MODEL AI PIPELINE', 'SCROLL TO OPEN AIRLOCK'],
    ['CHAMBER 04 // EXPERIMENTAL VALIDATION', 'SCROLL TO FOLD MONOGRAPH'],
    ['CHAMBER 05 // COLOPHON & CITATIONS', 'END OF TRANSMISSION']
  ];

  const chambers = [0, 1, 2, 3, 4].map((i) => document.getElementById('chamber-' + i));
  const heroTitle = document.getElementById('heroTitle');
  const heroMetricL = document.getElementById('heroMetricL');
  const heroMetricR = document.getElementById('heroMetricR');
  const stepCard0 = document.getElementById('stepCard0');
  const stepCard1 = document.getElementById('stepCard1');
  const stepCard2 = document.getElementById('stepCard2');
  const howHead = document.getElementById('howHead');
  const howRisk = document.getElementById('howRisk');
  const chartsGrid = document.getElementById('chartsGrid');

  const hudDepth = document.getElementById('hudDepth');
  const railNum = document.getElementById('railNum');
  const railFill = document.getElementById('railFill');
  const hudChapter = document.getElementById('hudChapter');
  const hudHint = document.getElementById('hudHint');
  const navBtns = Array.from(document.querySelectorAll('.nav__links button'));
  const railBtns = Array.from(document.querySelectorAll('.cam-rail__dots button'));

  const smoothstep = (t) => t * t * (3 - 2 * t);
  const smootherstep = (t) => t * t * t * (t * (t * 6 - 15) + 10);

  // Maps raw linear scroll [0..4] -> plateaued camera coordinate u in [0..4]
  // Gives each chamber a crisp, steady reading plateau before launching the deep transition!
  function mapPlateau(raw) {
    const clamped = Math.max(0, Math.min(4, raw));
    const k = Math.min(3, Math.floor(clamped));
    const frac = clamped - k;
    const pad = 0.16; // 16% dwell on each side => 32% solid plateau around every integer stop
    if (frac <= pad) return k;
    if (frac >= 1 - pad) return k + 1;
    const t = (frac - pad) / (1 - 2 * pad);
    return k + smootherstep(t);
  }

  // Inverse of mapPlateau so clicking nav buttons lands dead-center on a chamber plateau
  function scrollYForChamber(idx) {
    const maxS = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    return (idx / 4) * maxS;
  }

  function setChamberHidden(el) {
    el.style.opacity = '0';
    el.style.visibility = 'hidden';
    el.classList.remove('is-interactive');
  }

  function setChamberRest(el) {
    el.style.opacity = '1';
    el.style.visibility = 'visible';
    el.style.transform = 'none';
    el.style.filter = 'none';
    el.classList.add('is-interactive');
  }

  function updateChambers3D(u, velNorm) {
    if (isStackedMode()) {
      chartsGrid.classList.add('is-drawn');
      return;
    }

    // Subtle velocity chromatic aberration during fast scroll transitions
    const chromaPx = Math.min(4.5, Math.abs(velNorm) * 5.5);
    document.documentElement.style.setProperty('--chroma', chromaPx > 0.15 ? chromaPx.toFixed(2) + 'px' : '0px');

    // Auto-close vest popup when zooming away from Chamber 1
    if (activeCompId && Math.abs(u - 1) > 0.14) closeComp();

    // Trigger chart SVG draw when approaching or resting on Chamber 3
    if (u > 2.45 && u < 3.65) chartsGrid.classList.add('is-drawn');
    else if (u < 2.1 || u > 3.9) chartsGrid.classList.remove('is-drawn');

    // Reset all chambers first, then style active pair
    chambers.forEach(setChamberHidden);

    // Reset sub-element transforms when at rest
    heroMetricL.style.transform = '';
    heroMetricR.style.transform = '';
    heroTitle.style.letterSpacing = '';
    stepCard0.style.transform = '';
    stepCard1.style.transform = '';
    stepCard2.style.transform = '';
    howHead.style.transform = '';
    howRisk.style.transform = '';

    const seg = Math.min(3, Math.floor(u));
    const t = u - seg; // [0..1] eased transition factor between Chamber seg and seg+1

    if (t < 0.002) {
      setChamberRest(chambers[seg]);
      return;
    }
    if (t > 0.998) {
      setChamberRest(chambers[seg + 1]);
      return;
    }

    /* -------------------------------------------------------------------
       TRANSITION 0 -> 1: PORTAL FLY-THROUGH (Hero zooms past lens 3.8x;
       metrics split open; Floating Vest emerges from deep Z-portal 0.2x->1x)
       ------------------------------------------------------------------- */
    if (seg === 0) {
      const c0 = chambers[0], c1 = chambers[1];
      const outOp = Math.max(0, 1 - smoothstep(Math.min(1, t * 1.35)));
      if (outOp > 0.005) {
        const sc0 = 1 + Math.pow(t, 1.5) * 3.1;
        const bl0 = Math.pow(t, 1.2) * 15;
        c0.style.visibility = 'visible';
        c0.style.opacity = outOp.toFixed(3);
        c0.style.transform = `scale(${sc0.toFixed(4)}) translate3d(0, ${(-t * 40).toFixed(1)}px, 0)`;
        c0.style.filter = `blur(${bl0.toFixed(2)}px)`;
        heroMetricL.style.transform = `translate3d(${(-t * 240).toFixed(1)}px, ${(t * 50).toFixed(1)}px, 0)`;
        heroMetricR.style.transform = `translate3d(${(t * 240).toFixed(1)}px, ${(t * 50).toFixed(1)}px, 0)`;
      }

      const inT = Math.max(0, (t - 0.14) / 0.86);
      const eIn = smoothstep(inT);
      if (eIn > 0.005) {
        const sc1 = 0.20 + 0.80 * eIn;
        const ry1 = (1 - eIn) * -22;
        const rx1 = (1 - eIn) * 10;
        const bl1 = (1 - eIn) * 13;
        c1.style.visibility = 'visible';
        c1.style.opacity = eIn.toFixed(3);
        c1.style.transform = `scale(${sc1.toFixed(4)}) rotateY(${ry1.toFixed(2)}deg) rotateX(${rx1.toFixed(2)}deg)`;
        c1.style.filter = bl1 > 0.15 ? `blur(${bl1.toFixed(2)}px)` : 'none';
        if (eIn > 0.92) c1.classList.add('is-interactive');
      }
    }

    /* -------------------------------------------------------------------
       TRANSITION 1 -> 2: DEEP CAMERA ZOOM-OUT & IRIS MORPH
       (Vest zooms OUT away into deep space 1.0x -> 0.14x; How It Works
       descends inward from wide outer lens 2.15x -> 1.0x!)
       ------------------------------------------------------------------- */
    else if (seg === 1) {
      const c1 = chambers[1], c2 = chambers[2];
      const outOp = Math.max(0, 1 - smoothstep(Math.min(1, t * 1.25)));
      if (outOp > 0.005) {
        const sc1 = Math.max(0.12, 1 - t * 0.86);
        const rx1 = t * 22;
        const rz1 = t * -5;
        const bl1 = t * 10;
        c1.style.visibility = 'visible';
        c1.style.opacity = outOp.toFixed(3);
        c1.style.transform = `scale(${sc1.toFixed(4)}) rotateX(${rx1.toFixed(2)}deg) rotateZ(${rz1.toFixed(2)}deg)`;
        c1.style.filter = `blur(${bl1.toFixed(2)}px)`;
      }

      const inT = Math.max(0, (t - 0.18) / 0.82);
      const eIn = smoothstep(inT);
      if (eIn > 0.005) {
        const sc2 = 2.15 - 1.15 * eIn;
        const rx2 = (1 - eIn) * -12;
        const bl2 = (1 - eIn) * 14;
        c2.style.visibility = 'visible';
        c2.style.opacity = eIn.toFixed(3);
        c2.style.transform = `scale(${sc2.toFixed(4)}) rotateX(${rx2.toFixed(2)}deg)`;
        c2.style.filter = bl2 > 0.15 ? `blur(${bl2.toFixed(2)}px)` : 'none';
        if (eIn > 0.92) c2.classList.add('is-interactive');
      }
    }

    /* -------------------------------------------------------------------
       TRANSITION 2 -> 3: 3D AIRLOCK SPLIT FLY-THROUGH
       (3 workflow cards bank & rush past left, top, right of camera while
       the 4 Results Charts hurtle forward from deep Z-space 0.22x -> 1.0x!)
       ------------------------------------------------------------------- */
    else if (seg === 2) {
      const c2 = chambers[2], c3 = chambers[3];
      const outOp = Math.max(0, 1 - smoothstep(Math.min(1, t * 1.28)));
      if (outOp > 0.005) {
        c2.style.visibility = 'visible';
        c2.style.opacity = outOp.toFixed(3);
        c2.style.transform = `scale(${(1 + t * 0.35).toFixed(4)})`;
        c2.style.filter = `blur(${(t * 9).toFixed(2)}px)`;

        // 3D radial airlock parting
        const p = Math.pow(t, 1.25);
        stepCard0.style.transform = `translate3d(${(-p * 520).toFixed(1)}px, ${(p * 70).toFixed(1)}px, ${(p * 320).toFixed(1)}px) rotateY(${(p * 34).toFixed(1)}deg)`;
        stepCard1.style.transform = `translate3d(0, ${(-p * 420).toFixed(1)}px, ${(p * 380).toFixed(1)}px) rotateX(${(p * 28).toFixed(1)}deg)`;
        stepCard2.style.transform = `translate3d(${(p * 520).toFixed(1)}px, ${(p * 70).toFixed(1)}px, ${(p * 320).toFixed(1)}px) rotateY(${(-p * 34).toFixed(1)}deg)`;
        howHead.style.transform = `translate3d(0, ${(-p * 220).toFixed(1)}px, 0)`;
        howRisk.style.transform = `translate3d(0, ${(p * 220).toFixed(1)}px, 0)`;
      }

      const inT = Math.max(0, (t - 0.16) / 0.84);
      const eIn = smoothstep(inT);
      if (eIn > 0.005) {
        const sc3 = 0.22 + 0.78 * eIn;
        const rx3 = (1 - eIn) * -16;
        const bl3 = (1 - eIn) * 12;
        c3.style.visibility = 'visible';
        c3.style.opacity = eIn.toFixed(3);
        c3.style.transform = `scale(${sc3.toFixed(4)}) rotateX(${rx3.toFixed(2)}deg)`;
        c3.style.filter = bl3 > 0.15 ? `blur(${bl3.toFixed(2)}px)` : 'none';
        if (eIn > 0.92) c3.classList.add('is-interactive');
      }
    }

    /* -------------------------------------------------------------------
       TRANSITION 3 -> 4: ARCHITECTURAL FOLD & ZOOM-OUT INTO COLOPHON
       (4 chart panels tilt flat & zoom back into deep space 1.0x -> 0.24x
       as the Abyssal Teal Colophon irises open)
       ------------------------------------------------------------------- */
    else if (seg === 3) {
      const c3 = chambers[3], c4 = chambers[4];
      const outOp = Math.max(0, 1 - smoothstep(Math.min(1, t * 1.3)));
      if (outOp > 0.005) {
        const sc3 = Math.max(0.2, 1 - t * 0.76);
        const rx3 = t * 38;
        const ty3 = -t * 110;
        const bl3 = t * 10;
        c3.style.visibility = 'visible';
        c3.style.opacity = outOp.toFixed(3);
        c3.style.transform = `translate3d(0, ${ty3.toFixed(1)}px, 0) scale(${sc3.toFixed(4)}) rotateX(${rx3.toFixed(2)}deg)`;
        c3.style.filter = `blur(${bl3.toFixed(2)}px)`;
      }

      const inT = Math.max(0, (t - 0.2) / 0.8);
      const eIn = smoothstep(inT);
      if (eIn > 0.005) {
        const sc4 = 1.65 - 0.65 * eIn;
        const bl4 = (1 - eIn) * 11;
        c4.style.visibility = 'visible';
        c4.style.opacity = eIn.toFixed(3);
        c4.style.transform = `scale(${sc4.toFixed(4)}) translate3d(0, ${((1 - eIn) * 40).toFixed(1)}px, 0)`;
        c4.style.filter = bl4 > 0.15 ? `blur(${bl4.toFixed(2)}px)` : 'none';
        if (eIn > 0.92) c4.classList.add('is-interactive');
      }
    }
  }

  /* =========================================================================
     5. RENDER 3D SPATIAL CANVAS (Tunnel Rings + Liquid Portal + Particle Morph)
     ========================================================================= */
  function renderSpatialCanvas(u, rawU, time, velNorm) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cx = cw * 0.5, cy = ch * 0.5;
    const maxDiag = Math.hypot(cw, ch) * 0.78;

    // 1. Base Abyssal Mineral Teal Void
    const bgGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, maxDiag);
    bgGrad.addColorStop(0, '#0E3942');
    bgGrad.addColorStop(0.55, '#09252B');
    bgGrad.addColorStop(1, '#051519');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, cw, ch);

    // Determine liquid portal state:
    // Chambers 1 (Vest) and 3 (Results) live inside the Warm Alabaster & Beige Portal!
    // Transitions 0->1 and 2->3 BLOOM the portal outward from center (0 -> maxDiag*1.25).
    // Transitions 1->2 and 3->4 IRIS-CONTRACT the portal inward back to 0 (Zoom-Out!).
    const seg = Math.min(3, Math.floor(u));
    const t = u - seg;
    let portalRadius = 0;
    let morphWobble = 0;
    let isFullLight = false;

    if (!isStackedMode()) {
      if (seg === 0 && t > 0.001) {
        portalRadius = Math.pow(smoothstep(t), 1.45) * maxDiag * 1.28;
        morphWobble = Math.sin(t * Math.PI) * 1.65;
      } else if (seg === 1) {
        if (t < 0.002) {
          isFullLight = true;
          portalRadius = maxDiag * 1.4;
        } else {
          // Zoom-Out iris contraction!
          portalRadius = Math.pow(1 - smoothstep(t), 1.35) * maxDiag * 1.28;
          morphWobble = Math.sin(t * Math.PI) * 1.75;
        }
      } else if (seg === 2 && t > 0.001) {
        portalRadius = Math.pow(smoothstep(t), 1.45) * maxDiag * 1.28;
        morphWobble = Math.sin(t * Math.PI) * 1.65;
      } else if (seg === 3) {
        if (t < 0.002) {
          isFullLight = true;
          portalRadius = maxDiag * 1.4;
        } else {
          portalRadius = Math.pow(1 - smoothstep(t), 1.35) * maxDiag * 1.28;
          morphWobble = Math.sin(t * Math.PI) * 1.75;
        }
      }
    }

    // Toggle adaptive HUD contrast right as the expanding portal reaches the top nav bar!
    const lightActive = !isStackedMode() && (isFullLight || portalRadius > cy * 0.94);
    document.body.classList.toggle('is-light-chamber', lightActive);

    // 2. Draw 3D Z-Axis Camera Tunnel Rings (rushing past lens as you scroll!)
    const ringCount = 11;
    const tunnelTravel = rawU * 1150;
    for (let r = 0; r < ringCount; r++) {
      const zDepth = (((r * 190 - tunnelTravel) % 2090) + 2090) % 2090 + 70;
      const persp = 540 / zDepth;
      const rad = 290 * persp;
      if (rad > maxDiag * 1.35 || rad < 8) continue;
      const alpha = Math.min(1, zDepth / 340) * Math.max(0, 1 - zDepth / 2050) * 0.16;
      ctx.beginPath();
      ctx.arc(cx - smoothMX * 28 * persp, cy - smoothMY * 22 * persp, rad, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(140, 226, 218, ${alpha.toFixed(3)})`;
      ctx.lineWidth = Math.min(2.2, 0.8 + persp * 0.45);
      ctx.stroke();
    }

    // 3. Draw Organic Morphing Liquid Portal (Warm Alabaster & Champagne Beige)
    if (isFullLight) {
      fillWarmStudio(ctx, cx, cy, maxDiag);
    } else if (portalRadius > 2) {
      ctx.save();
      traceLiquidPortal(ctx, cx, cy, portalRadius, time, morphWobble, u * 3.2);
      ctx.clip();
      fillWarmStudio(ctx, cx, cy, maxDiag);
      ctx.restore();

      // Luminous double-rim iridescent edge along the morphing portal boundary!
      ctx.save();
      traceLiquidPortal(ctx, cx, cy, portalRadius, time, morphWobble, u * 3.2);
      ctx.strokeStyle = 'rgba(111, 227, 216, 0.65)';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(234, 216, 182, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    // 4. Project & Morph the 780-Particle 3D Sculpture!
    const shapeA = shapes[seg];
    const shapeB = shapes[Math.min(4, seg + 1)];
    const morphBurst = Math.sin(t * Math.PI); // 0 at rest, 1 mid-transition!
    const heartbeat = seg === 0 ? 1 + 0.042 * Math.pow(Math.max(0, Math.sin(time * 3.4)), 6) * (1 - t) : 1;

    // Continuous gentle 3D rotation + extra spin swirl during transitions + mouse parallax
    const rotY = time * 0.16 + u * 1.35 + smoothMX * 0.28;
    const rotX = Math.sin(time * 0.22) * 0.08 + smoothMY * 0.20;
    const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
    const fov = 680;
    const camZ = 660 - morphBurst * 95; // subtle camera dolly during morph

    const warp = Math.min(1, Math.abs(velNorm) * 1.6);

    for (let i = 0; i < N_PARTICLES; i++) {
      const a = shapeA[i], b = shapeB[i];
      const seed = pSeeds[i];

      // Interpolate 3D position between Shape A and Shape B + spiral morph dispersion!
      let x = (a[0] + (b[0] - a[0]) * t) * heartbeat;
      let y = (a[1] + (b[1] - a[1]) * t) * heartbeat;
      let z = (a[2] + (b[2] - a[2]) * t) * heartbeat;

      if (morphBurst > 0.005) {
        const swirlA = seed.phase + time * 1.8 + t * 4.2;
        const burstR = morphBurst * 85;
        x += Math.cos(swirlA) * burstR;
        y += Math.sin(swirlA * 1.3) * burstR * 0.75;
        z += Math.sin(swirlA) * burstR * 1.4;
      }

      // Subtle ambient breathing
      y += Math.sin(time * 1.3 + seed.phase) * 3.5;

      // Rotate in 3D
      const x1 = x * cosY + z * sinY;
      const z1 = -x * sinY + z * cosY;
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;

      const depth = camZ + z2;
      if (depth < 60) continue;
      const scale = fov / depth;
      const sx = cx + x1 * scale;
      const sy = cy + y2 * scale;
      if (sx < -40 || sx > cw + 40 || sy < -40 || sy > ch + 40) continue;

      // Check whether this projected particle lies inside the light alabaster portal
      const distFromCenter = Math.hypot(sx - cx, sy - cy);
      const onLight = isFullLight || (portalRadius > 2 && distFromCenter < portalRadius);

      const nearFade = Math.min(1, (depth - 60) / 170);
      const depthAlpha = Math.max(0.06, Math.min(0.82, (1100 - depth) / 840)) * nearFade;
      const rSize = Math.min(3.4, Math.max(0.65, seed.size * scale * 0.80));

      if (onLight) {
        ctx.fillStyle = seed.warm
          ? `rgba(182, 154, 112, ${(depthAlpha * 0.55).toFixed(3)})`
          : `rgba(22, 104, 112, ${(depthAlpha * 0.48).toFixed(3)})`;
      } else {
        ctx.fillStyle = seed.warm
          ? `rgba(236, 218, 186, ${(depthAlpha * 0.85).toFixed(3)})`
          : `rgba(111, 227, 216, ${(depthAlpha * 0.82).toFixed(3)})`;
      }

      // Velocity radial warp streaks when flying rapidly through Z-space!
      if (warp > 0.08 && !prefersReduced) {
        const dx = (sx - cx) * 0.035 * warp;
        const dy = (sy - cy) * 0.035 * warp;
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = rSize * 1.15;
        ctx.beginPath();
        ctx.moveTo(sx - dx, sy - dy);
        ctx.lineTo(sx + dx, sy + dy);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(sx, sy, rSize, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /* =========================================================================
     6. INERTIAL SMOOTH SCROLL ENGINE & HUD TELEMETRY LOOP
     ========================================================================= */
  let targetY = window.scrollY;
  let currentY = window.scrollY;
  let isSmoothActive = false;

  const getMaxScroll = () => Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

  function jumpToChamber(idx, instant) {
    const clampedIdx = Math.max(0, Math.min(4, idx));
    if (isStackedMode()) {
      const el = chambers[clampedIdx];
      if (el) el.scrollIntoView({ behavior: prefersReduced || instant ? 'auto' : 'smooth' });
      return;
    }
    const dest = scrollYForChamber(clampedIdx);
    if (prefersReduced || instant) {
      targetY = dest;
      currentY = dest;
      isSmoothActive = false;
      window.scrollTo(0, dest);
    } else {
      targetY = dest;
      isSmoothActive = true;
    }
  }

  // Expose helper for deep transition testing & hash jumps (#c0..#c4 or #u=0.5)
  window.__setCameraU = function (rawVal) {
    const dest = (Math.max(0, Math.min(4, rawVal)) / 4) * getMaxScroll();
    targetY = dest;
    currentY = dest;
    isSmoothActive = false;
    window.scrollTo(0, dest);
  };

  document.querySelectorAll('[data-chamber]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      jumpToChamber(parseInt(btn.getAttribute('data-chamber'), 10), false);
    });
  });

  if (!prefersReduced && !isCoarsePointer) {
    window.addEventListener('wheel', (e) => {
      if (e.ctrlKey || isStackedMode()) return;
      e.preventDefault();
      if (!isSmoothActive) {
        currentY = window.scrollY;
        targetY = window.scrollY;
      }
      isSmoothActive = true;
      const delta = e.deltaMode === 1 ? e.deltaY * 38 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY;
      targetY = Math.max(0, Math.min(getMaxScroll(), targetY + delta * 0.88));
    }, { passive: false });

    window.addEventListener('scroll', () => {
      if (!isSmoothActive) {
        currentY = window.scrollY;
        targetY = window.scrollY;
      }
    }, { passive: true });

    window.addEventListener('mousedown', (e) => {
      // Allow native scrollbar dragging if clicking near right scrollbar edge
      if (e.clientX >= document.documentElement.clientWidth - 16) isSmoothActive = false;
    });

    window.addEventListener('keydown', (e) => {
      if (isStackedMode()) return;
      const curIdx = Math.round((currentY / getMaxScroll()) * 4);
      if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        jumpToChamber(curIdx + 1, false);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        jumpToChamber(curIdx - 1, false);
      } else if (e.key === 'Home') {
        e.preventDefault();
        jumpToChamber(0, false);
      } else if (e.key === 'End') {
        e.preventDefault();
        jumpToChamber(4, false);
      }
    });
  }

  let prevU = 0;
  const tStart = performance.now();

  function tick(now) {
    const time = prefersReduced ? 0 : (now - tStart) * 0.001;

    if (isSmoothActive && !prefersReduced && !isCoarsePointer && !isStackedMode()) {
      const diff = targetY - currentY;
      if (Math.abs(diff) > 0.35) {
        currentY += diff * 0.078; // silky weighted inertial damping
        window.scrollTo(0, currentY);
      } else {
        currentY = targetY;
        window.scrollTo(0, currentY);
        isSmoothActive = false;
      }
    } else {
      currentY = window.scrollY;
    }

    smoothMX += (mouseNX - smoothMX) * 0.06;
    smoothMY += (mouseNY - smoothMY) * 0.06;

    const maxS = getMaxScroll();
    const rawU = Math.max(0, Math.min(4, (currentY / maxS) * 4));
    const u = prefersReduced ? Math.round(rawU) : mapPlateau(rawU);
    const velNorm = (u - prevU) * 18;
    prevU = u;

    // Update HUD telemetry
    const activeIdx = Math.round(u);
    if (hudDepth) hudDepth.textContent = `-${String(Math.round(rawU * 350)).padStart(4, '0')}m`;
    if (railNum) railNum.textContent = String(activeIdx + 1).padStart(2, '0');
    if (railFill) railFill.style.height = ((rawU / 4) * 100).toFixed(2) + '%';
    if (hudChapter && chaptersMeta[activeIdx]) {
      hudChapter.textContent = chaptersMeta[activeIdx][0];
      hudHint.textContent = chaptersMeta[activeIdx][1];
    }
    navBtns.forEach((b, i) => b.classList.toggle('is-active', i === activeIdx));
    railBtns.forEach((b, i) => b.classList.toggle('is-active', i === activeIdx));

    updateChambers3D(u, velNorm);
    renderSpatialCanvas(u, rawU, time, velNorm);

    // Render 360° WebGL 3D Vest when Chamber 1 is visible or in stacked mode!
    if (vest3D && vestMode === '3d' && (isStackedMode() || (u > 0.10 && u < 1.92))) {
      // Dynamic 3D camera spin during scroll entrance (0->1) and zoom-out exit (1->2)!
      let scrollSpin = 0;
      if (!isStackedMode()) {
        if (u < 1) scrollSpin = (1 - u) * -1.45;
        else if (u > 1) scrollSpin = (u - 1) * 1.65;
      }
      vest3D.setScrollCameraOffset(scrollSpin);
      latestProj3D = vest3D.render(time) || {};

      for (const [id, btn] of Object.entries(hotspotButtons)) {
        const p = latestProj3D[id];
        if (!p || !p.visible) {
          btn.style.display = 'none';
        } else {
          btn.style.display = 'grid';
          btn.style.left = p.x.toFixed(1) + 'px';
          btn.style.top = p.y.toFixed(1) + 'px';
          btn.classList.toggle('is-back', !p.front);
        }
      }
      if (activeCompId && pop.classList.contains('is-open')) {
        positionPopup(activeCompId);
      }
    } else if (vestMode === 'photo') {
      syncPhotoHotspots();
    }

    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
})();
