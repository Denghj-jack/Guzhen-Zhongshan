// The street-level picture. The town is drawn into a high dynamic range
// target and finished like camera footage: contact shade in corners, haze
// that catches the sun, wet and polished ground that mirrors the street,
// glow around bright things, a film tone curve and a warm-cool grade.
// Used while walking, driving and in the fixed street views; the map view
// draws straight to the screen as before.
import * as T from 'three'
import {lampCode,lampLook} from './lamps.js'

const quad=`varying vec2 uv0;void main(){uv0=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`
// Shared: world position from the depth buffer.
const space=`
uniform highp sampler2D depth;
uniform mat4 unproject,viewProject;
uniform vec3 eye;
uniform vec2 texel;
varying vec2 uv0;
vec3 worldAt(vec2 uv,float d){vec4 p=unproject*vec4(vec3(uv,d)*2.-1.,1.);return p.xyz/p.w;}
float dither(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`

// Contact shade (red) and the share of the view ray that is in sunlight
// (green), at half size.
const shadeCode=`${space}
uniform highp sampler2D sunMap;
uniform mat4 sunMatrix;
uniform float focal,time,shafts;
#include <packing>
float lit(vec3 p){
  vec4 s=sunMatrix*vec4(p,1.);s.xyz/=s.w;
  if(s.x<0.||s.x>1.||s.y<0.||s.y>1.||s.z>1.)return 1.;
  return step(s.z,unpackRGBAToDepth(texture2D(sunMap,s.xy))+.0004);
}
void main(){
  float d=texture2D(depth,uv0).r;
  vec3 P=worldAt(uv0,min(d,.99999)),ray=P-eye;
  float dist=length(ray),noise=dither(gl_FragCoord.xy);
  float ao=1.;
  if(d<1.&&dist<160.){
    // Take the flatter neighbour on each side for a clean normal at edges.
    vec2 e=texel;
    float dl=texture2D(depth,uv0-vec2(e.x,0.)).r,dr=texture2D(depth,uv0+vec2(e.x,0.)).r;
    float db=texture2D(depth,uv0-vec2(0.,e.y)).r,dt=texture2D(depth,uv0+vec2(0.,e.y)).r;
    vec3 dx=abs(dl-d)<abs(dr-d)?P-worldAt(uv0-vec2(e.x,0.),dl):worldAt(uv0+vec2(e.x,0.),dr)-P;
    vec3 dy=abs(db-d)<abs(dt-d)?P-worldAt(uv0-vec2(0.,e.y),db):worldAt(uv0+vec2(0.,e.y),dt)-P;
    vec3 N=normalize(cross(dx,dy));
    float R=.32+dist*.02,span=min(focal*R/dist,.16),sum=0.;
    for(int i=0;i<12;i++){
      float a=(float(i)+noise)/12.,t=(float(i)*2.399963+noise*6.2831853);
      vec2 uv=uv0+vec2(cos(t)*texel.x/texel.y,sin(t))*span*a;
      vec3 v=worldAt(uv,texture2D(depth,uv).r)-P;
      float vv=dot(v,v),vn=dot(v,N)-.012*dist*.08-.004;
      sum+=max(0.,vn)/(vv+.01*R)*max(0.,1.-vv/(R*R*1.6));
    }
    ao=clamp(1.-sum*R*.62/12.*2.2,0.,1.);
    ao=mix(ao,1.,smoothstep(90.,160.,dist));
  }
  float open=1.;
  if(shafts>.5){
    float far=min(dist,130.),got=0.;
    for(int i=0;i<14;i++){
      float s=(float(i)+noise)/14.;
      got+=lit(eye+ray/dist*far*s*s)*s;
    }
    open=got/6.5;
  }
  gl_FragColor=vec4(ao,clamp(open,0.,1.),0.,1.);
}`
const softenCode=`${space}
uniform sampler2D source;uniform vec2 step1;
void main(){
  float here=texture2D(depth,uv0).r,sum=0.;vec2 c=vec2(0.);
  float z=1./(1.0001-here);
  for(int i=-3;i<=3;i++){
    vec2 uv=uv0+step1*float(i);
    float q=1./(1.0001-texture2D(depth,uv).r);
    float w=exp(-float(i*i)*.16)*max(.002,1.-abs(q-z)/z*14.);
    c+=texture2D(source,uv).rg*w;sum+=w;
  }
  gl_FragColor=vec4(c/sum,0.,1.);
}`

