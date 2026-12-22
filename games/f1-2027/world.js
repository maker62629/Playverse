'use strict';
// =====================================================================
//  WORLD: everything around the track (crowds, stands, trees, buildings, barriers, terrain)
// =====================================================================
// small mesh builder with vertex colours; `em` marks parts that light up
class Geo {
  constructor() { this.P = []; this.N = []; this.C = []; this.E = []; this.U = []; this.em = 0; this.m = new THREE.Matrix4(); this.st = []; }
  push(x, y, z, ry, rx, rz) { this.st.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0, 'YXZ')).setPosition(x, y, z)); return this; }
  pop() { this.m = this.st.pop(); return this; }
  tri(a, b, c, n, col, uv) {
    for (let k = 0; k < 3; k++) { const p = [a, b, c][k], q = Array.isArray(n[0]) ? n[k] : n; _a.set(p[0], p[1], p[2]).applyMatrix4(this.m); this.P.push(_a.x, _a.y, _a.z); _b.set(q[0], q[1], q[2]).transformDirection(this.m); this.N.push(_b.x, _b.y, _b.z); this.C.push(col[0], col[1], col[2]); this.E.push(this.em); const t = uv ? uv[k] : [0, 0]; this.U.push(t[0], t[1]); }
  }
  quad(a, b, c, d, col, uv) {   // counter-clockwise a b c d
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; n[0] /= l; n[1] /= l; n[2] /= l;
    uv = uv || [[0, 0], [1, 0], [1, 1], [0, 1]]; this.tri(a, b, c, n, col, [uv[0], uv[1], uv[2]]); this.tri(a, c, d, n, col, [uv[0], uv[2], uv[3]]);
  }
  box(x, y, z, w, h, d, col, skip) {   // centre x,z and base y
    const X = w / 2, Z = d / 2, f = (a, b, c, e) => this.quad(a, b, c, e, col); skip = skip || '';
    const p = (i, j, k) => [x + i * X, y + j * h, z + k * Z];
    if (!skip.includes('f')) f(p(-1, 0, 1), p(1, 0, 1), p(1, 1, 1), p(-1, 1, 1)); if (!skip.includes('b')) f(p(1, 0, -1), p(-1, 0, -1), p(-1, 1, -1), p(1, 1, -1));
    if (!skip.includes('r')) f(p(1, 0, 1), p(1, 0, -1), p(1, 1, -1), p(1, 1, 1)); if (!skip.includes('l')) f(p(-1, 0, -1), p(-1, 0, 1), p(-1, 1, 1), p(-1, 1, -1));
    if (!skip.includes('t')) f(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1)); if (skip.includes('u')) f(p(-1, 0, -1), p(1, 0, -1), p(1, 0, 1), p(-1, 0, 1)); return this;
  }
  cyl(a, b, r0, r1, n, col, cap) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), D = B.clone().sub(A).normalize(), T = new THREE.Vector3(Math.abs(D.y) < 0.9 ? 0 : 1, Math.abs(D.y) < 0.9 ? 1 : 0, 0).cross(D).normalize(), S = D.clone().cross(T);
    const ring = (c, r, k) => { const t = k / n * 6.28318, x = Math.cos(t), y = Math.sin(t), q = [T.x * x + S.x * y, T.y * x + S.y * y, T.z * x + S.z * y]; return [[c.x + q[0] * r, c.y + q[1] * r, c.z + q[2] * r], q]; };
    for (let k = 0; k < n; k++) { const p = ring(A, r0, k), q = ring(A, r0, k + 1), s = ring(B, r1, k), t = ring(B, r1, k + 1); this.tri(p[0], q[0], t[0], [p[1], q[1], t[1]], col, [[k / n, 0], [(k + 1) / n, 0], [(k + 1) / n, 1]]); this.tri(p[0], t[0], s[0], [p[1], t[1], s[1]], col, [[k / n, 0], [(k + 1) / n, 1], [k / n, 1]]); if (cap) this.tri(b, s[0], t[0], [D.x, D.y, D.z], col); }
    return this;
  }
  ball(x, y, z, a, b, c, n, m, col, v0, v1) {
    v0 = v0 === undefined ? 0 : v0; v1 = v1 === undefined ? 1 : v1; const f = (i, j) => { const t = i / n * 6.28318, p = (v0 + (v1 - v0) * j / m) * Math.PI, s = Math.sin(p), q = [s * Math.cos(t), Math.cos(p), s * Math.sin(t)]; const w = [q[0] / a, q[1] / b, q[2] / c], l = Math.hypot(...w) || 1; return [[x + q[0] * a, y + q[1] * b, z + q[2] * c], w.map(e => e / l)]; };
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const A = f(i, j), B = f(i + 1, j), C = f(i + 1, j + 1), D = f(i, j + 1); if (j > 0 || v0 > 0) this.tri(A[0], B[0], C[0], [A[1], B[1], C[1]], col); this.tri(A[0], C[0], D[0], [A[1], C[1], D[1]], col); }
    return this;
  }
  glow(e, fn) { const o = this.em; this.em = e; fn(this); this.em = o; return this; }
  build(uv) {
    const g = new THREE.BufferGeometry(), f = (n, a, k, T) => g.setAttribute(n, new THREE.BufferAttribute(new (T || Float32Array)(a), k));
    f('position', this.P, 3); f('normal', this.N, 3); f('color', this.C, 3); f('aE', this.E, 1); if (uv) f('uv', this.U, 2); g.computeBoundingSphere(); return g;
  }
}
const MAT = {};
function makeMats() {
  const lit = TOD.lights || 0;
  const em = { vd: 'attribute float aE; varying float vE;', vm: 'vE = aE;', fd: 'varying float vE;', fe: 'totalEmissiveRadiance += vColor * vE;' };
  MAT.prop = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05, envMapIntensity: 0.8 }), Object.assign({ key: 'prop', util: false }, em));
  MAT.metal = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.75, envMapIntensity: 1 }), Object.assign({ key: 'metal', util: false }, em));
  MAT.ads = new THREE.MeshStandardMaterial({ map: TEX.ads, roughness: 0.55, envMapIntensity: 0.7 });
  if (lit) { MAT.ads.emissive = new THREE.Color(1, 1, 1); MAT.ads.emissiveMap = TEX.ads; MAT.ads.emissiveIntensity = 0.28 * lit; }
  MAT.fence = new THREE.MeshStandardMaterial({ map: TEX.fence, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.5, metalness: 0.5, opacity: 0.75 });
}
let cull = [];   // meshes hidden beyond a distance
function addMesh(geo, mat, cast) { const m = new THREE.Mesh(geo, mat); m.castShadow = !!cast; m.receiveShadow = true; m.userData.obj = 1; world.add(m); return m; }
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
// many copies of one shape, grouped in map cells so whole groups can be skipped. items: {x,y,z,ry,s|sx,sy,sz,c}
function scatter(geo, mat, items, o) {
  o = o || {}; const cell = o.cell || 220, B = new Map(); items.forEach(t => { const k = Math.floor(t.x / cell) + ',' + Math.floor(t.z / cell); (B.get(k) || B.set(k, []).get(k)).push(t); });
  B.forEach(L => {
    const g = o.attrs ? geo.clone() : geo, im = new THREE.InstancedMesh(g, mat, L.length), c = new THREE.Vector3(), col = new THREE.Color();
    L.forEach((t, i) => { _q.setFromAxisAngle(UP, t.ry || 0); if (t.q) _q.copy(t.q); const s = t.s || 1; _m4.compose(_a.set(t.x, t.y, t.z), _q, _s.set(t.sx || s, t.sy || s, t.sz || s)); im.setMatrixAt(i, _m4); if (t.c) im.setColorAt(i, col.setRGB(t.c[0], t.c[1], t.c[2])); c.add(_a); });
    if (o.attrs) for (const n in o.attrs) { const k = o.attrs[n], a = new Float32Array(L.length * k); L.forEach((t, i) => { for (let j = 0; j < k; j++) a[i * k + j] = k === 1 ? t[n] : t[n][j]; }); g.setAttribute(n, new THREE.InstancedBufferAttribute(a, k)); }
    c.divideScalar(L.length); let r = 0; L.forEach(t => { r = Math.max(r, Math.hypot(t.x - c.x, t.y - c.y, t.z - c.z) + (geo.boundingSphere ? geo.boundingSphere.radius + geo.boundingSphere.center.length() : 3) * Math.max(t.s || 1, t.sx || 0, t.sy || 0, t.sz || 0)); });
    im.boundingSphere = new THREE.Sphere(c, r); im.castShadow = !!o.cast; im.receiveShadow = o.receive !== false; if (o.depth) im.customDepthMaterial = o.depth; world.add(im);
    if (o.max) cull.push({ m: im, c, r: o.max + r });
  });
}
// a spot beside the track: position plus the rotation that makes a model's -x side face the track
function spot(i, s, off, y) { i = mod(i); return { x: px[i] + rx[i] * off * s, y: py[i] + (y || 0), z: pz[i] + rz[i] * off * s, ry: Math.atan2(tx[i] * s, tz[i] * s) }; }

