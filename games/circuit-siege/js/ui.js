'use strict';
/* Circuit Siege: menus, HUD, input, saving and the main loop. */
const $ = s => document.getElementById(s), KEY = 'circuitsiege_save_v2';
const SAVE = Object.assign({ stars: {}, best: {}, tech: {}, seen: {}, run: null, set: { sfx: 80, music: 50, mute: false, nums: true, calm: false, auto: false } }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || old(); } catch (e) { return {}; } })());
// players keep the stars they earned in the first version
function old() { const o = JSON.parse(localStorage.getItem('circuitsiege_save_v1')); return o ? { stars: o.stars || {}, best: o.endless || {} } : {}; }
function save() { try { localStorage.setItem(KEY, JSON.stringify(SAVE)); } catch (e) { /* storage blocked: play on */ } }
const SND = makeAudio({
  pulse: { gap: .05, s: [['t', 0, 'square', 900, 380, .07, .1]] }, arc: { gap: .07, s: [['n', 0, 3200, 1.2, .1, .4], ['t', 0, 'sawtooth', 1500, 240, .1, .1]] }, lob: { s: [['t', 0, 'sine', 210, 90, .16, .5], ['n', 0, 500, 1, .08, .3]] },
  boom: { gap: .06, s: [['t', 0, 'sine', 130, 38, .3, .8], ['n', 0, 420, .6, .26, .7, 'lowpass']] }, rail: { s: [['t', 0, 'sawtooth', 1900, 90, .26, .28], ['n', 0, 2600, .8, .2, .4]] }, die: { gap: .05, s: [['t', 0, 'square', 520, 130, .1, .13]] },
  build: { s: [['t', 0, 'triangle', 300, 300, .07, .4], ['t', .07, 'triangle', 600, 600, .12, .4]] }, up: { s: [['t', 0, 'triangle', 440, 440, .08, .35], ['t', .07, 'triangle', 660, 660, .08, .35], ['t', .14, 'triangle', 880, 880, .18, .35]] }, sell: { s: [['t', 0, 'triangle', 700, 250, .2, .35]] },
  flip: { s: [['t', 0, 'square', 180, 180, .04, .3], ['n', 0, 1800, 2, .05, .6], ['t', .06, 'square', 360, 360, .07, .25]] }, surge: { s: [['n', 0, 1200, .5, .6, .9], ['t', 0, 'sawtooth', 80, 40, .6, .6], ['t', 0, 'square', 2200, 90, .35, .2]] }, leak: { s: [['t', 0, 'sawtooth', 220, 70, .4, .5], ['t', .05, 'square', 160, 60, .4, .3]] },
  wave: { s: [['t', 0, 'square', 330, 330, .1, .2], ['t', .1, 'square', 495, 495, .18, .2]] }, clear: { s: [['t', 0, 'triangle', 523, 523, .1, .35], ['t', .09, 'triangle', 659, 659, .1, .35], ['t', .18, 'triangle', 784, 784, .25, .35]] }, boss: { s: [['t', 0, 'sawtooth', 70, 55, .9, .7], ['t', 0, 'sawtooth', 74, 58, .9, .7], ['t', .5, 'square', 110, 50, .6, .3]] },
  oc: { s: [['t', 0, 'sawtooth', 200, 1200, .25, .25]] }, emp: { s: [['n', 0, 300, .8, .5, .8], ['t', 0, 'sine', 900, 60, .5, .4]] }, click: { s: [['t', 0, 'triangle', 640, 500, .04, .25]] }, no: { s: [['t', 0, 'square', 160, 130, .12, .2]] },
  win: { s: [['t', 0, 'triangle', 523, 523, .15, .4], ['t', .14, 'triangle', 659, 659, .15, .4], ['t', .28, 'triangle', 784, 784, .15, .4], ['t', .42, 'triangle', 1047, 1047, .5, .45]] }, lose: { s: [['t', 0, 'sawtooth', 300, 280, .25, .3], ['t', .25, 'sawtooth', 220, 200, .25, .3], ['t', .5, 'sawtooth', 150, 60, .8, .35]] }
}, { bpm: 112, hold: 2, chords: [[45, 52, 57, 60], [41, 48, 53, 57], [48, 52, 55, 60], [43, 50, 55, 59]], bass: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 13, 0, 0], arp: [0, -1, 2, -1, 3, -1, 2, 1, -1, 2, -1, 3, 4, -1, 3, -1], kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1], hat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], lead: [2, -1, -1, 3, -1, -1, 2, -1, 1, -1, -1, -1, 0, -1, 1, -1] });
function applySet() { const s = SAVE.set; SND.vol.sfx = s.sfx / 100; SND.vol.music = s.music / 100; SND.vol.mute = s.mute; SND.apply(); V.reduce = s.calm; }

