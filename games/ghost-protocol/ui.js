/* gadget icons drawn in code (also used for DOM via dataURL) */
function drawGadgetIcon(ctx, id, x, y, s) {
  const c = GADGETS[id] ? GADGETS[id].color : '#2bc4ff';
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 32, s / 32);
  ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  switch (id) {
    case 'emp': ctx.beginPath(); ctx.arc(0, 2, 9, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.moveTo(2, -6); ctx.lineTo(-3, 3); ctx.lineTo(2, 3); ctx.lineTo(-2, 11); ctx.stroke(); ctx.fillRect(-3, -12, 6, 4); break;
    case 'decoy': ctx.beginPath(); ctx.arc(-4, 0, 6, 0, TAU); ctx.fill(); for (let k = 1; k <= 2; k++) { ctx.beginPath(); ctx.arc(-4, 0, 6 + k * 6, -0.7, 0.7); ctx.stroke(); } break;
    case 'smoke': for (const [a, b, r] of [[-6, 3, 7], [4, 4, 8], [0, -5, 8], [9, -3, 5]]) { ctx.beginPath(); ctx.arc(a, b, r, 0, TAU); ctx.stroke(); } break;
    case 'dart': ctx.beginPath(); ctx.moveTo(-12, 10); ctx.lineTo(8, -8); ctx.stroke(); ctx.beginPath(); ctx.moveTo(12, -12); ctx.lineTo(3, -9); ctx.lineTo(9, -3); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(-12, 10); ctx.lineTo(-13, 4); ctx.moveTo(-12, 10); ctx.lineTo(-6, 11); ctx.stroke(); break;
    case 'cloak': ctx.beginPath(); ctx.moveTo(-12, 0); ctx.quadraticCurveTo(0, -12, 12, 0); ctx.quadraticCurveTo(0, 12, -12, 0); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(-12, 12); ctx.lineTo(12, -12); ctx.stroke(); break;
    case 'lockpick': ctx.beginPath(); ctx.moveTo(-10, 10); ctx.lineTo(6, -6); ctx.lineTo(10, -6); ctx.moveTo(-10, 4); ctx.lineTo(4, -10); ctx.stroke(); break;
    case 'shoes': ctx.beginPath(); ctx.moveTo(-12, 6); ctx.lineTo(-12, -4); ctx.lineTo(-4, -4); ctx.lineTo(2, 2); ctx.lineTo(12, 4); ctx.lineTo(12, 8); ctx.closePath(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-8, 12); ctx.lineTo(10, 12); ctx.stroke(); break;
    case 'hack': ctx.strokeRect(-11, -9, 22, 16); ctx.beginPath(); ctx.moveTo(-5, -3); ctx.lineTo(-1, 0); ctx.lineTo(-5, 3); ctx.moveTo(1, 4); ctx.lineTo(6, 4); ctx.moveTo(-6, 11); ctx.lineTo(6, 11); ctx.stroke(); break;
    case 'slot3': for (let k = 0; k < 3; k++) ctx.strokeRect(-13 + k * 9, -4, 7, 8); ctx.fillRect(5, -4, 7, 8); break;
    case 'suit': ctx.beginPath(); ctx.arc(0, -6, 5, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-10, 12); ctx.quadraticCurveTo(-10, 0, 0, 0); ctx.quadraticCurveTo(10, 0, 10, 12); ctx.stroke(); break;
  }
  ctx.restore();
}
const IconURLs = {};
function buildIconURLs() {
  for (const id of [...GADGET_ORDER, 'lockpick', 'shoes', 'hack', 'slot3', 'suit']) {
    const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d');
    x.shadowColor = GADGETS[id] ? GADGETS[id].color : '#2bc4ff'; x.shadowBlur = 10;
    if (!GADGETS[id]) { x.save(); x.strokeStyle = '#2bc4ff'; x.restore(); }
    drawGadgetIcon(x, id, 48, 48, 70);
    IconURLs[id] = c.toDataURL();
  }
}
/* ============================================================
   UI — menus, screens, touch controls, main loop
   ============================================================ */
const App = { state: 'title', paused: false, lastLevel: null };
function toast(title, text, cls = '') {
  const box = $('toast');
  const maxN = 1;
  while (box.children.length >= maxN) box.removeChild(box.firstChild);
  const el = document.createElement('div');
  el.className = 'hint ' + cls; el.innerHTML = `<b>${esc(title)}</b>${esc(text)}`;
  box.appendChild(el);
  const life = Math.min(9000, 2800 + text.length * 45);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, life);
}
function clearToasts() { $('toast').innerHTML = ''; }
function setTouchMode(on) {
  if (save.settings.touch === 'on') on = true; else if (save.settings.touch === 'off') on = false;
  document.body.classList.toggle('touch', !!on);
}
function starStr(n, max = 3) { let s = ''; for (let i = 0; i < max; i++) s += i < n ? '★' : '<span class="off">★</span>'; return `<span class="stars">${s}</span>`; }

