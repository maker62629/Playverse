'use strict';
/* Data, city generation and the pieces that draw buildings and vehicles. */
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];
const hx = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), mix = (a, b, t) => { const x = hx(a), y = hx(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); }, rgba = (c, a) => { const x = hx(c); return `rgba(${x[0]},${x[1]},${x[2]},${a})`; };
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

const DIST = [   // laid out 3 x 2
  { n: 'Neon Docks', s: 'Docks', col: 0, row: 0, neon: '#25d0c0', wall: '#23343c', roof: '#2c424a', need: 40000, boss: 0, front: 'Night ferry', pay: 1400, cost: 9000, blurb: 'Container stacks and night ferries. Imports land here first.' },
  { n: 'Uptown', s: 'Uptown', col: 1, row: 0, neon: '#b48cff', wall: '#2b2745', roof: '#353055', need: 600000, boss: 0, front: 'Rooftop arcade', pay: 8000, cost: 60000, blurb: 'Glass towers and trendsetters with deep pockets.' },
  { n: 'Old Market', s: 'Market', col: 0, row: 1, neon: '#ff5a3c', wall: '#432a26', roof: '#573529', need: 16000, boss: 2, front: 'Noodle bar', pay: 900, cost: 5000, blurb: 'A maze of stalls under paper lanterns.' },
  { n: 'Circuit Row', s: 'Circuit', col: 1, row: 1, neon: '#5dea6e', wall: '#1f3a33', roof: '#28493f', need: 160000, boss: 1, front: 'Repair shop', pay: 3200, cost: 24000, blurb: 'Repair shops and chip fabs that hum all night.' },
  { n: 'Skyhook Heights', s: 'Skyhook', col: 2, row: 0, neon: '#8fd0ff', wall: '#2c3a52', roof: '#3a4b68', need: 5000000, boss: 2, front: 'Sky lounge', pay: 36000, cost: 420000, blurb: 'The sky-elevator elite. Top prices, thick patrols.' },
  { n: 'The Undercity', s: 'Undercity', col: 2, row: 1, neon: '#e6e23a', wall: '#38341f', roof: '#4a4429', need: 80000, boss: 1, front: 'Go-kart den', pay: 1900, cost: 13000, blurb: 'Low roofs, dark alleys, few patrols.' },
];
const GANGS = [{ n: 'Velvet Static', boss: 'Madame Lux', c: '#c57bff' }, { n: 'Chrome Jackals', boss: 'Gearjaw', c: '#ffa53c' }, { n: 'Ninth Lantern', boss: 'Old Wen', c: '#ff5577' }];
const G_ = (a) => `<svg class="i" viewBox="0 0 32 32">${a}</svg>`;
const GOODS = [
  { n: 'Holo-Stickers', base: 14, depth: 260, t: 1, c: '#ff5fa8', i: G_('<path d="M5 7l14-3 8 8-3 15-16 1z" fill="#ff5fa8"/><path d="M19 4l1 9 7-1z" fill="#ffc3de"/><path d="M13 13l2 4 4 .4-3 3 1 4-4-2-3.500 2 .8-4-3-3 4-.4z" fill="#fff"/>') },
  { n: 'Imported Snacks', base: 40, depth: 186, t: 1, c: '#ffb02e', i: G_('<path d="M8 4h16l-1 4 2 16-2 4H9l-2-4L9 8z" fill="#ffb02e"/><path d="M8 4h16l-1 4H9zM9 28h14l1-3H8z" fill="#d96f12"/><circle cx="16" cy="16" r="5" fill="#fff2c4"/><path d="M13 16h6M16 13v6" stroke="#d96f12" stroke-width="2"/>') },
  { n: 'Bootleg Arcade Carts', base: 110, depth: 130, t: 1, c: '#3bb4ff', i: G_('<path d="M6 5h20v22h-4v-4H10v4H6z" fill="#3b5bd6"/><path d="M10 8h12v9H10z" fill="#aee9ff"/><path d="M12 11h2v4h-2zM17 10h3v3h-3z" fill="#e6336b"/><path d="M12 20h8" stroke="#9db1ff" stroke-width="2"/>') },
  { n: 'Forbidden Comics', base: 320, depth: 93, t: 2, c: '#ff6a4d', i: G_('<path d="M6 5l18-1 2 23-18 1z" fill="#ff6a4d"/><path d="M8 10l15-1 .4 5-15 1z" fill="#fff"/><path d="M11 18l3 2 2-3 1 3 4-1-2 3 2 3-4-1-2 2-1-3-4 1 2-3z" fill="#ffe04a"/>') },
  { n: 'Vintage Synth Tapes', base: 520, depth: 81, t: 2, c: '#c47dff', i: G_('<rect x="3" y="7" width="26" height="18" rx="2" fill="#5a3a86"/><rect x="6" y="10" width="20" height="8" fill="#ffd27a"/><circle cx="11" cy="14" r="2.500" fill="#fff"/><circle cx="21" cy="14" r="2.500" fill="#fff"/><path d="M9 25l2-4h10l2 4z" fill="#3c2360"/>') },
  { n: 'Rare Sneakers', base: 900, depth: 68, t: 2, c: '#f04545', i: G_('<path d="M3 13l7-3 5 5 10 3c3 1 4 3 4 6H3z" fill="#f04545"/><path d="M3 22h26v3H3z" fill="#fff"/><path d="M11 12l3-2M13 14l3-2" stroke="#fff" stroke-width="1.500"/><path d="M5 18c5 2 9 0 12-1" stroke="#fff" stroke-width="2" fill="none"/>') },
  { n: 'Banned Board Games', base: 2400, depth: 56, t: 3, c: '#4cc27a', i: G_('<path d="M4 9h24v18H4z" fill="#2f8f5b"/><path d="M4 9l4-4h16l4 4z" fill="#63cf8f"/><rect x="8" y="13" width="9" height="9" rx="1.500" fill="#fff"/><circle cx="10.500" cy="15.500" r="1.200"/><circle cx="14.500" cy="19.500" r="1.200"/><path d="M22 22c-3 0-3-2-1.500-4a2 2 0 1 1 3 0C25 20 25 22 22 22z" fill="#ffd84a"/>') },
  { n: 'Starship Props', base: 6000, depth: 45, t: 3, c: '#7fd3e6', i: G_('<path d="M16 2c5 5 6 12 5 18H11C10 14 11 7 16 2z" fill="#dbe7ee"/><circle cx="16" cy="11" r="3" fill="#3b9ad6"/><path d="M11 15l-5 7 5-1zM21 15l5 7-5-1z" fill="#e6533b"/><path d="M13 21h6l-3 9z" fill="#ffb02e"/>') },
  { n: 'Lost Robot Plushies', base: 15000, depth: 36, t: 4, c: '#f2a3c4', i: G_('<rect x="7" y="6" width="18" height="13" rx="5" fill="#f2a3c4"/><circle cx="12.500" cy="12" r="2.200" fill="#3a2436"/><circle cx="19.500" cy="12" r="2.200" fill="#3a2436"/><rect x="10" y="19" width="12" height="9" rx="4" fill="#d87fa6"/><path d="M16 6V3" stroke="#d87fa6" stroke-width="2"/><circle cx="16" cy="3" r="1.800" fill="#ffe04a"/>') },
  { n: 'Prototype Hover-Skates', base: 40000, depth: 27, t: 4, c: '#7ef0c8', i: G_('<path d="M8 4h9l1 10 8 3v5H7z" fill="#e8eef2"/><path d="M8 4h9l.4 4H8z" fill="#7a5cff"/><path d="M6 22h21l-2 3H8z" fill="#7a5cff"/><path d="M8 28h4M15 28h4M22 28h4" stroke="#4fe3b4" stroke-width="2.500" stroke-linecap="round"/>') },
];
const TIER = [0, 0, 12000, 160000, 1500000];
const MOD = [
  [.75, .70, 1.05, 1.20, .95, 1.10, .85, .72, 1.15, 1.00], [1.30, 1.25, 1.30, .95, 1.20, 1.35, 1.15, 1.05, 1.35, 1.25], [.80, .95, .75, 1.00, .80, .75, 1.25, 1.10, .80, .90],
  [1.10, 1.05, .78, 1.30, .72, 1.00, .80, 1.35, 1.00, .78], [1.20, 1.35, 1.15, 1.10, 1.30, 1.20, 1.30, 1.25, 1.20, 1.40], [1.00, .80, 1.25, .72, 1.05, .85, .75, .90, .75, 1.10]].map(r => r.map(v => 1 + (v - 1) * .7));
