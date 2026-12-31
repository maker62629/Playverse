'use strict';
// Blockhaven core: shared by the page and the background worker (no DOM in here).
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
function smoothstep(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function mulberry32(a) {
  return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function hash3(x, y, z, s) {
  let h = (s | 0) ^ Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

const GRAD3 = new Float32Array([1,1,0,-1,1,0,1,-1,0,-1,-1,0,1,0,1,-1,0,1,1,0,-1,-1,0,-1,0,1,1,0,-1,1,0,1,-1,0,-1,-1]);
const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6, F3 = 1 / 3, G3 = 1 / 6;
class Noise {
  constructor(seed) {
    const r = mulberry32(seed >>> 0), p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0, t = p[i]; p[i] = p[j]; p[j] = t; }
    this.perm = new Uint8Array(512); this.pm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) { this.perm[i] = p[i & 255]; this.pm[i] = this.perm[i] % 12; }
  }
  n2(xin, yin) {
    const perm = this.perm, pm = this.pm;
    const s = (xin + yin) * F2, i = Math.floor(xin + s), j = Math.floor(yin + s);
    const t = (i + j) * G2, x0 = xin - (i - t), y0 = yin - (j - t);
    let i1, j1; if (x0 > y0) { i1 = 1; j1 = 0; } else { i1 = 0; j1 = 1; }
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
    const ii = i & 255, jj = j & 255; let n = 0;
    let t0 = 0.5 - x0 * x0 - y0 * y0; if (t0 > 0) { const g = pm[ii + perm[jj]] * 3; t0 *= t0; n += t0 * t0 * (GRAD3[g] * x0 + GRAD3[g + 1] * y0); }
    let t1 = 0.5 - x1 * x1 - y1 * y1; if (t1 > 0) { const g = pm[ii + i1 + perm[jj + j1]] * 3; t1 *= t1; n += t1 * t1 * (GRAD3[g] * x1 + GRAD3[g + 1] * y1); }
    let t2 = 0.5 - x2 * x2 - y2 * y2; if (t2 > 0) { const g = pm[ii + 1 + perm[jj + 1]] * 3; t2 *= t2; n += t2 * t2 * (GRAD3[g] * x2 + GRAD3[g + 1] * y2); }
    return 70 * n;
  }
  n3(xin, yin, zin) {
    const perm = this.perm, pm = this.pm;
    const s = (xin + yin + zin) * F3, i = Math.floor(xin + s), j = Math.floor(yin + s), k = Math.floor(zin + s);
    const t = (i + j + k) * G3, x0 = xin - (i - t), y0 = yin - (j - t), z0 = zin - (k - t);
    let i1, j1, k1, i2, j2, k2;
    if (x0 >= y0) {
      if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
      else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; }
      else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; }
    } else {
      if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; }
      else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; }
      else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
    }
    const x1 = x0 - i1 + G3, y1 = y0 - j1 + G3, z1 = z0 - k1 + G3;
    const x2 = x0 - i2 + 2 * G3, y2 = y0 - j2 + 2 * G3, z2 = z0 - k2 + 2 * G3;
    const x3 = x0 - 1 + 3 * G3, y3 = y0 - 1 + 3 * G3, z3 = z0 - 1 + 3 * G3;
    const ii = i & 255, jj = j & 255, kk = k & 255; let n = 0;
    let t0 = 0.6 - x0 * x0 - y0 * y0 - z0 * z0; if (t0 > 0) { const g = pm[ii + perm[jj + perm[kk]]] * 3; t0 *= t0; n += t0 * t0 * (GRAD3[g] * x0 + GRAD3[g + 1] * y0 + GRAD3[g + 2] * z0); }
    let t1 = 0.6 - x1 * x1 - y1 * y1 - z1 * z1; if (t1 > 0) { const g = pm[ii + i1 + perm[jj + j1 + perm[kk + k1]]] * 3; t1 *= t1; n += t1 * t1 * (GRAD3[g] * x1 + GRAD3[g + 1] * y1 + GRAD3[g + 2] * z1); }
    let t2 = 0.6 - x2 * x2 - y2 * y2 - z2 * z2; if (t2 > 0) { const g = pm[ii + i2 + perm[jj + j2 + perm[kk + k2]]] * 3; t2 *= t2; n += t2 * t2 * (GRAD3[g] * x2 + GRAD3[g + 1] * y2 + GRAD3[g + 2] * z2); }
    let t3 = 0.6 - x3 * x3 - y3 * y3 - z3 * z3; if (t3 > 0) { const g = pm[ii + 1 + perm[jj + 1 + perm[kk + 1]]] * 3; t3 *= t3; n += t3 * t3 * (GRAD3[g] * x3 + GRAD3[g + 1] * y3 + GRAD3[g + 2] * z3); }
    return 32 * n;
  }
  fbm2(x, y, oct, gain = 0.5) {
    let a = 1, f = 1, s = 0, n = 0;
    for (let o = 0; o < oct; o++) { s += a * this.n2(x * f, y * f); n += a; a *= gain; f *= 2; }
    return s / n;
  }
}

