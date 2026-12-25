// Building fronts seen from the street. From the map, walls carry a small
// picture with 16 × 16 windows (build.js). Close to a walker that picture
// would blur, so the shader builds each window bay itself: recessed frames,
// glass with rooms and curtains behind it, security cages, air conditioners,
// awnings, drain pipes, wall tiles and rain streaks. The bays and lit rooms
// are the same as in the picture, which takes over again further away.
//
// Everything is worked out in the plane of the wall, in metres: x to the
// right, y up from the floor of the storey, z out of the wall. `lean` is how
// far the view ray moves sideways for each metre it travels into the wall.
import {surroundings,gleam} from './cars.js'
// How far the built-up fronts reach, in metres. 0 on the map.
export const fronts={frontReach:{value:0},...gleam}

export const frontVertex=['varying vec3 fromEye;\n','\nfromEye=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;']

// `glass` is true for curtain walls, false for walls with windows.
export const frontCode=glass=>`
varying vec3 fromEye;
uniform float frontReach;
${surroundings}
float roll(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float blot(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(roll(i),roll(i+vec2(1.,0.)),f.x),mix(roll(i+vec2(0.,1.)),roll(i+vec2(1.,1.)),f.x),f.y);}
// Share of a pixel of width w that lies between a and b.
float band(float x,float a,float b,float w){return clamp((x-a)/w+.5,0.,1.)*clamp((b-x)/w+.5,0.,1.);}
float inside(vec2 p,vec4 b,vec2 w){return band(p.x,b.x,b.z,w.x)*band(p.y,b.y,b.w,w.y);}
// Evenly spaced lines, one per unit, each 1/n wide, averaged over the pixel.
float ruled(float x,float n,float w){w=max(w,1e-3);float a=x+.5*w,b=x-.5*w;
  return clamp((floor(a)+min(fract(a)*n,1.)-floor(b)-min(fract(b)*n,1.))/(n*w),0.,1.);}
// First point of a box on the wall that the ray to wall point p meets, as a
// height above the wall, or -1. face: 0 front, 1 side, 2 top or underside.
float box(vec2 p,vec2 lean,vec4 b,float high,out float face){
  vec2 k=vec2(abs(lean.x)<1e-4?1e-4:lean.x,abs(lean.y)<1e-4?1e-4:lean.y);
  vec2 a=(p-b.xy)/k,c=(p-b.zw)/k,hi=max(a,c),lo=min(a,c);
  float z=min(high,min(hi.x,hi.y));
  face=z==high?0.:z==hi.x?1.:2.;
  return z>=max(0.,max(lo.x,lo.y))?z:-1.;
}
struct Front{vec3 albedo;float sun,sky;vec3 glow;float clear;};

// The room behind a pane. p is the point on the glass, day the light from outside.
vec3 room(vec2 p,vec2 lean,vec2 size,float id,float lamp,vec3 warm,vec3 day){
  float deep=${glass?'7.5':'3.4+2.*roll(vec2(id,5.))'},top=size.y-.38;
  float side=lean.x>0.?(size.x-p.x)/lean.x:lean.x<0.?-p.x/lean.x:1e3;
  float level=lean.y>0.?(top-p.y)/lean.y:lean.y<0.?-p.y/lean.y:1e3;
  ${glass?'side=1e3;':''}
  float z=min(deep,min(side,level));
  vec2 at=p+lean*z;
  vec3 paint=mix(vec3(.80,.76,.68),vec3(.60,.68,.70),roll(vec2(id,7.)));
  vec3 c=paint*.9;
  if(z==deep){
    // A door, a cupboard or shelves against the back wall.
    float u=at.x-size.x*(.18+.3*roll(vec2(id,9.)));
    if(u>0.&&u<.95&&at.y<2.1)c=mix(vec3(.30,.19,.11),vec3(.55,.52,.47),roll(vec2(id,11.)));
    else if(at.y<1.05)c*=.62;
    else if(fract(at.x*.6+id)<.32&&at.y>1.5&&at.y<2.1)c=mix(vec3(.2,.32,.4),vec3(.62,.35,.2),roll(vec2(id,13.)));
  }else if(z==side)c=paint*.8;
  else if(lean.y>0.){
    c=vec3(.84);
    ${glass?'vec2 q=vec2(fract(at.x/1.25),fract(z/1.25));if(q.x>.12&&q.x<.88&&q.y>.3&&q.y<.7)c=vec3(1.)+lamp*5.;':'if(abs(at.x-size.x*.5)<.3&&abs(z-deep*.5)<.3)c=vec3(1.)+lamp*8.;'}
  }else c=mix(vec3(.40,.33,.26),vec3(.52,.51,.48),roll(vec2(id,15.)));
  vec3 reach=vec3(at.x-size.x*.5,at.y-top,z-deep*.5);
  return c*(day*(.05+.5*exp(-z*.42))+lamp*warm*(.22+.95/(1.+dot(reach,reach)*.32)));
}
// Glass seen from outside: the room, then sky and street mirrored on it.
vec3 pane(vec3 behind,vec3 ray,vec3 N,vec3 T,vec2 p,float id,vec3 at,float strength,vec3 tint){
  // No two panes hang quite true, so the reflection breaks from one to the next.
  vec3 n=normalize(N+T*(roll(vec2(id,21.))-.5)*.05+vec3(0.,(roll(vec2(id,23.))-.5)*.04+.006*sin(p.x*5.+p.y*3.),0.));
  float f=pow(1.-clamp(-dot(ray,n),0.,1.),5.);
  return mix(behind,surroundings(reflect(ray,n),at)*tint,clamp(strength+(1.-strength)*f,0.,1.));
}

Front front(vec2 bay,vec2 size,vec2 w,vec2 lean,vec2 toSun,vec3 ray,vec3 N,vec3 T,vec3 at,vec3 paint,float style,float lamps,vec3 day){
  Front o=Front(vec3(1.),1.,1.,vec3(0.),0.);
  vec2 cell=floor(bay),p=fract(bay)*size;
  vec2 lot=mod(cell,16.);
  // Same rooms lit as in the distant picture.
  float q=fract(sin(lot.x*19.512+(15.-lot.y)*32.19+89.22)*49265.123);
  float id=lot.x*17.+lot.y*31.+style*7.;
  float a=roll(vec2(style,1.)),b=roll(vec2(style,2.)),c=roll(vec2(style,3.)),e=roll(vec2(style,4.));
  vec3 warm=q>.91?vec3(.72,.86,.95):q>.73?vec3(1.,.80,.55):vec3(1.,.62,.32);
  float grime=blot(at.xz*.35+at.y*.21)*.5+blot(vec2(dot(at,T)*1.7,at.y*.6))*.5;
${glass?`
  // Curtain wall: storey-high glass between fins, a solid band at each floor.
  float half_=size.x*.5,face,lamp=q>.5?lamps:0.;
  float u=mod(p.x,half_);
  float fin=box(vec2(u,p.y),lean,vec4(-.035,-9.,.035,9.),.13,face);
  if(fin<0.)fin=box(vec2(u-half_,p.y),lean,vec4(-.035,-9.,.035,9.),.13,face);
  vec3 metal=mix(vec3(.42,.47,.50),vec3(.70,.72,.73),b);
  if(fin>=0.){
    o.albedo=metal*(face<.5?1.:.72);o.sun=face<.5?1.:.6;
    return o;
  }
  float sash=1.-(1.-band(p.y,.74,.80,w.y))*(1.-band(p.y,size.y-.34,size.y-.28,w.y))*(1.-band(p.y,.985,1.02,w.y)*step(.4,a));
  bool solid=p.y<.77||p.y>size.y-.31;
  id+=floor(p.x/half_)*3.;
  vec3 behind;
  if(solid)behind=paint*vec3(.10,.12,.14)*(.6+day);
  else{
    behind=room(p,lean,size,id,lamp,mix(warm,vec3(1.),.6),day);
    // Roller blinds let down to different heights.
    float down=roll(vec2(id,31.));down=down>.55?(down-.55)*2.6:0.;
    float cloth=step(size.y-.31-down*(size.y-1.1),p.y+lean.y*.12);
    behind=mix(behind,vec3(.66,.66,.62)*(day*.55+lamp*warm*.35)*(.94+.06*sin(p.y*90.)),cloth*.93);
  }
  vec3 tint=mix(vec3(.62,.80,.88),paint*1.25,.45);
  o.glow=pane(behind*tint,ray,N,T,p,id,at,.27,mix(vec3(1.),tint,.35));
  o.clear=1.-sash;o.albedo=metal*.9;o.sky=.9;
  o.glow*=1.-.12*grime;
  return o;
