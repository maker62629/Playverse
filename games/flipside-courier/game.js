(function () {
'use strict';
var T = FC.T, DIRS = FC.DIRS, ANG = FC.ANG, TL = FC.TL;
var $ = function (id) { return document.getElementById(id); };
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function fmtTime(s) {
  if (s == null || !isFinite(s)) return '--';
  var m = Math.floor(s / 60), r = s - m * 60;
  return m + ':' + (r < 10 ? '0' : '') + r.toFixed(2);
}
function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

/* =================== SAVE =================== */
var SAVE_KEY = 'flipsidecourier_save_v1';
function defaultSave() {
  return {
    v: 1, lv: {}, skin: 'courier', custom: [],
    st: { deaths: 0, flips: 0, deliveries: 0, play: 0 },
    set: { master: 0.8, music: 0.55, sfx: 0.8, mute: false, reduce: false, fps: false, arrows: false, touch: false, quality: 'auto' },
    seen: {}
  };
}
var save = defaultSave();
function loadSave() {
  try {
    var raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    var d = JSON.parse(raw);
    if (!d || typeof d !== 'object') return;
    var def = defaultSave();
    save.lv = d.lv && typeof d.lv === 'object' ? d.lv : {};
    save.skin = typeof d.skin === 'string' ? d.skin : 'courier';
    save.custom = Array.isArray(d.custom) ? d.custom.filter(function (c) { return c && Array.isArray(c.map); }).slice(0, 20) : [];
    save.st = Object.assign(def.st, d.st || {});
    save.set = Object.assign(def.set, d.set || {});
    save.shift = d.shift && typeof d.shift === 'object' ? d.shift : null;
    save.seen = d.seen && typeof d.seen === 'object' ? d.seen : {};
  } catch (e) { /* storage blocked or corrupt: keep defaults */ }
}
var saveDirty = false;
function persist() {
  saveDirty = false;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ }
}
function markDirty() { saveDirty = true; }
setInterval(function () { if (saveDirty) persist(); }, 15000);

/* =================== LEVEL REGISTRY =================== */
var SECTORS = FC_LEVELS.sectors;
var LEVEL_BY_ID = {};
SECTORS.forEach(function (s, si) { s.levels.forEach(function (l, li) { l.si = si; l.li = li; l.sector = s; LEVEL_BY_ID[l.id] = l; }); });
var BONUS_CHIPS = 60;
function lvRec(id) { return save.lv[id] || null; }
function totalChips() { var n = 0; for (var k in save.lv) { var c = save.lv[k].c; if (c) for (var i = 0; i < c.length; i++) if (c[i]) n++; } return n; }
function totalMedals() { var n = 0; for (var k in save.lv) if (save.lv[k].m) n++; return n; }
function totalDone() { var n = 0; for (var k in save.lv) if (save.lv[k].d) n++; return n; }
function sectorDone(si) { var s = SECTORS[si]; for (var i = 0; i < s.levels.length; i++) { var r = lvRec(s.levels[i].id); if (!r || !r.d) return false; } return true; }
function sectorUnlocked(si) {
  var s = SECTORS[si];
  if (s.bonus) return totalChips() >= BONUS_CHIPS;
  if (si === 0) return true;
  return sectorDone(si - 1);
}
function levelUnlocked(l) {
  if (!sectorUnlocked(l.si)) return false;
  if (l.li === 0) return true;
  // inside a sector, rooms unlock one by one (the challenge room needs all others)
  var prev = l.sector.levels[l.li - 1];
  var r = lvRec(prev.id);
  return !!(r && r.d);
}

/* =================== SKINS =================== */
var SKINS = [
  { id: 'courier', name: 'Courier', need: 0, body: '#0e1b2a', rim: '#2bc4ff', eye: '#bff1ff', ant: '#ff3ccf' },
  { id: 'ember', name: 'Ember', need: 6, body: '#24120a', rim: '#ff8a2b', eye: '#ffe0b0', ant: '#ffc800' },
  { id: 'toxic', name: 'Toxic', need: 15, body: '#0b1f12', rim: '#39ff7a', eye: '#d8ffe4', ant: '#2bc4ff' },
  { id: 'royal', name: 'Royal', need: 27, body: '#1a0f2e', rim: '#9b7bff', eye: '#fff3b0', ant: '#ffc800' },
  { id: 'sakura', name: 'Sakura', need: 42, body: '#2a0f20', rim: '#ff3ccf', eye: '#ffe0f5', ant: '#ffffff' },
  { id: 'ghost', name: 'Phantom', need: 60, body: '#18222c', rim: '#e8f7ff', eye: '#2bc4ff', ant: '#e8f7ff', ghost: true },
  { id: 'gold', name: 'Gilded', need: 85, body: '#221a05', rim: '#ffc800', eye: '#ffffff', ant: '#ff3ccf' },
  { id: 'prism', name: 'Prism', need: 110, body: '#0b111b', rim: 'prism', eye: '#ffffff', ant: 'prism' }
];
function skinById(id) { for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i]; return SKINS[0]; }
function skinUnlocked(s) { return totalChips() >= s.need; }

/* =================== AUDIO =================== */
var AU = (function () {
  var ctx = null, master, musicG, sfxG, delay, delayFb, noiseBuf, started = false;
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch (e) { ctx = null; return; }
    master = ctx.createGain(); master.connect(ctx.destination);
    var comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    comp.connect(master);
    musicG = ctx.createGain(); musicG.connect(comp);
    sfxG = ctx.createGain(); sfxG.connect(comp);
    delay = ctx.createDelay(1.5); delay.delayTime.value = 0.42;
    delayFb = ctx.createGain(); delayFb.gain.value = 0.38;
    var dl = ctx.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 2400;
    delay.connect(dl); dl.connect(delayFb); delayFb.connect(delay); dl.connect(musicG);
    var len = ctx.sampleRate * 1.5; noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var ch = noiseBuf.getChannelData(0); for (var i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    applyVolumes();
    startMusic();
  }
  function applyVolumes() {
    if (!ctx) return;
    var s = save.set, t = ctx.currentTime;
    master.gain.setTargetAtTime(s.mute ? 0 : s.master, t, 0.03);
    musicG.gain.setTargetAtTime(s.music * 0.55 * (paused ? 0.45 : 1), t, 0.1);
    sfxG.gain.setTargetAtTime(s.sfx, t, 0.03);
  }
  var paused = false;
  function setPaused(p) { paused = p; applyVolumes(); }
  function env(g, t, a, peak, d, sus) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sus || 0.0001), t + a + d);
  }
  function tone(type, f0, f1, dur, vol, when, dest) {
    if (!ctx) return;
    var t = (when || ctx.currentTime);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, 0.005, vol, dur);
    o.connect(g); g.connect(dest || sfxG);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol, ftype, f0, f1, q, when, dest) {
    if (!ctx) return;
    var t = when || ctx.currentTime;
    var s = ctx.createBufferSource(); s.buffer = noiseBuf;
    var f = ctx.createBiquadFilter(); f.type = ftype || 'bandpass'; f.frequency.setValueAtTime(f0 || 1000, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    f.Q.value = q || 1;
    var g = ctx.createGain(); env(g, t, 0.004, vol, dur);
    s.connect(f); f.connect(g); g.connect(dest || sfxG);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  var last = {};
  function play(name, p) {
    if (!ctx) return;
    var now = ctx.currentTime;
    if (last[name] && now - last[name] < 0.03) return;
    last[name] = now;
    p = p || {};
    switch (name) {
      case 'jump': tone('square', 280, 560, 0.09, 0.07); tone('sine', 560, 900, 0.07, 0.05); break;
      case 'land': { var v = clamp((p.v || 200) / 700, 0.15, 1); tone('sine', 140, 50, 0.1, 0.22 * v); noise(0.05, 0.08 * v, 'lowpass', 900, 300); break; }
      case 'boxland': { var v2 = clamp((p.v || 200) / 700, 0.2, 1); tone('triangle', 90, 45, 0.16, 0.25 * v2); noise(0.09, 0.14 * v2, 'lowpass', 600, 200); break; }
      case 'flip': tone('sine', 110, 42, 0.22, 0.32); noise(0.24, 0.16, 'bandpass', 2600, 380, 2.5); tone('triangle', 330, 165, 0.12, 0.06); break;
      case 'noflip': tone('square', 120, 100, 0.1, 0.08); tone('square', 90, 80, 0.1, 0.06, now + 0.07); break;
      case 'pickup': tone('triangle', 660, 660, 0.08, 0.12); tone('triangle', 990, 990, 0.12, 0.12, now + 0.06); break;
      case 'drop': tone('triangle', 740, 740, 0.07, 0.1); tone('triangle', 494, 494, 0.11, 0.1, now + 0.06); break;
      case 'nograb': tone('square', 200, 180, 0.06, 0.05); break;
      case 'chip': [1047, 1319, 1568, 2093].forEach(function (f, i) { tone('sine', f, f, 0.14, 0.12, now + i * 0.05); }); noise(0.25, 0.05, 'highpass', 6000, 9000, 0.7); break;
      case 'glass': noise(0.35, 0.35, 'highpass', 2500, 6000, 0.8); for (var i = 0; i < 5; i++) tone('sine', 2000 + Math.random() * 3000, 1500 + Math.random() * 2000, 0.12, 0.05, now + Math.random() * 0.12); break;
      case 'switch': tone('square', 1400, 1400, 0.025, 0.08); tone('triangle', p.on ? 880 : 520, p.on ? 1100 : 400, 0.12, 0.1, now + 0.02); break;
      case 'plate': tone('square', 900, 900, 0.02, 0.06); tone('sine', p.on ? 300 : 220, p.on ? 420 : 160, 0.1, 0.1); break;
      case 'door': { var o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(p.open ? 70 : 120, now); o.frequency.exponentialRampToValueAtTime(p.open ? 130 : 60, now + 0.3); f.type = 'lowpass'; f.frequency.value = 500; env(g, now, 0.02, 0.12, 0.3); o.connect(f); f.connect(g); g.connect(sfxG); o.start(now); o.stop(now + 0.4); noise(0.3, 0.05, 'lowpass', 400, 150); break; }
      case 'portal': tone('sine', 300, 1400, 0.22, 0.12); tone('triangle', 600, 2400, 0.18, 0.05, now + 0.03); break;
      case 'die': noise(0.4, 0.28, 'bandpass', 4000, 200, 1.5); tone('sawtooth', 500, 60, 0.35, 0.12); break;
      case 'pkgdie': tone('square', 1200, 80, 0.3, 0.12); noise(0.3, 0.2, 'bandpass', 3000, 300, 2); break;
      case 'needpkg': tone('square', 330, 330, 0.07, 0.06); tone('square', 262, 262, 0.1, 0.06, now + 0.08); break;
      case 'win': [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone('triangle', f, f, 0.3, 0.13, now + i * 0.07); tone('sine', f * 2, f * 2, 0.2, 0.04, now + i * 0.07); }); break;
      case 'medal': [1568, 2093, 2637, 3136].forEach(function (f, i) { tone('sine', f, f, 0.35, 0.09, now + 0.1 + i * 0.06); }); break;
      case 'click': tone('square', 1800, 1800, 0.02, 0.04); tone('sine', 900, 900, 0.04, 0.05); break;
      case 'hover': tone('sine', 1400, 1400, 0.025, 0.025); break;
      case 'restart': tone('sine', 600, 300, 0.1, 0.08); break;
      case 'laser': tone('sawtooth', 160, 160, 0.06, 0.02); break;
      case 'paint': tone('sine', 700 + Math.random() * 200, 0, 0.03, 0.03); break;
    }
  }
  // ---------- ambient music ----------
  var CHORDS = [[38, 50, 53, 57, 60, 64], [34, 46, 50, 53, 57, 62], [41, 53, 57, 60, 64, 67], [36, 48, 52, 55, 57, 62]];
  var SCALE = [62, 64, 65, 67, 69, 72, 74, 76, 77, 79, 81, 84];
  var bpm = 72, nextT = 0, step16 = 0, timer = null, intensity = 0;
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function padNote(m, t, dur, vol) {
    for (var d = -1; d <= 1; d += 2) {
      var o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = m < 48 ? 'sine' : 'triangle';
      o.frequency.value = mtof(m); o.detune.value = d * 7;
      f.type = 'lowpass'; f.frequency.value = 1100;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 1.6);
      g.gain.setValueAtTime(vol, t + dur - 1.4);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.6);
      o.connect(f); f.connect(g); g.connect(musicG);
      o.start(t); o.stop(t + dur + 0.7);
    }
  }
  function pluck(m, t, vol) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = mtof(m);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    o.connect(g); g.connect(musicG); g.connect(delay);
    o.start(t); o.stop(t + 0.8);
  }
  function thump(t, vol) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.18);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g); g.connect(musicG); o.start(t); o.stop(t + 0.35);
  }
  function hat(t, vol) { noise(0.04, vol, 'highpass', 7000, 9000, 0.7, t, musicG); }
  var seed = 7;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  function schedule() {
    if (!ctx) return;
    var spb = 60 / bpm / 4;
    while (nextT < ctx.currentTime + 0.4) {
      var bar = Math.floor(step16 / 16), s = step16 % 16;
      var chord = CHORDS[Math.floor(bar / 2) % CHORDS.length];
      if (s === 0 && bar % 2 === 0) {
        for (var i = 0; i < chord.length; i++) padNote(chord[i], nextT, spb * 32, i === 0 ? 0.05 : 0.018);
      }
      if (s % 2 === 0 && rnd() < 0.22 + intensity * 0.15) {
        var n = SCALE[Math.floor(rnd() * SCALE.length)];
        pluck(n, nextT, 0.035 + rnd() * 0.03);
      }
      if (intensity > 0.5) {
        if (s === 0 || s === 8) thump(nextT, 0.22 * intensity);
        if (s % 4 === 2) hat(nextT, 0.03 * intensity);
      }
      nextT += spb; step16++;
    }
  }
  function startMusic() {
    if (!ctx || timer) return;
    nextT = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 120);
    // station hum
    var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160;
    var g = ctx.createGain(); g.gain.value = 0.05;
    s.connect(f); f.connect(g); g.connect(musicG); s.start();
  }
  function setIntensity(v) { intensity = v; }
  return { init: init, play: play, applyVolumes: applyVolumes, setPaused: setPaused, setIntensity: setIntensity, ready: function () { return !!ctx; } };
})();

/* =================== CANVAS =================== */
var cv = $('cv'), ctx = cv.getContext('2d');
var VW = 0, VH = 0, DPR = 1;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2.5);
  VW = window.innerWidth; VH = window.innerHeight;
  cv.width = Math.round(VW * DPR); cv.height = Math.round(VH * DPR);
  cacheDirty = true; overlayOn = false;
  if (use3d) FView.resize(VW, VH);
  layoutTouch();
}
var cacheDirty = true;

/* =================== INPUT =================== */
var keys = {};
var touchState = {};
var usingTouch = false;
var inputQueue = { jp: false, act: false, flip: -1, flipScreen: -1 };
var latch = { mode: 0 }; // 0 none, 1 invert held keys after 180 flip, 2 block held keys after 90 flip
function screenDirToWorld(sd, g) {
  // sd: 0 down,1 left,2 up,3 right on screen -> world gravity index given current gravity g
  var sv = DIRS[sd], a = -ANG[g];
  var wx = Math.round(sv[0] * Math.cos(a) - sv[1] * Math.sin(a)), wy = Math.round(sv[0] * Math.sin(a) + sv[1] * Math.cos(a));
  for (var i = 0; i < 4; i++) if (DIRS[i][0] === wx && DIRS[i][1] === wy) return i;
  return sd;
}
var KEYMAP_FLIP_ARROWS = { ArrowUp: 2, ArrowDown: 0, ArrowLeft: 1, ArrowRight: 3 };
var KEYMAP_FLIP_IJKL = { KeyI: 2, KeyK: 0, KeyJ: 1, KeyL: 3 };
function isLeft() { return keys.KeyA || (save.set.arrows && keys.ArrowLeft) || touchState.left; }
function isRight() { return keys.KeyD || (save.set.arrows && keys.ArrowRight) || touchState.right; }
function isJump() { return keys.KeyW || keys.Space || (save.set.arrows && keys.ArrowUp) || touchState.jump; }
function readMove() {
  var l = isLeft() ? 1 : 0, r = isRight() ? 1 : 0;
  if (!l && !r) latch.mode = 0;
  var mv = r - l;
  if (latch.mode === 1) mv = -mv;
  else if (latch.mode === 2) mv = 0;
  return mv;
}
function onFlipApplied(from, to) {
  var held = isLeft() || isRight();
  if (!held) { latch.mode = 0; return; }
  if ((from + 2) % 4 === to) latch.mode = latch.mode === 1 ? 0 : 1;
  else latch.mode = 2;
}
function pressFlip(sd) { inputQueue.flipScreen = sd; }
window.addEventListener('keydown', function (e) {
  AU.init();
  var c = e.code;
  if (usingTouch && !save.set.touch) { usingTouch = false; updateTouchVis(); }
  if (state.mode === 'editor' && !state.testing) { editorKey(e); return; }
  if (c === 'Tab' || c === 'Space' || c.indexOf('Arrow') === 0) e.preventDefault();
  if (e.repeat) { keys[c] = true; return; }
  keys[c] = true;
  if (state.shift && state.shift.pick) { var pn = ['Digit1', 'Digit2', 'Digit3'].indexOf(c); if (pn >= 0) takePower(pn); return; }
  if (state.mode === 'play') {
    if (c === 'Escape' || c === 'KeyP') { togglePause(); return; }
    if (state.paused) return;
    if (c === 'KeyW' || c === 'Space' || (save.set.arrows && c === 'ArrowUp')) inputQueue.jp = true;
    if (c === 'KeyE' || c === 'ShiftLeft' && false) inputQueue.act = true;
    if (c === 'KeyR') restartLevel(true);
    if (c === 'KeyH') toggleHint();
    var fd = KEYMAP_FLIP_IJKL[c];
    if (fd === undefined && !save.set.arrows) fd = KEYMAP_FLIP_ARROWS[c];
    if (fd !== undefined) pressFlip(fd);
  } else if (c === 'Escape') {
    goBack();
  }
});
window.addEventListener('keyup', function (e) { keys[e.code] = false; });
window.addEventListener('blur', function () { keys = {}; touchState = {}; clearTouchDown(); if (state.mode === 'play' && !state.paused && !state.over) togglePause(true); });
document.addEventListener('visibilitychange', function () {
  if (document.hidden) { if (state.mode === 'play' && !state.paused && !state.over) togglePause(true); persist(); }
});
window.addEventListener('pagehide', persist);
document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
document.addEventListener('dblclick', function (e) { e.preventDefault(); }, { passive: false });
document.addEventListener('touchmove', function (e) { if (!e.target.closest || !e.target.closest('.screen:not(.editor), .epal, textarea')) e.preventDefault(); }, { passive: false });
window.addEventListener('pointerdown', function (e) { AU.init(); if (e.pointerType === 'touch' && !usingTouch) { usingTouch = true; updateTouchVis(); } }, true);

