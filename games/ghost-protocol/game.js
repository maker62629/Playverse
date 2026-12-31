'use strict';
/* ============================================================
   GHOST PROTOCOL — core utilities, save, input, audio
   ============================================================ */
const TAU = Math.PI * 2;
const T = 32; // tile size in world units
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const easeOut = t => 1 - Math.pow(1 - t, 3);
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let R = Math.random;
const rnd = (a, b) => a + R() * (b - a);
const rndi = (a, b) => Math.floor(a + R() * (b - a + 1));
const pick = arr => arr[Math.floor(R() * arr.length)];
function shuffle(a, r = R) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function fmtCash(n) {
  n = Math.round(n);
  const neg = n < 0; n = Math.abs(n);
  let s;
  if (n >= 1e6) s = (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M';
  else if (n >= 1e4) s = (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  else s = n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (neg ? '-$' : '$') + s;
}
function fmtTime(s) { s = Math.max(0, s); const m = Math.floor(s / 60), r = Math.floor(s % 60); return m + ':' + (r < 10 ? '0' : '') + r; }
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------------- SAVE ---------------- */
const SAVE_KEY = 'ghostprotocol_save_v1';
function defaultSave() {
  return {
    v: 1, cash: 0,
    levels: {},           // id -> {done, stars, grade, bestTime, bestLoot}
    owned: { decoy: 1, emp: 1 },      // gadget -> level (1..3)
    upgrades: { lockpick: 0, shoes: 0, hack: 0, slot3: 0, takedown: 0 },
    loadout: ['decoy', 'emp', null],
    suits: { shadow: 1 }, suit: 'shadow',
    hints: {}, seenControls: false,
    contracts: { best: 0, streak: 0, cleared: 0, seed: 0 },
    stats: { jobs: 0, ghosts: 0, takedowns: 0, earned: 0, spotted: 0, busted: 0, playTime: 0 },
    settings: { master: 0.8, music: 0.55, sfx: 0.85, mute: false, reduce: false, fps: false, touch: 'auto', quality: 'auto' }
  };
}
let save = defaultSave();
function mergeDeep(base, over) {
  if (!over || typeof over !== 'object') return base;
  for (const k in over) {
    if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k]) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) mergeDeep(base[k], over[k]);
    else if (over[k] !== undefined) base[k] = over[k];
  }
  return base;
}
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) save = mergeDeep(defaultSave(), JSON.parse(raw));
  } catch (e) { save = defaultSave(); }
  if (!Array.isArray(save.loadout)) save.loadout = ['decoy', 'emp', null];
  while (save.loadout.length < 3) save.loadout.push(null);
}
let saveDirty = false;
function writeSave() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); saveDirty = false; } catch (e) { /* storage blocked */ }
}
function resetSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { } save = defaultSave(); writeSave(); }
setInterval(() => { if (saveDirty) writeSave(); }, 5000);

/* ---------------- INPUT ---------------- */
const Input = {
  keys: new Set(), pressed: new Set(),
  mouse: { x: 0, y: 0, down: false, used: false, moved: 0 },
  touchMove: { x: 0, y: 0, active: false, run: false },
  touchBtns: { interact: false },
  touchPressed: new Set(),
  lastDevice: 'kb',
  down(...codes) { for (const c of codes) if (this.keys.has(c)) return true; return false; },
  hit(...codes) { for (const c of codes) if (this.pressed.has(c) || this.touchPressed.has(c)) return true; return false; },
  endFrame() { this.pressed.clear(); this.touchPressed.clear(); },
  moveVec() {
    let x = 0, y = 0;
    if (this.down('KeyA', 'ArrowLeft')) x -= 1;
    if (this.down('KeyD', 'ArrowRight')) x += 1;
    if (this.down('KeyW', 'ArrowUp')) y -= 1;
    if (this.down('KeyS', 'ArrowDown')) y += 1;
    let run = this.down('ShiftLeft', 'ShiftRight');
    if (x || y) { const l = Math.hypot(x, y); return { x: x / l, y: y / l, run, mag: 1 }; }
    if (this.touchMove.active) {
      const m = Math.hypot(this.touchMove.x, this.touchMove.y);
      if (m > 0.12) return { x: this.touchMove.x / m, y: this.touchMove.y / m, run: this.touchMove.run, mag: Math.min(1, m) };
    }
    return { x: 0, y: 0, run: false, mag: 0 };
  }
};
const GAME_KEYS = new Set(['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight']);
window.addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'INPUT' && e.target.type !== 'range')) return;
  if (GAME_KEYS.has(e.code) || (e.code.startsWith('Key') && !e.metaKey && !(e.ctrlKey && (e.code === 'KeyR' || e.code === 'KeyW')))) {
    if (!(e.target && e.target.tagName === 'INPUT')) e.preventDefault();
  }
  if (!e.repeat) Input.pressed.add(e.code);
  Input.keys.add(e.code);
  if (Input.lastDevice !== 'kb') { Input.lastDevice = 'kb'; if (typeof setTouchMode === 'function' && save.settings.touch === 'auto') setTouchMode(false); }
  Audio.unlock();
}, { passive: false });
window.addEventListener('keyup', e => { Input.keys.delete(e.code); });
window.addEventListener('blur', () => { Input.keys.clear(); Input.touchMove.active = false; if (typeof onFocusLost === 'function') onFocusLost(); });
window.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('dblclick', e => e.preventDefault());
document.addEventListener('touchmove', e => { if (!(e.target.closest && e.target.closest('.screen'))) e.preventDefault(); }, { passive: false });

/* ---------------- AUDIO ---------------- */
const Audio = {
  ctx: null, master: null, music: null, sfx: null, noiseBuf: null, ok: false,
  musicState: { intensity: 0, target: 0, step: 0, nextT: 0, timer: null, mode: 'menu', bar: 0 },
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const c = this.ctx;
      this.comp = c.createDynamicsCompressor();
      this.comp.threshold.value = -16; this.comp.ratio.value = 4;
      this.master = c.createGain(); this.music = c.createGain(); this.sfx = c.createGain();
      this.music.connect(this.master); this.sfx.connect(this.master);
      this.master.connect(this.comp); this.comp.connect(c.destination);
      // noise buffer
      const len = c.sampleRate * 1.5; const b = c.createBuffer(1, len, c.sampleRate); const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = b;
      // music bus filter for "muffled" calm feel
      this.musicFilter = c.createBiquadFilter(); this.musicFilter.type = 'lowpass'; this.musicFilter.frequency.value = 1800;
      this.musicFilter.connect(this.music);
      this.ok = true;
      this.applyVolumes();
      this.startMusic();
    } catch (e) { this.ok = false; }
  },
  applyVolumes() {
    if (!this.ok) return;
    const s = save.settings, t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.mute ? 0 : s.master, t, 0.03);
    this.music.gain.setTargetAtTime(s.music * 0.5, t, 0.05);
    this.sfx.gain.setTargetAtTime(s.sfx, t, 0.03);
  },
  env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); },
  tone(f, dur, { type = 'sine', vol = 0.3, slide = 0, delay = 0, attack = 0.005, dest = null, detune = 0, filter = 0 } = {}) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    this.env(g, t, attack, vol, dur);
    let node = o;
    if (filter) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = filter; o.connect(fl); node = fl; }
    node.connect(g); g.connect(dest || this.sfx);
    o.start(t); o.stop(t + attack + dur + 0.05);
  },
  noise(dur, { vol = 0.3, freq = 1200, q = 1, type = 'bandpass', delay = 0, attack = 0.003, slide = 0, dest = null } = {}) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (slide) f.frequency.exponentialRampToValueAtTime(slide, t + dur);
    const g = c.createGain(); this.env(g, t, attack, vol, dur);
    s.connect(f); f.connect(g); g.connect(dest || this.sfx);
    s.start(t, Math.random() * 0.5); s.stop(t + attack + dur + 0.05);
  },
  play(name, p = 1) {
    if (!this.ok) return;
    switch (name) {
      case 'click': this.tone(880, 0.05, { type: 'square', vol: 0.06, filter: 3000 }); break;
      case 'whistle': this.tone(1500, 0.16, { type: 'sine', vol: 0.14, slide: 2300 }); setTimeout(() => this.tone(2300, 0.2, { type: 'sine', vol: 0.12, slide: 1700 }), 150); break;
      case 'focus': this.tone(420, 0.35, { type: 'sine', vol: 0.14, slide: 110 }); break;
      case 'unfocus': this.tone(140, 0.25, { type: 'sine', vol: 0.1, slide: 420 }); break;
      case 'hover': this.tone(1320, 0.03, { type: 'sine', vol: 0.03 }); break;
      case 'back': this.tone(520, 0.08, { type: 'triangle', vol: 0.08, slide: 330 }); break;
      case 'step': this.noise(0.05, { vol: 0.05 * p, freq: 300 + Math.random() * 200, q: 2 }); break;
      case 'run': this.noise(0.07, { vol: 0.12 * p, freq: 220 + Math.random() * 120, q: 1.5 }); this.tone(70, 0.06, { vol: 0.06 * p }); break;
      case 'gstep': this.noise(0.05, { vol: 0.035 * p, freq: 260, q: 3 }); break;
      case 'door': this.noise(0.25, { vol: 0.08, freq: 600, slide: 200, type: 'lowpass' }); this.tone(140, 0.15, { type: 'triangle', vol: 0.05 }); break;
      case 'denied': this.tone(220, 0.1, { type: 'square', vol: 0.07, filter: 1200 }); this.tone(165, 0.14, { type: 'square', vol: 0.07, delay: 0.1, filter: 1200 }); break;
      case 'pickup': this.tone(980, 0.07, { type: 'triangle', vol: 0.12 }); this.tone(1470, 0.1, { type: 'triangle', vol: 0.1, delay: 0.06 }); break;
      case 'cash': [1046, 1318, 1568, 2093].forEach((f, i) => this.tone(f, 0.12, { type: 'square', vol: 0.05, delay: i * 0.05, filter: 5000 })); this.noise(0.12, { vol: 0.05, freq: 6000, q: 0.7, delay: 0.05 }); break;
      case 'key': this.tone(660, 0.08, { type: 'triangle', vol: 0.12 }); this.tone(990, 0.08, { type: 'triangle', vol: 0.12, delay: 0.07 }); this.tone(1320, 0.14, { type: 'triangle', vol: 0.1, delay: 0.14 }); break;
      case 'node': this.tone(440 * Math.pow(2, p / 12), 0.14, { type: 'triangle', vol: 0.14 }); this.tone(880 * Math.pow(2, p / 12), 0.1, { type: 'sine', vol: 0.05 }); break;
      case 'hackok': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.14, { type: 'square', vol: 0.06, delay: i * 0.07, filter: 3500 })); break;
      case 'hackfail': this.tone(300, 0.3, { type: 'sawtooth', vol: 0.09, slide: 90, filter: 1500 }); this.noise(0.2, { vol: 0.06, freq: 900 }); break;
      case 'takedown': this.noise(0.18, { vol: 0.25, freq: 180, type: 'lowpass' }); this.tone(90, 0.2, { type: 'sine', vol: 0.3, slide: 40 }); this.noise(0.05, { vol: 0.12, freq: 2500, delay: 0.02 }); break;
      case 'sus': this.tone(620, 0.12, { type: 'triangle', vol: 0.1, slide: 880 }); break;
      case 'alert': this.tone(880, 0.08, { type: 'square', vol: 0.09, filter: 3000 }); this.tone(1320, 0.18, { type: 'square', vol: 0.09, delay: 0.08, filter: 3000 }); this.noise(0.25, { vol: 0.08, freq: 3000, delay: 0.02 }); break;
      case 'siren': {
        if (!this.ok) break;
        const c = this.ctx, t = c.currentTime; const o = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(), f = c.createBiquadFilter();
        o.type = 'sawtooth'; o.frequency.value = 620; l.frequency.value = 2.2; lg.gain.value = 220; l.connect(lg); lg.connect(o.frequency);
        f.type = 'lowpass'; f.frequency.value = 2200;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.05); g.gain.setValueAtTime(0.09, t + 2.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
        o.connect(f); f.connect(g); g.connect(this.sfx); o.start(t); l.start(t); o.stop(t + 2.9); l.stop(t + 2.9);
        break;
      }
      case 'emp': this.tone(1600, 0.5, { type: 'sawtooth', vol: 0.1, slide: 60, filter: 4000 }); this.noise(0.6, { vol: 0.15, freq: 4000, slide: 300 }); break;
      case 'throw': this.noise(0.15, { vol: 0.06, freq: 1500, slide: 600 }); break;
      case 'land': this.tone(240, 0.06, { type: 'triangle', vol: 0.1 }); this.noise(0.04, { vol: 0.06, freq: 1800 }); break;
      case 'beep': this.tone(1760, 0.07, { type: 'square', vol: 0.06, filter: 4000 }); this.tone(1320, 0.07, { type: 'square', vol: 0.05, delay: 0.09, filter: 4000 }); break;
      case 'smoke': this.noise(1.2, { vol: 0.18, freq: 1200, slide: 300, type: 'lowpass', attack: 0.02 }); break;
      case 'cloak': this.tone(300, 0.5, { type: 'sine', vol: 0.14, slide: 1400 }); this.noise(0.4, { vol: 0.05, freq: 5000, slide: 9000 }); break;
      case 'uncloak': this.tone(1400, 0.35, { type: 'sine', vol: 0.1, slide: 300 }); break;
      case 'dart': this.noise(0.08, { vol: 0.12, freq: 3000, slide: 800 }); this.tone(1200, 0.06, { type: 'square', vol: 0.04, slide: 400, filter: 3000 }); break;
      case 'glass': for (let i = 0; i < 6; i++) this.tone(2500 + Math.random() * 2500, 0.08, { type: 'sine', vol: 0.06, delay: i * 0.03 }); this.noise(0.25, { vol: 0.12, freq: 5000, q: 0.5 }); break;
      case 'laser': this.tone(1200, 0.4, { type: 'sawtooth', vol: 0.09, slide: 200, filter: 3000 }); break;
      case 'pick': this.tone(2400 + Math.random() * 800, 0.025, { type: 'square', vol: 0.03, filter: 6000 }); break;
      case 'unlock': this.tone(400, 0.06, { type: 'square', vol: 0.08, filter: 2000 }); this.tone(800, 0.12, { type: 'triangle', vol: 0.12, delay: 0.06 }); break;
      case 'drag': this.noise(0.2, { vol: 0.05, freq: 400 }); break;
      case 'vault': {
        this.noise(0.9, { vol: 0.2, freq: 140, type: 'lowpass', attack: 0.05 });
        [392, 523, 659, 784, 1046].forEach((f, i) => this.tone(f, i === 4 ? 0.7 : 0.18, { type: 'square', vol: 0.07, delay: 0.3 + i * 0.11, filter: 4000 }));
        [523, 659, 784].forEach(f => this.tone(f, 0.9, { type: 'triangle', vol: 0.06, delay: 0.85 }));
        break;
      }
      case 'win': [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.16, { type: 'square', vol: 0.06, delay: i * 0.09, filter: 4000 })); break;
      case 'busted': this.tone(392, 0.25, { type: 'sawtooth', vol: 0.1, filter: 1800 }); this.tone(330, 0.25, { type: 'sawtooth', vol: 0.1, delay: 0.25, filter: 1800 }); this.tone(262, 0.6, { type: 'sawtooth', vol: 0.1, delay: 0.5, filter: 1500, slide: 200 }); break;
      case 'star': this.tone(1046 * p, 0.2, { type: 'triangle', vol: 0.12 }); this.tone(1568 * p, 0.25, { type: 'sine', vol: 0.08, delay: 0.05 }); break;
      case 'tick': this.tone(1800, 0.02, { type: 'square', vol: 0.03, filter: 5000 }); break;
      case 'buy': this.play('cash'); break;
      case 'heatdown': this.tone(660, 0.12, { type: 'triangle', vol: 0.08, slide: 440 }); break;
      case 'caught': this.tone(200, 0.08, { type: 'square', vol: 0.06, filter: 1000 }); break;
    }
  },
  /* ---- procedural tense synth music ---- */
  startMusic() {
    const m = this.musicState;
    m.nextT = this.ctx.currentTime + 0.1;
    if (m.timer) clearInterval(m.timer);
    m.timer = setInterval(() => this.schedule(), 40);
  },
  setMusic(mode, intensity) { const m = this.musicState; m.mode = mode; m.target = intensity; },
  schedule() {
    if (!this.ok || this.ctx.state !== 'running') return;
    const m = this.musicState, c = this.ctx;
    m.intensity += (m.target - m.intensity) * 0.08;
    if (Math.abs(m.target - m.intensity) < 0.01) m.intensity = m.target;
    const I = m.intensity;
    const bpm = m.mode === 'menu' ? 78 : 84 + I * 22; // 84 calm, ~106 suspicious, ~128 alert
    const stepDur = 60 / bpm / 4;
    // muffle when calm
    this.musicFilter.frequency.setTargetAtTime(m.mode === 'menu' ? 1400 : 900 + I * 1400, c.currentTime, 0.3);
    while (m.nextT < c.currentTime + 0.18) {
      this.musicStep(m.step, m.nextT, I, stepDur, m.mode);
      m.nextT += stepDur; m.step = (m.step + 1) % 256;
    }
  },
  musicStep(step, t, I, sd, mode) {
    const c = this.ctx, dest = this.musicFilter;
    const bar = Math.floor(step / 16) % 8, s = step % 16;
    // progression in A minor-ish: Am, F, Dm, E
    const roots = [45, 45, 41, 41, 38, 38, 40, 40];
    const root = roots[bar];
    const mtof = n => 440 * Math.pow(2, (n - 69) / 12);
    const v = (node, a, peak, d) => { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); node.connect(g); g.connect(dest); return g; };
    // pad drone at bar start
    if (s === 0 && bar % 2 === 0) {
      const chord = root === 40 ? [0, 4, 7] : [0, 3, 7];
      chord.forEach((iv, k) => {
        const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(root + 24 + iv); o.detune.value = (k - 1) * 7;
        const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500 + I * 300; o.connect(f);
        const g = c.createGain(); const dur = sd * 32;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.022, t + dur * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + dur);
        f.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
      });
    }
    // bass pulse
    const bassPat = I > 1.3 ? [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1] : I > 0.5 ? [1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0] : [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0];
    if (bassPat[s] && mode !== 'menu' || (mode === 'menu' && (s === 0 || s === 10))) {
      const o = c.createOscillator(); o.type = 'square'; o.frequency.value = mtof(root + (s === 14 && I > 0.5 ? 12 : 0));
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(300 + I * 500, t); f.frequency.exponentialRampToValueAtTime(90, t + sd * 2); o.connect(f);
      v(f, 0.005, 0.09, sd * 1.6); o.start(t); o.stop(t + sd * 2);
    }
    // heartbeat kick when calm-in-game, driving kick when alerted
    if (mode !== 'menu') {
      const kick = I > 1.3 ? (s % 4 === 0) : I > 0.5 ? (s === 0 || s === 8 || s === 11) : (s === 0 || s === 3);
      if (kick) {
        const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
        const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(I > 0.5 ? 0.22 : 0.12, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 0.25);
      }
      // hats
      if (I > 0.4 && (s % 2 === 1 || I > 1.3)) {
        const src = c.createBufferSource(); src.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
        const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.018 + (s % 4 === 2 ? 0.01 : 0), t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
        src.connect(f); f.connect(g); g.connect(this.music); src.start(t, Math.random()); src.stop(t + 0.06);
      }
      // snare/clap when alerted
      if (I > 1.3 && (s === 4 || s === 12)) {
        const src = c.createBufferSource(); src.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800;
        const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        src.connect(f); f.connect(g); g.connect(this.music); src.start(t, Math.random()); src.stop(t + 0.16);
      }
    }
    // arpeggio pluck (sparse when calm, busy when tense)
    const arpOn = mode === 'menu' ? (s % 4 === 2) : I > 0.5 ? (s % 2 === 0) : (s === 6 || s === 14);
    if (arpOn) {
      const scale = [0, 3, 7, 10, 12, 15, 7, 3];
      const n = root + 36 + scale[(step * 3 + bar) % scale.length] + (root === 40 && scale[(step * 3 + bar) % 8] === 3 ? 1 : 0);
      const o = c.createOscillator(); o.type = I > 1.3 ? 'sawtooth' : 'triangle'; o.frequency.value = mtof(n);
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(400, t + 0.2); o.connect(f);
      v(f, 0.004, mode === 'menu' ? 0.03 : 0.035, 0.22); o.start(t); o.stop(t + 0.3);
    }
  }
};
['pointerdown', 'touchstart', 'mousedown'].forEach(ev => window.addEventListener(ev, () => Audio.unlock(), { passive: true }));
/* ============================================================
   WORLD — tiles, parsing, ray casting, lighting, pathfinding
   ============================================================ */
