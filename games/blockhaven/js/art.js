'use strict';
// Art and items: every texture is painted in code, plus item list, recipes and icons.
const $ = s => document.querySelector(s);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* storage unavailable */ } },
  json(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
};
const PIX = {}; // name -> Uint8 RGBA 16x16
function rgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
function mkTile(name, fn) {
  const d = new Uint8ClampedArray(1024), r = mulberry32(hashStr('tile:' + name));
  const P = (x, y, c, a = 255, f = 1) => { if (x < 0 || y < 0 || x > 15 || y > 15) return; const i = (y * 16 + x) * 4; d[i] = c[0] * f; d[i + 1] = c[1] * f; d[i + 2] = c[2] * f; d[i + 3] = a; };
  fn(P, r, d); PIX[name] = d;
}
function fillNoise(P, r, col, v = 0.12) { const c = rgb(col); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P(x, y, c, 255, 1 + (r() - 0.5) * v * 2); }
function speckle(P, r, col, n, v = 0.1) { const c = rgb(col); for (let i = 0; i < n; i++) P((r() * 16) | 0, (r() * 16) | 0, c, 255, 1 + (r() - 0.5) * v * 2); }
function paintDirt(P, r) { fillNoise(P, r, '#8a5d3b', 0.1); speckle(P, r, '#6a4429', 28); speckle(P, r, '#a8784f', 16); speckle(P, r, '#57381f', 7); }
function paintStone(P, r, base = '#898c8e') { fillNoise(P, r, base, 0.07); speckle(P, r, '#717477', 30, 0.05); speckle(P, r, '#a2a5a7', 14, 0.05); }
function paintPlanks(P, r, col = '#a67c4a') {
  const c = rgb(col);
  for (let y = 0; y < 16; y++) { const board = y >> 2, seam = (y % 4) === 3; for (let x = 0; x < 16; x++) { let f = 0.94 + r() * 0.1 + (board % 2 ? -0.05 : 0.03); if (seam) f = 0.66; P(x, y, c, 255, f); } }
  for (let b = 0; b < 4; b++) { const sx = (b * 5 + 3 + ((r() * 6) | 0)) % 16; for (let y = b * 4; y < b * 4 + 3; y++) P(sx, y, c, 255, 0.7); }
}
function paintLeaves(P, r, col) { const c = rgb(col); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { if (r() < 0.17) P(x, y, c, 0); else P(x, y, c, 255, 0.72 + r() * 0.48); } }
function paintOre(P, r, ore, hi) {
  paintStone(P, r); const c = rgb(ore), h = rgb(hi);
  const n = 4 + ((r() * 2) | 0), pts = [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [0, -1]];
  for (let i = 0; i < n; i++) { const cx = 1 + ((r() * 13) | 0), cy = 1 + ((r() * 13) | 0), k = 3 + ((r() * 3) | 0); for (let j = 0; j < k; j++) P(cx + pts[j][0], cy + pts[j][1], j === 0 ? h : c, 255, 0.9 + r() * 0.2); }
}
function border(P, col, f = 1) { const c = rgb(col); for (let i = 0; i < 16; i++) { P(i, 0, c, 255, f); P(i, 15, c, 255, f); P(0, i, c, 255, f); P(15, i, c, 255, f); } }
function paintMetal(P, r, base, dark, light) {
  fillNoise(P, r, base, 0.04); border(P, dark);
  const l = rgb(light), d = rgb(dark);
  for (let i = 1; i < 15; i++) { P(i, 1, l); P(1, i, l); P(i, 14, d, 255, 1.15); P(14, i, d, 255, 1.15); }
  for (let i = 0; i < 6; i++) P(3 + i, 3 + ((r() * 2) | 0), l);
}
function paintWaterish(P, r) { fillNoise(P, r, '#3b6fd6', 0.06); const l = rgb('#6a97ee'); for (let i = 0; i < 9; i++) { const y = (r() * 16) | 0, x0 = (r() * 16) | 0, len = 2 + ((r() * 4) | 0); for (let x = x0; x < x0 + len; x++) P(x % 16, y, l, 255, 0.95 + r() * 0.1); } }
function sprite(name, rows, pal) {
  return mkTile(name, P => { for (let y = 0; y < 16; y++) { const row = rows[y] || ''; for (let x = 0; x < 16; x++) { const ch = row[x]; if (!ch || ch === '.') continue; P(x, y, rgb(pal[ch])); } } });
}