`:`
  // How this building's windows are made.
  bool cages=e<.62&&style<254.5,tiled=c<.72,bronze=b<.34;
  float wide=min(size.x*.5-.28,.92+.24*a),sill=.84,head=min(size.y-.62,2.38+.35*b),mid=size.x*.5;
  vec4 hole=vec4(mid-wide,sill,mid+wide,head);
  vec3 frame=bronze?vec3(.17,.12,.08):b<.7?vec3(.74,.75,.74):vec3(.42,.45,.46);
  float lamp=q>.67?lamps:0.;
  // Things that stick out: look in this bay and in the one the ray comes from.
  float high=0.,face=0.,bars=0.;vec3 thing=vec3(0.);bool struck=false;
  float shade=1.;
  vec2 shift=lean*.5/size;
  for(int k=0;k<2;k++){
    vec2 home=k==0?cell:floor(bay-shift);
    if(k==1&&home==cell)break;
    vec2 g=(bay-home)*size;                    // p measured from that bay
    float r=roll(home+style),s=roll(home*1.7+style+9.),z,f;
    // A small awning over the window.
    if(a<.45&&r<.8){
      z=box(g,lean,vec4(hole.x-.12,head+.10,hole.z+.12,head+.15),.52,f);
      if(z>high){high=z;face=f;struck=true;thing=(b<.3?vec3(.20,.34,.52):b<.6?vec3(.62,.64,.62):vec3(.25,.42,.33))*(f>1.5&&lean.y>0.?.45:1.);}
      if(box(g,toSun,vec4(hole.x-.12,head+.10,hole.z+.12,head+.15),.52,f)>.01)shade=0.;
    }
    // An air conditioner on brackets beside or below the window.
    if(s<.46){
      float x0=s<.23?hole.x+.05:hole.z-.85,y0=r<.5?.12:.16;
      vec4 unit=vec4(x0,y0,x0+.80,y0+.55);
      z=box(g,lean,unit,.34,f);
      if(z>high){
        high=z;face=f;struck=true;
        vec2 t=g-lean*z-unit.xy;
        thing=vec3(.74,.73,.69)*(f>1.5?.8:1.);
        if(f<.5){
          // Fan grille with rings, and the side panel's louvres.
          float d=length(t-vec2(.29,.275));
          float well=1.-smoothstep(.225,.225+w.x,d);
          thing=mix(thing,vec3(.10,.10,.10)+.34*ruled(d*42.,3.,42.*w.x),well);
          thing*=1.-.4*band(t.x,.60,.612,w.x+.004);
        }
        thing*=.80+.25*roll(home+3.)-.22*blot(t*9.);
      }
      if(box(g,toSun,unit,.34,f)>.01)shade=0.;
    }
    // A steel cage around the window, .38 m deep.
    if(cages&&r<.86){
      vec4 cage=vec4(hole.x-.06,sill-.10,hole.z+.06,head+.04);
      z=box(g,lean,cage,.38,f);
      if(z>=0.){
        vec2 t=g-lean*z;
        float grid;
        if(f<.5)grid=max(ruled((t.x-cage.x)/.115,8.,w.x/.115),ruled((t.y-cage.y)/.62,30.,w.y/.62));
        else if(f<1.5)grid=max(ruled(z/.115,8.,w.x/.115),ruled((t.y-cage.y)/.62,30.,w.y/.62));
        else grid=t.y<sill?1.:.35;
        bars=max(bars,grid);
        // The far side seen through the front.
        bars=max(bars,.5*ruled((g.x-cage.x)/.115,9.,w.x/.115)*step(cage.x,g.x)*step(g.x,cage.z)*step(cage.y,g.y)*step(g.y,cage.w)*0.);
      }
      if(box(g,toSun,cage,.38,f)>.01)shade*=.72;
    }
  }
  vec3 steel=mix(vec3(.60,.61,.61),vec3(.36,.25,.18),step(.7,a)*.7);
  if(struck){
    o.albedo=thing;o.sun=face<.5?1.:face<1.5?.55:lean.y>0.?.1:1.25;o.sky=face>1.5&&lean.y>0.?.5:1.;
    o.albedo=mix(o.albedo,steel,bars*step(high,.379));
    return o;
  }
  if(p.x>hole.x&&p.x<hole.z&&p.y>sill&&p.y<head){
    // The opening: reveals .14 m deep, then the frame and the glass.
    vec2 g=p+lean*.14;
    float s=band(g.x,hole.x,hole.z,w.x)*band(g.y,sill,head,w.y);
    vec2 l=g-toSun*.14;
    float lit=shade*step(hole.x,l.x)*step(l.x,hole.z)*step(sill,l.y)*step(l.y,head);
    if(s<.5){
      o.albedo=paint*(g.y<sill?1.02:g.y>head?.7:.88);o.sun=g.y<sill?1.2*shade:.35*shade;o.sky=g.y>head?.55:.8;
      o.albedo=mix(o.albedo,steel,bars);
      return o;
    }
    float n=wide>1.05?3.:2.,cellW=(hole.z-hole.x)/n,u=g.x-hole.x,light=head-.46;
    bool upper=a>.5;
    float rail=1.-band(u,.05,hole.z-hole.x-.05,w.x)*band(g.y,sill+.05,head-.05,w.y);
    rail=max(rail,ruled(u/cellW+.022/cellW,cellW/.044,w.x/cellW)*(upper?1.-step(light,g.y):1.));
    if(upper)rail=max(rail,band(g.y,light-.025,light+.025,w.y));
    float which=id+floor(u/cellW)*5.;
    vec3 behind=room(g,lean,size,id,lamp,warm,day);
    // Curtains drawn part of the way from both sides, in soft folds.
    float drawn=roll(vec2(id,33.)),fold=.80+.20*sin(g.x*38.+3.*sin(g.x*7.+id));
    float cover=drawn>.42?(drawn-.42)*1.05:.05,x=(g.x+lean.x*.10-hole.x)/(hole.z-hole.x);
    float cloth=max(step(x,cover),step(1.-cover*(.6+.8*roll(vec2(id,35.))),x));
    vec3 dyeing=mix(mix(vec3(.80,.76,.68),vec3(.52,.60,.68),step(.4,roll(vec2(id,37.)))),vec3(.66,.42,.36),step(.8,roll(vec2(id,37.))));
    behind=mix(behind,dyeing*fold*(day*.62+lamp*warm*.42),cloth*.97);
    vec3 tint=c<.3?vec3(.62,.80,.72):vec3(.86,.93,.95);
    o.glow=pane(behind*tint,ray,N,T,g,which,at,.10,vec3(1.))*(1.-.16*grime);
    o.clear=(1.-rail)*(1.-bars);
    o.albedo=mix(frame,steel,bars);o.sun=lit;o.sky=.8;
    return o;
  }
  // The wall itself.
  vec3 skin=paint;
  float drip=0.;
  if(tiled){
    // Small glazed tiles, typical of the Pearl River Delta.
    vec2 tile=b<.35?vec2(.24,.06):b<.7?vec2(.10,.10):vec2(.20,.10);
    vec2 t=vec2(dot(at,T),at.y)/tile;
    t.x+=.5*mod(floor(t.y),2.)*step(tile.y*1.5,tile.x);
    float grout=max(ruled(t.x,tile.x/.007,w.x/tile.x),ruled(t.y,tile.y/.007,w.y/tile.y));
    float seen=clamp(1.2-w.y*24.,0.,1.);
    skin*=1.+(roll(floor(t)+style)-.5)*.13*seen;
    skin=mix(skin,skin*(e<.5?.62:1.18),grout*.8);
  }else{
    skin*=.96+.08*blot(vec2(dot(at,T),at.y)*7.);
    skin*=1.-.24*band(p.y,-.01,.018,w.y);      // joint at each floor
  }
  // Rain leaves streaks below sills, and dust gathers over the pavement.
  float col=dot(at,T);
  drip=blot(vec2(col*9.,at.y*.35))*blot(vec2(col*2.3,3.));
  float below=smoothstep(hole.x-.1,hole.x+.05,p.x)*smoothstep(hole.z+.1,hole.z-.05,p.x)*smoothstep(-.4,sill,p.y)*step(p.y,sill);
  skin*=1.-(.10+.42*below)*drip*(1.+.8*e)-.16*grime*e;
  skin=mix(skin,vec3(.30,.27,.23),.30*smoothstep(2.2,.7,at.y)*(.4+.6*grime));
  skin*=1.+.13*inside(p,vec4(hole.x-.07,sill-.07,hole.z+.07,sill),w);
  o.albedo=skin;o.sun=shade;
  // Drain pipe at the edge of some bays.
  if(mod(cell.x+floor(style),5.)<.5&&style<254.5){
    float d=(p.x-.16)/.055;
    if(abs(d)<1.){
      o.albedo=vec3(.70,.70,.67)*(1.-.2*grime);o.sky=.65+.35*sqrt(1.-d*d);o.sun*=.45+.75*sqrt(1.-d*d);
      o.albedo*=1.-.3*band(mod(at.y,2.4),0.,.05,w.y);
    }else if(d>0.&&d<2.2)o.sky*=.86;
  }
  // Soft contact shade around the opening's edge and below projecting parts.
  o.sky*=.86+.14*smoothstep(0.,.5,abs(p.y-head-.1));
  o.albedo=mix(o.albedo,steel,bars);
  return o;
