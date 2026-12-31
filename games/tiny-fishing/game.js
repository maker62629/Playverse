'use strict';
(() => {
const $ = id => document.getElementById(id), cv = $('c'), g = cv.getContext('2d', { alpha: false });
const rand = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, pick = a => a[Math.random() * a.length | 0];
const COIN = '<i class="coin"></i>', PRL = '<i class="prl"></i>';
function fmt(n) { n = Math.floor(n); if (n < 1e4) return n.toLocaleString('en-US'); const u = ['K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx']; let i = -1; while (n >= 1000 && i < u.length - 1) { n /= 1000; i++; } return (n < 100 ? n.toFixed(1).replace(/\.0$/, '') : Math.floor(n)) + u[i]; }

/* ================= progress ================= */
const KEY = 'tinyFishing.v2', OLD = 'tinyFishing.v1';
const UP = {
  line:   { n: 'Line',   v: l => Math.round(16 * Math.pow(1.125, l) + l * 3), show: v => v + ' m', cost: l => 8 * Math.pow(1.49, l), max: 36, ic: '<path d="M14 3v18M8 16l6 7 6-7" fill="none" stroke="#1c8fb8" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>' },
  basket: { n: 'Basket', v: l => 3 + l, show: v => v + ' fish', cost: l => 12 * Math.pow(1.76, l), max: 27, ic: '<path d="M4 11h20l-3 12H7z" fill="#e6a35c" stroke="#8a5423" stroke-width="2" stroke-linejoin="round"/><path d="M8 11a6 6 0 0 1 12 0M5 16h18" fill="none" stroke="#8a5423" stroke-width="2"/>' },
  hook:   { n: 'Hook',   v: l => 1 + l * .25, show: v => v.toFixed(2).replace(/0$/, '') + '× reach', cost: l => 30 * Math.pow(4.2, l), max: 10, ic: '<path d="M18 5v12a6 6 0 0 1-12 0v-3l4 3" fill="none" stroke="#14304a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="18" cy="5" r="2.6" fill="#ff6b4a"/>' },
  bait:   { n: 'Bait',   v: l => 1 + l * .12, show: v => '+' + Math.round((v - 1) * 100) + '% fish', cost: l => 45 * Math.pow(4, l), max: 10, ic: '<path d="M5 20c0-9 5-3 7-9s7-7 11-4" fill="none" stroke="#ff7d92" stroke-width="5" stroke-linecap="round"/><circle cx="21" cy="7" r="1.4" fill="#14304a"/>' },
  price:  { n: 'Fish stall', v: l => 1 + l * .15, show: v => v.toFixed(2).replace(/0$/, '') + '× cash', cost: l => 40 * Math.pow(1.85, l), max: 60, ic: '<path d="M4 13h20v11H4z" fill="#fff" stroke="#14304a" stroke-width="2"/><path d="M3 6h22l2 7H1z" fill="#ff6b4a" stroke="#14304a" stroke-width="2" stroke-linejoin="round"/><path d="M10 6l-1 7M18 6l1 7" stroke="#fff" stroke-width="3"/>' },
  heart:  { n: 'Tough line', v: l => 2 + l, show: v => v + ' hits', cost: l => 200 * Math.pow(18, l), max: 4, ic: '<path d="M14 24S3 17 3 10a6 6 0 0 1 11-3 6 6 0 0 1 11 3c0 7-11 14-11 14z" fill="#ff5d6e" stroke="#a52a3c" stroke-width="2"/>' },
};
const LURES = [
  { id: 'magnet', n: 'Magnet', cost: 25, d: l => `Nearby fish drift to your hook. Pull ${l * 20}%.` },
  { id: 'lucky', n: 'Lucky Feather', cost: 30, d: l => `Golden fish show up ${1 + l}× as often.` },
  { id: 'sinker', n: 'Heavy Sinker', cost: 30, d: l => `Sinks ${l * 5}% deeper and brushes off the first ${l > 2 ? 'two hits' : 'hit'}.` },
  { id: 'net', n: 'Spare Net', cost: 40, d: l => `Room for ${l * 2} more fish.` },
  { id: 'twin', n: 'Twin Hook', cost: 50, d: l => `${l * 6}% of catches bring a friend that needs no room.` },
  { id: 'blade', n: 'Showman', cost: 35, d: l => `Tossed fish you tap pay +${50 + l * 20}% instead of +50%.` },
];
const HULLS = [['#ff5a4d', 'Tomato', 0], ['#2f9d8f', 'Seaweed', 20], ['#f4b400', 'Banana', 20], ['#7a5cd6', 'Grape', 40], ['#23384f', 'Midnight', 40], ['#ff9ec4', 'Bubblegum', 60]];
let S = fresh();
function fresh() { return { v: 2, money: 0, pearls: 0, lv: { line: 0, basket: 0, hook: 0, bait: 0, price: 0, heart: 0 }, spot: 0, open: 1, found: {}, big: {}, gold: {}, tank: [], slots: 3, lures: {}, on: [], slot2: false, hull: 0, hulls: [0], orders: [], casts: 0, best: 0, done: 0, muted: false, last: Date.now(), logNew: false }; }
function save() { S.last = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const d = JSON.parse(raw), f = fresh(); S = Object.assign(f, d); S.lv = Object.assign(fresh().lv, d.lv); S.tank = S.tank.filter(i => SP[i]); return; }
    const o = JSON.parse(localStorage.getItem(OLD) || 'null'); if (o && o.lv) importOld(o);
  } catch (e) {}
}
/* the first version of the game: keep line, basket, money and pearls for what was logged */
function importOld(o) {
  const od = 20 + (o.lv.depth | 0) * 8; while (S.lv.line < 36 && UP.line.v(S.lv.line) < od) S.lv.line++;
  S.lv.basket = clamp(o.lv.fish | 0, 0, 14); S.lv.hook = clamp((o.lv.hook | 0) >> 1, 0, 6); S.lv.bait = clamp((o.lv.density | 0) >> 1, 0, 5); S.lv.price = clamp(o.lv.sell | 0, 0, 14);
  S.money = clamp(+o.money || 0, 0, 5e6); S.pearls = 10 + 4 * Object.keys(o.found || {}).length; S.muted = !!o.muted; S.casts = 1;
  while (S.open < 5 && od > SPOTS[S.open - 1].max * 1.15) { S.found[SPOTS[S.open - 1].legend.id] = 1; S.open++; } S.spot = S.open - 1;
  setTimeout(() => toast('Welcome back! Your old boat and gear came along.', 'g', 5000), 900);
}
const val = k => UP[k].v(S.lv[k]), cost = k => Math.round(UP[k].cost(S.lv[k])), spot = () => SPOTS[S.spot], lure = id => S.on.includes(id) ? (S.lures[id] || 0) : 0;
const cap = () => val('basket') + lure('net') * 2 + bonusCap, depthMax = () => Math.min(spot().max, Math.round(val('line') * (1 + lure('sinker') * .05)));
const starsOf = id => { const n = S.found[id] || 0; return SP[id].leg ? (n >= 5 ? 3 : n >= 2 ? 2 : n ? 1 : 0) : n >= 60 ? 3 : n >= 15 ? 2 : n >= 3 ? 1 : 0; };
const spotFull = i => SPOTS[i].fish.every(f => S.found[f.id]);
const worth = (sp, size = 1, gold) => sp.v * size * val('price') * (1 + .1 * starsOf(sp.id)) * (spotFull(sp.spot) ? 1.25 : 1) * (gold ? 8 : 1);
const tankRate = () => S.tank.reduce((a, id) => a + SP[id].v * (SP[id].leg ? .5 : 1) * (1 + .1 * starsOf(id)) * val('price') * .5, 0);   // per minute
const slotCost = () => Math.round(150 * Math.pow(6, S.slots - 3));

/* ================= sound ================= */
let AC = null, mus = 0, musN = 0;
function ac() { if (!AC) try { AC = new (window.AudioContext || webkitAudioContext)(); } catch (e) {} if (AC && AC.state === 'suspended') AC.resume(); return AC; }
function tone(f, f2, d, type = 'sine', v = .1, at = 0) { if (S.muted || !AC) return; const t = AC.currentTime + at, o = AC.createOscillator(), a = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2 !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + d); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + .008); a.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(a).connect(AC.destination); o.start(t); o.stop(t + d + .02); }
let nbuf; function noise(d, v, f, at = 0) { if (S.muted || !AC) return; if (!nbuf) { nbuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const x = nbuf.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; } const t = AC.currentTime + at, s = AC.createBufferSource(), b = AC.createBiquadFilter(), a = AC.createGain(); s.buffer = nbuf; s.loop = true; b.type = 'lowpass'; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f * .3, t + d); a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(b).connect(a).connect(AC.destination); s.start(t); s.stop(t + d); }
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24], nt = n => 261.6 * Math.pow(2, n / 12);
const FX = {
  splash: () => { noise(.5, .22, 2600); tone(300, 90, .25, 'sine', .1); }, hook: n => { const f = nt(SCALE[Math.min(10, n)]); tone(f, f, .22, 'triangle', .13); tone(f * 2, f * 2, .12, 'sine', .05, .03); },
  full: () => [0, 4, 7, 12].forEach((n, i) => tone(nt(n + 5), nt(n + 5), .2, 'triangle', .1, i * .06)), pearl: () => { tone(1250, 1700, .12, 'sine', .07); }, hit: () => { tone(190, 60, .3, 'square', .08); noise(.2, .2, 900); },
  coin: i => { const f = 780 * Math.pow(1.03, i % 14); tone(f, f, .07, 'square', .03); tone(f * 1.5, f * 1.5, .16, 'square', .03, .05); }, slice: () => { noise(.12, .12, 6000); tone(900, 1900, .12, 'triangle', .1); },
  buy: () => { tone(420, 640, .12, 'triangle', .12); tone(840, 840, .16, 'sine', .07, .08); }, no: () => tone(170, 130, .16, 'square', .05), win: () => [0, 4, 7, 12, 16, 19].forEach((n, i) => tone(nt(n), nt(n), .4, 'triangle', .11, i * .09)), reel: () => tone(1300, 900, .025, 'square', .018), snap: () => { tone(1400, 100, .25, 'sawtooth', .1); noise(.15, .2, 5000); }, tap: () => tone(520, 520, .05, 'sine', .06),
};
function music(dt) { if (!AC || S.muted || document.hidden) return; mus -= dt; if (mus > 0) return; const deep = state === 'down' || state === 'up', chord = [[0, 7, 16], [9, 16, 24], [5, 12, 21], [7, 14, 23]][(musN >> 3) % 4], b = musN % 8; mus = deep ? .3 : .36; const o = spot().night ? -5 : 0; if (b === 0) tone(nt(chord[0] - 24 + o), nt(chord[0] - 24 + o), 1.6, 'triangle', .05); if ((musN * 7 + (musN >> 3)) % 5 < 3) { const f = nt(chord[(musN * 5) % 3] - (deep ? 12 : 0) + o); tone(f, f, .8, 'sine', .028); } musN++; }

