'use strict';
/* Circuit Siege: boards, towers, viruses, patches and firmware. Plain data, shared by the game and by Node tests. */
const GW = 18, GH = 11;

/* Boards. A track is a network of segments: `next` is another segment, a relay id, or 'core'.
   Relays: out[0] is the starting route. loop:true relays send viruses back round for a few seconds, then recharge. */
const MAPS = [
  { name: 'First Boot', skin: 'green', diff: 1, desc: 'One track, plenty of room. Learn how towers link up.',
    entries: ['A'], relays: {},
    segs: { A: { p: [[-1, 2], [4, 2], [4, 8], [9, 8], [9, 3], [14, 3], [14, 8], [16, 8]], next: 'core' } } },
  { name: 'The Switch', tough: 1, skin: 'blue', diff: 1, desc: 'Your first relay. Tap it to send viruses down the other track.',
    entries: ['A'], relays: { r1: { at: [4, 5], out: ['B', 'C'] } },
    segs: { A: { p: [[-1, 5], [4, 5]], next: 'r1' }, B: { p: [[4, 5], [4, 1], [12, 1], [12, 5]], next: 'D' }, C: { p: [[4, 5], [4, 9], [12, 9], [12, 5]], next: 'D' }, D: { p: [[12, 5], [16, 5]], next: 'core' } } },
  { name: 'Loopback', tough: 1.3, skin: 'purple', diff: 2, desc: 'A loop relay throws viruses back to the start of the ring.',
    entries: ['A'], relays: { r1: { at: [13, 5], out: ['C', 'L'], loop: true } },
    segs: { A: { p: [[-1, 2], [4, 2]], next: 'B' }, B: { p: [[4, 2], [13, 2], [13, 5]], next: 'r1' }, L: { p: [[13, 5], [4, 5], [4, 2]], next: 'B' }, C: { p: [[13, 5], [13, 7], [2, 7], [2, 9], [16, 9]], next: 'core' } } },
  { name: 'Twin Inputs', skin: 'green', diff: 2, desc: 'Two entrances meet, then one relay decides everything.',
    entries: ['A', 'B'], relays: { r1: { at: [11, 5], out: ['D', 'E'] } },
    segs: { A: { p: [[-1, 1], [6, 1], [6, 5]], next: 'C' }, B: { p: [[-1, 9], [6, 9], [6, 5]], next: 'C' }, C: { p: [[6, 5], [11, 5]], next: 'r1' }, D: { p: [[11, 5], [11, 1], [15, 1], [15, 5]], next: 'F' }, E: { p: [[11, 5], [11, 9], [15, 9], [15, 5]], next: 'F' }, F: { p: [[15, 5], [16, 5]], next: 'core' } } },
  { name: 'Spiral Die', tough: 1.45, skin: 'red', diff: 2, desc: 'A long spiral to a buried core, with a loop back to the outer ring.',
    entries: ['Z'], relays: { r1: { at: [2, 9], out: ['B', 'L'], loop: true } },
    segs: { Z: { p: [[-1, 1], [0, 1]], next: 'A' }, A: { p: [[0, 1], [16, 1], [16, 9], [2, 9]], next: 'r1' }, L: { p: [[2, 9], [0, 9], [0, 1]], next: 'A' }, B: { p: [[2, 9], [2, 4], [12, 4], [12, 6], [7, 6]], next: 'core' } } },
  { name: 'Fork Bomb', tough: .88, skin: 'black', diff: 3, desc: 'Attacked from both edges. Use the relays to stack both waves on one side.',
    entries: ['A', 'B'], relays: { r1: { at: [4, 2], out: ['A1', 'A2'] }, r2: { at: [14, 8], out: ['B1', 'B2'] } },
    segs: { A: { p: [[-1, 2], [4, 2]], next: 'r1' }, A1: { p: [[4, 2], [4, 8], [9, 8], [9, 5]], next: 'core' }, A2: { p: [[4, 2], [9, 2], [9, 5]], next: 'core' }, B: { p: [[18, 8], [14, 8]], next: 'r2' }, B1: { p: [[14, 8], [14, 2], [9, 2], [9, 5]], next: 'core' }, B2: { p: [[14, 8], [9, 8], [9, 5]], next: 'core' } } },
  { name: 'Crossbar', tough: 1.5, skin: 'blue', diff: 3, desc: 'The track crosses itself. Build in the middle and hit it three times.',
    entries: ['A'], relays: { r1: { at: [13, 9], out: ['C', 'L'], loop: true } },
    segs: { A: { p: [[-1, 5], [13, 5]], next: 'B' }, B: { p: [[13, 5], [15, 5], [15, 1], [5, 1], [5, 9], [13, 9]], next: 'r1' }, L: { p: [[13, 9], [13, 5]], next: 'B' }, C: { p: [[13, 9], [16, 9]], next: 'core' } } },
  { name: 'Bus Exchange', tough: 1.05, skin: 'white', diff: 4, desc: 'Two inputs, two relays. Keep them apart or crush them together.',
    entries: ['A', 'B'], relays: { r1: { at: [5, 2], out: ['A1', 'A2'] }, r2: { at: [5, 8], out: ['B1', 'B2'] } },
    segs: { A: { p: [[-1, 2], [5, 2]], next: 'r1' }, B: { p: [[-1, 8], [5, 8]], next: 'r2' }, A1: { p: [[5, 2], [13, 2], [13, 5]], next: 'F' }, A2: { p: [[5, 2], [5, 5]], next: 'M' }, B1: { p: [[5, 8], [13, 8], [13, 5]], next: 'F' }, B2: { p: [[5, 8], [5, 5]], next: 'M' }, M: { p: [[5, 5], [13, 5]], next: 'F' }, F: { p: [[13, 5], [16, 5]], next: 'core' } } },
  { name: 'Short Trace', tough: 1.1, skin: 'red', diff: 4, desc: 'Barely any track. Survive by timing the loop.',
    entries: ['Z'], relays: { r1: { at: [12, 2], out: ['B', 'L'], loop: true } },
    segs: { Z: { p: [[-1, 5], [2, 5]], next: 'A' }, A: { p: [[2, 5], [6, 5], [6, 2], [12, 2]], next: 'r1' }, L: { p: [[12, 2], [12, 0], [2, 0], [2, 5]], next: 'A' }, B: { p: [[12, 2], [12, 8], [16, 8]], next: 'core' } } },
  { name: 'Mainframe', tough: .92, skin: 'black', diff: 5, desc: 'Two inputs, three relays, no mercy.',
    entries: ['A', 'B'], relays: { r1: { at: [4, 1], out: ['A1', 'A2'] }, r2: { at: [9, 9], out: ['B2', 'B1'] }, r3: { at: [13, 5], out: ['D', 'L'], loop: true } },
    segs: { A: { p: [[-1, 1], [4, 1]], next: 'r1' }, A1: { p: [[4, 1], [4, 5], [9, 5]], next: 'C' }, A2: { p: [[4, 1], [9, 1]], next: 'T' }, T: { p: [[9, 1], [9, 5]], next: 'C' }, B: { p: [[-1, 9], [9, 9]], next: 'r2' }, B1: { p: [[9, 9], [9, 5]], next: 'C' }, B2: { p: [[9, 9], [13, 9], [13, 5]], next: 'r3' }, C: { p: [[9, 5], [13, 5]], next: 'r3' }, L: { p: [[13, 5], [13, 1], [9, 1]], next: 'T' }, D: { p: [[13, 5], [16, 5]], next: 'core' } } }
];
const WAVES = 20;

