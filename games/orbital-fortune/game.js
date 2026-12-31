'use strict';
/* Orbital Fortune: sweep the beam, chain the fleet, warp to the next world. */
const $ = s => document.querySelector(s), KEY = 'orbitalFortune.v2', TILT = .58;
const cv = $('#c'), g = cv.getContext('2d');
const SUF = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
function fmt(v) { if (!isFinite(v)) return '∞'; if (Math.abs(v - Math.round(v)) < 1e-6) v = Math.round(v); if (v < 1000) return v < 10 && v % 1 > .04 ? v.toFixed(1) : String(Math.floor(v)); const e = Math.floor(Math.log10(v) / 3 + 1e-9); if (e >= SUF.length) { const x = Math.floor(Math.log10(v)); return (v / 10 ** x).toFixed(2) + 'e' + x; } const n = v / 1000 ** e; return (n >= 100 ? Math.floor(n) : n >= 10 ? n.toFixed(1) : n.toFixed(2)) + SUF[e]; }
const time = s => s >= 3600 ? Math.floor(s / 3600) + 'h ' + Math.floor(s % 3600 / 60) + 'm' : s >= 60 ? Math.floor(s / 60) + 'm ' + Math.floor(s % 60) + 's' : Math.ceil(s) + 's';

/* ================= data ================= */
const MILES = [10, 25, 50, 100, 150, 200, 250, 300, 400, 500, 600, 700, 800, 900, 1000];
const RT = [[10, 40, 'tuned engines'], [25, 4000, 'smart cargo'], [75, 6e6, 'golden hulls']];
const GT = [
  { id: 'w1', n: 'Wider lens', d: 'The beam is 40% wider.', c: 2500 }, { id: 'c1', n: 'Rhythm drive', d: 'Each hit in a chain adds 5% instead of 4%.', c: 2e4 }, { id: 'g1', n: 'Shared ledgers', d: 'Everything earns 50% more.', c: 2e5 },
  { id: 'l1', n: 'Quick docks', d: 'Satellites fill up 25% faster.', c: 1e6 }, { id: 'a1', n: 'Rich rocks', d: 'Asteroids pay three times as much.', c: 5e6 }, { id: 'o1', n: 'Night shift', d: 'Earn 75% while you are away, up from 50%.', c: 3e7 },
  { id: 'c2', n: 'Long rhythm', d: 'Chains count up to 40 hits, 6% each.', c: 2e8 }, { id: 'g2', n: 'Free trade', d: 'Everything earns double.', c: 2e9 }, { id: 'w2', n: 'Twin lens', d: 'The beam is 40% wider again.', c: 5e10 }, { id: 'l2', n: 'Express docks', d: 'Satellites fill up 25% faster again.', c: 1e12 },
  { id: 'k1', n: 'Comet almanac', d: 'Golden comets come 50% more often.', c: 2e13 }, { id: 'g3', n: 'One currency', d: 'Everything earns double.', c: 1e15 }, { id: 'c3', n: 'Endless rhythm', d: 'Chains count up to 60 hits.', c: 5e17 }, { id: 'g4', n: 'Star charter', d: 'Everything earns triple.', c: 1e20 }, { id: 'g5', n: 'Galactic bank', d: 'Everything earns five times as much.', c: 1e25 }];
const PERK = [
  { id: 'head', n: 'Head start', d: 'Begin each warp with a purse of credits.', c: 4, k: 3, m: 4 }, { id: 'qm', n: 'Quartermaster', d: 'Buys the best satellite for you. Switch it off in the Fleet tab.', c: 12, k: 1, m: 1 }, { id: 'luck', n: 'Pathfinder', d: 'Asteroids and comets come 30% more often.', c: 10, k: 3, m: 2 },
  { id: 'pilot', n: 'Autopilot', d: 'The idle beam turns twice as fast and builds chains too.', c: 25, k: 1, m: 1 }, { id: 'drill', n: 'Drill school', d: 'Crew bonuses are 25% bigger.', c: 20, k: 2.2, m: 4 }, { id: 'keep', n: 'Blueprints', d: 'Keep all beam and trade tech when you warp.', c: 60, k: 1, m: 1 }, { id: 'more', n: 'Dust nets', d: 'Gain 25% more stardust.', c: 40, k: 3, m: 3 }];
const DARK = [
  { id: 'eng', n: 'Dark engine', d: 'Everything earns double.', c: 5, k: 2.6, m: 5 }, { id: 'dense', n: 'Dense dust', d: 'Gain 50% more stardust.', c: 6, k: 3, m: 3 }, { id: 'etern', n: 'Eternal crew quarters', d: 'Keep stardust perks when you collapse.', c: 12, k: 1, m: 1 }, { id: 'sleep', n: 'Long sleep', d: 'Earn for 24 hours while away, up from 8.', c: 8, k: 1, m: 1 }];
const HEAD = [0, 2e3, 5e5, 2e8, 1e11];

/* ================= state ================= */
const fresh = () => ({ v: 2, cr: 10, run: 0, tot: 0, n: Array(8).fill(0), tech: {}, crew: {}, asg: Array(8).fill(null), gems: 0, dust: 0, dustT: 0, perk: {}, dm: 0, dmT: 0, dark: {}, ec: 0, planet: 0, warps: 0, falls: 0, bangs: 0, goals: [], gN: 0, hits: 0, best: 0, rocks: 0, comets: 0, ufos: 0, pods: 0, play: 0, tut: 0, mode: 1, qm: true, snd: true, mus: true, t: Date.now() });
let S = fresh(), away = null, wiping = false;
function load() {
  try { const r = JSON.parse(localStorage.getItem(KEY) || 'null'); if (r && r.v === 2) { S = Object.assign(fresh(), r); return; } } catch (e) { }
  try {
    const o = JSON.parse(localStorage.getItem('spaceidle_save_v1') || 'null'); if (!o) return; const num = v => Math.max(0, Number(v) || 0);
    S.gems = Math.min(500, Math.floor(num(o.gems))); S.dust = S.dustT = Math.min(200, Math.floor(num(o.sdTotal))); S.dm = S.dmT = Math.min(40, Math.floor(num(o.dmTotal))); S.ec = Math.min(10, Math.floor(num(o.qTotal)));
    const pets = Array.isArray(o.pets) ? o.pets.length : o.pets && typeof o.pets === 'object' ? Object.keys(o.pets).length : 0; for (let i = 0; i < Math.min(pets, 10); i++) S.crew[CREW[i].id] = 1;
    if (S.gems || S.dustT || S.dmT || S.ec || pets) S.welcome = 1;
  } catch (e) { }
}
function save() { if (wiping) return; S.t = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }

