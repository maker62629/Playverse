/* Garage Kings car models: every car body is lofted from its real dimensions. Needs `renderer` for reflections. */
'use strict';
const MAT = {
  glass: t => new THREE.MeshStandardMaterial({ color: new THREE.Color(0.05, 0.07, 0.09).lerp(new THREE.Color(0.25, 0.3, 0.36), 1 - t), metalness: 0.6, roughness: 0.12 }),
  tire: new THREE.MeshStandardMaterial({ color: 0x1e1e20, roughness: 0.85 }),
  black: new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.6 }),
  trim: new THREE.MeshStandardMaterial({ color: 0x1a1c1f, roughness: 0.5, metalness: 0.3 }),
  head: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d6, emissiveIntensity: 1.2 }),
  tail: new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 0.9 }),
  soft: new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.95 })
};

function numberTexture(n, bg, fg) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.beginPath(); x.arc(64, 64, 58, 0, Math.PI * 2); x.fill();
  x.fillStyle = fg; x.font = 'bold 72px "Saira Condensed", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(String(n), 64, 70);
  const t = new THREE.CanvasTexture(c); return t;
}

let _blob = null;
function blobTex() {
  if (_blob) return _blob;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 4, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  return (_blob = new THREE.CanvasTexture(c));
}
function disposeTree(o) {
  o.traverse(n => {
    if (n.geometry && !n.geometry.userData.keep) n.geometry.dispose();
    if (n.material) (Array.isArray(n.material) ? n.material : [n.material]).forEach(m => {
      if (Object.values(MAT).includes(m) || m.userData.keep) return;
      for (const k of ['map', 'emissiveMap']) if (m[k] && m[k] !== _blob && !(m[k].userData && m[k].userData.keep)) m[k].dispose();
      m.dispose();
    });
  });
}

/* =====================================================================
   CAR DESIGNS — real dimensions (meters) and design cues for every model.
   f = position along the car, 0 at the front bumper, 1 at the rear bumper.
   ===================================================================== */
const TYPE_DEF = {
  hatch:    { gwR: 0.89, rwR: 0.79, crown: 0.03, rF: 0.30, rR: 0.26, pF: 3.0, pR: 3.0, backSide: 'paint', slopeF: 0.22, slopeR: 0.14, doors: 2, bgF: 1 },
  sedan:    { gwR: 0.89, rwR: 0.77, crown: 0.03, rF: 0.32, rR: 0.34, pF: 3.0, pR: 2.7, backSide: 'paint', slopeF: 0.24, slopeR: 0.32, doors: 4, bgF: 1 },
  coupe:    { gwR: 0.88, rwR: 0.75, crown: 0.03, rF: 0.32, rR: 0.34, pF: 3.0, pR: 2.7, backSide: 'paint', slopeF: 0.24, slopeR: 0.32, doors: 2, bgF: 1 },
  fastback: { gwR: 0.87, rwR: 0.73, crown: 0.03, rF: 0.34, rR: 0.34, pF: 2.8, pR: 2.7, backSide: 'paint', slopeF: 0.26, slopeR: 0.3, doors: 2, bgF: 0.62 },
  mid:      { gwR: 0.80, rwR: 0.65, crown: 0.02, rF: 0.38, rR: 0.28, pF: 2.6, pR: 3.2, backSide: 'paint', slopeF: 0.34, slopeR: 0.14, doors: 2, back: 'louver', bgF: 0.55 },
  roadster: { gwR: 0.86, rwR: 0.86, crown: 0.03, rF: 0.32, rR: 0.30, pF: 2.8, pR: 3.0, slopeF: 0.24, slopeR: 0.2, doors: 2 },
  truck:    { gwR: 0.93, rwR: 0.88, crown: 0.02, rF: 0.28, rR: 0.10, pF: 3.4, pR: 5.0, backSide: 'glass', slopeF: 0.10, slopeR: 0.0, doors: 4 }
};

