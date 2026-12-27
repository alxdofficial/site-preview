import { grade, category } from '../palette.js';
// HALO's worn devices, drawn on a 2D canvas: a phone (optionally half in a trouser pocket), a smartwatch, an
// ankle IMU pod and a small shoulder bag with a phone peeking out. Flat-shaded greys lit from one fixed
// direction in the world (upper left), so highlights stay put while the device turns with the body.
//
// Orientation at angle 0: every device stands upright, its long side along the canvas y axis.
//   phone / bag: top of the device points up (-y).
//   watch / ankle: the strap or band runs up-down, so pass the limb's own direction, atan2(dy, dx), and the
//   strap crosses the limb as it would wrap around it; the straps bend slightly toward -x (around the limb).
// size is the long side in px, straps and bag strap included. Details drop out below about 22 and 34 px.

export const AXIS = { x: category([226, 112, 128]), y: category([182, 204, 110]), z: category([128, 150, 238]) };

const TAU = Math.PI * 2;
const LX = -0.6, LY = -0.8; // light comes from the upper left of the screen

// Materials: [lit, mid, shade] as css strings, plus the colour the glow takes.
const ALU = ['rgb(214,219,221)', 'rgb(160,166,169)', 'rgb(108,114,117)'];
const ALU_RGB = [214, 219, 221];
const SCREEN = 'rgb(20,24,27)', SCREEN_EDGE = 'rgb(8,10,11)', ISLAND = 'rgb(4,5,6)';
const STRAP = ['rgb(132,138,141)', 'rgb(100,106,109)', 'rgb(72,77,80)'];
const BAND = ['rgb(124,129,131)', 'rgb(96,101,103)', 'rgb(70,74,76)'];
const POD = ['rgb(234,234,229)', 'rgb(196,197,192)', 'rgb(146,148,145)'];
const POD_RGB = [234, 234, 229];
const CANVAS = ['rgb(164,157,145)', 'rgb(132,126,116)', 'rgb(96,91,84)'];
const FLAP = ['rgb(150,143,132)', 'rgb(118,112,103)', 'rgb(86,81,75)'];
const CANVAS_RGB = [196, 189, 176];
const BAG_STRAP = ['rgb(150,143,132)', 'rgb(122,116,106)', 'rgb(90,85,78)'];
const POCKET = [50, 56, 59];
const SHADOW = 'rgba(0,0,0,0.32)';
const DASH_S = [1.5, 1.5], DASH_M = [2, 2], DASH_L = [3, 2.5];

const rgba = (a, al) => `rgba(${a[0]},${a[1]},${a[2]},${al < 0 ? 0 : al > 1 ? 1 : al})`;
const mx = Math.max;

function rr(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

// Light direction in the device's own frame (set once per call).
let lx = LX, ly = LY;
function shade(c, R, m) {
  const g = c.createLinearGradient(lx * R, ly * R, -lx * R, -ly * R);
  g.addColorStop(0, m[0]); g.addColorStop(0.45, m[1]); g.addColorStop(1, m[2]);
  return g;
}
// Thin bright rim on the lit side, drawn inside the current path.
function rim(c, R, w, a) {
  const g = c.createLinearGradient(lx * R, ly * R, -lx * R, -ly * R);
  g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.5, 'rgba(255,255,255,0)');
  c.save(); c.clip(); c.strokeStyle = g; c.lineWidth = w * 2; c.stroke(); c.restore();
}
function knock(c, w, ground) { c.lineJoin = 'round'; c.strokeStyle = ground; c.lineWidth = w; c.stroke(); }
// The device's shadow, cast away from the light onto what it sits on.
function drop(c, d, build) { c.save(); c.translate(-lx * d, -ly * d); build(); c.fillStyle = SHADOW; c.fill(); c.restore(); }

function halo(c, R, col, glow) {
  const g = c.createRadialGradient(0, 0, R * 0.15, 0, 0, R);
  g.addColorStop(0, rgba(col, 0.30 * glow)); g.addColorStop(0.55, rgba(col, 0.11 * glow)); g.addColorStop(1, rgba(col, 0));
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill();
}