// ---- terrain tiles ----
mkTile('grass_top', (P, r) => { fillNoise(P, r, '#69a84c', 0.1); speckle(P, r, '#4d8a37', 34); speckle(P, r, '#86c264', 18); });
mkTile('dirt', paintDirt);
mkTile('grass_side', (P, r) => {
  paintDirt(P, r); const g = rgb('#69a84c');
  for (let x = 0; x < 16; x++) { const n = 3 + (r() < 0.5 ? 1 : 0) + (r() < 0.22 ? 1 : 0); for (let y = 0; y < n; y++) P(x, y, g, 255, 0.82 + r() * 0.3); }
});
mkTile('stone', (P, r) => paintStone(P, r));
mkTile('cobble', (P, r) => {
  const pts = []; for (let i = 0; i < 9; i++) pts.push([r() * 16, r() * 16, 0.82 + r() * 0.3]);
  const base = rgb('#85888a'), dark = rgb('#4f5254');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let d1 = 1e9, d2 = 1e9, k = 0;
    for (let i = 0; i < pts.length; i++) for (const ox of [-16, 0, 16]) for (const oy of [-16, 0, 16]) {
      const dx = x + 0.5 - pts[i][0] - ox, dy = y + 0.5 - pts[i][1] - oy, dd = Math.sqrt(dx * dx + dy * dy);
      if (dd < d1) { d2 = d1; d1 = dd; k = i; } else if (dd < d2) d2 = dd;
    }
    if (d2 - d1 < 1.1) P(x, y, dark, 255, 0.9 + r() * 0.2); else P(x, y, base, 255, pts[k][2] * (1 - (d1 / 9) * 0.28) * (0.95 + r() * 0.1));
  }
});
mkTile('sand', (P, r) => { fillNoise(P, r, '#dccd96', 0.05); speckle(P, r, '#c7b67c', 26, 0.05); speckle(P, r, '#ece0b0', 12, 0.03); });
mkTile('gravel', (P, r) => { const cols = ['#8a8582', '#6c6866', '#a39e99', '#7b6f66', '#5c5856'].map(rgb); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P(x, y, cols[(r() * cols.length) | 0], 255, 0.92 + r() * 0.16); });
mkTile('log_side', (P, r) => {
  const c = rgb('#6e4c2c'), cols = []; for (let x = 0; x < 16; x++) cols.push(0.78 + r() * 0.36);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P(x, y, c, 255, cols[x] * (0.93 + r() * 0.14));
  for (let i = 0; i < 6; i++) { const x = (r() * 16) | 0, y0 = (r() * 16) | 0, len = 2 + ((r() * 4) | 0); for (let y = y0; y < y0 + len; y++) P(x, y % 16, rgb('#462e18')); }
});
mkTile('log_top', (P, r) => {
  const a = rgb('#b48b58'), b = rgb('#946a3f'), bark = rgb('#5b3d22');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const dx = x - 7.5, dy = y - 7.5;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 6.6) P(x, y, bark, 255, 0.85 + r() * 0.3);
    else P(x, y, (Math.floor(Math.sqrt(dx * dx + dy * dy) * 0.85 + r() * 0.35) % 2) ? a : b, 255, 0.93 + r() * 0.12);
  }
});
mkTile('birch_side', (P, r) => {
  fillNoise(P, r, '#dcd8cc', 0.05); const k = rgb('#2c2925');
  for (let i = 0; i < 8; i++) { const y = (r() * 16) | 0, x0 = (r() * 16) | 0, len = 2 + ((r() * 4) | 0); for (let x = x0; x < x0 + len; x++) { P(x % 16, y, k); if (r() < 0.4) P(x % 16, (y + 1) % 16, k, 255, 1.6); } }
});
mkTile('birch_top', (P, r) => {
  const a = rgb('#d9c38f'), b = rgb('#c4ab76'), bark = rgb('#e1ddd2');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const dx = x - 7.5, dy = y - 7.5;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 6.6) P(x, y, bark, 255, 0.9 + r() * 0.15);
    else P(x, y, (Math.floor(Math.sqrt(dx * dx + dy * dy) * 0.85) % 2) ? a : b, 255, 0.95 + r() * 0.08);
  }
});
mkTile('planks', (P, r) => paintPlanks(P, r));
mkTile('leaves', (P, r) => paintLeaves(P, r, '#4c8c35'));
mkTile('birch_leaves', (P, r) => paintLeaves(P, r, '#78ad4f'));
mkTile('water', paintWaterish);
mkTile('glass', (P, r) => {
  const e = rgb('#cfe8ef');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const edge = x === 0 || y === 0 || x === 15 || y === 15; if (edge) P(x, y, e, 255, 0.9 + r() * 0.15); }
  const w = rgb('#ffffff'); [[3, 3], [4, 4], [5, 5], [3, 4], [10, 11], [11, 12], [4, 3]].forEach(([x, y]) => P(x, y, w, 230));
});
mkTile('coal_ore', (P, r) => paintOre(P, r, '#2a2a2a', '#4a4a4a'));
mkTile('iron_ore', (P, r) => paintOre(P, r, '#d3a582', '#f0cfb2'));
mkTile('gold_ore', (P, r) => paintOre(P, r, '#f2cf35', '#fff1a0'));
mkTile('diamond_ore', (P, r) => paintOre(P, r, '#4fdcd2', '#c4fff8'));
mkTile('bedrock', (P, r) => { const cols = ['#3a3a3a', '#575757', '#252525', '#6c6c6c'].map(rgb); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P(x, y, cols[(r() * 4) | 0]); });
mkTile('craft_top', (P, r) => { paintPlanks(P, r, '#b08552'); border(P, '#5d3f20'); const d = rgb('#6d4a26'); for (let i = 1; i < 15; i++) { P(i, 5, d); P(i, 10, d); P(5, i, d); P(10, i, d); } });
mkTile('craft_side', (P, r) => {
  paintPlanks(P, r, '#9e7444'); const d = rgb('#4f351b'), g = rgb('#a9acae'), h = rgb('#6e4a26');
  for (let x = 0; x < 16; x++) { P(x, 0, d); P(x, 1, d); }
  for (let y = 0; y < 16; y++) { P(0, y, d); P(15, y, d); }
  for (let x = 3; x < 9; x++) { P(x, 5, g); P(x, 6, g); if (x % 2) P(x, 7, g); } P(9, 5, h); P(10, 5, h); P(9, 6, h); P(10, 6, h);
  for (let y = 6; y < 13; y++) P(12, y, h); for (let x = 11; x < 15; x++) { P(x, 4, g); P(x, 5, g); }
});
mkTile('craft_front', (P, r) => {
  paintPlanks(P, r, '#9e7444'); const d = rgb('#4f351b'), g = rgb('#a9acae'), h = rgb('#6e4a26');
  for (let x = 0; x < 16; x++) { P(x, 0, d); P(x, 1, d); }
  for (let y = 0; y < 16; y++) { P(0, y, d); P(15, y, d); }
  for (let i = 0; i < 7; i++) P(4 + i, 12 - i, h);
  for (let y = 4; y < 9; y++) for (let x = 9; x < 13; x++) if (!(x === 12 && (y === 4 || y === 8))) P(x, y, g);
});
mkTile('furnace_side', (P, r) => { paintStone(P, r, '#7d8082'); border(P, '#55585a'); });
mkTile('furnace_top', (P, r) => { paintStone(P, r, '#8f9294'); border(P, '#5d6062'); });
function furnaceFront(lit) {
  return (P, r) => {
    paintStone(P, r, '#7d8082'); border(P, '#55585a');
    const k = rgb('#1b1b1b');
    for (let x = 4; x < 12; x++) { P(x, 3, k); P(x, 4, k); }
    for (let y = 8; y < 14; y++) for (let x = 3; x < 13; x++) {
      if (lit) { const t = (y - 8) / 5; P(x, y, rgb(t > 0.55 ? '#ffd23a' : '#ff7a1a'), 255, 0.8 + r() * 0.35); } else P(x, y, k);
    }
    const g = rgb('#4a4c4e'); for (let x = 3; x < 13; x += 2) P(x, 8, g);
  };
}
mkTile('furnace_front', furnaceFront(false));
mkTile('furnace_lit', furnaceFront(true));
mkTile('chest_side', (P, r) => { paintPlanks(P, r, '#9a6a35'); border(P, '#4a2f13'); const d = rgb('#4a2f13'); for (let x = 0; x < 16; x++) P(x, 5, d); });
mkTile('chest_front', (P, r) => {
  paintPlanks(P, r, '#9a6a35'); border(P, '#4a2f13'); const d = rgb('#4a2f13'); for (let x = 0; x < 16; x++) P(x, 5, d);
  const m = rgb('#cfd1d2'), k = rgb('#2b2b2b'); for (let y = 3; y < 9; y++) for (let x = 6; x < 10; x++) P(x, y, (x === 6 || x === 9 || y === 3 || y === 8) ? k : m);
});
mkTile('chest_top', (P, r) => { paintPlanks(P, r, '#a2723c'); border(P, '#4a2f13'); });
mkTile('snow', (P, r) => { fillNoise(P, r, '#f1f5f7', 0.025); speckle(P, r, '#d8e5ee', 20, 0.02); });
mkTile('snow_side', (P, r) => { paintDirt(P, r); const s = rgb('#f1f5f7'); for (let x = 0; x < 16; x++) { const n = 3 + (r() < 0.5 ? 1 : 0) + (r() < 0.3 ? 1 : 0); for (let y = 0; y < n; y++) P(x, y, s, 255, 0.95 + r() * 0.06); } });
mkTile('ice', (P, r) => { fillNoise(P, r, '#9dc3ee', 0.05); const w = rgb('#e3f0ff'); for (let i = 0; i < 4; i++) { const x0 = (r() * 16) | 0, y0 = (r() * 16) | 0; for (let t = 0; t < 5; t++) P((x0 + t) % 16, (y0 + t) % 16, w); } });
mkTile('cactus_side', (P, r) => {
  fillNoise(P, r, '#3f8a35', 0.08); const d = rgb('#2b6a24'), s = rgb('#dbe9ad');
  for (let y = 0; y < 16; y++) { P(0, y, d); P(15, y, d); P(4, y, d, 255, 1.1); P(11, y, d, 255, 1.1); }
  for (let i = 0; i < 10; i++) P(1 + ((r() * 14) | 0), (r() * 16) | 0, s);
});
mkTile('cactus_top', (P, r) => { fillNoise(P, r, '#4c9b3e', 0.06); border(P, '#2b6a24'); const d = rgb('#3b7f30'); for (let i = 4; i < 12; i++) { P(i, 4, d); P(i, 11, d); P(4, i, d); P(11, i, d); } });
mkTile('torch', P => {
  const s = rgb('#7a5530'), sd = rgb('#5a3c1f'), y1 = rgb('#ffe066'), o = rgb('#ff9a1a'), w = rgb('#fff7cf');
  for (let y = 7; y < 16; y++) { P(7, y, s); P(8, y, sd); }
  P(7, 6, o); P(8, 6, o); P(7, 5, y1); P(8, 5, y1); P(7, 4, w); P(8, 4, y1); P(7, 3, y1);
});
mkTile('tallgrass', (P, r) => {
  const g = rgb('#5f9e45');
  for (let b = 0; b < 8; b++) { let x = 2 + r() * 12; const h = 6 + ((r() * 8) | 0), lean = (r() - 0.5) * 0.5; for (let y = 15; y > 15 - h; y--) { P(x | 0, y, g, 255, 0.75 + r() * 0.45); x += lean; } }
});
function flower(petal, center) {
  return (P, r) => {
    const st = rgb('#3f7f2c'), p = rgb(petal), c = rgb(center);
    for (let y = 8; y < 16; y++) P(7, y, st); P(6, 11, st); P(5, 10, st); P(8, 12, st); P(9, 11, st);
    [[7, 3], [6, 4], [8, 4], [7, 5], [5, 5], [9, 5], [6, 6], [8, 6], [7, 7]].forEach(([x, y]) => P(x, y, p, 255, 0.9 + r() * 0.2));
    P(7, 5, c);
  };
}
mkTile('flower_red', flower('#d63b3b', '#f5d142'));
mkTile('flower_yellow', flower('#f3d23c', '#e3812a'));
mkTile('sapling', (P, r) => {
  const st = rgb('#6b4a26'), l = rgb('#4c8c35');
  for (let y = 9; y < 16; y++) P(7, y, st);
  for (let y = 2; y < 10; y++) for (let x = 3; x < 12; x++) { const dx = x - 7, dy = y - 6; if (dx * dx + dy * dy * 1.3 < 13 && r() > 0.15) P(x, y, l, 255, 0.75 + r() * 0.45); }
});
mkTile('wool', (P, r) => { fillNoise(P, r, '#e8e6e0', 0.035); const d = rgb('#cfccc4'); for (let i = 0; i < 18; i++) { const x = (r() * 16) | 0, y = (r() * 16) | 0; P(x, y, d); P((x + 1) % 16, (y + 1) % 16, d); } });
mkTile('stone_brick', (P, r) => {
  paintStone(P, r, '#8f9294'); const m = rgb('#62666a'), l = rgb('#a9acae');
  for (let x = 0; x < 16; x++) { P(x, 7, m); P(x, 15, m); P(x, 0, l, 255, 0.95); P(x, 8, l, 255, 0.95); }
  for (let y = 0; y < 7; y++) P(7, y, m); for (let y = 8; y < 15; y++) { P(0, y, m); P(15, y, m, 255, 1.2); }
});
mkTile('sandstone_top', (P, r) => { fillNoise(P, r, '#e1d39b', 0.04); speckle(P, r, '#cfbf84', 12, 0.04); });
mkTile('sandstone_side', (P, r) => {
  fillNoise(P, r, '#d9c98c', 0.04); const d = rgb('#bfae73'), l = rgb('#e8dcaa');
  for (let x = 0; x < 16; x++) { P(x, 0, l); P(x, 1, l); P(x, 3, d); P(x, 11, d); P(x, 13, d, 255, 0.95); P(x, 14, d, 255, 0.9); }
});
mkTile('iron_block', (P, r) => paintMetal(P, r, '#d6d8d9', '#9b9ea0', '#f4f5f6'));
mkTile('gold_block', (P, r) => paintMetal(P, r, '#f2cf3a', '#c39a1c', '#fff2a6'));
mkTile('diamond_block', (P, r) => paintMetal(P, r, '#5ddfd3', '#2c9e94', '#cdfff9'));

