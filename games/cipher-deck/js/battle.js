'use strict';
/* =========================================================
   Battle engine — pure state functions on a JSON battle state S
   ========================================================= */
const PLAY_CAP = 70;   // max cards played per turn (infinite-loop guard)
const DRAW_CAP = 60;   // max cards drawn per turn
const HAND_MAX = 10;
const ENEMY_MAX = 5;

const ST = {
  corrupt: { n: 'Corrupt', ic: 'target', col: '#ff4d6d', bad: 1, d: n => `Takes <b>50%</b> more damage from attacks. Lasts ${n} turn${n === 1 ? '' : 's'}.` },
  lag: { n: 'Lag', ic: 'down', col: '#8fb0d0', bad: 1, d: n => `Deals <b>25%</b> less attack damage. Lasts ${n} turn${n === 1 ? '' : 's'}.` },
  leak: { n: 'Leak', ic: 'drop', col: '#39ff7a', bad: 1, d: n => `Loses <b>${n}</b> HP at the start of its turn, then Leak goes down by 1.` },
  oc: { n: 'Overclock', ic: 'up', col: '#ff9a3c', d: n => n >= 0 ? `Attacks deal <b>${n}</b> more damage per hit.` : `Attacks deal <b>${-n}</b> less damage per hit.` },
  firewall: { n: 'Firewall', ic: 'wall', col: '#ffc800', d: n => `Absorbs <b>${n}</b> damage after Block is gone. Does not reset between turns.` },
  encrypt: { n: 'Encrypt', ic: 'lock', col: '#2bc4ff', d: n => `Gain <b>${n}</b> more Block from cards.` },
  feedback: { n: 'Feedback', ic: 'burst', col: '#ff3ccf', d: n => `When hit by an attack, deals <b>${n}</b> damage back to the attacker.` },
  tfeedback: { n: 'Spiked', ic: 'burst', col: '#ff8be3', d: n => `When hit by an attack, deals <b>${n}</b> damage back. Wears off at the start of your next turn.` },
  escalate: { n: 'Escalate', ic: 'up', col: '#ff4d6d', d: n => `Gains <b>${n}</b> Overclock at the end of each of its turns.` },
  bond: { n: 'Twin Link', ic: 'chain', col: '#a77bff', d: n => `When an ally is destroyed, gains <b>${n}</b> Overclock.` },
  reboot: { n: 'Recompile', ic: 'loop', col: '#a77bff', d: () => `The first time it is destroyed, it recompiles at half HP.` },
  minion: { n: 'Minion', ic: 'chip', col: '#6f8aa3', d: () => `Shuts down when its master is destroyed.` },
  shroud: { n: 'Shroud', ic: 'ghost', col: '#a77bff', d: n => `Takes no damage from attacks for ${n} more hit${n === 1 ? '' : 's'}.` },
  // player installs
  flow: { n: 'Flow State', ic: 'wave', col: '#2bc4ff', d: n => `Whenever you play your 4th card in a turn, draw <b>${2 * n}</b> cards.` },
  echo: { n: 'Echo Shell', ic: 'hex', col: '#2bc4ff', d: n => `Whenever you play a card, gain <b>${n}</b> Block.` },
  loopd: { n: 'Loop Daemon', ic: 'loop', col: '#2bc4ff', d: n => `Whenever you play a card that cost 0, deal <b>${n}</b> damage to a random enemy.` },
  burst: { n: 'Burst Mode', ic: 'bolt', col: '#ffc800', d: n => `Your first Attack each turn is played twice.` },
  viral: { n: 'Viral Load', ic: 'virus', col: '#39ff7a', d: n => `Whenever you apply Leak, apply <b>${n}</b> more.` },
  miasma: { n: 'Miasma', ic: 'drop', col: '#39ff7a', d: n => `At the start of your turn, apply <b>${n}</b> Leak to ALL enemies.` },
  fester: { n: 'Fester', ic: 'skull', col: '#39ff7a', d: () => `Leak on enemies no longer goes down.` },
  bastion: { n: 'Bastion Mode', ic: 'shield', col: '#ff3ccf', d: () => `Your Block no longer resets at the start of your turn.` },
  kinetic: { n: 'Kinetic Plating', ic: 'bolt', col: '#ff3ccf', d: n => `Whenever you gain Block from a card, deal <b>${n}</b> damage to a random enemy.` },
  siege: { n: 'Siege Mode', ic: 'burst', col: '#ff3ccf', d: n => `At the end of your turn, deal <b>${n}%</b> of your Block as damage to ALL enemies.` },
  repair: { n: 'Repair Drones', ic: 'gear', col: '#ffc800', d: n => `At the end of your turn, gain <b>${n}</b> Firewall.` },
  hyper: { n: 'Hyperthread', ic: 'bolt', col: '#ffc800', d: () => `Your cards cost 0 this turn.` },
  nextDraw: { n: 'Prefetch', ic: 'arrows', col: '#2bc4ff', d: n => `Draw <b>${n}</b> more cards next turn.` },
  nextRam: { n: 'Buffered', ic: 'ram', col: '#2bc4ff', d: n => `Gain <b>${n}</b> more RAM next turn.` },
  decrypt: { n: 'Decryptor', ic: 'lock', col: '#2bc4ff', d: n => `Whenever you Breach, gain <b>${n}</b> Block.` },
  incubate: { n: 'Incubate', ic: 'virus', col: '#39ff7a', d: n => `Next turn, apply <b>${n}</b> Leak to ALL enemies.` },
  thorns: { n: 'Thorn Lattice', ic: 'burst', col: '#ff3ccf', d: n => `Installed Feedback source.` }
};
const KW = {
  block: ['Block', 'Stops incoming attack damage. Resets at the start of your turn.'],
  ram: ['RAM', 'Your energy. You get 3 each turn. Cards cost RAM to play.'],
  purge: ['Purge', 'Removed from this battle after it is played.'],
  volatile: ['Volatile', 'If it is still in your hand at the end of your turn, it is Purged.'],
  persist: ['Persist', 'Stays in your hand at the end of your turn.'],
  install: ['Install', 'Stays active for the rest of the battle. The card leaves play.'],
  boot: ['Boot', 'Always in your opening hand.'],
  unplayable: ['Unplayable', 'This card cannot be played.'],
  virus: ['Virus', 'Junk that clogs your deck. Remove viruses at shops or events.'],
  cipher: ['Cipher', 'The lock at the top. Play cards whose key matches the lit symbol to crack it, left to right.'],
  breach: ['Breach', 'Crack the whole Cipher. ALL enemies lose their Block and gain 1 Corrupt, and you pick a bonus.'],
  match: ['Match', 'This card\'s key fits the lit symbol of the Cipher when you play it.'],
  random: ['Random', 'Targets a random living enemy.']
};
for (const k in ST) if (!KW[k]) KW[k] = [ST[k].n, ST[k].d('X').replace(/<\/?b>/g, '')];

