'use strict';
// =====================================================================
//  GAME: driving, lap timing, ghost, cameras, sound, controls, menus
// =====================================================================
const $ = id => document.getElementById(id);
const fmt = t => t == null ? '-:--.---' : (t < 0 ? '-' : '') + Math.floor(Math.abs(t) / 60) + ':' + (Math.abs(t) % 60).toFixed(3).padStart(6, '0');
const fmtD = d => (d >= 0 ? '+' : '-') + Math.abs(d).toFixed(3);
let state = 'loading', menuTrack = clamp(Store.get('track', 9), 0, TRACKS.length - 1), camMode = clamp(Store.get('cam', 0), 0, 2), haloOn = Store.get('halo', true), muted = Store.get('muted', false);
const car = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, vf: 0, steer: 0, idx: 0, lat: 0, slope: 0, surf: 0, aero: false, gas: 0, brk: 0, slip: 0, off: false, ax: 0, ay: 0, hit: 0 };
let best = null, lap = {}, ghost = null, ghostRec = [], msgT = 0, time = 0;

// ---------- controls ----------
const keys = {}, touch = { l: 0, r: 0, gas: 0, brk: 0 }, input = { steer: 0, gas: 0, brk: 0, back: false };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; keys[e.code] = true; if (/Arrow|Space/.test(e.code)) e.preventDefault(); if (e.repeat) return; startAudio();
  if (state === 'drive') { if (e.code === 'KeyC') nextCam(); if (e.code === 'KeyR') recover(); if (e.code === 'Enter') { e.preventDefault(); restart(); } if (e.code === 'KeyH') { haloOn = !haloOn; Store.set('halo', haloOn); say(haloOn ? 'Halo on' : 'Halo off', 1.2); } if (e.code === 'Escape' || e.code === 'KeyP') openMenu(); if (e.code === 'KeyM') toggleMute(); }
  else if (state === 'menu') { const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }[e.code]; if (d) pickTrack((menuTrack + d + TRACKS.length) % TRACKS.length, true); if (e.code === 'Enter') { e.preventDefault(); drive(); } if (e.code === 'Escape' && canResume) resume(); if (e.code === 'KeyM') toggleMute(); }
});
addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; touch.l = touch.r = touch.gas = touch.brk = 0; });
function readInput() {
  let s = (keys.KeyA || keys.ArrowLeft || touch.l ? 1 : 0) - (keys.KeyD || keys.ArrowRight || touch.r ? 1 : 0), g = keys.KeyW || keys.ArrowUp || touch.gas ? 1 : 0, b = keys.KeyS || keys.ArrowDown || keys.Space || touch.brk ? 1 : 0; input.analog = false; input.back = !!(keys.KeyE || keys.KeyB);
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(p => p && p.connected) : null;
  if (gp) { const a = -(gp.axes[0] || 0); if (Math.abs(a) > 0.08) { s = Math.sign(a) * Math.pow((Math.abs(a) - 0.08) / 0.92, 1.35); input.analog = true; } const v = i => gp.buttons[i] ? gp.buttons[i].value : 0; g = Math.max(g, v(7)); b = Math.max(b, v(6)); if (v(5)) input.back = true; const p = i => { const o = gp.prev || {}; return v(i) > 0.5 && !padPrev[i]; }; if (state === 'drive') { if (p(3)) nextCam(); if (p(1)) recover(); if (p(9)) openMenu(); if (p(8)) restart(); } else if (state === 'menu' && p(0)) drive(); for (let i = 0; i < 17; i++) padPrev[i] = v(i) > 0.5; }
  input.steer = s; input.gas = g; input.brk = b;
}
const padPrev = {};
function bindTouch() {
  document.querySelectorAll('[data-t]').forEach(b => { const k = b.dataset.t, on = e => { e.preventDefault(); touch[k] = 1; b.classList.add('on'); startAudio(); }, off = e => { e.preventDefault(); touch[k] = 0; b.classList.remove('on'); }; b.addEventListener('pointerdown', e => { try { b.setPointerCapture(e.pointerId); } catch (x) {} on(e); }); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off); b.addEventListener('contextmenu', e => e.preventDefault()); });
}