/* Towers. `link` is what a tower gives to the four towers touching it. */
const TORDER = ['pulse', 'burn', 'cryo', 'arc', 'mortar', 'prism', 'rail', 'miner'];
const TOWERS = {
  pulse: { name: 'Pulse LED', color: '#38bdf8', cost: 50, desc: 'Cheap, quick single shots. Bounces off Trojan armor.', link: 'Neighbours fire 15% faster',
    lv: [{ dmg: 9, rate: 2.8, range: 2.6 }, { dmg: 15, rate: 3.1, range: 2.8, cost: 45 }, { dmg: 24, rate: 3.5, range: 3.0, cost: 85 }],
    spec: [{ name: 'Strobe', desc: 'Fires in a blur. Eats swarms.', cost: 170, dmg: 22, rate: 10, range: 3.1 }, { name: 'Laser Diode', desc: 'Heavy bolts that ignore armor and hit shields for double.', cost: 170, dmg: 105, rate: 2.2, range: 3.8, pierce: 1 }] },
  burn: { name: 'Heater', color: '#fb7a3c', cost: 80, desc: 'Burns everything close by, straight through shields. Reveals stealth.', link: 'Neighbours set targets on fire',
    lv: [{ dps: 10, range: 1.7 }, { dps: 18, range: 1.9, cost: 65 }, { dps: 30, range: 2.1, cost: 110 }],
    spec: [{ name: 'Meltdown', desc: 'Triple heat.', cost: 230, dps: 95, range: 2.2 }, { name: 'Wildfire', desc: 'Wide reach. Burning viruses spread it when they die.', cost: 230, dps: 50, range: 2.9, spread: 1 }] },
  cryo: { name: 'Cooling Fan', color: '#7dd3fc', cost: 80, desc: 'Slows everything in range. Reveals stealth.', link: 'Neighbours chill their targets',
    lv: [{ slow: .30, range: 1.9, dps: 2 }, { slow: .40, range: 2.1, dps: 4, cost: 60 }, { slow: .48, range: 2.3, dps: 7, cost: 100 }],
    spec: [{ name: 'Deep Freeze', desc: 'Freezes everything in range solid every 4 seconds.', cost: 220, slow: .5, range: 2.5, dps: 9, freeze: 1.1 }, { name: 'Brittle Field', desc: 'Chilled viruses take 35% more damage from everything.', cost: 220, slow: .58, range: 2.5, dps: 9, brittle: .35 }] },
  arc: { name: 'Tesla Coil', color: '#a78bfa', cost: 95, desc: 'Lightning jumps between viruses. Double damage to shields.', link: 'Neighbours\' hits arc to one more virus',
    lv: [{ dmg: 17, rate: .95, range: 2.4, chain: 3 }, { dmg: 28, rate: 1.05, range: 2.6, chain: 4, cost: 75 }, { dmg: 44, rate: 1.15, range: 2.8, chain: 5, cost: 120 }],
    spec: [{ name: 'Storm Grid', desc: 'Jumps through 12 viruses with no falloff.', cost: 240, dmg: 50, rate: 1.4, range: 3.0, chain: 12, keep: 1 }, { name: 'Thunderclap', desc: 'Huge bolts that stun.', cost: 240, dmg: 125, rate: .9, range: 3.0, chain: 5, stun: .5 }] },
  mortar: { name: 'Capacitor', color: '#facc15', cost: 110, desc: 'Lobs exploding shells a long way. Cannot hit close targets.', link: 'Neighbours\' hits splash',
    lv: [{ dmg: 34, rate: .6, range: 4.4, min: 1.2, splash: .95 }, { dmg: 58, rate: .65, range: 4.7, min: 1.2, splash: 1.05, cost: 80 }, { dmg: 95, rate: .7, range: 5.0, min: 1.2, splash: 1.15, cost: 130 }],
    spec: [{ name: 'Cluster Bank', desc: 'Four shells at a time.', cost: 260, dmg: 68, rate: .75, range: 5.0, min: 1.2, splash: .95, shells: 4 }, { name: 'Big Discharge', desc: 'One enormous blast that knocks viruses back.', cost: 260, dmg: 330, rate: .38, range: 5.6, min: 1.2, splash: 1.8, knock: 1.1 }] },
  prism: { name: 'Prism', color: '#f472b6', cost: 130, desc: 'A beam that gets stronger the longer it holds one target.', link: 'Neighbours deal 18% more damage',
    lv: [{ dps: 24, range: 3.0, ramp: 2, time: 3 }, { dps: 40, range: 3.2, ramp: 2.5, time: 3, cost: 95 }, { dps: 64, range: 3.4, ramp: 3, time: 3, cost: 150 }],
    spec: [{ name: 'Focus Lens', desc: 'Ramps to 7 times damage. Melts bosses.', cost: 300, dps: 95, range: 4.2, ramp: 6, time: 4 }, { name: 'Splitter', desc: 'Three beams at once.', cost: 300, dps: 85, range: 3.7, ramp: 1.5, time: 2, beams: 3 }] },
  rail: { name: 'Railgun', color: '#4ade80', cost: 160, desc: 'Slow, brutal shots that go through everything in a line.', link: 'Neighbours reach 0.6 further',
    lv: [{ dmg: 120, rate: .36, range: 5.6 }, { dmg: 205, rate: .4, range: 6.0, cost: 130 }, { dmg: 330, rate: .44, range: 6.5, cost: 200 }],
    spec: [{ name: 'Lance', desc: 'One colossal shot across the whole board.', cost: 380, dmg: 1250, rate: .28, range: 12 }, { name: 'Twin Rail', desc: 'Two barrels, much faster.', cost: 380, dmg: 380, rate: 1, range: 6.5 }] },
  miner: { name: 'Coin Miner', color: '#fbbf24', cost: 120, desc: 'Does not attack. Pays credits after every wave.', link: 'Neighbours\' kills pay +2 credits',
    lv: [{ pay: 28 }, { pay: 46, cost: 90 }, { pay: 70, cost: 130 }],
    spec: [{ name: 'Mining Rig', desc: 'A flat fortune every wave.', cost: 260, pay: 150 }, { name: 'Interest Chip', desc: '60 credits, plus 8% of what you have saved (up to 250).', cost: 260, pay: 60, interest: .08 }] }
};
const LINKS = { pulse: 'rate', burn: 'burn', cryo: 'chill', arc: 'chain', mortar: 'splash', prism: 'dmg', rail: 'range', miner: 'pay' };
const TARGETS = ['first', 'last', 'strong', 'close'];

