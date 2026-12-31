'use strict';
/* ============================================================
   VIEW — the 3D world. The simulation (game.js) runs on a flat tile map;
   this file turns it into rooms, props, people, light and fog of war.
   1 tile = 1 unit. sim (x, y) -> world (x / T, height, y / T)
   ============================================================ */
const WALL_H = 0.92;
const THEMES = {
  docks: { floor: 0, fA: '#5f6a72', fB: '#525c64', side: '#6d7f8b', side2: '#46545e', top: '#26323c', trim: '#ff9d3c', prop: ['#b5532f', '#2f6f8f', '#c08a2e', '#4d7a4a', '#7a3f55'], back: 'water', amb: [0.3, 0.38, 0.5], bg: '#04080c', lamps: ['#ffb765', '#bfe4ff'] },
  tower: { floor: 1, fA: '#a59f98', fB: '#6f6b70', side: '#8b8f9c', side2: '#4b4f5e', top: '#2c3040', trim: '#59a8ff', prop: ['#39404f', '#4a4038', '#2f4a4a', '#54485c'], back: 'city', amb: [0.3, 0.34, 0.5], bg: '#05060d', lamps: ['#ffe2b8', '#cfe0ff'] },
  orbital: { floor: 2, fA: '#6a6280', fB: '#554d6b', side: '#8f86ad', side2: '#4d4568', top: '#312849', trim: '#ff5fd2', prop: ['#5a4f86', '#3e5a86', '#7a4a80'], back: 'space', amb: [0.38, 0.33, 0.54], bg: '#05030b', lamps: ['#e6d2ff', '#a8e8ff'] },
  contract: { floor: 1, fA: '#7d8f88', fB: '#5b6d68', side: '#6f8a82', side2: '#3f5550', top: '#22332c', trim: '#39ffb0', prop: ['#3f5a50', '#5a5340', '#3a4a5c'], back: 'city', amb: [0.27, 0.38, 0.4], bg: '#030807', lamps: ['#e8ffe0', '#ffe2b8'] }
};
const hexRGB = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const shade = (c, k) => { const r = Array.isArray(c) ? c : hexRGB(c); return [r[0] * k, r[1] * k, r[2] * k]; };

/* ---- geometry builder: everything static is merged into a handful of draw calls ---- */
class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.f = []; }
  quad(a, b, c, d, n, col, fx = 0) {
    const C = Array.isArray(col) ? col : hexRGB(col);
    for (const v of [a, b, c, a, c, d]) { this.p.push(v[0], v[1], v[2]); this.n.push(n[0], n[1], n[2]); this.c.push(C[0], C[1], C[2]); this.f.push(fx); }
  }
  // box centred on x,z standing on y. skip: string of faces to leave out (n s e w t b)
  box(x, y, z, w, h, d, col, fx = 0, skip = 'b', topCol = null) {
    const x0 = x - w / 2, x1 = x + w / 2, y0 = y, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2;
    if (!skip.includes('s')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col, fx);
    if (!skip.includes('n')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col, fx);
    if (!skip.includes('e')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], col, fx);
    if (!skip.includes('w')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col, fx);
    if (!skip.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], topCol || col, fx);
    if (!skip.includes('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col, fx);
    return this;
  }
  geo(g, m, col, fx = 0) { // merge any three geometry
    g = g.index ? g.toNonIndexed() : g; if (m) g.applyMatrix4(m);
    const C = Array.isArray(col) ? col : hexRGB(col), P = g.attributes.position.array, N = g.attributes.normal.array;
    for (let i = 0; i < P.length; i += 3) { this.p.push(P[i], P[i + 1], P[i + 2]); this.n.push(N[i], N[i + 1], N[i + 2]); this.c.push(C[0], C[1], C[2]); this.f.push(fx); }
    return this;
  }
  cyl(x, y, z, r0, r1, h, col, fx = 0, seg = 10, axis = 'y') {
    const g = new THREE.CylinderGeometry(r1, r0, h, seg), m = new THREE.Matrix4();
    if (axis === 'x') g.rotateZ(-Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2); else m.makeTranslation(0, h / 2, 0);
    m.setPosition(x, y + (axis === 'y' ? h / 2 : 0), z);
    return this.geo(g, m, col, fx);
  }
  ball(x, y, z, r, col, fx = 0, sx = 1, sy = 1, sz = 1) { const g = new THREE.IcosahedronGeometry(r, 1); g.scale(sx, sy, sz); return this.geo(g, new THREE.Matrix4().makeTranslation(x, y, z), col, fx); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aFx', new THREE.Float32BufferAttribute(this.f, 1));
    return g;
  }
}

