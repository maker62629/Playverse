'use strict';
/* Scrapforge Arena: the fight. Bots are rigid bodies made of round parts. World units are grid cells.
   Runs without a page, so fights can be tested on their own. Events for the view go into F.ev. */
const PRAD = .54, GRAV = 26, STEP = 1 / 60, HUBS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const SQ = Math.SQRT1_2, WALLS = [[1, 0, HX], [-1, 0, HX], [0, 1, HZ], [0, -1, HZ], [SQ, SQ, (HX + HZ - CUT) * SQ], [-SQ, SQ, (HX + HZ - CUT) * SQ], [SQ, -SQ, (HX + HZ - CUT) * SQ], [-SQ, -SQ, (HX + HZ - CUT) * SQ]];
let uid = 1;

function mkBot(o, side, x, z, a) {
  const b = { id: uid++, name: o.name, side, x, z, y: 0, a, vx: 0, vz: 0, vy: 0, w: 0, tum: 0, tumV: 0, stun: 0, parts: [], cf: 0, cr: 0, skill: o.skill == null ? .75 : o.skill, style: o.ai || 'aggr', auto: o.auto !== false, assist: !!o.assist, th: 0, st: 0, fire: false, wantBoost: false, wantJump: false, boost: 0, boostCd: 1, dmgMul: o.dmg || 1, armMul: o.arm || 1, spdMul: o.spd || 1, lost: [], ver: 1, out: false, count: 0, paint: o.paint || 0, dealt: 0, ai: { t: 0, mode: 'go', mt: 0, touch: 0, side: Math.random() < .5 ? -1 : 1, slow: 0 }, shield: 0, grid: o.grid };
  o.grid.forEach((c, i) => { if (!c) return; const d = PARTS[c[0]], L = o.lvl || partLevel(c[0], o.levels), hp = d.hp * hpMul(L) * 1.55 * (o.hpm || 1); b.parts.push({ id: c[0], d, rot: c[1], gi: i, f: 3 - (i / 7 | 0), r: i % 7 - 3, hp, max: hp, L, cd: d.cd ? .6 + Math.random() * .4 : 0, anim: 0, burn: 0, act: 0, hit: 0, dead: false }); });
  recompute(b); b.full = b.parts.reduce((s, p) => s + p.max, 0); b.maxSpd0 = b.spd; return b;
}
const live = b => b.parts.filter(p => !p.dead);
function recompute(b) {
  let m = 0, f = 0, r = 0, th = 0, tn = 0, n = 0, grip = 0, sup = 0, drw = 0, lt = 0, rt = 0, stab = 0; const P = b.live = live(b); if (!P.length) return;
  for (const p of P) { m += p.d.w; f += p.f * p.d.w; r += p.r * p.d.w; const q = partPower(p.d, p.L); if (q < 0) sup -= q; else drw += q; if (p.d.cat === 'move') { const t = p.d.thrust * thrMul(p.L); th += t; tn += p.d.turn; grip += p.d.grip; stab += p.d.stable || 0; n++; if (p.r < 0) lt += t; if (p.r > 0) rt += t; } }
  f /= m; r /= m; const c = Math.cos(b.a), s = Math.sin(b.a), df = f - b.cf, dr = r - b.cr; b.x += c * df - s * dr; b.z += s * df + c * dr; b.cf = f; b.cr = r; b.m = m; b.pow = drw ? Math.min(1, sup / drw) : 1;
  let I = 0, R = 0; for (const p of P) { const d2 = (p.f - f) ** 2 + (p.r - r) ** 2; I += p.d.w * (d2 + .4); R = Math.max(R, Math.sqrt(d2)); } b.I = I; b.R = R + PRAD;
  b.moves = n; b.grip = n ? grip / n : .35; b.stab = n ? Math.min(.6, stab / n) : 0; b.spd = n ? clamp(.425 * th / m, 1.5, 12) * (.45 + .55 * b.pow) * b.spdMul : 0; b.turn = n ? (1.2 + 3 * Math.min(1, th * tn / n / (m * 22))) : 0; b.bias = n && lt + rt > 0 ? (rt - lt) / (lt + rt) * -.8 : 0;
  // which side of the bot does the damage
  const by = [0, 0, 0, 0]; let rng = 0, tot = 0; for (const p of P) if (p.d.cat === 'weapon') { const v = partDPS(p.d, p.L) + 4; by[p.rot] += v; tot += v; if (p.d.wk === 'cannon') rng += v; } let bi = 0; for (let i = 1; i < 4; i++) if (by[i] > by[bi] * 1.15) bi = i; b.wa = tot ? bi * Math.PI / 2 : 0; b.ranged = tot > 0 && rng / tot > .55; b.armed = tot > 0; b.core = P.find(p => p.d.cat === 'core') || null; b.ver++;
}
const wpos = (b, p, ex = 0) => { const c = Math.cos(b.a), s = Math.sin(b.a), fa = p.rot * Math.PI / 2, f = p.f - b.cf + Math.cos(fa) * ex, r = p.r - b.cr + Math.sin(fa) * ex; return [b.x + c * f - s * r, b.z + s * f + c * r]; };
const face = (b, p) => b.a + p.rot * Math.PI / 2;