const P = id => S.perk[id] || 0, D = id => S.dark[id] || 0;
const tierOf = n => { let k = 0; while (k < MILES.length && n >= MILES[k]) k++; return k; };
const crewOf = id => CREW.find(c => c.id === id);
const crewMul = id => { if (!id) return 1; const K = crewOf(id), l = S.crew[id] || 1; return 1 + RAR[K.r][2] * (1 + .5 * (l - 1)) * (1 + .25 * P('drill')); };
const M = Array(8).fill(1); let rate = 0, dirty = true;
function calc() {
  dirty = false; let a = (1 + .02 * S.dustT) * (1 + .25 * S.dmT) * 2 ** S.ec * 2 ** D('eng'); if (S.tech.g1) a *= 1.5; if (S.tech.g2) a *= 2; if (S.tech.g3) a *= 2; if (S.tech.g4) a *= 3; if (S.tech.g5) a *= 5; a *= speed(); rate = 0;
  for (let i = 0; i < 8; i++) { let m = a * 2 ** tierOf(S.n[i]) * crewMul(S.asg[i]); for (let k = 0; k < 3; k++) if (S.tech['r' + i + k]) m *= 3; M[i] = m; rate += SATS[i].inc * m * S.n[i]; }
}
const speed = () => (S.tech.l1 ? 1.25 : 1) * (S.tech.l2 ? 1.25 : 1);
const cost1 = i => SATS[i].cost * 1.15 ** S.n[i];
const costN = (i, k) => cost1(i) * (1.15 ** k - 1) / .15;
const maxN = i => Math.max(0, Math.floor(Math.log(S.cr * .15 / cost1(i) + 1) / Math.log(1.15) + 1e-9));
const amount = i => S.mode === 'max' ? Math.max(1, maxN(i)) : S.mode;
const chainCap = () => S.tech.c3 ? 60 : S.tech.c2 ? 40 : 25, chainStep = () => S.tech.c2 ? .06 : S.tech.c1 ? .05 : .04;
const chainMul = c => 1 + Math.min(Math.max(0, c - 1), chainCap()) * chainStep();
const beamW = () => .1 * (S.tech.w1 ? 1.4 : 1) * (S.tech.w2 ? 1.4 : 1);
const dustGain = () => S.run < 1e8 ? 0 : Math.floor(10 * (S.run / 1e8) ** .225 * (1 + .25 * P('more')) * (1 + .5 * D('dense')));
const dmGain = () => S.dustT < 500 ? 0 : Math.floor(5 * (S.dustT / 500) ** .6), ecGain = () => S.dmT < 60 ? 0 : Math.floor((S.dmT / 60) ** .7);
const earn = v => { S.cr += v; S.run += v; S.tot += v; };

/* ================= sound ================= */
let AC, master, lastPing = 0, noteT = 0, noteI = 0;
function audio() { if (AC) { if (AC.state === 'suspended') AC.resume(); return; } try { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = .5; master.connect(AC.destination); } catch (e) { AC = null; } }
function tone(f, d, v, type = 'sine', to, at = 0) { if (!AC || AC.state !== 'running') return; const t = AC.currentTime + at, o = AC.createOscillator(), a = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + .008); a.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(a).connect(master); o.start(t); o.stop(t + d + .05); }
const SCALE = [0, 2, 4, 7, 9], hz = k => 220 * 2 ** ((Math.floor(k / 5) * 12 + SCALE[k % 5]) / 12);
const snd = (f, d, v, ty, to, at) => S.snd && tone(f, d, v, ty, to, at);
function ping(c) { const n = performance.now(); if (n - lastPing < 65) return; lastPing = n; snd(hz(4 + Math.min(c, 15)), .35, .11, 'triangle'); }
const chord = (...k) => k.forEach((x, i) => snd(hz(x), .7, .12, 'triangle', 0, i * .08));
function music(dt) { if (!S.mus || !AC || AC.state !== 'running') return; noteT -= dt; if (noteT > 0) return; noteT = .6; noteI++; const root = [0, 3, 1, 4][(noteI >> 4) & 3]; if (noteI % 16 === 0) { tone(hz(root) / 2, 9, .1); tone(hz(root + 2) / 2, 9, .06); } if (Math.random() < .5) tone(hz(root + 5 + (Math.random() * 6 | 0)), 2.2, .025); }

/* ================= world ================= */
const RES = [1, .8, .62]; let lvl = 0; try { lvl = clamp(+localStorage.getItem('orbitalFortune.q') || 0, 0, 2); } catch (e) { }
let W = 600, H = 600, cx = 300, cy = 300, q = RES[lvl], dpr = 1, RX = 280, view = 3, planetR = 90, tex, sprites = {}, stars, clock = 0, rot = 0;
const phase = Array.from({ length: 8 }, () => rand(0, TAU)), charge = Array.from({ length: 8 }, () => new Float32Array(12));
let beam = -.6, aim = null, idle = 9, chain = 0, chainT = 0, chainPop = 0, boost = 0, keyDir = 0, fx = null, shake = 0;
let rocks = [], comet = null, ufo = null, rockT = 25, cometT = 50, ufoT = 90, parts = [], floats = [];
const topRing = () => { let k = -1; for (let i = 0; i < 8; i++) if (S.n[i]) k = i; return k; };
const ringR = i => planetR * 1.42 + (RX - planetR * 1.42) * (i + .75) / view;
const reach = () => ringR(Math.min(7, Math.max(2, topRing() + 1))) + 14;
const spin = i => TAU / (SATS[i].lap * 4.5 + 8) * (i % 2 ? -1 : 1);
const norm = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
const px = (r, a) => cx + Math.cos(a) * r, py = (r, a) => cy + Math.sin(a) * r * TILT;

function resize() {
  const b = $('#scene').getBoundingClientRect(); W = Math.max(200, b.width); H = Math.max(160, b.height); dpr = Math.min(window.devicePixelRatio || 1, lvl ? 1 : 1.75) * q; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cx = W / 2; const top = H > 480 ? 120 : 62, bot = H > 480 ? 84 : 56; cy = top + (H - top - bot) / 2; RX = Math.min(W * .475, (H - top - bot) / 2 / TILT + (H > 480 ? 26 : 12)); sprites = {}; paintStars();
}
function paintStars() {
  stars = document.createElement('canvas'); stars.width = Math.round(W * Math.min(dpr, 1.25)); stars.height = Math.round(H * Math.min(dpr, 1.25)); const s = stars.getContext('2d'); s.scale(stars.width / W, stars.height / H); const A = PLANETS[S.planet % 8].atm; s.fillStyle = '#07141a'; s.fillRect(0, 0, W, H);
  const glow = (x, y, r, c) => { const k = s.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, c); k.addColorStop(1, rgba(PLANETS[0].atm, 0)); s.fillStyle = k; s.fillRect(0, 0, W, H); };
  glow(W * .15, H * .15, Math.max(W, H) * .8, 'rgba(38,92,102,.55)'); glow(W * .9, H * .85, Math.max(W, H) * .6, rgba(mix(A, '#3a2a1a', .6), .35));
  for (let i = 0, n = W * H / 1300; i < n; i++) { const b = Math.random(); s.fillStyle = `rgba(${b > .8 ? '255,226,180' : '215,240,245'},${.15 + b * b * .75})`; const r = b > .96 ? 1.5 : .8; s.beginPath(); s.arc(Math.random() * W, Math.random() * H, r, 0, TAU); s.fill(); }
}
const newPlanet = () => { tex = planetTexture(PLANETS[S.planet % 8], 3 + S.planet); $('#planet').textContent = PLANETS[S.planet % 8].n + (S.warps ? ' · warp ' + S.warps : ''); };
function sprite(i, tier, size) { const s = Math.round(size), k = i + '.' + tier + '.' + s; return sprites[k] || (sprites[k] = satIcon(i, Math.round(s * dpr), tier)); }

function burst(x, y, c, n, v = 90) { if (q < .7) n = n / 2 | 0; for (let i = 0; i < n && parts.length < 110; i++) { const a = rand(0, TAU), s = rand(.3, 1) * v; parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, l: rand(.4, .8), c }); } }
function coin(x, y, c) { if (parts.length < 110) parts.push({ x, y, x0: x, y0: y, home: 1, t: 0, l: .45, c }); }
function float(x, y, s, c, big) { if (floats.length > 16) floats.shift(); floats.push({ x, y, s, c, big, t: 0 }); }
function gems(n, x, y) { S.gems += n; if (x) float(x, y - 16, '+' + n + ' crystal' + (n > 1 ? 's' : ''), '#7fe0bd', 1); }

