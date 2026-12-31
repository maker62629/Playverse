'use strict';
/* Scrapforge Arena: parts, leagues, opponents, shop and the save file. No drawing in here. */
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
const todayKey = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
const GRID = 7;
const CATS = [['all', 'All'], ['core', 'Core'], ['armor', 'Armour'], ['move', 'Drive'], ['weapon', 'Weapons'], ['power', 'Power'], ['gadget', 'Gadgets']];
// pw > 0 draws power, pw < 0 supplies power. league = league index that unlocks it in the catalog. rare = only in daily deals.
const PARTS = {
  core:   { name: 'Scrap Core', cat: 'core', hp: 120, w: 10, pw: -4, cost: 200, league: 0, desc: 'The heart of your bot. Lose it and you lose. Supplies 4 power.' },
  core2:  { name: 'Forge Core', cat: 'core', hp: 185, w: 14, pw: -7, cost: 450, league: 2, desc: 'Heavier core with a thicker shell. Supplies 7 power.' },
  core3:  { name: 'Quantum Core', cat: 'core', hp: 260, w: 15, pw: -11, cost: 950, rare: true, desc: 'Exotic core that bends hits around itself. Supplies 11 power.' },
  plate:  { name: 'Scrap Plate', cat: 'armor', hp: 45, w: 3, pw: 0, cost: 20, league: 0, desc: 'Cheap bolted sheet metal. Light and good for bulk.' },
  steel:  { name: 'Steel Plate', cat: 'armor', hp: 75, w: 5, pw: 0, cost: 55, league: 1, armor: 0.1, desc: 'Solid plate. Shrugs off 10% of incoming damage.' },
  titan:  { name: 'Titan Plate', cat: 'armor', hp: 115, w: 7, pw: 0, cost: 130, league: 3, armor: 0.2, desc: 'Heavy alloy slab. Blocks 20% of incoming damage.' },
  reactive:{ name: 'Reactive Plate', cat: 'armor', hp: 85, w: 5, pw: 1, cost: 260, rare: true, armor: 0.15, reflect: 0.35, desc: 'Charged plate that zaps attackers for 35% of melee damage taken.' },
  wheel:  { name: 'Wheel', cat: 'move', hp: 30, w: 3, pw: 1, cost: 25, league: 0, thrust: 260, turn: 1.1, grip: 0.8, desc: 'Fast and light. Turns well, but grip is loose.' },
  tread:  { name: 'Tread', cat: 'move', hp: 60, w: 6, pw: 2, cost: 70, league: 1, thrust: 330, turn: 0.85, grip: 1.15, desc: 'Strong pushing power and grip. Tough to knock around.' },
  legs:   { name: 'Stomper Legs', cat: 'move', hp: 75, w: 7, pw: 2, cost: 120, league: 2, thrust: 230, turn: 1.4, grip: 1.3, stable: 0.4, desc: 'Slow but nimble. Cuts knockback by 40% and grips hard.' },
  magtread:{ name: 'Mag Treads', cat: 'move', hp: 80, w: 6, pw: 3, cost: 300, rare: true, thrust: 420, turn: 1.0, grip: 1.45, stable: 0.2, desc: 'Magnetic tracks with huge thrust and grip.' },
  saw:    { name: 'Buzz Saw', cat: 'weapon', hp: 45, w: 5, pw: 3, cost: 40, league: 0, wk: 'contact', dps: 38, reach: 9, desc: 'Spinning blade. Shreds whatever it touches, all the time.' },
  spike:  { name: 'Ram Spike', cat: 'weapon', hp: 45, w: 3, pw: 0, cost: 20, league: 0, wk: 'ram', ram: 0.34, reach: 6, desc: 'No power needed. Deals damage based on ramming speed.' },
  hammer: { name: 'Hammer', cat: 'weapon', hp: 45, w: 8, pw: 4, cost: 120, league: 1, wk: 'hammer', dmg: 52, cd: 1.9, reach: 18, desc: 'Big overhead slam that also cracks nearby parts.' },
  drill:  { name: 'Drill', cat: 'weapon', hp: 40, w: 6, pw: 3, cost: 90, league: 1, wk: 'contact', dps: 30, reach: 11, pierce: true, desc: 'Bores straight through armour (ignores damage reduction).' },
  flipper:{ name: 'Flipper', cat: 'weapon', hp: 50, w: 7, pw: 4, cost: 140, league: 2, wk: 'flip', dmg: 12, cd: 2.6, reach: 18, force: 1, desc: 'Launches enemies into the air. Landing hurts, and pits are deadly.' },
  flame:  { name: 'Flamethrower', cat: 'weapon', hp: 30, w: 5, pw: 4, cost: 110, league: 2, wk: 'flame', dps: 24, range: 58, cone: 0.42, desc: 'Short cone of fire that keeps parts burning after.' },
  cannon: { name: 'Cannon', cat: 'weapon', hp: 40, w: 8, pw: 5, cost: 170, league: 3, wk: 'cannon', dmg: 34, cd: 1.5, range: 420, spd: 560, desc: 'Fires heavy slugs at long range with knockback.' },
  plasma: { name: 'Plasma Saw', cat: 'weapon', hp: 40, w: 5, pw: 5, cost: 320, rare: true, wk: 'contact', dps: 62, reach: 10, desc: 'Superheated blade with brutal damage.' },
  rail:   { name: 'Railgun', cat: 'weapon', hp: 40, w: 9, pw: 7, cost: 420, rare: true, wk: 'cannon', dmg: 72, cd: 3.0, range: 640, spd: 1500, rail: true, desc: 'Hypersonic slug that punches through two parts.' },
  inferno:{ name: 'Inferno Jet', cat: 'weapon', hp: 35, w: 5, pw: 5, cost: 300, rare: true, wk: 'flame', dps: 36, range: 70, cone: 0.5, desc: 'A longer, hotter flamethrower.' },
  cell:   { name: 'Power Cell', cat: 'power', hp: 25, w: 3, pw: -10, cost: 30, league: 0, desc: 'Supplies 10 power. Pops when destroyed.' },
  pack:   { name: 'Battery Pack', cat: 'power', hp: 40, w: 5, pw: -20, cost: 90, league: 1, desc: 'Supplies 20 power. Pops when destroyed.' },
  reactor:{ name: 'Reactor', cat: 'power', hp: 55, w: 8, pw: -34, cost: 230, league: 3, desc: 'Supplies 34 power. Big blast when destroyed.' },
  fusion: { name: 'Fusion Cell', cat: 'power', hp: 50, w: 6, pw: -48, cost: 480, rare: true, desc: 'Supplies 48 power in a compact shell.' },
  shield: { name: 'Shield Emitter', cat: 'gadget', hp: 30, w: 5, pw: 5, cost: 150, league: 2, gk: 'shield', absorb: 45, dur: 3, cd: 9, desc: 'Raises a bubble that soaks 45 damage when enemies get close.' },
  repair: { name: 'Repair Module', cat: 'gadget', hp: 30, w: 4, pw: 4, cost: 140, league: 2, gk: 'repair', heal: 6, rad: 2.6, desc: 'Welds nearby damaged parts back together (6 HP/s).' },
  jets:   { name: 'Jump Jets', cat: 'gadget', hp: 30, w: 3, pw: 3, cost: 100, league: 1, gk: 'jets', cd: 6, desc: 'Blasts the bot into the air: dodges hazards, hops over pits.' },
};
const PART_IDS = Object.keys(PARTS);
PART_IDS.forEach(id => { PARTS[id].id = id; });
const BUY_ORDER = ['core', 'plate', 'wheel', 'saw', 'spike', 'cell', 'steel', 'tread', 'hammer', 'drill', 'pack', 'jets', 'core2', 'legs', 'flipper', 'flame', 'shield', 'repair', 'titan', 'cannon', 'reactor'];
var RARES = PART_IDS.filter(id => PARTS[id].rare);
const ROT_FUNCTIONAL = p => p.cat === 'weapon' || p.gk === 'jets';