// touch buttons
var touchBtns = document.querySelectorAll('#touch .tbtn');
var pointerToBtn = {};
function clearTouchDown() { for (var i = 0; i < touchBtns.length; i++) touchBtns[i].classList.remove('down'); pointerToBtn = {}; }
function tbDown(btn, id) {
  var k = btn.getAttribute('data-k');
  pointerToBtn[id] = btn; btn.classList.add('down');
  if (k === 'left' || k === 'right') touchState[k] = true;
  else if (k === 'jump') { touchState.jump = true; inputQueue.jp = true; }
  else if (k === 'act') inputQueue.act = true;
  else if (k === 'fu') pressFlip(2); else if (k === 'fd') pressFlip(0); else if (k === 'fl') pressFlip(1); else if (k === 'fr') pressFlip(3);
  if (navigator.vibrate && !save.set.reduce && k[0] === 'f') try { navigator.vibrate(8); } catch (er) { }
}
function tbUp(id) {
  var btn = pointerToBtn[id]; if (!btn) return;
  delete pointerToBtn[id];
  var k = btn.getAttribute('data-k');
  var still = false; for (var p in pointerToBtn) if (pointerToBtn[p] === btn) still = true;
  if (!still) { btn.classList.remove('down'); if (k === 'left' || k === 'right' || k === 'jump') touchState[k] = false; }
}
for (var ti = 0; ti < touchBtns.length; ti++) {
  (function (btn) {
    btn.addEventListener('pointerdown', function (e) { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch (er) { } tbDown(btn, e.pointerId); });
    btn.addEventListener('pointerup', function (e) { tbUp(e.pointerId); });
    btn.addEventListener('pointercancel', function (e) { tbUp(e.pointerId); });
    btn.addEventListener('lostpointercapture', function (e) { tbUp(e.pointerId); });
  })(touchBtns[ti]);
}
function updateTouchVis() {
  var show = (usingTouch || save.set.touch) && state.mode === 'play' && !state.paused && !state.over;
  $('touch').classList.toggle('hidden', !show);
  document.body.classList.toggle('touchmode', usingTouch || save.set.touch);
  document.body.classList.toggle('touchplay', show);
  layoutTouch();
}
var safe = { top: 64, bottom: 16, left: 12, right: 12 };
function layoutTouch() {
  var t = usingTouch || save.set.touch;
  var portrait = VH > VW;
  safe.top = 64;
  if (t && state.mode === 'play') {
    if (portrait) { safe.bottom = 200; safe.left = 8; safe.right = 8; }
    else { var sh = VH <= 520; safe.bottom = 12; safe.left = VW > 700 ? (sh ? 150 : 170) : 120; safe.right = VW > 700 ? (sh ? 240 : 300) : 225; if (VW - safe.left - safe.right < 260) { safe.left = 20; safe.right = 20; safe.bottom = 120; } }
  } else { safe.bottom = 46; safe.left = 12; safe.right = 12; }
  document.documentElement.style.setProperty('--tipOff', (t && state.mode === 'play' ? (portrait ? 190 : 0) : 0) + 'px');
}


/* =================== GAME STATE =================== */
var state = {
  mode: 'title', paused: false, over: false, level: null, L: null, w: null, time: 0, started: false,
  deaths: 0, attempts: 0, flipsRun: 0, chipsBefore: [false, false, false], acc: 0, dying: null, winT: 0,
  hint: null, testing: false, custom: false, hist: [], tipT: 0, sectorTab: 0, lastScreen: 'sTitle'
};
var cam = { x: 0, y: 0, ang: 0, s: 1, shake: 0, sx: 0, sy: 0, flash: 0, flashCol: '#fff' };
var botVis = { ang: 0, sx: 1, sy: 1, blink: 0, bob: 0 };

/* =================== PARTICLES =================== */
var PMAX = 500;
var parts = []; for (var pi = 0; pi < PMAX; pi++) parts.push({ on: false });
var pIdx = 0;
function spawn(x, y, vx, vy, life, col, size, kind, grav) {
  var p = parts[pIdx]; pIdx = (pIdx + 1) % PMAX;
  p.on = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = life; p.max = life; p.col = col; p.size = size; p.kind = kind || 0; p.g = grav || 0;
  return p;
}
function burst(x, y, n, col, spd, life, size, kind, grav) {
  if (save.set.reduce) n = Math.ceil(n / 3);
  for (var i = 0; i < n; i++) {
    var a = Math.random() * Math.PI * 2, s = spd * (0.3 + Math.random() * 0.7);
    spawn(x, y, Math.cos(a) * s, Math.sin(a) * s, life * (0.6 + Math.random() * 0.6), col, size * (0.6 + Math.random() * 0.8), kind, grav);
  }
}
function dust(x, y, g, n, col) {
  var d = DIRS[g], r = [d[1], -d[0]];
  if (save.set.reduce) n = Math.ceil(n / 2);
  for (var i = 0; i < n; i++) {
    var side = Math.random() < 0.5 ? -1 : 1, sp = 40 + Math.random() * 90;
    spawn(x + d[0] * 10, y + d[1] * 10, r[0] * side * sp - d[0] * 20 * Math.random(), r[1] * side * sp - d[1] * 20 * Math.random(), 0.35 + Math.random() * 0.25, col || '#9fd8ff', 2 + Math.random() * 2, 0);
  }
}
var popups = [];
function popup(x, y, text, col) { popups.push({ x: x, y: y, text: text, col: col || '#fff', t: 0, life: 1.1 }); if (popups.length > 12) popups.shift(); }
function shake(a) { if (!save.set.reduce) cam.shake = Math.max(cam.shake, a); }
function flash(a, col) { cam.flash = Math.max(cam.flash, save.set.reduce ? a * 0.3 : a); cam.flashCol = col || '#fff'; }

/* =================== LEVEL FLOW =================== */
function sectorColor(l) { return l && l.sector ? l.sector.color : '#2bc4ff'; }
function startLevel(level, opts) {
  opts = opts || {};
  AU.init();
  state.level = level;
  state.custom = !!opts.custom;
  if (!opts.shift) state.shift = null;
  $('hudPow').classList.add('hidden');
  state.testing = !!opts.testing;
  state.L = FC.parseLevel(level);
  state.deaths = 0; state.attempts = 0; state.bestRun = null;
  var rec = !state.custom && !state.shift ? lvRec(level.id) : null;
  state.chipsBefore = rec && rec.c ? rec.c.slice() : [false, false, false];
  state.mode = 'play';
  hideScreens();
  $('hud').classList.remove('hidden');
  $('hudLevel').textContent = (state.custom ? (state.testing ? 'TEST · ' : 'CUSTOM · ') : level.id + ' · ') + level.name;
  $('hudPar').textContent = level.par ? 'PAR ' + level.par.toFixed(1) : '';
  $('btnHint').classList.toggle('hidden', !level.hint);
  state.hint = null; $('btnHint').classList.remove('on');
  cacheDirty = true;
  restartLevel(false);
  cam.ang = ANG[state.w.g]; botVis.ang = ANG[state.w.g];
  snapCamera();
  showTip();
  AU.setIntensity(level.tip === 'challenge' ? 0.8 : (level.sector && level.sector.bonus ? 0.9 : 0.2));
  updateTouchVis();
  // first-run controls card
  if (!save.seen.controls && !state.custom) { save.seen.controls = 1; markDirty(); showControlsCard(); }
}
function restartLevel(manual) {
  if (manual && state.w && state.started && !state.w.won) { AU.play('restart'); if (state.shift) shiftCrash(true); }
  state.w = FC.createWorld(state.L);
  if (state.shift) { state.w.mods = state.shift.mods; state.rewLeft = manual || !state.keepRew ? state.shift.rew : state.rewLeft; }
  state.snaps = [];
  state.time = 0; state.started = false; state.over = false; state.dying = null; state.winT = 0;
  state.flipsRun = 0; state.attempts++;
  state.hist = [];
  state.acc = 0;
  state.prev = snapshot(state.w);
  latch.mode = 0;
  inputQueue.jp = inputQueue.act = false; inputQueue.flipScreen = -1;
  cacheDirty = true;
  if (state.hint) resetGhost();
  updateChipsHud();
  if (manual) { flash(0.25, '#2bc4ff'); }
}
function snapshot(w) {
  return { px: w.p.x, py: w.p.y, kx: w.k.x, ky: w.k.y, b: w.boxes.map(function (b) { return [b.x, b.y]; }), pl: w.plats.map(function (p) { return [p.x, p.y]; }) };
}
function updateChipsHud() {
  var w = state.w, L = state.L, html = '';
  for (var i = 0; i < L.chips.length; i++) {
    var cls = w.chips[i] ? 'on' : (state.chipsBefore[i] ? 'old' : '');
    html += '<div class="chipi ' + cls + '"></div>';
  }
  $('hudChips').innerHTML = html;
  $('hudChips').classList.toggle('hidden', !L.chips.length);
}
var TIPS = {
  move: { k: '<kbd>A</kbd> <kbd>D</kbd> move · <kbd>W</kbd>/<kbd>Space</kbd> jump (hold for higher) · <kbd>E</kbd> grab the glowing package, hop up the steps and carry it to the exit', t: '◀ ▶ move · JUMP to jump (hold for higher) · GRAB the glowing package, hop up the steps and carry it to the exit' },
  flipup: { k: 'Press <kbd>↑</kbd> (or <kbd>I</kbd>) to flip gravity up. Walk the ceiling over the wall, then flip <kbd>↓</kbd> to come back down. Walls too tall to jump always need a flip.', t: 'Tap ▲ on the FLIP pad to fall to the ceiling. Tap ▼ to come back down.' },
  flipside: { k: 'Flip <kbd>←</kbd> / <kbd>→</kbd> and a wall becomes your floor. Spikes are deadly, walls are safe.', t: 'Flip ◀ or ▶ and a wall becomes your floor. Avoid the spikes.' },
  spikes: { k: 'Long flips cross the whole room. Pick the flip that lands you somewhere safe.', t: 'Long flips cross the whole room. Pick the flip that lands you somewhere safe.' },
  grate: { k: 'Grates stop you but not the package. Fields stop the package, and you too while carrying it. <kbd>E</kbd> drops it.', t: 'Grates stop you but not the package. Fields stop the package, and you too while carrying it. GRAB drops it.' },
  glass: { k: 'Glass shatters when you slam into it fast. Fall from far away to break through.', t: 'Glass shatters when you slam into it fast. Fall from far away to break through.' },
  soft: { k: 'This glass hangs over spikes. Get close before you flip onto it.', t: 'This glass hangs over spikes. Get close before you flip onto it.' },
  chute: { k: 'The package falls with gravity too. Drop it down the chute and meet it at the bottom.', t: 'The package falls with gravity too. Drop it down the chute and meet it at the bottom.' },
  midair: { k: 'You can flip again in mid-air. Chain flips to steer around the spikes.', t: 'You can flip again in mid-air. Chain flips to steer around the spikes.' },
  challenge: { k: 'Challenge room. Everything you have learned, all at once.', t: 'Challenge room. Everything you have learned, all at once.' },
  box: { k: 'Walk into crates to push them. A crate on a pressure plate holds its door open.', t: 'Walk into crates to push them. A crate on a pressure plate holds its door open.' },
  switch: { k: 'Touch a switch to toggle its doors. Touch it again to toggle them back.', t: 'Touch a switch to toggle its doors. Touch it again to toggle them back.' },
  conveyor: { k: 'Conveyor belts carry you, crates and the package along their surface.', t: 'Conveyor belts carry you, crates and the package along their surface.' },
  corner: { k: 'Crates fall when you flip, too. Wedge one in a corner so it stays on the plate.', t: 'Crates fall when you flip, too. Wedge one in a corner so it stays on the plate.' },
  stool: { k: 'Too high to jump? Push a crate over and use it as a step.', t: 'Too high to jump? Push a crate over and use it as a step.' },
  weigh: { k: 'The package is heavy enough to hold a plate down. You will need it back, though.', t: 'The package is heavy enough to hold a plate down. You will need it back, though.' },
  toggle: { k: 'Flying past a switch toggles it too. Plan your route.', t: 'Flying past a switch toggles it too. Plan your route.' },
  boxglass: { k: 'A falling crate smashes glass just like you do.', t: 'A falling crate smashes glass just like you do.' },
  wallbelt: { k: 'Belts on walls work sideways. Flip onto them and ride.', t: 'Belts on walls work sideways. Flip onto them and ride.' },
  laser: { k: 'Lasers fry you and the package. Crates block the beam.', t: 'Lasers fry you and the package. Crates block the beam.' },
  pulse: { k: 'Striped emitters pulse on and off. Watch the rhythm, then go.', t: 'Striped emitters pulse on and off. Watch the rhythm, then go.' },
  lock: { k: 'Purple zones lock gravity. You cannot flip while you are inside one.', t: 'Purple zones lock gravity. You cannot flip while you are inside one.' },
  lift: { k: 'Moving platforms carry whatever rests on them.', t: 'Moving platforms carry whatever rests on them.' },
  portal: { k: 'Portals link in pairs and keep your speed. Fall in fast, fly out fast.', t: 'Portals link in pairs and keep your speed. Fall in fast, fly out fast.' },
  post: { k: 'The package can take a portal without you. Drop it in, then go and meet it.', t: 'The package can take a portal without you. Drop it in, then go and meet it.' },
  loop: { k: 'Fall through a portal again and again to build speed, then smash the glass.', t: 'Fall through a portal again and again to build speed, then smash the glass.' },
  bonus: { k: 'Null Sector. No hints of mercy here.', t: 'Null Sector. No hints of mercy here.' },
  custom: { k: '', t: '' }
};
function tipText(key) {
  var t = TIPS[key]; if (!t) return '';
  var txt = (usingTouch ? t.t : t.k);
  if (save.set.arrows && !usingTouch) txt = txt.replace(/<kbd>↑<\/kbd> \(or <kbd>I<\/kbd>\)/, '<kbd>I</kbd>').replace(/<kbd>↓<\/kbd>/g, '<kbd>K</kbd>').replace(/<kbd>←<\/kbd> \/ <kbd>→<\/kbd>/, '<kbd>J</kbd> / <kbd>L</kbd>');
  return txt;
}
function showTip() {
  var key = state.level.tip;
  var txt = tipText(key);
  if (!txt) { $('tip').classList.add('hidden'); state.tipT = 0; return; }
  $('tip').innerHTML = txt; $('tip').classList.remove('hidden'); $('tip').style.opacity = 1;
  // early Cargo Bay rooms keep their tip up much longer while players learn the basics
  var li = state.level && state.level.sector && state.level.sector.id === 's1' ? state.level.li : 99;
  state.tipT = li <= 2 ? 45 : li <= 5 ? 25 : 11;
}
var toastT = 0;
function toast(msg, col) { var el = $('toast'); el.textContent = msg; el.style.borderColor = col || '#ff3ccf'; el.classList.remove('hidden'); toastT = 1.6; }
function showControlsCard() {
  var k = usingTouch ? '<p>Left: <b>◀ ▶</b> move. Right: <b>FLIP pad</b> flips gravity toward that edge of the screen, <b>JUMP</b>, <b>GRAB</b> picks up or drops the package.</p>'
    : '<table><tr><td><kbd>A</kbd> <kbd>D</kbd></td><td>Move</td></tr><tr><td><kbd>W</kbd> <kbd>Space</kbd></td><td>Jump (hold for higher)</td></tr><tr><td><kbd>' + (save.set.arrows ? 'I J K L' : '← ↑ → ↓') + '</kbd></td><td>Flip gravity toward that side of the screen</td></tr><tr><td><kbd>E</kbd></td><td>Pick up / drop the package</td></tr><tr><td><kbd>R</kbd></td><td>Instant restart</td></tr><tr><td><kbd>H</kbd></td><td>Hint ghost</td></tr><tr><td><kbd>Esc</kbd> <kbd>P</kbd></td><td>Pause</td></tr></table>';
  dialog('Courier controls', '<div class="how">' + k + '<p>Carry the package to the glowing exit hatch. Collect the 3 hidden data chips if you can.</p></div>', [{ t: 'Let\'s go', primary: true }], true);
}