/* ── phone ── */
function phoneBody(c, s, ground, glow, t, ink, lod) {
  const w = 0.48 * s, h = s, r = mx(1.6, 0.2 * w), x0 = -w / 2, y0 = -h / 2;
  const kw = mx(1.5, Math.min(3, 0.035 * s));
  // side buttons peek out of the frame
  const btn = lod > 1, bw = mx(0.9, 0.014 * s);
  c.beginPath(); rr(c, x0, y0, w, h, r);
  if (btn) { rr(c, x0 - bw, y0 + 0.19 * h, bw * 2, 0.07 * h, bw); rr(c, x0 - bw, y0 + 0.29 * h, bw * 2, 0.11 * h, bw); rr(c, -x0 - bw, y0 + 0.25 * h, bw * 2, 0.15 * h, bw); }
  knock(c, kw * 2, ground);
  if (btn) { c.fillStyle = ALU[2]; c.fill(); }
  c.beginPath(); rr(c, x0, y0, w, h, r);
  c.fillStyle = shade(c, 0.6 * h, ALU); c.fill();
  rim(c, 0.6 * h, mx(0.6, 0.012 * s), 0.7);
  // screen
  const b = mx(1, 0.04 * s), sx = x0 + b, sy = y0 + b, sw = w - 2 * b, sh = h - 2 * b, sr = mx(0.8, r - b);
  c.beginPath(); rr(c, sx, sy, sw, sh, sr);
  c.fillStyle = SCREEN; c.fill();
  if (lod > 0) { c.strokeStyle = SCREEN_EDGE; c.lineWidth = mx(0.5, 0.01 * s); c.stroke(); }
  if (glow > 0) { c.fillStyle = rgba(ink, 0.07 * glow); c.fill(); }
  if (lod > 0) {
    // one faint diagonal reflection that drifts very slowly
    c.save(); c.clip();
    const k = 0.04 * Math.sin(t * 0.5) * sh;
    c.beginPath();
    c.moveTo(sx + 0.38 * sw, sy - 1); c.lineTo(sx + 0.86 * sw, sy - 1);
    c.lineTo(sx - 0.1 * sw, sy + 0.62 * sh + k); c.lineTo(sx - 0.1 * sw, sy + 0.30 * sh + k);
    c.closePath(); c.fillStyle = 'rgba(255,255,255,0.055)'; c.fill();
    c.beginPath();
    c.moveTo(sx + 0.92 * sw, sy - 1); c.lineTo(sx + 1.02 * sw, sy - 1);
    c.lineTo(sx + 0.05 * sw, sy + 0.80 * sh + k); c.lineTo(sx - 0.05 * sw, sy + 0.80 * sh + k);
    c.closePath(); c.fillStyle = 'rgba(255,255,255,0.03)'; c.fill();
    c.restore();
  }
  // camera island at the top of the screen
  const iw = lod > 0 ? 0.34 * sw : 0.4 * sw, ih = mx(1, 0.032 * s);
  if (s >= 18) { c.beginPath(); rr(c, -iw / 2, sy + mx(1, 0.03 * s), iw, ih, ih / 2); c.fillStyle = lod > 0 ? ISLAND : 'rgb(70,76,79)'; c.fill(); }
  if (lod > 2) {
    c.beginPath(); c.arc(iw / 2 - ih / 2, sy + mx(1, 0.03 * s) + ih / 2, ih * 0.28, 0, TAU); c.fillStyle = 'rgb(46,60,78)'; c.fill();
    // home bar
    c.beginPath(); rr(c, -0.17 * sw, sy + sh - 0.035 * s, 0.34 * sw, mx(1, 0.009 * s), 1); c.fillStyle = rgba(ink, 0.32 + 0.3 * glow); c.fill();
  }
  return [w, h];
}