/* level scaling */
const MAXLV = 5;
const hpMul = L => 1 + 0.15 * (L - 1);
const dmgMul = L => 1 + 0.12 * (L - 1);
const thrMul = L => 1 + 0.07 * (L - 1);
const capMul = L => 1 + 0.1 * (L - 1);
function partLevel(id, levels) { return (levels && levels[id]) || 1; }
function upgradeCost(id, L) { return Math.round((PARTS[id].cost + 60) * 0.65 * L); }
function partPower(def, L) { return def.pw < 0 ? Math.round(def.pw * capMul(L)) : def.pw; }
function partDPS(def, L) {
  const m = dmgMul(L);
  switch (def.wk) {
    case 'contact': return def.dps * m;
    case 'ram': return 9 * m;
    case 'hammer': return def.dmg / def.cd * m * 1.3;
    case 'flip': return def.dmg / def.cd * m + 6;
    case 'flame': return def.dps * m + 3;
    case 'cannon': return def.dmg / def.cd * m;
  }
  return 0;
}

/* ===================== DESIGNS ===================== */
// grid: array of 49 cells, each null or [partId, rot]
const gi = (x, y) => y * GRID + x;
function emptyGrid() { return new Array(GRID * GRID).fill(null); }
function cloneGrid(g) { return g.map(c => c ? [c[0], c[1]] : null); }
function countParts(grid) { const c = {}; grid.forEach(cell => { if (cell) c[cell[0]] = (c[cell[0]] || 0) + 1; }); return c; }

