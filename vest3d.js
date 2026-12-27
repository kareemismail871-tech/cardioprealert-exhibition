/* ==========================================================================
   CardioPreAlert — Real-Time 360° WebGL 3D Vest & Hardware Digital Twin
   Zero external dependencies · Works offline · Procedural PCB/Fabric Textures
   ========================================================================== */

(function () {
  'use strict';

  /* ------------------------------------------------------------------------
     1. Minimal 3D Math Helpers (Column-Major 4x4 Matrices & Vectors)
     ------------------------------------------------------------------------ */
  const V3 = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ],
    norm: (a) => {
      const l = Math.hypot(a[0], a[1], a[2]) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    },
    lerp: (a, b, t) => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t
    ]
  };

  const M4 = {
    identity: () => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]),
    perspective: (fovRad, aspect, near, far) => {
      const f = 1 / Math.tan(fovRad / 2);
      const nf = 1 / (near - far);
      return new Float32Array([
        f / aspect, 0, 0, 0,
        0, f, 0, 0,
        0, 0, (far + near) * nf, -1,
        0, 0, 2 * far * near * nf, 0
      ]);
    },
    multiply: (a, b) => {
      const out = new Float32Array(16);
      for (let c = 0; c < 4; c++) {
        for (let r = 0; r < 4; r++) {
          out[c * 4 + r] =
            a[0 * 4 + r] * b[c * 4 + 0] +
            a[1 * 4 + r] * b[c * 4 + 1] +
            a[2 * 4 + r] * b[c * 4 + 2] +
            a[3 * 4 + r] * b[c * 4 + 3];
        }
      }
      return out;
    },
    translate: (m, x, y, z) => M4.multiply(m, new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, x,y,z,1])),
    rotateX: (m, rad) => {
      const c = Math.cos(rad), s = Math.sin(rad);
      return M4.multiply(m, new Float32Array([1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1]));
    },
    rotateY: (m, rad) => {
      const c = Math.cos(rad), s = Math.sin(rad);
      return M4.multiply(m, new Float32Array([c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]));
    },
    rotateZ: (m, rad) => {
      const c = Math.cos(rad), s = Math.sin(rad);
      return M4.multiply(m, new Float32Array([c,s,0,0, -s,c,0,0, 0,0,1,0, 0,0,0,1]));
    },
    project: (mvp, p, width, height) => {
      const x = p[0], y = p[1], z = p[2];
      const cx = mvp[0]*x + mvp[4]*y + mvp[8]*z + mvp[12];
      const cy = mvp[1]*x + mvp[5]*y + mvp[9]*z + mvp[13];
      const cz = mvp[2]*x + mvp[6]*y + mvp[10]*z + mvp[14];
      const cw = mvp[3]*x + mvp[7]*y + mvp[11]*z + mvp[15];
      if (cw <= 0.01) return null;
      const ndcX = cx / cw, ndcY = cy / cw, ndcZ = cz / cw;
      return {
        x: (ndcX * 0.5 + 0.5) * width,
        y: (-ndcY * 0.5 + 0.5) * height,
        z: ndcZ,
        w: cw
      };
    },
    transformNormalZ: (mv, n) => mv[2]*n[0] + mv[6]*n[1] + mv[10]*n[2]
  };

  /* ------------------------------------------------------------------------
     2. Procedural High-Res Atlas Texture (2048x1024)
        Quadrants:
        [0.0..0.5, 0.0..0.5] = Matte Ribbed Compression Fabric
        [0.5..1.0, 0.0..0.5] = Half-Size Solderless Breadboard + Pico 2 W PCB
        [0.0..0.5, 0.5..1.0] = SparkFun Red AD8232 PCB + Ag/AgCl Electrode Pad
        [0.5..1.0, 0.5..1.0] = Isolated 5V LiPo Power Bank + NEO-6M GPS + Metals
     ------------------------------------------------------------------------ */
  function buildAtlasCanvas() {
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 1024;
    const g = cv.getContext('2d');

    // --- Q1 (0, 0, 512, 512): Rich Deep Matte-Black Athletic Compression Fabric ---
    g.fillStyle = '#0D1012';
    g.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 6) {
      g.fillStyle = x % 12 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.28)';
      g.fillRect(x, 0, 3, 512);
    }
    for (let y = 0; y < 512; y += 4) {
      g.fillStyle = 'rgba(255,255,255,0.012)';
      g.fillRect(0, y, 512, 1);
    }

    // --- Q2A (512, 0, 256, 512): White Half-Size Solderless Breadboard ---
    g.fillStyle = '#F2EFE8';
    g.fillRect(512, 0, 256, 512);
    // Center IC ravine shadow
    g.fillStyle = '#DDD8CE';
    g.fillRect(632, 0, 16, 512);
    // Power rail red & blue stripes
    g.fillStyle = '#C84B47';
    g.fillRect(530, 18, 3, 476);
    g.fillRect(746, 18, 3, 476);
    g.fillStyle = '#2B75A0';
    g.fillRect(521, 18, 3, 476);
    g.fillRect(755, 18, 3, 476);
    // Tie-point square micro-sockets
    g.fillStyle = '#4B5254';
    for (let row = 0; row < 30; row++) {
      const py = 22 + row * 15.8;
      // Power rail pairs
      if (row % 6 !== 5) {
        g.fillRect(537, py, 5, 5);
        g.fillRect(547, py, 5, 5);
        g.fillRect(728, py, 5, 5);
        g.fillRect(738, py, 5, 5);
      }
      // Main 5-column terminal banks
      for (let col = 0; col < 5; col++) {
        g.fillRect(566 + col * 12, py, 5.2, 5.2);
        g.fillRect(656 + col * 12, py, 5.2, 5.2);
      }
    }

    // --- Q2B (768, 0, 256, 512): Green Raspberry Pi Pico 2 W PCB ---
    g.fillStyle = '#1D7446';
    g.fillRect(768, 0, 256, 512);
    g.strokeStyle = '#2A945C';
    g.lineWidth = 2;
    for (let i = 0; i < 16; i++) {
      g.beginPath();
      g.moveTo(815, 40 + i * 28);
      g.lineTo(975, 40 + i * 28);
      g.stroke();
    }
    // Gold castellated 20-pin edge pads (left & right)
    g.fillStyle = '#E0BE63';
    for (let p = 0; p < 20; p++) {
      const py = 24 + p * 23.6;
      g.fillRect(770, py, 20, 12);
      g.fillRect(1002, py, 20, 12);
      g.fillStyle = '#17201C';
      g.beginPath();
      g.arc(782, py + 6, 3.2, 0, Math.PI * 2);
      g.arc(1010, py + 6, 3.2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#E0BE63';
    }
    g.fillStyle = '#D9EFE2';
    g.font = 'bold 17px monospace';
    g.textAlign = 'center';
    g.fillText('Pico 2 W', 896, 224);
    g.font = '12px monospace';
    g.fillText('RP2350', 896, 326);

    // --- Q3A (0, 512, 256, 256): Red SparkFun AD8232 ECG Board ---
    g.fillStyle = '#B8322E';
    g.fillRect(0, 512, 256, 256);
    g.strokeStyle = '#92221E';
    g.lineWidth = 3;
    g.strokeRect(6, 518, 244, 244);
    // Gold corner mounting rings
    g.strokeStyle = '#E4C46A';
    g.lineWidth = 6;
    [[26, 538], [230, 538], [26, 742], [230, 742]].forEach(([cx, cy]) => {
      g.beginPath();
      g.arc(cx, cy, 10, 0, Math.PI * 2);
      g.stroke();
    });
    // White Heart + ECG Pulse Silkscreen (authentic photo detail!)
    g.strokeStyle = '#FFFDF9';
    g.lineWidth = 4.2;
    g.beginPath();
    g.moveTo(186, 594);
    g.bezierCurveTo(186, 574, 156, 574, 156, 596);
    g.bezierCurveTo(156, 616, 186, 632, 186, 638);
    g.bezierCurveTo(186, 632, 216, 616, 216, 596);
    g.bezierCurveTo(216, 574, 186, 574, 186, 594);
    g.stroke();
    // Tiny SMD passives & pin labels
    g.fillStyle = '#E5C66D';
    for (let p = 0; p < 6; p++) {
      g.beginPath();
      g.arc(236, 610 + p * 22, 6, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#FCEEEE';
    g.font = 'bold 18px monospace';
    g.textAlign = 'left';
    g.fillText('AD8232', 24, 720);
    g.font = '12px monospace';
    g.fillText('HEART MONITOR', 24, 738);

    // --- Q3B (256, 512, 256, 256): White Ag/AgCl Foam Electrode Pad ---
    g.fillStyle = '#F7F6F1';
    g.fillRect(256, 512, 256, 256);
    g.strokeStyle = '#5596A3';
    g.lineWidth = 2;
    g.setLineDash([8, 6]);
    g.beginPath();
    g.arc(384, 640, 102, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = '#3B7D8C';
    g.font = 'bold 16px sans-serif';
    g.textAlign = 'center';
    for (let r = -2; r <= 2; r++) {
      g.fillText('ECG · Ag/AgCl · SENSOR', 384, 644 + r * 34);
    }

    // --- Q3C (0, 768, 512, 256): Solid Material Swatches ---
    // [0..128]: Brushed Silver RF Shield
    const sil = g.createLinearGradient(0, 768, 128, 1024);
    sil.addColorStop(0, '#E3E7E9');
    sil.addColorStop(0.5, '#C4CBCE');
    sil.addColorStop(1, '#DCE1E3');
    g.fillStyle = sil;
    g.fillRect(0, 768, 128, 256);
    // [128..256]: Dark Silicon IC / Black Jack Plastic
    g.fillStyle = '#1D2124';
    g.fillRect(128, 768, 128, 256);
    // [256..384]: Red Snap Cap / Cable Colours
    g.fillStyle = '#CE3A41';
    g.fillRect(256, 768, 64, 128);
    g.fillStyle = '#DFB63C'; // Yellow LA snap
    g.fillRect(320, 768, 64, 128);
    g.fillStyle = '#329B6B'; // Green RL snap
    g.fillRect(256, 896, 64, 128);
    g.fillStyle = '#4CE6BE'; // Glowing LED
    g.fillRect(320, 896, 64, 128);
    // [384..512]: Cables & Gold Pins (Grey wire, White USB, Blue wire, Orange wire)
    g.fillStyle = '#A7AEB1'; // Grey shielded cable
    g.fillRect(384, 768, 64, 128);
    g.fillStyle = '#F3F1EB'; // White USB cable
    g.fillRect(448, 768, 64, 128);
    g.fillStyle = '#2564AD'; // Blue jumper
    g.fillRect(384, 896, 32, 128);
    g.fillStyle = '#E07D32'; // Orange jumper
    g.fillRect(416, 896, 32, 128);
    g.fillStyle = '#298F5D'; // Green jumper
    g.fillRect(448, 896, 32, 128);
    g.fillStyle = '#DFBD64'; // Gold pin
    g.fillRect(480, 896, 32, 128);

    // --- Q4A (512, 512, 256, 512): Matte Graphite Isolated 5V LiPo Power Bank ---
    const pb = g.createLinearGradient(512, 512, 768, 1024);
    pb.addColorStop(0, '#333B3F');
    pb.addColorStop(0.5, '#252B2E');
    pb.addColorStop(1, '#1B2023');
    g.fillStyle = pb;
    g.fillRect(512, 512, 256, 512);
    g.strokeStyle = 'rgba(255,255,255,0.09)';
    g.lineWidth = 4;
    g.strokeRect(524, 524, 232, 488);
    // 4 Glowing Cyan Battery Charge LEDs
    for (let l = 0; l < 4; l++) {
      g.fillStyle = l < 3 ? '#66EAE0' : 'rgba(102,234,224,0.28)';
      g.beginPath();
      g.arc(604 + l * 24, 576, 6.5, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#E2ECEE';
    g.font = 'bold 24px monospace';
    g.textAlign = 'center';
    g.fillText('5V LiPo', 640, 745);
    g.fillStyle = '#89AEB3';
    g.font = '16px monospace';
    g.fillText('ISOLATED POWER', 640, 776);
    g.fillText('NO WALL MAINS', 640, 800);

    // --- Q4B (768, 512, 256, 256): Blue NEO-6M GPS PCB ---
    g.fillStyle = '#1D4F80';
    g.fillRect(768, 512, 256, 256);
    g.strokeStyle = '#E0BE63';
    g.lineWidth = 5;
    [[790, 534], [1002, 534], [790, 746], [1002, 746]].forEach(([cx, cy]) => {
      g.beginPath();
      g.arc(cx, cy, 8, 0, Math.PI * 2);
      g.stroke();
    });
    g.fillStyle = '#D5E7F7';
    g.font = 'bold 20px monospace';
    g.textAlign = 'center';
    g.fillText('NEO-6M GPS', 896, 558);

    // --- Q4C (768, 768, 256, 256): Warm Beige Ceramic GPS Patch Antenna ---
    g.fillStyle = '#D8C6A8';
    g.fillRect(768, 768, 256, 256);
    g.strokeStyle = '#EDE2CF';
    g.lineWidth = 10;
    g.strokeRect(784, 784, 224, 224);
    g.fillStyle = '#CFA954';
    g.beginPath();
    g.arc(896, 896, 20, 0, Math.PI * 2);
    g.fill();

    return cv;
  }

  // UV Rectangle presets in our 1024x1024 Atlas: [u0, v0, u1, v1]
  const UV = {
    fabric:     [0.02, 0.02, 0.48, 0.48],
    breadboard: [0.505, 0.01, 0.745, 0.49],
    pico:       [0.755, 0.01, 0.995, 0.49],
    ad8232:     [0.005, 0.505, 0.245, 0.745],
    electrode:  [0.255, 0.505, 0.495, 0.745],
    silver:     [0.01, 0.76, 0.11, 0.99],
    darkPlastic:[0.13, 0.76, 0.24, 0.99],
    snapRed:    [0.255, 0.755, 0.305, 0.865],
    snapYellow: [0.318, 0.755, 0.370, 0.865],
    snapGreen:  [0.255, 0.880, 0.305, 0.990],
    ledGlow:    [0.318, 0.880, 0.370, 0.990],
    cableGrey:  [0.380, 0.755, 0.432, 0.865],
    cableWhite: [0.442, 0.755, 0.495, 0.865],
    wireBlue:   [0.378, 0.880, 0.402, 0.990],
    wireOrange: [0.410, 0.880, 0.434, 0.990],
    wireGreen:  [0.442, 0.880, 0.466, 0.990],
    gold:       [0.472, 0.880, 0.496, 0.990],
    powerbank:  [0.505, 0.505, 0.745, 0.995],
    gpsPcb:     [0.755, 0.505, 0.995, 0.745],
    gpsPatch:   [0.755, 0.755, 0.995, 0.995]
  };

  /* ------------------------------------------------------------------------
     3. Mesh Builder Utilities (Positions, Normals, UVs, PartID, Roughness)
        Vertex stride = 10 floats:
        [px, py, pz,  nx, ny, nz,  u, v,  partId, matType]
        matType: 0 = matte fabric, 1 = glossy/PCB/plastic, 2 = metallic, 3 = emissive LED
     ------------------------------------------------------------------------ */
  class MeshBuilder {
    constructor() {
      this.verts = [];
      this.indices = [];
      this.vCount = 0;
    }

    pushVert(p, n, u, v, partId, matType = 1) {
      this.verts.push(p[0], p[1], p[2], n[0], n[1], n[2], u, v, partId, matType);
      return this.vCount++;
    }

    pushQuad(i0, i1, i2, i3) {
      this.indices.push(i0, i1, i2, i0, i2, i3);
    }

    // Transform local point & normal by an orthonormal basis { origin, right, up, fwd }
    addOrientedBox(basis, w, h, d, uvFront, uvSide, partId, matType = 1) {
      const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
      const toWorld = (lx, ly, lz) => [
        basis.o[0] + basis.r[0]*lx + basis.u[0]*ly + basis.f[0]*lz,
        basis.o[1] + basis.r[1]*lx + basis.u[1]*ly + basis.f[1]*lz,
        basis.o[2] + basis.r[2]*lx + basis.u[2]*ly + basis.f[2]*lz
      ];
      const toNorm = (nx, ny, nz) => V3.norm([
        basis.r[0]*nx + basis.u[0]*ny + basis.f[0]*nz,
        basis.r[1]*nx + basis.u[1]*ny + basis.f[1]*nz,
        basis.r[2]*nx + basis.u[2]*ny + basis.f[2]*nz
      ]);

      const faces = [
        // Front (+Z) -> uses primary silkscreen UV!
        { n: [0,0,1],  uv: uvFront, pts: [[-hw,-hh,hd], [hw,-hh,hd], [hw,hh,hd], [-hw,hh,hd]] },
        // Back (-Z)
        { n: [0,0,-1], uv: uvSide,  pts: [[hw,-hh,-hd], [-hw,-hh,-hd], [-hw,hh,-hd], [hw,hh,-hd]] },
        // Right (+X)
        { n: [1,0,0],  uv: uvSide,  pts: [[hw,-hh,hd], [hw,-hh,-hd], [hw,hh,-hd], [hw,hh,hd]] },
        // Left (-X)
        { n: [-1,0,0], uv: uvSide,  pts: [[-hw,-hh,-hd], [-hw,-hh,hd], [-hw,hh,hd], [-hw,hh,-hd]] },
        // Top (+Y)
        { n: [0,1,0],  uv: uvSide,  pts: [[-hw,hh,hd], [hw,hh,hd], [hw,hh,-hd], [-hw,hh,-hd]] },
        // Bottom (-Y)
        { n: [0,-1,0], uv: uvSide,  pts: [[-hw,-hh,-hd], [hw,-hh,-hd], [hw,-hh,hd], [-hw,-hh,hd]] }
      ];

      for (const f of faces) {
        const wn = toNorm(f.n[0], f.n[1], f.n[2]);
        const [u0, v0, u1, v1] = f.uv;
        const i0 = this.pushVert(toWorld(...f.pts[0]), wn, u0, v1, partId, matType);
        const i1 = this.pushVert(toWorld(...f.pts[1]), wn, u1, v1, partId, matType);
        const i2 = this.pushVert(toWorld(...f.pts[2]), wn, u1, v0, partId, matType);
        const i3 = this.pushVert(toWorld(...f.pts[3]), wn, u0, v0, partId, matType);
        this.pushQuad(i0, i1, i2, i3);
      }
    }

    // Oriented disc / short cylinder (for circular foam electrode pads, snap studs, LEDs)
    addOrientedCylinder(basis, radius, height, segs, uvTop, uvSide, partId, matType = 1) {
      const hh = height * 0.5;
      const toWorld = (lx, ly, lz) => [
        basis.o[0] + basis.r[0]*lx + basis.u[0]*ly + basis.f[0]*lz,
        basis.o[1] + basis.r[1]*lx + basis.u[1]*ly + basis.f[1]*lz,
        basis.o[2] + basis.r[2]*lx + basis.u[2]*ly + basis.f[2]*lz
      ];
      const topN = V3.norm(basis.f);
      const botN = V3.scale(topN, -1);
      const [u0, v0, u1, v1] = uvTop;
      const cu = (u0 + u1) * 0.5, cv = (v0 + v1) * 0.5;
      const ru = (u1 - u0) * 0.48, rv = (v1 - v0) * 0.48;

      // Top cap
      const cTop = this.pushVert(toWorld(0, 0, hh), topN, cu, cv, partId, matType);
      const topRing = [];
      for (let s = 0; s <= segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        topRing.push(this.pushVert(toWorld(ca * radius, sa * radius, hh), topN, cu + ca * ru, cv - sa * rv, partId, matType));
      }
      for (let s = 0; s < segs; s++) this.indices.push(cTop, topRing[s], topRing[s + 1]);

      // Bottom cap
      const cBot = this.pushVert(toWorld(0, 0, -hh), botN, cu, cv, partId, matType);
      const botRing = [];
      for (let s = 0; s <= segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        botRing.push(this.pushVert(toWorld(ca * radius, sa * radius, -hh), botN, cu, cv, partId, matType));
      }
      for (let s = 0; s < segs; s++) this.indices.push(cBot, botRing[s + 1], botRing[s]);

      // Side wall
      const [su0, sv0, su1, sv1] = uvSide;
      for (let s = 0; s < segs; s++) {
        const a0 = (s / segs) * Math.PI * 2, a1 = ((s + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        const n0 = V3.norm(V3.add(V3.scale(basis.r, c0), V3.scale(basis.u, s0)));
        const n1 = V3.norm(V3.add(V3.scale(basis.r, c1), V3.scale(basis.u, s1)));
        const k0 = this.pushVert(toWorld(c0 * radius, s0 * radius, -hh), n0, su0, sv1, partId, matType);
        const k1 = this.pushVert(toWorld(c1 * radius, s1 * radius, -hh), n1, su1, sv1, partId, matType);
        const k2 = this.pushVert(toWorld(c1 * radius, s1 * radius, hh),  n1, su1, sv0, partId, matType);
        const k3 = this.pushVert(toWorld(c0 * radius, s0 * radius, hh),  n0, su0, sv0, partId, matType);
        this.pushQuad(k0, k1, k2, k3);
      }
    }

    // Swept 3D cylindrical tube along an array of 3D control points (via Catmull-Rom / Bezier samples)
    addTube(points, radius, radialSegs, uvBox, partId, matType = 1, closed = false) {
      const nPts = points.length;
      if (nPts < 2) return;
      const [u0, v0, u1, v1] = uvBox;
      const rings = [];
      let prevUp = [0, 1, 0];

      for (let i = 0; i < nPts; i++) {
        const pPrev = points[i === 0 ? (closed ? nPts - 2 : 0) : i - 1];
        const pNext = points[i === nPts - 1 ? (closed ? 1 : nPts - 1) : i + 1];
        const tang = V3.norm(V3.sub(pNext, pPrev));
        let up = prevUp;
        if (Math.abs(V3.dot(tang, up)) > 0.92) up = [1, 0, 0];
        const side = V3.norm(V3.cross(tang, up));
        const binorm = V3.norm(V3.cross(side, tang));
        prevUp = binorm;

        const ring = [];
        const vCoord = v0 + (v1 - v0) * (i / (nPts - 1));
        for (let s = 0; s <= radialSegs; s++) {
          const a = (s / radialSegs) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          const norm = V3.norm(V3.add(V3.scale(side, ca), V3.scale(binorm, sa)));
          const pos = V3.add(points[i], V3.scale(norm, radius));
          const uCoord = u0 + (u1 - u0) * (s / radialSegs);
          ring.push(this.pushVert(pos, norm, uCoord, vCoord, partId, matType));
        }
        rings.push(ring);
      }

      for (let i = 0; i < nPts - 1; i++) {
        for (let s = 0; s < radialSegs; s++) {
          this.pushQuad(rings[i][s], rings[i][s + 1], rings[i + 1][s + 1], rings[i + 1][s]);
        }
      }
    }
  }

  // Sample smooth cubic Bezier curve into N points
  function sampleBezier(p0, p1, p2, p3, steps) {
    const out = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, mt = 1 - t;
      const b0 = mt * mt * mt, b1 = 3 * mt * mt * t, b2 = 3 * mt * t * t, b3 = t * t * t;
      out.push([
        b0*p0[0] + b1*p1[0] + b2*p2[0] + b3*p3[0],
        b0*p0[1] + b1*p1[1] + b2*p2[1] + b3*p3[1],
        b0*p0[2] + b1*p1[2] + b2*p2[2] + b3*p3[2]
      ]);
    }
    return out;
  }

  /* ------------------------------------------------------------------------
     4. Sculptural 3D Compression Vest Geometry + Full Hardware Digital Twin
     ------------------------------------------------------------------------ */
  // Anatomical 3D torso surface function at (theta, y) + thickness offset `shellOff`
  // theta = 0 -> Front (+Z), theta = pi/2 -> Right (+X), theta = pi -> Back (-Z)
  function torsoPoint(theta, y, shellOff = 0) {
    const sinT = Math.sin(theta), cosT = Math.cos(theta);
    // Ribcage flare from cropped hem (y = -0.84) up to chest (y = -0.06), gently tapering above
    const hNorm = (y + 0.84) / 1.90; // 0 at hem, ~1 at shoulder crown
    const chestFlare = Math.sin(Math.min(1, Math.max(0, hNorm * 1.45)) * Math.PI * 0.52);
    let rx = 0.84 + 0.17 * chestFlare - Math.max(0, y - 0.15) * 0.11;
    let rz = 0.45 + 0.08 * chestFlare - Math.max(0, y - 0.20) * 0.16;

    // Subtle pectoral fullness on front chest & sternum valley
    if (cosT > 0) {
      const pecY = Math.exp(-Math.pow((y - 0.06) / 0.36, 2));
      const pecX = Math.pow(Math.sin(theta * 2), 2) * 0.048 * pecY;
      const sternum = -Math.pow(cosT, 8) * 0.022 * pecY;
      rz += pecX + sternum;
    } else {
      // Subtle spine groove on back
      const spine = -Math.pow(-cosT, 10) * 0.024 * Math.exp(-Math.pow((y - 0.1) / 0.55, 2));
      rz += spine;
    }

    // Super-ellipse softening (squaring torso corners slightly like a real ribcage)
    const sq = 1 + 0.045 * Math.cos(theta * 4);
    const x = (rx * sq + shellOff) * sinT;
    const z = (rz * sq + shellOff) * cosT;
    return [x, y, z];
  }

  // Surface tangent basis on torso at (theta, y, offsetZ) so hardware sits flush on curved chest!
  function torsoBasis(theta, y, lift = 0) {
    const p = torsoPoint(theta, y, lift);
    const px = torsoPoint(theta + 0.03, y, lift);
    const py = torsoPoint(theta, y + 0.03, lift);
    const rRaw = V3.norm(V3.sub(px, p));
    const uRaw = V3.norm(V3.sub(py, p));
    const f = V3.norm(V3.cross(rRaw, uRaw));
    const r = V3.norm(V3.cross(uRaw, f));
    const u = V3.norm(V3.cross(f, r));
    return { o: p, r, u, f };
  }

  function buildFullVestScene() {
    const mb = new MeshBuilder();
    const WALL = 0.028; // 3D fabric wall thickness

    // Helper: emit a watertight double-sided (outer + inner) parametric fabric patch grid
    // evalFn(u, v, shellOff) -> [x, y, z]
    function addFabricPatch(nu, nv, evalFn, wrapU = false) {
      for (let side = 0; side < 2; side++) {
        const off = side === 0 ? 0 : -WALL;
        const flip = side === 1;
        const grid = [];

        for (let j = 0; j <= nv; j++) {
          const v = j / nv;
          const row = [];
          for (let i = 0; i <= nu; i++) {
            const u = i / nu;
            const p = evalFn(u, v, off);
            const pu = evalFn(Math.min(1, u + 0.015), v, off);
            const pv = evalFn(u, Math.min(1, v + 0.015), off);
            const du = u >= 0.985 ? V3.sub(p, evalFn(u - 0.015, v, off)) : V3.sub(pu, p);
            const dv = v >= 0.985 ? V3.sub(p, evalFn(u, v - 0.015, off)) : V3.sub(pv, p);
            let n = V3.norm(V3.cross(du, dv));
            if (flip) n = V3.scale(n, -1);

            const texU = 0.03 + ((u * 2.2) % 0.42);
            const texV = 0.03 + ((v * 2.2) % 0.42);
            row.push(mb.pushVert(p, n, texU, texV, 0, 0));
          }
          grid.push(row);
        }

        for (let j = 0; j < nv; j++) {
          for (let i = 0; i < nu; i++) {
            const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i];
            if (!flip) mb.pushQuad(a, b, c, d);
            else mb.pushQuad(a, d, c, b);
          }
        }
      }
    }

    // --- 1A. Lower Closed 360° Compression Torso Band (y in [-0.84, -0.10]) ---
    const Y_HEM = -0.84, Y_ARM = -0.10;
    addFabricPatch(88, 22, (u, v, off) => {
      const theta = u * Math.PI * 2;
      const y = Y_HEM + (Y_ARM - Y_HEM) * v;
      // Subtle curved cropped hem dip in front
      const hemCurve = (1 - v) * 0.045 * Math.cos(theta);
      return torsoPoint(theta, y - hemCurve, off);
    }, true);

    // --- 1B. Front Upper Chest Bib (y in [-0.10, +0.36], curving smoothly inward along armholes!) ---
    const Y_FRONT_NECK = 0.36;
    const frontHalfTheta = (v) => {
      // At v=0 (y=-0.10 underarm): spans theta in [-pi/2, +pi/2]; narrows smoothly for deep athletic armholes!
      const ease = Math.sin(v * Math.PI * 0.5);
      return (Math.PI * 0.5) * (1 - 0.34 * ease);
    };
    addFabricPatch(48, 18, (u, v, off) => {
      const maxT = frontHalfTheta(v);
      const theta = (u * 2 - 1) * maxT;
      const y = Y_ARM + (Y_FRONT_NECK - Y_ARM) * v;
      return torsoPoint(theta, y, off);
    });

    // --- 1C. Back Upper Panel (y in [-0.10, +0.46], athletic scoop back) ---
    const Y_BACK_NECK = 0.46;
    const backHalfTheta = (v) => {
      const ease = Math.sin(v * Math.PI * 0.5);
      return (Math.PI * 0.5) * (1 - 0.36 * ease);
    };
    addFabricPatch(48, 18, (u, v, off) => {
      const maxT = backHalfTheta(v);
      const theta = Math.PI - (u * 2 - 1) * maxT; // oriented so du x dv faces outward!
      const y = Y_ARM + (Y_BACK_NECK - Y_ARM) * v;
      return torsoPoint(theta, y, off);
    });

    // --- 1D. Continuous Left & Right Over-the-Shoulder Straps (Front -> Crown -> Back!) ---
    // Wide athletic straps matching photo_2026-12-27_00-14-10.jpg!
    function strapEval(sign, u, v, off) {
      // v = 0 starts cleanly at Front Bib top (Y_FRONT_NECK = 0.36)
      // v = 0.52 crests smoothly over the 3D shoulder top (y = 1.04, z = 0)
      // v = 1.0 lands cleanly on Back Panel top (Y_BACK_NECK = 0.46)
      const frontOuter = frontHalfTheta(1); // ~0.33 * pi (~1.036 rad)
      const frontInner = 0.47;              // Wide square-U neckline inner corner!
      const backOuter = backHalfTheta(1);
      const backInner = 0.46;

      // Interpolate inner & outer strap edges smoothly from front to back
      const tInner = frontInner + (backInner - frontInner) * v;
      const tOuter = frontOuter + (backOuter - frontOuter) * v;
      const latTheta = tInner + (tOuter - tInner) * u; // lateral width across strap

      // Longitudinal arch over the top of the shoulder:
      // Front face (z > 0) -> Top shoulder crown (z = 0, y = 1.04) -> Back face (z < 0)
      const pFront = torsoPoint(sign * latTheta, Y_FRONT_NECK, 0);
      const pBack  = torsoPoint(sign * (Math.PI - latTheta), Y_BACK_NECK, 0);
      const crownX = sign * (0.46 + 0.25 * u);
      const crownY = 1.05 - 0.04 * u; // natural slope from neck down to deltoid

      // Smooth 4-point cubic arch over the shoulder
      const pts = sampleBezier(
        pFront,
        [pFront[0] * 0.96, 0.92, pFront[2] * 0.82],
        [pBack[0] * 0.96,  0.95, pBack[2] * 0.82],
        pBack,
        1
      );
      // Direct cubic evaluation at v:
      const mt = 1 - v;
      const c1 = [crownX * 1.02, crownY, pFront[2] * 0.65];
      const c2 = [crownX * 1.02, crownY, pBack[2] * 0.65];
      const b0 = mt*mt*mt, b1 = 3*mt*mt*v, b2 = 3*mt*v*v, b3 = v*v*v;
      const bx = b0*pFront[0] + b1*c1[0] + b2*c2[0] + b3*pBack[0];
      const by = b0*pFront[1] + b1*c1[1] + b2*c2[1] + b3*pBack[1];
      const bz = b0*pFront[2] + b1*c1[2] + b2*c2[2] + b3*pBack[2];

      // Outward normal direction along arch (radial from shoulder center [crownX*0.8, 0.45, 0])
      const radDir = V3.norm([bx - crownX * 0.7, by - 0.36, bz]);
      const finalOff = sign < 0 ? off : off;
      return V3.add([bx, by, bz], V3.scale(radDir, finalOff));
    }

    // Right strap (sign = +1; flip u so du x dv faces outward)
    addFabricPatch(12, 30, (u, v, off) => strapEval(1, u, v, off));
    // Left strap (sign = -1; reverse u so du x dv faces outward!)
    addFabricPatch(12, 30, (u, v, off) => strapEval(-1, 1 - u, v, off));

    // --- 1E. Tailored 3D Stitched Binding Piping Around Hem, Neckline & Armholes ---
    const PIPE_R = 0.019;
    // Bottom Cropped Hem Binding Ring
    {
      const hemPts = [];
      for (let i = 0; i <= 72; i++) {
        const th = (i / 72) * Math.PI * 2;
        hemPts.push(torsoPoint(th, Y_HEM - 0.045 * Math.cos(th), -WALL * 0.45));
      }
      mb.addTube(hemPts, PIPE_R, 8, UV.fabric, 0, 0, true);
    }
    // Neckline Binding Loop (Front Square-U -> Right Inner Strap -> Back Scoop -> Left Inner Strap)
    {
      const neckPts = [];
      const fIn = 0.47, bIn = 0.46;
      for (let i = 0; i <= 20; i++) neckPts.push(torsoPoint(-fIn + (2 * fIn * i) / 20, Y_FRONT_NECK, -WALL * 0.4));
      for (let i = 1; i <= 22; i++) neckPts.push(strapEval(1, 0, i / 22, -WALL * 0.4));
      for (let i = 1; i <= 20; i++) neckPts.push(torsoPoint(Math.PI - bIn + (2 * bIn * i) / 20, Y_BACK_NECK, -WALL * 0.4));
      for (let i = 21; i >= 0; i--) neckPts.push(strapEval(-1, 0, i / 22, -WALL * 0.4));
      mb.addTube(neckPts, PIPE_R, 8, UV.fabric, 0, 0, true);
    }
    // Right & Left Armhole Binding Loops
    for (const sign of [1, -1]) {
      const armPts = [];
      for (let i = 0; i <= 16; i++) {
        const v = i / 16;
        armPts.push(torsoPoint(sign * frontHalfTheta(v), Y_ARM + (Y_FRONT_NECK - Y_ARM) * v, -WALL * 0.4));
      }
      for (let i = 1; i <= 20; i++) armPts.push(strapEval(sign, 1, i / 20, -WALL * 0.4));
      for (let i = 15; i >= 0; i--) {
        const v = i / 16;
        armPts.push(torsoPoint(sign * (Math.PI - backHalfTheta(v)), Y_ARM + (Y_BACK_NECK - Y_ARM) * v, -WALL * 0.4));
      }
      // Underarm curve from back (-Z) to front (+Z)
      const tBack = sign * (Math.PI - backHalfTheta(0));
      const tFront = sign * frontHalfTheta(0);
      for (let i = 1; i <= 12; i++) {
        const f = i / 13;
        armPts.push(torsoPoint(tBack + (tFront - tBack) * f, Y_ARM, -WALL * 0.4));
      }
      armPts.push(armPts[0]);
      mb.addTube(armPts, PIPE_R, 8, UV.fabric, 0, 0, true);
    }

    /* ----------------------------------------------------------------------
       2. HARDWARE ASSEMBLY A: Half-Size Breadboard + Raspberry Pi Pico 2 W
          (partId = 2 · Mounted on lower-right-center sternum)
       ---------------------------------------------------------------------- */
    const bbBasis = torsoBasis(0.21, -0.34, 0.030);
    mb.addOrientedBox(bbBasis, 0.36, 0.58, 0.056, UV.breadboard, UV.cableWhite, 2, 1);

    // Green Raspberry Pi Pico 2 W seated on top of Breadboard
    const picoBasis = {
      o: V3.add(bbBasis.o, V3.scale(bbBasis.f, 0.042)),
      r: bbBasis.r, u: bbBasis.u, f: bbBasis.f
    };
    mb.addOrientedBox(picoBasis, 0.145, 0.42, 0.022, UV.pico, UV.wireGreen, 2, 1);

    // 3D Brushed-Silver Wi-Fi / BLE RF Shield on upper Pico 2 W
    const rfBasis = {
      o: V3.add(V3.add(picoBasis.o, V3.scale(picoBasis.u, 0.11)), V3.scale(picoBasis.f, 0.018)),
      r: picoBasis.r, u: picoBasis.u, f: picoBasis.f
    };
    mb.addOrientedBox(rfBasis, 0.092, 0.105, 0.020, UV.silver, UV.silver, 2, 2);

    // 3D Matte-Black RP2350 Microcontroller Die
    const chipBasis = {
      o: V3.add(V3.add(picoBasis.o, V3.scale(picoBasis.u, -0.01)), V3.scale(picoBasis.f, 0.015)),
      r: picoBasis.r, u: picoBasis.u, f: picoBasis.f
    };
    mb.addOrientedBox(chipBasis, 0.058, 0.058, 0.012, UV.darkPlastic, UV.darkPlastic, 2, 1);

    // 3D Glowing Green Status LED & Metallic Micro-USB Connector
    const ledBasis = {
      o: V3.add(V3.add(picoBasis.o, V3.scale(picoBasis.u, -0.14)), V3.add(V3.scale(picoBasis.r, -0.036), V3.scale(picoBasis.f, 0.016))),
      r: picoBasis.r, u: picoBasis.u, f: picoBasis.f
    };
    mb.addOrientedCylinder(ledBasis, 0.011, 0.012, 10, UV.ledGlow, UV.ledGlow, 2, 3);

    const usbPortBasis = {
      o: V3.add(V3.add(picoBasis.o, V3.scale(picoBasis.u, -0.195)), V3.scale(picoBasis.f, 0.018)),
      r: picoBasis.r, u: picoBasis.u, f: picoBasis.f
    };
    mb.addOrientedBox(usbPortBasis, 0.056, 0.038, 0.022, UV.silver, UV.silver, 2, 2);

    // Helper to convert Breadboard-local (lx, ly, lz) -> World 3D
    const bbPt = (lx, ly, lz) => [
      bbBasis.o[0] + bbBasis.r[0]*lx + bbBasis.u[0]*ly + bbBasis.f[0]*lz,
      bbBasis.o[1] + bbBasis.r[1]*lx + bbBasis.u[1]*ly + bbBasis.f[1]*lz,
      bbBasis.o[2] + bbBasis.r[2]*lx + bbBasis.u[2]*ly + bbBasis.f[2]*lz
    ];

    // Authentic 3D Arching Breadboard Jumper Wires (Blue, Green, Orange — matching photo!)
    mb.addTube(
      sampleBezier(bbPt(0.08, 0.16, 0.03), bbPt(0.18, 0.08, 0.095), bbPt(0.18, -0.22, 0.095), bbPt(-0.08, -0.24, 0.03), 18),
      0.0085, 7, UV.wireBlue, 2, 1
    );
    mb.addTube(
      sampleBezier(bbPt(0.08, 0.09, 0.03), bbPt(0.14, 0.0, 0.075), bbPt(0.14, -0.14, 0.075), bbPt(0.08, -0.18, 0.03), 14),
      0.0075, 7, UV.wireGreen, 2, 1
    );
    mb.addTube(
      sampleBezier(bbPt(0.08, -0.12, 0.03), bbPt(0.13, -0.16, 0.068), bbPt(0.11, -0.23, 0.068), bbPt(0.04, -0.25, 0.03), 12),
      0.0075, 7, UV.wireOrange, 2, 1
    );

    /* ----------------------------------------------------------------------
       3. HARDWARE ASSEMBLY B: Red AD8232 Single-Lead ECG Module + 3.5mm Plug
          (partId = 3 · Lower-left of Breadboard)
       ---------------------------------------------------------------------- */
    const adBasis = torsoBasis(-0.06, -0.52, 0.032);
    mb.addOrientedBox(adBasis, 0.19, 0.24, 0.024, UV.ad8232, UV.snapRed, 3, 1);

    // Central AD8232 Black QFN IC & Black 3.5mm Audio Jack Barrel
    const adIcBasis = {
      o: V3.add(V3.add(adBasis.o, V3.scale(adBasis.u, -0.02)), V3.scale(adBasis.f, 0.016)),
      r: adBasis.r, u: adBasis.u, f: adBasis.f
    };
    mb.addOrientedBox(adIcBasis, 0.048, 0.048, 0.012, UV.darkPlastic, UV.darkPlastic, 3, 1);

    const jackBasis = {
      o: V3.add(V3.add(adBasis.o, V3.scale(adBasis.r, -0.055)), V3.add(V3.scale(adBasis.u, 0.045), V3.scale(adBasis.f, 0.024))),
      r: adBasis.r, u: adBasis.u, f: adBasis.f
    };
    mb.addOrientedBox(jackBasis, 0.075, 0.062, 0.034, UV.darkPlastic, UV.darkPlastic, 3, 1);

    // 3D Grey Right-Angle 3.5mm TRS Plug
    const plugSide = {
      o: V3.add(jackBasis.o, V3.scale(adBasis.r, -0.068)),
      r: adBasis.r, u: adBasis.u, f: adBasis.f
    };
    mb.addOrientedBox(plugSide, 0.058, 0.052, 0.044, UV.cableGrey, UV.cableGrey, 3, 1);
    const plugDrop = {
      o: V3.add(plugSide.o, V3.scale(adBasis.u, -0.075)),
      r: adBasis.r, u: adBasis.u, f: adBasis.f
    };
    mb.addOrientedBox(plugDrop, 0.044, 0.11, 0.040, UV.cableGrey, UV.cableGrey, 3, 1);

    // Interconnect jumpers between AD8232 right edge and Breadboard left rail
    for (let k = 0; k < 4; k++) {
      const pStart = V3.add(V3.add(adBasis.o, V3.scale(adBasis.r, 0.082)), V3.add(V3.scale(adBasis.u, 0.04 - k * 0.032), V3.scale(adBasis.f, 0.015)));
      const pEnd = bbPt(-0.11, -0.10 - k * 0.035, 0.03);
      const mid = V3.add(V3.lerp(pStart, pEnd, 0.5), V3.scale(bbBasis.f, 0.04));
      mb.addTube(sampleBezier(pStart, mid, mid, pEnd, 10), 0.006, 6, UV.gold, 3, 2);
    }

    /* ----------------------------------------------------------------------
       4. HARDWARE ASSEMBLY C: 3-Electrode Ag/AgCl Pads + 3D Looping Cables
          (partId = 1 · Upper-Right Clavicle Patch + 2 Inner Chest Patches!)
       ---------------------------------------------------------------------- */
    // 1. Clavicle Electrode Patch tucked cleanly behind upper-right neckline (exact photo match!)
    const el1Pos = torsoPoint(0.41, 0.43, -WALL - 0.026);
    const el1Basis = torsoBasis(0.41, 0.43, -WALL - 0.026);
    el1Basis.o = [el1Pos[0] + 0.015, 0.465, el1Pos[2] - 0.018];
    mb.addOrientedCylinder(el1Basis, 0.135, 0.016, 28, UV.electrode, UV.cableWhite, 1, 1);
    const snap1Basis = {
      o: V3.add(V3.add(el1Basis.o, V3.scale(el1Basis.r, 0.022)), V3.scale(el1Basis.f, 0.016)),
      r: el1Basis.r, u: el1Basis.u, f: el1Basis.f
    };
    mb.addOrientedCylinder(snap1Basis, 0.044, 0.022, 20, UV.snapRed, UV.snapRed, 1, 1);

    // 2. Inner Right-Arm (RA) & Right-Leg (RL) Patches mounted inside the 3D vest wall (visible when rotated!)
    const el2Basis = torsoBasis(-0.46, 0.24, -WALL - 0.012);
    mb.addOrientedCylinder(el2Basis, 0.115, 0.014, 22, UV.electrode, UV.cableWhite, 1, 1);
    mb.addOrientedCylinder(
      { o: V3.add(el2Basis.o, V3.scale(el2Basis.f, -0.016)), r: el2Basis.r, u: el2Basis.u, f: el2Basis.f },
      0.036, 0.020, 16, UV.snapYellow, UV.snapYellow, 1, 1
    );

    const el3Basis = torsoBasis(-0.52, -0.56, -WALL - 0.012);
    mb.addOrientedCylinder(el3Basis, 0.115, 0.014, 22, UV.electrode, UV.cableWhite, 1, 1);
    mb.addOrientedCylinder(
      { o: V3.add(el3Basis.o, V3.scale(el3Basis.f, -0.016)), r: el3Basis.r, u: el3Basis.u, f: el3Basis.f },
      0.036, 0.020, 16, UV.snapGreen, UV.snapGreen, 1, 1
    );

    // Three 3D Cylindrical Grey Shielded Electrode Leads looping below vest hem & up inside!
    const plugExit = V3.add(plugDrop.o, V3.scale(adBasis.u, -0.052));
    const splitterPos = [0.22, -0.96, 0.36];
    const splitBasis = {
      o: splitterPos,
      r: V3.norm([0.8, 0.5, 0.1]),
      u: V3.norm([-0.5, 0.8, 0.1]),
      f: [0, 0, 1]
    };
    mb.addOrientedBox(splitBasis, 0.065, 0.088, 0.036, UV.cableGrey, UV.cableGrey, 1, 1);

    // 3 cables dropping from plugExit -> looping gracefully below y=-0.84 -> splitter -> inside torso to patches!
    const loopTargets = [el1Basis.o, el2Basis.o, el3Basis.o];
    for (let c = 0; c < 3; c++) {
      const spread = (c - 1) * 0.016;
      const pA = [plugExit[0] + spread, plugExit[1], plugExit[2]];
      const dipY = -1.10 - c * 0.065;
      const seg1 = sampleBezier(
        pA,
        [pA[0] - 0.02, -0.96, pA[2] + 0.03],
        [0.08 + spread * 2, dipY, 0.44 - c * 0.02],
        [splitterPos[0] + spread * 0.7, splitterPos[1], splitterPos[2]],
        20
      );
      const tgt = loopTargets[c];
      const seg2 = sampleBezier(
        [splitterPos[0] + spread * 0.7, splitterPos[1], splitterPos[2]],
        [0.26 - c * 0.12, -0.94, 0.14],
        [tgt[0] * 0.75, (tgt[1] - 0.8) * 0.5, tgt[2] - 0.12],
        [tgt[0], tgt[1], tgt[2] - 0.02],
        18
      );
      mb.addTube(seg1.concat(seg2.slice(1)), 0.0115, 8, UV.cableGrey, 1, 1);
    }

    /* ----------------------------------------------------------------------
       5. HARDWARE ASSEMBLY D: Vest-Mounted 5V Isolated Power Bank + White USB
          (partId = 4 · Mounted cleanly on right flank beside Breadboard!)
       ---------------------------------------------------------------------- */
    const pbBasis = torsoBasis(0.68, -0.34, 0.044);
    mb.addOrientedBox(pbBasis, 0.25, 0.46, 0.078, UV.powerbank, UV.darkPlastic, 4, 1);

    // Two Woven Black Retention Straps holding the Power Bank securely to the vest
    for (const sy of [0.12, -0.12]) {
      const strapB = {
        o: V3.add(pbBasis.o, V3.scale(pbBasis.u, sy)),
        r: pbBasis.r, u: pbBasis.u, f: pbBasis.f
      };
      mb.addOrientedBox(strapB, 0.275, 0.046, 0.086, UV.fabric, UV.fabric, 4, 0);
    }

    // White Molded Micro-USB Plug seated into Pico 2 W + 3D Curved White USB Cable to Power Bank
    const usbPlugPico = {
      o: V3.add(usbPortBasis.o, V3.scale(picoBasis.u, -0.045)),
      r: picoBasis.r, u: picoBasis.u, f: picoBasis.f
    };
    mb.addOrientedBox(usbPlugPico, 0.048, 0.072, 0.032, UV.cableWhite, UV.cableWhite, 4, 1);

    const usbPlugBank = {
      o: V3.add(pbBasis.o, V3.scale(pbBasis.u, -0.255)),
      r: pbBasis.r, u: pbBasis.u, f: pbBasis.f
    };
    mb.addOrientedBox(usbPlugBank, 0.046, 0.056, 0.032, UV.cableWhite, UV.cableWhite, 4, 1);

    const usbStart = V3.add(usbPlugPico.o, V3.scale(picoBasis.u, -0.034));
    const usbEnd = V3.add(usbPlugBank.o, V3.scale(pbBasis.u, -0.026));
    mb.addTube(
      sampleBezier(
        usbStart,
        V3.add(usbStart, [0.02, -0.22, 0.05]),
        V3.add(usbEnd, [-0.04, -0.20, 0.06]),
        usbEnd,
        22
      ),
      0.0155, 9, UV.cableWhite, 4, 1
    );

    /* ----------------------------------------------------------------------
       6. HARDWARE ASSEMBLY E: NEO-6M GPS / GNSS Module + Ceramic Antenna
          (partId = 5 · Mounted on upper-left chest with UART wires to Pico)
       ---------------------------------------------------------------------- */
    const gpsBasis = torsoBasis(-0.42, 0.12, 0.028);
    mb.addOrientedBox(gpsBasis, 0.20, 0.23, 0.020, UV.gpsPcb, UV.wireBlue, 5, 1);

    const patchBasis = {
      o: V3.add(V3.add(gpsBasis.o, V3.scale(gpsBasis.u, -0.012)), V3.scale(gpsBasis.f, 0.022)),
      r: gpsBasis.r, u: gpsBasis.u, f: gpsBasis.f
    };
    mb.addOrientedBox(patchBasis, 0.135, 0.135, 0.026, UV.gpsPatch, UV.beige || UV.gpsPatch, 5, 1);

    // Thin 3D UART Serial Wires from GPS down to Pico 2 W GP0/GP1 (top-left of breadboard)
    const gpsWireOut = V3.add(gpsBasis.o, V3.scale(gpsBasis.u, -0.115));
    const picoUartIn = bbPt(-0.08, 0.21, 0.03);
    mb.addTube(
      sampleBezier(gpsWireOut, V3.add(gpsWireOut, [0.04, -0.12, 0.05]), V3.add(picoUartIn, [-0.12, 0.06, 0.05]), picoUartIn, 16),
      0.007, 6, UV.wireBlue, 5, 1
    );
    mb.addTube(
      sampleBezier(
        V3.add(gpsWireOut, [0.02, 0, 0]),
        V3.add(gpsWireOut, [0.06, -0.10, 0.06]),
        V3.add(picoUartIn, [-0.10, 0.04, 0.06]),
        bbPt(-0.08, 0.18, 0.03),
        16
      ),
      0.007, 6, UV.wireOrange, 5, 1
    );

    // 3D Anchor Points & Preferred Camera Angles for All 6 Interactive Components!
    const anchors = {
      electrodes: { pos: V3.add(snap1Basis.o, [0, 0.02, 0.04]), normal: el1Basis.f, yaw: -0.32, pitch: 0.08, partId: 1 },
      pico:       { pos: V3.add(picoBasis.o, V3.scale(picoBasis.f, 0.04)), normal: picoBasis.f, yaw: -0.22, pitch: 0.06, partId: 2 },
      ad8232:     { pos: V3.add(adBasis.o, V3.scale(adBasis.f, 0.04)), normal: adBasis.f, yaw: 0.10, pitch: 0.08, partId: 3 },
      powerbank:  { pos: V3.add(pbBasis.o, V3.scale(pbBasis.f, 0.05)), normal: pbBasis.f, yaw: -0.68, pitch: 0.06, partId: 4 },
      gps:        { pos: V3.add(patchBasis.o, V3.scale(gpsBasis.f, 0.04)), normal: gpsBasis.f, yaw: 0.44, pitch: 0.06, partId: 5 },
      vest:       { pos: torsoPoint(-0.55, -0.18, 0.03), normal: torsoBasis(-0.55, -0.18, 0).f, yaw: 0.36, pitch: 0.08, partId: 0 }
    };

    return {
      vertices: new Float32Array(mb.verts),
      indices: new Uint32Array(mb.indices),
      anchors
    };
  }

  /* ------------------------------------------------------------------------
     5. WebGL Renderer & Interactive 360° Orbit Controller
     ------------------------------------------------------------------------ */
  const VS_SRC = `
    attribute vec3 aPos;
    attribute vec3 aNorm;
    attribute vec2 aUV;
    attribute float aPartId;
    attribute float aMat;

    uniform mat4 uMVP;
    uniform mat4 uModel;

    varying vec3 vWorldPos;
    varying vec3 vNorm;
    varying vec2 vUV;
    varying float vPartId;
    varying float vMat;

    void main() {
      vec4 wp = uModel * vec4(aPos, 1.0);
      vWorldPos = wp.xyz;
      vNorm = mat3(uModel) * aNorm;
      vUV = aUV;
      vPartId = aPartId;
      vMat = aMat;
      gl_Position = uMVP * vec4(aPos, 1.0);
    }
  `;

  const FS_SRC = `
    precision highp float;

    varying vec3 vWorldPos;
    varying vec3 vNorm;
    varying vec2 vUV;
    varying float vPartId;
    varying float vMat;

    uniform sampler2D uTex;
    uniform vec3 uCamPos;
    uniform float uActivePart;
    uniform float uTime;

    void main() {
      vec3 N = normalize(vNorm);
      if (!gl_FrontFacing) N = -N;

      vec3 V = normalize(uCamPos - vWorldPos);
      vec4 tex = texture2D(uTex, vUV);
      vec3 base = tex.rgb;

      // Three-Point Architectural Studio Lighting
      vec3 L1 = normalize(vec3(-0.55, 0.78, 0.95)); // Warm Key Light
      vec3 L2 = normalize(vec3(0.85, 0.25, 0.55));  // Cool Fill Light
      vec3 L3 = normalize(vec3(0.15, 0.65, -0.95)); // Sculptural Back/Rim Light

      float diff1 = max(0.0, dot(N, L1));
      float diff2 = max(0.0, dot(N, L2));
      float diff3 = max(0.0, dot(N, L3));

      // Blinn-Phong Specular tailored by material class
      vec3 H1 = normalize(L1 + V);
      vec3 H2 = normalize(L2 + V);
      float shininess = vMat > 1.5 ? 68.0 : (vMat > 0.5 ? 30.0 : 14.0);
      float specStrength = vMat > 1.5 ? 0.55 : (vMat > 0.5 ? 0.22 : 0.045);
      float spec = pow(max(0.0, dot(N, H1)), shininess) * specStrength
                 + pow(max(0.0, dot(N, H2)), shininess * 0.7) * (specStrength * 0.4);

      // Subtle Fresnel rim sheen (velvety matte charcoal rim on fabric, crisp specular on hardware)
      float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.4);
      vec3 rimCol = vMat < 0.5
        ? vec3(0.16, 0.22, 0.24) * fresnel * 0.42
        : vec3(0.75, 0.88, 0.90) * fresnel * 0.18;

      // Contrast-preserving hemisphere ambient so matte-black stays deep obsidian-charcoal!
      vec3 amb = vMat < 0.5
        ? mix(vec3(0.14, 0.14, 0.15), vec3(0.24, 0.26, 0.28), N.y * 0.5 + 0.5)
        : mix(vec3(0.32, 0.31, 0.29), vec3(0.46, 0.48, 0.50), N.y * 0.5 + 0.5);

      vec3 color = base * (amb + diff1 * vec3(1.0, 0.98, 0.94) * 0.82 + diff2 * vec3(0.76, 0.86, 0.88) * 0.32 + diff3 * 0.18)
                 + vec3(1.0, 0.98, 0.95) * spec
                 + rimCol;

      // Emissive LED glow (vMat > 2.5)
      if (vMat > 2.5) {
        float pulse = 0.82 + 0.18 * sin(uTime * 4.0);
        color = base * (1.2 * pulse) + vec3(0.25, 0.9, 0.75) * 0.35;
      }

      // Interactive Component Highlight when a module is selected!
      if (uActivePart >= -0.5) {
        float isMatch = 1.0 - step(0.25, abs(vPartId - uActivePart));
        if (isMatch > 0.5) {
          float pulse = 0.5 + 0.5 * sin(uTime * 4.5);
          color += vec3(0.12, 0.52, 0.55) * (fresnel * (0.7 + 0.3 * pulse) + 0.08);
        } else if (vPartId > 0.5 || uActivePart > 0.5) {
          color *= 0.86;
        }
      }

      // Clean filmic contrast curve keeping deep matte blacks rich and hardware vibrant
      color = clamp(color, 0.0, 1.0);
      color = pow(color, vec3(0.92));
      gl_FragColor = vec4(color, 1.0);
    }
  `;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('Vest3D shader error:', gl.getShaderInfoLog(sh));
      return null;
    }
    return sh;
  }

  window.initVest3D = function (canvas, options = {}) {
    if (!canvas) return null;
    const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
    if (!gl) return null;

    // Enable 32-bit index buffer support (OES_element_index_uint — universally supported in WebGL1/2)
    const uintExt = gl.getExtension('OES_element_index_uint');

    const vs = compileShader(gl, gl.VERTEX_SHADER, VS_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FS_SRC);
    if (!vs || !fs) return null;

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('Vest3D link error:', gl.getProgramInfoLog(prog));
      return null;
    }

    const scene = buildFullVestScene();

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, scene.vertices, gl.STATIC_DRAW);

    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    const indexArray = uintExt ? scene.indices : new Uint16Array(scene.indices);
    const indexType = uintExt ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indexArray, gl.STATIC_DRAW);

    // Upload procedural atlas texture
    const atlas = buildAtlasCanvas();
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const loc = {
      aPos: gl.getAttribLocation(prog, 'aPos'),
      aNorm: gl.getAttribLocation(prog, 'aNorm'),
      aUV: gl.getAttribLocation(prog, 'aUV'),
      aPartId: gl.getAttribLocation(prog, 'aPartId'),
      aMat: gl.getAttribLocation(prog, 'aMat'),
      uMVP: gl.getUniformLocation(prog, 'uMVP'),
      uModel: gl.getUniformLocation(prog, 'uModel'),
      uTex: gl.getUniformLocation(prog, 'uTex'),
      uCamPos: gl.getUniformLocation(prog, 'uCamPos'),
      uActivePart: gl.getUniformLocation(prog, 'uActivePart'),
      uTime: gl.getUniformLocation(prog, 'uTime')
    };

    // Camera & 360° Orbit State
    let yaw = -0.22, pitch = 0.08;
    let targetYaw = -0.22, targetPitch = 0.08;
    let zoom = 1.0, targetZoom = 1.0;
    let scrollYawOffset = 0;
    let activePartId = -1;
    let isDragging = false;
    let dragMoved = 0;
    let lastX = 0, lastY = 0;
    let userInteractedAt = -99;
    let projectedAnchors = {};

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(300, Math.floor(rect.width * dpr));
      const h = Math.max(300, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    }

    // Pointer 360° Drag-to-Rotate + Direct 3D Mesh Click Hit-Test!
    canvas.addEventListener('pointerdown', (e) => {
      isDragging = true;
      dragMoved = 0;
      lastX = e.clientX;
      lastY = e.clientY;
      userInteractedAt = performance.now() * 0.001;
      canvas.setPointerCapture(e.pointerId);
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      dragMoved += Math.hypot(dx, dy);
      targetYaw += dx * 0.0105;
      targetPitch = Math.max(-0.62, Math.min(0.68, targetPitch + dy * 0.008));
      userInteractedAt = performance.now() * 0.001;
    });

    const endDrag = (e) => {
      if (!isDragging) return;
      isDragging = false;
      // If user clicked (< 6px drag) directly on a 3D hardware module, trigger component popup!
      if (dragMoved < 6 && options.onSelectComponent) {
        const rect = canvas.getBoundingClientRect();
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        let bestId = null, bestDist = 56;
        for (const [id, proj] of Object.entries(projectedAnchors)) {
          if (!proj || !proj.visible) continue;
          const d = Math.hypot(proj.x - cx, proj.y - cy);
          if (d < bestDist) {
            bestDist = d;
            bestId = id;
          }
        }
        if (bestId) {
          e.stopPropagation();
          options.onSelectComponent(bestId);
        }
      }
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', () => { isDragging = false; });

    return {
      anchors: scene.anchors,

      focusComponent(compId) {
        if (!compId || !scene.anchors[compId]) {
          activePartId = -1;
          targetZoom = 1.0;
          return;
        }
        const a = scene.anchors[compId];
        activePartId = a.partId;
        // Normalize current yaw so shortest rotation path is chosen!
        const twoPi = Math.PI * 2;
        const base = Math.round((targetYaw - a.yaw) / twoPi) * twoPi;
        targetYaw = a.yaw + base;
        targetPitch = a.pitch;
        targetZoom = 1.08;
        userInteractedAt = performance.now() * 0.001;
      },

      clearFocus() {
        activePartId = -1;
        targetZoom = 1.0;
      },

      rotateStep(deltaYaw) {
        targetYaw += deltaYaw;
        userInteractedAt = performance.now() * 0.001;
      },

      resetView() {
        targetYaw = -0.22;
        targetPitch = 0.08;
        targetZoom = 1.0;
        userInteractedAt = performance.now() * 0.001;
      },

      // Syncs 3D rotation with spatial scroll camera u!
      setScrollCameraOffset(offsetRad) {
        scrollYawOffset = offsetRad;
      },

      render(timeSec) {
        resize();
        const w = canvas.width, h = canvas.height;
        const cssW = canvas.clientWidth || w, cssH = canvas.clientHeight || h;

        // Gentle idle breathing orbit when untouched for > 3.5s and no popup open
        if (!isDragging && activePartId < 0 && timeSec - userInteractedAt > 3.5) {
          targetYaw = -0.20 + Math.sin(timeSec * 0.48) * 0.28;
          targetPitch = 0.08 + Math.cos(timeSec * 0.35) * 0.05;
        }

        yaw += (targetYaw - yaw) * 0.10;
        pitch += (targetPitch - pitch) * 0.10;
        zoom += (targetZoom - zoom) * 0.09;

        const effYaw = yaw + scrollYawOffset;
        const floatY = Math.sin(timeSec * 1.35) * 0.025;

        gl.viewport(0, 0, w, h);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.CULL_FACE); // Two-sided shader normals render hollow interior & straps cleanly!

        const camDist = 3.84 / zoom;
        const proj = M4.perspective(0.66, w / Math.max(1, h), 0.2, 20.0);
        let view = M4.identity();
        view = M4.translate(view, 0, 0.06, -camDist);

        let model = M4.identity();
        model = M4.translate(model, 0, floatY, 0);
        model = M4.rotateX(model, pitch);
        model = M4.rotateY(model, effYaw);

        const mv = M4.multiply(view, model);
        const mvp = M4.multiply(proj, mv);

        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);

        const STRIDE = 10 * 4;
        gl.enableVertexAttribArray(loc.aPos);
        gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, STRIDE, 0);
        gl.enableVertexAttribArray(loc.aNorm);
        gl.vertexAttribPointer(loc.aNorm, 3, gl.FLOAT, false, STRIDE, 12);
        gl.enableVertexAttribArray(loc.aUV);
        gl.vertexAttribPointer(loc.aUV, 2, gl.FLOAT, false, STRIDE, 24);
        gl.enableVertexAttribArray(loc.aPartId);
        gl.vertexAttribPointer(loc.aPartId, 1, gl.FLOAT, false, STRIDE, 32);
        gl.enableVertexAttribArray(loc.aMat);
        gl.vertexAttribPointer(loc.aMat, 1, gl.FLOAT, false, STRIDE, 36);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(loc.uTex, 0);
        gl.uniformMatrix4fv(loc.uMVP, false, mvp);
        gl.uniformMatrix4fv(loc.uModel, false, model);
        gl.uniform3f(loc.uCamPos, 0, 0.1, camDist);
        gl.uniform1f(loc.uActivePart, activePartId);
        gl.uniform1f(loc.uTime, timeSec);

        gl.drawElements(gl.TRIANGLES, indexArray.length, indexType, 0);

        // Project all 6 3D component anchors onto 2D CSS pixel coordinates for live hotspot tracking!
        const out = {};
        for (const [id, a] of Object.entries(scene.anchors)) {
          const p = M4.project(mvp, a.pos, cssW, cssH);
          const nz = M4.transformNormalZ(mv, a.normal);
          out[id] = p ? { x: p.x, y: p.y, front: nz > -0.18, visible: true } : { visible: false };
        }
        projectedAnchors = out;
        return out;
      }
    };
  };
})();
