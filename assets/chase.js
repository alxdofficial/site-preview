import { grade, category } from './palette.js';
// Motion-compensated drone detection, drawn.
// Left (or top): what the hunter's camera records while it banks, climbs and changes speed over fields,
// dirt, a road and trees. Inside the lens: each point's motion minus the camera's own motion; what is left
// is coloured by its direction. Beside it: the feature map those leftovers make, patch by patch, and a top
// view of both flight paths. The target is a small 3D FPV quad.
const TAU = Math.PI * 2;
const rnd = (i, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const rgba = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const DEPTH = 230, DT = .2;

/* ── Scenery: fields, dirt, a winding road, trees and a few roofs. Each point keeps its colour. ── */
const PAL = { grass: '#5f7c50', grass2: '#728d57', wheat: '#a09366', dirt: '#8b6f50', road: '#7d8182', dash: '#ddd9cf', leaf: '#41704a', leaf2: '#55804c', leaf3: '#2f5c3f', roof: '#a05c46', slate: '#6c7479' };
const road = (y) => 16 * Math.sin(y / DEPTH * TAU * 2) + 6 * Math.sin(y / DEPTH * TAU * 5 + 1);
const GROUND = [], COL = [];
// Outside the lens a streak mixes its own colour with the colour of its direction on screen: 12 hue steps per material.
const hsl2rgb = (h, s, l) => { const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return [0, 8, 4].map((n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))))); };
const TINT = new Map();
const arrows = Array.from({length:36},(_,i)=>rgba(category(hsl2rgb(i%18*20+10,i>=18?.56:.44,i>=18?.68:.58)),i>=18?.95:.6));
const tint = (col, bin) => { let row = TINT.get(col); if (!row) { const m = hex(col); row = Array.from({ length: 12 }, (_, j) => { const f = category(hsl2rgb(j * 30 + 15, .5, .6)); return `rgb(${m.map((v, i) => Math.round(v * .5 + f[i] * .5))})`; }); TINT.set(col, row); } return row[bin]; };
const add = (x, y, z, col) => { GROUND.push([x, y, z]); COL.push(col); };
for (let i = 0; i < 9400; i++) {
  const y = rnd(i, 2) ** 1.5 * DEPTH, x = (rnd(i, 1) - .5) * (110 + y * 1.6), off = x - road(y);
  if (Math.abs(off) < 3.2) { add(x, y, 0, Math.abs(off) < .35 && (y % 6) < 3 ? PAL.dash : PAL.road); continue; }
  const fx = Math.floor((x + 400) / 26), fy = Math.floor(y / 34), f = rnd(fx * 31 + fy, 5), dirt = Math.sin(x * .09 + y * .05) * Math.sin(x * .04 - y * .11) > .55;
  add(x, y, 0, dirt ? PAL.dirt : f < .45 ? PAL.grass : f < .78 ? PAL.grass2 : PAL.wheat);
}
for (let g = 0; g < 110; g++) {
  const cy = rnd(g, 6) * DEPTH; let cx = (rnd(g, 4) - .5) * (100 + cy * 1.3); if (Math.abs(cx - road(cy)) < 6) cx += 9;
  const top = 4 + rnd(g, 2) * 8, n = 34 + Math.floor(rnd(g, 3) * 30), leaf = [PAL.leaf, PAL.leaf2, PAL.leaf3][g % 3];
  for (let i = 0; i < n; i++) { const a = rnd(i, g + 9) * TAU, r = rnd(i, g + 19) ** .5 * 4; add(cx + Math.cos(a) * r, cy + Math.sin(a) * r, top * (.45 + .55 * rnd(i, g + 29)), leaf); }
}
for (let b = 0; b < 12; b++) {
  const cy = rnd(b, 43) * DEPTH, cx = road(cy) + (rnd(b, 41) < .5 ? -1 : 1) * (9 + rnd(b, 44) * 20), z = 4 + rnd(b, 47) * 4, sx = 4 + rnd(b, 45) * 5, sy = 3 + rnd(b, 49) * 4, col = b % 3 ? PAL.roof : PAL.slate;
  for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) add(cx + (i / 6 - .5) * sx, cy + (j / 4 - .5) * sy, z, col);
}