function designStats(grid, levels) {
  let hp = 0, w = 0, supply = 0, draw = 0, thrust = 0, turnSum = 0, moveN = 0, dps = 0, n = 0, cores = 0, weapons = 0, armorHP = 0;
  grid.forEach(c => {
    if (!c) return; const d = PARTS[c[0]]; if (!d) return; const L = partLevel(c[0], levels);
    n++; hp += d.hp * hpMul(L); w += d.w;
    const p = partPower(d, L); if (p < 0) supply -= p; else draw += p;
    if (d.cat === 'move') { thrust += d.thrust * thrMul(L); turnSum += d.turn; moveN++; }
    if (d.cat === 'core') cores++;
    if (d.cat === 'weapon') { weapons++; dps += partDPS(d, L); }
    if (d.cat === 'armor') armorHP += d.hp * hpMul(L);
  });
  const mass = Math.max(1, w);
  const speed = moveN ? 6.8 * thrust / mass : 0;
  const avgTurn = moveN ? turnSum / moveN : 0;
  const turnRate = moveN ? 1.0 + 3.0 * Math.min(1, thrust * avgTurn / (mass * 22)) : 0;
  return { hp, w, supply, draw, thrust, speed, turnRate, dps, n, cores, weapons, moveN, armorHP };
}

// connectivity flood fill from the core
function connectedSet(grid) {
  const coreIdx = grid.findIndex(c => c && PARTS[c[0]] && PARTS[c[0]].cat === 'core');
  const seen = new Set(); if (coreIdx < 0) return seen;
  const st = [coreIdx]; seen.add(coreIdx);
  while (st.length) {
    const i = st.pop(), x = i % GRID, y = (i / GRID) | 0;
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) return;
      const j = gi(nx, ny); if (grid[j] && !seen.has(j)) { seen.add(j); st.push(j); }
    });
  }
  return seen;
}

function validateDesign(grid, levels, inv) {
  const issues = []; const s = designStats(grid, levels);
  if (s.n === 0) { issues.push({ t: 'bad', m: 'The grid is empty. Start with a Core.' }); return { ok: false, issues, stats: s }; }
  if (s.cores === 0) issues.push({ t: 'bad', m: 'Needs a Core. Every bot must have exactly one.' });
  if (s.cores > 1) issues.push({ t: 'bad', m: 'Only one Core allowed (you have ' + s.cores + ').' });
  if (s.cores === 1) {
    const con = connectedSet(grid); const loose = s.n - con.size;
    if (loose > 0) issues.push({ t: 'bad', m: loose + ' part' + (loose > 1 ? 's are' : ' is') + ' not connected to the Core. Parts must touch edge to edge.', loose: true });
  }
  if (s.moveN === 0) issues.push({ t: 'bad', m: 'No wheels, treads or legs. The bot cannot move.' });
  if (s.draw > s.supply) issues.push({ t: 'bad', m: 'Power overload: uses ' + s.draw + ' but supplies ' + s.supply + '. Add a battery or remove powered parts.' });
  if (s.moveN && s.speed < 38) issues.push({ t: 'bad', m: 'Too heavy to move (speed ' + Math.round(s.speed) + ', minimum 38). Add more drive parts or lighten the build.' });
  if (inv) {
    const c = countParts(grid);
    Object.keys(c).forEach(id => { const own = inv[id] || 0; if (c[id] > own) issues.push({ t: 'bad', m: 'Uses ' + c[id] + ' x ' + PARTS[id].name + ' but you own ' + own + '. Buy more in the Shop.' }); });
  }
  if (s.weapons === 0) issues.push({ t: 'warn', m: 'No weapons. It can only win by pushing or on time.' });
  if (s.moveN && s.speed < 60 && s.speed >= 38) issues.push({ t: 'warn', m: 'Very slow. Enemies will out-maneuver you.' });
  // core exposure warning
  const ci = grid.findIndex(c => c && PARTS[c[0]].cat === 'core');
  if (ci >= 0) { const x = ci % GRID, y = (ci / GRID) | 0; let open = 0; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID || !grid[gi(nx, ny)]) open++; }); if (open >= 2) issues.push({ t: 'warn', m: 'Core is exposed on ' + open + ' sides. Surround it with parts.' }); }
  const ok = !issues.some(i => i.t === 'bad');
  if (ok) issues.unshift({ t: 'ok', m: 'Ready to fight.' });
  return { ok, issues, stats: s };
}