const UI = {
  root: null, focus: -1, back: null,
  init() { this.root = $('ui'); },
  show(html, cls = '', back = null) {
    this.root.innerHTML = `<div class="screen ${cls}">${html}</div>`;
    this.focus = -1; this.back = back;
    this.root.querySelectorAll('.btn,.card:not(.locked),.tab,.slot').forEach(b => {
      b.addEventListener('pointerenter', () => { if (!b.disabled) Audio.play('hover'); });
    });
  },
  hide() { this.root.innerHTML = ''; this.back = null; },
  bind(sel, fn) { this.root.querySelectorAll(sel).forEach(el => el.addEventListener('click', e => { if (el.disabled || el.classList.contains('locked')) { Audio.play('denied'); return; } Audio.play('click'); fn(el, e); })); },
  navKeys() {
    if (!this.root.firstChild || document.querySelector('.confirm-bg')) return;
    const items = [...this.root.querySelectorAll('.btn:not([disabled]),.card:not(.locked),.tab:not(.locked)')];
    if (!items.length) return;
    let moved = false;
    if (Input.hit('ArrowDown', 'ArrowRight', 'KeyS', 'KeyD')) { this.focus = (this.focus + 1) % items.length; moved = true; }
    if (Input.hit('ArrowUp', 'ArrowLeft', 'KeyW', 'KeyA')) { this.focus = (this.focus - 1 + items.length) % items.length; moved = true; }
    if (moved) { items.forEach(i => i.classList.remove('focus')); const el = items[this.focus]; el.classList.add('focus'); el.scrollIntoView({ block: 'nearest' }); Audio.play('hover'); }
    if (Input.hit('Enter', 'Space') && this.focus >= 0 && items[this.focus]) items[this.focus].click();
    if (Input.hit('Escape') && this.back) { Audio.play('back'); this.back(); }
  },

  /* ---------- title ---------- */
  title() {
    App.state = 'title'; document.body.classList.remove('playing'); document.body.classList.add('menu');
    startAttract();
    const stars = totalStars();
    this.show(`
      <div class="title"><h1 class="logo">GHOST<br>PROTOCOL</h1>
      <p class="tag">Sneak in. Crack the vault. Vanish.</p>
      <div class="menu">
        <button class="btn big primary" id="bPlay">Play</button>
        <button class="btn big" id="bHow">How to Play</button>
        <button class="btn big" id="bSet">Settings</button>
      </div>
      <div class="foot"><span class="cash">${fmtCash(save.cash)}</span><span>${starStr(1, 1)} ${stars} / 45</span><span>${save.stats.ghosts} ghost runs</span></div></div>`, 'clear');
    this.bind('#bPlay', () => { if (!save.seenHow) { save.seenHow = true; saveDirty = true; this.howto(() => this.jobs()); } else this.jobs(); });
    this.bind('#bSet', () => this.settings(() => this.title()));
    this.bind('#bHow', () => this.howto(() => this.title()));
  },

  /* ---------- job board ---------- */
  jobs(tab) {
    App.state = 'menu'; document.body.classList.remove('playing'); document.body.classList.remove('menu');
    if (!G || G.mode !== 'attract') startAttract();
    const stars = totalStars();
    if (tab == null) {
      if (this.lastTab != null) tab = this.lastTab;
      else { tab = 0; for (let d = 0; d < DISTRICTS.length; d++) if (districtUnlocked(d)) tab = d; }
    }
    this.lastTab = tab;
    const contractsOpen = contractsUnlocked();
    let tabs = DISTRICTS.map((d, i) => `<button class="tab ${i === tab ? 'on' : ''} ${districtUnlocked(i) ? '' : 'locked'}" data-t="${i}">${esc(d.name)}</button>`).join('');
    tabs += `<button class="tab ${tab === 3 ? 'on' : ''} ${contractsOpen ? '' : 'locked'}" data-t="3">Contracts</button>`;
    let body = '';
    if (tab < 3) {
      const D = DISTRICTS[tab];
      if (!districtUnlocked(tab)) {
        body = `<div class="item"><div class="info"><div class="t">Locked district</div><div class="d">Finish ${esc(DISTRICTS[tab - 1].name)} and collect <b class="stars">${D.need} ★</b> in total to open ${esc(D.name)}. You have ${stars} ★.</div></div></div>`;
      } else {
        body = `<p class="muted" style="margin-top:0">${esc(D.desc)}</p><div class="grid">` + LEVELS.filter(l => l.district === tab).map(l => {
          const idx = LEVELS.indexOf(l), L = save.levels[l.id], open = levelUnlocked(idx);
          return `<div class="card ${open ? '' : 'locked'}" data-l="${idx}">
            <div class="num">${idx + 1}</div>
            <div class="t">${esc(l.name)}</div>
            <div class="d">${esc(l.brief)}</div>
            <div class="b"><span class="cash">${fmtCash(l.pay)}</span>${L && L.done ? starStr(L.stars) + `<span class="pill ${L.stars === 3 ? 'g' : L.stars === 2 ? 'c' : 'm'}">${GRADE_NAMES[L.stars]}</span>` : open ? '<span class="pill c">New</span>' : '<span class="pill">Locked</span>'}</div>
            ${L && L.done ? `<div class="d" style="margin-top:6px">Best ${fmtTime(L.bestTime)} · par ${fmtTime(l.par)}</div>` : ''}
          </div>`;
        }).join('') + '</div>';
      }
    } else {
      if (!contractsOpen) body = `<div class="item"><div class="info"><div class="t">Contracts locked</div><div class="d">Finish the Docks (job 5) to unlock endless contracts: random buildings that get harder every time you clear one.</div></div></div>`;
      else {
        const c = save.contracts, n = c.cleared;
        body = `<p class="muted" style="margin-top:0">Randomised buildings built from room templates. Each one you clear makes the next harder and better paid. Getting busted resets your streak.</p>
          <div class="row" style="gap:16px;margin:10px 0 16px">
            <span class="pill y">Contracts cleared: ${n}</span><span class="pill c">Current streak: ${c.streak}</span><span class="pill g">Best streak: ${c.best}</span>
          </div>
          <div class="card" data-c="1" style="max-width:420px">
            <div class="num">#${n + 1}</div>
            <div class="t">Contract #${n + 1}: ${esc(contractName(n))}</div>
            <div class="d">Threat level ${Math.min(10, 1 + Math.floor(n / 2))} / 10 · bigger buildings and sharper guards as you climb.</div>
            <div class="b"><span class="cash">${fmtCash(contractPay(n))}</span><span class="pill m">Random</span></div>
          </div>`;
      }
    }
    this.show(`
      <div class="row between"><h2 style="margin:0">Job Board</h2><span class="cash" style="font-size:18px">${fmtCash(save.cash)}</span></div>
      <div class="row" style="margin:6px 0 2px;font-size:13px"><span>${starStr(1, 1)} ${stars} / 45 stars</span><span class="muted">· Ghost = 3★ · Silent = 2★ · Loud = 1★</span></div>
      <div class="tabs">${tabs}</div>
      ${body}
      <div class="row between" style="margin-top:18px">
        <button class="btn" id="bBack">Back</button>
        <button class="btn gold" id="bShop">Black Market</button>
      </div>`, 'wide', () => this.title());
    this.root.querySelectorAll('.tab').forEach(el => el.addEventListener('click', () => { Audio.play('click'); const t = +el.dataset.t; this.lastTab = t; this.jobs(t); }));
    this.bind('.card[data-l]', el => this.loadout(LEVELS[+el.dataset.l]));
    this.bind('.card[data-c]', () => this.loadout(makeContract(save.contracts.cleared)));
    this.bind('#bBack', () => this.title());
    this.bind('#bShop', () => this.shop(0, () => this.jobs()));
  },

  /* ---------- loadout ---------- */
  loadout(def) {
    App.state = 'menu';
    const slots = save.upgrades.slot3 ? 3 : 2;
    if (this.activeSlot == null || this.activeSlot >= slots) this.activeSlot = 0;
    const owned = GADGET_ORDER.filter(id => save.owned[id]);
    const slotHtml = [0, 1, 2].map(i => {
      const id = save.loadout[i], lock = i >= slots;
      return `<div class="slot ${id && !lock ? 'on' : ''} ${lock ? 'lock' : ''}" data-s="${i}" style="${i === this.activeSlot && !lock ? 'box-shadow:0 0 0 2px #ff3ccf' : ''}">
        ${lock ? '<span>Locked</span><span>Slot 3</span>' : id ? `<img src="${IconURLs[id]}" alt=""><span>${GADGETS[id].short}</span>` : '<span>Empty</span>'}
        <span class="mono" style="color:#2bc4ff">${['Q', 'F', 'R'][i]}</span></div>`;
    }).join('');
    const list = owned.map(id => {
      const g = GADGETS[id], lv = save.owned[id] - 1;
      const inSlot = save.loadout.indexOf(id);
      return `<div class="item card" data-g="${id}" style="min-height:0;margin:0">
        <img src="${IconURLs[id]}" alt=""><div class="info"><div class="t">${g.name}<span class="lv">${[0, 1, 2].map(k => `<i class="${k <= lv ? 'on' : ''}"></i>`).join('')}</span></div>
        <div class="d">${g.desc} ${id === 'cloak' ? `${g.dur[lv]}s, ${g.cd[lv]}s cooldown.` : `${g.charges[lv]} per job${g.dur[lv] ? ', lasts ' + g.dur[lv] + 's' : ''}.`}</div></div>
        ${inSlot >= 0 && inSlot < slots ? `<span class="pill c">${['Q', 'F', 'R'][inSlot]}</span>` : ''}</div>`;
    }).join('');
    const L = save.levels[def.id];
    this.show(`
      <div class="row between"><h2 style="margin:0">${esc(def.name)}</h2><span class="cash">${fmtCash(def.pay)}</span></div>
      <p class="muted">${esc(def.districtName)} · par ${fmtTime(def.par)}${L && L.done ? ' · best ' + GRADE_NAMES[L.stars] + ' in ' + fmtTime(L.bestTime) : ''}</p>
      <p>${esc(def.intel || def.brief)}</p>
      <div class="cols">
        <div>
          <h3>Gadget slots</h3>
          <div class="row" style="gap:12px">${slotHtml}</div>
          <p class="muted" style="font-size:12px">Pick a slot, then tap a gadget to put it there. Tap a filled, highlighted slot to empty it.</p>
          <h3>Suit</h3>
          <div class="row">${Object.keys(SUITS).filter(s => save.suits[s]).map(s => `<button class="btn small ${save.suit === s ? 'primary' : ''}" data-suit="${s}" style="border-color:${SUITS[s].trim}">${SUITS[s].name}</button>`).join('')}</div>
        </div>
        <div><h3>Your gadgets</h3><div style="display:flex;flex-direction:column;gap:8px">${list || '<p class="muted">Buy gadgets at the Black Market.</p>'}</div></div>
      </div>
      <div class="row between" style="margin-top:18px">
        <button class="btn" id="bBack">Back</button>
        <div class="row"><button class="btn gold" id="bShop">Black Market</button><button class="btn big primary" id="bGo">Start job</button></div>
      </div>`, 'wide', () => this.jobs());
    this.bind('.slot', el => {
      const i = +el.dataset.s; if (i >= slots) return;
      if (this.activeSlot === i && save.loadout[i]) save.loadout[i] = null;
      this.activeSlot = i; saveDirty = true; this.loadout(def);
    });
    this.bind('.card[data-g]', el => {
      const id = el.dataset.g, i = this.activeSlot, other = save.loadout.indexOf(id);
      if (other >= 0 && other !== i) save.loadout[other] = save.loadout[i];
      save.loadout[i] = id;
      for (let k = 1; k <= slots; k++) { const n = (i + k) % slots; if (!save.loadout[n]) { this.activeSlot = n; break; } }
      saveDirty = true; this.loadout(def);
    });
    this.bind('[data-suit]', el => { save.suit = el.dataset.suit; saveDirty = true; this.loadout(def); });
    this.bind('#bBack', () => this.jobs());
    this.bind('#bShop', () => this.shop(0, () => this.loadout(def)));
    this.bind('#bGo', () => launch(def));
  },

  /* ---------- shop ---------- */
  shop(tab = 0, back) {
    if (back) this.shopBack = back;
    if (!this.shopBack) this.shopBack = () => this.jobs();
    const tabs = ['Gadgets', 'Upgrades', 'Suits'].map((t, i) => `<button class="tab ${i === tab ? 'on' : ''}" data-t="${i}">${t}</button>`).join('');
    let body = '';
    if (tab === 0) body = GADGET_ORDER.map(id => {
      const g = GADGETS[id], lv = save.owned[id] || 0;
      let btn;
      if (!lv) btn = `<button class="btn small gold" data-buy="${id}" ${save.cash < g.price ? 'disabled' : ''}>Buy ${fmtCash(g.price)}</button>`;
      else if (lv < 3) btn = `<button class="btn small primary" data-upg="${id}" ${save.cash < g.up[lv - 1] ? 'disabled' : ''}>Upgrade ${fmtCash(g.up[lv - 1])}</button>`;
      else btn = '<span class="pill g">Maxed</span>';
      const L = Math.max(0, lv - 1), nx = Math.min(2, lv);
      const stat = id === 'cloak' ? `${g.dur[L]}s cloak · ${g.cd[L]}s cooldown${lv && lv < 3 ? ` → ${g.dur[nx]}s · ${g.cd[nx]}s` : ''}` : `${g.charges[L]} charges${g.dur[L] ? ' · ' + g.dur[L] + 's' : ''}${lv && lv < 3 ? ` → ${g.charges[nx]}${g.dur[nx] ? ' · ' + g.dur[nx] + 's' : ''}` : ''}`;
      return `<div class="item"><img src="${IconURLs[id]}" alt=""><div class="info"><div class="t">${g.name}${lv ? `<span class="lv">${[0, 1, 2].map(k => `<i class="${k < lv ? 'on' : ''}"></i>`).join('')}</span>` : ''}</div><div class="d">${g.desc}<br><span style="color:#2bc4ff">${stat}</span></div></div>${btn}</div>`;
    }).join('');
    else if (tab === 1) body = Object.keys(UPGRADES).map(id => {
      const u = UPGRADES[id], lv = save.upgrades[id], max = u.prices.length;
      const btn = lv < max ? `<button class="btn small primary" data-up="${id}" ${save.cash < u.prices[lv] ? 'disabled' : ''}>${lv ? 'Upgrade' : 'Buy'} ${fmtCash(u.prices[lv])}</button>` : '<span class="pill g">Maxed</span>';
      return `<div class="item"><img src="${IconURLs[id]}" alt=""><div class="info"><div class="t">${u.name}<span class="lv">${u.prices.map((_, k) => `<i class="${k < lv ? 'on' : ''}"></i>`).join('')}</span></div><div class="d">${u.desc}<br><span style="color:#2bc4ff">${u.fmt(u.vals[lv])}${lv < max ? ' → ' + u.fmt(u.vals[lv + 1]) : ''}</span></div></div>${btn}</div>`;
    }).join('');
    else body = Object.keys(SUITS).map(id => {
      const s = SUITS[id], own = save.suits[id];
      const btn = own ? (save.suit === id ? '<span class="pill g">Wearing</span>' : `<button class="btn small" data-wear="${id}">Wear</button>`) : `<button class="btn small gold" data-suitbuy="${id}" ${save.cash < s.price ? 'disabled' : ''}>Buy ${fmtCash(s.price)}</button>`;
      return `<div class="item"><canvas class="icon suitprev" data-s="${id}" width="96" height="96"></canvas><div class="info"><div class="t" style="color:${s.trim}">${s.name}</div><div class="d">${s.desc} Cosmetic only.</div></div>${btn}</div>`;
    }).join('');
    this.show(`
      <div class="row between"><h2 style="margin:0">Black Market</h2><span class="cash" style="font-size:18px">${fmtCash(save.cash)}</span></div>
      <div class="tabs">${tabs}</div>${body}
      <div class="row" style="margin-top:14px"><button class="btn" id="bBack">Back</button></div>`, '', this.shopBack);
    this.root.querySelectorAll('.suitprev').forEach(c => drawSuitPreview(c, c.dataset.s));
    this.bind('.tab', el => this.shop(+el.dataset.t));
    const buy = (price, fn) => { if (save.cash < price) { Audio.play('denied'); return; } save.cash -= price; fn(); Audio.play('buy'); writeSave(); this.shop(tab); };
    this.bind('[data-buy]', el => { const id = el.dataset.buy; buy(GADGETS[id].price, () => { save.owned[id] = 1; const i = save.loadout.indexOf(null); if (i >= 0 && i < (save.upgrades.slot3 ? 3 : 2)) save.loadout[i] = id; }); });
    this.bind('[data-upg]', el => { const id = el.dataset.upg; buy(GADGETS[id].up[save.owned[id] - 1], () => save.owned[id]++); });
    this.bind('[data-up]', el => { const id = el.dataset.up; buy(UPGRADES[id].prices[save.upgrades[id]], () => save.upgrades[id]++); });
    this.bind('[data-suitbuy]', el => { const id = el.dataset.suitbuy; buy(SUITS[id].price, () => { save.suits[id] = 1; save.suit = id; }); });
    this.bind('[data-wear]', el => { save.suit = el.dataset.wear; saveDirty = true; this.shop(tab); });
    this.bind('#bBack', () => { const b = this.shopBack; this.shopBack = null; b(); });
  },

  /* ---------- settings ---------- */
  settings(back) {
    const s = save.settings;
    const slider = (k, label) => `<div class="setting"><label>${label}</label><input type="range" min="0" max="100" value="${Math.round(s[k] * 100)}" data-k="${k}"></div>`;
    const tog = (k, label, sub) => `<div class="setting"><div><label>${label}</label>${sub ? `<div class="muted" style="font-size:12px">${sub}</div>` : ''}</div><div class="toggle ${s[k] ? 'on' : ''}" data-t="${k}" role="switch" tabindex="0"></div></div>`;
    this.show(`
      <h2>Settings</h2>
      ${slider('master', 'Master volume')}${slider('music', 'Music volume')}${slider('sfx', 'Sound effects')}
      ${tog('mute', 'Mute all')}${tog('reduce', 'Reduce effects', 'Less shake, flashes, glow and particles')}${tog('fps', 'Show FPS')}
      <div class="setting"><div><label>Graphics</label><div class="muted" style="font-size:12px">Low is best for school laptops. Auto adjusts itself</div></div>
        <div class="row">${['auto', 'low', 'high'].map(v => `<button class="btn small ${s.quality === v ? 'primary' : ''}" data-q="${v}">${v}</button>`).join('')}</div></div>
      <div class="setting"><div><label>Touch controls</label><div class="muted" style="font-size:12px">Auto shows them when you touch the screen</div></div>
        <div class="row">${['auto', 'on', 'off'].map(v => `<button class="btn small ${s.touch === v ? 'primary' : ''}" data-touch="${v}">${v}</button>`).join('')}</div></div>
      <div class="setting"><div><label>Reset save</label><div class="muted" style="font-size:12px">Wipes cash, unlocks, grades and settings</div></div><button class="btn small mag" id="bReset">Reset</button></div>
      <div class="row" style="margin-top:16px"><button class="btn" id="bBack">Back</button></div>`, 'narrow', back);
    this.root.querySelectorAll('input[type=range]').forEach(r => r.addEventListener('input', () => { s[r.dataset.k] = r.value / 100; Audio.applyVolumes(); saveDirty = true; }));
    this.root.querySelectorAll('input[type=range]').forEach(r => r.addEventListener('change', () => Audio.play('click')));
    this.bind('.toggle', el => { const k = el.dataset.t; s[k] = !s[k]; el.classList.toggle('on', s[k]); applySettings(); saveDirty = true; });
    this.bind('[data-touch]', el => { s.touch = el.dataset.touch; setTouchMode(s.touch === 'on' || (s.touch === 'auto' && Input.lastDevice === 'touch')); saveDirty = true; this.settings(back); });
    this.bind('[data-q]', el => { s.quality = el.dataset.q; Render.scale = 1; Render.auto = 0; Render.resize(); saveDirty = true; this.settings(back); });
    this.bind('#bReset', () => confirmBox('Reset your save?', 'All cash, gadgets, grades and unlocks will be gone for good.', () => { resetSave(); applySettings(); Audio.applyVolumes(); UI.lastTab = null; toast('Save reset', 'Fresh start. Good luck, ghost.'); this.title(); }));
    this.bind('#bBack', () => back());
  },

  /* ---------- how to play ---------- */
  howto(back) {
    this.show(`
      <h2>How to Play</h2>
      <p>You are a hacker-thief. Sneak in, <b style="color:#ffc800">hack the vault</b>, then reach the <b style="color:#39ff7a">extraction van</b>. Getting spotted is not game over: alarms add <b style="color:#ff4d5e">heat stars</b> that bring more guards and seal blast doors. If a chasing guard grabs you, you are <b style="color:#ff4d5e">busted</b>.</p>
      <div class="cols">
        <div><h3>Keyboard &amp; mouse</h3><div class="keys">
          <span><kbd>WASD</kbd><kbd>Arrows</kbd></span><span>Move</span>
          <span><kbd>Shift</kbd></span><span>Run (loud)</span>
          <span><kbd>C</kbd> / hold <kbd>Ctrl</kbd></span><span>Crouch (silent, slow, fits in vents)</span>
          <span><kbd>E</kbd></span><span>Interact, takedown, hack, drag body (hold to pick locks)</span>
          <span><kbd>Q</kbd><kbd>F</kbd><kbd>R</kbd></span><span>Use gadget slot 1 / 2 / 3</span>
          <span><kbd>Mouse</kbd></span><span>Aim thrown gadgets</span>
          <span><kbd>Space</kbd></span><span>Focus: slow everyone down, see nearby guards and their routes</span>
          <span><kbd>X</kbd></span><span>Whistle to lure a guard</span>
          <span><kbd>Tab</kbd></span><span>Floor plan</span>
          <span><kbd>Esc</kbd><kbd>P</kbd></span><span>Pause</span>
        </div></div>
        <div><h3>Touch</h3><div class="keys">
          <span>Left stick</span><span>Move. Push it far to run</span>
          <span>E button</span><span>Interact / takedown (hold to pick)</span>
          <span>Crouch</span><span>Toggle crouch</span>
          <span>Gadget buttons</span><span>Tap, then tap where to throw (tap the button again to throw ahead)</span>
          <span>MAP</span><span>Floor plan</span>
        </div></div>
      </div>
      <h3>Staying hidden</h3>
      <p>• Guards see in <b>cones</b> that walls and closed doors block. A meter fills while they see you: <b style="color:#ffe14d">?</b> means suspicious, <b style="color:#ff4d5e">!</b> means you are spotted.<br>
      • <b>Darkness</b> and <b>crouching</b> make you far harder to see. Watch the eye meter.<br>
      • <b>Noise</b>: running makes big rings guards can hear, walking small ones, crouching none.<br>
      • Sneak up behind a guard and press <b>E</b> for a takedown. Hide the body: guards who find it raise the alarm.<br>
      • Climb into a <b>locker</b> to vanish, or stash a body in one. It only fails if a chasing guard sees you climb in.<br>
      • <b>Armoured guards</b> (red, from the sixth job) can not be knocked out unless an EMP stuns them.<br>
      • Cameras sweep, lasers blink on timers, keycard doors need the keycard, vents let you crawl through walls.<br>
      • Hacks: watch the nodes flash, then repeat the order. A mistake makes noise.</p>
      <h3>Grades</h3>
      <p><b style="color:#39ff7a">GHOST</b> never seen (3★) · <b style="color:#2bc4ff">SILENT</b> seen, but no alarm (2★) · <b style="color:#ff4d5e">LOUD</b> alarm raised (1★). Bonus cash for Ghost, zero takedowns, all loot, a fast getaway and beating par time. Stars unlock new districts.</p>
      <div class="row" style="margin-top:16px"><button class="btn primary" id="bBack">Got it</button></div>`, '', back);
    this.bind('#bBack', () => back());
  },

  /* ---------- pause ---------- */
  pause() {
    App.state = 'paused'; document.body.classList.remove('playing'); Audio.setMusic('menu', 0);
    clearToasts();
    this.show(`
      <h2 style="text-align:center">Paused</h2>
      <p class="muted" style="text-align:center">${esc(G.def.name)} · ${fmtTime(G.t)} · heat ${'★'.repeat(G.heat) || 'none'}</p>
      <div class="menu" style="margin-top:14px">
        <button class="btn big primary" id="bRes">Resume</button>
        <button class="btn big" id="bRestart">Restart job</button>
        <button class="btn big" id="bHow">How to Play</button>
        <button class="btn big" id="bSet">Settings</button>
        <button class="btn big mag" id="bQuit">Abort to Job Board</button>
      </div>`, 'narrow', () => resume());
    this.bind('#bRes', () => resume());
    this.bind('#bRestart', () => launch(G.def));
    this.bind('#bHow', () => this.howto(() => this.pause()));
    this.bind('#bSet', () => this.settings(() => this.pause()));
    this.bind('#bQuit', () => confirmBox('Abort this job?', 'You will leave with nothing from this run.', () => { if (G.def.contract) { save.contracts.streak = 0; saveDirty = true; } this.jobs(); }));
  },

  /* ---------- results ---------- */
  results(res) {
    App.state = 'results'; document.body.classList.remove('playing'); clearToasts();
    const def = G.def;
    const idx = LEVELS.indexOf(def);
    const next = idx >= 0 && idx < LEVELS.length - 1 && levelUnlocked(idx + 1) ? LEVELS[idx + 1] : null;
    const col = res.success ? GRADE_COLORS[res.grade] : '#ff4d5e';
    let unlockMsg = '';
    if (res.success) for (let d = 1; d < DISTRICTS.length; d++) if (districtUnlocked(d) && !save['du' + d]) { save['du' + d] = 1; unlockMsg += `<div class="hint good" style="margin:10px 0"><b>District unlocked</b>${esc(DISTRICTS[d].name)} is open on the job board.</div>`; }
    if (res.success && def.id === 'd5' && !save.cuMsg) { save.cuMsg = 1; unlockMsg += `<div class="hint good" style="margin:10px 0"><b>Contracts unlocked</b>Endless random heists are now on the job board.</div>`; }
    if (res.success && idx >= 0 && !next && idx < LEVELS.length - 1) { const nd = LEVELS[idx + 1].district; unlockMsg += `<div class="hint" style="margin:10px 0"><b>Next district</b>Collect ${DISTRICTS[nd].need} ★ in total to open ${esc(DISTRICTS[nd].name)}. You have ${totalStars()} ★. Replay jobs for better grades.</div>`; }
    const rows = [
      ['Time', fmtTime(res.time) + (res.success ? (res.time <= def.par ? ' <span class="pill g">under par</span>' : ` <span class="muted">(par ${fmtTime(def.par)})</span>`) : '')],
      ['Times spotted', res.spotted],
      ['Takedowns', res.takedowns],
      ['Loot collected', fmtCash(res.loot) + ` (${res.lootCount})`],
      ['Alarm raised', res.alarmed ? 'Yes' : 'No']
    ];
    const statsHtml = rows.map((r, i) => `<tr class="res-row" style="animation-delay:${0.3 + i * 0.12}s"><td class="muted">${r[0]}</td><td>${r[1]}</td></tr>`).join('');
    const payHtml = res.success ? res.bonuses.map((b, i) => `<tr class="res-row" style="animation-delay:${0.9 + i * 0.15}s"><td>${esc(b[0])}</td><td class="cash">+${fmtCash(b[1])}</td></tr>`).join('') + `<tr class="res-row" style="animation-delay:${0.9 + res.bonuses.length * 0.15}s"><td><b>Total payout</b></td><td class="cash" style="font-size:20px">${fmtCash(res.total)}</td></tr>` : '';
    this.show(`
      <div style="text-align:center">
        <div class="muted" style="letter-spacing:.2em;font-weight:800;font-size:12px">${esc(def.name).toUpperCase()}</div>
        <div class="res-grade" style="color:${col};text-shadow:0 0 30px ${col}">${res.success ? GRADE_NAMES[res.grade] : res.reason}</div>
        <div style="font-size:30px">${res.success ? starStr(res.grade) : ''}</div>
        <div class="muted">${res.success ? (res.grade === 3 ? 'Nobody ever saw you. A true ghost.' : res.grade === 2 ? 'They saw something, but no alarm went off.' : 'Loud, but you got out with the goods.') : 'A guard grabbed you. Nothing gets paid, but you can try again.'}${res.newBest ? ' <span class="pill y">New best</span>' : ''}</div>
      </div>
      ${unlockMsg}
      <div class="cols" style="margin-top:12px"><table class="res-table">${statsHtml}</table><table class="res-table">${payHtml}</table></div>
      <div class="row center" style="margin-top:16px">
        <button class="btn" id="bBoard">Job Board</button>
        <button class="btn ${res.success ? '' : 'primary big'}" id="bRetry">${res.success ? 'Replay' : 'Play Again'}</button>
        ${res.success && next ? '<button class="btn primary big" id="bNext">Next job</button>' : ''}
        ${res.success && def.contract ? '<button class="btn primary big" id="bNextC">Next contract</button>' : ''}
      </div>`, '', () => this.jobs());
    if (res.success) {
      res.bonuses.forEach((b, i) => setTimeout(() => Audio.play('tick'), 900 + i * 150));
      for (let i = 0; i < res.grade; i++) setTimeout(() => Audio.play('star', 1 + i * 0.12), 500 + i * 200);
    }
    this.bind('#bBoard', () => this.jobs());
    this.bind('#bRetry', () => launch(def.contract ? makeContract(def.n, def.seed) : def));
    this.bind('#bNext', () => this.loadout(next));
    this.bind('#bNextC', () => this.loadout(makeContract(save.contracts.cleared)));
    saveDirty = true;
  }
};
function drawSuitPreview(c, id) {
  const x = c.getContext('2d'), s = SUITS[id];
  x.clearRect(0, 0, 96, 96); x.save(); x.translate(48, 48); x.scale(2.6, 2.6); x.rotate(-0.4);
  x.fillStyle = s.body; x.strokeStyle = s.trim; x.lineWidth = 2; x.shadowColor = s.trim; x.shadowBlur = 8;
  x.beginPath(); x.ellipse(0, 0, 9, 11, 0, 0, TAU); x.fill(); x.stroke(); x.shadowBlur = 0;
  x.fillStyle = '#0c1520'; x.fillRect(-11, -6, 5, 12); x.lineWidth = 1; x.strokeRect(-11, -6, 5, 12);
  x.fillStyle = '#0a121c'; x.beginPath(); x.arc(1, 0, 6, 0, TAU); x.fill(); x.fillStyle = s.trim; x.fillRect(4, -3.5, 3, 7);
  x.restore();
}
function confirmBox(title, text, yes) {
  const bg = document.createElement('div'); bg.className = 'confirm-bg';
  bg.innerHTML = `<div class="screen narrow"><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn" data-a="no">Cancel</button><button class="btn mag" data-a="yes">Confirm</button></div></div>`;
  document.body.appendChild(bg);
  bg.querySelector('[data-a=no]').onclick = () => { Audio.play('back'); bg.remove(); };
  bg.querySelector('[data-a=yes]').onclick = () => { Audio.play('click'); bg.remove(); yes(); };
}
function applySettings() {
  document.body.classList.toggle('reduce', !!save.settings.reduce);
  $('fps').style.display = save.settings.fps ? 'block' : 'none';
  Audio.applyVolumes();
}

