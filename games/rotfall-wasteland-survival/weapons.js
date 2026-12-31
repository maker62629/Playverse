'use strict';
// ===== ROTFALL: weapons (stats + viewmodels) =====
const WEAPONS = {
  pistol: { name: 'M9 Sidearm', short: 'SIDEARM', kind: 'hit', dmg: 40, rpm: 380, mag: 12, reserve: 96, reload: 1.35, spread: 0.012, ads: 0.004, pellets: 1, auto: false, head: 2.5, pen: 0, recoil: 0.03, range: 90, price: 0, ammo: 200, snd: 'pistol', desc: 'Reliable semi-auto. Never runs dry for long.' },
  revolver: { name: 'Bulldog .44', short: 'BULLDOG', kind: 'hit', dmg: 105, rpm: 150, mag: 6, reserve: 42, reload: 2.1, spread: 0.008, ads: 0.002, pellets: 1, auto: false, head: 2.6, pen: 1, recoil: 0.09, range: 100, price: 900, ammo: 300, snd: 'revolver', desc: 'Six heavy rounds that punch through one body.' },
  smg: { name: 'Vandal SMG', short: 'VANDAL', kind: 'hit', dmg: 22, rpm: 880, mag: 32, reserve: 224, reload: 1.7, spread: 0.03, ads: 0.013, pellets: 1, auto: true, head: 1.8, pen: 0, recoil: 0.012, range: 60, price: 1250, ammo: 400, snd: 'smg', move: 1.05, desc: 'Sprays fast and moves faster. Hungry for ammo.' },
  shotgun: { name: 'Breacher 12', short: 'BREACHER', kind: 'hit', dmg: 17, rpm: 80, mag: 6, reserve: 42, reload: 0.42, shell: true, spread: 0.075, ads: 0.06, pellets: 9, auto: false, head: 1.5, pen: 0, recoil: 0.1, range: 30, price: 1500, ammo: 400, snd: 'shotgun', desc: 'Nine pellets of close-range certainty.' },
  rifle: { name: 'Ranger AR', short: 'RANGER', kind: 'hit', dmg: 38, rpm: 620, mag: 30, reserve: 210, reload: 2.0, spread: 0.02, ads: 0.005, pellets: 1, auto: true, head: 2.0, pen: 1, recoil: 0.018, range: 120, price: 2000, ammo: 500, snd: 'rifle', desc: 'All-rounder assault rifle. Rounds pierce one target.' },
  sniper: { name: 'Longshot .50', short: 'LONGSHOT', kind: 'hit', dmg: 320, rpm: 48, mag: 5, reserve: 35, reload: 2.8, spread: 0.06, ads: 0.0, pellets: 1, auto: false, head: 3.0, pen: 4, recoil: 0.14, range: 200, zoom: 0.3, scope: true, price: 2600, ammo: 600, snd: 'sniper', move: 0.92, desc: 'Scoped anti-material rifle. Rips through a whole line.' },
  lmg: { name: 'Ripsaw LMG', short: 'RIPSAW', kind: 'hit', dmg: 36, rpm: 720, mag: 100, reserve: 300, reload: 4.2, spread: 0.034, ads: 0.01, pellets: 1, auto: true, head: 1.8, pen: 1, recoil: 0.016, range: 110, price: 3200, ammo: 800, snd: 'lmg', move: 0.85, lic: 'lmg', desc: 'A hundred-round belt. Hold the trigger, hold the line.' },
  flamer: { name: 'Hellfire Torch', short: 'HELLFIRE', kind: 'flame', dmg: 140, rpm: 0, mag: 100, reserve: 300, reload: 2.6, spread: 0.0, auto: true, head: 1, burn: 30, range: 9, fuel: 18, price: 3000, ammo: 700, snd: 'flamer', move: 0.95, lic: 'flamer', desc: 'Cone of fire that sets the horde ablaze.' },
  rocket: { name: 'Thunder RPG', short: 'THUNDER', kind: 'rocket', dmg: 650, rpm: 60, mag: 1, reserve: 10, reload: 2.4, spread: 0.004, ads: 0.0, auto: false, head: 1, radius: 5.5, speed: 38, recoil: 0.12, price: 4000, ammo: 900, snd: 'rocket', move: 0.9, lic: 'rocket', desc: 'One rocket, one crowd problem solved. Mind the blast.' },
  tesla: { name: 'Arc Tesla', short: 'ARC', kind: 'tesla', dmg: 160, rpm: 110, mag: 12, reserve: 48, reload: 2.6, spread: 0, ads: 0, auto: false, head: 1, chain: 5, chainR: 7.5, range: 40, recoil: 0.05, price: 5000, ammo: 1000, snd: 'tesla', lic: 'tesla', desc: 'Lightning jumps between up to six of the dead.' }
};
const WEAPON_ORDER = ['pistol', 'revolver', 'smg', 'shotgun', 'rifle', 'sniper', 'lmg', 'flamer', 'rocket', 'tesla'];
const TIERS = [{ name: '', dmg: 1, mag: 1, rate: 1, cost: 0 }, { name: 'MK II', dmg: 1.6, mag: 1.3, rate: 1.0, cost: 2500 }, { name: 'MK III', dmg: 2.5, mag: 1.6, rate: 1.15, cost: 6000 }];