/* ── The hunter: distance flown, sideways drift, heading, bank, height and nose pitch ── */
const S = (t) => 10.5 * t - 3.5 / .21 * Math.cos(.21 * t) - 1.6 / .53 * Math.cos(.53 * t + 1);
const speed = (t) => 10.5 + 3.5 * Math.sin(.21 * t) + 1.6 * Math.sin(.53 * t + 1);
const hunter = (t) => ({
  s: S(t), x: 9 * Math.sin(.17 * t) + 4 * Math.sin(.41 * t + 2),
  yaw: .15 * Math.sin(.17 * t + .6) + .06 * Math.sin(.47 * t),
  roll: .13 * Math.sin(.17 * t + .2) + .045 * Math.sin(.9 * t + 1.3),
  H: 15 + 3 * Math.sin(.13 * t) + Math.sin(.6 * t), pitch: .045 * Math.sin(.31 * t) + .014 * Math.sin(1.1 * t),
});
/* The target, in the hunter's own frame: closes in, backs off and jinks. */
const target = (t) => {
  const D = 38 + 20 * Math.sin(.19 * t) + 5 * Math.sin(.61 * t + 2);
  const side = .13 * Math.sin(.37 * t) + .07 * Math.sin(.83 * t + 1) + .05 * Math.tanh(4 * Math.sin(.29 * t + .4));
  const drop = .085 + .045 * Math.sin(.43 * t + 1) + .02 * Math.sin(1.13 * t);
  return { D, X: D * side, drop };
};

/* ── Layout: the camera view large, the two read-outs beside it (or below it on tall pictures) ── */
// Three panels on one grid: the camera view, the feature map and the top view. Outer edges sit on the
// plate's edges, every gutter is the same, and panels that share a row or column share its edges.
export function layout(w, h) {
  const m = Math.max(14, Math.min(w, h) * .035), g = Math.round(Math.max(14, Math.min(w, h) * .03));
  if (w / h >= 1.25) { const vw = Math.round(w * .63); return { m, g, wide: true, view: { x: 0, y: 0, w: vw, h }, side: { x: vw + g, y: 0, w: w - vw - g, h } }; }
  // Tall: the view on top, two equal panels below. The view's height is chosen so the panels, which keep
  // the view's shape, end exactly on the plate's bottom edge.
  const half = (w - g) / 2, vh = Math.round((h - g) / (1 + half / w));
  return { m, g, wide: false, view: { x: 0, y: 0, w, h: vh }, side: { x: 0, y: vh + g, w, h: h - vh - g } };
}
export const viewRect = (w, h) => layout(w, h).view;

function lens(w, h) { const f = Math.max(w, h * 1.25) * .62; return { f, hor: h * Math.min(.24, Math.max(.07, .07 + (h / w - .55) * .32)), cx: w / 2, cy: h / 2 }; }
function proj(L, cam, x, y, z) {
  const c = Math.cos(cam.yaw), s = Math.sin(cam.yaw), X = x * c - y * s, Y = x * s + y * c; if (Y < 2) return null;
  const u = L.f * X / Y, v = L.f * (cam.H - z) / Y, px = L.cx + u, py = L.hor + L.f * cam.pitch + v - L.cy, cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
  return [L.cx + (px - L.cx) * cr - py * sr, L.cy + (px - L.cx) * sr + py * cr];
}
// Screen to the ground under it, for one camera: the motion the ground would have there.
function ground(L, cam, a) {
  const cr = Math.cos(-cam.roll), sr = Math.sin(-cam.roll), dx = a[0] - L.cx, dy = a[1] - L.cy, px = L.cx + dx * cr - dy * sr, py = L.cy + dx * sr + dy * cr;
  const v = py - L.hor - L.f * cam.pitch; if (v < 3) return null;
  const Y = L.f * cam.H / v, X = (px - L.cx) * Y / L.f, c = Math.cos(cam.yaw), s = Math.sin(cam.yaw);
  return [X * c + Y * s, -X * s + Y * c];
}
function targetAt(L, t) { const h = hunter(t), q = target(t); return proj(L, { ...h, yaw: 0 }, q.X, q.D, h.H - q.D * q.drop); }

