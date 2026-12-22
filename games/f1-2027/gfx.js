'use strict';
// =====================================================================
//  GRAPHICS: quality levels, renderer, haze, sky with 3D clouds, bloom, surface textures
// =====================================================================
const LEVELS = {
  low:    { pr: 1.0,  post: false, msaa: 0, shadow: 1024, sr: 42, tree: 45,  people: 12, tuft: 0,  mirror: 0, aniso: 4,  sky: 384, density: 0.45 },
  medium: { pr: 1.25, post: true,  msaa: 2, shadow: 2048, sr: 60, tree: 80,  people: 26, tuft: 38, mirror: 1, aniso: 8,  sky: 512, density: 0.75 },
  high:   { pr: 1.5,  post: true,  msaa: 4, shadow: 3072, sr: 80, tree: 130, people: 42, tuft: 60, mirror: 1, aniso: 16, sky: 768, density: 1 },
  ultra:  { pr: 2.0,  post: true,  msaa: 4, shadow: 4096, sr: 95, tree: 190, people: 65, tuft: 85, mirror: 1, aniso: 16, sky: 1024, density: 1 }
};
const LEVEL_NAMES = ['low', 'medium', 'high', 'ultra'];
const isTouch = matchMedia('(pointer: coarse)').matches;
const Store = {
  get(k, d) { try { const v = localStorage.getItem('f1poly2027_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('f1poly2027_' + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem('f1poly2027_' + k); } catch (e) {} }
};
let gfxChoice = Store.get('gfx', 'auto');
if (gfxChoice !== 'auto' && !LEVELS[gfxChoice]) gfxChoice = 'auto';
// first guess for automatic graphics, from the name of the graphics chip; it then adapts to the real frame rate
const firstLevel = (function () { let n = ''; try { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'); n = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); const l = g.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); } catch (e) {} if (isTouch) return /Apple|Adreno \(TM\) [78]|Immortalis|Xclipse/i.test(n) ? 'medium' : 'low'; return /RTX|GTX|Radeon RX|Apple M|Arc/i.test(n) ? 'high' : 'medium'; })();
let levelName = gfxChoice === 'auto' ? Store.get('autoLevel', firstLevel) : gfxChoice;
if (!LEVELS[levelName]) levelName = 'medium';
let Q = LEVELS[levelName];

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.info.autoReset = false;
document.body.prepend(renderer.domElement);

// ---------- haze: distance fog that thins with height and glows towards the sun ----------
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogV;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogV = mvPosition.xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying vec3 vFogV;\n#ifdef FOG_EXP2\n uniform float fogDensity;\n#else\n uniform float fogNear; uniform float fogFar;\n#endif\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fogD = length( vFogV );
  vec3 fogDir = vFogV / max( fogD, 0.001 );
  float fogUp = dot( fogDir, ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) * fogD;
  float fogH = clamp( fogUp / 260.0, -0.2, 1.0 );
  float fogFactor = 1.0 - exp( - fogDensity * fogD * ( 1.0 - 0.55 * fogH ) );
  vec3 fogC = fogColor;
  #if defined( RE_Direct ) && NUM_DIR_LIGHTS > 0
    fogC += directionalLights[ 0 ].color * 0.075 * pow( max( dot( fogDir, directionalLights[ 0 ].direction ), 0.0 ), 6.0 );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogC, fogFactor );
#endif`;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xbfd4e8, 0.0005);
const camera = new THREE.PerspectiveCamera(60, 1, 0.12, 9000);
const hemi = new THREE.HemisphereLight(0xffffff, 0x667755, 0.5);
const sun = new THREE.DirectionalLight(0xffffff, 4);
sun.castShadow = true;
sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.035;
scene.add(hemi, sun, sun.target);
const SUN = new THREE.Vector3(0.4, 0.8, 0.3).normalize();   // direction towards the sun
const uT = { value: 0 }, uCam = { value: new THREE.Vector3() }, uHype = { value: new THREE.Vector4() };

function setupShadow() {
  const c = sun.shadow.camera, r = Q.sr;
  c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 1; c.far = 700;
  c.updateProjectionMatrix();
  if (sun.shadow.mapSize.x !== Q.shadow) {
    sun.shadow.mapSize.set(Q.shadow, Q.shadow);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
}
// keep the shadow area in front of the camera and move it in whole texels so edges never shimmer
const _sR = new THREE.Vector3(), _sU = new THREE.Vector3(), _sC = new THREE.Vector3();
function placeSun(center) {
  _sR.set(0, 1, 0).cross(SUN).normalize(); _sU.crossVectors(SUN, _sR);
  const tx2 = 2 * Q.sr / Q.shadow, a = Math.round(center.dot(_sR) / tx2) * tx2, b = Math.round(center.dot(_sU) / tx2) * tx2, d = center.dot(SUN);
  _sC.set(0, 0, 0).addScaledVector(_sR, a).addScaledVector(_sU, b).addScaledVector(SUN, d);
  sun.target.position.copy(_sC); sun.position.copy(_sC).addScaledVector(SUN, 330);
}

// ---------- small maths helpers ----------
function rng(seed) { let s = seed >>> 0 || 1; return function () { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function hash2(x, y, s) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y); let u = x - xi, v = y - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return lerp(lerp(hash2(xi, yi, s), hash2(xi + 1, yi, s), u), lerp(hash2(xi, yi + 1, s), hash2(xi + 1, yi + 1, s), u), v);
}
function fbm2(x, y, o, s) { let a = 0.5, r = 0, n = 0; for (let i = 0; i < o; i++) { r += a * vnoise(x, y, s + i); n += a; x *= 2.03; y *= 2.03; a *= 0.5; } return r / n; }
// value noise that repeats every `per` cells, written into a Float32Array of n x n
function tileNoise(n, per, oct, seed) {
  const out = new Float32Array(n * n); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const p = per << o, g = new Float32Array(p * p), r = rng(seed + o * 77); for (let i = 0; i < p * p; i++) g[i] = r();
    for (let y = 0; y < n; y++) {
      const fy = y / n * p, y0 = fy | 0, y1 = (y0 + 1) % p; let v = fy - y0; v = v * v * (3 - 2 * v);
      for (let x = 0; x < n; x++) {
        const fx = x / n * p, x0 = fx | 0, x1 = (x0 + 1) % p; let u = fx - x0; u = u * u * (3 - 2 * u);
        out[y * n + x] += amp * lerp(lerp(g[y0 * p + x0], g[y0 * p + x1], u), lerp(g[y1 * p + x0], g[y1 * p + x1], u), v);
      }
    }
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < n * n; i++) out[i] /= tot;
  return out;
}
function dataTex(n, m, arr, srgb) {
  const t = new THREE.DataTexture(arr, n, m, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = Q.aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
function canvasTex(w, h, draw, opt) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Q.aniso;
  if (!opt || opt.repeat !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function normalFrom(h, n, k) {
  const o = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n]) * k, dy = (h[(y + 1) % n * n + x] - h[(y + n - 1) % n * n + x]) * k;
    const l = 1 / Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    o[i] = 127.5 - dx * l * 127.5; o[i + 1] = 127.5 - dy * l * 127.5; o[i + 2] = 127.5 + l * 127.5; o[i + 3] = clamp(h[y * n + x], 0, 1) * 255;
  }
  return o;
}

// ---------- surface textures (made once) ----------
const TEX = {};
function stones(n, count, rMin, rMax, seed) {   // packed pebbles: height field and a random shade per stone
  const h = new Float32Array(n * n), id = new Float32Array(n * n), r = rng(seed);
  for (let k = 0; k < count; k++) {
    const cx = r() * n, cy = r() * n, R = rMin + Math.pow(r(), 2.2) * (rMax - rMin), sq = 0.65 + r() * 0.5, a = r() * 3.14, ca = Math.cos(a), sa = Math.sin(a), sh = r(), z = 0.35 + r() * 0.65, q = Math.ceil(R / 0.65);
    for (let y = -q; y <= q; y++) for (let x = -q; x <= q; x++) {
      const u = (x * ca + y * sa) / R, v = (-x * sa + y * ca) / (R * sq), d = u * u + v * v; if (d >= 1) continue;
      const i = ((Math.floor(cy) + y + n) % n) * n + (Math.floor(cx) + x + n) % n, H = z * Math.pow(1 - d, 0.42);
      if (H > h[i]) { h[i] = H; id[i] = sh; }
    }
  }
  return { h, id };
}
function makeTextures() {
  const n = 512;
  // shared noise: R clouds, G fine grain, B streaks, A cells
  {
    const m = 256, a = tileNoise(m, 4, 6, 5), b = tileNoise(m, 32, 3, 9), c = tileNoise(m, 8, 5, 21), d = tileNoise(m, 16, 2, 33), o = new Uint8Array(m * m * 4);
    const str = v => clamp((v - 0.5) * 1.9 + 0.5, 0, 1) * 255;
    for (let i = 0; i < m * m; i++) { o[i * 4] = str(a[i]); o[i * 4 + 1] = str(b[i]); o[i * 4 + 2] = str(c[i]); o[i * 4 + 3] = str(d[i]); }
    TEX.noise = dataTex(m, m, o);
  }
  // asphalt: aggregate set in bitumen, 1.6 m tile
  {
    const s = stones(n, 30000, 1.2, 4.6, 3), f = tileNoise(n, 8, 5, 8), o = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) {
      const st = s.h[i] > 0.28 ? smooth(0.28, 0.6, s.h[i]) : 0, warm = (s.id[i] * 7.3 % 1 - 0.5) * 10;
      const v = 80 + (f[i] - 0.5) * 30 + st * (s.id[i] * 40 - 9);
      o[i * 4] = clamp(v + warm * st, 0, 255); o[i * 4 + 1] = clamp(v, 0, 255); o[i * 4 + 2] = clamp(v + 2 - warm * st, 0, 255); o[i * 4 + 3] = 255;
    }
    TEX.asphalt = dataTex(n, n, o, true); TEX.asphaltN = dataTex(n, n, normalFrom(s.h, n, 1.5));
  }
  // gravel, 1.5 m tile
  {
    const s = stones(n, 5200, 5, 15, 11), o = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) {
      const v = (0.42 + 0.58 * s.h[i]) * (0.72 + s.id[i] * 0.42), t = s.id[i] * 5.7 % 1;
      o[i * 4] = clamp(214 * v + t * 12, 0, 255); o[i * 4 + 1] = clamp(196 * v + t * 8, 0, 255); o[i * 4 + 2] = clamp(166 * v + t * 20, 0, 255); o[i * 4 + 3] = 255;
    }
    TEX.gravel = dataTex(n, n, o, true); TEX.gravelN = dataTex(n, n, normalFrom(s.h, n, 3));
  }
  // grass seen from above: thousands of blades, 2 m tile
  TEX.grass = canvasTex(1024, 1024, function (g, w, h) {
    const r = rng(4); g.fillStyle = '#39481f'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
    for (let k = 0; k < 15000; k++) {
      const x = r() * w, y = r() * h, a = r() * 6.28, l = 8 + r() * 20, hue = 72 + r() * 28, li = 16 + r() * 24 * (0.4 + k / 15000), dry = r() < 0.07;
      g.strokeStyle = dry ? `hsl(48,38%,${li + 16}%)` : `hsl(${hue},${34 + r() * 20}%,${li}%)`; g.lineWidth = 1.1 + r() * 1.5;
      for (const ox of [0, x < 32 ? w : x > w - 32 ? -w : null]) { if (ox === null) continue; for (const oy of [0, y < 32 ? h : y > h - 32 ? -h : null]) { if (oy === null) continue;
        g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a) * l * 0.5 + 2, y + oy + Math.sin(a) * l * 0.5, x + ox + Math.cos(a + 0.4) * l, y + oy + Math.sin(a + 0.4) * l); g.stroke(); } }
    }
  });
  // concrete
  {
    const a = tileNoise(n, 6, 6, 14), b = tileNoise(n, 64, 2, 15), o = new Uint8Array(n * n * 4), r = rng(2), h = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) { const pit = r() < 0.0015 ? 45 : 0, v = 178 + (a[i] - 0.5) * 70 + (b[i] - 0.5) * 22 - pit; h[i] = a[i] * 0.5 + b[i] * 0.5 - pit * 0.01; o[i * 4] = v; o[i * 4 + 1] = v * 0.985; o[i * 4 + 2] = v * 0.95; o[i * 4 + 3] = 255; }
    TEX.concrete = dataTex(n, n, o, true); TEX.concreteN = dataTex(n, n, normalFrom(h, n, 2));
  }
  // sand / dry soil
  {
    const a = tileNoise(n, 6, 6, 44), s = stones(n, 900, 2, 6, 45), o = new Uint8Array(n * n * 4), h = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, rip = 0.5 + 0.5 * Math.sin((y + a[i] * 90) / n * 6.283 * 14); const v = 0.78 + (a[i] - 0.5) * 0.35 + rip * 0.07 - (s.h[i] > 0 ? 0.12 : 0); h[i] = a[i] * 0.6 + rip * 0.12 + s.h[i] * 0.2; o[i * 4] = clamp(232 * v, 0, 255); o[i * 4 + 1] = clamp(204 * v, 0, 255); o[i * 4 + 2] = clamp(160 * v, 0, 255); o[i * 4 + 3] = 255; }
    TEX.sand = dataTex(n, n, o, true); TEX.sandN = dataTex(n, n, normalFrom(h, n, 3));
  }
  // steel mesh catch fence (transparent)
  TEX.fence = canvasTex(256, 256, function (g, w, h) {
    g.clearRect(0, 0, w, h); g.strokeStyle = '#b9c0c6'; g.lineWidth = 3.4;
    for (let k = -8; k <= 16; k++) { g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32 + 256, 256); g.stroke(); g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32 - 256, 256); g.stroke(); }
  });
  // one blade clump for the 3D verge grass
  TEX.tuft = canvasTex(256, 128, function (g, w, h) {
    const r = rng(6); g.clearRect(0, 0, w, h);
    for (let k = 0; k < 120; k++) {
      const x = 14 + r() * (w - 28), l = 40 + r() * 80, b = (r() - 0.5) * 46, li = 22 + r() * 26;
      g.fillStyle = `hsl(${70 + r() * 26},${36 + r() * 22}%,${li}%)`; g.beginPath(); g.moveTo(x - 2.8, h); g.quadraticCurveTo(x - 2 + b * 0.3, h - l * 0.6, x + b, h - l); g.quadraticCurveTo(x + 2.2 + b * 0.3, h - l * 0.55, x + 2.8, h); g.fill();
    }
  }, { repeat: false });
  makeLeafTextures();
  makeAdverts();
}
// foliage: clusters of real leaf shapes with alpha
function makeLeafTextures() {
  const leaf = (g, x, y, a, l, w, c) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -w, l, 0); g.quadraticCurveTo(l * 0.45, w, 0, 0); g.fill(); g.restore(); };
  TEX.leafBroad = canvasTex(256, 256, function (g, w, h) {
    const r = rng(12); g.clearRect(0, 0, w, h);
    for (let b = 0; b < 9; b++) { const a = b / 9 * 6.28 + r(); g.strokeStyle = '#4a3b28'; g.lineWidth = 2; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92); g.stroke(); }
    for (let k = 0; k < 430; k++) { const a = r() * 6.28, d = Math.pow(r(), 0.6) * 104, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d; leaf(g, x, y, a + (r() - 0.5) * 2, 13 + r() * 9, 4 + r() * 3, `hsl(${74 + r() * 30},${34 + r() * 20}%,${17 + r() * 24 * (0.35 + k / 430)}%)`); }
  }, { repeat: false });
  TEX.leafConifer = canvasTex(256, 256, function (g, w, h) {
    const r = rng(13); g.clearRect(0, 0, w, h);
    const twig = (x, y, a, l) => { g.strokeStyle = '#4b3a2a'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      for (let k = 0; k < l * 1.5; k++) { const t = k / (l * 1.5), s = k % 2 ? 1 : -1; g.strokeStyle = `hsl(${105 + r() * 30},${26 + r() * 16}%,${13 + r() * 19}%)`; g.lineWidth = 1.8; g.beginPath(); const X = x + Math.cos(a) * l * t, Y = y + Math.sin(a) * l * t, A = a + s * (0.75 + r() * 0.3), L = 14 * (1 - t * 0.5); g.moveTo(X, Y); g.lineTo(X + Math.cos(A) * L, Y + Math.sin(A) * L); g.stroke(); } };
    twig(6, 128, 0, 240); for (let k = 0; k < 11; k++) { const t = 0.06 + k / 12; twig(6 + 240 * t, 128, (k % 2 ? 1 : -1) * 0.62, 112 * (1 - t * 0.72)); }
  }, { repeat: false });
  TEX.leafPalm = canvasTex(256, 128, function (g, w, h) {
    const r = rng(14); g.clearRect(0, 0, w, h); g.strokeStyle = '#8a8a4a'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 64); g.lineTo(252, 64); g.stroke();
    for (let k = 0; k < 92; k++) { const t = k / 92, x = 6 + t * 244, l = 60 * Math.sin(Math.PI * (0.12 + t * 0.82)) + 8; for (const s of [1, -1]) leaf(g, x, 64, s * (1.12 - t * 0.55 + r() * 0.1), l, 2.8, `hsl(${76 + r() * 24},${36 + r() * 16}%,${20 + r() * 20}%)`); }
  }, { repeat: false });
}
// invented sponsors, used on boards, bridges and cars
const BRANDS = [['VOLTERRA', '#0b1d3a', '#ffd23f'], ['APEX OIL', '#e8281e', '#ffffff'], ['ORBITEL', '#ffffff', '#1246c8'], ['NOVA FUEL', '#00754a', '#ffffff'], ['GRIDLINE', '#111317', '#f3f5f7'], ['TURBOCOLA', '#c4122f', '#ffffff'], ['KESTREL AIR', '#0f7ac7', '#ffffff'], ['MERIDIAN', '#f4f1e8', '#1b1f24'],
                ['POLYGON', '#1c66ff', '#ffffff'], ['HALCYON', '#5b2bbf', '#ffffff'], ['ZENITH TYRES', '#ffcf00', '#111111'], ['SPARKWAVE', '#0c0f14', '#38e1ff'], ['LUMEN', '#ffffff', '#ff5a1f'], ['PITLANE', '#ff7a00', '#111111'], ['NORDIC ICE', '#d8eefc', '#0b3a66'], ['REDLINE', '#111111', '#ff2d2d']];
