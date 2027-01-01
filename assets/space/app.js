{
const $ = i => document.getElementById(i), T = THREE;
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/* ---------- The map: sections > systems > planets ---------- */
// Categories in "order" come first; any new category gets its own star after them.
const group = (items, order) => [...new Set([...order, ...items.map(i => i.group)])].map((name, i) => ({ name, sun: SUNS[name] || ['#ffb84a', '#7ab8ff', '#ff7a9a', '#8fe0a0'][i % 4], items: items.filter(i => i.group === name) })).filter(y => y.items.length);
// A game with no entry in looks.js still gets a planet, picked from its name.
const autoLook = id => { const h = [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7), hue = h % 360, c = (d, s, l) => '#' + new THREE.Color().setHSL((hue + d) % 360 / 360, s, l).getHexString();
  return { k: [0, 1, 2, 3, 4, 5, 6, 15, 16][h % 9], c: [c(0, .6, .38), c(35, .65, .58), c(170, .8, .68)], atm: c(10, .8, .68) }; };
const lookOf = id => LOOKS[id] || (LOOKS[id] = autoLook(id));
const SECTIONS = {
  galaxy: { name: 'Playverse', neb: ['#16306a', '#5a2348'], systems: [] },
  hub: { name: 'Choose your section', neb: ['#1b4f7a', '#7a2f4f'], parent: 'galaxy', systems: [{ name: '', items: [
    { id: 'games', name: 'Games', tag: GAMES_.length + ' planets', look: 'sec-games', to: 'games' },
    { id: 'calculator', name: 'Calculator Games', tag: CALC.length + ' planets', look: 'sec-calculator', to: 'calculator' },
    { id: 'formulas', name: 'Evo Formulas', tag: FORMULA_.length + ' planets, coming soon', look: 'sec-formulas', to: 'formulas' },
    { id: 'classified', name: 'Classified', tag: 'Locked', hole: true, text: 'A new section is being set up. Details redacted.' },
    { id: 'request', name: 'Request a game', tag: '', look: 'sec-request', href: 'games.html#request' }
  ] }] },
  games: { name: 'Games', pre: 'game-', neb: ['#174a8a', '#8a3a3a'], parent: 'hub', systems: group(GAMES_, ['Racing', 'Action', 'Arcade', 'Idle & Tycoon', 'Strategy', 'Adventure']) },
  calculator: { name: 'Calculator Games', pre: 'calc-', neb: ['#125a44', '#3a6a1c'], parent: 'hub', pix: true, systems: group(CALC, ['Arcade', 'Puzzles', 'Board games', 'Cards and luck', 'Words and numbers', 'Action and sims']) },
  formulas: { name: 'Evo Formulas', pre: 'formula-', neb: ['#2a3490', '#7a5a1c'], parent: 'hub', systems: group(FORMULA_, ['Evo Formulas']) }
};
const ROUTES = { '': { sec: 'galaxy', sys: 0 }, hub: { sec: 'hub', sys: 0 }, classified: { sec: 'hub', sys: 0, item: 'classified' } };
for (const sec of ['games', 'calculator', 'formulas']) {
  const S = SECTIONS[sec]; ROUTES[sec] = { sec, sys: 0 };
  S.systems.forEach((y, sys) => { y.hash = sec + '-' + slug(y.name); ROUTES[y.hash] = { sec, sys };
    y.items.forEach(it => { it.hash = S.pre + it.id; it.look = it.id; ROUTES[it.hash] = { sec, sys, item: it.id }; }); });
}
SECTIONS.hub.systems[0].items.forEach(i => i.hash = i.id);

/* ---------- 3D setup ---------- */
/* Quality tiers: 'full' (best looking), 'medium' (lighter 3D) and 'lite' (a still picture, no 3D). The tier is chosen once, before the first frame:
   the visitor's own choice wins; otherwise a weak machine (little memory, few cores, or software drawing) gets a lighter tier. Slow frames can still move it down later. */
const CHOICE = (() => { try { return localStorage.getItem('pv-quality') || 'auto'; } catch (e) { return 'auto'; } })();
const guess = () => { const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 8;
  if (mem <= 2) return 'lite'; if (mem <= 4 || cores <= 4) return 'medium'; return 'full'; };
let tier = CHOICE === 'balanced' ? 'medium' : ['full', 'lite'].includes(CHOICE) ? CHOICE : guess();
const goLite = () => { document.body.classList.add('nogl'); tier = 'lite'; };
let gl = null;
if (tier !== 'lite') {
  try { gl = new T.WebGLRenderer({ canvas: $('sky'), antialias: tier === 'full', powerPreference: 'high-performance' });
    // Software drawing (no graphics card) is far too slow for the 3D scene, unless the visitor asked for it.
    const g = gl.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'), name = e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : '';
    if (CHOICE !== 'full' && (/swiftshader|llvmpipe|software|microsoft basic/i.test(name) || g.getParameter(g.MAX_TEXTURE_SIZE) < 4096)) { gl.forceContextLoss(); gl.dispose(); gl = null; goLite(); }
  } catch (e) { console.warn('3D start failed', e); gl = null; goLite(); }
} else goLite();
const FOV = 40, TAN = Math.tan(FOV * Math.PI / 360), D = 100;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(FOV, 1, .1, 3000);
let W = 1, H = 1, U = 1, dpr = tier === 'medium' ? 1 : Math.min(devicePixelRatio || 1, 1.5), now = 0, sway = 0;
const time = { value: 0 }, px = { value: 1 }, gpx = { value: 1 };
const col = h => new T.Color(h);
const mat = (vs, fs, u, o) => new T.ShaderMaterial(Object.assign({ vertexShader: vs, fragmentShader: fs, uniforms: u }, o));
const ADD = { transparent: true, depthWrite: false, blending: T.AdditiveBlending };
const BALL = new T.SphereGeometry(1, 64, 48), QUAD = new T.PlaneGeometry(2, 2);
const EGG = (() => { const g = new T.SphereGeometry(1, 64, 48), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), f = 1 - .13 * y; p.setXYZ(i, p.getX(i) * f * .92, y * 1.18, p.getZ(i) * f * .92); }
  g.computeVertexNormals(); return g; })();
