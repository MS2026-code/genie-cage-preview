/* ==========================================================================
   GENIE CAGE — Hyperrealistic 3D Space Genie Lamp Portal & Smoke Reveal
   Pure Zero-Dependency WebGL PBR + All-Axis Quaternion Trackball
   + Genie Cage Engraved Brass Textures & Volumetric Smoke VFX
   ========================================================================== */
(function () {
  'use strict';

  // Skip portal immediately if requested via URL (?skip=1 or #picks)
  const params = new URLSearchParams(window.location.search);
  const startSkipped =
    params.get('skip') === '1' ||
    window.location.hash === '#picks' ||
    window.location.hash === '#ledger' ||
    window.location.hash === '#spec';

  const THEMES = {
    cosmic: {
      id: 'cosmic',
      mode: 0.0,
      label: 'Cosmic Brass',
      brassUrl: 'assets/lamp-brass-albedo.jpg',
      astroUrl: 'assets/lamp-astrolabe-band.jpg',
      envUrl: 'assets/cosmic-space-env.jpg',
      plumeUrl: 'assets/genie-smoke-plume.jpg',
      wispUrl: 'assets/genie-smoke-wisp.jpg',
      brassFallback: [186, 144, 68],
      astroFallback: [192, 152, 74],
      envFallback: [6, 14, 16],
      darkBodyBase: [0.03, 0.08, 0.075],
      darkBodyScale: [0.48, 0.68, 0.62],
      clearCol: [0.012, 0.024, 0.032],
      glowCore: '255, 224, 145',
      glowOuter: '45, 212, 168',
      shock1: '45, 212, 168',
      shock2: '229, 169, 60',
      veil0: '11, 44, 39',
      veil1: '7, 22, 22',
      veil2: '4, 11, 12',
      emberA: '245, 194, 88',
      emberB: '64, 232, 186',
      audioFreqs: [220, 329.63, 440, 659.25],
      audioBandStart: 160,
      audioBandPeak: 1150,
    },
    forge: {
      id: 'forge',
      mode: 1.0,
      label: 'Octagon Forge',
      brassUrl: 'assets/lamp-damascus-albedo.jpg',
      astroUrl: 'assets/lamp-damascus-albedo.jpg',
      envUrl: 'assets/arena-spotlight-env.jpg',
      plumeUrl: 'assets/smoke-crimson-ember.jpg',
      wispUrl: 'assets/smoke-crimson-ember.jpg',
      brassFallback: [36, 32, 34],
      astroFallback: [44, 36, 38],
      envFallback: [14, 8, 10],
      darkBodyBase: [0.07, 0.022, 0.024],
      darkBodyScale: [0.76, 0.26, 0.18],
      clearCol: [0.024, 0.014, 0.018],
      glowCore: '255, 196, 118',
      glowOuter: '244, 63, 94',
      shock1: '244, 63, 94',
      shock2: '255, 122, 41',
      veil0: '48, 11, 16',
      veil1: '22, 8, 11',
      veil2: '10, 5, 7',
      emberA: '255, 138, 43',
      emberB: '244, 63, 94',
      audioFreqs: [110, 164.81, 220, 293.66],
      audioBandStart: 95,
      audioBandPeak: 780,
    },
    lunar: {
      id: 'lunar',
      mode: 2.0,
      label: 'Lunar Marble',
      brassUrl: 'assets/lamp-marble-albedo.jpg',
      astroUrl: 'assets/lamp-marble-albedo.jpg',
      envUrl: 'assets/lunar-mist-env.jpg',
      plumeUrl: 'assets/smoke-sapphire-mist.jpg',
      wispUrl: 'assets/smoke-sapphire-mist.jpg',
      brassFallback: [228, 232, 238],
      astroFallback: [204, 214, 228],
      envFallback: [5, 11, 24],
      darkBodyBase: [0.03, 0.065, 0.12],
      darkBodyScale: [0.58, 0.74, 0.88],
      clearCol: [0.012, 0.024, 0.052],
      glowCore: '240, 249, 255',
      glowOuter: '56, 189, 248',
      shock1: '56, 189, 248',
      shock2: '226, 232, 240',
      veil0: '14, 38, 66',
      veil1: '8, 20, 38',
      veil2: '4, 10, 20',
      emberA: '226, 238, 255',
      emberB: '56, 189, 248',
      audioFreqs: [392, 587.33, 783.99, 1174.66],
      audioBandStart: 280,
      audioBandPeak: 1650,
    },
  };

  const reqTheme = (params.get('theme') || 'cosmic').toLowerCase();
  let currentThemeId = THEMES[reqTheme] ? reqTheme : 'cosmic';
  const lockThemeUi = params.get('lock') === '1';

  const portalEl = document.getElementById('lamp-portal');
  const glCanvas = document.getElementById('lamp-gl-canvas');
  const smokeCanvas = document.getElementById('lamp-smoke-canvas');
  const fallbackEl = document.getElementById('lamp-fallback');
  const skipBtn = document.getElementById('lamp-skip-btn');
  const ctaPill = document.getElementById('lamp-cta-pill');
  const resetBtn = document.getElementById('lamp-reset-btn');
  const soundBtn = document.getElementById('lamp-sound-btn');
  const replayBtn = document.getElementById('lamp-replay-btn');
  const themeSwitcherEl = document.getElementById('lamp-theme-switcher');
  const eventTagEl = document.getElementById('lamp-event-tag');
  const eventHeadlineEl = document.getElementById('lamp-event-headline');
  const fightSlateEl = document.getElementById('fight-slate');

  if (!portalEl || !glCanvas || !smokeCanvas) return;

  function formatLampEventDate(ev) {
    const rawDate = ev?.date ? String(ev.date).trim() : '';
    if (rawDate) {
      const normalized = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? `${rawDate}T12:00:00Z` : rawDate;
      const dt = new Date(normalized);
      if (!Number.isNaN(dt.getTime())) {
        return dt
          .toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            timeZone: 'America/New_York',
          })
          .toUpperCase();
      }
    }
    const rawRange = ev?.dateRange ? String(ev.dateRange).trim() : '';
    if (rawRange) {
      const match = rawRange.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2}\b/i);
      if (match) {
        const dayMatch = match[0].match(/\d{1,2}/);
        return `${match[1].slice(0, 3).toUpperCase()} ${dayMatch ? dayMatch[0] : ''}`.trim();
      }
      const head = rawRange.split('·')[0].replace(/,\s*\d{4}/, '').trim();
      if (head && !/^tba$/i.test(head)) return head.toUpperCase();
    }
    return '';
  }

  function hydrateLampEventHud() {
    const events = window.GENIE_CAGE_DATA?.events || [];
    if (!Array.isArray(events) || events.length === 0) return;

    const ev = events.find((e) => e && e.status !== 'completed') || events[0];
    if (!ev || typeof ev !== 'object') return;

    const shortTitle = String(ev.shortTitle || 'UFC').trim();
    const evName = String(ev.name || ev.label || shortTitle || 'UFC').trim();
    const datePart = formatLampEventDate(ev);
    const tagParts = [shortTitle.toUpperCase()];
    if (datePart) tagParts.push(datePart);
    if (ev.status === 'completed') tagParts.push('FINAL');

    if (eventTagEl) {
      eventTagEl.textContent = tagParts.join(' · ');
    }

    if (eventHeadlineEl) {
      const colonIdx = evName.indexOf(':');
      if (colonIdx > 0) {
        const prefix = evName.slice(0, colonIdx).trim();
        const matchup = evName.slice(colonIdx + 1).trim();
        if (prefix && matchup) {
          eventHeadlineEl.textContent = `${prefix} `;
          const strongEl = document.createElement('strong');
          strongEl.textContent = matchup;
          eventHeadlineEl.appendChild(strongEl);
        } else {
          eventHeadlineEl.textContent = evName;
        }
      } else {
        eventHeadlineEl.textContent = evName;
      }
    }

    document.title = `GENIE CAGE — ${evName}`;
    glCanvas.setAttribute(
      'aria-label',
      `Interactive 3D Genie Lamp — drag to rotate on all axes, double-click to reveal ${shortTitle} picks`
    );
    if (ctaPill) {
      ctaPill.setAttribute(
        'aria-label',
        `Double-click the lamp or click here to reveal ${shortTitle} picks`
      );
    }
    if (fightSlateEl) {
      fightSlateEl.setAttribute('aria-label', `${shortTitle} Fight Matchups`);
    }
  }

  hydrateLampEventHud();

  portalEl.setAttribute('data-lamp-theme', currentThemeId);
  if (themeSwitcherEl && lockThemeUi) {
    themeSwitcherEl.hidden = true;
  }

  // =========================================================================
  // 1. VECTOR, MATRIX & QUATERNION MATH (Zero External Dependencies)
  // =========================================================================
  const V3 = {
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ],
    len: (a) => Math.hypot(a[0], a[1], a[2]),
    norm: (a) => {
      const l = Math.hypot(a[0], a[1], a[2]) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    },
  };

  function quatNorm(q) {
    const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
    return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
  }

  function quatFromAxisAngle(axis, angle) {
    const n = V3.norm(axis);
    const half = angle * 0.5;
    const s = Math.sin(half);
    return [n[0] * s, n[1] * s, n[2] * s, Math.cos(half)];
  }

  function quatMul(a, b) {
    return [
      a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
      a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
      a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
      a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
    ];
  }

  function quatSlerp(a, b, t) {
    let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    let bx = b[0], by = b[1], bz = b[2], bw = b[3];
    if (dot < 0) {
      dot = -dot;
      bx = -bx; by = -by; bz = -bz; bw = -bw;
    }
    if (dot > 0.9995) {
      return quatNorm([
        a[0] + t * (bx - a[0]),
        a[1] + t * (by - a[1]),
        a[2] + t * (bz - a[2]),
        a[3] + t * (bw - a[3]),
      ]);
    }
    const theta0 = Math.acos(Math.min(1, Math.max(-1, dot)));
    const theta = theta0 * t;
    const sin0 = Math.sin(theta0);
    const s0 = Math.cos(theta) - (dot * Math.sin(theta)) / sin0;
    const s1 = Math.sin(theta) / sin0;
    return [
      s0 * a[0] + s1 * bx,
      s0 * a[1] + s1 * by,
      s0 * a[2] + s1 * bz,
      s0 * a[3] + s1 * bw,
    ];
  }

  function mat4FromQuat(q) {
    const [x, y, z, w] = q;
    const xx = x * x, yy = y * y, zz = z * z;
    const xy = x * y, xz = x * z, yz = y * z;
    const wx = w * x, wy = w * y, wz = w * z;
    return new Float32Array([
      1 - 2 * (yy + zz), 2 * (xy + wz),     2 * (xz - wy),     0,
      2 * (xy - wz),     1 - 2 * (xx + zz), 2 * (yz + wx),     0,
      2 * (xz + wy),     2 * (yz - wx),     1 - 2 * (xx + yy), 0,
      0,                 0,                 0,                 1,
    ]);
  }

  function mat4Mul(a, b) {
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
  }

  function mat4Perspective(fovRad, aspect, near, far) {
    const f = 1 / Math.tan(fovRad * 0.5);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0,
    ]);
  }

  function mat4Translate(x, y, z) {
    return new Float32Array([
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      x, y, z, 1,
    ]);
  }

  function mat4Scale(s) {
    return new Float32Array([
      s, 0, 0, 0,
      0, s, 0, 0,
      0, 0, s, 0,
      0, 0, 0, 1,
    ]);
  }

  function mat4TransformVec4(m, v) {
    return [
      m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12] * v[3],
      m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13] * v[3],
      m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14] * v[3],
      m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15] * v[3],
    ];
  }

  // Initial iconic 3/4 hero angle
  const DEFAULT_QUAT = quatNorm(
    quatMul(
      quatFromAxisAngle([0, 0, 1], -0.05),
      quatMul(
        quatFromAxisAngle([1, 0, 0], 0.16),
        quatFromAxisAngle([0, 1, 0], 0.24)
      )
    )
  );

  // =========================================================================
  // 2. HIGH-POLY SCULPTED 3D PERSIAN ASTROLABE GENIE LAMP GEOMETRY BUILDER
  // =========================================================================
  function createMeshBuilder() {
    const positions = [];
    const normals = [];
    const tangents = [];
    const uvs = [];
    const matIds = [];
    const aos = [];
    const indices = [];

    function addGrid(grid, uClosed, vClosed, matId, flipWinding) {
      const rows = grid.length;
      const cols = grid[0].length;
      const baseIndex = positions.length / 3;

      // Compute smooth analytic normals & tangents via finite differences on grid
      const gridNorms = Array.from({ length: rows }, () => new Array(cols));
      const gridTans = Array.from({ length: rows }, () => new Array(cols));

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const rPrev = r > 0 ? r - 1 : vClosed ? rows - 2 : 0;
          const rNext = r < rows - 1 ? r + 1 : vClosed ? 1 : rows - 1;
          const cPrev = c > 0 ? c - 1 : uClosed ? cols - 2 : 0;
          const cNext = c < cols - 1 ? c + 1 : uClosed ? 1 : cols - 1;

          const pU0 = grid[r][cPrev].p;
          const pU1 = grid[r][cNext].p;
          const pV0 = grid[rPrev][c].p;
          const pV1 = grid[rNext][c].p;

          let dU = V3.sub(pU1, pU0);
          let dV = V3.sub(pV1, pV0);

          // Handle polar degeneracy cleanly (top/bottom caps)
          if (V3.len(dU) < 1e-6) {
            const p = grid[r][c].p;
            dU = [1, 0, 0];
            if (Math.abs(p[1]) > 0.5) dV = [0, 0, p[1] > 0 ? -1 : 1];
          }
          if (V3.len(dV) < 1e-6) {
            dV = [0, 1, 0];
          }

          let n = V3.cross(dU, dV);
          if (flipWinding) n = V3.scale(n, -1);
          const nLen = V3.len(n);
          if (nLen < 1e-6) {
            const p = grid[r][c].p;
            n = [0, p[1] >= 0 ? 1 : -1, 0];
          } else {
            n = V3.scale(n, 1 / nLen);
          }

          const t = V3.norm(dU);
          gridNorms[r][c] = n;
          gridTans[r][c] = t;
        }
      }

      // Weld seam normals so u=0 and u=cols-1 match identically
      if (uClosed) {
        for (let r = 0; r < rows; r++) {
          const avg = V3.norm(V3.add(gridNorms[r][0], gridNorms[r][cols - 1]));
          gridNorms[r][0] = avg;
          gridNorms[r][cols - 1] = avg;
        }
      }

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cell = grid[r][c];
          positions.push(cell.p[0], cell.p[1], cell.p[2]);
          const n = cell.n || gridNorms[r][c];
          normals.push(n[0], n[1], n[2]);
          const t = gridTans[r][c];
          tangents.push(t[0], t[1], t[2]);
          uvs.push(cell.u, cell.v);
          matIds.push(cell.mat != null ? cell.mat : matId);
          aos.push(cell.ao != null ? cell.ao : 0.92);
        }
      }

      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const i00 = baseIndex + r * cols + c;
          const i10 = baseIndex + (r + 1) * cols + c;
          const i01 = baseIndex + r * cols + (c + 1);
          const i11 = baseIndex + (r + 1) * cols + (c + 1);
          if (flipWinding) {
            indices.push(i00, i10, i01, i01, i10, i11);
          } else {
            indices.push(i00, i01, i10, i01, i11, i10);
          }
        }
      }
    }

    function finalize() {
      const vCount = positions.length / 3;
      const interleaved = new Float32Array(vCount * 13);
      for (let i = 0; i < vCount; i++) {
        const o = i * 13;
        interleaved[o + 0] = positions[i * 3 + 0];
        interleaved[o + 1] = positions[i * 3 + 1];
        interleaved[o + 2] = positions[i * 3 + 2];
        interleaved[o + 3] = normals[i * 3 + 0];
        interleaved[o + 4] = normals[i * 3 + 1];
        interleaved[o + 5] = normals[i * 3 + 2];
        interleaved[o + 6] = tangents[i * 3 + 0];
        interleaved[o + 7] = tangents[i * 3 + 1];
        interleaved[o + 8] = tangents[i * 3 + 2];
        interleaved[o + 9] = uvs[i * 2 + 0];
        interleaved[o + 10] = uvs[i * 2 + 1];
        interleaved[o + 11] = matIds[i];
        interleaved[o + 12] = aos[i];
      }
      return {
        vertices: interleaved,
        indices: new Uint16Array(indices),
        indexCount: indices.length,
      };
    }

    return { addGrid, finalize };
  }

  function smoothstep(e0, e1, x) {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }

  function catmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return [0, 1, 2].map(
      (k) =>
        0.5 *
        (2 * p1[k] +
          (-p0[k] + p2[k]) * t +
          (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
          (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)
    );
  }

  function sampleSpline(pts, t) {
    const segs = pts.length - 1;
    const s = Math.max(0, Math.min(segs - 1e-5, t * segs));
    const idx = Math.floor(s);
    const localT = s - idx;
    const p0 = pts[Math.max(0, idx - 1)];
    const p1 = pts[idx];
    const p2 = pts[Math.min(pts.length - 1, idx + 1)];
    const p3 = pts[Math.min(pts.length - 1, idx + 2)];
    return catmullRom(p0, p1, p2, p3, localT);
  }

  // Build the Main Sculpted Genie Lamp (Pedestal + Fluted Belly + Astrolabe Shoulder + Lid + Finial + Hollow Spout + Scroll Handle)
  function buildGenieLampGeometry() {
    const mb = createMeshBuilder();

    // --- A. LATHE BODY: Underside Baseplate -> Pedestal -> Fluted Belly -> Astrolabe Shoulder -> Domed Lid -> Onion Finial ---
    const profile = [
      // Solid engraved underside baseplate (visible when flipped upside down!)
      { y: -0.82, r: 0.001, mat: 1, ao: 0.78, v: 0.00 },
      { y: -0.82, r: 0.22,  mat: 1, ao: 0.84, v: 0.14 },
      { y: -0.825, r: 0.41, mat: 1, ao: 0.88, v: 0.26 },
      { y: -0.82, r: 0.47,  mat: 0, ao: 0.86, v: 0.30 },
      // Flared Persian pedestal foot rim
      { y: -0.805, r: 0.495, mat: 0, ao: 0.96, v: 0.34 },
      { y: -0.78, r: 0.49,  mat: 0, ao: 0.98, v: 0.38 },
      { y: -0.755, r: 0.455, mat: 0, ao: 0.92, v: 0.42 },
      { y: -0.72, r: 0.43,  mat: 0, ao: 0.95, v: 0.48 },
      { y: -0.66, r: 0.35,  mat: 0, ao: 0.92, v: 0.58 },
      { y: -0.59, r: 0.255, mat: 0, ao: 0.86, v: 0.68 },
      // Hourglass stem & beaded waist collar
      { y: -0.51, r: 0.195, mat: 0, ao: 0.84, v: 0.78 },
      { y: -0.44, r: 0.190, mat: 0, ao: 0.76, v: 0.86 },
      { y: -0.405, r: 0.235, mat: 0, ao: 0.90, v: 0.91 },
      { y: -0.375, r: 0.245, mat: 0, ao: 0.88, v: 0.95 },
      { y: -0.355, r: 0.225, mat: 0, ao: 0.64, v: 0.98 },
      // Fluted bulbous Persian belly (fluting active from y = -0.33 to +0.06)
      { y: -0.33, r: 0.34,  mat: 0, ao: 0.72, v: 1.04, flute: 0.28 },
      { y: -0.29, r: 0.47,  mat: 0, ao: 0.82, v: 1.14, flute: 0.65 },
      { y: -0.23, r: 0.59,  mat: 0, ao: 0.88, v: 1.26, flute: 0.92 },
      { y: -0.15, r: 0.68,  mat: 0, ao: 0.94, v: 1.40, flute: 1.00 },
      { y: -0.06, r: 0.73,  mat: 0, ao: 0.98, v: 1.54, flute: 0.96 },
      { y:  0.02, r: 0.735, mat: 0, ao: 0.96, v: 1.66, flute: 0.62 },
      { y:  0.065, r: 0.715, mat: 0, ao: 0.76, v: 1.74, flute: 0.12 },
      // Equatorial raised molded brass belt ring
      { y:  0.085, r: 0.742, mat: 0, ao: 0.98, v: 1.78 },
      { y:  0.105, r: 0.732, mat: 0, ao: 0.96, v: 1.81 },
      { y:  0.120, r: 0.695, mat: 1, ao: 0.76, v: 0.06 },
      // Celestial Astrolabe engraved shoulder (uses astrolabe medallion texture mat=1)
      { y:  0.155, r: 0.645, mat: 1, ao: 0.94, v: 0.24 },
      { y:  0.205, r: 0.565, mat: 1, ao: 0.98, v: 0.48 },
      { y:  0.260, r: 0.475, mat: 1, ao: 0.98, v: 0.72 },
      { y:  0.315, r: 0.395, mat: 1, ao: 0.94, v: 0.92 },
      // Stepped collar ring under lid
      { y:  0.345, r: 0.365, mat: 0, ao: 0.74, v: 2.02 },
      { y:  0.368, r: 0.388, mat: 0, ao: 0.96, v: 2.07 },
      { y:  0.395, r: 0.382, mat: 0, ao: 0.95, v: 2.12 },
      { y:  0.415, r: 0.345, mat: 0, ao: 0.70, v: 2.16 },
      // Ribbed domed hinged lid
      { y:  0.440, r: 0.352, mat: 0, ao: 0.92, v: 2.22, lidRib: 0.35 },
      { y:  0.495, r: 0.320, mat: 0, ao: 0.96, v: 2.34, lidRib: 0.85 },
      { y:  0.555, r: 0.258, mat: 0, ao: 0.98, v: 2.46, lidRib: 1.00 },
      { y:  0.610, r: 0.178, mat: 0, ao: 0.96, v: 2.58, lidRib: 0.65 },
      { y:  0.650, r: 0.112, mat: 0, ao: 0.82, v: 2.66, lidRib: 0.15 },
      // Turned finial collar + sculpted onion spire finial
      { y:  0.675, r: 0.082, mat: 0, ao: 0.74, v: 2.72 },
      { y:  0.700, r: 0.108, mat: 0, ao: 0.95, v: 2.77 },
      { y:  0.722, r: 0.072, mat: 0, ao: 0.78, v: 2.82 },
      { y:  0.765, r: 0.104, mat: 0, ao: 0.98, v: 2.90, lidRib: 0.45 },
      { y:  0.820, r: 0.092, mat: 0, ao: 0.98, v: 3.00, lidRib: 0.35 },
      { y:  0.875, r: 0.052, mat: 0, ao: 0.95, v: 3.10 },
      { y:  0.915, r: 0.036, mat: 0, ao: 0.94, v: 3.16 },
      { y:  0.945, r: 0.044, mat: 4, ao: 1.00, v: 3.22 }, // Subtle glowing teal/amber finial bead
      { y:  0.975, r: 0.022, mat: 0, ao: 0.98, v: 3.28 },
      { y:  0.992, r: 0.001, mat: 0, ao: 0.98, v: 3.32 },
    ];

    const uSegs = 64;
    const bodyGrid = [];
    for (let r = 0; r < profile.length; r++) {
      const pt = profile[r];
      const row = [];
      for (let c = 0; c <= uSegs; c++) {
        const uFrac = c / uSegs;
        const theta = uFrac * Math.PI * 2;
        const ct = Math.cos(theta);
        const st = Math.sin(theta);

        let rad = pt.r;
        let ao = pt.ao;

        // Slight organic oval elongation along X (classic Persian lamp proportions)
        const ovalX = 1.08;
        const ovalZ = 0.95;

        // 16 sculpted scalloped flutes around the belly
        if (pt.flute) {
          const wave = 0.5 + 0.5 * Math.cos(16 * theta);
          const scallop = Math.pow(wave, 0.58);
          rad += 0.044 * pt.flute * scallop;
          ao *= 0.62 + 0.38 * scallop;
        }

        // Subtle 12-rib embossing on the dome lid & onion finial
        if (pt.lidRib) {
          const wave = 0.5 + 0.5 * Math.cos(12 * theta);
          rad += 0.011 * pt.lidRib * wave;
          ao *= 0.84 + 0.16 * wave;
        }

        const x = ct * rad * ovalX;
        const z = st * rad * ovalZ;

        // Clean UV mapping: Astrolabe band wraps 2.5x cleanly around shoulder
        const uTex = pt.mat === 1 ? uFrac * 2.5 : uFrac * 3.0;
        const vTex = pt.v;

        row.push({ p: [x, pt.y, z], u: uTex, v: vTex, mat: pt.mat, ao });
      }
      bodyGrid.push(row);
    }
    mb.addGrid(bodyGrid, true, false, 0, true);

    // --- B. SWEEPING ELONGATED UPTURNED SPOUT (Outer Brass + Thick Lip + Hollow Dark Throat) ---
    // Matches the dramatic upturned Persian beak in genie_lamp_hero (-X direction)
    const spoutSpine = [
      [-0.18, -0.06, 0.0],
      [-0.50, -0.04, 0.0],
      [-0.82,  0.04, 0.0],
      [-1.12,  0.17, 0.0],
      [-1.36,  0.31, 0.0],
      [-1.56,  0.42, 0.0],
    ];

    const spoutRings = 34;
    const spoutSegs = 40;
    const spoutOuter = [];

    // Sample stations along outer spout -> rounded pouring lip -> inner recessed dark throat
    const totalSpoutV = spoutRings + 10; // 34 outer + 4 lip roll + 6 inner hollow throat
    for (let i = 0; i <= totalSpoutV; i++) {
      let t, wallScale, mat, ao, lipRoll = 0;
      if (i <= spoutRings) {
        t = i / spoutRings;
        wallScale = 1.0;
        mat = 0;
        ao = 0.68 + 0.30 * smoothstep(0.08, 0.42, t);
      } else if (i <= spoutRings + 4) {
        const k = (i - spoutRings) / 4; // 0 -> 1 curling over the rounded rim
        t = 1.0 + Math.sin(k * Math.PI) * 0.024;
        wallScale = 1.0 - 0.24 * k;
        lipRoll = k;
        mat = k > 0.65 ? 3 : 0;
        ao = 0.96 - 0.38 * k;
      } else {
        const k = (i - (spoutRings + 4)) / 6; // receding down inside the hollow spout
        t = 1.0 - k * 0.42;
        wallScale = 0.76 * (1.0 - 0.18 * k);
        mat = 3; // dark recessed bronze interior
        ao = 0.46 * (1.0 - 0.55 * k);
      }

      const tc = Math.min(1, Math.max(0, t));
      const cPos = sampleSpline(spoutSpine, tc);
      const cAhead = sampleSpline(spoutSpine, Math.min(1, tc + 0.02));
      const cBehind = sampleSpline(spoutSpine, Math.max(0, tc - 0.02));
      const tangent = V3.norm(V3.sub(cAhead, cBehind));
      const side = [0, 0, 1];
      // tangent (~ -X) x side (+Z) = +Y up, giving true outward normals (dU x dV) on outer shell
      const up = V3.norm(V3.cross(tangent, side));

      // Taper cross-section smoothly from wide belly root to elegant flared almond pouring lip
      const taper = 1 - tc;
      let rx = (0.095 + 0.295 * Math.pow(taper, 1.45)) * wallScale;
      let ry = (0.082 + 0.245 * Math.pow(taper, 1.38)) * wallScale;

      // Subtle flare right at the pouring lip tip
      const tipFlare = smoothstep(0.76, 1.0, tc);
      rx *= 1.0 + 0.15 * tipFlare;
      ry *= 1.0 + 0.10 * tipFlare;

      // Slight axial offset for rounded lip roll
      const tipShift = lipRoll > 0 ? Math.sin(lipRoll * Math.PI) * 0.022 : 0;

      const row = [];
      for (let j = 0; j <= spoutSegs; j++) {
        const phi = (j / spoutSegs) * Math.PI * 2;
        const cp = Math.cos(phi); // Z direction (width)
        const sp = Math.sin(phi); // +Y Up / -Y Down in cross-section

        // Classic Persian pinched pouring beak: top scoops gently, bottom extends forward into a graceful beak
        const beakExt = tipFlare * (0.10 * Math.max(0, -sp) - 0.035 * Math.max(0, sp));
        const scoop = tipFlare * 0.028 * Math.max(0, sp) * (1 - cp * cp);

        // Subtle longitudinal fluting on spout belly
        const ridge = (1 - tipFlare) * 0.008 * Math.cos(8 * phi);

        const localSide = (rx + ridge) * cp;
        const localUp = (ry + ridge) * sp - scoop;

        const p = [
          cPos[0] + side[0] * localSide + up[0] * localUp + tangent[0] * (beakExt + tipShift),
          cPos[1] + side[1] * localSide + up[1] * localUp + tangent[1] * (beakExt + tipShift),
          cPos[2] + side[2] * localSide + up[2] * localUp + tangent[2] * (beakExt + tipShift),
        ];

        row.push({
          p,
          u: (j / spoutSegs) * 2.0,
          v: tc * 2.2,
          mat,
          ao,
        });
      }
      spoutOuter.push(row);
    }
    mb.addGrid(spoutOuter, true, false, 0, false);

    // --- C. LUMINOUS GENIE FIRE CORE INSIDE SPOUT THROAT (matId = 4) ---
    const coreCenter = [-1.45, 0.365, 0.0];
    const coreGrid = [];
    const cRows = 12, cCols = 18;
    for (let r = 0; r <= cRows; r++) {
      const v = r / cRows;
      const lat = (v - 0.5) * Math.PI;
      const row = [];
      for (let c = 0; c <= cCols; c++) {
        const u = c / cCols;
        const lon = u * Math.PI * 2;
        const x = coreCenter[0] + Math.cos(lat) * Math.cos(lon) * 0.095;
        const y = coreCenter[1] + Math.sin(lat) * 0.068;
        const z = coreCenter[2] + Math.cos(lat) * Math.sin(lon) * 0.072;
        row.push({ p: [x, y, z], u, v, mat: 4, ao: 1.0 });
      }
      coreGrid.push(row);
    }
    mb.addGrid(coreGrid, true, false, 4, true);

    // --- D. SWEEPING DOUBLE-SCROLL PERSIAN S-CURVE HANDLE (+X side) ---
    function addSweptTube(spine, radiusFn, segsAlong, segsAround, ridgeAmp, matId) {
      const grid = [];
      for (let i = 0; i <= segsAlong; i++) {
        const t = i / segsAlong;
        const pos = sampleSpline(spine, t);
        const ahead = sampleSpline(spine, Math.min(1, t + 0.015));
        const behind = sampleSpline(spine, Math.max(0, t - 0.015));
        const tan = V3.norm(V3.sub(ahead, behind));
        const binorm = [0, 0, 1];
        const norm = V3.norm(V3.cross(binorm, tan));

        const rads = radiusFn(t);
        const rx = rads[0]; // in-plane thickness
        const rz = rads[1]; // lateral width
        const ao = 0.74 + 0.24 * Math.sin(t * Math.PI);

        const row = [];
        for (let j = 0; j <= segsAround; j++) {
          const phi = (j / segsAround) * Math.PI * 2;
          const cp = Math.cos(phi);
          const sp = Math.sin(phi);
          const ridge = ridgeAmp * Math.cos(4 * phi);
          const p = [
            pos[0] + norm[0] * (rx + ridge) * cp + binorm[0] * (rz + ridge * 0.6) * sp,
            pos[1] + norm[1] * (rx + ridge) * cp + binorm[1] * (rz + ridge * 0.6) * sp,
            pos[2] + norm[2] * (rx + ridge) * cp + binorm[2] * (rz + ridge * 0.6) * sp,
          ];
          row.push({ p, u: j / segsAround, v: t * 3.2, mat: matId, ao });
        }
        grid.push(row);
      }
      mb.addGrid(grid, true, false, matId, false);
    }

    // Main sweeping S-handle loop
    const handleMain = [
      [0.54,  0.14, 0.0],
      [0.78,  0.34, 0.0],
      [1.06,  0.48, 0.0],
      [1.33,  0.36, 0.0],
      [1.37,  0.08, 0.0],
      [1.20, -0.14, 0.0],
      [0.88, -0.20, 0.0],
      [0.55, -0.22, 0.0],
    ];
    addSweptTube(
      handleMain,
      (t) => {
        const swell = 0.048 + 0.022 * Math.sin(t * Math.PI);
        const ends = 1 + 0.25 * Math.pow(Math.abs(t - 0.5) * 2, 3);
        return [swell * ends, swell * 0.72 * ends];
      },
      56,
      20,
      0.006,
      0
    );

    // Sculpted top thumb-rest flame/leaf spur (matches genie_lamp_hero)
    const handleSpur = [
      [0.98, 0.45, 0.0],
      [1.10, 0.56, 0.0],
      [1.24, 0.54, 0.0],
      [1.31, 0.46, 0.0],
    ];
    addSweptTube(
      handleSpur,
      (t) => {
        const s = 0.042 * (1 - 0.78 * t);
        return [s, s * 0.65];
      },
      20,
      14,
      0.003,
      0
    );

    // Upper inner decorative scroll volute
    const voluteTop = [
      [0.64, 0.20, 0.0],
      [0.77, 0.16, 0.0],
      [0.85, 0.06, 0.0],
      [0.79, -0.02, 0.0],
      [0.72, 0.02, 0.0],
    ];
    addSweptTube(
      voluteTop,
      (t) => {
        const s = 0.036 * (1 - 0.65 * t);
        return [s, s * 0.7];
      },
      24,
      14,
      0.002,
      0
    );

    // Lower decorative scroll tail curl
    const voluteBot = [
      [0.68, -0.20, 0.0],
      [0.76, -0.30, 0.0],
      [0.72, -0.39, 0.0],
      [0.64, -0.38, 0.0],
      [0.63, -0.33, 0.0],
    ];
    addSweptTube(
      voluteBot,
      (t) => {
        const s = 0.032 * (1 - 0.62 * t);
        return [s, s * 0.7];
      },
      22,
      14,
      0.002,
      0
    );

    return mb.finalize();
  }

  // Build Orbiting Engraved Brass Astrolabe Gimbal Ring (separate draw call for independent cosmic drift)
  function buildAstrolabeRingGeometry(radius, bandWidth, thickness, addCardinalStuds) {
    const mb = createMeshBuilder();
    const uSegs = 128;
    const hw = bandWidth * 0.5;
    const ht = thickness * 0.5;

    // Beveled rectangular brass ribbon cross-section (10 profile points around ring)
    const cross = [
      [radius + ht, -hw * 0.82, 0.02, 0.96],
      [radius + ht,  hw * 0.82, 0.10, 0.98],
      [radius + ht * 0.55, hw, 0.12, 0.92],
      [radius - ht * 0.55, hw, 0.12, 0.88],
      [radius - ht,  hw * 0.82, 0.10, 0.82],
      [radius - ht, -hw * 0.82, 0.02, 0.80],
      [radius - ht * 0.55, -hw, 0.00, 0.86],
      [radius + ht * 0.55, -hw, 0.00, 0.90],
      [radius + ht, -hw * 0.82, 0.02, 0.96],
    ];

    const grid = [];
    for (let r = 0; r < cross.length; r++) {
      const [rad, yOff, vCoord, ao] = cross[r];
      const row = [];
      for (let c = 0; c <= uSegs; c++) {
        const uFrac = c / uSegs;
        const th = uFrac * Math.PI * 2;
        row.push({
          p: [Math.cos(th) * rad, yOff, Math.sin(th) * rad],
          u: uFrac * 4.0,
          v: vCoord, // maps directly onto the crisp degree-tick ruler strip at top of lamp-astrolabe-band.jpg!
          mat: 2,
          ao,
        });
      }
      grid.push(row);
    }
    mb.addGrid(grid, true, true, 2, true);

    // Optional 4 cardinal astrolabe brass diamond studs
    if (addCardinalStuds) {
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2;
        const cx = Math.cos(a) * radius;
        const cz = Math.sin(a) * radius;
        const studGrid = [];
        const sr = 0.036;
        for (let r = 0; r <= 6; r++) {
          const lat = (r / 6 - 0.5) * Math.PI;
          const row = [];
          for (let c = 0; c <= 8; c++) {
            const lon = (c / 8) * Math.PI * 2;
            row.push({
              p: [
                cx + Math.cos(lat) * Math.cos(lon) * sr,
                Math.sin(lat) * sr * 1.15,
                cz + Math.cos(lat) * Math.sin(lon) * sr,
              ],
              u: c / 8,
              v: r / 6,
              mat: k % 2 === 0 ? 4 : 0,
              ao: 1.0,
            });
          }
          studGrid.push(row);
        }
        mb.addGrid(studGrid, true, false, 0, true);
      }
    }

    return mb.finalize();
  }

  // =========================================================================
  // 3. WEBGL PBR SHADERS (Cook-Torrance GGX + Sobel Engraved Bump + Cosmic IBL)
  // =========================================================================
  const LAMP_VS = `
    precision highp float;
    attribute vec3 aPos;
    attribute vec3 aNorm;
    attribute vec3 aTan;
    attribute vec2 aUV;
    attribute float aMatId;
    attribute float aAO;

    uniform mat4 uModel;
    uniform mat4 uViewProj;

    varying vec3 vWorldPos;
    varying vec3 vLocalPos;
    varying vec3 vNorm;
    varying vec3 vTan;
    varying vec2 vUV;
    varying float vMatId;
    varying float vAO;

    void main() {
      vec4 world = uModel * vec4(aPos, 1.0);
      vWorldPos = world.xyz;
      vLocalPos = aPos;
      vNorm = normalize(mat3(uModel) * aNorm);
      vTan = normalize(mat3(uModel) * aTan);
      vUV = aUV;
      vMatId = aMatId;
      vAO = aAO;
      gl_Position = uViewProj * world;
    }
  `;

  const LAMP_FS = `
    precision highp float;

    varying vec3 vWorldPos;
    varying vec3 vLocalPos;
    varying vec3 vNorm;
    varying vec3 vTan;
    varying vec2 vUV;
    varying float vMatId;
    varying float vAO;

    uniform sampler2D uBrassTex;
    uniform sampler2D uAstroTex;
    uniform sampler2D uEnvTex;
    uniform vec3 uCamPos;
    uniform float uTime;
    uniform float uEnergy;
    uniform vec3 uSpoutWorld;
    uniform float uThemeMode;

    const float PI = 3.14159265359;

    vec2 dirToEquirect(vec3 d) {
      float phi = atan(d.z, d.x);
      float theta = asin(clamp(d.y, -1.0, 1.0));
      return vec2(phi / (2.0 * PI) + 0.5, 0.5 - theta / PI);
    }

    // Analytic studio + theme-specific reflection map
    vec3 sampleEnv(vec3 R, float roughness) {
      vec2 envUV = dirToEquirect(normalize(R));
      vec3 spaceCol = texture2D(uEnvTex, envUV).rgb * 1.45;

      vec3 keyDir = normalize(vec3(0.45, 0.78, 0.55));
      float keySpec = pow(max(dot(R, keyDir), 0.0001), mix(34.0, 4.0, roughness));

      vec3 rimDir = normalize(vec3(-0.82, 0.25, -0.45));
      float rimSpec = pow(max(dot(R, rimDir), 0.0001), mix(26.0, 3.5, roughness));

      vec3 topDir = normalize(vec3(-0.1, 0.95, -0.35));
      float topSpec = pow(max(dot(R, topDir), 0.0001), mix(42.0, 5.0, roughness));

      vec3 botDir = normalize(vec3(0.15, -0.88, 0.42));
      float botSpec = pow(max(dot(R, botDir), 0.0001), mix(14.0, 2.5, roughness));

      vec3 keyTint = vec3(1.00, 0.84, 0.52);
      vec3 rimTint = vec3(0.18, 0.90, 0.72);
      vec3 topTint = vec3(0.84, 0.94, 0.96);
      vec3 botTint = vec3(0.72, 0.48, 0.20);
      vec3 bandTint = vec3(0.22, 0.17, 0.11);

      if (uThemeMode > 0.5 && uThemeMode < 1.5) {
        // Octagon Forge: crisp stadium overhead beam + blood-crimson corner rim + fiery bounce
        keyTint = vec3(1.00, 0.92, 0.82);
        rimTint = vec3(1.00, 0.24, 0.22);
        topTint = vec3(1.00, 0.86, 0.72);
        botTint = vec3(0.86, 0.24, 0.12);
        bandTint = vec3(0.26, 0.10, 0.08);
      } else if (uThemeMode >= 1.5) {
        // Lunar Marble: icy moonlight white + electric sapphire rim + silver frost bounce
        keyTint = vec3(0.92, 0.96, 1.00);
        rimTint = vec3(0.22, 0.76, 1.00);
        topTint = vec3(0.95, 0.98, 1.00);
        botTint = vec3(0.28, 0.46, 0.72);
        bandTint = vec3(0.16, 0.22, 0.30);
      }

      vec3 studio =
        keyTint * keySpec * 1.85 +
        rimTint * rimSpec * (1.25 + uEnergy * 1.6) +
        topTint * topSpec * 1.05 +
        botTint * botSpec * 0.46;

      float bandX = R.y * 2.8 - 0.15;
      float band = exp(-(bandX * bandX));
      studio += bandTint * band;

      return spaceCol + studio;
    }

    float distGGX(vec3 N, vec3 H, float rough) {
      float a = rough * rough;
      float a2 = a * a;
      float NdotH = max(dot(N, H), 0.0);
      float denom = NdotH * NdotH * (a2 - 1.0) + 1.0;
      return a2 / (PI * denom * denom + 0.0001);
    }

    float geomSchlick(float NdotV, float rough) {
      float r = rough + 1.0;
      float k = (r * r) / 8.0;
      return NdotV / (NdotV * (1.0 - k) + k + 0.0001);
    }

    vec3 evalLight(vec3 N, vec3 V, vec3 L, vec3 lightCol, vec3 albedo, float metallic, float rough) {
      vec3 H = normalize(V + L);
      float NdotL = max(dot(N, L), 0.0);
      if (NdotL <= 0.0) return vec3(0.0);
      float NdotV = max(dot(N, V), 0.001);

      vec3 F0 = mix(vec3(0.04), albedo, metallic);
      vec3 F = F0 + (1.0 - F0) * pow(max(1.0 - max(dot(H, V), 0.0), 0.0001), 5.0);
      float D = distGGX(N, H, rough);
      float G = geomSchlick(NdotV, rough) * geomSchlick(NdotL, rough);

      vec3 spec = (D * G * F) / (4.0 * NdotV * NdotL + 0.001);
      vec3 kD = (vec3(1.0) - F) * (1.0 - metallic);
      return (kD * albedo / PI + spec) * lightCol * NdotL;
    }

    vec3 acesToneMap(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    void main() {
      vec3 V = normalize(uCamPos - vWorldPos);
      vec3 N0 = normalize(vNorm);
      vec3 T0 = normalize(vTan - N0 * dot(vTan, N0));
      vec3 B0 = cross(N0, T0);

      // Material 4: Pulsing Luminous Genie Fire Core (theme-matched)
      if (vMatId > 3.5) {
        float pulse = 0.78 + 0.22 * sin(uTime * 3.4) + uEnergy * 2.4;
        float fres = pow(max(1.0 - max(dot(N0, V), 0.0), 0.0001), 1.8);
        vec3 coreA = vec3(0.18, 0.92, 0.74);
        vec3 coreB = vec3(1.00, 0.85, 0.42);
        if (uThemeMode > 0.5 && uThemeMode < 1.5) {
          coreA = vec3(1.00, 0.22, 0.18);
          coreB = vec3(1.00, 0.76, 0.26);
        } else if (uThemeMode >= 1.5) {
          coreA = vec3(0.24, 0.82, 1.00);
          coreB = vec3(0.96, 0.99, 1.00);
        }
        vec3 core = mix(coreA, coreB, fres * 0.65 + uEnergy * 0.35);
        vec3 col = acesToneMap(core * (1.9 * pulse));
        gl_FragColor = vec4(pow(max(col, vec3(0.0001)), vec3(1.0 / 2.2)), 1.0);
        return;
      }

      // Sample theme PBR textures + Sobel micro-relief bump normals
      float eps = 0.0018;
      vec3 texC;
      float hL, hR, hD, hU;
      float bumpStrength = 2.8;

      if (vMatId > 0.5 && vMatId < 2.5) {
        texC = texture2D(uAstroTex, vUV).rgb;
        hL = dot(texture2D(uAstroTex, vUV - vec2(eps, 0.0)).rgb, vec3(0.3, 0.6, 0.1));
        hR = dot(texture2D(uAstroTex, vUV + vec2(eps, 0.0)).rgb, vec3(0.3, 0.6, 0.1));
        hD = dot(texture2D(uAstroTex, vUV - vec2(0.0, eps)).rgb, vec3(0.3, 0.6, 0.1));
        hU = dot(texture2D(uAstroTex, vUV + vec2(0.0, eps)).rgb, vec3(0.3, 0.6, 0.1));
        bumpStrength = vMatId > 1.5 ? 2.4 : 3.2;
      } else {
        texC = texture2D(uBrassTex, vUV).rgb;
        hL = dot(texture2D(uBrassTex, vUV - vec2(eps, 0.0)).rgb, vec3(0.3, 0.6, 0.1));
        hR = dot(texture2D(uBrassTex, vUV + vec2(eps, 0.0)).rgb, vec3(0.3, 0.6, 0.1));
        hD = dot(texture2D(uBrassTex, vUV - vec2(0.0, eps)).rgb, vec3(0.3, 0.6, 0.1));
        hU = dot(texture2D(uBrassTex, vUV + vec2(0.0, eps)).rgb, vec3(0.3, 0.6, 0.1));
        bumpStrength = 2.7;
      }

      if (uThemeMode >= 1.5) {
        bumpStrength *= 0.55; // Silky polished Carrara alabaster marble micro-veins
      }

      vec3 N = normalize(N0 + T0 * ((hL - hR) * bumpStrength) + B0 * ((hD - hU) * bumpStrength));

      float luma = dot(texC, vec3(0.299, 0.587, 0.114));
      vec3 linearTex = pow(max(texC, vec3(0.0001)), vec3(2.1));

      vec3 albedo;
      float metallic;
      float roughness;
      vec3 surfaceEmissive = vec3(0.0);

      if (uThemeMode < 0.5) {
        // THEME 0: Cosmic Brass (Hammered antique Persian gold + emerald patina crevices)
        float grooveMask = smoothstep(0.18, 0.56, luma);
        vec3 patinaCol = vec3(0.045, 0.082, 0.072);
        vec3 burnishedBrass = linearTex * vec3(1.18, 0.96, 0.62);
        albedo = mix(patinaCol, burnishedBrass, grooveMask);
        metallic = mix(0.38, 0.94, grooveMask);
        roughness = mix(0.68, 0.21, grooveMask);
      } else if (uThemeMode < 1.5) {
        // THEME 1: Octagon Forge (Forged Black Damascus Steel + Glowing Molten Magma Veins)
        float magmaMask = smoothstep(0.055, 0.20, texC.r - texC.b) * smoothstep(0.16, 0.44, texC.r);
        float foldMask = smoothstep(0.10, 0.34, luma);
        vec3 darkSteel = vec3(0.055, 0.060, 0.068);
        vec3 brushedSteel = vec3(0.26, 0.27, 0.30) * (0.65 + 0.85 * luma);
        albedo = mix(darkSteel, brushedSteel, foldMask);
        metallic = mix(0.72, 0.96, foldMask);
        roughness = mix(0.52, 0.19, foldMask);
        if (vMatId > 1.5 && vMatId < 2.5) {
          // Orbital rings: sleek satin gunmetal titanium with crisp edge glint
          albedo = vec3(0.22, 0.23, 0.26);
          metallic = 0.95;
          roughness = 0.22;
        }
        float magmaPulse = 0.90 + 0.30 * sin(uTime * 2.8 + vLocalPos.y * 4.0) + uEnergy * 3.0;
        surfaceEmissive = vec3(1.85, 0.42, 0.06) * magmaMask * (2.2 * magmaPulse);
      } else {
        // THEME 2: Lunar Marble (Polished Pearl Carrara Alabaster + Liquid Platinum + Sapphire Veins)
        float veinMask = 1.0 - smoothstep(0.60, 0.84, luma);
        float sapphireMask = smoothstep(0.035, 0.16, texC.b - texC.r);
        vec3 pearlMarble = mix(vec3(0.76, 0.80, 0.86), vec3(0.95, 0.97, 1.00), smoothstep(0.55, 0.92, luma));
        vec3 liquidPlatinum = vec3(0.74, 0.80, 0.88);
        albedo = mix(pearlMarble, liquidPlatinum, veinMask);
        metallic = mix(0.08, 0.92, veinMask);
        roughness = mix(0.14, 0.18, veinMask);
        if (vMatId > 1.5 && vMatId < 2.5) {
          // Orbital rings: mirror-polished platinum silver
          albedo = vec3(0.84, 0.90, 0.98);
          metallic = 0.96;
          roughness = 0.13;
        }
        float icePulse = 0.72 + 0.28 * sin(uTime * 2.4 + vLocalPos.x * 3.0) + uEnergy * 2.2;
        surfaceEmissive = vec3(0.18, 0.72, 1.20) * sapphireMask * (0.95 * icePulse);
      }

      // Dark recessed spout throat interior
      if (vMatId > 2.5) {
        albedo *= 0.22;
        metallic = 0.55;
        roughness = 0.58;
        surfaceEmissive *= 0.2;
      }

      // Theme-specific 4-point cinema lighting
      vec3 l1Col = vec3(3.10, 2.45, 1.55);
      vec3 l2Col = vec3(0.32, 1.85, 1.48);
      vec3 l3Col = vec3(1.25, 1.42, 1.52);
      vec3 l4Col = vec3(0.62, 0.44, 0.20);
      vec3 spColA = vec3(0.18, 0.95, 0.74);
      vec3 spColB = vec3(1.00, 0.74, 0.28);
      vec3 rimColA = vec3(0.18, 0.83, 0.66);
      vec3 rimColB = vec3(0.95, 0.68, 0.25);

      if (uThemeMode > 0.5 && uThemeMode < 1.5) {
        l1Col = vec3(3.35, 2.95, 2.50); // Overhead arena spotlight beam
        l2Col = vec3(2.40, 0.34, 0.26); // Crimson fight-corner rim
        l3Col = vec3(1.65, 1.35, 1.15);
        l4Col = vec3(1.15, 0.32, 0.14); // Molten forge under-glow
        spColA = vec3(1.00, 0.26, 0.16);
        spColB = vec3(1.00, 0.72, 0.22);
        rimColA = vec3(0.98, 0.24, 0.24);
        rimColB = vec3(1.00, 0.52, 0.14);
      } else if (uThemeMode >= 1.5) {
        l1Col = vec3(2.55, 2.75, 3.05); // Cool silver moonlight key
        l2Col = vec3(0.28, 1.55, 2.45); // Electric sapphire rim
        l3Col = vec3(1.55, 1.72, 2.05);
        l4Col = vec3(0.28, 0.44, 0.74);
        spColA = vec3(0.24, 0.82, 1.00);
        spColB = vec3(0.95, 0.98, 1.00);
        rimColA = vec3(0.22, 0.76, 1.00);
        rimColB = vec3(0.86, 0.94, 1.00);
      }

      vec3 Lo = vec3(0.0);
      Lo += evalLight(N, V, normalize(vec3(2.2, 2.7, 2.9)), l1Col, albedo, metallic, roughness);
      Lo += evalLight(N, V, normalize(vec3(-2.6, 1.3, -1.5)), l2Col * (1.0 + uEnergy * 1.4), albedo, metallic, roughness);
      Lo += evalLight(N, V, normalize(vec3(0.1, 3.2, -2.4)), l3Col, albedo, metallic, roughness);
      Lo += evalLight(N, V, normalize(vec3(0.0, -2.8, 1.4)), l4Col, albedo, metallic, roughness);

      // Local glowing genie fire point light inside the spout opening!
      vec3 toSpout = uSpoutWorld - vWorldPos;
      float spDist = length(toSpout);
      float spAtten = 1.0 / (0.16 + spDist * spDist * 3.8);
      float spPulse = 0.85 + 0.15 * sin(uTime * 3.4) + uEnergy * 3.2;
      vec3 spCol = mix(spColA, spColB, uEnergy * 0.45) * 1.65 * spPulse * spAtten;
      Lo += evalLight(N, V, normalize(toSpout), spCol, albedo, metallic, roughness);

      // Image-Based Lighting (IBL) specular + ambient reflection
      vec3 R = reflect(-V, N);
      float NdotV = max(dot(N, V), 0.001);
      vec3 F0 = mix(vec3(0.04), albedo, metallic);
      vec3 F_ibl = F0 + (max(vec3(1.0 - roughness), F0) - F0) * pow(max(1.0 - NdotV, 0.0001), 5.0);

      vec3 envSpec = sampleEnv(R, roughness) * F_ibl * (0.94 - roughness * 0.42);
      vec3 envDiff = (uThemeMode >= 1.5 ? vec3(0.16, 0.20, 0.28) : vec3(0.075, 0.095, 0.085)) * albedo * (1.0 - metallic);

      // Subtle grazing magical edge sheen when rubbing or summoning
      float rimFres = pow(max(1.0 - NdotV, 0.0001), 3.6);
      vec3 magicRim = mix(rimColA, rimColB, 0.32) * rimFres * (0.20 + uEnergy * 1.15);

      vec3 color = (Lo + envSpec + envDiff) * mix(0.28, 1.0, vAO) + magicRim + surfaceEmissive;

      // Subtle glowing bounce inside the recessed throat
      if (vMatId > 2.5) {
        color += spColA * (0.38 + uEnergy * 1.6) * spAtten;
      }

      color = acesToneMap(color);
      color = pow(max(color, vec3(0.0001)), vec3(1.0 / 2.2));
      gl_FragColor = vec4(color, 1.0);
    }
  `;

  // Deep Space / Arena Panorama Backdrop Shader (theme-aware)
  const SKY_VS = `
    precision highp float;
    attribute vec2 aQuad;
    varying vec2 vNDC;
    void main() {
      vNDC = aQuad;
      gl_Position = vec4(aQuad, 0.9999, 1.0);
    }
  `;

  const SKY_FS = `
    precision highp float;
    varying vec2 vNDC;
    uniform sampler2D uEnvTex;
    uniform mat3 uInvRot;
    uniform float uAspect;
    uniform float uTime;
    uniform float uEnergy;
    uniform float uThemeMode;

    const float PI = 3.14159265359;

    void main() {
      vec3 col;
      float r = length(vec2(vNDC.x * uAspect, vNDC.y));

      if (uThemeMode > 0.5 && uThemeMode < 1.5) {
        // Octagon Forge: grounded arena spotlight plate with subtle 3D parallax sway
        vec2 sway = vec2(uInvRot[2].x, -uInvRot[2].y) * 0.06;
        vec2 uv = vec2(vNDC.x * 0.5 + 0.5, 0.5 - vNDC.y * 0.5);
        // Cover-crop 16:9 arena plate cleanly on both portrait iPhone and wide desktop
        float imgAspect = 16.0 / 9.0;
        if (uAspect < imgAspect) {
          float scaleX = uAspect / imgAspect;
          uv.x = (uv.x - 0.5) * scaleX + 0.5;
        } else {
          float scaleY = imgAspect / uAspect;
          uv.y = (uv.y - 0.5) * scaleY + 0.5;
        }
        uv = clamp(uv + sway, vec2(0.01), vec2(0.99));
        vec3 rawArena = texture2D(uEnvTex, uv).rgb;
        col = pow(max(rawArena, vec3(0.0001)), vec3(1.18)) * 0.88;
        float halo = exp(-r * r * 2.0);
        col += vec3(0.18, 0.03, 0.03) * halo * (0.55 + uEnergy * 2.4);
        col += vec3(0.22, 0.10, 0.02) * exp(-r * r * 5.0) * (0.20 + uEnergy * 1.8);
      } else {
        // Cosmic Brass & Lunar Marble: infinite 3D spherical cosmic skybox
        vec3 dir = normalize(vec3(vNDC.x * uAspect * 1.05, vNDC.y * 1.05, -1.0));
        vec3 rotDir = normalize(uInvRot * dir);
        float phi = atan(rotDir.z, rotDir.x) + uTime * 0.008;
        float theta = asin(clamp(rotDir.y, -1.0, 1.0));
        vec2 uv = vec2(fract(phi / (2.0 * PI) + 0.5), clamp(0.5 - theta / PI, 0.002, 0.998));

        vec3 rawSpace = texture2D(uEnvTex, uv).rgb;
        col = pow(max(rawSpace, vec3(0.0001)), vec3(1.32)) * 0.82;

        float halo = exp(-r * r * 2.2);
        if (uThemeMode >= 1.5) {
          col += vec3(0.03, 0.11, 0.22) * halo * (0.75 + uEnergy * 2.4);
          col += vec3(0.14, 0.18, 0.26) * exp(-r * r * 5.4) * (0.24 + uEnergy * 1.8);
        } else {
          col += vec3(0.025, 0.115, 0.095) * halo * (0.65 + uEnergy * 2.2);
          col += vec3(0.14, 0.095, 0.028) * exp(-r * r * 5.2) * (0.20 + uEnergy * 1.8);
        }
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  // Crisp 3D Depth Starfield Shader (Twinkling pinpoint stars in deep space)
  const STAR_VS = `
    precision highp float;
    attribute vec3 aPos;
    attribute float aSize;
    attribute float aPhase;
    attribute vec3 aColor;

    uniform mat4 uViewProj;
    uniform float uTime;
    uniform float uDpr;

    varying vec3 vColor;
    varying float vAlpha;

    void main() {
      vec4 clip = uViewProj * vec4(aPos, 1.0);
      gl_Position = clip;
      float twinkle = 0.55 + 0.45 * sin(uTime * 1.7 + aPhase);
      gl_PointSize = aSize * uDpr * (0.85 + 0.3 * twinkle);
      vColor = aColor;
      vAlpha = twinkle;
    }
  `;

  const STAR_FS = `
    precision highp float;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vec2 d = gl_PointCoord - vec2(0.5);
      float r = length(d);
      if (r > 0.5) discard;
      float glow = pow(max(1.0 - r * 2.0, 0.0001), 2.4);
      gl_FragColor = vec4(vColor, glow * vAlpha * 0.92);
    }
  `;

  // =========================================================================
  // 4. PROCEDURAL WEB AUDIO (Warm Brass Resonance + Billowing Smoke Whoosh)
  // =========================================================================
  let soundEnabled = true;
  let audioCtx = null;

  function ensureAudio() {
    if (!soundEnabled) return null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch {
      return null;
    }
  }

  function playSummonAudio() {
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const th = THEMES[currentThemeId] || THEMES.cosmic;

      // 1. Theme-specific harmonic chord (Brass / Forge Gong / Crystal Bowl)
      th.audioFreqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        if (currentThemeId === 'forge') {
          osc.type = idx === 0 ? 'sawtooth' : 'triangle';
        } else if (currentThemeId === 'lunar') {
          osc.type = 'sine';
        } else {
          osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        }
        osc.frequency.setValueAtTime(freq * 0.985, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.015, now + 0.45);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.055 / (idx + 1), now + 0.14);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.15);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 2.2);
      });

      // 2. Filtered pink-noise volumetric smoke rush
      const dur = 2.4;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.06) * 0.55;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(1.1, now);
      filter.frequency.setValueAtTime(th.audioBandStart, now + 0.15);
      filter.frequency.exponentialRampToValueAtTime(th.audioBandPeak, now + 1.05);
      filter.frequency.exponentialRampToValueAtTime(th.audioBandStart * 1.4, now + 2.35);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.24, now + 0.95);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.38);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now + 0.12);
      noise.stop(now + dur);
    } catch {
      // Fail silently if audio policy blocks playback
    }
  }

  // =========================================================================
  // 5. VOLUMETRIC SMOKE VFX ENGINE (Per-Theme Idle Wisps + Full-Screen Eruption)
  // =========================================================================
  const smokeCtx = smokeCanvas.getContext('2d');
  const themeSmokeCache = {};

  function buildSmokeSprite(img, darkBody, themeSpec) {
    const size = 512;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const c = off.getContext('2d');
    c.drawImage(img, 0, 0, size, size);
    const id = c.getImageData(0, 0, size, size);
    const d = id.data;
    const half = size * 0.5;
    const base = themeSpec.darkBodyBase;
    const scale = themeSpec.darkBodyScale;

    for (let y = 0; y < size; y++) {
      const ny = (y - half) / half;
      for (let x = 0; x < size; x++) {
        const nx = (x - half) / half;
        const r = Math.hypot(nx, ny);
        const edgeFade = 1 - smoothstep(0.68, 0.98, r);
        const idx = (y * size + x) * 4;
        const R = d[idx] / 255;
        const G = d[idx + 1] / 255;
        const B = d[idx + 2] / 255;
        const lum = Math.max(R, G, B);
        const a = smoothstep(0.025, 0.36, lum) * edgeFade;

        if (darkBody) {
          d[idx] = Math.min(255, Math.round((base[0] + R * scale[0]) * 255));
          d[idx + 1] = Math.min(255, Math.round((base[1] + G * scale[1]) * 255));
          d[idx + 2] = Math.min(255, Math.round((base[2] + B * scale[2]) * 255));
          d[idx + 3] = Math.min(255, Math.round(Math.pow(a, 0.72) * 245));
        } else {
          d[idx] = Math.min(255, Math.round(Math.pow(R, 0.85) * 255));
          d[idx + 1] = Math.min(255, Math.round(Math.pow(G, 0.85) * 255));
          d[idx + 2] = Math.min(255, Math.round(Math.pow(B, 0.88) * 255));
          d[idx + 3] = Math.min(255, Math.round(a * 255));
        }
      }
    }
    c.putImageData(id, 0, 0);
    return off;
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  function ensureThemeSmoke(themeId) {
    if (themeSmokeCache[themeId]) return themeSmokeCache[themeId];
    const spec = THEMES[themeId] || THEMES.cosmic;
    const entry = { plume: null, wisp: null, darkPlume: null };
    themeSmokeCache[themeId] = entry;

    loadImage(spec.plumeUrl)
      .then((img) => {
        entry.plume = buildSmokeSprite(img, false, spec);
        entry.darkPlume = buildSmokeSprite(img, true, spec);
        if (spec.wispUrl === spec.plumeUrl) {
          entry.wisp = entry.plume;
        }
      })
      .catch(() => {});

    if (spec.wispUrl !== spec.plumeUrl) {
      loadImage(spec.wispUrl)
        .then((img) => {
          entry.wisp = buildSmokeSprite(img, false, spec);
        })
        .catch(() => {});
    }
    return entry;
  }

  ensureThemeSmoke(currentThemeId);
  setTimeout(() => {
    Object.keys(THEMES).forEach((id) => ensureThemeSmoke(id));
  }, 600);

  // Particle pools
  const idleWisps = [];
  const embers = [];
  const eruptionClouds = [];

  // =========================================================================
  // 6. MAIN STATE & ALL-AXIS QUATERNION TRACKBALL CONTROLLER
  // =========================================================================
  const state = {
    active: !startSkipped,
    phase: startSkipped ? 'done' : 'idle', // 'idle' | 'summoning' | 'revealing' | 'done'
    summonStart: 0,
    quat: [...DEFAULT_QUAT],
    targetResetQuat: null,
    angVelAxis: [0, 1, 0],
    angVelSpeed: 0,
    zoom: 1.0,
    targetZoom: 1.0,
    rubEnergy: 0,
    dragging: false,
    lastArcVec: null,
    lastPointerTime: 0,
    lastTapTime: 0,
    lastTapPos: [0, 0],
    dragDistance: 0,
    spoutScreen: [0.35, 0.45],
    spoutDirScreen: [-0.4, -0.8],
    glReady: false,
    width: window.innerWidth,
    height: window.innerHeight,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
  };

  function mapToArcball(clientX, clientY) {
    const cx = state.width * 0.5;
    const cy = state.height * 0.5;
    const rad = Math.min(state.width, state.height) * 0.44;
    const x = (clientX - cx) / rad;
    const y = -(clientY - cy) / rad; // +Y up
    const r2 = x * x + y * y;
    if (r2 <= 1.0) {
      return [x, y, Math.sqrt(1.0 - r2)];
    }
    const inv = 1.0 / Math.sqrt(r2);
    return [x * inv, y * inv, 0];
  }

  function spawnSpark(x, y, burst) {
    const ang = Math.random() * Math.PI * 2;
    const spd = burst ? 90 + Math.random() * 440 : 14 + Math.random() * 46;
    embers.push({
      x,
      y,
      vx: Math.cos(ang) * spd + (burst ? 0 : state.spoutDirScreen[0] * 26),
      vy: Math.sin(ang) * spd - (burst ? 40 : 28),
      size: burst ? 1.8 + Math.random() * 3.6 : 1.1 + Math.random() * 2.2,
      life: 0,
      maxLife: burst ? 1.1 + Math.random() * 1.4 : 0.9 + Math.random() * 1.2,
      gold: Math.random() < 0.56,
    });
  }

  function spawnEruptionClouds() {
    eruptionClouds.length = 0;
    const W = state.width;
    const H = state.height;
    const diag = Math.hypot(W, H);
    const sx = state.spoutScreen[0] * W;
    const sy = state.spoutScreen[1] * H;

    // 1. Dense midnight-emerald billowing smoke clouds that completely blanket 100% of screen
    const darkCount = 86;
    for (let i = 0; i < darkCount; i++) {
      // Distribute targets across entire viewport (including corners) so zero gaps exist at peak
      const angle = (i / darkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const ring = Math.pow(Math.random(), 0.55);
      const tx = W * 0.5 + Math.cos(angle) * W * 0.62 * ring;
      const ty = H * 0.5 + Math.sin(angle) * H * 0.62 * ring;
      eruptionClouds.push({
        kind: 'dark',
        x0: sx + (Math.random() - 0.5) * 32,
        y0: sy + (Math.random() - 0.5) * 32,
        tx,
        ty,
        outX: tx + Math.cos(angle) * diag * (0.42 + Math.random() * 0.35),
        outY: ty + Math.sin(angle) * diag * (0.42 + Math.random() * 0.35) - 90,
        delay: 0.14 + ring * 0.34 + Math.random() * 0.16,
        size0: diag * (0.09 + Math.random() * 0.08),
        sizePeak: diag * (0.46 + Math.random() * 0.38),
        rot0: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 1.65,
        swirl: (Math.random() - 0.5) * 180,
        alphaPeak: 0.84 + Math.random() * 0.16,
      });
    }

    // 2. Luminous emerald-teal & molten-gold Genie Cage backlit smoke plumes
    const brightCount = 68;
    for (let i = 0; i < brightCount; i++) {
      const angle = (i / brightCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const ring = Math.pow(Math.random(), 0.65);
      const tx = W * 0.5 + Math.cos(angle) * W * 0.58 * ring;
      const ty = H * 0.5 + Math.sin(angle) * H * 0.58 * ring;
      eruptionClouds.push({
        kind: i % 3 === 0 ? 'wisp' : 'plume',
        x0: sx + (Math.random() - 0.5) * 24,
        y0: sy + (Math.random() - 0.5) * 24,
        tx,
        ty,
        outX: tx + Math.cos(angle) * diag * (0.48 + Math.random() * 0.4),
        outY: ty + Math.sin(angle) * diag * (0.48 + Math.random() * 0.4) - 120,
        delay: 0.10 + ring * 0.38 + Math.random() * 0.14,
        size0: diag * (0.08 + Math.random() * 0.07),
        sizePeak: diag * (0.42 + Math.random() * 0.34),
        rot0: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 2.1,
        swirl: (Math.random() - 0.5) * 220,
        alphaPeak: 0.72 + Math.random() * 0.24,
      });
    }

    // 3. Burst of molten gold & teal stardust embers
    for (let i = 0; i < 110; i++) {
      spawnSpark(sx, sy, true);
    }
  }

  function triggerSummon() {
    if (state.phase !== 'idle') return;
    state.phase = 'summoning';
    state.summonStart = performance.now() * 0.001;
    state.dragging = false;
    state.angVelAxis = [0, 1, 0];
    state.angVelSpeed = 2.6;
    portalEl.classList.add('is-summoning', 'is-revealing');
    spawnEruptionClouds();
    playSummonAudio();
  }

  function finishRevealImmediately() {
    state.phase = 'done';
    state.active = false;
    document.documentElement.classList.remove('lamp-portal-locked');
    document.body.classList.remove('lamp-portal-locked');
    document.body.classList.add('lamp-revealed');
    portalEl.classList.add('is-hidden');
    smokeCanvas.classList.add('is-hidden');
  }

  function reopenLampPortal() {
    state.active = true;
    state.phase = 'idle';
    state.quat = [...DEFAULT_QUAT];
    state.targetResetQuat = null;
    state.angVelSpeed = 0;
    state.zoom = 1.0;
    state.targetZoom = 1.0;
    state.rubEnergy = 0;
    eruptionClouds.length = 0;
    idleWisps.length = 0;
    embers.length = 0;

    document.documentElement.classList.add('lamp-portal-locked');
    document.body.classList.add('lamp-portal-locked');
    document.body.classList.remove('lamp-revealed');
    portalEl.classList.remove('is-hidden', 'is-summoning', 'is-revealing', 'is-fading-bg');
    smokeCanvas.classList.remove('is-hidden');
    resizeAll();
  }

  // Initial lock state
  if (startSkipped) {
    finishRevealImmediately();
  } else {
    document.documentElement.classList.add('lamp-portal-locked');
    document.body.classList.add('lamp-portal-locked');
  }

  // =========================================================================
  // 7. POINTER, TOUCH, PINCH & DOUBLE-CLICK / DOUBLE-TAP INTERACTION
  // =========================================================================
  const activePointers = new Map();
  let pinchStartDist = 0;
  let pinchStartZoom = 1;

  glCanvas.addEventListener('pointerdown', (e) => {
    if (state.phase !== 'idle') return;
    try { glCanvas.setPointerCapture(e.pointerId); } catch {}
    activePointers.set(e.pointerId, [e.clientX, e.clientY]);

    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      pinchStartDist = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
      pinchStartZoom = state.targetZoom;
      state.dragging = false;
      return;
    }

    state.dragging = true;
    state.dragDistance = 0;
    state.targetResetQuat = null;
    state.angVelSpeed = 0;
    state.lastArcVec = mapToArcball(e.clientX, e.clientY);
    state.lastPointerTime = performance.now();
    glCanvas.classList.add('is-dragging');
  });

  glCanvas.addEventListener('pointermove', (e) => {
    if (state.phase !== 'idle') return;
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, [e.clientX, e.clientY]);
    }

    if (activePointers.size === 2 && pinchStartDist > 0) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
      state.targetZoom = Math.max(0.75, Math.min(1.65, pinchStartZoom * (dist / pinchStartDist)));
      return;
    }

    if (!state.dragging || !state.lastArcVec) return;

    const curVec = mapToArcball(e.clientX, e.clientY);
    const dot = Math.max(-1, Math.min(1, V3.dot(state.lastArcVec, curVec)));
    const axis = V3.cross(state.lastArcVec, curVec);
    const axisLen = V3.len(axis);

    if (axisLen > 1e-5) {
      const angle = Math.acos(dot) * 1.55;
      const dq = quatFromAxisAngle(axis, angle);
      state.quat = quatNorm(quatMul(dq, state.quat));

      const now = performance.now();
      const dt = Math.max(0.008, (now - state.lastPointerTime) * 0.001);
      state.angVelAxis = V3.norm(axis);
      state.angVelSpeed = Math.min(8.0, angle / dt);
      state.lastPointerTime = now;

      state.dragDistance += angle;
      state.rubEnergy = Math.min(1.0, state.rubEnergy + angle * 0.35);

      if (Math.random() < 0.32) {
        spawnSpark(state.spoutScreen[0] * state.width, state.spoutScreen[1] * state.height, false);
      }
    }
    state.lastArcVec = curVec;
  });

  function endPointer(e) {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) pinchStartDist = 0;
    if (activePointers.size === 0) {
      if (state.dragging && state.dragDistance < 0.26 && e.pointerType === 'touch') {
        // Mobile double-tap detector (generous thumb tolerance for iOS Safari)
        const now = performance.now();
        const dist = Math.hypot(e.clientX - state.lastTapPos[0], e.clientY - state.lastTapPos[1]);
        if (now - state.lastTapTime < 460 && dist < 68) {
          triggerSummon();
          state.lastTapTime = 0;
        } else {
          state.lastTapTime = now;
          state.lastTapPos = [e.clientX, e.clientY];
        }
      }
      state.dragging = false;
      state.lastArcVec = null;
      glCanvas.classList.remove('is-dragging');
    }
  }

  glCanvas.addEventListener('pointerup', endPointer);
  glCanvas.addEventListener('pointercancel', endPointer);

  // Native desktop double-click on the lamp
  glCanvas.addEventListener('dblclick', (e) => {
    e.preventDefault();
    triggerSummon();
  });

  // Mouse wheel zoom
  glCanvas.addEventListener(
    'wheel',
    (e) => {
      if (state.phase !== 'idle') return;
      e.preventDefault();
      state.targetZoom = Math.max(0.75, Math.min(1.65, state.targetZoom - e.deltaY * 0.0008));
    },
    { passive: false }
  );

  // Fallback hero double-click if WebGL unavailable
  if (fallbackEl) {
    fallbackEl.addEventListener('dblclick', triggerSummon);
    fallbackEl.addEventListener('click', (e) => {
      const now = performance.now();
      if (now - state.lastTapTime < 360) triggerSummon();
      state.lastTapTime = now;
    });
  }

  // HUD Controls
  if (ctaPill) {
    ctaPill.addEventListener('click', triggerSummon);
  }
  if (skipBtn) {
    skipBtn.addEventListener('click', finishRevealImmediately);
  }
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      state.targetResetQuat = [...DEFAULT_QUAT];
      state.targetZoom = 1.0;
      state.angVelSpeed = 0;
    });
  }
  if (soundBtn) {
    soundBtn.addEventListener('click', () => {
      soundEnabled = !soundEnabled;
      soundBtn.textContent = soundEnabled ? 'Sound: On' : 'Sound: Off';
    });
  }
  if (replayBtn) {
    replayBtn.addEventListener('click', reopenLampPortal);
  }

  window.addEventListener('keydown', (e) => {
    if (!state.active || state.phase !== 'idle') return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      triggerSummon();
    } else if (e.key === 'Escape') {
      finishRevealImmediately();
    }
  });

  // =========================================================================
  // 8. WEBGL INITIALIZATION & SCENE SETUP
  // =========================================================================
  let gl = glCanvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
  let isWebGL2 = Boolean(gl);
  if (!gl) {
    gl = glCanvas.getContext('webgl', { alpha: false, antialias: true });
    if (gl) {
      gl.getExtension('OES_element_index_uint');
    }
  }

  let lampProg, skyProg, starProg;
  let lampMesh, ring1Mesh, ring2Mesh, skyVBO, starVBO, starCount;
  let brassTex, astroTex, envTex;

  function compileShader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error('Lamp shader error:', gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  function createProgram(vsSrc, fsSrc) {
    const vs = compileShader(gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error('Lamp program link error:', gl.getProgramInfoLog(p));
      return null;
    }
    return p;
  }

  function uploadMesh(data) {
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data.vertices, gl.STATIC_DRAW);

    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);

    return { vbo, ibo, count: data.indexCount };
  }

  function createTexturePlaceholder(r, g, b) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([r, g, b, 255])
    );
    return tex;
  }

  function loadGLTexture(url, fallbackRGB, repeatY) {
    const tex = createTexturePlaceholder(fallbackRGB[0], fallbackRGB[1], fallbackRGB[2]);
    loadImage(url)
      .then((img) => {
        if (!gl) return;
        // Resize to power-of-two on WebGL1 compatibility if needed
        let src = img;
        if (!isWebGL2) {
          const pot = document.createElement('canvas');
          pot.width = 1024;
          pot.height = 1024;
          pot.getContext('2d').drawImage(img, 0, 0, 1024, 1024);
          src = pot;
        }
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeatY ? gl.REPEAT : gl.CLAMP_TO_EDGE);
        if (isWebGL2 || (src.width === 1024 && src.height === 1024)) {
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        } else {
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        }
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      })
      .catch(() => {});
    return tex;
  }

  if (gl) {
    lampProg = createProgram(LAMP_VS, LAMP_FS);
    skyProg = createProgram(SKY_VS, SKY_FS);
    starProg = createProgram(STAR_VS, STAR_FS);

    if (lampProg && skyProg && starProg) {
      lampMesh = uploadMesh(buildGenieLampGeometry());
      ring1Mesh = uploadMesh(buildAstrolabeRingGeometry(0.96, 0.088, 0.022, false));
      ring2Mesh = uploadMesh(buildAstrolabeRingGeometry(1.22, 0.024, 0.015, true));

      // Fullscreen sky quad
      skyVBO = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, skyVBO);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW
      );

      // 3D Cosmic Starfield (650 stars on deep spherical shell)
      starCount = 650;
      const starData = new Float32Array(starCount * 8);
      for (let i = 0; i < starCount; i++) {
        const u = Math.random();
        const v = Math.random();
        const th = u * Math.PI * 2;
        const ph = Math.acos(2 * v - 1);
        const rad = 11 + Math.random() * 14;
        const o = i * 8;
        starData[o + 0] = rad * Math.sin(ph) * Math.cos(th);
        starData[o + 1] = rad * Math.cos(ph);
        starData[o + 2] = rad * Math.sin(ph) * Math.sin(th);
        starData[o + 3] = 1.2 + Math.pow(Math.random(), 3) * 3.4;
        starData[o + 4] = Math.random() * Math.PI * 2;
        // Subtle color temperature: warm gold, crisp white, or faint emerald-teal
        const tint = Math.random();
        if (tint < 0.28) {
          starData[o + 5] = 0.96; starData[o + 6] = 0.78; starData[o + 7] = 0.44;
        } else if (tint < 0.44) {
          starData[o + 5] = 0.36; starData[o + 6] = 0.92; starData[o + 7] = 0.78;
        } else {
          starData[o + 5] = 0.88; starData[o + 6] = 0.94; starData[o + 7] = 0.98;
        }
      }
      starVBO = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, starVBO);
      gl.bufferData(gl.ARRAY_BUFFER, starData, gl.STATIC_DRAW);

      const themeTexCache = {};
      function ensureThemeTextures(themeId) {
        if (themeTexCache[themeId]) return themeTexCache[themeId];
        const spec = THEMES[themeId] || THEMES.cosmic;
        const bTex = loadGLTexture(spec.brassUrl, spec.brassFallback, true);
        const aTex =
          spec.astroUrl === spec.brassUrl
            ? bTex
            : loadGLTexture(spec.astroUrl, spec.astroFallback, true);
        const eTex = loadGLTexture(spec.envUrl, spec.envFallback, false);
        const entry = { brassTex: bTex, astroTex: aTex, envTex: eTex };
        themeTexCache[themeId] = entry;
        return entry;
      }

      function applyThemeTextures(themeId) {
        const entry = ensureThemeTextures(themeId);
        brassTex = entry.brassTex;
        astroTex = entry.astroTex;
        envTex = entry.envTex;
      }

      applyThemeTextures(currentThemeId);
      setTimeout(() => {
        Object.keys(THEMES).forEach((id) => ensureThemeTextures(id));
      }, 450);

      function syncThemeButtons() {
        if (!themeSwitcherEl) return;
        themeSwitcherEl.querySelectorAll('.lamp-theme-btn').forEach((btn) => {
          const active = btn.dataset.themeId === currentThemeId;
          btn.classList.toggle('is-active', active);
          btn.setAttribute('aria-selected', active ? 'true' : 'false');
        });
      }

      function setLampTheme(themeId) {
        if (!THEMES[themeId] || themeId === currentThemeId) return;
        currentThemeId = themeId;
        portalEl.setAttribute('data-lamp-theme', currentThemeId);
        applyThemeTextures(currentThemeId);
        ensureThemeSmoke(currentThemeId);
        idleWisps.length = 0;
        embers.length = 0;
        state.rubEnergy = 0.72; // celebratory flare on theme swap!
        syncThemeButtons();
        try {
          const url = new URL(window.location.href);
          url.searchParams.set('theme', currentThemeId);
          window.history.replaceState({}, '', url.toString());
        } catch {}
      }

      syncThemeButtons();
      if (themeSwitcherEl) {
        themeSwitcherEl.addEventListener('click', (e) => {
          const btn = e.target.closest('.lamp-theme-btn');
          if (!btn || state.phase !== 'idle') return;
          setLampTheme(btn.dataset.themeId);
        });
      }

      state.glReady = true;
      if (fallbackEl) fallbackEl.hidden = true;
    }
  }

  if (!state.glReady && fallbackEl) {
    fallbackEl.hidden = false;
  }

  function resizeAll() {
    state.width = window.innerWidth;
    state.height = window.innerHeight;
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);

    glCanvas.width = Math.round(state.width * state.dpr);
    glCanvas.height = Math.round(state.height * state.dpr);
    smokeCanvas.width = Math.round(state.width * state.dpr);
    smokeCanvas.height = Math.round(state.height * state.dpr);

    if (gl) {
      gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    }
  }
  resizeAll();
  window.addEventListener('resize', resizeAll);

  // =========================================================================
  // 9. RENDER LOOP (3D PBR Lamp + Volumetric Smoke Overlay)
  // =========================================================================
  function bindAndDrawLampMesh(mesh, modelMat, viewProj, camPos, timeSec, energy, spoutWorld, themeMode) {
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ibo);

    const stride = 13 * 4;
    const locPos = gl.getAttribLocation(lampProg, 'aPos');
    const locNorm = gl.getAttribLocation(lampProg, 'aNorm');
    const locTan = gl.getAttribLocation(lampProg, 'aTan');
    const locUV = gl.getAttribLocation(lampProg, 'aUV');
    const locMat = gl.getAttribLocation(lampProg, 'aMatId');
    const locAO = gl.getAttribLocation(lampProg, 'aAO');

    gl.enableVertexAttribArray(locPos);
    gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(locNorm);
    gl.vertexAttribPointer(locNorm, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(locTan);
    gl.vertexAttribPointer(locTan, 3, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(locUV);
    gl.vertexAttribPointer(locUV, 2, gl.FLOAT, false, stride, 36);
    gl.enableVertexAttribArray(locMat);
    gl.vertexAttribPointer(locMat, 1, gl.FLOAT, false, stride, 44);
    gl.enableVertexAttribArray(locAO);
    gl.vertexAttribPointer(locAO, 1, gl.FLOAT, false, stride, 48);

    gl.uniformMatrix4fv(gl.getUniformLocation(lampProg, 'uModel'), false, modelMat);
    gl.uniformMatrix4fv(gl.getUniformLocation(lampProg, 'uViewProj'), false, viewProj);
    gl.uniform3fv(gl.getUniformLocation(lampProg, 'uCamPos'), camPos);
    gl.uniform1f(gl.getUniformLocation(lampProg, 'uTime'), timeSec);
    gl.uniform1f(gl.getUniformLocation(lampProg, 'uEnergy'), energy);
    gl.uniform3fv(gl.getUniformLocation(lampProg, 'uSpoutWorld'), spoutWorld);
    gl.uniform1f(gl.getUniformLocation(lampProg, 'uThemeMode'), themeMode);

    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  }

  let prevTime = performance.now() * 0.001;
  let wispTimer = 0;

  function renderFrame(nowMs) {
    requestAnimationFrame(renderFrame);
    if (!state.active && state.phase === 'done') return;

    const now = nowMs * 0.001;
    const dt = Math.min(0.05, Math.max(0.001, now - prevTime));
    prevTime = now;
    const th = THEMES[currentThemeId] || THEMES.cosmic;

    // Update summon timeline
    let summonT = 0;
    let energy = state.rubEnergy * 0.55;
    if (state.phase === 'summoning' || state.phase === 'revealing') {
      summonT = now - state.summonStart;
      energy = Math.min(1.6, smoothstep(0.0, 0.55, summonT) * 1.6);

      if (state.phase === 'summoning' && summonT >= 1.18) {
        state.phase = 'revealing';
        portalEl.classList.add('is-fading-bg');
        document.documentElement.classList.remove('lamp-portal-locked');
        document.body.classList.remove('lamp-portal-locked');
        document.body.classList.add('lamp-revealed');
      }

      if (summonT >= 2.75) {
        finishRevealImmediately();
        return;
      }
    }

    // Update quaternion inertia / gentle cosmic hover / reset slerp
    state.rubEnergy = Math.max(0, state.rubEnergy - dt * 0.55);
    state.zoom += (state.targetZoom - state.zoom) * Math.min(1, dt * 8.5);

    if (state.targetResetQuat) {
      state.quat = quatSlerp(state.quat, state.targetResetQuat, Math.min(1, dt * 6.5));
      const dot = Math.abs(
        state.quat[0] * state.targetResetQuat[0] +
          state.quat[1] * state.targetResetQuat[1] +
          state.quat[2] * state.targetResetQuat[2] +
          state.quat[3] * state.targetResetQuat[3]
      );
      if (dot > 0.9998) state.targetResetQuat = null;
    } else if (!state.dragging) {
      if (state.angVelSpeed > 0.005) {
        const dq = quatFromAxisAngle(state.angVelAxis, state.angVelSpeed * dt);
        state.quat = quatNorm(quatMul(dq, state.quat));
        const damp = state.phase === 'summoning' ? 0.992 : Math.pow(0.08, dt);
        state.angVelSpeed *= damp;
      } else if (state.phase === 'idle') {
        const dq = quatFromAxisAngle([0.12, 1.0, 0.04], 0.14 * dt);
        state.quat = quatNorm(quatMul(dq, state.quat));
      }
    }

    // --- PASS 1: 3D WEBGL SCENE + SCULPTED GENIE LAMP ---
    if (state.glReady && state.phase !== 'revealing') {
      gl.clearColor(th.clearCol[0], th.clearCol[1], th.clearCol[2], 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const aspect = state.width / Math.max(1, state.height);
      const isNarrow = aspect < 0.85;
      const baseDist = isNarrow ? 5.95 : 4.95;
      const summonPull = state.phase === 'summoning' ? smoothstep(0.0, 0.9, summonT) * 1.25 : 0;
      const camZ = Math.max(2.4, baseDist / state.zoom - summonPull);
      const camPos = new Float32Array([0, -0.02, camZ]);

      const proj = mat4Perspective((38 * Math.PI) / 180, aspect, 0.1, 60.0);
      const view = mat4Translate(-camPos[0], -camPos[1], -camPos[2]);
      const viewProj = mat4Mul(proj, view);

      // A. Cosmic Space / Arena Backdrop
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(skyProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, envTex);
      gl.uniform1i(gl.getUniformLocation(skyProg, 'uEnvTex'), 0);

      const skyQuat = quatSlerp([0, 0, 0, 1], state.quat, 0.28);
      const skyM4 = mat4FromQuat(skyQuat);
      const skyM3 = new Float32Array([
        skyM4[0], skyM4[4], skyM4[8],
        skyM4[1], skyM4[5], skyM4[9],
        skyM4[2], skyM4[6], skyM4[10],
      ]);
      gl.uniformMatrix3fv(gl.getUniformLocation(skyProg, 'uInvRot'), false, skyM3);
      gl.uniform1f(gl.getUniformLocation(skyProg, 'uAspect'), aspect);
      gl.uniform1f(gl.getUniformLocation(skyProg, 'uTime'), now);
      gl.uniform1f(gl.getUniformLocation(skyProg, 'uEnergy'), energy);
      gl.uniform1f(gl.getUniformLocation(skyProg, 'uThemeMode'), th.mode);

      gl.bindBuffer(gl.ARRAY_BUFFER, skyVBO);
      const locQuad = gl.getAttribLocation(skyProg, 'aQuad');
      gl.enableVertexAttribArray(locQuad);
      gl.vertexAttribPointer(locQuad, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      // B. 3D Twinkling Starfield / Arena Dust Motes
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(starProg);
      const starRot = mat4Mul(
        mat4FromQuat(quatFromAxisAngle([0, 1, 0], now * 0.015)),
        mat4FromQuat(skyQuat)
      );
      gl.uniformMatrix4fv(gl.getUniformLocation(starProg, 'uViewProj'), false, mat4Mul(viewProj, starRot));
      gl.uniform1f(gl.getUniformLocation(starProg, 'uTime'), now);
      gl.uniform1f(gl.getUniformLocation(starProg, 'uDpr'), state.dpr * (currentThemeId === 'forge' ? 0.65 : 1.0));

      gl.bindBuffer(gl.ARRAY_BUFFER, starVBO);
      const sStride = 8 * 4;
      const locSPos = gl.getAttribLocation(starProg, 'aPos');
      const locSSize = gl.getAttribLocation(starProg, 'aSize');
      const locSPhase = gl.getAttribLocation(starProg, 'aPhase');
      const locSCol = gl.getAttribLocation(starProg, 'aColor');
      gl.enableVertexAttribArray(locSPos);
      gl.vertexAttribPointer(locSPos, 3, gl.FLOAT, false, sStride, 0);
      gl.enableVertexAttribArray(locSSize);
      gl.vertexAttribPointer(locSSize, 1, gl.FLOAT, false, sStride, 12);
      gl.enableVertexAttribArray(locSPhase);
      gl.vertexAttribPointer(locSPhase, 1, gl.FLOAT, false, sStride, 16);
      gl.enableVertexAttribArray(locSCol);
      gl.vertexAttribPointer(locSCol, 3, gl.FLOAT, false, sStride, 20);
      gl.drawArrays(gl.POINTS, 0, starCount);
      gl.disable(gl.BLEND);

      // C. Sculpted PBR Genie Lamp + Independent Orbiting Gimbal Rings
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.useProgram(lampProg);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, brassTex);
      gl.uniform1i(gl.getUniformLocation(lampProg, 'uBrassTex'), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, astroTex);
      gl.uniform1i(gl.getUniformLocation(lampProg, 'uAstroTex'), 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, envTex);
      gl.uniform1i(gl.getUniformLocation(lampProg, 'uEnvTex'), 2);

      const floatY = Math.sin(now * 1.45) * 0.055;
      let shakeX = 0, shakeY = 0;
      if (state.phase === 'summoning') {
        const amp = 0.032 * smoothstep(0.0, 0.35, summonT) * (1 - smoothstep(0.8, 1.15, summonT));
        shakeX = Math.sin(now * 58) * amp;
        shakeY = Math.cos(now * 67) * amp;
      }

      const lampModel = mat4Mul(
        mat4Translate(shakeX, floatY + shakeY, 0),
        mat4Mul(mat4FromQuat(state.quat), mat4Scale(0.92))
      );

      // Project live 3D spout tip & outward tangent for smoke emission
      const spoutLocal = [-1.54, 0.42, 0.0, 1.0];
      const spoutTipLocal = [-2.12, 0.88, 0.0, 1.0];
      const spoutWorld4 = mat4TransformVec4(lampModel, spoutLocal);
      const spoutWorld = new Float32Array([spoutWorld4[0], spoutWorld4[1], spoutWorld4[2]]);
      const spoutClip = mat4TransformVec4(viewProj, spoutWorld4);
      const tipClip = mat4TransformVec4(viewProj, mat4TransformVec4(lampModel, spoutTipLocal));

      if (spoutClip[3] > 0.01) {
        const sx = (spoutClip[0] / spoutClip[3]) * 0.5 + 0.5;
        const sy = 0.5 - (spoutClip[1] / spoutClip[3]) * 0.5;
        state.spoutScreen = [sx, sy];
        if (tipClip[3] > 0.01) {
          const tx = (tipClip[0] / tipClip[3]) * 0.5 + 0.5;
          const ty = 0.5 - (tipClip[1] / tipClip[3]) * 0.5;
          const dx = tx - sx;
          const dy = ty - sy;
          const dl = Math.hypot(dx, dy) || 1;
          state.spoutDirScreen = [dx / dl, dy / dl];
        }
      }

      // Draw Main Lamp
      bindAndDrawLampMesh(lampMesh, lampModel, viewProj, camPos, now, energy, spoutWorld, th.mode);

      // Draw Primary Tilted Gimbal Ring
      const ringSpin = now * (0.28 + energy * 2.4);
      const ring1Local = mat4Mul(
        mat4FromQuat(quatFromAxisAngle([0.62, 0.14, 0.77], 0.92)),
        mat4FromQuat(quatFromAxisAngle([0, 1, 0], ringSpin))
      );
      bindAndDrawLampMesh(ring1Mesh, mat4Mul(lampModel, ring1Local), viewProj, camPos, now, energy, spoutWorld, th.mode);

      // Draw Secondary Outer Gimbal Ring
      const ring2Local = mat4Mul(
        mat4FromQuat(quatFromAxisAngle([-0.55, 0.20, 0.81], 1.12)),
        mat4FromQuat(quatFromAxisAngle([0, 1, 0], -ringSpin * 0.65))
      );
      bindAndDrawLampMesh(ring2Mesh, mat4Mul(lampModel, ring2Local), viewProj, camPos, now, energy, spoutWorld, th.mode);
    }

    // --- PASS 2: VOLUMETRIC SMOKE & EMBER VFX CANVAS ---
    renderSmokeLayer(dt, now, summonT, energy, th);
  }

  function renderSmokeLayer(dt, now, summonT, energy, th) {
    const W = smokeCanvas.width;
    const H = smokeCanvas.height;
    const dpr = state.dpr;
    smokeCtx.clearRect(0, 0, W, H);

    const smokeSprites = ensureThemeSmoke(th.id);

    smokeCtx.save();
    smokeCtx.scale(dpr, dpr);

    const vw = state.width;
    const vh = state.height;
    const sx = state.spoutScreen[0] * vw;
    const sy = state.spoutScreen[1] * vh;

    // 1. Subtle Idle Mystical Spout Glow + Curling Wisps
    if (state.phase === 'idle' || (state.phase === 'summoning' && summonT < 1.05)) {
      const glowRadius = (64 + energy * 165) * (0.94 + 0.06 * Math.sin(now * 3.6));
      const grad = smokeCtx.createRadialGradient(sx, sy, 2, sx, sy, glowRadius);
      grad.addColorStop(0, `rgba(${th.glowCore}, ${0.34 + energy * 0.42})`);
      grad.addColorStop(0.28, `rgba(${th.glowOuter}, ${0.26 + energy * 0.34})`);
      grad.addColorStop(1, `rgba(${th.glowOuter}, 0)`);
      smokeCtx.globalCompositeOperation = 'lighter';
      smokeCtx.fillStyle = grad;
      smokeCtx.beginPath();
      smokeCtx.arc(sx, sy, glowRadius, 0, Math.PI * 2);
      smokeCtx.fill();

      // Emit idle wisps tracking the live rotated 3D spout tip
      wispTimer += dt * (1.0 + state.rubEnergy * 2.5);
      if (state.phase === 'idle' && wispTimer > 0.24 && idleWisps.length < 20) {
        wispTimer = 0;
        idleWisps.push({
          x: sx + (Math.random() - 0.5) * 10,
          y: sy + (Math.random() - 0.5) * 10,
          vx: state.spoutDirScreen[0] * (22 + Math.random() * 18) + (Math.random() - 0.5) * 14,
          vy: state.spoutDirScreen[1] * (24 + Math.random() * 18) - 24,
          size0: 46 + Math.random() * 24,
          size1: 165 + Math.random() * 85,
          rot: (Math.random() - 0.5) * 0.7,
          rotSpd: (Math.random() - 0.5) * 0.35,
          life: 0,
          maxLife: 2.4 + Math.random() * 1.4,
          useWisp: Math.random() < 0.72,
        });
      }

      for (let i = idleWisps.length - 1; i >= 0; i--) {
        const w = idleWisps[i];
        w.life += dt;
        if (w.life >= w.maxLife) {
          idleWisps.splice(i, 1);
          continue;
        }
        const p = w.life / w.maxLife;
        w.x += (w.vx + Math.sin(now * 2.1 + i) * 16) * dt;
        w.y += w.vy * dt;
        w.vy -= 8 * dt;
        w.rot += w.rotSpd * dt;

        const sprite = w.useWisp ? smokeSprites.wisp || smokeSprites.plume : smokeSprites.plume;
        if (sprite) {
          const sz = w.size0 + (w.size1 - w.size0) * p;
          const alpha = Math.sin(p * Math.PI) * (0.40 + state.rubEnergy * 0.24);
          smokeCtx.save();
          smokeCtx.translate(w.x, w.y);
          smokeCtx.rotate(w.rot);
          smokeCtx.globalAlpha = alpha;
          smokeCtx.globalCompositeOperation = 'screen';
          smokeCtx.drawImage(sprite, -sz * 0.5, -sz * 0.5, sz, sz);
          smokeCtx.restore();
        }
      }
    }

    // 2. Shockwave Ring on Double-Tap / Double-Click Summon
    if (state.phase === 'summoning' && summonT < 0.95) {
      const p = summonT / 0.95;
      const maxR = Math.hypot(vw, vh) * 0.72;
      const r = 18 + maxR * (1 - Math.pow(1 - p, 3));
      smokeCtx.save();
      smokeCtx.globalCompositeOperation = 'lighter';
      smokeCtx.strokeStyle = `rgba(${th.shock1}, ${(1 - p) * 0.68})`;
      smokeCtx.lineWidth = 3.5 * (1 - p) + 0.5;
      smokeCtx.beginPath();
      smokeCtx.arc(sx, sy, r, 0, Math.PI * 2);
      smokeCtx.stroke();

      smokeCtx.strokeStyle = `rgba(${th.shock2}, ${(1 - p) * 0.52})`;
      smokeCtx.lineWidth = 2.0 * (1 - p) + 0.4;
      smokeCtx.beginPath();
      smokeCtx.arc(sx, sy, r * 0.82, 0, Math.PI * 2);
      smokeCtx.stroke();
      smokeCtx.restore();
    }

    // 3. Full-Screen Volumetric Smoke Eruption & Parting Reveal
    if (state.phase === 'summoning' || state.phase === 'revealing') {
      const veilIn = smoothstep(0.62, 1.15, summonT);
      const veilOut = 1 - smoothstep(1.36, 2.22, summonT);
      const veilAlpha = veilIn * veilOut;

      if (veilAlpha > 0.005) {
        const bgGrad = smokeCtx.createRadialGradient(
          vw * 0.5, vh * 0.5, 20,
          vw * 0.5, vh * 0.5, Math.hypot(vw, vh) * 0.62
        );
        bgGrad.addColorStop(0, `rgba(${th.veil0}, ${veilAlpha * 0.96})`);
        bgGrad.addColorStop(0.55, `rgba(${th.veil1}, ${veilAlpha * 0.98})`);
        bgGrad.addColorStop(1, `rgba(${th.veil2}, ${veilAlpha * 0.98})`);
        smokeCtx.globalCompositeOperation = 'source-over';
        smokeCtx.fillStyle = bgGrad;
        smokeCtx.fillRect(0, 0, vw, vh);
      }

      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < eruptionClouds.length; i++) {
          const c = eruptionClouds[i];
          const isDark = c.kind === 'dark';
          if ((pass === 0 && !isDark) || (pass === 1 && isDark)) continue;

          const t = summonT - c.delay;
          if (t <= 0) continue;

          const expandT = Math.min(1, t / 0.82);
          const easeExp = 1 - Math.pow(1 - expandT, 3);
          const partT = smoothstep(1.22, 2.55, summonT);
          const easePart = partT * partT;

          const swirlAmp = Math.sin(expandT * Math.PI) * c.swirl * (1 - partT);
          const px = c.x0 + (c.tx - c.x0) * easeExp + (c.outX - c.tx) * easePart + Math.cos(t * 2.2 + i) * swirlAmp * 0.25;
          const py = c.y0 + (c.ty - c.y0) * easeExp + (c.outY - c.ty) * easePart + Math.sin(t * 2.0 + i) * swirlAmp * 0.25;

          const sz = c.size0 + (c.sizePeak - c.size0) * easeExp + c.sizePeak * 0.35 * easePart;
          const fadeIn = smoothstep(0.0, 0.24, t);
          const fadeOut = 1 - smoothstep(1.38, 2.58, summonT);
          const alpha = c.alphaPeak * fadeIn * fadeOut;

          if (alpha <= 0.005) continue;

          const sprite =
            c.kind === 'dark'
              ? smokeSprites.darkPlume || smokeSprites.plume
              : c.kind === 'wisp'
                ? smokeSprites.wisp || smokeSprites.plume
                : smokeSprites.plume;

          smokeCtx.save();
          smokeCtx.translate(px, py);
          smokeCtx.rotate(c.rot0 + c.rotSpeed * t);
          smokeCtx.globalAlpha = alpha;
          smokeCtx.globalCompositeOperation = isDark ? 'source-over' : 'screen';

          if (sprite) {
            smokeCtx.drawImage(sprite, -sz * 0.5, -sz * 0.5, sz, sz);
          } else {
            const fg = smokeCtx.createRadialGradient(0, 0, 0, 0, 0, sz * 0.5);
            fg.addColorStop(0, isDark ? `rgba(${th.veil0}, 0.9)` : `rgba(${th.glowOuter}, 0.65)`);
            fg.addColorStop(1, `rgba(${th.veil2}, 0)`);
            smokeCtx.fillStyle = fg;
            smokeCtx.beginPath();
            smokeCtx.arc(0, 0, sz * 0.5, 0, Math.PI * 2);
            smokeCtx.fill();
          }
          smokeCtx.restore();
        }
      }
    }

    // 4. Shimmering Theme-Matched Embers / Stardust
    smokeCtx.globalCompositeOperation = 'lighter';
    for (let i = embers.length - 1; i >= 0; i--) {
      const m = embers[i];
      m.life += dt;
      if (m.life >= m.maxLife) {
        embers.splice(i, 1);
        continue;
      }
      const p = m.life / m.maxLife;
      m.vx *= Math.pow(0.28, dt);
      m.vy = m.vy * Math.pow(0.35, dt) - 34 * dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;

      const alpha = Math.sin(p * Math.PI) * 0.92;
      smokeCtx.fillStyle = m.gold
        ? `rgba(${th.emberA}, ${alpha})`
        : `rgba(${th.emberB}, ${alpha})`;
      smokeCtx.beginPath();
      smokeCtx.arc(m.x, m.y, m.size * (1 - p * 0.4), 0, Math.PI * 2);
      smokeCtx.fill();
    }

    smokeCtx.restore();
  }

  requestAnimationFrame(renderFrame);
})();
