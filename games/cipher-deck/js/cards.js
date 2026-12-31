'use strict';
/* =========================================================
   Cards. Text tokens: {d..} = damage (modified), {b..} = block (modified), others raw.
   [Keyword] = highlighted keyword with tooltip.
   t: A attack, S shield, P script, V virus.  r: B basic, C common, U uncommon, R rare, V virus
   tg: e (one enemy), all, rand, none
   ========================================================= */
const CARDS = {};
function C(id, o) { o.id = id; o.tg = o.tg || 'none'; o.v = o.v || {}; CARDS[id] = o; }
const CHARS = {
  gw: { n: 'Ghostwire', col: '#2bc4ff', hp: 70, glyph: 'chain', start: 'quickjack', imp: 'neural_lace',
    tag: 'Chain combos', desc: 'A speed-runner who strings cheap programs together. The more cards you play in a turn, the harder each one hits.' },
  vs: { n: 'Venomsync', col: '#39ff7a', hp: 72, glyph: 'drop', start: 'seed_exploit', imp: 'toxin_gland',
    tag: 'Leak stacking', desc: 'A saboteur who infects daemons with Leak and Corrupt, then lets the damage pile up turn after turn.',
    lock: 'Defeat the Layer 1 boss once to unlock.' },
  bw: { n: 'Bulwark', col: '#ff3ccf', hp: 82, glyph: 'shield', start: 'bastion_bash', imp: 'ablative_mesh',
    tag: 'Shield into damage', desc: 'A heavy runner in armored code. Stack Block and Firewall, then slam enemies with your own defenses.',
    lock: 'Defeat the Layer 2 boss once to unlock.' }
};

/* ---------- basics ---------- */
C('strike', { n: 'Strike', ch: 'n', t: 'A', r: 'B', c: 1, tg: 'e', g: 'blade', v: { d: 6 }, u: { d: 9 }, tx: 'Deal {d} damage.', f: (S, v, T) => attack(S, T, v.d) });
C('shield', { n: 'Shield', ch: 'n', t: 'S', r: 'B', c: 1, g: 'shield', v: { b: 5 }, u: { b: 8 }, tx: 'Gain {b} [Block].', f: (S, v) => block(S, v.b) });

/* ---------- viruses ---------- */
C('glitch', { n: 'Glitch', ch: 'v', t: 'V', r: 'V', c: 0, unplay: 1, volatile: 1, g: 'virus', tx: '[Unplayable]. [Volatile].' });
C('bloatware', { n: 'Bloatware', ch: 'v', t: 'V', r: 'V', c: 1, purge: 1, g: 'virus', tx: 'Does nothing. [Purge].', f: () => { } });
C('worm', { n: 'Worm', ch: 'v', t: 'V', r: 'V', c: 0, unplay: 1, g: 'spiral', tx: '[Unplayable]. At the end of your turn, if this is in your hand, lose 2 HP.',
  endTurn: S => { loseHp(S, S.p, 2); F(S, { t: 'sfx', s: 'virus' }); } });
C('spyware', { n: 'Spyware', ch: 'v', t: 'V', r: 'V', c: 0, unplay: 1, g: 'eye', tx: '[Unplayable]. When drawn, gain 1 [Lag].', onDraw: S => ap(S, S.p, 'lag', 1) });
C('audit', { n: 'Audit Notice', ch: 'v', t: 'V', r: 'V', c: 0, unplay: 1, volatile: 1, g: 'lock', tx: '[Unplayable]. [Volatile]. When drawn, lose 1 [RAM].',
  onDraw: S => { if (S.ram > 0) { S.ram--; F(S, { t: 'ram', n: -1 }); } } });
C('rootkit', { n: 'Rootkit', ch: 'v', t: 'V', r: 'V', c: 0, unplay: 1, g: 'skull', tx: '[Unplayable]. At the end of your turn, if this is in your hand, gain 1 [Corrupt].',
  endTurn: S => ap(S, S.p, 'corrupt', 1) });

/* ---------- generated tokens ---------- */
C('thread', { n: 'Thread', ch: 'x', t: 'A', r: 'C', c: 0, tg: 'e', g: 'fork', purge: 1, v: { d: 3 }, u: { d: 5 }, tx: 'Deal {d} damage. [Purge].', f: (S, v, T) => attack(S, T, v.d) });
C('fork', { n: 'Fork', ch: 'x', t: 'A', r: 'C', c: 0, tg: 'rand', g: 'fork', purge: 1, v: { d: 4 }, u: { d: 6 }, tx: 'Deal {d} damage to a [Random] enemy. [Purge].', f: (S, v) => attackRand(S, v.d) });