const CAR_DESIGN = {
  civic99:   { type: 'hatch', L: 4.18, W: 1.70, H: 1.36, wb: 2.62, wr: 0.295, tw: 0.185, fAx: 0.205,
    nose: 0.66, hood: 0.80, cowlF: 0.33, cowlH: 0.87, roofF: 0.50, roofR: 0.84, deckF: 0.95, deckH: 1.00, tail: 0.86,
    hl: 'rect', hlW: 0.40, tl: 'rect', tlW: 0.30, tlH: 0.16, grille: 'slot', intake: 'slot', rims: 'steel', rr: 0.56, ex: 'single', cal: null, skirt: false },
  miata04:   { type: 'roadster', L: 3.95, W: 1.68, H: 1.23, wb: 2.27, wr: 0.30, tw: 0.195, fAx: 0.18,
    nose: 0.60, hood: 0.74, cowlF: 0.40, cowlH: 0.85, windF: 0.49, windH: 1.21, tub: [0.415, 0.65, 0.40], deckH: 0.83, tail: 0.77,
    hl: 'oval', hlW: 0.34, hlH: 0.13, hlX: 0.66, tl: 'oval', grille: 'mouth', gW: 0.62, gH: 0.18, intake: 'none', rims: 'multi', rr: 0.6, ex: 'single', hoops: false },
  gti02:     { type: 'hatch', L: 4.15, W: 1.73, H: 1.44, wb: 2.51, wr: 0.31, tw: 0.205, fAx: 0.20,
    nose: 0.72, hood: 0.84, cowlF: 0.32, cowlH: 0.92, roofF: 0.50, roofR: 0.86, deckF: 0.955, deckH: 1.05, tail: 0.92,
    hl: 'twin', hlW: 0.38, hlH: 0.15, tl: 'rect', grille: 'bars', gW: 0.62, intake: 'slot', rims: 'multi', rr: 0.6, ex: 'single', wing: 'roof' },
  mustang98: { type: 'coupe', L: 4.65, W: 1.86, H: 1.35, wb: 2.57, wr: 0.31, tw: 0.225, fAx: 0.19,
    nose: 0.70, hood: 0.87, cowlF: 0.40, cowlH: 0.96, roofF: 0.55, roofR: 0.70, deckF: 0.84, deckH: 0.99, tail: 0.92,
    hl: 'rect', hlW: 0.36, hlH: 0.13, tl: 'tri', tlW: 0.34, tlH: 0.15, grille: 'mouth', gW: 0.62, gH: 0.16, intake: 'intake', rims: '5spoke', rr: 0.6, ex: 'dual', crown: 0.06, sideVent: 'small' },
  s2000_03:  { type: 'roadster', L: 4.14, W: 1.75, H: 1.27, wb: 2.40, wr: 0.32, tw: 0.215, fAx: 0.21,
    nose: 0.62, hood: 0.78, cowlF: 0.41, cowlH: 0.87, windF: 0.50, windH: 1.24, tub: [0.425, 0.64, 0.40], deckH: 0.86, tail: 0.84,
    hl: 'slim', hlW: 0.42, tl: 'oval', tlW: 0.30, tlH: 0.13, grille: 'mouth', gW: 0.66, gH: 0.15, intake: 'none', rims: '5spoke', rr: 0.63, ex: 'dual', hoops: true },
  wrx06:     { type: 'sedan', L: 4.47, W: 1.74, H: 1.44, wb: 2.53, wr: 0.31, tw: 0.215, fAx: 0.20,
    nose: 0.70, hood: 0.84, cowlF: 0.31, cowlH: 0.93, roofF: 0.45, roofR: 0.70, deckF: 0.82, deckH: 1.02, tail: 0.95,
    hl: 'slim', hlW: 0.40, tl: 'rect', grille: 'mesh', gW: 0.52, intake: 'intake', rims: '5spoke', rr: 0.62, ex: 'single', scoop: true, cal: '#d4a72c', wing: 'lip' },
  f150_08:   { type: 'truck', L: 5.60, W: 2.00, H: 1.91, wb: 3.68, wr: 0.395, tw: 0.27, fAx: 0.165,
    nose: 1.12, hood: 1.24, cowlF: 0.30, cowlH: 1.32, roofF: 0.36, roofR: 0.56, deckF: 0.564, deckH: 1.32, tail: 1.30, bedD: 0.50,
    hl: 'rect', hlW: 0.36, hlH: 0.24, hlX: 0.72, hlY: 1.00, tl: 'tall', tlW: 0.14, tlH: 0.40, tlX: 0.90, tlY: 1.06,
    grille: 'truck', gW: 1.06, gH: 0.42, gY: 0.94, intake: 'none', rims: '6spoke', rr: 0.55, ex: 'single', floor: 0.42, sill: 0.52, flare: 0.03, clad: false, cal: null },
  e46m3:     { type: 'coupe', L: 4.49, W: 1.78, H: 1.37, wb: 2.73, wr: 0.33, tw: 0.235, fAx: 0.19,
    nose: 0.68, hood: 0.83, cowlF: 0.33, cowlH: 0.92, roofF: 0.47, roofR: 0.69, deckF: 0.83, deckH: 1.00, tail: 0.94,
    hl: 'twin', hlW: 0.40, hlH: 0.15, tl: 'L', tlW: 0.36, tlH: 0.13, grille: 'split', gW: 0.36, gH: 0.16, intake: 'intake', rims: 'split', rr: 0.66, ex: 'quad', crown: 0.045, sideVent: 'small', wing: 'lip' },
  supra97:   { type: 'coupe', L: 4.52, W: 1.81, H: 1.28, wb: 2.55, wr: 0.32, tw: 0.235, fAx: 0.20,
    nose: 0.62, hood: 0.80, cowlF: 0.36, cowlH: 0.88, roofF: 0.50, roofR: 0.64, deckF: 0.84, deckH: 0.96, tail: 0.90,
    hl: 'twin', hlW: 0.42, hlH: 0.13, tl: 'round2', tlW: 0.40, tlH: 0.15, tlX: 0.6, grille: 'mouth', gW: 0.70, gH: 0.17, gY: 0.40, intake: 'none', rims: '5spoke', rr: 0.64, ex: 'single', wing: 'hoop' },
  gtr09:     { type: 'fastback', L: 4.66, W: 1.90, H: 1.37, wb: 2.78, wr: 0.34, tw: 0.255, fAx: 0.20,
    nose: 0.70, hood: 0.86, cowlF: 0.32, cowlH: 0.95, roofF: 0.47, roofR: 0.64, deckF: 0.86, deckH: 1.04, tail: 1.00,
    hl: 'slim', hlW: 0.44, tl: 'round2', tlW: 0.42, tlH: 0.16, tlX: 0.6, grille: 'big', gW: 0.70, gH: 0.20, intake: 'intake', rims: '6spoke', rr: 0.66, ex: 'quad', cal: '#c8102e', wing: 'lip', sideVent: 'small', diff: true },
  civicsi:   { type: 'sedan', L: 4.67, W: 1.80, H: 1.41, wb: 2.73, wr: 0.32, tw: 0.235, fAx: 0.20,
    nose: 0.68, hood: 0.80, cowlF: 0.31, cowlH: 0.89, roofF: 0.46, roofR: 0.66, deckF: 0.86, deckH: 0.98, tail: 0.93,
    hl: 'slim', hlW: 0.44, hlH: 0.11, tl: 'slim', tlW: 0.44, grille: 'mesh', gW: 0.66, gH: 0.13, intake: 'intake', rims: 'multi', rr: 0.64, ex: 'dual', wing: 'lip', cal: '#c8102e' },
  gr86:      { type: 'coupe', L: 4.27, W: 1.78, H: 1.31, wb: 2.58, wr: 0.32, tw: 0.215, fAx: 0.20,
    nose: 0.64, hood: 0.78, cowlF: 0.35, cowlH: 0.87, roofF: 0.50, roofR: 0.65, deckF: 0.86, deckH: 0.95, tail: 0.90,
    hl: 'slim', hlW: 0.42, tl: 'slim', tlW: 0.40, grille: 'mesh', gW: 0.80, gH: 0.20, gY: 0.36, intake: 'none', rims: 'multi', rr: 0.65, ex: 'dual', wing: 'lip', sideVent: 'small', diff: true },
  mx5:       { type: 'roadster', L: 3.92, W: 1.73, H: 1.23, wb: 2.31, wr: 0.31, tw: 0.205, fAx: 0.17,
    nose: 0.60, hood: 0.72, cowlF: 0.42, cowlH: 0.85, windF: 0.51, windH: 1.20, tub: [0.435, 0.66, 0.40], deckH: 0.82, tail: 0.77,
    hl: 'slim', hlW: 0.38, tl: 'round', tlW: 0.16, tlH: 0.14, tlX: 0.72, grille: 'mouth', gW: 0.64, gH: 0.17, gY: 0.38, intake: 'none', rims: 'multi', rr: 0.64, ex: 'dual', hoops: true },
  golfgti:   { type: 'hatch', L: 4.29, W: 1.79, H: 1.46, wb: 2.63, wr: 0.33, tw: 0.225, fAx: 0.20,
    nose: 0.72, hood: 0.83, cowlF: 0.33, cowlH: 0.93, roofF: 0.50, roofR: 0.86, deckF: 0.955, deckH: 1.05, tail: 0.92,
    hl: 'slim', hlW: 0.42, hlH: 0.11, tl: 'slim', tlW: 0.40, grille: 'gti', gW: 0.80, gH: 0.09, gY: 0.64, intake: 'intake', iW: 0.66, iH: 0.18, rims: 'multi', rr: 0.66, ex: 'dual', wing: 'roof', cal: '#c8102e' },
  wrx:       { type: 'sedan', L: 4.67, W: 1.83, H: 1.47, wb: 2.67, wr: 0.33, tw: 0.245, fAx: 0.20,
    nose: 0.72, hood: 0.86, cowlF: 0.31, cowlH: 0.95, roofF: 0.45, roofR: 0.70, deckF: 0.84, deckH: 1.03, tail: 0.96,
    hl: 'slim', hlW: 0.40, tl: 'slim', tlW: 0.40, grille: 'mesh', gW: 0.56, gH: 0.20, intake: 'intake', rims: 'multi', rr: 0.64, ex: 'quad', scoop: true, clad: true, wing: 'lip', diff: true },
  mustang:   { type: 'fastback', L: 4.81, W: 1.92, H: 1.40, wb: 2.72, wr: 0.34, tw: 0.255, fAx: 0.18,
    nose: 0.70, hood: 0.88, cowlF: 0.41, cowlH: 0.98, roofF: 0.56, roofR: 0.66, deckF: 0.87, deckH: 1.00, tail: 0.95,
    hl: 'tri', hlW: 0.44, hlH: 0.13, tl: 'tri', tlW: 0.32, tlH: 0.17, grille: 'big', gW: 0.78, gH: 0.26, gY: 0.47, intake: 'none', rims: '5spoke', rr: 0.67, ex: 'quad', crown: 0.05, hoodVent: true, wing: 'lip', diff: true },
  camaro:    { type: 'fastback', L: 4.78, W: 1.90, H: 1.35, wb: 2.81, wr: 0.34, tw: 0.255, fAx: 0.18,
    nose: 0.72, hood: 0.88, cowlF: 0.39, cowlH: 0.99, roofF: 0.55, roofR: 0.68, deckF: 0.85, deckH: 1.03, tail: 0.99, beltF: 1.02, beltR: 1.08,
    hl: 'slim', hlW: 0.42, hlH: 0.09, tl: 'rect', tlW: 0.38, tlH: 0.10, grille: 'big', gW: 0.86, gH: 0.30, gY: 0.48, intake: 'none', rims: '5spoke', rr: 0.67, ex: 'quad', crown: 0.05, hoodVent: true, wing: 'lip', diff: true },
  supra:     { type: 'coupe', L: 4.38, W: 1.85, H: 1.29, wb: 2.47, wr: 0.34, tw: 0.255, fAx: 0.20,
    nose: 0.62, hood: 0.78, cowlF: 0.38, cowlH: 0.88, roofF: 0.52, roofR: 0.66, deckF: 0.85, deckH: 0.98, tail: 0.94,
    hl: 'slim', hlW: 0.40, tl: 'L', tlW: 0.34, grille: 'mouth', gW: 0.70, gH: 0.22, gY: 0.38, intake: 'none', rims: 'split', rr: 0.68, ex: 'dual', wing: 'duck', sideVent: 'small', flareR: 0.05, diff: true, cal: '#c8102e' },
  m3:        { type: 'sedan', L: 4.79, W: 1.90, H: 1.43, wb: 2.86, wr: 0.34, tw: 0.255, fAx: 0.19,
    nose: 0.72, hood: 0.86, cowlF: 0.32, cowlH: 0.95, roofF: 0.46, roofR: 0.70, deckF: 0.84, deckH: 1.03, tail: 0.97,
    hl: 'slim', hlW: 0.40, tl: 'L', tlW: 0.38, grille: 'tall', gW: 0.46, gH: 0.30, gY: 0.52, intake: 'intake', rims: 'split', rr: 0.68, ex: 'quad', crown: 0.045, sideVent: 'small', wing: 'lip', diff: true, cal: '#1f4fd1' },
  gtr:       { type: 'fastback', L: 4.69, W: 1.90, H: 1.37, wb: 2.78, wr: 0.345, tw: 0.265, fAx: 0.20,
    nose: 0.68, hood: 0.86, cowlF: 0.32, cowlH: 0.95, roofF: 0.47, roofR: 0.64, deckF: 0.86, deckH: 1.04, tail: 1.00,
    hl: 'slim', hlW: 0.44, tl: 'round2', tlW: 0.42, tlH: 0.16, tlX: 0.6, grille: 'big', gW: 0.74, gH: 0.22, intake: 'intake', rims: '6spoke', rr: 0.68, ex: 'quad', cal: '#c8102e', wing: 'nismo', hoodVent: true, sideVent: 'small', diff: true },
  p911:      { type: 'fastback', L: 4.52, W: 1.85, H: 1.30, wb: 2.45, wr: 0.345, tw: 0.26, fAx: 0.205,
    nose: 0.60, hood: 0.72, cowlF: 0.36, cowlH: 0.86, roofF: 0.52, roofR: 0.60, deckF: 0.92, deckH: 0.95, tail: 0.93,
    hl: 'round', hlW: 0.21, hlH: 0.21, hlX: 0.70, hlY: 0.66, tl: 'bar', tlH: 0.06, tlY: 0.86, grille: 'none', intake: 'triple', rims: 'multi', rr: 0.68, ex: 'center', crown: -0.06, fend: 0.09, flareR: 0.07, louvers: true, wing: 'lip', diff: true, cal: '#c8102e' },
  z06:       { type: 'mid', L: 4.68, W: 2.02, H: 1.23, wb: 2.72, wr: 0.35, tw: 0.275, fAx: 0.21,
    nose: 0.58, hood: 0.70, cowlF: 0.30, cowlH: 0.84, roofF: 0.45, roofR: 0.56, deckF: 0.88, deckH: 1.02, tail: 0.98,
    hl: 'slim', hlW: 0.42, hlH: 0.10, tl: 'slim', tlW: 0.42, grille: 'none', intake: 'triple', rims: 'multi', rr: 0.70, ex: 'quadc', sideVent: 'big', fend: 0.05, flareR: 0.06, wing: 'lip', diff: true, cal: '#ffcc00' },
  huracan:   { type: 'mid', L: 4.52, W: 1.93, H: 1.17, wb: 2.62, wr: 0.35, tw: 0.265, fAx: 0.22,
    nose: 0.55, hood: 0.66, cowlF: 0.34, cowlH: 0.82, roofF: 0.47, roofR: 0.57, deckF: 0.90, deckH: 1.00, tail: 0.96,
    hl: 'slim', hlW: 0.40, hlH: 0.09, tl: 'slim', tlW: 0.40, tlH: 0.08, grille: 'none', intake: 'triple', rims: 'split', rr: 0.70, ex: 'dual', sideVent: 'big', fend: 0.06, flareR: 0.06, diff: true, cal: '#ffcc00' },
  f296:      { type: 'mid', L: 4.57, W: 1.96, H: 1.19, wb: 2.60, wr: 0.35, tw: 0.265, fAx: 0.21,
    nose: 0.58, hood: 0.70, cowlF: 0.32, cowlH: 0.84, roofF: 0.46, roofR: 0.56, deckF: 0.90, deckH: 1.00, tail: 0.95,
    hl: 'slim', hlW: 0.40, hlH: 0.10, tl: 'bar', tlH: 0.05, grille: 'none', intake: 'triple', rims: '5spoke', rr: 0.70, ex: 'centerOne', sideVent: 'big', fend: 0.07, flareR: 0.07, diff: true, cal: '#ffcc00' },
  gt3rs:     { type: 'fastback', L: 4.57, W: 1.90, H: 1.32, wb: 2.46, wr: 0.35, tw: 0.27, fAx: 0.205,
    nose: 0.58, hood: 0.72, cowlF: 0.36, cowlH: 0.86, roofF: 0.52, roofR: 0.60, deckF: 0.92, deckH: 0.95, tail: 0.93,
    hl: 'round', hlW: 0.21, hlH: 0.21, hlX: 0.70, hlY: 0.66, tl: 'bar', tlH: 0.06, tlY: 0.86, grille: 'none', intake: 'triple', rims: 'multi', rr: 0.70, ex: 'center', crown: -0.07, fend: 0.10, flareR: 0.08, louvers: true, wing: 'swan', hoodVent: true, diff: true, cal: '#ffcc00' },
  chiron:    { type: 'mid', L: 4.54, W: 2.04, H: 1.21, wb: 2.71, wr: 0.36, tw: 0.30, fAx: 0.22,
    nose: 0.60, hood: 0.72, cowlF: 0.32, cowlH: 0.86, roofF: 0.46, roofR: 0.58, deckF: 0.90, deckH: 1.02, tail: 1.00,
    hl: 'dots', hlW: 0.30, hlH: 0.10, tl: 'bar', tlH: 0.05, grille: 'oval', gW: 0.36, gH: 0.30, gY: 0.36, intake: 'intake', iW: 0.86, iH: 0.10, rims: 'multi', rr: 0.70, ex: 'quadc', cline: true, fend: 0.04, flareR: 0.05, diff: true, cal: '#1f4fd1', wing: 'lip' }
};

function carDesign(model) {
  const d = Object.assign({}, TYPE_DEF[CAR_DESIGN[model].type], CAR_DESIGN[model]);
  const W2 = d.W / 2;
  // fill sizes and positions the per-car table left out
  const def = (k, v) => { if (d[k] === undefined) d[k] = v; };
  const round = d.hl === 'round';
  def('hlW', round ? 0.2 : 0.36); def('hlH', round ? 0.2 : 0.12); def('hlX', round ? 0.68 : 0.62); def('hlY', d.nose - 0.06);
  def('tlW', 0.34); def('tlH', 0.11); def('tlX', 0.66); def('tlY', d.tail - 0.11);
  def('gW', d.W * 0.42); def('gH', 0.15); def('gY', d.nose - 0.19);
  def('iW', d.W * 0.6); def('iH', 0.12); def('iY', null);
  def('floor', 0.15); def('sill', 0.21); def('flare', d.type === 'truck' ? 0.03 : 0.035); def('flareR', d.flare); def('fend', 0);
  def('cal', '#3a3f46'); def('skirt', !['civic99', 'miata04', 'mustang98', 'f150_08', 'gti02'].includes(model)); def('rr', 0.62); def('beltF', d.cowlH + 0.015); def('beltR', (d.deckH ?? d.cowlH) + 0.02);
  if (d.type === 'truck') { d.beltR = d.deckH; d.beltF = d.cowlH; }
  d.W2 = W2;
  return d;
}

/* Center-line top silhouette as (f, height) points. */
function designTop(d) {
  const n = d.nose, start = [[0, n - 0.12], [0.012, n - 0.03], [0.04, n]];
  switch (d.type) {
    case 'hatch':
      return start.concat([[d.cowlF * 0.55, d.hood], [d.cowlF, d.cowlH], [d.roofF, d.H], [(d.roofF + d.roofR) / 2, d.H + 0.008], [d.roofR, d.H - 0.035], [d.deckF, d.deckH], [0.978, d.deckH - 0.07], [1, d.tail]]);
    case 'roadster':
      return start.concat([[d.cowlF * 0.55, d.hood], [d.cowlF, d.cowlH], [d.tub[1] + 0.03, d.cowlH - 0.005], [0.95, d.deckH], [0.985, d.deckH - 0.05], [1, d.tail]]);
    case 'truck':
      return [[0, n - 0.08], [0.01, n - 0.02], [0.03, n], [d.cowlF * 0.8, d.hood], [d.cowlF, d.cowlH], [d.roofF, d.H], [d.roofR - 0.004, d.H - 0.01], [d.deckF, d.deckH], [0.99, d.deckH], [1, d.deckH - 0.03]];
    case 'mid':
      return start.concat([[d.cowlF * 0.55, d.hood], [d.cowlF, d.cowlH], [d.roofF, d.H], [(d.roofF + d.roofR) / 2, d.H + 0.005], [d.roofR, d.H - 0.03], [d.deckF, d.deckH], [0.97, d.deckH - 0.02], [0.99, d.tail], [1, d.tail - 0.05]]);
    default: // sedan, coupe, fastback
      return start.concat([[d.cowlF * 0.55, d.hood], [d.cowlF, d.cowlH], [d.roofF, d.H], [(d.roofF + d.roofR) / 2, d.H + 0.008], [d.roofR, d.H - 0.03], [d.deckF, d.deckH], [0.955, d.deckH - 0.006], [0.985, d.deckH - 0.05], [1, d.tail]]);
  }
}

