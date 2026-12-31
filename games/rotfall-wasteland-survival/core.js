'use strict';
// ===== ROTFALL: core (utils, save, model packs, audio, input) =====
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const rint = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const fmt = n => Math.floor(n).toLocaleString('en-US');
const $ = id => document.getElementById(id);
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
function seeded(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }

// ---------- Save ----------
const SAVE_KEY = 'zombiefps_save_v1';
const DEFAULT_SETTINGS = { sens: 1.0, invertY: false, fov: 82, master: 0.8, sfx: 0.9, music: 0.55, gfx: 'auto', showFps: false, dmgNums: true, bob: true, cine: true, reduce: false };
function defaultSave() {
  return {
    v: 1, scrap: 0, totalScrap: 0,
    perm: { vit: 0, fire: 0, hands: 0, kit: 0, belt: 0, scav: 0, plate: 0, fleet: 0 },
    lic: { lmg: false, flamer: false, rocket: false, tesla: false },
    startWeapon: 'pistol', startLic: { smg: false, shotgun: false },
    maps: { town: true, farm: false, bunker: false },
    best: { town: { c: 0, e: 0, s: 0 }, farm: { c: 0, e: 0, s: 0 }, bunker: { c: 0, e: 0, s: 0 } },
    wins: { town: 0, farm: 0, bunker: 0 },
    seen: {},
    stats: { kills: 0, runs: 0, bossKills: 0, heads: 0, waves: 0, shots: 0, time: 0, deaths: 0 },
    settings: { ...DEFAULT_SETTINGS },
    introSeen: false
  };
}
let SAVE = defaultSave();
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const d = JSON.parse(raw), base = defaultSave();
      SAVE = Object.assign(base, d);
      for (const k of ['perm', 'lic', 'startLic', 'maps', 'wins', 'stats', 'seen']) SAVE[k] = Object.assign(base[k] || {}, defaultSave()[k], d[k] || {});
      SAVE.best = defaultSave().best; for (const k in SAVE.best) Object.assign(SAVE.best[k], (d.best || {})[k] || {});
      SAVE.settings = Object.assign({ ...DEFAULT_SETTINGS }, d.settings || {});
    }
  } catch (e) { console.warn('save load failed', e); SAVE = defaultSave(); }
}
function writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) { } }
loadSave();
const S = () => SAVE.settings;

// ---------- graphics level ----------
// 'auto' starts from a guess about the computer and steps down if frames come too slowly (see Perf in ui.js)
let AUTO_Q = (() => {
  const mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
  let gpu = ''; try { const g = document.createElement('canvas').getContext('webgl'); const e = g && g.getExtension('WEBGL_debug_renderer_info'); gpu = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; const x = g && g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) { }
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu) || mem <= 4 || cores <= 2 || /CrOS/.test(navigator.userAgent)) return 'low';
  if (cores <= 4 || mem < 8 || /Mali|Adreno|PowerVR/i.test(gpu) || matchMedia('(pointer:coarse)').matches) return 'medium';
  return 'high';
})();
const Q = () => S().gfx === 'auto' ? AUTO_Q : S().gfx;

