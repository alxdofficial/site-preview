// How the editing agent works, drawn as a calm flow on the public-domain film "A Trip to the Moon" (Méliès, 1902).
// Once per video: the footage is indexed and yields a short overview. Then the editing loop: plan, ask or search the
// footage for a timestamped clip, update the four running notes, plan again. The person can drop a note in at any time.
// Output: narration, music and a 9:16 crop feed an editable timeline.
// Painter signature matches the others: (c, w, h, t, inLens, C). There is no lens on this picture, so `inLens` is ignored.
import { rod } from './gravity.js';
const TAU = Math.PI * 2;
const cl = (x) => Math.min(1, Math.max(0, x)), ease = (x) => 1 - (1 - cl(x)) ** 3, io = (x) => { x = cl(x); return x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; };
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rnd = (i, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const rgba = ([r, g, b], a) => `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`;
const DIM = [169, 173, 176];
const MONO = '"JetBrains Mono", ui-monospace, monospace';
const still = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ── Footage: frames from the film, loaded once ── */
const NAMES = ['assembly', 'workshop', 'loading', 'cannon', 'send-off', 'moon-face', 'landing', 'selenites', 'king', 'caves', 'fall', 'snow', 'approach'];
const IMG = {};
if (typeof Image !== 'undefined') for (const n of NAMES) {
  const im = new Image(); im.decoding = 'async';
  // When a frame arrives, ask for a repaint (matters when motion is reduced and the picture is drawn once).
  im.onload = () => window.mock?.plates?.forEach((p) => { if (p.kind === 'loop') p.dirty = true; });
  im.src = new URL(`./film/${n}.jpg`, import.meta.url).href; IMG[n] = im;
}
const ok = (n) => IMG[n] && IMG[n].complete && IMG[n].naturalWidth > 0;
// A frame cropped to fill a box, inset a little to lose the film's black edges. `pan` slides a narrow crop sideways.
function frame(c, n, x, y, w, h, a, pan = .5) {
  if (w < 1 || h < 1 || a <= 0) return; c.globalAlpha = a;
  if (!ok(n)) { c.fillStyle = 'rgba(252,250,245,.05)'; c.fillRect(x, y, w, h); return; }
  const im = IMG[n], W = im.naturalWidth, H = im.naturalHeight, ins = .05, fw = W * (1 - 2 * ins), fh = H * (1 - 2 * ins), ar = w / h;
  let sw, sh; if (ar > fw / fh) { sw = fw; sh = fw / ar; } else { sh = fh; sw = fh * ar; }
  c.drawImage(im, W * ins + (fw - sw) * pan, H * ins + (fh - sh) / 2, sw, sh, x, y, w, h);
}

/* ── The script. One loop is 10 s. ── */
const LOOP = 10, IDX = [.15, 1.45], OV = .7, FEED = 1.5, END = 9.72, EXPORT = 9.1;
// Each lap: hold at PLAN, travel, reach back into the footage, travel, update the notes, travel home.
const LAPS = [
  { t0: 1.65, hold: .25, clip: 'cannon', ts: '0:41', tabs: [0], place: [0, 1], src: -1 },
  { t0: 4.0, hold: .65, clip: 'selenites', ts: '9:02', tabs: [1], place: [2, 3], src: 0 },
  { t0: 6.75, hold: .25, clip: 'king', ts: '9:40', tabs: [2, 3], place: [4], src: 1 },
];
for (const l of LAPS) { l.fire = l.t0 + l.hold + 1.5; l.end = l.t0 + l.hold + 2.1; }
const NOTE = [3.5, 4.0, 4.5, 4.75]; // drop starts, lands on PLAN, merges, gone
const TABS = ['FOOTAGE', 'BRIEF', 'PLAN', 'TIMELINE'];
// When each running note gains a line: the overview lands in FOOTAGE, then each UPDATE NOTES.
const TAB_AT = [[FEED + .3], [], [], []];
for (const l of LAPS) l.tabs.forEach((i, k) => TAB_AT[i].push(l.fire + .3 + k * .25));
// Timeline clips, in order, with their share of the length; and when the plan places each one.
const CLIPS = [['assembly', .17], ['cannon', .23], ['moon-face', .2], ['selenites', .22], ['king', .18]];
const PLACE = []; for (const l of LAPS) l.place.forEach((j, k) => { PLACE[j] = l.fire + .3 + k * .15; });
const SRC = ['NARRATION', 'MUSIC', '9:16'], SRC_AT = [LAPS[1].fire + .3, LAPS[2].fire + .3, EXPORT];
// Where the token is resting, as windows per node: [start, end].
const AT = [[], [], []];
AT[0].push([1.45, LAPS[0].t0]); for (const l of LAPS) { AT[0].push([l.t0, l.t0 + l.hold]); AT[1].push([l.t0 + l.hold + .4, l.t0 + l.hold + 1.1]); AT[2].push([l.fire, l.fire + .2]); } AT[0].push([LAPS[2].end, END]);

function where(s) {
  for (const l of LAPS) {
    let u = s - l.t0; if (u < 0 || u >= l.end - l.t0) continue;
    if (u < l.hold) return { node: 0, lap: l }; u -= l.hold;
    if (u < .4) return { arc: 0, k: io(u / .4), lap: l }; u -= .4;
    if (u < .7) return { node: 1, reach: u / .7, lap: l }; u -= .7;
    if (u < .4) return { arc: 1, k: io(u / .4), lap: l }; u -= .4;
    if (u < .2) return { node: 2, lap: l }; u -= .2;
    return { arc: 2, k: io(u / .4), lap: l };
  }
  return { node: 0, idle: true };
}
const win = (s, [a, b], fi = .12, fo = .35) => cl((s - a + fi) / fi) * cl((b + fo - s) / fo);

/* ── Text ── */
function setFont(c, size, weight = 400, ls = 0) { c.font = `${weight} ${size}px ${MONO}`; c.letterSpacing = ls.toFixed(2) + 'px'; }
function measure(c, text, size, weight, ls) { setFont(c, size, weight, ls); return c.measureText(text).width - ls; }

/* ── Layout per shape, cached ── */
let LK = '', LC = null;
if (typeof document !== 'undefined' && document.fonts) document.fonts.addEventListener('loadingdone', () => { LK = ''; });

function nodeBoxes(c, L, labels) {
  const { fn, lsN } = L, px = Math.round(fn * .95), py = Math.round(fn * .6), lh = Math.round(fn * 1.4);
  return labels.map((lines) => { const w = Math.ceil(Math.max(...lines.map((t) => measure(c, t, fn, 500, lsN)))) + px * 2; return { lines, w, h: lines.length * lh + py * 2 - Math.round(fn * .35), lh }; });
}
// The exits of a node box along the circle: how far round from the node's angle before the circle leaves the box.
function arcs(L) {
  const { cx, cy, r, nodes } = L.loop, th = [-Math.PI / 2, -Math.PI / 2 - TAU / 3, -Math.PI / 2 - 2 * TAU / 3];
  const out = (b, a) => { const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a); return x < b.x - 4 || x > b.x + b.w + 4 || y < b.y - 4 || y > b.y + b.h + 4; };
  const gap = (b, a, dir) => { let d = 0; while (d < 1.4 && !out(b, a + dir * d)) d += .006; return d; };
  nodes.forEach((n, i) => { n.th = th[i]; n.lo = gap(n, th[i], -1); n.hi = gap(n, th[i], 1); });
  // Travel is anticlockwise on screen: the angle falls from one node to the next.
  L.loop.arcs = nodes.map((n, i) => { const m = nodes[(i + 1) % 3], end = (i === 2 ? m.th - TAU : m.th) + m.hi; return { a0: n.th - n.lo, a1: end }; });
}