// ---- item sprites (original pixel art) ----
const WOOD = { M: '#4a3118', m: '#8a6232', L: '#b8925a' }, STONEP = { M: '#3f4143', m: '#7f8284', L: '#b0b3b5' },
  IRON = { M: '#6c6e70', m: '#cfd1d3', L: '#ffffff' }, DIAM = { M: '#13756b', m: '#4fdcd2', L: '#ccfff9' };
const HANDLE = { h: '#8a6232', H: '#4a3118' };
const SHAPES = {
  pick: ['................', '................', '....MMMMMMM.....', '...MLLLmmmmM....', '..MLM....HmmM...', '..MM....Hh.MmM..', '..M....Hh...MM..', '......Hh.....M..', '.....Hh.........', '....Hh..........', '...Hh...........', '..Hh............', '.Hh.............'],
  axe: ['................', '................', '.........MMM....', '........MmLmM...', '........MmmLmM..', '.......HMmmmmM..', '......Hh.MmmM...', '.....Hh...MM....', '....Hh..........', '...Hh...........', '..Hh............', '.Hh.............'],
  shovel: ['................', '...........MMM..', '..........MLmmM.', '..........MLmmM.', '...........MmM..', '..........Hh....', '.........Hh.....', '........Hh......', '.......Hh.......', '......Hh........', '.....Hh.........', '....Hh..........', '...Hh...........', '..Hh............'],
  sword: ['................', '.............MM.', '............MLM.', '...........MLM..', '..........MLM...', '.........MLM....', '........MLM.....', '...MM..MLM......', '....MMMLM.......', '.....MMM........', '.....HhMM.......', '....Hh..MM......', '...Hh...........', '..MM............']
};
const TOOL_MATS = [['wood', WOOD], ['stone', STONEP], ['iron', IRON], ['diamond', DIAM]];
const TOOL_TYPES = ['pick', 'axe', 'shovel', 'sword'];
TOOL_MATS.forEach(([mn, pal]) => TOOL_TYPES.forEach(t => sprite(mn + '_' + t, SHAPES[t], Object.assign({}, HANDLE, pal))));
sprite('stick', ['................', '................', '................', '............Hh..', '...........Hh...', '..........Hh....', '.........Hh.....', '........Hh......', '.......Hh.......', '......Hh........', '.....Hh.........', '....Hh..........', '...Hh...........'], HANDLE);
sprite('coal', ['................', '................', '................', '.....KKKK.......', '....KkkkkK......', '...KkklkkkK.....', '...KkkkkkkkK....', '..KkkkkklkkK....', '..KkkkkkkkkK....', '...KkklkkkK.....', '....KKkkKK......', '......KK........'], { K: '#111111', k: '#2f2f2f', l: '#5a5a5a' });
const INGOT = ['................', '................', '................', '................', '................', '......MMMMMMM...', '.....MLLLLLmM...', '....MLmmmmmMM...', '...MLmmmmmMM....', '..MLmmmmmmMM....', '..MMMMMMMMM.....'];
sprite('iron_ingot', INGOT, { M: '#6c6e70', m: '#cfd1d3', L: '#ffffff' });
sprite('gold_ingot', INGOT, { M: '#a77d10', m: '#f2cf3a', L: '#fff4b0' });
sprite('diamond', ['................', '................', '................', '.....MMMMMM.....', '....MLLmmmmM....', '...MLLmmmmmmM...', '..MMMMMMMMMMMM..', '...MmmmmmmmmM...', '....MmmmmmmM....', '.....MmmmmM.....', '......MmmM......', '.......MM.......'], DIAM);
sprite('apple', ['................', '........H.......', '.......H........', '......gHgg......', '....RRRhRRR.....', '...RrrrrrrrR....', '...RrLrrrrrR....', '..RrLrrrrrrrR...', '..RrrrrrrrrrR...', '..RrrrrrrrrrR...', '...RrrrrrrrR....', '...RrrrrrrrR....', '....RRrrrRR.....', '......RRR.......'], { H: '#4a3118', h: '#6b4a26', g: '#4c9b3e', R: '#7e1414', r: '#d23232', L: '#ff8a8a' });
const MEAT = ['................', '................', '................', '....PPPPPP......', '...PppppppPP....', '..PpwwppppppP...', '..PppwwpppppP...', '..PpppwwppppP...', '...PppppwwpppP..', '....PPppppwwpP..', '......PPPPppP...', '..........PP....'];
sprite('raw_pork', MEAT, { P: '#a24c55', p: '#f19aa0', w: '#fde2e2' });
sprite('cooked_pork', MEAT, { P: '#5a3216', p: '#b8733b', w: '#e8c48c' });
const LEG = ['................', '................', '....PPPPP.......', '...PpppppP......', '..PpppwpppP.....', '..PppppppwP.....', '..PpwpppppP.....', '...PppppppB.....', '....PPPPPBBB....', '..........BBB...', '...........BWW..', '...........WWW..', '............W...'];
sprite('raw_mutton', LEG, { P: '#922c32', p: '#e2646b', w: '#f5b3b6', B: '#e9e2d1', W: '#fbf8ef' });
sprite('cooked_mutton', LEG, { P: '#4a2610', p: '#9a5a2a', w: '#d29a5c', B: '#e9e2d1', W: '#fbf8ef' });
sprite('rotten_flesh', MEAT, { P: '#4a5a2a', p: '#8a7a3e', w: '#6b8a3a' });
sprite('string', ['................', '................', '...........WW...', '..........W..W..', '..........W.....', '...........W....', '............W...', '...........W....', '.........WW.....', '.......WW.......', '......W.........', '.....W..........', '....W...........', '...W............'], { W: '#f1f1ee' });