function finishWin() {
  var w = state.w, l = state.level;
  state.over = true;
  var t = state.time;
  AU.play('win');
  burst(w.p.x, w.p.y, 40, '#39ff7a', 320, 0.9, 4, 1);
  burst(w.p.x, w.p.y, 20, '#ffc800', 220, 1.1, 3, 1);
  flash(0.4, '#39ff7a'); shake(6);
  save.st.deliveries++;
  if (state.shift) { shiftWin(); return; }
  var chipsNow = w.chips.slice();
  var newChips = 0, gold = false, newBest = false, firstClear = false, wasGold = false;
  if (!state.custom) {
    var r = save.lv[l.id] || (save.lv[l.id] = { d: 0, b: null, c: [false, false, false], m: 0 });
    firstClear = !r.d;
    wasGold = !!r.m;
    r.d = 1;
    if (r.b == null || t < r.b) { newBest = r.b != null; r.b = Math.round(t * 100) / 100; }
    for (var i = 0; i < chipsNow.length; i++) if (chipsNow[i] && !r.c[i]) { r.c[i] = true; newChips++; }
    if (l.par && t <= l.par) { gold = true; r.m = 1; }
    persist();
  } else if (state.testing) {
    editorState.verified = true;
  }
  setTimeout(function () { if (state.mode === 'play' && state.over) showResult(t, chipsNow, newChips, gold && !wasGold, newBest, firstClear); }, save.set.reduce ? 350 : 900);
}
function showResult(t, chipsNow, newChips, newGold, newBest, firstClear) {
  var l = state.level;
  $('hud').classList.add('hidden'); $('tip').classList.add('hidden');
  updateTouchVis();
  $('rHead').textContent = state.testing ? 'TEST PASSED' : 'DELIVERED';
  $('rName').textContent = (state.custom ? '' : l.id + ' · ') + l.name;
  $('rTime').textContent = fmtTime(t);
  var rec = !state.custom ? lvRec(l.id) : null;
  var med = '';
  if (l.par) {
    if (t <= l.par) med = '<div class="medal"></div>' + (newGold ? 'GOLD MEDAL!' : 'Under par');
    else med = '<span style="color:#6f8aa3">Par ' + l.par.toFixed(1) + 's: ' + (t - l.par).toFixed(2) + 's to gold</span>';
  }
  $('rMedal').innerHTML = med;
  if (newGold) setTimeout(function () { AU.play('medal'); }, 250);
  var got = chipsNow.filter(Boolean).length;
  var rows = [
    ['Best time', rec ? fmtTime(rec.b) + (newBest ? ' NEW!' : '') : fmtTime(t)],
    ['Data chips', got + ' / ' + chipsNow.length + (newChips ? '  (+' + newChips + ' new)' : '')],
    ['Restarts', String(state.attempts - 1)],
    ['Flips', String(state.flipsRun)]
  ];
  if (!state.custom) rows.push(['Total chips', totalChips() + '']);
  $('rGrid').innerHTML = rows.map(function (r) { return '<div>' + r[0] + '</div><div class="' + (/NEW|\+/.test(r[1]) ? 'new' : '') + '">' + esc(r[1]) + '</div>'; }).join('');
  var next = nextLevelOf(l);
  $('rNext').classList.toggle('hidden', state.custom || !next);
  $('rNext').textContent = next && next.sector !== l.sector ? 'Next sector' : 'Next room';
  $('rLevels').textContent = state.testing ? 'Back to editor' : (state.custom ? 'My rooms' : 'Room select');
  showScreen('sResult');
  // unlock notices
  if (!state.custom) {
    var msgs = [];
    if (firstClear && l.li === l.sector.levels.length - 1 && !l.sector.bonus) msgs.push('Sector cleared!');
    SKINS.forEach(function (s) { if (s.need > 0 && totalChips() >= s.need && totalChips() - newChips < s.need) msgs.push('New skin: ' + s.name); });
    if (totalChips() >= BONUS_CHIPS && totalChips() - newChips < BONUS_CHIPS) msgs.push('Null Sector unlocked!');
    if (msgs.length) setTimeout(function () { toast(msgs.join(' · '), '#ffc800'); }, 500);
  }
  setTimeout(function () { var b = $('rNext').classList.contains('hidden') ? $('rAgain') : $('rNext'); try { b.focus({ preventScroll: true }); } catch (e) { } }, 50);
}
function nextLevelOf(l) {
  if (!l || !l.sector) return null;
  var s = l.sector;
  if (l.li + 1 < s.levels.length) { var n = s.levels[l.li + 1]; return levelUnlocked(n) ? n : null; }
  var ns = SECTORS[l.si + 1];
  if (ns && sectorUnlocked(l.si + 1)) return ns.levels[0];
  return null;
}

/* =================== HINT GHOST =================== */
function toggleHint() {
  if (!state.level || !state.level.hint || state.mode !== 'play') return;
  if (state.hint) { state.hint = null; $('btnHint').classList.remove('on'); return; }
  state.hint = { frames: FC.decodeRec(state.level.hint) };
  resetGhost();
  $('btnHint').classList.add('on');
  toast('Hint: follow the ghost for the first move', '#2bc4ff');
}
function resetGhost() {
  var h = state.hint; if (!h) return;
  h.w = FC.createWorld(state.L); h.i = 0; h.hold = 0; h.prevx = h.w.p.x; h.prevy = h.w.p.y; h.trail = [];
}
function stepGhost() {
  var h = state.hint; if (!h || !h.w) return;
  if (h.i >= h.frames.length || h.w.dead || h.w.won) {
    h.hold++;
    if (h.hold > 70) resetGhost();
    return;
  }
  h.prevx = h.w.p.x; h.prevy = h.w.p.y;
  var f = h.frames[h.i++];
  FC.step(h.w, f);
  for (var i = 0; i < h.w.ev.length; i++) if (h.w.ev[i].t === 'flip') popup(h.w.p.x, h.w.p.y - 4, 'FLIP ' + ['▼', '◀', '▲', '▶'][screenOfWorld(h.w.ev[i].to)], '#2bc4ff');
  if (h.i % 3 === 0) { h.trail.push([h.w.p.x, h.w.p.y]); if (h.trail.length > 40) h.trail.shift(); }
}
function screenOfWorld(wg) {
  // which screen direction does world gravity dir wg point to, given the player's gravity
  for (var sd = 0; sd < 4; sd++) if (screenDirToWorld(sd, state.w.g) === wg) return sd;
  return 0;
}

/* =================== SIM TICK =================== */
var testFeed = null;
function tick() {
  var w = state.w;
  var inp = { mv: readMove(), jump: !!isJump(), jp: inputQueue.jp, act: inputQueue.act, flip: -1 };
  if (inputQueue.flipScreen >= 0) inp.flip = screenDirToWorld(inputQueue.flipScreen, w.g);
  if (testFeed && testFeed.length) inp = testFeed.shift();
  inputQueue.jp = false; inputQueue.act = false; inputQueue.flipScreen = -1;
  if (!state.started && (inp.mv || inp.jp || inp.act || inp.flip >= 0)) state.started = true;
  state.prev = snapshot(w);
  var gBefore = w.g;
  FC.step(w, inp);
  if (state.started) state.time += FC.DT;
  if (state.shift) { if (state.rewLeft > 0 && !w.dead && w.f % 12 === 0) { state.snaps.push(FC.cloneWorld(w)); if (state.snaps.length > 10) state.snaps.shift(); } shiftTick(); if (state.over) return; }
  handleEvents(w, gBefore);
  state.hist.push([w.p.x, w.p.y, w.g]); if (state.hist.length > 45) state.hist.shift();
  if (state.hint) stepGhost();
  if (w.dead && !state.dying) startDying();
  else if (w.won && !state.over) finishWin();
}
function handleEvents(w, gBefore) {
  var col = sectorColor(state.level);
  for (var i = 0; i < w.ev.length; i++) {
    var e = w.ev[i];
    switch (e.t) {
      case 'jump': AU.play('jump'); botVis.sx = 0.8; botVis.sy = 1.25; dust(w.p.x, w.p.y, w.g, 5); break;
      case 'land':
        if (e.kind === 'p') { AU.play('land', { v: e.v }); var sq = clamp(e.v / 700, 0.1, 0.45); botVis.sx = 1 + sq; botVis.sy = 1 - sq; dust(e.x, e.y, w.g, Math.round(4 + e.v / 60)); if (e.v > 480) shake(e.v / 140); }
        else { AU.play('boxland', { v: e.v }); dust(e.x, e.y, w.g, 6, e.kind === 'k' ? '#ff9be6' : '#9fb4c8'); if (e.v > 450) shake(2); }
        break;
      case 'flip':
        AU.play('flip'); state.flipsRun++; save.st.flips++;
        onFlipApplied(e.from, e.to);
        burst(w.p.x, w.p.y, 14, col, 160, 0.45, 2.5, 1);
        shake(2.5);
        break;
      case 'noflip': AU.play('noflip'); if (e.lock) popup(w.p.x, w.p.y - 20, 'LOCKED', '#9b7bff'); break;
      case 'pickup': AU.play('pickup'); burst(e.x, e.y, 10, '#ff3ccf', 120, 0.4, 2.5, 1); break;
      case 'drop': AU.play('drop'); break;
      case 'nograb': AU.play('nograb'); break;
      case 'chip': AU.play('chip'); burst(e.x, e.y, 22, '#ffc800', 200, 0.7, 3, 1); popup(e.x, e.y - 10, state.shift ? (state.shift.chipT ? '+$40  +' + state.shift.chipT + 's' : '+$40') : state.chipsBefore[e.i] ? 'CHIP' : '+1 CHIP', '#ffc800'); updateChipsHud(); flash(0.12, '#ffc800'); break;
      case 'glass': AU.play('glass'); shake(5); for (var g = 0; g < (save.set.reduce ? 4 : 12); g++) spawn(e.x + (Math.random() - 0.5) * 28, e.y + (Math.random() - 0.5) * 28, (Math.random() - 0.5) * 300, (Math.random() - 0.5) * 300, 0.8 + Math.random() * 0.5, '#bff1ff', 3 + Math.random() * 4, 2, 700); cacheDirty = true; break;
      case 'switch': AU.play('switch', { on: e.on }); popup(e.x, e.y - 18, e.on ? 'ON' : 'OFF', CHCOL[e.ch]); break;
      case 'plate': AU.play('plate', { on: e.on }); break;
      case 'door': AU.play('door', { open: e.open }); break;
      case 'portal': AU.play('portal'); burst(e.x, e.y, 10, '#9b7bff', 120, 0.4, 2.5, 1); burst(e.x2, e.y2, 14, '#39ff7a', 160, 0.5, 2.5, 1); if (e.kind === 'p') { state.prev.px = e.x2; state.prev.py = e.y2; } break;
      case 'needpkg': AU.play('needpkg'); popup(w.p.x, w.p.y - 22, 'NEED THE PACKAGE', '#ff3ccf'); break;
      case 'die': break;
      case 'pkgdie': AU.play('pkgdie'); burst(e.x, e.y, 30, '#ff3ccf', 260, 0.7, 3, 1); popup(e.x, e.y - 16, 'PACKAGE LOST', '#ff3ccf'); break;
    }
  }
}
function rewind() {
  var w = state.snaps[0]; state.rewLeft--; state.w = w; state.snaps = []; state.dying = null; state.hist = []; state.acc = 0; state.prev = snapshot(w); latch.mode = 0; cacheDirty = true; updateChipsHud();
  AU.play('portal'); popup(w.p.x, w.p.y - 20, 'REWIND', '#2bc4ff'); flash(0.3, '#2bc4ff'); toast('Rewind used. Next crash restarts the room.', '#2bc4ff');
}
function startDying() {
  var w = state.w;
  state.deaths++; save.st.deaths++; markDirty();
  if (w.dead !== 'pkglaser' && w.dead !== 'pkgcrush') {
    AU.play('die');
    burst(w.p.x, w.p.y, 26, '#ff3ccf', 260, 0.6, 3, 1);
    burst(w.p.x, w.p.y, 12, '#2bc4ff', 180, 0.5, 2, 1);
  }
  shake(7); flash(0.35, '#ff3ccf');
  state.dying = { t: 0, dur: save.set.reduce ? 0.25 : 0.55, hist: state.hist.slice() };
}

/* =================== CAMERA =================== */
function angDiff(a, b) { var d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }
function viewMetrics(ang) {
  var L = state.L, rw = L.W * T, rh = L.H * T;
  var c = Math.abs(Math.cos(ang)), s = Math.abs(Math.sin(ang));
  var ew = c * rw + s * rh, eh = s * rw + c * rh;
  var aw = Math.max(100, VW - safe.left - safe.right), ah = Math.max(100, VH - safe.top - safe.bottom);
  var fit = Math.min(aw / (ew + T * 1.1), ah / (eh + T * 1.1));
  var minS = Math.min(aw, ah) / (13.5 * T);
  var sc = Math.max(fit, Math.min(minS, 2.2));
  sc = Math.min(sc, 2.6);
  return { s: sc, aw: aw, ah: ah, cx: safe.left + aw / 2, cy: safe.top + ah / 2, rw: rw, rh: rh };
}
function camTarget(m, px, py) {
  // world-space half extents visible
  var c = Math.abs(Math.cos(cam.ang)), s = Math.abs(Math.sin(cam.ang));
  var hx = (c * m.aw + s * m.ah) / (2 * m.s), hy = (s * m.aw + c * m.ah) / (2 * m.s);
  var tx = m.rw <= hx * 2 ? m.rw / 2 : clamp(px, hx - T * 0.5, m.rw - hx + T * 0.5);
  var ty = m.rh <= hy * 2 ? m.rh / 2 : clamp(py, hy - T * 0.5, m.rh - hy + T * 0.5);
  return [tx, ty];
}
function snapCamera() {
  if (!state.w) return;
  var m = viewMetrics(cam.ang); cam.s = m.s;
  var t = camTarget(m, state.w.p.x, state.w.p.y); cam.x = t[0]; cam.y = t[1];
}
function updateCamera(dt) {
  var w = state.w; if (!w) return;
  var k = save.set.reduce ? 40 : 13;
  var target = ANG[w.g];
  cam.ang += angDiff(cam.ang, target) * (1 - Math.exp(-k * dt));
  botVis.ang += angDiff(botVis.ang, target) * (1 - Math.exp(-24 * dt));
  var m = viewMetrics(cam.ang);
  cam.s = lerp(cam.s, m.s, 1 - Math.exp(-10 * dt));
  var t = camTarget(m, w.p.x, w.p.y);
  cam.x = lerp(cam.x, t[0], 1 - Math.exp(-8 * dt)); cam.y = lerp(cam.y, t[1], 1 - Math.exp(-8 * dt));
  cam.shake = Math.max(0, cam.shake - dt * 30);
  cam.sx = (Math.random() - 0.5) * cam.shake * 2; cam.sy = (Math.random() - 0.5) * cam.shake * 2;
  cam.flash = Math.max(0, cam.flash - dt * 2.2);
  botVis.sx = lerp(botVis.sx, 1, 1 - Math.exp(-14 * dt)); botVis.sy = lerp(botVis.sy, 1, 1 - Math.exp(-14 * dt));
}