const ui = { arm: null, sel: null, hover: null, hoverRelay: null, surge: false }, S = { mode: 'title', speed: 1, paused: false, sig: '', shownOver: false };
const starCount = () => Object.values(SAVE.stars).reduce((a, s) => a + (s.normal || 0) + (s.hard || 0), 0), spent = () => TECH.reduce((a, t) => a + t.costs.slice(0, SAVE.tech[t.id] || 0).reduce((x, y) => x + y, 0), 0);
const starTxt = n => '<span class="stars">' + '★'.repeat(n) + '<i>' + '★'.repeat(3 - n) + '</i></span>';
const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : String(Math.floor(n));

/* ---------- menus ---------- */
function show(id) { for (const k of ['title', 'maps', 'tech']) $(k).hidden = k !== id; $('hud').hidden = id !== null; if (id) S.mode = id; if (id === 'title') { const r = SAVE.run; $('tcont').hidden = !r; if (r) $('tcont').textContent = 'Continue, wave ' + (r.wave + 1); } }
let pickMap = 0;
function mapsScreen() {
  show('maps'); const open = i => i < 2 || (SAVE.stars[i - 1] && (SAVE.stars[i - 1].normal || SAVE.stars[i - 1].hard)) || (SAVE.stars[i - 2] && SAVE.stars[i - 2].normal) || SAVE.stars[i];
  if (!mapsScreen.t) mapsScreen.t = MAPS.map((m, i) => V.thumb(i)); let last = 0; MAPS.forEach((m, i) => { if (open(i)) last = i; }); if (!mapsScreen.once) { pickMap = MAPS.findIndex((m, i) => open(i) && !(SAVE.stars[i] || {}).normal); if (pickMap < 0) pickMap = last; mapsScreen.once = 1; }
  const draw = () => { const s = SAVE.stars[pickMap] || {}; $('maps').innerHTML = `<div class="head"><button class="sq" data-b="title" aria-label="Back">&#8592;</button><h2>Choose a board</h2><span class="stars">★ ${starCount()}</span></div><div class="grid">${MAPS.map((m, i) => `<button class="map ${i === pickMap ? 'on' : ''}" data-m="${i}" ${open(i) ? '' : 'disabled'}><img src="${mapsScreen.t[i]}" alt=""><div><b>${m.name}</b> ${open(i) ? '' : '&#128274;'}<small>${open(i) ? m.desc : 'Beat an earlier board to unlock.'}</small>${starTxt((SAVE.stars[i] || {}).normal || 0)}</div></button>`).join('')}</div><div id="mgo"><button class="big pri" data-d="normal">Normal<small>20 waves ${'★'.repeat(s.normal || 0)}</small></button><button class="big" data-d="hard" ${s.normal ? '' : 'disabled style="opacity:.5"'}>Hard<small>${s.normal ? 'Tougher, 3 more stars ' + '★'.repeat(s.hard || 0) : 'Beat Normal first'}</small></button><button class="big" data-d="endless" ${s.normal ? '' : 'disabled style="opacity:.5"'}>Endless<small>${s.normal ? 'Best wave ' + (SAVE.best[pickMap] || 0) : 'Beat Normal first'}</small></button></div>`; };
  draw(); $('maps').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; SND.play('click'); if (b.dataset.b) show('title'); else if (b.dataset.m) { pickMap = +b.dataset.m; const y = $('maps').scrollTop; draw(); $('maps').scrollTop = y; } else if (b.dataset.d) begin(pickMap, b.dataset.d); };
}
function techScreen() {
  show('tech'); const draw = () => { const left = starCount() - spent(); $('tech').innerHTML = `<div class="head"><button class="sq" data-b="1" aria-label="Back">&#8592;</button><h2>Firmware</h2><span class="stars">★ ${left} to spend</span></div><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(250px,1fr))">${TECH.map(t => { const r = SAVE.tech[t.id] || 0, c = t.costs[r]; return `<button class="tech" data-t="${t.id}" ${c == null || c > left ? 'disabled' : ''}><span class="c">${c == null ? 'MAX' : '★ ' + c}</span><b>${t.name}</b><small>${t.desc}</small><span class="pips">${t.costs.map((_, i) => `<i class="${i < r ? 'f' : ''}"></i>`).join('')}</span></button>`; }).join('')}</div><p style="margin-top:16px"><button class="big" data-r="1" style="font-size:13px">Refund everything</button></p>`; };
  draw(); $('tech').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.b) return show('title'); if (b.dataset.r) SAVE.tech = {}; else SAVE.tech[b.dataset.t] = (SAVE.tech[b.dataset.t] || 0) + 1; SND.play('up'); save(); draw(); };
}
function dialog(html, on) { $('dlg').innerHTML = `<div class="card">${html}</div>`; $('dlg').hidden = false; const f = $('dlg').querySelector('button'); if (f) f.focus({ preventScroll: true }); $('dlg').onclick = e => { const b = e.target.closest('button[data-a]'); if (b) { SND.play('click'); on(b.dataset.a); } }; }
const closeDlg = () => { $('dlg').hidden = true; };
function helpHtml() { return `<div id="help"><h2>How to play</h2><ul><li><b>Build</b> parts beside the track. Gold corners mark power pads: +25% damage there.</li><li><b>Link</b> different parts by putting them edge to edge. Each one shares its trait with its neighbours. A Pulse LED next to a Heater sets viruses on fire.</li><li><b>Relays</b> are the round switches on the track. Blue ones change the route. Pink ones send viruses back round for a few seconds.</li><li><b>Overclock</b> a tower to make it fire 2.5 times faster for 5 seconds. Then it has to cool down.</li><li><b>Surge</b> charges up as you delete viruses. Aim it anywhere.</li><li><b>Keys:</b> 1 to 8 build, Space next wave, R T Y relays, Q surge, F overclock, U upgrade, X sell, Tab speed.</li></ul></div>`; }
function help(back) { dialog(helpHtml() + '<button class="big pri" data-a="x" style="width:100%">Got it</button>', () => { closeDlg(); if (back) back(); }); }
function settings(back) {
  const s = SAVE.set, chk = (k, l) => `<label class="o"><span>${l}</span><input type="checkbox" data-k="${k}" ${s[k] ? 'checked' : ''}></label>`;
  dialog(`<h2>Settings</h2><label class="o"><span>Sound effects</span><input type="range" data-k="sfx" value="${s.sfx}"></label><label class="o"><span>Music</span><input type="range" data-k="music" value="${s.music}"></label>${chk('mute', 'Mute everything')}${chk('nums', 'Damage numbers')}${chk('calm', 'Fewer effects, no screen shake')}${chk('auto', 'Start waves automatically')}<button class="big pri" data-a="x" style="width:100%;margin-top:12px">Done</button>`, () => { closeDlg(); save(); if (back) back(); });
  $('dlg').oninput = e => { const k = e.target.dataset.k; if (k) { s[k] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value; applySet(); } };
}
function pause() {
  if (S.mode !== 'game' || G.over || !$('patch').hidden) return; S.paused = true;
  dialog(`<h2>Paused</h2><div class="menu" style="width:100%"><button class="big pri" data-a="go">Resume</button><button class="big" data-a="help">How to play</button><button class="big" data-a="set">Settings</button><button class="big" data-a="again">Restart board</button><button class="big" data-a="quit">Quit to menu</button></div>${G.phase === 'wave' && SAVE.run ? '<p style="margin-top:12px;color:var(--dim)">If you quit now you can continue from the start of this wave.</p>' : ''}`, a => { if (a === 'go') { closeDlg(); S.paused = false; } else if (a === 'help') help(pause); else if (a === 'set') settings(pause); else if (a === 'again') { closeDlg(); begin(G.map, G.diff); } else { closeDlg(); quit(); } });
}
function quit() { ui.sel = ui.arm = null; $('info').hidden = true; $('boss').hidden = true; SND.heat = 0; show('title'); demo(); }

