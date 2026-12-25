// Cars at street level: a sedan, an SUV, a van and a box truck modelled in
// Blender (src/cars/build.py), of no particular make. The paint and glass
// mirror a simple surrounding of sky, buildings and road, wheels turn and
// steer, and lamps and brake lights glow. The map keeps the light models of
// traffic.js. Model space: +X forward, wheels touch y = 0.
import * as T from 'three'
import {gunzipSync,strFromU8} from 'fflate'
import {lampCode,lampLook} from './lamps.js'
let data=null,loading=null
export const carsReady=()=>!!data
export function loadCars(source,done){
  loading||=fetch(source['cars.bin'])
    .then(r=>{if(!r.ok)throw Error('Cars download failed: '+r.status);return r.arrayBuffer()})
    .then(b=>{data=unpack(gunzipSync(new Uint8Array(b)),source,done);done()})
  return loading
}

function unpack(bytes,source,done){
  const buffer=bytes.slice().buffer,size=new DataView(buffer).getUint32(0,true)
  const head=JSON.parse(strFromU8(new Uint8Array(buffer,4,size))),base=4+size
  const picture=name=>Object.assign(new T.TextureLoader().load(source[name],done),{anisotropy:8,flipY:false})
  const map=picture('cars.webp'),mask=picture('cars-mask.webp')
  map.colorSpace=T.SRGBColorSpace
  return {map,mask,kinds:head.kinds.map(k=>{
    const low=new T.Vector3().fromArray(k.lo),size=new T.Vector3().fromArray(k.hi).sub(low)
    return {...k,low,size,lods:k.lods.map(l=>{
      const n=l.count,raw=new DataView(buffer,base+l.verts,n*16)
      const pos=new Uint16Array(n*3),part=new Uint8Array(n*2),norm=new Int8Array(n*3),uv=new Uint16Array(n*2)
      for(let i=0;i<n;i++){
        const o=i*16
        for(let c=0;c<3;c++){pos[i*3+c]=raw.getUint16(o+c*2,true);norm[i*3+c]=raw.getInt8(o+8+c)}
        for(let c=0;c<2;c++){part[i*2+c]=raw.getUint8(o+6+c);uv[i*2+c]=raw.getUint16(o+12+c*2,true)}
      }
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.BufferAttribute(pos,3,true))
      g.setAttribute('normal',new T.BufferAttribute(norm,3,true))
      g.setAttribute('uv',new T.BufferAttribute(uv,2,true))
      g.setAttribute('part',new T.BufferAttribute(part,2))
      g.setIndex(new T.BufferAttribute(new Uint16Array(buffer.slice(base+l.index,base+l.index+l.tris*6)),1))
      return g
    })}
  })}
}

// What polished surfaces mirror. The viewer sets these with the light.
export const gleam={
  gleamHorizon:{value:new T.Color(1,1,1)},gleamZenith:{value:new T.Color(.3,.5,.8)},
  gleamGround:{value:new T.Color(.12,.12,.12)},gleamLamps:{value:0},
}
export const surroundings=`
uniform vec3 gleamHorizon,gleamZenith,gleamGround;
uniform float gleamLamps;
float gleamHash(float n){return fract(sin(n*127.1+3.7)*43758.5453);}
// Sky, a row of buildings and the road, seen in direction r from place p.
vec3 surroundings(vec3 r,vec3 p){
  float a=atan(r.z,r.x)*3.5+dot(p.xz,vec2(.021,.017)),i=floor(a),f=a-i;
  float roof=mix(gleamHash(i),gleamHash(i+1.),smoothstep(.46,.54,f))*.34+.05;
  vec3 sky=mix(gleamHorizon,gleamZenith,smoothstep(-.07,.62,r.y));
  vec2 q=r.xz/(r.y+.22)*1.6,j=floor(q),u=q-j;u=u*u*(3.-2.*u);
  float k=dot(j,vec2(1.,57.));
  float cloud=mix(mix(gleamHash(k),gleamHash(k+1.),u.x),mix(gleamHash(k+57.),gleamHash(k+58.),u.x),u.y);
  sky=mix(sky,gleamHorizon,smoothstep(.45,.85,cloud)*.45*smoothstep(.05,.4,r.y));
  vec3 town=mix(gleamGround*1.6,gleamHorizon,.16+.22*gleamHash(floor(a+.5)+9.));
  town*=.90+.16*smoothstep(.3,.5,fract(r.y*22.))*step(.3,fract(f*4.));
  vec3 c=mix(town,sky,smoothstep(roof-.025,roof+.025,r.y));
  c=mix(gleamGround*(1.+.6*smoothstep(-.5,0.,r.y)),c,smoothstep(-.05,.03,r.y));
  // Street lamps pass overhead at night.
  float along=fract(dot(p.xz,vec2(.05,.043))+atan(r.z,r.x)*2.2)-.5;
  c+=vec3(1.,.62,.28)*gleamLamps*(exp(-along*along*220.-(r.y-.52)*(r.y-.52)*420.)*7.+.05*smoothstep(-.1,.2,r.y)*smoothstep(.6,.1,r.y));
  return c;
}
`

