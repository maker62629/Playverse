/* ===== Flipside Courier: 3D view of a room (Three.js). Reads the simulation, never changes it. ===== */
var FView = (function () {
'use strict';
var T = FC.T, TL = FC.TL, DIRS = FC.DIRS;
var ZF = 0.55, ZB = -1.45, FOV = 32, TANH = Math.tan(FOV * Math.PI / 360);
var CH = ['#ff4d6d', '#ffc800', '#39ff7a'], PORT = ['#2bc4ff', '#2bc4ff', '#ff9a3c', '#ff9a3c'];
var THEMES = {
  s1: { front: '#4a6d92', floor: '#7fa3c4', back: '#33506e', base: '#121d2b', trim: '#2bc4ff', accent: '#ff9a3c', lamp: '#ffd9a0', sky: ['#0a1a34', '#14406b', '#2b7fb0'], planet: ['#ffb27a', '#7a3a4c'], amb: ['#a9c8ec', '#46536e'], mix: ['plate', 'crate', 'vent', 'win', 'plate', 'light'] },
  s2: { front: '#5f7350', floor: '#9db184', back: '#3d4d38', base: '#141c12', trim: '#39ff7a', accent: '#ffc800', lamp: '#fff0a8', sky: ['#07201c', '#125243', '#3aa06a'], planet: ['#c8f0a0', '#2a6b5a'], amb: ['#c8e0b4', '#46573f'], mix: ['pipe', 'plate', 'crate', 'haz', 'vent', 'light'] },
  s3: { front: '#7a4a62', floor: '#b57a92', back: '#4d2c42', base: '#1c0d18', trim: '#ff5ad6', accent: '#ff9a3c', lamp: '#ff9ad8', sky: ['#260a24', '#6b1746', '#d2502e'], planet: ['#ffd06a', '#c22f3c'], amb: ['#f0b8cc', '#5c3a4e'], mix: ['ring', 'pipe', 'vent', 'plate', 'light', 'pipe'] },
  s4: { front: '#5d56a0', floor: '#928ad0', back: '#383368', base: '#131030', trim: '#a68bff', accent: '#ffd98a', lamp: '#d0c4ff', sky: ['#0d0a30', '#3a2580', '#a04cc0'], planet: ['#f0e0ff', '#6a4cc0'], amb: ['#c4bcf4', '#4a4478'], mix: ['win', 'win', 'plate', 'ring', 'light', 'win'] },
  s5: { front: '#4a4650', floor: '#8a8070', back: '#2c2932', base: '#0c0b0f', trim: '#ffc800', accent: '#ffffff', lamp: '#ffe08a', sky: ['#0a0808', '#3a2a08', '#a8740c'], planet: ['#2a2430', '#0a080c'], amb: ['#e0d4b8', '#46424c'], mix: ['plate', 'win', 'haz', 'ring', 'vent', 'light'] }
};
function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
var hexC = {}; function H3(c) { return typeof c === 'string' ? (hexC[c] || (hexC[c] = hex(c))) : c; }
function mul(c, k) { c = H3(c); return [c[0] * k, c[1] * k, c[2] * k]; }
function mixc(a, b, t) { a = H3(a); b = H3(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function rng(s) { s = (s | 0) || 7; return function () { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d); s = Math.imul(s ^ s >>> 12, 0x297a2d39); s ^= s >>> 15; return (s >>> 0) / 4294967296; }; }

/* ---------------- shaders ---------------- */
var VS = 'attribute vec3 aCol; attribute vec4 aFx; varying vec3 vC,vN,vP,vL; varying vec4 vFx;\n' +
  'void main(){ vC=aCol; vFx=aFx; vec4 p=vec4(position,1.0); vec3 n=normal;\n' +
  '#ifdef USE_INSTANCING\n p=instanceMatrix*p; n=mat3(instanceMatrix)*n;\n #ifdef USE_INSTANCING_COLOR\n vC*=instanceColor;\n #endif\n#endif\n' +
  ' vL=(modelMatrix*p).xyz; vL=p.xyz; vN=normalMatrix*n; vec4 mv=modelViewMatrix*p; vP=mv.xyz; gl_Position=projectionMatrix*mv; }';
var FS = 'precision highp float; varying vec3 vC,vN,vP,vL; varying vec4 vFx; uniform vec3 uSky,uGnd,uKey,uKeyC,uPris; uniform vec4 uPL[4]; uniform vec3 uPC[4]; uniform float uT,uGlow,uAlpha,uHit;\n' +
  'float h2(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }\n' +
  'void main(){ vec3 n=normalize(vN); vec3 c=vC; float e=vFx.x; int pt=int(vFx.y+0.5);\n' +
  ' if(pt==1){ vec2 q=vL.xy; vec2 cell=floor(q*vec2(0.5,1.0)); float r=h2(cell); c*=0.88+0.24*r; vec2 f=fract(q*vec2(0.5,1.0)); vec2 d=min(f,1.0-f)*vec2(2.0,1.0); float m=min(d.x,d.y); c*=0.62+0.38*smoothstep(0.012,0.04,m); vec2 b=abs(d-vec2(0.13)); c+=0.13*(1.0-smoothstep(0.03,0.045,length(b))); c*=0.96+0.06*h2(floor(q*18.0)); }\n' +
  ' else if(pt==2){ float s=fract(vFx.z*2.0-uT*2.6*sign(vFx.w)); float w=abs(abs(vFx.w)-1.5); float k=step(abs(s-0.5+w*0.7-0.17),0.13)*step(w,0.42); c=mix(c,vec3(1.0,0.78,0.1),k); e=max(e,k*0.85); }\n' +
  ' else if(pt==3){ float s=step(0.5,fract((vFx.z+vFx.w)*1.6)); c=mix(c,vec3(0.07,0.07,0.08),s); }\n' +
  ' else if(pt==4){ c=mix(uPris,uPris.zxy,fract(vFx.z)); }\n' +
  ' else if(pt==5){ float s=step(0.35,fract(vFx.w*5.0)); c*=mix(0.35,1.0,s); }\n' +
  ' vec3 l=mix(uGnd,uSky,n.y*0.5+0.5)+uKeyC*max(dot(n,uKey),0.0);\n' +
  ' for(int i=0;i<4;i++){ vec3 d=uPL[i].xyz-vP; float r2=dot(d,d); l+=uPC[i]*(0.35+0.65*max(dot(n,d)/sqrt(r2+0.01),0.0))/(1.0+r2*uPL[i].w); }\n' +
  ' vec3 v=normalize(-vP); float sp=pow(max(dot(n,normalize(uKey+v)),0.0),28.0)*0.3; vec3 o=c*l+sp*(1.0-e);\n' +
  ' o=mix(o,c*(1.0+0.35*e),clamp(e*uGlow,0.0,1.0)); o=mix(o,vec3(1.0),uHit); gl_FragColor=vec4(o,uAlpha); }';
var TFS = 'precision highp float; varying vec3 vC,vN,vP,vL; varying vec4 vFx; uniform float uT,uCarry;\n' +
  'void main(){ int pt=int(vFx.y+0.5); vec2 u=vFx.zw; float a=vFx.x; vec3 c=vC;\n' +
  ' if(pt==1){ float g=smoothstep(0.03,0.0,abs(fract((vL.x+vL.y)*0.7+vL.z*0.3)-0.5)-0.04); a+=g*0.22; }\n' +
  ' else if(pt==2){ float s=step(0.5,fract((vL.x+vL.y)*1.5+uT*0.12)); a*=0.55+0.75*s; }\n' +
  ' else if(pt==3){ float s=sin((u.x*4.0+sin(vL.y*3.0+uT*4.0)*0.12)*6.2832); a*=0.35+0.9*smoothstep(0.2,1.0,s)+0.25*sin(vL.y*9.0-uT*8.0); }\n' +
  ' else if(pt==4){ vec2 q=u; float r=length(q); if(r>1.0) discard; float an=atan(q.y,q.x); float s=0.5+0.5*sin(an*3.0+r*9.0-uT*5.0); c=mix(c,vec3(1.0),pow(1.0-r,2.0)*0.8); a=mix(0.25,0.95,s)*smoothstep(1.0,0.85,r); }\n' +
  ' else if(pt==5){ float y=fract(u.y*2.0-uT*0.9); a*=mix(0.35,1.0,uCarry)*(0.55+0.6*step(0.6,y)); c=mix(c,vec3(1.0),0.25*uCarry); }\n' +
  ' gl_FragColor=vec4(c,clamp(a,0.0,1.0)); }';
var GVS = 'attribute vec4 aA; varying vec2 vU; varying vec4 vA; void main(){ vU=uv*2.0-1.0; vA=aA; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0); }';
var GFS = 'precision mediump float; varying vec2 vU; varying vec4 vA; void main(){ float r=length(vU); float g=max(0.0,1.0-r); gl_FragColor=vec4(vA.rgb*(g*g*0.8+pow(g,6.0)*0.6)*vA.a,1.0); }';
var SFS = 'precision mediump float; varying vec2 vU; varying vec4 vA; void main(){ float r=length(vU); gl_FragColor=vec4(vA.rgb,smoothstep(1.0,0.25,r)*vA.a); }';

/* ---------------- geometry builder ---------------- */
function Builder() { this.p = []; this.n = []; this.c = []; this.f = []; }
Builder.prototype = {
  v: function (x, y, z, nx, ny, nz, c, e, pt, u, w) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(c[0], c[1], c[2]); this.f.push(e || 0, pt || 0, u || 0, w || 0); },
  // corners counter-clockwise; cols one colour or four
  quad: function (a, b, c, d, n, col, e, pt, uv) {
    var cs = Array.isArray(col) && Array.isArray(col[0]) ? col : null; if (!cs) { col = H3(col); cs = [col, col, col, col]; }
    var q = [a, b, c, a, c, d], k = [0, 1, 2, 0, 2, 3];
    for (var i = 0; i < 6; i++) this.v(q[i][0], q[i][1], q[i][2], n[0], n[1], n[2], cs[k[i]], e, pt, uv ? uv[k[i]][0] : 0, uv ? uv[k[i]][1] : 0);
    return this;
  },
  box: function (x, y, z, w, h, d, col, e, pt) {
    var a = x - w / 2, b = x + w / 2, c = y - h / 2, D = y + h / 2, f = z - d / 2, g = z + d / 2, uw = [[0, 0], [w, 0], [w, h], [0, h]], ud = [[0, 0], [d, 0], [d, h], [0, h]], ut = [[0, 0], [w, 0], [w, d], [0, d]];
    this.quad([a, c, g], [b, c, g], [b, D, g], [a, D, g], [0, 0, 1], col, e, pt, uw);
    this.quad([b, c, f], [a, c, f], [a, D, f], [b, D, f], [0, 0, -1], col, e, pt, uw);
    this.quad([b, c, g], [b, c, f], [b, D, f], [b, D, g], [1, 0, 0], col, e, pt, ud);
    this.quad([a, c, f], [a, c, g], [a, D, g], [a, D, f], [-1, 0, 0], col, e, pt, ud);
    this.quad([a, D, g], [b, D, g], [b, D, f], [a, D, f], [0, 1, 0], col, e, pt, ut);
    this.quad([a, c, f], [b, c, f], [b, c, g], [a, c, g], [0, -1, 0], col, e, pt, ut);
    return this;
  },
  geo: function (g, m, col, e, pt) {
    var q = g.index ? g.toNonIndexed() : g, P = q.attributes.position, N = q.attributes.normal, v = new THREE.Vector3(), n = new THREE.Vector3(); col = H3(col);
    for (var i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); if (m) { v.applyMatrix4(m); n.transformDirection(m); } this.v(v.x, v.y, v.z, n.x, n.y, n.z, col, e, pt, v.x + v.y, 0); }
    return this;
  },
  // soft rounded box
  rbox: function (x, y, z, w, h, d, r, col, e, pt) {
    var g = new THREE.BoxGeometry(w, h, d, 5, 5, 5), P = g.attributes.position, N = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3();
    for (var i = 0; i < P.count; i++) { a.fromBufferAttribute(P, i); b.set(clamp(a.x, -w / 2 + r, w / 2 - r), clamp(a.y, -h / 2 + r, h / 2 - r), clamp(a.z, -d / 2 + r, d / 2 - r)); a.sub(b); if (a.lengthSq() < 1e-9) a.set(0, 0, 1); a.normalize(); N.setXYZ(i, a.x, a.y, a.z); a.multiplyScalar(r).add(b); P.setXYZ(i, a.x + x, a.y + y, a.z + z); }
    return this.geo(g, null, col, e, pt);
  },
  build: function () {
    var g = new THREE.BufferGeometry(), f = function (a, n) { return new THREE.BufferAttribute(new Float32Array(a), n); };
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('aCol', f(this.c, 3)); g.setAttribute('aFx', f(this.f, 4)); return g;
  }
};
function M4(x, y, z, rx, ry, rz, s) { return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(s || 1, s || 1, s || 1)); }

