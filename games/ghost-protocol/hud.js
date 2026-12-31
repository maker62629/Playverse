'use strict';
/* HUD: 2D canvas on top of the 3D view. Methods are mixed into Render (view.js). */
function fx() { return !save.settings.reduce && !Render.lowFx; }
const Hud = {
  updateMini() {
    const d = this.miniImg.data;
    for (let i = 0; i < W.w * W.h; i++) {
      const k = i * 4, t = W.tiles[i], ex = W.explored[i];
      if (!ex) { d[k + 3] = 0; continue; }
      let r = 14, g = 26, b = 38;
      if (t === TL.WALL) { r = 43; g = 140; b = 190; }
      else if (t === TL.VENT) { r = 60; g = 80; b = 100; }
      else if (t === TL.WATER) { r = 8; g = 40; b = 55; }
      else if (t === TL.CRATE) { r = 80; g = 66; b = 20; }
      else if (t >= TL.DOOR && t <= TL.BLAST) { r = 120; g = 180; b = 210; }
      else if (t === TL.VAULT) { r = 255; g = 200; b = 0; }
      else if (t === TL.TERM) { r = 57; g = 255; b = 122; }
      d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = 255;
    }
    for (const l of W.lasers) { const i = l.ty * W.w + l.tx; if (!W.explored[i]) continue; const k = i * 4, on = !l.off; d[k] = on ? 255 : 90; d[k + 1] = on ? 60 : 50; d[k + 2] = on ? 207 : 90; d[k + 3] = 255; }
    this.mctx.putImageData(this.miniImg, 0, 0);
  },

  rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); },
  iconKey(ctx, x, y, col) { ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x - 3, y, 3, 0, TAU); ctx.moveTo(x, y); ctx.lineTo(x + 6, y); ctx.moveTo(x + 4, y); ctx.lineTo(x + 4, y + 3); ctx.stroke(); },
  iconLock(ctx, x, y, col) { ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.5; ctx.fillRect(x - 4, y - 1, 8, 6); ctx.beginPath(); ctx.arc(x, y - 2, 3, Math.PI, 0); ctx.stroke(); },
  progressRing(ctx, x, y, r, v, col) { ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * v); ctx.stroke(); },
  meterArc(ctx, x, y, m) {
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.arc(x, y, 7, 0, TAU); ctx.stroke();
    ctx.strokeStyle = m > 0.5 ? '#ff4d5e' : '#ffe14d'; ctx.beginPath(); ctx.arc(x, y, 7, -Math.PI / 2, -Math.PI / 2 + TAU * m); ctx.stroke();
  },
  drawVignette() {
    const alert = G.mode === 'play' && !G.over && G.guards.some(g => !g.ko && g.state === 'alert');
    if (alert !== this.alertCss) { this.alertCss = alert; document.body.classList.toggle('alerted', alert); }
  },
  /* ---------------- HUD ---------------- */
  panel(ctx, x, y, w, h, col = 'rgba(18,50,74,0.9)') { ctx.fillStyle = 'rgba(8,13,21,0.82)'; this.rr(ctx, x, y, w, h, 8); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.stroke(); },
  drawHUD(ctx) {
    const sw = this.sw, sh = this.sh, p = G.player, small = sw < 640;
    const touch = document.body.classList.contains('touch');
    const pad = 10;
    // top-left: job + timer + heat
    const pw = small ? 170 : 220;
    this.panel(ctx, pad, pad, pw, small ? 62 : 70);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#6f8aa3'; ctx.font = `800 ${small ? 9 : 10}px system-ui,sans-serif`;
    ctx.fillText((G.def.districtName || '').toUpperCase() + ' · ' + fmtTime(G.t), pad + 10, pad + 16);
    ctx.fillStyle = '#d6ecff'; ctx.font = `800 ${small ? 13 : 15}px system-ui,sans-serif`;
    ctx.fillText(G.def.name, pad + 10, pad + (small ? 33 : 36), pw - 20);
    // heat stars
    for (let i = 0; i < 3; i++) {
      const on = i < G.heat;
      this.star(ctx, pad + 18 + i * 22, pad + (small ? 48 : 54), 8, on ? '#ff4d5e' : '#1e2c3c', on);
    }
    ctx.fillStyle = '#ffc800'; ctx.font = `800 ${small ? 12 : 14}px system-ui,sans-serif`; ctx.textAlign = 'right';
    ctx.fillText(fmtCash(G.loot + (G.hasMain ? G.def.pay : 0)), pad + pw - 10, pad + (small ? 52 : 58));
    if (G.hasKey) { this.iconKey(ctx, pad + pw - 64, pad + (small ? 48 : 54), '#2bc4ff'); }
    // heat cooling bar
    if (G.heat > 0) { const k = G.heatDecay / (30 + G.heat * 6); ctx.fillStyle = 'rgba(57,255,122,0.6)'; ctx.fillRect(pad + 10, pad + (small ? 58 : 65), (pw - 20) * k, 2); }
    // objective
    const obj = G.hasMain ? 'Reach the extraction van' : W.vault ? 'Crack the vault' : 'Reach the exit';
    ctx.font = `800 ${small ? 11 : 13}px system-ui,sans-serif`; ctx.textAlign = 'center';
    const ow = ctx.measureText(obj).width + 40;
    const oy = small ? pad + 72 : pad;
    const ox = small ? pad + ow / 2 : sw / 2;
    if (!small || true) {
      this.panel(ctx, ox - ow / 2, oy, ow, 26, G.hasMain ? 'rgba(57,255,122,0.6)' : 'rgba(255,200,0,0.5)');
      ctx.fillStyle = G.hasMain ? '#39ff7a' : '#ffc800'; ctx.fillText(obj, ox, oy + 17);
    }
    // banner
    if (G.banner) {
      const b = G.banner, k = Math.min(1, (2.4 - b.t) * 5), a = Math.min(1, b.t * 2);
      ctx.globalAlpha = a; ctx.textAlign = 'center';
      ctx.font = `900 ${Math.round((small ? 26 : 38) * (0.8 + 0.2 * k))}px system-ui,sans-serif`;
      ctx.fillStyle = b.color; if (fx()) { ctx.shadowColor = b.color; ctx.shadowBlur = 20; }
      ctx.fillText(b.text, sw / 2, sh * 0.27); ctx.shadowBlur = 0;
      if (b.sub) { ctx.font = `700 ${small ? 12 : 15}px system-ui,sans-serif`; ctx.fillStyle = '#d6ecff'; ctx.fillText(b.sub, sw / 2, sh * 0.27 + (small ? 22 : 30)); }
      ctx.globalAlpha = 1;
    }
    // bottom-left: visibility eye + stance
    const ew = 130;
    const exx = pad;
    const eyy = touch ? (small ? pad + 108 : pad + (small ? 62 : 70) + 8) : sh - pad - 58;
    this.panel(ctx, exx, eyy, ew, 52);
    this.eye(ctx, exx + 24, eyy + 26, p.vis);
    ctx.textAlign = 'left'; ctx.font = '800 10px system-ui,sans-serif'; ctx.fillStyle = '#6f8aa3';
    const stance = p.hidden ? 'IN LOCKER' : p.inVent ? 'IN VENT' : p.cloakT > 0 ? 'CLOAKED' : p.carry ? 'DRAGGING' : p.crouch ? 'CROUCH' : p.run && p.moving ? 'RUNNING' : 'WALK';
    ctx.fillText(stance, exx + 48, eyy + 20);
    ctx.fillStyle = '#1a2838'; ctx.fillRect(exx + 48, eyy + 28, 70, 6);
    const vc = p.vis < 0.35 ? '#39ff7a' : p.vis < 0.7 ? '#ffe14d' : '#ff4d5e';
    ctx.fillStyle = vc; ctx.fillRect(exx + 48, eyy + 28, 70 * p.vis, 6);
    ctx.fillStyle = '#6f8aa3'; ctx.font = '700 8px system-ui'; ctx.fillText(p.vis < 0.35 ? 'HIDDEN' : p.vis < 0.7 ? 'VISIBLE' : 'EXPOSED', exx + 48, eyy + 45);
    // gadgets (keyboard layout; touch uses DOM buttons)
    if (!touch) {
      const n = G.gadgets.length, sz = 54, gap = 8, total = n * sz + (n - 1) * gap;
      let gx = sw / 2 - total / 2; const gy = sh - pad - sz;
      const keys = ['Q', 'F', 'R'];
      G.gadgets.forEach((gd, i) => {
        this.panel(ctx, gx, gy, sz, sz, gd ? 'rgba(43,196,255,0.5)' : 'rgba(18,50,74,0.9)');
        if (gd) {
          const def = GADGETS[gd.id];
          const empty = gd.id === 'cloak' ? gd.cd > 0 : gd.charges <= 0;
          ctx.globalAlpha = empty ? 0.35 : 1;
          drawGadgetIcon(ctx, gd.id, gx + sz / 2, gy + sz / 2 - 3, 26);
          ctx.globalAlpha = 1;
          if (gd.id === 'cloak' && gd.cd > 0) { const k = gd.cd / def.cd[gd.lv]; ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.moveTo(gx + sz / 2, gy + sz / 2); ctx.arc(gx + sz / 2, gy + sz / 2, sz / 2 - 4, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#d6ecff'; ctx.font = '800 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText(Math.ceil(gd.cd), gx + sz / 2, gy + sz / 2 + 4); }
          ctx.textAlign = 'right'; ctx.font = '800 11px system-ui'; ctx.fillStyle = '#ff3ccf';
          if (gd.id !== 'cloak') ctx.fillText('x' + gd.charges, gx + sz - 5, gy + sz - 6);
        }
        ctx.textAlign = 'left'; ctx.font = '800 10px ui-monospace,Consolas,monospace'; ctx.fillStyle = '#2bc4ff'; ctx.fillText(keys[i], gx + 5, gy + 13);
        gx += sz + gap;
      });
    }
    // focus + whistle
    { const fw = 150, fx0 = touch ? sw / 2 - fw / 2 : sw / 2 - fw / 2, fy = touch ? sh - 22 : sh - pad - 78; ctx.fillStyle = 'rgba(8,13,21,.8)'; this.rr(ctx, fx0 - 4, fy - 4, fw + 8, 12, 6); ctx.fill(); ctx.fillStyle = G.focusOn ? '#8fe9ff' : G.focus < 0.12 ? '#6b4a52' : '#2bc4ff'; this.rr(ctx, fx0, fy, Math.max(4, fw * G.focus), 4, 2); ctx.fill();
      if (!touch) { ctx.font = '800 10px system-ui,sans-serif'; ctx.textAlign = 'right'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,7,12,.8)'; ctx.strokeText('SPACE  FOCUS', fx0 - 12, fy + 6); ctx.fillStyle = '#d6ecff'; ctx.fillText('SPACE  FOCUS', fx0 - 12, fy + 6); ctx.textAlign = 'left'; ctx.strokeText('X  WHISTLE', fx0 + fw + 12, fy + 6); ctx.fillStyle = G.whistleCD > 0 ? '#5f7080' : '#d6ecff'; ctx.fillText('X  WHISTLE', fx0 + fw + 12, fy + 6); } }
    // getaway clock
    if (G.getaway && G.getaway.t > 0 && !G.over) { const k = G.getaway; ctx.textAlign = 'center'; ctx.font = `900 ${small ? 18 : 24}px system-ui,sans-serif`; ctx.fillStyle = k.t < 8 && k.t % 1 > 0.5 ? '#ff4d5e' : '#39ff7a'; const gx = small ? sw / 2 : sw / 2, gy = small ? pad + 118 : pad + 52; ctx.fillText(k.t.toFixed(1), gx, gy); ctx.font = '700 10px system-ui,sans-serif'; ctx.fillStyle = '#8fb3cf'; ctx.fillText('FAST GETAWAY BONUS', gx, gy + 15); }
    // minimap
    this.miniT = (this.miniT || 0) - 1;
    if (this.miniT <= 0) { this.updateMini(); this.miniT = 10; }
    const mmS = touch ? (sh < 500 || small ? 92 : 120) : small ? 96 : 150;
    this.drawMinimap(ctx, sw - pad - mmS - 4, pad + 62, mmS, mmS * (touch ? 0.8 : 1), false);
    // controls reminder at start
  },
  star(ctx, x, y, r, col, glow) {
    ctx.save(); ctx.translate(x, y); ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath(); ctx.fillStyle = col; if (glow && fx()) { ctx.shadowColor = col; ctx.shadowBlur = 10; } ctx.fill(); ctx.restore();
  },
  eye(ctx, x, y, v) {
    const col = v < 0.35 ? '#39ff7a' : v < 0.7 ? '#ffe14d' : '#ff4d5e';
    const open = 0.25 + v * 0.75;
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath();
    ctx.moveTo(x - 14, y); ctx.quadraticCurveTo(x, y - 14 * open, x + 14, y); ctx.quadraticCurveTo(x, y + 14 * open, x - 14, y); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 4 * open + 1, 0, TAU); ctx.fill();
  },
  drawMinimap(ctx, x, y, w, h, big) {
    const s = Math.min(w / W.w, h / W.h);
    const mw = W.w * s, mh = W.h * s, ox = x + (w - mw) / 2, oy = y + (h - mh) / 2;
    this.panel(ctx, x - 4, y - 4, w + 8, h + 8);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 0.9; ctx.drawImage(this.mini, ox, oy, mw, mh); ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    const P = (wx, wy) => [ox + wx / T * s, oy + wy / T * s];
    const ds = big ? clamp(s * 0.32, 3, 6) : Math.max(2.5, s * 0.6);
    // exits & vault if known
    for (const e of W.exits) if (W.explored[e.ty * W.w + e.tx] || big) { const [a, b] = P(e.x, e.y); ctx.fillStyle = '#39ff7a'; ctx.fillRect(a - s / 2, b - s / 2, s, s); }
    if (W.vault && (W.explored[W.vault.ty * W.w + W.vault.tx])) { const [a, b] = P(W.vault.x, W.vault.y); ctx.fillStyle = W.vault.open ? '#6b5200' : '#ffc800'; ctx.beginPath(); ctx.arc(a, b, ds + 1, 0, TAU); ctx.fill(); }
    // guards: only those seen
    for (const g of G.guards) {
      if (g.ko) { if (g.visible) { const [a, b] = P(g.x, g.y); ctx.fillStyle = '#6f8aa3'; ctx.fillRect(a - 1.5, b - 1.5, 3, 3); } continue; }
      const age = G.t - g.seenT;
      if (age > 6) continue;
      const [a, b] = P(age < 0.1 ? g.x : g.seenX, age < 0.1 ? g.y : g.seenY);
      ctx.globalAlpha = age < 0.1 ? 1 : Math.max(0, 0.6 - age / 10);
      ctx.fillStyle = g.state === 'alert' ? '#ff4d5e' : g.state === 'patrol' ? '#ff9a3c' : '#ffe14d';
      ctx.beginPath(); ctx.arc(a, b, ds, 0, TAU); ctx.fill();
      if (big && age < 0.1) { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(a + Math.cos(g.face) * ds * 3, b + Math.sin(g.face) * ds * 3); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    for (const c of W.cams) if (W.explored[c.ty * W.w + c.tx]) { const [a, b] = P(c.x, c.y); ctx.fillStyle = c.off || c.disabledT > 0 ? '#3a4652' : '#ff3ccf'; ctx.fillRect(a - 1.5, b - 1.5, 3, 3); }
    if (W.keycard && !W.keycard.taken && W.explored[Math.floor(W.keycard.y / T) * W.w + Math.floor(W.keycard.x / T)]) { const [a, b] = P(W.keycard.x, W.keycard.y); ctx.fillStyle = '#2bc4ff'; ctx.fillRect(a - 2, b - 1.5, 4, 3); }
    // player
    const [px, py] = P(G.player.x, G.player.y);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(px, py, ds + 0.5, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#2bc4ff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(G.player.face) * ds * 3, py + Math.sin(G.player.face) * ds * 3); ctx.stroke();
  },
  drawMap(ctx) {
    const sw = this.sw, sh = this.sh;
    ctx.fillStyle = 'rgba(3,5,10,0.85)'; ctx.fillRect(0, 0, sw, sh);
    const m = Math.min(sw, sh) < 500 ? 20 : 60;
    this.drawMinimap(ctx, m, m + 20, sw - m * 2, sh - m * 2 - 40, true);
    ctx.fillStyle = '#2bc4ff'; ctx.font = '900 18px system-ui'; ctx.textAlign = 'center'; ctx.fillText('FLOOR PLAN', sw / 2, m + 4);
    ctx.font = '700 11px system-ui'; ctx.fillStyle = '#6f8aa3';
    ctx.fillText('Only explored areas and guards you have seen are shown.  Tab / MAP to close', sw / 2, sh - m + 26);
  },

  /* ---------------- hacking panel ---------------- */
  drawHack(ctx) {
    const h = G.hack, sw = this.sw, sh = this.sh;
    const touch = document.body.classList.contains('touch');
    const size = Math.min(sw * 0.86, sh * 0.62, 380);
    const x0 = sw / 2 - size / 2, y0 = Math.max(150, sh / 2 - size / 2 + 40);
    ctx.fillStyle = 'rgba(3,5,10,0.55)'; ctx.fillRect(0, 0, sw, sh);
    ctx.fillStyle = 'rgba(6,10,17,0.97)'; this.rr(ctx, x0 - 16, y0 - 64, size + 32, size + 108, 10); ctx.fill(); ctx.strokeStyle = 'rgba(43,196,255,0.7)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.textAlign = 'center'; ctx.fillStyle = '#2bc4ff'; ctx.font = '900 16px system-ui,sans-serif';
    ctx.fillText(h.kind === 'vault' ? 'VAULT LOCK' : 'TERMINAL: ' + TERM_NAMES[h.target.effect].toUpperCase(), sw / 2, y0 - 40);
    ctx.font = '700 12px system-ui,sans-serif';
    let msg = '', mc = '#6f8aa3';
    if (h.phase === 'show') { msg = 'MEMORISE THE SEQUENCE'; mc = '#ffe14d'; }
    else if (h.phase === 'input') { msg = 'REPEAT IT  ' + h.idx + ' / ' + h.seq.length; mc = '#39ff7a'; }
    else if (h.phase === 'fail') { msg = 'ACCESS DENIED (noise!)'; mc = '#ff4d5e'; }
    else if (h.phase === 'next') { msg = 'LAYER ' + h.round + ' BYPASSED'; mc = '#39ff7a'; }
    else { msg = 'ACCESS GRANTED'; mc = '#39ff7a'; }
    ctx.fillStyle = mc; ctx.fillText(msg, sw / 2, y0 - 20);
    if (h.rounds > 1) { for (let i = 0; i < h.rounds; i++) { ctx.fillStyle = i < h.round ? '#39ff7a' : '#1e2c3c'; ctx.fillRect(sw / 2 - h.rounds * 9 + i * 18, y0 - 12, 14, 4); } }
    // timer bar
    if (h.phase === 'input') { const k = h.timeLeft / h.timeMax; ctx.fillStyle = '#1a2838'; ctx.fillRect(x0, y0 + size + 12, size, 6); ctx.fillStyle = k > 0.3 ? '#2bc4ff' : '#ff4d5e'; ctx.fillRect(x0, y0 + size + 12, size * k, 6); }
    // nodes
    const n = h.n, cell = size / n; h.rects.length = 0;
    for (let i = 0; i < n * n; i++) {
      const cx = x0 + (i % n + 0.5) * cell, cy = y0 + (Math.floor(i / n) + 0.5) * cell, r = cell * 0.3;
      h.rects.push({ x: cx, y: cy, r: cell * 0.45, i });
      const gl = h.glow[i];
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU);
      ctx.fillStyle = h.phase === 'fail' ? 'rgba(255,77,94,0.15)' : '#0c1824'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = h.phase === 'fail' ? '#ff4d5e' : '#12324a'; ctx.stroke();
      if (gl > 0) {
        ctx.globalAlpha = Math.min(1, gl);
        ctx.fillStyle = h.phase === 'show' ? '#ffe14d' : '#39ff7a';
        if (fx()) { ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 24; }
        ctx.beginPath(); ctx.arc(cx, cy, r * (0.9 + gl * 0.15), 0, TAU); ctx.fill(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      }
      if (h.phase === 'input' && i === h.cursor && Input.lastDevice === 'kb') { ctx.strokeStyle = '#ff3ccf'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(cx, cy, r + 6, 0, TAU); ctx.stroke(); }
      if (n === 3 && !touch) { ctx.fillStyle = '#3a5068'; ctx.font = '800 11px ui-monospace,monospace'; ctx.fillText(String(i + 1), cx, cy + 4); }
    }
    // links between entered nodes
    if (h.phase === 'input' && h.idx > 1) {
      ctx.strokeStyle = 'rgba(57,255,122,0.4)'; ctx.lineWidth = 3; ctx.beginPath();
      for (let k = 0; k < h.idx; k++) { const i = h.seq[k], cx = x0 + (i % n + 0.5) * cell, cy = y0 + (Math.floor(i / n) + 0.5) * cell; k ? ctx.lineTo(cx, cy) : ctx.moveTo(cx, cy); }
      ctx.stroke();
    }
    ctx.fillStyle = '#6f8aa3'; ctx.font = '700 11px system-ui,sans-serif';
    ctx.fillText(touch ? 'Tap the nodes in order · tap outside to cancel' : (n === 3 ? 'Click, 1-9, or WASD + Space' : 'Click, or WASD/arrows + Space') + ' · Esc cancels', sw / 2, y0 + size + 34);
  }
};
