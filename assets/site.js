import { grade, category } from './palette.js';
import { shimmer } from './shimmer.js';
import { mass, clearMass, strip, cutUp, fill } from './gravity.js';
import { pace, beat, pardon } from './pace.js';
import './menu.js';

const root = document.documentElement, still = matchMedia('(prefers-reduced-motion: reduce)').matches, $$ = (s, el = document) => [...el.querySelectorAll(s)];
/* ── Painters load when their picture is close, then the rest while the page is idle. A failed download is tried again. ── */
const PAINT = {}, asked = {}; let CH = null, D3 = null;
const LOAD = {
  worn: () => import('./worn.js').then((m) => m.ready.then(() => { PAINT.worn = m.worn; })), cut: () => import('./cut.js').then((m) => { PAINT.cut = m.cut; }),
  chase: () => import('./chase.js').then((m) => { CH = m; PAINT.chase = m.chase; }), scene: () => import('./cloud.js').then((m) => { D3 = m; return m.load(); }),
  ...Object.fromEntries(['stairs', 'loop', 'residual'].map((k) => [k, () => import(`./${k}.js`).then(async (m) => { await m.ready; PAINT[k] = m[k]; })])),
};
const SCENES = ['rebuild', 'register', 'replay'], thrifty = !!navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType ?? '');
function need(kind) {
  const k = SCENES.includes(kind) ? 'scene' : kind; if (k === 'scene' && !pace.chip) return Promise.resolve();
  return asked[k] ??= LOAD[k]().then(() => { pardon(); plates.forEach((p) => { if (p.kind === k || (k === 'scene' && SCENES.includes(p.kind))) { p.dirty = true; if (k === 'scene') scene3d(p); } }); })
    .catch((e) => { console.warn(k, e.message); setTimeout(() => { asked[k] = null; if (plates.some((p) => p.close && (p.kind === k || (k === 'scene' && SCENES.includes(p.kind))))) need(kind); }, 4000); });
}
function scene3d(p) { if (p.gl !== undefined || !p.close) return; p.gl = null; D3.cloud(p.src).then((g) => { p.gl = g; p.dirty = true; pardon(); }).catch((e) => console.warn(e.message)); }

/* ── Colours, read from the stylesheet ── */
const tint = (n) => getComputedStyle(root).getPropertyValue(n).trim().split(/[ ,]+/).map(Number);
const C = { ink: tint('--ink-rgb'), read: tint('--read-rgb'), answer: tint('--answer-rgb'), ground: tint('--ground-rgb') };

/* ── Glow buttons, from Unify: the light trails the cursor a little, then settles ── */
$$('.btn').forEach((b) => {
  let raf = 0, tx = 50, ty = 50, tp = 0, cx = 50, cy = 50, cp = 0;
  const tick = () => { const q = still ? 1 : .22; cx += (tx - cx) * q; cy += (ty - cy) * q; cp += (tp - cp) * (still ? 1 : .18); b.style.setProperty('--mx', cx.toFixed(2) + '%'); b.style.setProperty('--my', cy.toFixed(2) + '%'); b.style.setProperty('--prox', cp.toFixed(3)); raf = Math.abs(tx - cx) > .1 || Math.abs(ty - cy) > .1 || Math.abs(tp - cp) > .005 ? requestAnimationFrame(tick) : 0; };
  const kick = () => { raf ||= requestAnimationFrame(tick); };
  b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { tp = 1; kick(); } }); b.addEventListener('pointerleave', () => { tp = 0; tx = ty = 50; kick(); });
  b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width * 100; ty = (e.clientY - r.top) / r.height * 100; kick(); });
});

/* ── The email button copies the address. Without scripts, or if copying is refused, it opens a new message instead. ── */
$$('[data-copy]').forEach((b) => {
  let timer = 0; const said = b.parentElement.querySelector('.said');
  b.addEventListener('click', async (e) => {
    e.preventDefault();
    try { await navigator.clipboard.writeText(b.dataset.copy); } catch { location.href = b.href; return; }
    b.setAttribute('data-copied', ''); if (said) said.textContent = 'Email address copied';
    clearTimeout(timer); timer = setTimeout(() => { b.removeAttribute('data-copied'); if (said) said.textContent = ''; }, 2400);
  });
});