const DONUT = new T.TorusGeometry(.66, .37, 40, 96);
const BLOCKS = (() => { // a ball made of cubes, outer faces only
  const N = 5, on = new Set(), P = [], O = [], key = (x, y, z) => x + ',' + y + ',' + z;
  for (let x = -N; x <= N; x++) for (let y = -N; y <= N; y++) for (let z = -N; z <= N; z++) {
    const bump = Math.sin(x * 1.7 + z) * .22 + Math.cos(y * 1.3 - z * .8) * .22; if (Math.hypot(x, y, z) < 4.55 + bump) on.add(key(x, y, z)); }
  const dirs = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
  for (const k of on) { const c = k.split(',').map(Number);
    for (const d of dirs) { if (on.has(key(c[0] + d[0], c[1] + d[1], c[2] + d[2]))) continue;
      const u = [d[1], d[2], d[0]], v = [d[2], d[0], d[1]], q = (a, b) => c.map((m, i) => (m + d[i] * .5 + u[i] * a + v[i] * b) / 5);
      const A = q(-.5, -.5), B = q(.5, -.5), C = q(.5, .5), E = q(-.5, .5);
      const n = [(B[1]-A[1])*(C[2]-A[2])-(B[2]-A[2])*(C[1]-A[1]), (B[2]-A[2])*(C[0]-A[0])-(B[0]-A[0])*(C[2]-A[2]), (B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0])];
      const flip = n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < 0;
      for (const w of flip ? [A, C, B, A, E, C] : [A, B, C, A, C, E]) { P.push(...w); O.push(...d); } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(O, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); return g; })();

const surface = (L, light, pix) => mat(PLANET_VS, PLANET_FS, { k: { value: L.k }, pix: { value: pix || 0 }, s: { value: L.s || 0 }, t: time, rim: { value: L.rim ?? 1 },
  a: { value: col(L.c[0]) }, b: { value: col(L.c[1]) }, c: { value: col(L.c[2]) }, atm: { value: col(L.atm || L.c[2]) }, uL: light });
const paint = (c, light) => surface({ k: 17, c: [c, c, c], rim: 0 }, light);

function makePlanet(it, light, pixels) {
  const root = new T.Group(), tilt = new T.Group(), P = { it, root, tilt, live: [], R: 1, vx: 0, turn: 0 }; root.add(tilt);
  const C = { value: root.position };
  if (it.hole) {
    const m = new T.Mesh(QUAD, mat(FLAT_VS, HOLE_FS, { t: time }, { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }));
    m.scale.setScalar(4.6); root.add(m); P.size = .8; return P;
  }
  const L = Object.assign({}, lookOf(it.look)), pix = L.pix || (pixels ? 20 : 0); P.L = L; P.size = L.size || 1;
  if (L.s === undefined) L.s = [...it.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 97, 7) / 24;
  if (L.k === 12 && !(L.s >= 5)) L.s = 1;
  if (L.extra === 'satellite') { // a little radio satellite
    const b = (w, h, d, c, x, y, z) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), paint(c, light)); m.position.set(x, y, z); tilt.add(m); return m; };
    b(.6, .8, .6, '#e8c37a', 0, 0, 0); b(1.1, .62, .05, '#5b95ea', -.95, 0, 0); b(1.1, .62, .05, '#5b95ea', .95, 0, 0);
    for (const x of [-1.22, -.95, -.68, .68, .95, 1.22]) b(.03, .62, .07, '#a9c8f0', x, 0, 0);
    const dish = new T.Mesh(new T.SphereGeometry(.42, 32, 12, 0, 6.3, 0, 1.1), paint('#f4f6f8', light)); dish.material.side = T.DoubleSide; dish.rotation.x = Math.PI; dish.position.y = .85; tilt.add(dish);
    b(.04, .5, .04, '#ffffff', 0, .68, 0); tilt.rotation.set(.45, .5, -.5); P.live.push(t => { tilt.rotation.y = .5 + Math.sin(t * .4) * .5; }); return P;
  }
  const body = new T.Mesh(L.k === 8 ? DONUT : L.k === 9 ? BLOCKS : L.k === 10 && !pix ? EGG : BALL, surface(L, light, pix)); tilt.add(body);
  tilt.rotation.set(L.k === 8 ? -.75 : .22, L.k === 8 ? .35 : 0, L.k === 13 ? -.06 : -.28);
  if (L.k !== 8 && L.k !== 9) {
    const h = new T.Mesh(QUAD, mat(FLAT_VS, HALO_FS, { atm: { value: col(L.atm || L.c[2]) }, uL: light, uC: C, g: { value: pix ? .45 : L.k === 10 ? .3 : .85 } }, ADD)); h.scale.setScalar(1.7); h.position.z = -.05; h.renderOrder = -1; root.add(h);
  }
  const spin = L.k === 8 ? 'z' : 'y', rate = L.k === 1 ? .16 : .1; P.base = (L.s * 1.7) % 6;
  P.live.push(t => { body.rotation[spin] = P.turn + (L.k === 13 ? Math.sin(t * .35 + L.s) * .5 : P.base + t * rate); });
  if (L.ring) {
    const r = L.ring, m = new T.Mesh(QUAD, mat(FLAT_VS, RING_FS, { a: { value: col(r.a) }, b: { value: col(r.b) }, uL: light, uC: C, k: { value: r.k }, uR: { value: 1 }, s: { value: L.s }, r0: { value: r.r[0] }, r1: { value: r.r[1] }, t: time }, { transparent: true, side: T.DoubleSide, depthWrite: false }));
    m.scale.setScalar(r.r[1]); const g = new T.Group(); g.rotation.set(r.tilt ? 1.15 : .98, r.tilt || 0, 0); g.add(m); tilt.add(g); P.ring = m; P.wide = r.r[1];
    if (r.k) P.live.push(t => { m.rotation.z = t * (r.k === 1 ? .03 : .12); });
    if (L.extra === 'cars') ['#ff8a1c', '#28d0c0', '#f4f4f4'].forEach((c, i) => { const car = new T.Group();
      for (const [w, h, d, x, z, cc] of [[.3, .1, .06, 0, .06, c], [.05, .17, .05, -.14, .11, c], [.05, .19, .03, .15, .05, c], [.07, .2, .07, .08, .04, '#15161a'], [.07, .2, .07, -.09, .04, '#15161a']]) { const b = new T.Mesh(new T.BoxGeometry(w, h, d), paint(cc, light)); b.position.set(x, 0, z); car.add(b); }
      g.add(car); P.live.push(t => { const a = t * (.62 - i * .035) + i * .7, q = 1.68 + i * .08; car.position.set(Math.cos(a) * q, Math.sin(a) * q, 0); car.rotation.z = a + Math.PI / 2; }); });
  }
  const orbit = (o, r, sp, inc, ph) => { const g = new T.Group(); g.rotation.x = inc; g.add(o); tilt.add(g); P.live.push(t => { const a = t * sp + ph; o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); o.rotation.y = -a; }); };
  const moon = (c, r) => { const m = new T.Mesh(BALL, surface({ k: 6, c, atm: c[1], rim: .4, s: r * 30 }, light, pix && 9)); m.scale.setScalar(r); return m; };
  if (L.extra === 'moons') { orbit(moon(['#8a8f9c', '#c9ccd4', '#f0f0f0'], .17), 2.35, .3, .1, 1); orbit(moon(['#b5703c', '#e0a870', '#ffe0b0'], .11), 2.75, -.2, -.25, 3.4); }
  if (L.extra === 'pixmoon') orbit(moon(['#5a7a3c', '#b8e07a', '#f0ffc0'], .2), 1.75, .35, .05, .6);
  if (L.extra === 'debris') for (let i = 0; i < 26; i++) { const m = new T.Mesh(i % 3 ? new T.TetrahedronGeometry(1, 0) : new T.BoxGeometry(1.3, .8, .5), paint(['#8b7a62', '#5f5a56', '#a5683a'][i % 3], light)); m.scale.setScalar(.03 + (i * 7 % 5) * .011); m.rotation.set(i, i * 2, i * 3); orbit(m, 1.38 + (i * 13 % 10) * .035, .16 + (i % 4) * .01, .3 + (i % 5) * .03, i * 2.4); }
  if (L.extra === 'drone') { const d = new T.Group(), b = (w, h, e, c, x, y, z) => { const m = new T.Mesh(new T.BoxGeometry(w, h, e), paint(c, light)); m.position.set(x, y, z); d.add(m); };
    b(.16, .06, .22, '#f2f4f8', 0, 0, 0); b(.1, .09, .1, '#ffb52e', 0, -.07, 0); b(.4, .02, .03, '#c8d0dc', 0, .02, .12); b(.4, .02, .03, '#c8d0dc', 0, .02, -.12);
    for (const x of [-.2, .2]) for (const z of [-.12, .12]) { const m = new T.Mesh(new T.CylinderGeometry(.085, .085, .012, 16), paint('#38c6ff', light)); m.position.set(x, .05, z); d.add(m); } orbit(d, 1.32, .5, .35, 1); }
  if (L.extra === 'beam') { const g = new T.Group(); for (const q of [0, Math.PI]) { const m = new T.Mesh(new T.ConeGeometry(.34, 1.5, 32, 1, true), new T.ShaderMaterial(Object.assign({ side: T.DoubleSide,
      vertexShader: 'varying float y;void main(){y=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float y;void main(){gl_FragColor=vec4(vec3(.3,1.,.85)*y*y*.4,1.);}' }, ADD))); const h = new T.Group(); m.position.y = -1.65; h.add(m); h.rotation.z = q + 1.2; g.add(h); } tilt.add(g); P.live.push(t => { g.rotation.y = t * .35; }); }
  if (L.extra === 'snake') { const pts = []; for (let i = 0; i <= 60; i++) { const a = i / 60 * 5.3, y = Math.sin(a * 3) * .2; pts.push(new T.Vector3(Math.cos(a) * 1.13, y, Math.sin(a) * 1.13)); }
    const g = new T.Group(), L2 = { k: 18, c: ['#ff9a2c', '#ffe05a', '#ff9a2c'], rim: .3 }; g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 160, .115, 14), surface(L2, light)));
    const add = (p, r, c) => { const m = new T.Mesh(BALL, paint(c, light)); m.scale.setScalar(r); m.position.copy(p); g.add(m); }; const e = pts[60], dir = e.clone().sub(pts[58]).normalize(), out = e.clone().setY(0).normalize();
    add(e, .17, '#ffb03a'); add(pts[0], .115, '#ff9a2c'); for (const y of [-.09, .09]) { const q = e.clone().addScaledVector(out, .11).addScaledVector(dir, .07).add(new T.Vector3(0, y, 0)); add(q, .055, '#ffffff'); add(q.clone().addScaledVector(out, .035).addScaledVector(dir, .02), .032, '#101014'); }
    g.rotation.x = .35; tilt.add(g); P.live.push(t => { g.rotation.y = -t * .28; }); }
  return P;
}