var V = { ok: false, scale: 1, auto: 0, slowT: 0, quality: 'auto', sw: 1, sh: 1 };
var gl, scene, cam3, U, mSolid, mTrans, outer, roll, room, dyn, back, stat = {}, glow, puffs, shades, bot, ghostBot, pkg, ghostPkg, trailPts = [];
var tmpM, tmpV, tmpQ, tmpS, tmpE, tmpC;

function mat(o) { // same lighting for everything, own glow / alpha
  var u = { uGlow: { value: o.glow == null ? 1 : o.glow }, uAlpha: { value: o.alpha == null ? 1 : o.alpha }, uHit: { value: 0 } }; for (var k in U) u[k] = U[k];
  return new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: u, transparent: !!o.alpha, depthWrite: true });
}
function pool(n, vs, fs, geo, blend) {
  var a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aA', a);
  var m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending: blend }), n);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.userData = { n: n, a: a }; return m;
}
V.init = function (canvas, quality) {
  if (!window.THREE) return false;
  V.quality = quality || 'auto';
  if (V.quality === 'auto' && WEAK) { V.auto = 1; V.scale = 0.75; }
  try { gl = new THREE.WebGLRenderer({ canvas: canvas, antialias: V.quality !== 'low', powerPreference: 'high-performance', alpha: false }); } catch (e) { return false; }
  gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.toneMapping = THREE.NoToneMapping; gl.setClearColor(0x05070c, 1);
  tmpM = new THREE.Matrix4(); tmpV = new THREE.Vector3(); tmpQ = new THREE.Quaternion(); tmpS = new THREE.Vector3(); tmpE = new THREE.Euler(); tmpC = new THREE.Color();
  U = { uSky: { value: new THREE.Vector3(1, 1, 1) }, uGnd: { value: new THREE.Vector3(.4, .4, .4) }, uKey: { value: new THREE.Vector3(-0.35, 0.72, 0.6).normalize() }, uKeyC: { value: new THREE.Vector3(.55, .52, .48) }, uPris: { value: new THREE.Vector3(1, 0, 1) }, uT: { value: 0 }, uPL: { value: [0, 1, 2, 3].map(function () { return new THREE.Vector4(0, 0, -99, 1); }) }, uPC: { value: [0, 1, 2, 3].map(function () { return new THREE.Vector3(); }) } };
  mSolid = mat({}); mTrans = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: TFS, uniforms: { uT: U.uT, uCarry: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  scene = new THREE.Scene(); cam3 = new THREE.PerspectiveCamera(FOV, 1, 0.5, 260);
  outer = new THREE.Group(); roll = new THREE.Group(); room = new THREE.Group(); scene.add(outer); outer.add(roll); roll.add(room);
  back = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ depthWrite: false, depthTest: false })); back.renderOrder = -10; scene.add(back);
  glow = pool(160, GVS, GFS, new THREE.PlaneGeometry(1, 1), THREE.AdditiveBlending); glow.renderOrder = 5; room.add(glow);
  shades = pool(24, GVS, SFS, new THREE.PlaneGeometry(1, 1), THREE.NormalBlending); shades.renderOrder = 1; room.add(shades);
  puffs = new THREE.InstancedMesh(new Builder().box(0, 0, 0, 1, 1, 1, [1, 1, 1], 0.8).build(), mSolid, 260); puffs.instanceMatrix.setUsage(THREE.DynamicDrawUsage); puffs.setColorAt(0, tmpC); puffs.instanceColor.setUsage(THREE.DynamicDrawUsage); puffs.count = 0; puffs.frustumCulled = false; room.add(puffs);
  pkg = new THREE.Mesh(pkgGeo('#ff3ccf', '#ffd8f4'), mSolid); room.add(pkg);
  ghostBot = makeBot({ body: '#0b4a70', rim: '#2bc4ff', eye: '#bff1ff', ant: '#2bc4ff' }, mat({ alpha: 0.42 })); room.add(ghostBot.g);
  ghostPkg = new THREE.Mesh(pkgGeo('#2bc4ff', '#bff1ff'), ghostBot.m); room.add(ghostPkg);
  V.beams = []; for (var i = 0; i < 14; i++) { var bm = new THREE.Mesh(new Builder().box(0, 0, 0, 1, 1, 1, '#ff8a90', 1).build(), mSolid); bm.visible = false; room.add(bm); V.beams.push(bm); }
  V.ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 48), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); V.ring.visible = false; room.add(V.ring);
  V.ok = true; return true;
};
var WEAK = (/CrOS/.test(navigator.userAgent) || (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4); // small computers start lighter
V.setQuality = function (q) { V.quality = q; V.auto = q === 'auto' && WEAK ? 1 : 0; V.scale = V.auto ? 0.75 : 1; V.slowT = 0; if (V.ok) V.resize(V.sw, V.sh); };
V.low = function () { return V.quality === 'low' || V.auto > 1; };
V.resize = function (w, h) {
  if (!V.ok) return; V.sw = w; V.sh = h;
  var cap = V.quality === 'high' ? 2 : V.quality === 'low' ? 0.7 : 1.5;
  gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap) * V.scale); gl.setSize(w, h, false); cam3.aspect = w / h; cam3.updateProjectionMatrix();
};
V.adapt = function (dt) {
  if (V.quality !== 'auto' || !V.ok) return;
  V.slowT = clamp(V.slowT + (dt > 0.0205 ? dt : -dt * 0.6), 0, 3);
  if (V.slowT > 1.6 && V.auto < 3) { V.auto++; V.slowT = 0; V.scale = [1, 0.75, 0.6, 0.48][V.auto]; V.resize(V.sw, V.sh); }
};

