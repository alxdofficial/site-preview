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
/* ── The edges of the screen. Whatever crosses one is flattened against it and spreads to the sides, like putty. ──
   Nothing here runs while the page scrolls. Each paragraph, and each horizontal band of a picture, gets one animation tied to
   its own position on the screen, worked out once. The browser then moves it together with the scroll itself, so it can never
   lag behind a finger. Browsers without scroll-tied animations simply show the page flat. No light and no colour. */
const can = !still && 'ViewTimeline' in window && 'animate' in Element.prototype;
const PULL = .24, SPREAD = .09, STEP = 10;     // how far off-screen things are drawn in, how much they widen, px of scroll between key poses
const LAP = 2;                                 // device rows each band repeats below itself, so no hairline shows between bands
let V = innerHeight, W = document.documentElement.clientWidth, Z = 0;
const zone = () => { V = innerHeight; W = document.documentElement.clientWidth; Z = Math.min(150, Math.max(56, V * .16)); }; zone();
// How far from the edge (in Z) a thing really is when it is seen at v, and the way back.
const real = (v, P) => v < 0 ? -P + (1 + 4 * P) * v : v >= 1 ? v : v - P * (1 - v) ** 4;
const seen = (g, P) => { if (g >= 1) return g; if (g <= -P) return (g + P) / (1 + 4 * P); let v = 0; for (let i = 0; i < 9; i++) v -= (real(v, P) - g) / (1 + 4 * P * (1 - v) ** 3); return v; };
const wide = (v, S) => 1 + SPREAD * S * (1 - Math.min(1, Math.max(0, v))) ** 2;

/* One thing: its place in the document (T, L), its size, the x that stays put while it spreads, and how much of the spread fits. */
function pose(o, y, low, end) {
  // The very start and end of the page are left alone.
  const S = low ? Math.min(1, Math.max(0, end - y) / 200) * Math.min(1, Math.max(0, y) / 140) : Math.min(1, Math.max(0, y) / 160), P = Math.max(1e-4, S * PULL);
  const top = o.T - y, bot = top + o.h, n = (d) => seen(d / Z, P);
  const vt = n(low ? V - top : top), vb = n(low ? V - bot : bot), y0 = low ? V - vt * Z : vt * Z, y1 = low ? V - vb * Z : vb * Z;
  const f = (v) => 1 + (wide(v, S) - 1) * o.fit, h = y1 - y0, ty = y0 - top, ax = o.ax;
  if (!o.flare) { const s = (f(vt) + f(vb)) / 2; return `matrix(${s.toFixed(5)},0,0,${(h / o.h).toFixed(5)},${(ax * (1 - s)).toFixed(3)},${ty.toFixed(3)})`; }
  // A band of a picture: its top and bottom widen by different amounts, so its sides lean and every band meets the next exactly.
  const s0 = f(vt), k = s0 / f(vb), g = (k - 1) / o.h, a = h * k / o.h;
  return `matrix3d(${s0.toFixed(6)},0,0,0,${(ax * g).toFixed(8)},${(ty * g + a).toFixed(6)},0,${g.toFixed(9)},0,0,1,0,${(ax * (1 - s0)).toFixed(4)},${ty.toFixed(4)},0,1)`;
}
/* A browser only runs an animation by itself if the thing has no second one. So each thing carries the animation of the edge it is
   nearer to, and changes over around the middle of the screen, where nothing is squashed and the change cannot be seen. */