/* ================= world ================= */
let W, H, DPR = 1, k = 1, VW, VH, HL, T = 0, lvl = 0; try { lvl = clamp(+localStorage.getItem('tinyFishing.q') || 0, 0, 3); } catch (e) { }
let quality = lvl ? 0 : 1; const RES = [1.75, 1, .8, .62];
let state = 'shore', hx = 0, hy = 20, hv = 0, tx = 0, camY = 0, fish = [], haz = [], pearls = [], parts = [], pops = [], bubbles = [], flyers = [], queue = [], tossT = 0, caught = [], hearts = 2, maxHearts = 2, bonusCap = 0, streak = 0, lastSp = null, charge = -1, perfect = false, L = 3000, ppm = 30, D = 20, shield = 0, inv = 0, shake = 0, hitStop = 0, fight = null, chest = null, gotPearls = 0, tossN = 0, resT = 0, tut = '';
const cap0 = 640;
const dOf = y => Math.max(0, y / ppm);
function setCast() { D = depthMax() * (perfect ? 1.12 : 1); D = Math.min(D, spot().max); L = 2100 + 270 * Math.sqrt(D); ppm = L / D; }
const surfWave = x => Math.sin(x * .02 + T * 1.7) * 4 + Math.sin(x * .047 - T * 2.3) * 2;
const fromShore = () => -VH * .47;
function makeFish(sp, x, y, dir, gold) { return { sp, x, y, dir, spd: rand(26, 62) * (sp.len > 100 ? 1.2 : 1), size: gold ? 1.12 : Math.random() < .07 ? rand(1.35, 1.6) : rand(.85, 1.15), gold, ph: rand(0, 9), a: 1 }; }
function band(sp) { const m = SPOTS[sp.spot].max; return [m * sp.i * .115, m * (sp.i * .115 + .32)]; }
function pickSp(d) { const c = spot().fish.filter(f => { const [a, b] = band(f); return d >= a && (d <= b || f.i === 6); }); return c.length ? pick(c) : spot().fish[0]; }
function populate(from) {
  const area = HL * 2 / 560, step = 108 / (val('bait') * Math.pow(area, .6)), goldP = .012 * (1 + lure('lucky'));
  let y = from; while (y < L - 60) {
    const sp = pickSp(dOf(y)), school = sp.len < 60 && Math.random() < .42 ? 2 + (Math.random() * 4 | 0) : 1, dir = Math.random() < .5 ? -1 : 1, x = rand(-HL, HL), s = rand(26, 62);
    for (let i = 0; i < school; i++) { const f = makeFish(sp, x - dir * (i * sp.len * .8 + rand(0, 14)), y + rand(-1, 1) * 30 * (i ? 1 : 0), dir, Math.random() < goldP); f.spd = s; fish.push(f); }
    y += step * (.6 + school * .55) * rand(.7, 1.3);
  }
}
function shoreWorld() { setCast(); fish = []; haz = []; pearls = []; chest = null; const sv = L; L = 640; populate(70); L = sv; }
function buildDive() {
  populate(640);
  const lvl = S.spot; for (let y = 760; y < L - 200; y += rand(250, 460) * (D < 30 ? 1.7 : 1) / (1 + lvl * .07)) haz.push({ x: rand(-HL * .85, HL * .85), y, r: 25, dir: Math.random() < .5 ? -1 : 1, spd: rand(18, 60), ph: rand(0, 9), k: spot().haz });
  let y = 420; while (y < L - 220) { const n = 4 + (Math.random() * 4 | 0), x0 = rand(-HL * .7, HL * .7), amp = rand(-150, 150), kind = Math.random(); for (let i = 0; i < n; i++) { const t = i / (n - 1); pearls.push({ x: clamp(x0 + (kind < .5 ? amp * t : Math.sin(t * Math.PI) * amp), -HL + 30, HL - 30), y: y + i * 44 }); } y += n * 44 + rand(260, 560); }
  if (Math.random() < .55) { const p = rand(.35, .8) * L; pearls.push({ x: rand(-HL * .6, HL * .6), y: p, bag: 1 }); }
  const lg = spot().legend, ld = spot().max * .8; if (D >= ld && (!S.found[lg.id] || Math.random() < .3)) { const f = makeFish(lg, rand(-HL * .4, HL * .4), L - 330, 1, false); f.size = 1; f.spd = 40; fish.push(f); legendHint = true; } else legendHint = false;
  if (D >= spot().max * .98) chest = { x: rand(-HL * .5, HL * .5), y: L + 8, open: 0 };
}
let legendHint = false;

/* ---------- flow ---------- */
const openSheet = () => !$('sheet').hidden;
function cast(pow) {
  if (state !== 'shore' || openSheet()) return; ac();
  perfect = pow >= .78 && pow <= .97; setCast(); buildDive(); state = 'down'; hv = perfect ? 620 : 260; hx = 0; tx = 0; hy = 4; caught = []; bonusCap = 0; streak = 0; lastSp = null; gotPearls = 0; maxHearts = hearts = val('heart'); shield = lure('sinker') > 2 ? 2 : lure('sinker') ? 1 : 0; inv = 0;
  document.body.classList.add('away'); $('run').hidden = false; FX.splash(); splash(0, 14); if (perfect) { pop(0, 60, 'PERFECT CAST +12%', '#ffe27a', 30); track('perfect', 1); }
  if (legendHint) setTimeout(() => toast('Something huge is down there…', 'g', 2600), 700); runUI();
}
function turn(early) { if (state !== 'down') return; state = 'up'; hv = -40; inv = 1; if (early) toast('Line snagged! Reeling in early.'); else { track('depth', Math.round(D)); for (let i = 0; i < 14; i++) parts.push({ x: hx + rand(-30, 30), y: L + 20, vx: rand(-70, 70), vy: rand(-110, -20), g: 60, r: rand(3, 8), l: 1, c: spot().wall[0] }); } }
function hookFish(f) {
  if (f.sp.leg) return startFight(f);
  f.on = true; caught.push(f); if (f.sp === lastSp) streak++; else { streak = 1; lastSp = f.sp; } f.mult = Math.min(3, 1 + (streak - 1) * .25);
  FX.hook(Math.min(10, streak + 1)); if (streak > 1) pop(f.x, f.y - 26, streak + ' in a row  ×' + f.mult.toFixed(2).replace(/0$/, ''), '#fff', 17 + Math.min(streak, 8)); if (streak > 3) track('streak', streak);
  if (f.gold) { pop(f.x, f.y - 50, 'GOLDEN!', '#ffe27a', 30); FX.win(); } for (let i = 0; i < 6; i++) bub(f.x + rand(-9, 9), f.y + rand(-9, 9), rand(2, 5));
  if (Math.random() < lure('twin') * .06) { const c = Object.assign({}, f, { free: 1, ph: rand(0, 9) }); caught.push(c); pop(f.x, f.y + 26, 'Twin!', '#9ff', 20); }
  if (used() >= cap()) { FX.full(); pop(hx, hy - 60, 'BASKET FULL', '#b8ffcf', 28); } runUI();
}
const used = () => caught.reduce((a, f) => a + (f.free ? 0 : 1), 0);
function startFight(f) { fight = { f, t: 0, p: .25, ten: .3, run: 0, next: 1.2, hold: false }; state = 'fight'; FX.win(); shake = .5; }
function endFight(win) {
  const f = fight.f; fight = null; state = 'up'; hv = -60; pressing = false; f.gone = true; if (win) { f.on = true; f.mult = 1; f.free = 1; caught.unshift(f); gotPearls += 12; FX.win(); pop(hx, hy - 90, f.sp.n + ' landed!', '#ffe27a', 34); track('legend', 1); } else { fish = fish.filter(x => x !== f); FX.snap(); pop(hx, hy - 80, 'It got away…', '#ffd0d0', 28); }
}
function startToss() {
  state = 'toss'; hy = 0; tossT = .3; tossN = 0; queue = caught.slice().reverse(); flyers = []; FX.splash(); splash(hx, 24);
  haul = { sum: 0, n: 0, hits: 0, fresh: [], rec: null, by: {} };
  for (const f of caught) { const id = f.sp.id; f.cm = Math.round(f.sp.cm * Math.pow(f.size, 1.3)); if (!S.found[id]) { haul.fresh.push(f.sp.n); S.logNew = true; } const s0 = starsOf(id); S.found[id] = (S.found[id] || 0) + 1; if (starsOf(id) > s0 && s0) haul.star = f.sp.n; if (f.cm > (S.big[id] || 0)) { if (S.big[id]) haul.rec = `${f.sp.n}, ${f.cm} cm`; S.big[id] = f.cm; } if (f.gold) { S.gold[id] = 1; track('gold', 1); } track('catch', 1, id); }
  S.pearls += gotPearls; if (gotPearls) track('pearls', gotPearls); if (!queue.length) finish(); hud();
}
let haul = null;
function cash(fl, tapped) {
  if (fl.dead) return; fl.dead = true; const f = fl.f, m = tapped ? 1.5 + lure('blade') * .2 : 1, v = Math.max(1, Math.round(worth(f.sp, f.size, f.gold) * (f.mult || 1) * m)); S.money += v; haul.sum += v; haul.n++; const b = haul.by[f.sp.id] || (haul.by[f.sp.id] = { n: 0, v: 0 }); b.n++; b.v += v;
  if (tapped) { haul.hits++; FX.slice(); track('tap', 1); } FX.coin(haul.n); pop(fl.x, fl.y, '+' + fmt(v), tapped ? '#ffe27a' : '#fff', (tapped ? 27 : 21) + (f.sp.leg ? 14 : 0));
  for (let i = 0; i < (tapped ? 12 : 6); i++) { const a = rand(0, TAU), s = rand(60, 260); parts.push({ x: fl.x, y: fl.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 340, r: rand(3, 6), l: rand(.4, .8), c: tapped ? '#ffd23f' : '#fff', coin: tapped }); } hud(1);
}
function finish() {
  state = 'result'; resT = 0; S.casts++; const best = haul.sum > S.best && S.casts > 2; S.best = Math.max(S.best, haul.sum); track('haul', haul.sum);
  const el = $('haul'), by = Object.entries(haul.by).sort((a, b) => b[1].v - a[1].v).slice(0, 8), li = [];
  if (best) li.push('<b>New best haul!</b>'); if (haul.fresh.length) li.push('New in the log: <b>' + haul.fresh.join(', ') + '</b>'); else if (haul.rec) li.push('Biggest yet: <b>' + haul.rec + '</b>'); if (haul.star) li.push('<b>' + haul.star + '</b> earned a star');
  if (gotPearls) li.push(`<b>+${gotPearls}</b> pearls`); if (!haul.n) li.push('Steer into fish on the way up'); el.innerHTML = `<div class="amt">${haul.n ? '+' + fmt(haul.sum) : 'No bites'}</div><div class="fishes"></div>` + li.map(x => `<div class="li">${x}</div>`).join('');
  by.forEach(([id, b]) => { const s = document.createElement('span'); s.append(portrait(id, 52, 34)); s.append('×' + b.n); el.querySelector('.fishes').append(s); }); el.hidden = false; $('run').hidden = true; save();
}
function toShore() { state = 'shore'; caught = []; flyers = []; $('haul').hidden = true; document.body.classList.remove('away'); hx = 0; hy = 20; perfect = false; bonusCap = 0; shoreWorld(); refresh(); if (S.casts === 3) toast('Hold the cast button down and let go in the gold for a deeper cast.', '', 5200); const nx = SPOTS[S.open]; if (nx && S.found[SPOTS[S.open - 1].legend.id] && S.money >= nx.fare && !told) { told = true; toast(`You can sail to ${nx.name}. Open the map.`, 'g', 5000); } }
let told = false;