// ---- remake: richer terrain tiles ----
// soft value-noise shading makes surfaces read as material instead of static
function soft(r, n) { const g = []; for (let i = 0; i < n * n; i++) g.push(r()); return (x, y) => { const u = x / 16 * n, v = y / 16 * n, i = u | 0, j = v | 0, a = u - i, b = v - j, q = (p, k) => g[(p % n) + (k % n) * n]; return lerp(lerp(q(i, j), q(i + 1, j), a), lerp(q(i, j + 1), q(i + 1, j + 1), a), b); }; }
function paintSoft(P, r, cols, n = 4, grit = 0.07) { const f = soft(r, n), g = soft(r, n * 2), c = cols.map(rgb); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = clamp(f(x, y) * 0.65 + g(x, y) * 0.35 + (r() - 0.5) * 0.22, 0, 0.999); P(x, y, c[(v * c.length) | 0], 255, 1 + (r() - 0.5) * grit); } }
const GRASSC = ['#5b9a44', '#66a64c', '#70b155', '#7dbd60'], DIRTC = ['#6b4730', '#7a5238', '#875d40', '#946a4a'], STONEC = ['#747a80', '#80868c', '#8b9196', '#979da1'];
mkTile('grass_top', (P, r) => { paintSoft(P, r, GRASSC, 4, 0.06); speckle(P, r, '#8fce70', 7); });
mkTile('dirt', (P, r) => { paintSoft(P, r, DIRTC); speckle(P, r, '#a88262', 6); speckle(P, r, '#553624', 6); });
mkTile('grass_side', (P, r) => { paintSoft(P, r, DIRTC); speckle(P, r, '#a88262', 5); const c = GRASSC.map(rgb); for (let x = 0; x < 16; x++) { const n = 3 + ((r() * 3) | 0); for (let y = 0; y < n; y++) P(x, y, c[y === n - 1 ? 0 : 1 + ((r() * 3) | 0)], 255, 0.95 + r() * 0.1); } });
mkTile('snow_side', (P, r) => { paintSoft(P, r, DIRTC); const s = rgb('#eef4f8'); for (let x = 0; x < 16; x++) { const n = 3 + ((r() * 3) | 0); for (let y = 0; y < n; y++) P(x, y, s, 255, y === n - 1 ? 0.86 : 0.97 + r() * 0.05); } });
paintStone = function (P, r, base) { if (!base) { paintSoft(P, r, STONEC, 4, 0.04); const d = rgb('#686e74'); for (let i = 0; i < 3; i++) { let x = (r() * 16) | 0; const y = (r() * 16) | 0; for (let k = 0; k < 4; k++) P((x + k) % 16, (y + (k > 1 ? 1 : 0)) % 16, d); } } else { fillNoise(P, r, base, 0.05); speckle(P, r, '#6d7378', 16, 0.05); speckle(P, r, '#a2a8ac', 10, 0.05); } };
mkTile('stone', (P, r) => paintStone(P, r));
mkTile('sand', (P, r) => { paintSoft(P, r, ['#d8c48a', '#e0ce97', '#e6d6a3', '#ecdeb0'], 3, 0.03); for (let k = 0; k < 3; k++) { const y0 = 2 + k * 5; for (let x = 0; x < 16; x++) if (r() < 0.6) P(x, (y0 + Math.round(Math.sin(x * 0.8 + k) * 1)) % 16, rgb('#cdb87d')); } });
[['coal_ore', '#23262b', '#4a5058'], ['iron_ore', '#d39a72', '#f3cdaa'], ['gold_ore', '#f0c62e', '#fff0a0'], ['diamond_ore', '#45d8d0', '#c4fff8'], ['ember_ore', '#ff7a1f', '#ffe08a']].forEach(([n, a, b]) => mkTile(n, (P, r) => {
  paintStone(P, r); if (n === 'ember_ore') for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (r() < 0.55) P(x, y, rgb('#4b4650'), 255, 0.85 + r() * 0.3);
  const c = rgb(a), h = rgb(b), k = rgb('#5b6066');
  for (const [cx, cy] of [[3, 3], [10, 2], [6, 8], [12, 9], [3, 12], [10, 13]]) { const ox = cx + ((r() * 3) | 0) - 1, oy = cy + ((r() * 3) | 0) - 1; P(ox + 1, oy + 2, k); P(ox + 2, oy + 1, k); P(ox, oy, h); P(ox + 1, oy, c); P(ox, oy + 1, c); P(ox + 1, oy + 1, c, 255, 0.85); if (r() < 0.6) P(ox - 1, oy, c, 255, 0.9); if (r() < 0.6) P(ox, oy - 1, c); }
}));
function leafTile(name, cols, hole = 0.16) { mkTile(name, (P, r) => { const f = soft(r, 5), c = cols.map(rgb); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = clamp(f(x, y) * 0.7 + r() * 0.35, 0, 0.99); if (r() < hole && v < 0.62) P(x, y, c[0], 0); else P(x, y, c[(v * c.length) | 0], 255, 0.94 + r() * 0.12); } }); }
leafTile('leaves', ['#3a7030', '#478238', '#569542', '#69aa50']); leafTile('birch_leaves', ['#5d9440', '#6ea64b', '#80b859', '#98cb6c']); leafTile('pine_leaves', ['#1f4a3a', '#285a45', '#326a50', '#3f7c5c'], 0.13);
leafTile('amber_leaves', ['#a8421c', '#c95f1f', '#e07f28', '#f0a63c']); leafTile('blossom_leaves', ['#d9759f', '#ea94b7', '#f4b2cc', '#fcd3e2']);
mkTile('pine_side', (P, r) => { const c = rgb('#553a2a'); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P(x, y, c, 255, 0.8 + ((x * 7 + ((y >> 2) * 5)) % 5) * 0.08 + r() * 0.1); });
mkTile('pine_top', (P, r) => { const a = rgb('#a67d55'), b = rgb('#8b6442'), k = rgb('#432c1f'); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const q = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); P(x, y, q > 6.6 ? k : ((q | 0) % 2 ? a : b), 255, 0.94 + r() * 0.1); } });
mkTile('water', (P, r) => { const f = soft(r, 4), g = soft(r, 8), c = ['#2d63b8', '#3672c8', '#4182d6', '#5a9be6'].map(rgb); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P(x, y, c[clamp((f(x, y) * 0.6 + g(x, y) * 0.5) * 4, 0, 3) | 0]); });
mkTile('lava', (P, r) => { const f = soft(r, 4), g = soft(r, 8), c = ['#7a1c08', '#c23a0c', '#f0701a', '#ffb13a', '#ffe48a'].map(rgb); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P(x, y, c[clamp((f(x, y) * 0.75 + g(x, y) * 0.45) * 5 - 0.6, 0, 4) | 0]); });
mkTile('tallgrass', (P, r) => { const g = rgb('#6aa94d'); for (let b = 0; b < 9; b++) { let x = 1 + r() * 14; const h = 6 + ((r() * 9) | 0), lean = (r() - 0.5) * 0.5; for (let y = 15; y > 15 - h; y--) { P(x | 0, y, g, 255, 0.62 + (15 - y) / h * 0.5 + r() * 0.1); x += lean; } } });
mkTile('reeds', (P, r) => { const g = rgb('#6f9c48'), b = rgb('#6d4526'); for (const x of [3, 6, 9, 12]) { const h = 9 + ((r() * 6) | 0); for (let y = 15; y > 15 - h; y--) P(x, y, g, 255, 0.7 + r() * 0.3); if (x % 2) for (let y = 15 - h; y < 19 - h; y++) { P(x, y, b); P(x + 1, y, b, 255, 0.8); } } });
mkTile('glowshroom', (P, r) => { const s = rgb('#cfe9df'), c = rgb('#37d6b4'), h = rgb('#b9fff0'); for (const [x, y, w] of [[5, 7, 3], [11, 10, 2]]) { for (let k = y; k < 16; k++) { P(x, k, s, 255, 0.8); } for (let a = -w; a <= w; a++) { P(x + a, y, c, 255, 0.85); if (Math.abs(a) < w) P(x + a, y - 1, c); if (Math.abs(a) < w - 1) P(x + a, y - 2, h); } P(x - 1, y - 1, h); } });
mkTile('crystal', (P, r) => { const c = ['#3b2a78', '#5a3fb0', '#7f5ee0', '#b39bff', '#efe6ff'].map(rgb); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const q = Math.abs(((x * 3 + y * 2) % 11) - 5) + Math.abs(((x * 2 - y * 3 + 48) % 13) - 6); P(x, y, c[clamp(4 - (q >> 1) + (r() < 0.12 ? 1 : 0), 0, 4)]); } });
mkTile('darkstone', (P, r) => { paintSoft(P, r, ['#2b2a38', '#343345', '#3d3c50', '#47465c'], 4, 0.05); const l = rgb('#5b5a74'); for (let i = 0; i < 16; i++) { P(i, 7, rgb('#22212d')); P(i, 15, rgb('#22212d')); P(i, 8, l, 255, 0.8); P(i, 0, l, 255, 0.8); } for (let y = 0; y < 7; y++) P(4, y, rgb('#22212d')); for (let y = 8; y < 15; y++) P(12, y, rgb('#22212d')); });
function runes(name, base, glow, hot, full) { mkTile(name, (P, r) => { PIX.darkstone && base === 'dark' && P && (() => { const s = PIX.darkstone; for (let i = 0; i < 256; i++) P(i & 15, i >> 4, [s[i * 4], s[i * 4 + 1], s[i * 4 + 2]]); })(); const g = rgb(glow), h = rgb(hot); const pts = full ? [] : [[7, 2], [8, 2], [6, 3], [9, 3], [5, 4], [10, 4], [5, 5], [10, 5], [6, 6], [9, 6], [7, 7], [8, 7], [7, 8], [8, 8], [7, 9], [8, 9], [6, 10], [9, 10], [5, 11], [10, 11], [7, 12], [8, 12], [3, 7], [12, 7], [3, 8], [12, 8]]; pts.forEach(([x, y]) => P(x, y, (x === 7 || x === 8) ? h : g)); if (full) for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const q = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); if (q < 6) P(x, y, q < 2.6 ? h : g, 255, q < 2.6 ? 1 : 1.12 - q * 0.07 + (r() - 0.5) * 0.15); } }); }
runes('hearth_side', 'dark', '#ff8a2b', '#ffe9a0'); runes('hearth_top', 'dark', '#ff8a2b', '#ffe9a0', true); runes('hearth_dead', 'dark', '#56546a', '#6f6d86');
runes('beacon_side', 'dark', '#4f6fd0', '#9fb8ff'); runes('beacon_top', 'dark', '#394a86', '#5a74c4', true); runes('beacon_lit', 'dark', '#6fd8ff', '#f2ffff', true);
runes('watch_side', 'dark', '#46d6c0', '#d6fff6'); runes('watch_top', 'dark', '#46d6c0', '#d6fff6', true);
mkTile('nest', (P, r) => { paintSoft(P, r, ['#1b1626', '#251d36', '#312548'], 4); const g = rgb('#a55cff'), h = rgb('#ecd4ff'); for (const [x, y] of [[4, 4], [11, 3], [7, 9], [12, 11], [3, 12]]) { P(x, y, h); P(x + 1, y, g); P(x, y + 1, g); P(x - 1, y, g, 255, 0.6); P(x, y - 1, g, 255, 0.6); } });
mkTile('lantern', P => { const k = rgb('#33303c'), g = rgb('#ffb648'), h = rgb('#fff2b8'); for (let y = 2; y < 16; y++) for (let x = 4; x < 12; x++) P(x, y, (y < 5 || y > 13 || x === 4 || x === 11) ? k : (x > 5 && x < 10 && y > 6 && y < 12) ? h : g); });
mkTile('ladder', P => { const a = rgb('#a77a45'), d = rgb('#6d4a26'); for (let y = 0; y < 16; y++) { P(2, y, a); P(3, y, d); P(12, y, a); P(13, y, d); } for (const y of [2, 6, 10, 14]) for (let x = 2; x < 14; x++) { P(x, y, a); P(x, y + 1, d); } });
function door(top) { return (P, r) => { paintPlanks(P, r, '#a9723c'); const d = rgb('#5b3a1c'), k = rgb('#2f2c33'); for (let y = 0; y < 16; y++) { P(0, y, d); P(15, y, d); P(8, y, d, 255, 1.2); } for (let x = 0; x < 16; x++) P(x, top ? 0 : 15, d); if (top) for (let y = 4; y < 10; y++) for (let x = 3; x < 13; x++) if (x !== 7 && x !== 8) P(x, y, rgb(y === 4 || y === 9 || x === 3 || x === 12 ? '#5b3a1c' : '#9fd4e6'), 255); if (!top) { P(12, 2, k); P(12, 3, k); P(12, 4, k); for (let x = 1; x < 6; x++) P(x, 10, k); } }; }
mkTile('door_top', door(true)); mkTile('door_bottom', door(false));
mkTile('farmland', (P, r) => { const a = rgb('#5c3a24'), b = rgb('#7a5236'); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P(x, y, (y % 4) < 2 ? b : a, 255, 0.92 + r() * 0.14); });
[0, 1, 2, 3].forEach(s => mkTile('wheat' + s, (P, r) => { const g = rgb(s < 3 ? '#6fae3f' : '#d9a83c'), e = rgb('#f1cf62'); for (let x = 1; x < 16; x += 2) { const h = [4, 7, 11, 13][s] + ((r() * 3) | 0) - 1; for (let y = 15; y > 15 - h; y--) P(x, y, g, 255, 0.75 + r() * 0.3); if (s > 1) for (let k = 0; k < 4; k++) { P(x, 16 - h + k, s === 3 ? e : g); P(x + (k % 2 ? 1 : -1), 16 - h + k, s === 3 ? e : g, 255, 0.85); } } }));
function bush(ripe) { return (P, r) => { const c = ['#2f6b34', '#3c8040', '#4d964d'].map(rgb), b = rgb('#e2334f'), h = rgb('#ffb3bd'); for (let y = 4; y < 16; y++) for (let x = 1; x < 15; x++) { const q = (x - 7.5) ** 2 / 46 + (y - 10) ** 2 / 34; if (q < 1 && r() > 0.12) P(x, y, c[(r() * 3) | 0]); } if (ripe) for (const [x, y] of [[4, 8], [9, 6], [11, 10], [6, 12], [8, 9]]) { P(x, y, b); P(x + 1, y, b); P(x, y + 1, b); P(x + 1, y + 1, b, 255, 0.8); P(x, y, h); } }; }
mkTile('berry_bush', bush(true)); mkTile('berry_bare', bush(false));
mkTile('bed_top', (P, r) => { fillNoise(P, r, '#4469b8', 0.05); for (let x = 0; x < 16; x++) { for (let y = 0; y < 4; y++) P(x, y, rgb('#eceae4'), 255, 0.95 + r() * 0.06); P(x, 5, rgb('#f2c14e')); P(x, 12, rgb('#f2c14e')); } });
mkTile('bed_side', (P, r) => { fillNoise(P, r, '#3a5aa2', 0.05); for (let x = 0; x < 16; x++) for (let y = 13; y < 16; y++) P(x, y, rgb('#8a6232')); });
mkTile('mossy', (P, r) => { const s = PIX.cobble; for (let i = 0; i < 256; i++) P(i & 15, i >> 4, [s[i * 4], s[i * 4 + 1], s[i * 4 + 2]]); const f = soft(r, 4); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (f(x, y) + r() * 0.3 > 0.72) P(x, y, rgb('#587f45'), 255, 0.8 + r() * 0.35); });
mkTile('clay', (P, r) => paintSoft(P, r, ['#9aa3b4', '#a4adbd', '#aeb7c6'], 3, 0.03));
mkTile('bricks', (P, r) => { const c = rgb('#a5503d'), m = rgb('#c9b8a6'); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const row = y >> 2, seam = y % 4 === 3 || (x + (row % 2) * 4) % 8 === 7; P(x, y, seam ? m : c, 255, seam ? 0.85 : 0.88 + ((((x + (row % 2) * 4) >> 3) + row) % 3) * 0.08 + r() * 0.06); } });
[['red', '#b8353a'], ['yellow', '#e8bd3a'], ['blue', '#3f62b8'], ['green', '#4f8a3e'], ['purple', '#8147b0'], ['black', '#2b2c34'], ['orange', '#e07a2c'], ['pink', '#e58cb0']].forEach(([n, c]) => mkTile('wool_' + n, (P, r) => { fillNoise(P, r, c, 0.05); const k = rgb(c); for (let i = 0; i < 22; i++) { const x = (r() * 16) | 0, y = (r() * 16) | 0; P(x, y, k, 255, 0.84); P((x + 1) % 16, (y + 1) % 16, k, 255, 0.84); } }));
mkTile('flower_blue', flower('#5b7cf0', '#f7f0c0'));
mkTile('deadbush', (P, r) => { const c = rgb('#86643c'); for (const [dx, h] of [[-0.6, 9], [0.5, 10], [0.1, 12], [-0.25, 11], [0.8, 7]]) { let x = 7.5; for (let y = 15; y > 15 - h; y--) { P(x | 0, y, c, 255, 0.75 + r() * 0.4); x += dx; } } });
mkTile('spikes', P => { const a = rgb('#c9ced6'), b = rgb('#7d8590'); for (const x of [2, 7, 12]) for (let k = 0; k < 11; k++) { const w = k / 4; for (let q = -w; q <= w; q++) P(Math.round(x + q), 5 + k, q < 0 ? a : b); } });