// ---------- people ----------
// body parts carry a mask: red = shirt, green = skin, blue = trousers, none = hair and shoes
const PEOPLE = {};
function personGeo(v) {   // 0 standing, 1 cheering with both arms up, 2 seated, 3 seated pointing, facing -x
  const g = new Geo(), S = [1, 0, 0], K = [0, 1, 0], T = [0, 0, 1], H = [0.04, 0.03, 0.02], sit = v >= 2, h = sit ? 0.46 : 0.88;
  const arm = (s, e1, e2) => { g.em = v === 1 || (v === 3 && s > 0) ? 1 : 0; g.cyl([0, h + 0.5, s * 0.2], e1, 0.062, 0.05, 6, S); g.cyl(e1, e2, 0.045, 0.034, 6, K); g.ball(e2[0], e2[1], e2[2], 0.05, 0.055, 0.045, 5, 4, K); g.em = 0; };
  if (sit) for (const s of [1, -1]) { g.cyl([0.05, h, s * 0.1], [-0.4, h + 0.02, s * 0.13], 0.09, 0.07, 6, T); g.cyl([-0.4, h + 0.03, s * 0.13], [-0.42, 0.06, s * 0.14], 0.065, 0.05, 6, T); g.box(-0.47, 0, s * 0.14, 0.24, 0.08, 0.09, H); }
  else for (const s of [1, -1]) { g.cyl([0, h, s * 0.09], [0.01, 0.46, s * 0.11], 0.095, 0.07, 6, T); g.cyl([0.01, 0.46, s * 0.11], [0.02, 0.06, s * 0.12], 0.066, 0.05, 6, T); g.box(-0.05, 0, s * 0.12, 0.25, 0.08, 0.09, H); }
  g.ball(0, h + 0.08, 0, 0.13, 0.16, 0.18, 8, 5, T); g.ball(0, h + 0.33, 0, 0.13, 0.29, 0.21, 9, 7, S); g.cyl([0, h + 0.55, 0], [-0.01, h + 0.66, 0], 0.05, 0.05, 6, K);
  g.ball(-0.015, h + 0.76, 0, 0.1, 0.125, 0.088, 9, 7, K); g.ball(0.012, h + 0.79, 0, 0.108, 0.125, 0.098, 9, 5, v % 2 ? S : H, 0, 0.52); if (v % 2) g.box(-0.13, h + 0.8, 0, 0.11, 0.015, 0.13, S);
  if (v === 0) { arm(1, [-0.04, h + 0.24, 0.27], [-0.2, h + 0.1, 0.2]); arm(-1, [-0.02, h + 0.23, -0.27], [-0.12, h + 0.02, -0.25]); }
  else if (v === 1) { arm(1, [-0.05, h + 0.72, 0.31], [-0.09, h + 1.0, 0.24]); arm(-1, [-0.05, h + 0.72, -0.31], [-0.07, h + 1.02, -0.27]); }
  else if (v === 2) { arm(1, [-0.12, h + 0.24, 0.26], [-0.34, h + 0.26, 0.07]); arm(-1, [-0.12, h + 0.24, -0.26], [-0.34, h + 0.27, -0.05]); }
  else { arm(1, [-0.16, h + 0.6, 0.27], [-0.44, h + 0.72, 0.26]); arm(-1, [-0.1, h + 0.24, -0.26], [-0.32, h + 0.18, -0.1]); }
  return g.build();
}
const P_COLOR = `vec3 sk = mix(vec3(0.72, 0.46, 0.33), vec3(0.13, 0.065, 0.04), pow(fract(vP.w * 7.31), 1.4)); vec3 pt = fract(vP.w * 3.7) < 0.5 ? vec3(0.045, 0.07, 0.15) : fract(vP.w * 3.7) < 0.75 ? vec3(0.03) : vec3(0.36, 0.29, 0.19); vec3 ha = mix(vec3(0.02, 0.014, 0.01), vec3(0.30, 0.17, 0.06), pow(fract(vP.w * 11.3), 3.0));`;
function initPeople() {
  if (!PEOPLE.geo) {
    PEOPLE.geo = [0, 1, 2, 3].map(personGeo);
    // picture of every pose for distant crowds, storing the colour masks with shading
    const n = 4, rt = new THREE.WebGLRenderTarget(n * 128, 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), s = new THREE.Scene(), c = new THREE.OrthographicCamera(-0.5, 0.5, 2, 0, 0.1, 10);
    const m = new THREE.ShaderMaterial({ vertexShader: 'attribute vec3 color; varying vec3 vC, vN; void main(){ vC = color; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 vC, vN; void main(){ vec3 n = normalize(vN); gl_FragColor = vec4(vC * (0.55 + 0.45 * clamp(n.y * 0.7 - n.x * 0.5 + 0.3, 0.0, 1.0)), 1.0); }' });
    c.position.set(-5, 0, 0); c.lookAt(0, 0, 0); const cc = renderer.getClearColor(new THREE.Color()).clone(), ca = renderer.getClearAlpha(); renderer.setClearColor(0, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.autoClear = false;
    PEOPLE.geo.forEach((g, i) => { const o = new THREE.Mesh(g, m); s.clear(); s.add(o); rt.viewport.set(i * 128, 0, 128, 256); renderer.setRenderTarget(rt); renderer.render(s, c); });
    renderer.setRenderTarget(null); renderer.autoClear = true; renderer.setClearColor(cc, ca); PEOPLE.tex = rt.texture; PEOPLE.tex.anisotropy = 4;
    PEOPLE.card = new THREE.PlaneGeometry(1, 2); PEOPLE.card.translate(0, 1, 0); PEOPLE.card.rotateY(-Math.PI / 2); PEOPLE.card.computeBoundingSphere();
  }
  const uNear = { value: Q.people }, bounce = `vec4 ow = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float dc = distance(ow.xyz, uCam), hy = max(uHype.w, 1.0 - smoothstep(20.0, 130.0, distance(ow.xyz, uHype.xyz))); float ph = aP.w * 91.0, cy = sin(uT * (4.0 + 3.0 * aP.w) + ph);`;
  const near = patch(new THREE.MeshLambertMaterial(), { key: 'pn', util: false, uniforms: { uNear }, vd: 'attribute vec3 color; attribute float aE; attribute vec4 aP; varying vec4 vP; varying vec3 vK; uniform float uT, uNear; uniform vec3 uCam; uniform vec4 uHype;', vm: `vP = aP; vK = color; ${bounce} transformed.y += max(cy, 0.0) * hy * 0.10 * step(0.35, fract(ph)); transformed.z += aE * smoothstep(1.2, 1.9, position.y + 0.4) * cy * 0.10 * (0.4 + hy); if (dc > uNear) transformed = vec3(0.0);`, fd: 'varying vec4 vP; varying vec3 vK;', fc: `${P_COLOR} diffuseColor.rgb = vK.r > 0.5 ? vP.rgb : vK.g > 0.5 ? sk : vK.b > 0.5 ? pt : ha;`, fe: 'totalEmissiveRadiance += diffuseColor.rgb * ' + (TOD.night ? '0.10' : '0.20') + ';' });
  const far = patch(new THREE.MeshLambertMaterial({ map: PEOPLE.tex, alphaTest: 0.35, side: THREE.DoubleSide }), { key: 'pf', util: false, uniforms: { uNear }, vd: 'attribute vec4 aP; attribute float aV; varying vec4 vP; uniform float uT, uNear; uniform vec3 uCam; uniform vec4 uHype;', vn: 'objectNormal = vec3(-0.5, 0.8, 0.0);', vm: `vP = aP; vMapUv = vec2((uv.x + aV) / 4.0, uv.y); ${bounce} transformed.y += max(cy, 0.0) * hy * 0.10 * step(0.35, fract(ph)); if (dc <= uNear) transformed = vec3(0.0);`, fd: 'varying vec4 vP;', fc: `${P_COLOR} vec3 mk = diffuseColor.rgb / max(diffuseColor.a, 0.2); diffuseColor.rgb = vP.rgb * mk.r + sk * mk.g + pt * mk.b + ha * 0.4 * (1.0 - clamp(mk.r + mk.g + mk.b, 0.0, 1.0));`, fn: 'normal = normalize((viewMatrix * vec4(0.0, 0.85, 0.0, 0.0)).xyz + normalize(vViewPosition) * 0.5);', fe: 'totalEmissiveRadiance += diffuseColor.rgb * ' + (TOD.night ? '0.10' : '0.20') + ';' });
  PEOPLE.mats = [near, far]; PEOPLE.list = [];
}
const FAN = [[0.72, 0.02, 0.03], [0.80, 0.21, 0.01], [0.02, 0.05, 0.22], [0.75, 0.75, 0.74], [0.80, 0.80, 0.80], [0.03, 0.03, 0.035], [0.0, 0.33, 0.30], [0.78, 0.55, 0.02], [0.05, 0.22, 0.62], [0.30, 0.31, 0.33], [0.85, 0.30, 0.45], [0.02, 0.24, 0.10], [0.50, 0.03, 0.05], [0.25, 0.45, 0.70], [0.42, 0.40, 0.36], [0.10, 0.10, 0.12], [0.55, 0.50, 0.42], [0.06, 0.09, 0.16], [0.62, 0.64, 0.66], [0.20, 0.21, 0.22]];
const HOME = { NED: 1, ITA: 0, AUT: 1, JPN: 4, GBR: 8, BRA: 7, MEX: 11, AUS: 7, ESP: 0, CAN: 0, TUR: 0, POR: 11 };
function person(x, y, z, ry, v, r, shirt) {
  let c = shirt; if (!c) { const h = HOME[TR.cc]; c = h !== undefined && r() < 0.24 ? FAN[h] : FAN[Math.floor(r() * FAN.length)]; const k = 0.7 + r() * 0.5; c = [c[0] * k, c[1] * k, c[2] * k]; }
  PEOPLE.list.push({ x, y, z, ry: ry + (r() - 0.5) * 0.5, s: 0.93 + r() * 0.14, aP: [c[0], c[1], c[2], r()], aV: v });
}
function flushPeople() {
  const L = PEOPLE.list;
  scatter(PEOPLE.card, PEOPLE.mats[1], L, { cell: 70, attrs: { aP: 4, aV: 1 }, max: Q === LEVELS.low ? 320 : 650 });
  for (let v = 0; v < 4; v++) scatter(PEOPLE.geo[v], PEOPLE.mats[0], L.filter(p => p.aV === v), { cell: 42, attrs: { aP: 4 }, max: Q.people + 4 });
}

// ---------- trees ----------
const TREES = {};
function treeGeo(kind, seed) {
  const r = rng(seed * 7919 + 13), bark = new Geo(), L = { P: [], N: [], C: [], U: [], I: [] }; let H = 10, R = 4;
  const card = (c, ax, ay, w, h, n, sh) => { const b = L.P.length / 3; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { L.P.push(c[0] + ax[0] * u * w + ay[0] * v * h, c[1] + ax[1] * u * w + ay[1] * v * h, c[2] + ax[2] * u * w + ay[2] * v * h); L.N.push(n[0], n[1], n[2]); L.C.push(sh, sh, sh); L.U.push(u * 0.5 + 0.5, v * 0.5 + 0.5); } L.I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  const unit = a => { const l = Math.hypot(...a) || 1; return a.map(e => e / l); };
  const cx = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const brown = [0.16, 0.115, 0.08];
  const canopy = (blobs, n, size, mid) => { for (let k = 0; k < n; k++) { const b = blobs[k % blobs.length], d = unit([r() - 0.5, r() - 0.38, r() - 0.5]), q = 0.55 + 0.45 * Math.sqrt(r()), p = [b[0] + d[0] * b[3] * q, b[1] + d[1] * b[4] * q, b[2] + d[2] * b[3] * q]; const nn = unit([p[0] - mid[0], (p[1] - mid[1]) * 1.1 + 1.0, p[2] - mid[2]]), f = unit([d[0] + (r() - 0.5) * 1.3, d[1] + (r() - 0.5) * 1.3, d[2] + (r() - 0.5) * 1.3]), a = unit(cx(f, [r() - 0.5, 1, r() - 0.5])), e = cx(a, f), w = size * (0.75 + r() * 0.5); card(p, a, e, w, w, nn, (0.55 + 0.5 * smooth(-0.6, 0.7, d[1] * 0.75 + (q - 0.6))) * (0.85 + r() * 0.3)); } };
  if (kind === 'broad' || kind === 'gum') {
    const gum = kind === 'gum'; H = (gum ? 13 : 11) + r() * 4; const th = H * (gum ? 0.5 : 0.22), bc = gum ? [0.42, 0.38, 0.32] : brown, lean = (r() - 0.5) * 0.8; bark.cyl([0, -0.6, 0], [lean * 0.4, th * 0.6, 0], 0.34, 0.24, 8, bc); bark.cyl([lean * 0.4, th * 0.6, 0], [lean, th, 0.1], 0.24, 0.18, 8, bc);
    const bl = [], nb = gum ? 5 : 11; for (let k = 0; k < nb; k++) { const a = k * 2.4 + r(), d = (gum ? 1.7 : 1.7) + r() * (gum ? 1.1 : 2.0), y = th + (H - th) * (0.12 + r() * 0.62), c = [lean + Math.cos(a) * d, y, Math.sin(a) * d]; bark.cyl([lean, th, 0.1], c, 0.13, 0.045, 5, bc); bl.push([c[0], c[1], c[2], 1.3 + r() * 1.1, (gum ? 1.0 : 1.2) + r() * 0.8]); } bl.push([lean, H - 1.8, 0, 1.8, 1.7]); if (!gum) bl.push([lean, th + (H - th) * 0.45, 0, 2.6, 2.4]);
    canopy(bl, gum ? 130 : 260, gum ? 0.95 : 1.15, [lean, th + (H - th) * 0.35, 0]); R = gum ? 4.6 : 6.2;
  } else if (kind === 'stone') {   // umbrella pine
    H = 9 + r() * 3; bark.cyl([0, -0.5, 0], [0.4, H * 0.72, 0.2], 0.27, 0.17, 7, [0.24, 0.15, 0.10]); const bl = []; for (let k = 0; k < 7; k++) { const a = k / 7 * 6.28, d = 1.9 + r() * 0.9, c = [0.4 + Math.cos(a) * d, H * 0.84 + r() * 0.5, 0.2 + Math.sin(a) * d]; bark.cyl([0.4, H * 0.70, 0.2], c, 0.09, 0.04, 5, brown); bl.push([c[0], c[1], c[2], 1.6, 0.7]); } bl.push([0.4, H * 0.9, 0.2, 2.1, 0.8]); canopy(bl, 110, 0.85, [0.4, H * 0.68, 0.2]); R = 4.4;
  } else if (kind === 'pine') {
    H = 13 + r() * 7; bark.cyl([0, -0.6, 0], [0, H * 0.96, 0], 0.27, 0.03, 7, [0.17, 0.12, 0.09]); const nt = 15; for (let t = 0; t < nt; t++) { const f = t / nt, y = H * (0.12 + 0.86 * f), len = (1 - f) * H * 0.2 + 0.35, m = 8 - Math.floor(f * 3); for (let k = 0; k < m; k++) { const a = k / m * 6.28 + t * 1.3 + r() * 0.4, dr = -0.32 - r() * 0.22 + f * 0.35, d = unit([Math.cos(a), dr, Math.sin(a)]), sd = [-Math.sin(a), 0, Math.cos(a)], c = [d[0] * len * 0.55, y + d[1] * len * 0.55, d[2] * len * 0.55], w = len * 0.5; card(c, d, sd, len * 0.56, w, unit([d[0], 0.9, d[2]]), (0.55 + 0.45 * f) * (0.8 + r() * 0.35)); } } R = H * 0.22;
  } else if (kind === 'cypress') { H = 9 + r() * 4; bark.cyl([0, -0.5, 0], [0, 1.6, 0], 0.16, 0.13, 6, brown); const bl = []; for (let k = 0; k < 7; k++) { const f = k / 6; bl.push([0, 1.3 + f * (H - 1.9), 0, 0.82 * Math.sin(Math.PI * (0.2 + f * 0.72)) + 0.12, H * 0.1]); } canopy(bl, 105, 0.5, [0, H * 0.4, 0]); R = 1.3; }
  else if (kind === 'bush') { H = 2; canopy([[0, 0.7, 0, 0.9, 0.8], [0.7, 0.5, 0.3, 0.7, 0.6], [-0.6, 0.5, -0.4, 0.7, 0.6]], 34, 0.55, [0, 0.1, 0]); R = 1.8; }
  else {   // palm
    H = 8 + r() * 4; const lean = (r() - 0.5) * 1.8; let p = [0, -0.5, 0]; for (let k = 1; k <= 7; k++) { const f = k / 7, q = [lean * f * f, H * f, 0]; bark.cyl(p, q, 0.21 - 0.075 * f + 0.02, 0.19 - 0.075 * f, 7, k % 2 ? [0.27, 0.20, 0.14] : [0.23, 0.17, 0.12]); p = q; }
    for (let k = 0; k < 21; k++) { const a = k * 2.4, up = 0.95 - k / 21 * 1.35, len = 1.05; let c = [p[0], p[1] + 0.05, p[2]], e = up; for (let g = 0; g < 4; g++) { const d = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], sd = [-Math.sin(a), 0, Math.cos(a)], b = L.P.length / 3, q = [c[0] + d[0] * len, c[1] + d[1] * len, c[2] + d[2] * len], w = 0.68; [[c, -1, g / 4, 0], [c, 1, g / 4, 0], [q, 1, (g + 1) / 4, 0.42], [q, -1, (g + 1) / 4, 0.42]].forEach(([o, s, u, dn]) => { const ed = u * 0 - 0.14; L.P.push(o[0] + sd[0] * s * w, o[1] + ed, o[2] + sd[2] * s * w); L.N.push(...unit([d[0] * 0.4, 0.9, d[2] * 0.4])); const sh = 0.62 + 0.4 * smooth(-0.5, 0.9, up); L.C.push(sh, sh, sh); L.U.push(u, s * 0.5 + 0.5); }); L.I.push(b, b + 1, b + 2, b, b + 2, b + 3); c = q; e -= 0.42; } }
    R = 4.2;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(L.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(L.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(L.C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(L.U, 2)); g.setIndex(L.I); g.computeBoundingSphere();
  return { leaf: g, bark: bark.P.length ? bark.build(true) : null, H: Math.max(H + 1, g.boundingBox ? 0 : 0) , R };
}
const LEAF = { broad: 'leafBroad', gum: 'leafBroad', stone: 'leafBroad', bush: 'leafBroad', cypress: 'leafConifer', pine: 'leafConifer', palm: 'leafPalm' }, TINT = { broad: [1, 1, 1], gum: [0.95, 1.0, 0.92], stone: [0.62, 0.78, 0.5], bush: [1, 1, 0.9], cypress: [0.75, 0.85, 0.7], pine: [0.95, 1, 0.95], palm: [1.05, 1.1, 0.95] };
function initTrees() {
  const kinds = [...new Set(E.trees)], uNear = { value: Q.tree };
  if (!TREES.rt) TREES.v = {};
  if (TREES.rt) TREES.rt.dispose();
  TREES.kinds = kinds; const cells = kinds.length * 3, cw = Q === LEVELS.low ? 256 : 512; const rt = TREES.rt = new THREE.WebGLRenderTarget(cw * cells, cw, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); rt.texture.anisotropy = 4;
  const s = new THREE.Scene(), cc = renderer.getClearColor(new THREE.Color()).clone(), ca = renderer.getClearAlpha(); renderer.setClearColor(new THREE.Color(0.035, 0.05, 0.015), 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.autoClear = false;
  let i = 0; TREES.variants = [];
  kinds.forEach(k => { const lm = new THREE.MeshBasicMaterial({ map: TEX[LEAF[k]], vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide, fog: false, color: new THREE.Color(...TINT[k]) }), bm = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    for (let v = 0; v < 3; v++) { const t = TREES.v[k + v] || (TREES.v[k + v] = treeGeo(k, v + 1)); s.clear(); s.add(new THREE.Mesh(t.leaf, lm)); if (t.bark) s.add(new THREE.Mesh(t.bark, bm)); const c = new THREE.OrthographicCamera(-t.R, t.R, t.H, 0, 0.1, 60); c.position.set(0, 0, 30); rt.viewport.set(i * cw, 0, cw, cw); renderer.setRenderTarget(rt); renderer.render(s, c); TREES.variants.push({ k, t, cell: i, items: [] }); i++; } lm.dispose(); bm.dispose(); });
  renderer.setRenderTarget(null); renderer.autoClear = true; renderer.setClearColor(cc, ca); TREES.cells = cells;
  const sway = 'vec4 ow = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float dc = distance(ow.xyz, uCam); if (dc > uNear) transformed = vec3(0.0); else { float sw = sin(uT * 1.3 + ow.x * 0.3 + position.y * 0.4) * 0.012 * position.y; transformed.x += sw; transformed.z += sw * 0.6; }', vd = 'uniform float uT, uNear; uniform vec3 uCam;';
  TREES.mat = {}; kinds.forEach(k => {
    const m = patch(new THREE.MeshLambertMaterial({ map: TEX[LEAF[k]], vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide, color: new THREE.Color(...TINT[k]) }), { key: 'leaf', util: false, uniforms: { uNear }, vd, vm: sway, fn: 'normal = normalize(vNormal);', fe: '#if NUM_DIR_LIGHTS > 0\n totalEmissiveRadiance += diffuseColor.rgb * directionalLights[0].color * 0.10 * (0.45 + pow(max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0), 3.0) * 1.6);\n#endif' });
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: TEX[LEAF[k]], alphaTest: 0.4, side: THREE.DoubleSide }); d.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uT, uCam, uNear }); sh.vertexShader = vd + '\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + sway); };
    TREES.mat[k] = { m, d };
  });
  TREES.bark = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { key: 'bark', util: false, uniforms: { uNear }, vd: vd + 'varying vec3 vO;', vm: sway + ' vO = position;', fd: 'varying vec3 vO;', fc: 'diffuseColor.rgb *= 0.6 + 0.8 * texture2D(uN, vec2(vO.x + vO.z, vO.y * 0.22) * 0.9).b;' });
  const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 0.8); TREES.card = g;
  TREES.far = patch(new THREE.MeshLambertMaterial({ map: rt.texture, alphaTest: 0.38, side: THREE.DoubleSide }), { key: 'tfar', util: false, uniforms: { uNear }, vd: vd + 'attribute float aCell; attribute float aTint; varying float vTi;', fd: 'varying float vTi;',
    vm: `vMapUv = vec2((uv.x * 0.98 + 0.01 + aCell) / ${cells.toFixed(1)}, uv.y); vTi = aTint; vec3 oc = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; vec2 td = normalize(uCam.xz - oc.xz); transformed = vec3(td.y * position.x, position.y, -td.x * position.x); if (distance(oc, uCam) <= uNear) transformed = vec3(0.0);`,
    fc: 'diffuseColor.rgb = diffuseColor.rgb / max(diffuseColor.a, 0.5) * vTi;', fn: 'normal = normalize((viewMatrix * vec4(0.0, 0.75, 0.0, 0.0)).xyz + normalize(vViewPosition) * 0.55 + vec3((vMapUv.x * ' + cells.toFixed(1) + ' - floor(vMapUv.x * ' + cells.toFixed(1) + ') - 0.5) * 1.1, 0.0, 0.0));', fe: '#if NUM_DIR_LIGHTS > 0\n totalEmissiveRadiance += diffuseColor.rgb * directionalLights[0].color * 0.05;\n#endif' });
}
function tree(kindIdx, x, y, z, r, s) { const vs = TREES.variants.filter(v => v.k === E.trees[kindIdx % E.trees.length]); const v = vs[Math.floor(r() * vs.length)]; v.items.push({ x, y: y - 0.15, z, ry: r() * 6.28, s, aCell: v.cell, aTint: 0.82 + r() * 0.36 }); }
function flushTrees() {
  let all = []; TREES.variants.forEach(v => {
    if (!v.items.length) return; const M = TREES.mat[v.k], o = { cell: 170, cast: !TOD.night, max: Q.tree + 8 };
    scatter(v.t.leaf, M.m, v.items, Object.assign({ depth: M.d, receive: false }, o)); if (v.t.bark) scatter(v.t.bark, TREES.bark, v.items, Object.assign({}, o, { cast: false }));
    all = all.concat(v.items.map(i => ({ x: i.x, y: i.y, z: i.z, sx: v.t.R * 2 * i.s, sy: v.t.H * i.s, sz: 1, aCell: i.aCell, aTint: i.aTint })));
  });
  scatter(TREES.card, TREES.far, all, { cell: 420, attrs: { aCell: 1, aTint: 1 }, receive: false });
}