// Where the target is in the picture. The idle lens follows it.
export const prey = (w, h, t) => { const V = layout(w, h).view, p = targetAt(lens(V.w, V.h), t) ?? [V.w / 2, V.h / 2]; return [V.x + p[0], V.y + p[1]]; };

/* Leftover motion is coloured by its direction, like an optical-flow wheel, kept soft. */
const hue = (rx, ry) => (Math.atan2(ry, rx) / TAU * 360 + 360) % 360;
const flow = (rx, ry, light, a) => `hsla(${hue(rx, ry).toFixed(0)},46%,${light.toFixed(0)}%,${a.toFixed(3)})`;

/* ── Feature map: a grid of patches over the camera view, smoothed over frames ── */
const F = { g: 0, cols: 0, rows: 0, v: null, x: null, y: null, hot: null, pts: new Float32Array(GROUND.length * 5) };
function grid(w, h) {
  const g = Math.max(10, Math.round(Math.min(w, h) / 26)), cols = Math.ceil(w / g), rows = Math.ceil(h / g);
  if (g !== F.g || cols !== F.cols || rows !== F.rows) { const n = cols * rows; Object.assign(F, { g, cols, rows, v: new Float32Array(n), x: new Float32Array(n), y: new Float32Array(n), hot: new Float32Array(n) }); }
  return F;
}