// aState = (wheel angle, steering angle, brake lamps, head and tail lamps).
const shape=`
attribute vec2 part;
attribute vec4 aState;
uniform vec3 boxLow,boxSize,axle;
varying vec2 vCarUv;
varying vec3 vCarAt;
varying vec4 vCar;
`
const move=`vec3 transformed=boxLow+position*boxSize;
  vCarUv=uv;vCar=vec4(aState.zw,part.y/255.,part.x);
  #ifdef USE_INSTANCING
  if(part.x>.5&&part.x<2.5){
    // Turn the wheel about its axle; the front pair also steers.
    vec3 hub=vec3(part.x<1.5?axle.x:axle.y,axle.z,0.);
    float c=cos(aState.x),s=sin(aState.x);
    mat3 spin=mat3(c,-s,0.,s,c,0.,0.,0.,1.);
    vec3 q=spin*(transformed-hub);
    objectNormal=spin*objectNormal;
    if(part.x<1.5){
      float side=sign(transformed.z)*.82,u=cos(aState.y),v=sin(aState.y);
      mat3 steer=mat3(u,0.,v,0.,1.,0.,-v,0.,u);
      q=steer*(q-vec3(0.,0.,side))+vec3(0.,0.,side);
      objectNormal=steer*objectNormal;
    }
    transformed=q+hub;
  }
  vCarAt=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
  #endif
`
function finish(kind){
  const m=new T.MeshPhongMaterial({shininess:320,specular:0x24262a})
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{boxLow:{value:kind.low},boxSize:{value:kind.size},axle:{value:new T.Vector3(...kind.wheels,kind.r)},
      carMap:{value:data.map},carMask:{value:data.mask}},gleam,lampLook)
    shader.vertexShader=shape+shader.vertexShader
      .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n'+move)
      .replace('#include <begin_vertex>','')
    shader.fragmentShader=`uniform sampler2D carMap,carMask;
varying vec2 vCarUv;
varying vec3 vCarAt;
varying vec4 vCar;
`+surroundings+lampCode+shader.fragmentShader
      .replace('#include <color_fragment>',`
  vec3 skin=texture2D(carMap,vCarUv).rgb,mask=texture2D(carMask,vCarUv).rgb;
  diffuseColor.rgb=skin*mix(vec3(1.),vColor,mask.r);
  // Road dust along the sills.
  float dust=mask.r*smoothstep(.75,.15,vCarAt.y-.68)*.22;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.20,.165),dust);`)
      .replace('#include <specularmap_fragment>','float coat=max(mask.r*(1.-dust*2.),mask.g),specularStrength=mix(.02,1.,coat);')
      .replace('#include <emissivemap_fragment>',`
  // Lamp glass; the blend with the paint around it stays dark.
  bool red=skin.r>skin.b*2.&&skin.g<skin.r*.42;
  float lens=smoothstep(.12,.30,mask.b)*(1.-smoothstep(.05,.30,mask.r));
  totalEmissiveRadiance+=lens*skin*(red?.10+.9*vCar.y+4.5*vCar.x:.12+(mask.b>.6?7.:1.5)*vCar.y);`)
      .replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=vCar.z;reflectedLight.directDiffuse*=mix(1.,vCar.z,.35);')
      .replace('#include <opaque_fragment>',`
  vec3 nWorld=inverseTransformDirection(normal,viewMatrix),toEye=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
  float square=saturate(dot(nWorld,toEye)),fresnel=pow(1.-square,5.);
  bool metal=mask.g>.3&&mask.r<.3&&mask.b<.2&&dot(skin,vec3(.33))>.2;
  float share=metal?.62:coat*(.055+.945*fresnel);
  vec3 seen=surroundings(reflect(-toEye,nWorld),vCarAt);
  outgoingLight+=diffuseColor.rgb*vCar.z*lampsAt(vCarAt,nWorld);
  outgoingLight=mix(outgoingLight,seen*(metal?skin:vec3(1.)),share*mix(.35,1.,vCar.z));
  #include <opaque_fragment>
  gl_FragColor.a=2.;`)
  }
  m.customProgramCacheKey=()=>'cars'
  return m
}
function shadowOf(kind){
  const m=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{boxLow:{value:kind.low},boxSize:{value:kind.size}})
    shader.vertexShader='uniform vec3 boxLow,boxSize;\n'+shader.vertexShader.replace('#include <begin_vertex>','vec3 transformed=boxLow+position*boxSize;')
  }
  m.customProgramCacheKey=()=>'cars-shadow'
  return m
}
let paints=null

