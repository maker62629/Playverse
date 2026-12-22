'use strict';
// =====================================================================
//  TRACK: centre line, hills, racing line, kerbs, run-off, barriers (the shape data and the driving surface)
//  side +1 = driver's left, -1 = driver's right. Offsets are metres from the centre line.
// =====================================================================
const STEP = 2, KERB_W = 1.6, CH = 64;           // sample spacing, kerb width, samples per drawable chunk
let TR = null, E = null, trackId = -1, N = 0, W = 14, LEN = 0, world = null;
let px, py, pz, tx, tz, rx, rz, curv, line, vmax, brakeI, kerbL, kerbR, limL, limR, runL, runR, hash = null, crossings = [], bridge, S1 = 0, S2 = 0, pitSide = 1, hasElev = false;
const kerbA = s => s > 0 ? kerbL : kerbR, limA = s => s > 0 ? limL : limR, runA = s => s > 0 ? runL : runR;
const SURF = { ROAD: 0, KERB: 1, GRASS: 2, GRAVEL: 3, TARMAC: 4, STREET: 5 };
const wrapA = a => { while (a > Math.PI) a -= 6.283185307; while (a < -Math.PI) a += 6.283185307; return a; };
const mod = i => (i % N + N) % N;
const idxDist = (a, b) => { const d = Math.abs(a - b); return Math.min(d, N - d); };

// how each kind of place looks. run: what is beyond the kerbs, bar: barrier, trees: [species...], amp/len: hills, far: skyline mountains
const ENVS = {
  desert:      { ground: 'sand',  tint: [0.62, 0.52, 0.40], run: 'tarmac', runIn: 9,  runOut: 32, bar: 'armco', trees: ['palm'], dens: 0.10, amp: 9,  len: 300, far: 60,  farC: [0.42, 0.34, 0.26], paint: [[0.62, 0.05, 0.09], [0.86, 0.86, 0.84]] },
  coastcity:   { ground: 'sand',  tint: [0.60, 0.54, 0.45], run: 'street', runIn: 1.4, runOut: 5, bar: 'wall',  trees: ['palm'], dens: 0.5, amp: 0, len: 300, far: 0, city: 'modern', paint: [[0.02, 0.32, 0.20], [0.9, 0.9, 0.88]] },
  park:        { ground: 'grass', tint: [0.92, 0.98, 0.80], run: 'gravel', runIn: 5,  runOut: 13, bar: 'wall',  trees: ['broad', 'gum', 'palm'], dens: 1.0, amp: 4, len: 500, far: 40, skyline: 'tower', paint: [[0.03, 0.16, 0.42], [0.85, 0.65, 0.05]] },
  hills:       { ground: 'grass', tint: [0.86, 0.98, 0.72], run: 'gravel', runIn: 8,  runOut: 24, bar: 'armco', trees: ['broad', 'pine'], dens: 1.0, amp: 26, len: 640, far: 330, paint: [[0.62, 0.04, 0.05], [0.88, 0.88, 0.86]] },
  modern:      { ground: 'grass', tint: [0.86, 0.92, 0.72], run: 'tarmac', runIn: 11, runOut: 36, bar: 'armco', trees: ['broad'], dens: 0.55, amp: 5, len: 600, far: 0, skyline: 'mid', paint: [[0.62, 0.04, 0.05], [0.05, 0.22, 0.55]] },
  palms:       { ground: 'grass', tint: [0.86, 1.00, 0.70], run: 'street', runIn: 3,  runOut: 10, bar: 'wall',  trees: ['palm', 'broad'], dens: 0.7, amp: 0, len: 500, far: 0, skyline: 'mid', paint: [[0.02, 0.55, 0.55], [0.92, 0.42, 0.30]] },
  island:      { ground: 'grass', tint: [0.88, 1.00, 0.74], run: 'grass',  runIn: 3,  runOut: 8,  bar: 'wall',  trees: ['broad', 'pine'], dens: 1.5, amp: 3, len: 420, far: 90, skyline: 'tower', paint: [[0.62, 0.04, 0.05], [0.88, 0.88, 0.86]] },
  riviera:     { ground: 'grass', tint: [0.80, 0.86, 0.62], run: 'street', runIn: 1.1, runOut: 3.2, bar: 'armco', trees: ['cypress', 'palm', 'stone'], dens: 0.6, amp: 90, len: 700, far: 620, city: 'riviera', paint: [[0.62, 0.04, 0.05], [0.88, 0.88, 0.86]] },
  scrub:       { ground: 'grass', tint: [1.16, 1.02, 0.66], run: 'tarmac', runIn: 9,  runOut: 30, bar: 'armco', trees: ['stone', 'bush', 'broad'], dens: 0.7, amp: 22, len: 520, far: 170, paint: [[0.05, 0.20, 0.52], [0.62, 0.04, 0.05]] },
  fields:      { ground: 'grass', tint: [0.88, 1.00, 0.70], run: 'tarmac', runIn: 11, runOut: 34, bar: 'armco', trees: ['broad', 'bush'], dens: 0.75, amp: 7, len: 700, far: 60, paint: [[0.03, 0.10, 0.40], [0.62, 0.04, 0.05]] },
  alps:        { ground: 'grass', tint: [0.86, 1.06, 0.62], run: 'gravel', runIn: 9,  runOut: 26, bar: 'armco', trees: ['pine', 'pine', 'broad'], dens: 1.3, amp: 55, len: 700, far: 1050, snow: true, paint: [[0.62, 0.04, 0.05], [0.88, 0.88, 0.86]] },
  forest:      { ground: 'grass', tint: [0.72, 0.88, 0.62], run: 'gravel', runIn: 7,  runOut: 22, bar: 'armco', trees: ['pine', 'pine', 'broad'], dens: 2.6, amp: 48, len: 620, far: 240, paint: [[0.62, 0.04, 0.05], [0.80, 0.56, 0.02]] },
  woods:       { ground: 'grass', tint: [0.84, 0.94, 0.66], run: 'gravel', runIn: 7,  runOut: 26, bar: 'armco', trees: ['broad', 'broad', 'pine'], dens: 2.4, amp: 5, len: 600, far: 520, paint: [[0.01, 0.30, 0.12], [0.62, 0.04, 0.05]] },
  citydry:     { ground: 'grass', tint: [1.20, 1.00, 0.66], run: 'street', runIn: 3,  runOut: 10, bar: 'wall',  trees: ['stone', 'cypress'], dens: 0.5, amp: 10, len: 480, far: 300, skyline: 'mid', city: 'sparse', paint: [[0.60, 0.04, 0.05], [0.84, 0.60, 0.03]] },
  oldcity:     { ground: 'sand',  tint: [0.58, 0.53, 0.46], run: 'street', runIn: 1.2, runOut: 4.5, bar: 'wall', trees: ['stone', 'cypress'], dens: 0.4, amp: 0, len: 480, far: 150, city: 'stone', skyline: 'mid', paint: [[0.02, 0.36, 0.52], [0.62, 0.04, 0.05]] },
  tropicalcity:{ ground: 'grass', tint: [0.80, 0.98, 0.68], run: 'street', runIn: 1.4, runOut: 5, bar: 'wall',  trees: ['broad', 'palm'], dens: 0.9, amp: 0, len: 480, far: 0, city: 'glass', skyline: 'tower', paint: [[0.62, 0.04, 0.05], [0.88, 0.88, 0.86]] },
  citypark:    { ground: 'grass', tint: [0.90, 0.98, 0.68], run: 'tarmac', runIn: 6,  runOut: 18, bar: 'armco', trees: ['broad', 'palm'], dens: 0.9, amp: 9, len: 520, far: 280, skyline: 'dense', paint: [[0.01, 0.34, 0.14], [0.80, 0.62, 0.03]] },
  vegas:       { ground: 'sand',  tint: [0.55, 0.47, 0.38], run: 'street', runIn: 1.6, runOut: 6, bar: 'wall',  trees: ['palm'], dens: 0.45, amp: 0, len: 480, far: 700, city: 'casino', paint: [[0.45, 0.04, 0.40], [0.80, 0.62, 0.05]] },
  marina:      { ground: 'sand',  tint: [0.62, 0.55, 0.44], run: 'tarmac', runIn: 6,  runOut: 20, bar: 'armco', trees: ['palm'], dens: 0.6, amp: 0, len: 300, far: 0, skyline: 'mid', paint: [[0.02, 0.30, 0.55], [0.72, 0.62, 0.40]] }
};

