// The people on the street: ten characters built in Blender from MakeHuman
// bodies and clothes (src/people/build.py), moved by motion capture. Every
// character has one texture and one or two levels of detail. Bone matrices
// for all characters and clips sit in a single float texture, so a character
// is one draw call however many copies of it walk past.
// Model space: feet at y = 0, facing +Z.
import * as T from 'three'
import {gunzipSync,strFromU8} from 'fflate'
import {lampCode,lampLook} from './lamps.js'
const {PI,floor,max,min,hypot}=Math

// Colour slots in the vertex data.
const SKIN=0,HAIR=1,TOP=2,BOTTOM=3,SHOE=4,EYE=5
let data=null,loading=null
export const peopleReady=()=>!!data

// `source` maps file names to URLs (see build.js). Loads once; `done` runs
// when the bodies can be drawn. The textures may follow a little later.
export function loadPeople(source,done){
  loading||=fetch(source['people.bin'])
    .then(r=>{if(!r.ok)throw Error('People download failed: '+r.status);return r.arrayBuffer()})
    .then(b=>{data=unpack(gunzipSync(new Uint8Array(b)),source,done);done()})
  return loading
}

function unpack(bytes,source,done){
  const buffer=bytes.slice().buffer,size=new DataView(buffer).getUint32(0,true)
  const head=JSON.parse(strFromU8(new Uint8Array(buffer,4,size))),base=4+size
  const clips=new Map(head.clips.map(c=>[c.id,{...c,
    quats:new Int16Array(buffer,base+c.quats,c.frames*head.names.length*4),
    hip:new Float32Array(buffer,base+c.hip,c.frames*3)}]))
  const cast=head.people.map(p=>{
    const size=new T.Vector3().fromArray(p.hi).sub(new T.Vector3().fromArray(p.lo))
    const map=new T.TextureLoader().load(source[p.atlas],done)
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
    const lods=p.lods.map(l=>{
      const raw=new DataView(buffer,base+l.verts,l.count*24),n=l.count
      const pos=new Uint16Array(n*3),wear=new Uint8Array(n*2),norm=new Int8Array(n*3),uv=new Uint16Array(n*2),bone=new Uint8Array(n*4),weight=new Uint8Array(n*4)
      for(let i=0;i<n;i++){
        const o=i*24
        for(let k=0;k<3;k++){pos[i*3+k]=raw.getUint16(o+k*2,true);norm[i*3+k]=raw.getInt8(o+8+k)}
        for(let k=0;k<2;k++){wear[i*2+k]=raw.getUint8(o+6+k);uv[i*2+k]=raw.getUint16(o+12+k*2,true)}
        for(let k=0;k<4;k++){bone[i*4+k]=raw.getUint8(o+16+k);weight[i*4+k]=raw.getUint8(o+20+k)}
      }
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.BufferAttribute(pos,3,true))
      g.setAttribute('normal',new T.BufferAttribute(norm,3,true))
      g.setAttribute('uv',new T.BufferAttribute(uv,2,true))
      g.setAttribute('wear',new T.BufferAttribute(wear,2))
      g.setAttribute('bone',new T.BufferAttribute(bone,4))
      g.setAttribute('weight',new T.BufferAttribute(weight,4,true))
      g.setIndex(new T.BufferAttribute(new Uint16Array(buffer.slice(base+l.index,base+l.index+l.tris*6)),1))
      return g
    })
    return {...p,size,map,lods,clips:{}}
  })
  return {cast,bones:boneTexture(cast,clips,head.parent,head.names)}
}