`}
}
`
// Replaces three's opaque_fragment. The material's own colour is applied
// here, so that the light on the wall is still separate (see glazing.js).
export const frontShade=`
  vec3 lightSun=reflectedLight.directDiffuse,lightSky=reflectedLight.indirectDiffuse;
  float far_=length(fromEye),built=frontReach>0.?1.-smoothstep(frontReach*.6,frontReach,far_):0.;
  vec3 N=normalize(inverseTransformDirection(normal,viewMatrix));
  if(built>0.&&abs(N.y)<.3){
    vec3 ray=fromEye/far_;
    if(dot(ray,N)>0.)N=-N;
    vec3 T=normalize(vec3(N.z,0.,-N.x));
    vec3 px=dFdx(fromEye),py=dFdy(fromEye);
    vec2 bay=vec2(vMapUv.x,-vMapUv.y)*16.,bx=dFdx(bay),by=dFdy(bay);
    // Metres per bay, and which way the bays count.
    float sx=dot(px,T),sy=dot(py,T);
    if(sx*bx.x+sy*by.x<0.){T=-T;sx=-sx;sy=-sy;}
    vec2 size=clamp(vec2((abs(sx)+abs(sy))/max(1e-7,abs(bx.x)+abs(by.x)),(abs(px.y)+abs(py.y))/max(1e-7,abs(bx.y)+abs(by.y))),vec2(1.6,2.6),vec2(6.,6.));
    vec2 w=max(vec2(abs(sx)+abs(sy),abs(px.y)+abs(py.y)),vec2(1e-4));
    float into=max(.07,-dot(ray,N));
    vec3 sunward=normalize((vec4(directionalLights[0].direction,0.)*viewMatrix).xyz);
    float out_=max(.05,dot(sunward,N));
    vec2 lean=vec2(dot(ray,T),ray.y)/into,toSun=-vec2(dot(sunward,T),sunward.y)/out_;
    vec3 day=hemisphereLights[0].skyColor*.32+directionalLights[0].color*.05;
    float lamps=clamp(emissive.r*1.45,0.,1.),style=floor(vColor.a*255.+.5);
    vec3 at=fromEye+cameraPosition,ambient=vec3(0.),direct=vec3(0.),own=vec3(0.);
    float open=0.;
    // Two samples per pixel keep the built edges calm.
    for(int i=0;i<2;i++){
      vec2 j=i==0?vec2(.25,.12):vec2(-.25,-.12);
      vec2 step_=bx*j.x+by*j.y*2.;
      Front f=front(bay+step_,size,w*.75,lean,toSun,ray,N,T,at+px*j.x+py*j.y*2.,vColor.rgb,style,lamps,day);
      ambient+=f.albedo*f.sky*(1.-f.clear);direct+=f.albedo*f.sun*(1.-f.clear);own+=f.glow*f.clear;
    }
    outgoingLight=mix(outgoingLight,(lightSky*ambient+lightSun*direct+own)*.5,built);
  }
  #include <opaque_fragment>`