/* =====================================================================
   CAR MODELS — every car is built from its real dimensions:
   a smooth lofted body (curved panels, wheel arches, fender bulges, glass
   cabin with pillars), decals shaped to the body for lights, grilles and
   vents, detailed wheels with brakes, mirrors, interiors, wings, exhausts.
   ===================================================================== */
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function smax(a, b, k) { const m = Math.max(a, b); return m + k * Math.log(Math.exp((a - m) / k) + Math.exp((b - m) / k)); }
function makePchip(pts) { // monotone cubic: smooth, never overshoots
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), n = xs.length, h = [], m = [], d = new Array(n);
  for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; m[i] = (ys[i + 1] - ys[i]) / h[i]; }
  d[0] = m[0]; d[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) d[i] = 0;
    else { const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; d[i] = (w1 + w2) / (w1 / m[i - 1] + w2 / m[i]); }
  }
  return x => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * d[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * d[i + 1];
  };
}

/* ---------- body shape: analytic description used for both the mesh and decal placement ---------- */
function makeShape(d) {
  const L = d.L, W2 = d.W2, top = makePchip(designTop(d));
  const zOf = f => L / 2 - f * L;
  const fRear = d.fAx + d.wb / L, zF = zOf(d.fAx), zR = zOf(fRear);
  const R = d.wr + (d.type === 'truck' ? 0.06 : 0.032);
  const trackX = W2 - d.tw / 2 - 0.012;
  const innerX = trackX - d.tw / 2 - 0.05;
  const cabin = d.type !== 'roadster';
  const cabF = d.cowlF, cabR = d.deckF ?? d.cowlF;
  const roofF = d.roofF ?? d.cowlF, roofR = d.roofR ?? d.cowlF;
  const flMax = Math.max(d.flare, d.flareR);
  const tuck = d.type === 'truck' ? 0.03 : 0.07, lean = d.type === 'truck' ? 0.012 : 0.028;
  const corner = (s, r, p) => s >= r ? 1 : Math.pow(Math.max(0, 1 - Math.pow(1 - s / r, p)), 1 / p);
  const hwAt = f => {
    const z = zOf(f);
    const base = (W2 - flMax) * (1 - 0.03 * (1 - sstep(0, 0.35, f)));
    const fl = d.flare * Math.exp(-(((z - zF) / 0.55) ** 2)) + d.flareR * Math.exp(-(((z - zR) / 0.6) ** 2));
    return (base + fl) * corner(f * L, d.rF, d.pF) * corner((1 - f) * L, d.rR, d.pR);
  };
  const archY = f => { const z = zOf(f); let y = -1; for (const zc of [zF, zR]) { const dz = z - zc; if (Math.abs(dz) < R) y = Math.max(y, d.wr - 0.01 + Math.sqrt(R * R - dz * dz)); } return y; };
  const fenderY = f => {
    const z = zOf(f), Rf = R + 0.45; let y = -9;
    for (const zc of [zF, zR]) { const dz = z - zc; if (Math.abs(dz) < Rf) y = Math.max(y, d.wr - 0.01 + R + 0.05 + d.fend - (Rf - Math.sqrt(Rf * Rf - dz * dz))); }
    return y;
  };
  const tubAt = f => {
    if (d.tub && f > d.tub[0] && f < d.tub[1]) return d.tub[2];
    if (d.type === 'truck' && f > d.deckF + 0.002 && f < 0.985) return d.bedD;
    return 0;
  };
  const zoneAt = f => !cabin || f <= cabF ? 'front' : f < roofF ? 'ws' : f < roofR ? 'roof' : f < cabR ? 'back' : 'rear';
  function st(f) {
    const hw = hwAt(f), t = top(f);
    const inCab = cabin && f > cabF && f < cabR;
    const belt = lerp(d.beltF, d.beltR, clamp((f - cabF) / Math.max(0.01, cabR - cabF), 0, 1));
    const S = smax(inCab ? Math.min(t, belt) : t, fenderY(f), 0.035);
    const gh = inCab && t > S + 0.004;
    const T = gh ? t : Math.min(t, S);
    const h = gh ? T - S : 0;
    const r = Math.min(0.036, hw * 0.3);
    const sillY = d.sill - 0.05 * (1 - sstep(0, 0.1, f)) - 0.04 * (1 - sstep(0, 0.1, 1 - f));
    const sillRef = d.floor + 0.04;
    const bY = Math.min(Math.max(sillY, archY(f)), S - r - 0.03);
    const span = Math.max(0.05, S - r - sillRef);
    const sideX = y => { const tt = clamp((y - sillRef) / span, 0, 1); return hw * (1 - tuck * (1 - tt) ** 4 - lean * tt ** 3 + 0.012 * Math.max(0, 1 - Math.abs(tt - 0.72) / 0.08)); };
    const xs = sideX(S - r);
    const gw = clamp(Math.min(hw * d.gwR, xs - r - 0.012), 0, 9);
    const k = sstep(0, 0.12, h);
    const rw = lerp(gw, Math.max(0, Math.min(hw * d.rwR, gw - 0.02)), k);
    const rc = Math.min(0.035, h * 0.25, Math.max(0, gw - rw));
    const tub = tubAt(f);
    const crown = gh ? 0.035 : tub ? 0 : d.crown;
    return { f, z: zOf(f), hw, S, T, h, gh, r, bY, sillY, sideX, xs, gw, rw, rc, tub, crown, zone: zoneAt(f), aY: archY(f), creaseY: sillRef + 0.72 * span };
  }
  // y-dependent rake of the nose and tail
  const warpZ = (f, y) => {
    let z = zOf(f);
    z -= d.slopeF * (y - d.nose * 0.42) * (1 - sstep(0, 0.16, f));
    z += d.slopeR * (y - d.tail * 0.55) * (1 - sstep(0, 0.14, 1 - f));
    // bumpers roll under at the bottom
    const under = 0.07 * (1 - sstep(d.sill - 0.07, d.sill + 0.09, y));
    z -= under * (1 - sstep(0, 0.09, f)); z += under * (1 - sstep(0, 0.09, 1 - f));
    return z;
  };
  const halfAt = (s, y) => {
    if (y < s.bY - 1e-4) return -1;
    if (y <= s.S - s.r) return s.sideX(y);
    if (y <= s.S) { const dy = y - (s.S - s.r); return s.xs - s.r + Math.sqrt(Math.max(0, s.r * s.r - dy * dy)); }
    if (s.gh && y <= s.T) { const u = (y - s.S) / (s.T - s.S); return s.gw - (s.gw - s.rw) * Math.pow(u, 1.2); }
    return -1;
  };
  const topY = (s, x) => {
    x = Math.abs(x);
    if (x >= s.xs - s.r) { const dx = x - (s.xs - s.r); return s.S - s.r + Math.sqrt(Math.max(0, s.r * s.r - dx * dx)); }
    if (x >= s.gw) return s.S;
    if (s.tub) return s.S - s.tub;
    if (s.gh) {
      if (x >= s.rw) return lerp(s.S, s.T, (s.gw - x) / Math.max(1e-3, s.gw - s.rw));
      return s.T + s.crown * (1 - (x / s.rw) ** 2);
    }
    const e = Math.max(1e-3, s.gw);
    return s.T + (s.S - s.T) * Math.pow(x / e, 2.2) + s.crown * (1 - (x / e) ** 2);
  };
  const bisect = (inside, lo, hi) => { for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (inside(m)) hi = m; else lo = m; } return hi; };
  // where a horizontal ray at (x, y) meets the nose / tail
  // search only the overhangs, so the wheel arches never confuse the search
  const fHiF = d.fAx - (R + 0.03) / L, fLoR = fRear + (R + 0.03) / L;
  const frontF = (x, y) => { const ins = f => halfAt(st(f), y) >= Math.abs(x); return ins(fHiF) ? bisect(ins, 0, fHiF) : null; };
  const rearF = (x, y) => { const ins = f => halfAt(st(f), y) >= Math.abs(x); if (!ins(fLoR)) return null; let lo = fLoR, hi = 1; for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (ins(m)) lo = m; else hi = m; } return lo; };
  return { d, L, W2, st, zOf, warpZ, halfAt, topY, frontF, rearF, fRear, zF, zR, R, trackX, innerX, roofF, roofR, cabF, cabR };
}

