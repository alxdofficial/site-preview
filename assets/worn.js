// HALO, drawn as an illustration (not data). Three short deployments with different devices and label sets.
// In each, a body moves, its sensors stream as coloured blocks, each window is encoded into a token that lands
// in an empty memory bank, looks back at its nearest neighbours, and Memory Bank Refinement passes flip
// wrong first guesses until the candidate bars settle on the right name. Weights never change.
import { rod, gate } from './gravity.js';
const TAU = Math.PI * 2;
const hash = (i, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const cl = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const ss = (a, b, x) => { const u = cl((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const lerp = (a, b, k) => a + (b - a) * k;
const mix = (p, q, k) => [Math.round(p[0] + (q[0] - p[0]) * k), Math.round(p[1] + (q[1] - p[1]) * k), Math.round(p[2] + (q[2] - p[2]) * k)];
const SANS = '"Helvetica Neue", Inter, Arial, sans-serif', MONO = '"JetBrains Mono", ui-monospace, monospace', SERIF = '"Playfair Display", Georgia, serif';

/* ── Colour strings are cached per colour array and alpha step, so frames do not churn strings ── */
const SC = new WeakMap();
function col(rgb, a) { const i = Math.round(cl(a) * 100); let r = SC.get(rgb); if (!r) { r = new Array(101); SC.set(rgb, r); } return r[i] ?? (r[i] = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${i / 100})`); }
const WHITE = [255, 255, 255], DIM = [169, 173, 176], GROUND = [30, 34, 36];
let back = GROUND; // what the picture stands on: darker in the home page's opening screen
const ramp = (stops, n = 32) => { const out = []; for (let i = 0; i < n; i++) { const u = i / (n - 1) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(u)); out.push(mix(stops[k], stops[k + 1], u - k)); } return out; };
// x / y / z in three muted hues (the device module may replace them so gizmos and blocks agree).
let AX = [[236, 112, 118], [126, 204, 128], [104, 152, 240]], AXL, AXD;
function axisTones() { AXL = AX.map((c) => mix(c, WHITE, .28)); AXD = AX.map((c) => mix(c, GROUND, .18)); }
axisTones();
// One hue per candidate name in the bank and the bars; the live answer is still orange.
const HUE = [[104, 170, 246], [212, 128, 226], [84, 212, 168], [240, 206, 96]].map((b) => ({ b, lit: mix(b, WHITE, .38), dim: mix(b, GROUND, .42) }));
const SPEED = ramp([[70, 96, 200], [96, 196, 214], [226, 240, 168]]);
const EMB = ramp([[44, 62, 128], [128, 106, 206], [110, 210, 206], [226, 246, 228]]);

/* ── Helper modules (figure, scenery, devices) load when present; simple fallbacks draw until then ── */
let FIG = null, SCN = null, DEV = null, gen = 0;
// A failing helper call is skipped for that frame (with one warning per message), and the fallback draws instead.
const WARNED = new Set();
const guard = (name, f) => { try { return f(); } catch (e) { const k = name + e.message; if (!WARNED.has(k) && WARNED.size < 20) { WARNED.add(k); console.warn(`halo/${name}:`, e.message); } } };
// Drawing calls into a helper run inside their own save/restore; if one throws halfway, the canvas state it left is unwound.
const draw = (name, c, f) => { c.save(); let ok = false; guard(name, () => { f(); ok = true; }); if (ok) c.restore(); else for (let i = 0; i < 6; i++) c.restore(); return ok; };
const helpers = [import('./halo/figure.js').then((m) => { FIG = m; gen++; }).catch(() => {}),
  import('./halo/scene.js').then((m) => { SCN = m; }).catch(() => {}),
  import('./halo/devices.js').then((m) => { DEV = m; if (m.AXIS) { AX = [m.AXIS.x, m.AXIS.y, m.AXIS.z]; axisTones(); } }).catch(() => {})];
export const ready = Promise.all(helpers);

/* ── The deployments ── */
const DEPS = [
  { ctx: 'Watch, right wrist · phone, right pocket', short: 'Watch · phone in pocket', acts: ['walking', 'climbing stairs', 'sitting', 'running'], wrong: [.7, .75, .45, .7], conf: [1, 3, 0, 0],
    devs: [{ kind: 'watch', at: 'wrist', name: 'Watch · right wrist', nm: 'Watch', hz: 50, ch: 6 }, { kind: 'phone', at: 'thigh', name: 'Phone · right pocket', nm: 'Phone', hz: 100, ch: 6 }], cen: [[.25, .3], [.7, .27], [.28, .74], [.74, .72]] },
  { ctx: 'Watch, right wrist · accelerometer only', short: 'Watch · accelerometer only', acts: ['stirring a pot', 'brushing teeth', 'typing', 'washing dishes'], wrong: [.75, .7, .6, .72], conf: [1, 3, 0, 1],
    devs: [{ kind: 'watch', at: 'wrist', name: 'Watch · right wrist', nm: 'Watch', hz: 20, ch: 3 }], cen: [[.3, .28], [.74, .34], [.24, .72], [.7, .74]] },
  { ctx: 'Sensor on the right ankle · phone, right pocket', short: 'Ankle sensor · phone in pocket', acts: ['cycling', 'jumping', 'lying down', 'standing'], wrong: [.7, .6, .5, .65], conf: [1, 3, 3, 1],
    devs: [{ kind: 'ankle', at: 'ankle', name: 'Sensor · right ankle', nm: 'Ankle', hz: 25, ch: 6 }, { kind: 'phone', at: 'thigh', name: 'Phone · right pocket', nm: 'Phone', hz: 50, ch: 6 }], cen: [[.27, .32], [.72, .26], [.3, .76], [.74, .68]] },
];
const DL = 20, SEG = [0, 4.6, 8.4, 12.2, 16, DL], ORDER = [0, 1, 2, 3, 0], XF = .8, NOW = 1;
const W0 = .7, STEP = .34, PASSES = [3.0, 6.6, 10.4, 14.2, 17.6], PT = [.6, .85, 1, 1, 1], SW = 1.15;
const LEAD = .8; // a window carries the activity the body is turning into, so the answer changes with the scene
const OFF = 9.2; // reduced motion passes t = 6: that still lands in the first deployment during a refinement pass
const where = (T) => { const g = Math.floor(T / DL); return [((g % 3) + 3) % 3, T - g * DL]; };
const segAt = (td) => { let s = 4; while (s > 0 && SEG[s] > td) s--; return s; };

/* ── Fallback figure: an articulated body in metres, used until halo/figure.js arrives ── */
const FB = (() => {
  const P = (x, y, z) => [x, y, z];
  function fk(q, side) {
    // q: lean, pelvis y, thigh, knee, arm, elbow for each side (z +0.1 near/right, -0.1 far/left)
    const [lean, py, tR, kR, tL, kL, aR, eR, aL, eL, head = 0] = q, J = {};
    const s = Math.sin, c = Math.cos, pv = [0, py];
    const ch = [pv[0] + s(lean) * .34, pv[1] + c(lean) * .34], nk = [pv[0] + s(lean) * .5, pv[1] + c(lean) * .5], hd = [nk[0] + s(lean + head) * .12, nk[1] + c(lean + head) * .12];
    J.pelvis = P(pv[0], pv[1], 0); J.chest = P(ch[0], ch[1], 0); J.neck = P(nk[0], nk[1], 0); J.head = P(hd[0], hd[1], 0);
    for (const [S, z, th, kn, ar, el] of [['R', .11, tR, kR, aR, eR], ['L', -.11, tL, kL, aL, eL]]) {
      const sh = [nk[0] - s(lean) * .05, nk[1] - c(lean) * .05], el2 = [sh[0] + s(ar) * .3, sh[1] - c(ar) * .3], wr = [el2[0] + s(ar + el) * .27, el2[1] - c(ar + el) * .27];
      const kx = s(th) * .44, ky = -c(th) * .44, kq = [pv[0] + kx, pv[1] + ky], an = [kq[0] + s(th - kn) * .43, kq[1] - c(th - kn) * .43];
      J['shoulder' + S] = P(sh[0], sh[1], z * 1.6); J['elbow' + S] = P(el2[0], el2[1], z * 1.8); J['wrist' + S] = P(wr[0], wr[1], z * 1.6); J['hand' + S] = P(wr[0] + s(ar + el) * .08, wr[1] - c(ar + el) * .08, z * 1.6);
      J['hip' + S] = P(pv[0], pv[1], z); J['knee' + S] = P(kq[0], kq[1], z); J['ankle' + S] = P(an[0], an[1], z); J['toe' + S] = P(an[0] + .17, an[1] - .06, z);
    }
    return J;
  }
  const lie = (J) => { for (const k in J) { const [x, y, z] = J[k]; J[k] = [-(y - .95) * 1 - .4, .14 + x * .2, z]; } return J; };
  function pose(a, t) {
    const p = TAU * t, s = Math.sin, c = Math.cos, mx = (u) => Math.max(0, u);
    let q, travel = 0;
    switch (a) {
      case 'walking': { const f = p * .95; q = [.05, .93 + .02 * c(2 * f), .36 * s(f), .1 + .6 * mx(c(f)) ** 1.5, -.36 * s(f), .1 + .6 * mx(-c(f)) ** 1.5, -.32 * s(f), .3, .32 * s(f), .3]; travel = 1.3; break; }
      case 'climbing stairs': { const f = p * .7, u = .5 + .5 * s(f); q = [.16, .9 + .03 * c(2 * f), .25 + .6 * u, .2 + .7 * u, .25 + .6 * (1 - u), .2 + .7 * (1 - u), -.2 * s(f), .4, .2 * s(f), .4]; travel = .5; break; }
      case 'running': { const f = p * 1.4; q = [.2, .9 + .04 * c(2 * f), .1 + .6 * s(f), .3 + 1.1 * mx(c(f)), .1 - .6 * s(f), .3 + 1.1 * mx(-c(f)), -.6 * s(f), 1.5, .6 * s(f), 1.5]; travel = 3; break; }
      case 'sitting': q = [-.05, .5, 1.5, 1.5, 1.45, 1.42, .15 + .05 * s(p * .2), .8, .1, .9, .05]; break;
      case 'typing': q = [.12, .5, 1.5, 1.45, 1.45, 1.4, .5 + .02 * s(p * 6), 1.0, .45, 1.05, .15]; break;
      case 'stirring a pot': q = [.1, .94, .03, .04, -.02, .04, .5 + .14 * s(p * .8), .9 + .3 * c(p * .8), .35, 1.0, .2]; break;
      case 'washing dishes': q = [.2, .94, .03, .04, -.02, .04, .7 + .12 * s(p * 1.3), .7, .6, .8, .25]; break;
      case 'brushing teeth': q = [.06, .94, .02, .03, -.02, .03, .75 + .04 * s(p * 4), 2.2 + .14 * s(p * 4), .12, .25]; break;
      case 'cycling': { const f = p * 1.2; q = [.6, .82, 1.1 + .45 * s(f), 1.2 + .6 * s(f + .6), 1.1 - .45 * s(f), 1.2 - .6 * s(f + .6), 1.25, .3, 1.2, .35, -.3]; travel = 5; break; }
      case 'jumping': { const u = (t * 1.05) % 1, h = u > .4 && u < .85 ? 4 * ((u - .4) / .45) * (1 - (u - .4) / .45) * .3 : 0, cr = .12 * Math.exp(-(((u - .2) / .12) ** 2)); q = [.05 + 2 * cr, .94 + h - cr * 1.4, .9 * cr * 6, 1.6 * cr * 6, .9 * cr * 6, 1.6 * cr * 6, .1 + 2.4 * ss(.3, .45, u) * (1 - ss(.75, .95, u)), .2, .1 + 2.4 * ss(.3, .45, u) * (1 - ss(.75, .95, u)), .2]; break; }
      case 'lying down': return { joints: lie(fk([0, .94, .25 + .02 * s(p * .2), .5, 0, .02, .2, 1.4, .05, .1], 0)), travel: 0, contact: { L: true, R: true } };
      default: q = [.02, .94, .02, .03, -.03, .03, .05 + .03 * s(p * .2), .15, -.04, .12, .08 * s(p * .1)];
    }
    return { joints: fk(q), travel, contact: { L: true, R: true } };
  }
  function blend(a, b, k) { const J = {}; for (const n in a) { const p = a[n], q = b[n] ?? p; J[n] = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]; } return J; }
  function drawFigure(c, J, map, C, o) {
    const s = o.scale, cap = (a, b, ra, rb) => { const [ax, ay] = map(J[a]), [bx, by] = map(J[b]); const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-6, an = Math.atan2(dy, dx), k = Math.asin(cl((ra - rb) * s / L, -1, 1)); c.moveTo(ax + Math.cos(an + Math.PI / 2 + k) * ra * s, ay + Math.sin(an + Math.PI / 2 + k) * ra * s); c.arc(ax, ay, ra * s, an + Math.PI / 2 + k, an + Math.PI * 1.5 - k); c.arc(bx, by, rb * s, an - Math.PI / 2 - k, an + Math.PI / 2 + k); c.closePath(); };
    const limbs = (S) => { cap('hip' + S, 'knee' + S, .075, .055); cap('knee' + S, 'ankle' + S, .052, .036); cap('ankle' + S, 'toe' + S, .034, .026); };
    const arm = (S) => { cap('shoulder' + S, 'elbow' + S, .045, .036); cap('elbow' + S, 'wrist' + S, .035, .027); cap('wrist' + S, 'hand' + S, .028, .02); };
    c.beginPath(); limbs('L'); arm('L'); c.fillStyle = col(mix(C.ink, C.ground, .78), 1); c.fill();
    c.beginPath(); cap('pelvis', 'chest', .1, .12); cap('chest', 'neck', .1, .05); limbs('R'); c.fillStyle = col(mix(C.ink, C.ground, .6), 1); c.fill();
    const [hx, hy] = map(J.head); c.beginPath(); c.ellipse(hx, hy, .1 * s, .115 * s, 0, 0, TAU); c.fill();
    c.beginPath(); arm('R'); c.fillStyle = col(mix(C.ink, C.ground, .5), 1); c.fill();
  }
  return { pose, blend, drawFigure };
})();
const fig = () => FIG ?? FB;

/* ── Where the body is at any moment: the current activity blended into the next ── */
const TRAVEL = new Map();
const speedOf = (a) => { let v = TRAVEL.get(a); if (v === undefined) { v = guard('figure', () => fig().pose(a, 0).travel) ?? 0; TRAVEL.set(a, v); } return v; };
function travelled(D, td) { const acts = DEPS[D].acts; let x = 0; if (td < 0) return speedOf(acts[0]) * td; for (let s = 0; s < 5; s++) x += speedOf(acts[ORDER[s]]) * cl(td - SEG[s], 0, SEG[s + 1] - SEG[s]); return x; }
// Returns { cur, nxt, k, D, td }: the activity now, the one coming, and how far the cross-fade has gone.
function phase(T) {
  const [D, td] = where(T), s = segAt(td), cur = DEPS[D].acts[ORDER[s]], k = ss(SEG[s + 1] - XF, SEG[s + 1], td);
  const nxt = s < 4 ? DEPS[D].acts[ORDER[s + 1]] : DEPS[(D + 1) % 3].acts[0];
  return { D, td, s, cur, nxt, k };
}
function bodyAt(T) { return (FIG && guard('figure', () => bodyWith(FIG, T))) || bodyWith(FB, T); }
function bodyWith(F, T) {
  const ph = phase(T), a = F.pose(ph.cur, T);
  if (ph.k <= 0) return a;
  const b = F.pose(ph.nxt, T);
  return { joints: F.blend(a.joints, b.joints, ph.k), travel: lerp(a.travel, b.travel, ph.k), contact: a.contact };
}

/* ── Sensors: each device's accelerometer and gyroscope, from the moving joints, at 48 Hz ── */
const R = 48, N = 1024, NCH = 15, TAG = new Int32Array(N).fill(-1 << 30), SIG = new Float32Array(N * NCH);
let tagGen = 0;
const V = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
function mount(J, at) {
  // A device's position and the direction of the body part it rides on.
  if (at === 'wrist') return [J.wristR, J.elbowR, J.wristR];
  if (at === 'thigh') return [V(J.hipR, J.kneeR, .4), J.hipR, J.kneeR];
  if (at === 'ankle') return [V(J.kneeR, J.ankleR, .8), J.kneeR, J.ankleR];
  const sh = J.shoulderR, b = [J.pelvis[0] - .14, Math.max(.09, J.pelvis[1] - .12), (J.pelvis[2] ?? 0) + .2];
  return [b, sh, b];
}
const MT = [[], [], []];
function sample(k) {
  if (gen !== tagGen) { TAG.fill(-1 << 30); tagGen = gen; }
  const s = k & (N - 1); if (TAG[s] === k) return s * NCH;
  const T = k / R, h = .03, D = where(T)[0], devs = DEPS[D].devs;
  const Js = [bodyAt(T - h).joints, bodyAt(T).joints, bodyAt(T + h).joints];
  for (let d = 0; d < 2; d++) {
    const o = s * NCH + d * 6;
    if (d >= devs.length) { for (let i = 0; i < 6; i++) SIG[o + i] = 0; continue; }
    for (let i = 0; i < 3; i++) MT[i] = mount(Js[i], devs[d].at);
    const p0 = MT[0][0], p1 = MT[1][0], p2 = MT[2][0];
    const acc = [(p2[0] - 2 * p1[0] + p0[0]) / (h * h), (p2[1] - 2 * p1[1] + p0[1]) / (h * h) + 9.81, (p2[2] - 2 * p1[2] + p0[2]) / (h * h)];
    const dir = (m) => { const a = m[1], b = m[2]; let x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2]; const L = Math.hypot(x, y, z) || 1; return [x / L, y / L, z / L]; };
    const u = dir(MT[1]), u0 = dir(MT[0]), u2 = dir(MT[2]);
    let v = [-u[1], u[0], 0]; const vl = Math.hypot(v[0], v[1]) || 1; v = [v[0] / vl, v[1] / vl, 0];
    const w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const du = [(u2[0] - u0[0]) / (2 * h), (u2[1] - u0[1]) / (2 * h), (u2[2] - u0[2]) / (2 * h)];
    const om = [u[1] * du[2] - u[2] * du[1], u[2] * du[0] - u[0] * du[2], u[0] * du[1] - u[1] * du[0]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], n = (m) => (hash(k, d * 13 + m) - .5) * .5 + (hash(k >> 2, d * 13 + m + 7) - .5) * .7;
    SIG[o] = Math.tanh((dot(acc, u) + n(1)) / 13); SIG[o + 1] = Math.tanh((dot(acc, v) + n(2)) / 13); SIG[o + 2] = Math.tanh((dot(acc, w) * 1.6 + n(3)) / 13);
    SIG[o + 3] = Math.tanh((dot(om, u) * 2 + n(4) * 1.4 + Math.sin(T * 2.3 + d) * .6 * Math.hypot(...du)) / 6); SIG[o + 4] = Math.tanh((dot(om, v) + n(5)) / 6); SIG[o + 5] = Math.tanh((dot(om, w) + n(6)) / 6);
    if (d === 0) { SIG[s * NCH + 12] = p1[0]; SIG[s * NCH + 13] = p1[1]; SIG[s * NCH + 14] = p1[2]; }
  }
  TAG[s] = k; return s * NCH;
}
// Patches of a quarter second: their mean and spread per channel become the blocks.
const PD = 12, PN = 256, PTAG = new Int32Array(PN).fill(-1 << 30), PM = new Float32Array(PN * 12), PS = new Float32Array(PN * 12);
let pGen = -1;
function patch(p, kNow, out) {
  if (pGen !== tagGen) { PTAG.fill(-1 << 30); pGen = tagGen; }
  const done = (p + 1) * PD - 1 <= kNow, slot = p & (PN - 1);
  if (done && PTAG[slot] === p) return slot * 12;
  const k0 = p * PD, k1 = Math.min(kNow, k0 + PD - 1), n = k1 - k0 + 1, base = done ? slot * 12 : -1;
  for (let ch = 0; ch < 12; ch++) {
    let m = 0, q = 0; for (let k = k0; k <= k1; k++) { const v = SIG[sample(k) + ch]; m += v; q += v * v; }
    m /= Math.max(1, n); const sd = Math.sqrt(Math.max(0, q / Math.max(1, n) - m * m));
    if (done) { PM[base + ch] = m; PS[base + ch] = sd; } else { out[ch] = m; out[12 + ch] = sd; }
  }
  if (done) { PTAG[slot] = p; return base; }
  return -1;
}
const LIVE = new Float32Array(24);

/* ── Each deployment's bank, worked out once: hundreds of windows streaming in, with first guesses and refinement times ── */
// Every mark is a window of the stream. One in six is drawn large: it carries a token, a look-back and the reading.
const BANKS = [], DT = STEP / 10;
function bankOf(D) {
  if (BANKS[D]) return BANKS[D];
  const dep = DEPS[D], M = [], W = [];
  for (let i = 0; ; i++) {
    const at = W0 + i * DT; if (at > DL - 1.4) break;
    const major = i % 10 === 0, a = ORDER[segAt(at + LEAD)], u = hash(i, D * 9 + 7), [cx, cy] = dep.cen[a];
    const r = Math.sqrt(-2 * Math.log(hash(i, D * 9 + 1) + 1e-6)), th = TAU * hash(i, D * 9 + 2);
    let ox = cx, oy = cy, sp = major ? .05 : u < .5 ? .036 : .1, amb = !major && u > .9, other = (a + 1 + Math.floor(hash(i, D * 9 + 8) * 3)) % 4;
    if (amb) { const k = .32 + .3 * hash(i, D * 9 + 9); ox = lerp(cx, dep.cen[other][0], k); oy = lerp(cy, dep.cen[other][1], k); sp = .04; }
    const x = cl(ox + Math.cos(th) * r * sp, .03, .97), y = cl(oy + Math.sin(th) * r * sp * .85, .05, .95);
    const wrong = hash(i, D * 9 + 3) < (amb ? .8 : dep.wrong[a]), guess = wrong ? (amb ? other : dep.conf[a]) : a;
    const m = { a, x, y, at, guess, amb, major, fix: Infinity, ramp: .45, sz: hash(i, D * 9 + 4), op: hash(i, D * 9 + 11), ln: -1, nb: null };
    if (major) {
      const zs = new Float32Array(4); let sum = 0;
      for (let j = 0; j < 4; j++) { zs[j] = Math.exp((.4 * hash(i, D * 9 + 10 + j) + (j === guess ? .55 : 0) + (j === a && wrong ? .28 : 0)) / .42); sum += zs[j]; }
      for (let j = 0; j < 4; j++) zs[j] /= sum;
      const rf = new Float32Array(4); for (let j = 0; j < 4; j++) rf[j] = j === a ? .74 : .26 / 3 * (.8 + .4 * hash(i, D * 9 + 20 + j));
      const emb = new Float32Array(8); for (let j = 0; j < 8; j++) emb[j] = cl(hash(a, D * 31 + j) * .8 + .1 + (hash(i, D * 9 + 30 + j) - .5) * .22);
      Object.assign(m, { zs, rf, emb }); W.push(m);
    }
    M.push(m);
  }
  for (let i = 0; i < M.length; i++) {
    const w = M[i], seen = [];
    for (let j = 0; j < i; j++) if (M[j].a === w.a && M[j].fix <= w.at + 1.2) seen.push(M[j].fix);
    seen.sort((p, q) => p - q);
    if (seen.length >= 16 && hash(i, D * 9 + 5) < (w.amb ? .45 : w.major ? 1 : .9)) { w.fix = Math.max(w.at + .1, seen[15]); w.ramp = .2; } // a fuller bank: read right on arrival, by looking back
    else for (let p = 0; p < PASSES.length; p++) if (PASSES[p] >= w.at + .15 && hash(i, D * 9 + 6) < PT[p] * (w.amb ? .7 : 1)) { w.fix = PASSES[p] + SW * w.x; break; }
    if (w.fix === Infinity && !w.amb) w.fix = w.at + .32;
    let best = .1, d = [];
    for (let j = 0; j < i; j++) { const e = Math.hypot(M[j].x - w.x, M[j].y - w.y); if (e < best) { best = e; w.ln = j; } if (w.major) d.push([e, j]); }
    if (w.major) { d.sort((p, q) => p[0] - q[0]); w.nb = d.slice(0, 5).map((e) => e[1]); }
  }
  return (BANKS[D] = { W, M });
}
const latest = (W, td) => { let i = -1; while (i + 1 < W.length && W[i + 1].at <= td) i++; return i; };
const P0 = new Float32Array(4), P1 = new Float32Array(4), PB = new Float32Array(4);
function dist(w, td, out) { const m = ss(w.fix, w.fix + w.ramp, td); for (let j = 0; j < 4; j++) out[j] = lerp(w.zs[j], w.rf[j], m); return m; }

/* ── Small drawing helpers ── */
function tag(c, text, x, y, size, a, rgb = WHITE) { c.font = `500 ${size}px ${MONO}`; c.letterSpacing = '.12em'; c.fillStyle = col(rgb, a); c.textBaseline = 'alphabetic'; c.fillText(text.toUpperCase(), x, y); c.letterSpacing = '0px'; }
function cube(c, x, y, r, h, a) {
  // A small isometric cube: lit top, base left, shaded right.
  const t = r * .55;
  c.fillStyle = col(h.lit, a); c.beginPath(); c.moveTo(x, y - t * 2); c.lineTo(x + r, y - t); c.lineTo(x, y); c.lineTo(x - r, y - t); c.closePath(); c.fill();
  c.fillStyle = col(h.b, a); c.beginPath(); c.moveTo(x - r, y - t); c.lineTo(x, y); c.lineTo(x, y + r); c.lineTo(x - r, y + r - t); c.closePath(); c.fill();
  c.fillStyle = col(h.dim, a); c.beginPath(); c.moveTo(x + r, y - t); c.lineTo(x, y); c.lineTo(x, y + r); c.lineTo(x + r, y + r - t); c.closePath(); c.fill();
}
const BLOB = new Map();
function blob(rgb) {
  // A soft round sprite per hue, made once.
  let s = BLOB.get(rgb); if (s) return s;
  s = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(64, 64) : Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  const g = s.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, col(rgb, 1)); gr.addColorStop(.45, col(rgb, .45)); gr.addColorStop(1, col(rgb, 0)); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  BLOB.set(rgb, s); return s;
}

/* ── Fallback devices: a phone, a watch, an ankle pod, a bag; each with an x/y/z gizmo ── */
function deviceFallback(c, kind, x, y, ang, size, C, o) {
  c.save(); c.translate(x, y); c.rotate(ang);
  const ink = C.ink, body = mix(C.ground, WHITE, .1);
  if (o.glow > 0) { c.globalAlpha = .55 * o.glow; c.drawImage(blob(C.read), -size * 1.1, -size * 1.1, size * 2.2, size * 2.2); c.globalAlpha = 1; }
  c.lineWidth = 1;
  if (kind === 'watch') {
    const s = size * .5; c.fillStyle = col(mix(C.ground, WHITE, .2), 1); c.fillRect(-s * 1.4, -s * .45, s * 2.8, s * .9);
    c.fillStyle = col(body, 1); c.strokeStyle = col(ink, .85); c.beginPath(); c.roundRect(-s * .62, -s * .62, s * 1.24, s * 1.24, s * .3); c.fill(); c.stroke();
    c.fillStyle = col(C.read, .55); c.beginPath(); c.roundRect(-s * .42, -s * .42, s * .84, s * .84, s * .18); c.fill();
    c.fillStyle = col(ink, .85); c.fillRect(s * .62, -s * .14, s * .16, s * .28);
  } else if (kind === 'phone' || kind === 'bag') {
    const L = size * .62, W = size * .32;
    if (kind === 'bag') { c.fillStyle = col(mix(C.ground, [150, 120, 90], .45), 1); c.beginPath(); c.roundRect(-L * .78, -W * 1.25, L * 1.56, W * 2.5, W * .5); c.fill(); }
    c.fillStyle = col(body, 1); c.strokeStyle = col(ink, .85); c.beginPath(); c.roundRect(-L / 2, -W / 2, L, W, W * .3); c.fill(); c.stroke();
    c.fillStyle = col(C.read, .5); c.beginPath(); c.roundRect(-L / 2 + 2, -W / 2 + 2, L - 4, W - 4, W * .2); c.fill();
    c.fillStyle = col(ink, .8); c.beginPath(); c.arc(L / 2 - W * .32, -W * .18, Math.max(1, W * .1), 0, TAU); c.fill();
  } else {
    const s = size * .45; c.fillStyle = col(mix(C.ground, WHITE, .2), 1); c.fillRect(-s * .35, -s * 1.3, s * .7, s * 2.6);
    c.fillStyle = col(body, 1); c.strokeStyle = col(ink, .85); c.beginPath(); c.roundRect(-s * .6, -s * .55, s * 1.2, s * 1.1, s * .3); c.fill(); c.stroke();
    c.fillStyle = col(C.read, .7); c.beginPath(); c.arc(0, 0, s * .2, 0, TAU); c.fill();
  }
  if (o.axes) {
    const g = size * .62; c.lineWidth = 1.4; c.lineCap = 'round';
    c.strokeStyle = col(AX[0], .95); c.beginPath(); c.moveTo(0, 0); c.lineTo(g, 0); c.stroke();
    c.strokeStyle = col(AX[1], .95); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -g); c.stroke();
    c.strokeStyle = col(AX[2], .95); c.beginPath(); c.arc(0, 0, size * .16, 0, TAU); c.stroke();
  }
  c.restore();
}
function device(c, kind, x, y, ang, size, C, o) { if (DEV && draw('devices', c, () => DEV.drawDevice(c, kind, x, y, ang, size, C, o))) return; deviceFallback(c, kind, x, y, ang, size, C, o); }

/* ── The scene: setting, props, the body, its devices, and the path of the main sensor ── */
let MAPX = 0, MAPY = 0, MAPS = 1;
const map = (p) => [MAPX + (p[0] - p[2] * .16) * MAPS, MAPY - (p[1] - p[2] * .1) * MAPS];
function scene(c, t, T, box, C, sz, fade) {
  const [x0, y0, bw, bh] = box, rect = { x: x0, y: y0, w: bw, h: bh }, ph = phase(T), D = ph.D;
  // Same projection as the scenery module: ground at 80 %, the body a little left of centre, seen slightly from the front.
  const gy = y0 + bh * .8, S = Math.min(bh * .4, bw * .52);
  MAPX = x0 + bw * .42; MAPY = gy; MAPS = S;
  const X1 = travelled(D, ph.td), X2 = ph.s < 4 ? X1 : travelled((D + 1) % 3, ph.td - DL);
  c.save(); c.beginPath(); c.rect(x0, y0, bw, bh); c.clip();
  // Setting behind the body, cross-fading with the activity.
  if (SCN) {
    c.globalAlpha = 1 - ph.k; draw('scene', c, () => SCN.drawBackdrop(c, rect, ph.cur, T, X1, C));
    if (ph.k > 0) { c.globalAlpha = ph.k; draw('scene', c, () => SCN.drawBackdrop(c, rect, ph.nxt, T, X2, C)); }
    c.globalAlpha = 1;
  } else {
    c.strokeStyle = col(C.ink, .16); c.lineWidth = 1; c.beginPath(); c.moveTo(x0, gy + .5); c.lineTo(x0 + bw, gy + .5); c.stroke();
    const off = (X1 * S) % 24; c.fillStyle = col(C.ink, .14); for (let x = x0 - off + 24; x < x0 + bw; x += 24) c.fillRect(x, gy + 5, 6, 1);
  }
  const B = bodyAt(T), J = B.joints;
  const props = (layer) => { if (!SCN) return; c.globalAlpha = 1 - ph.k; draw('scene', c, () => SCN.drawProps(c, rect, ph.cur, T, J, map, C, layer)); if (ph.k > 0) { c.globalAlpha = ph.k; draw('scene', c, () => SCN.drawProps(c, rect, ph.nxt, T, J, map, C, layer)); } c.globalAlpha = 1; };
  props('back');
  // The main sensor's recent path, drawn as velocity ticks coloured by speed.
  const k1 = Math.floor(T * R), dev0 = DEPS[D].devs[0];
  c.lineCap = 'round';
  for (let k = k1 - 64; k <= k1; k++) {
    const a = sample(k - 1), b = sample(k + 1), o = sample(k);
    const vx = (SIG[b + 12] - SIG[a + 12]) * R / 2, vy = (SIG[b + 13] - SIG[a + 13]) * R / 2, vz = (SIG[b + 14] - SIG[a + 14]) * R / 2, sp = Math.hypot(vx, vy, vz);
    const [px, py] = map([SIG[o + 12], SIG[o + 13], SIG[o + 14]]), age = (k1 - k) / 64, al = (1 - age) ** 1.2;
    const L = Math.min(.22, sp * .06) * S, n = Math.hypot(vx, vy) || 1, ux = vx / n, uy = -vy / n;
    c.strokeStyle = col(SPEED[Math.min(31, Math.floor(cl(sp / 4) * 31))], .85 * al * fade); c.lineWidth = 1.3;
    c.beginPath(); c.moveTo(px, py); c.lineTo(px + ux * L, py + uy * L);
    if (L > 5) { const hx = px + ux * L, hy = py + uy * L, hs = Math.min(4, L * .35); c.moveTo(hx - ux * hs - uy * hs * .6, hy - uy * hs + ux * hs * .6); c.lineTo(hx, hy); c.lineTo(hx - ux * hs + uy * hs * .6, hy - uy * hs - ux * hs * .6); }
    c.stroke();
  }
  if (!draw('figure', c, () => fig().drawFigure(c, J, map, C, { scale: S }))) FB.drawFigure(c, J, map, C, { scale: S });
  props('front');
  // The devices themselves, riding on the body and turning with it.
  const devs = DEPS[D].devs, glow = .5 + .5 * Math.sin(t * 5.2);
  for (let d = devs.length - 1; d >= 0; d--) {
    const [p, a, b] = mount(J, devs[d].at), [sx, sy] = map(p), [ax, ay] = map(a), [bx, by] = map(b);
    const th = Math.atan2(by - ay, bx - ax), kind = devs[d].kind, ang = kind === 'phone' ? th - Math.PI / 2 : kind === 'bag' ? .08 * Math.sin(t * 1.7) : th;
    const size = Math.max(16, S * (kind === 'phone' ? .24 : kind === 'bag' ? .3 : .2)); c.globalAlpha = fade; device(c, kind, sx, sy, ang, size, C, { axes: size >= 24, glow: glow * .7, pocket: devs[d].at === 'thigh', t }); c.globalAlpha = 1;
  }
  c.restore();
}

/* ── The sensor streams: one block per quarter second per channel, coloured by axis and value ── */
const SPAN = 6;
function strips(c, T, box, C, sz, fade, tok) {
  const [x0, y0, bw, bh] = box, [D, td] = where(T), dep = DEPS[D], devs = dep.devs, kNow = Math.floor(T * R), T0 = T - td + .15;
  const encW = Math.max(26, Math.min(56, bw * .1)), gx1 = x0 + bw - encW, gw = gx1 - x0, pw = gw / (SPAN / (PD / R));
  const tag2 = Math.max(11, sz - 1), headH = Math.round(tag2 * 1.75), gapD = Math.max(10, sz * 1.1), devH = (bh - gapD * (devs.length - 1)) / devs.length;
  const X = (time) => gx1 - (T - time) / SPAN * gw;
  const mouths = []; let fTop = Infinity, fBot = -Infinity;
  for (let d = 0; d < devs.length; d++) {
    const dv = devs[d], rows = CMP ? 3 : dv.ch, top = y0 + d * (devH + gapD), gTop = top + headH, rib = Math.max(3, Math.min(5, devH * .03)), gH = devH - headH - rib - 3, gG = rows > 3 ? Math.max(3, gH * .05) : 0, rh = (gH - gG - (rows - 1) * 1.5) / rows, gHu = gH;
    // Only the device's name; how dense its trace is shows its rate.
    tag(c, dv.nm, x0, top + Math.round(tag2 * .74), tag2, .58 * fade);
    const rowY = (r) => gTop + r * (rh + 1.5) + (r >= 3 ? gG : 0);
    // Blocks.
    const p1 = Math.floor(kNow / PD), p0 = Math.floor((T - SPAN) * R / PD);
    for (let p = p0; p <= p1; p++) {
      const ts = p * PD / R, old = ts + .25 < T0;
      const xa = Math.max(x0, X(ts)), xb = Math.min(gx1, X(ts + PD / R)) - 1.5; if (xb <= xa) continue;
      const base = patch(p, kNow, LIVE), age = cl((T - ts) / SPAN), al = fade * (1 - .45 * age * age) * (old ? 1 - .72 * ss(0, 1.4, td) : ss(T0, T0 + .3, ts + .25));
      for (let r = 0; r < rows; r++) {
        const ch = d * 6 + r, m = base >= 0 ? PM[base + ch] : LIVE[ch], sd = base >= 0 ? PS[base + ch] : LIVE[12 + ch], ax = r % 3;
        const v = cl(.08 + .62 * Math.abs(m) + 2 * sd, 0, .82);
        c.fillStyle = col(m >= 0 ? AXL[ax] : AXD[ax], v * al); c.fillRect(xa, rowY(r), xb - xa, rh);
      }
    }
    // Under the blocks, a ribbon in the colour of the name each window carries now; it changes when refinement does.
    const { W: WW } = bankOf(D), off = T - td;
    for (let p = p0; p <= p1; p++) {
      const ts = p * PD / R; if (ts + PD / R < T0) continue;
      const j = Math.round((ts - off - LEAD - W0) / STEP), w = WW[j]; if (!w || w.at > td) continue;
      const xa = Math.max(x0, X(ts)), xb = Math.min(gx1, X(ts + PD / R)) - 1.5; if (xb <= xa) continue;
      const set = td >= w.fix, h = HUE[set ? w.a : w.guess];
      c.fillStyle = col(set ? h.b : h.dim, (set ? .9 : .6) * fade); c.fillRect(xa, gTop + gHu + 3, xb - xa, rib);
    }
    // A faint raw trace at the device's own sample rate.
    const step = Math.max(1 / dv.hz, SPAN / (gw / 1.6));
    for (let r = 0; r < rows; r++) {
      const ch = d * 6 + r, my = rowY(r) + rh / 2, amp = Math.min(rh * .46, sz * 1.8); c.beginPath(); let first = true;
      for (let tq = Math.max(T - SPAN, T0); tq <= T; tq += step) { const kq = tq * R, kf = Math.floor(kq), v = lerp(SIG[sample(kf) + ch], SIG[sample(Math.min(kNow, kf + 1)) + ch], kq - kf), x = X(tq), y = my - v * amp; first ? c.moveTo(x, y) : c.lineTo(x, y); first = false; }
      c.strokeStyle = col(C.ink, .3 * fade); c.lineWidth = 1; c.stroke();
    }
    // The window being read now: the last two seconds.
    const wx = X(T - 2); c.strokeStyle = col(C.read, .85 * fade * ss(.9, 1.5, td)); c.lineWidth = 1.2; c.beginPath(); c.roundRect(wx - 2, gTop - 3, gx1 - wx + 1, gHu + 6, 3); c.stroke();
    // Each device's stream falls into the encoder on the right and out of memory on the left.
    gate(x0, gTop - 4, gw + 1, gHu + 8 + rib, gw * .3, .8, 1); mouths.push([gTop + (gHu + rib) / 2, (gHu + 8 + rib) / 2 / 3.4]);
    fTop = Math.min(fTop, gTop - 3); fBot = Math.max(fBot, gTop + gHu + 3);
  }
  // The encoder: every device's window funnels into one token.
  const tc = Math.max(5, Math.min(10, encW * .2)), tx = x0 + bw - tc - 1, tyc = (fTop + fBot) / 2, tH = tc * 8 + 7;
  const on = fade * ss(.9, 1.5, td); c.fillStyle = col(C.read, .06 * on); c.strokeStyle = col(C.read, .4 * on); c.lineWidth = 1;
// Light paths carry on from the mouth of each device's fall into the one token.
  c.beginPath(); for (const [cy, hh] of mouths) for (const sg of [-1, 1]) { const y0 = cy + sg * hh, y1 = tyc + sg * (tH / 2 + 3); c.moveTo(gx1 + 2, y0); c.quadraticCurveTo(lerp(gx1, tx, .55), lerp(y0, y1, .85), tx - 4, y1); } c.stroke();
  const W = bankOf(D).W, i = latest(W, td), nx = W[i + 1];
  if (nx) { const grow = ss(nx.at - STEP, nx.at, td); for (let j = 0; j < 8; j++) { c.fillStyle = col(EMB[Math.floor(nx.emb[j] * 31)], (.25 + .7 * grow) * fade); c.fillRect(tx, tyc - tH / 2 + j * (tc + 1), tc, tc * (j < 8 ? 1 : 0)); } }
  tok.x = tx + tc / 2; tok.y = tyc; tok.s = tc;
}

/* ── The memory bank: every window as a mark in feature space, coloured by the name it is given now ── */
const CNT = new Float32Array(4), SX = new Float32Array(4), SY = new Float32Array(4), SR = new Float32Array(4), TOPY = new Float32Array(4), BOTY = new Float32Array(4), LB = new Float32Array(12), SYY = new Float32Array(4);
function bank(c, T, box, C, sz, fade, tok, ghost = false) {
  const [x0, y0, bw, bh] = box, [D, td] = where(T), dep = DEPS[D], { W, M } = bankOf(D), last = latest(W, td), lastM = latest(M, td), tag2 = Math.max(11, sz - 1);
  const corner = bw < 320, lab = corner ? Math.round(sz * 1.6) : 0;
  const top = y0 + lab, H = bh - lab * 2, pad = Math.min(bw, H) * .04, X = (v) => x0 + pad + v * (bw - pad * 2), Y = (v) => top + pad + v * (H - pad * 2);
  const r = Math.max(2.6, Math.min(6.5, Math.min(bw, H) * .017));
  const labOf = (w) => (td >= w.fix ? w.a : w.guess);
  // Soft blotches where each name's windows gather.
  CNT.fill(0); SX.fill(0); SY.fill(0); SR.fill(0); TOPY.fill(1); BOTY.fill(0); SYY.fill(0);
  for (let i = 0; i <= lastM; i++) { const w = M[i]; if (w.amb) continue; const lab = labOf(w), q = td >= w.fix ? 1 : .4; CNT[lab] += q; SX[lab] += w.x * q; SY[lab] += w.y * q; SYY[lab] += w.y * w.y * q; if (td >= w.fix) SR[lab]++; }
  for (let a = 0; a < 4; a++) if (CNT[a] > 0) { const my = SY[a] / CNT[a], sd = Math.sqrt(Math.max(0, SYY[a] / CNT[a] - my * my)); TOPY[a] = my - 1.5 * sd; BOTY[a] = my + 1.5 * sd; }
  for (let a = 0; a < 4; a++) if (CNT[a] > 1) {
    const bx = X(SX[a] / CNT[a]), by = Y(SY[a] / CNT[a]), rad = Math.min(bw, H) * (.09 + .07 * ss(2, 40, CNT[a]));
    c.globalAlpha = .26 * fade * ss(1, 12, CNT[a]); c.drawImage(blob(HUE[a].b), bx - rad, by - rad, rad * 2, rad * 2); c.globalAlpha = 1;
  }
  // A refinement pass sweeps the bank.
  for (const P of PASSES) if (!ghost && td > P - .05 && td < P + SW + .45) {
    const u = cl((td - P) / SW), x = X(u), a = (1 - ss(P + SW, P + SW + .45, td)) * fade, gw2 = Math.min(bw * .14, x - x0);
    if (gw2 > 1) { const g = c.createLinearGradient(x - gw2, 0, x, 0); g.addColorStop(0, col(C.read, 0)); g.addColorStop(1, col(C.read, .09 * a)); c.fillStyle = g; c.fillRect(x - gw2, top, gw2, H); }
    c.fillStyle = col(C.read, .7 * a); c.fillRect(x, top, 1, H); rod(x, top, x, top + H, 1.1, Math.min(56, bw * .16), a * ss(0, .12, u));
  }
  // Faint links between each window and its nearest earlier neighbour, in the colour it carries.
  c.lineWidth = 1;
  for (let a = 0; a < 4; a++) {
    c.beginPath(); let any = false;
    for (let i = 0; i <= lastM; i++) { const w = M[i]; if (w.ln < 0 || td - w.at < .4 || labOf(w) !== a) continue; const v = M[w.ln]; c.moveTo(X(w.x), Y(w.y)); c.lineTo(X(v.x), Y(v.y)); any = true; }
    if (any) { c.strokeStyle = col(HUE[a].b, .16 * fade); c.stroke(); }
  }
  // Look-back lines: the newest large windows reach to the five most similar windows already in the bank.
  for (let i = ghost ? last + 1 : Math.max(0, last - 2); i <= last; i++) {
    const w = W[i], age = td - w.at - .35; if (age < 0 || age > .75) continue;
    const a = (age < .1 ? age / .1 : 1 - (age - .1) / .65) * fade, h = HUE[labOf(w)];
    c.strokeStyle = col(C.read, .8 * a); c.lineWidth = 1.2; c.beginPath();
    for (const j of w.nb) { c.moveTo(X(w.x), Y(w.y)); c.lineTo(X(M[j].x), Y(M[j].y)); } c.stroke();
    c.strokeStyle = col(h.lit, .85 * a); c.beginPath(); for (const j of w.nb) { const px = X(M[j].x), py = Y(M[j].y); c.moveTo(px + r + 2.5, py); c.arc(px, py, r + 2.5, 0, TAU); } c.stroke();
  }
  // The small windows: many, of varied size and weight; unsure ones stay faint.
  for (let i = 0; i <= lastM; i++) {
    const w = M[i], age = td - w.at; if (w.major || age < .15) continue;
    const set = td >= w.fix, k = set ? ss(w.fix, w.fix + .5, td) : 0, h = HUE[labOf(w)], s = r * (.45 + .85 * w.sz * w.sz), x = X(w.x), y = Y(w.y);
    c.fillStyle = col(set ? h.b : h.dim, ((set ? .45 + .4 * k : .38) * (.55 + .45 * w.op) * (w.amb ? .6 : 1)) * fade * ss(.15, .4, age)); c.fillRect(x - s / 2, y - s / 2, s, s);
    if (set && k < 1 && w.guess !== w.a && w.fix > w.at + .4 && w.sz > .45) { c.strokeStyle = col(h.lit, (1 - k) * .7 * fade); c.lineWidth = 1; c.beginPath(); c.arc(x, y, s + 8 * k, 0, TAU); c.stroke(); }
  }
  // The large windows, as cubes.
  for (let i = 0; i <= last; i++) {
    const w = W[i], age = td - w.at; if (age < .42) continue;
    const set = td >= w.fix, k = set ? ss(w.fix, w.fix + .5, td) : 0, h = HUE[labOf(w)], x = X(w.x), y = Y(w.y);
    cube(c, x, y, r, h, (set ? .55 + .45 * k : .45) * fade * ss(.42, .6, age));
    if (set && k < 1 && w.fix > w.at + .4 && w.guess !== w.a) { c.strokeStyle = col(h.lit, (1 - k) * .95 * fade); c.lineWidth = 1.3; c.beginPath(); c.arc(x, y, r + 2 + 13 * k, 0, TAU); c.stroke(); }
  }
  if (ghost) return;
  // The token in flight from the encoder to its place.
  for (let i = Math.max(0, last - 2); i <= last; i++) {
    const w = W[i], u = (td - w.at) / .42; if (u < 0 || u > 1) continue;
    const e = u * u * (3 - 2 * u), ex = X(w.x), ey = Y(w.y), mx = (tok.x + ex) / 2, my = Math.min(tok.y, ey) - Math.min(bw, H) * .12;
    const px = (1 - e) * (1 - e) * tok.x + 2 * (1 - e) * e * mx + e * e * ex, py = (1 - e) * (1 - e) * tok.y + 2 * (1 - e) * e * my + e * e * ey, n = Math.max(1, Math.round(8 * (1 - e))), s = lerp(tok.s, r * 1.4, e);
    for (let j = 0; j < n; j++) { c.fillStyle = col(EMB[Math.floor(w.emb[j] * 31)], .9 * fade); c.fillRect(px - s / 2, py - (n * (s + 1)) / 2 + j * (s + 1), s, s); }
  }
  // The newest large window lands with a ring.
  if (last >= 0) { const w = W[last], k = ss(.42, .8, td - w.at); if (k > 0) { c.strokeStyle = col(C.read, (1 - k * .5) * fade); c.lineWidth = 1.2; c.beginPath(); c.arc(X(w.x), Y(w.y), r + 3 + (1 - k) * 10, 0, TAU); c.stroke(); } }
  // Names settle over the windows that carry them.
  c.font = `500 ${Math.max(11, sz)}px ${SANS}`; c.textBaseline = 'alphabetic';
  let nl = 0;
  if (corner) {
    // A narrow bank names its clusters along its top and bottom edges, each on its own side; the activity
    // playing now is named first, and a name that does not fit beside another waits.
    const now = ORDER[segAt(td)], used = [0, 0, 0, 0];
    for (const a of [now, 0, 1, 2, 3]) {
      if (used[a] || CNT[a] <= 4) continue; used[a] = 1;
      const name = dep.acts[a], tw = c.measureText(name).width, right = dep.cen[a][0] >= .5, low = dep.cen[a][1] >= .5, row = low ? 1 : 0;
      const lx = right ? x0 + bw - tw : x0, ly = low ? y0 + bh - Math.round(sz * .24) : y0 + Math.round(Math.max(11, sz) * .74);
      let clash = false; for (let q = 0; q < nl; q++) if (LB[q * 3 + 1] === row && lx < LB[q * 3] + LB[q * 3 + 2] + 8 && LB[q * 3] < lx + tw + 8) clash = true;
      if (clash || tw > bw) continue;
      LB[nl * 3] = lx; LB[nl * 3 + 1] = row; LB[nl * 3 + 2] = tw; nl++;
      const al = fade * ss(4, 14, CNT[a]) * (.4 + .6 * ss(2, 14, SR[a]));
      c.fillStyle = col(HUE[a].lit, al); c.fillText(name, lx, ly);
    }
    return;
  }
  for (let a = 0; a < 4; a++) if (CNT[a] > 4) {
    const name = dep.acts[a], al = fade * ss(4, 14, CNT[a]) * (.4 + .6 * ss(2, 14, SR[a])), tw = c.measureText(name).width, lx = cl(X(SX[a] / CNT[a]) - tw / 2, x0, x0 + bw - tw);
    let ly = cl(Y(TOPY[a]) - r - 7, top + sz, top + H);
    // Names never overlap: a name that would collide goes under its cluster instead, or waits.
    const hit = (y) => { for (let q = 0; q < nl; q++) if (lx < LB[q * 3] + LB[q * 3 + 2] + 6 && LB[q * 3] < lx + tw + 6 && Math.abs(y - LB[q * 3 + 1]) < sz * 1.3) return true; return false; };
    if (hit(ly)) { ly = cl(Y(BOTY[a]) + r + sz + 4, top + sz, top + H); if (hit(ly)) continue; }
    LB[nl * 3] = lx; LB[nl * 3 + 1] = ly; LB[nl * 3 + 2] = tw; nl++;
    c.fillStyle = col(back, .6 * al); c.fillRect(lx - 3, ly - sz * .95, tw + 6, sz * 1.25);
    c.fillStyle = col(HUE[a].lit, al); c.fillText(name, lx, ly);
  }
}

/* ── The answer: the candidate names, their bars, and the big word that follows the top bar ── */
function reading(T) {
  const [D, td] = where(T), W = bankOf(D).W, i = latest(W, td - .3);
  if (i < 0) { PB.fill(.25); return { i, m: 0, top: -1, td, D }; }
  const m1 = dist(W[i], td, P1); let m = m1;
  if (i > 0) { const m0 = dist(W[i - 1], td, P0), q = ss(W[i].at, W[i].at + .2, td); for (let j = 0; j < 4; j++) PB[j] = lerp(P0[j], P1[j], q); m = lerp(m0, m1, q); } else PB.set(P1);
  let top = 0; for (let j = 1; j < 4; j++) if (PB[j] > PB[top]) top = j;
  return { i, m, top, td, D };
}
function bars(c, T, box, C, sz, fade, rd) {
  // Four candidate names and their bars. The first name's top sits on the box's top and the last bar's foot on its bottom.
  const [x0, y0, bw, bh] = box, dep = DEPS[rd.D], td = rd.td;
  c.font = `400 ${sz}px ${SANS}`; c.textBaseline = 'alphabetic';
  const names = Math.max(...dep.acts.map((n) => c.measureText(n).width)), cap = Math.round(sz * .74);
  const above = bh / 4 >= sz * 2.9 || names + 60 > bw, th = above ? Math.round(cl(bh / 4 * .3, 6, 24)) : Math.round(cl(bh / 4 * .4, 6, 12));
  const unit = above ? cap + 7 + th : Math.max(th, sz), gap = Math.max(0, (bh - 4 * unit) / 3);
  const nameW = above ? 0 : names + 20, bx = x0 + nameW, bwid = bw - nameW;
  for (let j = 0; j < 4; j++) {
    const u0 = y0 + j * (unit + gap), name = dep.acts[j], n = Math.floor(cl((td - .2 - j * .25) / .02, 0, name.length)), h = HUE[j];
    const by = above ? u0 + cap + 7 : u0 + (unit - th) / 2, ny = above ? u0 + cap : u0 + unit / 2 + sz * .36;
    c.fillStyle = col(h.b, .9 * fade); c.fillRect(x0, ny - cap, 3, cap);
    c.font = `400 ${sz}px ${SANS}`; c.fillStyle = col(C.ink, .82 * fade); c.fillText(name.slice(0, n), x0 + 10, ny);
    c.fillStyle = col(C.ink, .07 * fade); c.fillRect(bx, by + th / 2 - 1, bwid, 2);
    if (rd.i < 0) continue;
    const v = PB[j], len = bwid * cl(v / .8), win = j === rd.top, sure = win && rd.m > .5;
    c.fillStyle = sure ? col(C.answer, (.55 + .4 * rd.m) * fade) : col(h.b, (win ? .7 : .45) * fade);
    c.fillRect(bx, by, len, th);
  }
}
function head(c, t, T, box, C, sz, ws, fade, rd) {
  // Only the big word: the name on the top bar, dim and wavering until the reading settles, then orange.
  const [x0, y0, bw] = box, dep = DEPS[rd.D];
  if (rd.i < 0) return;
  const name = dep.acts[rd.top], sure = rd.m > .5;
  let fs = ws; c.font = `400 ${fs}px ${SERIF}`; const tw = c.measureText(name).width; if (tw > bw) { fs *= bw / tw; c.font = `400 ${fs}px ${SERIF}`; }
  const wob = sure ? 0 : .12 * Math.sin(t * 9.3) + .08 * Math.sin(t * 15.1);
  c.textBaseline = 'alphabetic'; c.fillStyle = sure ? col(C.answer, (.7 + .3 * rd.m) * fade) : col(DIM, (.5 + wob) * fade);
  c.fillText(name, x0 - fs * .03, y0 + fs * .76 + (sure ? 0 : wob * 3));
}

/* ── Layout per plate shape ── */
const TOK = { x: 0, y: 0, s: 6 };
let CMP = false; // small plates: fewer words, accelerometer rows only, no bars
export function worn(c, w, h, t, read, C) { back = C.ground;
  const T = t + OFF, [D, td] = where(T), fade = ss(0, .22, td) * (1 - ss(DL - .3, DL - .02, td));
  const a = w / h, sz = Math.round(cl(Math.min(w, h) * .026, 11, 13)), m = cl(Math.min(w, h) * .055, 14, 44), iw = w - m * 2, ih = h - m * 2;
  if (iw < 60 || ih < 60) return; // too small to draw anything legible
  CMP = h < 430 && w < 760;
  const ws = CMP ? cl(Math.min(w * .07, h * .1), 22, 32) : cl(Math.min(w * .036, h * .075), 24, 54), headH = Math.round(ws * 1.02);
  // One inset on all four sides, one gutter between every pair of panels, across and down. Panels in a row share
  // their top and bottom; panels in a column share their left and right. The big word's capitals and the stream
  // names sit on the top edge of their panels, and every column ends on the same bottom edge.
  let L;
  if (CMP && a >= 1.5) {
    // Small and wide: word over body | streams | bank.
    const g = cl(iw * .03, 10, 18), c1 = (iw - 2 * g) * .36, c2 = (iw - 2 * g) * .32, c3 = iw - 2 * g - c1 - c2, x2 = m + c1 + g, x3 = x2 + c2 + g;
    L = { head: [m, m, c1, headH], scene: [m, m + headH + g, c1, ih - headH - g], strips: [x2, m, c2, ih], bank: [x3, m, c3, ih] };
  } else if (CMP) {
    // Small and upright: word; body beside bank; streams.
    const g = cl(ih * .035, 8, 14), half = (iw - g) / 2, y1 = m + headH + g, rest = ih - headH - 2 * g, r2 = rest * .55;
    L = { head: [m, m, iw, headH], scene: [m, y1, half, r2], bank: [m + half + g, y1, half, r2], strips: [m, y1 + r2 + g, iw, rest - r2] };
  } else if (a >= 2.9) {
    // Body | word over bars | streams | bank.
    const g = cl(iw * .02, 12, 28), u = iw - 3 * g, c1 = u * .25, c2 = u * .18, c3 = u * .28, c4 = u - c1 - c2 - c3, x2 = m + c1 + g, x3 = x2 + c2 + g, x4 = x3 + c3 + g;
    L = { scene: [m, m, c1, ih], head: [x2, m, c2, headH], bars: [x2, m + headH + g, c2, ih - headH - g], strips: [x3, m, c3, ih], bank: [x4, m, c4, ih] };
  } else if (a >= 1.6) {
    // Word over body | streams | bank over bars.
    const g = cl(iw * .025, 14, 36), u = iw - 2 * g, c1 = u * .34, c2 = u * .32, c3 = u - c1 - c2, x2 = m + c1 + g, x3 = x2 + c2 + g, bb = Math.min(ih * .36, sz * 11.5), bk = ih - bb - g;
    L = { head: [m, m, c1, headH], scene: [m, m + headH + g, c1, ih - headH - g], strips: [x2, m, c2, ih], bank: [x3, m, c3, bk], bars: [x3, m + bk + g, c3, bb] };
  } else if (a >= .78) {
    // Two by two, in equal halves: word over body | bank, then streams | bars.
    const g = cl(iw * .035, 12, 32), half = (iw - g) / 2, r1 = (ih - g) * .6, x2 = m + half + g, y2 = m + r1 + g, r2 = ih - r1 - g;
    L = { head: [m, m, half, headH], scene: [m, m + headH + g, half, r1 - headH - g], bank: [x2, m, half, r1], strips: [m, y2, half, r2], bars: [x2, y2, half, r2] };
  } else {
    // One column: word; body beside bank; streams; bars.
    const g = cl(ih * .025, 10, 24), half = (iw - g) / 2, y1 = m + headH + g, rest = ih - headH - 3 * g, r2 = rest * .42, r3 = rest * .3, y3 = y1 + r2 + g, y4 = y3 + r3 + g;
    L = { head: [m, m, iw, headH], scene: [m, y1, half, r2], bank: [m + half + g, y1, half, r2], strips: [m, y3, iw, r3], bars: [m, y4, iw, rest - r2 - r3] };
  }
  const rd = reading(T);
  scene(c, t, T, L.scene, C, sz, fade);
  // Between deployments nothing blanks: the streams dim but stay, and the last bank fades out under the new one.
  strips(c, T, L.strips, C, sz, .3 + .7 * fade, TOK);
  if (td < 1.8) bank(c, T - td - .03, L.bank, C, sz, 1 - ss(.1, 1.8, td), TOK, true);
  bank(c, T, L.bank, C, sz, ss(0, .22, td), TOK);
  // The answer leaves as the body starts turning into the next deployment's first activity, so an old name never sits over a new scene.
  const fadeR = ss(0, .22, td) * (1 - ss(DL - XF, DL - XF * .45, td));
  if (L.bars) bars(c, T, L.bars, C, sz, fadeR, rd);
  head(c, t, T, L.head, C, sz, ws, fadeR, rd);
}
