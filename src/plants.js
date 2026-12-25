// Street trees, palms, shrubs and hedges modelled in Blender
// (src/plants/build.py). The town keeps its light card trees on the map and
// in the distance. Around somebody at street level they give way to these
// models: fine ones close by, simpler ones further off.
import * as T from 'three'
import {gunzipSync,strFromU8} from 'fflate'
const {floor,hypot,sin,cos,min,PI}=Math
let data=null,loading=null
export function loadPlants(source,done){
  loading||=fetch(source['plants.bin'])
    .then(r=>{if(!r.ok)throw Error('Plants download failed: '+r.status);return r.arrayBuffer()})
    .then(b=>{data=unpack(gunzipSync(new Uint8Array(b)),source,done);done()})
  return loading
}

function unpack(bytes,source,done){
  const buffer=bytes.slice().buffer,size=new DataView(buffer).getUint32(0,true)
  const head=JSON.parse(strFromU8(new Uint8Array(buffer,4,size))),base=4+size,[W,H]=head.size
  const map=new T.TextureLoader().load(source['plants.webp'],done)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;map.flipY=false
  const kinds=head.kinds.map(k=>{
    const [x,y,w,h]=head.tiles[k.bark]
    return {...k,low:new T.Vector3().fromArray(k.lo),size:new T.Vector3().fromArray(k.hi).sub(new T.Vector3().fromArray(k.lo)),
      tile:new T.Vector4(x/W,y/H,w/W,h/H),lods:k.lods.map(l=>{
        const n=l.count,raw=new DataView(buffer,base+l.verts,n*16)
        const pos=new Uint16Array(n*3),wear=new Uint8Array(n*3),norm=new Int8Array(n*3),uv=new Uint16Array(n*2)
        for(let i=0;i<n;i++){
          const o=i*16
          for(let c=0;c<3;c++){pos[i*3+c]=raw.getUint16(o+c*2,true);norm[i*3+c]=raw.getInt8(o+8+c)}
          wear[i*3]=raw.getUint8(o+6);wear[i*3+1]=raw.getUint8(o+7);wear[i*3+2]=raw.getInt8(o+11)
          uv[i*2]=raw.getUint16(o+12,true);uv[i*2+1]=raw.getUint16(o+14,true)
        }
        const g=new T.BufferGeometry()
        g.setAttribute('position',new T.BufferAttribute(pos,3,true))
        g.setAttribute('normal',new T.BufferAttribute(norm,3,true))
        g.setAttribute('uv',new T.BufferAttribute(uv,2,true))
        g.setAttribute('wear',new T.BufferAttribute(wear,3))
        g.setIndex(new T.BufferAttribute(new Uint16Array(buffer.slice(base+l.index,base+l.index+l.tris*6)),1))
        return g
      })}
  })
  return {kinds,map}
}

const clock={value:0},gust={value:1}
const move=`
attribute vec3 wear;
uniform vec3 boxLow,boxSize;
uniform float clock,gust;
varying vec2 vLeafUv;
varying vec3 vWear;
`
const place=`vec3 transformed=boxLow+position*boxSize;
  vLeafUv=uv;vWear=vec3(wear.x/255.,wear.y/255.,wear.z);
  #ifdef USE_INSTANCING
  {
    // Slow sway of the whole crown and a quicker flutter of the leaves.
    vec2 at=instanceMatrix[3].xz;
    float s=vWear.y*gust,p=dot(at,vec2(.07,.05))+clock*1.1;
    float f=clock*4.3+dot(transformed,vec3(23.,17.,19.))+at.x;
    transformed.xz+=vec2(sin(p)+.4*sin(p*2.3+1.),cos(p*.83)+.4*sin(p*1.9))*.012*s;
    transformed+=vec3(sin(f),cos(f*1.3),sin(f*.8+2.))*.0035*s*step(.5,vWear.z);
  }
  #endif`