/* ── Plates: one clock, one lens per picture ── */
const plates = $$('[data-plate]').map((el, i) => { const cv = el.querySelector('canvas'); cv.remove(); const deep = el.closest('.stage'); return { el, i, C: deep ? { ...C, ground: tint('--deep-rgb') } : C, kind: el.dataset.plate, cv, src: document.createElement('canvas'), out: strip(el), ring: el.querySelector('.lens'), area: el.closest('[data-lens-area]') ?? el, x: 0, y: 0, tx: null, ty: null, seen: false, close: false, dirty: true, last: 0 }; });
const of = (el) => plates.find((p) => p.el === el);
const io = new IntersectionObserver((es) => es.forEach((e) => { of(e.target).seen = e.isIntersecting; }), { rootMargin: '200px' });
const ahead = new IntersectionObserver((es) => es.forEach((e) => { const p = of(e.target); p.close = e.isIntersecting && p.el.dataset.off !== '1'; if (p.close) call(p); }), { rootMargin: thrifty ? '100px' : '900px' });
function call(p) { need(p.kind).then(() => { if (D3 && SCENES.includes(p.kind)) scene3d(p); }); }
// The edge each drawing keeps clear of its own box (same sums as in its file). Reported to the page as --in, so what it draws lands on the page margin.
const hold = (v, a, b) => Math.min(b, Math.max(a, v)), EDGE = { worn: (s) => hold(s * .055, 14, 44), stairs: (s) => hold(s * .055, 16, 44), cut: (s) => hold(s * .045, 12, 28), loop: (s, w, h) => (w >= 640 && w / h >= 1.2 ? hold(s * .042, 16, 30) : hold(s * .036, 13, 26)) };
function edge(p) {
  const f = EDGE[p.kind]; if (!f || p.el.closest('.stage')) return;
  for (let i = 0; i < 3; i++) { const w = p.el.clientWidth, h = p.el.clientHeight, room = p.el.parentElement.getBoundingClientRect().left; if (!w || !h) return; p.el.style.setProperty('--in', Math.round(Math.min(f(Math.min(w, h) / p.k, w / p.k, h / p.k) * p.k, Math.max(0, room))) + 'px'); }
}
// Drawings are laid out in their own units, p.k screen pixels each: 1 on laptops and phones, more on big monitors (--k), so their words and lines keep pace with the page.
function fit(p) { p.k = parseFloat(getComputedStyle(root).getPropertyValue('--k')) || 1; edge(p);
  const r = p.el.getBoundingClientRect(), d = Math.min(devicePixelRatio, pace.now.cap); if (!r.width || !r.height) return; p.w = r.width / p.k; p.h = r.height / p.k; p.d = d * p.k; const W = Math.round(r.width * d), H = Math.round(r.height * d);
  for (const c of [p.cv, p.src]) if (c.width !== W || c.height !== H) { c.width = W; c.height = H; p.done = 0; } cutUp(p.out, r.width, r.height, d); p.dirty = true; pardon(400);
}
const ro = new ResizeObserver((es) => es.forEach((e) => { const p = of(e.target), r = e.contentRect; if (Math.abs(r.width - p.w * p.k) > .5 || Math.abs(r.height - p.h * p.k) > .5) fit(p); }));
plates.forEach((p) => {
  fit(p); io.observe(p.el); ahead.observe(p.el); ro.observe(p.el);
  p.area.addEventListener('pointermove', (e) => { const r = p.el.getBoundingClientRect(); const x = (e.clientX - r.left) / p.k, y = (e.clientY - r.top) / p.k, over = x > p.w * (p.kind === 'rebuild' && p.w > 700 ? .1 : 0) && x < p.w && y > 0 && y < p.h; p.tx = over ? x : null; p.ty = y; });
  for (const n of ['pointerleave', 'pointercancel']) p.area.addEventListener(n, () => { p.tx = null; });
  const im = p.el.querySelector('img:not(.poster img)'); im?.addEventListener('load', () => { p.dirty = true; });
});
pace.change = () => plates.forEach(fit);
// Everything visible is in: fetch the other painters one by one, so scrolling down finds them ready.
const idle = window.requestIdleCallback ?? ((f) => setTimeout(f, 300));
const spare = async () => { if (!thrifty) for (const k of new Set(plates.map((p) => p.kind))) { await need(k); await new Promise((r) => idle(r)); } };
if (document.readyState === 'complete') idle(spare); else addEventListener('load', () => idle(spare));