const CODE = { C: 'core', Q: 'core2', X: 'core3', p: 'plate', t: 'steel', T: 'titan', r: 'reactive', w: 'wheel', d: 'tread', l: 'legs', m: 'magtread', s: 'saw', k: 'spike', h: 'hammer', o: 'drill', f: 'flipper', F: 'flame', c: 'cannon', z: 'plasma', g: 'rail', i: 'inferno', b: 'cell', B: 'pack', R: 'reactor', u: 'fusion', S: 'shield', H: 'repair', J: 'jets' };
function autoRot(g, x, y, id) {
  const d = PARTS[id]; if (!ROT_FUNCTIONAL(d)) return 0;
  if (d.gk === 'jets') return 0;
  const free = (xx, yy) => xx < 0 || yy < 0 || xx >= GRID || yy >= GRID || !g[gi(xx, yy)];
  if (free(x, y - 1)) return 0;
  if (x < 3 && free(x - 1, y)) return 3;
  if (x > 3 && free(x + 1, y)) return 1;
  if (x === 3 && free(x - 1, y)) return 3;
  if (free(x, y + 1)) return 2;
  return 0;
}
function gridFromAscii(rows) {
  const g = emptyGrid();
  rows.forEach((r, y) => { for (let x = 0; x < GRID; x++) { const ch = r[x]; if (CODE[ch]) g[gi(x, y)] = [CODE[ch], 0]; } });
  g.forEach((c, i) => { if (c) c[1] = autoRot(g, i % GRID, (i / GRID) | 0, c[0]); });
  return g;
}

