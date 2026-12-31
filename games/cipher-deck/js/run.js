'use strict';
/* =========================================================
   Run layer: map generation, nodes, rewards, shop, events, scoring
   ========================================================= */
let RUN = null;      // current run (also stored in SAVE.run)
let S = null;        // current battle state
const MAP_ROWS = 12, MAP_COLS = 7;

function newRun(ch, asc, seedIn) {
  const seed = (seedIn || randomSeed()).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || randomSeed();
  const mk = s => RNG.make(seed, s);
  const maxHp = Math.round(CHARS[ch].hp * (asc >= 7 ? 0.9 : 1));
  const run = {
    v: 1, seed, ch, asc, hp: maxHp, maxHp, gold: 99, deck: [], implants: [], layer: 1, map: null, pos: null, floor: 0, layerFights: 0,
    rng: { map: mk('map'), card: mk('card'), shop: mk('shop'), evt: mk('evt'), ai: mk('ai'), shuf: mk('shuf'), misc: mk('misc') },
    removeCost: 75, rareBias: 0, flags: {}, uid: 1, lastEnc: '', seenEvents: [],
    stats: { kills: 0, elites: 0, bosses: 0, dmg: 0, maxHit: 0, cards: 0, taken: 0, goldEarned: 0, floors: 0, battles: 0 },
    node: null, start: Date.now()
  };
  for (const id of starterDeck(ch)) run.deck.push({ u: 'd' + (run.uid++), id, up: 0, k: run.deck.length % 3 });
  if (asc >= 6) run.deck.push({ u: 'd' + (run.uid++), id: 'glitch', up: 0, k: -1 });
  run.implants.push({ id: CHARS[ch].imp, used: false });
  genMap(run);
  return run;
}

/* ---------- map ---------- */
function genMap(run) {
  const R = run.rng.map;
  const edges = new Set(); const nodes = {};
  const key = (r, c) => r + ',' + c;
  let firstStart = -1;
  for (let p = 0; p < 6; p++) {
    let c = RNG.int(R, MAP_COLS);
    if (p === 1) while (c === firstStart) c = RNG.int(R, MAP_COLS);
    if (p === 0) firstStart = c;
    for (let r = 0; r < MAP_ROWS; r++) {
      nodes[key(r, c)] = nodes[key(r, c)] || { r, c, t: null, next: [], x: 0, y: 0 };
      if (r === MAP_ROWS - 1) break;
      const cand = RNG.shuffle(R, [-1, 0, 1]).map(d => c + d).filter(nc => nc >= 0 && nc < MAP_COLS);
      let nc = cand.find(nc => { const d = nc - c; if (d === 0) return true; return !edges.has(key(r, nc) + '>' + key(r + 1, c)); });
      if (nc == null) nc = c;
      edges.add(key(r, c) + '>' + key(r + 1, nc));
      c = nc;
    }
  }
  for (const e of edges) { const [a, b] = e.split('>'); if (!nodes[a].next.includes(b)) nodes[a].next.push(b); }
  const parents = k => Object.values(nodes).filter(n => n.next.includes(k));
  const eliteW = run.asc >= 1 ? 22 : 14;
  for (let r = 0; r < MAP_ROWS; r++) {
    for (const n of Object.values(nodes).filter(n => n.r === r).sort((a, b) => a.c - b.c)) {
      if (r === 0) { n.t = 'battle'; continue; }
      if (r === 5) { n.t = 'treasure'; continue; }
      if (r === MAP_ROWS - 1) { n.t = 'rest'; continue; }
      const par = parents(key(n.r, n.c)).map(p => p.t);
      let t = 'battle';
      for (let tries = 0; tries < 8; tries++) {
        t = RNG.weighted(R, [['battle', 48], ['event', 23], ['elite', r >= 4 ? eliteW : 0], ['rest', r >= 5 && r !== MAP_ROWS - 2 ? 11 : 0], ['shop', r >= 2 ? 8 : 0]]);
        if (['elite', 'rest', 'shop'].includes(t) && par.includes(t)) continue;
        break;
      }
      n.t = t;
    }
  }
  const all = Object.values(nodes);
  if (!all.some(n => n.t === 'shop')) { const c = all.filter(n => n.r >= 3 && n.r <= 9 && (n.t === 'event' || n.t === 'battle')); if (c.length) RNG.pick(R, c).t = 'shop'; }
  if (!all.some(n => n.t === 'elite')) { const c = all.filter(n => n.r >= 6 && n.r <= 9 && n.t === 'battle'); if (c.length) RNG.pick(R, c).t = 'elite'; }
  for (const n of all) { n.jx = (RNG.f(R) - .5) * .5; n.jy = (RNG.f(R) - .5) * .35; }
  run.map = { nodes, done: [] };
  run.pos = null;
}
function availableNodes(run) {
  const nodes = run.map.nodes;
  if (run.pos === 'boss') return [];
  if (!run.pos) return Object.values(nodes).filter(n => n.r === 0).map(n => n.r + ',' + n.c);
  const cur = nodes[run.pos];
  if (cur.r === MAP_ROWS - 1) return ['boss'];
  return cur.next.slice();
}

