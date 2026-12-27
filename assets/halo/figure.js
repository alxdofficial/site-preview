// HALO figure: one person doing twelve everyday activities, as joint positions over time, and a
// silhouette mask for the lamp. Pure functions; nothing is mutated between calls.
//
// COORDINATES  metres. y up, x forward (the figure faces +x, the direction of travel), z toward the
//   viewer (the left side is far, z < 0). Ground at y = 0. Body about 1.75 m tall. The pelvis stays
//   near x = 0: the body stays in place and the world moves past it.
//
// GROUND  For walking, running and cycling, scroll the ground (and anything on it) backward by
//   travel * t. A planted foot moves backward at exactly `travel` m/s, so it stays fixed on the ground.
//
// STAIRS CONVENTION (steady climb)  The body stays in place: the pelvis keeps a steady height of about
//   0.95 m. The staircase scrolls BACK AND DOWN: every tread moves with velocity
//   (-STAIRS.travel, -STAIRS.climb) m/s, where climb = travel * rise / going. Use stairs(t) to place the
//   steps: it returns { x, y }, the nosing (front, lower edge) and the surface height of a reference
//   tread; tread k (any integer) has its nosing at (x + k * going, y + k * rise) and runs forward to the
//   riser of tread k + 1. Each foot lands flat on a tread (heel just inside the nosing, toe short of
//   the next riser), one tread per step, two steps per STAIRS.period. At t = 0 the right foot lands on
//   the tread whose nosing is at STAIRS.nosing.
//
// BIKE  The scene draws the bike from BIKE (saddle, crank centre, crank length, bars, wheels) and
//   turns the cranks with crank(t): the angle of the RIGHT (near) pedal, in radians, measured like a
//   maths angle in the x-y plane (0 = forward, pi/2 = up); the left pedal is opposite (+ pi). Wheels
//   turn by travel * t / wheelR radians, clockwise on screen.
//
// PROPS  Reference positions for the chair (SEAT), desk, stove top, sink and mat (PROPS).
//   Hands: for 'stirring a pot' the spoon hangs from handR toward the pot; for 'brushing teeth' the brush
//   runs from handR to the mouth (about head + 0.09 forward, 0.05 down).

const TAU = Math.PI * 2, DEG = Math.PI / 180;
const fract = (x) => x - Math.floor(x);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;

export const ACTIVITIES = ['walking', 'climbing stairs', 'sitting', 'running', 'stirring a pot', 'brushing teeth', 'typing', 'washing dishes', 'cycling', 'jumping', 'lying down', 'standing'];

/* ── Body measurements (metres) ── */
const THIGH = 0.44, SHIN = 0.43, UPPER = 0.30, FORE = 0.26, HAND = 0.085;
const HIPW = 0.09, SHW = 0.172, SPINE = 0.50, SHO = 0.462, NECK = 0.17;
// Foot, relative to the ankle when the foot is flat: sole contact at heel and toe; drawing centres.
const HEELC = [-0.055, -0.085], TOEC = [0.16, -0.085], TOEJ = [0.155, -0.06], HEELJ = [-0.045, -0.05];
const TOE0 = Math.atan2(TOEJ[1], TOEJ[0]);

export const SEAT = { height: 0.45, front: 0.10, back: -0.32, backrest: 0.92 }; // chair: seat top y, seat x span, backrest top y
export const PROPS = {
  desk: { height: 0.72, front: 0.16, depth: 0.7, keys: 0.40 },      // desk top y, front edge x, keyboard centre x
  stove: { height: 0.90, front: 0.24, pot: 0.46, potH: 0.15, potR: 0.13 }, // stove top y, front edge x, pot centre x, pot height and radius
  sink: { height: 0.90, front: 0.20, basin: 0.40, depth: 0.20 },     // counter top y, front edge x, basin centre x, basin depth
  mat: { height: 0.015, from: -0.98, to: 1.02 },                   // mat top y and x span (head at -x)
};
export const BIKE = {
  saddle: [-0.07, 1.02], crank: [0.15, 0.30], crankLen: 0.17, bars: [0.60, 0.98],
  rearWheel: [-0.27, 0.35], frontWheel: [0.77, 0.35], wheelR: 0.35, cadence: 1.4, // crank rev/s
};
const STAIR_T = 1.3; // one gait cycle = two steps
export const STAIRS = { rise: 0.17, going: 0.28, period: STAIR_T, travel: 0.56 / STAIR_T, climb: 0.34 / STAIR_T, nosing: [0.10, 0.173] };
export function stairs(t) {
  const d = STAIRS.travel * t, n = Math.floor(d / STAIRS.going), r = d - n * STAIRS.going;
  return { x: STAIRS.nosing[0] - r, y: STAIRS.nosing[1] - r * STAIRS.rise / STAIRS.going };
}
export function crank(t) { return -TAU * BIKE.cadence * t; }

/* ── Small vector helpers ── */
function ik(a, b, l1, l2, pole) {
  // Two-bone IK from a to b; the bend points toward pole. Returns the middle joint; the end stays at b.
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], d = Math.hypot(dx, dy, dz) || 1e-6;
  const ux = dx / d, uy = dy / d, uz = dz / d, dc = clamp(d, Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4);
  const ca = (l1 * l1 + dc * dc - l2 * l2) / (2 * l1 * dc), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
  const pd = pole[0] * ux + pole[1] * uy + pole[2] * uz;
  let px = pole[0] - pd * ux, py = pole[1] - pd * uy, pz = pole[2] - pd * uz; const pl = Math.hypot(px, py, pz) || 1;
  px /= pl; py /= pl; pz /= pl;
  return [a[0] + (ux * ca + px * sa) * l1, a[1] + (uy * ca + py * sa) * l1, a[2] + (uz * ca + pz * sa) * l1];
}
const rot = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c]; };
const add3 = (p, v, k = 1) => [p[0] + v[0] * k, p[1] + v[1] * k, p[2] + v[2] * k];