const LEAGUES = [
  { name: 'Rust Bucket League', short: 'Rust', team: 4, arena: 0, lv: [1, 1], skill: [0.1, 0.35], size: [8, 13],
    desc: 'Backyard brawlers made of whatever they found. Buzz saws, spikes and wobbly wheels.',
    pool: { w: ['saw', 'saw', 'spike'], a: ['plate'], m: ['wheel'], p: ['cell'], g: [] },
    names: ['Tin Grinner', 'Lugnut', 'Scrapper Jr.', 'Rattlecan', 'Bolt Biter'],
    champ: { name: 'Grinder Gus', ai: 'aggr', rows: ['.......', '..sks..', '.ppppp.', '.wpCpw.', '.wpbpw.', '..ppp..', '.......'] } },
  { name: 'Iron Circuit', short: 'Iron', team: 2, arena: 1, lv: [1, 2], skill: [0.35, 0.55], size: [12, 17],
    desc: 'Serious garages with steel plating. Hammers, drills and treads that push hard.',
    pool: { w: ['hammer', 'drill', 'saw', 'spike'], a: ['steel', 'plate'], m: ['tread', 'wheel'], p: ['pack', 'cell'], g: ['jets'] },
    names: ['Rivet Rex', 'Gearjaw', 'Piston Pete', 'Crankshaft', 'Steel Toe'],
    champ: { name: 'Anvil Duke', ai: 'def', rows: ['.......', '..h.h..', '.tptpt.', '.dpCpd.', '.dtBtd.', '..tbt..', '.......'] } },
  { name: 'Neon Smelter', short: 'Smelter', team: 1, arena: 2, lv: [2, 3], skill: [0.5, 0.7], size: [15, 21],
    desc: 'Molten metal and flipper tricks. Watch the pits: these bots love to toss you in.',
    pool: { w: ['flame', 'flipper', 'hammer', 'saw'], a: ['steel'], m: ['legs', 'tread'], p: ['pack'], g: ['shield', 'jets', 'repair'] },
    names: ['Slagheap', 'Ember Mite', 'Kiln Kid', 'Torchlight', 'Crucibelle'],
    champ: { name: 'Pyre Queen', ai: 'flank', rows: ['.......', '..FfF..', '.ltttl.', '.tSQHt.', '.dtBtd.', '..pbp..', '.......'] } },
  { name: 'Titan Forge', short: 'Titan', team: 5, arena: 3, lv: [3, 4], skill: [0.65, 0.85], size: [18, 24],
    desc: 'Factory-built war machines. Titan armour, cannons and reactors. Respect the range.',
    pool: { w: ['cannon', 'hammer', 'drill', 'flipper', 'flame'], a: ['titan', 'steel'], m: ['tread', 'legs'], p: ['reactor', 'pack'], g: ['repair', 'shield', 'jets'] },
    names: ['Bulwark', 'Mortar Mule', 'Ironclad Ivy', 'Overpressure', 'Gantry'],
    champ: { name: 'Siege Engine', ai: 'def', rows: ['.......', '.c.c.c.', '.TTTTT.', '.dHQHd.', '.dTRTd.', '..TJT..', '.......'] } },
  { name: 'Apex Crucible', short: 'Apex', team: 3, arena: 4, lv: [4, 5], skill: [0.82, 1.0], size: [21, 27],
    desc: 'The best builders alive, with rare parts and fully upgraded gear. Only legends walk out.',
    pool: { w: ['plasma', 'rail', 'flipper', 'hammer', 'drill', 'inferno', 'cannon'], a: ['titan', 'reactive'], m: ['magtread', 'tread', 'legs'], p: ['fusion', 'reactor'], g: ['shield', 'repair', 'jets'] },
    names: ['Vanta', 'Null Saint', 'Hexblade', 'Omega Vise', 'Lady Ruin'],
    champ: { name: 'Apex Overlord', ai: 'aggr', rows: ['.......', '.zfgfz.', '.rTTTr.', '.mTXTm.', '.mSuHm.', '..TJT..', '.......'] } },
];
const AI_NAMES = { aggr: 'Aggressive', def: 'Defensive', flank: 'Flanker' };