/* ---------- Backdrop: nebula, stars, warp streaks, comet ---------- */
const seeded = n => () => (n = (n * 16807) % 2147483647) / 2147483647;
const nebRT = new T.WebGLRenderTarget(640, 640, { depthBuffer: false }), nebU = { a: { value: col('#000') }, b: { value: col('#000') }, s: { value: 1 }, asp: { value: 1 }, g: { value: 1 } };
const nebScene = new T.Scene(), nebCam = new T.OrthographicCamera(-1, 1, 1, -1, -1, 1); nebScene.add(new T.Mesh(QUAD, mat(`varying vec2 vU;void main(){vU=uv*2.-1.;gl_Position=vec4(position.xy,0.,1.);}`, NEB_FS, nebU)));
const back = new T.Group(); scene.add(back);
const nebula = new T.Mesh(QUAD, new T.MeshBasicMaterial({ map: nebRT.texture, depthWrite: false, dithering: true })); nebula.position.z = -900; nebula.renderOrder = -10; back.add(nebula);
function points(n, fill, vs) { const p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) fill(i, p, c, s);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('col', new T.BufferAttribute(c, 3)); g.setAttribute('sz', new T.BufferAttribute(s, 1));
  const m = new T.Points(g, mat(vs, DOT_FS, { t: time, px: vs === GAL_VS ? gpx : px }, ADD)); m.frustumCulled = false; return m; }
const TINT = [[1, 1, 1], [.72, .84, 1], [1, .86, .68], [.6, .78, 1], [1, .74, .6]];
const starfield = (() => { const R = seeded(11); return points(1900, (i, p, c, s) => { const z = -120 - R() * 720, w = -z * 1.9; p.set([(R() - .5) * w * 1.5, (R() - .5) * w, z], i * 3);
  const b = Math.pow(R(), 5), k = TINT[R() * 5 | 0], l = .3 + b * .9 + R() * .22; c.set(k.map(v => v * l), i * 3); s[i] = 1.5 + b * 4.5; }, SKY_VS); })(); starfield.renderOrder = -9; back.add(starfield);
