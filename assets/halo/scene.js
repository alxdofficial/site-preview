// HALO scene: the setting and props around the figure. Muted, calm, drawn on the dark ground.
// Interface
//   groundY(rect)                                         screen y of the floor line (world y = 0, z = 0)
//   drawBackdrop(c, rect, activity, t, travelled, C)      sky or room behind everything; travelled = metres covered
//   drawProps(c, rect, activity, t, joints, map, C, layer) props in world metres through map; layer 'back' | 'front'
// World: metres, y up, x forward (the figure faces +x and stays near x = 0), z toward the viewer, ground y = 0.
// Near ground details (path, kerb, tufts, stairs, bike) go through map in drawProps('back'), so they move exactly with
// the feet. The backdrop has no map: it reuses the scale and origin seen in the last drawProps call for the same rect
// (first frame falls back to suggestedMap's numbers). Orange and teal stay reserved for the model; nothing here uses them.

const TAU = Math.PI * 2;
const hash = (i, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const col = (p, a = 1) => `rgba(${p[0] | 0},${p[1] | 0},${p[2] | 0},${a})`;
const mix = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mod = (a, n) => ((a % n) + n) % n;

/* ── Reference geometry. figure.js overrides these when it exports BIKE, SEAT, PROPS or STAIRS. ── */
// Defaults equal figure.js's values, so the first frames (before the import resolves) already line up.
const REF = {
  bike: { saddle: [-0.07, 1.02], crank: [0.15, 0.30], crankLen: 0.17, bars: [0.60, 0.98], rearWheel: [-0.27, 0.35], frontWheel: [0.77, 0.35], wheelR: 0.35, cadence: 1.4 },
  seat: { height: 0.45, front: 0.10, back: -0.32, backrest: 0.92 },
  desk: { height: 0.72, front: 0.16, depth: 0.7, keys: 0.40 },
  stove: { height: 0.90, front: 0.24, pot: 0.46, potH: 0.15, potR: 0.13 },
  sink: { height: 0.90, front: 0.24, basin: 0.46, depth: 0.20 },
  mat: { height: 0.015, from: -0.98, to: 1.02 },
  stairs: { rise: 0.17, going: 0.28, travel: 0.56 / 1.3, nosing: [0.10, 0.173] },
  stairsAt: null, // figure.js stairs(t) → { x, y }: nosing and surface of the reference tread
  crankAt: null,  // figure.js crank(t) → angle of the near (right) pedal
};
function adopt(m) {
  if (!m) return;
  const put = (dst, v) => { if (v && typeof v === 'object') Object.assign(dst, v); else if (typeof v === 'number') dst.height = v; };
  if (m.BIKE) Object.assign(REF.bike, m.BIKE);
  put(REF.seat, m.SEAT);
  if (m.PROPS) for (const k of ['desk', 'stove', 'sink', 'mat']) put(REF[k], m.PROPS[k]);
  if (m.STAIRS) Object.assign(REF.stairs, m.STAIRS);
  if (typeof m.stairs === 'function') REF.stairsAt = m.stairs;
  if (typeof m.crank === 'function') REF.crankAt = m.crank;
}
import('./figure.js').then(adopt).catch(() => {});
// Reference tread for the staircase: figure.js's own function when present (exact), else the same rule from travelled.
function stairRef(t, trav) {
  if (REF.stairsAt) return REF.stairsAt(t);
  const S = REF.stairs, r = mod(trav, S.going);
  return { x: S.nosing[0] - r, y: S.nosing[1] - (r * S.rise) / S.going };
}

/* ── Palette: low saturation, warm wood, cool greys, pale warm light ── */
const PAL = {
  sky0: [29, 33, 35], sky1: [47, 52, 52], sun: [236, 222, 196],
  hillFar: [40, 46, 46], hill: [43, 51, 49], field: [41, 49, 46],
  leaf: [62, 78, 66], leafHi: [74, 90, 76], leafDark: [50, 63, 55], trunk: [64, 57, 50],
  pole: [78, 82, 85], glow: [246, 232, 200],
  grass: [56, 70, 58], grassHi: [72, 88, 72], verge: [44, 52, 46],
  pave: [52, 55, 56], paveJoint: [41, 44, 45], kerb: [84, 86, 85], kerbTop: [104, 106, 104],
  dirt: [66, 60, 52], dirtDark: [54, 49, 43], asphalt: [44, 47, 49], paint: [180, 182, 176],
  wall: [42, 45, 46], wallLit: [50, 52, 51], side: [35, 38, 39], skirt: [56, 58, 58],
  floor: [54, 46, 39], floorDark: [44, 38, 33], plank: [43, 37, 31],
  frame: [78, 80, 78], glass0: [58, 70, 72], glass1: [82, 90, 84], outsideTree: [52, 66, 58],
  light: [250, 236, 205],
  wood: [112, 90, 68], woodTop: [128, 104, 80], woodDark: [84, 68, 53],
  metal: [124, 130, 134], metalDark: [92, 97, 101], steel: [150, 156, 160],
  fabric: [70, 82, 86], fabricTop: [84, 96, 100], fabricDark: [58, 68, 72],
  ceramic: [184, 188, 186], ceramicDark: [146, 150, 149], tile: [48, 53, 54],
  cabinet: [70, 74, 72], cabinetTop: [96, 98, 94], cabinetDark: [58, 62, 60],
  bikeFrame: [118, 136, 126], tyre: [20, 22, 23], rim: [112, 116, 118],
  book: [[96, 84, 70], [74, 86, 88], [104, 98, 84], [82, 76, 82], [70, 80, 70]],
};

/* ── Settings ── */
const KIND = {
  walking: 'walk', running: 'run', cycling: 'bike', 'climbing stairs': 'stairs',
  sitting: 'living', standing: 'living', jumping: 'living', 'lying down': 'living',
  typing: 'study', 'stirring a pot': 'kitchen', 'washing dishes': 'kitchen', 'brushing teeth': 'bath',
};
const kindOf = (a) => KIND[a] || 'living';
const OUTDOOR = { walk: 1, run: 1, bike: 1 };

/* ── Projection: the backdrop reuses the last map seen for this rect ── */
const PROJ = new Map();
// drawProps has no travelled argument; drawBackdrop records it each frame for the same rect (joints.travelled wins if set).
const lastTrav = new Map();
const rkey = (r) => `${r.x | 0},${r.y | 0},${r.w | 0},${r.h | 0}`;
export function groundY(rect) { return rect.y + rect.h * 0.8; }
export function sceneScale(rect) { return Math.min(rect.h * 0.4, rect.w * 0.52); }
// A projection that fits the scene; the integrator may use it or its own (everything here works from any affine map).
// Slightly from above and from the left-front, so the faces that look back at the figure (risers, the stove and sink
// fronts) show.
export function suggestedMap(rect) {
  const s = sceneScale(rect), ox = rect.x + rect.w * 0.42, gy = groundY(rect);
  return ([x, y, z]) => [ox + (x + 0.16 * z) * s, gy - (y - 0.1 * z) * s];
}
function proj(rect) {
  const p = PROJ.get(rkey(rect));
  if (p) return p;
  const s = sceneScale(rect);
  return { s, ox: rect.x + rect.w * 0.42, gy: groundY(rect), zx: 0.16, zy: 0.1 };
}
function learn(rect, map) {
  const o = map([0, 0, 0]), a = map([1, 0, 0]), z = map([0, 0, 1]);
  const s = Math.hypot(a[0] - o[0], a[1] - o[1]) || sceneScale(rect);
  const k = rkey(rect);
  if (!PROJ.has(k) && PROJ.size > 24) PROJ.clear();
  PROJ.set(k, { s, ox: o[0], gy: o[1], zx: (z[0] - o[0]) / s, zy: (z[1] - o[1]) / s });
}

/* ── Precomputed scatter (once, at load) ── */
const MID_L = 34, MID = [];
for (let i = 0, u = 0; i < 30; i++) {
  u += 1.1 + hash(i, 1) * 1.9; if (u > MID_L - 1) break;
  MID.push({ u, r: hash(i, 2), h: hash(i, 3), w: hash(i, 4), ph: hash(i, 5) * TAU });
}
const CLOUDS = Array.from({ length: 4 }, (_, i) => ({ u: i * 0.27 + hash(i, 61) * 0.15, y: 0.1 + hash(i, 62) * 0.22, w: 0.25 + hash(i, 63) * 0.3 }));
const TUFT_L = 9, TUFTS = Array.from({ length: 11 }, (_, i) => ({ x: (i + hash(i, 7) * 0.8) * TUFT_L / 11, h: 0.5 + hash(i, 8), n: 3 + ((hash(i, 9) * 3) | 0), z: hash(i, 10) }));
const PEB_L = 6, PEBBLES = Array.from({ length: 26 }, (_, i) => ({ x: hash(i, 11) * PEB_L, z: hash(i, 12), r: 0.4 + hash(i, 13) }));
const LEAVES = Array.from({ length: 11 }, (_, i) => ({ u: hash(i, 21), v: hash(i, 22), r: 0.07 + hash(i, 23) * 0.09, ph: hash(i, 24) * TAU, sp: 0.35 + hash(i, 25) * 0.4 }));
const SEAMS = Array.from({ length: 24 }, (_, i) => hash(i, 31));

/* ── Small drawing helpers ── */
function fillPoly(c, pts) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); c.fill(); }
function seg(c, a, b) { c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
function ellipse(c, x, y, rx, ry) { c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU); }
// A box in world coordinates, faces culled by winding, so it reads right from whatever angle map looks from.
function box(c, map, x0, x1, y0, y1, z0, z1, front, top, side) {
  const F = [
    [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], front],
    [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top],
    [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], side],
    [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], side],
    [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], side],
  ];
  for (const f of F) {
    const p = [map(f[0]), map(f[1]), map(f[2]), map(f[3])];
    let a = 0; for (let i = 0; i < 4; i++) { const q = p[i], r = p[(i + 1) & 3]; a += q[0] * r[1] - r[0] * q[1]; }
    if (a < -0.01) { c.fillStyle = f[4]; fillPoly(c, p); }
  }
}
const shade = (p, a = 1) => [col(p, a), col(mix(p, [255, 255, 255], 0.12), a), col(mix(p, [0, 0, 0], 0.22), a)];