// ---- remake: item sprites ----
const dither = (name, rows, pal) => sprite(name, rows, pal);
sprite('seeds', ['', '', '', '', '....gg..........', '....gG...gg.....', '.........gG.....', '......gg........', '......gG....gg..', '...gg.......gG..', '...gG...gg......', '........gG......'], { g: '#8dbd4a', G: '#5c8430' });
sprite('wheat', ['', '..........yy....', '.........yYy.y..', '........yYy.yy..', '.......yYy.yY...', '......yYy.yY....', '.....gYy.yY.....', '....g.y.yY......', '...g...gy.......', '..g...g.........', '.g...g..........', '....g...........'], { y: '#f0cd5e', Y: '#c8952f', g: '#a08a3a' });
sprite('bread', ['', '', '', '', '.......KKKKK....', '....KKKbbbbbK...', '..KKbbBbbBbbbK..', '.KbbBbbBbbBbbK..', '.KbbbbbbbbbbcK..', '.KccccccccccK...', '..KKKKKKKKKK....'], { K: '#5a3413', b: '#d99a48', B: '#f3cd8a', c: '#a86a2a' });
sprite('berries', ['', '', '......gg........', '.....gGg.gg.....', '......g.gG......', '....RRRg........', '...RrLrR.RRR....', '...RrrrRRrLrR...', '....RRR.RrrrR...', '......RRRRRR....', '.....RrLrR......', '.....RrrrR......', '......RRR.......'], { R: '#7e1430', r: '#e2334f', L: '#ffb3bd', g: '#4d964d', G: '#2f6b34' });
sprite('ember', ['', '', '.......OO.......', '......OoOO......', '.....OoyoO......', '....OOyyooO.....', '....OoyWyoO.....', '...OooWWyyoO....', '...OoyWWWyoO....', '...OoyyWWyoO....', '....OoyyyoO.....', '.....OOooO......', '.......OO.......'], { O: '#a8300c', o: '#ff7a1f', y: '#ffc94d', W: '#fff6cf' });
sprite('bow', ['', '....HHHH........', '...Hhhhh HH.....', '........HhhH....', '....s.....HhH...', '.....s.....Hh...', '......s....HhH..', '.......s....HhH.', '........s...HhH.', '.........s..HhH.', '..........s..Hh.', '...........s.Hh.', '............sHh.', '.............H..'].map(r => r.replace(' ', 'h')), { H: '#4a3118', h: '#a3743d', s: '#e8e6dc' });
sprite('arrow', ['', '', '...........LLL..', '...........mLL..', '..........hm.L..', '.........hH.....', '........hH......', '.......hH.......', '......hH........', '.w...hH.........', '.ww.hH..........', '..wwH...........', '...www..........', '....ww..........'], { L: '#e9edf0', m: '#aab0b5', h: '#a3743d', H: '#5a3c1f', w: '#f4f4f4' });
PIX.golden_apple = new Uint8ClampedArray(PIX.apple); for (let i = 0; i < 1024; i += 4) { const d = PIX.golden_apple; if (d[i] > d[i + 1] * 1.6) { const l = d[i] / 255; d[i] = 255 * Math.min(1, l * 1.1); d[i + 1] = 205 * l; d[i + 2] = 60 * l; } }
sprite('emberblade', SHAPES.sword, { M: '#7a1c08', m: '#ff8a2b', L: '#fff0a8', h: '#3d3c50', H: '#22212d' });
sprite('leather', ['', '', '...KKK....KKK...', '...KllKKKKllK...', '....KllllllK....', '...KllLllLllK...', '...KlllllllLK...', '..KllLlllllllK..', '..KlllllLllllK..', '...KllKKKKllK...', '...KKK....KKK...'], { K: '#5a3016', l: '#b06c38', L: '#c98a52' });
const VEST = ['', '', '..KKKK....KKKK..', '..KllmK..KllmK..', '..KlmmmKKmmmmK..', '..KKmmmmmmmmKK..', '...KlmmmmmmmK...', '...KlmmmmmmmK...', '...KlmmmmmmmK...', '...KlmmmmmmmK...', '...KlmmmmmmmK...', '...KKKKKKKKKK...'];
sprite('vest_leather', VEST, { K: '#4a2711', l: '#cf9259', m: '#a4622f' }); sprite('vest_iron', VEST, { K: '#5c6066', l: '#ffffff', m: '#c6cbd0' }); sprite('vest_diamond', VEST, { K: '#13756b', l: '#d8fffb', m: '#4fdcd2' });
function charmSprite(name, c, l, core) { sprite(name, ['......kk........', '....kk..kk......', '...k......k.....', '...k......k.....', '....k....k......', '.....k..k.......', '......kk........', '....GGGGGG......', '...GccccccG.....', '...GclLcccG.....', '...GcLL**cG.....', '...Gcc**ccG.....', '....GccccG......', '.....GGGG.......'], { k: '#c39a1c', G: '#a77d10', c, l, L: '#ffffff', '*': core }); }
charmSprite('charm_feather', '#7db8ee', '#d4ecff', '#ffffff'); charmSprite('charm_swift', '#4fbf6a', '#c8ffd4', '#eaffc0'); charmSprite('charm_miner', '#8a7a68', '#d8c8b0', '#f0c62e'); charmSprite('charm_heart', '#d23a4e', '#ffb3bd', '#ffe0e4');
sprite('feather', ['', '............ww..', '..........wwWw..', '.........wWWw...', '........wWWWw...', '.......wWWWw....', '......wWWWw.....', '.....wWWWw......', '.....wWWw.......', '....wWww........', '....kw..........', '...k............', '..k.............'], { w: '#c9d2da', W: '#ffffff', k: '#8d959c' });
sprite('raw_bird', LEG, { P: '#b0755c', p: '#f3bfa5', w: '#ffe6d6', B: '#e9e2d1', W: '#fbf8ef' }); sprite('cooked_bird', LEG, { P: '#6b3a12', p: '#c98336', w: '#f0be72', B: '#e9e2d1', W: '#fbf8ef' });
sprite('clay_ball', ['', '', '', '', '.....KKKK.......', '....KlllmK......', '...KllmmmmK.....', '...KlmmmmmK.....', '...KmmmmmdK.....', '....KmmddK......', '.....KKKK.......'], { K: '#6d7588', l: '#ccd3de', m: '#a4adbd', d: '#8a93a5' });
sprite('brick', ['', '', '', '', '', '.....KKKKKKKKK..', '....KllllllmK...', '...KlmmmmmmdK...', '..KmmmmmmmdK....', '..KKKKKKKKK.....'], { K: '#5e2417', l: '#d98068', m: '#a5503d', d: '#86392a' });
sprite('berry_pie', ['', '', '', '', '....KKKKKKKK....', '..KKbRbbRbbbKK..', '.KbbbbRbbRbRbbK.', '.KbRbbbbbbbbbbK.', '..KKKKKKKKKKKK..', '..KccccccccccK..', '...KKKKKKKKKK...'], { K: '#6b3a12', b: '#eebb6a', R: '#d22f52', c: '#c98336' });
sprite('hoe', ['', '', '.....MMMMMM.....', '....MLmmmmHM....', '....MM...Hh.....', '........Hh......', '.......Hh.......', '......Hh........', '.....Hh.........', '....Hh..........', '...Hh...........', '..Hh............'], Object.assign({}, HANDLE, IRON));
sprite('stew', ['', '', '', '', '', '..KKKKKKKKKKKK..', '.KrrroorrgrrrrK.', '.KKrrrrorrrrrKK.', '.KwwKKKKKKKKwdK.', '..KwwwwwwwwddK..', '...KwwwwwwddK...', '....KKKKKKKK....'], { K: '#3a2512', r: '#b5532b', o: '#f0a040', g: '#6fae3f', w: '#a87844', d: '#7d5730' });