/* ---------- progression helpers ---------- */
function districtUnlocked(d) {
  if (d === 0) return true;
  const prevLast = LEVELS.filter(l => l.district === d - 1).pop();
  return !!(save.levels[prevLast.id] && save.levels[prevLast.id].done) && totalStars() >= DISTRICTS[d].need;
}
function levelUnlocked(i) {
  const l = LEVELS[i]; if (!districtUnlocked(l.district)) return false;
  if (i === 0) return true;
  const prev = LEVELS[i - 1];
  return !!(save.levels[prev.id] && save.levels[prev.id].done);
}
function contractsUnlocked() { return !!(save.levels.d5 && save.levels.d5.done); }

/* ---------- flow ---------- */
function startAttract() {
  const pool = LEVELS.filter((l, i) => levelUnlocked(i));
  const def = pick(pool.length ? pool : [LEVELS[0]]);
  startLevel(def, { attract: true });
  Render.camX = W.w * T / 2; Render.camY = W.h * T / 2;
}
function launch(def) {
  UI.hide(); clearToasts();
  const bg = document.querySelector('.confirm-bg'); if (bg) bg.remove();
  App.lastLevel = def;
  startLevel(def);
  App.state = 'play'; document.body.classList.add('playing'); document.body.classList.remove('menu');
  buildTouchButtons();
  Audio.unlock();
  Input.keys.clear();
  if (!save.seenControls) { save.seenControls = true; saveDirty = true; showControlsCard(); }
  if (def.intro) setTimeout(() => { if (G && G.def === def && App.state === 'play') toast('Intel', def.intro, ''); }, 2200);
  banner(def.name.toUpperCase(), '#2bc4ff', def.districtName);
}
function showControlsCard() {
  const touch = document.body.classList.contains('touch');
  const el = document.createElement('div'); el.className = 'ctrl-card';
  el.innerHTML = touch
    ? `<div class="keys"><span>Left stick</span><span>Move (push far to run)</span><span>E</span><span>Interact / takedown</span><span>Crouch</span><span>Sneak silently</span><span>Gadgets</span><span>Tap, then tap a target</span><span>Focus</span><span>Hold to slow time</span></div>`
    : `<div class="keys"><span><kbd>WASD</kbd></span><span>Move</span><span><kbd>Shift</kbd></span><span>Run</span><span><kbd>C</kbd></span><span>Crouch</span><span><kbd>E</kbd></span><span>Interact / takedown</span><span><kbd>Q</kbd><kbd>F</kbd></span><span>Gadgets (mouse aims)</span><span><kbd>Space</kbd></span><span>Focus (slow time)</span><span><kbd>X</kbd></span><span>Whistle</span><span><kbd>Tab</kbd></span><span>Map</span></div>`;
  document.body.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 700); }, 9000);
}
function resume() {
  UI.hide(); App.state = 'play'; document.body.classList.add('playing'); buildTouchButtons();
  Input.keys.clear();
}
function pauseGame() { if (App.state === 'play' && G && !G.over) { G.showMap = false; G.aiming = null; document.body.classList.remove('alerted'); UI.pause(); } }
function onFocusLost() { pauseGame(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { pauseGame(); writeSave(); } });
window.addEventListener('pagehide', () => writeSave());