/* ══════════════════════════ Backdrop ══════════════════════════ */
export function drawBackdrop(c, rect, activity, t, travelled, C) {
  const k = kindOf(activity), pr = proj(rect);
  lastTrav.set(rkey(rect), travelled || 0);
  if (lastTrav.size > 24) lastTrav.clear();
  c.save();
  c.beginPath(); c.rect(rect.x, rect.y, rect.w, rect.h); c.clip();
  if (OUTDOOR[k]) outdoor(c, rect, pr, t, travelled || 0, k);
  else if (k === 'stairs') stairwell(c, rect, pr, t);
  else room(c, rect, pr, t, k, activity);
  // A soft vignette so the setting settles into the page ground at its edges.
  const gnd = (C && C.ground) || [30, 34, 36], vx = rect.x + rect.w * 0.45, vy = rect.y + rect.h * 0.5;
  const v = c.createRadialGradient(vx, vy, Math.min(rect.w, rect.h) * 0.32, vx, vy, Math.hypot(rect.w, rect.h) * 0.6);
  v.addColorStop(0, col(gnd, 0)); v.addColorStop(1, col(gnd, 0.55));
  c.fillStyle = v; c.fillRect(rect.x, rect.y, rect.w, rect.h);
  c.restore();
}

function outdoor(c, r, pr, t, trav, k) {
  const { s, ox, gy } = pr, hz = gy - r.h * 0.22, mb = gy - r.h * 0.085, lw = Math.max(0.6, s * 0.006);
  // Sky: dark above, a little warmer and lighter toward the horizon, a low sun glow off to the left.
  let g = c.createLinearGradient(0, r.y, 0, hz);
  g.addColorStop(0, col(PAL.sky0)); g.addColorStop(1, col(PAL.sky1));
  c.fillStyle = g; c.fillRect(r.x, r.y, r.w, hz - r.y + 2);
  const sx = r.x + r.w * 0.16, sy = hz - r.h * 0.03;
  g = c.createRadialGradient(sx, sy, 0, sx, sy, r.w * 0.55);
  g.addColorStop(0, col(PAL.sun, 0.16)); g.addColorStop(0.4, col(PAL.sun, 0.05)); g.addColorStop(1, col(PAL.sun, 0));
  c.fillStyle = g; c.fillRect(r.x, r.y, r.w, hz - r.y + 2);
  // Thin clouds drifting very slowly.
  c.fillStyle = col(PAL.sun, 0.045);
  for (const cl of CLOUDS) {
    const x = r.x + mod(cl.u * r.w * 1.6 - trav * 0.03 * s - t * 0.004 * r.w, r.w * 1.6) - r.w * 0.3, y = r.y + cl.y * (hz - r.y);
    ellipse(c, x, y, cl.w * r.w * 0.5, Math.max(1, r.h * 0.008)); c.fill();
    ellipse(c, x + cl.w * r.w * 0.12, y - r.h * 0.008, cl.w * r.w * 0.25, Math.max(1, r.h * 0.009)); c.fill();
  }

  // Far layer (×0.2): soft hills with a tree line.
  const far = trav * 0.2, steps = 28;
  c.fillStyle = col(PAL.hillFar);
  c.beginPath(); c.moveTo(r.x, gy);
  for (let i = 0; i <= steps; i++) {
    const px = r.x + (r.w * i) / steps, u = (px - ox) / s + far;
    const h = 0.05 + 0.025 * Math.sin(u * 0.31 + 1.3) + 0.018 * Math.sin(u * 0.83) + 0.012 * Math.abs(Math.sin(u * 2.7)) + 0.006 * Math.abs(Math.sin(u * 6.1));
    c.lineTo(px, hz - h * r.h);
  }
  c.lineTo(r.x + r.w, gy); c.closePath(); c.fill();
  // Field between horizon and the verge.
  g = c.createLinearGradient(0, hz, 0, mb);
  g.addColorStop(0, col(PAL.hill)); g.addColorStop(1, col(PAL.field));
  c.fillStyle = g; c.fillRect(r.x, hz + r.h * 0.004, r.w, gy - hz);

  // Mid layer (×0.5): trees and lamp posts, smaller because further away.
  const sm = s * 0.4, shift = trav * 0.5 * s, period = MID_L * sm;
  for (const it of MID) {
    let x = ox + it.u * sm - shift;
    x = r.x + mod(x - r.x + sm * 2, period) - sm * 2;
    if (x > r.x + r.w + sm * 2) continue;
    const lamp = k === 'bike' ? it.r < 0.45 : k === 'walk' ? it.r < 0.22 : false;
    if (lamp) lampPost(c, x, mb, sm, lw);
    else if (k === 'bike' && it.r > 0.8) continue;
    else tree(c, x, mb, sm, it, t);
  }
}

function tree(c, x, base, sm, it, t) {
  const h = (2.4 + it.h * 1.6) * sm, w = (0.75 + it.w * 0.45) * sm, sway = Math.sin(t * 0.7 + it.ph) * 0.035 * sm;
  c.fillStyle = col(PAL.trunk);
  c.fillRect(x - 0.05 * sm, base - h * 0.48, 0.1 * sm, h * 0.48);
  if (it.r > 0.72) { // poplar: tall and narrow
    c.fillStyle = col(PAL.leafDark); ellipse(c, x + sway * 0.5, base - h * 0.62, w * 0.42, h * 0.42); c.fill();
    c.fillStyle = col(PAL.leaf); ellipse(c, x + sway - w * 0.06, base - h * 0.7, w * 0.3, h * 0.33); c.fill();
    return;
  }
  c.fillStyle = col(PAL.leafDark);
  ellipse(c, x + sway * 0.4, base - h * 0.55, w, w * 0.8); c.fill();
  c.fillStyle = col(PAL.leaf);
  ellipse(c, x - w * 0.32 + sway * 0.7, base - h * 0.66, w * 0.62, w * 0.55); c.fill();
  ellipse(c, x + w * 0.28 + sway * 0.8, base - h * 0.74, w * 0.55, w * 0.5); c.fill();
  c.fillStyle = col(PAL.leafHi, 0.55);
  ellipse(c, x - w * 0.2 + sway, base - h * 0.84, w * 0.42, w * 0.32); c.fill();
}

function lampPost(c, x, base, sm, lw) {
  const h = 3.6 * sm, hx = x + 0.32 * sm, hy = base - h + 0.05 * sm;
  const g = c.createRadialGradient(hx, hy + 0.06 * sm, 0, hx, hy + 0.06 * sm, 0.9 * sm);
  g.addColorStop(0, col(PAL.glow, 0.2)); g.addColorStop(1, col(PAL.glow, 0));
  c.fillStyle = g; c.fillRect(hx - sm, hy - sm, 2 * sm, 2 * sm);
  c.strokeStyle = col(PAL.pole); c.lineWidth = Math.max(1, 0.06 * sm); c.lineCap = 'round';
  c.beginPath(); c.moveTo(x, base); c.lineTo(x, base - h + 0.25 * sm);
  c.quadraticCurveTo(x, base - h, x + 0.3 * sm, base - h); c.stroke();
  c.fillStyle = col(PAL.pole); c.fillRect(hx - 0.14 * sm, hy - 0.05 * sm, 0.28 * sm, 0.07 * sm);
  c.fillStyle = col(PAL.glow, 0.8); c.fillRect(hx - 0.1 * sm, hy + 0.02 * sm, 0.2 * sm, Math.max(1, 0.035 * sm));
}

// Indoor room corner with a window, light shafts and swaying leaf shadows.
function roomShell(c, r, pr, t, win, wallCol) {
  const { gy } = pr, wb = gy - r.h * 0.085, bottom = r.y + r.h;
  // Wall, lit a little around the window.
  c.fillStyle = col(wallCol); c.fillRect(r.x, r.y, r.w, wb - r.y + 1);
  const wcx = (win.x0 + win.x1) / 2, wcy = (win.y0 + win.y1) / 2;
  let g = c.createRadialGradient(wcx, wcy, 0, wcx, wcy, r.w * 0.6);
  g.addColorStop(0, col(PAL.light, 0.06)); g.addColorStop(1, col(PAL.light, 0));
  c.fillStyle = g; c.fillRect(r.x, r.y, r.w, wb - r.y);
  // Side wall at the corner, darker, with its own floor line.
  const cx = r.x + r.w * 0.045;
  c.fillStyle = col(PAL.side);
  fillPoly(c, [[r.x, r.y], [cx, r.y + r.h * 0.03], [cx, wb], [r.x, wb + r.h * 0.05]]);
  // Floor: wood planks with perspective spacing and a few end seams.
  g = c.createLinearGradient(0, wb, 0, bottom);
  g.addColorStop(0, col(PAL.floorDark)); g.addColorStop(0.35, col(PAL.floor)); g.addColorStop(1, col(PAL.floorDark));
  c.fillStyle = g;
  fillPoly(c, [[cx, wb], [r.x + r.w, wb], [r.x + r.w, bottom], [r.x, bottom], [r.x, wb + r.h * 0.05]]);
  c.strokeStyle = col(PAL.plank); c.lineWidth = Math.max(0.6, r.h * 0.0025);
  const rows = [0.1, 0.24, 0.43, 0.68, 1];
  let prev = wb;
  for (let i = 0; i < rows.length; i++) {
    const y = wb + (bottom - wb) * rows[i];
    if (i < rows.length - 1) seg(c, [r.x, y], [r.x + r.w, y]);
    for (let j = 0; j < 3; j++) { const sx = r.x + r.w * mod(SEAMS[i * 3 + j] + i * 0.37, 1); seg(c, [sx, prev], [sx, y]); }
    prev = y;
  }
  // Skirting board.
  c.fillStyle = col(PAL.skirt); c.fillRect(cx, wb - r.h * 0.016, r.w, r.h * 0.016);
  c.fillStyle = col(PAL.side); c.fillRect(cx, wb, r.w, Math.max(1, r.h * 0.003));
  return { wb, cx };
}

