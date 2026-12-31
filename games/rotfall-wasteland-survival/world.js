'use strict';
// ===== ROTFALL: renderer, textures, world building, collision, navigation =====
THREE.ColorManagement.enabled = false;
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.autoClear = false;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(80, 1, 0.05, 400);
const vmScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(60, 1, 0.01, 10);
vmScene.add(new THREE.HemisphereLight(0xfff0dd, 0x302820, 1.6));
const vmSun = new THREE.DirectionalLight(0xffe2c0, 1.8); vmSun.position.set(1, 2, 1.5); vmScene.add(vmSun);
const vmFlashLight = new THREE.PointLight(0xffb060, 0, 3, 2); vmFlashLight.position.set(0.2, -0.1, -0.9); vmScene.add(vmFlashLight);

// materials: full lighting model on medium/high, the cheap one on low. LITE is fixed while a map is up.
let LITE = Q() === 'low';
function SM(o) { if (!LITE) return new THREE.MeshStandardMaterial(o); const { roughness, metalness, ...r } = o || {}; return new THREE.MeshLambertMaterial(r); }

// ---------- post-processing: HDR target, bloom, filmic tone curve, grade, vignette ----------
const POST = {
  on: false, bloom: false, rt: null, a: null, b: null, c: null, quad: null, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scn: new THREE.Scene(),
  init() {
    const opt = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.a = new THREE.WebGLRenderTarget(4, 4, opt); this.b = new THREE.WebGLRenderTarget(4, 4, opt); this.c = new THREE.WebGLRenderTarget(4, 4, opt); this.d = new THREE.WebGLRenderTarget(4, 4, opt);
    const vs = 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }';
    this.mBright = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, th: { value: 0.78 } }, vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: 'uniform sampler2D t; uniform float th; varying vec2 vU; void main(){ vec3 c = texture2D(t, vU).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(th, th + 0.35, l), 1.); }' });
    this.mBlur = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, dir: { value: new THREE.Vector2() } }, vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: 'uniform sampler2D t; uniform vec2 dir; varying vec2 vU; void main(){ vec3 c = texture2D(t, vU).rgb * 0.227; c += (texture2D(t, vU + dir * 1.385).rgb + texture2D(t, vU - dir * 1.385).rgb) * 0.316; c += (texture2D(t, vU + dir * 3.23).rgb + texture2D(t, vU - dir * 3.23).rgb) * 0.07; gl_FragColor = vec4(c, 1.); }' });
    this.mFinal = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, b1: { value: null }, b2: { value: null }, bs: { value: 0.0 }, expo: { value: 1.0 }, sat: { value: 1.08 }, vig: { value: 0.18 }, tint: { value: new THREE.Color(1, 1, 1) }, time: { value: 0 }, res: { value: new THREE.Vector2(1, 1) } },
      vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D t, b1, b2; uniform float bs, expo, sat, vig, time; uniform vec3 tint; uniform vec2 res; varying vec2 vU;
        vec3 shoulder(vec3 x){ vec3 o = 0.72 + 0.28 * (1. - exp(-(x - 0.72) / 0.28)); return mix(x, o, step(0.72, x)); }
        vec3 contrast(vec3 x){ return clamp(mix(x, x * x * (3. - 2. * x), 0.22), 0., 1.); }
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
          vec3 c = texture2D(t, vU).rgb;
          c += (texture2D(b1, vU).rgb * 0.6 + texture2D(b2, vU).rgb * 0.8) * bs;
          c *= expo * tint;
          c = contrast(shoulder(c));
          float l = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(vec3(l), c, sat);
          vec2 d = vU - 0.5; d.x *= res.x / res.y; c *= 1. - vig * smoothstep(0.35, 1.05, length(d));
          gl_FragColor = vec4(c, 1.); }` });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mFinal); this.quad.frustumCulled = false; this.scn.add(this.quad);
  },
  setSize(w, h) {
    if (!this.rt) this.init();
    this.rt.setSize(w, h); const hw = Math.max(1, w >> 2), hh = Math.max(1, h >> 2);
    this.a.setSize(hw, hh); this.b.setSize(hw, hh); this.c.setSize(Math.max(1, w >> 3), Math.max(1, h >> 3)); this.d.setSize(Math.max(1, w >> 3), Math.max(1, h >> 3));
    this.mFinal.uniforms.res.value.set(w, h);
  },
  pass(mat, target) { this.quad.material = mat; renderer.setRenderTarget(target); renderer.render(this.scn, this.cam); },
  begin() { renderer.setRenderTarget(this.rt); renderer.clear(); },
  finish() {
    const U = this.mFinal.uniforms;
    if (this.bloom) {
      this.mBright.uniforms.t.value = this.rt.texture; this.pass(this.mBright, this.a);
      const bl = (src, dst, x, y, w, h) => { this.mBlur.uniforms.t.value = src.texture; this.mBlur.uniforms.dir.value.set(x / w, y / h); this.pass(this.mBlur, dst); };
      bl(this.a, this.b, 1, 0, this.a.width, this.a.height); bl(this.b, this.a, 0, 1, this.a.width, this.a.height);
      bl(this.a, this.c, 1, 0, this.a.width, this.a.height); bl(this.c, this.d, 0, 1, this.c.width, this.c.height); bl(this.d, this.c, 1.5, 0, this.c.width, this.c.height); bl(this.c, this.d, 0, 1.5, this.c.width, this.c.height);
      U.b1.value = this.a.texture; U.b2.value = this.d.texture; U.bs.value = (World.mood && World.mood.bloom) || 0.55;
    } else { U.b1.value = U.b2.value = this.rt.texture; U.bs.value = 0; }
    U.t.value = this.rt.texture; U.time.value = (performance.now() % 1000) / 10;
    const m = World.mood || {}; U.expo.value = m.exposure || 1; U.sat.value = m.sat || 1.08; U.vig.value = m.vig ?? 0.18; if (m.tint) U.tint.value.set(m.tint); else U.tint.value.setRGB(1, 1, 1);
    this.pass(this.mFinal, null);
  }
};
let RES_K = 1; // automatic resolution scale, moved by Perf
function applyQuality() {
  const q = Q();
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q === 'high' ? 1.5 : q === 'medium' ? 1 : 0.85) * RES_K);
  renderer.shadowMap.enabled = q !== 'low';
  POST.on = POST.bloom = q === 'high';
  renderer.shadowMap.type = q === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  document.body.classList.toggle('reduce', !!S().reduce); document.body.classList.toggle('lite', q === 'low');
  if (World.sun) World.sun.castShadow = q !== 'low';
  resize();
}
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  const pr = renderer.getPixelRatio(); if (POST.on) POST.setSize(Math.floor(w * pr), Math.floor(h * pr));
  camera.aspect = w / h; camera.updateProjectionMatrix();
  vmCam.aspect = w / h; vmCam.updateProjectionMatrix();
}
addEventListener('resize', resize);

// ---------- procedural textures ----------
const ASSETS = { mapTown: 'img/town.jpg', mapFarm: 'img/farm.jpg', mapBunker: 'img/bunker.jpg' };
const texCache = {};
const LIFT = { asphalt: 1.95, dirt: 1.55, grass: 1.6, concrete: 1.25, barnwood: 1.35, rust: 1.35, tile: 1.3, bunkerwall: 1.3, metal: 1.2 }; // the paint recipes below are dark, this brightens them
function canvasTex(key, size, draw, rep = 1) {
  if (texCache[key]) return texCache[key];
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); draw(g, size);
  const lift = LIFT[key]; if (lift) { const v = Math.round(255 * (1 - 1 / lift)); g.globalAlpha = 1; g.globalCompositeOperation = 'color-dodge'; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, 0, size, size); g.globalCompositeOperation = 'source-over'; }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.repeat.set(rep, rep);
  texCache[key] = t; return t;
}
function imageTex(key, url, fallback) {
  // load an embedded image; until it loads the fallback canvas texture is used (same texture object updated)
  const t = fallback;
  if (!url) return t;
  const img = new Image(); img.onload = () => { t.image = img; t.needsUpdate = true; }; img.src = url;
  return t;
}
function speckle(g, s, n, cols, rmin, rmax, alpha = 1) {
  for (let i = 0; i < n; i++) { g.globalAlpha = alpha * Math.random(); g.fillStyle = pick(cols); const r = rand(rmin, rmax); g.fillRect(Math.random() * s, Math.random() * s, r, r); }
  g.globalAlpha = 1;
}
function blotches(g, s, n, cols, rmin, rmax, alpha = 0.15) {
  for (let i = 0; i < n; i++) {
    const x = Math.random() * s, y = Math.random() * s, r = rand(rmin, rmax);
    const gr = g.createRadialGradient(x, y, 0, x, y, r); const c = pick(cols);
    gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = alpha; g.fillStyle = gr;
    for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) { g.save(); g.translate(ox, oy); g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); }
  }
  g.globalAlpha = 1;
}
const TEX = {
  asphalt: () => imageTex('asphalt', ASSETS.texAsphalt, canvasTex('asphalt', 512, (g, s) => {
    g.fillStyle = '#2e2c2a'; g.fillRect(0, 0, s, s);
    speckle(g, s, 9000, ['#3a3835', '#252321', '#47443f', '#1c1b1a'], 1, 3);
    blotches(g, s, 30, ['#151412', '#4a443c'], 20, 90, 0.25);
    g.strokeStyle = 'rgba(10,10,10,.7)'; g.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) { g.beginPath(); let x = Math.random() * s, y = Math.random() * s; g.moveTo(x, y); for (let k = 0; k < 9; k++) { x += rand(-30, 30); y += rand(-30, 30); g.lineTo(x, y); } g.stroke(); }
  })),
  dirt: () => imageTex('dirt', ASSETS.texDirt, canvasTex('dirt', 512, (g, s) => {
    g.fillStyle = '#4e4131'; g.fillRect(0, 0, s, s);
    blotches(g, s, 60, ['#3a2f22', '#6a5940', '#5b5a3a', '#2c241a'], 20, 80, 0.3);
    speckle(g, s, 7000, ['#5e4f3b', '#3b3124', '#7a6a52', '#2a2219'], 1, 3);
    speckle(g, s, 300, ['#8a7b66', '#9a8c74'], 2, 5, 0.8);
  })),
  grass: () => imageTex('grass', ASSETS.texGrass, canvasTex('grass', 512, (g, s) => {
    g.fillStyle = '#4b4a2c'; g.fillRect(0, 0, s, s);
    blotches(g, s, 50, ['#3b3d22', '#665c34', '#5a4a30', '#2f3420'], 30, 100, 0.35);
    for (let i = 0; i < 9000; i++) { g.strokeStyle = pick(['#6a6838', '#55532c', '#7b7040', '#3e4024', '#8a7c4a']); g.globalAlpha = rand(0.3, 0.9); g.beginPath(); const x = Math.random() * s, y = Math.random() * s; g.moveTo(x, y); g.lineTo(x + rand(-3, 3), y - rand(3, 9)); g.stroke(); }
    g.globalAlpha = 1;
  })),
  concrete: () => imageTex('concrete', ASSETS.texConcrete, canvasTex('concrete', 512, (g, s) => {
    g.fillStyle = '#77736c'; g.fillRect(0, 0, s, s);
    blotches(g, s, 50, ['#5b5750', '#8a867e', '#4a463f', '#6b5a48'], 20, 120, 0.25);
    speckle(g, s, 9000, ['#6c6861', '#827e76', '#5e5a53'], 1, 2);
    g.strokeStyle = 'rgba(40,38,34,.35)'; g.lineWidth = 2; g.strokeRect(1, 1, s - 2, s - 2);
    for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(30,28,25,.4)'; g.lineWidth = 1; g.beginPath(); let x = Math.random() * s, y = Math.random() * s; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += rand(-25, 25); y += rand(-25, 25); g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 14; i++) { const x = Math.random() * s; const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, 'rgba(40,30,20,0)'); gr.addColorStop(1, 'rgba(40,30,20,.25)'); g.fillStyle = gr; g.fillRect(x, 0, rand(3, 12), s); }
  })),
  brick: () => canvasTex('brick', 512, (g, s) => {
    g.fillStyle = '#5a5048'; g.fillRect(0, 0, s, s);
    const bh = 32, bw = 64;
    for (let r = 0; r < s / bh; r++) for (let c = -1; c < s / bw + 1; c++) {
      const x = c * bw + (r % 2 ? bw / 2 : 0), y = r * bh; const v = rand(-18, 18);
      g.fillStyle = `rgb(${120 + v},${62 + v * 0.6},${48 + v * 0.5})`; g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
    }
    speckle(g, s, 5000, ['#3a2a22', '#7a4a3a', '#2a201b'], 1, 3, 0.6);
    blotches(g, s, 30, ['#1e1a16', '#2a231d'], 30, 100, 0.45);
  }),
  plaster: () => canvasTex('plaster', 512, (g, s) => {
    g.fillStyle = '#8f8670'; g.fillRect(0, 0, s, s);
    blotches(g, s, 50, ['#6e6553', '#a39a82', '#5a5040', '#7a6a50'], 30, 140, 0.3);
    speckle(g, s, 6000, ['#857c66', '#9a917a', '#6e6553'], 1, 2);
    for (let i = 0; i < 10; i++) { g.fillStyle = 'rgba(40,30,20,.2)'; g.fillRect(Math.random() * s, 0, rand(2, 8), s); }
  }),
  wood: () => canvasTex('wood', 512, (g, s) => {
    const pw = 64;
    for (let i = 0; i < s / pw; i++) {
      const v = rand(-15, 15); g.fillStyle = `rgb(${88 + v},${66 + v},${46 + v})`; g.fillRect(i * pw, 0, pw, s);
      for (let k = 0; k < 40; k++) { g.strokeStyle = `rgba(30,20,10,${rand(0.1, 0.35)})`; g.beginPath(); const x = i * pw + rand(2, pw - 2); g.moveTo(x, 0); g.bezierCurveTo(x + rand(-4, 4), s / 3, x + rand(-4, 4), s * 2 / 3, x + rand(-3, 3), s); g.stroke(); }
      g.fillStyle = 'rgba(15,10,5,.8)'; g.fillRect(i * pw, 0, 3, s);
    }
    blotches(g, s, 20, ['#1a120a'], 30, 90, 0.35);
  }),
  barnwood: () => canvasTex('barnwood', 512, (g, s) => {
    const pw = 42;
    for (let i = 0; i < s / pw + 1; i++) {
      const v = rand(-12, 12); g.fillStyle = `rgb(${110 + v},${38 + v * 0.5},${30 + v * 0.4})`; g.fillRect(i * pw, 0, pw, s);
      for (let k = 0; k < 30; k++) { g.strokeStyle = `rgba(40,15,10,${rand(0.1, 0.4)})`; g.beginPath(); const x = i * pw + rand(2, pw - 2); g.moveTo(x, 0); g.lineTo(x + rand(-3, 3), s); g.stroke(); }
      g.fillStyle = 'rgba(10,5,3,.85)'; g.fillRect(i * pw, 0, 3, s);
    }
    blotches(g, s, 40, ['#d9cbb0', '#3a2a20'], 20, 80, 0.12);
  }),
  metal: () => canvasTex('metal', 256, (g, s) => {
    for (let i = 0; i < s; i += 16) { const gr = g.createLinearGradient(i, 0, i + 16, 0); gr.addColorStop(0, '#5f6466'); gr.addColorStop(0.5, '#8a8f90'); gr.addColorStop(1, '#4a4f51'); g.fillStyle = gr; g.fillRect(i, 0, 16, s); }
    blotches(g, s, 40, ['#7a3a16', '#5a2a10', '#9a5020'], 10, 60, 0.45);
    speckle(g, s, 2000, ['#6a3010', '#3a2a20'], 1, 3, 0.7);
  }),
  rust: () => canvasTex('rust', 256, (g, s) => {
    g.fillStyle = '#5a3a28'; g.fillRect(0, 0, s, s);
    blotches(g, s, 60, ['#8a4a20', '#3a2418', '#a8642c', '#2a1a12', '#4a4440'], 10, 60, 0.5);
    speckle(g, s, 4000, ['#2a1810', '#b06a30', '#6a5040'], 1, 2);
  }),
  tile: () => canvasTex('tile', 512, (g, s) => {
    const n = 4, ts = s / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = rand(-10, 10); g.fillStyle = `rgb(${92 + v},${96 + v},${94 + v})`; g.fillRect(i * ts + 2, j * ts + 2, ts - 4, ts - 4); }
    g.fillStyle = '#2a2c2b'; for (let i = 0; i <= n; i++) { g.fillRect(i * ts - 2, 0, 4, s); g.fillRect(0, i * ts - 2, s, 4); }
    blotches(g, s, 40, ['#3a2a20', '#202420', '#4a3020'], 20, 90, 0.35);
    speckle(g, s, 4000, ['#4a4c4a', '#6a6c68'], 1, 2, 0.6);
  }),
  bunkerwall: () => imageTex('bunkerwall', ASSETS.texBunker, canvasTex('bunkerwall', 512, (g, s) => {
    g.fillStyle = '#6a6e6a'; g.fillRect(0, 0, s, s);
    blotches(g, s, 40, ['#4a4e4a', '#7a7e78', '#3a3e3a', '#5a4a3a'], 30, 120, 0.3);
    speckle(g, s, 6000, ['#5a5e5a', '#767a74'], 1, 2);
    g.fillStyle = '#3a3e3a'; g.fillRect(0, s * 0.5 - 3, s, 6);
    g.fillStyle = 'rgba(220,180,40,.75)'; for (let i = 0; i < s; i += 32) { g.save(); g.beginPath(); g.rect(0, s - 40, s, 40); g.clip(); g.translate(i, s - 40); g.rotate(0.6); g.fillRect(0, -10, 14, 80); g.restore(); }
    g.fillStyle = 'rgba(20,20,20,.85)'; for (let i = -16; i < s; i += 32) { g.save(); g.beginPath(); g.rect(0, s - 40, s, 40); g.clip(); g.translate(i, s - 40); g.rotate(0.6); g.fillRect(0, -10, 14, 80); g.restore(); }
    for (let i = 0; i < 10; i++) { const x = Math.random() * s; const gr = g.createLinearGradient(0, s * .5, 0, s); gr.addColorStop(0, 'rgba(60,40,20,.35)'); gr.addColorStop(1, 'rgba(60,40,20,0)'); g.fillStyle = gr; g.fillRect(x, s * 0.5, rand(3, 9), s * 0.5); }
  })),
  corn: () => canvasTex('corn', 128, (g, s) => {
    g.clearRect(0, 0, s, s);
    for (let i = 0; i < 6; i++) { g.strokeStyle = pick(['#8a7a3a', '#a08a44', '#6a6a2a', '#7a6a34']); g.lineWidth = rand(3, 6); g.beginPath(); const x = s / 2 + rand(-6, 6); g.moveTo(s / 2, s); g.quadraticCurveTo(x + rand(-30, 30), s * 0.5, x + rand(-50, 50), rand(0, s * 0.5)); g.stroke(); }
    g.strokeStyle = '#5a4a24'; g.lineWidth = 5; g.beginPath(); g.moveTo(s / 2, s); g.lineTo(s / 2 + rand(-4, 4), 0); g.stroke();
  }),
  sign: (txt, bg = '#b8a070', fg = '#2a2018') => canvasTex('sign_' + txt, 256, (g, s) => {
    g.fillStyle = bg; g.fillRect(0, 0, s, s); blotches(g, s, 20, ['#5a4020', '#3a2a18'], 20, 60, 0.4);
    g.fillStyle = fg; g.font = 'bold 54px Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lines = txt.split('|'); lines.forEach((l, i) => g.fillText(l, s / 2, s / 2 + (i - (lines.length - 1) / 2) * 60, s * 0.9));
    speckle(g, s, 800, ['#2a2018', '#d8c090'], 1, 3, 0.5);
  }),
  hazard: () => canvasTex('hazard', 128, (g, s) => {
    g.fillStyle = '#d4a018'; g.fillRect(0, 0, s, s); g.fillStyle = '#1a1a1a';
    for (let i = -s; i < s * 2; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i + 16 - s, s); g.lineTo(i - s, s); g.fill(); }
    speckle(g, s, 600, ['#3a3020', '#8a7030'], 1, 3, 0.6);
  }),
  glow: () => canvasTex('glow', 64, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); }),
  decal: () => canvasTex('decal', 128, (g, s) => {
    g.clearRect(0, 0, s, s);
    for (let i = 0; i < 18; i++) { const r = rand(6, 26), a = rand(0, TAU), d = rand(0, 30); g.fillStyle = `rgba(${rint(70, 110)},0,0,${rand(0.5, 0.9)})`; g.beginPath(); g.arc(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, r, 0, TAU); g.fill(); }
    for (let i = 0; i < 30; i++) { const a = rand(0, TAU), d = rand(30, 60); g.fillStyle = 'rgba(90,0,0,.7)'; g.beginPath(); g.arc(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, rand(1, 4), 0, TAU); g.fill(); }
  }),
  scorch: () => canvasTex('scorch', 128, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(0,0,0,.9)'); gr.addColorStop(0.6, 'rgba(10,8,5,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); speckle(g, s, 200, ['#000'], 2, 6, 0.5); }),
  acid: () => canvasTex('acid', 128, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(170,255,60,.95)'); gr.addColorStop(0.55, 'rgba(110,200,20,.7)'); gr.addColorStop(1, 'rgba(60,120,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); speckle(g, s, 200, ['#e0ff90', '#5a9a10'], 2, 6, 0.7); }),
};
function texRep(t, rx, ry) { const c = t.clone(); c.needsUpdate = true; c.repeat.set(rx, ry); c.wrapS = c.wrapT = THREE.RepeatWrapping; return c; }

const MAT = {};
function mat(key, opts) { if (!MAT[key]) MAT[key] = SM(Object.assign({ roughness: 0.92, metalness: 0.0 }, opts)); return MAT[key]; }

// ---------- world container ----------
const World = {
  group: null, boxes: [], spawns: [], cache: null, start: null, bounds: null, def: null, lights: [], flicker: [], fires: [], nav: null, indoor: false, statics: [], anim: []
};
// ---------- time of day: every colour has a day and a night value, setTime(0..1) blends them ----------
const TOD = {
  town: { day: { top: 0x4f73b4, mid: 0xf6c184, bot: 0x9a7a5c, fog: 0xd8a878, near: 34, far: 150, hs: 0xffe6c8, hg: 0x8a7258, hi: 2.3, sun: 0xffd29a, si: 3.1, rim: 0xffe0b0 }, night: { top: 0x101c44, mid: 0x3a5c94, bot: 0x1c2a44, fog: 0x2c4470, near: 24, far: 120, hs: 0x9fc0ff, hg: 0x445078, hi: 2.35, sun: 0xa8c8ff, si: 1.5, rim: 0x9fd0ff }, dir: [0.8, 0.3, -0.5], sc: 0xffc080, ss: 0.05, sp: [40, 30, -25] },
  farm: { day: { top: 0x5a90c8, mid: 0xd4e4dc, bot: 0x8a9a80, fog: 0xbccfc6, near: 34, far: 140, hs: 0xe8f4ff, hg: 0x7a7a58, hi: 2.2, sun: 0xfff2dc, si: 2.7, rim: 0xffffff }, night: { top: 0x0e2038, mid: 0x3a6a78, bot: 0x1c3038, fog: 0x2a4c58, near: 22, far: 110, hs: 0xa0d8e8, hg: 0x445848, hi: 2.35, sun: 0xb0dcf0, si: 1.4, rim: 0xa0e8ff }, dir: [-0.4, 0.4, 0.7], sc: 0xfff0d0, ss: 0.03, sp: [-20, 35, 30] },
  bunker: { day: { top: 0, mid: 0, bot: 0, fog: 0x1c2a2c, near: 10, far: 62, hs: 0xd8ecec, hg: 0x5a5450, hi: 2.1, rim: 0xb0f0ff }, night: { top: 0, mid: 0, bot: 0, fog: 0x2c1a1c, near: 10, far: 58, hs: 0xf0d0c8, hg: 0x5a4448, hi: 1.8, rim: 0xffb0a0 } }
};
const RIM = { value: new THREE.Color(1, 1, 1) }, _c1 = new THREE.Color(), _c2 = new THREE.Color();
function todSetup(id) {
  const T = TOD[id], d = T.day, L = World.lit = { T, k: 0 };
  scene.fog = new THREE.Fog(d.fog, d.near, d.far); scene.background = new THREE.Color(d.fog);
  L.hemi = new THREE.HemisphereLight(d.hs, d.hg, d.hi); World.group.add(L.hemi);
  if (T.dir) { L.sky = makeSky(d.top, d.mid, d.bot, T.dir, T.sc, T.ss); World.group.add(L.sky); const sun = new THREE.DirectionalLight(d.sun, d.si); sun.position.set(...T.sp); World.sun = sun; World.group.add(sun); World.group.add(sun.target); }
  World.mood = { exposure: 1.0 };
}
function setTime(k) {
  const L = World.lit; if (!L) return; L.k = k; const a = L.T.day, b = L.T.night, mix = (o, q) => o.setHex(a[q]).lerp(_c1.setHex(b[q]), k);
  mix(scene.fog.color, 'fog'); scene.background.copy(scene.fog.color); scene.fog.near = lerp(a.near, b.near, k); scene.fog.far = lerp(a.far, b.far, k);
  mix(L.hemi.color, 'hs'); mix(L.hemi.groundColor, 'hg'); L.hemi.intensity = lerp(a.hi, b.hi, k); mix(RIM.value, 'rim');
  if (L.sky) { const U = L.sky.material.uniforms; mix(U.top.value, 'top'); mix(U.mid.value, 'mid'); mix(U.bot.value, 'bot'); U.sc.value.setHex(L.T.sc).multiplyScalar(1 - k * 0.75); mix(World.sun.color, 'sun'); World.sun.intensity = lerp(a.si, b.si, k); }
  for (const m of World.far) m.color.copy(m.userData.base).lerp(_c2.copy(scene.fog.color), 0.25 + 0.45 * k).multiplyScalar(1 - 0.25 * k);
}
// ---------- point lights: maps place as many as they like, only the few nearest the camera are real ----------
const LightPool = {
  real: [], t: 0,
  init() { for (const r of this.real) scene.remove(r.L); this.real = []; const n = { low: 2, medium: 4, high: 7 }[Q()]; for (let i = 0; i < n; i++) { const L = new THREE.PointLight(0xffffff, 0, 10, 1.6); scene.add(L); this.real.push({ L, v: null, k: 0 }); } },
  update(dt) {
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.25; const c = camera.position;
      const near = World.lights.filter(v => !v.off).map(v => { const p = v.position, d = Math.hypot(p.x - c.x, p.z - c.z); return { v, d: d - v.distance * 0.4 - (this.real.some(r => r.v === v) ? 2 : 0) }; }).sort((a, b) => a.d - b.d).slice(0, this.real.length).map(o => o.v);
      for (const r of this.real) if (r.v && !near.includes(r.v)) r.v = null;
      for (const v of near) if (!this.real.some(r => r.v === v)) { const r = this.real.find(r => !r.v); if (r) { r.v = v; r.k = 0; r.L.color.copy(v.color); r.L.distance = v.distance; } }
    }
    for (const r of this.real) { if (!r.v) { r.L.intensity = 0; continue; } r.k = Math.min(1, r.k + dt * 3); r.L.position.copy(r.v.position); r.L.intensity = r.v.intensity * r.k; }
  }
};
let _staticBatches = new Map();
function staticAdd(geo, material, matrix) {
  // queue geometry for merging by material
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.applyMatrix4(matrix);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  const key = material.uuid; if (!_staticBatches.has(key)) _staticBatches.set(key, { material, geos: [] });
  _staticBatches.get(key).geos.push(g);
}
function flushStatics(cast = true) {
  for (const { material, geos } of _staticBatches.values()) {
    let total = 0; for (const g of geos) total += g.attributes.position.count;
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2), vc = material.vertexColors ? new Float32Array(total * 3).fill(1) : null;
    let o = 0;
    for (const g of geos) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2); if (vc && g.attributes.color) vc.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; g.dispose(); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); bg.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); bg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (vc) bg.setAttribute('color', new THREE.BufferAttribute(vc, 3));
    bg.computeBoundingSphere();
    const m = new THREE.Mesh(bg, material); m.castShadow = cast && !material.transparent; m.receiveShadow = true; m.matrixAutoUpdate = false;
    World.group.add(m);
  }
  _staticBatches = new Map();
}
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v3 = new THREE.Vector3(), _s3 = new THREE.Vector3();
const GEO = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12), cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6), sph: new THREE.SphereGeometry(0.5, 10, 8), cone: new THREE.ConeGeometry(0.5, 1, 8) };
// uv-scaled box: world-space uv so textures tile consistently
function uvBox(w, h, d, tile = 2) {
  const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    let su, sv; if (nx > 0.5) { su = d; sv = h; } else if (ny > 0.5) { su = w; sv = d; } else { su = w; sv = h; }
    uv.setXY(i, uv.getX(i) * su / tile, uv.getY(i) * sv / tile);
  }
  return g;
}
function addCollider(x0, x1, z0, z1, y0 = 0, y1 = 10, opts = {}) { const b = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0, y1, ...opts }; World.boxes.push(b); return b; }
// solid block (merged static) with collider; rot in radians (collider uses rotated AABB)
function block(x, z, w, d, h, material, o = {}) {
  const y = o.y || 0, rot = o.rot || 0, tile = o.tile || 2;
  const geo = o.geo || uvBox(w, h, d, tile);
  _e.set(o.rx || 0, rot, o.rz || 0); _q.setFromEuler(_e); _m4.compose(_v3.set(x, y + h / 2, z), _q, _s3.set(1, 1, 1));
  staticAdd(geo, material, _m4); if (!o.geo) geo.dispose();
  if (o.collide !== false) {
    const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot)); const hw = (w * c + d * s) / 2, hd = (w * s + d * c) / 2;
    const cp = Object.assign({}, o.cprops || {}); if (s > 0.02 && c > 0.02) cp.obb = [{ cx: x, cz: z, rot, hw: w / 2, hd: d / 2, y0: y, y1: y + h }];
    addCollider(x - hw, x + hw, z - hd, z + hd, y, y + h, cp);
  }
}
function prop(geo, material, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) { _e.set(rx, ry, rz); _q.setFromEuler(_e); _m4.compose(_v3.set(x, y, z), _q, _s3.set(sx, sy, sz)); staticAdd(geo, material, _m4); }
function groundPlane(x, z, w, d, material, y = 0) {
  const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 4, uv.getY(i) * d / 4);
  const m = new THREE.Mesh(g, material); m.position.set(x, y, z); m.receiveShadow = true; World.group.add(m); return m;
}

// wall with door / window gaps along an axis. gaps: [{at, w, h(optional, door height => lintel)}]
function wallRun(x0, z0, x1, z1, h, thick, material, gaps = [], o = {}) {
  const horiz = Math.abs(z1 - z0) < 0.01; const L = horiz ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
  const sx = horiz ? Math.sign(x1 - x0) : 0, sz = horiz ? 0 : Math.sign(z1 - z0);
  const segs = []; let cur = 0;
  const gs = gaps.slice().sort((a, b) => a.at - b.at);
  for (const gp of gs) { const a = gp.at - gp.w / 2, b = gp.at + gp.w / 2; if (a > cur) segs.push([cur, a, h, 0]); if (gp.h && gp.h < h) segs.push([a, b, h - gp.h, gp.h, true]); cur = b; }
  if (cur < L) segs.push([cur, L, h, 0]);
  const trimM = o.trim || mat('wallTrim', { map: TEX.concrete(), color: 0x8a8070, roughness: 0.9 });
  const P = (t) => [x0 + sx * t, z0 + sz * t];
  for (const [a, b, hh, yy, lintel] of segs) {
    const m = (a + b) / 2, len = b - a; if (len < 0.05) continue;
    const cx = x0 + sx * m, cz = z0 + sz * m;
    // ruined: jagged top
    let H = hh; if (o.ruin && !lintel) H = hh * rand(0.35, 1);
    block(cx, cz, horiz ? len : thick, horiz ? thick : len, H, material, { y: yy, collide: !lintel, tile: o.tile || 2 });
    if (o.noTrim) continue;
    // cornice along intact tops, a darker plinth along the base
    if (!lintel && H > hh * 0.97 && h > 2.5) block(cx, cz, horiz ? len + 0.02 : thick + 0.16, horiz ? thick + 0.16 : len + 0.02, 0.22, trimM, { y: yy + H - 0.22, collide: false, tile: 1 });
    if (!lintel && yy === 0) block(cx, cz, horiz ? len : thick + 0.06, horiz ? thick + 0.06 : len, 0.35, mat('plinth', { map: TEX.concrete(), color: 0x5a544c, roughness: 1 }), { collide: false, tile: 1 });
  }
  if (!o.noTrim && h > 2.5) for (const gp of gs) {
    // jamb trims each side of an opening and a lintel/sill
    const top = gp.h ? gp.h : Math.min(h - 0.3, 2.4);
    for (const e of [gp.at - gp.w / 2 - 0.06, gp.at + gp.w / 2 + 0.06]) { const [ex, ez] = P(e); block(ex, ez, horiz ? 0.12 : thick + 0.1, horiz ? thick + 0.1 : 0.12, top, trimM, { collide: false, tile: 1 }); }
    const [mx, mz] = P(gp.at); block(mx, mz, horiz ? gp.w + 0.36 : thick + 0.12, horiz ? thick + 0.12 : gp.w + 0.36, 0.14, trimM, { y: top, collide: false, tile: 1 });
    if (!gp.h && Math.random() < 0.6) { // a broken shutter hanging off one side
      const side = Math.random() < 0.5 ? -1 : 1, [bx, bz] = P(gp.at + side * (gp.w / 2 + 0.35)); const shut = mat('shutter', { map: TEX.wood(), color: 0x6a5a48 });
      block(bx, bz, horiz ? 0.55 : 0.05, horiz ? 0.05 : 0.55, 1.3, shut, { y: rand(0.6, 1.0), collide: false, tile: 1, rz: horiz ? rand(-0.25, 0.25) : 0, rx: horiz ? 0 : rand(-0.25, 0.25) });
    }
  }
}

// ---------- sky ----------
function makeSky(top, mid, bot, sunDir, sunCol, sunSize = 0.03) {
  const g = new THREE.SphereGeometry(300, 24, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, mid: { value: new THREE.Color(mid) }, bot: { value: new THREE.Color(bot) }, sd: { value: new THREE.Vector3(...sunDir).normalize() }, sc: { value: new THREE.Color(sunCol) }, ss: { value: sunSize } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position.z = gl_Position.w*0.9999; }',
    fragmentShader: `uniform vec3 top,mid,bot,sc,sd; uniform float ss; varying vec3 vP;
      float h21(vec2 p){ p = mod(p,289.); return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
      void main(){ float y = vP.y; vec3 c = y>0. ? mix(mid, top, pow(clamp(y,0.,1.),0.6)) : mix(mid, bot, clamp(-y*4.,0.,1.));
        float s = max(dot(vP, sd),0.); c += sc * (pow(s, 1./ss*0.02)*0.0 + pow(s,8.)*0.35 + smoothstep(1.-ss*0.05,1.,s)*1.2);
        vec2 uv = vP.xz/(vP.y+0.25)*2.0; float cl = n2(uv*1.3)+0.5*n2(uv*2.7)+0.25*n2(uv*5.3); cl = smoothstep(0.75,1.45,cl);
        c = mix(c, mix(mid*0.55, top*0.4+sc*0.2, 0.5), cl*0.55*smoothstep(0.0,0.25,y));
        gl_FragColor = vec4(c,1.); }`
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = -1; return mesh;
}

// ---------- helpers for props ----------
// ---------- distant ruined skyline: window-lit silhouettes that sit in the haze ----------
function skyline(haze, dark, n, rMin = 75, rMax = 110) {
  const tex = canvasTex('skylineTex', 256, (g, s) => {
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, s, s);
    for (let y = 8; y < s; y += 16) for (let x = 6; x < s; x += 12) { const r = Math.random(); g.fillStyle = r < 0.06 ? '#ffd080' : r < 0.5 ? '#3a3a3a' : '#5a5a5a'; g.fillRect(x, y, 6, 9); }
    blotches(g, s, 14, ['#202020', '#707070'], 20, 70, 0.4);
  });
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), d = rand(rMin, rMax), h = rand(10, 45), w = rand(8, 18), dd = rand(8, 18);
    const k = (d - rMin) / (rMax - rMin), col = new THREE.Color(dark).lerp(new THREE.Color(haze), 0.45 + k * 0.4).multiplyScalar(1.25);
    const key = 'skyB' + Math.round(k * 4); if (!MAT[key]) { MAT[key] = new THREE.MeshBasicMaterial({ color: col, map: tex, fog: false }); MAT[key].userData.base = col.clone(); } const m = MAT[key]; if (!World.far.includes(m)) World.far.push(m);
    const geo = uvBox(w, h, dd, 6); _e.set(0, a, 0); _q.setFromEuler(_e); _m4.compose(_v3.set(Math.cos(a) * d, h / 2, Math.sin(a) * d), _q, _s3.set(1, 1, 1)); staticAdd(geo, m, _m4); geo.dispose();
    if (Math.random() < 0.6) { const g2 = uvBox(w * rand(0.3, 0.6), rand(2, 6), dd * rand(0.3, 0.6), 6); _m4.compose(_v3.set(Math.cos(a) * d + rand(-2, 2), h + 1.5, Math.sin(a) * d + rand(-2, 2)), _q, _s3.set(1, 1, 1)); staticAdd(g2, m, _m4); g2.dispose(); }
  }
}
// ---------- ground clutter: grass and weed tufts (instanced crossed cards) ----------
function tufts(n0, area, col, avoid, hMin = 0.35, hMax = 0.8) {
  const n = Math.floor(n0 * { low: 0.25, medium: 0.7, high: 1 }[Q()]);
  const tex = canvasTex('tuftTex', 128, (g, s) => {
    g.clearRect(0, 0, s, s);
    for (let i = 0; i < 46; i++) { const x = rand(8, s - 8), h = rand(s * 0.35, s * 0.98), lean = rand(-18, 18); g.strokeStyle = pick(['#c8c0a0', '#a8a080', '#e0d8b8', '#8a8468']); g.lineWidth = rand(1.5, 3.2); g.beginPath(); g.moveTo(x, s); g.quadraticCurveTo(x + lean * 0.3, s - h * 0.6, x + lean, s - h); g.stroke(); }
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const m = SM({ map: tex, color: col, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
  const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0); const g2 = g.clone(); g2.rotateY(Math.PI / 2);
  const geo = mergeGeos([g, g2].map(x => { x.setAttribute('color', new THREE.BufferAttribute(new Float32Array(x.attributes.position.count * 3).fill(1), 3)); return x; }));
  const im = new THREE.InstancedMesh(geo, m, n); const M4 = new THREE.Matrix4(); let k = 0;
  for (let i = 0; i < n * 3 && k < n; i++) {
    const x = rand(area[0], area[1]), z = rand(area[2], area[3]); if (avoid && avoid(x, z)) continue;
    const h = rand(hMin, hMax), w = h * rand(0.9, 1.4); _e.set(0, rand(0, TAU), 0); _q.setFromEuler(_e); M4.compose(_v3.set(x, 0, z), _q, _s3.set(w, h, w)); im.setMatrixAt(k++, M4);
  }
  im.count = k; im.receiveShadow = true; World.group.add(im);
}

const PGEO = {};
function pGeos(name) {
  if (PGEO[name]) return PGEO[name];
  const by = {};
  for (const p of Packs.props[name].parts) (by[p.mat] = by[p.mat] || []).push(p);
  const out = {};
  for (const mt in by) {
    let n = 0; const dec = by[mt].map(p => { n += p.idx ? 0 : 0; return p; });
    const geos = by[mt].map(p => {
      const g = new THREE.BufferGeometry(), nv = p.n;
      const nrm8 = new Int8Array(_b64(p.nrm)), nrm = new Float32Array(nv * 3); for (let i = 0; i < nrm.length; i++) nrm[i] = nrm8[i] / 127;
      const c8 = new Uint8Array(_b64(p.col)), col = new Float32Array(nv * 3); for (let i = 0; i < col.length; i++) col[i] = c8[i] / 255;
      const h = new Uint16Array(_b64(p.uv)), uv = new Float32Array(nv * 2); for (let i = 0; i < h.length; i++) uv[i] = _half(h[i]);
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(_b64(p.pos)), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(_b64(p.idx)), 1)); return g;
    });
    out[mt] = geos.length === 1 ? geos[0] : mergeGeos(geos);
  }
  return (PGEO[name] = out);
}
function mergeGeos(gs) {
  let n = 0, ni = 0; for (const g of gs) { n += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), idx = new Uint32Array(ni);
  let o = 0, oi = 0;
  for (const g of gs) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2); col.set(g.attributes.color.array, o * 3); const id = g.index.array; for (let i = 0; i < id.length; i++) idx[oi + i] = id[i] + o; o += g.attributes.position.count; oi += id.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
const PMAT = {};
function pmat(key, o) { if (!PMAT[key]) { const m = SM(Object.assign({ roughness: 0.9 }, o)); m.vertexColors = true; m.color.multiplyScalar(1.6); PMAT[key] = m; } return PMAT[key]; }
function vcMat(m) { const k = 'vc_' + m.uuid; if (!PMAT[k]) { const c = m.clone(); c.vertexColors = true; c.color.multiplyScalar(1.6); PMAT[k] = c; } return PMAT[k]; }
function propMat(mt, ov) {
  if (ov && ov[mt]) return ov[mt];
  switch (mt) {
    case 'rustbody': return pmat('rustbody', { map: TEX.rust(), color: 0x6a5a50, roughness: 0.95 });
    case 'paint': return pmat('paint', { color: 0x4a5a6a, roughness: 0.55, metalness: 0.3 });
    case 'carglass': return pmat('carglass', { color: 0x18202a, roughness: 0.15, metalness: 0.6 });
    case 'char': return pmat('char', { color: 0x161310, roughness: 1 });
    case 'chrome': return pmat('chrome', { color: 0x8a8c8e, metalness: 0.85, roughness: 0.35 });
    case 'lamp': return pmat('lampC', { color: 0xc8c0a0, emissive: 0x201c10, roughness: 0.3 });
    case 'tail': return pmat('tailC', { color: 0x7a1a12, roughness: 0.4 });
    case 'tire': return pmat('tire', { color: 0x141210, roughness: 0.95 });
    case 'rim': return pmat('rim', { color: 0x6a6a68, metalness: 0.7, roughness: 0.45 });
    case 'drum': return pmat('drum', { map: TEX.rust(), color: 0x9a6a4a });
    case 'drumtop': return pmat('drumtop', { map: TEX.rust(), color: 0x5a4a3a });
    case 'burlap': return pmat('burlap', { map: fleshTex(), color: 0x9a8a68, roughness: 1 });
    case 'bark': return pmat('bark', { map: TEX.wood(), color: 0x4a3e32, roughness: 1 });
    case 'pole': return pmat('poleM', { color: 0x2a2a28, roughness: 0.6, metalness: 0.5 });
    case 'bulb': return pmat('bulbM', { color: 0x333333 });
    case 'crate': return pmat('crateM', { map: TEX.wood(), color: 0x9a8064 });
    case 'crateframe': return pmat('crateF', { map: TEX.wood(), color: 0xb09070 });
    case 'olivebox': return pmat('oliveBox', { color: 0x4a5530, roughness: 0.8 });
    case 'darkmetal': return pmat('darkMetal', { color: 0x1c1f18, roughness: 0.6, metalness: 0.5 });
    case 'jersey': return pmat('jerseyM', { map: TEX.concrete(), color: 0xb0aaa0 });
    default: return pmat('def_' + mt, { color: 0x888888 });
  }
}
function placeProp(name, x, y, z, ry = 0, sc = 1, ov = null, rx = 0, rz = 0) {
  const G = pGeos(name); _e.set(rx, ry, rz); _q.setFromEuler(_e);
  const S = typeof sc === 'number' ? _s3.set(sc, sc, sc) : _s3.set(sc[0], sc[1], sc[2]);
  _m4.compose(_v3.set(x, y, z), _q, S);
  for (const mt in G) { if (mt === 'bulb') continue; staticAdd(G[mt], propMat(mt, ov), _m4); }
}
function car(x, z, rot, burned = true, col = 0x6a2a20) {
  const c = Math.cos(rot), s = Math.sin(rot);
  if (Packs.props) {
    const pickup = ((Math.abs(x * 7.3 + z * 3.1) | 0) % 3) === 0;
    const ov = burned ? null : { paint: pmat('paint_' + col, { color: col, roughness: 0.55, metalness: 0.3 }) };
    placeProp((pickup ? 'carPickup' : 'carSedan') + (burned ? 'Burn' : ''), x, 0, z, rot, 1, ov);
  } else {
    const body = burned ? mat('carBurn', { map: TEX.rust(), color: 0x6a5a50, roughness: 0.95 }) : mat('car_' + col, { color: col, roughness: 0.6, metalness: 0.3 });
    const dark = mat('carDark', { color: 0x141210, roughness: 0.9 });
    const glass = mat('glass', { color: 0x202830, roughness: 0.2, metalness: 0.5 });
    const P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    let p = P(0, 0); block(p[0], p[1], 2.0, 4.4, 0.85, body, { y: 0.35, rot, collide: false });
    p = P(0, 0.3); block(p[0], p[1], 1.8, 2.3, 0.7, burned ? dark : glass, { y: 1.2, rot, collide: false });
    for (const [lx, lz] of [[-0.95, 1.4], [0.95, 1.4], [-0.95, -1.4], [0.95, -1.4]]) { p = P(lx, lz); prop(GEO.cyl, dark, p[0], 0.38, p[1], 0.7, 0.3, 0.7, 0, rot, Math.PI / 2); }
  }
  const cc = Math.abs(c), ss = Math.abs(s); const hw = (2.0 * cc + 4.4 * ss) / 2, hd = (2.0 * ss + 4.4 * cc) / 2;
  // bullets use the car's real shape (rotated body + cabin), not its axis-aligned bounding box
  const P2 = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c], cab = P2(0, 0.25);
  addCollider(x - hw, x + hw, z - hd, z + hd, 0, 1.9, { cover: true, obb: [{ cx: x, cz: z, rot, hw: 1.0, hd: 2.25, y0: 0, y1: 1.15 }, { cx: cab[0], cz: cab[1], rot, hw: 0.88, hd: 1.2, y0: 1.15, y1: 1.65 }] });
}
function barrel(x, z, fire = false) {
  if (Packs.props) { placeProp('barrel', x, 0, z, rand(0, TAU), [1, 1, 1]); addCollider(x - 0.375, x + 0.375, z - 0.375, z + 0.375, 0, 1.1); }
  else block(x, z, 0.75, 0.75, 1.1, mat('barrel', { map: TEX.rust(), color: 0x9a6a4a }), { geo: GEO.cyl.clone().scale(0.75, 1.1, 0.75) });
  if (fire) World.fires.push({ x, y: 1.15, z, r: 0.35 });
}
function sandbags(x, z, len, rot) {
  const m = mat('sand', { color: 0x8a7a58, roughness: 1 });
  const c = Math.cos(rot), s = Math.sin(rot);
  for (let row = 0; row < 3; row++) for (let i = 0; i < len; i++) {
    const lx = (i - (len - 1) / 2) * 0.9 + (row % 2) * 0.45 - 0.2; if (Math.abs(lx) > (len * 0.9) / 2) continue;
    if (Packs.props && !LITE) placeProp('sandbag', x + lx * c, row * 0.3, z - lx * s, rot + rand(-0.12, 0.12), rand(0.95, 1.05), null, rand(-0.04, 0.04), rand(-0.04, 0.04));
    else prop(GEO.sph, m, x + lx * c, 0.2 + row * 0.32, z - lx * s, 0.92, 0.38, 0.55, 0, rot + rand(-0.1, 0.1), 0);
  }
  const hw = Math.abs(c) * len * 0.45 + Math.abs(s) * 0.35, hd = Math.abs(s) * len * 0.45 + Math.abs(c) * 0.35;
  addCollider(x - hw, x + hw, z - hd, z + hd, 0, 1.0, { cover: true });
}
let _treeH = null;
function deadTree(x, z, h = 7, seed = 1) {
  if (Packs.props) {
    const k = pick(['tree1', 'tree2', 'tree3']); const G = pGeos(k).bark; if (!G.boundingBox) G.computeBoundingBox();
    const sc = h / Math.max(0.5, G.boundingBox.max.y); placeProp(k, x, 0, z, rand(0, TAU), sc);
  } else {
    const m = mat('treeBark', { color: 0x2e261f, roughness: 1 });
    prop(GEO.cyl6, m, x, h / 2, z, 0.5, h, 0.5, rand(-0.06, 0.06), 0, rand(-0.06, 0.06));
    for (let i = 0; i < 5; i++) { const a = rand(0, TAU), y = h * rand(0.45, 0.9), l = rand(1.5, 3); prop(GEO.cyl6, m, x + Math.cos(a) * l * 0.4, y + l * 0.3, z + Math.sin(a) * l * 0.4, 0.16, l, 0.16, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); }
  }
  addCollider(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 0, h);
}
function rubble(x, z, r, material) {
  for (let i = 0; i < r * 6; i++) {
    const a = rand(0, TAU), d = rand(0, r), s = rand(0.3, 0.9);
    if (Packs.props) placeProp(pick(['rock1', 'rock2', 'rock3']), x + Math.cos(a) * d, -0.03, z + Math.sin(a) * d, rand(0, TAU), [s * rand(0.8, 1.3), s * rand(0.5, 0.9), s * rand(0.8, 1.3)], { chunk: vcMat(material) }, rand(-0.2, 0.2), rand(-0.2, 0.2));
    else prop(GEO.box, material, x + Math.cos(a) * d, s * 0.3, z + Math.sin(a) * d, s, s * 0.6, s * rand(0.6, 1.4), rand(-0.5, 0.5), rand(0, TAU), rand(-0.5, 0.5));
  }
}
function lampPost(x, z, rot, on = true, flick = false) {
  const m = mat('pole', { color: 0x2a2a28, roughness: 0.6, metalness: 0.5 });
  if (Packs.props) placeProp('lamp', x, 0, z, -rot);
  else {
    prop(GEO.cyl6, m, x, 3, z, 0.18, 6, 0.18);
    prop(GEO.box, m, x + Math.cos(rot) * 0.8, 6, z + Math.sin(rot) * 0.8, rot === 0 || Math.abs(rot) === Math.PI ? 1.8 : 0.15, 0.12, rot === 0 || Math.abs(rot) === Math.PI ? 0.15 : 1.8);
  }
  const lx = x + Math.cos(rot) * 1.5, lz = z + Math.sin(rot) * 1.5;
  const bulb = new THREE.Mesh(GEO.box, new THREE.MeshBasicMaterial({ color: on ? 0xffd9a0 : 0x333333 })); bulb.scale.set(0.42, 0.03, 0.2); bulb.rotation.y = -rot; bulb.position.set(lx, 5.95, lz); World.group.add(bulb);
  addCollider(x - 0.15, x + 0.15, z - 0.15, z + 0.15, 0, 6);
  if (on) { const L = addLight(0xffc887, 18, 16, lx, 5.6, lz); if (flick) World.flicker.push({ L, bulb, base: L.intensity, t: rand(0, 5) }); }
}
function jerseyBarrier(x, z, r, material) {
  if (Packs.props) placeProp('jersey', x, 0, z, r); else block(x, z, 3, 0.7, 1.0, material, { rot: r, collide: false });
  const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r)); const hw = (3 * c + 0.7 * s) / 2, hd = (3 * s + 0.7 * c) / 2;
  addCollider(x - hw, x + hw, z - hd, z + hd, 0, 1.0, { cover: true });
}
function addLight(col, intensity, dist, x, y, z) {
  const L = { color: new THREE.Color(col), intensity, distance: dist, position: new THREE.Vector3(x, y, z), off: false }; World.lights.push(L); return L;
}
function crateBox(x, z, s = 1.2, rot = 0, y = 0) {
  if (Packs.props && !LITE) { placeProp('crate', x, y, z, rot, s); const c = Math.abs(Math.cos(rot)), sn = Math.abs(Math.sin(rot)); const hw = s * (c + sn) / 2; addCollider(x - hw, x + hw, z - hw, z + hw, y, y + s, { cover: true }); return; }
  block(x, z, s, s, s, mat('crate', { map: TEX.wood(), color: 0xb09070 }), { y, rot, tile: s, cprops: { cover: true } }); }
function supplyCache(x, z, rot = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot;
  const olive = mat('olive', { color: 0x4a5530, roughness: 0.8 }), dark = mat('cacheDark', { color: 0x1c1f18, roughness: 0.7, metalness: 0.4 });
  if (Packs.props) { const G = pGeos('cache'); for (const mt in G) g.add(new THREE.Mesh(G[mt], propMat(mt))); }
  else {
    const base = new THREE.Mesh(GEO.box, olive); base.scale.set(2.2, 0.9, 1.2); base.position.y = 0.45; g.add(base);
    const lid = new THREE.Mesh(GEO.box, olive); lid.scale.set(2.25, 0.15, 1.25); lid.position.y = 0.97; lid.rotation.z = 0.0; g.add(lid);
    for (const sx of [-0.8, 0.8]) { const b = new THREE.Mesh(GEO.box, dark); b.scale.set(0.12, 0.95, 1.25); b.position.set(sx, 0.47, 0); g.add(b); }
  }
  const stencil = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.5), new THREE.MeshBasicMaterial({ map: TEX.sign('SUPPLY', '#4a5530', '#e8dcb0'), transparent: false })); stencil.position.set(0, 0.5, 0.625); g.add(stencil);
  const beacon = new THREE.Mesh(GEO.sph, new THREE.MeshBasicMaterial({ color: 0x9be03c })); beacon.scale.setScalar(0.18); beacon.position.set(0.8, 1.15, 0); g.add(beacon);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow(), color: 0x9be03c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.setScalar(1.6); glow.position.copy(beacon.position); g.add(glow);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.25, 30, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0x9be03c, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); beam.position.set(0.8, 16, 0); g.add(beam);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  World.group.add(g);
  addLight(0x9be03c, 6, 7, x, 1.6, z);
  World.cache = { x, z, beacon, glow, beam };
  addCollider(x - 1.2, x + 1.2, z - 1.2, z + 1.2, 0, 1.1, { cover: true });
}

// ---------- MAPS ----------
const MAPS = {
  town: {
    name: 'Ashford Ruins', short: 'Ruined Town', desc: 'A burned-out main street at dusk. Wrecked cars and gutted houses give cover, and the dead pour in from every alley.',
    diff: 1, unlock: { scrap: 0 },
    build() {
      const W = 46; World.bounds = { x0: -W, x1: W, z0: -W, z1: W };
      todSetup('town');
      const asphalt = SM({ map: texRep(TEX.asphalt(), 1, 1), roughness: 0.95 });
      const dirt = SM({ map: TEX.dirt(), roughness: 1 });
      const side = SM({ map: TEX.concrete(), color: 0x9a9488, roughness: 0.95 });
      groundPlane(0, 0, 240, 240, dirt, 0);
      groundPlane(0, 0, 2 * W + 40, 12, asphalt, 0.02);
      groundPlane(10, 0, 10, 2 * W + 40, asphalt, 0.021);
      // road lines
      const lineM = mat('roadLine', { color: 0xb8a060, roughness: 0.9 });
      for (let x = -W; x < W; x += 6) if (Math.abs(x - 10) > 6) prop(GEO.box, lineM, x, 0.03, 0, 2.6, 0.01, 0.18);
      // sidewalks
      for (const zs of [-1, 1]) { block(-W / 2 - 2.5, zs * 7.25, W - 2, 2.5, 0.18, side, { collide: false, tile: 3 }); block(W / 2 + 10.5, zs * 7.25, W - 11, 2.5, 0.18, side, { collide: false, tile: 3 }); }
      const brick = mat('brickM', { map: TEX.brick(), roughness: 0.95 }), plaster = mat('plasterM', { map: TEX.plaster(), roughness: 0.95 }), wood = mat('woodM', { map: TEX.wood(), roughness: 0.9 });
      const roofM = mat('roofM', { color: 0x3a2e28, roughness: 0.95 }), floorM = mat('floorM', { map: TEX.wood(), color: 0x8a7a68 });
      const charred = mat('charred', { color: 0x1c1814, roughness: 1 });
      // houses: [cx, cz, w, d, doorSide(+1 faces +z, -1 faces -z), material, ruined, roof]
      const houses = [[-36, 17, 11, 10, -1, brick, false, true], [-21, 17, 10, 9, -1, plaster, true, false], [27, 16, 10, 9, -1, plaster, false, true], [39, 18, 8, 10, -1, brick, true, false],
      [-35, -17, 12, 10, 1, plaster, true, false], [-19, -18, 10, 10, 1, brick, false, true], [27, -17, 11, 9, 1, brick, true, false], [39, -17, 8, 9, 1, plaster, false, true]];
      for (const [cx, cz, w, d, ds, m, ruin, roof] of houses) {
        const h = 4.2, t = 0.35, x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
        groundPlane(cx, cz, w, d, floorM, 0.03);
        const front = ds > 0 ? z1 : z0, back = ds > 0 ? z0 : z1;
        wallRun(x0, front, x1, front, h, t, m, [{ at: w * 0.5, w: 2.4, h: 2.6 }, { at: w * 0.18, w: 1.4, h: 0 }], { ruin });
        wallRun(x0, back, x1, back, h, t, m, [{ at: w * 0.7, w: 1.8, h: 2.5 }], { ruin });
        wallRun(x0, z0, x0, z1, h, t, m, ruin ? [{ at: d * 0.5, w: 2.2 }] : [{ at: d * 0.4, w: 1.2, h: 0 }], { ruin });
        wallRun(x1, z0, x1, z1, h, t, m, [{ at: d * 0.6, w: 1.6, h: 2.5 }], { ruin });
        // window "gaps" with h:0 are full openings; add a sill so they read as windows
        if (roof) { block(cx, cz, w + 0.8, d + 0.8, 0.3, roofM, { y: h, collide: false }); prop(GEO.box, roofM, cx, h + 1.2, cz, w + 0.6, 0.25, d * 0.72, ds > 0 ? 0.0 : 0, 0, 0); }
        else { for (let i = 0; i < 3; i++) prop(GEO.box, charred, cx + rand(-w / 3, w / 3), h * rand(0.3, 0.8), cz + rand(-d / 3, d / 3), 0.25, 0.25, rand(3, 6), rand(-0.6, 0.6), rand(0, TAU), rand(0.5, 1.2)); rubble(cx + rand(-2, 2), cz + rand(-2, 2), 2.2, m); }
        // furniture cover
        crateBox(cx + w * 0.25, cz + (ds > 0 ? -d * 0.2 : d * 0.2), 1.1, rand(0, 1));
        block(cx - w * 0.22, cz, 2.2, 0.9, 0.9, wood, { rot: rand(-0.3, 0.3), cprops: { cover: true } });
      }
      // gas station
      const gx = -8, gz = 22; const canM = mat('canopy', { color: 0xa83a2a, roughness: 0.7 });
      block(gx, gz, 14, 8, 0.5, canM, { y: 4.6, collide: false });
      for (const [px, pz] of [[-6, -3], [6, -3], [-6, 3], [6, 3]]) block(gx + px, gz + pz, 0.5, 0.5, 4.6, mat('pillar', { color: 0xd0c8b8 }));
      for (const px of [-2.5, 2.5]) { block(gx + px, gz, 0.9, 1.6, 1.6, mat('pump', { color: 0xb8b0a0, roughness: 0.6 }), { cprops: { cover: true } }); }
      const signM = new THREE.MeshBasicMaterial({ map: TEX.sign('FUEL|STOP', '#c8a860', '#5a1a10') }); const sg = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.2), signM); sg.position.set(gx, 5.9, gz - 4.05); sg.rotation.y = Math.PI; World.group.add(sg);
      groundPlane(gx, gz, 18, 12, side, 0.025);
      // store behind
      wallRun(gx - 7, 30, gx + 7, 30, 4, 0.35, plaster, [{ at: 7, w: 2.4, h: 2.6 }]); wallRun(gx - 7, 37, gx + 7, 37, 4, 0.35, plaster); wallRun(gx - 7, 30, gx - 7, 37, 4, 0.35, plaster); wallRun(gx + 7, 30, gx + 7, 37, 4, 0.35, plaster, [{ at: 3.5, w: 1.6, h: 0 }]);
      block(gx, 33.5, 14.6, 7.6, 0.3, roofM, { y: 4, collide: false });
      // vehicles
      car(-28, 2.5, 0.25); car(-13, -3, Math.PI / 2 + 0.3); car(3, 3.8, -0.1, true); car(21, -2, 0.9); car(34, 3, Math.PI / 2 - 0.2); car(10, 20, 0.1); car(12, -26, 2.9); car(-40, -3, 1.4);
      // crashed bus
      const busM = mat('bus', { map: TEX.rust(), color: 0xc8a040, roughness: 0.9 });
      block(-4, -24, 3, 11, 3, busM, { rot: 0.35, cprops: { cover: true } }); block(-4, -24, 3.1, 10.6, 0.9, charred, { y: 1.6, rot: 0.35, collide: false });
      // barricades + sandbags
      sandbags(-10, 4, 5, 0.1); sandbags(18, -4.5, 4, 0); sandbags(10, 12, 4, Math.PI / 2); sandbags(6, -13, 4, 0.2);
      const jersey = mat('jersey', { map: TEX.concrete(), color: 0xb0aaa0 });
      for (const [x, z, r] of [[-20, -4, 0], [16, 5, 0.3], [30, -5, 0], [-32, 5, 0.6], [24, 10, Math.PI / 2]]) jerseyBarrier(x, z, r, jersey);
      barrel(-11, -6, true); barrel(14, 8, true); barrel(-30, -8, true); barrel(31, 8); barrel(31.8, 8.6); barrel(-6, 10);
      for (let i = 0; i < 10; i++) crateBox(rand(-38, 38), pick([-9.5, 9.5]) + rand(-1, 1), rand(0.8, 1.2), rand(0, 1));
      lampPost(-30, -7.5, Math.PI / 2, true); lampPost(-14, 7.5, -Math.PI / 2, true, true); lampPost(2, -7.5, Math.PI / 2, false); lampPost(18, 7.5, -Math.PI / 2, true); lampPost(34, -7.5, Math.PI / 2, true, true);
      for (const [x, z] of [[-42, 30], [-26, -32], [18, 34], [40, -34], [-15, -38], [36, 32], [0, 40]]) deadTree(x, z, rand(6, 9));
      for (let i = 0; i < 14; i++) rubble(rand(-40, 40), rand(-40, 40), rand(0.8, 1.6), pick([brick, plaster, charred]));
      // power lines
      const poleM = mat('woodPole', { color: 0x3a2a1c });
      for (let x = -42; x <= 42; x += 14) { prop(GEO.cyl6, poleM, x, 4.5, -11, 0.25, 9, 0.25); prop(GEO.box, poleM, x, 8.4, -11, 0.15, 0.15, 2.5); addCollider(x - 0.15, x + 0.15, -11.15, -10.85, 0, 9); }
      // perimeter: burned buildings & fences (visual + boundary colliders)
      const edgeM = mat('edgeM', { map: TEX.brick(), color: 0x6a6058 });
      for (let i = -W; i < W; i += 9) {
        for (const [ex, ez, rot] of [[i + 4.5, -W - 4, 0], [i + 4.5, W + 4, 0], [-W - 4, i + 4.5, 1], [W + 4, i + 4.5, 1]]) {
          const onStreet = (rot === 1 && Math.abs(ez) < 8) || (rot === 0 && Math.abs(ex - 10) < 7);
          if (onStreet) continue; const h = rand(5, 13);
          block(ex, ez, rot ? 7 : 8.6, rot ? 8.6 : 7, h, edgeM, { collide: false, tile: 3 });
        }
      }
      // fences/barricades at the street openings (zombies climb over; visual only), player blocked by boundary
      const fenceM = mat('fenceM', { color: 0x5a5048, metalness: 0.4, roughness: 0.6 });
      for (const [x, z, horiz] of [[-W, 0, 0], [W, 0, 0], [10, -W, 1], [10, W, 1]]) for (let k = -5; k <= 5; k += 1.25) prop(GEO.box, fenceM, x + (horiz ? k : 0), 0.9, z + (horiz ? 0 : k), horiz ? 0.08 : 0.4, 1.8, horiz ? 0.4 : 0.08, rand(-0.3, 0.3), 0, rand(-0.3, 0.3));
      // distant skyline silhouettes
      skyline(0xb08868, 0x6a5650, 40);
      tufts(1100, [-W, W, -W, W], 0x8a7a58, (x, z) => Math.abs(z) < 8.6 || Math.abs(x - 10) < 5.5 || (Math.abs(x + 8) < 9 && Math.abs(z - 22) < 6));
      supplyCache(3, -10.5, 0.0);
      World.start = { x: 0, z: 2, yaw: Math.PI / 2 };
      World.spawns = [[-W + 1, 0], [-W + 1, 4], [W - 1, -2], [W - 1, 3], [10, -W + 1], [10, W - 1], [-40, 40], [40, -40], [-40, -40], [40, 40], [-2, 42], [-22, -42], [30, 42], [-44, 24], [44, -24]].map(([x, z]) => ({ x, z }));
    }
  },
  farm: {
    name: 'Harlan Farm', short: 'Farm', desc: 'Storm light over dead cornfields. The barn and farmhouse are the only real cover, and the corn hides what is coming.',
    diff: 1.1, unlock: { scrap: 400, wave: ['town', 10] },
    build() {
      const W = 50; World.bounds = { x0: -W, x1: W, z0: -W, z1: W };
      todSetup('farm');
      const grass = SM({ map: TEX.grass(), color: 0x9a9c78, roughness: 1 });
      const dirt = SM({ map: TEX.dirt(), roughness: 1, color: 0xa09080 });
      groundPlane(0, 0, 260, 260, grass, 0);
      groundPlane(0, 0, 6, 2 * W, dirt, 0.02); groundPlane(-8, 6, 30, 6, dirt, 0.021); groundPlane(18, 12, 6, 14, dirt, 0.022);
      tufts(2600, [-W, W, -W, W], 0x7a8458, (x, z) => Math.abs(x) < 3.2 || (Math.abs(x + 8) < 15 && Math.abs(z - 6) < 3.2) || (Math.abs(x - 18) < 3.2 && Math.abs(z - 12) < 7) || (x > -31 && x < -13 && z > -27 && z < -5) || (x > 15 && x < 31 && z > 17 && z < 29), 0.3, 0.9);
      const bw = mat('barnwoodM', { map: TEX.barnwood(), roughness: 0.95 }), white = mat('whiteTrim', { color: 0xd8d0c0 }), roofT = mat('barnRoof', { map: TEX.metal(), color: 0x8a8a88, metalness: 0.3, roughness: 0.6 });
      const plank = mat('plankM', { map: TEX.wood(), color: 0xb8a890 }), plaster = mat('fhPlaster', { map: TEX.plaster(), color: 0xd8d0c0 });
      // barn: x -30..-14, z -26..-6, open doors on east (x=-14) and south
      const bx0 = -30, bx1 = -14, bz0 = -26, bz1 = -6, bh = 6.5;
      groundPlane(-22, -16, 16, 20, mat('hayFloor', { map: TEX.dirt(), color: 0xc0a870 }), 0.03);
      wallRun(bx0, bz0, bx1, bz0, bh, 0.4, bw, [{ at: 8, w: 4, h: 4.5 }]);
      wallRun(bx0, bz1, bx1, bz1, bh, 0.4, bw, [{ at: 4, w: 1.4, h: 0 }, { at: 12, w: 1.4, h: 0 }]);
      wallRun(bx0, bz0, bx0, bz1, bh, 0.4, bw, [{ at: 10, w: 3, h: 3 }]);
      wallRun(bx1, bz0, bx1, bz1, bh, 0.4, bw, [{ at: 10, w: 5, h: 4.8 }]);
      // gable roof
      for (const s of [-1, 1]) prop(GEO.box, roofT, -22 + s * 4.3, bh + 2.2, -16, 9.6, 0.25, 21, 0, 0, s * -0.55);
      for (const z of [bz0, bz1]) { const tri = new THREE.Shape(); tri.moveTo(-8.2, 0); tri.lineTo(8.2, 0); tri.lineTo(0, 4.6); const g = new THREE.ShapeGeometry(tri); const m = new THREE.Mesh(g, SM({ map: TEX.barnwood(), side: THREE.DoubleSide })); m.position.set(-22, bh, z); World.group.add(m); }
      // X trims on doors
      prop(GEO.box, white, bx1 + 0.25, 2.4, -16 - 3.2, 0.1, 5.2, 0.2, 0.75, 0, 0); prop(GEO.box, white, bx1 + 0.25, 2.4, -16 - 3.2, 0.1, 5.2, 0.2, -0.75, 0, 0);
      // hay bales inside & around
      const hay = mat('hay', { color: 0xc8a852, roughness: 1 });
      for (const [x, z, s] of [[-27, -22, 1], [-27, -19.8, 1], [-25, -22, 1], [-18, -10, 1], [-26, -9, 1], [-10, -14, 1], [-10, -12, 1], [4, 24, 1], [6, 24, 1], [-36, 10, 1], [30, -6, 1], [12, -16, 1]]) block(x, z, 2, 1.2, 1.1, hay, { tile: 1, cprops: { cover: true } });
      for (const [x, z] of [[-6, -30], [32, 32], [-40, -36]]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.5, 14), hay); r.rotation.z = Math.PI / 2; r.position.set(x, 0.8, z); r.castShadow = true; World.group.add(r); addCollider(x - 0.75, x + 0.75, z - 0.8, z + 0.8, 0, 1.6, { cover: true }); }
      // hayloft (visual)
      block(-26, -16, 7, 19, 0.3, plank, { y: 3.4, collide: false });
      for (const z of [-24, -16, -8]) block(-22.6, z, 0.3, 0.3, 3.4, plank);
      // silo
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 13, 20), SM({ map: TEX.metal(), color: 0xa0a4a0, metalness: 0.3, roughness: 0.6 }));
      silo.position.set(-36, 6.5, -2); silo.castShadow = silo.receiveShadow = true; World.group.add(silo);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(3, 20, 10, 0, TAU, 0, Math.PI / 2), MAT.barnRoof); dome.position.set(-36, 13, -2); World.group.add(dome);
      addCollider(-38.6, -33.4, -4.6, 0.6, 0, 13);
      // farmhouse x 16..30 z 18..28 door facing -z
      const fx0 = 16, fx1 = 30, fz0 = 18, fz1 = 28, fh = 4.2;
      groundPlane(23, 23, 14, 10, mat('fhFloor', { map: TEX.wood(), color: 0x9a8a72 }), 0.03);
      wallRun(fx0, fz0, fx1, fz0, fh, 0.35, plaster, [{ at: 7, w: 2.2, h: 2.6 }, { at: 3, w: 1.4, h: 0 }, { at: 11, w: 1.4, h: 0 }]);
      wallRun(fx0, fz1, fx1, fz1, fh, 0.35, plaster, [{ at: 10, w: 1.8, h: 2.5 }]);
      wallRun(fx0, fz0, fx0, fz1, fh, 0.35, plaster, [{ at: 5, w: 1.6, h: 0 }]);
      wallRun(fx1, fz0, fx1, fz1, fh, 0.35, plaster, [{ at: 6, w: 2, h: 2.5 }]);
      wallRun(fx0, 23, 24, 23, fh, 0.25, plaster, [{ at: 4, w: 1.6, h: 2.5 }]);
      for (const s of [-1, 1]) prop(GEO.box, MAT.barnRoof, 23, fh + 1.4, 23 + s * 2.8, 15, 0.22, 6.4, s * 0.48, 0, 0);
      block(23, 16, 14, 2.4, 0.25, plank, { y: 0, collide: false }); for (const x of [16.5, 23, 29.5]) block(x, 15, 0.25, 0.25, 3, plank);
      block(23, 16, 14.5, 2.8, 0.2, MAT.barnRoof, { y: 3, collide: false });
      // tractor
      const red = mat('tractor', { color: 0x8a2a1a, roughness: 0.6, metalness: 0.2 }), tire = mat('tire', { color: 0x161412 });
      block(26, -4, 2.2, 3.6, 1.4, red, { y: 0.8 }); block(26, -5, 1.8, 1.6, 1.6, mat('cab', { color: 0x2a2a28 }), { y: 2.0, collide: false });
      for (const [lx, lz, r] of [[-1.3, -1.2, 0.95], [1.3, -1.2, 0.95], [-1.1, 1.3, 0.55], [1.1, 1.3, 0.55]]) prop(GEO.cyl, tire, 26 + lx, r, -4 + lz, r * 2, 0.5, r * 2, 0, 0, Math.PI / 2);
      // pickup trucks
      car(6, 8, 0.4, false, 0x4a5a6a); car(-8, 30, 1.9, true);
      // fences
      const fenceW = mat('fenceW', { color: 0x6a5a48 });
      function fence(x0, z0, x1, z1, gapsAt = []) {
        const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 2.5), ang = Math.atan2(z1 - z0, x1 - x0);
        for (let i = 0; i <= n; i++) { const t = i / n, x = lerp(x0, x1, t), z = lerp(z0, z1, t); prop(GEO.box, fenceW, x, 0.6, z, 0.18, 1.2, 0.18, 0, 0, 0); }
        let segStart = 0;
        const gs = gapsAt.concat([L + 10]).sort((a, b) => a - b);
        for (const g of gs) {
          const a = segStart, b = Math.min(g - 1.5, L); if (b > a) {
            const ma = (a + b) / 2, len = b - a, cx = x0 + Math.cos(ang) * ma, cz = z0 + Math.sin(ang) * ma;
            for (const y of [0.45, 0.95]) prop(GEO.box, fenceW, cx, y, cz, len, 0.12, 0.06, 0, -ang, 0);
            const c = Math.abs(Math.cos(ang)), s = Math.abs(Math.sin(ang)); addCollider(cx - (len * c) / 2 - 0.1, cx + (len * c) / 2 + 0.1, cz - (len * s) / 2 - 0.1, cz + (len * s) / 2 + 0.1, 0, 1.1, { low: true });
          }
          segStart = g + 1.5;
        }
      }
      fence(-44, -40, -4, -40, [20]); fence(-4, -40, -4, -30, []); fence(8, 36, 40, 36, [16]); fence(40, 10, 40, 36, [12]); fence(-46, 16, -20, 16, [8, 20]);
      // cornfields: instanced quads (no collision)
      const cornGeo = new THREE.PlaneGeometry(1.6, 2.6); cornGeo.translate(0, 1.3, 0);
      const cornMat = SM({ map: TEX.corn(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, color: 0xc0b080 });
      const fields = [[8, -38, 34, 12], [-40, 22, 10, 22], [28, -26, 14, 12]];
      let total = 0; for (const f of fields) total += Math.floor(f[2] * f[3] / 1.4) * 2;
      const im = new THREE.InstancedMesh(cornGeo, cornMat, total); let k = 0; const mm = new THREE.Matrix4();
      for (const [cx, cz, w, d] of fields) {
        for (let i = 0; i < Math.floor(w * d / 1.4); i++) {
          const x = cx + rand(-w / 2, w / 2), z = cz + rand(-d / 2, d / 2), s = rand(0.8, 1.25), r = rand(0, Math.PI);
          for (let j = 0; j < 2; j++) { _e.set(rand(-0.08, 0.08), r + j * Math.PI / 2, rand(-0.08, 0.08)); _q.setFromEuler(_e); mm.compose(_v3.set(x, 0, z), _q, _s3.set(s, s * rand(0.85, 1.15), s)); im.setMatrixAt(k++, mm); }
        }
        groundPlane(cx, cz, w + 2, d + 2, dirt, 0.015);
      }
      im.count = k; im.castShadow = true; im.receiveShadow = true; World.group.add(im); World.corn = fields;
      // windmill
      const wm = mat('windmill', { color: 0x6a6a68, metalness: 0.5, roughness: 0.5 });
      for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) prop(GEO.box, wm, 38 + lx * 0.9, 7, -36 + lz * 0.9, 0.15, 14.5, 0.15, -lz * 0.07, 0, lx * 0.07);
      const rotor = new THREE.Group(); rotor.position.set(38, 14.2, -35); for (let i = 0; i < 12; i++) { const b = new THREE.Mesh(GEO.box, wm); b.scale.set(0.35, 2.6, 0.05); b.position.y = 1.4; const p = new THREE.Group(); p.rotation.z = i * TAU / 12; p.add(b); rotor.add(p); } World.group.add(rotor); World.anim.push(dt => rotor.rotation.z += dt * 0.6);
      addCollider(37, 39, -37, -35, 0, 14);
      // well & scarecrows
      block(-4, 14, 1.8, 1.8, 0.9, mat('stone', { map: TEX.concrete(), color: 0x8a8070 }), { geo: GEO.cyl.clone().scale(1.8, 0.9, 1.8), cprops: { cover: true } });
      for (const [x, z] of [[14, -38], [-40, 26]]) { prop(GEO.box, plank, x, 1.2, z, 0.12, 2.4, 0.12); prop(GEO.box, plank, x, 1.9, z, 1.8, 0.1, 0.1); prop(GEO.box, mat('rag', { color: 0x5a4a38 }), x, 1.6, z, 0.7, 0.9, 0.3); prop(GEO.sph, mat('sack', { color: 0xa89060 }), x, 2.35, z, 0.45, 0.5, 0.45); }
      for (const [x, z] of [[-14, 30], [10, -24], [44, 2], [-46, -20], [34, 44], [-30, 44], [-44, 44], [44, -44]]) deadTree(x, z, rand(7, 11));
      // tree line (distant)
      const tl = new THREE.MeshBasicMaterial({ color: 0x4a6048, fog: false }); tl.userData.base = tl.color.clone(); World.far.push(tl);
      for (let i = 0; i < 70; i++) { const a = rand(0, TAU), d = rand(62, 100), h = rand(8, 18); prop(GEO.cone, tl, Math.cos(a) * d, h / 2, Math.sin(a) * d, rand(4, 8), h, rand(4, 8)); }
      barrel(-12, -4, true); barrel(20, 6, true); barrel(-30, 8); crateBox(-6, 3, 1.2); crateBox(-6.4, 4.4, 1.0, 0.4); crateBox(12, -6, 1.2, 0.3);
      lampPost(2, 10, Math.PI, true, true); lampPost(-14, -4, 0, true);
      addLight(0xffc070, 14, 14, -22, 5, -16);
      supplyCache(2, 2, Math.PI / 2);
      World.start = { x: 0, z: -4, yaw: 0 };
      World.spawns = [[-W + 1, -10], [-W + 1, 30], [W - 1, -18], [W - 1, 22], [-10, -W + 1], [20, -W + 1], [0, W - 1], [-30, W - 1], [30, W - 1], [8, -38], [-40, 24], [28, -26], [-40, -46], [46, 46]].map(([x, z]) => ({ x, z }));
    }
  },
  bunker: {
    name: 'Site K-7', short: 'Bunker', desc: 'A sealed research bunker where it all started. Tight corridors, red emergency light, and they crawl out of the vents.',
    diff: 1.2, unlock: { scrap: 700, wave: ['farm', 10] },
    build() {
      World.indoor = true;
      const N = 30, C = 2.4, H = 4.2, off = -N * C / 2;
      World.bounds = { x0: off, x1: -off, z0: off, z1: -off };
      todSetup('bunker');
      const grid = []; for (let i = 0; i < N; i++) grid.push(new Array(N).fill(1));
      const carve = (x, y, w, h) => { for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) if (i > 0 && j > 0 && i < N - 1 && j < N - 1) grid[j][i] = 0; };
      carve(10, 10, 10, 10); carve(6, 6, 18, 2); carve(6, 22, 18, 2); carve(6, 6, 2, 18); carve(22, 6, 2, 18);
      carve(14, 8, 2, 2); carve(14, 20, 2, 2); carve(8, 14, 2, 2); carve(20, 14, 2, 2);
      carve(1, 1, 8, 4); carve(4, 5, 2, 1); carve(19, 1, 10, 4); carve(20, 5, 2, 1); carve(1, 25, 9, 4); carve(7, 24, 2, 1); carve(20, 25, 9, 4); carve(21, 24, 2, 1);
      carve(1, 10, 4, 10); carve(5, 14, 1, 2); carve(25, 10, 4, 10); carve(24, 14, 1, 2);
      carve(10, 1, 4, 3); carve(12, 4, 2, 2); // storage niche
      for (const [i, j] of [[12, 12], [17, 12], [12, 17], [17, 17]]) grid[j][i] = 2; // pillars
      World.bgrid = { grid, N, C, off };
      const cx = i => off + (i + 0.5) * C;
      const floorM = SM({ map: TEX.tile(), roughness: 0.8 });
      const wallM = mat('bwall', { map: TEX.bunkerwall(), roughness: 0.85 });
      const ceilM = mat('bceil', { map: TEX.concrete(), color: 0x555a58, roughness: 1, side: THREE.DoubleSide });
      const pillarM = mat('bpillar', { map: TEX.concrete(), color: 0x8a8e88 });
      groundPlane(0, 0, N * C, N * C, floorM, 0);
      const ceil = groundPlane(0, 0, N * C, N * C, ceilM, H); ceil.rotation.x = Math.PI; ceil.position.y = H; ceil.receiveShadow = false;
      const isFloor = (i, j) => i >= 0 && j >= 0 && i < N && j < N && grid[j][i] === 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        if (grid[j][i] === 0) continue;
        const near = isFloor(i + 1, j) || isFloor(i - 1, j) || isFloor(i, j + 1) || isFloor(i, j - 1) || isFloor(i + 1, j + 1) || isFloor(i - 1, j - 1) || isFloor(i + 1, j - 1) || isFloor(i - 1, j + 1);
        if (!near) continue;
        if (grid[j][i] === 2) { block(cx(i), cx(j), C * 0.7, C * 0.7, H, pillarM, { collide: false, tile: 2.4 }); continue; }
        block(cx(i), cx(j), C, C, H, wallM, { collide: false, tile: H });
      }
      // colliders: merge horizontal runs
      for (let j = 0; j < N; j++) { let i = 0; while (i < N) { if (grid[j][i] === 1) { let k = i; while (k + 1 < N && grid[j][k + 1] === 1) k++; addCollider(off + i * C, off + (k + 1) * C, off + j * C, off + (j + 1) * C, 0, H + 1); i = k + 1; } else i++; } }
      for (const [i, j] of [[12, 12], [17, 12], [12, 17], [17, 17]]) addCollider(cx(i) - C * 0.35, cx(i) + C * 0.35, cx(j) - C * 0.35, cx(j) + C * 0.35, 0, H, { cover: true });
      // pipes along ring corridor ceiling
      const pipeM = mat('pipe', { color: 0x5a6a62, metalness: 0.6, roughness: 0.45 }), pipeR = mat('pipeR', { color: 0x7a3020, metalness: 0.5, roughness: 0.5 });
      for (const [a, b, fixed, horiz] of [[6, 24, 6.2, 1], [6, 24, 23.8, 1], [6, 24, 6.2, 0], [6, 24, 23.8, 0]]) {
        const len = (b - a) * C, mid = off + (a + b) / 2 * C, f = off + fixed * C;
        prop(GEO.cyl, pipeM, horiz ? mid : f, H - 0.35, horiz ? f : mid, 0.28, len, 0.28, horiz ? 0 : Math.PI / 2, 0, horiz ? Math.PI / 2 : 0);
        prop(GEO.cyl, pipeR, horiz ? mid : f + 0.4, H - 0.6, horiz ? f + 0.4 : mid, 0.18, len, 0.18, horiz ? 0 : Math.PI / 2, 0, horiz ? Math.PI / 2 : 0);
      }
      // lights: fluorescent panels (emissive) + a few point lights
      const panelOn = new THREE.MeshBasicMaterial({ color: 0xd8f0e8 }), panelRed = new THREE.MeshBasicMaterial({ color: 0xff3020 });
      const lightsAt = [[13.5, 13.5, 0xcfe8e0, 26, 1], [16.5, 16.5, 0xcfe8e0, 26, 1], [13.5, 16.5, 0xcfe8e0, 22, 0], [16.5, 13.5, 0xcfe8e0, 22, 1],
      [7, 7, 0xff3a20, 14, 0], [23, 7, 0xff3a20, 14, 0], [7, 23, 0xff3a20, 14, 0], [23, 23, 0xff3a20, 14, 0],
      [4.5, 3, 0xbfe0d8, 16, 1], [24, 3, 0xbfe0d8, 16, 0], [5, 27, 0xbfe0d8, 16, 1], [24.5, 27, 0xbfe0d8, 16, 0], [3, 15, 0xff5020, 12, 0], [27, 15, 0xff5020, 12, 1], [12, 2.5, 0xffc070, 12, 0]];
      for (const [i, j, col, inten, fl] of lightsAt) {
        const red = col === 0xff3a20 || col === 0xff5020;
        const p = new THREE.Mesh(GEO.box, red ? panelRed : panelOn); p.scale.set(red ? 0.4 : 1.8, 0.08, red ? 0.4 : 0.4); p.position.set(off + i * C, H - 0.05, off + j * C); World.group.add(p);
        const L = addLight(col, inten, red ? 14 : 18, off + i * C, H - 0.4, off + j * C);
        if (fl) World.flicker.push({ L, bulb: p, base: inten, t: rand(0, 5) }); else if (red) World.flicker.push({ L, bulb: p, base: inten, t: rand(0, 5), pulse: true });
      }
      // props: crates, lab tables, barrels, doors frames
      const metalM = mat('labMetal', { map: TEX.metal(), color: 0x9aa0a0, metalness: 0.5, roughness: 0.5 });
      for (const [i, j, w, d] of [[11, 14.5, 2.4, 1], [18.5, 15.5, 2.4, 1], [3, 2.5, 3, 1], [23, 2, 3, 1], [25, 2.5, 1, 2.2], [3, 27, 3, 1], [24, 26.5, 3, 1], [2.5, 13, 1, 2.6], [27.5, 17, 1, 2.6]])
        block(off + i * C, off + j * C, w, d, 1.0, metalM, { cprops: { cover: true } });
      for (const [i, j] of [[15, 11], [14, 18.5], [8, 2], [26, 3.5], [8, 27], [22, 27.5], [3, 18], [27, 11], [11, 2]]) crateBox(off + i * C, off + j * C, 1.2, rand(0, 1));
      for (const [i, j] of [[7, 15], [22.6, 15.6], [15, 7], [14.2, 22.8]]) { const x = off + i * C, z = off + j * C; barrel(x, z); }
      // hazard stripes on doorway floors
      const hz = SM({ map: TEX.hazard(), roughness: 0.8 });
      for (const [i, j, w, h] of [[14, 8, 2, 2], [14, 20, 2, 2], [8, 14, 2, 2], [20, 14, 2, 2]]) groundPlane(off + (i + w / 2) * C, off + (j + h / 2) * C, w * C * (w === 2 && h === 2 ? 1 : 1), h * C * 0.25, hz, 0.02);
      // vent spawns (glowing grates)
      const ventM = SM({ color: 0x222826, metalness: 0.6, roughness: 0.5, emissive: 0x220800 });
      const vents = [[2, 2], [27, 2], [2, 27], [27, 27], [2, 11], [27, 18], [12, 1.6], [8, 4], [21, 4], [8, 26], [22, 26]];
      for (const [i, j] of vents) { const v = new THREE.Mesh(GEO.box, ventM); v.scale.set(1.4, 0.05, 1.4); v.position.set(off + i * C, 0.03, off + j * C); World.group.add(v); }
      // big sign in atrium
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(4, 2), new THREE.MeshBasicMaterial({ map: TEX.sign('SITE K-7|QUARANTINE', '#2a2e2c', '#d0302f') })); sg.position.set(off + 15 * C, 3, off + 10 * C + 0.02); World.group.add(sg);
      supplyCache(off + 15 * C, off + 15 * C, 0);
      World.start = { x: off + 15 * C, z: off + 12.6 * C, yaw: 0 };
      World.spawns = vents.map(([i, j]) => ({ x: off + i * C, z: off + j * C, vent: true }));
    }
  }
};

function buildMap(id) {
  if (World.group) { scene.remove(World.group); World.group.traverse(o => { if (o.geometry && !Object.values(GEO).includes(o.geometry)) o.geometry.dispose(); }); }
  const lite = Q() === 'low'; if (lite !== LITE) { LITE = lite; for (const c of [MAT, PMAT, ZMAT]) for (const k in c) delete c[k]; }
  LightPool.init();
  World.group = new THREE.Group(); World.boxes = []; World.spawns = []; World.lights = []; World.flicker = []; World.fires = []; World.anim = []; World.far = []; World.lit = null; World.indoor = false; World.sun = null; World.corn = null; World.bgrid = null; World.cache = null;
  scene.add(World.group);
  World.def = MAPS[id]; World.id = id;
  MAPS[id].build();
  flushStatics();
  // boundary colliders
  const b = World.bounds; addCollider(b.x0 - 5, b.x0, b.z0 - 5, b.z1 + 5, 0, 50, { bound: true }); addCollider(b.x1, b.x1 + 5, b.z0 - 5, b.z1 + 5, 0, 50, { bound: true }); addCollider(b.x0 - 5, b.x1 + 5, b.z0 - 5, b.z0, 0, 50, { bound: true }); addCollider(b.x0 - 5, b.x1 + 5, b.z1, b.z1 + 5, 0, 50, { bound: true });
  if (World.sun) { const s = World.sun; s.castShadow = Q() !== 'low'; const ms = Q() === 'high' ? 2048 : 1024; s.shadow.mapSize.set(ms, ms); const sc = s.shadow.camera; sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 1; sc.far = 160; s.shadow.bias = -0.0008; s.shadow.normalBias = 0.04; World.sunOff = s.position.clone(); }
  for (const f of World.fires) { const L = addLight(0xff7a2a, 10, 11, f.x, f.y + 0.6, f.z); World.flicker.push({ L, base: 10, t: rand(0, 5), fire: true }); }
  buildNav(); setTime(0);
}

// ---------- collision ----------
function collideCircle(p, r, y0 = 0, y1 = 1.8, ignoreLow = false) {
  // p: {x,z}; pushes out of boxes; returns true if collided
  let hit = false;
  for (let k = 0; k < 2; k++) for (const b of World.boxes) {
    if (y1 <= b.y0 || y0 >= b.y1 - 0.05 || (STRUCT_PASS && b.gate)) continue;
    if (ignoreLow && b.low) continue;
    const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1);
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      hit = true;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), push = r - d; p.x += dx / d * push; p.z += dz / d * push; }
      else { // inside: push out along min axis
        const l = p.x - b.x0, rr = b.x1 - p.x, t = p.z - b.z0, bb = b.z1 - p.z, m = Math.min(l, rr, t, bb);
        if (m === l) p.x = b.x0 - r; else if (m === rr) p.x = b.x1 + r; else if (m === t) p.z = b.z0 - r; else p.z = b.z1 + r;
      }
    }
  }
  return hit;
}
function groundHeightAt(x, z, y, r = 0.3) {
  // standing on top of low boxes (crates, cars) if above them
  let g = 0;
  for (const b of World.boxes) { if (b.bound) continue; if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1 && b.y1 <= y + 0.45 && b.y1 > g) g = b.y1; }
  return g;
}
// ray vs AABB set: returns distance to nearest hit (or Infinity)
function rayWorld(ox, oy, oz, dx, dy, dz, maxD) {
  let best = maxD;
  // ground
  if (dy < -1e-6) { const t = -oy / dy; if (t > 0 && t < best) best = t; }
  if (World.indoor && dy > 1e-6) { const t = (4.2 - oy) / dy; if (t > 0 && t < best) best = t; }
  const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
  for (const b of World.boxes) {
    if (STRUCT_PASS && b.st) continue;
    let t1 = (b.x0 - ox) * ix, t2 = (b.x1 - ox) * ix; let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2);
    t1 = (b.y0 - oy) * iy; t2 = (b.y1 - oy) * iy; tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
    t1 = (b.z0 - oz) * iz; t2 = (b.z1 - oz) * iz; tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
    if (tmax >= Math.max(tmin, 0) && tmin < best) { if (b.obb) { const t = rayObb(b.obb, ox, oy, oz, dx, dy, dz, best); if (t < best) best = t; } else best = Math.max(tmin, 0); }
  }
  return best;
}
// ray vs a list of y-axis rotated boxes; returns nearest t below maxD (or maxD)
function rayObb(list, ox, oy, oz, dx, dy, dz, maxD) {
  let best = maxD;
  for (const o of list) {
    const c = Math.cos(o.rot), s = Math.sin(o.rot), rx = ox - o.cx, rz = oz - o.cz;
    // world -> local (inverse of x' = lx c + lz s, z' = -lx s + lz c)
    const lx = rx * c - rz * s, lz = rx * s + rz * c, ldx = dx * c - dz * s, ldz = dx * s + dz * c;
    const ix = 1 / (ldx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (ldz || 1e-9);
    let t1 = (-o.hw - lx) * ix, t2 = (o.hw - lx) * ix; let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2);
    t1 = (o.y0 - oy) * iy; t2 = (o.y1 - oy) * iy; tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
    t1 = (-o.hd - lz) * iz; t2 = (o.hd - lz) * iz; tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
    if (tmax >= Math.max(tmin, 0) && tmin < best) best = Math.max(tmin, 0);
  }
  return best;
}
function losClear(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz);
  return rayWorld(ax, ay, az, dx / d, dy / d, dz / d, d) >= d - 0.05;
}

// ---------- navigation: grid flow field ----------
function buildNav() {
  const b = World.bounds, cs = 1.0;
  const W = Math.ceil((b.x1 - b.x0) / cs), H = Math.ceil((b.z1 - b.z0) / cs);
  const blocked = new Uint8Array(W * H);
  const inf = 0.45;
  for (const bx of World.boxes) {
    if (bx.bound || bx.y0 > 1.5) continue;
    const i0 = Math.max(0, Math.floor((bx.x0 - inf - b.x0) / cs)), i1 = Math.min(W - 1, Math.floor((bx.x1 + inf - b.x0) / cs));
    const j0 = Math.max(0, Math.floor((bx.z0 - inf - b.z0) / cs)), j1 = Math.min(H - 1, Math.floor((bx.z1 + inf - b.z0) / cs));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const cx = b.x0 + (i + 0.5) * cs, cz = b.z0 + (j + 0.5) * cs;
      if (cx > bx.x0 - inf && cx < bx.x1 + inf && cz > bx.z0 - inf && cz < bx.z1 + inf) blocked[j * W + i] = 1;
    }
  }
  for (let i = 0; i < W; i++) { blocked[i] = 1; blocked[(H - 1) * W + i] = 1; } for (let j = 0; j < H; j++) { blocked[j * W] = 1; blocked[j * W + W - 1] = 1; }
  World.nav = { W, H, cs, x0: b.x0, z0: b.z0, blocked, cost: new Float32Array(W * H).fill(1e9), heap: new Int32Array(W * H * 4), target: -1, t: 0 };
  // ensure spawns & cache cells are walkable (open blocked spawn cells to nearest free)
}
function navCell(x, z) { const n = World.nav; const i = clamp(Math.floor((x - n.x0) / n.cs), 0, n.W - 1), j = clamp(Math.floor((z - n.z0) / n.cs), 0, n.H - 1); return j * n.W + i; }
function nearestFree(idx) {
  const n = World.nav; if (!n.blocked[idx]) return idx;
  const i0 = idx % n.W, j0 = (idx / n.W) | 0;
  for (let r = 1; r < 8; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= n.W || j >= n.H) continue; const k = j * n.W + i; if (!n.blocked[k]) return k; }
  return idx;
}
let _hk = new Float32Array(0), _hv = new Int32Array(0);
// Dijkstra with 8 neighbours outward from every source [x, z, head start]; skipped when nothing moved to a new cell
function updateFlow(src, ver = 0) {
  const n = World.nav, W = n.W, H = n.H, cost = n.cost, bl = n.blocked, ex = n.extra;
  const st = src.map(p => nearestFree(navCell(p[0], p[1]))), key = st.join() + '|' + ver; if (n.key === key) return; n.key = key;
  if (_hk.length < W * H * 3) { _hk = new Float32Array(W * H * 3); _hv = new Int32Array(W * H * 3); }
  const hk = _hk, hv = _hv; let hs = 0; cost.fill(1e9);
  const push = (k, v) => { let i = hs++; hk[i] = k; hv[i] = v; while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= hk[i]) break; [hk[p], hk[i]] = [hk[i], hk[p]];[hv[p], hv[i]] = [hv[i], hv[p]]; i = p; } };
  const pop = () => { const v = hv[0], k = hk[0]; hs--; hk[0] = hk[hs]; hv[0] = hv[hs]; let i = 0; for (; ;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < hs && hk[l] < hk[m]) m = l; if (r < hs && hk[r] < hk[m]) m = r; if (m === i) break;[hk[m], hk[i]] = [hk[i], hk[m]];[hv[m], hv[i]] = [hv[i], hv[m]]; i = m; } return [k, v]; };
  st.forEach((c, i) => { const k = src[i][2] || 0; if (k < cost[c]) { cost[c] = k; push(k, c); } });
  const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  while (hs > 0) {
    const [k, v] = pop(); if (k > cost[v]) continue;
    const i = v % W, j = (v / W) | 0;
    for (const [di, dj, c] of D) {
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      const nk = nj * W + ni; if (bl[nk]) continue;
      if (di && dj && (bl[j * W + ni] || bl[nj * W + i] || (ex && (ex[nk] || ex[j * W + ni] || ex[nj * W + i])))) continue;
      const nc = k + c + (ex ? ex[nk] : 0); if (nc < cost[nk]) { cost[nk] = nc; push(nc, nk); }
    }
  }
}
// direction to follow from position (returns angle or null)
function flowDir(x, z) {
  const n = World.nav, W = n.W; let idx = navCell(x, z);
  if (n.blocked[idx] || n.cost[idx] >= 1e9) { idx = nearestFree(idx); const ci = idx % W, cj = (idx / W) | 0; return Math.atan2(n.z0 + (cj + 0.5) * n.cs - z, n.x0 + (ci + 0.5) * n.cs - x); }
  const i = idx % W, j = (idx / W) | 0; let best = n.cost[idx], bi = -1, bj = -1;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= n.H) continue;
    const k = nj * W + ni; if (n.blocked[k]) continue; if (di && dj && (n.blocked[j * W + ni] || n.blocked[nj * W + i] || (n.extra && (n.extra[k] || n.extra[j * W + ni] || n.extra[nj * W + i])))) continue;
    if (n.cost[k] < best) { best = n.cost[k]; bi = ni; bj = nj; }
  }
  if (bi < 0) return null;
  return Math.atan2(n.z0 + (bj + 0.5) * n.cs - z, n.x0 + (bi + 0.5) * n.cs - x);
}
function navCost(x, z) { const n = World.nav; return n.cost[navCell(x, z)]; }