const warpU = { t: { value: 0 }, len: { value: 4 }, o: { value: 0 }, a: { value: col('#8fdcff') } };
const warp = (() => { const R = seeded(5), n = 520, p = [], e = [], sd = []; for (let i = 0; i < n; i++) { const a = R() * 6.283, r = 5 + Math.pow(R(), .7) * 75, z = R() * 255, q = R(); for (const k of [0, 1]) { p.push(Math.cos(a) * r, Math.sin(a) * r, z); e.push(k); sd.push(q); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('e', new T.Float32BufferAttribute(e, 1)); g.setAttribute('sd', new T.Float32BufferAttribute(sd, 1));
  const m = new T.LineSegments(g, mat(WARP_VS, WARP_FS, warpU, Object.assign({}, ADD, { depthTest: false }))); m.frustumCulled = false; m.visible = false; m.renderOrder = 9; scene.add(m); return m; })();
const comet = new T.Mesh(QUAD, mat(FLAT_VS, `varying vec2 vU;uniform float o;void main(){float x=(vU.x+1.)*.5;float f=x*x*x*smoothstep(1.,.97,x)*smoothstep(1.,0.,abs(vU.y)/(.1+x*.9));gl_FragColor=vec4(vec3(.8,.92,1.)*f*o,1.);}`, { o: { value: 0 } }, ADD)); comet.position.z = -500; comet.scale.set(38, .8, 1); back.add(comet);

/* ---------- The galaxy ---------- */
const galaxy = new T.Group(), galSpin = new T.Group(); galaxy.add(galSpin); scene.add(galaxy);
function buildGalaxy() {
  const R = seeded(77), gauss = () => (R() + R() + R() + R() - 2) / 1.15, n = tier === 'medium' ? 9000 : innerWidth < 700 ? 14000 : 24000, boost = Math.pow(64000 / n, .75), core = col('#ffe2b0'), mid = col('#8fb4ff'), out = col('#3f7bff'), pink = col('#ff5a8e'), k = new T.Color();
  galSpin.add(points(n, (i, p, c, s) => {
    const u = R(); let x, y, z, l, size;
    if (u < .2) { const r = Math.pow(R(), 1.7) * 15, a = R() * 6.283, h = gauss() * 4.2 * Math.exp(-r / 10) * Math.min(1, .15 + r / 5); x = Math.cos(a) * r; y = Math.sin(a) * r; z = h; k.copy(core).lerp(mid, R() * .22 + r / 60); l = .11; size = .34 + R() * .3; }
    else { const r = 6 + Math.pow(R(), .8) * 52, main = R() < .74, arm = main ? (R() * 2 | 0) * 3.1416 : 1.35 + (R() * 2 | 0) * 3.1416, a = arm + Math.log(r / 5) * 2.35, sp = (main ? 2.9 : 4.2) + r * .085, loose = R() < .34 ? 3 : 1;
      x = Math.cos(a) * r + gauss() * sp * loose; y = Math.sin(a) * r + gauss() * sp * loose; z = gauss() * (1.1 + 6 / (1 + r * .2)) * .6; k.copy(core).lerp(mid, clamp(r / 22, 0, 1)).lerp(out, clamp((r - 20) / 42, 0, 1) * .85);
      const hot = R(); if (hot < .035 && r > 12) { k.copy(pink); l = .45; size = .5 + R() * .6; } else { l = (.13 + R() * .2) * clamp(.45 + r / 40, .5, 1); size = .26 + R() * .34; if (hot > .996) { l = .8; size = .8 + R() * .7; k.lerp(col('#ffffff'), .35); } } l *= loose > 1 ? .55 : 1; }
    p.set([x, y, z], i * 3); l *= boost; c.set([k.r * l, k.g * l, k.b * l], i * 3); s[i] = size * .8 * Math.pow(boost, .2); }, GAL_VS));
  // soft gas along the arms
  galSpin.add(points(420, (i, p, c, s) => { const r = 4 + Math.pow(R(), .75) * 46, a = (i % 2) * 3.1416 + Math.log(r / 5) * 2.35 + gauss() * .13; p.set([Math.cos(a) * r, Math.sin(a) * r, 0], i * 3);
    k.copy(core).lerp(out, clamp(r / 26, 0, 1)); if (i % 9 === 0 && r > 12) k.copy(pink); const l = .03 * (1.2 - r / 60) * clamp(r / 14, .3, 1); c.set([k.r * l, k.g * l, k.b * l], i * 3); s[i] = 12 + R() * 13; }, GAL_VS));
  const glow = new T.Mesh(QUAD, mat(FLAT_VS, `varying vec2 vU;void main(){float r=length(vU);float f=exp(-r*13.)*.95+exp(-r*4.8)*.3;f*=smoothstep(1.,.6,r);gl_FragColor=vec4(mix(vec3(1.,.72,.45),vec3(1.,.96,.86),exp(-r*9.))*f,1.);}`, {}, ADD)); glow.scale.setScalar(34); galaxy.add(glow);
}

/* ---------- Sections ---------- */
const built = {}, tmp = new T.Vector3();
function build(sec) {
  if (built[sec]) return built[sec];
  const S = SECTIONS[sec], g = new T.Group(), B = built[sec] = { g, sys: [] }; g.visible = false; scene.add(g);
  S.systems.forEach((y, i) => {
    const sg = new T.Group(), light = { value: new T.Vector3() }, Y = { g: sg, light, planets: [], labels: [], y }; g.add(sg); B.sys.push(Y);
    if (sec !== 'hub') {
      const a = { value: col(y.sun) }; Y.sun = new T.Group(); Y.sun.add(new T.Mesh(BALL, mat(PLANET_VS, STAR_FS, { a, t: time }))); const c = new T.Mesh(QUAD, mat(FLAT_VS, CORONA_FS, { a, t: time }, ADD)); c.scale.setScalar(5); c.position.z = -.6; Y.sun.add(c); sg.add(Y.sun);
      Y.orbits = [0, 1].map(() => { const pts = []; for (let k = 0; k < 160; k++) pts.push(Math.cos(k / 80 * Math.PI), Math.sin(k / 80 * Math.PI), 0); const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); const l = new T.LineLoop(G, new T.LineBasicMaterial({ color: col(y.sun).lerp(col('#fff'), .5), transparent: true, opacity: .2, depthWrite: false })); l.position.z = -6; sg.add(l); return l; });
      const e = document.createElement('div'); e.className = 'sun'; e.innerHTML = '<span></span>'; e.firstChild.textContent = y.name; Y.sunEl = e;
    }
    y.items.forEach(it => { const P = makePlanet(it, light, S.pix); sg.add(P.root); P.sys = i;
      const w = document.createElement('div'); w.className = 'w' + (sec === 'hub' && it.id !== 'request' ? ' big' : ''); const b = document.createElement(it.href ? 'a' : 'button');
      if (it.href) { b.href = it.href; } else { b.type = 'button'; b.onclick = () => nav(it.to || it.hash); }
      b.innerHTML = `<strong>${esc(it.name)}</strong>` + (sec === 'hub' && it.tag ? `<small>${esc(it.tag)}</small>` : ''); w.append(b); P.el = w; P.btn = b; Y.planets.push(P); });
  });
  return B;
}

function layout(sec) {
  const B = built[sec]; if (!B) return; const tall = H > W, tight = H < 520;
  B.gap = W * U * 1.2;
  B.sys.forEach((Y, i) => {
    Y.g.position.x = i * B.gap; Y.n = Y.planets.length;
    if (sec === 'hub') {
      const m = tight ? H * .16 : tall ? Math.min(W * .165, H * .095) : Math.min(W * .085, H * .145);
      const at = tall ? { games: [.36, .24, 1.12], calculator: [.7, .46, .92], formulas: [.27, .6, .86], classified: [.68, .79, .62], request: [.24, .84, .4] }
        : { games: [.22, .42, 1.2], calculator: [.45, .6, 1], formulas: [.66, .34, .9], classified: [.86, .6, .68], request: [.64, .77, .4] };
      Y.planets.forEach(P => { const [x, y, r] = at[P.it.id]; P.r = m * r; P.R = P.r * U; P.root.scale.setScalar(P.R); P.home = [(x - .5) * W * U, -(y - .5) * H * U + (tight ? 2 : 0)]; P.root.position.set(P.home[0], P.home[1], 0); if (P.ring) P.ring.material.uniforms.uR.value = P.R; });
      Y.light.value.set(-W * U * .7, H * U * .8, 70);
      return;
    }
    const top = tight ? 56 : 88, bot = B.sys.length > 1 ? (tight ? 80 : 100) : 34, area = H - top - bot; Y.cy = -(top + area / 2 - 8 - H / 2) * U;
    const base = clamp(Math.min(W, area) * (tight ? .085 : Y.n < 6 && !tall ? .108 : tall ? .097 : .086), 17, 72);
    let rx = W / 2 - (W < 600 ? 66 : 100), ry = area / 2 - base - (tight ? 24 : 34); rx = Math.min(rx, Math.max(ry, 90) * (tight ? 4 : 2.15)); ry = Math.min(ry, rx * 2.05);
    if (Y.n < 4) { rx *= .8; ry *= .85; }
    Y.rx = rx * U; Y.ry = ry * U; Y.base = base;
    // even spacing along the ellipse
    const S = 720, arc = [0], pt = k => [Math.cos(k / S * 6.28319) * rx, Math.sin(k / S * 6.28319) * ry]; for (let k = 1; k <= S; k++) { const a = pt(k - 1), b = pt(k); arc.push(arc[k - 1] + Math.hypot(a[0] - b[0], a[1] - b[1])); }
    const off = tall ? (Y.n % 2 ? .25 : .25 + .5 / Y.n) : (Y.n % 2 ? .75 : Y.n < 4 ? .06 : .5 / Y.n);
    Y.planets.forEach((P, j) => { const want = ((j / Y.n + off) % 1) * arc[S]; let k = 0; while (arc[k] < want) k++; P.th = k / S * 6.28319; P.f = Y.n > 4 && j % 2 && !(Y.n % 2 && j === Y.n - 1) ? .88 : 1; });
    const sr = clamp(Math.min(rx, ry) * .3, 13, 62); Y.sr = sr; Y.sun.scale.setScalar(sr * U); Y.sun.position.set(0, Y.cy, 0);
    Y.orbits.forEach((l, j) => { const f = j ? .88 : 1; l.visible = !j || Y.n > 4; l.scale.set(Y.rx * f, Y.ry * f, 1); l.position.y = Y.cy; });
    Y.light.value.set(Y.g.position.x, Y.cy, 34);
    Y.planets.forEach(P => { P.r = base * P.size * (P.wide ? .84 : 1) * (1 - Math.sin(P.th) * .12); P.R = P.r * U; P.root.scale.setScalar(P.R); if (P.ring) P.ring.material.uniforms.uR.value = P.R; });
    place(Y);
  });
  // ring and halo shaders want world positions
  B.g.updateMatrixWorld(true);
}
function place(Y) { const a = Math.sin(sway * .13) * .045; for (const P of Y.planets) { if (P.home) { const j = P.home[0]; P.root.position.y = P.home[1] + Math.sin(sway * .4 + j) * .5; continue; } const th = P.th + a; P.root.position.set(Math.cos(th) * Y.rx * P.f, Y.cy + Math.sin(th) * Y.ry * P.f, 0); } }

/* ---------- Navigation ---------- */
let at = { sec: 'galaxy', sys: 0 }, shown = 'galaxy', view = { x: 0, y: 0, z: D }, tw = null, drag = null, glide = 0;
const anim = { warp: 0, flash: 0 };
const nav = h => { if (location.hash.slice(1) === h) return; location.hash = h; };
const planetOf = s => s.item && built[s.sec] ? built[s.sec].sys[s.sys].planets.find(p => p.it.id === s.item) : null;
function aim(s) {
  if (s.sec === 'galaxy') return { x: 0, y: 0, z: D };
  const B = built[s.sec], P = planetOf(s), gx = B.sys[s.sys].g.position.x; if (!P) return { x: gx, y: 0, z: D };
  const c = $('card'), side = W >= 820, low = !side && H < 520; const ch = c.offsetHeight, cw = c.offsetWidth;
  const aw = side ? W - cw - 28 : low ? W - cw : W, ah = side || low ? H : H - ch, room = ah - 64;
  const r = Math.min(aw * .3, room * .34, 250) / (P.wide ? P.wide * .62 : P.it.hole ? 1.5 : 1), sx = aw / 2, sy = 64 + room / 2, u = P.R / r, w = P.root.position;
  return { x: gx + w.x - (sx - W / 2) * u, y: w.y + (sy - H / 2) * u, z: u * H / 2 / TAN };
}
const ease = { io: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2, i: x => x * x * x, o: x => 1 - Math.pow(1 - x, 3.2) };
const fly = (to, dur, e, done, arc) => { tw = { from: { ...view }, to, t: 0, dur: calm.matches ? .001 : dur, e, done, arc: arc || 0 }; };

function show(sec) {
  shown = sec; galaxy.visible = sec === 'galaxy'; for (const k in built) built[k].g.visible = k === sec;
  const box = $('labels'); box.textContent = ''; if (sec !== 'galaxy') { build(sec).g.visible = true; layout(sec); built[sec].sys.forEach(Y => { if (Y.sunEl) box.append(Y.sunEl); Y.planets.forEach(P => box.append(P.el)); }); }
  const n = SECTIONS[sec].neb; nebU.a.value.set(n[0]); nebU.b.value.set(n[1]); nebU.s.value = sec.length * 1.73 + n[0].charCodeAt(2) * .1; nebU.g.value = sec === 'galaxy' ? .5 : 1; paintSky();
}
function paintSky() { nebU.asp.value = W / H; gl.setRenderTarget(nebRT); gl.render(nebScene, nebCam); gl.setRenderTarget(null); }

function route() {
  const s = ROUTES[location.hash.slice(1)] || ROUTES['']; const was = at; at = s; ui(s);
  if (!gl) { if (s.sec !== 'galaxy' && !s.item && !$('atlas').open) openAtlas(); return; }
  if (shown === s.sec) {
    if (s.sec !== 'galaxy') layout(s.sec);
    const far = was.item && s.item && was.item !== s.item; fly(aim(s), was.item || s.item ? 1.15 : .8, s.item || was.item ? ease.io : ease.o, null, far ? 26 : 0); return;
  }
  // Zoom into what was chosen, jump, then arrive in the next place.
  const depth = { galaxy: 0, hub: 1 }, dn = x => depth[x] ?? 2, inward = dn(s.sec) >= dn(shown);
  let to = { x: view.x, y: view.y, z: D * 2.3 };
  if (inward) { to = shown === 'galaxy' ? { x: 9, y: -5, z: 6 } : { x: 0, y: 0, z: 30 }; const P = shown === 'hub' && built.hub.sys[0].planets.find(p => p.it.to === s.sec); if (P) to = { x: P.root.position.x, y: P.root.position.y, z: P.R * 2.1 }; }
  const n = SECTIONS[s.sec].neb; warpU.a.value.set(n[0]).lerp(col('#bfe6ff'), .6); anim.dir = inward ? 1 : -1; anim.go = true;
  $('flash').style.background = `radial-gradient(circle,#fff6e4,${n[0]} 75%)`;
  fly(to, inward ? 1.15 : .7, ease.i, () => {
    show(s.sec); anim.go = false; const P = built.hub && s.sec === 'hub' && !inward ? built.hub.sys[0].planets.find(p => p.it.to === was.sec) : null, end = aim(at);
    view = inward ? { x: end.x, y: end.y, z: end.z + D * 1.5 } : P ? { x: P.root.position.x, y: P.root.position.y, z: P.R * 3 } : { x: 0, y: 0, z: 14 };
    fly(end, 1.35, ease.o); });
}

/* ---------- Interface ---------- */
const ARROW = { l: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5 8 12l6.5 7"/></svg>', r: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5 16 12l-6.5 7"/></svg>' };
let docked = '';
function ui(s) {
  const S = SECTIONS[s.sec], y = S.systems[s.sys], it = s.item && y.items.find(i => i.id === s.item), n = y ? y.items.length : 0;
  document.body.dataset.level = s.sec === 'galaxy' ? 'galaxy' : it ? 'planet' : 'system';
  $('labels').classList.toggle('off', !!it);
  $('where').querySelector('b').textContent = it ? (s.sec === 'hub' ? 'Classified' : y.name) : S.name;
  $('where').querySelector('span').textContent = s.sec === 'hub' ? '' : it ? (S.name === y.name ? '' : S.name) : s.sec === 'formulas' ? n + ' planets, coming soon' : y ? `${y.name}, ${n} planets` : '';
  $('back').querySelector('span').textContent = it ? (s.sec === 'hub' ? 'Sections' : y.name) : s.sec === 'hub' ? 'Galaxy' : 'Sections';
  $('back').onclick = () => nav(it ? (s.sec === 'hub' ? 'hub' : y.hash) : S.parent === 'galaxy' ? '' : S.parent);
  const many = S.systems.length > 1; $('dock').classList.toggle('on', many);
  if (many) {
    const box = $('chips'); if (docked !== s.sec) { docked = s.sec; box.innerHTML = S.systems.map(g => `<button type="button" data-h="${g.hash}" style="--c:${g.sun}"><i></i>${esc(g.name)}</button>`).join(''); }
    [...box.children].forEach((b, i) => b.setAttribute('aria-current', i === s.sys)); const b = box.children[s.sys]; requestAnimationFrame(() => box.scrollTo({ left: b.offsetLeft - box.offsetLeft - (box.clientWidth - b.offsetWidth) / 2, behavior: calm.matches ? 'auto' : 'smooth' }));
  }
  const c = $('card'); c.hidden = !it; c.innerHTML = it ? card(s, y, it) : ''; if (it) { c.scrollTop = 0; playClip(c, it); }
}
const shot = it => it.img ? `<img src="${it.img}" alt="${esc(it.name)} screenshot">` : '';
// The gameplay clip in a game's preview. If it can't load, the screenshot takes its place; if it isn't allowed to start by itself, it gets a play button.
function playClip(c, it) {
  const v = c.querySelector('video'); if (!v) return;
  v.muted = true; v.onerror = () => { v.outerHTML = shot(it); };
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) { v.controls = true; return; }
  v.play().catch(() => { v.controls = true; });
}
function card(s, y, it) {
  const i = y.items.indexOf(it), L = y.items.length; let pic = '', act = '', more = '';
  if (s.sec === 'games') { pic = it.clip ? `<video src="${it.clip}"${it.img ? ` poster="${it.img}"` : ''} aria-label="${esc(it.name)} gameplay" muted loop playsinline preload="auto"></video>` : shot(it); act = `<a href="${it.link}">Play</a>`; }
  if (s.sec === 'calculator') { if (it.img) pic = `<img class="lcd" src="${it.img}" alt="${esc(it.name)} on the calculator">`; act = `<a href="${it.link}">Get it on my calculator</a>`;
    more = `<p class="fine">${esc(it.keys)}</p><p class="fine">Made by ${esc(it.by)}.${it.jb ? ' Needs the arTIfiCE jailbreak on OS 5.5 or newer.' : ''}</p>`; }
  if (s.sec === 'formulas') { pic = `<div class="eq">${esc(it.eq)}</div>`; more = '<p class="fine">Sending this one to a TI-84 Evo is coming soon.</p>'; }
  const step = L > 1 && s.sec !== 'hub' ? `<button type="button" data-h="${y.items[(i + L - 1) % L].hash}" aria-label="Previous planet">${ARROW.l}</button>${act}<button type="button" data-h="${y.items[(i + 1) % L].hash}" aria-label="Next planet">${ARROW.r}</button>` : act;
  return `${pic}<div class="body"><h2>${esc(it.name)}</h2><div class="tag">${esc(it.tag)}</div><p>${esc(it.text)}</p>${more}${step ? `<div class="acts">${step}</div>` : ''}</div>`;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-h]'); if (b) { if ($('atlas').open) $('atlas').close(); nav(b.dataset.h); } });
let frozen = false;
const goMenu = () => { document.body.dataset.level = 'menu'; document.body.classList.add('menu'); history.replaceState(null, '', '#menu'); setTimeout(() => { document.body.classList.add('blurbg'); setTimeout(() => { frozen = true; }, 2200); }, calm.matches ? 0 : 1500); };
$('enter').onclick = () => { if (!gl || calm.matches) { goMenu(); return; } anim.dir = 1; anim.go = true; warpU.a.value.set('#16306a').lerp(col('#bfe6ff'), .6); $('flash').style.background = 'radial-gradient(circle,#fff6e4,#16306a 75%)';
  fly({ x: 9, y: -5, z: 6 }, 1.1, ease.i, () => { anim.go = false; view = { x: 9, y: -5, z: D * 1.7 }; goMenu(); fly({ x: 0, y: 0, z: D * .62 }, 2.2, ease.o); }); };
$('classified').onclick = function () { this.querySelector('small').textContent = '🔒 a new section is being set up'; };
if (location.hash === '#menu') { document.body.dataset.level = 'menu'; document.body.classList.add('menu', 'blurbg'); frozen = true; } $('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
function step(d) { const y = SECTIONS[at.sec].systems; if (at.item) { const l = y[at.sys].items; if (at.sec !== 'hub') nav(l[(l.findIndex(i => i.id === at.item) + d + l.length) % l.length].hash); return; } const n = at.sys + d; if (y.length > 1 && y[n]) nav(y[n].hash); }

const LISTS = ['games', 'calculator', 'formulas'];
function fill() {
  const q = $('q').value.trim().toLowerCase(); let h = '';
  for (const k of LISTS) { const S = SECTIONS[k]; let part = '';
    for (const y of S.systems) { const l = y.items.filter(i => (i.name + ' ' + i.group + ' ' + i.tag + ' ' + i.text).toLowerCase().includes(q)); if (l.length) part += (S.systems.length > 1 ? `<h3 style="--c:${y.sun}"><i></i>${esc(y.name)}</h3>` : '') + '<ul>' + l.map(i => { const c = lookOf(i.id).c; return `<li><button type="button" data-h="${i.hash}">${i.img ? `<img class="pic" loading="lazy" src="${i.img}" alt="">` : `<span class="pic" style="--a:${c[0]};--b:${c[1]}"></span>`}<span><b>${esc(i.name)}</b><small>${esc(i.tag)}</small></span></button></li>`; }).join('') + '</ul>'; }
    if (part) h += `<h2>${esc(S.name)}</h2>` + part; }
  $('list').innerHTML = h || '<p id="none">No planet matches that. Try a shorter word.</p>'; $('list').scrollTop = 0;
}
function openAtlas() { $('q').value = ''; fill(); $('atlas').showModal(); if (matchMedia('(hover:none)').matches) $('shut').focus(); }
$('atlas').addEventListener('close', () => setTimeout(() => { if (!gl && !$('atlas').open && !at.item && at.sec !== 'galaxy') nav(''); }, 80)); // still-picture mode has no sky to look at behind the list
{ const q = $('qsel'); q.value = ['full', 'balanced', 'lite'].includes(CHOICE) ? CHOICE : 'auto'; q.onchange = () => { try { localStorage.setItem('pv-quality', q.value); } catch (e) {} location.reload(); }; }
$('find').onclick = openAtlas; $('shut').onclick = () => $('atlas').close(); $('q').oninput = fill;
addEventListener('keydown', e => { if ($('atlas').open || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'Escape' && at.sec !== 'galaxy') $('back').click(); else if (e.key === '/') { e.preventDefault(); openAtlas(); } });

/* Touch and mouse: swipe between systems, spin a planet, tilt the galaxy. */
const stage = $('stage'); let moved = false, wheelAt = 0, tiltX = 0, tiltY = 0;
stage.addEventListener('pointerdown', e => { if (!e.isPrimary) return; moved = false; drag = { x: e.clientX, y: e.clientY, lx: e.clientX, t: performance.now(), vx: view.x, go: false }; });
addEventListener('pointermove', e => { if (!drag || !e.isPrimary) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.go && Math.hypot(dx, dy) > 9) { drag.go = moved = true; if (tw && !tw.done) { tw = null; drag.vx = view.x + dx * U; } } if (!drag.go || (tw && tw.done)) return;
  const step_ = e.clientX - drag.lx; drag.lx = e.clientX;
  if (at.item) { const P = planetOf(at); if (P) { P.vx = step_ * .009; P.turn += P.vx; } }
  else if (at.sec === 'galaxy') { tiltX = clamp(tiltX + step_ * .003, -1.2, 1.2); tiltY = clamp(dy * .0015, -.25, .25); }
  else if (SECTIONS[at.sec].systems.length > 1) { const x = drag.vx - dx * U * 1.1, max = (SECTIONS[at.sec].systems.length - 1) * built[at.sec].gap; view.x = x < 0 ? x * .35 : x > max ? max + (x - max) * .35 : x; } });
const drop = e => { if (!drag) return; const d = drag; drag = null; if (!d.go || at.item || at.sec === 'galaxy' || (tw && tw.done) || !gl) return; const dx = e.clientX - d.x, v = dx / (performance.now() - d.t), h = at; if (Math.abs(dx) > W * .16 || Math.abs(v) > .35) step(dx < 0 ? 1 : -1); if (at === h) setTimeout(() => { if (at === h && shown === at.sec && !(tw && tw.done)) fly(aim(at), .6, ease.o); }, 30); };
addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
stage.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
stage.addEventListener('dragstart', e => e.preventDefault());
stage.addEventListener('wheel', e => { e.preventDefault(); const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY, t = performance.now(); if (Math.abs(d) < 12 || t - wheelAt < 750 || at.item) return; wheelAt = t; if (at.sec === 'galaxy') { if (d > 0) nav('hub'); } else step(d > 0 ? 1 : -1); }, { passive: false });

/* ---------- Frame loop ---------- */
function size() {
  W = innerWidth; H = innerHeight; U = 2 * D * TAN / H; if (!gl) return; gl.setPixelRatio(dpr); gl.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); px.value = dpr;
  const h = 1080 * TAN * 1.25; nebula.scale.set(h * Math.max(1, W / H), h, 1);
  const g = Math.min(W * (W < H ? 1.5 : .92), H * 1.5) * U / 118; galaxy.scale.setScalar(g); gpx.value = g * H * dpr / (2 * TAN); galaxy.position.set(0, H * U * (H < 520 ? .2 : .17), 0);
  if (shown !== 'galaxy') layout(shown); paintSky(); if (!tw) view = aim(at); else if (!tw.done) tw.to = aim(at);
}
const labels = $('labels'), V3 = new T.Vector3();
function put(el, x, y, on) { if (on) { el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; if (el.hid !== false) { el.style.display = ''; el.hid = false; } } else if (el.hid !== true) { el.style.display = 'none'; el.hid = true; } }
function frame(dt) {
  now += dt; const slow = calm.matches ? 0 : 1; time.value += dt * slow; if (!at.item) sway += dt * slow;
  if (tw) { tw.t = Math.min(1, tw.t + dt / tw.dur); const k = tw.e(tw.t), f = tw.from, o = tw.to; view = { x: f.x + (o.x - f.x) * k, y: f.y + (o.y - f.y) * k, z: f.z + (o.z - f.z) * k + Math.sin(k * Math.PI) * tw.arc }; if (tw.t >= 1) { const d = tw.done; tw = null; if (d) d(); } }
  const jump = tw && tw.done, target = jump ? tw.t : 0; anim.warp += ((anim.go ? target : 0) - anim.warp) * Math.min(1, dt * (anim.go ? 9 : 3.2)); if (calm.matches) anim.warp = 0;
  anim.flash = jump ? Math.pow(tw.t, 7) * .85 : anim.flash * Math.exp(-dt * 4.2); $('flash').style.opacity = anim.flash < .004 ? 0 : anim.flash.toFixed(3);
  warp.visible = anim.warp > .01; warpU.o.value = anim.warp * .9; warpU.t.value += dt * (anim.dir || 1) * (.3 + anim.warp * 1.6); warpU.len.value = 3 + anim.warp * 46;
  const mo = document.body.classList.contains('menu') ? 1 : 0; cam.position.set(view.x + Math.sin(now * .21) * 2.4 * mo, view.y + Math.cos(now * .17) * 1.6 * mo, view.z); warp.position.copy(cam.position); back.position.set(view.x * .93, view.y * .93, view.z - Math.min(60, view.z * .25));
  const ct = (time.value % 9) / 1.3; comet.material.uniforms.o.value = ct < 1 && slow ? Math.sin(ct * Math.PI) : 0; if (ct < 1) { const s = Math.floor(time.value / 9) % 2 ? 1 : -1; comet.position.set((ct - .5) * 260 * s, 110 - ct * 95, -500); comet.rotation.z = Math.atan2(-95, 260 * s); }
  if (shown === 'galaxy') { galaxy.rotation.set(-1.02 + tiltY, 0, .32 + (document.body.classList.contains('menu') ? now * .035 : 0)); galSpin.rotation.z = tiltX; }
  else { const B = built[shown];
    B.sys.forEach((Y, i) => { const near = Math.abs(Y.g.position.x - view.x) < B.gap * 1.05; Y.g.visible = near; const lab = near && !at.item && !jump && shown === at.sec && !(tw && tw.dur > 1.3 && tw.t < .3);
      if (near) { place(Y); for (const P of Y.planets) { if (drag === null || at.item !== P.it.id) { P.turn += P.vx; P.vx *= Math.exp(-dt * 2.2); } for (const f of P.live) f(time.value); } }
      const pr = (o, y) => { V3.set(o.x + Y.g.position.x, y, 0); const s = D / (view.z || 1); return [W / 2 + (V3.x - view.x) / U * s, H / 2 - (V3.y - view.y) / U * s, s]; };
      if (Y.sunEl) { const [x, y] = pr(Y.sun.position, Y.cy - Y.sr * U * 1.25); put(Y.sunEl, x, y, lab && H >= 520 && x > -60 && x < W + 60 && !(W < 480 && Y.n > 5)); }
      for (const P of Y.planets) { const [x, y, s] = pr(P.root.position, P.root.position.y); const on = lab && x > -80 && x < W + 80; put(P.el, x, y, on); if (on) { const r = (P.r * s * (P.it.hole ? 1.35 : P.ring && P.home ? 1.15 : 1)).toFixed(0); if (P.lr !== r) { P.lr = r; P.el.style.setProperty('--r', r + 'px'); } } } });
    if (at.sec !== 'hub') labels.style.setProperty('--lw', (W < 600 ? 112 : 170) + 'px'); else labels.style.setProperty('--lw', '220px'); }
  if (!frozen) gl.render(scene, cam);
}
/* The halo and ring shaders read a planet's centre in world space. */
const fixCentres = () => { for (const k in built) for (const Y of built[k].sys) for (const P of Y.planets) P.root.traverse(o => { const u = o.material && o.material.uniforms; if (u && u.uC) { P.wc = P.wc || new T.Vector3(); u.uC.value = P.wc; } }); };
const syncCentres = () => { const B = built[shown]; if (B) for (const Y of B.sys) if (Y.g.visible) for (const P of Y.planets) if (P.wc) P.wc.copy(P.root.position).setX(P.root.position.x + Y.g.position.x); };