/* ── A 5-inch FPV quad: X frame, four motors and props, battery on top, camera pod at the front ── */
const MAT = { carbon: hex('#6a7176'), carbon2: hex('#80878c'), stack: hex('#4a5054'), battery: hex('#8fa6b4'), strap: hex('#c4664a'), motor: hex('#e2e5e6'), bell: hex('#a9b0b4'), cam: hex('#3a3f42') };
function box(F, cx, cy, cz, sx, sy, sz, rz, mat) {
  const c = Math.cos(rz), s = Math.sin(rz), P = [];
  for (const [i, j, k] of [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]) { const x = i * sx / 2, y = j * sy / 2; P.push([cx + x * c - y * s, cy + x * s + y * c, cz + k * sz / 2]); }
  for (const q of [[4, 5, 6, 7], [3, 2, 1, 0], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]]) F.push({ p: q.map((i) => P[i]), mat });
}
function prism(F, cx, cy, r, z0, z1, mat, top) {
  const n = 10, B = [], T = [];
  for (let i = 0; i < n; i++) { const a = i / n * TAU; B.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, z0]); T.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, z1]); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; F.push({ p: [B[i], B[j], T[j], T[i]], mat }); }
  F.push({ p: T.slice(), mat: top }); F.push({ p: B.slice().reverse(), mat });
}
const MODEL = (() => {
  const F = [], A = .346;
  box(F, 0, 0, 0, .085, 1.0, .028, Math.PI / 4, MAT.carbon); box(F, 0, 0, 0, .085, 1.0, .028, -Math.PI / 4, MAT.carbon);
  box(F, 0, 0, .022, .2, .34, .018, 0, MAT.carbon2); box(F, 0, -.01, .065, .15, .19, .07, 0, MAT.stack);
  box(F, 0, -.03, .145, .15, .33, .09, 0, MAT.battery); box(F, 0, -.03, .145, .158, .045, .095, 0, MAT.strap);
  box(F, 0, .19, .07, .1, .07, .09, 0, MAT.cam);
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) prism(F, sx * A, sy * A, .055, .014, .085, MAT.bell, MAT.motor);
  return F;
})();
const rot = (p, R) => [R[0] * p[0] + R[1] * p[1] + R[2] * p[2], R[3] * p[0] + R[4] * p[1] + R[5] * p[2], R[6] * p[0] + R[7] * p[1] + R[8] * p[2]];
function matrix(yaw, pitch, roll, tilt) {
  // Body: roll about y (forward), pitch about x (right), yaw about z (up); then the view looks down by `tilt`.
  const m = (a, b) => [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]));
  const cr = Math.cos(roll), sr = Math.sin(roll), cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
  const Ry = [cr, 0, sr, 0, 1, 0, -sr, 0, cr], Rx = [1, 0, 0, 0, cp, -sp, 0, sp, cp], Rz = [cy, -sy, 0, sy, cy, 0, 0, 0, 1], Rt = [1, 0, 0, 0, ct, -st, 0, st, ct];
  return m(Rt, m(Rz, m(Rx, Ry)));
}
const LIGHT = (() => { const l = [-.35, -.45, .82], n = Math.hypot(...l); return l.map((v) => v / n); })();
function drone(c, x, y, s, R, camRoll, t, alpha) {
  const cr = Math.cos(camRoll), sr = Math.sin(camRoll), scr = (p) => { const X = p[0] * s, Y = -p[2] * s; return [x + X * cr - Y * sr, y + X * sr + Y * cr]; };
  const faces = [];
  for (const f of MODEL) {
    const P = f.p.map((p) => rot(p, R)), u = P[1].map((v, i) => v - P[0][i]), v = P[2].map((q, i) => q - P[0][i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], nl = Math.hypot(...n) || 1;
    if (n[1] / nl > .02) continue; // faces turned away from the camera
    const lit = .5 + .5 * Math.max(0, -(n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) / nl);
    faces.push({ P, d: P.reduce((a, q) => a + q[1], 0) / P.length, col: f.mat.map((v) => Math.round(v * lit)) });
  }
  // Props: a spinning blur disc plus three faint blades, one set per motor.
  const A = .346, spin = t * 47;
  for (const [sx, sy, dir] of [[1, 1, 1], [-1, 1, -1], [1, -1, -1], [-1, -1, 1]]) {
    const ring = [], blades = [];
    for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; ring.push(rot([sx * A + Math.cos(a) * .2, sy * A + Math.sin(a) * .2, .1], R)); }
    for (let b = 0; b < 3; b++) { const a = dir * spin + b / 3 * TAU; blades.push([rot([sx * A, sy * A, .1], R), rot([sx * A + Math.cos(a) * .19, sy * A + Math.sin(a) * .19, .1], R)]); }
    faces.push({ P: ring, d: ring.reduce((a, q) => a + q[1], 0) / 20 - .02, prop: blades });
  }
  faces.sort((a, b) => b.d - a.d);
  c.save(); c.globalAlpha = alpha; c.lineJoin = 'round';
  for (const f of faces) {
    const pts = f.P.map(scr); c.beginPath(); pts.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath();
    if (f.prop) {
      c.fillStyle = 'rgba(225,232,232,.10)'; c.fill(); c.strokeStyle = 'rgba(225,232,232,.28)'; c.lineWidth = .8; c.stroke();
      c.strokeStyle = 'rgba(30,34,36,.55)'; c.lineWidth = Math.max(1, s * .02); for (const [a, b] of f.prop) { const p0 = scr(a), p1 = scr(b); c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke(); }
    } else { c.fillStyle = `rgb(${f.col})`; c.fill(); c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = .6; c.stroke(); }
  }
  c.restore();
}
// The target's attitude follows its flight: heading from its velocity, nose down with speed, bank into turns.
function attitude(t) {
  const e = .05, a = target(t - e), b = target(t + e), m = target(t), vx = (b.X - a.X) / (2 * e), vy = (b.D - a.D) / (2 * e) + speed(t);
  const ax = (b.X - 2 * m.X + a.X) / (e * e), yaw = Math.atan2(-vx, vy);
  return { yaw, pitch: -(.38 + .012 * Math.hypot(vx, vy)), roll: Math.max(-.7, Math.min(.7, ax * .09)), tilt: Math.atan(m.drop) + .12, v: Math.hypot(vx, vy) };
}