/* ---------- implants ---------- */
function runHasImp(id) { return RUN && RUN.implants.some(i => i.id === id); }
function gainImplant(id) {
  if (runHasImp(id)) return;
  RUN.implants.push({ id, used: false });
  const d = IMP[id]; if (d.pickup) d.pickup(RUN);
  UI.toast(`Implant installed: ${d.n}`, 'gold'); AU.play('upgrade'); UI.hud();
}
function randImplant(rarity, rng) {
  rng = rng || RUN.rng.misc;
  const r = rarity || RNG.weighted(rng, [['C', 50], ['U', 33], ['R', 17]]);
  const order = [r, 'U', 'C', 'R'];
  for (const rr of order) {
    const pool = Object.keys(IMP).filter(id => IMP[id].r === rr && !runHasImp(id) && impUnlocked(id));
    if (pool.length) return RNG.pick(rng, pool);
  }
  return null;
}
function bossImplantChoices() {
  const pool = Object.keys(IMP).filter(id => IMP[id].r === 'X' && !runHasImp(id));
  RNG.shuffle(RUN.rng.misc, pool); return pool.slice(0, 3);
}

/* ---------- cards ---------- */
function rollRarity(kind) {
  const R = RUN.rng.card;
  if (kind === 'boss') return 'R';
  const rare = (kind === 'elite' ? 10 : 3) + RUN.rareBias;
  const unc = kind === 'elite' ? 40 : 37;
  const x = RNG.f(R) * 100;
  if (x < rare) { RUN.rareBias = 0; return 'R'; }
  if (x < rare + unc) return 'U';
  RUN.rareBias = Math.min(RUN.rareBias + 1, 20);
  return 'C';
}
function cardChoices(kind, n, opts = {}) {
  const R = RUN.rng.card; const out = [];
  for (let i = 0; i < n * 6 && out.length < n; i++) {
    let r = rollRarity(kind);
    if (opts.minR === 'U' && r === 'C') r = 'U';
    const ch = RNG.chance(R, .22) ? 'n' : RUN.ch;
    let pool = cardPool(ch, r); if (!pool.length) pool = cardPool(RUN.ch, r);
    const id = RNG.pick(R, pool);
    if (!id || out.some(o => o.id === id)) continue;
    const upc = RUN.layer === 2 ? .12 : RUN.layer === 3 ? .25 : 0;
    out.push({ id, up: (RNG.chance(R, upc) && canUpgrade({ id, up: 0 })) ? 1 : 0, k: rollKey(id, R) });
  }
  return out;
}
function rewardChoiceCount(kind) {
  let n = 3;
  if (runHasImp('lucky_bit')) n++;
  if (kind === 'elite' && runHasImp('trophy_rack')) n++;
  if (runHasImp('black_market')) n--;
  if (RUN.asc >= 10) n--;
  return Math.max(2, n);
}
function rollKey(id, R) { const d = CARDS[id]; return d.t === 'V' ? -1 : d.r === 'R' ? 3 : RNG.int(R || RUN.rng.misc, 3); }
function addToDeck(id, up, k) { RUN.deck.push({ u: 'd' + (RUN.uid++), id, up: up ? 1 : 0, k: k == null ? rollKey(id) : k }); UI.hud(); }
function canUpgrade(c) { const d = CARDS[c.id]; return !c.up && d.t !== 'V' && (d.u !== undefined || d.uc != null || d.utx || d.upurge !== undefined); }