// Cubic Hermite through keys [[t, v, slope?], ...]; a missing slope is Catmull-Rom from its neighbours.
function track(keys, t) {
  const n = keys.length;
  if (t <= keys[0][0]) return keys[0][1];
  if (t >= keys[n - 1][0]) return keys[n - 1][1];
  let i = 0; while (t > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], h = b[0] - a[0], u = (t - a[0]) / h;
  const sl = (j) => (keys[j].length > 2 ? keys[j][2] : j === 0 || j === n - 1 ? 0 : (keys[j + 1][1] - keys[j - 1][1]) / (keys[j + 1][0] - keys[j - 1][0]));
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * h * sl(i) + (-2 * u3 + 3 * u2) * b[1] + (u3 - u2) * h * sl(i + 1);
}
// Periodic smooth noise from a few harmonics of a base period (loops exactly).
const wob = (t, P, seed) => Math.sin(TAU * t / P + seed) * 0.6 + Math.sin(TAU * 2 * t / P + seed * 2.3) * 0.3 + Math.sin(TAU * 3 * t / P + seed * 3.7) * 0.1;

/* ── Foot on the ground ── */
// Ankle position for a foot whose flat-ankle ground point is (gx, gy), pitched by phi (toe up > 0):
// it rolls on the heel while toe-up, on the toe while toe-down, so the pivot never slides.
function footAnkle(gx, gy, phi) {
  if (phi >= 0) { const r = rot([-HEELC[0], -HEELC[1]], phi); return [gx + HEELC[0] + r[0], gy + r[1]]; }
  const r = rot([-TOEC[0], -TOEC[1]], phi); return [gx + TOEC[0] + r[0], gy + r[1]];
}
const toeOf = (ank, phi, side) => { const r = rot(TOEJ, phi); return [ank[0] + r[0], ank[1] + r[1], ank[2] + side * 0.012]; };

/* ── Upper body from a pelvis frame ── */
// o: px, py, pz, yaw (right hip forward > 0), roll (right hip up > 0), lean (torso forward from
// vertical; -pi/2 lies back along -x), side (torso bend toward +z), syaw (right shoulder forward > 0),
// headA (head direction from vertical, absolute), headZ, breath (0..1), shrug.
function body(o) {
  const P = [o.px || 0, o.py, o.pz || 0];
  const yaw = o.yaw || 0, roll = o.roll || 0, lean = o.lean || 0, br = o.breath || 0;
  const hy = Math.sin(yaw) * HIPW, hz = Math.cos(yaw) * HIPW, hr = Math.sin(roll) * HIPW;
  const s = [Math.sin(lean), Math.cos(lean), o.side || 0], f = [Math.cos(lean), -Math.sin(lean), 0];
  const chest = [P[0] + s[0] * 0.30 + f[0] * (0.012 + 0.008 * br), P[1] + s[1] * 0.30 + f[1] * (0.012 + 0.008 * br), P[2] + s[2] * 0.30];
  const neck = add3(P, s, SPINE);
  const mid = [P[0] + s[0] * SHO - f[0] * 0.012, P[1] + s[1] * SHO - f[1] * 0.012 + 0.006 * br + (o.shrug || 0), P[2] + s[2] * SHO];
  const sy = o.syaw || 0, sx = Math.sin(sy) * SHW, sz = Math.cos(sy) * SHW;
  const ha = o.headA !== undefined ? o.headA : lean * 0.3 + 0.12;
  const head = [neck[0] + Math.sin(ha) * NECK, neck[1] + Math.cos(ha) * NECK, neck[2] + (o.headZ || 0)];
  return {
    pelvis: P, chest, neck, head,
    hipR: [P[0] + hy, P[1] + hr, P[2] + hz], hipL: [P[0] - hy, P[1] - hr, P[2] - hz],
    shoulderR: [mid[0] + sx, mid[1], mid[2] + sz], shoulderL: [mid[0] - sx, mid[1], mid[2] - sz],
  };
}
// Arm by angles: a = flexion from straight down (forward > 0), g = abduction (outward), e = elbow flex, w = wrist flex.
function armFK(S, side, a, g, e, w = 0.1) {
  const cg = Math.cos(g), sg = Math.sin(g) * side;
  const d1 = [Math.sin(a) * cg, -Math.cos(a) * cg, sg], d2 = [Math.sin(a + e) * cg, -Math.cos(a + e) * cg, sg], d3 = [Math.sin(a + e + w) * cg, -Math.cos(a + e + w) * cg, sg];
  const el = add3(S, d1, UPPER), wr = add3(el, d2, FORE);
  return [el, wr, add3(wr, d3, HAND)];
}
// Arm by target: wrist at W, elbow bending toward pole, hand along dir.
function armIK(S, W, pole, dir) {
  const el = ik(S, W, UPPER, FORE, pole), l = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  return [el, W, add3(W, dir, HAND / l)];
}
function legIK(H, A, pole = [1, 0, 0]) { return ik(H, A, THIGH, SHIN, pole); }

function joints(b, armL, armR, kneeL, kneeR, ankleL, ankleR, toeL, toeR) {
  return {
    head: b.head, neck: b.neck, chest: b.chest, pelvis: b.pelvis,
    shoulderL: b.shoulderL, shoulderR: b.shoulderR, elbowL: armL[0], elbowR: armR[0], wristL: armL[1], wristR: armR[1], handL: armL[2], handR: armR[2],
    hipL: b.hipL, hipR: b.hipR, kneeL, kneeR, ankleL, ankleR, toeL, toeR,
  };
}

