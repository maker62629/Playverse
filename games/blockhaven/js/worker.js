'use strict';
// Background world builder: terrain, flood-fill light and meshes, so the game itself never stutters while it streams.
importScripts('core.js' + self.location.search, 'gen.js' + self.location.search);
let gen = null, chunks = new Map(), edits = new Map(), dirty = new Set(), pcx = 0, pcz = 0, R = 4, spiral = [], cursor = 0, epoch = 0;

// ---------------- light ----------------
// neighbour order matches FACES: +x -x +y -y +z -z
let qc = [], qi = [], qn = 0;
const push = (c, i) => { qc[qn] = c; qi[qn++] = i; };
let nC = null, nI = 0;
function step(c, i, f) {
  switch (f) {
    case 0: if ((i & 15) === 15) { nC = c.nb[0]; nI = i - 15; } else { nC = c; nI = i + 1; } break;
    case 1: if ((i & 15) === 0) { nC = c.nb[1]; nI = i + 15; } else { nC = c; nI = i - 1; } break;
    case 2: nI = i + 256; nC = nI < 32768 ? c : null; break;
    case 3: nI = i - 256; nC = nI >= 0 ? c : null; break;
    case 4: if ((i & 240) === 240) { nC = c.nb[2]; nI = i - 240; } else { nC = c; nI = i + 16; } break;
    default: if ((i & 240) === 0) { nC = c.nb[3]; nI = i + 240; } else { nC = c; nI = i - 16; }
  }
  return nC !== null;
}
function mark(c, i) {
  c.lightDirty = true; if (!c.meshed) return;
  const y = i >> 8, s = y >> 4, lx = i & 15, lz = (i >> 4) & 15; let m = 1 << s; if ((y & 15) === 0 && s) m |= 1 << (s - 1); if ((y & 15) === 15 && s < 7) m |= 1 << (s + 1);
  c.dirty |= m; dirty.add(c);
  if (lx === 0 || lx === 15 || lz === 0 || lz === 15) for (let dx = lx === 0 ? -1 : 0; dx <= (lx === 15 ? 1 : 0); dx++) for (let dz = lz === 0 ? -1 : 0; dz <= (lz === 15 ? 1 : 0); dz++) if (dx || dz) { const n = chunks.get(ckey(c.cx + dx, c.cz + dz)); if (n && n.meshed) { n.dirty |= m; dirty.add(n); } }
}
function spread(sh) {
  const inv = 0xF0 >> sh; // mask of the other channel
  for (let h = 0; h < qn; h++) {
    const c = qc[h], i = qi[h], l = (c.light[i] >> sh) & 15; if (l < 2) continue;
    for (let f = 0; f < 6; f++) {
      if (!step(c, i, f)) continue;
      const op = OPA[nC.d[nI]]; if (op > 14) continue;
      const nl = sh === 4 && f === 3 && l === 15 && op === 0 ? 15 : l - (op > 1 ? op : 1);
      if (nl > ((nC.light[nI] >> sh) & 15)) { nC.light[nI] = (nC.light[nI] & inv) | (nl << sh); mark(nC, nI); push(nC, nI); }
    }
  }
  qn = 0; if (qc.length > 60000) { qc = []; qi = []; }
}
function unlight(c0, i0, sh) {
  const inv = 0xF0 >> sh, l0 = (c0.light[i0] >> sh) & 15; qn = 0;
  if (!l0) return;
  const rc = [c0], ri = [i0], rl = [l0]; c0.light[i0] &= inv; mark(c0, i0);
  for (let h = 0; h < rc.length; h++) {
    const c = rc[h], i = ri[h], l = rl[h];
    for (let f = 0; f < 6; f++) {
      if (!step(c, i, f)) continue; const cc = nC, ci = nI, nl = (cc.light[ci] >> sh) & 15; if (!nl) continue;
      if (nl < l || (sh === 4 && f === 3 && l === 15 && nl === 15)) {
        cc.light[ci] &= inv; mark(cc, ci); rc.push(cc); ri.push(ci); rl.push(nl);
        if (sh === 0 && GLOW[cc.d[ci]]) { cc.light[ci] |= GLOW[cc.d[ci]]; push(cc, ci); }
      } else push(cc, ci);
    }
  }
}
function initLight(c) {
  const d = c.d, L = c.light; let max = 0;
  const tops = new Uint8Array(256);
  for (let k = 0; k < 256; k++) { let y = CH - 1; while (y > 0 && OPA[d[k + (y << 8)]] === 0) y--; tops[k] = y; if (y > max) max = y; }
  c.max = max;
  for (let k = 0; k < 256; k++) { let l = 15; for (let y = CH - 1; y >= 0 && l > 0; y--) { const o = OPA[d[k + (y << 8)]]; if (o > 14) break; if (l < 15 || o) l -= o > 1 ? o : 1; if (l > 0) L[k + (y << 8)] = l << 4; } }
  qn = 0;
  for (let k = 0; k < 256; k++) {
    let lim = tops[k]; const x = k & 15, z = k >> 4;
    if (x) lim = Math.max(lim, tops[k - 1]); if (x < 15) lim = Math.max(lim, tops[k + 1]); if (z) lim = Math.max(lim, tops[k - 16]); if (z < 15) lim = Math.max(lim, tops[k + 16]);
    for (let y = lim; y >= 0; y--) { const i = k + (y << 8); if (L[i] >> 4 > 1) push(c, i); else if (y < tops[k]) break; }
  }
  spread(4);
  for (let i = 0; i < 32768; i++) { const g = GLOW[d[i]]; if (g) { L[i] = (L[i] & 0xF0) | g; push(c, i); const id = d[i]; if (id === NEST || id === BEACON || id === BEACON_LIT) c.special.push(i, id); } }
  spread(0);
}
function joinLight(c) {
  for (let s = 0; s < 4; s++) {
    const n = c.nb[s]; if (!n) continue; const top = Math.min(CH - 1, Math.max(c.max, n.max) + 1);
    for (const sh of [4, 0]) {
      for (let y = 0; y <= top; y++) for (let k = 0; k < 16; k++) {
        const a = (s === 0 ? 15 + (k << 4) : s === 1 ? k << 4 : s === 2 ? k + 240 : k) + (y << 8), b = (s === 0 ? k << 4 : s === 1 ? 15 + (k << 4) : s === 2 ? k : k + 240) + (y << 8);
        const la = (c.light[a] >> sh) & 15, lb = (n.light[b] >> sh) & 15; if (la > lb + 1) push(c, a); else if (lb > la + 1) push(n, b);
      }
      spread(sh);
    }
  }
}

