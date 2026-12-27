// Gravity: the page bends light the way mass does. Three kinds of mass, all in CSS px of the picture being drawn:
//   rod   a thin line of mass (a scanner sweep, a playhead). Light from behind it reaches the eye on both sides.
//   gate  a frame that data falls into and out of. Its ends are horizons: things stretch along the fall and squeeze across it.
//   ring  the round lens. It has no mass and bends nothing: only a plain thin circle is drawn.
// The top and bottom of the screen press on whatever crosses them: see below.
export const mass = { rods: [], gates: [], ring: null };
export const clearMass = () => { mass.rods.length = mass.gates.length = 0; mass.ring = null; };
export const rod = (x0, y0, x1, y1, m = 5, reach = 70, a = 1) => { if (mass.rods.length < 3 && a > .01) mass.rods.push([x0, y0, x1, y1, m * a, reach]); };
export const gate = (x, y, w, h, band, out = 1, into = 1) => { if (mass.gates.length < 4) mass.gates.push([x, y, w, h, band, out, into]); };

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
/* ── The edges of the screen. Whatever crosses one is flattened against it and smears out to the sides, like putty. ──
   In the last H px before an edge the page is compressed: things still off screen are already squashed into view,
   and the closer to the edge, the flatter and wider they get. No light and no colour. */
const KEEP = 40; // drawn past the edge, so a late frame never shows a gap
export const field = { H: 200, top: 0, bottom: 0, y: 0, off: 0, W: innerWidth, V: innerHeight, DEPTH: 1.3, SPREAD: .95 };
let lastY = scrollY, push = 0, strips = null;
// Gentle at rest and strong while scrolling, so whatever you stop on is easy to read.
export function feel() {
  const y = scrollY, v = Math.abs(y - lastY); lastY = y;
  push += (Math.min(1, v / 22) - push) * (v / 22 > push ? .3 : .06);
  field.W = document.documentElement.clientWidth; field.V = innerHeight; field.H = Math.min(240, Math.max(110, innerHeight * .24));
  const s = still ? 0 : .34 + .66 * push, left = document.documentElement.scrollHeight - innerHeight - y;
  field.top = s * Math.min(1, Math.max(0, y) / 160); field.bottom = s * Math.min(1, Math.max(0, left) / 160) * Math.min(1, Math.max(0, y) / 60);
  if (still) return;
  // The browser paints a page scrolled to a fraction of a pixel at the nearest whole one.
  field.y = Math.round(y * devicePixelRatio) / devicePixelRatio; field.off = y - field.y;
  // Pictures are redrawn into two strips that lie on the page itself, so they scroll in step with it.
  strips ??= ['top', 'bottom'].map((n) => { const cv = document.createElement('canvas'); cv.className = 'edge'; cv.setAttribute('aria-hidden', 'true'); document.body.prepend(cv); return { cv, c: cv.getContext('2d'), low: n === 'bottom', used: false }; });
  const d = Math.min(devicePixelRatio, 2), hh = Math.round(field.H);
  for (const e of strips) {
    e.keep = e.low ? Math.min(KEEP, Math.max(0, Math.floor(left))) : Math.min(KEEP, Math.floor(y)); e.d = d; e.h = hh;
    const w = Math.round(field.W * d), h = (hh + KEEP) * d; if (e.cv.width !== w || e.cv.height !== h) { e.cv.width = w; e.cv.height = h; e.cv.style.width = field.W + 'px'; e.cv.style.height = hh + KEEP + 'px'; }
    if (e.used) { e.c.setTransform(1, 0, 0, 1, 0, 0); e.c.clearRect(0, 0, w, h); } else if (e.shown) { e.cv.style.display = 'none'; e.shown = false; }
    e.used = false; e.y = field.y;
  }
}
// How far from the edge (in H) a thing really is when it is seen at v, and the way back.
const real = (v, P) => v < 0 ? -P + (1 + 4 * P) * v : v >= 1 ? v : v - P * (1 - v) ** 4;
const seen = (g, P) => { if (g >= 1) return g; if (g <= -P) return (g + P) / (1 + 4 * P); let v = 0; for (let i = 0; i < 9; i++) v -= (real(v, P) - g) / (1 + 4 * P * (1 - v) ** 3); return v; };
const wide = (v, S) => 1 + field.SPREAD * S * (1 - Math.min(1, Math.max(0, v))) ** 3;
// The point that stays put while something spreads: nearer to whichever side of the screen it already sits on, so it fills the screen instead of leaving it.
const anchor = (L, R) => { const free = field.W - (R - L); return free < 24 ? (L + R) / 2 : Math.min(R, Math.max(L, L * field.W / free)); };