// Colour with contact shade, lamp light, reflections on the ground and haze.
const airCode=`${space}
uniform sampler2D colour,shade;
uniform vec3 nightLight;
${lampCode}
uniform vec3 hazeColour,sunColour,sunDirection,horizon,zenith,shadeTint;
uniform float hazeAmount,hazeHeight,wet,time,rain,gloss;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
vec3 skyAt(vec3 r){
  vec3 c=mix(horizon,zenith,smoothstep(-.07,.62,r.y));
  return c+sunColour*(.05*pow(max(0.,dot(r,sunDirection)),24.)+.5*pow(max(0.,dot(r,sunDirection)),400.));
}
// Walk along the mirrored ray in screen space until something is behind it.
vec4 mirror(vec3 P,vec3 R,float start,float blur){
  float t=.12+start*.02,last=0.;
  float jitter=dither(gl_FragCoord.xy);
  t*=1.+jitter*.18;
  for(int i=0;i<STEPS;i++){
    vec3 q=P+R*t;
    vec4 s=viewProject*vec4(q,1.);
    if(s.w<=0.)break;
    vec2 uv=s.xy/s.w*.5+.5;
    if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)break;
    float d=texture2D(depth,uv).r;
    if(d<1.){
      vec3 hit=worldAt(uv,d);
      float behind=distance(q,eye)-distance(hit,eye);
      if(behind>0.&&behind<.5+t*.35){
        float a=last,b=t;
        for(int k=0;k<5;k++){
          float m=(a+b)*.5;vec4 u=viewProject*vec4(P+R*m,1.);vec2 w=u.xy/u.w*.5+.5;
          if(distance(P+R*m,eye)>distance(worldAt(w,texture2D(depth,w).r),eye))b=m;else a=m;
        }
        vec4 u=viewProject*vec4(P+R*b,1.);uv=u.xy/u.w*.5+.5;
        vec2 edge=smoothstep(vec2(0.),vec2(.08),uv)*smoothstep(vec2(0.),vec2(.05),1.-uv);
        return vec4(min(textureLod(colour,uv,blur*smoothstep(0.,6.,b)).rgb,vec3(6.)),edge.x*edge.y);
      }
    }
    last=t;t=t*1.19+.09;
    if(t>140.)break;
  }
  return vec4(0.);
}
// Lamp light on whatever does not light itself (lamps.js). What the moonlight
// shows of a surface tells its colour.
vec3 lampLight(vec3 c,vec3 P,vec3 ray){
  // The surface's direction, from the neighbours on its own side of an edge.
  float d=texture2D(depth,uv0).r;vec2 e=texel;
  float l=texture2D(depth,uv0-vec2(e.x,0.)).r,r=texture2D(depth,uv0+vec2(e.x,0.)).r;
  float b=texture2D(depth,uv0-vec2(0.,e.y)).r,t=texture2D(depth,uv0+vec2(0.,e.y)).r;
  vec3 dx=abs(l-d)<abs(r-d)?P-worldAt(uv0-vec2(e.x,0.),l):worldAt(uv0+vec2(e.x,0.),r)-P;
  vec3 dy=abs(b-d)<abs(t-d)?P-worldAt(uv0-vec2(0.,e.y),b):worldAt(uv0+vec2(0.,e.y),t)-P;
  vec3 N=normalize(cross(dx,dy));
  if(dot(N,ray)>0.)N=-N;
  // Whatever is brighter than the night allows shines by itself.
  vec3 own=c/max(nightLight,vec3(.003));
  float bright=max(max(own.r,own.g),own.b);
  return own*smoothstep(7.,2.5,bright)/max(1.,bright*1.55)*lampsAt(P,N);
}
void main(){
  vec4 base=texture2D(colour,uv0);
  float d=texture2D(depth,uv0).r;
  // A single broken pixel must not spread through the glow.
  vec3 c=base.r+base.g+base.b<1e4?max(base.rgb,vec3(0.)):vec3(0.),P=worldAt(uv0,min(d,.999999)),ray=P-eye;
  float dist=length(ray);ray/=dist;
  vec2 s=texture2D(shade,uv0).rg;
  if(d<1.){
    if((lampCount>0||beamFrom.w>0.)&&dist<140.&&base.a<1.9)c+=lampLight(c,P,ray)*clamp(2.-base.a,0.,1.);
    c*=mix(shadeTint,vec3(1.),s.r);
    #if STEPS>0
    // Roads and pavements lie between 0.5 and 1 m above the model's zero.
    if(P.y>.5&&P.y<1.02&&ray.y<-.004&&dist<120.&&wet+gloss>.01){
      vec3 dx=dFdx(P),dy=dFdy(P);
      float flatness=abs(normalize(cross(dx,dy)).y);
      if(flatness>.9||dist>45.){
        float near=1.-smoothstep(55.,120.,dist);
        // Water gathers in shallow dips; between them the road is only damp.
        float dip=noise(P.xz*.21)*.55+noise(P.xz*.7+7.)*.3+noise(P.xz*2.9)*.15;
        float pool=smoothstep(.50,.60,dip)*wet;
        float damp=wet*.34+gloss;
        vec2 ripple=(vec2(noise(P.xz*3.1+time*1.3),noise(P.xz*3.1-time*1.1+40.))-.5)*.02*pool;
        if(rain>.01&&dist<30.)for(int k=0;k<2;k++){
          // Rings from raindrops.
          vec2 g=P.xz*(2.2+float(k)*1.3)+float(k)*17.,id=floor(g),f=fract(g)-.5;
          float h=hash(id+3.),age=fract(time*1.4+h),r=length(f-(vec2(hash(id),hash(id+9.))-.5)*.5);
          ripple+=normalize(f+1e-4)*sin((r-age*.45)*46.)*exp(-abs(r-age*.45)*26.)*(1.-age)*.09*rain*(.25+pool);
        }
        // Damp paving blurs what it mirrors; standing water does not.
        vec2 rough=(vec2(noise(P.xz*37.),noise(P.xz*37.+50.))-.5)*mix(.045,.002,pool);
        vec3 N=normalize(vec3(ripple.x+rough.x*.35,1.,ripple.y+rough.y));
        vec3 R=reflect(ray,N);R.y=abs(R.y)+.002;
        float fresnel=.03+.97*pow(1.-clamp(-ray.y,0.,1.),5.);
        vec4 m=mirror(P+vec3(0.,.02,0.),R,dist,3.6*(1.-pool));
        vec3 seen=mix(skyAt(R)*mix(.55,1.,smoothstep(.0,.35,R.y)),m.rgb,m.a);
        float k=near*clamp(mix(damp*fresnel*1.5,.06+fresnel*1.1,pool),0.,.92);
        c=mix(c*mix(1.,.55,pool),seen,k);
      }
    }
    #endif
  }
  // Haze thins out with height and brightens towards the sun.
  float len=d<1.?dist:2600.,k=1./hazeHeight,dy=ray.y*len;
  float through=exp(-max(0.,eye.y)*k)*(abs(dy*k)>1e-3?(1.-exp(-dy*k))/(dy*k):1.);
  float fog=1.-exp(-hazeAmount*len*through);
  if(d>=1.)fog*=.55;
  float toSun=dot(ray,sunDirection);
  float glow=.14*pow(max(0.,toSun*.5+.5),4.)+.42*pow(max(0.,toSun),12.);
  vec3 air=hazeColour+sunColour*glow*s.g;
  c=mix(c,air,clamp(fog,0.,1.));
  // Sunlit dust close to the eye makes the shafts between trees visible.
  c+=sunColour*(.006+.11*pow(max(0.,toSun),6.))*s.g*(1.-exp(-min(len,130.)*.012))*hazeAmount*140.;
  gl_FragColor=vec4(c,1.);
}`

