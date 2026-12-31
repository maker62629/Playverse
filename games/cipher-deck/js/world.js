'use strict';
/* =========================================================
   Enemies, encounters, implants, events, ascension
   ========================================================= */
const EN = {};
function E(id, o) { o.id = id; o.tier = o.tier || 'n'; EN[id] = o; }
const cyc = (e, arr) => arr[e.turn % arr.length];

/* ----- Layer 1 ----- */
E('ping_drone', { n: 'Ping Drone', layer: 1, hp: [11, 15], art: { s: 'drone', c: '#2bc4ff', z: .8 },
  moves: { zap: { i: 'atk', n: 'Zap', d: 5 }, lock: { i: 'buff', n: 'Lock On', ap: [['s', 'oc', 2]], desc: 'Gains 2 Overclock.' } },
  ai: (S, e, r) => lastIs(e, 'lock') ? 'zap' : lastIs(e, 'zap', 2) ? 'lock' : (r.chance(.65) ? 'zap' : 'lock') });
E('sniffer', { n: 'Packet Sniffer', layer: 1, hp: [20, 24], art: { s: 'rat', c: '#39ff7a', z: 1 },
  moves: { sniff: { i: 'atkdebuff', n: 'Sniff', d: 5, ap: [['p', 'lag', 1]] }, chomp: { i: 'atk', n: 'Chomp', d: 9 } },
  ai: (S, e, r) => e.turn === 0 ? 'sniff' : lastIs(e, 'chomp', 2) ? 'sniff' : lastIs(e, 'sniff') ? 'chomp' : (r.chance(.6) ? 'chomp' : 'sniff') });
E('glitch_rat', { n: 'Glitch Rat', layer: 1, hp: [8, 11], art: { s: 'rat', c: '#ff3ccf', z: .7 },
  moves: { bite: { i: 'atk', n: 'Bite', d: 3 }, scurry: { i: 'def', n: 'Scurry', b: 4 }, gnaw: { i: 'atk', n: 'Gnaw', d: 2, h: 2 } },
  ai: (S, e, r) => r.w([['bite', 5], ['gnaw', 3], ['scurry', lastIs(e, 'scurry') ? 0 : 2]]) });
E('spam_bot', { n: 'Spam Bot', layer: 1, hp: [18, 22], art: { s: 'bot', c: '#ffc800', z: .9 },
  moves: { spam: { i: 'debuff', n: 'Spam', add: [['bloatware', 'disc', 2]], desc: 'Adds 2 Bloatware to your discard pile.' }, poke: { i: 'atk', n: 'Poke', d: 6 } },
  ai: (S, e, r) => e.turn === 0 ? 'spam' : lastIs(e, 'spam') ? 'poke' : (r.chance(.35) ? 'spam' : 'poke') });
E('turret', { n: 'Sentry Turret', layer: 1, hp: [38, 42], art: { s: 'turret', c: '#ff4d6d', z: 1.05 },
  moves: { volley: { i: 'atk', n: 'Volley', d: 3, h: 3 }, charge: { i: 'def', n: 'Charge', b: 9 }, focus: { i: 'atk', n: 'Focus Shot', d: 11 } },
  ai: (S, e) => cyc(e, ['volley', 'charge', 'focus', 'volley']) });
E('fw_node', { n: 'Firewall Node', layer: 1, hp: [28, 32], art: { s: 'pillar', c: '#ffc800', z: 1 },
  moves: { shieldAll: { i: 'def', n: 'Shield Grid', ba: 6, desc: 'All enemies gain 6 Block.' }, strike: { i: 'atk', n: 'Burn', d: 7 }, harden: { i: 'buff', n: 'Harden', fw: 6, desc: 'Gains 6 Firewall.' } },
  ai: (S, e, r) => lastIs(e, 'strike') ? r.pick(['shieldAll', 'harden']) : 'strike' });

/* ----- Layer 2 ----- */
E('watchdog', { n: 'Watchdog', layer: 2, hp: [46, 52], art: { s: 'hound', c: '#ff4d6d', z: 1.1 },
  moves: { bite: { i: 'atk', n: 'Maul', d: 11 }, howl: { i: 'buff', n: 'Howl', ap: [['a', 'oc', 2]], desc: 'All enemies gain 2 Overclock.' }, lunge: { i: 'atk', n: 'Lunge', d: 6, h: 2 } },
  ai: (S, e, r) => e.turn === 0 ? 'howl' : lastIs(e, 'howl') ? 'bite' : r.w([['bite', 4], ['lunge', 4], ['howl', 1]]) });
E('leech_script', { n: 'Leech Script', layer: 2, hp: [36, 40], art: { s: 'worm', c: '#39ff7a', z: 1 },
  moves: { drain: { i: 'atkbuff', n: 'Drain', d: 8, f: (S, e) => heal(S, e, 5), desc: 'Heals 5.' }, inject: { i: 'debuff', n: 'Inject', ap: [['p', 'leak', 4]] } },
  ai: (S, e, r) => e.turn === 0 ? 'inject' : lastIs(e, 'drain', 2) ? 'inject' : lastIs(e, 'inject') ? 'drain' : (r.chance(.7) ? 'drain' : 'inject') });
E('ice_wall', { n: 'ICE Wall', layer: 2, hp: [56, 62], keepBlock: true, art: { s: 'wall', c: '#2bc4ff', z: 1.15 },
  moves: { fortify: { i: 'def', n: 'Fortify', b: 12 }, crush: { i: 'atk', n: 'Crush', d: 17 } },
  ai: (S, e) => cyc(e, ['fortify', 'fortify', 'crush']) });