/* ── Gait engine (walk, run, stairs) ── */
// Each leg: stance from phase 0 (foot strike) to duty, swing to 1. In stance the foot's ground point
// moves back (and down, on stairs) at the ground's speed, exactly; the foot rolls heel-flat-toe.
// In swing a Hermite spline runs through key ankle poses, matching the stance velocity at both ends.
function mkGait(c) {
  const G = Object.assign({}, c);
  G.D = c.v * c.T * c.duty; G.Dy = (c.vy || 0) * c.T * c.duty;
  G.stance = (s) => {
    const phi = s < G.sS ? G.phiS * (1 - smooth(s / G.sS)) : s > G.sT ? G.phiE * Math.pow((s - G.sT) / (1 - G.sT), G.phiPow) : 0;
    const a = footAnkle(G.g0 - G.D * s, G.gy - G.Dy * s, phi);
    return [a[0], a[1], phi];
  };
  const e = 1e-4, k = (1 - G.duty) / G.duty / e;
  const p0 = G.stance(1), pm = G.stance(1 - e), p1 = G.stance(0), pe = G.stance(e);
  const K = [{ u: 0, p: p0, m: p0.map((v, i) => (v - pm[i]) * k) }];
  for (const s of c.swing) K.push({ u: s[0], p: [s[1], s[2], s[3] * DEG] });
  K.push({ u: 1, p: p1, m: pe.map((v, i) => (v - p1[i]) * k) });
  for (let i = 1; i < K.length - 1; i++) K[i].m = K[i].p.map((v, j) => (K[i + 1].p[j] - K[i - 1].p[j]) / (K[i + 1].u - K[i - 1].u));
  G.knots = K;
  return G;
}
function gaitLeg(G, ph) {
  if (ph < G.duty) return { a: G.stance(ph / G.duty), on: true };
  const u = (ph - G.duty) / (1 - G.duty), K = G.knots;
  let i = 0; while (u > K[i + 1].u) i++;
  const A = K[i], B = K[i + 1], h = B.u - A.u, x = (u - A.u) / h, x2 = x * x, x3 = x2 * x;
  const h00 = 2 * x3 - 3 * x2 + 1, h10 = x3 - 2 * x2 + x, h01 = -2 * x3 + 3 * x2, h11 = x3 - x2;
  return { a: [0, 1, 2].map((j) => h00 * A.p[j] + h10 * h * A.m[j] + h01 * B.p[j] + h11 * h * B.m[j]), on: false };
}
function gaitPose(G, t) {
  const p = fract(t / G.T), R = gaitLeg(G, p), L = gaitLeg(G, fract(p + 0.5)), o = G.body(p);
  // Arms trail the trunk. Elbow flexion and wrist extension peak after the shoulder.
  const running=G===RUN, stair=G===CLIMB, wave=TAU*p;
  const swing=Math.cos(wave-.28), trail=Math.cos(wave-.69);
  const range=running?36:stair?15:21;
  const centre=running?-19:stair?-4:-5;
  o.aR=DEG*(centre-range*swing);o.aL=DEG*(centre+range*swing);
  const bend=running?82:stair?29:23, amplitude=running?9:stair?8:12;
  o.eR=DEG*(bend-amplitude*trail);o.eL=DEG*(bend+amplitude*trail);
  o.w=-.09;
  o.headA+=.014*Math.sin(wave*2-.55);
  o.shrug=.006*Math.sin(wave*2-.76);
  const b = body(o);
  const aR = [R.a[0], R.a[1], G.footZ], aL = [L.a[0], L.a[1], -G.footZ];
  const kR = legIK(b.hipR, aR), kL = legIK(b.hipL, aL);
  const armL = armFK(b.shoulderL, -1, o.aL, o.g || 0.1, o.eL, o.w), armR = armFK(b.shoulderR, 1, o.aR, o.g || 0.1, o.eR, o.w);
  return { joints: joints(b, armL, armR, kL, kR, aL, aR, toeOf(aL, L.a[2], -1), toeOf(aR, R.a[2], 1)), travel: G.v, contact: { L: L.on, R: R.on } };
}

const WALK = mkGait({
  T: 1.05, duty: 0.6, v: 1.4, g0: 0.30, gy: 0, footZ: 0.085,
  phiS: 17 * DEG, sS: 0.16, sT: 0.5, phiE: -48 * DEG, phiPow: 2.2,
  swing: [[0.25, -0.30, 0.235, -32], [0.52, -0.02, 0.150, -6], [0.80, 0.27, 0.125, 10]],
  body: (p) => {
    const c1 = Math.cos(TAU * p);
    return {
      py: 0.902 + 0.019 * Math.cos(TAU * 2 * (p - 0.31)), pz: 0.016 * Math.sin(TAU * p),
      yaw: 5 * DEG * c1, roll: 3.5 * DEG * Math.sin(TAU * 2 * p - 0.6) * 0.5 + 3 * DEG * Math.sin(TAU * p),
      lean: (4 + 1.2 * Math.cos(TAU * 2 * (p - 0.1))) * DEG, syaw: -7 * DEG * c1, side: -0.012 * Math.sin(TAU * p),
      headA: 0.07 + 0.01 * Math.cos(TAU * 2 * p),
      g: 0.1,
    };
  },
});
const RUN = mkGait({
  T: 0.70, duty: 0.36, v: 3.2, g0: 0.215, gy: 0, footZ: 0.075,
  phiS: 5 * DEG, sS: 0.12, sT: 0.42, phiE: -56 * DEG, phiPow: 1.8,
  swing: [[0.22, -0.40, 0.44, -62], [0.47, -0.12, 0.50, -34], [0.72, 0.24, 0.30, -6], [0.88, 0.275, 0.165, 2]],
  body: (p) => {
    const c1 = Math.cos(TAU * p);
    return {
      px: 0.02, py: 0.884 - 0.034 * Math.cos(TAU * 2 * (p - 0.18)), pz: 0.012 * Math.sin(TAU * p),
      yaw: 7 * DEG * c1, roll: 3 * DEG * Math.sin(TAU * p), lean: (10 + 1.5 * Math.cos(TAU * 2 * (p - 0.2))) * DEG,
      syaw: -11 * DEG * c1, headA: 0.1 + 0.03 * Math.cos(TAU * 2 * (p - 0.2)),
      g: 0.16,
    };
  },
});
const CLIMB = mkGait({
  T: STAIR_T, duty: 0.62, v: STAIRS.travel, vy: STAIRS.climb, g0: 0.17, gy: STAIRS.nosing[1], footZ: 0.09,
  phiS: 0, sS: 0.1, sT: 0.58, phiE: -22 * DEG, phiPow: 1.8,
  swing: [[0.13, -0.16, 0.21, -30], [0.32, -0.10, 0.34, -26], [0.56, 0.07, 0.39, -12], [0.8, 0.18, 0.32, -3]],
  body: (p) => {
    const c1 = Math.cos(TAU * p);
    return {
      px: -0.01, py: 0.95 + 0.012 * Math.cos(TAU * 2 * (p - 0.42)), pz: 0.02 * Math.sin(TAU * (p - 0.05)),
      yaw: 5 * DEG * c1, roll: 3 * DEG * Math.sin(TAU * p), lean: (11 + 2.5 * Math.cos(TAU * 2 * (p - 0.05))) * DEG, syaw: -5 * DEG * c1,
      headA: 0.05,
      g: 0.12,
    };
  },
});