/* =================== RENDER =================== */
var CHCOL = ['#ff4d6d', '#ffc800', '#39ff7a'];
var PORTCOL = ['#2bc4ff', '#2bc4ff', '#ff9a3c', '#ff9a3c'];
var stars = [];
(function () { var s = 99; function r() { s = (s * 16807) % 2147483647; return s / 2147483647; } for (var i = 0; i < 260; i++) stars.push([r() * 2 - 1, r() * 2 - 1, r() * 1.6 + 0.3, r()]); })();
var tileCache = null, cacheScale = 0;
function isSolidVisual(t) { return t === TL.WALL || t === TL.EMIT || t === TL.EMIT_A || t === TL.EMIT_B || t === TL.CW || t === TL.CCW; }
function wallAt(L, tiles, x, y) { if (x < 0 || y < 0 || x >= L.W || y >= L.H) return true; var t = tiles[y * L.W + x]; return t === TL.WALL; }
function anySolidAt(L, tiles, x, y) { if (x < 0 || y < 0 || x >= L.W || y >= L.H) return true; var t = tiles[y * L.W + x]; return FC.solidType(t) || t === TL.DOOR || t === TL.GRATE; }
function attachDir(L, tiles, x, y) {
  // direction (0 down,1 left,2 up,3 right) of the wall the object is attached to
  if (anySolidAt(L, tiles, x, y + 1)) return 0;
  if (anySolidAt(L, tiles, x, y - 1)) return 2;
  if (anySolidAt(L, tiles, x - 1, y)) return 1;
  if (anySolidAt(L, tiles, x + 1, y)) return 3;
  return 0;
}
function buildCache(L, tiles, col) {
  var cs = cacheScale;
  var c = tileCache && tileCache.width === L.W * T * cs && tileCache.height === L.H * T * cs ? tileCache : document.createElement('canvas');
  c.width = L.W * T * cs; c.height = L.H * T * cs;
  var g = c.getContext('2d');
  g.setTransform(cs, 0, 0, cs, 0, 0);
  g.clearRect(0, 0, L.W * T, L.H * T);
  var x, y, t, i;
  // interior
  for (y = 0; y < L.H; y++) for (x = 0; x < L.W; x++) {
    t = tiles[y * L.W + x];
    if (t === TL.WALL) continue;
    g.fillStyle = ((x + y) & 1) ? '#070c14' : '#080e17';
    g.fillRect(x * T, y * T, T, T);
  }
  g.strokeStyle = 'rgba(40,90,130,0.10)'; g.lineWidth = 1;
  g.beginPath();
  for (y = 0; y < L.H; y++) for (x = 0; x < L.W; x++) { if (tiles[y * L.W + x] === TL.WALL) continue; g.rect(x * T + 0.5, y * T + 0.5, T - 1, T - 1); }
  g.stroke();
  // lock zones
  for (y = 0; y < L.H; y++) for (x = 0; x < L.W; x++) {
    if (tiles[y * L.W + x] !== TL.LOCK) continue;
    g.fillStyle = 'rgba(120,80,230,0.16)'; g.fillRect(x * T, y * T, T, T);
    g.save(); g.beginPath(); g.rect(x * T, y * T, T, T); g.clip();
    g.strokeStyle = 'rgba(155,123,255,0.28)'; g.lineWidth = 2;
    for (i = -T; i < T * 2; i += 8) { g.beginPath(); g.moveTo(x * T + i, y * T); g.lineTo(x * T + i - T, y * T + T); g.stroke(); }
    g.restore();
    g.strokeStyle = 'rgba(155,123,255,0.55)'; g.lineWidth = 1.5;
    if (!(x > 0 && tiles[y * L.W + x - 1] === TL.LOCK)) { g.beginPath(); g.moveTo(x * T + 1, y * T); g.lineTo(x * T + 1, y * T + T); g.stroke(); }
    if (!(x < L.W - 1 && tiles[y * L.W + x + 1] === TL.LOCK)) { g.beginPath(); g.moveTo(x * T + T - 1, y * T); g.lineTo(x * T + T - 1, y * T + T); g.stroke(); }
    if (!(y > 0 && tiles[(y - 1) * L.W + x] === TL.LOCK)) { g.beginPath(); g.moveTo(x * T, y * T + 1); g.lineTo(x * T + T, y * T + 1); g.stroke(); }
    if (!(y < L.H - 1 && tiles[(y + 1) * L.W + x] === TL.LOCK)) { g.beginPath(); g.moveTo(x * T, y * T + T - 1); g.lineTo(x * T + T, y * T + T - 1); g.stroke(); }
  }
  // platform tracks
  for (i = 0; i < L.plats.length; i++) {
    var pl = L.plats[i];
    if (!pl.dx && !pl.dy) continue;
    g.strokeStyle = 'rgba(111,138,163,0.35)'; g.lineWidth = 2; g.setLineDash([4, 6]);
    g.beginPath(); g.moveTo(pl.x + pl.w / 2, pl.y + pl.h / 2); g.lineTo(pl.x + pl.dx + pl.w / 2, pl.y + pl.dy + pl.h / 2); g.stroke();
    g.setLineDash([]);
    g.strokeStyle = 'rgba(111,138,163,0.35)'; g.strokeRect(pl.x + pl.dx + 2, pl.y + pl.dy + 2, pl.w - 4, pl.h - 4);
  }
  // walls
  for (y = 0; y < L.H; y++) for (x = 0; x < L.W; x++) {
    t = tiles[y * L.W + x];
    if (t !== TL.WALL) continue;
    var inner = wallAt(L, tiles, x - 1, y) && wallAt(L, tiles, x + 1, y) && wallAt(L, tiles, x, y - 1) && wallAt(L, tiles, x, y + 1);
    g.fillStyle = inner ? '#060a11' : '#0c1522';
    g.fillRect(x * T, y * T, T, T);
    if (!inner) {
      g.fillStyle = 'rgba(255,255,255,0.03)'; g.fillRect(x * T + 3, y * T + 3, T - 6, T - 6);
      g.fillStyle = 'rgba(214,236,255,0.10)';
      g.fillRect(x * T + 5, y * T + 5, 2, 2); g.fillRect(x * T + T - 7, y * T + 5, 2, 2); g.fillRect(x * T + 5, y * T + T - 7, 2, 2); g.fillRect(x * T + T - 7, y * T + T - 7, 2, 2);
    } else if ((x * 7 + y * 13) % 5 === 0) {
      g.fillStyle = 'rgba(43,196,255,0.05)'; g.fillRect(x * T + 10, y * T + 10, 12, 12);
    }
  }
  // glowing edges
  g.save();
  g.strokeStyle = col; g.lineWidth = 2; g.shadowColor = col; g.shadowBlur = 10; g.lineCap = 'round';
  g.beginPath();
  for (y = 0; y < L.H; y++) for (x = 0; x < L.W; x++) {
    if (tiles[y * L.W + x] !== TL.WALL) continue;
    var X = x * T, Y = y * T;
    if (y > 0 && !wallAt(L, tiles, x, y - 1)) { g.moveTo(X + 1, Y + 1); g.lineTo(X + T - 1, Y + 1); }
    if (y < L.H - 1 && !wallAt(L, tiles, x, y + 1)) { g.moveTo(X + 1, Y + T - 1); g.lineTo(X + T - 1, Y + T - 1); }
    if (x > 0 && !wallAt(L, tiles, x - 1, y)) { g.moveTo(X + 1, Y + 1); g.lineTo(X + 1, Y + T - 1); }
    if (x < L.W - 1 && !wallAt(L, tiles, x + 1, y)) { g.moveTo(X + T - 1, Y + 1); g.lineTo(X + T - 1, Y + T - 1); }
  }
  g.stroke();
  g.restore();
  // static tile art
  for (y = 0; y < L.H; y++) for (x = 0; x < L.W; x++) {
    t = tiles[y * L.W + x];
    var X2 = x * T, Y2 = y * T;
    if (t === TL.SPIKE) drawSpikes(g, X2, Y2, attachDir(L, tiles, x, y));
    else if (t === TL.GLASS) drawGlass(g, X2, Y2);
    else if (t === TL.GRATE) drawGrate(g, X2, Y2);
    else if (t === TL.CW || t === TL.CCW) {
      g.fillStyle = '#101a28'; g.fillRect(X2, Y2, T, T);
      g.strokeStyle = '#3a5068'; g.lineWidth = 2; g.strokeRect(X2 + 1, Y2 + 1, T - 2, T - 2);
      g.fillStyle = '#1b2a3c'; g.beginPath(); g.arc(X2 + T / 2, Y2 + T / 2, 7, 0, 7); g.fill();
      g.strokeStyle = '#5c7a96'; g.lineWidth = 1.5; g.beginPath(); g.arc(X2 + T / 2, Y2 + T / 2, 7, 0, 7); g.stroke();
    }
    else if (t === TL.EMIT || t === TL.EMIT_A || t === TL.EMIT_B) {
      g.fillStyle = '#1a0d18'; g.fillRect(X2, Y2, T, T);
      g.strokeStyle = t === TL.EMIT ? '#ff3c6e' : '#ff9a3c'; g.lineWidth = 2; g.strokeRect(X2 + 2, Y2 + 2, T - 4, T - 4);
      if (t !== TL.EMIT) { g.save(); g.beginPath(); g.rect(X2 + 3, Y2 + 3, T - 6, T - 6); g.clip(); g.strokeStyle = 'rgba(255,154,60,0.35)'; for (i = -T; i < T * 2; i += 7) { g.beginPath(); g.moveTo(X2 + i, Y2); g.lineTo(X2 + i + T, Y2 + T); g.stroke(); } g.restore(); }
    }
  }
  tileCache = c;
  return c;
}
function drawSpikes(g, X, Y, dir) {
  g.save(); g.translate(X + T / 2, Y + T / 2); g.rotate([0, Math.PI / 2, Math.PI, -Math.PI / 2][dir]);
  // spikes point up (away from wall below) in local frame
  var grd = g.createLinearGradient(0, T / 2, 0, -T / 2 + 6);
  grd.addColorStop(0, '#5a0f45'); grd.addColorStop(1, '#ff3ccf');
  g.fillStyle = grd; g.strokeStyle = '#ffb3ec'; g.lineWidth = 1;
  for (var i = 0; i < 3; i++) {
    var bx = -T / 2 + i * T / 3;
    g.beginPath(); g.moveTo(bx + 1, T / 2); g.lineTo(bx + T / 6, -T / 2 + 7); g.lineTo(bx + T / 3 - 1, T / 2); g.closePath(); g.fill(); g.stroke();
  }
  g.restore();
}
function drawGlass(g, X, Y) {
  g.fillStyle = 'rgba(120,220,255,0.16)'; g.fillRect(X + 1, Y + 1, T - 2, T - 2);
  g.strokeStyle = 'rgba(190,240,255,0.75)'; g.lineWidth = 1.5; g.strokeRect(X + 1.5, Y + 1.5, T - 3, T - 3);
  g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(X + 7, Y + 20); g.lineTo(X + 18, Y + 7); g.moveTo(X + 12, Y + 26); g.lineTo(X + 26, Y + 11); g.stroke();
}
function drawGrate(g, X, Y) {
  g.fillStyle = 'rgba(20,34,48,0.85)'; g.fillRect(X, Y, T, T);
  g.strokeStyle = '#4d7490'; g.lineWidth = 2;
  g.beginPath();
  for (var i = 4; i < T; i += 7) { g.moveTo(X + i, Y + 1); g.lineTo(X + i, Y + T - 1); g.moveTo(X + 1, Y + i); g.lineTo(X + T - 1, Y + i); }
  g.stroke();
  g.strokeStyle = '#6f8aa3'; g.lineWidth = 1; g.strokeRect(X + 0.5, Y + 0.5, T - 1, T - 1);
}

function drawBackground(time) {
  var g = ctx;
  g.setTransform(DPR, 0, 0, DPR, 0, 0); overlayOn = true;
  var grd = g.createRadialGradient(VW * 0.5, VH * 0.4, 0, VW * 0.5, VH * 0.5, Math.max(VW, VH) * 0.8);
  grd.addColorStop(0, '#0a1220'); grd.addColorStop(1, '#05070c');
  g.fillStyle = grd; g.fillRect(0, 0, VW, VH);
  var R = Math.max(VW, VH) * 0.75, a = cam.ang * 0.6 + time * 0.004;
  var ca = Math.cos(a), sa = Math.sin(a);
  for (var i = 0; i < stars.length; i++) {
    var s = stars[i], x = s[0] * R, y = s[1] * R;
    var sx = VW / 2 + x * ca - y * sa, sy = VH / 2 + x * sa + y * ca;
    if (sx < -2 || sy < -2 || sx > VW + 2 || sy > VH + 2) continue;
    var tw = 0.5 + 0.5 * Math.sin(time * (0.6 + s[3] * 2) + s[3] * 40);
    g.globalAlpha = 0.25 + 0.6 * tw * s[3];
    g.fillStyle = s[3] > 0.85 ? '#ffd9f4' : (s[3] > 0.7 ? '#c9ecff' : '#ffffff');
    g.fillRect(sx, sy, s[2], s[2]);
  }
  g.globalAlpha = 1;
  // distant planet
  var px = VW * 0.82 + Math.cos(a) * 30, py = VH * 0.2 + Math.sin(a) * 30, pr = Math.min(VW, VH) * 0.12;
  var pg = g.createRadialGradient(px - pr * 0.4, py - pr * 0.4, pr * 0.1, px, py, pr);
  pg.addColorStop(0, '#3a1f5c'); pg.addColorStop(0.7, '#1a0f30'); pg.addColorStop(1, 'rgba(10,6,20,0)');
  g.fillStyle = pg; g.beginPath(); g.arc(px, py, pr, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,60,207,0.18)'; g.lineWidth = 2; g.beginPath(); g.ellipse(px, py, pr * 1.6, pr * 0.35, -0.35, 0, 7); g.stroke();
}

function worldTransform(m) {
  var g = ctx;
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  g.translate(m.cx + cam.sx, m.cy + cam.sy);
  g.rotate(cam.ang);
  g.scale(cam.s, cam.s);
  g.translate(-cam.x, -cam.y);
}

