import { grade, category } from './palette.js';
// HALO correcting its own zero-shot mistakes, from real data: the paper's case study (Shoaib, right-pocket phone,
// every unlabelled data sample in the memory bank). Each dot is one data sample at its t-SNE position (display only),
// coloured by the activity HALO names now: filled when right, a hollow ring when wrong. The picture steps through zero-shot
// and three Memory Bank Refinement passes; weights never change. Zero-shot calls walking downstairs "upstairs";
// the passes give that cluster back its own colour.
import { rod } from './gravity.js';
const SHOW_COUNTS = true; // Alex has not cleared paper numbers for the site yet: when true, the misclassified count shows beside the steps.

const TAU = Math.PI * 2;
const cl = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const mix = (p, q, k) => [Math.round(p[0] + (q[0] - p[0]) * k), Math.round(p[1] + (q[1] - p[1]) * k), Math.round(p[2] + (q[2] - p[2]) * k)];
const MONO = '"JetBrains Mono", ui-monospace, monospace', SANS = '"Helvetica Neue", Inter, Arial, sans-serif'; // sans for the count: lining figures
const WHITE = [255, 255, 255], GROUND = [30, 34, 36];

/* ── Colour strings cached per colour array and alpha step ── */
const SC = new WeakMap();
function col(rgb, a) { const i = Math.round(cl(a) * 100); let r = SC.get(rgb); if (!r) { r = new Array(101); SC.set(rgb, r); } return r[i] ?? (r[i] = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${i / 100})`); }

/* ── One muted hue per activity, near the candidate hues in worn.js. Stairs up and down sit far apart on purpose. ── */
// cycling, jogging, sitting, standing, walking, walking downstairs, walking upstairs
const BASE = [[232, 128, 122], [236, 204, 102], [198, 174, 146], [146, 166, 188], [104, 166, 240], [84, 208, 166], [206, 128, 224]].map(category);
const DOT = BASE.map((b) => mix(b, GROUND, .2)), LIT = BASE.map((b) => mix(b, WHITE, .3)), RING = BASE.map((b) => mix(b, WHITE, .1));
const TAGS = ['Cycling', 'Jogging', 'Sitting', 'Standing', 'Walking', 'Downstairs', 'Upstairs'];
const STEPS = ['Zero-shot', 'Pass 1', 'Pass 2', 'Pass 3'];

/* ── Data: fetched on import; nothing draws until it arrives ── */
let D = null;
export const ready = fetch(new URL('./stairs.json', import.meta.url)).then((r) => r.json()).then((j) => {
  const n = j.n, X = new Float32Array(n), Y = new Float32Array(n), T = new Uint8Array(n), P = j.pred.map(() => new Uint8Array(n));
  for (let i = 0; i < n; i++) { X[i] = j.x[i] / 1000; Y[i] = j.y[i] / 1000; T[i] = +j.truth[i]; for (let s = 0; s < P.length; s++) P[s][i] = +j.pred[s][i]; }
  const wrong = P.map((p) => { let w = 0; for (let i = 0; i < n; i++) if (p[i] !== T[i]) w++; return w; });
  // For each step change, the samples whose name changes; the rest stay in a cached layer.
  // (A sample can only turn right or wrong by changing name, so these also cover every ring that fills or empties.)
  const moves = P.map((p, s) => { const q = P[(s + 1) % P.length], m = []; for (let i = 0; i < n; i++) if (p[i] !== q[i]) m.push(i); return Int32Array.from(m); });
  const skip = moves.map((m) => { const k = new Uint8Array(n); for (const i of m) k[i] = 1; return k; });
  D = { n, X, Y, T, P, wrong, moves, skip, aspect: j.aspect };
}).catch((e) => console.warn('stairs:', e.message));

/* ── Timing: hold each step, then recolour with a gentle left-to-right sweep ── */
const HOLD = 2.5, XF = .8, STEP = HOLD + XF, CYCLE = STEP * 4, SWEEP = .3;
const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (u) => u * u * (3 - 2 * u);

/* ── Layout, worked out once per plate size ── */
let L = null;
function tag(c, text, x, y, size, a, rgb, align = 'left', ls = .12) { c.font = `500 ${size}px ${MONO}`; c.letterSpacing = ls + 'em'; c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillStyle = col(rgb, a); c.fillText(text.toUpperCase(), x, y); c.letterSpacing = '0px'; c.textAlign = 'left'; }
function measure(c, text, size, ls = .12) { c.font = `500 ${size}px ${MONO}`; c.letterSpacing = ls + 'em'; const w = c.measureText(text.toUpperCase()).width; c.letterSpacing = '0px'; return w; }

function layout(c, w, h) {
  const phone = Math.min(w, h * 1.4) < 560, sz = phone ? 12.5 : 11, cap = Math.round(sz * .74);
  const m = cl(Math.min(w, h) * .055, 16, 44), iw = w - 2 * m, ih = h - 2 * m, g = cl(Math.min(iw, ih) * .045, 14, 28);
  const r = cl(Math.min(iw, ih) * .0058, phone ? 2.1 : 1.8, 3.2), ring = r + .7, pad = ring + 1;
  const A = D.aspect, STRETCH = 1.7; // t-SNE is display only, so the cloud may widen a little to fill the plate
  const stepW = Math.max(...STEPS.map((s) => measure(c, s, sz))), countFs = Math.round(cl(Math.min(w, h) * .085, 34, 64));
  const colMin = Math.max(stepW + sz * 2.4, SHOW_COUNTS ? countFs * 1.9 : 0);
  let S, steps = [], stepLs = .12, count = null, frozen = null, side = iw - (ih * A * STRETCH) - g;
  if (side >= colMin) {
    // A column beside the cloud: the steps from its top edge, the frozen weights on its bottom edge.
    const cw = Math.max(colMin, Math.min(side, colMin + sz * 6));
    S = { x: m + cw + g, y: m, w: iw - cw - g, h: ih };
    const row = Math.round(sz * 2.5), tk = Math.round(sz * 1.4);
    STEPS.forEach((s, i) => steps.push({ tick: [m, m + i * row + cap / 2 - 1, tk, 2], label: [m + tk + sz * .8, m + i * row + cap], al: 'left' }));
    if (SHOW_COUNTS) count = { x: m, y: m + 4 * row + sz * .6 + countFs * .74, fs: countFs, tagY: m + 4 * row + sz * .6 + countFs * .74 + sz * 2.3 };
    frozen = { x: m, y: m + ih, fixed: true };
  } else {
    // A row over the cloud: four equal ticks spanning its width, each with its name below.
    const rowH = cap + 10 + 2, gap = Math.round(sz * .9), fits = (sw) => { const seg = (sw - gap * 3) / 4; for (const ls of [.12, .08, .04, 0]) if (Math.max(...STEPS.map((s) => measure(c, s, sz, ls))) <= seg - gap * .5) return ls; return -1; };
    // The count sits at the right end of the row; where the names would no longer fit beside it, it takes its own line under the row.
    let beside = SHOW_COUNTS && fits(iw - countFs * 1.7 - g) >= 0;
    const sw = beside ? iw - countFs * 1.7 - g : iw, seg = (sw - gap * 3) / 4;
    // Each name keeps clear of the next tick: tighter letter spacing first, before anything else gives.
    stepLs = Math.max(0, fits(sw));
    STEPS.forEach((s, i) => { const x = m + i * (seg + gap); steps.push({ tick: [x, m, seg, 2], label: [x, m + 2 + 10 + cap], al: 'left' }); });
    let top = m + rowH;
    if (SHOW_COUNTS && beside) { count = { x: m + iw, y: m + countFs * .74, fs: countFs, align: 'right', tagY: null }; top = Math.max(top, m + countFs * .8); }
    else if (SHOW_COUNTS) { count = { x: m + iw, y: top + g * .8 + countFs * .74, fs: countFs, align: 'right', tagY: null }; top += g * .8 + countFs * .8; }
    S = { x: m, y: top + g, w: iw, h: 0 }; S.h = m + ih - S.y;
  }
  // Fit the cloud: it touches the box on its long side, and widens at most STRETCH times its own shape.
  let fw = S.w - 2 * pad, fh = S.h - 2 * pad;
  if (fw / fh > A * STRETCH) fw = fh * A * STRETCH; else if (fw / fh < A / STRETCH) fh = fw / A * STRETCH;
  const ox = S.x + S.w - pad - fw, oy = S.y + pad + (S.h - 2 * pad - fh) / 2; // flush with the far edge, so the gutter to the steps stays even
  const n = D.n, PX = new Float32Array(n), PY = new Float32Array(n);
  for (let i = 0; i < n; i++) { PX[i] = ox + D.X[i] * fw; PY[i] = oy + D.Y[i] * fh; }
  // A coarse map of where dots are, so names land in clear space.
  const cell = 4, gw = Math.ceil(w / cell), gh = Math.ceil(h / cell), occ = new Uint8Array(gw * gh);
  const mark = (x0, y0, x1, y1, v = 1) => { for (let gy = Math.max(0, Math.floor(y0 / cell)); gy <= Math.min(gh - 1, Math.floor(y1 / cell)); gy++) for (let gx = Math.max(0, Math.floor(x0 / cell)); gx <= Math.min(gw - 1, Math.floor(x1 / cell)); gx++) occ[gy * gw + gx] = Math.min(255, occ[gy * gw + gx] + v); };
  for (let i = 0; i < n; i++) mark(PX[i] - ring, PY[i] - ring, PX[i] + ring, PY[i] + ring);
  const cost = (x0, y0, x1, y1) => { let s = 0; for (let gy = Math.max(0, Math.floor(y0 / cell)); gy <= Math.min(gh - 1, Math.floor(y1 / cell)); gy++) for (let gx = Math.max(0, Math.floor(x0 / cell)); gx <= Math.min(gw - 1, Math.floor(x1 / cell)); gx++) s += occ[gy * gw + gx]; return s; };
  const placed = [], free = (b) => placed.every((q) => b[2] + 6 < q[0] || q[2] + 6 < b[0] || b[3] + 5 < q[1] || q[3] + 5 < b[1]);
  const inBox = (b) => b[0] >= S.x && b[2] <= S.x + S.w && b[1] >= S.y && b[3] <= S.y + S.h;
  // Frozen weights: a small lock and tag. In a column it sits on the bottom edge; over the cloud it needs a clear corner, or it is left out.
  const fzText = 'Weights frozen', fzW = measure(c, fzText, sz) + sz * 1.5;
  if (frozen) placed.push([frozen.x, frozen.y - cap, frozen.x + fzW, frozen.y]);
  else for (const [x, y] of [[S.x, S.y + S.h], [S.x + S.w - fzW, S.y + S.h]]) { const b = [x, y - cap - 2, x + fzW, y + 2]; if (cost(...b) === 0) { frozen = { x, y }; placed.push(b); break; } }
  // Names: each activity's main island (around its densest sample), then the clearest nearby spot.
  const tags = [], R0 = Math.min(fw, fh) * .05;
  for (const a of [5, 6, 4, 1, 0, 2, 3]) {
    const idx = []; for (let i = 0; i < n; i++) if (D.T[i] === a) idx.push(i);
    let best = idx[0], bc = -1;
    for (const i of idx) { let k = 0; for (const j of idx) if ((PX[i] - PX[j]) ** 2 + (PY[i] - PY[j]) ** 2 < R0 * R0) k++; if (k > bc) { bc = k; best = i; } }
    // Grow the island from the peak through close neighbours.
    const seen = new Uint8Array(n), q = [best], R1 = R0; seen[best] = 1;
    for (let h2 = 0; h2 < q.length; h2++) { const i = q[h2]; for (const j of idx) if (!seen[j] && (PX[i] - PX[j]) ** 2 + (PY[i] - PY[j]) ** 2 < R1 * R1) { seen[j] = 1; q.push(j); } }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, sx = 0, sy = 0;
    for (const i of q) { x0 = Math.min(x0, PX[i]); x1 = Math.max(x1, PX[i]); y0 = Math.min(y0, PY[i]); y1 = Math.max(y1, PY[i]); sx += PX[i]; sy += PY[i]; }
    const cx = sx / q.length, cy = sy / q.length, tw = measure(c, TAGS[a], sz), off = ring + Math.round(sz * .7);
    let pick = null, pc = Infinity;
    // A name must not sit between two clusters, so other activities' dots close by count against a spot.
    // It must also sit clearly nearer its own island than any other activity's dot.
    const gap = (b, i) => Math.hypot(Math.max(b[0] - PX[i], 0, PX[i] - b[2]), Math.max(b[1] - PY[i], 0, PY[i] - b[3]));
    const near = (b, e) => { let k = 0, own = Infinity, other = Infinity; for (const i of q) own = Math.min(own, gap(b, i));
      for (let i = 0; i < n; i++) if (D.T[i] !== a) { if (PX[i] > b[0] - e && PX[i] < b[2] + e && PY[i] > b[1] - e && PY[i] < b[3] + e) k++; other = Math.min(other, gap(b, i)); }
      return k + (other < own * 1.6 + sz ? 15 : 0); };
    // Two names side by side read as one label, so a spot level with another name and close to it is avoided too.
    const level = (b) => placed.reduce((k, q) => k + (Math.abs(b[3] - q[3]) < cap * 3.2 && b[0] < q[2] + sz * 5 && q[0] < b[2] + sz * 5 ? 40 : 0), 0);
    const tryAt = (x, y, bias) => { const b = [x, y - cap, x + tw, y]; if (!inBox(b) || !free(b)) return; const s = cost(b[0] - 2, b[1] - 3, b[2] + 2, b[3] + 3) * 3 + near(b, sz * 1.8) * 2 + level(b) + bias + Math.hypot(x + tw / 2 - cx, y - cap / 2 - cy) * .08; if (s < pc) { pc = s; pick = b; } };
    for (const dx of [0, -.3, .3, -.6, .6]) { tryAt(cx - tw / 2 + dx * tw, y0 - off, 0); tryAt(cx - tw / 2 + dx * tw, y1 + off + cap, 2); }
    for (const dy of [0, -.3, .3]) { tryAt(x1 + off, cy + cap / 2 + dy * (y1 - y0), 8); tryAt(x0 - off - tw, cy + cap / 2 + dy * (y1 - y0), 8); }
    if (pick) { placed.push(pick); tags.push({ a, x: pick[0], y: pick[3] }); }
  }
  const delay = new Float32Array(n); for (let i = 0; i < n; i++) delay[i] = D.X[i] * SWEEP;
  return { key: `${w}x${h}|${document.fonts?.status}`, sz, cap, r, ring, PX, PY, delay, steps, stepLs, count, frozen, tags, S };
}

/* ── Mixed colours (dot, ring) for a sample changing name, in 20 steps ── */
const PAIR = new Map();
function pairCol(a, b, k) { const key = a * 8 + b; let p = PAIR.get(key); if (!p) { p = []; for (let i = 0; i <= 20; i++) p.push([mix(DOT[a], DOT[b], i / 20), mix(RING[a], RING[b], i / 20)]); PAIR.set(key, p); } return p[Math.round(k * 20)]; }

function lock(c, x, y, s, a, rgb) {
  // A padlock, its foot on y: body and shackle.
  c.strokeStyle = col(rgb, a); c.lineWidth = 1.1;
  const bw = s * .78, bh = s * .56, bx = x, by = y - bh;
  c.strokeRect(bx + .5, by + .5, bw - 1, bh - 1);
  c.beginPath(); c.moveTo(bx + bw * .22, by); c.lineTo(bx + bw * .22, by - s * .2); c.arc(bx + bw / 2, by - s * .2, bw * .28, Math.PI, 0); c.lineTo(bx + bw * .78, by); c.stroke();
}

// Named rightly: a filled dot. Named wrongly: a hollow ring in the colour it is given. One path per colour and kind.
let LAYER = null, LAYER_KEY = '';
function steady(c, w, h, s, moving) {
  const d = c.getTransform().a || 1, key = `${L.key}|${d}|${s}|${moving}`;
  if (LAYER && LAYER_KEY === key) return LAYER;
  const W = Math.round(w * d), H = Math.round(h * d);
  if (!LAYER) LAYER = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : document.createElement('canvas');
  if (LAYER.width !== W || LAYER.height !== H) { LAYER.width = W; LAYER.height = H; }
  const g = LAYER.getContext('2d'), { PX, PY, r, ring } = L, n = D.n, from = D.P[s], T = D.T, skip = moving ? D.skip[s] : null;
  g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); g.lineWidth = Math.max(1, r * .42);
  for (let a = 0; a < 7; a++) {
    g.beginPath(); let anyF = false;
    for (let i = 0; i < n; i++) { if (from[i] !== a || from[i] !== T[i] || (skip && skip[i])) continue; g.moveTo(PX[i] + r, PY[i]); g.arc(PX[i], PY[i], r, 0, TAU); anyF = true; }
    if (anyF) { g.fillStyle = col(DOT[a], .88); g.fill(); }
    g.beginPath(); let anyS = false;
    for (let i = 0; i < n; i++) { if (from[i] !== a || from[i] === T[i] || (skip && skip[i])) continue; g.moveTo(PX[i] + ring, PY[i]); g.arc(PX[i], PY[i], ring, 0, TAU); anyS = true; }
    if (anyS) { g.strokeStyle = col(RING[a], .95); g.stroke(); }
  }
  LAYER_KEY = key; return LAYER;
}

// Same picture inside and outside a lens (inLens is part of the shared painter contract).
export function stairs(c, w, h, t, inLens, C) {
  if (!D || w < 80 || h < 80) return;
  const key = `${w}x${h}|${document.fonts?.status}`;
  if (!L || L.key !== key) L = layout(c, w, h);
  const { PX, PY, r, ring, sz, cap, delay } = L, n = D.n, ink = C.ink;
  // Where in the loop: step s held, or moving to the next with linear progress u.
  let s = 3, u = 0, hold = 1;
  if (!still) { const v = ((t % CYCLE) + CYCLE) % CYCLE; s = Math.floor(v / STEP); const e = v - s * STEP; hold = e / HOLD; u = e < HOLD ? 0 : (e - HOLD) / XF; }
  const nx = (s + 1) % 4, from = D.P[s], to = D.P[nx], reset = s === 3, moving = u > 0;
  // Back to zero-shot the loop dims for a moment instead of sweeping, so it reads as a restart, not a step.
  const dip = moving && reset ? 1 - .7 * Math.sin(Math.PI * u) : 1;
  const kOf = (i) => (reset ? ease(u) : ease(cl((u - delay[i]) / (1 - SWEEP))));
  const T = D.T, aDot = .88, aRing = .95;
  // Dots that keep their name through this moment are drawn once into a cached layer; only the changing ones draw every frame.
  c.globalAlpha = dip; c.drawImage(steady(c, w, h, s, moving), 0, 0, w, h);
  if (moving) {
    const mv = D.moves[s]; c.lineWidth = Math.max(1, r * .42);
    for (let j = 0; j < mv.length; j++) {
      const i = mv[j], k = kOf(i), wr = (from[i] !== T[i] ? 1 - k : 0) + (to[i] !== T[i] ? k : 0), [rgb, lit] = pairCol(from[i], to[i], k);
      if (wr < .98) { c.fillStyle = col(rgb, aDot * (1 - wr)); c.beginPath(); c.arc(PX[i], PY[i], r, 0, TAU); c.fill(); }
      if (wr > .02) { c.strokeStyle = col(lit, aRing * wr); c.beginPath(); c.arc(PX[i], PY[i], ring, 0, TAU); c.stroke(); }
    }
  }
  c.globalAlpha = 1;
  // The recolouring front is a line of mass crossing the cloud.
  if (moving && !reset) { const x = w * (.02 + .96 * u); c.fillStyle = `rgba(165,228,214,${(.6 * Math.min(1, u / .12, (1 - u) / .12)).toFixed(3)})`; c.fillRect(x - .5, h * .2, 1, h * .73); rod(x, h * .2, x, h * .93, 1.1, Math.min(56, w * .1), Math.min(1, u / .12, (1 - u) / .12)); }
  // Names of the activities, in their own colour, so a cluster wearing another's colour shows it.
  for (const g of L.tags) tag(c, TAGS[g.a], g.x, g.y, sz, .82, LIT[g.a]);
  // The steps: a quiet tick each, the current one filling while it holds, like the bars on the contents page.
  for (let i = 0; i < 4; i++) {
    const st = L.steps[i], [x, y, tw, th] = st.tick, on = i === s ? 1 - ease(u) : i === nx ? ease(u) : 0;
    c.fillStyle = col(ink, .14); c.fillRect(x, y, tw, th);
    const fill = i === s ? (moving ? 1 : still ? 1 : cl(hold)) : 0;
    if (fill > 0) { c.fillStyle = col(ink, .7 * on); c.fillRect(x, y, tw * fill, th); }
    tag(c, STEPS[i], st.label[0], st.label[1], sz, .3 + .5 * on, ink, 'left', L.stepLs);
  }
  if (L.frozen) { const f = L.frozen; lock(c, f.x, f.y, cap * 1.25, .4, ink); tag(c, 'Weights frozen', f.x + sz * 1.5, f.y, sz, .3, ink); }
  if (SHOW_COUNTS && L.count) {
    const q = L.count, v = Math.round(D.wrong[s] + (D.wrong[nx] - D.wrong[s]) * ease(u));
    c.font = `300 ${q.fs}px ${SANS}`; c.textAlign = q.align ?? 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = col(ink, .85); c.fillText(String(v), q.x, q.y); c.textAlign = 'left';
    if (q.tagY) tag(c, 'Misclassified', q.x, q.tagY, sz, .3, ink);
  }
}