// The six cameras over the rebuilt scene: small frustums, brightest while they spray.
const RIG = [[.62,.78,.9], [.93,.72,.55], [.66,.86,.7], [.84,.68,.9], [.95,.86,.58], [.58,.82,.86]].map((c) => grade(c.map((v) => Math.round(v * 255))));
function rigs(p, cam, build) {
  if (!p.ov) { p.ov = document.createElement('canvas'); }
  const d = p.d, W = Math.round(p.w * d), H = Math.round(p.h * d); if (p.ov.width !== W || p.ov.height !== H) { p.ov.width = W; p.ov.height = H; }
  const c = p.ov.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, p.w, p.h);
  const pr = (w) => { const q = w.map((v, i) => v - cam.T[i]), z = q[0] * cam.Z[0] + q[1] * cam.Z[1] + q[2] * cam.Z[2]; if (z < .05) return null; const k = cam.f * p.h / z; return [p.w / 2 + (q[0] * cam.X[0] + q[1] * cam.X[1] + q[2] * cam.X[2]) * k, p.h / 2 + (q[0] * cam.Y[0] + q[1] * cam.Y[1] + q[2] * cam.Y[2]) * k]; };
  const spray = build < 2.4 ? 1 : build < 19 ? Math.max(0, 1 - (build - 2.4) / 1.2) : 0;
  p.gl.info.cams.forEach((cm, i) => {
    const M = cm.c2w, col = (j) => [M[0][j], M[1][j], M[2][j]], X = col(0), Y = col(1), Z = col(2), T = col(3), s = .07;
    const at = (u, v) => T.map((t, k) => t + Z[k] * s + X[k] * u * s * .7 + Y[k] * v * s * .52), o = pr(T), q = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)].map(pr);
    if (!o || q.some((x) => !x)) return; // A camera near the picture's edge fades out, so the edge never cuts one in half.
    const room = Math.min(...[o, ...q].map((x) => Math.min(x[0], p.w - x[0], x[1], p.h - x[1]))), near = Math.min(1, Math.max(0, room / 24)); if (!near) return;
    const [r, g, b] = RIG[i], al = (.35 + .55 * spray) * near;
    c.strokeStyle = `rgba(${r},${g},${b},${al})`; c.lineWidth = 1.1; c.beginPath();
    q.forEach((x, k) => { c.moveTo(o[0], o[1]); c.lineTo(x[0], x[1]); }); q.forEach((x, k) => (k ? c.lineTo(x[0], x[1]) : c.moveTo(x[0], x[1]))); c.closePath(); c.stroke();
    c.fillStyle = `rgba(${r},${g},${b},${al})`; c.beginPath(); c.arc(o[0], o[1], 2.2, 0, 7); c.fill();
  });
}