/* ── Activities ── */
function flatFoot(x, z, phi = 0, gy = 0) { const a = footAnkle(x, gy, phi); return [a[0], a[1], z]; }

function standing(t) {
  const P = 12, sw = Math.sin(TAU * t / 6), br = 0.5 + 0.5 * Math.sin(TAU * t / 4);
  const o = { px: -0.005 + 0.006 * wob(t, P, 1), py: 0.946 - 0.004 * Math.abs(sw), pz: 0.022 * sw, roll: -2.5 * DEG * sw, yaw: 1.5 * DEG * wob(t, P, 2), side: -0.01 * sw,
    lean: 1 * DEG + 0.6 * DEG * wob(t, P, 3), syaw: 1 * DEG * wob(t, P, 4), headA: 0.06 + 0.03 * wob(t, P, 5), headZ: 0.01 * wob(t, P, 6), breath: br, shrug: 0.004 * br };
  const b = body(o);
  const aR = flatFoot(0.03, 0.11), aL = flatFoot(0.0, -0.11);
  const kR = legIK(b.hipR, aR), kL = legIK(b.hipL, aL);
  const armL = armFK(b.shoulderL, -1, (1 + 2 * sw) * DEG, 0.09, (11 + 2 * br) * DEG, 0.12), armR = armFK(b.shoulderR, 1, (2 - 2 * sw) * DEG, 0.09, (12 + 2 * br) * DEG, 0.12);
  return { joints: joints(b, armL, armR, kL, kR, aL, aR, toeOf(aL, 0, -1), toeOf(aR, 0, 1)), travel: 0, contact: { L: true, R: true } };
}

function seated(t, lean, br) {
  // Hips on the chair (seat top at SEAT.height), feet flat on the floor.
  const o = { px: -0.12, py: SEAT.height + 0.095, lean, breath: br, shrug: 0.004 * br };
  return o;
}
function sitting(t) {
  const P = 12, br = 0.5 + 0.5 * Math.sin(TAU * t / 4);
  const o = seated(t, -4 * DEG + 0.8 * DEG * wob(t, P, 1), br);
  o.headA = 0.03 + 0.05 * wob(t, P, 2); o.headZ = 0.015 * wob(t, P, 3); o.syaw = 1.5 * DEG * wob(t, P, 4);
  const b = body(o);
  const tap = Math.pow(Math.max(0, Math.sin(TAU * t / 0.75)), 6) * smooth((Math.sin(TAU * t / 12) - 0.2) * 3);
  const aL = flatFoot(0.33, -0.11, 0);
  const phiR = 12 * DEG * tap, aR2 = flatFoot(0.39, 0.11, phiR);
  const kR = legIK(b.hipR, aR2), kL = legIK(b.hipL, aL);
  const armL = armIK(b.shoulderL, [0.12, 0.655 + 0.004 * br, -0.14], [0.1, -1, -0.5], [1, -0.3, 0.05]);
  const armR = armIK(b.shoulderR, [0.15, 0.66 + 0.004 * br, 0.15], [0.1, -1, 0.5], [1, -0.35, -0.05]);
  return { joints: joints(b, armL, armR, kL, kR, aL, aR2, toeOf(aL, 0, -1), toeOf(aR2, phiR, 1)), travel: 0, contact: { L: true, R: tap < 0.05 } };
}

// Deterministic key taps for typing: times within a 4 s loop.
const TAPS_R = [0.08, 0.31, 0.47, 0.66, 0.9, 1.21, 1.37, 1.6, 1.78, 2.05, 2.62, 2.8, 3.02, 3.25, 3.41];
const TAPS_L = [0.18, 0.39, 0.58, 0.79, 1.02, 1.29, 1.5, 1.69, 1.92, 2.16, 2.7, 2.93, 3.13, 3.33, 3.52];
function taps(list, t, P = 4) { const x = fract(t / P) * P; let v = 0; for (const ti of list) { let d = x - ti; d -= Math.round(d / P) * P; v += Math.exp(-(d * d) / (2 * 0.028 * 0.028)); } return Math.min(1, v); }
function typing(t) {
  const P = 8, br = 0.5 + 0.5 * Math.sin(TAU * t / 4);
  const o = seated(t, 6 * DEG + 0.6 * DEG * wob(t, P, 1), br);
  o.px = -0.10; o.headA = 0.2 + 0.03 * wob(t, P, 2); o.syaw = 1.5 * DEG * wob(t, P, 3);
  const b = body(o);
  const aR = flatFoot(0.40, 0.11), aL = flatFoot(0.34, -0.12, 0);
  const kR = legIK(b.hipR, aR), kL = legIK(b.hipL, aL);
  const tr = taps(TAPS_R, t), tl = taps(TAPS_L, t), y = PROPS.desk.height + 0.03, dk = PROPS.desk.keys;
  const driftR = 0.012 * Math.sin(TAU * t / 2), driftL = 0.01 * Math.sin(TAU * t / 4 + 1);
  const wR = [dk - 0.08 + driftR, y + 0.012 - 0.006 * tr, 0.11 + 0.01 * Math.sin(TAU * t / 1)], wL = [dk - 0.085 + driftL, y + 0.012 - 0.006 * tl, -0.12 + 0.01 * Math.sin(TAU * t / 2 + 2)];
  const armR = armIK(b.shoulderR, wR, [-0.3, -1, 0.5], [1, -0.25 - 0.5 * tr, -0.1]);
  const armL = armIK(b.shoulderL, wL, [-0.3, -1, -0.5], [1, -0.25 - 0.5 * tl, 0.1]);
  return { joints: joints(b, armL, armR, kL, kR, aL, aR, toeOf(aL, 0, -1), toeOf(aR, 0, 1)), travel: 0, contact: { L: true, R: true } };
}