const TL = { FLOOR: 0, WALL: 1, DOOR: 2, KEYDOOR: 3, LOCKDOOR: 4, BLAST: 5, VENT: 6, WATER: 7, CRATE: 8, VAULT: 9, TERM: 10, SAFE: 11 };
const WP_CHARS = 'abcdefghijklmnpqrstu'; // patrol waypoints (no o, v)
let W = null; // current world

function parseLevel(def) {
  const rows = def.map.slice();
  const h = rows.length, w = Math.max(...rows.map(r => r.length));
  const world = {
    def, w, h, tiles: new Uint8Array(w * h), doorIdx: new Int16Array(w * h).fill(-1),
    light: new Float32Array(w * h), explored: new Uint8Array(w * h), seenNow: new Uint8Array(w * h),
    doors: [], lights: [], cams: [], lasers: [], loot: [], terms: [], safes: [], vault: null, exits: [], reinf: [], wps: {}, start: { x: T * 1.5, y: T * 1.5 },
    keycard: null, ambient: def.ambient != null ? def.ambient : 0.16, lightsDirty: true
  };
  const lootNames = ['Cash bundle', 'Data chip', 'Gold watch', 'Art print', 'Crypto key', 'Jewel case', 'Prototype', 'Bearer bond'];
  let termI = 0;
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x] || '#';
      const i = y * w + x, cx = (x + 0.5) * T, cy = (y + 0.5) * T;
      let t = TL.FLOOR;
      switch (ch) {
        case '#': t = TL.WALL; break;
        case ' ': t = TL.WALL; break;
        case 'w': t = TL.WATER; break;
        case 'x': t = TL.CRATE; break;
        case 'v': t = TL.VENT; break;
        case 'D': case 'L': case 'H': case 'B': {
          t = ch === 'D' ? TL.DOOR : ch === 'L' ? TL.KEYDOOR : ch === 'H' ? TL.LOCKDOOR : TL.BLAST;
          const horiz = isWallCh(rows, x - 1, y) && isWallCh(rows, x + 1, y); // door in a horizontal wall
          world.doorIdx[i] = world.doors.length;
          world.doors.push({ tx: x, ty: y, x: cx, y: cy, kind: t, open: 0, horiz, locked: t === TL.KEYDOOR || t === TL.LOCKDOOR, sealed: false, pick: 0, holdT: 0 });
          break;
        }
        case 'V': t = TL.VAULT; world.vault = { tx: x, ty: y, x: cx, y: cy, open: false, looted: false, anim: 0 }; break;
        case 'T': t = TL.TERM; world.terms.push({ tx: x, ty: y, x: cx, y: cy, effect: (def.terms && def.terms[termI++]) || 'cams', done: false }); break;
        case 'S': t = TL.SAFE; world.safes.push({ tx: x, ty: y, x: cx, y: cy, done: false, pick: 0, value: def.safeValue || 400 }); break;
        case 'P': world.start = { x: cx, y: cy }; break;
        case 'X': world.exits.push({ tx: x, ty: y, x: cx, y: cy }); break;
        case 'R': world.reinf.push({ x: cx, y: cy }); break;
        case 'K': world.keycard = { x: cx, y: cy, taken: false }; break;
        case '$': world.loot.push({ x: cx, y: cy, value: (def.lootValue || 120) + Math.round(R() * 4) * 20, name: pick(lootNames), taken: false, kind: Math.floor(R() * 4), bob: R() * 6 }); break;
        case 'o': world.lights.push({ tx: x, ty: y, x: cx, y: cy, alive: true, r: 5.2, flick: R() * 10, hue: def.lightHue || 190 }); break;
        case 'C': world.cams.push({ tx: x, ty: y, x: cx, y: cy, base: 0, ang: 0, sweep: 0.9, phase: R() * TAU, meter: 0, disabledT: 0, off: false, trippedT: 0, seen: false, sawP: false }); break;
        case '-': case '|': case '~': case ':':
          world.lasers.push({ tx: x, ty: y, x: cx, y: cy, horiz: ch === '-' || ch === '~', always: ch === '~' || ch === ':', disabledT: 0, off: false, on: true, phase: 0 }); break;
        default:
          if (WP_CHARS.includes(ch)) world.wps[ch] = { x: cx, y: cy, tx: x, ty: y };
      }
      world.tiles[i] = t;
    }
  }
  // camera orientation: face away from the adjacent wall
  for (const c of world.cams) {
    const dirs = [[0, -1, Math.PI / 2], [0, 1, -Math.PI / 2], [-1, 0, 0], [1, 0, Math.PI]];
    let best = null;
    for (const [dx, dy, a] of dirs) if (world.tiles[(c.ty + dy) * w + (c.tx + dx)] === TL.WALL) { best = a; break; }
    if (best === null) best = 0;
    c.base = best; c.ang = best;
    c.x -= Math.cos(best) * T * 0.38; c.y -= Math.sin(best) * T * 0.38; // mount on wall
    if (def.camSweep) c.sweep = def.camSweep;
  }
  placeLockers(world, def);
  // laser phases: lasers in the same row/column group blink together
  for (const l of world.lasers) l.phase = ((l.horiz ? l.tx : l.ty) * 0.37 + (def.laserPhase || 0)) % 1;
  return world;
}
/* lockers stand against walls that face a room: somewhere to hide, or to hide someone */
function placeLockers(world, def) {
  const { w, h, tiles } = world, at = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? 1 : tiles[y * w + x], r = mulberry(w * 977 + h * 31 + (def.seed || 0)), spots = [];
  const taken = (x, y) => [world.start, world.keycard, ...world.loot, ...world.exits, ...world.lights, ...world.reinf, ...world.cams, ...world.lasers, ...Object.values(world.wps)].some(o => o && Math.floor(o.x / T) === x && Math.floor(o.y / T) === y);
  for (let y = 1; y < h - 2; y++) for (let x = 1; x < w - 1; x++) {
    if (at(x, y) !== TL.FLOOR || at(x, y - 1) !== TL.WALL || at(x, y + 1) !== TL.FLOOR || at(x, y + 2) !== TL.FLOOR || taken(x, y)) continue;
    let ok = true; for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) { const k = at(x + dx, y + dy); if ((k >= TL.DOOR && k <= TL.BLAST) || k === TL.VENT || k >= TL.VAULT) ok = false; }
    if (ok) spots.push([x, y]);
  }
  shuffle(spots, r); world.lockers = []; const max = Math.max(3, Math.round(w * h / 190));
  for (const [x, y] of spots) { if (world.lockers.length >= max) break; if (world.lockers.every(l => Math.hypot(l.tx - x, l.ty - y) > 7)) world.lockers.push({ tx: x, ty: y, x: (x + 0.5) * T, y: (y + 0.5) * T, full: false }); }
}
function isWallCh(rows, x, y) { const r = rows[y]; if (!r) return true; const c = r[x]; return c === undefined || c === '#' || c === ' ' || c === 'v'; }