const POSTER = 10; // the moment of the 3D scene shown by assets/poster-*.webp
const replay = { u: .06, play: !still, az: -1.15, el: .55, dist: 2, from: null, to: null, k: 1, cam: null };
let turn = 0;
function frame(ms) {
  const began = performance.now(), now = ms / 1000, lv = pace.now; let painted = 0;
  // Read every picture's place on the screen before anything is written.
  for (const p of plates) p.rect = p.seen ? p.el.getBoundingClientRect() : null;
  for (let n = 0; n < plates.length; n++) {
    const p = plates[(n + turn) % plates.length]; if (!p.seen || p.el.dataset.off === '1' || (still && !p.dirty && !(p.kind === 'replay' && replay.play))) continue;
    // A slower pace paints one picture at a time, each only as often as its level allows. The replay keeps moving, because someone is steering it.
    const wait = p.kind === 'replay' && pace.level > 2 ? 110 : lv.ms;
    if (!p.dirty && (ms - p.last < wait - 5 || (pace.level && painted))) continue;
    // Still off the screen: keep its last frame instead of painting a new one.
    if (p.drawn && !p.dirty && (p.rect.bottom < -60 || p.rect.top > innerHeight + 60)) continue;
    const every = p.dirty, t = still || (pace.level > 2 && p.kind !== 'replay') ? 6 : now, beats = Math.min(12, Math.max(1, (ms - p.last) * .06)); p.last = ms; // beats: 60ths of a second since this picture's last frame
    p.dirty = false; clearMass();
    // The chase has read-outs beside its camera view; its lens stays on the view.
    if (p.kind === 'chase' && !CH) { p.dirty = true; continue; } const V = p.kind === 'chase' ? CH.viewRect(p.w, p.h) : { x: 0, y: 0, w: p.w, h: p.h };
    const R = p.kind === 'chase' ? Math.min(420, Math.min(V.w, V.h) / 2 - 2, Math.max(110, Math.min(V.w, V.h) * .4)) : Math.min(320, Math.max(innerWidth < 761 ? 66 : 88, Math.min(V.w, V.h) * .27)), band = false;
    // Nobody touching it: the lens wanders by itself.
    let ix = p.w * (.5 + .27 * Math.sin(t * .27 + p.i)), iy = p.h * (.5 + .17 * Math.sin(t * .41 + p.i * 2)); if (p.kind === 'rebuild' && !still) {
      const phase = (t - (p.t0 ?? t)) * .52;
      ix = p.w * (.5 + .145 * Math.tanh(1.6*Math.cos(phase)));
      iy = p.h * (.49 + .125 * Math.tanh(1.7*Math.cos(phase-.65)));
    }
    if (p.kind === 'chase') { const a = CH.prey(p.w, p.h, t - .4); ix = a[0] + Math.sin(t * .5) * R * .3; iy = a[1] + Math.cos(t * .37) * R * .25; }
    if (p.el.dataset.at) { const [ax, ay] = p.el.dataset.at.split(',').map(Number); ix = p.w * (ax + .05 * Math.sin(t * .3)); iy = p.h * (ay + .05 * Math.cos(t * .37)); }
    const RR = band ? Math.min(p.w * (p.w < 700 ? .4 : .24), 460) : R, keep = (v, a, b) => a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v));
    // The whole ring always stays inside its picture, so an edge never cuts it.
    const gx = keep(p.tx ?? ix, V.x + RR + 1, V.x + V.w - RR - 1), gy = keep(p.tx == null ? iy : p.ty, V.y + R + 1, V.y + V.h - R - 1);
    const e = p.x || p.y ? 1 - (1 - (p.tx == null ? .035 : .16)) ** beats : 1; p.x += (gx - p.x) * e; p.y += (gy - p.y) * e;
    if (p.ring) { p.ring.style.transform = band ? `translate(${(p.x - RR) * p.k}px,0)` : `translate(${(p.x - R) * p.k}px,${(p.y - R) * p.k}px)`; p.ring.style.width = RR * 2 * p.k + 'px'; p.ring.style.height = band ? '100%' : R * 2 * p.k + 'px'; }
    const d = p.d;
    if (p.kind === 'rebuild') {
      if (!p.gl) continue; const tall = p.w < 700; p.gl.most = lv.points; D3.refine(lv.points);
      // Arrived quickly: the scene is built from nothing. Arrived late: carry on from the finished scene the still picture shows.
      p.t0 ??= t - (t > 2.6 ? POSTER : 0); const T = t - p.t0; p.gl.setPose(still ? .3 : (T * .028) % 1);
      const cam = D3.orbit([.42, 0, .2], tall ? 2.1 : 1.8, -1.05 + (still ? 0 : Math.sin(T * .09) * .37), .5, 1.18), build = still || pace.level > 2 ? 99 : Math.min(18, T + .34);
      p.gl.draw(cam, { ink: C.ink.map((v) => v / 255), lens: [p.x * d, p.y * d], R: R * d, size: .0095, feather: .98, grain: .52, mid: [.45, .02, 0], build });
      rigs(p, cam, build);
    } else if (p.kind === 'register') {
      if (!p.gl) continue; const cam = p.gl.info.cams.find((c) => c.name === p.el.dataset.cam); p.gl.most = lv.points; D3.refine(lv.points); p.gl.setPose(+p.el.dataset.u); if (p.gl.fresh) { p.gl.fresh = false; p.done = 0; }
      if (!p.done || p.dw !== p.src.width || p.count !== p.gl.count) { p.gl.draw(D3.fromPhoto(cam), { ink: [1, 1, 1], lens: [0, 0], R: 1, size: .0105, full: 1 }); p.done = 1; p.dw = p.src.width; p.count = p.gl.count; }
      // The photo and the rebuilt view go into one picture, so both bend together at the screen's edges.
      const im = p.el.querySelector('img:not(.poster img)'); if (im?.complete && im.naturalWidth) {
        p.mix ??= document.createElement('canvas'); const m = p.mix; if (m.width !== p.src.width || m.height !== p.src.height) { m.width = p.src.width; m.height = p.src.height; }
        const c = m.getContext('2d'), z = Math.max(m.width / im.naturalWidth, m.height / im.naturalHeight), iw = im.naturalWidth * z, ih = im.naturalHeight * z;
        c.drawImage(im, (m.width - iw) / 2, (m.height - ih) / 2, iw, ih); c.save(); c.beginPath(); c.arc(p.x * d, p.y * d, R * d, 0, 7); c.clip(); c.drawImage(p.src, 0, 0); c.restore();
      } else { p.dirty = true; continue; }
    } else if (p.kind === 'replay') {
      if (!p.gl) continue; const most = pace.level < 2 ? Infinity : lv.points; p.gl.most = most; D3.refine(most); const s = replay;
      // Use recording time. Skip long gaps when returning from a background tab.
      const dt = ms - (s.last ?? ms);
      if (s.play && dt > 0 && dt < 350) s.u = (s.u + dt / 1000 / p.gl.info.seconds) % 1;
      s.last = ms;
      p.gl.setPose(s.u);
      s.on?.();
      const free = D3.orbit([.45, 0, .1], s.dist * (p.w < p.h ? 1.12 : 1), s.az, s.el, 1.12); let view = free;
      if (s.to || s.from) { s.k = Math.min(1, s.k + (still ? 1 : .022 * beats)); const q = 1 - (1 - s.k) ** 4; view = D3.blend(s.from ?? free, s.to ?? free, q); if (s.k === 1 && !s.to) s.from = null; } s.view = view;
      p.gl.draw(view, { ink: C.ink.map((v) => v / 255), lens: [0, 0], R: 1, size: .0105, full: 1, feather: 1.0 });
    } else {
      const paint = PAINT[p.kind]; if (!paint) { p.dirty = true; continue; } const c = p.src.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, p.w, p.h);
      // Pictures without a lens are drawn once, as the model's reading.
      if (!p.ring) paint(c, p.w, p.h, t, true, p.C, [0, p.w]);
      else { paint(c, p.w, p.h, t, false, p.C); clearMass(); c.save(); c.beginPath(); band ? c.rect(p.x - RR, 0, RR * 2, p.h) : c.arc(p.x, p.y, R, 0, 7); c.clip(); c.clearRect(0, 0, p.w, p.h);
        paint(c, p.w, p.h, t, true, p.C, [p.x - RR, p.x + RR], [p.x, p.y, R]); c.restore(); }
    }
    // Every picture passes through the same shimmer on its way to the screen.
    if (p.ring) mass.ring = [p.x, p.y, R];
    const done = p.kind === 'register' && p.mix ? p.mix : p.src;
    if (lv.film && pace.chip) { shimmer(done, p.cv, t, p.d, p.i); fill(p.out, p.rect, p.ov ? [p.cv, p.ov] : [p.cv], every); } else { root.classList.add('no-bend'); fill(p.out, p.rect, p.ov ? [done, p.ov] : [done], every); }
    p.drawn = true; painted++;
  }
  turn = (turn + 1) % Math.max(1, plates.length); if (!still) beat(ms, performance.now() - began, painted);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ── Contents: pointing at a title changes the picture ── */
