// Roads, pavements and yards close to a walker: worn asphalt with patches,
// cracks and manholes, concrete slabs, brick and granite paving, soil and
// grass. All patterns are worked out in the shader, in metres along and
// across the street. From the map the plain surfaces stay as they are.
//
// Each vertex of these surfaces carries `lay` (model.js): the heading of the
// street, the place across it and half its width. Areas have no width.
export const ground={groundReach:{value:0}}

export const groundVertex=shader=>shader
  .replace('void main() {','attribute vec3 lay;\nflat varying vec2 course;\nvarying float across;\nvarying vec3 groundAt;\nvoid main() {')
  .replace('#include <begin_vertex>','#include <begin_vertex>\ncourse=lay.xz;across=lay.y;groundAt=position;')

const tools=`
flat varying vec2 course;
varying float across;
varying vec3 groundAt;
uniform float groundReach;
float square(float x){return x*x;}
float chance(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float cloud(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(chance(i),chance(i+vec2(1.,0.)),f.x),mix(chance(i+vec2(0.,1.)),chance(i+vec2(1.,1.)),f.x),f.y);}
// Distance to the nearest border between random cells: cracks.
float split(vec2 p){
  vec2 i=floor(p),f=p-i;float a=8.,b=8.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 g=vec2(float(x),float(y)),o=g+vec2(chance(i+g),chance(i+g+41.))-f;float d=dot(o,o);
    if(d<a){b=a;a=d;}else if(d<b)b=d;
  }
  return sqrt(b)-sqrt(a);
}
float joint(float x,float n,float w){w=max(w,1e-3);float a=x+.5*w,b=x-.5*w;
  return clamp((floor(a)+min(fract(a)*n,1.)-floor(b)-min(fract(b)*n,1.))/(n*w),0.,1.);}
// Paving stones of size s, every other row shifted; returns tone, joint.
vec2 stones(vec2 p,vec2 s,float gap,float px){
  vec2 t=p/s;t.x+=.5*mod(floor(t.y),2.);
  float seen=1.-smoothstep(.25,.7,px/s.y);
  return vec2((chance(floor(t))-.5)*seen,max(joint(t.x,s.x/gap,px/s.x),joint(t.y,s.y/gap,px/s.y)));
}
vec3 concrete(vec2 p,vec3 c,float px,float close,vec2 slab){
  float fine=1.-smoothstep(.004,.03,px);
  c*=1.+(cloud(p*.31)-.5)*.30+(cloud(p*2.3)-.5)*.14+fine*(chance(floor(p*150.))-.5)*.16;
  vec2 t=p/slab,cell=floor(t);
  c*=1.+(chance(cell)-.5)*.12;
  float seam=max(joint(t.x,slab.x/.014,px/slab.x),joint(t.y,slab.y/.014,px/slab.y));
  c*=1.-.55*seam;
  if(close>0.){
    float broken=smoothstep(.55,.72,cloud(p*.17+9.));
    float line=1.-smoothstep(.0,.012+px*1.4,split(p*.55+vec2(cloud(p*3.),cloud(p*3.+7.))*.16));
    c*=1.-.5*line*broken*close;
    // Moss and dirt settle in the joints.
    c=mix(c,vec3(.10,.12,.055),seam*.5*smoothstep(.45,.75,cloud(p*.6)));
  }
  float stain=smoothstep(.62,.80,cloud(p*.8+31.))*.6+smoothstep(.72,.86,cloud(p*2.9+5.))*.4;
  return c*(1.-.26*stain);
}
vec3 asphalt(vec2 p,vec3 c,float px,float close,float half_){
  float fine=1.-smoothstep(.004,.022,px),mid=1.-smoothstep(.03,.22,px);
  c*=vec3(1.04,1.,.95);
  c*=1.+fine*(chance(floor(p*165.))-.5)*.62+fine*(chance(floor(p*71.))-.5)*.22
    +mid*(cloud(p*11.)-.5)*.16+(cloud(p*vec2(.055,1.1))-.5)*.30+(cloud(p*.19)-.5)*.24;
  if(half_>0.){
    // Two worn tracks and a darker middle in each lane.
    float lanes=max(1.,floor(half_*2./3.4+.35)),u=fract((across+half_)/(2.*half_)*lanes);
    float track=exp(-square((abs(u-.5)-.24)*11.));
    c*=1.+.09*track*(.5+cloud(p*vec2(.09,2.)))-.17*exp(-square((u-.5)*7.))*cloud(p*vec2(.13,1.4));
    // Grit and leaves gather along the edge.
    float rim=half_-abs(across);
    c=mix(c,vec3(.17,.15,.115),smoothstep(.75,.05,rim)*(.35+.5*cloud(p*vec2(1.6,5.))));
  }
  // Patches cut into the road and filled again.
  vec2 plot=vec2(13.,3.3),cell=floor(p/plot),q=p-cell*plot;
  float r=chance(cell+5.);
  if(r>.80){
    vec2 a=vec2(1.+4.*chance(cell+7.),.35),b=a+vec2(1.4+6.*chance(cell+11.),1.1+1.4*chance(cell+13.));
    vec2 d=min(q-a,b-q);float in_=clamp(min(d.x,d.y)/max(px,.01)+.5,0.,1.);
    c=mix(c,c*(r>.92?1.22:.70),in_);
    c*=1.-.5*in_*(1.-smoothstep(.0,.035+px,min(d.x,d.y)));
  }
  if(close>0.){
    float worn=smoothstep(.70,.84,cloud(p*.13+3.));
    float net=split(p*5.2+vec2(cloud(p*7.),cloud(p*7.+9.))*.5),wide=split(p*vec2(.11,.30)+vec2(cloud(p*1.7),cloud(p*1.7+5.))*.16);
    c*=1.-.42*close*worn*(1.-smoothstep(.0,.045+px*4.,net));
    // Long cracks, some sealed with black tar.
    float tar=step(.5,cloud(p*.07+17.));
    c=mix(c,c*mix(.62,.50,tar),close*(1.-smoothstep(mix(.002,.005,tar),mix(.005,.009,tar)+px*.35,wide))*smoothstep(.56,.70,cloud(p*.09+40.)));
    c*=1.-.35*smoothstep(.70,.86,cloud(p*1.3+60.))*close;
  }
  return c;
}
// A cast-iron cover now and then. Returns the colour with the cover on it.
vec3 cover(vec2 p,vec3 c,float px,float close){
  vec2 plot=vec2(27.,9.),cell=floor(p/plot),q=p-(cell+vec2(.2+.6*chance(cell+3.),.3+.4*chance(cell+4.)))*plot;
  float d=length(q);
  if(close<=0.||d>.62||chance(cell+2.)<.45)return c;
  float edge=1.-smoothstep(.0,px+.01,d-.36),ring=(1.-smoothstep(.0,px+.01,abs(d-.345)-.012))+(1.-smoothstep(.0,px+.01,abs(d-.27)-.008));
  vec2 g=abs(fract(q*14.)-.5);
  float stud=smoothstep(.16,.24,min(g.x,g.y))*step(d,.26);
  vec3 iron=vec3(.085,.08,.075)*(1.+.7*stud+.6*cloud(q*9.));
  c*=1.-.35*(1.-smoothstep(.36,.56,d));
  return mix(c,iron*(1.-.6*ring),edge*close);
}
`
// Changes diffuseColor.rgb; goes after color_fragment.
const start=`
  float groundFar=length(vViewPosition),near=groundReach>0.?1.-smoothstep(groundReach*.55,groundReach,groundFar):0.;
  if(near>0.){
    float s_=sin(course.x),c_=cos(course.x);
    vec2 p=vec2(c_*groundAt.x+s_*groundAt.z,c_*groundAt.z-s_*groundAt.x);
    // Near a street, measure across from its centre line.
    vec2 px2=fwidth(p);float px=max(.6*(px2.x+px2.y)*.5,1e-4)+.4*max(px2.x,px2.y),half_=course.y,close=1.-smoothstep(22.,46.,groundFar);
    vec3 c=diffuseColor.rgb;
`
const finish=`
    diffuseColor.rgb=mix(diffuseColor.rgb,c,near);
  }`