/* ---------- orders ---------- */
const OT = { catch: o => `Catch ${o.n} ${SP[o.id].n}`, haul: o => `Land a haul worth ${fmt(o.n)}`, tap: o => `Tap ${o.n} tossed fish`, pearls: o => `Collect ${o.n} pearls`, streak: o => `Hook ${o.n} of a kind in a row`, perfect: o => `Make ${o.n} perfect casts`, depth: o => `Reach ${o.n} m`, legend: () => `Land ${spot().legend.n}` };
const PEAK = { haul: 1, streak: 1, depth: 1 };
function newOrder() {
  const have = S.orders.map(o => o.t), d = depthMax(), av = spot().fish.filter(f => band(f)[0] < d * .8), c = ['catch', 'catch', 'haul', 'tap', 'pearls', 'streak', 'perfect'].filter(t => t === 'catch' || !have.includes(t)); if (d < spot().max * .95 && !have.includes('depth')) c.push('depth'); const t = pick(c), o = { t, p: 0 };
  const h = 1 + S.done * .03;
  if (t === 'catch') { const f = pick(av.slice(-4)); o.id = f.id; o.n = Math.round(rand(3, 6) + val('basket') * .35); if (S.orders.some(x => x.id === f.id)) return newOrder(); }
  if (t === 'haul') o.n = Math.max(15, Number((Math.max(S.best, 10, pick(av.slice(-3)).v * val('price') * val('basket') * .6) * rand(.8, 1.25)).toPrecision(2))); if (t === 'tap') o.n = Math.round(8 * h + rand(0, 6)); if (t === 'pearls') o.n = Math.round(20 + rand(0, 20)); if (t === 'streak') o.n = clamp(Math.round(3 + S.done / 12), 4, 7); if (t === 'perfect') o.n = 2 + (Math.random() * 3 | 0); if (t === 'depth') o.n = Math.min(spot().max, Math.round(val('line') * 1.3));
  o.r = Math.round(6 + rand(0, 4) + S.spot * 2 + (t === 'streak' || t === 'haul' ? 3 : 0)); return o;
}
function track(t, n, id) { for (const o of S.orders) if (!o.ok && o.t === t && (t !== 'catch' || o.id === id)) { o.p = PEAK[t] ? Math.max(o.p, n) : o.p + n; if (o.p >= o.n) { o.ok = 1; S.pearls += o.r; S.done++; toast(`Order done: ${OT[t](o)}  +${o.r} pearls`, 'g'); FX.win(); } } }
function fillOrders() { S.orders = S.orders.filter(o => !o.ok); if (S.casts > 0) while (S.orders.length < 3) S.orders.push(newOrder()); $('orders').innerHTML = S.orders.map(o => `<div class="ord"><div><span>${OT[o.t](o)}</span><u class="sm">${o.r}${PRL}</u></div><s><i style="width:${Math.min(100, o.p / o.n * 100)}%"></i></s></div>`).join(''); }

/* ================= update ================= */
const keys = {}; let pressing = false, ptr = { x: 0, y: 0, lx: 0, ly: 0 };
function bub(x, y, r) { if (bubbles.length < 60) bubbles.push({ x, y, r, w: rand(0, 6) }); }
function pop(x, y, s, c, z = 22) { pops.push({ x: clamp(x, -VW / 2 + 90, VW / 2 - 90), y, s, c, z, l: 1 }); if (pops.length > 26) pops.shift(); }
function splash(x, n) { for (let i = 0; i < n; i++) parts.push({ x: x + rand(-14, 14), y: 0, vx: rand(-150, 150), vy: rand(-380, -120), g: 900, r: rand(3, 7), l: rand(.5, .9), c: '#e9fbff' }); }
function hurt(h) {
  if (inv > 0) return; inv = 1.3; h.hit = .4; if (shield > 0) { shield--; pop(hx, hy - 50, 'Brushed off', '#cfe8ff', 22); FX.tap(); return; }
  FX.hit(); shake = .4; hitStop = .06; streak = 0; lastSp = null;
  if (state === 'down') { hearts--; runUI(); pop(hx, hy - 50, hearts ? 'Ouch!' : 'SNAGGED', '#ffb3b3', 26); if (hearts <= 0) turn(true); }
  else { const i = caught.findIndex(f => !f.free); if (i >= 0) { const f = caught.splice(i, 1)[0]; f.on = false; f.lost = 1; f.dir = Math.random() < .5 ? -1 : 1; f.spd = 260; pop(hx, hy - 50, f.sp.n + ' slipped off', '#ffb3b3', 22); fish.includes(f) || fish.push(f); } runUI(); }
}
function update(dt) {
  T += dt; music(dt); if (hitStop > 0) { hitStop -= dt; return; } shake = Math.max(0, shake - dt); inv = Math.max(0, inv - dt);
  S.money += tankRate() / 60 * dt; if (keys.l) tx -= 640 * dt; if (keys.r) tx += 640 * dt; tx = clamp(tx, -HL + 16, HL - 16);
  const reach = 15 * val('hook'), mag = lure('magnet');
  for (const f of fish) {
    if (f.on) continue; if (fight && fight.f === f) continue; f.x += f.dir * f.spd * dt; const m = HL + f.sp.len; if (f.x > m) f.x = -m; if (f.x < -m) f.x = m;
    if (state === 'up' && !f.lost && Math.abs(f.y - hy) < 130 && used() < cap()) {
      const dx = f.x - hx, dy = f.y + Math.sin(T * 1.6 + f.ph) * 5 - hy; if (mag && !f.sp.leg) { const d = Math.hypot(dx, dy); if (d < 130) { f.x -= dx / d * mag * 45 * dt; f.y -= dy / d * mag * 30 * dt; } }
      const l = f.sp.len * f.size, rx = l * .4 + reach, ry = l * (f.sp.k === 'fish' || f.sp.k === 'shark' || f.sp.k === 'eel' ? Math.max(.2, f.sp.h || .2) : .28) + reach; if (dx * dx / (rx * rx) + dy * dy / (ry * ry) < 1) { hookFish(f); if (state === 'fight') break; }
    } else if (f.sp.leg && state === 'up' && used() >= cap() && Math.hypot(f.x - hx, f.y - hy) < 90) { startFight(f); break; }
  }
  if (state === 'down' || state === 'up') for (const h of haz) { h.x += h.dir * h.spd * dt; if (Math.abs(h.x) > HL - 20) h.dir = -Math.sign(h.x); h.hit = Math.max(0, (h.hit || 0) - dt); if (Math.hypot(h.x - hx, h.y + Math.sin(T * 1.4 + h.ph) * 14 - hy) < h.r + 9) hurt(h); }
  let cam;
  if (state === 'shore') { cam = fromShore(); hx = 0; hy = 20 + surfWave(0); if (charge >= 0) charge += dt; }
  else if (state === 'down') {
    hx += (tx - hx) * Math.min(1, dt * 9); const top = 470 + Math.sqrt(D) * 13; hv += (top - hv) * Math.min(1, dt * 2.6); hy += hv * dt; if (Math.random() < dt * 16) bub(hx + rand(-5, 5), hy - 16, rand(2, 4));
    for (const p of pearls) if (!p.got && Math.abs(p.y - hy) < 60 && Math.hypot(p.x - hx, p.y - hy) < 30 + reach * .5) { p.got = 1; if (p.bag) { bonusCap += 2; pop(p.x, p.y, '+2 room', '#b8ffcf', 26); FX.full(); } else { gotPearls++; FX.pearl(); parts.push({ x: p.x, y: p.y, vx: 0, vy: -40, g: 0, r: 13, l: .3, c: '#ffe9f6' }); } runUI(); }
    if (hy >= L) { hy = L; if (chest && Math.abs(chest.x - hx) < 70) { chest.open = 1; const n = 8 + S.spot * 3; gotPearls += n; pop(chest.x, L - 60, `Treasure! +${n} pearls`, '#ffe27a', 30); FX.win(); } turn(); } cam = hy - VH * .4; depthUI();
  } else if (state === 'up') {
    hx += (tx - hx) * Math.min(1, dt * 9); const full = used() >= cap(), v = full ? 1500 : 300 + Math.sqrt(D) * 6.5; hv += (-v - hv) * Math.min(1, dt * (full ? 2 : 3)); hy += hv * dt; if (full && Math.random() < dt * 40) bub(hx + rand(-10, 10), hy + 20, rand(2, 5)); if (Math.random() < dt * 14) FX.reel();
    if (hy <= 0) startToss(); cam = hy - VH * .64; depthUI();
  } else if (state === 'fight') {
    const F = fight, f = F.f; F.t += dt; F.next -= dt; if (F.next <= 0) { if (F.run > 0) { F.run = 0; F.next = rand(1, 1.9); } else { F.run = 1; F.next = rand(.7, 1.15) + S.spot * .06; FX.hit(); } }
    F.ten += (pressing ? (F.run ? 1.25 : .42) : (F.run ? -.28 : -.62)) * dt; F.p += (pressing ? (F.run ? .05 : .2) : (F.run ? -.09 : -.045)) * dt; F.ten = Math.max(0, F.ten); if (pressing && Math.random() < dt * 22) FX.reel(); if (F.run) shake = Math.max(shake, .12);
    f.x += (hx + (F.run ? Math.sin(F.t * 9) * 60 : Math.sin(F.t * 2) * 20) + 40 - f.x) * Math.min(1, dt * 7); f.y += (hy + 80 + (1 - F.p) * 90 + (F.run ? 40 : 0) - f.y) * Math.min(1, dt * 4); if (F.ten >= 1) endFight(false); else if (F.p >= 1) endFight(true); else if (F.p <= 0) endFight(false); cam = hy - VH * .4;
  } else if (state === 'toss') {
    cam = -VH * .72; tossT -= dt; if (queue.length && tossT <= 0 && camY < -VH * .55) { const f = queue.shift(), n = caught.length; tossT = clamp(2.8 / n, .09, .3); const x = clamp(hx, -HL * .5, HL * .5) + rand(-70, 70), hgt = rand(.4, .62) * VH, G = 760, vy = -Math.sqrt(2 * G * hgt); flyers.push({ f, x, y: 0, vy, vx: (rand(-.4, .4) * Math.min(VW, 900) - x) / (2 * -vy / G) * 1.4, r: rand(0, 6), vr: rand(-5, 5) }); splash(x, 5); }
    for (const fl of flyers) { fl.vy += 760 * dt; fl.x += fl.vx * dt; fl.y += fl.vy * dt; fl.r += fl.vr * dt; if (fl.vy > 0 && fl.y > -20) cash(fl, false); } swipe(); flyers = flyers.filter(f => !f.dead); if (!queue.length && !flyers.length) finish();
  } else if (state === 'result') { cam = -VH * .6; resT += dt; if (resT > 3.4) toShore(); }
  camY += (cam - camY) * Math.min(1, dt * (state === 'toss' ? 4 : state === 'up' && hv < -900 ? 14 : 7));
  if (bubbles.length < 16 && camY > -VH * .5 && Math.random() < dt * 12) bub(rand(-HL, HL), Math.max(20, camY) + VH, rand(2, 5));
  for (const b of bubbles) { b.y -= (40 + b.r * 9) * dt; b.x += Math.sin(T * 3 + b.w) * .4; } bubbles = bubbles.filter(b => b.y > 4 && b.y > camY - 40);
  for (const p of parts) { p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.l -= dt; } parts = parts.filter(p => p.l > 0); for (const p of pops) { p.y -= 46 * dt; p.l -= dt * .85; } pops = pops.filter(p => p.l > 0);
}
function swipe() { const x = ptr.x, y = ptr.y, x0 = ptr.lx, y0 = ptr.ly; ptr.lx = x; ptr.ly = y; if (!ptr.on) return; for (const fl of flyers) { const fy = fl.y - camY, dx = x - x0, dy = y - y0, l2 = dx * dx + dy * dy, t = l2 ? clamp(((fl.x - x0) * dx + (fy - y0) * dy) / l2, 0, 1) : 0; if (Math.hypot(fl.x - x0 - dx * t, fy - y0 - dy * t) < 30 + Math.min(fl.f.sp.len, 120) * .4) cash(fl, true); } }