/* ---------- lofted body mesh ---------- */
const NSTATION = 140;
function sectionPoints(sh, s) {
  const d = sh.d, P = [];
  const push = (x, y, tag) => P.push([Math.max(0, x), y, tag]);
  const xb = s.sideX(s.bY);
  const ix = Math.min(sh.innerX, xb * 0.8);
  push(0, d.floor, 'under'); push(ix, d.floor, 'under'); push(ix, Math.max(s.bY, d.floor), 'under');
  const yS = s.S - s.r;
  const ys = []; for (let k = 0; k <= 10; k++) ys.push(s.bY + (yS - s.bY) * k / 10);
  if (s.creaseY > ys[0] + 0.01 && s.creaseY < yS - 0.01) { let bi = 1; for (let k = 1; k < 10; k++) if (Math.abs(ys[k] - s.creaseY) < Math.abs(ys[bi] - s.creaseY)) bi = k; ys[bi] = s.creaseY; }
  ys.forEach((y, k) => push(s.sideX(y), y, k < 10 ? 'side' : 'arc'));
  for (let k = 1; k <= 4; k++) { const a = k / 4 * Math.PI / 2; push(s.xs - s.r + s.r * Math.cos(a), yS + s.r * Math.sin(a), k < 4 ? 'arc' : 'ledge'); }
  const Tg = s.gh ? s.T : s.S;
  const th = s.gh ? Math.min(s.h * 0.5, 0.016) : 0;
  push(s.gw, s.S, 'trim');
  push(s.gw - (th ? 0.003 : 0), s.S + th, 'gside');
  for (let k = 1; k <= 4; k++) { const u = k / 4; push(s.gw - (s.gw - (s.rw + s.rc)) * Math.pow(u, 1.2), s.S + th + (Tg - s.rc - s.S - th) * u, k < 4 ? 'gside' : 'gcorner'); }
  for (let k = 1; k <= 3; k++) { const a = k / 3 * Math.PI / 2; push(s.rw + s.rc * Math.cos(a), Tg - s.rc + s.rc * Math.sin(a), k < 3 ? 'gcorner' : 'gtop'); }
  if (s.tub) {
    const e = s.rw, fl = s.S - s.tub;
    push(e - 0.025, s.S - 0.02, 'gtop'); push(e - 0.045, fl, 'gtop');
    for (let k = 1; k <= 4; k++) push((e - 0.045) * (1 - k / 4), fl, k < 4 ? 'gtop' : 'end');
  } else {
    const e = Math.max(1e-4, s.rw), edgeY = s.gh ? s.T : s.S;
    for (let k = 1; k <= 6; k++) { const x = e * (1 - k / 6), u = x / e; push(x, s.T + (edgeY - s.T) * Math.pow(u, 2.2) + s.crown * (1 - u * u), k < 6 ? 'gtop' : 'end'); }
  }
  return P;
}
// material slots: 0 paint, 1 underbody, 2 black trim, 3 glass, 4 interior, 5 dark engine cover
function quadMaterial(sh, tag, fm, ym, s) {
  const d = sh.d;
  switch (tag) {
    case 'under': return 1;
    case 'side':
      if (d.clad && (ym < s.sillY + 0.09 || (s.aY > 0 && ym < s.aY + 0.075))) return 2;
      if (d.skirt && ym < s.sillY + 0.06) return 2;
      return 0;
    case 'trim': return s.gh ? 2 : 0;
    case 'gside':
      if (!s.gh) return 0;
      if (s.zone === 'ws') return 3;
      if (s.zone === 'roof') return (d.doors === 4 && Math.abs(fm - (sh.roofF + (sh.roofR - sh.roofF) * 0.47)) < 0.011) ? 2 : 3;
      if (s.zone === 'back') return d.backSide === 'glass' || (d.type === 'hatch' && fm < (sh.roofR + sh.cabR) / 2) ? 3 : 0;
      return 0;
    case 'gtop':
      if (s.tub) return d.type === 'truck' ? 1 : 4;
      if (!s.gh) return 0;
      if (s.zone === 'ws') return 3;
      if (s.zone === 'roof') return d.roofBlack ? 2 : 0;
      if (s.zone === 'back') { const gEnd = sh.roofR + (sh.cabR - sh.roofR) * d.bgF; return fm < gEnd ? (d.back === 'louver' ? 5 : 3) : 0; }
      return 0;
    default: return 0;
  }
}
function buildBodyGeometry(sh, NS = NSTATION) {
  const rows = [];
  for (let i = 0; i < NS; i++) {
    const t = i / (NS - 1);
    const f = t * 0.7 + 0.3 * (0.5 - 0.5 * Math.cos(Math.PI * t)); // denser at the nose and tail
    const s = sh.st(f);
    rows.push({ f, s, P: sectionPoints(sh, s) });
  }
  const NP = rows[0].P.length;
  const pos = [], groups = [[], [], [], [], [], []];
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (const r of rows) for (const p of r.P) pos.push(p[0] * side, p[1], sh.warpZ(r.f, p[1]));
    for (let i = 0; i < NS - 1; i++) {
      const fm = (rows[i].f + rows[i + 1].f) / 2;
      const sm = rows[i + 1].s.tub && rows[i].s.tub ? rows[i].s : (rows[i].s.tub ? rows[i].s : rows[i + 1].s.tub ? rows[i + 1].s : sh.st(fm));
      for (let j = 0; j < NP - 1; j++) {
        const a = base + i * NP + j, b = a + 1, c = a + NP, e = c + 1;
        const ym = (rows[i].P[j][1] + rows[i].P[j + 1][1]) / 2;
        const m = quadMaterial(sh, rows[i].P[j][2], fm, ym, sm);
        if (side > 0) groups[m].push(a, c, b, b, c, e); else groups[m].push(a, b, c, b, e, c);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const idx = []; let start = 0;
  groups.forEach((arr, m) => { if (!arr.length) return; idx.push(...arr); g.addGroup(start, arr.length, m); start += arr.length; });
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* ---------- shared materials, environment, textures ---------- */
const keepIt = o => { o.userData.keep = true; return o; };
const CMAT = {
  under: keepIt(new THREE.MeshStandardMaterial({ color: 0x0b0c0d, roughness: 0.92 })),
  trim: keepIt(new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.42, metalness: 0.2 })),
  interior: keepIt(new THREE.MeshStandardMaterial({ color: 0x1d1e21, roughness: 0.88 })),
  seat: keepIt(new THREE.MeshStandardMaterial({ color: 0x232428, roughness: 0.8 })),
  louver: keepIt(new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.28, metalness: 0.4 })),
  chrome: keepIt(new THREE.MeshStandardMaterial({ color: 0xe2e6ea, roughness: 0.12, metalness: 1.0, side: THREE.DoubleSide })),
  carbon: keepIt(new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.3, metalness: 0.35 })),
  tire: keepIt(new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.92, side: THREE.DoubleSide })),
  disc: keepIt(new THREE.MeshStandardMaterial({ color: 0x8c9198, roughness: 0.38, metalness: 0.9 })),
  hat: keepIt(new THREE.MeshStandardMaterial({ color: 0x3c4046, roughness: 0.5, metalness: 0.6 })),
  dark: keepIt(new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.9 })),
  mirror: keepIt(new THREE.MeshStandardMaterial({ color: 0xb8c4d0, roughness: 0.05, metalness: 1.0 })),
  black: keepIt(new THREE.MeshBasicMaterial({ color: 0x050505 }))
};
const ENVMAPS = {};
function envMap(kind) {
  if (ENVMAPS[kind]) return ENVMAPS[kind];
  const sc = new THREE.Scene();
  const g = new THREE.SphereGeometry(40, 48, 24), p = g.attributes.position, col = [];
  const pal = { studio: [0x2c3038, 0x15171b, 0x0a0b0d], day: [0x6fa8dc, 0xdfe8f0, 0x4b553f], dusk: [0xe59a5c, 0xf8d6aa, 0x6a4a32], night: [0x0a0f1e, 0x2a3350, 0x121316] }[kind];
  const top = new THREE.Color(pal[0]), hor = new THREE.Color(pal[1]), bot = new THREE.Color(pal[2]);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 40; const c = y > 0 ? hor.clone().lerp(top, Math.pow(y, 0.55)) : hor.clone().lerp(bot, Math.pow(-y, 0.35)); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  sc.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const panel = (w, h, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); sc.add(m); };
  if (kind === 'studio') { panel(34, 5, 0, 32, 0, 0xffffff, 2.6); panel(8, 22, 30, 8, 6, 0xffffff, 1.6); panel(8, 22, -30, 8, -6, 0xffe2c0, 1.3); panel(44, 2.5, 0, 6, -36, 0xffffff, 1.2); panel(44, 2.5, 0, 6, 36, 0xffffff, 0.8); }
  if (kind === 'day' || kind === 'dusk') { panel(5, 5, 22, 26, 12, 0xfff3d6, 7); }
  if (kind === 'night') { for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; panel(3, 1, Math.cos(a) * 36, 7, Math.sin(a) * 36, 0xffd9a0, 2.2); } }
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(sc, 0.008);
  pm.dispose();
  sc.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  return (ENVMAPS[kind] = rt.texture);
}
const TEXC = {};
function ctex(key, w, h, fn) {
  if (TEXC[key]) return TEXC[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); fn(x, w, h);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.userData = { keep: true };
  return (TEXC[key] = t);
}
function rrect(x, a, b, w, h, r) { r = Math.min(r, w / 2, h / 2); x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
function poly(x, w, h, pts) { x.beginPath(); pts.forEach(([u, v], i) => i ? x.lineTo(u * w, v * h) : x.moveTo(u * w, v * h)); x.closePath(); }
function radial(x, cx, cy, r, c0, c1) { const g = x.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.05, cx, cy, r); g.addColorStop(0, c0); g.addColorStop(1, c1); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); }
function hexMesh(x, w, h, s, bg, line) {
  x.save(); x.clip(); x.fillStyle = bg; x.fillRect(0, 0, w, h); x.strokeStyle = line; x.lineWidth = Math.max(1.5, s * 0.2);
  for (let row = 0, y = 0; y < h + s; row++, y += s * 0.866) for (let xx = (row % 2) * s * 0.5; xx < w + s; xx += s) {
    x.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3, px = xx + Math.cos(a) * s * 0.5, py = y + Math.sin(a) * s * 0.5; k ? x.lineTo(px, py) : x.moveTo(px, py); } x.closePath(); x.stroke();
  }
  x.restore();
}
function slats(x, w, h, n, vertical, c, lw) { x.save(); x.clip(); x.strokeStyle = c; x.lineWidth = lw; for (let i = 1; i < n; i++) { x.beginPath(); if (vertical) { x.moveTo(w * i / n, 0); x.lineTo(w * i / n, h); } else { x.moveTo(0, h * i / n); x.lineTo(w, h * i / n); } x.stroke(); } x.restore(); }