// ---------- driving ----------
const F = {};
function frameAt(x, z) {
  let b = car.idx, bd = 1e9; for (let k = -12; k <= 26; k++) { const j = mod(car.idx + k), d = (px[j] - x) ** 2 + (pz[j] - z) ** 2; if (d < bd) { bd = d; b = j; } } car.idx = b;
  let a = b; if ((x - px[a]) * tx[a] + (z - pz[a]) * tz[a] < 0) a = mod(a - 1); const c = mod(a + 1), sx = px[c] - px[a], sz = pz[c] - pz[a], l = Math.hypot(sx, sz) || 1, t = clamp(((x - px[a]) * sx + (z - pz[a]) * sz) / (l * l), 0, 1);
  F.a = a; F.b = c; F.t = t; F.x = px[a] + sx * t; F.z = pz[a] + sz * t; F.y = lerp(py[a], py[c], t); let r1 = lerp(rx[a], rx[c], t), r2 = lerp(rz[a], rz[c], t); const q = Math.hypot(r1, r2); F.rx = r1 / q; F.rz = r2 / q; F.lat = (x - F.x) * F.rx + (z - F.z) * F.rz; F.slope = (py[mod(a + 2)] - py[mod(a - 1)]) / (3 * l); F.tx = sx / l; F.tz = sz / l; return F;
}
function surfAt(f) { const s = f.lat >= 0 ? 1 : -1, a = Math.abs(f.lat); if (a <= W / 2) return SURF.ROAD; if (kerbA(s)[f.a] && a <= W / 2 + KERB_W) return SURF.KERB; return runA(s)[f.a]; }
const GRIP = [1, 0.95, 0.5, 0.40, 0.94, 0.92], DRV = [1, 1, 0.5, 0.3, 1, 1], DRAG = [0, 0, 0.55, 1.6, 0, 0];
function physics(dt) {
  let f = frameAt(car.x, car.z); const su = car.surf = surfAt(f), gr = GRIP[su];
  const sIn = input.steer, rate = input.analog ? 14 : (Math.sign(sIn) !== Math.sign(car.steer) || !sIn ? 9.5 : 5.2); car.steer += clamp(sIn - car.steer, -rate * dt, rate * dt); car.gas += (input.gas - car.gas) * Math.min(1, dt * 14); car.brk += (input.brk - car.brk) * Math.min(1, dt * 18);
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw), lx = fz, lz = -fx; let vf = car.vx * fx + car.vz * fz, vr = car.vx * lx + car.vz * lz; const sp = Math.abs(vf), v0 = vf;
  let st = car.gas > 0.6 && car.brk < 0.1 && sp > 42 && su === SURF.ROAD && Math.abs(car.steer) < 0.35; if (st) for (let k = 0; k < Math.min(70, sp * 0.8); k += 5) if (Math.abs(curv[mod(car.idx + k)]) > 1 / 260) { st = false; break; } car.aero = st;
  // engine, brakes, drag and hills
  if (car.gas > 0.02) vf += vf < -0.5 ? 30 * dt : Math.min(12.5, 980 / Math.max(vf, 5)) * DRV[su] * car.gas * dt;
  if (car.brk > 0.02) { if (vf > 0.4) vf = Math.max(0, vf - (24 + 0.26 * vf) * (0.55 + 0.45 * gr) * car.brk * dt); else if (car.gas < 0.1) vf = Math.max(-9, vf - 8 * car.brk * dt); }
  vf -= Math.sign(vf) * Math.min(Math.abs(vf), ((st ? 0.00080 : 0.00118) * vf * vf + 0.3 + (1 - car.gas) * Math.min(2.4, sp * 0.05)) * dt); vf -= vf * DRAG[su] * dt; vf -= 9.81 * f.slope * (fx * f.tx + fz * f.tz) * dt;
  // cornering: downforce adds grip with speed; heavy braking uses some of it up
  const latMax = (23 + 0.34 * sp) * gr * Math.sqrt(1 - Math.pow(car.brk * 0.5, 2)), lim = Math.min(sp / 5.0, latMax / Math.max(sp, 1)); const yr = car.steer * lim * (vf < 0 ? -1 : 1); car.yaw += yr * dt;
  const keep = Math.exp(-(11.5 * gr) * dt), lost = vr * (1 - keep); vr *= keep; vf -= Math.sign(vf) * Math.abs(lost) * 0.10; car.slip = lerp(car.slip, clamp(Math.abs(vr) / 3.2, 0, 1), 0.2);
  car.vf = vf; car.vx = fx * vf + lx * vr; car.vz = fz * vf + lz * vr; car.x += car.vx * dt; car.z += car.vz * dt; car.ax = lerp(car.ax, (vf - v0) / dt, 0.12); car.ay = lerp(car.ay, yr * vf, 0.12);
  // barriers
  f = frameAt(car.x, car.z); const s = f.lat >= 0 ? 1 : -1, L = limA(s), li = lerp(L[f.a], L[f.b], f.t) - 1.02 - (tecA(s)[f.a] ? 0.85 : 0);
  if (Math.abs(f.lat) > li) { const p = Math.abs(f.lat) - li; car.x -= f.rx * s * p; car.z -= f.rz * s * p; const vl = (car.vx * f.rx + car.vz * f.rz) * s; if (vl > 0) { car.vx -= f.rx * s * vl * 1.32; car.vz -= f.rz * s * vl * 1.32; const k = 1 - Math.min(0.55, 0.012 + vl * 0.022); car.vx *= k; car.vz *= k; const ty = Math.atan2(f.tx, f.tz) + (car.vx * f.tx + car.vz * f.tz < 0 ? Math.PI : 0); car.yaw += wrapA(ty - car.yaw) * Math.min(0.6, vl * 0.04 + 0.02); if (vl > 2 && car.hit <= 0) { thud(Math.min(1, vl / 24)); car.hit = 0.25; } sparks(vl, s); } f = frameAt(car.x, car.z); }
  if (car.hit > 0) car.hit -= dt; car.lat = f.lat; car.slope = f.slope; car.y = f.y + (su === SURF.KERB ? 0.03 : 0); const e = W / 2 + (kerbA(s)[f.a] ? KERB_W : 0) + 0.95; car.off = Math.abs(f.lat) > e;
}
// a computer driver for the menu background (and for checking that every lap can be driven)
function robot() {
  const v = Math.max(car.vf, 5), a = mod(car.idx + Math.round((5 + v * 0.30) / STEP)), x = px[a] + rx[a] * line[a], z = pz[a] + rz[a] * line[a], err = wrapA(Math.atan2(x - car.x, z - car.z) - car.yaw), lim = Math.min(v / 5, (23 + 0.34 * v) / v); input.steer = clamp(err * (v / (5 + v * 0.30)) * 2.0 / lim, -1, 1); input.analog = true; const t = vmax[mod(car.idx + Math.round(v * 0.10 / STEP) + 1)] * 0.97; input.gas = v < t ? 1 : 0; input.brk = v > t + 0.8 ? clamp((v - t) / 4, 0.2, 1) : 0;
}
function place(i, lat, v) { i = mod(i); car.idx = i; car.x = px[i] + rx[i] * lat; car.z = pz[i] + rz[i] * lat; car.y = py[i]; car.yaw = Math.atan2(tx[i], tz[i]); car.vx = Math.sin(car.yaw) * v; car.vz = Math.cos(car.yaw) * v; car.vf = v; car.steer = car.ax = car.ay = car.slip = 0; camYaw = car.yaw; }