const FOES = {
  worm: { name: 'Worm', hp: 34, speed: 1.0, pay: 5, bite: 1, size: .30, color: '#7ee787', cost: 1, from: 1, gap: .75, desc: 'Slow crawler. Comes in lines.' },
  packet: { name: 'Packet', hp: 20, speed: 2.0, pay: 4, bite: 1, size: .26, color: '#ffe45e', cost: .85, from: 2, gap: .45, desc: 'Fragile, twice as fast.' },
  trojan: { name: 'Trojan', hp: 125, speed: .66, pay: 12, bite: 2, size: .42, color: '#ff9f5a', cost: 3.1, from: 4, gap: 1.4, armor: 1, desc: 'Armored. Pulse shots barely scratch it.' },
  swarm: { name: 'Swarm', hp: 11, speed: 1.5, pay: 1, bite: 1, size: .18, color: '#ff7ad9', cost: .32, from: 5, gap: .17, desc: 'Tiny, in huge numbers.' },
  stealth: { name: 'Stealth', hp: 52, speed: 1.15, pay: 8, bite: 1, size: .30, color: '#c9d6ea', cost: 2, from: 7, gap: .9, stealth: 1, desc: 'Towers can only see it near a Heater or a Cooling Fan.' },
  split: { name: 'Splitter', hp: 80, speed: .85, pay: 6, bite: 1, size: .38, color: '#c792ff', cost: 2.8, from: 8, gap: 1.1, split: 3, desc: 'Breaks into three when deleted.' },
  shield: { name: 'Shielded', hp: 60, shield: 70, speed: .9, pay: 10, bite: 1, size: .34, color: '#6fd3ff', cost: 3, from: 11, gap: 1.0, desc: 'Regrowing shield. Tesla breaks it, heat ignores it.' },
  healer: { name: 'Healer', hp: 80, speed: .85, pay: 10, bite: 1, size: .34, color: '#5ff2c0', cost: 3.2, from: 13, gap: 1.6, heal: 1, desc: 'Repairs the viruses around it.' },
  shard: { name: 'Shard', hp: 20, speed: 1.4, pay: 1, bite: 1, size: .20, color: '#c792ff', cost: .4, gap: .2, desc: 'A piece of a Splitter.' },
  boss1: { name: 'KERNEL PANIC', hp: 1750, speed: .42, pay: 180, bite: 8, size: .80, color: '#ff5a6a', boss: 'emp', desc: 'Shuts down nearby towers with EMP blasts.' },
  boss2: { name: 'ROOTKIT', hp: 4400, shield: 900, speed: .38, pay: 300, bite: 10, size: .88, color: '#ff62c8', boss: 'spawn', desc: 'Shielded, and never stops hatching worms.' },
  boss3: { name: 'ZERO-DAY', hp: 5200, shield: 700, speed: .42, pay: 420, bite: 12, size: .92, color: '#ffd24a', boss: 'all', desc: 'EMPs, hatches and charges.' }
};