/* headlights: image left = inboard */
function drawHead(x, w, h, s, E) {
  const C = c => E ? '#000' : c; x.lineJoin = x.lineCap = 'round';
  if (s === 'slim' || s === 'tri') {
    poly(x, w, h, [[0.03, 0.66], [0.14, 0.34], [0.78, 0.12], [0.97, 0.2], [0.96, 0.6], [0.72, 0.88], [0.1, 0.86]]);
    x.fillStyle = C('#15181c'); x.fill(); x.lineWidth = h * 0.05; x.strokeStyle = C('#7d8790'); x.stroke();
    radial(x, w * 0.56, h * 0.56, h * 0.17, E ? '#d9e1e8' : '#f6f9fb', E ? '#000' : '#4c555e');
    radial(x, w * 0.77, h * 0.5, h * 0.15, E ? '#d9e1e8' : '#f6f9fb', E ? '#000' : '#4c555e');
    x.strokeStyle = '#ffffff'; x.lineWidth = h * 0.075; x.beginPath(); x.moveTo(w * 0.17, h * 0.42); x.lineTo(w * 0.78, h * 0.22); x.lineTo(w * 0.93, h * 0.29); x.stroke();
    if (s === 'tri') { x.fillStyle = '#ffffff'; for (let i = 0; i < 3; i++) x.fillRect(w * (0.2 + i * 0.075), h * 0.5, w * 0.03, h * 0.3); }
  } else if (s === 'round') {
    const r = Math.min(w, h) * 0.46;
    x.fillStyle = C('#9aa3ad'); x.beginPath(); x.arc(w / 2, h / 2, r, 0, Math.PI * 2); x.fill();
    x.fillStyle = C('#14171a'); x.beginPath(); x.arc(w / 2, h / 2, r * 0.86, 0, Math.PI * 2); x.fill();
    radial(x, w / 2, h / 2, r * 0.36, E ? '#d9e1e8' : '#f6f9fb', E ? '#000' : '#58616b');
    x.strokeStyle = '#ffffff'; x.lineWidth = r * 0.1;
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; x.beginPath(); x.arc(w / 2, h / 2, r * 0.62, a - 0.32, a + 0.32); x.stroke(); }
  } else if (s === 'oval') {
    x.beginPath(); x.ellipse(w / 2, h / 2, w * 0.47, h * 0.42, 0, 0, Math.PI * 2);
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, C('#eef2f5')); g.addColorStop(1, C('#8f99a3')); x.fillStyle = g; x.fill();
    x.lineWidth = h * 0.05; x.strokeStyle = C('#6c757e'); x.stroke();
    radial(x, w * 0.38, h * 0.5, h * 0.24, E ? '#cfd8e0' : '#ffffff', E ? '#000' : '#9aa4ad');
    radial(x, w * 0.68, h * 0.5, h * 0.2, E ? '#cfd8e0' : '#ffffff', E ? '#000' : '#9aa4ad');
  } else if (s === 'rect') {
    rrect(x, w * 0.03, h * 0.14, w * 0.94, h * 0.72, h * 0.14);
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, C('#f1f4f6')); g.addColorStop(1, C('#9aa4ad')); x.fillStyle = g; x.fill();
    x.lineWidth = h * 0.05; x.strokeStyle = C('#5f6870'); x.stroke();
    x.save(); rrect(x, w * 0.03, h * 0.14, w * 0.94, h * 0.72, h * 0.14); slats(x, w, h, 18, true, C('rgba(120,130,140,0.35)'), 2); x.restore();
    radial(x, w * 0.42, h * 0.5, h * 0.22, E ? '#cfd8e0' : '#ffffff', E ? '#000' : '#a9b2bb');
    x.fillStyle = C('#f2a12b'); rrect(x, w * 0.8, h * 0.2, w * 0.14, h * 0.6, h * 0.1); x.fill();
  } else if (s === 'twin') {
    rrect(x, w * 0.03, h * 0.1, w * 0.94, h * 0.8, h * 0.3); x.fillStyle = C('#15181c'); x.fill(); x.lineWidth = h * 0.05; x.strokeStyle = C('#7d8790'); x.stroke();
    for (const cx of [0.3, 0.7]) {
      x.fillStyle = C('#a3acb6'); x.beginPath(); x.arc(w * cx, h / 2, h * 0.3, 0, Math.PI * 2); x.fill();
      radial(x, w * cx, h / 2, h * 0.22, E ? '#d0d8e0' : '#ffffff', E ? '#000' : '#5e6771');
      x.strokeStyle = '#ffffff'; x.lineWidth = h * 0.05; x.beginPath(); x.arc(w * cx, h / 2, h * 0.27, 0, Math.PI * 2); x.stroke();
    }
  } else if (s === 'dots') {
    rrect(x, w * 0.03, h * 0.12, w * 0.94, h * 0.76, h * 0.25); x.fillStyle = C('#121417'); x.fill(); x.lineWidth = h * 0.05; x.strokeStyle = C('#8a939d'); x.stroke();
    x.fillStyle = '#ffffff'; for (let i = 0; i < 4; i++) { rrect(x, w * (0.12 + i * 0.21), h * 0.32, w * 0.13, h * 0.36, h * 0.08); x.fill(); }
  }
}
/* taillights: image left = outboard */
function drawTail(x, w, h, s, E) {
  const C = c => E ? '#000' : c, G = (c, e) => E ? e : c; x.lineJoin = x.lineCap = 'round';
  if (s === 'rect') {
    rrect(x, w * 0.03, h * 0.08, w * 0.94, h * 0.84, h * 0.14); x.fillStyle = G('#7a0b11', '#5a5a5a'); x.fill(); x.lineWidth = h * 0.05; x.strokeStyle = C('#3a0306'); x.stroke();
    x.fillStyle = G('#d01822', '#ffffff'); rrect(x, w * 0.08, h * 0.2, w * 0.55, h * 0.6, h * 0.08); x.fill();
    x.fillStyle = C('#eceff1'); rrect(x, w * 0.68, h * 0.24, w * 0.24, h * 0.52, h * 0.08); x.fill();
  } else if (s === 'slim') {
    poly(x, w, h, [[0.02, 0.2], [0.96, 0.32], [0.98, 0.72], [0.2, 0.86], [0.04, 0.7]]); x.fillStyle = G('#5e080d', '#3a3a3a'); x.fill(); x.lineWidth = h * 0.05; x.strokeStyle = C('#240204'); x.stroke();
    x.strokeStyle = G('#ff3a3a', '#ffffff'); x.lineWidth = h * 0.1; x.beginPath(); x.moveTo(w * 0.06, h * 0.32); x.lineTo(w * 0.94, h * 0.42); x.lineTo(w * 0.94, h * 0.62); x.stroke();
  } else if (s === 'round2' || s === 'round') {
    const cs = s === 'round' ? [0.5] : [0.26, 0.74], r = s === 'round' ? Math.min(w, h) * 0.44 : h * 0.4;
    for (const cx of cs) {
      x.fillStyle = C('#2a0204'); x.beginPath(); x.arc(w * cx, h / 2, r, 0, Math.PI * 2); x.fill();
      x.strokeStyle = G('#ff2a2a', '#ffffff'); x.lineWidth = r * 0.26; x.beginPath(); x.arc(w * cx, h / 2, r * 0.78, 0, Math.PI * 2); x.stroke();
      x.fillStyle = G('#7a0b11', '#444'); x.beginPath(); x.arc(w * cx, h / 2, r * 0.42, 0, Math.PI * 2); x.fill();
    }
  } else if (s === 'tri') {
    rrect(x, w * 0.02, h * 0.06, w * 0.96, h * 0.88, h * 0.1); x.fillStyle = C('#15080a'); x.fill();
    for (let i = 0; i < 3; i++) { x.fillStyle = G('#e2141f', '#ffffff'); rrect(x, w * (0.1 + i * 0.29), h * 0.14, w * 0.2, h * 0.72, w * 0.04); x.fill(); }
  } else if (s === 'L') {
    rrect(x, w * 0.02, h * 0.08, w * 0.96, h * 0.84, h * 0.2); x.fillStyle = G('#3a0508', '#222'); x.fill();
    x.strokeStyle = G('#ff2a2a', '#ffffff'); x.lineWidth = h * 0.16; x.beginPath(); x.moveTo(w * 0.1, h * 0.22); x.lineTo(w * 0.1, h * 0.74); x.lineTo(w * 0.88, h * 0.74); x.stroke();
  } else if (s === 'oval') {
    x.beginPath(); x.ellipse(w / 2, h / 2, w * 0.47, h * 0.42, 0, 0, Math.PI * 2); x.fillStyle = G('#7a0b11', '#555'); x.fill();
    x.strokeStyle = G('#ff3030', '#ffffff'); x.lineWidth = h * 0.12; x.beginPath(); x.ellipse(w / 2, h / 2, w * 0.36, h * 0.28, 0, 0, Math.PI * 2); x.stroke();
  } else if (s === 'tall') {
    rrect(x, w * 0.06, h * 0.03, w * 0.88, h * 0.94, w * 0.18); x.fillStyle = G('#a50f18', '#ffffff'); x.fill();
    x.fillStyle = C('#eceff1'); x.fillRect(w * 0.12, h * 0.42, w * 0.76, h * 0.18);
  } else if (s === 'bar') {
    rrect(x, 2, h * 0.12, w - 4, h * 0.76, h * 0.38); x.fillStyle = G('#c8101a', '#ffffff'); x.fill();
  }
}
function drawGrille(x, w, h, s) {
  const dark = '#08090b', line = '#2b2f35', frame = '#2a2d32';
  const frameIt = (c, lw) => { x.lineWidth = lw; x.strokeStyle = c; x.stroke(); };
  switch (s) {
    case 'mesh': poly(x, w, h, [[0.03, 0.1], [0.97, 0.1], [0.86, 0.92], [0.14, 0.92]]); hexMesh(x, w, h, h * 0.16, dark, line); poly(x, w, h, [[0.03, 0.1], [0.97, 0.1], [0.86, 0.92], [0.14, 0.92]]); frameIt(frame, h * 0.06); break;
    case 'big': poly(x, w, h, [[0.02, 0.06], [0.98, 0.06], [0.9, 0.94], [0.1, 0.94]]); hexMesh(x, w, h, h * 0.12, dark, line); poly(x, w, h, [[0.02, 0.06], [0.98, 0.06], [0.9, 0.94], [0.1, 0.94]]); frameIt('#1b1d21', h * 0.05); break;
    case 'bars': rrect(x, w * 0.02, h * 0.1, w * 0.96, h * 0.8, h * 0.2); x.fillStyle = dark; x.fill(); slats(x, w, h, 4, false, '#3a3f46', h * 0.08); rrect(x, w * 0.02, h * 0.1, w * 0.96, h * 0.8, h * 0.2); frameIt('#20232a', h * 0.05); break;
    case 'slot': rrect(x, w * 0.02, h * 0.3, w * 0.96, h * 0.4, h * 0.2); x.fillStyle = dark; x.fill(); slats(x, w, h, 3, false, '#30343a', h * 0.05); break;
    case 'mouth': case 'oval':
      x.beginPath(); x.ellipse(w / 2, h / 2, w * 0.47, h * 0.44, 0, 0, Math.PI * 2); hexMesh(x, w, h, h * 0.15, dark, line);
      x.beginPath(); x.ellipse(w / 2, h / 2, w * 0.47, h * 0.44, 0, 0, Math.PI * 2); frameIt(s === 'oval' ? '#d6dbe0' : '#1d2024', h * 0.06); break;
    case 'split': for (const a of [0.03, 0.53]) { rrect(x, w * a, h * 0.08, w * 0.44, h * 0.84, h * 0.3); x.fillStyle = dark; x.fill(); x.save(); rrect(x, w * a, h * 0.08, w * 0.44, h * 0.84, h * 0.3); slats(x, w, h, 14, true, '#3c4148', w * 0.012); x.restore(); rrect(x, w * a, h * 0.08, w * 0.44, h * 0.84, h * 0.3); frameIt('#c9ced4', h * 0.06); } break;
    case 'tall': for (const a of [0.03, 0.53]) { rrect(x, w * a, h * 0.04, w * 0.44, h * 0.92, w * 0.08); x.fillStyle = dark; x.fill(); x.save(); rrect(x, w * a, h * 0.04, w * 0.44, h * 0.92, w * 0.08); slats(x, w, h, 10, false, '#30343a', h * 0.025); x.restore(); rrect(x, w * a, h * 0.04, w * 0.44, h * 0.92, w * 0.08); frameIt('#1c1e22', h * 0.03); } break;
    case 'truck': rrect(x, w * 0.02, h * 0.04, w * 0.96, h * 0.92, h * 0.1); hexMesh(x, w, h, h * 0.13, dark, '#3a3f46'); rrect(x, w * 0.02, h * 0.04, w * 0.96, h * 0.92, h * 0.1); frameIt('#d6dbe0', h * 0.08);
      x.fillStyle = '#d6dbe0'; x.fillRect(w * 0.02, h * 0.36, w * 0.96, h * 0.09); x.fillRect(w * 0.47, h * 0.04, w * 0.06, h * 0.92); break;
    case 'gti': rrect(x, w * 0.02, h * 0.15, w * 0.96, h * 0.7, h * 0.3); hexMesh(x, w, h, h * 0.3, dark, line); x.fillStyle = '#d2141c'; x.fillRect(w * 0.03, h * 0.66, w * 0.94, h * 0.1); break;
    case 'intake': poly(x, w, h, [[0.06, 0.1], [0.94, 0.1], [0.99, 0.9], [0.01, 0.9]]); hexMesh(x, w, h, h * 0.2, dark, line);
      x.fillStyle = '#e8eef2'; for (const cx of [0.08, 0.92]) { x.beginPath(); x.arc(w * cx, h * 0.5, h * 0.18, 0, Math.PI * 2); x.fill(); } break;
    case 'triple':
      for (const p of [[[0.3, 0.1], [0.7, 0.1], [0.74, 0.9], [0.26, 0.9]], [[0.02, 0.3], [0.2, 0.1], [0.22, 0.9], [0.04, 0.9]], [[0.98, 0.3], [0.8, 0.1], [0.78, 0.9], [0.96, 0.9]]]) { poly(x, w, h, p); hexMesh(x, w, h, h * 0.18, dark, line); poly(x, w, h, p); frameIt('#15171a', h * 0.05); }
      break;
    case 'rear': rrect(x, w * 0.01, h * 0.04, w * 0.98, h * 0.92, h * 0.12); hexMesh(x, w, h, h * 0.16, '#060708', '#25282d'); rrect(x, w * 0.01, h * 0.04, w * 0.98, h * 0.92, h * 0.12); frameIt('#121316', h * 0.04); break;
    case 'diff': rrect(x, w * 0.02, h * 0.05, w * 0.96, h * 0.9, h * 0.15); x.fillStyle = '#0c0d0f'; x.fill(); slats(x, w, h, 9, true, '#2c3036', w * 0.012); break;
    case 'vent': rrect(x, w * 0.02, h * 0.1, w * 0.96, h * 0.8, h * 0.3); x.fillStyle = dark; x.fill(); slats(x, w, h, 6, true, '#2d3137', w * 0.02); break;
    case 'louver': rrect(x, w * 0.02, h * 0.04, w * 0.96, h * 0.92, h * 0.1); x.fillStyle = '#0a0b0d'; x.fill(); slats(x, w, h, 16, false, '#24272c', h * 0.03); break;
    case 'small': rrect(x, w * 0.02, h * 0.12, w * 0.96, h * 0.76, h * 0.3); x.fillStyle = dark; x.fill(); slats(x, w, h, 3, false, '#4a5058', h * 0.08); break;
    case 'scoop': poly(x, w, h, [[0.02, 0.3], [0.97, 0.05], [0.98, 0.95], [0.35, 0.72]]); x.fillStyle = dark; x.fill(); poly(x, w, h, [[0.02, 0.3], [0.97, 0.05], [0.98, 0.95], [0.35, 0.72]]); slats(x, w, h, 5, false, '#202328', h * 0.025); break;
    case 'handle': rrect(x, w * 0.04, h * 0.2, w * 0.92, h * 0.6, h * 0.3); x.fillStyle = '#c6ccd2'; x.fill(); rrect(x, w * 0.12, h * 0.35, w * 0.76, h * 0.3, h * 0.15); x.fillStyle = '#2a2d31'; x.fill(); break;
    case 'cline': x.strokeStyle = '#d9dee3'; x.lineWidth = h * 0.06; x.lineCap = 'round'; x.beginPath(); x.ellipse(w * 0.6, h * 0.52, w * 0.38, h * 0.44, 0, Math.PI * 0.62, Math.PI * 1.38); x.stroke(); break;
  }
}
const LMAT = {};
function lightMat(kind, style) {
  const key = kind + ':' + style;
  if (LMAT[key]) return LMAT[key];
  const sq = style === 'round', bar = style === 'bar', tall = style === 'tall';
  const W = bar ? 512 : tall ? 64 : sq ? 128 : 256, H = bar ? 32 : tall ? 192 : 128;
  const draw = kind === 'h' ? drawHead : drawTail;
  const map = ctex(key, W, H, (x) => draw(x, W, H, style, false));
  const em = ctex(key + ':e', W, H, (x) => draw(x, W, H, style, true));
  const m = new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: kind === 'h' ? 0xffffff : 0xff1e14, emissiveIntensity: kind === 'h' ? 0.85 : 1.0, alphaTest: 0.5, roughness: 0.15, metalness: 0.2 });
  return (LMAT[key] = keepIt(m));
}
const GMAT = {};
function grilleMat(style) {
  if (GMAT[style]) return GMAT[style];
  const dims = { rear: [512, 128], louver: [256, 256], scoop: [256, 160], handle: [128, 32], cline: [256, 192], small: [128, 48], diff: [256, 64] }[style] || [256, 96];
  const map = ctex('g:' + style, dims[0], dims[1], (x, w, h) => drawGrille(x, w, h, style));
  return (GMAT[style] = keepIt(new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: style === 'cline' || style === 'handle' ? 0.15 : 0.6, metalness: style === 'cline' || style === 'handle' ? 0.9 : 0.2 })));
}

