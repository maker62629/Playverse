/* ===== Flipside Courier: deterministic simulation core (no DOM) ===== */
var FC = (function () {
  'use strict';
  var T = 32;            // tile size in world px
  var DT = 1 / 60;       // fixed step
  // gravity directions: 0 down, 1 left, 2 up, 3 right
  var DIRS = [[0, 1], [-1, 0], [0, -1], [1, 0]];
  var ANG = [0, -Math.PI / 2, Math.PI, Math.PI / 2];
  var P = {
    G: 1500, MAXFALL: 690, RUN: 196, ACC_G: 2100, ACC_A: 1500, FRIC_G: 2600, FRIC_A: 900,
    OVER_DEC: 1500, JUMPV: 478, JUMP_CUT: 0.45, COYOTE: 9, JBUF: 10, FLIP_CD: 16,
    PH: 11, PK: 7, BH: 14, PUSH_MAX: 110, CONV: 84, GLASS_BREAK: 560, PLAT_SPEED: 66, PLAT_PAUSE: 36,
    LASER_PERIOD: 180, GRAB_R: 20
  };
  // tile ids
  var E = 0, WALL = 1, SPIKE = 2, GLASS = 3, CCW = 4, CW = 5, DOOR = 6, PLATE = 7, SWITCH = 8, LOCK = 9,
    EMIT = 10, EMIT_A = 11, EMIT_B = 12, PORTAL = 13, GRATE = 14, TRACK = 15, EXIT = 16, FIELD = 17;
  var TILE_CHARS = {
    '#': WALL, '^': SPIKE, 'G': GLASS, '<': CCW, '>': CW, 'A': DOOR, 'B': DOOR, 'C': DOOR,
    'a': PLATE, 'b': PLATE, 'c': PLATE, '1': SWITCH, '2': SWITCH, '3': SWITCH, '~': LOCK,
    'E': EMIT, 'T': EMIT_A, 't': EMIT_B, 'P': PORTAL, 'Q': PORTAL, 'U': PORTAL, 'V': PORTAL,
    '%': GRATE, ';': FIELD, '+': TRACK, 'X': EXIT
  };
  var CH = { A: 0, B: 1, C: 2, a: 0, b: 1, c: 2, '1': 0, '2': 1, '3': 2 };
  var PORTAL_ID = { P: 0, Q: 1, U: 2, V: 3 };
  var VALID = '.#^G<>ABCabc123~ETtPQUV%;+X@*K$=';

  function solidType(t) { return t === WALL || t === GLASS || t === CCW || t === CW || t === EMIT || t === EMIT_A || t === EMIT_B; }

  /* ---------- level parsing ---------- */
  function parseLevel(def) {
    var rows = def.map.slice();
    var H = rows.length, W = 0, i, x, y;
    for (i = 0; i < H; i++) W = Math.max(W, rows[i].length);
    var L = {
      name: def.name || 'Untitled', W: W, H: H, g: def.g || 0, par: def.par || 0, tip: def.tip || '',
      tiles: new Uint8Array(W * H), ch: new Int8Array(W * H), pid: new Int8Array(W * H),
      start: null, pkg: null, boxes: [], chips: [], plats: [], emitters: [], portals: [[], [], [], []],
      hasCh: [false, false, false], hint: def.hint || '', id: def.id || ''
    };
    L.ch.fill(-1); L.pid.fill(-1);
    var plat = [];
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        var c = rows[y][x] || '.';
        var idx = y * W + x;
        var t = TILE_CHARS[c];
        if (t !== undefined) {
          L.tiles[idx] = t;
          if (CH[c] !== undefined) { L.ch[idx] = CH[c]; if (t === DOOR) L.hasCh[CH[c]] = true; }
          if (t === PORTAL) { L.pid[idx] = PORTAL_ID[c]; L.portals[PORTAL_ID[c]].push(idx); }
          if (t === EMIT || t === EMIT_A || t === EMIT_B) L.emitters.push({ x: x, y: y, t: t });
        } else {
          L.tiles[idx] = E;
          if (c === '@') L.start = { x: x, y: y };
          else if (c === '*') L.pkg = { x: x, y: y };
          else if (c === 'K') L.boxes.push({ x: x, y: y });
          else if (c === '$') L.chips.push({ x: x, y: y });
          else if (c === '=') plat.push(idx);
        }
      }
    }
    // objects placed inside a lock zone keep the zone (start, package, crates, chips)
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var oc = rows[y][x];
      if (oc !== '@' && oc !== '*' && oc !== 'K' && oc !== '$' && oc !== '=' && oc !== '+') continue;
      var lk = function (xx, yy) { if (xx < 0 || yy < 0 || xx >= W || yy >= H) return false; var q = rows[yy][xx]; return q === '~' || ((q === '=' || q === '+') && (oc === '=' || oc === '+')); };
      if ((lk(x - 1, y) && lk(x + 1, y)) || (lk(x, y - 1) && lk(x, y + 1))) L.tiles[y * W + x] = LOCK;
    }
    // emitter directions (fire away from the wall behind)
    for (i = 0; i < L.emitters.length; i++) {
      var em = L.emitters[i];
      var sb = isWallish(L, em.x, em.y + 1), sa = isWallish(L, em.x, em.y - 1), sl = isWallish(L, em.x - 1, em.y), sr = isWallish(L, em.x + 1, em.y);
      if (sb && !sa) em.d = 2; else if (sa && !sb) em.d = 0; else if (sl && !sr) em.d = 3; else if (sr && !sl) em.d = 1; else em.d = 0;
    }
    // moving platforms: horizontal runs of '='
    var used = {};
    for (i = 0; i < plat.length; i++) {
      var id0 = plat[i]; if (used[id0]) continue;
      var py = Math.floor(id0 / W), px0 = id0 % W, px1 = px0;
      while (px1 + 1 < W && rows[py][px1 + 1] === '=') { px1++; used[py * W + px1] = 1; }
      used[id0] = 1;
      var len = px1 - px0 + 1, dx = 0, dy = 0, k;
      for (k = px1 + 1; k < W; k++) { if (rows[py][k] === '+') { dx = k - px1; break; } if (solidCh(rows[py][k])) break; }
      if (!dx) for (k = px0 - 1; k >= 0; k--) { if (rows[py][k] === '+') { dx = k - px0; break; } if (solidCh(rows[py][k])) break; }
      if (!dx && !dy) for (k = py + 1; k < H; k++) { if (rows[k][px0] === '+') { dy = k - py; break; } if (solidCh(rows[k][px0])) break; }
      if (!dx && !dy) for (k = py - 1; k >= 0; k--) { if (rows[k][px0] === '+') { dy = k - py; break; } if (solidCh(rows[k][px0])) break; }
      L.plats.push({ x: px0 * T, y: py * T, w: len * T, h: T, dx: dx * T, dy: dy * T });
    }
    return L;
  }
  function solidCh(c) { return c === '#' || c === 'G' || c === '<' || c === '>' || c === 'E' || c === 'T' || c === 't'; }
  function isWallish(L, x, y) { if (x < 0 || y < 0 || x >= L.W || y >= L.H) return true; var t = L.tiles[y * L.W + x]; return solidType(t) || t === DOOR || t === GRATE; }

  function validateLevel(def) {
    var errs = [];
    if (!def.map || !def.map.length) { errs.push('Empty map'); return errs; }
    var s = 0, x = 0, chips = 0, pk = 0, i, j, row;
    for (i = 0; i < def.map.length; i++) {
      row = def.map[i];
      for (j = 0; j < row.length; j++) {
        var c = row[j];
        if (VALID.indexOf(c) < 0) errs.push('Bad tile "' + c + '"');
        if (c === '@') s++; if (c === 'X') x++; if (c === '$') chips++; if (c === '*') pk++;
      }
    }
    if (s !== 1) errs.push(s ? 'Only one start (@) allowed' : 'Needs a start (@)');
    if (x < 1) errs.push('Needs an exit (X)');
    if (pk > 1) errs.push('Only one package (*) allowed');
    if (chips > 3) errs.push('At most 3 chips ($)');
    return errs;
  }

  /* ---------- world ---------- */
  function mkBody(kind, cx, cy, h) {
    return { kind: kind, x: cx, y: cy, vx: 0, vy: 0, h: h, gr: false, wasGr: false, plock: -1, alive: true, conv: 0, lastImpact: 0 };
  }
  function createWorld(L) {
    var w = {
      L: L, W: L.W, H: L.H, tiles: L.tiles.slice(), g: L.g, f: 0,
      p: mkBody('p', (L.start ? L.start.x : 1) * T + T / 2, (L.start ? L.start.y : 1) * T + T / 2, P.PH),
      k: null, carry: !L.pkg, boxes: [], chips: L.chips.map(function () { return false; }),
      open: [false, false, false], tog: [false, false, false], pressed: [false, false, false],
      onSwitch: -1, plats: [], coyote: 0, jbuf: 0, jumping: false, flipCd: 0, facing: 1,
      dead: null, won: false, ev: [], pushing: false, flips: 0, beams: []
    };
    if (L.pkg) w.k = mkBody('k', L.pkg.x * T + T / 2, L.pkg.y * T + T / 2, P.PK);
    else w.k = mkBody('k', w.p.x, w.p.y, P.PK);
    for (var i = 0; i < L.boxes.length; i++) w.boxes.push(mkBody('b', L.boxes[i].x * T + T / 2, L.boxes[i].y * T + T / 2, P.BH));
    for (i = 0; i < L.plats.length; i++) { var pl = L.plats[i]; w.plats.push({ x: pl.x, y: pl.y, w: pl.w, h: pl.h, px: pl.x, py: pl.y, def: pl }); }
    for (i = 0; i < 3; i++) w.open[i] = false;
    settle(w, w.p);
    if (!w.carry) settle(w, w.k);
    for (i = 0; i < w.boxes.length; i++) settle(w, w.boxes[i]);
    updatePlats(w, true);
    var d0 = DIRS[w.g];
    w.p.gr = touching(w, w.p, d0[0], d0[1]); if (w.p.gr) w.coyote = P.COYOTE;
    if (!w.carry) w.k.gr = touching(w, w.k, d0[0], d0[1]);
    for (i = 0; i < w.boxes.length; i++) w.boxes[i].gr = touching(w, w.boxes[i], d0[0], d0[1]);
    computeBeams(w);
    return w;
  }
  // snap a body onto the surface below it (in gravity dir) if within the tile
  function settle(w, b) {
    var d = DIRS[w.g];
    for (var i = 0; i < 4 * T; i++) {
      if (touching(w, b, d[0], d[1])) break;
      b.x += d[0]; b.y += d[1];
    }
  }
  function cloneWorld(w) {
    var c = {};
    for (var k in w) c[k] = w[k];
    c.tiles = w.tiles.slice();
    c.p = Object.assign({}, w.p); c.k = Object.assign({}, w.k);
    c.boxes = w.boxes.map(function (b) { return Object.assign({}, b); });
    c.chips = w.chips.slice(); c.open = w.open.slice(); c.tog = w.tog.slice(); c.pressed = w.pressed.slice();
    c.plats = w.plats.map(function (p) { return Object.assign({}, p); });
    c.ev = []; c.beams = w.beams.slice();
    return c;
  }

  /* ---------- collision helpers ---------- */
  function tileAt(w, tx, ty) { if (tx < 0 || ty < 0 || tx >= w.W || ty >= w.H) return WALL; return w.tiles[ty * w.W + tx]; }
  function tileSolidFor(w, tx, ty, kind) {
    var t = tileAt(w, tx, ty);
    if (solidType(t)) return true;
    if (t === DOOR) return !w.open[w.L.ch[ty * w.W + tx]];
    if (t === GRATE) return kind !== 'k';
    if (t === FIELD) return kind === 'k' || kind === 'b' || (kind === 'p' && w.carry);
    return false;
  }
  function overlapRect(ax0, ay0, ax1, ay1, bx0, by0, bx1, by1) { return ax0 < bx1 && ax1 > bx0 && ay0 < by1 && ay1 > by0; }
  // other solid bodies/platforms for body b
  function bodyBlockers(w, b) {
    var list = [];
    var i;
    for (i = 0; i < w.plats.length; i++) list.push(w.plats[i]);
    if (b.kind === 'p') { for (i = 0; i < w.boxes.length; i++) list.push(w.boxes[i]); }
    else {
      if (b.kind === 'b') list.push(w.p);
      for (i = 0; i < w.boxes.length; i++) if (w.boxes[i] !== b) list.push(w.boxes[i]);
      if (!w.carry && w.k !== b) list.push(w.k);
    }
    return list;
  }
  function rectOf(o) { if (o.h !== undefined && o.w === undefined) return [o.x - o.h, o.y - o.h, o.x + o.h, o.y + o.h]; return [o.x, o.y, o.x + o.w, o.y + o.h]; }
  function touching(w, b, dx, dy) {
    var x0 = b.x - b.h + dx, y0 = b.y - b.h + dy, x1 = b.x + b.h + dx, y1 = b.y + b.h + dy;
    return hitsSolid(w, b, x0, y0, x1, y1);
  }
  function hitsSolid(w, b, x0, y0, x1, y1) {
    var tx0 = Math.floor(x0 / T), tx1 = Math.floor((x1 - 1e-6) / T), ty0 = Math.floor(y0 / T), ty1 = Math.floor((y1 - 1e-6) / T);
    for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) if (tileSolidFor(w, tx, ty, b.kind)) return true;
    var bl = bodyBlockers(w, b);
    for (var i = 0; i < bl.length; i++) { var r = rectOf(bl[i]); if (overlapRect(x0, y0, x1, y1, r[0], r[1], r[2], r[3])) return true; }
    return false;
  }
  // move body along axis (0=x,1=y) by amt; returns true if blocked
  function moveAxis(w, b, axis, amt, speed, depth) {
    if (amt === 0) return false;
    var key = axis === 0 ? 'x' : 'y';
    b[key] += amt;
    var blocked = false, guard = 0;
    for (; ;) {
      if (++guard > 8) break;
      var x0 = b.x - b.h, y0 = b.y - b.h, x1 = b.x + b.h, y1 = b.y + b.h;
      var tx0 = Math.floor(x0 / T), tx1 = Math.floor((x1 - 1e-6) / T), ty0 = Math.floor(y0 / T), ty1 = Math.floor((y1 - 1e-6) / T);
      var limit = null, tx, ty;
      for (ty = ty0; ty <= ty1; ty++) for (tx = tx0; tx <= tx1; tx++) {
        if (!tileSolidFor(w, tx, ty, b.kind)) continue;
        if (tileAt(w, tx, ty) === GLASS && Math.abs(speed) >= P.GLASS_BREAK) { breakGlass(w, tx, ty); continue; }
        var edge = amt > 0 ? (axis === 0 ? tx * T : ty * T) - b.h : (axis === 0 ? tx * T + T : ty * T + T) + b.h;
        if (limit === null || (amt > 0 ? edge < limit : edge > limit)) limit = edge;
      }
      var bl = bodyBlockers(w, b);
      for (var i = 0; i < bl.length; i++) {
        var o = bl[i], r = rectOf(o);
        if (!overlapRect(b.x - b.h, b.y - b.h, b.x + b.h, b.y + b.h, r[0], r[1], r[2], r[3])) continue;
        // player pushes boxes along the lateral axis
        if (o.kind === 'b' && (b.kind === 'p' || b.kind === 'b') && (depth || 0) < 3 && axis !== gravAxis(w)) {
          var pen = amt > 0 ? (b.x - (axis === 0 ? 0 : 0), (axis === 0 ? b.x + b.h - r[0] : b.y + b.h - r[1])) : -(axis === 0 ? r[2] - (b.x - b.h) : r[3] - (b.y - b.h));
          moveAxis(w, o, axis, pen, 0, (depth || 0) + 1);
          if (b.kind === 'p') w.pushing = true;
          r = rectOf(o);
          if (!overlapRect(b.x - b.h, b.y - b.h, b.x + b.h, b.y + b.h, r[0], r[1], r[2], r[3])) continue;
        }
        var e2 = amt > 0 ? (axis === 0 ? r[0] : r[1]) - b.h : (axis === 0 ? r[2] : r[3]) + b.h;
        if (limit === null || (amt > 0 ? e2 < limit : e2 > limit)) limit = e2;
      }
      if (limit === null) break;
      // never resolve backwards past where this move started (prevents ejection through walls)
      var start = b[key] - amt;
      if (amt > 0 ? limit < start : limit > start) limit = start;
      b[key] = limit; blocked = true;
      break;
    }
    return blocked;
  }
  function gravAxis(w) { return DIRS[w.g][0] !== 0 ? 0 : 1; }
  function breakGlass(w, tx, ty) {
    w.tiles[ty * w.W + tx] = E;
    w.ev.push({ t: 'glass', x: tx * T + T / 2, y: ty * T + T / 2 });
  }

  /* ---------- platforms ---------- */
  function platPos(def, f) {
    var len = Math.abs(def.dx) + Math.abs(def.dy);
    if (!len) return [def.x, def.y];
    var travel = Math.round(len / P.PLAT_SPEED * 60), cyc = 2 * travel + 2 * P.PLAT_PAUSE;
    var t = f % cyc, u;
    if (t < P.PLAT_PAUSE) u = 0;
    else if (t < P.PLAT_PAUSE + travel) u = (t - P.PLAT_PAUSE) / travel;
    else if (t < 2 * P.PLAT_PAUSE + travel) u = 1;
    else u = 1 - (t - 2 * P.PLAT_PAUSE - travel) / travel;
    u = u * u * (3 - 2 * u);
    return [def.x + def.dx * u, def.y + def.dy * u];
  }
  function updatePlats(w, init) {
    for (var i = 0; i < w.plats.length; i++) {
      var pl = w.plats[i], pos = platPos(pl.def, w.f);
      if (init) { pl.x = pos[0]; pl.y = pos[1]; pl.px = pl.x; pl.py = pl.y; continue; }
      var dx = pos[0] - pl.x, dy = pos[1] - pl.y;
      if (!dx && !dy) { pl.px = pl.x; pl.py = pl.y; continue; }
      var bodies = [w.p].concat(w.carry ? [] : [w.k]).concat(w.boxes);
      var d = DIRS[w.g], riders = [], j, b;
      for (j = 0; j < bodies.length; j++) {
        b = bodies[j];
        // rider: platform is directly on the gravity side of body
        var x0 = b.x - b.h + d[0], y0 = b.y - b.h + d[1], x1 = b.x + b.h + d[0], y1 = b.y + b.h + d[1];
        if (overlapRect(x0, y0, x1, y1, pl.x, pl.y, pl.x + pl.w, pl.y + pl.h)) riders.push(b);
      }
      pl.px = pl.x; pl.py = pl.y;
      pl.x = pos[0]; pl.y = pos[1];
      // temporarily remove this platform from blockers while moving riders
      var saved = w.plats; w.plats = saved.filter(function (q) { return q !== pl; });
      for (j = 0; j < riders.length; j++) { moveAxis(w, riders[j], 0, dx, 0, 3); moveAxis(w, riders[j], 1, dy, 0, 3); }
      w.plats = saved;
      // push others out
      for (j = 0; j < bodies.length; j++) {
        b = bodies[j];
        if (riders.indexOf(b) >= 0) continue;
        if (!overlapRect(b.x - b.h, b.y - b.h, b.x + b.h, b.y + b.h, pl.x, pl.y, pl.x + pl.w, pl.y + pl.h)) continue;
        if (dx > 0) b.x = pl.x + pl.w + b.h; else if (dx < 0) b.x = pl.x - b.h;
        if (dy > 0) b.y = pl.y + pl.h + b.h; else if (dy < 0) b.y = pl.y - b.h;
        if (b.kind === 'b') {
          // keep velocity consistent
        }
        if (inTiles(w, b)) {
          if (b.kind === 'p') kill(w, 'crush');
          else if (b.kind === 'k') { w.dead = w.dead || 'pkgcrush'; w.ev.push({ t: 'pkgdie', x: b.x, y: b.y }); }
        }
      }
    }
  }
  function inTiles(w, b) {
    var x0 = b.x - b.h + 1, y0 = b.y - b.h + 1, x1 = b.x + b.h - 1, y1 = b.y + b.h - 1;
    var tx0 = Math.floor(x0 / T), tx1 = Math.floor(x1 / T), ty0 = Math.floor(y0 / T), ty1 = Math.floor(y1 / T);
    for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) if (tileSolidFor(w, tx, ty, b.kind)) return true;
    return false;
  }

  /* ---------- lasers ---------- */
  function laserOn(w, t, f) {
    if (t === EMIT) return true;
    var ph = (f % P.LASER_PERIOD) < P.LASER_PERIOD / 2;
    return t === EMIT_A ? ph : !ph;
  }
  function computeBeams(w) {
    var beams = [], L = w.L;
    for (var i = 0; i < L.emitters.length; i++) {
      var em = L.emitters[i];
      if (!laserOn(w, em.t, w.f)) continue;
      var d = DIRS[em.d];
      var cx = em.x * T + T / 2, cy = em.y * T + T / 2;
      // march tiles
      var tx = em.x, ty = em.y, n = 0;
      for (; ;) {
        tx += d[0]; ty += d[1]; n++;
        var t = tileAt(w, tx, ty);
        if (solidType(t) || (t === DOOR && !w.open[L.ch[ty * w.W + tx]]) || n > 80) break;
      }
      var dist = n * T - T / 2; // from emitter center to the blocking tile face
      // bodies/platforms that block
      var hw = 3;
      var bx0, by0, bx1, by1;
      var cand = w.plats.concat(w.boxes);
      for (var j = 0; j < cand.length; j++) {
        var r = rectOf(cand[j]), dd;
        if (d[0] !== 0) {
          if (!(r[1] < cy + hw && r[3] > cy - hw)) continue;
          dd = d[0] > 0 ? r[0] - cx : cx - r[2];
        } else {
          if (!(r[0] < cx + hw && r[2] > cx - hw)) continue;
          dd = d[1] > 0 ? r[1] - cy : cy - r[3];
        }
        if (dd > 0 && dd < dist) dist = dd;
      }
      var s0 = T / 2 - 4;
      if (d[0] > 0) { bx0 = cx + s0; bx1 = cx + dist; by0 = cy - hw; by1 = cy + hw; }
      else if (d[0] < 0) { bx0 = cx - dist; bx1 = cx - s0; by0 = cy - hw; by1 = cy + hw; }
      else if (d[1] > 0) { by0 = cy + s0; by1 = cy + dist; bx0 = cx - hw; bx1 = cx + hw; }
      else { by0 = cy - dist; by1 = cy - s0; bx0 = cx - hw; bx1 = cx + hw; }
      beams.push([bx0, by0, bx1, by1, em.d]);
    }
    w.beams = beams;
  }

  function kill(w, why) { if (!w.dead) { w.dead = why; w.ev.push({ t: 'die', why: why, x: w.p.x, y: w.p.y }); } }

  function approach(v, t, a) { return v < t ? Math.min(v + a, t) : Math.max(v - a, t); }

  /* ---------- body physics ---------- */
  function physBody(w, b, mv) {
    var d = DIRS[w.g], r = [d[1], -d[0]];
    var vl = b.vx * r[0] + b.vy * r[1], vd = b.vx * d[0] + b.vy * d[1];
    var gr = b.gr;
    if (b.kind === 'p') {
      var maxs = w.pushing ? P.PUSH_MAX : w.mods && w.mods.speed ? P.RUN * w.mods.speed : P.RUN;
      if (mv !== 0) {
        var acc = gr ? P.ACC_G : P.ACC_A;
        if (vl * mv < 0) acc *= 1.6;
        if (Math.abs(vl) > maxs && vl * mv > 0) vl = approach(vl, mv * maxs, P.OVER_DEC * DT);
        else vl = approach(vl, mv * maxs, acc * DT);
      } else vl = approach(vl, 0, (gr ? P.FRIC_G : (Math.abs(vl) > P.RUN ? P.OVER_DEC : P.FRIC_A)) * DT);
    } else {
      vl = approach(vl, 0, (gr ? 2600 : 300) * DT);
    }
    vd = Math.min(vd + P.G * DT, P.MAXFALL);
    return [vl, vd, r, d];
  }
  function integrate(w, b, vl, vd, r, d) {
    b.vx = r[0] * vl + d[0] * vd; b.vy = r[1] * vl + d[1] * vd;
    var preVd = vd;
    // conveyor carry
    var cx = 0, cy = 0;
    if (b.gr && b.conv) { cx = r[0] * b.conv * P.CONV * DT; cy = r[1] * b.conv * P.CONV * DT; }
    var hx = moveAxis(w, b, 0, b.vx * DT + cx, b.vx, 0);
    if (hx) b.vx = 0;
    var hy = moveAxis(w, b, 1, b.vy * DT + cy, b.vy, 0);
    if (hy) b.vy = 0;
    b.wasGr = b.gr;
    b.gr = touching(w, b, d[0], d[1]);
    b.lastImpact = 0;
    if (b.gr && !b.wasGr) b.lastImpact = Math.max(0, preVd);
    // conveyor detection
    b.conv = 0;
    if (b.gr) {
      var x0 = b.x - b.h + d[0] * 2, y0 = b.y - b.h + d[1] * 2, x1 = b.x + b.h + d[0] * 2, y1 = b.y + b.h + d[1] * 2;
      var tx0 = Math.floor(x0 / T), tx1 = Math.floor((x1 - 1e-6) / T), ty0 = Math.floor(y0 / T), ty1 = Math.floor((y1 - 1e-6) / T);
      for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) {
        var t = tileAt(w, tx, ty);
        if (t === CW) b.conv = 1; else if (t === CCW) b.conv = -1;
      }
    }
  }

  function inField(w, b) {
    var tx0 = Math.floor((b.x - b.h) / T), tx1 = Math.floor((b.x + b.h - 1e-6) / T), ty0 = Math.floor((b.y - b.h) / T), ty1 = Math.floor((b.y + b.h - 1e-6) / T);
    for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) if (tileAt(w, tx, ty) === FIELD) return true;
    return false;
  }
  function centerTile(w, b) { return [Math.floor(b.x / T), Math.floor(b.y / T)]; }
  function inLock(w) { var c = centerTile(w, w.p); return tileAt(w, c[0], c[1]) === LOCK; }
  function canFlip(w) { return w.flipCd <= 0 && !inLock(w); }

  function portalCheck(w, b) {
    var c = centerTile(w, b), idx = c[1] * w.W + c[0];
    var t = tileAt(w, c[0], c[1]);
    if (t !== PORTAL) { b.plock = -1; return; }
    if (b.plock === idx) return;
    var pid = w.L.pid[idx], partner = pid ^ 1;
    var list = w.L.portals[partner];
    if (!list.length) return;
    var dst = list[0], dx = (dst % w.W) * T + T / 2, dy = Math.floor(dst / w.W) * T + T / 2;
    var ox = b.x, oy = b.y;
    b.x = dx; b.y = dy;
    if (hitsSolid(w, b, b.x - b.h, b.y - b.h, b.x + b.h, b.y + b.h)) { b.x = ox; b.y = oy; b.plock = idx; return; }
    b.plock = dst;
    w.ev.push({ t: 'portal', x: ox, y: oy, x2: dx, y2: dy, kind: b.kind });
  }

  function bodyOverTile(b, tx, ty, inset) {
    return overlapRect(b.x - b.h, b.y - b.h, b.x + b.h, b.y + b.h, tx * T + inset, ty * T + inset, tx * T + T - inset, ty * T + T - inset);
  }

  /* ---------- main step ---------- */
  // inp: {mv:-1|0|1, jump:bool(held), jp:bool(pressed), flip:-1..3 (world dir), act:bool}
  function step(w, inp) {
    w.ev = [];
    if (w.dead || w.won) return;
    w.f++;
    var p = w.p, d, i;
    w.pushing = false;
    // flip
    if (inp.flip >= 0 && inp.flip !== w.g) {
      if (canFlip(w)) {
        var old = w.g; w.g = inp.flip; w.flipCd = w.mods && w.mods.noCd ? 0 : P.FLIP_CD; w.flips++;
        p.gr = false; w.coyote = 0; w.jumping = false;
        if (w.k) w.k.gr = false;
        for (i = 0; i < w.boxes.length; i++) w.boxes[i].gr = false;
        w.ev.push({ t: 'flip', from: old, to: w.g });
      } else w.ev.push({ t: 'noflip', lock: inLock(w) });
    }
    if (w.flipCd > 0) w.flipCd--;
    // platforms
    updatePlats(w, false);
    if (w.dead) return;
    // player
    var mv = inp.mv || 0;
    if (mv) w.facing = mv;
    if (inp.jp) w.jbuf = P.JBUF; else if (w.jbuf > 0) w.jbuf--;
    var res = physBody(w, p, mv);
    var vl = res[0], vd = res[1];
    if (w.jbuf > 0 && w.coyote > 0) {
      vd = -P.JUMPV; w.jbuf = 0; w.coyote = 0; w.jumping = true;
      w.ev.push({ t: 'jump', x: p.x, y: p.y });
    }
    else if (w.mods && w.mods.djump && inp.jp && w.coyote <= 0 && !p.gr && !w.djUsed) {
      vd = -P.JUMPV; w.jbuf = 0; w.jumping = true; w.djUsed = true;
      w.ev.push({ t: 'jump', x: p.x, y: p.y, air: true });
    }
    if (w.jumping && !inp.jump && vd < 0) { vd *= P.JUMP_CUT; w.jumping = false; }
    if (vd >= 0) w.jumping = false;
    integrate(w, p, vl, vd, res[2], res[3]);
    if (p.gr) { w.coyote = P.COYOTE; w.djUsed = false; } else if (w.coyote > 0) w.coyote--;
    if (p.gr && !p.wasGr) w.ev.push({ t: 'land', x: p.x, y: p.y, v: p.lastImpact, kind: 'p' });
    // package
    var k = w.k;
    if (w.carry) { k.x = p.x; k.y = p.y; k.vx = p.vx; k.vy = p.vy; }
    if (inp.act) {
      if (w.carry) {
        // set down in front if room, else at feet
        d = DIRS[w.g]; var r = [d[1], -d[0]];
        var off = P.PH + P.PK + 1;
        var nx = p.x + r[0] * w.facing * off, ny = p.y + r[1] * w.facing * off;
        // align to the floor side of the bot
        nx += d[0] * (P.PH - P.PK); ny += d[1] * (P.PH - P.PK);
        k.x = nx; k.y = ny;
        if (hitsSolid(w, k, k.x - k.h, k.y - k.h, k.x + k.h, k.y + k.h)) {
          k.x = p.x + d[0] * (P.PH - P.PK); k.y = p.y + d[1] * (P.PH - P.PK);
          if (hitsSolid(w, k, k.x - k.h, k.y - k.h, k.x + k.h, k.y + k.h)) { k.x = p.x; k.y = p.y; }
        }
        k.vx = p.vx * 0.5; k.vy = p.vy * 0.5; k.gr = false; k.plock = p.plock;
        w.carry = false;
        w.ev.push({ t: 'drop', x: k.x, y: k.y });
      } else {
        var R = P.GRAB_R + (w.mods && w.mods.magnet || 0);
        if (Math.abs(k.x - p.x) < p.h + k.h + R && Math.abs(k.y - p.y) < p.h + k.h + R && !inField(w, p)) {
          w.carry = true; w.ev.push({ t: 'pickup', x: k.x, y: k.y });
          k.x = p.x; k.y = p.y;
        } else w.ev.push({ t: 'nograb' });
      }
    }
    if (!w.carry) {
      res = physBody(w, k, 0);
      integrate(w, k, res[0], res[1], res[2], res[3]);
      if (k.gr && !k.wasGr && k.lastImpact > 120) w.ev.push({ t: 'land', x: k.x, y: k.y, v: k.lastImpact, kind: 'k' });
    }
    for (i = 0; i < w.boxes.length; i++) {
      var b = w.boxes[i];
      res = physBody(w, b, 0);
      integrate(w, b, res[0], res[1], res[2], res[3]);
      if (b.gr && !b.wasGr && b.lastImpact > 120) w.ev.push({ t: 'land', x: b.x, y: b.y, v: b.lastImpact, kind: 'b' });
    }
    // portals
    portalCheck(w, p);
    if (w.carry) { k.x = p.x; k.y = p.y; k.plock = p.plock; } else portalCheck(w, k);
    for (i = 0; i < w.boxes.length; i++) portalCheck(w, w.boxes[i]);
    // triggers: chips, switches, plates, spikes, exit
    var L = w.L;
    var px0 = Math.floor((p.x - p.h) / T), px1 = Math.floor((p.x + p.h - 1e-6) / T), py0 = Math.floor((p.y - p.h) / T), py1 = Math.floor((p.y + p.h - 1e-6) / T);
    var sw = -1, tx, ty;
    for (ty = py0; ty <= py1; ty++) for (tx = px0; tx <= px1; tx++) {
      var t = tileAt(w, tx, ty);
      if (t === SPIKE && bodyOverTile(p, tx, ty, 7)) kill(w, 'spike');
      else if (t === SWITCH && bodyOverTile(p, tx, ty, 6)) sw = L.ch[ty * w.W + tx];
      else if (t === EXIT && bodyOverTile(p, tx, ty, 8)) {
        if (w.carry) { if (!w.won && !w.dead) { w.won = true; w.ev.push({ t: 'win', x: p.x, y: p.y }); } }
        else if (!w.exitNag) { w.exitNag = true; w.ev.push({ t: 'needpkg' }); }
      }
    }
    if (!(px0 <= 0 && false)) { /* noop */ }
    // exitNag resets when leaving exit
    var onExit = false;
    for (ty = py0; ty <= py1; ty++) for (tx = px0; tx <= px1; tx++) if (tileAt(w, tx, ty) === EXIT) onExit = true;
    if (!onExit) w.exitNag = false;
    for (i = 0; i < L.chips.length; i++) {
      if (w.chips[i]) continue;
      var c = L.chips[i];
      var ccx = c.x * T + T / 2, ccy = c.y * T + T / 2;
      var cr = p.h + 9 + (w.mods && w.mods.magnet || 0);
      if (Math.abs(ccx - p.x) < cr && Math.abs(ccy - p.y) < cr) { w.chips[i] = true; w.ev.push({ t: 'chip', x: ccx, y: ccy, i: i }); }
    }
    if (sw >= 0 && w.onSwitch !== sw) { w.tog[sw] = !w.tog[sw]; w.ev.push({ t: 'switch', ch: sw, on: w.tog[sw], x: p.x, y: p.y }); }
    w.onSwitch = sw;
    // plates
    var pressed = [false, false, false];
    var occ = [p].concat(w.carry ? [] : [k]).concat(w.boxes);
    for (i = 0; i < occ.length; i++) {
      var o = occ[i];
      var ox0 = Math.floor((o.x - o.h) / T), ox1 = Math.floor((o.x + o.h - 1e-6) / T), oy0 = Math.floor((o.y - o.h) / T), oy1 = Math.floor((o.y + o.h - 1e-6) / T);
      for (ty = oy0; ty <= oy1; ty++) for (tx = ox0; tx <= ox1; tx++) if (o.gr && tileAt(w, tx, ty) === PLATE && bodyOverTile(o, tx, ty, 4)) pressed[L.ch[ty * w.W + tx]] = true;
    }
    for (i = 0; i < 3; i++) {
      if (pressed[i] !== w.pressed[i]) w.ev.push({ t: 'plate', ch: i, on: pressed[i] });
      w.pressed[i] = pressed[i];
      var want = pressed[i] !== w.tog[i];
      if (want !== w.open[i]) {
        if (!want && doorBlocked(w, i)) continue;
        w.open[i] = want;
        w.ev.push({ t: 'door', ch: i, open: want });
      }
    }
    // lasers
    computeBeams(w);
    for (i = 0; i < w.beams.length; i++) {
      var bm = w.beams[i];
      if (overlapRect(p.x - p.h + 3, p.y - p.h + 3, p.x + p.h - 3, p.y + p.h - 3, bm[0], bm[1], bm[2], bm[3])) kill(w, 'laser');
      else if (!w.carry && !(w.mods && w.mods.insul) && overlapRect(k.x - k.h + 2, k.y - k.h + 2, k.x + k.h - 2, k.y + k.h - 2, bm[0], bm[1], bm[2], bm[3])) {
        if (!w.dead) { w.dead = 'pkglaser'; w.ev.push({ t: 'pkgdie', x: k.x, y: k.y }); }
      }
    }
    if (w.won && w.dead) w.won = false;
  }
  function doorBlocked(w, ch) {
    var bodies = [w.p].concat(w.carry ? [] : [w.k]).concat(w.boxes);
    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      var tx0 = Math.floor((b.x - b.h) / T), tx1 = Math.floor((b.x + b.h - 1e-6) / T), ty0 = Math.floor((b.y - b.h) / T), ty1 = Math.floor((b.y + b.h - 1e-6) / T);
      for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) if (tileAt(w, tx, ty) === DOOR && w.L.ch[ty * w.W + tx] === ch) return true;
    }
    return false;
  }

  /* ---------- input recordings (for hints / tests) ---------- */
  // encode a frame input as a char: bits mv(2) jump(1) jp(1) act(1) ; flips as separate tokens
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function encInput(i) {
    var m = i.mv === -1 ? 1 : i.mv === 1 ? 2 : 0;
    var f = i.flip >= 0 ? i.flip + 1 : 0;
    return m | (i.jump ? 4 : 0) | (i.jp ? 8 : 0) | (i.act ? 16 : 0) | (f ? 32 : 0) | (f ? 0 : 0);
  }
  // recording format: tokens "<char><count>" where char codes input without flip; flip tokens "!d"
  function encodeRec(frames) {
    var out = '', i = 0;
    while (i < frames.length) {
      var fr = frames[i];
      if (fr.flip >= 0) out += '!' + fr.flip;
      var code = (fr.mv === -1 ? 1 : fr.mv === 1 ? 2 : 0) | (fr.jump ? 4 : 0) | (fr.jp ? 8 : 0) | (fr.act ? 16 : 0);
      var n = 1;
      while (i + n < frames.length && frames[i + n].flip < 0) {
        var f2 = frames[i + n];
        var c2 = (f2.mv === -1 ? 1 : f2.mv === 1 ? 2 : 0) | (f2.jump ? 4 : 0) | (f2.jp ? 8 : 0) | (f2.act ? 16 : 0);
        if (c2 !== code || (code & 24)) break;
        n++;
      }
      out += B64[code] + (n > 1 ? n : '');
      i += n;
    }
    return out;
  }
  function decodeRec(s) {
    var frames = [], i = 0, pendingFlip = -1;
    while (i < s.length) {
      var ch = s[i];
      if (ch === '!') { pendingFlip = +s[i + 1]; i += 2; continue; }
      var code = B64.indexOf(ch); i++;
      var num = '';
      while (i < s.length && s[i] >= '0' && s[i] <= '9') num += s[i++];
      var n = num ? +num : 1;
      for (var j = 0; j < n; j++) {
        frames.push({ mv: (code & 3) === 1 ? -1 : (code & 3) === 2 ? 1 : 0, jump: !!(code & 4), jp: !!(code & 8), act: !!(code & 16), flip: j === 0 ? pendingFlip : -1 });
        if (j === 0) pendingFlip = -1;
      }
    }
    return frames;
  }

  /* ---------- share codes ---------- */
  function rle(s) {
    var out = '', i = 0;
    while (i < s.length) { var c = s[i], n = 1; while (s[i + n] === c && n < 99) n++; out += (n > 2 ? n : (n === 2 ? c : '')) + c; i += n; }
    return out;
  }
  function unrle(s) {
    var out = '', i = 0;
    while (i < s.length) {
      var num = ''; while (s[i] >= '0' && s[i] <= '9') num += s[i++];
      var c = s[i++]; out += num ? new Array(+num + 1).join(c) : c;
    }
    return out;
  }
  function b64enc(str) {
    var bytes = [], i;
    for (i = 0; i < str.length; i++) { var c = str.charCodeAt(i); if (c < 128) bytes.push(c); else bytes.push(63); }
    var out = '';
    for (i = 0; i < bytes.length; i += 3) {
      var n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
      out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '') + (i + 2 < bytes.length ? B64[n & 63] : '');
    }
    return out;
  }
  function b64dec(s) {
    var out = '', i, bits = 0, val = 0;
    for (i = 0; i < s.length; i++) {
      var v = B64.indexOf(s[i]); if (v < 0) throw new Error('bad code');
      val = (val << 6) | v; bits += 6;
      if (bits >= 8) { bits -= 8; out += String.fromCharCode((val >> bits) & 255); }
    }
    return out;
  }
  function exportCode(def) {
    var name = (def.name || 'Custom').replace(/[|\n]/g, ' ').slice(0, 24);
    var body = name + '|' + (def.g || 0) + '|' + def.map[0].length + '|' + rle(def.map.join(''));
    var sum = 0; for (var i = 0; i < body.length; i++) sum = (sum * 31 + body.charCodeAt(i)) % 4093;
    return 'FC1-' + b64enc(body) + '-' + B64[sum >> 6] + B64[sum & 63];
  }
  function importCode(code) {
    code = String(code).replace(/\s+/g, '');
    var m = /^FC1-([A-Za-z0-9_\-]+?)-([A-Za-z0-9_\-]{2})$/.exec(code);
    if (!m) throw new Error('That does not look like a Flipside code.');
    var body = b64dec(m[1]);
    var sum = 0; for (var i = 0; i < body.length; i++) sum = (sum * 31 + body.charCodeAt(i)) % 4093;
    if (B64[sum >> 6] + B64[sum & 63] !== m[2]) throw new Error('Code is damaged (checksum failed).');
    var parts = body.split('|');
    if (parts.length !== 4) throw new Error('Code is damaged.');
    var w = +parts[2], flat = unrle(parts[3]);
    if (!(w >= 8 && w <= 48) || flat.length % w) throw new Error('Code has a bad size.');
    var map = [];
    for (i = 0; i < flat.length; i += w) map.push(flat.slice(i, i + w));
    if (map.length < 6 || map.length > 32) throw new Error('Code has a bad size.');
    var def = { name: parts[0] || 'Custom', g: (+parts[1]) & 3, map: map };
    var errs = validateLevel(def);
    if (errs.length) throw new Error(errs[0]);
    return def;
  }

  return {
    T: T, DT: DT, DIRS: DIRS, ANG: ANG, P: P,
    TL: { E: E, WALL: WALL, SPIKE: SPIKE, GLASS: GLASS, CCW: CCW, CW: CW, DOOR: DOOR, PLATE: PLATE, SWITCH: SWITCH, LOCK: LOCK, EMIT: EMIT, EMIT_A: EMIT_A, EMIT_B: EMIT_B, PORTAL: PORTAL, GRATE: GRATE, TRACK: TRACK, EXIT: EXIT, FIELD: FIELD },
    parseLevel: parseLevel, validateLevel: validateLevel, createWorld: createWorld, cloneWorld: cloneWorld, step: step,
    tileAt: tileAt, tileSolidFor: tileSolidFor, canFlip: canFlip, inLock: inLock, laserOn: laserOn,
    encodeRec: encodeRec, decodeRec: decodeRec, exportCode: exportCode, importCode: importCode, solidType: solidType
  };
})();
if (typeof module !== 'undefined') module.exports = FC;