function pocket(c, s, w, h, ground, ink, lod) {
  // The front of a trouser pocket: an opaque fabric panel from the hem down past the phone, fading into the leg.
  const pw = w * 1.8, half = pw / 2, yo = 0.06 * h, dip = 0.07 * h, yb = 0.86 * h, tb = 0.1 * pw;
  const fade = (a) => { const g = c.createLinearGradient(0, yo, 0, yb); g.addColorStop(0, a(1)); g.addColorStop((0.54 * h - yo) / (yb - yo), a(1)); g.addColorStop(1, a(0)); return g; };
  c.beginPath();
  c.moveTo(-half, yo - dip);
  c.quadraticCurveTo(0, yo + dip, half, yo - dip);
  c.lineTo(half - tb, yb); c.lineTo(-half + tb, yb);
  c.closePath();
  c.fillStyle = fade((k) => rgba(POCKET, k)); c.fill();
  // side seams fading out
  c.beginPath(); c.moveTo(half, yo - dip); c.lineTo(half - tb, yb); c.moveTo(-half, yo - dip); c.lineTo(-half + tb, yb);
  c.strokeStyle = fade((k) => rgba(ink, 0.16 * k)); c.lineWidth = mx(0.75, 0.012 * s); c.stroke();
  // a soft shadow the hem casts on the phone, then the hem itself, then a stitch line just below it
  c.lineCap = 'round';
  c.beginPath(); c.moveTo(-half, yo - dip); c.quadraticCurveTo(0, yo + dip, half, yo - dip);
  c.save(); c.translate(-lx * mx(0.8, 0.02 * s), -ly * mx(0.8, 0.02 * s) - mx(0.8, 0.02 * s));
  c.beginPath(); c.moveTo(-half, yo - dip); c.quadraticCurveTo(0, yo + dip, half, yo - dip);
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = mx(1.2, 0.03 * s); c.stroke(); c.restore();
  c.beginPath(); c.moveTo(-half, yo - dip); c.quadraticCurveTo(0, yo + dip, half, yo - dip);
  c.strokeStyle = rgba(ink, 0.55); c.lineWidth = mx(1, 0.022 * s); c.stroke();
  if (lod > 0) {
    const g = mx(1.6, 0.045 * h);
    c.beginPath(); c.moveTo(-half + tb * 0.2, yo - dip + g); c.quadraticCurveTo(0, yo + dip + g, half - tb * 0.2, yo - dip + g);
    c.setLineDash(lod > 2 ? DASH_L : lod > 1 ? DASH_M : DASH_S);
    c.strokeStyle = rgba(ink, 0.4); c.lineWidth = mx(0.7, 0.012 * s); c.stroke(); c.setLineDash([]);
  }
  if (lod > 2) { // rivets at the pocket corners
    c.fillStyle = ALU[1];
    c.beginPath(); c.arc(-half + 0.05 * pw, yo - dip + 0.025 * h, 0.016 * s, 0, TAU); c.arc(half - 0.05 * pw, yo - dip + 0.025 * h, 0.016 * s, 0, TAU); c.fill();
  }
  c.lineCap = 'butt';
}

/* ── strap helper: a band from the case edge (y0) to its end (y1), bending toward -x and tapering ── */
function strapPath(c, hw, y0, y1, bend, taper) {
  const dir = Math.sign(y1 - y0), tw = hw * taper, ym = y0 + (y1 - y0) * 0.55, e = y1 - dir * tw * 0.55;
  c.moveTo(-hw, y0);
  c.quadraticCurveTo(-hw, ym, -tw - bend, e);
  c.quadraticCurveTo(-bend, y1 + dir * tw * 0.3, tw - bend, e);
  c.quadraticCurveTo(hw, ym, hw, y0);
  c.closePath();
}