function windowAndLight(c, r, pr, t, win, wb, frosted) {
  const { x0, x1, y0, y1 } = win, w = x1 - x0, h = y1 - y0, fw = Math.max(1.5, w * 0.06);
  // Outside: dusk sky and a tree that sways slowly.
  let g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, col(PAL.glass0)); g.addColorStop(1, col(PAL.glass1));
  c.fillStyle = g; c.fillRect(x0, y0, w, h);
  c.save(); c.beginPath(); c.rect(x0, y0, w, h); c.clip();
  if (!frosted) {
    const sw = Math.sin(t * 0.6) * w * 0.04;
    c.fillStyle = col(PAL.outsideTree);
    ellipse(c, x0 + w * 0.25 + sw, y0 + h * 0.3, w * 0.42, h * 0.32); c.fill();
    ellipse(c, x0 + w * 0.78 + sw * 1.3, y0 + h * 0.12, w * 0.36, h * 0.26); c.fill();
    c.fillStyle = col(PAL.leafDark);
    ellipse(c, x0 + w * 0.08 + sw * 0.6, y0 + h * 0.55, w * 0.24, h * 0.2); c.fill();
  } else {
    c.fillStyle = col(PAL.light, 0.08); c.fillRect(x0, y0, w, h);
  }
  c.restore();
  // Frame, mullions and sill.
  c.strokeStyle = col(PAL.frame); c.lineWidth = fw;
  c.strokeRect(x0, y0, w, h);
  c.lineWidth = fw * 0.6;
  seg(c, [x0 + w / 2, y0], [x0 + w / 2, y1]); seg(c, [x0, y0 + h * 0.45], [x1, y0 + h * 0.45]);
  c.fillStyle = col(PAL.frame); c.fillRect(x0 - fw * 1.6, y1 + fw * 0.4, w + fw * 3.2, fw * 1.4);
  // Light shafts falling diagonally to a patch on the floor, toward the viewer and to the right.
  const dx = r.h * 0.32, py0 = wb + r.h * 0.03, py1 = Math.min(r.y + r.h, wb + r.h * 0.16);
  const P = [[x0 + dx, py0], [x1 + dx, py0], [x1 + dx * 1.45, py1], [x0 + dx * 1.45, py1]];
  g = c.createLinearGradient(x0, y0, x0 + dx, py0);
  g.addColorStop(0, col(PAL.light, 0.075)); g.addColorStop(1, col(PAL.light, 0.012));
  c.fillStyle = g;
  fillPoly(c, [[x0, y0 + fw], [x1, y0 + fw], P[2], P[3]]);
  c.fillStyle = col(PAL.light, 0.03);
  fillPoly(c, [[x0 + w * 0.15, y0 + h * 0.1], [x1 - w * 0.2, y0 + h * 0.1], [P[1][0] - w * 0.2, py1], [P[0][0] + w * 0.1, py1]]);
  // Floor patch with the window cross and leaf shadows swaying in it.
  c.fillStyle = col(PAL.light, 0.11); fillPoly(c, P);
  c.save(); c.beginPath(); c.moveTo(P[0][0], P[0][1]); for (let i = 1; i < 4; i++) c.lineTo(P[i][0], P[i][1]); c.closePath(); c.clip();
  c.strokeStyle = col(PAL.floorDark, 0.55); c.lineWidth = fw * 1.2;
  seg(c, [(P[0][0] + P[1][0]) / 2, py0], [(P[3][0] + P[2][0]) / 2, py1]);
  const my = py0 + (py1 - py0) * 0.5; seg(c, [P[0][0] + dx * 0.2, my], [P[1][0] + dx * 0.25, my]);
  c.fillStyle = col(PAL.floorDark, 0.4);
  for (const L of LEAVES) {
    const lx = x0 + dx + L.u * (w + dx * 0.45) + Math.sin(t * L.sp + L.ph) * w * 0.07, ly = py0 + L.v * (py1 - py0);
    ellipse(c, lx, ly, L.r * w, L.r * w * 0.45); c.fill();
  }
  c.restore();
  // A softer dapple on the wall beside the window, where light bounces off the leaves outside.
  const ux = x1 + w * 0.35, uy = y0 + h * 0.2, uw = w * 0.9, uh = h * 0.9;
  g = c.createRadialGradient(ux + uw / 2, uy + uh / 2, 0, ux + uw / 2, uy + uh / 2, uw * 0.7);
  g.addColorStop(0, col(PAL.light, 0.05)); g.addColorStop(1, col(PAL.light, 0));
  c.fillStyle = g; c.fillRect(ux - uw * 0.2, uy - uh * 0.2, uw * 1.4, uh * 1.4);
  c.fillStyle = col(PAL.wall, 0.35);
  for (let i = 0; i < 6; i++) {
    const L = LEAVES[i], lx = ux + L.u * uw + Math.sin(t * L.sp * 0.8 + L.ph) * uw * 0.06, ly = uy + L.v * uh;
    ellipse(c, lx, ly, L.r * uw * 0.8, L.r * uw * 0.5); c.fill();
  }
}

function plant(c, x, base, s, t) {
  const pw = 0.2 * s, ph = 0.24 * s;
  c.fillStyle = col(PAL.leafDark);
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i - 3) * 0.32 + Math.sin(t * 0.5 + i) * 0.04, L = (0.38 + 0.18 * hash(i, 41)) * s;
    c.save(); c.translate(x, base - ph); c.rotate(a);
    c.fillStyle = col(i % 2 ? PAL.leaf : PAL.leafDark);
    ellipse(c, L * 0.5, 0, L * 0.5, L * 0.12); c.fill(); c.restore();
  }
  c.fillStyle = col(PAL.ceramicDark, 0.75);
  fillPoly(c, [[x - pw * 0.55, base - ph], [x + pw * 0.55, base - ph], [x + pw * 0.4, base], [x - pw * 0.4, base]]);
}

function room(c, r, pr, t, k, activity) {
  const { s, ox } = pr, wb0 = pr.gy - r.h * 0.085, W = (xw) => ox + xw * s, H = (yw) => wb0 - yw * s;
  let win;
  const Y = (f) => r.y + r.h * f;
  if (k === 'kitchen' && activity === 'washing dishes') win = { x0: W(0.22), x1: W(0.86), y0: Y(0.1), y1: Y(0.36) };
  else if (k === 'bath') win = { x0: r.x + r.w * 0.1, x1: r.x + r.w * 0.23, y0: Y(0.08), y1: Y(0.26) };
  else win = { x0: r.x + r.w * 0.1, x1: r.x + r.w * 0.29, y0: Y(0.08), y1: Y(0.44) };
  const wallCol = k === 'bath' ? [44, 48, 49] : k === 'kitchen' ? [43, 45, 43] : PAL.wall;
  const { wb } = roomShell(c, r, pr, t, win, wallCol);

  if (k === 'bath') { // tiles to shoulder height
    c.strokeStyle = col(PAL.tile); c.lineWidth = Math.max(0.6, s * 0.004);
    const top = H(1.25), ts = 0.2 * s;
    c.fillStyle = col([47, 52, 53]); c.fillRect(r.x + r.w * 0.045, top, r.w, wb - top - r.h * 0.016);
    for (let y = top; y < wb - r.h * 0.016; y += ts) seg(c, [r.x, y], [r.x + r.w, y]);
    for (let x = ox - Math.ceil((ox - r.x) / ts) * ts; x < r.x + r.w; x += ts) seg(c, [x, top], [x, wb - r.h * 0.016]);
  }
  if (k === 'kitchen') { // upper cabinets and a tiled splashback
    const top = H(1.48), cl = W(-0.35);
    c.fillStyle = col([47, 50, 49]); c.fillRect(cl, top, r.x + r.w - cl, H(0.9) - top);
    c.strokeStyle = col([41, 44, 43]); c.lineWidth = Math.max(0.6, s * 0.004);
    for (let y = top + 0.12 * s; y < H(0.9); y += 0.12 * s) seg(c, [cl, y], [r.x + r.w, y]);
    if (activity !== 'washing dishes') {
      c.fillStyle = col(PAL.cabinetDark); c.fillRect(cl, H(2.15), r.x + r.w - cl, 0.55 * s);
      c.strokeStyle = col(PAL.wall); c.lineWidth = Math.max(1, s * 0.008);
      for (let x = cl + 0.5 * s; x < r.x + r.w; x += 0.5 * s) seg(c, [x, H(2.15)], [x, H(1.6)]);
      // Range hood over the stove.
      c.fillStyle = col(PAL.metalDark);
      fillPoly(c, [[W(0.26), H(1.62)], [W(0.66), H(1.62)], [W(0.78), H(1.44)], [W(0.14), H(1.44)]]);
    } else {
      c.fillStyle = col(PAL.cabinetDark); c.fillRect(W(1.15), H(2.15), r.x + r.w - W(1.15), 0.55 * s);
    }
  }
  if (k === 'study') { // a shelf with books above the desk
    const sy = H(1.5), x0 = W(0.22), x1 = W(1.0);
    c.fillStyle = col(PAL.woodDark); c.fillRect(x0, sy, x1 - x0, Math.max(1.5, 0.025 * s));
    let x = x0 + 0.04 * s;
    for (let i = 0; i < 9 && x < x1 - 0.1 * s; i++) {
      const bw = (0.035 + hash(i, 51) * 0.03) * s, bh = (0.17 + hash(i, 52) * 0.08) * s;
      c.fillStyle = col(PAL.book[i % 5]);
      if (i === 6) { c.save(); c.translate(x, sy); c.rotate(-0.25); c.fillRect(0, -bh, bw, bh); c.restore(); x += bw * 2.4; }
      else { c.fillRect(x, sy - bh, bw, bh); x += bw + 0.005 * s; }
    }
  }
  windowAndLight(c, r, pr, t, win, wb, k === 'bath');
  if (k === 'living') {
    plant(c, r.x + r.w * 0.06 + 0.15 * s, wb + r.h * 0.02, s, t);
    // A small framed picture.
    const fx = W(0.55), fy = H(1.75), fw = 0.42 * s, fh = 0.3 * s;
    c.fillStyle = col(PAL.woodDark); c.fillRect(fx, fy, fw, fh);
    c.fillStyle = col([60, 66, 64]); c.fillRect(fx + 0.03 * s, fy + 0.03 * s, fw - 0.06 * s, fh - 0.06 * s);
    c.fillStyle = col([72, 80, 74]);
    fillPoly(c, [[fx + 0.03 * s, fy + fh - 0.03 * s], [fx + fw * 0.4, fy + fh * 0.45], [fx + fw * 0.65, fy + fh * 0.62], [fx + fw - 0.03 * s, fy + fh * 0.4], [fx + fw - 0.03 * s, fy + fh - 0.03 * s]]);
  }
}