function stirring(t) {
  const f = 0.75, w = TAU * f * t, P = 4, br = 0.5 + 0.5 * Math.sin(TAU * t / 4);
  const o = { px: -0.01 - 0.008 * Math.cos(w), py: 0.94, pz: 0.008 * Math.sin(w), lean: 9 * DEG + 0.8 * DEG * Math.cos(w), yaw: -1 * DEG * Math.sin(w),
    syaw: 3 * DEG * Math.sin(w), side: 0.005 * Math.sin(w), headA: 0.42 + 0.02 * wob(t, P, 1), breath: br };
  const b = body(o);
  const aR = flatFoot(0.05, 0.11), aL = flatFoot(0.0, -0.11);
  const kR = legIK(b.hipR, aR), kL = legIK(b.hipL, aL);
  const pot = PROPS.stove.pot, top = PROPS.stove.height + PROPS.stove.potH;
  const wR = [pot - 0.07 + 0.075 * Math.cos(w), top + 0.12 + 0.01 * Math.sin(w), 0.03 + 0.075 * Math.sin(w)];
  const armR = armIK(b.shoulderR, wR, [-0.5, -0.6, 1], [0.35, -1, 0]);
  const wL = [pot - 0.17 - 0.004 * Math.cos(w), top - 0.02, -0.17];
  const armL = armIK(b.shoulderL, wL, [-0.4, -1, -0.6], [1, -0.3, 0.2]);
  return { joints: joints(b, armL, armR, kL, kR, aL, aR, toeOf(aL, 0, -1), toeOf(aR, 0, 1)), travel: 0, contact: { L: true, R: true } };
}

function brushing(t) {
  const P = 4, br = 0.5 + 0.5 * Math.sin(TAU * t / 4);
  const o = { px: -0.01, py: 0.942, pz: 0.01 * wob(t, P, 1), lean: 8 * DEG + 0.5 * DEG * wob(t, P, 2), headA: 0.16 + 0.03 * wob(t, P, 3), headZ: 0.008 * wob(t, P, 4), breath: br, syaw: -2 * DEG };
  const b = body(o);
  const aR = flatFoot(0.04, 0.11), aL = flatFoot(0.0, -0.11);
  const kR = legIK(b.hipR, aR), kL = legIK(b.hipL, aL);
  // Mouth: forward and below the head centre, following the head's tilt.
  const hd = [b.head[0] - b.neck[0], b.head[1] - b.neck[1]], hl = Math.hypot(hd[0], hd[1]), up = [hd[0] / hl, hd[1] / hl], fw = [up[1], -up[0]];
  const mouth = [b.head[0] + fw[0] * 0.09 - up[0] * 0.05, b.head[1] + fw[1] * 0.09 - up[1] * 0.05, b.head[2]];
  const side = Math.sin(TAU * t / 4); // works from one side of the mouth to the other
  const stroke = Math.sin(TAU * 4.25 * t);
  const wR = [mouth[0] + 0.07 + 0.01 * stroke, mouth[1] - 0.05 + 0.004 * Math.sin(TAU * 8.5 * t), mouth[2] + 0.08 + 0.035 * side + 0.016 * stroke];
  const armR = armIK(b.shoulderR, wR, [0.15, -1, 0.7], [-0.2, 0.45, -0.9]);
  const wL = [PROPS.sink.front + 0.04, PROPS.sink.height + 0.025, -0.2];
  const armL = armIK(b.shoulderL, wL, [-0.3, -1, -0.5], [1, -0.4, 0.1]);
  return { joints: joints(b, armL, armR, kL, kR, aL, aR, toeOf(aL, 0, -1), toeOf(aR, 0, 1)), travel: 0, contact: { L: true, R: true } };
}

function washing(t) {
  const P = 6, w = TAU * 2 * t, br = 0.5 + 0.5 * Math.sin(TAU * t / 4);
  const burst = 0.55 + 0.45 * smooth((Math.sin(TAU * t / P) + 0.3) * 2); // scrubbing comes in bursts
  const o = { px: -0.02, py: 0.925, pz: 0.006 * Math.sin(w) * burst, lean: 12 * DEG + 0.6 * DEG * Math.sin(w) * burst, syaw: 2.5 * DEG * Math.sin(w) * burst, headA: 0.5 + 0.03 * wob(t, P, 1), breath: br };
  const b = body(o);
  const aR = flatFoot(0.05, 0.11), aL = flatFoot(0.0, -0.11);
  const kR = legIK(b.hipR, aR), kL = legIK(b.hipL, aL);
  const cx = PROPS.sink.front + 0.07, cy = PROPS.sink.height + 0.045;
  const wL = [cx - 0.01 + 0.008 * wob(t, P, 2), cy - 0.01 + 0.01 * wob(t, P, 3), -0.06]; // holds the plate
  const wR = [cx + 0.02 + 0.035 * Math.cos(w) * burst, cy + 0.02 + 0.03 * Math.sin(w) * burst, 0.07 + 0.01 * Math.sin(w * 0.5)];
  const armL = armIK(b.shoulderL, wL, [-0.7, -0.6, -0.4], [0.8, -0.5, 0.45]);
  const armR = armIK(b.shoulderR, wR, [-0.7, -0.6, 0.4], [0.8, -0.5, -0.4]);
  return { joints: joints(b, armL, armR, kL, kR, aL, aR, toeOf(aL, 0, -1), toeOf(aR, 0, 1)), travel: 0, contact: { L: true, R: true } };
}