/* ── watch ── */
function watchBody(c, s, ground, glow, t, ink, lod) {
  const cw = 0.44 * s, ch = 0.5 * s, cr = mx(1.4, 0.27 * cw), hw = 0.17 * s, bend = 0.07 * s, kw = mx(1.5, Math.min(3, 0.035 * s));
  const y0 = -ch / 2 + cr * 0.6, y1 = ch / 2 - cr * 0.6;
  // straps
  c.beginPath(); strapPath(c, hw, y0, -s / 2, bend, 0.86); strapPath(c, hw, y1, s / 2, bend, 0.86);
  knock(c, kw * 2, ground);
  c.fillStyle = shade(c, 0.55 * s, STRAP); c.fill();
  if (lod > 0) rim(c, 0.55 * s, mx(0.5, 0.01 * s), 0.25);
  if (lod > 1) { // a quiet groove down each strap, holes in the lower one, a keeper on the upper one
    c.beginPath();
    c.moveTo(-0.62 * hw, y0 - 0.02 * s); c.quadraticCurveTo(-0.62 * hw, -0.36 * s, -0.55 * hw - bend * 0.8, -0.47 * s);
    c.moveTo(0.62 * hw, y0 - 0.02 * s); c.quadraticCurveTo(0.62 * hw, -0.36 * s, 0.55 * hw - bend * 0.8, -0.47 * s);
    c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = mx(0.5, 0.008 * s); c.stroke();
    c.fillStyle = 'rgba(0,0,0,0.42)';
    c.beginPath();
    for (let i = 0; i < 3; i++) { const y = 0.33 * s + i * 0.045 * s, x = -bend * ((y - y1) / (s / 2 - y1)) ** 2; c.moveTo(x + 0.014 * s, y); c.arc(x, y, mx(0.6, 0.012 * s), 0, TAU); }
    c.fill();
    c.beginPath(); rr(c, -hw * 1.04 - bend * 0.35, -0.39 * s, hw * 2.08, mx(1.2, 0.035 * s), 1); c.fillStyle = STRAP[2]; c.fill();
  }
  // shadow of the case on the straps
  drop(c, mx(0.8, 0.025 * s), () => { c.beginPath(); rr(c, -cw / 2, -ch / 2, cw, ch, cr); });
  // crown and side button
  const crw = mx(1, 0.05 * s), crh = mx(1.6, 0.13 * s);
  c.beginPath(); rr(c, cw / 2 - crw * 0.4, -0.13 * ch - crh / 2, crw * 1.4, crh, crw * 0.5);
  if (lod > 1) rr(c, cw / 2 - crw * 0.5, 0.16 * ch, crw, 0.2 * ch, crw * 0.5);
  knock(c, kw * 2, ground); c.fillStyle = shade(c, 0.3 * s, ALU); c.fill();
  if (lod > 2) { // crown ridges
    c.beginPath(); for (let i = 1; i < 5; i++) { const y = -0.13 * ch - crh / 2 + (crh * i) / 5; c.moveTo(cw / 2 + crw * 0.2, y); c.lineTo(cw / 2 + crw, y); }
    c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 0.6; c.stroke();
  }
  // case
  c.beginPath(); rr(c, -cw / 2, -ch / 2, cw, ch, cr);
  knock(c, kw * 2, ground);
  c.beginPath(); rr(c, -cw / 2, -ch / 2, cw, ch, cr);
  c.fillStyle = shade(c, 0.32 * s, ALU); c.fill();
  rim(c, 0.32 * s, mx(0.6, 0.012 * s), 0.75);
  // screen
  const b = mx(1, 0.045 * s), sw = cw - 2 * b, sh = ch - 2 * b;
  c.beginPath(); rr(c, -sw / 2, -sh / 2, sw, sh, mx(0.8, cr - b));
  c.fillStyle = SCREEN; c.fill();
  if (glow > 0) { c.fillStyle = rgba(ink, 0.08 * glow); c.fill(); }
  if (lod > 0) {
    c.save(); c.clip();
    c.beginPath(); c.moveTo(-sw / 2, -sh / 2); c.lineTo(sw * 0.2, -sh / 2); c.lineTo(-sw / 2, sh * 0.15); c.closePath();
    c.fillStyle = 'rgba(255,255,255,0.06)'; c.fill(); c.restore();
  }
  // live: a slow sampling sweep around the screen (larger sizes), a pulsing dot (mid sizes)
  if (lod > 1) {
    const R = 0.3 * Math.min(sw, sh), a0 = t * 1.6 - Math.PI / 2;
    c.lineCap = 'round'; c.lineWidth = mx(1, 0.022 * s);
    c.beginPath(); c.arc(0, 0, R, 0, TAU); c.strokeStyle = rgba(ink, 0.09); c.stroke();
    c.beginPath(); c.arc(0, 0, R, a0, a0 + 1.1); c.strokeStyle = rgba(ink, 0.34 + 0.4 * glow); c.stroke();
    c.lineCap = 'butt';
  } else if (lod > 0) {
    c.beginPath(); c.arc(0, 0, mx(1, 0.04 * s), 0, TAU); c.fillStyle = rgba(ink, 0.22 + 0.5 * glow + 0.1 * Math.sin(t * 3)); c.fill();
  }
  return [cw, s];
}

