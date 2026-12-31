'use strict';
// ===== ROTFALL: view (camera + viewmodel) and UI =====
const View = {
  vm: null, vmCache: {}, machete: null, kickZ: 0, kickR: 0, flashT: 0, punchR: 0, landY: 0, throwT: 0, swayX: 0, swayY: 0, deathRoll: 0,
  _f: new THREE.Vector3(), _r: new THREE.Vector3(), _u: new THREE.Vector3(),
  eye() { const P = G.player; return { x: P.x, y: P.y + lerp(1.65, 1.05, P.crouchK) + this.landY, z: P.z }; },
  forward() { const P = G.player, p = P.pitch + P.recoil; return this._f.set(-Math.sin(P.yaw) * Math.cos(p), Math.sin(p), -Math.cos(P.yaw) * Math.cos(p)); },
  right() { const P = G.player; return this._r.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw)); },
  up() { return this._u.crossVectors(this.right(), this.forward()).normalize(); },
  muzzleWorld() { const e = this.eye(), f = this.forward(), r = this.right(), u = this.up(), k = 1 - G.player.adsK; return { x: e.x + f.x * 0.75 + r.x * 0.16 * k - u.x * 0.12 * k, y: e.y + f.y * 0.75 + r.y * 0.16 * k - u.y * (0.12 * k + 0.03), z: e.z + f.z * 0.75 + r.z * 0.16 * k - u.z * 0.12 * k }; },
  setWeapon() {
    const w = Player.cur(); if (!w) return; const key = w.id + '_' + w.tier;
    if (this.vm) vmScene.remove(this.vm.g);
    if (!this.vmCache[key]) this.vmCache[key] = buildViewmodel(w.id, w.tier);
    this.vm = this.vmCache[key]; this.vm.inner.scale.setScalar(0.62); vmScene.add(this.vm.g);
    if (!this.machete) { this.machete = buildMachete(); this.machete.scale.setScalar(0.7); vmScene.add(this.machete); this.machete.visible = false; }
    this.vm.g.position.set(0.2, -0.6, -0.4);
  },
  fireAnim(d) { if (d.id === 'shotgun') this.pumpT = 0.45; this.kickZ += d.kind === 'rocket' ? 0.12 : d.id === 'shotgun' || d.id === 'sniper' ? 0.09 : d.id === 'revolver' ? 0.07 : 0.035; this.kickR += d.recoil * 2.2 + 0.03; this.flashT = 0.05; if (this.vm) { this.vm.flash.material.rotation = rand(0, TAU); this.vm.star.rotation.z = rand(0, TAU); } vmFlashLight.intensity = 3; },
  kick(a) { this.kickZ += a; },
  punch(dmg) { this.punchR += (Math.random() < 0.5 ? -1 : 1) * Math.min(0.12, dmg / 300); },
  land(vy) { this.landY = Math.max(-0.25, vy * 0.025); },
  throwAnim() { this.throwT = 0.5; },
  deathCam(t) { this.deathT = t; },
  update(dt) {
    const P = G.player;
    if (!G.active && G.state !== 'dying') { // title/attract camera
      const t = performance.now() / 1000 * 0.05; const c = World.indoor ? 0 : 0; const R = World.indoor ? 10 : 30;
      camera.position.set(Math.cos(t) * R, World.indoor ? 2.6 : 9 + Math.sin(t * 2) * 1.5, Math.sin(t) * R); camera.lookAt(0, World.indoor ? 1.8 : 2, 0);
      camera.fov = 60; camera.updateProjectionMatrix(); return;
    }
    const e = this.eye();
    this.landY = damp(this.landY, 0, 8, dt);
    // camera
    const shake = FX.shake * FX.shake * 0.35;
    const bob = S().bob ? Math.sin(P.bobT * 2) * 0.035 * (1 - P.adsK) : 0, bobX = S().bob ? Math.cos(P.bobT) * 0.025 * (1 - P.adsK) : 0;
    const r = this.right();
    camera.position.set(e.x + r.x * bobX + rand(-shake, shake), e.y + bob + rand(-shake, shake), e.z + r.z * bobX + rand(-shake, shake));
    this.punchR = damp(this.punchR, 0, 6, dt);
    let roll = this.punchR + (S().bob ? -Math.cos(P.bobT) * 0.004 : 0);
    if (G.state === 'dying') { const k = Math.min(1, this.deathT / 1.2); camera.position.y = lerp(e.y, P.y + 0.3, k * k); roll += k * 1.2; }
    camera.rotation.set(P.pitch + P.recoil, P.yaw, roll, 'YXZ');
    const d = Player.def(); const zoom = d ? (d.zoom || 0.82) : 1;
    const targetFov = S().fov * lerp(1, zoom, P.adsK) * (P.sprinting ? 1.06 : 1);
    camera.fov = damp(camera.fov, targetFov, 18, dt); camera.updateProjectionMatrix();
    vmCam.fov = 58; vmCam.updateProjectionMatrix();
    // shadows follow player
    if (World.sun) { World.sun.position.set(P.x + World.sunOff.x, World.sunOff.y, P.z + World.sunOff.z); World.sun.target.position.set(P.x, 0, P.z); World.sun.target.updateMatrixWorld(); }
    Audio.setListener(P.x, P.z, P.yaw);
    // ---- viewmodel ----
    const vm = this.vm; if (!vm) return;
    const scoped = d && d.scope && P.adsK > 0.85;
    $('scope').classList.toggle('on', !!scoped);
    vm.g.visible = !scoped && G.state !== 'dying';
    this.kickZ = damp(this.kickZ, 0, 14, dt); this.kickR = damp(this.kickR, 0, 12, dt);
    this.swayX = damp(this.swayX, clamp(-Input.mx * 0.0006, -0.05, 0.05), 8, dt); this.swayY = damp(this.swayY, clamp(Input.my * 0.0006, -0.05, 0.05), 8, dt);
    const VS = 0.62, hip = [0.15, -0.155, -0.36], ads = [vm.info.ads[0] * VS, vm.info.ads[1] * VS - (vm.info.exact ? 0 : 0.004), vm.info.ads[2] * 0.85], k = P.adsK;
    let px = lerp(hip[0], ads[0], k), py = lerp(hip[1], ads[1], k), pz = lerp(hip[2], ads[2], k);
    let rx = this.kickR, ry = 0, rz = 0;
    const moveK = Math.min(1, Math.hypot(P.vx, P.vz) / 5) * (1 - k);
    const swK = 1 - k * 0.85; px += Math.cos(P.bobT) * 0.012 * moveK + this.swayX * swK; py += Math.abs(Math.sin(P.bobT)) * 0.012 * moveK + this.swayY * swK + this.landY * 0.3 * (1 - k * 0.7); pz += this.kickZ;
    if (vm.info.pumpG) { this.pumpT = Math.max(0, (this.pumpT || 0) - dt); const pt = this.pumpT > 0 ? Math.sin((1 - this.pumpT / 0.45) * Math.PI) : 0; vm.info.pumpG.position.z = pt * 0.07; }
    if (P.sprinting) { px += 0.04; py -= 0.06; ry += 0.6; rz += 0.25; rx -= 0.2; }
    if (P.reloading) { const t = 1 - P.reloadT / (P.reloadMax || 1); const s = d.shell ? 0.5 : Math.sin(clamp(t, 0, 1) * Math.PI); rx -= 0.55 * s; rz += 0.45 * s; py -= 0.06 * s; }
    if (P.swapT > 0) { const s = P.swapT / 0.42; py -= 0.35 * s; rx -= 0.6 * s; }
    if (P.meleeT > 0 || this.throwT > 0) { py -= 0.4; }
    this.throwT = Math.max(0, this.throwT - dt);
    vm.g.position.set(px, py, pz); vm.g.rotation.set(rx, ry, rz);
    // flash
    this.flashT -= dt; const fo = this.flashT > 0 ? 0.6 : 0; vm.flash.material.opacity = fo; vm.star.material.opacity = fo * 0.8; vmFlashLight.intensity = damp(vmFlashLight.intensity, 0, 25, dt);
    vmFlashLight.position.set(px, py + 0.05, pz - 0.5);
    if (d && d.kind === 'flame' && vm.info.pilot) vm.info.pilot.scale.setScalar(0.025 + Math.random() * 0.01 + (P.flaming ? 0.02 : 0));
    if (vm.info.orb) { const c = (Player.cur().mag > 0 ? 1 : 0.2); vm.info.orb.scale.setScalar(0.06 * (0.85 + Math.random() * 0.25 * c)); }
    if (vm.info.warhead) vm.info.warhead.visible = Player.cur().mag > 0 && !(P.reloading && P.reloadT > P.reloadMax * 0.4);
    // machete swing
    const m = this.machete;
    if (P.meleeT > 0) { m.visible = true; const t = 1 - P.meleeT / 0.5; const s = Math.sin(t * Math.PI); m.position.set(0.35 - t * 0.6, -0.15 + s * 0.05, -0.35); m.rotation.set(-0.3 + s * 0.3, 0.4 - t * 1.6, -1.2 + t * 0.4); }
    else m.visible = false;
  }
};