/* ---------- a run ---------- */
function enter() {
  S.mode = 'game'; S.paused = false; S.shownOver = false; S.sig = ''; ui.arm = ui.sel = null; ui.surge = false; show(null); $('info').hidden = true; $('patch').hidden = true; $('toast').innerHTML = ''; nums.forEach(n => { n.t = 0; n.el.hidden = true; }); layout(); V.load(G.board); buildBar(); SND.heat = .3; if (G.offer) patchScreen();
}
function begin(map, diff) { newGame(map, diff, SAVE.tech); SAVE.run = null; save(); enter(); if (!SAVE.seen.help) { SAVE.seen.help = 1; save(); S.paused = true; help(() => { S.paused = false; tips(); }); } else tips(); }
function tips() { if (G.map === 0 && !G.wave && !G.towers.length) toast('Pick a part below, then tap a square beside the gold track.', 0, 7000); else if (Object.keys(G.board.relays).length && !G.wave) toast(Object.values(G.board.relays).some(r => r.loop) ? 'Pink relay: tap it when viruses are about to reach it, and they go round again.' : 'Blue relay: tap it to switch the track. The arrows show the route.', 0, 6500); }
function resume() { restore(SAVE.run, SAVE.tech); enter(); }
function toast(t, bad, ms = 2600) { const d = document.createElement('div'); d.textContent = t; if (bad) d.className = 'bad'; const b = $('toast'); b.append(d); while (b.children.length > 3) b.firstChild.remove(); setTimeout(() => d.remove(), ms); }
function patchScreen() {
  ui.arm = null; $('patch').hidden = false; $('patch').innerHTML = `<h1>Install a patch</h1><p>It lasts for the rest of this board.</p><div class="grid">${G.offer.map((id, i) => { const p = PATCHES.find(q => q.id === id); return `<button class="pt" data-p="${id}"><b>${p.n}</b>${p.d}</button>`; }).join('')}</div>`;
  $('patch').onclick = e => { const b = e.target.closest('[data-p]'); if (b) { takePatch(b.dataset.p); $('patch').hidden = true; SND.play('up'); keep(); } };
}
function keep() { const s = snapshot(); if (s) { SAVE.run = s; save(); } }
function finish() {
  $('toast').innerHTML = '';   S.shownOver = true; const win = G.over === 'win', st = starsFor(), m = G.map; SAVE.run = null; SND.play(win ? 'win' : 'lose'); SND.heat = 0;
  if (G.endless) SAVE.best[m] = Math.max(SAVE.best[m] || 0, G.wave - 1); else if (win) { const o = SAVE.stars[m] = SAVE.stars[m] || {}; o[G.diff] = Math.max(o[G.diff] || 0, st); } save();
  const top = Object.entries(G.stats.dmg).sort((a, b) => b[1] - a[1])[0];
  dialog(`<h2>${win ? 'Core secured' : G.endless ? 'Core lost on wave ' + G.wave : 'The core went dark'}</h2>${win ? `<div style="font-size:40px;line-height:1">${starTxt(st)}</div>` : `<p style="color:var(--dim)">${G.endless ? 'Best: wave ' + SAVE.best[m] : 'You reached wave ' + G.wave + ' of ' + WAVES + '. Try putting different parts side by side so they link.'}</p>`}<div class="res"><span>Viruses deleted</span><b>${fmt(G.stats.kills)}</b><span>Got through</span><b>${G.stats.leaks}</b><span>Credits earned</span><b>${fmt(G.stats.earned)}</b><span>Best part</span><b>${top ? TOWERS[top[0]].name : 'None'}</b></div><div class="menu" style="width:100%">${win && m < MAPS.length - 1 ? '<button class="big pri" data-a="next">Next board</button>' : ''}<button class="big ${win ? '' : 'pri'}" data-a="again">Play again</button><button class="big" data-a="maps">Boards</button></div>`, a => { closeDlg(); if (a === 'next') { pickMap = m + 1; begin(m + 1, 'normal'); } else if (a === 'again') begin(m, G.diff); else { quit(); mapsScreen(); } });
}