/* ---------- touch controls ---------- */
const Touch = { stickId: null, ox: 0, oy: 0 };
function buildTouchButtons() {
  const box = $('touch');
  box.querySelectorAll('.tbtn').forEach(b => b.remove());
  const mk = (id, x, y, cls, html) => {
    const b = document.createElement('div'); b.className = 'tbtn ' + cls; b.id = id;
    b.style.right = `calc(${x}px + env(safe-area-inset-right))`; b.style.bottom = `calc(${y}px + env(safe-area-inset-bottom))`;
    b.innerHTML = html; box.appendChild(b); return b;
  };
  const bi = mk('tInteract', 24, 40, 'big', '<span style="font-size:22px">E</span><span id="tInteractL" style="font-size:9px;max-width:76px;overflow:hidden;white-space:nowrap">USE</span>');
  const bc = mk('tCrouch', 124, 22, '', 'CROUCH');
  const bf = mk('tFocus', 200, 22, '', 'FOCUS'), bw = mk('tWhistle', 262, 82, '', 'WHISTLE');
  const pos = [[18, 140], [96, 160], [174, 110]];
  (G ? G.gadgets : []).forEach((gd, i) => {
    if (!gd) return;
    const b = mk('tG' + i, pos[i][0], pos[i][1], '', `<img src="${IconURLs[gd.id]}" alt=""><span style="font-size:9px">${GADGETS[gd.id].short}</span><span class="cnt" id="tGc${i}"></span>`);
    b.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); Audio.unlock(); onGadgetButton(i); }, { passive: false });
  });
  const press = (el, on, off) => {
    el.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); el.classList.add('down'); Audio.unlock(); on(); }, { passive: false });
    const end = e => { e.preventDefault(); el.classList.remove('down'); off && off(); };
    el.addEventListener('touchend', end, { passive: false }); el.addEventListener('touchcancel', end, { passive: false });
  };
  press(bi, () => { Input.touchPressed.add('interact'); Input.touchBtns.interact = true; }, () => { Input.touchBtns.interact = false; });
  press(bf, () => { Input.touchBtns.focus = true; }, () => { Input.touchBtns.focus = false; }); press(bw, () => Input.touchPressed.add('whistle'));
  press(bc, () => Input.touchPressed.add('crouch'));
}
function onGadgetButton(i) {
  if (!G || App.state !== 'play') return;
  const gd = G.gadgets[i]; if (!gd) return;
  if (gd.id === 'cloak') { useGadget(i); return; }
  if (G.aiming === i) { G.aiming = null; useGadget(i); return; }
  G.aiming = i;
  showHint('touchaim', GADGETS[gd.id].name, 'Tap where to throw it. Tap the button again to throw straight ahead.', '', false);
}
function updateTouchUI() {
  if (!G || !document.body.classList.contains('touch')) return;
  const p = G.player;
  const bc = $('tCrouch'); if (bc) bc.classList.toggle('on', p.crouch);
  const bi = $('tInteract'); if (bi) { bi.classList.toggle('dim', !G.prompt); const l = $('tInteractL'); const txt = G.prompt ? G.prompt.text.replace('Hack terminal: ', '').replace('Hold to ', '') : 'USE'; if (l && l.textContent !== txt) l.textContent = txt; }
  G.gadgets.forEach((gd, i) => {
    if (!gd) return; const b = $('tG' + i), c = $('tGc' + i); if (!b) return;
    b.classList.toggle('on', G.aiming === i);
    const empty = gd.id === 'cloak' ? gd.cd > 0 : gd.charges <= 0; b.classList.toggle('dim', empty);
    const t = gd.id === 'cloak' ? (gd.cd > 0 ? String(Math.ceil(gd.cd)) : '') : String(gd.charges); if (c && c.textContent !== t) { c.textContent = t; c.style.display = t === '' ? 'none' : 'block'; }
  });
}
function initTouch() {
  const zone = $('stickZone'), base = $('stickBase'), knob = $('stickKnob');
  const RAD = 60;
  zone.addEventListener('touchstart', e => {
    e.preventDefault(); Audio.unlock();
    Input.lastDevice = 'touch'; if (save.settings.touch === 'auto') setTouchMode(true);
    if (Touch.stickId !== null) return;
    const t = e.changedTouches[0]; Touch.stickId = t.identifier; Touch.ox = t.clientX; Touch.oy = t.clientY;
    base.style.display = knob.style.display = 'block';
    base.style.left = knob.style.left = t.clientX + 'px'; base.style.top = knob.style.top = t.clientY + 'px';
    Input.touchMove.active = true; Input.touchMove.x = Input.touchMove.y = 0;
  }, { passive: false });
  const move = e => {
    for (const t of e.changedTouches) if (t.identifier === Touch.stickId) {
      e.preventDefault();
      let dx = t.clientX - Touch.ox, dy = t.clientY - Touch.oy; const d = Math.hypot(dx, dy);
      if (d > RAD * 1.6) { Touch.ox += dx / d * (d - RAD * 1.6); Touch.oy += dy / d * (d - RAD * 1.6); dx = t.clientX - Touch.ox; dy = t.clientY - Touch.oy; base.style.left = Touch.ox + 'px'; base.style.top = Touch.oy + 'px'; }
      const dd = Math.min(RAD, Math.hypot(dx, dy)), a = Math.atan2(dy, dx);
      knob.style.left = (Touch.ox + Math.cos(a) * dd) + 'px'; knob.style.top = (Touch.oy + Math.sin(a) * dd) + 'px';
      const m = Math.hypot(dx, dy) / RAD;
      Input.touchMove.x = dx / RAD; Input.touchMove.y = dy / RAD; Input.touchMove.run = m > 0.92;
      knob.classList.toggle('run', Input.touchMove.run);
    }
  };
  const end = e => {
    for (const t of e.changedTouches) if (t.identifier === Touch.stickId) {
      Touch.stickId = null; Input.touchMove.active = false; Input.touchMove.x = Input.touchMove.y = 0; Input.touchMove.run = false;
      base.style.display = knob.style.display = 'none';
    }
  };
  window.addEventListener('touchmove', move, { passive: false });
  window.addEventListener('touchend', end); window.addEventListener('touchcancel', end);
  $('pauseBtn').addEventListener('click', () => { Audio.play('click'); pauseGame(); });
  $('mapBtn').addEventListener('touchstart', e => { e.preventDefault(); Input.touchPressed.add('map'); }, { passive: false });
  $('mapBtn').addEventListener('click', () => Input.touchPressed.add('map'));
  const cv = $('c');
  cv.addEventListener('pointerdown', e => {
    Audio.unlock();
    if (e.pointerType === 'mouse') { Input.lastDevice = 'mouse'; Input.mouse.used = true; Input.mouse.x = e.clientX; Input.mouse.y = e.clientY; }
    else { Input.lastDevice = 'touch'; if (save.settings.touch === 'auto') setTouchMode(true); }
    if (App.state !== 'play' || !G) return;
    if (G.hack) {
      const h = G.hack;
      for (const r of h.rects) if (Math.hypot(e.clientX - r.x, e.clientY - r.y) < r.r) { hackPress(r.i); return; }
      if (h.rects.length) { const xs = h.rects.map(r => r.x), ys = h.rects.map(r => r.y); const pad = 90; if (e.clientX < Math.min(...xs) - pad || e.clientX > Math.max(...xs) + pad || e.clientY < Math.min(...ys) - pad - 40 || e.clientY > Math.max(...ys) + pad) cancelHack(); }
      return;
    }
    if (G.showMap) { G.showMap = false; return; }
    if (G.aiming != null) { const w = Render.screenToWorld(e.clientX, e.clientY); const i = G.aiming; G.aiming = null; useGadget(i, w); return; }
  });
  window.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { Input.mouse.x = e.clientX; Input.mouse.y = e.clientY; Input.mouse.moved += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0); if (Input.mouse.moved > 30) { Input.lastDevice = 'mouse'; Input.mouse.used = true; Input.mouse.moved = 0; } } });
}