/* ---------- small helpers ---------- */
function F(S, o) { if (o.t === 'phase' && S.ci) newCipher(S); if (!S.nofx) S.fx.push(o); }

/* ---------- the cipher ----------
   Every card has a key: 0, 1, 2, or 3 (fits anything). Play the keys in order to breach the system. */
function newCipher(S) {
  const boss = S.kind !== 'battle', n = clamp((boss ? 4 : 3) + S.breaches - (hasImp(S, 'short_key') ? 1 : 0), 2, 6), seq = [];
  while (seq.length < n) { const k = RNG.int(S.rs.ai, 3); if (seq.length > 1 && seq[seq.length - 1] === k && seq[seq.length - 2] === k) continue; seq.push(k); }
  S.ci = { seq, i: 0 }; F(S, { t: 'cipher' });
}
function fits(S, c) { if (!S || !S.ci || c.k == null || c.k < 0 || S.breach) return false; return c.k === 3 || c.k === S.ci.seq[S.ci.i] || (S.cardsThisTurn === 0 && hasImp(S, 'skeleton_key')); }
function advance(S, n = 1) {
  if (S.over || S.breach) return; S.ci.i = Math.min(S.ci.seq.length, S.ci.i + n); F(S, { t: 'key', i: S.ci.i });
  if (S.ci.i >= S.ci.seq.length) { S.breach = 1; S.breaches++; F(S, { t: 'breach' }); }
}
const BREACH = {
  stun: { n: 'Freeze', ic: 'lock', d: S => { const e = stunTarget(S); return e ? `${e.name} loses its next move.` : 'Nothing left to freeze.'; } },
  blast: { n: 'Overload', ic: 'burst', d: S => `Deal ${blastDmg(S)} damage to ALL enemies.` },
  siphon: { n: 'Siphon', ic: 'arrows', d: () => 'Draw 2 cards and gain 1 RAM.' }
};
const blastDmg = S => [10, 15, 21][S.layer - 1] + 3 * (S.breaches - 1);
function stunTarget(S) { let b = null, bv = -1; for (const e of alive(S)) { if (e.stun || e.nostun > 0) continue; const i = intentInfo(S, e), v = i && i.dmg ? i.dmg * i.hits : 0; if (v > bv) { bv = v; b = e; } } return b; }
function chooseBreach(S, k) {
  if (!S.breach || S.over) return; S.breach = 0;
  for (const e of alive(S)) { e.block = 0; ap(S, e, 'corrupt', 1); }
  if (k === 'stun') { const e = stunTarget(S); if (e) { e.stun = 1; F(S, { t: 'text', id: e.id, txt: 'FROZEN', col: '#1f8fd6' }); } }
  else if (k === 'blast') { F(S, { t: 'blast' }); rawAll(S, blastDmg(S)); } else { draw(S, 2); gainRam(S, 1); }
  if (S.p.st.decrypt) gainBlock(S, S.p, S.p.st.decrypt, false);
  if (hasImp(S, 'logic_bomb')) { rawAll(S, 6); F(S, { t: 'imp', id: 'logic_bomb' }); }
  if (!S.over) newCipher(S);
}
function alive(S) { return S.enemies.filter(e => !e.dead); }
function findEnt(S, id) { return id === 'p' ? S.p : S.enemies.find(e => e.id === id); }
function rndAlive(S) { const a = alive(S); return a.length ? a[RNG.int(S.rs.ai, a.length)] : null; }
function hasImp(S, id) { return S.imps.some(i => i.id === id && !i.used); }
function impObj(S, id) { return S.imps.find(i => i.id === id); }
function prevPlayed(S) { return Math.max(0, S.cardsThisTurn - 1); }
function cardDef(c) { return CARDS[c.id]; }
function cflag(c, k) { const d = CARDS[c.id]; if (c.up && d['u' + k] !== undefined) return d['u' + k]; return !!d[k]; }
function vals(c) { const d = CARDS[c.id]; return c.up && d.u ? Object.assign({}, d.v, d.u) : Object.assign({}, d.v); }
function baseCost(c) { const d = CARDS[c.id]; return c.up && d.uc != null ? d.uc : d.c; }
function costOf(S, c) {
  const d = CARDS[c.id]; if (d.unplay) return null;
  let k = baseCost(c);
  if (c.cc != null) k = c.cc;
  if (c.tc != null) k = c.tc;
  if (d.cf && S) k = d.cf(S, k, c);
  if (S && S.p.st.hyper) k = 0;
  return Math.max(0, k);
}
function debuffCount(e) { let n = 0; for (const k in e.st) if (ST[k] && ST[k].bad && e.st[k] > 0) n++; return n; }