/* ---------- HUD ---------- */
function buildBar() {
  $('bar').innerHTML = TORDER.map((k, i) => `<button class="tw" data-k="${k}" title="${TOWERS[k].name}: ${TOWERS[k].desc} Link: ${TOWERS[k].link}."><kbd>${i + 1}</kbd><img src="${V.icons[k]}" alt="${TOWERS[k].name}"><span class="num">${TOWERS[k].cost}</span></button>`).join('') + '<button class="act" id="surge" title="Surge (Q)">Surge<small></small><i></i></button><button class="act" id="go"></button>';
  $('rel').innerHTML = Object.values(G.board.relays).map((r, i) => `<button class="act ${r.loop ? 'loop' : ''}" data-r="${r.id}">${r.loop ? 'Loop back' : 'Switch track'}<small>Key ${'RTY'[i]}</small><i></i></button>`).join('');
}
function txt(el, s) { if (el._t !== s) { el._t = s; el.textContent = s; } }
function hud() {
  txt($('hp').lastElementChild, String(G.hp)); txt($('cr').lastElementChild, fmt(G.credits)); txt($('wv').lastElementChild, 'Wave ' + G.wave + (G.endless ? '' : '/' + WAVES));
  const more = G.endless || G.wave < WAVES, sig = G.wave + '|' + G.map; if (S.sig !== sig) { S.sig = sig; const n = more ? genWave(G.map, G.wave + 1, G.diff) : []; $('next').hidden = !n.length; $('next').innerHTML = '<small>Next</small>' + n.map(g => `<span title="${FOES[g.k].name}: ${FOES[g.k].desc}"><img src="${V.icons[g.k]}" alt="${FOES[g.k].name}">${g.n}</span>`).join(''); }
  for (const b of $('bar').querySelectorAll('.tw')) { const k = b.dataset.k; b.classList.toggle('poor', G.credits < TOWERS[k].cost); b.classList.toggle('on', ui.arm === k); }
  const go = $('go'), busy = G.queue.length > 0; go.disabled = busy || !more; const lab = !more ? 'Last wave' : busy ? 'Incoming' : G.phase === 'build' ? (G.wave ? 'Next wave' : 'Start') : 'Send early', sub = busy || !more ? 'Hold on' : G.phase === 'build' ? 'Space' : '+' + Math.round(12 + G.wave * 3) + ' credits'; if (go._t !== lab + sub) { go._t = lab + sub; go.innerHTML = lab + `<small>${sub}</small>`; }
  const su = $('surge'); su.classList.toggle('ready', G.surge >= 100); su.classList.toggle('on', ui.surge); su.lastElementChild.style.transform = `scaleX(${G.surge / 100})`; txt(su.querySelector('small'), G.surge >= 100 ? 'Ready' : Math.floor(G.surge) + '%');
  for (const b of $('rel').children) { const r = G.board.relays[b.dataset.r]; b.classList.toggle('cd', r.cd > 0); b.lastElementChild.style.transform = `scaleX(${r.cd > 0 ? 1 - r.cd / r.max : 1})`; }
  const bs = G.foes.find(e => e.F.boss); $('boss').hidden = !bs; if (bs) { txt($('boss').firstElementChild, bs.F.name); $('boss').querySelector('b').style.transform = `scaleX(${clamp((bs.hp + bs.sh) / (bs.max + bs.shMax), 0, 1)})`; }
  if (ui.sel) info(false);
}
const LTXT = { rate: 'fires faster', burn: 'sets fire', chill: 'chills', chain: 'arcs to another', splash: 'splashes', dmg: 'more damage', range: 'more range', pay: 'kills pay more' };
function info(force) {
  const t = ui.sel, el = $('info'); if (!t || !G.towers.includes(t)) { ui.sel = null; el.hidden = true; return; } const T = TOWERS[t.k], s = statsOf(t), c = upCost(t, 0), oc = t.k === 'miner' ? '' : t.oc > 0 ? 'Overclocked!' : t.hot > 0 ? 'Cooling down' : t.ocCd > 0 ? 'Overclock in ' + Math.ceil(t.ocCd) + 's' : 'Overclock';
  const sig = [t.id, t.lv, t.sp, t.mode, oc, G.credits >= c, G.credits >= upCost(t, 1), sellValue(t), t.pals.map(p => p.id + p.lv).join(), Object.keys(G.patches).length].join('|'); if (!force && info.s === sig) { const k = $('ikl'); if (k) txt(k, fmt(t.dmg)); return; } info.s = sig;
  const nx = t.lv < 3 ? T.lv[t.lv] : null, rows = []; const row = (l, v, n) => rows.push(`<span>${l}</span><b>${v}${n != null ? ` <em>&rarr; ${n}</em>` : ''}</b>`), r1 = v => Math.round(v * 10) / 10;
  if (s.dmg) row('Damage', r1(s.dmg * t.mul), nx && r1(nx.dmg * t.mul)); if (s.dps) row('Damage per second', r1(s.dps * t.mul), nx && r1(nx.dps * t.mul)); if (s.rate) row('Shots per second', r1(s.rate * t.spd), nx && r1(nx.rate * t.spd)); if (s.slow) row('Slow', Math.round(s.slow * 100) + '%', nx && Math.round(nx.slow * 100) + '%'); if (s.chain) row('Jumps', s.chain, nx && nx.chain); if (s.pay) row('Pays each wave', s.pay, nx && nx.pay); if (s.range) row('Range', r1(t.range), nx && r1(t.range + nx.range - s.range)); if (t.k !== 'miner') rows.push(`<span>Total damage</span><b id="ikl">${fmt(t.dmg)}</b>`);
  const ls = Object.keys(t.link).filter(k => t.k !== 'miner' || k === 'rate' || k === 'dmg');
  el.innerHTML = `<h2>${t.lv === 4 ? T.spec[t.sp].name : T.name}<button data-a="close" aria-label="Close">&times;</button></h2><p>${t.lv === 4 ? T.spec[t.sp].desc : T.desc}</p><div class="st">${rows.join('')}</div><div class="lk"><b>${ls.length ? 'Linked: ' + ls.map(k => LTXT[k]).join(', ') : 'Not linked yet'}</b>${ls.length ? '' : 'Put a different part next to it. '}Gives: ${T.link}.</div>${t.pad ? '<div class="lk">On a power pad: +25% output.</div>' : ''}` +
    (t.lv < 3 ? `<button class="btn pri" data-a="up" ${G.credits < c ? 'disabled' : ''}><span class="c">${c}</span>Upgrade to level ${t.lv + 1}</button>` : t.lv === 3 ? T.spec.map((p, i) => `<button class="btn pri" data-a="sp${i}" ${G.credits < upCost(t, i) ? 'disabled' : ''}><span class="c">${upCost(t, i)}</span>${p.name}<small>${p.desc}</small></button>`).join('') : '') +
    (oc ? `<button class="btn" data-a="oc" ${oc === 'Overclock' ? '' : 'disabled'}>${oc}</button>` : '') + `<div class="row">${['miner', 'burn', 'cryo'].includes(t.k) ? '' : `<button class="btn" data-a="mode">Aim: ${t.mode}</button>`}<button class="btn" data-a="sell">Sell ${sellValue(t)}</button></div>`;
  el.classList.toggle('lft', V.screen(t.x, t.y)[0] > innerWidth * .56); el.hidden = false;
}
function act(a) {
  const t = ui.sel; if (!t) return; if (a === 'close') { ui.sel = null; $('info').hidden = true; return; }
  if (a === 'up' && t.lv < 3 || a.startsWith('sp')) { if (!upgrade(t, a === 'up' ? null : +a[2])) SND.play('no'); } else if (a === 'oc') { if (!overclock(t)) SND.play('no'); } else if (a === 'mode') { t.mode = TARGETS[(TARGETS.indexOf(t.mode) + 1) % 4]; SND.play('click'); } else if (a === 'sell') { sell(t); ui.sel = null; } info(true); if (G.phase === 'build') keep();
}
/* damage numbers: a small fixed set of elements */
const nums = Array.from({ length: 26 }, () => { const el = document.createElement('b'); el.hidden = true; $('nums').append(el); return { el, t: 0 }; }); let ni = 0;
function num(x, y, s, col, big) { const n = nums[ni = (ni + 1) % nums.length], [px, py] = V.screen(x, y, .9); n.x = px + (Math.random() - .5) * 18; n.y = py; n.t = .7; n.el.hidden = false; n.el.textContent = s; n.el.style.color = col; n.el.style.fontSize = big ? '20px' : '13px'; }
function stepNums(dt) { for (const n of nums) if (n.t > 0) { n.t -= dt; if (n.t <= 0) n.el.hidden = true; else { n.y -= dt * 42; n.el.style.transform = `translate(${n.x | 0}px,${n.y | 0}px) translateX(-50%)`; n.el.style.opacity = Math.min(1, n.t * 3); } } }
function events() {
  const game = S.mode === 'game';
  for (const e of G.ev) {
    V.event(e); if (!game) continue;
    switch (e.t) {
      case 'num': if (SAVE.set.nums && (e.crit || e.n >= 25 || Math.random() < .3)) num(e.x, e.y, fmt(e.n), e.crit ? '#ffe45e' : '#fff', e.crit); break;
      case 'coin': num(e.x, e.y, '+' + e.p, '#ffd75e', 1); break;
      case 'die': SND.play('die', FOES[e.k].boss ? .4 : .7 + 8 / (10 + FOES[e.k].hp)); if (FOES[e.k].boss) SND.play('boom', .6, 1.4); break;
      case 'zap': SND.play('arc'); break; case 'lob': SND.play('lob'); break; case 'boom': SND.play('boom'); break; case 'rail': SND.play('rail', e.big ? .6 : 1); break; case 'surge': SND.play('surge'); break;
      case 'build': case 'up': case 'sell': case 'flip': case 'oc': case 'emp': SND.play(e.t); break;
      case 'leak': SND.play('leak'); $('hp').classList.remove('hurt'); void $('hp').offsetWidth; $('hp').classList.add('hurt'); break;
      case 'wave': { SND.play('wave'); SND.heat = G.wave % 10 === 0 ? 1 : .35 + Math.min(.5, G.wave * .03); if (e.bonus) toast('Sent early: +' + e.bonus + ' credits'); for (const g of genWave(G.map, G.wave, G.diff)) if (!SAVE.seen[g.k] && !g.k.startsWith('boss')) { SAVE.seen[g.k] = 1; toast(FOES[g.k].name + ': ' + FOES[g.k].desc, 0, 5200); } break; }
      case 'boss': SND.play('boss'); toast(FOES[e.k].name + '. ' + FOES[e.k].desc, 1, 5000); break;
      case 'clear': SND.play('clear'); toast('Wave clear: +' + e.pay + ' credits'); SND.heat = .3; if (G.offer) patchScreen(); keep(); break;
    }
  } G.ev.length = 0;
}
/* ---------- input ---------- */
function relayAt(p) { if (!p) return null; for (const id in G.board.relays) { const r = G.board.relays[id]; if (Math.hypot(p.x - r.x, p.y - r.y) < .75) return id; } return null; }
function armTower(k) { ui.surge = false; ui.sel = null; $('info').hidden = true; if (ui.arm === k) { ui.arm = null; return; } if (G.credits < TOWERS[k].cost) { SND.play('no'); toast('You need ' + TOWERS[k].cost + ' credits for the ' + TOWERS[k].name + '.', 1, 1500); return; } ui.arm = k; SND.play('click'); if (!SAVE.seen['t' + k]) { SAVE.seen['t' + k] = 1; toast(TOWERS[k].name + ': ' + TOWERS[k].desc, 0, 4500); } }
function tap(p, shift) {
  if (!p) return; if (ui.surge) { if (surge(p.x, p.y)) ui.surge = false; return; }
  const r = relayAt(p); if (r && !ui.arm) { if (!flip(G.board.relays[r])) SND.play('no'); return; }
  const inside = p.cx >= 0 && p.cy >= 0 && p.cx < GW && p.cy < GH, t = inside && G.at[p.cy * GW + p.cx]; if (t) { ui.arm = null; ui.sel = t; SND.play('click'); info(true); return; }
  if (ui.arm) { const n = build(ui.arm, p.cx, p.cy); if (!n) { SND.play('no'); if (!canBuild(p.cx, p.cy)) toast('You can\'t build there.', 1, 1200); return; } if (n.pals.length && !SAVE.seen.link) { SAVE.seen.link = 1; toast('Linked! These two now share their traits.', 0, 4000); } if (G.credits < TOWERS[ui.arm].cost || (!shift && touch)) ui.arm = null; if (G.phase === 'build') keep(); return; }
  ui.sel = null; $('info').hidden = true;
}
let touch = false, down = null; const cv = $('c'), playing = () => S.mode === 'game' && !S.paused && !G.over && $('patch').hidden;
cv.addEventListener('pointermove', e => { if (!playing()) return; ui.hover = V.pickCell(e.clientX, e.clientY); ui.hoverRelay = ui.arm ? null : relayAt(ui.hover); const h = ui.hover; cv.style.cursor = ui.hoverRelay || (h && G.at[h.cy * GW + h.cx]) ? 'pointer' : 'default'; });
cv.addEventListener('pointerdown', e => { if (!playing()) return; touch = e.pointerType === 'touch'; ui.hover = V.pickCell(e.clientX, e.clientY); if (e.button === 2) { ui.arm = null; ui.surge = false; ui.sel = null; $('info').hidden = true; return; } down = 1; });
cv.addEventListener('pointerup', e => { if (!playing() || !down) return; down = null; ui.hover = V.pickCell(e.clientX, e.clientY); tap(ui.hover, e.shiftKey); if (touch) ui.hover = null; });
addEventListener('contextmenu', e => e.preventDefault());
$('bar').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !playing()) return; b.blur(); if (b.dataset.k) armTower(b.dataset.k); else if (b.id === 'surge') armSurge(); else if (b.id === 'go') next(); });
$('rel').addEventListener('click', e => { const b = e.target.closest('button'); if (b && playing()) { b.blur(); if (!flip(G.board.relays[b.dataset.r])) SND.play('no'); } });
$('info').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled && playing()) act(b.dataset.a); });
function armSurge() { if (G.surge < 100) { SND.play('no'); toast('Surge charges as you delete viruses.', 0, 1500); return; } ui.arm = null; ui.surge = !ui.surge; if (ui.surge) toast('Tap where the Surge should strike.', 0, 1800); }
function next() { ui.sel = null; $('info').hidden = true; startWave(); }
function speed() { S.speed = S.speed % 3 + 1; txt($('spd'), S.speed + 'x'); }
$('spd').onclick = () => { speed(); $('spd').blur(); }; $('pause').onclick = pause;
addEventListener('keydown', e => {
  if (!$('dlg').hidden) { if (e.key === 'Escape' && S.paused && $('dlg').querySelector('[data-a=go]')) { closeDlg(); S.paused = false; } return; } if (!playing()) return; const k = e.key.toLowerCase();
  if (k >= '1' && k <= '8') armTower(TORDER[k - 1]); else if (k === ' ') { e.preventDefault(); if (!e.repeat) next(); } else if (k === 'escape') { if (ui.arm || ui.sel || ui.surge) { ui.arm = ui.sel = null; ui.surge = false; $('info').hidden = true; } else pause(); } else if (k === 'p') pause(); else if (k === 'tab') { e.preventDefault(); speed(); } else if (k === 'q') armSurge();
  else if ('rty'.includes(k)) { const r = Object.values(G.board.relays)['rty'.indexOf(k)]; if (r && !flip(r)) SND.play('no'); } else if (k === 'f') { const h = ui.hover, t = ui.sel || (h && G.at[h.cy * GW + h.cx]); if (t && !overclock(t)) SND.play('no'); } else if (k === 'u' && ui.sel) act('up'); else if (k === 'x' && ui.sel) act('sell');
});
$('tplay').onclick = () => { SND.play('click'); mapsScreen(); }; $('tcont').onclick = resume; $('ttech').onclick = techScreen; $('thelp').onclick = () => help(); $('tset').onclick = () => settings();
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

