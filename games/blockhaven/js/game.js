'use strict';
// Rules: player, building, creatures, the hearth, tides, beacons and settlers.
const settings = Object.assign({ gfx: 'auto', rd: 6, fov: 75, sens: 100, bob: 1, clouds: 1, sfx: 80, music: 60, bright: 1, autojump: 0 }, store.json('bh.settings', {}));
function saveSettings() { store.set('bh.settings', JSON.stringify(settings)); }
let world = null, game = null, haven = null, state = 'title';
const DAY_LEN = 720, inv = new Array(36).fill(null), gear = [null, null]; // gear: vest, charm
const keys = {}, mouse = { l: false, r: false, lPress: false, rPress: false, mPress: false }, touchMove = { x: 0, y: 0 };
const P = { x: 0, y: 80, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, hw: 0.3, h: 1.8, eye: 1.62, onGround: false, flying: false, inWater: false, headWater: false, sprint: false, sneak: false, health: 20, hunger: 20, sat: 5, exhaust: 0, air: 300, peak: 0, sel: 0, hurtCd: 0, regenT: 0, starveT: 0, drownT: 0, cactusT: 0, spawn: { x: 0.5, y: 80, z: 0.5 }, dead: false, walk: 0, swing: 0, lastW: 0, lastSpace: 0, stepOff: 0, shake: 0 };
let hudDirty = true;
const creative = () => !!game && game.mode === 'creative', charm = k => gear[1] && I[gear[1].id].charm === k;
const hit3 = [0, 0, 0];
const getB = (x, y, z) => world.getBlock(x, y, z);

// ---------------- collision with shaped blocks ----------------
function eachBox(e, x, y, z, fn) {
  const hw = e.hw, x0 = Math.floor(x - hw), x1 = Math.floor(x + hw - 1e-6), y0 = Math.floor(y) - 1, y1 = Math.floor(y + e.h - 1e-6), z0 = Math.floor(z - hw), z1 = Math.floor(z + hw - 1e-6);
  for (let by = y0; by <= y1; by++) for (let bx = x0; bx <= x1; bx++) for (let bz = z0; bz <= z1; bz++) {
    const id = world.getBlock(bx, by, bz); if (!SOLID[id]) continue; if (by === y0 && id !== FENCE) continue;
    const bs = KIND[id] === 3 ? boxesFor(id, world.getDir(bx, by, bz), getB, bx, by, bz, true) : FULL_BOX;
    for (const b of bs) { const ax = bx + b[0] / 16, ay = by + b[1] / 16, az = bz + b[2] / 16, cx = bx + b[3] / 16, cy = by + b[4] / 16, cz = bz + b[5] / 16; if (x + hw > ax + 1e-6 && x - hw < cx - 1e-6 && y + e.h > ay + 1e-6 && y < cy - 1e-6 && z + hw > az + 1e-6 && z - hw < cz - 1e-6) if (fn(ax, ay, az, cx, cy, cz)) return true; }
  }
  return false;
}
const blocked = (e, x, y, z) => eachBox(e, x, y, z, () => true);
function sweep(e, axis, d) {
  let x = e.x, y = e.y, z = e.z, hit = false; if (axis === 0) x += d; else if (axis === 1) y += d; else z += d;
  eachBox(e, x, y, z, (ax, ay, az, cx, cy, cz) => {
    hit = true;
    if (axis === 0) x = d > 0 ? Math.min(x, ax - e.hw - 0.0005) : Math.max(x, cx + e.hw + 0.0005); else if (axis === 1) y = d > 0 ? Math.min(y, ay - e.h - 0.0005) : Math.max(y, cy); else z = d > 0 ? Math.min(z, az - e.hw - 0.0005) : Math.max(z, cz + e.hw + 0.0005);
    return false;
  });
  e.x = x; e.y = y; e.z = z; return hit;
}
function groundUnder(e, x, z) { return blocked({ hw: e.hw, h: 0.1 }, x, e.y - 0.12, z); }
function moveEntity(e, dx, dy, dz, guard) {
  const was = e.onGround;
  if (dy !== 0) { if (sweep(e, 1, dy)) { if (dy < 0) e.onGround = true; e.vy = 0; } else e.onGround = false; }
  if (guard && was) { if (dx && !groundUnder(e, e.x + dx, e.z)) dx = e.vx = 0; if (dz && !groundUnder(e, e.x + dx, e.z + dz)) dz = e.vz = 0; }
  const ox = e.x, oz = e.z, oy = e.y; let hx = dx ? sweep(e, 0, dx) : false, hz = dz ? sweep(e, 2, dz) : false;
  if ((hx || hz) && was && !blocked(e, ox, oy + 0.56, oz)) { // walk up slabs and stairs
    const ax = e.x, az = e.z, ay = e.y, d0 = Math.abs(ax - ox) + Math.abs(az - oz); e.x = ox; e.z = oz; e.y = oy + 0.56; const h2 = dx ? sweep(e, 0, dx) : false, h3 = dz ? sweep(e, 2, dz) : false;
    if (Math.abs(e.x - ox) + Math.abs(e.z - oz) > d0 + 1e-4) { sweep(e, 1, -0.56); e.onGround = true; hx = h2; hz = h3; if (e.stepOff != null) e.stepOff += e.y - oy; } else { e.x = ax; e.y = ay; e.z = az; }
  }
  if (hx) e.vx = 0; if (hz) e.vz = 0; e.hitH = hx || hz; return e.hitH;
}
function touching(e, id) { for (let y = Math.floor(e.y - 0.05); y <= Math.floor(e.y + e.h); y++) for (let x = Math.floor(e.x - e.hw - 0.05); x <= Math.floor(e.x + e.hw + 0.05); x++) for (let z = Math.floor(e.z - e.hw - 0.05); z <= Math.floor(e.z + e.hw + 0.05); z++) if (world.getBlock(x, y, z) === id) return true; return false; }
function overlapsCell(e, x, y, z, id, dir) { const bs = KIND[id] === 3 ? boxesFor(id, dir, getB, x, y, z, true) : FULL_BOX; return bs.some(b => e.x + e.hw > x + b[0] / 16 && e.x - e.hw < x + b[3] / 16 && e.y + e.h > y + b[1] / 16 && e.y < y + b[4] / 16 - 0.01 && e.z + e.hw > z + b[2] / 16 && e.z - e.hw < z + b[5] / 16); }

// ---------------- ray casting ----------------
function rayBox(o, d, a, b) { let t0 = 0, t1 = 1e9, f = -1; for (let i = 0; i < 3; i++) { if (Math.abs(d[i]) < 1e-9) { if (o[i] < a[i] || o[i] > b[i]) return null; continue; } let p = (a[i] - o[i]) / d[i], q = (b[i] - o[i]) / d[i]; if (p > q) { const k = p; p = q; q = k; } if (p > t0) { t0 = p; f = i; } if (q < t1) t1 = q; if (t0 > t1) return null; } return [t0, f]; }
const CROSS_BOX = [[2, 0, 2, 14, 13, 14]];
function raycast(ox, oy, oz, dx, dy, dz, maxD, solidOnly) {
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz); const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
  const ax = dx ? Math.abs(1 / dx) : Infinity, ay = dy ? Math.abs(1 / dy) : Infinity, az = dz ? Math.abs(1 / dz) : Infinity;
  let mx = dx > 0 ? (x + 1 - ox) * ax : dx < 0 ? (ox - x) * ax : Infinity, my = dy > 0 ? (y + 1 - oy) * ay : dy < 0 ? (oy - y) * ay : Infinity, mz = dz > 0 ? (z + 1 - oz) * az : dz < 0 ? (oz - z) * az : Infinity, nx = 0, ny = 0, nz = 0, t = 0;
  for (let i = 0; i < 90 && t <= maxD; i++) {
    const id = world.getBlock(x, y, z), k = KIND[id];
    if (k === 1) return { x, y, z, id, nx, ny, nz, t };
    if ((k === 3 || k === 2) && !(solidOnly && !SOLID[id])) { let best = null; for (const b of k === 2 ? CROSS_BOX : boxesFor(id, world.getDir(x, y, z), getB, x, y, z)) { const h = rayBox([ox, oy, oz], [dx, dy, dz], [x + b[0] / 16, y + b[1] / 16, z + b[2] / 16], [x + b[3] / 16, y + b[4] / 16, z + b[5] / 16]); if (h && h[0] <= maxD && (!best || h[0] < best[0])) best = h; } if (best) { const f = best[1]; return { x, y, z, id, nx: f === 0 ? -sx : 0, ny: f === 1 ? -sy : 0, nz: f === 2 ? -sz : 0, t: best[0], py: oy + dy * best[0] - y }; } }
    if (mx < my && mx < mz) { x += sx; t = mx; mx += ax; nx = -sx; ny = nz = 0; } else if (my < mz) { y += sy; t = my; my += ay; ny = -sy; nx = nz = 0; } else { z += sz; t = mz; mz += az; nz = -sz; nx = ny = 0; }
  }
  return null;
}
function lookDir() { const c = Math.cos(P.pitch); return [-Math.sin(P.yaw) * c, Math.sin(P.pitch), -Math.cos(P.yaw) * c]; }
function canSee(x0, y0, z0, x1, y1, z1) { const d = Math.hypot(x1 - x0, y1 - y0, z1 - z0) || 1, h = raycast(x0, y0, z0, (x1 - x0) / d, (y1 - y0) / d, (z1 - z0) / d, d, true); return !h || h.t >= d - 0.3 || !OPAQUE[h.id]; }