function cycling(t) {
  const th = crank(t), C = BIKE.crank, r = BIKE.crankLen;
  const ped = (a, z) => {
    const p = [C[0] + r * Math.cos(a), C[1] + r * Math.sin(a)];
    const phi = (-14 + 9 * Math.sin(a + 0.35)) * DEG; // ankling: flatter over the top, toe down at the bottom
    const v = rot([0.12, -0.10], phi);
    return { a: [p[0] - v[0], p[1] - v[1], z], phi };
  };
  const R = ped(th, 0.11), L = ped(th + Math.PI, -0.11);
  const down = Math.sin(th); // R pedal height
  const o = { px: -0.02, py: 1.09 - 0.004 * Math.abs(Math.cos(th)), roll: 1.6 * DEG * down, yaw: 1.2 * DEG * Math.cos(th),
    lean: 40 * DEG + 0.4 * DEG * Math.sin(2 * th), syaw: -1 * DEG * Math.cos(th), headA: 0.32, breath: 0.5 + 0.5 * Math.sin(TAU * t * BIKE.cadence / 2) };
  const b = body(o);
  const kR = legIK(b.hipR, R.a, [1, 0.25, 0.05]), kL = legIK(b.hipL, L.a, [1, 0.25, -0.05]);
  const B = BIKE.bars;
  const armR = armIK(b.shoulderR, [B[0] - 0.045, B[1] + 0.025, 0.2], [-0.2, -1, 0.5], [0.9, -0.5, 0]);
  const armL = armIK(b.shoulderL, [B[0] - 0.045, B[1] + 0.025, -0.2], [-0.2, -1, -0.5], [0.9, -0.5, 0]);
  return { joints: joints(b, armL, armR, kL, kR, L.a, R.a, toeOf(L.a, L.phi, -1), toeOf(R.a, R.phi, 1)), travel: 5, contact: { L: true, R: true } };
}

// Jump in place: stand, dip, drive, fly, land, settle. One loop = 1.9 s.
const JT = 1.9, TO = 0.86, FLY = 0.5, TD = TO + FLY, V0 = 9.81 * FLY / 2, PY_TO = 1.0;
const J_PY = [[0, 0.935, 0], [0.24, 0.935, 0], [0.62, 0.70, 0], [TO, PY_TO, V0]];
const J_PY2 = [[TD, PY_TO, -V0], [TD + 0.17, 0.74, 0], [TD + 0.36, 0.92, 0], [JT, 0.935, 0]];
const J_LEAN = [[0, 2, 0], [0.24, 2], [0.62, 34, 0], [TO, 6], [TO + 0.25, 2], [TD, 6], [TD + 0.17, 28, 0], [TD + 0.38, 6], [JT, 2, 0]];
const J_PX = [[0, 0, 0], [0.24, 0], [0.62, -0.12, 0], [TO, 0.0], [TD, 0.0], [TD + 0.17, -0.1, 0], [TD + 0.38, -0.01], [JT, 0, 0]];
const J_ARM = [[0, 2, 0], [0.24, 0], [0.6, -58, 0], [TO - 0.02, 150], [TO + 0.12, 160, 0], [TD - 0.05, 40], [TD + 0.12, 25], [TD + 0.4, 6], [JT, 2, 0]];
const J_ELB = [[0, 12, 0], [0.24, 12], [0.6, 18], [TO, 12], [TO + 0.2, 20], [TD, 30], [TD + 0.2, 45], [JT, 12, 0]];
const J_PHI = [[0, 0, 0], [0.62, 0, 0], [TO - 0.12, -12], [TO, -42, 0], [TD - 0.08, -38], [TD, -30], [TD + 0.08, 0, 0], [JT, 0, 0]];
const J_HEAD = [[0, 0.06, 0], [0.62, 0.35], [TO, 0.0], [TD, 0.05], [TD + 0.17, 0.3], [JT, 0.06, 0]];
function jumping(t) {
  const x = fract(t / JT) * JT, fly = x > TO && x < TD;
  const py = x <= TO ? track(J_PY, x) : fly ? PY_TO + V0 * (x - TO) - 4.905 * (x - TO) * (x - TO) : track(J_PY2, x);
  const lean = track(J_LEAN, x) * DEG, arm = track(J_ARM, x) * DEG, elb = track(J_ELB, x) * DEG, phi = track(J_PHI, x) * DEG;
  const o = { px: track(J_PX, x), py, lean, headA: track(J_HEAD, x) };
  const b = body(o);
  // In the air the feet hang below the body and tuck a little at the top.
  const u = fly ? (x - TO) / FLY : 0, lift = fly ? py - PY_TO + 0.12 * Math.sin(Math.PI * u) : 0;
  const fa = (gx, z) => { const a = footAnkle(gx, 0, phi); return [a[0] - (fly ? 0.04 * Math.sin(Math.PI * u) : 0), a[1] + lift, z]; };
  const aR = fa(0.04, 0.12), aL = fa(0.02, -0.12);
  const kR = legIK(b.hipR, aR, [1, 0, 0.12]), kL = legIK(b.hipL, aL, [1, 0, -0.12]);
  const armL = armFK(b.shoulderL, -1, arm, 0.14, elb, 0.15), armR = armFK(b.shoulderR, 1, arm + 3 * DEG, 0.14, elb, 0.15);
  return { joints: joints(b, armL, armR, kL, kR, aL, aR, toeOf(aL, phi, -1), toeOf(aR, phi, 1)), travel: 0, contact: { L: !fly, R: !fly } };
}

