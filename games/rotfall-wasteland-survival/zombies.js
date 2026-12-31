'use strict';
// ===== ROTFALL: zombies (types, models, AI, hit detection) =====
const ZT = {
  walker: { name: 'Walker', hp: 100, spd: [1.45, 2.0], dmg: 16, reach: 1.05, r: 0.36, scale: 1, pts: 60, lean: 0.12, arms: -1.25, gait: 5.5, lore: 'The shambling majority. Slow alone, lethal in numbers. Aim for the head.' },
  runner: { name: 'Runner', hp: 65, spd: [4.3, 5.1], dmg: 12, reach: 1.0, r: 0.33, scale: 0.95, wide: 0.85, pts: 70, lean: 0.45, arms: -0.4, gait: 11, eyes: 0xff3020, lore: 'Fresh turns that still remember how to sprint. They screech before they close in.' },
  brute: { name: 'Brute', hp: 650, spd: [1.7, 1.9], dmg: 40, reach: 1.6, r: 0.62, scale: 1.55, wide: 1.4, pts: 250, lean: 0.3, arms: -0.5, gait: 4, skin: 'brute', charge: true, eyes: 0xffa020, lore: 'A swollen mass of muscle. When it lowers its head and roars, get out of the way.' },
  spitter: { name: 'Spitter', hp: 110, spd: [1.9, 2.3], dmg: 12, reach: 1.0, r: 0.36, scale: 1.0, pts: 120, lean: 0.35, arms: -0.2, gait: 6, skin: 'toxic', spit: true, eyes: 0x9be03c, lore: 'Keeps its distance and lobs burning acid. The puddles linger. Kill it before it finds range.' },
  bloater: { name: 'Bloater', hp: 220, spd: [1.25, 1.45], dmg: 45, reach: 2.2, r: 0.55, scale: 1.15, wide: 1.25, pts: 150, lean: -0.05, arms: -0.6, gait: 4, skin: 'bloat', bloat: true, eyes: 0xd8ff60, lore: 'Gas-filled and unstable. It bursts when it dies or when it reaches you. Shoot it from range.' },
  crawler: { name: 'Crawler', hp: 45, spd: [3.2, 3.8], dmg: 10, reach: 0.9, r: 0.3, scale: 0.72, pts: 40, lean: 1.0, arms: -1.6, gait: 12, eyes: 0x9be03c, skin: 'toxic', lore: 'Larval horrors birthed by the Broodmother. Low, fast and hard to hit.' },
  butcher: { name: 'The Butcher', boss: 'butcher', hp: 4500, spd: [2.3, 2.3], dmg: 45, reach: 2.9, r: 1.0, scale: 2.4, wide: 1.35, pts: 2000, lean: 0.25, arms: -0.6, gait: 3.5, skin: 'brute', eyes: 0xff2010, lore: 'Wave 5. A slaughterhouse worker who never stopped working. Charges, cleaves, and slams the ground. Jump the shockwave.' },
  brood: { name: 'Broodmother', boss: 'brood', hp: 8000, spd: [1.6, 1.6], dmg: 35, reach: 2.6, r: 1.3, scale: 2.6, wide: 1.5, pts: 3000, lean: 0.1, arms: -0.8, gait: 3, skin: 'bloat', eyes: 0x9be03c, lore: 'Wave 10. A walking hive. Spits acid barrages and births crawlers from her back.' },
  colossus: { name: 'The Colossus', boss: 'colossus', hp: 15000, spd: [1.9, 1.9], dmg: 60, reach: 3.6, r: 1.7, scale: 3.5, wide: 1.45, pts: 4000, lean: 0.2, arms: -0.4, gait: 2.4, skin: 'brute', eyes: 0xffd040, lore: 'Wave 15. Military bio-weapon gone wrong. Hurls concrete and splits the earth with every pound.' },
  zero: { name: 'Patient Zero', boss: 'zero', hp: 24000, spd: [3.2, 3.2], dmg: 45, reach: 2.6, r: 0.95, scale: 2.1, wide: 1.0, pts: 8000, lean: 0.2, arms: -1.0, gait: 5, skin: 'zero', eyes: 0x40e0ff, lore: 'Wave 20. Where it all began. Fast, smart and furious. It uses every trick the others had.' }
};
const BOSS_ORDER = ['butcher', 'brood', 'colossus', 'zero'];
const SKINS = { normal: [0x9cb87c, 0xa8b088, 0x88a870, 0xb8b090, 0x90b098, 0xa09c78], brute: [0xa07c9c, 0x8c88a4, 0xb08878], toxic: [0x86c050, 0xa0c850], bloat: [0xc8c878, 0xbcc468], zero: [0xb0d0d8] };
const CLOTH = [0xa8583a, 0x4a78a0, 0xa8a488, 0x9a3c3c, 0xc8a868, 0x4a7a50, 0xc04830, 0x687888, 0xb08850, 0x7858a0];
const PANTS = [0x4a4e74, 0x6a5638, 0x7c7c68, 0x54483c, 0x485878];
const ZMAT = {};
function zmat(col, extra) { const k = col + (extra ? JSON.stringify(extra) : ''); if (!ZMAT[k]) ZMAT[k] = SM(Object.assign({ color: col, roughness: 0.9 }, extra || {})); return ZMAT[k]; }
// ---------- skinned zombie models (models/zombies.bin), driven by a procedural rig ----------
const ZGEO = {};
const _b64 = b => b; // the packs already hold raw buffers
function _half(h) { const s = (h & 0x8000) ? -1 : 1, e = (h >> 10) & 31, f = h & 1023; return e === 0 ? s * 5.960464477539063e-8 * f : e === 31 ? 0 : s * Math.pow(2, e - 15) * (1 + f / 1024); }
// every part of a body shares one geometry and one draw call; `mid` picks its colour from a per-zombie palette
const SLOTS = ['skin', 'shirt', 'pants', 'hair', 'dark', 'sole', 'bone', 'eye', 'metal', 'apron', 'concrete', 'bonedark', 'glow', 'vein'];
function zGeo(type) {
  if (ZGEO[type]) return ZGEO[type];
  const ps = Packs.zombies[type].parts; let n = 0, ni = 0;
  const ids = ps.map(p => { const a = p.i32 ? new Uint32Array(p.idx) : new Uint16Array(p.idx); n += p.n; ni += a.length; return a; });
  const pos = new Float32Array(n * 3), nrm = new Int8Array(n * 3), uv = new Float32Array(n * 2), col = new Uint8Array(n * 3), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), mid = new Uint8Array(n);
  const idx = new Uint16Array(ni); let o = 0, oi = 0;
  ps.forEach((p, j) => {
    pos.set(new Float32Array(p.pos), o * 3); nrm.set(new Int8Array(p.nrm), o * 3); col.set(new Uint8Array(p.col), o * 3); si.set(new Uint8Array(p.si), o * 4); sw.set(new Uint8Array(p.sw), o * 4);
    const h = new Uint16Array(p.uv); for (let i = 0; i < h.length; i++) uv[o * 2 + i] = _half(h[i]);
    mid.fill(Math.max(0, SLOTS.indexOf(p.mat)), o, o + p.n);
    const id = ids[j]; for (let i = 0; i < id.length; i++) idx[oi + i] = id[i] + o; o += p.n; oi += id.length;
  });
  const g = new THREE.BufferGeometry(), A = (k, a, s, nm) => g.setAttribute(k, new THREE.BufferAttribute(a, s, nm));
  A('position', pos, 3); A('normal', nrm, 3, true); A('uv', uv, 2); A('color', col, 3, true); A('skinIndex', si, 4); A('skinWeight', sw, 4, true); A('mid', mid, 1); g.setIndex(new THREE.BufferAttribute(idx, 1));
  return (ZGEO[type] = { g, inv: null });
}
let _fleshTex = null;
function fleshTex() {
  if (_fleshTex) return _fleshTex;
  _fleshTex = canvasTex('flesh', 256, (g, s) => {
    g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, s, s);
    blotches(g, s, 40, ['#ffffff', '#c0c0c0', '#d8d8d8', '#b0b0b0'], 8, 40, 0.35);
    speckle(g, s, 4000, ['#f4f4f4', '#c8c8c8', '#aaaaaa'], 1, 2, 0.5);
    g.strokeStyle = 'rgba(110,110,110,.25)'; g.lineWidth = 1;
    for (let i = 0; i < 40; i++) { g.beginPath(); let x = Math.random() * s, y = Math.random() * s; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += rand(-12, 12); y += rand(-12, 12); g.lineTo(x, y); } g.stroke(); }
  });
  return _fleshTex;
}
const HAIR = [0x3a2a20, 0x5a3e28, 0x7a6a58, 0x9a8e80, 0x2a2624, 0xb08a50];
const GLOWS = { spitter: 0x9be03c, bloater: 0xd8f040, brood: 0x9be03c, zero: 0x40e0ff };
// lit cloth-and-skin material with a palette, a hit flash, a burning glow and a rim light that lifts the dead off dark backgrounds
function zMaterial() {
  const U = { pal: { value: SLOTS.map(() => new THREE.Color()) }, emi: { value: SLOTS.map(() => new THREE.Color(0)) }, flash: { value: 0 }, burn: { value: 0 }, rim: RIM };
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, map: fleshTex() }); m.userData.U = U;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute float mid; uniform vec3 pal[14]; uniform vec3 emi[14]; varying vec3 vPal; varying vec3 vEmi; varying vec3 vVP;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n int mi = int(mid + 0.5); vPal = pal[mi]; vEmi = emi[mi]; vVP = -mvPosition.xyz;');
    sh.fragmentShader = 'uniform float flash, burn; uniform vec3 rim; varying vec3 vPal; varying vec3 vEmi; varying vec3 vVP;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vPal * 1.2;')
      .replace('#include <opaque_fragment>', ' float rf = pow(1.0 - clamp(dot(normalize(vVP), normalize(vNormal)), 0.0, 1.0), 2.4); outgoingLight += rim * rf * 0.4 + vEmi + vec3(1.0, 0.32, 0.05) * burn * (0.25 + rf); outgoingLight = mix(outgoingLight, vec3(1.0, 0.93, 0.85), flash);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'rot-zombie';
  return m;
}
function zPaint(u, type) {
  const T = ZT[type], P = u.pal.value, E = u.emi.value, set = (k, c) => P[SLOTS.indexOf(k)].setHex(c), glow = GLOWS[type] || 0x9be03c;
  set('skin', pick(SKINS[T.skin || 'normal'])); set('shirt', pick(CLOTH)); set('pants', pick(PANTS)); set('hair', pick(HAIR));
  set('dark', 0x4a1410); set('sole', 0x3a3430); set('bone', 0xe8dcc0); set('eye', T.eyes || 0xffe860); set('metal', 0xa8b0b6); set('apron', 0xd0c4ac); set('concrete', 0x8a867c); set('bonedark', 0x7a6a56); set('glow', glow); set('vein', 0x40e0ff);
  E[SLOTS.indexOf('eye')].setHex(T.eyes || 0xffe860).multiplyScalar(1.1); E[SLOTS.indexOf('glow')].setHex(glow).multiplyScalar(0.35); E[SLOTS.indexOf('vein')].setHex(0x20a0ff);
  u.flash.value = 0; u.burn.value = 0;
}
const ZPOOL = {};
function buildZombie(type) {
  const T = ZT[type], Z0 = zGeo(type), free = ZPOOL[type] && ZPOOL[type].pop(), W = T.wide || 1;
  let m = free;
  if (!m) {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const torso = new THREE.Group(); body.add(torso);
    const headG = new THREE.Group(); torso.add(headG);
    const mkArm = (side) => { const sh = new THREE.Group(); sh.position.set(side * (0.29 * W + 0.04), 0.58, 0); torso.add(sh); const el = new THREE.Group(); el.position.y = -0.36; sh.add(el); return { sh, el }; };
    const aL = mkArm(-1), aR = mkArm(1);
    const mkLeg = (side) => { const hp = new THREE.Group(); hp.position.set(side * 0.13 * W, 0.02, 0); body.add(hp); const kn = new THREE.Group(); kn.position.y = -0.46; hp.add(kn); return { hp, kn }; };
    const lL = mkLeg(-1), lR = mkLeg(1);
    m = { root, body, torso, headG, head: headG, aL, aR, lL, lR, bones: [body, torso, headG, aL.sh, aL.el, aR.sh, aR.el, lL.hp, lL.kn, lR.hp, lR.kn] };
  }
  // rest pose
  for (const b of m.bones) { b.rotation.set(0, 0, 0); b.scale.setScalar(1); }
  m.root.rotation.set(0, 0, 0); m.root.position.set(0, 0, 0); m.root.scale.setScalar(1); m.root.visible = true;
  m.body.position.set(0, 0.92, 0); m.headG.position.set(0, 0.7, 0.02);
  if (!free) {
    m.root.updateMatrixWorld(true);
    if (!Z0.inv) Z0.inv = m.bones.map(b => b.matrixWorld.clone().invert());
    const mesh = new THREE.SkinnedMesh(Z0.g, zMaterial()); mesh.bind(new THREE.Skeleton(m.bones, Z0.inv), new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6); mesh.castShadow = true; m.root.add(mesh); m.meshes = [mesh]; m.U = mesh.material.userData.U;
  }
  zPaint(m.U, type);
  m.s = T.scale * (T.boss ? 1 : rand(0.94, 1.06)); m.root.scale.setScalar(m.s);
  return m;
}