/* ---------------- sky ---------------- */
var skies = {};
function sky(id, th) {
  if (skies[id]) return skies[id];
  var S = 768, c = document.createElement('canvas'); c.width = c.height = S; var g = c.getContext('2d'), R = rng(id.charCodeAt(1) * 977), i, x, y, r, a;
  g.fillStyle = th.sky[0]; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'lighter';
  for (i = 0; i < 46; i++) { a = R() * 6.28; var d = Math.pow(R(), 0.7) * S * 0.45; x = S / 2 + Math.cos(a) * d * 1.1 + d * 0.3; y = S / 2 + Math.sin(a) * d * 0.55 - Math.cos(a) * d * 0.4; r = 50 + R() * 150; var gr = g.createRadialGradient(x, y, 0, x, y, r), cc = mixc(th.sky[1], th.sky[2], R() * R()); gr.addColorStop(0, 'rgba(' + cc.map(function (v) { return v * 255 | 0; }) + ',' + (0.07 + R() * 0.12) + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  for (i = 0; i < 520; i++) { g.fillStyle = 'rgba(' + (R() < .25 ? '255,225,200' : R() < .4 ? '190,220,255' : '255,255,255') + ',' + (0.2 + R() * 0.8) + ')'; r = R() < 0.05 ? 1.7 : 0.6 + R() * 0.6; g.beginPath(); g.arc(R() * S, R() * S, r, 0, 7); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  x = S * 0.68; y = S * 0.33; r = S * 0.1; gr = g.createRadialGradient(x, y, r * 0.8, x, y, r * 1.7); cc = H3(th.planet[0]).map(function (v) { return v * 255 | 0; }); gr.addColorStop(0, 'rgba(' + cc + ',.35)'); gr.addColorStop(1, 'rgba(' + cc + ',0)'); g.fillStyle = gr; g.fillRect(x - r * 2, y - r * 2, r * 4, r * 4);
  gr = g.createRadialGradient(x - r * .45, y - r * .45, r * .1, x, y, r); gr.addColorStop(0, th.planet[0]); gr.addColorStop(.55, th.planet[1]); gr.addColorStop(1, th.sky[0]); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return skies[id] = t;
}

/* ---------------- objects ---------------- */
function pkgGeo(rim, core) {
  var b = new Builder(), s = 0.46; b.rbox(0, 0, 0, s, s, s, 0.06, '#5a2a56', 0);
  b.box(0, 0, 0, s + .03, .09, s + .03, rim, 1); b.box(0, 0, 0, .09, s + .03, s + .03, rim, 1);
  b.box(0, 0, s / 2 + .01, .2, .2, .03, core, 1); b.box(0, s / 2 + .01, 0, .2, .03, .2, core, 1); b.box(0, -s / 2 - .01, 0, .2, .03, .2, core, 1); return b.build();
}
function crateGeo(th) {
  var b = new Builder(), s = 28 / 32, h = s / 2; b.rbox(0, 0, 0, s, s, s, .05, '#8a6a44', 0);
  var e = '#c99a5c', k = .11;
  [[0, 0], [1, 0], [2, 0]].forEach(function (ax) { for (var i = -1; i <= 1; i += 2) for (var j = -1; j <= 1; j += 2) { var u = i * (h - k / 2 + .01), v = j * (h - k / 2 + .01); if (ax[0] === 0) b.box(0, u, v, s + .02, k, k, e); else if (ax[0] === 1) b.box(u, 0, v, k, s + .02, k, e); else b.box(u, v, 0, k, k, s + .02, e); } });
  var g = new THREE.BoxGeometry(s * 1.15, .09, .04); b.geo(g, M4(0, 0, h + .005, 0, 0, .785), e); b.geo(g, M4(0, 0, h, 0, 0, -.785), e);
  b.box(0, 0, h + .03, .2, .2, .03, th.accent, .9); return b.build();
}
function makeBot(skin, m) {
  var B = { g: new THREE.Group(), m: m, tilt: new THREE.Group(), turn: new THREE.Group(), face: 1 }, pr = skin.rim === 'prism', rim = pr ? '#ffffff' : skin.rim, ant = skin.ant === 'prism' ? '#ffffff' : skin.ant, pp = pr ? 4 : 0, body = mixc(mixc(skin.body, skin.rim === 'prism' ? '#8090b0' : skin.rim, .5), '#ffffff', .22), dark = '#28323f';
  B.g.add(B.tilt); B.tilt.add(B.turn); // origin at the feet inside tilt, so squash works
  var b = new Builder();
  b.rbox(0, .37, 0, .62, .46, .5, .15, body); b.box(0, .2, 0, .5, .05, .52, rim, 1, pp); // body, belt
  b.rbox(0, .43, .2, .5, .27, .16, .07, '#070b12'); // visor
  b.box(-.325, .4, 0, .03, .16, .2, rim, 1, pp); b.box(.325, .4, 0, .03, .16, .2, rim, 1, pp);
  b.rbox(-.23, .1, 0, .2, .2, .56, .08, dark); b.rbox(.23, .1, 0, .2, .2, .56, .08, dark);
  [-.23, .23].forEach(function (x) { b.box(x, .1, .285, .08, .06, .02, rim, 1, pp); b.box(x, .1, -.285, .08, .06, .02, rim, 1, pp); });
  b.box(-.14, .68, -.08, .03, .2, .03, '#93a8bd');
  B.body = new THREE.Mesh(b.build(), m); B.turn.add(B.body);
  B.eyes = new THREE.Mesh(new Builder().rbox(-.1, 0, 0, .085, .13, .05, .025, skin.eye, 1).rbox(.1, 0, 0, .085, .13, .05, .025, skin.eye, 1).build(), m); B.eyes.position.set(0, .44, .285); B.turn.add(B.eyes);
  B.ant = new THREE.Mesh(new Builder().geo(new THREE.SphereGeometry(.06, 10, 8), null, ant, 1, pp).build(), m); B.ant.position.set(-.14, .81, -.08); B.turn.add(B.ant);
  var ag = new Builder().rbox(0, .17, 0, .09, .36, .09, .04, body).rbox(0, .36, 0, .12, .08, .12, .04, dark).build();
  B.a1 = new THREE.Mesh(ag, m); B.a2 = new THREE.Mesh(ag, m); B.a1.position.set(-.36, .38, 0); B.a2.position.set(.36, .38, 0); B.turn.add(B.a1, B.a2);
  B.rim = pr ? null : H3(rim); B.antC = ant; return B;
}
function poseBot(B, x, y, rot, o) {
  B.g.visible = true; B.g.position.set(x / T, -y / T, 0); B.g.rotation.z = rot; B.tilt.position.y = -.345; B.tilt.scale.set(o.sx || 1, o.sy || 1, o.sx || 1);
  var f = o.facing || 1; B.face += (f - B.face) * Math.min(1, (o.dt || .016) * 14); B.turn.rotation.y = B.face * .7; B.tilt.rotation.z = -(o.lean || 0);
  var up = o.carry ? 1 : 0; B.up = B.up == null ? up : B.up + (up - B.up) * Math.min(1, (o.dt || .016) * 16);
  var sw = (o.walk || 0) * Math.sin(o.time * 16) * .5; B.a1.rotation.set(sw, 0, Math.PI * (1 - B.up) - B.up * .05 + .12); B.a2.rotation.set(-sw, 0, -Math.PI * (1 - B.up) + B.up * .05 - .12);
  B.eyes.scale.y = o.blink ? .12 : 1;
}

/* ---------------- room ---------------- */
function attach(L, tiles, x, y) {
  var s = function (a, b) { if (a < 0 || b < 0 || a >= L.W || b >= L.H) return true; var t = tiles[b * L.W + a]; return FC.solidType(t) || t === TL.DOOR || t === TL.GRATE; };
  return s(x, y + 1) ? 0 : s(x, y - 1) ? 2 : s(x - 1, y) ? 1 : s(x + 1, y) ? 3 : 0;
}
function buildRoom(L, tiles, th, seed) {
  clearRoom();
  var W = L.W, H = L.H, b = new Builder(), tr = new Builder(), R = rng(seed), x, y, i, j, t;
  var at = function (a, c) { return a < 0 || c < 0 || a >= W || c >= H ? TL.WALL : tiles[c * W + a]; };
  var blk = function (a, c) { var q = at(a, c); return q === TL.WALL; };
  var front = H3(th.front), floor = H3(th.floor), trim = H3(th.trim), backC = H3(th.back), base = H3(th.base);
  // lamps on the back wall light the panels around them (baked)
  var lamps = []; for (y = 1; y < H - 1; y += 3) for (x = 2 + (y * 5 % 3); x < W - 1; x += 5) if (!blk(x, y) && at(x, y) === TL.E) lamps.push([x + .5, y + .5]);
  var lampC = H3(th.lamp);
  var shade = function (cx, cy, col) { // cx, cy are tile corners (down is +y)
    var n = 0, k; for (var a = -1; a <= 0; a++) for (var c = -1; c <= 0; c++) if (blk(Math.floor(cx + a + .001), Math.floor(cy + c + .001))) n++;
    var ao = 1 - n * .16, l = 0; for (k = 0; k < lamps.length; k++) { var dx = lamps[k][0] - cx, dy = lamps[k][1] - cy; l += Math.exp(-(dx * dx + dy * dy) / 3.2); }
    l = Math.min(l, 1.3); return [col[0] * ao + lampC[0] * l * .26, col[1] * ao + lampC[1] * l * .26, col[2] * ao + lampC[2] * l * .26];
  };
  /* back wall, cut into panels */
  var used = {}, wins = 0;
  for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
    if (blk(x, y) || used[y * W + x]) continue;
    var pw = 1, ph = 1, mw = 1 + (R() * 4 | 0), mh = 1 + (R() * 3 | 0), okk = function (a, c) { return a < W && c < H && !blk(a, c) && !used[c * W + a]; };
    while (pw < mw && okk(x + pw, y)) pw++;
    grow: while (ph < mh) { for (i = 0; i < pw; i++) if (!okk(x + i, y + ph)) break grow; ph++; }
    for (j = 0; j < ph; j++) for (i = 0; i < pw; i++) used[(y + j) * W + x + i] = 1;
    var kind = th.mix[R() * th.mix.length | 0]; if ((kind === 'win' || kind === 'ring' || kind === 'crate') && (pw < 2 || ph < 2)) kind = 'plate'; if (kind === 'win') wins++;
    var z = ZB + (kind === 'win' ? 0 : R() * .14), g = .045, tint = .86 + R() * .28, X0 = x + g, X1 = x + pw - g, Y0 = y + g, Y1 = y + ph - g, col = mul(backC, tint);
    if (kind === 'crate') col = mixc(backC, th.accent, .22 + R() * .12);
    var cx = x + pw / 2, cy = -(y + ph / 2);
    if (kind === 'win') { // frame around a hole to space
      var fr = .22, fc = mul(front, .75); b.box(cx, -y - fr / 2, z, pw, fr, .24, fc); b.box(cx, -(y + ph) + fr / 2, z, pw, fr, .24, fc); b.box(x + fr / 2, cy, z, fr, ph, .24, fc); b.box(x + pw - fr / 2, cy, z, fr, ph, .24, fc);
      if (pw > 2) b.box(cx, cy, z, .1, ph, .16, fc); b.box(cx, -y - fr, z + .1, pw - fr * 2, .03, .05, trim, .8); b.box(cx, -(y + ph) + fr, z + .1, pw - fr * 2, .03, .05, trim, .8);
      tr.quad([x + fr, -(y + ph) + fr, z], [x + pw - fr, -(y + ph) + fr, z], [x + pw - fr, -y - fr, z], [x + fr, -y - fr, z], [0, 0, 1], mixc(th.sky[2], '#ffffff', .4), .07, 1);
      continue;
    }
    for (j = 0; j < ph; j++) for (i = 0; i < pw; i++) {
      var a0 = Math.max(x + i, X0), a1 = Math.min(x + i + 1, X1), c0 = Math.max(y + j, Y0), c1 = Math.min(y + j + 1, Y1);
      b.quad([a0, -c1, z], [a1, -c1, z], [a1, -c0, z], [a0, -c0, z], [0, 0, 1], [shade(x + i, y + j + 1, col), shade(x + i + 1, y + j + 1, col), shade(x + i + 1, y + j, col), shade(x + i, y + j, col)], 0, kind === 'haz' && ph === 1 ? 3 : kind === 'vent' || kind === 'crate' ? 5 : 0, [[a0, c1], [a1, c1], [a1, c0], [a0, c0]]);
    }
    if (kind === 'pipe') { var np = Math.max(1, Math.round(pw * 1.5)); for (i = 0; i < np; i++) { var pc = i % 3 === 1 ? mixc(th.accent, '#000000', .25) : mul(front, .8 + R() * .4), px = x + (i + .5) * pw / np; b.geo(new THREE.CylinderGeometry(.11, .11, ph - .06, 9, 1, true), M4(px, cy, z + .13), pc); b.box(px, cy + (R() - .5) * ph * .6, z + .13, .28, .1, .28, mul(front, 1.1)); } }
    if (kind === 'ring') { var rr = Math.min(pw, ph) / 2 - .16; b.geo(new THREE.TorusGeometry(rr, .07, 6, 26), M4(cx, cy, z + .06), mul(front, 1.1)); b.geo(new THREE.TorusGeometry(rr * .72, .035, 5, 24), M4(cx, cy, z + .05), trim, .85); b.geo(new THREE.CylinderGeometry(rr * .5, rr * .58, .1, 18), M4(cx, cy, z + .05, 1.5708), mul(front, .7)); }
    if (kind === 'light') { b.box(cx, cy, z + .03, Math.max(.14, pw - .7), .1, .06, th.lamp, 1); }
  }
  for (i = 0; i < lamps.length; i++) { b.box(lamps[i][0], -lamps[i][1], ZB + .2, .34, .34, .08, mul(front, .6)); b.box(lamps[i][0], -lamps[i][1], ZB + .23, .2, .2, .08, th.lamp, 1); }
  if (!wins) b.quad([0, -H, ZB - .12], [W, -H, ZB - .12], [W, 0, ZB - .12], [0, 0, ZB - .12], [0, 0, 1], base);
  else for (y = 0; y < H; y++) for (x = 0; x < W; x++) { /* seams behind solid panels are already dark enough */ }

  /* walls: front face with a glowing bevel, and the sides you walk on */
  var bv = .09;
  for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
    if (!blk(x, y)) continue;
    var eL = x > 0 && !blk(x - 1, y), eR = x < W - 1 && !blk(x + 1, y), eU = y > 0 && !blk(x, y - 1), eD = y < H - 1 && !blk(x, y + 1);
    var l = x + (eL ? bv : 0), r = x + 1 - (eR ? bv : 0), u = -y - (eU ? bv : 0), d = -y - 1 + (eD ? bv : 0), edge = eL || eR || eU || eD;
    var fk = edge ? 1 : (x === 0 || y === 0 || x === W - 1 || y === H - 1) ? .82 : .7, fcol = mul(front, fk);
    b.quad([l, d, ZF], [r, d, ZF], [r, u, ZF], [l, u, ZF], [0, 0, 1], fcol, 0, 1);
    var ze = ZF - bv, dk = .5, sideC = function (c) { var a = c, q = mul(c, dk); return [a, a, q, q]; }, tc = trim, te = .95;
    if (eU) { b.quad([l, u, ZF], [r, u, ZF], [x + 1, -y, ze], [x, -y, ze], [0, .7, .7], tc, te); b.quad([x, -y, ze], [x + 1, -y, ze], [x + 1, -y, ZB], [x, -y, ZB], [0, 1, 0], sideC(floor)); }
    if (eD) { b.quad([x, -y - 1, ze], [x + 1, -y - 1, ze], [r, d, ZF], [l, d, ZF], [0, -.7, .7], tc, te); b.quad([x + 1, -y - 1, ze], [x, -y - 1, ze], [x, -y - 1, ZB], [x + 1, -y - 1, ZB], [0, -1, 0], sideC(floor)); }
    if (eL) { b.quad([x, -y - 1, ze], [l, d, ZF], [l, u, ZF], [x, -y, ze], [-.7, 0, .7], tc, te); b.quad([x, -y, ze], [x, -y, ZB], [x, -y - 1, ZB], [x, -y - 1, ze], [-1, 0, 0], [floor, mul(floor, dk), mul(floor, dk), floor]); }
    if (eR) { b.quad([r, d, ZF], [x + 1, -y - 1, ze], [x + 1, -y, ze], [r, u, ZF], [.7, 0, .7], tc, te); b.quad([x + 1, -y - 1, ze], [x + 1, -y - 1, ZB], [x + 1, -y, ZB], [x + 1, -y, ze], [1, 0, 0], [floor, mul(floor, dk), mul(floor, dk), floor]); }
  }
  /* hull around the room */
  var hc = mul(front, .62), hk = .34, zc = (ZF + ZB) / 2 - .1, zd = ZF - ZB;
  b.box(W / 2, hk / 2, zc, W + hk * 2, hk, zd, hc); b.box(W / 2, -H - hk / 2, zc, W + hk * 2, hk, zd, hc); b.box(-hk / 2, -H / 2, zc, hk, H, zd, hc); b.box(W + hk / 2, -H / 2, zc, hk, H, zd, hc);
  for (i = 0; i < (W + H) * 1.1; i++) {
    var side = R() * 4 | 0, hz = side < 2, len = .4 + R() * 1.6, thk = .12 + R() * R() * .7, pos = R() * ((hz ? W : H) - len) + len / 2, dep = .4 + R() * 1.3, zz = zc + (R() - .5) * (zd - dep), cl = R() < .16 ? mixc(th.accent, '#202020', .3) : mul(front, .4 + R() * .5), of = hk + thk / 2;
    if (side === 0) b.box(pos, of, zz, len, thk, dep, cl); else if (side === 1) b.box(pos, -H - of, zz, len, thk, dep, cl); else if (side === 2) b.box(-of, -pos, zz, thk, len, dep, cl); else b.box(W + of, -pos, zz, thk, len, dep, cl);
    if (R() < .3) { var lt = R() < .5 ? th.trim : th.accent, o2 = of + thk / 2; if (side === 0) b.box(pos, o2, zz + dep / 2, .08, .08, .08, lt, 1); else if (side === 1) b.box(pos, -H - o2, zz + dep / 2, .08, .08, .08, lt, 1); else if (side === 2) b.box(-o2, -pos, zz + dep / 2, .08, .08, .08, lt, 1); else b.box(W + o2, -pos, zz + dep / 2, .08, .08, .08, lt, 1); }
  }
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(function (c) { var tx = c[0] < 0 ? -.2 : W + .2, ty = c[1] > 0 ? .2 : -H - .2; b.box(tx, ty, zc, .9, .9, zd + .2, mul(front, .9)); b.box(tx, ty, ZF + .08, .5, .5, .1, th.accent, 0, 3); });
  /* tiles */
  stat.sw = []; stat.plates = []; stat.lens = []; stat.exits = []; stat.ports = []; stat.sp = [];
  var doorB = [null, null, null], ROT = [0, -Math.PI / 2, Math.PI, Math.PI / 2];
  var local = function (x, y, dir) { return new THREE.Matrix4().makeRotationZ(ROT[dir]).setPosition(x + .5, -y - .5, 0); };
  var cone = new THREE.ConeGeometry(.17, .72, 4, 1), coneT = new THREE.ConeGeometry(.06, .25, 4, 1);
  for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
    t = at(x, y); if (t === TL.E || t === TL.WALL || t === TL.TRACK) continue;
    var cX = x + .5, cY = -y - .5, idx = y * W + x, m, ch = L.ch[idx];
    if (t === TL.SPIKE) {
      m = local(x, y, attach(L, tiles, x, y)); b.geo(new THREE.BoxGeometry(1, .08, 1.5), m.clone().multiply(M4(0, -.46, -.4)), '#4a2530');
      for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) { var sx = -.33 + i * .33, sz = .1 - j * .42; b.geo(cone, m.clone().multiply(M4(sx, -.1, sz, 0, .785)), j ? '#a03040' : '#e84050', j ? .1 : .3); b.geo(coneT, m.clone().multiply(M4(sx, .145, sz, 0, .785)), '#ffd0c0', .8); }
      stat.sp.push([cX, cY]);
    } else if (t === TL.GLASS) {
      tr.box(cX, cY, -.35, .96, .96, 1.5, '#a8e6ff', .2, 1); var gc = '#d8f6ff';
      [-.47, .47].forEach(function (o) { b.box(cX + o, cY, .4, .05, 1, .05, gc, .7); b.box(cX, cY + o, .4, 1, .05, .05, gc, .7); });
    } else if (t === TL.GRATE) {
      for (i = 0; i < 4; i++) { b.box(cX - .375 + i * .25, cY, .3, .07, 1, .07, '#9fc0d8'); b.box(cX, cY - .375 + i * .25, .24, 1, .07, .07, '#7f9fb8'); b.box(cX - .375 + i * .25, cY, -.7, .07, 1, .07, '#56718a'); b.box(cX, cY - .375 + i * .25, -.7, 1, .07, .07, '#56718a'); }
      for (i = 0; i < 2; i++) for (j = 0; j < 2; j++) b.box(cX - .46 + i * .92, cY - .46 + j * .92, -.35, .08, .08, 1.5, '#6d8aa4');
    } else if (t === TL.CW || t === TL.CCW) {
      var s = t === TL.CW ? 1 : -1; b.box(cX, cY, -.35, .98, .98, 1.72, '#2c3642'); b.box(cX, cY, .53, .7, .7, .06, '#46566a'); b.geo(new THREE.CylinderGeometry(.24, .24, .08, 14), M4(cX, cY, .57, 1.5708), '#ffc800', .25); b.geo(new THREE.CylinderGeometry(.1, .1, .1, 10), M4(cX, cY, .58, 1.5708), '#2c3642');
      var q = .5, zz0 = .5, zz1 = ZB, sc = '#39434f', w0 = 1 * s, w1 = 2 * s; // u runs along the clockwise direction
      if (!blk(x, y - 1)) b.quad([x, -y + .01, zz0], [x + 1, -y + .01, zz0], [x + 1, -y + .01, zz1], [x, -y + .01, zz1], [0, 1, 0], sc, 0, 2, [[0, w0], [1, w0], [1, w1], [0, w1]]);
      if (!blk(x, y + 1)) b.quad([x + 1, -y - 1.01, zz0], [x, -y - 1.01, zz0], [x, -y - 1.01, zz1], [x + 1, -y - 1.01, zz1], [0, -1, 0], sc, 0, 2, [[0, w0], [1, w0], [1, w1], [0, w1]]);
      if (!blk(x + 1, y)) b.quad([x + 1.01, -y, zz0], [x + 1.01, -y - 1, zz0], [x + 1.01, -y - 1, zz1], [x + 1.01, -y, zz1], [1, 0, 0], sc, 0, 2, [[0, w0], [1, w0], [1, w1], [0, w1]]);
      if (!blk(x - 1, y)) b.quad([x - .01, -y - 1, zz0], [x - .01, -y, zz0], [x - .01, -y, zz1], [x - .01, -y - 1, zz1], [-1, 0, 0], sc, 0, 2, [[0, w0], [1, w0], [1, w1], [0, w1]]);
      // arrows on the front face so the direction reads at a glance
      [0, 1, 2, 3].forEach(function (k) { b.geo(new THREE.ConeGeometry(.08, .15, 3), M4(cX, cY, .57).multiply(new THREE.Matrix4().makeRotationZ(-k * 1.5708)).multiply(M4(0, .4, 0, 0, 0, s > 0 ? -1.5708 : 1.5708)), '#ffc800', .9); });
    } else if (t === TL.DOOR) {
      var db = doorB[ch] || (doorB[ch] = new Builder()), dc = CH[ch]; db.box(cX, cY, -.4, .84, 1, 1.5, mixc(dc, '#1a2230', .68)); for (i = -1; i < 2; i++) db.box(cX + i * .27, cY, .36, .1, .9, .08, dc, .95); db.box(cX, cY, .34, .9, .06, .06, mixc(dc, '#ffffff', .3), .6);
      [-.46, .46].forEach(function (o) { b.box(cX + o, cY, ZB + .2, .05, 1, .06, dc, .8); });
    } else if (t === TL.PLATE) {
      m = local(x, y, attach(L, tiles, x, y)); b.geo(new THREE.BoxGeometry(.94, .12, 1.1), m.clone().multiply(M4(0, -.44, -.05)), '#4a5868');
      var pm = new THREE.Mesh(new Builder().rbox(0, 0, 0, .74, .16, .84, .05, CH[ch], .75).build(), mat({})); pm.userData = { ch: ch, m: m, on: 0 }; dyn.add(pm); stat.plates.push(pm);
    } else if (t === TL.SWITCH) {
      var sm = new THREE.Mesh(new Builder().geo(new THREE.OctahedronGeometry(.25), null, CH[ch], .8).build(), mat({})); sm.position.set(cX, cY, 0); sm.userData = { ch: ch }; dyn.add(sm); stat.sw.push(sm);
      b.geo(new THREE.TorusGeometry(.36, .035, 6, 22), M4(cX, cY, 0), CH[ch], .7); b.box(cX, cY, -.75, .1, .1, 1.4, '#5a6a7c');
    } else if (t === TL.LOCK) {
      tr.quad([x, -y - 1, ZB + .16], [x + 1, -y - 1, ZB + .16], [x + 1, -y, ZB + .16], [x, -y, ZB + .16], [0, 0, 1], '#9b7bff', .34, 2); tr.quad([x, -y - 1, .3], [x + 1, -y - 1, .3], [x + 1, -y, .3], [x, -y, .3], [0, 0, 1], '#9b7bff', .09, 0);
      if (at(x - 1, y) !== TL.LOCK) b.box(x + .02, cY, .3, .04, 1, .04, '#b8a0ff', 1); if (at(x + 1, y) !== TL.LOCK) b.box(x + .98, cY, .3, .04, 1, .04, '#b8a0ff', 1); if (at(x, y - 1) !== TL.LOCK) b.box(cX, -y - .02, .3, 1, .04, .04, '#b8a0ff', 1); if (at(x, y + 1) !== TL.LOCK) b.box(cX, -y - .98, .3, 1, .04, .04, '#b8a0ff', 1);
    } else if (t === TL.FIELD) {
      [.25, -.5].forEach(function (z) { tr.quad([x, -y - 1, z], [x + 1, -y - 1, z], [x + 1, -y, z], [x, -y, z], [0, 0, 1], '#ff78dc', .6, 3, [[0, 0], [1, 0], [1, 1], [0, 1]]); });
      [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(function (o) { if (blk(x + o[0], y - o[1])) b.box(cX + o[0] * .46, cY + o[1] * .46, -.2, o[0] ? .08 : 1, o[1] ? .08 : 1, 1, '#ff78dc', .7); });
    } else if (t === TL.PORTAL) {
      var pcol = PORT[L.pid[idx]]; b.geo(new THREE.TorusGeometry(.47, .07, 8, 28), M4(cX, cY, .05), pcol, .75); b.geo(new THREE.TorusGeometry(.5, .05, 6, 24), M4(cX, cY, -.25), mixc(pcol, '#202838', .6));
      tr.quad([cX - .46, cY - .46, .03], [cX + .46, cY - .46, .03], [cX + .46, cY + .46, .03], [cX - .46, cY + .46, .03], [0, 0, 1], pcol, 1, 4, [[-1, -1], [1, -1], [1, 1], [-1, 1]]); stat.ports.push([cX, cY, pcol]);
    } else if (t === TL.EXIT) {
      var gr = '#39ff7a'; m = local(x, y, attach(L, tiles, x, y)); [-.45, .45].forEach(function (o) { b.box(cX + o, cY, -.3, .1, 1, 1.3, '#3a5a4a'); b.box(cX, cY + o, -.3, 1, .1, 1.3, '#3a5a4a'); b.box(cX + o, cY, .37, .07, 1, .05, gr, .9); b.box(cX, cY + o, .37, 1, .07, .05, gr, .9); });
      b.box(cX, cY, -.95, .8, .8, .1, '#1f4a34'); b.geo(new THREE.TorusGeometry(.24, .05, 6, 4), M4(cX, cY, -.86), gr, 1); tr.quad([x + .1, -y - .9, .1], [x + .9, -y - .9, .1], [x + .9, -y - .1, .1], [x + .1, -y - .1, .1], [0, 0, 1], gr, .4, 5, [[0, 0], [1, 0], [1, 1], [0, 1]]); stat.exits.push([cX, cY]);
    } else if (t === TL.EMIT || t === TL.EMIT_A || t === TL.EMIT_B) {
      var em = null; for (i = 0; i < L.emitters.length; i++) if (L.emitters[i].x === x && L.emitters[i].y === y) em = L.emitters[i];
      var dd = DIRS[em ? em.d : 0]; b.box(cX, cY, -.35, .98, .98, 1.72, '#5c3040'); b.box(cX, cY, .53, .76, .76, .08, t === TL.EMIT ? '#a03048' : '#ffb03c', 0, t === TL.EMIT ? 0 : 3); b.geo(new THREE.CylinderGeometry(.2, .26, .2, 12), M4(cX + dd[0] * .5, cY - dd[1] * .5, 0, 0, 0, dd[0] ? 1.5708 : 0), '#30202a');
      var lm = new THREE.Mesh(new Builder().geo(new THREE.SphereGeometry(.17, 12, 8), null, '#ff4058', 1).build(), mat({})); lm.position.set(cX + dd[0] * .56, cY - dd[1] * .56, 0); lm.userData = { t: t }; dyn.add(lm); stat.lens.push(lm);
    }
  }
  L.plats.forEach(function (p) { if (!p.dx && !p.dy) return; var ax = (p.x + p.w / 2) / T, ay = -(p.y + p.h / 2) / T, bx = ax + p.dx / T, by = ay - p.dy / T; b.box((ax + bx) / 2, (ay + by) / 2, ZB + .2, Math.abs(bx - ax) + .16, Math.abs(by - ay) + .16, .1, '#8aa4bc'); [[ax, ay], [bx, by]].forEach(function (c) { b.geo(new THREE.CylinderGeometry(.2, .2, .16, 12), M4(c[0], c[1], ZB + .22, 1.5708), th.accent, .4); }); });
  stat.mesh = new THREE.Mesh(b.build(), mSolid); room.add(stat.mesh); stat.tris = b.p.length / 9;
  if (tr.p.length) { stat.tr = new THREE.Mesh(tr.build(), mTrans); stat.tr.renderOrder = 3; room.add(stat.tr); }
  stat.doors = doorB.map(function (q) { if (!q) return null; var me = new THREE.Mesh(q.build(), mat({})); dyn.add(me); me.userData.k = 0; return me; });
  var cg = crateGeo(th); stat.boxes = L.boxes ? L.boxes.map(function () { var me = new THREE.Mesh(cg, mSolid); dyn.add(me); return me; }) : null; stat.cg = cg;
  stat.plats = L.plats.map(function (p) { var w = p.w / T, h = p.h / T, q = new Builder(); q.rbox(0, 0, -.1, w, h, 1.1, .1, mixc(th.front, '#ffffff', .15)); q.box(0, h / 2 - .02, -.1, w - .2, .05, .9, '#2bc4ff', .8); q.box(0, -h / 2 + .02, -.1, w - .2, .05, .9, '#2bc4ff', .8); q.box(0, 0, .46, w - .25, .12, .05, '#2bc4ff', .95); q.box(0, 0, .45, w - .1, h - .3, .03, '#1c2c40'); var me = new THREE.Mesh(q.build(), mSolid); dyn.add(me); return me; });
  var chg = new Builder(); chg.box(0, 0, 0, .34, .34, .12, '#ffc800', .55); chg.box(0, 0, .07, .16, .16, .03, '#fff6c0', 1); chg.box(0, 0, -.07, .16, .16, .03, '#fff6c0', 1); for (i = -1; i < 2; i++) { chg.box(i * .1, .2, 0, .04, .08, .06, '#fff0a0', .8); chg.box(i * .1, -.2, 0, .04, .08, .06, '#fff0a0', .8); chg.box(.2, i * .1, 0, .08, .04, .06, '#fff0a0', .8); chg.box(-.2, i * .1, 0, .08, .04, .06, '#fff0a0', .8); }
  var cgeo = chg.build(); stat.chips = L.chips.map(function (c) { var me = new THREE.Mesh(cgeo, mat({})); me.position.set(c.x + .5, -c.y - .5, 0); dyn.add(me); return me; });
}
function clearRoom() {
  if (stat.mesh) { room.remove(stat.mesh); stat.mesh.geometry.dispose(); } if (stat.tr) { room.remove(stat.tr); stat.tr.geometry.dispose(); }
  if (dyn) { room.remove(dyn); dyn.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material && o.material !== mSolid) o.material.dispose(); }); } dyn = new THREE.Group(); room.add(dyn); stat = {};
}