// ---------------- items ----------------
const I = {};
function item(id, o) { I[id] = Object.assign({ id, stack: 64 }, o); }
item(STICK, { name: 'Stick', tile: 'stick', fuel: 2.5 }); item(COAL, { name: 'Coal', tile: 'coal', fuel: 40 }); item(IRON_INGOT, { name: 'Iron Ingot', tile: 'iron_ingot' }); item(GOLD_INGOT, { name: 'Gold Ingot', tile: 'gold_ingot' }); item(DIAMOND, { name: 'Diamond', tile: 'diamond' });
item(APPLE, { name: 'Apple', tile: 'apple', food: [4, 2.4] }); item(RAW_PORK, { name: 'Raw Pork', tile: 'raw_pork', food: [3, 1.8] }); item(COOKED_PORK, { name: 'Roast Pork', tile: 'cooked_pork', food: [8, 12.8] });
item(RAW_MUTTON, { name: 'Raw Mutton', tile: 'raw_mutton', food: [2, 1.2] }); item(COOKED_MUTTON, { name: 'Roast Mutton', tile: 'cooked_mutton', food: [6, 9.6] }); item(ROTTEN_FLESH, { name: 'Hollow Dust', tile: 'rotten_flesh', food: [2, 0.4] }); item(STRING, { name: 'String', tile: 'string' });
item(SEEDS, { name: 'Wheat Seeds', tile: 'seeds' }); item(WHEAT, { name: 'Wheat', tile: 'wheat' }); item(BREAD, { name: 'Bread', tile: 'bread', food: [5, 6] }); item(BERRIES, { name: 'Berries', tile: 'berries', food: [2, 1.2] });
item(EMBER, { name: 'Ember', tile: 'ember', glow: true, fuel: 160 }); item(BOW, { name: 'Bow', tile: 'bow', stack: 1, dur: 300 }); item(ARROW, { name: 'Arrow', tile: 'arrow' }); item(GOLDEN_APPLE, { name: 'Golden Apple', tile: 'golden_apple', food: [6, 12], heal: 12 });
item(LEATHER, { name: 'Leather', tile: 'leather' }); item(FEATHER, { name: 'Feather', tile: 'feather' }); item(RAW_BIRD, { name: 'Raw Moorhen', tile: 'raw_bird', food: [2, 1.2] }); item(COOKED_BIRD, { name: 'Roast Moorhen', tile: 'cooked_bird', food: [6, 7.2] });
item(CLAY_BALL, { name: 'Clay Lump', tile: 'clay_ball' }); item(BRICK, { name: 'Brick', tile: 'brick' }); item(BERRY_PIE, { name: 'Berry Pie', tile: 'berry_pie', food: [8, 9] }); item(STEW, { name: "Hunter's Stew", tile: 'stew', food: [10, 16], stack: 16 });
item(VEST_LEATHER, { name: 'Leather Vest', tile: 'vest_leather', stack: 1, armor: 0.2, dur: 160 }); item(VEST_IRON, { name: 'Iron Plate', tile: 'vest_iron', stack: 1, armor: 0.4, dur: 380 }); item(VEST_DIAMOND, { name: 'Diamond Plate', tile: 'vest_diamond', stack: 1, armor: 0.58, dur: 1100 });
item(CHARM_FEATHER, { name: 'Feather Charm', tile: 'charm_feather', stack: 1, charm: 'feather', note: 'No fall damage' }); item(CHARM_SWIFT, { name: 'Swift Charm', tile: 'charm_swift', stack: 1, charm: 'swift', note: 'Run 20% faster' });
item(CHARM_MINER, { name: "Miner's Charm", tile: 'charm_miner', stack: 1, charm: 'miner', note: 'Dig 50% faster' }); item(CHARM_HEART, { name: 'Heart Charm', tile: 'charm_heart', stack: 1, charm: 'heart', note: 'Slowly heal all the time' });
const MAT_NAMES = ['Wooden', 'Stone', 'Iron', 'Diamond'], TYPE_NAMES = ['Pickaxe', 'Axe', 'Shovel', 'Sword'];
const TOOL_SPEED = [2.4, 4, 6, 8.5], TOOL_DUR = [60, 132, 260, 1562], SWORD_DMG = [4, 5, 6.5, 8];
for (let m = 0; m < 4; m++) for (let t = 0; t < 4; t++) {
  const kind = ['pick', 'axe', 'shovel', 'sword'][t], dmg = t === 3 ? SWORD_DMG[m] : t === 1 ? SWORD_DMG[m] - 1 : t === 0 ? m + 2 : m + 1.5;
  item(toolId(m, t), { name: MAT_NAMES[m] + ' ' + TYPE_NAMES[t], tile: TOOL_MATS[m][0] + '_' + kind, stack: 1, tool: { type: kind, tier: m + 1, speed: TOOL_SPEED[m], dur: TOOL_DUR[m], dmg }, dur: TOOL_DUR[m], fuel: m === 0 ? 5 : 0 });
}
item(EMBERBLADE, { name: 'Emberblade', tile: 'emberblade', stack: 1, glow: true, tool: { type: 'sword', tier: 5, speed: 8, dur: 2200, dmg: 11, fire: true }, dur: 2200, note: 'Sets the Hollow alight' });
item(HOE, { name: 'Hoe', tile: 'hoe', stack: 1, tool: { type: 'hoe', tier: 2, speed: 1, dur: 200, dmg: 2 }, dur: 200, note: 'Turns grass and dirt into farmland' });
function isBlock(id) { return id > 0 && id < 256; }
function nameOf(id) { return isBlock(id) ? (B[id] ? B[id].name : '?') : (I[id] ? I[id].name : '?'); }
function maxStack(id) { return isBlock(id) ? 64 : (I[id] ? I[id].stack : 64); }
function fuelOf(id) { return isBlock(id) ? (B[id].fuel || 0) : (I[id] ? I[id].fuel || 0 : 0); }
const NOTES = { [HEARTH]: 'The heart of your haven. Set it down where you want to live', [SPIKES]: 'Hurts anything that walks over it', [WATCHLIGHT]: 'Fires at the Hollow within 11 blocks', [BED]: 'Sleep through the night', [STONE_BRICK]: 'Too tough for the Hollow to dig through', [BRICKS]: 'Too tough for the Hollow to dig through', [LANTERN]: 'The brightest light', [EMBER]: 'Feeds the hearth and wakes the beacons', [SEEDS]: 'Plant on farmland', [WHEAT]: 'Bake bread, or feed animals so they have young', [SAPLING]: 'Grows into a tree', [BERRY_BUSH]: 'Regrows berries' };
function noteOf(id) { return NOTES[id] || (I[id] && I[id].note) || (I[id] && I[id].food ? 'Food: ' + I[id].food[0] / 2 + ' loaves' : ''); }