const MODE_NAME = { campaign: 'Campaign', endless: 'Endless', siege: 'Holdout' };
const UI = {
  stack: [], dn: [], feedEls: [], bannerT: 0, hitT: 0, lastHp: 100,
  show(id, push = true) {
    for (const s of document.querySelectorAll('.screen')) if (s.id !== id) s.classList.remove('show');
    const el = $(id); if (el) el.classList.add('show');
    if (push) this.stack.push(id); this.cur = id;
    const r = this['render_' + id]; if (r) r.call(this);
  },
  hideAll() { for (const s of document.querySelectorAll('.screen')) s.classList.remove('show'); this.cur = null; },
  back() {
    Audio.ui(); this.stack.pop(); const prev = this.stack[this.stack.length - 1];
    if (prev) this.show(prev, false); else if (G.active) { this.hideAll(); this.relock(); } else this.show('title');
  },
  toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(this._tt); this._tt = setTimeout(() => t.classList.remove('on'), 2400); },
  hudOn(on) { $('hud').classList.toggle('on', on); document.body.classList.toggle('playing', on); if (!on) $('scope').classList.remove('on'); },
  relock(early) { if (Input.touch) { Input.locked = true; G.paused = false; return; } if (!early && (!G.active || G.state === 'dying')) return; try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { $('clickLock').classList.add('on'); }); } catch (e) { $('clickLock').classList.add('on'); } },
  // ---------- HUD ----------
  refreshAll() { this.refreshAmmo(); this.refreshWave(); const P = G.player; if (!P || !P.weapons) return; $('ptsN').textContent = fmt(G.points); $('nades').textContent = 'GRENADES ×' + P.nades; this.renderPerks(); this.renderSlots(); },
  renderSlots() { const P = G.player; $('slots').innerHTML = P.weapons.map((w, i) => `<span class="slot ${i === P.cur ? 'on' : ''}">${i + 1} ${WEAPONS[w.id].short}</span>`).join(''); },
  renderPerks() { $('perkRow').innerHTML = Object.keys(G.perks || {}).filter(k => G.perks[k]).map(k => `<span class="perk" style="background:${PERKS[k].col}" title="${PERKS[k].name}">${PERKS[k].ic}</span>`).join(''); },
  refreshAmmo() {
    const w = Player.cur(); if (!w) return; const d = WEAPONS[w.id];
    $('wName').textContent = d.name.toUpperCase(); $('wTier').textContent = TIERS[w.tier].name;
    const mag = d.kind === 'flame' ? Math.ceil(w.mag) : w.mag;
    $('ammo').innerHTML = `${mag}<small> / ${d.kind === 'flame' ? Math.ceil(w.reserve) : w.reserve}</small>`;
    $('ammo').classList.toggle('low', w.mag <= G.magSize(w) * 0.25);
    this.renderSlots();
  },
  refreshWave() {
    if (!G.active) return; $('waveN').textContent = Base.on ? (G.state === 'inter' ? 'DAY ' + (G.wave + 1) : 'NIGHT ' + G.wave) : (G.mode === 'endless' ? 'ENDLESS · ' : '') + 'WAVE ' + G.wave + (G.mode === 'campaign' ? '/20' : '');
    const left = G.toSpawn + Z.alive + (G.bruteQueue || 0);
    $('waveSub').textContent = G.state === 'inter' ? (Base.on ? 'BUILD AND GATHER' : 'INTERMISSION') : G.state === 'pre' ? 'GET READY' : left + ' REMAINING';
  },
  pointsPop(n) { const el = document.createElement('div'); el.className = 'pp'; el.textContent = '+' + n; el.style.top = rand(0, 20) + 'px'; $('ptsPop').appendChild(el); setTimeout(() => el.remove(), 900); $('ptsN').textContent = fmt(G.points); },
  banner(t, s, dur = 2.5, big = false, color) { $('bannerT').textContent = t; $('bannerS').textContent = s || ''; $('bannerT').style.color = color || ''; $('bannerT').style.fontSize = big ? '' : (color ? '56px' : ''); $('banner').classList.add('on'); this.bannerT = dur; },
  feed(t, color) { const f = $('feed'); const el = document.createElement('div'); el.className = 'fd'; el.textContent = t; if (color) el.style.borderLeftColor = color; f.prepend(el); while (f.children.length > 6) f.lastChild.remove(); setTimeout(() => el.remove(), 4000); },
  hit(kill, head, quiet) { const h = $('hitm'); h.className = kill ? 'kill' : head ? 'head' : ''; h.style.opacity = 1; this.hitT = 0.15; if (!quiet) Audio.hit(head); if (kill) Audio.kill(); },
  dmgNumber(x, y, z, amt, head) {
    if (this.dn.length > 24) return; const v = new THREE.Vector3(x, y, z).project(camera); if (v.z > 1) return;
    const el = document.createElement('div'); el.className = 'dn' + (head ? ' h' : ''); el.textContent = Math.round(amt); $('dmgNums').appendChild(el);
    this.dn.push({ el, x, y, z, t: 0, vx: rand(-0.3, 0.3) });
  },
  hurtDir(ang) { const P = G.player; const rel = ang - P.yaw + Math.PI; const el = document.createElement('div'); el.className = 'di'; el.style.transform = `rotate(${-rel}rad)`; $('dirInd').appendChild(el); el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900 }); setTimeout(() => el.remove(), 900); },
  setBoss(z) { this.boss = z; $('bossBar').style.display = z ? 'block' : 'none'; if (z) $('bossName').textContent = z.T.name.toUpperCase(); },
  flash(a) { $('flashv').style.transition = 'none'; $('flashv').style.opacity = a; requestAnimationFrame(() => { $('flashv').style.transition = 'opacity .8s'; $('flashv').style.opacity = 0; }); },
  acid(a = 0.8) { this.acidK = Math.max(this.acidK || 0, a); },
  update(dt) {
    const P = G.player;
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) $('banner').classList.remove('on'); }
    if (this.hitT > 0) { this.hitT -= dt; if (this.hitT <= 0) $('hitm').style.opacity = 0; }
    // damage numbers
    for (let i = this.dn.length - 1; i >= 0; i--) { const d = this.dn[i]; d.t += dt; d.y += dt * 0.9; d.x += d.vx * dt; const v = new THREE.Vector3(d.x, d.y, d.z).project(camera); d.el.style.left = ((v.x + 1) / 2 * innerWidth) + 'px'; d.el.style.top = ((1 - v.y) / 2 * innerHeight) + 'px'; d.el.style.opacity = 1 - d.t / 0.7; if (d.t > 0.7 || v.z > 1) { d.el.remove(); this.dn.splice(i, 1); } }
    if (!G.active && G.state !== 'dying') return;
    // hp
    const hpK = clamp(P.hp / P.maxHp, 0, 1); $('hpFill').style.transform = `scaleX(${hpK})`; $('hpLag').style.transform = `scaleX(${hpK})`;
    $('hpN').textContent = Math.ceil(Math.max(0, P.hp)); $('arN').textContent = P.armor > 0 ? '+' + Math.ceil(P.armor) + ' ARMOR' : '';
    $('arFill').style.transform = `scaleX(${clamp(P.armor / 150, 0, 1)})`; $('arW').style.visibility = P.armor > 0 ? 'visible' : 'hidden';
    $('dmgv').style.opacity = P.hurtFlash * 0.9;
    const low = hpK < 0.35 && P.alive; $('lowhp').style.opacity = low ? (0.45 + Math.sin(performance.now() / 180) * 0.2) * (1 - hpK / 0.35) + 0.2 : 0;
    if (low) { this.hbT = (this.hbT || 0) - dt; if (this.hbT <= 0) { this.hbT = 0.9; Audio.heartbeat(); } }
    this.acidK = Math.max(0, (this.acidK || 0) - dt * 1.2); $('acidv').style.opacity = this.acidK;
    // crosshair
    const d = Player.def(); const sp = d ? (lerp(d.spread, d.ads ?? d.spread, P.adsK) + P.bloom) : 0.02;
    const gap = 6 + sp * 520 * (Math.hypot(P.vx, P.vz) > 1.5 ? 1.5 : 1) * (P.onGround ? 1 : 2);
    const xh = $('xhair'); xh.style.opacity = (P.adsK > 0.6 && !(d && d.kind === 'flame')) || P.sprinting ? 0 : 1;
    const [t, b, l, r] = xh.children; t.style.top = (-gap - 9) + 'px'; b.style.top = gap + 'px'; l.style.left = (-gap - 9) + 'px'; r.style.left = gap + 'px';
    // reload bar
    const rb = $('reloadBar'); if (P.reloading && d && !d.shell) { rb.style.display = 'block'; rb.firstChild.style.transform = `scaleX(${1 - P.reloadT / P.reloadMax})`; } else rb.style.display = 'none';
    // buffs
    $('buffs').innerHTML = Object.entries(G.buffs).filter(([k, v]) => v > 0).map(([k, v]) => `<div class="buff" style="color:${PICKUPS[k].css}">${PICKUPS[k].name} ${Math.ceil(v)}s</div>`).join('');
    // boss
    if (this.boss) { $('bossFill').style.transform = `scaleX(${clamp(this.boss.hp / this.boss.maxHp, 0, 1)})`; }
    // prompt + intermission
    let prompt = '';
    const c = World.cache; const nearCache = c && Math.hypot(P.x - c.x, P.z - c.z) < 2.8;
    if (nearCache && P.alive) prompt = '<span class="kbd">E</span> Open supply cache';
    if (Base.on) { const b = Base.hud(); if (b && !nearCache) prompt = b; }
    if (Input.hit('KeyE') && nearCache && !Base.building && G.active && P.alive) this.openShop(false);
    if (G.state === 'inter') { $('interTimer').style.display = 'block'; $('interTimer').innerHTML = `${Base.on ? 'NIGHT FALLS' : 'NEXT WAVE'} IN ${Math.ceil(G.stateT)}` + (Input.touch ? '' : `<small>${Base.on ? 'T · BUILD &nbsp;&nbsp; ' : ''}B · SHOP &nbsp;&nbsp; ENTER · START NOW</small>`); if (Input.hit('KeyB')) this.openShop(true); if (Input.hit('Enter')) { G.stateT = 0; } }
    else $('interTimer').style.display = 'none';
    $('prompt').style.display = prompt ? 'block' : 'none'; if (prompt) $('prompt').innerHTML = prompt;
    // cache beacon pulse
    if (c) { const s = 1 + Math.sin(performance.now() / 200) * 0.2; c.glow.scale.setScalar(1.6 * s); }
    this.wsT = (this.wsT || 0) - dt; if (this.wsT <= 0) { this.wsT = 0.25; this.refreshWave(); $('ptsN').textContent = fmt(G.points); $('nades').textContent = 'GRENADES ×' + P.nades; }
    this.drawRadar();
  },
  drawRadar() {
    const cv = $('radar'), g = cv.getContext('2d'), W = cv.width, R = W / 2, P = G.player, sc = R / 30;
    g.clearRect(0, 0, W, W); g.save(); g.beginPath(); g.arc(R, R, R - 1, 0, TAU); g.clip();
    g.fillStyle = 'rgba(20,16,12,.5)'; g.fillRect(0, 0, W, W);
    g.strokeStyle = 'rgba(255,255,255,.08)'; for (const rr of [R * 0.33, R * 0.66]) { g.beginPath(); g.arc(R, R, rr, 0, TAU); g.stroke(); }
    const cy = Math.cos(P.yaw), sy = Math.sin(P.yaw);
    const toR = (x, z) => { const dx = x - P.x, dz = z - P.z; return [R + (dx * cy - dz * sy) * sc, R + (dx * sy + dz * cy) * sc]; };
    if (World.cache) { const [x, y] = toR(World.cache.x, World.cache.z); g.fillStyle = '#9be03c'; g.fillRect(clamp(x, 6, W - 6) - 4, clamp(y, 6, W - 6) - 4, 8, 8); }
    if (Base.on) { for (const s of Base.list) { const [x, y] = toR(s.x, s.z); g.fillStyle = s.hp < s.max * 0.4 ? '#ff8a50' : s.B.turret ? '#f2c14e' : '#8fa3ad'; g.fillRect(x - 2.5, y - 2.5, 5, 5); } const [x, y] = toR(Base.core.x, Base.core.z), a = clamp(x, 8, W - 8), b = clamp(y, 8, W - 8); g.fillStyle = '#60ffb0'; g.beginPath(); g.arc(a, b, 6, 0, TAU); g.fill(); }
    for (const p of G.pickups || []) { const [x, y] = toR(p.x, p.z); g.fillStyle = PICKUPS[p.type].css; g.beginPath(); g.arc(x, y, 3.5, 0, TAU); g.fill(); }
    for (const z of Z.list) { if (!z.alive) continue; const [x, y] = toR(z.x, z.z); g.fillStyle = z.boss ? '#ff8a20' : z.type === 'brute' ? '#ff5040' : '#d0302f'; g.beginPath(); g.arc(x, y, z.boss ? 6 : z.type === 'brute' ? 4 : 2.6, 0, TAU); g.fill(); }
    g.restore();
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(R, R - 7); g.lineTo(R - 5, R + 5); g.lineTo(R + 5, R + 5); g.closePath(); g.fill();
  },
  // ---------- screens ----------
  render_title() {
    $('tScrap').textContent = fmt(SAVE.scrap) + '';
    const s = SAVE.stats; $('titleMeta').innerHTML = `Runs ${s.runs} · Kills ${fmt(s.kills)} · Bosses ${s.bossKills}<br>Progress saves automatically.`;
    if (ASSETS.title) { $('titleArt').style.backgroundImage = `url(${ASSETS.title})`; $('titleArt').classList.add('on'); }
  },
  sel: { map: 'town', mode: 'siege', diff: 'survivor' },
  render_deploy() {
    $('dScrap').textContent = fmt(SAVE.scrap);
    const art = { town: ASSETS.mapTown, farm: ASSETS.mapFarm, bunker: ASSETS.mapBunker };
    const grad = { town: 'linear-gradient(160deg,#c06a3a,#3a2a20)', farm: 'linear-gradient(160deg,#7a8478,#2a3028)', bunker: 'linear-gradient(160deg,#3a1a18,#0a0c0c)' };
    $('mapCards').innerHTML = Object.entries(MAPS).map(([id, m]) => {
      const un = SAVE.maps[id]; const b = SAVE.best[id];
      const req = m.unlock.wave ? `Reach wave ${m.unlock.wave[1]} or Holdout night 6 on ${MAPS[m.unlock.wave[0]].short}, or buy for ${m.unlock.scrap} scrap in the Workshop` : '';
      return `<div class="card click ${this.sel.map === id ? 'sel' : ''} ${un ? '' : 'locked'}" data-map="${id}">
        <div class="mapimg" style="background-image:${art[id] ? `url(${art[id]})` : grad[id]}"></div>
        ${un ? '' : `<div class="lockov">🔒<span style="font-size:13px">${req}</span></div>`}
        <h4>${m.name}</h4><div class="desc">${m.desc}</div>
        <div class="bestRow">HOLDOUT ${b.s || 0} · CAMPAIGN ${b.c || 0} · ENDLESS ${b.e || 0}${SAVE.wins[id] ? ' · ★ CLEARED' : ''}</div></div>`;
    }).join('');
    for (const el of $('mapCards').children) el.onclick = () => { const id = el.dataset.map; if (!SAVE.maps[id]) { Audio.deny(); return; } Audio.ui(); this.sel.map = id; this.render_deploy(); };
    const bb = SAVE.best[this.sel.map], MODES = [['siege', 'Holdout', 'Build walls, turrets and traps by day. Keep the generator alive at night.', bb.s ? 'Best: night ' + bb.s : 'New'], ['campaign', 'Campaign', '20 waves with a boss every fifth. Beat Patient Zero to secure the zone.', bb.c ? 'Best: wave ' + bb.c : ''], ['endless', 'Endless', 'No finish line. How many waves can you last?', bb.e ? 'Best: wave ' + bb.e : '']];
    $('modeBtns').innerHTML = MODES.map(([k, n, d, t]) => `<div class="card click mode ${this.sel.mode === k ? 'sel' : ''}" data-mode="${k}"><h4>${n}${t ? ` <span class="tag ${k === 'siege' ? 'toxic' : ''}">${t}</span>` : ''}</h4><div class="desc">${d}</div></div>`).join('');
    for (const b of $('modeBtns').children) b.onclick = () => { Audio.ui(); this.sel.mode = b.dataset.mode; this.render_deploy(); };
    $('diffBtns').innerHTML = Object.entries(DIFFS).map(([k, d]) => `<button class="btn small ${this.sel.diff === k ? 'primary' : ''}" data-diff="${k}">${d.name}</button>`).join('');
    $('diffDesc').textContent = DIFFS[this.sel.diff].desc;
    for (const b of $('diffBtns').children) b.onclick = () => { Audio.ui(); this.sel.diff = b.dataset.diff; this.render_deploy(); };
    const kits = Object.keys(START_KITS).filter(k => k === 'pistol' || SAVE.startLic[k]);
    if (!kits.includes(SAVE.startWeapon)) SAVE.startWeapon = 'pistol';
    $('loadoutTxt').innerHTML = 'Starting kit: ' + kits.map(k => `<button class="btn small ${SAVE.startWeapon === k ? 'toxic' : ''}" data-kit="${k}" style="margin-left:6px">${START_KITS[k].name}</button>`).join('');
    for (const b of $('loadoutTxt').querySelectorAll('[data-kit]')) b.onclick = () => { Audio.ui(); SAVE.startWeapon = b.dataset.kit; writeSave(); this.render_deploy(); };
  },
  wsTab: 'up',
  render_workshop() {
    $('wScrap').textContent = fmt(SAVE.scrap);
    const tabs = [['up', 'Upgrades'], ['arm', 'Armory'], ['zone', 'Zones']];
    $('wsTabs').innerHTML = tabs.map(([k, n]) => `<div class="tab ${this.wsTab === k ? 'on' : ''}" data-t="${k}">${n}</div>`).join('');
    for (const t of $('wsTabs').children) t.onclick = () => { Audio.ui(); this.wsTab = t.dataset.t; this.render_workshop(); };
    let html = '';
    if (this.wsTab === 'up') {
      for (const [k, p] of Object.entries(PERM)) {
        const lv = SAVE.perm[k], max = p.costs.length, cost = p.costs[lv];
        html += `<div class="card"><h4>${p.name}</h4><div class="desc">${p.desc}</div><div class="pips">${p.costs.map((_, i) => `<span class="pip ${i < lv ? 'on' : ''}"></span>`).join('')}</div>
          <div class="row"><span class="tag">LV ${lv}/${max}</span><span class="spacer"></span>${lv < max ? `<button class="btn small ${SAVE.scrap >= cost ? 'primary' : ''}" data-perm="${k}" ${SAVE.scrap >= cost ? '' : 'disabled'}>${cost} ⚙</button>` : '<span class="tag gold">MAXED</span>'}</div></div>`;
      }
    } else if (this.wsTab === 'arm') {
      for (const [k, cost] of Object.entries(LICENSES)) {
        const d = WEAPONS[k], own = SAVE.lic[k];
        html += `<div class="card"><div class="shopItem"><div class="ic" style="background-image:url(${weaponIcon(k)})"></div><div class="meta"><div class="nm">${d.name}</div><div class="sub">Weapon license · then buy it in runs for ${fmt(d.price)} pts</div></div></div><div class="desc" style="margin-top:6px">${d.desc}</div>
          <div class="row" style="margin-top:6px"><span class="spacer"></span>${own ? '<span class="tag toxic">LICENSED</span>' : `<button class="btn small ${SAVE.scrap >= cost ? 'primary' : ''}" data-lic="${k}" ${SAVE.scrap >= cost ? '' : 'disabled'}>${cost} ⚙</button>`}</div></div>`;
      }
      for (const [k, kit] of Object.entries(START_KITS)) {
        if (k === 'pistol') continue; const own = SAVE.startLic[k];
        html += `<div class="card"><div class="shopItem"><div class="ic" style="background-image:url(${weaponIcon(k)})"></div><div class="meta"><div class="nm">${kit.name}</div><div class="sub">Start every run carrying the ${WEAPONS[k].name}</div></div></div>
          <div class="row" style="margin-top:10px"><span class="spacer"></span>${own ? '<span class="tag toxic">OWNED · PICK IT IN DEPLOY</span>' : `<button class="btn small ${SAVE.scrap >= kit.cost ? 'primary' : ''}" data-kit="${k}" ${SAVE.scrap >= kit.cost ? '' : 'disabled'}>${kit.cost} ⚙</button>`}</div></div>`;
      }
    } else {
      for (const [id, m] of Object.entries(MAPS)) {
        const own = SAVE.maps[id];
        html += `<div class="card"><h4>${m.name}</h4><div class="desc">${m.desc}</div><div class="row" style="margin-top:8px">${m.unlock.wave ? `<span class="tag">OR WAVE ${m.unlock.wave[1]} ON ${MAPS[m.unlock.wave[0]].short.toUpperCase()}</span>` : ''}<span class="spacer"></span>${own ? '<span class="tag toxic">UNLOCKED</span>' : `<button class="btn small ${SAVE.scrap >= m.unlock.scrap ? 'primary' : ''}" data-zone="${id}" ${SAVE.scrap >= m.unlock.scrap ? '' : 'disabled'}>${m.unlock.scrap} ⚙</button>`}</div></div>`;
      }
    }
    $('wsGrid').innerHTML = html;
    const buy = (cost, fn) => { if (SAVE.scrap < cost) { Audio.deny(); return; } SAVE.scrap -= cost; fn(); writeSave(); Audio.buy(); this.render_workshop(); };
    for (const b of $('wsGrid').querySelectorAll('[data-perm]')) b.onclick = () => { const k = b.dataset.perm; buy(PERM[k].costs[SAVE.perm[k]], () => SAVE.perm[k]++); };
    for (const b of $('wsGrid').querySelectorAll('[data-lic]')) b.onclick = () => { const k = b.dataset.lic; buy(LICENSES[k], () => SAVE.lic[k] = true); };
    for (const b of $('wsGrid').querySelectorAll('[data-kit]')) b.onclick = () => { const k = b.dataset.kit; buy(START_KITS[k].cost, () => { SAVE.startLic[k] = true; SAVE.startWeapon = k; }); };
    for (const b of $('wsGrid').querySelectorAll('[data-zone]')) b.onclick = () => { const k = b.dataset.zone; buy(MAPS[k].unlock.scrap, () => SAVE.maps[k] = true); };
  },
  render_bestiary() {
    const order = ['walker', 'runner', 'brute', 'spitter', 'bloater', 'crawler', 'butcher', 'brood', 'colossus', 'zero'];
    $('bestGrid').innerHTML = order.map(k => {
      const T = ZT[k], seen = SAVE.seen[k]; const art = ASSETS['z_' + k] || this.zThumb(k);
      return `<div class="card ${seen ? '' : 'locked'}"><div class="mapimg" style="background-image:url(${art});background-position:center 30%"></div>${seen ? '' : '<div class="lockov">🔒<span style="font-size:13px">Encounter it to unlock</span></div>'}
        <h4>${T.name}${T.boss ? ' <span class="tag red">BOSS</span>' : ''}</h4><div class="lore">${seen ? T.lore : '???'}</div>
        ${seen ? `<div class="bestRow">HEALTH ${fmt(T.hp)} · DAMAGE ${T.dmg} · ${T.spd[0] > 3 ? 'FAST' : T.spd[0] > 1.9 ? 'STEADY' : 'SLOW'}</div>` : ''}</div>`;
    }).join('');
  },
  zThumbs: {},
  zThumb(type) {
    if (!Packs.zombies) return '';
    if (this.zThumbs[type]) return this.zThumbs[type];
    try {
      if (!this._tr) { this._tr = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false }); this._tr.setSize(320, 200); this._tr.outputColorSpace = THREE.LinearSRGBColorSpace; }
      const sc = new THREE.Scene(); sc.background = new THREE.Color(0x1d1812); sc.fog = new THREE.Fog(0x1d1812, 4, 12);
      sc.add(new THREE.HemisphereLight(0xffe0c0, 0x302018, 1.6)); const dl = new THREE.DirectionalLight(0xffc080, 2.5); dl.position.set(2, 3, 3); sc.add(dl);
      const rim = new THREE.DirectionalLight(0x9be03c, 1.5); rim.position.set(-3, 2, -2); sc.add(rim);
      const m = buildZombie(type); m.root.rotation.y = 0.5; m.root.scale.setScalar(1); m.aL.sh.rotation.x = ZT[type].arms; m.aR.sh.rotation.x = ZT[type].arms - 0.3; m.body.rotation.x = ZT[type].lean; sc.add(m.root);
      const cam = new THREE.PerspectiveCamera(35, 1.6, 0.1, 30); cam.position.set(0, 1.25, 4.2); cam.lookAt(0, 1.05, 0);
      this._tr.render(sc, cam); this.zThumbs[type] = this._tr.domElement.toDataURL('image/jpeg', 0.85);
    } catch (e) { this.zThumbs[type] = ''; }
    return this.zThumbs[type];
  },
  render_stats() {
    const s = SAVE.stats, b = SAVE.best;
    const rows = [['Runs', s.runs], ['Total kills', fmt(s.kills)], ['Headshots', fmt(s.heads)], ['Bosses slain', s.bossKills], ['Waves survived', s.waves], ['Deaths', s.deaths], ['Time in the wasteland', Math.floor(s.time / 60) + ' min'], ['Scrap earned (all time)', fmt(SAVE.totalScrap)]];
    for (const [id, m] of Object.entries(MAPS)) rows.push([m.name + ' best', `Holdout ${b[id].s || 0} · Campaign ${b[id].c || 0} · Endless ${b[id].e || 0}`]);
    $('statsBody').innerHTML = rows.map(([a, v]) => `<div class="stat"><span>${a}</span><b>${v}</b></div>`).join('');
  },
  render_settings() {
    const s = S();
    const rng = (k, n, a, b, st, f = v => v) => `<div class="set"><span>${n}</span><input type="range" min="${a}" max="${b}" step="${st}" value="${s[k]}" data-k="${k}"><span class="v" data-v="${k}">${f(s[k])}</span></div>`;
    const tg = (k, n) => `<div class="set"><span>${n}</span><span></span><div class="toggle ${s[k] ? 'on' : ''}" data-tg="${k}"></div></div>`;
    $('setBody').innerHTML =
      rng('sens', 'Mouse sensitivity', 0.2, 3, 0.05, v => (+v).toFixed(2)) + tg('invertY', 'Invert mouse Y') + rng('fov', 'Field of view', 65, 105, 1) +
      rng('master', 'Master volume', 0, 1, 0.05, v => Math.round(v * 100)) + rng('sfx', 'Effects volume', 0, 1, 0.05, v => Math.round(v * 100)) + rng('music', 'Music volume', 0, 1, 0.05, v => Math.round(v * 100)) +
      `<div class="set"><span>Graphics</span><select data-sel="gfx">${[['auto', 'Auto (now ' + AUTO_Q + ')'], ['low', 'Low (Chromebooks)'], ['medium', 'Medium'], ['high', 'High']].map(([q, n]) => `<option value="${q}" ${s.gfx === q ? 'selected' : ''}>${n}</option>`).join('')}</select><span></span></div>` +
      tg('dmgNums', 'Damage numbers') + tg('bob', 'Head bob') + tg('reduce', 'Reduce screen effects') + tg('showFps', 'Show FPS');
    for (const r of $('setBody').querySelectorAll('input[type=range]')) r.oninput = () => { s[r.dataset.k] = +r.value; const f = r.dataset.k === 'sens' ? v => (+v).toFixed(2) : ['master', 'sfx', 'music'].includes(r.dataset.k) ? v => Math.round(v * 100) : v => v; $('setBody').querySelector(`[data-v=${r.dataset.k}]`).textContent = f(r.value); Audio.applyVolumes(); writeSave(); };
    for (const t of $('setBody').querySelectorAll('[data-tg]')) t.onclick = () => { s[t.dataset.tg] = !s[t.dataset.tg]; t.classList.toggle('on'); Audio.ui(); applyQuality(); $('fps').style.display = s.showFps ? 'block' : 'none'; writeSave(); };
    for (const t of $('setBody').querySelectorAll('[data-sel]')) t.onchange = () => { s[t.dataset.sel] = t.value; RES_K = 1; applyQuality(); if (!G.active && worldReady) buildMap(World.id); else this.toast('Some of this applies on your next deploy'); writeSave(); };
  },
  render_pause() { $('pauseInfo').textContent = `${MAPS[G.mapId].name} · ${MODE_NAME[G.mode]} · ${G.diff.name} · ${Base.on ? 'Night' : 'Wave'} ${G.wave} · ${fmt(G.points)} points`; },
  // ---------- in-run shop ----------
  shopTab: 'wpn',
  openShop(inter) {
    if (!G.active || !G.player.alive) return;
    G.paused = true; this.shopInter = inter; Audio.flame(false); G.player.flaming = false;
    document.exitPointerLock && document.exitPointerLock();
    this.stack = ['shop']; this.show('shop', false);
  },
  closeShop() { G.paused = false; this.hideAll(); this.stack = []; this.relock(); },
  render_shop() { this.renderShop(); },
  renderShop() {
    if (this.cur !== 'shop') return;
    const P = G.player; $('sPts').textContent = fmt(G.points);
    $('shopTitle').textContent = G.state === 'inter' ? 'Shop' : 'Supply Cache';
    $('shopSub').textContent = G.state === 'inter' ? `${Base.on ? 'Spend points on guns and gear here. Press T outside to build.' : `Wave ${G.wave} survived. Spend your points, then start wave ${G.wave + 1}.`} You can carry 3 guns; buying a 4th replaces the one in your hands.` : 'The wave is paused while the cache is open. You can carry 3 guns; buying a 4th replaces the one in your hands.';
    $('readyBtn').style.display = G.state === 'inter' ? '' : 'none';
    const tabs = [['wpn', 'Weapons'], ['gear', 'Gear'], ['perk', 'Perks']];
    $('shopTabs').innerHTML = tabs.map(([k, n]) => `<div class="tab ${this.shopTab === k ? 'on' : ''}" data-t="${k}">${n}</div>`).join('');
    for (const t of $('shopTabs').children) t.onclick = () => { Audio.ui(); this.shopTab = t.dataset.t; this.renderShop(); };
    const pts = G.points; let html = '';
    const btn = (label, cost, attrs, ok = true) => `<button class="btn small ${ok && pts >= cost ? 'toxic' : ''}" ${attrs} ${ok && pts >= cost ? '' : 'disabled'}>${label} · ${fmt(cost)}</button>`;
    if (this.shopTab === 'wpn') {
      for (const id of WEAPON_ORDER) {
        const d = WEAPONS[id]; if (d.lic && !SAVE.lic[d.lic]) { html += `<div class="card locked"><div class="shopItem"><div class="ic" style="background-image:url(${weaponIcon(id)})"></div><div class="meta"><div class="nm">${d.name}</div><div class="sub">License it in the Workshop with scrap</div></div></div></div>`; continue; }
        const own = P.weapons.find(w => w.id === id);
        const st = (lbl, v, max) => `<span>${lbl}</span><div class="b"><i style="width:${clamp(v / max, 0.04, 1) * 100}%"></i></div>`;
        const dps = d.kind === 'flame' ? d.dmg : d.dmg * (d.pellets || 1) * (d.rpm / 60);
        html += `<div class="card ${own ? 'sel' : ''}"><div class="shopItem"><div class="ic" style="background-image:url(${weaponIcon(id)})"></div><div class="meta"><div class="nm">${d.name} ${own && own.tier ? `<span class="tag gold">${TIERS[own.tier].name}</span>` : ''}</div><div class="sub">${d.desc}</div></div></div>
          <div class="wstat">${st('DAMAGE', d.dmg * (d.pellets || 1), 650)}${st('DPS', dps, 600)}${st('MAG', d.mag, 100)}</div>
          <div class="row" style="margin-top:8px">${own ? `<span class="tag">${Math.ceil(own.mag)}/${Math.ceil(own.reserve)}</span><span class="spacer"></span>${btn('Ammo', G.ammoPrice(own), `data-ammo="${id}"`, own.reserve < G.maxReserve(own))}${own.tier < 2 ? btn(TIERS[own.tier + 1].name, TIERS[own.tier + 1].cost, `data-up="${id}"`) : '<span class="tag gold">MAX TIER</span>'}`
            : `<span class="spacer"></span>${btn(P.weapons.length >= 3 ? 'Swap in' : 'Buy', d.price, `data-buy="${id}"`)}`}</div></div>`;
      }
    } else if (this.shopTab === 'gear') {
      html += `<div class="card"><h4>Armor plate</h4><div class="desc">+50 armor (max 150). Armor soaks 60% of incoming damage.</div><div class="row"><span class="tag">${Math.ceil(P.armor)}/150</span><span class="spacer"></span>${btn('Buy', 600, 'data-g="armor"', P.armor < 150)}</div></div>`;
      html += `<div class="card"><h4>Frag grenades ×2</h4><div class="desc">Press G to throw. Big blast, short fuse. Carry up to 6.</div><div class="row"><span class="tag">${P.nades}/6</span><span class="spacer"></span>${btn('Buy', 400, 'data-g="nades"', P.nades < 6)}</div></div>`;
      html += `<div class="card"><h4>Field surgery</h4><div class="desc">Patch up to full health right now.</div><div class="row"><span class="tag">${Math.ceil(P.hp)}/${P.maxHp}</span><span class="spacer"></span>${btn('Heal', 500, 'data-g="heal"', P.hp < P.maxHp)}</div></div>`;
    } else {
      for (const [k, p] of Object.entries(PERKS)) {
        const own = G.perks[k] || (k === 'wind' && G.secondWindUsed);
        html += `<div class="card ${own ? 'sel' : ''}"><div class="row"><span class="perk" style="background:${p.col}">${p.ic}</span><h4 style="margin:0">${p.name}</h4></div><div class="desc" style="margin-top:6px">${p.desc}</div><div class="row"><span class="spacer"></span>${own ? '<span class="tag toxic">ACTIVE</span>' : btn('Buy', p.price, `data-perk="${k}"`)}</div></div>`;
      }
    }
    $('shopGrid').innerHTML = html;
    for (const b of $('shopGrid').querySelectorAll('[data-buy]')) b.onclick = () => G.shopBuy('weapon', b.dataset.buy);
    for (const b of $('shopGrid').querySelectorAll('[data-ammo]')) b.onclick = () => G.shopBuy('ammo', b.dataset.ammo);
    for (const b of $('shopGrid').querySelectorAll('[data-up]')) b.onclick = () => G.shopBuy('upgrade', b.dataset.up);
    for (const b of $('shopGrid').querySelectorAll('[data-g]')) b.onclick = () => G.shopBuy(b.dataset.g);
    for (const b of $('shopGrid').querySelectorAll('[data-perk]')) b.onclick = () => G.shopBuy('perk', b.dataset.perk);
    $('shopHint').textContent = `Carrying: ${P.weapons.map(w => WEAPONS[w.id].short + (w.tier ? ' ' + TIERS[w.tier].name : '')).join(' · ')}`;
  },
  // ---------- game over ----------
  over(won, parts, total) {
    document.exitPointerLock && document.exitPointerLock(); this.hudOn(false);
    $('overT').textContent = won ? 'Zone secured' : Base.on ? 'Generator lost' : 'You died'; $('overT').style.color = won ? 'var(--toxic)' : '';
    $('overS').textContent = won ? `Patient Zero is dead. ${MAPS[G.mapId].name} is quiet, for now.` : `${MAPS[G.mapId].name} · ${MODE_NAME[G.mode]} · ${G.diff.name} · Fell on ${Base.on ? 'night' : 'wave'} ${G.wave}${G.killedBy && ZT[G.killedBy] ? ' to a ' + ZT[G.killedBy].name.toLowerCase() : ''}.`;
    const acc = G.shots ? Math.round(Math.min(1, G.hits / G.shots) * 100) : 0;
    const rows = [[Base.on ? 'Nights survived' : 'Waves survived', G.wavesCleared], ['Kills', G.kills], ['Headshots', G.heads], ['Bosses slain', G.bossKills], ['Accuracy', acc + '%'], ['Points earned', fmt(G.earned)], ['Time', Math.floor(G.time / 60) + 'm ' + Math.floor(G.time % 60) + 's']];
    $('overStats').innerHTML = rows.map(([a, v]) => `<div class="stat"><span>${a}</span><b>${v}</b></div>`).join('');
    $('overScrap').innerHTML = parts.map(([a, v]) => `<div class="stat"><span>${a}</span><b>${v}</b></div>`).join('') + (G.diff.scrap !== 1 ? `<div class="stat"><span>${G.diff.name} bonus</span><b>×${G.diff.scrap}</b></div>` : '') + `<div class="stat" style="font-size:18px"><span>Total</span><b class="scrap">+${fmt(total)} ⚙</b></div><p class="muted" style="font-size:12px">Spend scrap in the Workshop for permanent upgrades.</p>`;
    this.stack = ['title', 'over']; this.show('over', false);
    const clip = S().cine && ASSETS.clips && ASSETS.clips.gameover;
    if (clip && !won) { const v = $('cineV'); v.src = clip; v.loop = true; v.muted = true; $('cine').classList.add('on'); $('cine').style.zIndex = 19; $('cineCap').innerHTML = ''; $('cineSkip').style.display = 'none'; v.play().catch(() => { }); this.overClip = true; }
  },
  stopOverClip() { if (this.overClip) { this.overClip = false; const v = $('cineV'); v.pause(); v.loop = false; $('cine').classList.remove('on'); $('cine').style.zIndex = ''; $('cineSkip').style.display = ''; } },
  // ---------- cinematics ----------
  cineFor(key) { return S().cine && ASSETS.clips && ASSETS.clips[key] ? ASSETS.clips[key] : null; },
  cine(src, cap, sub, cb) {
    const v = $('cineV'), c = $('cine'); let done = false;
    const finish = () => { if (done) return; done = true; v.pause(); c.classList.remove('on'); removeEventListener('keydown', skip, true); removeEventListener('mousedown', skip, true); clearTimeout(to); cb && cb(); };
    const skip = (e) => { e.stopPropagation(); e.preventDefault(); finish(); };
    c.classList.add('on'); $('cineCap').innerHTML = cap ? `${cap}<small>${sub || ''}</small>` : '';
    v.src = src; v.currentTime = 0; v.muted = true; v.loop = false; v.onended = finish; v.onerror = finish;
    const p = v.play(); if (p && p.catch) p.catch(finish);
    const to = setTimeout(finish, 9000);
    setTimeout(() => { addEventListener('keydown', skip, true); addEventListener('mousedown', skip, true); }, 350);
  },
  // ---------- wiring ----------
  init() {
    document.body.addEventListener('click', e => {
      const a = e.target.closest('[data-act]'); if (!a) return; Audio.init(); const act = a.dataset.act;
      if (act === 'back') return this.back();
      if (act === 'resume') { this.hideAll(); this.stack = []; if (Input.touch) G.paused = false; return this.relock(); }
      if (act === 'menu') { this.stopOverClip(); G.quit(); G.state = 'idle'; this.stack = []; buildMap('town'); this.show('title'); return; }
      if (act === 'play') { Audio.ui(); const clip = this.cineFor('intro'); if (clip && !SAVE.introSeen) { SAVE.introSeen = true; writeSave(); this.cine(clip, 'ROTFALL', 'THE DEAD TOOK THE WORLD', () => this.show('deploy')); return; } return this.show('deploy'); }
      if (act === 'workshop') { this.stopOverClip(); }
      Audio.ui(); this.show(act);
    });
    $('goBtn').onclick = () => { Audio.init(); this.launch(this.sel.map, this.sel.mode, this.sel.diff); };
    $('againBtn').onclick = () => { this.stopOverClip(); this.launch(G.mapId, G.mode, G.diffId); };
    $('quitBtn').onclick = () => { G.player.alive = false; G.state = 'dying'; G.deathT = 2.5; G.killedBy = null; this.hideAll(); G.active = true; };
    $('shopClose').onclick = () => { Audio.ui(); this.closeShop(); };
    $('readyBtn').onclick = () => { Audio.ui(); G.stateT = 0; this.closeShop(); };
    $('wipeBtn').onclick = () => { if (this._wipe) { localStorage.removeItem(SAVE_KEY); SAVE = defaultSave(); writeSave(); this._wipe = false; this.toast('Save erased'); this.render_stats(); $('wipeBtn').textContent = 'Erase save'; } else { this._wipe = true; $('wipeBtn').textContent = 'Click again to confirm'; setTimeout(() => { this._wipe = false; $('wipeBtn').textContent = 'Erase save'; }, 3000); } };
    $('clickLock').onclick = () => { $('clickLock').classList.remove('on'); this.relock(); };
    canvas.addEventListener('click', () => { if (G.active && !Input.locked && !this.cur) this.relock(); });
    document.addEventListener('pointerlockchange', () => {
      Input.locked = document.pointerLockElement === canvas;
      if (Input.locked) { $('clickLock').classList.remove('on'); return; }
      Input.lmb = Input.rmb = false; Audio.flame(false);
      if (G.active && G.state !== 'dying' && this.cur !== 'shop' && !$('cine').classList.contains('on')) { G.paused = true; this.stack = ['pause']; this.show('pause', false); }
    });
    addEventListener('keydown', e => {
      if (e.code === 'Escape' && this.cur && this.cur !== 'title' && !G.active) { this.back(); }
      if (e.code === 'Escape' && this.cur === 'shop') { this.closeShop(); }
    });
    $('fps').style.display = S().showFps ? 'block' : 'none';
  },
  loadBar(k) {
    const el = $('packBar'); el.classList.toggle('done', k >= 1); el.classList.toggle('bad', k < 0);
    if (k >= 0) { el.firstElementChild.style.transform = `scaleX(${k})`; $('loadFill').style.transform = `scaleX(${k})`; }
    $('packTxt').textContent = k < 0 ? 'Could not load the models. Click to try again.' : k >= 1 ? '' : 'Loading models ' + Math.round(k * 100) + '%';
  },
  launch(map, mode, diff) {
    this.hideAll(); this.stack = [];
    $('loading').classList.remove('hide');
    if (Packs.failed) { Packs.start(); Packs.world.then(() => { if (!worldReady) { worldReady = true; buildMap('town'); requestAnimationFrame(frame); } }, () => { }); }
    this.relock(true);
    Packs.all.then(() => setTimeout(() => {
      G.start(map, mode, diff); renderer.compile(scene, camera); $('loading').classList.add('hide'); lastT = performance.now();
      if (!Input.locked) this.relock();
    }, 30)).catch(() => { $('loading').classList.add('hide'); this.loadBar(-1); this.show('title'); this.toast('Could not load the game files. Check the connection and try again.'); });
  }
};
// resume shop/pause flow: when pause screen hides via resume, unpause on lock
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === canvas && G.active) { G.paused = false; UI.hideAll(); UI.stack = []; } });
// ===== ROTFALL: main loop & boot =====
let running = true, inFrame = false, lastT = performance.now(), fpsAcc = 0, fpsN = 0;
function worldAnim(dt) {
  const t = performance.now() / 1000;
  for (const f of World.flicker) {
    f.t += dt;
    if (f.fire) { f.L.intensity = f.base * (0.75 + Math.sin(f.t * 17) * 0.1 + Math.sin(f.t * 7.3) * 0.12 + Math.random() * 0.08); }
    else if (f.pulse) { const k = 0.55 + 0.45 * Math.sin(f.t * 3); f.L.intensity = f.base * k; }
    else { const on = Math.sin(f.t * 1.7) > -0.85 || Math.random() < 0.3; f.L.intensity = on ? f.base * (0.9 + Math.random() * 0.1) : f.base * 0.05; if (f.bulb) f.bulb.visible = on; }
  }
  LightPool.update(dt);
  for (const f of World.fires) if (Math.random() < 0.7) FX.fire(f.x, f.y, f.z, 1);
  for (const a of World.anim) a(dt);
  if (World.cache) World.cache.beam.material.opacity = 0.08 + Math.sin(t * 2) * 0.04;
}
function tick(dt) {
  Audio.tickMusic(); Touch.auto();
  if (G.active && !G.paused) G.update(dt);
  else if (!G.active) { FX.update(dt); }
  View.update(dt); UI.update(dt); worldAnim(dt);
  Input.endFrame();
}
function render() {
  if (POST.on) POST.begin(); else { renderer.setRenderTarget(null); renderer.clear(); }
  renderer.render(scene, camera);
  if (G.active && G.player.alive && !Base.building && View.vm && View.vm.g.visible) { renderer.clearDepth(); renderer.render(vmScene, vmCam); }
  if (POST.on) POST.finish();
}
function frame(now) {
  if (!running) return;
  requestAnimationFrame(frame);
  Perf.add(now - lastT); const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  tick(dt); render();
  fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { $('fps').textContent = Math.round(fpsN / fpsAcc) + ' FPS · ' + renderer.info.render.calls + ' calls'; fpsAcc = 0; fpsN = 0; }
}
// ---------- automatic graphics: watch frame times while playing, shrink the picture first, then drop a level ----------
const Perf = {
  acc: 0, n: 0, slow: 0, fast: 0,
  add(ms) {
    if (!G.active || G.paused || document.hidden || ms > 400) return;
    this.acc += ms; this.n++; if (this.acc < 1500) return;
    const avg = this.acc / this.n; this.acc = this.n = 0;
    if (avg > 21) { this.slow++; this.fast = 0; } else { this.slow = 0; if (avg < 17.5) this.fast++; else this.fast = 0; }
    if (this.slow >= 2) {
      this.slow = 0;
      if (RES_K > 0.7) { RES_K = Math.max(0.6, RES_K - 0.15); applyQuality(); }
      else if (S().gfx === 'auto' && AUTO_Q !== 'low') { AUTO_Q = AUTO_Q === 'high' ? 'medium' : 'low'; RES_K = 0.9; applyQuality(); }
    } else if (this.fast >= 12 && RES_K < 1) { this.fast = 0; RES_K = Math.min(1, RES_K + 0.1); applyQuality(); }
  }
};
let worldReady = false;
function boot() {
  applyQuality(); FX.init(); UI.init(); UI.show('title');
  $('loading').classList.add('hide'); Touch.init();
  Packs.onprogress = k => UI.loadBar(k); UI.loadBar(Packs.k);
  Packs.world.then(() => { if (!World.group) buildMap('town'); worldReady = true; document.body.classList.add('world'); requestAnimationFrame(frame); }).catch(() => UI.loadBar(-1));
  Packs.all.then(() => { UI.loadBar(1); if (UI.cur === 'bestiary') UI.render_bestiary(); }).catch(() => UI.loadBar(-1));
}
// debug / test hook
window.__ZF = { rayWorld, losClear,
  Base, G, Z, World, FX, UI, Player, View, SAVE: () => SAVE, Input,
  stop() { running = false; }, resume() { if (!running) { running = true; lastT = performance.now(); requestAnimationFrame(frame); } },
  step(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) tick(dt); },
  render() { render(); },
  start(map = 'town', mode = 'campaign', diff = 'survivor') { G.start(map, mode, diff); UI.hideAll(); },
  setWave(n) { G.wave = n - 1; Z.clear(); G.nextWave(); G.state = 'wave'; },
  killAll() { for (const z of Z.list.slice()) if (z.alive) Z.damage(z, 1e9, { kind: 'bullet' }); },
  spawn(type, d = 8) { const P = G.player; return Z.spawn(type, P.x - Math.sin(P.yaw) * d + rand(-1.5, 1.5), P.z - Math.cos(P.yaw) * d + rand(-1.5, 1.5), { noRise: true }); },
  god(on = true) { G.god = on; },
  give(id) { G.giveWeapon(id); View.setWeapon(); UI.refreshAll(); },
  wdef(id) { return WEAPONS[id]; }, ZT
};
boot();