function layout(c, w, h) {
  const key = `${w}x${h}`; if (key === LK) return LC;
  const L = w >= 640 && w / h >= 1.2 ? wide(c, w, h) : tall(c, w, h);
  arcs(L); LK = key; LC = L; return L;
}

function placeFrames(L, x, y, fw, fh, rows, cols, gi, slots, pool) {
  const out = []; let k = 0;
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    const hit = Object.entries(slots).find(([, [rr, qq]]) => rr === r && qq === q), n = hit ? hit[0] : pool[k++ % pool.length];
    out.push({ n, x: x + q * (fw + gi), y: y + r * (fh + gi), w: fw, h: fh, r, q });
  }
  L.frames = out; L.by = Object.fromEntries(out.map((f) => [f.n, f]));
}
function noteBox(c, L) { const w = Math.ceil(measure(c, 'YOUR NOTE', L.fs, 500, L.lsT)) + Math.round(L.fs * 2.6), h = Math.round(L.fs * 2.3); return { w, h }; }
function tabCards(L, x, y, w, h, vertical) {
  const { gi } = L; L.tabs = TABS.map((name, i) => vertical
    ? { name, x, y: y + i * ((h - 3 * gi) / 4 + gi), w, h: (h - 3 * gi) / 4 }
    : { name, x: x + i * ((w - 3 * gi) / 4 + gi), y, w: (w - 3 * gi) / 4, h });
  for (const [i, t] of L.tabs.entries()) {
    const ly = t.y + L.ip + L.fs, step = Math.max(6, L.fs * 1.15), bh = Math.max(2, Math.round(L.fs * .3)), top = ly + Math.round(L.fs * .75);
    const n = Math.max(1, Math.floor((t.y + t.h - L.ip * .8 - top) / step + .3));
    t.ly = ly; t.lines = Array.from({ length: Math.min(6, n) }, (_, j) => ({ x: t.x + L.ip, y: top + j * step, w: (t.w - L.ip * 2) * (.38 + .5 * rnd(i + 3, j)), h: bh }));
    t.base = Math.min(3, Math.max(1, t.lines.length - 2));
  }
}
function overview(L, x, y, w, h) {
  const bh = Math.max(2.5, Math.round(L.fs * .34)), top = y + L.ip + L.fs + Math.round(L.fs * .8), room = y + h - L.ip - top;
  const n = clamp(Math.floor(room / (L.fs * 1.25) + .3), 2, 5), step = clamp(room / n, L.fs * 1.2, L.fs * 2), W = [.92, .74, .86, .58, .7];
  L.ov = { x, y, w, h, ly: y + L.ip + L.fs, bars: Array.from({ length: n }, (_, j) => ({ x: x + L.ip, y: top + j * step, w: (w - 2 * L.ip) * W[j], h: bh })) };
}
function indexBox(c, L, x, y, w, h, n) {
  const lw = measure(c, 'INDEX', L.fs, 400, L.lsT), across = w > h * 2.2, cells = [];
  if (across) { const x0 = x + L.ip * 2 + lw + L.ip, cw = (x + w - L.ip - x0 - (n - 1) * 3) / n, ch = Math.round(h * .3); for (let j = 0; j < n; j++) cells.push({ x: x0 + j * (cw + 3), y: y + (h - ch) / 2, w: cw, h: ch }); }
  else { const y0 = y + L.ip + L.fs + L.ip, ch = Math.min(5, (y + h - L.ip - y0 - (n - 1) * 3) / n), sp = (y + h - L.ip - y0 - n * ch) / Math.max(1, n - 1); for (let j = 0; j < n; j++) cells.push({ x: x + L.ip, y: y0 + j * (ch + sp), w: w - 2 * L.ip, h: ch }); }
  L.idx = { x, y, w, h, across, cells, lx: across ? x + L.ip * 1.5 : x + L.ip, ly: across ? y + h / 2 + L.fs * .36 : y + L.ip + L.fs };
}
function sources(L, x, y, w, h) {
  const { gi } = L, cw = (w - 2 * gi) / 3; L.src = SRC.map((name, i) => ({ name, x: x + i * (cw + gi), y, w: cw, h }));
}
function timeline(L, x, y, w, h) {
  const { ip, fs } = L, ly = y + ip + fs, ry = ly + Math.round(fs * .7), top = ry + 6, av = y + h - ip - top, gp = Math.max(3, av * .05);
  const h1 = av * .48, h2 = (av - h1 - 2 * gp) / 2;
  L.tl = { x, y, w, h, ly, ry, ix: x + ip, iw: w - 2 * ip, v: [top, h1], n: [top + h1 + gp, h2], m: [top + h1 + gp + h2 + gp, h2] };
}

