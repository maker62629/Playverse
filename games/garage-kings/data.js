/* Garage Kings data: car catalogue, economy, save file and customer jobs. */
'use strict';
/* =====================================================================
   GARAGE KINGS — data, stats, economy, save
   ===================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const uid = () => Math.random().toString(36).slice(2, 9);
const fmt$ = n => (n < 0 ? '-$' : '$') + Math.round(Math.abs(n)).toLocaleString('en-US');
const fmtTime = t => { if (!isFinite(t)) return '--:--.--'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2); };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- body styles drive the 3D model + aero ---------- */
const BODIES = {
  hatch:    { L: 4.25, W: 1.78, top: 0.98, nose: 0.62, tail: 0.92, cab: [-1.95, 0.85, 0.05, -1.75], roof: 1.46, wb: 2.6,  wr: 0.33, cda: 0.72 },
  sedan:    { L: 4.62, W: 1.82, top: 0.95, nose: 0.62, tail: 0.92, cab: [-1.25, 0.95, 0.15, -0.75], roof: 1.43, wb: 2.75, wr: 0.34, cda: 0.70 },
  coupe:    { L: 4.45, W: 1.88, top: 0.88, nose: 0.56, tail: 0.86, cab: [-1.55, 0.7, -0.05, -1.05], roof: 1.32, wb: 2.68, wr: 0.35, cda: 0.64 },
  fastback: { L: 4.52, W: 1.85, top: 0.88, nose: 0.55, tail: 0.80, cab: [-2.05, 0.75, -0.05, -0.95], roof: 1.30, wb: 2.45, wr: 0.35, cda: 0.62 },
  roadster: { L: 3.95, W: 1.73, top: 0.84, nose: 0.55, tail: 0.84, cab: [-0.75, 0.35, 0.05, -0.55], roof: 1.2,  wb: 2.31, wr: 0.31, cda: 0.68, soft: true },
  muscle:   { L: 4.8,  W: 1.92, top: 0.98, nose: 0.68, tail: 0.95, cab: [-1.65, 0.45, -0.25, -1.05], roof: 1.38, wb: 2.82, wr: 0.36, cda: 0.74 },
  super:    { L: 4.52, W: 1.96, top: 0.80, nose: 0.42, tail: 0.86, cab: [-1.05, 1.05, 0.15, -0.65], roof: 1.17, wb: 2.62, wr: 0.36, cda: 0.58, wedge: true },
  hyper:    { L: 4.55, W: 2.04, top: 0.84, nose: 0.44, tail: 0.88, cab: [-0.95, 1.0, 0.15, -0.55], roof: 1.21, wb: 2.71, wr: 0.37, cda: 0.55, wedge: true },
  truck:    { L: 5.3,  W: 2.0,  top: 1.2,  nose: 0.95, tail: 1.15, cab: [-0.5, 1.2, 0.85, -0.45], roof: 1.92, wb: 3.3,  wr: 0.42, cda: 1.25, bed: true },
  suv:      { L: 4.7,  W: 1.9,  top: 1.12, nose: 0.85, tail: 1.1,  cab: [-2.25, 1.0, 0.25, -2.2], roof: 1.78, wb: 2.8,  wr: 0.39, cda: 0.9 }
};

/* ---------- car catalogue (real cars) ----------
   hp, kg, grip (~lateral g), brake (~decel g), price (new / reference value) */
