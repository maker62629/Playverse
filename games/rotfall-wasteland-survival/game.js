'use strict';
// ===== ROTFALL: game state, player, combat, waves, economy =====
const DIFFS = {
  recruit: { name: 'Recruit', hp: 0.75, dmg: 0.6, spd: 0.95, count: 0.85, scrap: 0.75, desc: 'Fewer, weaker dead. Good for learning the zones.' },
  survivor: { name: 'Survivor', hp: 1, dmg: 1, spd: 1, count: 1, scrap: 1, desc: 'The intended experience. Every wave is a fight.' },
  nightmare: { name: 'Nightmare', hp: 1.35, dmg: 1.5, spd: 1.08, count: 1.2, scrap: 1.6, desc: 'Faster, tougher, hungrier. +60% scrap.' }
};
const PERKS = {
  iron: { name: 'Iron Hide', ic: 'IH', col: '#c0302f', price: 2500, desc: '+50 max health.' },
  hands: { name: 'Quick Hands', ic: 'QH', col: '#3aa860', price: 2000, desc: 'Reload and swap 35% faster.' },
  fleet: { name: 'Fleet Foot', ic: 'FF', col: '#3a8ad0', price: 1800, desc: '+15% move speed, unlimited sprint.' },
  rapid: { name: 'Rapid Fire', ic: 'RF', col: '#d08a20', price: 3000, desc: '+20% fire rate on every gun.' },
  dead: { name: 'Deadeye', ic: 'DE', col: '#c8b040', price: 2200, desc: '+50% headshot damage.' },
  wind: { name: 'Second Wind', ic: 'SW', col: '#a050d0', price: 3500, desc: 'Get back up once when you go down.' },
  scav: { name: 'Scavenger', ic: 'SC', col: '#7a9a40', price: 1500, desc: 'Drops 80% more often; kills refill a little ammo.' }
};
const PERM = {
  vit: { name: 'Vitality', desc: '+10 max health per level.', costs: [100, 200, 350, 550, 800] },
  fire: { name: 'Firepower', desc: '+6% damage with every weapon per level.', costs: [150, 300, 500, 750, 1100] },
  hands: { name: 'Steady Hands', desc: '-7% reload time per level.', costs: [120, 250, 450, 700] },
  kit: { name: 'Field Kit', desc: '+300 starting points per level.', costs: [80, 180, 320, 500, 750] },
  belt: { name: 'Ammo Belt', desc: '+20% reserve ammo per level.', costs: [100, 220, 400, 650] },
  scav: { name: 'Lucky Find', desc: '+25% power-up drop chance per level.', costs: [200, 450, 800] },
  plate: { name: 'Body Armor', desc: 'Start each run with +25 armor per level.', costs: [150, 300, 500, 800] },
  fleet: { name: 'Runner\'s Legs', desc: '+4% move speed per level.', costs: [150, 350, 600] }
};
const LICENSES = { lmg: 300, flamer: 500, rocket: 700, tesla: 900 };
const START_KITS = { pistol: { name: 'Sidearm only', cost: 0 }, smg: { name: 'Vandal SMG kit', cost: 400 }, shotgun: { name: 'Breacher 12 kit', cost: 600 } };
const PICKUPS = {
  ammo: { name: 'MAX AMMO', col: 0x9be03c, css: '#9be03c', w: 26, letter: 'A' },
  insta: { name: 'INSTA-KILL', col: 0xff4030, css: '#ff6050', w: 16, letter: 'K', dur: 12 },
  double: { name: 'DOUBLE POINTS', col: 0xf2c14e, css: '#f2c14e', w: 18, letter: '2x', dur: 20 },
  nuke: { name: 'NUKE', col: 0xff8a20, css: '#ff9a40', w: 7, letter: 'N' },
  salvage: { name: 'SALVAGE +300', col: 0x60ffb0, css: '#60ffb0', w: 0, letter: 'S' },
  cash: { name: 'BONUS POINTS', col: 0x40d0a0, css: '#40d0a0', w: 18, letter: '$' },
  heal: { name: 'FIELD MEDKIT', col: 0xffffff, css: '#ffffff', w: 15, letter: '+' }
};

