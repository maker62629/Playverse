'use strict';
// Rendering: sky, terrain shaders, chunk meshes with cave culling, batched mobs/items, particles, held item.
const VQ = document.currentScript.src.split('?')[1] || '';
const canvas = $('#view');
const GFX = { ok: false, scale: 1 };
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); GFX.ok = renderer.capabilities.isWebGL2; } catch (e) { GFX.ok = false; }
if (!GFX.ok) { $('#nogl').hidden = false; throw new Error('WebGL2 is needed'); }
renderer.autoClear = false; renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(75, 1, 0.06, 900);
const vmScene = new THREE.Scene(), vmCam = new THREE.PerspectiveCamera(50, 1, 0.01, 10);

const texArr = (() => {
  const N = TILES.length, d = new Uint8Array(N * 1024);
  TILES.forEach((n, i) => { const s = PIX[n], o = i * 1024; let r = 0, g = 0, b = 0, k = 0; for (let p = 0; p < 1024; p += 4) if (s[p + 3] > 127) { r += s[p]; g += s[p + 1]; b += s[p + 2]; k++; }
    for (let p = 0; p < 1024; p += 4) { const a = s[p + 3] > 127; d[o + p] = a ? s[p] : r / k; d[o + p + 1] = a ? s[p + 1] : g / k; d[o + p + 2] = a ? s[p + 2] : b / k; d[o + p + 3] = a ? 255 : 0; } });
  const t = new THREE.DataTexture2DArray(d, 16, 16, N);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
})();

const U = {
  map: { value: texArr }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() },
  uHor: { value: new THREE.Color() }, uZen: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uFog: { value: new THREE.Vector2(60, 100) }, uUnder: { value: new THREE.Vector4(0, 0, 0, 0) },
  uHeld: { value: 0 }, uSway: { value: 1 }, uDark: { value: 0.03 }, uCam: { value: new THREE.Vector3() }
};
const COMMON = `precision highp float;
uniform float uTime,uHeld,uSway,uDark; uniform vec3 uSun,uSunCol,uAmb,uHor,uZen,uGlow,uCam; uniform vec2 uFog; uniform vec4 uUnder;
vec3 skyAt(vec3 d){ float h=clamp(d.y,0.,1.); vec3 c=mix(uHor,uZen,pow(h,.55)); float s=max(dot(d,uSun),0.); c+=uGlow*(pow(s,5.)*.55*(1.-h)+pow(s,90.)*.35); return mix(c,uUnder.rgb,uUnder.a); }
vec3 lightAt(float sky,float blk,vec3 n,vec3 wp){
  float hd=uHeld*max(0.,1.-distance(wp,uCam)/12.); blk=max(blk,hd);
  float s=sky*sky*(.35+.65*sky); vec3 l=uAmb*s+uSunCol*max(dot(n,uSun),0.)*smoothstep(.6,1.,sky);
  float b=blk*blk*(.4+.6*blk); l+=vec3(1.28,.86,.5)*b+vec3(0.,.02,.05)*b; return l+uDark;
}
float fogF(vec3 v){ return smoothstep(uFog.x,uFog.y,length(v)); }
`;
const matBase = { glslVersion: THREE.GLSL3, uniforms: U };
const TERR_V = COMMON + `
in vec4 position; in vec4 aA; in vec4 aB; uniform mat4 modelMatrix,viewMatrix,projectionMatrix;
out vec3 vUv; out vec3 vLit; out vec3 vTint; out vec4 vFog; out vec3 vW;
const vec3 N[7]=vec3[7](vec3(1,0,0),vec3(-1,0,0),vec3(0,1,0),vec3(0,-1,0),vec3(0,0,1),vec3(0,0,-1),vec3(0,.9,0));
const float SH[7]=float[7](.82,.82,1.,.6,.91,.91,.95);
void main(){
  int fl=int(aA.w+.5), n=fl&7; vec3 w=(modelMatrix*vec4(position.xyz/16.,1.)).xyz;
  if((fl&8)!=0){ float a=uTime*1.7+w.x*.8+w.z*.6+w.y*.4; w.x+=sin(a)*.055*uSway; w.z+=cos(a*.8+1.)*.045*uSway; }
  if((fl&64)!=0) w.y+=(sin(uTime*1.3+w.x*.9+w.z*.5)+sin(uTime*.9+w.z*1.1))*.03*uSway;
  vUv=vec3(aB.x/16.,1.-aB.y/16.,position.w); vW=w;
  float sh=SH[n]; vec3 l=lightAt(aA.x/255.,aA.y/255.,N[n],w)*sh;
  if((fl&32)!=0) l=max(l,vec3(1.12));
  vLit=l*(aA.z/255.);
  float t=aB.z/255.,m=aB.w/255.;
  vTint=(fl&16)!=0? mix(mix(vec3(1.0,1.0,1.02),vec3(1.62,1.12,.6),t),mix(vec3(.68,.9,.95),vec3(.74,1.05,.6),t),m):vec3(1.);
  vec3 d=w-uCam; vFog=vec4(skyAt(normalize(d)),fogF(d));
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
}`;
const TERR_F = c => `precision highp float; precision highp sampler2DArray; uniform sampler2DArray map; in vec3 vUv; in vec3 vLit; in vec3 vTint; in vec4 vFog; in vec3 vW; out vec4 o;
void main(){ vec4 c=texture(map,vUv); ${c ? 'if(c.a<.42) discard;' : ''} vec3 k=c.rgb*mix(vec3(1.),vTint,step(c.r,c.g))*vLit; o=vec4(mix(k,vFog.rgb,vFog.a),1.); }`;
const matSolid = new THREE.RawShaderMaterial(Object.assign({ vertexShader: TERR_V, fragmentShader: TERR_F(false) }, matBase));
const matCut = new THREE.RawShaderMaterial(Object.assign({ vertexShader: TERR_V, fragmentShader: TERR_F(true) }, matBase));
const matWater = new THREE.RawShaderMaterial(Object.assign({ vertexShader: TERR_V, transparent: true, depthWrite: false, side: THREE.DoubleSide, fragmentShader: COMMON + `
precision highp sampler2DArray; uniform sampler2DArray map; in vec3 vUv; in vec3 vLit; in vec3 vTint; in vec4 vFog; in vec3 vW; out vec4 o;
void main(){ vec3 c=texture(map,vec3(vUv.xy+vec2(uTime*.03,uTime*.02),vUv.z)).rgb; vec3 d=normalize(vW-uCam);
  vec3 n=normalize(vec3(sin(vW.x*1.7+uTime*1.1)*.06+sin(vW.z*2.9-uTime)*.04,1.,cos(vW.z*1.9+uTime*.9)*.06));
  float fr=pow(1.-clamp(abs(dot(d,n)),0.,1.),3.); vec3 r=reflect(d,n); r.y=abs(r.y); float lum=clamp(vLit.g,0.,1.);
  vec3 k=mix(c*vLit*.85,skyAt(r),fr*.7*lum); k+=uSunCol*pow(max(dot(r,uSun),0.),120.)*1.2*lum; o=vec4(mix(k,vFog.rgb,vFog.a),mix(.7,.96,max(fr,vFog.a))); }` }, matBase));