function drawDynamicTiles(w, time) {
  var g = ctx, L = w.L, x, y, t, i, idx;
  var col = sectorColor(state.level);
  for (y = 0; y < L.H; y++) for (x = 0; x < L.W; x++) {
    idx = y * L.W + x; t = w.tiles[idx];
    if (t === TL.E || t === TL.WALL || t === TL.SPIKE || t === TL.LOCK || t === TL.GRATE || t === TL.GLASS || t === TL.TRACK) continue;
    var X = x * T, Y = y * T;
    if (t === TL.CW || t === TL.CCW) {
      var dirc = t === TL.CW ? 1 : -1, off = ((time * FC.P.CONV * 0.5) % 10) * dirc;
      g.save(); g.beginPath(); g.rect(X + 2, Y + 2, T - 4, T - 4); g.clip();
      g.strokeStyle = '#ffc800'; g.globalAlpha = 0.55; g.lineWidth = 2;
      // chevrons along each exposed face, moving clockwise/counter-clockwise
      var faces = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      for (var f = 0; f < 4; f++) {
        var fx = faces[f][0], fy = faces[f][1];
        if (anySolidAt(L, w.tiles, x + fx, y + fy)) continue;
        var tx = -fy * dirc, ty = fx * dirc; // tangent
        for (var k = -2; k < 4; k++) {
          var cxp = X + T / 2 + fx * 11 + tx * (k * 10 + off) , cyp = Y + T / 2 + fy * 11 + ty * (k * 10 + off);
          g.beginPath(); g.moveTo(cxp - tx * 3 + fx * 3, cyp - ty * 3 + fy * 3); g.lineTo(cxp + tx * 1, cyp + ty * 1); g.lineTo(cxp - tx * 3 - fx * 3, cyp - ty * 3 - fy * 3); g.stroke();
        }
      }
      g.restore(); g.globalAlpha = 1;
    } else if (t === TL.DOOR) {
      var ch = L.ch[idx], open = w.open[ch], cc = CHCOL[ch];
      if (!open) {
        g.fillStyle = cc; g.globalAlpha = 0.22; g.fillRect(X + 2, Y, T - 4, T);
        g.globalAlpha = 1; g.strokeStyle = cc; g.lineWidth = 2; g.strokeRect(X + 3, Y + 1, T - 6, T - 2);
        g.globalAlpha = 0.8;
        g.beginPath(); g.moveTo(X + 8, Y + 4); g.lineTo(X + 8, Y + T - 4); g.moveTo(X + T / 2, Y + 4); g.lineTo(X + T / 2, Y + T - 4); g.moveTo(X + T - 8, Y + 4); g.lineTo(X + T - 8, Y + T - 4); g.stroke();
        g.globalAlpha = 1;
      } else {
        g.strokeStyle = cc; g.globalAlpha = 0.25; g.lineWidth = 1; g.setLineDash([3, 4]); g.strokeRect(X + 3, Y + 1, T - 6, T - 2); g.setLineDash([]); g.globalAlpha = 1;
      }
    } else if (t === TL.PLATE) {
      var chp = L.ch[idx], on = w.pressed[chp], d = attachDir(L, w.tiles, x, y);
      g.save(); g.translate(X + T / 2, Y + T / 2); g.rotate([0, Math.PI / 2, Math.PI, -Math.PI / 2][d]);
      g.fillStyle = '#1c2633'; g.fillRect(-13, T / 2 - 6, 26, 6);
      g.fillStyle = CHCOL[chp]; g.globalAlpha = on ? 1 : 0.6; g.fillRect(-11, T / 2 - (on ? 7 : 10), 22, on ? 3 : 4);
      if (on) { g.globalAlpha = 0.25; g.fillRect(-14, T / 2 - 16, 28, 9); }
      g.restore(); g.globalAlpha = 1;
    } else if (t === TL.SWITCH) {
      var chs = L.ch[idx], son = w.tog[chs];
      g.strokeStyle = CHCOL[chs]; g.lineWidth = 2; g.fillStyle = son ? CHCOL[chs] : '#0b111b';
      g.beginPath(); g.arc(X + T / 2, Y + T / 2, 9, 0, 7); g.fill(); g.stroke();
      g.fillStyle = son ? '#fff' : CHCOL[chs]; g.beginPath(); g.arc(X + T / 2, Y + T / 2, 3.5, 0, 7); g.fill();
      g.globalAlpha = 0.25 + 0.15 * Math.sin(time * 4); g.beginPath(); g.arc(X + T / 2, Y + T / 2, 13, 0, 7); g.stroke(); g.globalAlpha = 1;
    } else if (t === TL.FIELD) {
      g.fillStyle = 'rgba(255,60,207,0.10)'; g.fillRect(X, Y, T, T);
      g.strokeStyle = 'rgba(255,120,220,0.55)'; g.lineWidth = 1.5;
      g.beginPath();
      for (i = 0; i < 4; i++) { var xx = X + 4 + i * 8 + Math.sin(time * 5 + i + y) * 2; g.moveTo(xx, Y); g.lineTo(xx, Y + T); }
      g.stroke();
    } else if (t === TL.PORTAL) {
      var pid = L.pid[idx], pc = PORTCOL[pid];
      g.save(); g.translate(X + T / 2, Y + T / 2);
      for (i = 0; i < 3; i++) {
        g.strokeStyle = pc; g.globalAlpha = 0.9 - i * 0.25; g.lineWidth = 2;
        g.beginPath(); g.arc(0, 0, 13 - i * 4, time * (pid & 1 ? -3 : 3) + i, time * (pid & 1 ? -3 : 3) + i + 4.6); g.stroke();
      }
      g.globalAlpha = 0.25; g.fillStyle = pc; g.beginPath(); g.arc(0, 0, 14, 0, 7); g.fill();
      g.restore(); g.globalAlpha = 1;
    } else if (t === TL.EXIT) {
      var lit = w.carry, pulse = 0.5 + 0.5 * Math.sin(time * 4);
      g.fillStyle = lit ? 'rgba(57,255,122,' + (0.18 + 0.12 * pulse) + ')' : 'rgba(57,255,122,0.07)';
      g.fillRect(X + 2, Y + 2, T - 4, T - 4);
      g.strokeStyle = lit ? '#39ff7a' : 'rgba(57,255,122,0.45)'; g.lineWidth = 2; g.strokeRect(X + 3, Y + 3, T - 6, T - 6);
      g.strokeStyle = lit ? '#c9ffd9' : 'rgba(57,255,122,0.35)';
      g.beginPath(); g.moveTo(X + 9, Y + T / 2); g.lineTo(X + T / 2, Y + 9); g.lineTo(X + T - 9, Y + T / 2); g.lineTo(X + T / 2, Y + T - 9); g.closePath(); g.stroke();
    } else if (t === TL.EMIT || t === TL.EMIT_A || t === TL.EMIT_B) {
      var on2 = FC.laserOn(w, t, w.f);
      var warn = !on2 && ((w.f % FC.P.LASER_PERIOD) % (FC.P.LASER_PERIOD / 2)) > FC.P.LASER_PERIOD / 2 - 24;
      var em = null; for (i = 0; i < L.emitters.length; i++) if (L.emitters[i].x === x && L.emitters[i].y === y) em = L.emitters[i];
      var dd = DIRS[em ? em.d : 0];
      g.fillStyle = on2 ? '#ff3c6e' : (warn && Math.floor(time * 20) % 2 ? '#ff9a3c' : '#4a1a2a');
      g.beginPath(); g.arc(X + T / 2 + dd[0] * 9, Y + T / 2 + dd[1] * 9, 5, 0, 7); g.fill();
    }
  }
  // lasers
  for (i = 0; i < w.beams.length; i++) {
    var b = w.beams[i];
    g.fillStyle = 'rgba(255,60,110,0.25)'; g.fillRect(b[0] - 3, b[1] - 3, b[2] - b[0] + 6, b[3] - b[1] + 6);
    g.fillStyle = '#ff3c6e'; g.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
    g.fillStyle = '#ffd0dc';
    if (b[2] - b[0] > b[3] - b[1]) g.fillRect(b[0], (b[1] + b[3]) / 2 - 0.8 + Math.sin(time * 40) * 0.4, b[2] - b[0], 1.6);
    else g.fillRect((b[0] + b[2]) / 2 - 0.8 + Math.sin(time * 40) * 0.4, b[1], 1.6, b[3] - b[1]);
  }
  // chips
  for (i = 0; i < L.chips.length; i++) {
    if (w.chips[i]) continue;
    var c = L.chips[i], cx = c.x * T + T / 2, cy = c.y * T + T / 2 + Math.sin(time * 3 + i) * 3;
    g.save(); g.translate(cx, cy); g.rotate(time * 1.5 + i);
    g.fillStyle = state.chipsBefore[i] ? 'rgba(255,200,0,0.45)' : '#ffc800';
    g.shadowColor = '#ffc800'; g.shadowBlur = save.set.reduce ? 0 : 10;
    g.fillRect(-6, -6, 12, 12);
    g.shadowBlur = 0; g.fillStyle = '#5a4300'; g.fillRect(-3, -3, 6, 6);
    g.strokeStyle = '#fff3b0'; g.lineWidth = 1; g.strokeRect(-6, -6, 12, 12);
    g.restore();
  }
}
function drawPlatform(p) {
  var g = ctx;
  g.fillStyle = '#16243a'; g.fillRect(p.x, p.y, p.w, p.h);
  g.strokeStyle = '#2bc4ff'; g.lineWidth = 2; g.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
  g.fillStyle = 'rgba(43,196,255,0.35)';
  for (var i = 0; i < p.w / T; i++) { g.fillRect(p.x + i * T + 8, p.y + T / 2 - 2, T - 16, 4); }
}
function drawBox(x, y, g) {
  g = g || ctx; var h = FC.P.BH;
  g.fillStyle = '#152131'; g.fillRect(x - h, y - h, h * 2, h * 2);
  g.strokeStyle = '#8fb3cf'; g.lineWidth = 2; g.strokeRect(x - h + 1, y - h + 1, h * 2 - 2, h * 2 - 2);
  g.strokeStyle = 'rgba(143,179,207,0.5)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(x - h + 4, y - h + 4); g.lineTo(x + h - 4, y + h - 4); g.moveTo(x + h - 4, y - h + 4); g.lineTo(x - h + 4, y + h - 4); g.stroke();
  g.fillStyle = '#ffc800'; g.fillRect(x - h + 3, y - h + 3, 3, 3); g.fillRect(x + h - 6, y - h + 3, 3, 3); g.fillRect(x - h + 3, y + h - 6, 3, 3); g.fillRect(x + h - 6, y + h - 6, 3, 3);
}
function drawPackage(g, x, y, time, scale) {
  var h = FC.P.PK * (scale || 1), pulse = 0.6 + 0.4 * Math.sin(time * 5);
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(255,60,207,' + (0.15 * pulse) + ')'; g.beginPath(); g.arc(0, 0, h * 2.2, 0, 7); g.fill();
  g.fillStyle = '#2a0f2a'; g.fillRect(-h, -h, h * 2, h * 2);
  g.strokeStyle = '#ff3ccf'; g.lineWidth = 2; g.strokeRect(-h + 1, -h + 1, h * 2 - 2, h * 2 - 2);
  g.fillStyle = 'rgba(255,190,240,' + (0.6 + 0.4 * pulse) + ')'; g.fillRect(-h / 2.5, -h / 2.5, h / 1.25, h / 1.25);
  g.restore();
}
function prismCol(time, off) { return 'hsl(' + Math.floor((time * 90 + (off || 0)) % 360) + ',100%,62%)'; }
function drawBot(g, x, y, rot, skin, o) {
  o = o || {};
  var time = o.time || 0;
  var rim = skin.rim === 'prism' ? prismCol(time) : skin.rim, ant = skin.ant === 'prism' ? prismCol(time, 180) : skin.ant;
  g.save(); g.translate(x, y); g.rotate(rot);
  if (o.alpha != null) g.globalAlpha = o.alpha; else if (skin.ghost) g.globalAlpha = 0.82;
  var sx = o.sx || 1, sy = o.sy || 1, f = o.facing || 1;
  // squash relative to feet (feet at +11)
  g.translate(0, 11); g.scale(sx, sy); g.translate(0, -11);
  // shadow glow
  if (!save.set.reduce && !o.noGlow) { g.fillStyle = rim; g.globalAlpha *= 0.12; g.beginPath(); g.arc(0, 0, 20, 0, 7); g.fill(); g.globalAlpha /= 0.12; }
  // treads
  g.fillStyle = '#1e2a38'; g.fillRect(-11, 6, 22, 5);
  g.fillStyle = rim; g.fillRect(-10, 9, 4, 2); g.fillRect(-2, 9, 4, 2); g.fillRect(6, 9, 4, 2);
  // body
  g.fillStyle = skin.body; g.strokeStyle = rim; g.lineWidth = 2;
  roundRect(g, -11, -9, 22, 16, 5); g.fill(); g.stroke();
  // visor
  g.fillStyle = '#050a10'; roundRect(g, -8 + f * 1, -6, 16, 8, 3); g.fill();
  var blink = o.blink ? 0.2 : 1;
  g.fillStyle = skin.eye;
  g.fillRect(-5 + f * 3 - 1.5, -3.5, 3, 4 * blink); g.fillRect(1 + f * 3 - 1.5, -3.5, 3, 4 * blink);
  // antenna
  g.strokeStyle = '#6f8aa3'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-f * 5, -9); g.lineTo(-f * 7, -15); g.stroke();
  g.fillStyle = ant; g.globalAlpha *= (0.6 + 0.4 * Math.sin(time * 6)); g.beginPath(); g.arc(-f * 7, -15.5, 2.2, 0, 7); g.fill();
  g.restore();
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}
var pkgTrail = [];
function renderGame(alpha, time, dt) {
  if (use3d) { render3d(alpha, time, dt); return; }
  var w = state.w, L = state.L;
  var col = sectorColor(state.level);
  var m = viewMetrics(cam.ang);
  var wantScale = clamp(Math.round(cam.s * DPR * 2) / 2, 1, 3);
  if (cacheDirty || wantScale !== cacheScale || !tileCache) { cacheScale = wantScale; buildCache(L, w.tiles, col); cacheDirty = false; }
  drawBackground(time);
  worldTransform(m);
  var g = ctx;
  // room glow frame
  g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(-6, -6, L.W * T + 12, L.H * T + 12);
  g.drawImage(tileCache, 0, 0, L.W * T, L.H * T);
  drawDynamicTiles(w, time);
  var pv = state.prev || snapshot(w), a = alpha;
  var i;
  for (i = 0; i < w.plats.length; i++) { var pl = w.plats[i], pp = pv.pl[i] || [pl.x, pl.y]; drawPlatform({ x: lerp(pp[0], pl.x, a), y: lerp(pp[1], pl.y, a), w: pl.w, h: pl.h }); }
  for (i = 0; i < w.boxes.length; i++) { var b = w.boxes[i], pb = pv.b[i] || [b.x, b.y]; drawBox(lerp(pb[0], b.x, a), lerp(pb[1], b.y, a)); }
  // ghost
  if (state.hint && state.hint.w) {
    var gw = state.hint.w;
    g.strokeStyle = 'rgba(43,196,255,0.35)'; g.lineWidth = 2; g.setLineDash([3, 5]);
    g.beginPath(); var tr = state.hint.trail; for (i = 0; i < tr.length; i++) { if (i) g.lineTo(tr[i][0], tr[i][1]); else g.moveTo(tr[i][0], tr[i][1]); } g.stroke(); g.setLineDash([]);
    drawBot(g, lerp(state.hint.prevx, gw.p.x, a), lerp(state.hint.prevy, gw.p.y, a), -ANG[gw.g], { body: '#0b2a40', rim: '#2bc4ff', eye: '#bff1ff', ant: '#2bc4ff' }, { alpha: 0.42, time: time, noGlow: true, facing: gw.facing });
    if (!gw.carry) drawPackage(g, gw.k.x, gw.k.y, time, 0.8);
  }
  var px = lerp(pv.px, w.p.x, a), py = lerp(pv.py, w.p.y, a);
  // package
  var kx = lerp(pv.kx, w.k.x, a), ky = lerp(pv.ky, w.k.y, a);
  if (!w.carry) {
    if (Math.abs(w.k.vx) + Math.abs(w.k.vy) > 150) { pkgTrail.push([kx, ky]); } else if (pkgTrail.length) pkgTrail.shift();
    if (pkgTrail.length > 14) pkgTrail.shift();
    for (i = 0; i < pkgTrail.length; i++) { g.globalAlpha = i / pkgTrail.length * 0.4; g.fillStyle = '#ff3ccf'; var s = 3 + i * 0.5; g.fillRect(pkgTrail[i][0] - s / 2, pkgTrail[i][1] - s / 2, s, s); }
    g.globalAlpha = 1;
    drawPackage(g, kx, ky, time);
  } else pkgTrail.length = 0;
  // bot
  var skin = state.testing || state.custom ? skinById(save.skin) : skinById(save.skin);
  var dying = state.dying;
  if (!dying) {
    botVis.blink = (time % 3.7) < 0.12;
    var d = DIRS[w.g];
    if (w.carry) {
      var bob = Math.sin(time * 6) * 1.2;
      drawPackage(g, px - d[0] * (19 + bob), py - d[1] * (19 + bob), time, 0.85);
    }
    drawBot(g, px, py, -botVis.ang, skin, { sx: botVis.sx, sy: botVis.sy, facing: w.facing, time: time, blink: botVis.blink });
  } else {
    // rewind effect: ghost slides back along recent history
    var hist = dying.hist, u = clamp(dying.t / dying.dur, 0, 1);
    if (hist.length && !save.set.reduce) {
      var idx = Math.floor((1 - u) * (hist.length - 1));
      var hp = hist[idx];
      for (var k2 = 0; k2 < 3; k2++) {
        var hp2 = hist[Math.max(0, idx - k2 * 4)];
        drawBot(g, hp2[0] + (k2 - 1) * 3, hp2[1], -ANG[hp2[2]], { body: '#0b111b', rim: ['#ff3ccf', '#2bc4ff', '#ffffff'][k2], eye: '#fff', ant: '#fff' }, { alpha: 0.35 * (1 - u * 0.5), time: time, noGlow: true });
      }
    }
  }
  // particles
  for (i = 0; i < PMAX; i++) {
    var p = parts[i]; if (!p.on) continue;
    var la = p.life / p.max;
    g.globalAlpha = la; g.fillStyle = p.col;
    if (p.kind === 2) { g.save(); g.translate(p.x, p.y); g.rotate(p.life * 8); g.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.5); g.restore(); }
    else g.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  g.globalAlpha = 1;
  // popups (counter-rotated to stay readable)
  for (i = 0; i < popups.length; i++) {
    var pu = popups[i], u2 = pu.t / pu.life;
    g.save(); g.translate(pu.x, pu.y); g.rotate(-cam.ang); g.translate(0, -u2 * 26);
    g.globalAlpha = 1 - u2 * u2; g.fillStyle = pu.col; g.font = '800 ' + (12 / Math.max(0.6, cam.s) * 1.2) + 'px ' + 'system-ui,sans-serif'; g.textAlign = 'center';
    g.fillText(pu.text, 0, 0); g.restore();
  }
  g.globalAlpha = 1;
  // screen overlays
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (cam.flash > 0) { g.globalAlpha = cam.flash * 0.5; g.fillStyle = cam.flashCol; g.fillRect(0, 0, VW, VH); g.globalAlpha = 1; }
  if (dying && !save.set.reduce) {
    var u3 = dying.t / dying.dur;
    g.fillStyle = 'rgba(255,60,207,' + (0.08 * (1 - u3)) + ')';
    for (var yy = 0; yy < VH; yy += 6) { if (Math.random() < 0.3) g.fillRect(Math.random() * 20 - 10, yy, VW, 2); }
  }
  // vignette
  var vg = g.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.35, VW / 2, VH / 2, Math.max(VW, VH) * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = vg; g.fillRect(0, 0, VW, VH);
}
function updateParticles(dt) {
  var gdir = state.w ? DIRS[state.w.g] : [0, 1];
  for (var i = 0; i < PMAX; i++) {
    var p = parts[i]; if (!p.on) continue;
    p.life -= dt; if (p.life <= 0) { p.on = false; continue; }
    p.vx *= 0.96; p.vy *= 0.96;
    if (p.g) { p.vx += gdir[0] * p.g * dt; p.vy += gdir[1] * p.g * dt; }
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
  for (var j = popups.length - 1; j >= 0; j--) { popups[j].t += dt; if (popups[j].t > popups[j].life) popups.splice(j, 1); }
}



/* =================== NIGHT SHIFT (endless deliveries with power-ups) =================== */
var POWERS = [
  { id: 'time', icon: '⏱', name: 'Overtime', d: '+20 seconds on the clock right now.', rep: 1, fn: function (s) { s.time += 20; } },
  { id: 'rewind', icon: '↺', name: 'Rewind Cell', d: 'Once per room, a crash rewinds you two seconds instead of restarting.', max: 3, fn: function (s) { s.rew++; } },
  { id: 'djump', icon: '⇈', name: 'Booster Jets', d: 'Jump once more in mid-air.', max: 1, fn: function (s) { s.mods.djump = 1; } },
  { id: 'magnet', icon: '⊃', name: 'Magnet Arms', d: 'Grab the package and chips from much farther away.', max: 2, fn: function (s) { s.mods.magnet = (s.mods.magnet || 0) + 34; } },
  { id: 'speed', icon: '»', name: 'Hot Treads', d: 'Drive 15% faster.', max: 2, fn: function (s) { s.mods.speed = (s.mods.speed || 1) + 0.15; } },
  { id: 'slow', icon: '◔', name: 'Slow Clock', d: 'The shift clock runs 12% slower.', max: 3, fn: function (s) { s.clock *= 0.88; } },
  { id: 'tips', icon: '◆', name: 'Tip Jar', d: 'Every data chip also adds 4 seconds.', max: 2, fn: function (s) { s.chipT += 4; } },
  { id: 'head', icon: '▶▶', name: 'Head Start', d: 'The clock waits 4 seconds after your first move in each room.', max: 2, fn: function (s) { s.head += 4; } },
  { id: 'insul', icon: '▣', name: 'Lead Box', d: 'Lasers cannot hurt the package.', max: 1, fn: function (s) { s.mods.insul = 1; } },
  { id: 'streak', icon: '★', name: 'Union Card', d: 'Crashing only drops your streak by one.', max: 1, fn: function (s) { s.keep = 1; } },
  { id: 'pay', icon: '$', name: 'Hazard Pay', d: 'Earn 25% more for every delivery.', max: 4, fn: function (s) { s.pay += 0.25; } },
  { id: 'quick', icon: '⟳', name: 'Quick Flip', d: 'No waiting between gravity flips.', max: 1, fn: function (s) { s.mods.noCd = 1; } }
];
function powerById(id) { for (var i = 0; i < POWERS.length; i++) if (POWERS[i].id === id) return POWERS[i]; }
/* mirrored copies of the hand-made rooms play exactly like the originals; the few that do not are listed */
var NOMIRROR = { '3-4x': 1, '3-4xy': 1, '3-10y': 1, '3-10xy': 1, '5-3y': 1, '5-3xy': 1 };
function mirrorDef(l, mx, my) {
  if (!mx && !my) return l;
  var W = Math.max.apply(null, l.map.map(function (r) { return r.length; }));
  var map = l.map.map(function (r) { while (r.length < W) r += '.'; return mx ? r.split('').reverse().join('') : r; }); if (my) map.reverse();
  if (mx !== my) map = map.map(function (r) { return r.replace(/[<>]/g, function (c) { return c === '<' ? '>' : '<'; }); });
  var fl = function (g) { return mx && (g & 1) ? 4 - g : my && !(g & 1) ? 2 - g : g; };
  var fr = FC.decodeRec(l.hint).map(function (f) { return { mv: mx !== my ? -f.mv : f.mv, jump: f.jump, jp: f.jp, act: f.act, flip: f.flip >= 0 ? fl(f.flip) : -1 }; });
  var d = { id: l.id + (mx ? 'x' : '') + (my ? 'y' : ''), name: l.name, tip: l.tip, g: fl(l.g || 0), map: map, par: l.par, sector: l.sector, si: l.si, li: l.li, nchips: l.nchips, hint: FC.encodeRec(fr) };
  return NOMIRROR[d.id] ? l : d;
}
var ALLROOMS = []; SECTORS.forEach(function (s) { s.levels.forEach(function (l) { ALLROOMS.push(l); }); });
function shiftRoom(s) {
  var c = 1 + s.n * 2.1, best = null, bv = 1e9;
  for (var i = 0; i < ALLROOMS.length; i++) {
    if (s.seen.indexOf(i) >= 0) continue;
    var v = Math.abs(i - Math.min(c, ALLROOMS.length - 9)) + Math.random() * (s.n > 18 ? 40 : 5 + s.n * 0.7);
    if (s.n < 2 && i > 5) v += 50;
    if (v < bv) { bv = v; best = i; }
  }
  s.seen.push(best); if (s.seen.length > 26) s.seen.shift();
  var r = Math.random(); return s.n < 2 ? ALLROOMS[best] : mirrorDef(ALLROOMS[best], r < 0.55, r > 0.3 && r < 0.8);
}
function shiftMult(s) { return Math.min(4, 1 + s.streak * 0.25); }
function startShift() {
  state.shift = { time: 60, score: 0, streak: 0, top: 0, n: 0, rew: 0, clock: 1, chipT: 0, head: 0, keep: 0, pay: 1, mods: {}, have: {}, seen: [], chips: 0, warn: 0 };
  AU.init(); shiftNext();
}
function shiftNext() {
  var s = state.shift; startLevel(shiftRoom(s), { shift: true });
  $('hudLevel').textContent = 'Delivery ' + (s.n + 1) + ' · ' + state.level.name;
  var ic = ''; for (var k in s.have) ic += '<i title="' + powerById(k).name + '">' + powerById(k).icon + (s.have[k] > 1 ? '<b>' + s.have[k] + '</b>' : '') + '</i>'; $('hudPow').innerHTML = ic; $('hudPow').classList.toggle('hidden', !ic);
}
function shiftTick() {
  var s = state.shift; if (!state.started || state.over) return;
  if (state.time > s.head) s.time -= FC.DT * s.clock;
  var c = Math.ceil(s.time); if (c <= 10 && c !== s.warn) { s.warn = c; if (c > 0) AU.play('plate', { on: c & 1 }); }
  if (s.time <= 0) { s.time = 0; endShift(); }
}
function shiftCrash(manual) {
  var s = state.shift; s.streak = s.keep ? Math.max(0, s.streak - 1) : 0; s.time = Math.max(manual ? 0.5 : 1, s.time - 3);
}
function shiftWin() {
  var s = state.shift, w = state.w, t = state.time, got = w.chips.filter(Boolean).length, par = state.level.par || 8;
  s.n++; s.streak++; s.top = Math.max(s.top, s.streak); s.chips += got;
  var fast = t <= par * 1.5, base = 100 + Math.min(200, s.n * 10) + got * 40 + (fast ? 60 : 0), earn = Math.round(base * shiftMult(s) * s.pay), add = Math.round(par * Math.max(0.75, 1.75 - s.n * 0.04) + 5 + got * s.chipT);
  s.score += earn; s.time = Math.min(180, s.time + add);
  setTimeout(function () { if (state.shift === s && state.over) showPick(earn, add, got, fast); }, save.set.reduce ? 300 : 800);
}
function showPick(earn, add, got, fast) {
  var s = state.shift, opts = POWERS.filter(function (p) { return p.rep || (s.have[p.id] || 0) < (p.max || 1); }), pick = [];
  while (pick.length < 3 && opts.length) pick.push(opts.splice(Math.random() * opts.length | 0, 1)[0]);
  s.pick = pick; $('hud').classList.add('hidden'); $('tip').classList.add('hidden'); updateTouchVis();
  $('kEarn').innerHTML = '+$' + earn + '<small>×' + shiftMult(s).toFixed(2) + ' streak' + (fast ? ' · fast' : '') + (got ? ' · ' + got + ' chip' + (got > 1 ? 's' : '') : '') + '</small>';
  $('kInfo').innerHTML = '<span>Earned <b>$' + s.score + '</b></span><span>Clock <b>' + Math.ceil(s.time) + 's</b> <em>+' + add + '</em></span><span>Delivered <b>' + s.n + '</b></span>';
  var g = $('kCards'); g.innerHTML = '';
  pick.forEach(function (p, i) { var b = document.createElement('button'), h = s.have[p.id] || 0; b.className = 'pcard'; b.innerHTML = '<span class="pi">' + p.icon + '</span><span class="pn">' + p.name + (h ? ' ' + (h + 1) : '') + '</span><span class="pd">' + p.d + '</span><kbd>' + (i + 1) + '</kbd>'; b.onclick = function () { takePower(i); }; g.appendChild(b); });
  showScreen('sPick', false); setTimeout(function () { if (!usingTouch && g.firstChild) g.firstChild.focus({ preventScroll: true }); }, 40);
}
function takePower(i) { var s = state.shift, p = s && s.pick && s.pick[i]; if (!p) return; s.pick = null; s.have[p.id] = (s.have[p.id] || 0) + 1; if (p.rep) delete s.have[p.id]; p.fn(s); AU.play('pickup'); shiftNext(); }
function endShift() {
  var s = state.shift; state.over = true; AU.play('die'); flash(0.3, '#ffc800');
  var b = save.shift || (save.shift = { score: 0, n: 0, runs: 0 }), nb = s.score > b.score; b.runs++; b.score = Math.max(b.score, s.score); b.n = Math.max(b.n, s.n); persist();
  setTimeout(function () {
    if (state.shift !== s) return; $('hud').classList.add('hidden'); $('tip').classList.add('hidden'); updateTouchVis(); if (nb && s.score) AU.play('medal');
    $('zScore').textContent = '$' + s.score; $('zNew').textContent = nb && s.score ? 'New best shift!' : 'Best $' + b.score;
    $('zGrid').innerHTML = '<div>Deliveries</div><div>' + s.n + '</div><div>Best streak</div><div>' + s.top + '</div><div>Data chips</div><div>' + s.chips + '</div><div>Most deliveries ever</div><div>' + b.n + '</div>'; showScreen('sShift', false);
  }, 700);
}
function skipRoom() { var s = state.shift; if (!s) return; togglePause(); s.time -= 12; s.streak = 0; if (s.time <= 0) { s.time = 0; endShift(); } else shiftNext(); }

/* =================== 3D SCENE GLUE =================== */
var use3d = false, demo = null, overlayOn = false, tiltY = 0;
function vig(on) { $('gl').style.display = on ? 'block' : 'none'; $('vig').style.display = on ? 'block' : 'none'; }
function clearOverlay() { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); }
function render3d(alpha, time, dt) {
  var w = state.w, m = viewMetrics(cam.ang); m.s = cam.s; vig(true);
  var ld = angDiff(cam.ang, ANG[w.g]), sv = -((w.p.x - cam.x) * Math.cos(cam.ang) - (w.p.y - cam.y) * Math.sin(cam.ang)) / (T * 100); tiltY += (clamp(sv, -0.09, 0.09) - tiltY) * Math.min(1, dt * 4);
  FView.render({ w: w, themeId: state.level.sector ? state.level.sector.id : 's1', prev: state.prev || snapshot(w), alpha: alpha, time: time, dt: dt, cam: cam, m: m, angLeft: ld, tiltY: save.set.reduce ? 0 : tiltY, botVis: botVis, skin: skinById(save.skin), dying: state.dying, hint: state.hint, parts: parts, reduce: save.set.reduce, chipsBefore: state.chipsBefore, dirty: cacheDirty, magnet: w.mods && w.mods.magnet && !w.carry ? 38 + w.mods.magnet : 0 });
  cacheDirty = false;
  var need = popups.length > 0 || cam.flash > 0.01; if (!need && !overlayOn) return; clearOverlay(); overlayOn = need; if (!need) return;
  var g = ctx; g.setTransform(DPR, 0, 0, DPR, 0, 0); g.textAlign = 'center'; g.font = '800 17px system-ui,sans-serif'; g.lineJoin = 'round';
  for (var i = 0; i < popups.length; i++) { var pu = popups[i], u = pu.t / pu.life, q = FView.project(pu.x, pu.y); g.globalAlpha = 1 - u * u; g.lineWidth = 4; g.strokeStyle = 'rgba(4,8,14,.8)'; g.strokeText(pu.text, q[0], q[1] - 18 - u * 34); g.fillStyle = pu.col; g.fillText(pu.text, q[0], q[1] - 18 - u * 34); }
  if (cam.flash > 0.01) { g.globalAlpha = cam.flash * 0.35; g.fillStyle = cam.flashCol; g.fillRect(0, 0, VW, VH); } g.globalAlpha = 1;
}
/* a courier working real rooms behind the menus */
var DEMO = ['3-3', '4-9', '2-3', '3-10', '1-5', '4-4', '3-8', '5-3', '4-2'];
function demoRoom() {
  var i = demo ? (demo.i + 1) % DEMO.length : 0, l = LEVEL_BY_ID[DEMO[i]], w = FC.createWorld(FC.parseLevel(l));
  demo = { i: i, l: l, w: w, fr: FC.decodeRec(l.hint), k: -50, acc: 0, end: 0, prev: snapshot(w), cam: { x: 0, y: 0, ang: ANG[w.g], sx: 0, sy: 0 }, bv: { ang: ANG[w.g], sx: 1, sy: 1 } };
}
var noParts = [];
function demoFrame(dt, time) {
  if (!demo) demoRoom(); var d = demo, w = d.w; d.acc += dt;
  while (d.acc >= FC.DT) { d.acc -= FC.DT; d.prev = snapshot(w); if (d.k >= 0 && d.k < d.fr.length && !w.won && !w.dead) FC.step(w, d.fr[d.k]); d.k++; if (w.won || w.dead || d.k > d.fr.length + 30) d.end++; }
  if (d.end > 80) { demoRoom(); d = demo; w = d.w; }
  d.cam.ang += angDiff(d.cam.ang, ANG[w.g]) * (1 - Math.exp(-8 * dt)); d.bv.ang += angDiff(d.bv.ang, ANG[w.g]) * (1 - Math.exp(-20 * dt));
  var title = $('sTitle').classList.contains('show'), wide = VW > 860 && title, rw = w.W * T, rh = w.H * T, dg = Math.sqrt(rw * rw + rh * rh) * 0.86, aw = wide ? VW * 0.6 : VW, s = Math.min(aw / dg, VH / dg) * (wide ? 1.05 : 1.15);
  d.cam.x = rw / 2; d.cam.y = rh / 2; vig(true);
  FView.render({ w: w, themeId: d.l.sector.id, prev: d.prev, alpha: clamp(d.acc / FC.DT, 0, 1), time: time, dt: dt, cam: d.cam, m: { s: s, cx: wide ? VW * 0.68 : VW / 2, cy: title && !wide ? VH * 0.36 : VH / 2 }, angLeft: angDiff(d.cam.ang, ANG[w.g]), tiltX: 0.1, tiltY: (wide ? -0.32 : 0) + Math.sin(time * 0.3) * 0.12, botVis: d.bv, skin: skinById(save.skin), parts: noParts, reduce: save.set.reduce, dirty: true });
  if (overlayOn) { clearOverlay(); overlayOn = false; }
}
function roomMap(l, col) {
  var L = FC.parseLevel(l), c = document.createElement('canvas'), k = 6; c.width = L.W * k; c.height = L.H * k; c.className = 'mini'; var g = c.getContext('2d');
  var C = {}; C[TL.WALL] = col; C[TL.SPIKE] = '#ff4050'; C[TL.GLASS] = '#bff1ff'; C[TL.GRATE] = '#8aa8c0'; C[TL.FIELD] = '#ff78dc'; C[TL.EXIT] = '#39ff7a'; C[TL.LOCK] = '#6a50c0'; C[TL.CW] = C[TL.CCW] = '#ffc800'; C[TL.EMIT] = C[TL.EMIT_A] = C[TL.EMIT_B] = '#ff3c6e';
  for (var i = 0; i < L.tiles.length; i++) { var t = L.tiles[i], f = C[t] || (t === TL.PORTAL ? PORTCOL[L.pid[i]] : t === TL.DOOR || t === TL.PLATE || t === TL.SWITCH ? CHCOL[L.ch[i]] : null); if (!f) continue; g.globalAlpha = t === TL.WALL ? 0.5 : 1; g.fillStyle = f; g.fillRect(i % L.W * k, (i / L.W | 0) * k, k, k); } g.globalAlpha = 1;
  var dot = function (p, cc) { if (p) { g.fillStyle = cc; g.fillRect(p.x * k + 1, p.y * k + 1, k - 2, k - 2); } }; dot(L.start, '#ffffff'); dot(L.pkg, '#ff3ccf'); L.boxes.forEach(function (b) { dot(b, '#c99a5c'); }); return c;
}