function lying(t) {
  const P = 12, br = 0.5 + 0.5 * Math.sin(TAU * t / 4.8), m = PROPS.mat.height;
  const o = { px: 0, py: m + 0.105, lean: -90 * DEG + 0.6 * DEG * br, headA: -84 * DEG + 2 * DEG * wob(t, P, 1), headZ: 0.02 * wob(t, P, 2), breath: br, shrug: 0 };
  const b = body(o);
  b.chest = [b.chest[0], b.chest[1] + 0.012 * br, b.chest[2]];
  const head = b.head; b.head = [head[0], Math.max(head[1], m + 0.105), head[2]];
  // Legs long and loose, knees soft, feet relaxed and falling outward.
  const aL = [0.855, m + 0.072, -0.14], aR = [0.85 + 0.004 * wob(t, P, 3), m + 0.07, 0.15];
  const kL = legIK(b.hipL, aL, [0, 1, -0.4]), kR = legIK(b.hipR, aR, [0, 1, 0.4]);
  const toeAt = (a, ang, dz) => { const r = rot(TOEJ, ang * DEG); return [a[0] + r[0], a[1] + r[1], a[2] + dz]; };
  const toeL = toeAt(aL, 66, -0.05), toeR = toeAt(aR, 62, 0.06);
  const armL = armIK(b.shoulderL, [0.02, m + 0.045, -0.25], [0, 1, -0.3], [1, 0, -0.1]);
  const armR = armIK(b.shoulderR, [-0.12 + 0.004 * br, m + 0.25 + 0.015 * br, 0.06], [0.2, 0.3, 1], [1, -0.2, -0.3]);
  return { joints: joints(b, armL, armR, kL, kR, aL, aR, toeL, toeR), travel: 0, contact: { L: true, R: true } };
}

export const PERIOD = { walking: WALK.T, 'climbing stairs': CLIMB.T, sitting: 12, running: RUN.T, 'stirring a pot': 4, 'brushing teeth': 4, typing: 8, 'washing dishes': 12, cycling: 2 / BIKE.cadence, jumping: JT, 'lying down': 24, standing: 12 };

export function pose(activity, t) {
  switch (activity) {
    case 'walking': return gaitPose(WALK, t);
    case 'running': return gaitPose(RUN, t);
    case 'climbing stairs': { const r = gaitPose(CLIMB, t); r.travel = STAIRS.travel; return r; }
    case 'sitting': return sitting(t);
    case 'typing': return typing(t);
    case 'stirring a pot': return stirring(t);
    case 'brushing teeth': return brushing(t);
    case 'washing dishes': return washing(t);
    case 'cycling': return cycling(t);
    case 'jumping': return jumping(t);
    case 'lying down': return lying(t);
    default: return standing(t);
  }
}

// Interpolate directions around the parent joint. Straight position blends collapse
// the shin or forearm when a new activity starts with the opposite limb extended.
const tree=[['pelvis','neck'],['neck','head'],['pelvis','chest']];
for(const side of ['L','R']){
  for(const chain of [['pelvis','hip','knee','ankle','toe'],['neck','shoulder','elbow','wrist','hand']]){
    for(let i=1;i<chain.length;i++)tree.push([chain[i-1]+(i>1?side:''),chain[i]+side]);
  }
}
export function blend(a,b,k){
  if(k<=0)return a;
  if(k>=1)return b;
  const o={pelvis:a.pelvis.map((x,j)=>lerp(x,b.pelvis[j],k))};
  for(const [root,end] of tree){
    const u=add3(a[end],a[root],-1),v=add3(b[end],b[root],-1);
    const r=Math.hypot(...u),t=Math.hypot(...v);
    const ang=Math.acos(clamp((u[0]*v[0]+u[1]*v[1]+u[2]*v[2])/(r*t),-1,1));
    const f=ang<.0001?1-k:Math.sin(ang*(1-k))/Math.sin(ang);
    const g=ang<.0001?k:Math.sin(ang*k)/Math.sin(ang);
    o[end]=o[root].map((x,j)=>x+lerp(r,t,k)*(u[j]*f/r+v[j]*g/t));
  }
  return o;
}

/* ── Drawing ── */
// Radii in metres: [start, end].
const R_THIGH = [0.078, 0.050], R_SHIN = [0.050, 0.034], R_UPPER = [0.046, 0.034], R_FORE = [0.034, 0.025], R_HAND = [0.026, 0.021], R_FOOT = [0.036, 0.025], R_NECK = 0.047;
// Torso profile along pelvis (0) to neck base (1): [t, front, back] in metres.
const PROFILE = [[-0.18, 0.055, 0.065], [0.0, 0.094, 0.104], [0.36, 0.092, 0.084], [0.66, 0.124, 0.1], [0.9, 0.092, 0.09], [1.03, 0.054, 0.054]];

