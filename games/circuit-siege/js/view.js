'use strict';
/* Circuit Siege: the 3D board. Everything here only reads G. */
const V = (() => {
  const T = THREE, M4 = new T.Matrix4(), Q = new T.Quaternion(), E3 = new T.Euler(), P3 = new T.Vector3(), S3 = new T.Vector3(), C1 = new T.Color(), C2 = new T.Color();
  let ren, scene, cam, W = 1, H = 1, board3 = null, quality = 2, reduce = false;
  const SKINS = {
    green: { a: '#0f7a4d', b: '#0a5a39', trace: '#f0bd4a', edge: '#b9924a', silk: '#d9f7e6', bg: ['#2f4a52', '#101a20'] },
    blue: { a: '#1661b3', b: '#0e4687', trace: '#f4c65a', edge: '#9a8a5a', silk: '#dcecff', bg: ['#33415e', '#10151f'] },
    purple: { a: '#6a35a6', b: '#4a2179', trace: '#f7c95e', edge: '#97834f', silk: '#f0e2ff', bg: ['#43375c', '#16111f'] },
    red: { a: '#b23434', b: '#852323', trace: '#f8cf66', edge: '#a8854a', silk: '#ffe6df', bg: ['#54383c', '#1c1214'] },
    black: { a: '#2a2f3a', b: '#1b1f27', trace: '#eab54a', edge: '#7a6a45', silk: '#cfd8e6', bg: ['#4a5468', '#171b24'] },
    white: { a: '#dfe6ea', b: '#c3cdd4', trace: '#c98f2b', edge: '#b9a071', silk: '#55626e', bg: ['#5b7285', '#1f2a33'] }
  };

  /* ---- geometry baking: many primitives, one draw call ---- */
  function bake(list) {
    const pos = [], nor = [], col = [];
    for (const [g0, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx] of list) {
      const g = g0.index ? g0.toNonIndexed() : g0.clone();
      g.applyMatrix4(M4.compose(P3.set(x, y, z), Q.setFromEuler(E3.set(rx, ry, rz)), S3.set(sx, sy, sz))); g.computeVertexNormals();
      C1.set(c); const p = g.attributes.position.array, n = g.attributes.normal.array;
      for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); } for (let i = 0; i < p.length / 3; i++) col.push(C1.r, C1.g, C1.b);
    }
    const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); o.setAttribute('color', new T.Float32BufferAttribute(col, 3)); return o;
  }
  const box = (w, h, d) => new T.BoxGeometry(w, h, d), cyl = (a, b, h, n = 10) => new T.CylinderGeometry(a, b, h, n), sph = (r, a = 10, b = 7) => new T.SphereGeometry(r, a, b), tor = (r, t, a = 6, b = 14) => new T.TorusGeometry(r, t, a, b), cone = (r, h, n = 8) => new T.ConeGeometry(r, h, n), ico = r => new T.IcosahedronGeometry(r, 0), oct = r => new T.OctahedronGeometry(r, 0);
  const lit = new T.MeshLambertMaterial({ vertexColors: true }), glow = new T.MeshBasicMaterial({ vertexColors: true });

  /* ---- towers: oversized electronic parts ---- */
  const cache = {};
  function towerGeo(k, lv, sp) {
    const id = k + lv + sp; if (cache[id]) return cache[id];
    const T_ = TOWERS[k], c = T_.color, gold = '#f3c654', dark = '#232831', steel = '#c9d2dc', base = [], bg = [], head = [], hg = [], n = Math.min(lv, 3), big = lv === 4;
    base.push([box(.82, .12, .82), dark, 0, .06, 0], [box(.7, .05, .7), big ? gold : '#39404d', 0, .145, 0]);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) base.push([box(.08, .05, .1), gold, -.3 + i * .2, .025, s * .45]);
    for (let i = 0; i < n; i++) bg.push([box(.1, .03, .05), big ? '#fff3b0' : c, -.13 + i * .13, .18, .32]);
    if (k === 'pulse') { base.push([cyl(.22, .26, .16), steel, 0, .24, 0]); head.push([cyl(.05, .05, .3, 6), steel, .1, .46, .07], [cyl(.05, .05, .3, 6), steel, .1, .46, -.07], [cyl(.24, .24, .06, 14), steel, 0, .42, 0]);
      if (sp === 0) { for (let i = 0; i < 3; i++) hg.push([sph(.12), c, .12, .6, -.18 + i * .18]); head.push([box(.3, .1, .6), steel, 0, .52, 0]); } else { head.push([cyl(.13, .17, .5, 12), '#1d6fa3', .16, .6, 0, 0, 0, -Math.PI / 2]); hg.push([sph(.17 + n * .02), sp === 1 ? '#ffffff' : c, .34 + (sp === 1 ? .16 : 0), .6, 0]); if (sp === 1) head.push([cyl(.09, .12, .4), steel, .5, .6, 0, 0, 0, -Math.PI / 2]); if (n > 1) head.push([box(.3, .06, .4), steel, -.06, .76, 0]); } }
    if (k === 'burn') { base.push([box(.56, .14, .56), '#6d4a3a', 0, .24, 0]); for (let i = 0; i < 4 + (big ? 2 : 0); i++) hg.push([tor(.2 + (i % 2) * .03, .035, 5, 14), i % 2 ? '#ffd27a' : c, 0, .36 + i * .085, 0, Math.PI / 2]); head.push([cyl(.09, .11, .5 + (big ? .15 : 0)), '#4a3026', 0, .52, 0]); for (const a of [0, 1, 2, 3]) base.push([box(.07, .3 + n * .05, .07), '#8b5b45', Math.cos(a * 1.571 + .785) * .34, .3, Math.sin(a * 1.571 + .785) * .34]); if (sp === 1) hg.push([cone(.2, .35), '#ffb35a', 0, .98, 0]); }
    if (k === 'cryo') { for (let i = 0; i < 6; i++) base.push([box(.66, .2 + n * .05, .035), steel, 0, .28, -.28 + i * .112]); base.push([tor(.3, .04, 5, 16), sp >= 0 ? '#e6fbff' : '#4b9cc4', 0, .5 + n * .03, 0, Math.PI / 2]); for (let i = 0; i < 5 + (big ? 2 : 0); i++) { const a = i / (5 + (big ? 2 : 0)) * 6.283; head.push([box(.24, .02, .11), c, Math.cos(a) * .15, .52 + n * .03, Math.sin(a) * .15, .5, -a, 0]); } hg.push([cyl(.06, .06, .08), '#e6fbff', 0, .54 + n * .03, 0]); }
    if (k === 'arc') { const h = .45 + n * .08; base.push([cyl(.13, .2, h, 12), '#c77b3c', 0, .16 + h / 2, 0]); for (let i = 0; i < 4 + n; i++) base.push([tor(.16 - i * .008, .022, 5, 12), '#f2a65a', 0, .24 + i * (h / (4 + n)), 0, Math.PI / 2]); base.push([tor(.21 + n * .02, .06, 7, 16), steel, 0, .2 + h, 0, Math.PI / 2]); hg.push([sph(.1 + n * .012), sp === 1 ? '#ffb3f3' : '#e4d8ff', 0, .28 + h, 0]); if (sp === 0) for (let i = 0; i < 4; i++) hg.push([sph(.06), c, Math.cos(i * 1.571) * .28, .3 + h, Math.sin(i * 1.571) * .28]); }
    if (k === 'mortar') { base.push([cyl(.33, .33, .12, 14), steel, 0, .22, 0]); const N = sp === 0 ? 4 : 1; for (let i = 0; i < N; i++) { const z = N > 1 ? (i % 2 - .5) * .28 : 0, x = N > 1 ? (i > 1 ? .13 : -.13) : 0, r = N > 1 ? .13 : .2 + n * .02 + (sp === 1 ? .06 : 0); head.push([cyl(r, r, .55, 14), '#28324e', x, .5, z, 0, 0, -.35], [cyl(r * 1.02, r * 1.02, .1, 14), c, x - .05, .38, z, 0, 0, -.35]); hg.push([cyl(r * .75, r * .75, .02, 14), '#fff1b0', x + .097, .762, z, 0, 0, -.35]); } }
    if (k === 'prism') { base.push([cyl(.16, .28, .2, 6), steel, 0, .26, 0]); const r = .2 + n * .02; if (sp === 1) for (let i = 0; i < 3; i++) hg.push([oct(.16), ['#ffb3d9', c, '#ffd0a8'][i], Math.cos(i * 2.094) * .18, .62, Math.sin(i * 2.094) * .18, 0, 0, 0, 1, 1.5, 1]); else hg.push([oct(r), c, 0, .66, 0, 0, 0, 0, 1, 1.6, 1], [oct(r * .55), '#ffe3f2', 0, .66, 0, 0, .7, 0, 1, 1.9, 1]); if (big) head.push([tor(.34, .03, 5, 18), gold, 0, .66, 0, Math.PI / 2]); }
    if (k === 'rail') { base.push([cyl(.24, .3, .18, 8), steel, 0, .25, 0]); const L = .8 + n * .1 + (sp === 0 ? .25 : 0); for (const z of [-.11, .11]) head.push([box(L, .11, .07), '#e8eef4', .18, .48, z]); head.push([box(.34, .24, .38), '#2f6b45', -.2, .47, 0]); for (let i = 0; i < 3 + n; i++) hg.push([box(.05, .05, .13), sp === 0 ? '#eaff9a' : c, i * .13, .48, 0]); if (sp === 1) { for (const z of [-.11, .11]) head.push([box(L, .09, .06), '#e8eef4', .18, .68, z]); hg.push([box(L * .7, .04, .1), '#9dffe0', .18, .68, 0]); } }
    if (k === 'miner') { base.push([box(.6, .18, .6), '#1b1f27', 0, .25, 0], [box(.42, .04, .42), gold, 0, .35, 0]); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) base.push([box(.06, .16, .06), gold, s * .33, .22, -.2 + i * .2]); head.push([cyl(.17 + n * .02, .17 + n * .02, .05, 18), '#ffd75e', 0, .66, 0, Math.PI / 2], [cyl(.11, .11, .07, 18), '#c8871e', 0, .66, 0, Math.PI / 2]); if (big) hg.push([tor(.27, .02, 4, 18), '#fff0a8', 0, .66, 0]); }
    return cache[id] = { base: bake(base), bg: bake(bg), head: head.length ? bake(head) : null, hg: hg.length ? bake(hg) : null };
  }
  function towerObj(k, lv, sp) {
    const g = towerGeo(k, lv, sp), o = new T.Group(); o.add(new T.Mesh(g.base, lit), new T.Mesh(g.bg, glow)); const h = new T.Group(); if (g.head) h.add(new T.Mesh(g.head, lit)); if (g.hg) h.add(new T.Mesh(g.hg, glow)); o.add(h); o.userData.head = h; o.userData.key = k + lv + sp; return o;
  }

  /* ---- viruses: chunky bugs ---- */
  function foeGeo(k) {
    const F = FOES[k], c = F.color, d = '#' + new T.Color(c).multiplyScalar(.45).getHexString(), w = '#ffffff', b = '#15181f', L = [];
    const eyes = (x, y, z, r) => { for (const s of [-1, 1]) L.push([sph(r, 7, 5), w, x, y, s * z], [sph(r * .55, 6, 4), b, x + r * .62, y, s * z]); };
    const legs = (n, len, y) => { for (let i = 0; i < n; i++) for (const s of [-1, 1]) L.push([box(.08, .5, .08), d, -.45 + i * (.9 / (n - 1)), y, s * len, s * .7, 0, 0]); };
    if (k === 'worm') { for (let i = 0; i < 4; i++) L.push([sph(.52 - i * .07), i % 2 ? d : c, .5 - i * .52, .5, 0]); eyes(.85, .68, .24, .16); for (const s of [-1, 1]) L.push([cyl(.03, .03, .4, 5), d, .6, 1.1, s * .2, 0, 0, -.3]); }
    else if (k === 'packet') { L.push([cone(.6, 1.7, 4), c, .1, .5, 0, 0, 0, -Math.PI / 2], [box(.5, .7, .08), d, -.55, .7, 0], [box(.5, .08, 1.3), d, -.55, .45, 0]); eyes(.45, .75, .22, .13); }
    else if (k === 'trojan' ) { L.push([box(1.5, .7, 1.2), c, 0, .7, 0], [box(1.7, .22, 1.4), '#8d98a8', 0, 1.1, 0], [box(.25, .8, 1.35), '#8d98a8', .8, .7, 0], [cone(.18, .5, 6), '#e4e9f0', 0, 1.4, 0]); legs(4, .7, .35); eyes(.94, .85, .28, .15); }
    else if (k === 'swarm') { L.push([ico(.7), c, 0, .6, 0]); eyes(.45, .8, .25, .18); }
    else if (k === 'split' || k === 'shard') { for (const [x, z] of k === 'split' ? [[.35, 0], [-.3, .4], [-.3, -.4]] : [[0, 0]]) L.push([ico(k === 'split' ? .58 : .8), c, x, .6, z]); if (k === 'split') L.push([ico(.3), d, -.05, 1.1, 0]); eyes(.75, .8, .22, .16); }
    else if (k === 'stealth') { L.push([cone(.7, 1.3, 7), c, 0, .75, 0], [sph(.5), c, 0, .95, 0]); eyes(.4, 1.0, .2, .14); for (let i = 0; i < 5; i++) L.push([cone(.18, .4, 5), d, Math.cos(i * 1.257) * .5, .2, Math.sin(i * 1.257) * .5, Math.PI]); }
    else if (k === 'shield') { L.push([oct(.75), c, 0, .75, 0], [tor(.85, .08, 5, 16), w, 0, .75, 0, Math.PI / 2]); eyes(.5, .85, .22, .15); }
    else if (k === 'healer') { L.push([sph(.65), w, 0, .7, 0], [box(.95, .25, .28), c, 0, 1.25, 0], [box(.28, .25, .95), c, 0, 1.25, 0]); legs(3, .55, .3); eyes(.55, .75, .24, .15); }
    else { L.push([sph(.8, 12, 9), c, 0, .85, 0, 0, 0, 0, 1.15, .85, 1], [sph(.5), d, -.75, .7, 0], [box(.3, .12, .9), b, .72, .55, 0]); for (let i = 0; i < 5; i++) L.push([cone(.16, .5, 5), i % 2 ? w : d, -.5 + i * .25, 1.55 - Math.abs(i - 2) * .07, 0]); legs(4, .85, .4); eyes(.72, 1.05, .32, .2); if (k !== 'boss1') L.push([tor(1.05, .07, 5, 20), k === 'boss2' ? '#ffd0f0' : '#fff3b0', 0, .85, 0, Math.PI / 2]); if (k === 'boss3') for (const s of [-1, 1]) L.push([cone(.16, .8, 5), '#fff3b0', .2, 1.75, s * .4, s * .5]); }
    return bake(L);
  }

  /* ---- instanced pools ---- */
  function pool(g, m, n) { const o = new T.InstancedMesh(g, m, n); o.count = 0; o.frustumCulled = false; o.setColorAt(0, C1.set('#fff')); o.instanceColor.setUsage(T.DynamicDrawUsage); o.instanceMatrix.setUsage(T.DynamicDrawUsage); o.max = n; scene.add(o); return o; }
  function put(o, x, y, z, ry, sx, sy, sz, r, g, b, q) { const i = o.count; if (i >= o.max) return; o.count++; o.setMatrixAt(i, M4.compose(P3.set(x, y, z), q || Q.setFromEuler(E3.set(0, ry, 0)), S3.set(sx, sy, sz))); o.instanceColor.setXYZ(i, r, g, b); }
  const done = o => { o.instanceMatrix.needsUpdate = true; o.instanceColor.needsUpdate = true; o.visible = o.count > 0; };
  let foeP = {}, shotP, shellP, barB, barF, dots, shade, chev, ring, ringFill, ghost, hoverBox, core3, relay3 = {}, tow3 = new Map(), padP, selBox;

  /* ---- ribbons: beams, bolts and links in one additive mesh ---- */
  const RB = 500; let rbG, rbM, rbN = 0; const rp = new Float32Array(RB * 18), rc = new Float32Array(RB * 18), va = new T.Vector3(), vb = new T.Vector3(), vd = new T.Vector3(), vs = new T.Vector3();
  function rib(ax, ay, az, bx, by, bz, w, col, a = 1) {
    if (rbN >= RB) return; va.set(ax, ay, az); vb.set(bx, by, bz); vd.subVectors(vb, va); vs.subVectors(cam.position, va).cross(vd).normalize().multiplyScalar(w / 2); C2.set(col).multiplyScalar(a);
    const o = rbN++ * 18, P = [va.x + vs.x, va.y + vs.y, va.z + vs.z, va.x - vs.x, va.y - vs.y, va.z - vs.z, vb.x + vs.x, vb.y + vs.y, vb.z + vs.z, vb.x + vs.x, vb.y + vs.y, vb.z + vs.z, va.x - vs.x, va.y - vs.y, va.z - vs.z, vb.x - vs.x, vb.y - vs.y, vb.z - vs.z]; rp.set(P, o); for (let i = 0; i < 6; i++) { rc[o + i * 3] = C2.r; rc[o + i * 3 + 1] = C2.g; rc[o + i * 3 + 2] = C2.b; }
  }

  /* ---- particles and timed effects ---- */
  const parts = [], fx = [];
  function burst(x, y, z, col, n, sp = 2, size = .1, up = 2) { if (reduce) n = Math.ceil(n / 3); if (quality < 1) n = Math.ceil(n / 2); C1.set(col); for (let i = 0; i < n && parts.length < 380; i++) { const a = Math.random() * 6.283, v = sp * (.3 + Math.random() * .7); parts.push({ x, y, z, vx: Math.cos(a) * v, vy: up * (.4 + Math.random()), vz: Math.sin(a) * v, t: .35 + Math.random() * .4, m: .7, s: size * (.5 + Math.random()), r: C1.r, g: C1.g, b: C1.b }); } }

  function init(canvas) {
    ren = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); scene = new T.Scene(); cam = new T.PerspectiveCamera(32, 1, .5, 90);
    scene.add(new T.HemisphereLight('#ffffff', '#6a7890', 1.55)); const s = new T.DirectionalLight('#fff3dc', 2.2); s.position.set(-6, 12, 7); scene.add(s);
    for (const k in FOES) foeP[k] = pool(foeGeo(k), lit, k === 'swarm' ? 220 : FOES[k].boss ? 4 : 110);
    shotP = pool(sph(.09, 7, 5), new T.MeshBasicMaterial(), 220); shellP = pool(sph(.16, 8, 6), new T.MeshLambertMaterial(), 80);
    const pl = new T.PlaneGeometry(1, 1), bm = new T.MeshBasicMaterial({ depthTest: false, transparent: true }); barB = pool(pl, bm, 260); barF = pool(pl, bm.clone(), 260); barB.renderOrder = 8; barF.renderOrder = 9;
    dots = pool(box(1, 1, 1), new T.MeshBasicMaterial(), 400);
    const ds = document.createElement('canvas'); ds.width = ds.height = 64; const x = ds.getContext('2d'), gr = x.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const flat = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); shade = pool(flat, new T.MeshBasicMaterial({ map: new T.CanvasTexture(ds), transparent: true, depthWrite: false }), 320); shade.renderOrder = 1;
    const cs = new T.Shape(); cs.moveTo(-.14, -.17); cs.lineTo(.06, -.17); cs.lineTo(.2, 0); cs.lineTo(.06, .17); cs.lineTo(-.14, .17); cs.lineTo(0, 0); chev = pool(new T.ShapeGeometry(cs).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ transparent: true, opacity: .55, depthWrite: false }), 160); chev.renderOrder = 1;
    padP = pool(new T.RingGeometry(.36, .46, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ transparent: true, depthWrite: false }), 8);
    rbG = new T.BufferGeometry(); rbG.setAttribute('position', new T.BufferAttribute(rp, 3).setUsage(T.DynamicDrawUsage)); rbG.setAttribute('color', new T.BufferAttribute(rc, 3).setUsage(T.DynamicDrawUsage)); rbM = new T.Mesh(rbG, new T.MeshBasicMaterial({ vertexColors: true, blending: T.AdditiveBlending, transparent: true, depthWrite: false, side: T.DoubleSide })); rbM.frustumCulled = false; rbM.renderOrder = 5; scene.add(rbM);
    ring = new T.Mesh(new T.RingGeometry(.985, 1, 72).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .9, depthTest: false })); ringFill = new T.Mesh(new T.CircleGeometry(1, 60).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .13, depthWrite: false })); ring.renderOrder = 4; ringFill.renderOrder = 2; scene.add(ring, ringFill);
    hoverBox = new T.Mesh(flat, new T.MeshBasicMaterial({ transparent: true, opacity: .4, depthWrite: false })); hoverBox.renderOrder = 2; scene.add(hoverBox); selBox = new T.Mesh(new T.RingGeometry(.6, .7, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#fff', depthTest: false, transparent: true })); selBox.renderOrder = 4; scene.add(selBox);
    resize();
  }

  /* ---- board texture ---- */
  function paint(B) {
    const S = SKINS[B.def.skin], c = document.createElement('canvas'), u = 64; c.width = (GW + 1) * u; c.height = (GH + 1) * u; const x = c.getContext('2d'), r = rng32(B.i * 31 + 7); x.fillStyle = S.a; x.fillRect(0, 0, c.width, c.height); x.translate(u / 2, u / 2);
    // fine traces under the solder mask
    x.lineWidth = 5; x.strokeStyle = S.b; x.lineJoin = x.lineCap = 'round'; for (let i = 0; i < 70; i++) { let a = Math.floor(r() * GW * 2) / 2 * u, b = Math.floor(r() * GH * 2) / 2 * u; x.beginPath(); x.moveTo(a, b); for (let k = 0; k < 3; k++) { const l = (1 + Math.floor(r() * 4)) * u / 2, d = Math.floor(r() * 8) * Math.PI / 4; a += Math.cos(d) * l; b += Math.sin(d) * l; x.lineTo(a, b); } x.stroke(); x.fillStyle = S.b; x.beginPath(); x.arc(a, b, 8, 0, 7); x.fill(); }
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) if (B.grid[j * GW + i] === FREE) { x.strokeStyle = S.silk; x.globalAlpha = .2; x.lineWidth = 2; const q = 14; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const px = (i + a) * u + (a ? -5 : 5), py = (j + b) * u + (b ? -5 : 5); x.beginPath(); x.moveTo(px + (a ? -q : q), py); x.lineTo(px, py); x.lineTo(px, py + (b ? -q : q)); x.stroke(); } x.globalAlpha = 1; }
    const line = (w, col, a = 1) => { x.lineWidth = w; x.strokeStyle = col; x.globalAlpha = a; for (const id in B.segs) { const P = B.segs[id].p; x.beginPath(); P.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo']((a + .5) * u, (b + .5) * u)); x.stroke(); } x.globalAlpha = 1; };
    line(u * .98, S.b); line(u * .84, '#7a5a1e'); line(u * .76, S.trace); line(u * .5, '#fff6d0', .2);
    x.fillStyle = S.silk; x.font = '700 15px ui-monospace,Consolas,monospace'; x.globalAlpha = .75; B.chips.forEach((q, i) => x.fillText('U' + (i + 1), q.x * u + 4, q.y * u - 3)); x.font = '700 20px ui-monospace,Consolas,monospace'; x.fillText(B.def.name.toUpperCase() + '  REV ' + (B.i + 1) + '.0', u * .1, GH * u + 24); for (const [a, b] of [[-.22, -.22], [GW + .22, -.22], [GW + .22, GH + .22]]) { x.globalAlpha = 1; x.fillStyle = S.trace; x.beginPath(); x.arc(a * u, b * u, 13, 0, 7); x.fill(); x.fillStyle = '#10141a'; x.beginPath(); x.arc(a * u, b * u, 7, 0, 7); x.fill(); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function load(B) {
    if (board3) { scene.remove(board3); board3.traverse(o => { if (o.isMesh && o.userData.own) { o.geometry.dispose(); if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); }
    for (const o of tow3.values()) scene.remove(o); tow3.clear(); parts.length = fx.length = 0; relay3 = {};
    const S = SKINS[B.def.skin]; board3 = new T.Group(); document.body.style.setProperty('--bg1', S.bg[0]); document.body.style.setProperty('--bg2', S.bg[1]);
    const top = new T.Mesh(new T.PlaneGeometry(GW + 1, GH + 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: paint(B) })); top.position.set(GW / 2, 0, GH / 2); top.userData.own = 1; board3.add(top);
    const L = [[box(GW + 1, .3, GH + 1), S.edge, GW / 2, -.16, GH / 2]], gold = '#f3c654';
    for (const q of B.chips) { const cx = q.x + q.w / 2, cz = q.y + q.h / 2; L.push([box(q.w - .22, .3, q.h - .22), '#22262e', cx, .17, cz], [box(q.w - .4, .02, q.h - .4), '#343a45', cx, .33, cz], [cyl(.05, .05, .02, 8), '#cfd6e0', q.x + .25, .345, q.y + .25]); for (let i = 0; i < q.w * 4; i++) for (const s of [0, 1]) L.push([box(.09, .08, .12), '#dfe5ec', q.x + .2 + i * .22, .05, q.y + (s ? q.h - .06 : .06)]); }
    for (let i = 0; i < 26; i++) L.push([box(.22, .12, .5), gold, 1 + i * .3, -.05, GH + .62]); // edge connector
    for (const e of B.def.entries) { const s = B.segs[e], p = s.parts[0], x = p.x + p.dx * .75, z = p.y; L.push([box(.4, .75, 1.15), '#dfe5ec', x - p.dx * .25, .37, z], [box(.42, .5, .85), '#0b0d12', x - p.dx * .22, .36, z]); }
    const m = new T.Mesh(bake(L), lit); m.userData.own = 0; board3.add(m);
    core3 = new T.Group(); const pins = []; for (let i = 0; i < 9; i++) for (const s of [-1, 1]) pins.push([box(.13, .1, .3), gold, -1.05 + i * .262, .05, s * 1.38], [box(.3, .1, .13), gold, s * 1.38, .05, -1.05 + i * .262]);
    core3.add(new T.Mesh(bake([[box(2.6, .3, 2.6), '#1d222b', 0, .2, 0], [box(1.9, .16, 1.9), '#cdd5df', 0, .42, 0], [box(1.5, .05, 1.5), '#a9b4c1', 0, .52, 0], ...pins]), lit)); const eye = new T.Mesh(oct(.42), new T.MeshBasicMaterial({ color: '#5ff2c0' })); eye.position.y = 1.2; core3.add(eye); core3.userData.eye = eye; core3.position.set(B.core.x, 0, B.core.y); board3.add(core3);
    for (const id in B.relays) { const r = B.relays[id], g = new T.Group(), col = r.loop ? '#ff62c8' : '#5ad7ff'; g.add(new T.Mesh(bake([[cyl(.44, .5, .1, 20), '#22262e', 0, .06, 0]]), lit)); const a = new T.Mesh(bake([[box(.55, .07, .13), '#ffffff', .1, .15, 0], [cone(.17, .26, 4), '#ffffff', .42, .15, 0, 0, 0, -Math.PI / 2]]), new T.MeshBasicMaterial({ color: col })), o = new T.Mesh(new T.RingGeometry(.46, .56, 28).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: col, transparent: true })); o.position.y = .12; g.add(a, o); g.position.set(r.x, 0, r.y); g.userData = { a, o, col }; relay3[id] = g; board3.add(g); }
    scene.add(board3); fit();
  }

  /* ---- camera: closest view that keeps the whole board clear of the panels ---- */
  let pad = { l: 8, r: 8, t: 60, b: 104 }, shake = 0, camBase = new T.Vector3(), camAt = new T.Vector3();
  function fit() {
    cam.aspect = W / H; cam.updateProjectionMatrix(); const tilt = H > W ? 1.2 : .98, cs = [[-.5, GH + .8], [GW + .5, GH + .8], [-.5, -.5], [GW + .5, -.5]]; let lo = 6, hi = 80, off = [0, 0];
    const test = d => { for (let it = 0; it < 6; it++) { camAt.set(GW / 2 + off[0], 0, GH / 2 + off[1]); cam.position.set(camAt.x, Math.sin(tilt) * d, camAt.z + Math.cos(tilt) * d); cam.lookAt(camAt); cam.updateMatrixWorld(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const [x, z] of cs) { P3.set(x, 0, z).project(cam); x0 = Math.min(x0, P3.x); x1 = Math.max(x1, P3.x); y0 = Math.min(y0, P3.y); y1 = Math.max(y1, P3.y); }
      const L = -1 + 2 * pad.l / W, R = 1 - 2 * pad.r / W, Tt = 1 - 2 * pad.t / H, Bb = -1 + 2 * pad.b / H; const ex = (x0 + x1) / 2 - (L + R) / 2, ey = (y0 + y1) / 2 - (Tt + Bb) / 2, k = d * Math.tan(cam.fov * Math.PI / 360); off[0] += ex * k * cam.aspect; off[1] -= ey * k / Math.sin(tilt); if (it === 5) return x1 - x0 <= R - L && y1 - y0 <= Tt - Bb; } };
    for (let i = 0; i < 16; i++) { off = [0, 0]; const m = (lo + hi) / 2; if (test(m)) hi = m; else lo = m; } off = [0, 0]; test(hi); camBase.copy(cam.position);
  }
  const PR = [.75, 1, 1.5];
  function resize() { W = innerWidth; H = innerHeight; ren.setPixelRatio(Math.min(devicePixelRatio || 1, PR[quality])); ren.setSize(W, H, false); if (board3) fit(); else { cam.aspect = W / H; cam.updateProjectionMatrix(); } }
  function setQuality(q) { q = clamp(q, 0, 2); if (q !== quality) { quality = q; resize(); } }
  const ray = new T.Raycaster(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0), v2 = new T.Vector2();
  function pickCell(px, py) { v2.set(px / W * 2 - 1, 1 - py / H * 2); ray.setFromCamera(v2, cam); return ray.ray.intersectPlane(plane, P3) ? { x: P3.x, y: P3.z, cx: Math.floor(P3.x), cy: Math.floor(P3.z) } : null; }
  function screen(x, y, h = 0) { P3.set(x, h, y).project(cam); return [(P3.x + 1) / 2 * W, (1 - P3.y) / 2 * H]; }

  /* ---- events from the rules ---- */
  function event(e) {
    const x = e.x, y = e.y;
    switch (e.t) {
      case 'die': { const F = FOES[e.k]; burst(x, .3, y, F.color, F.boss ? 70 : e.k === 'swarm' ? 4 : 11, F.boss ? 5 : 2.2, F.boss ? .22 : .12, F.boss ? 5 : 2.4); if (F.boss) { fx.push({ k: 'ring', x, y, r: 5, t: 0, T: .7, c: '#fff' }); shake = .5; } break; }
      case 'bolt': { fx.push({ k: 'bolt', a: e.a, h: e.h ? .85 : .3, s: e.s, t: 0, T: .13, r: Math.random() * 99 }); break; }
      case 'rail': fx.push({ k: 'rail', a: e.a, big: e.big, t: 0, T: .28 }); burst(e.a[0], .5, e.a[1], '#b8ffc8', 6, 1.5, .07); if (e.big) shake = Math.max(shake, .18); break;
      case 'boom': fx.push({ k: 'ring', x, y, r: e.r, t: 0, T: .3, c: e.k === 'burn' ? '#ff9a4a' : '#ffe08a' }); burst(x, .2, y, '#ffc85a', 12, 2.6 * e.r, .13, 2.6); if (e.r > 1.5) shake = Math.max(shake, .2); break;
      case 'spark': burst(x, .3, y, '#ffe9a0', 3, 1.6, .07); break;
      case 'build': case 'up': burst(x, .1, y, TOWERS[e.k].color, 14, 2, .1, 1.8); fx.push({ k: 'ring', x, y, r: .9, t: 0, T: .3, c: '#fff' }); break;
      case 'sell': burst(x, .2, y, '#ffd75e', 12, 2, .1, 2); break;
      case 'surge': fx.push({ k: 'ring', x, y, r: 2.1, t: 0, T: .45, c: '#8ff0ff' }); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; fx.push({ k: 'bolt', a: [x, y, x + Math.cos(a) * 2, y + Math.sin(a) * 2], h: 1.4, s: 1.1, t: -i * .006, T: .25, r: i }); } fx.push({ k: 'pillar', x, y, t: 0, T: .3 }); shake = .3; break;
      case 'emp': fx.push({ k: 'ring', x, y, r: 2.6, t: 0, T: .5, c: '#ff6a7a' }); break;
      case 'heal': fx.push({ k: 'ring', x, y, r: 1.7, t: 0, T: .5, c: '#5ff2c0' }); break;
      case 'freeze': fx.push({ k: 'ring', x, y, r: e.r, t: 0, T: .4, c: '#d8f6ff' }); break;
      case 'pop': burst(x, .4, y, '#8fdcff', 8, 2.4, .09); break;
      case 'over': burst(x, .7, y, '#aab4c0', 10, .8, .14, 1.4); break;
      case 'flip': fx.push({ k: 'ring', x, y, r: 1, t: 0, T: .35, c: e.loop ? '#ff62c8' : '#5ad7ff' }); break;
      case 'leak': shake = .45; fx.push({ k: 'ring', x, y, r: 2.6, t: 0, T: .5, c: '#ff4a5a' }); burst(x, .6, y, '#ff5a6a', 20, 3.4, .13, 3); break;
    }
  }
  const zig = (a, h, s, col, w, seed, al) => { const n = 5; let px = a[0], py = h, pz = a[1]; for (let i = 1; i <= n; i++) { const f = i / n, j = i < n ? s * .22 : 0, q = Math.sin(seed * 13.7 + i * 91.3) * j, z = Math.cos(seed * 7.1 + i * 47.7) * j, x1 = a[0] + (a[2] - a[0]) * f + q, y1 = h + (.3 - h) * f + z * .4, z1 = a[1] + (a[3] - a[1]) * f + z; rib(px, py, pz, x1, y1, z1, w, col, al); px = x1; py = y1; pz = z1; } };

  /* ---- frame ---- */
  function draw(ui, dt, now) {
    if (!G || !board3) return; const B = G.board, wob = now * .001; rbN = 0;
    for (const k in foeP) foeP[k].count = 0; for (const p of [shotP, shellP, barB, barF, dots, shade, chev, padP]) p.count = 0;
    // towers
    const live = new Set();
    for (const t of G.towers) {
      live.add(t.id); let o = tow3.get(t.id); const key = t.k + t.lv + t.sp; if (!o || o.userData.key !== key) { if (o) scene.remove(o); o = towerObj(t.k, t.lv, t.sp); o.position.set(t.x, 0, t.y); o.userData.born = o.userData.born || now; o.userData.id = t.id; tow3.set(t.id, o); scene.add(o); }
      const h = o.userData.head, off = t.off > 0 || t.hot > 0, age = Math.min(1, (now - o.userData.born) / 220), pop = 1 + Math.sin(age * Math.PI) * .22; o.scale.set(pop, age < 1 ? .4 + age * .6 : 1, pop);
      if (t.k === 'cryo') h.rotation.y += dt * (off ? 0 : t.busy ? 14 : 4) * (t.oc > 0 ? 2 : 1); else if (t.k === 'miner') h.rotation.y = wob * 2; else if (t.k === 'prism') h.rotation.y += dt * (1 + t.ramp * 10); else if (t.k !== 'arc' && t.k !== 'burn') { let d = -t.ang - h.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); h.rotation.y += d * Math.min(1, dt * 16); }
      const rec = Math.max(0, 1 - (G.t - (t.fired || -9)) * 6); if (t.k === 'burn') h.scale.y = 1 + Math.sin(wob * 9 + t.id) * (t.busy ? .08 : .02); else h.scale.setScalar(1 - rec * .12);
      o.position.y = off ? Math.sin(wob * 40) * .015 : 0; put(shade, t.x, .012, t.y, 0, 1.25, 1, 1.25, 1, 1, 1);
      if (t.oc > 0) { for (let i = 0; i < 3; i++) { const a = wob * 9 + i * 2.1; rib(t.x + Math.cos(a) * .5, .1, t.y + Math.sin(a) * .5, t.x + Math.cos(a + .9) * .5, .9, t.y + Math.sin(a + .9) * .5, .05, '#ffe45e', .9); } }
      if (t.hot > 0 && Math.random() < dt * 14) parts.push({ x: t.x, y: .8, z: t.y, vx: .1, vy: 1.2, vz: 0, t: .6, m: .7, s: .12, r: .6, g: .62, b: .66, f: 1 }); if (t.off > 0 && Math.random() < dt * 16) burst(t.x, .5, t.y, '#ff8a9a', 1, 1.4, .07);
      for (const p of t.pals) if (p.id > t.id) { const f = .5 + .5 * Math.sin(wob * 5 - t.id), a = .55 + f * .35; rib(t.x, .2, t.y, p.x, .2, p.y, .15, TOWERS[t.k].color, a); rib(t.x, .21, t.y, p.x, .21, p.y, .05, '#ffffff', a); }
      if (t.k === 'prism') for (const e of t.lock) { const w = .05 + t.ramp * .13; rib(t.x, .68, t.y, e.x, .32, e.y, w * 2.4, '#ff5fb0', .5); rib(t.x, .68, t.y, e.x, .32, e.y, w, '#fff', .9); }
    }
    for (const [id, o] of tow3) if (!live.has(id)) { scene.remove(o); tow3.delete(id); }
    // viruses
    let bars = 0; Q.identity();
    for (const e of G.foes) {
      const s = e.F.size, wag = Math.sin(wob * (6 + e.sp * 5) + e.id), hop = e.stun > 0 ? 0 : Math.abs(wag) * s * .16, ox = -e.dy * e.off * 3, oy = e.dx * e.off * 3; let r = 1, g = 1, b = 1;
      if (e.hit > 0 && e.burnT <= 0) r = g = b = 1.7; else if (e.frz > 0) { e.frz -= dt; r = .7; g = 1.3; b = 1.9; } else if (e.burnT > 0) { r = 1.6; g = .85; b = .6; } else if (e.slowT > 0) { r = .75; g = 1; b = 1.35; }
      const see = visible(e), k = see ? 1 : .55; if (!see) { r *= .35; g *= .4; b *= .55; }
      const sc = s * 1.42; put(foeP[e.k], e.x + ox, hop, e.y + oy, Math.atan2(-e.dy, e.dx) + wag * .12, sc * (1 + wag * .05), sc * k * (1 - wag * .05), sc, r, g, b); put(shade, e.x + ox, .014, e.y + oy, 0, s * 3, 1, s * 3, 1, 1, 1);
      if (e.hp < e.max * .999 || e.shMax || e.F.boss) { const w = e.F.boss ? 1.7 : Math.max(.42, s * 1.7), hh = e.F.boss ? .16 : .085, y = s * 2.9 + .3, f = clamp(e.hp / e.max, 0, 1); if (bars < 240) { bars++; put(barB, e.x + ox, y, e.y + oy, 0, w + .06, hh + .05, 1, .05, .06, .09, cam.quaternion); vs.set(1, 0, 0).applyQuaternion(cam.quaternion); const dx = -(1 - f) * w / 2; put(barF, e.x + ox + vs.x * dx, y, e.y + oy + vs.z * dx, 0, w * f, hh, 1, f > .5 ? .35 : 1, f > .5 ? 1 : f > .25 ? .75 : .3, .35, cam.quaternion); if (e.sh > 0) { const q = e.sh / e.shMax, d2 = -(1 - q) * w / 2; put(barF, e.x + ox + vs.x * d2, y + hh * .9, e.y + oy + vs.z * d2, 0, w * q, hh * .6, 1, .4, .85, 1, cam.quaternion); } } }
      if (e.burnT > 0 && Math.random() < dt * 5) parts.push({ x: e.x, y: s, z: e.y, vx: 0, vy: 1.5, vz: 0, t: .3, m: .4, s: .09, r: 1, g: .6, b: .2, f: 1 });
    }
    for (const b of G.shots) { C1.set(b.big ? '#ffffff' : '#7fe0ff'); put(shotP, b.x, b.h, b.y, 0, b.big ? 1.6 : 1, b.big ? 1.6 : 1, b.big ? 1.6 : 1, C1.r, C1.g, C1.b); }
    for (const s of G.shells) { if (s.t < 0) continue; const f = s.t / s.T, x = s.x0 + (s.x - s.x0) * f, y = s.y0 + (s.y - s.y0) * f; put(shellP, x, .7 * (1 - f) + Math.sin(f * Math.PI) * 2.4, y, 0, s.r, s.r, s.r, 1, .8, .25); put(shade, x, .016, y, 0, .5, 1, .5, 1, 1, 1); }
    // moving arrows show the live route
    for (const en of B.def.entries) { let id = en, len = 0, g = 0; const seen = {}; const path = []; while (id && g++ < 9) { const s = B.segs[id]; path.push([s, len]); len += s.len; seen[id] = 1; const n = s.next; id = n === 'core' ? null : B.relays[n] ? B.relays[n].out[B.relays[n].state] : n; if (seen[id]) break; }
      for (let d = (wob * 1.1) % 1.5; d < len; d += 1.5) { const q = path.findLast ? path.findLast(p => p[1] <= d) : path.filter(p => p[1] <= d).pop(), e = { seg: q[0], d: d - q[1] }; place(e); if (e.x < 0 || e.x > GW) continue; put(chev, e.x, .02, e.y, Math.atan2(-e.dy, e.dx), 1, 1, 1, .25, .16, .05); } }
    for (const p of B.pads) if (!G.at[p.y * GW + p.x]) { const f = .75 + .25 * Math.sin(wob * 3); put(padP, p.x + .5, .02, p.y + .5, 0, 1, 1, 1, f, f * .85, f * .35); }
    for (const id in relay3) { const g = relay3[id], r = B.relays[id], s = B.segs[r.out[r.state]].parts[0], ready = r.cd <= 0; let d = Math.atan2(-s.dy, s.dx) - g.userData.a.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); g.userData.a.rotation.y += d * Math.min(1, dt * 14); g.userData.o.material.color.set(ready || r.open > 0 ? g.userData.col : '#6b7280'); g.userData.o.scale.setScalar(ready ? 1.05 + Math.sin(wob * 5) * .1 : 1); g.scale.setScalar(ui.hoverRelay === id ? 1.2 : 1); }
    const hf = G.hp / G.maxHp, eye = core3.userData.eye; eye.rotation.y = wob; eye.position.y = 1.2 + Math.sin(wob * 2) * .08; eye.material.color.set(hf > .5 ? '#5ff2c0' : hf > .25 ? '#ffd24a' : '#ff5a6a');
    // effects
    for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.t += dt; if (f.t < 0) continue; const q = f.t / f.T; if (q >= 1) { fx.splice(i, 1); continue; }
      if (f.k === 'bolt') { zig(f.a, f.h, 1, '#8f6bff', .17 * f.s, f.r + Math.floor(q * 3), 1 - q); zig(f.a, f.h, 1, '#fff', .06 * f.s, f.r + Math.floor(q * 3), 1 - q); }
      else if (f.k === 'rail') { const w = (f.big ? .5 : .2) * (1 - q); rib(f.a[0], .48, f.a[1], f.a[2], .3, f.a[3], w * 2, f.big ? '#c8ff5a' : '#3dff8a', 1 - q); rib(f.a[0], .48, f.a[1], f.a[2], .3, f.a[3], w * .7, '#fff', 1); }
      else if (f.k === 'pillar') rib(f.x, 0, f.y, f.x, 9, f.y, .9 * (1 - q), '#aef4ff', 1 - q);
      else { const R = f.r * (1 - (1 - q) * (1 - q)), n = 22; for (let k = 0; k < n; k++) { const a = k / n * 6.283, b = (k + 1) / n * 6.283; rib(f.x + Math.cos(a) * R, .12, f.y + Math.sin(a) * R, f.x + Math.cos(b) * R, .12, f.y + Math.sin(b) * R, .16 * (1 - q) + .03, f.c, 1 - q); } } }
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t -= dt; if (p.t <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (!p.f) p.vy -= 9 * dt; if (p.y < .04) { p.y = .04; p.vy *= -.4; p.vx *= .6; p.vz *= .6; } const s = p.s * Math.min(1, p.t / .25); put(dots, p.x, p.y, p.z, i, s, s, s, p.r, p.g, p.b); }
    for (const k in foeP) done(foeP[k]); for (const p of [shotP, shellP, barB, barF, dots, shade, chev, padP]) done(p);
    rbG.setDrawRange(0, rbN * 6); rbG.attributes.position.needsUpdate = rbG.attributes.color.needsUpdate = true;
    // cursor, ranges, build ghost
    let R = 0, rx = 0, ry = 0, ok = true; hoverBox.visible = false; if (ghost) ghost.visible = false; const h = ui.hover, inside = h && h.cx >= 0 && h.cy >= 0 && h.cx < GW && h.cy < GH;
    if (ui.arm && inside) { ok = canBuild(h.cx, h.cy) && G.credits >= TOWERS[ui.arm].cost; const s = TOWERS[ui.arm].lv[0], pd = B.pads.some(p => p.x === h.cx && p.y === h.cy); R = (s.range || 0) + (s.range && pd ? .4 : 0) + (s.range && has('reach') ? .4 : 0); rx = h.cx + .5; ry = h.cy + .5; if (!ghost || ghost.userData.k !== ui.arm) { if (ghost) scene.remove(ghost); ghost = towerObj(ui.arm, 1, -1); ghost.userData.k = ui.arm; scene.add(ghost); } ghost.visible = B.grid[h.cy * GW + h.cx] === FREE && !G.at[h.cy * GW + h.cx]; ghost.position.set(rx, .1, ry); hoverBox.visible = true; hoverBox.position.set(rx, .022, ry); hoverBox.material.color.set(ok ? '#aaffc8' : '#ff4a5a'); if (ok) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = G.at[(h.cy + b) * GW + h.cx + a]; if (o && h.cx + a >= 0 && h.cx + a < GW && o.k !== ui.arm) { rib(rx, .3, ry, o.x, .3, o.y, .2, '#fff', .8); } } }
    else if (ui.surge && h) { R = 2.1; rx = h.x; ry = h.y; } else if (ui.sel) { R = ui.sel.range; rx = ui.sel.x; ry = ui.sel.y; }
    ring.visible = ringFill.visible = R > 0; if (R > 0) { ring.position.set(rx, .05, ry); ringFill.position.set(rx, .03, ry); ring.scale.set(R, 1, R); ringFill.scale.set(R, 1, R); const c = !ok ? '#ff4a5a' : ui.surge ? '#8ff0ff' : '#ffffff'; ring.material.color.set(c); ringFill.material.color.set(c); }
    selBox.visible = !!ui.sel; if (ui.sel) selBox.position.set(ui.sel.x, .06, ui.sel.y);
    if (shake > 0) { shake = Math.max(0, shake - dt * 1.4); const k = reduce ? 0 : shake * .35; cam.position.set(camBase.x + (Math.random() - .5) * k, camBase.y + (Math.random() - .5) * k, camBase.z); } else cam.position.copy(camBase);
    ren.render(scene, cam);
  }
  /* small pictures of each tower for the buttons, and boards for the menu */
  const icons = {};
  function makeIcons() {
    const s = 128, r = ren.getPixelRatio(); ren.setPixelRatio(1); ren.setSize(s, s, false); const sc = new T.Scene(), c = new T.PerspectiveCamera(24, 1, .1, 20); sc.add(new T.HemisphereLight('#fff', '#8794ac', 1.9)); const l = new T.DirectionalLight('#fff', 2); l.position.set(-2, 4, 3); sc.add(l); c.position.set(1.5, 2, 2.6); c.lookAt(0, .42, 0);
    for (const k of TORDER) { const o = towerObj(k, 1, -1); o.userData.head.rotation.y = -.5; sc.add(o); ren.setClearColor(0, 0); ren.render(sc, c); icons[k] = ren.domElement.toDataURL(); sc.remove(o); }
    c.position.set(2.4, 2, 2.6); c.lookAt(0, .5, 0); for (const k in FOES) { const m = new T.Mesh(foeGeo(k), lit); m.scale.setScalar(k.startsWith('boss') ? .55 : .72); m.rotation.y = -.35; m.position.y = -.12; sc.add(m); ren.render(sc, c); icons[k] = ren.domElement.toDataURL(); sc.remove(m); }
    ren.setPixelRatio(r); resize();
  }
  function thumb(i) {
    const B = buildBoard(i), S = SKINS[B.def.skin], c = document.createElement('canvas'), u = 16; c.width = GW * u; c.height = GH * u; const x = c.getContext('2d'); x.fillStyle = S.a; x.fillRect(0, 0, c.width, c.height); x.lineJoin = 'round';
    for (const [w, col] of [[14, S.b], [10, S.trace]]) { x.lineWidth = w; x.strokeStyle = col; for (const id in B.segs) { x.beginPath(); B.segs[id].p.forEach(([a, b], k) => x[k ? 'lineTo' : 'moveTo']((a + .5) * u, (b + .5) * u)); x.stroke(); } }
    x.fillStyle = '#22262e'; for (const q of B.chips) x.fillRect(q.x * u + 2, q.y * u + 2, q.w * u - 4, q.h * u - 4); x.fillStyle = '#dfe5ec'; x.fillRect(B.core.cx * u - u, B.core.cy * u - u, u * 3, u * 3); x.fillStyle = '#1d222b'; x.fillRect(B.core.cx * u - 9, B.core.cy * u - 9, u * 3 - 14, u * 3 - 14); x.fillStyle = '#5ff2c0'; x.fillRect(B.core.cx * u + 2, B.core.cy * u + 2, 12, 12); for (const id in B.relays) { const r = B.relays[id]; x.fillStyle = r.loop ? '#ff62c8' : '#3fc8ff'; x.beginPath(); x.arc(r.x * u, r.y * u, 9, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(r.x * u, r.y * u, 4, 0, 7); x.fill(); } return c.toDataURL();
  }
  return { init, load, draw, event, pickCell, screen, resize, setQuality, makeIcons, thumb, icons, get quality() { return quality; }, set reduce(v) { reduce = v; }, set pad(p) { pad = p; if (board3) fit(); }, get info() { return ren.info.render; } };
})();