/* ---------------- frame ---------------- */
var gN = 0, sN = 0;
function addGlow(x, y, z, s, c, a) { if (gN >= 160) return; c = H3(c); tmpM.makeScale(s, s, 1).setPosition(x, y, z); glow.setMatrixAt(gN, tmpM); glow.userData.a.setXYZW(gN++, c[0], c[1], c[2], a); }
function addShade(x, y, z, rotG, sx, sz, c, a) { if (sN >= 24) return; tmpE.set(-Math.PI / 2, 0, rotG, 'ZXY'); tmpQ.setFromEuler(tmpE); tmpM.compose(tmpV.set(x, y, z), tmpQ, tmpS.set(sx, sz, 1)); shades.setMatrixAt(sN, tmpM); shades.userData.a.setXYZW(sN++, c[0], c[1], c[2], a); }
function setLight(i, x, y, z, c, k, fall) { c = H3(c); tmpV.set(x, y, z).applyMatrix4(room.matrixWorld).applyMatrix4(cam3.matrixWorldInverse); U.uPL.value[i].set(tmpV.x, tmpV.y, tmpV.z, fall); U.uPC.value[i].set(c[0] * k, c[1] * k, c[2] * k); }
function dropTo(w, x, y, g) { // distance (px) from a point to the surface gravity points at
  var L = w.L, d = DIRS[g]; for (var s = 0; s < 40 * T; s += 8) { var tx = Math.floor((x + d[0] * s) / T), ty = Math.floor((y + d[1] * s) / T); if (tx < 0 || ty < 0 || tx >= L.W || ty >= L.H) return s; var t = w.tiles[ty * L.W + tx]; if (FC.solidType(t) || t === TL.GRATE || (t === TL.DOOR && !w.open[L.ch[ty * L.W + tx]])) { var edge = d[0] > 0 ? tx * T - x : d[0] < 0 ? x - (tx + 1) * T : d[1] > 0 ? ty * T - y : y - (ty + 1) * T; return Math.max(0, edge); } } return 0;
}
var lastSkin = null, builtL = null, builtTh = null, builtSig = -1;
V.invalidate = function () { builtL = null; };
/* o: w, themeId, prev, alpha, time, dt, cam, m, botVis, skin, dying, hint, parts, reduce, chipsBefore, target ang, magnet */
V.render = function (o) {
  if (!V.ok) return;
  var w = o.w, L = w.L, th = THEMES[o.themeId] || THEMES.s1, a = o.alpha, pv = o.prev, i, time = o.time, cam = o.cam, lp = function (p, q) { return p + (q - p) * a; };
  var sig = 0; if (o.dirty || builtL !== L || builtTh !== th) { for (i = 0; i < w.tiles.length; i++) if (w.tiles[i] === TL.GLASS) sig += i * 7 + 1; if (builtL !== L || builtTh !== th || sig !== builtSig) { buildRoom(L, w.tiles, th, (L.W * 131 + L.H * 17 + L.chips.length * 5 + L.pid.length) | 0); builtL = L; builtTh = th; builtSig = sig; } }
  if (lastSkin !== o.skin) { if (bot) { room.remove(bot.g); bot.g.traverse(function (q) { if (q.geometry) q.geometry.dispose(); }); } bot = makeBot(o.skin, mat({ alpha: o.skin.ghost ? .72 : null })); room.add(bot.g); lastSkin = o.skin; }
  U.uT.value = time % 1000; tmpC.setHSL((time * .25) % 1, 1, .62); U.uPris.value.set(tmpC.r, tmpC.g, tmpC.b);
  var A = H3(th.amb[0]), G = H3(th.amb[1]); U.uSky.value.set(A[0] * .8, A[1] * .8, A[2] * .8); U.uGnd.value.set(G[0], G[1], G[2]);
  /* camera */
  var s = o.m.s * T, D = V.sh / s / 2 / TANH, dA = o.angLeft || 0, tw = o.reduce ? 0 : Math.sin(dA);
  D *= 1 + .1 * Math.abs(tw) + (o.reduce ? 0 : Math.max(0, Math.abs(dA) - 1.57) * .06);
  cam3.position.set(0, 0, D); cam3.updateMatrixWorld(); cam3.matrixWorldInverse.copy(cam3.matrixWorld).invert();
  outer.position.set((o.m.cx + cam.sx - V.sw / 2) / s, -(o.m.cy + cam.sy - V.sh / 2) / s, 0); outer.rotation.set(.13 + (o.tiltX || 0), tw * .3 + (o.tiltY || 0), 0); roll.rotation.z = -cam.ang; room.position.set(-cam.x / T, cam.y / T, 0); outer.updateMatrixWorld(true);
  var sk = sky(o.themeId in THEMES ? o.themeId : 's1', th); if (back.material.map !== sk) { back.material.map = sk; back.material.needsUpdate = true; }
  var bs = (D + 50) * TANH * 2 * Math.max(1, V.sw / V.sh) * 1.5; back.scale.set(bs, bs, 1); back.position.set(-cam.x / T * .15, cam.y / T * .15, -50); back.rotation.z = -cam.ang * 1 - time * .004;
  gN = sN = 0;
  /* tiles that move */
  for (i = 0; i < 3; i++) { var d = stat.doors[i]; if (!d) continue; d.userData.k += ((w.open[i] ? 1 : 0) - d.userData.k) * Math.min(1, o.dt * 11); d.position.z = -1.12 * d.userData.k; d.material.uniforms.uGlow.value = 1 - .75 * d.userData.k; d.visible = d.userData.k < .985; }
  for (i = 0; i < stat.plates.length; i++) { var p = stat.plates[i], u = p.userData; u.on += ((w.pressed[u.ch] ? 1 : 0) - u.on) * Math.min(1, o.dt * 18); p.matrixAutoUpdate = false; p.matrix.copy(u.m).multiply(tmpM.makeTranslation(0, -.33 - u.on * .07, -.05)); p.material.uniforms.uGlow.value = .5 + u.on * .8; if (u.on > .5) addGlow(p.matrix.elements[12], p.matrix.elements[13], .3, 1.4, CH[u.ch], .5); }
  for (i = 0; i < stat.sw.length; i++) { var q = stat.sw[i], son = w.tog[q.userData.ch]; q.rotation.y = time * (son ? 4 : 1.2); q.material.uniforms.uGlow.value = son ? 1.2 : .35; q.scale.setScalar(son ? 1.15 : 1); addGlow(q.position.x, q.position.y, .2, son ? 1.8 : 1.1, CH[q.userData.ch], son ? .7 : .3); }
  for (i = 0; i < stat.lens.length; i++) { q = stat.lens[i]; var on = FC.laserOn(w, q.userData.t, w.f), P = FC.P.LASER_PERIOD / 2, warn = !on && (w.f % P) > P - 24; q.material.uniforms.uGlow.value = on ? 1.2 : warn && (w.f >> 2 & 1) ? 1 : .15; if (on || warn) addGlow(q.position.x, q.position.y, .2, on ? 1.6 : .9, on ? '#ff4058' : '#ffb03c', .8); }
  for (i = 0; i < V.beams.length; i++) { var bm = V.beams[i], be = w.beams[i]; bm.visible = !!be; if (!be) continue; var bw = (be[2] - be[0]) / T, bh = (be[3] - be[1]) / T, hor = bw > bh, th2 = .11 + .025 * Math.sin(time * 50), bx = (be[0] + be[2]) / 2 / T, by = -(be[1] + be[3]) / 2 / T; bm.position.set(bx, by, 0); bm.scale.set(hor ? bw : th2, hor ? th2 : bh, th2); var ln = Math.max(bw, bh), nn = Math.min(24, Math.ceil(ln * 1.3)); for (var k = 0; k < nn; k++) { var f = (k + .5) / nn - .5; addGlow(bx + (hor ? f * ln : 0), by + (hor ? 0 : f * ln), .12, 1.25, '#ff2848', .95); } var ex = be[4]; addGlow(ex === 3 ? be[2] / T : ex === 1 ? be[0] / T : bx, ex === 0 ? -be[3] / T : ex === 2 ? -be[1] / T : by, .15, 1.1 + .3 * Math.sin(time * 40), '#ffb0a0', .9); }
  for (i = 0; i < stat.chips.length; i++) { var c = stat.chips[i]; c.visible = !w.chips[i]; if (!c.visible) continue; c.rotation.set(Math.sin(time + i) * .3, time * 2 + i, 0); c.position.z = Math.sin(time * 3 + i) * .06; var old = o.chipsBefore && o.chipsBefore[i]; c.material.uniforms.uGlow.value = old ? .3 : 1; addGlow(c.position.x, c.position.y, .15, 1.3, '#ffc800', old ? .22 : .55); }
  for (i = 0; i < stat.ports.length; i++) addGlow(stat.ports[i][0], stat.ports[i][1], .3, 2.1, stat.ports[i][2], .4);
  mTrans.uniforms.uCarry.value = w.carry ? 1 : 0;
  for (i = 0; i < stat.exits.length; i++) addGlow(stat.exits[i][0], stat.exits[i][1], .3, w.carry ? 2.8 + .5 * Math.sin(time * 5) : 1.8, '#39ff7a', w.carry ? .7 : .28);
  for (i = 0; i < stat.sp.length && i < 40; i++) addGlow(stat.sp[i][0], stat.sp[i][1], .4, 1.3, '#ff3040', .16);
  while (stat.plats.length > w.plats.length) dyn.remove(stat.plats.pop());
  for (i = 0; i < stat.plats.length; i++) { var pl = w.plats[i], pp = pv.pl[i] || [pl.x, pl.y]; stat.plats[i].position.set((lp(pp[0], pl.x) + pl.w / 2) / T, -(lp(pp[1], pl.y) + pl.h / 2) / T, 0); }
  if (!stat.boxes || stat.boxes.length < w.boxes.length) { stat.boxes = stat.boxes || []; while (stat.boxes.length < w.boxes.length) { var nb = new THREE.Mesh(stat.cg, mSolid); dyn.add(nb); stat.boxes.push(nb); } }
  var gd = DIRS[w.g], rG = o.botVis.ang;
  var ground = function (x, y, hh, size, mark) { var ds = dropTo(w, x, y, w.g); addShade((x + gd[0] * (ds - .6)) / T, -(y + gd[1] * (ds - .6)) / T, -.15, [0, -Math.PI / 2, Math.PI, Math.PI / 2][w.g], size * (1 + ds / 400), size * 1.1, mark && ds > 60 ? H3(th.trim) : [0, 0, 0], mark && ds > 60 ? .55 : clamp(.6 - ds / 500, .12, .6)); };
  for (i = 0; i < w.boxes.length; i++) { var bo = w.boxes[i], pb = pv.b[i] || [bo.x, bo.y], qx = lp(pb[0], bo.x), qy = lp(pb[1], bo.y); stat.boxes[i].position.set(qx / T, -qy / T, 0); if (i < 8) ground(qx, qy, 14, 1.25); }
  /* courier and package */
  var px = lp(pv.px, w.p.x), py = lp(pv.py, w.p.y), kx = lp(pv.kx, w.k.x), ky = lp(pv.ky, w.k.y), dy = o.dying, hidden = false;
  if (!dy) {
    var r = [gd[1], -gd[0]], vl = (w.p.vx * r[0] + w.p.vy * r[1]) / 196, gr = w.p.gr;
    poseBot(bot, px, py, o.botVis.ang, { sx: o.botVis.sx, sy: o.botVis.sy, facing: w.facing, time: time, dt: o.dt, blink: time % 3.7 < .12, carry: w.carry, walk: gr && Math.abs(vl) > .1 ? 1 : 0, lean: clamp(vl * .13, -.2, .2) }); bot.m.uniforms.uHit.value = 0; bot.m.uniforms.uAlpha.value = o.skin.ghost ? .72 : 1;
    if (bot.rim) addGlow(px / T, -py / T, -.5, 2.3, bot.rim, .3); ground(px, py, 11, .95, true);
  } else {
    var hs = dy.hist, uu = clamp(dy.t / dy.dur, 0, 1), hp = hs.length ? hs[Math.floor((1 - uu) * (hs.length - 1))] : [px, py, w.g]; px = hp[0]; py = hp[1];
    poseBot(bot, px, py, FC.ANG[hp[2]] + Math.sin(uu * 20) * .15, { time: time, dt: o.dt, sx: 1 + .2 * Math.sin(uu * 30) }); bot.m.uniforms.uHit.value = .5 * (1 - uu); if (o.reduce) bot.g.visible = false; addGlow(px / T, -py / T, .3, 3, '#ff3ccf', .8 * (1 - uu));
  }
  if (w.carry && !dy) { var bob = 23 + Math.sin(time * 6) * 1.1; kx = px - gd[0] * bob; ky = py - gd[1] * bob; pkg.scale.setScalar(.88); } else pkg.scale.setScalar(1);
  pkg.visible = !(dy && (w.dead === 'pkglaser' || w.dead === 'pkgcrush')); pkg.position.set(kx / T, -ky / T, .02); pkg.rotation.set(0, w.carry ? time * 1.2 : time * .5, rG); addGlow(kx / T, -ky / T, .3, 1.7 + .25 * Math.sin(time * 5), '#ff3ccf', .6);
  if (!w.carry) { ground(kx, ky, 7, .7); if (Math.abs(w.k.vx) + Math.abs(w.k.vy) > 150) trailPts.push([kx, ky]); else trailPts.shift(); if (trailPts.length > 12) trailPts.shift(); for (i = 0; i < trailPts.length; i++) addGlow(trailPts[i][0] / T, -trailPts[i][1] / T, 0, .4 + i * .05, '#ff3ccf', i / 24); } else trailPts.length = 0;
  /* hint ghost */
  var hw = o.hint && o.hint.w; ghostBot.g.visible = ghostPkg.visible = false;
  if (hw) {
    poseBot(ghostBot, lp(o.hint.prevx, hw.p.x), lp(o.hint.prevy, hw.p.y), FC.ANG[hw.g], { facing: hw.facing, time: time, dt: o.dt, carry: hw.carry }); var hd = DIRS[hw.g]; ghostPkg.visible = true; if (hw.carry) ghostPkg.position.set((hw.p.x - hd[0] * 23) / T, -(hw.p.y - hd[1] * 23) / T, 0); else ghostPkg.position.set(hw.k.x / T, -hw.k.y / T, 0);
    var trl = o.hint.trail; for (i = 0; i < trl.length; i += 2) addGlow(trl[i][0] / T, -trl[i][1] / T, 0, .35, '#2bc4ff', .5 * i / trl.length);
  }
  V.ring.visible = !!o.magnet; if (o.magnet) { V.ring.position.set(px / T, -py / T, 0); V.ring.scale.setScalar(o.magnet / T * (1 + .03 * Math.sin(time * 6))); V.ring.material.color.set('#ffc800'); V.ring.material.opacity = .22; }
  /* particles */
  var n = 0, ps = o.parts; for (i = 0; i < ps.length && n < 260; i++) { var pa = ps[i]; if (!pa.on) continue; var la = pa.life / pa.max, sz = pa.size / T * (.4 + .9 * la) * (pa.kind === 2 ? 1.4 : 1.15); tmpE.set(pa.life * 7 + i, pa.life * 9, i, 'XYZ'); tmpQ.setFromEuler(tmpE); tmpM.compose(tmpV.set(pa.x / T, -pa.y / T, Math.sin(i * 12.9) * .45), tmpQ, tmpS.set(sz, sz, pa.kind === 2 ? sz * .2 : sz)); puffs.setMatrixAt(n, tmpM); var pcx = H3(pa.col.length === 7 ? pa.col : '#ffffff'); tmpC.r = pcx[0]; tmpC.g = pcx[1]; tmpC.b = pcx[2]; puffs.setColorAt(n++, tmpC); }
  puffs.count = n; if (n) { puffs.instanceMatrix.needsUpdate = true; puffs.instanceColor.needsUpdate = true; }
  glow.count = gN; glow.instanceMatrix.needsUpdate = true; glow.userData.a.needsUpdate = true; shades.count = sN; shades.instanceMatrix.needsUpdate = true; shades.userData.a.needsUpdate = true;
  /* lights */
  setLight(0, px / T, -py / T, 1.2, bot.rim || [U.uPris.value.x, U.uPris.value.y, U.uPris.value.z], .55, .35); setLight(1, kx / T, -ky / T, .7, '#ff3ccf', .7, .55);
  if (stat.exits.length) setLight(2, stat.exits[0][0], stat.exits[0][1], .7, '#39ff7a', w.carry ? 1.1 : .5, .4); else U.uPC.value[2].set(0, 0, 0);
  if (w.beams[0]) setLight(3, (w.beams[0][0] + w.beams[0][2]) / 2 / T, -(w.beams[0][1] + w.beams[0][3]) / 2 / T, .5, '#ff2848', .7, .35); else if (stat.ports.length) setLight(3, stat.ports[0][0], stat.ports[0][1], .7, stat.ports[0][2], .7, .4); else U.uPC.value[3].set(0, 0, 0);
  gl.render(scene, cam3);
};
V.project = function (x, y, z) { tmpV.set(x / T, -y / T, z == null ? .6 : z).applyMatrix4(room.matrixWorld).project(cam3); return [(tmpV.x + 1) / 2 * V.sw, (1 - tmpV.y) / 2 * V.sh]; };
V.info = function () { return { calls: gl.info.render.calls, tris: gl.info.render.triangles, scale: V.scale }; };