// ---------------- chunks ----------------
function makeChunk(cx, cz) {
  const g = gen.generate(cx, cz), key = ckey(cx, cz), c = { cx, cz, key, d: g.d, dirs: g.dirs, light: new Uint8Array(32768), nb: [null, null, null, null], meshed: false, dirty: 0, lightDirty: true, max: 0, special: [] };
  const e = edits.get(key); if (e) for (const [i, v] of e) { c.d[i] = v & 255; if (B[v & 255].oriented) c.dirs.set(i, v >> 8); else c.dirs.delete(i); }
  const cols = gen.cols(cx, cz); c.t = cols.t; c.m = cols.m;
  chunks.set(key, c);
  [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([x, z], s) => { const n = chunks.get(ckey(cx + x, cz + z)); if (n) { c.nb[s] = n; n.nb[s ^ 1] = c; } });
  initLight(c); joinLight(c);
  const data = c.d.slice();
  postMessage({ t: 'chunk', e: epoch, cx, cz, data, dirs: [...c.dirs], special: c.special, biome: cols.b.slice(), tint: [cols.t.slice(), cols.m.slice()] }, [data.buffer]);
  return c;
}
function setBlock(x, y, z, id, dir) {
  const key = ckey(x >> 4, z >> 4), i = (x & 15) + ((z & 15) << 4) + (y << 8);
  let e = edits.get(key); if (!e) edits.set(key, e = new Map()); e.set(i, id | (dir || 0) << 8);
  const c = chunks.get(key); if (!c) return;
  const old = c.d[i]; c.d[i] = id; if (B[id].oriented) c.dirs.set(i, dir || 0); else c.dirs.delete(i);
  if (y > c.max && OPA[id]) c.max = y;
  mark(c, i);
  if (OPA[old] !== OPA[id] || GLOW[old] || GLOW[id]) {
    unlight(c, i, 0); if (GLOW[id]) { c.light[i] = (c.light[i] & 0xF0) | GLOW[id]; push(c, i); } for (let f = 0; f < 6; f++) if (step(c, i, f)) push(nC, nI); spread(0);
    unlight(c, i, 4); for (let f = 0; f < 6; f++) if (step(c, i, f)) push(nC, nI); spread(4);
  }
}