/* ---------- neutral pool ---------- */
C('ping', { n: 'Ping', ch: 'n', t: 'A', r: 'C', c: 0, tg: 'e', g: 'target', v: { d: 3 }, u: { d: 5 }, tx: 'Deal {d} damage.', f: (S, v, T) => attack(S, T, v.d) });
C('brute_force', { n: 'Brute Force', ch: 'n', t: 'A', r: 'C', c: 2, tg: 'e', g: 'sword2', v: { d: 14 }, u: { d: 19 }, tx: 'Deal {d} damage.', f: (S, v, T) => attack(S, T, v.d) });
C('port_scan', { n: 'Port Scan', ch: 'n', t: 'P', r: 'C', c: 1, g: 'eye', v: { x: 2 }, u: { x: 3 }, tx: 'Draw {x} cards.', f: (S, v) => draw(S, v.x) });
C('defrag', { n: 'Defrag', ch: 'n', t: 'S', r: 'C', c: 1, g: 'hex', v: { b: 8 }, u: { b: 11 }, tx: 'Gain {b} [Block].', f: (S, v) => block(S, v.b) });
C('packet_storm', { n: 'Packet Storm', ch: 'n', t: 'A', r: 'C', c: 1, tg: 'all', g: 'wave', v: { d: 3 }, u: { d: 5 }, tx: 'Deal {d} damage to ALL enemies twice.', f: (S, v) => attackAll(S, v.d, 2) });
C('null_route', { n: 'Null Route', ch: 'n', t: 'P', r: 'C', c: 1, tg: 'e', g: 'down', v: { x: 2 }, u: { x: 3 }, tx: 'Apply {x} [Lag]. Draw 1 card.', f: (S, v, T) => { ap(S, T, 'lag', v.x); draw(S, 1); } });
C('exploit', { n: 'Exploit', ch: 'n', t: 'A', r: 'C', c: 1, tg: 'e', g: 'target', v: { d: 7, x: 1 }, u: { d: 9, x: 2 }, tx: 'Deal {d} damage. Apply {x} [Corrupt].', f: (S, v, T) => { attack(S, T, v.d); ap(S, T, 'corrupt', v.x); } });
C('firewall_rule', { n: 'Firewall Rule', ch: 'n', t: 'S', r: 'C', c: 1, g: 'wall', v: { x: 5 }, u: { x: 8 }, tx: 'Gain {x} [Firewall].', f: (S, v) => ap(S, S.p, 'firewall', v.x) });
C('memory_leak', { n: 'Memory Leak', ch: 'n', t: 'P', r: 'C', c: 1, tg: 'e', g: 'drop', v: { x: 5 }, u: { x: 7 }, tx: 'Apply {x} [Leak].', f: (S, v, T) => ap(S, T, 'leak', v.x) });
C('mirror_shield', { n: 'Mirror Shield', ch: 'n', t: 'S', r: 'U', c: 1, g: 'burst', v: { b: 6, x: 1 }, u: { b: 8, x: 2 }, tx: 'Gain {b} [Block]. Gain {x} [Feedback].', f: (S, v) => { block(S, v.b); ap(S, S.p, 'feedback', v.x); } });
C('overvolt', { n: 'Overvolt', ch: 'n', t: 'P', r: 'U', c: 1, install: 1, g: 'up', v: { x: 2 }, u: { x: 3 }, tx: '[Install]. Gain {x} [Overclock].', f: (S, v) => ap(S, S.p, 'oc', v.x) });
C('cold_boot', { n: 'Cold Boot', ch: 'n', t: 'P', r: 'U', c: 0, purge: 1, g: 'ram', v: { x: 2, y: 0 }, u: { y: 1 }, tx: 'Gain 2 [RAM]. [Purge].', utx: 'Gain 2 [RAM]. Draw 1 card. [Purge].', f: (S, v) => { gainRam(S, v.x); if (v.y) draw(S, v.y); } });
C('hash_collision', { n: 'Hash Collision', ch: 'n', t: 'A', r: 'U', c: 1, tg: 'e', g: 'chain', v: { d: 6 }, u: { d: 8 }, tx: 'Deal {d} damage. If the target has [Corrupt], deal it again.',
  f: (S, v, T) => { const c = (T.st.corrupt || 0) > 0; attack(S, T, v.d); if (c) attack(S, T, v.d); } });
C('sandbox', { n: 'Sandbox', ch: 'n', t: 'S', r: 'U', c: 2, g: 'hex', v: { b: 10, x: 4 }, u: { b: 14, x: 6 }, tx: 'Gain {b} [Block] and {x} [Firewall].', f: (S, v) => { block(S, v.b); ap(S, S.p, 'firewall', v.x); } });
C('trace_route', { n: 'Trace Route', ch: 'n', t: 'A', r: 'U', c: 1, tg: 'e', g: 'target', v: { d: 9 }, u: { d: 12 }, tx: 'Deal {d} damage. If this destroys the target, gain 1 [RAM] and draw 1 card.',
  f: (S, v, T) => { attack(S, T, v.d); if (T.dead) { gainRam(S, 1); draw(S, 1); } } });
C('fork_bomb', { n: 'Fork Bomb', ch: 'n', t: 'P', r: 'U', c: 1, g: 'fork', v: { x: 2 }, u: { x: 3 }, tx: 'Add {x} [Fork] cards to your hand.', kws: ['fork'], f: (S, v) => addCard(S, 'fork', 'hand', v.x) });
C('debug_mode', { n: 'Debug Mode', ch: 'n', t: 'P', r: 'U', c: 1, uc: 0, g: 'gear', tx: '[Purge] all [Virus] cards in your hand. Draw that many cards, plus 1.',
  f: (S) => { const vs = S.hand.filter(c => CARDS[c.id].t === 'V'); for (const c of vs) { S.hand.splice(S.hand.indexOf(c), 1); purgeCard(S, c); } draw(S, vs.length + 1); } });
C('backdoor', { n: 'Backdoor', ch: 'n', t: 'A', r: 'R', c: 0, tg: 'e', purge: 1, g: 'lock', v: { d: 11 }, u: { d: 15 }, tx: 'Deal {d} damage. [Purge].', f: (S, v, T) => attack(S, T, v.d) });
C('system_restore', { n: 'System Restore', ch: 'n', t: 'P', r: 'R', c: 2, purge: 1, g: 'cross', v: { x: 8 }, u: { x: 13 }, tx: 'Heal {x} HP. [Purge].', f: (S, v) => { heal(S, S.p, v.x); F(S, { t: 'sfx', s: 'heal' }); } });
C('zero_day', { n: 'Zero Day', ch: 'n', t: 'A', r: 'R', c: 3, tg: 'e', g: 'bolt', v: { d: 28 }, u: { d: 37 }, tx: 'Deal {d} damage.', f: (S, v, T) => attack(S, T, v.d) });
C('hardened_kernel', { n: 'Hardened Kernel', ch: 'n', t: 'P', r: 'R', c: 1, install: 1, g: 'lock', v: { x: 2 }, u: { x: 3 }, tx: '[Install]. Gain {x} [Encrypt].', f: (S, v) => ap(S, S.p, 'encrypt', v.x), lock: 2 });
C('kill9', { n: 'Kill -9', ch: 'n', t: 'A', r: 'R', c: 2, tg: 'e', g: 'skull', v: { d: 10 }, u: { d: 13 }, tx: 'Deal {d} damage, plus one more hit for each debuff type on the target.',
  f: (S, v, T) => { const n = debuffCount(T); attack(S, T, v.d, 1 + n); }, lock: 4 });
C('patch_notes', { n: 'Patch Notes', ch: 'n', t: 'S', r: 'C', c: 1, g: 'card', v: { b: 5, x: 1 }, u: { b: 7, x: 2 }, tx: 'Gain {b} [Block]. Draw {x} card(s).', f: (S, v) => { block(S, v.b); draw(S, v.x); } });
C('honeypot', { n: 'Honeypot', ch: 'n', t: 'P', r: 'U', c: 1, tg: 'all', g: 'eye', v: { x: 1 }, u: { x: 2 }, tx: 'Apply {x} [Corrupt] and {x} [Lag] to ALL enemies.', f: (S, v) => { apAll(S, 'corrupt', v.x); apAll(S, 'lag', v.x); }, lock: 1 });