const tileAt = (tx, ty) => (tx < 0 || ty < 0 || tx >= W.w || ty >= W.h) ? TL.WALL : W.tiles[ty * W.w + tx];
function doorAt(tx, ty) { if (tx < 0 || ty < 0 || tx >= W.w || ty >= W.h) return null; const d = W.doorIdx[ty * W.w + tx]; return d >= 0 ? W.doors[d] : null; }
function opaqueAt(tx, ty) {
  const t = tileAt(tx, ty);
  if (t === TL.WALL || t === TL.VENT || t === TL.CRATE || t === TL.VAULT) return true;
  if (t >= TL.DOOR && t <= TL.BLAST) { const d = W.doors[W.doorIdx[ty * W.w + tx]]; return d.open < 0.55; }
  return false;
}
function staticOpaque(tx, ty) { const t = tileAt(tx, ty); return t === TL.WALL || t === TL.VENT || t === TL.CRATE || t === TL.VAULT; }
// solidity for movement. who: 'p' player (crouch flag), 'g' guard
function solidAt(tx, ty, who, crouch) {
  const t = tileAt(tx, ty);
  switch (t) {
    case TL.FLOOR: return false;
    case TL.VENT: return who !== 'p' || !crouch;
    case TL.DOOR: case TL.KEYDOOR: case TL.LOCKDOOR: case TL.BLAST: { const d = W.doors[W.doorIdx[ty * W.w + tx]]; return d.open < 0.7; }
    default: return true;
  }
}
// pathing passability for guards (doors are openable by guards unless sealed)
function guardPassable(tx, ty) {
  const t = tileAt(tx, ty);
  if (t === TL.FLOOR) return true;
  if (t === TL.DOOR || t === TL.KEYDOOR || t === TL.LOCKDOOR) return true;
  if (t === TL.BLAST) return !W.doors[W.doorIdx[ty * W.w + tx]].sealed;
  return false;
}

/* DDA ray cast against opaque tiles. returns distance travelled (<= maxD) */
function castRay(x, y, dx, dy, maxD, mark, opq = opaqueAt) {
  let tx = Math.floor(x / T), ty = Math.floor(y / T);
  const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1;
  const tDX = Math.abs(T / dx), tDY = Math.abs(T / dy);
  let tMX = dx > 0 ? ((tx + 1) * T - x) / dx : dx < 0 ? (x - tx * T) / -dx : Infinity;
  let tMY = dy > 0 ? ((ty + 1) * T - y) / dy : dy < 0 ? (y - ty * T) / -dy : Infinity;
  if (mark && tx >= 0 && ty >= 0 && tx < W.w && ty < W.h) { W.explored[ty * W.w + tx] = 1; W.seenNow[ty * W.w + tx] = 1; }
  let d = 0;
  for (let n = 0; n < 200; n++) {
    if (tMX < tMY) { d = tMX; tMX += tDX; tx += stepX; } else { d = tMY; tMY += tDY; ty += stepY; }
    if (d >= maxD) return maxD;
    if (mark && tx >= 0 && ty >= 0 && tx < W.w && ty < W.h) { W.explored[ty * W.w + tx] = 1; W.seenNow[ty * W.w + tx] = 1; }
    if (opq(tx, ty)) return d;
  }
  return d;
}
function segCircle(x0, y0, x1, y1, cx, cy, r) {
  const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1;
  let t = ((cx - x0) * dx + (cy - y0) * dy) / l2; t = clamp(t, 0, 1);
  const px = x0 + dx * t - cx, py = y0 + dy * t - cy;
  return px * px + py * py < r * r;
}
function lineOfSight(x0, y0, x1, y1, ignoreSmoke) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  if (d < 1) return true;
  const hit = castRay(x0, y0, (x1 - x0) / d, (y1 - y0) / d, d, false);
  if (hit < d - 0.5) return false;
  if (!ignoreSmoke && G && G.smokes.length) for (const s of G.smokes) if (s.t > 0 && segCircle(x0, y0, x1, y1, s.x, s.y, s.r * 0.85)) return false;
  return true;
}
/* visibility polygon (fan) — returns flat array of points */
function visPoly(x, y, a0, a1, n, maxD, mark, out) {
  out = out || [];
  out.length = 0;
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * i / n, dx = Math.cos(a), dy = Math.sin(a);
    const d = castRay(x, y, dx, dy, maxD, mark);
    out.push(x + dx * d, y + dy * d);
  }
  return out;
}

/* ---------- lighting ---------- */
function computeLights() {
  const { w, h, light, ambient } = W;
  light.fill(ambient);
  for (const L of W.lights) {
    if (!L.alive) continue;
    const r = L.r, r0 = Math.ceil(r);
    for (let ty = L.ty - r0; ty <= L.ty + r0; ty++) for (let tx = L.tx - r0; tx <= L.tx + r0; tx++) {
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
      const cx = (tx + 0.5) * T, cy = (ty + 0.5) * T;
      const d = Math.hypot(cx - L.x, cy - L.y) / T;
      if (d > r) continue;
      if (staticOpaque(tx, ty)) { continue; }
      if (d > 0.8) { const dd = d * T; const hit = castRay(L.x, L.y, (cx - L.x) / dd, (cy - L.y) / dd, dd, false, staticOpaque); if (hit < dd - 1) continue; }
      light[ty * w + tx] = Math.min(1, light[ty * w + tx] + Math.pow(1 - d / r, 1.15) * 1.05);
    }
  }
  // walls take the max of their neighbours so the edges glow nicely
  W.lightsDirty = false;
  if (typeof Render !== 'undefined') Render.lightDirty = true;
}
function lightAtPos(x, y) {
  const tx = Math.floor(x / T), ty = Math.floor(y / T);
  if (tx < 0 || ty < 0 || tx >= W.w || ty >= W.h) return W.ambient;
  // bilinear sample for smooth transitions
  const fx = x / T - 0.5, fy = y / T - 0.5;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
  const s = (X, Y) => (X < 0 || Y < 0 || X >= W.w || Y >= W.h || staticOpaque(X, Y)) ? W.light[ty * W.w + tx] : W.light[Y * W.w + X];
  return lerp(lerp(s(x0, y0), s(x0 + 1, y0), ax), lerp(s(x0, y0 + 1), s(x0 + 1, y0 + 1), ax), ay);
}

/* ---------- A* pathfinding ---------- */
const Path = {
  open: null, g: null, f: null, came: null, closed: null, stamp: 0, mark: null,
  init(n) { this.g = new Float32Array(n); this.f = new Float32Array(n); this.came = new Int32Array(n); this.mark = new Uint32Array(n); this.closedM = new Uint32Array(n); this.heap = []; this.stamp = 0; },
  find(sx, sy, ex, ey, maxNodes = 4000) {
    const w = W.w, h = W.h;
    if (!this.g || this.g.length !== w * h) this.init(w * h);
    if (sx === ex && sy === ey) return [[ex, ey]];
    if (!guardPassable(ex, ey)) return null;
    this.stamp++;
    const st = this.stamp, heap = this.heap; heap.length = 0;
    const s = sy * w + sx, e = ey * w + ex;
    const hfn = (i) => { const x = i % w, y = (i / w) | 0; const dx = Math.abs(x - ex), dy = Math.abs(y - ey); return (dx + dy) + (1.414 - 2) * Math.min(dx, dy); };
    this.g[s] = 0; this.f[s] = hfn(s); this.mark[s] = st; this.came[s] = -1;
    const push = i => { heap.push(i); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (this.f[heap[p]] <= this.f[heap[k]]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (; ;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && this.f[heap[l]] < this.f[heap[m]]) m = l; if (r < heap.length && this.f[heap[r]] < this.f[heap[m]]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    push(s);
    let count = 0;
    const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    while (heap.length) {
      const cur = pop();
      if (cur === e) {
        const out = []; let c = cur;
        while (c !== -1) { out.push([c % w, (c / w) | 0]); c = this.came[c]; }
        return out.reverse();
      }
      if (this.closedM[cur] === st) continue;
      this.closedM[cur] = st;
      if (++count > maxNodes) return null;
      const cx = cur % w, cy = (cur / w) | 0;
      for (const [dx, dy, cost] of DIRS) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (!guardPassable(nx, ny)) continue;
        if (dx && dy) { // no corner cutting, and never squeeze diagonally around doors
          if (!guardPassable(cx + dx, cy) || !guardPassable(cx, cy + dy)) continue;
          if (tileAt(nx, ny) !== TL.FLOOR || tileAt(cx, cy) !== TL.FLOOR) continue;
        }
        const ni = ny * w + nx;
        if (this.closedM[ni] === st) continue;
        // doors cost a bit more so guards prefer open routes
        const tcost = cost + (tileAt(nx, ny) !== TL.FLOOR ? 0.6 : 0);
        const ng = this.g[cur] + tcost;
        if (this.mark[ni] !== st || ng < this.g[ni]) {
          this.mark[ni] = st; this.g[ni] = ng; this.f[ni] = ng + hfn(ni); this.came[ni] = cur; push(ni);
        }
      }
    }
    return null;
  }
};
// distance-limited flood for picking reachable floor tiles near a point
function reachableTiles(tx, ty, maxSteps) {
  const w = W.w, seen = new Map(), q = [[tx, ty, 0]], out = [];
  seen.set(ty * w + tx, 1);
  while (q.length) {
    const [x, y, d] = q.shift();
    if (tileAt(x, y) === TL.FLOOR) out.push([x, y, d]);
    if (d >= maxSteps) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = ny * w + nx;
      if (seen.has(k) || !guardPassable(nx, ny)) continue;
      seen.set(k, 1); q.push([nx, ny, d + 1]);
    }
  }
  return out;
}
// walkable straight line for a circle of radius r (used for path smoothing)
function walkLine(x0, y0, x1, y1, r) {
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 8);
  for (let i = 1; i <= n; i++) {
    const px = x0 + (x1 - x0) * i / n, py = y0 + (y1 - y0) * i / n;
    for (const [ox, oy] of [[-r, -r], [r, -r], [-r, r], [r, r]]) {
      const tx = Math.floor((px + ox) / T), ty = Math.floor((py + oy) / T);
      if (!guardPassable(tx, ty) || tileAt(tx, ty) !== TL.FLOOR) return false;
    }
  }
  return true;
}
// actor (as AABB of half-size r) vs tile collision, resolved per axis with corner nudging
function moveCircle(e, dx, dy, who, crouch) {
  const r = e.r;
  if (dx) {
    e.x += dx;
    const minY = Math.floor((e.y - r) / T), maxY = Math.floor((e.y + r - 0.001) / T);
    const tx = Math.floor((dx > 0 ? e.x + r : e.x - r) / T);
    let blockedA = false, blockedB = false, any = false;
    for (let ty = minY; ty <= maxY; ty++) if (solidAt(tx, ty, who, crouch)) { any = true; if (ty === minY) blockedA = true; if (ty === maxY) blockedB = true; }
    if (any) {
      e.x = dx > 0 ? tx * T - r - 0.001 : (tx + 1) * T + r + 0.001;
      if (minY !== maxY && blockedA !== blockedB) { // slide around corners into openings
        const push = Math.min(Math.abs(dx), 2.5);
        if (blockedA) { const edge = (minY + 1) * T + r; if (edge - e.y < 9) e.y = Math.min(edge + 0.002, e.y + push); }
        else { const edge = maxY * T - r; if (e.y - edge < 9) e.y = Math.max(edge - 0.002, e.y - push); }
      }
    }
  }
  if (dy) {
    e.y += dy;
    const minX = Math.floor((e.x - r) / T), maxX = Math.floor((e.x + r - 0.001) / T);
    const ty = Math.floor((dy > 0 ? e.y + r : e.y - r) / T);
    let blockedA = false, blockedB = false, any = false;
    for (let tx = minX; tx <= maxX; tx++) if (solidAt(tx, ty, who, crouch)) { any = true; if (tx === minX) blockedA = true; if (tx === maxX) blockedB = true; }
    if (any) {
      e.y = dy > 0 ? ty * T - r - 0.001 : (ty + 1) * T + r + 0.001;
      if (minX !== maxX && blockedA !== blockedB) {
        const push = Math.min(Math.abs(dy), 2.5);
        if (blockedA) { const edge = (minX + 1) * T + r; if (edge - e.x < 9) e.x = Math.min(edge + 0.002, e.x + push); }
        else { const edge = maxX * T - r; if (e.x - edge < 9) e.x = Math.max(edge - 0.002, e.x - push); }
      }
    }
  }
}
// is an actor box currently overlapping something solid? (used to stop standing up inside vents)
function overlapsSolid(x, y, r, who, crouch) {
  const minX = Math.floor((x - r) / T), maxX = Math.floor((x + r - 0.001) / T), minY = Math.floor((y - r) / T), maxY = Math.floor((y + r - 0.001) / T);
  for (let ty = minY; ty <= maxY; ty++) for (let tx = minX; tx <= maxX; tx++) if (solidAt(tx, ty, who, crouch)) return true;
  return false;
}
/* ============================================================
   GAME — definitions, state, player, guards, systems
   ============================================================ */