// one shared index buffer for every quad mesh
const QUADS = 16300, quadIndex = (() => { const a = new Uint16Array(QUADS * 6); for (let i = 0; i < QUADS; i++) { const v = i * 4, o = i * 6; a[o] = v; a[o + 1] = v + 1; a[o + 2] = v + 2; a[o + 3] = v; a[o + 4] = v + 2; a[o + 5] = v + 3; } return new THREE.BufferAttribute(a, 1); })();
const SPHERE = new THREE.Sphere(new THREE.Vector3(8, 8, 8), 14.5);
function secMesh(q, mat, order) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(q.p, 4)); g.setAttribute('aA', new THREE.BufferAttribute(q.a, 4)); g.setAttribute('aB', new THREE.BufferAttribute(q.b, 4));
  g.setIndex(quadIndex); g.setDrawRange(0, Math.min(q.n >> 2, QUADS) * 6); g.boundingSphere = SPHERE;
  const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.renderOrder = order; return m;
}
function freeMesh(m) { m.geometry.index = null; m.geometry.dispose(); }

// ---------------- world (page side) ----------------
let EPOCH = 0; const worker = new Worker('js/worker.js?' + VQ); let activeWorld = null;
worker.onmessage = e => { const m = e.data; if (activeWorld && m.e === EPOCH) activeWorld.receive(m); };
worker.onerror = e => console.error('worker', e.message);
class World {
  constructor(seed, ver, edits) {
    this.seed = seed >>> 0; this.ver = ver; this.gen = new Gen(this.seed, ver); this.chunks = new Map(); this.edits = edits || new Map(); this.meta = new Map(); this.growers = new Map(); this.enc = new Map(); this.explored = new Set(); this.mapPix = new Map();
    this.group = new THREE.Group(); scene.add(this.group); this.out = []; this.view = null; this.stamp = 0; this.cullKey = ''; this.idle = false; this._lc = null; this.meshCount = 0;
  }
  start(x, z, rd) {
    activeWorld = this; EPOCH++; this.view = [Math.floor(x) >> 4, Math.floor(z) >> 4, rd];
    worker.postMessage({ t: 'init', e: EPOCH, seed: this.seed, ver: this.ver, edits: [...this.edits].map(([k, m]) => [k, [...m]]), cx: this.view[0], cz: this.view[1], rd });
  }
  dispose() { if (activeWorld === this) activeWorld = null; worker.postMessage({ t: 'stop' }); for (const c of this.chunks.values()) this.dropMeshes(c); this.chunks.clear(); scene.remove(this.group); }
  receive(m) {
    if (m.t === 'chunk') {
      const c = { cx: m.cx, cz: m.cz, key: ckey(m.cx, m.cz), data: m.data, dirs: new Map(m.dirs), light: null, biome: m.biome, tint: m.tint, top: new Uint8Array(256), sec: [], meshed: false, nests: [], beams: [] };
      const e = this.edits.get(c.key); if (e) for (const [i, v] of e) { c.data[i] = v & 255; if (B[v & 255].oriented) c.dirs.set(i, v >> 8); else c.dirs.delete(i); }
      for (let k = 0; k < 256; k++) this.colTop(c, k);
      for (let i = 0; i < m.special.length; i += 2) if (m.special[i + 1] === NEST && c.data[m.special[i]] === NEST) c.nests.push(m.special[i]);
      for (let s = 0; s < SECTIONS; s++) c.sec.push({ o: null, c: null, w: null, conn: null, seen: 0 });
      this.chunks.set(c.key, c); this._lc = null; this.explored.add(c.key); this.mapPix.delete(c.key);
    } else if (m.t === 'mesh') {
      const c = this.chunks.get(ckey(m.cx, m.cz)); if (!c) return; if (m.light) c.light = m.light;
      for (const q of m.secs) {
        const s = c.sec[q.sy]; s.conn = q.conn;
        for (const [k, mat, ord] of [['o', matSolid, 0], ['c', matCut, 1], ['w', matWater, 4]]) {
          if (s[k]) { this.group.remove(s[k]); freeMesh(s[k]); s[k] = null; }
          if (q[k]) { const me = secMesh(q[k], mat, ord); me.position.set(c.cx * 16, q.sy * 16, c.cz * 16); me.updateMatrix(); me.matrixWorld.copy(me.matrix); me.matrixWorldNeedsUpdate = false; this.group.add(me); s[k] = me; }
        }
      }
      c.meshed = true; this.cullKey = ''; this.meshCount++;
    } else if (m.t === 'drop') { const c = this.chunks.get(ckey(m.cx, m.cz)); if (c) { this.dropMeshes(c); this.chunks.delete(c.key); this._lc = null; } }
    else if (m.t === 'idle') this.idle = true;
  }
  dropMeshes(c) { for (const s of c.sec) for (const k of ['o', 'c', 'w']) if (s[k]) { this.group.remove(s[k]); freeMesh(s[k]); s[k] = null; } }
  colTop(c, k) { let y = CH - 1; while (y > 0 && !OPAQUE[c.data[k + (y << 8)]]) y--; c.top[k] = y + 1; }
  chunkAt(x, z) { const cx = x >> 4, cz = z >> 4; let c = this._lc; if (c && c.cx === cx && c.cz === cz) return c; c = this.chunks.get(ckey(cx, cz)); if (c) this._lc = c; return c; }
  getBlock(x, y, z) { if (y < 0) return BEDROCK; if (y >= CH) return AIR; const c = this.chunkAt(x, z); return c ? c.data[(x & 15) + ((z & 15) << 4) + (y << 8)] : AIR; }
  getDir(x, y, z) { const c = this.chunkAt(x, z), d = c && c.dirs.get((x & 15) + ((z & 15) << 4) + (y << 8)); return d == null ? 4 : d; }
  isLoaded(x, z) { return !!this.chunkAt(x, z); }
  topAt(x, z) { const c = this.chunkAt(x, z); return c ? c.top[(x & 15) + ((z & 15) << 4)] : 0; }
  biomeAt(x, z) { const c = this.chunkAt(x, z); return c ? c.biome[(x & 15) + ((z & 15) << 4)] : 0; }
  lightAt(x, y, z) { if (y >= CH) return 0xF0; if (y < 0) return 0; const c = this.chunkAt(x, z); return c && c.light ? c.light[(x & 15) + ((z & 15) << 4) + (y << 8)] : 0xF0; }
  setBlock(x, y, z, id, dir = 0) {
    if (y < 1 || y >= CH - 1) return false; const c = this.chunkAt(x, z); if (!c) return false;
    const k = (x & 15) + ((z & 15) << 4), i = k + (y << 8); if (c.data[i] === id && (!B[id].oriented || c.dirs.get(i) === dir)) return false;
    const old = c.data[i]; c.data[i] = id; if (B[id].oriented) c.dirs.set(i, dir); else c.dirs.delete(i);
    let e = this.edits.get(c.key); if (!e) this.edits.set(c.key, e = new Map()); e.set(i, id | dir << 8); this.enc.delete(c.key);
    if (id === WATCHLIGHT || old === WATCHLIGHT) this.watchDirty = true; this.colTop(c, k); this.out.push([x, y, z, id, dir]); this.mapPix.delete(c.key); return true;
  }
  flush() { if (this.out.length) { worker.postMessage({ t: 'set', list: this.out }); this.out = []; } }
  follow(x, z, rd) { const cx = Math.floor(x) >> 4, cz = Math.floor(z) >> 4, v = this.view; if (v[0] !== cx || v[1] !== cz || v[2] !== rd) { this.view = [cx, cz, rd]; this.idle = false; worker.postMessage({ t: 'view', cx, cz, rd }); } }
  surfaceY(x, z) { for (let y = CH - 1; y > 0; y--) { const b = this.getBlock(x, y, z); if (SOLID[b] || B[b].liquid) return y + 1; } return CH; }
  // walk outward from the camera through open sections only, so sealed caves cost nothing
  cull(px, py, pz) {
    const cx = Math.floor(px) >> 4, cz = Math.floor(pz) >> 4, sy = clamp(Math.floor(py) >> 4, 0, SECTIONS - 1), key = cx + ',' + cz + ',' + sy; if (key === this.cullKey) return; this.cullKey = key;
    const st = ++this.stamp, q = [], c0 = this.chunks.get(ckey(cx, cz));
    if (!c0) { for (const c of this.chunks.values()) for (const s of c.sec) for (const k of ['o', 'c', 'w']) if (s[k]) s[k].visible = true; return; }
    c0.sec[sy].seen = st; q.push(c0, sy, -1, 0);
    for (let h = 0; h < q.length; h += 4) {
      const c = q[h], y = q[h + 1], from = q[h + 2], dirs = q[h + 3], conn = c.sec[y].conn;
      for (let f = 0; f < 6; f++) {
        if (dirs >> OPP[f] & 1) continue; if (from >= 0 && conn && !(conn[from] >> f & 1)) continue;
        let n = c, ny = y; if (f === 2) ny++; else if (f === 3) ny--; else n = this.chunks.get(ckey(c.cx + FACES[f].n[0], c.cz + FACES[f].n[2]));
        if (!n || ny < 0 || ny >= SECTIONS || n.sec[ny].seen === st) continue;
        n.sec[ny].seen = st; q.push(n, ny, OPP[f], dirs | 1 << f);
      }
    }
    for (const c of this.chunks.values()) for (const s of c.sec) { const v = s.seen === st; if (s.o) s.o.visible = v; if (s.c) s.c.visible = v; if (s.w) s.w.visible = v; }
  }
}