/* ================= drawing ================= */
let wallTile, bgTile, sceneL, sceneR, wallW;
function tile(w, h, fn) { const c = document.createElement('canvas'); c.width = Math.ceil(w * k * DPR); c.height = Math.ceil(h * k * DPR); const x = c.getContext('2d'); x.scale(k * DPR, k * DPR); fn(x); return c; }
function rng(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const TH = 900;
function buildScene() {
  sprites.clear(); const s = spot(), [w1, w2, w3] = s.wall; wallW = Math.max(60, VW / 2 - HL + 50);
  wallTile = tile(wallW + 60, TH, c => {   // left wall, open water to its right; tiles vertically
    const R = rng(77 + S.spot * 13), edge = y => wallW - 40 + Math.sin(y / TH * TAU) * 15 + Math.sin(y / TH * TAU * 3 + 1) * 11 + Math.sin(y / TH * TAU * 7) * 4;
    const layer = (off, col) => { c.beginPath(); c.moveTo(-5, -5); for (let y = -5; y <= TH + 5; y += 9) c.lineTo(edge((y + TH) % TH) + off, y); c.lineTo(-5, TH + 5); c.closePath(); c.fillStyle = col; c.fill(); };
    layer(0, w1); layer(-13, mix(w1, w2, .55)); layer(-34, w2); layer(-80, mix(w2, w3, .5)); layer(-135, w3);
    for (let i = 0; i < 46; i++) { const y = R() * TH, x = edge(y) - 18 - R() * (wallW - 40), r = 8 + R() * 26; c.beginPath(); c.moveTo(x - r, y + r * .3); c.lineTo(x - r * .4, y - r * .5); c.lineTo(x + r * .7, y - r * .35); c.lineTo(x + r, y + r * .3); c.closePath(); c.fillStyle = R() < .5 ? rgba(w1, .2) : rgba(w3, .35); c.fill(); }
    for (let i = 0; i < 9; i++) { const y = 50 + i * 95 + R() * 40; if (y > TH - 60) continue; deco(c, s.deco, edge(y) - 6, y, 30 + R() * 34, R); }
  });
  bgTile = tile(Math.min(VW, HL * 2 + 80), TH, c => { const R = rng(9 + S.spot), w = Math.min(VW, HL * 2 + 80); for (const [a, off] of [[.16, 150], [.22, 70]]) for (const sd of [0, 1]) { c.beginPath(); const X = v => sd ? w - v : v; c.moveTo(X(0), 0); const p = R() * 6; for (let y = 0; y <= TH; y += 15) c.lineTo(X(off + Math.sin(y / TH * TAU * 2 + p) * 34 + Math.sin(y / TH * TAU * 5) * 14), y); c.lineTo(X(0), TH); c.closePath(); c.fillStyle = rgba(w3, a * 1.6); c.fill(); } });
  const LW = VW / 2 + 40, LH = 420; sceneL = tile(LW, LH, c => land(c, s, LW, 1)); sceneR = tile(LW, LH, c => { c.translate(LW, 0); c.scale(-1, 1); land(c, s, LW, 2); });
}
function deco(c, kind, x, y, z, R) {
  c.lineCap = 'round';
  if (kind === 'coral') { const col = pick2(R, ['#ff7f6e', '#ffd05c', '#c77dff', '#5fe0c4']); if (R() < .5) { c.strokeStyle = col; const br = (x, y, a, l, w) => { if (l < 7) return; const nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke(); br(nx, ny, a - .5, l * .7, w * .75); br(nx, ny, a + .4, l * .72, w * .75); }; br(x - 6, y, -.5, z * .5, 7); } else for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(x + 2 + R() * 8, y - 20 + i * 11, 8 + R() * 6, 0, TAU); c.fillStyle = col; c.fill(); c.fillStyle = '#ffffff44'; c.beginPath(); c.arc(x + 4, y - 23 + i * 11, 3, 0, TAU); c.fill(); } }
  else if (kind === 'ice') { for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(x - 10, y + i * 13 - 8); c.lineTo(x + z * (.5 + R() * .5), y + i * 13 + 2); c.lineTo(x - 10, y + i * 13 + 8); c.closePath(); c.fillStyle = i & 1 ? '#ffffffcc' : '#aee0f2cc'; c.fill(); } }
  else if (kind === 'volcano') { c.strokeStyle = '#ff7a2e'; c.lineWidth = 4; c.shadowColor = '#ff5a1e'; c.shadowBlur = 14; c.beginPath(); c.moveTo(x - 4, y); let X = x - 4, Y = y; for (let i = 0; i < 5; i++) { X -= 8 + R() * 14; Y += (R() - .4) * 32; c.lineTo(X, Y); } c.stroke(); c.shadowBlur = 0; }
  else { const n = kind === 'kelp' ? 5 : 3, col = kind === 'kelp' ? ['#4fae62', '#2f8553'] : ['#6fbf56', '#d06a7d']; for (let i = 0; i < n; i++) { c.strokeStyle = col[i & 1]; c.lineWidth = 6 - i * .5; c.beginPath(); c.moveTo(x - 8, y + i * 5); c.quadraticCurveTo(x + z * .5, y - i * 4, x + z * (.3 + i * .12), y - z * (.5 + i * .16)); c.stroke(); } }
}
const pick2 = (R, a) => a[R() * a.length | 0];
function land(c, s, w, seed) {   // 420 tall, waterline at 330
  const R = rng(seed * 31 + S.spot * 7), base = 332, far = mix(s.sky[1], s.wall[2], .45), mid = mix(s.land, s.sky[1], .35), wd = Math.max(120, wallW + 34);
  c.fillStyle = rgba(far, .55); c.beginPath(); c.moveTo(0, base); for (let x = 0; x <= w * .95; x += 24) c.lineTo(x, base - (s.deco === 'ice' || s.deco === 'volcano' ? Math.abs(Math.sin(x * .021 + seed * 2)) * 120 : 40 + Math.sin(x * .013 + seed * 2) * 36) * (1 - x / w)); c.lineTo(w, base); c.fill();
  if (s.deco === 'volcano' && seed === 1) { c.fillStyle = '#2a1a26'; c.beginPath(); c.moveTo(0, base); c.lineTo(wd * .35, base - 200); c.lineTo(wd * .62, base - 200); c.lineTo(wd * 1.35, base); c.fill(); c.fillStyle = '#ff7a2e'; c.beginPath(); c.moveTo(wd * .35, base - 200); c.lineTo(wd * .62, base - 200); c.lineTo(wd * .56, base - 150); c.lineTo(wd * .5, base - 175); c.lineTo(wd * .43, base - 120); c.fill(); for (let i = 0; i < 6; i++) { c.fillStyle = `rgba(80,50,66,${.5 - i * .06})`; c.beginPath(); c.arc(wd * .5 + i * 16, base - 220 - i * 26, 20 + i * 8, 0, TAU); c.fill(); } }
  const mound = (h, col, f) => { c.fillStyle = col; c.beginPath(); c.moveTo(-5, base + 90); c.lineTo(-5, base - h); c.bezierCurveTo(wd * .4 * f, base - h * 1.1, wd * .75 * f, base - h * .5, wd * f, base + 4); c.lineTo(wd * f - 30, base + 90); c.fill(); };
  mound(88, mid, .82); mound(58, s.deco === 'ice' || s.deco === 'volcano' ? s.land : '#f1d9a0', 1); mound(47, s.land, .86); if (s.deco === 'ice') { c.fillStyle = '#b8d9e8'; c.fillRect(0, base - 4, wd * .9, 16); }
  const x0 = wd * .42, y0 = base - 48;
  if (s.deco === 'palm' || s.deco === 'coral') { for (const [dx, h, ln] of seed === 1 ? [[0, 120, 26], [-34, 86, -14]] : [[-20, 100, 20]]) { c.strokeStyle = '#8a5a34'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0 + dx, y0 + 8); c.quadraticCurveTo(x0 + dx + ln * .2, y0 - h * .5, x0 + dx + ln, y0 - h); c.stroke(); for (let i = 0; i < 7; i++) { const a = -Math.PI + i * Math.PI / 6, X = x0 + dx + ln, Y = y0 - h; c.fillStyle = i & 1 ? '#3f9c4d' : '#58b85a'; c.beginPath(); c.moveTo(X, Y); c.quadraticCurveTo(X + Math.cos(a) * 42, Y + Math.sin(a) * 40 - 14, X + Math.cos(a) * 66, Y + Math.sin(a) * 26 + 22); c.quadraticCurveTo(X + Math.cos(a) * 34, Y + Math.sin(a) * 24, X, Y); c.fill(); } } }
  if (s.deco === 'palm' && seed === 2) { const X = x0 - 66 > 10 ? x0 - 60 : 24, Y = y0 - 14; c.fillStyle = '#fff'; c.fillRect(X - 26, Y - 44, 58, 52); c.fillStyle = '#ff6b4a'; c.beginPath(); c.moveTo(X - 36, Y - 42); c.lineTo(X + 3, Y - 76); c.lineTo(X + 42, Y - 42); c.fill(); c.fillStyle = '#2f7da0'; c.fillRect(X - 16, Y - 32, 15, 15); c.fillStyle = '#8a5a34'; c.fillRect(X + 10, Y - 26, 15, 34); }
  if (s.deco === 'coral' && seed === 2) { const X = x0 + 24, Y = y0 + 2; c.fillStyle = '#fff'; c.beginPath(); c.moveTo(X - 17, Y); c.lineTo(X - 11, Y - 118); c.lineTo(X + 11, Y - 118); c.lineTo(X + 17, Y); c.fill(); c.fillStyle = '#ee5a6b'; for (const y of [20, 62, 100]) c.fillRect(X - 15, Y - y - 14, 30, 16); c.fillStyle = '#ffe27a'; c.fillRect(X - 10, Y - 138, 20, 20); c.fillStyle = '#ee5a6b'; c.beginPath(); c.moveTo(X - 15, Y - 138); c.lineTo(X, Y - 158); c.lineTo(X + 15, Y - 138); c.fill(); }
  if (s.deco === 'ice' || s.deco === 'kelp') for (let i = 0; i < 6; i++) { const X = 14 + i * wd * .13, z = 46 + R() * 52, Y = base - 50 + i * 4; for (let j = 0; j < 3; j++) { c.fillStyle = s.deco === 'ice' ? (j ? '#e9f5fb' : '#4c7f86') : ['#16382f', '#1d4a3a', '#275c45'][j]; const zz = z * (1 - j * .24); c.beginPath(); c.moveTo(X - zz * .36, Y - j * z * .3); c.lineTo(X, Y - j * z * .3 - zz * .66); c.lineTo(X + zz * .36, Y - j * z * .3); c.fill(); } }
}
function waterCol(d) { const w = spot().water, t = clamp(d / spot().max, 0, 1); return t < .3 ? mix(w[0], w[1], t / .3) : mix(w[1], w[2], (t - .3) / .7); }
function drawFish(f, x, y, rot, dir, amp = 1, sc = 1) {
  const s = sprite(f.sp, k * DPR * f.size, f.gold), K = 1 / (k * DPR), w = s.w * K * sc, h = s.h * K * sc; g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(dir, 1);
  if (f.gold && quality) { g.globalAlpha = .35 + .15 * Math.sin(T * 6); g.fillStyle = '#ffe27a'; g.beginPath(); g.ellipse(0, 0, w * .36, w * .24, 0, 0, TAU); g.fill(); g.globalAlpha = 1; }
  const stiff = f.sp.k === 'crab' || f.sp.k === 'horse' || f.sp.k === 'octo' || f.sp.k === 'puffer', n = stiff ? 1 : f.sp.len > 100 ? (lvl > 2 ? 6 : 12) : quality ? 7 : lvl > 2 ? 3 : 4, sw = s.w / n, dw = w / n;
  if (stiff) g.drawImage(s.c, -w / 2, -h / 2 + Math.sin(T * 3 + f.ph) * 2, w, h); else for (let i = 0; i < n; i++) { const t = 1 - (i + .5) / n, o = Math.sin(T * (f.sp.len > 100 ? 4.5 : 8) + f.ph + t * (f.sp.k === 'eel' ? 7 : 3.4)) * t * t * f.sp.len * f.size * .085 * amp; g.drawImage(s.c, i * sw, 0, sw, s.h, -w / 2 + i * dw, -h / 2 + o, dw + .6, h); } g.restore();
}
function hazard(h) {
  const y = h.y + Math.sin(T * 1.4 + h.ph) * 14; g.save(); g.translate(h.x, y); const p = 1 + Math.sin(T * 4 + h.ph) * .07; if (h.hit) g.scale(1.3, 1.3);
  if (h.k === 'jelly') { g.lineCap = 'round'; for (let i = 0; i < 5; i++) { const x = (i - 2) * 8; g.strokeStyle = i & 1 ? '#ffd3f0cc' : '#ff9ad8cc'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 4); g.bezierCurveTo(x + Math.sin(T * 3 + i) * 8, 16, x - Math.sin(T * 3 + i) * 8, 28, x + Math.sin(T * 2 + i) * 6, 42); g.stroke(); } g.scale(p, 2 - p); g.beginPath(); g.moveTo(-25, 6); g.bezierCurveTo(-27, -30, 27, -30, 25, 6); g.quadraticCurveTo(18, 0, 12, 7); g.quadraticCurveTo(6, 0, 0, 7); g.quadraticCurveTo(-6, 0, -12, 7); g.quadraticCurveTo(-18, 0, -25, 6); g.fillStyle = '#f46fc0e6'; g.fill(); g.strokeStyle = '#7a1f63'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#ffffff77'; g.beginPath(); g.ellipse(-8, -13, 7, 4, -.5, 0, TAU); g.fill(); g.fillStyle = '#3a0f33'; g.beginPath(); g.arc(-7, -3, 2.6, 0, TAU); g.arc(7, -3, 2.6, 0, TAU); g.fill(); }
  else if (h.k === 'ice') { g.rotate(Math.sin(T * .8 + h.ph) * .3); g.beginPath(); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, r = i & 1 ? 30 : 19; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fillStyle = '#d9f4ff'; g.fill(); g.strokeStyle = '#2d6f96'; g.lineWidth = 2.5; g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-12, -4); g.lineTo(0, -15); g.lineTo(4, -2); g.fill(); g.strokeStyle = '#7fc0de'; g.beginPath(); g.moveTo(-4, 12); g.lineTo(6, 2); g.lineTo(13, 6); g.stroke(); }
  else if (h.k === 'eel') { g.scale(h.dir, 1); g.lineCap = 'round'; for (const [w, c] of [[15, '#10232e'], [11, '#e9e04a'], [4, '#fffbb0']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 12; i++) g.lineTo(24 - i * 6, Math.sin(i * .6 + T * 7) * i * .9); g.stroke(); } g.fillStyle = '#10232e'; g.beginPath(); g.arc(24, -2, 2.6, 0, TAU); g.fill(); if ((T * 3 + h.ph) % 1 < .4) { g.strokeStyle = '#c8fbff'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < 5; i++) g.lineTo(rand(-40, 34), rand(-24, 24)); g.stroke(); } }
  else { g.rotate(Math.sin(T + h.ph) * .25); g.fillStyle = '#1c2230'; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.beginPath(); g.arc(Math.cos(a) * 26, Math.sin(a) * 26, 5, 0, TAU); g.fill(); } g.beginPath(); g.arc(0, 0, 23, 0, TAU); g.fillStyle = '#3c4659'; g.fill(); g.strokeStyle = '#0d1119'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#6d7a92'; g.beginPath(); g.ellipse(-7, -9, 8, 5, -.6, 0, TAU); g.fill(); const on = Math.sin(T * 7 + h.ph) > 0; g.fillStyle = on ? '#ff4b3a' : '#6b1d18'; g.beginPath(); g.arc(3, 4, 6, 0, TAU); g.fill(); if (on) { g.fillStyle = '#ff4b3a44'; g.beginPath(); g.arc(3, 4, 15, 0, TAU); g.fill(); } }
  g.restore();
}
function drawBoat() {
  const y = surfWave(-70), r = Math.sin(T * 1.2) * .035 - (charge >= 0 ? Math.min(charge, 1) * .05 : 0); g.save(); g.translate(-84, y); g.rotate(r); const hull = HULLS[S.hull][0], dk = mix(hull, '#0b1226', .4);
  // rod
  const bend = charge >= 0 ? -34 : state === 'up' || state === 'fight' ? 18 : 0; g.strokeStyle = '#5a3a20'; g.lineWidth = 4.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(26, -50); g.quadraticCurveTo(58, -96, 84 + bend * .6, -104 + bend * .4); g.stroke(); g.fillStyle = '#c7d3da'; g.beginPath(); g.arc(33, -57, 6, 0, TAU); g.fill();
  // the captain: an orange cat in a yellow raincoat
  const bob = Math.sin(T * 2.4) * 1.2; g.save(); g.translate(0, bob); g.strokeStyle = '#ef8a36'; g.lineWidth = 8; g.beginPath(); g.moveTo(-18, -20); g.quadraticCurveTo(-48, -24, -42, -46 + Math.sin(T * 2) * 5); g.stroke();
  g.fillStyle = '#ffc928'; g.strokeStyle = '#a5720a'; g.lineWidth = 2; g.beginPath(); g.moveTo(-22, -12); g.quadraticCurveTo(-22, -52, 0, -54); g.quadraticCurveTo(22, -52, 21, -12); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(8, -42); g.quadraticCurveTo(22, -40, 30, -53); g.lineWidth = 11; g.strokeStyle = '#a5720a'; g.stroke(); g.lineWidth = 7.5; g.strokeStyle = '#ffc928'; g.stroke(); g.fillStyle = '#ef8a36'; g.beginPath(); g.arc(30, -53, 5.5, 0, TAU); g.fill(); g.fillStyle = '#a5720a'; for (const b of [-36, -24]) { g.beginPath(); g.arc(3, b, 2, 0, TAU); g.fill(); }
  g.fillStyle = '#f39a4a'; g.strokeStyle = '#97501a'; g.lineWidth = 2; g.beginPath(); g.ellipse(2, -68, 20, 17, 0, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#fff3e2'; g.beginPath(); g.ellipse(8, -62, 10, 7, 0, 0, TAU); g.fill(); const blink = (T % 4.2) > 4.05; g.fillStyle = '#22160d'; for (const x of [0, 14]) { g.beginPath(); g.ellipse(x, -69, 2.6, blink ? .6 : 3.6, 0, 0, TAU); g.fill(); } g.fillStyle = '#e8677a'; g.beginPath(); g.moveTo(5, -65); g.lineTo(10, -65); g.lineTo(7.5, -62); g.fill(); g.strokeStyle = '#97501a'; g.lineWidth = 1.2; for (const s of [-1, 1]) for (const q of [-1, 2]) { g.beginPath(); g.moveTo(7 + s * 9, -62 + q); g.lineTo(7 + s * 21, -63 + q * 2.5); g.stroke(); }
  g.fillStyle = '#ffc928'; g.strokeStyle = '#a5720a'; g.lineWidth = 2; g.beginPath(); g.moveTo(-23, -74); g.quadraticCurveTo(-19, -98, 3, -97); g.quadraticCurveTo(22, -97, 24, -77); g.quadraticCurveTo(34, -76, 33, -72); g.quadraticCurveTo(4, -80, -30, -68); g.quadraticCurveTo(-31, -73, -23, -74); g.fill(); g.stroke(); for (const [x, d] of [[-13, -1], [17, 1]]) { g.fillStyle = '#f39a4a'; g.beginPath(); g.moveTo(x - 6, -90); g.lineTo(x + d * 4, -106); g.lineTo(x + 7, -90); g.fill(); g.stroke(); } g.restore();
  g.beginPath(); g.moveTo(-62, -20); g.lineTo(58, -20); g.quadraticCurveTo(54, 14, 32, 16); g.lineTo(-40, 16); g.quadraticCurveTo(-58, 12, -62, -20); g.fillStyle = hull; g.fill(); g.strokeStyle = dk; g.lineWidth = 2.5; g.stroke(); g.fillStyle = '#fff'; g.fillRect(-60, -13, 116, 6); g.fillStyle = mix(hull, '#ffffff', .15); g.fillRect(-65, -25, 126, 8); g.strokeRect(-65, -25, 126, 8); g.fillStyle = '#e6a35c'; g.fillRect(-52, -38, 22, 14); g.strokeStyle = '#8a5423'; g.strokeRect(-52, -38, 22, 14); g.restore();
}
function drawHook(x, y) {
  g.strokeStyle = inv > 0 && (T * 14 | 0) & 1 ? '#ff6b6b' : '#fff'; g.lineWidth = 1.6; const ty = -104 + surfWave(-70); g.beginPath(); g.moveTo(0, Math.max(ty, camY - 20)); g.quadraticCurveTo(lerp(0, x, .3), lerp(ty, y, .6), x, y - 14); g.stroke(); const s = Math.sqrt(val('hook')); g.save(); g.translate(x, y); g.scale(s, s); g.lineCap = 'round'; for (const [w, c] of [[6.5, '#14304a'], [3.4, '#eef5f8']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(0, -13); g.lineTo(0, 5); g.arc(-7, 5, 7, 0, Math.PI); g.lineTo(-14, 0); g.lineTo(-10, 3); g.stroke(); } g.fillStyle = '#ff6b4a'; g.strokeStyle = '#14304a'; g.lineWidth = 1.5; g.beginPath(); g.arc(0, -15, 5, 0, TAU); g.fill(); g.stroke(); if (shield) { g.strokeStyle = '#cfe8ffaa'; g.lineWidth = 2; g.beginPath(); g.arc(-4, 0, 23, 0, TAU); g.stroke(); } g.restore();
}
const lamp = document.createElement('canvas'); let lampC = '';
function render() {
  const s = spot(), z = k * DPR, sx = shake > 0 ? rand(-1, 1) * shake * 16 : 0, sy = shake > 0 ? rand(-1, 1) * shake * 16 : 0; g.setTransform(z, 0, 0, z, (VW / 2 + sx) * z, sy * z); const top = camY, l = -VW / 2;
  g.save(); g.translate(0, -top);
  if (top < 10) {   // sky
    const q = g.createLinearGradient(0, -VH * .75, 0, 0); q.addColorStop(0, s.sky[0]); q.addColorStop(.65, s.sky[1]); q.addColorStop(1, s.sky[2]); g.fillStyle = q; g.fillRect(l - 20, top - 20, VW + 40, -top + 40);
    if (s.night) { g.fillStyle = '#fff'; for (let i = 0; i < 50; i++) { g.globalAlpha = .4 + .4 * Math.sin(T * 1.5 + i); g.fillRect(l + (i * 97 % 101) / 101 * VW, -VH * .75 + (i * 53 % 89) / 89 * VH * .62, 2.4, 2.4); } g.globalAlpha = 1; }
    const X = VW * .27, Y = -VH * .33; g.fillStyle = rgba(s.sun, .16); g.beginPath(); g.arc(X, Y, 74 + Math.sin(T) * 3, 0, TAU); g.fill(); g.fillStyle = rgba(s.sun, .25); g.beginPath(); g.arc(X, Y, 54, 0, TAU); g.fill(); g.fillStyle = s.sun; g.beginPath(); g.arc(X, Y, 36, 0, TAU); g.fill(); if (s.id === 'moon') { g.fillStyle = '#c9cfe8'; for (const [a, b, r] of [[-10, -8, 8], [12, 6, 6], [-4, 14, 5]]) { g.beginPath(); g.arc(X + a, Y + b, r, 0, TAU); g.fill(); } }
    g.fillStyle = s.night ? '#ffffff1c' : '#ffffffd9'; for (let i = 0; i < 4; i++) { const w = VW + 300, x = l - 150 + ((i * .29 * w + T * (6 + i * 2)) % w), y = -VH * (.24 + (i * 37 % 20) / 100), c = .7 + (i % 3) * .2; g.beginPath(); g.ellipse(x, y, 62 * c, 15 * c, 0, 0, TAU); g.arc(x - 18 * c, y - 10 * c, 19 * c, 0, TAU); g.arc(x + 14 * c, y - 14 * c, 24 * c, 0, TAU); g.fill(); }
    if (s.id === 'frost') { g.fillStyle = '#fff'; for (let i = 0; i < 40; i++) g.fillRect(l + ((i * 137 + T * 24) % VW), -VH * .75 + ((i * 71 + T * (34 + i % 7 * 6)) % (VH * .75)), 3.5, 3.5); }
    const LW = VW / 2 + 40; g.drawImage(sceneL, l, -332, LW, 420); g.drawImage(sceneR, -40, -332, LW, 420);
  }
  const wt = Math.max(top, 0) - 20;
  if (top + VH > 0) {
    const a = Math.max(top, 0), b = top + VH, q = g.createLinearGradient(0, a, 0, b), dA = dOf(a), dB = dOf(b); q.addColorStop(0, waterCol(dA)); q.addColorStop(.5, waterCol((dA + dB) / 2)); q.addColorStop(1, waterCol(dB)); g.fillStyle = q; if (top < 20) { g.beginPath(); g.moveTo(l - 20, b + 20); for (let x = l - 20; x <= VW / 2 + 20; x += 16) g.lineTo(x, surfWave(x)); g.lineTo(VW / 2 + 20, b + 20); g.fill(); } else if (quality) g.fillRect(l - 20, a - 20, VW + 40, VH + 40); else for (let i = 0, n = 24, h = VH / n; i < n; i++) { g.fillStyle = waterCol(lerp(dA, dB, (i + .5) / n)); g.fillRect(l - 20, a + i * h - (i ? 0 : 20), VW + 40, h + (i ? 1 : 21) + (i === n - 1 ? 20 : 0)); }
    const shal = clamp(1 - top / 1100, 0, 1) * (s.night ? .35 : 1); if (shal > 0 && quality) { g.fillStyle = `rgba(255,255,235,${.075 * shal})`; for (let i = 0; i < 6; i++) { const x = l + (i + .5) / 6 * VW + Math.sin(T * .3 + i * 2) * 40, w = 26 + i % 3 * 22; g.beginPath(); g.moveTo(x, Math.max(top, 2)); g.lineTo(x + w, Math.max(top, 2)); g.lineTo(x + w - 190, top + VH); g.lineTo(x - 260, top + VH); g.fill(); } }
    const bw = Math.min(VW, HL * 2 + 80), po = top * .5; const snap = v => Math.round((v - top) * z) / z + top; if (lvl < 3) for (let i = Math.floor((top - po) / TH); i <= Math.floor((top - po + VH) / TH); i++) { const y = i * TH + po; if (y + TH < 0) continue; const cut = Math.max(0, -y); if (cut < TH) g.drawImage(bgTile, 0, cut * k * DPR, bgTile.width, bgTile.height - 1.5 - cut * k * DPR, -bw / 2, snap(y + cut), bw, snap(y + TH) - snap(y + cut)); }
    if (top < 200) { const c = waterCol(1), q = g.createLinearGradient(0, 0, 0, 200); q.addColorStop(0, c); q.addColorStop(.25, c); q.addColorStop(1, rgba(c, 0)); g.fillStyle = q; g.beginPath(); g.moveTo(l - 20, 200); for (let x = l - 20; x <= VW / 2 + 20; x += 16) g.lineTo(x, surfWave(x)); g.lineTo(VW / 2 + 20, 200); g.fill(); }
    if (quality) { g.fillStyle = '#ffffff30'; for (let i = 0; i < 26; i++) { const x = l + ((i * 173 + T * 9) % VW), y = top + ((i * 229 - top * .8 + T * 7) % VH + VH) % VH; if (y > 4) g.fillRect(x, y, 2 + i % 2, 2 + i % 2); } }
  }
  // pearls, hazards, fish
  const vis = y => y > top - 150 && y < top + VH + 150;
  if (state === 'down') for (const p of pearls) if (!p.got && vis(p.y)) { const r = p.bag ? 21 : 9, y = p.y + Math.sin(T * 3 + p.y) * 2; g.fillStyle = p.bag ? '#ffffff33' : '#ffd6ee44'; g.beginPath(); g.arc(p.x, y, r + 5, 0, TAU); g.fill(); if (p.bag) { g.strokeStyle = '#eaffff'; g.lineWidth = 2.5; g.stroke(); g.fillStyle = '#fff'; g.font = '20px Lilita'; g.textAlign = 'center'; g.fillText('+2', p.x, y + 7); } else { g.fillStyle = '#f7d6ea'; g.beginPath(); g.arc(p.x, y, r, 0, TAU); g.fill(); g.strokeStyle = '#a77fb0'; g.lineWidth = 1.5; g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x - 3, y - 3, 3, 0, TAU); g.fill(); } }
  if (top + VH > L) { const w = s.wall; g.fillStyle = w[1]; g.beginPath(); g.moveTo(l - 20, L + 900); for (let x = l - 20; x <= VW / 2 + 20; x += 20) g.lineTo(x, L + 22 + Math.sin(x * .013) * 14 + Math.sin(x * .05) * 4); g.lineTo(VW / 2 + 20, L + 900); g.fill(); g.fillStyle = w[2]; g.beginPath(); g.moveTo(l - 20, L + 900); for (let x = l - 20; x <= VW / 2 + 20; x += 20) g.lineTo(x, L + 62 + Math.sin(x * .013 + .5) * 18); g.lineTo(VW / 2 + 20, L + 900); g.fill(); const R = rng(5); for (let i = 0; i < 9; i++) { const x = -HL + R() * HL * 2; g.save(); g.translate(x, L + 26); g.rotate(-Math.PI / 2 + R() * .5); deco(g, s.deco, 6, 0, 26 + R() * 24, R); g.restore(); } if (chest) { g.save(); g.translate(chest.x, L + 16); g.fillStyle = '#9b5a26'; g.strokeStyle = '#4a2508'; g.lineWidth = 3; g.fillRect(-32, -24, 64, 34); g.strokeRect(-32, -24, 64, 34); g.save(); g.translate(-32, -24); if (chest.open) g.rotate(-.7); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(32, -34, 64, 0); g.closePath(); g.fillStyle = '#b86f34'; g.fill(); g.stroke(); g.restore(); g.fillStyle = '#ffd23f'; g.fillRect(-6, -28, 12, 14); if (chest.open || (T * 2 | 0) & 1) { g.fillStyle = '#ffe27a'; star(g, 20, -44, 9); star(g, -18, -52, 6); } g.restore(); } }
  for (const f of fish) if (!f.on && !f.gone && vis(f.y)) drawFish(f, f.x, f.y + Math.sin(T * 1.6 + f.ph) * 5, 0, f.dir);
  if (state !== 'shore' && state !== 'toss' && state !== 'result') for (const h of haz) if (vis(h.y)) hazard(h);
  // hooked fish trail behind the hook in a bunch
  if (state !== 'toss' && state !== 'result') { const n = caught.length; for (let i = n - 1; i >= 0; i--) { const f = caught[i], a = i * 2.4, r = Math.min(9 + Math.sqrt(i) * 13, 92); drawFish(f, hx - 4 + Math.cos(a) * r * .8, hy + 22 + (Math.sin(a) * .5 + .6) * r + f.sp.len * f.size * .16, -Math.PI / 2 + Math.sin(a + T * 5) * .3, 1, 1.5, f.sp.leg ? .8 : Math.min(.92, 90 / f.sp.len)); } }
  // walls
  const y0 = Math.floor(Math.max(0, top + 6) / TH); for (let i = y0; i * TH < top + VH; i++) { g.drawImage(wallTile, l, i * TH - 6, wallW + 60, TH + 1.5); g.save(); g.scale(-1, 1); g.drawImage(wallTile, l, i * TH - 6, wallW + 60, TH + 1.5); g.restore(); }
  // depth marks
  if (state !== 'shore' && state !== 'toss' && state !== 'result') { const st = D > 600 ? 100 : D > 250 ? 50 : D > 90 ? 20 : 10; g.font = '800 15px Nunito'; g.textAlign = 'left'; g.fillStyle = '#ffffff88'; for (let m = Math.ceil(dOf(top) / st) * st; m * ppm < top + VH; m += st) if (m) { g.fillRect(-HL + 8, m * ppm, 16, 2); g.fillText(m + ' m', -HL + 29, m * ppm + 5); } }
  // darkness with a lamp around the hook
  const dk = s.dark * clamp(dOf(top + VH * .5) / (s.max * .75) + (s.night ? .12 : 0), 0, 1); if (dk > .03 && top > -VH * .3) { const R = Math.max(VW, VH) * .62, y = Math.max(top, 0) - 20, c = mix(s.water[2], '#000008', .5), Y = hy + 20, l0 = l - 20, r0 = VW / 2 + 20, b0 = y + VH + 40; if (lampC !== c) { lampC = c; const x = lamp.getContext('2d'), q = x.createRadialGradient(64, 64, 128 * 45 / R, 64, 64, 64); lamp.width = lamp.height = 128; q.addColorStop(0, rgba(c, 0)); q.addColorStop(.45, rgba(c, .55)); q.addColorStop(1, c); x.fillStyle = q; x.fillRect(0, 0, 128, 128); } g.globalAlpha = dk; g.fillStyle = c; const L0 = hx - R, R0 = hx + R, T0 = Y - R, B0 = Y + R; if (T0 > y) g.fillRect(l0, y, r0 - l0, T0 - y); if (B0 < b0) g.fillRect(l0, B0, r0 - l0, b0 - B0); if (L0 > l0) g.fillRect(l0, T0, L0 - l0, R * 2); if (R0 < r0) g.fillRect(R0, T0, r0 - R0, R * 2); g.save(); g.beginPath(); g.rect(l0, y, r0 - l0, b0 - y); g.clip(); g.drawImage(lamp, L0, T0, R * 2, R * 2); g.restore(); g.globalAlpha = 1; }
  for (const b of bubbles) { g.strokeStyle = '#ffffffaa'; g.lineWidth = 1.4; g.beginPath(); g.arc(b.x, b.y, b.r, 0, TAU); g.stroke(); }
  if (top < 160) { drawBoat(); }
  if (state === 'shore' || state === 'down' || state === 'up' || state === 'fight') drawHook(hx, hy);
  if (top < 30) { g.strokeStyle = s.night ? '#ffffff66' : '#ffffffcc'; g.lineWidth = 4; g.beginPath(); for (let x = l - 20; x <= VW / 2 + 20; x += 14) g.lineTo(x, surfWave(x)); g.stroke(); g.globalAlpha = .3; g.fillStyle = waterCol(2); g.beginPath(); g.moveTo(l - 20, 30); for (let x = l - 20; x <= VW / 2 + 20; x += 16) g.lineTo(x, surfWave(x)); g.lineTo(VW / 2 + 20, 30); g.fill(); g.globalAlpha = 1; }
  for (const fl of flyers) drawFish(fl.f, fl.x, fl.y, fl.r, 1, 1.6, fl.f.sp.leg ? 1.1 : Math.max(1, 62 / fl.f.sp.len));
  for (const p of parts) { g.globalAlpha = Math.min(1, p.l * 2.4); g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.r, 0, TAU); g.fill(); } g.globalAlpha = 1;
  g.textAlign = 'center'; g.lineJoin = 'round'; for (const p of pops) { const e = Math.min(1, (1 - p.l) * 9); g.globalAlpha = Math.min(1, p.l * 2.5); g.font = `${p.z * (.6 + .4 * e)}px Lilita, sans-serif`; g.strokeStyle = '#14304a'; g.lineWidth = 5; g.strokeText(p.s, p.x, p.y); g.fillStyle = p.c; g.fillText(p.s, p.x, p.y); } g.globalAlpha = 1; g.restore();
  if (state === 'shore' && charge > .16) meter(); if (fight) drawFight();
}
const powNow = () => { const t = (charge - .16) * 1.15 % 2; return t < 1 ? t : 2 - t; };
function meter() { const w = 260, x = -w / 2, y = VH * .36, p = powNow(); g.fillStyle = '#14304a'; rr(x - 6, y - 6, w + 12, 34, 17); g.fillStyle = '#8fb9c9'; rr(x, y, w, 22, 11); g.fillStyle = '#ffc83a'; g.fillRect(x + w * .78, y, w * .19, 22); g.fillStyle = '#ff6b4a'; rr(x + w * p - 5, y - 9, 10, 40, 5); }
function rr(x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fill(); }
function drawFight() {
  const F = fight, w = Math.min(420, VW - 50), x = -w / 2, y = VH * .15; g.textAlign = 'center'; g.font = '34px Lilita, sans-serif'; g.lineWidth = 7; g.strokeStyle = '#14304a'; g.lineJoin = 'round'; g.strokeText(F.f.sp.n, 0, y); g.fillStyle = '#ffe27a'; g.fillText(F.f.sp.n, 0, y); g.fillStyle = '#14304acc'; rr(x - 5, y + 14, w + 10, 32, 16); g.fillStyle = '#2fa866'; rr(x, y + 19, Math.max(22, w * F.p), 22, 11); g.fillStyle = '#14304acc'; rr(x - 5, y + 54, w + 10, 24, 12); g.fillStyle = F.ten > .72 ? '#ff4b3a' : F.ten > .45 ? '#ffc83a' : '#8fd6ea'; rr(x, y + 58, Math.max(16, w * Math.min(1, F.ten)), 16, 8);
  g.font = '800 14px Nunito, sans-serif'; g.fillStyle = '#fff'; g.fillText('Reeled in', 0, y + 35); g.fillText('Line tension', 0, y + 71); const msg = F.run ? 'LET GO!' : 'HOLD to reel'; g.font = `${F.run ? 44 : 32}px Lilita, sans-serif`; g.strokeText(msg, 0, VH * .86); g.fillStyle = F.run ? '#ff8a7a' : '#fff'; g.fillText(msg, 0, VH * .86);
}
function portrait(id, w, h, dark) { const c = document.createElement('canvas'), sp = SP[id], q = 2; c.width = w * q; c.height = h * q; const x = c.getContext('2d'); x.translate(w * q / 2, h * q / 2); const tall = { horse: 1, octo: .95, puffer: 1.15, lion: 1.15, crab: 1.0, blob: 1.3 }[sp.k], L = Math.min(w * q * .86, h * q * (tall || Math.min(3, .8 / ((sp.h || .3) * 1.55)))); paintFish(x, sp, L); if (dark) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#b9ae99'; x.fillRect(0, 0, c.width, c.height); } return c; }

/* ================= interface ================= */
function toast(t, c = '', ms = 3000) { const e = document.createElement('div'); e.className = 'toast ' + c; e.textContent = t; const b = $('toasts'); b.append(e); while (b.children.length > 3) b.firstChild.remove(); setTimeout(() => e.remove(), ms); }
let lastM = -1, lastP = -1;
function hud(b) { const m = Math.floor(S.money); if (m !== lastM) { lastM = m; $('cashV').textContent = fmt(m); if (b) bump('cash'); } if (S.pearls !== lastP) { lastP = S.pearls; $('pearlV').textContent = fmt(S.pearls); } }
function bump(id) { const e = $(id); e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }
function depthUI() { $('depthV').textContent = Math.round(dOf(hy)); }
function runUI() { const u = used(), c = cap(); $('bagV').textContent = state === 'down' ? `room for ${c}` : `${u} / ${c}`; $('bagFill').style.width = u / c * 100 + '%'; $('bagFill').parentNode.classList.toggle('full', u >= c); $('hearts').innerHTML = Array.from({ length: maxHearts }, (_, i) => `<i class="${i < hearts ? '' : 'off'}"></i>`).join(''); }
const dockEls = {};
function buildDock() { for (const [id, u] of Object.entries(UP)) { const b = document.createElement('button'); b.className = 'up'; b.innerHTML = `<svg viewBox="0 0 28 28" aria-hidden="true">${u.ic}</svg><span class="n">${u.n}</span><span class="v"></span><span class="c sm"></span>`; b.onclick = () => buy(id); dockEls[id] = b; $('dock').append(b); } }
function dockUI() { for (const id in UP) { const u = UP[id], l = S.lv[id], mx = l >= u.max, b = dockEls[id], ok = !mx && S.money >= cost(id), key = l + '|' + ok; if (b._k === key) continue; b._k = key; b.classList.toggle('ok', ok); b.classList.toggle('max', mx); b.querySelector('.v').innerHTML = u.show(u.v(l)); b.querySelector('.c').innerHTML = mx ? 'Maxed' : COIN + fmt(cost(id)); b.setAttribute('aria-label', `${u.n}, ${u.show(u.v(l))}, ${mx ? 'maxed' : 'upgrade for ' + fmt(cost(id))}`); } }
function buy(id) { ac(); const c = cost(id); if (state !== 'shore' || S.lv[id] >= UP[id].max) return; if (S.money < c) { FX.no(); toast(`You need ${fmt(c - S.money)} more`); return; } S.money -= c; S.lv[id]++; FX.buy(); setCast(); dockUI(); hud(1); tagUI(); save(); }
function tagUI() { const s = spot(), first = !S.casts; $('spotTag').innerHTML = `<h1>${first ? '<em>Tiny</em> Fishing' : `<em>${s.word[0]}</em>${s.id === 'frost' ? '' : ' '}${s.word[1]}`}</h1><p>${val('line') >= s.max ? `Seabed at ${s.max} m` : `Line reaches ${depthMax()} of ${s.max} m`}</p>`; $('prompt').innerHTML = first ? '<b>Tap the water to cast</b><span>Steer around stingers on the way down, then into fish on the way up</span>' : '<b>Tap to cast</b><span>Hold for a power cast</span>'; }
const TOOLS = [['map', 'Map', '<path d="M3 6l5-2 6 2 5-2v13l-5 2-6-2-5 2zM8 4v13M14 6v13"/>', openMap], ['log', 'Fish log', '<path d="M3 11c4-6 10-6 14-1l3-3v8l-3-3c-4 5-10 5-14-1z"/><circle cx="7.5" cy="10" r=".8"/>', openLog], ['tank', 'Aquarium', '<rect x="3" y="4" width="16" height="14" rx="2"/><path d="M3 8c3 2 5-1 8 0s5 1 8 0"/>', openTank], ['tackle', 'Tackle', '<path d="M4 9h14v9H4zM7 9V6a4 4 0 0 1 8 0v3M4 13h14"/>', openTackle], ['snd', '', '', () => { S.muted = !S.muted; ac(); sndUI(); save(); }]];
function buildTools() { for (const [id, n, p, fn] of TOOLS) { const b = document.createElement('button'); b.className = 'tool'; b.id = 't-' + id; b.innerHTML = `<div style="display:flex;gap:7px;align-items:center"><svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${p}</svg>${n ? `<span>${n}</span>` : ''}</div>`; b.onclick = () => { ac(); FX.tap(); fn(); }; b.setAttribute('aria-label', n || 'Sound'); $('tools').append(b); } sndUI(); }
function sndUI() { $('t-snd').querySelector('svg').innerHTML = '<path d="M3 8h4l5-4v14l-5-4H3z"/>' + (S.muted ? '<path d="M15 8l5 6M20 8l-5 6"/>' : '<path d="M15 7a5 5 0 0 1 0 8M18 5a8 8 0 0 1 0 12"/>'); }
function dotUI() { const nx = SPOTS[S.open], m = nx && S.found[SPOTS[S.open - 1].legend.id] && S.money >= nx.fare, set = (id, on) => { const e = $('t-' + id); let d = e.querySelector('.dot'); if (on && !d) { d = document.createElement('i'); d.className = 'dot'; e.append(d); } else if (!on && d) d.remove(); }; set('map', m); set('log', S.logNew); set('tackle', S.pearls >= 25 && !Object.keys(S.lures).length); set('tank', S.tank.length < S.slots && Object.keys(S.found).some(i => !S.tank.includes(i))); }
function refresh() { hud(); dockUI(); tagUI(); fillOrders(); dotUI(); save(); }
let sheetTick = null;
function sheet(t, sub) { if (state !== 'shore') return false; $('shT').textContent = t; $('shS').textContent = sub; $('shB').innerHTML = ''; $('sheet').hidden = false; sheetTick = null; return $('shB'); }
function closeSheet() { $('sheet').hidden = true; sheetTick = null; refresh(); }
const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
function openMap() {
  const b = sheet('Sea map', 'Land a spot’s legend, then pay the fare to sail on.'); if (!b) return; const m = mk('div', 'map'); b.append(m);
  SPOTS.forEach((s, i) => { const open = i < S.open, legend = i ? SPOTS[i - 1].legend : null, met = !i || S.found[legend.id], n = s.fish.filter(f => S.found[f.id]).length, r = mk('div', 'place' + (i === S.spot ? ' here' : '')), c = mk('canvas'); c.width = 400; c.height = 224; const x = c.getContext('2d'), q = x.createLinearGradient(0, 0, 0, 224); q.addColorStop(0, s.sky[0]); q.addColorStop(.38, s.sky[2]); q.addColorStop(.4, s.water[0]); q.addColorStop(1, s.water[2]); x.fillStyle = q; x.fillRect(0, 0, 400, 224); x.fillStyle = s.sun; x.beginPath(); x.arc(310, 44, 20, 0, TAU); x.fill(); x.fillStyle = s.land; x.beginPath(); x.ellipse(60, 90, 90, 38, 0, Math.PI, 0); x.fill(); x.save(); x.translate(130, 160); paintFish(x, s.fish[open ? 3 : 1], 100); x.translate(150, -10); if (open) paintFish(x, s.fish[5], s.fish[5].k === 'octo' ? 80 : 105); x.restore(); if (!open) { x.fillStyle = '#0b1a2ab0'; x.fillRect(0, 0, 400, 224); }
    r.append(c, mk('div', '', `<h4>${s.name}</h4><p>${s.blurb}</p><p>${open ? `${n} of 7 species logged${n === 7 ? ', +25% value' : ''}. Legend: ${S.found[s.legend.id] ? s.legend.n : 'not landed yet, look near ' + Math.round(s.max * .85) + ' m'}` : met ? `Seabed at ${s.max} m` : `First land ${legend.n} in ${SPOTS[i - 1].name}`}</p>`));
    const bt = mk('button', 'btn sm' + (open ? ' alt' : ''), i === S.spot ? 'You are here' : open ? 'Sail here' : COIN + fmt(s.fare)); bt.disabled = i === S.spot || (!open && (i > S.open || !met || S.money < s.fare)); bt.onclick = () => { if (!open) { S.money -= s.fare; S.open++; S.orders = []; told = false; FX.win(); } S.spot = i; if (open) S.orders = S.orders.filter(o => o.t !== 'catch' && o.t !== 'depth'); buildScene(); shoreWorld(); closeSheet(); FX.splash(); }; r.append(bt); m.append(r); });
}
function openLog() {
  S.logNew = false; const all = Object.values(SP), n = all.filter(f => S.found[f.id]).length, b = sheet('Fish log', `${n} of 40 species. Stars at 3, 15 and 60 catches, each +10% value.`); if (!b) return;
  SPOTS.forEach((s, i) => { b.append(mk('h3', '', s.name + (spotFull(i) ? ' <small style="color:var(--green)">complete, +25%</small>' : ''))); const d = mk('div', 'log'); [...s.fish, s.legend].forEach(f => { const c = S.found[f.id], e = mk('div', 'fc' + (c ? f.leg ? ' leg' : '' : ' un')); e.append(portrait(f.id, 110, 62, !c)); e.append(mk('div', '', c ? `<b>${f.n}</b> ${S.gold[f.id] ? '★' : ''}<small>${c} caught, ${S.big[f.id] ? S.big[f.id] + ' cm' : ''}</small><span class="stars">${'★'.repeat(starsOf(f.id))}${'☆'.repeat(3 - starsOf(f.id))}</span>` : i < S.open ? `???<small>${f.leg ? 'legend, ' : ''}from ${Math.round(f.leg ? s.max * .8 : band(f)[0])} m</small>` : '???<small>far away</small>')); d.append(e); }); b.append(d); });
}
function openTank() {
  const b = sheet('Aquarium', 'Visitors pay every minute, even while you are away (up to 8 hours).'); if (!b) return; const c = mk('canvas', 'tank'); b.append(c); const row = mk('div', 'row'); b.append(row); const t = mk('div', 'grid log pick'), used = S.tank.slice(); b.append(mk('h3', '', 'Your catches'), t);
  const draw = () => { row.innerHTML = `<div class="sm">Earning <b>${COIN} ${fmt(tankRate())}</b> a minute. ${S.tank.length} of ${S.slots} places filled.</div>`; if (S.slots < 10) { const q = mk('button', 'btn sm', `Add a place ${COIN}${fmt(slotCost())}`); q.disabled = S.money < slotCost(); q.onclick = () => { const k = slotCost(); if (S.money < k) return; S.money -= k; S.slots++; FX.buy(); hud(); draw(); }; row.append(q); }
    t.innerHTML = ''; const l = Object.keys(S.found).filter(i => SP[i]).sort((a, b) => SP[b].v - SP[a].v); if (!l.length) t.append(mk('p', '', 'Catch something first and it can live here.')); l.forEach(id => { const on = S.tank.includes(id), e = mk('button', 'fc' + (on ? ' leg' : '')); e.append(portrait(id, 110, 62), mk('div', 'sm', `<b>${SP[id].n}</b><small>${on ? 'On show, tap to remove' : `+${fmt(SP[id].v * (SP[id].leg ? .5 : 1) * val('price') * .5)} a minute`}</small>`)); e.onclick = () => { if (on) S.tank = S.tank.filter(x => x !== id); else if (S.tank.length < S.slots) { S.tank.push(id); FX.buy(); } else { const worst = S.tank.slice().sort((a, b) => SP[a].v - SP[b].v)[0]; if (SP[worst].v < SP[id].v) { S.tank[S.tank.indexOf(worst)] = id; FX.buy(); toast(SP[worst].n + ' made room'); } else { FX.no(); toast('The tank is full'); return; } } draw(); save(); }; t.append(e); }); }; draw();
  const pos = {}; sheetTick = dt => { const w = c.clientWidth, h = c.clientHeight, d = Math.min(2, DPR); if (!w) return; if (c.width !== (w * d | 0)) { c.width = w * d | 0; c.height = h * d | 0; } const o = g, x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); const q = x.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#4fc6d6'); q.addColorStop(1, '#0f5580'); x.fillStyle = q; x.fillRect(0, 0, w, h); x.fillStyle = '#e2c98d'; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= w; i += 20) x.lineTo(i, h - 24 + Math.sin(i * .02) * 7); x.lineTo(w, h); x.fill(); const R = rng(3); for (let i = 0; i < 7; i++) { x.strokeStyle = i & 1 ? '#3f9c5d' : '#58b86a'; x.lineWidth = 7; x.lineCap = 'round'; const X = R() * w, z = 40 + R() * 70; x.beginPath(); x.moveTo(X, h - 14); x.quadraticCurveTo(X + Math.sin(T + i) * 14, h - z * .6, X + Math.sin(T + i) * 20, h - z); x.stroke(); }
    S.tank.forEach((id, i) => { const p = pos[id] || (pos[id] = { x: rand(.2, .8) * w, y: rand(.2, .75), d: Math.random() < .5 ? -1 : 1, s: rand(18, 40) }); p.x += p.d * p.s * dt; if (p.x < 60) p.d = 1; if (p.x > w - 60) p.d = -1; const sp = SP[id], L = Math.min(110, sp.len * 1.15); x.save(); x.translate(p.x, p.y * h + Math.sin(T * 1.3 + i) * 6); x.scale(p.d, 1); x.rotate(Math.sin(T * 5 + i) * .035); const im = p.im || (p.im = (() => { const c = document.createElement('canvas'); c.width = L * 3; c.height = L * 2.4; const y = c.getContext('2d'); y.translate(L * 1.5, L * 1.2); paintFish(y, sp, L * 2); return c; })()); x.drawImage(im, -L * .75, -L * .6, L * 1.5, L * 1.2); x.restore(); }); };
}
function openTackle() {
  const b = sheet('Tackle box', 'Pearls buy lures. Tie one on, or two with a second swivel.'); if (!b) return;
  const draw = () => { b.innerHTML = ''; const d = mk('div', 'grid'); LURES.forEach(l => { const lv = S.lures[l.id] || 0, on = S.on.includes(l.id), c = Math.round(l.cost * Math.pow(1.7, lv)), e = mk('div', 'lure' + (on ? ' on' : ''), `<h4>${l.n}<small>${lv ? 'Level ' + lv : ''}</small></h4><p>${l.d(Math.max(1, lv))}</p>`), r = mk('div', 'sm'); if (lv) { const q = mk('button', 'btn alt', on ? 'Take off' : 'Tie on'); q.onclick = () => { if (on) S.on = S.on.filter(x => x !== l.id); else { S.on.push(l.id); while (S.on.length > (S.slot2 ? 2 : 1)) S.on.shift(); } FX.tap(); draw(); }; r.append(q); } if (lv < 5) { const q = mk('button', 'btn', (lv ? 'Improve ' : 'Buy ') + PRL + c); q.disabled = S.pearls < c; q.onclick = () => { S.pearls -= c; S.lures[l.id] = lv + 1; if (!lv && S.on.length < (S.slot2 ? 2 : 1)) S.on.push(l.id); FX.buy(); hud(); draw(); save(); }; r.append(q); } e.append(r); d.append(e); }); b.append(d);
    if (!S.slot2) { const r = mk('div', 'row', '<span>Use two lures at once</span>'), q = mk('button', 'btn sm', 'Second swivel ' + PRL + 150); q.disabled = S.pearls < 150; q.onclick = () => { S.pearls -= 150; S.slot2 = true; FX.win(); hud(); draw(); }; r.append(q); b.append(r); }
    b.append(mk('h3', '', 'Paint the boat')); const h = mk('div', 'set'); HULLS.forEach(([c, n, p], i) => { const own = S.hulls.includes(i), q = mk('button', 'btn sm', `<i style="width:20px;height:20px;border-radius:50%;background:${c};display:inline-block;box-shadow:0 0 0 2px #fff"></i>${n}${own ? i === S.hull ? ' ✓' : '' : ' ' + PRL + p}`); q.disabled = !own && S.pearls < p; q.onclick = () => { if (!own) { S.pearls -= p; S.hulls.push(i); } S.hull = i; FX.buy(); hud(); draw(); save(); }; h.append(q); }); b.append(h); }; draw();
}