const RUSH = ['A sticker craze hits', 'A snack streamer is live in', 'Retro arcade night in', 'Comic-con pops up in', 'Synthwave festival in', 'Sneaker drop in', 'Board game bar opens in', 'Sci-fi shoot needs props in', 'Plushie parade in', 'Hover-skate race tonight in'];
const CARS = [
  { n: 'Moped', cap: 16, v: 335, acc: 560, seen: .75, hit: .6, cost: 0, l: 30, w: 14, k: 'bike', c: '#f3c33c', d: 'Tiny, nimble, slips down any alley.' },
  { n: 'Rust Bucket', cap: 36, v: 350, acc: 520, seen: 1, hit: 1, cost: 4500, l: 46, w: 24, k: 'car', c: '#c0603a', d: 'Twice the room and mostly held together.' },
  { n: 'Night Courier', cap: 60, v: 445, acc: 760, seen: .85, hit: 1.1, cost: 45000, l: 48, w: 24, k: 'sport', c: '#2f8fd0', d: 'The fastest getaway in the city.' },
  { n: 'Cargo Van', cap: 130, v: 340, acc: 460, seen: 1.2, hit: 1.6, cost: 180000, l: 58, w: 28, k: 'van', c: '#e8e2d2', d: 'Real capacity. Patrols look twice.' },
  { n: 'Box Truck', cap: 280, v: 320, acc: 400, seen: 1.4, hit: 2.4, cost: 1300000, l: 78, w: 32, k: 'truck', c: '#d8622a', d: 'Huge hauls, and it wins every shove.' },
  { n: 'Hover Hauler', cap: 460, v: 430, acc: 640, seen: .9, hit: 2.2, cost: 9000000, l: 74, w: 34, k: 'hover', c: '#5ce0c6', d: 'Floats, whispers, carries everything.' },
];
const MODS = [
  { id: 'nitro', n: 'Nitro tank', max: 3, cost: l => 900 * 7 ** l, d: 'Longer, stronger boosts.' }, { id: 'tyre', n: 'Grip tyres', max: 3, cost: l => 700 * 7 ** l, d: 'Sharper turning and pull-away.' },
  { id: 'paint', n: 'Matte paint', max: 3, cost: l => 1500 * 8 ** l, d: 'Patrols take longer to notice you.' }, { id: 'racks', n: 'Hidden racks', max: 3, cost: l => 2000 * 8 ** l, d: '+15% cargo room each.' }, { id: 'radar', n: 'Patrol radar', max: 1, cost: () => 6000, d: 'Shows patrols and their lights on the minimap.' }];