// ---------------- recipes ----------------
const RECIPES = [], ANYLOG = [LOG, BIRCH_LOG, PINE_LOG], STONES = [COBBLE, MOSSY];
function shaped(pattern, key, out, n = 1) { RECIPES.push({ pattern, key, out, n }); }
function shapeless(items, out, n = 1) { RECIPES.push({ items, out, n }); }
ANYLOG.forEach(l => shapeless([l], PLANKS, 4));
shaped(['P', 'P'], { P: PLANKS }, STICK, 4); shaped(['PP', 'PP'], { P: PLANKS }, CRAFTING); shaped(['C', 'S'], { C: COAL, S: STICK }, TORCH, 4);
[PLANKS, STONES, IRON_INGOT, DIAMOND].forEach((M, m) => { shaped(['MMM', '.S.', '.S.'], { M, S: STICK }, toolId(m, 0)); shaped(['MM', 'MS', '.S'], { M, S: STICK }, toolId(m, 1)); shaped(['M', 'S', 'S'], { M, S: STICK }, toolId(m, 2)); shaped(['M', 'M', 'S'], { M, S: STICK }, toolId(m, 3)); });
shaped(['CCC', 'C.C', 'CCC'], { C: STONES }, FURNACE); shaped(['PPP', 'P.P', 'PPP'], { P: PLANKS }, CHEST);
shaped(['.TS', 'T.S', '.TS'], { T: STICK, S: STRING }, BOW); shaped(['C', 'S', 'F'], { C: STONES, S: STICK, F: [FEATHER, STRING] }, ARROW, 6);
shaped(['L.L', 'LLL', 'LLL'], { L: LEATHER }, VEST_LEATHER); shaped(['L.L', 'LLL', 'LLL'], { L: IRON_INGOT }, VEST_IRON); shaped(['L.L', 'LLL', 'LLL'], { L: DIAMOND }, VEST_DIAMOND);
shaped(['CSC', 'SCS', 'CSC'], { C: STONES, S: COAL }, HEARTH);
shaped(['WWW', 'PPP'], { W: WOOL, P: PLANKS }, BED); shaped(['PP', 'PP', 'PP'], { P: PLANKS }, DOOR); shaped(['S.S', 'SSS', 'S.S'], { S: STICK }, LADDER, 4); shaped(['PSP', 'PSP'], { P: PLANKS, S: STICK }, FENCE, 4);
shaped(['II', '.S', '.S'], { I: IRON_INGOT, S: STICK }, HOE); shaped(['WWW'], { W: WHEAT }, BREAD, 2); shaped(['BBB', 'WWW'], { B: BERRIES, W: WHEAT }, BERRY_PIE); shapeless([COOKED_PORK, BERRIES, WHEAT], STEW, 2); shapeless([COOKED_MUTTON, BERRIES, WHEAT], STEW, 2); shapeless([COOKED_BIRD, BERRIES, WHEAT], STEW, 2);
shaped(['GGG', 'GAG', 'GGG'], { G: GOLD_INGOT, A: APPLE }, GOLDEN_APPLE); shaped(['I', 'T', 'I'], { I: IRON_INGOT, T: TORCH }, LANTERN, 2); shaped(['.I.', 'III'], { I: IRON_INGOT }, SPIKES, 4);
shaped(['CEC', 'SGS', 'SSS'], { C: GLASS, E: EMBER, S: [STONE_BRICK, DARKSTONE], G: GOLD_INGOT }, WATCHLIGHT); shaped(['E', 'D', 'E'], { E: EMBER, D: toolId(3, 3) }, EMBERBLADE);
shaped(['SS', 'SS'], { S: STONE }, STONE_BRICK, 4); shaped(['SS', 'SS'], { S: SAND }, SANDSTONE, 1); shaped(['BB', 'BB'], { B: BRICK }, BRICKS); shaped(['TT', 'TT'], { T: STRING }, WOOL, 1); shaped(['CC', 'CC'], { C: CLAY_BALL }, CLAY);
[[PLANKS, PLANK_SLAB, PLANK_STAIRS], [STONE_BRICK, STONE_SLAB, STONE_STAIRS], [BRICKS, BRICK_SLAB, BRICK_STAIRS]].forEach(([m, s, t]) => { shaped(['MMM'], { M: m }, s, 6); shaped(['M..', 'MM.', 'MMM'], { M: m }, t, 6); });
[[FLOWER_RED, WOOL_RED], [FLOWER_YELLOW, WOOL_YELLOW], [FLOWER_BLUE, WOOL_BLUE], [CACTUS, WOOL_GREEN], [GLOWSHROOM, WOOL_PURPLE], [COAL, WOOL_BLACK], [CLAY_BALL, WOOL_ORANGE], [BERRIES, WOOL_PINK]].forEach(([d, w]) => shapeless([WOOL, d], w));
[[IRON_INGOT, IRON_BLOCK], [GOLD_INGOT, GOLD_BLOCK], [DIAMOND, DIAMOND_BLOCK]].forEach(([a, b]) => { shaped(['AAA', 'AAA', 'AAA'], { A: a }, b); shapeless([b], a, 9); });
const SMELT = { [SAND]: GLASS, [COBBLE]: STONE, [MOSSY]: STONE, [IRON_ORE]: IRON_INGOT, [GOLD_ORE]: GOLD_INGOT, [RAW_PORK]: COOKED_PORK, [RAW_MUTTON]: COOKED_MUTTON, [RAW_BIRD]: COOKED_BIRD, [CLAY_BALL]: BRICK, [LOG]: COAL, [BIRCH_LOG]: COAL, [PINE_LOG]: COAL };
// needs: [[ids[], count], ...] for one craft; used by the recipe book
RECIPES.forEach(r => { const m = new Map(); (r.items || r.pattern.join('').split('').filter(c => c !== '.').map(c => r.key[c])).forEach(k => { const a = Array.isArray(k) ? k : [k], s = a.join(); if (m.has(s)) m.get(s)[1]++; else m.set(s, [a, 1]); }); r.needs = [...m.values()]; r.big = r.items ? r.items.length > 4 : r.pattern.length > 2 || r.pattern[0].length > 2; });
function matchRecipe(grid, w) {
  // grid: array of stacks (w*w); returns {out,n} or null
  let minx = w, miny = w, maxx = -1, maxy = -1, count = 0;
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) if (grid[y * w + x]) { count++; minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); }
  if (!count) return null;
  const bw = maxx - minx + 1, bh = maxy - miny + 1;
  const at = (x, y) => { const s = grid[(miny + y) * w + (minx + x)]; return s ? s.id : 0; };
  for (const r of RECIPES) {
    if (r.items) {
      if (r.items.length !== count) continue;
      const need = r.items.slice(); let ok = true;
      for (let i = 0; i < grid.length && ok; i++) if (grid[i]) { const k = need.indexOf(grid[i].id); if (k < 0) ok = false; else need.splice(k, 1); }
      if (ok && !need.length) return r;
      continue;
    }
    const ph = r.pattern.length, pw = r.pattern[0].length;
    if (ph !== bh || pw !== bw) continue;
    for (const mirror of [false, true]) {
      let ok = true;
      for (let y = 0; y < ph && ok; y++) for (let x = 0; x < pw && ok; x++) {
        const ch = r.pattern[y][mirror ? pw - 1 - x : x];
        const want = ch === '.' ? 0 : r.key[ch];
        const have = at(x, y);
        if (Array.isArray(want) ? want.indexOf(have) < 0 : want !== have) ok = false;
      }
      if (ok) return r;
    }
  }
  return null;
}