const pick=`
uniform sampler2D leaves;
uniform vec4 bark;
varying vec2 vLeafUv;
varying vec3 vWear;
vec4 plantColour(){
  if(vWear.z>.5&&vWear.z<1.5)return texture2D(leaves,vLeafUv);
  if(vWear.z>2.5)return vec4(.030,.055,.012,1.);
  // Bark repeats inside its own part of the picture.
  vec2 t=vLeafUv*8.,q=fract(t)*.98+.01;
  vec4 c=textureGrad(leaves,bark.xy+q*bark.zw,dFdx(t)*bark.zw,dFdy(t)*bark.zw);
  if(vWear.z>1.5)c.rgb=vec3(.13,.22,.055)*(.7+c.g);
  return vec4(c.rgb,1.);
}
`
function foliage(kind){
  const m=new T.MeshLambertMaterial({side:T.DoubleSide,alphaTest:.4,alphaToCoverage:true})
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{boxLow:{value:kind.low},boxSize:{value:kind.size},clock,gust,leaves:{value:data.map},bark:{value:kind.tile}})
    shader.vertexShader=move+'attribute vec3 aTint;\nvarying vec3 vTint;\n'+shader.vertexShader.replace('#include <begin_vertex>',place+'\n  vTint=aTint;')
    shader.fragmentShader=pick+'varying vec3 vTint;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
  vec4 leaf=plantColour();
  bool green=vWear.z>.5;
  diffuseColor=vec4(leaf.rgb*(green?vTint:vec3(1.)),leaf.a);`)
      // Leaves keep the crown's round normal on both sides of the card.
      .replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')
      .replace('#include <lights_lambert_pars_fragment>',T.ShaderChunk.lights_lambert_pars_fragment.replace(
        /void RE_Direct_Lambert\([\s\S]*?\n\}/,`void RE_Direct_Lambert(const in IncidentLight directLight,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in LambertMaterial material,inout ReflectedLight reflectedLight){
  float dotNL=dot(geometryNormal,directLight.direction);
  float leafy=step(.5,vWear.z);
  float front=mix(saturate(dotNL),saturate(dotNL*.72+.28),leafy);
  reflectedLight.directDiffuse+=front*mix(1.,vWear.x,.55)*directLight.color*BRDF_Lambert(material.diffuseColor);
  // Sunlight shining through the leaves towards the eye.
  float through=pow(saturate(dot(geometryViewDir,-directLight.direction)*.5+.5),3.)*saturate(.55-dotNL*.5);
  reflectedLight.directDiffuse+=leafy*through*vWear.x*directLight.color*BRDF_Lambert(material.diffuseColor)*vec3(1.75,1.7,.55);
}`))
      .replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=vWear.x;')
  }
  m.customProgramCacheKey=()=>'plants'
  return m
}
function shadowOf(kind){
  const m=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{boxLow:{value:kind.low},boxSize:{value:kind.size},clock,gust,leaves:{value:data.map},bark:{value:kind.tile}})
    shader.vertexShader=move+shader.vertexShader.replace('#include <begin_vertex>',place)
    shader.fragmentShader=pick+shader.fragmentShader.replace('#include <map_fragment>','if(plantColour().a<.45)discard;')
  }
  m.customProgramCacheKey=()=>'plants-shadow'
  return m
}

// The trees of one town. `shadows` draws their shade with the town's.
export function garden(scene,shadows,cards){
  const CELL=32,cells=new Map(),matrix=new T.Matrix4(),group=new T.Group(),ball=new T.Sphere(new T.Vector3(),1)
  const frustum=new T.Frustum(),both=new T.Matrix4()
  group.name='街道树木';group.visible=false;scene.add(group)
  let batches=null,items=[],trunks=[],centre=null,simple=[],shown=false
  const put=(k,x,y,z,h,w,d,turn,seed)=>{
    const key=floor(x/CELL)+','+floor(z/CELL)
    if(!cells.has(key))cells.set(key,[])
    cells.get(key).push({k,x,y,z,h,w:w||h,d:d||h,turn,seed})
  }
  function make(){
    const limit=[90,90,90,90,60,260,260]
    batches=data.kinds.map((kind,k)=>{
      const material=foliage(kind),depth=shadowOf(kind)
      const batch=(geometry,m,n)=>{
        const g=new T.InstancedBufferGeometry()
        for(const [name,a] of Object.entries(geometry.attributes))g.setAttribute(name,a)
        g.setIndex(geometry.index)
        const tint=new T.InstancedBufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage)
        g.setAttribute('aTint',tint)
        const mesh=new T.InstancedMesh(g,m,n)
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.count=0;mesh.name=kind.id
        return Object.assign(mesh,{tint,room:n})
      }
      const near=batch(kind.lods[0],material,limit[k]),far=batch(kind.lods[1],material,limit[k]*6),shade=batch(kind.lods[1],depth,limit[k]*6)
      group.add(near,far);shadows.keep(shade)
      return {near,far,shade}
    })
  }
  const set=(mesh,p)=>{
    const i=mesh.count
    if(i>=mesh.room)return
    mesh.count++
    const c=cos(p.turn),s=sin(p.turn)
    matrix.set(c*p.w,0,-s*p.d,p.x, 0,p.h,0,p.y, s*p.w,0,c*p.d,p.z, 0,0,0,1).toArray(mesh.instanceMatrix.array,i*16)
    const a=.5+.5*sin(p.seed*12.9898),b=.5+.5*sin(p.seed*78.233+1.7),l=.80+.38*a
    mesh.tint.setXYZ(i,l*(.92+.24*b),l,l*(.95-.1*b))
  }
  const send=mesh=>{
    mesh.visible=mesh.count>0
    for(const a of [mesh.instanceMatrix,mesh.tint]){a.clearUpdateRanges();a.addUpdateRange(0,mesh.count*a.itemSize);a.needsUpdate=true}
  }
  return {
    // Trunks near the player, as [x, z, radius].
    get trunks(){return trunks},
    // Take over from the simple plants of a new town. `meshes` are the
    // results of makeModel, `drawn` finds the scene object of one of them.
    plant(meshes,drawn){
      cells.clear();centre=null;simple=[]
      for(const m of meshes){
        if(m.plants){
          simple.push(drawn(m))
          const a=m.plants
          for(let i=0;i<a.length;i+=8)put(a[i],a[i+1],a[i+2],a[i+3],a[i+4],a[i+5],a[i+6],a[i+7],i)
        }
        if(m.grown)for(let a=m.grown,i=0;i<a.length;i+=5){
          const [x,y,z,h,seed]=a.slice(i,i+5)
          if(y>2)continue   // roof gardens keep their cards
          if(h<2.3)put(5,x,y,z,h*.8,h*.95,h*.95,seed,seed)
          else put([0,3,2,1,3][seed%5],x,y,z,h,0,0,seed*2.4,seed)
        }
      }
      if(shown)for(const m of simple)if(m)m.visible=false
    },
    // Choose the plants within `range` of (x, z). Returns true when the set
    // changed, so that the caller can refresh the shadows.
    around(x,z,range){
      if(!data)return false
      if(!batches)make()
      if(!shown){shown=true;group.visible=true;for(const m of simple)if(m)m.visible=false}
      if(centre&&centre.range===range&&hypot(x-centre.x,z-centre.z)<range*.16)return false
      centre={x,z,range};items=[];trunks=[]
      cards.value.set(x,z,range)
      const n=Math.ceil(range/CELL),cx=floor(x/CELL),cz=floor(z/CELL)
      for(let u=cx-n;u<=cx+n;u++)for(let v=cz-n;v<=cz+n;v++)for(const p of cells.get(u+','+v)||[]){
        if(hypot(p.x-x,p.z-z)>=range)continue
        items.push(p)
        if(p.k<5)trunks.push([p.x,p.z,p.h*.028])
      }
      for(const b of batches)b.shade.count=0
      for(const p of items)set(batches[p.k].shade,p)
      for(const b of batches)send(b.shade)
      return true
    },
    // Each frame: draw what the camera sees, fine models within `detail`.
    draw(cam,detail,t,wind){
      if(!shown||!batches)return
      clock.value=t;gust.value=wind
      frustum.setFromProjectionMatrix(both.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
      for(const b of batches)b.near.count=b.far.count=0
      for(const p of items){
        ball.center.set(p.x,p.y+p.h*.55,p.z);ball.radius=p.h*.75+p.w*.2
        if(!frustum.intersectsSphere(ball))continue
        const b=batches[p.k],close=hypot(p.x-cam.position.x,p.z-cam.position.z)<detail*(p.k>4?.6:1)
        set(close&&b.near.count<b.near.room?b.near:b.far,p)
      }
      for(const b of batches){send(b.near);send(b.far)}
    },
    // Back to the map: the card trees return.
    rest(){
      if(!shown)return
      shown=false;group.visible=false;centre=null;items=[];trunks=[]
      cards.value.set(0,0,0)
      for(const m of simple)if(m)m.visible=true
      for(const b of batches)b.shade.count=0
    },
  }
}