E('phisher', { n: 'Phisher', layer: 2, hp: [34, 38], art: { s: 'eye', c: '#a77bff', z: 1 },
  moves: { bait: { i: 'atkdebuff', n: 'Bait', d: 7, ap: [['p', 'corrupt', 2]] }, hook: { i: 'atk', n: 'Hook', d: 12 }, spoof: { i: 'debuff', n: 'Spoof', add: [['spyware', 'draw', 1]], ap: [['p', 'lag', 1]] } },
  ai: (S, e, r) => e.turn === 0 ? 'bait' : r.w([['hook', 4], ['bait', lastIs(e, 'bait') ? 0 : 3], ['spoof', lastIs(e, 'spoof') ? 0 : 2]]) });
E('compliance_drone', { n: 'Compliance Drone', layer: 2, hp: [16, 20], art: { s: 'drone', c: '#ffc800', z: .75 },
  moves: { scan: { i: 'atk', n: 'Scan', d: 5 }, protect: { i: 'def', n: 'Protect', ba: 4, desc: 'All enemies gain 4 Block.' } },
  ai: (S, e, r) => lastIs(e, 'protect') ? 'scan' : (r.chance(.65) ? 'scan' : 'protect') });

/* ----- Layer 3 ----- */
E('black_ice', { n: 'Black ICE', layer: 3, hp: [66, 72], art: { s: 'crystal', c: '#2bc4ff', z: 1.15 },
  moves: { rend: { i: 'atk', n: 'Rend', d: 9, h: 2 }, freeze: { i: 'atkdebuff', n: 'Freeze', d: 10, ap: [['p', 'corrupt', 2]] }, chill: { i: 'def', n: 'Chill', b: 14 } },
  ai: (S, e, r) => e.turn === 0 ? 'freeze' : r.w([['rend', 5], ['freeze', lastIs(e, 'freeze') ? 0 : 3], ['chill', lastIs(e, 'chill') ? 0 : 2]]) });
E('recompiler', { n: 'Recompiler', layer: 3, hp: [48, 54], art: { s: 'bot', c: '#a77bff', z: 1.05 }, init: (S, e) => { e.st.reboot = 1; },
  moves: { hack: { i: 'atk', n: 'Hack', d: 12 }, rewrite: { i: 'debuff', n: 'Rewrite', b: 8, add: [['worm', 'disc', 1]], desc: 'Gains 8 Block. Adds a Worm to your discard pile.' } },
  ai: (S, e, r) => lastIs(e, 'rewrite') ? 'hack' : (r.chance(.65) ? 'hack' : 'rewrite') });
E('null_sentinel', { n: 'Null Sentinel', layer: 3, hp: [62, 68], art: { s: 'pillar', c: '#ff3ccf', z: 1.2 }, init: (S, e) => { e.st.feedback = 3; },
  moves: { beam: { i: 'atk', n: 'Null Beam', d: 15 }, reinforce: { i: 'def', n: 'Reinforce', b: 12, ap: [['s', 'oc', 2]], desc: 'Gains 12 Block and 2 Overclock.' } },
  ai: (S, e) => cyc(e, ['beam', 'reinforce', 'beam']) });
E('shard_swarm', { n: 'Data Shard', layer: 3, hp: [20, 24], art: { s: 'crystal', c: '#ff3ccf', z: .7 },
  moves: { slice: { i: 'atk', n: 'Slice', d: 4, h: 2 }, splinter: { i: 'atkdebuff', n: 'Splinter', d: 5, ap: [['p', 'leak', 2]] } },
  ai: (S, e, r) => lastIs(e, 'splinter') ? 'slice' : (r.chance(.55) ? 'slice' : 'splinter') });
E('ice_shard', { n: 'ICE Fragment', layer: 3, hp: [22, 26], art: { s: 'crystal', c: '#7fe0ff', z: .65 },
  moves: { stab: { i: 'atk', n: 'Stab', d: 7 }, guard: { i: 'def', n: 'Guard', ba: 5, desc: 'All enemies gain 5 Block.' } },
  ai: (S, e, r) => lastIs(e, 'guard') ? 'stab' : (r.chance(.6) ? 'stab' : 'guard') });

/* ----- Elites ----- */
E('gatekeeper', { n: 'Gatekeeper', layer: 1, tier: 'e', hp: [82, 88], art: { s: 'golem', c: '#ffc800', z: 1.35 },
  moves: { roar: { i: 'buff', n: 'Escalate', ap: [['s', 'escalate', 2]], desc: 'Gains 2 Overclock at the end of every turn from now on.' }, slam: { i: 'atk', n: 'Slam', d: 13 }, sweep: { i: 'atk', n: 'Sweep', d: 6, h: 2 } },
  ai: (S, e, r) => e.turn === 0 ? 'roar' : lastIs(e, 'slam') ? 'sweep' : lastIs(e, 'sweep') ? 'slam' : r.pick(['slam', 'sweep']) });