function newFight(bots, arena, opt = {}) {
  const F = { bots, arena, t: 0, max: opt.max || 90, ev: [], over: null, acc: 0, shots: [], rumble: !!opt.rumble, hz: ARENAS[arena].hz.map(([k, x, z], i) => ({ k, x, z, r: { saw: 1.15, vent: 1.5, pit: 2, slam: 1.9, spin: 3.6 }[k], t: i * 1.7, on: k === 'spin' ? 1 : 0, a: 0, up: 0 })), pitsOpen: false, endT: 0 };
  return F;
}
const E = (F, t, o) => F.ev.push(Object.assign({ t }, o));

/* ---------- damage ---------- */
function hurt(F, b, p, n, src, k, x, z) {
  if (p.dead || b.out || n <= 0 || F.over) return 0; if (b.shield > 0 && k !== 'burn' && k !== 'fall') { b.shield -= n; if (b.shield <= 0) { b.shield = 0; E(F, 'shieldoff', { b }); } return 0; }
  const arm = k === 'drill' || k === 'burn' ? 0 : (p.d.armor || 0); n *= (1 - arm) * (src ? src.dmgMul : 1) / b.armMul; if (p.d.reflect && src && src !== b && (k === 'saw' || k === 'ram') && src.live.length) { const q = src.live[Math.random() * src.live.length | 0]; q.hp -= n * p.d.reflect; q.hit = 1; if (q.hp <= 0) breakPart(F, src, q); }
  p.hp -= n; p.hit = 1; if (src && src !== b) src.dealt += n; if (p.hp <= 0) breakPart(F, b, p, src); return n;
}
function breakPart(F, b, p, src) {
  if (p.dead) return; const [x, z] = wpos(b, p); p.dead = true; p.hp = 0; b.lost.push(p.id); E(F, 'break', { b, p, x, z, y: b.y, vx: b.vx, vz: b.vz });
  if (p.d.cat === 'core') { b.live = live(b); return ko(F, b, 'core'); }
  if (p.d.cat === 'power') { const R = p.id === 'reactor' || p.id === 'fusion' ? 2.6 : 1.5, D = p.id === 'reactor' || p.id === 'fusion' ? 45 : 14; E(F, 'boom', { x, z, y: b.y + .5, r: R }); for (const o of F.bots) if (!o.out) for (const q of o.live.slice()) { if (q.dead) continue; const [u, v] = wpos(o, q), d = Math.hypot(u - x, v - z); if (d < R) hurt(F, o, q, D * (1 - d / R * .6), null, 'boom'); } }
  // anything no longer joined to the core falls off whole
  const at = {}; for (const q of b.parts) if (!q.dead) at[q.gi] = q; const core = b.parts.find(q => !q.dead && q.d.cat === 'core'); if (core) { const seen = new Set([core.gi]), st = [core.gi]; while (st.length) { const i = st.pop(), gx = i % 7, gy = i / 7 | 0; for (const [u, v] of HUBS) { const nx = gx + u, ny = gy + v, j = ny * 7 + nx; if (nx < 0 || ny < 0 || nx > 6 || ny > 6 || !at[j] || seen.has(j)) continue; seen.add(j); st.push(j); } } for (const q of b.parts) if (!q.dead && !seen.has(q.gi)) { const [u, v] = wpos(b, q); q.dead = true; b.lost.push(q.id); E(F, 'break', { b, p: q, x: u, z: v, y: b.y, vx: b.vx, vz: b.vz, whole: true }); } }
  recompute(b);
}
function ko(F, b, why) { if (b.out) return; b.out = true; b.why = why; E(F, 'ko', { b, why, x: b.x, z: b.z }); if (F.rumble && b.side === 1) return; const sides = new Set(F.bots.filter(q => !q.out).map(q => q.side)); if (sides.size < 2 && !F.rumble) F.over = { win: sides.size ? [...sides][0] : -1, why }; else if (F.rumble && !F.bots.some(q => !q.out && q.side === 0)) F.over = { win: 1, why }; }
function push(b, x, z, ix, iz) { const rx = x - b.x, rz = z - b.z; b.vx += ix / b.m; b.vz += iz / b.m; b.w = clamp(b.w + (rx * iz - rz * ix) / b.I, -9, 9); }
function launch(F, b, v, dx, dz, src) { v *= clamp(1.25 - b.m / 220, .55, 1.1) * (1 - b.stab); b.vy = Math.max(b.vy, v); b.y = Math.max(b.y, .02); b.vx += dx; b.vz += dz; b.tumV = TAU / (2 * v / GRAV) * (Math.random() < .5 ? 1 : -1) * (v > 7 ? 1 : 0); b.air = src || b; }

