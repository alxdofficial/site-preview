// One stylised shimmer over every demo picture: a slow flowing warp, a slight colour split along it, and an
// oily thin-film sheen on bright parts, with a stronger band drifting across now and then. Not a TV: no scanlines,
// no noise, no vignette. Each picture is painted into a hidden canvas; this pass draws it into the visible one.
// The same pass bends the picture around any mass the painter declared (see gravity.js).
import { mass, field } from './gravity.js';
const VS = `#version 300 es
in vec2 xy; out vec2 uv;
void main(){ uv = xy * .5 + .5; gl_Position = vec4(xy, 0., 1.); }`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D tex; uniform vec2 res, seed; uniform float t, k, amt;
uniform vec4 rodA[3], gateA[4], ring, hz; uniform vec2 rodB[3]; uniform vec3 hx; uniform vec3 gateB[4]; uniform int nr, ng;
in vec2 uv; out vec4 o;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
// The house colours carry the shift: teal for light falling in, almond for light climbing out.
const vec3 TEAL = vec3(.647, .894, .839), ALMOND = vec3(.969, .875, .788);
float pull(float x, float s){ return mix(x, x * x * (2. - x), s); }
// Follow the light back from pixel P to where it left the picture. "lit" collects light trapped close to a mass,
// "shift" its energy: below zero it climbed out and reddened, above zero it fell in and turned blue.
vec2 trace(vec2 P, float g, out float shift, out float cut, out vec3 lit){
  shift = 0.; cut = 1.; lit = vec3(0.); vec2 Q = P;
  // Frames that data falls through.
  for (int i = 0; i < ng; i++) {
    vec4 b = gateA[i]; vec3 f = gateB[i]; vec2 c = b.xy + b.zw * .5;
    // Trapped light glows along each mouth, brightest at its middle.
    { float dl = abs(P.x - b.x) / k, dr = abs(P.x - b.x - b.z) / k, y = abs(P.y - c.y) / (b.w * .5);
      float hl = y * (1. + .35 * f.y * g), hr = y * (1. + 2.4 * f.z * f.z * g);
      lit += ALMOND * f.y * exp(-hl * hl * hl * hl * 1.6) * (.5 * exp(-dl * dl * .5) + .2 * exp(-dl / 9.));
      lit += TEAL * f.z * exp(-hr * hr * hr * hr * 1.6) * (.85 * exp(-dr * dr * .4) + .36 * exp(-dr / 11.)); }
    if (P.x < b.x || P.x > b.x + b.z || P.y < b.y || P.y > b.y + b.w) continue;
    float l = (P.x - b.x) / f.x, r = (b.x + b.z - P.x) / f.x;
    float ql = max(0., 1. - l) * f.y, qr = max(0., 1. - r) * f.z;
    if (l < 1.) Q.x = b.x + f.x * pull(l, .92 * f.y * g); else if (r < 1.) Q.x = b.x + b.z - f.x * pull(r, .92 * f.z * g);
    float q = max(ql, qr), sq = 1. + (2.4 * qr * qr + .35 * ql * ql) * g; Q.y = c.y + (P.y - c.y) * sq;
    cut *= 1. - smoothstep(b.w * .5 - .5 * k, b.w * .5 + .5 * k, abs(Q.y - c.y));
    cut *= 1. - .55 * q * q * q; shift += qr * qr - ql * ql;
  }
  // Lines of mass: the exact deflection of light by a thin rod, faded out at its reach.
  for (int i = 0; i < nr; i++) {
    vec4 a = rodA[i]; vec2 ax = a.zw - a.xy; float L = length(ax); if (L < 1.) continue; ax /= L; vec2 nx = vec2(-ax.y, ax.x);
    vec2 d = P - a.xy; float u = dot(d, ax), v = dot(d, nx); float o = u < 0. ? -u : max(0., u - L), dist = length(vec2(o, v));
    float w = max(0., 1. - dist / rodB[i].y); if (w <= 0.) continue; w *= w * (3. - 2. * w);
    float sv = abs(v) < .01 ? .01 : v;
    vec2 al = nx * (atan((L - u) / sv) + atan(u / sv)) + ax * .5 * log((u * u + v * v + 1.) / ((L - u) * (L - u) + v * v + 1.));
    Q -= al * rodB[i].x * w * g;
    // Where the bent path runs straight into the mass is its horizon: a bright rim, teal ahead of the sweep, almond behind.
    float full = rodB[i].x * w, bv = abs(v - dot(al, nx) * full) / k, in1 = smoothstep(0., 1., full / (3. * k)) * (1. - smoothstep(0., 14. * k, o));
    vec3 hue = v < 0. ? TEAL : ALMOND; float near = exp(-abs(v) / (full * 4. + 4. * k));
    lit += hue * in1 * (.5 * exp(-bv * bv * .06) + .2 * exp(-bv / 16.)); shift += (v < 0. ? 1. : -1.) * near * in1 * .9;
  }
  // The round lens: outside it, light curls round the shell and is dragged along by its spin.
  if (ring.z > 0.) {
    vec2 d = P - ring.xy; float r = length(d), R = ring.z, an = atan(d.y, d.x);
    float beam = .5 + .5 * cos(an - t * .5); beam *= beam;
    if (r > R) {
      float x = (r - R) / (R * .62), w = max(0., 1. - x); w *= w;
      float rr = r - .3 * R * w * g * R / r, tw = .62 * w * w * g; vec2 e = d / r;
      vec2 s = ring.xy + mat2(cos(tw), sin(tw), -sin(tw), cos(tw)) * e * rr;
      Q += s - P; shift += (beam - .42) * w * 1.5;
      if (ring.w > 0.) cut *= exp(-(r - R) / (3.5 * k)) ;
    } else { float w = max(0., 1. - (R - r) / (R * .2)); float tw = -.16 * w * w * w * g; Q += ring.xy + mat2(cos(tw), sin(tw), -sin(tw), cos(tw)) * d - P; }
    float e = (r - R) / k;
    lit += mix(ALMOND, TEAL, smoothstep(.2, .75, beam)) * (exp(-e * e * .8) * (.42 + .62 * beam) + exp(-abs(e) / 9.) * (.09 + .22 * beam) + exp(-abs(e) / 34.) * .07 * beam);
  }
  // The top and bottom of the screen.
  if (hz.w > 0.) {
    float xn = (P.x - hx.x) / hx.y, H = hz.w, bow = ${field.BOW.toFixed(3)} * H * xn * xn;
    float a = P.y - hz.x + bow, b = hz.y - P.y + bow; vec2 S = vec2(fract(hz.z), floor(hz.z) / 100.);
    float st = a < H ? S.x : b < H ? S.y : 0., s = max(0., a < H ? a : b) / H;
    if (st > .004 && s < 1.) { float q = 1. - s, dy = H * (pull(s, st) - s); Q.y += a < H ? dy : -dy; Q.x += (P.x - hx.x) * ${field.SQ.toFixed(3)} * st * q * q; float way = (a < H ? -1. : 1.) * hx.z; shift += way * st * q * q * 1.3; cut *= 1. - .4 * st * q * q * q; }
  }
  return Q;
}
void main(){
  vec2 px = uv * res, q = px / (230. * k) + seed;
  float ft = t * .07;
  vec2 warp = vec2(fbm(q + vec2(ft, 0.)), fbm(q + vec2(5.2, 1.3) - vec2(0., ft))) - .5;
  // The drifting band where the shimmer swells, like light catching a film of oil.
  float band = pow(.5 + .5 * sin((px.x * .55 + px.y) / (res.y * 1.1) * 6.2832 - t * .3 + seed.x), 4.);
  vec2 d = warp * (1.1 + 3.2 * band) * k * amt / res;
  vec2 ca = normalize(warp + 1e-4) * (.45 + 1.1 * band) * k * amt / res;
  // Bend first (y runs down, as in the painters), then shimmer what arrives. Red light is bent a hair more than blue.
  vec2 P = vec2(px.x, res.y - px.y); float sh, cut, s1, c1; vec3 lit, l1;
  vec2 g0 = trace(P, 1., sh, cut, lit), b0 = (g0 - P) * vec2(1., -1.) / res, sp = b0 * .055; float sl = length(sp * res) / k; sp *= min(1., 2.6 / max(sl, .001));
  vec2 at = uv + d + b0;
  vec4 s0 = texture(tex, at), sr = texture(tex, at + ca + sp), sb = texture(tex, at - ca - sp);
  // Split colour only where the three samples cover the same thing. At the edge of a box that sits on
  // the see-through canvas, one sample lands outside it, which drew a bright coloured line round the box.
  float edge = clamp((abs(sr.a - s0.a) + abs(sb.a - s0.a)) * 4., 0., 1.);
  // The split is two faint ghosts of the picture, one almond and one teal, so no pure red or blue ever shows.
  const vec3 LU = vec3(.3, .59, .11); float l0 = dot(s0.rgb, LU);
  vec3 ghosts = (dot(sr.rgb, LU) - l0) * vec3(1., .8, .58) + (dot(sb.rgb, LU) - l0) * vec3(.45, .95, .86);
  vec4 col = vec4(clamp(s0.rgb + ghosts * .55 * (1. - edge), 0., 1.), s0.a);
  float lum = dot(col.rgb, vec3(.3, .59, .11));
  float film = fbm(q * 1.6 + warp * 2.4 + vec2(-ft * 1.4, ft));
  vec3 iri = mix(vec3(.5), .5 + .5 * cos(6.2832 * (film * 1.7 + vec3(0., .33, .67) + t * .025)), .42);
  col.rgb += (iri - .4) * lum * (.07 + .17 * band) * amt;
  // Light that fell in turns teal, light that climbed out turns almond. Both keep the picture's own brightness.
  float sg = clamp(abs(sh), 0., 1.) * .62, L0 = dot(col.rgb, vec3(.3, .59, .11));
  col.rgb = mix(col.rgb, (sh > 0. ? TEAL / .8 : ALMOND / .9) * L0, sg) * (1. + .3 * max(0., clamp(sh, -1., 1.)));
  col.rgb = clamp(col.rgb, 0., col.a) * cut; col.a *= cut;
  col = vec4(col.rgb + lit * (1. - col.rgb * .6), min(1., col.a + max(lit.r, max(lit.g, lit.b))));
  col.rgb = min(col.rgb, col.a);
  o = col;
}`;

let G = null;
function setup() {
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) { document.documentElement.classList.add('no-bend'); return (G = false); }
  const pr = gl.createProgram();
  for (const [ty, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const sh = gl.createShader(ty); gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(sh)); document.documentElement.classList.add('no-bend'); return (G = false); }
    gl.attachShader(pr, sh);
  }
  gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const loc = Object.fromEntries(['tex', 'res', 'seed', 't', 'k', 'amt', 'rodA', 'rodB', 'gateA', 'gateB', 'nr', 'ng', 'ring', 'hz', 'hx'].map((n) => [n, gl.getUniformLocation(pr, n)]));
  G = { cv, gl, loc };
  return G;
}

const f4 = new Float32Array(16), f3 = new Float32Array(12), r4 = new Float32Array(12), r2 = new Float32Array(6);
function weigh(gl, loc, k, rect) {
  mass.gates.forEach(([x, y, w, h, b, o, i], n) => { f4.set([x * k, y * k, w * k, h * k], n * 4); f3.set([Math.min(b, w / 2) * k, o, i], n * 3); });
  mass.rods.forEach(([x0, y0, x1, y1, m, r], n) => { r4.set([x0 * k, y0 * k, x1 * k, y1 * k], n * 4); r2.set([m * k, r * k], n * 2); });
  gl.uniform1i(loc.ng, mass.gates.length); gl.uniform1i(loc.nr, mass.rods.length); gl.uniform4fv(loc.gateA, f4); gl.uniform3fv(loc.gateB, f3); gl.uniform4fv(loc.rodA, r4); gl.uniform2fv(loc.rodB, r2);
  const g = mass.ring; gl.uniform4f(loc.ring, g ? g[0] * k : 0, g ? g[1] * k : 0, g ? g[2] * k : 0, g && g[3] ? 1 : 0);
  // Both strengths travel in one number: the top's as the fraction, the bottom's as whole hundredths.
  if (rect) { gl.uniform4f(loc.hz, -rect.top * k, (field.V - rect.top) * k, Math.min(.99, field.top) + Math.round(field.bottom * 100), field.H * k); gl.uniform3f(loc.hx, (field.W / 2 - rect.left) * k, field.W / 2 * k, field.way); } else gl.uniform4f(loc.hz, 0, 0, 0, 0);
}

// Draw `src` into the 2D canvas `out` with the shimmer. `k` = device pixels per CSS pixel, `seed` keeps pictures apart.
export function shimmer(src, out, t, k, seed = 0, amt = 1, rect = null) {
  const o = out.getContext('2d'), W = src.width, H = src.height;
  if (!W || !H) return;
  o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, out.width, out.height);
  if (G === null) setup();
  if (!G) { o.drawImage(src, 0, 0); return; }
  const { cv, gl, loc } = G;
  // The shared canvas only grows, so switching between pictures never reallocates it.
  if (cv.width < W || cv.height < H) { cv.width = Math.max(cv.width, W); cv.height = Math.max(cv.height, H); }
  gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  gl.uniform1i(loc.tex, 0); gl.uniform2f(loc.res, W, H); gl.uniform2f(loc.seed, seed * 3.7, seed * 1.9);
  gl.uniform1f(loc.t, t); gl.uniform1f(loc.k, k); gl.uniform1f(loc.amt, amt); weigh(gl, loc, k, rect);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  o.drawImage(cv, 0, cv.height - H, W, H, 0, 0, W, H);
}