const CARS = {
  civic99:   { make: 'Honda', name: 'Civic EX', year: 1999, body: 'hatch', hp: 127, kg: 1150, grip: 0.85, brake: 0.85, price: 4200, drive: 'FWD', redline: 7200, used: true },
  miata04:   { make: 'Mazda', name: 'MX-5 Miata', year: 2004, body: 'roadster', hp: 142, kg: 1070, grip: 0.92, brake: 0.9, price: 7500, drive: 'RWD', redline: 7000, used: true },
  gti02:     { make: 'Volkswagen', name: 'Golf GTI', year: 2002, body: 'hatch', hp: 180, kg: 1300, grip: 0.88, brake: 0.86, price: 6800, drive: 'FWD', redline: 6800, used: true },
  mustang98: { make: 'Ford', name: 'Mustang GT', year: 1998, body: 'muscle', hp: 225, kg: 1550, grip: 0.84, brake: 0.82, price: 8500, drive: 'RWD', redline: 6000, used: true },
  s2000_03:  { make: 'Honda', name: 'S2000', year: 2003, body: 'roadster', hp: 240, kg: 1270, grip: 0.95, brake: 0.92, price: 21000, drive: 'RWD', redline: 9000, used: true },
  wrx06:     { make: 'Subaru', name: 'Impreza WRX', year: 2006, body: 'sedan', hp: 230, kg: 1430, grip: 0.92, brake: 0.88, price: 11000, drive: 'AWD', redline: 7000, used: true },
  f150_08:   { make: 'Ford', name: 'F-150', year: 2008, body: 'truck', hp: 300, kg: 2200, grip: 0.78, brake: 0.78, price: 9000, drive: 'RWD', redline: 5800, used: true },
  e46m3:     { make: 'BMW', name: 'M3 (E46)', year: 2004, body: 'coupe', hp: 333, kg: 1570, grip: 0.97, brake: 0.95, price: 24000, drive: 'RWD', redline: 8000, used: true },
  supra97:   { make: 'Toyota', name: 'Supra Turbo', year: 1997, body: 'coupe', hp: 320, kg: 1560, grip: 0.93, brake: 0.92, price: 55000, drive: 'RWD', redline: 6800, used: true },
  gtr09:     { make: 'Nissan', name: 'GT-R', year: 2009, body: 'coupe', hp: 480, kg: 1740, grip: 1.05, brake: 1.0, price: 60000, drive: 'AWD', redline: 7000, used: true },

  civicsi:   { make: 'Honda', name: 'Civic Si', year: 2026, body: 'sedan', hp: 200, kg: 1330, grip: 0.95, brake: 0.95, price: 31000, drive: 'FWD', redline: 7000 },
  gr86:      { make: 'Toyota', name: 'GR86', year: 2026, body: 'coupe', hp: 228, kg: 1270, grip: 0.98, brake: 0.97, price: 32000, drive: 'RWD', redline: 7500 },
  mx5:       { make: 'Mazda', name: 'MX-5 Miata', year: 2026, body: 'roadster', hp: 181, kg: 1060, grip: 0.98, brake: 0.97, price: 30000, drive: 'RWD', redline: 7500 },
  golfgti:   { make: 'Volkswagen', name: 'Golf GTI', year: 2026, body: 'hatch', hp: 241, kg: 1450, grip: 0.96, brake: 0.95, price: 34000, drive: 'FWD', redline: 6800 },
  wrx:       { make: 'Subaru', name: 'WRX', year: 2026, body: 'sedan', hp: 271, kg: 1540, grip: 0.99, brake: 0.96, price: 36000, drive: 'AWD', redline: 6500 },
  mustang:   { make: 'Ford', name: 'Mustang GT', year: 2026, body: 'muscle', hp: 480, kg: 1750, grip: 1.0, brake: 1.0, price: 47000, drive: 'RWD', redline: 7500 },
  camaro:    { make: 'Chevrolet', name: 'Camaro SS', year: 2024, body: 'muscle', hp: 455, kg: 1720, grip: 1.0, brake: 1.0, price: 46000, drive: 'RWD', redline: 6500 },
  supra:     { make: 'Toyota', name: 'GR Supra', year: 2026, body: 'coupe', hp: 382, kg: 1540, grip: 1.02, brake: 1.02, price: 58000, drive: 'RWD', redline: 7000 },
  m3:        { make: 'BMW', name: 'M3 Competition', year: 2026, body: 'sedan', hp: 503, kg: 1730, grip: 1.05, brake: 1.05, price: 82000, drive: 'AWD', redline: 7200 },
  gtr:       { make: 'Nissan', name: 'GT-R Nismo', year: 2024, body: 'coupe', hp: 600, kg: 1730, grip: 1.12, brake: 1.1, price: 220000, drive: 'AWD', redline: 7100 },
  p911:      { make: 'Porsche', name: '911 Carrera S', year: 2026, body: 'fastback', hp: 473, kg: 1530, grip: 1.12, brake: 1.12, price: 140000, drive: 'RWD', redline: 7500 },
  z06:       { make: 'Chevrolet', name: 'Corvette Z06', year: 2026, body: 'super', hp: 670, kg: 1560, grip: 1.18, brake: 1.15, price: 115000, drive: 'RWD', redline: 8600 },
  huracan:   { make: 'Lamborghini', name: 'Huracán EVO', year: 2024, body: 'super', hp: 631, kg: 1420, grip: 1.18, brake: 1.16, price: 260000, drive: 'AWD', redline: 8500 },
  f296:      { make: 'Ferrari', name: '296 GTB', year: 2026, body: 'super', hp: 819, kg: 1470, grip: 1.2, brake: 1.18, price: 330000, drive: 'RWD', redline: 8500 },
  gt3rs:     { make: 'Porsche', name: '911 GT3 RS', year: 2026, body: 'fastback', hp: 518, kg: 1450, grip: 1.3, brake: 1.25, price: 245000, drive: 'RWD', redline: 9000 },
  chiron:    { make: 'Bugatti', name: 'Chiron Sport', year: 2022, body: 'hyper', hp: 1479, kg: 1995, grip: 1.25, brake: 1.25, price: 3200000, drive: 'AWD', redline: 6700 }
};
for (const k in CARS) CARS[k].key = k;