// ---------- viewmodels ----------
const VM = {};
function vmMats() {
  if (VM.m) return VM.m;
  VM.m = {
    gun: SM({ color: 0x2a2c2e, metalness: 0.65, roughness: 0.4 }),
    steel: SM({ color: 0x777b7e, metalness: 0.8, roughness: 0.3 }),
    wood: SM({ color: 0x6a4024, roughness: 0.7, map: TEX.wood() }),
    olive: SM({ color: 0x4f5a34, roughness: 0.75 }),
    tan: SM({ color: 0x9a8058, roughness: 0.8 }),
    orange: SM({ color: 0xc8581c, roughness: 0.5 }),
    black: SM({ color: 0x121212, roughness: 0.6 }),
    glove: SM({ color: 0x2e2620, roughness: 0.9 }),
    skin: SM({ color: 0xb08060, roughness: 0.8 }),
    sleeve: SM({ color: 0x4a4a34, roughness: 0.95 }),
    red: SM({ color: 0x8a1a12, metalness: 0.4, roughness: 0.4 }),
    copper: SM({ color: 0xb87333, metalness: 0.8, roughness: 0.3 }),
    cell: new THREE.MeshBasicMaterial({ color: 0x66ccff }),
    lens: new THREE.MeshBasicMaterial({ color: 0x1a3050 }),
    pilot: new THREE.MeshBasicMaterial({ color: 0x4aa8ff }),
    tier1: SM({ color: 0x3a7ad0, metalness: 0.7, roughness: 0.3, emissive: 0x102a60 }),
    tier2: SM({ color: 0xd8a030, metalness: 0.9, roughness: 0.25, emissive: 0x4a3008 }),
    blade: SM({ color: 0xa8acae, metalness: 0.9, roughness: 0.25 }),
    bladeRust: SM({ color: 0x6a3a20, roughness: 0.6 })
  };
  return VM.m;
}
function vb(g, m, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) { const b = new THREE.Mesh(GEO.box, m); b.scale.set(w, h, d); b.position.set(x, y, z); b.rotation.set(rx, ry, rz); g.add(b); return b; }
function vc(g, m, r, len, x, y, z, rx = Math.PI / 2, seg = 10) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m); c.position.set(x, y, z); c.rotation.x = rx; g.add(c); return c; }
function arms(g, gripZ = 0.02, foreZ = -0.2, foreY = -0.02) {
  const M = vmMats();
  // right hand on grip
  vb(g, M.glove, 0.06, 0.09, 0.07, 0.0, -0.075, gripZ + 0.01, 0.3);
  vb(g, M.sleeve, 0.085, 0.085, 0.42, 0.04, -0.17, gripZ + 0.24, 0.35, 0.12);
  // left hand on foregrip
  vb(g, M.glove, 0.07, 0.07, 0.09, -0.02, foreY - 0.045, foreZ, 0, 0, 0.2);
  vb(g, M.sleeve, 0.085, 0.085, 0.5, -0.13, foreY - 0.13, foreZ + 0.26, 0.3, -0.42);
}
const VM_BUILD = {
  pistol(g, M) { vb(g, M.gun, 0.045, 0.05, 0.22, 0, 0.02, -0.07); vb(g, M.steel, 0.047, 0.025, 0.2, 0, 0.055, -0.07); vb(g, M.black, 0.04, 0.12, 0.06, 0, -0.05, 0.02, 0.25); vb(g, M.black, 0.01, 0.015, 0.01, 0, 0.073, -0.16); vb(g, M.orange, 0.012, 0.012, 0.012, 0, 0.073, 0.02); arms(g, 0.02, -0.0, -0.06); return { muzzle: [0, 0.04, -0.2], ads: [0, -0.078, -0.32] }; },
  revolver(g, M) { vc(g, M.steel, 0.018, 0.26, 0, 0.04, -0.16); vc(g, M.gun, 0.04, 0.07, 0, 0.03, -0.03, Math.PI / 2, 8); vb(g, M.gun, 0.04, 0.05, 0.1, 0, 0.04, 0.03); vb(g, M.wood, 0.042, 0.13, 0.06, 0, -0.04, 0.07, 0.35); vb(g, M.steel, 0.008, 0.02, 0.01, 0, 0.068, -0.28); arms(g, 0.06, 0.02, -0.07); return { muzzle: [0, 0.04, -0.3], ads: [0, -0.07, -0.3] }; },
  smg(g, M) { vb(g, M.gun, 0.06, 0.08, 0.34, 0, 0.02, -0.1); vc(g, M.black, 0.02, 0.12, 0, 0.03, -0.32); vb(g, M.black, 0.035, 0.16, 0.05, 0, -0.1, -0.12, -0.15); vb(g, M.black, 0.045, 0.11, 0.05, 0, -0.06, 0.04, 0.3); vb(g, M.gun, 0.03, 0.04, 0.2, 0, 0.01, 0.15); vb(g, M.steel, 0.04, 0.03, 0.08, 0, 0.075, -0.05); vb(g, M.orange, 0.06, 0.01, 0.04, 0, 0.065, -0.2); arms(g, 0.04, -0.22, -0.04); return { muzzle: [0, 0.03, -0.39], ads: [0, -0.09, -0.3] }; },
  shotgun(g, M) { vc(g, M.gun, 0.024, 0.62, 0, 0.05, -0.32); vc(g, M.steel, 0.02, 0.5, 0, 0.01, -0.26); vb(g, M.wood, 0.06, 0.06, 0.18, 0, 0.0, -0.3); vb(g, M.gun, 0.06, 0.08, 0.2, 0, 0.03, 0.0); vb(g, M.wood, 0.05, 0.1, 0.3, 0, -0.03, 0.22, -0.18); vb(g, M.orange, 0.012, 0.012, 0.012, 0, 0.08, -0.6); arms(g, 0.06, -0.3, -0.04); return { muzzle: [0, 0.05, -0.64], ads: [0, -0.09, -0.32], pump: 2 }; },
  rifle(g, M) { vb(g, M.gun, 0.06, 0.09, 0.4, 0, 0.02, -0.1); vc(g, M.black, 0.018, 0.3, 0, 0.03, -0.44); vb(g, M.olive, 0.07, 0.07, 0.22, 0, 0.02, -0.33); vb(g, M.black, 0.045, 0.17, 0.07, 0, -0.1, -0.08, -0.25); vb(g, M.black, 0.045, 0.11, 0.05, 0, -0.06, 0.06, 0.3); vb(g, M.olive, 0.05, 0.09, 0.26, 0, -0.0, 0.22); vb(g, M.gun, 0.02, 0.04, 0.06, 0, 0.085, -0.02); vb(g, M.gun, 0.03, 0.03, 0.03, 0, 0.09, -0.5); vb(g, M.lens, 0.035, 0.035, 0.01, 0, 0.09, 0.02); arms(g, 0.06, -0.3, -0.03); return { muzzle: [0, 0.03, -0.6], ads: [0, -0.105, -0.3] }; },
  sniper(g, M) { vb(g, M.olive, 0.07, 0.09, 0.5, 0, 0.0, -0.08); vc(g, M.gun, 0.02, 0.6, 0, 0.03, -0.6); vb(g, M.gun, 0.05, 0.05, 0.08, 0, 0.03, -0.92); vc(g, M.black, 0.035, 0.3, 0, 0.11, -0.08); vc(g, M.lens, 0.032, 0.005, 0, 0.11, 0.075); vb(g, M.black, 0.04, 0.12, 0.06, 0, -0.06, 0.06, 0.3); vb(g, M.olive, 0.06, 0.12, 0.3, 0, -0.01, 0.28); vb(g, M.black, 0.04, 0.08, 0.05, 0, -0.07, -0.12); vb(g, M.steel, 0.06, 0.015, 0.015, 0.04, 0.04, 0.02); arms(g, 0.06, -0.32, -0.04); return { muzzle: [0, 0.03, -0.96], ads: [0, -0.11, -0.22] }; },
  lmg(g, M) { vb(g, M.gun, 0.09, 0.12, 0.5, 0, 0.02, -0.12); vc(g, M.steel, 0.025, 0.4, 0, 0.03, -0.55); vb(g, M.olive, 0.16, 0.14, 0.14, -0.08, -0.06, -0.12); vb(g, M.gun, 0.1, 0.03, 0.3, 0, 0.1, -0.12); vb(g, M.black, 0.05, 0.12, 0.06, 0, -0.07, 0.08, 0.3); vb(g, M.black, 0.06, 0.1, 0.3, 0, 0.0, 0.25); vb(g, M.steel, 0.02, 0.18, 0.02, 0.0, -0.08, -0.5, 0.4); vb(g, M.steel, 0.02, 0.18, 0.02, 0.0, -0.08, -0.5, -0.4); vb(g, M.copper, 0.03, 0.01, 0.16, -0.05, 0.08, -0.12); arms(g, 0.08, -0.36, -0.04); return { muzzle: [0, 0.03, -0.76], ads: [0, -0.135, -0.3] }; },
  flamer(g, M) { vc(g, M.red, 0.07, 0.34, 0, -0.02, 0.05, 0, 14); vb(g, M.gun, 0.06, 0.07, 0.5, 0, 0.07, -0.2); vc(g, M.steel, 0.03, 0.22, 0, 0.07, -0.55); vc(g, M.black, 0.04, 0.06, 0, 0.07, -0.68); vb(g, M.black, 0.04, 0.12, 0.06, 0, -0.05, -0.07, 0.25); const pl = new THREE.Mesh(GEO.sph, M.pilot); pl.scale.setScalar(0.025); pl.position.set(0, 0.04, -0.72); g.add(pl); vb(g, M.steel, 0.02, 0.02, 0.2, 0.05, 0.03, -0.3); arms(g, -0.07, -0.36, 0.0); return { muzzle: [0, 0.07, -0.73], ads: [0.2, -0.29, -0.44], pilot: pl }; },
  rocket(g, M) { vc(g, M.olive, 0.065, 0.9, 0, 0.06, -0.2, Math.PI / 2, 14); vc(g, M.black, 0.075, 0.08, 0, 0.06, -0.62); vc(g, M.black, 0.075, 0.08, 0, 0.06, 0.24); const war = new THREE.Mesh(GEO.cone, M.olive); war.scale.set(0.1, 0.2, 0.1); war.rotation.x = -Math.PI / 2; war.position.set(0, 0.06, -0.76); g.add(war); vb(g, M.black, 0.04, 0.13, 0.06, 0, -0.06, -0.05, 0.2); vb(g, M.black, 0.04, 0.12, 0.06, 0, -0.05, -0.32); vb(g, M.gun, 0.04, 0.06, 0.1, -0.075, 0.1, -0.1); vb(g, M.lens, 0.03, 0.03, 0.01, -0.075, 0.1, -0.04); arms(g, -0.05, -0.32, -0.02); return { muzzle: [0, 0.06, -0.7], ads: [0.075, -0.16, -0.26], warhead: war }; },
  tesla(g, M) { vb(g, M.gun, 0.08, 0.1, 0.36, 0, 0.02, -0.12); for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 14), M.copper); c.position.set(0, 0.03, -0.3 - i * 0.055); g.add(c); } vc(g, M.steel, 0.015, 0.3, 0, 0.03, -0.38); const orb = new THREE.Mesh(GEO.sph, M.cell); orb.scale.setScalar(0.06); orb.position.set(0, 0.03, -0.55); g.add(orb); vc(g, M.cell, 0.025, 0.14, 0, 0.1, -0.05); vb(g, M.black, 0.045, 0.12, 0.06, 0, -0.06, 0.02, 0.3); vb(g, M.gun, 0.05, 0.08, 0.2, 0, 0, 0.18); arms(g, 0.04, -0.24, -0.03); return { muzzle: [0, 0.03, -0.58], ads: [0, -0.1, -0.3], orb }; },
};