const GADGETS = {
  decoy: { name: 'Noise Decoy', short: 'DECOY', price: 0, up: [500, 1100], desc: 'Throw it. It beeps for a few seconds and lures guards to it.', charges: [3, 4, 5], dur: [5, 6, 7], color: '#ffc800' },
  emp: { name: 'EMP Grenade', short: 'EMP', price: 0, up: [700, 1500], desc: 'Throw it. Cameras, lasers and lights in the blast go dark for a while.', charges: [2, 3, 4], dur: [6, 8, 10], color: '#2bc4ff' },
  smoke: { name: 'Smoke Bomb', short: 'SMOKE', price: 650, up: [700, 1500], desc: 'Throw it. A thick cloud blocks every line of sight inside it. Great for breaking a chase.', charges: [2, 3, 4], dur: [7, 9, 11], color: '#9fb3c8' },
  dart: { name: 'Shock Dart', short: 'DART', price: 450, up: [500, 1000], desc: 'Fire at a ceiling light to short it out permanently. Darkness hides you.', charges: [4, 6, 8], dur: [0, 0, 0], color: '#39ff7a' },
  cloak: { name: 'Optic Cloak', short: 'CLOAK', price: 1800, up: [1600, 3000], desc: 'Turn invisible to guards and cameras for a few seconds. Recharges, but slowly. Lasers still see you.', charges: [0, 0, 0], dur: [5, 6, 7], cd: [30, 24, 18], color: '#ff3ccf' }
};
const GADGET_ORDER = ['decoy', 'emp', 'smoke', 'dart', 'cloak'];
const UPGRADES = {
  lockpick: { name: 'Lockpick Set', desc: 'Pick safes and locked doors faster.', prices: [600, 1400, 2800], vals: [2.6, 1.9, 1.3, 0.8], fmt: v => v + 's per lock' },
  shoes: { name: 'Silent Shoes', desc: 'Footsteps make smaller noise rings when walking and running.', prices: [900, 2200], vals: [1, 0.7, 0.45], fmt: v => Math.round(v * 100) + '% noise' },
  hack: { name: 'Hack Assist', desc: 'Slower node flashes and more time on every hack.', prices: [700, 1600, 3200], vals: [0, 1, 2, 3], fmt: v => '+' + v + ' assist' },
  slot3: { name: 'Third Gadget Slot', desc: 'Carry three gadgets into every job. Use it with R.', prices: [2500], vals: [0, 1], fmt: v => v ? 'Unlocked' : 'Locked' }
};
const SUITS = {
  shadow: { name: 'Shadow', price: 0, body: '#1f3b57', trim: '#2bc4ff', desc: 'The classic. Dark and quiet.' },
  fox: { name: 'Neon Fox', price: 800, body: '#4a1440', trim: '#ff3ccf', desc: 'Magenta trim for the stylish thief.' },
  blueprint: { name: 'Blueprint', price: 1200, body: '#0f2c4a', trim: '#e8f6ff', desc: 'Drafted in white ink.' },
  glitch: { name: 'Glitch', price: 2000, body: '#0f3a24', trim: '#39ff7a', desc: 'Flickers like a bad signal.' },
  crimson: { name: 'Crimson', price: 1500, body: '#4a1018', trim: '#ff4d5e', desc: 'Bold, for loud nights.' },
  gold: { name: 'Gold Standard', price: 6000, body: '#4a3a08', trim: '#ffc800', desc: 'For thieves who made it.' }
};
const GRADE_NAMES = ['', 'LOUD', 'SILENT', 'GHOST'];
const GRADE_COLORS = ['#6f8aa3', '#ff4d5e', '#2bc4ff', '#39ff7a'];

let G = null;
const Pools = {
  parts: [], pops: [], rings: [],
  part() { return this.parts.find(p => !p.live) || (this.parts.length < 900 ? (this.parts[this.parts.length] = { live: false }) : null); },
};
function spawnParts(x, y, n, color, speed = 120, life = 0.6, size = 2.5, opts = {}) {
  if (save.settings.reduce) n = Math.ceil(n / 3);
  for (let i = 0; i < n; i++) {
    const p = Pools.part(); if (!p) return;
    const a = opts.ang != null ? opts.ang + rnd(-opts.spread, opts.spread) : rnd(0, TAU), s = speed * rnd(0.3, 1);
    p.live = true; p.x = x; p.y = y; p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s; p.life = p.max = life * rnd(0.6, 1.2); p.color = color; p.size = size * rnd(0.6, 1.3); p.drag = opts.drag || 2.5; p.glow = opts.glow !== false; p.kind = opts.kind || 0;
  }
}
function popup(x, y, text, color = '#ffc800', size = 16, life = 1.3) {
  let p = Pools.pops.find(p => !p.live); if (!p) { if (Pools.pops.length > 60) return; p = {}; Pools.pops.push(p); }
  p.live = true; p.x = x; p.y = y; p.text = text; p.color = color; p.size = size; p.life = p.max = life;
}
function ring(x, y, r, color, life = 0.7) {
  if (save.settings.reduce && r < T * 2) return;
  let p = Pools.rings.find(p => !p.live); if (!p) { if (Pools.rings.length > 80) return; p = {}; Pools.rings.push(p); }
  p.live = true; p.x = x; p.y = y; p.r = r; p.color = color; p.life = p.max = life;
}
function shake(a) { if (!G || save.settings.reduce) return; G.shake = Math.min(14, G.shake + a); }

/* ---------- starting a mission ---------- */
function startLevel(def, opts = {}) {
  R = Math.random;
  if (def.seed != null) R = mulberry(def.seed);
  W = parseLevel(def);
  R = Math.random;
  computeLights();
  const diffIdx = def.diffIdx != null ? def.diffIdx : 0;
  G = {
    mode: opts.attract ? 'attract' : 'play', def, diffIdx, t: 0, over: false, result: null,
    heat: 0, heatDecay: 0, heatCD: 0, alarmed: false, seen: false, spotted: 0, takedowns: 0, loot: 0, lootCount: 0,
    hasMain: false, hasKey: false, blastOverride: false, recon: false,
    smokes: [], decoys: [], thrown: [], gadgets: [], hack: null, prompt: null,
    shake: 0, flash: 0, flashColor: '#fff', banner: null, showMap: false, slowmo: 0,
    camX: W.start.x, camY: W.start.y, maxGuards: 0, guardId: 0, hintT: 0, attractT: 0,
    endT: 0, dart: null, startHintShown: false, focus: 1, focusOn: false, whistleCD: 0, getaway: null, lastHeatRaise: -10, bodiesFound: 0
  };
  const p = G.player = {
    x: W.start.x, y: W.start.y, r: 9, face: 0, crouch: false, run: false, moving: false, cloakT: 0, inVent: false, hidden: null, carry: null,
    stepT: 0, actT: 0, pick: null, catchT: 0, light: 0, vis: 0, anim: 0, aimX: 0, aimY: 0, bump: 0, lockMsgT: 0, ventMsgT: 0, trail: []
  };
  // face toward the open side at start
  p.face = bestOpenAngle(Math.floor(p.x / T), Math.floor(p.y / T));
  // guards
  G.guards = [];
  for (const spec of def.guards || []) {
    const wps = [...spec].map(c => W.wps[c]).filter(Boolean);
    if (wps.length) addGuard(wps[0].x, wps[0].y, wps, false);
  }
  for (const pts of def.guardTiles || []) {
    const wps = pts.map(([tx, ty]) => ({ x: (tx + 0.5) * T, y: (ty + 0.5) * T }));
    if (wps.length) addGuard(wps[0].x, wps[0].y, wps, false);
  }
  // armoured guards join from the sixth job on
  if ((def.diffIdx || 0) >= 5) G.guards.forEach((g, i) => { if (i % 4 === 2) g.heavy = true; });
  G.maxGuards = G.guards.length + 7;
  // gadgets from loadout
  if (G.mode === 'play') {
    const slots = save.upgrades.slot3 ? 3 : 2;
    for (let i = 0; i < slots; i++) {
      const id = save.loadout[i];
      if (id && save.owned[id]) { const lv = save.owned[id] - 1, gd = GADGETS[id]; G.gadgets.push({ id, lv, charges: gd.charges[lv], cd: 0, max: gd.charges[lv] }); }
      else G.gadgets.push(null);
    }
  }
  G.visPts = []; Render.onLevel(); Audio.setMusic(G.mode === 'attract' ? 'menu' : 'game', 0);
  return G;
}
function bestOpenAngle(tx, ty) {
  let best = 0, bestN = -1;
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, dx = Math.round(Math.cos(a)), dy = Math.round(Math.sin(a));
    let n = 0; while (n < 8 && !staticOpaque(tx + dx * (n + 1), ty + dy * (n + 1)) && tileAt(tx + dx * (n + 1), ty + dy * (n + 1)) !== TL.WATER) n++;
    if (n > bestN) { bestN = n; best = a; }
  }
  return best;
}
function addGuard(x, y, wps, reinf) {
  const g = {
    id: G.guardId++, x, y, r: 10, face: 0, state: 'patrol', wps, wpI: wps.length > 1 ? 1 : 0, path: null, pathI: 0, repathT: 0, waitT: 0.5 + R() * 1.5,
    lookBase: 0, lookT: R() * 4, meter: 0, target: null, lastKnown: null, lostT: 0, searchPts: [], radioT: 0, radioed: false,
    ko: false, found: false, carried: false, stuckT: 0, lx: x, ly: y, visible: false, sensed: false, seenT: -99, seenX: x, seenY: y,
    icon: null, iconT: 0, reinf, stepT: 0, flash: 0, walkA: 0, speed: 0, looks: null, lookI: 0, susT: 0, seenPlayer: false, koAnim: 0, heavy: false, stunT: 0, stashed: false, sawHide: false
  };
  const tx = Math.floor(x / T), ty = Math.floor(y / T);
  g.face = bestOpenAngle(tx, ty);
  if (wps.length === 1) {
    // stationary guard: look along the open directions
    g.looks = [];
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, dx = Math.round(Math.cos(a)), dy = Math.round(Math.sin(a)); let n = 0; while (n < 6 && !staticOpaque(tx + dx * (n + 1), ty + dy * (n + 1))) n++; if (n >= 3) g.looks.push(a); }
    if (!g.looks.length) g.looks = [g.face];
    g.face = g.looks[0];
  }
  G.guards.push(g);
  return g;
}

/* ---------- notifications & heat ---------- */
function banner(text, color = '#ff4d5e', sub = '') { G.banner = { text, color, sub, t: 2.4 }; }
function raiseHeat(reason, x, y) {
  if (G.mode !== 'play') return;
  G.alarmed = true;
  G.heatDecay = 0;
  if (G.t - G.lastHeatRaise < 4 || G.heat >= 3) { if (G.heat >= 3) G.heatDecay = 0; return; }
  G.lastHeatRaise = G.t;
  G.heat = Math.min(3, G.heat + 1);
  Audio.play('siren'); shake(8); G.flash = 0.35; G.flashColor = '#ff2a3a';
  banner('HEAT ' + '★'.repeat(G.heat), '#ff4d5e', reason);
  // reinforcements
  const n = [0, 1, 2, 2][G.heat];
  const spawns = W.reinf.length ? W.reinf : W.exits.length ? W.exits : [W.start];
  for (let i = 0; i < n && G.guards.filter(g => !g.ko).length < G.maxGuards; i++) {
    const s = spawns[(G.guardId + i) % spawns.length];
    const pts = reachableTiles(Math.floor(s.x / T), Math.floor(s.y / T), 40);
    const wps = [];
    for (let k = 0; k < 3 && pts.length; k++) { const q = pts[Math.floor(R() * pts.length)]; wps.push({ x: (q[0] + 0.5) * T, y: (q[1] + 0.5) * T }); }
    if (!wps.length) wps.push({ x: s.x, y: s.y });
    const g = addGuard(s.x + rnd(-4, 4), s.y + rnd(-4, 4), wps, true);
    const lk = x != null ? { x, y } : { x: G.player.x, y: G.player.y };
    startSearch(g, lk.x, lk.y);
    g.radioed = true;
  }
  if (G.heat >= 2 && !G.blastOverride) sealBlast(true);
  if (G.heat >= 2) showHint('lockdown', 'Lockdown', 'Heat ★★ seals the blast doors. Hide until the heat cools, or hack a lockdown terminal.', 'warn');
  else showHint('heat', 'Heat raised', 'Alarms add heat stars. More heat means more guards. Stay out of sight and it slowly cools down.', 'warn');
}
function sealBlast(on) {
  for (const d of W.doors) if (d.kind === TL.BLAST) {
    if (on) { d.sealed = true; }
    else d.sealed = false;
  }
}