// One row per frame, three texels (a 3 × 4 matrix) per bone. Each clip ends
// with a copy of its first frame, so sampling between rows wraps cleanly.
function boneTexture(cast,clips,parent,names){
  const n=parent.length,width=n*3
  let rows=0
  for(const p of cast)for(const id of Object.keys(p.lift)){
    const c=clips.get(id)
    p.clips[id]={row:rows,frames:c.frames,seconds:c.seconds,stride:c.stride*p.leg,lead:0}
    rows+=c.frames+1
  }
  const out=new Float32Array(width*rows*4),rot=new Float32Array(n*9),at=new Float32Array(n*3)
  for(const p of cast)for(const [id,{row,frames}] of Object.entries(p.clips)){
    const c=clips.get(id),rest=p.joints
    const left=names.indexOf('LeftFoot')*3+2,right=names.indexOf('RightFoot')*3+2
    let reach=-Infinity
    for(let f=0;f<=frames;f++){
      const src=f%frames
      for(let j=0;j<n;j++){
        const o=(src*n+j)*4,q=c.quats
        let x=q[o],y=q[o+1],z=q[o+2],w=q[o+3]
        const len=hypot(x,y,z,w);x/=len;y/=len;z/=len;w/=len
        const m=j*9
        rot[m]=1-2*(y*y+z*z);rot[m+1]=2*(x*y-z*w);rot[m+2]=2*(x*z+y*w)
        rot[m+3]=2*(x*y+z*w);rot[m+4]=1-2*(x*x+z*z);rot[m+5]=2*(y*z-x*w)
        rot[m+6]=2*(x*z-y*w);rot[m+7]=2*(y*z+x*w);rot[m+8]=1-2*(x*x+y*y)
        const up=parent[j]
        for(let k=0;k<3;k++){
          if(up<0)at[k]=c.hip[src*3+k]*p.leg+(k===1?p.lift[id][src]:0)
          else{
            const r=up*9+k*3
            at[j*3+k]=at[up*3+k]+rot[r]*(rest[j][0]-rest[up][0])+rot[r+1]*(rest[j][1]-rest[up][1])+rot[r+2]*(rest[j][2]-rest[up][2])
          }
        }
        for(let k=0;k<3;k++){
          const t=((row+f)*width+j*3+k)*4,r=m+k*3
          out[t]=rot[r];out[t+1]=rot[r+1];out[t+2]=rot[r+2]
          out[t+3]=at[j*3+k]-rot[r]*rest[j][0]-rot[r+1]*rest[j][1]-rot[r+2]*rest[j][2]
        }
      }
      // Walks and runs count phase from the left foot's longest reach, so that
      // two of them can be blended in step.
      if(c.stride&&at[left]-at[right]>reach){reach=at[left]-at[right];p.clips[id].lead=src/frames}
    }
  }
  const tex=new T.DataTexture(out,width,rows,T.RGBAFormat,T.FloatType)
  tex.needsUpdate=true
  return tex
}

// aMove = (row, row of a second clip, its share, wind phase).
const skinning=`
attribute vec4 bone;
attribute vec4 weight;
attribute vec4 aMove;
uniform highp sampler2D bones;
uniform vec3 boxLow,boxSize;
mat3x4 boneAt(int j,float row){
  ivec2 p=ivec2(j*3,int(row));float f=fract(row);
  return mat3x4(
    mix(texelFetch(bones,p,0),texelFetch(bones,p+ivec2(0,1),0),f),
    mix(texelFetch(bones,p+ivec2(1,0),0),texelFetch(bones,p+ivec2(1,1),0),f),
    mix(texelFetch(bones,p+ivec2(2,0),0),texelFetch(bones,p+ivec2(2,1),0),f));
}
mat3x4 poseAt(float row){
  mat3x4 m=boneAt(int(bone.x),row)*weight.x;
  if(weight.y>0.)m+=boneAt(int(bone.y),row)*weight.y;
  if(weight.z>0.)m+=boneAt(int(bone.z),row)*weight.z;
  if(weight.w>0.)m+=boneAt(int(bone.w),row)*weight.w;
  return m;
}
mat3x4 body(){
  mat3x4 m=poseAt(aMove.x);
  if(aMove.z>.001)m=m*(1.-aMove.z)+poseAt(aMove.y)*aMove.z;
  return m;
}
`
const posed=shader=>shader
  .replace('#include <beginnormal_vertex>','mat3x4 limb=body();\n#include <beginnormal_vertex>\nobjectNormal=objectNormal*mat3(limb[0].xyz,limb[1].xyz,limb[2].xyz);')
  .replace('#include <begin_vertex>','vec3 transformed=vec4(boxLow+position*boxSize,1.)*limb;')