function wide(c, w, h) {
  const pad = Math.round(clamp(Math.min(w, h) * .042, 16, 30)), g = pad, gi = Math.max(4, Math.round(pad * .26)), ip = Math.max(7, Math.round(gi * 1.7));
  const fs = clamp(w * .0079, 9.5, 11), L = { wide: true, w, h, pad, g, gi, ip, fs, fn: fs + 1, lsT: fs * .12, lsN: (fs + 1) * .08 };
  const inner = w - 2 * pad - 2 * g, aw = Math.round(inner * .27), bw = Math.round(inner * .38), cw = inner - aw - bw;
  const A = { x: pad, w: aw }, B = { x: pad + aw + g, w: bw }, Cc = { x: pad + aw + g + bw + g, w: cw };
  const hy = Math.round(pad + fs), hl = Math.round(hy + fs * .75) + .5, y0 = Math.round(hl + g * .7);
  L.heads = [['ONCE PER VIDEO', A], ['EDITING LOOP', B], ['OUTPUT', Cc]].map(([t, col]) => ({ t, x: col.x, y: hy, w: col.w, ly: hl }));
  const bottom = h - pad, r3 = Math.round(clamp((bottom - y0) * .28, 92, 180)), y3 = bottom - r3, up1 = y3 - g;
  // Footage: three across, three or four down, filling the column edge to edge.
  const idxH = Math.round(fs * 3.1), arr = Math.max(14, Math.round(g * .8)), r2min = idxH + 2 * arr, fw = (aw - 2 * gi) / 3;
  const rows = clamp(Math.floor((up1 - y0 - r2min + gi) / (fw * .7 + gi)), 3, 4);
  const fh = clamp((up1 - y0 - r2min - gi * (rows - 1)) / rows, fw * .45, fw * .8), r1b = Math.round(y0 + rows * fh + gi * (rows - 1));
  placeFrames(L, A.x, y0, fw, fh, rows, 3, gi, { cannon: [0, 2], selenites: [1, 2], king: [2, 2] }, ['assembly', 'workshop', 'loading', 'moon-face', 'landing', 'caves', 'fall', 'snow', 'send-off']);
  const iy = Math.round(r1b + (y3 - r1b - idxH) / 2); indexBox(c, L, A.x, iy, aw, idxH, rows * 3);
  overview(L, A.x, y3, aw, r3); tabCards(L, B.x, y3, bw, r3, false); timeline(L, Cc.x, y3, cw, r3); sources(L, Cc.x, y0, cw, r1b - y0);
  // The loop: PLAN on top, ASK / SEARCH lower left (towards the footage), UPDATE NOTES lower right (towards the notes).
  const nb = nodeBoxes(c, L, [['PLAN'], ['ASK / SEARCH', 'FOOTAGE'], ['UPDATE NOTES']]), note = noteBox(c, L), m = gi * 2;
  const top = y0 + note.h * 2.3, hmax = Math.max(nb[1].h, nb[2].h);
  const lo = up1 - 4, rV = Math.min((lo - top - nb[0].h / 2) / 2, (lo - top - nb[0].h / 2 - hmax / 2) / 1.5), rH = (bw - 2 * m - nb[1].w / 2 - nb[2].w / 2) / 1.732, r = Math.round(Math.min(rV * .94, rH * .9));
  const cx = B.x + m + nb[1].w / 2 + .866 * r + (bw - 2 * m - 1.732 * r - nb[1].w / 2 - nb[2].w / 2) / 2;
  const below = Math.max(r, .5 * r + hmax / 2), cy = top + nb[0].h / 2 + r + (lo - top - nb[0].h / 2 - r - below) / 2;
  L.loop = { cx, cy, r, nodes: nb.map((b, i) => { const a = -Math.PI / 2 - i * TAU / 3, x = cx + r * Math.cos(a), y = cy + r * Math.sin(a); return { ...b, x: Math.round(x - b.w / 2), y: Math.round(y - b.h / 2), cxn: x, cyn: y }; }) };
  const [P, K, U] = L.loop.nodes;
  L.note = { ...note, x: Math.round(cx - note.w / 2), y0: y0, y1: P.y - note.h - 4 };
  // Connectors. Every arrow runs across one gutter or down one row.
  const ym = Math.round(y3 + r3 * .5), ax = A.x + aw / 2, busY = y3 - g / 2, ux = U.x + U.w / 2;
  L.conns = {
    f2i: [[ax, r1b + 3], [ax, iy - 3]], i2o: [[ax, iy + idxH + 3], [ax, y3 - 3]],
    o2t: [[A.x + aw + 3, ym], [B.x - 3, ym]], t2l: [[B.x + bw + 3, ym], [Cc.x - 3, ym]],
    s0: [[L.src[0].x + L.src[0].w / 2, r1b + 3], [L.src[0].x + L.src[0].w / 2, y3 - 3]], s1: [[L.src[1].x + L.src[1].w / 2, r1b + 3], [L.src[1].x + L.src[1].w / 2, y3 - 3]], s2: [[L.src[2].x + L.src[2].w / 2, r1b + 3], [L.src[2].x + L.src[2].w / 2, y3 - 3]],
  };
  L.bus = { trunk: [[ux, U.y + U.h + 3], [ux, busY]], rail: [[L.tabs[0].x + L.tabs[0].w / 2, busY], [L.tabs[3].x + L.tabs[3].w / 2, busY]], stubs: L.tabs.map((t) => [[t.x + t.w / 2, busY], [t.x + t.w / 2, y3 - 3]]) };
  L.bus.paths = L.tabs.map((t) => [[ux, U.y + U.h + 3], [ux, busY], [t.x + t.w / 2, busY], [t.x + t.w / 2, y3 - 3]]);
  // The reach back into the footage: out of ASK / SEARCH, along the gutter, into the frame's right edge.
  const xg = A.x + aw + g / 2, kx = K.x - 3, ky = K.y + K.h / 2;
  L.reach = Object.fromEntries(LAPS.map((l) => { const f = L.by[l.clip]; return [l.clip, [[kx, ky], [xg, ky], [xg, f.y + f.h / 2], [f.x + f.w + 3, f.y + f.h / 2]]]; }));
  return L;
}