/* ---------- damage ---------- */
function dmgCalc(S, src, tgt, base, opts) {
  let d = base;
  if (src && !(opts && opts.raw)) {
    d += src.st.oc || 0;
    if (d < 0) d = 0;
    if ((src.st.lag || 0) > 0) d *= 0.75;
    if (src === S.p && S.dmgMult) d *= S.dmgMult;
  }
  if (tgt && !(opts && opts.raw) && (tgt.st.corrupt || 0) > 0) d *= 1.5;
  return Math.max(0, Math.floor(d));
}
function hit(S, src, tgt, base, opts = {}) {
  if (!tgt || tgt.dead || S.over) return 0;
  let d = opts.exact != null ? opts.exact : dmgCalc(S, src, tgt, base, opts);
  if (opts.atk && (tgt.st.shroud || 0) > 0) { tgt.st.shroud--; if (!tgt.st.shroud) delete tgt.st.shroud; F(S, { t: 'text', id: tgt.id, txt: 'SHROUDED', col: '#a77bff' }); return 0; }
  const isP = tgt === S.p;
  let b = Math.min(tgt.block, d); tgt.block -= b; d -= b;
  let fw = Math.min(tgt.st.firewall || 0, d); if (fw) { tgt.st.firewall -= fw; d -= fw; if (!tgt.st.firewall) delete tgt.st.firewall; }
  if (b + fw > 0 && d === 0) F(S, { t: 'num', id: tgt.id, n: b + fw, k: 'blk' });
  if (d > 0) {
    F(S, { t: 'hit', id: tgt.id, n: d, atk: !!opts.atk, src: src ? src.id : null });
    loseHp(S, tgt, d, true);
    if (src === S.p) { S.stats.dmg += d; if (d > S.stats.maxHit) S.stats.maxHit = d; }
    if (isP) S.stats.taken += d;
  } else if (b + fw > 0) F(S, { t: 'sfx', s: 'blocked' });
  // feedback
  if (opts.atk && src && !src.dead && !S.over) {
    const fb = (tgt.st.feedback || 0) + (tgt.st.tfeedback || 0);
    if (fb > 0) hit(S, tgt, src, fb, { raw: true });
  }
  return d;
}
function attack(S, tgt, base, hits = 1) { let tot = 0; for (let i = 0; i < hits; i++) { if (!tgt || tgt.dead) break; tot += hit(S, S.p, tgt, base, { atk: 1 }); } return tot; }
function attackAll(S, base, hits = 1) { for (let i = 0; i < hits; i++) for (const e of alive(S)) hit(S, S.p, e, base, { atk: 1 }); }
function attackRand(S, base, hits = 1) { for (let i = 0; i < hits; i++) { const e = rndAlive(S); if (!e) break; hit(S, S.p, e, base, { atk: 1 }); } }
function rawDmg(S, tgt, n) { return hit(S, null, tgt, n, { raw: true }); }
function rawAll(S, n) { for (const e of alive(S)) rawDmg(S, e, n); }

