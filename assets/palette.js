// OKLCH. Keep perceived lightness and hue, taper chroma with angular distance.
// Only authored colours go through this function. Never grade photographs, text or measurements.
const linear = x => (x/=255) <= .04045 ? x/12.92 : ((x+.055)/1.055)**2.4;
const srgb = x => Math.round(255*Math.max(0,Math.min(1,x<=.0031308 ? 12.92*x : 1.055*x**(1/2.4)-.055)));
export function polar(rgb){
  const [r,g,b]=rgb.map(linear);
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
  const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
  const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  const a=1.9779984951*l-2.428592205*m+.4505937099*s;
  const y=.0259040371*l+.7827717662*m-.808675766*s;
  return [.2104542553*l+.793617785*m-.0040720468*s,Math.hypot(a,y),(Math.atan2(y,a)*180/Math.PI+360)%360];
}
export function rgb(L,C,h){
  const a=C*Math.cos(h*Math.PI/180), b=C*Math.sin(h*Math.PI/180);
  const l=(L+.3963377774*a+.2158037573*b)**3;
  const m=(L-.1055613458*a-.0638541728*b)**3;
  const s=(L-.0894841775*a-1.291485548*b)**3;
  return [4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s].map(srgb);
}
export const anchors=[[255,174,117],[165,228,214]].map(c=>polar(c)[2]);
const distance=(a,b)=>Math.abs(((a-b+540)%360)-180);
export function retain(h,floor=.76){
  const d=Math.min(...anchors.map(a=>distance(a,h)));
  const opposite=Math.min(...anchors.map(a=>distance((a+180)%360,h)));
  return floor+(1-floor)*Math.max(Math.exp(-(d**2)/1800),.75*Math.exp(-(opposite**2)/1250));
}
export function grade(col,floor=.76,strength=1){
  const [L,C,h]=polar(col);
  return C<.025 ? col : rgb(L,C*(1-strength*(1-retain(h,floor))),h);
}
export const category=c=>grade(c,.84);