/* ---------- weapons ---------- */
function reachable(F, b, p, ex, rad) { const [x, z] = wpos(b, p, ex); let best = null, bd = rad + PRAD; for (const o of F.bots) { if (o.side === b.side || o.out || o.y > 1.3 || Math.hypot(o.x - x, o.z - z) > o.R + rad + .6) continue; for (const q of o.live) { const [u, v] = wpos(o, q), d = Math.hypot(u - x, v - z); if (d < bd) { bd = d; best = { o, q, x: (u + x) / 2, z: (v + z) / 2, u, v }; } } } return best; }
function aimed(F, b, p, range, cone) { const [x, z] = wpos(b, p, .5), h = face(b, p); for (const o of F.bots) { if (o.side === b.side || o.out) continue; const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz); if (d < range + o.R * .6 && Math.abs(wrap(Math.atan2(dz, dx) - h)) < cone + Math.atan2(o.R * .55, d)) return o; } return null; }
function weapons(F, b, dt) {
  const pw = .35 + .65 * b.pow, busy = b.stun > 0 || b.y > .4; for (const p of b.live.slice()) {
    if (p.dead) continue; const d = p.d, m = dmgMul(p.L); p.act = Math.max(0, p.act - dt); if (p.anim > 0) p.anim = Math.max(0, p.anim - dt * 3.2); if (p.cd > 0) p.cd -= dt * pw; const want = b.fire || b.assist;
    if (d.wk === 'contact') { const h = reachable(F, b, p, .62, .32); if (h) { p.act = .12; hurt(F, h.o, h.q, d.dps * m * dt * pw, b, d.pierce ? 'drill' : 'saw'); if (Math.random() < dt * 26) E(F, 'spark', { x: h.x, z: h.z, y: .55 + h.o.y, k: p.id }); const a = face(b, p) + 1.57; push(h.o, h.x, h.z, Math.cos(a) * dt * 60, Math.sin(a) * dt * 60); } }
    else if (busy) continue;
    else if (d.wk === 'hammer' && p.cd <= 0 && (b.fire || ((b.auto || b.assist) && reachable(F, b, p, 1.2, .5)))) { p.cd = d.cd; p.anim = 1; p.slam = .13; E(F, 'swing', { b, p }); }
    else if (d.wk === 'flip' && p.cd <= 0 && (b.fire || ((b.auto || b.assist) && reachable(F, b, p, .95, .35)))) {
      p.cd = d.cd; p.anim = 1; const h = reachable(F, b, p, 1, .6); E(F, 'flip', { b, p, hit: !!h, x: h ? h.x : wpos(b, p, 1)[0], z: h ? h.z : wpos(b, p, 1)[1] }); if (h) { const a = face(b, p); hurt(F, h.o, h.q, d.dmg * m, b, 'flip'); launch(F, h.o, 11.5, Math.cos(a) * 5.5, Math.sin(a) * 5.5, b); h.o.w += (Math.random() - .5) * 8; }
    } else if (d.wk === 'flame') { const on = want && (b.fire || aimed(F, b, p, d.range / 16, d.cone * .7)); if (on) { p.act = .1; const [x, z] = wpos(b, p, .5), h = face(b, p), R = d.range / 16; if (Math.random() < dt * 40) E(F, 'flame', { x, z, a: h + (Math.random() - .5) * d.cone, r: R }); for (const o of F.bots) if (o.side !== b.side && !o.out) for (const q of o.live.slice()) { if (q.dead) continue; const [u, v] = wpos(o, q), l = Math.hypot(u - x, v - z); if (l < R + .4 && Math.abs(wrap(Math.atan2(v - z, u - x) - h)) < d.cone) { q.burn = Math.max(q.burn, 1.5); q.bsrc = b; hurt(F, o, q, d.dps * m * dt * pw * .42, b, 'fire'); } } } }
    else if (d.wk === 'cannon' && p.cd <= 0 && (b.fire || ((b.auto || b.assist) && aimed(F, b, p, d.range / 16, .03)))) { p.cd = d.cd; p.anim = 1; const [x, z] = wpos(b, p, .7), h = face(b, p) + (Math.random() - .5) * .04, v = d.spd / 16; F.shots.push({ x, z, vx: Math.cos(h) * v, vz: Math.sin(h) * v, dmg: d.dmg * m, b, rail: d.rail, hits: d.rail ? 2 : 1, seen: new Set(), t: 0 }); push(b, x, z, -Math.cos(h) * (d.rail ? 130 : 70), -Math.sin(h) * (d.rail ? 130 : 70)); E(F, 'shot', { x, z, a: h, rail: d.rail }); }
    if (p.slam > 0) { p.slam -= dt; if (p.slam <= 0) { const h = reachable(F, b, p, 1.15, .75), [x, z] = wpos(b, p, 1.15); E(F, 'slam', { x, z, hit: !!h }); if (h) { for (const q of h.o.live.slice()) { if (q.dead) continue; const [u, v] = wpos(h.o, q), l = Math.hypot(u - h.u, v - h.v); if (q === h.q) hurt(F, h.o, q, d.dmg * m, b, 'hammer'); else if (l < 1.3) hurt(F, h.o, q, d.dmg * m * .35, b, 'hammer'); } h.o.stun = Math.max(h.o.stun, .15); h.o.vx *= .5; h.o.vz *= .5; } } }
    if (d.gk === 'shield' && p.cd <= 0) { if (F.bots.some(o => o.side !== b.side && !o.out && Math.hypot(o.x - b.x, o.z - b.z) < b.R + o.R + 1.5)) { p.cd = d.cd; b.shield = d.absorb * m; b.shT = d.dur; E(F, 'shield', { b }); } }
    if (d.gk === 'repair') { let q = null; for (const o of b.live) if (o.hp < o.max && Math.hypot(o.f - p.f, o.r - p.r) <= d.rad && (!q || o.hp / o.max < q.hp / q.max)) q = o; if (q) { q.hp = Math.min(q.max, q.hp + d.heal * m * dt * pw); p.act = .2; if (Math.random() < dt * 4) { const [x, z] = wpos(b, q); E(F, 'weld', { x, z, y: b.y + .8 }); } } }
  }
  if (b.shield > 0) { b.shT -= dt; if (b.shT <= 0) { b.shield = 0; E(F, 'shieldoff', { b }); } }
  const J = b.live.find(p => p.d.gk === 'jets' && p.cd <= 0); if (J && b.wantJump && b.y <= 0 && b.stun <= 0) { J.cd = J.d.cd; b.vy = 9.5; b.y = .02; b.vx += Math.cos(b.a) * 4; b.vz += Math.sin(b.a) * 4; b.tumV = 0; b.air = b; E(F, 'jump', { b, x: b.x, z: b.z }); }
}