function tall(c, w, h) {
  const pad = Math.round(clamp(Math.min(w, h) * .036, 13, 26)), g = Math.round(pad * .9), gi = Math.max(4, Math.round(pad * .3)), ip = Math.max(6, Math.round(gi * 1.5));
  const fs = clamp(w * .028, 10, 11.5), L = { wide: false, w, h, pad, g, gi, ip, fs, fn: fs + .5, lsT: fs * .08, lsN: (fs + .5) * .06 };
  const Lw = Math.round((w - 2 * pad - g) * .64), Rw = w - 2 * pad - g - Lw, Lc = { x: pad, w: Lw }, Rc = { x: pad + Lw + g, w: Rw };
  const hy = Math.round(pad + fs), hl = Math.round(hy + fs * .65) + .5, y0 = Math.round(hl + gi * 2);
  // Band 1: footage, index and overview side by side.
  const idxW = Math.ceil(measure(c, 'INDEX', fs, 400, L.lsT)) + ip * 2, fW = Lw - g - idxW, fw = (fW - 2 * gi) / 3, fh = fw * .72, b1 = Math.round(2 * fh + gi);
  placeFrames(L, pad, y0, fw, fh, 2, 3, gi, { cannon: [1, 0], selenites: [1, 1], king: [1, 2] }, ['assembly', 'moon-face', 'landing']);
  indexBox(c, L, pad + fW + g, y0, idxW, b1, 6); overview(L, Rc.x, y0, Rw, b1);
  // Band 2: the loop on the left, the four notes stacked on the right. Band 3: output.
  const nb = nodeBoxes(c, L, [['PLAN'], ['ASK /', 'SEARCH', 'FOOTAGE'], ['UPDATE', 'NOTES']]), note = noteBox(c, L), hmax = Math.max(nb[1].h, nb[2].h);
  const yB = y0 + b1 + g, hd3 = Math.round(fs * 1.9), srcH = Math.round(fs * 1.5 + ip * 2 + Math.max(14, fs * 1.5)), tlMin = Math.round(clamp(h * .14, 64, 90)), tlMax = Math.round(clamp(h * .22, 90, 170));
  const drop = note.h + Math.round(fs * 1.3), avail = h - pad - tlMin - g - srcH - hd3 - g - yB;
  const busX = Rc.x - g / 2, xl = pad + 9, xr = busX - 6;
  const rV = (avail - drop - nb[0].h / 2 - hmax / 2) / 1.5, rH = (xr - xl - nb[1].w / 2 - nb[2].w / 2) / 1.732, r = Math.round(Math.max(30, Math.min(rV, rH, 150)));
  const need = Math.max(drop + nb[0].h / 2 + 1.5 * r + hmax / 2, 4 * fs * 3.2 + 3 * gi), spare = Math.max(0, avail - need), tlH = Math.min(tlMax, tlMin + spare), b2 = Math.round(need + spare - (tlH - tlMin));
  const cx = xl + nb[1].w / 2 + .866 * r + (xr - xl - 1.732 * r - nb[1].w / 2 - nb[2].w / 2) / 2, cy = yB + drop + nb[0].h / 2 + r + (b2 - need) / 2;
  L.loop = { cx, cy, r, label: true, nodes: nb.map((b, i) => { const a = -Math.PI / 2 - i * TAU / 3, x = cx + r * Math.cos(a), y = cy + r * Math.sin(a); return { ...b, x: Math.round(x - b.w / 2), y: Math.round(y - b.h / 2), cxn: x, cyn: y }; }) };
  const [P, K, U] = L.loop.nodes;
  L.note = { ...note, x: Math.round(cx - note.w / 2), y0: yB + Math.round((cy - r - nb[0].h / 2 - yB) * .1), y1: P.y - note.h - 4 };
  tabCards(L, Rc.x, yB, Rw, b2, true);
  const y3h = yB + b2 + g, ys = y3h + hd3, yt = Math.round(ys + srcH + g);
  L.heads = [{ t: 'ONCE PER VIDEO', x: pad, y: hy, w: w - 2 * pad, ly: hl }, { t: 'OUTPUT', x: pad, y: Math.round(y3h + fs), w: Lw, ly: Math.round(y3h + fs * 1.65) + .5 }];
  sources(L, pad, ys, Lw, srcH); timeline(L, pad, yt, w - 2 * pad, h - pad - yt);
  const ix = L.idx.x, iyc = y0 + b1 / 2, ocx = Rc.x + Rw / 2, t3 = L.tabs[3];
  L.conns = {
    f2i: [[pad + fW + 3, iyc], [ix - 3, iyc]], i2o: [[ix + idxW + 3, iyc], [Rc.x - 3, iyc]],
    o2t: [[ocx, y0 + b1 + 3], [ocx, yB - 3]], t2l: [[ocx, t3.y + t3.h + 3], [ocx, yt - 3]],
    s0: [[L.src[0].x + L.src[0].w / 2, ys + srcH + 3], [L.src[0].x + L.src[0].w / 2, yt - 3]], s1: [[L.src[1].x + L.src[1].w / 2, ys + srcH + 3], [L.src[1].x + L.src[1].w / 2, yt - 3]], s2: [[L.src[2].x + L.src[2].w / 2, ys + srcH + 3], [L.src[2].x + L.src[2].w / 2, yt - 3]],
  };
  const uy = U.y + U.h / 2;
  L.bus = { trunk: [[U.x + U.w + 3, uy], [busX, uy]], rail: [[busX, L.tabs[0].y + L.tabs[0].h / 2], [busX, L.tabs[3].y + L.tabs[3].h / 2]], stubs: L.tabs.map((t) => [[busX, t.y + t.h / 2], [Rc.x - 3, t.y + t.h / 2]]) };
  L.bus.paths = L.tabs.map((t) => [[U.x + U.w + 3, uy], [busX, uy], [busX, t.y + t.h / 2], [Rc.x - 3, t.y + t.h / 2]]);
  // The reach: out of ASK / SEARCH to the left, up beside the loop, along the gap under the footage, up into the frame.
  const xr2 = K.x - 6, yr = y0 + b1 + g / 2, ky = K.y + K.h / 2;
  L.reach = Object.fromEntries(LAPS.map((l) => { const f = L.by[l.clip]; return [l.clip, [[K.x - 3, ky], [xr2, ky], [xr2, yr], [f.x + f.w / 2, yr], [f.x + f.w / 2, f.y + f.h + 3]]]; }));
  return L;
}