/* ---------- gold ---------- */
function gainGold(n) { RUN.gold = Math.max(0, RUN.gold + n); if (n > 0) RUN.stats.goldEarned += n; UI.hud(); if (n > 0) AU.play('coin'); }
function priceMul() { let m = 1; if (RUN.asc >= 8) m *= 1.15; if (runHasImp('data_broker')) m *= .9; return m; }

/* ---------- nodes ---------- */
function persist() { SAVE.run = RUN; writeSave(); }
async function enterNode(k) {
  const run = RUN;
  AU.play('map');
  run.pos = k;
  const t = k === 'boss' ? 'boss' : run.map.nodes[k].t;
  run.node = { t, k, stage: 'start' };
  persist();
  await runNode();
}
async function runNode() {
  const n = RUN.node; if (!n) { UI.map(); return; }
  switch (n.t) {
    case 'battle': case 'elite': case 'boss':
      if (n.stage === 'reward') { UI.reward(); return; }
      if (n.stage === 'bossimp') { UI.reward(); return; }
      setupNodeBattle(n.t); return;
    case 'shop': if (!n.shop) n.shop = genShop(); persist(); UI.shop(); return;
    case 'rest': UI.rest(); return;
    case 'treasure': if (!n.loot) { n.loot = { imp: randImplant(), gold: RNG.range(RUN.rng.misc, 25, 40), opened: false }; persist(); } UI.treasure(); return;
    case 'event':
      if (n.stage === 'reward') { UI.reward(); return; }
      if (n.stage === 'fight') { setupNodeBattle(n.fightKind || 'elite', true); return; }
      if (!n.ev) { n.ev = pickEvent(); persist(); }
      UI.event(); return;
  }
}
function pickEvent() {
  const pool = EVENTS.filter(e => !RUN.seenEvents.includes(e.id));
  const list = pool.length ? pool : EVENTS;
  const ev = RNG.pick(RUN.rng.evt, list);
  RUN.seenEvents.push(ev.id);
  return ev.id;
}
function finishNode() {
  const run = RUN; const n = run.node;
  if (n && n.k) { if (!run.map.done.includes(n.k)) run.map.done.push(n.k); }
  run.node = null; run.floor++; run.stats.floors++;
  if (n && n.t === 'boss') {
    if (run.layer >= 3) { endRun(true); return; }
    run.layer++; run.layerFights = 0; genMap(run);
    run.hp = Math.min(run.maxHp, run.hp + Math.ceil((run.maxHp - run.hp) * 0.75));
    persist(); UI.layerIntro(); return;
  }
  persist(); UI.map();
}

