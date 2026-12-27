import { grade, category } from './palette.js';
// The cut: an editing agent at work on a public-domain film, Méliès' "A Trip to the Moon" (1902).
// A scripted session, drawn: the brief, the agent indexing the footage into patch features, its tool calls,
// the edits each call makes on the timeline, the person pausing it and changing its mind, and the finished cut.
// Painter signature matches the others: (c, w, h, t, read, C). There is no lens on this picture, so `read` is ignored.
import { rod } from './gravity.js';
import { pic } from './film.js';
const TAU = Math.PI * 2;
const rnd = (i, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const rgba = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;
const cl = (x) => Math.min(1, Math.max(0, x)), ease = (x) => 1 - (1 - cl(x)) ** 3, io = (x) => { x = cl(x); return x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; };
const lerp = (a, b, k) => a + (b - a) * k;
const DIM = [169, 173, 176], LINE = [58, 64, 67];
const SANS = '"Helvetica Neue", Inter, Arial, sans-serif', MONO = '"JetBrains Mono", ui-monospace, monospace', SERIF = '"Playfair Display", Georgia, serif';
// Calm tints for feature channels and tracks. Orange stays for the one action.
const FEAT = [[165, 228, 214], [150, 172, 208], [188, 170, 206], [214, 198, 160], [168, 192, 150], [204, 166, 178], [140, 192, 204], [206, 204, 192]].map(c=>grade(c));
const VOICE = FEAT[1], MUSIC = FEAT[4];

/* ── Footage: frames from the film, loaded once ── */
const NAMES = ['assembly', 'workshop', 'loading', 'cannon', 'send-off', 'approach', 'moon-face', 'landing', 'earthrise', 'dream', 'snow', 'caves', 'selenites', 'king', 'escape', 'fall', 'seabed', 'harbour', 'parade'];
const ID = Object.fromEntries(NAMES.map((n, i) => [n, i]));
// Draw a frame cropped to fill a box (inset a little to lose the film's black edges).
function frame(c, id, x, y, w, h, sx0 = 0, sw0 = 1) {
  const q = w < 1 || h < 1 ? null : pic(NAMES[id], w * c.getTransform().a); if (!q) return; const { im, ox, oy, W, H } = q, ins = .05;
  let fw = W * (1 - 2 * ins), fh = H * (1 - 2 * ins); const a = w / h; let sw, sh; if (a > fw / fh) { sw = fw; sh = fw / a; } else { sh = fh; sw = fh * a; }
  const sx = W * ins + (fw - sw) / 2, sy = H * ins + (fh - sh) / 2; c.drawImage(im, ox + sx + sw * sx0, oy + sy, sw * sw0, sh, x, y, w, h);
}
// Each shot's feature vector: twelve numbers, one per patch, drawn as twelve tinted cells.
const F = NAMES.map((_, i) => Array.from({ length: 12 }, (_, j) => rnd(i + 1, j + 3)));

/* ── The session. A call's result lands R seconds after it starts. ── */
const LOOP = 25, R = .45, D = .8;
const S = [
  { at: .2, k: 'you', text: '“Make a 60-second trailer of the moon trip. Open on the launch, end with the splash.”' },
  { at: 1.25, k: 'think', text: 'Indexing the film first, then cutting to your brief.' },
  { at: 1.7, k: 'call', fn: 'index_footage', args: '"trip_to_the_moon.mp4"', out: '19 scenes, overview written', tab: 'comprehension' },
  { at: 3.5, k: 'call', fn: 'search_clips', args: '"the cannon firing"', out: '2 matches  cannon 0:41  send-off 0:38', q: ['cannon', 'send-off'] },
  { at: 4.4, k: 'call', fn: 'update_plan', args: 'cannon, assembly, workshop, landing, moon-face, fall', out: 'draft 1:00', op: 'draft', tab: 'plan' },
  { at: 5.6, k: 'call', fn: 'pick_music', args: 'mood "brass, rising"', out: 'music 0:00 to 1:00', op: 'music' },
  { at: 6.3, k: 'call', fn: 'narrate', args: '"In 1902, six astronomers set off for the moon.", at 0:10', out: 'voice 0:10 to 0:16', op: 'voice' },
  { at: 7.2, k: 'pause' },
  { at: 7.5, k: 'you', text: '“Less of the scientists talking. More of the moon.”' },
  { at: 8.5, k: 'think', text: 'Cutting the talk down and looking for more moon.', tab: 'direction' },
  { at: 9, k: 'call', fn: 'update_plan', args: '"assembly": keep the first 4s', out: '2 parts', op: 'split', tab: 'timeline' },
  { at: 9.8, k: 'call', fn: 'update_plan', args: '"assembly": drop the rest', out: 'timeline 0:50', op: 'delete', tab: 'timeline' },
  { at: 10.6, k: 'call', fn: 'refine_clip', args: '"workshop", 10s to 4s', out: 'timeline 0:44', op: 'trim', tab: 'timeline' },
  { at: 11.5, k: 'call', fn: 'search_clips', args: '"creatures on the moon"', out: '3 matches  selenites 9:02  king 9:40  caves 8:30', q: ['selenites', 'king', 'caves'] },
  { at: 12.5, k: 'call', fn: 'update_plan', args: '"moon-face" before "landing"', out: 'story order fixed', op: 'move', tab: 'timeline' },
  { at: 13.3, k: 'call', fn: 'update_plan', args: 'add "selenites" after "landing", 8s', out: 'timeline 0:52', op: 'ins1', tab: 'timeline' },
  { at: 14.1, k: 'call', fn: 'update_plan', args: 'add "king" after "selenites", 8s', out: 'timeline 1:00', op: 'ins2', tab: 'timeline' },
  { at: 14.9, k: 'call', fn: 'compile_timeline', args: 'draft 2', out: 'crossfade into "landing"', op: 'xfade', tab: 'timeline' },
  { at: 15.7, k: 'call', fn: 'narrate', args: 'same line, 4s earlier', out: 'voice 0:06 to 0:12', op: 'jcut', tab: 'timeline' },
  { at: 16.5, k: 'call', fn: 'check_preview', args: 'draft 2', out: 'music dipped under the voice', op: 'duck', tab: 'timeline' },
  { at: 17.3, k: 'call', fn: 'reframe', args: '"9:16", follow the action', out: 'crops track each shot', op: 'reframe' },
  { at: 18.1, k: 'call', fn: 'export_timeline', args: '"fcpxml"', out: 'moon_trailer.fcpxml  1:00, editable', end: 1 },
];
const TABS = ['comprehension', 'direction', 'plan', 'timeline'], TOTAL = 60, PLAY = [19, 23.8], IDX = [1.7, 3.3];

/* ── The timeline after each edit: [key, shot, seconds] ── */
const c8 = ['c', 'cannon', 8], a14 = ['a', 'assembly', 14], a4 = ['a', 'assembly', 4], b10 = ['b', 'assembly', 10], w10 = ['w', 'workshop', 10], w4 = ['w', 'workshop', 4];
const l10 = ['l', 'landing', 10], m10 = ['m', 'moon-face', 10], f8 = ['f', 'fall', 8], s8 = ['s', 'selenites', 8], k8 = ['k', 'king', 8];
const SNAP = { draft: [c8, a14, w10, l10, m10, f8], split: [c8, a4, b10, w10, l10, m10, f8], delete: [c8, a4, w10, l10, m10, f8], trim: [c8, a4, w4, l10, m10, f8], move: [c8, a4, w4, m10, l10, f8], ins1: [c8, a4, w4, m10, l10, s8, f8], ins2: [c8, a4, w4, m10, l10, s8, k8, f8] };
// Where the playhead jumps for each edit, and which clips light up.
const FOCUS = { draft: [0, []], music: [0, []], voice: [10, []], split: [12, ['a', 'b']], delete: [12, ['b']], trim: [16, ['w']], move: [16, ['m']], ins1: [36, ['s']], ins2: [44, ['k']], xfade: [26, ['m', 'l']], jcut: [6, []], duck: [9, []], reframe: [30, []] };
const OPS = S.filter((e) => e.op).map((e) => ({ ...e, land: e.at + R }));
const place = (snap) => { let x = 0; const o = {}; for (const [k, n, l] of snap) { o[k] = { a: x, l, id: ID[n], k }; x += l; } return o; };

/* ── Text: wrap once per font and width, then reveal character by character ── */
const wraps = new Map();
// Line breaks are cached, so drop them when a web font arrives: breaks measured with the
// fallback font run past the edge once the wider real font draws them.
if (typeof document !== 'undefined' && document.fonts) document.fonts.addEventListener('loadingdone', () => wraps.clear());
function wrap(c, text, font, maxW) {
  const key = font + '|' + Math.round(maxW) + '|' + text; let r = wraps.get(key); if (r) return r;
  c.font = font; const words = text.split(' '), out = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (c.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line); if (wraps.size > 600) wraps.clear(); wraps.set(key, out); return out;
}
function typed(c, lines, n, x, y, lh) { let left = n; for (let i = 0; i < lines.length && left > 0; i++) { c.fillText(lines[i].slice(0, left), x, y + i * lh); left -= lines[i].length + 1; } }

/* ── Layout per shape ── */
// Panels on one grid: outer edges on a shared inset, one gutter size everywhere, shared edges lined up.
// No caption over the wall and no tab row: the pictures carry it.
function layout(w, h) {
  const wide = w >= 600 && w / h >= 1.3, pad = Math.round(Math.min(28, Math.max(12, Math.min(w, h) * .045))), g = pad;
  const fs = Math.min(13, Math.max(11, (wide ? w : w * 1.9) * .0115));
  if (wide) {
    const logW = Math.round(Math.min(430, Math.max(250, w * .38))), x0 = pad + logW + g, rw = w - pad - x0;
    const tlH = Math.round(Math.max(104, Math.min(170, h * .33)));
    return { wide, pad, fs, log: [pad, pad, logW, h - pad * 2], wall: [x0, pad, rw, h - pad * 2 - tlH - g], tabs: null, tl: [x0, h - pad - tlH, rw, tlH] };
  }
  const wallH = Math.round(Math.max(50, Math.min(96, h * .12))), tlH = Math.round(Math.max(92, Math.min(140, h * .28)));
  const logY = pad + wallH + g, logH = h - logY - tlH - g - pad;
  return { wide, pad, fs, wall: [pad, pad, w - pad * 2, wallH], log: [pad, logY, w - pad * 2, logH], tabs: null, tl: [pad, h - pad - tlH, w - pad * 2, tlH] };
}

// The footage wall: 4:3 tiles, each with a thin feature strip beneath once indexed.
function wallTiles(L) {
  const [x, y, ww, wh] = L.wall, g = 4;
  // Pick the largest tile that still fits at least 12 frames (or one full row when the strip is short).
  const fit = (n) => { const tw = (ww - g * (n - 1)) / n, th = tw * .75, bar = Math.max(4, Math.round(th * .075)), pitch = th + bar + 3 + g; return { n, tw, th, bar, pitch, rows: Math.max(0, Math.floor((wh + g) / pitch)) }; };
  const minTw = L.wide ? 62 : 52; let best = null, most = fit(3);
  for (let n = 3; n <= 14; n++) { const f = fit(n); if (f.tw < minTw) break; most = f; if (f.rows * n >= 12) { best = f; break; } }
  best ??= most;
  let cols = best.n, tw = best.tw, th = best.th, bar = best.bar, pitch = best.pitch, rows = Math.max(1, best.rows);
  if (rows === 1 && pitch - g > wh) { th = Math.max(20, wh - bar - 3); tw = th / .75; cols = Math.max(1, Math.floor((ww + g) / (tw + g))); pitch = th + bar + 3 + g; }
  // If those rows would leave a gap between them, choose the grid whose frames fill the panel closest to 4:3.
  { const w0 = (ww - g * (cols - 1)) / cols; if (rows > 1 && (wh + g) / rows - bar - 3 - g > w0 * .9) { let low = 9; for (let k = 4; k <= 14; k++) for (let r = 2; r <= 6; r++) { const t = (ww - g * (k - 1)) / k, b = Math.max(4, Math.round(t * .056)), f = (wh + g) / r - b - 3 - g; if (k * r < 12 || t < minTw || f < t * .6 || f > t * .9) continue; const q = Math.abs(Math.log(f / (t * .75))) + k * r * .01; if (q < low) { low = q; cols = k; rows = r; bar = b; } } } }
  // The shots the session uses must be on the wall; the rest fill in. Then shuffle where they sit.
  const n = cols * rows, need = ['cannon', 'selenites', 'king', 'caves', 'send-off', 'moon-face', 'assembly', 'workshop', 'landing', 'fall'].map((q) => ID[q]);
  const pick = [...need, ...NAMES.map((_, i) => i).filter((i) => !need.includes(i)).sort((a, b) => rnd(a, 21) - rnd(b, 21))];
  const chosen = Array.from({ length: n }, (_, i) => pick[i % pick.length]), slots = chosen.map((_, i) => i).sort((a, b) => rnd(a, 33) - rnd(b, 33));
  // Fill the panel edge to edge so the wall lines up with the log and the timeline. Frames are
  // cover-cropped, so a tile a little off 4:3 still looks right.
  tw = (ww - g * (cols - 1)) / cols; { const fill = (wh + g) / rows - bar - 3 - g; th = Math.max(tw * .6, Math.min(tw * .9, fill)); pitch = (rows > 1 ? (wh - rows * (th + bar + 3) ) / (rows - 1) : 0) + th + bar + 3; if (rows === 1) pitch = th + bar + 3 + g; }
  const ox = x, oy = y, tiles = [];
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) { const i = r * cols + k; tiles.push({ x: ox + k * (tw + g), y: oy + r * pitch, w: tw, h: th, bar, id: chosen[slots[i]], ord: (k + r * .6) / (cols + rows * .6) }); }
  const by = {}; for (const t of tiles) by[t.id] ??= t;
  return { tiles, by, rows, cols };
}