// ---------- terrain ----------
let T = null;   // height grid
function groundH(x, z) { if (!T) return 0; const u = clamp((x - T.x) / T.s, 0, T.n - 1.001), v = clamp((z - T.z) / T.s, 0, T.n - 1.001), a = u | 0, b = v | 0, f = u - a, g = v - b, k = b * T.n + a; return lerp(lerp(T.h[k], T.h[k + 1], f), lerp(T.h[k + T.n], T.h[k + T.n + 1], f), g); }
function trackDist(x, z, r) { let d = 1e9; hash.near(x, z, r, j => { const q = Math.hypot(px[j] - x, pz[j] - z) - limA((x - px[j]) * rx[j] + (z - pz[j]) * rz[j] > 0 ? 1 : -1)[j]; if (q < d) d = q; }); return d; }
// open water, given in map fractions of the circuit's bounding box: [u, v, radius as a fraction of the size]
const WATER = { 2: [[-0.6, 0.15, 0.45], [-0.6, 0.45, 0.42], [-0.5, 0.75, 0.4]], 3: [[0.60, 0.52, 0.16], [0.52, 0.34, 0.11]], 6: [[0.35, 0.72, 0.07]], 8: [[0.62, 0.86, 0.36], [0.95, 0.72, 0.34], [1.35, 0.45, 0.4], [1.2, 0.95, 0.5], [0.75, 1.3, 0.6]], 16: [[0.75, 1.35, 0.62], [1.35, 1.1, 0.6], [0.1, 1.55, 0.6]], 18: [[0.42, 1.1, 0.30], [0.72, 1.2, 0.34], [0.05, 0.05, 0.22]], 24: [[0.72, 0.60, 0.09], [0.9, 0.80, 0.18], [0.35, 1.15, 0.4], [1.25, 0.4, 0.42]] };
function buildTerrain(id) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < N; i++) { x0 = Math.min(x0, px[i]); x1 = Math.max(x1, px[i]); z0 = Math.min(z0, pz[i]); z1 = Math.max(z1, pz[i]); }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, span = Math.max(x1 - x0, z1 - z0), size = span + 1700, n = Q.density < 0.5 ? 170 : 240, s = size / (n - 1), h = new Float32Array(n * n);
  T = { x: cx - size / 2, z: cz - size / 2, s, n, h, size, cx, cz, span }; T.box = [x0, z0, x1 - x0, z1 - z0];
  const water = (WATER[TR.r] || []).map(w => [x0 + w[0] * (x1 - x0), z0 + w[1] * (z1 - z0), w[2] * span]); T.water = water.length || TR.env === 'island'; T.wy = -2.2;
  const seed = 50 + id * 17, drop = hasElev ? 0.9 : 0.4; let base = 0; for (let i = 0; i < N; i++) base += py[i] / N; if (!hasElev) base = 0;
  // smooth average of the track height, so hills blend with the lap's own ups and downs
  const g = 48, gh = new Float32Array(g * g), gs = size / (g - 1); for (let b = 0; b < g; b++) for (let a = 0; a < g; a++) { const x = T.x + a * gs, z = T.z + b * gs; let ws = 0, hs = 0; for (let j = 0; j < N; j += 5) { const d = (px[j] - x) ** 2 + (pz[j] - z) ** 2, w = 1 / Math.pow(d + 1200, 1.7); ws += w; hs += w * py[j]; } gh[b * g + a] = hs / ws; }
  const avg = (x, z) => { const u = clamp((x - T.x) / gs, 0, g - 1.001), v = clamp((z - T.z) / gs, 0, g - 1.001), a = u | 0, b = v | 0, f = u - a, q = v - b, k = b * g + a; return lerp(lerp(gh[k], gh[k + 1], f), lerp(gh[k + g], gh[k + g + 1], f), q); };
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
    const x = T.x + a * s, z = T.z + b * s, e0 = Math.min(a, b, n - 1 - a, n - 1 - b) * s; let e = 1e9, near = 0, mn = 1e9;
    hash.near(x, z, 150, j => { const dx = x - px[j], dz = z - pz[j], d = Math.hypot(dx, dz); const q = d - limA(dx * rx[j] + dz * rz[j] > 0 ? 1 : -1)[j]; if (q < e) { e = q; near = py[j]; } if (q < 15 + s * 1.5) mn = Math.min(mn, py[j]); });
    let nat = avg(x, z) - 0.4 + (fbm2(x / E.len + 9, z / E.len + 5, 4, seed) - 0.46) * 2 * E.amp * smooth(20, 260, e === 1e9 ? 260 : e);
    if (TR.r === 8) nat += smooth(60, 700, (x0 + x1) / 2 - x + 250) * 150 - 1;   // Monaco climbs steeply away from the sea
    if (TR.env === 'island' && e > 60) nat = lerp(nat, -7, smooth(60, 110, e));
    for (const w of water) { const d = Math.hypot(x - w[0], z - w[1]); if (d < w[2]) nat = Math.min(nat, lerp(-7, nat, smooth(w[2] - 40, w[2], d))); }
    let y; if (mn < 1e8) y = mn - drop; else y = lerp(near - drop, nat, smooth(15 + s, water.length ? 60 : 140, e));
    h[b * n + a] = y;
  }
  const P = new Float32Array(n * n * 3), I = []; for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const k = b * n + a; P[k * 3] = T.x + a * s; P[k * 3 + 1] = h[k]; P[k * 3 + 2] = T.z + b * s; if (a < n - 1 && b < n - 1) I.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setIndex(I); G.computeVertexNormals();
  const sand = E.ground === 'sand', city = !!E.city && E.city !== 'sparse' && E.city !== 'riviera';
  const m = patch(new THREE.MeshStandardMaterial({ map: city ? TEX.concrete : sand ? TEX.sand : TEX.grass, roughness: 0.97, envMapIntensity: 0.7 }), { key: 'terrain', uniforms: { uTint: { value: V3(city ? [0.42, 0.42, 0.42] : E.tint) }, uS: { value: sand || city ? 1 : 0 }, uF: { value: TR.env === 'fields' || TR.env === 'hills' ? 1 : 0 }, uCon: { value: TEX.concrete } }, vd: 'varying vec3 vW, vWN;', vm: 'vW = position; vWN = normal; vMapUv = position.xz / 2.6;', fd: 'varying vec3 vW, vWN; uniform vec3 uTint; uniform float uS, uF; uniform sampler2D uCon;',
    fc: `vec4 n0 = texture2D(uN, vW.xz / 71.0), n1 = texture2D(uN, vW.xz / 11.0), n2 = texture2D(uN, vW.xz / 430.0); vec3 b2 = texture2D(map, vW.zx / 8.7 + 0.3).rgb; vec3 c = mix(diffuseColor.rgb, b2, 0.45); c = (uS > 0.5 ? c : gTone(c) * 1.45) * uTint;
      c *= 0.70 + 0.36 * n0.r + 0.36 * n2.r; if (uS < 0.5) { c = mix(c, c * vec3(1.30, 1.06, 0.66), smoothstep(0.5, 0.8, n2.b * 0.6 + n0.b * 0.4) * 0.6); c = mix(c, c * vec3(0.62, 0.74, 0.60), smoothstep(0.55, 0.75, n0.a) * 0.4);
      if (uF > 0.5) { vec2 q = vW.xz / 260.0 + (n2.rb - 0.5) * 0.25; vec2 f = floor(q); float r = h21(f); vec2 e = abs(fract(q) - 0.5); vec3 fc = r < 0.35 ? c * vec3(1.45, 1.25, 0.6) : r < 0.55 ? c * vec3(0.8, 1.02, 0.75) : c; fc *= 0.93 + 0.07 * sin((r < 0.5 ? vW.x : vW.z) * 1.2); c = mix(fc, c * 0.42, smoothstep(0.475, 0.49, max(e.x, e.y))); } }
      float sl = 1.0 - normalize(vWN).y; c = mix(c, texture2D(uCon, vW.xy / 9.0).rgb * vec3(0.40, 0.37, 0.33) * (0.6 + 0.7 * n1.r), smoothstep(0.20, 0.42, sl + (n1.r - 0.5) * 0.12)); diffuseColor.rgb = c; gH = n1.r * 0.10 + n0.g * 0.03;`, fn: 'normal = bumpN(normal, gH * (1.0 - smoothstep(0.05, 0.6, fwidth(vW.x) + fwidth(vW.z))));' });
  const me = new THREE.Mesh(G, m); me.receiveShadow = true; world.add(me);
  // the land carries on to the horizon: ring of ground with hills or mountains
  const seg = 160, rg = [size * 0.46, size * 0.62, size * 0.9, size * 1.5, size * 2.6], RP = [], RC = [], RI = []; const far = E.far, wa = T.water && TR.env !== 'park' && TR.r !== 6;
  const RR = [size * 0.48, size * 0.55, size * 0.70, size * 0.95, size * 1.3, size * 1.7, size * 2.15, size * 2.7, size * 3.3, size * 3.9]; const gc = sand ? [0.50 * E.tint[0] * 1.5, 0.42 * E.tint[1] * 1.5, 0.30 * E.tint[2] * 1.5] : [0.115 * E.tint[0], 0.135 * E.tint[1], 0.062 * E.tint[2]];
  for (let q = 0; q < RR.length; q++) for (let k = 0; k <= seg; k++) {
    const a = (k % seg) / seg * 6.28318, x = cx + Math.cos(a) * RR[q], z = cz + Math.sin(a) * RR[q], f = q / (RR.length - 1), ridge = 1 - Math.abs(fbm2(x / 1500 + 3, z / 1500 + 7, 5, seed + 9) * 2 - 1); let y = base - 3 + (q === 0 ? -14 : 0) + far * smooth(0.12, 0.95, f) * (0.35 + 0.95 * Math.pow(ridge, 1.6)) * (0.65 + 0.7 * vnoise(a * 2.2, 3, seed));
    let c = gc; if (wa && water.some(w => { const u = Math.atan2(w[1] - cz, w[0] - cx); return Math.abs(wrapA(a - u)) < 0.9; }) || TR.env === 'island' && q < 4) { y = -9; }
    const rock = far > 280 ? smooth(0.35, 0.62, (y - base) / far + (vnoise(x / 90, z / 90, 5) - 0.5) * 0.3) : 0, sn = E.snow || TR.r === 20 ? smooth(0.66, 0.78, (y - base) / far + (vnoise(x / 70, z / 70, 8) - 0.5) * 0.25) : 0, rc = E.farC || [0.24, 0.22, 0.20], woody = !sand && far ? 0.55 + 0.5 * vnoise(x / 160, z / 160, 4) : 1;
    c = [lerp(lerp(gc[0] * woody, rc[0], rock), 0.85, sn), lerp(lerp(gc[1] * woody, rc[1], rock), 0.88, sn), lerp(lerp(gc[2] * woody, rc[2], rock), 0.94, sn)]; RP.push(x, y, z); RC.push(...c); if (q < RR.length - 1 && k < seg) { const i = q * (seg + 1) + k; RI.push(i, i + 1, i + seg + 1, i + 1, i + seg + 2, i + seg + 1); }
  }
  const RG = new THREE.BufferGeometry(); RG.setAttribute('position', new THREE.Float32BufferAttribute(RP, 3)); RG.setAttribute('color', new THREE.Float32BufferAttribute(RC, 3)); RG.setIndex(RI); RG.computeVertexNormals();
  const rm = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { key: 'ring', util: false, vd: 'varying vec3 vW;', vm: 'vW = position;', fd: 'varying vec3 vW;', fc: 'diffuseColor.rgb *= 0.55 + 0.6 * texture2D(uN, vW.xz / 330.0).r + 0.35 * texture2D(uN, vec2(vW.x + vW.z, vW.y * 2.0) / 90.0).b;' }); const ring = new THREE.Mesh(RG, rm); ring.position.y = -0.8; world.add(ring);
  if (T.water) {
    const wm = patch(new THREE.MeshStandardMaterial({ color: TOD.night ? 0x05080c : 0x0a2a36, roughness: 0.09, metalness: 0.0, envMapIntensity: 1.25 }), { key: 'water', vd: 'varying vec3 vW;', vm: 'vW = position;', fd: 'varying vec3 vW;', fc: `float dd = length(vViewPosition); vec2 u = vW.xz; float a = texture2D(uN, u / 23.0 + uT * vec2(0.010, 0.006)).r + texture2D(uN, u / 7.0 - uT * vec2(0.017, -0.012)).r * 0.4 + texture2D(uN, u / 91.0 + uT * 0.003).r; gH = a * 0.42 * (1.0 - smoothstep(20.0, 900.0, dd) * 0.75); gRough = 0.07 + 0.16 * smoothstep(100.0, 1200.0, dd);`, fn: 'normal = bumpN(normal, gH);' });
    const w = new THREE.Mesh(new THREE.PlaneGeometry(size * 8, size * 8, 1, 1).rotateX(-Math.PI / 2), wm); w.position.set(cx, T.wy, cz); world.add(w);
  }
}