// Room for a number of fine and simple cars of each kind. Fill it anew for
// every frame: begin, add, finish. `kind` counts as in traffic.js.
const KIND={0:0,1:1,2:2,4:3}
export function fleet(scene,shadows,room){
  let batches=null
  const matrix=new T.Matrix4()
  function make(){
    paints||=data.kinds.map(k=>({paint:finish(k),shade:shadowOf(k)}))
    batches=data.kinds.map((kind,i)=>kind.lods.map((geometry,lod)=>{
      const n=room[lod]
      if(!n)return null
      const g=new T.InstancedBufferGeometry()
      for(const [name,a] of Object.entries(geometry.attributes))g.setAttribute(name,a)
      g.setIndex(geometry.index)
      const state=new T.InstancedBufferAttribute(new Float32Array(n*4),4).setUsage(T.DynamicDrawUsage)
      g.setAttribute('aState',state)
      const mesh=new T.InstancedMesh(g,paints[i].paint,n)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage)
      mesh.name='街道车辆 · '+kind.id;mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.count=0
      scene.add(mesh);shadows?.add(mesh,paints[i].shade)
      return Object.assign(mesh,{state,room:n})
    }))
  }
  const empty=()=>{for(const b of batches||[])for(const m of b)if(m)m.count=0}
  return {
    begin:empty,
    // Returns the placement matrix, or null if there is no room.
    add(kind,x,y,z,dx,dz,scale,colour,fine,spin=0,steer=0,brake=0,lamps=0){
      if(!data)return null
      if(!batches)make()
      const [near,far]=batches[KIND[kind]],m=fine&&near.count<near.room?near:far
      if(!m||m.count>=m.room)return null
      const i=m.count++
      matrix.set(dx*scale,0,-dz*scale,x, 0,scale,0,y, dz*scale,0,dx*scale,z, 0,0,0,1).toArray(m.instanceMatrix.array,i*16)
      colour.toArray(m.instanceColor.array,i*3)
      m.state.setXYZW(i,spin%6.2831853,steer,brake,lamps)
      return matrix
    },
    finish(){
      for(const b of batches||[])for(const m of b)if(m){
        m.visible=m.count>0
        if(m.count)for(const a of [m.instanceMatrix,m.instanceColor,m.state]){a.clearUpdateRanges();a.addUpdateRange(0,m.count*a.itemSize);a.needsUpdate=true}
      }
    },
    // Take the cars off the street, back on the map or in another year.
    rest(){empty();for(const b of batches||[])for(const m of b)if(m)m.visible=false},
    // [x, height] of the front and rear number plates.
    plates:kind=>data.kinds[KIND[kind]].plates,
  }
}
