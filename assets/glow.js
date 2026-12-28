// Button light. A force inside each button holds wispy light (cirrus, sun through trees) out in its corners. The cursor weakens
// that force: a little from far away, more on the side it is near, and completely on the button, so the light rushes in and fills it.
// On a phone the last place touched is the cursor, so the light leans as buttons scroll past it.
// One small WebGL canvas draws every button in turn; each button keeps a copy. Without WebGL the CSS corners in site.css stay.
import { pace } from './pace.js';
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, root = document.documentElement, buttons = [...document.querySelectorAll('.btn')];
const VS = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }';
const FS = `precision highp float;
uniform vec2 S, M, V; uniform vec3 g; uniform float D, H, F, T, W, A, K, sd;
float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; } return s / .94; }
void main(){
  vec2 p = vec2(gl_FragCoord.x, H - gl_FragCoord.y) / D, c = S * .5;
  float f = clamp(F, 0., 1.), go = 1. - f, rush = 4. * f * go;
  // The cursor weakens the force on its own side: the empty middle moves away from it.
  vec2 to = M - c, dir = to / max(length(to), 1.); vec2 hole = c - dir * W * S * (f * vec2(.11, .2) + rush * vec2(.2, .1));
  // r: 0 in the empty middle, 1 in the corners. Light runs along the edges more easily than it reaches inward.
  vec2 q = abs(p - hole) / (c + abs(hole - c)); vec2 e = (1. - q) * c * vec2(.5, 1.);
  float r = 1. - length(max(e, 0.)) / length(c * vec2(.5, 1.)); float deep = min(p.x, min(p.y, min(S.x - p.x, S.y - p.y))), rim = exp(-deep / 4.);
  r += rim * .36 * f * (1. - r);
  // Once the force starts to give, the empty middle is a round pocket that closes, not a cross.
  r = mix(length((p - hole) / (c + abs(hole - c))) * .72, r, smoothstep(.72, 1., f));
  float ragged = fbm(p * vec2(.035, .06) + sd + vec2(T * .05, -T * .03)) - .5;
  float hold = mix(-.16, .6, F) + ragged * (.3 * f + .55 * rush), s = (r - hold) / max(1. - hold, .05);
  float mask = smoothstep(0., .05 + .95 * f, s);
  // Where this light would be if nothing pushed it: squeezed towards the corners at rest, stirred while it rushes, dragged by the cursor.
  vec2 m = c + (p - c) * mix(1., clamp(s, 0., 1.) * .8 + .1, f); float near = exp(-dot(p - M, p - M) / (S.y * S.y * .8));
  m += (p - M) * near * go * .45 + V * .5 - dir * W * f * 9.;
  m += (vec2(n(p * .035 + sd + T * .15), n(p * .035 - sd - T * .15)) - .5) * (8. + 40. * rush);
  // Cirrus: long, soft, combed wisps. Rays: shafts of sun fanning out from above the top left corner, broken up by the wisps.
  vec2 k = mat2(.94, -.34, .34, .94) * m; float bend = n(k * vec2(.012, .03) + sd + T * .03);
  float wisp = smoothstep(.2, .85, n(k * vec2(.013, .075) + vec2(sd * 3. - T * .06, bend * 1.6)) * .68 + n(k * vec2(.03, .19) + sd - vec2(T * .09, bend * 2.)) * .32);
  vec2 sun = m - vec2(-S.y * .9, -S.y * 1.7); float an = atan(sun.y, sun.x); float ray = smoothstep(.2, .85, n(vec2(an * 13. + sd + T * .05, 1.)) * .65 + n(vec2(an * 29. - sd - T * .07, 5.)) * .35);
  float L = wisp * .5 + ray * (.22 + .28 * wisp);
  // No two corners equally bright.
  float corner = mix(.62, 1., n(floor(p / c) * 3.7 + sd));
  float rest = (.07 + .5 * L) * mix(1., corner, f) * (1. + W * .35) * mix(1., .4 + 1. * rim, f), full = .87 + .1 * L;
  // Light piles up where the force pins it: a thin bright layer on the walls, thickest in the corners and down the two sides.
  float side = exp(-min(p.x, S.x - p.x) / 2.6), cap = exp(-min(p.y, S.y - p.y) / 2.6), nook = exp(-length(max(e, 0.)) / (S.y * .22));
  float pile = f * f * smoothstep(0., .5, s) * (max(side, cap * .55) * (.35 + .65 * nook) + .5 * side * cap) * (.55 + .75 * L) * mix(.75, 1., corner);
  rest += pile * .36;
  float a = mask * mix(rest, full, smoothstep(0., .85, go));
  vec3 col = g * mix(1., .82 + .27 * L, go) + go * near * .3 * (1.02 - g) + pile * .16 * (1.02 - g);
  a = mix(a, 1., A * .8); col = mix(col, g, A * .7) + (h(gl_FragCoord.xy) - .5) / 200.;
  a = clamp(a + go * near * .12 * mask, 0., 1.) * K; gl_FragColor = vec4(clamp(col, 0., 1.) * a, a);
}`;
function start() {
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false, powerPreference: 'low-power' }); if (!gl) return;
  const make = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return gl.getShaderParameter(o, gl.COMPILE_STATUS) ? o : (console.warn(gl.getShaderInfoLog(o)), null); };
  const v = make(gl.VERTEX_SHADER, VS), f = make(gl.FRAGMENT_SHADER, FS); if (!v || !f) return;
  const pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, f); gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return; gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(['S', 'M', 'V', 'g', 'D', 'H', 'F', 'T', 'W', 'A', 'K', 'sd'].map((k) => [k, gl.getUniformLocation(pr, k)]));
  const eye = { x: innerWidth / 2, y: innerHeight * .4, on: false }; let raf = 0, idle = 0, prev = 0, dead = false;

  const list = buttons.map((b, i) => {
    const el = document.createElement('canvas'); el.className = 'light'; el.setAttribute('aria-hidden', 'true'); b.prepend(el);
    const rgb = getComputedStyle(b).getPropertyValue('--g').split(',').map((n) => +n / 255);
    const o = { b, el, c: el.getContext('2d'), rgb, sd: i * 7.31 + 2.7, F: 1, v: 0, x: 0, y: 0, vx: 0, vy: 0, W: 0, A: 0, over: false, held: false, full: false, down: false, seen: false, last: 0, fresh: true };
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { o.over = true; wake(); } });
    b.addEventListener('pointerleave', () => { o.over = o.down = false; wake(); });
    b.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') { o.down = true; wake(); } });
    return o;
  });
  const of = new Map(list.map((o) => [o.b, o]));
  const io = new IntersectionObserver((es) => { es.forEach((e) => { const o = of.get(e.target); o.seen = e.isIntersecting; o.fresh = true; }); wake(); }, { rootMargin: '80px' }); list.forEach((o) => io.observe(o.b));
  function wake() { if (!raf && !dead && !document.hidden) raf = requestAnimationFrame(frame); }

  function frame(ms) {
    raf = 0; const dt = Math.min(.034, (ms - prev) / 1000 || .016); prev = ms; let busy = false; const t = still ? 3 : ms / 1000, gap = [0, 33, 50, 50][pace.level];
    const near = list.filter((o) => o.seen); const boxes = near.map((o) => o.b.getBoundingClientRect());
    near.forEach((o, i) => {
      const r = boxes[i]; if (!r.width) return; const lit = o.over || o.held;
      // Where the cursor (or the last touch) is, seen from this button. It trails a little, as if the light had weight.
      const mx = eye.x - r.left, my = eye.y - r.top, q = still || o.fresh ? 1 : 1 - Math.exp(-dt * (lit ? 16 : 6)); const ox = o.x, oy = o.y; o.x += (mx - o.x) * q; o.y += (my - o.y) * q;
      const dx = Math.max(0, Math.abs(o.x - r.width / 2) - r.width / 2), dy = Math.max(0, Math.abs(o.y - r.height / 2) - r.height / 2), W = eye.on ? Math.exp(-Math.hypot(dx, dy) / 170) : 0; o.W += (W - o.W) * q;
      const damp = Math.exp(-dt * 7); o.vx = Math.max(-26, Math.min(26, o.vx * damp + (o.x - ox) * .22 * o.W)); o.vy = Math.max(-26, Math.min(26, o.vy * damp + (o.y - oy) * .22 * o.W)); if (still) o.vx = o.vy = 0;
      // The force is a spring: it gives way fast, overshoots a touch, and takes hold again more slowly.
      const goal = lit ? 0 : 1 - .16 * o.W, k = o.held ? 260 : lit ? 95 : 42, d = o.held ? 26 : lit ? 14 : 11;
      if (still) o.F = goal; else for (let j = 0; j < 2; j++) { o.v += (k * (goal - o.F) - d * o.v) * dt / 2; o.F += o.v * dt / 2; }
      // The words turn dark when the light has reached the middle, not before, and turn back as it leaves.
      if ((o.F < .34) !== o.full) { o.full = !o.full; o.b.toggleAttribute('data-full', o.full); }
      o.A += ((o.down ? 1 : 0) - o.A) * (still ? 1 : .3);
      const moving = Math.abs(goal - o.F) + Math.abs(o.v) * .1 > .004 || Math.abs(mx - o.x) + Math.abs(my - o.y) > .6 && W > .01 || Math.abs(o.vx) + Math.abs(o.vy) > .1 || o.A > .01 && o.A < .99 || lit && !still;
      busy ||= moving; if (!o.fresh && ms - o.last < (lit || Math.abs(o.v) > .05 ? 0 : gap || 0) - 4) return; o.last = ms; paint(o, r, t); o.fresh = false;
    });
    clearTimeout(idle); if (busy) wake(); else if (!still && pace.level < 2 && near.length) idle = setTimeout(wake, pace.level ? 110 : 66); // at rest it only drifts
  }
  function paint(o, r, t) {
    const d = Math.min(devicePixelRatio, 2), w = Math.round(o.b.offsetWidth * d), h = Math.round(o.b.offsetHeight * d); if (!w || !h) return;
    if (o.el.width !== w || o.el.height !== h) { o.el.width = w; o.el.height = h; } if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
    gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(U.S, w / d, h / d); gl.uniform2f(U.M, o.x, o.y); gl.uniform2f(U.V, o.vx, o.vy); gl.uniform3fv(U.g, o.rgb); gl.uniform1f(U.D, d); gl.uniform1f(U.H, h); gl.uniform1f(U.F, o.F); gl.uniform1f(U.T, t % 900); gl.uniform1f(U.W, o.W); gl.uniform1f(U.A, o.A); gl.uniform1f(U.K, 1); gl.uniform1f(U.sd, o.sd);
    gl.drawArrays(gl.TRIANGLES, 0, 3); o.c.clearRect(0, 0, w, h); o.c.drawImage(cv, 0, cv.height - h, w, h, 0, 0, w, h);
    if (!o.lit) { o.lit = true; o.b.classList.add('lit'); } // only now does the plain CSS light give way
  }

  addEventListener('pointermove', (e) => { eye.x = e.clientX; eye.y = e.clientY; eye.on = true; wake(); }, { passive: true });
  addEventListener('pointerdown', (e) => { eye.x = e.clientX; eye.y = e.clientY; eye.on = true; wake(); }, { passive: true });
  addEventListener('pointerup', () => { list.forEach((o) => { o.down = false; }); wake(); }, { passive: true });
  root.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { eye.on = false; wake(); } });
  addEventListener('scroll', wake, { passive: true }); document.addEventListener('visibilitychange', wake); addEventListener('resize', () => { list.forEach((o) => { o.fresh = true; }); wake(); });
  // A touch marks the button (menu.js) and holds it long enough to be seen.
  const marks = new MutationObserver((ms) => { ms.forEach((m) => { const o = of.get(m.target); o.held = m.target.hasAttribute('data-press'); if (o.held) { const r = o.b.getBoundingClientRect(); o.x = eye.x - r.left; o.y = eye.y - r.top; } }); wake(); });
  list.forEach((o) => marks.observe(o.b, { attributes: true, attributeFilter: ['data-press'] }));
  cv.addEventListener('webglcontextlost', () => { dead = true; list.forEach((o) => o.b.classList.remove('lit')); });
  wake();
}
if (pace.chip) start();