/* ---------- GHOSTWIRE (chain) ---------- */
C('quickjack', { n: 'Quickjack', ch: 'gw', t: 'A', r: 'B', c: 0, tg: 'e', g: 'bolt', v: { d: 3 }, u: { d: 5 }, tx: 'Deal {d} damage. Draw 1 card.', f: (S, v, T) => { attack(S, T, v.d); draw(S, 1); } });
C('flicker', { n: 'Flicker', ch: 'gw', t: 'A', r: 'C', c: 0, tg: 'e', volatile: 1, g: 'ghost', v: { d: 5 }, u: { d: 7 }, tx: 'Deal {d} damage. [Volatile].', f: (S, v, T) => attack(S, T, v.d) });
C('chain_strike', { n: 'Chain Strike', ch: 'gw', t: 'A', r: 'C', c: 1, tg: 'e', g: 'chain', v: { d: 5, x: 2 }, u: { d: 6, x: 3 }, tx: 'Deal {d} damage, +{x} for each other card played this turn.',
  dyn: (S, v) => ({ d: v.d + v.x * (S ? S.cardsThisTurn : 0) }),
  f: (S, v, T) => attack(S, T, v.d + v.x * prevPlayed(S)) });
C('cascade', { n: 'Cascade', ch: 'gw', t: 'A', r: 'C', c: 1, tg: 'e', g: 'wave', v: { d: 3 }, u: { d: 4 }, tx: 'Deal {d} damage once for each card played this turn (including this).',
  f: (S, v, T) => attack(S, T, v.d, Math.max(1, S.cardsThisTurn)) });
C('quick_sync', { n: 'Quick Sync', ch: 'gw', t: 'S', r: 'C', c: 0, g: 'hex', v: { b: 3 }, u: { b: 5 }, tx: 'Gain {b} [Block].', f: (S, v) => block(S, v.b) });
C('hotswap', { n: 'Hotswap', ch: 'gw', t: 'P', r: 'C', c: 0, g: 'arrows', v: { x: 1 }, u: { x: 2 }, tx: 'Draw {x} card(s). If you played 3+ other cards this turn, gain 1 [RAM].',
  f: (S, v) => { draw(S, v.x); if (prevPlayed(S) >= 3) gainRam(S, 1); } });
C('splice', { n: 'Splice', ch: 'gw', t: 'A', r: 'C', c: 1, tg: 'e', g: 'sword2', v: { d: 7 }, u: { d: 10 }, tx: 'Deal {d} damage. If you played 2+ other cards this turn, draw 1 card.',
  f: (S, v, T) => { attack(S, T, v.d); if (prevPlayed(S) >= 2) draw(S, 1); } });
C('rapid_fire', { n: 'Rapid Fire', ch: 'gw', t: 'A', r: 'C', c: 1, tg: 'rand', g: 'burst', v: { d: 2 }, u: { d: 3 }, tx: 'Deal {d} damage to a [Random] enemy 4 times.', f: (S, v) => attackRand(S, v.d, 4) });
C('static_guard', { n: 'Static Guard', ch: 'gw', t: 'S', r: 'C', c: 1, g: 'shield', v: { b: 7 }, u: { b: 10 }, tx: 'Gain {b} [Block]. If you played 2+ other cards this turn, draw 1 card.',
  f: (S, v) => { block(S, v.b); if (prevPlayed(S) >= 2) draw(S, 1); } });
C('sidestep', { n: 'Sidestep', ch: 'gw', t: 'S', r: 'C', c: 1, g: 'ghost', v: { b: 5 }, u: { b: 7 }, tx: 'Gain {b} [Block]. Draw 1 card.', f: (S, v) => { block(S, v.b); draw(S, 1); } });
C('strobe', { n: 'Strobe', ch: 'gw', t: 'A', r: 'C', c: 1, tg: 'e', g: 'eye', v: { d: 8, x: 1 }, u: { d: 10, x: 2 }, tx: 'Deal {d} damage. Apply {x} [Lag].', f: (S, v, T) => { attack(S, T, v.d); ap(S, T, 'lag', v.x); } });
C('prefetch', { n: 'Prefetch', ch: 'gw', t: 'S', r: 'C', c: 1, g: 'arrows', v: { b: 4, x: 2 }, u: { b: 6, x: 2 }, tx: 'Gain {b} [Block]. Next turn, draw {x} more cards.', f: (S, v) => { block(S, v.b); ap(S, S.p, 'nextDraw', v.x); } });
C('flow_state', { n: 'Flow State', ch: 'gw', t: 'P', r: 'U', c: 1, uc: 0, install: 1, g: 'wave', tx: '[Install]. Whenever you play your 4th card in a turn, draw 2 cards.', f: S => ap(S, S.p, 'flow', 1) });
C('combo_breaker', { n: 'Combo Breaker', ch: 'gw', t: 'A', r: 'U', c: 3, tg: 'e', g: 'burst', v: { d: 16 }, u: { d: 21 }, tx: 'Deal {d} damage. Costs 1 less for each card played this turn.',
  cf: (S, k) => k - S.cardsThisTurn, f: (S, v, T) => attack(S, T, v.d) });
C('momentum', { n: 'Momentum', ch: 'gw', t: 'S', r: 'U', c: 1, g: 'up', v: { b: 3 }, u: { b: 4 }, tx: 'Gain {b} [Block] for each card played this turn (including this).',
  f: (S, v) => block(S, v.b * Math.max(1, S.cardsThisTurn)) });
C('echo_shell', { n: 'Echo Shell', ch: 'gw', t: 'P', r: 'U', c: 1, uc: 0, install: 1, g: 'hex', tx: '[Install]. Whenever you play a card, gain 1 [Block].', f: S => ap(S, S.p, 'echo', 1) });
C('blitz', { n: 'Blitz', ch: 'gw', t: 'A', r: 'U', c: 1, tg: 'all', g: 'bolt', v: { d: 4 }, u: { d: 6 }, tx: 'Deal {d} damage to ALL enemies. If you played 2+ other cards this turn, do it again.',
  f: (S, v) => attackAll(S, v.d, prevPlayed(S) >= 2 ? 2 : 1) });
C('packet_flood', { n: 'Packet Flood', ch: 'gw', t: 'A', r: 'U', c: 1, tg: 'rand', g: 'wave', v: { d: 3 }, u: { d: 4 }, tx: 'Deal {d} damage to a [Random] enemy once for each card played this turn (including this).',
  f: (S, v) => attackRand(S, v.d, Math.max(1, S.cardsThisTurn)) });