// ---------------- inventory ----------------
const held = () => inv[P.sel], heldTool = () => { const s = held(); return s && I[s.id] && I[s.id].tool ? I[s.id].tool : null; };
function newStack(id, n = 1) { const s = { id, n }; if (I[id] && I[id].dur) s.d = I[id].dur; return s; }
function addItem(id, n, d, quiet) {
  const max = maxStack(id), n0 = n; for (let pass = 0; pass < 2 && n > 0; pass++) for (let i = 0; i < 36 && n > 0; i++) { const s = inv[i]; if (pass === 0 && s && s.id === id && s.n < max && max > 1) { const k = Math.min(n, max - s.n); s.n += k; n -= k; } else if (pass === 1 && !s) { const k = Math.min(n, max); inv[i] = newStack(id, k); if (d != null) inv[i].d = d; n -= k; } }
  if (n < n0) { flag('got:' + id); if (!quiet) gotNote(id, n0 - n); } hudDirty = true; return n;
}
function countItem(ids) { ids = Array.isArray(ids) ? ids : [ids]; let n = 0; for (const s of inv) if (s && ids.includes(s.id)) n += s.n; return n; }
function takeItem(ids, n) { ids = Array.isArray(ids) ? ids : [ids]; for (let i = 35; i >= 0 && n > 0; i--) { const s = inv[i]; if (s && ids.includes(s.id)) { const k = Math.min(n, s.n); s.n -= k; n -= k; if (s.n <= 0) inv[i] = null; } } hudDirty = true; return n; }
function useHeld(n = 1) { const s = inv[P.sel]; if (!s || creative()) return; s.n -= n; if (s.n <= 0) inv[P.sel] = null; hudDirty = true; }
function wear(arr, i, n) { const s = arr[i]; if (!s || creative() || !I[s.id] || !I[s.id].dur) return; s.d = (s.d == null ? I[s.id].dur : s.d) - n; if (s.d <= 0) { arr[i] = null; toast(nameOf(s.id) + ' broke'); sfx('break'); } hudDirty = true; }

// ---------------- flags and goals ----------------
function flag(k) { if (game && !game.flags[k]) { game.flags[k] = 1; goalsDirty = true; } }
let goalsDirty = true;
const has = k => !!(game && game.flags[k]);
const GOALS = [
  ['wood', 'Punch a tree and collect 4 logs', 'Hold the left mouse button on a trunk', () => countItem(ANYLOG) >= 4 || has('got:' + CRAFTING)],
  ['table', 'Make a crafting table and set it down', 'Press E, then turn logs into planks', () => has('put:' + CRAFTING)],
  ['hearth', 'Set down your Hearthstone where you want to live', 'It keeps the Hollow from appearing nearby', () => haven.placed],
  ['pick', 'Craft a wooden pickaxe', 'Use the crafting table', () => has('made:' + toolId(0, 0)) || has('made:' + toolId(1, 0))],
  ['stone', 'Mine stone and craft a stone pickaxe', 'Dig into a hillside', () => has('made:' + toolId(1, 0)) || has('made:' + toolId(2, 0))],
  ['torch', 'Craft torches', 'Coal, or a log burned in a furnace, plus a stick', () => has('made:' + TORCH)],
  ['dawn', 'Make it to morning', 'Stay inside the hearth light, or sleep in a bedroll', () => has('dawn')],
  ['iron', 'Smelt an iron ingot', 'Iron hides underground. Smelt it in a furnace', () => has('got:' + IRON_INGOT)],
  ['h2', 'Grow your hearth to level 2', 'Use the hearth to see what it needs', () => haven.level >= 2],
  ['tide', 'Hold the hearth through a Hollow Tide', 'It comes every 4th night. Walls, spikes and bows help', () => has('tide')],
  ['b1', 'Wake a sleeping beacon', 'Follow the blue mark on the compass. Bring 4 embers', () => haven.beacons.some(Boolean)],
  ['b4', 'Wake all four beacons', 'Each one is farther out than the last', () => haven.beacons.every(Boolean)],
  ['king', 'Call and defeat the Hollow King', 'Use the hearth when you are ready', () => haven.king]
];
function checkGoals() {
  if (!game || creative()) return; let done = 0;
  for (const g of GOALS) if (!has('goal:' + g[0]) && g[3]()) { game.flags['goal:' + g[0]] = 1; toast('Goal done: ' + g[1], 'good'); sfx('quest'); }
  for (const g of GOALS) if (has('goal:' + g[0])) done++;
  const next = GOALS.find(g => !has('goal:' + g[0])); setGoal(next, done);
}