/* ── Drawing helpers ── */
function polyLen(p) { let d = 0; for (let i = 1; i < p.length; i++) d += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return d; }
function polyAt(p, d) {
  for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (d <= l || i === p.length - 1) { const k = l ? cl(d / l) : 0; return [lerp(p[i - 1][0], p[i][0], k), lerp(p[i - 1][1], p[i][1], k)]; } d -= l; }
  return p[p.length - 1];
}
// Stroke the part of a polyline between two distances along it.
function polyPart(c, p, d0, d1) {
  c.beginPath(); let acc = 0, on = false;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), s0 = cl((d0 - acc) / l), s1 = cl((d1 - acc) / l);
    if (s1 > s0) { const x0 = lerp(a[0], b[0], s0), y0 = lerp(a[1], b[1], s0); if (!on) { c.moveTo(x0, y0); on = true; } c.lineTo(lerp(a[0], b[0], s1), lerp(a[1], b[1], s1)); }
    acc += l;
  }
  c.stroke();
}
function head(c, p, s = 3.6) {
  const [x, y] = p[p.length - 1], [px, py] = p[p.length - 2], a = Math.atan2(y - py, x - px);
  c.beginPath(); c.moveTo(x, y); c.lineTo(x - s * Math.cos(a) + s * .62 * Math.sin(a), y - s * Math.sin(a) - s * .62 * Math.cos(a)); c.lineTo(x - s * Math.cos(a) - s * .62 * Math.sin(a), y - s * Math.sin(a) + s * .62 * Math.cos(a)); c.closePath(); c.fill();
}
// A connector: always there, faint; lit along its length while something travels it.
function conn(c, p, k, col, base = .26) {
  c.globalAlpha = 1; c.lineWidth = 1; c.strokeStyle = rgba(DIM, base); polyPart(c, p, 0, 1e4); c.fillStyle = rgba(DIM, base + .1); head(c, p);
  if (k > 0 && k < 1.6) { const L = polyLen(p), d = ease(Math.min(1, k)) * L, fade = 1 - cl((k - 1) / .6); c.strokeStyle = rgba(col, .9 * fade); c.lineWidth = 1.4; polyPart(c, p, Math.max(0, d - L * .6), d); if (k >= .95) { c.fillStyle = rgba(col, fade); head(c, p, 4.2); } }
}
function box(c, x, y, w, h, col, a, lw = 1) { c.globalAlpha = 1; c.lineWidth = lw; c.strokeStyle = rgba(col, a); c.strokeRect(Math.round(x) + .5, Math.round(y) + .5, Math.round(w) - 1, Math.round(h) - 1); }
function tag(c, L, text, x, y, col, a, { size = L.fs, weight = 400, align = 'left', ls = L.lsT, max = 0 } = {}) {
  // Too wide for its box: tighten the spacing first, then the size.
  if (max) { let wd = measure(c, text, size, weight, ls); if (wd > max) { ls = 0; wd = measure(c, text, size, weight, 0); if (wd > max) size = Math.max(size * .8, size * max / wd); } }
  setFont(c, size, weight, ls); c.textAlign = align; c.globalAlpha = 1; c.fillStyle = rgba(col, a); c.fillText(text, align === 'center' ? x + ls / 2 : x, y); }

