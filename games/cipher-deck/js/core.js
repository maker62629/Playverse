'use strict';
/* Cipher Deck: helpers, seeded random numbers, saving, sound and icons. */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function h(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
function fmt(n) { n = Math.round(n); if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(1) + 'M'; if (Math.abs(n) >= 1e4) return (n / 1e3).toFixed(1) + 'K'; return String(n); }

/* ---------- seeded RNG (sfc32, state kept in plain arrays so it saves) ---------- */
function cyrb128(str) {
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0, k; i < str.length; i++) {
    k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067); h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213); h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067); h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213); h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
}
function rngNext(s) {
  let a = s[0], b = s[1], c = s[2], d = s[3];
  a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
  let t = (a + b) | 0; a = b ^ b >>> 9; b = c + (c << 3) | 0; c = (c << 21 | c >>> 11); d = d + 1 | 0; t = t + d | 0; c = c + t | 0;
  s[0] = a >>> 0; s[1] = b >>> 0; s[2] = c >>> 0; s[3] = d >>> 0;
  return (t >>> 0) / 4294967296;
}
const RNG = {
  make(seed, stream) { const s = cyrb128(seed + '|' + stream); for (let i = 0; i < 12; i++) rngNext(s); return s; },
  f(s) { return rngNext(s); },
  int(s, n) { return Math.floor(rngNext(s) * n); },
  range(s, a, b) { return a + Math.floor(rngNext(s) * (b - a + 1)); },
  chance(s, p) { return rngNext(s) < p; },
  pick(s, arr) { return arr[Math.floor(rngNext(s) * arr.length)]; },
  shuffle(s, arr) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rngNext(s) * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; },
  weighted(s, entries) { let tot = 0; for (const e of entries) tot += e[1]; let r = rngNext(s) * tot; for (const e of entries) { r -= e[1]; if (r <= 0) return e[0]; } return entries[entries.length - 1][0]; }
};
function randomSeed() {
  const al = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = '';
  for (let i = 0; i < 8; i++) s += al[Math.floor(Math.random() * al.length)];
  return s;
}
function hashStr(str) { return cyrb128(str)[0]; }

/* ---------- Save ---------- */
const SAVE_KEY = 'cipherdeck_save_v2';
function defaultSave() {
  return {
    v: 2,
    settings: { master: 0.8, music: 0.55, sfx: 0.8, mute: false, reduceFx: false, showFps: false, fast: false },
    unlocks: { chars: ['gw'], tier: 0 },
    clearance: 0,
    asc: { gw: 0, vs: 0, bw: 0 },       // highest unlocked ascension
    lastAsc: { gw: 0, vs: 0, bw: 0 },
    stats: { runs: 0, wins: 0, kills: 0, elites: 0, bosses: 0, cardsPlayed: 0, bestHit: 0, bestScore: 0, floors: 0, dmg: 0, bossKills: {} },
    history: [],
    seen: {},          // first-time hints
    run: null
  };
}
let SAVE = defaultSave();
let storageOk = true;
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY), first = raw ? null : localStorage.getItem('cipherdeck_save_v1');
    if (raw || first) {
      const d = JSON.parse(raw || first); if (first) { d.run = null; d.v = 2; d.seen = {}; d.history = []; } // v1 players keep unlocks and records
      const base = defaultSave();
      SAVE = Object.assign(base, d);
      SAVE.settings = Object.assign(defaultSave().settings, d.settings || {});
      SAVE.unlocks = Object.assign(defaultSave().unlocks, d.unlocks || {});
      SAVE.asc = Object.assign(defaultSave().asc, d.asc || {});
      SAVE.lastAsc = Object.assign(defaultSave().lastAsc, d.lastAsc || {});
      SAVE.stats = Object.assign(defaultSave().stats, d.stats || {});
      if (!Array.isArray(SAVE.history)) SAVE.history = [];
      if (!SAVE.seen) SAVE.seen = {};
    }
  } catch (e) { storageOk = false; SAVE = defaultSave(); }
}
let saveTimer = 0;
function writeSave() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) { storageOk = false; }
}
function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(writeSave, 250); }
function resetSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { } SAVE = defaultSave(); writeSave(); }