// ---------- lap timing ----------
function loadBest() { best = Store.get('best_' + TR.r, null); if (best && (!best.t || !best.sec)) best = null; }
function resetLap() { lap = { on: false, t: 0, valid: true, sec: [null, null, null], cls: ['', '', ''], s: -1, mark: 0, n: lap.n || 0, last: lap.last || null, delta: null, hold: 0 }; ghostRec = []; }
function restart() { lap.n = 0; lap.last = null; resetLap(); place(-Math.round(190 / STEP), line[mod(-Math.round(190 / STEP))], 45); say('Out lap: cross the line to start timing', 2.6); hudLap(); }
function recover() { const l = clamp(car.lat, -W / 2 + 2, W / 2 - 2); place(car.idx, l, 14); if (lap.on) { lap.valid = false; say('Lap time deleted: car was reset', 1.8); } }
const crossed = (a, b, S) => a < S && b >= S && b - a < 60;
function timing(p, q, dt) {
  if (lap.on) { lap.t += dt; if (car.off && lap.valid) { lap.valid = false; say('Track limits: lap deleted', 1.8); hudLap(); } }
  const sec = k => { const t = lap.t - lap.mark; lap.sec[k] = t; lap.mark = lap.t; lap.cls[k] = !lap.valid ? 'x' : !best || t < best.sec[k] ? 'p' : 'y'; if (best && best.all && t < best.all[k] - 1e-6) lap.cls[k] = 'p'; else if (best && best.all && t <= best.sec[k]) lap.cls[k] = 'g'; hudLap(); };
  if (crossed(p, q, S1) && lap.s === 0) { sec(0); lap.s = 1; } else if (crossed(p, q, S2) && lap.s === 1) { sec(1); lap.s = 2; }
  if (p > N - 40 && q < 40) { if (lap.on && lap.s === 2) { sec(2); finishLap(); } startLap(); } else if (p < 40 && q > N - 40) { lap.on = false; lap.s = -1; }
  if (lap.on) { const k = Math.floor(lap.t * 10); while (ghostRec.length / 4 <= k) ghostRec.push(Math.round(car.x * 100), Math.round(car.y * 100), Math.round(car.z * 100), Math.round(wrapA(car.yaw) * 1000));
    if (best && best.mk) { const i = Math.floor(q / N * 200); if (i !== lap.mi) { lap.mi = i; if (best.mk[i] != null) lap.delta = lap.t - best.mk[i]; lap.mk[i] = lap.t; } } else { const i = Math.floor(q / N * 200); if (i !== lap.mi) { lap.mi = i; lap.mk[i] = lap.t; } } }
}
function startLap() { const n = lap.n + 1, last = lap.last, hold = lap.sec, hc = lap.cls; resetLap(); lap.on = true; lap.s = 0; lap.n = n; lap.last = last; lap.mk = []; lap.mi = -1; if (last) { lap.prev = hold; lap.prevC = hc; lap.hold = 4; } hudLap(); }
function finishLap() {
  const t = lap.t; lap.last = { t, valid: lap.valid }; if (!lap.valid) { say(fmt(t) + '  (deleted)', 3); return; }
  const all = best && best.all ? best.all.map((a, k) => Math.min(a, lap.sec[k])) : lap.sec.slice();
  if (!best || t < best.t) { const d = best ? t - best.t : null; best = { t, sec: lap.sec.slice(), all, g: ghostRec.slice(), mk: lap.mk.map(v => +v.toFixed(3)) }; Store.set('best_' + TR.r, best); say(fmt(t) + (d === null ? '  First lap set' : '  New best ' + fmtD(d)), 4.5, 'p'); cheer = 5; } else { best.all = all; Store.set('best_' + TR.r, best); say(fmt(t) + '  ' + fmtD(t - best.t), 3.5); }
  renderBest();
}
let cheer = 0;
function ghostPose() {
  if (!ghost) return; const on = state === 'drive' && lap.on && best && best.g && best.g.length > 8 && ghostOn; if (!on) { ghost.visible = false; return; } const f = lap.t * 10, k = Math.floor(f), n = best.g.length / 4; if (k >= n - 1) { ghost.visible = false; return; } const a = best.g, i = k * 4, j = i + 4, t = f - k; ghost.position.set(lerp(a[i], a[j], t) / 100, lerp(a[i + 1], a[j + 1], t) / 100, lerp(a[i + 2], a[j + 2], t) / 100); const ya = a[i + 3] / 1000; ghost.rotation.set(0, ya + wrapA(a[j + 3] / 1000 - ya) * t, 0); const d = Math.hypot(ghost.position.x - car.x, ghost.position.z - car.z); ghost.userData.m.uniforms.a.value = smooth(3, 11, d); ghost.visible = d > 3;
}
let ghostOn = Store.get('ghost', true);

