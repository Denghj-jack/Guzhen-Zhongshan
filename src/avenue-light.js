import * as T from 'three'
import {ground,groundVertex,groundCode} from './pavement.js'

// World-space shading stays fixed on the ground as the camera moves. Fade
// aggregate and joint lines with distance so they don't shimmer on phones.
// Close to a walker pavement.js works out the road surface in detail.
export function surface(material,kind){
  material.customProgramCacheKey=()=>kind
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,ground)
    const [tools,detail]=groundCode[kind]
    shader.vertexShader=groundVertex(shader.vertexShader)
    shader.fragmentShader=`
      float grit(vec2 u){
        vec3 p=fract(vec3(u.xyx)*vec3(.1031,.103,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
    `+tools+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+detail).replace('#include <opaque_fragment>',`
      float D=length(vViewPosition);
      float detail=1.-smoothstep(60.,260.,D);
      vec2 uv=mat2(.9963,-.086,.086,.9963)*groundAt.xz;
      float fleck=(grit(floor(uv*41.))-.5)*(1.-smoothstep(15.,58.,D))*(1.-near);
      ${kind==='road'?`
        float lane=abs(fract(uv.x*.266666)-.5);
        float wear=smoothstep(.01,.19,abs(lane-.21));
        float repairs=sin(uv.y*.4+sin(uv.x*1.3))*.021+sin(uv.x*4.+uv.y*.13)*.018;
        outgoingLight*=mix(.89+detail*(fleck*.31+.12*wear+repairs),1.,near);
      `:`
        vec2 tile=uv*vec2(.72,1.18);
        tile.x+=.5*mod(floor(tile.y),2.);
        vec2 edge=abs(fract(tile)-.5);
        float seam=smoothstep(.475,.5,max(edge.x,edge.y));
        outgoingLight*=1.+detail*((grit(floor(tile))-.5)*.145+fleck*.18-seam*.28);
        if(emissive.r>.001){
          float front=abs(uv.x-6.4);
          float light=exp(-front*.115);
          outgoingLight+=vec3(.21,.11,.055)*light*(.75+.2*cos(uv.y*.53));
          outgoingLight+=vec3(.05,.085,.13)*exp(-abs(uv.y-188.)*.15);
        }
      `}
      #include <opaque_fragment>`)
  }
}