const RUNNERS = [{ n: 'Pip', cost: 9000, cap: 14 }, { n: 'Marisol', cost: 90000, cap: 34 }, { n: 'Rook', cost: 900000, cap: 80 }, { n: 'Zero-Day', cost: 7000000, cap: 170 }];

/* ================= the map: 15 x 10 blocks ================= */
const PX = 360, PY = 312, NX = 15, NY = 10, WW = PX * NX, WH = PY * NY, SW = i => i % 5 === 0 ? 124 : 92;
const dAt = (x, y) => { const c = clamp(Math.floor(x / (PX * 5)), 0, 2), r = clamp(Math.floor(y / (PY * 5)), 0, 1); return DIST.findIndex(d => d.col === c && d.row === r); };
const POSTS = DIST.map(d => ({ x: (d.col * 5 + 2.5) * PX, y: (d.row * 5 + 2.5) * PY }));
const BLOCKS = [], SIGNS = ['NOODLES', 'ARCADE', 'HOTEL', 'TAPES', 'PAWN', 'RAMEN', 'KARAOKE', 'SODA', 'PIXEL', 'LUCKY 9', 'OPEN', 'BOWL', 'TOYS', 'DINER'];
(function build() {
  const R = rng(90210);
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const x0 = i * PX + SW(i) / 2 + 13, x1 = (i + 1) * PX - SW(i + 1) / 2 - 13, y0 = j * PY + SW(j) / 2 + 13, y1 = (j + 1) * PY - SW(j + 1) / 2 - 13, d = dAt((x0 + x1) / 2, (y0 + y1) / 2), D = DIST[d], b = { i, j, x0, y0, x1, y1, d, k: 'b', bs: [] }; BLOCKS.push(b);
    const w = x1 - x0, h = y1 - y0, add = (x, y, w, h, z, o) => b.bs.push(Object.assign({ x, y, w, h, z, d, wall: mix(D.wall, '#000000', R() * .22), roof: mix(D.roof, D.neon, R() * .1), lit: R() < .75, s: R() }, o));
    if (i % 5 === 2 && j % 5 === 2) { b.k = 'post'; continue; }
    if (R() < .07) { b.k = 'park'; b.trees = Array.from({ length: 9 }, () => [x0 + 14 + R() * (w - 28), y0 + 14 + R() * (h - 28), 13 + R() * 13]); continue; }
    if (d === 0) { if (R() < .55) { const cols = ['#b5472f', '#2e7f8c', '#c99a32', '#43618c', '#7d8a86']; const cw = 62, ch = 25, nx = 3, ny = 5; for (let a = 0; a < nx; a++) for (let c = 0; c < ny; c++) if (R() < .8) add(x0 + 8 + a * (w - 16 - cw) / (nx - 1), y0 + 6 + c * (h - 12 - ch) / (ny - 1), cw, ch, R() < .4 ? 44 : 24, { roof: cols[R() * 5 | 0], wall: '#1f2a30', box: 1 }); } else if (R() < .5) { add(x0, y0, w, h * .4, 62); add(x0, y0 + h * .62, w, h * .38, 54); } else add(x0, y0, w, h, 70); }
    else if (d === 1) { if (R() < .5) add(x0, y0, w, h, 120 + R() * 70); else { const g = 46, t = .4 + R() * .15; add(x0, y0, (w - g) * t, h, 100 + R() * 90); add(x0 + (w - g) * t + g, y0, (w - g) * (1 - t), h, 80 + R() * 80); } }
    else if (d === 2) { const nx = 2 + (R() < .55), ny = 2, g = 44; for (let a = 0; a < nx; a++) for (let c = 0; c < ny; c++) { const bw = (w - g * (nx - 1)) / nx, bh = (h - g) / 2; add(x0 + a * (bw + g), y0 + c * (bh + g), bw, bh, 28 + R() * 30, { awn: R() < .7 }); } }
    else if (d === 3) { const g = 46; if (R() < .5) { add(x0, y0, w, (h - g) / 2, 60 + R() * 50); add(x0, y0 + (h + g) / 2, w * .45, (h - g) / 2, 50 + R() * 40); add(x0 + w * .45 + g, y0 + (h + g) / 2, w * .55 - g, (h - g) / 2, 60 + R() * 40); } else { add(x0, y0, (w - g) / 2, h, 60 + R() * 50); add(x0 + (w + g) / 2, y0, (w - g) / 2, h, 60 + R() * 50); } }
    else if (d === 4) { if (R() < .6) { const p = 26; add(x0 + p, y0 + p, w - p * 2, h - p * 2, 140 + R() * 70); } else { add(x0, y0, w, h * .36, 90 + R() * 50); add(x0 + w * .56, y0 + h * .36 + 46, w * .44, h * .64 - 46, 130 + R() * 60); } }
    else { const g = 42, nx = 3, ny = 2; for (let a = 0; a < nx; a++) for (let c = 0; c < ny; c++) if (R() < .74) { const bw = (w - g * 2) / 3, bh = (h - g) / 2; add(x0 + a * (bw + g), y0 + c * (bh + g), bw, bh, 22 + R() * 26); } }
    const big = b.bs.filter(q => q.w > 60 && q.h > 50 && !q.box); if (big.length && R() < .42) big[R() * big.length | 0].sign = SIGNS[R() * SIGNS.length | 0];
  }
})();
const blockAt = (x, y) => { const i = Math.floor(x / PX), j = Math.floor(y / PY); return i < 0 || j < 0 || i >= NX || j >= NY ? null : BLOCKS[j * NX + i]; };
function nearBlocks(x, y, r, fn) { for (let j = Math.max(0, Math.floor((y - r) / PY)); j <= Math.min(NY - 1, Math.floor((y + r) / PY)); j++) for (let i = Math.max(0, Math.floor((x - r) / PX)); i <= Math.min(NX - 1, Math.floor((x + r) / PX)); i++) fn(BLOCKS[j * NX + i]); }
/* push a circle out of the buildings; returns how hard it hit */
function collide(o, r) {
  let hit = 0; nearBlocks(o.x, o.y, r + 4, b => { for (const q of b.bs) { const cx = clamp(o.x, q.x, q.x + q.w), cy = clamp(o.y, q.y, q.y + q.h); let dx = o.x - cx, dy = o.y - cy, d2 = dx * dx + dy * dy; if (d2 >= r * r) continue; if (d2 < .01) { const l = o.x - q.x, R = q.x + q.w - o.x, t = o.y - q.y, B = q.y + q.h - o.y, m = Math.min(l, R, t, B); if (m === l) o.x = q.x - r; else if (m === R) o.x = q.x + q.w + r; else if (m === t) o.y = q.y - r; else o.y = q.y + q.h + r; hit = 60; continue; } const d = Math.sqrt(d2); dx /= d; dy /= d; o.x = cx + dx * r; o.y = cy + dy * r; const vn = o.vx * dx + o.vy * dy; if (vn < 0) { hit = Math.max(hit, -vn); o.vx -= dx * vn * 1.25; o.vy -= dy * vn * 1.25; } } });
  const a = o.x, c = o.y; o.x = clamp(o.x, -26, WW + 26); o.y = clamp(o.y, -26, WH + 26); if (o.x !== a) o.vx *= -.2; if (o.y !== c) o.vy *= -.2; return hit;
}
function segBox(x0, y0, x1, y1, q) { let t0 = 0, t1 = 1; const dx = x1 - x0, dy = y1 - y0; for (const [p, d] of [[-dx, x0 - q.x], [dx, q.x + q.w - x0], [-dy, y0 - q.y], [dy, q.y + q.h - y0]]) { if (p === 0) { if (d < 0) return false; } else { const r = d / p; if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } } } return true; }
function sees(x0, y0, x1, y1) { let ok = true; const r = Math.hypot(x1 - x0, y1 - y0) / 2; nearBlocks((x0 + x1) / 2, (y0 + y1) / 2, r, b => { if (ok) for (const q of b.bs) if (segBox(x0, y0, x1, y1, q)) { ok = false; break; } }); return ok; }