// ---------- on-screen display ----------
function say(t, d, c) { const m = $('msg'); m.textContent = t; m.className = 'show ' + (c || ''); msgT = d; }
function hudLap() { const P = lap.hold > 0 && lap.prev, s = P ? lap.prev : lap.sec, c = P ? lap.prevC : lap.cls; for (let k = 0; k < 3; k++) { const e = $('s' + k); e.className = 'sec ' + (c[k] || (!P && lap.s === k ? 'cur' : '')); e.lastElementChild.textContent = s[k] == null ? '--.---' : s[k].toFixed(3); } $('best').textContent = fmt(best && best.t); $('last').textContent = lap.last ? fmt(lap.last.t) : '-:--.---'; $('last').className = lap.last && !lap.last.valid ? 'bad' : ''; $('lapn').textContent = lap.on ? 'Lap ' + lap.n : 'Out lap'; }
const GEARS = [0, 21, 31, 41, 51, 61, 71, 81, 200];
function gearOf(v) { v = Math.abs(v); let g = 1; while (g < 8 && v > GEARS[g]) g++; const lo = g === 1 ? 0 : GEARS[g - 1] * 0.80, hi = g === 8 ? 96 : GEARS[g]; return { g, r: clamp((v - lo) / (hi - lo), 0, 1) }; }
let mapPath = null, mapT = null;
function buildMap() { const c = $('map'), g = c.getContext('2d'); let a = 1e9, b = -1e9, d = 1e9, e = -1e9; for (let i = 0; i < N; i++) { a = Math.min(a, px[i]); b = Math.max(b, px[i]); d = Math.min(d, pz[i]); e = Math.max(e, pz[i]); } const s = (c.width - 36) / Math.max(b - a, e - d); mapT = { s, x: c.width / 2 - (a + b) / 2 * s, y: c.height / 2 - (d + e) / 2 * s }; mapPath = [[0, S1], [S1, S2], [S2, N]].map(q => { const p = new Path2D(); for (let i = q[0]; i <= q[1]; i += 2) p.lineTo(px[mod(i)] * s + mapT.x, pz[mod(i)] * s + mapT.y); p.lineTo(px[mod(q[1])] * s + mapT.x, pz[mod(q[1])] * s + mapT.y); return p; }); }
function drawMap() { const c = $('map'), g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.lineJoin = g.lineCap = 'round'; const col = { p: '#b45cff', g: '#2fdc74', y: '#ffd23f', x: '#ff6464' }; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 13; mapPath.forEach(p => g.stroke(p)); mapPath.forEach((p, k) => { g.strokeStyle = col[lap.cls[k]] || '#fff'; g.lineWidth = 6; g.stroke(p); }); const dot = (x, z, f, r) => { g.fillStyle = f; g.strokeStyle = '#0b0e14'; g.lineWidth = 3; g.beginPath(); g.arc(x * mapT.s + mapT.x, z * mapT.s + mapT.y, r, 0, 7); g.fill(); g.stroke(); }; if (ghost && ghost.visible) dot(ghost.position.x, ghost.position.z, '#5cc8ff', 7); dot(car.x, car.z, '#ff2a1f', 10); }
let hudClock = 0;
function hud(dt) {
  hudClock += dt; if (msgT > 0 && (msgT -= dt) <= 0) $('msg').className = ''; if (lap.hold > 0 && (lap.hold -= dt) <= 0) hudLap();
  $('cur').textContent = lap.on ? fmt(lap.t) : '0:00.000'; $('cur').className = lap.valid ? '' : 'bad'; const k = Math.round(Math.abs(car.vf) * 3.6), G = gearOf(car.vf), gs = car.vf < -0.5 ? 'R' : k < 2 ? 'N' : String(G.g); $('kmh').textContent = k; $('gear').textContent = gs; const lit = Math.round(G.r * 15); const L = $('leds').children; for (let i = 0; i < 15; i++) L[i].className = i < lit ? (i < 5 ? 'a' : i < 10 ? 'b' : 'c') : ''; $('gasb').style.transform = `scaleY(${car.gas.toFixed(2)})`; $('brkb').style.transform = `scaleY(${car.brk.toFixed(2)})`; $('aero').className = car.aero ? 'on' : '';
  const d = $('delta'); if (lap.on && lap.delta != null && lap.valid) { d.textContent = fmtD(lap.delta); d.className = 'show ' + (lap.delta < 0.0005 ? 'good' : 'bad'); } else d.className = '';
  if (hudClock > 0.07) { hudClock = 0; drawMap(); if (car3d && (camMode > 0 || state !== 'drive')) { drawLcd(car3d, { valid: lap.valid !== false, time: fmt(lap.t || 0), gear: gs, kmh: k, delta: lap.delta == null ? '--.---' : fmtD(lap.delta), lap: lap.n || 0, best: best ? fmt(best.t) : '-:--.---', aero: car.aero, ers: 0.35 + 0.6 * Math.abs(Math.cos(car.idx / N * 9)) }); } if (car3d) car3d.leds.forEach((o, i) => o.material.color.setRGB(...(i < lit ? (i < 5 ? [0.05, 2.2, 0.3] : i < 10 ? [2.6, 0.06, 0.05] : [0.25, 0.35, 3.4]) : [0.015, 0.015, 0.018]))); }
}