/* ---------- guard AI ---------- */
const GV = { patrol: [6.5, 0.62], sus: [7.5, 0.8], search: [7.5, 0.85], alert: [9.5, 1.0], ret: [6.5, 0.62] };
function setPath(g, x, y) {
  const sx = Math.floor(g.x / T), sy = Math.floor(g.y / T);
  let ex = Math.floor(x / T), ey = Math.floor(y / T);
  if (!guardPassable(ex, ey) || tileAt(ex, ey) === TL.VENT) {
    // nearest passable tile
    let best = null, bd = 1e9;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (guardPassable(ex + dx, ey + dy) && tileAt(ex + dx, ey + dy) === TL.FLOOR) { const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = [ex + dx, ey + dy]; } }
    if (!best) { g.path = null; return false; }
    [ex, ey] = best;
  }
  const p = Path.find(guardPassable(sx, sy) ? sx : sx, sy, ex, ey);
  if (!p) { g.path = null; return false; }
  g.path = p.map(([tx, ty]) => ({ x: (tx + 0.5) * T, y: (ty + 0.5) * T }));
  g.pathI = Math.min(1, g.path.length - 1); g.stuckT = 0;
  g.pathEnd = { x, y };
  return true;
}
function followPath(g, speed, dt) {
  if (!g.path) return true;
  // skip ahead when a straight walk is clear
  while (g.pathI < g.path.length - 1 && walkLine(g.x, g.y, g.path[g.pathI + 1].x, g.path[g.pathI + 1].y, g.r)) g.pathI++;
  const tgt = g.path[g.pathI];
  const dx = tgt.x - g.x, dy = tgt.y - g.y, d = Math.hypot(dx, dy);
  if (d < 3) {
    if (g.pathI >= g.path.length - 1) { g.path = null; g.speed = 0; return true; }
    g.pathI++; return false;
  }
  const step = Math.min(d, speed * dt);
  const ox = g.x, oy = g.y;
  moveCircle(g, dx / d * step, dy / d * step, 'g', false);
  const moved = Math.hypot(g.x - ox, g.y - oy);
  g.speed = moved / dt;
  turnTo(g, Math.atan2(dy, dx), dt * (g.state === 'alert' ? 11 : 6));
  g.walkA += moved * 0.15;
  // stuck detection
  if (moved < speed * dt * 0.25) { g.stuckT += dt; if (g.stuckT > 0.8) { g.stuckT = 0; const end = g.pathEnd || g.path[g.path.length - 1]; if (!setPath(g, end.x, end.y)) g.path = null; nudgeOut(g); } }
  else g.stuckT = Math.max(0, g.stuckT - dt);
  return false;
}
function nudgeOut(g) {
  // tiny push toward the centre of the current tile to free a guard from a corner
  const cx = (Math.floor(g.x / T) + 0.5) * T, cy = (Math.floor(g.y / T) + 0.5) * T;
  moveCircle(g, (cx - g.x) * 0.5, (cy - g.y) * 0.5, 'g', false);
}
function turnTo(g, a, rate) { const d = angDiff(g.face, a); g.face += clamp(d, -rate, rate); }
function setIcon(g, icon) { if (g.icon !== icon) { g.icon = icon; g.iconT = 0; } }
function startSus(g, x, y, fromSight) {
  if (g.ko || g.state === 'alert') return;
  const was = g.state;
  g.state = 'sus'; g.target = { x, y }; g.susT = 0; g.waitT = 0; g.lookT = 0;
  setPath(g, x, y);
  setIcon(g, '?');
  if (was !== 'sus' && was !== 'search' && (g.visible || g.sensed)) Audio.play('sus');
}
function startAlert(g, x, y) {
  if (g.ko) return;
  const was = g.state;
  g.state = 'alert'; g.lastKnown = { x, y }; g.lostT = 0; g.meter = 1; g.repathT = 0;
  setIcon(g, '!');
  if (was !== 'alert') {
    Audio.play('alert'); g.flash = 0.4;
    if (G.mode === 'play') { G.spotted++; G.seen = true; }
    if (!g.radioed) { g.radioT = 1.1; g.radioed = true; }
    showHint('spotted', 'Spotted!', 'Break line of sight and hide. Run, use smoke, or slip into a vent. Guards that lose you will search the area.', 'warn');
  }
}
function startSearch(g, x, y) {
  if (g.ko) return;
  g.state = 'search'; g.lastKnown = { x, y };
  const pts = reachableTiles(Math.floor(x / T), Math.floor(y / T), 7);
  shuffle(pts);
  g.searchPts = [{ x, y }];
  for (const q of pts) {
    if (g.searchPts.length >= 4) break;
    const px = (q[0] + 0.5) * T, py = (q[1] + 0.5) * T;
    if (g.searchPts.every(s => dist(s.x, s.y, px, py) > T * 3)) g.searchPts.push({ x: px, y: py });
  }
  g.waitT = 0; g.path = null;
  setIcon(g, '?');
}
function returnToPatrol(g) {
  g.sawHide = false;
  g.state = 'patrol'; g.path = null; g.radioed = false; g.meter = Math.min(g.meter, 0.2);
  setIcon(g, null);
  if (g.wps.length) { g.wpI = g.wpI % g.wps.length; }
}
function guardVision(g) { const v = GV[g.state] || GV.patrol; return { range: v[0] * T, half: v[1] }; }

function canSeePlayer(g, p) {
  if (p.cloakT > 0 || p.inVent || p.hidden || G.mode !== 'play') return 0;
  const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy);
  const lit = Math.min(1, p.light * 1.25);
  const { range: baseR, half } = guardVision(g);
  let range = baseR * (0.52 + 0.48 * lit) * (p.crouch ? 0.82 : 1) * (p.moving && p.run ? 1.12 : 1);
  if (p.carry) range *= 1.15;
  const close = d < T * 1.15 && !p.crouch;
  if (d > range && !close) return 0;
  if (!close && Math.abs(angDiff(g.face, Math.atan2(dy, dx))) > half) return 0;
  if (!lineOfSight(g.x, g.y, p.x, p.y)) return 0;
  const stateMul = g.state === 'alert' ? 6 : g.state === 'search' ? 1.7 : g.state === 'sus' ? 1.4 : 1;
  const heatMul = 1 + G.heat * 0.22;
  const lvlMul = G.def.detect || 1;
  let rate = 0.95 * (1.7 - 1.25 * Math.min(1, d / range)) * (0.32 + 0.68 * lit) * (p.crouch ? 0.62 : 1) * (p.moving ? (p.run ? 1.6 : 1) : 0.7) * stateMul * heatMul * lvlMul;
  if (close) rate = Math.max(rate, 1.6);
  return rate;
}

function updateGuard(g, dt) {
  if (g.ko) { g.koAnim = Math.min(1, g.koAnim + dt * 4); return; }
  if (g.stunT > 0) { g.stunT -= dt; g.speed = 0; g.meter = 0; return; }
  const p = G.player;
  g.iconT += dt; g.flash = Math.max(0, g.flash - dt);
  // ---- perception: player ----
  const rate = canSeePlayer(g, p);
  if (rate > 0) {
    g.seenPlayer = true;
    if (g.state === 'alert') { g.lastKnown = { x: p.x, y: p.y }; g.lostT = 0; }
    else {
      g.meter = Math.min(1, g.meter + rate * dt);
      if (g.meter >= 0.5 && G.mode === 'play') G.seen = true;
      if (g.meter >= 1) startAlert(g, p.x, p.y);
      else if (g.meter >= 0.42 && g.state !== 'sus' && g.state !== 'search') startSus(g, p.x, p.y, true);
      else if (g.state === 'sus' || g.state === 'search') { if (g.meter > 0.3) { g.target = { x: p.x, y: p.y }; if (g.state === 'search') { g.state = 'sus'; g.susT = 0; } if ((g.repathT -= dt) <= 0) { setPath(g, p.x, p.y); g.repathT = 0.5; } } }
      // turn toward the glimpse
      if (g.meter > 0.2) turnTo(g, Math.atan2(p.y - g.y, p.x - g.x), dt * 3);
    }
  } else if (g.state !== 'alert') g.meter = Math.max(0, g.meter - dt * 0.22);

  // ---- perception: bodies ----
  if (G.mode === 'play' && g.state !== 'alert') {
    for (const b of G.guards) {
      if (!b.ko || b.found || b.carried || b.stashed) continue;
      const d = dist(g.x, g.y, b.x, b.y);
      if (d > T * 6.5) continue;
      if (Math.abs(angDiff(g.face, Math.atan2(b.y - g.y, b.x - g.x))) > 0.8 && d > T * 1.2) continue;
      if (!lineOfSight(g.x, g.y, b.x, b.y)) continue;
      b.found = true; G.bodiesFound++;
      setIcon(g, '!'); Audio.play('alert'); g.flash = 0.4;
      startSearch(g, b.x, b.y); g.radioT = 1.2; g.radioed = true; g.bodyAlarm = true;
      showHint('bodyfound', 'Body found', 'Guards who find a knocked-out guard raise the alarm. Drag bodies into dark corners with E.', 'warn');
      break;
    }
  }
  // radio call raises heat
  if (g.radioT > 0) { g.radioT -= dt; if (g.radioT <= 0) { raiseHeat(g.bodyAlarm ? 'A guard found a body!' : 'A guard radioed it in!', g.lastKnown ? g.lastKnown.x : p.x, g.lastKnown ? g.lastKnown.y : p.y); g.bodyAlarm = false; } }

  const heatSpd = 1 + G.heat * 0.07;
  switch (g.state) {
    case 'patrol': {
      setIcon(g, null);
      if (g.wps.length === 1 && g.looks) {
        const wp = g.wps[0];
        if (dist(g.x, g.y, wp.x, wp.y) > 6) { if (!g.path) setPath(g, wp.x, wp.y); followPath(g, 58 * heatSpd, dt); }
        else {
          g.speed = 0; g.lookT -= dt;
          if (g.lookT <= 0) { g.lookI = (g.lookI + 1) % g.looks.length; g.lookT = 2.6 + R() * 1.5; }
          turnTo(g, g.looks[g.lookI], dt * 2.2);
        }
        break;
      }
      if (g.waitT > 0) {
        g.waitT -= dt; g.speed = 0;
        g.lookT += dt;
        turnTo(g, g.lookBase + Math.sin(g.lookT * 1.6) * 0.75, dt * 2.5);
        if (g.waitT <= 0) { g.wpI = (g.wpI + 1) % g.wps.length; g.path = null; }
        break;
      }
      const wp = g.wps[g.wpI];
      if (!g.path) { if (!setPath(g, wp.x, wp.y)) { g.waitT = 1; break; } }
      if (followPath(g, 58 * heatSpd * (g.reinf ? 1.15 : 1), dt)) { g.waitT = 1.1 + R() * 1.4; g.lookBase = g.face; g.lookT = 0; }
      break;
    }
    case 'sus': {
      g.susT += dt;
      if (g.path) { followPath(g, 74 * heatSpd, dt); }
      else {
        g.speed = 0; g.lookT += dt;
        turnTo(g, (g.lookBase = g.lookBase || g.face) + Math.sin(g.lookT * 2) * 1.2, dt * 3);
        if (g.lookT > 2.6) { g.lookBase = 0; if (G.heat > 0 || g.meter > 0.3) startSearch(g, g.target.x, g.target.y); else { returnToPatrol(g); } }
      }
      if (g.susT > 14) returnToPatrol(g);
      break;
    }
    case 'alert': {
      g.repathT -= dt;
      if (rate > 0) {
        // direct chase when we can see the player
        const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy);
        if (walkLine(g.x, g.y, p.x, p.y, g.r - 1)) {
          g.path = null; const sp = 132 * heatSpd * dt;
          const ox = g.x, oy = g.y;
          moveCircle(g, dx / d * Math.min(d - 2, sp), dy / d * Math.min(d - 2, sp), 'g', false);
          g.speed = Math.hypot(g.x - ox, g.y - oy) / dt; g.walkA += g.speed * dt * 0.15;
          turnTo(g, Math.atan2(dy, dx), dt * 12);
        } else { if (g.repathT <= 0 || !g.path) { setPath(g, p.x, p.y); g.repathT = 0.35; } followPath(g, 132 * heatSpd, dt); }
        // catching
        if (d < g.r + p.r + 7 && G.mode === 'play') {
          p.catchT += dt * 2;
          if (p.catchT > 1.1) bustPlayer(g);
        }
      } else {
        g.lostT += dt;
        // they watched you climb into the locker
        if (p.hidden && g.sawHide) { g.lastKnown = { x: p.x, y: p.y }; g.lostT = 0; if (dist(g.x, g.y, p.x, p.y) < T * 1.1) { p.hidden = null; bustPlayer(g); return; } }
        if (g.repathT <= 0 || !g.path) { setPath(g, g.lastKnown.x, g.lastKnown.y); g.repathT = 1.5; }
        const arrived = followPath(g, 125 * heatSpd, dt);
        if ((arrived && dist(g.x, g.y, g.lastKnown.x, g.lastKnown.y) < T) || g.lostT > 5) { startSearch(g, g.lastKnown.x, g.lastKnown.y); g.meter = 0.6; }
      }
      break;
    }
    case 'search': {
      if (g.waitT > 0) {
        g.waitT -= dt; g.speed = 0; g.lookT += dt;
        turnTo(g, g.lookBase + Math.sin(g.lookT * 2.4) * 1.3, dt * 3.5);
        if (g.waitT <= 0) { g.searchPts.shift(); g.path = null; }
        break;
      }
      if (!g.searchPts.length) { returnToPatrol(g); break; }
      const s = g.searchPts[0];
      if (!g.path) { if (!setPath(g, s.x, s.y)) { g.searchPts.shift(); break; } }
      if (followPath(g, 84 * heatSpd, dt)) { g.waitT = 1.2 + R() * 0.8; g.lookBase = g.face; g.lookT = 0; }
      break;
    }
  }
  // footsteps
  if (g.speed > 10) {
    g.stepT -= dt * g.speed / 60;
    if (g.stepT <= 0) { g.stepT = 0.55; if (g.visible || g.sensed) { const d = dist(g.x, g.y, p.x, p.y); if (d < T * 9) Audio.play('gstep', clamp(1.4 - d / (T * 7), 0.15, 1.2) * (g.state === 'alert' ? 1.8 : 1)); } }
  }
}
function hearNoise(x, y, r, fromPlayer) {
  if (G.mode !== 'play' && fromPlayer) return;
  for (const g of G.guards) {
    if (g.ko) continue;
    let d = dist(g.x, g.y, x, y);
    if (d > r) continue;
    if (!lineOfSight(g.x, g.y, x, y, true)) d *= 1.5;
    if (d > r) continue;
    if (g.state === 'alert') { if (fromPlayer) { g.lastKnown = { x, y }; g.lostT = Math.min(g.lostT, 1); } continue; }
    g.meter = Math.max(g.meter, 0.25);
    if (g.state === 'search') { g.searchPts.unshift({ x, y }); g.path = null; g.waitT = 0; continue; }
    startSus(g, x, y, false);
  }
}
function bustPlayer(g) {
  if (G.over) return;
  Audio.play('busted'); shake(12); G.flash = 0.6; G.flashColor = '#ff2a3a';
  endMission(false, 'BUSTED');
}