const CS = 16, CH = 128, SEA = 40, SECTIONS = CH / 16;
const ckey = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);
const mkey = (x, y, z) => x + ',' + y + ',' + z;

// ---------------- tiles (index = texture layer; painted in art.js) ----------------
const TILES = ('grass_top dirt grass_side stone cobble sand gravel log_side log_top birch_side birch_top planks leaves birch_leaves water glass ' +
  'coal_ore iron_ore gold_ore diamond_ore bedrock craft_top craft_side craft_front furnace_side furnace_top furnace_front furnace_lit chest_side chest_front chest_top ' +
  'snow snow_side ice cactus_side cactus_top torch tallgrass flower_red flower_yellow sapling wool stone_brick sandstone_top sandstone_side iron_block gold_block diamond_block ' +
  'pine_side pine_top pine_leaves amber_leaves blossom_leaves lava glowshroom crystal hearth_side hearth_top hearth_dead beacon_side beacon_top beacon_lit lantern ladder ' +
  'door_top door_bottom farmland wheat0 wheat1 wheat2 wheat3 berry_bush berry_bare bed_top bed_side ember_ore darkstone mossy clay bricks ' +
  'wool_red wool_yellow wool_blue wool_green wool_purple wool_black wool_orange wool_pink nest flower_blue deadbush spikes watch_side watch_top reeds').split(' ');
const T = {}; TILES.forEach((n, i) => { T[n] = i; });

// ---------------- block ids (0-37 match old saves; never renumber) ----------------
const AIR = 0, GRASS = 1, DIRT = 2, STONE = 3, COBBLE = 4, SAND = 5, GRAVEL = 6, LOG = 7, PLANKS = 8, LEAVES = 9, WATER = 10, GLASS = 11,
  COAL_ORE = 12, IRON_ORE = 13, GOLD_ORE = 14, DIAMOND_ORE = 15, BEDROCK = 16, CRAFTING = 17, FURNACE = 18, CHEST = 19, SNOW_GRASS = 20,
  SNOW = 21, ICE = 22, CACTUS = 23, TORCH = 24, TALLGRASS = 25, FLOWER_RED = 26, FLOWER_YELLOW = 27, SAPLING = 28, WOOL = 29,
  STONE_BRICK = 30, SANDSTONE = 31, IRON_BLOCK = 32, GOLD_BLOCK = 33, DIAMOND_BLOCK = 34, BIRCH_LOG = 35, FURNACE_LIT = 36, BIRCH_LEAVES = 37,
  PINE_LOG = 40, PINE_LEAVES = 41, AMBER_LEAVES = 42, BLOSSOM_LEAVES = 43, LAVA = 44, GLOWSHROOM = 45, CRYSTAL = 46, HEARTH = 47, HEARTH_DEAD = 48,
  BEACON = 49, BEACON_LIT = 50, LANTERN = 51, LADDER = 52, DOOR = 53, FENCE = 54, PLANK_SLAB = 55, STONE_SLAB = 56, BRICK_SLAB = 57,
  PLANK_STAIRS = 58, STONE_STAIRS = 59, BRICK_STAIRS = 60, FARMLAND = 61, WHEAT0 = 62, WHEAT1 = 63, WHEAT2 = 64, WHEAT3 = 65, BERRY_BUSH = 66,
  BERRY_BARE = 67, BED = 68, EMBER_ORE = 69, DARKSTONE = 70, MOSSY = 71, CLAY = 72, BRICKS = 73, WOOL_RED = 74, WOOL_YELLOW = 75, WOOL_BLUE = 76,
  WOOL_GREEN = 77, WOOL_PURPLE = 78, WOOL_BLACK = 79, WOOL_ORANGE = 80, WOOL_PINK = 81, NEST = 82, FLOWER_BLUE = 83, DEADBUSH = 84, SPIKES = 85,
  WATCHLIGHT = 86, REEDS = 87;