E('twin_tracer', { n: 'Twin Tracer', layer: 1, tier: 'e', hp: [38, 42], art: { s: 'drone', c: '#ff3ccf', z: 1.05 }, init: (S, e) => { e.st.bond = 3; },
  moves: { trace: { i: 'debuff', n: 'Trace', ap: [['p', 'corrupt', 2]] }, beam: { i: 'atk', n: 'Beam', d: 10 }, cross: { i: 'atk', n: 'Crossfire', d: 4, h: 3 } },
  ai: (S, e, r) => e.turn === 0 ? (S.enemies.indexOf(e) % 2 ? 'beam' : 'trace') : lastIs(e, 'trace') ? r.pick(['beam', 'cross']) : r.w([['beam', 3], ['cross', 3], ['trace', 2]]) });
E('archivist', { n: 'The Archivist', layer: 2, tier: 'e', hp: [112, 120], art: { s: 'eye', c: '#ffc800', z: 1.4 },
  moves: { index: { i: 'debuff', n: 'Index', add: [['spyware', 'draw', 2]], ap: [['p', 'corrupt', 1]], desc: 'Shuffles 2 Spyware into your draw pile and applies 1 Corrupt.' },
    archive: { i: 'atk', n: 'Archive', d: 16 }, compress: { i: 'def', n: 'Compress', b: 15, ap: [['s', 'oc', 2]], desc: 'Gains 15 Block and 2 Overclock.' }, dump: { i: 'atk', n: 'Data Dump', d: 5, h: 3 } },
  ai: (S, e) => cyc(e, ['index', 'archive', 'dump', 'compress', 'archive', 'dump']) });
E('hunter_killer', { n: 'Hunter-Killer', layer: 3, tier: 'e', hp: [150, 160], art: { s: 'hound', c: '#ff3ccf', z: 1.4 },
  moves: { lock: { i: 'debuff', n: 'Target Lock', ap: [['p', 'corrupt', 3], ['p', 'lag', 1]] }, track: { i: 'atk', n: 'Track', d: 8, h: 3 }, annihilate: { i: 'atk', n: 'Annihilate', d: 28 }, armor: { i: 'def', n: 'Armor Up', b: 20 } },
  ai: (S, e) => cyc(e, ['lock', 'annihilate', 'track', 'armor', 'track']) });

/* ----- Bosses ----- */
E('sentinel_prime', { n: 'Sentinel Prime', layer: 1, tier: 'boss', hp: 205, art: { s: 'core', c: '#2bc4ff', c2: '#ff4d6d', z: 1.7 },
  moves: {
    scan: { i: 'atkdebuff', n: 'Deep Scan', d: 6, ap: [['p', 'corrupt', 2]] }, sweep: { i: 'atk', n: 'Laser Sweep', d: 5, h: 3 }, charge: { i: 'def', n: 'Charge Capacitors', b: 14, ap: [['s', 'oc', 2]], desc: 'Gains 14 Block and 2 Overclock.' },
    suppress: { i: 'atkdebuff', n: 'Suppress', d: 10, ap: [['p', 'lag', 2]] }, overload: { i: 'atk', n: 'OVERLOAD BEAM', d: 30, big: 1 }, rebuild: { i: 'def', n: 'Rebuild', fw: 14, desc: 'Gains 14 Firewall.' }
  },
  onHp: (S, e) => {
    if (e.phase === 0 && e.hp <= e.maxHp / 2) {
      e.phase = 1; e.turn = 1; delete e.st.corrupt; delete e.st.lag; ap(S, e, 'firewall', 20);
      F(S, { t: 'phase', id: e.id, txt: 'LOCKDOWN PROTOCOL' }); e.intent = 'suppress';
    }
  },
  ai: (S, e) => e.phase === 0 ? cyc(e, ['scan', 'sweep', 'charge', 'sweep']) : cyc(e, ['suppress', 'overload', 'rebuild']) });
E('auditor', { n: 'The Auditor', layer: 2, tier: 'boss', hp: 300, art: { s: 'golem', c: '#ffc800', c2: '#a77bff', z: 1.65 },
  moves: {
    audit: { i: 'atkdebuff', n: 'Audit', d: 8, add: [['audit', 'draw', 2]], desc: 'Shuffles 2 Audit Notices into your draw pile.' }, fine: { i: 'atk', n: 'Levy Fine', d: 17 },
    deputize: { i: 'summon', n: 'Deputize', b: 10, f: (S, e) => { const n = alive(S).filter(x => x.st.minion).length; for (let i = n; i < 2; i++) spawn(S, 'compliance_drone', { minion: 1 }); }, desc: 'Gains 10 Block and summons Compliance Drones.' },
    garnish: { i: 'atkdebuff', n: 'Garnish', d: 6, h: 3, ap: [['p', 'leak', 3]] }, foreclose: { i: 'atk', n: 'FORECLOSE', d: 28, big: 1 }, seize: { i: 'debuff', n: 'Seize Assets', ap: [['p', 'corrupt', 2], ['p', 'lag', 2]], b: 12 }
  },
  onHp: (S, e) => {
    if (e.phase === 0 && e.hp <= e.maxHp / 2) {
      e.phase = 1; e.turn = 1; ap(S, e, 'oc', 3); ap(S, e, 'escalate', 1);
      F(S, { t: 'phase', id: e.id, txt: 'HOSTILE TAKEOVER' }); e.intent = 'seize';
    }
  },
  ai: (S, e) => e.phase === 0 ? cyc(e, ['deputize', 'audit', 'fine', 'audit', 'fine']) : cyc(e, ['seize', 'garnish', 'foreclose', 'garnish']) });