// ---------------- meshing ----------------
class Buf {
  constructor() { this.cap = 2048; this.p = new Int16Array(this.cap * 4); this.a = new Uint8Array(this.cap * 4); this.b = new Uint8Array(this.cap * 4); this.n = 0; }
  room() { if (this.n + 4 <= this.cap) return this.n < 65000; if (this.n > 65000) return false; this.cap *= 2; for (const [k, C] of [['p', Int16Array], ['a', Uint8Array], ['b', Uint8Array]]) { const q = new C(this.cap * 4); q.set(this[k]); this[k] = q; } return true; }
  vert(x, y, z, layer, sky, blk, ao, flag, u, v, t, m) { const i = this.n++ * 4, p = this.p, a = this.a, b = this.b; p[i] = x; p[i + 1] = y; p[i + 2] = z; p[i + 3] = layer; a[i] = sky; a[i + 1] = blk; a[i + 2] = ao; a[i + 3] = flag; b[i] = u; b[i + 1] = v; b[i + 2] = t; b[i + 3] = m; }
  out() { if (!this.n) return null; const n = this.n * 4, o = { n: this.n, p: this.p.slice(0, n), a: this.a.slice(0, n), b: this.b.slice(0, n) }; this.n = 0; return o; }
}
const SOLIDB = new Buf(), CUTB = new Buf(), WATB = new Buf();
const pb = new Uint8Array(5832), pl = new Uint8Array(5832), NOFF = [1, -1, 324, -324, 18, -18];
const AO = [0.45, 0.65, 0.83, 1];
FACES.forEach((F, f) => {
  const ax = f >> 1 === 0 ? 0 : f >> 1 === 1 ? 1 : 2, st = [1, 324, 18], t1 = (ax + 1) % 3, t2 = (ax + 2) % 3;
  F.off = F.c.map(c => { const a = (c[t1] * 2 - 1) * st[t1], b = (c[t2] * 2 - 1) * st[t2]; return [a, b, a + b]; });
});
const UVC = [[0, 0], [16, 0], [16, 16], [0, 16]];
function fuv(f, x, y, z) { switch (f) { case 0: return [16 - z, y]; case 1: return [z, y]; case 2: return [x, 16 - z]; case 3: return [x, z]; case 4: return [x, y]; default: return [16 - x, y]; } }
function fillPad(c, sy) {
  const nb = []; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) nb.push(dx || dz ? chunks.get(ckey(c.cx + dx, c.cz + dz)) : c);
  const y0 = sy * 16;
  for (let y = -1; y <= 16; y++) {
    const wy = y + y0, o = (y + 1) * 324;
    if (wy < 0) { pb.fill(BEDROCK, o, o + 324); pl.fill(0, o, o + 324); continue; }
    if (wy >= CH) { pb.fill(0, o, o + 324); pl.fill(0xF0, o, o + 324); continue; }
    const b = wy << 8;
    for (let z = -1; z <= 16; z++) {
      const rz = z < 0 ? 0 : z > 15 ? 2 : 1, lz = (z & 15) << 4, q = o + (z + 1) * 18, m = nb[rz * 3 + 1], l = nb[rz * 3], r = nb[rz * 3 + 2], s = b + lz;
      const md = m.d, ml = m.light; for (let x = 0; x < 16; x++) { pb[q + 1 + x] = md[s + x]; pl[q + 1 + x] = ml[s + x]; }
      pb[q] = l.d[s + 15]; pl[q] = l.light[s + 15]; pb[q + 17] = r.d[s]; pl[q + 17] = r.light[s];
    }
  }
}
const seen = new Uint8Array(4096), stack = new Int16Array(4096);
function connectivity(c, sy) {
  const base = sy << 12, d = c.d, all = [63, 63, 63, 63, 63, 63]; let solid = 0;
  for (let i = 0; i < 4096; i++) { const o = OPAQUE[d[base + i]]; seen[i] = o; solid += o; }
  if (solid < 200) return all; const conn = [0, 0, 0, 0, 0, 0]; if (solid === 4096) return conn;
  for (let s = 0; s < 4096; s++) {
    if (seen[s]) continue; const x0 = s & 15, z0 = (s >> 4) & 15, y0 = s >> 8; if (x0 && x0 < 15 && z0 && z0 < 15 && y0 && y0 < 15) continue; // only pockets touching a side matter
    let n = 0, mask = 0; stack[n++] = s; seen[s] = 1;
    while (n) {
      const i = stack[--n], x = i & 15, z = (i >> 4) & 15, y = i >> 8;
      if (x < 15) { if (!seen[i + 1]) { seen[i + 1] = 1; stack[n++] = i + 1; } } else mask |= 1; if (x) { if (!seen[i - 1]) { seen[i - 1] = 1; stack[n++] = i - 1; } } else mask |= 2;
      if (y < 15) { if (!seen[i + 256]) { seen[i + 256] = 1; stack[n++] = i + 256; } } else mask |= 4; if (y) { if (!seen[i - 256]) { seen[i - 256] = 1; stack[n++] = i - 256; } } else mask |= 8;
      if (z < 15) { if (!seen[i + 16]) { seen[i + 16] = 1; stack[n++] = i + 16; } } else mask |= 16; if (z) { if (!seen[i - 16]) { seen[i - 16] = 1; stack[n++] = i - 16; } } else mask |= 32;
    }
    for (let f = 0; f < 6; f++) if (mask >> f & 1) conn[f] |= mask;
  }
  return conn;
}
const vs = [0, 0, 0, 0], vb = [0, 0, 0, 0], va = [0, 0, 0, 0];
function meshSection(c, sy) {
  const base = sy << 12, d = c.d; let any = false; for (let i = 0; i < 4096; i++) if (d[base + i]) { any = true; break; }
  if (!any) return null;
  fillPad(c, sy);
  const wx = c.cx * 16, wz = c.cz * 16;
  const get = (x, y, z) => pb[(x + 1) + (z + 1) * 18 + (y + 1) * 324];
  for (let y = 0; y < 16; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
    const p = (x + 1) + (z + 1) * 18 + (y + 1) * 324, id = pb[p]; if (!id) continue;
    const kind = KIND[id], b = B[id], ci = x + (z << 4), t = c.t[ci], m = c.m[ci], glow = GLOW[id] ? 32 : 0, tint = b.tint ? 16 : 0, X = x * 16, Y = y * 16, Z = z * 16;
    if (kind === 1) {
      const buf = b.cutout ? CUTB : SOLIDB; let front = -1; if (b.oriented) { const q = c.dirs.get(base + ci + (y << 8)); front = q == null ? 4 : q & 7; }
      const sway = b.leaf ? 8 : 0;
      for (let f = 0; f < 6; f++) {
        const np = p + NOFF[f], nid = pb[np]; if (OPAQUE[nid] || (b.selfCull && nid === id)) continue; if (!buf.room()) break;
        const F = FACES[f], tex = f === front ? b.front : f === 2 ? b.tex[0] : f === 3 ? b.tex[1] : b.tex[2], n0 = pl[np];
        for (let k = 0; k < 4; k++) {
          const o = F.off[k], q1 = np + o[0], q2 = np + o[1], q3 = np + o[2], s1 = OPAQUE[pb[q1]], s2 = OPAQUE[pb[q2]], s3 = s1 & s2 ? 1 : OPAQUE[pb[q3]];
          let sk = n0 >> 4, bl = n0 & 15, n = 1; if (!s1) { sk += pl[q1] >> 4; bl += pl[q1] & 15; n++; } if (!s2) { sk += pl[q2] >> 4; bl += pl[q2] & 15; n++; } if (!s3) { sk += pl[q3] >> 4; bl += pl[q3] & 15; n++; }
          vs[k] = sk * 17 / n; vb[k] = bl * 17 / n; va[k] = AO[s1 & s2 ? 0 : 3 - s1 - s2 - s3] * 255;
        }
        const r = va[0] + va[2] + (vs[0] + vs[2] + vb[0] + vb[2]) * 0.2 < va[1] + va[3] + (vs[1] + vs[3] + vb[1] + vb[3]) * 0.2 ? 1 : 0;
        for (let j = 0; j < 4; j++) { const k = (j + r) & 3, cc = F.c[k]; buf.vert(X + cc[0] * 16, Y + cc[1] * 16, Z + cc[2] * 16, tex, vs[k], vb[k], va[k], f | glow | tint | sway, UVC[k][0], UVC[k][1], t, m); }
      }
    } else if (kind === 2) {
      const l = pl[p], sk = (l >> 4) * 17, bl = (l & 15) * 17, h = hash3(wx + x, 5, wz + z, 1), jx = b.plant && !b.crop ? ((h * 7) | 0) - 3 : 0, jz = b.plant && !b.crop ? ((h * 49 | 0) % 7) - 3 : 0, sway = b.plant ? 8 : 0;
      for (const [x0, z0, x1, z1] of [[2, 2, 14, 14], [14, 2, 2, 14]]) for (let s = 0; s < 2; s++) {
        if (!CUTB.room()) break; const ax = s ? x1 : x0, az = s ? z1 : z0, bx = s ? x0 : x1, bz = s ? z0 : z1, fl = 6 | glow | tint;
        CUTB.vert(X + ax + jx, Y, Z + az + jz, b.tex[0], sk, bl, 215, fl, 0, 0, t, m); CUTB.vert(X + bx + jx, Y, Z + bz + jz, b.tex[0], sk, bl, 215, fl, 16, 0, t, m);
        CUTB.vert(X + bx + jx, Y + 16, Z + bz + jz, b.tex[0], sk, bl, 255, fl | sway, 16, 16, t, m); CUTB.vert(X + ax + jx, Y + 16, Z + az + jz, b.tex[0], sk, bl, 255, fl | sway, 0, 16, t, m);
      }
    } else if (kind === 3) {
      const buf = b.cutout ? CUTB : SOLIDB, dir = c.dirs.get(base + ci + (y << 8)) || 0, own = pl[p];
      for (const bx of boxesFor(id, dir, get, x, y, z)) for (let f = 0; f < 6; f++) {
        const ax = [0, 3, 1, 4, 2, 5], flush = f === 0 ? bx[3] === 16 : f === 1 ? bx[0] === 0 : f === 2 ? bx[4] === 16 : f === 3 ? bx[1] === 0 : f === 4 ? bx[5] === 16 : bx[2] === 0;
        const nl = pl[p + NOFF[f]]; if (flush && OPAQUE[pb[p + NOFF[f]]]) continue; if (!buf.room()) break;
        const F = FACES[f], sk = Math.max(own >> 4, flush ? nl >> 4 : 0) * 17, bl = Math.max(own & 15, flush ? nl & 15 : 0) * 17;
        let tex = f === 2 ? b.tex[0] : f === 3 ? b.tex[1] : b.tex[2]; if (id === DOOR) tex = dir & 16 ? T.door_top : T.door_bottom;
        for (let k = 0; k < 4; k++) { const cc = F.c[k], px = cc[0] ? bx[3] : bx[0], py = cc[1] ? bx[4] : bx[1], pz = cc[2] ? bx[5] : bx[2], uv = fuv(f, px, py, pz); let u = uv[0], v = uv[1]; if (id === LANTERN && f !== 2 && f !== 3) { v += 2; } buf.vert(X + px, Y + py, Z + pz, tex, sk, bl, 240, f | glow | tint, u, v, t, m); }
      }
    } else {
      const lava = id === LAVA, buf = lava ? SOLIDB : WATB, low = pb[p + 324] !== id, h = low ? 14 : 16;
      for (let f = 0; f < 6; f++) {
        const np = p + NOFF[f], nid = pb[np]; if (nid === id || (OPAQUE[nid] && !(f === 2 && low))) continue; if (!buf.room()) break;
        const F = FACES[f], l = Math.max(pl[np] >> 4, pl[p] >> 4) * 17, bl = Math.max(pl[np] & 15, pl[p] & 15) * 17;
        for (let k = 0; k < 4; k++) { const cc = F.c[k]; buf.vert(X + cc[0] * 16, Y + (cc[1] ? h : 0), Z + cc[2] * 16, b.tex[0], l, bl, 255, f | glow | (low && cc[1] ? 64 : 0), UVC[k][0], UVC[k][1], t, m); }
      }
    }
  }
  return { o: SOLIDB.out(), c: CUTB.out(), w: WATB.out() };
}
function meshChunk(c, mask) {
  const secs = [], tr = [];
  for (let sy = 0; sy < SECTIONS; sy++) {
    if (!(mask >> sy & 1)) continue; const q = meshSection(c, sy) || {}; q.sy = sy; q.conn = connectivity(c, sy); secs.push(q);
    for (const k of ['o', 'c', 'w']) if (q[k]) tr.push(q[k].p.buffer, q[k].a.buffer, q[k].b.buffer);
  }
  let light = null; if (c.lightDirty) { light = c.light.slice(); tr.push(light.buffer); c.lightDirty = false; }
  c.meshed = true; c.dirty &= ~mask;
  postMessage({ t: 'mesh', e: epoch, cx: c.cx, cz: c.cz, secs, light }, tr);
}