const STICK = 256, COAL = 257, IRON_INGOT = 258, GOLD_INGOT = 259, DIAMOND = 260, APPLE = 261, RAW_PORK = 262, COOKED_PORK = 263,
  RAW_MUTTON = 264, COOKED_MUTTON = 265, ROTTEN_FLESH = 266, STRING = 267;
const toolId = (m, t) => 270 + m * 4 + t; // m: 0 wood..3 diamond, t: 0 pick,1 axe,2 shovel,3 sword
const SEEDS = 300, WHEAT = 301, BREAD = 302, BERRIES = 303, EMBER = 304, BOW = 305, ARROW = 306, GOLDEN_APPLE = 307, EMBERBLADE = 308,
  LEATHER = 309, VEST_LEATHER = 310, VEST_IRON = 311, VEST_DIAMOND = 312, CHARM_FEATHER = 313, CHARM_SWIFT = 314, CHARM_MINER = 315, CHARM_HEART = 316,
  FEATHER = 317, RAW_BIRD = 318, COOKED_BIRD = 319, CLAY_BALL = 320, BRICK = 321, BERRY_PIE = 322, HOE = 323, STEW = 324;

const B = [];
const OPAQUE = new Uint8Array(256), SOLID = new Uint8Array(256), GLOW = new Uint8Array(256), OPA = new Uint8Array(256), KIND = new Uint8Array(256);
// KIND: 0 none, 1 cube, 2 cross, 3 boxes, 4 liquid
function def(id, o) {
  const t = o.t ? o.t.map(n => T[n]) : [T[o.tex], T[o.tex], T[o.tex]];
  B[id] = Object.assign({ id, name: '', solid: true, opaque: true, shape: 'cube', cutout: false, selfCull: false, hardness: 1, tool: null, tier: 0, glow: 0, drop: id, front: null, oriented: false }, o, { tex: t });
  if (o.front) B[id].front = T[o.front];
}
const plantDef = (name, tex, o) => Object.assign({ name, tex, shape: 'cross', solid: false, opaque: false, cutout: true, hardness: 0, plant: true }, o);
const leafDef = (name, tex) => ({ name, tex, opaque: false, cutout: true, selfCull: true, hardness: 0.2, drop: 0, leaf: true });
def(AIR, { name: 'Air', solid: false, opaque: false, shape: 'none', tex: 'dirt', hardness: 0, drop: 0 });
def(GRASS, { name: 'Grass Block', t: ['grass_top', 'dirt', 'grass_side'], hardness: 0.6, tool: 'shovel', drop: DIRT, tint: true, soil: true });
def(DIRT, { name: 'Dirt', tex: 'dirt', hardness: 0.5, tool: 'shovel', soil: true });
def(STONE, { name: 'Stone', tex: 'stone', hardness: 1.5, tool: 'pick', tier: 1, drop: COBBLE });
def(COBBLE, { name: 'Cobblestone', tex: 'cobble', hardness: 2, tool: 'pick', tier: 1 });
def(SAND, { name: 'Sand', tex: 'sand', hardness: 0.5, tool: 'shovel', falls: true });
def(GRAVEL, { name: 'Gravel', tex: 'gravel', hardness: 0.6, tool: 'shovel', falls: true });
def(LOG, { name: 'Oak Log', t: ['log_top', 'log_top', 'log_side'], hardness: 1.6, tool: 'axe', fuel: 7.5 });
def(PLANKS, { name: 'Planks', tex: 'planks', hardness: 1.6, tool: 'axe', fuel: 7.5 });
def(LEAVES, Object.assign(leafDef('Oak Leaves', 'leaves'), { tint: true }));
def(WATER, { name: 'Water', tex: 'water', shape: 'liquid', solid: false, opaque: false, liquid: true, hardness: -1, drop: 0, replaceable: true });
def(GLASS, { name: 'Glass', tex: 'glass', opaque: false, cutout: true, selfCull: true, hardness: 0.3, drop: 0 });
def(COAL_ORE, { name: 'Coal Ore', tex: 'coal_ore', hardness: 3, tool: 'pick', tier: 1, drop: COAL });
def(IRON_ORE, { name: 'Iron Ore', tex: 'iron_ore', hardness: 3, tool: 'pick', tier: 2 });
def(GOLD_ORE, { name: 'Gold Ore', tex: 'gold_ore', hardness: 3, tool: 'pick', tier: 3 });
def(DIAMOND_ORE, { name: 'Diamond Ore', tex: 'diamond_ore', hardness: 3, tool: 'pick', tier: 3, drop: DIAMOND });
def(BEDROCK, { name: 'Bedrock', tex: 'bedrock', hardness: -1 });
def(CRAFTING, { name: 'Crafting Table', t: ['craft_top', 'planks', 'craft_side'], front: 'craft_front', oriented: true, hardness: 1.6, tool: 'axe', fuel: 7.5, use: 'table' });
def(FURNACE, { name: 'Furnace', t: ['furnace_top', 'furnace_top', 'furnace_side'], front: 'furnace_front', oriented: true, hardness: 2.5, tool: 'pick', tier: 1, use: 'furnace' });
def(FURNACE_LIT, { name: 'Furnace', t: ['furnace_top', 'furnace_top', 'furnace_side'], front: 'furnace_lit', oriented: true, hardness: 2.5, tool: 'pick', tier: 1, drop: FURNACE, glow: 12, use: 'furnace', hidden: true });
def(CHEST, { name: 'Chest', t: ['chest_top', 'chest_top', 'chest_side'], front: 'chest_front', oriented: true, hardness: 1.8, tool: 'axe', use: 'chest' });
def(SNOW_GRASS, { name: 'Snowy Grass', t: ['snow', 'dirt', 'snow_side'], hardness: 0.6, tool: 'shovel', drop: DIRT, soil: true });
def(SNOW, { name: 'Snow Block', tex: 'snow', hardness: 0.2, tool: 'shovel' });
def(ICE, { name: 'Ice', tex: 'ice', hardness: 0.5, tool: 'pick', drop: 0 });
def(CACTUS, { name: 'Cactus', t: ['cactus_top', 'cactus_top', 'cactus_side'], hardness: 0.4, hurts: true });
def(TORCH, { name: 'Torch', tex: 'torch', shape: 'cross', solid: false, opaque: false, cutout: true, hardness: 0, glow: 14, needsSupport: true });
def(TALLGRASS, plantDef('Tall Grass', 'tallgrass', { drop: 0, replaceable: true, tint: true }));
def(FLOWER_RED, plantDef('Poppy', 'flower_red')); def(FLOWER_YELLOW, plantDef('Sunbell', 'flower_yellow')); def(FLOWER_BLUE, plantDef('Moonbell', 'flower_blue'));
def(SAPLING, plantDef('Sapling', 'sapling', { fuel: 2.5 })); def(DEADBUSH, plantDef('Dead Bush', 'deadbush', { drop: STICK, sandy: true })); def(REEDS, plantDef('Reeds', 'reeds', { drop: 0, tint: true, sandy: true }));
def(GLOWSHROOM, plantDef('Glowshroom', 'glowshroom', { glow: 9, anywhere: true }));
def(WOOL, { name: 'White Wool', tex: 'wool', hardness: 0.6 });
def(STONE_BRICK, { name: 'Stone Bricks', tex: 'stone_brick', hardness: 2.6, tool: 'pick', tier: 1 });
def(SANDSTONE, { name: 'Sandstone', t: ['sandstone_top', 'sandstone_top', 'sandstone_side'], hardness: 0.8, tool: 'pick', tier: 1 });
def(IRON_BLOCK, { name: 'Block of Iron', tex: 'iron_block', hardness: 5, tool: 'pick', tier: 2 });
def(GOLD_BLOCK, { name: 'Block of Gold', tex: 'gold_block', hardness: 3, tool: 'pick', tier: 3 });
def(DIAMOND_BLOCK, { name: 'Block of Diamond', tex: 'diamond_block', hardness: 5, tool: 'pick', tier: 3 });
def(BIRCH_LOG, { name: 'Birch Log', t: ['birch_top', 'birch_top', 'birch_side'], hardness: 1.6, tool: 'axe', fuel: 7.5 });
def(BIRCH_LEAVES, Object.assign(leafDef('Birch Leaves', 'birch_leaves'), { tint: true }));
def(PINE_LOG, { name: 'Pine Log', t: ['pine_top', 'pine_top', 'pine_side'], hardness: 1.6, tool: 'axe', fuel: 7.5 });
def(PINE_LEAVES, leafDef('Pine Needles', 'pine_leaves')); def(AMBER_LEAVES, leafDef('Amber Leaves', 'amber_leaves')); def(BLOSSOM_LEAVES, leafDef('Blossom', 'blossom_leaves'));
def(LAVA, { name: 'Lava', tex: 'lava', shape: 'liquid', solid: false, opaque: false, liquid: true, hardness: -1, drop: 0, glow: 14, replaceable: true });
def(CRYSTAL, { name: 'Dusk Crystal', tex: 'crystal', hardness: 1.2, tool: 'pick', tier: 1, glow: 8 });
def(HEARTH, { name: 'Hearthstone', t: ['hearth_top', 'darkstone', 'hearth_side'], hardness: 3, glow: 15, use: 'hearth' });
def(HEARTH_DEAD, { name: 'Cold Hearthstone', t: ['hearth_dead', 'darkstone', 'hearth_dead'], hardness: 3, drop: HEARTH, use: 'hearth', hidden: true });
def(BEACON, { name: 'Sleeping Beacon', t: ['beacon_top', 'darkstone', 'beacon_side'], hardness: -1, use: 'beacon', hidden: true, glow: 4 });
def(BEACON_LIT, { name: 'Burning Beacon', t: ['beacon_lit', 'darkstone', 'beacon_lit'], hardness: -1, use: 'beacon', hidden: true, glow: 15 });
def(LANTERN, { name: 'Lantern', tex: 'lantern', shape: 'boxes', opaque: false, solid: true, cutout: true, hardness: 0.4, glow: 15 });
def(LADDER, { name: 'Ladder', tex: 'ladder', shape: 'boxes', opaque: false, solid: false, cutout: true, hardness: 0.4, tool: 'axe', oriented: true, climb: true });
def(DOOR, { name: 'Door', tex: 'door_bottom', shape: 'boxes', opaque: false, cutout: true, hardness: 1.6, tool: 'axe', oriented: true, use: 'door' });
def(FENCE, { name: 'Fence', tex: 'planks', shape: 'boxes', opaque: false, hardness: 1.5, tool: 'axe', fuel: 5 });
[[PLANK_SLAB, 'Plank Slab', 'planks', PLANKS], [STONE_SLAB, 'Stone Slab', 'stone_brick', STONE_BRICK], [BRICK_SLAB, 'Brick Slab', 'bricks', BRICKS]].forEach(([id, name, tex, full]) => def(id, { name, tex, shape: 'boxes', opaque: false, hardness: 1.5, tool: tex === 'planks' ? 'axe' : 'pick', slab: full }));
[[PLANK_STAIRS, 'Plank Stairs', 'planks'], [STONE_STAIRS, 'Stone Stairs', 'stone_brick'], [BRICK_STAIRS, 'Brick Stairs', 'bricks']].forEach(([id, name, tex]) => def(id, { name, tex, shape: 'boxes', opaque: false, hardness: 1.5, tool: tex === 'planks' ? 'axe' : 'pick', oriented: true, stairs: true }));
def(FARMLAND, { name: 'Farmland', t: ['farmland', 'dirt', 'dirt'], hardness: 0.5, tool: 'shovel', drop: DIRT, hidden: true });
[WHEAT0, WHEAT1, WHEAT2, WHEAT3].forEach((id, i) => def(id, plantDef(i === 3 ? 'Ripe Wheat' : 'Wheat', 'wheat' + i, { crop: true, drop: i === 3 ? WHEAT : SEEDS, hidden: true })));
def(BERRY_BUSH, plantDef('Berry Bush', 'berry_bush', { use: 'berry' })); def(BERRY_BARE, plantDef('Berry Bush', 'berry_bare', { drop: BERRY_BUSH, hidden: true }));
def(BED, { name: 'Bedroll', t: ['bed_top', 'planks', 'bed_side'], shape: 'boxes', opaque: false, hardness: 0.4, oriented: true, use: 'bed' });
def(EMBER_ORE, { name: 'Ember Ore', tex: 'ember_ore', hardness: 3.5, tool: 'pick', tier: 3, drop: EMBER, glow: 7 });
def(DARKSTONE, { name: 'Darkstone', tex: 'darkstone', hardness: 4, tool: 'pick', tier: 2 });
def(MOSSY, { name: 'Mossy Stone', tex: 'mossy', hardness: 2, tool: 'pick', tier: 1 });
def(CLAY, { name: 'Clay', tex: 'clay', hardness: 0.6, tool: 'shovel', drop: CLAY_BALL, dropN: 4 });
def(BRICKS, { name: 'Bricks', tex: 'bricks', hardness: 2.6, tool: 'pick', tier: 1 });
[['Red', 'red'], ['Yellow', 'yellow'], ['Blue', 'blue'], ['Green', 'green'], ['Purple', 'purple'], ['Black', 'black'], ['Orange', 'orange'], ['Pink', 'pink']].forEach(([n, k], i) => def(WOOL_RED + i, { name: n + ' Wool', tex: 'wool_' + k, hardness: 0.6 }));
def(NEST, { name: 'Hollow Nest', tex: 'nest', hardness: 3, tool: 'pick', drop: EMBER, dropN: 2, glow: 5, hidden: true });
def(SPIKES, { name: 'Spike Trap', tex: 'spikes', shape: 'cross', solid: false, opaque: false, cutout: true, hardness: 0.6, needsSupport: true });
def(WATCHLIGHT, { name: 'Watchlight', t: ['watch_top', 'darkstone', 'watch_side'], hardness: 2.5, glow: 10 });
for (let i = 0; i < 256; i++) {
  const b = B[i]; if (!b) continue;
  OPAQUE[i] = b.opaque ? 1 : 0; SOLID[i] = b.solid ? 1 : 0; GLOW[i] = b.glow;
  OPA[i] = b.opaque ? 15 : i === WATER ? 2 : b.leaf ? 1 : 0;
  KIND[i] = b.shape === 'none' ? 0 : b.shape === 'cross' ? 2 : b.shape === 'boxes' ? 3 : b.shape === 'liquid' ? 4 : 1;
}

