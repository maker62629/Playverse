'use strict';
/* Species list and the fish painter. Everything is drawn from numbers, so there are no image files. */
const TAU = Math.PI * 2;
/* k: body kind, h: height as a share of length, c: [back, belly, fin, accent], len: drawn length, cm: typical real size */
const SPOTS = [
 { id:'cove', name:'Sunny Cove', word:['Sunny','Cove'], max:90, fare:0, blurb:'Warm shallows and lazy schools.', haz:'jelly',
   sky:['#4fb8e8','#a9e2f0','#ffeec2'], sun:'#fff6c8', water:['#43cbd0','#1793b4','#0d5e8c'], wall:['#c79a62','#8a6244','#4f3b3a'], land:'#6cb54a', deco:'palm', dark:.35,
   fish:[
    {id:'minnow',n:'Minnow',v:2,len:34,cm:7,h:.17,c:['#7fa88f','#eef6e4','#6c917e'],pat:'line'},
    {id:'sardine',n:'Sardine',v:3,len:42,cm:18,h:.16,c:['#3f79b5','#e8f1f7','#305f90'],pat:'dots'},
    {id:'perch',n:'Perch',v:5,len:48,cm:28,h:.27,c:['#8c9b3b','#f2eeb8','#f0702c'],pat:'bars',fin:'spike'},
    {id:'mackerel',n:'Mackerel',v:8,len:58,cm:40,h:.18,c:['#1f8b8b','#e3f3ee','#176a70'],pat:'wavy',tail:'moon'},
    {id:'bream',n:'Sea Bream',v:13,len:54,cm:42,h:.36,c:['#e0687a','#ffe2dc','#c84b63'],pat:'scales',fin:'spike'},
    {id:'puffer',n:'Pufferfish',v:20,len:50,cm:30,k:'puffer',h:.42,c:['#d9a93c','#fff6d8','#b58325']},
    {id:'cuda',n:'Barracuda',v:32,len:92,cm:120,h:.12,c:['#5f7f8e','#e6eef0','#43606d'],pat:'blots',jaw:1,tail:'moon'}],
   legend:{id:'whiskers',n:'Old Whiskers',v:260,len:190,cm:240,h:.23,c:['#5a5a3e','#d8cfa0','#47472f'],pat:'blots',barb:1,tail:'fan',say:'The catfish older than the pier.'}},
 { id:'reef', name:'Coral Kingdom', word:['Coral','Kingdom'], max:220, fare:4000, blurb:'Crowded, colourful, full of stings.', haz:'jelly',
   sky:['#2f7fd6','#79cdf0','#ffd9c2'], sun:'#fff1d0', water:['#29c3c7','#1572a8','#123a78'], wall:['#d9738c','#8f4a86','#3d2f6b'], land:'#f0d59a', deco:'coral', dark:.5,
   fish:[
    {id:'clown',n:'Clownfish',v:22,len:42,cm:10,h:.28,c:['#ff7a1f','#ffa24a','#f26410'],pat:'clown',tail:'fan'},
    {id:'tang',n:'Blue Tang',v:34,len:50,cm:25,h:.34,c:['#2358dd','#3f7cf5','#ffd32e'],pat:'tang'},
    {id:'butterfly',n:'Butterflyfish',v:52,len:46,cm:18,h:.44,c:['#ffd21f','#fff3a6','#f0b400'],pat:'mask',snout:1},
    {id:'horse',n:'Seahorse',v:80,len:54,cm:14,k:'horse',c:['#f0953a','#ffd48a','#d8742a']},
    {id:'parrot',n:'Parrotfish',v:125,len:64,cm:55,h:.3,c:['#14b39b','#8ce8c0','#ff5f8a'],pat:'scales',tail:'fan',beak:1},
    {id:'lion',n:'Lionfish',v:190,len:62,cm:35,k:'lion',h:.27,c:['#b43a2c','#ffe3cf','#8c261f'],pat:'bars'},
    {id:'manta',n:'Manta Ray',v:290,len:108,cm:400,k:'ray',c:['#2b3d5c','#e9f0f5','#1d2b45']}],
   legend:{id:'duchess',n:'The Duchess',v:2600,len:200,cm:230,h:.36,c:['#1c9aa6','#a8ead0','#7a4fd0'],pat:'maze',tail:'fan',hump:1,beak:1,say:'A napoleon wrasse who rules the reef.'}},
 { id:'frost', name:'Frostfjord', word:['Frost','fjord'], max:420, fare:70000, blurb:'Cold, clear and worth every shiver.', haz:'ice',
   sky:['#7fa9cf','#c9dff0','#f7e6ee'], sun:'#ffffff', water:['#6db9cf','#2a6f98','#123555'], wall:['#c9e2ee','#6d97b5','#2d4d6d'], land:'#f4fafd', deco:'ice', dark:.6,
   fish:[
    {id:'capelin',n:'Capelin',v:200,len:40,cm:18,h:.15,c:['#5f8f83','#f1f6f3','#49756c'],pat:'line'},
    {id:'char',n:'Arctic Char',v:310,len:58,cm:60,h:.22,c:['#3d6b6b','#ff7d58','#f0502e'],pat:'pale'},
    {id:'cod',n:'Cod',v:480,len:66,cm:90,h:.23,c:['#8a7a4c','#f3eeda','#6e6139'],pat:'dots',barb:.4},
    {id:'crab',n:'Snow Crab',v:740,len:60,cm:80,k:'crab',c:['#e2713f','#ffd0a8','#b94e25']},
    {id:'halibut',n:'Halibut',v:1100,len:78,cm:180,k:'flat',h:.36,c:['#7b6a50','#a8946f','#5f503b'],pat:'dots'},
    {id:'wolf',n:'Wolffish',v:1700,len:86,cm:120,h:.19,c:['#56707f','#a8bdc4','#3d5462'],pat:'bars',jaw:1,fin:'long',tail:'fan'},
    {id:'greenland',n:'Greenland Shark',v:2600,len:124,cm:480,k:'shark',h:.2,c:['#6d7278','#a9adb0','#565b61']}],
   legend:{id:'tusk',n:'Sir Tusk',v:24000,len:210,cm:470,k:'narwhal',h:.2,c:['#7d93a6','#eaf1f4','#5f7485'],say:'A narwhal with a duelling record.'}},
 { id:'moon', name:'Moonlit Kelp', word:['Moonlit','Kelp'], max:760, fare:1200000, blurb:'Night fishing among glowing things.', haz:'eel',
   sky:['#101a45','#2c3b7d','#7c6aa8'], sun:'#eef1ff', water:['#1d5f7c','#123a63','#0a1a3d'], wall:['#3f7a5a','#234f52','#132a3c'], land:'#23523f', deco:'kelp', dark:.78, night:1,
   fish:[
    {id:'lantern',n:'Lanternfish',v:1800,len:44,cm:12,h:.24,c:['#314a85','#7e9bd6','#243765'],pat:'glow',eye:1.5},
    {id:'opah',n:'Moonfish',v:2800,len:64,cm:140,h:.45,c:['#c5486a','#ffc9b4','#ff3f3f'],pat:'dots',tail:'moon'},
    {id:'squid',n:'Squid',v:4300,len:74,cm:60,k:'squid',c:['#e88aa8','#ffd6df','#c96486']},
    {id:'leopard',n:'Leopard Shark',v:6600,len:104,cm:150,k:'shark',h:.17,c:['#a08a63','#efe5cc','#7e6b4a'],pat:'leopard'},
    {id:'octo',n:'Octopus',v:10000,len:70,cm:90,k:'octo',c:['#b3402f','#f09a72','#8d2c20']},
    {id:'torpedo',n:'Electric Ray',v:15500,len:80,cm:100,k:'ray',c:['#4c3f86','#cfc4f2','#7ce8ff'],zap:1},
    {id:'sword',n:'Swordfish',v:24000,len:134,cm:300,h:.17,c:['#27406f','#c9d8ea','#1b2e52'],bill:1,tail:'moon',fin:'sail'}],
   legend:{id:'serpent',n:'Moon Serpent',v:220000,len:270,cm:1100,k:'eel',h:.075,c:['#c9d8ec','#f4f8ff','#ff3d5e'],crest:1,say:'An oarfish as long as a bus.'}},
 { id:'ember', name:'Ember Trench', word:['Ember','Trench'], max:1300, fare:22000000, blurb:'The bottom of everything. It glows back.', haz:'mine',
   sky:['#2a1530','#8a3340','#ff9a52'], sun:'#ffd27a', water:['#3a4a63','#241f3d','#0d0a1a'], wall:['#4d3540','#2b1d2a','#130c16'], land:'#3a2a33', deco:'volcano', dark:.88, night:.6,
   fish:[
    {id:'hatchet',n:'Hatchetfish',v:16000,len:42,cm:8,h:.4,c:['#a9bccb','#eef5f9','#8297a8'],pat:'glow',eye:1.7},
    {id:'viper',n:'Viperfish',v:25000,len:72,cm:30,h:.13,c:['#244a63','#5a8aa3','#173346'],pat:'glow',jaw:2,tail:'moon'},
    {id:'blob',n:'Blobfish',v:39000,len:58,cm:30,k:'blob',c:['#f0a0ad','#ffd0d2','#d88391']},
    {id:'angler',n:'Anglerfish',v:60000,len:68,cm:60,k:'angler',h:.36,c:['#6b4a5c','#a3798a','#4a3040']},
    {id:'fang',n:'Fangtooth',v:92000,len:56,cm:16,h:.35,c:['#5b3b35','#8a625a','#412723'],pat:'scales',jaw:2},
    {id:'gulper',n:'Gulper Eel',v:140000,len:116,cm:80,k:'eel',h:.07,c:['#3b2b52','#6f5791','#271b3a'],mouth:1},
    {id:'goblin',n:'Goblin Shark',v:215000,len:128,cm:380,k:'shark',h:.17,c:['#e39a9a','#ffd6cf','#c47878'],horn:1}],
   legend:{id:'kraken',n:'Kraken Junior',v:2000000,len:240,cm:1300,k:'squid',c:['#c2372f','#ffb08a','#8a1f22'],say:'Technically still a baby.'}},
];
const SP = {};
SPOTS.forEach((s, si) => { [...s.fish, s.legend].forEach((f, i) => { f.spot = si; f.i = i; f.leg = i === 7; f.k = f.k || 'fish'; f.len *= 1.22; SP[f.id] = f; }); });

