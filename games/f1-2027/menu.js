'use strict';
// =====================================================================
//  MENUS: home screen, race setup, pause and results
//  screens (body data-state): loading, home, setup, drive, pause, results
// =====================================================================
const LAPS = [[0, 'No limit'], [1, '1'], [3, '3'], [5, '5'], [10, '10'], [20, '20']];
const TIMES = [['auto', 'Default'], ['morning', 'Morning'], ['day', 'Midday'], ['golden', 'Sunset'], ['dusk', 'Dusk'], ['night', 'Night']];
const WXS = [['clear', 'Sunny'], ['cloudy', 'Cloudy'], ['fog', 'Fog'], ['rain', 'Rain'], ['storm', 'Storm']];
const GFX = [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']];
const CAMS = [[0, 'Behind car'], [1, 'Cockpit'], [2, 'Onboard']], UNITS = [[0, 'km/h'], [1, 'mph']], ONOFF = [[true, 'On'], [false, 'Off']];
const CLOUD = '<path d="M7 17h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 10.1 3.5 3.5 0 0 0 7 17z"/>';
const WICON = { clear: '<circle cx="12" cy="12" r="4.4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>', cloudy: CLOUD, fog: '<path d="M3 7h13M6 11h15M3 15h14M8 19h12"/>', rain: `<g transform="translate(0-3)">${CLOUD}</g><path d="M8 17l-1 4M12.500 17l-1 4M17 17l-1 4"/>`, storm: `<g transform="translate(0-3)">${CLOUD}</g><path d="M13 14l-3 4.500h4L11 23"/>` };
const pickOf = (k, list, d) => { const v = Store.get(k, d); return list.some(o => o[0] === v) ? v : d; };
const setup = { laps: pickOf('laps', LAPS, 0), tod: pickOf('tod', TIMES, 'auto'), wx: pickOf('wx', WXS, 'clear'), guide: pickOf('guide', ONOFF, false), mph: pickOf('mph', UNITS, 0) };
const wetKey = w => w === 'rain' ? '_rain' : w === 'storm' ? '_storm' : '';          // wet laps keep their own best times
const bestKey = (r, w) => 'best_' + r + wetKey(w);
const worldKey = (track, level) => [track, level, setup.tod, setup.wx].join('|');
const nameOf = (list, v) => (list.find(o => o[0] === v) || ['', ''])[1];

function show(s) { state = s; document.body.dataset.state = s; if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); $('help').hidden = true; if (s === 'home' || s === 'setup') showOrbit = 0; }
function outline(t) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < t.p.length; i += 2) { a = Math.min(a, t.p[i]); b = Math.max(b, t.p[i]); c = Math.min(c, t.p[i + 1]); d = Math.max(d, t.p[i + 1]); } const s = 88 / Math.max(b - a, d - c), x = 50 - (a + b) / 2 * s, y = 50 - (c + d) / 2 * s; let q = ''; for (let i = 0; i < t.p.length; i += 2) q += (i ? 'L' : 'M') + (t.p[i] * s + x).toFixed(1) + ' ' + (t.p[i + 1] * s + y).toFixed(1); return `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${q}Z"/><circle cx="${(t.p[0] * s + x).toFixed(1)}" cy="${(t.p[1] * s + y).toFixed(1)}" r="4"/></svg>`; }