addEventListener('hashchange', route); addEventListener('popstate', () => { if (!location.hash && at.sec !== 'galaxy') route(); });
if (gl) {
  gl.setClearColor('#05060d'); buildGalaxy(); size(); show('galaxy'); addEventListener('resize', size); $('sky').addEventListener('webglcontextrestored', () => setTimeout(size));
  const first = ROUTES[location.hash.slice(1)]; if (first && first.sec !== 'galaxy') { at = first; ui(first); show(first.sec); fixCentres(); view = aim(first); } else { ui(at); if (location.hash === '#menu') { view = { x: 0, y: 0, z: D * .62 }; document.body.dataset.level = 'menu'; } }
  let last = 0, sum = 0, cnt = 0, seen = 0;
  const lite = () => { // too slow even at the lightest 3D: switch to the still picture
    if (!gl) return; gl.forceContextLoss(); gl.dispose(); gl = null; goLite(); tw = null; route(); };
  const loop = ts => { if (!gl) return; requestAnimationFrame(loop); const raw = (ts - last) / 1000, dt = Math.min(raw || .016, .05); last = ts; fixDone(); syncCentres(); frame(dt);
    // Slow machine? First draw fewer pixels, then fewer stars, then fall back to the still picture. Judged over 20 frames; one-off hitches (raw > .15 s) don't count.
    if (CHOICE === 'auto' && !tw && raw < .15 && ++seen > 6) { sum += raw; if (++cnt === 20) { const avg = sum / 20; sum = cnt = 0;
      if (avg > .026) { if (dpr > 1) { dpr = Math.max(1, dpr - .25); size(); } else if (tier === 'full') { tier = 'medium'; const g = galSpin.children[0]; if (g) g.geometry.setDrawRange(0, Math.floor(g.geometry.attributes.position.count * .45)); } else if (avg > .045) lite(); } } } };
  let known = 0; const fixDone = () => { const n = Object.keys(built).length; if (n !== known) { known = n; fixCentres(); } };
  requestAnimationFrame(loop);
  // Build the section planets and compile their shaders while the browser is idle, so the Enter click is smooth.
  const warm = () => { if (!gl || built.hub) return; build('hub'); layout('hub'); gl.compile(scene, cam); if (shown !== 'hub') built.hub.g.visible = false; };
  setTimeout(() => { if ('requestIdleCallback' in window) requestIdleCallback(warm, { timeout: 3000 }); else warm(); }, 900);
} else route();
}