/* =================== SCREENS / UI =================== */
var screenStack = [];
function hideScreens() { var s = document.querySelectorAll('.screen'); for (var i = 0; i < s.length; i++) s[i].classList.remove('show'); }
function showScreen(id, push) {
  var modalIds = { sPause: 1, sResult: 1, sDialog: 1, sPick: 1, sShift: 1 };
  if (!modalIds[id]) hideScreens(); else { var s = document.querySelectorAll('.screen.modal'); for (var i = 0; i < s.length; i++) s[i].classList.remove('show'); }
  $(id).classList.add('show');
  if (push !== false) screenStack.push(id);
  if (id === 'sTitle') renderTitle();
  if (id === 'sLevels') renderLevels();
  if (id === 'sSettings') renderSettings();
  if (id === 'sHow') renderHow();
  if (id === 'sSkins') renderSkins();
  var first = $(id).querySelector('.btn.primary, .btn');
  if (first && !usingTouch) setTimeout(function () { try { first.focus({ preventScroll: true }); } catch (e) { } }, 30);
}
function goBack() {
  if ($('sDialog').classList.contains('show')) { closeDialog(); return; }
  var cur = screenStack.pop();
  if (cur === 'sResult') return;
  if (state.mode === 'play' && state.paused) {
    if (cur === 'sPause') { togglePause(); return; }
    showScreen('sPause', false); screenStack = ['sPause']; return;
  }
  var prev = screenStack[screenStack.length - 1];
  if (!prev || prev === cur) { screenStack = []; toTitle(); return; }
  screenStack.pop();
  showScreen(prev);
}
function toTitle() {
  state.mode = 'title'; state.paused = false; state.over = false; state.w = null; state.shift = null;
  $('hud').classList.add('hidden'); $('tip').classList.add('hidden'); $('lockBadge').classList.add('hidden');
  AU.setPaused(false); AU.setIntensity(0);
  updateTouchVis();
  screenStack = [];
  showScreen('sTitle');
}
function togglePause(force) {
  if (state.mode !== 'play' || state.over) return;
  state.paused = force === true ? true : !state.paused;
  AU.setPaused(state.paused);
  if (state.paused) { screenStack = []; $('pSkip').classList.toggle('hidden', !state.shift); $('pLevels').classList.toggle('hidden', !!state.shift); $('pRestart').textContent = state.shift ? 'Restart room (−3 s)' : 'Restart room'; showScreen('sPause'); keys = {}; touchState = {}; clearTouchDown(); }
  else { hideScreens(); screenStack = []; }
  updateTouchVis();
  persist();
}
var dialogCb = null;
function dialog(title, html, btns, modalFromPlay) {
  $('dTitle').textContent = title; $('dBody').innerHTML = html;
  var b = $('dBtns'); b.innerHTML = '';
  btns.forEach(function (bt) {
    var el = document.createElement('button'); el.className = 'btn' + (bt.primary ? ' primary' : '') + (bt.danger ? ' danger' : '');
    el.textContent = bt.t; el.onclick = function () { AU.play('click'); if (bt.keep) { bt.fn && bt.fn(); return; } closeDialog(); bt.fn && bt.fn(); };
    b.appendChild(el);
  });
  $('sDialog').classList.add('show');
  if (modalFromPlay && state.mode === 'play') { state.dialogPause = true; }
  setTimeout(function () { var p = b.querySelector('.primary') || b.firstChild; if (p && !usingTouch) try { p.focus({ preventScroll: true }); } catch (e) { } }, 30);
}
function closeDialog() { $('sDialog').classList.remove('show'); state.dialogPause = false; }

