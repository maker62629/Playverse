'use strict';
// ===== ROTFALL: effects (particles, tracers, decals, flashes) =====
class PSys {
  constructor(n, additive) {
    this.n = n; this.i = 0;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.size = new Float32Array(n);
    this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n); this.grav = new Float32Array(n); this.drag = new Float32Array(n); this.grow = new Float32Array(n); this.base = new Float32Array(n * 4); this.s0 = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: true,
      uniforms: Object.assign({ scale: { value: 600 } }, THREE.UniformsLib.fog),
      vertexShader: `attribute float size; attribute vec4 color; varying vec4 vC; uniform float scale;
        #include <fog_pars_vertex>
        void main(){ vC = color; vec4 mvPosition = modelViewMatrix*vec4(position,1.0); gl_PointSize = size*scale/max(-mvPosition.z,0.1); gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `varying vec4 vC;
        #include <fog_pars_fragment>
        void main(){ vec2 p = gl_PointCoord*2.0-1.0; float d = dot(p,p); if(d>1.0) discard; float a = vC.a*(1.0-d)*(1.0-d*0.3); gl_FragColor = vec4(vC.rgb, a);
        #include <fog_fragment>
        }`
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 2;
  }
  emit(x, y, z, vx, vy, vz, life, size, r, g, b, a = 1, grav = 0, drag = 0, grow = 0) {
    const i = this.i; this.i = (this.i + 1) % this.n;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.max[i] = life; this.s0[i] = size; this.size[i] = size; this.grav[i] = grav; this.drag[i] = drag; this.grow[i] = grow;
    this.base[i * 4] = r; this.base[i * 4 + 1] = g; this.base[i * 4 + 2] = b; this.base[i * 4 + 3] = a;
  }
  update(dt) {
    const P = this.pos, V = this.vel, C = this.col;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { if (C[i * 4 + 3] !== 0) { C[i * 4 + 3] = 0; this.size[i] = 0; } continue; }
      this.life[i] -= dt; const t = clamp(this.life[i] / this.max[i], 0, 1);
      const dg = Math.exp(-this.drag[i] * dt);
      V[i * 3] *= dg; V[i * 3 + 1] = V[i * 3 + 1] * dg - this.grav[i] * dt; V[i * 3 + 2] *= dg;
      P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
      if (P[i * 3 + 1] < 0.02) { P[i * 3 + 1] = 0.02; V[i * 3 + 1] *= -0.2; V[i * 3] *= 0.6; V[i * 3 + 2] *= 0.6; }
      this.size[i] = this.s0[i] * (1 + this.grow[i] * (1 - t));
      C[i * 4] = this.base[i * 4]; C[i * 4 + 1] = this.base[i * 4 + 1]; C[i * 4 + 2] = this.base[i * 4 + 2]; C[i * 4 + 3] = this.base[i * 4 + 3] * Math.min(1, t * 2.2);
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true; this.geo.attributes.size.needsUpdate = true;
  }
  clear() { this.life.fill(0); }
}
const FX = {
  add: null, norm: null, tracers: null, decals: [], decalI: 0, shake: 0, flashL: null, flashT: 0, expL: [], arcs: [],
  init() {
    this.add = new PSys(2400, true); this.norm = new PSys(2400, false);
    scene.add(this.add.points); scene.add(this.norm.points);
    // tracers
    const M = 160; this.trM = M; this.trPos = new Float32Array(M * 6); this.trCol = new Float32Array(M * 6); this.trLife = new Float32Array(M); this.trMax = new Float32Array(M); this.trBase = new Float32Array(M * 3); this.trI = 0;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.trPos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.trCol, 3).setUsage(THREE.DynamicDrawUsage));
    this.tracers = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.tracers.frustumCulled = false; scene.add(this.tracers);
    // decals
    const dg = new THREE.PlaneGeometry(1, 1); dg.rotateX(-Math.PI / 2);
    const blood = new THREE.MeshBasicMaterial({ map: TEX.decal(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, fog: true, color: 0x8a8a8a });
    const scorch = new THREE.MeshBasicMaterial({ map: TEX.scorch(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, fog: true });
    this.decalMats = { blood, scorch };
    for (let i = 0; i < (LITE ? 30 : 70); i++) { const m = new THREE.Mesh(dg, blood); m.visible = false; m.renderOrder = 1; scene.add(m); this.decals.push(m); }
    this.flashL = new THREE.PointLight(0xffb060, 0, 12, 1.8); scene.add(this.flashL);
    for (let i = 0; i < (LITE ? 1 : 2); i++) { const L = new THREE.PointLight(0xff8030, 0, 22, 1.6); scene.add(L); this.expL.push({ L, t: 0 }); }
  },
  reset() { this.add.clear(); this.norm.clear(); this.trLife.fill(0); for (const d of this.decals) d.visible = false; this.shake = 0; this.flashL.intensity = 0; for (const e of this.expL) { e.t = 0; e.L.intensity = 0; } },
  update(dt) {
    this.add.update(dt); this.norm.update(dt);
    for (let i = 0; i < this.trM; i++) {
      if (this.trLife[i] <= 0) { if (this.trCol[i * 6] !== 0 || this.trCol[i * 6 + 1] !== 0) for (let k = 0; k < 6; k++) this.trCol[i * 6 + k] = 0; continue; }
      this.trLife[i] -= dt; const t = clamp(this.trLife[i] / this.trMax[i], 0, 1);
      for (let k = 0; k < 2; k++) for (let c = 0; c < 3; c++) this.trCol[i * 6 + k * 3 + c] = this.trBase[i * 3 + c] * t * (k ? 1 : 0.35);
    }
    this.tracers.geometry.attributes.position.needsUpdate = true; this.tracers.geometry.attributes.color.needsUpdate = true;
    if (this.flashT > 0) { this.flashT -= dt; this.flashL.intensity = Math.max(0, this.flashT / 0.06) * 8; } else this.flashL.intensity = 0;
    for (const e of this.expL) if (e.t > 0) { e.t -= dt; e.L.intensity = Math.max(0, e.t / 0.5) ** 2 * 90; }
    for (const d of this.decals) if (d.visible && d.userData.fade) { d.userData.fade -= dt; if (d.userData.fade < 0) d.visible = false; }
    this.shake = Math.max(0, this.shake - dt * 2.5);
  },
  tracer(ax, ay, az, bx, by, bz, r = 1, g = 0.8, b = 0.45, life = 0.06) {
    const i = this.trI; this.trI = (this.trI + 1) % this.trM;
    this.trPos.set([ax, ay, az, bx, by, bz], i * 6); this.trLife[i] = life; this.trMax[i] = life; this.trBase[i * 3] = r; this.trBase[i * 3 + 1] = g; this.trBase[i * 3 + 2] = b;
  },
  arc(ax, ay, az, bx, by, bz) {
    // jagged electric arc using several tracer segments
    const segs = 7; let px = ax, py = ay, pz = az; const len = Math.hypot(bx - ax, by - ay, bz - az);
    for (let s = 1; s <= segs; s++) {
      const t = s / segs, j = s === segs ? 0 : len * 0.06;
      const nx = lerp(ax, bx, t) + rand(-j, j), ny = lerp(ay, by, t) + rand(-j, j), nz = lerp(az, bz, t) + rand(-j, j);
      this.tracer(px, py, pz, nx, ny, nz, 0.55, 0.8, 1.0, 0.12); this.tracer(px, py, pz, nx, ny, nz, 0.3, 0.5, 1.0, 0.18);
      px = nx; py = ny; pz = nz;
    }
    for (let i = 0; i < 6; i++) this.add.emit(bx, by, bz, rand(-3, 3), rand(-1, 3), rand(-3, 3), 0.25, 0.08, 0.5, 0.75, 1, 1, 4, 2);
  },
  muzzle(x, y, z, dx, dy, dz, big = 1) {
    this.flashL.position.set(x, y, z); this.flashT = 0.06; this.flashL.color.setHex(0xffb060);
    for (let i = 0; i < 5 * big; i++) { const s = rand(2, 9); this.add.emit(x, y, z, dx * s + rand(-1, 1), dy * s + rand(-1, 1), dz * s + rand(-1, 1), rand(0.04, 0.09), rand(0.04, 0.1) * big, 1, rand(0.55, 0.8), 0.25, 1, 0, 8); }
    for (let i = 0; i < 2 * big; i++) this.norm.emit(x, y, z, dx * 1.5 + rand(-0.3, 0.3), dy * 1.5 + rand(0, 0.5), dz * 1.5 + rand(-0.3, 0.3), rand(0.25, 0.45), 0.07, 0.6, 0.58, 0.55, 0.12, -0.4, 2, 1.6);
  },
  blood(x, y, z, nx, nz, amount = 1, col = [0.45, 0.03, 0.02]) {
    for (let i = 0; i < 10 * amount; i++) { const s = rand(1, 5); this.norm.emit(x, y, z, nx * s + rand(-2, 2), rand(0.5, 4), nz * s + rand(-2, 2), rand(0.35, 0.8), rand(0.05, 0.13), col[0] * rand(0.8, 1.3), col[1], col[2], 0.95, 12, 1); }
    for (let i = 0; i < 3 * amount; i++) this.norm.emit(x, y, z, rand(-0.6, 0.6), rand(0, 0.8), rand(-0.6, 0.6), rand(0.4, 0.7), rand(0.2, 0.35), col[0] * 0.8, col[1], col[2], 0.6, 1, 3, 1.5);
  },
  spark(x, y, z, nx = 0, ny = 1, nz = 0) {
    for (let i = 0; i < 7; i++) { const s = rand(2, 7); this.add.emit(x, y, z, nx * s + rand(-3, 3), ny * s + rand(-1, 3), nz * s + rand(-3, 3), rand(0.1, 0.3), rand(0.03, 0.06), 1, 0.75, 0.35, 1, 12, 1); }
    for (let i = 0; i < 3; i++) this.norm.emit(x, y, z, nx + rand(-0.5, 0.5), rand(0.2, 1), nz + rand(-0.5, 0.5), rand(0.5, 1), rand(0.15, 0.3), 0.5, 0.46, 0.4, 0.45, -0.2, 2, 2.5);
  },
  dust(x, y, z, n = 6, col = [0.45, 0.4, 0.33]) { for (let i = 0; i < n; i++) this.norm.emit(x + rand(-0.3, 0.3), y, z + rand(-0.3, 0.3), rand(-1, 1), rand(0.3, 1.5), rand(-1, 1), rand(0.6, 1.2), rand(0.3, 0.6), col[0], col[1], col[2], 0.28, -0.1, 1.5, 1.6); },
  fire(x, y, z, scale = 1) {
    this.add.emit(x + rand(-0.15, 0.15) * scale, y, z + rand(-0.15, 0.15) * scale, rand(-0.3, 0.3), rand(1.2, 2.4) * scale, rand(-0.3, 0.3), rand(0.3, 0.6), rand(0.25, 0.45) * scale, 1, rand(0.35, 0.6), 0.1, 0.85, -1, 1, -0.6);
    if (Math.random() < 0.3) this.norm.emit(x, y + 0.6 * scale, z, rand(-0.3, 0.3), rand(1, 2), rand(-0.3, 0.3), rand(1, 1.8), 0.4 * scale, 0.12, 0.1, 0.09, 0.35, -0.3, 0.5, 3);
  },
  flame(x, y, z, dx, dy, dz, spd) {
    for (let i = 0; i < 3; i++) {
      const s = spd * rand(0.8, 1.1);
      this.add.emit(x, y, z, dx * s + rand(-1, 1), dy * s + rand(-0.5, 1), dz * s + rand(-1, 1), rand(0.35, 0.55), rand(0.15, 0.3), 1, rand(0.35, 0.65), rand(0.05, 0.15), 0.9, -2, 1.6, 7);
    }
    if (Math.random() < 0.4) this.norm.emit(x + dx * 4, y + dy * 4 + 0.3, z + dz * 4, dx * 2, 1.5, dz * 2, 1.2, 0.5, 0.1, 0.09, 0.08, 0.35, -0.4, 1, 3);
  },
  acid(x, y, z, n = 10) { for (let i = 0; i < n; i++) this.add.emit(x, y, z, rand(-3, 3), rand(1, 5), rand(-3, 3), rand(0.3, 0.7), rand(0.06, 0.14), 0.5, 1, 0.15, 0.9, 12, 1); },
  explode(x, y, z, r = 5, tint = [1, 0.55, 0.15]) {
    for (let i = 0; i < 70; i++) { const a = rand(0, TAU), e = rand(-0.2, 1.2), s = rand(3, 13) * r / 5; this.add.emit(x, y + 0.3, z, Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + 2, Math.sin(a) * Math.cos(e) * s, rand(0.25, 0.65), rand(0.35, 0.9) * r / 5, tint[0], tint[1] * rand(0.7, 1.2), tint[2], 1, 2, 3, 1.5); }
    for (let i = 0; i < 26; i++) this.norm.emit(x + rand(-1, 1), y + rand(0, 1.5), z + rand(-1, 1), rand(-3, 3), rand(1, 5), rand(-3, 3), rand(1.4, 2.6), rand(0.9, 1.6) * r / 5, 0.12, 0.1, 0.09, 0.6, -0.5, 1.4, 2.5);
    for (let i = 0; i < 24; i++) this.add.emit(x, y + 0.3, z, rand(-14, 14), rand(4, 14), rand(-14, 14), rand(0.5, 1.1), 0.06, 1, 0.7, 0.3, 1, 18, 0.6);
    const e = this.expL.find(e => e.t <= 0) || this.expL[0]; e.L.position.set(x, y + 1.5, z); e.t = 0.5; e.L.color.setRGB(tint[0], tint[1] * 0.7, tint[2] * 0.5);
    this.decal(x, z, r * 0.9, 'scorch', 30);
  },
  decal(x, z, s, kind = 'blood', fade = 40, y = 0.03) {
    const d = this.decals[this.decalI]; this.decalI = (this.decalI + 1) % this.decals.length;
    d.material = this.decalMats[kind]; d.position.set(x, y + Math.random() * 0.01, z); d.scale.set(s, 1, s); d.rotation.y = rand(0, TAU); d.visible = true; d.userData.fade = fade;
  }
};