export function streetMaterial(k,par){
  if(k==='water'){
    // Low amplitude ripples in metre space. Fresnel colour and glints change
    // continuously with the eye position. Only the close-up villa adds a reflection pass.
    const m=new T.MeshPhongMaterial({...par,shininess:76,specular:0x416775})
    const clock=m.userData.clock={value:0}
    m.userData.reflection={value:null}
    m.userData.canals={value:0}
    m.userData.pixels={value:new T.Vector2(1,1)}
    m.onBeforeCompile=shader=>{
      shader.uniforms.reflection=m.userData.reflection
      shader.uniforms.canals=m.userData.canals
      shader.uniforms.pixels=m.userData.pixels
      shader.uniforms.rippleTime=clock
      shader.vertexShader='varying vec3 waterP;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nwaterP = position;')
      shader.fragmentShader='varying vec3 waterP;uniform float rippleTime,canals;uniform sampler2D reflection;uniform vec2 pixels;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>',`
          vec3 eye=normalize(cameraPosition-waterP);
          vec2 p=waterP.xz;
          float g=sin(.11*p.y+sin(.08*p.x))+sin(.17*p.x-.07*p.y);
          vec2 wind=vec2(sin(p.y*.43+sin(.15*p.x)),cos(.31*p.x+.49*p.y));
          p+=.72*wind;
          float f=rippleTime*1.04719755;
          float wave=sin(p.x*1.24+.53*p.y+g-f)+.51*sin(2.7*p.y+.47*p.x+f*2.);
          float spec=pow(clamp(1.-eye.y,0.,1.),3.);
          float day=1.-step(.0001,emissive.r);
          float visible=1.-smoothstep(42.,460.,length(vViewPosition));
          vec3 sky=mix(vec3(.047,.088,.16),vec3(.74,.86,.9),day);
          vec3 deep=mix(vec3(.01,.045,.071),vec3(.083,.245,.241),day);
          outgoingLight=mix(outgoingLight,deep,.55);
          outgoingLight=mix(outgoingLight,sky,.05+spec*.74+.015*g+visible*.085*wave);
          if(canals>.5&&waterP.y>.7){
            vec2 uv=gl_FragCoord.xy/pixels;
            uv.y=1.-uv.y;
            uv+=vec2(wind.x*.002,wave*.0045+wind.y*.004);
            vec3 mirrored=texture2D(reflection,uv).rgb;
            outgoingLight=mix(outgoingLight,mirrored*vec3(.83,.92,.94),.41+.39*spec);
          }
          outgoingLight+=sky*visible*.31*smoothstep(1.32,1.5,wave);
          #include <opaque_fragment>`)
    }
    return m
  }
  if(k==='backdrop'){
    // Soft cones projected onto the display wall by the row of shelf lights.
    const m=new T.MeshLambertMaterial(par)
    m.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 surfacePoint;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nsurfacePoint = position;')
      shader.fragmentShader='varying vec3 surfacePoint;\n'+shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',`
          vec2 wall=mat2(.9963,-.086,.086,.9963)*surfacePoint.xz;
          float d=wall.x+wall.y;
          float height=surfacePoint.y;
          float cone=fract(d*.48)-.5;
          float falloff=exp(-cone*cone*(12.+2.*height))*smoothstep(1.,4.4,height);
          float slats=step(.84,fract(d*4.));
          float stripe=.78+.22*slats;
          totalEmissiveRadiance *= vColor.rgb*stripe*(.54+3.5*falloff+.2*cos(height*4.));
        `)
    }
    return m
  }
  if(k==='shopGlass'){
    const m=new T.MeshPhongMaterial({...par,specular:0xc6f6ff,shininess:18,
      side:T.FrontSide,transparent:true,opacity:.23,depthWrite:false})
    m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 ray=normalize(vViewPosition);
        float edge=pow(1.-abs(dot(ray,normal)),3.);
        vec3 sky=inverseTransformDirection(reflect(-ray,normal),viewMatrix);
        float a=sky.x*8.+sky.z*12.;
        float rise=fract(sin(floor(a)*49.3)*662.23)*.31;
        float opposing=1.-smoothstep(.02+rise,.047+rise,sky.y);
        vec2 grid=fract(vec2(a*4.,sky.y*17.));
        float pane=step(.25,grid.x)*step(.35,grid.y)*smoothstep(.0,.08,sky.y);
        float sunlit=step(.02,diffuse.r);
        vec3 street=mix(vec3(.015,.028,.058),vec3(.13,.21,.29),sunlit);
        outgoingLight+=street*(1.-.65*opposing)+opposing*pane*vec3(.066,.051,.034);
        diffuseColor.a+=.34*edge;
        #include <opaque_fragment>`)
    }
    return m
  }
  if(['ice','display','light'].includes(k)){
    const m=new T.MeshLambertMaterial(par)
    m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
        'totalEmissiveRadiance *= vColor.rgb;')
    }
    return m
  }
  if(k==='paving'||k==='road'){
    const m=new T.MeshLambertMaterial(par);surface(m,k);return m
  }
}

// Batched light falloff on the road, plus a soft bounce along display windows.
// Uses the actual lamp coordinates, not a chain of per-pixel point lights.
export function reflectedLight(group,lamps){
  const v=[],rgb=[],indices=[]
  const fan=(x,y,z,rx,rz,color,amount)=>{
    const i=v.length/3,c=new T.Color(color)
    v.push(x,y,z);rgb.push(c.r,c.g,c.b,amount)
    for(let j=0;j<16;j++){
      const a=j*Math.PI/8
      v.push(x+rx*Math.cos(a),y,z+rz*Math.sin(a));rgb.push(c.r,c.g,c.b,0)
      indices.push(i,i+1+(j+1)%16,i+j+1)
    }
  }
  for(let i=0;i<lamps.length;i+=3){
    const [x,y,z]=lamps.slice(i,i+3)
    if(y<8)continue
    fan(x,.789,z,10,18,0xffd99b,.19)
    if(y>8.5&&y<8.7)fan(x,.791,z,5.7,14,0xffca82,.11)
  }
  for(let z=3;z<186;z+=6)fan(5.4-.084*z,.605,z,10,6,z%4===3?0xf9ac57:0x8bdaff,.36)
  for(let z=55;z<310;z+=8)if(z<155||z>184)fan(-87.2-.079*(z-82),.605,z,7,6,0xffbe79,.38)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(v,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,4))
  geo.setIndex(indices)
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,depthWrite:false,transparent:true,blending:T.AdditiveBlending}))
  mesh.name='中兴大道 · 路面灯光'
  group.add(mesh)
  return mesh
}