const OPP_SEEDS = [[0, 8, 11, 1, 7], [6, 3, 1, 1, 7], [2, 6, 0, 6, 8], [13, 1, 1, 6, 13], [3, 7, 3, 1, 4]];
const CHAMP_LV = [1, 1, 2, 1, 1];
function genOpponent(L, idx, seedOverride) {
  const lg = LEAGUES[L];
  if (idx === 5) {
    const grid = gridFromAscii(lg.champ.rows);
    return { name: lg.champ.name, ai: lg.champ.ai, grid, lvl: CHAMP_LV[L], skill: Math.min(1, lg.skill[1] + 0.08), champ: true, team: lg.team };
  }
  const seed = seedOverride != null ? seedOverride : OPP_SEEDS[L][idx];
  const rng = mulberry32(9001 + L * 131 + idx * 17 + seed * 7919);
  const rp = a => a[Math.floor(rng() * a.length)];
  const g = emptyGrid();
  const put = (x, y, id) => { if (x < 0 || y < 0 || x >= GRID || y >= GRID || g[gi(x, y)]) return false; g[gi(x, y)] = [id, 0]; return true; };
  const pair = (x, y, id) => { const a = put(x, y, id); if (x !== 3) put(6 - x, y, id); return a; };
  const n = Math.round(lerp(lg.size[0], lg.size[1], idx / 4));
  put(3, 3, L >= 2 ? 'core2' : 'core');
  // drive
  const mv = rp(lg.pool.m); pair(2, 3, mv); pair(2, 4, mv); if (n > 18) pair(2, 2, mv);
  // weapons
  const nw = clamp(Math.round(n / 7), 1, 5);
  const wslots = [[3, 2], [2, 2], [1, 3], [3, 1], [2, 1], [1, 2]];
  let wi = 0, placed = 0;
  const mainW = rp(lg.pool.w.filter(w => w !== 'spike')), sideW = rp(lg.pool.w);
  while (placed < nw && wi < wslots.length) {
    const [x, y] = wslots[wi++]; if (g[gi(x, y)]) continue;
    const id = placed === 0 ? mainW : (rng() < 0.6 ? mainW : sideW);
    if (x === 3 && y === 1 && !g[gi(3, 2)]) continue;
    pair(x, y, id); placed += x === 3 ? 1 : 2;
  }
  // bridge any weapon at (2,1)/(1,2) etc: fill supports later via armor fill
  // gadgets
  if (lg.pool.g.length && rng() < 0.4 + L * 0.15) pair(2, 5, rp(lg.pool.g));
  // power
  const powerCells = [[3, 4], [3, 5], [1, 4], [1, 5]];
  let pc = 0;
  const powerOK = () => { const s = designStats(g, null); return s.supply >= s.draw; };
  while (!powerOK() && pc < powerCells.length) { const [x, y] = powerCells[pc++]; const pid = rp(lg.pool.p); if (g[gi(x, y)]) continue; pair(x, y, pid); }
  // armor fill: cells adjacent to existing parts, prefer near centre and sides
  let guard = 0;
  while (designStats(g, null).n < n && guard++ < 80) {
    const cand = [];
    for (let y = 0; y < GRID; y++) for (let x = 0; x <= 3; x++) {
      if (g[gi(x, y)]) continue;
      const adj = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < GRID && ny < GRID && g[gi(nx, ny)]; });
      if (!adj) continue;
      const score = -Math.abs(y - 3) * 0.7 - Math.abs(x - 3) * 0.4 + rng() * 1.2 + (y === 0 ? -3 : 0) + (y === 6 ? -2 : 0);
      cand.push({ x, y, score });
    }
    if (!cand.length) break;
    cand.sort((a, b) => b.score - a.score);
    const c = cand[0]; pair(c.x, c.y, rp(lg.pool.a));
  }
  // fix-ups: power and speed
  for (let k = 0; k < 6 && !powerOK(); k++) {
    const ai = g.findIndex((c, i) => c && PARTS[c[0]].cat === 'armor' && (i % GRID) <= 3);
    if (ai < 0) break; const x = ai % GRID, y = (ai / GRID) | 0; g[ai] = null; if (x !== 3) g[gi(6 - x, y)] = null; pair(x, y, rp(lg.pool.p));
  }
  let st = designStats(g, null), kk = 0;
  while (st.speed < 55 && kk++ < 6) {
    const ai = g.map((c, i) => i).filter(i => g[i] && PARTS[g[i][0]].cat === 'armor' && (i % GRID) <= 3).pop();
    if (ai == null) break; const x = ai % GRID, y = (ai / GRID) | 0; g[ai] = null; if (x !== 3) g[gi(6 - x, y)] = null; st = designStats(g, null);
  }
  // remove anything disconnected
  const con = connectedSet(g); g.forEach((c, i) => { if (c && !con.has(i)) g[i] = null; });
  g.forEach((c, i) => { if (c) c[1] = autoRot(g, i % GRID, (i / GRID) | 0, c[0]); });
  const ai = ['aggr', 'flank', 'def'][Math.floor(rng() * 3)];
  const lvl = Math.round(lerp(lg.lv[0], lg.lv[1], idx / 4));
  return { name: lg.names[idx], ai: idx === 0 ? 'aggr' : ai, grid: g, lvl, skill: lerp(lg.skill[0], lg.skill[1], idx / 5), champ: false, team: lg.team };
}
// early opponents hit softer, so the first league teaches the game
const foeDmg = (L, i) => clamp(.5 + (L * 6 + i) * .05, .5, 1) * (L > 1 && i === 4 ? .85 : 1);
const OPP_CACHE = {};
function getOpponent(L, i) { const k = L + ':' + i; return OPP_CACHE[k] || (OPP_CACHE[k] = genOpponent(L, i)); }
function oppReward(L, i, first) {
  let r = 60 + 30 * L + 6 * i + L * L * 10; if (i === 5) r = Math.round(r * 2.2);
  return first ? r : Math.round(r * 0.5);
}
function lossReward(L) { return 15 + 10 * L; }
function oppUnlocked(L, i) { if (L > SAVE.league.unlocked) return false; return i === 0 || !!SAVE.league.beaten[L][i - 1]; }
function oppDifficulty(L, i) { return clamp(Math.round(1 + L + i / 3), 1, 7); }