C('throttle_up', { n: 'Throttle Up', ch: 'gw', t: 'P', r: 'U', c: 0, purge: 1, g: 'ram', v: { x: 1 }, u: { x: 2 }, tx: 'Gain 1 [RAM]. Draw {x} card(s). [Purge].', f: (S, v) => { gainRam(S, 1); draw(S, v.x); } });
C('microthreads', { n: 'Microthreads', ch: 'gw', t: 'P', r: 'U', c: 1, g: 'fork', v: { x: 3 }, u: { x: 4 }, tx: 'Add {x} [Thread] cards to your hand.', kws: ['thread'], f: (S, v) => addCard(S, 'thread', 'hand', v.x) });
C('recall', { n: 'Recall', ch: 'gw', t: 'P', r: 'U', c: 1, uc: 0, g: 'loop', tx: 'Return up to 2 random 0-cost cards from your discard pile to your hand.',
  f: S => { const z = S.disc.filter(c => !CARDS[c.id].unplay && baseCost(c) === 0); RNG.shuffle(S.rs.shuf, z); for (const c of z.slice(0, 2)) { if (S.hand.length >= HAND_MAX) break; S.disc.splice(S.disc.indexOf(c), 1); S.hand.push(c); F(S, { t: 'gen', u: c.u }); } } });
C('phantom_edge', { n: 'Phantom Edge', ch: 'gw', t: 'A', r: 'U', c: 1, tg: 'e', persist: 1, g: 'ghost', v: { d: 9 }, u: { d: 12 }, tx: 'Deal {d} damage. [Persist].', f: (S, v, T) => attack(S, T, v.d) });
C('sever', { n: 'Sever', ch: 'gw', t: 'A', r: 'U', c: 1, tg: 'e', g: 'sword2', v: { d: 7 }, u: { d: 9 }, tx: 'Deal {d} damage. If you played 3+ other cards this turn, deal it twice.',
  f: (S, v, T) => attack(S, T, v.d, prevPlayed(S) >= 3 ? 2 : 1) });
C('loop_daemon', { n: 'Loop Daemon', ch: 'gw', t: 'P', r: 'R', c: 1, install: 1, g: 'loop', v: { x: 3 }, u: { x: 4 }, tx: '[Install]. Whenever you play a card that cost 0, deal {x} damage to a random enemy.', f: (S, v) => ap(S, S.p, 'loopd', v.x) });
C('overdrive', { n: 'Overdrive', ch: 'gw', t: 'P', r: 'R', c: 1, g: 'bolt', v: { x: 3 }, u: { x: 4 }, tx: 'Gain 2 [RAM]. Draw {x} cards. Shuffle a [Glitch] into your draw pile.', kws: ['glitch'],
  f: (S, v) => { gainRam(S, 2); draw(S, v.x); addCard(S, 'glitch', 'draw'); } });
C('burst_mode', { n: 'Burst Mode', ch: 'gw', t: 'P', r: 'R', c: 2, uc: 1, install: 1, g: 'burst', tx: '[Install]. Your first Attack each turn is played twice.', f: S => ap(S, S.p, 'burst', 1), lock: 3 });
C('terminate', { n: 'Terminate', ch: 'gw', t: 'A', r: 'R', c: 2, tg: 'e', g: 'skull', v: { d: 6 }, u: { d: 8 }, tx: 'Deal {d} damage once for each Attack played this turn (including this).',
  f: (S, v, T) => attack(S, T, v.d, Math.max(1, S.attacksThisTurn)) });
C('hyperthread', { n: 'Hyperthread', ch: 'gw', t: 'P', r: 'R', c: 3, uc: 2, purge: 1, g: 'chip', tx: 'Your cards cost 0 for the rest of this turn. [Purge].', f: S => ap(S, S.p, 'hyper', 1), lock: 5 });
C('ghost_step', { n: 'Ghost Step', ch: 'gw', t: 'S', r: 'U', c: 1, g: 'ghost', v: { b: 6 }, u: { b: 9 }, tx: 'Gain {b} [Block]. Your next card this turn costs 0.',
  f: (S, v) => { block(S, v.b); const c = S.hand.find(x => !CARDS[x.id].unplay && costOf(S, x) > 0); if (c) c.tc = 0; }, lock: 1 });
C('afterimage_net', { n: 'Signal Jam', ch: 'gw', t: 'P', r: 'C', c: 0, tg: 'e', g: 'down', v: { x: 1 }, u: { x: 2 }, tx: 'Apply {x} [Lag]. If you played 2+ other cards this turn, also apply {x} [Corrupt].',
  f: (S, v, T) => { ap(S, T, 'lag', v.x); if (prevPlayed(S) >= 2) ap(S, T, 'corrupt', v.x); } });
C('stack_overflow', { n: 'Stack Overflow', ch: 'gw', t: 'A', r: 'R', c: 0, tg: 'e', g: 'up', v: { d: 2 }, u: { d: 3 }, tx: 'Deal {d} damage for each card in your hand.',
  dyn: (S, v) => ({ d: v.d * Math.max(0, (S ? S.hand.length - 1 : 0)) }),
  f: (S, v, T) => attack(S, T, v.d * S.hand.length), lock: 4 });

