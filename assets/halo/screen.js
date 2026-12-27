// The lamp, cut scenery and articulated puppet live on different planes.
// All coordinates in this module are local to the small theatre.
const ink='#191917', tau=Math.PI*2;
const clamp=x=>Math.max(0,Math.min(1,x));
const pool=new Map();
function layer(key,w,h){
  let el=pool.get(key);
  if(!el){el=document.createElement('canvas');pool.set(key,el)}
  if(el.width!==w||el.height!==h){el.width=w;el.height=h}
  return el.getContext('2d');
}
function random(seed){let state=seed;return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}}
function oval(c,x,y,rx,ry,col){
  c.save();c.translate(x,y);c.scale(rx,ry);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,col);g.addColorStop(1,'rgba(24,23,20,0)');
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
// Project alpha only. Canvas shadows also work on browsers without CanvasFilter.
function cast(c,src,x,y,w,h,blur,alpha,colour=ink){
  if(alpha<=.001)return;
  const off=3200;c.save();c.globalAlpha=alpha;c.shadowColor=colour;c.shadowBlur=blur;
  c.shadowOffsetX=off;c.drawImage(src,x-off,y,w,h);c.restore()
}
function leaves(c,x,y,len,angle,depth,rnd){
  const dx=Math.cos(angle)*len,dy=Math.sin(angle)*len;
  c.strokeStyle=ink;c.lineWidth=Math.max(.55,len*.036);
  c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+.46*dx-.08*dy,y+.5*dy+.1*dx,x+dx,y+dy);c.stroke();
  if(depth>0){
    leaves(c,x+dx,y+dy,len*(.56+.16*rnd()),angle+.53*(rnd()-.45),depth-1,rnd);
    leaves(c,x+dx*.7,y+dy*.7,len*.61,angle+(rnd()>.5?1:-1)*(.42+.65*rnd()),depth-1,rnd);
  }
  if(depth<3)for(let i=0;i<6;i++){
    const d=.2+rnd(),a=angle+(i%2?1:-1)*(.45+.95*rnd()),l=(.46+rnd()*.8)*len;
    c.save();c.translate(x+d*dx,y+d*dy);c.rotate(a);c.scale(l,l);
    c.fillStyle=ink;c.beginPath();c.moveTo(0,0);c.bezierCurveTo(.35,-.18,.68,-.23,1,.025);
    c.bezierCurveTo(.65,.08,.45,.31,0,0);c.fill();c.restore()
  }
}
function textures(w,h){
  const id=w+'x'+h;
  if(pool.has('set:'+id))return pool.get('set:'+id);
  if(pool.size>24)pool.clear();
  const paper=layer(id+'paper',w,h),branches=layer(id+'leaves',w,h),light=layer(id+'rays',w,h);
  const rng=random(5134);
  // The weave is stationary, so grain never flickers on a paused frame.
  const im=paper.createImageData(w,h);
  for(let i=0;i<w*h;i++){
    const n=(rng()+rng()-1)*17+4*Math.sin(i%w*2.6)+3*Math.sin(Math.floor(i/w)*1.78);
    im.data.set([n<0?18:254,n<0?17:250,n<0?16:240,Math.abs(n)],i*4);
  }
  paper.putImageData(im,0,0);
  for(let i=0;i<w*h/68;i++){
    const x=rng()*w,y=rng()*h;
    paper.strokeStyle=rng()>.5?'rgba(255,250,238,.045)':'rgba(24,20,20,.045)';
    paper.lineWidth=.45;paper.beginPath();paper.moveTo(x,y);paper.lineTo(x+9*rng()-4,y+5*rng()-2);paper.stroke()
  }
  leaves(branches,w*1.05,h*.03,h*.27,2.71,4,rng);
  leaves(branches,-.04*w,-.06*h,.24*h,.76,4,rng);
  leaves(branches,-.05*w,h*.85,.25*h,-1.07,4,rng);
  light.save();light.transform(1,-.13,.40,1,-.22*w,-.12*h);light.fillStyle='#fff';
  for(let j=0;j<3;j++)for(let k=0;k<2;k++)light.fillRect(j*w*.265,k*h*.54,w*.237,h*.505);
  light.restore();
  const v={paper:paper.canvas,branches:branches.canvas,light:light.canvas};
  pool.set('set:'+id,v);return v
}
const outdoor=new Set(['cycling','walking','running']);
function setting(c,w,h,t,act,travel){
  const {branches,light}=textures(w,h);
  const air=outdoor.has(act),shift=air?Math.sin(travel*.72)*.054:0;
  const g=c.createRadialGradient(w*.43,h*.38,h*.06,w*.46,h*.46,Math.max(w*.75,h*.8));
  g.addColorStop(0,'#e3d9bd');g.addColorStop(.44,'#b7ae97');g.addColorStop(.78,'#797567');g.addColorStop(1,'#484842');
  c.fillStyle=g;c.fillRect(0,0,w,h);
  if(!air)cast(c,light,Math.sin(t*.47)*5,0,w,h,h*.024,.58,'#fff3d7');
  const drift=Math.sin(t*1.35)*.007+Math.sin(t*.67)*.011;
  cast(c,branches,-w*(.07+shift+drift),-h*.06,w*1.17,h*1.19,h*.049,air ? .49 : .26);
  cast(c,branches,-w*(.09+shift+.5*drift),-h*.10,w*1.13,h*1.15,h*.014,air ? .55 : .29);
  if(air){
    const stride=.89*w,progress=travel*h*.052;
    for(let j=-1;j<3;j++){
      const x=j*stride-progress%stride;
      cast(c,branches,x,-h*.14,w*.97,h*1.23,h*.027,.25);
    }
  }
  const floor=c.createLinearGradient(0,.72*h,0,h);
  floor.addColorStop(0,'rgba(32,29,23,0)');floor.addColorStop(.31,'rgba(38,34,27,.21)');floor.addColorStop(.36,'rgba(28,26,23,.40)');floor.addColorStop(1,'rgba(31,30,28,.62)');
  c.fillStyle=floor;c.fillRect(0,h*.72,w,h*.28);
  if(!air)cast(c,light,.1*w,.79*h,w,h*.24,h*.016,.19,'#fff4d8');
}
export function theatre(out,box,t,scene,draw,props,devices){
  const [x,y,bw,bh]=box;
  const h=Math.max(144,Math.min(360,Math.round(bh*out.getTransform().a)));
  const w=Math.max(80,Math.round(h*bw/bh)),g=layer('screen',w,h);
  const mask=layer('mask',w,h), actor=layer('actor',w,h);
  const r={x:0,y:0,w,h},s=Math.min(h*(scene.phase==='jumping' ? .304 : .4),w*.52),base=h*.8,cx=w*.42;
  const map=([a,b,d])=>[cx+(a-.16*d)*s,base-(b-.1*d)*s];
  const {phase,pose,travel,change}=scene;
  const J=pose.joints;
  setting(g,w,h,t,phase,travel);
  const shift=change*.028+.004*Math.sin(t*.72);
  const project=(m,fn)=>{
    m.clearRect(0,0,w,h);m.save();
    m.translate(cx,base);m.transform(1+shift,0,-shift*.67,1+shift,0,0);m.translate(-cx,-base);
    fn(m);m.restore();
  };
  // Obstacles are further from the cloth. Only their silhouettes are cast.
  const scenery=side=>{
    if(!props)return;
    project(mask,m=>props(m,r,map,side));
    cast(g,mask.canvas,0,0,w,h,h*(.008+.01*change),side==='back' ? .72 : .48);
  };
  scenery('back');
  if(phase!=='cycling'&&phase!=='climbing stairs'){
    const lift=clamp((Math.min(J.ankleL[1],J.ankleR[1])-.085)*3);
    oval(g,cx,base+.009*h,s*.61,.03*h,'rgba(24,22,19,'+(.62-.32*lift)+')');
    for(const side of ['L','R']){
      const foot=J['ankle'+side];
      oval(g,map(foot)[0]+.03*s,base+.004*h,.21*s,.012*h,'rgba(10,11,10,'+(.77*clamp(1-(foot[1]-.085)*7))+')');
    }
  }
  project(actor,m=>{draw(m,J,map,s);devices(m,J,map,s)});
  const drift=.5+.5*Math.sin(t*1.47+.4),blur=h*(.0054+.002*drift+.012*change);
  // Diffuse penumbra falls away from the lamp. Contact remains close to the screen.
  cast(g,actor.canvas,w*(.003+.008*change),-h*.003,w,h,h*.024,.34);
  cast(g,actor.canvas,0,0,w,h,blur,.94-change*.24,'#151612');
  scenery('front');
  g.drawImage(textures(w,h).paper,0,0);
  out.save();out.globalAlpha=scene.weight;out.drawImage(g.canvas,x,y,bw,bh);out.restore()
}