// Things side by side share the gap between them, so nothing smears over its neighbour. Words also stay on the screen; pictures may run off it.
const fences = new Map(); let fenced = false;
function fence() {
  fenced = true; fences.clear(); const all = [], { W } = field;
  for (const [b, list] of blocks) { const r = b.getBoundingClientRect(); if (list.stale) measure(b, list, r); if (r.height) all.push({ key: list, L: r.left + list.l, R: r.left + list.r, t: r.top, b: r.bottom, text: true }); }
  document.querySelectorAll('main [data-plate] > canvas:not(.rig), main figure > img').forEach((el) => { if (el.closest('.stage')) return; const r = el.getBoundingClientRect(); if (r.height) all.push({ key: el, L: r.left, R: r.right, t: r.top, b: r.bottom }); });
  for (const a of all) {
    let l = a.text ? Math.min(a.L, W * .012) : -Infinity, r = a.text ? Math.max(a.R, W * .988) : Infinity;
    for (const o of all) if (o !== a && Math.min(a.b, o.b) - Math.max(a.t, o.t) > 2) { if (o.R <= a.L) l = Math.max(l, a.L - (a.L - o.R) * .42); else if (o.L >= a.R) r = Math.min(r, a.R + (o.L - a.R) * .42); }
    // A picture with a neighbour on one side leans only a little way off the screen on the other.
    if (!a.text && isFinite(l) !== isFinite(r)) { if (isFinite(l)) r = Math.max(a.R, W * 1.1); else l = Math.min(a.L, -W * .1); }
    const w = a.R - a.L, D = r - l, A = field.SPREAD, L = a.L, R = a.R;
    // [the point that stays put, how much of the full spread fits]
    fences.set(a.key, isFinite(D) ? (D - w < 1 ? [(L + R) / 2, 0] : [(L * D - l * w) / (D - w), Math.min(1, (D / w - 1) / A)]) : isFinite(l) ? [L + (L - l) / A, 1] : isFinite(r) ? [R - (r - R) / A, 1] : [anchor(L, R), 1]);
  }
}
addEventListener('load', () => { fenced = false; }); addEventListener('resize', () => { fenced = false; });