/* ---------- colour helpers ---------- */
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const rgba = (c, a) => { const x = hex(c); return `rgba(${x[0]},${x[1]},${x[2]},${a})`; };

/* ---------- painter: centred on 0,0, facing right, L long ---------- */
function paintFish(g, sp, L, shiny) {
  let [back, belly, fin] = sp.c;
  if (shiny) { back = '#f2a900'; belly = '#fff2a8'; fin = '#ffcf33'; }
  const ink = mix(back, '#0b1226', .62), lw = Math.max(1.2, L * .022), h = (sp.h || .25) * L;
  const P = { g, L, h, back, belly, fin, ink, lw, sp, shiny };
  g.save(); g.lineJoin = g.lineCap = 'round'; g.lineWidth = lw; g.strokeStyle = ink;
  (KIND[sp.k] || KIND.fish)(P); g.restore();
}
function fs(P, col) { P.g.fillStyle = col; P.g.fill(); P.g.stroke(); }
function bodyFill(P, y0, y1) { const q = P.g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, mix(P.back, '#0b1226', .18)); q.addColorStop(.35, P.back); q.addColorStop(.62, mix(P.back, P.belly, .65)); q.addColorStop(1, P.belly); return q; }
function eye(P, x, y, r, mood) {
  const g = P.g; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = '#fff'; g.fill(); g.lineWidth = P.lw * .7; g.stroke();
  g.beginPath(); g.arc(x + r * .2, y + r * .05, r * .62, 0, TAU); g.fillStyle = '#0d1524'; g.fill();
  g.beginPath(); g.arc(x + r * .42, y - r * .25, r * .24, 0, TAU); g.fillStyle = '#fff'; g.fill();
  if (mood) { g.beginPath(); g.moveTo(x - r * 1.1, y - r * 1.25); g.lineTo(x + r * 1.1, y - r * .55); g.lineWidth = P.lw * 1.5; g.stroke(); }
  g.lineWidth = P.lw;
}
function tailFin(P, x, H, kind) {
  const { g, L } = P, e = -L * .5; g.beginPath();
  if (kind === 'fan') { g.moveTo(x, -H * .3); g.quadraticCurveTo(e + L * .03, -H * 1.15, e, -H * .8); g.quadraticCurveTo(e - L * .035, 0, e, H * .8); g.quadraticCurveTo(e + L * .03, H * 1.15, x, H * .3); }
  else if (kind === 'moon') { g.moveTo(x, -H * .2); g.quadraticCurveTo(x - L * .05, -H * .8, e, -H * 1.35); g.quadraticCurveTo(e + L * .07, 0, e, H * 1.35); g.quadraticCurveTo(x - L * .05, H * .8, x, H * .2); }
  else { g.moveTo(x, -H * .3); g.quadraticCurveTo(e + L * .06, -H * .8, e, -H); g.quadraticCurveTo(e + L * .05, -H * .35, e + L * .065, 0); g.quadraticCurveTo(e + L * .05, H * .35, e, H); g.quadraticCurveTo(e + L * .06, H * .8, x, H * .3); }
  g.closePath(); fs(P, P.fin);
  g.lineWidth = P.lw * .45; g.globalAlpha = .45; for (const s of [-.5, 0, .5]) { g.beginPath(); g.moveTo(x - L * .01, s * H * .25); g.lineTo(e + L * .07, s * H * .95); g.stroke(); } g.globalAlpha = 1; g.lineWidth = P.lw;
}
function body(P, o = {}) {
  const { g, L, h } = P, b = o.belly || 1, n = o.nose || 0; g.beginPath(); g.moveTo(L * .5, n);
  const hump = P.sp.hump ? 1.18 : 1;
  g.bezierCurveTo(L * .46, -h * .72 * hump, L * .24, -h * 1.03 * hump, L * .05, -h);
  g.bezierCurveTo(-L * .13, -h * .96, -L * .25, -h * .36, -L * .36, -h * .17);
  g.lineTo(-L * .36, h * .17);
  g.bezierCurveTo(-L * .25, h * .36 * b, -L * .13, h * .96 * b, L * .05, h * b);
  g.bezierCurveTo(L * .24, h * 1.03 * b, L * .46, h * .72, L * .5, n); g.closePath();
}
function pattern(P) {
  const { g, L, h, sp, back, belly, ink } = P, p = sp.pat; if (!p) return;
  const dk = mix(back, '#0b1226', .45);
  if (p === 'line') { g.fillStyle = rgba(dk, .5); g.fillRect(-L * .36, -h * .16, L * .8, h * .2); }
  if (p === 'dots') { g.fillStyle = rgba(dk, .6); for (let i = 0; i < 22; i++) { g.beginPath(); g.arc(-L * .3 + (i * 37 % 60) / 60 * L * .55, -h * .85 + (i * 23 % 17) / 17 * h * .95, L * .013, 0, TAU); g.fill(); } }
  if (p === 'pale') { g.fillStyle = '#ffe3c9cc'; for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(-L * .3 + (i * 37 % 60) / 60 * L * .55, -h * .75 + (i * 23 % 17) / 17 * h * .9, L * .015, 0, TAU); g.fill(); } }
  if (p === 'bars') { g.fillStyle = rgba(dk, .62); for (let i = 0; i < 5; i++) { const x = -L * .27 + i * L * .115; g.beginPath(); g.moveTo(x - L * .025, -h * 1.1); g.quadraticCurveTo(x + L * .03, 0, x - L * .005, h * .6); g.quadraticCurveTo(x + L * .06, 0, x + L * .035, -h * 1.1); g.fill(); } }
  if (p === 'wavy') { g.strokeStyle = rgba(dk, .75); g.lineWidth = L * .014; for (let i = 0; i < 10; i++) { const x = -L * .32 + i * L * .07; g.beginPath(); g.moveTo(x, -h * 1.1); g.bezierCurveTo(x + L * .04, -h * .7, x - L * .02, -h * .45, x + L * .02, -h * .1); g.stroke(); } }
  if (p === 'blots' || p === 'leopard') { for (let i = 0; i < 12; i++) { const x = -L * .32 + (i * 29 % 47) / 47 * L * .62, y = -h * .7 + (i * 13 % 11) / 11 * h * .9, r = L * (.016 + (i % 3) * .006); g.beginPath(); g.ellipse(x, y, r * 1.5, r, 0, 0, TAU); g.fillStyle = rgba(dk, .6); g.fill(); if (p === 'leopard') { g.beginPath(); g.ellipse(x, y, r * .7, r * .4, 0, 0, TAU); g.fillStyle = back; g.fill(); } } }
  if (p === 'scales') { g.strokeStyle = rgba(dk, .32); g.lineWidth = L * .01; for (let y = -3; y < 4; y++) for (let x = 0; x < 8; x++) { g.beginPath(); g.arc(-L * .3 + x * L * .065 + (y & 1) * L * .032, y * h * .27, L * .035, -1.2, 1.2); g.stroke(); } }
  if (p === 'clown') { for (const [x, w] of [[.21, .075], [-.02, .1], [-.27, .06]]) { g.beginPath(); g.moveTo(L * (x - w / 2), -h * 1.2); g.quadraticCurveTo(L * (x + w * .5), 0, L * (x - w / 2), h * 1.2); g.lineTo(L * (x + w / 2), h * 1.2); g.quadraticCurveTo(L * (x + w * 1.5), 0, L * (x + w / 2), -h * 1.2); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#2a1a16'; g.lineWidth = L * .018; g.stroke(); } }
  if (p === 'tang') { g.beginPath(); g.moveTo(L * .3, -h * .5); g.bezierCurveTo(L * .1, -h * 1.1, -L * .2, -h, -L * .38, -h * .1); g.lineTo(-L * .38, h * .1); g.bezierCurveTo(-L * .2, h * .1, -L * .1, -h * .3, L * .02, -h * .1); g.bezierCurveTo(L * .1, h * .5, L * .2, 0, L * .3, -h * .5); g.fillStyle = '#12163c'; g.fill(); }
  if (p === 'mask') { g.fillStyle = '#26222b'; g.fillRect(L * .235, -h * 1.2, L * .075, h * 2.4); g.fillRect(-L * .3, -h, L * .05, h * 2); g.strokeStyle = '#d9a20088'; g.lineWidth = L * .012; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(-L * .2 + i * L * .06, -h); g.lineTo(-L * .1 + i * L * .06, h); g.stroke(); } }
  if (p === 'maze') { g.strokeStyle = '#7a4fd0aa'; g.lineWidth = L * .012; for (let i = 0; i < 9; i++) { const x = -L * .28 + i * L * .07; g.beginPath(); g.moveTo(x, -h * .9); for (let y = -4; y < 5; y++) g.lineTo(x + (y & 1 ? 1 : -1) * L * .016, y * h * .22); g.stroke(); } }
  if (p === 'glow') { for (let i = 0; i < 8; i++) { const x = -L * .28 + i * L * .085, y = h * (.45 + .25 * Math.sin(i * .5)); g.beginPath(); g.arc(x, y, L * .03, 0, TAU); g.fillStyle = '#7ff3ff55'; g.fill(); g.beginPath(); g.arc(x, y, L * .013, 0, TAU); g.fillStyle = '#d9fdff'; g.fill(); } }
}
function shine(P) { const { g, L, h } = P; g.beginPath(); g.ellipse(L * .08, -h * .6, L * .23, h * .13, -.03, 0, TAU); g.fillStyle = '#ffffff55'; g.fill(); if (P.shiny) { g.fillStyle = '#fff'; for (const [x, y, r] of [[.2, -.3, .05], [-.12, .1, .035], [-.02, -.65, .03]]) star(g, x * L, y * h, r * L); } }
function star(g, x, y, r) { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * TAU / 8, q = i & 1 ? r * .28 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); }
function mouth(P, x, y, r) { const { g } = P; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - r * .8, y + r * .7, x - r * 1.6, y + r * .2); g.stroke(); }
function teeth(P, x0, y0, x1, y1, n, len, up) { const { g } = P; g.fillStyle = '#fff'; for (let i = 0; i < n; i++) { const t = i / n, u = (i + 1) / n, m = (t + u) / 2, l = len * (i % 2 ? .65 : 1) * (up ? -1 : 1); g.beginPath(); g.moveTo(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t); g.lineTo(x0 + (x1 - x0) * m, y0 + (y1 - y0) * m + l); g.lineTo(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u); g.fill(); } }
const KIND = {
  fish(P) {
    const { g, L, h, sp } = P;
    tailFin(P, -L * .33, Math.max(h * .85, L * .11), sp.tail);
    // dorsal and belly fins sit behind the body
    g.beginPath();
    if (sp.fin === 'spike') { g.moveTo(L * .2, -h * .8); for (let i = 0; i < 6; i++) { g.lineTo(L * (.15 - i * .075), -h * (1.5 - i * .1)); g.lineTo(L * (.12 - i * .075), -h * (1.15 - i * .1)); } g.lineTo(-L * .28, -h * .2); }
    else if (sp.fin === 'long') { g.moveTo(L * .25, -h * .8); g.quadraticCurveTo(0, -h * 1.8, -L * .33, -h * .7); g.lineTo(-L * .34, 0); }
    else if (sp.fin === 'sail') { g.moveTo(L * .2, -h * .8); g.quadraticCurveTo(L * .1, -h * 2.1, -L * .02, -h * 1.7); g.quadraticCurveTo(L * .03, -h * 1.2, -L * .12, -h * .7); }
    else { g.moveTo(L * .16, -h * .85); g.quadraticCurveTo(L * .02, -h * 1.7, -L * .13, -h * 1.35); g.quadraticCurveTo(-L * .11, -h * .9, -L * .24, -h * .3); }
    g.closePath(); fs(P, P.fin);
    g.beginPath(); g.moveTo(-L * .02, h * .85); g.quadraticCurveTo(-L * .1, h * 1.5, -L * .2, h * 1.2); g.lineTo(-L * .24, h * .3); g.closePath(); fs(P, P.fin);
    if (sp.bill) { g.beginPath(); g.moveTo(L * .3, -h * .3); g.lineTo(L * .62, h * .02); g.lineTo(L * .3, h * .3); g.closePath(); fs(P, P.fin); }
    if (sp.snout) { g.beginPath(); g.moveTo(L * .38, -h * .22); g.lineTo(L * .56, h * .02); g.lineTo(L * .38, h * .25); g.closePath(); fs(P, P.belly); }
    body(P); g.save(); g.fillStyle = bodyFill(P, -h, h); g.fill(); g.clip(); pattern(P); shine(P); g.restore(); g.strokeStyle = P.ink; g.lineWidth = P.lw; body(P); g.stroke();
    // gill
    g.lineWidth = P.lw * .7; g.globalAlpha = .55; g.beginPath(); g.arc(L * .16, 0, h * .5, -.9, .9); g.stroke(); g.globalAlpha = 1; g.lineWidth = P.lw;
    if (sp.jaw) { const big = sp.jaw > 1; g.beginPath(); g.moveTo(L * .5, h * .02); g.quadraticCurveTo(L * .4, h * (big ? .75 : .4), L * (big ? .27 : .32), h * .25); g.closePath(); g.fillStyle = '#3a0f1c'; g.fill(); g.stroke(); teeth(P, L * .3, h * .2, L * .48, h * .04, big ? 5 : 4, h * (big ? .55 : .3)); if (big) teeth(P, L * .32, h * .45, L * .47, h * .22, 4, h * .5, 1); }
    else if (sp.beak) { g.beginPath(); g.moveTo(L * .52, 0); g.quadraticCurveTo(L * .46, -h * .32, L * .4, -h * .26); g.lineTo(L * .4, h * .3); g.quadraticCurveTo(L * .47, h * .3, L * .52, 0); fs(P, '#fff4d8'); g.beginPath(); g.moveTo(L * .4, h * .03); g.lineTo(L * .52, 0); g.stroke(); }
    else if (!sp.bill && !sp.snout) mouth(P, L * .485, h * .16, L * .045);
    if (sp.barb) { g.lineWidth = P.lw * (sp.barb < 1 ? .8 : 1); const m = sp.barb; g.beginPath(); g.moveTo(L * .45, h * .3); g.quadraticCurveTo(L * .5, h * (.5 + m), L * (.42 - .1 * m), h * (.7 + m * .8)); if (m === 1) { g.moveTo(L * .4, h * .45); g.quadraticCurveTo(L * .38, h * 1.5, L * .22, h * 1.6); g.moveTo(L * .47, -h * .1); g.quadraticCurveTo(L * .6, -h * .7, L * .54, -h * 1.2); } g.stroke(); }
    eye(P, L * .335, -h * .24, Math.max(L * .036, Math.min(h * .27, L * .062)) * (sp.eye || 1), sp.jaw || (sp.leg && !sp.beak));
    // side fin
    g.beginPath(); g.moveTo(L * .1, h * .15); g.quadraticCurveTo(-L * .02, h * .1, -L * .07, h * .55); g.quadraticCurveTo(L * .03, h * .75, L * .1, h * .4); g.closePath(); fs(P, mix(P.fin, P.belly, .2));
    if (sp.leg && sp.id === 'duchess') crown(P, L * .22, -h * 1.16, L * .13);
  },
  lion(P) {
    const { g, L, h } = P; g.lineWidth = P.lw * .8;
    for (let i = 0; i < 9; i++) { const x = L * (.22 - i * .055), a = -1.9 - i * .07; g.beginPath(); g.moveTo(x, -h * .7); g.lineTo(x + Math.cos(a) * h * 1.5, -h * .7 + Math.sin(a) * h * 1.45); g.lineTo(x - L * .035, -h * .6); g.closePath(); fs(P, i & 1 ? P.belly : P.back); }
    for (let i = 0; i < 6; i++) { const a = 1.2 + i * .3; g.beginPath(); g.moveTo(L * .12, h * .3); g.lineTo(L * .08 + Math.cos(a) * h * 2, h * .3 + Math.sin(a) * h * 1.7); g.lineTo(L * .05, h * .5); g.closePath(); fs(P, i & 1 ? P.belly : P.back); }
    g.lineWidth = P.lw; KIND.fish(Object.assign({}, P, { sp: Object.assign({}, P.sp, { fin: 'spike' }) }));
  },
  puffer(P) {
    const { g, L } = P, r = L * .38; tailFin(P, -L * .3, L * .15, 'fan');
    for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < .45) continue; g.beginPath(); g.moveTo(Math.cos(a - .09) * r * .95 + L * .04, Math.sin(a - .09) * r * .9); g.lineTo(Math.cos(a) * r * 1.22 + L * .04, Math.sin(a) * r * 1.17); g.lineTo(Math.cos(a + .09) * r * .95 + L * .04, Math.sin(a + .09) * r * .9); fs(P, P.fin); }
    g.beginPath(); g.ellipse(L * .04, 0, r * 1.05, r * .97, 0, 0, TAU); g.save(); g.fillStyle = bodyFill(P, -r, r); g.fill(); g.stroke(); g.clip(); g.fillStyle = rgba(mix(P.back, '#3a2408', .5), .5); for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(-L * .25 + (i * 29 % 40) / 40 * L * .5, -r * .85 + (i * 7 % 9) / 9 * r * .8, L * .025, 0, TAU); g.fill(); } P.h = r; shine(P); g.restore();
    eye(P, L * .25, -L * .1, L * .085); eye(P, L * .05, -L * .13, L * .07);
    g.beginPath(); g.ellipse(L * .39, L * .07, L * .03, L * .045, 0, 0, TAU); fs(P, '#7a2a35');
    g.beginPath(); g.moveTo(-L * .08, L * .05); g.quadraticCurveTo(-L * .26, 0, -L * .2, L * .17); g.closePath(); fs(P, P.fin);
  },
  shark(P) {
    const { g, L, h, sp } = P;
    g.beginPath(); g.moveTo(-L * .34, -h * .2); g.quadraticCurveTo(-L * .43, -h * .9, -L * .5, -h * 1.6); g.quadraticCurveTo(-L * .45, -h * .3, -L * .4, 0); g.quadraticCurveTo(-L * .44, h * .5, -L * .47, h * .95); g.quadraticCurveTo(-L * .38, h * .7, -L * .34, h * .2); g.closePath(); fs(P, P.fin);
    g.beginPath(); g.moveTo(L * .1, -h * .9); g.quadraticCurveTo(L * .01, -h * 1.9, -L * .08, -h * 2.05); g.quadraticCurveTo(-L * .06, -h * 1.2, -L * .1, -h * .75); g.closePath(); fs(P, P.fin);
    g.beginPath(); g.moveTo(-L * .2, -h * .5); g.lineTo(-L * .28, -h * .95); g.lineTo(-L * .27, -h * .35); g.closePath(); fs(P, P.fin);
    if (sp.horn) { g.beginPath(); g.moveTo(L * .3, -h * .7); g.lineTo(L * .58, -h * .42); g.lineTo(L * .32, -h * .02); g.closePath(); fs(P, P.fin); }
    body(P, { belly: .8 }); g.save(); g.fillStyle = bodyFill(P, -h, h * .8); g.fill(); g.clip(); pattern(P); shine(P); g.restore(); g.strokeStyle = P.ink; g.lineWidth = P.lw; body(P, { belly: .8 }); g.stroke();
    g.lineWidth = P.lw * .8; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(L * (.2 - i * .025), -h * .28); g.quadraticCurveTo(L * (.18 - i * .025), 0, L * (.2 - i * .025), h * .26); g.stroke(); } g.lineWidth = P.lw;
    g.beginPath(); g.moveTo(L * .44, h * .25); g.quadraticCurveTo(L * .36, h * .32, L * .3, h * .56); g.quadraticCurveTo(L * .38, h * .62, L * .44, h * .25); g.fillStyle = '#4a1220'; g.fill(); g.stroke(); teeth(P, L * .32, h * .34, L * .43, h * .26, 5, h * .2);
    eye(P, L * .36, -h * .2, L * .024, 1);
    g.beginPath(); g.moveTo(L * .1, h * .4); g.quadraticCurveTo(0, h * 1.3, -L * .1, h * 1.5); g.quadraticCurveTo(-L * .05, h * .8, 0, h * .4); g.closePath(); fs(P, P.fin);
  },
  narwhal(P) {
    const { g, L, h } = P;
    g.beginPath(); g.moveTo(-L * .36, 0); g.quadraticCurveTo(-L * .45, -h * .9, -L * .53, -h * .7); g.quadraticCurveTo(-L * .46, -h * .1, -L * .5, h * .5); g.quadraticCurveTo(-L * .4, h * .6, -L * .34, h * .1); g.closePath(); fs(P, P.fin);
    g.beginPath(); g.moveTo(L * .4, -h * .3); g.lineTo(L * .78, -h * .75); g.lineTo(L * .42, -h * .05); g.closePath(); fs(P, '#fff0cf');
    g.lineWidth = P.lw * .6; for (let i = 1; i < 6; i++) { const x = L * (.42 + i * .05), y = -h * (.2 + i * .085); g.beginPath(); g.moveTo(x, y - h * .1 * (1 - i / 8)); g.lineTo(x + L * .015, y + h * .1 * (1 - i / 8)); g.stroke(); } g.lineWidth = P.lw;
    body(P); g.save(); g.fillStyle = bodyFill(P, -h, h); g.fill(); g.clip(); P.sp = Object.assign({}, P.sp, { pat: 'blots' }); pattern(P); shine(P); g.restore(); g.strokeStyle = P.ink; g.lineWidth = P.lw; body(P); g.stroke();
    mouth(P, L * .47, h * .2, L * .05); eye(P, L * .34, -h * .1, L * .026);
    g.beginPath(); g.moveTo(L * .14, h * .5); g.quadraticCurveTo(L * .08, h * 1.4, -L * .03, h * 1.35); g.quadraticCurveTo(L * .01, h * .9, L * .02, h * .6); g.closePath(); fs(P, P.fin);
  },
  ray(P) {
    const { g, L, sp } = P;
    g.lineWidth = P.lw * 1.4; g.beginPath(); g.moveTo(-L * .15, 0); g.quadraticCurveTo(-L * .35, L * .04, -L * .5, -L * .05); g.stroke(); g.lineWidth = P.lw;
    g.beginPath(); g.moveTo(L * .34, -L * .06); g.quadraticCurveTo(L * .2, -L * .12, L * .02, -L * .34); g.quadraticCurveTo(-L * .08, -L * .36, -L * .1, -L * .26); g.quadraticCurveTo(-L * .08, -L * .1, -L * .2, 0); g.quadraticCurveTo(-L * .04, L * .1, -L * .02, L * .26); g.quadraticCurveTo(L * .06, L * .26, L * .14, L * .14); g.quadraticCurveTo(L * .26, L * .1, L * .34, L * .06); g.closePath();
    const q = g.createLinearGradient(0, -L * .34, 0, L * .26); q.addColorStop(0, P.back); q.addColorStop(.6, mix(P.back, P.belly, .15)); q.addColorStop(1, P.belly); fs(P, q);
    g.beginPath(); g.moveTo(L * .3, -L * .06); g.quadraticCurveTo(L * .44, -L * .12, L * .42, -L * .02); g.lineTo(L * .32, 0); g.closePath(); fs(P, P.fin === '#7ce8ff' ? P.back : P.fin); g.beginPath(); g.moveTo(L * .3, L * .06); g.quadraticCurveTo(L * .44, L * .12, L * .43, L * .03); g.lineTo(L * .32, 0); g.closePath(); g.fill(); g.stroke();
    if (sp.zap) { g.strokeStyle = '#8df0ff'; g.lineWidth = L * .022; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(L * .05, s * L * .06); g.lineTo(-L * .01, s * L * .12); g.lineTo(L * .04, s * L * .13); g.lineTo(-L * .03, s * L * .2); g.stroke(); } g.strokeStyle = P.ink; g.lineWidth = P.lw; }
    else { g.fillStyle = '#ffffff22'; g.beginPath(); g.ellipse(L * .02, -L * .14, L * .05, L * .1, .5, 0, TAU); g.fill(); }
    eye(P, L * .28, -L * .035, L * .028); mouth(P, L * .35, L * .03, L * .04);
  },
  flat(P) {
    const { g, L, h } = P; tailFin(P, -L * .32, h * .5, 'fan');
    g.beginPath(); g.ellipse(0, 0, L * .4, h * 1.12, 0, 0, TAU); fs(P, P.fin); g.save(); g.beginPath(); g.ellipse(L * .05, 0, L * .4, h * .82, 0, 0, TAU); const q = g.createLinearGradient(0, -h, 0, h); q.addColorStop(0, P.back); q.addColorStop(1, P.belly); g.fillStyle = q; g.fill(); g.stroke(); g.clip(); pattern(P); shine(P); g.restore();
    g.strokeStyle = P.ink; eye(P, L * .33, -h * .3, L * .038); eye(P, L * .27, -h * .02, L * .038); mouth(P, L * .44, h * .14, L * .05);
  },
  horse(P) {
    const { g, L } = P;
    g.lineWidth = L * .15; const path = () => { g.beginPath(); g.moveTo(L * .08, -L * .22); g.bezierCurveTo(-L * .16, -L * .1, L * .16, L * .08, L * .0, L * .26); g.bezierCurveTo(-L * .08, L * .42, L * .16, L * .46, L * .1, L * .32); };
    g.beginPath(); g.moveTo(-L * .05, -L * .08); g.quadraticCurveTo(-L * .24, -L * .02, -L * .06, L * .1); g.closePath(); g.lineWidth = P.lw; fs(P, P.fin);
    for (const [w, c] of [[.2, P.ink], [.16, P.back], [.07, P.belly]]) { g.strokeStyle = c; g.lineWidth = L * w * .95; path(); g.stroke(); } g.strokeStyle = P.ink; g.lineWidth = P.lw;
    g.beginPath(); g.ellipse(L * .1, -L * .3, L * .13, L * .105, -.1, 0, TAU); fs(P, P.back); g.beginPath(); g.moveTo(L * .18, -L * .34); g.lineTo(L * .37, -L * .27); g.lineTo(L * .36, -L * .2); g.lineTo(L * .17, -L * .23); g.closePath(); fs(P, P.back);
    g.beginPath(); g.moveTo(0, -L * .36); g.lineTo(-L * .03, -L * .48); g.lineTo(L * .05, -L * .42); g.lineTo(L * .09, -L * .5); g.lineTo(L * .14, -L * .4); g.closePath(); fs(P, P.fin); eye(P, L * .13, -L * .32, L * .045);
    g.lineWidth = P.lw * .6; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(-L * .05 + Math.sin(i) * .02 * L, -L * .1 + i * L * .055); g.lineTo(L * .07, -L * .11 + i * L * .055); g.stroke(); }
  },
  crab(P) {
    const { g, L } = P; g.lineWidth = P.lw * 2.4;
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(s * L * .16, L * .02); g.quadraticCurveTo(s * L * (.34 + i * .03), -L * (.16 - i * .06), s * L * (.44 - i * .035), L * (.08 + i * .06)); g.strokeStyle = P.ink; g.lineWidth = L * .062; g.stroke(); g.strokeStyle = P.back; g.lineWidth = L * .034; g.stroke(); }
    g.strokeStyle = P.ink; g.lineWidth = P.lw;
    for (const s of [-1, 1]) { g.save(); g.translate(s * L * .27, -L * .22); g.scale(s, 1); g.beginPath(); g.moveTo(-L * .12, L * .16); g.lineTo(0, L * .04); g.lineWidth = L * .05; g.stroke(); g.lineWidth = P.lw; g.beginPath(); g.moveTo(-L * .05, L * .06); g.quadraticCurveTo(-L * .1, -L * .12, L * .04, -L * .14); g.lineTo(L * .02, -L * .03); g.lineTo(L * .11, -L * .1); g.quadraticCurveTo(L * .14, L * .06, L * .02, L * .09); g.closePath(); fs(P, P.back); g.restore(); }
    g.beginPath(); g.ellipse(0, L * .04, L * .22, L * .16, 0, 0, TAU); fs(P, bodyFill(P, -L * .12, L * .2)); P.h = L * .15; P.L = L * .7; shine(P); eye(P, -L * .075, -L * .1, L * .042); eye(P, L * .075, -L * .1, L * .042); g.beginPath(); g.arc(0, L * .06, L * .05, .2, 2.9); g.stroke();
  },
  squid(P) {
    const { g, L, sp } = P;
    for (let i = 0; i < 7; i++) { const y = (i - 3) * L * .028; g.beginPath(); g.moveTo(-L * .08, y); g.bezierCurveTo(-L * .22, y * 2.4 + (i & 1 ? .03 : -.03) * L, -L * .32, y * 1.4, -L * (.44 + (i % 3 ? 0 : .06)), y * 2.6 + (i & 1 ? .03 : -.02) * L); g.strokeStyle = P.ink; g.lineWidth = L * .043; g.stroke(); g.strokeStyle = i & 1 ? P.back : P.fin; g.lineWidth = L * .024; g.stroke(); }
    g.strokeStyle = P.ink; g.lineWidth = P.lw;
    g.beginPath(); g.moveTo(L * .5, 0); g.quadraticCurveTo(L * .34, -L * .2, L * .24, -L * .19); g.lineTo(L * .24, L * .19); g.quadraticCurveTo(L * .34, L * .2, L * .5, 0); fs(P, P.fin);
    g.beginPath(); g.moveTo(L * .49, 0); g.bezierCurveTo(L * .3, -L * .14, L * .1, -L * .14, L * .0, -L * .09); g.bezierCurveTo(-L * .12, -L * .1, -L * .13, L * .1, 0, L * .09); g.bezierCurveTo(L * .1, L * .14, L * .3, L * .14, L * .49, 0); g.closePath(); fs(P, bodyFill(P, -L * .13, L * .13)); P.h = L * .1; g.save(); g.clip(); g.translate(L * .12, 0); shine(P); g.fillStyle = rgba(P.fin, .6); for (let i = 0; i < 9; i++) { g.beginPath(); g.arc((i * 17 % 23) / 23 * L * .3 - L * .06, -L * .06 + (i * 5 % 7) / 7 * L * .12, L * .011, 0, TAU); g.fill(); } g.restore();
    eye(P, -L * .04, -L * .025, L * .042, sp.leg); if (sp.leg) crown(P, L * .02, -L * .11, L * .1);
  },
  octo(P) {
    const { g, L } = P;
    for (let i = 0; i < 6; i++) { const x = (i - 2.5) * L * .09; g.beginPath(); g.moveTo(x * .7, L * .06); g.bezierCurveTo(x * 1.5, L * .24, x * 2.2 - L * .1, L * .22, x * 1.9 + (i & 1 ? .06 : -.05) * L, L * .42); g.strokeStyle = P.ink; g.lineWidth = L * .1; g.stroke(); g.strokeStyle = i & 1 ? P.back : P.fin; g.lineWidth = L * .065; g.stroke(); }
    g.strokeStyle = P.ink; g.lineWidth = P.lw; g.beginPath(); g.moveTo(-L * .2, L * .12); g.bezierCurveTo(-L * .36, -L * .2, -L * .2, -L * .42, 0, -L * .42); g.bezierCurveTo(L * .22, -L * .42, L * .34, -L * .18, L * .2, L * .12); g.quadraticCurveTo(0, L * .24, -L * .2, L * .12); g.closePath(); fs(P, bodyFill(P, -L * .5, L * .35)); g.save(); g.clip(); P.h = L * .4; shine(P); g.restore();
    eye(P, L * .12, -L * .03, L * .07); eye(P, -L * .06, -L * .03, L * .07); g.beginPath(); g.arc(L * .04, L * .07, L * .04, .3, 2.8); g.stroke();
  },
  eel(P) {
    const { g, L, h, sp } = P, N = 26, y = t => Math.sin(t * 7.5) * L * .055 * (1 - t * .4), w = t => h * Math.min(1, (1 - t) * 1.25 + .1) * (t < .06 ? .8 : 1);
    if (sp.crest) { g.beginPath(); for (let i = 0; i <= N; i++) { const t = i / N; g.lineTo(L * (.46 - t * .95), y(t) - w(t) - h * (t < .1 ? 1.6 : .75) * (i & 1 ? 1 : .55)); } for (let i = N; i >= 0; i--) { const t = i / N; g.lineTo(L * (.46 - t * .95), y(t)); } g.closePath(); fs(P, P.fin); }
    g.beginPath(); for (let i = 0; i <= N; i++) { const t = i / N; g.lineTo(L * (.46 - t * .95), y(t) - w(t)); } for (let i = N; i >= 0; i--) { const t = i / N; g.lineTo(L * (.46 - t * .95), y(t) + w(t)); } g.closePath(); fs(P, bodyFill(P, -h * 1.4, h * 1.6));
    g.save(); g.clip(); g.fillStyle = sp.crest ? '#6f8bb555' : '#7ff3ff66'; for (let i = 1; i < 14; i++) { g.beginPath(); g.arc(L * (.4 - i * .065), y(i * .068) - h * .1, h * .16, 0, TAU); g.fill(); } g.restore();
    if (sp.mouth) { g.beginPath(); g.moveTo(L * .5, -h * 1.1); g.quadraticCurveTo(L * .36, -h * 2.1, L * .24, -h * .6); g.quadraticCurveTo(L * .3, h * 3.4, L * .52, h * 1.5); g.quadraticCurveTo(L * .4, h * .8, L * .5, -h * 1.1); g.closePath(); fs(P, P.back); g.beginPath(); g.moveTo(L * .49, -h * .8); g.quadraticCurveTo(L * .33, h * .1, L * .5, h * 1.4); g.quadraticCurveTo(L * .4, h * .8, L * .49, -h * .8); fs(P, '#5a1a30'); g.beginPath(); g.arc(-L * .48, y(1), L * .02, 0, TAU); g.fillStyle = '#ff7ad0'; g.fill(); eye(P, L * .43, -h * 1.15, L * .022); }
    else { g.beginPath(); g.ellipse(L * .44, y(0), L * .055, h * 1.05, 0, 0, TAU); fs(P, P.back); eye(P, L * .455, y(0) - h * .25, L * .02, 1); mouth(P, L * .49, y(0) + h * .35, L * .02); }
  },
  blob(P) {
    const { g, L } = P; tailFin(P, -L * .28, L * .13, 'fan');
    g.beginPath(); g.moveTo(L * .44, L * .1); g.bezierCurveTo(L * .5, -L * .22, L * .2, -L * .34, 0, -L * .28); g.bezierCurveTo(-L * .24, -L * .22, -L * .3, -L * .06, -L * .34, 0); g.bezierCurveTo(-L * .3, L * .3, L * .42, L * .4, L * .44, L * .1); g.closePath(); fs(P, bodyFill(P, -L * .3, L * .35)); g.save(); g.clip(); P.h = L * .3; shine(P); g.restore();
    g.beginPath(); g.ellipse(L * .28, L * .03, L * .09, L * .075, .2, 0, TAU); fs(P, mix(P.back, '#ffffff', .15)); g.beginPath(); g.moveTo(L * .4, L * .19); g.quadraticCurveTo(L * .22, L * .08, L * .06, L * .2); g.lineWidth = P.lw * 1.5; g.stroke(); g.lineWidth = P.lw; eye(P, L * .34, -L * .12, L * .05); eye(P, L * .14, -L * .11, L * .055);
    g.beginPath(); g.moveTo(-L * .04, L * .1); g.quadraticCurveTo(-L * .2, L * .08, -L * .14, L * .24); g.closePath(); fs(P, P.fin);
  },
  angler(P) {
    const { g, L, h } = P; tailFin(P, -L * .3, L * .15, 'fan');
    g.lineWidth = P.lw * 1.3; g.beginPath(); g.moveTo(L * .08, -h * .8); g.quadraticCurveTo(L * .2, -h * 1.75, L * .46, -h * 1.15); g.stroke(); g.lineWidth = P.lw;
    const q = g.createRadialGradient(L * .47, -h * 1.05, 0, L * .47, -h * 1.05, L * .15); q.addColorStop(0, '#fffbd0'); q.addColorStop(.3, '#aef7d8cc'); q.addColorStop(1, '#aef7d800'); g.fillStyle = q; g.beginPath(); g.arc(L * .47, -h * 1.05, L * .15, 0, TAU); g.fill(); g.beginPath(); g.arc(L * .47, -h * 1.05, L * .035, 0, TAU); fs(P, '#fffbd0');
    g.beginPath(); g.moveTo(-L * .05, -h * .8); g.lineTo(-L * .2, -h * 1.2); g.lineTo(-L * .24, -h * .4); fs(P, P.fin); body(P); g.save(); g.fillStyle = bodyFill(P, -h, h); g.fill(); g.clip(); P.sp = Object.assign({}, P.sp, { pat: 'blots' }); pattern(P); shine(P); g.restore(); g.strokeStyle = P.ink; g.lineWidth = P.lw; body(P); g.stroke();
    g.beginPath(); g.moveTo(L * .47, -h * .28); g.quadraticCurveTo(L * .12, h * .1, L * .24, h * .72); g.quadraticCurveTo(L * .44, h * .9, L * .5, h * .25); g.closePath(); fs(P, '#4a1426'); teeth(P, L * .22, h * .12, L * .47, -h * .22, 6, h * .42); teeth(P, L * .25, h * .68, L * .49, h * .38, 6, h * .4, 1);
    eye(P, L * .2, -h * .42, L * .055, 1); g.beginPath(); g.moveTo(L * .02, h * .2); g.quadraticCurveTo(-L * .16, h * .1, -L * .12, h * .6); g.closePath(); fs(P, P.fin);
  },
};
function crown(P, x, y, w) { const { g } = P; g.beginPath(); g.moveTo(x - w / 2, y + w * .3); g.lineTo(x - w * .6, y - w * .35); g.lineTo(x - w * .25, y); g.lineTo(x, y - w * .5); g.lineTo(x + w * .25, y); g.lineTo(x + w * .6, y - w * .35); g.lineTo(x + w / 2, y + w * .3); g.closePath(); g.strokeStyle = '#7a4a00'; fs(P, '#ffce3f'); g.strokeStyle = P.ink; }

