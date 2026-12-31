'use strict';
/* Circuit Siege: the rules. No drawing in here, so it can run in Node. The view reads G and drains G.ev. */
if (typeof require !== 'undefined' && typeof GW === 'undefined') Object.assign(globalThis, require('./data.js'));
const DT = 1 / 60;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
function rng32(a) { a >>>= 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------- board ---------- */
const FREE = 0, TRACK = 1, CORE = 2, CHIP = 3;
function buildBoard(i) {
  const def = MAPS[i], grid = new Uint8Array(GW * GH), segs = {};
  const inB = (x, y) => x >= 0 && y >= 0 && x < GW && y < GH;
  let core = null;
  for (const id in def.segs) {
    const s = def.segs[id], P = s.p, parts = []; let len = 0;
    for (let k = 0; k < P.length - 1; k++) {
      const [ax, ay] = P[k], [bx, by] = P[k + 1], L = Math.abs(bx - ax) + Math.abs(by - ay), dx = Math.sign(bx - ax), dy = Math.sign(by - ay);
      parts.push({ x: ax + .5, y: ay + .5, dx, dy, len: L, at: len }); len += L;
      for (let q = 0; q <= L; q++) if (inB(ax + dx * q, ay + dy * q)) grid[(ay + dy * q) * GW + ax + dx * q] = TRACK;
    }
    segs[id] = { id, parts, len, next: s.next, rem: 1e9, p: P };
    if (s.next === 'core') core = { cx: P[P.length - 1][0], cy: P[P.length - 1][1] };
  }
  const relays = {};
  for (const id in def.relays) { const r = def.relays[id]; relays[id] = { id, x: r.at[0] + .5, y: r.at[1] + .5, cx: r.at[0], cy: r.at[1], out: r.out, loop: !!r.loop, state: 0, cd: 0, max: 1, open: 0 }; }
  // shortest distance from the start of each segment to the core
  for (let n = 0; n < 20; n++) for (const id in segs) { const s = segs[id]; const after = s.next === 'core' ? 0 : relays[s.next] ? Math.min(...relays[s.next].out.map(o => segs[o].rem)) : segs[s.next].rem; s.rem = Math.min(s.rem, s.len + after); }
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if (inB(core.cx + x, core.cy + y)) grid[(core.cy + y) * GW + core.cx + x] = CORE;
  // chips block some far cells, gold pads boost a few near ones
  const rnd = rng32(i * 7919 + 101), near = (x, y, r) => { for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (inB(x + a, y + b) && grid[(y + b) * GW + x + a] === TRACK) return true; return false; };
  const chips = [], pads = [];
  for (let n = 0; n < 60 && chips.length < 5; n++) {
    const w = rnd() < .5 ? 2 : 1, h = w === 2 && rnd() < .5 ? 2 : 1, x = Math.floor(rnd() * (GW - w + 1)), y = Math.floor(rnd() * (GH - h + 1)); let ok = true;
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) if (grid[(y + b) * GW + x + a] !== FREE || near(x + a, y + b, 1)) ok = false;
    if (ok) { for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) grid[(y + b) * GW + x + a] = CHIP; chips.push({ x, y, w, h }); }
  }
  for (let n = 0; n < 200 && pads.length < 5; n++) {
    const x = Math.floor(rnd() * GW), y = Math.floor(rnd() * GH);
    if (grid[y * GW + x] === FREE && near(x, y, 1) && !pads.some(p => Math.abs(p.x - x) + Math.abs(p.y - y) < 4)) pads.push({ x, y });
  }
  return { i, def, grid, segs, relays, core: { cx: core.cx, cy: core.cy, x: core.cx + .5, y: core.cy + .5 }, chips, pads };
}
function place(e) {
  const P = e.seg.parts; let p = P[0];
  for (let k = P.length - 1; k > 0; k--) if (e.d >= P[k].at) { p = P[k]; break; }
  const t = e.d - p.at; e.x = p.x + p.dx * t; e.y = p.y + p.dy * t; e.dx = p.dx; e.dy = p.dy;
}