// a row of buttons where one is chosen
function choice(id, list, get, set, icon) {
  const box = $(id); box.innerHTML = list.map((o, i) => `<button data-k="${i}">${icon ? `<svg viewBox="0 0 24 24" aria-hidden="true">${icon[o[0]]}</svg>` : ''}${o[1]}</button>`).join('');
  const paint = () => box.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', list[i][0] === get())); box.onclick = e => { const b = e.target.closest('button'); if (!b) return; set(list[+b.dataset.k][0]); paint(); }; paint();
}
function buildMenu() {
  $('list').innerHTML = TRACKS.map((t, i) => `<button class="tk" data-i="${i}">${outline(t)}<b>${t.city}</b><small id="tb${i}"></small></button>`).join(''); $('list').onclick = e => { const b = e.target.closest('.tk'); if (b) pickTrack(+b.dataset.i); };
  $('liv').innerHTML = CARS.map((c, i) => `<button class="lv" data-i="${i}" title="${c.name}" aria-label="${c.name}" style="background:linear-gradient(120deg,${c.c[0]} 0 48%,${c.c[2]} 48% 58%,${c.c[1]} 58%)"></button>`).join(''); $('liv').onclick = e => { const b = e.target.closest('.lv'); if (b && car3d) { setLivery(car3d, +b.dataset.i); renderLiv(); } };
  const save = k => v => { setup[k] = v; Store.set(k, v); };
  choice('o-laps', LAPS, () => setup.laps, save('laps')); choice('o-tod', TIMES, () => setup.tod, save('tod')); choice('o-wx', WXS, () => setup.wx, v => { save('wx')(v); $('wxn').textContent = WXNOTE[v]; renderBest(); pickTrack(menuTrack); }, WICON); $('wxn').textContent = WXNOTE[setup.wx];
  choice('o-gfx', GFX, () => gfxChoice, v => { gfxChoice = v; Store.set('gfx', v); setLevel(v === 'auto' ? Store.get('autoLevel', firstLevel) : v); });
  choice('o-cam', CAMS, () => camMode, v => { camMode = v; Store.set('cam', v); document.body.dataset.cam = v; }); choice('o-unit', UNITS, () => setup.mph, save('mph')); choice('o-ghost', ONOFF, () => ghostOn, v => { ghostOn = v; Store.set('ghost', v); }); choice('o-guide', ONOFF, () => setup.guide, v => { save('guide')(v); if (guideMesh) guideMesh.visible = v; });
  $('play').onclick = () => { startAudio(); openSetup(); }; $('bhelp').onclick = () => { $('help').hidden = false; }; $('hclose').onclick = () => { $('help').hidden = true; }; $('tohome').onclick = () => show('home'); $('go').onclick = drive;
  $('presume').onclick = resume; $('prestart').onclick = () => { resume(); restart(); }; $('psetup').onclick = openSetup; $('phome').onclick = () => show('home'); $('ragain').onclick = drive; $('rsetup').onclick = openSetup; $('rhome').onclick = () => show('home');
  document.querySelectorAll('.mute').forEach(b => { b.onclick = () => { startAudio(); toggleMute(); }; }); showMute();
  $('clear').onclick = () => { const b = $('clear'); if (b.dataset.sure) { Store.del(bestKey(TRACKS[menuTrack].r, setup.wx)); if (trackId === menuTrack) best = null; delete b.dataset.sure; b.textContent = 'Clear'; renderBest(); pickTrack(menuTrack); } else { b.dataset.sure = 1; b.textContent = 'Tap again to clear'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Clear'; }, 2500); } };
  $('leds').innerHTML = '<i></i>'.repeat(15); $('bcam').onclick = nextCam; $('brst').onclick = recover; $('bmenu').onclick = pause; bindTouch(); document.body.classList.toggle('touch', isTouch); document.body.dataset.cam = camMode; renderBest();
}
const WXNOTE = { clear: 'Dry track, full grip', cloudy: 'Dry track, full grip', fog: 'Dry track, hard to see ahead', rain: 'Wet track, less grip. Brake earlier', storm: 'Very wet, slippery and dark' };
function renderLiv() { const k = car3d ? car3d.liv : Store.get('livery', 0); document.querySelectorAll('.lv').forEach((b, i) => b.setAttribute('aria-pressed', i === k)); $('livn').textContent = CARS[k].name; }
function renderBest() { let n = 0; TRACKS.forEach((t, i) => { const b = Store.get(bestKey(t.r, setup.wx), null), e = $('tb' + i), any = b && b.t; if (['', 'rain', 'storm'].some(w => { const q = Store.get(bestKey(t.r, w), null); return q && q.t; })) n++; e.textContent = any ? fmt(b.t) : 'No time yet'; e.className = any ? 'has' : ''; }); $('count').textContent = n ? `Lap times set on ${n} of ${TRACKS.length} tracks` : `${TRACKS.length} tracks to set a lap time on`; }
function pickTrack(i, scroll) {
  menuTrack = i; Store.set('track', i); const t = TRACKS[i], b = Store.get(bestKey(t.r, setup.wx), null); document.querySelectorAll('.tk').forEach((e, k) => { e.setAttribute('aria-pressed', k === i); if (k === i && scroll) e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
  $('tname').textContent = t.name; $('tgp').textContent = `Round ${t.r}, ${t.gp}, ${(t.len / 1000).toFixed(3)} km`; $('tbest').textContent = b && b.t ? fmt(b.t) : 'Not set'; $('tblab').textContent = wetKey(setup.wx) ? `Best lap (${nameOf(WXS, setup.wx).toLowerCase()})` : 'Best lap'; $('clear').hidden = !(b && b.t);
}
function openSetup() { show('setup'); renderBest(); pickTrack(menuTrack, true); renderLiv(); }
function pause() { if (state !== 'drive') return; $('pinfo').textContent = `${TR.name}, ${nameOf(WXS, setup.wx).toLowerCase()}`; show('pause'); }
function resume() { show('drive'); startAudio(); last = performance.now(); }
// after the chosen number of laps
function results() {
  const L = session.laps, ok = L.filter(l => l.valid), f = ok.length ? Math.min(...ok.map(l => l.t)) : null; $('rtrack').textContent = `${TR.name}, ${nameOf(WXS, setup.wx).toLowerCase()}`; $('rbest').textContent = f ? fmt(f) : 'No valid lap'; $('rnew').hidden = !session.pb; $('rtot').textContent = fmt(L.reduce((a, l) => a + l.t, 0));
  $('rrows').innerHTML = L.map((l, i) => `<tr class="${!l.valid ? 'bad' : l.t === f ? 'top' : ''}"><td>${i + 1}</td>${l.sec.map(s => `<td>${s == null ? '-' : s.toFixed(3)}</td>`).join('')}<td>${fmt(l.t)}${l.valid ? '' : ' <span>deleted</span>'}</td></tr>`).join(''); renderBest(); show('results');
}
// keyboard and gamepad in the menus
function menuKey(code, e) {
  const btn = document.activeElement && document.activeElement.closest('button:not(.tk)');
  if (!$('help').hidden) { if (code === 'Escape' || (code === 'Enter' && !btn)) { e.preventDefault(); $('help').hidden = true; } return; }
  if (code === 'KeyM') return toggleMute();
  if (state === 'home') { if (code === 'Enter' && !btn) { e.preventDefault(); openSetup(); } }
  else if (state === 'setup') { const cols = getComputedStyle($('list')).gridTemplateColumns.split(' ').length, d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[code]; if (d) { e.preventDefault(); pickTrack((menuTrack + d + TRACKS.length) % TRACKS.length, true); if (document.activeElement) document.activeElement.blur(); } else if (code === 'Enter' && !btn) { e.preventDefault(); drive(); } else if (code === 'Escape') show('home'); }
  else if (state === 'pause') { if (code === 'Escape' || code === 'KeyP' || (code === 'Enter' && !btn)) { e.preventDefault(); resume(); } }
  else if (state === 'results') { if (code === 'Enter' && !btn) { e.preventDefault(); drive(); } else if (code === 'Escape') openSetup(); }
}
const NOEV = { preventDefault() {} };
