'use strict';
// All sound is synthesized: effects, night ambience and a slow generative score.
let AC = null, NOISE = null, MASTER = null, SFXG = null, MUSG = null, VERB = null;
function ensureAudio() {
  if (!AC) {
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)(); const n = AC.sampleRate * 1.5 | 0; NOISE = AC.createBuffer(1, n, AC.sampleRate); const d = NOISE.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      MASTER = AC.createDynamicsCompressor(); MASTER.connect(AC.destination); SFXG = AC.createGain(); SFXG.connect(MASTER); MUSG = AC.createGain(); MUSG.connect(MASTER);
      VERB = AC.createDelay(1); VERB.delayTime.value = 0.37; const fb = AC.createGain(); fb.gain.value = 0.42; const lp = AC.createBiquadFilter(); lp.frequency.value = 1500; VERB.connect(lp); lp.connect(fb); fb.connect(VERB); lp.connect(MUSG); applyVolume();
    } catch (e) { AC = null; }
  }
  if (AC && AC.state === 'suspended') AC.resume().catch(() => {});
}
function applyVolume() { if (!AC) return; SFXG.gain.value = settings.sfx / 100; MUSG.gain.value = settings.music / 100 * 0.6; }
function matFreq(id) { const b = B[id]; if (!b) return 800; if (id === GLASS || id === ICE || id === CRYSTAL) return 3200; if (b.plant || b.leaf || id === TORCH) return 1800; if (b.tool === 'pick') return 2300; if (b.tool === 'axe') return 850; if (id === SAND || id === GRAVEL || id === SNOW || id === SNOW_GRASS) return 1300; return 520; }
function sfx(kind, id, x, y, z) {
  if (!AC || AC.state !== 'running') return;
  let vol = 1, pan = 0; if (x != null) { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, y - P.y, dz); if (d > 26) return; vol = Math.pow(1 - d / 26, 1.6); pan = clamp((dx * Math.cos(P.yaw) - dz * Math.sin(P.yaw)) / 8, -0.8, 0.8); }
  const t = AC.currentTime; let out = SFXG; if (AC.createStereoPanner && pan) { out = AC.createStereoPanner(); out.pan.value = pan; out.connect(SFXG); }
  const env = (g, v, dur, at = 0) => { g.gain.setValueAtTime(Math.max(0.0002, v * vol), t + at); g.gain.exponentialRampToValueAtTime(0.0002, t + at + dur); };
  const noise = (f, q, dur, v, at = 0, f2) => { const s = AC.createBufferSource(); s.buffer = NOISE; const b = AC.createBiquadFilter(); b.type = 'bandpass'; b.frequency.setValueAtTime(f, t + at); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + at + dur); b.Q.value = q; const g = AC.createGain(); env(g, v, dur, at); s.connect(b); b.connect(g); g.connect(out); s.start(t + at, Math.random()); s.stop(t + at + dur); };
  const tone = (a, b, dur, v, type = 'sine', at = 0) => { const o = AC.createOscillator(); o.type = type; o.frequency.setValueAtTime(a, t + at); o.frequency.exponentialRampToValueAtTime(Math.max(20, b), t + at + dur); const g = AC.createGain(); env(g, v, dur, at); o.connect(g); g.connect(out); o.start(t + at); o.stop(t + at + dur); };
  const r = 0.92 + Math.random() * 0.16;
  switch (kind) {
    case 'dig': noise(matFreq(id) * r, 1.2, 0.2, 0.42); noise(matFreq(id) * 0.4, 1, 0.12, 0.3); break;
    case 'hit': noise(matFreq(id) * 1.2 * r, 2, 0.07, 0.14); break;
    case 'step': noise(matFreq(id) * 0.8 * r, 1.4, 0.07, 0.07); break;
    case 'place': noise(matFreq(id) * 0.7 * r, 1, 0.11, 0.36); tone(170, 90, 0.08, 0.12); break;
    case 'pop': tone(700 * r, 1500, 0.07, 0.09); break;
    case 'hurt': tone(240, 95, 0.2, 0.2, 'square'); noise(500, 1, 0.15, 0.2); break;
    case 'eat': noise(900 * r, 0.8, 0.12, 0.25); noise(700 * r, 0.8, 0.1, 0.2, 0.14); break;
    case 'break': tone(500, 120, 0.25, 0.14, 'sawtooth'); noise(2600, 1, 0.2, 0.2); break;
    case 'swing': noise(700, 0.8, 0.12, 0.09, 0, 2000); break;
    case 'click': tone(620, 560, 0.05, 0.08, 'triangle'); break;
    case 'craft': tone(520, 520, 0.09, 0.09, 'triangle'); tone(780, 780, 0.14, 0.09, 'triangle', 0.07); break;
    case 'door': noise(420, 2, 0.12, 0.35); tone(150, 110, 0.12, 0.14, 'triangle', 0.05); break;
    case 'bow': tone(260, 120, 0.12, 0.16, 'triangle'); noise(2400, 1, 0.12, 0.14, 0, 900); break;
    case 'thud': noise(900, 1.5, 0.08, 0.3); break;
    case 'boom': noise(180, 0.6, 0.8, 1.2, 0, 50); tone(120, 32, 0.6, 0.6); break;
    case 'fuse': noise(5200, 2, 0.9, 0.16, 0, 7600); break;
    case 'splash': noise(900, 0.8, 0.35, 0.35, 0, 350); break;
    case 'mob': { const k = { pig: [180, 130, 'sawtooth'], sheep: [330, 280, 'sawtooth'], bird: [900, 640, 'square'], elk: [240, 150, 'triangle'], hollow: [95, 62, 'sawtooth'], archer: [140, 85, 'sawtooth'], skitter: [420, 260, 'square'], puffcap: [260, 340, 'triangle'], brute: [62, 40, 'sawtooth'], king: [55, 34, 'sawtooth'] }[id] || [200, 150, 'triangle']; tone(k[0] * r, k[1] * r, 0.3, 0.1, k[2]); if (id === 'hollow' || id === 'brute' || id === 'king') noise(320, 3, 0.4, 0.14); break; }
    case 'mobhurt': tone(({ pig: 420, sheep: 380, bird: 950, elk: 300, skitter: 520 }[id] || 170) * r, 90, 0.18, 0.16, 'square'); noise(1200, 1, 0.09, 0.2); break;
    case 'quest': [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.35, 0.1, 'triangle', i * 0.09)); break;
    case 'level': [262, 392, 523, 784].forEach((f, i) => { tone(f, f, 1.2, 0.13, 'triangle', i * 0.13); tone(f * 2, f * 2, 0.9, 0.05, 'sine', i * 0.13); }); noise(300, 0.6, 1.2, 0.2, 0, 2600); break;
    case 'tide': tone(98, 92, 2.6, 0.3, 'sawtooth'); tone(147, 139, 2.6, 0.18, 'sawtooth', 0.5); tone(73, 69, 3, 0.3, 'triangle', 1.1); break;
    case 'zap': tone(1300, 300, 0.16, 0.12, 'sawtooth'); noise(3000, 2, 0.1, 0.12); break;
    case 'cave': tone(110 * r, 82, 3, 0.09, 'sine'); tone(165 * r, 120, 3, 0.05, 'sine', 0.8); noise(240, 4, 2.6, 0.12, 0, 130); break;
  }
}
// slow pentatonic phrases that change with time of day and danger
let musT = 4, musStep = 0;
function stepMusic(dt, mood) {
  if (!AC || AC.state !== 'running' || settings.music <= 0) return; musT -= dt; if (musT > 0) return;
  const S = { day: [0, 2, 4, 7, 9, 12, 14], night: [0, 3, 5, 7, 10, 12, 15], cave: [0, 1, 5, 7, 8, 12, 13], tide: [0, 1, 3, 6, 7, 12, 13] }[mood], root = { day: 220, night: 174.6, cave: 130.8, tide: 110 }[mood], t = AC.currentTime;
  const note = (f, at, dur, v, type) => { const o = AC.createOscillator(), g = AC.createGain(), l = AC.createBiquadFilter(); o.type = type; o.frequency.value = f; l.frequency.value = mood === 'tide' ? 900 : 1400; g.gain.setValueAtTime(0.0002, t + at); g.gain.linearRampToValueAtTime(v, t + at + dur * 0.25); g.gain.exponentialRampToValueAtTime(0.0002, t + at + dur); o.connect(l); l.connect(g); g.connect(MUSG); g.connect(VERB); o.start(t + at); o.stop(t + at + dur + 0.05); };
  const f = i => root * Math.pow(2, S[((i % 7) + 7) % 7] / 12);
  musStep++;
  if (mood === 'tide') { note(root / 2, 0, 0.5, 0.2, 'sawtooth'); note(root / 2, 0.45, 0.4, 0.16, 'sawtooth'); if (musStep % 2) note(f((Math.random() * 7) | 0) * 2, 0.45, 0.8, 0.09, 'triangle'); musT = 0.9; return; }
  if (musStep % 4 === 1) { note(root / 2, 0, 7, 0.12, 'triangle'); note(f(2) / 1, 0.3, 6, 0.045, 'sine'); note(f(4) / 1, 0.6, 6, 0.04, 'sine'); }
  let i = (Math.random() * 4) | 0; const n = 3 + ((Math.random() * 3) | 0); for (let k = 0; k < n; k++) { note(f(i) * (mood === 'day' ? 2 : 1), 0.4 + k * 0.62, 1.9, 0.075, 'triangle'); i = clamp(i + ((Math.random() * 5) | 0) - 2, 0, 6); }
  musT = 6 + Math.random() * (musStep % 6 === 0 ? 18 : 5);
}
