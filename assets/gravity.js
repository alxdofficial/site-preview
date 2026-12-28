// Gravity: the page bends light the way mass does. Three kinds of mass, all in CSS px of the picture being drawn:
//   rod   a thin line of mass (a scanner sweep, a playhead). Light from behind it reaches the eye on both sides.
//   gate  a frame that data falls into and out of. Its ends are horizons: things stretch along the fall and squeeze across it.
//   ring  the round lens. It has no mass and bends nothing: only a plain thin circle is drawn.
// Only the animations bend. Words and pictures scroll plainly: the squash at the screen edges was removed as too distracting (Alex, 28 Dec).
export const mass = { rods: [], gates: [], ring: null };
export const clearMass = () => { mass.rods.length = mass.gates.length = 0; mass.ring = null; };
export const rod = (x0, y0, x1, y1, m = 5, reach = 70, a = 1) => { if (mass.rods.length < 3 && a > .01) mass.rods.push([x0, y0, x1, y1, m * a, reach]); };
export const gate = (x, y, w, h, band, out = 1, into = 1) => { if (mass.gates.length < 4) mass.gates.push([x, y, w, h, band, out, into]); };

// Safari on iPhone floats its bar over the page, which carries on beneath it to the end of the glass; menu.js shades that strip. Chrome there has a solid bar.
export const under = /iPhone|iPod/.test(navigator.userAgent) && !/CriOS/.test(navigator.userAgent);

/* A finished picture is copied onto one canvas per plate: `strip` makes it, `cutUp` sizes it, `fill` paints it when it is near the screen. */
export function strip(host) {
  const el = document.createElement('canvas'); el.className = 'band'; el.setAttribute('aria-hidden', 'true'); host.classList.add('banded');
  const poster = host.querySelector(':scope > .poster, :scope > img'); if (poster) poster.after(el); else host.prepend(el);
  return { host, el, c: el.getContext('2d', { alpha: false }), ground: getComputedStyle(host).getPropertyValue('--ground').trim() || '#1E2224', w: 0, h: 0, d: 1 };
}
export function cutUp(s, w, h, d) {
  if (s.w === w && s.h === h && s.d === d) return; Object.assign(s, { w, h, d });
  s.el.width = Math.round(w * d); s.el.height = Math.round(h * d); s.el.style.cssText = `top:0;width:${w}px;height:${h}px`;
}
export function fill(s, r, srcs, every) {
  if (!every && (r.top > innerHeight + 200 || r.top + s.h < -200)) return;
  const { width: w, height: h } = s.el; s.c.fillStyle = s.ground; s.c.fillRect(0, 0, w, h); for (const q of srcs) s.c.drawImage(q, 0, 0);
  if (!s.live) { s.live = true; s.host.classList.add('live'); }
}