/* ---------- driving ---------- */
function drive(F, b, dt) {
  b.boostCd = Math.max(0, b.boostCd - dt); b.boost = Math.max(0, b.boost - dt); if (b.wantBoost && b.boostCd <= 0 && b.moves && b.y <= 0) { b.boostCd = 4.5; b.boost = .55; E(F, 'boost', { b }); } b.wantBoost = false;
  if (b.y > 0 || b.vy > 0) { b.y += b.vy * dt; b.vy -= GRAV * dt; b.tum += b.tumV * dt; if (b.y <= 0) { const v = -b.vy; b.y = 0; b.vy = 0; b.tum = 0; b.tumV = 0; E(F, 'land', { b, x: b.x, z: b.z, v }); if (b.air !== b && v > 5) { b.stun = .45; for (let i = 0; i < 3; i++) { const q = b.live[Math.random() * b.live.length | 0]; if (q && !q.dead) hurt(F, b, q, v * 1.5, b.air, 'fall'); } } b.air = null; } }
  else {
    const c = Math.cos(b.a), s = Math.sin(b.a), on = b.stun > 0 ? 0 : 1, g = b.grip; let vf = b.vx * c + b.vz * s, vl = -b.vx * s + b.vz * c; const tg = b.th * b.spd * (b.boost > 0 ? 1.75 : 1) * on, ac = (b.moves ? b.spd * 2.6 * g * (b.boost > 0 ? 3 : 1) + 1.5 : 3) * dt; vf += clamp(tg - vf, -ac, ac); vl *= Math.exp(-(b.moves ? 5.5 * g : 1.6) * dt);
    b.vx = vf * c - vl * s; b.vz = vf * s + vl * c; b.w += ((b.st * b.turn + b.bias * b.th * Math.sign(vf || 1)) * on - b.w) * Math.min(1, (b.moves ? 9 : 2) * dt); if (b.stun > 0) b.stun -= dt;
  }
  b.x += b.vx * dt; b.z += b.vz * dt; b.a = wrap(b.a + b.w * dt);
}
function walls(F, b) {
  for (const [nx, nz, D] of WALLS) { if (b.x * nx + b.z * nz + b.R < D) continue; let deep = 0, hx = 0, hz = 0; for (const p of b.live) { const [x, z] = wpos(b, p), o = x * nx + z * nz + PRAD - D; if (o > deep) { deep = o; hx = x; hz = z; b._wp = p; } } if (!deep) continue; b.x -= nx * deep; b.z -= nz * deep; const rx = hx - b.x, rz = hz - b.z, vn = (b.vx - b.w * rz) * nx + (b.vz + b.w * rx) * nz; if (vn > 0) { const rn = rx * nz - rz * nx, j = -vn * 1.35 / (1 / b.m + rn * rn / b.I); push(b, hx, hz, nx * j, nz * j); if (vn > 5) { E(F, 'bump', { x: hx, z: hz, v: vn }); if (vn > 8) hurt(F, b, b._wp, (vn - 6) * 2, null, 'wall'); } } }
}
function collide(F, a, b) {
  if (Math.abs(a.y - b.y) > 1.1 || Math.hypot(a.x - b.x, a.z - b.z) > a.R + b.R) return; const pa = a.live.map(p => wpos(a, p)), pb = b.live.map(p => wpos(b, p)); let hits = [];
  for (let i = 0; i < pa.length; i++) for (let j = 0; j < pb.length; j++) { const dx = pb[j][0] - pa[i][0], dz = pb[j][1] - pa[i][1], d2 = dx * dx + dz * dz; if (d2 < 4 * PRAD * PRAD) hits.push([2 * PRAD - Math.sqrt(d2), i, j, dx, dz]); }
  if (!hits.length) return; hits.sort((p, q) => q[0] - p[0]); hits = hits.slice(0, 3); a.ai.touch = b.ai.touch = F.t; const im = 1 / a.m + 1 / b.m;
  for (const [pen, i, j, dx, dz] of hits) {
    const d = Math.hypot(dx, dz) || .01, nx = dx / d, nz = dz / d, x = (pa[i][0] + pb[j][0]) / 2, z = (pa[i][1] + pb[j][1]) / 2, c = pen * .45 / im / hits.length; a.x -= nx * c / a.m; a.z -= nz * c / a.m; b.x += nx * c / b.m; b.z += nz * c / b.m;
    const ax = x - a.x, az = z - a.z, bx = x - b.x, bz = z - b.z, vn = ((a.vx - a.w * az) - (b.vx - b.w * bz)) * nx + ((a.vz + a.w * ax) - (b.vz + b.w * bx)) * nz; if (vn <= 0) continue; const ra = ax * nz - az * nx, rb = bx * nz - bz * nx, J = vn * 1.25 / (im + ra * ra / a.I + rb * rb / b.I) / hits.length * 1.4; push(a, x, z, -nx * J, -nz * J); push(b, x, z, nx * J, nz * J);
    if (vn > 2.5 && F.t - (a._ram || -1) > .12) { a._ram = F.t; const p = a.live[i], q = b.live[j], spike = (me, mp, sx, sz) => mp && !mp.dead && mp.d.wk === 'ram' && Math.cos(face(me, mp)) * sx + Math.sin(face(me, mp)) * sz > .5 ? mp.d.ram * 16 * vn * dmgMul(mp.L) : 0, da = spike(a, p, nx, nz), db = spike(b, q, -nx, -nz), base = (vn - 2) * .9; E(F, 'clash', { x, z, v: vn, k: da || db ? 'spike' : '' }); if (q && !q.dead) hurt(F, b, q, base * clamp(a.m / b.m, .5, 1.6) + da, a, 'ram'); if (p && !p.dead) hurt(F, a, p, base * clamp(b.m / a.m, .5, 1.6) + db, b, 'ram'); return; }
  }
}
function hazards(F, dt) {
  if (!F.pitsOpen && F.t > 18 && F.hz.some(h => h.k === 'pit')) { F.pitsOpen = true; E(F, 'pits', {}); }
  for (const h of F.hz) {
    h.t += dt; if (h.k === 'saw') { const c = h.t % 6; h.on = c > 3.4 ? 1 : 0; h.warn = c > 2.6 && c <= 3.4; } if (h.k === 'vent') { const c = h.t % 5; h.on = c > 3.2 ? 1 : 0; h.warn = c > 2.3 && c <= 3.2; if (h.on && Math.random() < dt * 30) E(F, 'vent', { x: h.x, z: h.z }); } if (h.k === 'pit') h.on = F.pitsOpen ? 1 : 0; if (h.k === 'spin') h.a += dt * 1.5;
    h.up += ((h.on ? 1 : 0) - h.up) * Math.min(1, dt * 9); if (h.k === 'slam') { h.cd = Math.max(0, (h.cd || 0) - dt); if (h.arm > 0) { h.arm -= dt; if (h.arm <= 0) { h.cd = 3.5; h.fall = 1; E(F, 'slam', { x: h.x, z: h.z, big: 1 }); for (const b of F.bots) if (!b.out && b.y < 1.5) for (const p of b.live.slice()) { if (p.dead) continue; const [x, z] = wpos(b, p); if (Math.hypot(x - h.x, z - h.z) < h.r) hurt(F, b, p, 40, null, 'hammer'); } } } if (h.fall > 0) h.fall = Math.max(0, h.fall - dt * .8); }
    for (const b of F.bots) {
      if (b.out || b.y > .6) continue; const dx = b.x - h.x, dz = b.z - h.z, D = Math.hypot(dx, dz); if (D > h.r + b.R) continue;
      if (h.k === 'pit') { if (h.on && D < h.r * .8) { b.fell = h; ko(F, b, 'pit'); } else if (h.on && D < h.r * 1.25) { b.vx -= dx / D * dt * 9; b.vz -= dz / D * dt * 9; } continue; }
      if (h.k === 'slam') { if (!(h.arm > 0) && h.cd <= 0 && D < h.r + b.R * .5) { h.arm = .75; E(F, 'arm', { x: h.x, z: h.z }); } continue; } if (!h.on) continue;
      if (h.k === 'spin') { for (const s of [0, Math.PI]) { const cx = Math.cos(h.a + s), cz = Math.sin(h.a + s); for (const p of b.live) { const [x, z] = wpos(b, p), u = (x - h.x) * cx + (z - h.z) * cz, v = -(x - h.x) * cz + (z - h.z) * cx; if (u > 0 && u < h.r && Math.abs(v) < .85 && F.t - (b._spin || -1) > .35) { b._spin = F.t; push(b, x, z, -cz * 9 * b.m, cx * 9 * b.m); hurt(F, b, p, 14, null, 'ram'); E(F, 'clash', { x, z, v: 9 }); break; } } } continue; }
      let any = 0; for (const p of b.live.slice()) { if (p.dead) continue; const [x, z] = wpos(b, p); if (Math.hypot(x - h.x, z - h.z) < h.r + .3) { any = 1; if (h.k === 'saw') { hurt(F, b, p, 42 * dt, null, 'saw'); if (Math.random() < dt * 14) E(F, 'spark', { x, z, y: .4, k: 'saw' }); } else { p.burn = Math.max(p.burn, 1.2); hurt(F, b, p, 20 * dt, null, 'fire'); } } } if (any && h.k === 'saw') push(b, b.x, b.z, dx / (D || 1) * b.m * 14 * dt, dz / (D || 1) * b.m * 14 * dt);
    }
  }
}