/* ================= input ================= */
function toWorld(e) { ptr.x = e.clientX / k - VW / 2; ptr.y = e.clientY / k; }
cv.addEventListener('pointerdown', e => { ac(); toWorld(e); ptr.lx = ptr.x; ptr.ly = ptr.y; ptr.on = true; pressing = true; if (state === 'shore') charge = 0; else if (state === 'result' && resT > .5) toShore(); else if (state !== 'toss') tx = ptr.x; });
addEventListener('pointermove', e => { toWorld(e); if (e.pointerType === 'mouse') ptr.on = true; if (state === 'down' || state === 'up') tx = ptr.x; });
function release() { pressing = false; if (state === 'shore' && charge >= 0) { const p = charge > .16 ? powNow() : 0; charge = -1; cast(p); } }
addEventListener('pointerup', e => { release(); if (e.pointerType !== 'mouse') ptr.on = false; }); addEventListener('pointercancel', () => { pressing = false; charge = -1; });
addEventListener('keydown', e => { const c = e.code; if (c === 'Escape' && openSheet()) return closeSheet(); if (openSheet() || e.target.matches?.('button') && (c === 'Space' || c === 'Enter')) return; if (c === 'ArrowLeft' || c === 'KeyA') keys.l = 1; if (c === 'ArrowRight' || c === 'KeyD') keys.r = 1; if (c.startsWith('Arrow') || c === 'Space') e.preventDefault(); if ((c === 'Space' || c === 'Enter') && !e.repeat) { ac(); pressing = true; if (state === 'shore') charge = 0; else if (state === 'result') toShore(); else if (state === 'toss') { const f = flyers.filter(f => f.y < -60).sort((a, b) => b.y - a.y)[0]; if (f) cash(f, true); } } if (c === 'KeyM') $('t-snd').click(); const n = '123456'.indexOf(e.key); if (n >= 0 && e.key) buy(Object.keys(UP)[n]); });
addEventListener('keyup', e => { const c = e.code; if (c === 'ArrowLeft' || c === 'KeyA') keys.l = 0; if (c === 'ArrowRight' || c === 'KeyD') keys.r = 0; if (c === 'Space' || c === 'Enter') release(); });
$('shX').onclick = closeSheet; $('sheet').addEventListener('pointerdown', e => { if (e.target === $('sheet')) closeSheet(); }); document.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('click', e => { const b = e.target.closest?.('button'); if (b && e.detail) b.blur(); });