// ---------------- block rules ----------------
const HORIZ = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function supported(x, y, z, id) {
  const under = world.getBlock(x, y - 1, z), b = B[id];
  if (id === TORCH) { if (OPAQUE[under] || B[under].slab || under === FENCE || under === GLASS || B[under].leaf) return true; for (const [dx, dz] of HORIZ) if (OPAQUE[world.getBlock(x + dx, y, z + dz)]) return true; return false; }
  if (id === LADDER) { const f = FACES[world.getDir(x, y, z) & 7].n; return !!SOLID[world.getBlock(x + f[0], y, z + f[2])]; }
  if (id === SPIKES) return !!OPAQUE[under]; if (b.crop) return under === FARMLAND; if (b.anywhere) return !!OPAQUE[under]; if (b.sandy) return under === SAND || !!B[under].soil;
  if (b.plant) return !!B[under].soil || under === FARMLAND; return true;
}
const washes = b => b === AIR || B[b].plant || b === TORCH || b === SPIKES;
function flowDown(x, y, z) { for (let k = 0; k < 48 && y > 1; k++) { const b = world.getBlock(x, y - 1, z); if (washes(b)) { y--; if (b) dropBlockItem(b, x, y, z); world.setBlock(x, y, z, WATER); } else break; } }
function settle(x, y, z, depth) {
  const id = world.getBlock(x, y, z); if (!B[id].falls) return; let ty = y; while (ty > 1) { const b = world.getBlock(x, ty - 1, z); if (washes(b) || B[b].liquid) ty--; else break; }
  if (ty === y) return; const un = world.getBlock(x, ty, z); if (un && !B[un].liquid) dropBlockItem(un, x, ty, z); world.setBlock(x, y, z, AIR); world.setBlock(x, ty, z, id); burst(x, ty, z, id, 8); afterChange(x, y, z, depth + 1);
}
function afterChange(x, y, z, depth = 0) {
  if (depth > 40) return;
  if (world.getBlock(x, y, z) === AIR) { let wet = world.getBlock(x, y + 1, z) === WATER; for (const [dx, dz] of HORIZ) if (world.getBlock(x + dx, y, z + dz) === WATER) wet = true; if (wet) { world.setBlock(x, y, z, WATER); flowDown(x, y, z); } }
  const up = world.getBlock(x, y + 1, z), ub = B[up];
  if (up && (ub.plant || ub.needsSupport) && !supported(x, y + 1, z, up)) { world.setBlock(x, y + 1, z, AIR); dropBlockItem(up, x, y + 1, z); world.growers.delete(mkey(x, y + 1, z)); afterChange(x, y + 1, z, depth + 1); } else if (up && ub.falls) settle(x, y + 1, z, depth);
  for (const [dx, dz] of HORIZ) { const n = world.getBlock(x + dx, y, z + dz); if ((n === TORCH || n === LADDER) && !supported(x + dx, y, z + dz, n)) { world.setBlock(x + dx, y, z + dz, AIR); dropBlockItem(n, x + dx, y, z + dz); } }
}
function dropBlockItem(id, x, y, z) { if (creative()) return; const b = B[id]; if (id === TALLGRASS) { if (Math.random() < 0.16) spawnItem(SEEDS, 1, x + 0.5, y + 0.4, z + 0.5); return; } if (id === WHEAT3) spawnItem(SEEDS, 1 + (Math.random() * 2 | 0), x + 0.5, y + 0.4, z + 0.5); if (id === BERRY_BUSH) spawnItem(BERRIES, 2, x + 0.5, y + 0.4, z + 0.5); if (b.drop) spawnItem(b.drop, b.dropN || 1, x + 0.5, y + 0.4, z + 0.5); }
function dropStacks(list, x, y, z) { for (const s of list) if (s) spawnItem(s.id, s.n, x + 0.5, y + 0.5, z + 0.5, s.d); }
const canHarvest = b => { const t = heldTool(); return b.tier === 0 || (t && t.type === 'pick' && t.tier >= b.tier); };
function breakBlock(x, y, z, by) {
  const id = world.getBlock(x, y, z), b = B[id]; if (!id || b.hardness < 0) return false; const k = mkey(x, y, z), dir = world.getDir(x, y, z), natural = id === CHEST && !world.meta.has(k); if (natural) lootFor(x, y, z);
  world.setBlock(x, y, z, AIR); if (id === DOOR) { const oy = dir & 16 ? y - 1 : y + 1; if (world.getBlock(x, oy, z) === DOOR) world.setBlock(x, oy, z, AIR); }
  const m = world.meta.get(k); if (m) { if (!creative()) { if (m.items) dropStacks(m.items, x, y, z); if (m.type === 'furnace') dropStacks([m.in, m.fuel, m.out], x, y, z); } world.meta.delete(k); if (openUI && openUI.key === k) closeUI(); }
  world.growers.delete(k); burst(x, y, z, id); if ((id === HEARTH || id === HEARTH_DEAD) && haven.placed && haven.x === x && haven.y === y && haven.z === z) { haven.placed = false; toast('The hearth is packed up. Set it down again to restore your haven.'); }
  if (id === NEST) { const c = world.chunkAt(x, z); if (c) c.nests = c.nests.filter(i => i !== (x & 15) + ((z & 15) << 4) + (y << 8)); sparks(x + 0.5, y + 0.5, z + 0.5, 30, [0.7, 0.4, 1]); flag('nest'); }
  if (!creative() && (by === 'mob' ? Math.random() < 0.5 : true)) {
    const tool = heldTool();
    if (by === 'mob' || canHarvest(b)) { if (b.leaf) { if (Math.random() < 0.07) spawnItem(SAPLING, 1, x + 0.5, y + 0.5, z + 0.5); if (id === LEAVES && Math.random() < 0.05) spawnItem(APPLE, 1, x + 0.5, y + 0.5, z + 0.5); } else if (b.drop || b.plant) dropBlockItem(id, x, y, z); }
    if (by !== 'mob') { if (tool && b.hardness > 0) wear(inv, P.sel, tool.type === 'sword' ? 2 : 1); P.exhaust += 0.005; game.stats.mined++; }
  }
  sfx('dig', id, x + 0.5, y + 0.5, z + 0.5); afterChange(x, y, z); return true;
}
function mineTime(id) {
  const b = B[id]; if (b.hardness < 0) return Infinity; if (b.hardness === 0) return 0.05; const tool = heldTool(), ok = canHarvest(b);
  let sp = tool && tool.type === b.tool ? tool.speed : 1; if (tool && tool.type === 'sword' && b.leaf) sp = 3; if (charm('miner')) sp *= 1.5; let t = b.hardness * (ok ? 1.35 : 4.2) / sp; if (P.headWater) t *= 3; if (!P.onGround && !P.flying && !P.inWater) t *= 2.5; return t;
}
function faceDir() { const f = lookDir(); return Math.abs(f[0]) > Math.abs(f[2]) ? (f[0] > 0 ? 0 : 1) : (f[2] > 0 ? 4 : 5); } // face the player looks toward
function placeBlock(h) {
  const s = held(); if (!s) return false; let id = s.id, plantSeed = false;
  if (id === SEEDS) { if (h.id === FARMLAND && h.ny === 1) { id = WHEAT0; plantSeed = true; } else return false; }
  if (!isBlock(id)) return false; const b = B[id];
  let x = h.x + h.nx, y = h.y + h.ny, z = h.z + h.nz; if (B[h.id].replaceable) { x = h.x; y = h.y; z = h.z; }
  if (b.slab && h.id === id && h.ny === 1) { world.setBlock(h.x, h.y, h.z, b.slab); useHeld(1); P.swing = 1; sfx('place', id); return true; }
  if (b.slab && world.getBlock(x, y, z) === id) { world.setBlock(x, y, z, b.slab); useHeld(1); P.swing = 1; sfx('place', id); return true; }
  if (y < 1 || y >= CH - 2) return false; const cur = world.getBlock(x, y, z); if (cur && !B[cur].replaceable) return false;
  if (id === HEARTH && haven.placed) { toast('You already have a hearth. Mine it first if you want to move it.'); return false; }
  let dir = 0; const fd = faceDir();
  if (b.stairs) dir = fd; else if (id === DOOR) { dir = OPP[fd]; if (world.getBlock(x, y + 1, z) && !B[world.getBlock(x, y + 1, z)].replaceable) return false; if (!SOLID[world.getBlock(x, y - 1, z)]) return false; dir = fd === 0 ? 1 : fd === 1 ? 0 : fd === 4 ? 5 : 4; }
  else if (id === LADDER) { if (h.ny) return false; dir = h.nx === 1 ? 1 : h.nx === -1 ? 0 : h.nz === 1 ? 5 : 4; if (!SOLID[h.id]) return false; } else if (b.oriented) dir = OPP[fd];
  if (SOLID[id]) { if (overlapsCell(P, x, y, z, id, dir)) return false; for (const m of mobs) if (!m.dying && overlapsCell(m, x, y, z, id, dir)) return false; }
  if ((b.plant || b.needsSupport) && !supported(x, y, z, id)) return false;
  world.setBlock(x, y, z, id, dir); if (id === DOOR) world.setBlock(x, y + 1, z, DOOR, dir | 16);
  const k = mkey(x, y, z); if (id === CHEST) world.meta.set(k, { type: 'chest', items: new Array(27).fill(null) }); if (id === FURNACE) world.meta.set(k, newFurnace());
  if (id === SAPLING) world.growers.set(k, game.ticks + rnd(50, 150)); if (id === WHEAT0) world.growers.set(k, game.ticks + rnd(30, 60)); if (id === HEARTH) setHearth(x, y, z); if (id === WATER) flowDown(x, y, z);
  flag('put:' + id); game.stats.placed++; useHeld(1); settle(x, y, z, 0); afterChange(x, y - 1, z); P.swing = 1; sfx('place', plantSeed ? TALLGRASS : id); return true;
}
const newFurnace = () => ({ type: 'furnace', in: null, fuel: null, out: null, burn: 0, burnMax: 0, cook: 0 });
function stepGrowers() {
  for (const [k, t] of world.growers) {
    if (game.ticks < t) continue; const [x, y, z] = k.split(',').map(Number); if (!world.isLoaded(x, z)) continue; const id = world.getBlock(x, y, z), fast = inHaven(x, y, z) && haven.level >= 2 ? 0.5 : 1; world.growers.delete(k);
    if (id === SAPLING) { let room = true; for (let i = 1; i < 7; i++) { const b = world.getBlock(x, y + i, z); if (b && !B[b].plant && !B[b].leaf) room = false; } if (!room) { world.growers.set(k, game.ticks + 40); continue; } world.setBlock(x, y, z, AIR); const bi = world.biomeAt(x, z), kind = bi === BIOME.TAIGA || bi === BIOME.SNOWY ? 'pine' : bi === BIOME.AMBER ? 'amber' : bi === BIOME.BLOSSOM ? 'blossom' : Math.random() < 0.25 ? 'birch' : 'oak'; world.gen.tree2((a, b, c, i, d, air) => { const q = world.getBlock(a, b, c); if (q === HEARTH || q === CHEST) return; if (!air ? (q === AIR || B[q].leaf || B[q].plant || B[q].soil) : (q === AIR || (B[q].plant && !B[q].crop))) world.setBlock(a, b, c, i, d); }, { x, y, z, kind, s: Math.random() * 4294967295 }); }
    else if (id >= WHEAT0 && id < WHEAT3) { world.setBlock(x, y, z, id + 1); if (id + 1 < WHEAT3) world.growers.set(k, game.ticks + rnd(35, 70) * fast); } else if (id === BERRY_BARE) world.setBlock(x, y, z, BERRY_BUSH);
  }
}