// ---------------- sky ----------------
const sky = new THREE.Group(); scene.add(sky);
const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 28, 18), new THREE.RawShaderMaterial(Object.assign({ side: THREE.BackSide, depthWrite: false, vertexShader: COMMON + 'in vec3 position; uniform mat4 modelViewMatrix,projectionMatrix; out vec3 vC; void main(){ vC=skyAt(normalize(position)); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'precision highp float; in vec3 vC; out vec4 o; void main(){ float d=fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)/255.; o=vec4(vC+d,1.); }' }, matBase)));
function drawTex(n, fn) { const c = document.createElement('canvas'); c.width = c.height = n; fn(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; return t; }
const sunTex = drawTex(32, g => { g.fillStyle = 'rgba(255,220,140,.28)'; g.fillRect(5, 5, 22, 22); g.fillStyle = '#ffe9a8'; g.fillRect(8, 8, 16, 16); g.fillStyle = '#fffbe6'; g.fillRect(10, 10, 12, 12); });
const moonTex = drawTex(32, g => { g.fillStyle = 'rgba(180,200,255,.16)'; g.fillRect(4, 4, 24, 24); g.fillStyle = '#e4e9f6'; g.fillRect(9, 9, 14, 14); g.fillStyle = '#bcc5dc'; [[11, 11, 3], [17, 13, 4], [12, 18, 3], [19, 19, 2]].forEach(([x, y, s]) => g.fillRect(x, y, s, s)); });
const skyMat = t => new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
const sunMesh = new THREE.Mesh(new THREE.PlaneGeometry(74, 74), skyMat(sunTex)), moonMesh = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), skyMat(moonTex));
const stars = (() => { const g = new THREE.BufferGeometry(), n = 700, p = new Float32Array(n * 3), c = new Float32Array(n * 3), r = mulberry32(7); for (let i = 0; i < n; i++) { const u = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - u * u), b = 0.45 + r() * 0.55, w = r(); p.set([s * Math.cos(a) * 380, u * 380, s * Math.sin(a) * 380], i * 3); c.set([b * (w < 0.3 ? 0.75 : 1), b * 0.92, b * (w > 0.7 ? 0.75 : 1)], i * 3); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return new THREE.Points(g, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); })();
[dome, stars, sunMesh, moonMesh].forEach((o, i) => { o.renderOrder = 2 + i * 0.1; o.frustumCulled = false; sky.add(o); }); // after the terrain, so hidden sky pixels are never shaded
stars.material.transparent = sunMesh.material.transparent = moonMesh.material.transparent = false; // keep them in the opaque pass, before water

const CLOUD = 48, CELL = 12, clouds = (() => {
  const n = new Noise(4242), on = (x, z) => { x = (x + CLOUD) % CLOUD; z = (z + CLOUD) % CLOUD; const a = x / CLOUD * 6.283, b = z / CLOUD * 6.283; return n.n3(Math.cos(a) * 1.5 + 3, Math.sin(a) * 1.5, Math.cos(b) * 1.5) + n.n3(Math.sin(b) * 1.5, Math.cos(a) * 1.5 + 9, Math.cos(b) * 1.5) * 0.8 + n.n3(Math.cos(a) * 4, Math.sin(a) * 4 + Math.sin(b) * 4, Math.cos(b) * 4) * 0.35 > 0.42; };
  const P = [], C = [], quad = (f, x, z) => { const q = f.c, s = [0.86, 0.86, 1, 0.74, 0.92, 0.92][FACES.indexOf(f)]; for (const k of [0, 1, 2, 0, 2, 3]) { P.push((x + q[k][0]) * CELL, q[k][1] * 5, (z + q[k][2]) * CELL); C.push(s); } };
  for (let z = 0; z < CLOUD; z++) for (let x = 0; x < CLOUD; x++) if (on(x, z)) { quad(FACES[2], x, z); quad(FACES[3], x, z); if (!on(x + 1, z)) quad(FACES[0], x, z); if (!on(x - 1, z)) quad(FACES[1], x, z); if (!on(x, z + 1)) quad(FACES[4], x, z); if (!on(x, z - 1)) quad(FACES[5], x, z); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(C), 1));
  const mat = new THREE.RawShaderMaterial(Object.assign({ transparent: true, vertexShader: COMMON + 'in vec3 position; in float aS; uniform mat4 modelMatrix,viewMatrix,projectionMatrix; out vec4 vC; void main(){ vec4 w=modelMatrix*vec4(position,1.); vec3 d=w.xyz-uCam; vec3 k=(uAmb*.8+uSunCol*.55+.03)*aS; float f=smoothstep(110.,300.,length(d.xz)); vC=vec4(mix(k,skyAt(normalize(d)),f*.6),.86*(1.-f)); gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'precision highp float; in vec4 vC; out vec4 o; void main(){ if(vC.a<.01) discard; o=vC; }' }, matBase));
  const G = new THREE.Group(); for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 5; G.add(m); } scene.add(G); return G;
})();
let cloudDrift = 0, dayLevel = 1;
const C = h => new THREE.Color(h), tmpC = new THREE.Color();
const PAL = { dayH: C(0xb4dcf7), dayZ: C(0x4a8fe0), duskH: C(0xff9e5e), duskZ: C(0x50549c), nightH: C(0x141d3c), nightZ: C(0x060817), tideH: C(0x4a1440), tideZ: C(0x15061f), underDay: C(0x1b5290), sunDay: C(0xfff0d2), sunDusk: C(0xff9a50), moon: C(0x5a74b8), ambDay: C(0x9fb8d8), ambDusk: C(0x8a7a9e), ambNight: C(0x26325c), ambTide: C(0x4c2656) };
function updateSky(t, dt, o) {
  const a = t * Math.PI * 2, s = Math.sin(a), day = smoothstep(-0.16, 0.3, s), dusk = Math.pow(clamp(1 - Math.abs(s - 0.04) / 0.34, 0, 1), 1.2), tide = o.tide || 0; dayLevel = day;
  U.uTime.value = (U.uTime.value + dt) % 3600; U.uCam.value.copy(camera.position);
  const up = s > -0.12; U.uSun.value.set(Math.cos(a), s, 0.35).normalize(); if (!up) U.uSun.value.multiplyScalar(-1);
  U.uHor.value.copy(PAL.nightH).lerp(PAL.dayH, day).lerp(PAL.duskH, dusk * 0.62).lerp(PAL.tideH, tide * (1 - day)); U.uZen.value.copy(PAL.nightZ).lerp(PAL.dayZ, day).lerp(PAL.duskZ, dusk * 0.5).lerp(PAL.tideZ, tide * (1 - day));
  U.uGlow.value.copy(up ? PAL.sunDusk : PAL.moon).multiplyScalar(up ? 0.2 + dusk * 1.1 : 0.22);
  U.uSunCol.value.copy(up ? PAL.sunDay : PAL.moon).lerp(PAL.sunDusk, up ? dusk * 0.7 : 0).multiplyScalar(up ? smoothstep(-0.06, 0.22, s) * 0.62 : 0.2);
  U.uAmb.value.copy(PAL.ambNight).lerp(PAL.ambDay, day).lerp(PAL.ambDusk, dusk * 0.5).lerp(PAL.ambTide, tide * (1 - day) * 0.8);
  const far = o.far; U.uFog.value.set(far * 0.62, far * 0.98); U.uDark.value = 0.035 + (o.bright || 0) * 0.05;
  if (o.under) { tmpC.copy(PAL.underDay).multiplyScalar(0.12 + 0.88 * day); U.uUnder.value.set(tmpC.r, tmpC.g, tmpC.b, 1); U.uFog.value.set(0, 22); }
  else if (o.lava) { U.uUnder.value.set(0.6, 0.16, 0.02, 1); U.uFog.value.set(0, 2.5); }
  else U.uUnder.value.w = o.cave ? Math.min(0.94, U.uUnder.value.w + dt * 0.8) * 1 : Math.max(0, U.uUnder.value.w - dt * 1.5);
  if (!o.under && !o.lava && o.cave) U.uUnder.value.set(0.02, 0.02, 0.035, U.uUnder.value.w);
  sky.position.copy(camera.position); const v = U.uSun.value, k = up ? 1 : -1;
  sunMesh.position.set(v.x * k * 360, v.y * k * 360, v.z * k * 360); sunMesh.lookAt(camera.position); moonMesh.position.copy(sunMesh.position).multiplyScalar(-1); moonMesh.lookAt(camera.position);
  sunMesh.visible = moonMesh.visible = !(o.under || o.lava || U.uUnder.value.w > 0.5); moonMesh.material.color.setRGB(1, 1 - tide * 0.6, 1 - tide * 0.25);
  const so = clamp(1 - day * 1.6, 0, 1) * (1 - tide * 0.5); stars.material.color.setScalar(so); stars.visible = so > 0.02 && sunMesh.visible; stars.rotation.set(0.3, 0, a);
  cloudDrift = (cloudDrift + dt * 1.4) % (CLOUD * CELL); clouds.visible = !!o.clouds && sunMesh.visible;
  if (clouds.visible) { const W = CLOUD * CELL, bx = Math.floor((camera.position.x - cloudDrift) / W + 0.5) * W + cloudDrift, bz = Math.floor(camera.position.z / W + 0.5) * W; clouds.children.forEach((m, i) => m.position.set(bx - (i & 1 ? W : 0), 122, bz - (i >> 1 ? W : 0))); }
}

// ---------------- batches: every mob part is one instance of one box, drawn in a single call ----------------
class Batch {
  constructor(geo, mat, max, attrs) {
    this.max = max; this.n = 0; this.attrs = {}; this.mesh = new THREE.InstancedMesh(geo, mat, max); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (const [k, s] of Object.entries(attrs)) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); this.attrs[k] = a; }
    scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  add(m, vals) { if (this.n >= this.max) return; m.toArray(this.mesh.instanceMatrix.array, this.n * 16); for (const k in vals) this.attrs[k].array.set(vals[k], this.n * this.attrs[k].itemSize); this.n++; }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (!this.n) return; const up = (a, s) => { a.updateRange.count = this.n * s; a.needsUpdate = true; }; up(this.mesh.instanceMatrix, 16); for (const k in this.attrs) up(this.attrs[k], this.attrs[k].itemSize); }
}
const BOX_HEAD = COMMON + 'in vec3 position; in vec3 normal; in vec2 uv; in mat4 instanceMatrix; uniform mat4 viewMatrix,projectionMatrix; in vec2 iLight;\n';
const boxBatch = new Batch(new THREE.BoxGeometry(1, 1, 1), new THREE.RawShaderMaterial(Object.assign({
  vertexShader: BOX_HEAD + `in vec4 iCol; in vec3 iSize; out vec3 vLit; out vec4 vCol; out vec4 vFog; out vec2 vP; flat out float vS;
  void main(){ vec4 w=instanceMatrix*vec4(position,1.); vec3 n=normalize(mat3(instanceMatrix)*normal); vec3 l=lightAt(iLight.x,iLight.y,n,w.xyz)*(.78+.22*n.y); vLit=mix(l,vec3(1.25),iCol.a); vCol=iCol;
  vec2 sz=abs(normal.x)>.5?iSize.zy:abs(normal.y)>.5?iSize.xz:iSize.xy; vP=uv*sz*16.; vS=iCol.r+iCol.g*3.; vec3 d=w.xyz-uCam; vFog=vec4(skyAt(normalize(d)),fogF(d)); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `precision highp float; in vec3 vLit; in vec4 vCol; in vec4 vFog; in vec2 vP; flat in float vS; out vec4 o; void main(){ float h=fract(sin(dot(floor(vP),vec2(12.98,78.23))+vS)*43758.5); vec3 k=vCol.rgb*(1.+(h-.5)*.2*(1.-vCol.a))*vLit; o=vec4(mix(k,vFog.rgb,vFog.a),1.); }`
}, matBase)), 1200, { iLight: 2, iCol: 4, iSize: 3 });
const itemBatch = new Batch(new THREE.BoxGeometry(1, 1, 1), new THREE.RawShaderMaterial(Object.assign({
  vertexShader: BOX_HEAD + `in vec4 iTex; out vec3 vLit; out vec3 vUv; out vec4 vFog;
  void main(){ vec4 w=instanceMatrix*vec4(position,1.); vec3 n=normalize(mat3(instanceMatrix)*normal); vLit=mix(lightAt(iLight.x,iLight.y,n,w.xyz)*(.8+.2*n.y),vec3(1.2),iTex.w); vUv=vec3(uv.x,1.-uv.y,normal.y>.5?iTex.x:normal.y<-.5?iTex.y:iTex.z); vec3 d=w.xyz-uCam; vFog=vec4(skyAt(normalize(d)),fogF(d)); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `precision highp float; precision highp sampler2DArray; uniform sampler2DArray map; in vec3 vLit; in vec3 vUv; in vec4 vFog; out vec4 o; void main(){ vec4 c=texture(map,vUv); if(c.a<.5) discard; o=vec4(mix(c.rgb*vLit,vFog.rgb,vFog.a),1.); }`
}, matBase)), 200, { iLight: 2, iTex: 4 });
// flat item sprites get their own texture array so terrain mipmaps stay small
const ITEM_LAYER = {}, itemArr = (() => { const ids = Object.keys(I).map(Number), d = new Uint8Array(ids.length * 1024); ids.forEach((id, i) => { ITEM_LAYER[id] = i; d.set(PIX[I[id].tile], i * 1024); }); const t = new THREE.DataTexture2DArray(d, 16, 16, ids.length); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const flatMat = itemBatch.mesh.material.clone(); flatMat.uniforms = Object.assign({}, U, { map: { value: itemArr } });
const flatBatch = new Batch(new THREE.BoxGeometry(1, 1, 1), flatMat, 200, { iLight: 2, iTex: 4 });
const shadowBatch = new Batch(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.RawShaderMaterial(Object.assign({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  vertexShader: BOX_HEAD + 'out vec2 vP; out float vA; void main(){ vec4 w=instanceMatrix*vec4(position,1.); vP=uv*2.-1.; vA=iLight.x*(1.-fogF(w.xyz-uCam)); gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'precision highp float; in vec2 vP; in float vA; out vec4 o; void main(){ float d=length(vP); o=vec4(0.,0.,.03,vA*.42*smoothstep(1.,.45,d)); }' }, matBase)), 80, { iLight: 2 });
shadowBatch.mesh.renderOrder = 3;
const BATCHES = [boxBatch, itemBatch, flatBatch, shadowBatch];
const LV = [0, 0]; function lightVec(x, y, z) { const l = activeWorld ? activeWorld.lightAt(Math.floor(x), Math.floor(y), Math.floor(z)) : 0xF0; LV[0] = (l >> 4) / 15; LV[1] = (l & 15) / 15; return LV; }

// ---------------- particles ----------------
const PN = 700, pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3), pInfo = []; let pHead = 0;
const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const pPts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.12, vertexColors: true })); pPts.frustumCulled = false; pPts.renderOrder = 1.5; scene.add(pPts);
for (let i = 0; i < PN; i++) { pInfo.push({ l: 0, v: [0, 0, 0], g: 14, r: 0, gr: 0, b: 0 }); pPos[i * 3 + 1] = -999; }
function puff(x, y, z, vx, vy, vz, r, g, b, life, grav = 14, lit = false) { const i = pHead; pHead = (pHead + 1) % PN; const p = pInfo[i]; p.l = life; p.v[0] = vx; p.v[1] = vy; p.v[2] = vz; p.g = grav; pPos.set([x, y, z], i * 3); let k = 1; if (!lit) { const l = lightVec(x, y, z); k = clamp(Math.max(l[0] * (0.2 + 0.8 * dayLevel), l[1]), 0.15, 1); } pCol.set([r * k, g * k, b * k], i * 3); }
function stepParts(dt) { let any = false; for (let i = 0; i < PN; i++) { const p = pInfo[i]; if (p.l <= 0) continue; any = true; p.l -= dt; if (p.l <= 0) { pPos[i * 3 + 1] = -999; continue; } p.v[1] -= p.g * dt; pPos[i * 3] += p.v[0] * dt; pPos[i * 3 + 1] += p.v[1] * dt; pPos[i * 3 + 2] += p.v[2] * dt; } pPts.visible = any; if (any) { pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true; } }
const rnd = (a, b) => a + Math.random() * (b - a);
function burst(x, y, z, id, n = 16) { const px = PIX[TILES[B[id].tex[2]]]; for (let i = 0; i < n; i++) { let k, t = 0; do { k = ((Math.random() * 256) | 0) * 4; } while (px[k + 3] < 128 && ++t < 8); puff(x + rnd(0.15, 0.85), y + rnd(0.15, 0.85), z + rnd(0.15, 0.85), rnd(-1.6, 1.6), rnd(0, 3.4), rnd(-1.6, 1.6), px[k] / 255, px[k + 1] / 255, px[k + 2] / 255, rnd(0.4, 0.8)); } }
function sparks(x, y, z, n, col, spd = 3, grav = 4) { for (let i = 0; i < n; i++) puff(x, y, z, rnd(-spd, spd), rnd(-spd * 0.4, spd), rnd(-spd, spd), col[0], col[1], col[2], rnd(0.4, 1), grav, true); }

// ---------------- light beams for beacons and the hearth ----------------
const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).translate(0, 0.5, 0);
function mkBeam(col, w, a) { const m = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: a, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.scale.set(w, 140, w); m.renderOrder = 6; m.frustumCulled = false; m.visible = false; scene.add(m); return m; }
const beacBeams = [0, 1, 2, 3].map(() => mkBeam(0x7fdcff, 0.6, 0.3)), hearthBeam = mkBeam(0xffa040, 0.35, 0.22);
// haven boundary: a faint ring on the ground shown when the hearth is used
const ring = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 5, 48, 1, true), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); ring.renderOrder = 6; ring.visible = false; scene.add(ring);