function dress(p,material){
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{bones:{value:data.bones},boxLow:{value:new T.Vector3().fromArray(p.lo)},boxSize:{value:p.size},atlas:{value:p.map}},lampLook)
    shader.vertexShader=skinning+`
attribute vec2 wear;
attribute vec4 aTop,aBottom,aHair;
varying vec2 vSkinUv;
varying float vShade;
varying vec3 vBodyAt,vRest;
flat varying float vSlot;
flat varying vec3 vDye;
`+posed(shader.vertexShader).replace('#include <shadowmap_vertex>',`#include <shadowmap_vertex>
#if defined(USE_SHADOWMAP)&&NUM_DIR_LIGHT_SHADOWS>0
  // One texel of the sun map is as wide as a hand, too coarse for a body to
  // shade itself, so look for shade from a step closer to the sun.
  vDirectionalShadowCoord[0].z-=.32*length(vec3(directionalShadowMatrix[0][0].z,directionalShadowMatrix[0][1].z,directionalShadowMatrix[0][2].z));
#endif`).replace('#include <project_vertex>','#include <project_vertex>\nvBodyAt=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;').replace('#include <uv_vertex>',`#include <uv_vertex>
  vRest=boxLow+position*boxSize;vSkinUv=vec2(uv.x,uv.y);vShade=wear.x/255.;vSlot=wear.y;
  // Garments and hair are grey with a mean of one half, so twice the dye
  // gives back the chosen colour.
  vDye=vSlot<.5?mix(vec3(1.),vec3(1.06,.95,.86),aTop.w)*(1.-.55*aTop.w):vSlot<1.5?aHair.rgb*2.:vSlot<2.5?aTop.rgb*2.:vSlot<3.5?aBottom.rgb*2.:vSlot<4.5?vec3(aBottom.w*2.):vec3(1.);`)
    shader.fragmentShader=`uniform sampler2D atlas;
varying vec2 vSkinUv;
varying float vShade;
varying vec3 vBodyAt,vRest;
flat varying float vSlot;
flat varying vec3 vDye;
vec3 way(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx)*2.-1.;}
float ripple(vec3 p){
  vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);
  #define corner(o) dot(way(i+o),f-o)
  return mix(mix(mix(corner(vec3(0.)),corner(vec3(1.,0.,0.)),u.x),mix(corner(vec3(0.,1.,0.)),corner(vec3(1.,1.,0.)),u.x),u.y),
    mix(mix(corner(vec3(0.,0.,1.)),corner(vec3(1.,0.,1.)),u.x),mix(corner(vec3(0.,1.,1.)),corner(vec3(1.)),u.x),u.y),u.z);
}
// Height of the cloth: long soft creases that run down and across the body.
float drape(vec3 p){
  p+=.03*vec3(ripple(p*8.),ripple(p*8.+17.),ripple(p*8.+31.));
  vec3 q=mat3(.80,.36,-.48,-.60,.48,-.64,0.,.80,.60)*p;
  float a=ripple(q*vec3(6.,17.,6.)),b=ripple(q.zxy*vec3(8.,15.,7.)+5.);
  return -sqrt(a*a+.006)*1.1-sqrt(b*b+.010)*.7;
}
`+lampCode+shader.fragmentShader
      .replace('#include <map_fragment>',`
  vec4 cloth=texture2D(atlas,vSkinUv);
  bool skin=vSlot<.5,hair=vSlot>.5&&vSlot<1.5;
  if(hair){diffuseColor.a=cloth.a;}
  // Light that enters skin comes out red, so creases stay warm.
  vec3 crease=skin?pow(vec3(vShade),vec3(.55,.95,1.15)):vec3(pow(vShade,1.1));
  diffuseColor.rgb*=cloth.rgb*vDye*crease;`)
      .replace('#include <normal_fragment_maps>',`
  // Folds in the cloth, close to the eye.
  if(vSlot>1.5&&vSlot<3.5&&vViewPosition.z<16.){
    float fold=drape(vRest)*.016*(1.-smoothstep(9.,16.,vViewPosition.z));
    vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);
    float det=dot(sx,r1);
    normal=normalize(abs(det)*normal-sign(det)*(dFdx(fold)*r1+dFdy(fold)*r2));
  }`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=skin?.52:hair?.42:vSlot<3.5?.88:vSlot<4.5?.55:vSlot<5.5?.12:.3;')
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
  if(skin){
    // A soft red band where the light turns away from the skin.
    #if NUM_DIR_LIGHTS>0
      float turn=dot(normal,directionalLights[0].direction),sunny=1.;
      #if defined(USE_SHADOWMAP)&&NUM_DIR_LIGHT_SHADOWS>0
        sunny=getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowIntensity,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]);
      #endif
      reflectedLight.directDiffuse+=sunny*diffuseColor.rgb*vec3(.10,.018,.006)*directionalLights[0].color*smoothstep(-.35,.05,turn)*(1.-smoothstep(.05,.5,turn))*vShade;
    #endif
  }`)
      .replace('#include <opaque_fragment>',`
  outgoingLight+=diffuseColor.rgb*vShade*lampsAt(vBodyAt,inverseTransformDirection(normal,viewMatrix));
  #include <opaque_fragment>
  if(gl_FragColor.a>.9)gl_FragColor.a=2.;`)
  }
  material.customProgramCacheKey=()=>'people'
  return material
}
function shadowOf(p){
  const m=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{bones:{value:data.bones},boxLow:{value:new T.Vector3().fromArray(p.lo)},boxSize:{value:p.size}})
    // Without normals in the depth pass, set the pose up at the position.
    shader.vertexShader=skinning+shader.vertexShader.replace('#include <begin_vertex>','mat3x4 limb=body();\nvec3 transformed=vec4(boxLow+position*boxSize,1.)*limb;')
  }
  m.customProgramCacheKey=()=>'people-shadow'
  return m
}

const colour=new T.Color()
export const dye=hex=>{colour.setHex(hex,T.SRGBColorSpace);return [colour.r,colour.g,colour.b]}

// Drawable copies of the characters. Each frame: begin(eye), then add(…) for
// everybody in view, then finish(). `shadows` receives shadow casters.
export function troupe(scene,shadows,capacity,only=null){
  if(!data)return null
  const m=new T.Matrix4(),group=new T.Group();group.name='行人'
  const kinds=data.cast.map((p,k)=>{
    if(only?!only.includes(p.id):p.id==='hero')return null
    const material=dress(p,new T.MeshStandardMaterial({roughness:.8,metalness:0,side:T.DoubleSide,alphaTest:.42,alphaToCoverage:true,envMapIntensity:.5}))
    const depth=shadowOf(p)
    const levels=p.lods.map((g,level)=>{
      const n=level===0?min(capacity,24):capacity
      const geometry=new T.InstancedBufferGeometry()
      for(const [name,a] of Object.entries(g.attributes))geometry.setAttribute(name,a)
      geometry.setIndex(g.index)
      const attr=(name,size)=>{
        const a=new T.InstancedBufferAttribute(new Float32Array(n*size),size).setUsage(T.DynamicDrawUsage)
        geometry.setAttribute(name,a);return a
      }
      const move=attr('aMove',4),top=attr('aTop',4),bottom=attr('aBottom',4),hair=attr('aHair',4)
      const mesh=new T.InstancedMesh(geometry,material,n)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.count=0;mesh.visible=false;mesh.name=p.id
      group.add(mesh)
      const drop=shadows?.add(mesh,depth)
      return {mesh,move,top,bottom,hair,drop,n}
    })
    return {p,levels,material,depth}
  })
  scene.add(group)
  const eye=new T.Vector3()
  let near=18
  return {
    group,
    kinds:data.cast.map((p,k)=>kinds[k]&&{index:k,id:p.id,walk:p.clips[p.walk],idle:p.clips[p.idle],clips:p.clips,run:p.clips.run}).filter(Boolean),
    begin(position,detail=18){
      eye.copy(position);near=detail
      for(const kind of kinds)for(const l of kind?.levels||[])l.mesh.count=0
    },
    // `row` and `other` are bone rows (see rowAt); look = {top, bottom, hair,
    // tan, shoe} with colours as linear RGB.
    add(k,x,y,z,yaw,scale,look,row,other=row,share=0){
      const kind=kinds[k],far=hypot(x-eye.x,y+1-eye.y,z-eye.z)>near
      let l=kind.levels[far&&kind.levels.length>1?1:0]
      if(l.mesh.count>=l.n)l=kind.levels.at(-1)
      const i=l.mesh.count
      if(i>=l.n)return
      l.mesh.count++
      const c=Math.cos(PI-yaw)*scale,s=Math.sin(PI-yaw)*scale
      m.set(c,0,s,x, 0,scale,0,y, -s,0,c,z, 0,0,0,1).toArray(l.mesh.instanceMatrix.array,i*16)
      l.move.setXYZW(i,row,other,share,0)
      l.top.setXYZW(i,...look.top,look.tan);l.bottom.setXYZW(i,...look.bottom,look.shoe);l.hair.setXYZW(i,...look.hair,0)
    },
    finish(){
      for(const kind of kinds)for(const l of kind?.levels||[]){
        l.mesh.visible=l.mesh.count>0
        if(!l.mesh.visible)continue
        for(const a of [l.mesh.instanceMatrix,l.move,l.top,l.bottom,l.hair]){
          a.clearUpdateRanges();a.addUpdateRange(0,l.mesh.count*a.itemSize);a.needsUpdate=true
        }
      }
    },
    dispose(){
      scene.remove(group)
      for(const kind of kinds)if(kind){
        kind.material.dispose();kind.depth.dispose()
        for(const l of kind.levels){shadows?.remove(l.mesh);l.mesh.dispose();l.mesh.geometry.deleteAttribute?.('aMove')}
      }
    }
  }
}

// The bone row of a clip at `phase` (in cycles, any real number).
export const rowAt=(clip,phase)=>{phase+=clip.lead;return clip.row+(phase-floor(phase))*clip.frames}
// Cycles walked in `dt` seconds, so that feet stay planted at any speed.
export const cycles=(clip,speed,scale,dt)=>dt*speed/(clip.stride*scale)

// Clothes seen on the street: mostly quiet colours with a few bright ones.
// Suits and work clothes are one garment and come in their own colours.
const tops=[0xf1f0ec,0xdad8d2,0x23262b,0x1a1b1e,0x2e4a6b,0x7f98b0,0x9fb7a4,0xb9372f,0xe2b13f,0x5b6068,0xd9a3a3,0x37573f,0x8a6f57,0xc8d4de,0x50435f]
const suits=[0x23262b,0x2b3445,0x3d434d,0x6c7078,0x958c7e,0x1c2230,0x54463e],overalls=[0x33475f,0x5d6266,0x7a5333,0x434f42,0xb5622a,0x2a2d33]
const bottoms=[0x1d2733,0x27303b,0x3d5470,0x5a7391,0x191a1c,0x2f2f31,0x8b7d68,0xb8ad98,0x4b4f45]
const hairs=[0x120e0c,0x17110e,0x1d1512,0x2a1b14,0x46301f]
export function outfit(random,id=''){
  const pick=a=>a[floor(random()*a.length)],old=id==='uncle'||id==='auntie'
  return {top:dye(pick(id==='sales'||id==='office'?suits:id==='worker'?overalls:tops)),bottom:dye(pick(bottoms)),hair:dye(old&&random()<.7?0x5d5a57:pick(hairs)),
    tan:max(0,random()*1.1-.45),shoe:random()<.5?.72:.1+random()*.2}
}
export const heroLook={top:dye(0x4d5a45),bottom:dye(0x2b3a52),hair:dye(0x15100d),tan:.12,shoe:.62}