/* ---------- title: a board playing itself ---------- */
function demo() {
  newGame(2, 'normal'); G.credits = 1e5; for (const [k, x, y, u] of [['prism', 5, 3, 3], ['pulse', 6, 3, 2], ['arc', 7, 3, 2], ['burn', 8, 3, 1], ['cryo', 11, 4, 2], ['mortar', 8, 6, 2], ['rail', 12, 3, 2], ['pulse', 5, 6, 3], ['burn', 6, 6, 2], ['arc', 11, 6, 3], ['miner', 12, 6, 2]]) { const t = build(k, x, y); if (t) for (let i = 1; i < u; i++) upgrade(t); } G.wave = 4; G.ev = []; V.pad = innerWidth > 900 ? { l: innerWidth * .4, r: 14, t: 30, b: 20 } : { l: 6, r: 6, t: 10, b: innerHeight * .6 }; V.load(G.board); }
function layout() { const s = innerWidth <= 600; V.pad = s ? { l: 6, r: 6, t: 60, b: 210 } : { l: 10, r: 10, t: innerHeight < 520 ? 50 : 60, b: innerHeight < 520 ? 68 : innerWidth < 820 ? 80 : 102 }; }
addEventListener('resize', () => { V.resize(); if (S.mode === 'game') layout(); });