function capsule(c, a, b, r1, r2) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
  c.beginPath();
  if (d <= Math.abs(r1 - r2) + 0.01) { const big = r1 > r2; c.arc(big ? a[0] : b[0], big ? a[1] : b[1], Math.max(r1, r2), 0, TAU); c.fill(); return; }
  const ang = Math.atan2(dy, dx), ph = Math.asin((r1 - r2) / d);
  c.arc(a[0], a[1], r1, ang + Math.PI / 2 + ph, ang + Math.PI * 1.5 - ph);
  c.arc(b[0], b[1], r2, ang - Math.PI / 2 - ph, ang + Math.PI / 2 + ph);
  c.closePath(); c.fill();
}
// Screen-space forward for a segment from p (world) along v (world, in the x-y plane): v turned -90°.
function screenForward(map, pw, ps, v, u) {
  const l = Math.hypot(v[0], v[1]) || 1, q = map([pw[0] + v[1] / l * 0.1, pw[1] - v[0] / l * 0.1, pw[2]]);
  let fx = q[0] - ps[0], fy = q[1] - ps[1]; const d = fx * u[0] + fy * u[1]; fx -= d * u[0]; fy -= d * u[1];
  const fl = Math.hypot(fx, fy) || 1; return [fx / fl, fy / fl];
}
// This is an alpha mask. Its colour comes from the light and paper, not a costume.
export function drawFigure(c, J, map, C, opts = {}) {
  const s = opts.scale || 200, P={};
  for(const k in J) P[k]=map(J[k]);
  const col={farArm:'rgba(0,0,0,.76)',farLeg:'rgba(0,0,0,.8)',nearLeg:'#111',nearArm:'#111',torso:'#111',head:'#111',hair:'#111'};
  const mid=(x,y,t)=>[lerp(x[0],y[0],t),lerp(x[1],y[1],t)];
  const arm=(sd,fill,g=0)=>{
    const near=sd==='R', A=P['shoulder'+sd],B=P['elbow'+sd],D=P['wrist'+sd],H=P['hand'+sd];
    c.fillStyle=fill;
    capsule(c,A,B,.049*s+g,.035*s+g);
    capsule(c,B,D,.036*s+g,.024*s+g);
    capsule(c,D,H,.026*s+g,.024*s+g);
    c.fillStyle=fill;
    capsule(c,A,mid(A,B,.48),.068*s+g,.057*s+g);
  };
  const leg=(sd,fill)=>{
    const near=sd==='R', A=J['ankle'+sd],T=J['toe'+sd];
    const hip=P['hip'+sd],knee=P['knee'+sd],ankle=P['ankle'+sd];
    const phi=Math.atan2(T[1]-A[1],T[0]-A[0])-TOE0;
    c.fillStyle=fill;
    capsule(c,hip,knee,.082*s,.05*s);
    capsule(c,knee,ankle,.045*s,.029*s);
    capsule(c,mid(knee,ankle,.26),ankle,.051*s,.029*s);
    capsule(c,hip,mid(hip,knee,.52),.092*s,.073*s);
    // Rotate the trainer about the measured heel or toe contact.
    c.save();c.translate(...ankle);c.rotate(-phi);c.scale(s,s);
    c.fillStyle=fill;
    c.beginPath();c.moveTo(-.055,-.013);c.lineTo(.027,-.013);
    c.bezierCurveTo(.066,.034,.154,.018,.168,.062);
    c.quadraticCurveTo(.16,.088,.088,.085);c.lineTo(-.055,.085);c.closePath();c.fill();
    c.fillRect(-.055,.06,.151,.022);
    c.restore();
  };

  arm('L', col.farArm);
  leg('L', col.farLeg);
  leg('R', col.nearLeg);

  // Torso: a smooth profile around the spine curve pelvis → chest → neck, plus the neck.
  {
    const pp = P.pelvis, pn = P.neck, pc = P.chest;
    let ux = pn[0] - pp[0], uy = pn[1] - pp[1]; const L = Math.hypot(ux, uy) || 1; ux /= L; uy /= L;
    const sv = [J.neck[0] - J.pelvis[0], J.neck[1] - J.pelvis[1]], f = screenForward(map, J.pelvis, pp, sv, [ux, uy]);
    const bx = (pc[0] - (pp[0] + (pn[0] - pp[0]) * 0.6)) / 0.96, by = (pc[1] - (pp[1] + (pn[1] - pp[1]) * 0.6)) / 0.96;
    const pt = (tt, off) => { const k = 4 * tt * (1 - tt); return [pp[0] + (pn[0] - pp[0]) * tt + bx * k + f[0] * off * s, pp[1] + (pn[1] - pp[1]) * tt + by * k + f[1] * off * s]; };
    const pts = [];
    for (const [tt, fr] of PROFILE) pts.push(pt(tt, fr));
    for (let i = PROFILE.length - 1; i >= 0; i--) pts.push(pt(PROFILE[i][0], -PROFILE[i][2]));
    c.fillStyle = col.head;
    capsule(c, pn, [pn[0] + (P.head[0] - pn[0]) * 0.55, pn[1] + (P.head[1] - pn[1]) * 0.55], R_NECK * s, R_NECK * 0.9 * s);
    c.fillStyle=col.torso; c.beginPath();
    const n = pts.length;
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      c.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
    }
    c.closePath(); c.fill();
  }

  // Head: a skull with the hair at the back and top, the face side lighter; a hint of jaw shows where it looks.
  {
    const H = P.head, N = P.neck;
    let ux = H[0] - N[0], uy = H[1] - N[1]; const L = Math.hypot(ux, uy) || 1; ux /= L; uy /= L;
    const f = screenForward(map, J.head, H, [J.head[0] - J.neck[0], J.head[1] - J.neck[1]], [ux, uy]);
    const a = Math.atan2(f[1], f[0]);
    const at = (fo, uo) => [H[0] + (f[0] * fo + ux * uo) * s, H[1] + (f[1] * fo + uy * uo) * s];
    c.save();c.translate(...H);c.rotate(a);c.scale(s,s);
    c.fillStyle=col.head;c.beginPath();c.moveTo(-.077,0);
    c.bezierCurveTo(-.1,-.135,.08,-.13,.085,-.025);
    c.lineTo(.105,.014);c.lineTo(.086,.022);c.quadraticCurveTo(.085,.092,.051,.096);
    c.quadraticCurveTo(-.03,.096,-.077,0);c.fill();
    c.fillStyle=col.hair;c.beginPath();c.moveTo(-.072,.06);
    c.bezierCurveTo(-.145,-.036,-.08,-.15,.026,-.121);
    c.quadraticCurveTo(.082,-.12,.096,-.067);
    c.quadraticCurveTo(.065,-.038,.012,-.047);
    c.lineTo(-.012,.018);c.closePath();c.fill();
    c.restore();
  }

  // The near arm is opaque where the two silhouettes overlap.
  arm('R', col.nearArm);
}