// ---------- 3D model packs (models/*.bin) ----------
// layout: uint32 header length, JSON header, raw arrays. Positions are 16-bit, stored one axis at a time.
class Part {
  constructor(o, buf, base) { Object.assign(this, { mat: o.mat, n: o.n, grp: o.grp, i32: o.i32 }); this._o = o; this._b = buf; this._s = base; }
  _a(k) { const r = this._o[k]; return r && this._b.slice(this._s + r[0], this._s + r[0] + r[1]); }
  get nrm() { return this._a('nrm'); } get uv() { return this._a('uv'); } get col() { return this._a('col'); }
  get si() { return this._a('si'); } get sw() { return this._a('sw'); } get idx() { return this._a('idx'); }
  get pos() { const u = new Uint16Array(this._a('pos')), n = this.n, f = new Float32Array(n * 3), { mn, mx } = this._o; for (let a = 0; a < 3; a++) { const s = (mx[a] - mn[a]) / 65535; for (let i = 0; i < n; i++) f[i * 3 + a] = mn[a] + u[a * n + i] * s; } return f.buffer; }
}
const Packs = {
  props: null, weapons: null, zombies: null, size: { props: 248562, weapons: 268957, zombies: 724746 }, got: {}, onprogress: null, failed: false,
  async load(name) {
    const zip = typeof DecompressionStream === 'function';
    const r = await fetch('models/' + name + (zip ? '.bin.gz' : '.bin')); if (!r.ok) throw new Error('could not load ' + name);
    let buf;
    if (r.body && r.body.getReader) {
      const rd = r.body.getReader(), parts = []; let n = 0;
      for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; this.got[name] = n; this.tick(); }
      buf = await new Blob(parts).arrayBuffer();
    } else buf = await r.arrayBuffer();
    const b = new Uint8Array(buf, 0, 2);
    if (b[0] === 0x1f && b[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const hl = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
    for (const k in H) H[k].parts = H[k].parts.map(p => new Part(p, buf, 4 + hl));
    this[name] = H; this.got[name] = this.size[name]; this.tick();
  },
  get k() { let a = 0, b = 0; for (const n in this.size) { b += this.size[n]; a += Math.min(this.size[n], this.got[n] || 0); } return a / b; },
  tick() { if (this.onprogress) this.onprogress(this.k); },
  start() { this.failed = false; this.world = this.props ? Promise.resolve() : this.load('props'); this.all = Promise.all([this.world, this.weapons ? 0 : this.load('weapons'), this.zombies ? 0 : this.load('zombies')]); this.all.catch(() => { this.failed = true; }); return this.all; }
};
Packs.start();

// ---------- Audio ----------
const Audio = (() => {
  let ctx = null, master, sfxG, musG, comp, noiseBuf = null, ready = false;
  let flameNode = null, musicState = { on: false, intensity: 0, boss: false, nextBeat: 0, step: 0, drone: null };
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
    master = ctx.createGain(); sfxG = ctx.createGain(); musG = ctx.createGain();
    sfxG.connect(master); musG.connect(master); master.connect(comp); comp.connect(ctx.destination);
    const len = ctx.sampleRate * 2; noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    ready = true; applyVolumes();
  }
  function applyVolumes() { if (!ready) return; master.gain.value = S().master; sfxG.gain.value = S().sfx; musG.gain.value = S().music * 0.6; }
  const now = () => ctx.currentTime;
  function env(g, t, a, peak, dcy, sus = 0.0001) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(Math.max(sus, 0.0001), t + a + dcy); }
  function noise(t, dur, { type = 'lowpass', f = 2000, f2 = null, q = 0.7, vol = 0.5, a = 0.002, out = sfxG, pan = 0 } = {}) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur); fl.Q.value = q;
    const g = ctx.createGain(); env(g, t, a, vol, dur);
    let node = g; if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); node = p; }
    s.connect(fl); fl.connect(g); node.connect(out);
    s.start(t, Math.random()); s.stop(t + dur + a + 0.05);
  }
  function tone(t, dur, { type = 'sine', f = 440, f2 = null, vol = 0.3, a = 0.005, out = sfxG, pan = 0, detune = 0 } = {}) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(f2, 1), t + dur); o.detune.value = detune;
    const g = ctx.createGain(); env(g, t, a, vol, dur);
    let node = g; if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); node = p; }
    o.connect(g); node.connect(out); o.start(t); o.stop(t + dur + a + 0.05);
  }
  // spatial helper: returns {vol, pan} from world pos
  let listener = { x: 0, z: 0, yaw: 0 };
  function setListener(x, z, yaw) { listener.x = x; listener.z = z; listener.yaw = yaw; }
  function spatial(x, z, maxD = 40) {
    const dx = x - listener.x, dz = z - listener.z, d = Math.hypot(dx, dz);
    const vol = clamp(1 - d / maxD, 0, 1) ** 1.6;
    const ang = Math.atan2(dx, -dz) + listener.yaw; // relative
    return { vol, pan: Math.sin(ang) * 0.8 * clamp(d / 3, 0, 1) };
  }
  const SH = {
    pistol() { const t = now(); noise(t, 0.16, { f: 3800, f2: 600, vol: 0.7 }); tone(t, 0.09, { type: 'square', f: 180, f2: 60, vol: 0.35 }); },
    revolver() { const t = now(); noise(t, 0.32, { f: 3000, f2: 300, vol: 0.95 }); tone(t, 0.18, { type: 'sawtooth', f: 120, f2: 40, vol: 0.5 }); noise(t + 0.05, 0.5, { f: 900, f2: 200, vol: 0.18, type: 'bandpass' }); },
    smg() { const t = now(); noise(t, 0.08, { f: 4500, f2: 900, vol: 0.5 }); tone(t, 0.05, { type: 'square', f: 220, f2: 90, vol: 0.22 }); },
    shotgun() { const t = now(); noise(t, 0.4, { f: 2600, f2: 250, vol: 1.0 }); tone(t, 0.22, { type: 'sawtooth', f: 90, f2: 35, vol: 0.6 }); noise(t + 0.03, 0.6, { f: 700, f2: 150, vol: 0.2, type: 'bandpass' }); },
    rifle() { const t = now(); noise(t, 0.14, { f: 5200, f2: 700, vol: 0.65 }); tone(t, 0.08, { type: 'square', f: 160, f2: 55, vol: 0.32 }); },
    sniper() { const t = now(); noise(t, 0.55, { f: 6000, f2: 200, vol: 1.0 }); tone(t, 0.3, { type: 'sawtooth', f: 100, f2: 30, vol: 0.6 }); noise(t + 0.12, 1.2, { f: 600, f2: 120, vol: 0.18, type: 'bandpass' }); },
    lmg() { const t = now(); noise(t, 0.12, { f: 3800, f2: 500, vol: 0.7 }); tone(t, 0.09, { type: 'square', f: 130, f2: 45, vol: 0.38 }); },
    rocket() { const t = now(); noise(t, 0.7, { f: 1600, f2: 200, vol: 0.8, a: 0.01 }); tone(t, 0.5, { type: 'sawtooth', f: 70, f2: 30, vol: 0.4 }); },
    tesla() { const t = now(); tone(t, 0.35, { type: 'sawtooth', f: 900, f2: 120, vol: 0.3 }); tone(t, 0.3, { type: 'square', f: 1400, f2: 200, vol: 0.12, detune: 30 }); noise(t, 0.3, { type: 'highpass', f: 3000, vol: 0.4 }); },
    flamer() { }
  };
  return {
    init, applyVolumes, setListener, get ready() { return ready; },
    shot(kind) { if (!ready) return; (SH[kind] || SH.pistol)(); },
    turret(x, z) { if (!ready) return; const sp = spatial(x, z, 32); if (sp.vol < 0.04) return; noise(now(), 0.06, { f: 3600, f2: 900, vol: 0.22 * sp.vol, pan: sp.pan }); },
    puff(x, z) { if (!ready) return; const sp = spatial(x, z, 26); if (sp.vol < 0.04) return; noise(now(), 0.4, { f: 900, f2: 300, vol: 0.3 * sp.vol, pan: sp.pan, a: 0.05 }); },
    dry() { if (!ready) return; const t = now(); tone(t, 0.03, { type: 'square', f: 1800, vol: 0.12 }); },
    reload(stage) { if (!ready) return; const t = now(); if (stage === 0) { noise(t, 0.06, { type: 'bandpass', f: 1500, q: 3, vol: 0.4 }); tone(t, 0.04, { type: 'square', f: 600, vol: 0.08 }); } else { noise(t, 0.05, { type: 'bandpass', f: 2600, q: 4, vol: 0.45 }); tone(t + 0.04, 0.05, { type: 'square', f: 900, vol: 0.1 }); } },
    shell() { if (!ready) return; const t = now(); noise(t, 0.08, { type: 'bandpass', f: 1200, q: 2, vol: 0.35 }); tone(t + 0.05, 0.12, { type: 'square', f: 300, f2: 120, vol: 0.1 }); },
    swap() { if (!ready) return; const t = now(); noise(t, 0.1, { type: 'bandpass', f: 900, q: 2, vol: 0.25 }); },
    hit(head) { if (!ready) return; const t = now(); tone(t, 0.05, { type: 'square', f: head ? 1900 : 1300, vol: head ? 0.13 : 0.08 }); },
    flesh(x, z) { if (!ready) return; const sp = spatial(x, z, 30); if (sp.vol < 0.02) return; noise(now(), 0.12, { f: 700, f2: 200, vol: 0.4 * sp.vol, pan: sp.pan }); },
    kill() { if (!ready) return; const t = now(); tone(t, 0.08, { type: 'triangle', f: 520, f2: 260, vol: 0.12 }); },
    melee() { if (!ready) return; const t = now(); noise(t, 0.18, { type: 'bandpass', f: 1200, f2: 3000, q: 1.5, vol: 0.35 }); },
    meleeHit() { if (!ready) return; const t = now(); noise(t, 0.15, { f: 800, f2: 200, vol: 0.8 }); tone(t, 0.1, { type: 'square', f: 140, f2: 60, vol: 0.3 }); },
    groan(x, z, pitch = 1, big = false) {
      if (!ready) return; const sp = spatial(x, z, big ? 60 : 28); if (sp.vol < 0.03) return; const t = now(); const dur = rand(0.5, 1.1) * (big ? 1.6 : 1);
      const o = ctx.createOscillator(); o.type = 'sawtooth'; const f0 = rand(70, 120) * pitch * (big ? 0.5 : 1);
      o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * rand(0.7, 1.3), t + dur);
      const lfo = ctx.createOscillator(); lfo.frequency.value = rand(5, 11); const lg = ctx.createGain(); lg.gain.value = f0 * 0.08; lfo.connect(lg); lg.connect(o.frequency);
      const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.setValueAtTime(rand(400, 700), t); f1.frequency.linearRampToValueAtTime(rand(250, 500), t + dur); f1.Q.value = 4;
      const g = ctx.createGain(); env(g, t, 0.08, 0.5 * sp.vol * (big ? 1.4 : 1), dur);
      let node = g; if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = sp.pan; g.connect(p); node = p; }
      o.connect(f1); f1.connect(g); node.connect(sfxG); o.start(t); lfo.start(t); o.stop(t + dur + 0.2); lfo.stop(t + dur + 0.2);
      noise(t, dur * 0.8, { type: 'bandpass', f: 900, q: 2, vol: 0.08 * sp.vol, pan: sp.pan });
    },
    screech(x, z) { if (!ready) return; const sp = spatial(x, z, 40); if (sp.vol < 0.03) return; const t = now(); tone(t, 0.5, { type: 'sawtooth', f: 600, f2: 280, vol: 0.18 * sp.vol, pan: sp.pan }); noise(t, 0.45, { type: 'bandpass', f: 2200, f2: 900, q: 3, vol: 0.25 * sp.vol, pan: sp.pan }); },
    zAttack(x, z) { if (!ready) return; const sp = spatial(x, z, 20); const t = now(); noise(t, 0.2, { type: 'bandpass', f: 600, q: 1.5, vol: 0.5 * sp.vol, pan: sp.pan }); tone(t, 0.25, { type: 'sawtooth', f: 160, f2: 90, vol: 0.2 * sp.vol, pan: sp.pan }); },
    hurt() { if (!ready) return; const t = now(); noise(t, 0.25, { f: 1200, f2: 200, vol: 0.6 }); tone(t, 0.2, { type: 'sine', f: 120, f2: 50, vol: 0.5 }); },
    spit(x, z) { if (!ready) return; const sp = spatial(x, z, 35); const t = now(); noise(t, 0.3, { type: 'bandpass', f: 1800, f2: 500, q: 2, vol: 0.4 * sp.vol, pan: sp.pan }); tone(t, 0.2, { type: 'sine', f: 300, f2: 120, vol: 0.2 * sp.vol, pan: sp.pan }); },
    splat(x, z) { if (!ready) return; const sp = spatial(x, z, 30); const t = now(); noise(t, 0.25, { f: 900, f2: 150, vol: 0.5 * sp.vol, pan: sp.pan }); },
    boom(x, z, big = 1) { if (!ready) return; const sp = spatial(x, z, 90); const v = Math.max(sp.vol, 0.15) * big; const t = now(); noise(t, 1.4, { f: 1800, f2: 60, vol: 1.1 * v, a: 0.004, pan: sp.pan }); tone(t, 0.8, { type: 'sine', f: 70, f2: 25, vol: 0.9 * v }); noise(t + 0.1, 1.8, { type: 'bandpass', f: 300, f2: 80, vol: 0.3 * v }); },
    step(run) { if (!ready) return; const t = now(); noise(t, 0.07, { type: 'bandpass', f: rand(300, 500), q: 1.5, vol: run ? 0.16 : 0.1 }); },
    land() { if (!ready) return; const t = now(); noise(t, 0.12, { f: 600, f2: 100, vol: 0.3 }); },
    pickup() { if (!ready) return; const t = now(); [660, 880, 1320].forEach((f, i) => tone(t + i * 0.07, 0.18, { type: 'triangle', f, vol: 0.2 })); },
    buy() { if (!ready) return; const t = now(); tone(t, 0.08, { type: 'square', f: 1200, vol: 0.12 }); tone(t + 0.08, 0.25, { type: 'square', f: 1800, vol: 0.12 }); noise(t, 0.12, { type: 'highpass', f: 5000, vol: 0.15 }); },
    deny() { if (!ready) return; const t = now(); tone(t, 0.18, { type: 'square', f: 140, vol: 0.18 }); },
    ui() { if (!ready) return; const t = now(); tone(t, 0.05, { type: 'triangle', f: 700, vol: 0.12 }); },
    waveStart(boss) {
      if (!ready) return; const t = now();
      const f = boss ? 55 : 82; tone(t, 2.6, { type: 'sawtooth', f, vol: 0.35, a: 0.3 }); tone(t, 2.6, { type: 'sawtooth', f: f * 1.5, vol: 0.18, a: 0.3, detune: 8 }); tone(t, 2.6, { type: 'sine', f: f / 2, vol: 0.4, a: 0.3 });
      noise(t, 2.4, { type: 'bandpass', f: 300, f2: 120, q: 2, vol: 0.15, a: 0.3 });
    },
    waveClear() { if (!ready) return; const t = now(); [392, 523, 659, 784].forEach((f, i) => tone(t + i * 0.12, 0.6, { type: 'triangle', f, vol: 0.18 })); },
    roar(x, z) { if (!ready) return; const t = now(); const sp = spatial(x, z, 120); const v = Math.max(0.4, sp.vol); for (let i = 0; i < 3; i++) tone(t, 2.0, { type: 'sawtooth', f: 45 + i * 13, f2: 30 + i * 9, vol: 0.4 * v, a: 0.1, pan: sp.pan }); noise(t, 2.0, { type: 'bandpass', f: 400, f2: 150, q: 1.2, vol: 0.6 * v, a: 0.15, pan: sp.pan }); },
    slam(x, z) { if (!ready) return; const sp = spatial(x, z, 80); const t = now(); tone(t, 0.9, { type: 'sine', f: 60, f2: 22, vol: 1.0 * Math.max(sp.vol, 0.3) }); noise(t, 0.9, { f: 500, f2: 60, vol: 0.8 * Math.max(sp.vol, 0.3) }); },
    zap(x, z) { if (!ready) return; const t = now(); noise(t, 0.15, { type: 'highpass', f: 4000, vol: 0.25 }); tone(t, 0.12, { type: 'square', f: rand(800, 1600), f2: 200, vol: 0.08 }); },
    heartbeat() { if (!ready) return; const t = now(); tone(t, 0.12, { type: 'sine', f: 60, f2: 40, vol: 0.5 }); tone(t + 0.2, 0.12, { type: 'sine', f: 55, f2: 38, vol: 0.4 }); },
    flame(on) {
      if (!ready) return;
      if (on && !flameNode) {
        const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1100; const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, now()); g.gain.exponentialRampToValueAtTime(0.45, now() + 0.08);
        const f2 = ctx.createBiquadFilter(); f2.type = 'peaking'; f2.frequency.value = 250; f2.gain.value = 10;
        s.connect(f); f.connect(f2); f2.connect(g); g.connect(sfxG); s.start(); flameNode = { s, g };
      } else if (!on && flameNode) { const n = flameNode; flameNode = null; n.g.gain.setTargetAtTime(0.0001, now(), 0.05); n.s.stop(now() + 0.3); }
    },
    // ---- music: procedural dread drone + pulse ----
    music(on, intensity = 0, boss = false) {
      if (!ready) return; musicState.intensity = intensity; musicState.boss = boss;
      if (on && !musicState.on) {
        musicState.on = true; musicState.nextBeat = now() + 0.1;
        const d1 = ctx.createOscillator(), d2 = ctx.createOscillator(), dg = ctx.createGain(), df = ctx.createBiquadFilter();
        d1.type = 'sawtooth'; d2.type = 'sawtooth'; d1.frequency.value = 41.2; d2.frequency.value = 41.6; df.type = 'lowpass'; df.frequency.value = 220; dg.gain.value = 0.0001; dg.gain.setTargetAtTime(0.16, now(), 1.5);
        const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 120; lfo.connect(lg); lg.connect(df.frequency);
        d1.connect(df); d2.connect(df); df.connect(dg); dg.connect(musG); d1.start(); d2.start(); lfo.start();
        musicState.drone = { d1, d2, dg, lfo };
      } else if (!on && musicState.on) {
        musicState.on = false; const d = musicState.drone; if (d) { d.dg.gain.setTargetAtTime(0.0001, now(), 0.6); setTimeout(() => { try { d.d1.stop(); d.d2.stop(); d.lfo.stop(); } catch (e) { } }, 3000); } musicState.drone = null;
      }
    },
    tickMusic() {
      if (!ready || !musicState.on) return;
      const I = musicState.intensity, boss = musicState.boss;
      const bpm = boss ? 132 : 88 + I * 34, spb = 60 / bpm / 2;
      while (musicState.nextBeat < now() + 0.15) {
        const t = musicState.nextBeat, st = musicState.step++ % 16;
        const root = boss ? 36.7 : 41.2;
        if (st % 4 === 0) { tone(t, 0.35, { type: 'sine', f: root * 2, f2: root, vol: 0.32 + I * 0.15, out: musG }); }
        if (I > 0.25 && st % 4 === 2) noise(t, 0.05, { type: 'highpass', f: 7000, vol: 0.05 + I * 0.05, out: musG });
        if (I > 0.5 && (st === 6 || st === 14)) noise(t, 0.15, { type: 'bandpass', f: 1800, q: 1, vol: 0.12, out: musG });
        const seq = boss ? [0, 0, 3, 0, 6, 0, 3, 1, 0, 0, 3, 0, 7, 6, 3, 1] : [0, -1, 0, -1, 3, -1, 0, -1, 5, -1, 3, -1, 1, -1, 0, -1];
        const n = seq[st];
        if (n >= 0 && (I > 0.12 || boss)) tone(t, spb * 1.8, { type: boss ? 'sawtooth' : 'triangle', f: root * 4 * Math.pow(2, n / 12), vol: (boss ? 0.07 : 0.05) + I * 0.03, out: musG, a: 0.01 });
        musicState.nextBeat += spb;
      }
    }
  };
})();