function hatch(c, x, y, w, h, col) { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.strokeStyle = col; c.lineWidth = 1; c.beginPath(); for (let q = -h; q < w; q += 5) { c.moveTo(x + q, y + h); c.lineTo(x + q + h, y); } c.stroke(); c.restore(); }

/* ── Painter ── */
export function cut(c, w, h, t, read, C) {
  const s = t === 6 ? 10.6 : ((t % LOOP) + LOOP) % LOOP, L = layout(w, h), fs = L.fs;
  const fade = Math.min(1, s / .35, (LOOP - s) / .6); c.save(); c.globalAlpha = fade; c.textBaseline = 'alphabetic';
  const W = wallTiles(L), live = S.filter((e) => e.at <= s);
  const lastQ = [...live].reverse().find((e) => e.q), qK = lastQ ? s - lastQ.at - R : -9;
  const matching = lastQ && qK < 0 ? lastQ : null, lit = lastQ && qK >= 0 && qK < 3.2 ? lastQ : null, litA = lit ? Math.min(1, qK / .3, (3.2 - qK) / .6) : 0;
  const Q = lastQ ? F[0].map((_, j) => lastQ.q.reduce((sum, n) => sum + F[ID[n]][j], 0) / lastQ.q.length) : null;


  /* Footage wall, with indexing and matching */
  const sweepX = matching ? L.wall[0] + cl((s - matching.at) / R) * L.wall[2] : -1;
  for (const tl of W.tiles) {
    const p = cl((s - IDX[0] - tl.ord * (IDX[1] - IDX[0] - .7)) / .7), f = F[tl.id], cw = tl.w / 12;
    const hit = lit && lit.q.includes(NAMES[tl.id]) && W.by[tl.id] === tl, top = hit && lit.q[0] === NAMES[tl.id];
    let base = .38; if (lit) base = lerp(.38, hit ? 1 : .2, litA); if (matching && Math.abs(tl.x + tl.w / 2 - sweepX) < tl.w) base += .25 * (1 - Math.abs(tl.x + tl.w / 2 - sweepX) / tl.w);
    // Not indexed yet, or done: the frame, and the strip once it has one.
    if (p <= 0 || p >= 1) { c.globalAlpha = fade * base; frame(c, tl.id, tl.x, tl.y, tl.w, tl.h); }
    else {
      // Indexing: the frame breaks into 4x3 patches, each patch becomes a tinted cell, the cells drop into the strip.
      const g = 2.5 * ease(p / .3), pw = tl.w / 4, ph = tl.h / 3;
      for (let j = 0; j < 12; j++) {
        const r = Math.floor(j / 4), q = j % 4, px = tl.x + q * pw + (q - 1.5) * g, py = tl.y + r * ph + (r - 1) * g, tone = cl((p - .3) / .3), fly = io((p - .6) / .4);
        const tx = tl.x + j * cw, ty = tl.y + tl.h + 3, x = lerp(px, tx, fly), y = lerp(py, ty, fly), ww = lerp(pw, cw - 1, fly), hh = lerp(ph, tl.bar, fly);
        const film = tone < 1 ? pic(NAMES[tl.id], tl.w * c.getTransform().a) : null; if (film) { c.globalAlpha = fade * .7 * (1 - tone); const iw = film.W * .9, ih = film.H * .9; c.drawImage(film.im, film.ox + film.W * .05 + q * iw / 4, film.oy + film.H * .05 + r * ih / 3, iw / 4, ih / 3, px, py, pw, ph); }
        if (tone > 0) { c.globalAlpha = fade * tone; c.fillStyle = rgba(FEAT[j % 8], .25 + .7 * f[j]); c.fillRect(x, y, ww, hh); }
      }
      if (p > .6) { c.globalAlpha = fade * base * ease((p - .6) / .4); frame(c, tl.id, tl.x, tl.y, tl.w, tl.h); }
    }
    if (p >= 1) for (let j = 0; j < 12; j++) {
      let a = .2 + .7 * f[j]; if (lit && Q) a *= lerp(1, hit ? 1.25 : .45, litA);
      c.globalAlpha = fade; c.fillStyle = rgba(FEAT[j % 8], Math.min(1, a)); c.fillRect(tl.x + j * cw, tl.y + tl.h + 3, cw - 1, tl.bar);
    }
    if (hit) { c.globalAlpha = fade * litA; c.strokeStyle = rgba(top ? C.answer : C.read, 1); c.lineWidth = 1.5; c.strokeRect(tl.x - 2, tl.y - 2, tl.w + 4, tl.h + tl.bar + 7); }
  }
  c.globalAlpha = fade;
  // The query's own feature column rides along the wall, comparing itself with every strip.
  if (matching && Q) {
    const cs = Math.max(5, Math.min(9, L.wall[3] / 16)), colH = cs * 12, x = Math.min(L.wall[0] + L.wall[2] - cs - 2, sweepX + 4), y = L.wall[1] + Math.max(0, (Math.min(L.wall[3], W.rows * (W.tiles[0].h + W.tiles[0].bar + 7)) - colH) / 2);
    { const sh = Math.min(L.wall[3], W.rows * (W.tiles[0].h + W.tiles[0].bar + 7)), u = cl((s - matching.at) / R); rod(sweepX, L.wall[1], sweepX, L.wall[1] + sh, 1.1, Math.min(56, L.wall[2] * .12), fade * Math.min(1, u / .12, (1 - u) / .12)); }
    c.fillStyle = rgba(C.read, .9); c.fillRect(sweepX, L.wall[1], 1, Math.min(L.wall[3], W.rows * (W.tiles[0].h + W.tiles[0].bar + 7)));
    for (let j = 0; j < 12; j++) { c.fillStyle = rgba(C.ground, 1); c.fillRect(x - 1, y + j * cs - 1, cs + 2, cs + 1); c.fillStyle = rgba(FEAT[j % 8], .25 + .7 * Q[j]); c.fillRect(x, y + j * cs, cs, cs - 1); }
  }

  /* Scratchpads */
  if (L.tabs) {
    const [x, y, tw, th] = L.tabs; c.font = `400 ${fs}px ${MONO}`; let cx = x; c.fillStyle = rgba(LINE, 1); c.fillRect(x, y + th - 1, tw, 1);
    for (const n of TABS) {
      const e = [...live].reverse().find((q) => q.tab === n), k = e ? Math.max(0, 1 - (s - e.at - R) / 1.8) * (s >= e.at + R * .5 ? 1 : 0) : 0, mw = c.measureText(n).width; if (cx + mw > x + tw) break;
      c.fillStyle = k ? rgba(C.read, .45 + .55 * k) : rgba(DIM, .75); c.fillText(n, cx, y + fs); if (k) { c.fillStyle = rgba(C.read, k); c.fillRect(cx, y + th - 2, mw, 2); } cx += mw + fs * 1.6;
    }
  }

  /* Timeline */
  const [tx, ty, tw, th] = L.tl, lab = 0, x0 = tx + lab, span = tw - lab, u = span / TOTAL, rulerH = fs + 8;
  const voH = fs + 8, muH = fs + 8, vh = Math.max(28, th - rulerH - voH - muH - 10), vy = ty + rulerH, oy = vy + vh + 5, my = oy + voH + 3;
  const X = (sec) => x0 + sec * u;
  // No lane names: the lanes span the panel so they line up with the wall above.
  c.font = `400 ${fs}px ${MONO}`;
  for (let q = 0; q <= TOTAL; q += 15) { const px = X(q); c.fillStyle = rgba(LINE, 1); c.fillRect(px, ty + fs + 2, 1, rulerH - fs - 2); const lbl = `0:${String(q % 60).padStart(2, '0')}`.replace('0:00', q ? '1:00' : '0:00'); c.fillStyle = rgba(DIM, .7); c.fillText(lbl, Math.min(px + 3, tx + tw - c.measureText(lbl).width), ty + fs); }
  c.fillStyle = rgba(LINE, 1); c.fillRect(x0, vy - 1, span, 1); c.fillRect(x0, oy + voH / 2, span, 1); c.fillRect(x0, my + muH / 2, span, 1);

  // Which edit is current, and how far through its animation.
  const opI = OPS.reduce((n, o, i) => (o.land <= s ? i : n), -1), op = OPS[opI], kk = op ? (s - op.land) / D : 1;
  const lastSnap = (i) => { for (let j = i; j >= 0; j--) if (SNAP[OPS[j].op]) return SNAP[OPS[j].op]; return []; };
  const cur = lastSnap(opI), prev = op && SNAP[op.op] ? lastSnap(opI - 1) : cur, P0 = place(prev), P1 = place(cur), kind = op && SNAP[op.op] ? op.op : 'static';
  const hot = op ? Math.max(0, 1 - (s - op.land) / 1.3) : 0, hotKeys = op ? FOCUS[op.op]?.[1] ?? [] : [];
  const clipBox = (x, l, lift = 0) => [X(x) + .5, vy + 2 - lift, Math.max(1.5, l * u - 2), vh - 4];
  const drawClip = (id, x, l, a = 1, lift = 0, outline = 0) => {
    const [bx, by, bw, bh] = clipBox(x, l, lift); c.globalAlpha = fade * a; c.save(); c.beginPath(); c.rect(bx, by, bw, bh); c.clip(); frame(c, id, bx, by, bw, bh); c.restore();
    if (outline > 0) { c.globalAlpha = fade * Math.min(1, outline) * a; c.strokeStyle = rgba(C.answer, 1); c.lineWidth = 1.5; c.strokeRect(bx + .75, by + .75, bw - 1.5, bh - 1.5); } c.globalAlpha = fade;
  };
  const flyFrom = (id, to, k) => { const src = W.by[id] ?? { x: L.wall[0] + L.wall[2] / 2, y: L.wall[1], w: 50, h: 38 }, e = io(k); const x = lerp(src.x, to[0], e), y = lerp(src.y, to[1], e), ww = lerp(src.w, to[2], e), hh = lerp(src.h, to[3], e); c.globalAlpha = fade; c.save(); c.beginPath(); c.rect(x, y, ww, hh); c.clip(); frame(c, id, x, y, ww, hh); c.restore(); c.strokeStyle = rgba(C.read, 1); c.lineWidth = 1; c.strokeRect(x, y, ww, hh); };
  const out = (key) => (hotKeys.includes(key) ? hot : 0);
  const k = cl(kk);

  if (kind === 'draft' && kk < 1.6) {
    // The draft: clips fly in one after another from the wall.
    cur.forEach(([key], j) => { const q = P1[key], kj = (s - op.land - j * .14) / .55; if (kj >= 1) drawClip(q.id, q.a, q.l); else if (kj > 0) flyFrom(q.id, clipBox(q.a, q.l), kj); });
  } else if (kind === 'split' && kk < 1) {
    // A blade comes down through the clip, then the two halves part for a moment.
    if (k < .45) { for (const key in P0) drawClip(P0[key].id, P0[key].a, P0[key].l, 1, 0, key === 'a' ? 1 : 0); const bx = X(12), by = vy - 4, bl = (vh + 8) * ease(k / .35); c.fillStyle = rgba(C.answer, 1); c.fillRect(bx - 1, by, 2, bl); c.beginPath(); c.moveTo(bx - 5, by - 6); c.lineTo(bx + 5, by - 6); c.lineTo(bx, by); c.fill(); }
    else { const gp = 4 * Math.sin(Math.PI * cl((k - .45) / .55)); for (const key in P1) { const q = P1[key]; drawClip(q.id, q.a + (key === 'b' ? gp / u : 0), q.l, 1, 0, out(key)); } }
  } else if ((kind === 'delete' || kind === 'trim' || kind === 'ins1' || kind === 'ins2') && kk < 1) {
    const tgt = { delete: 'b', trim: 'w', ins1: 's', ins2: 'k' }[kind], k1 = ease(k / .5), k2 = io((k - .45) / .55);
    for (const key in P1) {
      if (key === tgt && kind.startsWith('ins')) continue; const a = P0[key] ?? P1[key], b = P1[key];
      if (key === tgt && kind === 'trim') { const l = lerp(a.l, b.l, k1); drawClip(b.id, a.a, l, 1, 0, 1); const ex = X(a.a + l); hatch(c, ex, vy + 2, (a.l - l) * u - 2, vh - 4, rgba(C.answer, .45 * (1 - k2))); c.globalAlpha = fade; c.fillStyle = rgba(C.answer, 1); c.fillRect(ex - 3, vy - 1, 3, vh + 2); c.fillRect(ex - 6, vy + vh / 2 - 6, 3, 12); continue; }
      drawClip(b.id, lerp(a.a, b.a, k2), b.l, 1, 0, out(key));
    }
    if (kind === 'delete') { const g0 = P0.b; c.globalAlpha = fade * (1 - k1 * .75) * (1 - k2); drawClip(g0.id, g0.a, g0.l, (1 - k1 * .7) * (1 - k2)); const [bx, by, bw, bh] = clipBox(g0.a, g0.l); hatch(c, bx, by, bw, bh, rgba(C.answer, .6 * (1 - k2))); c.globalAlpha = fade * (1 - k2); c.setLineDash([3, 3]); c.strokeStyle = rgba(C.answer, 1); c.strokeRect(bx + .5, by + .5, bw - 1, bh - 1); c.setLineDash([]); c.globalAlpha = fade; }
    if (kind.startsWith('ins') && k > .4) { const q = P1[tgt], kf = (k - .4) / .6; if (kf < 1) flyFrom(q.id, clipBox(q.a, q.l), kf); else drawClip(q.id, q.a, q.l, 1, 0, 1); }
  } else if (kind === 'move' && kk < 1) {
    // The clip lifts out, travels to its new slot while the others make room, and drops in.
    const ph = k < .3 ? 0 : k < .75 ? (k - .3) / .45 : 1, lift = (vh * .45) * (k < .3 ? ease(k / .3) : k > .75 ? 1 - ease((k - .75) / .25) : 1);
    for (const key in P1) if (key !== 'm') drawClip(P1[key].id, lerp(P0[key].a, P1[key].a, io(ph)), P1[key].l);
    const m = P1.m; c.globalAlpha = fade * .16 * Math.min(1, lift / (vh * .2)); c.fillStyle = 'rgba(0,0,0,1)'; const sh = clipBox(lerp(P0.m.a, m.a, io(ph)), m.l); c.fillRect(sh[0] + 3, sh[1] + 4, sh[2], sh[3]); c.globalAlpha = fade;
    drawClip(m.id, lerp(P0.m.a, m.a, io(ph)), m.l, 1, lift, 1);
  } else {
    for (const key in P1) drawClip(P1[key].id, P1[key].a, P1[key].l, 1, 0, out(key));
  }

  // Overlays that stay once their call has landed.
  const landed = (o) => { const e = OPS.find((x) => x.op === o); return e && s >= e.land ? (s - e.land) / D : -1; };
  const xf = landed('xfade'); if (xf >= 0 && P1.l) { const bx = X(P1.l.a), half = Math.max(6, .5 * u) * ease(xf); c.globalAlpha = fade; c.fillStyle = rgba(C.ground, .55); c.beginPath(); c.moveTo(bx - half, vy + vh - 2); c.lineTo(bx, vy + 2); c.lineTo(bx + half, vy + vh - 2); c.fill(); c.strokeStyle = rgba(C.ink, .95); c.lineWidth = 1.2; c.beginPath(); c.moveTo(bx - half, vy + vh - 2); c.lineTo(bx + half, vy + 2); c.moveTo(bx - half, vy + 2); c.lineTo(bx + half, vy + vh - 2); c.stroke(); }
  const rf = landed('reframe'); if (rf >= 0 && rf * D < 3) { const a = Math.min(1, rf * D / .3, (3 - rf * D) / .6); c.globalAlpha = fade * a; c.setLineDash([3, 3]); c.strokeStyle = rgba(C.ink, .95); c.lineWidth = 1; for (const key in P1) { const q = P1[key], [bx, by, bw, bh] = clipBox(q.a, q.l), fw = Math.min(bw - 2, bh * 9 / 16); if (fw < 4) continue; const cx = bx + bw / 2 + Math.sin(s * 1.6 + q.id) * (bw - fw) * .35; c.strokeRect(cx - fw / 2, by + .5, fw, bh - 1); } c.setLineDash([]); c.globalAlpha = fade; }
  // Voice: one narration clip, later pulled 2 s ahead of its picture (a J-cut).
  const vo = landed('voice'); if (vo >= 0) {
    const jc = landed('jcut'), start = jc >= 0 ? lerp(10, 6, io(jc)) : 10, grow = ease(vo), x1 = X(start), x2 = X(start + 6 * grow), yC = oy + voH / 2;
    c.fillStyle = rgba(VOICE, .16); c.fillRect(x1, oy + 1, x2 - x1, voH - 2); c.fillStyle = rgba(VOICE, .95);
    for (let px = x1 + 2; px < x2 - 1; px += 3) { const amp = (.3 + .7 * rnd(Math.floor(px - x1), 7)) * Math.abs(Math.sin((px - x1) * .23)) * (voH / 2 - 3) + 1; c.fillRect(px, yC - amp, 1.6, amp * 2); }
    if (jc >= 0 && jc < 2.2 && P1.a) { const gx = X(P1.a.a), a = Math.min(1, jc * 3, (2.2 - jc) * 2); c.globalAlpha = fade * a; c.setLineDash([2, 3]); c.strokeStyle = rgba(C.answer, 1); c.beginPath(); c.moveTo(gx, vy); c.lineTo(gx, oy + voH); c.stroke(); c.setLineDash([]); c.strokeStyle = rgba(C.answer, 1); c.lineWidth = 1.5; c.strokeRect(x1, oy + 1, x2 - x1, voH - 2); c.globalAlpha = fade; }
  }
  // Music: a band whose top line is its volume; it dips under the voice once ducked.
  const mu = landed('music'); if (mu >= 0) {
    const du = landed('duck'), depth = du >= 0 ? io(du) : 0, jc = landed('jcut'), vs = jc >= 0 ? lerp(10, 6, io(jc)) : 10, x2 = X(TOTAL * ease(mu));
    const vol = (sec) => { const d = Math.min(cl((sec - vs + .8) / .8), cl((vs + 6 + .8 - sec) / .8)); return 1 - .55 * depth * d; };
    c.beginPath(); c.moveTo(x0, my + muH - 1); for (let px = x0; px <= x2; px += 2) c.lineTo(px, my + muH - 1 - (muH - 3) * vol((px - x0) / u) * (.8 + .2 * Math.sin((px - x0) * .05))); c.lineTo(x2, my + muH - 1); c.closePath();
    c.fillStyle = rgba(MUSIC, .22); c.fill(); c.beginPath(); for (let px = x0; px <= x2; px += 2) { const yy = my + muH - 1 - (muH - 3) * vol((px - x0) / u) * (.8 + .2 * Math.sin((px - x0) * .05)); px === x0 ? c.moveTo(px, yy) : c.lineTo(px, yy); } c.strokeStyle = rgba(du >= 0 && du < 1.6 ? C.answer : MUSIC, .95); c.lineWidth = 1.3; c.stroke();
  }

  // Playhead: jumps to each edit, then plays the finished cut.
  if (op || s > PLAY[0]) {
    let px; if (s > PLAY[0]) px = X(TOTAL * cl((s - PLAY[0]) / (PLAY[1] - PLAY[0])));
    else { const was = opI > 0 ? FOCUS[OPS[opI - 1].op][0] : 0; px = X(lerp(was, FOCUS[op.op][0], ease((s - op.land) / .3))); }
    c.globalAlpha = fade; c.fillStyle = rgba(C.answer, 1); c.fillRect(px - 1, ty + fs + 2, 2, th - fs - 2); c.beginPath(); c.moveTo(px - 4, ty + fs + 2); c.lineTo(px + 4, ty + fs + 2); c.lineTo(px, ty + fs + 7); c.fill(); rod(px, ty + fs + 2, px, ty + th, .9, 40, fade); // light: the line stays one line
  }

  /* The session log */
  const [lx, ly, lw, lh] = L.log, gap = fs * .85, lhM = fs * 1.5, items = []; let total = 0;
  for (const e of live) {
    let ht;
    if (e.k === 'you') { const f = `400 ${fs + 4}px ${SERIF}`, ln = wrap(c, e.text, f, lw - 2); e._f = f; e._l = ln; ht = fs + 6 + ln.length * (fs + 4) * 1.32; }
    else if (e.k === 'think') { const f = `400 ${fs + 1}px ${SANS}`, ln = wrap(c, e.text, f, lw - 2); e._f = f; e._l = ln; ht = fs + 6 + ln.length * (fs + 1) * 1.45; }
    else if (e.k === 'pause') ht = fs * 1.9;
    else { const f = `400 ${fs}px ${MONO}`, ln = wrap(c, `${e.fn}(${e.args})`, f, lw - fs * 1.6), lo = wrap(c, '→ ' + e.out, f, lw - fs * 1.6); e._f = f; e._l = ln; e._o = lo; ht = (ln.length + lo.length) * lhM; }
    const k2 = ease((s - e.at) / .3); items.push([e, ht, k2]); total += (ht + gap) * k2;
  }
  const off = Math.max(0, total - lh);
  c.save(); c.beginPath(); c.rect(lx - 4, ly, lw + 8, lh); c.clip();
  let y = ly - off;
  for (const [e, ht, k2] of items) {
    const yy = y + (1 - k2) * 6; c.globalAlpha = fade * k2;
    if (yy + ht > ly - 40) {
      if (e.k === 'you') { c.font = `400 ${fs}px ${MONO}`; c.fillStyle = rgba(DIM, .85); c.fillText('you', lx, yy + fs); c.font = e._f; c.fillStyle = rgba(C.ink, 1); typed(c, e._l, Math.floor((s - e.at) * 90), lx, yy + fs + 6 + (fs + 4), (fs + 4) * 1.32); }
      else if (e.k === 'think') { c.font = `400 ${fs}px ${MONO}`; c.fillStyle = rgba(DIM, .85); c.fillText('agent', lx, yy + fs); c.font = e._f; c.fillStyle = rgba(C.ink, .82); typed(c, e._l, Math.floor((s - e.at) * 110), lx, yy + fs + 6 + (fs + 1) * 1.1, (fs + 1) * 1.45); }
      else if (e.k === 'pause') { c.font = `500 ${fs}px ${MONO}`; c.fillStyle = rgba(C.ink, 1); const b = yy + fs * .9; c.fillRect(lx, b - fs * .72, 2.4, fs * .8); c.fillRect(lx + 4.6, b - fs * .72, 2.4, fs * .8); c.fillText('paused by you', lx + fs * 1.2, b); const pw = c.measureText('paused by you').width; c.fillStyle = rgba(LINE, 1); c.fillRect(lx + fs * 1.2 + pw + 10, yy + fs * .6, Math.max(0, lw - pw - fs * 1.2 - 10), 1); }
      else {
        const run = s < e.at + R, ind = lx + fs * 1.6;
        c.fillStyle = run ? rgba(C.read, .6 + .4 * Math.sin(s * 14)) : e.end ? rgba(C.answer, 1) : rgba(DIM, .45); c.beginPath(); c.arc(lx + fs * .45, yy + lhM * .62, run ? 3.2 : 2.4, 0, TAU); c.fill();
        c.font = e._f; let n = Math.floor((s - e.at) * 160);
        e._l.forEach((ln, i) => { const txt = ln.slice(0, Math.max(0, n)); n -= ln.length; const p = txt.indexOf('('), y2 = yy + lhM * (i + .78); if (i === 0 && p > 0) { c.fillStyle = rgba(C.ink, 1); c.fillText(txt.slice(0, p), ind, y2); c.fillStyle = rgba(DIM, 1); c.fillText(txt.slice(p), ind + c.measureText(txt.slice(0, p)).width, y2); } else { c.fillStyle = rgba(DIM, 1); c.fillText(txt, ind, y2); } });
        if (!run) { c.globalAlpha = fade * k2 * ease((s - e.at - R) / .25); c.fillStyle = e.end ? rgba(C.answer, 1) : e.q || e.tab === 'comprehension' ? rgba(C.read, 1) : rgba(C.ink, .62); e._o.forEach((ln, i) => c.fillText(ln, ind, yy + lhM * (e._l.length + i + .78))); }
      }
    }
    y += (ht + gap) * k2;
  }
  c.restore();
  // Fade the oldest lines by erasing them, not by painting ground colour over them: an opaque
  // box on the transparent canvas gets visible edges once the shimmer bends and splits it.
  if (off > 0) { const gr = c.createLinearGradient(0, ly, 0, ly + fs * 3); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.save(); c.globalAlpha = 1; c.globalCompositeOperation = 'destination-out'; c.fillStyle = gr; c.fillRect(lx - 4, ly, lw + 8, fs * 3); c.restore(); }
  c.restore();
}