// ---------------- selection & cracks ----------------
const selBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x0b0a14, transparent: true, opacity: 0.6 })); selBox.visible = false; selBox.renderOrder = 7; scene.add(selBox);
const crackCanvas = document.createElement('canvas'); crackCanvas.width = crackCanvas.height = 16; const crackTex = new THREE.CanvasTexture(crackCanvas); crackTex.magFilter = crackTex.minFilter = THREE.NearestFilter;
const crackMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); crackMesh.visible = false; crackMesh.renderOrder = 3; scene.add(crackMesh);
const CRACK = (() => { const r = mulberry32(99), pts = new Set(), out = []; for (let w = 0; w < 7; w++) { let x = 7 + r() * 2, y = 7 + r() * 2; const a = r() * 6.283; for (let s = 0; s < 14; s++) { x += Math.cos(a + (r() - 0.5) * 1.6); y += Math.sin(a + (r() - 0.5) * 1.6); const k = (x | 0) + ',' + (y | 0); if (x >= 0 && y >= 0 && x < 16 && y < 16 && !pts.has(k)) { pts.add(k); out.push([x | 0, y | 0, s]); } } } return out.sort((a, b) => a[2] - b[2]); })();
let crackStage = -1; function drawCrack(s) { if (s === crackStage) return; crackStage = s; const g = crackCanvas.getContext('2d'); g.clearRect(0, 0, 16, 16); g.fillStyle = 'rgba(8,6,16,.7)'; const n = CRACK.length * (s + 1) / 10 | 0; for (let i = 0; i < n; i++) g.fillRect(CRACK[i][0], CRACK[i][1], 1, 1); crackTex.needsUpdate = true; }