function drawBrand(g, b, x, y, w, h) {
  g.fillStyle = b[1]; g.fillRect(x, y, w, h); g.fillStyle = b[2]; const s = h * 0.52; g.font = `italic 900 ${s}px Inter, "Arial Black", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const tw = Math.min(g.measureText(b[0]).width, w * 0.8), k = BRANDS.indexOf(b) % 4, ix = x + w / 2 - tw / 2 - s * 0.35;
  g.beginPath();
  if (k === 0) { g.moveTo(ix - s * 0.4, y + h / 2 + s * 0.36); g.lineTo(ix, y + h / 2 - s * 0.36); g.lineTo(ix + s * 0.2, y + h / 2 + s * 0.36); }
  else if (k === 1) g.arc(ix - s * 0.1, y + h / 2, s * 0.32, 0, 7);
  else if (k === 2) { g.rect(ix - s * 0.4, y + h / 2 - s * 0.3, s * 0.18, s * 0.6); g.rect(ix - s * 0.12, y + h / 2 - s * 0.3, s * 0.18, s * 0.6); }
  else { g.moveTo(ix - s * 0.45, y + h / 2); g.lineTo(ix - s * 0.12, y + h / 2 - s * 0.36); g.lineTo(ix + s * 0.2, y + h / 2); g.lineTo(ix - s * 0.12, y + h / 2 + s * 0.36); }
  g.fill(); g.fillText(b[0], x + w / 2 + s * 0.25, y + h / 2 + s * 0.05, w * 0.8);
}
function makeAdverts() {
  TEX.ads = canvasTex(1024, 2048, function (g, w, h) { BRANDS.forEach((b, k) => drawBrand(g, b, 0, k * 128, w, 128)); }, { repeat: false });
}

// ---------- sky: volumetric clouds ray-marched once into a cube map ----------
const TODS = {
  day:    { el: 50, az: 150, top: [0.045, 0.16, 0.50], hor: [0.44, 0.63, 0.86], sun: [1.0, 0.95, 0.86], I: 4.5, amb: 1.25, cover: 0.42, fog: [0.42, 0.56, 0.74], fogD: 0.00022, exp: 1.0 },
  golden: { el: 19, az: 235, top: [0.05, 0.15, 0.42], hor: [0.98, 0.72, 0.48], sun: [1.0, 0.76, 0.47], I: 6.0, amb: 1.4, cover: 0.34, fog: [0.72, 0.58, 0.45], fogD: 0.00025, exp: 1.12 },
  hazy:   { el: 40, az: 120, top: [0.12, 0.24, 0.48], hor: [0.66, 0.74, 0.82], sun: [1.0, 0.93, 0.83], I: 3.6, amb: 1.2, cover: 0.56, fog: [0.56, 0.64, 0.72], fogD: 0.00046, exp: 1.0 },
  dusk:   { el: 7, az: 262, top: [0.035, 0.07, 0.22], hor: [0.95, 0.42, 0.20], sun: [1.0, 0.52, 0.27], I: 3.4, amb: 1.7, cover: 0.34, fog: [0.42, 0.26, 0.26], fogD: 0.00026, exp: 1.3, lights: 0.75 },
  night:  { el: 62, az: 100, top: [0.0025, 0.0045, 0.013], hor: [0.030, 0.032, 0.055], sun: [0.92, 0.96, 1.0], I: 3.7, amb: 0.42, cover: 0.24, fog: [0.022, 0.024, 0.038], fogD: 0.00030, exp: 1.2, lights: 1, night: true }
};
TODS.morning = { el: 17, az: 88, top: [0.07, 0.19, 0.48], hor: [0.86, 0.72, 0.62], sun: [1.0, 0.84, 0.66], I: 4.6, amb: 1.4, cover: 0.38, fog: [0.66, 0.62, 0.60], fogD: 0.00040, exp: 1.08 };
let TOD = TODS.day;
// weather: grip, how wet the track is, and how it changes the light
const WXDEF = {
  clear:  { grip: 1, wet: 0 },
  cloudy: { grip: 1, wet: 0, cover: 0.80, sun: 0.55, amb: 1.25, grey: 0.35, dark: 0.92, skyK: 0.80, fogD: 1.6, haze: 0.0 },
  fog:    { grip: 1, wet: 0, cover: 0.80, sun: 0.30, amb: 1.45, grey: 0.75, dark: 0.95, skyK: 0.45, fogAdd: 0.0062, haze: 1.0, hazeK: 1.1, fog: 1 },
  rain:   { grip: 0.84, wet: 0.8, cover: 1.02, sun: 0.20, amb: 1.40, grey: 0.80, dark: 0.66, skyK: 0.42, fogAdd: 0.0011, haze: 0.9, hazeK: 4.0 },
  storm:  { grip: 0.72, wet: 1, cover: 1.12, sun: 0.10, amb: 1.25, grey: 0.85, dark: 0.42, skyK: 0.24, fogAdd: 0.0024, haze: 1.0, hazeK: 3.0, storm: 1 }
};
let WX = WXDEF.clear; const uWet = { value: 0 };
function mixWeather(t, w) {
  const o = Object.assign({ skyK: 1, haze: 0, hazeK: 4 }, t); if (w.sun === undefined) return o; const g = (c, k, d) => { const l = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15; return c.map((v, i) => lerp(v, l * [0.97, 1.0, 1.05][i], k) * d); };
  const d = t.night ? Math.max(0.8, w.dark) : w.dark; o.cover = Math.max(t.cover, w.cover); o.I = t.I * (t.night ? 0.72 + 0.28 * w.sun : w.sun); o.amb = t.amb * w.amb; o.hor = g(t.hor, w.grey, d); o.top = g(t.top, w.grey, d).map((v, i) => lerp(v, o.hor[i], t.night ? 0.2 : 0.45)); o.sun = g(t.sun, w.grey * 0.7, 1); o.skyK = w.skyK; o.haze = w.haze; o.hazeK = w.hazeK || 4;
  o.fog = t.night ? g(t.fog, 0.4, w.fogAdd ? 2.6 : 1.2) : o.hor.map(v => v * 0.92); o.fogD = t.fogD * (w.fogD || 1) + (w.fogAdd || 0) * (t.night ? 0.7 : 1); if (w.dark < 0.8 && !t.night) o.exp = t.exp * 1.22; return o;
}
const skyCube = { rt: null, env: null };
const VOL = (function () {   // 48^3 tiling noise: R soft billows, G cauliflower detail
  let t = null;
  return function () {
    if (t) return t;
    const n = 48, d = new Uint8Array(n * n * n * 2), r = rng(99);
    const cells = (c, seed) => { const q = rng(seed), P = new Float32Array(c * c * c * 3); for (let i = 0; i < P.length; i++) P[i] = q(); return P; };
    const w1 = cells(4, 1), w2 = cells(8, 2), w3 = cells(12, 3);
    const wor = (P, c, x, y, z) => { x *= c; y *= c; z *= c; const xi = x | 0, yi = y | 0, zi = z | 0; let m = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let e = -1; e < 2; e++) { const i = (((zi + e + c) % c) * c * c + ((yi + b + c) % c) * c + (xi + a + c) % c) * 3, dx = xi + a + P[i] - x, dy = yi + b + P[i + 1] - y, dz = zi + e + P[i + 2] - z, q = dx * dx + dy * dy + dz * dz; if (q < m) m = q; } return 1 - Math.min(1, Math.sqrt(m)); };
    const g = [4, 8, 16].map((p, k) => { const a = new Float32Array(p * p * p), q = rng(50 + k); for (let i = 0; i < a.length; i++) a[i] = q(); return a; });
    const val = (a, p, x, y, z) => { x *= p; y *= p; z *= p; const xi = x | 0, yi = y | 0, zi = z | 0; let u = x - xi, v = y - yi, w = z - zi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w); const f = (i, j, k) => a[((zi + k) % p) * p * p + ((yi + j) % p) * p + (xi + i) % p]; return lerp(lerp(lerp(f(0, 0, 0), f(1, 0, 0), u), lerp(f(0, 1, 0), f(1, 1, 0), u), v), lerp(lerp(f(0, 0, 1), f(1, 0, 1), u), lerp(f(0, 1, 1), f(1, 1, 1), u), v), w); };
    let i = 0;
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const X = x / n, Y = y / n, Z = z / n, W1 = wor(w1, 4, X, Y, Z), W2 = wor(w2, 8, X, Y, Z), W3 = wor(w3, 12, X, Y, Z), V = val(g[0], 4, X, Y, Z) * 0.55 + val(g[1], 8, X, Y, Z) * 0.3 + val(g[2], 16, X, Y, Z) * 0.15;
      d[i++] = clamp(V * 0.55 + W1 * 0.55, 0, 1) * 255; d[i++] = clamp(W2 * 0.6 + W3 * 0.45, 0, 1) * 255;
    }
    t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
    return t;
  };
})();
const SKY_FS = `precision highp float; precision highp sampler3D;
uniform sampler3D uVol; uniform vec3 uTop, uHor, uSun, uSunC, uGround; uniform float uCover, uNight, uSeed; varying vec3 vD;
float dens(vec3 p, bool fine){
  float h = (p.y - 1500.0) / 1900.0; if (h < 0.0 || h > 1.0) return 0.0;
  vec3 q = p + vec3(uSeed * 3100.0, 0.0, uSeed * 1700.0);
  float big = texture(uVol, q / 31000.0).r, b = texture(uVol, q / 9000.0).r * 0.62 + texture(uVol, q / 3900.0).g * 0.38;
  float shape = smoothstep(0.0, 0.10, h) * smoothstep(1.0, 0.25, h);
  float d = b * (0.72 + 0.5 * big) * shape - (0.70 - uCover * 0.5);
  if (d <= 0.0) return 0.0;
  if (fine) d -= (1.0 - texture(uVol, q / 1300.0).g) * 0.13 * (1.0 - h * 0.4);
  return clamp(d * 7.0, 0.0, 1.0);
}
float hg(float c, float g){ return (1.0 - g*g) / pow(1.0 + g*g - 2.0*g*c, 1.5) * 0.25; }
vec3 base(vec3 d){
  float h = max(d.y, 0.0), c = max(dot(d, uSun), 0.0);
  vec3 col = mix(uHor, uTop, 1.0 - exp(-h * 4.2));
  col = mix(col, uHor * 1.12, exp(-h * 16.0) * 0.75);
  float low = 1.0 - smoothstep(0.0, 0.45, uSun.y);
  if (uNight < 0.5) {
    col += uSunC * (pow(c, 5.0) * 0.10 + pow(c, 40.0) * 0.32 + pow(c, 350.0) * 0.9);
    col += uSunC * low * 0.35 * pow(c, 2.5) * exp(-h * 7.0);
    float away = 1.0 - smoothstep(-0.6, 0.7, dot(normalize(d.xz + 1e-4), normalize(uSun.xz + 1e-4)));
    col = mix(col, uTop * 2.2 + uHor * 0.16, low * away * 0.55 * exp(-h * 3.0));
  } else col += vec3(0.10, 0.055, 0.025) * exp(-h * 9.0);
  return col;
}
void main(){
  vec3 d = normalize(vD), col = base(d);
  if (d.y < 0.0) col = mix(base(vec3(d.x, 0.0, d.z)), uGround, smoothstep(0.0, -0.10, d.y));
  if (d.y > 0.0) {   // thin high cloud
    vec2 u = d.xz / (d.y + 0.16);
    float c = texture(uVol, vec3(u * vec2(0.10, 0.28) + uSeed, 0.3)).r * 0.6 + texture(uVol, vec3(u * vec2(0.31, 0.9), 0.7)).r * 0.4;
    float a = smoothstep(0.52, 0.86, c) * smoothstep(0.0, 0.22, d.y) * 0.42;
    col = mix(col, uSunC * (uNight > 0.5 ? 0.012 : 0.95) + uTop * 0.5, a * (uNight > 0.5 ? 0.35 : 1.0));
  }
  if (d.y > 0.015) {
    float t0 = 1500.0 / d.y, t1 = min(3400.0 / d.y, t0 + 16000.0), dt = (t1 - t0) / 44.0;
    float T = 1.0, ph = mix(hg(dot(d, uSun), 0.62), hg(dot(d, uSun), -0.2), 0.45); vec3 L = vec3(0.0);
    float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453), wt = 0.0;
    for (int i = 0; i < 44; i++) {
      float t = t0 + (float(i) + 0.2 + 0.6 * j) * dt; vec3 p = d * t; float n = dens(p, true);
      if (n > 0.01) {
        float s = 0.0; for (int k = 1; k <= 5; k++) s += dens(p + uSun * (float(k * k) * 34.0), k < 3) * float(2 * k - 1) * 34.0;
        float lit = exp(-s * 0.0085) * 0.78 + exp(-s * 0.0018) * 0.22, powd = 1.0 - exp(-n * 5.0), hh = (p.y - 1500.0) / 1900.0;
        vec3 amb = mix(uHor, uTop, 0.42) * (0.55 + 0.75 * hh);
        vec3 c = uNight > 0.5 ? vec3(0.030, 0.026, 0.028) * (1.4 - hh) : uSunC * lit * (0.62 + 5.2 * ph) * mix(powd, 1.0, 0.45) * 1.25 + amb * 0.62;
        float a = 1.0 - exp(-n * dt * 0.0085); L += T * a * c; wt += T * a * t; T *= 1.0 - a; if (T < 0.02) break;
      }
    }
    float A = 1.0 - T; if (A > 0.001) { float far = 1.0 - exp(-(wt / A) * 0.000035); col = mix(col * T + L, col, far * smoothstep(0.0, 1.0, A) * 0.9) ; }
  }
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}`;
const skyBox = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({
  uniforms: { uC: { value: null }, uSun: { value: SUN }, uSunC: { value: new THREE.Vector3() }, uNight: { value: 0 }, uFogC: { value: new THREE.Vector3() }, uHaze: { value: new THREE.Vector2(0, 4) }, uT }, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); }',
  fragmentShader: `uniform samplerCube uC; uniform vec3 uSun, uSunC, uFogC; uniform vec2 uHaze; uniform float uNight, uT; varying vec3 vD;
    float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    void main(){ vec3 d = normalize(vD); vec4 c = textureCube(uC, vec3(-d.x, d.yz)); vec3 o = c.rgb;
      float s = dot(d, uSun);
      if (uNight < 0.5) o += uSunC * smoothstep(0.99985, 0.99993, s) * 30.0 * smoothstep(2.2, 0.8, dot(c.rgb, vec3(0.33)));
      else if (d.y > 0.0 && uHaze.x < 0.5) { vec3 g = floor(d * 210.0); float r = h(g); vec3 f = fract(d * 210.0) - 0.5; o += step(0.9965, r) * smoothstep(0.32, 0.0, length(f)) * (0.35 + 0.65 * fract(r * 913.0)) * (0.75 + 0.25 * sin(uT * 3.0 + r * 9000.0)) * smoothstep(0.03, 0.3, d.y) * vec3(0.8, 0.88, 1.0);
        vec3 mo = normalize(vec3(-0.45, 0.42, -0.6)); float m = dot(d, mo); o += vec3(1.0, 0.96, 0.86) * smoothstep(0.99982, 0.99988, m) * 1.6 + vec3(0.10, 0.12, 0.16) * pow(max(m, 0.0), 420.0); }
      o = mix(o, uFogC, uHaze.x * exp(-max(d.y, 0.0) * uHaze.y));
      gl_FragColor = vec4(o, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
skyBox.frustumCulled = false; skyBox.renderOrder = -100; scene.add(skyBox);
const pmrem = new THREE.PMREMGenerator(renderer);
const skyGen = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: SKY_FS,
  uniforms: { uVol: { value: null }, uTop: { value: new THREE.Vector3() }, uHor: { value: new THREE.Vector3() }, uSun: { value: SUN }, uSunC: { value: new THREE.Vector3() }, uGround: { value: new THREE.Vector3() }, uCover: { value: 0.5 }, uNight: { value: 0 }, uSeed: { value: 0 } } }));
