import { grade, category } from './palette.js';
// Static ellipsoids from block_box_to_box.spz. The articulated parts carry fitted surface splats.
// The screen covariance is J R diag(s²) R' J' with J the local perspective projection.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 p;
layout(location=1) in vec3 c;
layout(location=2) in float b;
layout(location=3) in vec3 scale;
layout(location=4) in vec3 quat;
layout(location=5) in float opacity;
uniform mat4 M[16]; uniform vec3 X,Y,Z,T,mid;
uniform vec2 res,lens; uniform float f,R,full,feather,build,lod;
uniform vec3 camP[6],camC[6],segments[15];
out vec4 rgba; out vec3 conic;
float h(int i){uint n=uint(i)*747796405u+2891336453u;n=((n>>((n>>28u)+4u))^n)*277803737u;return float((n>>22u)^n)/4294967295.;}
vec3 rotateQ(vec4 q,vec3 d){return d+2.*cross(q.xyz,cross(q.xyz,d)+q.w*d);}
void main(){
  gl_Position=vec4(2,2,2,1);gl_PointSize=1.;
  int id=int(b+.5);bool env=id==15;
  mat4 B=M[id]; vec3 w=(B*vec4(p,1)).xyz;
  float hash=h(gl_VertexID),fly=0.,seg=0.,scan=0.;
  float edge=env && feather>0.?1.-smoothstep(.35*feather,.83*feather,length((w.xy-mid.xy)*vec2(1.,1.08))):1.;
  if(edge<.008)return;
  int ci=int(h(gl_VertexID*7+3)*5.999);
  if(build<6.8){
    float t0=.112*float(ci)+hash*1.08+(env?0.:.24+.24*clamp(w.z,0.,1.));
    if(build<t0)return;
    fly=1.-smoothstep(t0,t0+.57,build);
    if(!env){
      float tr=4.25+clamp((w.z+.05)/.85,0.,1.)*1.85;
      float recovered=smoothstep(tr,tr+.42,build);
      seg=smoothstep(2.18,2.85,build)*(1.-recovered);
      scan=exp(-pow(abs(build-tr-.21)*7.,2.));
      // Keep the quantisation step, showing the same elliptical kernels at voxel centres.
      vec3 grid=(B*vec4((floor(p/400.)+.5)*400.,1.)).xyz;
      w=mix(w,grid,smoothstep(3.32,4.06,build)*(1.-recovered)*.68);
    }
    w=mix(w,camP[ci],fly);
  }
  vec3 d=w-T;float z=dot(d,Z);if(z<.13)return;
  vec2 uv=vec2(dot(d,X),dot(d,Y))/z;
  float focal=f*res.y;
  vec2 px=.5*res+focal*uv*vec2(1,-1);
  float focus=max(full,1.-smoothstep(.80*R,R,distance(px,lens)));
  vec3 vq=quat*2.-1.;vec4 q=normalize(vec4(vq,sqrt(max(0.,1.-dot(vq,vq)))));
  mat3 basis=mat3(B)*16000.;
  vec3 N=basis*rotateQ(q,vec3(0,0,1));
  vec3 col=c;
  if(!env){
    vec3 V=normalize(-d);
    if(dot(N,V)<0.)N=-N;
    float nd=max(0.,dot(N,normalize(vec3(-.36,-.5,.81))));
    float rim=pow(1.-clamp(dot(N,V),0.,1.),3.);
    col=c*mix(vec3(.47,.52,.57),vec3(1.07,1.04,1.),nd)+vec3(.042,.071,.068)*rim;
    col=mix(col,segments[min(id,14)]*(.62+.45*nd),seg*.90);
    col=mix(col,vec3(.78,1.,.95),scan*.67);
  }
  float l=dot(col,vec3(.30,.59,.11));
  col=mix(mix(vec3(l),col,.62+.38*seg),col,focus);
  col=mix(col,camC[ci],fly*.85);
  // Broader, individually legible lobes outside the reading lens.
  vec3 sigma=exp(scale/16.-10.);
  float sparse=1.-focus;
  sigma*=mix(lod,1.,env?1.:0.)*(env?1.:.74);
  float seed=h(gl_VertexID*5+83);
  if(env) sigma*=mix(1.,.60,sparse);
  else sigma*=mix(vec3(1.),vec3(1.8,.84,1.),sparse);
  float field=env?mix(.10,1.35,smoothstep(.55,.78,seed)):mix(.035,1.18,smoothstep(.70,.74,seed));
  if(env)edge*=1.-.9*smoothstep(.52,.96,length(w.xy-mid.xy));
  sigma*=1.-fly*.64;
  vec3 U=basis*rotateQ(q,vec3(sigma.x,0,0)), V=basis*rotateQ(q,vec3(0,sigma.y,0)), W=N*sigma.z;
  vec3 dx=(X-Z*uv.x)*(focal/z),dy=(Y-Z*uv.y)*(focal/z);
  vec3 j=vec3(dot(dx,U),dot(dx,V),dot(dx,W)),k=vec3(dot(dy,U),dot(dy,V),dot(dy,W));
  float xx=dot(j,j)+.23, yy=dot(k,k)+.23, xy=dot(j,k);
  float alpha=opacity*edge*(1.-fly*.87);
  alpha=min(.99,alpha*mix(1.,field,sparse));
  if(alpha<.008)return;
  float diameter=min(164.,ceil(5.8*sqrt(max(xx,yy))));
  conic=vec3(yy,-2.*xy,xx)*(.5*diameter*diameter/max(.0001,xx*yy-xy*xy));
  rgba=vec4(col,alpha);
  gl_Position=vec4(px/res*2.-1.,0.,1.);
  gl_PointSize=diameter;
}`;
const FS=`#version 300 es
precision highp float;
in vec4 rgba; in vec3 conic; out vec4 o;
void main(){
  vec2 q=gl_PointCoord-.5;
  float r=dot(conic,vec3(q.x*q.x,q.x*q.y,q.y*q.y));
  if(r>4.18)discard;
  float a=rgba.a*exp(-r);
  o=vec4(rgba.rgb*a,a);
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

const url = (n) => new URL(n, import.meta.url), bin = (n) => fetch(url(n)).then((r) => { if (!r.ok) throw new Error(n + ' ' + r.status); return r.arrayBuffer(); });
const STRIDE=18, unzig = v=>(v>>>1)^-(v&1);
const scene={info:null,pose:null,pts:null,have:0,stage:-1,pace:0,subs:new Set()};
function moves(buf, F, B) {
  const u = new Uint8Array(buf), n = F * B * 7, out = new Float32Array(n);
  for (let b = 0, o = 0; b < B; b++) for (let k = 0; k < 7; k++) { let v = 0; for (let f = 0; f < F; f++, o++) { v += unzig(u[o] | u[n + o] << 8); out[(f * B + b) * 7 + k] = v / (k < 3 ? 8192 : 16384); } }
  return out;
}
async function stage(i) {
  const { info } = scene, first = i ? info.stages[i - 1] : 0, t0 = performance.now(), buf = await bin(`gauss-${i}.bin`);
  scene.pace = buf.byteLength * .36 / Math.max(1, performance.now() - t0); // compressed KB a second, roughly
  if(buf.byteLength!==(info.stages[i]-first)*STRIDE)throw Error('Invalid splat stage');
  new Uint8Array(scene.pts,first*STRIDE,buf.byteLength).set(new Uint8Array(buf)); scene.have = info.stages[i]; scene.stage = i; scene.subs.forEach((f) => f(first, scene.have));
}
let first, next = null;
export const load = () => first ??= Promise.all([fetch(url('gauss.json')).then((r) => r.json()), bin('motion-q.bin')]).then(async ([info, mo]) => { scene.info = info; scene.pose = moves(mo, info.frames, info.bodies); scene.pts = new ArrayBuffer(info.points * STRIDE); await stage(0); return scene; }).catch((e) => { first = null; throw e; });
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
  // Depth-sorted premultiplied alpha. A depth write would hide translucent neighbours.
  if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));
  const attrib=(i,n,t,o,unit=false)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,t,unit,STRIDE,o)};
  attrib(0,3,gl.SHORT,0);attrib(1,3,gl.UNSIGNED_BYTE,6,true);attrib(2,1,gl.UNSIGNED_BYTE,9);
  attrib(3,3,gl.UNSIGNED_BYTE,10);attrib(4,3,gl.UNSIGNED_BYTE,13,true);attrib(5,1,gl.UNSIGNED_BYTE,16,true);
  gl.disable(gl.DEPTH_TEST);
  const indices=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,info.points*4,gl.DYNAMIC_DRAW);
  const positions=new Int16Array(pts),data=new Uint8Array(pts),hist=new Uint32Array(4096),
    buckets=new Uint16Array(info.points),order=new Uint32Array(info.points),rows=new Float32Array(64);
  function sort(Z,n) {
    for(let j=0;j<64;j++){const i=j*4;rows[j]=Z[0]*mats[i]+Z[1]*mats[i+1]+Z[2]*mats[i+2]}
    hist.fill(0);
    for(let j=0,i=0;j<n;j++,i+=9){
      const k=data[i*2+9]*4;
      const z=positions[i]*rows[k]+positions[i+1]*rows[k+1]+positions[i+2]*rows[k+2]+rows[k+3];
      const bin=Math.min(4095,Math.max(0,(2048+z*970)|0));buckets[j]=bin;hist[bin]++;
    }
    let total=0;
    for(let i=4095;i>=0;i--){const count=hist[i];hist[i]=total;total+=count}
    for(let i=0;i<n;i++)order[hist[buckets[i]]++]=i;
    gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,0,order,0,n);
  }
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const loc = Object.fromEntries(['M','X','Y','Z','T','mid','res','lens','f','R','lod','feather','full','build','camP','camC','segments'].map((n) => [n, gl.getUniformLocation(pr, n)]));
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
  // Match the old golden-angle segment hues, once per model rather than per vertex.
  const swatches = Array.from({length:15},(_,i)=> {
    const h=(i*.618+.07)%1;
    return category([0,4,2].map(x=>Math.round(255*.43*(1+Math.min(1,Math.max(0,Math.abs((6*h+x)%6-3)-1)))))).map(x=>x/255);
  });
  gl.uniform3fv(loc.segments,new Float32Array(swatches.flat()));
  for(let i=0;i<18;i+=3) CAMC.set(grade(Array.from(CAMC.slice(i,i+3),x=>Math.round(x*255))).map(x=>x/255),i);
  setPose(0);
  const api = {
    info, setPose, most: Infinity, get count() { return Math.min(have, api.most); },
    draw(cam, o) {                                                        // lens and R in device pixels
      const w = canvas.width, h = canvas.height; gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(loc.M, false, mats); for (const k of 'XYZT') gl.uniform3fv(loc[k], cam[k]);
      gl.uniform3fv(loc.mid, o.mid ?? [.45, 0, 0]); gl.uniform2f(loc.res, w, h); gl.uniform2f(loc.lens, o.lens[0], h - o.lens[1]);
      gl.uniform1f(loc.f, cam.f); gl.uniform1f(loc.R, o.R); // Fewer points are drawn larger, so surfaces stay closed. Detail eases in as more points arrive.
      const n = api.count; shown = still || !shown || o.build == null ? n : shown + (n - shown) * .06; const near = Math.min(have, Math.ceil(shown));
      gl.uniform1f(loc.lod,Math.sqrt(info.points/near));
      gl.uniform1f(loc.feather,o.feather??0);gl.uniform1f(loc.full,o.full??0);gl.uniform1f(loc.build,o.build??99);
      gl.uniform3fv(loc.camP,CAMP);gl.uniform3fv(loc.camC,CAMC);
      sort(cam.Z,near);
      gl.drawElements(gl.POINTS,near,gl.UNSIGNED_INT,0);
    },
  };
  let shown = 0; put(0, scene.have); scene.subs.add(put);
  return api;
}