/* ---------- main loop ---------- */
let lastT = performance.now(), fpsN = 0, fpsT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  let dt = (now - lastT) / 1000; lastT = now;
  if (!(dt > 0)) dt = 0.016;
  dt = Math.min(dt, 0.05);
  if (App.state === 'play') Render.adapt(dt);
  fpsN++; fpsT += dt; if (fpsT >= 0.5) { if (save.settings.fps) $('fps').textContent = Math.round(fpsN / fpsT) + ' FPS'; fpsN = 0; fpsT = 0; }
  try {
    if (App.state === 'play') {
      if (!G.over && (Input.hit('KeyP') || (Input.hit('Escape') && !G.hack && !G.showMap && G.aiming == null))) pauseGame();
      else {
        if (Input.hit('Escape')) { if (G.showMap) G.showMap = false; G.aiming = null; }
        updateGame(dt);
      }
      updateTouchUI();
    } else {
      UI.navKeys();
      if (G && G.mode === 'attract') updateGame(dt);
    }
    Render.frame(dt);
  } catch (err) { console.error(err); }
  Input.endFrame();
}
function boot() {
  loadSave();
  UI.init(); Render.init(); buildIconURLs(); initTouch();
  applySettings();
  setTouchMode(save.settings.touch === 'on' || (save.settings.touch === 'auto' && ('ontouchstart' in window) && matchMedia('(pointer: coarse)').matches));
  UI.title();
  requestAnimationFrame(t => { lastT = t; loop(t); });
}
window.addEventListener('load', boot);