// ---------- sparks, dust and tyre smoke ----------
const FX = (function () {
  const n = 260, P = new Float32Array(n * 3), A = new Float32Array(n * 4), V = [], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.BufferAttribute(A, 4)); const S = new Float32Array(n), life = new Float32Array(n), max = new Float32Array(n), kind = new Uint8Array(n), grow = new Float32Array(n); g.setAttribute('aS', new THREE.BufferAttribute(S, 1)); for (let i = 0; i < n; i++) V.push([0, 0, 0]);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 800 } }, vertexShader: 'attribute vec4 aC; attribute float aS; varying vec4 c; uniform float h; void main(){ c = aC; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(aS * h / max(0.4, -p.z), 420.0); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec4 c; void main(){ vec2 q = gl_PointCoord - 0.5; float r = dot(q, q) * 4.0; if (r > 1.0) discard; gl_FragColor = vec4(c.rgb, c.a * pow(1.0 - r, 1.5));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts); let k = 0;
  return { m, emit(x, y, z, vx, vy, vz, s, t, c, kd) { const i = k = (k + 1) % n; P.set([x, y, z], i * 3); V[i] = [vx, vy, vz]; S[i] = s; grow[i] = kd ? 0 : s * 3.2; life[i] = max[i] = t; kind[i] = kd; A.set(c, i * 4); A[i * 4 + 3] = c[3]; V[i].a = c[3]; }, step(dt) { for (let i = 0; i < n; i++) { if (life[i] <= 0) { A[i * 4 + 3] = 0; continue; } life[i] -= dt; const v = V[i], f = clamp(life[i] / max[i], 0, 1); P[i * 3] += v[0] * dt; P[i * 3 + 1] = Math.max(P[i * 3 + 1] + v[1] * dt, car.y + 0.02); P[i * 3 + 2] += v[2] * dt; if (kind[i]) v[1] -= 9 * dt; else { const q = Math.exp(-2.2 * dt); v[0] *= q; v[2] *= q; S[i] += grow[i] * dt; } A[i * 4 + 3] = v.a * f; } g.attributes.position.needsUpdate = g.attributes.aC.needsUpdate = g.attributes.aS.needsUpdate = true; } };
})();
function sparks(v, s) { for (let i = 0; i < Math.min(9, v); i++) { const f = Math.random() * 3 - 1; FX.emit(car.x + F.rx * s * 0.95 + Math.sin(car.yaw) * f, car.y + 0.25, car.z + F.rz * s * 0.95 + Math.cos(car.yaw) * f, car.vx * 0.6 + (Math.random() - 0.5) * 6 - F.rx * s * 3, 1.5 + Math.random() * 4, car.vz * 0.6 + (Math.random() - 0.5) * 6 - F.rz * s * 3, 0.05, 0.35 + Math.random() * 0.4, [9, 4.2, 1.1, 1], 1); } }
let fxT = 0;
function effects(dt) {
  fxT += dt; if (fxT > 0.022) { fxT = 0; const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw), v = Math.abs(car.vf), at2 = (l, f) => [car.x + fz * l + fx * f, car.y + 0.12, car.z - fx * l + fz * f], amb = TOD.night ? 0.22 : 0.75;
    const dirt = car.surf === SURF.GRASS || car.surf === SURF.GRAVEL; if (dirt && v > 6) for (const l of [0.75, -0.75]) { const p = at2(l, -1.9), g = car.surf === SURF.GRAVEL || E.ground === 'sand' ? [0.52, 0.43, 0.30] : [0.24, 0.20, 0.11]; FX.emit(p[0], p[1], p[2], car.vx * 0.25 + (Math.random() - 0.5) * 3, 1 + Math.random() * 2, car.vz * 0.25 + (Math.random() - 0.5) * 3, 0.7, 0.9, [g[0] * amb, g[1] * amb, g[2] * amb, 0.42], 0); }
    else if ((car.brk > 0.9 && v > 14 && v < 50 && input.brk && Math.random() < 0.35) || (car.slip > 0.75 && v > 15)) { const p = at2(Math.random() < 0.5 ? 0.8 : -0.8, car.brk > 0.5 ? 1.6 : -1.8); FX.emit(p[0], p[1], p[2], car.vx * 0.3, 0.7, car.vz * 0.3, 0.4, 0.8, [0.75 * amb, 0.76 * amb, 0.78 * amb, 0.16], 0); }
    if (v > 76 && Math.random() < 0.20 + Math.abs(car.slope) * 4) { const p = at2((Math.random() - 0.5) * 0.7, -1.6); for (let i = 0; i < 4; i++) FX.emit(p[0], car.y + 0.05, p[2], car.vx * 0.55 + (Math.random() - 0.5) * 4, 0.8 + Math.random() * 2.6, car.vz * 0.55 + (Math.random() - 0.5) * 4, 0.03, 0.25 + Math.random() * 0.35, [10, 4.6, 1.2, 1], 1); } }
  FX.step(dt);
}