/* ---------- waves ---------- */
function hpMul(w, diff) { let m = 1 + .11 * (w - 1) + .027 * (w - 1) * (w - 1); if (w > WAVES) m *= Math.pow(1.09, w - WAVES); return m * (diff === 'hard' ? 1.4 : 1); }
function genWave(map, w, diff) {
  const r = rng32(map * 100003 + w * 977 + (diff === 'hard' ? 5e5 : 0)), groups = [];
  let budget = 7 + w * 2.6 + w * w * .06; if (w > WAVES) budget = 83 + (w - WAVES) * 4; if (diff === 'hard') budget *= 1.12;
  const avail = Object.keys(FOES).filter(k => FOES[k].from && FOES[k].from <= w), fresh = avail.find(k => FOES[k].from === w), picks = [];
  const boss = w % 10 === 0 ? ['boss1', 'boss2', 'boss3'][(w / 10 - 1) % 3] : null; if (boss) budget *= .5;
  if (fresh) picks.push([fresh, .55]);
  const want = Math.min(avail.length, 1 + (w > 2 ? 1 : 0) + (w > 8 && r() < .7 ? 1 : 0) + (w > 14 && r() < .6 ? 1 : 0));
  while (picks.length < want) { const k = avail[Math.floor(Math.pow(r(), .75) * avail.length)]; if (!picks.some(p => p[0] === k)) picks.push([k, 0]); }
  const free = picks.filter(p => !p[1]), left = 1 - picks.reduce((a, p) => a + p[1], 0); free.forEach(p => { p[1] = left / free.length; });
  if (!free.length) picks[0][1] = 1;
  for (const [k, s] of picks) groups.push({ k, n: Math.max(k === 'swarm' ? 10 : 1, Math.round(budget * s / FOES[k].cost)), gap: FOES[k].gap * (1 - Math.min(.5, w * .02)) });
  if (boss) groups.push({ k: boss, n: 1, gap: 1 });
  return groups;
}

/* ---------- state ---------- */
let G = null;
function newGame(map, diff, tech = {}) {
  const board = buildBoard(map), hp = (diff === 'hard' ? 15 : 20) + 3 * (tech.core || 0);
  G = { map, board, diff, tech, endless: diff === 'endless', wave: 0, credits: 260 + 40 * (tech.seed || 0), hp, maxHp: hp, towers: [], at: new Array(GW * GH).fill(null), foes: [], shots: [], shells: [], queue: [],
    t: 0, calm: 0, phase: 'build', over: null, surge: tech.surge ? 100 : 0, patches: {}, offer: null, offered: {}, ev: [], id: 1, stats: { kills: 0, leaks: 0, earned: 0, built: 0, early: 0, dmg: {} }, rnd: rng32((Date.now ? Date.now() : 1) ^ 0x55aa) };
  return G;
}
const has = p => !!G.patches[p];
function ev(t, o) { if (G.ev.length < 400) { o = o || {}; o.t = t; G.ev.push(o); } }