/* Patches: pick one of three after waves 4, 8, 12 and 16. */
const PATCHES = [
  { id: 'volt', n: 'Overvolted', d: 'All towers deal 15% more damage.' },
  { id: 'reach', n: 'Longer Wires', d: 'All towers reach 0.4 further.' },
  { id: 'strong', n: 'Thick Links', d: 'Link effects are 60% stronger.' },
  { id: 'loop', n: 'Fast Relays', d: 'Relays recharge twice as fast.' },
  { id: 'cool', n: 'Better Paste', d: 'Overclocked towers never shut down to cool off.' },
  { id: 'crit', n: 'Lucky Bits', d: 'Hits have a 12% chance to do triple damage.' },
  { id: 'cash', n: 'Bug Bounty', d: 'Kills pay 25% more credits.' },
  { id: 'hot', n: 'Dry Solder', d: 'All burning does 50% more damage.' },
  { id: 'cold', n: 'Ice Bath', d: 'Slowed viruses also take 15% more damage.' },
  { id: 'fix', n: 'Hot Fix', d: 'Repair 6 core health now, and 1 more after every wave.' },
  { id: 'surge', n: 'Big Battery', d: 'Surge charges 60% faster and hits twice as hard.' },
  { id: 'boss', n: 'Root Access', d: 'Double damage to bosses.' },
  { id: 'grant', n: 'Grant Money', d: '300 credits right now.' }
];