const Z = {
  list: [], alive: 0,
  spawn(type, x, z, opts = {}) {
    const T = ZT[type]; const m = buildZombie(type);
    const w = G.wave, hpMul = G.hpMul(w) * G.diff.hp, isBoss = !!T.boss;
    const z0 = {
      type, T, x, z, y: 0, vy: 0, yaw: rand(0, TAU), ...m,
      hp: T.hp * (isBoss ? G.bossHpMul() : hpMul), speed: rand(T.spd[0], T.spd[1]) * (isBoss ? 1 : (1 + Math.min(0.5, (w - 1) * 0.025))) * G.diff.spd,
      dmg: T.dmg * (1 + (w - 1) * 0.03) * G.diff.dmg, state: opts.noRise ? 'chase' : 'rise', t: 0, atkCd: rand(0.3, 1), phase: rand(0, TAU), alive: true, burn: 0, flashT: 0,
      groanT: rand(1, 6), specCd: rand(2, 4), spec2: rand(6, 9), spec3: rand(8, 12), boss: isBoss, kb: { x: 0, z: 0 }, stagger: 0, lastFlow: 0, deadT: 0, summon: 0, phase2: false, vent: !!opts.vent, hitAt: 0
    };
    z0.maxHp = z0.hp;
    // walkers in later waves sometimes sprint
    if (type === 'walker' && w >= 8 && Math.random() < Math.min(0.35, (w - 7) * 0.04)) { z0.speed *= 1.9; z0.T = Object.assign({}, T, { lean: 0.35, gait: 9 }); }
    m.root.position.set(x, opts.noRise ? 0 : -1.9 * m.s, z);
    scene.add(m.root);
    this.list.push(z0); this.alive++;
    if (isBoss) { Audio.roar(x, z); G.setBoss(z0); }
    if (!SAVE.seen[type]) { SAVE.seen[type] = true; writeSave(); }
    return z0;
  },
  release(z) { scene.remove(z.root); (ZPOOL[z.type] = ZPOOL[z.type] || []).push({ root: z.root, body: z.body, torso: z.torso, headG: z.headG, head: z.headG, aL: z.aL, aR: z.aR, lL: z.lL, lR: z.lR, bones: z.bones, meshes: z.meshes, U: z.U }); },
  clear() { for (const z of this.list) this.release(z); this.list = []; this.alive = 0; },
  // ray vs zombie hit spheres
  _v: new THREE.Vector3(), _v2: new THREE.Vector3(),
  spheres(z) {
    const s = z.s, out = [];
    z.headG.getWorldPosition(this._v); out.push({ x: this._v.x, y: this._v.y + 0.13 * s, z: this._v.z, r: 0.2 * s * (z.boss ? 1.1 : 1), head: true });
    z.torso.getWorldPosition(this._v2); const W = z.T.wide || 1;
    out.push({ x: this._v2.x, y: this._v2.y + 0.3 * s, z: this._v2.z, r: 0.34 * s * W, head: false });
    out.push({ x: (this._v2.x + z.x) / 2, y: Math.max(0.3 * s, this._v2.y * 0.45), z: (this._v2.z + z.z) / 2, r: 0.3 * s * W, head: false });
    return out;
  },
  // world-space copy of a zombie's posed triangles, rebuilt at most once per tick, so shots hit exactly what is drawn
  tick: 0, _m: new THREE.Matrix4(), _vv: new THREE.Vector3(),
  posed(z) {
    if (z.hc && z.hc.tick === this.tick) return z.hc;
    z.root.updateMatrixWorld(true);
    const hc = z.hc || (z.hc = { parts: [] }); hc.tick = this.tick; let pi = 0;
    for (const m of z.meshes) {
      if (!m.visible || m.material === undefined) continue;
      const g = m.geometry, pa = g.attributes.position, n = pa.count, src = pa.array;
      const part = hc.parts[pi] || (hc.parts[pi] = {}); pi++;
      if (!part.P || part.P.length !== n * 3) part.P = new Float32Array(n * 3);
      const P = part.P; part.idx = g.index ? g.index.array : null; part.n = n;
      if (m.isSkinnedMesh) {
        const sk = m.skeleton, nb = sk.bones.length, BM = part.BM || (part.BM = new Float32Array(nb * 16));
        for (let b = 0; b < nb; b++) { this._m.multiplyMatrices(sk.bones[b].matrixWorld, sk.boneInverses[b]); BM.set(this._m.elements, b * 16); }
        const si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, wn = g.attributes.skinWeight.normalized ? 1 / 255 : 1;
        if (!g.userData.headV) { const hv = new Uint8Array(n); for (let i = 0; i < n; i++) { let bi = 0, bw = -1; for (let k = 0; k < 4; k++) if (sw[i * 4 + k] > bw) { bw = sw[i * 4 + k]; bi = si[i * 4 + k]; } hv[i] = bi === 2 ? 1 : 0; } g.userData.headV = hv; }
        part.head = g.userData.headV; part.allHead = false;
        for (let i = 0; i < n; i++) {
          const x = src[i * 3], y = src[i * 3 + 1], zz = src[i * 3 + 2]; let X = 0, Y = 0, Zc = 0;
          for (let k = 0; k < 4; k++) { const w = sw[i * 4 + k] * wn; if (w <= 0) continue; const e = si[i * 4 + k] * 16;
            X += w * (BM[e] * x + BM[e + 4] * y + BM[e + 8] * zz + BM[e + 12]); Y += w * (BM[e + 1] * x + BM[e + 5] * y + BM[e + 9] * zz + BM[e + 13]); Zc += w * (BM[e + 2] * x + BM[e + 6] * y + BM[e + 10] * zz + BM[e + 14]); }
          P[i * 3] = X; P[i * 3 + 1] = Y; P[i * 3 + 2] = Zc;
        }
      } else {
        const e = m.matrixWorld.elements;
        for (let i = 0; i < n; i++) { const x = src[i * 3], y = src[i * 3 + 1], zz = src[i * 3 + 2]; P[i * 3] = e[0] * x + e[4] * y + e[8] * zz + e[12]; P[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * zz + e[13]; P[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * zz + e[14]; }
        let o = m.parent, h = false; while (o && o !== z.root) { if (o === z.headG) { h = true; break; } o = o.parent; }
        part.head = null; part.allHead = h;
      }
    }
    hc.parts.length = pi; return hc;
  },
  // nearest triangle hit along the ray, both faces; returns { t, head } or null
  meshRay(z, ox, oy, oz, dx, dy, dz, maxD) {
    const hc = this.posed(z); let best = maxD, head = false, any = false;
    for (const pt of hc.parts) {
      const P = pt.P, I = pt.idx, nt = I ? I.length : pt.n;
      for (let j = 0; j < nt; j += 3) {
        const a = I ? I[j] * 3 : j * 3, b = I ? I[j + 1] * 3 : (j + 1) * 3, c = I ? I[j + 2] * 3 : (j + 2) * 3;
        const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2], e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x; const det = e1x * px + e1y * py + e1z * pz;
        if (det > -1e-9 && det < 1e-9) continue; const inv = 1 / det;
        const tx = ox - P[a], ty = oy - P[a + 1], tz = oz - P[a + 2]; const u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x; const v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv; if (t <= 0 || t >= best) continue;
        best = t; any = true; head = pt.allHead || (pt.head ? (pt.head[a / 3] + pt.head[b / 3] + pt.head[c / 3]) >= 2 : false);
      }
    }
    return any ? { t: best, head } : null;
  },
  raycast(ox, oy, oz, dx, dy, dz, maxD, maxHits = Infinity) {
    const hits = [], cand = [];
    const hl = Math.hypot(dx, dz) || 1e-6, hx = dx / hl, hz = dz / hl; // ground-plane cull with a normalised direction (steep shots used to be culled)
    for (const z of this.list) {
      if (!z.alive || z.state === 'rise' && z.t < 0.4) continue;
      const ddx = z.x - ox, ddz = z.z - oz; const along = ddx * hx + ddz * hz; const rr = 1.9 * z.s * (z.T.wide || 1);
      if (along < -rr || along > maxD * hl + rr) continue;
      const perp2 = ddx * ddx + ddz * ddz - along * along; if (perp2 > rr * rr) continue;
      // 3D sphere around the whole body
      const cy = (z.y || 0) + 0.9 * z.s, Lx = ddx, Ly = cy - oy, Lz = ddz, tca = Lx * dx + Ly * dy + Lz * dz, d2 = Lx * Lx + Ly * Ly + Lz * Lz - tca * tca; if (d2 > rr * rr) continue;
      cand.push({ z, near: tca - rr });
    }
    cand.sort((a, b) => a.near - b.near);
    for (const c of cand) {
      if (hits.length >= maxHits && c.near > hits[maxHits - 1].t) break; // everything further back is behind the hits we already need
      const z = c.z;
      const mh = !LITE && this.meshRay(z, ox, oy, oz, dx, dy, dz, maxD);
      if (mh) { // what you see is what you hit; a shot that lands in the head sphere also counts as a headshot
        let head = mh.head; if (!head) { const hs = this.spheres(z)[0], qx = ox + dx * mh.t - hs.x, qy = oy + dy * mh.t - hs.y, qz = oz + dz * mh.t - hs.z; head = qx * qx + qy * qy + qz * qz < hs.r * hs.r; }
        hits.push({ z, t: mh.t, head }); hits.sort((a, b) => a.t - b.t); continue;
      }
      // a little forgiveness: the old hit spheres still count when the ray just grazes past the model
      let best = Infinity, head = false;
      for (const sp of this.spheres(z)) {
        const Lx = sp.x - ox, Ly = sp.y - oy, Lz = sp.z - oz; const tca = Lx * dx + Ly * dy + Lz * dz; if (tca < 0) continue;
        const d2 = Lx * Lx + Ly * Ly + Lz * Lz - tca * tca; if (d2 > sp.r * sp.r) continue;
        const t = tca - Math.sqrt(sp.r * sp.r - d2); if (t < best) { best = t; head = sp.head; }
      }
      if (best < maxD) { hits.push({ z, t: best, head }); hits.sort((a, b) => a.t - b.t); }
    }
    return hits;
  },
  inRadius(x, y, zz, r) { const out = []; for (const z of this.list) { if (!z.alive) continue; const d = Math.hypot(z.x - x, z.z - zz); if (d < r + z.T.r * z.s) out.push({ z, d }); } return out; },
  damage(z, amt, o = {}) {
    if (!z.alive) return { killed: false, dealt: 0 };
    if (G.buffs.insta > 0 && !z.boss && o.kind !== 'self') amt = Math.max(amt, z.hp + 1);
    if (z.state === 'rise') amt *= 1.0;
    const dealt = Math.min(amt, z.hp); z.hp -= amt; z.flashT = 0.06;
    if (o.kind === 'fire') { z.burn = Math.max(z.burn, 3); }
    if (o.kb) { z.kb.x += o.kb[0]; z.kb.z += o.kb[1]; }
    if (z.hp <= 0) { this.kill(z, o); return { killed: true, dealt }; }
    if (!z.boss && amt > z.maxHp * 0.35 && o.kind !== 'fire') z.stagger = 0.25;
    return { killed: false, dealt };
  },
  kill(z, o = {}) {
    z.alive = false; this.alive--; z.state = 'dead'; z.deadT = 0; z.fallDir = o.head ? -1 : (Math.random() < 0.5 ? -1 : 1);
    z.U.flash.value = 0;
    if (o.head && !z.boss) { z.headG.scale.setScalar(0.001); FX.blood(z.x, 1.6 * z.s, z.z, 0, 0, 2.5); }
    if (o.kind === 'explosion' && !z.boss) { // gib
      for (const part of [z.aL.sh, z.aR.sh, z.lL.kn, z.lR.kn]) if (Math.random() < 0.5) part.scale.setScalar(0.001);
      FX.blood(z.x, 1 * z.s, z.z, 0, 0, 3);
    }
    if (z.T.bloat) { G.explode(z.x, 1, z.z, 4.8, z.dmg * 0.9, { acid: true, src: 'bloater' }); z.root.visible = false; }
    G.onKill(z, o);
  },
  update(dt) {
    this.tick++;
    const P = Base.on && !G.player.alive ? Base.core : G.player; let groanBudget = 2;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const z = this.list[i];
      if (!z.alive) { this.updateDead(z, dt, i); continue; }
      z.t += dt; z.atkCd -= dt; z.specCd -= dt; z.spec2 -= dt; z.spec3 -= dt; z.groanT -= dt;
      if (z.flashT > 0) { z.flashT -= dt; z.U.flash.value = z.flashT > 0 ? 0.55 : 0; }
      z.U.burn.value = z.burn > 0 ? 0.8 : 0;
      if (z.burn > 0) { z.burn -= dt; if (Math.random() < 0.6) FX.fire(z.x + rand(-0.2, 0.2) * z.s, rand(0.5, 1.5) * z.s, z.z + rand(-0.2, 0.2) * z.s, 0.8 * Math.min(2, z.s)); const r = this.damage(z, (z.boss ? 15 : 30) * dt * G.dmgMul(), { kind: 'burn', silent: true }); if (r.killed) { continue; } }
      if (z.groanT < 0 && groanBudget > 0) { z.groanT = rand(3, 8); groanBudget--; if (z.type === 'runner') Audio.screech(z.x, z.z); else Audio.groan(z.x, z.z, z.type === 'crawler' ? 1.6 : 1 / Math.sqrt(z.s), z.boss || z.type === 'brute'); }
      const dx = P.x - z.x, dz = P.z - z.z, dist = Math.hypot(dx, dz);
      // rise from the ground
      if (z.state === 'rise') {
        const k = Math.min(1, z.t / (z.vent ? 0.7 : 1.3)); z.root.position.y = -1.9 * z.s * (1 - k) ** 1.4;
        if (Math.random() < 0.3 && k < 1) FX.dust(z.x, 0.05, z.z, 1, World.indoor ? [0.3, 0.3, 0.3] : [0.42, 0.36, 0.28]);
        z.body.rotation.x = 0.5 * (1 - k); z.aL.sh.rotation.x = -2.6 * (1 - k) + z.T.arms * k; z.aR.sh.rotation.x = -2.8 * (1 - k) + z.T.arms * k;
        z.yaw = Math.atan2(dx, dz); z.root.rotation.y = z.yaw;
        if (k >= 1) { z.state = 'chase'; z.t = 0; }
        z.root.updateMatrixWorld(); continue;
      }
      if (z.stagger > 0) { z.stagger -= dt; }
      let moveX = 0, moveZ = 0, spdMul = 1, wantFace = Math.atan2(dx, dz);
      const los = dist < 22 ? (z.losT = (z.losT || 0) - dt, z.losT < 0 ? (z.losT = 0.25, z.losC = losClear(z.x, 1.4 * z.s, z.z, P.x, P.y + 1.4, P.z), z.losLow = z.losC && losClear(z.x, 0.5, z.z, P.x, Math.max(0.5, P.y + 0.5), P.z)) : z.losC) : false;
      const reach = z.T.reach * (z.boss ? 1 : z.s) + 0.35;
      // stuck detection: no progress along the flow field for a while -> relocate near the action
      z.progT = (z.progT || 0) + dt;
      if (z.progT > 3) { const moved = z.progX === undefined ? 9 : Math.hypot(z.x - z.progX, z.z - z.progZ); if (moved < 0.8 && dist > (z.boss ? 11 : 6) && z.state === 'chase' && !(z.T.spit && los)) { z.stuck = (z.stuck || 0) + 1; if (z.stuck >= 2) { const s = G.pickSpawn(); z.x = s.x; z.z = s.z; z.stuck = 0; } } else z.stuck = 0; z.progX = z.x; z.progZ = z.z; z.progT = 0; }
      // ---- special behaviours ----
      let busy = false;
      if (z.boss) busy = this.bossAI(z, dt, dist, dx, dz, los);
      else if (z.T.charge) busy = this.bruteAI(z, dt, dist, dx, dz, los);
      else if (z.T.spit) busy = this.spitAI(z, dt, dist, dx, dz, los && G.player.alive) || (Base.on && this.spitBase(z));
      else if (z.T.bloat && dist < 2.4 && z.state !== 'swell') { z.state = 'swell'; z.t = 0; Audio.splat(z.x, z.z); }
      if (z.state === 'swell') { busy = true; const k = z.t / 0.6; z.root.scale.setScalar(z.s * (1 + k * 0.35)); if (z.t > 0.6) { this.kill(z, { kind: 'self' }); continue; } }
      if (!busy && z.state === 'chase') {
        // direction
        let ang;
        if ((los && z.losLow && dist < 12) || dist < 2.0) ang = Math.atan2(dz, dx);
        else { z.lastFlow -= dt; if (z.lastFlow <= 0 || z.flowAng === undefined) { z.flowAng = flowDir(z.x, z.z); z.lastFlow = 0.12 + Math.random() * 0.1; } ang = z.flowAng ?? Math.atan2(dz, dx); }
        moveX = Math.cos(ang); moveZ = Math.sin(ang);
        if (Base.on && (dist > reach || !G.player.alive)) { // something built is in the way: tear it down
          z.blkT = (z.blkT || 0) - dt; if (z.blkT <= 0) { z.blkT = 0.2; const a = z.flowAng; z.flowAng = ang; z.blk = Base.blocker(z, z.T.r * (z.boss ? 1 : z.s) + 0.75); z.flowAng = a; }
          const b = z.blk; if (b && b.hp > 0) { moveX = moveZ = 0; z.progT = 0; wantFace = Math.atan2(clamp(z.x, b.x0, b.x1) - z.x + (b.x - z.x) * 0.1, clamp(z.z, b.z0, b.z1) - z.z + (b.z - z.z) * 0.1); if (z.atkCd <= 0) { z.state = 'attack'; z.tgt = b; z.t = 0; z.atkCd = z.boss ? 1.4 : 1.15; Audio.zAttack(z.x, z.z); } }
        }
        if (dist < reach * 0.85) { moveX = moveZ = 0; }
        // attack
        if (dist < reach && G.player.alive && z.atkCd <= 0 && Math.abs(P.y - (z.y || 0)) < 1.6 + z.s) { z.state = 'attack'; z.t = 0; z.atkCd = z.boss ? 1.4 : 1.15; Audio.zAttack(z.x, z.z); }
        if (Math.abs(angDiff(z.yaw, wantFace)) > 0.01) { }
      }
      if (z.state === 'attack') {
        busy = true; const wu = z.boss ? 0.5 : 0.35;
        if (z.tgt) { const b = z.tgt; wantFace = Math.atan2(b.x - z.x, b.z - z.z); z.progT = 0; if (z.t > wu && !z.hitDone) { z.hitDone = true; Base.hurt(b, z.dmg * (1 + G.wave * 0.08) * (z.boss ? 4 : z.type === 'brute' ? 2.5 : 1)); Audio.flesh(z.x, z.z); } }
        else if (z.t > wu && !z.hitDone) { z.hitDone = true; if (dist < reach + 0.4) G.hurtPlayer(z.dmg, z.x, z.z, z.type); }
        if (z.t > wu + 0.35) { z.state = 'chase'; z.hitDone = false; z.t = 0; z.tgt = null; }
        moveX = moveZ = 0;
      }
      // separation
      if (!busy || z.state === 'attack') for (const o of this.list) {
        if (o === z || !o.alive) continue; const ox = z.x - o.x, oz = z.z - o.z; const rr = (z.T.r * z.s + o.T.r * o.s) * 0.9; const d2 = ox * ox + oz * oz;
        if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2), p = (rr - d) / rr; const w = o.boss && !z.boss ? 1.4 : z.boss ? 0.1 : 0.7; z.x += ox / d * p * w * dt * 6; z.z += oz / d * p * w * dt * 6; }
      }
      if (z.stagger > 0) spdMul = 0.15;
      if (z.burn > 0 && !z.boss) spdMul *= 1.15;
      if (z.slowT > 0) { z.slowT -= dt; spdMul *= 0.5; } if (z.wired > 0) { z.wired -= dt; spdMul *= z.boss ? 0.8 : 0.6; }
      let sp = z.speed * spdMul;
      if (z.state === 'charge') { sp = z.chargeSpd; moveX = Math.cos(z.chargeAng); moveZ = Math.sin(z.chargeAng); }
      if (z.state === 'leap') { sp = z.chargeSpd; moveX = Math.cos(z.chargeAng); moveZ = Math.sin(z.chargeAng); }
      const ox = z.x, oz = z.z;
      z.x += (moveX * sp + z.kb.x) * dt; z.z += (moveZ * sp + z.kb.z) * dt; z.kb.x *= Math.exp(-6 * dt); z.kb.z *= Math.exp(-6 * dt);
      const p = { x: z.x, z: z.z }; const hitWall = collideCircle(p, Math.min(z.T.r * (z.boss ? 1 : Math.min(z.s, 1.6)), 0.5), 0.1, 1.6, false); z.x = p.x; z.z = p.z;
      if (hitWall && z.state === 'charge' && z.t > 0.15) { z.state = 'stunned'; z.t = 0; G.shake(0.5, z.x, z.z); Base.hurtRadius(z.x, z.z, z.T.r * z.s + 1, z.dmg * 3); Audio.slam(z.x, z.z); FX.dust(z.x, 0.5, z.z, 14); }
      if (z.state === 'stunned') { if (z.t > (z.boss ? 1.6 : 1.4)) { z.state = 'chase'; z.t = 0; } }
      // facing
      const mvx = z.x - ox, mvz = z.z - oz, moved = Math.hypot(mvx, mvz);
      const face = (z.state === 'chase' && moved > 0.001 && dist > reach * 1.5) ? Math.atan2(mvx, mvz) : wantFace;
      if (z.state !== 'charge' && z.state !== 'leap') z.yaw += angDiff(z.yaw, face) * Math.min(1, dt * (z.boss ? 3 : 7));
      // animation
      this.animate(z, dt, moved / Math.max(dt, 1e-4));
      z.root.position.set(z.x, z.y || 0, z.z); z.root.rotation.y = z.yaw;
      z.root.updateMatrixWorld();
    }
  },
  animate(z, dt, v) {
    const T = z.T, st = z.state;
    z.phase += dt * T.gait * clamp(v / Math.max(z.speed, 0.5), 0.2, 1.6);
    const sw = Math.sin(z.phase), amp = st === 'charge' || st === 'leap' ? 0.9 : 0.55;
    z.lL.hp.rotation.x = sw * amp; z.lR.hp.rotation.x = -sw * amp;
    z.lL.kn.rotation.x = Math.max(0, Math.sin(z.phase - 1)) * 0.9; z.lR.kn.rotation.x = Math.max(0, Math.sin(z.phase + Math.PI - 1)) * 0.9;
    z.body.position.y = 0.92 + Math.abs(Math.cos(z.phase)) * 0.05;
    let lean = T.lean + (st === 'charge' ? 0.45 : 0) + (st === 'windup' ? -0.25 : 0);
    if (z.type === 'crawler') { z.body.position.y = 0.55; }
    z.body.rotation.x = damp(z.body.rotation.x, lean, 8, dt);
    z.body.rotation.z = Math.sin(z.phase * 0.5) * 0.06;
    z.headG.rotation.z = Math.sin(z.phase * 0.37 + z.yaw) * 0.25; z.headG.rotation.x = -lean * 0.6;
    let aL = T.arms + Math.sin(z.phase * 0.9) * 0.15, aR = T.arms - Math.sin(z.phase * 0.9 + 1) * 0.15;
    if (T.arms > -0.7) { aL = -sw * 0.6 + T.arms; aR = sw * 0.6 + T.arms; }
    if (st === 'attack') { const k = z.t / (z.boss ? 0.5 : 0.35); if (k < 1) { aL = aR = -2.6 * k; } else { aL = aR = -2.6 + (k - 1) * 6; aL = Math.min(aL, -0.3); aR = Math.min(aR, -0.3); } }
    if (st === 'windup' || st === 'spit') { aL = aR = -2.5; z.headG.rotation.x = -0.5; }
    if (st === 'slam') { const k = z.t / 0.9; aL = aR = k < 0.7 ? -3.0 * (k / 0.7) : -3.0 + (k - 0.7) * 12; }
    if (st === 'stunned') { aL = aR = 0.2; z.body.rotation.x = damp(z.body.rotation.x, -0.2, 6, dt); z.headG.rotation.z = Math.sin(z.t * 9) * 0.4; }
    z.aL.sh.rotation.x = damp(z.aL.sh.rotation.x, aL, 14, dt); z.aR.sh.rotation.x = damp(z.aR.sh.rotation.x, aR, 14, dt);
    z.aL.el.rotation.x = -0.3; z.aR.el.rotation.x = -0.3;
    z.aL.sh.rotation.z = -0.1; z.aR.sh.rotation.z = 0.1;
    if (z.stagger > 0) z.body.rotation.x -= 0.4 * z.stagger / 0.25;
  },
  updateDead(z, dt, i) {
    z.deadT += dt;
    if (!z.root.visible) { if (z.deadT > 0.2) { this.release(z); this.list.splice(i, 1); } return; }
    const k = Math.min(1, z.deadT / (z.boss ? 1.6 : 0.55));
    z.body.rotation.x = lerp(z.body.rotation.x, z.fallDir * 1.5, k * k);
    z.body.position.y = lerp(z.body.position.y, 0.25, k);
    z.aL.sh.rotation.x = lerp(z.aL.sh.rotation.x, -2.6, k * 0.3); z.aR.sh.rotation.x = lerp(z.aR.sh.rotation.x, -2.4, k * 0.3);
    z.lL.hp.rotation.x *= 0.9; z.lR.hp.rotation.x *= 0.9;
    if (z.deadT > 0.5 && !z.decalDone) { z.decalDone = true; FX.decal(z.x, z.z, 1.6 * z.s, 'blood', 45); if (z.boss) { G.shake(0.8, z.x, z.z); FX.dust(z.x, 0.3, z.z, 30); } }
    const corpses = this.list.length - this.alive; const life = corpses > 14 ? 2.5 : (z.boss ? 10 : 7);
    if (z.deadT > life) { z.root.position.y -= dt * 0.6; if (z.deadT > life + 2.5) { this.release(z); this.list.splice(i, 1); } }
    z.root.updateMatrixWorld();
  },
  bruteAI(z, dt, dist, dx, dz, los) {
    if (z.state === 'windup') { if (z.t > 0.75) { z.state = 'charge'; z.t = 0; z.chargeAng = Math.atan2(dz, dx); z.chargeSpd = 10; z.chargeHit = false; } return true; }
    if (z.state === 'charge') {
      if (!z.chargeHit && dist < z.T.r * z.s + 0.9) { z.chargeHit = true; G.hurtPlayer(z.dmg * 1.1, z.x, z.z, 'brute'); G.knockPlayer(Math.cos(z.chargeAng) * 14, Math.sin(z.chargeAng) * 14, 5); }
      if (z.t > 1.3) { z.state = 'chase'; z.t = 0; }
      return true;
    }
    if (z.state === 'stunned') return true;
    if (z.state === 'chase' && z.specCd <= 0 && los && dist > 5 && dist < 17) { z.state = 'windup'; z.t = 0; z.specCd = rand(6, 9); Audio.roar(z.x, z.z); return true; }
    return false;
  },
  spitBase(z) { // no shot at the player: rain acid on the base instead
    if (z.state !== 'chase' || z.specCd > 0) return false; const b = Base.near(z.x, z.z, 13); if (!b) return false; z.specCd = rand(3, 4.5); z.yaw = Math.atan2(b.x - z.x, b.z - z.z); G.lob('acid', z.x, 1.7 * z.s, z.z, b.x, b.z, 12, z.dmg); Audio.spit(z.x, z.z); return false;
  },
  spitAI(z, dt, dist, dx, dz, los) {
    if (z.state === 'spit') {
      if (z.t > 0.55 && !z.spat) { z.spat = true; const P = G.player; G.lob('acid', z.x, 1.7 * z.s, z.z, P.x + P.vx * 0.7, P.z + P.vz * 0.7, 13, z.dmg); Audio.spit(z.x, z.z); }
      if (z.t > 0.9) { z.state = 'chase'; z.t = 0; z.spat = false; }
      return true;
    }
    if (z.state === 'chase' && los && dist < 20 && dist > 4 && !(G.fewT > 6)) {
      if (z.specCd <= 0) { z.state = 'spit'; z.t = 0; z.specCd = rand(2.8, 4.0); return true; }
      if (dist < 13) { // hold distance, strafe
        z.strafe = z.strafe || (Math.random() < 0.5 ? 1 : -1); const a = Math.atan2(dz, dx) + z.strafe * Math.PI / 2;
        z.x += Math.cos(a) * z.speed * 0.5 * dt; z.z += Math.sin(a) * z.speed * 0.5 * dt; if (dist < 8) { z.x -= dx / dist * z.speed * 0.6 * dt; z.z -= dz / dist * z.speed * 0.6 * dt; }
        const p = { x: z.x, z: z.z }; if (collideCircle(p, z.T.r, 0.1, 1.6)) z.strafe *= -1; z.x = p.x; z.z = p.z;
        this.animate(z, dt, z.speed * 0.5); z.yaw += angDiff(z.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 6); z.root.position.set(z.x, 0, z.z); z.root.rotation.y = z.yaw;
        return true;
      }
    }
    return false;
  },
  bossAI(z, dt, dist, dx, dz, los) {
    const b = z.T.boss, P = G.player, ang = Math.atan2(dz, dx);
    const hpK = z.hp / z.maxHp;
    if (b === 'zero' && !z.phase2 && hpK < 0.5) { z.phase2 = true; z.speed *= 1.35; Audio.roar(z.x, z.z); G.banner('PATIENT ZERO ENRAGES', 'IT IS ONLY GETTING STARTED', 2.2); for (let i = 0; i < Math.min(6, 18 - Z.alive); i++) G.spawnNear('runner', z.x, z.z); }
    if ((b === 'zero') && z.summon < 2 && hpK < (z.summon === 0 ? 0.75 : 0.3)) { z.summon++; for (let i = 0; i < Math.min(5, 18 - Z.alive); i++) G.spawnNear('runner', z.x, z.z); }
    // ongoing states
    if (z.state === 'windup') { if (z.t > 0.8) { z.state = 'charge'; z.t = 0; z.chargeAng = Math.atan2(dz, dx); z.chargeSpd = b === 'zero' ? 15 : 12; z.chargeHit = false; } return true; }
    if (z.state === 'charge') {
      if (!z.chargeHit && dist < z.T.r * 1.2 + 1) { z.chargeHit = true; G.hurtPlayer(z.dmg * 1.2, z.x, z.z, z.type); G.knockPlayer(Math.cos(z.chargeAng) * 16, Math.sin(z.chargeAng) * 16, 6); }
      if (Math.random() < 0.5) FX.dust(z.x, 0.1, z.z, 1);
      if (z.t > 1.4) { z.state = 'chase'; z.t = 0; } return true;
    }
    if (z.state === 'slam') {
      if (z.t > 0.9 && !z.slammed) { z.slammed = true; const R = b === 'colossus' ? 13 : 9; G.shockwave(z.x, z.z, R, z.dmg * 0.8); Audio.slam(z.x, z.z); G.shake(1.0, z.x, z.z); FX.dust(z.x, 0.2, z.z, 30); FX.decal(z.x, z.z, 5 * z.s / 2.4, 'scorch', 20); }
      if (z.t > 1.5) { z.state = 'chase'; z.t = 0; z.slammed = false; } return true;
    }
    if (z.state === 'spit') {
      const n = b === 'brood' ? 5 : b === 'zero' ? 4 : 1;
      if (z.t > 0.6 && !z.spat) { z.spat = true; for (let i = 0; i < n; i++) { const sp = (i - (n - 1) / 2) * 2.2; const px = P.x + P.vx * 0.6 + Math.cos(ang + Math.PI / 2) * sp, pz = P.z + P.vz * 0.6 + Math.sin(ang + Math.PI / 2) * sp; G.lob('acid', z.x, 2.6 * z.s / 2, z.z, px, pz, 14, z.dmg * 0.5); } Audio.spit(z.x, z.z); }
      if (z.t > 1.0) { z.state = 'chase'; z.t = 0; z.spat = false; } return true;
    }
    if (z.state === 'throw') {
      if (z.t > 0.9 && !z.spat) { z.spat = true; G.lob('rock', z.x, 4.5, z.z, P.x + P.vx * 0.8, P.z + P.vz * 0.8, 20, z.dmg * 0.9); }
      if (z.t > 1.3) { z.state = 'chase'; z.t = 0; z.spat = false; } return true;
    }
    if (z.state === 'leap') {
      if (z.t < 0.05) { FX.acid(z.x, 1, z.z, 10); }
      if (!z.chargeHit && dist < 2.4) { z.chargeHit = true; G.hurtPlayer(z.dmg, z.x, z.z, z.type); G.knockPlayer(Math.cos(z.chargeAng) * 10, Math.sin(z.chargeAng) * 10, 5); }
      if (Math.random() < 0.8) FX.add.emit(z.x, 1.5 * z.s / 2, z.z, 0, 0.5, 0, 0.4, 0.5, 0.2, 0.8, 1, 0.8, 0, 1, 1);
      if (z.t > 0.45) { z.state = 'chase'; z.t = 0; } return true;
    }
    if (z.state === 'stunned' || z.state === 'attack') return z.state === 'stunned';
    if (z.state !== 'chase') return false;
    // choose an ability
    if (b === 'brood' && z.spec2 <= 0) { z.spec2 = rand(9, 12); const n = Math.min(4 + Math.floor(G.wave / 10), 16 - Z.alive); for (let i = 0; i < n; i++) G.spawnNear('crawler', z.x, z.z); Audio.screech(z.x, z.z); FX.acid(z.x, 2, z.z, 30); }
    if (z.specCd <= 0 && dist > 3) {
      const opts = { butcher: ['charge', 'slam', 'charge'], brood: ['spit', 'spit', 'slam'], colossus: ['throw', 'slam', 'throw'], zero: ['charge', 'spit', 'leap', 'slam', 'leap'] }[b];
      let pickA = pick(opts);
      if (pickA === 'slam' && dist > 10) pickA = opts[0];
      if ((pickA === 'charge' || pickA === 'leap' || pickA === 'throw' || pickA === 'spit') && !los) pickA = dist < 9 ? 'slam' : null;
      if (pickA) {
        z.specCd = (b === 'zero' ? rand(2.5, 4) : rand(3.8, 6)) * (z.phase2 ? 0.7 : 1);
        if (pickA === 'charge') { z.state = 'windup'; z.t = 0; Audio.roar(z.x, z.z); }
        else if (pickA === 'slam') { z.state = 'slam'; z.t = 0; G.telegraph(z.x, z.z, z.T.boss === 'colossus' ? 13 : 9, 0.9); }
        else if (pickA === 'spit') { z.state = 'spit'; z.t = 0; }
        else if (pickA === 'throw') { z.state = 'throw'; z.t = 0; }
        else if (pickA === 'leap') { z.state = 'leap'; z.t = 0; z.chargeAng = ang + rand(-0.25, 0.25); z.chargeSpd = Math.min(28, dist * 2.4); z.chargeHit = false; Audio.screech(z.x, z.z); }
        return true;
      }
    }
    if (dist < 8 && z.specCd <= 0 && (b === 'butcher' || b === 'colossus')) { z.state = 'slam'; z.t = 0; z.specCd = rand(4, 6); G.telegraph(z.x, z.z, b === 'colossus' ? 13 : 9, 0.9); return true; }
    return false;
  }
};