const rows = $$('.contents a'), stage = $$('.stage [data-plate]');
function show(id) {
  rows.forEach((a) => a.toggleAttribute('data-on', a.dataset.for === id));
  stage.forEach((s) => { const on = s.dataset.id === id; clearTimeout(s.t); if (on) { s.dataset.off = '0'; s.classList.add('on'); } else { s.classList.remove('on'); s.t = setTimeout(() => { s.dataset.off = '1'; }, 700); } const p = plates.find((q) => q.el === s); if (on) { p.dirty = true; p.close = true; call(p); } });
}
rows.forEach((a) => { a.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && show(a.dataset.for)); a.addEventListener('focus', () => show(a.dataset.for)); });
if (rows.length) show(new URLSearchParams(location.search).get('show') ?? 'rebuild');
// No hover on touch screens: the picture moves through the four projects by itself, and the bars over it show which.
const ticks = $$('.ticks i'), list = document.querySelector('.contents');
if (rows.length && matchMedia('(hover: none)').matches) {
  root.classList.add('cycle'); const ids = rows.map((a) => a.dataset.for), wait = 7000; let k = 0, timer = 0, held = false, quiet = 0;
  // On upright phones the titles stand in a sideways strip, one at a time; elsewhere the list is laid out whole and this is a no-op.
  const strip = () => list.scrollWidth > list.clientWidth + 2, at = (i) => rows[i].parentElement.offsetLeft - rows[0].parentElement.offsetLeft;
  const roll = (smooth) => { if (strip()) list.scrollTo({ left: at(k), behavior: smooth && !still ? 'smooth' : 'auto' }); };
  const go = (n, smooth = true) => {
    k = (n + ids.length) % ids.length; show(ids[k]); held = false; root.classList.remove('held');
    // The lit bar restarts from empty each time, so it always matches the timer.
    ticks.forEach((b, i) => { b.dataset.s = i < k ? 'past' : 'next'; }); void ticks[k]?.offsetWidth; if (ticks[k]) ticks[k].dataset.s = 'now';
    roll(smooth); clearTimeout(timer); timer = still ? 0 : setTimeout(next, wait);
  };
  const next = () => { if (document.hidden || held) { timer = setTimeout(next, 500); return; } go(k + 1); };
  root.style.setProperty('--cycle', wait / 1000 + 's'); go(ids.indexOf(rows.find((a) => a.hasAttribute('data-on'))?.dataset.for ?? ids[0]), false);
  // A swipe on the title moves between projects. The cycle pauses once the strip moves under a finger, and starts again from whichever title it settles on.
  const settle = () => { clearTimeout(quiet); if (held || !strip()) return; let best = 0; rows.forEach((a, i) => { if (Math.abs(at(i) - list.scrollLeft) < Math.abs(at(best) - list.scrollLeft)) best = i; }); if (best !== k || !timer) go(best); };
  const later = () => { clearTimeout(quiet); quiet = setTimeout(settle, 140); };
  let down = false;
  list.addEventListener('touchstart', () => { down = true; }, { passive: true });
  for (const n of ['touchend', 'touchcancel']) list.addEventListener(n, () => { down = false; if (held) { held = false; later(); } }, { passive: true });
  list.addEventListener('scroll', () => { if (down && !held) { held = true; clearTimeout(timer); timer = 0; root.classList.add('held'); } if (!down) later(); }, { passive: true });
  list.addEventListener('scrollend', () => { if (!down) settle(); });
  // In the strip, tapping a faded title brings it forward; tapping the lit one opens its section. Keyboard focus brings a title forward too.
  rows.forEach((a, i) => {
    a.addEventListener('click', (e) => { if (strip() && i !== k) { e.preventDefault(); go(i); } });
    a.addEventListener('focus', () => { if (a.matches(':focus-visible') && i !== k) go(i); });
  });
}