// ---------------- loot ----------------
function lootFor(x, y, z) {
  const k = mkey(x, y, z), r = mulberry32((hash3(x, y, z, world.seed ^ 77) * 4294967296) >>> 0), items = new Array(27).fill(null); const near = world.gen.beacons().some(b => Math.hypot(b.x - x, b.z - z) < 12), deep = y < 34;
  const put = (id, a, b = a) => { let i = (r() * 27) | 0; while (items[i]) i = (i + 1) % 27; items[i] = newStack(id, a + ((r() * (b - a + 1)) | 0)); };
  if (near) { put([CHARM_FEATHER, CHARM_SWIFT, CHARM_MINER, CHARM_HEART][world.gen.beacons().findIndex(b => Math.hypot(b.x - x, b.z - z) < 12)], 1); put(DIAMOND, 2, 4); put(GOLD_INGOT, 3, 6); put(ARROW, 12, 24); put(EMBER, 2, 3); put(GOLDEN_APPLE, 1); }
  else if (deep) { put(EMBER, 2, 4); put(IRON_INGOT, 3, 7); put(BREAD, 2, 4); if (r() < 0.6) put(GOLD_INGOT, 2, 5); if (r() < 0.45) put(DIAMOND, 1, 2); if (r() < 0.3) put(BOW, 1); put(ARROW, 8, 16); if (r() < 0.2) put(CHARM_MINER, 1); }
  else { put(COAL, 3, 8); put(BREAD, 1, 3); put(ARROW, 4, 10); if (r() < 0.7) put(IRON_INGOT, 1, 4); if (r() < 0.5) put(EMBER, 1, 2); if (r() < 0.4) put(SEEDS, 2, 5); if (r() < 0.35) put(BOW, 1); if (r() < 0.3) put(LEATHER, 2, 4); if (r() < 0.3) put(APPLE, 1, 3); }
  const m = { type: 'chest', items }; world.meta.set(k, m); return m;
}

// ---------------- the hearth ----------------
const newHaven = () => ({ placed: false, x: 0, y: 0, z: 0, level: 1, hp: 150, lit: true, beacons: [0, 0, 0, 0], king: false, tides: 0 });
const havenR = () => haven.placed && haven.lit ? 9 + haven.level * 5 : 0, hearthMax = () => 100 + haven.level * 50;
function inHaven(x, y, z) { const r = havenR(); return r > 0 && Math.hypot(x - haven.x - 0.5, z - haven.z - 0.5) < r && Math.abs(y - haven.y) < 24; }
const LOGS = ANYLOG, HEARTH_COST = [null, null, [[[PLANKS], 24], [[COBBLE, MOSSY], 32], [[COAL], 6]], [[[IRON_INGOT], 10], [[STONE_BRICK], 24], [[EMBER], 3]], [[[GOLD_INGOT], 6], [[GLASS], 12], [[EMBER], 6]], [[[DIAMOND], 5], [[BRICKS], 16], [[EMBER], 12]]];
const HEARTH_PERKS = [null, 'The Hollow cannot appear inside the light, and you heal while you stand in it.', 'Wren the farmer moves in. Crops grow twice as fast, and the nearest beacon shows on your compass.', 'Bram the smith moves in, and every beacon shows on your compass.', 'Odile the trader moves in, and the light burns any Hollow that enters.', 'Isolde the guard moves in and shoots anything that attacks.'];
function setHearth(x, y, z) { haven.placed = true; haven.x = x; haven.y = y; haven.z = z; P.spawn = { x: P.x, y: P.y, z: P.z }; ringT = 4; sfx('level'); sparks(x + 0.5, y + 1.1, z + 0.5, 40, [1, 0.65, 0.2], 4); toast('This is your haven now. You will wake up here.', 'good'); respawnSettlers(); if (!haven.lit) world.setBlock(x, y, z, HEARTH_DEAD); }
let ringT = 0;
function upgradeHearth() {
  const c = HEARTH_COST[haven.level + 1]; if (!c) return; if (!creative()) { if (c.some(([ids, n]) => countItem(ids) < n)) return; c.forEach(([ids, n]) => takeItem(ids, n)); }
  haven.level++; haven.hp = hearthMax(); ringT = 5; sfx('level'); sparks(haven.x + 0.5, haven.y + 1.2, haven.z + 0.5, 70, [1, 0.7, 0.25], 5); toast('Hearth level ' + haven.level, 'good'); respawnSettlers();
}
function hurtHearth(n) {
  if (!haven.placed || !haven.lit) return; haven.hp -= n; hudDirty = true; sfx('thud', 0, haven.x, haven.y, haven.z); sparks(haven.x + 0.5, haven.y + 1, haven.z + 0.5, 5, [1, 0.5, 0.1], 2);
  if (haven.hp <= 0) { haven.hp = 0; haven.lit = false; if (haven.level > 1) haven.level--; world.setBlock(haven.x, haven.y, haven.z, HEARTH_DEAD); sfx('boom'); toast('The hearth has gone out! Relight it with 4 coal.', 'bad'); respawnSettlers(); if (game.tide) game.tide.lost = true; }
}
function relight() { if (!creative()) { if (countItem(COAL) < 4) return; takeItem(COAL, 4); } haven.lit = true; haven.hp = hearthMax() / 2; world.setBlock(haven.x, haven.y, haven.z, HEARTH); sfx('level'); sparks(haven.x + 0.5, haven.y + 1.2, haven.z + 0.5, 40, [1, 0.65, 0.2], 4); respawnSettlers(); }
function wakeBeacon(h) {
  const i = world.gen.beacons().findIndex(b => Math.abs(b.x - h.x) < 3 && Math.abs(b.z - h.z) < 3); if (i < 0) return; if (haven.beacons[i]) { toast('This beacon is already burning.'); return; }
  if (!creative() && countItem(EMBER) < 4) { toast('The beacon needs 4 embers. You have ' + countItem(EMBER) + '.'); return; } if (!creative()) takeItem(EMBER, 4);
  haven.beacons[i] = 1; world.setBlock(h.x, h.y, h.z, BEACON_LIT); sfx('level'); sfx('boom', 0, h.x, h.y, h.z); P.shake = 0.5; sparks(h.x + 0.5, h.y + 1, h.z + 0.5, 90, [0.5, 0.9, 1], 7, 2);
  for (const m of mobs.slice()) if (m.def.hostile && Math.hypot(m.x - h.x, m.z - h.z) < 24) hitMob(m, 60, m.x - h.x, m.z - h.z); const n = haven.beacons.filter(Boolean).length; toast(n < 4 ? `Beacon ${n} of 4 is burning` : 'All four beacons burn. The Hollow King can be called at your hearth.', 'good');
}