function loseHp(S, e, n, fromHit) {
  if (e.dead || n <= 0) return;
  e.hp -= n;
  if (!fromHit) F(S, { t: 'num', id: e.id, n, k: 'lose' });
  if (e === S.p) {
    if (e.hp <= 0) {
      const bd = impObj(S, 'backup_drive');
      if (bd && !bd.used) { bd.used = true; e.hp = Math.ceil(e.maxHp * 0.4); F(S, { t: 'text', id: 'p', txt: 'BACKUP RESTORED', col: '#39ff7a' }); F(S, { t: 'imp', id: 'backup_drive' }); F(S, { t: 'sfx', s: 'heal' }); return; }
      e.hp = 0; S.over = 'lose';
    }
    return;
  }
  const def = EN[e.def];
  if (def.onHp && e.hp > 0) def.onHp(S, e);
  if (e.hp <= 0) {
    if (e.st.reboot) { delete e.st.reboot; e.hp = Math.ceil(e.maxHp / 2); F(S, { t: 'text', id: e.id, txt: 'RECOMPILED', col: '#a77bff' }); F(S, { t: 'sfx', s: 'summon' }); return; }
    if (def.onDeath && def.onDeath(S, e)) return;
    killEnemy(S, e);
  }
}
function killEnemy(S, e) {
  e.hp = 0; e.dead = true; e.block = 0; S.stats.kills++;
  F(S, { t: 'death', id: e.id });
  for (const o of alive(S)) if (o.st.bond) { ap(S, o, 'oc', o.st.bond); F(S, { t: 'text', id: o.id, txt: 'ENRAGED', col: '#ff4d6d' }); }
  if (e.boss) for (const o of alive(S)) if (o.st.minion) killEnemy(S, o);
  if (hasImp(S, 'kill_switch') && alive(S).length) { draw(S, 1); F(S, { t: 'imp', id: 'kill_switch' }); }
  if (hasImp(S, 'leech_code')) { heal(S, S.p, 3); F(S, { t: 'imp', id: 'leech_code' }); }
  if (!alive(S).length && !S.over) S.over = 'win';
}
function heal(S, e, n) {
  if (e.dead || n <= 0) return;
  const before = e.hp; e.hp = Math.min(e.maxHp, e.hp + n);
  if (e.hp > before) F(S, { t: 'num', id: e.id, n: e.hp - before, k: 'heal' });
}
function gainBlock(S, e, n, fromCard) {
  if (e.dead) return;
  if (e === S.p && fromCard) n += S.p.st.encrypt || 0;
  n = Math.max(0, Math.floor(n)); if (!n) return;
  e.block += n; F(S, { t: 'num', id: e.id, n, k: 'gblk' });
  if (e === S.p && fromCard && S.p.st.kinetic) { const t = rndAlive(S); if (t) rawDmg(S, t, S.p.st.kinetic); }
}
function block(S, n) { gainBlock(S, S.p, n, true); }
function ap(S, tgt, st, n) {
  if (!tgt || tgt.dead || !n) return;
  const isP = tgt === S.p;
  if (st === 'lag' && isP && hasImp(S, 'throttle_bypass') && n > 0) { F(S, { t: 'text', id: 'p', txt: 'IMMUNE', col: '#2bc4ff' }); F(S, { t: 'imp', id: 'throttle_bypass' }); return; }
  if (!isP && st === 'leak' && n > 0) { n += S.p.st.viral || 0; if (hasImp(S, 'venom_cache')) n += 1; }
  if (!isP && st === 'corrupt' && n > 0 && hasImp(S, 'tracer_rounds')) n += 1;
  tgt.st[st] = (tgt.st[st] || 0) + n;
  if (tgt.st[st] === 0 || (tgt.st[st] < 0 && st !== 'oc')) delete tgt.st[st];
  F(S, { t: 'st', id: tgt.id, st, n });
}
function apAll(S, st, n) { for (const e of alive(S)) ap(S, e, st, n); }
function gainRam(S, n) { S.ram += n; F(S, { t: 'ram', n }); }