/* ---------- cameras, lasers, doors ---------- */
function updateCams(dt) {
  const p = G.player;
  for (const c of W.cams) {
    c.disabledT = Math.max(0, c.disabledT - dt);
    c.trippedT = Math.max(0, c.trippedT - dt);
    if (c.off || c.disabledT > 0) { c.meter = 0; continue; }
    // sees player?
    let rate = 0;
    if (p.cloakT <= 0 && !p.inVent && !p.hidden && G.mode === 'play') {
      const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
      const range = 7.5 * T * (0.6 + 0.4 * Math.min(1, p.light * 1.25));
      if (d < range && Math.abs(angDiff(c.ang, Math.atan2(dy, dx))) < 0.45 && lineOfSight(c.x, c.y, p.x, p.y)) {
        rate = 1.25 * (1.6 - 1.1 * d / range) * (0.4 + 0.6 * Math.min(1, p.light * 1.25)) * (p.moving ? (p.run ? 1.5 : 1) : 0.55) * (p.crouch ? 0.75 : 1) * (1 + G.heat * 0.2) * (G.def.detect || 1);
      }
    }
    if (rate > 0) {
      c.meter = Math.min(1, c.meter + rate * dt);
      if (c.meter > 0.5) G.seen = true;
      turnTo(c, Math.atan2(p.y - c.y, p.x - c.x), dt * 1.6);
      const off = angDiff(c.base, c.ang); if (Math.abs(off) > 1.4) c.ang = c.base + Math.sign(off) * 1.4;
      if (c.meter >= 1 && c.trippedT <= 0) {
        c.trippedT = 5; c.meter = 0.6;
        G.spotted++; Audio.play('alert');
        raiseHeat('A camera spotted you!', p.x, p.y);
        alertNearest(p.x, p.y, 2);
        showHint('camtrip', 'Camera alarm', 'Cameras call the nearest guards to where they saw you. EMP them or hack a security terminal.', 'warn');
      }
    } else {
      c.meter = Math.max(0, c.meter - dt * 0.3);
      if (c.trippedT <= 0) { c.phase += dt * (G.def.camSpeed || 0.75); const tgt = c.base + Math.sin(c.phase) * c.sweep; turnTo(c, tgt, dt * 1.2); }
    }
  }
}
function alertNearest(x, y, n) {
  const gs = G.guards.filter(g => !g.ko && g.state !== 'alert').sort((a, b) => dist(a.x, a.y, x, y) - dist(b.x, b.y, x, y));
  for (let i = 0; i < Math.min(n, gs.length); i++) { const g = gs[i]; g.radioed = true; g.state = 'alert'; g.lastKnown = { x, y }; g.lostT = 2.5; g.repathT = 0; setIcon(g, '!'); }
}
function laserOn(l) {
  if (l.off || l.disabledT > 0) return false;
  if (l.always) return true;
  const per = G.def.laser || [2.4, 1.6];
  const cyc = per[0] + per[1];
  return ((G.t + l.phase * cyc) % cyc) < per[0];
}
function updateLasers(dt) {
  const p = G.player;
  for (const l of W.lasers) {
    l.disabledT = Math.max(0, l.disabledT - dt);
    l.cool = Math.max(0, (l.cool || 0) - dt);
    const on = laserOn(l);
    if (on && !l.on && dist(l.x, l.y, p.x, p.y) < T * 6) Audio.play('tick');
    l.on = on;
    if (!on || G.mode !== 'play' || l.cool > 0) continue;
    const hit = l.horiz ? (Math.abs(p.y - l.y) < p.r * 0.9 && Math.abs(p.x - l.x) < T / 2 + p.r - 1) : (Math.abs(p.x - l.x) < p.r * 0.9 && Math.abs(p.y - l.y) < T / 2 + p.r - 1);
    if (hit) {
      // trip the whole beam line
      for (const o of W.lasers) if (o.horiz === l.horiz && (l.horiz ? o.ty === l.ty : o.tx === l.tx) && dist(o.x, o.y, l.x, l.y) < T * 6) o.cool = 4;
      Audio.play('laser'); G.spotted++; G.seen = true;
      spawnParts(p.x, p.y, 16, '#ff3ccf', 160, 0.5);
      raiseHeat('Laser grid tripped!', p.x, p.y);
      alertNearest(p.x, p.y, 2);
    }
  }
}
function updateDoors(dt) {
  const p = G.player;
  for (const d of W.doors) {
    let want = false;
    const blocked = d.sealed;
    if (!blocked) {
      if (dist(p.x, p.y, d.x, d.y) < T * 1.2 && G.mode === 'play') {
        if (d.kind === TL.KEYDOOR) want = G.hasKey; else if (d.kind === TL.LOCKDOOR) want = !d.locked; else want = true;
      }
      if (!want) for (const g of G.guards) if (!g.ko && dist(g.x, g.y, d.x, d.y) < T * 1.15) { want = true; break; }
      if (!want && p.carry && dist(p.x, p.y, d.x, d.y) < T * 1.3) want = d.kind === TL.DOOR || (d.kind === TL.KEYDOOR && G.hasKey) || (d.kind === TL.LOCKDOOR && !d.locked);
    }
    // never close on someone standing in the doorway
    if (!want && d.open > 0.3) {
      const occ = (e) => Math.abs(e.x - d.x) < T / 2 + e.r && Math.abs(e.y - d.y) < T / 2 + e.r;
      if (occ(p)) want = !blocked || true;
      for (const g of G.guards) if (!g.ko && occ(g)) want = true;
    }
    const prev = d.open;
    d.open = clamp(d.open + (want ? dt * 9 : -dt * 4), 0, 1);
    if (prev === 0 && d.open > 0 && dist(p.x, p.y, d.x, d.y) < T * 8) Audio.play('door');
  }
}

/* ---------- player ---------- */
function pickTime() { return UPGRADES.lockpick.vals[save.upgrades.lockpick]; }
function updatePlayer(dt) {
  const p = G.player;
  p.anim += dt;
  p.cloakT = Math.max(0, p.cloakT - dt);
  if (p.cloakT > 0 && p.cloakT - dt <= 0) Audio.play('uncloak');
  p.catchT = Math.max(0, p.catchT - dt);
  p.actT = Math.max(0, p.actT - dt);
  p.lockMsgT = Math.max(0, p.lockMsgT - dt); p.ventMsgT = Math.max(0, p.ventMsgT - dt);
  let mv = Input.moveVec();
  if (p.hidden) { p.moving = p.run = false; p.vis = 0; p.light = 0; if (mv.mag > 0.4 && p.anim - p.hideT > 0.5) leaveLocker(); else return; }
  const busy = G.hack || p.actT > 0;
  G.whistleCD = Math.max(0, G.whistleCD - dt);
  if (!busy && G.whistleCD <= 0 && Input.hit('KeyX', 'whistle')) { G.whistleCD = 3.5; Audio.play('whistle'); ring(p.x, p.y, T * 6.5, 'rgba(255,200,0,', 0.8); hearNoise(p.x, p.y, T * 6.5, true); }
  // crouch toggle
  if (!busy && Input.hit('KeyC', 'crouch')) toggleCrouch();
  const holdCtrl = Input.down('ControlLeft', 'ControlRight');
  if (holdCtrl && !p.crouch && !p.ctrlHeld) { p.crouch = true; p.ctrlHeld = true; }
  if (!holdCtrl && p.ctrlHeld) { p.ctrlHeld = false; if (!overlapsSolid(p.x, p.y, p.r, 'p', false)) p.crouch = false; }
  p.inVent = tileAt(Math.floor(p.x / T), Math.floor(p.y / T)) === TL.VENT;
  let speed = 0;
  p.moving = false; p.run = false;
  if (!busy && mv.mag > 0) {
    p.run = mv.run && !p.crouch && !p.carry;
    speed = p.carry ? (p.crouch ? 42 : 62) : p.crouch ? 58 : p.run ? 168 : 96;
    if (p.inVent) speed = 64;
    speed *= Math.max(0.35, mv.mag);
    const ox = p.x, oy = p.y;
    // vents only fit a crouching thief (no bodies)
    const ventSolidCrouch = p.crouch && !p.carry;
    moveCircle(p, mv.x * speed * dt, mv.y * speed * dt, 'p', ventSolidCrouch);
    const moved = Math.hypot(p.x - ox, p.y - oy);
    p.moving = moved > speed * dt * 0.2;
    turnTo(p, Math.atan2(mv.y, mv.x), dt * 14);
    if (!p.moving) p.run = false;
    // bump feedback for vents and locked doors
    if (!p.moving) {
      const fx = Math.floor((p.x + mv.x * (p.r + 4)) / T), fy = Math.floor((p.y + mv.y * (p.r + 4)) / T);
      const t = tileAt(fx, fy);
      if (t === TL.VENT && !ventSolidCrouch && p.ventMsgT <= 0) { p.ventMsgT = 3; showHint('vent', 'Vent', p.carry ? 'You cannot drag a body through a vent.' : 'Crouch (C / Ctrl) to crawl into vents. Guards can not follow you inside.', '', true); }
      const d = doorAt(fx, fy);
      if (d && p.lockMsgT <= 0) {
        if (d.sealed) { p.lockMsgT = 2.5; toast('Sealed', 'Blast door is in lockdown. Lower your heat or hack a lockdown terminal.', 'warn'); Audio.play('denied'); }
        else if (d.kind === TL.KEYDOOR && !G.hasKey) { p.lockMsgT = 2.5; toast('Keycard door', 'Find the keycard on this level to open it.', 'warn'); Audio.play('denied'); }
      }
    }
  }
  p.light = lightAtPos(p.x, p.y);
  // footsteps & noise
  if (p.moving) {
    p.stepT -= dt * speed / 70;
    if (p.stepT <= 0) {
      p.stepT = 0.42;
      const shoes = UPGRADES.shoes.vals[save.upgrades.shoes];
      if (p.inVent) { Audio.play('step', 0.4); }
      else if (p.run) { const r = T * 5.2 * shoes; Audio.play('run', 1); ring(p.x, p.y, r, 'rgba(255,60,207,', 0.6); hearNoise(p.x, p.y, r, true); }
      else if (!p.crouch) { const r = T * 1.6 * shoes; Audio.play('step', 0.7); if (r > T * 0.8) { ring(p.x, p.y, r, 'rgba(43,196,255,', 0.5); hearNoise(p.x, p.y, r, true); } }
      else Audio.play('step', 0.25);
    }
  }
  // carried body follows
  if (p.carry) {
    const b = p.carry, bx = p.x - Math.cos(p.face) * 16, by = p.y - Math.sin(p.face) * 16;
    b.x = lerp(b.x, bx, Math.min(1, dt * 10)); b.y = lerp(b.y, by, Math.min(1, dt * 10)); b.face = p.face + Math.PI;
    if (p.moving && R() < dt * 2) Audio.play('drag');
  }
  // visibility indicator (how exposed is the player right now)
  let vis = Math.min(1, p.light * 1.25) * (p.crouch ? 0.65 : 1) * (p.moving ? (p.run ? 1.3 : 1) : 0.8);
  if (p.cloakT > 0 || p.inVent || p.hidden) vis = 0;
  p.vis = lerp(p.vis, clamp(vis, 0, 1), Math.min(1, dt * 8));
  // pickups
  if (W.keycard && !W.keycard.taken && dist(p.x, p.y, W.keycard.x, W.keycard.y) < T * 0.7) {
    W.keycard.taken = true; G.hasKey = true; Audio.play('key'); popup(p.x, p.y - 20, 'KEYCARD', '#2bc4ff'); spawnParts(W.keycard.x, W.keycard.y, 14, '#2bc4ff', 90);
    showHint('keycard', 'Keycard', 'Keycard doors (cyan) now open for you.', 'good', true);
  }
  for (const l of W.loot) if (!l.taken && dist(p.x, p.y, l.x, l.y) < T * 0.7) {
    l.taken = true; G.loot += l.value; G.lootCount++; Audio.play('cash'); popup(l.x, l.y - 14, '+' + fmtCash(l.value), '#ffc800'); spawnParts(l.x, l.y, 12, '#ffc800', 100, 0.6);
  }
  // extraction
  if (G.mode === 'play' && !G.over) {
    const onX = W.exits.some(e => Math.abs(e.x - p.x) < T * 0.6 && Math.abs(e.y - p.y) < T * 0.6);
    if (onX) {
      if (G.hasMain) { if (p.carry) dropBody(); endMission(true); }
      else if (!G.xMsg) { G.xMsg = true; toast('Extraction van', 'Crack the vault first. Then come back here to escape.', ''); }
    } else G.xMsg = false;
  }
  // lockpicking (hold interact)
  const holding = Input.down('KeyE') || Input.touchBtns.interact;
  if (p.pick) {
    const tgt = p.pick;
    if (!holding || p.moving || G.hack || dist(p.x, p.y, tgt.x, tgt.y) > T * 1.5) { p.pick = null; }
    else {
      tgt.pick = Math.min(1, tgt.pick + dt / pickTime());
      if (R() < dt * 12) Audio.play('pick');
      if (tgt.pick >= 1) {
        p.pick = null;
        if (tgt.kind === TL.LOCKDOOR) { tgt.locked = false; Audio.play('unlock'); popup(tgt.x, tgt.y - 16, 'UNLOCKED', '#39ff7a'); }
        else { tgt.done = true; G.loot += tgt.value; G.lootCount++; Audio.play('cash'); Audio.play('unlock'); popup(tgt.x, tgt.y - 16, '+' + fmtCash(tgt.value), '#ffc800', 20); spawnParts(tgt.x, tgt.y, 24, '#ffc800', 140, 0.8); shake(2); }
      }
    }
  }
}
function enterLocker(l) {
  const p = G.player;
  for (const g of G.guards) if (!g.ko && g.state === 'alert' && canSeePlayer(g, p) > 0) g.sawHide = true;
  if (G.guards.some(g => g.sawHide)) toast('They saw you!', 'A guard watched you climb in. Get out of there!', 'warn');
  p.hidden = l; p.x = l.x; p.y = l.y; p.face = Math.PI / 2; p.hideT = p.anim; p.crouch = false; p.moving = false; p.pick = null; Audio.play('door');
  showHint('locker', 'Hidden', 'Nobody can see you in a locker, unless they watched you climb in. Move or press E to get out.', 'good');
}
function leaveLocker() { const p = G.player; if (!p.hidden) return; p.hidden = null; p.y += 4; Audio.play('door'); }
function toggleCrouch() {
  const p = G.player;
  if (p.crouch) { if (overlapsSolid(p.x, p.y, p.r, 'p', false)) { toast('Vent', 'No room to stand up in here.', ''); return; } p.crouch = false; }
  else p.crouch = true;
}
function dropBody() {
  const p = G.player; if (!p.carry) return;
  p.carry.carried = false;
  // make sure the body rests on a floor tile
  const b = p.carry; const tx = Math.floor(b.x / T), ty = Math.floor(b.y / T);
  if (tileAt(tx, ty) !== TL.FLOOR) { b.x = p.x; b.y = p.y; }
  p.carry = null; Audio.play('drag');
}