/* ── ankle pod ── */
function ankleBody(c, s, ground, glow, t, ink, lod) {
  const hw = 0.16 * s, bend = 0.08 * s, kw = mx(1.5, Math.min(3, 0.035 * s)), pw = 0.62 * s, ph = 0.3 * s;
  // band: two halves bending around the ankle
  c.beginPath(); strapPath(c, hw, 0.01 * s, -s / 2, bend, 0.95); strapPath(c, hw, -0.01 * s, s / 2, bend, 0.95);
  knock(c, kw * 2, ground);
  c.fillStyle = shade(c, 0.55 * s, BAND); c.fill();
  if (lod > 0) {
    // woven texture: fine ticks across the band
    c.save(); c.clip();
    c.beginPath();
    const step = mx(2, 0.045 * s);
    for (let y = -s / 2; y < s / 2; y += step) { const k = (y / (s / 2)) ** 2 * bend; c.moveTo(-hw - k - 2, y); c.lineTo(hw - k + 2, y + step * 0.35); }
    c.strokeStyle = 'rgba(255,255,255,0.07)'; c.lineWidth = mx(0.5, 0.008 * s); c.stroke();
    // stitched edges
    c.beginPath(); c.moveTo(-0.78 * hw, -0.47 * s); c.lineTo(-0.78 * hw, 0.47 * s); c.moveTo(0.78 * hw, -0.47 * s); c.lineTo(0.78 * hw, 0.47 * s);
    c.setLineDash(lod > 2 ? DASH_M : DASH_S); c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = mx(0.5, 0.009 * s); c.stroke(); c.setLineDash([]);
    c.restore();
  }
  if (lod > 2) { // hook-and-loop end tab, slightly lighter
    c.beginPath(); rr(c, -hw * 0.82 - bend * 0.85, 0.36 * s, hw * 1.64, 0.1 * s, 0.03 * s); c.fillStyle = 'rgba(255,255,255,0.06)'; c.fill();
  }
  // pod: a capsule lying across the band, along the limb
  const pod = () => { c.beginPath(); rr(c, -pw / 2, -ph / 2, pw, ph, ph / 2); };
  drop(c, mx(0.9, 0.03 * s), pod);
  pod(); knock(c, kw * 2, ground);
  c.beginPath(); rr(c, -pw / 2, -ph / 2, pw, ph, ph / 2);
  c.fillStyle = shade(c, 0.34 * s, POD); c.fill();
  rim(c, 0.34 * s, mx(0.6, 0.014 * s), 0.85);
  if (lod > 0) { // the band showing through the pod's slots
    c.beginPath(); c.rect(-hw, -ph / 2 - 0.5, 2 * hw, mx(0.8, 0.02 * s)); c.rect(-hw, ph / 2 - mx(0.8, 0.02 * s) + 0.5, 2 * hw, mx(0.8, 0.02 * s));
    c.fillStyle = 'rgba(0,0,0,0.22)'; c.fill();
  }
  if (lod > 1) { // a seam along the pod
    c.beginPath(); rr(c, -pw / 2 + 0.035 * s, -ph / 2 + 0.035 * s, pw - 0.07 * s, ph - 0.07 * s, ph / 2 - 0.035 * s);
    c.strokeStyle = 'rgba(0,0,0,0.13)'; c.lineWidth = mx(0.5, 0.008 * s); c.stroke();
  }
  // status LED: a dark window whose light breathes, and brightens when sampling
  const lr = mx(0.9, 0.035 * s), lxp = pw * 0.3;
  c.beginPath(); c.arc(lxp, 0, lr * 1.5, 0, TAU); c.fillStyle = 'rgb(46,50,52)'; c.fill();
  c.beginPath(); c.arc(lxp, 0, lr * 0.8, 0, TAU); c.fillStyle = rgba(ink, 0.3 + 0.6 * glow + 0.1 * Math.sin(t * 2.4)); c.fill();
  if (lod > 2) { // a small embossed ring: the sensor's mark
    c.beginPath(); c.arc(-pw * 0.18, 0, 0.055 * s, 0, TAU); c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = 0.8; c.stroke();
    c.beginPath(); c.arc(-pw * 0.18 + 0.5, 0.5, 0.055 * s, Math.PI * 0.1, Math.PI * 0.9); c.strokeStyle = 'rgba(255,255,255,0.35)'; c.stroke();
  }
  return [pw, s];
}