/* ---------- decal patches that hug the body ---------- */
function patchMesh(nu, nv, posFn, mat, outward, off = 0.004) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = posFn(u, v); pos.push(p[0], p[1], p[2]); uv.push(u, v); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, e = c + 1; idx.push(a, b, c, b, e, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.attributes.normal; let sx = 0, sy = 0, sz = 0;
  for (let i = 0; i < n.count; i++) { sx += n.getX(i); sy += n.getY(i); sz += n.getZ(i); }
  if (sx * outward[0] + sy * outward[1] + sz * outward[2] < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * off, p.getY(i) + n.getY(i) * off, p.getZ(i) + n.getZ(i) * off);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.renderOrder = 1; return m;
}
// keep a decal inside the body outline at that height
function fitWidth(sh, fRef, cx, cy, w, h) {
  const lim = Math.min(sh.halfAt(sh.st(fRef), cy - h * 0.4), sh.halfAt(sh.st(fRef), cy + h * 0.4)) * 0.94;
  if (lim <= 0) return null;
  if (Math.abs(cx) < 1e-3) return [0, Math.min(w, lim * 2)];
  const inner = Math.abs(cx) - w / 2, outer = Math.min(Math.abs(cx) + w / 2, lim);
  if (outer - inner < w * 0.4) return null;
  return [Math.sign(cx) * (inner + outer) / 2, outer - inner];
}
function frontPatch(sh, cx, cy, w, h, mat, nu = 10, nv = 6, off) {
  const fit = fitWidth(sh, 0.035, cx, cy, w, h); if (!fit) return new THREE.Group(); [cx, w] = fit;
  let last = null;
  return patchMesh(nu, nv, (u, v) => {
    const xx = cx >= 0 ? cx - w / 2 + u * w : cx + w / 2 - u * w, y = cy - h / 2 + v * h;
    const f = sh.frontF(xx, y); const p = f == null ? last : [xx, y, sh.warpZ(f, y)]; last = p || [xx, y, sh.L / 2]; return last;
  }, mat, [0, 0, 1], off);
}
function rearPatch(sh, cx, cy, w, h, mat, nu = 10, nv = 6, off) {
  const fit = fitWidth(sh, 0.97, cx, cy, w, h); if (!fit) return new THREE.Group(); [cx, w] = fit;
  let last = null;
  // image left = outboard (for +x); mirrored on -x
  return patchMesh(nu, nv, (u, v) => {
    const xx = cx >= 0 ? cx + w / 2 - u * w : cx - w / 2 + u * w, y = cy - h / 2 + v * h;
    const f = sh.rearF(xx, y); const p = f == null ? last : [xx, y, sh.warpZ(f, y)]; last = p || [xx, y, -sh.L / 2]; return last;
  }, mat, [0, 0, -1], off);
}
function sidePatch(sh, side, f0, f1, y0, y1, mat, nu = 10, nv = 4, off) {
  return patchMesh(nu, nv, (u, v) => {
    const f = side > 0 ? f0 + u * (f1 - f0) : f1 - u * (f1 - f0), y = y0 + v * (y1 - y0), s = sh.st(f);
    const hx = sh.halfAt(s, y);
    return [side * (hx >= 0 ? hx : s.sideX(Math.max(y, s.bY))), y, sh.warpZ(f, y)];
  }, mat, [side, 0, 0], off);
}
function topPatch(sh, f0, f1, x0, x1, mat, nu = 4, nv = 20, off = 0.004) {
  return patchMesh(nu, nv, (u, v) => {
    const f = f1 - v * (f1 - f0), x = x0 + u * (x1 - x0), y = sh.topY(sh.st(f), x);
    return [x, y, sh.warpZ(f, y)];
  }, mat, [0, 1, 0], off);
}

/* ---------- merging: fewer draw calls so races stay smooth ---------- */
function mergeGeos(list) {
  const parts = list.map(g0 => { const g = g0.index ? g0.toNonIndexed() : g0; return { g, own: g !== g0 }; });
  let n = 0; for (const { g } of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const { g, own } of parts) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array.subarray(0, c * 3), o * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array.subarray(0, c * 3), o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array.subarray(0, c * 2), o * 2);
    o += c; if (own) g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
function mergeStatic(g, skip) {
  const byMat = new Map(), drop = [];
  for (const m of g.children) {
    if (!m.isMesh || skip.includes(m) || Array.isArray(m.material)) continue;
    m.updateMatrix();
    const geo = m.geometry.clone(); geo.applyMatrix4(m.matrix);
    if (!byMat.has(m.material)) byMat.set(m.material, { geos: [], order: 0, cast: false });
    const e = byMat.get(m.material); e.geos.push(geo); e.order = Math.max(e.order, m.renderOrder); e.cast = e.cast || m.castShadow;
    drop.push(m);
  }
  for (const m of drop) { g.remove(m); if (!m.geometry.userData.keep) m.geometry.dispose(); }
  for (const [mat, e] of byMat) { const mm = new THREE.Mesh(mergeGeos(e.geos), mat); mm.renderOrder = e.order; mm.castShadow = e.cast; g.add(mm); }
}

/* ---------- wheels ---------- */
const WHEELC = {};
function wheelGeos(d, lod = 0) {
  const key = [d.wr, d.tw, d.rims, d.rr, lod].join('|');
  if (WHEELC[key]) return WHEELC[key];
  const wr = d.wr, tw = d.tw, rimR = wr * d.rr, sd = wr - rimR;
  const prof = [[rimR - 0.006, -tw / 2 + 0.014], [rimR + sd * 0.25, -tw / 2 - 0.004], [rimR + sd * 0.7, -tw / 2 - 0.006], [wr - 0.02, -tw / 2 + 0.004], [wr - 0.005, -tw / 2 + 0.022], [wr, -tw / 2 + 0.045],
    [wr, tw / 2 - 0.045], [wr - 0.005, tw / 2 - 0.022], [wr - 0.02, tw / 2 - 0.004], [rimR + sd * 0.7, tw / 2 + 0.006], [rimR + sd * 0.25, tw / 2 + 0.004], [rimR - 0.006, tw / 2 - 0.014]];
  const tire = new THREE.LatheGeometry(prof.map(([r, a]) => new THREE.Vector2(r, a)), lod === 1 ? 14 : lod ? 26 : 40); tire.rotateZ(-Math.PI / 2);
  if (lod === 1) { // far-away rivals: plain wheel, a few hundred triangles
    const rg = [], n = d.rims === 'multi' ? 8 : d.rims === '6spoke' ? 6 : 5; for (let k = 0; k < n; k++) { const b = new THREE.BoxGeometry(0.03, rimR * 0.92, rimR * 0.2); b.translate(tw / 2 - 0.04, rimR * 0.46, 0); b.rotateX(k * 2 * Math.PI / n); rg.push(b); }
    const h = new THREE.CylinderGeometry(rimR * 0.22, rimR * 0.22, 0.04, 8); h.rotateZ(Math.PI / 2); h.translate(tw / 2 - 0.03, 0, 0); rg.push(h);
    const dk = new THREE.CylinderGeometry(rimR, rimR, tw - 0.1, 14); dk.rotateZ(Math.PI / 2); const rim = mergeGeos(rg); for (const g of [tire, rim, dk]) keepIt(g); return (WHEELC[key] = { tire, rim, dark: dk });
  }
  // rim face with spoke windows
  const face = new THREE.Shape(); face.absarc(0, 0, rimR * 0.985, 0, Math.PI * 2, false);
  const ro = rimR * 0.86, ri = rimR * 0.3;
  const hole = (a0, a1, gapO, gapI) => {
    const p = new THREE.Path(); const gi = Math.min(gapI, (a1 - a0) * 0.3);
    p.moveTo(ro * Math.cos(a0 + gapO), ro * Math.sin(a0 + gapO)); p.absarc(0, 0, ro, a0 + gapO, a1 - gapO, false);
    p.lineTo(ri * Math.cos(a1 - gi), ri * Math.sin(a1 - gi)); p.absarc(0, 0, ri, a1 - gi, a0 + gi, true); p.closePath(); face.holes.push(p);
  };
  const spokes = (n, sw) => { for (let k = 0; k < n; k++) { const a0 = k * 2 * Math.PI / n, a1 = (k + 1) * 2 * Math.PI / n; hole(a0, a1, sw / 2 / ro, sw / 2 / ri); } };
  switch (d.rims) {
    case '5spoke': spokes(5, 0.055); break;
    case '6spoke': spokes(6, 0.042); break;
    case 'multi': spokes(10, 0.022); break;
    case 'split': for (let k = 0; k < 5; k++) { const a0 = k * 2 * Math.PI / 5, am = a0 + Math.PI / 5, a1 = a0 + 2 * Math.PI / 5; hole(a0, am, 0.024 / ro, 0.03 / ri); hole(am, a1, 0.008 / ro, 0.008 / ri); } break;
    case 'steel': for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, p = new THREE.Path(); p.absarc(rimR * 0.62 * Math.cos(a), rimR * 0.62 * Math.sin(a), rimR * 0.12, 0, Math.PI * 2, true); face.holes.push(p); } break;
  }
  const faceG = new THREE.ExtrudeGeometry(face, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 1, curveSegments: lod ? 14 : 30 });
  faceG.rotateY(Math.PI / 2); faceG.translate(tw / 2 - 0.06, 0, 0);
  const barrel = new THREE.CylinderGeometry(rimR, rimR, tw - 0.03, 32, 1, true); barrel.rotateZ(Math.PI / 2);
  const lip = new THREE.TorusGeometry(rimR, 0.009, 8, 56); lip.rotateY(Math.PI / 2); lip.translate(tw / 2 - 0.022, 0, 0);
  const cap = new THREE.CylinderGeometry(rimR * 0.15, rimR * 0.17, 0.03, 24); cap.rotateZ(Math.PI / 2); cap.translate(tw / 2 - 0.025, 0, 0);
  const nuts = [];
  for (let k = 0; k < 5; k++) { const a = k * 2 * Math.PI / 5, g = new THREE.CylinderGeometry(0.011, 0.011, 0.02, 6); g.rotateZ(Math.PI / 2); g.translate(tw / 2 - 0.03, rimR * 0.21 * Math.sin(a), rimR * 0.21 * Math.cos(a)); nuts.push(g); }
  const disc = new THREE.CylinderGeometry(rimR * 0.84, rimR * 0.84, 0.026, 40); disc.rotateZ(Math.PI / 2); disc.translate(tw / 2 - 0.13, 0, 0);
  const hat = new THREE.CylinderGeometry(rimR * 0.38, rimR * 0.38, 0.05, 24); hat.rotateZ(Math.PI / 2); hat.translate(tw / 2 - 0.11, 0, 0);
  const cs = new THREE.Shape(); const c0 = 0.35, c1 = 1.15, rI = rimR * 0.58, rO = rimR * 0.9;
  cs.absarc(0, 0, rO, c0, c1, false); cs.absarc(0, 0, rI, c1, c0, true); cs.closePath();
  const caliper = new THREE.ExtrudeGeometry(cs, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 16 });
  caliper.rotateY(Math.PI / 2); caliper.translate(tw / 2 - 0.16, 0, 0);
  const rim = mergeGeos([faceG, lip, cap]), dark = mergeGeos([barrel, hat]), nutsG = mergeGeos(nuts);
  for (const g of [tire, rim, dark, nutsG, disc, caliper]) keepIt(g);
  return (WHEELC[key] = { tire, rim, dark, nuts: nutsG, disc, caliper });
}
function buildWheel(d, rimMat, calMat, side, lod) {
  const G = wheelGeos(d, lod);
  const pivot = new THREE.Group(), mirror = new THREE.Group(), spin = new THREE.Group();
  mirror.scale.x = side; pivot.add(mirror); mirror.add(spin);
  const t = new THREE.Mesh(G.tire, CMAT.tire); t.castShadow = true; spin.add(t);
  if (!G.nuts) { spin.add(new THREE.Mesh(G.rim, rimMat), new THREE.Mesh(G.dark, CMAT.hat)); return { pivot, spin }; }
  spin.add(new THREE.Mesh(G.rim, rimMat), new THREE.Mesh(G.dark, CMAT.hat), new THREE.Mesh(G.disc, CMAT.disc), new THREE.Mesh(G.nuts, CMAT.chrome));
  mirror.add(new THREE.Mesh(G.caliper, calMat));
  return { pivot, spin };
}