/* ---------- VENOMSYNC (leak) ---------- */
C('seed_exploit', { n: 'Seed Exploit', ch: 'vs', t: 'P', r: 'B', c: 1, tg: 'e', g: 'drop', v: { x: 5 }, u: { x: 8 }, tx: 'Apply {x} [Leak].', f: (S, v, T) => ap(S, T, 'leak', v.x) });
C('toxic_packet', { n: 'Toxic Packet', ch: 'vs', t: 'A', r: 'C', c: 1, tg: 'e', g: 'drop', v: { d: 6, x: 3 }, u: { d: 8, x: 4 }, tx: 'Deal {d} damage. Apply {x} [Leak].', f: (S, v, T) => { attack(S, T, v.d); ap(S, T, 'leak', v.x); } });
C('spread', { n: 'Spread', ch: 'vs', t: 'P', r: 'C', c: 1, tg: 'all', g: 'virus', v: { x: 3 }, u: { x: 5 }, tx: 'Apply {x} [Leak] to ALL enemies.', f: (S, v) => apAll(S, 'leak', v.x) });
C('corrode', { n: 'Corrode', ch: 'vs', t: 'A', r: 'C', c: 1, tg: 'e', g: 'target', v: { d: 6, x: 2 }, u: { d: 8, x: 3 }, tx: 'Deal {d} damage. Apply {x} [Corrupt].', f: (S, v, T) => { attack(S, T, v.d); ap(S, T, 'corrupt', v.x); } });
C('quarantine', { n: 'Quarantine', ch: 'vs', t: 'S', r: 'C', c: 1, g: 'hex', v: { b: 6, x: 2 }, u: { b: 8, x: 3 }, tx: 'Gain {b} [Block]. Apply {x} [Leak] to ALL enemies.', f: (S, v) => { block(S, v.b); apAll(S, 'leak', v.x); } });
C('deep_leak', { n: 'Drip', ch: 'vs', t: 'P', r: 'C', c: 0, tg: 'e', g: 'drop', v: { x: 2 }, u: { x: 4 }, tx: 'Apply {x} [Leak].', f: (S, v, T) => ap(S, T, 'leak', v.x) });
C('venom_lash', { n: 'Venom Lash', ch: 'vs', t: 'A', r: 'C', c: 0, tg: 'e', g: 'sword2', v: { d: 3, x: 1 }, u: { d: 4, x: 2 }, tx: 'Deal {d} damage. Apply {x} [Leak].', f: (S, v, T) => { attack(S, T, v.d); ap(S, T, 'leak', v.x); } });
C('dissolve', { n: 'Dissolve', ch: 'vs', t: 'A', r: 'C', c: 1, tg: 'e', g: 'flame', v: { d: 9 }, u: { d: 12 }, tx: 'Deal {d} damage. If the target has [Leak], draw 1 card.', f: (S, v, T) => { const l = (T.st.leak || 0) > 0; attack(S, T, v.d); if (l) draw(S, 1); } });
C('weaken', { n: 'Cripple Script', ch: 'vs', t: 'P', r: 'C', c: 1, tg: 'e', g: 'down', v: { x: 2 }, u: { x: 3 }, tx: 'Apply {x} [Lag] and {x} [Leak].', f: (S, v, T) => { ap(S, T, 'lag', v.x); ap(S, T, 'leak', v.x); } });
C('hazmat', { n: 'Hazmat Shell', ch: 'vs', t: 'S', r: 'C', c: 1, g: 'shield', v: { b: 7, x: 3 }, u: { b: 9, x: 4 }, tx: 'Gain {b} [Block]. If any enemy has [Leak], gain {x} more.',
  f: (S, v) => block(S, v.b + (alive(S).some(e => e.st.leak > 0) ? v.x : 0)) });
C('dose', { n: 'Dose', ch: 'vs', t: 'P', r: 'C', c: 1, tg: 'e', g: 'drop', v: { x: 3 }, u: { x: 5 }, tx: 'Apply {x} [Leak]. Draw 1 card.', f: (S, v, T) => { ap(S, T, 'leak', v.x); draw(S, 1); } });
C('corruption_wave', { n: 'Corruption Wave', ch: 'vs', t: 'A', r: 'C', c: 2, tg: 'all', g: 'wave', v: { d: 8 }, u: { d: 11 }, tx: 'Deal {d} damage to ALL enemies. Apply 1 [Corrupt] to ALL enemies.', f: (S, v) => { attackAll(S, v.d); apAll(S, 'corrupt', 1); } });
C('catalyst', { n: 'Catalyst', ch: 'vs', t: 'P', r: 'U', c: 1, tg: 'e', purge: 1, g: 'burst', v: { x: 2 }, u: { x: 3 }, tx: 'Multiply the target\'s [Leak] by {x}. [Purge].',
  f: (S, v, T) => { const l = T.st.leak || 0; if (l > 0) { T.st.leak = l * v.x; F(S, { t: 'st', id: T.id, st: 'leak', n: l * (v.x - 1) }); } } });
C('siphon_data', { n: 'Siphon Data', ch: 'vs', t: 'A', r: 'U', c: 1, tg: 'e', g: 'drop', v: { d: 4 }, u: { d: 7 }, tx: 'Deal {d} damage, plus damage equal to the target\'s [Leak].',
  f: (S, v, T) => attack(S, T, v.d + (T.st.leak || 0)) });
C('viral_load', { n: 'Viral Load', ch: 'vs', t: 'P', r: 'U', c: 1, uc: 0, install: 1, g: 'virus', tx: '[Install]. Whenever you apply [Leak], apply 1 more.', f: S => ap(S, S.p, 'viral', 1) });
C('miasma', { n: 'Miasma', ch: 'vs', t: 'P', r: 'U', c: 2, uc: 1, install: 1, g: 'spiral', tx: '[Install]. At the start of your turn, apply 2 [Leak] to ALL enemies.', f: S => ap(S, S.p, 'miasma', 2) });
C('rot_wall', { n: 'Rot Wall', ch: 'vs', t: 'S', r: 'U', c: 1, g: 'wall', v: { b: 5 }, u: { b: 8 }, tx: 'Gain {b} [Block], plus 1 more for every 2 [Leak] across all enemies.',
  f: (S, v) => block(S, v.b + Math.floor(alive(S).reduce((a, e) => a + (e.st.leak || 0), 0) / 2)) });
C('outbreak', { n: 'Outbreak', ch: 'vs', t: 'P', r: 'U', c: 2, tg: 'all', g: 'virus', v: { x: 6 }, u: { x: 8 }, tx: 'Apply {x} [Leak] to ALL enemies.', f: (S, v) => apAll(S, 'leak', v.x) });
C('mutate', { n: 'Mutate', ch: 'vs', t: 'P', r: 'U', c: 1, uc: 0, g: 'spiral', tx: 'Add a random Venomsync card to your hand. It costs 0 this turn.',
  f: S => { const pool = cardPool('vs', null, true).filter(id => !CARDS[id].install); const id = RNG.pick(S.rs.shuf, pool); addCard(S, id, 'hand'); const c = S.hand[S.hand.length - 1]; if (c && c.id === id) c.tc = 0; } });
C('cripple', { n: 'Neural Spike', ch: 'vs', t: 'P', r: 'U', c: 1, tg: 'all', purge: 1, upurge: false, g: 'target', v: { x: 2 }, tx: 'Apply {x} [Corrupt] and {x} [Lag] to ALL enemies. [Purge].', utx: 'Apply {x} [Corrupt] and {x} [Lag] to ALL enemies.',
  f: (S, v) => { apAll(S, 'corrupt', v.x); apAll(S, 'lag', v.x); } });
C('purify', { n: 'Purify Protocol', ch: 'vs', t: 'S', r: 'U', c: 1, g: 'cross', v: { b: 8 }, u: { b: 11 }, tx: 'Gain {b} [Block]. Remove your [Corrupt], [Lag] and [Leak].',
  f: (S, v) => { block(S, v.b); for (const k of ['corrupt', 'lag', 'leak']) delete S.p.st[k]; } });