/* cached sprites: one bitmap per species, scale and shininess */
const sprites = new Map();
// how tall a species really is, so sprites carry no empty rows to blend
function reachOf(sp) {
  if (sp.tall) return sp.tall; const L = 80, h = Math.ceil(Math.max(L * 1.15, (sp.h || .3) * L * 4.6)), c = document.createElement('canvas'); c.width = 136; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.translate(68, h / 2); paintFish(g, sp, L); const d = g.getImageData(0, 0, 136, h).data; let m = 8;
  for (let y = 0; y < h; y++) { const e = Math.abs(y + .5 - h / 2); if (e > m) for (let x = 0; x < 136; x++) if (d[(y * 136 + x) * 4 + 3] > 8) { m = e; break; } } return sp.tall = Math.min(h, m * 2 + 5) / L;
}
function sprite(sp, scale, shiny) {
  const key = sp.id + (shiny ? '*' : '') + scale.toFixed(2); let s = sprites.get(key); if (s) return s;
  const L = sp.len * scale, w = Math.ceil(L * 1.7), hh = Math.ceil(L * reachOf(sp)) + 4, c = document.createElement('canvas'); c.width = w; c.height = hh;
  const g = c.getContext('2d'); g.translate(w / 2, hh / 2); paintFish(g, sp, L, shiny); s = { c, w, h: hh }; sprites.set(key, s); return s;
}
