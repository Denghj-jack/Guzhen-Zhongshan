// Street lamps near the eye and the headlamps of the driven car. People and
// cars work out their light in their own materials; for everything else the
// street picture adds it afterwards (film.js). A material that lights itself
// writes 2 to the picture's alpha channel.
import * as T from 'three'
export const LAMPS=14
export const lampLook={
  lamps:{value:Array.from({length:LAMPS},()=>new T.Vector4())},lampCount:{value:0},lampColour:{value:new T.Color(1,.72,.45)},
  beamFrom:{value:new T.Vector4()},beamTo:{value:new T.Vector3(0,0,1)},
}
// `list` holds lamps as [x, y, z, strength], `beam` the headlamps as
// [x, y, z, strength, direction x, y, z] or null.
export function setLamps(list,beam){
  lampLook.lampCount.value=Math.min(LAMPS,list.length)
  for(let i=0;i<lampLook.lampCount.value;i++)lampLook.lamps.value[i].fromArray(list[i])
  lampLook.beamFrom.value.fromArray(beam||[0,0,0,0])
  if(beam)lampLook.beamTo.value.fromArray(beam,4).normalize()
}
// Light arriving at P on a surface facing N, for a white surface.
export const lampCode=`
uniform vec4 lamps[${LAMPS}],beamFrom;
uniform vec3 lampColour,beamTo;
uniform int lampCount;
vec3 lampsAt(vec3 P,vec3 N){
  vec3 sum=vec3(0.);
  for(int i=0;i<${LAMPS};i++){
    if(i>=lampCount)break;
    vec3 L=lamps[i].xyz-P;float d2=dot(L,L);
    if(d2>1400.)continue;
    L*=inversesqrt(d2);
    sum+=lampColour*lamps[i].w*smoothstep(-.02,.42,L.y)*(.20+.80*max(0.,dot(N,L)))/(1.+d2*.040)*smoothstep(1400.,500.,d2);
  }
  if(beamFrom.w>0.){
    vec3 L=P-beamFrom.xyz;float far=length(L);L/=far;
    float spot=smoothstep(.36,.05,abs(dot(L,vec3(beamTo.z,0.,-beamTo.x))))*step(0.,dot(L,beamTo))*mix(.10,1.,smoothstep(.035,-.015,L.y));
    sum+=vec3(1.,.95,.86)*beamFrom.w*spot*(.15+.85*max(0.,-dot(N,L)))/(1.+far*far*.0035);
  }
  return sum;
}
`