/* ---------- towers ---------- */
function statsOf(t) { return t.lv < 4 ? TOWERS[t.k].lv[t.lv - 1] : TOWERS[t.k].spec[t.sp]; }
function canBuild(x, y) { return x >= 0 && y >= 0 && x < GW && y < GH && G.board.grid[y * GW + x] === FREE && !G.at[y * GW + x]; }
function build(k, x, y) {
  const c = TOWERS[k].cost; if (!canBuild(x, y) || G.credits < c) return null; G.credits -= c;
  const t = { id: G.id++, k, cx: x, cy: y, x: x + .5, y: y + .5, lv: 1, sp: -1, mode: 'first', cd: .2, ang: 0, spent: c, kills: 0, dmg: 0, oc: 0, hot: 0, ocCd: 0, off: 0, ramp: 0, lock: [], acc: 0, link: {}, pad: G.board.pads.some(p => p.x === x && p.y === y), wave: G.wave, phase: G.phase };
  G.towers.push(t); G.at[y * GW + x] = t; G.stats.built++; relink(); ev('build', { x: t.x, y: t.y, k }); return t;
}
function upCost(t, sp) {
  if (t.lv >= 4) return null; const T = TOWERS[t.k], m = 1 - .06 * (G.tech.cheap || 0);
  return Math.round(t.lv < 3 ? T.lv[t.lv].cost * m : T.spec[sp || 0].cost * m * (G.tech.spec ? .8 : 1));
}
function upgrade(t, sp) {
  const c = upCost(t, sp); if (c == null || G.credits < c || (t.lv === 3 && sp == null)) return false;
  G.credits -= c; t.spent += c; t.lv++; if (t.lv === 4) t.sp = sp; relink(); ev('up', { x: t.x, y: t.y, k: t.k, lv: t.lv }); return true;
}
function sellValue(t) { return t.phase === 'build' && G.phase === 'build' && t.wave === G.wave ? t.spent : Math.floor(t.spent * .75); }
function sell(t) { G.credits += sellValue(t); G.towers.splice(G.towers.indexOf(t), 1); G.at[t.cy * GW + t.cx] = null; relink(); ev('sell', { x: t.x, y: t.y }); }
function relink() {
  for (const t of G.towers) {
    t.link = {}; t.pals = [];
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = t.cx + a, y = t.cy + b; if (x < 0 || y < 0 || x >= GW || y >= GH) continue; const o = G.at[y * GW + x]; if (!o || o.k === t.k) continue;
      const pw = [1, 1.3, 1.6, 2.1][o.lv - 1] * (has('strong') ? 1.6 : 1), L = LINKS[o.k]; t.link[L] = Math.max(t.link[L] || 0, pw); t.pals.push(o);
    }
    const s = statsOf(t);
    t.range = (s.range || 0) + (s.range ? (t.link.range || 0) * .6 + (has('reach') ? .4 : 0) + (t.pad ? .4 : 0) : 0);
    t.mul = (1 + .18 * (t.link.dmg || 0)) * (has('volt') ? 1.15 : 1) * (1 + .05 * (G.tech.dmg || 0)) * (t.pad ? 1.25 : 1);
    t.spd = 1 + .15 * (t.link.rate || 0);
  }
}
function overclock(t) {
  if (t.ocCd > 0 || t.k === 'miner') return false; t.oc = 5 + (G.tech.clock ? 2 : 0); t.ocCd = 22; ev('oc', { x: t.x, y: t.y }); return true;
}
function flip(r) {
  if (r.cd > 0) return false; const f = (has('loop') ? .5 : 1) * (G.tech.relay ? .7 : 1);
  if (r.loop) { r.state = 1; r.open = 4.5; r.cd = r.max = 34 * f; } else { r.state ^= 1; r.cd = r.max = 5 * f; }
  ev('flip', { x: r.x, y: r.y, loop: r.loop }); return true;
}
function surge(x, y) {
  if (G.surge < 100) return false; G.surge = 0; ev('surge', { x, y }); const d = (70 + G.wave * G.wave * 2.2 + G.wave * 14) * (has('surge') ? 2 : 1);
  for (const e of G.foes.slice()) if (Math.hypot(e.x - x, e.y - y) < 2.1) { e.seen = 3; e.stun = Math.max(e.stun, e.F.boss ? .6 : 1.8); hurt(e, d, null, 'surge'); } return true;
}