/* Pictures: `cv` is what is on the page at `r`; `srcs` are the canvases or images that make it up. */
export function press(cv, r, srcs = [cv], alpha = 1) {
  if (!strips) return;
  // The browser snaps a picture to whole device pixels; the squash has to meet it on the same row.
  const u = devicePixelRatio, snap = (n) => Math.round(n * u) / u, at = r.top + field.off - (srcs[0] !== cv && cv.nudge || 0), top0 = snap(at), hgt = snap(at + r.height) - top0, rest = r.height - hgt; r = { left: r.left, right: r.right, width: r.width, top: top0, height: hgt, bottom: top0 + hgt };
  let cutT = 0, cutB = 0;
  for (const e of strips) {
    const S = e.low ? field.bottom : field.top, P = S * field.DEPTH, H = e.h, V = field.V; if (S < .01) continue;
    // Near and far side of the picture, as distances from this edge.
    const a = e.low ? V - r.bottom : r.top, b = e.low ? V - r.top : r.bottom; if (a >= H || b <= -H * P - KEEP) continue;
    if (e.low) cutB = Math.min(r.height, H - a); else cutT = Math.min(r.height, H - a);
    if (!e.used) { e.used = true; if (!e.shown) { e.cv.style.display = 'block'; e.shown = true; } e.cv.style.transform = `translateY(${(e.low ? e.y + V - H : e.y - KEEP).toFixed(3)}px)`; }
    const c = e.c, d = e.d, [ax, fit] = fences.get(cv) ?? [anchor(r.left, r.right), 1], from = Math.max(-e.keep, Math.floor(seen(a / H, P) * H)), to = Math.min(H, Math.ceil(seen(b / H, P) * H));
    c.setTransform(d, 0, 0, d, 0, 0); c.globalCompositeOperation = 'lighter'; // equal shares that add up to one, so see-through parts keep their brightness
    for (let v = from; v < to; v++) {
      const s0 = Math.max(a, real(v / H, P) * H), s1 = Math.min(b, real((v + 1) / H, P) * H); if (s1 <= s0) continue;
      const m = (v + .5) / H, sx = 1 + (wide(m, S) - 1) * fit, x = ax + (r.left - ax) * sx, w = r.width * sx, dy = e.low ? H - v - 1 : KEEP + v, top = e.low ? b - s1 : s0 - a;
      // The smear: the same line laid down a few times, drawn out sideways.
      const o = 34 * S * (1 - Math.max(0, Math.min(1, m))) ** 4, n = o < 1 ? 0 : Math.min(3, Math.ceil(o / 5));
      for (const q of srcs) { const qw = q.width, k = qw / r.width; for (let i = 0; i <= n * 2; i++) { const f = i ? Math.ceil(i / 2) / n * (i % 2 ? 1 : -1) : 0; c.globalAlpha = alpha / (n * 2 + 1); c.drawImage(q, 0, top * k, qw, (s1 - s0) * k, x + f * o, dy, w, 1); } }
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  const clip = cutT + cutB >= r.height ? 'inset(100%)' : cutT || cutB ? `inset(${cutT.toFixed(4)}px 0 ${(cutB && cutB + rest).toFixed(4)}px 0)` : '';
  const nudge = clip ? +(top0 - at).toFixed(4) : 0;
  for (const q of new Set([cv, ...srcs])) { if (q.pressed !== clip) { q.pressed = clip; q.style.clipPath = clip; } if ((q.nudge || 0) !== nudge) { q.nudge = nudge; q.style.translate = nudge ? `0 ${nudge}px` : ''; } }
}

/* ── Text: letters of headings, words of paragraphs ── */
const items = [], blocks = new Map(), photos = [];
function split(node, letters) {
  const p = node.parentElement, out = document.createDocumentFragment(), made = [], parts = node.data.split(/([ \n\t]+|(?<=[a-z]-)(?=[a-z]))/i).filter(Boolean); // a hyphenated word may still wrap at its hyphen
  // A word that touches a neighbouring element without a space stays plain text, so punctuation never wraps on its own.
  const glued = [!!node.previousSibling && !/^\s/.test(node.data), !!node.nextSibling && !/\s$/.test(node.data)], words = parts.filter((s) => s.trim());
  let k = 0;
  for (const s of parts) {
    if (!s.trim()) { out.append(s); continue; }
    const first = k === 0, last = k === words.length - 1; k++;
    // A comma straight after a bold name rides inside that name's last word, in its own weight and colour, so the two bend as one.
    if (first && glued[0] && !letters) { const host = [...(node.previousSibling.querySelectorAll?.('.fall') ?? [])].pop(); if (host) { const cs = getComputedStyle(p), t = document.createElement('span'); t.textContent = s; t.style.fontWeight = cs.fontWeight; t.style.color = cs.color; host.append(t); continue; } }
    if ((first && glued[0]) || (last && glued[1])) { out.append(s); continue; }
    const w = document.createElement('span'); w.className = 'fall';
    if (letters) for (const ch of s) { const l = document.createElement('span'); l.className = 'fall'; l.textContent = ch; w.append(l); made.push(l); } else { w.textContent = s; made.push(w); }
    out.append(w);
  }
  p.replaceChild(out, node); return made;
}
function gather() {
  const add = (el, block) => { const it = { el, block, on: false }; items.push(it); if (!blocks.has(block)) blocks.set(block, []); blocks.get(block).push(it); };
  document.querySelectorAll('main h1, main h2, main h3, main p, main li, main figcaption, .foot p, .foot .sig').forEach((b) => {
    if (b.closest('nav, .stage, [data-plate], .player, .controls') || b.querySelector('h1, h2, h3, p, li, .btn, button, input')) return;
    const big = /^H[12]$/.test(b.tagName), nodes = [], it = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); while (it.nextNode()) if (it.currentNode.data.trim()) nodes.push(it.currentNode);
    // Splitting a heading into letters drops its kerning, so each letter's natural place is measured first and restored after.
    const fs = parseFloat(getComputedStyle(b).fontSize), nat = [];
    if (big) { const text = b.textContent.replace(/\s+/g, ' ').trim(); for (const n of nodes) { const r = document.createRange(); for (let i = 0; i < n.data.length; i++) if (n.data[i].trim()) { r.setStart(n, i); r.setEnd(n, i + 1); const q = r.getBoundingClientRect(); nat.push([q.left, q.top]); } } b.setAttribute('aria-label', text); }
    const made = nodes.flatMap((n) => { if (/flex|grid/.test(getComputedStyle(n.parentElement).display)) { const s = document.createElement('span'); n.replaceWith(s); s.append(n); } return split(n, big); });
    if (big && made.length === nat.length) { let off = 0, y = null; const now = made.map((l) => l.getBoundingClientRect()); made.forEach((l, i) => { if (y === null || Math.abs(nat[i][1] - y) > 4) { y = nat[i][1]; off = nat[i][0] - now[i].left; return; } const d = nat[i][0] - now[i].left - off; if (Math.abs(d) > .02) l.style.marginLeft = (d / fs).toFixed(4) + 'em'; off += d; }); }
    made.forEach((el) => add(el, b));
  });
  document.querySelectorAll('main .btn').forEach((el) => { if (!el.closest('[data-plate], .player, .controls')) add(el, el.parentElement); });
  document.querySelectorAll('main figure > img').forEach((el) => { if (!el.closest('[data-plate], .player')) photos.push(el); });
  const ro = new ResizeObserver((es) => es.forEach((e) => { blocks.get(e.target).stale = true; }));
  for (const [b, list] of blocks) { list.stale = true; ro.observe(b); }
}
function measure(b, list, r) {
  list.forEach((it) => { if (it.on) { it.el.style.transform = ''; it.was = ''; } });
  list.forEach((it) => { const q = it.el.getBoundingClientRect(); it.x = q.left + q.width / 2 - r.left; it.y = q.top + q.height / 2 - r.top; it.h = q.height; it.w = q.width; }); list.l = Math.min(...list.map((it) => it.x - it.w / 2)); list.r = Math.max(...list.map((it) => it.x + it.w / 2)); list.stale = false;
}
export function fallText() {
  const { H, V } = field, jobs = [], out = H * (1 + field.DEPTH) + 60; if (!fenced && blocks.size) fence();
  for (const im of photos) { const r = im.getBoundingClientRect(); if (im.complete && im.naturalWidth && r.bottom > -out && r.top < V + out) jobs.push([im, r]); }
  for (const [b, list] of blocks) { const r = b.getBoundingClientRect(); if (r.bottom < -out || r.top > V + out) { if (list.live) jobs.push([list, r, 0]); continue; } if (list.stale) { measure(b, list, r); fenced = false; } if (list.live || r.top < H || r.bottom > V - H) jobs.push([list, r, 1]); }
  for (const [list, r, near] of jobs) {
    if (list.naturalWidth) { // A photo is copied once at its size on the page, so its rows line up exactly.
      const d = Math.min(devicePixelRatio, 2), w = Math.round(r.width * d), h = Math.round(r.height * d), q = list.copy ??= document.createElement('canvas');
      if (q.width !== w || q.height !== h || q.from !== list.currentSrc) { q.width = w; q.height = h; q.from = list.currentSrc; const z = Math.max(w / list.naturalWidth, h / list.naturalHeight), iw = list.naturalWidth * z, ih = list.naturalHeight * z; q.getContext('2d').drawImage(list, (w - iw) / 2, 0, iw, ih); }
      press(list, r, [q]); continue;
    }
    let live = false; const [ax, fit] = fences.get(list) ?? [anchor(r.left + list.l, r.left + list.r), 1];
    for (const it of list) {
      const X = r.left + it.x, Y = r.top + it.y, low = Y > V / 2, S = low ? field.bottom : field.top, P = S * field.DEPTH, s = low ? V - Y : Y;
      if (!near || S < .01 || s - it.h / 2 >= H || s + it.h / 2 < -H * P - KEEP) { if (it.on) { it.el.style.cssText = it.keep; it.on = false; it.was = ''; } continue; }
      // Its top and bottom are followed separately, so flattened lines pile up but never cross.
      const n0 = seen((s - it.h / 2) / H, P) * H, n1 = seen((s + it.h / 2) / H, P) * H, v = (n0 + n1) / 2 / H, sx = 1 + (wide(v, S) - 1) * fit, sy = Math.max(.02, (n1 - n0) / it.h);
      if (!it.on) { it.keep = it.el.style.cssText; it.on = true; } live = true;
      const now = `matrix(${sx.toFixed(4)},0,0,${sy.toFixed(4)},${((X - ax) * (sx - 1)).toFixed(2)},${(((n0 + n1) / 2 - s) * (low ? -1 : 1)).toFixed(2)})`; if (now === it.was) continue; it.was = now; it.el.style.transform = now;
      // The smear: faint copies in the text's own colour, straight out to the sides. Never a halo.
      const o = 9 * S * (1 - Math.min(1, Math.max(0, v))) ** 3, ink = (n) => `color-mix(in srgb, currentColor ${n}%, transparent)`;
      it.el.style.textShadow = o > .6 ? `${(o * .5).toFixed(1)}px 0 ${ink(45)}, ${(-o * .5).toFixed(1)}px 0 ${ink(45)}, ${o.toFixed(1)}px 0 2px ${ink(30)}, ${(-o).toFixed(1)}px 0 2px ${ink(30)}` : '';
    }
    list.live = live;
  }
}
if (!still) document.fonts.ready.then(gather);