function collect(i, k, active) {
  const c = charge[i][k]; if (c < .25) return; charge[i][k] = 0; const v = Math.min(12, S.n[i]); if (active && (c > .55 || !chain)) { chain++; chainT = Math.max(.28, .7 - chain * .008); chainPop = 1; if (chain > S.best) S.best = chain; } const m = chain ? chainMul(chain) : 1;
  const val = SATS[i].inc * SATS[i].lap * M[i] / speed() * S.n[i] / v * c * m * (boost > 0 ? 5 : 1); earn(val); S.hits++; const a = phase[i] + k * TAU / v, r = ringR(i), x = px(r, a), y = py(r, a); sum += val; sumX = x; sumY = y - 14; coin(x, y, SATS[i].c); if (active) ping(chain);
}
function inBeam(a, w) { return Math.abs(norm(a - beam)) < beamW() + w; }
function step(dt) {
  clock += dt; S.play += dt; rot += dt / 70; if (dirty) calc();
  // beam
  const b0 = beam; idle += dt; let max = 5.2, active = idle < 2.5; if (keyDir) { idle = 0; aim = null; active = true; beam += keyDir * 3.6 * dt; } else if (active && aim !== null) beam += clamp(norm(aim - beam), -max * dt, max * dt); else if (!active) beam += dt * (P('pilot') ? 1.5 : .75);
  const db = beam - b0; beam = norm(beam); const w = beamW(), lit = active || P('pilot');
  for (let i = 0; i < 8; i++) { const v = Math.min(12, S.n[i]); if (!v) continue; const dp = spin(i) * dt, p0 = phase[i]; phase[i] = (p0 + dp) % TAU; const up = dt / SATS[i].lap * speed(); for (let k = 0; k < v; k++) { charge[i][k] = Math.min(1, charge[i][k] + up); const r0 = norm(p0 + k * TAU / v - b0), r1 = r0 + dp - db; if (Math.abs(r1) < w || (Math.abs(r0) < 1 && r0 * r1 < 0)) collect(i, k, lit); } }
  if (chainT > 0 && (chainT -= dt) <= 0) { if (chain >= 12) float(cx, cy - planetR - 26, 'Chain of ' + chain, '#e9bd72', 1); chain = 0; } chainPop = Math.max(0, chainPop - dt * 5); if (boost > 0) boost -= dt;
  if (sum && (sumT -= dt) <= 0) { float(sumX, sumY, '+' + fmt(sum), chain > 9 ? '#ffd98a' : '#f7ecd7'); sum = 0; sumT = .16; }
  // visitors
  const own = topRing() >= 0 && S.tut > 1, lk = 1 + .3 * P('luck'), R = reach();
  if (own && (rockT -= dt * lk) <= 0) { rockT = rand(9, 17); const a = rand(0, TAU), b = a + rand(1.7, 2.6), r = R * 1.25; rocks.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, dx: Math.cos(b) * r, dy: Math.sin(b) * r, t: 0, l: rand(11, 15), hp: 1, s: rand(9, 15), seed: rand(0, 9) }); }
  rocks = rocks.filter(o => { o.t += dt / o.l; const x = lerp(o.x, o.dx, o.t), y = lerp(o.y, o.dy, o.t), r = Math.hypot(x, y); o.px = x; o.py = y; o.hot = 0; if (r < R * 1.06 && inBeam(Math.atan2(y, x), o.s / r)) { o.hot = 1; o.hp -= dt / .35; if (o.hp <= 0) { const X = cx + x, Y = cy + y * TILT, val = Math.max(12, rate * 5) * (S.tech.a1 ? 3 : 1); S.rocks++; earn(val); float(X, Y, '+' + fmt(val), '#ffb98a', 1); burst(X, Y, '#c9a184', 16); snd(110, .3, .2, 'square', 45); if (Math.random() < .15) gems(1, X, Y - 14); return false; } } return o.t < 1; });
  if (own && !comet && (cometT -= dt * lk * (S.tech.k1 ? 1.5 : 1)) <= 0) { cometT = rand(60, 100); const a = rand(0, TAU); comet = { a, d: Math.random() < .5 ? 1 : -1, t: 0, r: R * .8 }; snd(1400, 1, .06, 'sine', 700); }
  if (comet) { const o = comet; o.t += dt / 9; o.a += o.d * dt * .5; o.r = R * (.62 + .5 * Math.abs(o.t * 2 - 1)); if (inBeam(o.a, .08)) { S.comets++; const X = px(o.r, o.a), Y = py(o.r, o.a), k = Math.random(); burst(X, Y, '#ffd36b', 30, 150); chord(5, 7, 9, 12); if (k < .4) { boost = 15; toast('Golden comet! Everything pays ×5 for 15 seconds', 1); } else if (k < .75) { const v = Math.max(60, rate * 60); earn(v); toast('Golden comet! ' + fmt(v) + ' credits', 1); } else { gems(5, X, Y); toast('Golden comet! 5 crystals', 1); } comet = null; } else if (o.t > 1) comet = null; }
  if (own && topRing() > 0 && !ufo && (ufoT -= dt) <= 0) { ufoT = rand(50, 80); ufo = { a: rand(0, TAU), t: 0, hp: 1, r: R * .9 }; snd(320, .8, .1, 'sine', 180); toast('A saucer is stealing cargo. Hold the beam on it!'); }
  if (ufo) { const o = ufo; o.t += dt; o.a += dt * .35 * Math.cos(o.t * .6); o.r = R * (.75 + .18 * Math.sin(o.t)); o.hot = inBeam(o.a, .09); for (let i = 0; i < 8; i++) { const v = Math.min(12, S.n[i]); for (let k = 0; k < v; k++) if (Math.abs(norm(phase[i] + k * TAU / v - o.a)) < .55) charge[i][k] = Math.max(0, charge[i][k] - dt * .8); } if (o.hot && (o.hp -= dt / 1.2) <= 0) { const X = px(o.r, o.a), Y = py(o.r, o.a), v = Math.max(30, rate * 30); S.ufos++; earn(v); gems(3, X, Y); float(X, Y + 8, '+' + fmt(v), '#ffd98a', 1); burst(X, Y, '#7fe0bd', 26, 140); chord(3, 5, 8); shake = .3; ufo = null; } else if (o.t > 16) ufo = null; }
  parts = parts.filter(p => (p.t += dt) < p.l); floats = floats.filter(f => (f.t += dt) < (f.big ? 1.5 : .85)); shake = Math.max(0, shake - dt);
  if (S.qm && P('qm') && (qmT -= dt) <= 0) { qmT = .4; let b = -1, s = 0; for (let i = 0; i <= Math.min(7, topRing() + 1); i++) { const c = cost1(i); if (c <= S.cr) { const v = SATS[i].inc * M[i] / c; if (v > s) { s = v; b = i; } } } if (b >= 0) buy(b, 1, true); }
  if ((goalT -= dt) <= 0) { goalT = .25; checkGoals(); tut(); } if (fx && (fx.t += dt) > fx.l) { fx = null; }
}
let qmT = 0, goalT = 0, sum = 0, sumT = 0, sumX = 0, sumY = 0;