/* ---------- classes ---------- */
const CLASSES = [
  { id: 'D', max: 250, entry: 200,   prize: [1500, 800, 400],        diff: 0 },
  { id: 'C', max: 350, entry: 600,   prize: [4000, 2000, 1000],      diff: 1 },
  { id: 'B', max: 450, entry: 1500,  prize: [9000, 4500, 2200],      diff: 2 },
  { id: 'A', max: 550, entry: 4000,  prize: [22000, 11000, 5500],    diff: 3 },
  { id: 'S', max: 700, entry: 10000, prize: [55000, 27000, 13000],   diff: 4 },
  { id: 'X', max: 999, entry: 30000, prize: [150000, 75000, 35000],  diff: 5 }
];
const classOf = pi => CLASSES.find(c => pi <= c.max) || CLASSES[CLASSES.length - 1];

/* ---------- upgrades ---------- */
const UPGRADES = [
  { id: 'engine', name: 'Engine tune', desc: 'Intake, exhaust and ECU map. +8% power per level.', f: 1.0 },
  { id: 'turbo',  name: 'Forced induction', desc: 'Bigger turbo or supercharger. +12% power per level.', f: 1.6 },
  { id: 'trans',  name: 'Transmission', desc: 'Short-shift gearbox and LSD. Quicker shifts and launches.', f: 0.8 },
  { id: 'weight', name: 'Weight reduction', desc: 'Carbon panels, lighter seats. −5% weight per level.', f: 1.1 },
  { id: 'tires',  name: 'Tires', desc: 'Stickier compound. +0.05 g grip per level.', f: 0.7 },
  { id: 'susp',   name: 'Suspension', desc: 'Coilovers and sway bars. +0.03 g grip per level.', f: 0.8 },
  { id: 'brakes', name: 'Brakes', desc: 'Big brake kit. Stops harder, later braking.', f: 0.6 },
  { id: 'nitro',  name: 'Nitrous', desc: 'Bigger bottle: +30% nitro per level. Does not change your class.', f: 0.5 }
];
const LEVEL_NAMES = ['Stock', 'Street', 'Sport', 'Race'];
const LEVEL_MULT = [0, 1, 2.3, 4.8];
function upgradeCost(car, id, level) {
  const u = UPGRADES.find(x => x.id === id);
  const base = CARS[car.model];
  return Math.round((350 + Math.min(base.price, 400000) * 0.035) * u.f * LEVEL_MULT[level] / 10) * 10;
}