/* ================= frame ================= */
function resize() { W = innerWidth; H = innerHeight; DPR = Math.min(devicePixelRatio || 1, RES[lvl]); cv.width = W * DPR | 0; cv.height = H * DPR | 0; k = Math.min(H / 660, W / 400); VW = W / k; VH = H / k; HL = Math.min(VW * .5 - 14, 400); if (VW > 900) HL = Math.min(460, VW * .5 - 130); buildScene(); if (state === 'shore') { shoreWorld(); camY = fromShore(); } }
let last = 0, slow = 0, n = 0, uiT = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; const dt = Math.min(.045, Math.max(0, raw)); if (document.hidden) return;
  // drop to lighter drawing when the machine cannot keep up
  if (raw < .25 && lvl < 3) { slow += raw; if (++n >= 50) { if (slow / n > .0215) { lvl++; quality = 0; resize(); try { localStorage.setItem('tinyFishing.q', lvl); } catch (e) { } n = -20; } else n = 0; slow = 0; } }
  if (openSheet()) { T += dt; S.money += tankRate() / 60 * dt; if (sheetTick) sheetTick(dt); hud(); return; } update(dt); render(); uiT += dt; if (uiT > .3) { uiT = 0; hud(); if (state === 'shore') { dockUI(); dotUI(); } }
}
load(); const away = clamp((Date.now() - S.last) / 60000, 0, 480), got = Math.floor(away * tankRate()); if (away > 2 && got > 0) { S.money += got; setTimeout(() => toast(`Your aquarium earned ${fmt(got)} while you were away`, 'g', 5000), 700); }
buildDock(); buildTools(); resize(); refresh(); addEventListener('resize', resize); addEventListener('visibilitychange', () => { if (document.hidden) save(); }); addEventListener('pagehide', save); setInterval(save, 15000);
window.__tf = { get S() { return S; }, get st() { return { state, hx, hy, L, D, cap: cap(), used: used(), fight, fish, haz, pearls, flyers, HL, camY, k, VW }; }, UP, cost, worth, set tx(v) { tx = v; }, press(v) { pressing = v; }, cast, step: update, buy, resize, refresh, buildScene, shoreWorld, toShore };
requestAnimationFrame(t => { last = t; frame(t); });
})();