/* ================= ground, baked in chunks ================= */
const CH = 600, chunks = new Map(); let chScale = 1;
function chunk(cx, cy) {
  const k = cx + ',' + cy; let c = chunks.get(k); if (c) { chunks.delete(k); chunks.set(k, c); return c; }
  c = document.createElement('canvas'); c.width = c.height = Math.ceil(CH * chScale); const g = c.getContext('2d', { alpha: false }); g.scale(chScale, chScale); g.translate(-cx * CH, -cy * CH); ground(g, cx * CH, cy * CH); chunks.set(k, c); if (chunks.size > 26) chunks.delete(chunks.keys().next().value); return c;
}
function ground(g, X, Y) {
  g.fillStyle = '#071019'; g.fillRect(X, Y, CH, CH); const R = rng((X * 7 + Y * 13) % 99991 + 100003);
  g.strokeStyle = '#13303a'; g.lineWidth = 2; for (let i = 0; i < 70; i++) { const x = X + R() * CH, y = Y + R() * CH; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 16 + R() * 26, y); g.stroke(); }
  g.fillStyle = '#1d1f2b'; g.fillRect(-72, -72, WW + 144, WH + 144); g.strokeStyle = '#ff7a1a'; g.lineWidth = 5; g.setLineDash([22, 18]); g.strokeRect(-58, -58, WW + 116, WH + 116); g.setLineDash([]);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${R() < .5 ? '255,255,255' : '0,0,0'},.05)`; g.fillRect(X + R() * CH, Y + R() * CH, 2 + R() * 4, 2 + R() * 3); }
  // lane paint
  const i0 = Math.floor(X / PX), j0 = Math.floor(Y / PY);
  for (let i = i0; i <= i0 + 3; i++) if (i >= 0 && i <= NX) { g.strokeStyle = i % 5 ? '#b9b59d88' : '#ffb43c99'; g.lineWidth = i % 5 ? 2.5 : 4; for (let j = j0 - 1; j <= j0 + 3; j++) if (j >= 0 && j < NY) { g.setLineDash(i % 5 ? [16, 18] : []); g.beginPath(); g.moveTo(i * PX, j * PY + 76); g.lineTo(i * PX, (j + 1) * PY - 76); g.stroke(); } }
  for (let j = j0; j <= j0 + 3; j++) if (j >= 0 && j <= NY) { g.strokeStyle = j % 5 ? '#b9b59d88' : '#ffb43c99'; g.lineWidth = j % 5 ? 2.5 : 4; for (let i = i0 - 1; i <= i0 + 3; i++) if (i >= 0 && i < NX) { g.setLineDash(j % 5 ? [16, 18] : []); g.beginPath(); g.moveTo(i * PX + 76, j * PY); g.lineTo((i + 1) * PX - 76, j * PY); g.stroke(); } } g.setLineDash([]);
  for (let j = j0; j <= j0 + 3; j++) for (let i = i0; i <= i0 + 3; i++) if (i >= 0 && j >= 0 && i <= NX && j <= NY) { g.fillStyle = '#c9c4b01f'; for (let k = -3; k <= 3; k++) { const a = SW(i) / 2 - 4, b = SW(j) / 2 - 4; g.fillRect(i * PX - a - 16, j * PY + k * 13 - 4, 14, 7); g.fillRect(i * PX + a + 4, j * PY + k * 13 - 4, 14, 7); g.fillRect(i * PX + k * 13 - 4, j * PY - b - 16, 7, 14); g.fillRect(i * PX + k * 13 - 4, j * PY + b + 4, 7, 14); } }
  nearBlocks(X + CH / 2, Y + CH / 2, CH * .8, b => {
    const D = DIST[b.d], x = b.x0 - 13, y = b.y0 - 13, w = b.x1 - b.x0 + 26, h = b.y1 - b.y0 + 26; g.fillStyle = '#0d0d15'; g.fillRect(x - 2, y - 2, w + 4, h + 4); g.fillStyle = mix('#474657', D.neon, .1); g.fillRect(x, y, w, h); g.strokeStyle = '#00000033'; g.lineWidth = 1; for (let q = x; q < x + w; q += 26) { g.beginPath(); g.moveTo(q, y); g.lineTo(q, y + h); g.stroke(); }
    g.fillStyle = mix('#1a1a24', D.neon, .04); if (b.k === 'b') g.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    if (b.k === 'park') { g.fillStyle = '#1c3427'; g.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); g.strokeStyle = '#4a4636'; g.lineWidth = 20; g.beginPath(); g.moveTo(b.x0, b.y0); g.lineTo(b.x1, b.y1); g.moveTo(b.x1, b.y0); g.lineTo(b.x0, b.y1); g.stroke(); }
    if (b.k === 'post') { g.fillStyle = mix('#22222e', D.neon, .1); g.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); g.strokeStyle = rgba(D.neon, .5); g.lineWidth = 3; g.setLineDash([14, 12]); g.strokeRect(b.x0 + 10, b.y0 + 10, b.x1 - b.x0 - 20, b.y1 - b.y0 - 20); g.setLineDash([]); g.fillStyle = rgba(D.neon, .7); g.font = '800 30px Stencil, sans-serif'; g.textAlign = 'center'; g.fillText(D.n.toUpperCase(), (b.x0 + b.x1) / 2, b.y0 + 38); }
    for (const q of b.bs) { g.fillStyle = '#00000070'; g.fillRect(q.x - 5, q.y - 3, q.w + 12, q.h + 13); if (q.sign || q.awn) { const p = g.createRadialGradient(q.x + q.w / 2, q.y + q.h, 4, q.x + q.w / 2, q.y + q.h, 95); p.addColorStop(0, rgba(D.neon, .34)); p.addColorStop(1, rgba(D.neon, 0)); g.fillStyle = p; g.fillRect(q.x - 60, q.y + q.h - 95, q.w + 120, 190); } }
  });
  // sodium lamps on the corners and mid-block
  g.globalCompositeOperation = 'lighter'; const lamp = (x, y, r, a) => { const p = g.createRadialGradient(x, y, 2, x, y, r); p.addColorStop(0, `rgba(255,176,92,${a})`); p.addColorStop(.4, `rgba(255,140,60,${a * .4})`); p.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = p; g.fillRect(x - r, y - r, r * 2, r * 2); };
  for (let j = j0 - 1; j <= j0 + 3; j++) for (let i = i0 - 1; i <= i0 + 3; i++) if (i >= 0 && j >= 0 && i <= NX && j <= NY) { const dk = dAt(i * PX, j * PY) === 5; lamp(i * PX + SW(i) / 2, j * PY - SW(j) / 2, 120, dk ? .16 : .34); if (!dk) { lamp(i * PX - SW(i) / 2 + 6, (j + .5) * PY, 88, .24); lamp((i + .5) * PX, j * PY + SW(j) / 2 - 6, 88, .24); } } g.globalCompositeOperation = 'source-over';
  for (let j = j0 - 1; j <= j0 + 3; j++) for (let i = i0 - 1; i <= i0 + 3; i++) if (i >= 0 && j >= 0) { g.fillStyle = '#ffe3b0'; g.fillRect(i * PX + SW(i) / 2 + 1, j * PY - SW(j) / 2 - 5, 5, 5); }
}

/* ================= buildings: walls lean away from the camera ================= */
const EYE = 860;
function drawBuilding(g, b, cx, cy, T, fine) {
  const D = DIST[b.d], s = EYE / (EYE - b.z), x0 = b.x, y0 = b.y, x1 = b.x + b.w, y1 = b.y + b.h, X0 = cx + (x0 - cx) * s, Y0 = cy + (y0 - cy) * s, X1 = cx + (x1 - cx) * s, Y1 = cy + (y1 - cy) * s;
  const face = (ax, ay, bx, by, AX, AY, BX, BY, sh) => { g.fillStyle = sh; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(BX, BY); g.lineTo(AX, AY); g.fill(); if (!fine || b.box || Math.hypot(AX - ax, AY - ay) < 9 && Math.hypot(BX - bx, BY - by) < 9) return; const n = Math.max(1, Math.round(b.z / 24)), len = Math.hypot(bx - ax, by - ay); g.strokeStyle = b.lit ? (b.s < .5 ? '#ffd58acc' : '#a9dcffaa') : '#ffd58a44'; g.lineWidth = 3.2; g.setLineDash([7, 8 + b.s * 9, 7, 15]); g.lineDashOffset = b.s * 40; for (let i = 0; i < n; i++) { const t = (i + .55) / n; g.beginPath(); g.moveTo(lerp(ax, AX, t) + (bx - ax) / len * 5, lerp(ay, AY, t) + (by - ay) / len * 5); g.lineTo(lerp(bx, BX, t) - (bx - ax) / len * 5, lerp(by, BY, t) - (by - ay) / len * 5); g.stroke(); } g.setLineDash([]); };
  if (cx < x0) face(x0, y0, x0, y1, X0, Y0, X0, Y1, mix(b.wall, '#000000', .12)); if (cx > x1) face(x1, y0, x1, y1, X1, Y0, X1, Y1, mix(b.wall, '#000000', .12));
  if (cy < y0) face(x0, y0, x1, y0, X0, Y0, X1, Y0, mix(b.wall, '#000000', .3)); if (cy > y1) face(x0, y1, x1, y1, X0, Y1, X1, Y1, mix(b.wall, '#ffffff', .07));
  const w = X1 - X0, h = Y1 - Y0; g.fillStyle = b.roof; g.fillRect(X0, Y0, w, h);
  if (b.box) { g.strokeStyle = '#00000044'; g.lineWidth = 2; g.beginPath(); for (let i = 1; i < 7; i++) { g.moveTo(X0 + w * i / 7, Y0); g.lineTo(X0 + w * i / 7, Y1); } g.stroke(); return; }
  g.strokeStyle = b.s > .62 ? rgba(D.neon, .85) : mix(b.roof, '#ffffff', .16); g.lineWidth = b.s > .62 ? 3 : 4; g.strokeRect(X0 + 3, Y0 + 3, w - 6, h - 6); if (b.s > .62 && fine) { g.strokeStyle = rgba(D.neon, .2); g.lineWidth = 10; g.strokeRect(X0 + 3, Y0 + 3, w - 6, h - 6); }
  g.fillStyle = mix(b.roof, '#000000', .3); g.fillRect(X0 + w * (.14 + b.s * .2), Y0 + h * .16, w * .2, h * .2); g.fillStyle = mix(b.roof, '#ffffff', .12); g.fillRect(X0 + w * (.13 + b.s * .2), Y0 + h * .14, w * .2, h * .18); if (b.w > 90) { g.fillStyle = mix(b.roof, '#000000', .25); g.beginPath(); g.arc(X0 + w * .78, Y0 + h * .72, 11, 0, TAU); g.fill(); g.strokeStyle = mix(b.roof, '#ffffff', .25); g.lineWidth = 2; const a = T * 3 + b.s * 9; g.beginPath(); g.moveTo(X0 + w * .78 - Math.cos(a) * 9, Y0 + h * .72 - Math.sin(a) * 9); g.lineTo(X0 + w * .78 + Math.cos(a) * 9, Y0 + h * .72 + Math.sin(a) * 9); g.stroke(); }
  if (b.awn) { g.fillStyle = rgba(D.neon, .9); for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(x0 + b.w * (i + .5) / 6, y1 + 5, 3.4, 0, TAU); g.fill(); } }
  if (b.sign) { const on = Math.sin(T * 11 + b.s * 60) > -.93; g.font = `800 ${Math.min(34, w / b.sign.length * 1.7, h * .5)}px Stencil, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; if (on && fine) { g.fillStyle = rgba(D.neon, .22); g.fillText(b.sign, X0 + w / 2 + 2, Y0 + h * .56 + 2); } g.fillStyle = on ? mix(D.neon, '#ffffff', .35) : rgba(D.neon, .3); g.fillText(b.sign, X0 + w / 2, Y0 + h * .56); g.textBaseline = 'alphabetic'; }
}