/* ---------- loop ---------- */
let lastT = 0, acc = 0, slow = 0, good = 0;
function frame(now) {
  requestAnimationFrame(frame); let dt = Math.min(.1, (now - lastT) / 1000 || .016); lastT = now; if (document.hidden) return; const game = S.mode === 'game', run = game ? playing() : true;
  if (!$('maps').hidden || !$('tech').hidden) return;
  // drop resolution on slow machines, never below what is readable
  if (run) { slow = slow * .97 + dt * .03; if (slow > .03) { good = 0; if (++bad > 70 && V.quality > 0) { V.setQuality(V.quality - 1); bad = 0; slow = .016; } } else bad = 0; }
  if (run) { acc += dt * (game ? S.speed : 1); let n = 0; while (acc >= DT && n++ < 14) { step(); acc -= DT; } if (n >= 14) acc = 0; if (!game) { if (G.phase === 'build') { G.offer = null; G.wave = 4; startWave(); } G.hp = 20; } else if (SAVE.set.auto && G.phase === 'build' && G.wave && !G.offer && !G.over && (S.wait = (S.wait || 0) + dt) > 3) { S.wait = 0; startWave(); } }
  events(); V.draw(game ? ui : {}, run ? dt : 0, now); stepNums(dt); if (game) { hud(); if (G.over && !S.shownOver) finish(); }
}
let bad = 0;
try { V.init(cv); applySet(); V.makeIcons(); demo(); show('title'); SND.music(true); requestAnimationFrame(frame); }
catch (e) { console.error(e); $('title').querySelector('p').textContent = 'This game needs 3D graphics (WebGL), and this browser has it turned off. Try another browser, or turn on hardware acceleration in its settings.'; $('title').querySelector('.menu').hidden = true; }
