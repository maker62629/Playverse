'use strict';
// Terrain. Version 1 reproduces worlds made before the remake block for block, so old saves still line up. New worlds use version 2.
const BIOME = { PLAINS: 0, FOREST: 1, DESERT: 2, SNOWY: 3, MOUNTAINS: 4, OCEAN: 5, BEACH: 6, TAIGA: 7, SWAMP: 8, AMBER: 9, BLOSSOM: 10, RIVER: 11 };
const BIOME_NAMES = ['Plains', 'Oak Forest', 'Desert', 'Snowfields', 'Mountains', 'Ocean', 'Beach', 'Pine Taiga', 'Swamp', 'Amber Grove', 'Blossom Vale', 'River'];
function spline(pts, x) { if (x <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (x < pts[i][0]) { const a = pts[i - 1], b = pts[i], t = (x - a[0]) / (b[0] - a[0]); return lerp(a[1], b[1], t * t * (3 - 2 * t)); } return pts[pts.length - 1][1]; }
const BASE = [[-0.6, 18], [-0.3, 27], [-0.12, 37], [-0.03, 42], [0.15, 46], [0.35, 51], [0.7, 58]];

class Gen {
  constructor(seed, ver) {
    this.seed = seed >>> 0; this.ver = ver;
    const s = k => (hash3(k, 7, 13, this.seed) * 4294967296) >>> 0;
    this.n = { a: new Noise(s(1)), b: new Noise(s(2)), c: new Noise(s(3)), d: new Noise(s(4)), e: new Noise(s(5)), f: new Noise(s(6)), g: new Noise(s(7)), h: new Noise(s(8)), ca: new Noise(s(9)), cb: new Noise(s(10)), cc: new Noise(s(11)) };
    this.caveGrid = new Float32Array(5 * 33 * 5); this.cache = new Map(); this._beacons = null;
  }
  column(x, z) { return this.ver === 1 ? this.column1(x, z) : this.column2(x, z); }
  column1(wx, wz) {
    const n = this.n;
    const cont = n.a.fbm2(wx / 700, wz / 700, 4), hills = n.b.fbm2(wx / 190, wz / 190, 4), det = n.c.fbm2(wx / 45, wz / 45, 3), mt = n.d.fbm2(wx / 420, wz / 420, 4);
    const ridge = 1 - Math.abs(n.e.fbm2(wx / 150, wz / 150, 3));
    const temp = n.f.fbm2(wx / 1000, wz / 1000, 3), moist = n.g.fbm2(wx / 800, wz / 800, 3);
    let h = SEA + 3 + cont * 20 + hills * 9 * (0.6 + Math.max(0, cont)) + det * 2.5;
    const mf = smoothstep(0.12, 0.5, mt);
    h += mf * (ridge * ridge) * 50 + mf * 8;
    h = Math.round(clamp(h, 6, CH - 14));
    let biome;
    if (h > SEA + 28 && mf > 0.35) biome = BIOME.MOUNTAINS;
    else if (h < SEA) biome = temp < -0.3 ? BIOME.SNOWY : BIOME.OCEAN;
    else if (temp < -0.3) biome = BIOME.SNOWY;
    else if (temp > 0.28 && moist < 0.08) biome = BIOME.DESERT;
    else if (h <= SEA + 1) biome = BIOME.BEACH;
    else if (moist > 0.08) biome = BIOME.FOREST;
    else biome = BIOME.PLAINS;
    return { h, biome, temp, moist, ent: false };
  }
  column2(x, z) {
    const n = this.n, w1 = n.e.n2(x / 140, z / 140), w2 = n.e.n2(x / 140 + 90, z / 140 - 40), wx = x + w1 * 22, wz = z + w2 * 22;
    const cont = n.a.fbm2(wx / 560, wz / 560, 4) + 0.1, ero = n.d.fbm2(wx / 400, wz / 400, 3);
    const ridge = 1 - Math.abs(n.e.fbm2(wx / 180, wz / 180, 4));
    const temp = n.f.fbm2(wx / 720, wz / 720, 3) * 1.25, moist = n.g.fbm2(wx / 560, wz / 560, 3) * 1.25, odd = n.h.fbm2(wx / 430 + 50, wz / 430, 2);
    const land = smoothstep(-0.06, 0.1, cont), mf = smoothstep(0.1, 0.42, ero) * land;
    let h = spline(BASE, cont) + n.c.fbm2(wx / 95, wz / 95, 3) * (3 + 5 * land) + n.c.n2(x / 24, z / 24) * 0.8;
    h += mf * (Math.pow(ridge, 2.6) * 54 + 5);
    const desert = temp > 0.24 && moist < 0.06;
    if (desert && mf < 0.3) h += smoothstep(0.24, 0.3, n.h.n2(wx / 75, wz / 75)) * 11 * land;
    const rv = Math.abs(n.b.fbm2(wx / 340, wz / 340, 3)), rf = smoothstep(0.075, 0.022, rv) * (1 - mf * 0.85) * land;
    let river = false;
    if (rf > 0 && h > SEA - 3) { h = lerp(h, SEA - 4, rf); river = rf > 0.6; }
    h = Math.round(clamp(h, 6, CH - 12));
    let biome;
    if (h < SEA) biome = temp < -0.4 ? BIOME.SNOWY : river ? BIOME.RIVER : BIOME.OCEAN;
    else if (h > SEA + 30 && mf > 0.3) biome = BIOME.MOUNTAINS;
    else if (temp < -0.4) biome = BIOME.SNOWY;
    else if (temp < -0.14) biome = BIOME.TAIGA;
    else if (desert) biome = BIOME.DESERT;
    else if (h <= SEA + 1 && !river && cont < 0.02) biome = BIOME.BEACH;
    else if (odd > 0.27) biome = BIOME.BLOSSOM;
    else if (odd < -0.27) biome = BIOME.AMBER;
    else if (moist > 0.24 && h <= SEA + 4) biome = BIOME.SWAMP;
    else if (moist > -0.02) biome = BIOME.FOREST;
    else biome = BIOME.PLAINS;
    const ent = h > SEA + 2 && n.h.n2(x / 80 + 300, z / 80) > 0.5;
    return { h, biome, temp, moist, ent };
  }
  cols(cx, cz) {
    const k = ckey(cx, cz); let c = this.cache.get(k); if (c) return c;
    c = { h: new Int16Array(256), b: new Uint8Array(256), t: new Uint8Array(256), m: new Uint8Array(256), ent: new Uint8Array(256), trees: null };
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const q = this.column(cx * 16 + x, cz * 16 + z), i = x + z * 16;
      let t = q.temp, m = q.moist; if (q.biome === BIOME.AMBER) { t = 0.75; m = -0.75; } else if (q.biome === BIOME.SWAMP) { t = 0.3; m = 0.9; } else if (q.biome === BIOME.BLOSSOM) { t = 0.15; m = 0.45; }
      c.h[i] = q.h; c.b[i] = q.biome; c.t[i] = clamp(t * 0.8 + 0.5, 0, 1) * 255; c.m[i] = clamp(m * 0.8 + 0.5, 0, 1) * 255; c.ent[i] = q.ent ? 1 : 0;
    }
    this.cache.set(k, c); if (this.cache.size > 1400) { let n = 300; for (const q of this.cache.keys()) { this.cache.delete(q); if (!--n) break; } }
    return c;
  }
  hAt(x, z) { return this.cols(x >> 4, z >> 4).h[(x & 15) + ((z & 15) << 4)]; }
  findSpawn() {
    const nice = b => b === BIOME.FOREST || b === BIOME.BLOSSOM || b === BIOME.AMBER || b === BIOME.PLAINS || b === BIOME.TAIGA;
    let any = null;
    for (let r = 0; r < 1200; r += 8) {
      const steps = Math.max(1, Math.round(r / 6));
      for (let s = 0; s < steps; s++) {
        const a = s / steps * Math.PI * 2, x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r), c = this.column(x, z);
        if (c.h < SEA + 2 || c.h > SEA + 26 || c.ent) continue;
        if (!any && c.biome !== BIOME.OCEAN) any = { x: x + 0.5, y: c.h + 2, z: z + 0.5 };
        if (this.ver === 1 ? any : nice(c.biome) && this.flat(x, z, c.h)) return { x: x + 0.5, y: c.h + 2, z: z + 0.5 };
      }
      if (any && r > 700) break;
    }
    return any || { x: 0.5, y: 90, z: 0.5 };
  }
  flat(x, z, h) { for (const [a, b] of [[10, 0], [-10, 0], [0, 10], [0, -10], [6, 6], [-6, -6]]) { const q = this.column(x + a, z + b).h; if (Math.abs(q - h) > 3 || q <= SEA) return false; } return true; }

  // ---------------- landmarks ----------------
  beacons() {
    if (this._beacons) return this._beacons;
    const sp = this.findSpawn(), out = [], a0 = hash3(5, 1, 9, this.seed) * Math.PI * 2;
    for (let k = 0; k < 4; k++) {
      const a = a0 + k * Math.PI / 2 + (hash3(k, 3, 3, this.seed) - 0.5) * 0.5; let r = 170 + k * 60, best = null;
      for (let i = 0; i < 60; i++, r += 9) {
        const x = Math.round(sp.x + Math.cos(a) * r), z = Math.round(sp.z + Math.sin(a) * r), c = this.column(x, z);
        if (c.h >= SEA + 2 && c.h < SEA + 44) { best = { x, z, y: c.h }; break; }
      }
      if (!best) { const x = Math.round(sp.x + Math.cos(a) * 260), z = Math.round(sp.z + Math.sin(a) * 260); best = { x, z, y: Math.max(SEA + 1, this.column(x, z).h) }; }
      best.i = k; out.push(best);
    }
    return (this._beacons = out);
  }
  structures(cx, cz) {
    const out = [], x0 = cx * 16, z0 = cz * 16;
    const near = (x, z, r) => x + r >= x0 && x - r < x0 + 16 && z + r >= z0 && z - r < z0 + 16;
    for (const b of this.beacons()) if (near(b.x, b.z, 8)) out.push({ type: 'beacon', x: b.x, z: b.z, y: b.y, r: 8 });
    if (this.ver === 1) return out;
    const grid = (size, salt, chance, r, fn) => {
      for (let gx = Math.floor((cx - 1) / size); gx <= Math.floor((cx + 1) / size); gx++) for (let gz = Math.floor((cz - 1) / size); gz <= Math.floor((cz + 1) / size); gz++) {
        if (hash3(gx, salt, gz, this.seed) > chance) continue;
        const span = size * 16 - 20, x = gx * size * 16 + 10 + Math.floor(hash3(gx, salt + 1, gz, this.seed) * span), z = gz * size * 16 + 10 + Math.floor(hash3(gx, salt + 2, gz, this.seed) * span);
        if (near(x, z, r)) { const h = this.hAt(x, z); if (h > SEA + 1 && !this.beacons().some(b => Math.hypot(b.x - x, b.z - z) < 22)) fn(x, z, h, hash3(gx, salt + 3, gz, this.seed)); }
      }
    };
    grid(7, 40, 0.75, 6, (x, z, h) => out.push({ type: 'ruin', x, z, y: h, r: 6 }));
    grid(6, 60, 0.7, 6, (x, z, h, q) => out.push({ type: 'crypt', x, z, y: 13 + Math.floor(q * 12), top: h, r: 6 }));
    return out;
  }
  stamp(s, set) {
    const H = (x, y, z) => hash3(x, y, z, this.seed), { x, y, z } = s;
    if (s.type === 'beacon') {
      for (let dx = -7; dx <= 7; dx++) for (let dz = -7; dz <= 7; dz++) {
        const d = Math.hypot(dx, dz); if (d > 7.3) continue;
        for (let k = -7; k <= 0; k++) set(x + dx, y + k, z + dz, k === 0 && H(x + dx, 1, z + dz) < 0.2 ? MOSSY : k === 0 && d > 6.2 ? STONE_BRICK : DARKSTONE);
        for (let k = 1; k <= 13; k++) set(x + dx, y + k, z + dz, AIR);
      }
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        for (let k = 1; k <= 9; k++) { set(x + sx * 5, y + k, z + sz * 5, k === 9 ? CRYSTAL : DARKSTONE); if (k > 6 && k < 9) { set(x + sx * 4, y + k, z + sz * 5, DARKSTONE); set(x + sx * 5, y + k, z + sz * 4, DARKSTONE); } }
        set(x + sx * 4, y + 8, z + sz * 4, DARKSTONE); set(x + sx * 3, y + 9, z + sz * 3, DARKSTONE); set(x + sx * 2, y + 10, z + sz * 2, DARKSTONE);
      }
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) set(x + dx, y + 1, z + dz, DARKSTONE);
      set(x, y + 2, z, BEACON); set(x + 3, y + 1, z, CHEST, 1); set(x - 4, y + 1, z + 2, NEST); set(x, y + 1, z - 5, NEST);
    } else if (s.type === 'ruin') {
      for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
        const wall = Math.abs(dx) === 4 || Math.abs(dz) === 4, q = H(x + dx, 3, z + dz);
        for (let k = -4; k < 0; k++) set(x + dx, y + k, z + dz, STONE, 0, true);
        set(x + dx, y, z + dz, q < 0.4 ? MOSSY : q < 0.7 ? COBBLE : STONE_BRICK);
        const top = wall ? Math.floor(q * 4.6) : 0;
        for (let k = 1; k <= 5; k++) set(x + dx, y + k, z + dz, k <= top && !(dx === 0 && dz === 4) ? (H(x + dx, k, z + dz) < 0.4 ? MOSSY : STONE_BRICK) : AIR);
      }
      set(x - 2, y + 1, z - 3, CHEST, 4); set(x + 2, y + 1, z - 3, LANTERN);
    } else if (s.type === 'crypt') {
      for (let dx = -5; dx <= 5; dx++) for (let dz = -5; dz <= 5; dz++) for (let k = 0; k <= 6; k++) {
        const shell = Math.abs(dx) === 5 || Math.abs(dz) === 5 || k === 0 || k === 6, q = H(x + dx, y + k, z + dz);
        const pillar = Math.abs(dx) === 3 && Math.abs(dz) === 3;
        set(x + dx, y + k, z + dz, shell || pillar ? (q < 0.35 ? MOSSY : q < 0.8 ? STONE_BRICK : COBBLE) : AIR);
      }
      set(x, y + 1, z, NEST); set(x + 4, y + 1, z, CHEST, 1); set(x - 4, y + 1, z, CHEST, 0); set(x + 3, y + 6, z + 3, CRYSTAL); set(x - 3, y + 6, z - 3, CRYSTAL);
      // ladder shaft up to a mossy well on the surface
      const lx = x, lz = z + 4;
      for (let k = 1; y + k <= s.top + 1; k++) { set(lx, y + k, lz, LADDER, 4); if (k > 6 || k > 0) set(lx, y + k, lz + 1, y + k <= s.top ? STONE_BRICK : MOSSY); if (y + k <= s.top && k > 6) { set(lx + 1, y + k, lz, STONE_BRICK, 0, true); set(lx - 1, y + k, lz, STONE_BRICK, 0, true); set(lx, y + k, lz - 1, STONE_BRICK, 0, true); } }
      for (const [a, b] of [[1, 1], [1, 0], [1, -1], [-1, 1], [-1, 0], [-1, -1], [0, 1]]) set(lx + a, s.top + 1, lz + b, MOSSY);
      for (let a = -1; a <= 1; a++) for (let b = -2; b <= 1; b++) for (let k = 2; k < 5; k++) set(lx + a, s.top + k, lz + b, AIR);
      set(lx, s.top + 1, lz - 1, STONE_SLAB); set(lx + 1, s.top + 2, lz + 1, LANTERN);
    }
  }

  // ---------------- chunk contents ----------------
  generate(cx, cz) { return this.ver === 1 ? this.generate1(cx, cz) : this.generate2(cx, cz); }
  caves(cx, cz) {
    const G = this.caveGrid, n = this.n, bx = cx * 16, bz = cz * 16, v1 = this.ver === 1;
    for (let gx = 0; gx < 5; gx++) for (let gz = 0; gz < 5; gz++) for (let gy = 0; gy < 33; gy++) {
      const x = bx + gx * 4, y = gy * 4, z = bz + gz * 4, a = n.ca.n3(x / 30, y / 20, z / 30), b = n.cb.n3(x / 30, y / 20, z / 30);
      let v = a * a + b * b - (v1 ? 0.009 : 0.011);
      if (y < 38) v = Math.min(v, (v1 ? 0.64 : 0.56) - n.cc.n3(x / 64, y / 32, z / 64));
      G[(gx * 5 + gz) * 33 + gy] = v;
    }
    return (lx, y, lz) => {
      const gx = lx >> 2, gz = lz >> 2, gy = y >> 2, fx = (lx & 3) / 4, fz = (lz & 3) / 4, fy = (y & 3) / 4;
      const i00 = (gx * 5 + gz) * 33 + gy, i10 = ((gx + 1) * 5 + gz) * 33 + gy, i01 = (gx * 5 + gz + 1) * 33 + gy, i11 = ((gx + 1) * 5 + gz + 1) * 33 + gy;
      const c0 = lerp(lerp(G[i00], G[i10], fx), lerp(G[i01], G[i11], fx), fz), c1 = lerp(lerp(G[i00 + 1], G[i10 + 1], fx), lerp(G[i01 + 1], G[i11 + 1], fx), fz);
      return lerp(c0, c1, fy) < 0;
    };
  }
  veins(d, rng, list) {
    for (const [ore, count, size, ymin, ymax] of list) for (let v = 0; v < count; v++) {
      let x = rng() * 16, y = ymin + rng() * (ymax - ymin), z = rng() * 16;
      for (let k = 0; k < size; k++) {
        const ix = x | 0, iy = y | 0, iz = z | 0;
        if (ix >= 0 && ix < 16 && iz >= 0 && iz < 16 && iy > 0 && iy < CH) { const i = ix + (iz << 4) + (iy << 8); if (d[i] === STONE) d[i] = ore; }
        x += rng() * 2 - 1; y += rng() * 2 - 1; z += rng() * 2 - 1;
      }
    }
  }
  setter(d, dirs, cx, cz) {
    const x0 = cx * 16, z0 = cz * 16;
    return (x, y, z, id, dir, onlyAir) => {
      const lx = x - x0, lz = z - z0; if (lx < 0 || lx > 15 || lz < 0 || lz > 15 || y < 1 || y >= CH - 1) return;
      const i = lx + (lz << 4) + (y << 8); if (onlyAir && d[i] !== AIR && d[i] !== TALLGRASS && d[i] !== WATER) return;
      d[i] = id; if (B[id].oriented) dirs.set(i, dir || 0); else dirs.delete(i);
    };
  }
  generate2(cx, cz) {
    const d = new Uint8Array(CS * CS * CH), dirs = new Map(), bx = cx * 16, bz = cz * 16, n = this.n, seed = this.seed, cols = this.cols(cx, cz), cave = this.caves(cx, cz);
    for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
      const c = lx + lz * 16, h = cols.h[c], bi = cols.b[c], wx = bx + lx, wz = bz + lz, j = hash3(wx, 4, wz, seed);
      let top = GRASS, fill = DIRT, fillN = 3, deep = STONE, deepN = 0;
      if (h < SEA) { if (h > SEA - 9) { top = fill = (n.c.n2(wx / 18, wz / 18) > 0.5 && h > SEA - 7) ? CLAY : SAND; } else { top = GRAVEL; fillN = 2; } }
      else if (bi === BIOME.DESERT) { top = fill = SAND; fillN = 3; deep = SANDSTONE; deepN = 12; }
      else if (bi === BIOME.BEACH) { top = fill = SAND; }
      else if (bi === BIOME.SNOWY) top = SNOW_GRASS;
      else if (bi === BIOME.MOUNTAINS) { if (h > SEA + 46 + j * 5) { top = SNOW; fillN = 1; fill = SNOW; } else if (h > SEA + 36 + j * 3 || n.h.n2(wx / 20, wz / 20) > 0.25) { top = fill = STONE; fillN = 0; } else fillN = 2; }
      const carveTop = cols.ent[c] ? h : h < SEA + 3 ? h - 6 : h - 5, ymax = Math.max(h, SEA);
      for (let y = 0; y <= ymax; y++) {
        let id;
        if (y === 0 || (y <= 3 && hash3(wx, y, wz, seed) < 0.75 - y * 0.22)) id = BEDROCK;
        else if (y > h) id = (y === SEA && bi === BIOME.SNOWY) ? ICE : WATER;
        else if (y === h) id = top; else if (y > h - 1 - fillN) id = fill; else if (y > h - 1 - fillN - deepN) id = deep; else id = STONE;
        if (id !== BEDROCK && id !== WATER && id !== ICE && y <= carveTop && y > 1 && cave(lx, y, lz)) id = y <= 8 ? LAVA : AIR;
        d[c + (y << 8)] = id;
      }
    }
    const rng = mulberry32((hash3(cx, 1, cz, seed) * 4294967296) >>> 0);
    this.veins(d, rng, [[COAL_ORE, 17, 9, 5, 100], [IRON_ORE, 13, 7, 4, 64], [GOLD_ORE, 4, 6, 4, 34], [DIAMOND_ORE, 2, 6, 3, 17], [EMBER_ORE, 2, 4, 3, 22], [GRAVEL, 2, 12, 10, 60], [DIRT, 3, 12, 12, 70]]);
    // living caves
    for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
      const c = lx + lz * 16, lim = cols.h[c] - 6, zone = n.cc.n2((bx + lx) / 46, (bz + lz) / 46);
      if (Math.abs(zone) < 0.3) continue;
      for (let y = 9; y < lim; y++) { const i = c + (y << 8); if (d[i] !== AIR || d[i - 256] !== STONE) continue; const r = hash3(bx + lx, y, bz + lz, seed); if (zone > 0) { if (r < 0.06) d[i] = GLOWSHROOM; } else if (r < 0.018) { d[i] = CRYSTAL; if (r < 0.007 && d[i + 256] === AIR) d[i + 256] = CRYSTAL; } }
    }
    const set = this.setter(d, dirs, cx, cz), st = this.structures(cx, cz); for (const s of st) this.stamp(s, set);
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) for (const t of this.trees(cx + ox, cz + oz)) if (t.x + 4 >= bx && t.x - 4 < bx + 16 && t.z + 4 >= bz && t.z - 4 < bz + 16) this.tree2(set, t);
    // ground plants
    for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
      const c = lx + lz * 16, y = cols.h[c], bi = cols.b[c], g = d[c + (y << 8)], a = c + ((y + 1) << 8), r = hash3(bx + lx, 9, bz + lz, seed);
      if (d[a] !== AIR) continue;
      if (g === GRASS) {
        const patch = n.c.n2((bx + lx) / 14, (bz + lz) / 14), pg = bi === BIOME.PLAINS ? 0.2 : bi === BIOME.SWAMP ? 0.22 : bi === BIOME.TAIGA ? 0.07 : 0.11, fl = patch > 0.45 ? 0.1 : 0.008;
        if (r < pg) d[a] = TALLGRASS; else if (r < pg + fl) d[a] = [FLOWER_RED, FLOWER_YELLOW, FLOWER_BLUE][Math.floor(hash3(Math.floor((bx + lx) / 9), 2, Math.floor((bz + lz) / 9), seed) * 3)];
        else if (r > 0.9965 && bi !== BIOME.PLAINS) d[a] = BERRY_BUSH;
        if (y === SEA && r > 0.6) d[a] = REEDS;
      } else if (g === SAND && y > SEA && bi === BIOME.DESERT) {
        if (r < 0.006) { const k = 1 + ((r * 1000) | 0) % 3; for (let q = 0; q < k; q++) d[a + (q << 8)] = CACTUS; } else if (r < 0.013) d[a] = DEADBUSH;
      } else if (g === SAND && y === SEA && r < 0.12) d[a] = REEDS;
    }
    return { d, dirs };
  }
  trees(cx, cz) {
    const cols = this.cols(cx, cz); if (cols.trees) return cols.trees;
    const out = cols.trees = [], r = mulberry32((hash3(cx, 2, cz, this.seed) * 4294967296) >>> 0), mid = cols.b[8 + 8 * 16];
    const N = { [BIOME.FOREST]: 7, [BIOME.PLAINS]: 0.5, [BIOME.SNOWY]: 1, [BIOME.TAIGA]: 6, [BIOME.MOUNTAINS]: 0.8, [BIOME.SWAMP]: 3, [BIOME.AMBER]: 5, [BIOME.BLOSSOM]: 3.4 }[mid] || 0;
    let k = Math.floor(N * (0.7 + r() * 0.6) + r()); const st = this.structures(cx, cz);
    for (let t = 0; t < k * 2 && out.length < k; t++) {
      const lx = Math.floor(r() * 16), lz = Math.floor(r() * 16), i = lx + lz * 16, h = cols.h[i], bi = cols.b[i], x = cx * 16 + lx, z = cz * 16 + lz, q = r(), s = (r() * 4294967296) >>> 0;
      if (h <= SEA || cols.ent[i] || h > CH - 20 || bi === BIOME.DESERT || bi === BIOME.BEACH || (bi === BIOME.MOUNTAINS && h > SEA + 36)) continue;
      if (out.some(o => Math.abs(o.x - x) + Math.abs(o.z - z) < 4) || st.some(o => Math.abs(o.x - x) < o.r + 4 && Math.abs(o.z - z) < o.r + 4)) continue;
      let kind = 'oak';
      if (bi === BIOME.TAIGA || bi === BIOME.SNOWY || bi === BIOME.MOUNTAINS) kind = 'pine'; else if (bi === BIOME.AMBER) kind = q < 0.75 ? 'amber' : 'birch'; else if (bi === BIOME.BLOSSOM) kind = q < 0.8 ? 'blossom' : 'oak';
      else if (bi === BIOME.FOREST) kind = q < 0.22 ? 'birch' : q > 0.88 ? 'big' : 'oak'; else if (bi === BIOME.SWAMP) kind = 'big';
      out.push({ x, y: h + 1, z, kind, s });
    }
    return out;
  }
  tree2(set, t) {
    const r = mulberry32(t.s), { x, y, z, kind } = t;
    const blob = (cx, cy, cz, rad, ry, lv) => { const R = Math.ceil(rad); for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy++) for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) { const q = (dx * dx + dz * dz) / (rad * rad) + dy * dy / (ry * ry); if (q < 0.75 || (q < 1.15 && r() < 0.6)) set(cx + dx, cy + dy, cz + dz, lv, 0, true); } };
    set(x, y - 1, z, DIRT);
    if (kind === 'pine') {
      const H = 7 + Math.floor(r() * 5);
      for (let k = 2; k <= H + 1; k++) { const f = 1 - (k - 2) / H, rad = k > H ? 0 : (k % 2 ? 0.6 : 1.1) + f * 2.1, R = Math.ceil(rad); for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) if (dx * dx + dz * dz <= rad * rad + 0.2) set(x + dx, y + k, z + dz, PINE_LEAVES, 0, true); }
      for (let k = 0; k < H; k++) set(x, y + k, z, PINE_LOG);
    } else if (kind === 'blossom') {
      const H = 5 + Math.floor(r() * 2);
      blob(x, y + H, z, 3.3, 1.5, BLOSSOM_LEAVES); blob(x + 1, y + H + 1, z, 2, 1.4, BLOSSOM_LEAVES);
      for (let k = 0; k < H; k++) set(x, y + k, z, LOG); set(x + 1, y + H - 2, z, LOG); set(x + 2, y + H - 1, z, LOG); set(x - 1, y + H - 1, z + 1, LOG);
      for (let i = 0; i < 7; i++) { const a = Math.floor(r() * 7) - 3, b = Math.floor(r() * 7) - 3; if (Math.abs(a) + Math.abs(b) > 2) set(x + a, y + H - 2, z + b, BLOSSOM_LEAVES, 0, true); }
    } else if (kind === 'big') {
      const H = 7 + Math.floor(r() * 3);
      blob(x, y + H, z, 3, 2, LEAVES); blob(x + 2, y + H - 2, z + 1, 2, 1.4, LEAVES); blob(x - 2, y + H - 2, z - 1, 2.1, 1.4, LEAVES);
      for (let k = 0; k <= H; k++) set(x, y + k, z, LOG); set(x + 1, y + H - 3, z, LOG); set(x + 2, y + H - 2, z + 1, LOG); set(x - 1, y + H - 3, z, LOG); set(x - 2, y + H - 2, z - 1, LOG);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (r() < 0.6) set(x + a, y, z + b, LOG, 0, true);
    } else {
      const birch = kind === 'birch', H = (birch ? 6 : 5) + Math.floor(r() * 3), lv = birch ? BIRCH_LEAVES : kind === 'amber' ? AMBER_LEAVES : LEAVES;
      if (birch) { blob(x, y + H - 1, z, 1.8, 2.3, lv); } else { blob(x, y + H - 1, z, 2.6, 1.7, lv); blob(x, y + H + 1, z, 1.5, 1, lv); }
      for (let k = 0; k < H; k++) set(x, y + k, z, birch ? BIRCH_LOG : LOG);
    }
  }
  generate1(cx, cz) {
    const d = new Uint8Array(CS * CS * CH), dirs = new Map(), bx = cx * 16, bz = cz * 16, n = this.n, seed = this.seed, cols = this.cols(cx, cz), cave = this.caves(cx, cz);
    for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
      const wx = bx + lx, wz = bz + lz, h = cols.h[lx + lz * 16], bi = cols.b[lx + lz * 16], under = h < SEA;
      let top = GRASS, fill = DIRT, fillN = 3, deep = STONE, deepN = 0;
      if (under) { if (h > SEA - 8) { top = SAND; fill = SAND; } else { top = GRAVEL; fill = DIRT; fillN = 2; } }
      else if (bi === BIOME.DESERT) { top = SAND; fill = SAND; fillN = 4; deep = SANDSTONE; deepN = 3; }
      else if (bi === BIOME.BEACH) { top = SAND; fill = SAND; fillN = 3; }
      else if (bi === BIOME.SNOWY) { top = SNOW_GRASS; }
      else if (bi === BIOME.MOUNTAINS) { if (h > SEA + 54) { top = SNOW; fill = STONE; fillN = 0; } else if (h > SEA + 38 || n.h.n2(wx / 20, wz / 20) > 0.3) { top = STONE; fill = STONE; fillN = 0; } else { fillN = 2; } }
      const ent = n.h.n2(wx / 80 + 300, wz / 80) > 0.42 && h > SEA + 2, carveTop = ent ? h : (h < SEA + 3 ? h - 5 : h - 4);
      for (let y = 0; y <= Math.max(h, SEA); y++) {
        let id;
        if (y === 0) id = BEDROCK;
        else if (y <= 3 && hash3(wx, y, wz, seed) < 0.75 - y * 0.22) id = BEDROCK;
        else if (y > h) id = (y === SEA && bi === BIOME.SNOWY) ? ICE : WATER;
        else if (y === h) id = top; else if (y > h - 1 - fillN) id = fill; else if (y > h - 1 - fillN - deepN) id = deep; else id = STONE;
        if (id !== BEDROCK && id !== WATER && id !== ICE && y <= carveTop && y > 1 && cave(lx, y, lz)) id = AIR;
        d[lx + (lz << 4) + (y << 8)] = id;
      }
    }
    this.veins(d, mulberry32((hash3(cx, 1, cz, seed) * 4294967296) >>> 0), [[COAL_ORE, 18, 9, 5, 100], [IRON_ORE, 12, 7, 4, 62], [GOLD_ORE, 3, 6, 4, 32], [DIAMOND_ORE, 2, 5, 3, 15]]);
    const mid = cols.b[8 + 8 * 16], trng = mulberry32((hash3(cx, 2, cz, seed) * 4294967296) >>> 0); let trees = 0;
    if (mid === BIOME.FOREST) trees = 6 + ((trng() * 4) | 0); else if (mid === BIOME.PLAINS) trees = trng() < 0.4 ? 1 : 0; else if (mid === BIOME.SNOWY) trees = trng() < 0.6 ? 2 : 0; else if (mid === BIOME.MOUNTAINS) trees = trng() < 0.5 ? 1 : 0;
    const topY = (lx, lz) => { for (let y = CH - 2; y > 0; y--) if (d[lx + (lz << 4) + (y << 8)] !== AIR) return y; return 0; };
    for (let t = 0; t < trees; t++) {
      const lx = 2 + ((trng() * 12) | 0), lz = 2 + ((trng() * 12) | 0), y = topY(lx, lz), g = d[lx + (lz << 4) + (y << 8)];
      if ((g === GRASS || g === SNOW_GRASS || g === DIRT) && y + 8 < CH) this.tree1(d, lx, y + 1, lz, trng, mid === BIOME.FOREST && trng() < 0.3);
    }
    for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
      const y = topY(lx, lz), g = d[lx + (lz << 4) + (y << 8)], bi = cols.b[lx + lz * 16], r = hash3(bx + lx, 9, bz + lz, seed);
      if (y + 4 >= CH) continue;
      const above = lx + (lz << 4) + ((y + 1) << 8);
      if (g === GRASS && d[above] === AIR) { const pg = bi === BIOME.PLAINS ? 0.14 : 0.05; if (r < pg) d[above] = TALLGRASS; else if (r < pg + 0.012) d[above] = r < pg + 0.006 ? FLOWER_RED : FLOWER_YELLOW; }
      else if (g === SAND && bi === BIOME.DESERT && d[above] === AIR && r < 0.005) { const hgt = 1 + ((r * 1000) | 0) % 3; for (let k = 0; k < hgt; k++) d[above + (k << 8)] = CACTUS; }
    }
    const set = this.setter(d, dirs, cx, cz); for (const s of this.structures(cx, cz)) this.stamp(s, set);
    return { d, dirs };
  }
  tree1(d, lx, y, lz, rng, birch) {
    const H = 4 + ((rng() * 3) | 0), log = birch ? BIRCH_LOG : LOG, lv = birch ? BIRCH_LEAVES : LEAVES;
    const set = (x, yy, z, id, onlyAir) => { if (x < 0 || x > 15 || z < 0 || z > 15 || yy >= CH) return; const i = x + (z << 4) + (yy << 8); if (!onlyAir || d[i] === AIR || d[i] === TALLGRASS) d[i] = id; };
    const g = lx + (lz << 4) + ((y - 1) << 8); if (d[g] === GRASS || d[g] === SNOW_GRASS) d[g] = DIRT;
    for (let i = 0; i < H; i++) set(lx, y + i, lz, log, false);
    const top = y + H;
    for (let ly = top - 3; ly <= top; ly++) {
      const r = ly >= top - 1 ? 1 : 2;
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
        if (r === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2 && rng() < 0.6) continue;
        if (r === 1 && ly === top && Math.abs(dx) + Math.abs(dz) === 2) continue;
        set(lx + dx, ly, lz + dz, lv, true);
      }
    }
  }
}