// ---------------- night, tides, boss ----------------
const timeOf = () => game.total % 1, dayOf = () => Math.floor(game.total) + 1, isNight = () => { const t = timeOf(); return t > 0.53 && t < 0.965; };
const isTideDay = d => d % 4 === 0;
function stepNight(dt) {
  const t = timeOf(), d = dayOf(), night = isNight();
  if (!night && game.wasNight) { game.wasNight = false; flag('dawn'); if (game.tide) endTide(); }
  if (night) game.wasNight = true;
  if (game.diff === 'peaceful' || creative()) { game.tide = null; return; }
  if (isTideDay(d) && haven.placed && haven.lit) {
    if (t > 0.25 && game.warned !== d) { game.warned = d; toast('A Hollow Tide is coming tonight. Guard the hearth.', 'bad'); }
    if (night && !game.tide && game.tideDone !== d && !mobs.some(m => m.type === 'king')) { game.tide = { wave: 0, next: 0, left: 0, lost: false }; game.tideDone = d; sfx('tide'); banner('Hollow Tide', 'Hold the hearth until dawn'); }
  }
  const w = game.tide; if (!w) return; w.next -= dt;
  const alive = mobs.filter(m => m.def.hostile && !m.dying).length, WAVES = 4; w.alive = alive;
  if (w.next <= 0 && w.wave < WAVES && (alive < 4 || w.wave === 0)) { w.wave++; w.next = 24; w.left += 4 + w.wave + Math.min(6, haven.tides) + (game.diff === 'hard' ? 3 : 0); banner('Wave ' + w.wave + ' of ' + WAVES, ''); sfx('mob', 'king'); }
  w.sp = (w.sp || 0) - dt; if (w.left > 0 && alive < 12 && w.sp <= 0 && Math.hypot(P.x - haven.x, P.z - haven.z) < 70) { w.sp = 0.8; const pool = ['hollow', 'hollow', 'hollow', 'skitter']; if (w.wave > 1) pool.push('archer', 'archer'); if (w.wave > 2 || haven.tides > 0) pool.push('puffcap'); if (haven.tides > 0 && w.wave > 1 || w.wave > 3) pool.push('brute'); const a = Math.random() * 6.283, r = havenR() + rnd(3, 9), x = Math.floor(haven.x + Math.cos(a) * r), z = Math.floor(haven.z + Math.sin(a) * r), y = world.topAt(x, z); if (world.isLoaded(x, z) && okSpawnCell(x, y, z, 2)) { const m = spawnMob(pool[(Math.random() * pool.length) | 0], x + 0.5, y, z + 0.5); m.tide = true; sparks(x + 0.5, y + 0.6, z + 0.5, 14, [0.6, 0.3, 0.9], 2); w.left--; } }
  if (w.wave >= WAVES && w.left <= 0 && alive === 0 && !w.lost) { endTide(); game.total = Math.max(game.total, Math.floor(game.total) + 0.965); }
}
function endTide() {
  const w = game.tide; game.tide = null; if (!w) return; for (const m of mobs.slice()) if (m.tide) { m.hp = 0; hitMob(m, 1, 0, 0, true); }
  if (!w.lost && haven.lit) { haven.tides++; flag('tide'); const n = 3 + haven.level + Math.min(4, haven.tides); spawnItem(EMBER, n, haven.x + 0.5, haven.y + 1.3, haven.z + 0.5); spawnItem(GOLD_INGOT, 2, haven.x + 0.5, haven.y + 1.3, haven.z + 0.5); banner('The haven stands', `The hearth gives you ${n} embers`); sfx('level'); haven.hp = hearthMax(); }
}
function callKing() { if (mobs.some(m => m.type === 'king')) return; const a = Math.random() * 6.283, r = 14, x = Math.floor(haven.x + Math.cos(a) * r), z = Math.floor(haven.z + Math.sin(a) * r), y = world.topAt(x, z); if (timeOf() < 0.56 || timeOf() > 0.7) game.total = Math.floor(game.total) + 0.58; const m = spawnMob('king', x + 0.5, y + 0.2, z + 0.5); m.tide = true; sfx('tide'); sfx('boom'); P.shake = 0.9; banner('The Hollow King', 'He has come for your hearth'); sparks(m.x, m.y + 1.5, m.z, 90, [0.6, 0.25, 0.95], 7); }

// ---------------- harm, food ----------------
function hurtPlayer(n, kx, kz, why, raw) {
  if (creative() || P.dead || P.hurtCd > 0 || n <= 0) return; if (!raw) { if (game.diff === 'hard') n *= 1.4; if (gear[0]) { n *= 1 - I[gear[0].id].armor; wear(gear, 0, 1); } } n = Math.max(1, Math.round(n));
  P.health -= n; P.hurtCd = 0.5; hudDirty = true; P.exhaust += 0.1; P.shake = Math.max(P.shake, 0.25); P.lastHit = why || ''; flashHurt(); if (kx != null) { P.vx += kx * 7; P.vz += kz * 7; P.vy = Math.max(P.vy, 5); } sfx('hurt'); if (P.health <= 0) die();
}
function healPlayer(n) { P.health = Math.min(20, P.health + n); hudDirty = true; }
let havenT = 0;
function stepHunger(dt) {
  if (creative()) return; havenT += dt; if (havenT > (charm('heart') ? 3 : 4)) { havenT = 0; if (P.health < 20 && (charm('heart') || inHaven(P.x, P.y, P.z))) healPlayer(1); }
  if (game.diff === 'peaceful') { P.hunger = Math.max(P.hunger, 20); P.regenT += dt; if (P.regenT > 2) { P.regenT = 0; if (P.health < 20) healPlayer(1); } return; }
  while (P.exhaust >= 4) { P.exhaust -= 4; if (P.sat > 0) P.sat = Math.max(0, P.sat - 1); else { P.hunger = Math.max(0, P.hunger - 1); hudDirty = true; } }
  if (P.hunger >= 17 && P.health < 20) { P.regenT += dt; if (P.regenT > (P.sat > 0 ? 1.5 : 4)) { P.regenT = 0; healPlayer(1); P.exhaust += 3; } } else P.regenT = 0;
  if (P.hunger <= 0) { P.starveT += dt; if (P.starveT > 4) { P.starveT = 0; if (P.health > 2) { P.hurtCd = 0; hurtPlayer(1, null, null, 'You starved', true); } } } else P.starveT = 0;
}