function stairwell(c, r, pr, t) {
  const { s, ox } = pr, wb0 = pr.gy - r.h * 0.085;
  const win = { x0: r.x + r.w * 0.1, x1: r.x + r.w * 0.22, y0: r.y + r.h * 0.08, y1: r.y + r.h * 0.42 };
  c.fillStyle = col(PAL.wall); c.fillRect(r.x, r.y, r.w, r.h);
  const g = c.createRadialGradient(win.x1, win.y1, 0, win.x1, win.y1, r.w * 0.7);
  g.addColorStop(0, col(PAL.light, 0.06)); g.addColorStop(1, col(PAL.light, 0));
  c.fillStyle = g; c.fillRect(r.x, r.y, r.w, r.h);
  windowAndLight(c, r, pr, t, win, r.y + r.h * 0.52, false);
}

/* ══════════════════════════ Props ══════════════════════════ */
export function drawProps(c, rect, activity, t, joints, map, C, layer) {
  if (!joints || !map) return;
  learn(rect, map);
  const k = kindOf(activity), pr = proj(rect), J = joints;
  c.save();
  c.beginPath(); c.rect(rect.x, rect.y, rect.w, rect.h); c.clip();
  c.lineCap = 'round'; c.lineJoin = 'round';
  const travelled = J.travelled ?? lastTrav.get(rkey(rect)) ?? t * 1.2;
  if (layer === 'front') front(c, rect, pr, activity, t, J, map, travelled);
  else back(c, rect, pr, activity, k, t, J, map, travelled);
  c.restore();
}

function back(c, r, pr, act, k, t, J, map, trav) {
  const s = pr.s;
  if (!J.projected && OUTDOOR[k]) nearGround(c, r, pr, t, trav, k);
  switch (act) {
    case 'cycling': bike(c, map, s, J, t, trav, 'back'); break;
    case 'climbing stairs': {
      if(!J.projected){ stairs(c,r,map,pr,t,trav,'back');break; }
      const {going,rise}=REF.stairs, a=stairRef(t,trav);
      c.fillStyle='#171817';
      for(let i=-12;i<=14;i++){
        const [x,y]=map([a.x+i*going,a.y+i*rise,0]);
        c.fillRect(x,y,going*s+.6,Math.max(0,r.h-y));
      }
      break;
    }
    case 'sitting': sofa(c, map, s, J, 'back'); break;
    case 'typing': desk(c, map, s, J, t, 'back'); break;
    case 'stirring a pot': stove(c, map, s, J, t); shadow(c, map, s, J); break;
    case 'washing dishes': sink(c, map, s, J, t); shadow(c, map, s, J); break;
    case 'brushing teeth': vanity(c, map, s, J, t); shadow(c, map, s, J); break;
    case 'lying down': mat(c, map, s, J); break;
    default: shadow(c, map, s, J);
  }
}
function front(c, r, pr, act, t, J, map, trav) {
  const s = pr.s;
  switch (act) {
    case 'cycling': bike(c, map, s, J, t, trav, 'front'); break;
    case 'climbing stairs': stairs(c, r, map, pr, t, trav, 'front'); break;
    case 'sitting': sofa(c, map, s, J, 'front'); break;
    case 'typing': desk(c, map, s, J, t, 'front'); break;
    case 'brushing teeth': toothbrush(c, map, s, J); break;
  }
}

/* Soft contact shadow, smaller and fainter as the feet leave the floor. */
function shadow(c, map, s, J) {
  const aL = J.ankleL, aR = J.ankleR, p = J.pelvis || J.chest;
  if (!aL || !aR || !p) return;
  const lift = Math.max(0, Math.min(aL[1], aR[1]) - 0.085), k = 1 / (1 + lift * 4);
  const x = (aL[0] + aR[0] + p[0] * 2) / 4, [sx, sy] = map([x, 0, 0]);
  const rx = 0.34 * s * (0.6 + 0.4 * k), ry = 0.06 * s * (0.6 + 0.4 * k);
  c.save(); c.translate(sx, sy); c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(0,0,0,${0.42 * k})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, rx, 0, TAU); c.fill(); c.restore();
}

/* Near ground (×1): exactly under the feet. */
function nearGround(c, r, pr, t, trav, k) {
  const { s, ox, gy } = pr, bottom = r.y + r.h;
  const mb = gy - r.h * 0.07, pf = gy - r.h * 0.04, pn = gy + r.h * 0.055, lw = Math.max(0.6, s * 0.006);
  const X = (w) => ox + (w - trav) * s;
  // Verge behind the path.
  let g = c.createLinearGradient(0, mb, 0, pf);
  g.addColorStop(0, col(PAL.verge)); g.addColorStop(1, col(PAL.grass));
  c.fillStyle = g; c.fillRect(r.x, mb, r.w, pf - mb + 1);
  // Path surface.
  const surf = k === 'run' ? PAL.dirt : k === 'bike' ? PAL.asphalt : PAL.pave;
  g = c.createLinearGradient(0, pf, 0, pn);
  g.addColorStop(0, col(mix(surf, [0, 0, 0], 0.08))); g.addColorStop(1, col(surf));
  c.fillStyle = g; c.fillRect(r.x, pf, r.w, pn - pf);
  const slant = clamp(pr.zy ? pr.zx / pr.zy : 0, -0.9, 0.9) * 0.8;
  if (k === 'walk') { // slabs
    c.strokeStyle = col(PAL.paveJoint); c.lineWidth = lw;
    const L = 0.9, w0 = Math.floor((trav + (r.x - ox) / s) / L) - 1;
    for (let i = w0; X(i * L) < r.x + r.w + s; i++) { const x = X(i * L); seg(c, [x, pf], [x + slant * (pn - pf), pn]); }
    seg(c, [r.x, (pf + pn) / 2], [r.x + r.w, (pf + pn) / 2]);
  } else if (k === 'bike') { // dashed centre line
    c.fillStyle = col(PAL.paint, 0.22);
    const L = 3, w0 = Math.floor((trav + (r.x - ox) / s) / L) - 1, y = gy + r.h * 0.018, hh = Math.max(1, r.h * 0.006);
    for (let i = w0; X(i * L) < r.x + r.w + s; i++) { const x = X(i * L); c.fillRect(x, y, 1.4 * s, hh); }
  } else { // gravel
    c.fillStyle = col(PAL.dirtDark);
    const n0 = Math.floor((trav + (r.x - ox) / s) / PEB_L) - 1;
    for (let n = n0; X(n * PEB_L) < r.x + r.w; n++) for (const p of PEBBLES) {
      const x = X(n * PEB_L + p.x); if (x < r.x - 4 || x > r.x + r.w + 4) continue;
      c.fillRect(x, pf + p.z * (pn - pf), Math.max(1, p.r * s * 0.012), Math.max(1, p.r * s * 0.008));
    }
  }
  // Kerb (paved and road) or a soft dirt edge (running).
  if (k !== 'run') {
    const kh = Math.max(1.5, r.h * 0.012);
    c.fillStyle = col(PAL.kerb); c.fillRect(r.x, pf - kh, r.w, kh);
    c.fillStyle = col(PAL.kerbTop); c.fillRect(r.x, pf - kh, r.w, Math.max(0.6, kh * 0.3));
    c.strokeStyle = col(mix(PAL.kerb, [0, 0, 0], 0.25)); c.lineWidth = lw * 0.8;
    const L = 1.0, w0 = Math.floor((trav + (r.x - ox) / s) / L) - 1;
    for (let i = w0; X(i * L) < r.x + r.w + s; i++) { const x = X(i * L); seg(c, [x, pf - kh], [x, pf]); }
  } else {
    c.fillStyle = col(PAL.grass);
    for (let i = 0; i < 40; i++) { const x = r.x + mod(i * 0.37 * s - trav * s, r.w + s) - s * 0.5; c.fillRect(x, pf - r.h * 0.006, s * 0.18, r.h * 0.008); }
  }
  // Tufts on the verge, at the same speed as the path.
  tufts(c, r, X, trav, s, ox, mb + (pf - mb) * 0.25, (pf - mb) * 0.6, 1, t);
  // Front verge, darker, with tufts a little faster (closer to the viewer).
  g = c.createLinearGradient(0, pn, 0, bottom);
  g.addColorStop(0, col(PAL.grass)); g.addColorStop(1, col(PAL.verge));
  c.fillStyle = g; c.fillRect(r.x, pn, r.w, bottom - pn);
  const X2 = (w) => ox + (w - trav * 1.2) * s * 1.2;
  tufts(c, r, X2, trav * 1.2, s * 1.2, ox, pn + (bottom - pn) * 0.35, (bottom - pn) * 0.5, 1.6, t);
}
function tufts(c, r, X, trav, s, ox, y0, dy, size, t) {
  c.strokeStyle = col(PAL.grassHi); c.lineWidth = Math.max(0.7, s * 0.007);
  const n0 = Math.floor((trav + (r.x - ox) / s) / TUFT_L) - 1;
  for (let n = n0; n < n0 + 4; n++) for (const tf of TUFTS) {
    const x = X(n * TUFT_L + tf.x); if (x < r.x - 10 || x > r.x + r.w + 10) continue;
    const y = y0 + tf.z * dy, h = tf.h * 0.07 * s * size, sw = Math.sin(t * 1.3 + tf.x) * 0.15;
    c.beginPath();
    for (let b = 0; b < tf.n; b++) { const a = (b - (tf.n - 1) / 2) * 0.35 + sw; c.moveTo(x + b * 0.01 * s, y); c.lineTo(x + b * 0.01 * s + Math.sin(a) * h, y - Math.cos(a) * h); }
    c.stroke();
  }
}