function attach(o, low) {
  detach(o); o.low = low; if (!o.ready || o.h > V - 2 * Z || o.h < 1) return;
  const end = document.documentElement.scrollHeight - V, D = PULL * Z, y0 = low ? o.T - V - D : o.T - Z, y1 = low ? o.T - V + Z + o.h : o.T + o.h + D; if (y1 < 0 || y0 > end) return;
  const kept = low ? 'poseLow' : 'poseHigh';
  if (!o[kept]) {
    // Key poses sit on the same scroll positions for every band, so neighbours agree in between too.
    const at = [y0]; for (let y = Math.floor(y0 / STEP) * STEP + STEP; y < y1 - .01; y += STEP) at.push(y); at.push(y1);
    o[kept] = at.map((y) => ({ offset: Math.min(1, (y - y0) / (y1 - y0)), transform: pose(o, y, low, end) }));
  }
  const range = low ? [`cover ${-D}px`, `cover ${Z + o.h}px`] : [`cover calc(100% - ${o.eh + Z}px)`, `cover calc(100% + ${D - (o.eh - o.h)}px)`];
  // The inset must be given: left out, the browser takes the page's scroll-padding (the menu's height) as the edge and everything bends too early.
  try { o.run = o.el.animate(o[kept], { timeline: new ViewTimeline({ subject: o.el, axis: 'block', inset: '0px 0px' }), rangeStart: range[0], rangeEnd: range[1], fill: 'none', easing: 'linear' }); } catch (e) { console.warn('edge', e.message); }
}
const detach = (o) => { o.run?.cancel(); o.run = null; };
const owner = new WeakMap(), half = (key, rootMargin) => new IntersectionObserver((es) => es.forEach((e) => {
  const o = owner.get(e.target); if (!o) return; o[key] = e.isIntersecting;
  if (o.up && o.down) { if (!o.run) attach(o, o.low ?? true); } else if (o.up || o.down) { if (!o.run || o.low !== o.down) attach(o, o.down); } else detach(o);
}), { rootMargin });
// Safari on iPhone floats its bar over the page, which carries on beneath it to the end of the glass. Squashing things where Safari says the
// screen ends opened a gap above the bar, so there the foot of the page simply runs on (Alex, 28 Dec). Chrome there has a solid bar.
export const under = /iPhone|iPod/.test(navigator.userAgent) && !/CriOS/.test(navigator.userAgent);
const upper = can && half('up', '70% 0px -50% 0px'), lower = can && !under && half('down', '-50% 0px 70% 0px');
const watch = (o) => { if (owner.get(o.el) === o) return; owner.set(o.el, o); upper.observe(o.el); if (lower) lower.observe(o.el); };
const unwatch = (o) => { detach(o); owner.delete(o.el); if (upper) upper.unobserve(o.el); if (lower) lower.unobserve(o.el); };

/* Pictures are shown as a stack of bands. `strip` keeps them; `fill` copies a finished picture into the ones on screen. */
const strips = [];
export function strip(host) { const s = { host, ground: getComputedStyle(host).getPropertyValue('--ground').trim() || GROUND, bands: [], w: 0, h: 0, d: 1 }; host.classList.add('banded'); strips.push(s); return s; }
export function cutUp(s, w, h, d) {
  if (s.w === w && s.h === h && s.d === d) return; Object.assign(s, { w, h, d });
  const Wd = Math.round(w * d), Hd = Math.round(h * d), ph = can ? Math.round(Math.max(64, Math.round(Z / 2.2 / 8) * 8) * d) : Hd, n = Math.max(1, Math.round(Hd / ph));
  s.bands.splice(n).forEach((b) => { unwatch(b); b.el.remove(); });
  for (let i = 0; i < n; i++) {
    let b = s.bands[i]; if (!b) { const el = document.createElement('canvas'); el.className = 'band'; el.setAttribute('aria-hidden', 'true'); (i ? s.bands[i - 1].el : s.host.querySelector(':scope > .poster, :scope > img') ?? { after: (x) => s.host.prepend(x) }).after(el); b = s.bands[i] = { el, c: el.getContext('2d', { alpha: false }), flare: true }; }
    detach(b); b.ready = false; b.y = i * ph; b.rows = (i === n - 1 ? Hd : (i + 1) * ph) - b.y; const all = b.rows + (i === n - 1 ? 0 : LAP);
    b.el.width = Wd; b.el.height = all; b.el.style.cssText = `top:${b.y / d}px;width:${w}px;height:${all / d}px`; b.h = b.rows / d; b.eh = all / d; b.blank = true;
  }
  lay();
}
const GROUND = getComputedStyle(document.documentElement).getPropertyValue('--ground').trim() || '#1E2224';
export function fill(s, r, srcs, every) {
  const m = PULL * Z + 170;
  for (const b of s.bands) {
    const top = r.top + b.y / s.d; if (!every && (top > V + m || top + b.h < -m)) continue; b.blank = false;
    const { width: w, height: h } = b.el; b.c.fillStyle = s.ground; b.c.fillRect(0, 0, w, h); for (const q of srcs) b.c.drawImage(q, 0, b.y, w, h, 0, 0, w, h);
  }
  if (!s.live) { s.live = true; s.host.classList.add('live'); }
}