/* ---------- battle setup ---------- */
function pickEncounter(kind) {
  const L = ENC[RUN.layer]; const R = RUN.rng.misc;
  let list;
  if (kind === 'boss') return L.boss.slice();
  if (kind === 'elite') list = L.elite; else list = RUN.layerFights < 3 ? L.easy : L.hard;
  let enc; for (let i = 0; i < 6; i++) { enc = RNG.pick(R, list); if (enc.join() !== RUN.lastEnc) break; }
  RUN.lastEnc = enc.join();
  return enc.slice();
}
function setupNodeBattle(kind, fromEvent) {
  const n = RUN.node;
  if (!n.enc) { n.enc = pickEncounter(kind); n.kind = kind; persist(); }
  S = createBattle(RUN, n.enc, n.kind || kind);
  UI.battle();
}
function createBattle(run, enc, kind) {
  const asc = run.asc;
  const B = {
    p: { id: 'p', name: CHARS[run.ch].n, hp: run.hp, maxHp: run.maxHp, block: 0, st: {} },
    enemies: [], nextId: 0, uid: 1, kind,
    draw: [], hand: [], disc: [], purged: [], installed: [],
    ram: 0, maxRam: 3 + run.implants.reduce((a, i) => a + (IMP[i.id].ram || 0), 0), handSize: 5,
    turn: 0, phase: 'start', plays: 0, cardsThisTurn: 0, attacksThisTurn: 0, drawsThisTurn: 0,
    rs: { ai: run.rng.ai.slice(), shuf: run.rng.shuf.slice() },
    imps: run.implants,
    stats: { dmg: 0, maxHit: 0, kills: 0, cards: 0, taken: 0 },
    fx: [], nofx: false, over: null, zeroUsed: false, layer: run.layer, breaches: 0, breach: 0, matched: false,
    hpMul: { n: 1.25 * (asc >= 2 ? 1.12 : 1), e: .92 * (asc >= 3 ? 1.2 : 1), boss: .84 * (asc >= 4 ? 1.15 : 1) },
    dmMul: { n: asc >= 9 ? 1.35 : 1.22, e: asc >= 9 ? 1.05 : .94, boss: asc >= 9 ? 1.05 : .93 }
  };
  for (const id of enc) {
    const def = EN[id]; const diff = Math.max(0, run.layer - (def.layer || run.layer));
    const e = makeEnemy(B, id, { hpMul: 1 + .45 * diff });
    e.dm *= 1 + .25 * diff;
    B.enemies.push(e);
  }
  if (kind === 'boss' && asc >= 10) for (const e of B.enemies) ap(B, e, 'oc', 2);
  // deck
  const cards = run.deck.map(c => ({ u: 'c' + (B.uid++), id: c.id, up: c.up, k: c.k, src: c.u }));
  RNG.shuffle(B.rs.shuf, cards);
  const boot = cards.filter(c => cflag(c, 'boot')); const rest = cards.filter(c => !cflag(c, 'boot'));
  B.draw = rest.concat(boot);
  // implants at battle start
  for (const i of run.implants) { const d = IMP[i.id]; if (d.bs) { d.bs(B); F(B, { t: 'imp', id: i.id }); } }
  if (run.flags.ambush) { ap(B, B.p, 'corrupt', 2); ap(B, B.p, 'lag', 1); delete run.flags.ambush; }
  if (run.flags.trap) { apAll(B, 'corrupt', 2); delete run.flags.trap; }
  for (const e of B.enemies) chooseIntent(B, e);
  newCipher(B);
  return B;
}
function battleWon() {
  const run = RUN; const n = run.node;
  run.hp = S.p.hp; run.rng.ai = S.rs.ai.slice(); run.rng.shuf = S.rs.shuf.slice();
  run.stats.kills += S.stats.kills; run.stats.dmg += S.stats.dmg; run.stats.cards += S.stats.cards; run.stats.taken += S.stats.taken; run.stats.battles++;
  run.stats.maxHit = Math.max(run.stats.maxHit, S.stats.maxHit);
  SAVE.stats.kills += S.stats.kills; SAVE.stats.cardsPlayed += S.stats.cards; SAVE.stats.dmg += S.stats.dmg; SAVE.stats.bestHit = Math.max(SAVE.stats.bestHit, S.stats.maxHit);
  const kind = n.kind || n.t;
  if (kind === 'elite') { run.stats.elites++; SAVE.stats.elites++; }
  if (kind === 'boss') {
    run.stats.bosses++; SAVE.stats.bosses++;
    const bid = n.enc[0]; SAVE.stats.bossKills[bid] = (SAVE.stats.bossKills[bid] || 0) + 1;
    if (bid === 'sentinel_prime' && !SAVE.unlocks.chars.includes('vs')) { SAVE.unlocks.chars.push('vs'); n.unlockedChar = 'vs'; }
    if (bid === 'auditor' && !SAVE.unlocks.chars.includes('bw')) { SAVE.unlocks.chars.push('bw'); n.unlockedChar = 'bw'; }
  }
  if (kind !== 'boss' || run.layer < 3) run.layerFights++;
  // rewards
  const R = run.rng.misc;
  let gold = kind === 'boss' ? RNG.range(R, 85, 100) : kind === 'elite' ? RNG.range(R, 28, 38) : RNG.range(R, 12, 20);
  if (runHasImp('data_broker')) gold = Math.round(gold * 1.3);
  if (runHasImp('credit_skimmer')) gold += 15;
  if (kind === 'elite' && runHasImp('trophy_rack')) gold += 25;
  const rw = { gold, goldTaken: false, cards: cardChoices(kind, rewardChoiceCount(kind)), cardTaken: false, imp: null, impTaken: false, bossImps: null };
  if (kind === 'elite') rw.imp = randImplant();
  if (kind === 'boss' && run.layer < 3) rw.bossImps = bossImplantChoices();
  n.reward = rw; n.stage = 'reward';
  S = null;
  if (kind === 'boss' && run.layer >= 3) { run.node = n; finishNode(); return; }
  persist();
  UI.reward();
}
function battleLost() {
  const run = RUN;
  run.hp = 0;
  run.stats.kills += S.stats.kills; run.stats.dmg += S.stats.dmg; run.stats.cards += S.stats.cards; run.stats.taken += S.stats.taken;
  run.stats.maxHit = Math.max(run.stats.maxHit, S.stats.maxHit);
  SAVE.stats.kills += S.stats.kills; SAVE.stats.cardsPlayed += S.stats.cards; SAVE.stats.dmg += S.stats.dmg; SAVE.stats.bestHit = Math.max(SAVE.stats.bestHit, S.stats.maxHit);
  const killer = alive(S).map(e => e.name)[0] || 'unknown';
  S = null;
  endRun(false, killer);
}