/* ---------- Audio (all synthesized) ---------- */
const AU = {
  ctx: null, master: null, mus: null, sfx: null, noiseBuf: null, musicMode: 'none', step: 0, nextT: 0, timer: 0, tempo: 100, comp: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { this.ctx = new AC(); } catch (e) { return; }
    const c = this.ctx;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4;
    this.master = c.createGain(); this.mus = c.createGain(); this.sfx = c.createGain();
    this.mus.connect(this.master); this.sfx.connect(this.master); this.master.connect(this.comp); this.comp.connect(c.destination);
    const len = c.sampleRate * 1.0; this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applyVol();
    this.timer = setInterval(() => this.sched(), 30);
  },
  applyVol() {
    if (!this.ctx) return; const s = SAVE.settings; const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.mute ? 0 : s.master, t, .03);
    this.mus.gain.setTargetAtTime(s.music * 0.5, t, .05);
    this.sfx.gain.setTargetAtTime(s.sfx * 0.9, t, .03);
  },
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); },
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
  env(g, t, a, peak, dcy, sus = 0.0001) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(Math.max(sus, 0.0001), t + a + dcy); },
  tone(type, f0, f1, dur, vol, dest, t = 0, filt) {
    const c = this.ctx; if (!c) return; t = t || c.currentTime;
    const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    this.env(g, t, 0.005, vol, dur);
    let n = o; if (filt) { const bq = c.createBiquadFilter(); bq.type = filt[0]; bq.frequency.value = filt[1]; bq.Q.value = filt[2] || 1; o.connect(bq); n = bq; }
    n.connect(g); g.connect(dest || this.sfx); o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, vol, ftype, f0, f1, dest, t = 0, q = 1) {
    const c = this.ctx; if (!c) return; t = t || c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; const bq = c.createBiquadFilter(); bq.type = ftype; bq.Q.value = q;
    bq.frequency.setValueAtTime(f0, t); if (f1) bq.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); this.env(g, t, 0.004, vol, dur); s.connect(bq); bq.connect(g); g.connect(dest || this.sfx);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  },
  play(name, p = 1) {
    if (!this.ctx || SAVE.settings.mute) return;
    const t = this.ctx.currentTime;
    switch (name) {
      case 'click': this.tone('square', 900, 1200, .05, .08, null, t, ['lowpass', 3000]); break;
      case 'hover': this.tone('sine', 1500, 1700, .03, .03, null, t); break;
      case 'back': this.tone('square', 700, 450, .07, .07, null, t, ['lowpass', 2500]); break;
      case 'card': this.noise(.16, .22, 'bandpass', 1200, 4500, null, t, 2); this.tone('triangle', 520, 880, .08, .06, null, t); break;
      case 'draw': this.noise(.06, .07, 'highpass', 3000, 6000, null, t); break;
      case 'shuffle': for (let i = 0; i < 6; i++) this.noise(.05, .08, 'bandpass', 2500 + i * 300, 4000, null, t + i * .04, 3); break;
      case 'hit': {
        const v = clamp(.25 + p * .02, .25, .6);
        this.tone('sine', 160, 40, .22, v, null, t); this.noise(.12, v * .8, 'lowpass', 3000, 400, null, t);
        if (p > 15) this.tone('sawtooth', 90, 30, .3, .15, null, t, ['lowpass', 800]);
        break;
      }
      case 'slash': this.noise(.14, .3, 'bandpass', 5000, 900, null, t, 1.5); this.tone('sawtooth', 300, 80, .12, .08, null, t, ['lowpass', 2000]); break;
      case 'block': this.tone('triangle', 620, 600, .18, .14, null, t); this.tone('triangle', 930, 900, .14, .1, null, t + .01); this.noise(.05, .1, 'highpass', 4000, 0, null, t); break;
      case 'blocked': this.tone('square', 1400, 900, .07, .07, null, t, ['bandpass', 1500, 4]); this.tone('triangle', 400, 380, .12, .12, null, t); break;
      case 'debuff': this.tone('sawtooth', 500, 140, .3, .1, null, t, ['lowpass', 1500]); this.tone('square', 260, 90, .3, .05, null, t + .05, ['lowpass', 1200]); break;
      case 'buff': [0, 4, 7, 12].forEach((s, i) => this.tone('triangle', 440 * Math.pow(2, s / 12), 0, .12, .09, null, t + i * .05)); break;
      case 'leak': this.tone('sine', 300, 150, .2, .12, null, t); this.noise(.15, .08, 'bandpass', 800, 300, null, t, 4); break;
      case 'heal': [0, 7, 12, 16].forEach((s, i) => this.tone('sine', 523 * Math.pow(2, s / 12), 0, .3, .08, null, t + i * .07)); break;
      case 'coin': this.tone('square', 1320, 0, .06, .07, null, t, ['lowpass', 5000]); this.tone('square', 1760, 0, .14, .07, null, t + .06, ['lowpass', 5000]); break;
      case 'ram': this.tone('sine', 880, 1760, .12, .1, null, t); break;
      case 'turn': this.noise(.35, .12, 'bandpass', 400, 3000, null, t, 1.2); this.tone('triangle', 330, 660, .2, .06, null, t); break;
      case 'eturn': this.noise(.35, .12, 'bandpass', 3000, 300, null, t, 1.2); this.tone('sawtooth', 220, 110, .3, .06, null, t, ['lowpass', 900]); break;
      case 'eatk': this.tone('sawtooth', 180, 60, .25, .16, null, t, ['lowpass', 1400]); this.noise(.1, .15, 'bandpass', 2000, 500, null, t, 2); break;
      case 'death': this.noise(.6, .3, 'lowpass', 6000, 100, null, t); this.tone('square', 400, 30, .6, .12, null, t, ['lowpass', 2000]); for (let i = 0; i < 5; i++) this.tone('square', 2000 - i * 300, 0, .04, .04, null, t + i * .05); break;
      case 'summon': this.tone('sawtooth', 100, 600, .4, .1, null, t, ['lowpass', 1800]); break;
      case 'error': this.tone('square', 160, 150, .14, .1, null, t, ['lowpass', 900]); this.tone('square', 120, 110, .14, .08, null, t + .07, ['lowpass', 900]); break;
      case 'victory': [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => this.tone('triangle', 392 * Math.pow(2, s / 12), 0, .35, .1, null, t + i * .07)); break;
      case 'defeat': [0, -3, -7, -12].forEach((s, i) => this.tone('sawtooth', 220 * Math.pow(2, s / 12), 0, .5, .1, null, t + i * .22, ['lowpass', 900])); break;
      case 'boss': this.tone('sawtooth', 55, 50, 1.4, .25, null, t, ['lowpass', 600]); this.tone('sawtooth', 82, 80, 1.4, .18, null, t, ['lowpass', 600]); this.noise(1.2, .12, 'lowpass', 400, 100, null, t); break;
      case 'upgrade': [0, 5, 9, 12, 17].forEach((s, i) => this.tone('square', 523 * Math.pow(2, s / 12), 0, .14, .06, null, t + i * .05, ['lowpass', 4000])); break;
      case 'purge': this.noise(.4, .15, 'highpass', 800, 8000, null, t); this.tone('sine', 1200, 200, .3, .06, null, t); break;
      case 'select': this.tone('triangle', 660, 990, .07, .07, null, t); break;
      case 'map': this.tone('sine', 440, 660, .12, .08, null, t); this.tone('sine', 660, 880, .12, .06, null, t + .08); break;
      case 'chest': [0, 4, 7, 11, 14].forEach((s, i) => this.tone('sine', 660 * Math.pow(2, s / 12), 0, .5, .07, null, t + i * .06)); this.noise(.3, .08, 'highpass', 5000, 0, null, t); break;
      case 'phase': this.tone('sawtooth', 40, 400, 1.2, .2, null, t, ['lowpass', 1200]); this.noise(1.2, .2, 'bandpass', 200, 4000, null, t, 1); break;
      case 'virus': this.tone('square', 300, 280, .08, .06, null, t); this.tone('square', 220, 210, .08, .06, null, t + .08); this.tone('square', 300, 280, .08, .06, null, t + .16); break;
    }
  },
  setMusic(mode) {
    if (this.musicMode === mode) return;
    this.musicMode = mode; this.step = 0;
    if (this.ctx) this.nextT = this.ctx.currentTime + 0.1;
    this.tempo = { map: 86, battle: 118, boss: 132, elite: 124, title: 80, shop: 96, none: 100 }[mode] || 100;
  },
  sched() {
    const c = this.ctx; if (!c || c.state !== 'running' || this.musicMode === 'none') return;
    const spb = 60 / this.tempo / 4; // 16th
    if (this.nextT < c.currentTime) this.nextT = c.currentTime + 0.05;
    while (this.nextT < c.currentTime + 0.15) { this.playStep(this.step, this.nextT, spb); this.step++; this.nextT += spb; }
  },
  note(m) { return 440 * Math.pow(2, (m - 69) / 12); },
  pad(freqs, t, dur, vol) {
    const c = this.ctx; const g = c.createGain(); const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = .5;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * .35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g); g.connect(this.mus);
    for (const fr of freqs) for (const dt of [-6, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.detune.value = dt; o.connect(f); o.start(t); o.stop(t + dur + .05); }
  },
  mtone(type, freq, t, dur, vol, cut) {
    const c = this.ctx; const o = c.createOscillator(); const g = c.createGain(); o.type = type; o.frequency.value = freq;
    let n = o; if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; o.connect(f); n = f; }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(g); g.connect(this.mus); o.start(t); o.stop(t + dur + .05);
  },
  kick(t, v) { const c = this.ctx; const o = c.createOscillator(); const g = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + .12); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + .25); o.connect(g); g.connect(this.mus); o.start(t); o.stop(t + .3); },
  hat(t, v) { this.noise(.04, v, 'highpass', 8000, 0, this.mus, t); },
  snare(t, v) { this.noise(.15, v, 'bandpass', 1800, 1000, this.mus, t, .8); this.mtone('triangle', 190, t, .08, v * .5); },
  playStep(st, t, spb) {
    const mode = this.musicMode; const bar = Math.floor(st / 16), s = st % 16;
    if (mode === 'map' || mode === 'title' || mode === 'shop') {
      const prog = mode === 'shop' ? [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]] : [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
      const ch = prog[bar % 4];
      if (s === 0) this.pad(ch.map(m => this.note(m)), t, spb * 16 * 1.05, .05);
      if (s === 0) this.mtone('sine', this.note(ch[0] - 24), t, spb * 14, .12);
      const arp = [0, 1, 2, 1, 2, 0, 2, 1];
      if (s % 2 === 0) { const m = ch[arp[(s / 2) % 8]] + 12 + ((bar % 8) >= 4 && s >= 8 ? 12 : 0); this.mtone('triangle', this.note(m), t, spb * 1.8, mode === 'shop' ? .04 : .035); }
      if (mode === 'shop') { if (s % 8 === 0) this.kick(t, .25); if (s % 4 === 2) this.hat(t, .04); }
    } else {
      const boss = mode === 'boss', elite = mode === 'elite';
      const roots = boss ? [45, 45, 46, 43] : elite ? [45, 41, 43, 40] : [45, 41, 48, 43];
      const r = roots[bar % 4];
      if (s % 4 === 0) this.kick(t, boss ? .55 : .42);
      if (s === 4 || s === 12) this.snare(t, boss ? .2 : .14);
      if (s % 2 === 1) this.hat(t, .05); else if (boss) this.hat(t, .025);
      const bp = boss ? [0, 0, 12, 0, 0, 12, 0, 13, 0, 0, 12, 0, 7, 0, 12, 10] : [0, -1, 0, 12, 0, -1, 7, -1, 0, -1, 0, 12, 0, 10, 7, -1];
      const b = bp[s]; if (b >= 0) this.mtone('sawtooth', this.note(r - 12 + b), t, spb * .9, .13, boss ? 900 : 700);
      if (s % 16 === 0) this.pad([this.note(r + 12), this.note(r + 15), this.note(r + 19)], t, spb * 16, .025);
      const lead = boss ? [12, 15, 19, 22, 24, 22, 19, 15] : [12, 15, 19, 15, 24, 19, 15, 19];
      if ((bar % 4 >= 2) && s % 2 === 0) this.mtone('square', this.note(r + lead[(s / 2) % 8] + 12), t, spb * 1.2, .022, 2600);
    }
  }
};