function Grid(c) { this.c = c; this.m = new Map(); }
Grid.prototype = {
  k(a, b) { return a * 73856093 ^ b * 19349663; },
  add(x, z, v) { const k = this.k(Math.floor(x / this.c), Math.floor(z / this.c)); let a = this.m.get(k); if (!a) this.m.set(k, a = []); a.push(v); },
  near(x, z, r, fn) { const c = this.c, x1 = Math.floor((x + r) / c), z1 = Math.floor((z + r) / c); for (let i = Math.floor((x - r) / c); i <= x1; i++) for (let j = Math.floor((z - r) / c); j <= z1; j++) { const a = this.m.get(this.k(i, j)); if (a) for (let q = 0; q < a.length; q++) fn(a[q]); } }
};

function buildShape(id) {
  trackId = id; TR = TRACKS[id]; E = Object.assign({}, ENVS[TR.env]); W = TR.w;
  // smooth curve through the outline, evenly spaced
  const cp = []; for (let i = 0; i < TR.p.length; i += 2) cp.push(new THREE.Vector3(TR.p[i], 0, TR.p[i + 1]));
  const cv = new THREE.CatmullRomCurve3(cp, true, 'centripetal'); cv.arcLengthDivisions = Math.max(2000, cp.length * 60);
  const M = Math.round(cv.getLength()), raw = cv.getSpacedPoints(M), sx = new Float64Array(M), sz = new Float64Array(M);
  for (let i = 0; i < M; i++) { sx[i] = raw[i].x; sz[i] = raw[i].z; }
  for (let q = 0; q < 3; q++) { const a = sx.slice(), b = sz.slice(); for (let i = 0; i < M; i++) { let X = 0, Z = 0; for (let k = -3; k <= 3; k++) { const j = (i + k + M) % M; X += a[j]; Z += b[j]; } sx[i] = X / 7; sz[i] = Z / 7; } }
  const cum = new Float64Array(M + 1); for (let i = 0; i < M; i++) { const j = (i + 1) % M; cum[i + 1] = cum[i] + Math.hypot(sx[j] - sx[i], sz[j] - sz[i]); }
  LEN = cum[M]; N = Math.round(LEN / STEP);
  const F = () => new Float32Array(N); px = F(); py = F(); pz = F(); tx = F(); tz = F(); rx = F(); rz = F(); curv = F(); line = F(); vmax = F(); brakeI = F();
  for (let i = 0, k = 0; i < N; i++) { const d = i * LEN / N; while (k < M - 1 && cum[k + 1] < d) k++; const f = (d - cum[k]) / Math.max(1e-9, cum[k + 1] - cum[k]), j = (k + 1) % M; px[i] = lerp(sx[k], sx[j], f); pz[i] = lerp(sz[k], sz[j], f); }
  for (let i = 0; i < N; i++) { const a = mod(i - 1), b = mod(i + 1); let x = px[b] - px[a], z = pz[b] - pz[a]; const l = Math.hypot(x, z) || 1; x /= l; z /= l; tx[i] = x; tz[i] = z; rx[i] = z; rz[i] = -x; }
  hash = new Grid(30); for (let i = 0; i < N; i++) hash.add(px[i], pz[i], i);
  buildHeights();
  for (let i = 0; i < N; i++) { const a = mod(i - 4), b = mod(i + 4); curv[i] = wrapA(Math.atan2(tx[b], tz[b]) - Math.atan2(tx[a], tz[a])) / (8 * STEP); }
  buildLine(); buildEdges();
  const snap = t => { let b = t, bs = 1e9; for (let k = -Math.round(N * 0.06); k <= N * 0.06; k++) { let c = 0; for (let q = -15; q <= 15; q += 3) c = Math.max(c, Math.abs(curv[mod(t + k + q)])); const s = c * 4000 + Math.abs(k) / N * 40; if (s < bs) { bs = s; b = mod(t + k); } } return b; };
  S1 = snap(Math.round(N / 3)); S2 = snap(Math.round(2 * N / 3));
}
function boxS(a, r, n, mask) { for (let q = 0; q < n; q++) { const c = a.slice(); for (let i = 0; i < N; i++) { if (mask && !mask[i]) continue; let s = 0; for (let k = -r; k <= r; k++) s += c[mod(i + k)]; a[i] = s / (2 * r + 1); } } }
function buildHeights() {
  hasElev = !!TR.elev;
  if (hasElev) {
    const p = TR.elev, n = p.length, X = p.map(q => q[0]), Y = p.map(q => q[1]), d = [], m = new Array(n).fill(0);
    for (let k = 0; k < n - 1; k++) d.push((Y[k + 1] - Y[k]) / (X[k + 1] - X[k]));
    for (let k = 1; k < n - 1; k++) m[k] = d[k - 1] * d[k] <= 0 ? 0 : 2 * d[k - 1] * d[k] / (d[k - 1] + d[k]);
    m[0] = m[n - 1] = (d[0] + d[n - 2]) / 2;
    for (let i = 0; i < N; i++) { const s = i / N * TR.len; let k = 0; while (k < n - 2 && X[k + 1] < s) k++; const h = X[k + 1] - X[k], t = clamp((s - X[k]) / h, 0, 1), t2 = t * t, t3 = t2 * t; py[i] = (2 * t3 - 3 * t2 + 1) * Y[k] + (t3 - 2 * t2 + t) * h * m[k] + (3 * t2 - 2 * t3) * Y[k + 1] + (t3 - t2) * h * m[k + 1]; }
    boxS(py, 8, 3);
  } else py.fill(0);
  // where the lap crosses over itself (Suzuka) the later road is lifted onto a bridge
  crossings = []; bridge = new Uint8Array(N); const lift = new Float32Array(N);
  for (let i = 0; i < N; i++) hash.near(px[i], pz[i], 6, j => {
    if (j >= i || idxDist(i, j) < 80) return; const a = mod(i + 1), b = mod(j + 1), x1 = px[a] - px[i], z1 = pz[a] - pz[i], x2 = px[b] - px[j], z2 = pz[b] - pz[j], den = x1 * z2 - z1 * x2; if (Math.abs(den) < 1e-9) return;
    const ex = px[j] - px[i], ez = pz[j] - pz[i], t = (ex * z2 - ez * x2) / den, u = (ex * z1 - ez * x1) / den; if (t < 0 || t >= 1 || u < 0 || u >= 1) return;
    crossings.push([i, j]); const need = 8.5 - (py[i] - py[j]); if (need <= 0) return; hasElev = true; const fl = Math.ceil((W / 2 + 9) / 0.8 / STEP);
    for (let k = -(fl + 130); k <= fl + 130; k++) { const e = Math.max(0, Math.abs(k) - fl), f = 0.5 + 0.5 * Math.cos(Math.PI * e / 130); lift[mod(i + k)] = Math.max(lift[mod(i + k)], need * f); }
  });
  for (let i = 0; i < N; i++) py[i] += lift[i];
  crossings.forEach(c => c.forEach(m => { for (let k = -60; k <= 60; k++) bridge[mod(m + k)] = 1; }));
  if (hasElev) {
    boxS(py, 4, 2); const cap = TR.cc === 'BEL' ? 0.14 : 0.095, g = new Uint8Array(N);
    for (let q = 0; q < 70; q++) { g.fill(0); let w = 0; for (let i = 0; i < N; i++) { const s = Math.abs(py[mod(i + 3)] - py[mod(i - 3)]) / (6 * STEP); w = Math.max(w, s); if (s > cap) for (let k = -14; k <= 14; k++) g[mod(i + k)] = 1; } for (let i = 0; i < N; i++) if (lift[i] > 0.5) g[i] = 0; if (w <= cap) break; boxS(py, 6, 1, g); }
  }
  let mn = 1e9; for (let i = 0; i < N; i++) mn = Math.min(mn, py[i]); for (let i = 0; i < N; i++) py[i] -= mn;
}
// the fastest path: relax a line across the road until it is as straight as the edges allow, then work out speeds
function buildLine() {
  const lim = W / 2 - 1.25;
  [40, 24, 14, 8, 5, 3].forEach((k, q) => { for (let it = 0; it < 90 - q * 8; it++) for (let i0 = 0; i0 < N; i0++) { const i = it & 1 ? i0 : N - 1 - i0, a = mod(i - k), b = mod(i + k); const ax = px[a] + rx[a] * line[a], az = pz[a] + rz[a] * line[a], bx = px[b] + rx[b] * line[b], bz = pz[b] + rz[b] * line[b]; const dx = bx - ax, dz = bz - az, den = rx[i] * dz - rz[i] * dx; if (Math.abs(den) < 1e-3) continue; const o = ((ax - px[i]) * dz - (az - pz[i]) * dx) / den; if (o !== o || Math.abs(o) > 90) continue; line[i] = clamp(line[i] + (o - line[i]) * 0.5, -lim, lim); } });
  boxS(line, 4, 2);
  const X = i => px[i] + rx[i] * line[i], Z = i => pz[i] + rz[i] * line[i], c = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = mod(i - 4), b = mod(i + 4), h1 = Math.atan2(X(i) - X(a), Z(i) - Z(a)), h2 = Math.atan2(X(b) - X(i), Z(b) - Z(i)); c[i] = Math.abs(wrapA(h2 - h1)) / (4 * STEP); }
  boxS(c, 3, 1);
  lineK = c; buildSpeeds(1);
}
let lineK = null, guideMesh = null;
function buildSpeeds(g) {   // g = grip, 1 when dry
  const c = lineK;
  for (let i = 0; i < N; i++) { const k = Math.max(c[i], 1e-5); let v = 95; for (let q = 0; q < 6; q++) v = Math.min(95, Math.sqrt((22 + 0.33 * v) * 0.96 * g / k)); vmax[i] = v; }
  for (let q = 0; q < 2; q++) for (let i = N - 1; i >= 0; i--) { const n = vmax[mod(i + 1)], a = (23 + 0.24 * n) * (0.55 + 0.45 * g); vmax[i] = Math.min(vmax[i], Math.sqrt(n * n + 2 * a * STEP)); }
  const cap = vmax.slice(); for (let q = 0; q < 2; q++) for (let i = 0; i < N; i++) { const p = vmax[mod(i - 1)], a = Math.min(12.5, 980 / Math.max(p, 5)) - 0.0010 * p * p; vmax[i] = Math.min(cap[i], Math.sqrt(p * p + 2 * Math.max(a, 0) * STEP)); }
  for (let i = 0; i < N; i++) { const a = vmax[mod(i - 2)], b = vmax[mod(i + 2)]; brakeI[i] = clamp((a - b) / STEP / 4 * vmax[i] / 32, 0, 1); }
  boxS(brakeI, 4, 1);
}
// optional painted guide along the fastest line: green to go, red to brake
function buildGuide() {
  const m = patch(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { key: 'guide', util: false, vd: 'attribute vec4 aT; varying vec4 vT;', vm: 'vT = aT;', fd: 'varying vec4 vT;', fc: 'float b = vT.z; vec3 gc = b < 0.35 ? mix(vec3(0.02, 0.75, 0.16), vec3(0.95, 0.62, 0.0), b / 0.35) : mix(vec3(0.95, 0.62, 0.0), vec3(0.95, 0.03, 0.02), min(1.0, (b - 0.35) / 0.3)); float q = fract((vT.y - abs(vT.x) * 1.6) / 5.0); diffuseColor = vec4(gc * 0.9, 0.5 * step(q, 0.62) * smoothstep(0.235, 0.19, abs(vT.x)));' });
  guideMesh = ribbon({ mat: m, k: 2, has: () => true, pos: (i, j) => [line[i] + (j ? 0.24 : -0.24), 0.022], ex: (i, j, a) => [j ? 0.24 : -0.24, a, Math.max(brakeI[i], brakeI[mod(i + 6)]), 0] }); guideMesh.visible = setup.guide;
}
function buildEdges() {
  kerbL = new Uint8Array(N); kerbR = new Uint8Array(N); limL = new Float32Array(N); limR = new Float32Array(N); runL = new Uint8Array(N); runR = new Uint8Array(N);
  const RUN = { grass: SURF.GRASS, gravel: SURF.GRAVEL, tarmac: SURF.TARMAC, street: SURF.STREET }[E.run], street = E.run === 'street';
  const hot = new Float32Array(N), lineC = new Float32Array(N);
  for (let i = 0; i < N; i++) lineC[i] = Math.max(0, Math.abs(curv[i]) - 1 / 600);
  // kerbs where the fast line touches an edge around a corner
  for (let i = 0; i < N; i++) { let near = 0; for (let k = -14; k <= 14; k++) near = Math.max(near, Math.abs(curv[mod(i + k)])); if (near < 1 / 320) continue; for (const s of [1, -1]) if (line[i] * s > W / 2 - 2.5) for (let k = -5; k <= 5; k++) kerbA(s)[mod(i + k)] = 1; }
  // outside of corners: long run-off that starts at braking and lasts past the exit
  const out = [new Float32Array(N), new Float32Array(N)];
  for (let i = 0; i < N; i++) { const c = curv[i]; if (Math.abs(c) < 1 / 260) continue; const s = c > 0 ? 1 : 0, q = Math.min(1, Math.abs(c) * 90) * clamp(vmax[mod(i - 40)] / 70, 0.45, 1.15); for (let k = -12; k <= 26; k++) { const j = mod(i + k), f = q * (1 - Math.abs(k - 6) / 24); out[s][j] = Math.max(out[s][j], f); } }
  for (let i = 0; i < N; i++) for (const s of [1, -1]) {
    const o = out[s > 0 ? 0 : 1][i]; runA(s)[i] = o > 0.22 ? RUN : street ? SURF.STREET : SURF.GRASS;
    limA(s)[i] = W / 2 + KERB_W + lerp(E.runIn, E.runOut, smooth(0, 0.7, o));
  }
  // never reach into a neighbouring part of the lap
  for (let i = 0; i < N; i++) for (const s of [1, -1]) {
    let clr = 1e9; hash.near(px[i], pz[i], 100, j => { if (idxDist(i, j) < 24 || (bridge[i] && bridge[j] && Math.abs(py[i] - py[j]) > 5)) return; const x = px[j] - px[i], z = pz[j] - pz[i], la = (x * rx[i] + z * rz[i]) * s, al = x * tx[i] + z * tz[i]; if (la > 0 && Math.abs(al) < la * 0.9 + 6) clr = Math.min(clr, la); });
    let l = limA(s)[i]; if (clr < 1e9) l = Math.min(l, Math.max(clr / 2 - 0.8, Math.min(clr / 2 - 0.3, W / 2 + 0.7)));
    if (curv[i] * s > 1e-4) l = Math.min(l, Math.max(W / 2 + 1.3, 0.70 / Math.abs(curv[i])));
    limA(s)[i] = Math.max(l, W / 2 + 0.7);
  }
  crossings.forEach(c => { for (let k = -24; k <= 24; k++) for (const s of [1, -1]) { const i = mod(c[0] + k); limA(s)[i] = Math.min(limA(s)[i], W / 2 + 2.2); runA(s)[i] = SURF.TARMAC; } });
  for (const a of [limL, limR]) { for (let q = 0; q < 2; q++) { const c = a.slice(); for (let i = 0; i < N; i++) { let m = c[i]; for (let k = -4; k <= 4; k++) m = Math.min(m, c[mod(i + k)]); a[i] = m; } boxS(a, 4, 1); } }
  // pit lane goes on the side with more room beside the start line
  const room = s => { let m = 1e9; for (let k = -110; k <= 70; k += 5) { const i = mod(k); hash.near(px[i], pz[i], 90, j => { if (idxDist(i, j) < 45) return; const x = px[j] - px[i], z = pz[j] - pz[i], la = (x * rx[i] + z * rz[i]) * s; if (la > 0 && Math.abs(x * tx[i] + z * tz[i]) < 30) m = Math.min(m, la); }); } return m; };
  const a = room(1), b = room(-1); pitSide = a >= b ? 1 : -1; E.pitRoom = Math.max(a, b);
  for (let k = -115; k <= 75; k++) { const i = mod(k), f = smooth(-115, -100, k) * (1 - smooth(60, 75, k)); limA(pitSide)[i] = lerp(limA(pitSide)[i], W / 2 + 2.6, f); if (f > 0.5) { runA(pitSide)[i] = SURF.TARMAC; kerbA(pitSide)[i] = 0; } limA(-pitSide)[i] = Math.max(limA(-pitSide)[i], Math.min(W / 2 + 5, limA(-pitSide)[i] + 3)); }
}
// position beside the track
const at = (i, o, y) => { i = mod(i); return [px[i] + rx[i] * o, py[i] + (y || 0), pz[i] + rz[i] * o]; };

