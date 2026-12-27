// One stylised shimmer over every demo picture: a slow flowing warp, a slight colour split along it, and an
// oily thin-film sheen on bright parts, with a stronger band drifting across now and then. Not a TV: no scanlines,
// no noise, no vignette. Each picture is painted into a hidden canvas; this pass draws it into the visible one.
const VS = `#version 300 es
in vec2 xy; out vec2 uv;
void main(){ uv = xy * .5 + .5; gl_Position = vec4(xy, 0., 1.); }`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D tex; uniform vec2 res, seed; uniform float t, k, amt;
in vec2 uv; out vec4 o;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
void main(){
  vec2 px = uv * res, q = px / (230. * k) + seed;
  float ft = t * .07;
  vec2 warp = vec2(fbm(q + vec2(ft, 0.)), fbm(q + vec2(5.2, 1.3) - vec2(0., ft))) - .5;
  // The drifting band where the shimmer swells, like light catching a film of oil.
  float band = pow(.5 + .5 * sin((px.x * .55 + px.y) / (res.y * 1.1) * 6.2832 - t * .3 + seed.x), 4.);
  vec2 d = warp * (1.1 + 3.2 * band) * k * amt / res;
  vec2 ca = normalize(warp + 1e-4) * (.45 + 1.1 * band) * k * amt / res;
  vec4 s0 = texture(tex, uv + d), sr = texture(tex, uv + d + ca), sb = texture(tex, uv + d - ca);
  // Split colour only where the three samples cover the same thing. At the edge of a box that sits on
  // the see-through canvas, one sample lands outside it, which drew a bright coloured line round the box.
  float edge = clamp((abs(sr.a - s0.a) + abs(sb.a - s0.a)) * 4., 0., 1.);
  vec4 col = mix(vec4(sr.r, s0.g, sb.b, s0.a), s0, edge);
  float lum = dot(col.rgb, vec3(.3, .59, .11));
  float film = fbm(q * 1.6 + warp * 2.4 + vec2(-ft * 1.4, ft));
  vec3 iri = mix(vec3(.5), .5 + .5 * cos(6.2832 * (film * 1.7 + vec3(0., .33, .67) + t * .025)), .42);
  col.rgb += (iri - .4) * lum * (.07 + .17 * band) * amt;
  col.rgb = clamp(col.rgb, 0., col.a);
  o = col;
}`;

let G = null;
function setup() {
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return (G = false);
  const pr = gl.createProgram();
  for (const [ty, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const sh = gl.createShader(ty); gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(sh)); return (G = false); }
    gl.attachShader(pr, sh);
  }
  gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const loc = Object.fromEntries(['tex', 'res', 'seed', 't', 'k', 'amt'].map((n) => [n, gl.getUniformLocation(pr, n)]));
  G = { cv, gl, loc };
  return G;
}

// Draw `src` into the 2D canvas `out` with the shimmer. `k` = device pixels per CSS pixel, `seed` keeps pictures apart.
export function shimmer(src, out, t, k, seed = 0, amt = 1) {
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
  gl.uniform1f(loc.t, t); gl.uniform1f(loc.k, k); gl.uniform1f(loc.amt, amt);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  o.drawImage(cv, 0, cv.height - H, W, H, 0, 0, W, H);
}