// ---------- Input ----------
const Input = {
  keys: new Set(), pressed: new Set(), mx: 0, my: 0, lmb: false, rmb: false, lmbPressed: false, rmbPressed: false, wheel: 0, locked: false,
  down(k) { return this.keys.has(k); },
  hit(k) { return this.pressed.has(k); },
  endFrame() { this.pressed.clear(); this.mx = 0; this.my = 0; this.wheel = 0; this.lmbPressed = false; this.rmbPressed = false; }
};
addEventListener('keydown', e => {
  const k = e.code;
  if (!Input.keys.has(k)) Input.pressed.add(k);
  Input.keys.add(k);
  if (Input.locked && ['Space', 'Tab', 'KeyF', 'Quote', 'Slash', 'Backspace'].includes(k)) e.preventDefault();
  if (k === 'ControlLeft' && Input.locked) e.preventDefault();
});
addEventListener('keyup', e => Input.keys.delete(e.code));
addEventListener('blur', () => { Input.keys.clear(); Input.lmb = Input.rmb = false; });
addEventListener('mousemove', e => { if (Input.locked) { Input.mx += e.movementX || 0; Input.my += e.movementY || 0; } });
addEventListener('mousedown', e => { if (!Input.locked) return; if (e.button === 0) { Input.lmb = true; Input.lmbPressed = true; } if (e.button === 2) { Input.rmb = true; Input.rmbPressed = true; } });
addEventListener('mouseup', e => { if (e.button === 0) Input.lmb = false; if (e.button === 2) Input.rmb = false; });
addEventListener('wheel', e => { if (Input.locked) Input.wheel += Math.sign(e.deltaY); }, { passive: true });
addEventListener('contextmenu', e => e.preventDefault());