// One flat face in world coordinates, culled by winding like box().
function face(c, map, pts, fill) {
  const p = pts.map(map);
  let a = 0; for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length]; a += q[0] * r[1] - r[0] * q[1]; }
  if (a < -0.01) { c.fillStyle = fill; fillPoly(c, p); }
}

/* ── Bike: wheels roll by travelled; the cranks turn with figure.js's crank(t), so the pedals sit under the feet. ── */
function bike(c, map, s, J, t, trav, layer) {
  const B = REF.bike, R = B.wheelR, cr = B.crank, L = B.crankLen, P = (x, y, z = 0) => map([x, y, z]);
  const lw = Math.max(1, s * 0.022);
  let aN;
  if (REF.crankAt) aN = REF.crankAt(t);
  else { // fall back on the near foot: the ball of the foot sits on the pedal
    const nearR = (J.ankleR[2] ?? 0) >= (J.ankleL[2] ?? 0), a = nearR ? J.ankleR : J.ankleL, to = (nearR ? J.toeR : J.toeL) || a;
    aN = Math.atan2(a[1] * 0.4 + to[1] * 0.6 - 0.03 - cr[1], a[0] * 0.4 + to[0] * 0.6 - cr[0]);
  }
  const pedal = (a, z) => [cr[0] + Math.cos(a) * L, cr[1] + Math.sin(a) * L, z];
  const crankArm = (a, z, near) => {
    const p = pedal(a, z), o = P(cr[0], cr[1], z), q = P(p[0], p[1], z), pw = 0.05 * s;
    c.strokeStyle = col(near ? PAL.steel : PAL.metalDark); c.lineWidth = lw * 1.1; seg(c, o, q);
    c.fillStyle = col(near ? [58, 62, 64] : [44, 47, 49]); c.fillRect(q[0] - pw, q[1] - lw * 0.55, pw * 2, lw * 1.1);
    if (near) { c.fillStyle = col(PAL.steel); ellipse(c, o[0], o[1], lw * 0.9, lw * 0.9); c.fill(); }
  };
  if (layer === 'front') { crankArm(aN, 0.11, true); return; }

  const rw = B.rearWheel, fw = B.frontWheel, sad = B.saddle, bar = B.bars, spin = -trav / R;
  // Ground shadow under both wheels.
  const g0 = P(rw[0] - 0.25, 0), g1 = P(fw[0] + 0.25, 0);
  c.fillStyle = 'rgba(0,0,0,0.3)'; ellipse(c, (g0[0] + g1[0]) / 2, g0[1], (g1[0] - g0[0]) / 2, 0.035 * s); c.fill();
  crankArm(aN + Math.PI, -0.11, false);
  // Wheels: tyre, rim, 18 spokes turning with distance, a valve so the turning reads even when the spokes blur.
  for (const w of [rw, fw]) {
    const [cx, cy] = P(w[0], w[1]);
    c.strokeStyle = col(PAL.tyre); c.lineWidth = 0.045 * s; ellipse(c, cx, cy, (R - 0.022) * s, (R - 0.022) * s); c.stroke();
    c.strokeStyle = col(PAL.rim); c.lineWidth = Math.max(0.8, 0.012 * s); ellipse(c, cx, cy, (R - 0.05) * s, (R - 0.05) * s); c.stroke();
    c.strokeStyle = col(PAL.rim, 0.5); c.lineWidth = Math.max(0.5, 0.0045 * s);
    c.beginPath();
    for (let i = 0; i < 18; i++) { const a = spin + (i * TAU) / 18, e = P(w[0] + Math.cos(a) * (R - 0.05), w[1] + Math.sin(a) * (R - 0.05)); c.moveTo(cx, cy); c.lineTo(e[0], e[1]); }
    c.stroke();
    const vp = P(w[0] + Math.cos(spin) * (R - 0.06), w[1] + Math.sin(spin) * (R - 0.06));
    c.fillStyle = col(PAL.steel); ellipse(c, vp[0], vp[1], lw * 0.45, lw * 0.45); c.fill();
    c.fillStyle = col(PAL.metalDark); ellipse(c, cx, cy, 0.024 * s, 0.024 * s); c.fill();
  }
  // Frame geometry from the reference points.
  const seatTop = [sad[0] + (cr[0] - sad[0]) * 0.14, sad[1] - (sad[1] - cr[1]) * 0.14];
  const headTop = [bar[0] - 0.06, bar[1] - 0.1], fv = [fw[0] - headTop[0], fw[1] - headTop[1]];
  const headBot = [headTop[0] + fv[0] * 0.22, headTop[1] + fv[1] * 0.22];
  // Chain from the ring to the rear cog.
  const ringR = 0.1, cogR = 0.04;
  c.strokeStyle = col(PAL.metalDark); c.lineWidth = Math.max(0.8, 0.008 * s);
  seg(c, P(cr[0], cr[1] + ringR), P(rw[0], rw[1] + cogR)); seg(c, P(cr[0], cr[1] - ringR), P(rw[0], rw[1] - cogR));
  const Ln = (a, b) => { const p = P(a[0], a[1]), q = P(b[0], b[1]); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); };
  c.strokeStyle = col(PAL.bikeFrame); c.lineWidth = lw;
  c.beginPath(); Ln(rw, cr); Ln(rw, seatTop); Ln(cr, seatTop); Ln(seatTop, headTop); Ln(cr, headBot); c.stroke();
  c.lineWidth = lw * 1.25; c.beginPath(); Ln(headTop, headBot); c.stroke();
  c.lineWidth = lw * 0.85; c.beginPath(); Ln(headBot, fw); c.stroke();
  // Seat post, saddle, stem and drop bars.
  c.strokeStyle = col(PAL.steel); c.lineWidth = lw * 0.75; c.beginPath(); Ln(seatTop, sad); Ln(headTop, bar); c.stroke();
  c.fillStyle = col([38, 40, 42]);
  const s0 = P(sad[0] - 0.12, sad[1] + 0.012), s1 = P(sad[0] + 0.11, sad[1] + 0.006);
  c.beginPath(); c.moveTo(s0[0], s0[1]); c.quadraticCurveTo((s0[0] + s1[0]) / 2, s0[1] - 0.045 * s, s1[0], s1[1]); c.lineTo(s0[0] + 0.02 * s, s0[1] + 0.025 * s); c.closePath(); c.fill();
  c.strokeStyle = col([44, 46, 48]); c.lineWidth = lw * 1.1;
  const b0 = P(bar[0], bar[1]), b1 = P(bar[0] + 0.1, bar[1] + 0.005), b2 = P(bar[0] + 0.08, bar[1] - 0.12), b3 = P(bar[0] + 0.02, bar[1] - 0.13);
  c.beginPath(); c.moveTo(b0[0], b0[1]); c.bezierCurveTo(b1[0], b1[1], b2[0] + 0.03 * s, b2[1], b3[0], b3[1]); c.stroke();
  // Chain ring, its five bolts turning with the cranks.
  const crk = P(cr[0], cr[1]);
  c.strokeStyle = col(PAL.steel); c.lineWidth = Math.max(1, 0.014 * s); ellipse(c, crk[0], crk[1], ringR * s, ringR * s); c.stroke();
  c.fillStyle = col(PAL.steel);
  for (let i = 0; i < 5; i++) { const a = aN + (i * TAU) / 5, p = P(cr[0] + Math.cos(a) * ringR * 0.55, cr[1] + Math.sin(a) * ringR * 0.55); ellipse(c, p[0], p[1], lw * 0.32, lw * 0.32); c.fill(); }
}