function renderTitle() {
  var tc = totalChips(), tm = totalMedals(), td = totalDone();
  var total = 0; SECTORS.forEach(function (s) { total += s.levels.length; });
  $('titleStats').innerHTML = '<span>Rooms <b>' + td + '/' + total + '</b></span><span>Gold medals <b>' + tm + '</b></span><span>Data chips <b>' + tc + '</b></span><span>Best night shift <b>' + (save.shift ? '$' + save.shift.score : '--') + '</b></span>';
}
function renderLevels() {
  var tc = totalChips(), tm = totalMedals();
  $('lvTotals').innerHTML = '<b>' + tm + '</b> medals · <b>' + tc + '</b> chips';
  var tabs = $('sectorTabs'); tabs.innerHTML = '';
  SECTORS.forEach(function (s, si) {
    var b = document.createElement('button');
    var un = sectorUnlocked(si);
    b.className = 'tab' + (si === state.sectorTab ? ' on' : '') + (un ? '' : ' locked');
    b.style.setProperty('--sc', s.color);
    b.textContent = (un ? '' : '🔒 ') + s.name;
    b.onclick = function () { AU.play('click'); state.sectorTab = si; renderLevels(); };
    tabs.appendChild(b);
  });
  var s = SECTORS[state.sectorTab], un = sectorUnlocked(state.sectorTab);
  var info = s.desc;
  if (!un) info = s.bonus ? 'Locked. Collect ' + BONUS_CHIPS + ' data chips to open the Null Sector (you have ' + tc + ').' : 'Locked. Finish every room in ' + SECTORS[state.sectorTab - 1].name + ' to open this sector.';
  $('sectorInfo').innerHTML = esc(info);
  var grid = $('levelGrid'); grid.innerHTML = '';
  s.levels.forEach(function (l) {
    var r = lvRec(l.id), ok = levelUnlocked(l);
    var card = document.createElement('button');
    card.className = 'card' + (ok ? '' : ' locked') + (r && r.d ? ' done' : '');
    card.style.setProperty('--sc', s.color);
    var chips = ''; for (var i = 0; i < (l.nchips || 3); i++) chips += '<div class="chipi ' + (r && r.c && r.c[i] ? 'on' : '') + '"></div>';
    card.innerHTML = '<div class="num">' + l.id + (ok ? '' : ' 🔒') + '</div><div class="nm">' + esc(l.name) + '</div>' +
      '<div class="bt">' + (r && r.b != null ? 'Best ' + fmtTime(r.b) : 'Par ' + (l.par ? l.par.toFixed(1) + 's' : '--')) + '</div>' +
      '<div class="cd">' + chips + '</div>' + '<div class="medal' + (r && r.m ? '' : ' no') + '" title="Gold medal: beat par ' + (l.par || 0).toFixed(1) + 's"></div>' +
      (l.tip === 'challenge' ? '<div class="chal">CHALLENGE</div>' : '') + (r && r.d ? '<div class="check">✓</div>' : '');
    card.insertBefore(roomMap(l, s.color), card.firstChild);
    card.onclick = function () { AU.play('click'); startLevel(l); };
    grid.appendChild(card);
  });
}
function renderSettings() {
  var s = save.set;
  $('setMaster').value = s.master; $('setMusic').value = s.music; $('setSfx').value = s.sfx;
  $('setMute').checked = s.mute; $('setReduce').checked = s.reduce; $('setFps').checked = s.fps; $('setArrows').checked = s.arrows; $('setTouch').checked = s.touch; $('setQuality').value = s.quality;
  $('resetMsg').textContent = '';
}
function bindSettings() {
  function upd() {
    var s = save.set;
    s.master = +$('setMaster').value; s.music = +$('setMusic').value; s.sfx = +$('setSfx').value;
    s.mute = $('setMute').checked; s.reduce = $('setReduce').checked; s.fps = $('setFps').checked; s.arrows = $('setArrows').checked; s.touch = $('setTouch').checked;
    if (s.quality !== $('setQuality').value) { s.quality = $('setQuality').value; if (use3d) FView.setQuality(s.quality); }
    applySettings(); persist();
  }
  ['setMaster', 'setMusic', 'setSfx'].forEach(function (id) { $(id).addEventListener('input', upd); $(id).addEventListener('change', function () { AU.play('click'); }); });
  ['setMute', 'setReduce', 'setFps', 'setArrows', 'setTouch', 'setQuality'].forEach(function (id) { $(id).addEventListener('change', function () { upd(); AU.play('click'); }); });
  var armed = 0;
  $('setReset').onclick = function () {
    AU.play('click');
    dialog('Reset save?', 'This erases all progress, best times, medals, chips, skins and your custom rooms. Settings stay. This cannot be undone.', [
      { t: 'Cancel' },
      { t: 'Erase everything', danger: true, fn: function () { var keep = save.set; save = defaultSave(); save.set = keep; persist(); $('resetMsg').textContent = 'Save erased.'; } }
    ]);
  };
}
function applySettings() {
  document.body.classList.toggle('reduce', !!save.set.reduce);
  $('fps').classList.toggle('hidden', !save.set.fps || state.mode !== 'play');
  AU.applyVolumes();
  updateTouchVis();
}
function renderHow() {
  var arrows = save.set.arrows;
  var sw = function (c) { return '<span class="sw" style="background:' + c + '"></span>'; };
  $('howBody').innerHTML =
    '<p>You are a delivery bot in a broken space station. Carry the <b style="color:#ff3ccf">data package</b> to the <b style="color:#39ff7a">exit hatch</b> in every room. Your one trick: you can flip gravity toward any edge of the screen, and the whole room turns with you.</p>' +
    '<h3>Keyboard</h3><table>' +
    '<tr><td><kbd>A</kbd> <kbd>D</kbd>' + (arrows ? ' or <kbd>←</kbd> <kbd>→</kbd>' : '') + '</td><td>Move</td></tr>' +
    '<tr><td><kbd>W</kbd> <kbd>Space</kbd>' + (arrows ? ' <kbd>↑</kbd>' : '') + '</td><td>Jump (hold for higher)</td></tr>' +
    '<tr><td>' + (arrows ? '' : '<kbd>←</kbd> <kbd>↑</kbd> <kbd>→</kbd> <kbd>↓</kbd> or ') + '<kbd>I</kbd> <kbd>J</kbd> <kbd>K</kbd> <kbd>L</kbd></td><td>Flip gravity toward that side of the screen</td></tr>' +
    '<tr><td><kbd>E</kbd></td><td>Pick up / drop the package</td></tr>' +
    '<tr><td><kbd>R</kbd></td><td>Instant restart</td></tr><tr><td><kbd>H</kbd></td><td>Hint ghost (shows the first move)</td></tr><tr><td><kbd>Esc</kbd> <kbd>P</kbd></td><td>Pause</td></tr></table>' +
    '<p class="muted">Tip: Settings can swap the arrow keys to move and jump, with I J K L for flips.</p>' +
    '<h3>Touch</h3><table><tr><td>◀ ▶</td><td>Move (bottom left)</td></tr><tr><td>FLIP pad</td><td>Flip toward that edge of the screen</td></tr><tr><td>JUMP / GRAB</td><td>Jump, and pick up or drop the package</td></tr></table>' +
    '<h3>The station</h3><table>' +
    '<tr><td>' + sw('#ff3ccf') + 'Spikes</td><td>Instant scrap. You respawn at the room start.</td></tr>' +
    '<tr><td>' + sw('rgba(120,220,255,.5)') + 'Glass</td><td>Shatters when you, a crate or the package hit it fast (about 4 tiles of fall).</td></tr>' +
    '<tr><td>' + sw('#4d7490') + 'Grate</td><td>Blocks you and crates. The package passes through.</td></tr>' +
    '<tr><td>' + sw('rgba(255,60,207,.35)') + 'Field</td><td>Blocks the package and crates, and you while you carry the package.</td></tr>' +
    '<tr><td>' + sw('#8fb3cf') + 'Crate</td><td>Push it by walking into it. Falls with gravity. Blocks lasers.</td></tr>' +
    '<tr><td>' + sw('#ff4d6d') + 'Plate / door</td><td>A resting crate, package or bot on a plate opens doors of the same color.</td></tr>' +
    '<tr><td>' + sw('#ffc800') + 'Switch</td><td>Touch to toggle doors of the same color.</td></tr>' +
    '<tr><td>' + sw('#ffc800') + 'Conveyor</td><td>Carries anything resting on its surface.</td></tr>' +
    '<tr><td>' + sw('#ff3c6e') + 'Laser</td><td>Destroys you and the package. Striped emitters pulse on and off.</td></tr>' +
    '<tr><td>' + sw('rgba(155,123,255,.6)') + 'Lock zone</td><td>You cannot flip while inside it.</td></tr>' +
    '<tr><td>' + sw('#2bc4ff') + 'Platform</td><td>Moves on a track and carries riders.</td></tr>' +
    '<tr><td>' + sw('#ff9a3c') + 'Portal</td><td>Linked pairs. You keep your speed when you come out.</td></tr>' +
    '<tr><td>' + sw('#ffc800') + 'Data chip</td><td>3 hidden in each room. They unlock bot skins and the bonus Null Sector.</td></tr></table>' +
    '<h3>Night Shift</h3><p>An endless run of deliveries against one clock. Every delivery adds time and pays out, and you pick a power-up before the next room. Delivering without a crash builds your streak and multiplies your pay. A crash costs 3 seconds, and a room you cannot crack can be skipped from the pause menu for 12.</p>' +
    '<h3>Medals</h3><p>Finish under the par time for a gold medal. The timer starts on your first input and resets when you restart.</p>';
}
function renderSkins() {
  var tc = totalChips();
  $('skinChips').innerHTML = '<b>' + tc + '</b> chips';
  var grid = $('skinGrid'); grid.innerHTML = '';
  SKINS.forEach(function (s) {
    var un = skinUnlocked(s);
    var card = document.createElement('button');
    card.className = 'card' + (un ? '' : ' locked') + (save.skin === s.id ? ' sel' : '');
    var c = document.createElement('canvas'); c.width = 192; c.height = 192;
    card.appendChild(c);
    var nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = s.name; card.appendChild(nm);
    var bt = document.createElement('div'); bt.className = 'bt'; bt.textContent = un ? (save.skin === s.id ? 'Equipped' : 'Tap to equip') : '🔒 ' + s.need + ' chips'; card.appendChild(bt);
    card.onclick = function () { if (!un) return; save.skin = s.id; persist(); AU.play('pickup'); renderSkins(); };
    grid.appendChild(card);
    s._cv = use3d && FView.skinShot(s, c, 0.6, !un) ? null : c;
  });
}
function drawSkinPreviews(time) {
  if (!$('sSkins').classList.contains('show')) return;
  SKINS.forEach(function (s) {
    var c = s._cv; if (!c) return;
    var g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 192, 192);
    g.setTransform(4, 0, 0, 4, 96, 104);
    g.fillStyle = 'rgba(43,196,255,0.08)'; g.fillRect(-20, 11, 40, 3);
    drawBot(g, 0, Math.sin(time * 3) * 1.5, 0, s, { time: time, facing: Math.sin(time * 0.7) > 0 ? 1 : -1, alpha: skinUnlocked(s) ? 1 : 0.25 });
  });
}

/* button wiring */
function on(id, fn) { $(id).addEventListener('click', function (e) { AU.init(); AU.play('click'); fn(e); }); }
on('tPlay', function () {
  // jump to the first unfinished sector
  for (var i = 0; i < SECTORS.length; i++) { if (sectorUnlocked(i) && !sectorDone(i) && !SECTORS[i].bonus) { state.sectorTab = i; break; } }
  showScreen('sLevels');
});
on('tShift', function () { startShift(); });
on('pSkip', function () { skipRoom(); });
on('zAgain', function () { startShift(); });
on('zQuit', function () { toTitle(); });
on('tEditor', function () { openEditor(); });
on('tSkins', function () { showScreen('sSkins'); });
on('tSettings', function () { showScreen('sSettings'); });
on('tHow', function () { showScreen('sHow'); });
var backs = document.querySelectorAll('[data-back]');
for (var bi = 0; bi < backs.length; bi++) backs[bi].addEventListener('click', function () { AU.play('click'); goBack(); });
on('btnPause', function () { togglePause(); });
on('btnRestart', function () { if (state.mode === 'play' && !state.over) restartLevel(true); });
on('btnHint', function () { toggleHint(); });
on('pResume', function () { togglePause(); });
on('pRestart', function () { togglePause(); restartLevel(true); });
on('pHint', function () { togglePause(); if (!state.hint) toggleHint(); });
on('pSettings', function () { showScreen('sSettings'); });
on('pHow', function () { showScreen('sHow'); });
on('pLevels', function () { leavePlay(); });
on('pQuit', function () { if (state.testing) { leavePlay(); return; } toTitle(); });
on('rNext', function () { var n = nextLevelOf(state.level); if (n) { state.sectorTab = n.si; startLevel(n); } });
on('rAgain', function () { startLevel(state.level, { custom: state.custom, testing: state.testing }); });
on('rLevels', function () { leavePlay(); });
function leavePlay() {
  var wasTest = state.testing, wasCustom = state.custom;
  state.mode = 'menu'; state.paused = false; state.over = false;
  AU.setPaused(false); AU.setIntensity(0);
  $('hud').classList.add('hidden'); $('tip').classList.add('hidden'); $('lockBadge').classList.add('hidden');
  updateTouchVis();
  if (wasTest || wasCustom) { openEditor(true, !wasTest); return; }
  screenStack = ['sTitle'];
  if (state.level && state.level.si != null) state.sectorTab = state.level.si;
  showScreen('sLevels');
}
// hover sounds
document.addEventListener('pointerover', function (e) { var b = e.target.closest && e.target.closest('.btn,.card,.tab'); if (b && e.pointerType === 'mouse' && b !== lastHover) { lastHover = b; AU.play('hover'); } });
var lastHover = null;

/* =================== MAIN LOOP =================== */
var lastTs = 0, fpsAcc = 0, fpsN = 0, gTime = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  var dt = lastTs ? (ts - lastTs) / 1000 : 0.016; lastTs = ts;
  if (dt > 0.1) dt = 0.1; if (dt < 0) dt = 0;
  gTime += dt;
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 0.5) { $('fps').textContent = Math.round(fpsN / fpsAcc) + ' fps'; fpsAcc = 0; fpsN = 0; }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.add('hidden'); }
  if (state.mode === 'play' && state.w) {
    var running = !state.paused && !state.dialogPause;
    if (running) {
      if (state.dying) {
        state.dying.t += dt;
        if (state.dying.t >= state.dying.dur) { if (state.shift && state.rewLeft > 0 && state.snaps.length) rewind(); else { if (state.shift) shiftCrash(); restartLevel(false); } }
      } else if (!state.over) {
        state.acc += dt;
        var n = 0;
        while (state.acc >= FC.DT && n < 6) { tick(); state.acc -= FC.DT; n++; if (state.dying || state.over) { state.acc = 0; break; } }
      }
      if (state.tipT > 0) { state.tipT -= dt; if (state.tipT <= 1) $('tip').style.opacity = Math.max(0, state.tipT); if (state.tipT <= 0) $('tip').classList.add('hidden'); }
      updateCamera(dt);
      updateParticles(dt);
      if (use3d) FView.adapt(dt);
    }
    var alpha = state.dying || state.over || !running ? 1 : clamp(state.acc / FC.DT, 0, 1);
    renderGame(alpha, gTime, dt);
    // HUD
    var par = state.level.par, sh = state.shift;
    if (sh) { $('hudTime').textContent = sh.time.toFixed(1); $('hudPar').textContent = '$' + sh.score + '  ×' + shiftMult(sh).toFixed(2); $('hudPar').classList.add('beat'); $('hudTime').classList.toggle('low', sh.time < 10); }
    else { $('hudTime').textContent = fmtTime(state.time); $('hudTime').classList.remove('low'); $('hudPar').classList.toggle('beat', !!par && state.time <= par); }
    var locked = FC.inLock(state.w) && !state.dying;
    $('lockBadge').classList.toggle('hidden', !locked);
    var fc = $('flipCore');
    fc.classList.toggle('lock', locked); fc.classList.toggle('cd', state.w.flipCd > 0);
    save.st.play += dt;
  } else if (state.mode === 'editor') {
    if (use3d) vig(false); overlayOn = true;
    editorRender(gTime);
  } else if (use3d) {
    demoFrame(dt, gTime); FView.adapt(dt);
  } else {
    // menus without WebGL: animated background with drifting couriers
    cam.ang += dt * 0.05;
    drawBackground(gTime);
    drawTitleScene(gTime);
    drawSkinPreviews(gTime);
  }
}
var titleBots = [];
function drawTitleScene(time) {
  var g = ctx;
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (!titleBots.length) for (var i = 0; i < 5; i++) titleBots.push({ x: Math.random(), y: Math.random(), r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.6, s: 0.7 + Math.random() * 1.2, sk: SKINS[i % 3] });
  for (var j = 0; j < titleBots.length; j++) {
    var b = titleBots[j];
    b.x += 0.00025 * b.s; if (b.x > 1.1) b.x = -0.1;
    b.r += b.vr * 0.016;
    var x = b.x * VW, y = b.y * VH + Math.sin(time * 0.5 + j) * 20;
    g.save(); g.translate(x, y); g.scale(b.s * 1.6, b.s * 1.6);
    g.globalAlpha = 0.35;
    drawBot(g, 0, 0, b.r, skinById(j === 0 ? save.skin : b.sk.id), { time: time, alpha: 0.35, noGlow: true });
    drawPackage(g, 0, -20, time, 0.8);
    g.restore();
  }
  g.globalAlpha = 1;
}

/* =================== BOOT =================== */
loadSave();
use3d = FView.init($('gl'), save.set.quality);
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', function () { setTimeout(resize, 100); });
resize();
bindSettings();
applySettings();
usingTouch = ('ontouchstart' in window) && (navigator.maxTouchPoints > 0) && !matchMedia('(pointer:fine)').matches;
updateTouchVis();
showScreen('sTitle');
requestAnimationFrame(frame);
window.__fc = { feed: function (r) { testFeed = FC.decodeRec(r); }, state: state, save: function () { return save; }, startLevel: startLevel, LEVEL_BY_ID: LEVEL_BY_ID, SECTORS: SECTORS, persist: persist, cam: cam, startShift: startShift, takePower: takePower, mirrorDef: mirrorDef, feedFrames: function (f) { testFeed = f; } };