/* ---------- piles ---------- */
function mkCard(S, id, up) { const d = CARDS[id]; return { u: 'c' + (S.uid++), id, up: up ? 1 : 0, k: d.t === 'V' ? -1 : d.r === 'R' ? 3 : RNG.int(S.rs.shuf, 3) }; }
function reshuffle(S) {
  if (!S.disc.length) return;
  S.draw = S.draw.concat(RNG.shuffle(S.rs.shuf, S.disc.splice(0)));
  F(S, { t: 'shuffle' });
  if (hasImp(S, 'polymorph_shell')) { gainBlock(S, S.p, 4, false); F(S, { t: 'imp', id: 'polymorph_shell' }); }
}
function draw(S, n) {
  for (let i = 0; i < n; i++) {
    if (S.over) return;
    if (S.hand.length >= HAND_MAX) { F(S, { t: 'text', id: 'p', txt: 'HAND FULL', col: '#6f8aa3' }); return; }
    if (S.drawsThisTurn >= DRAW_CAP) return;
    if (!S.draw.length) { if (!S.disc.length) return; reshuffle(S); }
    const c = S.draw.pop(); S.hand.push(c); S.drawsThisTurn++;
    F(S, { t: 'draw', u: c.u });
    const d = CARDS[c.id]; if (d.onDraw) d.onDraw(S, c);
  }
}
function addCard(S, id, where, n = 1, up = 0) {
  for (let i = 0; i < n; i++) {
    const c = mkCard(S, id, up);
    if (where === 'hand') { if (S.hand.length < HAND_MAX) { S.hand.push(c); F(S, { t: 'gen', u: c.u }); } else S.disc.push(c); }
    else if (where === 'draw') { const k = RNG.int(S.rs.shuf, S.draw.length + 1); S.draw.splice(k, 0, c); }
    else S.disc.push(c);
    if (CARDS[id].t === 'V') F(S, { t: 'virus', where, id });
  }
}
function purgeCard(S, c) {
  S.purged.push(c); F(S, { t: 'purge', u: c.u });
  if (hasImp(S, 'compression_algo')) { gainBlock(S, S.p, 3, false); F(S, { t: 'imp', id: 'compression_algo' }); }
}