/* ---------- daily shop ---------- */
function dailyOffers() {
  const day = todayKey();
  if (SAVE.shop.day !== day) { SAVE.shop.day = day; SAVE.shop.bought = []; writeSave(); }
  const rng = mulberry32(hashStr('scrapforge' + day));
  const unlockedCommons = PART_IDS.filter(id => !PARTS[id].rare && (PARTS[id].league || 0) <= SAVE.league.unlocked + 1);
  const offers = [];
  const used = new Set();
  // two rare slots, four discounted parts
  for (let k = 0; k < 6; k++) {
    let id, rare = k < 2;
    for (let tries = 0; tries < 20; tries++) {
      id = rare ? RARES[Math.floor(rng() * RARES.length)] : unlockedCommons[Math.floor(rng() * unlockedCommons.length)];
      if (!used.has(id)) break;
    }
    used.add(id);
    const disc = rare ? 1 : [0.6, 0.7, 0.75, 0.8][Math.floor(rng() * 4)];
    const qty = rare ? 1 : (PARTS[id].cost < 60 ? 3 : PARTS[id].cost < 150 ? 2 : 1);
    offers.push({ slot: k, id, rare, qty, price: Math.round(PARTS[id].cost * qty * disc), disc });
  }
  return offers;
}
function msToMidnight() { const n = new Date(), m = new Date(n); m.setHours(24, 0, 0, 0); return m - n; }

/* ---------- arenas ---------- */
const HX = 17, HZ = 11, CUT = 5;
const ARENAS = [
  { n: 'The Scrapyard', hz: [['saw', -7, -4], ['saw', 7, 4]] },
  { n: 'Iron Works', hz: [['slam', -14, -8], ['slam', 14, -8], ['slam', -14, 8], ['slam', 14, 8], ['saw', 0, 0]] },
  { n: 'The Smelter', hz: [['vent', -5, 0], ['vent', 5, 0], ['pit', 0, -7], ['pit', 0, 7]] },
  { n: 'Titan Floor', hz: [['spin', 0, 0], ['slam', -14, -8], ['slam', 14, 8], ['vent', 11, -6], ['vent', -11, 6]] },
  { n: 'The Crucible', hz: [['pit', -9, 5], ['pit', 9, -5], ['saw', 0, -6], ['saw', 0, 6], ['spin', 0, 0]] }
];

/* ---------- save ---------- */
const SAVE_KEY = 'scrapforge_save_v2';
const newSave = () => ({ v: 2, scrap: 150, inv: { core: 1, plate: 6, wheel: 4, saw: 2, spike: 2, cell: 1 }, lvl: {}, designs: [{ name: 'Rustbucket', grid: starterGrid() }, null, null, null], active: 0, paint: 0,
  league: { unlocked: 0, beaten: [0, 1, 2, 3, 4].map(() => [0, 0, 0, 0, 0, 0]) }, shop: { day: '', bought: [] }, stats: { fights: 0, wins: 0, kos: 0, torn: 0, rumble: 0, fast: 0 }, set: { sfx: .8, music: .5, mute: false, shake: true, steer: 'point', auto: false }, seen: {} });