// =====================================================================
//  ribbons: strips of surface that follow the track, cut into chunks so only the visible ones are drawn
// =====================================================================
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
function ribbon(o) {   // o: mat, k columns, pos(i,j)->[offset,height], uv(i,j,along)->[u,v], ex(i,j,along)->[4], has(i), st, cast
  const st = o.st || 1, group = new THREE.Group(), k = o.k;
  for (let c = 0; c * CH < N; c++) {
    const i0 = c * CH, i1 = Math.min(N, i0 + CH); let any = false; for (let i = i0; i < i1; i += st) if (o.has(mod(i))) { any = true; break; } if (!any) continue;
    const rows = []; for (let i = i0; i <= i1; i += st) rows.push(i); if (rows[rows.length - 1] !== i1) rows.push(i1);
    const R = rows.length, P = new Float32Array(R * k * 3), Nn = new Float32Array(R * k * 3), U = new Float32Array(R * k * 2), X = o.ex ? new Float32Array(R * k * 4) : null, I = [];
    const pt = (i, j) => { const q = o.pos(mod(i), j); return at(i, q[0], q[1]); };
    for (let r = 0; r < R; r++) for (let j = 0; j < k; j++) {
      const i = rows[r], v = (r * k + j) * 3, p = pt(i, j); P[v] = p[0]; P[v + 1] = p[1]; P[v + 2] = p[2];
      const f = pt(i + st, j), b = pt(i - st, j); _a.set(f[0] - b[0], f[1] - b[1], f[2] - b[2]); let nx = 0, ny = 0, nz = 0;
      for (const e of [-1, 1]) { if (j + e < 0 || j + e >= k) continue; const q = pt(i, j + e); _b.set((q[0] - p[0]) * e, (q[1] - p[1]) * e, (q[2] - p[2]) * e); if (_b.lengthSq() < 1e-6) continue; _c.crossVectors(_a, _b).normalize(); nx += _c.x; ny += _c.y; nz += _c.z; }
      const l = Math.hypot(nx, ny, nz) || 1; Nn[v] = nx / l; Nn[v + 1] = ny / l; Nn[v + 2] = nz / l;
      const uv = o.uv ? o.uv(mod(i), j, i * STEP) : [0, 0]; U[(r * k + j) * 2] = uv[0]; U[(r * k + j) * 2 + 1] = uv[1]; if (X) { const e = o.ex(mod(i), j, i * STEP); X.set(e, (r * k + j) * 4); }
      if (r < R - 1 && j < k - 1 && o.has(mod(i))) { const a = r * k + j, d = a + k; I.push(a, d, a + 1, a + 1, d, d + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); if (X) g.setAttribute('aT', new THREE.BufferAttribute(X, 4));
    // surfaces whose columns run left to right face up; flip normals for the other direction
    if (o.flip) for (let q = 0; q < Nn.length; q++) Nn[q] *= -1;
    if (o.flip) for (let q = 0; q < I.length; q += 3) { const t = I[q]; I[q] = I[q + 1]; I[q + 1] = t; }
    g.setIndex(I); const m = new THREE.Mesh(g, o.mat); m.receiveShadow = true; m.castShadow = !!o.cast; group.add(m);
  }
  world.add(group); return group;
}

// shader patches shared by the detailed surfaces
const GL_UTIL = `
 vec3 gTone(vec3 c){ float l = dot(c, vec3(0.3, 0.6, 0.1)); return mix(vec3(l) * vec3(1.02, 1.05, 0.72), c, 0.52); }
 float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
 float band(float x, float w, float aa){ return 1.0 - smoothstep(w - aa, w + aa, abs(x)); }
 vec3 bumpN(vec3 n, float h){ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, n), b = cross(n, sx); float d = dot(sx, a); vec3 g = sign(d) * (dFdx(h) * a + dFdy(h) * b); return normalize(abs(d) * n - g); }`;
function patch(m, o) {
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uN: { value: TEX.noise }, uT, uCam, uHype, uWet }, o.uniforms || {});
    sh.vertexShader = (o.vd || '') + '\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vm || '')).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + (o.vn || '')).replace('#include <fog_vertex>', '#include <fog_vertex>\n' + (o.ve || ''));
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uN; uniform float uT, uWet; uniform vec3 uCam;\n' + (o.fd || ''));
    f = f.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + (o.util === false ? '' : GL_UTIL));
    f = f.replace('#include <color_fragment>', '#include <color_fragment>\n float gRough = 0.0; vec3 gEmit = vec3(0.0); float gH = 0.0;\n' + (o.fc || ''));
    f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n if (gRough > 0.0) roughnessFactor = gRough;\n' + (o.fr || ''));
    f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (o.fn || ''));
    f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += gEmit;\n' + (o.fe || ''));
    if (o.fa) f = f.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + o.fa);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => (o.key || '') + (o.fc || '').length + '|' + (o.vm || '').length + '|' + (o.fn || '').length + (o.fd || '').length;
  return m;
}
const V3 = a => new THREE.Vector3(a[0], a[1], a[2]);