// Glow: a chain of halved pictures, then blurred back up.
const downCode=`uniform sampler2D source;uniform vec2 texel;uniform float first;varying vec2 uv0;
vec3 s(vec2 o){vec3 c=texture2D(source,uv0+o*texel).rgb;
  // Only what is brighter than a sunlit wall glows, and very bright lamps less than in proportion.
  if(first>.5){float l=max(max(c.r,c.g),c.b);c=min(c,vec3(24.))/(1.+l*.10)*(.06+.94*smoothstep(.75,1.9,l));}
  return c;}
void main(){
  vec3 c=s(vec2(0.))*.125;
  c+=(s(vec2(-2.,2.))+s(vec2(2.,2.))+s(vec2(-2.,-2.))+s(vec2(2.,-2.)))*.03125;
  c+=(s(vec2(0.,2.))+s(vec2(-2.,0.))+s(vec2(2.,0.))+s(vec2(0.,-2.)))*.0625;
  c+=(s(vec2(-1.,1.))+s(vec2(1.,1.))+s(vec2(-1.,-1.))+s(vec2(1.,-1.)))*.125;
  gl_FragColor=vec4(c,1.);
}`
const upCode=`uniform sampler2D source;uniform vec2 texel;varying vec2 uv0;
void main(){
  vec4 d=texel.xyxy*vec4(1.,1.,-1.,0.);
  vec3 c=texture2D(source,uv0-d.xy).rgb+texture2D(source,uv0-d.wy).rgb*2.+texture2D(source,uv0-d.zy).rgb
    +texture2D(source,uv0+d.zw).rgb*2.+texture2D(source,uv0).rgb*4.+texture2D(source,uv0+d.xw).rgb*2.
    +texture2D(source,uv0+d.zy).rgb+texture2D(source,uv0+d.wy).rgb*2.+texture2D(source,uv0+d.xy).rgb;
  gl_FragColor=vec4(c/16.,1.);
}`