// ---------------- player movement ----------------
let jumpCd = 0, stepAcc = 0;
function stepPlayer(dt) {
  const cre = creative(), free = !openUI; if (!cre) P.flying = false; let fx = 0, fz = 0;
  if (free) { if (keys.KeyW) fz++; if (keys.KeyS) fz--; if (keys.KeyA) fx--; if (keys.KeyD) fx++; fx += touchMove.x; fz += touchMove.y; }
  const len = Math.hypot(fx, fz); if (len > 1) { fx /= len; fz /= len; } const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), wx = fx * cy - fz * sy, wz = -fx * sy - fz * cy, shift = keys.ShiftLeft || keys.ShiftRight;
  P.sneak = free && !!shift && !P.flying; if (free && (keys.KeyR || touchMove.y > 0.95) && fz > 0) P.sprint = true; if (fz <= 0 || P.sneak || (!cre && P.hunger <= 6)) P.sprint = false;
  let speed = P.flying ? (P.sprint ? 21 : 10.9) : P.sneak ? 1.5 : P.sprint ? 5.9 : 4.4; if (charm('swift') && !P.flying) speed *= 1.2; if (P.drawT > 0) speed *= 0.5; if (P.inWater && !P.flying) speed *= 0.6;
  const t = Math.min(1, (P.flying ? 9 : P.onGround ? 16 : P.inWater ? 6 : 3) * dt); P.vx += (wx * speed - P.vx) * t; P.vz += (wz * speed - P.vz) * t;
  const space = free && (keys.Space || touchMove.jump), fxi = Math.floor(P.x), fyi = Math.floor(P.y + 0.1), fzi = Math.floor(P.z), climb = world.getBlock(fxi, fyi, fzi) === LADDER || world.getBlock(fxi, Math.floor(P.y + 0.9), fzi) === LADDER;
  if (P.flying) { const v = (space ? 1 : 0) - (free && shift ? 1 : 0); P.vy += (v * 9 - P.vy) * Math.min(1, 10 * dt); }
  else if (climb) { P.vy = space || P.hitH && fz > 0 ? 3.4 : P.sneak ? 0 : Math.max(P.vy - 20 * dt, -2.6); P.peak = P.y; }
  else if (P.inWater || P.inLava) { P.vy -= 12 * dt; if (space) P.vy = Math.min(P.vy + 34 * dt, 3.4); P.vy = Math.max(P.vy, -4); P.vy *= 1 - 1.5 * dt; if (space && P.hitH) P.vy = 5.4; }
  else {
    P.vy = Math.max(-60, P.vy - 28 * dt); let j = space; if (settings.autojump && P.onGround && P.hitH && fz > 0 && !P.sneak) j = true;
    if (j && P.onGround && jumpCd <= 0) { P.vy = 8.7; P.onGround = false; jumpCd = 0.2; P.exhaust += P.sprint ? 0.15 : 0.04; if (P.sprint) { P.vx += wx * 1.4; P.vz += wz * 1.4; } }
  }
  jumpCd -= dt; const ox = P.x, oz = P.z; moveEntity(P, P.vx * dt, P.vy * dt, P.vz * dt, P.sneak); if (P.flying && P.onGround && !space) P.flying = false;
  const moved = Math.hypot(P.x - ox, P.z - oz); if (P.sprint) P.exhaust += moved * 0.07; game.stats.walked += moved; if (P.onGround && !P.flying) { P.walk += moved * 1.6; stepAcc += moved; if (stepAcc > 2.1) { stepAcc = 0; const g = world.getBlock(Math.floor(P.x), Math.floor(P.y - 0.1), Math.floor(P.z)); if (g && !P.sneak) sfx('step', g); } }
  P.stepOff *= Math.max(0, 1 - 14 * dt); const X = Math.floor(P.x), Z = Math.floor(P.z), feet = world.getBlock(X, Math.floor(P.y + 0.2), Z), waist = world.getBlock(X, Math.floor(P.y + 0.9), Z), wasW = P.inWater;
  P.inWater = feet === WATER || waist === WATER; P.inLava = feet === LAVA || waist === LAVA; if (P.inWater && !wasW && P.vy < -4) sfx('splash'); const hy = P.y + P.eye, hb = world.getBlock(X, Math.floor(hy), Z); P.headWater = hb === WATER && (hy % 1 < 0.86 || world.getBlock(X, Math.floor(hy) + 1, Z) === WATER); P.headLava = hb === LAVA;
  if (P.onGround || P.inWater || P.flying) { const fall = P.peak - P.y; if (P.onGround && fall > 3.6 && !P.inWater && !cre && !charm('feather')) hurtPlayer(Math.floor(fall - 3), null, null, 'You fell', true); P.peak = P.y; } else P.peak = Math.max(P.peak, P.y);
  if (P.headWater && !cre) { P.air -= dt * 20; if (P.air <= 0) { P.air = 0; P.drownT += dt; if (P.drownT > 1) { P.drownT = 0; P.hurtCd = 0; hurtPlayer(2, null, null, 'You drowned', true); } } } else { P.air = Math.min(300, P.air + dt * 100); P.drownT = 0; }
  if (!cre) { P.cactusT -= dt; if (P.cactusT <= 0) { if (P.inLava) { P.cactusT = 0.5; P.hurtCd = 0; hurtPlayer(4, null, null, 'Lava got you', true); } else if (touching(P, CACTUS)) { P.cactusT = 0.5; P.hurtCd = 0; hurtPlayer(1, null, null, 'A cactus got you', true); } } }
  if (P.y < -30) { P.hurtCd = 0; P.y = world.surfaceY(X, Z) + 1; P.vy = 0; } P.hurtCd -= dt;
}