/* a still of one courier for the skins page */
var shotS, shotC, rt;
V.skinShot = function (skin, canvas, yaw, dim) {
  if (!V.ok) return false; var S = 256;
  if (!shotS) { shotS = new THREE.Scene(); shotC = new THREE.PerspectiveCamera(28, 1, .1, 20); shotC.position.set(0, .35, 3); shotC.lookAt(0, .1, 0); shotC.updateMatrixWorld(); rt = new THREE.WebGLRenderTarget(S, S); }
  var B = makeBot(skin, mat({})); B.face = yaw; poseBot(B, 0, 0, 0, { facing: yaw, time: 0, carry: true, dt: 1 }); var pk = new THREE.Mesh(pkg.geometry, mSolid); pk.position.set(0, .73, 0); pk.rotation.y = .6; pk.scale.setScalar(.88); shotS.add(B.g, pk);
  U.uSky.value.set(.95, .98, 1.05); U.uGnd.value.set(.4, .42, .5); for (var i = 0; i < 4; i++) U.uPC.value[i].set(0, 0, 0); tmpC.setHSL(.8, 1, .62); U.uPris.value.set(tmpC.r, tmpC.g, tmpC.b);
  gl.setClearColor(0, 0); gl.setRenderTarget(rt); gl.clear(); gl.render(shotS, shotC); var px = new Uint8Array(S * S * 4); gl.readRenderTargetPixels(rt, 0, 0, S, S, px); gl.setRenderTarget(null); gl.setClearColor(0x05070c, 1);
  shotS.remove(B.g, pk); B.g.traverse(function (q) { if (q.geometry) q.geometry.dispose(); }); B.m.dispose();
  var c = document.createElement('canvas'); c.width = c.height = S; var g = c.getContext('2d'), im = g.createImageData(S, S); for (var y = 0; y < S; y++) im.data.set(px.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4); g.putImageData(im, 0, 0);
  var k = canvas.getContext('2d'); k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, canvas.width, canvas.height); k.globalAlpha = dim ? .8 : 1; k.drawImage(c, 0, 0, canvas.width, canvas.height); k.globalAlpha = 1; return true;
};
V.THEMES = THEMES;
return V;
})();