/* ---------- viruses ---------- */
function spawn(k, seg, d, w) {
  const F = FOES[k], m = hpMul(w, G.diff) * (G.board.def.tough || 1), e = { id: G.id++, k, F, seg: G.board.segs[seg], d, w, hp: F.hp * m, max: F.hp * m, sh: (F.shield || 0) * m, shMax: (F.shield || 0) * m, shT: 0, slow: 0, slowT: 0, burn: 0, burnT: 0, burnBy: null, stun: 0, frz: 0, brit: 0, seen: 0, loops: 0, hit: 0, ab: 3.5, abN: 0, rush: 0, x: 0, y: 0, dx: 1, dy: 0, dead: false, sp: F.speed * (G.diff === 'hard' ? 1.08 : 1) * (1 + Math.min(.25, w * .008)), off: ((G.id * 37) % 9 - 4) * .028 };
  place(e); G.foes.push(e); return e;
}
function visible(e) { return !e.F.stealth || e.seen > 0; }
function left(e) { return e.seg.rem - e.d; }
function hurt(e, n, t, kind) {
  if (e.dead || n <= 0) return 0;
  if (e.F.armor && kind === 'pulse' && !(t && statsOf(t).pierce)) n *= .35;
  if (t) n *= t.mul; if (e.brit > 0) n *= 1.35; if (has('cold') && e.slowT > 0) n *= 1.15; if (e.F.boss && has('boss')) n *= 2;
  let crit = false; if (has('crit') && kind !== 'burn' && kind !== 'beam' && G.rnd() < .12) { n *= 3; crit = true; }
  let done = 0;
  if (e.sh > 0 && kind !== 'burn') { const m = kind === 'arc' || (t && statsOf(t).pierce) ? 2 : 1, a = Math.min(e.sh, n * m); e.sh -= a; e.shT = 3; n -= a / m; done += a; if (e.sh <= 0) ev('pop', { x: e.x, y: e.y }); }
  if (n > 0) { done += Math.min(n, e.hp); e.hp -= n; } e.hit = .12;
  if (t) { t.dmg += done; G.stats.dmg[t.k] = (G.stats.dmg[t.k] || 0) + done; }
  if (kind !== 'burn' && kind !== 'beam' && done >= 1) ev('num', { x: e.x, y: e.y, n: Math.round(done), crit });
  if (e.hp <= 0) kill(e, t); return done;
}
function kill(e, t) {
  if (e.dead) return; e.dead = true; G.stats.kills++; let p = e.F.pay * (1 + .02 * (e.w - 1)) * (has('cash') ? 1.25 : 1); if (t && t.link.pay) p += 2 * t.link.pay;
  p = Math.max(1, Math.round(p)); G.credits += p; G.stats.earned += p; if (t) t.kills++;
  G.surge = Math.min(100, G.surge + (e.F.boss ? 40 : (e.F.cost || .3) * 1.5) * (has('surge') ? 1.6 : 1));
  ev('die', { x: e.x, y: e.y, k: e.k, p });
  if (e.F.split) for (let i = 0; i < e.F.split; i++) { const s = spawn('shard', e.seg.id, clamp(e.d - .25 + i * .25, 0, e.seg.len - .01), e.w); s.loops = e.loops; }
  if (e.burnT > 0 && e.burnBy && statsOf(e.burnBy).spread) { ev('boom', { x: e.x, y: e.y, r: 1.2, k: 'burn' }); for (const o of G.foes) if (!o.dead && Math.hypot(o.x - e.x, o.y - e.y) < 1.2) { ignite(o, e.burn, 2.5, e.burnBy); } }
}
function ignite(e, dps, time, t) { if (dps >= e.burn || e.burnT <= 0) { e.burn = dps; e.burnBy = t; } e.burnT = Math.max(e.burnT, time); }
function chill(e, s, time) { if (e.F.boss) s *= .5; if (s >= e.slow || e.slowT <= 0) e.slow = s; e.slowT = Math.max(e.slowT, time); }
// a direct hit, plus whatever the tower's neighbours add to it
function strike(e, n, t, kind) {
  const L = t.link; hurt(e, n, t, kind);
  if (L.burn) ignite(e, n * .3 * L.burn / t.mul, 2, t); if (L.chill) chill(e, Math.min(.45, .18 * L.chill), 1.2);
  if (L.splash) { ev('spark', { x: e.x, y: e.y }); for (const o of G.foes) if (o !== e && !o.dead && Math.hypot(o.x - e.x, o.y - e.y) < .75) hurt(o, n * .3 * L.splash, t, kind); }
  if (L.chain && kind !== 'arc') { let b = null, bd = 1.7; for (const o of G.foes) if (o !== e && !o.dead && visible(o)) { const d = Math.hypot(o.x - e.x, o.y - e.y); if (d < bd) { bd = d; b = o; } } if (b) { ev('bolt', { a: [e.x, e.y, b.x, b.y], s: .5 }); hurt(b, n * .4 * L.chain, t, 'arc'); } }
}
function stepFoe(e) {
  const B = G.board; e.hit -= DT; e.seen -= DT; e.brit -= DT;
  if (e.burnT > 0) { e.burnT -= DT; hurt(e, e.burn * DT * (has('hot') ? 1.5 : 1), e.burnBy && G.towers.includes(e.burnBy) ? e.burnBy : null, 'burn'); if (e.dead) return; if (e.burnT <= 0) e.burn = 0; }
  if (e.shMax) { if (e.shT > 0) e.shT -= DT; else e.sh = Math.min(e.shMax, e.sh + e.shMax * .2 * DT); }
  let v = e.sp; if (e.slowT > 0) { e.slowT -= DT; v *= 1 - e.slow; } if (e.rush > 0) { e.rush -= DT; v *= 2.4; } if (e.stun > 0) { e.stun -= DT; v = 0; }
  e.v = v; e.d += v * DT;
  if (e.d >= e.seg.len) {
    let n = e.seg.next;
    if (n === 'core') { e.dead = true; G.hp = Math.max(0, G.hp - e.F.bite); G.stats.leaks++; ev('leak', { x: B.core.x, y: B.core.y, n: e.F.bite }); return; }
    const r = B.relays[n]; if (r) { let s = r.state; if (r.loop && s && (e.loops >= 2 || (e.F.boss && e.loops))) s = 0; if (r.loop && s) e.loops++; n = r.out[s]; ev('route', { x: r.x, y: r.y }); }
    e.d -= e.seg.len; e.seg = B.segs[n];
  }
  place(e);
  if (e.F.heal || e.F.boss) { e.ab -= DT;
    if (e.ab <= 0) {
      if (e.F.heal) { e.ab = 2; ev('heal', { x: e.x, y: e.y }); for (const o of G.foes) if (!o.dead && Math.hypot(o.x - e.x, o.y - e.y) < 1.7) o.hp = Math.min(o.max, o.hp + o.max * .1); }
      else { const K = e.F.boss, a = K === 'emp' ? 'emp' : K === 'spawn' ? 'spawn' : ['emp', 'spawn', 'rush'][e.abN++ % 3]; e.ab = K === 'all' ? 4 : 5.5;
        if (a === 'emp') { ev('emp', { x: e.x, y: e.y }); for (const t of G.towers) if (Math.hypot(t.x - e.x, t.y - e.y) < 2.6) { t.off = Math.max(t.off, 2.6); } }
        else if (a === 'spawn') { ev('hatch', { x: e.x, y: e.y }); for (let i = 0; i < 4; i++) { const s = spawn('worm', e.seg.id, Math.max(0, e.d - .5 - i * .3), Math.max(1, e.w - 6)); s.loops = e.loops; } } else e.rush = 1.4; }
    } }
}