// ---------------- held item ----------------
const vmRoot = new THREE.Group(); vmScene.add(vmRoot); const vmCache = {}, vmMats = []; let vmCur = null, vmId = -1;
function vmMat(o) { const m = new THREE.MeshBasicMaterial(o); m.userData.base = m.color.clone(); vmMats.push(m); return m; }
function extrude(name) { // turns a 16x16 sprite into a solid little model
  const s = PIX[name], P = [], K = [], on = (x, y) => x >= 0 && y >= 0 && x < 16 && y < 16 && s[(y * 16 + x) * 4 + 3] > 127, sh = [0.72, 0.72, 1, 0.6, 0.95, 0.8];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (on(x, y)) { const i = (y * 16 + x) * 4; [on(x + 1, y), on(x - 1, y), on(x, y - 1), on(x, y + 1), false, false].forEach((hid, f) => { if (hid) return; for (const k of [0, 1, 2, 0, 2, 3]) { const c = FACES[f].c[k]; P.push((x + c[0]) / 16 - 0.5, (15 - y + c[1]) / 16 - 0.5, (c[2] - 0.5) / 14); K.push(s[i] / 255 * sh[f], s[i + 1] / 255 * sh[f], s[i + 2] / 255 * sh[f]); } }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(K), 3)); return new THREE.Mesh(g, vmMat({ vertexColors: true }));
}
function vmFor(id) {
  if (vmCache[id]) return vmCache[id]; const G = new THREE.Group(), b = isBlock(id) ? B[id] : null;
  if (!id) { const a = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.75), [0.72, 0.8, 1, 0.6, 0.85, 0.9].map(s => vmMat({ color: tmpC.set(0xd9a27c).multiplyScalar(s).clone() }))); const c = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.23, 0.42), [0.72, 0.8, 1, 0.6, 0.85, 0.9].map(s => vmMat({ color: tmpC.set(0x2f7f86).multiplyScalar(s).clone() }))); c.position.z = 0.24; G.add(a, c); G.rotation.set(0.5, 0.35, 0.1); G.position.set(0.02, -0.06, 0.12); }
  else if (b && b.shape !== 'cross' && id !== LADDER && id !== DOOR) { const h = b.slab || id === BED ? 0.5 : 1, tx = n => { const t = drawTex(16, g => g.drawImage(tileCanvas(TILES[n]), 0, 0)); if (h < 1) { t.repeat.set(1, 0.5); } return t; }; const L = b.front != null ? b.front : b.tex[2], m = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36 * h, 0.36), [[b.tex[2], 0.8], [L, 0.72], [b.tex[0], 1], [b.tex[1], 0.6], [L, 0.9], [b.tex[2], 0.8]].map(([n, s]) => vmMat({ map: tx(n), color: new THREE.Color(s, s, s), alphaTest: 0.5 }))); if (id === LANTERN) m.scale.setScalar(0.8); m.rotation.y = -0.75; G.add(m); }
  else { const tool = !b && (I[id].tool || id === BOW), m = extrude(b ? (id === DOOR ? 'door_top' : TILES[b.tex[0]]) : I[id].tile); m.scale.setScalar(tool ? 0.62 : 0.42); if (tool) { m.rotation.set(0, id === BOW ? -1.3 : -1.25, id === BOW ? 0.1 : 0.12); m.position.set(0.02, 0.09, -0.04); } else m.rotation.set(0, -0.5, 0); G.add(m); }
  G.userData.glow = !!((b && b.glow) || (!b && id && I[id].glow)); return (vmCache[id] = G);
}
function drawHeld(id, sw, bobx, boby, use, light) {
  if (id !== vmId) { if (vmCur) vmRoot.remove(vmCur); vmCur = vmFor(id); vmRoot.add(vmCur); vmId = id; }
  const s = Math.sin(sw * Math.PI), q = Math.sin(sw * sw * Math.PI), nar = Math.min(1, vmCam.aspect / 1.4);
  vmRoot.position.set((0.44 - s * 0.24 - use * 0.3) * nar + bobx, -0.36 + s * 0.1 - q * 0.06 + boby + use * 0.1, -0.82 - s * 0.16 + use * 0.1); vmRoot.rotation.set(-s * 0.85 + use * 0.25, s * 0.3 + use * 0.2, s * 0.3);
  const l = vmCur.userData.glow ? [1, 1, 1] : light; for (const m of vmMats) m.color.setRGB(m.userData.base.r * l[0], m.userData.base.g * l[1], m.userData.base.b * l[2]);
}
function resize() { const w = window.innerWidth, h = window.innerHeight; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5) * GFX.scale); renderer.setSize(w, h, false); camera.aspect = vmCam.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix(); }
window.addEventListener('resize', resize);
function draw(withHand) { renderer.info.reset(); renderer.clear(); renderer.render(scene, camera); if (withHand) { renderer.clearDepth(); renderer.render(vmScene, vmCam); } }