/* ── bag ── */
function bagBody(c, s, ground, glow, t, ink, lod) {
  const kw = mx(1.5, Math.min(3, 0.035 * s)), yT = -0.02 * s, yB = 0.5 * s, wT = 0.72 * s, wB = 0.82 * s, rB = 0.13 * s, rT = 0.05 * s;
  const sl = mx(1.3, 0.055 * s), ax = wT / 2 - 0.02 * s, ay = yT + 0.06 * s;
  // strap arcing up to the shoulder
  const strap = () => { c.beginPath(); c.moveTo(-ax, ay); c.bezierCurveTo(-ax, -0.69 * s, ax, -0.69 * s, ax, ay); };
  strap();
  c.lineCap = 'round'; c.strokeStyle = ground; c.lineWidth = sl + kw * 2; c.stroke();
  c.strokeStyle = BAG_STRAP[1]; c.lineWidth = sl; c.stroke();
  if (lod > 0) { c.save(); c.translate(lx * sl * 0.22, ly * sl * 0.22); strap(); c.strokeStyle = 'rgba(255,255,255,0.14)'; c.lineWidth = mx(0.5, sl * 0.25); c.stroke(); c.restore(); }
  c.lineCap = 'butt';
  // phone peeking out of the top
  const pw = 0.27 * s, ph = 0.5 * s, px = 0.13 * s, pt = yT - 0.21 * s;
  c.save(); c.translate(px, pt + ph / 2); c.rotate(0.13);
  c.beginPath(); rr(c, -pw / 2, -ph / 2, pw, ph, mx(1.2, 0.2 * pw)); knock(c, kw * 2, ground);
  c.fillStyle = shade(c, 0.3 * s, ALU); c.fill();
  rim(c, 0.3 * s, mx(0.5, 0.01 * s), 0.6);
  const b = mx(0.9, 0.025 * s);
  c.beginPath(); rr(c, -pw / 2 + b, -ph / 2 + b, pw - 2 * b, ph - 2 * b, mx(0.7, 0.2 * pw - b)); c.fillStyle = SCREEN; c.fill();
  if (glow > 0) { c.fillStyle = rgba(ink, 0.07 * glow); c.fill(); }
  if (lod > 0) { c.beginPath(); rr(c, -0.17 * pw, -ph / 2 + b + mx(0.8, 0.02 * s), 0.34 * pw, mx(0.9, 0.022 * s), 1); c.fillStyle = ISLAND; c.fill(); }
  c.restore();
  // body
  const body = () => {
    c.beginPath();
    c.moveTo(-wT / 2 + rT, yT);
    c.lineTo(wT / 2 - rT, yT); c.quadraticCurveTo(wT / 2, yT, wT / 2 + 0.005 * s, yT + rT);
    c.lineTo(wB / 2, yB - rB); c.quadraticCurveTo(wB / 2, yB, wB / 2 - rB, yB);
    c.lineTo(-wB / 2 + rB, yB); c.quadraticCurveTo(-wB / 2, yB, -wB / 2, yB - rB);
    c.lineTo(-wT / 2 - 0.005 * s, yT + rT); c.quadraticCurveTo(-wT / 2, yT, -wT / 2 + rT, yT);
    c.closePath();
  };
  body(); knock(c, kw * 2, ground); body();
  c.fillStyle = shade(c, 0.5 * s, CANVAS); c.fill();
  rim(c, 0.5 * s, mx(0.6, 0.012 * s), 0.45);
  if (lod > 2) { // stitch along the bottom
    c.beginPath(); c.moveTo(-wB / 2 + rB, yB - 0.045 * s); c.lineTo(wB / 2 - rB, yB - 0.045 * s);
    c.setLineDash(DASH_L); c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = 0.9; c.stroke(); c.setLineDash([]);
  }
  // flap over the front, with a rounded lower edge
  const fy = yT + 0.27 * s, fw = wT / 2 + 0.012 * s;
  const flap = () => {
    c.beginPath();
    c.moveTo(-fw + rT, yT - 0.008 * s); c.lineTo(fw - rT, yT - 0.008 * s); c.quadraticCurveTo(fw, yT - 0.008 * s, fw + 0.004 * s, yT + rT);
    c.lineTo(fw + 0.015 * s, fy - 0.07 * s);
    c.quadraticCurveTo(fw * 0.9, fy + 0.06 * s, 0, fy + 0.06 * s);
    c.quadraticCurveTo(-fw * 0.9, fy + 0.06 * s, -fw - 0.015 * s, fy - 0.07 * s);
    c.lineTo(-fw - 0.004 * s, yT + rT); c.quadraticCurveTo(-fw, yT - 0.008 * s, -fw + rT, yT - 0.008 * s);
    c.closePath();
  };
  drop(c, mx(0.8, 0.022 * s), flap);
  flap(); c.fillStyle = shade(c, 0.4 * s, FLAP); c.fill();
  rim(c, 0.4 * s, mx(0.6, 0.012 * s), 0.5);
  if (lod > 1) { // stitch following the flap edge
    const g = 0.035 * s;
    c.beginPath(); c.moveTo(fw - g * 0.6, yT + rT); c.lineTo(fw - g * 0.3, fy - 0.07 * s);
    c.quadraticCurveTo(fw * 0.86, fy + 0.06 * s - g, 0, fy + 0.06 * s - g);
    c.quadraticCurveTo(-fw * 0.86, fy + 0.06 * s - g, -fw + g * 0.3, fy - 0.07 * s); c.lineTo(-fw + g * 0.6, yT + rT);
    c.setLineDash(lod > 2 ? DASH_L : DASH_S); c.strokeStyle = 'rgba(0,0,0,0.26)'; c.lineWidth = mx(0.5, 0.009 * s); c.stroke(); c.setLineDash([]);
  }
  // clasp
  const cw = mx(2, 0.1 * s), chh = mx(1.5, 0.06 * s);
  c.beginPath(); rr(c, -cw / 2, fy + 0.06 * s - chh * 0.7, cw, chh, chh * 0.35);
  c.fillStyle = shade(c, 0.06 * s, ALU); c.fill();
  if (lod > 1) { // D-rings where the strap meets the bag
    c.beginPath(); c.arc(-ax, ay - 0.005 * s, 0.03 * s, 0, TAU); c.moveTo(ax + 0.03 * s, ay - 0.005 * s); c.arc(ax, ay - 0.005 * s, 0.03 * s, 0, TAU);
    c.strokeStyle = ALU[1]; c.lineWidth = mx(0.8, 0.014 * s); c.stroke();
  }
  return [wB, s];
}