/* ---------- tower behaviour ---------- */
function inRange(t, e, s) { const d = Math.hypot(e.x - t.x, e.y - t.y); return d <= t.range + e.F.size * .4 && (!s.min || d >= s.min); }
function onBoard(e) { return e.x > -.3 && e.x < GW + .3; }
function pick(t, s, skip) {
  let b = null, bv = -1e9;
  for (const e of G.foes) { if (e.dead || !visible(e) || !onBoard(e) || (skip && skip.includes(e)) || !inRange(t, e, s)) continue; const v = t.mode === 'first' ? -left(e) : t.mode === 'last' ? left(e) : t.mode === 'strong' ? e.hp + e.sh : -Math.hypot(e.x - t.x, e.y - t.y); if (v > bv) { bv = v; b = e; } }
  return b;
}
function stepTower(t) {
  if (t.ocCd > 0) t.ocCd -= DT; if (t.off > 0) { t.off -= DT; t.lock = []; return; } if (t.hot > 0) { t.hot -= DT; t.lock = []; return; }
  let sp = t.spd; if (t.oc > 0) { t.oc -= DT; sp *= 2.5; if (t.oc <= 0 && !has('cool')) { t.hot = 3; ev('over', { x: t.x, y: t.y }); } }
  const s = statsOf(t); t.cd -= DT * sp;
  switch (t.k) {
    case 'burn': case 'cryo': { let any = false;
      for (const e of G.foes) { if (e.dead || !onBoard(e) || !inRange(t, e, s)) continue; any = true; e.seen = .4; if (t.k === 'burn') ignite(e, s.dps * sp, .5, t); else { chill(e, Math.min(.75, s.slow * (1 + (sp - 1) * .25)), .4); if (s.brittle) e.brit = .4; hurt(e, s.dps * sp * DT, t, 'beam'); } }
      t.busy = any; if (s.freeze && any && t.cd <= 0) { t.cd = 4; ev('freeze', { x: t.x, y: t.y, r: t.range }); for (const e of G.foes) if (!e.dead && inRange(t, e, s)) { e.stun = Math.max(e.stun, e.F.boss ? .3 : s.freeze); e.frz = e.stun; } } break; }
    case 'prism': { const n = s.beams || 1; t.lock = t.lock.filter(e => !e.dead && visible(e) && inRange(t, e, s)); const had = t.lock[0];
      while (t.lock.length < n) { const e = pick(t, s, t.lock); if (!e) break; t.lock.push(e); } if (!t.lock.length) { t.ramp = Math.max(0, t.ramp - DT * 2); break; } if (t.lock[0] !== had) t.ramp *= .35;
      t.ramp = Math.min(1, t.ramp + DT * sp / s.time); aim(t, t.lock[0]); const d = s.dps * (1 + s.ramp * t.ramp) * sp; t.acc += DT; const proc = t.acc > .4; if (proc) t.acc = 0;
      for (const e of t.lock.slice()) { hurt(e, d * DT, t, 'beam'); if (proc && !e.dead) { const L = t.link; if (L.burn) ignite(e, d * .2 * L.burn / t.mul, 1.5, t); if (L.chill) chill(e, .18 * L.chill, .6); if (L.splash || L.chain) for (const o of G.foes) if (o !== e && !o.dead && Math.hypot(o.x - e.x, o.y - e.y) < 1) hurt(o, d * .4 * .3 * Math.max(L.splash || 0, L.chain || 0), t, 'arc'); } } break; }
    case 'miner': break;
    default: { if (t.cd > 0) { if (t.k === 'pulse' && t.tgt && !t.tgt.dead) aim(t, t.tgt); break; } const e = pick(t, s); if (!e) { t.cd = 0; break; } t.tgt = e; aim(t, e); t.cd = 1 / s.rate; t.fired = G.t;
      if (t.k === 'pulse') G.shots.push({ x: t.x, y: t.y, h: .62, e, t, n: s.dmg, v: 13, big: !!s.pierce });
      else if (t.k === 'arc') { ev('zap', { x: t.x, y: t.y }); let c = e, px = t.x, py = t.y, n = s.dmg; const seen = []; for (let i = 0; i < s.chain + Math.round(t.link.chain || 0) && c; i++) { ev('bolt', { a: [px, py, c.x, c.y], s: i ? .8 : 1, h: i ? 0 : 1 }); seen.push(c); px = c.x; py = c.y; if (s.stun && !c.F.boss) c.stun = Math.max(c.stun, s.stun); strike(c, n, t, 'arc'); if (!s.keep) n *= .85; let b = null, bd = 1.9; for (const o of G.foes) if (!o.dead && visible(o) && !seen.includes(o)) { const d = Math.hypot(o.x - px, o.y - py); if (d < bd) { bd = d; b = o; } } c = b; } }
      else if (t.k === 'mortar') { ev('lob', { x: t.x, y: t.y }); const T = .85; for (let i = 0; i < (s.shells || 1); i++) { const g = Object.assign({}, e); g.d += (e.v || 0) * T; if (g.d < g.seg.len) place(g); const j = s.shells ? .7 : 0; G.shells.push({ x0: t.x, y0: t.y, x: g.x + (G.rnd() - .5) * 2 * j, y: g.y + (G.rnd() - .5) * 2 * j, t: -i * .09, T, n: s.dmg, r: s.splash, tw: t, s }); } }
      else if (t.k === 'rail') { const L = Math.hypot(e.x - t.x, e.y - t.y) || 1, ux = (e.x - t.x) / L, uy = (e.y - t.y) / L, R = t.range; ev('rail', { a: [t.x, t.y, t.x + ux * R, t.y + uy * R], big: s.dmg > 1000 }); for (const o of G.foes.slice()) { if (o.dead || !visible(o)) continue; const rx = o.x - t.x, ry = o.y - t.y, al = rx * ux + ry * uy; if (al > 0 && al <= R && Math.abs(rx * uy - ry * ux) < .28 + o.F.size * .5) strike(o, s.dmg, t, 'rail'); } }
    }
  }
}
function aim(t, e) { t.ang = Math.atan2(e.y - t.y, e.x - t.x); }