/* ── Stairs: tread k has its nosing at stairs(t) + k·(going, rise), so the steps sit under the feet. ── */
function stairs(c, r, map, pr, t, trav, layer) {
  const S = REF.stairs, { rise, going } = S, slope = rise / going, ref = stairRef(t, trav), s = pr.s;
  const zN = 0.24, zF = -0.5;
  const k0 = Math.floor((-2.6 - ref.x) / going), k1 = Math.ceil((2.8 - ref.x) / going);
  const X = (k) => ref.x + k * going, Yk = (k) => ref.y + k * rise;
  const line = (x, h) => ref.y + (x - ref.x) * slope + h; // parallel to the pitch, through the nosings
  const xa = X(k0), xb = X(k1);
  if (layer === 'front') { // near balustrade, faint so the legs stay readable
    c.strokeStyle = col(PAL.metal, 0.2); c.lineWidth = Math.max(0.6, s * 0.008);
    for (let k = k0; k <= k1; k++) { const x = X(k) + going * 0.5; seg(c, map([x, Yk(k), zN]), map([x, line(x, 0.88), zN])); }
    c.strokeStyle = col(PAL.woodTop, 0.5); c.lineWidth = Math.max(1, s * 0.022);
    seg(c, map([xa, line(xa, 0.9), zN]), map([xb, line(xb, 0.9), zN]));
    return;
  }
  // Wall: a band of light along the pitch, skirting, a wall rail on brackets and two frames, all moving with the steps.
  c.fillStyle = col(PAL.light, 0.03);
  fillPoly(c, [map([xa, line(xa, 0.95), zF]), map([xb, line(xb, 0.95), zF]), map([xb, line(xb, 1.7), zF]), map([xa, line(xa, 1.7), zF])]);
  for (let k = Math.ceil(k0 / 9) * 9; k <= k1 + 9; k += 9) {
    const fx = X(k) - 0.1, fy = line(fx, 1.25);
    c.fillStyle = col(PAL.woodDark); fillPoly(c, [map([fx, fy, zF]), map([fx + 0.36, fy, zF]), map([fx + 0.36, fy + 0.28, zF]), map([fx, fy + 0.28, zF])]);
    c.fillStyle = col([60, 66, 64]); fillPoly(c, [map([fx + 0.03, fy + 0.03, zF]), map([fx + 0.33, fy + 0.03, zF]), map([fx + 0.33, fy + 0.25, zF]), map([fx + 0.03, fy + 0.25, zF])]);
  }
  c.fillStyle = col(PAL.skirt);
  fillPoly(c, [map([xa, line(xa, 0.13), zF]), map([xb, line(xb, 0.13), zF]), map([xb, line(xb, -0.3), zF]), map([xa, line(xa, -0.3), zF])]);
  c.strokeStyle = col(PAL.metalDark); c.lineWidth = Math.max(0.7, s * 0.008);
  for (let k = Math.ceil(k0 / 4) * 4; k <= k1; k += 4) { const x = X(k); seg(c, map([x, line(x, 0.88), zF]), map([x, line(x, 0.8), zF])); }
  c.strokeStyle = col(PAL.woodDark); c.lineWidth = Math.max(1, s * 0.02);
  seg(c, map([xa, line(xa, 0.9), zF]), map([xb, line(xb, 0.9), zF]));
  // Treads and risers, from the far end toward the camera side.
  // Depth along the view direction (-zx, zy, 1): draw the steps furthest from the camera first.
  const up = -pr.zx * going + pr.zy * rise >= 0;
  const tread = col(PAL.woodTop), riser = col([74, 76, 74]);
  for (let i = 0; i <= k1 - k0; i++) {
    const k = up ? k0 + i : k1 - i, x = X(k), y = Yk(k);
    face(c, map, [[x, y - rise, zF], [x, y - rise, zN], [x, y, zN], [x, y, zF]], riser);
    face(c, map, [[x, y, zN], [x + going, y, zN], [x + going, y, zF], [x, y, zF]], tread);
    c.strokeStyle = col(mix(PAL.woodTop, [255, 255, 255], 0.15)); c.lineWidth = Math.max(0.6, s * 0.006);
    seg(c, map([x, y, zN]), map([x, y, zF]));
  }
  // Near string: the sawtooth side face, filled down out of view, with a wood edge along the steps.
  const prof = [];
  for (let k = k0; k <= k1; k++) { const x = X(k), y = Yk(k); prof.push([x, y - rise, zN], [x, y, zN]); }
  prof.push([xb + going, Yk(k1), zN], [xb + going, -4, zN], [xa, -4, zN]);
  c.fillStyle = col([58, 61, 60]); fillPoly(c, prof.map(map));
  c.strokeStyle = col(PAL.wood); c.lineWidth = Math.max(0.8, s * 0.012);
  c.beginPath(); prof.slice(0, -2).forEach((p, i) => { const q = map(p); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.stroke();
}

/* ── Living room: an armchair on SEAT, a side table with a lamp. ── */
function sofa(c, map, s, J, layer) {
  const S = REF.seat, seat = S.height, x0 = S.back - 0.16, x1 = S.front + 0.08, zf = -0.42, zn = 0.42;
  const [F, T, Sd] = shade(PAL.fabric), dark = col(PAL.woodDark);
  if (layer === 'front') { box(c, map, x0 + 0.02, x1 - 0.02, 0.12, 0.6, zn - 0.11, zn, F, T, Sd); return; }
  // Side table and lamp beyond the knees, against the wall.
  const tx = x1 + 0.55, top = 0.52;
  box(c, map, tx, tx + 0.36, top - 0.03, top, -0.5, -0.18, col(PAL.wood), col(PAL.woodTop), dark);
  box(c, map, tx + 0.03, tx + 0.06, 0, top - 0.03, -0.48, -0.44, dark, dark, dark);
  box(c, map, tx + 0.3, tx + 0.33, 0, top - 0.03, -0.48, -0.44, dark, dark, dark);
  const lx = tx + 0.18, sh = map([lx, top + 0.36, -0.34]);
  const g = c.createRadialGradient(sh[0], sh[1], 0, sh[0], sh[1], 0.6 * s);
  g.addColorStop(0, col(PAL.glow, 0.17)); g.addColorStop(1, col(PAL.glow, 0));
  c.fillStyle = g; c.fillRect(sh[0] - 0.6 * s, sh[1] - 0.6 * s, 1.2 * s, 1.2 * s);
  c.strokeStyle = col(PAL.metalDark); c.lineWidth = Math.max(1, s * 0.012); seg(c, map([lx, top, -0.34]), map([lx, top + 0.3, -0.34]));
  c.fillStyle = col([158, 148, 128]);
  fillPoly(c, [map([lx - 0.11, top + 0.27, -0.34]), map([lx + 0.11, top + 0.27, -0.34]), map([lx + 0.07, top + 0.43, -0.34]), map([lx - 0.07, top + 0.43, -0.34])]);
  // Chair shadow, legs, far arm, base, cushion, back.
  const sp = map([(x0 + x1) / 2, 0, 0]);
  c.fillStyle = 'rgba(0,0,0,0.3)'; ellipse(c, sp[0], sp[1], (x1 - x0) * 0.62 * s, 0.05 * s); c.fill();
  for (const [x, z] of [[x0 + 0.03, zf + 0.04], [x1 - 0.07, zf + 0.04]]) box(c, map, x, x + 0.04, 0, 0.12, z, z + 0.04, dark, dark, dark);
  box(c, map, x0, x1 - 0.02, 0.12, 0.6, zf, zf + 0.11, F, T, Sd);
  box(c, map, x0, x1, 0.12, seat - 0.1, zf, zn, col(PAL.fabricDark), T, Sd);
  box(c, map, x0 + 0.14, x1, seat - 0.1, seat, zf + 0.1, zn - 0.1, F, T, Sd);
  box(c, map, x0, x0 + 0.15, 0.12, S.backrest, zf, zn, F, T, Sd);
  for (const [x, z] of [[x0 + 0.03, zn - 0.08], [x1 - 0.07, zn - 0.08]]) box(c, map, x, x + 0.04, 0, 0.12, z, z + 0.04, dark, dark, dark);
}

/* ── Study: desk from PROPS.desk, laptop at the keys, chair on SEAT. ── */
function desk(c, map, s, J, t, layer) {
  const D = REF.desk, h = D.height, x0 = D.front, x1 = D.front + D.depth, zf = -0.42, zn = 0.4, th = 0.035;
  const [F, T, Sd] = shade(PAL.wood), dark = col(PAL.woodDark);
  const leg = (x, z) => box(c, map, x, x + 0.04, 0, h - th, z, z + 0.04, dark, dark, dark);
  if (layer === 'front') { leg(x0 + 0.03, zn - 0.06); leg(x1 - 0.07, zn - 0.06); return; }
  // Desk lamp glow first, so the chair and desk sit in it.
  const ax = x1 - 0.08, base = map([ax, h, -0.36]), elbow = map([ax - 0.06, h + 0.3, -0.36]), head = map([ax - 0.16, h + 0.4, -0.36]);
  const lg = c.createRadialGradient(head[0], head[1] + 0.12 * s, 0, head[0], head[1] + 0.12 * s, 0.55 * s);
  lg.addColorStop(0, col(PAL.glow, 0.15)); lg.addColorStop(1, col(PAL.glow, 0));
  c.fillStyle = lg; c.fillRect(head[0] - 0.6 * s, head[1] - 0.45 * s, 1.2 * s, 1.2 * s);
  // Chair: seat on SEAT, back behind it, one column and a five-star base.
  const S = REF.seat, seat = S.height, cx = (S.front + S.back) / 2;
  const [cF, cT, cS] = shade([62, 66, 68]);
  c.strokeStyle = col(PAL.metalDark); c.lineWidth = Math.max(1, s * 0.02);
  seg(c, map([cx, 0.08, 0]), map([cx, seat - 0.06, 0])); seg(c, map([cx - 0.28, 0.05, 0]), map([cx + 0.28, 0.05, 0]));
  c.fillStyle = col(PAL.metalDark);
  for (const dx of [-0.28, 0, 0.28]) { const q = map([cx + dx, 0.025, dx ? 0 : 0.2]); ellipse(c, q[0], q[1], 0.025 * s, 0.025 * s); c.fill(); }
  box(c, map, S.back, S.front + 0.04, seat - 0.06, seat, -0.24, 0.24, cF, cT, cS);
  c.strokeStyle = col(PAL.metalDark); c.lineWidth = Math.max(1, s * 0.016);
  seg(c, map([S.back + 0.02, seat - 0.03, 0]), map([S.back - 0.04, seat + 0.1, 0]));
  box(c, map, S.back - 0.07, S.back - 0.02, seat + 0.08, S.backrest - 0.1, -0.22, 0.22, cF, cT, cS);
  // Desk: far legs, top.
  leg(x0 + 0.03, zf + 0.02); leg(x1 - 0.07, zf + 0.02);
  box(c, map, x0, x1, h - th, h, zf, zn, F, T, Sd);
  // Laptop under the fingers, lid leaning back, a faint cool glow on its inside.
  const lx0 = D.keys - 0.14, lx1 = D.keys + 0.17, lz0 = -0.16, lz1 = 0.16;
  box(c, map, lx0, lx1, h, h + 0.016, lz0, lz1, col(PAL.metalDark), col(PAL.metal), col(PAL.metalDark));
  const gw = map([lx1 - 0.04, h + 0.13, 0]);
  const g = c.createRadialGradient(gw[0], gw[1], 0, gw[0], gw[1], 0.28 * s);
  g.addColorStop(0, 'rgba(214,222,226,0.09)'); g.addColorStop(1, 'rgba(214,222,226,0)');
  c.fillStyle = g; c.fillRect(gw[0] - 0.3 * s, gw[1] - 0.3 * s, 0.6 * s, 0.6 * s);
  c.fillStyle = col(PAL.metalDark);
  fillPoly(c, [map([lx1 - 0.01, h + 0.014, lz1]), map([lx1 + 0.05, h + 0.24, lz1]), map([lx1 + 0.068, h + 0.236, lz1]), map([lx1 + 0.012, h + 0.01, lz1])]);
  // Mug with a thread of steam, the lamp itself.
  const mx = x1 - 0.3;
  box(c, map, mx, mx + 0.07, h, h + 0.09, -0.12, -0.05, col(PAL.ceramicDark), col(PAL.ceramic), col(PAL.ceramicDark));
  c.strokeStyle = col([252, 250, 245], 0.08); c.lineWidth = Math.max(0.6, s * 0.006);
  const q = map([mx + 0.035, h + 0.11, -0.08]), ph = t * 0.7;
  c.beginPath(); c.moveTo(q[0], q[1]); c.bezierCurveTo(q[0] + Math.sin(ph) * 0.03 * s, q[1] - 0.06 * s, q[0] - Math.sin(ph) * 0.03 * s, q[1] - 0.1 * s, q[0] + Math.sin(ph + 1) * 0.02 * s, q[1] - 0.16 * s); c.stroke();
  c.strokeStyle = col(PAL.metalDark); c.lineWidth = Math.max(1, s * 0.012);
  c.beginPath(); c.moveTo(base[0], base[1]); c.lineTo(elbow[0], elbow[1]); c.lineTo(head[0], head[1]); c.stroke();
  c.fillStyle = col(PAL.metalDark); ellipse(c, head[0], head[1], 0.05 * s, 0.024 * s); c.fill();
  c.fillStyle = col(PAL.glow, 0.7); ellipse(c, head[0] + 0.01 * s, head[1] + 0.018 * s, 0.03 * s, 0.008 * s); c.fill();
}

/* ── Kitchen and bathroom counters ── */
function counter(c, map, s, x0, x1, h, doors) {
  const zf = -0.38, zn = 0.32;
  const [F, T, Sd] = shade(PAL.cabinet), plinth = col([30, 32, 32]);
  box(c, map, x0 + 0.04, x1, 0, 0.08, zf, zn - 0.04, plinth, plinth, plinth);
  box(c, map, x0, x1, 0.08, h - 0.04, zf, zn, F, T, Sd);
  box(c, map, x0 - 0.025, x1 + 0.02, h - 0.04, h, zf - 0.02, zn + 0.03, col(PAL.cabinetTop), col(mix(PAL.cabinetTop, [255, 255, 255], 0.1)), col(mix(PAL.cabinetTop, [0, 0, 0], 0.2)));
  c.strokeStyle = col(PAL.cabinetDark); c.lineWidth = Math.max(0.6, s * 0.005);
  for (let i = 1; i < doors; i++) { const x = x0 + ((x1 - x0) * i) / doors; seg(c, map([x, 0.1, zn]), map([x, h - 0.06, zn])); }
  c.strokeStyle = col(PAL.steel, 0.7); c.lineWidth = Math.max(0.8, s * 0.01);
  for (let i = 0; i < doors; i++) { const x = x0 + ((x1 - x0) * (i + 0.5)) / doors; seg(c, map([x - 0.05, h - 0.12, zn + 0.01]), map([x + 0.05, h - 0.12, zn + 0.01])); }
  return { zf, zn };
}
// Stove from PROPS.stove: the pot at its centre, the spoon hanging from handR into it, slow steam.
function stove(c, map, s, J, t) {
  const K = REF.stove, h = K.height, x0 = K.front, x1 = K.front + 0.6, px = K.pot, pr = K.potR, ph = K.potH, top = h + ph;
  const zn = 0.32, plinth = col([30, 32, 32]);
  const [F, T, Sd] = shade([66, 70, 70]);
  box(c, map, x0 + 0.04, x1, 0, 0.06, -0.38, zn - 0.04, plinth, plinth, plinth);
  box(c, map, x0, x1, 0.06, h - 0.03, -0.38, zn, F, T, Sd);
  box(c, map, x0 - 0.01, x1 + 0.01, h - 0.03, h, -0.39, zn + 0.01, col([40, 42, 43]), col([46, 48, 49]), col([34, 36, 37]));
  const dx0 = x0 + 0.06, dx1 = x1 - 0.06;
  c.fillStyle = col([42, 45, 46]); fillPoly(c, [map([dx0, 0.16, zn]), map([dx1, 0.16, zn]), map([dx1, 0.62, zn]), map([dx0, 0.62, zn])]);
  c.fillStyle = col([60, 58, 52]); fillPoly(c, [map([dx0 + 0.06, 0.24, zn]), map([dx1 - 0.06, 0.24, zn]), map([dx1 - 0.06, 0.52, zn]), map([dx0 + 0.06, 0.52, zn])]);
  c.strokeStyle = col(PAL.steel); c.lineWidth = Math.max(1, s * 0.012); seg(c, map([dx0 + 0.04, 0.68, zn + 0.02]), map([dx1 - 0.04, 0.68, zn + 0.02]));
  c.fillStyle = col(PAL.metalDark);
  for (let i = 0; i < 4; i++) { const q = map([dx0 + 0.05 + (i * (dx1 - dx0 - 0.1)) / 3, 0.8, zn]); ellipse(c, q[0], q[1], 0.018 * s, 0.018 * s); c.fill(); }
  const hand = J.handR || J.wristR;
  c.strokeStyle = col(PAL.woodTop); c.lineWidth = Math.max(1, s * 0.014);
  seg(c, map(hand), map([px + 0.01, h + 0.05, 0]));
  const [pF, , pS] = shade(PAL.metal);
  box(c, map, px - pr, px + pr, h, top, -pr, pr, pF, col([36, 38, 40]), pS);
  c.strokeStyle = col(PAL.steel); c.lineWidth = Math.max(0.8, s * 0.01);
  seg(c, map([px - pr - 0.012, top, pr]), map([px + pr + 0.012, top, pr]));
  seg(c, map([px + pr, top - 0.03, pr]), map([px + pr + 0.08, top - 0.02, pr]));
  seg(c, map([px - pr, top - 0.03, pr]), map([px - pr - 0.05, top - 0.03, pr]));
  c.lineWidth = Math.max(0.8, s * 0.012);
  for (let i = 0; i < 3; i++) {
    const u = mod(t * 0.3 + i / 3, 1), q = map([px - 0.06 + i * 0.06, top + 0.03 + u * 0.32, 0]), ww = Math.sin(t * 1.1 + i * 2) * 0.03 * s;
    c.strokeStyle = col([252, 250, 245], 0.11 * Math.sin(u * Math.PI));
    c.beginPath(); c.moveTo(q[0], q[1]); c.bezierCurveTo(q[0] + ww, q[1] - 0.05 * s, q[0] - ww, q[1] - 0.09 * s, q[0] + ww * 0.6, q[1] - 0.14 * s); c.stroke();
  }
}
// Kitchen sink from PROPS.sink: basin under the hands, tap, a plate in the left hand, a rack of clean plates.
function sink(c, map, s, J, t) {
  const K = REF.sink, h = K.height, x0 = K.front, x1 = K.front + 0.95, bx = K.basin;
  const { zf, zn } = counter(c, map, s, x0, x1, h, 3);
  c.fillStyle = col([34, 37, 38]);
  fillPoly(c, [map([bx - 0.2, h + 0.001, zf + 0.12]), map([bx + 0.22, h + 0.001, zf + 0.12]), map([bx + 0.22, h + 0.001, zn - 0.06]), map([bx - 0.2, h + 0.001, zn - 0.06])]);
  const tx = bx + 0.14, tz = zf + 0.07, tb = map([tx, h, tz]), tt = map([tx, h + 0.3, tz]), tn = map([tx - 0.15, h + 0.27, tz]);
  c.strokeStyle = col(PAL.steel); c.lineWidth = Math.max(1, s * 0.018);
  c.beginPath(); c.moveTo(tb[0], tb[1]); c.lineTo(tt[0], tt[1] + 0.04 * s); c.quadraticCurveTo(tt[0], tt[1], tt[0] - 0.05 * s, tt[1]); c.lineTo(tn[0], tn[1] + 0.01 * s); c.lineTo(tn[0], tn[1] + 0.05 * s); c.stroke();
  c.strokeStyle = 'rgba(206,214,216,0.32)'; c.lineWidth = Math.max(0.8, s * 0.008 * (1 + 0.15 * Math.sin(t * 9)));
  seg(c, map([tx - 0.15, h + 0.21, tz]), map([tx - 0.15, h + 0.01, tz]));
  const hold = J.handL || J.wristL, pc = map([hold[0] + 0.02, hold[1] + 0.02, hold[2] ?? 0]);
  c.save(); c.translate(pc[0], pc[1]); c.rotate(-1.05 + Math.sin(t * 1.3) * 0.04);
  c.fillStyle = col(PAL.ceramic); ellipse(c, 0, 0, 0.13 * s, 0.03 * s); c.fill();
  c.strokeStyle = col(PAL.ceramicDark); c.lineWidth = Math.max(0.6, s * 0.006); ellipse(c, 0, 0, 0.085 * s, 0.018 * s); c.stroke();
  c.restore();
  c.strokeStyle = 'rgba(220,228,230,0.22)'; c.lineWidth = Math.max(0.5, s * 0.004);
  for (let i = 0; i < 4; i++) { const u = mod(t * 0.4 + i * 0.27, 1), q = map([bx - 0.12 + i * 0.08, h + 0.02 + u * 0.12, 0.05]), rr = (0.008 + 0.005 * (i % 2)) * s; ellipse(c, q[0], q[1], rr, rr); c.stroke(); }
  const rx = x1 - 0.3;
  c.strokeStyle = col(PAL.metal); c.lineWidth = Math.max(0.7, s * 0.007);
  seg(c, map([rx, h + 0.02, -0.05]), map([rx + 0.24, h + 0.02, -0.05]));
  for (let i = 0; i < 3; i++) { const q = map([rx + 0.05 + i * 0.07, h + 0.12, -0.05]); c.save(); c.translate(q[0], q[1]); c.rotate(-0.15); c.fillStyle = col(i === 1 ? PAL.ceramicDark : PAL.ceramic); ellipse(c, 0, 0, 0.018 * s, 0.11 * s); c.fill(); c.restore(); }
}
// Bathroom vanity on PROPS.sink, a basin bowl, a mirror above it on the wall.
function vanity(c, map, s, J, t) {
  const K = REF.sink, h = K.height, x0 = K.front, x1 = K.front + 0.62, bx = K.basin, zm = -0.42;
  const o = map([0, 0, 0]), oz = map([0, 0, zm]), sh = (o[0] - oz[0]) / s; // keep the mirror over the basin on screen
  const mx0 = bx - 0.22 + sh, mx1 = bx + 0.26 + sh;
  c.fillStyle = col(PAL.frame); fillPoly(c, [map([mx0, 1.14, zm]), map([mx1, 1.14, zm]), map([mx1, 1.7, zm]), map([mx0, 1.7, zm])]);
  const mi = [map([mx0 + 0.03, 1.17, zm]), map([mx1 - 0.03, 1.17, zm]), map([mx1 - 0.03, 1.67, zm]), map([mx0 + 0.03, 1.67, zm])];
  const g = c.createLinearGradient(mi[3][0], mi[3][1], mi[1][0], mi[1][1]);
  g.addColorStop(0, col([66, 74, 76])); g.addColorStop(0.5, col([80, 88, 90])); g.addColorStop(1, col([60, 68, 70]));
  c.fillStyle = g; fillPoly(c, mi);
  c.strokeStyle = 'rgba(255,255,255,0.07)'; c.lineWidth = Math.max(1, s * 0.03);
  seg(c, map([mx0 + 0.1, 1.3, zm]), map([mx0 + 0.25, 1.58, zm]));
  c.lineWidth = Math.max(0.6, s * 0.012); seg(c, map([mx0 + 0.2, 1.27, zm]), map([mx0 + 0.3, 1.46, zm]));
  // A small light above the mirror.
  const lt = map([(mx0 + mx1) / 2, 1.77, zm]);
  const lg = c.createRadialGradient(lt[0], lt[1], 0, lt[0], lt[1], 0.45 * s);
  lg.addColorStop(0, col(PAL.glow, 0.14)); lg.addColorStop(1, col(PAL.glow, 0));
  c.fillStyle = lg; c.fillRect(lt[0] - 0.5 * s, lt[1] - 0.5 * s, s, s);
  c.fillStyle = col(PAL.glow, 0.6); c.fillRect(lt[0] - 0.12 * s, lt[1] - 0.012 * s, 0.24 * s, Math.max(1, 0.024 * s));
  const { zf } = counter(c, map, s, x0, x1, h - 0.06, 2);
  // Basin bowl standing on the counter.
  const b0 = map([bx - 0.17, h - 0.06, 0]), b1 = map([bx + 0.17, h - 0.06, 0]), rim = map([bx, h + 0.06, 0]);
  c.fillStyle = col(PAL.ceramic);
  c.beginPath(); c.moveTo(b0[0] - 0.02 * s, rim[1]); c.lineTo(b1[0] + 0.02 * s, rim[1]);
  c.quadraticCurveTo(b1[0], b1[1], (b0[0] + b1[0]) / 2, b1[1]); c.quadraticCurveTo(b0[0], b0[1], b0[0] - 0.02 * s, rim[1]); c.fill();
  c.fillStyle = col(PAL.ceramicDark); c.fillRect(b0[0] - 0.02 * s, rim[1] - Math.max(1, 0.01 * s), b1[0] - b0[0] + 0.04 * s, Math.max(1, 0.012 * s));
  const tx = bx + 0.2, tb = map([tx, h - 0.06, zf + 0.08]), tt = map([tx, h + 0.17, zf + 0.08]), tn = map([tx - 0.1, h + 0.15, zf + 0.08]);
  c.strokeStyle = col(PAL.steel); c.lineWidth = Math.max(1, s * 0.016);
  c.beginPath(); c.moveTo(tb[0], tb[1]); c.lineTo(tt[0], tt[1]); c.lineTo(tn[0], tn[1]); c.stroke();
  const cx = x1 - 0.12;
  box(c, map, cx, cx + 0.07, h - 0.06, h + 0.04, -0.2, -0.13, col([96, 104, 106]), col([110, 118, 120]), col([84, 92, 94]));
  c.strokeStyle = col(PAL.ceramic); c.lineWidth = Math.max(0.8, s * 0.01);
  seg(c, map([cx + 0.03, h + 0.02, -0.16]), map([cx + 0.06, h + 0.18, -0.16]));
}
// Toothbrush from handR to the mouth (head + 0.09 forward, 0.05 down, along the head's tilt).
function toothbrush(c, map, s, J) {
  const hd = J.head, nk = J.neck || J.chest, hand = J.handR || J.wristR;
  let ux = hd[0] - nk[0], uy = hd[1] - nk[1]; const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l;
  const mouth = [hd[0] + uy * 0.09 - ux * 0.05, hd[1] - ux * 0.09 - uy * 0.05, hd[2] ?? 0];
  const a = map(hand), b = map(mouth), dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
  c.strokeStyle = col([206, 212, 214]); c.lineWidth = Math.max(1, s * 0.014);
  seg(c, [a[0] - (dx / L) * 0.04 * s, a[1] - (dy / L) * 0.04 * s], b);
  c.fillStyle = col([236, 238, 236]); ellipse(c, b[0], b[1], Math.max(1, 0.014 * s), Math.max(1, 0.01 * s)); c.fill();
}

/* ── Lying down: the mat from PROPS.mat, rolled at the foot end, a thin cushion under the head. ── */
function mat(c, map, s, J) {
  const M = REF.mat, h = M.height, x0 = M.from, x1 = M.to, zf = -0.36, zn = 0.34;
  const sp = map([(x0 + x1) / 2, 0, 0]);
  c.fillStyle = 'rgba(0,0,0,0.28)'; ellipse(c, sp[0], sp[1] + 0.01 * s, (x1 - x0) * 0.55 * s, 0.05 * s); c.fill();
  if (h < 0.15) {
    const [F, T, Sd] = shade([72, 86, 82]);
    box(c, map, x0, x1, 0, Math.max(0.012, h), zf, zn, F, T, Sd);
    const rr = map([x1 + 0.05, 0.065, 0]);
    c.fillStyle = col([64, 78, 74]); ellipse(c, rr[0], rr[1], 0.065 * s, 0.065 * s); c.fill();
    c.strokeStyle = col([84, 98, 94]); c.lineWidth = Math.max(0.6, s * 0.006); ellipse(c, rr[0], rr[1], 0.032 * s, 0.032 * s); c.stroke();
  } else {
    const [F, T, Sd] = shade(PAL.wood), [mF, mT, mS] = shade([92, 100, 104]);
    box(c, map, x0, x1, 0.08, h - 0.15, zf, zn, F, T, Sd);
    box(c, map, x0, x1, h - 0.15, h, zf + 0.02, zn - 0.02, mF, mT, mS);
  }
  const hd = J.head, top = Math.max(0.012, h), pt = clamp(hd[1] - 0.085, top + 0.012, top + 0.1);
  const [pF, pT, pS] = shade([140, 144, 140]);
  box(c, map, hd[0] - 0.16, hd[0] + 0.12, top, pt, -0.22, 0.2, pF, pT, pS);
}