/* ================= vehicles, drawn facing +x and cached ================= */
const carCache = new Map();
function carSprite(k, c, l, w, res) { const key = [k, c, l, w, res].join(); let s = carCache.get(key); if (s) return s; const W = l * 1.5, H = w * 2; s = document.createElement('canvas'); s.width = W * res; s.height = H * res; const g = s.getContext('2d'); g.scale(res, res); g.translate(W / 2, H / 2); paintCar(g, k, c, l, w); s.W = W; s.H = H; carCache.set(key, s); return s; }
function rr(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
function paintCar(g, k, c, l, w) {
  const L = l / 2, H = w / 2, dk = mix(c, '#000000', .45), lt = mix(c, '#ffffff', .35), glass = '#11202b'; g.fillStyle = '#00000066'; rr(g, -L - 1, -H + 2, l + 3, w + 4, 6); g.fill();
  if (k === 'bike') { g.fillStyle = '#111'; rr(g, -L, -3, 9, 6, 2); g.fill(); rr(g, L - 9, -3, 9, 6, 2); g.fill(); g.fillStyle = '#8a5a34'; rr(g, -L - 2, -9, 15, 18, 2); g.fill(); g.strokeStyle = '#d9b07a'; g.lineWidth = 1.5; g.strokeRect(-L, -7, 11, 14); g.fillStyle = c; rr(g, -3, -5, 16, 10, 4); g.fill(); g.strokeStyle = '#ddd'; g.lineWidth = 2; g.beginPath(); g.moveTo(8, -9); g.lineTo(6, 9); g.stroke(); g.fillStyle = '#e8463c'; g.beginPath(); g.arc(0, 0, 6, 0, TAU); g.fill(); g.fillStyle = glass; g.fillRect(2, -4, 4, 8); return; }
  if (k !== 'hover') { g.fillStyle = '#0b0b0f'; for (const x of [-L * .62, L * .56]) for (const y of [-H - 1, H - 3]) { rr(g, x - 5, y, 11, 4, 1.5); g.fill(); } } else { g.fillStyle = '#aefcf0'; for (const x of [-L * .6, L * .55]) for (const y of [-H, H]) { g.beginPath(); g.arc(x, y, 7, 0, TAU); g.fill(); } }
  if (k === 'van' || k === 'truck') { const cab = k === 'truck' ? 18 : 15; g.fillStyle = k === 'truck' ? '#e6dfcf' : c; rr(g, -L, -H, l - cab, w, 2); g.fill(); g.strokeStyle = '#00000033'; g.lineWidth = 1.5; for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(-L + (l - cab) * i / 5, -H + 2); g.lineTo(-L + (l - cab) * i / 5, H - 2); g.stroke(); } if (k === 'truck') { g.fillStyle = c; g.fillRect(-L, -4, l - cab, 8); } g.fillStyle = c; rr(g, L - cab, -H + 1, cab, w - 2, 4); g.fill(); g.fillStyle = glass; rr(g, L - cab + 3, -H + 4, 7, w - 8, 2); g.fill(); }
  else { const q = g.createLinearGradient(0, -H, 0, H); q.addColorStop(0, lt); q.addColorStop(.25, c); q.addColorStop(.8, c); q.addColorStop(1, dk); g.fillStyle = q; rr(g, -L, -H, l, w, k === 'sport' ? 8 : 6); g.fill(); g.fillStyle = glass; rr(g, -L * .52, -H + 3, l * .55, w - 6, 5); g.fill(); g.fillStyle = mix(c, '#000000', .12); rr(g, -L * .32, -H + 4, l * .3, w - 8, 3); g.fill(); if (k === 'sport') { g.fillStyle = '#fff'; g.fillRect(-L + 2, -3, l - 4, 2); g.fillRect(-L + 2, 2, l - 4, 2); g.fillStyle = dk; g.fillRect(-L - 1, -H + 1, 4, w - 2); } if (k === 'hover') { g.fillStyle = '#17323a'; rr(g, -L + 4, -H + 5, l * .42, w - 10, 3); g.fill(); } }
  if (k === 'cop') { g.fillStyle = '#e9eef5'; g.fillRect(-L * .5, -H + 1, l * .4, w - 2); g.fillStyle = '#c3202f'; g.fillRect(-3, -H + 3, 6, H - 3); g.fillStyle = '#2456e8'; g.fillRect(-3, 0, 6, H - 3); }
  if (k === 'boss') { g.fillStyle = '#ffffff'; for (let i = -1; i < 2; i++) { g.beginPath(); g.moveTo(L - 4, i * 8 - 3); g.lineTo(L + 7, i * 8); g.lineTo(L - 4, i * 8 + 3); g.fill(); } }
  g.fillStyle = '#fff4c2'; g.fillRect(L - 3, -H + 2, 3, 5); g.fillRect(L - 3, H - 7, 3, 5); g.fillStyle = '#ff3b30'; g.fillRect(-L, -H + 2, 2.500, 5); g.fillRect(-L, H - 7, 2.500, 5);
}