/* ── Painter ── */
export function loop(c, w, h, t, inLens, C) {
  const st = still(), s = st ? 7.785 : ((t % LOOP) + LOOP) % LOOP, L = layout(c, w, h), { fs, ip } = L, ink = C.ink, teal = C.read, org = C.answer;
  const dyn = st ? 1 : 1 - ease((s - END) / (LOOP - END)), pos = st ? { node: 1, reach: .7, lap: LAPS[2] } : where(s);
  const past = (at) => st || s >= at;
  c.save(); c.textBaseline = 'alphabetic'; c.lineCap = 'butt';

  /* Headings: names only, faint, each over its own column with a hairline under it */
  for (const hd of L.heads) { tag(c, L, hd.t, hd.x, hd.y, DIM, .5); c.fillStyle = rgba(DIM, .16); c.fillRect(hd.x, hd.ly, hd.w, 1); }

  /* Once per video: footage, scanned into the index, which yields the overview */
  const scan = st ? 1 : cl((s - IDX[0]) / (IDX[1] - IDX[0])), scanning = !st && s > IDX[0] && s < IDX[1] + .15;
  const fr = L.frames, rows = Math.max(...fr.map((f) => f.r)) + 1;
  const reachK = pos.reach ?? -1, lit = reachK >= 0 ? pos.lap.clip : null, litA = lit ? Math.min(1, (reachK - .22) / .12, (1 - reachK) / .2) : 0;
  for (const f of fr) {
    const ord = (f.r + .5) / rows, done = cl((scan - ord) / .25 + 1);
    let a = lerp(.92, .36, scan >= 1 ? 1 : done > .99 ? 1 : done) ; a = lerp(.92, a, dyn);
    if (f.n === lit) a = lerp(a, 1, cl(litA));
    frame(c, f.n, f.x, f.y, f.w, f.h, a);
    if (f.n === lit && litA > 0) {
      box(c, f.x - 2, f.y - 2, f.w + 4, f.h + 4, teal, litA, 1.5);
      setFont(c, fs, 500, L.lsT); c.textAlign = 'left'; c.globalAlpha = litA; c.lineJoin = 'round'; c.lineWidth = 3; c.strokeStyle = rgba(C.ground, .85); c.strokeText(pos.lap.ts, f.x + 4, f.y + f.h - 4); c.fillStyle = rgba(teal, 1); c.fillText(pos.lap.ts, f.x + 4, f.y + f.h - 4);
    }
  }
  c.globalAlpha = 1;
  if (scanning) {
    const g0 = fr[0], gl = fr[fr.length - 1], gx = g0.x, gw = gl.x + gl.w - g0.x, gy = g0.y, gh = gl.y + gl.h - g0.y, L2 = L.wide ? gy + gh * scan : 0;
    if (L.wide) { const grd = c.createLinearGradient(0, L2 - 26, 0, L2); grd.addColorStop(0, rgba(teal, 0)); grd.addColorStop(1, rgba(teal, .18)); c.fillStyle = grd; c.fillRect(gx, L2 - 26, gw, 26); c.fillStyle = rgba(teal, .9); c.fillRect(gx, L2 - 1, gw, 1.5); }
    else { const y = gy + gh * scan, grd = c.createLinearGradient(0, y - 18, 0, y); grd.addColorStop(0, rgba(teal, 0)); grd.addColorStop(1, rgba(teal, .18)); c.fillStyle = grd; c.fillRect(gx, y - 18, gw, 18); c.fillStyle = rgba(teal, .9); c.fillRect(gx, y - 1, gw, 1.5); }
  }
  if (scanning) { const g0 = fr[0], gl = fr[fr.length - 1], y = g0.y + (gl.y + gl.h - g0.y) * scan; rod(gl.x + gl.w, y, g0.x, y, 1.1, 44, Math.min(1, scan / .1, (1.02 - scan) / .1)); }
  // Index: one cell per frame, filled as the scan passes it.
  const I = L.idx; box(c, I.x, I.y, I.w, I.h, ink, .14);
  tag(c, L, 'INDEX', I.lx, I.ly, scanning ? teal : DIM, scanning ? .9 : .5);
  I.cells.forEach((q, j) => {
    const k = cl((scan - (j + .5) / I.cells.length) / .12 + 1) * dyn;
    c.globalAlpha = 1; c.fillStyle = rgba(ink, .07); c.fillRect(q.x, q.y, q.w, q.h);
    if (k > 0) { c.fillStyle = rgba(teal, (.3 + .35 * rnd(j, 9)) * k); c.fillRect(q.x, q.y, q.w, q.h); }
  });
  const O = L.ov; box(c, O.x, O.y, O.w, O.h, ink, .14); tag(c, L, 'OVERVIEW', O.x + ip, O.ly, DIM, .5);
  O.bars.forEach((b, j) => {
    const k = st ? 1 : ease((s - OV - j * .14) / .4);
    c.globalAlpha = 1; c.fillStyle = rgba(ink, .06); c.fillRect(b.x, b.y, b.w, b.h);
    if (k > 0) { c.fillStyle = rgba(teal, .55 * dyn); c.fillRect(b.x, b.y, b.w * k, b.h); }
  });
  conn(c, L.conns.f2i, scanning ? cl((s - IDX[0]) / .5) : 0, teal);
  conn(c, L.conns.i2o, st ? 0 : (s - OV) / .45, teal);
  conn(c, L.conns.o2t, st ? 0 : (s - FEED) / .3, teal);

  /* The editing loop */
  const { cx, cy, r, nodes, arcs: A } = L.loop;
  c.lineWidth = 1; c.strokeStyle = rgba(ink, .2); c.globalAlpha = 1;
  for (const a of A) { c.beginPath(); c.arc(cx, cy, r, a.a0, a.a1, true); c.stroke(); }
  // A small chevron mid-way on each arc says which way round it goes.
  c.fillStyle = rgba(ink, .32);
  for (const a of A) { const m = (a.a0 + a.a1) / 2, x = cx + r * Math.cos(m), y = cy + r * Math.sin(m), dx = Math.sin(m), dy = -Math.cos(m), s2 = 3.6; c.beginPath(); c.moveTo(x + dx * s2, y + dy * s2); c.lineTo(x - dx * s2 - dy * s2 * .7, y - dy * s2 + dx * s2 * .7); c.lineTo(x - dx * s2 + dy * s2 * .7, y - dy * s2 - dx * s2 * .7); c.closePath(); c.fill(); }
  if (L.loop.label) tag(c, L, 'EDITING LOOP', cx, cy + fs * .35, DIM, .42, { align: 'center' });
  // Nodes: brightest while the token rests in them; ASK / SEARCH reads, so it lights teal.
  const noteK = st ? 1 : win(s, [NOTE[1], NOTE[2]], .1, .3);
  nodes.forEach((n, i) => {
    let a = st ? (i === 1 ? 1 : 0) : Math.max(...AT[i].map((wn) => win(s, wn))) * dyn; if (i === 0 && !st && s < LAPS[0].t0) a *= cl((s - 1.3) / .3);
    const col = i === 1 ? teal : ink, hot = i === 0 ? Math.max(a, noteK) : a;
    c.globalAlpha = 1; if (hot > 0) { c.fillStyle = rgba(col, .07 * hot); c.fillRect(n.x, n.y, n.w, n.h); }
    box(c, n.x, n.y, n.w, n.h, hot > 0 ? col : ink, .3 + .6 * hot);
    n.lines.forEach((ln, j) => tag(c, L, ln, n.x + n.w / 2, n.y + (n.h - n.lines.length * n.lh) / 2 + n.lh * (j + .72), hot > .3 ? col : ink, .72 + .28 * hot, { size: L.fn, weight: 500, align: 'center', ls: L.lsN }));
  });
  // The token, with a short fading trail behind it.
  if (pos.arc != null) {
    const a = A[pos.arc], th = lerp(a.a0, a.a1, pos.k);
    for (let j = 7; j >= 0; j--) { const tj = th + j * .028 * Math.sign(a.a0 - a.a1) * (pos.k > .05 ? 1 : 0); c.globalAlpha = 1; c.fillStyle = rgba(ink, (j ? .35 * (1 - j / 8) : 1) * dyn); c.beginPath(); c.arc(cx + r * Math.cos(tj), cy + r * Math.sin(tj), j ? 2.2 : 3.4, 0, TAU); c.fill(); }
  }

  /* Your note: dropped in from above, it lands on PLAN, which holds, then takes it in */
  if (st || (s > NOTE[0] && s < NOTE[3])) {
    const N = L.note, k = st ? 1 : io((s - NOTE[0]) / (NOTE[1] - NOTE[0])), m = st ? 0 : io((s - NOTE[2]) / (NOTE[3] - NOTE[2]));
    const y = lerp(N.y0, N.y1, k) + m * (N.h * .7), a = (st ? 1 : cl((s - NOTE[0]) / .15)) * (1 - m);
    if (k < 1 && !st) { c.globalAlpha = 1; c.strokeStyle = rgba(ink, .25 * a); c.setLineDash([2, 3]); c.beginPath(); c.moveTo(N.x + N.w / 2, N.y0); c.lineTo(N.x + N.w / 2, y); c.stroke(); c.setLineDash([]); }
    c.globalAlpha = 1; c.fillStyle = rgba(ink, .08 * a); c.fillRect(N.x, y, N.w, N.h); box(c, N.x, y, N.w, N.h, ink, .9 * a);
    const bx = N.x + Math.round(fs * .8), by = y + N.h / 2 - fs * .38; c.fillStyle = rgba(ink, a); c.fillRect(bx, by, 2, fs * .76); c.fillRect(bx + 4, by, 2, fs * .76);
    tag(c, L, 'YOUR NOTE', bx + 4 + Math.round(fs * .8), y + N.h / 2 + fs * .36, ink, a, { weight: 500 });
  }

  /* The four running notes, and the rail UPDATE NOTES writes along */
  const B = L.bus; c.lineWidth = 1; c.strokeStyle = rgba(DIM, .26); c.globalAlpha = 1; polyPart(c, B.trunk, 0, 1e4); polyPart(c, B.rail, 0, 1e4);
  for (const sp of B.stubs) { polyPart(c, sp, 0, 1e4); c.fillStyle = rgba(DIM, .36); head(c, sp, 3.2); }
  L.tabs.forEach((tb, i) => {
    const ats = TAB_AT[i], glow = st ? (i === 2 ? .5 : 0) : Math.max(0, ...ats.map((a) => (s >= a ? Math.max(0, 1 - (s - a) / 1.3) : 0))) * dyn;
    // The pulse along the rail, just before the note lights (not for the overview, which comes in from the side).
    if (!st) for (const a of ats) { const k = (s - (a - .3)) / .3; if (a !== FEED + .3 && k > 0 && k < 1.4) { c.strokeStyle = rgba(teal, .9 * (1 - cl((k - 1) / .4))); c.lineWidth = 1.4; const p = B.paths[i], Lp = polyLen(p), d = ease(Math.min(1, k)) * Lp; polyPart(c, p, Math.max(0, d - 40), d); c.lineWidth = 1; } }
    c.globalAlpha = 1; if (glow > 0) { c.fillStyle = rgba(teal, .06 * glow); c.fillRect(tb.x, tb.y, tb.w, tb.h); }
    box(c, tb.x, tb.y, tb.w, tb.h, glow > 0 ? teal : ink, .14 + .7 * glow);
    tag(c, L, tb.name, tb.x + ip, tb.ly, glow > .05 ? teal : DIM, .55 + .45 * glow, { max: tb.w - 2 * ip });
    const added = st ? ats.length : ats.filter((a) => s >= a).length;
    tb.lines.forEach((ln, j) => {
      const extra = j - tb.base; if (extra >= ats.length) return;
      let k = 1, fa = 1; if (extra >= 0) { if (extra >= added) return; k = st ? 1 : ease((s - ats[extra]) / .45); fa = dyn; }
      c.fillStyle = rgba(ink, .13); if (extra < 0) c.fillRect(ln.x, ln.y, ln.w, ln.h);
      if (k > 0) { c.fillStyle = extra >= 0 ? rgba(teal, (.25 + .5 * glow) * fa) : rgba(teal, .5 * glow); c.fillRect(ln.x, ln.y, ln.w * k, ln.h); }
    });
  });
  conn(c, L.conns.t2l, st ? 0 : Math.max(-1, ...PLACE.map((a) => (s > a - .3 && s < a + .18 ? (s - a + .3) / .3 : -1))), org);

  /* The reach back into the footage, and the clip that comes back */
  if (reachK >= 0) {
    const p = L.reach[pos.lap.clip], Lp = polyLen(p), draw = ease(reachK / .3), fade = 1 - cl((reachK - .82) / .18);
    c.globalAlpha = 1; c.lineWidth = 1.2; c.strokeStyle = rgba(teal, .85 * fade); polyPart(c, p, 0, draw * Lp); if (draw >= 1) { c.fillStyle = rgba(teal, fade); head(c, p, 4); }
    const back = io((reachK - .34) / .5);
    if (reachK > .34 && reachK < .9) {
      const f = L.by[pos.lap.clip], K = nodes[1], tw = Math.max(34, Math.min(f.w * (L.wide ? .62 : .5), 64)), th = tw * .72, a = Math.min(1, (reachK - .34) / .08) * (1 - cl((reachK - .8) / .1));
      const at = (d) => { const q = polyAt(p, d); return [clamp(q[0], tw / 2 + 2, w - tw / 2 - 2), q[1]]; };
      let dEnd = 0; for (; dEnd < Lp; dEnd += 3) { const [qx, qy] = at(dEnd); if (qx + tw / 2 < K.x - 4 || qx - tw / 2 > K.x + K.w + 4 || qy + th / 2 < K.y - 4 || qy - th / 2 > K.y + K.h + 4) break; }
      const [x, y] = at(lerp(Lp, dEnd, back));
      frame(c, pos.lap.clip, x - tw / 2, y - th / 2, tw, th, a); box(c, x - tw / 2, y - th / 2, tw, th, teal, a);
      setFont(c, fs * (tw < 44 ? .78 : .92), 500, tw < 44 ? 0 : L.lsT); c.textAlign = 'left'; c.globalAlpha = a; c.lineJoin = 'round'; c.lineWidth = 3; c.strokeStyle = rgba(C.ground, .85); c.strokeText(pos.lap.ts, x - tw / 2 + 3, y + th / 2 - 3); c.fillStyle = rgba(teal, 1); c.fillText(pos.lap.ts, x - tw / 2 + 3, y + th / 2 - 3);
    }
  }

  /* Output: narration, music and the 9:16 crop feed the editable timeline */
  L.src.forEach((sc, i) => {
    const at = SRC_AT[i], on = (st || s >= at) ? (st ? 1 : ease((s - at) / .3) * dyn) : 0, glow = st ? 0 : (s >= at ? Math.max(0, 1 - (s - at) / 1.4) * dyn : 0);
    box(c, sc.x, sc.y, sc.w, sc.h, glow > 0 ? org : ink, .14 + .7 * glow);
    tag(c, L, sc.name, sc.x + ip, sc.y + ip + fs, on > .5 ? org : DIM, on > .5 ? .55 + .45 * glow : .5, { max: (sc.w > sc.h * 1.25 && i === 2 ? sc.w - sc.h * .6 : sc.w) - 2 * ip });
    const col = on > 0 ? org : ink, al = lerp(.22, .8, on);
    const flat = sc.w > sc.h * 1.25, top = sc.y + ip + fs + ip * .8, ix = sc.x + ip, iw = sc.w - 2 * ip, ih = sc.y + sc.h - ip - top;
    c.globalAlpha = 1;
    if (i === 0) {
      // Narration: bursts of speech, a row or several.
      const rowH = Math.max(12, Math.min(22, fs * 2)), n = clamp(Math.floor(ih / (rowH * 1.6)), 1, 5), y0 = top + (ih - n * rowH * 1.6 + rowH * .6) / 2; c.fillStyle = rgba(col, al);
      for (let rI = 0; rI < n; rI++) { const yc = y0 + rI * rowH * 1.6 + rowH / 2, len = iw * (rI === n - 1 && n > 1 ? .6 : 1); for (let x = 0; x < len; x += 3) { const env = Math.abs(Math.sin(x * .09 + rI * 1.7)) * (rnd(Math.floor(x / 3), rI + 4) * .7 + .3), hh = Math.max(1, env * rowH * .9); c.fillRect(ix + x, yc - hh / 2, 1.6, hh); } }
    } else if (i === 1) {
      // Music: a continuous band, a few voices.
      const rowH = Math.max(12, Math.min(22, fs * 2)), n = clamp(Math.floor(ih / (rowH * 1.6)), 1, 5);
      const y0 = top + (ih - n * rowH * 1.6 + rowH * .6) / 2;
      for (let q = 0; q < n; q++) { const yc = y0 + q * rowH * 1.6 + rowH / 2, ph = q * 1.9 + (st ? 0 : t * .6 * on); c.strokeStyle = rgba(col, al * (1 - q * .07)); c.lineWidth = 1.2; c.beginPath(); for (let x = 0; x <= iw; x += 2) { const y = yc + Math.sin(x * .06 + ph) * rowH * .4 * (.6 + .4 * Math.sin(x * .017 + q)); x ? c.lineTo(ix + x, y) : c.moveTo(ix + x, y); } c.stroke(); }
    } else {
      // 9:16: an upright crop of a landscape frame, sliding to follow the action.
      let ph, pw, px, py; if (flat) { ph = sc.h - 2 * ip; pw = ph * 9 / 16; px = sc.x + sc.w - ip - pw; py = sc.y + ip; } else { ph = Math.min(ih, iw * 16 / 9); pw = ph * 9 / 16; px = sc.x + (sc.w - pw) / 2; py = top + (ih - ph) / 2; }
      frame(c, 'moon-face', px, py, pw, ph, lerp(.4, 1, on), .5 + (st ? 0 : .35 * Math.sin(t * .5)));
      box(c, px, py, pw, ph, on > 0 ? org : ink, lerp(.3, .9, on));
    }
    conn(c, L.conns['s' + i], st ? 0 : (s - at + .3) / .3, org);
  });
  // The timeline: picture with film thumbnails, narration, music; it takes shape as the plan places clips.
  const T = L.tl, ex = st ? 0 : (s >= EXPORT ? ease((s - EXPORT) / .25) * dyn : 0);
  box(c, T.x, T.y, T.w, T.h, ex > 0 ? org : ink, .14 + .7 * ex);
  tag(c, L, 'TIMELINE', T.ix, T.ly, ex > 0 ? org : DIM, .5 + .5 * ex);
  setFont(c, fs, 400, L.lsT); tag(c, L, 'EDITABLE', T.ix + T.iw, T.ly, ex > 0 ? org : DIM, .38 + .6 * ex, { align: 'right' });
  c.fillStyle = rgba(DIM, .3); for (let q = 0; q <= 6; q++) c.fillRect(Math.round(T.ix + T.iw * q / 6), T.ry, 1, q % 3 ? 3 : 5);
  c.fillStyle = rgba(ink, .06); c.fillRect(T.ix, T.v[0], T.iw, T.v[1]); c.fillRect(T.ix, T.n[0] + T.n[1] / 2, T.iw, 1); c.fillRect(T.ix, T.m[0] + T.m[1] / 2, T.iw, 1);
  let x = T.ix;
  CLIPS.forEach(([n, f], j) => {
    const cw = T.iw * f, at = PLACE[j], a = st ? 1 : (s >= at ? ease((s - at) / .3) * dyn : 0);
    if (a > 0) {
      const bx = x + 1, bw = cw - 2, [by, bh] = T.v;
      frame(c, n, bx, by, bw, bh, a);
      const fresh = st ? 0 : Math.max(0, 1 - (s - at) / 1.4);
      if (fresh > 0 || ex > 0) box(c, bx, by, bw, bh, org, Math.max(fresh, ex * .85) * a, 1.2);
      const crop = st ? 1 : (s >= EXPORT ? ease((s - EXPORT - j * .06) / .3) * dyn : 0);
      if (crop > 0) { const pw = Math.min(bw - 4, bh * 9 / 16), cxp = bx + bw / 2 + Math.sin(j * 2.1) * (bw - pw) * .25; c.globalAlpha = 1; c.setLineDash([3, 2]); c.strokeStyle = rgba(ink, .9 * crop); c.lineWidth = 1; c.strokeRect(Math.round(cxp - pw / 2) + .5, by + 1.5, Math.round(pw), bh - 3); c.setLineDash([]); }
    }
    x += cw;
  });
  // Narration: two spoken passages, as their waveforms.
  const nA = st ? 1 : (s >= SRC_AT[0] ? ease((s - SRC_AT[0]) / .5) : 0);
  if (nA > 0) for (const [f0, f1] of [[.04, .36], [.55, .86]]) {
    const x0 = T.ix + T.iw * f0, x1 = x0 + (T.iw * (f1 - f0)) * nA, [ny, nh] = T.n; c.globalAlpha = dyn; c.fillStyle = rgba(org, .12); c.fillRect(x0, ny, x1 - x0, nh); c.fillStyle = rgba(org, .8);
    for (let px = x0 + 2; px < x1 - 1; px += 3) { const amp = Math.max(1, (.3 + .7 * rnd(Math.floor(px), 7)) * Math.abs(Math.sin((px - x0) * .21)) * (nh / 2 - 2)); c.fillRect(px, ny + nh / 2 - amp, 1.4, amp * 2); }
  }
  // Music: one band under everything, its top line the volume.
  const mA = st ? 1 : (s >= SRC_AT[1] ? ease((s - SRC_AT[1]) / .6) : 0);
  if (mA > 0) {
    const [my, mh] = T.m, x2 = T.ix + T.iw * mA, yv = (px) => my + mh - 1 - (mh - 3) * (.62 + .25 * Math.sin((px - T.ix) * .045) + .1 * Math.sin((px - T.ix) * .13));
    c.globalAlpha = dyn; c.beginPath(); c.moveTo(T.ix, my + mh); for (let px = T.ix; px <= x2; px += 3) c.lineTo(px, yv(px)); c.lineTo(x2, my + mh); c.closePath(); c.fillStyle = rgba(org, .14); c.fill();
    c.beginPath(); for (let px = T.ix; px <= x2; px += 3) px === T.ix ? c.moveTo(px, yv(px)) : c.lineTo(px, yv(px)); c.strokeStyle = rgba(org, .8); c.lineWidth = 1.2; c.stroke(); c.globalAlpha = 1;
  }
  // At export, a playhead runs the finished cut once.
  if (!st && s >= EXPORT && s < END + .2) { const px = T.ix + T.iw * io((s - EXPORT) / .6); c.globalAlpha = 1; c.fillStyle = rgba(org, dyn); c.fillRect(px - .75, T.ry, 1.5, T.m[0] + T.m[1] - T.ry); rod(px, T.ry, px, T.m[0] + T.m[1], .9, 38, dyn); }

  c.globalAlpha = 1; c.letterSpacing = '0px'; c.textAlign = 'left'; c.restore();
}