E('mothercore', { n: 'MOTHERCORE', layer: 3, tier: 'boss', hp: 260, art: { s: 'core', c: '#ff3ccf', c2: '#ffc800', z: 1.9 },
  moves: {
    purge_beam: { i: 'atk', n: 'Purge Beam', d: 18 }, spawn_ice: { i: 'summon', n: 'Deploy ICE', b: 12, f: (S, e) => { const n = alive(S).filter(x => x.st.minion).length; for (let i = n; i < 2; i++) spawn(S, 'ice_shard', { minion: 1 }); }, desc: 'Gains 12 Block and deploys ICE Fragments.' },
    protocol: { i: 'atkdebuff', n: 'Purge Protocol', d: 10, ap: [['p', 'corrupt', 2]] },
    storm: { i: 'atk', n: 'Data Storm', d: 6, h: 4 }, kernel: { i: 'debuff', n: 'Corrupt Kernel', ap: [['p', 'corrupt', 3], ['p', 'lag', 2]], add: [['rootkit', 'disc', 1]] }, overwrite: { i: 'atkdef', n: 'Overwrite', d: 20, b: 12 },
    meltdown: { i: 'atk', n: 'MELTDOWN', d: 11, h: 3, big: 1 }, devour: { i: 'atkbuff', n: 'Devour', d: 16, f: (S, e) => heal(S, e, 16), desc: 'Heals 16.' }, panic: { i: 'atk', n: 'Kernel Panic', d: 7, h: 4 }
  },
  init: (S, e) => { e.phaseHp = [260, 340]; },
  onDeath: (S, e) => {
    if (e.phase === 0) {
      e.phase = 1; e.turn = 1; e.maxHp = Math.round(340 * (S.hpMul.boss || 1)); e.hp = e.maxHp; e.block = 0;
      for (const k of ['corrupt', 'lag', 'leak']) delete e.st[k];
      for (const o of alive(S)) if (o.st.minion) killEnemy(S, o);
      F(S, { t: 'phase', id: e.id, txt: 'MOTHERCORE // AWAKENED', reboot: 1 }); e.intent = 'kernel';
      return true;
    }
    return false;
  },
  onHp: (S, e) => {
    if (e.phase === 1 && e.hp <= e.maxHp * 0.4) {
      e.phase = 2; e.turn = 1; ap(S, e, 'escalate', 2);
      F(S, { t: 'phase', id: e.id, txt: 'KERNEL PANIC' }); e.intent = 'panic';
    }
  },
  ai: (S, e) => e.phase === 0 ? cyc(e, ['protocol', 'spawn_ice', 'purge_beam', 'protocol', 'purge_beam']) : e.phase === 1 ? cyc(e, ['kernel', 'storm', 'overwrite', 'storm']) : cyc(e, ['panic', 'meltdown', 'devour', 'panic', 'meltdown']) });

const ENC = {
  1: { easy: [['ping_drone', 'ping_drone'], ['sniffer'], ['glitch_rat', 'glitch_rat', 'glitch_rat'], ['spam_bot', 'glitch_rat']],
    hard: [['turret'], ['fw_node', 'ping_drone'], ['sniffer', 'spam_bot'], ['glitch_rat', 'glitch_rat', 'fw_node'], ['turret', 'glitch_rat'], ['ping_drone', 'ping_drone', 'ping_drone']],
    elite: [['gatekeeper'], ['twin_tracer', 'twin_tracer']], boss: ['sentinel_prime'] },
  2: { easy: [['watchdog'], ['leech_script', 'glitch_rat'], ['compliance_drone', 'compliance_drone', 'compliance_drone'], ['phisher']],
    hard: [['ice_wall', 'phisher'], ['watchdog', 'leech_script'], ['phisher', 'compliance_drone', 'compliance_drone'], ['ice_wall', 'leech_script'], ['leech_script', 'spam_bot', 'sniffer'], ['watchdog', 'compliance_drone']],
    elite: [['archivist'], ['twin_tracer', 'twin_tracer', 'turret']], boss: ['auditor'] },
  3: { easy: [['black_ice'], ['shard_swarm', 'shard_swarm', 'shard_swarm'], ['recompiler', 'shard_swarm']],
    hard: [['null_sentinel', 'shard_swarm'], ['black_ice', 'recompiler'], ['null_sentinel', 'phisher'], ['recompiler', 'recompiler'], ['black_ice', 'shard_swarm', 'shard_swarm'], ['watchdog', 'watchdog', 'leech_script']],
    elite: [['hunter_killer'], ['archivist', 'ice_shard', 'ice_shard']], boss: ['mothercore'] }
};
const LAYER_NAMES = { 1: 'Perimeter Grid', 2: 'Corporate Stack', 3: 'The Core' };