/* ---------- condition parts ---------- */
const PARTS = [
  { id: 'engine', name: 'Engine' },
  { id: 'trans',  name: 'Gearbox' },
  { id: 'susp',   name: 'Suspension' },
  { id: 'brakes', name: 'Brakes' },
  { id: 'tires',  name: 'Tires' },
  { id: 'body',   name: 'Body' }
];

/* ---------- stats ---------- */
function deriveStats(car, useCond = true) {
  const b = CARS[car.model], u = car.upgrades, c = car.cond;
  const cf = (k, lo) => useCond ? lo + (1 - lo) * (c[k] / 100) : 1;
  const hp = b.hp * (1 + 0.08 * u.engine) * (1 + 0.12 * u.turbo) * cf('engine', 0.55);
  const kg = b.kg * (1 - 0.05 * u.weight);
  const grip = (b.grip + 0.05 * u.tires + 0.03 * u.susp) * cf('tires', 0.72) * cf('susp', 0.85);
  const brake = (b.brake + 0.07 * u.brakes) * cf('brakes', 0.6);
  const accel = (1 + 0.04 * u.trans) * cf('trans', 0.7);
  const body = BODIES[b.body];
  const cda = body.cda * (car.custom.spoiler === 'gt' ? 1.05 : 1) * (useCond ? 1 + (100 - c.body) / 400 : 1);
  return { hp, kg, grip, brake, accel, trans: u.trans, cda, drive: b.drive, redline: b.redline, body: b.body };
}
function piOf(st) {
  const pw = st.hp / st.kg * 1000;
  return Math.round(clamp(pw * 0.9 + (st.grip - 0.8) * 400 + (st.brake - 0.8) * 100 + 60 + st.trans * 5 + (st.drive === 'AWD' ? 8 : 0), 100, 999));
}
const carPI = car => piOf(deriveStats(car, false));
const topSpeed = st => Math.pow(st.hp * 745.7 * 0.92 / (0.5 * 1.2 * st.cda), 1 / 3); // m/s
const avgCond = car => PARTS.reduce((s, p) => s + car.cond[p.id], 0) / PARTS.length;
const condClass = v => v >= 75 ? 'good' : v >= 45 ? 'mid' : 'low';
function carValue(car) {
  return Math.round((car.baseValue * (0.35 + 0.65 * avgCond(car) / 100) + car.spent * 0.4) / 50) * 50;
}
const carName = car => { const b = CARS[car.model]; return b.year + ' ' + b.make + ' ' + b.name; };

/* ---------- default customization ---------- */
const PAINTS = ['#c8102e', '#f2f2ee', '#111316', '#1f4fd1', '#ffcc00', '#ff7a1a', '#2e8b57', '#7d8590', '#5b2a86', '#00a6c8', '#8a1c1c', '#c0c7ce'];
const RIMS = ['#c9ced6', '#1a1c1f', '#d4a72c', '#7b818a', '#ffffff', '#c8102e'];
const SPOILERS = [{ id: 'none', name: 'None', cost: 0 }, { id: 'lip', name: 'Ducktail lip', cost: 600 }, { id: 'wing', name: 'Street wing', cost: 1400 }, { id: 'gt', name: 'GT wing', cost: 3200 }];
const STRIPES = [{ id: 'none', name: 'None', cost: 0 }, { id: 'center', name: 'Center stripe', cost: 450 }, { id: 'twin', name: 'Twin stripes', cost: 650 }, { id: 'side', name: 'Side stripe', cost: 500 }];

function newCar(model, opts = {}) {
  const b = CARS[model];
  return {
    id: uid(), model,
    upgrades: { engine: 0, turbo: 0, trans: 0, weight: 0, tires: 0, susp: 0, brakes: 0, nitro: 0 },
    cond: opts.cond || { engine: 100, trans: 100, susp: 100, brakes: 100, tires: 100, body: 100 },
    custom: { paint: opts.paint || pick(PAINTS), rims: RIMS[0], spoiler: 'none', stripe: 'none', stripeColor: '#f2f2ee', number: randi(2, 99), tint: 0.5 },
    baseValue: opts.baseValue || Math.round(b.price * 0.82),
    spent: 0
  };
}
function randomCond(lo, hi) {
  const o = {};
  for (const p of PARTS) o[p.id] = randi(lo, hi);
  // one or two parts are usually really bad
  for (let i = 0; i < randi(0, 2); i++) o[pick(PARTS).id] = randi(12, 40);
  return o;
}