function makeSky(todName, seed, ground) {
  TOD = mixWeather(TODS[todName], WX); uWet.value = WX.wet;
  const e = TOD.el * Math.PI / 180, a = TOD.az * Math.PI / 180; SUN.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
  const u = skyGen.material.uniforms; u.uVol.value = VOL(); u.uTop.value.fromArray(TOD.top); u.uHor.value.fromArray(TOD.hor); u.uSunC.value.fromArray(TOD.sun).multiplyScalar(TOD.skyK); u.uCover.value = TOD.cover; u.uNight.value = TOD.night ? 1 : 0; u.uSeed.value = seed;
  const gl = TOD.night ? 0.05 : 0.3 + 0.35 * Math.sin(e); u.uGround.value.set(ground.r * gl, ground.g * gl, ground.b * gl);
  if (skyCube.rt) skyCube.rt.dispose(); if (skyCube.env) skyCube.env.dispose();
  skyCube.rt = new THREE.WebGLCubeRenderTarget(Q.sky, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const s = new THREE.Scene(); s.add(skyGen); const cc = new THREE.CubeCamera(0.1, 50, skyCube.rt); cc.update(renderer, s);
  skyCube.env = pmrem.fromCubemap(skyCube.rt.texture); scene.environment = skyCube.env.texture;
  const k = skyBox.material.uniforms; k.uC.value = skyCube.rt.texture; k.uSunC.value.fromArray(TOD.sun).multiplyScalar(TOD.cover > 0.7 ? 0 : 1); k.uFogC.value.fromArray(TOD.fog); k.uHaze.value.set(TOD.haze, TOD.hazeK); k.uNight.value = TOD.night ? 1 : 0;
  sun.color.setRGB(...TOD.sun); sun.intensity = TOD.I;
  hemi.color.setRGB(TOD.hor[0] * 0.5 + TOD.top[0], TOD.hor[1] * 0.5 + TOD.top[1], TOD.hor[2] * 0.5 + TOD.top[2]); hemi.groundColor.copy(ground).multiplyScalar(0.35); hemi.intensity = TOD.night ? 2.2 : TOD.amb;
  if (TOD.night) { hemi.color.setRGB(0.42, 0.44, 0.50); hemi.groundColor.setRGB(0.20, 0.19, 0.18); }
  else if (TOD.lights) { hemi.color.r += 0.30; hemi.color.g += 0.32; hemi.color.b += 0.40; hemi.groundColor.setRGB(0.20, 0.18, 0.18); }
  scene.fog.color.setRGB(...TOD.fog); scene.fog.density = TOD.fogD; renderer.toneMappingExposure = TOD.exp;
}

// ---------- bloom and final image ----------
const Post = (function () {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
  const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const mat = (fs, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, toneMapped: false });
  const down = mat(`uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 vUv;
    vec3 s(vec2 o){ vec3 c = min(texture2D(t, vUv + o * px).rgb, vec3(24.0)); return first > 0.5 ? c / (1.0 + max(c.r, max(c.g, c.b)) * 0.25) : c; }
    void main(){ vec3 c = s(vec2(0.0)) * 0.25 + (s(vec2(1.0, 1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, -1.0))) * 0.125 + (s(vec2(2.0, 0.0)) + s(vec2(-2.0, 0.0)) + s(vec2(0.0, 2.0)) + s(vec2(0.0, -2.0))) * 0.0625;
      if (first > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.85, 1.9, l); } gl_FragColor = vec4(c, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
  const up = mat(`uniform sampler2D t; uniform vec2 px; varying vec2 vUv; void main(){ vec3 c = vec3(0.0);
    c += texture2D(t, vUv).rgb * 4.0; c += (texture2D(t, vUv + vec2(px.x, 0.0)).rgb + texture2D(t, vUv - vec2(px.x, 0.0)).rgb + texture2D(t, vUv + vec2(0.0, px.y)).rgb + texture2D(t, vUv - vec2(0.0, px.y)).rgb) * 2.0;
    c += texture2D(t, vUv + px).rgb + texture2D(t, vUv - px).rgb + texture2D(t, vUv + vec2(px.x, -px.y)).rgb + texture2D(t, vUv + vec2(-px.x, px.y)).rgb; gl_FragColor = vec4(c / 16.0, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
  up.blending = THREE.AdditiveBlending; up.transparent = true;
  const fin = mat(`uniform sampler2D t, b; uniform vec2 px; uniform float ex, time, speed, bl; varying vec2 vUv;
    vec3 aces(vec3 c){ c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c; vec3 a = c * (c + 0.0245786) - 0.000090537, d = c * (0.983729 * c + 0.4329510) + 0.238081; return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * (a / d), 0.0, 1.0); }
    void main(){ vec2 q = vUv - 0.5; float r2 = dot(q, q); vec3 c = texture2D(t, vUv).rgb;
      if (speed > 0.01) { vec2 v = q * smoothstep(0.10, 0.5, r2) * speed * 0.055; vec3 s = c; for (int i = 1; i < 6; i++) s += texture2D(t, vUv - v * float(i) / 5.0).rgb; c = s / 6.0; }
      vec3 n = (texture2D(t, vUv + vec2(px.x, 0.0)).rgb + texture2D(t, vUv - vec2(px.x, 0.0)).rgb + texture2D(t, vUv + vec2(0.0, px.y)).rgb + texture2D(t, vUv - vec2(0.0, px.y)).rgb) * 0.25;
      if (speed <= 0.01 || r2 < 0.10) c = max(c + clamp(c - n, -0.25, 0.25) * 0.32, 0.0);
      c += texture2D(b, vUv).rgb * bl; c *= ex * 1.18 * (1.0 - r2 * 0.42);
      c = aces(c); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, 1.1);
      c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 160.0; gl_FragColor = vec4(c, 1.0); }`,
    { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, ex: { value: 1 }, time: { value: 0 }, speed: { value: 0 }, bl: { value: 0.13 } });
  let main = null, mips = [], W = 0, H = 0;
  const draw = (m, rt) => { quad.material = m; renderer.setRenderTarget(rt); renderer.render(qs, qc); };
  function free() { if (main) main.dispose(); mips.forEach(m => m.dispose()); main = null; mips = []; }
  return {
    speed: 0,
    resize(w, h) {
      free(); W = w; H = h; if (!Q.post) return;
      main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: Q.msaa, depthBuffer: true });
      let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); mips.push(new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false })); }
    },
    render() {
      if (!Q.post || !main) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
      renderer.setRenderTarget(main); renderer.render(scene, camera);
      const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.autoClear = false;
      let src = main.texture, sw = W, sh2 = H;
      mips.forEach((m, i) => { down.uniforms.t.value = src; down.uniforms.px.value.set(1 / sw, 1 / sh2); down.uniforms.first.value = i ? 0 : 1; draw(down, m); src = m.texture; sw = m.width; sh2 = m.height; });
      for (let i = mips.length - 1; i > 0; i--) { up.uniforms.t.value = mips[i].texture; up.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height); draw(up, mips[i - 1]); }
      const u = fin.uniforms; u.t.value = main.texture; u.b.value = mips[0].texture; u.px.value.set(1 / W, 1 / H); u.ex.value = TOD.exp; u.time.value = (uT.value * 60) % 100; u.speed.value = this.speed; u.bl.value = TOD.lights ? 0.22 : 0.11;
      draw(fin, null); renderer.autoClear = true; renderer.shadowMap.autoUpdate = sh;
    }
  };
})();
// falling rain: streaks in a box that follows the camera, slanting with the car's speed
const Rain = (function () {
  const n = 5200, P = new Float32Array(n * 6), A = new Float32Array(n * 2), r = rng(77); for (let i = 0; i < n; i++) { const a = r(), b = r(), c = r(); P.set([a, b, c, a, b, c], i * 6); A[i * 2] = 0; A[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aE', new THREE.BufferAttribute(A, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uCam, uOf: { value: new THREE.Vector3() }, uV: { value: new THREE.Vector3() }, uC: { value: new THREE.Vector4() }, uNr: { value: 1 } }, vertexShader: `attribute float aE; uniform vec3 uCam, uOf, uV; uniform float uNr; varying float vA; void main(){ vec3 B = vec3(26.0, 14.0, 26.0); vec3 p = mod(position * B + uOf - uCam, B) - B * 0.5; float d = length(p); vA = smoothstep(uNr, uNr + 1.2, d) * smoothstep(13.0, 6.0, d) * (1.0 - aE * 0.8); p += uV * 0.020 * aE; gl_Position = projectionMatrix * viewMatrix * vec4(p + uCam, 1.0); }`,
    fragmentShader: 'uniform vec4 uC; varying float vA; void main(){ gl_FragColor = vec4(uC.rgb, uC.a * vA);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const o = new THREE.LineSegments(g, m); o.frustumCulled = false; o.renderOrder = 6; o.visible = false; scene.add(o); let lt = 0;
  return { update() { o.visible = !!WX.wet; if (!o.visible) return; const t = uT.value, dt = clamp(t - lt, 0, 0.05), u = m.uniforms; lt = t; const mv = state === 'drive' || state === 'results' ? 1 : 0, f = -11; u.uOf.value.y += f * dt; u.uOf.value.x += 1.6 * dt; for (const [k, b] of [['x', 26], ['y', 14]]) u.uOf.value[k] = ((u.uOf.value[k] % b) + b) % b; u.uV.value.set(1.6 - car.vx * mv * 0.45, f, -car.vz * mv * 0.45); const l = TOD.night ? 0.34 : TOD.lights ? 0.6 : 0.8; u.uC.value.set(l, l * 1.03, l * 1.08, WX.storm ? 0.42 : 0.28); u.uNr.value = camMode === 1 && state === 'drive' ? 1.7 : 0.5; g.setDrawRange(0, Math.round(n * 2 * (WX.storm ? 1 : 0.5) * (Q === LEVELS.low ? 0.5 : 1) / 2) * 2); } };
})();
let prScale = 1;
function resize() {
  const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, Q.pr) * prScale;
  renderer.setPixelRatio(pr); renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  Post.resize(Math.max(2, Math.floor(w * pr)), Math.max(2, Math.floor(h * pr)));
}