/* ── The painter ── */
export function chase(c, w, h, t, read, C, box, lensAt) {
  const Lay = layout(w, h), V = Lay.view, L = lens(V.w, V.h), now = hunter(t), was = hunter(t - DT), ds = now.s - was.s, dx = now.x - was.x, G = grid(V.w, V.h);
  const p = targetAt(L, t) ?? [V.w / 2, V.h / 2], q = targetAt(L, t - DT) ?? p, D = target(t).D, size = Math.max(34, V.w * .062) * Math.min(1.25, Math.max(.65, 40 / D));
  c.save(); c.translate(V.x, V.y); c.beginPath(); c.rect(0, 0, V.w, V.h); c.clip(); c.lineCap = 'round';
  let n = 0;
  if (read) for (let i = 0; i < G.v.length; i++) { G.v[i] *= .8; G.x[i] *= .8; G.y[i] *= .8; G.hot[i] *= .8; }
  for (let i = 0; i < GROUND.length; i++) {
    const [gx, gy, z] = GROUND[i], y = ((gy - now.s) % DEPTH + DEPTH) % DEPTH + 3, x = gx - now.x, a = proj(L, now, x, y, z);
    if (!a || a[0] < -40 || a[0] > V.w + 40 || a[1] > V.h + 60 || a[1] < -40) continue;
    const b = proj(L, was, x + dx, y + ds, z); if (!b) continue;
    const near = Math.min(1, 26 / y), fade = Math.min(1, (DEPTH + 3 - y) / 50);
    if (!read) { c.globalAlpha = (.3 + .6 * near) * fade; c.strokeStyle = tint(COL[i], Math.floor(((Math.atan2(a[1] - b[1], a[0] - b[0]) / TAU + 1) % 1) * 12) % 12); c.lineWidth = .9 + near * 1.4; c.beginPath(); c.moveTo(b[0], b[1]); c.lineTo(a[0], a[1]); c.stroke(); continue; }
    // What is left once the ground's own motion at this pixel is taken away.
    const g = z > 0 && ground(L, now, a), gp = g && proj(L, was, g[0] + dx, g[1] + ds, 0);
    const rx = gp ? b[0] - gp[0] : 0, ry = gp ? b[1] - gp[1] : 0, m = Math.hypot(rx, ry);
    F.pts[n * 5] = a[0]; F.pts[n * 5 + 1] = a[1]; F.pts[n * 5 + 2] = rx; F.pts[n * 5 + 3] = ry; F.pts[n * 5 + 4] = fade; n++;
    if (m > .7 && a[0] >= 0 && a[0] < V.w && a[1] >= 0 && a[1] < V.h) { const ci = Math.floor(a[1] / G.g) * G.cols + Math.floor(a[0] / G.g), k = .2 * Math.min(m, 12) * fade; G.v[ci] += k; G.x[ci] += rx * k; G.y[ci] += ry * k; }
  }
  c.globalAlpha = 1;
  if (read) {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const cx = Math.floor(p[0] / G.g) + i, cy = Math.floor(p[1] / G.g) + j; if (cx >= 0 && cy >= 0 && cx < G.cols && cy < G.rows) G.hot[cy * G.cols + cx] += (i || j ? .3 : 1) * .5; }
    // Every leftover becomes a speed arrow, its colour the direction, its length and number the speed.
    const ring = lensAt ? [lensAt[0] - V.x, lensAt[1] - V.y, lensAt[2] + 24] : [V.w / 2, V.h / 2, 1e5], dot = new Path2D(), P = [];
    for (let i = 0; i < 36; i++) P.push(new Path2D());
    if (!F.lab || F.lab.length !== G.v.length) F.lab = new Uint8Array(G.v.length); F.lab.fill(0);
    c.font = '500 11px "JetBrains Mono", monospace'; c.textBaseline = 'middle'; let labels = 0;
    for (let k = 0; k < n; k++) {
      const o = k * 5, ax = F.pts[o], ay = F.pts[o + 1], rx = F.pts[o + 2], ry = F.pts[o + 3], fade = F.pts[o + 4], m = Math.hypot(rx, ry);
      if ((ax - ring[0]) ** 2 + (ay - ring[1]) ** 2 > ring[2] * ring[2]) continue;
      if (m <= .7) { dot.rect(ax - .7, ay - .7, 1.4, 1.4); if (k % 31 === 0 && labels < 140 && ay > ring[1] - ring[2] * .55) { labels++; c.fillStyle = rgba(C.ink, .32 * fade); c.fillText((m / DT + rnd(k, Math.floor(t * 3)) * .6).toFixed(1), ax + 3, ay - 5); } continue; }
      const L2 = Math.min(46, 6 + m * 2.4), ux = -rx / m, uy = -ry / m, tx = ax + ux * L2, ty = ay + uy * L2, hd = Math.min(6, 2.5 + L2 * .12);
      const path = P[Math.floor(hue(rx, ry) / 20) % 18 + (m > 4 && fade > .6 ? 18 : 0)];
      path.moveTo(ax, ay); path.lineTo(tx, ty); path.moveTo(tx - ux * hd - uy * hd * .55, ty - uy * hd + ux * hd * .55); path.lineTo(tx, ty); path.lineTo(tx - ux * hd + uy * hd * .55, ty - uy * hd - ux * hd * .55);
      const ci = Math.floor(ay / G.g) * G.cols + Math.floor(ax / G.g);
      if (m > 1.6 && labels < 140 && ci >= 0 && ci < F.lab.length && !F.lab[ci]) { F.lab[ci] = 1; labels++; c.fillStyle = flow(rx, ry, 80, .9 * fade); c.fillText((m / DT).toFixed(1), tx + (ux >= 0 ? 4 : -30), ty + (uy >= 0 ? 6 : -6)); }
    }
    c.fillStyle = rgba(C.ink, .3); c.fill(dot); c.lineJoin = 'round';
    for (let i = 0; i < 36; i++) { const hi = i >= 18; c.strokeStyle = arrows[i]; c.lineWidth = hi ? 1.5 : 1.1; c.stroke(P[i]); }
    c.textBaseline = 'alphabetic';
  }
  // The target: its trail on screen, a motion ghost in the raw view, the quad itself, brackets in the lens.
  c.beginPath(); for (let k = 0; k <= 24; k++) { const r = targetAt(L, t - k * .08); if (r) k ? c.lineTo(r[0], r[1]) : c.moveTo(r[0], r[1]); }
  c.strokeStyle = read ? rgba(C.answer, .6) : rgba(C.ink, .2); c.lineWidth = read ? 1.4 : 1; c.stroke();
  const at = attitude(t), R = matrix(at.yaw, at.pitch, at.roll, at.tilt);
  if (!read) drone(c, q[0] * .55 + p[0] * .45, q[1] * .55 + p[1] * .45, size, R, now.roll, t, .22);
  drone(c, p[0], p[1], size, R, now.roll, t, 1);
  if (read) {
    const bw = size * .95, bh = size * .7, k = size * .28; c.strokeStyle = rgba(C.answer, 1); c.lineWidth = 2; c.lineCap = 'butt';
    for (const [ex, ey] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.beginPath(); c.moveTo(p[0] + ex * (bw - k), p[1] + ey * bh); c.lineTo(p[0] + ex * bw, p[1] + ey * bh); c.lineTo(p[0] + ex * bw, p[1] + ey * (bh - k)); c.stroke(); }
    c.lineCap = 'round';
    // The target's own numbers: range and closing speed.
    const tq = target(t), tw = target(t - .25), close = (tw.D - tq.D) / .25;
    c.font = '500 11px "JetBrains Mono", monospace'; c.fillStyle = rgba(C.answer, 1); c.fillText(tq.D.toFixed(1) + ' m', p[0] + bw + 7, p[1] - bh + 9); c.fillText((close >= 0 ? '+' : '') + close.toFixed(1) + ' m/s', p[0] + bw + 7, p[1] - bh + 23);
  }
  c.restore();
  side(c, Lay, t, C);
  return [V.x + p[0], V.y + p[1]];
}