/* ---------- the autopilot ---------- */
function think(F, b, dt) {
  const A = b.ai; let e = null, ed = 1e9; for (const o of F.bots) if (o.side !== b.side && !o.out) { const d = Math.hypot(o.x - b.x, o.z - b.z); if (d < ed) { ed = d; e = o; } } if (!e) { b.th = 0; b.st = 0; return; }
  const k = b.skill, gap = ed - b.R - e.R; A.mt -= dt; let tx = e.x + e.vx * .25 * k, tz = e.z + e.vz * .25 * k, wa = b.wa, keep = false; const touching = F.t - A.touch < .15; A.push = touching ? (A.push || 0) + dt : Math.max(0, (A.push || 0) - dt * .5);
  if (A.mode === 'go') { if (b.ranged && gap < 5 && k > .4) keep = true; else if (A.push > (b.style === 'aggr' ? 3.2 : 1.9) - k * .5) { A.mode = 'back'; A.mt = .5 + .5 * Math.random(); A.push = 0; A.side = -A.side; } }
  else if (A.mt <= 0) { A.mode = 'go'; }
  if (b.style === 'flank' && A.mode === 'go' && gap > 1 && !b.ranged) { const w = e.a + Math.PI + A.side * 1.1; tx += Math.cos(w) * (e.R + 1); tz += Math.sin(w) * (e.R + 1); }
  let h = Math.atan2(tz - b.z, tx - b.x); const near = gap < 2.5 || b.ranged; let want = near ? h - wa : h, back = false; if (wa && !near && Math.abs(wa - Math.PI) < .1) { want = h - wa; } if (A.mode === 'back' || keep) back = true;
  // stay out of hazards that are live
  let ax = 0, az = 0; for (const z of F.hz) { const bad = z.k === 'pit' ? F.t > 16 : z.k === 'slam' ? k > .3 : z.on || z.warn; if (!bad || (z.k !== 'pit' && Math.random() > k * 1.4)) continue; const px = b.x + b.vx * .45 - z.x, pz = b.z + b.vz * .45 - z.z, d = Math.hypot(px, pz) || .1, lim = z.r + (z.k === 'pit' ? 2.2 + k * 1.6 : b.R * .6 + .4); if (d < lim) { const f = (lim - d) / lim * (z.k === 'pit' ? 5 : 1.7); ax += px / d * f; az += pz / d * f; } }
  let dirx = Math.cos(want), dirz = Math.sin(want), avoid = Math.hypot(ax, az); let th;
  if (avoid > .25) { const mx = Math.cos(h) * (back ? -1 : 1) + ax * 2, mz = Math.sin(h) * (back ? -1 : 1) + az * 2, m = Math.atan2(mz, mx), df = wrap(m - b.a); const rev = Math.abs(df) > 1.9; b.st = clamp(wrap(df + (rev ? Math.PI : 0)) * 3, -1, 1); th = rev ? -1 : Math.cos(df) > .2 ? 1 : .1; }
  else { const err = wrap(Math.atan2(dirz, dirx) - b.a); b.st = clamp(err * (2 + k * 2) + (1 - k) * .5 * Math.sin(F.t * 1.7 + b.id * 2), -1, 1); th = Math.cos(err) > (gap < 2 ? .75 : .25) ? 1 : .12; if (near && wa) th = Math.abs(wa - Math.PI) < .1 ? -Math.max(0, Math.cos(err)) : Math.sin(F.t * 3) * .5; else if (wa && Math.abs(wa - Math.PI) < .1) th = -th; if (back) th = near && Math.abs(wa - Math.PI) < .1 ? .9 : -.9; if (b.ranged && !keep && gap < 9 && gap > 4) th *= .15; }
  // unstick
  const sp = Math.hypot(b.vx, b.vz); A.slow = sp < .7 && Math.abs(th) > .5 && !touching ? A.slow + dt : 0; if (A.slow > .7) { A.mode = A.mode === 'back' ? 'go' : 'back'; A.mt = .8; A.slow = 0; b.st = A.side; }
  A.t -= dt; b.th += (th - b.th) * Math.min(1, dt * (4 + k * 10)); if (A.t <= 0) { A.t = .3; const err = Math.abs(wrap(h - wa - b.a)); if (!back && gap > 1.5 && gap < 9 && err < .35 && avoid < .1 && Math.random() < k * .6) b.wantBoost = true; b.wantJump = Math.random() < k * .5 && (F.hz.some(z => z.on && z.k !== 'spin' && Math.hypot(b.x + b.vx * .3 - z.x, b.z + b.vz * .3 - z.z) < z.r + .5) || (gap > 2 && gap < 4 && Math.random() < .15)); } else b.wantJump = false;
}