/* ----- Implants ----- */
const IMP = {};
function I(id, o) { o.id = id; IMP[id] = o; }
I('neural_lace', { n: 'Neural Lace', r: 'S', g: 'chain', col: '#2bc4ff', d: 'At the start of each battle, draw 2 extra cards.' });
I('toxin_gland', { n: 'Toxin Gland', r: 'S', g: 'drop', col: '#39ff7a', d: 'At the start of each battle, apply 2 Leak to ALL enemies.', bs: S => apAll(S, 'leak', 2) });
I('ablative_mesh', { n: 'Ablative Mesh', r: 'S', g: 'wall', col: '#ff3ccf', d: 'At the start of each battle, gain 6 Firewall.', bs: S => ap(S, S.p, 'firewall', 6) });
I('hardened_chassis', { n: 'Hardened Chassis', r: 'C', g: 'heart', col: '#ff4d6d', d: 'Gain 10 Max HP when picked up.', pickup: run => { run.maxHp += 10; run.hp += 10; } });
I('spare_cycles', { n: 'Spare Cycles', r: 'C', g: 'ram', col: '#2bc4ff', d: 'Gain 1 extra RAM on the first turn of each battle.' });
I('ping_echo', { n: 'Ping Echo', r: 'C', g: 'target', col: '#ff4d6d', d: 'At the start of each battle, deal 4 damage to ALL enemies.', bs: S => rawAll(S, 4) });
I('heat_sink', { n: 'Heat Sink', r: 'C', g: 'hex', col: '#2bc4ff', d: 'At the start of each battle, gain 8 Block.', bs: S => gainBlock(S, S.p, 8, false) });
I('credit_skimmer', { n: 'Credit Skimmer', r: 'C', g: 'coin', col: '#ffc800', d: 'Gain 15 extra credits after every battle.' });
I('overvolt_chip', { n: 'Overvolt Chip', r: 'C', g: 'up', col: '#ff9a3c', d: 'Start each battle with 1 Overclock.', bs: S => ap(S, S.p, 'oc', 1) });
I('patch_kit', { n: 'Patch Kit', r: 'C', g: 'cross', col: '#39ff7a', d: 'Resting heals an extra 15% of your Max HP.' });
I('polymorph_shell', { n: 'Polymorph Shell', r: 'C', g: 'loop', col: '#a77bff', d: 'Whenever you shuffle your discard pile into your draw pile, gain 4 Block.' });
I('tracer_rounds', { n: 'Tracer Rounds', r: 'C', g: 'target', col: '#ff4d6d', d: 'Whenever you apply Corrupt, apply 1 more.' });
I('venom_cache', { n: 'Venom Cache', r: 'C', g: 'drop', col: '#39ff7a', d: 'Whenever you apply Leak, apply 1 more.' });
I('feedback_loop', { n: 'Feedback Loop', r: 'U', g: 'burst', col: '#ff3ccf', d: 'Start each battle with 3 Feedback.', bs: S => ap(S, S.p, 'feedback', 3) });
I('kill_switch', { n: 'Kill Switch', r: 'U', g: 'skull', col: '#ff4d6d', d: 'Whenever an enemy is destroyed, draw 1 card.' });
I('triad_processor', { n: 'Triad Processor', r: 'U', g: 'chip', col: '#2bc4ff', d: 'Every 3rd card you play in a turn draws you 1 card.' });
I('redundant_array', { n: 'Redundant Array', r: 'U', g: 'shield', col: '#2bc4ff', d: 'If you end your turn with no Block, gain 6 Block.' });
I('exploit_db', { n: 'Exploit Database', r: 'U', g: 'eye', col: '#ff4d6d', d: 'At the start of each battle, apply 1 Corrupt to ALL enemies.', bs: S => apAll(S, 'corrupt', 1) });
I('leech_code', { n: 'Leech Code', r: 'U', g: 'heart', col: '#39ff7a', d: 'Whenever an enemy is destroyed, heal 3 HP.' });
I('compression_algo', { n: 'Compression Algo', r: 'U', g: 'arrows', col: '#ffc800', d: 'Whenever a card is Purged, gain 3 Block.', lock: 2 });
I('throttle_bypass', { n: 'Throttle Bypass', r: 'U', g: 'bolt', col: '#ffc800', d: 'You can no longer be given Lag.' });
I('lucky_bit', { n: 'Lucky Bit', r: 'U', g: 'dice', col: '#ffc800', d: 'Card rewards offer 1 more choice.' });
I('trophy_rack', { n: 'Trophy Rack', r: 'U', g: 'crown', col: '#ffc800', d: 'Elites give 25 more credits and 1 more card choice.', lock: 1 });
I('backup_drive', { n: 'Backup Drive', r: 'R', g: 'loop', col: '#39ff7a', d: 'Once per run, when you would be destroyed, restore to 40% HP instead.', lock: 3 });
I('zero_day', { n: 'Zero-Day Module', r: 'R', g: 'bolt', col: '#ff4d6d', d: 'The first Attack you play in each battle deals double damage.' });
I('mnemonic_stack', { n: 'Mnemonic Stack', r: 'R', g: 'card', col: '#2bc4ff', d: 'At the end of your turn, keep 1 random card in your hand.', lock: 4 });
I('data_broker', { n: 'Data Broker', r: 'R', g: 'coin', col: '#ffc800', d: 'Gain 30% more credits from battles. Shop prices are 10% lower.', lock: 2 });
I('nanite_swarm', { n: 'Nanite Swarm', r: 'R', g: 'virus', col: '#a77bff', d: 'At the end of your turn, deal 3 damage to ALL enemies.', lock: 5 });
I('skeleton_key', { n: 'Skeleton Key', r: 'U', g: 'lock', col: '#ffc800', d: 'The first card you play each turn matches any key.' });
I('logic_bomb', { n: 'Logic Bomb', r: 'U', g: 'burst', col: '#ff4d6d', d: 'Whenever you Breach, deal 6 damage to ALL enemies.' });
I('short_key', { n: 'Short Circuit', r: 'R', g: 'chain', col: '#2bc4ff', d: 'Ciphers are 1 symbol shorter.' });
I('quantum_core', { n: 'Quantum Core', r: 'X', g: 'ram', col: '#ff3ccf', d: '+1 RAM each turn. You can no longer heal at rest sites.', ram: 1 });
I('overclocked_cpu', { n: 'Overclocked CPU', r: 'X', g: 'chip', col: '#ff3ccf', d: '+1 RAM each turn. At the start of each battle, shuffle 2 Glitch into your draw pile.', ram: 1, bs: S => addCard(S, 'glitch', 'draw', 2) });
I('neural_accel', { n: 'Neural Accelerator', r: 'X', g: 'arrows', col: '#ff3ccf', d: 'Draw 1 more card each turn.' });
I('black_market', { n: 'Black Market Cipher', r: 'X', g: 'lock', col: '#ff3ccf', d: '+1 RAM each turn. Card rewards offer 1 fewer choice.', ram: 1 });
I('siphon_matrix', { n: 'Siphon Matrix', r: 'X', g: 'spiral', col: '#ff3ccf', d: '+1 RAM each turn. Start each battle with 2 Lag.', ram: 1, bs: S => { S.p.st.lag = (S.p.st.lag || 0) + 2; } });
function impUnlocked(id) { const d = IMP[id]; return !d.lock || SAVE.unlocks.tier >= d.lock; }