/* =================== LEVEL EDITOR =================== */
var PALETTE = [
  ['.', 'Erase'], ['#', 'Wall'], ['^', 'Spikes'], ['G', 'Glass'], ['%', 'Grate'], [';', 'Field'],
  ['@', 'Start'], ['*', 'Package'], ['X', 'Exit'], ['$', 'Chip'], ['K', 'Crate'],
  ['>', 'Belt ↻'], ['<', 'Belt ↺'],
  ['A', 'Door red'], ['a', 'Plate red'], ['1', 'Switch red'],
  ['B', 'Door gold'], ['b', 'Plate gold'], ['2', 'Switch gold'],
  ['C', 'Door green'], ['c', 'Plate green'], ['3', 'Switch green'],
  ['E', 'Laser'], ['T', 'Pulse A'], ['t', 'Pulse B'], ['~', 'Lock zone'],
  ['=', 'Platform'], ['+', 'Track end'], ['P', 'Portal 1a'], ['Q', 'Portal 1b'], ['U', 'Portal 2a'], ['V', 'Portal 2b']
];
var editorState = { def: null, tool: '#', slot: -1, verified: false, painting: 0, hover: null, undo: [], dirty: true, cache: null, world: null, msgT: 0 };
function blankDef(w, h) {
  w = w || 20; h = h || 12;
  var map = [];
  for (var y = 0; y < h; y++) {
    var row = '';
    for (var x = 0; x < w; x++) row += (x === 0 || y === 0 || x === w - 1 || y === h - 1) ? '#' : '.';
    map.push(row);
  }
  map[h - 2] = map[h - 2].slice(0, 2) + '@' + map[h - 2].slice(3);
  map[h - 2] = map[h - 2].slice(0, w - 3) + 'X' + map[h - 2].slice(w - 2);
  return { name: 'My Room', g: 0, map: map, tip: 'custom', par: 0 };
}
function openEditor(resume, showMine) {
  state.mode = 'editor'; state.testing = false; state.custom = false; state.w = null;
  if (!editorState.def) {
    var last = save.seen.editorDraft;
    editorState.def = last && last.map ? { name: last.name, g: last.g, map: last.map.slice(), tip: 'custom', par: 0 } : blankDef();
  }
  hideScreens();
  $('sEditor').classList.add('show');
  screenStack = ['sTitle', 'sEditor'];
  buildPalette();
  syncEditorUI();
  editorState.dirty = true;
  editorMsg(resume ? (editorState.verified ? 'Room tested and completable.' : 'Back in the editor.') : 'Paint with the left mouse button or a finger. Right-click erases. Ctrl+Z undoes.');
  if (showMine) showMyRooms();
}
function buildPalette() {
  var pal = $('ePal');
  if (pal.childNodes.length) { updatePalette(); return; }
  PALETTE.forEach(function (p) {
    var b = document.createElement('button'); b.className = 'pbtn'; b.setAttribute('data-c', p[0]);
    var c = document.createElement('canvas'); c.width = 60; c.height = 60; b.appendChild(c);
    var s = document.createElement('span'); s.textContent = p[1]; b.appendChild(s);
    b.onclick = function () { editorState.tool = p[0]; AU.play('click'); updatePalette(); };
    pal.appendChild(b);
    drawIcon(c.getContext('2d'), p[0]);
  });
  updatePalette();
}
function updatePalette() {
  var bs = $('ePal').querySelectorAll('.pbtn');
  for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].getAttribute('data-c') === editorState.tool);
}
function drawIcon(g, ch) {
  g.setTransform(60 / T, 0, 0, 60 / T, 0, 0);
  g.fillStyle = '#070c14'; g.fillRect(0, 0, T, T);
  var C = T / 2;
  switch (ch) {
    case '.': g.strokeStyle = '#6f8aa3'; g.lineWidth = 2; g.beginPath(); g.moveTo(8, 8); g.lineTo(24, 24); g.moveTo(24, 8); g.lineTo(8, 24); g.stroke(); break;
    case '#': g.fillStyle = '#0c1522'; g.fillRect(2, 2, T - 4, T - 4); g.strokeStyle = '#2bc4ff'; g.lineWidth = 2; g.strokeRect(2, 2, T - 4, T - 4); break;
    case '^': drawSpikes(g, 0, 0, 0); break;
    case 'G': drawGlass(g, 0, 0); break;
    case '%': drawGrate(g, 0, 0); break;
    case ';': g.fillStyle = 'rgba(255,60,207,0.2)'; g.fillRect(0, 0, T, T); g.strokeStyle = '#ff78dc'; g.lineWidth = 1.5; for (var i = 0; i < 4; i++) { g.beginPath(); g.moveTo(4 + i * 8, 0); g.lineTo(4 + i * 8, T); g.stroke(); } break;
    case '@': drawBot(g, C, C + 2, 0, skinById(save.skin), { time: 0, noGlow: true }); break;
    case '*': drawPackage(g, C, C, 0); break;
    case 'X': g.strokeStyle = '#39ff7a'; g.lineWidth = 2; g.strokeRect(4, 4, T - 8, T - 8); g.beginPath(); g.moveTo(9, C); g.lineTo(C, 9); g.lineTo(T - 9, C); g.lineTo(C, T - 9); g.closePath(); g.stroke(); break;
    case '$': g.fillStyle = '#ffc800'; g.save(); g.translate(C, C); g.rotate(0.6); g.fillRect(-6, -6, 12, 12); g.fillStyle = '#5a4300'; g.fillRect(-3, -3, 6, 6); g.restore(); break;
    case 'K': drawBox(C, C, g); break;
    case '>': case '<': g.fillStyle = '#101a28'; g.fillRect(1, 1, T - 2, T - 2); g.strokeStyle = '#ffc800'; g.lineWidth = 2; g.beginPath(); g.arc(C, C, 9, ch === '>' ? -2.5 : -0.6, ch === '>' ? 1.8 : 3.7); g.stroke(); g.fillStyle = '#ffc800'; var ax = ch === '>' ? C - 2 : C + 2; g.beginPath(); g.moveTo(ax, C + 13); g.lineTo(ax + (ch === '>' ? -6 : 6), C + 9); g.lineTo(ax, C + 5); g.fill(); break;
    case 'A': case 'B': case 'C': { var cc = CHCOL['ABC'.indexOf(ch)]; g.fillStyle = cc; g.globalAlpha = 0.25; g.fillRect(4, 0, T - 8, T); g.globalAlpha = 1; g.strokeStyle = cc; g.lineWidth = 2; g.strokeRect(4, 1, T - 8, T - 2); g.beginPath(); g.moveTo(C, 4); g.lineTo(C, T - 4); g.stroke(); break; }
    case 'a': case 'b': case 'c': { var pc = CHCOL['abc'.indexOf(ch)]; g.fillStyle = '#1c2633'; g.fillRect(3, T - 6, T - 6, 6); g.fillStyle = pc; g.fillRect(5, T - 10, T - 10, 4); break; }
    case '1': case '2': case '3': { var sc = CHCOL['123'.indexOf(ch)]; g.strokeStyle = sc; g.lineWidth = 2; g.beginPath(); g.arc(C, C, 9, 0, 7); g.stroke(); g.fillStyle = sc; g.beginPath(); g.arc(C, C, 3.5, 0, 7); g.fill(); break; }
    case 'E': case 'T': case 't': g.fillStyle = '#1a0d18'; g.fillRect(2, 2, T - 4, T - 4); g.strokeStyle = ch === 'E' ? '#ff3c6e' : '#ff9a3c'; g.lineWidth = 2; g.strokeRect(3, 3, T - 6, T - 6); g.fillStyle = '#ff3c6e'; g.fillRect(C - 2, 4, 4, 10); if (ch !== 'E') { g.fillStyle = '#fff'; g.font = 'bold 10px system-ui'; g.textAlign = 'center'; g.fillText(ch === 'T' ? 'A' : 'B', C, T - 6); } break;
    case '~': g.fillStyle = 'rgba(120,80,230,0.3)'; g.fillRect(0, 0, T, T); g.strokeStyle = 'rgba(155,123,255,0.7)'; g.lineWidth = 2; for (var k = -T; k < 2 * T; k += 8) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k - T, T); g.stroke(); } break;
    case '=': g.fillStyle = '#16243a'; g.fillRect(0, 8, T, 16); g.strokeStyle = '#2bc4ff'; g.lineWidth = 2; g.strokeRect(1, 9, T - 2, 14); break;
    case '+': g.strokeStyle = '#6f8aa3'; g.lineWidth = 2; g.setLineDash([3, 3]); g.strokeRect(5, 5, T - 10, T - 10); g.setLineDash([]); g.beginPath(); g.moveTo(C, 9); g.lineTo(C, T - 9); g.moveTo(9, C); g.lineTo(T - 9, C); g.stroke(); break;
    case 'P': case 'Q': case 'U': case 'V': { var col = PORTCOL['PQUV'.indexOf(ch)]; g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(C, C, 11, 0, 5); g.stroke(); g.beginPath(); g.arc(C, C, 6, 1, 6); g.stroke(); g.fillStyle = '#fff'; g.font = 'bold 9px system-ui'; g.textAlign = 'center'; g.fillText(ch === 'P' || ch === 'U' ? '1' : '2', C, C + 3); break; }
  }
}
function syncEditorUI() {
  var d = editorState.def;
  $('eName').value = d.name; $('eW').textContent = d.map[0].length; $('eH').textContent = d.map.length; $('eGrav').value = String(d.g || 0);
}
function editorMsg(m, err) { var el = $('eMsg'); el.textContent = m; el.classList.toggle('err', !!err); editorState.msgT = 6; el.style.opacity = 1; }
function pushUndo() { editorState.undo.push(JSON.stringify(editorState.def)); if (editorState.undo.length > 60) editorState.undo.shift(); }
function editorChanged() { editorState.dirty = true; editorState.verified = false; save.seen.editorDraft = { name: editorState.def.name, g: editorState.def.g, map: editorState.def.map.slice() }; markDirty(); }
function setCell(x, y, ch) {
  var d = editorState.def;
  if (y < 0 || y >= d.map.length || x < 0 || x >= d.map[0].length) return false;
  if (d.map[y][x] === ch) return false;
  if (ch === '@' || ch === '*') { for (var yy = 0; yy < d.map.length; yy++) if (d.map[yy].indexOf(ch) >= 0) { var xx = d.map[yy].indexOf(ch); d.map[yy] = d.map[yy].slice(0, xx) + '.' + d.map[yy].slice(xx + 1); } }
  if (ch === '$') { var n = d.map.join('').split('$').length - 1; if (n >= 3) { editorMsg('A room holds at most 3 data chips.', true); return false; } }
  d.map[y] = d.map[y].slice(0, x) + ch + d.map[y].slice(x + 1);
  return true;
}
var edGeom = { s: 1, ox: 0, oy: 0 };
function editorGeom() {
  var d = editorState.def, W = d.map[0].length, H = d.map.length;
  var top = $('sEditor').querySelector('.etop').getBoundingClientRect().bottom + 8;
  var bottom = VH - $('ePal').getBoundingClientRect().top + 8;
  var aw = VW - 16, ah = VH - top - bottom;
  var s = Math.min(aw / (W * T), ah / (H * T));
  edGeom.s = s; edGeom.ox = (VW - W * T * s) / 2; edGeom.oy = top + (ah - H * T * s) / 2;
}
function cellAt(cx, cy) { return [Math.floor((cx - edGeom.ox) / (T * edGeom.s)), Math.floor((cy - edGeom.oy) / (T * edGeom.s))]; }
cv.addEventListener('pointerdown', function (e) {
  if (state.mode !== 'editor') return;
  e.preventDefault();
  try { cv.setPointerCapture(e.pointerId); } catch (er) { }
  editorState.painting = e.button === 2 ? 2 : 1;
  pushUndo();
  paintAt(e.clientX, e.clientY);
});
cv.addEventListener('pointermove', function (e) {
  if (state.mode !== 'editor') return;
  editorState.hover = cellAt(e.clientX, e.clientY);
  if (editorState.painting) paintAt(e.clientX, e.clientY);
});
function endPaint() { if (editorState.painting) { editorState.painting = 0; } }
cv.addEventListener('pointerup', endPaint); cv.addEventListener('pointercancel', endPaint);
function paintAt(x, y) {
  var c = cellAt(x, y), ch = editorState.painting === 2 ? '.' : editorState.tool;
  if (setCell(c[0], c[1], ch)) { editorChanged(); AU.play('paint'); }
}
function editorKey(e) {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) { if (e.code === 'Escape') e.target.blur(); return; }
  if (e.code === 'Escape') { if ($('sDialog').classList.contains('show')) closeDialog(); else exitEditor(); }
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); var u = editorState.undo.pop(); if (u) { editorState.def = JSON.parse(u); syncEditorUI(); editorChanged(); editorMsg('Undone.'); } }
}
function resizeDef(dw, dh) {
  var d = editorState.def, W = d.map[0].length + dw, H = d.map.length + dh;
  if (W < 10 || W > 40 || H < 8 || H > 24) { editorMsg('Rooms can be 10 to 40 wide and 8 to 24 tall.', true); return; }
  pushUndo();
  var map = [];
  for (var y = 0; y < H; y++) {
    var row = '';
    for (var x = 0; x < W; x++) {
      var edge = x === 0 || y === 0 || x === W - 1 || y === H - 1;
      var old = y < d.map.length && x < d.map[0].length ? d.map[y][x] : '.';
      // keep the border closed when growing
      var wasEdge = x === d.map[0].length - 1 || y === d.map.length - 1;
      if (edge) row += '#'; else if (wasEdge && old === '#') row += '.'; else row += old;
    }
    map.push(row);
  }
  d.map = map; syncEditorUI(); editorChanged();
}
function currentDef() {
  var d = editorState.def;
  d.name = ($('eName').value || 'My Room').slice(0, 24);
  d.g = +$('eGrav').value || 0;
  return { name: d.name, g: d.g, map: d.map.slice(), tip: 'custom', par: 0 };
}
function exitEditor() { persist(); toTitle(); }
on('eBack', exitEditor);
on('eWm', function () { resizeDef(-1, 0); }); on('eWp', function () { resizeDef(1, 0); });
on('eHm', function () { resizeDef(0, -1); }); on('eHp', function () { resizeDef(0, 1); });
$('eGrav').addEventListener('change', function () { editorState.def.g = +$('eGrav').value; editorChanged(); });
$('eName').addEventListener('input', function () { editorState.def.name = $('eName').value; markDirty(); });
on('eTest', function () {
  var d = currentDef(), errs = FC.validateLevel(d);
  if (errs.length) { editorMsg(errs.join(' · '), true); return; }
  startLevel(d, { custom: true, testing: true });
});
on('eSave', function () {
  var d = currentDef(), errs = FC.validateLevel(d);
  if (errs.length) { editorMsg('Cannot save yet: ' + errs.join(' · '), true); return; }
  var entry = { name: d.name, g: d.g, map: d.map, ok: editorState.verified ? 1 : 0 };
  if (editorState.slot >= 0 && save.custom[editorState.slot]) save.custom[editorState.slot] = entry;
  else {
    if (save.custom.length >= 20) { editorMsg('You have 20 saved rooms. Delete one under My rooms first.', true); return; }
    save.custom.push(entry); editorState.slot = save.custom.length - 1;
  }
  persist();
  editorMsg('Saved "' + d.name + '" (' + save.custom.length + '/20).' + (editorState.verified ? '' : ' Tip: beat it in Test to mark it verified.'));
});
on('eNew', function () {
  dialog('Start a new room?', 'Unsaved changes to the current room will be lost.', [{ t: 'Cancel' }, { t: 'New room', primary: true, fn: function () { pushUndo(); editorState.def = blankDef(); editorState.slot = -1; syncEditorUI(); editorChanged(); } }]);
});
on('eExport', function () {
  var d = currentDef(), errs = FC.validateLevel(d);
  if (errs.length) { editorMsg('Fix first: ' + errs.join(' · '), true); return; }
  var code = FC.exportCode(d);
  dialog('Share code', '<p>Send this code to a friend. They paste it under Level Editor → Import.' + (editorState.verified ? '' : ' <b>Not tested yet</b>: beat it in Test first so you know it can be done.') + '</p><textarea class="code" id="codeOut" readonly>' + esc(code) + '</textarea>', [
    { t: 'Copy', primary: true, keep: true, fn: function () { copyText(code); } }, { t: 'Close' }]);
});
function copyText(code) {
  var ta = $('codeOut');
  function fallback() { try { ta.select(); document.execCommand('copy'); editorMsg('Copied!'); } catch (e) { editorMsg('Select the code and copy it.', true); } }
  try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(function () { editorMsg('Copied!'); }, fallback); else fallback(); } catch (e) { fallback(); }
}
on('eImport', function () {
  dialog('Import a room', '<p>Paste a share code (it starts with FC1-).</p><textarea class="code" id="codeIn" placeholder="FC1-..."></textarea><div id="impErr" class="muted"></div>', [
    { t: 'Cancel' },
    { t: 'Import', primary: true, keep: true, fn: function () {
      try {
        var d = FC.importCode($('codeIn').value);
        pushUndo();
        editorState.def = { name: d.name, g: d.g, map: d.map, tip: 'custom', par: 0 }; editorState.slot = -1;
        syncEditorUI(); editorChanged(); closeDialog(); editorMsg('Imported "' + d.name + '". Press Save to keep it.');
      } catch (er) { $('impErr').textContent = er.message; $('impErr').style.color = '#ffb3da'; }
    } }]);
  setTimeout(function () { var t = $('codeIn'); if (t) t.focus(); }, 50);
});
on('eMine', function () { showMyRooms(); });
function showMyRooms() {
  var list = save.custom;
  var html = list.length ? '<div class="mine">' + list.map(function (c, i) {
    return '<div class="mrow"><span>' + (c.ok ? '✓ ' : '') + esc(c.name) + '</span><button class="btn tiny" data-play="' + i + '">Play</button><button class="btn tiny" data-edit="' + i + '">Edit</button><button class="btn tiny danger" data-del="' + i + '">✕</button></div>';
  }).join('') + '</div>' : '<p>No saved rooms yet. Build one and press Save.</p>';
  dialog('My rooms (' + list.length + '/20)', html, [{ t: 'Close' }]);
  var body = $('dBody');
  body.querySelectorAll('[data-play]').forEach(function (b) { b.onclick = function () { var c = save.custom[+b.getAttribute('data-play')]; closeDialog(); editorState.slot = +b.getAttribute('data-play'); startLevel({ name: c.name, g: c.g, map: c.map.slice(), tip: 'custom', par: 0 }, { custom: true }); }; });
  body.querySelectorAll('[data-edit]').forEach(function (b) { b.onclick = function () { var i = +b.getAttribute('data-edit'), c = save.custom[i]; pushUndo(); editorState.def = { name: c.name, g: c.g, map: c.map.slice(), tip: 'custom', par: 0 }; editorState.slot = i; syncEditorUI(); editorChanged(); editorState.verified = !!c.ok; closeDialog(); editorMsg('Editing "' + c.name + '".'); }; });
  body.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { var i = +b.getAttribute('data-del'); if (b.getAttribute('data-armed')) { save.custom.splice(i, 1); if (editorState.slot === i) editorState.slot = -1; else if (editorState.slot > i) editorState.slot--; persist(); showMyRooms(); } else { b.setAttribute('data-armed', '1'); b.textContent = 'Delete?'; } }; });
}
function editorRender(time) {
  var d = editorState.def;
  if (editorState.msgT > 0) { editorState.msgT -= 1 / 60; if (editorState.msgT < 1) $('eMsg').style.opacity = Math.max(0.35, editorState.msgT); }
  if (editorState.dirty) {
    editorState.L = FC.parseLevel(d);
    editorState.world = FC.createWorld(editorState.L);
    editorState.dirty = false; editorState.cacheKey = null;
  }
  editorGeom();
  var L = editorState.L, w = editorState.world;
  var wantScale = clamp(Math.round(edGeom.s * DPR * 2) / 2, 1, 3);
  var key = wantScale + ':' + d.map.join('');
  if (editorState.cacheKey !== key) { cacheScale = wantScale; editorState.cache = buildCache(L, L.tiles, '#2bc4ff'); tileCache = null; editorState.cacheKey = key; cacheDirty = true; }
  drawBackground(time);
  var g = ctx;
  g.setTransform(DPR * edGeom.s, 0, 0, DPR * edGeom.s, DPR * edGeom.ox, DPR * edGeom.oy);
  g.drawImage(editorState.cache, 0, 0, L.W * T, L.H * T);
  var saveLevel = state.level; state.level = { sector: { color: '#2bc4ff' } };
  var sb = state.chipsBefore; state.chipsBefore = [false, false, false];
  drawDynamicTiles(w, time);
  state.level = saveLevel; state.chipsBefore = sb;
  for (var i = 0; i < w.plats.length; i++) drawPlatform(w.plats[i]);
  for (i = 0; i < w.boxes.length; i++) drawBox(w.boxes[i].x, w.boxes[i].y);
  if (L.start) {
    var sx = L.start.x * T + T / 2, sy = L.start.y * T + T / 2;
    drawBot(g, sx, sy, -ANG[d.g || 0], skinById(save.skin), { time: time });
    var dd = DIRS[d.g || 0];
    g.strokeStyle = '#ffc800'; g.lineWidth = 2; g.beginPath(); g.moveTo(sx + dd[0] * 6, sy + dd[1] * 6); g.lineTo(sx + dd[0] * 24, sy + dd[1] * 24); g.stroke();
  }
  if (L.pkg) drawPackage(g, L.pkg.x * T + T / 2, L.pkg.y * T + T / 2, time);
  else if (L.start) drawPackage(g, L.start.x * T + T / 2, L.start.y * T + T / 2 - 18, time, 0.8);
  // grid
  g.strokeStyle = 'rgba(111,138,163,0.18)'; g.lineWidth = 1 / edGeom.s;
  g.beginPath();
  for (var x = 0; x <= L.W; x++) { g.moveTo(x * T, 0); g.lineTo(x * T, L.H * T); }
  for (var y = 0; y <= L.H; y++) { g.moveTo(0, y * T); g.lineTo(L.W * T, y * T); }
  g.stroke();
  var h = editorState.hover;
  if (h && h[0] >= 0 && h[1] >= 0 && h[0] < L.W && h[1] < L.H) { g.strokeStyle = '#ffc800'; g.lineWidth = 2 / edGeom.s; g.strokeRect(h[0] * T + 1, h[1] * T + 1, T - 2, T - 2); }
}

})();