/* ---------- play ---------- */
function canPlay(S, c) {
  if (S.over || S.phase !== 'player' || S.breach) return false;
  const d = CARDS[c.id]; if (d.unplay) return false;
  if (S.plays >= PLAY_CAP) return false;
  if (costOf(S, c) > S.ram) return false;
  if (d.cond && !d.cond(S, c)) return false;
  return true;
}
function needsTarget(c) { const d = CARDS[c.id]; return d.tg === 'e'; }
function playCard(S, uid, tgtId) {
  const i = S.hand.findIndex(c => c.u === uid); if (i < 0) return false;
  const c = S.hand[i]; const d = CARDS[c.id];
  if (!canPlay(S, c)) return false;
  const cost = costOf(S, c);
  S.matched = fits(S, c);
  S.ram -= cost; S.hand.splice(i, 1);
  S.plays++; S.cardsThisTurn++; S.stats.cards++;
  let T = tgtId ? findEnt(S, tgtId) : null;
  if (d.tg === 'e' && (!T || T.dead)) T = rndAlive(S);
  const v = vals(c);
  const isAtk = d.t === 'A';
  if (isAtk) S.attacksThisTurn++;
  let times = 1;
  if (isAtk && S.p.st.burst && S.attacksThisTurn === 1) times = 2;
  S.dmgMult = 1;
  if (isAtk && !S.zeroUsed && hasImp(S, 'zero_day')) { S.dmgMult = 2; S.zeroUsed = true; F(S, { t: 'imp', id: 'zero_day' }); }
  F(S, { t: 'play', u: c.u, card: c.id, tg: T ? T.id : null });
  for (let k = 0; k < times; k++) {
    if (S.over && S.over !== 'win') break;
    if (!alive(S).length) break;
    if (d.tg === 'e' && (!T || T.dead)) T = rndAlive(S);
    d.f(S, v, T, c);
  }
  S.dmgMult = 1;
  // after-play triggers
  if (!S.over || S.over === 'win') afterPlay(S, c, cost);
  if (S.matched && !S.over) advance(S);
  S.matched = false;
  // destination
  if (d.install) { S.installed.push(c); F(S, { t: 'install', u: c.u }); }
  else if (cflag(c, 'purge')) purgeCard(S, c);
  else S.disc.push(c);
  return true;
}
function afterPlay(S, c, cost) {
  const p = S.p;
  if (p.st.echo) gainBlock(S, p, p.st.echo, false);
  if (p.st.loopd && cost === 0) { const t = rndAlive(S); if (t) rawDmg(S, t, p.st.loopd); }
  if (p.st.flow && S.cardsThisTurn === 4) draw(S, 2 * p.st.flow);
  if (hasImp(S, 'triad_processor') && S.cardsThisTurn % 3 === 0) { draw(S, 1); F(S, { t: 'imp', id: 'triad_processor' }); }
}