// ---------- the car on screen ----------
const _X = new THREE.Vector3(), _Y = new THREE.Vector3(), _Z = new THREE.Vector3(); let spin = [0, 0, 0, 0], buzz = 0, showOrbit = 0, camYaw = 0;
function poseCar(dt) {
  const v = car3d, g = v.g; g.position.set(car.x, car.y, car.z); _Z.set(Math.sin(car.yaw), 0, Math.cos(car.yaw)); const sl = car.slope * (Math.sin(car.yaw) * tx[car.idx] + Math.cos(car.yaw) * tz[car.idx]); _Y.set(-_Z.x * sl, 1, -_Z.z * sl).normalize(); _Z.addScaledVector(_Y, -_Z.dot(_Y)).normalize(); _X.crossVectors(_Y, _Z); _m4.makeBasis(_X, _Y, _Z); g.quaternion.setFromRotationMatrix(_m4);
  const rough = car.surf === SURF.KERB ? 1 : car.surf === SURF.GRASS || car.surf === SURF.GRAVEL ? 1.5 : 0.10, sp = Math.abs(car.vf), jit = rough * clamp(sp / 45, 0, 1); buzz = lerp(buzz, jit, 0.3); const j = (a, b) => (Math.sin(time * a) + Math.sin(time * b)) * 0.5 * buzz;
  v.body.rotation.x = clamp(-car.ax * 0.00042, -0.012, 0.014) + j(71, 97) * 0.003; v.body.rotation.z = clamp(car.ay * 0.00038, -0.016, 0.016) + j(63, 89) * 0.004; v.body.position.y = j(83, 113) * 0.008 - clamp(sp / 95, 0, 1) * 0.012;
  const st = car.steer * lerp(0.34, 0.10, smooth(8, 70, sp)); v.steerG.forEach(q => q.rotation.y = st); v.sw.rotation.z = -clamp(car.steer * lerp(1.9, 0.95, smooth(8, 70, sp)), -1.9, 1.9) * -1 * -1; for (let k = 0; k < 4; k++) { spin[k] += car.vf / HUBS[k][1] * dt; v.wheels[k].rotation.x = spin[k]; }
  const bl = smooth(9, 26, sp); v.M.blur.opacity = bl * 0.52; const sm = sp > 17 ? v.M.sideB : v.M.sideA; if (v.M.side.map !== sm) v.M.side.map = sm; v.heat = clamp(v.heat + (car.brk * sp * 0.05 - 0.55 * v.heat) * dt, 0, 1); v.M.disc.emissiveIntensity = v.heat * v.heat * 5;
  v.flap = lerp(v.flap, car.aero ? 1 : 0, Math.min(1, dt * 7)); v.flapR.rotation.x = v.flap * 0.62; v.flapF.rotation.x = -v.flap * -0.22; v.M.rain.emissiveIntensity = TOD.night || car.brk > 0.3 ? 2.2 * (0.6 + 0.4 * Math.sin(time * 26)) : 0.5; poseArms(v);
}
function cameras(dt) {
  const v = car3d; let fov = 58; v.g.updateMatrixWorld(true); const cock = camMode === 1 && state === 'drive' && !input.back; v.hel.visible = !cock; v.halo.forEach(h => h.visible = !cock || haloOn); v.mir.forEach(o => o.m.position.set(cock ? -o.e * 0.085 : 0, cock ? 0.012 : 0, cock ? 0.16 : 0).add(o.p)); v.pod[0].visible = !(state === 'drive' && camMode === 2); v.glass.forEach(o => o.visible = Q.mirror === 1); v.M.visor.visible = true;
  const at3 = (x, y, z) => _a.set(x, y, z).applyMatrix4(v.g.matrixWorld), sp = clamp(Math.abs(car.vf) / 92, 0, 1); camera.up.set(0, 1, 0); let near = 0.25;
  if (state !== 'drive') { showOrbit += dt * 0.14; const wide = innerWidth > innerHeight * 1.15, R = wide ? 6.6 : 8.6, a = car.yaw + 0.75 + showOrbit; camera.position.set(car.x + Math.sin(a) * R, car.y + 1.25 + 0.35 * Math.sin(showOrbit * 0.7), car.z + Math.cos(a) * R); _b.set(car.x, car.y + 0.55, car.z); camera.lookAt(_b); fov = 40; if (wide) camera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.13, innerHeight * 0.02, innerWidth, innerHeight); else camera.setViewOffset(innerWidth, innerHeight, 0, -innerHeight * 0.10, innerWidth, innerHeight); }
  else { if (camera.view && camera.view.enabled) camera.clearViewOffset();
    if (input.back) { at3(0, 1.35, 4.6); camera.position.copy(_a); at3(0, 0.75, -10); camera.lookAt(_a); fov = 62; }
    else if (camMode === 0) { const pull = sp * 0.55 + clamp(car.ax * 0.012, -0.35, 0.2); at3(0, 1.62 - sp * 0.10, -5.05 - pull); camera.position.copy(_a); camera.position.x += Math.sin(time * 61) * buzz * 0.008; camera.position.y += Math.sin(time * 74) * buzz * 0.012; at3(car.steer * 0.35 * sp, 0.92, 7); camera.lookAt(_a); fov = 56 + sp * 13; }
    else if (camMode === 1) { const e = v.body; e.updateMatrixWorld(true); _a.set(0, 0.752 + clamp(car.ax * 0.00012, -0.004, 0.003), -0.115).applyMatrix4(e.matrixWorld); camera.position.copy(_a); camera.up.setFromMatrixColumn(e.matrixWorld, 1); const look = car.steer * 0.9 * (1 - sp * 0.4); _b.set(look, 0.752 - 1.06, 7.5).applyMatrix4(e.matrixWorld); camera.lookAt(_b); fov = (innerWidth > innerHeight ? 68 : 84) + sp * 4; near = 0.05; }
    else { at3(0, 1.06, -0.62); camera.position.copy(_a); at3(0, 0.62, 8); camera.lookAt(_a); fov = 60 + sp * 8; near = 0.08; } }
  if (Math.abs(camera.fov - fov) > 0.01 || camera.near !== near) { camera.fov = fov; camera.near = near; camera.updateProjectionMatrix(); }
  Post.speed = state === 'drive' ? smooth(0.45, 1, sp) * (camMode === 1 ? 0.0 : 1) : 0; _a.set(0, 0, -Q.sr * 0.72).applyQuaternion(camera.quaternion); _a.y = 0; placeSun(_b.copy(camera.position).add(_a));
}
const mirCam = new THREE.PerspectiveCamera(17, 2.5, 0.3, 900); let mirK = 0;
function mirrors() {
  if (!Q.mirror || !car3d || state !== 'drive' || camMode !== 1 || input.back) return; const k = mirK ^= 1, e = k ? -1 : 1, m = car3d.g.matrixWorld; _a.set(e * 0.72, 0.72, 0.1).applyMatrix4(m); mirCam.position.copy(_a); _b.set(e * 2.6, 0.62, -20).applyMatrix4(m); mirCam.lookAt(_b); mirCam.updateMatrixWorld(); const s = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; const t = renderer.toneMapping; renderer.setRenderTarget(mirrorRT[k]); renderer.clear(); renderer.render(scene, mirCam); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = s;
}
function nextCam() { camMode = (camMode + 1) % 3; Store.set('cam', camMode); document.body.dataset.cam = camMode; say(['Chase camera', 'Cockpit', 'Onboard camera'][camMode], 1); }