/* ---------- interaction ---------- */
function findInteract() {
  const p = G.player;
  if (G.hack || p.actT > 0) return null;
  const near = (o, r = T * 1.25) => dist(p.x, p.y, o.x, o.y) < r;
  if (p.hidden) return { kind: 'leave', text: 'Climb out' };
  const lk = W.lockers.find(l => !l.full && near(l, T * 1.1));
  if (p.carry) return lk ? { kind: 'stash', text: 'Stash body in locker', target: lk } : { kind: 'drop', text: 'Drop body' };
  // hacking targets
  if (W.vault && !W.vault.open && near(W.vault, T * 1.35)) return { kind: 'vault', text: 'Hack the vault', target: W.vault };
  for (const t of W.terms) if (!t.done && near(t, T * 1.3)) return { kind: 'term', text: 'Hack terminal: ' + TERM_NAMES[t.effect], target: t };
  // takedown
  for (const g of G.guards) {
    if (g.ko || g.state === 'alert') continue;
    const d = dist(p.x, p.y, g.x, g.y);
    if (d > T * 1.35) continue;
    const behind = Math.abs(angDiff(g.face, Math.atan2(p.y - g.y, p.x - g.x))) > 1.75;
    if (g.heavy && !(g.stunT > 0)) { if (behind) showHint('heavy', 'Armoured guard', 'Too tough to knock out. Sneak past, lure them away with a whistle, or stun them with an EMP first.', 'warn'); continue; }
    if ((behind || g.stunT > 0) && lineOfSight(p.x, p.y, g.x, g.y, true)) return { kind: 'takedown', text: 'Takedown', target: g };
  }
  for (const s of W.safes) if (!s.done && near(s, T * 1.3)) return { kind: 'pick', text: 'Hold to crack safe', target: s };
  for (const d of W.doors) if (d.kind === TL.LOCKDOOR && d.locked && near(d, T * 1.3)) return { kind: 'pick', text: 'Hold to pick lock', target: d };
  for (const g of G.guards) if (g.ko && !g.carried && !g.stashed && near(g, T * 1.1)) return { kind: 'carry', text: 'Drag body', target: g };
  if (lk) return { kind: 'hide', text: 'Hide in locker', target: lk };
  return null;
}
const TERM_NAMES = { cams: 'Cameras off', lasers: 'Lasers off', recon: 'Guard tracker', blast: 'Lockdown override', lights: 'Lights out', vault: 'Vault bypass' };
function doInteract() {
  const it = G.prompt; if (!it) return;
  const p = G.player;
  switch (it.kind) {
    case 'drop': dropBody(); break;
    case 'hide': enterLocker(it.target); break;
    case 'leave': leaveLocker(); break;
    case 'stash': { const b = p.carry; b.carried = false; b.stashed = true; b.x = it.target.x; b.y = it.target.y; p.carry = null; it.target.full = true; Audio.play('door'); popup(it.target.x, it.target.y - 10, 'STASHED', '#39ff7a', 15); break; }
    case 'vault': startHack(it.target, 'vault'); break;
    case 'term': startHack(it.target, 'term'); break;
    case 'takedown': {
      const g = it.target;
      g.ko = true; g.state = 'ko'; g.meter = 0; g.icon = null; g.path = null; g.radioT = 0; g.koAnim = 0;
      p.actT = 0.45; G.takedowns++;
      Audio.play('takedown'); shake(5); G.slowmo = 0.18;
      spawnParts(g.x, g.y, 18, '#ffe14d', 150, 0.5); ring(g.x, g.y, T * 1.4, 'rgba(255,225,77,', 0.4);
      popup(g.x, g.y - 22, 'KO', '#ffe14d', 18);
      hearNoise(g.x, g.y, T * 1.6, true);
      showHint('body', 'Knocked out', 'Other guards will raise the alarm if they find the body. Press E next to it to drag it out of sight.', '');
      break;
    }
    case 'pick': p.pick = it.target; break;
    case 'carry': p.carry = it.target; it.target.carried = true; p.crouch = false; Audio.play('drag'); break;
  }
}

/* ---------- hacking minigame ---------- */
function hackParams(kind) {
  const d = G.diffIdx, assist = save.upgrades.hack;
  const n = d < 4 ? 3 : 4;
  let len = Math.min(7, 3 + Math.floor(d / 3));
  if (kind === 'term') len = Math.max(3, len - 1);
  const rounds = kind === 'vault' ? (d < 5 ? 1 : d < 10 ? 2 : 3) : 1;
  const flash = Math.max(0.24, 0.5 - d * 0.017) * (1 + assist * 0.1);
  return { n, len, rounds, flash, assist };
}
function startHack(target, kind) {
  const hp = hackParams(kind);
  if (kind === 'vault' && target.easy) { hp.rounds = Math.max(1, hp.rounds - 1); hp.len = Math.max(3, hp.len - 1); }
  G.hack = { target, kind, ...hp, round: 0, seq: [], idx: 0, phase: 'show', t: -0.35, timeLeft: 0, timeMax: 0, cursor: Math.floor(hp.n * hp.n / 2), glow: new Float32Array(hp.n * hp.n), rects: [], fails: 0, anim: 0 };
  newHackRound();
  clearToasts();
  showHint('hack', 'Hacking', 'Watch the nodes light up, then repeat the sequence. Click/tap nodes, use number keys 1-9 on 3x3 grids, or move with WASD/arrows and press Space/E. Esc cancels. Mistakes make noise!', '');
}
function newHackRound() {
  const h = G.hack, N = h.n * h.n;
  h.seq = []; let last = -1;
  for (let i = 0; i < h.len + h.round; i++) { let k; do k = Math.floor(R() * N); while (k === last); h.seq.push(k); last = k; }
  h.idx = 0; h.phase = 'show'; h.t = -0.45; h.showI = -1;
}
function updateHack(dt) {
  const h = G.hack; if (!h) return;
  h.anim += dt;
  for (let i = 0; i < h.glow.length; i++) h.glow[i] = Math.max(0, h.glow[i] - dt * 3.2);
  if (Input.hit('Escape')) { cancelHack(); return; }
  if (h.phase === 'show') {
    h.t += dt;
    const per = h.flash + 0.13;
    const i = Math.floor(h.t / per);
    if (h.t >= 0 && i !== h.showI && i < h.seq.length) { h.showI = i; h.glow[h.seq[i]] = 1.15; Audio.play('node', h.seq[i] * 2); }
    if (h.t > per * h.seq.length + 0.1) { h.phase = 'input'; h.timeMax = h.timeLeft = h.seq.length * 0.95 + 2 + h.assist * 0.9; }
  } else if (h.phase === 'input') {
    h.timeLeft -= dt;
    if (h.timeLeft <= 0) { hackFail(); return; }
    const n = h.n;
    let cx = h.cursor % n, cy = Math.floor(h.cursor / n);
    if (Input.hit('KeyA', 'ArrowLeft')) cx = (cx + n - 1) % n;
    if (Input.hit('KeyD', 'ArrowRight')) cx = (cx + 1) % n;
    if (Input.hit('KeyW', 'ArrowUp')) cy = (cy + n - 1) % n;
    if (Input.hit('KeyS', 'ArrowDown')) cy = (cy + 1) % n;
    h.cursor = cy * n + cx;
    if (Input.hit('Space', 'Enter', 'KeyE', 'NumpadEnter')) hackPress(h.cursor);
    if (n === 3) for (let k = 1; k <= 9; k++) if (Input.hit('Digit' + k, 'Numpad' + k)) hackPress(k - 1);
  } else if (h.phase === 'fail' || h.phase === 'next') {
    h.t += dt;
    if (h.t > 0.9) newHackRound();
  } else if (h.phase === 'ok') {
    h.t += dt;
    if (h.t > 0.55) finishHack();
  }
}
function hackPress(k) {
  const h = G.hack; if (!h || h.phase !== 'input') return;
  h.cursor = k;
  if (h.seq[h.idx] === k) {
    h.glow[k] = 1; Audio.play('node', k * 2 + 1); h.idx++;
    if (h.idx >= h.seq.length) {
      h.round++;
      if (h.round >= h.rounds) { h.phase = 'ok'; h.t = 0; Audio.play('hackok'); }
      else { h.phase = 'next'; h.t = 0; Audio.play('hackok'); }
    }
  } else hackFail();
}
function hackFail() {
  const h = G.hack;
  h.phase = 'fail'; h.t = 0; h.fails++;
  Audio.play('hackfail'); shake(4);
  ring(h.target.x, h.target.y, T * 4.5, 'rgba(255,77,94,', 0.7);
  hearNoise(h.target.x, h.target.y, T * 4.5, true);
}
function cancelHack() { if (G.hack) { G.hack = null; Audio.play('back'); } }
function finishHack() {
  clearToasts();
  const h = G.hack; G.hack = null;
  const t = h.target;
  if (h.kind === 'vault') {
    t.open = true; t.looted = true; G.hasMain = true;
    Audio.play('vault'); shake(6); G.flash = 0.3; G.flashColor = '#ffc800';
    spawnParts(t.x, t.y, 40, '#ffc800', 200, 1.1, 3); spawnParts(t.x, t.y, 20, '#ffffff', 120, 0.8, 2);
    popup(t.x, t.y - 24, 'MAIN TARGET +' + fmtCash(G.def.pay), '#ffc800', 22, 2);
    banner('VAULT CRACKED', '#ffc800', 'Get to the extraction van!');
    { const p = G.player, e = W.exits[0]; if (e) { let n = 30; const q = Path.find(Math.floor(p.x / T), Math.floor(p.y / T), e.tx, e.ty); if (q) n = q.length; const s = Math.round(9 + n * T / 96 * 1.35); G.getaway = { t: s, max: s }; } }
  } else {
    t.done = true; Audio.play('unlock');
    popup(t.x, t.y - 20, TERM_NAMES[t.effect].toUpperCase(), '#39ff7a', 16);
    applyTerminal(t.effect);
  }
}
function applyTerminal(effect) {
  switch (effect) {
    case 'cams': for (const c of W.cams) c.off = true; toast('Cameras offline', 'Every camera on this level is now off.', 'good'); break;
    case 'lasers': for (const l of W.lasers) l.off = true; toast('Lasers offline', 'All laser grids are disabled.', 'good'); break;
    case 'recon': G.recon = true; toast('Guard tracker', 'All guards now show on your map and through walls.', 'good'); break;
    case 'blast': G.blastOverride = true; sealBlast(false); toast('Lockdown override', 'Blast doors can no longer seal.', 'good'); break;
    case 'lights': for (const l of W.lights) l.alive = false; computeLights(); Audio.play('glass'); toast('Lights out', 'The whole floor just went dark.', 'good'); break;
    case 'vault': if (W.vault) W.vault.easy = true; toast('Vault bypass', 'The vault hack is now shorter.', 'good'); break;
  }
}