/* ---- the one lit material. Light comes from a baked, coloured light map; fog of war from a small canvas ---- */
const WORLD_VS = `
attribute vec3 color; attribute float aFx; uniform float uOff;
varying vec3 vC, vN, vW; varying float vF; varying vec2 vS;
void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); vC = color; vF = aFx; vS = w.xz + vN.xz*uOff; gl_Position = projectionMatrix * viewMatrix * w; }`;
const WORLD_FS = `
precision mediump float;
uniform sampler2D uLight, uVis; uniform vec2 uSize; uniform highp float uTime; uniform float uFloor, uAlarm, uFogOn, uAlpha, uFocus, uFlash; uniform vec3 uPl;
varying highp vec3 vW; varying vec3 vC, vN; varying float vF; varying highp vec2 vS;
float h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
void main(){
  vec2 uv = vS / uSize; vec3 N = normalize(vN); vec3 base = vC; vec3 col;
  vec3 L = texture2D(uLight, uv).rgb * 2.15;
  float pd = distance(vW.xz, uPl.xy); L += vec3(.16,.2,.26) * uPl.z * smoothstep(1.9, 0., pd);
  L += vec3(.22,.0,.03) * uAlarm;
  float nl = .62 + .38 * dot(N, vec3(.33,.80,.50)); float spec = 0.;
  if (vF > 2.5 && vF < 3.5) { // floors
    highp vec2 q = vW.xz; vec2 f = fract(q), id = floor(q); float r = h21(id);
    if (uFloor < .5) { vec2 g = fract(q*.5); float ln = min(min(g.x,1.-g.x),min(g.y,1.-g.y)); base *= .93+.1*h21(floor(q*.5)); base *= mix(.72,1.,smoothstep(.0,.03,ln)); base *= .96+.06*h21(floor(q*9.)); }
    else if (uFloor < 1.5) { float ck = mod(id.x+id.y,2.); base *= ck<.5?1.:.8; float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y)); base *= mix(.86,1.,smoothstep(.0,.03,e)); base *= .97+.05*sin(q.x*7.+sin(q.y*5.+r*6.)*2.); spec=.06; }
    else { vec2 g=fract(q); float e=min(min(g.x,1.-g.x),min(g.y,1.-g.y)); base *= .9+.16*r; base *= mix(.6,1.,smoothstep(.02,.05,e)); float d=length(abs(g-.5)-vec2(.38)); base*=mix(.7,1.,smoothstep(.03,.05,d)); spec=.1; }
  }
  if (vF > 1.5 && vF < 2.5) { // water
    highp vec2 q=vW.xz; float w=sin(q.x*3.1+uTime*1.1+sin(q.y*2.3+uTime*.7)*1.4)*sin(q.y*4.3-uTime*.9+sin(q.x*1.7)*1.2); col = vC*(L*.9+.25)+vec3(.35,.55,.6)*L*smoothstep(.62,.95,w); }
  else if (vF > .5 && vF < 1.5) col = vC * 1.25; // emissive
  else { if (abs(N.y) < .5) nl *= mix(.62, 1., smoothstep(-.05,.5,vW.y)); col = base * L * nl; col += L*L*spec; }
  vec2 v = texture2D(uVis, uv).rg; float see = max(v.r, 1.-uFogOn);
  float g = dot(col, vec3(.3,.59,.11));
  vec3 mem = mix(vec3(g), col, .35) * vec3(.5,.58,.74);
  col = mix(mix(vec3(.012,.018,.028), mem, max(v.g,see)), col, see);
  col = mix(col, vec3(g*.55, g*.95, g*1.15), uFocus*.55);
  col += uFlash;
  gl_FragColor = vec4(pow(col, vec3(.8)), uAlpha);
}`;
const CONE_VS = `attribute vec4 aC; attribute float aR; varying vec4 vC; varying float vR; varying vec2 vP; void main(){ vC=aC; vR=aR; vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const CONE_FS = `precision mediump float; varying vec4 vC; varying float vR; varying vec2 vP; uniform float uTime; void main(){ float b=smoothstep(.0,.12,abs(fract(vR*7.-uTime*.6)-.5)); float a=vC.a*(.95-.62*vR)*(.82+.18*b); a+=vC.a*.5*smoothstep(.96,1.,vR); gl_FragColor=vec4(vC.rgb,a); }`;
const PT_VS = `attribute vec4 aC; attribute float aS; varying vec4 vC; uniform float uPx; void main(){ vC=aC; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=aS*uPx/-m.z; }`;
const PT_FS = `precision mediump float; varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=vC.a*(1.-smoothstep(.35,1.,d)); if(a<.01) discard; gl_FragColor=vec4(vC.rgb,a); }`;

const LM = 5;      // light map texels per tile
const VM = 10;      // fog map texels per tile
const V3 = {};     // scratch vectors
const Render = Object.assign({}, Hud, {
  cv: null, ctx: null, dpr: 1, sw: 0, sh: 0, camX: 0, camY: 0, lightDirty: true, lowFx: false, scale: 1, animT: 0, focusK: 0, alarmK: 0,
  init() {
    this.cv = $('c'); this.ctx = this.cv.getContext('2d');
    this.mini = document.createElement('canvas'); this.mctx = this.mini.getContext('2d');
    const q = save.settings.quality;
    this.gl = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: q !== 'low', powerPreference: 'high-performance', stencil: false });
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace; // colours are authored directly in display space
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, 1.6, 0.5, 90);
    for (const k of ['a', 'b', 'c']) V3[k] = new THREE.Vector3();
    this.ray = new THREE.Raycaster(); this.ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.lightTex = new THREE.DataTexture(new Uint8Array(4), 1, 1); this.visCv = document.createElement('canvas'); this.seenCv = document.createElement('canvas');
    this.visTex = new THREE.CanvasTexture(this.visCv); this.visTex.flipY = false; this.visTex.generateMipmaps = false; this.visTex.minFilter = THREE.LinearFilter;
    this.U = { uLight: { value: this.lightTex }, uVis: { value: this.visTex }, uSize: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uFloor: { value: 0 }, uAlarm: { value: 0 }, uFocus: { value: 0 }, uPl: { value: new THREE.Vector3() } };
    const mat = (o = {}) => new THREE.ShaderMaterial({ vertexShader: WORLD_VS, fragmentShader: WORLD_FS, transparent: !!o.alpha, uniforms: Object.assign({}, this.U, { uOff: { value: o.off == null ? 0.16 : o.off }, uFogOn: { value: o.fog == null ? 1 : o.fog }, uAlpha: { value: 1 }, uFlash: { value: 0 } }) });
    this.mkMat = mat; this.mWorld = mat(); this.mActor = mat({ fog: 0, off: 0 }); this.mPlayer = mat({ fog: 0, off: 0, alpha: true });
    const basic = (c, o = {}) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o));
    this.mGlow = {}; for (const [k, c] of Object.entries({ patrol: '#ffb45a', sus: '#ffe14d', alert: '#ff3348', dead: '#39424d', cyan: '#2bc4ff', gold: '#ffc800', green: '#39ff7a', mag: '#ff3ccf' })) this.mGlow[k] = basic(c);
    this.mSense = basic('#ff8a4a', { transparent: true, opacity: 0.55, depthTest: false }); this.mXray = basic('#7fd6ff', { transparent: true, opacity: 0.35, depthWrite: false, depthFunc: 6 });
    this.mLaser = basic('#ff4fd6', { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); this.mLaserAlways = basic('#ff2f55', { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); this.mLaserOff = basic('#ff3ccf', { transparent: true, opacity: 0.09, depthWrite: false });
    // soft glow sprite
    const gc = document.createElement('canvas'); gc.width = gc.height = 64; const gx = gc.getContext('2d'), gr = gx.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); gx.fillStyle = gr; gx.fillRect(0, 0, 64, 64); this.glowTex = new THREE.CanvasTexture(gc);
    // vision cones: one buffer rewritten every frame
    const CN = 26 * 40 * 3; this.coneN = CN; const cg = this.coneG = new THREE.BufferGeometry();
    for (const [k, n] of [['position', 3], ['aC', 4], ['aR', 1]]) { const a = new THREE.BufferAttribute(new Float32Array(CN * n), n); a.setUsage(THREE.DynamicDrawUsage); cg.setAttribute(k, a); }
    this.cones = new THREE.Mesh(cg, new THREE.ShaderMaterial({ vertexShader: CONE_VS, fragmentShader: CONE_FS, uniforms: { uTime: this.U.uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); this.cones.frustumCulled = false; this.cones.renderOrder = 2; this.scene.add(this.cones);
    // particles
    const PN = this.ptN = 1100, pg = this.ptG = new THREE.BufferGeometry();
    for (const [k, n] of [['position', 3], ['aC', 4], ['aS', 1]]) { const a = new THREE.BufferAttribute(new Float32Array(PN * n), n); a.setUsage(THREE.DynamicDrawUsage); pg.setAttribute(k, a); }
    this.pts = new THREE.Points(pg, new THREE.ShaderMaterial({ vertexShader: PT_VS, fragmentShader: PT_FS, uniforms: { uPx: { value: 1 } }, transparent: true, depthWrite: false })); this.pts.frustumCulled = false; this.pts.renderOrder = 6; this.scene.add(this.pts);
    // noise rings
    this.rings = []; const rg = new THREE.RingGeometry(0.965, 1, 56); rg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 18; i++) { const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, depthTest: false })); m.renderOrder = 3; m.visible = false; this.scene.add(m); this.rings.push(m); }
    this.aim = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.26, 28).rotateX(-Math.PI / 2), basic('#2bc4ff', { transparent: true, opacity: 0.8, depthTest: false })); this.aim.renderOrder = 7; this.scene.add(this.aim);
    this.level = new THREE.Group(); this.scene.add(this.level); this.guardM = [];
    if (save.settings.quality === 'auto' && (/CrOS/.test(navigator.userAgent) || (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4)) { this.auto = 1; this.scale = 0.75; } // small computers start lighter
    this.buildActors(); this.resize();
    window.addEventListener('resize', () => this.resize()); window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
  },
  resize() {
    this.sw = window.innerWidth; this.sh = window.innerHeight; this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cv.width = Math.round(this.sw * this.dpr); this.cv.height = Math.round(this.sh * this.dpr);
    const q = save.settings.quality, cap = q === 'high' ? 2 : q === 'low' ? 0.7 : 1.5;
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap) * this.scale); this.gl.setSize(this.sw, this.sh, false);
    this.cam.aspect = this.sw / this.sh; this.cam.updateProjectionMatrix();
    this.pts.material.uniforms.uPx.value = this.gl.domElement.height / (2 * Math.tan(this.cam.fov * Math.PI / 360));
    this.lowFx = q === 'low' || this.auto > 1;
  },
  /* called every frame while playing: trade sharpness for speed when the machine struggles */
  adapt(dt) {
    if (save.settings.quality !== 'auto') return;
    this.slowT = clamp((this.slowT || 0) + (dt > 0.0205 ? dt : -dt * 0.6), 0, 3);
    if (this.slowT > 1.6 && (this.auto || 0) < 3) { this.auto = (this.auto || 0) + 1; this.slowT = 0; this.scale = [1, 0.75, 0.6, 0.48][this.auto]; this.resize(); }
  },
  worldToScreen(x, y, h = 0) { const v = V3.a.set(x / T, h, y / T).project(this.cam); return { x: (v.x + 1) / 2 * this.sw, y: (1 - v.y) / 2 * this.sh }; },
  screenToWorld(x, y) {
    this.ray.setFromCamera({ x: x / this.sw * 2 - 1, y: 1 - y / this.sh * 2 }, this.cam);
    const p = this.ray.ray.intersectPlane(this.ground, V3.b); return p ? { x: p.x * T, y: p.z * T } : { x: this.camX, y: this.camY };
  },

  /* ================= people ================= */
  buildActors() {
    const mk = b => b.build();
    const person = (o) => {
      const leg = mk(new Builder().box(0, -0.3, 0, 0.13, 0.3, 0.12, o.legs, 0, '').box(0.03, -0.34, 0, 0.19, 0.07, 0.13, o.boots, 0, ''));
      const arm = mk(new Builder().box(0, -0.25, 0, 0.1, 0.27, 0.1, o.body, 0, '').box(0, -0.32, 0, 0.09, 0.08, 0.09, o.hand, 0, ''));
      const t = new Builder().box(0, 0, 0, 0.2 * o.w, 0.34, 0.3 * o.w, o.body, 0, '').box(0, -0.01, 0, 0.22 * o.w, 0.05, 0.32 * o.w, o.belt, 0, ''); o.torso && o.torso(t);
      const h = new Builder().box(0, 0, 0, 0.19, 0.19, 0.19, o.skin, 0, ''); o.head(h);
      return { leg, arm, torso: mk(t), head: mk(h) };
    };
    this.gGuard = person({ w: 1, legs: '#27364f', boots: '#11161e', body: '#3a6ea8', belt: '#1a2230', hand: '#e0b48c', skin: '#e0b48c', torso: b => b.box(0.02, 0.08, 0, 0.21, 0.2, 0.25, '#22405f', 0, '').box(0.13, 0.22, 0.07, 0.01, 0.05, 0.05, '#ffd76a', 1, ''), head: b => b.box(0, 0.17, 0, 0.22, 0.08, 0.22, '#1c3350', 0, '').box(0.14, 0.16, 0, 0.1, 0.025, 0.2, '#10203a', 0, '') });
    this.gHeavy = person({ w: 1.35, legs: '#3b2f2f', boots: '#141010', body: '#8a3b33', belt: '#201818', hand: '#26262c', skin: '#3a3a42', torso: b => b.box(0.03, 0.06, 0, 0.3, 0.26, 0.38, '#4a2a2a', 0, '').box(0, 0.3, 0.2, 0.2, 0.08, 0.14, '#5c5c66', 0, '').box(0, 0.3, -0.2, 0.2, 0.08, 0.14, '#5c5c66', 0, ''), head: b => b.box(0, 0.06, 0, 0.24, 0.2, 0.24, '#5c5c66', 0, '').box(0.11, 0.08, 0, 0.04, 0.05, 0.2, '#ff5a3c', 1, '') });
    this.gTorch = new THREE.BoxGeometry(0.18, 0.05, 0.05);
    this.personOf = person;
    this.playerM = null; this.suitId = null;
  },
  makePerson(G3, mat, glow) {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body); const P = { g, body, mats: [] }; g.scale.setScalar(1.18);
    const add = (geo, x, y, z, par = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); par.add(m); P.mats.push(m); return m; };
    P.l1 = add(G3.leg, 0, 0.34, 0.08); P.l2 = add(G3.leg, 0, 0.34, -0.08); P.torso = add(G3.torso, 0, 0.34, 0); P.a1 = add(G3.arm, 0, 0.3, 0.2, P.torso); P.a2 = add(G3.arm, 0, 0.3, -0.2, P.torso); P.head = add(G3.head, 0.01, 0.36, 0, P.torso);
    if (glow) { P.torch = new THREE.Mesh(this.gTorch, glow); P.torch.position.set(0.12, -0.28, 0); P.a1.add(P.torch); }
    return P;
  },
  playerModel() {
    if (this.playerM && this.suitId === save.suit) return this.playerM;
    if (this.playerM) this.scene.remove(this.playerM.g);
    const s = SUITS[save.suit] || SUITS.shadow; this.suitId = save.suit; const b2 = shade(s.body, 1.4), b1 = shade(s.body, 1.0);
    const G3 = this.personOf({ w: 0.92, legs: b1, boots: shade(s.body, 0.6), body: b2, belt: s.trim, hand: shade(s.body, 0.7), skin: '#d9a77c', torso: b => b.box(-0.15, 0.03, 0, 0.12, 0.25, 0.22, shade(s.body, 0.8), 0, '').box(-0.215, 0.1, 0, 0.012, 0.03, 0.18, s.trim, 1, '').box(0.095, 0.2, 0, 0.012, 0.03, 0.24, s.trim, 1, ''), head: b => b.box(-0.02, 0.0, 0, 0.21, 0.23, 0.215, b2, 0, '').box(0.075, 0.08, 0, 0.05, 0.05, 0.18, s.trim, 1, '') });
    const P = this.playerM = this.makePerson(G3, this.mPlayer);
    P.scarf = new THREE.Mesh(new Builder().box(-0.12, 0, 0, 0.24, 0.05, 0.07, s.trim, 0, '').build(), this.mPlayer); P.scarf.position.set(-0.08, 0.33, 0); P.torso.add(P.scarf);
    // faint silhouette when a wall hides the thief
    for (const m of [P.l1, P.l2, P.torso, P.a1, P.a2, P.head]) { const x = new THREE.Mesh(m.geometry, this.mXray); x.renderOrder = 4; m.renderOrder = 5; m.add(x); } P.scarf.renderOrder = 5;
    this.scene.add(P.g); return P;
  },
  posePerson(P, phase, moving, run, crouch, dt) {
    const A = moving ? (run ? 0.95 : crouch ? 0.45 : 0.6) : 0, s = Math.sin(phase), k = Math.min(1, dt * 14);
    P.sw = lerp(P.sw || 0, A, k); P.cr = lerp(P.cr || 0, crouch ? 1 : 0, k); P.rn = lerp(P.rn || 0, run && moving ? 1 : 0, k);
    P.l1.rotation.z = s * P.sw - P.cr * 0.5; P.l2.rotation.z = -s * P.sw - P.cr * 0.5; P.l1.position.y = P.l2.position.y = 0.34 - P.cr * 0.06;
    P.torso.position.y = 0.34 - P.cr * 0.12 + Math.abs(Math.cos(phase)) * 0.03 * P.sw; P.torso.rotation.z = -P.cr * 0.55 - P.rn * 0.3; P.head.rotation.z = P.cr * 0.4 + P.rn * 0.2;
    P.a1.rotation.z = -s * P.sw * 0.9 + P.cr * 0.5; P.a2.rotation.z = s * P.sw * 0.9 + P.cr * 0.5;
  },

  /* ================= the building ================= */
  onLevel() {
    const kill = o => { o.traverse(c => { if (c.geometry && !c.geometry.keep) c.geometry.dispose(); }); };
    kill(this.level); this.scene.remove(this.level); this.level = new THREE.Group(); this.scene.add(this.level);
    for (const m of this.guardM) this.scene.remove(m.g); this.guardM = [];
    const th = this.th = THEMES[G.def.pal] || (G.def.contract ? THEMES.contract : THEMES.docks); this.U.uFloor.value = th.floor;
    this.scene.background = new THREE.Color().setStyle(th.bg, THREE.LinearSRGBColorSpace); this.U.uSize.value.set(W.w, W.h);
    this.mini.width = W.w; this.mini.height = W.h; this.miniImg = this.mctx.createImageData(W.w, W.h); this.miniT = 0;
    for (const c of [this.visCv, this.seenCv]) { c.width = W.w * VM; c.height = W.h * VM; }
    this.vctx = this.visCv.getContext('2d'); this.sctx = this.seenCv.getContext('2d'); this.sctx.clearRect(0, 0, 9999, 9999); this.visTex.dispose();
    if (G.mode === 'attract') { this.vctx.fillStyle = '#ff0'; this.vctx.fillRect(0, 0, 9999, 9999); this.visTex.needsUpdate = true; }
    this.lightTex.dispose(); this.lightTex = new THREE.DataTexture(new Uint8Array(W.w * LM * W.h * LM * 4), W.w * LM, W.h * LM); this.lightTex.minFilter = this.lightTex.magFilter = THREE.LinearFilter; this.U.uLight.value = this.lightTex; this.lightDirty = true;
    this.camX = W.start.x; this.camY = W.start.y; this.dist = 24;
    this.buildStatic(th); this.buildDynamic(th); this.playerModel();
  },
  buildStatic(th) {
    const b = new Builder(), rng = mulberry(W.w * 131 + W.h * 7), w = W.w, h = W.h;
    const t = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? -1 : W.tiles[y * w + x], solid = (x, y) => { const k = t(x, y); return k === TL.WALL || k === TL.VENT || k === -1; };
    const trim = shade(th.trim, 0.75);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = t(x, y), cx = x + 0.5, cz = y + 0.5;
      if (k === TL.WALL) {
        const n = !solid(x, y - 1), s = !solid(x, y + 1), e = !solid(x + 1, y), o = !solid(x - 1, y), H = WALL_H;
        b.quad([x, H, y + 1], [x + 1, H, y + 1], [x + 1, H, y], [x, H, y], [0, 1, 0], th.top);
        const face = (a, c, N, dx, dz) => { // wall face with a dado band and a glowing skirting line
          const q = (y0, y1, col, fx, o2 = 0) => b.quad([a[0] + dx * o2, y0, a[1] + dz * o2], [c[0] + dx * o2, y0, c[1] + dz * o2], [c[0] + dx * o2, y1, c[1] + dz * o2], [a[0] + dx * o2, y1, a[1] + dz * o2], N, col, fx);
          q(0, 0.34, th.side2, 0); q(0.34, H, th.side, 0); q(0.33, 0.37, shade(th.side, 1.35), 0, 0.012); q(0.02, 0.05, trim, 1, 0.014);
        };
        if (s) face([x, y + 1], [x + 1, y + 1], [0, 0, 1], 0, 1); if (n) face([x + 1, y], [x, y], [0, 0, -1], 0, -1);
        if (e) face([x + 1, y + 1], [x + 1, y], [1, 0, 0], 1, 0); if (o) face([x, y], [x, y + 1], [-1, 0, 0], -1, 0);
        const rim = shade(th.side, 1.15), R = 0.07, Y = H + 0.004;
        if (s) b.quad([x, Y, y + 1], [x + 1, Y, y + 1], [x + 1, Y, y + 1 - R], [x, Y, y + 1 - R], [0, 1, 0], rim); if (n) b.quad([x, Y, y + R], [x + 1, Y, y + R], [x + 1, Y, y], [x, Y, y], [0, 1, 0], rim);
        if (e) b.quad([x + 1 - R, Y, y + 1], [x + 1, Y, y + 1], [x + 1, Y, y], [x + 1 - R, Y, y], [0, 1, 0], rim); if (o) b.quad([x, Y, y + 1], [x + R, Y, y + 1], [x + R, Y, y], [x, Y, y], [0, 1, 0], rim);
        // wall dressing
        if (s && rng() < 0.16 && t(x, y + 1) === TL.FLOOR) this.wallDecor(b, cx, y + 1, th, rng);
        // outside skirt
        if (y === h - 1) b.quad([x, -2.5, h], [x + 1, -2.5, h], [x + 1, H, h], [x, H, h], [0, 0, 1], shade(th.side2, 0.5));
        if (x === w - 1) b.quad([w, -2.5, y + 1], [w, -2.5, y], [w, H, y], [w, H, y + 1], [1, 0, 0], shade(th.side2, 0.5)); if (x === 0) b.quad([0, -2.5, y], [0, -2.5, y + 1], [0, H, y + 1], [0, H, y], [-1, 0, 0], shade(th.side2, 0.5));
        continue;
      }
      if (k === TL.WATER) { b.quad([x, -0.16, y + 1], [x + 1, -0.16, y + 1], [x + 1, -0.16, y], [x, -0.16, y], [0, 1, 0], '#1d4f63', 2); if (t(x, y + 1) !== TL.WATER) b.box(cx, -0.16, y + 1.02, 1, 0.19, 0.1, '#8a7a4a', 0, 'n'); continue; }
      b.quad([x, 0, y + 1], [x + 1, 0, y + 1], [x + 1, 0, y], [x, 0, y], [0, 1, 0], k === TL.VENT ? '#2a333b' : th.fA, k === TL.VENT ? 0 : 3);
      if (k === TL.VENT) { // crawl space: wall above, duct below
        const hz = !solid(x - 1, y) || !solid(x + 1, y) || t(x - 1, y) === TL.VENT || t(x + 1, y) === TL.VENT;
        b.box(cx, 0.5, cz, 1, WALL_H - 0.5, 1, th.side, 0, '', th.top);
        if (hz) { b.box(cx, 0, y + 0.06, 1, 0.5, 0.12, '#75828d'); b.box(cx, 0, y + 0.94, 1, 0.5, 0.12, '#75828d'); } else { b.box(x + 0.06, 0, cz, 0.12, 0.5, 1, '#75828d'); b.box(x + 0.94, 0, cz, 0.12, 0.5, 1, '#75828d'); }
        b.box(cx, WALL_H, cz, 0.5, 0.02, 0.5, '#2bc4ff', 1); for (let i = -1; i < 2; i++) b.box(cx + i * 0.13, WALL_H + 0.02, cz, 0.05, 0.015, 0.4, th.top);
      }
    }
    this.crates(b, th, rng);
    // light fittings, vault, terminals, safes, lockers, van
    this.lampB = []; const lampSeen = new Set();
    for (const s of W.safes) this.safe(b, s, th);
    for (const tm of W.terms) { b.box(tm.x / T, 0, tm.y / T, 0.86, 0.42, 0.7, '#38424e', 0, 'b', '#5a6877'); b.box(tm.x / T, 0.42, tm.y / T - 0.14, 0.62, 0.42, 0.1, '#20262e'); b.box(tm.x / T, 0.42, tm.y / T + 0.17, 0.5, 0.03, 0.18, '#161b21'); }
    for (const l of W.lockers || []) { const X = l.x / T, Z = l.ty + 0.17; b.box(X, 0, Z, 0.72, 0.86, 0.32, l.full ? '#7a4040' : '#3f7f86', 0, 'b', '#2a565b'); b.box(X, 0.03, Z + 0.165, 0.02, 0.8, 0.012, '#173338'); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box(X + s * 0.18, 0.62 + i * 0.05, Z + 0.166, 0.2, 0.018, 0.01, '#173338'); b.box(X + 0.06, 0.4, Z + 0.17, 0.03, 0.09, 0.02, '#ffe9a8', 1); }
    this.van(b, th);
    const mesh = new THREE.Mesh(b.build(), this.mWorld); mesh.frustumCulled = false; this.level.add(mesh);
    this.backdrop(th);
  },
  wallDecor(b, x, z, th, rng) {
    const r = rng();
    if (th.floor === 0) { if (r < 0.4) { b.box(x, 0.45, z + 0.02, 0.5, 0.26, 0.04, '#d8c24a'); b.box(x, 0.5, z + 0.045, 0.36, 0.05, 0.01, '#30301f'); } else if (r < 0.7) { for (let i = 0; i < 3; i++) b.cyl(x - 0.2 + i * 0.2, 0.12, z + 0.09, 0.05, 0.05, 0.5, '#9a5a3a', 0, 6); } else b.box(x, 0.3, z + 0.05, 0.26, 0.34, 0.1, '#b8382f'); }
    else if (th.floor === 1) { if (r < 0.55) { b.box(x, 0.42, z + 0.02, 0.62, 0.36, 0.04, '#c9a55a'); b.box(x, 0.46, z + 0.045, 0.5, 0.28, 0.01, ['#3f6f8f', '#8f4a55', '#4f7a5a', '#6a558f'][Math.floor(r * 80) % 4]); b.box(x + 0.08, 0.5, z + 0.05, 0.2, 0.12, 0.01, '#e0cfa0'); } else { b.cyl(x, 0, z + 0.2, 0.13, 0.17, 0.24, '#e8e2d8', 0, 8); b.ball(x, 0.48, z + 0.2, 0.24, '#3f8a4f', 0, 1, 1.1, 1); } }
    else { if (r < 0.6) { b.box(x, 0.4, z + 0.02, 0.66, 0.3, 0.04, '#2a2440'); for (let i = 0; i < 4; i++) b.box(x - 0.22 + i * 0.15, 0.44, z + 0.045, 0.08, 0.06 + rng() * 0.16, 0.01, i % 2 ? '#ff5fd2' : '#6fe0ff', 1); } else b.cyl(x, 0.5, z + 0.06, 0.16, 0.16, 0.08, '#6fe0ff', 1, 12, 'z'); }
  },
  crates(b, th, rng) { // join neighbouring crate tiles into one big object per block
    const w = W.w, h = W.h, used = new Uint8Array(w * h), is = (x, y) => x >= 0 && y >= 0 && x < w && y < h && W.tiles[y * w + x] === TL.CRATE && !used[y * w + x];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!is(x, y)) continue; let ww = 1, hh = 1; while (is(x + ww, y)) ww++; for (; ;) { let ok = true; for (let i = 0; i < ww; i++) if (!is(x + i, y + hh)) ok = false; if (!ok) break; hh++; }
      for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) used[(y + j) * w + x + i] = 1;
      const cx = x + ww / 2, cz = y + hh / 2, col = th.prop[Math.floor(rng() * th.prop.length)], big = ww * hh > 1, H = 0.9;
      if (th.floor === 0) {
        if (big) { const W1 = ww - 0.08, D = hh - 0.08; b.box(cx, 0.03, cz, W1, H, D, col, 0, 'b', shade(col, 0.72)); for (let i = 0; i < W1 * 4; i++) b.box(cx - W1 / 2 + 0.12 + i * 0.25, 0.08, cz + D / 2, 0.1, H - 0.12, 0.05, shade(col, 0.8)); for (let i = 0; i < W1 * 2; i++) b.box(cx - W1 / 2 + 0.25 + i * 0.5, H + 0.03, cz, 0.2, 0.025, D * 0.94, shade(col, 0.86)); b.box(cx + W1 / 2, 0.06, cz, 0.04, H - 0.06, 0.05, '#cfd6da'); b.box(cx - W1 * 0.22, 0.42, cz + D / 2 + 0.03, 0.5, 0.2, 0.012, '#e8e4d8'); }
        else { b.box(cx, 0, cz, 0.84, 0.78, 0.84, '#a87b46', 0, 'b', '#94693a'); for (const s of [-1, 1]) { b.box(cx + s * 0.38, 0, cz + 0.42, 0.1, 0.8, 0.05, '#7a5328'); b.box(cx, s > 0 ? 0.68 : 0.02, cz + 0.42, 0.84, 0.1, 0.05, '#7a5328'); b.box(cx, 0.78, cz + s * 0.38, 0.84, 0.03, 0.1, '#7a5328'); } if (rng() < 0.4) b.box(cx + 0.05, 0.8, cz, 0.5, 0.3, 0.5, '#b98a52', 0, 'b', '#a4773f'); }
      } else if (th.floor === 1) {
        const kind = rng();
        if (kind < 0.55 || hh > 1 && ww > 1 && kind < 0.7) for (let i = 0; i < ww; i++) for (let j = 0; j < hh; j++) { const X = x + i + 0.5, Z = y + j + 0.5; b.box(X, 0, Z, 0.94, H, 0.94, '#2b313d', 0, 'b', '#3b4352'); if (j === hh - 1) for (let k = 0; k < 6; k++) { b.box(X, 0.08 + k * 0.13, Z + 0.475, 0.82, 0.09, 0.02, '#1a1f28'); b.box(X - 0.3 + (k * 0.37 % 0.6), 0.1 + k * 0.13, Z + 0.49, 0.05, 0.03, 0.01, k % 3 ? '#39ff9a' : '#ffb84d', 1); } b.box(X, H, Z, 0.5, 0.02, 0.5, '#222833'); }
        else { b.box(cx, 0, cz, ww - 0.06, 0.42, hh - 0.06, '#d9d4cc', 0, 'b', '#f0ebe2'); b.box(cx, 0.42, cz, ww - 0.24, 0.03, hh - 0.24, '#4a3a2a'); for (let i = 0; i < ww * hh * 3; i++) b.ball(cx + (rng() - 0.5) * (ww - 0.45), 0.6 + rng() * 0.16, cz + (rng() - 0.5) * (hh - 0.45), 0.2 + rng() * 0.12, rng() < 0.5 ? '#3f8a4f' : '#57a35c'); }
      } else { b.box(cx, 0, cz, ww - 0.08, 0.7, hh - 0.08, col, 0, 'b', shade(col, 1.2)); b.box(cx, 0.7, cz, ww - 0.3, 0.2, hh - 0.3, shade(col, 0.75), 0, 'b', shade(col, 0.95)); b.box(cx, 0.3, cz + hh / 2 - 0.035, ww - 0.2, 0.05, 0.02, rng() < 0.5 ? '#6fe0ff' : '#ff5fd2', 1); b.box(cx, 0.9, cz, Math.max(0.2, ww - 0.7), 0.012, 0.08, '#6fe0ff', 1); }
    }
  },
  safe(b, s, th) { const X = s.x / T, Z = s.y / T; b.box(X, 0, Z, 0.78, 0.74, 0.74, '#5a5f52', 0, 'b', '#7c8272'); b.box(X, 0.08, Z + 0.375, 0.62, 0.58, 0.02, '#454a3f'); b.cyl(X - 0.05, 0.37, Z + 0.4, 0.13, 0.13, 0.05, '#ffc800', 0, 14, 'z'); b.box(X + 0.2, 0.33, Z + 0.4, 0.05, 0.12, 0.05, '#d8dde0'); },
  van(b, th) {
    if (!W.exits.length) return; let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0; for (const e of W.exits) { x0 = Math.min(x0, e.tx); y0 = Math.min(y0, e.ty); x1 = Math.max(x1, e.tx + 1); y1 = Math.max(y1, e.ty + 1); }
    this.exitBox = [x0, y0, x1, y1]; const cx = (x0 + x1) / 2, cz = (y0 + y1) / 2 - 0.12, L = Math.min(1.7, x1 - x0 - 0.15), D = 0.72;
    if (th.floor === 2) { b.cyl(cx, 0.36, cz, 0.36, 0.28, L * 0.8, '#d8d4e8', 0, 10, 'x'); b.box(cx - L * 0.2, 0.3, cz, L * 0.4, 0.06, 1.3, '#8f86ad', 0, ''); b.ball(cx + L * 0.4, 0.42, cz, 0.24, '#2f6f9f', 0, 1.2, 0.8, 1); b.cyl(cx - L * 0.44, 0.36, cz, 0.18, 0.18, 0.06, '#ffb84d', 1, 10, 'x'); return; }
    b.box(cx - L * 0.12, 0.12, cz, L * 0.74, 0.66, D, '#2c4a40', 0, '', '#3c6355'); b.box(cx + L * 0.36, 0.12, cz, L * 0.26, 0.36, D, '#2c4a40', 0, '', '#3c6355'); b.box(cx + L * 0.27, 0.48, cz, L * 0.12, 0.24, D * 0.94, '#8fd8e8', 0, '');
    b.box(cx - L * 0.12, 0.42, cz + D / 2 + 0.005, L * 0.7, 0.05, 0.01, '#39ff7a', 1); for (const sx of [-0.32, 0.34]) for (const sz of [-1, 1]) b.cyl(cx + L * sx, 0.14, cz + sz * D * 0.48, 0.14, 0.14, 0.1, '#14181c', 0, 10, 'z');
    for (const sz of [-1, 1]) { b.box(cx + L * 0.495, 0.26, cz + sz * 0.24, 0.02, 0.08, 0.12, '#fff3c4', 1, ''); b.box(cx - L * 0.492, 0.3, cz + sz * 0.26, 0.02, 0.1, 0.08, '#ff4d5e', 1, ''); }
  },
  backdrop(th) {
    const c = document.createElement('canvas'), S = 512; c.width = c.height = S; const x = c.getContext('2d'), r = mulberry(77); let y = -0.9, rep = 5, size = 140;
    x.fillStyle = th.bg; x.fillRect(0, 0, S, S);
    if (th.back === 'city') { y = -13; rep = 4; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const bx = i * 64 + 8, by = j * 64 + 8; x.fillStyle = `rgb(${10 + r() * 8},${13 + r() * 8},${24 + r() * 12})`; x.fillRect(bx, by, 48, 48); for (let k = 0; k < 26; k++) if (r() < 0.55) { x.fillStyle = r() < 0.7 ? 'rgba(255,205,130,.55)' : 'rgba(150,205,255,.5)'; x.fillRect(bx + 3 + Math.floor(r() * 7) * 6, by + 3 + Math.floor(r() * 7) * 6, 3, 3); } } x.fillStyle = 'rgba(255,150,70,.4)'; for (let i = 0; i < 8; i++) for (let k = 0; k < 60; k++) { x.fillRect(i * 64 + 2, r() * S, 2, 3); x.fillRect(r() * S, i * 64 + 2, 3, 2); } }
    else if (th.back === 'space') { y = -22; rep = 3; size = 190; for (let i = 0; i < 700; i++) { const a = r(); x.fillStyle = `rgba(${190 + r() * 65},${190 + r() * 50},255,${a * a})`; const s = a > 0.97 ? 3 : 1.4; x.fillRect(r() * S, r() * S, s, s); } }
    else for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(70,120,140,${r() * 0.12})`; x.fillRect(r() * S, r() * S, 6 + r() * 26, 1.5); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t })); m.position.set(W.w / 2, y, W.h / 2); this.level.add(m);
    if (th.back === 'space') { const e = new THREE.Mesh(new THREE.SphereGeometry(16, 40, 24), new THREE.ShaderMaterial({ vertexShader: 'varying vec3 n; varying vec3 p; void main(){ n=normal; p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'precision mediump float; varying vec3 n; varying vec3 p; void main(){ float l=max(0.,dot(normalize(n),normalize(vec3(-.6,.7,.2)))); float c=sin(p.x*.6+sin(p.z*.8)*1.5)*sin(p.y*.7+p.z*.4); vec3 b=mix(vec3(.05,.2,.42),vec3(.16,.36,.24),smoothstep(.1,.3,c)); b=mix(b,vec3(.75),smoothstep(.55,.8,sin(p.x*1.3+p.y)*sin(p.z*1.1-p.y*.6))*.6); gl_FragColor=vec4(b*(.06+l),1.);}' })); e.position.set(W.w * 0.72, -21, W.h * 0.5); this.level.add(e); }
  },
  sprite(col, s, op = 0.6, par = this.level) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: new THREE.Color().setStyle(col, THREE.LinearSRGBColorSpace), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false })); m.scale.setScalar(s); par.add(m); return m; },
  buildDynamic(th) {
    const L = this.level, mk = (b, m = this.mWorld) => new THREE.Mesh(b.build(), m), at = (o, x, y, z) => { o.position.set(x, y, z); L.add(o); return o; };
    // doors: two leaves that slide into the wall
    const kinds = { [TL.DOOR]: ['#9aa7b0', '#d6ecff'], [TL.KEYDOOR]: ['#3f86a8', '#2bc4ff'], [TL.LOCKDOOR]: ['#a8873a', '#ffc800'], [TL.BLAST]: ['#8a4a2c', '#ff8a3c'], red: ['#7a2a30', '#ff3348'] };
    const leaf = {}; for (const k in kinds) { const [a, g] = kinds[k], b = new Builder(); b.box(0, 0, 0, 0.5, 0.84, 0.17, a, 0, 'b', shade(a, 1.25)); b.box(0.19, 0.12, 0, 0.05, 0.6, 0.19, g, 1, 'b'); b.box(-0.05, 0.12, 0, 0.3, 0.26, 0.185, shade(a, 0.75)); leaf[k] = b.build(); }
    this.doors = W.doors.map(d => { const g = new THREE.Group(); const A = new THREE.Mesh(leaf[d.kind], this.mWorld), B = new THREE.Mesh(leaf[d.kind], this.mWorld); B.rotation.y = Math.PI; g.add(A, B); if (!d.horiz) g.rotation.y = Math.PI / 2; at(g, d.x / T, 0, d.y / T); return { d, A, B, base: leaf[d.kind], red: leaf.red }; });
    // lasers
    const lb = new THREE.BoxGeometry(1, 0.025, 0.025); this.lasers = W.lasers.map(l => { const g = new THREE.Group(); for (const y of [0.16, 0.4, 0.64]) { const m = new THREE.Mesh(lb, this.mLaser); m.position.y = y; g.add(m); } if (!l.horiz) g.rotation.y = Math.PI / 2; at(g, l.x / T, 0, l.y / T); return { l, g }; });
    // lamps hang from the (missing) ceiling
    const lamp = new Builder(); lamp.cyl(0, 0, 0, 0.17, 0.05, 0.1, '#2a3038', 0, 10); lamp.cyl(0, -0.03, 0, 0.15, 0.15, 0.03, '#fff6e0', 1, 10); const lampOff = new Builder(); lampOff.cyl(0, 0, 0, 0.17, 0.05, 0.1, '#2a3038', 0, 10); lampOff.cyl(0, -0.03, 0, 0.15, 0.15, 0.03, '#262b32', 0, 10);
    const gOn = lamp.build(), gOff = lampOff.build(), cone = new THREE.CylinderGeometry(0.14, 1.15, 1.42, 18, 1, true); { const c = cone.attributes.position, col = new Float32Array(c.count * 3); for (let i = 0; i < c.count; i++) { const k = c.getY(i) > 0 ? 1 : 0; col.fill(k, i * 3, i * 3 + 3); } cone.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    this.lamps = W.lights.map((l, i) => { const col = l.col = this.lampCol(l, i, th), m = at(new THREE.Mesh(gOn, this.mWorld), l.x / T, 1.45, l.y / T); const s = this.sprite(col, 1.5, 0.55); s.position.set(l.x / T, 1.42, l.y / T); const c = at(new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: new THREE.Color().setStyle(col, THREE.LinearSRGBColorSpace), vertexColors: true, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })), l.x / T, 0.72, l.y / T); return { l, m, s, c, gOn, gOff }; });
    // cameras
    const cb = new Builder(); cb.box(0.02, -0.06, 0, 0.3, 0.13, 0.14, '#c8d0d6', 0, ''); cb.box(-0.16, -0.02, 0, 0.12, 0.05, 0.05, '#59636c', 0, ''); const cg = cb.build(), eye = new THREE.SphereGeometry(0.05, 8, 6);
    this.cams = W.cams.map(c => { const g = new THREE.Group(); g.add(new THREE.Mesh(cg, this.mWorld)); const e = new THREE.Mesh(eye, this.mGlow.mag); e.position.set(0.18, 0, 0); g.add(e); at(g, c.x / T, 0.82, c.y / T); return { c, g, e }; });
    // loot
    const lg = [new Builder().box(0, 0, 0, 0.34, 0.12, 0.2, '#58b868', 0, '').box(0, -0.005, 0, 0.08, 0.13, 0.21, '#f0e6b0', 0, ''), new Builder().geo(new THREE.OctahedronGeometry(0.17), null, '#6fe0ff', 1), new Builder().box(0, 0, 0, 0.32, 0.09, 0.16, '#ffc93c', 0, '').box(0.04, 0.09, 0, 0.3, 0.08, 0.14, '#ffd968', 0, ''), new Builder().box(0, 0, 0, 0.3, 0.38, 0.04, '#c9a55a', 0, '').box(0, 0.05, 0.022, 0.22, 0.28, 0.01, '#c24a5a', 0, '')].map(b => b.build());
    this.loot = W.loot.map(l => { const g = new THREE.Group(); g.add(new THREE.Mesh(lg[l.kind], this.mWorld)); const s = this.sprite('#ffc800', 1.1, 0.32, g); at(g, l.x / T, 0.25, l.y / T); return { l, g, s }; });
    this.key = null; if (W.keycard) { const g = new THREE.Group(); g.add(mk(new Builder().box(0, 0, 0, 0.34, 0.22, 0.03, '#2bc4ff', 1, '').box(-0.08, 0.06, 0.018, 0.1, 0.08, 0.01, '#ffffff', 1, ''))); this.sprite('#2bc4ff', 1.5, 0.45, g); this.key = at(g, W.keycard.x / T, 0.35, W.keycard.y / T); }
    // terminals' screens
    this.terms = W.terms.map(t => { const m = at(new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.34), this.mGlow.cyan), t.x / T, 0.63, t.y / T - 0.088); const s = this.sprite('#2bc4ff', 1.6, 0.4); s.position.set(t.x / T, 0.65, t.y / T); return { t, m, s }; });
    // vault
    this.vault = null; if (W.vault) {
      const v = W.vault, X = v.x / T, Z = v.y / T, dirs = [[0, 1, 0], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2], [0, -1, Math.PI]]; let rot = 0; for (const [dx, dy, r] of dirs) { const k = tileAt(v.tx + dx, v.ty + dy); if (k === TL.FLOOR) { rot = r; break; } }
      const b = new Builder(); b.box(0, 0, -0.05, 1, 1.15, 0.86, '#6a6252', 0, 'b', '#8d8370'); b.cyl(0, 0.56, 0.39, 0.46, 0.46, 0.04, '#2a261e', 0, 24, 'z'); for (let i = 0; i < 5; i++) b.box(-0.2 + (i % 3) * 0.2, 0.3 + Math.floor(i / 3) * 0.12, 0.4, 0.17, 0.09, 0.06, '#ffc93c', 0, ''); const g = new THREE.Group(); g.add(mk(b));
      const db = new Builder(); db.cyl(0.42, 0, 0.05, 0.42, 0.42, 0.1, '#b9b2a2', 0, 26, 'z'); db.cyl(0.42, 0, 0.11, 0.32, 0.32, 0.03, '#8d8674', 0, 26, 'z'); db.geo(new THREE.TorusGeometry(0.39, 0.018, 6, 30), new THREE.Matrix4().makeTranslation(0.42, 0, 0.105), '#ffc800', 1); const door = mk(db); door.position.set(-0.42, 0.56, 0.42);
      const wb = new Builder(); for (let i = 0; i < 3; i++) { const m = new THREE.Matrix4().makeRotationZ(i * Math.PI / 3); wb.geo(new THREE.BoxGeometry(0.42, 0.035, 0.035), m, '#ffe08a'); } const wheel = mk(wb); wheel.position.set(0.42, 0, 0.16); door.add(wheel); g.add(door); g.rotation.y = rot; at(g, X, 0, Z); const s = this.sprite('#ffc800', 3, 0.4); s.position.set(X, 0.8, Z); this.vault = { v, door, wheel, s };
    }
    // exit pad
    const [x0, y0, x1, y1] = this.exitBox || [0, 0, 0, 0]; const pad = new Builder(), E = 0.06; for (const [a, b2, c, d] of [[(x0 + x1) / 2, y0 + E, x1 - x0, E], [(x0 + x1) / 2, y1 - E, x1 - x0, E], [x0 + E, (y0 + y1) / 2, E, y1 - y0], [x1 - E, (y0 + y1) / 2, E, y1 - y0]]) pad.box(a, 0.005, b2, c, 0.02, d, '#39ff7a', 1); L.add(mk(pad)); this.exitGlow = at(new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#39ff7a', transparent: true, opacity: 0.1, depthWrite: false })), (x0 + x1) / 2, 0.012, (y0 + y1) / 2);
    this.exitBeam = at(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 5, 20, 1, true), new THREE.MeshBasicMaterial({ color: '#39ff7a', transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })), (x0 + x1) / 2, 2.5, (y0 + y1) / 2);
    // little pool of thrown things
    this.balls = []; for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff' })); m.visible = false; L.add(m); this.balls.push(m); }
  },
  lampCol(l, i, th) { return th.floor === 0 && G.def.lightHue === 40 ? th.lamps[0] : th.lamps[i % 2]; },

  /* baked colour light with real shadows from walls and crates */
  buildLight() {
    const w = W.w * LM, h = W.h * LM, F = this.lf && this.lf.length === w * h * 3 ? this.lf : (this.lf = new Float32Array(w * h * 3)), amb = this.th.amb, k0 = 0.62 + (W.ambient - 0.1) * 1.6;
    for (let i = 0; i < w * h; i++) { F[i * 3] = amb[0] * k0; F[i * 3 + 1] = amb[1] * k0; F[i * 3 + 2] = amb[2] * k0; }
    for (const L of W.lights) {
      if (!L.alive) continue; const c = hexRGB(L.col || '#ffffff'), r = L.r, cx = L.x / T, cy = L.y / T;
      for (let y = Math.max(0, Math.floor((cy - r) * LM)); y < Math.min(h, (cy + r) * LM); y++) for (let x = Math.max(0, Math.floor((cx - r) * LM)); x < Math.min(w, (cx + r) * LM); x++) {
        const X = (x + 0.5) / LM, Y = (y + 0.5) / LM, dx = X - cx, dy = Y - cy, d = Math.hypot(dx, dy); if (d > r) continue;
        if (staticOpaque(Math.floor(X), Math.floor(Y))) continue;
        if (d > 0.5) { const D = d * T, hit = castRay(L.x, L.y, dx / d, dy / d, D, false, staticOpaque); if (hit < D - 1) continue; }
        const a = Math.pow(1 - d / r, 1.05) * 1.05, i = (y * w + x) * 3; F[i] += c[0] * a; F[i + 1] += c[1] * a; F[i + 2] += c[2] * a;
      }
    }
    // solid blocks borrow light from the open floor around them, so their tops and faces are not black
    for (let ty = 0; ty < W.h; ty++) for (let tx = 0; tx < W.w; tx++) { if (!staticOpaque(tx, ty)) continue; let a = 0, b = 0, c = 0, n = 0; for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) { const X = tx + dx, Y = ty + dy; if (X < 0 || Y < 0 || X >= W.w || Y >= W.h || staticOpaque(X, Y)) continue; const i = ((Y * LM + 2) * w + X * LM + 2) * 3; a += F[i]; b += F[i + 1]; c += F[i + 2]; n++; } if (!n) continue; for (let y = 0; y < LM; y++) for (let x = 0; x < LM; x++) { const i = ((ty * LM + y) * w + tx * LM + x) * 3; F[i] = Math.max(F[i], a / n * 0.9); F[i + 1] = Math.max(F[i + 1], b / n * 0.9); F[i + 2] = Math.max(F[i + 2], c / n * 0.9); } }
    const D = this.lightTex.image.data; for (let i = 0; i < w * h; i++) { for (let k = 0; k < 3; k++) D[i * 4 + k] = Math.min(255, F[i * 3 + k] / 1.35 * 255 * 0.8); D[i * 4 + 3] = 255; }
    this.lightTex.needsUpdate = true; this.lightDirty = false;
  },
  updateVis() {
    const pts = G.visPts, s = VM / T; if (!pts || !pts.length) return; const path = c => { c.beginPath(); c.moveTo(pts[0] * s, pts[1] * s); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i] * s, pts[i + 1] * s); c.closePath(); c.lineJoin = 'round'; c.lineWidth = VM * 0.5; }, tiles = c => { for (let y = 0; y < W.h; y++) for (let x = 0; x < W.w; x++) if (W.seenNow[y * W.w + x] && staticOpaque(x, y)) c.fillRect(x * VM, y * VM, VM, VM); };
    const S = this.sctx, V = this.vctx; S.fillStyle = S.strokeStyle = '#0f0'; path(S); S.fill(); S.stroke(); tiles(S);
    V.globalCompositeOperation = 'source-over'; V.fillStyle = '#000'; V.fillRect(0, 0, this.visCv.width, this.visCv.height); V.drawImage(this.seenCv, 0, 0); V.globalCompositeOperation = 'lighter'; V.fillStyle = V.strokeStyle = '#f00'; path(V); V.fill(); V.stroke(); tiles(V); this.visTex.needsUpdate = true;
  },

  /* ================= frame ================= */
  frame(dt) {
    const ctx = this.ctx; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, this.cv.width, this.cv.height); if (!G || !W) return;
    if (W.lightsDirty) computeLights(); if (this.lightDirty) this.buildLight();
    const t = G.t, p = G.player, play = G.mode === 'play', red = save.settings.reduce; this.animT += dt;
    this.focusK = lerp(this.focusK, G.focusOn ? 1 : 0, Math.min(1, dt * 9)); const al = play && !G.over && G.guards.some(g => !g.ko && g.state === 'alert');
    this.alarmK = lerp(this.alarmK, al ? 1 : 0, Math.min(1, dt * 4)); this.U.uAlarm.value = red ? 0 : this.alarmK * (0.6 + 0.4 * Math.sin(this.animT * 9)); this.U.uFocus.value = this.focusK; this.U.uTime.value = this.animT; this.U.uPl.value.set(p.x / T, p.y / T, play ? 1 : 0);
    if (play) this.updateVis();
    /* camera */
    let yaw = 0, pitch = 1.0, D = 16.6;
    if (!play) { const a = G.attractT * 0.05; this.camX = lerp(this.camX, W.w * T * (0.5 + 0.3 * Math.sin(a * 1.3)), Math.min(1, dt * 0.8)); this.camY = lerp(this.camY, W.h * T * (0.52 + 0.24 * Math.sin(a * 2.1 + 1)), Math.min(1, dt * 0.8)); yaw = Math.sin(a * 1.7) * 0.5; pitch = 0.86; D = 17; }
    else {
      const mv = Input.moveVec(); let tx = p.x + mv.x * T * 1.1, ty = p.y + mv.y * T * 1.1;
      if (Input.lastDevice === 'mouse' && Input.mouse.used && !G.hack) { tx += (Input.mouse.x / this.sw - 0.5) * T * 4; ty += (Input.mouse.y / this.sh - 0.5) * T * 3; }
      const k = Math.min(1, dt * 5); this.camX = lerp(this.camX, tx, k); this.camY = lerp(this.camY, ty, k); D = G.over ? 11 : G.hack ? 14 : 16.6 - this.focusK * 1.4;
    }
    if (this.cam.aspect < 1.25) D *= Math.min(1.5, 1.25 / this.cam.aspect);
    this.dist = lerp(this.dist, D, Math.min(1, dt * 3)); const sh = G.shake > 0 && !red ? G.shake * 0.02 : 0, X = this.camX / T + rnd(-sh, sh), Z = this.camY / T + rnd(-sh, sh);
    this.cam.position.set(X + Math.sin(yaw) * Math.cos(pitch) * this.dist, Math.sin(pitch) * this.dist, Z + Math.cos(yaw) * Math.cos(pitch) * this.dist); this.cam.lookAt(X, 0, Z); this.cam.updateMatrixWorld();
    this.syncWorld(t, dt); this.syncActors(t, dt, play); this.syncCones(play); this.syncFx(t);
    this.gl.render(this.scene, this.cam);
    /* HUD */
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); this.drawVignette();
    if (play) { this.drawWorldLabels(ctx); this.drawHUD(ctx); if (G.hack) this.drawHack(ctx); if (G.showMap) this.drawMap(ctx); }
    if (G.flash > 0 && !red) { ctx.globalAlpha = Math.min(0.35, G.flash * 0.5); ctx.fillStyle = G.flashColor; ctx.fillRect(0, 0, this.sw, this.sh); ctx.globalAlpha = 1; }
  },
  syncWorld(t, dt) {
    for (const o of this.doors) { const k = 0.25 + o.d.open * 0.46; o.A.position.x = -k; o.B.position.x = k; const g = o.d.sealed ? o.red : o.base; if (o.A.geometry !== g) o.A.geometry = o.B.geometry = g; }
    for (const o of this.lasers) { const on = laserOn(o.l), m = on ? (o.l.always ? this.mLaserAlways : this.mLaser) : this.mLaserOff, seen = G.mode !== 'play' || W.explored[o.l.ty * W.w + o.l.tx]; o.g.visible = !!seen; for (const c of o.g.children) c.material = m; }
    this.mLaser.opacity = 0.8 + 0.2 * Math.sin(t * 40); const all = G.mode !== 'play', known = (x, y) => all || W.explored[Math.floor(y / T) * W.w + Math.floor(x / T)], now = (x, y) => all || W.seenNow[Math.floor(y / T) * W.w + Math.floor(x / T)];
    for (const o of this.lamps) { const a = o.l.alive, v = known(o.l.x, o.l.y), n = now(o.l.x, o.l.y); o.m.geometry = a ? o.gOn : o.gOff; o.m.visible = !!v; o.s.visible = !!(a && v); o.s.material.opacity = n ? 0.55 : 0.15; o.c.visible = !!(a && n && !this.lowFx); }
    for (const o of this.cams) { const c = o.c, dead = c.off || c.disabledT > 0; o.g.rotation.y = -c.ang; o.g.rotation.z = dead ? -0.7 : -0.25; o.g.visible = !!known(c.x, c.y); o.e.material = dead ? this.mGlow.dead : c.trippedT > 0 || c.meter > 0.05 ? this.mGlow.alert : this.mGlow.mag; }
    for (const o of this.loot) { const v = !o.l.taken && known(o.l.x, o.l.y); o.g.visible = !!v; if (v) { o.g.position.y = 0.24 + Math.sin(t * 3 + o.l.bob) * 0.05; o.g.rotation.y = t * 1.2 + o.l.bob; o.s.material.opacity = now(o.l.x, o.l.y) ? 0.34 : 0.1; } }
    if (this.key) { this.key.visible = !W.keycard.taken && !!known(W.keycard.x, W.keycard.y); this.key.rotation.y = t * 1.6; this.key.position.y = 0.36 + Math.sin(t * 3) * 0.06; }
    for (const o of this.terms) { o.m.material = o.t.done ? this.mGlow.green : this.mGlow.cyan; const v = known(o.t.x, o.t.y); o.m.visible = o.s.visible = !!v; o.s.material.opacity = 0.25 + 0.1 * Math.sin(t * 5); }
    if (this.vault) { const o = this.vault, v = o.v; v.anim = lerp(v.anim, v.open ? 1 : 0, Math.min(1, dt * 3)); o.door.rotation.y = -v.anim * 1.9; o.wheel.rotation.z = G.hack && G.hack.kind === 'vault' ? t * 3 : v.anim * 6; const k = known(v.x, v.y); o.s.visible = !!k; o.s.material.opacity = v.open ? 0.5 : 0.28 + 0.1 * Math.sin(t * 2.5); }
    const rdy = G.hasMain, pu = 0.5 + 0.5 * Math.sin(t * 4); this.exitGlow.material.opacity = rdy ? 0.16 + pu * 0.18 : 0.06; this.exitBeam.visible = !!rdy; this.exitBeam.material.opacity = 0.08 + pu * 0.08;
  },
  syncActors(t, dt, play) {
    while (this.guardM.length < G.guards.length) { const g = G.guards[this.guardM.length], P = this.makePerson(g.heavy ? this.gHeavy : this.gGuard, this.mActor, this.mGlow.patrol); if (g.heavy) P.g.scale.setScalar(1.36); this.scene.add(P.g); this.guardM.push(P); }
    G.guards.forEach((g, i) => {
      const P = this.guardM[i], here = W.seenNow[Math.floor(g.y / T) * W.w + Math.floor(g.x / T)], vis = !g.stashed && (!play || g.visible || g.sensed || (g.ko && (g.carried || here))); P.g.visible = !!vis; if (!vis) return;
      P.g.position.set(g.x / T, 0, g.y / T); P.g.rotation.y = -g.face; const sense = play && !g.visible && !g.ko, m = sense ? this.mSense : this.mActor; if (P.cur !== m) { P.cur = m; for (const q of P.mats) { q.material = m; q.renderOrder = sense ? 5 : 0; } }
      if (g.ko) { P.body.rotation.z = -Math.PI / 2 * easeOut(g.koAnim); P.body.position.set(-0.35 * g.koAnim, 0.1, 0); this.posePerson(P, 0.6, false, false, false, 1); P.torch.visible = false; return; }
      P.torch.visible = !sense; P.torch.material = g.stunT > 0 ? this.mGlow.cyan : g.state === 'alert' ? this.mGlow.alert : g.state === 'patrol' ? this.mGlow.patrol : this.mGlow.sus;
      this.posePerson(P, g.walkA * 1.9, g.speed > 8, g.state === 'alert', false, dt); if (g.state === 'alert') P.a1.rotation.z = 1.3; else P.a1.rotation.z += 0.45; if (g.stunT > 0) P.body.rotation.x = Math.sin(t * 40) * 0.06; else P.body.rotation.x = 0;
    });
    const p = G.player, P = this.playerModel(); P.g.visible = play && !p.hidden; if (!P.g.visible) return;
    const spd = p.moving ? (p.run ? 15 : p.crouch ? 6.5 : 9.5) : 0; this.pPhase = (this.pPhase || 0) + dt * spd; P.g.position.set(p.x / T, 0, p.y / T); P.g.rotation.y = -p.face; this.posePerson(P, this.pPhase, p.moving, p.run, p.crouch, dt);
    if (p.inVent) { P.torso.rotation.z = -1.35; P.torso.position.y = 0.16; } if (p.actT > 0) { P.a1.rotation.z = 1.8; P.a2.rotation.z = 1.8; } if (G.hack || p.pick) { P.a1.rotation.z = 1.2 + Math.sin(t * 14) * 0.12; P.a2.rotation.z = 1.2 - Math.sin(t * 14) * 0.12; }
    P.scarf.rotation.z = 0.5 - (p.moving ? 0.5 : 0) + Math.sin(this.animT * 9) * 0.12 * (p.moving ? 1 : 0.3);
    this.mPlayer.uniforms.uAlpha.value = p.cloakT > 0 ? 0.25 + 0.08 * Math.sin(t * 20) : p.inVent ? 0.6 : 1;
  },
  cone(x, y, face, half, range, col, a, n, h) {
    const P = this.coneG.attributes.position.array, C = this.coneG.attributes.aC.array, R = this.coneG.attributes.aR.array, pts = visPoly(x, y, face - half, face + half, n, range, false, this.conePts || (this.conePts = [])); let i = this.ci;
    for (let k = 0; k < n && i + 3 <= this.coneN; k++) for (const j of [-1, k, k + 1]) { const px = j < 0 ? x : pts[j * 2], py = j < 0 ? y : pts[j * 2 + 1]; P[i * 3] = px / T; P[i * 3 + 1] = h; P[i * 3 + 2] = py / T; C[i * 4] = col[0]; C[i * 4 + 1] = col[1]; C[i * 4 + 2] = col[2]; C[i * 4 + 3] = a; R[i] = j < 0 ? 0 : Math.hypot(px - x, py - y) / range; i++; }
    this.ci = i;
  },
  syncCones(play) {
    this.ci = 0; const cx = this.camX, cy = this.camY, n = this.lowFx ? 16 : 26, RED = [1, 0.2, 0.26], YEL = [1, 0.8, 0.2], BLU = [0.55, 0.78, 1], MAG = [1, 0.25, 0.8];
    for (const g of G.guards) { if (g.ko || g.stunT > 0 || (play && !g.visible && !g.sensed) || dist(g.x, g.y, cx, cy) > T * 18) continue; const v = guardVision(g), hot = g.state === 'alert', sus = g.state === 'sus' || g.state === 'search' || g.meter > 0.15; this.cone(g.x, g.y, g.face, v.half, v.range, hot ? RED : sus ? YEL : BLU, (hot ? 0.5 : sus ? 0.46 : 0.34) * (play && !g.visible ? 0.5 : 1), n, 0.03); }
    for (const c of W.cams) { if (c.off || c.disabledT > 0 || dist(c.x, c.y, cx, cy) > T * 18 || (play && !W.explored[c.ty * W.w + c.tx])) continue; this.cone(c.x, c.y, c.ang, 0.45, 7.5 * T, c.trippedT > 0 ? RED : c.meter > 0.05 ? YEL : MAG, 0.36, 16, 0.025); }
    this.coneG.setDrawRange(0, this.ci); for (const k of ['position', 'aC', 'aR']) this.coneG.attributes[k].needsUpdate = true;
  },
  colCache: {},
  col(c) { return this.colCache[c] || (this.colCache[c] = c[0] === '#' ? hexRGB(c) : (c.match(/[\d.]+/g) || [255, 255, 255]).slice(0, 3).map(v => v / 255)); },
  syncFx(t) {
    const P = this.ptG.attributes.position.array, C = this.ptG.attributes.aC.array, S = this.ptG.attributes.aS.array; let i = 0;
    const put = (x, y, z, c, a, s) => { if (i >= this.ptN) return; P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; C[i * 4] = c[0]; C[i * 4 + 1] = c[1]; C[i * 4 + 2] = c[2]; C[i * 4 + 3] = a; S[i] = s; i++; };
    for (const s of G.smokes) { const a = Math.min(1, s.t / 1.2) * Math.min(1, (s.max - s.t) * 3 + 0.2); for (let k = 0; k < 26; k++) { const an = k * 2.4 + t * 0.15 * (k % 2 ? 1 : -1), r = Math.sqrt((k + 0.5) / 26) * s.r / T; put(s.x / T + Math.cos(an) * r, 0.3 + (k * 0.37 % 0.6), s.y / T + Math.sin(an) * r, [0.62, 0.68, 0.76], 0.4 * a, 1.9); } }
    for (const p of Pools.parts) { if (!p.live) continue; const a = p.life / p.max; if (p.hz == null || p.lm !== p.max) { p.hz = 0.2 + Math.random() * 0.7; p.lm = p.max; } if (p.kind === 2) { put(p.x / T, 0.3 + p.hz * 0.6, p.y / T, this.col(p.color), Math.min(0.4, a * 0.5), p.size / T * 2.4); continue; } put(p.x / T, p.hz * (0.35 + a) * 0.8, p.y / T, this.col(p.color), a, p.size / T * 2.1); }
    this.ptG.setDrawRange(0, i); for (const k of ['position', 'aC', 'aS']) this.ptG.attributes[k].needsUpdate = true;
    let ri = 0; for (const r of Pools.rings) { if (!r.live || ri >= this.rings.length) continue; const k = 1 - r.life / r.max, m = this.rings[ri++], c = this.col(r.color); m.visible = true; m.position.set(r.x / T, 0.05, r.y / T); m.scale.setScalar(Math.max(0.01, r.r / T * easeOut(k))); m.material.color.setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace); m.material.opacity = 0.75 * (1 - k); } for (; ri < this.rings.length; ri++) this.rings[ri].visible = false;
    let bi = 0; const ball = (x, y, h, c) => { const m = this.balls[bi++]; if (!m) return; m.visible = true; m.position.set(x / T, h, y / T); m.material.color.setStyle(c, THREE.LinearSRGBColorSpace); };
    for (const o of G.thrown) ball(lerp(o.x0, o.x1, o.t), lerp(o.y0, o.y1, o.t), 0.4 + Math.sin(o.t * Math.PI) * 1.1 - o.t * 0.3, GADGETS[o.id].color); for (const d of G.decoys) ball(d.x, d.y, 0.1, d.beepT > 0.6 ? '#ffffff' : '#ffc800'); if (G.dart) ball(lerp(G.dart.x0, G.dart.x1, G.dart.t), lerp(G.dart.y0, G.dart.y1, G.dart.t), 0.5 + G.dart.t * 0.9, '#39ff7a'); for (; bi < this.balls.length; bi++) this.balls[bi].visible = false;
    const useM = G.mode === 'play' && Input.lastDevice === 'mouse' && Input.mouse.used && !G.hack && !G.over; this.aim.visible = useM; if (useM) { const p = G.player, m = this.screenToWorld(Input.mouse.x, Input.mouse.y); let dx = m.x - p.x, dy = m.y - p.y; const d = Math.hypot(dx, dy), mx = T * 7; if (d > mx) { dx *= mx / d; dy *= mx / d; } this.aim.position.set((p.x + dx) / T, 0.03, (p.y + dy) / T); }
  },

  /* ================= labels that float over the world ================= */
  tag(ctx, x, y, txt, col, size = 13) { ctx.font = `800 ${size}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const w = ctx.measureText(txt).width + 20, h = size + 13; ctx.fillStyle = 'rgba(8,13,21,.9)'; this.rr(ctx, x - w / 2, y - h / 2, w, h, 7); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = '#eaf6ff'; ctx.fillText(txt, x, y + 0.5); },
  drawWorldLabels(ctx) {
    const p = G.player, t = G.t;
    // predicted patrol routes while focusing
    if (this.focusK > 0.05) for (const g of G.guards) { if (g.ko || (!g.visible && !g.sensed)) continue; ctx.globalAlpha = this.focusK * 0.9; ctx.strokeStyle = '#ffb45a'; ctx.lineWidth = 2; ctx.setLineDash([3, 7]); ctx.lineDashOffset = -this.animT * 24; ctx.beginPath(); const a = this.worldToScreen(g.x, g.y, 0.05); ctx.moveTo(a.x, a.y); if (g.path) for (let i = g.pathI; i < g.path.length; i++) { const q = this.worldToScreen(g.path[i].x, g.path[i].y, 0.05); ctx.lineTo(q.x, q.y); } ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
    for (const g of G.guards) {
      if (g.stashed || (!g.visible && !g.sensed)) continue; const s = this.worldToScreen(g.x, g.y, g.ko ? 0.4 : 1.15); if (g.ko) { if (!g.carried && g.visible) { ctx.fillStyle = '#ffe14d'; ctx.font = '800 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText('z', s.x + Math.sin(t * 2) * 4, s.y - (t * 10 % 14)); } continue; }
      if (g.stunT > 0) this.tag(ctx, s.x, s.y - 8, 'STUNNED ' + g.stunT.toFixed(0), '#2bc4ff', 10); else if (g.icon) { const k = Math.min(1, g.iconT * 6) * (1 + Math.max(0, 0.3 - g.iconT) * 2.4); ctx.save(); ctx.translate(s.x, s.y - 8); ctx.scale(k, k); ctx.font = '900 27px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(g.icon, 0, 0); ctx.fillStyle = g.icon === '!' ? '#ff4d5e' : '#ffe14d'; ctx.fillText(g.icon, 0, 0); ctx.restore(); } else if (g.meter > 0.03) this.meterArc(ctx, s.x, s.y - 4, g.meter);
      if (g.radioT > 0) { this.tag(ctx, s.x, s.y - 34, 'CALLING IT IN', '#ff4d5e', 10); this.progressRing(ctx, s.x, s.y - 56, 8, 1 - g.radioT / 1.2, '#ff4d5e'); }
    }
    for (const c of W.cams) if (c.meter > 0.02 && !c.off && c.disabledT <= 0) { const s = this.worldToScreen(c.x, c.y, 1.15); this.meterArc(ctx, s.x, s.y, c.meter); }
    for (const o of [...W.safes, ...W.doors]) if (o.pick > 0 && o.pick < 1) { const s = this.worldToScreen(o.x, o.y, 1); this.progressRing(ctx, s.x, s.y, 17, o.pick, '#ffc800'); }
    for (const d of W.doors) if (d.open < 0.2 && W.explored[d.ty * W.w + d.tx] && dist(d.x, d.y, p.x, p.y) < T * 6) { const s = this.worldToScreen(d.x, d.y, 1.05); if (d.kind === TL.KEYDOOR) this.iconKey(ctx, s.x, s.y, G.hasKey ? '#39ff7a' : '#2bc4ff'); else if (d.kind === TL.LOCKDOOR && d.locked) this.iconLock(ctx, s.x, s.y, '#ffc800'); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const q of Pools.pops) { if (!q.live) continue; const k = 1 - q.life / q.max, s = this.worldToScreen(q.x, q.y, 0.8), z = k < 0.15 ? easeOut(k / 0.15) * 1.15 : 1; ctx.globalAlpha = Math.min(1, q.life * 2); ctx.font = `900 ${q.size * 1.25 * z}px system-ui,sans-serif`; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(q.text, s.x, s.y); ctx.fillStyle = q.color; ctx.fillText(q.text, s.x, s.y); } ctx.globalAlpha = 1;
    const s = this.worldToScreen(p.x, p.y, 1.1); if (p.catchT > 0) this.progressRing(ctx, s.x, s.y + 30, 34, Math.min(1, p.catchT / 1.1), '#ff3348');
    if (p.hidden) this.tag(ctx, s.x, s.y - 14, 'HIDDEN', '#39ff7a', 11);
    if (G.prompt && !G.hack && !G.over) this.tag(ctx, s.x, s.y - (p.hidden ? 44 : 22), (document.body.classList.contains('touch') ? '' : 'E  ') + G.prompt.text, G.prompt.kind === 'takedown' ? '#ffe14d' : '#2bc4ff');
  }
});