/* ---------- wings, scoops, small parts ---------- */
function airfoilGeo(chord, thick, width) {
  const s = new THREE.Shape(), N = 16, pts = [];
  const yt = xn => 5 * thick * (0.2969 * Math.sqrt(xn) - 0.126 * xn - 0.3516 * xn * xn + 0.2843 * xn ** 3 - 0.1036 * xn ** 4);
  const cam = xn => -0.035 * Math.sin(Math.PI * xn);
  for (let i = 0; i <= N; i++) { const xn = 1 - i / N; pts.push([chord / 2 - xn * chord, (yt(xn) + cam(xn)) * chord]); }
  for (let i = 1; i < N; i++) { const xn = i / N; pts.push([chord / 2 - xn * chord, (-yt(xn) * 0.7 + cam(xn)) * chord]); }
  s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false });
  g.rotateY(-Math.PI / 2); g.translate(width / 2, 0, 0);
  return g;
}
function profileGeo(pts, width) { // pts: [fore-aft, up]; fore = +z
  const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2 });
  g.rotateY(-Math.PI / 2); g.translate(width / 2, 0, 0); return g;
}
function rod(a, b, r, mat) {
  const v = new THREE.Vector3().subVectors(b, a), len = v.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), mat);
  m.position.copy(a).addScaledVector(v, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); return m;
}
function addWing(g, sh, kind, paint) {
  const d = sh.d;
  const at = f => { const s = sh.st(f); const y = sh.topY(s, 0); return { s, y, z: sh.warpZ(f, y) }; };
  if (kind === 'lip' || kind === 'duck') {
    const f = d.type === 'mid' ? 0.975 : 0.965, a = at(f), w = a.s.gw * 2 * 0.98, big = kind === 'duck';
    const m = new THREE.Mesh(profileGeo([[0.14, 0], [-0.02, 0], [-0.04, big ? 0.06 : 0.028], [0.12, 0.01]], w), paint);
    m.position.set(0, a.y - 0.006, a.z + 0.03); m.castShadow = true; g.add(m); return;
  }
  if (kind === 'roof') {
    const f = sh.roofR + 0.004, s = sh.st(f), y = s.T, z = sh.warpZ(f, y), w = s.rw * 2 + 0.04;
    const m = new THREE.Mesh(profileGeo([[0.05, -0.02], [-0.22, -0.035], [-0.24, 0.0], [0.04, 0.025]], w), paint);
    m.position.set(0, y, z); g.add(m); return;
  }
  const spec = { wing: { f: 0.95, hgt: 0.17, chord: 0.24, w: 0.8, mat: paint, plates: false },
    gt: { f: 0.94, hgt: 0.3, chord: 0.34, w: 0.94, mat: CMAT.carbon, plates: true },
    hoop: { f: 0.94, hgt: 0.2, chord: 0.24, w: 0.86, mat: paint, plates: false, outer: true },
    nismo: { f: 0.94, hgt: 0.24, chord: 0.3, w: 0.9, mat: CMAT.carbon, plates: true },
    swan: { f: 0.93, hgt: 0.42, chord: 0.46, w: 0.92, mat: CMAT.carbon, plates: true, swan: true } }[kind];
  if (!spec) return;
  const a = at(spec.f), width = d.W * spec.w, wy = a.y + spec.hgt, wz = a.z;
  const wing = new THREE.Mesh(airfoilGeo(spec.chord, 0.12, width), spec.mat); wing.position.set(0, wy, wz); wing.rotation.x = -0.12; wing.castShadow = true; g.add(wing);
  const px = spec.outer ? width / 2 - 0.05 : width * 0.3;
  for (const sx of [-1, 1]) {
    const by = sh.topY(a.s, sx * px);
    if (spec.swan) {
      g.add(rod(new THREE.Vector3(sx * px, by, wz - 0.12), new THREE.Vector3(sx * px, wy + 0.1, wz + 0.02), 0.018, CMAT.carbon));
      g.add(rod(new THREE.Vector3(sx * px, wy + 0.1, wz + 0.02), new THREE.Vector3(sx * px, wy + 0.04, wz + 0.1), 0.016, CMAT.carbon));
    } else {
      const post = new THREE.Mesh(profileGeo([[0.06, 0], [-0.08, 0], [-0.05, wy - by], [0.05, wy - by]], 0.025), spec.outer ? spec.mat : CMAT.carbon);
      post.position.set(sx * px, by - 0.01, wz); g.add(post);
    }
    if (spec.plates) { const ep = new THREE.Mesh(profileGeo([[spec.chord * 0.55, -0.06], [-spec.chord * 0.6, -0.08], [-spec.chord * 0.55, 0.1], [spec.chord * 0.4, 0.06]], 0.012), CMAT.carbon); ep.position.set(sx * width / 2, wy, wz); g.add(ep); }
  }
}

