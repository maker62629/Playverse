'use strict';
// ===== ROTFALL: Holdout mode (build by day, defend the generator by night) =====
// Structures sit on the 1 m navigation grid. Solid ones are colliders the dead can path "through" at a cost, so a
// sealed base makes them chew on its weakest side instead of getting lost.
const BUILD = {
  wood: { name: 'Plank wall', cost: 60, hp: 260, w: 2, d: 1, h: 1.15, solid: true, desc: 'Cheap cover. Shoot over it.' },
  steel: { name: 'Steel wall', cost: 180, hp: 950, w: 2, d: 1, h: 1.3, solid: true, desc: 'Takes a real beating.' },
  gate: { name: 'Gate', cost: 140, hp: 550, w: 2, d: 1, h: 1.5, solid: true, gate: true, desc: 'You walk through. They do not.' },
  spikes: { name: 'Spikes', cost: 110, hp: 260, w: 2, d: 2, h: 0.35, trap: 'spikes', desc: 'Hurts everything that steps on it.' },
  wire: { name: 'Barbed wire', cost: 80, hp: 200, w: 2, d: 1, h: 0.6, trap: 'wire', desc: 'Slows the dead to a crawl.' },
  gun: { name: 'Gun turret', cost: 450, hp: 380, w: 1, d: 1, h: 1.3, solid: true, turret: { range: 17, dmg: 10, cd: 0.17 }, desc: 'Long range, steady fire.' },
  flame: { name: 'Flame turret', cost: 700, hp: 480, w: 1, d: 1, h: 1.2, solid: true, turret: { range: 6.5, dmg: 13, cd: 0.14 }, desc: 'Burns whole crowds up close.' },
  tesla: { name: 'Tesla coil', cost: 1100, hp: 420, w: 1, d: 1, h: 2.0, solid: true, turret: { range: 11, dmg: 60, cd: 1.2 }, desc: 'Chains through four and slows them.' },
  bench: { name: 'Repair post', cost: 550, hp: 320, w: 1, d: 1, h: 1.2, solid: true, heal: 8, desc: 'Fixes everything within 8 m.' }
};
const BUILD_ORDER = Object.keys(BUILD);
let STRUCT_PASS = false; // when true, rays and the player's own feet ignore what the player built (bullets, gates)