// ---------------- streaming ----------------
function setView(cx, cz, r) {
  if (r !== R || !spiral.length) { R = r; spiral = []; for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) { const q = x * x + z * z; if (q <= (R + 0.5) * (R + 0.5)) spiral.push([x, z, q]); } spiral.sort((a, b) => a[2] - b[2]); }
  pcx = cx; pcz = cz; cursor = 0; const lim = R + 3;
  for (const c of chunks.values()) if (Math.abs(c.cx - pcx) > lim || Math.abs(c.cz - pcz) > lim) { chunks.delete(c.key); dirty.delete(c); for (let s = 0; s < 4; s++) if (c.nb[s]) c.nb[s].nb[s ^ 1] = null; postMessage({ t: 'drop', e: epoch, cx: c.cx, cz: c.cz }); }
}
function job() {
  if (dirty.size) {
    let best = null, bd = 1e9; for (const c of dirty) { const q = (c.cx - pcx) ** 2 + (c.cz - pcz) ** 2; if (q < bd) { bd = q; best = c; } }
    dirty.delete(best); if (best.dirty) meshChunk(best, best.dirty); return true;
  }
  while (cursor < spiral.length) {
    const s = spiral[cursor], cx = pcx + s[0], cz = pcz + s[1], c = chunks.get(ckey(cx, cz));
    if (c && c.meshed) { cursor++; continue; }
    if (!c) { makeChunk(cx, cz); return true; }
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (!chunks.has(ckey(cx + dx, cz + dz))) { makeChunk(cx + dx, cz + dz); return true; }
    meshChunk(c, 255); cursor++; return true;
  }
  return false;
}
const ch = new MessageChannel(); let running = false;
ch.port1.onmessage = () => { const t0 = performance.now(); let more = true; while (more && performance.now() - t0 < 6) more = gen ? job() : false; if (more) ch.port2.postMessage(0); else { if (running && gen) postMessage({ t: 'idle', e: epoch }); running = false; } };
const kick = () => { if (!running) { running = true; ch.port2.postMessage(0); } };
onmessage = e => {
  const m = e.data;
  if (m.t === 'init') { epoch = m.e; gen = new Gen(m.seed, m.ver); chunks = new Map(); dirty = new Set(); edits = new Map(m.edits.map(([k, a]) => [k, new Map(a)])); spiral = []; cursor = 0; setView(m.cx, m.cz, m.rd); }
  else if (m.t === 'view') { if (gen) setView(m.cx, m.cz, m.rd); }
  else if (m.t === 'set') { if (gen) for (const s of m.list) setBlock(...s); }
  else if (m.t === 'stop') { gen = null; chunks = new Map(); dirty = new Set(); }
  kick();
};