/* ---------- turns ---------- */
function startPlayerTurn(S) {
  const p = S.p;
  S.turn++; S.phase = 'player';
  S.cardsThisTurn = 0; S.attacksThisTurn = 0; S.drawsThisTurn = 0; S.plays = 0;
  delete p.st.tfeedback;
  if (S.turn > 1 && !p.st.bastion) p.block = 0;
  if ((p.st.leak || 0) > 0) { const n = p.st.leak; F(S, { t: 'sfx', s: 'leak' }); loseHp(S, p, n); p.st.leak--; if (!p.st.leak) delete p.st.leak; if (S.over) return; }
  let ram = S.maxRam;
  if (p.st.nextRam) { ram += p.st.nextRam; delete p.st.nextRam; }
  if (S.turn === 1 && hasImp(S, 'spare_cycles')) { ram += 1; F(S, { t: 'imp', id: 'spare_cycles' }); }
  S.ram = ram;
  let n = S.handSize;
  if (hasImp(S, 'neural_accel')) n += 1;
  if (S.turn === 1 && hasImp(S, 'neural_lace')) { n += 2; F(S, { t: 'imp', id: 'neural_lace' }); }
  if (p.st.nextDraw) { n += p.st.nextDraw; delete p.st.nextDraw; }
  if (p.st.miasma) apAll(S, 'leak', p.st.miasma);
  if (p.st.incubate) { apAll(S, 'leak', p.st.incubate); delete p.st.incubate; }
  draw(S, n);
}
function endPlayerTurn(S) {
  const p = S.p;
  // end-of-turn card effects in hand
  for (const c of S.hand.slice()) { const d = CARDS[c.id]; if (d.endTurn) d.endTurn(S, c); if (S.over) return; }
  const keep = [];
  let mnemonic = hasImp(S, 'mnemonic_stack') ? 1 : 0;
  const hand = S.hand.splice(0);
  for (const c of hand) {
    c.tc = null;
    if (cflag(c, 'volatile')) { purgeCard(S, c); continue; }
    if (cflag(c, 'persist')) { keep.push(c); continue; }
    S.disc.push(c);
  }
  if (mnemonic) {
    const cand = S.disc.filter(c => hand.includes(c) && !CARDS[c.id].unplay);
    if (cand.length) { const c = cand[RNG.int(S.rs.shuf, cand.length)]; S.disc.splice(S.disc.indexOf(c), 1); keep.push(c); F(S, { t: 'imp', id: 'mnemonic_stack' }); }
  }
  S.hand = keep;
  F(S, { t: 'discardHand' });
  if (p.st.siege && p.block > 0) { const dmg = Math.floor(p.block * p.st.siege / 100); if (dmg > 0) rawAll(S, dmg); }
  if (p.st.repair) ap(S, p, 'firewall', p.st.repair);
  if (hasImp(S, 'nanite_swarm')) { rawAll(S, 3); F(S, { t: 'imp', id: 'nanite_swarm' }); }
  if (hasImp(S, 'redundant_array') && p.block === 0) { gainBlock(S, p, 6, false); F(S, { t: 'imp', id: 'redundant_array' }); }
  for (const k of ['corrupt', 'lag']) if (p.st[k] > 0) { p.st[k]--; if (!p.st[k]) delete p.st[k]; }
  delete p.st.hyper;
  S.phase = 'enemy';
}
function enemyStart(S, e) {
  const def = EN[e.def];
  if (!def.keepBlock) e.block = 0;
  if ((e.st.leak || 0) > 0) {
    const n = e.st.leak; F(S, { t: 'sfx', s: 'leak' }); loseHp(S, e, n);
    if (!S.p.st.fester && !e.dead) { e.st.leak--; if (!e.st.leak) delete e.st.leak; }
  }
}
function enemyAct(S, e) {
  if (e.dead || S.over) return;
  if (e.nostun > 0) e.nostun--;
  if (e.stun) { e.stun = 0; e.nostun = 2; e.hist.push('frozen'); F(S, { t: 'text', id: e.id, txt: 'FROZEN', col: '#1f8fd6' }); return; }
  const def = EN[e.def]; const m = def.moves[e.intent]; if (!m) return;
  e.hist.push(e.intent);
  F(S, { t: 'move', id: e.id, name: m.n || '' });
  if (m.d != null) {
    const base = moveDmg(e, m); const hits = moveHits(S, e, m);
    F(S, { t: 'lunge', id: e.id });
    for (let k = 0; k < hits; k++) { if (S.over || e.dead) break; hit(S, e, S.p, base, { atk: 1 }); }
  }
  if (m.b) gainBlock(S, e, Math.floor(m.b * (e.bm || 1)));
  if (m.ba) for (const o of alive(S)) gainBlock(S, o, Math.floor(m.ba * (e.bm || 1)));
  if (m.fw) ap(S, e, 'firewall', Math.floor(m.fw * (e.bm || 1)));
  if (m.ap) for (const [who, st, n] of m.ap) {
    if (who === 'p') ap(S, S.p, st, n); else if (who === 's') ap(S, e, st, n); else if (who === 'a') for (const o of alive(S)) ap(S, o, st, n);
  }
  if (m.add) for (const [id, where, n] of m.add) addCard(S, id, where, n);
  if (m.f) m.f(S, e);
}
function enemyEnd(S, e) {
  if (e.dead) return;
  for (const k of ['corrupt', 'lag']) if (e.st[k] > 0) { e.st[k]--; if (!e.st[k]) delete e.st[k]; }
  if (e.st.escalate) ap(S, e, 'oc', e.st.escalate);
}
function moveDmg(e, m) { const d = typeof m.d === 'function' ? m.d(e) : m.d; return Math.floor(d * (e.dm || 1)); }
function moveHits(S, e, m) { return typeof m.h === 'function' ? m.h(S, e) : (m.h || 1); }
function aiR(S) {
  const s = S.rs.ai;
  return { f: () => RNG.f(s), chance: p => RNG.chance(s, p), pick: a => RNG.pick(s, a), int: n => RNG.int(s, n), w: ent => RNG.weighted(s, ent) };
}
function lastIs(e, k, n = 1) { if (e.hist.length < n) return false; for (let i = 1; i <= n; i++) if (e.hist[e.hist.length - i] !== k) return false; return true; }
function chooseIntent(S, e) {
  if (e.dead) return;
  const def = EN[e.def];
  e.intent = def.ai(S, e, aiR(S));
  e.turn++;
}
function intentInfo(S, e) {
  const def = EN[e.def]; const m = def.moves[e.intent]; if (!m) return null;
  const out = { k: m.i, name: m.n || '', desc: m.desc || '' };
  if (m.d != null) { out.dmg = dmgCalc(S, e, S.p, moveDmg(e, m)); out.hits = moveHits(S, e, m); }
  return out;
}
function makeEnemy(S, defId, opts = {}) {
  const def = EN[defId];
  const r = S.rs.ai;
  let hp = Array.isArray(def.hp) ? RNG.range(r, def.hp[0], def.hp[1]) : def.hp;
  hp = Math.round(hp * (S.hpMul[def.tier] || 1) * (opts.hpMul || 1));
  const e = { id: 'e' + (S.nextId++), def: defId, name: def.n, hp, maxHp: hp, block: 0, st: {}, intent: null, hist: [], phase: 0, turn: 0,
    dm: (S.dmMul[def.tier] || 1), bm: 1, boss: def.tier === 'boss', dead: false };
  if (def.init) def.init(S, e);
  return e;
}
function spawn(S, defId, opts = {}) {
  if (alive(S).length >= ENEMY_MAX) return null;
  const e = makeEnemy(S, defId, opts);
  if (opts.minion) e.st.minion = 1;
  if (opts.front) S.enemies.unshift(e); else S.enemies.push(e);
  chooseIntent(S, e); e.fresh = 1;
  F(S, { t: 'spawn', id: e.id });
  return e;
}