/* ── Words move a paragraph at a time ── */
const words = [], photos = [];
const scroller = (el) => { let hit = null; for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const c = getComputedStyle(p); if (/auto|scroll|hidden/.test(c.overflowX + c.overflowY)) hit = p; } return hit; };
function gather() {
  document.querySelectorAll('main h1, main h2, main h3, main p, main li, main figcaption, main .btn, .foot p, .foot .sig').forEach((el) => {
    if (el.closest('nav, .stage, [data-plate], .player, .controls') || (!el.matches('.btn') && el.querySelector('h1, h2, h3, p, li, .btn, button, input'))) return;
    words.push({ el, block: el, fit: 1 });
  });
  document.querySelectorAll('main figure > img').forEach((el) => { if (!el.closest('[data-plate], .player')) photos.push({ el, s: null }); });
}
/* Measure everything flat, share out the gaps between neighbours, and set the animations again. */
let due = 0, last = '';
export function lay() { if (can) { clearTimeout(due); due = setTimeout(measure, 60); } }
function measure() {
  zone(); const loose = strips.filter((s) => !s.host.closest('.stage')); // the opening picture sits in its own frame and never bends
  const every = [...words, ...loose.flatMap((s) => s.bands)]; every.forEach(detach); const Y = scrollY, all = [];
  for (const o of words) {
    // Titles in a sideways strip move as one: the strip itself is the thing that crosses the edge.
    const box = scroller(o.block), el = box ?? o.block; o.el = el; o.skip = words.some((q) => q !== o && q.el === el && words.indexOf(q) < words.indexOf(o)); if (o.skip) continue;
    const r = el.getBoundingClientRect(); if (!r.height) { o.h = 0; continue; } el.classList.add('presses');
    let q = r; if (!box && !el.matches('.btn')) { const g = document.createRange(); g.selectNodeContents(el); const t = g.getBoundingClientRect(); if (t.width) q = t; }
    Object.assign(o, { T: r.top + Y, h: r.height, eh: r.height, L: r.left }); all.push({ o: [o], L: q.left, R: q.right, t: r.top, b: r.bottom, text: true, btn: !box && el.matches('.btn') });
  }
  for (const s of loose) {
    const r = s.host.getBoundingClientRect(); if (!r.height) continue;
    s.bands.forEach((b) => Object.assign(b, { T: r.top + Y + b.y / s.d, L: r.left, fit: 1 })); all.push({ o: s.bands, L: r.left, R: r.right, t: r.top, b: r.bottom });
  }
  const M = parseFloat(getComputedStyle(document.querySelector('.foot') ?? document.body).marginLeft) || 20;
  for (const a of all) {
    // The point that stays put: nearer to the side of the screen a thing already sits on. Things side by side keep out of each other's way, and words stay on the screen.
    const w = a.R - a.L, free = W - w; let ax = free < 24 ? (a.L + a.R) / 2 : Math.min(a.R, Math.max(a.L, a.L * W / free)), l = W * .012, r = W * .988, fit = 1; if (a.btn) { l = Math.max(l, a.L); r = Math.min(r, Math.max(a.R, W - M)); } // a button only spreads inward, so its glow never crosses the page margin
    for (const o of all) if (o !== a && Math.min(a.b, o.b) - Math.max(a.t, o.t) > 2) { if (o.R <= a.L + 1) l = Math.max(l, a.L - (a.L - o.R) * .42); else if (o.L >= a.R - 1) r = Math.min(r, a.R + (o.L - a.R) * .42); }
    if (isFinite(l) || isFinite(r)) {
      const A = SPREAD, gl = Math.max(0, a.L - l), gr = Math.max(0, r - a.R); if (gl + gr < w * A) fit = Math.max(0, (gl + gr) / (w * A));
      ax = Math.min(a.L + (isFinite(gl) ? gl / (A * Math.max(fit, 1e-3)) : w), Math.max(a.R - (isFinite(gr) ? gr / (A * Math.max(fit, 1e-3)) : w), ax));
    }
    a.o.forEach((o) => { o.ax = ax - o.L; o.fit = fit; });
  }
  last = W + ' ' + document.documentElement.scrollHeight; every.forEach((o) => { if (o.skip) return; o.poseLow = o.poseHigh = null; o.ready = true; watch(o); if (o.up || o.down) attach(o, o.up && o.down ? o.low ?? true : !!o.down); });
}
function photo(p) {
  const im = p.el, go = () => {
    if (!im.naturalWidth) return; const r = im.getBoundingClientRect(), d = Math.min(devicePixelRatio, 2); if (!r.width) return; p.s ??= strip(im.parentElement);
    cutUp(p.s, r.width, r.height, d); const q = document.createElement('canvas'), w = q.width = Math.round(r.width * d), h = q.height = Math.round(r.height * d), z = Math.max(w / im.naturalWidth, h / im.naturalHeight), iw = im.naturalWidth * z;
    q.getContext('2d').drawImage(im, (w - iw) / 2, 0, iw, im.naturalHeight * z); fill(p.s, r, [q], true);
  };
  im.addEventListener('load', go); if (im.complete) go(); new ResizeObserver(() => im.complete && go()).observe(im);
}
if (can) document.fonts.ready.then(() => {
  gather(); photos.forEach(photo); measure();
  // The phone's address bar sliding away changes only the height of the window, not the page: nothing to redo.
  new ResizeObserver(() => { if (last !== document.documentElement.clientWidth + ' ' + document.documentElement.scrollHeight) lay(); }).observe(document.body);
  let v = innerHeight; addEventListener('resize', () => { if (Math.abs(innerHeight - v) > 130) { v = innerHeight; lay(); } });
});