/* ---------- Icons (24x24) ---------- */
const ICON = {
  blade: '<path d="M20.5 3.5 9 15l-2.2-.4L6.4 12.4 18 1z" transform="translate(0 1.5)"/><path d="M4 16l4 4-2 1-3-3z"/><path d="M8.6 13.5l2 2-6 2.5 1.5-1.5z" opacity=".7"/>',
  bolt: '<path d="M13 2 4 14h6l-1 8 9-12h-6z"/>',
  shield: '<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z"/>',
  hex: '<path d="M12 2l8.7 5v10L12 22l-8.7-5V7z"/>',
  drop: '<path d="M12 2C9 7 6 10 6 14a6 6 0 0 0 12 0c0-4-3-7-6-12z"/>',
  eye: '<path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12zm10.5 4a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" fill-rule="evenodd"/><circle cx="12" cy="12" r="2"/>',
  target: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" fill-rule="evenodd"/><circle cx="12" cy="12" r="1.6"/>',
  chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v3M12 2v3M15 2v3M9 19v3M12 19v3M15 19v3M2 9h3M2 12h3M2 15h3M19 9h3M19 12h3M19 15h3" stroke="currentColor" stroke-width="1.6"/>',
  burst: '<path d="M12 1l2.4 6.5L21 5l-3.6 6L23 13l-6.2 1.6L19 21l-6-3.5L9 23l-.6-6.4L2 18l3.6-5.4L1 9.5l6.5-.4L6 3l5 4z"/>',
  wave: '<path d="M1 12c2.5-6 5.5-6 8 0s5.5 6 8 0 3.5-4 6-4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  arrows: '<path d="M3 7h13l-3-3M21 17H8l3 3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  cross: '<path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z"/>',
  flame: '<path d="M12 1c1 4 6 6.5 6 12a6 6 0 0 1-12 0c0-3 2-4.5 2-7.5 1 1 2 2.5 2 4.5 1.5-2 2-5.5 2-9z"/>',
  fork: '<path d="M12 22V12M12 12L5 3M12 12l7-9M12 12V3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="12" r="2.4"/>',
  lock: '<path d="M7 10V7a5 5 0 0 1 10 0v3h1.5v12h-13V10zm2.5 0h5V7a2.5 2.5 0 0 0-5 0z" fill-rule="evenodd"/>',
  loop: '<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M19 2v6h-6zM5 22v-6h6z"/>',
  chain: '<path d="M10 14a4 4 0 0 1 0-5.6l3-3a4 4 0 0 1 5.6 5.6l-1.5 1.5M14 10a4 4 0 0 1 0 5.6l-3 3a4 4 0 0 1-5.6-5.6l1.5-1.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  wall: '<path d="M2 4h20v16H2z" opacity=".35"/><path d="M2 9h20M2 15h20M8 4v5M16 4v5M12 9v6M6 15v5M18 15v5" stroke="currentColor" stroke-width="1.8" fill="none"/>',
  virus: '<circle cx="12" cy="12" r="5.5"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5M4.2 4.2l3.6 3.6M16.2 16.2l3.6 3.6M4.2 19.8l3.6-3.6M16.2 7.8l3.6-3.6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  gear: '<path d="M10.3 1h3.4l.6 3 2.3 1 2.6-1.7 2.4 2.4-1.7 2.6 1 2.3 3 .6v3.4l-3 .6-1 2.3 1.7 2.6-2.4 2.4-2.6-1.7-2.3 1-.6 3h-3.4l-.6-3-2.3-1-2.6 1.7-2.4-2.4 1.7-2.6-1-2.3-3-.6v-3.4l3-.6 1-2.3-1.7-2.6 2.4-2.4 2.6 1.7 2.3-1zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" fill-rule="evenodd"/>',
  up: '<path d="M12 2l9 10h-5.5v10h-7V12H3z"/>',
  down: '<path d="M12 22l9-10h-5.5V2h-7v10H3z"/>',
  sword2: '<path d="M3 21 14 10M10 6l8 8M17 3l4 4-3 3-4-4z" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
  spiral: '<path d="M12 12a2 2 0 1 1 2-2 4 4 0 1 1-4-4 6 6 0 1 1-6 6 8 8 0 1 1 8 8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  ghost: '<path d="M12 2a8 8 0 0 0-8 8v12l3-2.5L9.5 22l2.5-2.5 2.5 2.5 2.5-2.5L20 22V10a8 8 0 0 0-8-8zm-3 7a1.6 1.6 0 1 1 0 3.2A1.6 1.6 0 0 1 9 9zm6 0a1.6 1.6 0 1 1 0 3.2A1.6 1.6 0 0 1 15 9z" fill-rule="evenodd"/>',
  heart: '<path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z"/>',
  coin: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M14.5 9a3 3 0 1 0 0 6" fill="none" stroke="currentColor" stroke-width="2.5"/>',
  skull: '<path d="M12 2a9 9 0 0 0-9 9c0 3 1.5 5 3.5 6.3V21h11v-3.7C19.5 16 21 14 21 11a9 9 0 0 0-9-9zM8.5 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z" fill-rule="evenodd"/>',
  question: '<path d="M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.3-1.5 2.4v1" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="19.5" r="1.6"/>',
  shop: '<path d="M4 8h16l-1.5 13h-13z"/><path d="M8 8a4 4 0 0 1 8 0" fill="none" stroke="currentColor" stroke-width="2"/>',
  rest: '<path d="M3 19h18M5 19c0-4 3-7 7-7s7 3 7 7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3c1 2.5 3 3.5 3 6a3 3 0 0 1-6 0c0-1.5 1-2.3 1-3.8.6.6 1 1.3 1 2.3.8-1.2 1-2.8 1-4.5z"/>',
  chest: '<path d="M3 10h18v10H3z"/><path d="M3 10a9 5 0 0 1 18 0" opacity=".7"/><rect x="10" y="12" width="4" height="4" fill="#05070c"/>',
  crown: '<path d="M2 7l5 5 5-8 5 8 5-5-2 13H4z"/>',
  elite: '<path d="M12 1l3 6 6 1-4.5 4 1.5 7-6-3.5L6 19l1.5-7L3 8l6-1z"/>',
  battle: '<path d="M4 20 15 9M9 5l10 10M3 3l5 2-3 3zM14 19l5-5 2 6z" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
  speaker: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8a5 5 0 0 1 0 8" fill="none" stroke="currentColor" stroke-width="2"/>',
  plus: '<path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z"/>',
  minus: '<path d="M3 10h18v4H3z"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8" cy="8" r="1.6" fill="#05070c"/><circle cx="16" cy="16" r="1.6" fill="#05070c"/><circle cx="12" cy="12" r="1.6" fill="#05070c"/>',
  card: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M9 8h6M9 12h6" stroke="#05070c" stroke-width="1.6"/>',
  ram: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3" stroke="#05070c" stroke-width="2" fill="none"/>',
  sleep: '<path d="M5 6h6l-6 7h6M13 12h5l-5 6h5" fill="none" stroke="currentColor" stroke-width="2.2"/>'
};
function icon(name, color, size) {
  const s = size ? ` width="${size}" height="${size}"` : '';
  return `<svg viewBox="0 0 24 24"${s} fill="${color || 'currentColor'}" style="color:${color || 'currentColor'}">${ICON[name] || ICON.chip}</svg>`;
}