/* ---------- shop ---------- */
function genShop() {
  const R = RUN.rng.shop; const pm = priceMul();
  const price = (base) => Math.round(base * (0.92 + RNG.f(R) * 0.16) * pm);
  const cards = [];
  const rar = ['C', 'C', 'U', 'U', 'R'];
  const used = new Set();
  for (const r of rar) { const pool = cardPool(RUN.ch, r).filter(id => !used.has(id)); if (!pool.length) continue; const id = RNG.pick(R, pool); used.add(id); cards.push({ id, price: price({ C: 50, U: 75, R: 150 }[r]), sold: false }); }
  for (const r of [RNG.pick(R, ['C', 'U']), RNG.pick(R, ['U', 'R'])]) { const pool = cardPool('n', r).filter(id => !used.has(id)); if (!pool.length) continue; const id = RNG.pick(R, pool); used.add(id); cards.push({ id, price: price({ C: 55, U: 80, R: 160 }[r]), sold: false }); }
  for (const c of cards) c.k = rollKey(c.id, R);
  const sale = RNG.int(R, cards.length); if (cards[sale]) { cards[sale].price = Math.round(cards[sale].price / 2); cards[sale].sale = 1; }
  const imps = [];
  for (const r of ['C', 'U', RNG.pick(R, ['U', 'R'])]) { const id = randImplant(r, R); if (id && !imps.some(i => i.id === id)) imps.push({ id, price: price({ C: 150, U: 220, R: 290 }[IMP[id].r] || 200), sold: false }); }
  return { cards, imps, removeUsed: false, removePrice: Math.round(RUN.removeCost * pm) };
}