/* ---------- the car ---------- */
function buildCarMesh(car, lod = 0) {
  const cu = car.custom;
  const d = carDesign(car.model), sh = makeShape(d), W2 = d.W2;
  const g = new THREE.Group();
  const paint = lod ? new THREE.MeshStandardMaterial({ color: cu.paint, metalness: 0.35, roughness: 0.24, envMapIntensity: 1.1 }) : new THREE.MeshPhysicalMaterial({ color: cu.paint, metalness: 0.3, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.025, envMapIntensity: 1.25 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0a0d11, metalness: 0.1, roughness: 0.04, transparent: true, opacity: 0.62 + cu.tint * 0.34, envMapIntensity: 1.5 });
  const mats = [paint, CMAT.under, CMAT.trim, glass, CMAT.interior, CMAT.louver];
  const body = new THREE.Mesh(buildBodyGeometry(sh, lod === 1 ? 46 : lod ? 90 : NSTATION), mats); body.castShadow = true; g.add(body);

  /* front */
  const fs = sh.st(0.03), lowY = fs.bY;
  for (const sx of [-1, 1]) g.add(frontPatch(sh, sx * d.hlX * W2, d.hlY, d.hlW, d.hlH, lightMat('h', d.hl)));
  if (d.grille !== 'none') g.add(frontPatch(sh, 0, d.gY, d.gW, d.gH, grilleMat(d.grille), 12, 5));
  if (d.intake !== 'none') { const iy = d.iY ?? lowY + d.iH / 2 + 0.05; g.add(frontPatch(sh, 0, iy, d.intake === 'triple' ? d.W * 0.82 : d.iW, d.intake === 'triple' ? 0.16 : d.iH, grilleMat(d.intake), 14, 4)); }
  if (d.skirt && d.type !== 'truck') {
    const sy = lowY + 0.012, lim = sh.halfAt(sh.st(0.06), sy + 0.01) * 0.9;
    const zAt = x => { const f = sh.frontF(x, sy + 0.01); return f == null ? null : sh.warpZ(f, sy + 0.01); };
    let lastZ = sh.L / 2;
    const spl = patchMesh(16, 1, (u, v) => { const x = -lim + u * 2 * lim, z0 = zAt(x); if (z0 != null) lastZ = z0; return [x, sy, lastZ - 0.03 + v * 0.07]; }, CMAT.carbon, [0, 1, 0], 0);
    spl.material = CMAT.carbon; g.add(spl);
  }
  /* rear */
  if (d.tl === 'bar') g.add(rearPatch(sh, 0, d.tlY, d.W * 0.9, d.tlH, lightMat('t', 'bar'), 30, 3));
  else for (const sx of [-1, 1]) g.add(rearPatch(sh, sx * d.tlX * W2, d.tlY, d.tlW, d.tlH, lightMat('t', d.tl)));
  const rs = sh.st(0.975);
  const centerEx = ['center', 'centerOne', 'quadc'].includes(d.ex);
  if (d.type === 'mid' || d.louvers) { const y0 = rs.bY + 0.05, y1 = d.tlY - d.tlH / 2 - 0.04; if (y1 - y0 > 0.08) g.add(rearPatch(sh, 0, (y0 + y1) / 2, d.W * 0.86, y1 - y0, grilleMat('rear'), 20, 5, 0.003)); }
  const plateY = d.type === 'truck' ? d.tlY - 0.12 : centerEx ? d.tlY - d.tlH / 2 - 0.13 : (d.type === 'mid' || d.tl === 'bar') ? rs.bY + 0.2 : (d.tail + rs.bY) / 2 + 0.02;
  const plate = new THREE.MeshStandardMaterial({ map: plateTex(cu.number), alphaTest: 0.5, roughness: 0.4 });
  g.add(rearPatch(sh, 0, plateY, 0.32, 0.16, plate, 4, 2, 0.008));
  if (d.diff) g.add(rearPatch(sh, 0, rs.bY + 0.07, d.W * 0.6, 0.12, grilleMat('diff'), 12, 3));
  /* exhaust tips */
  const exY = rs.bY + (d.type === 'truck' ? 0.02 : 0.07);
  const exList = { single: [[-0.55, 0.045]], dual: [[-0.62, 0.045], [0.62, 0.045]], quad: [[-0.66, 0.04], [-0.5, 0.04], [0.5, 0.04], [0.66, 0.04]], center: [[-0.07, 0.045], [0.07, 0.045]], centerOne: [[0, 0.07]], quadc: [[-0.2, 0.04], [-0.07, 0.04], [0.07, 0.04], [0.2, 0.04]] }[d.ex] || [];
  const exAt = d.type === 'mid' || d.ex === 'center' || d.ex === 'centerOne' || d.ex === 'quadc' ? (d.type === 'mid' ? exY + 0.12 : exY + 0.06) : exY;
  for (const [fx, r] of exList) {
    const x = fx * W2, f = sh.rearF(x, exAt); if (f == null) continue;
    const z = sh.warpZ(f, exAt);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.95, 0.12, 20, 1, true), CMAT.chrome); tip.rotation.x = Math.PI / 2; tip.position.set(x, exAt, z - 0.01); g.add(tip);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(r * 0.88, 20), CMAT.black); hole.position.set(x, exAt, z - 0.04); hole.rotation.y = Math.PI; g.add(hole);
  }
  /* sides: doors, handles, vents, number */
  const doorLen = d.type === 'mid' ? 1.05 : d.doors === 4 ? 0.95 : d.type === 'roadster' ? 0.95 : 1.12;
  const fD0 = d.fAx + (sh.R + 0.08) / d.L;
  const scoopF0 = sh.fRear - (sh.R + 0.6) / d.L, scoopF1 = sh.fRear - (sh.R - 0.03) / d.L;
  let fD1 = Math.min(fD0 + doorLen / d.L, d.sideVent === 'big' ? scoopF0 - 0.01 : 1);
  const doors = [[fD0, fD1]];
  if (d.doors === 4) { const fD2 = Math.min(fD1 + 0.86 / d.L, sh.fRear - (sh.R + 0.05) / d.L); doors.push([fD1, fD2]); }
  const midS = sh.st((fD0 + fD1) / 2);
  for (const sx of [-1, 1]) {
    for (const [a, c] of doors) for (const fl of [a, c]) {
      const s0 = sh.st(fl); g.add(sidePatch(sh, sx, fl - 0.0011, fl + 0.0011, s0.sillY + 0.03, s0.S - 0.02, CMAT.black, 1, 8, 0.002));
      const s1 = sh.st(c - 0.08 / d.L); g.add(sidePatch(sh, sx, c - 0.18 / d.L, c - 0.06 / d.L, s1.S - 0.11, s1.S - 0.08, grilleMat('handle'), 3, 2, 0.003));
    }
    if (d.sideVent === 'small') { const f0 = d.fAx + (sh.R + 0.02) / d.L, s = sh.st(f0 + 0.03); g.add(sidePatch(sh, sx, f0, f0 + 0.2 / d.L, (s.sillY + s.S) / 2 + 0.04, (s.sillY + s.S) / 2 + 0.12, grilleMat('small'), 4, 3)); }
    if (d.sideVent === 'big') { const s = sh.st((scoopF0 + scoopF1) / 2); g.add(sidePatch(sh, sx, scoopF0, scoopF1, s.sillY + 0.1, s.S - 0.04, grilleMat('scoop'), 10, 6)); }
    if (d.cline) { const s = sh.st(fD1); g.add(sidePatch(sh, sx, fD0 + 0.03, fD1 + 0.09, s.sillY + 0.06, s.S - 0.02, grilleMat('cline'), 14, 8)); }
    // race number
    const ny = clamp((midS.sillY + midS.S) / 2 + 0.03, midS.sillY + 0.2, midS.S - 0.22), nf = (fD0 + fD1) / 2, nl = 0.4 / d.L / 2;
    g.add(sidePatch(sh, sx, nf - nl, nf + nl, ny - 0.2, ny + 0.2, numberMat(cu.number), 6, 6, 0.005));
    // mirror
    const fm = d.cowlF + 0.04, sm = sh.st(fm), my = sm.S + 0.08, mz = sh.warpZ(fm, my);
    const housing = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), paint); housing.scale.set(0.085, 0.055, 0.1); housing.position.set(sx * (sm.xs + 0.07), my, mz - 0.02); housing.castShadow = true; g.add(housing);
    const mg = new THREE.Mesh(new THREE.CircleGeometry(1, 16), CMAT.mirror); mg.scale.set(0.072, 0.045, 1); mg.position.set(sx * (sm.xs + 0.07), my, mz - 0.075); mg.rotation.y = Math.PI; g.add(mg);
    g.add(rod(new THREE.Vector3(sx * (sm.gw + 0.01), sm.S + 0.03, mz), new THREE.Vector3(sx * (sm.xs + 0.03), my - 0.01, mz - 0.02), 0.014, CMAT.trim));
  }
  /* panel gaps: hood and trunk / engine lid */
  const gap = (f0, f1, x0, x1) => g.add(topPatch(sh, f0, f1, x0, x1, CMAT.black, 1, Math.max(4, Math.round((f1 - f0) * 50)), 0.002));
  if (d.type !== 'truck' || true) {
    const hf0 = 0.035, hf1 = d.cowlF - 0.012, hs = sh.st((hf0 + hf1) / 2), hx = Math.min(hs.gw, hs.xs - hs.r) - 0.03;
    if (d.type !== 'mid' && !d.louvers) for (const sx of [-1, 1]) gap(hf0, hf1, sx * hx - 0.004, sx * hx + 0.004);
    if (d.type === 'mid' || d.louvers) for (const sx of [-1, 1]) gap(0.06, d.cowlF - 0.03, sx * hx * 0.9 - 0.004, sx * hx * 0.9 + 0.004);
    const cs = sh.st(hf1); gap(hf1 - 0.0015, hf1 + 0.0015, -cs.gw * 0.96, cs.gw * 0.96);
    if (['sedan', 'coupe', 'fastback'].includes(d.type) && !d.louvers) {
      const t0 = sh.cabR + 0.008, t1 = 0.975, ts = sh.st((t0 + t1) / 2), tx = Math.min(ts.gw, ts.xs - ts.r) - 0.03;
      for (const sx of [-1, 1]) gap(t0, t1, sx * tx - 0.004, sx * tx + 0.004);
      const s0 = sh.st(t0); gap(t0 - 0.0015, t0 + 0.0015, -s0.gw * 0.95, s0.gw * 0.95);
    }
  }
  /* top: vents, louvers, hood scoop */
  if (d.hoodVent) for (const sx of [-1, 1]) g.add(topPatch(sh, 0.1, 0.17, sx * 0.14, sx * 0.4, grilleMat('vent'), 5, 8));
  if (d.louvers) g.add(topPatch(sh, sh.cabR + 0.005, 0.965, -0.36, 0.36, grilleMat('louver'), 8, 10));
  if (d.scoop) {
    const f = 0.15, s = sh.st(f), y = sh.topY(s, 0), z = sh.warpZ(f, y), y2 = sh.topY(sh.st(f + 0.05), 0), z2 = sh.warpZ(f + 0.05, y2);
    const sc = new THREE.Mesh(profileGeo([[0.17, 0], [-0.2, 0], [-0.2, 0.012], [0.14, 0.075], [0.17, 0.07]], 0.46), paint);
    sc.position.set(0, y - 0.01, z); sc.rotation.x = Math.atan2(y - y2, z - z2) * -1; g.add(sc);
    const mouth = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.055), CMAT.black); mouth.position.set(0, y + 0.035, z + 0.175); g.add(mouth);
  }
  /* stripes */
  if (cu.stripe !== 'none') {
    const sm = new THREE.MeshPhysicalMaterial({ color: cu.stripeColor, metalness: 0.2, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08, polygonOffset: true, polygonOffsetFactor: -2 });
    if (cu.stripe === 'side') {
      for (const sx of [-1, 1]) {
        const y = (sh.st(0.5).sillY + sh.st(0.5).S) / 2 - 0.02;
        let run = null; const runs = [];
        for (let f = 0.05; f <= 0.95; f += 0.005) { const ok = sh.st(f).bY < y - 0.06; if (ok && run == null) run = f; if (!ok && run != null) { runs.push([run, f - 0.005]); run = null; } }
        if (run != null) runs.push([run, 0.95]);
        for (const [a, c] of runs) if (c - a > 0.02) g.add(sidePatch(sh, sx, a, c, y - 0.04, y + 0.04, sm, 24, 1, 0.003));
      }
    } else {
      const ranges = [[0.035, d.cowlF - 0.004]];
      if (d.type !== 'roadster' && d.type !== 'truck') { ranges.push([sh.roofF + 0.006, sh.roofR - 0.006]); if (d.type !== 'hatch') ranges.push([sh.cabR + 0.006, 0.97]); }
      if (d.type === 'roadster') ranges.push([d.tub[1] + 0.012, 0.97]);
      if (d.type === 'truck') ranges.push([sh.roofF + 0.006, sh.roofR - 0.006]);
      const offs = cu.stripe === 'twin' ? [-0.17, 0.17] : [0], hw = cu.stripe === 'twin' ? 0.075 : 0.16;
      for (const [a, c] of ranges) if (c > a) for (const ox of offs) g.add(topPatch(sh, a, c, ox - hw, ox + hw, sm, 3, Math.max(6, Math.round((c - a) * 60)), 0.003));
    }
  }
  /* spoiler: customer choice replaces the factory part */
  if (d.type !== 'truck') {
    const want = cu.spoiler === 'none' ? d.wing : cu.spoiler === 'lip' ? (d.type === 'hatch' ? 'roof' : 'lip') : cu.spoiler;
    if (want) addWing(g, sh, want, paint);
  }
  if (d.type === 'truck') { // cab rear window
    const f = sh.roofR - 0.002, s = sh.st(f - 0.01), y = d.H - 0.26, z = sh.warpZ(sh.d.deckF, y) - 0.004;
    const rw = new THREE.Mesh(new THREE.PlaneGeometry(s.rw * 1.5, 0.34), glass); rw.position.set(0, y, z); rw.rotation.y = Math.PI; g.add(rw);
  }
  /* glass & interior */
  if (d.type === 'roadster') addRoadsterCockpit(g, sh, glass);
  else addInterior(g, sh);
  /* wheels */
  const rimMat = new THREE.MeshStandardMaterial({ color: cu.rims, metalness: 0.85, roughness: 0.26 });
  const calMat = new THREE.MeshStandardMaterial({ color: d.cal || '#3a3f46', roughness: 0.4, metalness: 0.3 });
  const wheels = [];
  for (const [sx, front] of [[-1, 1], [1, 1], [-1, 0], [1, 0]]) {
    const w = buildWheel(d, rimMat, calMat, sx, lod);
    w.pivot.position.set(sx * sh.trackX, d.wr, front ? sh.zF : sh.zR);
    g.add(w.pivot); wheels.push({ pivot: w.pivot, spin: w.spin, front: !!front });
  }
  /* soft contact shadow */
  const shd = new THREE.Mesh(new THREE.PlaneGeometry(d.W * 1.2, d.L * 1.06), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: 0.8 }));
  shd.rotation.x = -Math.PI / 2; shd.position.y = 0.015; g.add(shd);
  mergeStatic(g, [body, shd]);
  g.userData = { wheels, wr: d.wr, L: d.L, W: d.W };
  return g;
}
function addInterior(g, sh) {
  const d = sh.d, W2 = d.W2;
  const fDash = sh.cabF + 0.035, sd = sh.st(fDash + 0.03);
  { const fa = sh.cabF + 0.01, fb = Math.min(sh.cabR, sh.roofR + (sh.cabR - sh.roofR) * 0.9), sm = sh.st((fa + fb) / 2);
    const za = sh.warpZ(fa, sm.S), zb = sh.warpZ(fb, sm.S), hgt = sm.S - 0.03 - d.floor;
    const tubm = new THREE.Mesh(new THREE.BoxGeometry(sm.gw * 1.9, hgt, Math.abs(za - zb)), CMAT.interior); tubm.position.set(0, d.floor + hgt / 2, (za + zb) / 2); g.add(tubm);
    const shelfY = sm.S - 0.06; const sb = sh.st(fb), zs1 = sh.warpZ(sh.roofR, shelfY);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(sb.gw * 1.85, 0.04, Math.max(0.05, Math.abs(zs1 - zb))), CMAT.interior); shelf.position.set(0, shelfY, (zs1 + zb) / 2); g.add(shelf); }
  const dash = new THREE.Mesh(new THREE.BoxGeometry(sd.gw * 1.9, 0.16, 0.42), CMAT.interior);
  dash.position.set(0, sd.S - 0.04, sh.warpZ(fDash, sd.S) - 0.24); g.add(dash);
  const fSeat = sh.roofF + (sh.roofR - sh.roofF) * (d.type === 'mid' ? 0.6 : 0.42), ss = sh.st(fSeat), zs = sh.warpZ(fSeat, ss.S);
  const headTop = Math.min(ss.T - 0.1, ss.S + 0.34);
  const seat = (x, z) => {
    const cush = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.5), CMAT.seat); cush.position.set(x, d.floor + 0.25, z); g.add(cush);
    const backH = headTop - 0.14 - (d.floor + 0.3);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, backH, 0.12), CMAT.seat); back.position.set(x, d.floor + 0.3 + backH / 2, z - 0.25); back.rotation.x = -0.18; g.add(back);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.1), CMAT.seat); head.position.set(x, headTop - 0.08, z - 0.3); g.add(head);
  };
  seat(W2 * 0.42, zs); seat(-W2 * 0.42, zs);
  if (['sedan', 'hatch', 'truck'].includes(d.type)) { const fr = sh.roofR - 0.02, sr = sh.st(fr), zr = sh.warpZ(fr, sr.S); seat(W2 * 0.4, zr + 0.25); seat(-W2 * 0.4, zr + 0.25); }
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 24), CMAT.trim);
  wheel.position.set(W2 * 0.42, ss.S + 0.02, zs + 0.5); wheel.rotation.x = -0.35; g.add(wheel);
}
function addRoadsterCockpit(g, sh, glass) {
  const d = sh.d, W2 = d.W2;
  const f0 = d.cowlF + 0.004, s0 = sh.st(f0), y0 = s0.S, z0 = sh.warpZ(f0, y0), z1 = sh.warpZ(d.windF, d.windH);
  const hw0 = s0.gw * 0.98, hw1 = hw0 * 0.9;
  const ws = patchMesh(10, 6, (u, v) => { const xn = u * 2 - 1, hw = lerp(hw0, hw1, v); return [xn * hw, lerp(y0, d.windH, v), lerp(z0, z1, v) - 0.09 * xn * xn]; }, glass, [0, 0.5, 1], 0);
  ws.material = glass; g.add(ws);
  for (const sx of [-1, 1]) g.add(rod(new THREE.Vector3(sx * hw0, y0, z0 - 0.09), new THREE.Vector3(sx * hw1, d.windH, z1 - 0.09), 0.018, CMAT.trim));
  g.add(rod(new THREE.Vector3(-hw1, d.windH, z1 - 0.09), new THREE.Vector3(hw1, d.windH, z1 - 0.09), 0.02, CMAT.trim));
  const fSeat = d.tub[0] + (d.tub[1] - d.tub[0]) * 0.62, ss = sh.st(fSeat), zs = sh.warpZ(fSeat, ss.S), floorY = ss.S - d.tub[2];
  for (const sx of [-1, 1]) {
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.12), CMAT.seat); back.position.set(sx * W2 * 0.4, floorY + 0.36, zs - 0.18); back.rotation.x = -0.2; g.add(back);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.17, 0.1), CMAT.seat); head.position.set(sx * W2 * 0.4, floorY + 0.74, zs - 0.26); g.add(head);
    const cush = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.5), CMAT.seat); cush.position.set(sx * W2 * 0.4, floorY + 0.08, zs + 0.08); g.add(cush);
    if (d.hoops) { const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 8, 20, Math.PI), CMAT.chrome); hoop.position.set(sx * W2 * 0.4, ss.S, zs - 0.42); g.add(hoop); }
  }
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 24), CMAT.trim);
  wheel.position.set(W2 * 0.4, ss.S + 0.0, zs + 0.45); wheel.rotation.x = -0.35; g.add(wheel);
  const dash = new THREE.Mesh(new THREE.BoxGeometry(s0.gw * 1.8, 0.14, 0.36), CMAT.interior); dash.position.set(0, y0 - 0.06, z0 - 0.26); g.add(dash);
}
function plateTex(n) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
  rrect(x, 4, 4, 248, 120, 14); x.fillStyle = '#f2f1ea'; x.fill(); x.lineWidth = 6; x.strokeStyle = '#2b3a5c'; x.stroke();
  x.fillStyle = '#2b3a5c'; x.font = 'bold 22px "Barlow", Arial, sans-serif'; x.textAlign = 'center'; x.fillText('GARAGE KINGS', 128, 32);
  x.font = 'bold 60px "JetBrains Mono", Consolas, monospace'; x.fillText('GK ' + String(n).padStart(2, '0'), 128, 96);
  return new THREE.CanvasTexture(c);
}
function numberMat(n) {
  return new THREE.MeshStandardMaterial({ map: numberTexture(n, '#f2f2ee', '#111'), alphaTest: 0.5, roughness: 0.4 });
}