/* ---------- gadgets ---------- */
function aimPoint() {
  const p = G.player;
  if (Input.lastDevice === 'mouse' && Input.mouse.used) { const w = Render.screenToWorld(Input.mouse.x, Input.mouse.y); return w; }
  if (G.touchAim) { const a = G.touchAim; G.touchAim = null; return a; }
  return { x: p.x + Math.cos(p.face) * T * 4.5, y: p.y + Math.sin(p.face) * T * 4.5 };
}
function useGadget(slot, aimOverride) {
  const gd = G.gadgets[slot]; const p = G.player;
  if (!gd || G.hack || p.actT > 0) return;
  const def = GADGETS[gd.id];
  if (gd.id === 'cloak') {
    if (gd.cd > 0) { Audio.play('denied'); return; }
    p.cloakT = def.dur[gd.lv]; gd.cd = def.cd[gd.lv]; Audio.play('cloak'); spawnParts(p.x, p.y, 20, '#ff3ccf', 90, 0.6);
    for (const g of G.guards) if (g.state === 'alert' && !g.ko) { g.lostT = Math.max(g.lostT, 3); }
    return;
  }
  if (gd.charges <= 0) { Audio.play('denied'); toast(def.name, 'Out of charges for this job.', 'warn'); return; }
  const a = aimOverride || aimPoint();
  if (gd.id === 'dart') {
    // find a live light near the aim line
    const ang = Math.atan2(a.y - p.y, a.x - p.x);
    let best = null, bs = 1e9;
    for (const L of W.lights) {
      if (!L.alive) continue;
      const d = dist(p.x, p.y, L.x, L.y); if (d > T * 10) continue;
      const da = Math.abs(angDiff(ang, Math.atan2(L.y - p.y, L.x - p.x)));
      const toAim = dist(a.x, a.y, L.x, L.y);
      const score = Math.min(da * 3, toAim / T * 0.6);
      if ((da < 0.5 || toAim < T * 1.5) && score < bs && lineOfSight(p.x, p.y, L.x, L.y, true)) { bs = score; best = L; }
    }
    if (!best) { toast('Shock Dart', 'Aim at a ceiling light in view (within 10 tiles).', 'warn'); Audio.play('denied'); return; }
    gd.charges--; Audio.play('dart');
    G.dart = { x0: p.x, y0: p.y, x1: best.x, y1: best.y, t: 0 };
    best.alive = false;
    setTimeout(() => { if (!G || !W) return; computeLights(); Audio.play('glass'); spawnParts(best.x, best.y, 22, '#bff4ff', 150, 0.7, 2); hearNoise(best.x, best.y, T * 2.5, false); }, 90);
    showHint('dart', 'Light out', 'Dark areas make you much harder to spot. Watch the eye meter.', 'good');
    return;
  }
  // thrown gadgets
  let dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy) || 1;
  const maxD = T * 7; if (d > maxD) { dx *= maxD / d; dy *= maxD / d; d = maxD; }
  const hit = castRay(p.x, p.y, dx / d, dy / d, d, false, (tx, ty) => opaqueAt(tx, ty) || tileAt(tx, ty) === TL.WATER || tileAt(tx, ty) === TL.TERM || tileAt(tx, ty) === TL.SAFE);
  const L = Math.max(0, hit - 10);
  gd.charges--;
  G.thrown.push({ id: gd.id, lv: gd.lv, x0: p.x, y0: p.y, x1: p.x + dx / d * L, y1: p.y + dy / d * L, t: 0, dur: 0.3 + L / 900 });
  Audio.play('throw');
}
function landGadget(o) {
  const def = GADGETS[o.id], x = o.x1, y = o.y1, dur = def.dur[o.lv];
  Audio.play('land');
  if (o.id === 'emp') {
    Audio.play('emp'); shake(4); ring(x, y, T * 3.6, 'rgba(43,196,255,', 0.6); spawnParts(x, y, 30, '#2bc4ff', 220, 0.6, 2, { kind: 1 });
    let lit = false;
    for (const g of G.guards) if (!g.ko && g.heavy && dist(g.x, g.y, x, y) < T * 3.6) { g.stunT = dur * 0.8; g.state = 'patrol'; g.icon = null; g.path = null; g.radioT = 0; g.meter = 0; }
    for (const c of W.cams) if (dist(c.x, c.y, x, y) < T * 3.6) { c.disabledT = dur; c.meter = 0; }
    for (const l of W.lasers) if (dist(l.x, l.y, x, y) < T * 3.6) l.disabledT = dur;
    for (const L of W.lights) if (L.alive && dist(L.x, L.y, x, y) < T * 3.6) { L.empT = dur; L.alive = false; L.emped = true; lit = true; }
    if (lit) computeLights();
    hearNoise(x, y, T * 3, false);
    showHint('emp', 'EMP', 'Cameras, lasers and lights in the blast are down for ' + dur + ' seconds.', 'good');
  } else if (o.id === 'decoy') {
    G.decoys.push({ x, y, t: dur, beepT: 0 });
  } else if (o.id === 'smoke') {
    Audio.play('smoke');
    G.smokes.push({ x, y, r: T * 2.5, t: dur, max: dur, puffT: 0 });
    spawnParts(x, y, 30, '#8aa0b5', 80, 1.2, 8, { glow: false, drag: 1.5 });
    for (const g of G.guards) if (!g.ko && g.state === 'alert' && dist(g.x, g.y, x, y) < T * 2.6) { g.lostT = 4; }
  }
}
function updateGadgets(dt) {
  for (const gd of G.gadgets) if (gd && gd.cd > 0) gd.cd = Math.max(0, gd.cd - dt);
  for (let i = G.thrown.length - 1; i >= 0; i--) {
    const o = G.thrown[i]; o.t += dt / o.dur;
    if (o.t >= 1) { G.thrown.splice(i, 1); landGadget(o); }
  }
  for (let i = G.decoys.length - 1; i >= 0; i--) {
    const d = G.decoys[i]; d.t -= dt; d.beepT -= dt;
    if (d.beepT <= 0) { d.beepT = 0.8; Audio.play('beep'); ring(d.x, d.y, T * 6, 'rgba(255,200,0,', 0.7); hearNoise(d.x, d.y, T * 6, false); }
    if (d.t <= 0) G.decoys.splice(i, 1);
  }
  for (let i = G.smokes.length - 1; i >= 0; i--) {
    const s = G.smokes[i]; s.t -= dt; s.puffT -= dt;
    if (s.puffT <= 0 && s.t > 0.5) { s.puffT = save.settings.reduce ? 0.35 : 0.12; const a = rnd(0, TAU), r = rnd(0, s.r * 0.8); spawnParts(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, 1, '#7d90a3', 12, 1.6, rnd(14, 22), { glow: false, drag: 0.6, kind: 2 }); }
    if (s.t <= 0) G.smokes.splice(i, 1);
  }
  // EMP'd lights come back
  let relit = false;
  for (const L of W.lights) if (L.emped) { L.empT -= dt; if (L.empT <= 0) { L.emped = false; L.alive = true; relit = true; } }
  if (relit) computeLights();
  if (G.dart) { G.dart.t += dt * 8; if (G.dart.t >= 1) G.dart = null; }
}

/* ---------- hints ---------- */
function showHint(key, title, text, cls = '', force = false) {
  if (G && G.mode !== 'play') return;
  if (!force && save.hints[key]) return;
  save.hints[key] = 1; saveDirty = true;
  toast(title, text, cls);
}
function hintScan() {
  const p = G.player, sn = (x, y) => W.seenNow[Math.floor(y / T) * W.w + Math.floor(x / T)] && dist(p.x, p.y, x, y) < T * 11;
  if (!save.hints.guard && G.guards.some(g => g.visible)) showHint('guard', 'Guards', 'Stay out of their vision cones. Cones turn yellow when they get suspicious and red when they spot you. Sneak up from behind and press E for a takedown.');
  else if (!save.hints.cam && W.cams.some(c => sn(c.x, c.y))) showHint('cam', 'Security camera', 'Cameras sweep back and forth and trigger an alarm if their meter fills. EMP them or find a security terminal.');
  else if (!save.hints.laser && W.lasers.some(l => sn(l.x, l.y))) showHint('laser', 'Laser grid', 'Magenta beams trip the alarm on touch. Most blink on a timer: wait for the gap. Solid beams need an EMP or a terminal.');
  else if (!save.hints.light && W.lights.some(l => l.alive && sn(l.x, l.y))) showHint('light', 'Light and shadow', 'You are much harder to see in the dark. The eye meter (bottom left) shows how exposed you are.');
  else if (!save.hints.term && W.terms.some(t => sn(t.x, t.y))) showHint('term', 'Terminal', 'Hack terminals (E) to shut down security: cameras, lasers, lockdown or a guard tracker.');
  else if (!save.hints.vault && W.vault && sn(W.vault.x, W.vault.y)) showHint('vault', 'The vault', 'Stand next to it and press E to start the hack. Guards keep moving while you work.');
  else if (!save.hints.keydoor && W.doors.some(d => d.kind === TL.KEYDOOR && sn(d.x, d.y))) showHint('keydoor', 'Keycard door', 'Cyan doors need the keycard hidden somewhere on this level.');
  else if (!save.hints.ventseen && W.tiles.some((t, i) => t === TL.VENT && W.seenNow[i])) showHint('ventseen', 'Vents', 'Crouch into vents to crawl through walls. Nobody can see you inside.');
  else if (!save.hints.safe && W.safes.some(s => sn(s.x, s.y))) showHint('safe', 'Safe', 'Hold E next to a safe to crack it for bonus cash. Lockpick upgrades make it faster.');
  else if (!save.hints.lockdoor && W.doors.some(d => d.kind === TL.LOCKDOOR && d.locked && sn(d.x, d.y))) showHint('lockdoor', 'Locked door', 'Hold E to pick the lock.');
  else if (!save.hints.blast && W.doors.some(d => d.kind === TL.BLAST && sn(d.x, d.y))) showHint('blast', 'Blast door', 'Open for now. At 2 heat stars these seal shut and cut off routes.');
}

/* ---------- main update ---------- */
function updateGame(dt) {
  if (!G) return;
  // Focus: everyone else slows down, routes and nearby guards show through walls
  if (G.mode === 'play' && !G.over) {
    const want = !G.hack && (Input.down('Space') || Input.touchBtns.focus) && (G.focusOn ? G.focus > 0 : G.focus > 0.12);
    if (want !== G.focusOn) { G.focusOn = want; Audio.play(want ? 'focus' : 'unfocus'); }
    G.focus = clamp(G.focus + (want ? -dt / 4 : dt / 15), 0, 1);
    if (G.getaway) G.getaway.t = Math.max(0, G.getaway.t - dt);
  }
  const wdt = G.focusOn ? dt * 0.3 : dt;
  if (G.focusOn) dt *= 0.72;
  if (G.slowmo > 0) { G.slowmo -= dt; if (!save.settings.reduce) dt *= 0.35; }
  G.t += dt;
  W.seenNow.fill(0);
  if (G.mode === 'attract') {
    G.attractT += dt;
    for (const g of G.guards) updateGuard(g, dt);
    updateCams(dt); updateDoors(dt); updateLasers(dt);
    return;
  }
  if (G.over) { G.endT += dt; updateParticles(dt); return; }
  const p = G.player;
  // input actions
  if (Input.hit('Tab', 'map')) G.showMap = !G.showMap;
  if (!G.hack) {
    G.prompt = findInteract();
    if (Input.hit('KeyE', 'interact') && G.prompt) doInteract();
    if (Input.hit('KeyQ', 'g0')) useGadget(0);
    if (Input.hit('KeyF', 'g1')) useGadget(1);
    if (Input.hit('KeyR', 'g2')) useGadget(2);
  } else G.prompt = null;
  updatePlayer(dt);
  G.visPts = visPoly(p.x, p.y, -Math.PI, Math.PI, 300, T * 15, true, G.visPts);
  updateHack(dt);
  for (const g of G.guards) updateGuard(g, wdt);
  if (G.over) return;
  updateCams(wdt); updateLasers(dt); updateDoors(dt); updateGadgets(wdt);
  // heat cooling
  G.heatCD = Math.max(0, G.heatCD - dt);
  if (G.heat > 0) {
    const hot = G.guards.some(g => !g.ko && g.state === 'alert') || W.cams.some(c => c.trippedT > 0);
    if (!hot) { G.heatDecay += dt; if (G.heatDecay > 30 + G.heat * 6) { G.heatDecay = 0; G.heat--; Audio.play('heatdown'); banner('HEAT ' + (G.heat ? '★'.repeat(G.heat) : 'CLEAR'), '#39ff7a', 'Things are cooling down'); if (G.heat < 2) sealBlast(false); } }
    else G.heatDecay = 0;
  }
  // guard visibility for the player
  for (const g of G.guards) {
    const d = dist(p.x, p.y, g.x, g.y);
    g.visible = d < T * 15 && lineOfSight(p.x, p.y, g.x, g.y);
    g.sensed = !g.visible && (G.recon || (d < T * (G.focusOn ? 11 : 4.5) && !g.ko));
    if (g.visible || G.recon) { g.seenT = G.t; g.seenX = g.x; g.seenY = g.y; }
  }
  if (G.banner) { G.banner.t -= dt; if (G.banner.t <= 0) G.banner = null; }
  G.hintT -= dt; if (G.hintT <= 0 && G.t > 9) { G.hintT = 7; hintScan(); }
  // music intensity follows tension
  const alertN = G.guards.some(g => !g.ko && g.state === 'alert');
  const susN = G.guards.some(g => !g.ko && (g.state === 'sus' || g.state === 'search'));
  Audio.setMusic('game', alertN ? 2 : susN || G.heat > 0 ? 1 : 0);
  updateParticles(dt);
  save.stats.playTime += dt;
}
function updateParticles(dt) {
  for (const p of Pools.parts) if (p.live) { p.life -= dt; if (p.life <= 0) { p.live = false; continue; } p.x += p.vx * dt; p.y += p.vy * dt; const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k; }
  for (const p of Pools.pops) if (p.live) { p.life -= dt; p.y -= 26 * dt; if (p.life <= 0) p.live = false; }
  for (const p of Pools.rings) if (p.live) { p.life -= dt; if (p.life <= 0) p.live = false; }
  G.shake = Math.max(0, G.shake - dt * 30);
  G.flash = Math.max(0, G.flash - dt * 1.5);
}

/* ---------- ending a mission ---------- */
function endMission(success, reason) {
  if (G.over) return;
  G.over = true; G.endT = 0; G.hack = null;
  const def = G.def, p = G.player;
  const time = G.t;
  const grade = !success ? 0 : (!G.alarmed && !G.seen) ? 3 : !G.alarmed ? 2 : 1;
  const res = { success, reason: reason || (success ? 'ESCAPED' : 'FAILED'), grade, time, loot: G.loot, lootCount: G.lootCount, spotted: G.spotted, takedowns: G.takedowns, heat: G.heat, alarmed: G.alarmed, bonuses: [], total: 0, pay: 0, newBest: false, starsBefore: totalStars() };
  if (success) {
    res.pay = def.pay;
    res.bonuses.push(['Main target', def.pay]);
    if (G.loot) res.bonuses.push(['Bonus loot (' + G.lootCount + ')', G.loot]);
    if (grade === 3) res.bonuses.push(['Ghost bonus (never seen)', Math.round(def.pay * 0.5)]);
    else if (grade === 2) res.bonuses.push(['Silent bonus (no alarm)', Math.round(def.pay * 0.2)]);
    if (W.loot.length && W.loot.every(l => l.taken) && W.safes.every(s => s.done)) res.bonuses.push(['Picked clean (all loot)', Math.round(def.pay * 0.2)]);
    if (G.getaway && G.getaway.t > 0) res.bonuses.push(['Fast getaway', Math.round(def.pay * 0.2)]);
    if (G.takedowns === 0) res.bonuses.push(['No takedowns', Math.round(def.pay * 0.25)]);
    if (time <= def.par) res.bonuses.push(['Speed bonus (under ' + fmtTime(def.par) + ')', Math.round(def.pay * 0.25)]);
    res.total = res.bonuses.reduce((s, b) => s + b[1], 0);
    save.cash += res.total; save.stats.earned += res.total; save.stats.jobs++;
    if (grade === 3) save.stats.ghosts++;
    if (def.contract) {
      save.contracts.cleared++; save.contracts.streak++;
      save.contracts.best = Math.max(save.contracts.best, save.contracts.streak);
    } else {
      const L = save.levels[def.id] || (save.levels[def.id] = { done: false, stars: 0, bestTime: 0, bestLoot: 0 });
      if (!L.done || grade > L.stars || (time < L.bestTime)) res.newBest = true;
      L.done = true; L.stars = Math.max(L.stars, grade);
      L.bestTime = L.bestTime ? Math.min(L.bestTime, time) : time;
      L.bestLoot = Math.max(L.bestLoot || 0, G.loot);
    }
    Audio.play('win');
    Audio.setMusic('menu', 0);
  } else {
    save.stats.busted++;
    if (def.contract) save.contracts.streak = 0;
    Audio.setMusic('menu', 0);
  }
  save.stats.takedowns += G.takedowns; save.stats.spotted += G.spotted;
  res.starsAfter = totalStars();
  G.result = res;
  writeSave();
  setTimeout(() => UI.results(res), success ? 900 : 1300);
}
function totalStars() { let s = 0; for (const k in save.levels) s += save.levels[k].stars || 0; return s; }