function buildRoad() {
  const hw = W / 2, lights = TOD.lights || 0;
  const U = { uHW: { value: hw }, uL: { value: N * STEP }, uP1: { value: V3(E.paint[0]) }, uP2: { value: V3(E.paint[1]) }, uTint: { value: V3(E.tint) }, uLt: { value: lights }, uGr: { value: TEX.grass }, uGv: { value: E.ground === 'sand' ? TEX.sand : TEX.gravel }, uSand: { value: E.ground === 'sand' ? 1 : 0 }, uCon: { value: TEX.concrete } };
  const pool = ' vec3 lightPool(float al){ float a = abs(fract(al / 42.0) - 0.5) * 2.0; return vec3(1.0, 0.95, 0.88) * mix(1.22, 0.74, smoothstep(0.0, 1.0, a)); }\n';
  // ---- the road itself ----
  const road = patch(new THREE.MeshStandardMaterial({ map: TEX.asphalt, normalMap: TEX.asphaltN, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.9, envMapIntensity: 0.75 }), {
    key: 'road', uniforms: U, vd: 'attribute vec4 aT; varying vec4 vT;', vm: 'vT = aT;', fd: 'varying vec4 vT; uniform float uHW, uL, uLt;' + pool,
    fc: `
     float lat = vT.x, al = vT.y, aa = fwidth(lat) + 0.004, ab = fwidth(al) + 0.004, dl = lat - vT.z;
     vec4 n0 = texture2D(uN, vec2(lat, al) / 41.0), n1 = texture2D(uN, vec2(lat, al) / 7.3), st = texture2D(uN, vec2(lat / 2.6, al / 120.0)), s2 = texture2D(uN, vec2(lat / 4.1 + 0.37, al / 210.0));
     vec3 c = diffuseColor.rgb * 1.22 * (0.74 + 0.36 * n0.r) * (0.9 + 0.2 * n1.r);
     float lw = uHW * 2.0 / 3.0, u = (lat + uHW) / lw, lane = floor(u), cell = floor(al / 63.0 + lane * 0.37), fr = fract(al / 63.0 + lane * 0.37) * 63.0;
     float pr = h21(vec2(lane + 3.0, cell)); if (pr > 0.80) { c = mix(c, c * (pr > 0.9 ? 0.70 : 1.2), 0.9); float e = min(fr, 63.0 - fr); c *= 1.0 - 0.5 * band(e + (n1.r - 0.5) * 0.06, 0.05, ab); }
     float seam = abs(fract(u + 0.5) - 0.5) * lw + (n1.b - 0.5) * 0.07; c *= 1.0 - 0.42 * band(seam, 0.028, aa);
     float cr = abs(n0.a - 0.5) + abs(n1.r - 0.5) * 0.10; c *= 1.0 - 0.5 * smoothstep(0.016 + aa * 0.02, 0.004, cr) * smoothstep(0.55, 0.75, n0.b);
     float g = abs(abs(dl) - 0.80);
     float rub = exp(-dl * dl / 3.1) * (0.30 + 0.34 * vT.w) * (0.65 + 0.7 * st.b) + exp(-g * g / 0.06) * (0.10 + 0.30 * vT.w) * (0.6 + 0.8 * s2.b);
     float sk = smoothstep(0.60, 0.70, texture2D(uN, vec2(lat / 1.9 + 0.13, al / 330.0)).b) * smoothstep(3.4, 1.0, abs(dl)) * smoothstep(0.12, 0.5, vT.w); rub += sk * 0.42;
     rub = clamp(rub, 0.0, 0.74); c *= 1.0 - rub; c = mix(c, c * vec3(1.20, 1.14, 1.04), smoothstep(2.6, 6.0, abs(dl)) * 0.75);
     float mar = step(0.90, texture2D(uN, vec2(lat, al) / 1.9).g) * smoothstep(2.2, 3.2, abs(dl)) * smoothstep(6.5, 3.6, abs(dl)) * (1.0 - smoothstep(0.02, 0.09, aa)); c *= 1.0 - 0.55 * mar;
     float worn = 0.70 + 0.30 * smoothstep(0.25, 0.6, n1.g + n0.r * 0.3), p = band(abs(lat) - (uHW - 0.15), 0.09, aa);
     float d = uL - al, k = floor((d - 6.0) / 8.0), f = (d - 6.0) - k * 8.0;
     if (d > 6.0 && k < 22.0) { float cx = (mod(k, 2.0) < 0.5 ? 1.0 : -1.0) * uHW * 0.48, lx = abs(lat - cx); p = max(p, band(f - 0.12, 0.09, ab) * step(lx, 1.38)); p = max(p, band(lx - 1.3, 0.07, aa) * step(f, 1.5)); }
     float chk = 0.0; if (al < 1.6) { vec2 q = floor(vec2(lat, al) / 0.4); chk = 1.0; float w = mod(q.x + q.y, 2.0); c = mix(vec3(0.02), vec3(0.72), w) * worn; }
     c = mix(c, vec3(0.70, 0.71, 0.70) * (1.0 - rub * 0.55), p * worn * 0.93);
     if (uLt > 0.0) c *= mix(vec3(1.0), lightPool(al), uLt);
     gRough = mix(0.93, 0.60, clamp(rub * 1.35, 0.0, 1.0)) - p * 0.25 - (n0.r - 0.5) * 0.12;
     float pud = 0.0; if (uWet > 0.0) { pud = smoothstep(0.80 - uWet * 0.26, 0.92 - uWet * 0.24, texture2D(uN, vec2(lat / 17.0, al / 46.0) + 0.21).r * 0.75 + n1.r * 0.25) * (1.0 - 0.55 * exp(-dl * dl / 4.0)); c *= mix(1.0, 0.52, uWet) * (1.0 - 0.28 * pud); gRough = mix(gRough, mix(0.34, 0.06, pud), uWet); if (uLt > 0.0) { float a2 = abs(fract(al / 42.0) - 0.5) * 2.0; float gz = 1.0 - clamp(normalize(vViewPosition).y, 0.0, 1.0); gEmit = vec3(1.0, 0.93, 0.80) * uLt * uWet * (0.035 + 0.16 * pud) * smoothstep(0.9, 0.0, a2) * (0.5 + 0.9 * st.b) * smoothstep(0.55, 0.95, gz); } }
     diffuseColor.rgb = c;`, fn: 'if (uWet > 0.0) { vec2 rp = vec2(lat, al) * 1.7; float rh = texture2D(uN, rp + vec2(uT * 0.31, uT * 0.17)).g + texture2D(uN, rp * 1.3 - vec2(uT * 0.23, -uT * 0.29)).g; vec3 fl = normalize(mix(normal, nonPerturbedNormal, clamp(0.55 * uWet + pud, 0.0, 1.0))); normal = bumpN(fl, rh * 0.0016 * pud * (1.0 - smoothstep(0.01, 0.08, aa))); }' });
  const cols = [-hw, -hw * 0.66, -hw * 0.33, 0, hw * 0.33, hw * 0.66, hw];
  ribbon({ mat: road, k: 7, has: () => true, pos: (i, j) => [cols[j], 0], uv: (i, j, a) => [cols[j] / 1.1, a / 1.1], ex: (i, j, a) => [cols[j], a, line[i], brakeI[i]], flip: false });
  // ---- run-off, one ribbon per side; the ground type is chosen per pixel so edges look natural ----
  const verge = patch(new THREE.MeshStandardMaterial({ map: TEX.asphalt, roughness: 0.95, envMapIntensity: 0.7, side: THREE.DoubleSide }), {
    key: 'verge', uniforms: U, vd: 'attribute vec4 aT; varying vec4 vT; varying vec2 vW;', vm: 'vT = aT; vW = position.xz;', fd: 'varying vec4 vT; varying vec2 vW; uniform float uHW, uLt, uSand; uniform vec3 uP1, uP2, uTint; uniform sampler2D uGr, uGv, uCon;' + pool,
    fc: `
     float d = vT.x, al = vT.y, ty = floor(vT.z + 0.5), w = vT.w, aa = fwidth(d) + 0.004, ab = fwidth(al) + 0.004;
     vec4 n0 = texture2D(uN, vW / 47.0), n1 = texture2D(uN, vW / 6.1), n2 = texture2D(uN, vW / 160.0);
     vec3 gr = (uSand > 0.5 ? texture2D(uGv, vW / 3.1).rgb * uTint * 1.05 : gTone(texture2D(uGr, vW / 2.3).rgb) * uTint * (1.45 + 0.75 * (n0.r - 0.5) + 0.6 * (n2.r - 0.5)));
     if (uSand < 0.5) { float mow = smoothstep(-0.12, 0.12, sin(al * 0.785)); gr *= 0.88 + 0.24 * mow; gr = mix(gr, gr * vec3(1.25, 1.02, 0.72), smoothstep(0.55, 0.85, n0.b) * 0.5); gr = mix(gr, vec3(0.20, 0.15, 0.09) * (0.6 + 0.8 * n1.r), smoothstep(0.75, 0.05, d + (n1.r - 0.5) * 0.9) * 0.75); }
     vec3 c = gr; gRough = 0.96;
     vec3 tar = diffuseColor.rgb * (0.95 + 0.42 * n0.r) * 1.12;
     if (ty == 3.0) { float a = smoothstep(1.0, 1.25, d + (n1.r - 0.5) * 0.8) * smoothstep(0.7, 1.1, w - d + (n1.r - 0.5) * 1.1); vec3 gv = texture2D(uGv, vW / 1.7).rgb * (0.82 + 0.4 * n0.r) * (0.93 + 0.10 * sin(d * 5.2 + n0.r * 3.0)); c = mix(gr, gv, a); }
     else if (ty == 4.0) {
       float wv = 0.75 + 0.25 * smoothstep(0.3, 0.6, n1.g + n0.r * 0.3); c = tar;
       c = mix(c, uP1 * wv * 0.92, step(d, 1.6) * 0.95); c = mix(c, uP2 * wv * 0.85, band(d - 1.75, 0.15, aa) * 0.95);
       float sp = fract((al + d * 0.9) / 9.0); float s = smoothstep(0.0, ab * 0.12, sp) * smoothstep(0.42 + ab * 0.12, 0.42, sp); c = mix(c, mix(uP1, uP2, step(0.5, fract(al / 72.0))) * wv * 0.72, s * step(2.6, d) * step(d, w * 0.62) * 0.82);
       float ed = smoothstep(0.0, 0.5, w - 1.6 - d + (n1.r - 0.5) * 0.4); c = mix(gr, c, ed); gRough = 0.86; }
     else if (ty == 5.0) { c = mix(tar * 1.05, texture2D(uCon, vW / 4.0).rgb * 0.42, 0.45); c *= 0.82 + 0.3 * n1.r; c = mix(c, uP1 * 0.8, step(d, 0.9) * step(4.0, w) * 0.85); c *= 1.0 - 0.45 * smoothstep(0.9, 0.0, w - d); gRough = 0.84; }
     c *= 1.0 - 0.32 * smoothstep(0.8, 0.0, w - d);
     if (uLt > 0.0) c *= mix(vec3(1.0), lightPool(al), uLt * 0.9);
     if (uWet > 0.0) { c *= mix(1.0, ty >= 4.0 ? 0.55 : 0.74, uWet); if (ty >= 4.0) gRough = mix(gRough, mix(0.38, 0.09, smoothstep(0.5, 0.7, n0.r * 0.7 + n1.r * 0.3)), uWet); }
     diffuseColor.rgb = c;`,
    fn: ' normal = bumpN(normal, (n1.r * 0.05 + texture2D(uN, vW / 0.9).g * 0.012) * (1.0 - smoothstep(0.02, 0.12, aa)));' });
  const F = [0, 0.12, 0.4, 0.75, 1];
  for (const s of [1, -1]) {
    const base = i => W / 2 + (kerbA(s)[i] ? KERB_W : 0), wd = i => Math.max(0.1, limA(s)[i] - W / 2);
    ribbon({ mat: verge, k: 5, flip: s < 0, has: () => true, pos: (i, j) => { const b = W / 2 - 0.02; return [s * lerp(b, limA(s)[i], F[j]), j === 0 ? -0.004 : -0.012 - (runA(s)[i] === SURF.GRAVEL ? 0.03 : 0)]; }, uv: (i, j, a) => [(W / 2 + F[j] * wd(i)) * s / 1.6, a / 1.6], ex: (i, j, a) => [F[j] * wd(i), a, runA(s)[i], wd(i)] });
  }
  // ---- kerbs: raised, ribbed, painted, with rubber marks ----
  const kerb = patch(new THREE.MeshStandardMaterial({ roughness: 0.62, envMapIntensity: 0.8 }), {
    key: 'kerb', uniforms: Object.assign({ uK1: { value: V3(TR.cc === 'ITA' || TR.cc === 'MEX' ? [0.01, 0.30, 0.10] : [0.62, 0.022, 0.028]) }, uK2: { value: V3(TR.cc === 'BEL' ? [0.78, 0.50, 0.02] : [0.78, 0.78, 0.76]) } }, U), vd: 'attribute vec4 aT; varying vec4 vT; varying vec2 vW;', vm: 'vT = aT; vW = position.xz;', fd: 'varying vec4 vT; varying vec2 vW; uniform vec3 uK1, uK2; uniform float uLt;' + pool,
    fc: `float al = vT.y, d = vT.x, ab = fwidth(al) + 0.003; float q = abs(fract(al / 3.2) - 0.5) * 3.2; float w = smoothstep(0.8 - ab, 0.8 + ab, q); vec4 n1 = texture2D(uN, vW / 3.3), n0 = texture2D(uN, vW / 0.8);
      vec3 c = mix(uK1, uK2, w) * (0.80 + 0.28 * n1.r); c = mix(c, vec3(0.045), clamp(smoothstep(0.52, 0.8, texture2D(uN, vec2(d / 1.1, al / 40.0)).b) * 0.72 * smoothstep(1.5, 0.2, d) + smoothstep(0.80, 0.95, n0.g) * 0.4, 0.0, 0.85));
      float rib = fract(al / 0.4); gH = (smoothstep(0.0, 0.62, rib) - smoothstep(0.72, 1.0, rib)) * 0.022 * smoothstep(0.1, 0.35, d) * (1.0 - smoothstep(0.05, 0.22, ab)); c *= 1.0 - 0.28 * smoothstep(0.80, 0.98, rib) * (1.0 - smoothstep(0.05, 0.22, ab));
      if (uLt > 0.0) c *= mix(vec3(1.0), lightPool(al), uLt); diffuseColor.rgb = c * mix(1.0, 0.72, uWet); gRough = mix(0.55 + 0.25 * n1.r, 0.20, uWet);`, fn: 'normal = bumpN(normal, gH);' });
  const KP = [[-0.02, 0.002], [0.22, 0.034], [0.85, 0.062], [KERB_W - 0.2, 0.075], [KERB_W - 0.2, 0.075], [KERB_W, -0.03]];
  for (const s of [1, -1]) {
    const f = i => { let m = 1; for (let k = 1; k <= 3; k++) if (!kerbA(s)[mod(i + k)] || !kerbA(s)[mod(i - k)]) { m = Math.min(m, k / 4); } return m; };
    ribbon({ mat: kerb, k: 6, flip: s < 0, has: i => kerbA(s)[i] && kerbA(s)[mod(i + 1)], pos: (i, j) => [s * (W / 2 + KP[j][0]), KP[j][1] * (KP[j][1] > 0 ? f(i) : 1)], ex: (i, j, a) => [KP[j][0], a, 0, 0] });
  }
}
