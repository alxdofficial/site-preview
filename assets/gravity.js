// Gravity: the page bends light the way mass does. Three kinds of mass, all in CSS px of the picture being drawn:
//   rod   a thin line of mass (a scanner sweep, a playhead). Light from behind it reaches the eye on both sides.
//   gate  a frame that data falls into and out of. Its ends are horizons: things stretch along the fall and squeeze across it.
//   ring  the round lens. It has no mass and bends nothing: only a plain thin circle is drawn.
// The top and bottom of the screen are horizons too, for the pictures (in shimmer.js) and for the text (below).
export const mass = { rods: [], gates: [], ring: null };
export const clearMass = () => { mass.rods.length = mass.gates.length = 0; mass.ring = null; };
export const rod = (x0, y0, x1, y1, m = 5, reach = 70, a = 1) => { if (mass.rods.length < 3 && a > .01) mass.rods.push([x0, y0, x1, y1, m * a, reach]); };
export const gate = (x, y, w, h, band, out = 1, into = 1) => { if (mass.gates.length < 4) mass.gates.push([x, y, w, h, band, out, into]); };

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
// H: how far the horizon's pull reaches into the screen. top/bottom: its strength now. BOW: how round the horizon is. SQ: squeeze.
export const field = { H: 120, top: 0, bottom: 0, W: innerWidth, V: innerHeight, BOW: .32, SQ: .2, way: 1 };
// way: 1 while the page moves down (things arrive from below), -1 while it moves up. The colours at the two edges follow it.
let lastY = scrollY, push = 0;
// The pull is slight at rest and grows with speed, then relaxes, so whatever you stop on is easy to read.
let rims = null;
export function feel() {
  const y = scrollY, v = Math.abs(y - lastY); if (v > .5) field.way += (Math.sign(y - lastY) - field.way) * .14; lastY = y;
  push += (Math.min(1, v / 26) - push) * (v / 26 > push ? .3 : .055);
  field.W = document.documentElement.clientWidth; field.V = innerHeight; field.H = Math.min(190, Math.max(90, innerHeight * .17));
  const s = still ? 0 : .16 + .76 * push, left = document.documentElement.scrollHeight - innerHeight - y;
  field.top = s * Math.min(1, Math.max(0, y) / 160); field.bottom = s * Math.min(1, Math.max(0, left) / 160) * Math.min(1, Math.max(0, y) / 60);
  // The rim of trapped light along the top and bottom of the screen.
  if (still) return;
  rims ??= ['top', 'bottom'].map((n) => { const e = document.createElement('div'); e.className = 'rim ' + n; e.setAttribute('aria-hidden', 'true'); document.body.append(e); return e; });
  rims.forEach((e, i) => { const on = (Math.max(0, (i ? field.bottom : field.top) - .1) * 1.1).toFixed(2), k = Math.round((.5 + .5 * field.way * (i ? 1 : -1)) * 20) * 5; if (e.on !== on) e.style.opacity = e.on = on; if (e.k !== k) { e.k = k; e.style.setProperty('--in', k + '%'); } });
}

/* ── Text falls through the same horizon: letters of headings, words of paragraphs ── */
const items = [], blocks = new Map();
const pull = (x, S) => x * (1 - S) + S * (2 * x * x - x * x * x), slope = (x, S) => 1 - S + S * (4 * x - 3 * x * x);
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
  document.querySelectorAll('main .btn, main figure > img').forEach((el) => { if (!el.closest('[data-plate], .player, .controls')) add(el, el.parentElement); });
  const ro = new ResizeObserver((es) => es.forEach((e) => { blocks.get(e.target).stale = true; }));
  for (const [b, list] of blocks) { list.stale = true; ro.observe(b); }
}
function measure(b, list, r) {
  list.forEach((it) => { if (it.on) { it.el.style.transform = ''; it.was = ''; } });
  list.forEach((it) => { const q = it.el.getBoundingClientRect(); it.x = q.left + q.width / 2 - r.left; it.y = q.top + q.height / 2 - r.top; it.h = q.height; }); list.stale = false;
}
export function fallText() {
  const { H, W, V, BOW, SQ } = field, jobs = [];
  for (const [b, list] of blocks) { const r = b.getBoundingClientRect(); if (r.bottom < -60 || r.top > V + 60) { if (list.live) jobs.push([list, r, 0]); continue; } if (list.stale) measure(b, list, r); if (list.live || r.top < H * 1.4 || r.bottom > V - H * 1.4) jobs.push([list, r, 1]); }
  for (const [list, r, near] of jobs) {
    let live = false;
    for (const it of list) {
      const X = r.left + it.x, Y = r.top + it.y, low = Y > V / 2, S = low ? field.bottom : field.top, xn = (X - W / 2) / (W / 2), bow = BOW * H * xn * xn, s = (low ? V - Y : Y) + bow;
      if (!near || S < .01 || s >= H || s < -it.h) { if (it.on) { it.el.style.cssText = it.keep; it.on = false; it.was = ''; } continue; }
      // Where the eye sees it: solve pull(v) = s / H, then take the local stretch and squeeze of the bent light.
      // Its top and bottom are followed separately, so stretched lines meet but never run over each other.
      const see = (d) => { const goal = d / H; if (goal <= 0) return d * Math.min(2.6, 1 / Math.max(.05, 1 - S)); if (goal >= 1) return d; let v = goal; for (let i = 0; i < 6; i++) v = Math.min(1, Math.max(.004, v - (pull(v, S) - goal) / Math.max(.12, slope(v, S)))); return v * H; };
      const n0 = see(s - it.h / 2), n1 = see(s + it.h / 2), v = Math.min(1, (n0 + n1) / 2 / H);
      const q = 1 - v, sq = 1 / (1 + SQ * S * q * q), sy = Math.max(.02, (n1 - n0) / it.h), dir = low ? -1 : 1;
      // Letters stay upright: a sideways lean would read as italics.
      const dY = ((n0 + n1) / 2 - s) * dir, dX = (X - W / 2) * (sq - 1), tilt = 2 * BOW * H * xn / (W / 2) * (sy - 1) * dir;
      if (!it.on) { it.keep = it.el.style.cssText; it.on = true; }
      const e = 2.4 * S * q * q; live = true;
      const now = `matrix(${sq.toFixed(4)},${tilt.toFixed(4)},0,${sy.toFixed(4)},${dX.toFixed(2)},${dY.toFixed(2)})`; if (now === it.was) continue; it.was = now; it.el.style.transform = now;
const into = field.way * (low ? 1 : -1), hue = into > 0 ? '165,228,214' : '247,223,201', other = into > 0 ? '247,223,201' : '165,228,214', a = Math.min(1, S * q * q * 1.5 * Math.abs(into));
      it.el.style.textShadow = e > .3 ? `0 ${(e * dir).toFixed(1)}px rgba(${hue},.55), 0 ${(-e * dir).toFixed(1)}px rgba(${other},.35), 0 0 ${(14 * a).toFixed(0)}px rgba(${hue},${(.7 * a).toFixed(2)})` : '';
      it.el.style.color = e > .3 ? `color-mix(in srgb, currentColor, rgb(${hue}) ${(a * 80).toFixed(0)}%)` : '';
      it.el.style.opacity = (1 - .55 * S * q * q * q).toFixed(3);
    }
    list.live = live;
  }
}
if (!still) document.fonts.ready.then(gather);