// ---------------- icons ----------------
const tileCache = {};
function tileCanvas(name) { if (tileCache[name]) return tileCache[name]; const c = document.createElement('canvas'); c.width = c.height = 16; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(tinted(name)), 16, 16), 0, 0); return (tileCache[name] = c); }
function tinted(name) { return PIX[name]; }
const ICONS = {};
function iconURL(id) {
  if (ICONS[id]) return ICONS[id];
  const c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const b = isBlock(id) ? B[id] : null, flat = b && (b.shape === 'cross' || id === LADDER || id === LANTERN);
  if (b && !flat && id !== DOOR) {
    const s = 24 / 16, face = (n, m, shade, sy = 0, sh = 16, sx = 0, sw = 16) => { g.setTransform(...m); g.drawImage(tileCanvas(TILES[n]), sx, sy, sw, sh, sx, sy, sw, sh); if (shade) { g.fillStyle = 'rgba(10,8,30,' + shade + ')'; g.fillRect(sx, sy, sw, sh); } g.setTransform(1, 0, 0, 1, 0, 0); };
    const L = b.front != null ? b.front : b.tex[2], a = 21 / 16, q = 10.5 / 16, v = 22 / 16;
    const low = b.slab || id === BED ? 8 : 0;
    face(b.tex[0], [a, q, -a, q, 24, 2.5 + low * v], 0); face(L, [a, q, 0, v, 3, 13], 0.2, low, 16 - low); face(b.tex[2], [a, -q, 0, v, 24, 23.5], 0.42, low, 16 - low);
    if (b.stairs) { g.clearRect(0, 0, 48, 48); face(b.tex[0], [a, q, -a, q, 24, 13.5], 0); face(L, [a, q, 0, v, 3, 13], 0.2, 8, 8); face(b.tex[2], [a, -q, 0, v, 24, 23.5], 0.42, 8, 8); face(b.tex[0], [a, q, -a, q, 24, 2.5], 0, 0, 8); face(b.tex[2], [a, q, 0, v, 13.5, 7.75], 0.2, 0, 8); face(b.tex[2], [a, -q, 0, v, 24, 23.5], 0.42, 0, 8, 8, 8); }
  } else if (id === DOOR) { g.drawImage(tileCanvas('door_top'), 12, 0, 24, 24); g.drawImage(tileCanvas('door_bottom'), 12, 24, 24, 24); }
  else g.drawImage(tileCanvas(b ? TILES[b.tex[0]] : I[id].tile), 0, 0, 48, 48);
  return (ICONS[id] = c.toDataURL());
}
function pixelIcon(rows, pal) {
  const c = document.createElement('canvas'), w = rows[0].length, h = rows.length; c.width = w; c.height = h; const g = c.getContext('2d');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const ch = rows[y][x]; if (ch !== '.') { g.fillStyle = pal[ch]; g.fillRect(x, y, 1, 1); } }
  return c.toDataURL();
}
const HEART = ['.KK.KK.', 'KrrKrrK', 'KrlrrrK', 'KrrrrrK', '.KrrrK.', '..KrK..', '...K...'];
const HUD_ICONS = {
  heart: pixelIcon(HEART, { K: '#1a0606', r: '#e0362c', l: '#ffb3a8' }),
  heartHalf: pixelIcon(HEART.map(r => r.slice(0, 4) + r.slice(4).replace(/[rl]/g, 'e')), { K: '#1a0606', r: '#e0362c', l: '#ffb3a8', e: '#3b1513' }),
  heartEmpty: pixelIcon(HEART.map(r => r.replace(/[rl]/g, 'e')), { K: '#1a0606', e: '#3b1513' }),
};
const LOAF = ['..KKKKK..', '.KbbBbbK.', 'KbBbbBbbK', 'KbbbbbbbK', 'KBBBBBBBK', '.KKKKKKK.'];
HUD_ICONS.food = pixelIcon(LOAF, { K: '#2a1606', b: '#d79a4a', B: '#a8662a' });
HUD_ICONS.foodHalf = pixelIcon(LOAF.map(r => r.slice(0, 5) + r.slice(5).replace(/[bB]/g, 'e')), { K: '#2a1606', b: '#d79a4a', B: '#a8662a', e: '#3a2412' });
HUD_ICONS.foodEmpty = pixelIcon(LOAF.map(r => r.replace(/[bB]/g, 'e')), { K: '#2a1606', e: '#3a2412' });
HUD_ICONS.bubble = pixelIcon(['.KKK.', 'KwbbK', 'KbbbK', 'KbbbK', '.KKK.'], { K: '#1e4f9c', w: '#ffffff', b: '#8fc4ff' });