const Base = {
  on: false, list: [], traps: [], core: null, building: false, sel: 0, rot: 0, ghost: null, occ: null, k: 0, spot: null, aimed: null, ver: 0,
  // ---------- models: boxes merged into one vertex-coloured geometry per part, shared by every copy ----------
  geo: {}, mat: null,
  mk(key, parts) {
    if (this.geo[key]) return this.geo[key];
    return (this.geo[key] = mergeGeos(parts.map(([sh, col, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0]) => {
      const g = GEO[sh].clone(), c = new THREE.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (!g.index) g.setIndex([...Array(n).keys()]);
      return g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(w, h, d)));
    })));
  },
  parts: {
    wood: () => [0, 1, 2].map(i => ['box', [0xc08a50, 0xa87440, 0xd09a60][i], 2, 0.3, 0.12, 0, 0.22 + i * 0.36, 0.05, 0, 0, [0.03, -0.04, 0.02][i]]).concat([-0.8, 0, 0.8].map(x => ['box', 0x7a5230, 0.14, 1.15, 0.16, x, 0.575, -0.08]), [['box', 0x7a5230, 0.1, 1.1, 0.1, -0.6, 0.45, -0.32, 0.6, 0, 0], ['box', 0x7a5230, 0.1, 1.1, 0.1, 0.6, 0.45, -0.32, 0.6, 0, 0]]),
    steel: () => [['box', 0x8c9aa6, 2, 1.2, 0.16, 0, 0.62, 0], ['box', 0x5c6872, 2.02, 0.12, 0.26, 0, 1.24, 0], ['box', 0x5c6872, 2.02, 0.14, 0.4, 0, 0.07, 0]].concat([-0.9, -0.3, 0.3, 0.9].map(x => ['box', 0x6c7a86, 0.1, 1.2, 0.24, x, 0.62, 0]), [['box', 0xf0b030, 0.5, 0.16, 0.18, 0, 0.8, 0]]),
    gate: () => [['box', 0x5c6872, 0.16, 1.6, 0.3, -0.92, 0.8, 0], ['box', 0x5c6872, 0.16, 1.6, 0.3, 0.92, 0.8, 0], ['box', 0x7ad040, 1.7, 0.1, 0.1, 0, 1.4, 0], ['box', 0x7ad040, 1.7, 0.1, 0.1, 0, 0.2, 0]].concat([-0.6, -0.3, 0, 0.3, 0.6].map(x => ['box', 0x9ab0a0, 0.07, 1.2, 0.07, x, 0.8, 0])),
    spikes: () => { const a = [['box', 0x6a5638, 1.9, 0.08, 1.9, 0, 0.05, 0]]; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) a.push(['cone', 0xd0d8dc, 0.14, 0.42, 0.14, -0.7 + i * 0.47, 0.28, -0.7 + j * 0.47]); return a; },
    wire: () => { const a = [['box', 0x7a5230, 0.1, 0.8, 0.1, -0.9, 0.4, 0, 0.4], ['box', 0x7a5230, 0.1, 0.8, 0.1, 0.9, 0.4, 0, -0.4]]; for (let i = 0; i < 9; i++) { const x = -0.8 + i * 0.2; for (const s of [-1, 1]) a.push(['box', 0xb8c0c4, 0.03, 0.72, 0.03, x, 0.33, 0, s * 0.8, 0, s * 0.35]); } return a; },
    gun: () => [['cyl', 0x5c6872, 0.8, 0.16, 0.8, 0, 0.08, 0], ['cyl', 0x7a8894, 0.34, 0.8, 0.34, 0, 0.5, 0], ['box', 0xf0b030, 0.38, 0.1, 0.38, 0, 0.84, 0]],
    gunH: () => [['box', 0x6a8a50, 0.44, 0.34, 0.6, 0, 0, 0], ['cyl6', 0x3a4048, 0.09, 0.8, 0.09, -0.1, 0.02, -0.6, Math.PI / 2], ['cyl6', 0x3a4048, 0.09, 0.8, 0.09, 0.1, 0.02, -0.6, Math.PI / 2], ['box', 0xd8a030, 0.2, 0.26, 0.24, 0.3, -0.03, 0], ['box', 0xff5030, 0.1, 0.08, 0.06, 0, 0.2, -0.28]],
    flame: () => [['cyl', 0x5c6872, 0.8, 0.16, 0.8, 0, 0.08, 0], ['cyl', 0xc84028, 0.44, 0.7, 0.44, -0.12, 0.5, 0.1], ['cyl', 0xe05a30, 0.3, 0.6, 0.3, 0.22, 0.45, 0.1]],
    flameH: () => [['box', 0x8a4030, 0.34, 0.26, 0.5, 0, 0, 0], ['cyl6', 0x3a4048, 0.12, 0.6, 0.12, 0, 0, -0.45, Math.PI / 2], ['cone', 0x2a2e34, 0.26, 0.2, 0.26, 0, 0, -0.75, Math.PI / 2], ['sph', 0xffb040, 0.12, 0.12, 0.12, 0, 0, -0.84]],
    tesla: () => [['cyl', 0x5c6872, 0.86, 0.2, 0.86, 0, 0.1, 0], ['cyl', 0x7a8894, 0.2, 1.7, 0.2, 0, 1, 0]].concat([0, 1, 2, 3, 4].map(i => ['cyl', 0xd88a48, 0.62 - i * 0.07, 0.09, 0.62 - i * 0.07, 0, 0.45 + i * 0.24, 0]), [['sph', 0x9ae0ff, 0.44, 0.44, 0.44, 0, 1.92, 0]]),
    bench: () => [['box', 0x9a7a4a, 0.95, 0.1, 0.8, 0, 0.8, 0], ['box', 0x5c6872, 0.85, 0.72, 0.65, 0, 0.38, 0], ['box', 0x40b0ff, 0.5, 0.36, 0.06, 0, 1.12, -0.3], ['box', 0xffffff, 0.24, 0.08, 0.08, 0, 1.12, -0.33], ['box', 0xffffff, 0.08, 0.24, 0.08, 0, 1.12, -0.33], ['box', 0xe05a30, 0.24, 0.16, 0.2, 0.25, 0.93, 0.12]],
    core: () => [['box', 0x5c6872, 2.7, 0.24, 2.7, 0, 0.12, 0], ['box', 0xe0a030, 2.1, 1.1, 1.5, 0, 0.78, 0], ['box', 0x3a4048, 2.14, 0.24, 1.54, 0, 0.62, 0], ['cyl', 0x7a8894, 0.9, 1.5, 0.9, 0, 1.6, 0], ['cyl', 0x3a4048, 1.05, 0.14, 1.05, 0, 2.4, 0], ['cyl6', 0x5c6872, 0.16, 1.4, 0.16, 0.85, 1.9, 0.5], ['cyl6', 0x5c6872, 0.16, 1.4, 0.16, -0.85, 1.9, 0.5], ['box', 0x3a4048, 0.6, 0.4, 0.08, 0, 0.95, -0.77]]
  },
  mesh(kind) {
    if (!this.mat || this.lite !== LITE) { this.lite = LITE; this.mat = SM({ vertexColors: true, roughness: 0.7 }); }
    const g = new THREE.Group(), add = (k, y) => { const m = new THREE.Mesh(this.mk(k, this.parts[k]()), this.mat); m.position.y = y; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    add(kind, 0); if (this.parts[kind + 'H']) g.userData.head = add(kind + 'H', kind === 'gun' ? 1.08 : 1.0);
    return g;
  },

  // ---------- run ----------
  stop() { this.on = false; this.building = false; for (const s of this.list) scene.remove(s.g); this.list = []; if (this.ghost) { scene.remove(this.ghost); this.ghost = null; } if (this.core) scene.remove(this.core.g); this.core = null; document.body.classList.remove('holdout', 'building'); },
  start() {
    this.stop(); this.on = true; this.k = 0; this.sel = 0; this.rot = 0; this.occ = new Map(); this.night = 0; this.downT = 0; this.built = 0;
    const n = World.nav; n.extra = new Float32Array(n.W * n.H); this.ver++;
    // the most open ground near the map's start point
    let best = null, bs = -1e9; const S0 = World.start;
    const free = (x, z, r) => { let c = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (!n.blocked[navCell(x + i, z + j)]) c++; return c; };
    for (let dz = -14; dz <= 14; dz += 2) for (let dx = -14; dx <= 14; dx += 2) { const x = Math.round(S0.x + dx), z = Math.round(S0.z + dz); if (free(x, z, 2) < 25) continue; const sc = free(x, z, 6) - Math.hypot(dx, dz) * 1.5; if (sc > bs) { bs = sc; best = { x, z }; } }
    best = best || { x: Math.round(S0.x), z: Math.round(S0.z) };
    const g = this.mesh('core'); g.position.set(best.x, 0, best.z); scene.add(g);
    const orb = new THREE.Mesh(GEO.sph, new THREE.MeshBasicMaterial({ color: 0x8affc0 })); orb.scale.setScalar(0.7); orb.position.y = 2.75; g.add(orb);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow(), color: 0x60ffb0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); glow.scale.setScalar(3); glow.position.y = 2.75; g.add(glow);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.3, 30, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0x60ffb0, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); beam.position.y = 17; g.add(beam);
    const L = addLight(0x80ffc8, 16, 15, best.x, 3.2, best.z);
    const hp = Math.round(2200 * (G.diffId === 'recruit' ? 1.4 : G.diffId === 'nightmare' ? 0.8 : 1));
    this.core = { core: true, x: best.x, z: best.z, y: 0, vx: 0, vz: 0, hp, max: hp, g, orb, L, name: 'Generator', x0: best.x - 1.35, x1: best.x + 1.35, z0: best.z - 1.35, z1: best.z + 1.35, hitT: 0 };
    this.core.box = addCollider(this.core.x0, this.core.x1, this.core.z0, this.core.z1, 0, 2.6, { cover: true });
    // the player starts beside the generator, facing it
    const P = G.player; P.x = best.x + 2.6; P.z = best.z + 5.5; const p = { x: P.x, z: P.z }; collideCircle(p, 0.5); P.x = p.x; P.z = p.z; P.yaw = 0.05;
    for (let z = this.core.z0; z <= this.core.z1; z += 0.45) for (let x = this.core.x0; x <= this.core.x1; x += 0.45) n.blocked[navCell(x, z)] = 1;
    document.body.classList.add('holdout'); this.drops(3); this.bar();
  },
  drops(n) {
    const v = World.nav; updateFlow([[this.core.x, this.core.z, 0]]); let made = 0;
    for (let t = 0; t < 400 && made < n; t++) { const a = rand(0, TAU), d = rand(12, 34), x = this.core.x + Math.cos(a) * d, z = this.core.z + Math.sin(a) * d, i = navCell(x, z); if (x < World.bounds.x0 + 2 || x > World.bounds.x1 - 2 || z < World.bounds.z0 + 2 || z > World.bounds.z1 - 2 || v.blocked[i] || v.cost[i] > 70) continue; G.spawnPickup('salvage', x, z); G.pickups[G.pickups.length - 1].life = 1e5; made++; }
  },
  flow() { // the dead head for the generator or the player, whichever is easier to reach
    const P = G.player, C = this.core, s = [[C.x, C.z + 2, 0], [C.x, C.z - 2, 0], [C.x + 2, C.z, 0], [C.x - 2, C.z, 0]]; if (P.alive) s.push([P.x, P.z, 5]);
    updateFlow(s, this.ver);
  },
  // ---------- structures ----------
  price(id) { const B = BUILD[id]; return B.turret ? Math.round(B.cost * (1 + 0.3 * this.list.filter(s => s.id === id).length) / 10) * 10 : B.cost; },
  dims(id, rot) { const B = BUILD[id]; return rot % 2 ? [B.d, B.w] : [B.w, B.d]; },
  cells(id, x, z, rot) { const [w, d] = this.dims(id, rot), n = World.nav, out = []; for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) out.push(navCell(x - w / 2 + 0.5 + i, z - d / 2 + 0.5 + j)); return out; },
  snap(id, x, z, rot) { const [w, d] = this.dims(id, rot), n = World.nav, f = (v, o, s) => s % 2 ? Math.floor(v - o) + o + 0.5 : Math.round(v - o) + o; return [f(x, n.x0, w), f(z, n.z0, d)]; },
  check(id, x, z, rot) {
    const n = World.nav, C = this.core, [w, d] = this.dims(id, rot);
    if (Math.hypot(x - C.x, z - C.z) > 26) return 'Too far from the generator';
    for (const c of this.cells(id, x, z, rot)) if (n.blocked[c] || this.occ.has(c)) return 'Something is in the way';
    const hit = (o, r) => Math.abs(o.x - x) < w / 2 + r && Math.abs(o.z - z) < d / 2 + r;
    if (hit(C, 1.4)) return 'Too close to the generator';
    if (BUILD[id].solid) { if (!BUILD[id].gate && hit(G.player, 0.3)) return 'You are standing there'; for (const q of Z.list) if (q.alive && hit(q, 0.3)) return 'Something is in the way'; }
    return null;
  },
  place(id, x, z, rot, free) {
    const B = BUILD[id]; [x, z] = this.snap(id, x, z, rot); const why = this.check(id, x, z, rot);
    if (why) { if (!free) { Audio.deny(); UI.toast(why); } return null; }
    const paid = this.price(id); if (!free && !G.spend(this.price(id))) { UI.toast('Not enough points'); return null; }
    const [w, d] = this.dims(id, rot), g = this.mesh(id); g.position.set(x, 0, z); g.rotation.y = rot % 2 ? Math.PI / 2 : 0; scene.add(g);
    const s = { id, B, name: B.name, x, z, rot, hp: B.hp, max: B.hp, lv: 1, g, head: g.userData.head, cd: 0, scan: rand(0, 0.2), yaw: 0, spent: paid, cells: this.cells(id, x, z, rot), hitT: 0, x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 };
    if (B.solid) { const t = B.w === 2 ? 0.28 : 0.06, ix = rot % 2 ? t : 0, iz = rot % 2 ? 0 : t; s.box = addCollider(s.x0 + ix, s.x1 - ix, s.z0 + iz, s.z1 - iz, 0, B.h, { st: s, gate: B.gate }); }
    for (const c of s.cells) { this.occ.set(c, s); if (B.solid) World.nav.extra[c] = 4 + B.hp / 70; }
    this.list.push(s); this.traps = this.list.filter(q => q.B.trap); this.ver++; this.built++; FX.dust(x, 0.2, z, 8); if (!free) { Audio.shell(); this.bar(); } return s;
  },
  remove(s, sold) {
    const i = this.list.indexOf(s); if (i < 0) return; this.list.splice(i, 1); scene.remove(s.g); if (s.box) World.boxes.splice(World.boxes.indexOf(s.box), 1);
    for (const c of s.cells) { this.occ.delete(c); World.nav.extra[c] = 0; } this.traps = this.list.filter(q => q.B.trap); this.ver++;
    if (!sold) { FX.dust(s.x, 0.5, s.z, 22); Audio.boom(s.x, s.z, 0.35); if (!s.B.trap) UI.feed(s.name + ' destroyed', '#ff7a50'); }
  },
  hurt(s, dmg) {
    if (!s || s.hp <= 0) return; s.hp -= dmg; s.hitT = 0.12; if (Math.random() < 0.5) FX.dust(s.x + rand(-0.5, 0.5), 0.7, s.z + rand(-0.5, 0.5), 2);
    if (s.core) { this.alarm(); if (s.hp <= 0) { s.hp = 0; FX.explode(s.x, 1.5, s.z, 9, [0.5, 1, 0.7]); Audio.boom(s.x, s.z, 1.3); G.player.alive = false; G.state = 'dying'; G.deathT = 0; G.killedBy = 'core'; Audio.music(false); Audio.flame(false); UI.banner('GENERATOR LOST', 'NIGHT ' + G.wave, 3, true); } }
    else if (s.hp <= 0) this.remove(s);
  },
  alarm() { if (G.time - (this.alT || -9) > 8) { this.alT = G.time; UI.feed('The generator is under attack', '#ff5040'); Audio.heartbeat(); } },
  hurtRadius(x, z, r, dmg) { if (!this.on) return; for (const s of this.list.concat(this.core)) { const d = this.dist(s, x, z); if (d < r) this.hurt(s, dmg * (1 - d / r * 0.6)); } },
  dist(s, x, z) { return Math.hypot(x - clamp(x, s.x0, s.x1), z - clamp(z, s.z0, s.z1)); },
  // what a zombie would swing at: a solid thing in reach and in front of it
  blocker(z, reach) {
    const C = this.core, ang = z.flowAng ?? 0, cx = Math.cos(ang), cz = Math.sin(ang); let best = null, bd = 1e9;
    if (this.dist(C, z.x, z.z) < reach) return C;
    for (const s of this.list) { if (!s.B.solid) continue; const d = this.dist(s, z.x, z.z); if (d > reach || d >= bd) continue; const dx = s.x - z.x, dz = s.z - z.z, l = Math.hypot(dx, dz) || 1; if ((dx * cx + dz * cz) / l < 0.25) continue; best = s; bd = d; }
    return best;
  },
  near(x, z, r) { let b = null, bd = r; for (const s of this.list) { if (!s.B.solid) continue; const d = this.dist(s, x, z); if (d < bd) { bd = d; b = s; } } const d = this.dist(this.core, x, z); return d < bd ? this.core : b; },
  upCost(s) { return Math.round(s.B.cost * 0.9 * s.lv / 10) * 10; },
  fixCost(s) { return Math.max(5, Math.ceil((1 - s.hp / s.max) * (s.core ? 500 : s.B.cost * 0.5))); },
  use(s) { // E on a structure: repair first, then upgrade
    if (s.hp < s.max - 1) { const c = this.fixCost(s); if (!G.spend(c)) { UI.toast('Repair costs ' + c); return; } s.hp = s.max; FX.spark(s.x, 1, s.z); UI.feed(s.name + ' repaired', '#7ad040'); return; }
    if (s.B && s.B.turret && s.lv < 3) { const c = this.upCost(s); if (!G.spend(c)) { UI.toast('Upgrade costs ' + c); return; } s.lv++; s.spent += c; s.max = s.hp = Math.round(s.B.hp * (1 + 0.5 * (s.lv - 1))); s.g.scale.setScalar(1 + 0.1 * (s.lv - 1)); FX.spark(s.x, 1.3, s.z); UI.feed(s.name + ' is now level ' + s.lv, '#f2c14e'); }
  },
  // ---------- player input while building (called before the normal weapon keys) ----------
  toggle(v) { this.building = v; document.body.classList.toggle('building', v); document.querySelector('#tbtns [data-k=fire]').textContent = v ? 'PLACE' : 'FIRE'; document.querySelector('#tbtns [data-k=KeyR]').textContent = v ? 'TURN' : 'LOAD'; document.querySelector('#tbtns [data-k=KeyT]').textContent = v ? 'DONE' : 'BUILD'; if (this.ghost) { scene.remove(this.ghost); this.ghost = null; } this.why = null; Audio.ui(); this.bar(); },
  aimSpot() { const P = G.player, e = View.eye(), f = View.forward(); let d = f.y < -0.05 ? -e.y / f.y * Math.hypot(f.x, f.z) : 6; d = clamp(d, 1.6, 6.5); const l = Math.hypot(f.x, f.z) || 1; return [P.x + f.x / l * d, P.z + f.z / l * d]; },
  input() {
    if (!this.on) return; const P = G.player;
    // structure under the crosshair, for repair, upgrade and selling
    const e = View.eye(), f = View.forward(); let best = null, bt = 4.5;
    const l = Math.hypot(f.x, f.z) || 1; for (let t = 0.6; t < bt; t += 0.3) { const x = P.x + f.x / l * t, z = P.z + f.z / l * t, s = this.dist(this.core, x, z) < 0.1 ? this.core : this.list.find(q => this.dist(q, x, z) < 0.05); if (s) { best = s; break; } }
    this.aimed = P.alive ? best : null;
    if (Input.hit('KeyT') && P.alive) this.toggle(!this.building);
    if (this.aimed && Input.hit('KeyE')) this.use(this.aimed);
    if (!this.building) return;
    if (!P.alive) { this.toggle(false); return; }
    for (let i = 0; i < BUILD_ORDER.length; i++) if (Input.hit('Digit' + (i + 1))) { this.sel = i; Audio.ui(); this.bar(); }
    if (Input.wheel) { this.sel = (this.sel + (Input.wheel > 0 ? 1 : -1) + BUILD_ORDER.length) % BUILD_ORDER.length; this.bar(); }
    if (Input.hit('KeyR') || Input.rmbPressed) { this.rot = (this.rot + 1) % 2; Audio.ui(); }
    if (Input.hit('KeyX') && this.aimed && !this.aimed.core) { const s = this.aimed, v = Math.round(s.spent * 0.6 * s.hp / s.max); G.points += v; UI.feed('Sold ' + s.name + ' +' + v); Audio.buy(); this.remove(s, true); this.aimed = null; }
    const id = BUILD_ORDER[this.sel]; let [x, z] = this.aimSpot(); [x, z] = this.snap(id, x, z, this.rot); this.spot = [x, z]; this.why = this.check(id, x, z, this.rot) || (G.points < this.price(id) ? 'Not enough points' : null);
    if (!this.ghost || this.ghost.userData.id !== id) {
      if (this.ghost) scene.remove(this.ghost); this.ghost = this.mesh(id); this.ghost.userData.id = id; const m = this.gm || (this.gm = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false }));
      this.ghost.traverse(o => { if (o.isMesh) { o.material = m; o.castShadow = false; } });
      if (BUILD[id].turret) { const r = BUILD[id].turret.range, ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.12, r, 48).rotateX(-Math.PI / 2), m); ring.position.y = 0.06; this.ghost.add(ring); }
      scene.add(this.ghost);
    }
    this.gm.color.setHex(this.why ? 0xff4030 : 0x60ff90); this.ghost.position.set(x, 0.02, z); this.ghost.rotation.y = this.rot ? Math.PI / 2 : 0;
    if (Input.lmbPressed) this.place(id, x, z, this.rot);
    // these keys belong to building right now
    for (const k of ['KeyR', 'KeyG', 'KeyF', 'KeyV', 'KeyQ', 'KeyE', ...BUILD_ORDER.map((_, i) => 'Digit' + (i + 1))]) Input.pressed.delete(k); Input.wheel = 0; Input.lmbPressed = false;
  },
  // ---------- every frame ----------
  update(dt) {
    const C = this.core, P = G.player, night = G.state === 'wave' || G.state === 'pre', want = night ? 1 : 0;
    if (this.k !== want) { this.k = clamp(this.k + Math.sign(want - this.k) * dt / 3, 0, 1); setTime(this.k); }
    C.orb.position.y = 2.75 + Math.sin(G.time * 2) * 0.08; C.orb.material.color.setHex(C.hitT > 0 ? 0xffffff : C.hp < C.max * 0.35 ? 0xff5040 : 0x8affc0); C.L.color.setHex(C.hp < C.max * 0.35 ? 0xff6040 : 0x80ffc8); C.hitT -= dt;
    if (!P.alive && G.state !== 'dying') { this.downT -= dt; if (this.downT <= 0) this.revive(); }
    // traps
    this.trT = (this.trT || 0) - dt; if (this.trT <= 0) {
      this.trT = 0.25;
      for (const s of this.traps.slice()) for (const z of Z.list) {
        if (!z.alive || z.state === 'rise' || z.x < s.x0 - 0.2 || z.x > s.x1 + 0.2 || z.z < s.z0 - 0.2 || z.z > s.z1 + 0.2) continue;
        if (s.B.trap === 'wire') { z.slowT = 0.5; z.wired = 0.5; Z.damage(z, 3, { kind: 'trap' }); this.hurt(s, z.boss ? 14 : 1.2); } else { Z.damage(z, 14 + G.wave * 1.5, { kind: 'trap' }); this.hurt(s, z.boss ? 20 : 3.5); FX.blood(z.x, 0.4, z.z, 0, 0, 0.3); } if (s.hp <= 0) break;
      }
    }
    for (const s of this.list.slice()) {
      if (s.hitT > 0) { s.hitT -= dt; s.g.position.set(s.x + (s.hitT > 0 ? rand(-0.04, 0.04) : 0), 0, s.z + (s.hitT > 0 ? rand(-0.04, 0.04) : 0)); }
      if (s.B.heal) { s.cd -= dt; if (s.cd <= 0) { s.cd = 1; for (const q of this.list.concat(C)) if (q.hp < q.max && q !== s && Math.hypot(q.x - s.x, q.z - s.z) < 8.5) { q.hp = Math.min(q.max, q.hp + s.B.heal * (q.core ? 0.5 : 1)); FX.add.emit(q.x, 1.2, q.z, 0, 1, 0, 0.6, 0.15, 0.3, 0.8, 1, 0.8, 0, 0, 0); } } }
      if (s.B.turret) this.turret(s, dt);
    }
  },
  turret(s, dt) {
    const T = s.B.turret, y = s.id === 'tesla' ? 1.9 : 1.15, R = T.range + (s.lv - 1) * 1.5, dmg = T.dmg * [1, 1.7, 2.6][s.lv - 1]; s.cd -= dt; s.scan -= dt;
    const ok = z => z && z.alive && z.state !== 'rise' && Math.hypot(z.x - s.x, z.z - s.z) < R + 0.5;
    if (s.scan <= 0 || !ok(s.tgt)) {
      if (s.scan > 0) { return; } s.scan = 0.3; s.tgt = null; let bd = R;
      for (const z of Z.list) { if (!ok(z)) continue; const d = Math.hypot(z.x - s.x, z.z - s.z); if (d >= bd) continue; STRUCT_PASS = true; const c = losClear(s.x, y, s.z, z.x, 1.1 * z.s, z.z); STRUCT_PASS = false; if (c) { bd = d; s.tgt = z; } }
    }
    const z = s.tgt; if (!z) return; const dx = z.x - s.x, dz = z.z - s.z, d = Math.hypot(dx, dz) || 1, ty = 1.05 * z.s;
    if (s.head) { const want = Math.atan2(-dx, -dz); s.yaw += angDiff(s.yaw, want) * Math.min(1, dt * 12); s.head.rotation.y = s.yaw - s.g.rotation.y; if (Math.abs(angDiff(s.yaw, want)) > 0.35) return; }
    if (s.cd > 0) return; s.cd = T.cd;
    if (s.id === 'gun') {
      const mx = s.x + dx / d * 0.9, mz = s.z + dz / d * 0.9; FX.tracer(mx, y, mz, z.x + rand(-0.15, 0.15), ty + rand(-0.2, 0.2), z.z, 1, 0.85, 0.4, 0.06); FX.add.emit(mx, y, mz, 0, 0, 0, 0.05, 0.3, 1, 0.8, 0.35, 1, 0, 0, 0);
      Audio.turret(s.x, s.z); Z.damage(z, dmg, { kind: 'turret' }); if (Math.random() < 0.4) FX.blood(z.x, ty, z.z, dx / d, dz / d, 0.3);
    } else if (s.id === 'flame') {
      { const v = rand(7, 9); FX.add.emit(s.x + dx / d * 0.8, y, s.z + dz / d * 0.8, dx / d * v + rand(-0.7, 0.7), (ty - y) / d * v + rand(-0.3, 0.6), dz / d * v + rand(-0.7, 0.7), rand(0.3, 0.5), 0.14, 1, rand(0.3, 0.55), 0.06, 0.6, -2, 1.6, 4); } for (const q of Z.list) { if (!q.alive) continue; const ex = q.x - s.x, ez = q.z - s.z, e = Math.hypot(ex, ez); if (e < R && (ex * dx + ez * dz) / (e * d || 1) > 0.85) { Z.damage(q, dmg, { kind: 'fire', by: 'turret' }); } }
      if (Math.random() < 0.3) Audio.puff(s.x, s.z);
    } else {
      let cur = z, px = s.x, py = y, pz = s.z, k = 1; const seen = new Set();
      for (let i = 0; i < 3 + s.lv && cur; i++) { seen.add(cur); FX.arc(px, py, pz, cur.x, 1.1 * cur.s, cur.z); px = cur.x; py = 1.1 * cur.s; pz = cur.z; cur.slowT = 1.5; Z.damage(cur, dmg * k, { kind: 'turret' }); k *= 0.85; let nb = null, nd = 6; for (const q of Z.list) { if (!q.alive || seen.has(q)) continue; const e = Math.hypot(q.x - px, q.z - pz); if (e < nd) { nd = e; nb = q; } } cur = nb; }
      Audio.zap(s.x, s.z);
    }
  },
  revive() {
    const P = G.player, C = this.core; P.alive = true; P.hp = P.maxHp; P.x = C.x; P.z = C.z + 2.6; const p = { x: P.x, z: P.z }; collideCircle(p, 0.45); P.x = p.x; P.z = p.z; P.y = 0; P.vx = P.vz = P.vy = 0; P.knock.x = P.knock.z = 0; P.hurtFlash = 0;
    for (const { z } of Z.inRadius(P.x, 0, P.z, 5)) if (!z.boss) { const a = Math.atan2(z.z - P.z, z.x - P.x); z.kb.x += Math.cos(a) * 14; z.kb.z += Math.sin(a) * 14; }
    UI.banner('BACK ON YOUR FEET', '', 1.4); UI.refreshAll();
  },
  down() { const lost = Math.floor(G.points * 0.15); G.points -= lost; this.downT = 5; if (this.building) this.toggle(false); UI.banner('YOU ARE DOWN', 'BACK IN 5 SECONDS · LOST ' + lost + ' POINTS', 4.4); },
  // ---------- HUD ----------
  bar() {
    $('buildBar').innerHTML = BUILD_ORDER.map((id, i) => `<div class="bb ${this.sel === i ? 'on' : ''} ${G.points < this.price(id) ? 'poor' : ''}" data-i="${i}"><i>${i + 1}</i><canvas width="60" height="44" data-b="${id}"></canvas><b>${BUILD[id].name}</b><span>${this.price(id)}</span></div>`).join('') ;
    for (const c of $('buildBar').querySelectorAll('canvas')) this.icon(c, c.dataset.b);
    const B = BUILD[BUILD_ORDER[this.sel]]; $('buildInfo').textContent = B.name + '. ' + B.desc;
  },
  icons: {},
  icon(c, id) {
    const g = c.getContext('2d'); if (!this.icons[id]) { // tiny software side view of the model, no extra WebGL context
      const o = document.createElement('canvas'); o.width = 60; o.height = 44; const x = o.getContext('2d'), P = this.parts[id]().concat((this.parts[id + 'H'] ? this.parts[id + 'H']() : []).map(p => { p = p.slice(); p[6] += 1.05; return p; }));
      const k = id === 'tesla' ? 18 : BUILD[id].w === 2 ? 25 : 26; P.sort((a, b) => b[7] - a[7]); for (const p of P) { const flat = p[8] && Math.abs(p[8]) > 1.4, w = p[2] * k, h = (flat ? p[4] : p[3]) * k; x.fillStyle = '#' + p[1].toString(16).padStart(6, '0'); x.strokeStyle = 'rgba(0,0,0,.45)'; const X = 30 + (p[5] + p[7] * 0.35) * k - w / 2, Y = 41 - (p[6] + p[7] * 0.12) * k - h / 2; if (p[0] === 'cone' && !flat) { x.beginPath(); x.moveTo(X, Y + h); x.lineTo(X + w / 2, Y); x.lineTo(X + w, Y + h); x.fill(); } else if (p[0] === 'sph') { x.beginPath(); x.arc(X + w / 2, Y + h / 2, w / 2, 0, TAU); x.fill(); } else { x.fillRect(X, Y, w, h); x.strokeRect(X, Y, w, h); } }
      this.icons[id] = o;
    }
    g.drawImage(this.icons[id], 0, 0);
  },
  hud() {
    const C = this.core; $('coreFill').style.transform = `scaleX(${clamp(C.hp / C.max, 0, 1)})`; $('coreBar').classList.toggle('low', C.hp < C.max * 0.35);
    if (this.building) { let i = 0; for (const el of $('buildBar').children) el.classList.toggle('poor', G.points < this.price(BUILD_ORDER[i++])); }
    const s = this.aimed; if (!s) return this.building && this.why ? `<span style="color:#ff9080">${this.why}</span>` : '';
    const K = '<span class="kbd">E</span>', pc = Math.ceil(s.hp / s.max * 100) + '%'; let t = `${s.name}${s.lv > 1 ? ' level ' + s.lv : ''} · ${pc}`;
    if (s.hp < s.max - 1) t = K + `Repair ${t} · ${this.fixCost(s)} points`; else if (s.B && s.B.turret && s.lv < 3) t = K + `Upgrade ${s.name} to level ${s.lv + 1} · ${this.upCost(s)} points`;
    if (this.building && !s.core) t += ' &nbsp; <span class="kbd">X</span>Sell'; return t;
  }
};