/* ----- Ascension ----- */
const ASC = [
  'Standard difficulty.',
  'Elite nodes appear more often.',
  'Normal enemies have 12% more HP.',
  'Elites have 20% more HP.',
  'Bosses have 15% more HP.',
  'Rest sites heal 20% instead of 30%.',
  'Start each run with a Glitch virus in your deck.',
  'Start with 10% less Max HP.',
  'Shop prices are 15% higher.',
  'All enemies deal 10% more damage.',
  'Card rewards offer 1 fewer choice, and the Mothercore starts at full power.'
];

/* ----- Unlock tiers (clearance) ----- */
const CLEAR_TIERS = [0, 60, 150, 280, 450, 650];
function tierUnlocks(t) {
  const cards = Object.keys(CARDS).filter(id => CARDS[id].lock === t).map(id => CARDS[id].n);
  const imps = Object.keys(IMP).filter(id => IMP[id].lock === t).map(id => IMP[id].n);
  return cards.concat(imps);
}

/* ----- Events ----- */
const EVENTS = [
  { id: 'terminal', t: 'Abandoned Terminal', g: 'chip', col: '#2bc4ff',
    txt: 'A maintenance terminal blinks in a dead corridor, still logged in. Somebody left in a hurry.',
    ch: [
      { l: 'Hack it', d: '<span class="rd">Lose 7 HP.</span> <span class="gr">Gain a random rare card.</span>', go: async X => { X.loseHp(7); const id = X.randCard('R'); X.addCard(id); return `You rip a program straight out of memory: <b>${CARDS[id].n}</b>.`; } },
      { l: 'Strip it for parts', d: '<span class="gr">Gain 35 credits.</span>', go: async X => { X.gold(35); return 'You pry out the memory sticks. They sell for a decent price.'; } },
      { l: 'Leave', d: 'Nothing happens.', go: async () => 'You leave it blinking.' }
    ] },
  { id: 'broker', t: 'The Data Broker', g: 'coin', col: '#ffc800',
    txt: '"Everything has a price, runner." A masked figure flickers in a cloud of floating price tags.',
    ch: [
      { l: 'Buy a deletion (50 ₵)', d: '<span class="gr">Remove a card from your deck.</span>', ok: X => X.run.gold >= 50 && X.removable().length > 0, go: async X => { const c = await X.pick(X.removable(), 'Remove a card'); if (!c) return null; X.gold(-50); X.removeCard(c); return `<b>${CARDS[c.id].n}</b> is deleted forever.`; } },
      { l: 'Buy a mystery implant (90 ₵)', d: '<span class="gr">Gain a random implant.</span>', ok: X => X.run.gold >= 90, go: async X => { X.gold(-90); const id = X.randImplant(); X.gainImplant(id); return `The broker slides you a chip: <b>${IMP[id].n}</b>.`; } },
      { l: 'Walk away', d: 'Nothing happens.', go: async () => '"Come back when you are serious."' }
    ] },
  { id: 'cache', t: 'Corrupted Cache', g: 'virus', col: '#39ff7a',
    txt: 'A data cache overflowing with credits, but the whole thing is crawling with something alive.',
    ch: [
      { l: 'Grab everything', d: '<span class="gr">Gain 110 credits.</span> <span class="rd">Add a Rootkit virus to your deck.</span>', go: async X => { X.gold(110); X.addCard('rootkit'); return 'You get the credits out, and something gets in.'; } },
      { l: 'Grab what is safe', d: '<span class="gr">Gain 30 credits.</span>', go: async X => { X.gold(30); return 'You skim the clean edges.'; } }
    ] },
  { id: 'backup', t: 'Backup Server', g: 'loop', col: '#39ff7a',
    txt: 'A forgotten backup server hums quietly. It can restore your runner... or optimize your code.',
    ch: [
      { l: 'Restore', d: '<span class="gr">Heal 35% of your Max HP.</span>', go: async X => { X.heal(Math.ceil(X.run.maxHp * .35)); return 'Your systems roll back to a healthier state.'; } },
      { l: 'Optimize', d: '<span class="gr">Upgrade 2 random cards.</span>', ok: X => X.upgradable().length > 0, go: async X => { const n = X.upgradeRandom(2); return `Optimized: ${n.map(id => '<b>' + CARDS[id].n + '</b>').join(' and ')}.`; } }
    ] },
  { id: 'daemon', t: 'Stray Daemon', g: 'ghost', col: '#a77bff',
    txt: 'A small, glitchy daemon follows you through the corridor. It seems curious. Or hungry.',
    ch: [
      { l: 'Try to befriend it', d: '50%: <span class="gr">gain an implant</span>. 50%: <span class="rd">it bites for 12 HP</span>.', go: async X => { if (X.chance(.5)) { const id = X.randImplant(); X.gainImplant(id); return `It purrs and leaves you a gift: <b>${IMP[id].n}</b>.`; } X.loseHp(12); return 'It bites. Hard.'; } },
      { l: 'Fight it', d: 'Fight an elite. <span class="gr">Elite rewards.</span>', go: async X => { await X.fight('elite'); return null; } },
      { l: 'Ignore it', d: 'Nothing happens.', go: async () => 'It loses interest.' }
    ] },
  { id: 'mirror', t: 'Mirror Node', g: 'fork', col: '#2bc4ff',
    txt: 'A node that copies anything you feed it. The copies look perfect.',
    ch: [
      { l: 'Copy a card', d: '<span class="gr">Duplicate a card in your deck.</span>', go: async X => { const c = await X.pick(X.deck().filter(c => CARDS[c.id].t !== 'V'), 'Duplicate a card'); if (!c) return null; X.addCard(c.id, c.up, c.k); return `You now have another <b>${CARDS[c.id].n}${c.up ? '+' : ''}</b>.`; } },
      { l: 'Leave', d: 'Nothing happens.', go: async () => 'Your reflection waves goodbye.' }
    ] },
  { id: 'trap', t: 'Black ICE Trap', g: 'lock', col: '#ff4d6d',
    txt: 'A vault door wrapped in a tripwire of hostile code. Valuables glitter behind it.',
    ch: [
      { l: 'Disarm carefully', d: '60%: <span class="gr">gain 75 credits</span>. 40%: <span class="rd">lose 10 HP</span>.', go: async X => { if (X.chance(.6)) { X.gold(75); return 'Click. The vault opens.'; } X.loseHp(10); return 'The trap fires. You flee empty-handed.'; } },
      { l: 'Smash through', d: '<span class="rd">Lose 6 HP.</span> <span class="gr">Choose 1 of 3 cards.</span>', go: async X => { X.loseHp(6); await X.cardReward(); return 'You force your way in.'; } },
      { l: 'Back off', d: 'Nothing happens.', go: async () => 'Not worth it.' }
    ] },
  { id: 'archive', t: 'Forgotten Archive', g: 'card', col: '#ffc800',
    txt: 'Rows of old program libraries. Most are corrupted, but a few are still runnable.',
    ch: [
      { l: 'Search the stacks', d: '<span class="gr">Choose 1 of 3 uncommon or rare cards.</span>', go: async X => { await X.cardReward({ minR: 'U' }); return 'You pocket a working program.'; } },
      { l: 'Read the patch logs', d: '<span class="gr">Upgrade a card of your choice.</span>', ok: X => X.upgradable().length > 0, go: async X => { const c = await X.pick(X.upgradable(), 'Upgrade a card'); if (!c) return null; X.upgradeCard(c); return `<b>${CARDS[c.id].n}+</b> is ready.`; } }
    ] },
  { id: 'altar', t: 'Voltage Altar', g: 'bolt', col: '#ff3ccf',
    txt: 'A shrine of humming capacitors. Runners leave pieces of themselves here for power.',
    ch: [
      { l: 'Offer your chassis', d: '<span class="rd">Lose 8 Max HP.</span> <span class="gr">Gain a random rare implant.</span>', ok: X => X.run.maxHp > 20, go: async X => { X.maxHp(-8); const id = X.randImplant('R'); X.gainImplant(id); return `The altar sparks and grants <b>${IMP[id].n}</b>.`; } },
      { l: 'Draw a little current', d: '<span class="gr">Gain 6 Max HP.</span> <span class="rd">Add a Worm virus to your deck.</span>', go: async X => { X.maxHp(6); X.addCard('worm'); return 'You feel stronger, and slightly itchy.'; } },
      { l: 'Leave', d: 'Nothing happens.', go: async () => 'The hum fades behind you.' }
    ] },
  { id: 'coinflip', t: 'Coinflip Protocol', g: 'dice', col: '#ffc800',
    txt: 'A gambling bot spins a holographic coin. "Double or nothing. Every time."',
    ch: [
      { l: 'Bet 30 ₵', d: '50%: <span class="gr">win 60</span>. 50%: <span class="rd">lose 30</span>.', ok: X => X.run.gold >= 30, go: async X => { if (X.chance(.5)) { X.gold(30); return 'Heads! You win.'; } X.gold(-30); return 'Tails. The bot laughs in binary.'; } },
      { l: 'Bet 80 ₵', d: '45%: <span class="gr">win 160</span>. 55%: <span class="rd">lose 80</span>.', ok: X => X.run.gold >= 80, go: async X => { if (X.chance(.45)) { X.gold(80); return 'Jackpot!'; } X.gold(-80); return 'The coin lands on its edge. Somehow you lose.'; } },
      { l: 'Walk away', d: 'Nothing happens.', go: async () => '"Coward," it beeps.' }
    ] },
  { id: 'merchant', t: 'Wandering Trader AI', g: 'shop', col: '#2bc4ff',
    txt: 'A trader program offers a swap. It has a taste for implants.',
    ch: [
      { l: 'Trade an implant', d: '<span class="rd">Lose a random implant.</span> <span class="gr">Gain a random rare implant.</span>', ok: X => X.run.implants.some(i => IMP[i.id].r !== 'S'), go: async X => { const lost = X.loseRandomImplant(); const id = X.randImplant('R'); X.gainImplant(id); return `You hand over <b>${IMP[lost].n}</b> and get <b>${IMP[id].n}</b>.`; } },
      { l: 'Buy a program (45 ₵)', d: '<span class="gr">Choose 1 of 3 cards.</span>', ok: X => X.run.gold >= 45, go: async X => { X.gold(-45); await X.cardReward(); return 'Pleasure doing business.'; } },
      { l: 'Decline', d: 'Nothing happens.', go: async () => 'It drifts away.' }
    ] },
  { id: 'purge', t: 'Purge Chamber', g: 'flame', col: '#ff4d6d',
    txt: 'A sterilization chamber burns away unwanted code. It burns a bit of you, too.',
    ch: [
      { l: 'Step inside', d: '<span class="rd">Lose 5 HP.</span> <span class="gr">Remove a card from your deck.</span>', ok: X => X.removable().length > 0, go: async X => { const c = await X.pick(X.removable(), 'Remove a card'); if (!c) return null; X.loseHp(5); X.removeCard(c); return `<b>${CARDS[c.id].n}</b> is burned away.`; } },
      { l: 'Purge all viruses', d: '<span class="rd">Lose 3 HP per virus.</span> <span class="gr">Remove every virus.</span>', ok: X => X.deck().some(c => CARDS[c.id].t === 'V'), go: async X => { const v = X.deck().filter(c => CARDS[c.id].t === 'V'); X.loseHp(3 * v.length); v.forEach(c => X.removeCard(c)); return `${v.length} virus${v.length > 1 ? 'es' : ''} burned out.`; } },
      { l: 'Leave', d: 'Nothing happens.', go: async () => 'Too hot.' }
    ] },
  { id: 'ghost', t: 'Signal Ghost', g: 'ghost', col: '#a77bff',
    txt: 'A voice in the static, looping the same words: "...the strongest code is the code you remove..."',
    ch: [
      { l: 'Listen closely', d: '<span class="gr">Transform a card into a random card of your runner.</span>', ok: X => X.removable().length > 0, go: async X => { const c = await X.pick(X.removable(), 'Transform a card'); if (!c) return null; const id = X.transformCard(c); return `<b>${CARDS[c.id].n}</b> becomes <b>${CARDS[id].n}</b>.`; } },
      { l: 'Record the signal', d: '<span class="gr">Gain 1 Max HP... and 25 credits.</span>', go: async X => { X.maxHp(1); X.gold(25); return 'The recording sells to a collector.'; } }
    ] },
  { id: 'firmware', t: 'Firmware Update', g: 'gear', col: '#39ff7a',
    txt: 'A mandatory firmware update is available. Results may vary.',
    ch: [
      { l: 'Install now', d: '<span class="gr">Upgrade every Strike and Shield.</span> <span class="rd">Add 2 Bloatware.</span>', ok: X => X.deck().some(c => (c.id === 'strike' || c.id === 'shield') && !c.up), go: async X => { let n = 0; for (const c of X.deck()) if ((c.id === 'strike' || c.id === 'shield') && !c.up) { c.up = 1; n++; } X.addCard('bloatware'); X.addCard('bloatware'); return `${n} cards upgraded. The update also installed some... extras.`; } },
      { l: 'Remind me later', d: '<span class="gr">Heal 8 HP.</span>', go: async X => { X.heal(8); return 'You snooze the update and take a breather.'; } }
    ] },
  { id: 'honeypot', t: 'Suspicious Vault', g: 'eye', col: '#ff4d6d',
    txt: 'An unguarded vault full of credits. It looks way too easy.',
    ch: [
      { l: 'Take the credits', d: '<span class="gr">Gain 90 credits.</span> <span class="rd">Start your next battle with 2 Corrupt and 1 Lag.</span>', go: async X => { X.gold(90); X.run.flags.ambush = 1; return 'Alarms whisper somewhere ahead. They know you are coming.'; } },
      { l: 'Set your own trap', d: '<span class="gr">Your next battle starts with 2 Corrupt on ALL enemies.</span>', go: async X => { X.run.flags.trap = 1; return 'You rewire the honeypot to point the other way.'; } }
    ] },
  { id: 'courier', t: 'Crashed Courier', g: 'chest', col: '#ffc800',
    txt: 'A delivery drone lies smoking in the corridor, its cargo bay half open.',
    ch: [
      { l: 'Open the cargo bay', d: '50%: <span class="gr">choose 1 of 3 cards and gain 20 credits</span>. 50%: <span class="rd">a Worm gets in</span>, <span class="gr">gain 50 credits</span>.', go: async X => { if (X.chance(.5)) { X.gold(20); await X.cardReward(); return 'Clean cargo.'; } X.addCard('worm'); X.gold(50); return 'Credits... and a Worm.'; } },
      { l: 'Salvage the drone', d: '<span class="gr">Gain 5 Max HP.</span>', go: async X => { X.maxHp(5); return 'You bolt its armor plating onto your chassis.'; } }
    ] }
];