/* ---------- flow ---------- */
function startWave() {
  if (G.over || G.offer || (G.phase === 'wave' && G.queue.length) || (!G.endless && G.wave >= WAVES)) return 0;
  let bonus = 0; if (G.phase === 'wave' && G.foes.length) { bonus = Math.round(12 + G.wave * 3); G.credits += bonus; G.stats.early++; }
  G.wave++; G.phase = 'wave'; let at = .3; const E = G.board.def.entries;
  genWave(G.map, G.wave, G.diff).forEach(g => { for (let i = 0; i < g.n; i++) { G.queue.push({ at: G.t + at, k: g.k, seg: E[(i + (g.k.startsWith('boss') ? G.wave / 10 : 0)) % E.length], w: G.wave }); at += g.gap; } at += 1.2; });
  ev('wave', { w: G.wave, bonus }); return bonus;
}
function endWave() {
  G.phase = 'build'; let pay = 24 + G.wave * 4;
  for (const t of G.towers) if (t.k === 'miner') { const s = statsOf(t); let p = Math.round(s.pay * (1 + .12 * (t.link.rate || 0) + .18 * (t.link.dmg || 0)) * (t.pad ? 1.25 : 1)); if (s.interest) p += Math.min(250, Math.floor(G.credits * s.interest)); pay += p; ev('coin', { x: t.x, y: t.y, p }); }
  G.credits += pay; G.stats.earned += pay; if (has('fix')) G.hp = Math.min(G.maxHp, G.hp + 1); ev('clear', { pay });
  if (!G.endless && G.wave >= WAVES) { G.over = 'win'; return; }
  if (G.wave % 4 === 0) offer();
}
function offer() { const pool = PATCHES.filter(p => !G.patches[p.id]), out = []; while (out.length < 3 + (G.tech.patch ? 1 : 0) && pool.length) out.push(pool.splice(Math.floor(G.rnd() * pool.length), 1)[0].id); G.offer = out.length ? out : null; }
function takePatch(id) { G.patches[id] = 1; G.offer = null; if (id === 'fix') G.hp = Math.min(G.maxHp, G.hp + 6); if (id === 'grant') G.credits += 300; relink(); }
function step() {
  if (G.over || G.offer) return; G.t += DT;
  for (const id in G.board.relays) { const r = G.board.relays[id]; if (r.cd > 0) r.cd -= DT; if (r.open > 0) { r.open -= DT; if (r.open <= 0) { r.state = 0; ev('shut', { x: r.x, y: r.y }); } } }
  while (G.queue.length && G.queue[0].at <= G.t) { const q = G.queue.shift(); spawn(q.k, q.seg, 0, q.w); if (q.k.startsWith('boss')) ev('boss', { k: q.k }); }
  for (const e of G.foes) if (!e.dead) stepFoe(e);
  for (const t of G.towers) stepTower(t);
  for (const b of G.shots) { const e = b.e; const dx = e.x - b.x, dy = e.y - b.y, d = Math.hypot(dx, dy); if (e.dead && !b.gone) b.gone = 1; if (d < b.v * DT + .12) { b.done = 1; if (!e.dead) strike(e, b.n, b.t, 'pulse'); } else { b.x += dx / d * b.v * DT; b.y += dy / d * b.v * DT; b.h += (.25 - b.h) * .1; } }
  for (const s of G.shells) { s.t += DT; if (s.t >= s.T) { s.done = 1; ev('boom', { x: s.x, y: s.y, r: s.r }); let first = null; for (const e of G.foes) if (!e.dead && Math.hypot(e.x - s.x, e.y - s.y) < s.r + e.F.size * .3) { e.seen = Math.max(e.seen, 1); if (s.s.knock && !e.F.boss) { e.d = Math.max(0, e.d - s.s.knock); place(e); } if (!first) { first = e; strike(e, s.n, s.tw, 'mortar'); } else { hurt(e, s.n, s.tw, 'mortar'); if (s.tw.link.burn) ignite(e, s.n * .3 * s.tw.link.burn, 2, s.tw); if (s.tw.link.chill) chill(e, .18 * s.tw.link.chill, 1.2); } } } }
  G.shots = G.shots.filter(b => !b.done); G.shells = G.shells.filter(b => !b.done); G.foes = G.foes.filter(e => !e.dead);
  if (G.hp <= 0) { G.over = 'lose'; return; }
  if (G.phase === 'wave' && !G.queue.length && !G.foes.length) endWave();
}
function starsFor() { const f = G.hp / G.maxHp; return G.over !== 'win' ? 0 : f >= .9 ? 3 : f >= .5 ? 2 : 1; }