/* ── orientation gizmo: x right, y up the device, z out of the screen (drawn obliquely) ── */
function arrow(c, dx, dy, L, col, lw, ground, head) {
  const ex = dx * L, ey = dy * L, hx = ex - dx * head, hy = ey - dy * head;
  c.beginPath(); c.moveTo(0, 0); c.lineTo(hx, hy);
  c.strokeStyle = ground; c.lineWidth = lw + 2; c.stroke();
  c.strokeStyle = col; c.lineWidth = lw; c.stroke();
  const nx = -dy * head * 0.55, ny = dx * head * 0.55;
  c.beginPath(); c.moveTo(ex, ey); c.lineTo(hx + nx, hy + ny); c.lineTo(hx - nx, hy - ny); c.closePath();
  c.lineJoin = 'round'; c.strokeStyle = ground; c.lineWidth = 2; c.stroke();
  c.fillStyle = col; c.fill();
}
const AX = rgba(AXIS.x, 1), AY = rgba(AXIS.y, 1), AZ = rgba(AXIS.z, 1);
function gizmo(c, s, ground) {
  const L = mx(10, 0.62 * s), lw = mx(1.25, 0.022 * s), head = mx(3.2, 0.07 * s);
  c.lineCap = 'round';
  arrow(c, -0.78, 0.62, L * 0.55, AZ, lw, ground, head);
  arrow(c, 1, 0, L * 0.85, AX, lw, ground, head);
  arrow(c, 0, -1, L, AY, lw, ground, head);
  c.beginPath(); c.arc(0, 0, lw * 1.2, 0, TAU); c.fillStyle = ground; c.fill();
  c.beginPath(); c.arc(0, 0, lw * 0.75, 0, TAU); c.fillStyle = 'rgb(220,222,220)'; c.fill();
  c.lineCap = 'butt';
}