/* ---------- events API ---------- */
function eventAPI() {
  const run = RUN;
  return {
    run,
    chance: p => RNG.chance(run.rng.evt, p),
    gold: n => gainGold(n),
    loseHp: n => { run.hp = Math.max(1, run.hp - n); UI.hud(); UI.flashHurt(); AU.play('hit', n); },
    heal: n => { run.hp = Math.min(run.maxHp, run.hp + n); UI.hud(); AU.play('heal'); },
    maxHp: n => { run.maxHp = Math.max(10, run.maxHp + n); run.hp = clamp(run.hp + Math.max(0, n), 1, run.maxHp); UI.hud(); },
    deck: () => run.deck,
    removable: () => run.deck.slice(),
    upgradable: () => run.deck.filter(canUpgrade),
    addCard: (id, up, k) => { addToDeck(id, up, k); UI.toast(`Added to deck: ${CARDS[id].n}${up ? '+' : ''}`, CARDS[id].t === 'V' ? 'bad' : ''); if (CARDS[id].t === 'V') AU.play('virus'); },
    removeCard: c => { const i = run.deck.indexOf(c); if (i >= 0) run.deck.splice(i, 1); AU.play('purge'); UI.hud(); },
    upgradeCard: c => { c.up = 1; AU.play('upgrade'); },
    upgradeRandom: n => { const u = RNG.shuffle(run.rng.evt, run.deck.filter(canUpgrade)).slice(0, n); u.forEach(c => c.up = 1); AU.play('upgrade'); return u.map(c => c.id); },
    transformCard: c => { const pool = cardPool(run.ch).filter(id => id !== c.id); const id = RNG.pick(run.rng.evt, pool); c.id = id; c.up = 0; c.k = rollKey(id); AU.play('upgrade'); return id; },
    randCard: r => RNG.pick(run.rng.evt, cardPool(RNG.chance(run.rng.evt, .7) ? run.ch : 'n', r)),
    randImplant: r => randImplant(r, run.rng.evt) || randImplant(null, run.rng.evt),
    gainImplant: id => { if (id) gainImplant(id); else gainGold(50); },
    loseRandomImplant: () => { const c = run.implants.filter(i => IMP[i.id].r !== 'S'); const i = RNG.pick(run.rng.evt, c); run.implants.splice(run.implants.indexOf(i), 1); UI.hud(); return i.id; },
    pick: (cards, title) => UI.pickCard(cards, title),
    cardReward: opts => UI.cardRewardModal(cardChoices('normal', rewardChoiceCount('normal'), opts || {})),
    fight: async kind => { run.node.stage = 'fight'; run.node.fightKind = kind; persist(); setupNodeBattle(kind, true); }
  };
}

/* ---------- end of run ---------- */
function runScore(run, win) {
  let s = run.stats.floors * 5 + run.stats.elites * 20 + run.stats.bosses * 60 + Math.floor(run.stats.kills * 1);
  if (win) s += 250 + run.asc * 30;
  return s;
}
function endRun(win, killer) {
  const run = RUN;
  const score = runScore(run, win);
  const clearGain = Math.floor(score / 2);
  const before = SAVE.clearance; SAVE.clearance += clearGain;
  const oldTier = SAVE.unlocks.tier;
  let tier = 0; for (let i = 0; i < CLEAR_TIERS.length; i++) if (SAVE.clearance >= CLEAR_TIERS[i]) tier = i;
  SAVE.unlocks.tier = Math.max(oldTier, tier);
  const newUnlocks = [];
  for (let t = oldTier + 1; t <= SAVE.unlocks.tier; t++) newUnlocks.push(...tierUnlocks(t));
  let ascUnlocked = null;
  if (win) { SAVE.stats.wins++; if (run.asc < 10 && SAVE.asc[run.ch] <= run.asc) { SAVE.asc[run.ch] = run.asc + 1; ascUnlocked = run.asc + 1; } }
  SAVE.stats.runs++; SAVE.stats.floors += run.stats.floors; SAVE.stats.bestScore = Math.max(SAVE.stats.bestScore, score);
  const where = win ? 'Escaped the Core' : `${LAYER_NAMES[run.layer]}, floor ${run.floor + 1}`;
  SAVE.history.unshift({ ch: run.ch, asc: run.asc, seed: run.seed, win, where, killer: killer || '', score, floor: run.floor, deck: run.deck.length, date: Date.now(), time: Date.now() - run.start });
  SAVE.history = SAVE.history.slice(0, 20);
  const charUnlock = [];
  const summary = { win, run, score, clearGain, before, after: SAVE.clearance, newUnlocks, ascUnlocked, killer, where, charUnlock };
  SAVE.run = null; RUN = null; S = null;
  writeSave();
  UI.results(summary);
}