/* ================= actions ================= */
function buy(i, k, quiet) {
  k = k || amount(i); if (i > topRing() + 1) return false; const c = costN(i, k); if (c > S.cr * (1 + 1e-9)) { if (!quiet) snd(150, .12, .08, 'square'); return false; } const t = tierOf(S.n[i]), first = !S.n[i]; S.cr = Math.max(0, S.cr - c); S.n[i] += k; calc(); if (first) charge[i].fill(.6);
  if (!quiet) snd(hz(2 + i), .18, .12, 'triangle', hz(4 + i)); if (tierOf(S.n[i]) > t) { chord(4, 6, 9); toast(many(i) + ' reached ' + S.n[i] + '. They now pay double!'); burst(cx, cy, SATS[i].c, 24, 170); } if (first && !quiet) { chord(2, 4, 7); if (i) toast('New orbit: ' + SATS[i].n); } show(); return true;
}
function research(id, c) { if (S.tech[id] || S.cr < c) return; S.cr -= c; S.tech[id] = 1; calc(); chord(3, 6, 8); show(); }
const pCost = (L, o) => Math.round(o.c * o.k ** (L[o.id] || 0));
function perkBuy(kind, id) { const dk = kind === 'dark', o = (dk ? DARK : PERK).find(x => x.id === id), L = dk ? S.dark : S.perk, c = pCost(L, o), pool = dk ? 'dm' : 'dust'; if ((L[id] || 0) >= o.m || S[pool] < c) return; S[pool] -= c; L[id] = (L[id] || 0) + 1; calc(); chord(4, 7, 9); show(); }
function clearRun() { const keep = {}; if (P('keep')) for (const t of GT) if (S.tech[t.id]) keep[t.id] = 1; S.tech = keep; S.n.fill(0); S.run = 0; S.cr = Math.max(10, HEAD[P('head')]); charge.forEach(c => c.fill(0)); rocks = []; comet = ufo = null; chain = 0; boost = 0; S.planet++; newPlanet(); paintStars(); calc(); S.goals = []; checkGoals(); save(); }
function warp() { const d = dustGain(); if (!d) return; S.dust += d; S.dustT += d; S.warps++; fx = { k: 'warp', t: 0, l: 1.6 }; clearRun(); snd(80, 1.4, .3, 'sawtooth', 900); closeOv(); tab('fleet'); toast('Welcome to ' + PLANETS[S.planet % 8].n + '. +' + d + ' stardust', 1); }
function collapse() { const d = dmGain(); if (!d) return; S.dm += d; S.dmT += d; S.falls++; S.dust = S.dustT = 0; if (!D('etern')) S.perk = {}; fx = { k: 'fall', t: 0, l: 2 }; clearRun(); snd(500, 1.8, .3, 'sawtooth', 40); closeOv(); tab('fleet'); toast('The galaxy folded into ' + d + ' dark matter', 1); }
function bang() { const d = ecGain(); if (!d) return; S.ec += d; S.bangs++; S.dust = S.dustT = S.dm = S.dmT = 0; S.perk = {}; S.dark = {}; fx = { k: 'bang', t: 0, l: 2.6 }; clearRun(); chord(0, 2, 4, 5, 7, 9, 12); tab('fleet'); box(`<h2>Let there be light</h2><p>A new universe opens, and it remembers you. Everything pays ×${fmt(2 ** S.ec)}, forever. Your crew came along too.</p><p style="margin-top:12px">It took ${time(S.play)} of play, ${fmt(S.hits)} collections and a best chain of ${S.best}.</p><div class="acts"><button class="buy ok big" data-a="close">Begin again</button></div>`); }
function pod(k) {
  const c = k > 1 ? 225 : 25; if (S.gems < c) return; S.gems -= c; const got = []; for (let j = 0; j < k; j++) { S.pods++; const x = Math.random(); let r = x < .02 ? 3 : x < .12 ? 2 : x < .4 ? 1 : 0; if (k > 1 && j === k - 1 && !got.some(o => o.K.r > 0)) r = Math.max(r, 1); const K = pick(CREW.filter(o => o.r === r)); const l = S.crew[K.id] || 0; S.crew[K.id] = Math.min(10, l + 1); got.push({ K, l: l + 1 }); }
  autoCrew(true); calc(); const top = Math.max(...got.map(o => o.K.r)); chord(...[[2, 4], [2, 4, 7], [2, 5, 7, 9], [2, 4, 7, 9, 12]][top]);
  if (k > 1) { box(`<h2>Ten new arrivals</h2><div class="many"></div><div class="acts"><button class="buy ok big" data-a="close">Welcome aboard</button></div>`); got.forEach(o => { const d = document.createElement('div'); d.className = 'cm'; d.style.setProperty('--c', RAR[o.K.r][1]); d.append(face(o.K, 132), o.K.n); $('.many').append(d); }); }
  else { const { K, l } = got[0]; box(`<h2>${K.n}</h2><p style="color:${RAR[K.r][1]}">${RAR[K.r][0]} ${K.a}${l > 1 ? ', now level ' + Math.min(10, l) : ''}</p><p style="margin-top:8px">Pays ×${crewMul(K.id).toFixed(2)} on the ring they captain.</p><div class="acts"><button class="buy ok big" data-a="close">Welcome aboard</button></div>`); $('#box').prepend(face(K, 340)); }
  save(); show();
}
function autoCrew(fill) { const ids = Object.keys(S.crew).sort((a, b) => crewMul(b) - crewMul(a)); if (fill) { for (let i = 7; i >= 0; i--) if (!S.asg[i] && S.n[i]) { const f = ids.find(x => !S.asg.includes(x)); if (f) S.asg[i] = f; } } else { S.asg.fill(null); calc(); const o = [...Array(8).keys()].sort((a, b) => S.n[b] * M[b] * SATS[b].inc - S.n[a] * M[a] * SATS[a].inc || b - a); o.forEach((r, k) => S.asg[r] = ids[k] || null); } calc(); }