let SAVE;
function starterGrid() { return gridFromAscii(['.......', '.......', '.psksp.', '.pwCwp.', '..wbw..', '...p...', '.......']); }
function loadSave() {
  SAVE = newSave(); try {
    const raw = localStorage.getItem(SAVE_KEY), old = !raw && localStorage.getItem('scrapforge_save_v1'), d = JSON.parse(raw || old || 'null'); if (!d) return;
    const okGrid = g => Array.isArray(g) && g.length === 49 ? g.map(c => c && PARTS[c[0]] ? [c[0], c[1] | 0] : null) : null, ds = (d.designs || []).slice(0, 4).map(x => x && okGrid(x.grid) ? { name: String(x.name || 'Bot').slice(0, 16), grid: okGrid(x.grid) } : null);
    SAVE.scrap = Math.max(0, Math.round(+d.scrap || 0)); if (d.inv) { SAVE.inv = {}; for (const k in d.inv) if (PARTS[k] && d.inv[k] > 0) SAVE.inv[k] = d.inv[k] | 0; } for (const k in d.lvl || {}) if (PARTS[k]) SAVE.lvl[k] = clamp(d.lvl[k] | 0, 1, MAXLV);
    if (ds.some(Boolean)) { while (ds.length < 4) ds.push(null); SAVE.designs = ds; SAVE.active = ds[d.active] ? d.active : ds.findIndex(Boolean); }
    if (d.league && Array.isArray(d.league.beaten) && d.league.beaten.length === 5) SAVE.league = { unlocked: clamp(d.league.unlocked | 0, 0, 4), beaten: d.league.beaten.map(r => [0, 1, 2, 3, 4, 5].map(i => r && r[i] ? 1 : 0)) };
    if (d.shop && Array.isArray(d.shop.bought)) SAVE.shop = d.shop;
    if (raw) { Object.assign(SAVE.stats, d.stats); Object.assign(SAVE.set, d.set); Object.assign(SAVE.seen, d.seen); SAVE.paint = d.paint | 0; } else if (d.stats) { SAVE.stats.fights = d.stats.fights | 0; SAVE.stats.wins = d.stats.wins | 0; SAVE.stats.kos = d.stats.kos | 0; }
  } catch (e) { SAVE = newSave(); }
}
function writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) { /* storage blocked */ } }

/* ---------- build one for me: tries many symmetrical layouts from the parts you own ---------- */
function autoBuild(inv, levels, tries = 240) {
  let best = null, bs = -1; const cores = Object.keys(inv).filter(k => PARTS[k].cat === 'core' && inv[k] > 0).sort((a, b) => PARTS[b].hp - PARTS[a].hp);
  if (!cores.length) return null;
  for (let t = 0; t < tries; t++) {
    const left = { ...inv }, g = emptyGrid(), own = cat => Object.keys(left).filter(k => PARTS[k].cat === cat && left[k] > 0), val = k => PARTS[k].cost * (.4 + Math.random()), take = (x, y, k) => { if (!k || g[gi(x, y)] || !left[k]) return false; g[gi(x, y)] = [k, 0]; left[k]--; return true; }, pair = (x, y, k) => { if (x === 3) return take(x, y, k); if (left[k] >= 2 && !g[gi(x, y)] && !g[gi(6 - x, y)]) { take(x, y, k); return take(6 - x, y, k); } return false; }, top = (cat, two) => own(cat).filter(k => !two || left[k] >= 2).sort((a, b) => val(b) - val(a))[0];
    take(3, 3, cores[0]); for (const [x, y] of [[2, 3], [2, 4], [1, 4]]) pair(x, y, top('move', 1)); const nw = 1 + Math.random() * 5 | 0, ws = [[3, 2], [2, 2], [1, 3], [1, 2], [3, 1]]; for (let i = 0; i < nw; i++) { const [x, y] = ws[i], k = top('weapon', x !== 3); if (x === 3 && y === 1 && !g[gi(3, 2)]) continue; if (k) pair(x, y, k); }
    let need = () => { const s = designStats(g, levels); return s.draw > s.supply; }; for (const [x, y] of [[3, 4], [2, 5], [3, 5], [1, 5]]) if (need()) { const k = top('power', x !== 3); if (k) pair(x, y, k); } if (Math.random() < .5) { const k = top('gadget'); if (k) take(3, g[gi(3, 4)] ? 5 : 4, k); }
    const arm = 2 + Math.random() * 12 | 0; for (let i = 0; i < arm; i++) { const c = []; for (let y = 1; y < 7; y++) for (let x = 0; x <= 3; x++) if (!g[gi(x, y)] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const u = x + a, v = y + b; return u >= 0 && v >= 0 && u < 7 && v < 7 && g[gi(u, v)]; })) c.push([Math.random() - Math.abs(y - 3) * .3 - Math.abs(x - 3) * .15, x, y]); c.sort((a, b) => b[0] - a[0]); if (c[0]) { const k = top('armor', c[0][1] !== 3); if (k) pair(c[0][1], c[0][2], k); } }
    g.forEach((c, i) => { if (c) c[1] = autoRot(g, i % 7, i / 7 | 0, c[0]); }); const v = validateDesign(g, levels, inv); if (!v.ok) continue; const s = v.stats, sc = (s.hp + 250) * (s.dps + 12) * Math.min(1.1, .35 + s.speed / 170); if (sc > bs) { bs = sc; best = g; }
  } return best;
}