const GROUND_CACHE = { k: null, v: '' }, INK_CACHE = { k: null, v: [252, 250, 245] };
const DEFAULT_C = { ink: [252, 250, 245], ground: [30, 34, 36] };
const NO_OPTS = {};

export function drawDevice(c, kind, x, y, angle, size, C, opts) {
  C = C || DEFAULT_C; opts = opts || NO_OPTS;
  if (GROUND_CACHE.k !== C.ground) { GROUND_CACHE.k = C.ground; GROUND_CACHE.v = rgba(C.ground, 1); }
  const ground = GROUND_CACHE.v, ink = C.ink || INK_CACHE.v;
  const s = size, glow = opts.glow > 0 ? (opts.glow > 1 ? 1 : opts.glow) : 0, t = opts.t || 0;
  const lod = s < 20 ? 0 : s < 34 ? 1 : s < 60 ? 2 : 3;
  const ca = Math.cos(angle), sa = Math.sin(angle);
  lx = LX * ca + LY * sa; ly = -LX * sa + LY * ca; // world light, seen from the device
  c.save();
  c.translate(x, y); c.rotate(angle);
  if (glow > 0) halo(c, s * (kind === 'bag' ? 0.95 : 0.85), kind === 'ankle' ? POD_RGB : kind === 'bag' ? CANVAS_RGB : ALU_RGB, glow);
  if (kind === 'phone') { const [w, h] = phoneBody(c, s, ground, glow, t, ink, lod); if (opts.pocket) pocket(c, s, w, h, ground, ink, lod); }
  else if (kind === 'watch') watchBody(c, s, ground, glow, t, ink, lod);
  else if (kind === 'ankle') ankleBody(c, s, ground, glow, t, ink, lod);
  else if (kind === 'bag') bagBody(c, s, ground, glow, t, ink, lod);
  if (opts.axes) gizmo(c, s, ground);
  c.restore();
}

const MONO = '11px "JetBrains Mono", ui-monospace, monospace';
// A quiet tag, left edge at x, vertically centred on y. Returns its width in px.
export function drawSampleTag(c, x, y, text, C) {
  C = C || DEFAULT_C;
  const ink = C.ink || INK_CACHE.v, ground = C.ground || DEFAULT_C.ground;
  c.save();
  c.font = MONO; c.textBaseline = 'middle'; c.textAlign = 'left';
  const tw = c.measureText(text).width, padX = 5, h = 17, w = Math.ceil(tw + padX * 2);
  const x0 = Math.round(x) + 0.5, y0 = Math.round(y - h / 2) + 0.5;
  c.beginPath(); rr(c, x0, y0, w, h, 3);
  c.fillStyle = rgba(ground, 0.86); c.fill();
  c.strokeStyle = rgba(ink, 0.16); c.lineWidth = 1; c.stroke();
  c.fillStyle = rgba(ink, 0.66); c.fillText(text, x0 + padX - 0.5, Math.round(y) + 0.5);
  c.restore();
  return w;
}