C('leech', { n: 'Leech', ch: 'vs', t: 'A', r: 'U', c: 1, tg: 'e', purge: 1, g: 'heart', v: { d: 7, x: 3 }, u: { d: 9, x: 4 }, tx: 'Deal {d} damage. Heal {x} HP. [Purge].', f: (S, v, T) => { attack(S, T, v.d); heal(S, S.p, v.x); } });
C('incubate', { n: 'Incubate', ch: 'vs', t: 'P', r: 'U', c: 1, g: 'virus', v: { x: 6, b: 4 }, u: { x: 9, b: 6 }, tx: 'Gain {b} [Block]. Next turn, apply {x} [Leak] to ALL enemies.', f: (S, v) => { block(S, v.b); ap(S, S.p, 'incubate', v.x); } });
C('neurotoxin', { n: 'Neurotoxin', ch: 'vs', t: 'A', r: 'U', c: 1, tg: 'e', g: 'eye', v: { d: 6, x: 2 }, u: { d: 8, x: 3 }, tx: 'Deal {d} damage. Apply {x} [Lag].', f: (S, v, T) => { attack(S, T, v.d); ap(S, T, 'lag', v.x); } });
C('payload', { n: 'Payload', ch: 'vs', t: 'A', r: 'R', c: 2, tg: 'e', g: 'skull', v: { d: 10 }, u: { d: 14 }, tx: 'Deal {d} damage. Apply [Leak] equal to the HP damage dealt.',
  f: (S, v, T) => { const n = attack(S, T, v.d); if (n > 0 && !T.dead) ap(S, T, 'leak', n); } });
C('contagion', { n: 'Contagion', ch: 'vs', t: 'P', r: 'R', c: 1, uc: 0, tg: 'e', g: 'virus', tx: 'Apply the target\'s [Leak] to every other enemy.',
  f: (S, v, T) => { const l = T.st.leak || 0; if (l > 0) for (const e of alive(S)) if (e !== T) { e.st.leak = (e.st.leak || 0) + l; F(S, { t: 'st', id: e.id, st: 'leak', n: l }); } } });
C('fester', { n: 'Fester', ch: 'vs', t: 'P', r: 'R', c: 2, uc: 1, install: 1, g: 'skull', tx: '[Install]. [Leak] on enemies no longer goes down.', f: S => ap(S, S.p, 'fester', 1), lock: 3 });
C('terminal_rot', { n: 'Terminal Rot', ch: 'vs', t: 'P', r: 'R', c: 2, tg: 'all', purge: 1, g: 'flame', v: { x: 2 }, u: { x: 3 }, tx: 'ALL enemies lose HP equal to their [Leak], {x} times. [Purge].',
  f: (S, v) => { for (let i = 0; i < v.x; i++) for (const e of alive(S)) if (e.st.leak > 0) { loseHp(S, e, e.st.leak); } }, lock: 5 });
C('pathogen', { n: 'Pathogen', ch: 'vs', t: 'A', r: 'R', c: 1, tg: 'all', g: 'virus', v: { d: 4, x: 2 }, u: { d: 6, x: 3 }, tx: 'Deal {d} damage to ALL enemies. Apply {x} [Leak] to ALL enemies.', f: (S, v) => { attackAll(S, v.d); apAll(S, 'leak', v.x); }, lock: 1 });
C('antivenom', { n: 'Bio-Filter', ch: 'vs', t: 'S', r: 'C', c: 1, g: 'hex', v: { b: 5, x: 1 }, u: { b: 7, x: 2 }, tx: 'Gain {b} [Block]. Gain {x} [Feedback].', f: (S, v) => { block(S, v.b); ap(S, S.p, 'feedback', v.x); }, lock: 2 });
C('necrotic_burst', { n: 'Necrotic Burst', ch: 'vs', t: 'A', r: 'U', c: 2, tg: 'e', g: 'burst', v: { d: 6 }, u: { d: 8 }, tx: 'Deal {d} damage. Deal it again for every 5 [Leak] on the target.',
  f: (S, v, T) => attack(S, T, v.d, 1 + Math.floor((T.st.leak || 0) / 5)), lock: 4 });

/* ---------- BULWARK (shield to damage) ---------- */
C('bastion_bash', { n: 'Bastion Bash', ch: 'bw', t: 'A', r: 'B', c: 1, uc: 0, tg: 'e', g: 'shield', tx: 'Deal damage equal to your [Block].', dyn: S => ({ d: S ? S.p.block : 0 }), f: (S, v, T) => attack(S, T, S.p.block) });
C('plate_up', { n: 'Plate Up', ch: 'bw', t: 'S', r: 'C', c: 1, g: 'shield', v: { b: 8 }, u: { b: 11 }, tx: 'Gain {b} [Block].', f: (S, v) => block(S, v.b) });
C('shield_bash', { n: 'Shield Bash', ch: 'bw', t: 'A', r: 'C', c: 1, tg: 'e', g: 'blade', v: { d: 5, b: 5 }, u: { d: 7, b: 7 }, tx: 'Deal {d} damage. Gain {b} [Block].', f: (S, v, T) => { attack(S, T, v.d); block(S, v.b); } });
C('fortify', { n: 'Fortify', ch: 'bw', t: 'S', r: 'C', c: 1, g: 'wall', v: { x: 5 }, u: { x: 8 }, tx: 'Gain {x} [Firewall].', f: (S, v) => ap(S, S.p, 'firewall', v.x) });
C('countermeasure', { n: 'Countermeasure', ch: 'bw', t: 'S', r: 'C', c: 1, g: 'burst', v: { b: 5, x: 2 }, u: { b: 7, x: 3 }, tx: 'Gain {b} [Block]. Gain {x} [Feedback].', f: (S, v) => { block(S, v.b); ap(S, S.p, 'feedback', v.x); } });
C('buffer', { n: 'Buffer', ch: 'bw', t: 'S', r: 'C', c: 1, g: 'card', v: { b: 6 }, u: { b: 8 }, tx: 'Gain {b} [Block]. Draw 1 card.', f: (S, v) => { block(S, v.b); draw(S, 1); } });
C('riposte', { n: 'Riposte', ch: 'bw', t: 'A', r: 'C', c: 1, tg: 'e', g: 'sword2', v: { d: 7, d2: 5 }, u: { d: 9, d2: 7 }, tx: 'Deal {d} damage. If you have 10+ [Block], deal {d2} more.',
  f: (S, v, T) => { attack(S, T, v.d); if (S.p.block >= 10) attack(S, T, v.d2); } });
