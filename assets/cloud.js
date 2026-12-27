// Real reconstruction drawn as points. Outside the lens: raw samples. Inside: full colour and size.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 p; layout(location=1) in vec3 c; layout(location=2) in float b; layout(location=3) in vec3 n;
uniform mat4 M[16]; uniform vec3 X, Y, Z, T, ink, mid; uniform vec2 res, lens, shift;
uniform float f, R, size, feather, full, grain, build; uniform vec3 camP[6], camC[6];
out vec3 v; out float a; out float soft; out float shp; out vec2 dir; out float asp;
float h(int i){ uint n = uint(i) * 747796405u + 2891336453u; n = ((n >> ((n >> 28) + 4u)) ^ n) * 277803737u; return float((n >> 22) ^ n) / 4294967295.0; }
vec2 P(vec3 w){ vec3 q = w - T; float z = max(dot(q, Z), .05); return vec2(dot(q, X), -dot(q, Y)) * f * res.y / z; }
vec3 hue(float x){ vec3 k = clamp(abs(mod(x * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); return mix(vec3(1.), k, .5) * .86; }
void main(){
  mat4 B = M[int(b + .5)]; vec3 w = (B * vec4(p, 1.)).xyz, surf = w;
  float r = h(gl_VertexID), r2 = h(gl_VertexID * 7 + 3), r3 = h(gl_VertexID * 13 + 5), ang = h(gl_VertexID * 11 + 9) * 6.2832;
  bool still = b > 14.5;
  // The build, in four stages: (1) each camera sprays Gaussians along its rays; (2) each object's Gaussians take
  // their segment's colour; (3) they snap into a voxel grid; (4) a scan rises through the grid and every voxel
  // regresses onto the object's mesh surface.
  int ci = int(r2 * 5.999); float fly = 0., loose = 0., seg = 0., vox = 0., reg = 1., scan = 0.;
  dir = vec2(cos(ang), sin(ang)); asp = 1.; shp = 0.;
  if (build < 90.) {
    float t0 = still ? r3 * 1.7 : .35 + r3 * 1.5, k = clamp((build - t0) / .55, 0., 1.);
    if (k <= 0. || r < clamp((build - 19.) / 1.3, 0., 1.)) { gl_Position = vec4(2., 2., 2., 1.); return; }
    float e = 1. - pow(1. - k, 2.2); fly = 1. - e;
    vec3 from = camP[ci]; w = mix(from, w, e);
    vec2 sd = P(surf) - P(from); if (dot(sd, sd) > 1.) dir = normalize(sd * vec2(1., -1.)); asp = 1. + 3.2 * fly;
    if (!still) {
      seg = smoothstep(2.3, 2.9, build); vox = smoothstep(3.4, 4.1, build);
      float tr = 4.5 + clamp((surf.z + .05) / .85, 0., 1.) * 1.9; reg = smoothstep(tr, tr + .3, build); scan = exp(-pow((build - tr - .12) * 7., 2.));
      loose = (1. - vox) * (1. - fly);
      vec3 j = vec3(h(gl_VertexID * 3 + 1), h(gl_VertexID * 5 + 2), r3) - .5;
      vec3 gp = w + j * .055 * (1. - fly);                                   // a loose Gaussian near the surface
      vec3 vp = (B * vec4((floor(p / 480.) + .5) * 480., 1.)).xyz;           // its voxel: 3 cm cells in the object's own frame
      w = mix(mix(gp, vp, vox), surf, reg);
      if (loose > .01) asp = mix(asp, 2.2, loose);
      shp = vox * (1. - reg);
    }
  }
  vec3 q = w - T; float z = dot(q, Z);
  if (z < .05) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 s = vec2(dot(q, X), -dot(q, Y)) * 2. * f / z; s.x *= res.y / res.x; s += shift;
  gl_Position = vec4(s * z, (1. - .1 / z) * z, z);
  float d = length((w.xy - mid.xy) * vec2(1., 1.1));
  vec2 px = (s * .5 + .5) * res;
  float m = max(full, 1. - smoothstep(R * .7, R, distance(px, lens)));
  bool gone = (feather > 0. && still && r < smoothstep(feather * .5, feather, d)) || (still && r > mix(grain, 1., m));
  if (gone) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 k = c;
  if (!still) { vec3 N = normalize(mat3(B) * n), E = normalize(T - w); if (dot(N, E) < 0.) N = -N;
    float up = dot(N, normalize(vec3(-.35, -.5, .8))) * .5 + .5, edge = pow(1. - dot(N, E), 2.); k = c * mix(vec3(.34, .39, .43), vec3(1.0, .99, .96), up * up * 1.05) * (1. - .28 * edge); }
  float l = dot(k, vec3(.3, .59, .11));
  v = mix(mix(mix(ink, vec3(l), still ? .5 : .82), k, .3), k, m);
  vec3 sc = hue(fract(b * .618 + .07));
  v = mix(v, camC[ci], fly * .8);                                           // in flight: its camera's colour
  if (!still) { v = mix(v, mix(c, camC[ci], .3), loose * .6); v = mix(v, sc, seg * (1. - reg)); v = mix(v, vec3(1.), scan * .7); }
  a = 1. - .5 * loose; soft = max(fly, loose);
  // Settled: each sample is a flat Gaussian lying on the surface. It shows as an ellipse squashed along
  // the surface normal, large enough that neighbours overlap into one smooth skin.
  float lie = (1. - soft) * (1. - shp);
  if (lie > .01) {
    vec3 N = normalize(mat3(B) * n), E = normalize(T - w); float ne = abs(dot(N, E));
    vec2 nd = (P(w + N * .02) - P(w)) * vec2(1., -1.);
    if (dot(nd, nd) > 1e-6) { vec2 tn = normalize(vec2(-nd.y, nd.x)); dir = normalize(mix(dir, tn, lie)); asp = mix(asp, 1. / max(ne, .32), lie); }
  }
  float base = size * f * res.y / z * mix(.62, still ? 1.3 : 1., m) * mix(1., still ? mix(1.15, 2.3, m) : 2.1, lie);
  float g = base * mix(1., 1.7 + 1.4 * loose, soft), cell = .03 * f * res.y / z * 1.04;
  gl_PointSize = clamp(mix(g, cell, shp), 1., 72.);
}`;
const FS = `#version 300 es
precision mediump float; in vec3 v; in float a; in float soft; in float shp; in vec2 dir; in float asp; out vec4 o;
void main(){
  vec2 q = gl_PointCoord - .5; q.y = -q.y;
  if (shp > .5) { vec2 aq = abs(q); float e = max(aq.x, aq.y); o = vec4(v * (e > .41 ? .45 : 1.), 1.); gl_FragDepth = gl_FragCoord.z; return; }  // a voxel with a dark edge: the grid shows
  vec2 u = vec2(dot(q, dir), dot(q, vec2(-dir.y, dir.x)));
  float d = (u.x * u.x + u.y * u.y * asp * asp) * 4.; if (d > 1.) discard;
  // A Gaussian falloff. Its fainter rim is pushed slightly back in depth, so a neighbour's bright core always
  // wins over it: overlapping splats merge into one smooth surface, soft only at the outline.
  float g = a * exp(-d * mix(2.2, 3.2, soft)); if (g < .03) discard; o = vec4(v * g, g);
  gl_FragDepth = gl_FragCoord.z + (1. - g) * .0006;
}`;

const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

export function orbit(at, dist, az, el, f) {
  const T = [at[0] + dist*Math.cos(el)*Math.cos(az), at[1] + dist*Math.cos(el)*Math.sin(az), at[2] + dist*Math.sin(el)];
  const Z = unit(sub(at, T)), X = unit(cross(Z, [0, 0, 1])); return { T, X, Y: cross(Z, X), Z, f };
}
export function fromPhoto(c) { const m = c.c2w, k = (j) => [m[0][j], m[1][j], m[2][j]]; return { X: k(0), Y: k(1), Z: k(2), T: k(3), f: c.f / 360 }; }
export function blend(a, b, t) { const Z = unit(mix(a.Z, b.Z, t)); let X = mix(a.X, b.X, t); X = unit(sub(X, Z.map((v) => v * dot(X, Z)))); return { T: mix(a.T, b.T, t), X, Y: cross(Z, X), Z, f: a.f + (b.f - a.f) * t }; }

/* ── The scene arrives in stages. Stage 0 is already a fair, coarser copy of everything; later stages fill it in. ──
   tools/pack_scene.py writes the files: points sorted along a curve and stored as differences, column by column. */
const url = (n) => new URL(n, import.meta.url), bin = (n) => fetch(url(n)).then((r) => { if (!r.ok) throw new Error(n + ' ' + r.status); return r.arrayBuffer(); });
const Q = 8, STRIDE = 14, unzig = (v) => (v >>> 1) ^ -(v & 1);
const scene = { info: null, pose: null, pts: null, have: 0, stage: -1, pace: 0, subs: new Set() };
function unpack(buf, first, n, bodies) {
  const cnt = new Uint32Array(buf, 0, bodies + 1), u = new Uint8Array(buf, (bodies + 1) * 4), i16 = new Int16Array(scene.pts, first * STRIDE), u8 = new Uint8Array(scene.pts, first * STRIDE);
  let o = 0; for (let a = 0; a < 3; a++) { let v = 0; for (let i = 0; i < n; i++) { v += unzig(u[o + i] | u[o + n + i] << 8); i16[i * 7 + a] = v * Q; } o += 2 * n; }
  const full = (v) => (v << 2) | (v >> 4), dr = new Int8Array(u.buffer, u.byteOffset + o + n, n), db = new Int8Array(u.buffer, u.byteOffset + o + 2 * n, n); let g = 0;
  for (let i = 0; i < n; i++) { g += unzig(u[o + i]); const k = i * STRIDE + 6; u8[k] = full(g + dr[i]); u8[k + 1] = full(g); u8[k + 2] = full(g + db[i]); }
  o += 3 * n; const m = n - cnt[bodies], nn = new Int8Array(u.buffer, u.byteOffset + o, m * 3), i8 = new Int8Array(scene.pts, first * STRIDE);
  let i = 0; for (let b = 0; b <= bodies; b++) for (let c = 0; c < cnt[b]; c++, i++) { u8[i * STRIDE + 9] = b; if (b < bodies) for (let a = 0; a < 3; a++) i8[i * STRIDE + 10 + a] = nn[a * m + i] * 8; }
}
function moves(buf, F, B) {
  const u = new Uint8Array(buf), n = F * B * 7, out = new Float32Array(n);
  for (let b = 0, o = 0; b < B; b++) for (let k = 0; k < 7; k++) { let v = 0; for (let f = 0; f < F; f++, o++) { v += unzig(u[o] | u[n + o] << 8); out[(f * B + b) * 7 + k] = v / (k < 3 ? 8192 : 16384); } }
  return out;
}
async function stage(i) {
  const { info } = scene, first = i ? info.stages[i - 1] : 0, t0 = performance.now(), buf = await bin(`scene-${i}.bin`);
  scene.pace = buf.byteLength * .36 / Math.max(1, performance.now() - t0); // compressed KB a second, roughly
  unpack(buf, first, info.stages[i] - first, info.bodies); scene.have = info.stages[i]; scene.stage = i; scene.subs.forEach((f) => f(first, scene.have));
}
let first, next = null;
export const load = () => first ??= Promise.all([fetch(url('scene.json')).then((r) => r.json()), bin('motion-q.bin')]).then(async ([info, mo]) => { scene.info = info; scene.pose = moves(mo, info.frames, info.bodies); scene.pts = new ArrayBuffer(info.points * STRIDE); await stage(0); return scene; }).catch((e) => { first = null; throw e; });
// Ask for more detail, up to `most` points. Slow and metered connections stay with what they have.
export function refine(most) {
  if (next || scene.stage < 0 || scene.stage > 1 || scene.info.stages[scene.stage] >= most || navigator.connection?.saveData || scene.pace < (scene.stage ? 260 : 70)) return;
  next = stage(scene.stage + 1).catch(() => {}).then(() => { next = null; });
}

export async function cloud(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  const { info, pose, pts } = await load();
  const pr = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    gl.attachShader(pr, sh);
  }
  gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, info.points * STRIDE, gl.STATIC_DRAW);
  const put = (a, b) => { gl.bufferSubData(gl.ARRAY_BUFFER, a * STRIDE, new Uint8Array(pts, a * STRIDE, (b - a) * STRIDE)); have = b; api.fresh = true; }; let have = 0;
  [0, 1, 2, 3].forEach((i) => gl.enableVertexAttribArray(i));
  gl.vertexAttribPointer(0, 3, gl.SHORT, false, 14, 0); gl.vertexAttribPointer(1, 3, gl.UNSIGNED_BYTE, true, 14, 6); gl.vertexAttribPointer(2, 1, gl.UNSIGNED_BYTE, false, 14, 9); gl.vertexAttribPointer(3, 3, gl.BYTE, true, 14, 10);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const loc = Object.fromEntries(['M','X','Y','Z','T','ink','mid','res','lens','shift','f','R','size','feather','full','grain','build','camP','camC'].map((n) => [n, gl.getUniformLocation(pr, n)]));
  const K = 1 / 16000, mats = new Float32Array(256), nb = info.bodies;   // points are stored in 1/16000 m
  mats.set([K,0,0,0, 0,K,0,0, 0,0,K,0, 0,0,0,1], 240);
  function setPose(u) {                                                   // 0..1 along the recording
    const x = Math.min(Math.max(u, 0), 1) * (info.frames - 1), i = Math.min(x | 0, info.frames - 2), t = x - i;
    for (let k = 0; k < nb; k++) {
      const A = (i * nb + k) * 7, B = A + nb * 7, v = [0, 1, 2].map((j) => pose[A+j] + (pose[B+j] - pose[A+j]) * t);
      let q = [3,4,5,6].map((j) => pose[A+j]), r = [3,4,5,6].map((j) => pose[B+j]);
      if (q[0]*r[0] + q[1]*r[1] + q[2]*r[2] + q[3]*r[3] < 0) r = r.map((n) => -n);
      const [a, b, c, w] = unit(mix(q, r, t));
      mats.set([(1-2*(b*b+c*c))*K, 2*(a*b+c*w)*K, 2*(a*c-b*w)*K, 0, 2*(a*b-c*w)*K, (1-2*(a*a+c*c))*K, 2*(b*c+a*w)*K, 0, 2*(a*c+b*w)*K, 2*(b*c-a*w)*K, (1-2*(a*a+b*b))*K, 0, ...v, 1], k * 16);
    }
  }
  // Camera centres and one muted colour per camera, for the spraying.
  const CAMP = new Float32Array(info.cams.flatMap((c) => [c.c2w[0][3], c.c2w[1][3], c.c2w[2][3]]).slice(0, 18));
  const CAMC = new Float32Array([.62,.78,.9, .93,.72,.55, .66,.86,.7, .84,.68,.9, .95,.86,.58, .58,.82,.86]);
  setPose(0);
  const api = {
    info, setPose, most: Infinity, get count() { return Math.min(have, api.most); },
    draw(cam, o) {                                                        // lens and R in device pixels
      const w = canvas.width, h = canvas.height; gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(loc.M, false, mats); for (const k of 'XYZT') gl.uniform3fv(loc[k], cam[k]);
      gl.uniform3fv(loc.ink, o.ink); gl.uniform3fv(loc.mid, o.mid ?? [.45, 0, 0]); gl.uniform2f(loc.res, w, h); gl.uniform2f(loc.lens, o.lens[0], h - o.lens[1]); gl.uniform2fv(loc.shift, o.shift ?? [0, 0]);
      gl.uniform1f(loc.f, cam.f); gl.uniform1f(loc.R, o.R); // Fewer points are drawn larger, so surfaces stay closed. Detail eases in as more points arrive.
      const n = api.count; shown = still || !shown ? n : shown + (n - shown) * .06; const near = Math.min(have, Math.ceil(shown));
      gl.uniform1f(loc.size, (o.size ?? .0075) * Math.min(2.1, (info.points / near) ** .36)); gl.uniform1f(loc.feather, o.feather ?? 0); gl.uniform1f(loc.full, o.full ?? 0); gl.uniform1f(loc.grain, o.grain ?? .5); gl.uniform1f(loc.build, o.build ?? 99); gl.uniform3fv(loc.camP, CAMP); gl.uniform3fv(loc.camC, CAMC);
      gl.drawArrays(gl.POINTS, 0, near);
    },
  };
  let shown = 0; put(0, scene.have); scene.subs.add(put);
  return api;
}
