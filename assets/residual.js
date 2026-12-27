// Motion-compensated drone detection, the project page picture.
// Left (or top): what a fast hunter drone's camera records over a prairie: a river, scrub, low bluffs and a
// wide sky, all streaming as the camera flies forward and pans. Right (or bottom): the same frame once the
// motion explained by the camera is taken away. The ground cancels to near black, near scrub is left over
// in teal (parallax), and the target, which moves on its own, is the one orange blob that gets a box.
const TAU = Math.PI * 2;
const rnd = (i, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const rgba = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const DEPTH = 240, DT = .16, STILL_T = 13.2;
const STILL = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ── Scenery. Kinds: 0 ground, 1 river, 2 scrub, 3 bluff, 4 sky. Each point keeps one muted material. ── */
const MAT = [
  ['#6f7a58', .9], ['#8a8460', .85], ['#9a8a5e', .8], ['#59634a', .9], // 0-3 prairie: sage, dry grass, ochre, low
  ['#64808c', .95], ['#a9bcc2', 1],                                     // 4-5 river and its glints
  ['#4d6446', 1], ['#5c7050', 1], ['#3e5240', 1],                      // 6-8 scrub
  ['#857661', .75], ['#6d6556', .7],                                    // 9-10 bluffs, lit and shaded
  ['#8e989f', .7],                                                      // 11 sky haze
].map(([h, a]) => [hex(h), a]);
const river = (y) => 15 * Math.sin(y / DEPTH * TAU + .7) + 6 * Math.sin(y / DEPTH * TAU * 3 + 2) - 4;
const X0 = [], Y0 = [], Z0 = [], M0 = [], K0 = [], B0 = [];
const add = (x, y, z, m, k, b = -1) => { X0.push(x); Y0.push(y); Z0.push(z); M0.push(m); K0.push(k); B0.push(b); };
// Ground, in two layers so it is evenly dense at every moment: a near layer that repeats every NEAR units
// and a wide far layer that repeats every DEPTH. Every repeat is a fixed place in the world, so its
// material (grass, river) is worked out from where that copy lies. Kind 0 ground, 1 river (x is its offset).
const NEAR = 40;
for (let i = 0; i < 2200; i++) add((rnd(i, 1) - .5) * 300, rnd(i, 2) * NEAR, 0, 0, 0, -2);
for (let i = 0; i < 4000; i++) add((rnd(i, 3) - .5) * 1080, rnd(i, 4) * DEPTH, 0, 0, 0);
for (let i = 0; i < 900; i++) add((rnd(i, 12) - .5) * 6.6, rnd(i, 11) * DEPTH, 0, 4, 1);
const soil = (x, y) => { const n = Math.sin(x * .045 + y * .03) + Math.sin(x * .017 - y * .061 + 2) * .8 + Math.sin(x * .31 + y * .23) * .25; return n > .9 ? 2 : n > .1 ? 1 : n > -.8 ? 0 : 3; };
// Scrub: half of it along the river banks, the rest scattered over the grass.
const BC = [];
for (let g = 0; g < 210; g++) {
  const cy = rnd(g, 21) * DEPTH, bank = g % 5 < 3;
  let cx = bank ? river(cy) + (rnd(g, 22) < .5 ? -1 : 1) * (5 + rnd(g, 23) * 7) : (rnd(g, 24) - .5) * 260;
  if (Math.abs(cx - river(cy)) < 5) cx += 8;
  const top = 1 + rnd(g, 25) * 1.8, r = 1 + rnd(g, 26) * 1.4, n = 12 + Math.floor(rnd(g, 27) * 10);
  BC.push([cx, cy, top * .6, r]);
  for (let i = 0; i < n; i++) { const a = rnd(i, g + 30) * TAU, q = rnd(i, g + 40) ** .5 * r; add(cx + Math.cos(a) * q, cy + Math.sin(a) * q, top * (.3 + .7 * rnd(i, g + 50)) * (1 - .5 * q / r), 6 + (g + i) % 3, 2, g); }
}
// Low bluffs: a far ridge with flat tops, held at a fixed distance ahead, so they move with the pan only.
const ridge = (x) => { const s = Math.sin(x * .017) + .6 * Math.sin(x * .049 + 1) + .3 * Math.sin(x * .11 + 2); return Math.max(0, Math.min(1, (s + .1) * 1.6)) * (17 + 7 * Math.sin(x * .008)); };
for (let i = 0; i < 1500; i++) { const x = (rnd(i, 61) - .5) * 1100, rim = i % 2 === 0, y = 190 + rnd(i, 62) * (rim ? 8 : 50), top = ridge(x); if (top < .4) continue; const z = rim ? top * (.93 + .07 * rnd(i, 65)) : rnd(i, 63) ** .8 * top; add(x, y, z, rim || (z > top * .55 && rnd(i, 64) < .7) ? 9 : 10, 3); }
// Sky haze: directions, not places. Stored as azimuth and elevation; only the camera's turning moves them.
for (let i = 0; i < 260; i++) { const band = Math.floor(rnd(i, 71) * 3); add((rnd(i, 72) - .5) * 2.8, .1 + band * .1 + (rnd(i, 73) - .5) * .06, 0, 11, 4); }
const N = X0.length, X = Float32Array.from(X0), Y = Float32Array.from(Y0), Z = Float32Array.from(Z0), M = Uint8Array.from(M0), KIND = Uint8Array.from(K0), BUSH = Int16Array.from(B0);

/* ── The hunter: distance flown, sideways drift, pan, bank, height and nose pitch ── */
const hunter = (t) => ({
  s: 17 * t + 9 * Math.sin(.21 * t), x: 5 * Math.sin(.17 * t) + 2 * Math.sin(.43 * t + 1),
  yaw: .3 * Math.sin(.23 * t) + .07 * Math.sin(.67 * t + .5),
  roll: .06 * Math.sin(.23 * t + .4) + .02 * Math.sin(.9 * t + 1.3),
  H: 10 + 1.4 * Math.sin(.13 * t), pitch: .018 * Math.sin(.31 * t),
});
// The target, as seen from the hunter: it follows part of the pan, jinks, and drifts above and below the skyline.
const target = (t, cam) => {
  const b = .45 * cam.yaw + .06 * Math.sin(.9 * t) + .025 * Math.sin(2.3 * t + 1), D = 72 + 14 * Math.sin(.27 * t);
  const e = .012 + .03 * Math.sin(.33 * t + 1) + .008 * Math.sin(1.7 * t);
  return [D * Math.sin(b), D * Math.cos(b), cam.H + D * Math.tan(e)];
};

/* ── Projection, with the camera's trig worked out once per frame ── */
function camera(L, h) { return { ...h, c: Math.cos(h.yaw), sn: Math.sin(h.yaw), cr: Math.cos(h.roll), sr: Math.sin(h.roll), L }; }
let PX = 0, PY = 0;
function proj(K, x, y, z) {
  const Xr = x * K.c - y * K.sn, Yr = x * K.sn + y * K.c; if (Yr < 2) return false;
  const L = K.L, u = L.f * Xr / Yr, v = L.f * (K.H - z) / Yr, py = L.hor + L.f * K.pitch + v - L.cy;
  PX = L.cx + u * K.cr - py * K.sr; PY = L.cy + u * K.sr + py * K.cr; return true;
}
// A sky direction: the same as a point very far away.
const FAR = 1e4;
function sky(K, az, el) { return proj(K, FAR * Math.tan(az), FAR, K.H + FAR * Math.tan(el)); }
// Screen to the ground under it: the motion the camera alone gives that pixel.
let GX = 0, GY = 0;
function ground(K, a0, a1) {
  const L = K.L, cr = Math.cos(-K.roll), sr = Math.sin(-K.roll), dx = a0 - L.cx, dy = a1 - L.cy, px = L.cx + dx * cr - dy * sr, py = L.cy + dx * sr + dy * cr;
  const v = py - L.hor - L.f * K.pitch; if (v < 2) return false;
  const Yr = L.f * K.H / v, Xr = (px - L.cx) * Yr / L.f; GX = Xr * K.c + Yr * K.sn; GY = -Xr * K.sn + Yr * K.c; return true;
}

/* ── Layout: two equal panels side by side, or stacked on tall plates ── */
export function layout(w, h) {
  const g = Math.round(Math.max(12, Math.min(w, h) * .03)), m = Math.round(Math.max(12, Math.min(w, h) * .032));
  if (w / h >= 1.1) { const pw = Math.floor((w - g) / 2); return { g, m, wide: true, A: { x: 0, y: 0, w: pw, h }, B: { x: w - pw, y: 0, w: pw, h } }; }
  const ph = Math.floor((h - g) / 2); return { g, m, wide: false, A: { x: 0, y: 0, w, h: ph }, B: { x: 0, y: h - ph, w, h: ph } };
}
const lensOf = (w, h) => ({ f: Math.max(w, h) * .62, hor: h * (w / h > 1.3 ? .42 : .4), cx: w / 2, cy: h / 2 });

// The same faint frame on every panel, drawn inside its edge so neighbours line up to the pixel.
function frameRect(c, R, C) { c.strokeStyle = rgba(C.ink, .14); c.lineWidth = 1; c.strokeRect(R.x + .5, R.y + .5, R.w - 1, R.h - 1); }
function tag(c, text, R, m, C) {
  c.font = '500 11px "JetBrains Mono", monospace'; c.textBaseline = 'top'; c.fillStyle = rgba(C.ink, .62);
  if ('letterSpacing' in c) c.letterSpacing = '.08em'; c.fillText(text, R.x + m, R.y + m); if ('letterSpacing' in c) c.letterSpacing = '0px'; c.textBaseline = 'alphabetic';
}

// Four depth steps for the camera view: far points faint and thin, near ones brighter and wider.
const STEP = [[.2, .8], [.38, 1], [.58, 1.35], [.8, 1.9]];
const NB = MAT.length * 4, LINE = new Array(NB), DOT = new Array(NB), NL = new Uint16Array(NB), ND = new Uint16Array(NB);
const INK = Array.from({ length: NB }, (_, j) => rgba(MAT[j >> 2][0], +(STEP[j & 3][0] * MAT[j >> 2][1]).toFixed(3)));

/* ── The painter ── */
export function residual(c, w, h, t, inLens, C) {
  if (STILL) t = STILL_T;
  const Lay = layout(w, h), A = Lay.A, B = Lay.B, pw = A.w, ph = A.h, L = lensOf(pw, ph);
  const hn = hunter(t), hw = hunter(t - DT), now = camera(L, hn), was = camera(L, hw), ds = hn.s - hw.s, dx = hn.x - hw.x;
  for (let i = 0; i < NB; i++) { LINE[i] = new Path2D(); DOT[i] = new Path2D(); } NL.fill(0); ND.fill(0);
  // Residuals are measured in pixels; this keeps the same scrub equally bright on a phone and a wide screen.
  const sc = 430 / L.f, cap = ph * .3;
  const dots = new Path2D(), dim = new Path2D(), teal = [new Path2D(), new Path2D(), new Path2D()], bush = new Float32Array(BC.length * 4);
  const lo = -30, hiX = pw + 30, hiY = ph + 40;

  for (let i = 0; i < N; i++) {
    const k = KIND[i]; let x, y, z, ok, mat = M[i], fade = 1;
    if (k === 4) { if (!sky(now, X[i] - 0, Y[i])) continue; } // sky directions turn with the camera only
    else {
      let wx = X[i]; mat = M[i];
      if (k === 3) y = Y[i];
      else {
        const P = BUSH[i] === -2 ? NEAR : DEPTH; y = ((Y[i] - hn.s) % P + P) % P + 3;
        if (k === 0 && P === DEPTH && y < NEAR - 4) continue; // the near layer covers this
        if (k === 1) { const yw = hn.s + y - 3; wx = river(yw) + X[i]; mat = rnd(i, Math.round(yw)) < .13 ? 5 : 4; }
        fade = P === NEAR ? Math.min(1, (NEAR + 3 - y) / 14) : Math.min(1, (DEPTH + 3 - y) / 70);
      }
      x = wx - hn.x; z = Z[i];
      if (!proj(now, x, y, z)) continue;
    }
    const ax = PX, ay = PY; if (ax < lo || ax > hiX || ay < -20 || ay > hiY) continue;
    if (k === 0) { const yw = hn.s + y - 3; mat = Math.abs(X[i] - river(yw)) < 3.4 ? 4 : soil(X[i], yw); } // only for points in view
    if (k === 4) ok = sky(was, X[i], Y[i]); else ok = proj(was, x + dx, k === 3 ? y : y + ds, z);
    if (!ok) continue; const bx = PX, by = PY;
    // Camera view: a streak from where the point was to where it is.
    const near = k >= 3 ? 0 : Math.min(1, 22 / y), wgt = k === 4 ? .05 : k === 3 ? .35 : near * fade;
    const j = mat * 4 + (wgt < .12 ? 0 : wgt < .3 ? 1 : wgt < .6 ? 2 : 3), ex = ax - bx, ey = ay - by, el = Math.abs(ex) + Math.abs(ey);
    if (el < .6) { DOT[j].rect(ax - .5, ay - .5, 1, 1); ND[j]++; }
    else { const f = el > cap ? cap / el : 1; LINE[j].moveTo(ax - ex * f, ay - ey * f); LINE[j].lineTo(ax, ay); NL[j]++; }
    // Residual view: what is left once the ground's own motion at this pixel is taken away.
    if (k === 2) {
      if (!ground(now, ax, ay) || !proj(was, GX + dx, GY + ds, 0)) continue;
      const rx = bx - PX, ry = by - PY, m = Math.hypot(rx, ry) * fade * sc;
      if (m < .35) { if (i % 2 === 0) dots.rect(ax - .5, ay - .5, 1, 1); continue; }
      const s = Math.min(1, m / 6), q = teal[s < .25 ? 0 : s < .6 ? 1 : 2], rl = Math.hypot(rx, ry), ux = rx / rl, uy = ry / rl, len = Math.min(18, 1.5 + m * 1.6) / sc;
      q.moveTo(ax, ay); q.lineTo(ax - ux * len, ay - uy * len);
      const o = BUSH[i] * 4; bush[o] += ax; bush[o + 1] += ay; bush[o + 2] += m; bush[o + 3] += 1;
    } else if (k <= 1) { if (i % 2 === 0 && fade > .25) dots.rect(ax - .5, ay - .5, 1, 1); }
    else if (k === 3 && i % 3 === 0) dim.rect(ax - .5, ay - .5, 1, 1);
  }

  // The target, a few pixels across, and its own short streak.
  const tq = target(t, hn), tw = target(t - DT, hw);
  const hasT = proj(now, tq[0], tq[1], tq[2]); const tx = PX, ty = PY; const was_ = hasT && proj(was, tw[0], tw[1], tw[2]); const ox = PX, oy = PY;
  const sz = Math.max(2.2, Math.min(4, Math.min(pw, ph) * .006));

  c.lineCap = 'round';
  for (const [R, raw] of [[A, true], [B, false]]) {
    c.save(); c.translate(R.x, R.y); c.beginPath(); c.rect(0, 0, R.w, R.h); c.clip();
    if (raw) {
      for (let j = 0; j < NB; j++) {
        if (NL[j]) { c.strokeStyle = INK[j]; c.lineWidth = STEP[j & 3][1]; c.stroke(LINE[j]); }
        if (ND[j]) { c.fillStyle = INK[j]; c.fill(DOT[j]); }
      }
      if (hasT) {
        if (was_) { c.strokeStyle = rgba(C.ink, .22); c.lineWidth = 1; c.beginPath(); c.moveTo(ox, oy); c.lineTo(tx, ty); c.stroke(); }
        c.strokeStyle = rgba(C.ink, .85); c.lineWidth = 1.1; c.beginPath(); c.moveTo(tx - sz, ty - sz * .6); c.lineTo(tx + sz, ty + sz * .6); c.moveTo(tx + sz, ty - sz * .6); c.lineTo(tx - sz, ty + sz * .6); c.stroke();
        c.fillStyle = rgba(C.answer, .5); c.fillRect(tx - .9, ty - .9, 1.8, 1.8);
      }
    } else {
      // Far ground: near black, just enough grain to keep the same geometry readable.
      c.fillStyle = rgba(C.ink, .07); c.fill(dots); c.fillStyle = rgba(C.ink, .04); c.fill(dim);
      // Near scrub: parallax left over, a soft teal glow per bush and short streaks along what is left.
      c.globalCompositeOperation = 'lighter';
      for (let b = 0; b < BC.length; b++) {
        const o = b * 4, n = bush[o + 3]; if (n < 3) continue; const m = bush[o + 2] / n, gx = bush[o] / n, gy = bush[o + 1] / n;
        const r = Math.min(Math.min(pw, ph) * .09, (6 + m * 3.2) / sc), a = Math.min(.28, .03 + m * .035); if (a < .07) continue;
        const gr = c.createRadialGradient(gx, gy, 0, gx, gy, r); gr.addColorStop(0, rgba(C.read, a)); gr.addColorStop(1, rgba(C.read, 0));
        c.fillStyle = gr; c.beginPath(); c.arc(gx, gy, r, 0, TAU); c.fill();
      }
      c.globalCompositeOperation = 'source-over';
      [[.28, .9], [.5, 1.2], [.8, 1.5]].forEach(([a, lw], j) => { c.strokeStyle = rgba(C.read, a); c.lineWidth = lw; c.stroke(teal[j]); });
      // The target: the one thing that moves unlike its background. A soft blob, boxed as a detection.
      if (hasT) {
        const r = Math.max(9, Math.min(pw, ph) * .03), gr = c.createRadialGradient(tx, ty, 0, tx, ty, r);
        gr.addColorStop(0, rgba(C.answer, .95)); gr.addColorStop(.35, rgba(C.answer, .5)); gr.addColorStop(1, rgba(C.answer, 0));
        c.fillStyle = gr; c.beginPath(); c.arc(tx, ty, r, 0, TAU); c.fill();
        const bw = Math.round(r * 1.55), k = Math.round(bw * .42), X0 = Math.round(tx) + .5, Y0 = Math.round(ty) + .5;
        c.strokeStyle = rgba(C.answer, .85); c.lineWidth = 1; c.lineCap = 'butt'; c.beginPath();
        for (const [ex, ey] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(X0 + ex * (bw - k), Y0 + ey * bw); c.lineTo(X0 + ex * bw, Y0 + ey * bw); c.lineTo(X0 + ex * bw, Y0 + ey * (bw - k)); }
        c.stroke(); c.lineCap = 'round';
      }
    }
    c.restore();
    frameRect(c, R, C); tag(c, raw ? 'CAMERA' : 'RESIDUAL', R, Lay.m, C);
  }
}