// The eye gets used to the light: opens up in a shaded lane, closes down
// against a bright sky. One texel holds the current factor on the exposure.
const meterCode=`uniform sampler2D source,past;uniform float usual,pace;varying vec2 uv0;
void main(){
  float sum=0.,n=0.;
  for(int y=0;y<9;y++)for(int x=0;x<16;x++){
    vec2 uv=(vec2(float(x),float(y))+.5)/vec2(16.,9.),q=uv-vec2(.5,.45);
    float w=1.-1.5*dot(q,q);
    sum+=w*log(clamp(dot(texture2D(source,uv).rgb,vec3(.2126,.7152,.0722)),.0004,4.));n+=w;
  }
  float mean=exp(sum/n),want=clamp(pow(usual/mean,.55),.8,2.1),was=texture2D(past,vec2(.5)).r;
  gl_FragColor=vec4(mix(was,want,pace),mean,0.,1.);
}`

const finishCode=`uniform sampler2D colour,glow,meter;uniform float exposure,bloom,time,grain,night,aspect;uniform vec2 texel;varying vec2 uv0;
float dither(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
// ACES filmic curve (Narkowicz fit), applied on a slightly desaturated copy
// so that bright lamps burn out to white rather than to pure hues.
vec3 film(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec2 q=uv0-.5;float r2=dot(q*vec2(aspect,1.),q*vec2(aspect,1.));
  // A trace of lens fringing at the edges of the frame.
  vec2 o=q*r2*.002;
  vec3 c=vec3(texture2D(colour,uv0+o).r,texture2D(colour,uv0).g,texture2D(colour,uv0-o).b);
  // Light sharpening after the averaging above.
  vec3 near=(texture2D(colour,uv0+vec2(texel.x,0.)).rgb+texture2D(colour,uv0-vec2(texel.x,0.)).rgb
    +texture2D(colour,uv0+vec2(0.,texel.y)).rgb+texture2D(colour,uv0-vec2(0.,texel.y)).rgb)*.25;
  c=max(vec3(0.),c+clamp((c-near)*.35,-.06,.06));
  c+=texture2D(glow,uv0).rgb*bloom;
  c*=exposure*texture2D(meter,vec2(.5)).r*(1.-.55*smoothstep(.12,1.05,r2));
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(c,vec3(l),clamp(l*.05,0.,.35));
  c=film(c*.82);
  // Grade: teal in the shadows, amber in the lights, a little more colour.
  l=dot(c,vec3(.2126,.7152,.0722));
  c+=mix(vec3(-.0025,.0,.0055),vec3(.018,.003,-.010),smoothstep(.05,.75,l))*(1.-.4*night);
  c=mix(vec3(l),c,1.12);
  c=mix(c,c*c*(3.-2.*c),.18);
  c=pow(clamp(c,0.,1.),vec3(1./2.2));
  float n=dither(gl_FragCoord.xy+floor(time*24.)*7.13)+dither(gl_FragCoord.yx*1.37+floor(time*24.)*3.71)-1.;
  c+=n*grain*(1.-.6*l);
  gl_FragColor=vec4(c,1.);
}`