const WGEO = {};
const ADS_Z = { pistol: -0.32, revolver: -0.3, smg: -0.3, shotgun: -0.32, rifle: -0.3, sniper: -0.24, lmg: -0.3, rocket: -0.36, tesla: -0.3 };
function wGeos(key) {
  if (WGEO[key]) return WGEO[key];
  const by = {};
  for (const p of Packs.weapons[key].parts) { const k = (p.grp || 'main') + '|' + p.mat; (by[k] = by[k] || []).push(p); }
  const out = [];
  for (const k in by) {
    const ps = by[k]; let n = 0, ni = 0;
    const dec = ps.map(p => { const idx = new Uint16Array(_b64(p.idx)); n += p.n; ni += idx.length; return { p, idx }; });
    const pos = new Float32Array(n * 3), nrm = new Int8Array(n * 3), uv = new Float32Array(n * 2), col = new Uint8Array(n * 3), idx = new Uint32Array(ni);
    let o = 0, oi = 0;
    for (const { p, idx: id } of dec) {
      pos.set(new Float32Array(_b64(p.pos)), o * 3); nrm.set(new Int8Array(_b64(p.nrm)), o * 3); col.set(new Uint8Array(_b64(p.col)), o * 3);
      const h = new Uint16Array(_b64(p.uv)); for (let i = 0; i < h.length; i++) uv[o * 2 + i] = _half(h[i]);
      for (let i = 0; i < id.length; i++) idx[oi + i] = id[i] + o; o += p.n; oi += id.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3, true)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const [grp, mat] = k.split('|'); out.push({ grp, mat, g });
  }
  return (WGEO[key] = out);
}
let _gunTex = null;
function gunTex() {
  if (_gunTex) return _gunTex;
  _gunTex = canvasTex('gunwear', 256, (g, s) => {
    g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, s, s);
    blotches(g, s, 30, ['#f4f4f4', '#c8c8c8', '#d0d0d0'], 10, 50, 0.3);
    speckle(g, s, 2500, ['#ffffff', '#bdbdbd', '#a8a8a8'], 0.5, 1.2, 0.5);
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 0.6;
    for (let i = 0; i < 60; i++) { const x = Math.random() * s, y = Math.random() * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rand(-14, 14), y + rand(-3, 3)); g.stroke(); }
  });
  return _gunTex;
}
let VMW = null;
function vmwMats() {
  if (VMW) return VMW;
  const M = vmMats(), mk = (base, extra) => { const m = base.clone(); m.vertexColors = true; m.color.multiplyScalar(1.6); if (!m.map) m.map = gunTex(); Object.assign(m, extra || {}); return m; };
  VMW = {
    gun: mk(M.gun, { roughness: 0.45, metalness: 0.6 }), steel: mk(M.steel), wood: mk(M.wood), olive: mk(M.olive), olive2: mk(M.olive, { color: new THREE.Color(0x6a6040).multiplyScalar(1.6) }),
    poly: mk(M.black, { color: new THREE.Color(0x1c1c1c).multiplyScalar(1.6), roughness: 0.75 }), orange: mk(M.orange), red: mk(M.red), copper: mk(M.copper),
    glove: mk(M.glove, { roughness: 0.95 }), sleeve: mk(M.sleeve), sleeve2: mk(M.sleeve, { color: new THREE.Color(0x3a3a2a).multiplyScalar(1.6) }),
    blade: mk(M.blade), rust: mk(M.bladeRust),
    cell: M.cell, pilot: M.pilot, lens: SM({ color: 0x05080c, metalness: 1.0, roughness: 0.15, emissive: 0x020408 }),
    dot: new THREE.MeshBasicMaterial({ color: 0xf4f0d8 }),
    glass: new THREE.MeshBasicMaterial({ color: 0x88aaff, transparent: true, opacity: 0.12, depthWrite: false })
  };
  return VMW;
}
function wPlace(inner, key, pos, rot) {
  const M = vmwMats(), g = new THREE.Group(); g.position.set(...pos); g.rotation.set(...rot); inner.add(g);
  for (const e of wGeos(key)) g.add(new THREE.Mesh(e.g, M[e.mat] || M.gun));
  return g;
}
function wArms(g, gripZ = 0.02, foreZ = -0.2, foreY = -0.02) {
  wPlace(g, 'handR', [0.0, -0.06, gripZ + 0.0], [0.3, 0, 0]);
  wPlace(g, 'sleeve', [0.04, -0.17, gripZ + 0.24], [0.35, 0.12, 0]);
  wPlace(g, 'handL', [-0.015, foreY - 0.04, foreZ], [-1.2, 0, 0.2]);
  wPlace(g, 'sleeve', [-0.13, foreY - 0.13, foreZ + 0.26], [0.3, -0.42, 0]);
}
function buildViewmodelW(id, tier, inner, M) {
  const W = Packs.weapons[id], A = W.anch, MW = vmwMats(), info = { muzzle: A.muzzle };
  for (const e of wGeos(id)) {
    let mt = MW[e.mat] || MW.gun;
    if (tier > 0 && e.mat === 'gun' && e.grp === 'main') { mt = mt.clone(); mt.color.lerp(new THREE.Color(tier === 1 ? 0x2a4a80 : 0x9a7020).multiplyScalar(1.6), tier === 1 ? 0.35 : 0.45); mt.metalness = 0.85; }
    const m = new THREE.Mesh(e.g, mt);
    if (e.grp === 'pilot' || e.grp === 'orb') { e.g.computeBoundingBox(); const c = new THREE.Vector3(); e.g.boundingBox.getCenter(c); if (c.lengthSq() > 1e-6) e.g.translate(-c.x, -c.y, -c.z); e.g._c = e.g._c || c.clone(); m.position.copy(e.g._c); info[e.grp] = m; m.scale.setScalar(e.grp === 'orb' ? 0.06 : 0.025); }
    else if (e.grp === 'warhead') { const w = info.warhead || (info.warhead = new THREE.Group()); w.add(m); if (!w.parent) inner.add(w); continue; }
    else if (e.grp === 'pump') { const w = info.pumpG || (info.pumpG = new THREE.Group()); w.add(m); if (!w.parent) inner.add(w); continue; }
    inner.add(m);
  }
  if (A.dot) { // reflex sight dot: emissive point at the exact sight centre + a soft glow
    const d = new THREE.Mesh(new THREE.CircleGeometry(0.0016, 16), new THREE.MeshBasicMaterial({ color: 0xff2a1a, depthTest: false, transparent: true }));
    d.position.set(A.dot[0], A.dot[1], A.dot[2] + 0.002); d.renderOrder = 5; inner.add(d); info.dot = d;
  }
  if (A.sight) info.ads = [-A.sight[0], -A.sight[1], ADS_Z[id] || -0.3]; else info.ads = A.ads;
  info.exact = !!A.sight;
  const ar = A.arms || [0.02, -0.2, -0.04]; wArms(inner, ar[0], ar[1], ar[2]);
  if (tier > 0) { const tm = tier === 1 ? M.tier1 : M.tier2; const z = info.muzzle[2]; for (const sx of [-1, 1]) vb(inner, tm, 0.004, 0.012, Math.abs(z) * 0.35, sx * 0.034, info.muzzle[1] - 0.012, z * 0.42); }
  return info;
}
function buildViewmodel(id, tier = 0) {
  const M = vmMats(), g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
  let info;
  if (Packs.weapons && Packs.weapons[id]) info = buildViewmodelW(id, tier, inner, M);
  else {
    info = VM_BUILD[id](inner, M);
    if (tier > 0) { // tier accent stripes
      const tm = tier === 1 ? M.tier1 : M.tier2; const z = info.muzzle[2];
      vb(inner, tm, 0.075, 0.012, Math.abs(z) * 0.5, 0, info.muzzle[1] + 0.03, z * 0.45);
      vb(inner, tm, 0.012, 0.04, Math.abs(z) * 0.4, 0.035, info.muzzle[1] - 0.005, z * 0.45);
    }
  }
  inner.traverse(o => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
  // muzzle flash sprite
  const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow(), color: id === 'tesla' ? 0x88ccff : 0xffb050, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  fl.scale.setScalar(id === 'shotgun' || id === 'rocket' ? 0.45 : 0.3); fl.position.set(...info.muzzle); inner.add(fl);
  const star = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: TEX.glow(), color: 0xffd080, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, side: THREE.DoubleSide }));
  star.position.set(...info.muzzle); star.rotation.y = Math.PI / 2; inner.add(star);
  return { g, inner, info, flash: fl, star };
}
// machete for melee
function buildMachete() {
  const M = vmMats(), g = new THREE.Group();
  if (Packs.weapons && Packs.weapons.machete) { wPlace(g, 'machete', [0, 0, 0], [0, 0, 0]); wPlace(g, 'handR', [0, -0.01, 0.06], [Math.PI / 2, 0, 0]); wPlace(g, 'sleeve', [0.04, -0.1, 0.28], [0.35, 0.1, 0]); g.traverse(o => { if (o.isMesh) o.frustumCulled = false; }); return g; }
  vb(g, M.black, 0.03, 0.03, 0.13, 0, 0, 0.06);
  const blade = vb(g, M.blade, 0.008, 0.06, 0.42, 0, 0.01, -0.2); vb(g, M.bladeRust, 0.009, 0.02, 0.2, 0, -0.012, -0.28);
  vb(g, M.glove, 0.06, 0.08, 0.08, 0, -0.02, 0.06); vb(g, M.sleeve, 0.085, 0.085, 0.42, 0.04, -0.1, 0.28, 0.35, 0.1);
  g.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  return g;
}
// grenade (thrown, world)
function buildGrenadeMesh() {
  const g = new THREE.Group(); const b = new THREE.Mesh(GEO.sph, mat('nade', { color: 0x3a4a28, roughness: 0.6 })); b.scale.set(0.13, 0.16, 0.13); g.add(b);
  const t = new THREE.Mesh(GEO.box, mat('nadeTop', { color: 0x777777, metalness: 0.7 })); t.scale.set(0.05, 0.05, 0.05); t.position.y = 0.09; g.add(t); return g;
}
// small icon (2D canvas) for shop cards
const iconCache = {};
function weaponIcon(id) {
  if (iconCache[id]) return iconCache[id];
  const c = document.createElement('canvas'); c.width = 180; c.height = 110; const g = c.getContext('2d');
  g.translate(90, 60); g.fillStyle = '#c8b898'; g.strokeStyle = '#2a2018'; g.lineWidth = 2;
  const R = (x, y, w, h, col) => { g.fillStyle = col || '#bfae8a'; g.fillRect(x, y, w, h); g.strokeRect(x, y, w, h); };
  const shapes = {
    pistol: () => { R(-30, -14, 56, 14); R(-26, 0, 14, 30, '#6a5a48'); },
    revolver: () => { R(-50, -12, 70, 8); R(10, -18, 24, 20, '#9a8a6a'); R(28, -6, 14, 32, '#8a5a30'); },
    smg: () => { R(-50, -14, 80, 18); R(-60, -10, 12, 8); R(-14, 4, 10, 30, '#555'); R(14, 4, 10, 22, '#555'); R(30, -10, 30, 8); },
    shotgun: () => { R(-78, -14, 110, 8); R(-60, -6, 60, 10, '#8a5a30'); R(20, -14, 24, 18); R(40, -10, 40, 14, '#8a5a30'); },
    rifle: () => { R(-80, -12, 40, 6); R(-44, -16, 34, 14, '#6a7a4a'); R(-12, -18, 50, 18); R(-6, 0, 10, 26, '#444'); R(20, 0, 10, 20, '#444'); R(36, -14, 40, 16, '#6a7a4a'); R(-2, -26, 22, 8, '#333'); },
    sniper: () => { R(-86, -10, 70, 6); R(-20, -16, 60, 14, '#6a7a4a'); R(-14, -30, 46, 10, '#222'); R(40, -14, 40, 18, '#6a7a4a'); R(-4, -2, 10, 22, '#444'); },
    lmg: () => { R(-84, -12, 46, 8); R(-40, -20, 76, 22); R(-24, 2, 30, 24, '#6a7a4a'); R(30, -14, 44, 18, '#333'); R(-80, -4, 4, 26, '#777'); },
    flamer: () => { R(-84, -14, 40, 10, '#666'); R(-46, -18, 70, 14); g.fillStyle = '#9a2a1a'; g.beginPath(); g.ellipse(20, 14, 34, 14, 0, 0, TAU); g.fill(); g.stroke(); R(-10, -4, 10, 22, '#444'); },
    rocket: () => { R(-70, -14, 130, 20, '#6a7a4a'); g.fillStyle = '#6a7a4a'; g.beginPath(); g.moveTo(-70, -16); g.lineTo(-90, -4); g.lineTo(-70, 8); g.fill(); g.stroke(); R(-20, 6, 10, 22, '#333'); R(10, 6, 10, 20, '#333'); },
    tesla: () => { R(-30, -16, 80, 22); for (let i = 0; i < 4; i++) { g.strokeStyle = '#b87333'; g.lineWidth = 5; g.beginPath(); g.arc(-40 - i * 10, -5, 12, 0, TAU); g.stroke(); } g.lineWidth = 2; g.strokeStyle = '#2a2018'; g.fillStyle = '#66ccff'; g.beginPath(); g.arc(-82, -5, 9, 0, TAU); g.fill(); R(0, 6, 10, 22, '#333'); }
  };
  (shapes[id] || shapes.pistol)();
  iconCache[id] = c.toDataURL(); return iconCache[id];
}