C('hold_line', { n: 'Hold the Line', ch: 'bw', t: 'S', r: 'C', c: 0, g: 'hex', v: { b: 3 }, u: { b: 5 }, tx: 'Gain {b} [Block].', f: (S, v) => block(S, v.b) });
C('bracing_strike', { n: 'Bracing Strike', ch: 'bw', t: 'A', r: 'C', c: 1, tg: 'e', g: 'wall', v: { d: 6, x: 3 }, u: { d: 9, x: 4 }, tx: 'Deal {d} damage. Gain {x} [Firewall].', f: (S, v, T) => { attack(S, T, v.d); ap(S, S.p, 'firewall', v.x); } });
C('stand_firm', { n: 'Stand Firm', ch: 'bw', t: 'S', r: 'C', c: 1, g: 'down', v: { b: 5, x: 1 }, u: { b: 7, x: 2 }, tx: 'Gain {b} [Block]. Apply {x} [Lag] to ALL enemies.', f: (S, v) => { block(S, v.b); apAll(S, 'lag', v.x); } });
C('breach', { n: 'Breach', ch: 'bw', t: 'A', r: 'C', c: 1, tg: 'e', g: 'bolt', v: { d: 8 }, u: { d: 11 }, tx: 'Remove all of the target\'s [Block]. Deal {d} damage.', f: (S, v, T) => { if (T.block) { T.block = 0; F(S, { t: 'text', id: T.id, txt: 'BREACHED', col: '#ff3ccf' }); } attack(S, T, v.d); } });
C('bulkhead', { n: 'Bulkhead', ch: 'bw', t: 'S', r: 'U', c: 2, g: 'wall', v: { b: 15 }, u: { b: 20 }, tx: 'Gain {b} [Block].', f: (S, v) => block(S, v.b) });
C('entrench', { n: 'Entrench', ch: 'bw', t: 'P', r: 'U', c: 1, uc: 0, g: 'up', tx: 'Double your [Block].', f: S => { if (S.p.block) gainBlock(S, S.p, S.p.block, false); } });
C('ram_protocol', { n: 'Ram Protocol', ch: 'bw', t: 'A', r: 'U', c: 2, uc: 1, tg: 'e', g: 'sword2', tx: 'Deal damage equal to your [Block] plus your [Firewall].',
  dyn: S => ({ d: S ? S.p.block + (S.p.st.firewall || 0) : 0 }), f: (S, v, T) => attack(S, T, S.p.block + (S.p.st.firewall || 0)) });
C('thorn_lattice', { n: 'Thorn Lattice', ch: 'bw', t: 'P', r: 'U', c: 1, install: 1, g: 'burst', v: { x: 3 }, u: { x: 4 }, tx: '[Install]. Gain {x} [Feedback].', f: (S, v) => ap(S, S.p, 'feedback', v.x) });
C('kinetic_plating', { n: 'Kinetic Plating', ch: 'bw', t: 'P', r: 'U', c: 1, install: 1, g: 'bolt', v: { x: 2 }, u: { x: 3 }, tx: '[Install]. Whenever you gain [Block] from a card, deal {x} damage to a random enemy.', f: (S, v) => ap(S, S.p, 'kinetic', v.x) });
C('harden', { n: 'Harden', ch: 'bw', t: 'P', r: 'U', c: 1, uc: 0, g: 'lock', tx: 'Convert all your [Block] into [Firewall].', f: S => { const b = S.p.block; if (b) { S.p.block = 0; ap(S, S.p, 'firewall', b); } } });
C('shatterpoint', { n: 'Shatterpoint', ch: 'bw', t: 'A', r: 'U', c: 1, tg: 'e', g: 'burst', v: { x: 0 }, u: { x: 6 }, tx: 'Lose all your [Block]. Deal twice that much damage.', utx: 'Lose all your [Block]. Deal twice that much damage, plus 6.',
  dyn: (S, v) => ({ d: (S ? S.p.block * 2 : 0) + v.x }), f: (S, v, T) => { const b = S.p.block; S.p.block = 0; attack(S, T, b * 2 + v.x); } });
C('iron_will', { n: 'Iron Will', ch: 'bw', t: 'P', r: 'U', c: 1, install: 1, g: 'lock', v: { x: 2 }, u: { x: 3 }, tx: '[Install]. Gain {x} [Encrypt].', f: (S, v) => ap(S, S.p, 'encrypt', v.x) });
C('spiked_shell', { n: 'Spiked Shell', ch: 'bw', t: 'S', r: 'U', c: 2, g: 'burst', v: { b: 10, x: 5 }, u: { b: 13, x: 7 }, tx: 'Gain {b} [Block]. Until your next turn, deal {x} damage back to each attacker.',
  f: (S, v) => { block(S, v.b); ap(S, S.p, 'tfeedback', v.x); } });
C('rebound', { n: 'Rebound', ch: 'bw', t: 'A', r: 'U', c: 1, tg: 'e', g: 'loop', v: { d: 5, b: 4 }, u: { d: 6, b: 6 }, tx: 'Deal {d} damage twice. Gain {b} [Block].', f: (S, v, T) => { attack(S, T, v.d, 2); block(S, v.b); } });
C('crushing_weight', { n: 'Crushing Weight', ch: 'bw', t: 'A', r: 'U', c: 2, tg: 'e', g: 'down', v: { d: 12 }, u: { d: 16 }, tx: 'Deal {d} damage. Gain [Block] equal to half the HP damage dealt.',
  f: (S, v, T) => { const n = attack(S, T, v.d); if (n > 1) gainBlock(S, S.p, Math.floor(n / 2), false); } });
C('repair_drones', { n: 'Repair Drones', ch: 'bw', t: 'P', r: 'U', c: 1, install: 1, g: 'gear', v: { x: 2 }, u: { x: 3 }, tx: '[Install]. At the end of your turn, gain {x} [Firewall].', f: (S, v) => ap(S, S.p, 'repair', v.x) });
C('bastion_mode', { n: 'Bastion Mode', ch: 'bw', t: 'P', r: 'R', c: 3, uc: 2, install: 1, g: 'shield', tx: '[Install]. Your [Block] no longer resets at the start of your turn.', f: S => ap(S, S.p, 'bastion', 1) });
C('aegis', { n: 'Aegis', ch: 'bw', t: 'S', r: 'R', c: 2, g: 'shield', v: { b: 18 }, u: { b: 24 }, tx: 'Gain {b} [Block]. Gain 1 [Encrypt].', f: (S, v) => { block(S, v.b); ap(S, S.p, 'encrypt', 1); } });
C('last_stand', { n: 'Last Stand', ch: 'bw', t: 'A', r: 'R', c: 3, tg: 'e', g: 'skull', v: { d: 30 }, u: { d: 38 }, tx: 'Deal {d} damage. Costs 1 less for every 10 [Block] you have.',
  cf: (S, k) => k - Math.floor(S.p.block / 10), f: (S, v, T) => attack(S, T, v.d) });