// ---------------- faces & shaped blocks ----------------
const FACES = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.8 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.8 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], shade: 1.0 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.58 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.9 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.9 }
];
const OPP = [1, 0, 3, 2, 5, 4];
const FULL_BOX = [[0, 0, 0, 16, 16, 16]], SLAB_BOX = [[0, 0, 0, 16, 8, 16]], BED_BOX = [[0, 0, 0, 16, 7, 16]], LANTERN_BOX = [[4, 0, 4, 12, 11, 12]];
const EDGE = { 0: [13, 0, 0, 16, 16, 16], 1: [0, 0, 0, 3, 16, 16], 4: [0, 0, 13, 16, 16, 16], 5: [0, 0, 0, 16, 16, 3] };
const THIN = { 0: [15, 0, 0, 16, 16, 16], 1: [0, 0, 0, 1, 16, 16], 4: [0, 0, 15, 16, 16, 16], 5: [0, 0, 0, 16, 16, 1] };
const HALF = { 0: [8, 8, 0, 16, 16, 16], 1: [0, 8, 0, 8, 16, 16], 4: [0, 8, 8, 16, 16, 16], 5: [0, 8, 0, 16, 16, 8] };
const DOOR_OPEN = { 0: 5, 5: 0, 1: 4, 4: 1 }; // bit 8 = open, bit 16 = upper half, low 3 bits = closed edge
const EDGE_B = {}, THIN_B = {}, STAIR_B = {};
for (const k of [0, 1, 4, 5]) { EDGE_B[k] = [EDGE[k]]; THIN_B[k] = [THIN[k]]; STAIR_B[k] = [SLAB_BOX[0], HALF[k]]; }
function fenceJoins(id) { return id === FENCE || id === DOOR || (OPAQUE[id] === 1); }
function boxesFor(id, dir, get, x, y, z, forHit) {
  const b = B[id];
  if (b.slab) return SLAB_BOX;
  if (b.stairs) return STAIR_B[dir & 7] || STAIR_B[4];
  if (id === BED) return BED_BOX;
  if (id === LANTERN) return LANTERN_BOX;
  if (id === LADDER) return THIN_B[dir & 7] || THIN_B[4];
  if (id === DOOR) { const e = dir & 7; return EDGE_B[dir & 8 ? DOOR_OPEN[e] : e] || EDGE_B[4]; }
  if (id === FENCE) {
    const h = forHit ? 24 : 16, out = [[6, 0, 6, 10, h, 10]];
    const rail = (x0, z0, x1, z1) => { if (forHit) out.push([x0, 0, z0, x1, h, z1]); else out.push([x0, 11, z0, x1, 14, z1], [x0, 5, z0, x1, 8, z1]); };
    if (fenceJoins(get(x + 1, y, z))) rail(10, 7, 16, 9); if (fenceJoins(get(x - 1, y, z))) rail(0, 7, 6, 9);
    if (fenceJoins(get(x, y, z + 1))) rail(7, 10, 9, 16); if (fenceJoins(get(x, y, z - 1))) rail(7, 0, 9, 6);
    return out;
  }
  return FULL_BOX;
}