/* ---------- used market ---------- */
function makeListing(rep) {
  const usedKeys = Object.keys(CARS).filter(k => CARS[k].used);
  const newKeys = Object.keys(CARS).filter(k => !CARS[k].used && CARS[k].price < 400000 + rep * 25000);
  let model;
  if (Math.random() < 0.65) model = pick(usedKeys); else model = pick(newKeys);
  const b = CARS[model];
  const depr = b.used ? rand(0.85, 1.05) : rand(0.5, 0.72);
  const car = newCar(model, { cond: randomCond(30, 85), baseValue: Math.round(b.price * depr / 50) * 50 });
  const seller = pick(['Private seller', 'Auction lot', 'Estate sale', 'Repo yard', 'Online listing', 'Barn find']);
  const note = pick(['Runs and drives', 'Needs some work', 'Daily driven', 'Sat for a year', 'Minor fender bender', 'Smells a bit like gas', 'Mechanic special', 'Clean title']);
  return { id: uid(), car, price: Math.round(carValue(car) * rand(0.92, 1.08) / 50) * 50, seller, note };
}

/* ---------- save ---------- */
const SAVE_KEY = 'garageKings.save.v1';
let G = null; // game state
function freshState() {
  const starter = newCar('civic99', { cond: { engine: 72, trans: 78, susp: 58, brakes: 52, tires: 48, body: 64 }, baseValue: 4200, paint: '#7d8590' });
  starter.custom.number = 7;
  return {
    v: 1, money: 6000, rep: 0, repXP: 0,
    cars: [starter], activeId: starter.id, slots: 3,
    shop: { impact: false, scanner: false, torque: false, lift: false, supplier: false },
    market: [], jobs: [], records: {}, best: {}, kings: {},
    stats: { races: 0, wins: 0, podiums: 0, jobs: 0, earned: 0, flipped: 0 },
    settings: { mute: false, music: true }, created: Date.now()
  };
}
function saveGame() {
  if (!G) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(G)); } catch (e) { /* storage unavailable */ }
}
function loadGame() {
  try {
    const s = localStorage.getItem(SAVE_KEY);
    if (!s) return null;
    const d = JSON.parse(s);
    if (!d || d.v !== 1 || !Array.isArray(d.cars)) return null;
    const f = freshState();
    for (const k in f) if (d[k] === undefined) d[k] = f[k];
    for (const k in f.settings) if (d.settings[k] === undefined) d.settings[k] = f.settings[k];
    for (const k in f.shop) if (d.shop[k] === undefined) d.shop[k] = false;
    for (const c of d.cars) if (c.upgrades.nitro === undefined) c.upgrades.nitro = 0;
    for (const l of d.market) if (l.car.upgrades.nitro === undefined) l.car.upgrades.nitro = 0;
    return d;
  } catch (e) { return null; }
}
function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
const activeCar = () => G.cars.find(c => c.id === G.activeId) || G.cars[0];
/* Shop reputation levels. pay multiplies labor and tips; cap is the priciest customer car;
   board adds a customer slot to the job board. */