// Cost of the picture at each quality level (quality.js).
const LEVELS={
  high:{samples:4,steps:44,shade:true,shafts:true},
  mid:{samples:2,steps:26,shade:true,shafts:true},
  low:{samples:0,steps:0,shade:false,shafts:false},
}

export function film(r,sun){
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const tri=new T.Mesh(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3)))
  tri.frustumCulled=false
  const pass=(fragmentShader,uniforms,extra={})=>new T.ShaderMaterial({vertexShader:quad,fragmentShader,
    uniforms:Object.fromEntries(Object.entries(uniforms).map(([k,v])=>[k,{value:v}])),depthTest:false,depthWrite:false,toneMapped:false,...extra})
  const M=()=>new T.Matrix4(),V=()=>new T.Vector3(),W=()=>new T.Vector2()
  const world=()=>({depth:null,unproject:M(),viewProject:M(),eye:V(),texel:W()})
  let level='',size=[0,0],hdr,half=[],air,chain=[],small,eyes=[],seen=-1,white,shadePass,softPass,airPass
  const down=pass(downCode,{source:null,texel:W(),first:0}),up=pass(upCode,{source:null,texel:W()},{blending:T.AdditiveBlending,transparent:true})
  const meter=pass(meterCode,{source:null,past:null,usual:.2,pace:1})
  const end=pass(finishCode,{colour:null,glow:null,meter:null,exposure:1,bloom:.05,time:0,grain:.018,night:0,aspect:1,texel:W()})
  const target=(w,h,o={})=>new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false,...o})
  function free(){for(const t of [hdr,air,small,...eyes,...half,...chain])t?.dispose();hdr?.depthTexture?.dispose();half=[];chain=[]}
  function build(q,w,h){
    free()
    const L=LEVELS[q]
    // Smaller copies of the picture serve the blurred reflections.
    hdr=target(w,h,{depthBuffer:true,samples:L.samples,...(L.steps?{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}:{})})
    hdr.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType)
    air=target(w,h)
    if(L.shade)for(let i=0;i<2;i++)half.push(target(w>>1,h>>1,{type:T.UnsignedByteType}))
    for(let i=1;i<=6&&(h>>i)>8;i++)chain.push(target(w>>i,h>>i))
    small=target(32,18);eyes=[target(1,1),target(1,1)];seen=-1
    if(q!==level){
      shadePass?.dispose();softPass?.dispose();airPass?.dispose()
      shadePass=pass(shadeCode,{...world(),sunMap:null,sunMatrix:M(),focal:1,time:0,shafts:0})
      softPass=pass(softenCode,{...world(),source:null,step1:W()})
      airPass=pass(airCode,{...world(),colour:null,shade:null,hazeColour:V(),sunColour:V(),sunDirection:V(),horizon:V(),zenith:V(),shadeTint:V(),
        hazeAmount:0,hazeHeight:60,wet:0,time:0,rain:0,gloss:0,nightLight:V()},{defines:{STEPS:L.steps}})
      Object.assign(airPass.uniforms,lampLook)
    }
    level=q;size=[w,h]
  }
  if(!white){white=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);white.needsUpdate=true}
  const run=(material,to)=>{tri.material=material;r.setRenderTarget(to);r.render(tri,camera)}
  const buffer=new T.Vector2()
  let clock=0
  return {
    // Draw one frame. `look` describes the air and light (see viewer.js).
    render(scene,cam,quality,look,t){
      r.getDrawingBufferSize(buffer)
      const [w,h]=[buffer.x,buffer.y],L=LEVELS[quality]
      if(quality!==level||w!==size[0]||h!==size[1])build(quality,w,h)
      r.setRenderTarget(hdr);r.render(scene,cam)
      const view=cam.matrixWorldInverse,eye=cam.position
      for(const m of [shadePass,softPass,airPass]){
        const u=m.uniforms
        u.depth.value=hdr.depthTexture;u.eye.value.copy(eye);u.texel.value.set(1/w,1/h)
        u.viewProject.value.multiplyMatrices(cam.projectionMatrix,view)
        u.unproject.value.copy(u.viewProject.value).invert()
      }
      let shade=white
      if(L.shade){
        const u=shadePass.uniforms
        u.texel.value.set(1/half[0].width,1/half[0].height)
        u.focal.value=.5*cam.projectionMatrix.elements[5];u.time.value=t
        const map=sun.shadow.map
        u.shafts.value=L.shafts&&map&&sun.castShadow&&look.shafts?1:0
        u.sunMap.value=map?.texture||null;u.sunMatrix.value.copy(sun.shadow.matrix)
        run(shadePass,half[0])
        const s=softPass.uniforms
        for(const [a,b,x,y] of [[0,1,1/half[0].width,0],[1,0,0,1/half[0].height]]){
          s.source.value=half[a].texture;s.step1.value.set(x,y);run(softPass,half[b])
        }
        shade=half[0].texture
      }
      const u=airPass.uniforms
      u.colour.value=hdr.texture;u.shade.value=shade;u.time.value=t
      for(const k of ['hazeColour','sunColour','horizon','zenith','shadeTint'])u[k].value.setFromColor(look[k])
      u.sunDirection.value.copy(sun.position).sub(sun.target.position).normalize()
      for(const k of ['hazeAmount','hazeHeight','wet','rain','gloss'])u[k].value=look[k]
      u.nightLight.value.setFromColor(look.nightLight)
      run(airPass,air)
      let from=air
      for(const [i,to] of chain.entries()){
        down.uniforms.source.value=from.texture;down.uniforms.texel.value.set(1/from.width,1/from.height);down.uniforms.first.value=i?0:1
        run(down,to);from=to
      }
      const clear=r.autoClear;r.autoClear=false
      for(let i=chain.length-1;i>0;i--){
        up.uniforms.source.value=chain[i].texture;up.uniforms.texel.value.set(1/chain[i].width,1/chain[i].height)
        run(up,chain[i-1])
      }
      r.autoClear=clear
      // Look once around the frame for its brightness. The first frame, and
      // the first after a change of light, start fully adapted.
      const d=down.uniforms,m=meter.uniforms
      d.source.value=air.texture;d.texel.value.set(1/128,1/72);d.first.value=0;run(down,small)
      m.source.value=small.texture;m.past.value=eyes[0].texture;m.usual.value=look.usual
      const dt=t-clock;clock=t
      m.pace.value=seen!==look.usual||dt<0||dt>1?1:1-Math.exp(-dt*1.4);seen=look.usual
      run(meter,eyes[1]);eyes.reverse()
      const e=end.uniforms
      e.meter.value=eyes[0].texture
      e.colour.value=air.texture;e.glow.value=chain[0].texture;e.exposure.value=look.exposure;e.bloom.value=look.bloom/chain.length
      e.time.value=t;e.night.value=look.night;e.aspect.value=w/h;e.texel.value.set(1/w,1/h)
      run(end,null)
    },
    // Release the targets when the visitor goes back to the map.
    rest(){if(size[0]){free();hdr=air=null;size=[0,0]}},
  }
}