const G = {
  active: false, paused: false, state: 'idle', wave: 0, buffs: { insta: 0, double: 0 }, diff: DIFFS.survivor,
  player: { x: 0, y: 0, z: 0, vx: 0, vz: 0 },
  hpMul(w) { return (1 + (w - 1) * 0.1 + Math.pow(Math.max(0, w - 10), 1.5) * 0.04) * (Base.on ? 1 + (w - 1) * 0.13 + Math.pow(Math.max(0, w - 6), 2) * 0.012 : 1); },
  bossHpMul() { return this.diff.hp * (this.mode !== 'campaign' ? (1 + Math.max(0, this.wave - 20) * 0.07) * (1 + Math.floor((this.wave - 1) / 20) * 0.5) : 1); },
  dmgMul() { return (1 + SAVE.perm.fire * 0.06) * (this.wpnTier ? 1 : 1); },

  // ---------------- run lifecycle ----------------
  start(mapId, mode, diffId) {
    this.mapId = mapId; this.mode = mode; this.diffId = diffId; this.diff = DIFFS[diffId];
    buildMap(mapId); FX.reset(); Z.clear(); this.clearObjects();
    const pm = SAVE.perm;
    const P = this.player = {
      x: World.start.x, y: 0, z: World.start.z, vx: 0, vy: 0, vz: 0, yaw: World.start.yaw, pitch: 0, onGround: true, crouchK: 0, stamina: 1,
      maxHp: 100 + pm.vit * 10, hp: 100 + pm.vit * 10, armor: pm.plate * 25, regenT: 0, hurtFlash: 0, alive: true,
      weapons: [], cur: 0, last: 0, swapT: 0, reloadT: 0, reloading: false, fireCd: 0, adsK: 0, recoil: 0, bloom: 0, meleeT: 0, meleeHit: false, nades: 2, nadeCd: 0, flaming: false,
      bobT: 0, stepT: 0, landT: 0, kick: 0, swayX: 0, swayY: 0, shellsLoaded: 0, knock: { x: 0, z: 0 }
    };
    const kit = SAVE.startWeapon && (SAVE.startWeapon === 'pistol' || SAVE.startLic[SAVE.startWeapon]) ? SAVE.startWeapon : 'pistol';
    if (kit !== 'pistol') this.giveWeapon(kit, true);
    this.giveWeapon('pistol', true); P.cur = 0;
    this.perks = {}; this.buffs = { insta: 0, double: 0 }; this.secondWindUsed = false;
    this.points = 500 + pm.kit * 300; this.earned = 0; this.kills = 0; this.heads = 0; this.bossKills = 0; this.shots = 0; this.hits = 0; this.time = 0; this.wavesCleared = 0; this.meleeKills = 0;
    this.wave = 0; this.active = true; this.paused = false; this.boss = null; this.flowT = 0;
    this.slowmo = 1; this.deathT = 0;
    UI.setBoss(null); UI.hudOn(true); UI.refreshAll();
    View.setWeapon();
    Base.stop();
    if (mode === 'siege') { this.points += 500; Base.start(); this.state = 'inter'; this.stateT = 75; UI.banner('DAY 1', 'BUILD DEFENSES AROUND THE GENERATOR', 4); UI.refreshAll(); }
    else this.nextWave(true);
    Audio.music(true, 0.1, false);
    SAVE.stats.runs++; writeSave();
  },
  clearObjects() {
    for (const p of (this.projs || [])) if (p.mesh) scene.remove(p.mesh);
    for (const p of (this.puddles || [])) scene.remove(p.mesh);
    for (const p of (this.pickups || [])) scene.remove(p.mesh);
    for (const s of (this.waves || [])) scene.remove(s.mesh);
    this.projs = []; this.puddles = []; this.pickups = []; this.waves = [];
  },
  quit() {
    this.active = false; Audio.music(false); Audio.flame(false); Z.clear(); this.clearObjects(); Base.stop(); UI.hudOn(false); UI.setBoss(null);
  },
  nextWave(first = false) {
    this.wave++; const w = this.wave;
    this.state = 'pre'; this.stateT = first ? 3.5 : 3.0;
    const bossWave = w % 5 === 0;
    let total = bossWave ? Math.floor((6 + w * 0.8) * this.diff.count) : Math.floor((6 + w * 3.1 + Math.pow(w, 1.35) * 0.4) * this.diff.count);
    if (Base.on) total = Math.round(total * (bossWave ? 1.5 : 1.35));
    this.toSpawn = total; this.waveTotal = total; this.spawnT = 0; this.bossWave = bossWave; this.bossSpawned = false;
    this.bruteQueue = !bossWave && w >= 7 ? Math.floor((w - 4) / 3) : 0; this.bruteT = rand(8, 16);
    const bossType = bossWave ? BOSS_ORDER[(w / 5 - 1) % 4] : null; this.bossType = bossType;
    if (bossWave) {
      const playClip = UI.cineFor(bossType);
      if (playClip) { this.paused = true; UI.cine(playClip, ZT[bossType].name.toUpperCase(), 'WAVE ' + w, () => { this.paused = false; UI.relock(); }); }
      UI.banner((Base.on ? 'NIGHT ' : 'WAVE ') + w, ZT[bossType].name.toUpperCase() + ' APPROACHES', 3.0, true);
    } else if (Base.on) UI.banner('NIGHT ' + w, 'PROTECT THE GENERATOR', 2.6); else UI.banner('WAVE ' + w, pick(['THEY ARE COMING', 'HOLD THE LINE', 'THE DEAD WALK', 'NO RETREAT', 'STAY ALIVE', 'HERE THEY COME']), 2.6);
    Audio.waveStart(bossWave);
    Audio.music(true, clamp(w / 20, 0.1, 1), bossWave);
    // the sidearm is always resupplied at the start of a wave
    const sa = this.player.weapons.find(x => x.id === 'pistol'); if (sa && !first) sa.reserve = Math.max(sa.reserve, this.maxReserve(sa));
    UI.refreshWave();
  },
  waveCleared() {
    this.wavesCleared = this.wave; SAVE.stats.waves++;
    const bonus = 50 * this.wave + (this.bossWave ? 500 : 0); this.addPoints(bonus, 'WAVE BONUS');
    Audio.waveClear(); Audio.music(true, 0.05, false);
    UI.setBoss(null);
    // map progress
    const best = SAVE.best[this.mapId]; const k = this.mode === 'endless' ? 'e' : this.mode === 'siege' ? 's' : 'c';
    if (this.wave > best[k]) best[k] = this.wave;
    for (const [id, m] of Object.entries(MAPS)) if (m.unlock.wave && m.unlock.wave[0] === this.mapId && this.wave >= (Base.on ? 6 : m.unlock.wave[1]) && !SAVE.maps[id]) { SAVE.maps[id] = true; UI.toast(m.name.toUpperCase() + ' UNLOCKED'); }
    writeSave();
    if (this.mode === 'campaign' && this.wave >= 20) { this.victory(); return; }
    if (Base.on) { this.state = 'inter'; this.stateT = 60; Base.drops(3); this.player.hp = this.player.maxHp; UI.banner('DAWN', 'NIGHT ' + this.wave + ' SURVIVED · +' + bonus + ' POINTS', 3.4, false, '#ffd080'); return; }
    this.state = 'inter'; this.stateT = 30; this.interShop = false;
    UI.banner('WAVE ' + this.wave + ' SURVIVED', '+' + bonus + ' POINTS · PRESS B FOR THE SHOP', 3.2);
  },
  victory() {
    this.state = 'victory'; this.active = false; Audio.music(false);
    this.endRun(true);
  },
  endRun(won) {
    Audio.flame(false);
    const d = this.diff;
    const parts = [[Base.on ? 'Nights survived' : 'Waves cleared', Math.floor(this.wavesCleared * (Base.on ? 25 : 12))], ['Kills', Math.floor(this.kills * 0.5)], ['Headshots', Math.floor(this.heads * 0.25)], ['Bosses slain', this.bossKills * 90]];
    if (won) parts.push(['Campaign victory', 400]);
    let sum = parts.reduce((a, b) => a + b[1], 0); const total = Math.floor(sum * d.scrap);
    SAVE.scrap += total; SAVE.totalScrap += total;
    SAVE.stats.kills += this.kills; SAVE.stats.heads += this.heads; SAVE.stats.bossKills += this.bossKills; SAVE.stats.shots += this.shots; SAVE.stats.time += this.time;
    if (!won) SAVE.stats.deaths++; else SAVE.wins[this.mapId] = (SAVE.wins[this.mapId] || 0) + 1;
    writeSave();
    UI.over(won, parts, total);
  },

  // ---------------- economy ----------------
  addPoints(n, why) { if (this.buffs.double > 0 && !why) n *= 2; this.points += n; this.earned += n; UI.pointsPop(n); },
  spend(n) { if (this.points < n) { Audio.deny(); return false; } this.points -= n; Audio.buy(); UI.refreshAll(); return true; },
  giveWeapon(id, free = false) {
    const P = this.player, def = WEAPONS[id], belt = 1 + SAVE.perm.belt * 0.2;
    const w = { id, tier: 0, mag: def.mag, reserve: Math.floor(def.reserve * belt) };
    const idx = P.weapons.findIndex(x => x.id === id);
    if (idx >= 0) return;
    if (P.weapons.length < 3) { P.weapons.push(w); P.last = P.cur; P.cur = P.weapons.length - 1; }
    else { P.weapons[P.cur] = w; }
    P.reloading = false; P.swapT = 0.45; if (!free) View.setWeapon();
  },
  magSize(w) { return Math.floor(WEAPONS[w.id].mag * TIERS[w.tier].mag); },
  maxReserve(w) { return Math.floor(WEAPONS[w.id].reserve * TIERS[w.tier].mag * (1 + SAVE.perm.belt * 0.2)); },
  refill(w) { w.reserve = this.maxReserve(w); if (WEAPONS[w.id].kind === 'flame') w.mag = this.magSize(w); },
  ammoPrice(w) { return Math.floor(WEAPONS[w.id].ammo * (1 + w.tier * 0.5)); },
  shopBuy(kind, id) {
    const P = this.player;
    if (kind === 'weapon') { const def = WEAPONS[id]; if (P.weapons.some(w => w.id === id)) return; if (!this.spend(def.price)) return; this.giveWeapon(id); UI.feed('Bought ' + def.name); }
    else if (kind === 'ammo') { const w = P.weapons.find(w => w.id === id); if (!w || w.reserve >= this.maxReserve(w)) return; if (!this.spend(this.ammoPrice(w))) return; this.refill(w); }
    else if (kind === 'upgrade') { const w = P.weapons.find(w => w.id === id); if (!w || w.tier >= 2) return; if (!this.spend(TIERS[w.tier + 1].cost)) return; w.tier++; w.mag = this.magSize(w); this.refill(w); View.setWeapon(); UI.feed(WEAPONS[id].name + ' upgraded to ' + TIERS[w.tier].name); }
    else if (kind === 'armor') { if (P.armor >= 150) return; if (!this.spend(600)) return; P.armor = Math.min(150, P.armor + 50); }
    else if (kind === 'nades') { if (P.nades >= 6) return; if (!this.spend(400)) return; P.nades = Math.min(6, P.nades + 2); }
    else if (kind === 'heal') { if (P.hp >= P.maxHp) return; if (!this.spend(500)) return; P.hp = P.maxHp; }
    else if (kind === 'perk') { if (this.perks[id]) return; if (!this.spend(PERKS[id].price)) return; this.perks[id] = true; if (id === 'iron') { P.maxHp += 50; P.hp += 50; } UI.feed('Perk: ' + PERKS[id].name); }
    UI.refreshAll(); UI.renderShop();
  },

  // ---------------- player damage ----------------
  hurtPlayer(dmg, sx, sz, src) {
    const P = this.player; if (!P.alive || this.god) return;
    if (P.armor > 0) { const ab = Math.min(P.armor, dmg * 0.6); P.armor -= ab; dmg -= ab; }
    P.hp -= dmg; P.regenT = 4.5; P.hurtFlash = Math.min(1, P.hurtFlash + dmg / 40);
    Audio.hurt(); UI.hurtDir(Math.atan2(sx - P.x, sz - P.z)); View.punch(dmg);
    if (P.hp <= 0) this.playerDown(src);
  },
  knockPlayer(kx, kz, ky = 0) { const P = this.player; P.knock.x += kx; P.knock.z += kz; if (ky && P.onGround) { P.vy = ky; P.onGround = false; } },
  playerDown(src) {
    const P = this.player;
    if (this.perks.wind && !this.secondWindUsed) {
      this.secondWindUsed = true; P.hp = P.maxHp * 0.5; this.perks.wind = false;
      UI.banner('SECOND WIND', 'BACK ON YOUR FEET', 1.8); for (const r of Z.inRadius(P.x, 0, P.z, 6)) if (!r.z.boss) { Z.damage(r.z, 9999, { kind: 'explosion' }); }
      FX.explode(P.x, 0.5, P.z, 6, [0.7, 0.4, 1]); Audio.boom(P.x, P.z, 0.7); UI.refreshAll(); return;
    }
    if (Base.on) { P.alive = false; P.hp = 0; P.flaming = false; Audio.flame(false); Base.down(); return; }
    P.alive = false; P.hp = 0; this.state = 'dying'; this.deathT = 0; this.killedBy = src;
    Audio.music(false); Audio.flame(false);
  },

  // ---------------- kills & drops ----------------
  onKill(z, o) {
    this.kills++;
    let pts = z.minion ? 20 : z.T.pts; if (o.head) { pts += 40; this.heads++; } if (o.kind === 'melee') { pts += 70; this.meleeKills++; }
    if (o.kind === 'turret' || o.kind === 'trap' || o.by) pts = Math.round(pts * 0.3);
    if (o.kind !== 'self' && o.kind !== 'nuke') this.addPoints(pts);
    if (z.boss) {
      this.bossKills++; UI.setBoss(null); this.boss = null; this.toSpawn = 0; UI.banner(z.T.name.toUpperCase() + ' FALLS', '+' + z.T.pts + ' POINTS', 3.2, true); Audio.roar(z.x, z.z);
      this.spawnPickup('ammo', z.x + 1.5, z.z); this.spawnPickup('heal', z.x - 1.5, z.z);
    }
    UI.feed((o.head ? '☠ ' : '') + z.T.name + (o.head ? ' · HEADSHOT' : o.kind === 'melee' ? ' · MELEE' : ''), o.head ? '#f2c14e' : null);
    if (o.kind !== 'nuke' && !z.boss && !z.minion) {
      const chance = (0.03 + 0.004 * Math.min(this.wave, 20)) * (1 + SAVE.perm.scav * 0.25) * (this.perks.scav ? 1.8 : 1);
      if (Math.random() < chance) this.spawnPickup(null, z.x, z.z);
      if (this.perks.scav && Math.random() < 0.35) { const w = this.player.weapons[this.player.cur]; if (w) w.reserve = Math.min(this.maxReserve(w), w.reserve + Math.ceil(this.magSize(w) * 0.15)); }
    }
    if (o.kind !== 'explosion' && !z.T.bloat) Audio.flesh(z.x, z.z);
    UI.refreshWave();
  },
  spawnPickup(type, x, z) {
    if (!type) { const ks = Object.keys(PICKUPS); let tot = ks.reduce((a, k) => a + PICKUPS[k].w, 0), r = Math.random() * tot; for (const k of ks) { r -= PICKUPS[k].w; if (r <= 0) { type = k; break; } } }
    const d = PICKUPS[type];
    const g = new THREE.Group(); g.position.set(x, 0.9, z);
    const c = document.createElement('canvas'); c.width = c.height = 128; const cg = c.getContext('2d');
    cg.fillStyle = 'rgba(0,0,0,.55)'; cg.beginPath(); cg.arc(64, 64, 56, 0, TAU); cg.fill(); cg.lineWidth = 7; cg.strokeStyle = d.css; cg.stroke();
    cg.fillStyle = d.css; cg.font = 'bold 60px Impact, sans-serif'; cg.textAlign = 'center'; cg.textBaseline = 'middle'; cg.fillText(d.letter, 64, 68);
    const tex = new THREE.CanvasTexture(c);
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false })); spr.scale.setScalar(0.9); g.add(spr);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow(), color: d.col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 })); glow.scale.setScalar(2.4); g.add(glow);
    scene.add(g);
    this.pickups.push({ type, x, z, mesh: g, t: 0, life: 25, spr });
  },
  collectPickup(p) {
    const d = PICKUPS[p.type], P = this.player; Audio.pickup(); UI.banner(d.name, '', 1.4, false, d.css);
    if (p.type === 'ammo') { for (const w of P.weapons) { this.refill(w); } P.nades = Math.max(P.nades, Math.min(6, P.nades + 1)); }
    if (p.type === 'insta') this.buffs.insta = d.dur;
    if (p.type === 'double') this.buffs.double = d.dur;
    if (p.type === 'cash') this.addPoints(500, 'bonus');
    if (p.type === 'salvage') { this.addPoints(300, 'bonus'); if (Math.random() < 0.5) { P.nades = Math.min(6, P.nades + 1); } }
    if (p.type === 'heal') { P.hp = P.maxHp; P.armor = Math.min(150, P.armor + 50); }
    if (p.type === 'nuke') { UI.flash(0.9); Audio.boom(P.x, P.z, 1.2); for (const z of Z.list.slice()) if (z.alive && !z.boss) { Z.damage(z, 1e9, { kind: 'nuke' }); } else if (z.alive && z.boss) Z.damage(z, z.maxHp * 0.08, { kind: 'explosion' }); this.addPoints(400, 'nuke'); }
    UI.refreshAll();
  },

  // ---------------- projectiles / hazards ----------------
  lob(kind, x, y, z, tx, tz, speed, dmg) {
    const d = Math.hypot(tx - x, tz - z), t = clamp(d / speed, 0.45, kind === 'rock' ? 1.8 : 1.5), g = 14;
    const vx = (tx - x) / t, vz = (tz - z) / t, vy = (0.2 - y + 0.5 * g * t * t) / t;
    let mesh;
    if (kind === 'acid') { mesh = new THREE.Mesh(GEO.sph, zmat(0x9be03c, { emissive: 0x5aa010, emissiveIntensity: 1 })); mesh.scale.setScalar(0.32); }
    else { mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7), mat('rock', { map: TEX.concrete(), color: 0x8a8070 })); mesh.castShadow = true; }
    mesh.position.set(x, y, z); scene.add(mesh);
    this.projs.push({ kind, x, y, z, vx, vy, vz, g, mesh, dmg, life: 4, enemy: true });
  },
  fireRocket(x, y, z, dx, dy, dz, dmg, radius, speed) {
    const g = new THREE.Group(); const b = new THREE.Mesh(GEO.cone, vmMats().olive); b.scale.set(0.14, 0.5, 0.14); b.rotation.x = -Math.PI / 2; g.add(b);
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow(), color: 0xffa040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); fl.scale.setScalar(0.8); fl.position.z = 0.35; g.add(fl);
    g.position.set(x, y, z); g.lookAt(x - dx, y - dy, z - dz); scene.add(g);
    this.projs.push({ kind: 'rocket', x, y, z, vx: dx * speed, vy: dy * speed, vz: dz * speed, g: 0, mesh: g, dmg, radius, life: 4 });
  },
  throwNade() {
    const P = this.player; if (P.nades <= 0 || P.nadeCd > 0) return; P.nades--; P.nadeCd = 0.9;
    const f = View.forward(); const m = buildGrenadeMesh(); const x = P.x + f.x * 0.5, y = P.y + 1.5, z = P.z + f.z * 0.5; m.position.set(x, y, z); scene.add(m);
    this.projs.push({ kind: 'nade', x, y, z, vx: f.x * 17 + P.vx * 0.5, vy: f.y * 17 + 4, vz: f.z * 17 + P.vz * 0.5, g: 20, mesh: m, life: 2.1, dmg: 350 + this.wave * 30, radius: 6 });
    Audio.swap(); View.throwAnim(); UI.refreshAll();
  },
  explode(x, y, z, r, dmg, o = {}) {
    FX.explode(x, y, z, r, o.acid ? [0.5, 1, 0.2] : [1, 0.55, 0.15]); Audio.boom(x, z, o.acid ? 0.6 : 1);
    this.shake(o.acid ? 0.35 : 0.8, x, z);
    for (const { z: zz, d } of Z.inRadius(x, y, z, r)) {
      const k = 1 - clamp(d / r, 0, 1) * 0.7; const dir = Math.atan2(zz.z - z, zz.x - x);
      const res = Z.damage(zz, dmg * k * (o.player ? this.dmgMul() : 1), { kind: 'explosion', kb: zz.boss ? null : [Math.cos(dir) * 8 * k, Math.sin(dir) * 8 * k] });
      if (o.player) { this.hits++; if (!res.killed) this.addPoints(10); }
    }
    const P = this.player, pd = Math.hypot(P.x - x, P.z - z, (P.y + 1) - y);
    if (pd < r && P.alive) {
      const k = 1 - pd / r; let d = dmg * k;
      if (o.player) d = Math.min(40, d * 0.12);
      if (d > 1) { this.hurtPlayer(d, x, z, o.src || 'explosion'); const a = Math.atan2(P.z - z, P.x - x); this.knockPlayer(Math.cos(a) * 9 * k, Math.sin(a) * 9 * k, 4 * k); }
    }
    if (!o.player) Base.hurtRadius(x, z, r * 0.8, dmg * 1.5);
    if (o.acid) this.puddle(x, z, 2.4, 6, 10);
  },
  puddle(x, z, r, life, dps) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: TEX.acid(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3 }));
    m.position.set(x, 0.04, z); scene.add(m); this.puddles.push({ x, z, r, life, max: life, dps, mesh: m });
  },
  telegraph(x, z, r, t) {
    const m = new THREE.Mesh(new THREE.RingGeometry(r - 0.4, r, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(x, 0.06, z); scene.add(m); this.waves.push({ tele: true, x, z, r, t: 0, life: t, mesh: m });
  },
  shockwave(x, z, R, dmg) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffa060, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.position.set(x, 0.15, z); scene.add(m); this.waves.push({ x, z, R, t: 0, life: 0.65, mesh: m, dmg, hit: false });
  },
  shake(a, x, z) { const P = this.player; const d = x === undefined ? 0 : Math.hypot(P.x - x, P.z - z); FX.shake = Math.max(FX.shake, a * clamp(1 - d / 40, 0.15, 1)); },
  spawnNear(type, x, z) { const a = rand(0, TAU), d = rand(1.5, 4); const p = { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d }; collideCircle(p, 0.4); const m = Z.spawn(type, p.x, p.z, { noRise: type !== 'runner' }); m.minion = true; return m; },
  setBoss(z) { this.boss = z; UI.setBoss(z); },
  banner(a, b, t) { UI.banner(a, b, t, true); },

  updateObjects(dt) {
    const P = this.player;
    for (let i = this.projs.length - 1; i >= 0; i--) {
      const p = this.projs[i]; p.life -= dt; const ox = p.x, oy = p.y, oz = p.z;
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.mesh.position.set(p.x, p.y, p.z);
      let done = p.life <= 0;
      if (p.kind === 'acid' || p.kind === 'rock') {
        if (p.kind === 'acid') { if (Math.random() < 0.6) FX.add.emit(p.x, p.y, p.z, 0, 0, 0, 0.3, 0.18, 0.5, 1, 0.15, 0.7, 0, 1, 0); } else p.mesh.rotation.x += dt * 5;
        const pd = Math.hypot(P.x - p.x, P.z - p.z), py = p.y - P.y;
        if (pd < (p.kind === 'rock' ? 1.0 : 0.6) && py > -0.2 && py < 1.9) { this.hurtPlayer(p.dmg, p.x, p.z, p.kind); if (p.kind === 'acid') UI.acid(); done = true; }
        const g = groundHeightAt(p.x, p.z, p.y + 0.5, 0.1);
        if (p.y <= g + 0.05 || rayWorld(ox, oy, oz, p.x - ox, p.y - oy, p.z - oz, 1) < 1) {
          done = true;
          if (p.kind === 'acid') { FX.acid(p.x, p.y + 0.1, p.z, 14); Audio.splat(p.x, p.z); this.puddle(p.x, p.z, 1.6, 4.5, p.dmg * 0.9); Base.hurtRadius(p.x, p.z, 1.6, p.dmg * 2); }
          else { this.explode(p.x, 0.3, p.z, 3.5, p.dmg, { src: 'rock' }); FX.dust(p.x, 0.3, p.z, 20); }
        }
      } else if (p.kind === 'rocket') {
        FX.norm.emit(p.x, p.y, p.z, rand(-0.3, 0.3), rand(0, 0.4), rand(-0.3, 0.3), rand(0.8, 1.4), 0.35, 0.55, 0.52, 0.5, 0.5, -0.3, 1, 2.5);
        FX.add.emit(p.x, p.y, p.z, 0, 0, 0, 0.1, 0.3, 1, 0.6, 0.2, 1, 0, 0, 0);
        const sx = p.x - ox, sy = p.y - oy, sz = p.z - oz, sl = Math.hypot(sx, sy, sz);
        STRUCT_PASS = true; const wd = rayWorld(ox, oy, oz, sx / sl, sy / sl, sz / sl, sl); STRUCT_PASS = false; const zh = Z.raycast(ox, oy, oz, sx / sl, sy / sl, sz / sl, sl);
        if (zh.length || wd < sl) { const t = zh.length ? Math.min(zh[0].t, wd) : wd; const ex = ox + sx / sl * t, ey = oy + sy / sl * t, ez = oz + sz / sl * t; if (zh.length && zh[0].t <= wd) Z.damage(zh[0].z, p.dmg * 0.4 * this.dmgMul(), { kind: 'explosion' }); this.explode(ex, ey, ez, p.radius, p.dmg, { player: true }); done = true; }
        if (done && p.life <= 0) this.explode(p.x, p.y, p.z, p.radius, p.dmg, { player: true });
      } else if (p.kind === 'nade') {
        const gh = groundHeightAt(p.x, p.z, oy, 0.08);
        if (p.y < gh + 0.1) { p.y = gh + 0.1; if (Math.abs(p.vy) > 1.5) Audio.shell(); p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; }
        const q = { x: p.x, z: p.z }; if (collideCircle(q, 0.12, p.y - 0.1, p.y + 0.1)) { if (Math.abs(q.x - p.x) > 1e-4) p.vx *= -0.5; if (Math.abs(q.z - p.z) > 1e-4) p.vz *= -0.5; p.x = q.x; p.z = q.z; }
        p.mesh.rotation.x += p.vx * dt * 2; p.mesh.rotation.z += p.vz * dt * 2;
        if (p.life <= 0) { this.explode(p.x, p.y, p.z, p.radius, p.dmg, { player: true }); }
      }
      if (done) { scene.remove(p.mesh); this.projs.splice(i, 1); }
    }
    for (let i = this.puddles.length - 1; i >= 0; i--) {
      const p = this.puddles[i]; p.life -= dt; p.mesh.material.opacity = clamp(p.life / 1.2, 0, 1) * (0.75 + Math.sin(this.time * 9 + i) * 0.15);
      if (Math.random() < 0.15) FX.add.emit(p.x + rand(-p.r, p.r) * 0.7, 0.1, p.z + rand(-p.r, p.r) * 0.7, 0, rand(0.3, 1), 0, 0.6, 0.12, 0.5, 1, 0.2, 0.7, 0, 0, 0);
      if (Math.hypot(P.x - p.x, P.z - p.z) < p.r && P.y < 0.4 && P.alive) { this.hurtPlayer(p.dps * dt, p.x, p.z, 'acid'); UI.acid(0.35); }
      if (p.life <= 0) { scene.remove(p.mesh); this.puddles.splice(i, 1); }
    }
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]; w.t += dt; const k = w.t / w.life;
      if (w.tele) { w.mesh.material.opacity = 0.2 + 0.6 * Math.abs(Math.sin(w.t * 14)); w.mesh.scale.setScalar(0.4 + 0.6 * Math.min(1, k * 1.5)); }
      else {
        const r = w.R * k; w.mesh.scale.setScalar(Math.max(0.1, r)); w.mesh.material.opacity = 0.9 * (1 - k);
        if (Math.random() < 0.8) { const a = rand(0, TAU); FX.dust(w.x + Math.cos(a) * r, 0.1, w.z + Math.sin(a) * r, 1); }
        const pd = Math.hypot(P.x - w.x, P.z - w.z);
        if (!w.hit && Math.abs(pd - r) < 1.0 && P.y < 0.35 && P.alive) { w.hit = true; this.hurtPlayer(w.dmg, w.x, w.z, 'shockwave'); this.knockPlayer((P.x - w.x) / pd * 8, (P.z - w.z) / pd * 8, 4); }
      }
      if (k >= 1) { scene.remove(w.mesh); this.waves.splice(i, 1); }
    }
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i]; p.t += dt; p.life -= dt;
      p.mesh.position.y = 0.9 + Math.sin(p.t * 3) * 0.15; p.mesh.visible = p.life > 5 || Math.sin(p.t * 20) > 0;
      if (Math.hypot(P.x - p.x, P.z - p.z) < 1.5 && P.alive) { this.collectPickup(p); scene.remove(p.mesh); this.pickups.splice(i, 1); continue; }
      if (p.life <= 0) { scene.remove(p.mesh); this.pickups.splice(i, 1); }
    }
  },

  // ---------------- wave director ----------------
  pickSpawn() {
    const P = this.player, minD = World.indoor ? 11 : 16;
    let cands = World.spawns.filter(s => Math.hypot(s.x - P.x, s.z - P.z) > minD);
    if (!cands.length) cands = World.spawns;
    cands.sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z));
    const s = cands[Math.floor(Math.pow(Math.random(), 1.6) * Math.min(cands.length, 7))];
    // jitter, keep in walkable space
    for (let k = 0; k < 6; k++) {
      const x = s.x + rand(-2.5, 2.5), z = s.z + rand(-2.5, 2.5); const idx = navCell(x, z);
      if (!World.nav.blocked[idx] && World.nav.cost[idx] < 1e9) return { x, z, vent: s.vent };
    }
    const idx = nearestFree(navCell(s.x, s.z)); const n = World.nav; return { x: n.x0 + (idx % n.W + 0.5) * n.cs, z: n.z0 + (((idx / n.W) | 0) + 0.5) * n.cs, vent: s.vent };
  },
  rollType() {
    const w = this.wave; const tbl = [['walker', 1]];
    if (w >= 2) tbl.push(['runner', Math.min(0.42, 0.1 + w * 0.025)]);
    if (w >= 4) tbl.push(['spitter', Math.min(0.2, 0.06 + (w - 4) * 0.012)]);
    if (w >= 6) tbl.push(['bloater', Math.min(0.14, 0.05 + (w - 6) * 0.008)]);
    if (w >= 12) tbl.push(['crawler', 0.12]);
    let tot = tbl.reduce((a, b) => a + b[1], 0), r = Math.random() * tot;
    for (const [t, wt] of tbl) { r -= wt; if (r <= 0) return t; } return 'walker';
  },
  maxAlive() { return Math.min(LITE ? 16 : 28, Math.floor((Base.on ? 10 : 8) + this.wave * (Base.on ? 2 : 1.2))); },
  updateWaves(dt) {
    if (this.state === 'pre') { this.stateT -= dt; if (this.stateT <= 0) { this.state = 'wave'; this.spawnT = 0; } return; }
    if (this.state === 'inter') {
      if (!this.paused) this.stateT -= dt;
      if (this.stateT <= 0) this.nextWave();
      return;
    }
    if (this.state !== 'wave') return;
    this.fewT = (this.toSpawn <= 0 && this.bruteQueue <= 0 && Z.alive <= 3) ? (this.fewT || 0) + dt : 0;
    if (this.bossWave && !this.bossSpawned && this.time > 0) {
      this.bossSpawned = true; const s = this.pickSpawn(); Z.spawn(this.bossType, s.x, s.z, { vent: s.vent });
    }
    this.spawnT -= dt;
    const cap = this.bossWave ? Math.min(10, 4 + this.wave / 3) : this.maxAlive();
    const nonBossAlive = Z.alive - (this.boss ? 1 : 0);
    if (this.toSpawn > 0 && this.spawnT <= 0 && nonBossAlive < cap) {
      const s = this.pickSpawn(); Z.spawn(this.rollType(), s.x, s.z, { vent: s.vent }); this.toSpawn--;
      this.spawnT = Math.max(0.25, (this.bossWave ? 2.4 : 1.6) - this.wave * 0.05) * rand(0.6, 1.3) * (Base.on ? 0.65 : 1);
    }
    if (this.bruteQueue > 0) { this.bruteT -= dt; if (this.bruteT <= 0) { const s = this.pickSpawn(); Z.spawn('brute', s.x, s.z, { vent: s.vent }); this.bruteQueue--; this.bruteT = rand(10, 18); } }
    if (this.toSpawn <= 0 && this.bruteQueue <= 0 && Z.alive <= 0 && (!this.bossWave || this.bossSpawned)) this.waveCleared();
  },

  // ---------------- main update ----------------
  update(dt) {
    if (!this.active) return;
    if (this.state === 'dying') {
      this.deathT += dt; View.deathCam(this.deathT); Z.update(dt * 0.3); FX.update(dt * 0.3);
      if (this.deathT > 2.6 && !this.overShown) { this.overShown = true; this.active = false; this.endRun(false); }
      return;
    }
    this.overShown = false;
    this.time += dt;
    for (const k in this.buffs) if (this.buffs[k] > 0) this.buffs[k] = Math.max(0, this.buffs[k] - dt);
    if (Base.on) Base.input();
    Player.update(dt);
    this.flowT -= dt; if (this.flowT <= 0) { if (Base.on) Base.flow(); else updateFlow([[this.player.x, this.player.z, 0]]); this.flowT = LITE ? 0.35 : 0.22; }
    if (Base.on) { Base.update(dt); if (this.state === 'dying') return; }
    this.updateWaves(dt);
    Z.update(dt);
    this.updateObjects(dt);
    FX.update(dt);
  }
};