C('siege_mode', { n: 'Siege Mode', ch: 'bw', t: 'P', r: 'R', c: 2, install: 1, g: 'burst', v: { x: 30 }, u: { x: 50 }, tx: '[Install]. At the end of your turn, deal {x}% of your [Block] as damage to ALL enemies.', f: (S, v) => ap(S, S.p, 'siege', v.x), lock: 3 });
C('fortress', { n: 'Fortress Protocol', ch: 'bw', t: 'S', r: 'R', c: 1, purge: 1, g: 'wall', v: { x: 12 }, u: { x: 17 }, tx: 'Gain {x} [Firewall]. [Purge].', f: (S, v) => ap(S, S.p, 'firewall', v.x), lock: 5 });
C('bulwark_charge', { n: 'Shield Charge', ch: 'bw', t: 'A', r: 'C', c: 2, tg: 'e', g: 'shield', v: { b: 8 }, u: { b: 11 }, tx: 'Gain {b} [Block]. Then deal damage equal to your [Block].',
  dyn: (S, v) => ({ d: S ? S.p.block + v.b + (S.p.st.encrypt || 0) : v.b }), f: (S, v, T) => { block(S, v.b); attack(S, T, S.p.block); }, lock: 1 });
C('overload_shield', { n: 'Overload Shield', ch: 'bw', t: 'A', r: 'U', c: 1, tg: 'all', g: 'wave', tx: 'Deal damage equal to your [Firewall] to ALL enemies.', utx: 'Deal damage equal to your [Firewall] +4 to ALL enemies.', v: { x: 0 }, u: { x: 4 },
  dyn: (S, v) => ({ d: (S ? (S.p.st.firewall || 0) : 0) + v.x }), f: (S, v) => attackAll(S, (S.p.st.firewall || 0) + v.x), lock: 2 });
C('reinforced_core', { n: 'Reinforced Core', ch: 'bw', t: 'S', r: 'R', c: 1, g: 'heart', v: { b: 7 }, u: { b: 10 }, tx: 'Gain {b} [Block]. Gain [Firewall] equal to your [Block].', f: (S, v) => { block(S, v.b); ap(S, S.p, 'firewall', S.p.block); }, lock: 4 });

/* ---------- cipher cards ---------- */
C('lockpick', { n: 'Lockpick', ch: 'n', t: 'P', r: 'C', c: 0, purge: 1, g: 'lock', v: { x: 1 }, u: { x: 2 }, tx: 'Advance the [Cipher] by {x}. [Purge].', f: (S, v) => advance(S, v.x) });
C('keyed_strike', { n: 'Keyed Strike', ch: 'n', t: 'A', r: 'C', c: 1, tg: 'e', g: 'blade', v: { d: 7, d2: 6 }, u: { d: 9, d2: 9 }, tx: 'Deal {d} damage. [Match]: deal {d2} more.', f: (S, v, T) => { attack(S, T, v.d); if (S.matched) attack(S, T, v.d2); } });
C('checksum', { n: 'Checksum', ch: 'n', t: 'S', r: 'C', c: 1, g: 'shield', v: { b: 7 }, u: { b: 10 }, tx: 'Gain {b} [Block]. [Match]: draw 1 card.', f: (S, v) => { block(S, v.b); if (S.matched) draw(S, 1); } });
C('decryptor', { n: 'Decryptor', ch: 'n', t: 'P', r: 'U', c: 1, install: 1, g: 'gear', v: { x: 9 }, u: { x: 13 }, tx: '[Install]. Whenever you [Breach], gain {x} [Block].', f: (S, v) => ap(S, S.p, 'decrypt', v.x) });
C('cipher_storm', { n: 'Cipher Storm', ch: 'n', t: 'A', r: 'U', c: 2, tg: 'all', g: 'burst', v: { d: 8, x: 4 }, u: { d: 11, x: 5 }, tx: 'Deal {d} damage to ALL enemies, +{x} for each [Breach] this battle.', dyn: (S, v) => ({ d: v.d + v.x * (S ? S.breaches : 0) }), f: (S, v) => attackAll(S, v.d + v.x * S.breaches) });
C('master_key', { n: 'Master Key', ch: 'n', t: 'P', r: 'R', c: 2, uc: 1, purge: 1, g: 'crown', tx: '[Breach] at once. [Purge].', f: S => advance(S, 9) });
C('key_dance', { n: 'Key Dance', ch: 'gw', t: 'A', r: 'U', c: 0, tg: 'e', g: 'chain', v: { d: 4 }, u: { d: 7 }, tx: 'Deal {d} damage. [Match]: gain 1 [RAM].', f: (S, v, T) => { attack(S, T, v.d); if (S.matched) gainRam(S, 1); } });
C('infected_key', { n: 'Infected Key', ch: 'vs', t: 'P', r: 'U', c: 1, tg: 'e', g: 'virus', v: { x: 5 }, u: { x: 7 }, tx: 'Apply {x} [Leak]. [Match]: to ALL enemies instead.', f: (S, v, T) => S.matched ? apAll(S, 'leak', v.x) : ap(S, T, 'leak', v.x) });
C('locked_shield', { n: 'Locked Shield', ch: 'bw', t: 'S', r: 'U', c: 1, g: 'lock', v: { b: 8, x: 5 }, u: { b: 10, x: 7 }, tx: 'Gain {b} [Block]. [Match]: gain {x} [Firewall].', f: (S, v) => { block(S, v.b); if (S.matched) ap(S, S.p, 'firewall', v.x); } });

/* ---------- pools ---------- */
const CARD_LOCK_TIERS = 5;
function isCardUnlocked(id) { const d = CARDS[id]; return !d.lock || SAVE.unlocks.tier >= d.lock; }
function cardPool(ch, rarity, ignoreLocks) {
  return Object.keys(CARDS).filter(id => {
    const d = CARDS[id];
    if (d.ch !== ch) return false;
    if (d.r === 'B' || d.r === 'V') return false;
    if (rarity && d.r !== rarity) return false;
    if (!ignoreLocks && !isCardUnlocked(id)) return false;
    return true;
  });
}
function starterDeck(ch) {
  const d = [];
  for (let i = 0; i < 5; i++) d.push('strike');
  for (let i = 0; i < 4; i++) d.push('shield');
  d.push(CHARS[ch].start);
  return d;
}
