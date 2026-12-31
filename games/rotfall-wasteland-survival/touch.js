'use strict';
// ===== ROTFALL: touch controls (left thumb walks, right thumb looks, buttons press the same keys as the keyboard) =====
const Touch = {
  stick: null, look: null,
  init() {
    let went = false;
    addEventListener('touchstart', () => { if (!went) { went = true; Input.touch = true; document.body.classList.add('touch'); } }, { passive: true, capture: true });
    const pad = $('touchPad'), nub = $('nub'), base = $('stick');
    const keys = (x, y) => { const on = (k, v) => v ? Input.keys.add(k) : Input.keys.delete(k); on('KeyW', y < -0.35); on('KeyS', y > 0.35); on('KeyA', x < -0.35); on('KeyD', x > 0.35); on('ShiftLeft', y < -0.92); };
    pad.addEventListener('touchstart', e => {
      e.preventDefault(); for (const t of e.changedTouches) {
        if (t.clientX < innerWidth * 0.42 && !this.stick) { this.stick = { id: t.identifier, x: t.clientX, y: t.clientY }; base.style.left = t.clientX + 'px'; base.style.top = t.clientY + 'px'; base.classList.add('on'); }
        else if (!this.look) this.look = { id: t.identifier, x: t.clientX, y: t.clientY };
      }
    }, { passive: false });
    pad.addEventListener('touchmove', e => {
      e.preventDefault(); for (const t of e.changedTouches) {
        if (this.stick && t.identifier === this.stick.id) { let x = (t.clientX - this.stick.x) / 52, y = (t.clientY - this.stick.y) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } nub.style.transform = `translate(${x * 40}px,${y * 40}px)`; keys(x, y); }
        if (this.look && t.identifier === this.look.id) { Input.mx += (t.clientX - this.look.x) * 2.4; Input.my += (t.clientY - this.look.y) * 2.1; this.look.x = t.clientX; this.look.y = t.clientY; }
      }
    }, { passive: false });
    const end = e => { for (const t of e.changedTouches) { if (this.stick && t.identifier === this.stick.id) { this.stick = null; base.classList.remove('on'); nub.style.transform = ''; keys(0, 0); } if (this.look && t.identifier === this.look.id) this.look = null; } };
    pad.addEventListener('touchend', end); pad.addEventListener('touchcancel', end);
    for (const b of document.querySelectorAll('#tbtns [data-k]')) {
      const k = b.dataset.k; let last = null;
      b.addEventListener('touchstart', e => {
        e.preventDefault(); e.stopPropagation(); b.classList.add('down'); const t = e.changedTouches[0]; last = [t.clientX, t.clientY];
        if (k === 'fire') { Input.lmb = Input.lmbPressed = true; } else if (k === 'aim') { Input.rmb = !Input.rmb; b.classList.toggle('held', Input.rmb); }
        else if (k === 'pause') { G.paused = true; UI.stack = ['pause']; UI.show('pause', false); } else if (k === 'swap') Input.wheel = 1; else { Input.pressed.add(k); }
      }, { passive: false });
      b.addEventListener('touchmove', e => { e.preventDefault(); if (k !== 'fire') return; const t = e.changedTouches[0]; Input.mx += (t.clientX - last[0]) * 2.4; Input.my += (t.clientY - last[1]) * 2.1; last = [t.clientX, t.clientY]; }, { passive: false }); // aim while firing
      const up = e => { b.classList.remove('down'); if (k === 'fire') Input.lmb = false; }; b.addEventListener('touchend', up); b.addEventListener('touchcancel', up);
    }
    $('buildBar').addEventListener('click', e => { const b = e.target.closest('.bb'); if (b) { Base.sel = +b.dataset.i; Base.bar(); Audio.ui(); } });
  },
  // thumbs are clumsy: guns fire by themselves while a zombie is under the crosshair
  auto() {
    if (!Input.touch || !G.active || G.paused || Base.building || !G.player.alive) return; const d = Player.def(); if (!d || !Player.cur() || Player.cur().mag <= 0) return;
    const e = View.eye(), f = View.forward(); let on = false; for (const z of Z.list) { if (!z.alive || z.state === 'rise') continue; const dx = z.x - e.x, dy = 1.05 * z.s - e.y, dz = z.z - e.z, t = dx * f.x + dy * f.y + dz * f.z; if (t < 0 || t > Math.min(d.range, 45)) continue; const ox = dx - f.x * t, oy = dy - f.y * t, oz = dz - f.z * t; if (Math.hypot(ox, oz) < 0.4 * z.s * (z.T.wide || 1) && Math.abs(oy) < 0.95 * z.s && losClear(e.x, e.y, e.z, z.x, 1.1 * z.s, z.z)) { on = true; break; } }
    if (on) { Input.lmbPressed = true; Input.lmb = true; this.held = true; } else if (this.held) { this.held = false; if (!document.querySelector('#tbtns [data-k=fire].down')) Input.lmb = false; }
  }
};