/* Firmware: permanent upgrades bought with stars. */
const TECH = [
  { id: 'seed', name: 'Seed Money', desc: '+40 starting credits per rank', costs: [1, 2, 3] },
  { id: 'core', name: 'Hard Shell', desc: '+3 core health per rank', costs: [1, 3] },
  { id: 'dmg', name: 'Tuned Coils', desc: '+5% tower damage per rank', costs: [2, 3, 4] },
  { id: 'clock', name: 'Overclock+', desc: 'Overclock lasts 2 seconds longer', costs: [2] },
  { id: 'relay', name: 'Relay Oil', desc: 'Relays recharge 30% faster', costs: [2] },
  { id: 'cheap', name: 'Bulk Order', desc: 'Upgrades cost 6% less per rank', costs: [2, 4] },
  { id: 'surge', name: 'Primed Surge', desc: 'Start every board with Surge ready', costs: [3] },
  { id: 'patch', name: 'Fourth Option', desc: 'Choose from 4 patches, not 3', costs: [4] },
  { id: 'spec', name: 'Specialist', desc: 'Final upgrades cost 20% less', costs: [5] }
];
if (typeof module !== 'undefined') module.exports = { GW, GH, MAPS, WAVES, TORDER, TOWERS, LINKS, TARGETS, FOES, PATCHES, TECH };