/* ---------- mid-run save, taken between waves ---------- */
function snapshot() {
  if (G.phase !== 'build' || G.over) return null;
  return { map: G.map, diff: G.diff, wave: G.wave, credits: G.credits, hp: G.hp, surge: G.surge, patches: G.patches, offer: G.offer, stats: G.stats, relays: Object.values(G.board.relays).map(r => r.loop ? 0 : r.state), towers: G.towers.map(t => [t.k, t.cx, t.cy, t.lv, t.sp, t.mode, t.spent, t.kills, Math.round(t.dmg)]) };
}
function restore(s, tech) {
  newGame(s.map, s.diff, tech); G.patches = s.patches || {};
  for (const [k, x, y, lv, sp, mode, spent, kills, dmg] of s.towers) { G.credits = 1e6; const t = build(k, x, y); if (t) Object.assign(t, { lv, sp, mode, spent, kills, dmg, phase: 'old' }); }
  Object.assign(G, { wave: s.wave, credits: s.credits, hp: s.hp, surge: s.surge, offer: s.offer, stats: s.stats, ev: [] }); Object.values(G.board.relays).forEach((r, i) => { r.state = s.relays[i] || 0; }); relink(); return G;
}
if (typeof module !== 'undefined') module.exports = { get G() { return G; }, buildBoard, newGame, build, upgrade, upCost, sell, overclock, flip, surge, startWave, step, takePatch, genWave, canBuild, snapshot, restore, statsOf, starsFor };