// ---------------- mining, placing, using ----------------
let target = null, mining = null, actionCd = 0, eatT = 0, attackCd = 0; P.drawT = 0;
function rayMob(o, d, maxD, skip) { let best = null, bt = maxD; for (const m of mobs) { if (m.dying || m === skip) continue; const g = m.def.big ? 0 : 0.08, h = rayBox(o, d, [m.x - m.hw - g, m.y, m.z - m.hw - g], [m.x + m.hw + g, m.y + m.h + g, m.z + m.hw + g]); if (h && h[0] < bt) { bt = h[0]; best = m; } } return best ? { mob: best, t: bt } : null; }
function useBlock(h) {
  const u = B[h.id].use; if (u === 'door') { const d = world.getDir(h.x, h.y, h.z), oy = d & 16 ? h.y - 1 : h.y + 1, od = world.getBlock(h.x, oy, h.z) === DOOR ? world.getDir(h.x, oy, h.z) : null; world.setBlock(h.x, h.y, h.z, DOOR, d ^ 8); if (od != null) world.setBlock(h.x, oy, h.z, DOOR, od & ~8 | (d ^ 8) & 8); sfx('door', 0, h.x, h.y, h.z); }
  else if (u === 'berry') { world.setBlock(h.x, h.y, h.z, BERRY_BARE); world.growers.set(mkey(h.x, h.y, h.z), game.ticks + rnd(90, 180)); spawnItem(BERRIES, 2 + (Math.random() * 2 | 0), h.x + 0.5, h.y + 0.6, h.z + 0.5); sfx('dig', TALLGRASS); } else if (u === 'bed') sleep(h); else if (u === 'beacon') wakeBeacon(h); else openContainer(u, h); P.swing = 1;
}
function sleep(h) {
  P.spawn = { x: h.x + 0.5, y: h.y + 0.5, z: h.z + 0.5 }; if (!isNight()) { toast('You will wake up here now. You can sleep once it is dark.'); return; } if (game.tide || mobs.some(m => m.type === 'king')) { toast('Nobody sleeps through this.'); return; }
  if (isTideDay(dayOf()) && haven.placed && haven.lit && game.tideDone !== dayOf() && game.diff !== 'peaceful') { toast('The Tide is about to break. You need to be awake.'); return; } if (mobs.some(m => m.def.hostile && !m.dying && Math.hypot(m.x - P.x, m.z - P.z) < 10)) { toast('Something is too close for you to sleep.'); return; }
  fadeSleep(() => { game.total = Math.floor(game.total) + 1.02; for (const m of mobs.slice()) if (m.def.hostile) removeMob(m); game.ticks += 180; healPlayer(6); P.hunger = Math.max(1, P.hunger - 2); hudDirty = true; saveGame(true); });
}
function stepActions(dt) {
  actionCd -= dt; attackCd -= dt; const d = lookDir(), o = [P.x, P.y + P.eye, P.z]; target = raycast(...o, ...d, creative() ? 6 : 4.8); const mh = rayMob(o, d, creative() ? 5 : 3.9), s = held(), it = s && I[s.id], onMob = mh && (!target || mh.t < target.t);
  if (target && !onMob) { const b = B[target.id], bs = KIND[target.id] === 3 ? boxesFor(target.id, world.getDir(target.x, target.y, target.z), getB, target.x, target.y, target.z) : KIND[target.id] === 2 ? CROSS_BOX : FULL_BOX; let a = [16, 16, 16], c = [0, 0, 0]; for (const q of bs) for (let i = 0; i < 3; i++) { a[i] = Math.min(a[i], q[i]); c[i] = Math.max(c[i], q[i + 3]); } selBox.visible = true; for (const m of [selBox, crackMesh]) { m.scale.set((c[0] - a[0]) / 16 + 0.006, (c[1] - a[1]) / 16 + 0.006, (c[2] - a[2]) / 16 + 0.006); m.position.set(target.x + (a[0] + c[0]) / 32, target.y + (a[1] + c[1]) / 32, target.z + (a[2] + c[2]) / 32); } } else selBox.visible = false;
  setLookHint(onMob ? mh.mob : null, onMob ? null : target);
  // attack
  if (mouse.lPress && onMob && !mh.mob.def.npc) {
    if (attackCd <= 0) { const tool = heldTool(), crit = P.vy < -1 && !P.onGround && !P.inWater; hitMob(mh.mob, (tool ? tool.dmg : 1.5) * (crit ? 1.5 : 1), d[0], d[2]); if (tool) { wear(inv, P.sel, tool.type === 'sword' ? 1 : 2); if (tool.fire) mh.mob.fire = 4; } if (crit) sparks(mh.mob.x, mh.mob.y + mh.mob.h * 0.7, mh.mob.z, 8, [1, 0.9, 0.5], 3); P.exhaust += 0.1; attackCd = tool && tool.type === 'sword' ? 0.3 : 0.42; sfx('swing'); } P.swing = 1; mining = null;
  } else if ((mouse.l || creative() && mouse.lPress) && target && !onMob) {
    if (creative()) { if (mouse.lPress || actionCd <= 0) { breakBlock(target.x, target.y, target.z); actionCd = 0.2; P.swing = 1; } }
    else { if (!mining || mining.x !== target.x || mining.y !== target.y || mining.z !== target.z || mining.sel !== P.sel) mining = { x: target.x, y: target.y, z: target.z, t: 0, need: mineTime(target.id), sel: P.sel, warn: !canHarvest(B[target.id]) }; mining.t += dt; if (P.swing <= 0.05) P.swing = 1; if (Math.floor(mining.t * 4) !== Math.floor((mining.t - dt) * 4)) { sfx('hit', target.id); const px = PIX[TILES[B[target.id].tex[2]]], q = ((Math.random() * 256) | 0) * 4; puff(target.x + 0.5 + target.nx * 0.55 + rnd(-0.3, 0.3), target.y + 0.5 + target.ny * 0.55 + rnd(-0.3, 0.3), target.z + 0.5 + target.nz * 0.55 + rnd(-0.3, 0.3), target.nx, 1, target.nz, px[q] / 255, px[q + 1] / 255, px[q + 2] / 255, 0.5); } if (mining.warn && mining.t > 0.6) { mining.warn = false; hint('You need a ' + ['', 'pickaxe', 'stone pickaxe', 'iron pickaxe'][B[target.id].tier] + ' to collect this'); } if (mining.t >= mining.need) { breakBlock(mining.x, mining.y, mining.z); mining = null; actionCd = 0.1; } }
  } else { if (mouse.lPress) { P.swing = 1; sfx('swing'); } mining = null; }
  if (mining && mining.need > 0.06 && isFinite(mining.need)) { crackMesh.visible = true; drawCrack(Math.min(9, Math.floor(mining.t / mining.need * 10))); } else crackMesh.visible = false;
  // use
  const bow = s && s.id === BOW, food = it && it.food;
  if (mouse.rPress && onMob && (mh.mob.def.npc || mh.mob.def.passive)) { if (mh.mob.def.npc) { mouse.r = mouse.rPress = false; openTrade(mh.mob); } else if (s && s.id === WHEAT && !mh.mob.baby && !(mh.mob.love > 0)) { useHeld(1); mh.mob.love = 30; sparks(mh.mob.x, mh.mob.y + mh.mob.h + 0.2, mh.mob.z, 8, [1, 0.4, 0.55], 1, -1); sfx('eat'); P.swing = 1; } }
  else if (mouse.rPress && target && !P.sneak && B[target.id].use) { useBlock(target); mouse.r = mouse.rPress = false; }
  else if (mouse.rPress && it && (it.armor || it.charm)) { const g = it.armor ? 0 : 1, old = gear[g]; gear[g] = s; inv[P.sel] = old; hudDirty = true; sfx('craft'); toast('Wearing: ' + it.name); }
  else if (mouse.rPress && target && heldTool() && heldTool().type === 'hoe' && B[target.id].soil && !SOLID[world.getBlock(target.x, target.y + 1, target.z)]) { world.setBlock(target.x, target.y, target.z, FARMLAND); afterChange(target.x, target.y, target.z); wear(inv, P.sel, 1); sfx('dig', DIRT); P.swing = 1; }
  if (bow && mouse.r && (creative() || countItem(ARROW) > 0)) P.drawT = Math.min(1, P.drawT + dt * 1.25); else if (P.drawT > 0) { if (bow && P.drawT > 0.2) { const p = P.drawT; shoot('arrow', o[0] + d[0] * 0.3, o[1] - 0.08, o[2] + d[2] * 0.3, d[0], d[1], d[2], 12 + p * 24, 2 + p * 7, 'player'); if (!creative()) takeItem(ARROW, 1); wear(inv, P.sel, 1); sfx('bow'); P.swing = 0.4; } P.drawT = 0; } else if (bow && mouse.rPress) hint('You need arrows. Craft them from stone, a stick and a feather or string');
  if (food && mouse.r && !creative() && (P.hunger < 20 || it.heal)) { eatT += dt; if (Math.floor(eatT * 4) !== Math.floor((eatT - dt) * 4)) sfx('eat'); if (eatT >= 1.3) { eatT = 0; P.hunger = Math.min(20, P.hunger + food[0]); P.sat = Math.min(P.hunger, P.sat + food[1]); if (it.heal) healPlayer(it.heal); useHeld(1); hudDirty = true; } }
  else { eatT = 0; if ((mouse.r || mouse.rPress) && target && !onMob && !bow && (mouse.rPress || actionCd <= 0) && s && (isBlock(s.id) || s.id === SEEDS)) { if (placeBlock(target)) actionCd = 0.22; } }
  if (mouse.mPress && target && creative()) { let id = target.id; if (id === FURNACE_LIT) id = FURNACE; const i = inv.findIndex((x, k) => k < 9 && x && x.id === id); if (i >= 0) P.sel = i; else if (!B[id].hidden) inv[P.sel] = { id, n: 64 }; hudDirty = true; } mouse.lPress = mouse.rPress = mouse.mPress = false;
}
function dropHeld(all) { const s = held(); if (!s) return; const n = all ? s.n : 1, d = lookDir(); spawnItem(s.id, n, P.x + d[0] * 0.4, P.y + P.eye - 0.3, P.z + d[2] * 0.4, s.d, [d[0] * 5, d[1] * 5 + 2, d[2] * 5], 1.5); s.n -= n; if (s.n <= 0) inv[P.sel] = null; hudDirty = true; P.swing = 1; }