/* ── The read-outs: feature map and top view, the same in both passes so the lens never hides them ── */
const tag = (c, text, x, y, C) => { c.font = '500 11px "JetBrains Mono", monospace'; c.fillStyle = rgba(C.ink, .62); c.textBaseline = 'alphabetic'; c.fillText(text, x, y); c.strokeStyle = rgba(C.ink, .16); c.lineWidth = 1; };
function side(c, Lay, t, C) {
  const S = Lay.side, V = Lay.view, gap = Lay.g;
  // Clear, not paint: an opaque box shows edges under the shimmer.
  if (Lay.wide) c.clearRect(V.w, 0, S.x + S.w - V.w + 2, S.h); else c.clearRect(0, V.h, S.w, S.y + S.h - V.h + 2);
  let fm, tv;
  if (Lay.wide) {
    // A column the width of the gutter away from the view, from its top edge to its bottom edge.
    const fh = Math.round(Math.min(S.w * V.h / V.w, (S.h - gap) * .5));
    fm = { x: S.x, y: S.y, w: S.w, h: fh };
    tv = { x: S.x, y: S.y + fh + gap, w: S.w, h: S.h - fh - gap };
  } else {
    // Two equal panels, same height, flush with the view's left and right edges.
    const half = (S.w - gap) / 2;
    fm = { x: S.x, y: S.y, w: half, h: S.h };
    tv = { x: S.x + half + gap, y: S.y, w: half, h: S.h };
  }
  featureMap(c, fm, C); topView(c, tv, t, C);
  frameRect(c, V, C);
}
// The same faint frame on every panel, drawn inside its edge so neighbours line up to the pixel.
function frameRect(c, R, C) { c.strokeStyle = rgba(C.ink, .14); c.lineWidth = 1; c.strokeRect(R.x + .5, R.y + .5, R.w - 1, R.h - 1); }
function featureMap(c, R, C) {
  if (!F.v) return;
  const cw = R.w / F.cols, ch = R.h / F.rows, pad = Math.max(.6, Math.min(cw, ch) * .12);
  for (let j = 0; j < F.rows; j++) for (let i = 0; i < F.cols; i++) {
    const k = j * F.cols + i, a = Math.min(1, F.v[k] / 2.6), b = Math.min(1, F.hot[k]), x = R.x + i * cw, y = R.y + j * ch;
    if (b > .08 && b >= a) { c.fillStyle = rgba(C.answer, .35 + .65 * b); c.fillRect(x + pad, y + pad, cw - 2 * pad, ch - 2 * pad); continue; }
    if (a < .04) { c.fillStyle = rgba(C.ink, .045); c.fillRect(x + pad, y + pad, cw - 2 * pad, ch - 2 * pad); continue; }
    // One patch, several feature channels: four sub-blocks around the patch's own direction colour.
    const hx = F.x[k], hy = F.y[k], hs = (cw - 2 * pad) / 2, vs = (ch - 2 * pad) / 2;
    for (let u = 0; u < 4; u++) { const jit = (rnd(k, u) - .5) * 50, ang = Math.atan2(hy, hx) + jit * Math.PI / 180; c.fillStyle = flow(Math.cos(ang), Math.sin(ang), 34 + 34 * a, .35 + .6 * a); c.fillRect(x + pad + (u % 2) * hs, y + pad + (u >> 1) * vs, hs - .5, vs - .5); }
  }
  frameRect(c, R, C);
}
function topView(c, R, t, C) {
  const now = hunter(t), sc = Math.min(R.w / 70, R.h / 110), map = (wx, wy) => [R.x + R.w / 2 + (wx - now.x) * sc, R.y + R.h * .74 - (wy - now.s) * sc];
  c.save(); c.beginPath(); c.rect(R.x, R.y, R.w, R.h); c.clip();
  // The road below them, for scale.
  c.strokeStyle = 'rgba(125,129,130,.35)'; c.lineWidth = Math.max(2, 6 * sc); c.beginPath();
  for (let k = -30; k <= 30; k++) { const wy = now.s + k * 4, yy = ((wy % DEPTH) + DEPTH) % DEPTH, [mx, my] = map(road(yy), wy); k > -30 ? c.lineTo(mx, my) : c.moveTo(mx, my); } c.stroke();
  const hunt = (tt) => { const u = hunter(tt); return [u.x, u.s]; };
  const prey = (tt) => { const u = hunter(tt), v = target(tt), cs = Math.cos(u.yaw), sn = Math.sin(u.yaw); return [u.x + v.X * cs + v.D * sn, u.s - v.X * sn + v.D * cs]; };
  // The hunter's path, coloured by its speed: cool when slow, warm when fast.
  for (let k = 0; k < 60; k++) {
    const a = map(...hunt(t - k * .25)), b = map(...hunt(t - (k + 1) * .25)), sp = (speed(t - k * .25) - 5.4) / 10.2;
    c.strokeStyle = `hsla(${(200 - 160 * sp).toFixed(0)},55%,62%,${(1 - k / 60).toFixed(2)})`; c.lineWidth = 2.2; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
  }
  c.beginPath(); for (let k = 0; k <= 60; k++) { const [mx, my] = map(...prey(t - k * .25)); k ? c.lineTo(mx, my) : c.moveTo(mx, my); } c.strokeStyle = rgba(C.answer, .85); c.lineWidth = 1.6; c.stroke();
  const [hx, hy] = map(...hunt(t)), [tx, ty] = map(...prey(t));
  c.setLineDash([3, 4]); c.strokeStyle = rgba(C.read, .6); c.lineWidth = 1; c.beginPath(); c.moveTo(hx, hy); c.lineTo(tx, ty); c.stroke(); c.setLineDash([]);
  const head = (pick) => { const a = map(...pick(t - .1)), b = map(...pick(t)); return Math.atan2(b[0] - a[0], -(b[1] - a[1])); };
  const qr = Math.max(4, Math.min(9, R.w * .024)); quad(c, hx, hy, qr, head(hunt), rgba(C.ink, .95)); quad(c, tx, ty, qr, head(prey), rgba(C.answer, 1));
  c.restore();
  frameRect(c, R, C);
}
// A tiny top-down quad: X arms and four props.
function quad(c, x, y, r, a, col) {
  c.save(); c.translate(x, y); c.rotate(a); c.strokeStyle = col; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-r, -r); c.lineTo(r, r); c.moveTo(r, -r); c.lineTo(-r, r); c.stroke();
  c.lineWidth = 1; for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { c.beginPath(); c.arc(sx * r, sy * r, r * .55, 0, TAU); c.stroke(); }
  c.fillStyle = col; c.fillRect(-r * .25, -r * .45, r * .5, r * .9); c.restore();
}