const REP_LEVELS = [
  { name: 'Backyard Wrench',       need: 0,   pay: 1.0,  cap: 12000 },
  { name: 'Corner Garage',         need: 8,   pay: 1.25, cap: 25000 },
  { name: 'Neighborhood Favorite', need: 20,  pay: 1.5,  cap: 40000 },
  { name: 'Trusted Mechanic',      need: 36,  pay: 1.8,  cap: 60000,  board: 1 },
  { name: 'Speed Shop',            need: 56,  pay: 2.2, cap: 90000 },
  { name: 'Performance Center',    need: 80,  pay: 2.6,  cap: 150000 },
  { name: 'Tuner Hub',             need: 110, pay: 3.2,  cap: 250000, board: 1 },
  { name: 'Pro Race Garage',       need: 150, pay: 3.9,  cap: 400000 },
  { name: 'Exotic Specialist',     need: 200, pay: 4.7,  cap: 5e6, hyper: true },
  { name: 'Celebrity Shop',        need: 260, pay: 5.6,  cap: 5e6, hyper: true, board: 1 },
  { name: 'Garage King',           need: 330, pay: 7.0,  cap: 5e6, hyper: true }
];
const MAX_REP_LV = REP_LEVELS.length - 1;
function repLevel() { let l = 0; for (let i = 0; i < REP_LEVELS.length; i++) if (G.rep >= REP_LEVELS[i].need) l = i; return l; }
const payMult = () => REP_LEVELS[repLevel()].pay;
const boardBonus = (lv = repLevel()) => REP_LEVELS.slice(0, lv + 1).reduce((s, r) => s + (r.board || 0), 0);
function addRep(n) {
  const before = repLevel();
  G.rep = Math.max(0, G.rep + n);
  const after = repLevel();
  if (after > before && typeof onRepLevelUp === 'function') onRepLevelUp(after);
  return after - before;
}
function earn(n) { G.money += n; if (n > 0) G.stats.earned += n; }

/* ---------- repair jobs ---------- */
const SHOP_UPGRADES = [
  { id: 'impact', name: 'Impact wrench', cost: 2500, desc: 'Bolts zip off in one click, and you only torque once per part.' },
  { id: 'torque', name: 'Digital torque wrench', cost: 3000, desc: 'Much wider green zone when tightening.' },
  { id: 'scanner', name: 'OBD diagnostic scanner', cost: 4000, desc: 'Inspections are instant and the scanner points at the faulty area.' },
  { id: 'supplier', name: 'Parts supplier account', cost: 6000, desc: 'Parts cost 20% less.' },
  { id: 'lift', name: 'Second lift', cost: 9000, desc: 'Two more customers on the board, and cars one shop level higher.' }
];
function ensureJobs() { const n = (G.shop.lift ? 5 : 3) + boardBonus(); while (G.jobs.length < n) G.jobs.push(makeJob()); }
const FAULTS = {
  pads:       { name: 'Worn brake pads', part: 'Brake pads', cost: 90, labor: 180, zone: 'wheelF', game: 'bolts', n: 4, complaints: ['Grinding noise every time I brake', 'My brakes squeal like crazy'] },
  tire:       { name: 'Punctured tire', part: 'Tire', cost: 160, labor: 110, zone: 'wheel', game: 'lugs', n: 5, complaints: ['One tire keeps going flat', 'The car pulls to one side and shakes'] },
  shock:      { name: 'Blown shock absorber', part: 'Shock absorber', cost: 240, labor: 260, zone: 'wheel', game: 'bolts', n: 3, complaints: ['It bounces over every bump and clunks', 'Feels floaty on the highway'] },
  battery:    { name: 'Dead battery', part: 'Battery', cost: 180, labor: 70, zone: 'battery', game: 'battery', complaints: ['It won\'t start, it just clicks', 'Needed a jump start three times this week'] },
  oil:        { name: 'Old, low oil', part: 'Engine oil (5 qt)', cost: 45, labor: 90, zone: 'engine', game: 'oil', complaints: ['The oil light came on', 'Haven\'t changed the oil in like two years'] },
  plugs:      { name: 'Fouled spark plugs', part: 'Spark plugs', cost: 70, labor: 200, zone: 'engine', game: 'bolts', n: 4, complaints: ['Engine shakes at idle and misfires', 'It stumbles when I step on the gas'] },
  alternator: { name: 'Failing alternator', part: 'Alternator', cost: 320, labor: 280, zone: 'engine', game: 'bolts', n: 3, complaints: ['Battery light flickers and the headlights dim', 'New battery, still keeps dying'] },
  radiator:   { name: 'Leaking radiator', part: 'Radiator', cost: 280, labor: 300, zone: 'radiator', game: 'bolts', n: 4, complaints: ['It overheats sitting in traffic', 'There\'s green fluid under the front'] },
  clutch:     { name: 'Worn clutch', part: 'Clutch kit', cost: 480, labor: 600, zone: 'trans', game: 'bolts', n: 6, complaints: ['The gears slip when I accelerate', 'Clutch pedal feels weird and it smells burnt'] },
  muffler:    { name: 'Rusted-out muffler', part: 'Muffler', cost: 210, labor: 170, zone: 'exhaust', game: 'bolts', n: 3, complaints: ['Loud rattling from under the back', 'It suddenly sounds like a race car, and not in a good way'] },
  bulb:       { name: 'Burnt-out headlight', part: 'Headlight bulb', cost: 25, labor: 40, zone: 'headlights', game: 'bulb', complaints: ['One headlight is out', 'Got pulled over for a dead headlight'] }
};
const OWN_FIX = {
  engine: { name: 'Engine rebuild', part: 'Engine rebuild kit', base: 480, zone: 'engine', game: 'bolts', n: 4 },
  trans:  { name: 'Gearbox overhaul', part: 'Gearbox parts kit', base: 380, zone: 'trans', game: 'bolts', n: 5 },
  susp:   { name: 'Suspension refresh', part: 'Shocks & bushings', base: 320, zone: 'wheelFL', game: 'bolts', n: 3 },
  brakes: { name: 'Brake job', part: 'Pads & rotors', base: 220, zone: 'wheelFR', game: 'bolts', n: 4 },
  tires:  { name: 'New tires', part: 'Set of 4 tires', base: 300, zone: 'wheelRL', game: 'lugs', n: 5 },
  body:   { name: 'Body repair', part: 'Filler & paint', base: 260, zone: 'body', game: 'dents' }
};
const CUSTOMERS = ['Maria G.', 'Dave from accounting', 'Pastor Jim', 'Coach Riley', 'Mrs. Kowalski', 'Tyler (again)', 'Priya S.', 'Big Mike', 'Grandpa Joe', 'Ashley P.', 'Dr. Okafor', 'The Hendersons', 'Luis R.', 'Brenda at the diner', 'Mr. Tanaka', 'Kim, the realtor', 'Officer Daniels', 'Sam the plumber'];