/* ---------- one tick ---------- */
function stepFight(F, dt) {
  F.acc += Math.min(dt, .1); while (F.acc >= STEP) { F.acc -= STEP; tick(F, STEP); }
}
function tick(F, dt) {
  F.t += dt; if (F.over) { F.endT += dt; } for (const b of F.bots) { if (b.out) { if (b.fell) { b.y -= dt * 9; b.x += (b.fell.x - b.x) * dt * 4; b.z += (b.fell.z - b.z) * dt * 4; b.a += dt * 2; } else { b.vx *= .96; b.vz *= .96; b.w *= .95; b.x += b.vx * dt; b.z += b.vz * dt; b.a += b.w * dt; walls(F, b); } continue; } if (b.auto && !F.over) think(F, b, dt); if (F.over) { b.th *= .9; b.st *= .9; b.fire = false; } drive(F, b, dt); }
  for (let i = 0; i < F.bots.length; i++) for (let j = i + 1; j < F.bots.length; j++) if (!F.bots[i].out && !F.bots[j].out) collide(F, F.bots[i], F.bots[j]);
  for (const b of F.bots) if (!b.out) { walls(F, b); if (!F.over) weapons(F, b, dt); for (const p of b.live.slice()) { p.hit = Math.max(0, p.hit - dt * 5); if (p.burn > 0 && !p.dead) { p.burn -= dt; hurt(F, b, p, 7 * dt, p.bsrc && !p.bsrc.out ? p.bsrc : null, 'burn'); if (Math.random() < dt * 5) { const [x, z] = wpos(b, p); E(F, 'burn', { x, z, y: b.y + .7 }); } } }
    if (!b.out && !F.over && F.t > 1) { if (!b.moves || (!b.armed && Math.hypot(b.vx, b.vz) < .3 && !b.moves)) { b.count += dt; if (Math.floor(b.count) !== Math.floor(b.count - dt) && b.count < 6) E(F, 'count', { b, n: 6 - Math.floor(b.count) }); if (b.count > 6) ko(F, b, 'stuck'); } else b.count = 0; } }
  hazards(F, dt);
  for (let i = F.shots.length - 1; i >= 0; i--) { const s = F.shots[i], n = s.rail ? 4 : 2; s.t += dt; let gone = s.t > 1.6; for (let k = 0; k < n && !gone; k++) { s.x += s.vx * dt / n; s.z += s.vz * dt / n; if (WALLS.some(([a, c, D]) => s.x * a + s.z * c > D)) { E(F, 'spark', { x: s.x, z: s.z, y: .6 }); gone = true; break; } for (const o of F.bots) { if (o.side === s.b.side || o.out || o.y > 1 || Math.hypot(o.x - s.x, o.z - s.z) > o.R + .3) continue; for (const q of o.live) { if (s.seen.has(q)) continue; const [u, v] = wpos(o, q); if (Math.hypot(u - s.x, v - s.z) < PRAD + .12) { s.seen.add(q); E(F, 'boom', { x: s.x, z: s.z, y: .6, r: .7, small: 1 }); push(o, s.x, s.z, s.vx * (s.rail ? 1.6 : 3), s.vz * (s.rail ? 1.6 : 3)); hurt(F, o, q, s.dmg, s.b, 'shot'); if (--s.hits <= 0) gone = true; break; } } if (gone) break; } } if (gone) F.shots.splice(i, 1); }
  if (!F.over && !F.rumble && F.t >= F.max) { const sc = b => hpFrac(b) + (b.core ? b.core.hp / b.core.max * .5 : 0), s = [0, 1].map(k => Math.max(0, ...F.bots.filter(b => b.side === k && !b.out).map(sc))); F.over = { win: Math.abs(s[0] - s[1]) < .02 ? -1 : s[0] > s[1] ? 0 : 1, why: 'time' }; E(F, 'time', {}); }
}
const hpFrac = b => b.out ? 0 : b.live.reduce((s, p) => s + p.hp, 0) / b.full;