/* ── Project page: replay, turn, jump to a camera ── */
const box = document.querySelector('[data-plate="replay"]');
if (box) {
  const s = replay, bar2 = document.querySelector('#time'), play = document.querySelector('#play'), cams = $$('.cams button');
  const say = () => { play.querySelector('.label').textContent = s.play ? 'Pause' : 'Play'; }; say();
  s.on = () => { if (!s.hold) bar2.value = s.u * 1000; bar2.style.setProperty('--v', bar2.value / 10 + '%'); };
  play.onclick = () => { s.last = null; s.play = !s.play; plates.forEach((p) => { p.dirty = true; }); say(); };
  bar2.addEventListener('input', () => { s.u = bar2.value / 1000; s.play = false; say(); plates.forEach((p) => { p.dirty = true; }); });
  const leave = () => { if (!s.to) return; s.from = s.view; s.to = null; s.k = 0; of(box).dirty = true; cams.forEach((c) => c.setAttribute('aria-pressed', 'false')); };
  let at; box.addEventListener('pointerdown', (e) => { at = [e.clientX, e.clientY]; box.setPointerCapture(e.pointerId); });
  box.addEventListener('pointermove', (e) => { if (!at) return; const dx = e.clientX - at[0], dy = e.clientY - at[1]; at = [e.clientX, e.clientY]; leave(); s.az -= dx * .006; s.el = Math.min(1.35, Math.max(.12, s.el + dy * .004)); plates.forEach((p) => { p.dirty = true; }); });
  for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, () => { at = null; });
  box.addEventListener('keydown', (e) => { const m = { ArrowLeft: [.12, 0], ArrowRight: [-.12, 0], ArrowUp: [0, .08], ArrowDown: [0, -.08] }[e.key]; if (!m) return; e.preventDefault(); leave(); s.az += m[0]; s.el = Math.min(1.35, Math.max(.12, s.el + m[1])); plates.forEach((p) => { p.dirty = true; }); });
  cams.forEach((b) => b.addEventListener('click', () => { const p = plates.find((q) => q.kind === 'replay'); if (!p.gl) return; const on = b.getAttribute('aria-pressed') === 'true'; if (on) return leave(); s.from = s.view; s.to = D3.fromPhoto(p.gl.info.cams.find((c) => c.name === b.dataset.cam)); s.k = 0; p.dirty = true; cams.forEach((c) => c.setAttribute('aria-pressed', String(c === b))); }));
}
window.mock = { plates, replay, pace };
