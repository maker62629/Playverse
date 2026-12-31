'use strict';
/* Tiny synth: every sound and all music is generated, nothing is downloaded. */
function makeAudio(recipes, song) {
  let ac = null, out, sfx, mus, noise, vol = { sfx: .8, music: .5, mute: false }, last = {}, timer = 0, stepN = 0, nextT = 0, heat = 0, on = false;
  function boot() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    try { ac = new A(); } catch (e) { return; } out = ac.createDynamicsCompressor(); out.connect(ac.destination); sfx = ac.createGain(); mus = ac.createGain(); sfx.connect(out); mus.connect(out);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; apply(); if (on) music(true);
  }
  function apply() { if (!ac) return; sfx.gain.value = vol.mute ? 0 : vol.sfx * .55; mus.gain.value = vol.mute ? 0 : vol.music * .32; }
  function tone(dst, t, type, f0, f1, dur, v, att = .004) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + att); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g).connect(dst); o.start(t); o.stop(t + dur + .02); }
  function hiss(dst, t, f, q, dur, v, type = 'bandpass') { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(b).connect(g).connect(dst); s.start(t, Math.random()); s.stop(t + dur + .02); }
  // recipe rows: ['t', delay, wave, from, to, seconds, volume] or ['n', delay, freq, q, seconds, volume, filter]
  function play(name, pitch = 1, v = 1) {
    if (!ac || vol.mute) return; const r = recipes[name]; if (!r) return; const t = ac.currentTime, gap = r.gap || .04; if (t - (last[name] || -9) < gap) return; last[name] = t; const p = pitch * (1 + (Math.random() - .5) * (r.vary == null ? .06 : r.vary));
    for (const s of r.s) if (s[0] === 't') tone(sfx, t + s[1], s[2], s[3] * p, s[4] * p, s[5], s[6] * v); else hiss(sfx, t + s[1], s[2] * p, s[3], s[4], s[5] * v, s[6]);
  }
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  function tick() {
    if (!ac || document.hidden) return; if (nextT < ac.currentTime) nextT = ac.currentTime + .05; const L = 60 / song.bpm / 4;
    while (nextT < ac.currentTime + .25) {
      const s = stepN % 16, bar = Math.floor(stepN / 16), ch = song.chords[Math.floor(bar / (song.hold || 1)) % song.chords.length], t = nextT, h = heat;
      if (song.bass[s]) tone(mus, t, song.bassWave || 'triangle', hz(ch[0] - 12 + (song.bass[s] - 1)), hz(ch[0] - 12 + (song.bass[s] - 1)), L * 1.8, .5);
      if (song.arp[s] != null && song.arp[s] >= 0) { const n = ch[song.arp[s] % ch.length] + 12 * Math.floor(song.arp[s] / ch.length); tone(mus, t, song.arpWave || 'square', hz(n + 12), hz(n + 12), L * 1.6, .1 + h * .04); }
      if (s === 0 && bar % (song.hold || 1) === 0) for (const n of ch) tone(mus, t, 'sine', hz(n), hz(n), L * 16 * (song.hold || 1), .11, .4);
      if (h > .2 && song.kick[s]) tone(mus, t, 'sine', 130, 42, .16, .75); if (h > .2 && song.hat[s]) hiss(mus, t, 8500, 1, .04, .16, 'highpass'); if (h > .5 && song.snare[s]) hiss(mus, t, 1900, .7, .14, .36);
      if (h > .5 && bar % 4 > 1 && song.lead && song.lead[s] >= 0) { const n = ch[song.lead[s] % ch.length] + 24; tone(mus, t, 'sawtooth', hz(n), hz(n), L * 2.6, .06, .02); }
      stepN++; nextT += L;
    }
  }
  function music(v) { on = v; clearInterval(timer); if (v && ac) timer = setInterval(tick, 90); }
  addEventListener('pointerdown', boot, true); addEventListener('keydown', boot, true);
  document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });
  return { play, music, set heat(v) { heat = v; }, vol, apply };
}