/* goals */
function makeGoal() {
  const t = Math.max(0, topRing()), kinds = ['buy', 'rock', 'chain', 'earn', 'hit']; if (S.comets || S.warps) kinds.push('comet'); if (S.ufos) kinds.push('ufo'); const free = kinds.filter(k => !S.goals.some(o => o.k === k)), k = S.gN < 3 ? ['buy', 'hit', 'chain'][S.gN] : pick(free); S.gN++;
  if (k === 'buy') { const i = S.gN < 4 ? 0 : Math.max(0, t - (Math.random() * 2 | 0)), n = MILES.find(m => m > S.n[i]) || S.n[i] + 50; return { k, i, a: S.n[i], n, g: 4, s: `Own ${n} ${many(i)}` }; }
  if (k === 'hit') { const n = S.gN < 4 ? 25 : 200; return { k, a: S.hits, n: S.hits + n, g: 3, s: `Collect ${n} times` }; } if (k === 'rock') { const n = 4 + (Math.random() * 4 | 0); return { k, a: S.rocks, n: S.rocks + n, g: 4, s: `Break ${n} asteroids` }; }
  if (k === 'comet') return { k, a: S.comets, n: S.comets + 2, g: 6, s: 'Catch 2 golden comets' }; if (k === 'ufo') return { k, a: S.ufos, n: S.ufos + 2, g: 5, s: 'Chase off 2 saucers' }; if (k === 'earn') { const n = Math.max(1000, rate * 240, S.cr * 1.5); return { k, a: S.tot, n: S.tot + n, g: 4, s: `Earn ${fmt(n)}` }; }
  let vis = 0; for (const x of S.n) vis += Math.min(12, x); const n = S.gN < 4 ? 8 : clamp(Math.round(vis * rand(.7, 1.3) / 5) * 5, 10, 120); return { k: 'chain', a: 0, n, g: 4, s: `Chain ${n} in a row` };
}
const gVal = o => o.k === 'buy' ? S.n[o.i] : o.k === 'hit' ? S.hits : o.k === 'rock' ? S.rocks : o.k === 'comet' ? S.comets : o.k === 'ufo' ? S.ufos : o.k === 'earn' ? S.tot : chain;
let goalSig = '';
function checkGoals() {
  if (!S.goals.length || S.goals.length < 3) while (S.goals.length < 3) S.goals.push(makeGoal()); S.goals.forEach((o, j) => { if (gVal(o) >= o.n) { gems(o.g); toast(`${o.s}: done. +${o.g} crystals`, 1); chord(5, 7, 10); S.goals[j] = null; S.goals = S.goals.filter(Boolean); S.goals.splice(j, 0, makeGoal()); } });
  const sig = S.goals.map(o => o.s).join(); if (sig !== goalSig) { goalSig = sig; $('#goals').innerHTML = S.goals.map(o => `<div class="goal"><u><i class="g"></i>${o.g}</u>${o.s}<s><i></i></s></div>`).join(''); } document.querySelectorAll('.goal s i').forEach((e, j) => { const o = S.goals[j]; e.style.width = clamp((gVal(o) - o.a) / (o.n - o.a) * 100, 0, 100) + '%'; });
}
const touch = matchMedia('(pointer:coarse)').matches;
function tut() { const h = $('#hint'); let s = ''; const all = S.n.reduce((a, b) => a + b, 0); if (S.tut === 0) { if (all) S.tut = 1; else s = 'Launch your first Solar Sail'; } if (S.tut === 1) { if (S.hits >= 6 && all >= 3) S.tut = 2; else s = S.hits < 4 ? (touch ? 'Drag around the planet to sweep the beam over your sails' : 'Move the mouse around the planet to sweep the beam over your sails') : 'Launch more sails. Bright ones are full and pay the most'; } if (S.tut === 2) { if (S.best >= 6 || S.n[1]) S.tut = 3; else s = 'Sweep past several quickly to build a chain'; } h.hidden = !s; if (h.textContent !== s) h.textContent = s; }