export const groundCode={
  road:[tools,start+`
    float pale=dot(c,vec3(.3333));
    if(pale>.32)c=concrete(p,c*vec3(.62,.61,.60),px,close,vec2(4.2,half_>0.?max(1.8,half_):3.));
    else c=asphalt(p,c*.74,px,close,half_);
    if(half_>1.8)c=cover(p,c,px,close);`+finish],
  paving:[tools,start+`
    float fine=1.-smoothstep(.004,.03,px);
    c*=.70*(1.+(cloud(p*.27)-.5)*.22+(cloud(p*1.9)-.5)*.10+fine*(chance(floor(p*210.))-.5)*.14);
    c*=1.-.24*smoothstep(.66,.82,cloud(p*1.1+31.));
    // Chewing gum and drips.
    vec2 g=floor(p*2.6);float dot_=length(fract(p*2.6)-vec2(chance(g),chance(g+3.)));
    c*=1.-.35*close*step(.72,chance(g+8.))*(1.-smoothstep(.035,.05,dot_));`+finish],
  ground:[tools,start+`
    vec3 rise=normalize(cross(dFdx(groundAt),dFdy(groundAt)));
    bool upper=groundAt.y>.33;
    float green=smoothstep(.008,.05,c.g-.52*c.r-.48*c.b);
    if(green>.5){
      // Grass: blades, tufts and bare patches.
      float fine=1.-smoothstep(.004,.03,px),tuft=cloud(p*7.)*.6+cloud(p*19.)*.4;
      vec3 blade=mix(vec3(.040,.054,.021),vec3(.098,.115,.043),tuft);
      blade*=1.+fine*(chance(floor(p*vec2(130.,46.)))-.5)*.9;
      c=mix(blade,vec3(.15,.122,.085),smoothstep(.55,.78,cloud(p*.45+8.)*.7+cloud(p*2.1)*.3)*.85);
    }else if(upper&&half_>0.){
      // Pavement beside a road: a granite kerb, brick paving, a guide strip.
      float side=half_-abs(across),kind=chance(vec2(floor(half_*20.),3.));
      float kerb=half_>4.?2.15:.5,in_=kerb-side;
      if(half_>4.){
        vec2 q=vec2(p.x,side);
        vec2 b=stones(q,vec2(.2,.1),.005,px);
        vec3 brick=kind<.5?mix(vec3(.30,.285,.26),vec3(.36,.19,.135),step(.5,fract(side*.9+.1))):vec3(.31,.30,.28);
        c=brick*(1.+b.x*.42+(cloud(p*.5)-.5)*.34+(cloud(p*6.)-.5)*.12)*(1.-.45*b.y);
        if(half_>8.){
          float guide=smoothstep(px,.0,abs(side-1.05)-.15);
          float rib=joint((side-.9)/.0425,2.2,px/.0425);
          c=mix(c,vec3(.52,.34,.075)*(.72+.4*rib)*(1.+(cloud(p*1.7)-.5)*.5),guide);
        }
        // Weeds and dirt at the outer edge.
        c=mix(c,vec3(.115,.115,.065),smoothstep(.28,.0,side)*.6*cloud(p*3.));
        float stone=smoothstep(px,.0,in_-.15);
        vec3 granite=vec3(.36,.35,.33)*(1.+(chance(vec2(floor(p.x/.95),1.))-.5)*.16+(cloud(p*24.)-.5)*.22);
        granite*=1.-.6*joint(p.x/.95,120.,px/.95);
        c=mix(c,granite,stone);
        // The gutter in the shade of the kerb.
        c*=1.-.55*smoothstep(.10,.0,in_);
      }else c=concrete(p,c*.60,px,close,vec2(3.,2.));
    }else if(upper){
      // Granite slabs of the avenue and other built terraces.
      vec2 b=stones(p,vec2(.6,.3),.006,px);
      float fine=1.-smoothstep(.003,.02,px);
      c*=.60*(1.+b.x*.24+(cloud(p*.42)-.5)*.26+(cloud(p*3.7)-.5)*.10+fine*(chance(floor(p*230.))-.5)*.30);
      c*=1.-.42*b.y;
      c*=1.-.24*smoothstep(.63,.80,cloud(p*.9+31.))-.12*smoothstep(.70,.80,cloud(p*4.1));
    }else c=concrete(p,mix(c,vec3(.36,.345,.31),.55)*.86,px,close,vec2(4.,4.));
    if(abs(rise.y)<.5){
      // Upright kerb and planter faces: granite blocks, dirty at the foot.
      vec2 q=vec2(dot(groundAt.xz,normalize(vec2(-rise.z,rise.x))),groundAt.y);
      c=vec3(.34,.33,.31)*(1.+(cloud(q*21.)-.5)*.3+(cloud(q*vec2(2.,.6))-.5)*.3)*(1.-.6*joint(q.x/.95,120.,px/.95));
      c*=.62+.38*smoothstep(.62,.80,groundAt.y);
    }`+finish],
}