function laborMult(model) { return 1 + Math.min(CARS[model].price, 400000) / 120000; }
function partPrice(c) { return Math.round(c * (G.shop.supplier ? 0.8 : 1)); }
function makeJob() {
  const lv = Math.min(MAX_REP_LV, repLevel() + (G.shop.lift ? 1 : 0));
  const tier = REP_LEVELS[lv];
  // favor the top of the allowed range so higher levels really bring pricier cars
  let models = Object.keys(CARS).filter(k => CARS[k].price <= tier.cap && (CARS[k].body !== 'hyper' || tier.hyper));
  const prices = models.map(k => CARS[k].price).sort((a, b) => a - b);
  const floor = prices[Math.floor(prices.length * Math.min(0.8, lv * 0.08))];
  if (Math.random() < 0.75) models = models.filter(k => CARS[k].price >= floor);
  const model = pick(models);
  const ids = Object.keys(FAULTS);
  const main = pick(ids);
  const faults = [mkFault(main)];
  const extra = Math.random() < 0.25 + lv * 0.045 ? 1 + (lv >= 4 && Math.random() < 0.4 ? 1 : 0) : 0;
  for (let i = 0; i < extra; i++) {
    const f = pick(ids.filter(x => !faults.some(y => y.fid === x)));
    faults.push(mkFault(f));
  }
  const m = laborMult(model);
  const est = faults.slice(0, 1).reduce((s, f) => s + FAULTS[f.fid].labor * m + FAULTS[f.fid].cost * 1.3, 0);
  return { id: uid(), customer: pick(CUSTOMERS), model, faults, complaint: pick(FAULTS[main].complaints), mult: m, estimate: Math.round(est / 10) * 10 };
}
function mkFault(fid) {
  const F = FAULTS[fid];
  let zone = F.zone;
  if (zone === 'wheelF') zone = pick(['wheelFL', 'wheelFR']);
  if (zone === 'wheel') zone = pick(['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR']);
  return { fid, zone, found: false, fixed: false };
}