/* ================= side panel ================= */
const TABS = [['fleet', 'Fleet'], ['tech', 'Tech'], ['crew', 'Crew'], ['warp', 'Warp'], ['more', 'More']]; let cur = 'fleet'; const pg = $('#page');
$('#tabs').innerHTML = TABS.map(t => `<button data-t="${t[0]}">${t[1]}</button>`).join('');
function tab(t) { cur = t; pg.scrollTop = 0; show(); }
const techs = () => { const o = []; for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) if (!S.tech['r' + i + k]) { if (S.n[i]) o.push({ id: 'r' + i + k, n: SATS[i].n + ': ' + RT[k][2], d: S.n[i] >= RT[k][0] ? 'Triple pay from this ring.' : `Triple pay. Needs ${RT[k][0]} of them.`, c: SATS[i].cost * RT[k][1], ok: S.n[i] >= RT[k][0] }); break; } let l = 0; for (const t of GT) if (!S.tech[t.id] && l++ < 4) o.push({ ...t, ok: true }); return o.sort((a, b) => a.c - b.c); };
const btn = (a, big, small, cls = '') => `<button class="buy ${cls}" data-a="${a}">${big}${small ? `<small>${small}</small>` : ''}</button>`;
function show() {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === cur)); let h = '';
  if (cur === 'fleet') {
    const top = topRing(); h = `<div class="modes"><span>Buy</span>${[1, 10, 'max'].map(m => `<button data-a="mode:${m}" class="${S.mode === m ? 'on' : ''}">${m === 'max' ? 'Max' : '×' + m}</button>`).join('')}${P('qm') ? `<button data-a="qm" class="${S.qm ? 'on' : ''}">Auto</button>` : ''}</div>`;
    for (let i = 0; i < 8 && i <= top + 2; i++) { const s = SATS[i], n = S.n[i], t = tierOf(n), nx = MILES[t], pv = t ? MILES[t - 1] : 0; if (i === top + 2) { h += `<div class="sat dimrow"><canvas data-i="${i}" data-d="1"></canvas><div class="n">Next orbit<small>Launch a ${SATS[i - 1].n} first.</small></div></div>`; continue; } h += `<div class="sat"><canvas data-i="${i}"></canvas><div><div class="n">${s.n}${n ? `<b>${n}</b>` : ''}</div><small>${n ? fmt(s.inc * M[i] * n) + ' a second' : s.d}</small>${n && nx ? `<s title="Doubles at ${nx}"><i style="width:${(n - pv) / (nx - pv) * 100}%"></i></s>` : ''}</div>${btn('buy:' + i, '', ' ')}</div>`; }
  }
  if (cur === 'tech') { h = techs().map(t => `<div class="tech ${t.ok ? '' : 'dimrow'}"><div><b>${t.n}</b><small>${t.d}</small></div>${btn('tech:' + t.id, fmt(t.c))}</div>`).join(''); if (!h) h = '<p>Every tech is installed.</p>'; }
  if (cur === 'crew') {
    h = `<h2>Crew pods</h2><p>Each captain boosts one ring. Repeats level them up.</p><div class="pod">${btn('pod:1', 'Open one', '<i class="g"></i>25')}${btn('pod:10', 'Open ten', '<i class="g"></i>225')}</div>`; const have = Object.keys(S.crew).length;
    if (have) h += btn('best', 'Put the best crew on the best rings'); h += `<h3>${have} of ${CREW.length} aboard</h3><div class="crew">` + CREW.map(K => { const l = S.crew[K.id], r = S.asg.indexOf(K.id); return `<button class="cm ${l ? r >= 0 ? 'on' : '' : 'un'}" style="--c:${RAR[K.r][1]}" ${l ? `data-a="cm:${K.id}"` : 'disabled'}><canvas data-c="${K.id}" ${l ? '' : 'data-d="1"'}></canvas>${l ? K.n : RAR[K.r][0]}<small>${l ? `×${crewMul(K.id).toFixed(1)} · level ${l}` : 'not met yet'}</small>${l ? `<small>${r >= 0 ? SATS[r].n : 'resting'}</small>` : ''}</button>`; }).join('') + '</div>';
  }
  if (cur === 'warp') {
    const shop = (L, X, kind, pool) => L.map(o => { const l = X[o.id] || 0, mx = l >= o.m; return `<div class="tech"><div><b>${o.n}${o.m > 1 ? ` ${l}/${o.m}` : ''}</b><small>${o.d}</small></div>${mx ? btn('', 'Owned', '', 'done') : btn(kind + ':' + o.id, pCost(X, o), pool)}</div>`; }).join('');
    h = `<div class="lay"><div class="row"><h2>Warp</h2><span class="v" id="wg"></span></div><p>Fly to a new world. Your fleet and tech stay behind; crew, crystals and stardust come with you.</p>${btn('warp', 'Warp now')}</div>`;
    if (S.dustT || S.falls || S.bangs) h += `<h3>Stardust: ${fmt(S.dust)} to spend</h3><p>Every grain ever gathered adds 2%. Now +${fmt(S.dustT * 2)}%. Spending keeps the bonus.</p>` + shop(PERK, S.perk, 'perk', 'stardust');
    if (S.dustT >= 150 || S.falls || S.bangs) h += `<h3>Collapse</h3><div class="lay"><div class="row"><h2>Collapse the galaxy</h2><span class="v">${dmGain() ? '+' + dmGain() : fmt(S.dustT) + ' / 500'}</span></div><p>Trade all stardust and its perks for dark matter. Each piece adds 25%. Needs 500 stardust gathered.</p>${btn('fall', 'Collapse')}</div>`; if (S.falls && (S.dmT || S.dm)) h += `<h3>Dark matter: ${S.dm} to spend</h3><p>Now +${S.dmT * 25}%.</p>` + shop(DARK, S.dark, 'dark', 'dark matter');
    if (S.dmT >= 20 || S.bangs) h += `<h3>The end, and the start</h3><div class="lay"><div class="row"><h2>Big Bang</h2><span class="v">${ecGain() ? '+' + ecGain() : S.dmT + ' / 60'}</span></div><p>Start a new universe. Each echo doubles everything, forever. Needs 60 dark matter gathered.</p>${btn('bang', 'Light the fuse')}</div>`;
  }
  if (cur === 'more') h = `<div class="set">Sound<button data-a="snd">${S.snd ? 'On' : 'Off'}</button></div><div class="set">Music<button data-a="mus">${S.mus ? 'On' : 'Off'}</button></div><h3>Your story so far</h3>` + [['Earned in total', fmt(S.tot)], ['Collections', fmt(S.hits)], ['Best chain', S.best], ['Asteroids broken', S.rocks], ['Comets caught', S.comets], ['Saucers chased off', S.ufos], ['Warps', S.warps], ['Echoes', S.ec], ['Time played', time(S.play)]].map(r => `<div class="set">${r[0]}<b>${r[1]}</b></div>`).join('') + `<h3>Controls</h3><p>Point or drag to aim the beam. A and D or the arrow keys turn it. Number keys 1 to 8 launch satellites. Hold a buy button to keep buying.</p><div class="set" style="margin-top:14px">Start over<button data-a="reset">Erase save</button></div>`;
  pg.innerHTML = h; pg.querySelectorAll('canvas').forEach(c => { const d = c.dataset.d; let s; if (c.dataset.c) s = icon('c' + c.dataset.c + (d || ''), () => face(crewOf(c.dataset.c), 132, !!d)); else { const i = +c.dataset.i, t = Math.min(3, tierOf(S.n[i]) >> 1); s = icon('s' + i + t, () => satIcon(i, 108, t)); } c.width = c.height = s.width; c.getContext('2d').drawImage(s, 0, 0); }); tick();
}
const many = i => SATS[i].n.replace(/y$/, 'ie') + 's';
const icons = {}, icon = (k, f) => icons[k] || (icons[k] = f());
const set = (e, t) => { if (e && e.textContent !== t) e.textContent = t; };
function tick() {
  set($('#cred'), fmt(S.cr)); set($('#rate'), rate ? fmt(rate) + ' a second' : ''); set($('#gems'), String(S.gems)); const b = $('#buff'); b.hidden = boost <= 0; if (boost > 0) set(b, '×5 pay for ' + Math.ceil(boost) + 's'); const T = techs(), ok = {};
  pg.querySelectorAll('.buy').forEach(e => { const [a, x] = (e.dataset.a || '').split(':'); let y = false; if (a === 'buy') { const k = amount(+x), c = costN(+x, k); y = c <= S.cr; const s = fmt(c); if (e.dataset.s !== s + k) { e.dataset.s = s + k; e.innerHTML = `${s}<small>${S.n[+x] ? 'Launch' : 'First launch'}${k > 1 ? ' ×' + k : ''}</small>`; } } else if (a === 'tech') { const t = T.find(o => o.id === x); y = t && t.ok && t.c <= S.cr; } else if (a === 'pod') y = S.gems >= (x === '1' ? 25 : 225); else if (a === 'perk') y = S.dust >= pCost(S.perk, PERK.find(o => o.id === x)); else if (a === 'dark') y = S.dm >= pCost(S.dark, DARK.find(o => o.id === x)); else if (a === 'warp') y = dustGain() > 0; else if (a === 'fall') y = dmGain() > 0; else if (a === 'bang') y = ecGain() > 0; else if (a === 'best') y = true; else return; e.classList.toggle('ok', !!y); });
  if (cur === 'warp') { const d = dustGain(); set($('#wg'), d ? '+' + fmt(d) + ' stardust' : fmt(S.run) + ' / 100M'); }
  ok.tech = T.some(t => t.ok && t.c <= S.cr); ok.crew = S.gems >= 25; ok.warp = dustGain() >= Math.max(10, S.dustT * .5) || dmGain() > Math.max(4, S.dmT * .4) || ecGain() > 0; document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('dot', !!ok[b.dataset.t] && cur !== b.dataset.t));
}
function toast(s, good) { const t = $('#toasts'), e = document.createElement('div'); e.className = 'toast' + (good ? ' ok' : ''); e.textContent = s; t.append(e); while (t.children.length > 2) t.firstChild.remove(); setTimeout(() => e.remove(), 3200); }
let back; function box(h) { if ($('#ov').hidden) back = document.activeElement; $('#box').innerHTML = h; $('#ov').hidden = false; const b = $('#box .buy'); if (b) b.focus({ preventScroll: true }); } function closeOv() { $('#ov').hidden = true; if (back && back.isConnected) back.focus({ preventScroll: true }); }
const ask = (h, p, a, y) => box(`<h2>${h}</h2><p>${p}</p><div class="acts">${btn('close', 'Not yet', '', 'big')}${btn(a, y, '', 'ok big')}</div>`);
function act(s) {
  const [a, x] = s.split(':');
  if (a === 'buy') buy(+x); if (a === 'mode') { S.mode = x === 'max' ? x : +x; show(); } if (a === 'qm') { S.qm = !S.qm; show(); } if (a === 'tech') { const t = techs().find(o => o.id === x); if (t && t.ok) research(x, t.c); } if (a === 'pod') pod(+x); if (a === 'perk' || a === 'dark') perkBuy(a, x); if (a === 'close') closeOv(); if (a === 'best') { autoCrew(); chord(3, 5); show(); }
  if (a === 'warp' && dustGain()) ask('Leave ' + PLANETS[S.planet % 8].n + '?', `You arrive at ${PLANETS[(S.planet + 1) % 8].n} with ${fmt(dustGain())} more stardust, worth +${fmt(dustGain() * 2)}% on everything.`, 'warp!', 'Warp'); if (a === 'warp!') warp();
  if (a === 'fall' && dmGain()) ask('Collapse the galaxy?', `All stardust${D('etern') ? '' : ' and its perks'} turn into ${dmGain()} dark matter.`, 'fall!', 'Collapse'); if (a === 'fall!') collapse(); if (a === 'bang' && ecGain()) ask('Light the fuse?', 'Fleet, stardust and dark matter all go. Crew and crystals stay.', 'bang!', 'Big Bang'); if (a === 'bang!') bang();
  if (a === 'snd' || a === 'mus') { S[a] = !S[a]; show(); } if (a === 'reset') ask('Erase everything?', 'This cannot be undone.', 'reset!', 'Erase'); if (a === 'reset!') { wiping = true; localStorage.removeItem(KEY); localStorage.removeItem('spaceidle_save_v1'); location.reload(); }
  if (a === 'cm') { const K = crewOf(x); box(`<h2>${K.n}</h2><p>Which ring should ${K.n} captain?</p>` + SATS.map((s, i) => S.n[i] || i <= topRing() + 1 ? `<div class="set">${s.n}${S.asg[i] ? ` <small style="color:var(--dim)">${crewOf(S.asg[i]).n}</small>` : ''}<button data-a="put:${x}:${i}">${S.asg[i] === x ? 'Here now' : 'Assign'}</button></div>` : '').join('') + `<div class="acts">${btn('close', 'Done', '', 'ok big')}</div>`); $('#box').prepend(face(K, 340)); }
  if (a === 'put') { const i = +s.split(':')[2], o = S.asg.indexOf(x); if (o >= 0) S.asg[o] = S.asg[i]; S.asg[i] = x; calc(); chord(3, 6); closeOv(); show(); }
}
let hold = 0, held = false; const stopHold = () => { clearInterval(hold); hold = 0; };
document.addEventListener('pointerdown', e => { audio(); held = false; stopHold(); const b = e.target.closest('[data-a^="buy:"]'); if (b) { const a = b.dataset.a, t0 = Date.now(); hold = setInterval(() => { if (Date.now() - t0 > 380) { held = true; act(a); } }, 90); } });
['pointerup', 'pointercancel', 'blur'].forEach(n => window.addEventListener(n, stopHold));
document.addEventListener('click', e => { const b = e.target.closest('[data-a],[data-t]'); if (!b) return; if (b.dataset.t) return tab(b.dataset.t); if (held) { held = false; return; } if (b.dataset.a) act(b.dataset.a); });
$('#ov').addEventListener('click', e => { if (e.target === $('#ov')) closeOv(); });
const point = e => { const b = cv.getBoundingClientRect(), x = e.clientX - b.left - cx, y = (e.clientY - b.top - cy) / TILT; if (Math.hypot(x, y) < planetR * .35) return; aim = Math.atan2(y, x); idle = 0; };
cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch (x) { } point(e); }); cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons) point(e); });
const down = {}, dirs = () => keyDir = (down.r ? 1 : 0) - (down.l ? 1 : 0), side = e => ({ KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' })[e.code];
addEventListener('keydown', e => { audio(); if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Escape') return closeOv(); if (!$('#ov').hidden) return; const s = side(e); if (s) { down[s] = 1; dirs(); e.preventDefault(); } const n = +e.key; if (n >= 1 && n <= 8) buy(n - 1); if (e.code === 'KeyM') { S.snd = !S.snd; S.mus = S.snd; toast(S.snd ? 'Sound on' : 'Sound off'); if (cur === 'more') show(); } });
addEventListener('keyup', e => { const s = side(e); if (s) { down[s] = 0; dirs(); } }); addEventListener('blur', () => { down.l = down.r = 0; dirs(); });

/* ================= drawing ================= */
function drawRing(i, back) { const r = ringR(i), n = S.n[i]; if (r > RX + 40 || (!n && i > topRing() + 1)) return; g.beginPath(); g.ellipse(cx, cy, r, r * TILT, 0, back ? Math.PI : 0, back ? TAU : Math.PI); g.lineWidth = n ? 1.3 : 1; g.strokeStyle = n ? rgba(SATS[i].c, back ? .22 : .42) : 'rgba(170,200,205,.16)'; if (!n) g.setLineDash([3, 7]); g.stroke(); g.setLineDash([]); }
function drawSats(back) {
  const base = clamp(RX / view * .82, 17, 46); for (let i = 0; i < 8; i++) { const n = S.n[i], v = Math.min(12, n); if (!v) continue; const r = ringR(i), T = Math.min(3, tierOf(n) >> 1), sz = Math.round(base * (1 + .06 * T)), im = sprite(i, T, sz); for (let k = 0; k < v; k++) { const a = phase[i] + k * TAU / v, s = Math.sin(a); if ((s < 0) !== back) continue; const x = px(r, a), y = py(r, a), z = sz * (1 + s * .17), c = charge[i][k]; g.globalAlpha = .38 + .62 * c; g.drawImage(im, x - z / 2, y - z / 2, z, z); g.globalAlpha = 1; if (c >= 1) { g.strokeStyle = rgba(SATS[i].c, .75); g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, z * .56, 0, TAU); g.stroke(); } else { g.strokeStyle = rgba(SATS[i].c, .55); g.lineWidth = 2; g.beginPath(); g.arc(x, y, z * .56, -Math.PI / 2, -Math.PI / 2 + c * TAU); g.stroke(); } } }
}
function drawBeam() {
  const w = beamW(), R = reach(), r0 = planetR * .9, hot = clamp(chain / 25, 0, 1), c = mix('#e9bd72', '#7fe0bd', hot), a = boost > 0 ? '#ffd36b' : c; const G = g.createRadialGradient(cx, cy, r0 * .6, cx, cy, R); const al = idle < 2.5 || keyDir ? 1 : .55; G.addColorStop(0, rgba(a, .75 * al)); G.addColorStop(.7, rgba(a, .26 * al)); G.addColorStop(1, rgba(a, 0)); g.fillStyle = G; g.beginPath(); g.moveTo(cx, cy); for (let k = -4; k <= 4; k++) g.lineTo(px(R, beam + w * k / 4), py(R, beam + w * k / 4)); g.closePath(); g.fill();
  g.strokeStyle = rgba('#fff6e2', .8 * al); g.lineWidth = 1.5; g.beginPath(); g.moveTo(px(r0, beam), py(r0, beam)); g.lineTo(px(R * .96, beam), py(R * .96, beam)); g.stroke();
}
function visitor(o, fn, back) { const y = o.py; if ((y < 0) !== back) return; g.save(); g.translate(cx + o.px, cy + y * TILT); fn(o); g.restore(); }
function drawVisitors(back) {
  for (const o of rocks) visitor(o, () => { g.rotate(clock * .6 + o.seed); g.beginPath(); for (let k = 0; k < 9; k++) { const a = k / 9 * TAU, r = o.s * (1 + .22 * Math.sin(k * 2.7 + o.seed)); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fillStyle = o.hot ? '#ffd0a0' : '#a08470'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#2d211d'; g.stroke(); g.fillStyle = '#6d574b'; g.beginPath(); g.arc(o.s * .3, -o.s * .2, o.s * .25, 0, TAU); g.arc(-o.s * .35, o.s * .3, o.s * .18, 0, TAU); g.fill(); }, back);
  if (comet && (Math.sin(comet.a) < 0) === back) { const o = comet; for (let k = 16; k >= 0; k--) { const a = o.a - o.d * k * .035; g.globalAlpha = (1 - k / 17) * .7; g.fillStyle = k ? '#ffd36b' : '#fffbe8'; g.beginPath(); g.arc(px(o.r, a), py(o.r, a), 9 * (1 - k / 20), 0, TAU); g.fill(); } g.globalAlpha = 1; }
  if (ufo && (Math.sin(ufo.a) < 0) === back) { const o = ufo, x = px(o.r, o.a), y = py(o.r, o.a) + Math.sin(clock * 4) * 2; g.save(); g.translate(x, y); if (o.hot) g.translate(rand(-1.5, 1.5), rand(-1.5, 1.5)); g.lineWidth = 2; g.strokeStyle = '#10262e'; g.fillStyle = 'rgba(255,141,122,.16)'; g.beginPath(); g.ellipse(0, 0, 44, 30, 0, 0, TAU); g.fill(); g.fillStyle = '#bfeaf5'; g.beginPath(); g.arc(0, -4, 10, Math.PI, 0); g.fill(); g.stroke(); g.fillStyle = '#6cbf5a'; g.beginPath(); g.arc(0, -5, 5, 0, TAU); g.fill(); g.fillStyle = '#10262e'; g.fillRect(-3, -6, 2, 3); g.fillRect(1, -6, 2, 3); g.fillStyle = o.hot ? '#ffd0c6' : '#ff8d7a'; g.beginPath(); g.ellipse(0, 1, 21, 7, 0, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#ffe9a8'; for (let k = -2; k < 3; k++) { g.beginPath(); g.arc(k * 7, 2 - Math.abs(k) * .6, 1.7, 0, TAU); g.fill(); } g.fillStyle = '#10262e'; g.fillRect(-20, 13, 40, 4); g.fillStyle = '#7fe0bd'; g.fillRect(-20, 13, 40 * o.hp, 4); g.restore(); }
}
let globe, globeT = 0;
function draw() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.drawImage(stars, 0, 0, W, H); if (shake > 0) g.translate(rand(-4, 4) * shake * 3, rand(-4, 4) * shake * 3);
  const want = Math.max(3, Math.min(8, topRing() + 2)); view += (want - view) * .06; planetR = RX * lerp(.36, .235, (view - 3) / 5); const back = Math.sin(beam) < 0;
  for (let i = 0; i < 8; i++) drawRing(i, true); if (back) drawBeam(); drawSats(true); drawVisitors(true);
  const A = PLANETS[S.planet % 8].atm, R = planetR, hg = g.createRadialGradient(cx, cy, R * .94, cx, cy, R * 1.28); hg.addColorStop(0, rgba(A, .5)); hg.addColorStop(.3, rgba(A, .15)); hg.addColorStop(1, rgba(A, 0)); g.fillStyle = hg; g.beginPath(); g.arc(cx, cy, R * 1.28, 0, TAU); g.fill();
  if (!globe || globeT-- <= 0) { globe = sphere(tex, 1 - rot % 1, clamp(S.n.reduce((a, b) => a + b, 0) / 150, .06, 1), A); globeT = q < .8 ? 3 : 1; } g.drawImage(globe, cx - R, cy - R, R * 2, R * 2);
  for (let i = 0; i < 8; i++) drawRing(i, false); if (!back) drawBeam(); drawSats(false); drawVisitors(false);
  for (const p of parts) { const k = p.t / p.l; let x, y; if (p.home) { const e = k * k; x = lerp(p.x0, cx, e); y = lerp(p.y0, cy, e); } else { x = p.x + p.vx * p.t; y = p.y + p.vy * p.t; } g.globalAlpha = 1 - k * .7; g.fillStyle = p.c; g.beginPath(); g.arc(x, y, p.home ? 3.2 : 2.6 * (1 - k * .5), 0, TAU); g.fill(); } g.globalAlpha = 1;
  g.textAlign = 'center'; g.lineJoin = 'round'; for (const f of floats) { const l = f.big ? 1.5 : .85, k = f.t / l; g.globalAlpha = k > .6 ? (1 - k) / .4 : 1; g.font = `600 ${f.big ? 19 : 14}px Jost,sans-serif`; g.lineWidth = 3.5; g.strokeStyle = '#07141acc'; const y = f.y - 26 * (1 - (1 - k) ** 2), x = clamp(f.x, 40, W - 40); g.strokeText(f.s, x, y); g.fillStyle = f.c; g.fillText(f.s, x, y); } g.globalAlpha = 1;
  if (chain > 2) { const s = clamp(R * .62, 26, 52) * (1 + chainPop * .12); g.font = `700 ${s}px Jost,sans-serif`; g.lineWidth = 6; g.strokeStyle = '#07141ab0'; g.strokeText(chain, cx, cy + s * .2); g.fillStyle = chain >= 25 ? '#7fe0bd' : '#fff6e2'; g.fillText(chain, cx, cy + s * .2); g.font = `600 ${s * .36}px Jost,sans-serif`; g.lineWidth = 4; const t = '×' + chainMul(chain).toFixed(2); g.strokeText(t, cx, cy + s * .66); g.fillStyle = '#e9bd72'; g.fillText(t, cx, cy + s * .66); }
  if (fx) { const k = fx.t / fx.l; if (fx.k === 'warp' && k < .75) { g.strokeStyle = '#dff6ff'; for (let i = 0; i < 70; i++) { const a = i * 2.399, r = ((i * 37 % 100) / 100 + k * 2.2) % 1 * Math.max(W, H) * .75, l = 20 + r * .5 * (1 - k); g.globalAlpha = .8 * (1 - k / .75); g.lineWidth = 1 + r / 260; g.beginPath(); g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.lineTo(cx + Math.cos(a) * (r + l), cy + Math.sin(a) * (r + l)); g.stroke(); } } g.globalAlpha = Math.max(0, 1 - k * (fx.k === 'warp' ? 1.8 : 1.1)); g.fillStyle = fx.k === 'fall' ? '#0a0612' : '#fffaf0'; g.fillRect(-20, -20, W + 40, H + 40); g.globalAlpha = 1; if (fx.k !== 'warp') { g.strokeStyle = fx.k === 'fall' ? '#c78fe0' : '#ffd36b'; g.lineWidth = 8 * (1 - k); g.beginPath(); g.arc(cx, cy, (fx.k === 'fall' ? 1 - k : k) * W * .7, 0, TAU); g.stroke(); } }
}

/* ================= loop ================= */
let last = 0, uiT = 0, saveT = 0, slow = 0, frames = 0;
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; if (document.hidden) return; const dt = clamp(raw, 0, .1); step(dt); draw(); music(dt); if ((uiT -= dt) <= 0) { uiT = .12; tick(); } if ((saveT += dt) > 10) { saveT = 0; save(); }
  if (raw < .25 && lvl < 2) { slow += raw; if (++frames >= 50) { if (slow / frames > .0215) { q = RES[++lvl]; resize(); try { localStorage.setItem('orbitalFortune.q', lvl); } catch (e) { } frames = -20; } else frames = 0; slow = 0; } }
}
function offline(sec) { sec = Math.min(sec, (D('sleep') ? 24 : 8) * 3600); if (sec < 60 || !rate) return; const v = rate * sec * (S.tech.o1 ? .75 : .5); earn(v); box(`<h2>While you were away</h2><p>Your fleet kept flying for ${time(sec)} and earned</p><p style="font-size:44px;font-weight:600;color:var(--brass);line-height:1.3">${fmt(v)}</p><div class="acts">${btn('close', 'Collect', '', 'ok big')}</div>`); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); stopHold(); if (AC) AC.suspend(); } else { if (AC) AC.resume(); last = performance.now(); offline((Date.now() - S.t) / 1000); show(); } }); addEventListener('pagehide', save); addEventListener('resize', resize);
load(); calc(); resize(); newPlanet(); checkGoals(); for (let i = 0; i < 8; i++) charge[i].fill(.7); show(); tut(); offline((Date.now() - S.t) / 1000);
if (S.welcome) { delete S.welcome; box(`<h2>Orbital Fortune is rebuilt</h2><p>New orbits, a beam you aim yourself, and a real crew. From your old game you keep ${S.gems} crystals, ${S.dustT} stardust, ${S.dmT} dark matter and ${Object.keys(S.crew).length} crew.</p><div class="acts">${btn('close', 'Take off', '', 'ok big')}</div>`); save(); }
if (document.fonts) document.fonts.ready.then(() => show());
requestAnimationFrame(t => { last = t; frame(t); });
window.__OF = { get S() { return S; }, step, draw, buy, act, calc, tab, show, techs, cost1, dustGain, dmGain, ecGain, resize, aim(a) { aim = a; idle = 0; }, set rockT(v) { rockT = v; }, set cometT(v) { cometT = v; }, set ufoT(v) { ufoT = v; }, get rate() { return rate; }, get chain() { return chain; }, get beam() { return beam; }, get ufo() { return ufo; }, get comet() { return comet; }, get rocks() { return rocks; } };