// ===================== PLAYER =====================
const Player = {
  cur() { const P = G.player; return P.weapons[P.cur]; },
  def() { const w = this.cur(); return w ? WEAPONS[w.id] : null; },
  switchTo(i) {
    const P = G.player; if (i === P.cur || i < 0 || i >= P.weapons.length || P.meleeT > 0) return;
    P.last = P.cur; P.cur = i; P.reloading = false; P.swapT = G.perks.hands ? 0.28 : 0.42; P.fireCd = Math.max(P.fireCd, 0.2); Audio.swap(); Audio.flame(false); P.flaming = false;
    View.setWeapon(); UI.refreshAll();
  },
  reload() {
    const P = G.player, w = this.cur(), d = this.def(); if (!w || P.reloading || P.swapT > 0 || P.meleeT > 0) return;
    if (w.mag >= G.magSize(w) || w.reserve <= 0) return;
    P.reloading = true; const k = (1 - SAVE.perm.hands * 0.07) * (G.perks.hands ? 0.65 : 1);
    P.reloadT = d.shell ? d.reload * k : d.reload * k; P.reloadMax = P.reloadT; Audio.reload(0); P.reloadSound = false;
  },
  update(dt) {
    const P = G.player; if (!P.alive) return;
    const w = this.cur(), d = this.def();
    // --- look ---
    const sensK = (S().sens * 0.0022) * (camera.fov / S().fov);
    P.yaw -= Input.mx * sensK; P.pitch -= Input.my * sensK * (S().invertY ? -1 : 1); P.pitch = clamp(P.pitch, -1.5, 1.5);
    // --- input actions ---
    if (Input.hit('Digit1')) this.switchTo(0); if (Input.hit('Digit2')) this.switchTo(1); if (Input.hit('Digit3')) this.switchTo(2);
    if (Input.wheel) this.switchTo((P.cur + (Input.wheel > 0 ? 1 : -1) + P.weapons.length) % P.weapons.length);
    if (Input.hit('KeyQ')) this.switchTo(P.last);
    if (Input.hit('KeyR')) this.reload();
    if ((Input.hit('KeyF') || Input.hit('KeyV')) && P.meleeT <= 0 && P.swapT <= 0) { P.meleeT = 0.5; P.meleeHit = false; P.reloading = false; Audio.melee(); Audio.flame(false); P.flaming = false; }
    if (Input.hit('KeyG')) G.throwNade();
    // --- movement ---
    const fwd = (Input.down('KeyW') ? 1 : 0) - (Input.down('KeyS') ? 1 : 0), str = (Input.down('KeyD') ? 1 : 0) - (Input.down('KeyA') ? 1 : 0);
    const crouch = Input.down('KeyC') || Input.down('ControlLeft');
    P.crouchK = damp(P.crouchK, crouch ? 1 : 0, 12, dt);
    const ads = Input.rmb && !Base.building && P.swapT <= 0 && P.meleeT <= 0 && !P.reloading;
    const wantSprint = Input.down('ShiftLeft') && fwd > 0 && !crouch && !ads;
    const unlimited = !!G.perks.fleet;
    const sprint = wantSprint && (P.stamina > 0.05 || unlimited) && P.onGround !== null;
    if (sprint && !unlimited) P.stamina = Math.max(0, P.stamina - dt / 5); else P.stamina = Math.min(1, P.stamina + dt / 3.5);
    let spd = 5.3 * (1 + SAVE.perm.fleet * 0.04) * (G.perks.fleet ? 1.15 : 1) * ((d && d.move) || 1);
    if (sprint) { spd *= 1.55; if (P.reloading && !G.perks.hands) { } }
    if (crouch) spd *= 0.55; if (P.adsK > 0.5) spd *= 0.65;
    const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
    let mx = -sy * fwd + cy * str, mz = -cy * fwd - sy * str; const ml = Math.hypot(mx, mz); if (ml > 0) { mx /= ml; mz /= ml; }
    const accel = P.onGround ? 14 : 3;
    P.vx = damp(P.vx, mx * spd, accel, dt); P.vz = damp(P.vz, mz * spd, accel, dt);
    if (Input.hit('Space') && P.onGround) { P.vy = 6.8; P.onGround = false; }
    P.vy -= 19 * dt;
    P.x += (P.vx + P.knock.x) * dt; P.z += (P.vz + P.knock.z) * dt; P.y += P.vy * dt;
    P.knock.x *= Math.exp(-5 * dt); P.knock.z *= Math.exp(-5 * dt);
    const pp = { x: P.x, z: P.z }; STRUCT_PASS = true; collideCircle(pp, 0.36, P.y + 0.45, P.y + 1.75); STRUCT_PASS = false; P.x = pp.x; P.z = pp.z;
    const gh = groundHeightAt(P.x, P.z, P.y, 0.3);
    if (P.y <= gh) { if (!P.onGround && P.vy < -6) { Audio.land(); View.land(P.vy); } P.y = gh; P.vy = 0; P.onGround = true; }
    else if (P.y > gh + 0.05) P.onGround = false;
    // footsteps
    const hs = Math.hypot(P.vx, P.vz);
    if (P.onGround && hs > 1) { P.bobT += dt * hs * 1.25; P.stepT -= dt * hs; if (P.stepT <= 0) { P.stepT = 2.4; Audio.step(sprint); } }
    P.sprinting = sprint && hs > 3;
    // --- regen ---
    P.regenT -= dt; if (P.regenT <= 0 && P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + 9 * dt);
    P.hurtFlash = Math.max(0, P.hurtFlash - dt * 1.6);
    // --- weapon state ---
    P.adsK = damp(P.adsK, ads ? 1 : 0, 16, dt);
    P.fireCd -= dt; P.swapT = Math.max(0, P.swapT - dt); P.nadeCd -= dt; P.bloom = Math.max(0, P.bloom - dt * 2.5);
    P.recoil = damp(P.recoil, 0, 7, dt);
    if (P.meleeT > 0) {
      P.meleeT -= dt;
      if (!P.meleeHit && P.meleeT < 0.36) {
        P.meleeHit = true; const f = View.forward(); let any = false;
        for (const zz of Z.list) {
          if (!zz.alive || zz.state === 'rise') continue; const dx = zz.x - P.x, dz = zz.z - P.z, dd = Math.hypot(dx, dz);
          if (dd < 2.3 + zz.T.r * zz.s && (dx * f.x + dz * f.z) / Math.max(dd, 0.01) > 0.45) {
            any = true; const r = Z.damage(zz, (150 + G.wave * 18) * G.dmgMul(), { kind: 'melee', kb: zz.boss ? null : [dx / dd * 5, dz / dd * 5] });
            FX.blood(zz.x, 1.3 * zz.s, zz.z, -dx / dd, -dz / dd, 1.5); if (!r.killed) G.addPoints(10); UI.hit(r.killed, false); G.hits++;
          }
        }
        if (any) { Audio.meleeHit(); G.shake(0.15); }
      }
    }
    if (!w) return;
    if (P.reloading) {
      P.reloadT -= dt;
      if (d.shell) {
        if (P.reloadT <= 0) { if (w.reserve > 0 && w.mag < G.magSize(w)) { w.mag++; w.reserve--; Audio.shell(); P.reloadT = P.reloadMax; UI.refreshAmmo(); } if (w.mag >= G.magSize(w) || w.reserve <= 0) { P.reloading = false; Audio.reload(1); } }
        if (Input.lmbPressed && w.mag > 0) P.reloading = false;
      } else {
        if (!P.reloadSound && P.reloadT < P.reloadMax * 0.45) { P.reloadSound = true; Audio.reload(1); }
        if (P.reloadT <= 0) { const need = G.magSize(w) - w.mag, take = Math.min(need, w.reserve); w.mag += take; w.reserve -= take; P.reloading = false; UI.refreshAmmo(); }
      }
    }
    // --- firing ---
    const canFire = !Base.building && P.swapT <= 0 && P.meleeT <= 0 && !P.reloading && !P.sprinting;
    const trig = d.auto ? Input.lmb : Input.lmbPressed;
    if (d.kind === 'flame') {
      const firing = canFire && Input.lmb && w.mag > 0;
      if (firing) {
        w.mag = Math.max(0, w.mag - d.fuel * dt); if (!P.flaming) { P.flaming = true; Audio.flame(true); }
        const o = View.muzzleWorld(), f = View.forward();
        FX.flame(o.x, o.y, o.z, f.x, f.y, f.z, 13); FX.flashL.position.set(o.x + f.x * 2, o.y, o.z + f.z * 2); FX.flashT = 0.05;
        P.flameTick = (P.flameTick || 0) - dt;
        if (P.flameTick <= 0) {
          P.flameTick = 0.1; const cosA = Math.cos(0.38), tdmg = d.dmg * 0.1 * TIERS[w.tier].dmg * G.dmgMul();
          for (const zz of Z.list) {
            if (!zz.alive) continue; const dx = zz.x - P.x, dz = zz.z - P.z, dy = 1.0 * zz.s - (P.y + 1.5), dd = Math.hypot(dx, dz);
            if (dd > d.range + zz.T.r * zz.s || dd < 0.01) continue; if ((dx * f.x + dz * f.z) / dd < cosA) continue;
            if (!losClear(P.x, P.y + 1.4, P.z, zz.x, 1.0 * zz.s, zz.z)) continue;
            const r = Z.damage(zz, tdmg, { kind: 'fire' }); zz.burn = 3; G.hits++; if (!r.killed && Math.random() < 0.35) G.addPoints(10); UI.hit(r.killed, false, true);
          }
          UI.refreshAmmo();
        }
        View.kick(0.004);
      } else if (P.flaming) { P.flaming = false; Audio.flame(false); }
      if (w.mag <= 0 && Input.lmbPressed) { Audio.dry(); this.reload(); }
      return;
    }
    if (canFire && trig && P.fireCd <= 0) {
      if (w.mag <= 0) { if (Input.lmbPressed) { Audio.dry(); this.reload(); } P.fireCd = 0.2; return; }
      this.fire(w, d);
    }
    if (w.mag <= 0 && !P.reloading && w.reserve > 0 && P.fireCd < -0.25) this.reload();
  },
  fire(w, d) {
    const P = G.player, tier = TIERS[w.tier];
    const rate = (d.rpm || 60) * tier.rate * (G.perks.rapid ? 1.2 : 1);
    P.fireCd = 60 / rate; w.mag--; G.shots++;
    Audio.shot(d.snd);
    // read the aim BEFORE recoil is applied: the shot goes exactly where the crosshair/sight points
    const eye = View.eye(), f = View.forward().clone(), right = View.right().clone(), up = View.up().clone();
    const o = View.muzzleWorld();
    FX.muzzle(o.x, o.y, o.z, f.x, f.y, f.z, d.id === 'shotgun' || d.kind === 'rocket' ? 2 : 1);
    View.fireAnim(d);
    const kick = d.recoil * (P.adsK > 0.5 ? 0.6 : 1) * (P.crouchK > 0.5 ? 0.75 : 1);
    P.recoil += kick; P.pitch += kick * 0.35; P.yaw += rand(-kick, kick) * 0.25;
    const dmgBase = d.dmg * tier.dmg * G.dmgMul();
    if (d.kind === 'rocket') { G.fireRocket(o.x + f.x * 0.4, o.y + f.y * 0.4, o.z + f.z * 0.4, f.x, f.y, f.z, dmgBase, d.radius, d.speed); G.shake(0.2); UI.refreshAmmo(); return; }
    if (d.kind === 'tesla') { this.tesla(eye, f, d, dmgBase, w); UI.refreshAmmo(); return; }
    // hitscan (your own walls never stop your bullets)
    const moving = Math.hypot(P.vx, P.vz) > 1.5, air = !P.onGround;
    let spread = lerp(d.spread, d.ads ?? d.spread, P.adsK) + P.bloom * (1 - P.adsK * 0.6);
    if (moving) spread *= 1.5; if (air) spread *= 2.2; if (P.crouchK > 0.5) spread *= 0.75;
    if (d.scope && P.adsK < 0.85) spread = Math.max(spread, d.spread);
    if (d.scope && P.adsK >= 0.85) spread = (moving ? 0.004 : 0) + (air ? 0.02 : 0); // scoped: the reticle centre is where the round goes
    P.bloom = Math.min(0.05, P.bloom + (d.auto ? d.spread * 0.25 : d.spread * 0.5));
    const pel = d.pellets || 1; const hitZ = new Map(); let anyHit = false, anyHead = false, anyKill = false;
    for (let i = 0; i < pel; i++) {
      const a = rand(0, TAU), r = spread * Math.sqrt(Math.random());
      let dx = f.x + (right.x * Math.cos(a) + up.x * Math.sin(a)) * r, dy = f.y + (right.y * Math.cos(a) + up.y * Math.sin(a)) * r, dz = f.z + (right.z * Math.cos(a) + up.z * Math.sin(a)) * r;
      const L = Math.hypot(dx, dy, dz); dx /= L; dy /= L; dz /= L;
      STRUCT_PASS = true; const wd = rayWorld(eye.x, eye.y, eye.z, dx, dy, dz, d.range); STRUCT_PASS = false;
      const hits = Z.raycast(eye.x, eye.y, eye.z, dx, dy, dz, wd, (d.pen || 0) + 1);
      let endT = wd, pen = d.pen || 0, mul = 1;
      for (const h of hits) {
        const zz = h.z; const head = h.head; let dmg = dmgBase * mul * (head ? d.head * (G.perks.dead ? 1.5 : 1) : 1);
        // falloff for shotgun / smg at range
        if (d.id === 'shotgun') dmg *= clamp(1.25 - h.t / 18, 0.25, 1);
        const res = Z.damage(zz, dmg, { head, kind: 'bullet', kb: zz.boss ? null : [dx * (d.id === 'shotgun' ? 1.2 : 0.4), dz * (d.id === 'shotgun' ? 1.2 : 0.4)] });
        const hx = eye.x + dx * h.t, hy = eye.y + dy * h.t, hz = eye.z + dz * h.t;
        FX.blood(hx, hy, hz, dx, dz, head ? 1.4 : 0.7, zz.type === 'spitter' || zz.type === 'crawler' || zz.type === 'brood' ? [0.25, 0.4, 0.05] : undefined);
        if (!hitZ.has(zz)) { hitZ.set(zz, true); if (!res.killed) G.addPoints(10); }
        anyHit = true; anyHead = anyHead || head; anyKill = anyKill || res.killed; G.hits++;
        if (S().dmgNums) UI.dmgNumber(hx, hy, hz, res.dealt, head);
        endT = h.t; if (pen-- <= 0) break; mul *= 0.75; endT = wd;
      }
      const ex = eye.x + dx * endT, ey = eye.y + dy * endT, ez = eye.z + dz * endT;
      if (!anyHit || endT === wd) { if (wd < d.range) { if (ey < 0.05) FX.dust(ex, 0.05, ez, 2, World.indoor ? [0.35, 0.36, 0.35] : [0.45, 0.4, 0.33]); else FX.spark(ex, ey, ez, -dx * 0.3, 0.5, -dz * 0.3); } }
      if (i < 3 && (pel > 1 || Math.random() < (d.auto ? 0.6 : 1))) FX.tracer(o.x, o.y, o.z, ex, ey, ez, 1, 0.75, 0.4, d.id === 'sniper' ? 0.18 : 0.05);
    }
    if (anyHit) UI.hit(anyKill, anyHead);
    UI.refreshAmmo();
  },
  tesla(eye, f, d, dmg, w) {
    let hits = Z.raycast(eye.x, eye.y, eye.z, f.x, f.y, f.z, rayWorld(eye.x, eye.y, eye.z, f.x, f.y, f.z, d.range));
    let first = hits[0] ? hits[0].z : null;
    const o = View.muzzleWorld(); FX.flashL.color.setHex(0x80c0ff);
    if (!first) { // aim assist cone
      let best = null, bd = 0.97; for (const zz of Z.list) { if (!zz.alive) continue; const dx = zz.x - eye.x, dy = 1.1 * zz.s - eye.y, dz = zz.z - eye.z, L = Math.hypot(dx, dy, dz); if (L > d.range) continue; const dot = (dx * f.x + dy * f.y + dz * f.z) / L; if (dot > bd && losClear(eye.x, eye.y, eye.z, zz.x, 1.1 * zz.s, zz.z)) { bd = dot; best = zz; } } first = best;
    }
    if (!first) { const wd = rayWorld(eye.x, eye.y, eye.z, f.x, f.y, f.z, 25); FX.arc(o.x, o.y, o.z, eye.x + f.x * wd, eye.y + f.y * wd, eye.z + f.z * wd); return; }
    const visited = new Set(); let cur = first, px = o.x, py = o.y, pz = o.z, k = 1, killed = false;
    for (let j = 0; j <= d.chain + w.tier && cur; j++) {
      visited.add(cur); const cy = 1.1 * cur.s;
      FX.arc(px, py, pz, cur.x, cy, cur.z); Audio.zap(cur.x, cur.z);
      const r = Z.damage(cur, dmg * k, { kind: 'tesla' }); cur.slowT = 1.2; G.hits++; if (!r.killed) G.addPoints(10); killed = killed || r.killed;
      if (S().dmgNums) UI.dmgNumber(cur.x, cy, cur.z, r.dealt, false);
      px = cur.x; py = cy; pz = cur.z; k *= 0.85;
      let nb = null, nd = d.chainR; for (const zz of Z.list) { if (!zz.alive || visited.has(zz)) continue; const dd = Math.hypot(zz.x - px, zz.z - pz); if (dd < nd) { nd = dd; nb = zz; } }
      cur = nb;
    }
    UI.hit(killed, false);
  }
};