// ---------- sound: a six-cylinder hybrid built from oscillators ----------
let au = null;
function startAudio() {
  if (au) { if (au.c.state === 'suspended') au.c.resume(); return; } try {
    const c = new (window.AudioContext || window.webkitAudioContext)(), out = c.createGain(); out.gain.value = muted ? 0 : 0.55; const comp = c.createDynamicsCompressor(); out.connect(comp); comp.connect(c.destination); const eng = c.createGain(); eng.gain.value = 0; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.1; const sh = c.createWaveShaper(), cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 2.6 + 0.25 * x * x); } sh.curve = cv; sh.connect(lp); lp.connect(eng); eng.connect(out);
    const O = [['sawtooth', 0.5, 0.34], ['sawtooth', 1, 0.26], ['square', 0.25, 0.10], ['sawtooth', 1.505, 0.12], ['triangle', 2.01, 0.14]].map(q => { const o = c.createOscillator(), g = c.createGain(); o.type = q[0]; g.gain.value = q[2]; o.connect(g); g.connect(sh); o.start(); return { o, k: q[1] }; }); const wh = c.createOscillator(), wg = c.createGain(); wh.type = 'sine'; wg.gain.value = 0; wh.connect(wg); wg.connect(out); wh.start();
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const noise = (t, f, q) => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; const b = c.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b); b.connect(g); g.connect(out); s.start(); return { b, g }; }; au = { c, out, eng, lp, O, wh, wg, wind: noise('bandpass', 700, 0.5), sq: noise('bandpass', 1150, 7), rum: noise('lowpass', 130, 1), nb, gear: 1, cut: 0 };
  } catch (e) { au = null; }
}
function sound(dt) {
  if (!au) return; const t = au.c.currentTime, on = state === 'drive' && !document.hidden, sp = Math.abs(car.vf), G = gearOf(sp), set = (p, v, k) => p.setTargetAtTime(v, t, k || 0.03); if (G.g !== au.gear) { au.cut = 0.05; au.gear = G.g; } au.cut -= dt; const rpm = 4600 + G.r * 7400, f = rpm / 60 * 3 * 0.5; au.O.forEach(o => set(o.o.frequency, f * o.k * 2, 0.018)); const cp = camMode === 1 ? 1.12 : 1; set(au.lp.frequency, (650 + car.gas * 3600 + G.r * 1700) * cp); set(au.eng.gain, on ? (au.cut > 0 ? 0.05 : 0.10 + car.gas * 0.17) : 0, 0.02); set(au.wh.frequency, 1500 + rpm * 0.42); set(au.wg.gain, on ? 0.006 + car.gas * 0.007 : 0); set(au.wind.g.gain, on ? Math.pow(sp / 95, 2) * 0.20 : 0); set(au.wind.b.frequency, 450 + sp * 9); set(au.sq.g.gain, on && car.surf <= 1 ? smooth(0.35, 1, car.slip) * 0.10 + (car.brk > 0.9 && sp > 12 && sp < 40 ? 0.02 : 0) : 0, 0.06); set(au.rum.g.gain, on ? (car.surf === SURF.KERB ? 0.75 : car.surf === 2 || car.surf === 3 ? 0.55 : 0.05) * clamp(sp / 40, 0, 1) : 0, 0.02); set(au.rum.b.frequency, car.surf === SURF.KERB ? 90 + sp * 2 : 160);
}
function thud(v) { if (!au || muted) return; const s = au.c.createBufferSource(), b = au.c.createBiquadFilter(), g = au.c.createGain(); s.buffer = au.nb; b.type = 'lowpass'; b.frequency.value = 320 + v * 500; g.gain.setValueAtTime(0.9 * v + 0.1, au.c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, au.c.currentTime + 0.32); s.connect(b); b.connect(g); g.connect(au.out); s.start(0, Math.random()); s.stop(au.c.currentTime + 0.35); }
function toggleMute() { muted = !muted; Store.set('muted', muted); if (au) au.out.gain.value = muted ? 0 : 0.55; $('mute').textContent = muted ? 'Sound off' : 'Sound on'; }