// ---------------- dropped items ----------------
const items = [], M4 = new THREE.Matrix4(), M4b = new THREE.Matrix4(), M4c = new THREE.Matrix4(), Q = new THREE.Quaternion(), E3 = new THREE.Euler(0, 0, 0, 'YXZ'), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3();
function spawnItem(id, n, x, y, z, d, v, delay = 0.35) { while (n > 0) { const k = Math.min(n, maxStack(id)); n -= k; if (items.length > 150) items.shift(); const a = Math.random() * 6.283; items.push({ id, n: k, d, x, y, z, vx: v ? v[0] : Math.cos(a) * 1.3, vy: v ? v[1] : 2.6, vz: v ? v[2] : Math.sin(a) * 1.3, hw: 0.12, h: 0.24, onGround: false, delay, age: 0, ph: Math.random() * 6 }); } }
function stepItems(dt) {
  for (let i = items.length - 1; i >= 0; i--) {
    const e = items[i]; e.age += dt; e.delay -= dt; if (e.age > 300 || e.y < -10) { items.splice(i, 1); continue; } if (!world.isLoaded(Math.floor(e.x), Math.floor(e.z))) continue; const dx = P.x - e.x, dy = P.y + 0.7 - e.y, dz = P.z - e.z, q = Math.hypot(dx, dy, dz);
    if (q < 2.2 && e.delay <= 0 && !P.dead) { const left = canFit(e.id, e.n) ? 1 : 0; if (left) { const k = dt * 14 / Math.max(0.3, q); e.x += dx * k; e.y += dy * k; e.z += dz * k; if (q < 0.7) { const rest = addItem(e.id, e.n, e.d); sfx('pop'); if (rest <= 0) items.splice(i, 1); else e.n = rest; } continue; } }
    const w = world.getBlock(Math.floor(e.x), Math.floor(e.y + 0.1), Math.floor(e.z)); if (w === WATER) e.vy += (1.6 - e.vy) * Math.min(1, 4 * dt); else if (w === LAVA) { items.splice(i, 1); continue; } else e.vy = Math.max(-30, e.vy - 22 * dt); moveEntity(e, e.vx * dt, e.vy * dt, e.vz * dt); const f = e.onGround ? 9 : 1; e.vx -= e.vx * Math.min(1, f * dt); e.vz -= e.vz * Math.min(1, f * dt);
  }
}
function canFit(id) { const max = maxStack(id); for (const s of inv) if (!s || (s.id === id && s.n < max)) return true; return false; }
function drawItems() {
  for (const e of items) { const blk = isBlock(e.id), b = blk ? B[e.id] : null, cube = blk && b.shape !== 'cross' && e.id !== LADDER && e.id !== DOOR, s = cube ? 0.26 : 0.42, l = lightVec(e.x, e.y + 0.3, e.z); E3.set(0, e.age * 1.8 + e.ph, 0); Q.setFromEuler(E3); V1.set(e.x, e.y + 0.2 + Math.sin(e.age * 2.4 + e.ph) * 0.05, e.z); V2.set(s, s * (b && b.slab ? 0.5 : 1), cube ? s : 0.04); M4.compose(V1, Q, V2); const gl = blk ? (b.glow ? 1 : 0) : I[e.id].glow ? 1 : 0; if (blk) { itemBatch.add(M4, { iLight: l, iTex: [b.tex[0], b.tex[1], e.id === DOOR ? T.door_top : b.front != null ? b.front : b.tex[2], gl] }); } else { const y = ITEM_LAYER[e.id]; flatBatch.add(M4, { iLight: l, iTex: [y, y, y, gl] }); } blobShadow(e.x, e.y, e.z, 0.3, 0.5); }
}
function blobShadow(x, y, z, r, a) { let gy = Math.floor(y + 0.05); for (let k = 0; k < 5; k++, gy--) { const id = world.getBlock(Math.floor(x), gy, Math.floor(z)); if (SOLID[id]) { const top = gy + (B[id].slab ? 0.5 : id === BED ? 7 / 16 : 1), d = y - top; if (d > 4 || d < -0.4) return; M4.makeScale(r * 2, 1, r * 2); M4.setPosition(x, top + 0.015, z); shadowBatch.add(M4, { iLight: [a * (1 - Math.max(0, d) / 4), 0] }); return; } } }

// ---------------- arrows, orbs, sparks ----------------
const shots = [];
function shoot(kind, x, y, z, dx, dy, dz, spd, dmg, from) { if (shots.length > 60) shots.shift(); shots.push({ kind, x, y, z, vx: dx * spd, vy: dy * spd, vz: dz * spd, dmg, from, age: 0, stuck: 0 }); }
function stepShots(dt) {
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i]; s.age += dt; if (s.age > (s.stuck ? 25 : 7)) { shots.splice(i, 1); continue; } if (s.stuck) { if (s.from === 'player' && s.age > 0.5 && Math.hypot(P.x - s.x, P.y + 0.8 - s.y, P.z - s.z) < 1.5 && !creative()) { addItem(ARROW, 1); sfx('pop'); shots.splice(i, 1); } else if (!SOLID[world.getBlock(...s.stuck)]) s.stuck = 0; continue; }
    if (s.kind === 'arrow') s.vy -= 13 * dt; const v = Math.hypot(s.vx, s.vy, s.vz), d = [s.vx / v, s.vy / v, s.vz / v], L = v * dt, o = [s.x, s.y, s.z], wall = raycast(...o, ...d, L, true); let end = wall ? wall.t : L, hit = false;
    if (s.from === 'player' || s.from === 'friend') { const h = rayMob(o, d, end); if (h && !h.mob.def.npc && !(s.from === 'friend' && h.mob.def.passive)) { hitMob(h.mob, s.dmg, d[0], d[2]); hit = true; } } else { const h = rayBox(o, d, [P.x - 0.35, P.y, P.z - 0.35], [P.x + 0.35, P.y + 1.8, P.z + 0.35]); if (h && h[0] <= end && !P.dead) { hurtPlayer(s.dmg, d[0] * 0.5, d[2] * 0.5, s.kind === 'orb' ? 'A shadow orb got you' : 'A Hollow archer shot you'); hit = true; } }
    if (hit) { if (s.kind !== 'arrow') sparks(s.x, s.y, s.z, 14, s.kind === 'orb' ? [0.7, 0.3, 1] : [0.4, 1, 0.9], 3); shots.splice(i, 1); continue; }
    s.x += d[0] * end; s.y += d[1] * end; s.z += d[2] * end; if (wall) { sfx('thud', 0, s.x, s.y, s.z); if (s.kind === 'arrow') { s.stuck = [wall.x, wall.y, wall.z]; s.age = 0; } else { sparks(s.x, s.y, s.z, 10, s.kind === 'orb' ? [0.7, 0.3, 1] : [0.4, 1, 0.9], 3); if (haven.placed && wall.id === HEARTH && s.from === 'mob') hurtHearth(4); shots.splice(i, 1); } } else if (s.kind !== 'arrow' && Math.random() < 0.6) puff(s.x, s.y, s.z, 0, 0, 0, s.kind === 'orb' ? 0.6 : 0.3, s.kind === 'orb' ? 0.25 : 0.9, s.kind === 'orb' ? 0.95 : 0.8, 0.35, 0, true);
  }
}
function drawShots() { for (const s of shots) { const l = lightVec(s.x, s.y, s.z).slice(); E3.set(Math.atan2(s.vy, Math.hypot(s.vx, s.vz)), Math.atan2(-s.vx, -s.vz), 0); Q.setFromEuler(E3); V1.set(s.x, s.y, s.z); if (s.kind === 'arrow') { M4.compose(V1, Q, V2.set(0.045, 0.045, 0.62)); boxBatch.add(M4, { iLight: l, iCol: [0.6, 0.42, 0.22, 0], iSize: [0.05, 0.05, 0.6] }); M4b.makeTranslation(0, 0, 0.42).premultiply(M4); V1.set(0, 0, 0.42).applyMatrix4(M4); M4.compose(V1, Q, V2.set(0.15, 0.02, 0.14)); boxBatch.add(M4, { iLight: l, iCol: [0.95, 0.95, 0.95, 0], iSize: [0.1, 0.1, 0.1] }); } else { const c = s.kind === 'orb' ? [0.72, 0.35, 1, 1] : [0.5, 1, 0.92, 1], k = s.kind === 'orb' ? 0.34 : 0.14; M4.compose(V1, Q, V2.set(k, k, k * 1.6)); boxBatch.add(M4, { iLight: l, iCol: c, iSize: [0.3, 0.3, 0.3] }); } } }