// ---------- menu ----------
let canResume = false;
function outline(t) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < t.p.length; i += 2) { a = Math.min(a, t.p[i]); b = Math.max(b, t.p[i]); c = Math.min(c, t.p[i + 1]); d = Math.max(d, t.p[i + 1]); } const s = 88 / Math.max(b - a, d - c), x = 50 - (a + b) / 2 * s, y = 50 - (c + d) / 2 * s; let q = ''; for (let i = 0; i < t.p.length; i += 2) q += (i ? 'L' : 'M') + (t.p[i] * s + x).toFixed(1) + ' ' + (t.p[i + 1] * s + y).toFixed(1); return `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${q}Z"/><circle cx="${(t.p[0] * s + x).toFixed(1)}" cy="${(t.p[1] * s + y).toFixed(1)}" r="4"/></svg>`; }
function buildMenu() {
  $('list').innerHTML = TRACKS.map((t, i) => `<button class="tk" data-i="${i}">${outline(t)}<span><b>${t.city}</b><small id="tb${i}"></small></span></button>`).join(''); $('list').addEventListener('click', e => { const b = e.target.closest('.tk'); if (b) pickTrack(+b.dataset.i); }); $('liv').innerHTML = CARS.map((c, i) => `<button class="lv" data-i="${i}" title="${c.name}" aria-label="${c.name}" style="background:linear-gradient(120deg,${c.c[0]} 0 48%,${c.c[2]} 48% 58%,${c.c[1]} 58%)"></button>`).join(''); $('liv').addEventListener('click', e => { const b = e.target.closest('.lv'); if (b) { if (car3d) setLivery(car3d, +b.dataset.i); renderLiv(); } });
  $('go').onclick = drive; $('resume').onclick = resume; $('mute').onclick = () => { startAudio(); toggleMute(); }; $('mute').textContent = muted ? 'Sound off' : 'Sound on'; $('gfx').value = gfxChoice; $('gfx').onchange = e => { gfxChoice = e.target.value; Store.set('gfx', gfxChoice); setLevel(gfxChoice === 'auto' ? Store.get('autoLevel', firstLevel) : gfxChoice); canResume = false; builtLevel = ''; $('resume').hidden = true; }; $('gh').checked = ghostOn; $('gh').onchange = e => { ghostOn = e.target.checked; Store.set('ghost', ghostOn); };
  $('clear').onclick = () => { const b = $('clear'); if (b.dataset.sure) { Store.del('best_' + TRACKS[menuTrack].r); if (trackId === menuTrack) { best = null; canResume = false; } delete b.dataset.sure; b.textContent = 'Clear this best time'; renderBest(); pickTrack(menuTrack); } else { b.dataset.sure = 1; b.textContent = 'Tap again to clear'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Clear this best time'; }, 2500); } };
  $('leds').innerHTML = '<i></i>'.repeat(15); $('bcam').onclick = nextCam; $('brst').onclick = recover; $('bmenu').onclick = openMenu; bindTouch(); document.body.classList.toggle('touch', isTouch); document.body.dataset.cam = camMode; renderBest();
}
function renderLiv() { document.querySelectorAll('.lv').forEach((b, i) => b.setAttribute('aria-pressed', i === (car3d ? car3d.liv : 0))); $('livn').textContent = CARS[car3d ? car3d.liv : 0].name; }
function renderBest() { TRACKS.forEach((t, i) => { const b = Store.get('best_' + t.r, null), e = $('tb' + i); if (e) { e.textContent = b && b.t ? fmt(b.t) : 'No time yet'; e.className = b && b.t ? 'has' : ''; } }); }
function pickTrack(i, scroll) { menuTrack = i; Store.set('track', i); const t = TRACKS[i], b = Store.get('best_' + t.r, null); document.querySelectorAll('.tk').forEach((e, k) => { e.setAttribute('aria-pressed', k === i); if (k === i && scroll) e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }); $('tname').textContent = t.name; $('tgp').textContent = `Round ${t.r}, ${t.gp}`; $('tlen').textContent = (t.len / 1000).toFixed(3) + ' km'; $('tbest').textContent = b && b.t ? fmt(b.t) : 'Not set'; $('tideal').textContent = b && b.all ? fmt(b.all.reduce((a, c) => a + c, 0)) : 'Not set'; $('resume').hidden = !(canResume && trackId === i); $('go').textContent = canResume && trackId === i ? 'Restart' : 'Drive'; $('clear').hidden = !(b && b.t); }
function openMenu() { state = 'menu'; canResume = true; document.body.dataset.state = 'menu'; showOrbit = 0; pickTrack(menuTrack === trackId ? menuTrack : trackId, true); renderLiv(); }
function resume() { state = 'drive'; document.body.dataset.state = 'drive'; startAudio(); }
let builtLevel = '';
async function load(i) { state = 'loading'; document.body.dataset.state = 'loading'; $('ltrack').textContent = TRACKS[i].name; const p = (f, t) => { $('lbar').style.transform = `scaleX(${f})`; $('ltext').textContent = t; }; if (car3d) car3d.g.visible = false; await buildWorld(i, p); if (!car3d) { car3d = makeCar(); ghost = makeGhost(); } car3d.g.visible = true; builtLevel = levelName; loadBest(); lap = {}; resetLap(); buildMap(); place(-6, W * 0.24, 0); poseCar(0.016); state = 'menu'; cameras(0.016); updateWorld(); renderer.compile(scene, camera); Post.render(); p(1, 'Ready'); }
async function drive() { if (state === 'loading') return; startAudio(); if (trackId !== menuTrack || builtLevel !== levelName) { await load(menuTrack); } state = 'drive'; canResume = true; document.body.dataset.state = 'drive'; loadBest(); restart(); slow = 0; last = performance.now(); }
function setLevel(n) { levelName = n; Q = LEVELS[n]; prScale = 1; setupShadow(); resize(); if (Q.post === false) renderer.setRenderTarget(null); }

// ---------- main loop ----------
let last = 0, acc = 0, slow = 0, fast = 0;
function adapt(ms) {   // automatic graphics: lower the resolution first, then the level for the next track
  if (gfxChoice !== 'auto' || state !== 'drive' || ms > 250) return; if (ms > 23) { slow += ms; fast = 0; } else { slow = Math.max(0, slow - ms * 0.6); fast += ms; }
  if (slow > 2200) { slow = 0; if (prScale > 0.62) { prScale *= 0.84; resize(); } else { const k = LEVEL_NAMES.indexOf(levelName); if (k > 0) { Store.set('autoLevel', LEVEL_NAMES[k - 1]); const o = Q.tree; levelName = LEVEL_NAMES[k - 1]; builtLevel = levelName; Q = LEVELS[levelName]; prScale = 0.85; setupShadow(); resize(); } } }
}
function tick(dt) {
  time += dt; uT.value = time % 1000; readInput();
  if (state === 'drive') { if (autopilot) robot(); const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n; for (let i = 0; i < n; i++) { const p = car.idx; physics(h); timing(p, car.idx, h); } effects(dt); hud(dt); }
  else { car.gas = car.brk = 0; car.steer = Math.sin(time * 0.5) * 0.35; FX.step(dt); }
  if (cheer > 0) cheer -= dt; uHype.value.set(car.x, car.y, car.z, state === 'drive' ? clamp(cheer / 3, 0, 1) : 0.25); if (car3d) { poseCar(dt); ghostPose(); cameras(dt); updateWorld(); } sound(dt);
}
let autopilot = false;
function draw() { renderer.info.reset(); FX.m.uniforms.h.value = renderer.domElement.height * 0.9; mirrors(); Post.render(); }
function loop(now) { requestAnimationFrame(loop); if (window.__stop) return; const ms = now - last; last = now; if (state === 'loading' || !car3d) return; adapt(ms); tick(Math.min(0.05, ms / 1000)); draw(); }
addEventListener('resize', () => { resize(); });
(async function () { try { if (document.fonts && document.fonts.load) await Promise.race([Promise.all([document.fonts.load('italic 900 40px Inter'), document.fonts.load('800 20px Inter')]), new Promise(r => setTimeout(r, 1500))]); } catch (e) {} makeTextures(); buildMenu(); resize(); pickTrack(menuTrack, true); await load(menuTrack); renderLiv(); document.body.dataset.state = 'menu'; pickTrack(menuTrack, true); last = performance.now(); window.__ready = true; requestAnimationFrame(loop); })().catch(e => { console.error(e); $('ltext').textContent = 'This device could not start the 3D graphics. Try another browser, or a computer.'; });
