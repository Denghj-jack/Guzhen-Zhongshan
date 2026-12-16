// Animated people for street level: the walker's own figure and the crowd.
// One merged mesh per person shape, drawn as a single InstancedMesh. Each
// vertex carries the joint it hangs from, and the vertex shader swings hips,
// knees, shoulders and elbows from a per-instance gait phase, so a crowd of a
// hundred costs one draw call. Model space: feet at y = 0, facing -Z.
import * as T from 'three'
const {PI}=Math

// Joint ids. Odd ids are on the left (+X), even ids on the right.
const BODY=0,THIGH=[1,2],SHIN=[3,4],ARM=[5,6],FOREARM=[7,8]
// Colour slots, filled per instance.
const SKIN=0,HAIR=1,TOP=2,BOTTOM=3,SHOE=4,SOLE=5,TRIM=6
export const HIP=.93,KNEE=.5,SHOULDER=1.41,ELBOW=1.13,HEIGHT=1.74

function parts(build){
  const pos=[],norm=[],joint=[],slot=[],index=[]
  const add=(geometry,{at=[0,0,0],scale=[1,1,1],turn=0,j=BODY,c=TOP})=>{
    const g=geometry
    g.scale(...scale)
    if(turn)g.rotateX(turn)
    g.translate(...at)
    const p=g.attributes.position,n=g.attributes.normal,base=pos.length/3
    for(let i=0;i<p.count;i++){
      pos.push(p.getX(i),p.getY(i),p.getZ(i));norm.push(n.getX(i),n.getY(i),n.getZ(i))
      joint.push(j);slot.push(c)
    }
    const ind=g.index?g.index.array:[...Array(p.count).keys()]
    for(const i of ind)index.push(base+i)
    g.dispose()
  }
  build(add)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(norm,3))
  g.setAttribute('joint',new T.Float32BufferAttribute(joint,1))
  g.setAttribute('slot',new T.Float32BufferAttribute(slot,1))
  g.setIndex(index)
  g.computeBoundingSphere()
  return g
}

// A tapered limb from y0 down to y1, centred on (x, z).
const limb=(r0,r1,y0,y1,seg=10)=>{
  const g=new T.CylinderGeometry(r0,r1,y0-y1,seg,2)
  g.translate(0,(y0+y1)/2,0)
  return g
}
const ball=(r,w=14,h=10,theta=PI)=>new T.SphereGeometry(r,w,h,0,PI*2,0,theta)

// About 1.74 m tall with adult proportions: a jacket or shirt, trousers or
// a skirt, trainers, and hair. `style` picks small variations in shape.
export function personGeometry(style=0){
  const skirt=style===2,long=style===1||style===2,cap=style===3
  return parts(add=>{
    for(const [k,side] of [[0,1],[1,-1]]){
      const x=side*.098
      // Trainers: a rounded sole and upper, toes forward.
      add(new T.BoxGeometry(.105,.075,.27,2,1,3),{at:[x,.038,-.045],j:SHIN[k],c:SHOE})
      add(ball(.055,10,6,PI/2),{at:[x,.075,-.12],scale:[1,.7,1.1],j:SHIN[k],c:SHOE})
      add(new T.BoxGeometry(.112,.022,.28),{at:[x,.011,-.045],j:SHIN[k],c:SOLE})
      // Shin with the trouser leg, knee joint, thigh.
      add(limb(.066,.052,KNEE,.08),{at:[x,0,0],j:SHIN[k],c:skirt?SKIN:BOTTOM})
      add(ball(.066,10,8),{at:[x,KNEE,0],j:SHIN[k],c:skirt?SKIN:BOTTOM})
      add(limb(.095,.07,HIP,KNEE),{at:[x,0,0],j:THIGH[k],c:skirt?SKIN:BOTTOM})
      // Upper arm in the sleeve, then forearm and hand.
      const ax=side*.235
      add(ball(.06,10,8),{at:[ax,SHOULDER,0],j:ARM[k],c:TOP})
      add(limb(.056,.047,SHOULDER,ELBOW),{at:[ax,0,0],j:ARM[k],c:TOP})
      add(limb(.046,.037,ELBOW,.87),{at:[ax,0,0],j:FOREARM[k],c:long?TOP:SKIN})
      add(ball(.046,8,6),{at:[ax,.85,-.005],scale:[.8,1.15,1],j:FOREARM[k],c:SKIN})
    }
    // Pelvis, waist and torso: wider at the shoulders, flattened front to back.
    add(limb(.165,.175,1.0,.86,14),{scale:[1,1,.68],c:BOTTOM})
    if(skirt)add(limb(.18,.25,.98,.62,16),{scale:[1,1,.8],c:BOTTOM})
    add(limb(.205,.165,1.43,.98,14),{scale:[1,1,.62],c:TOP})
    add(ball(.205,14,6,PI/2),{at:[0,1.43,0],scale:[1,.3,.62],c:TOP})
    // A zip or placket down the front and a collar.
    add(new T.BoxGeometry(.03,.4,.01),{at:[0,1.2,-.128],c:SOLE})
    add(limb(.07,.085,1.5,1.43,12),{c:style===1?TOP:SKIN})
    // Head with ears, nose and hair.
    add(ball(.104,16,12),{at:[0,1.61,0],scale:[.92,1.15,1.02],c:SKIN})
    add(ball(.028,6,4),{at:[0,1.6,-.105],scale:[.6,1,.9],c:SKIN})
    for(const side of [1,-1]){
      add(ball(.024,6,4),{at:[side*.096,1.61,.005],scale:[.5,1,.8],c:SKIN})
      // Eyes and brows, so faces read at street distance.
      add(ball(.014,8,6),{at:[side*.036,1.627,-.091],scale:[1.2,.8,.6],c:HAIR})
      add(new T.BoxGeometry(.04,.009,.012),{at:[side*.037,1.652,-.093],c:HAIR})
    }
    // Lips and chin shading.
    add(new T.BoxGeometry(.04,.008,.01),{at:[0,1.563,-.098],c:TRIM})
    if(cap){
      add(ball(.112,16,6,PI/2),{at:[0,1.655,.004],scale:[.98,.9,1.05],c:BOTTOM})
      add(new T.CylinderGeometry(.09,.09,.012,14,1,false,PI*.5,PI),{at:[0,1.665,-.09],scale:[1,1,.75],c:BOTTOM})
    }else if(skirt){
      add(ball(.116,16,10,PI*.62),{at:[0,1.63,.012],scale:[.98,1.12,1.06],c:HAIR})
      add(limb(.08,.06,1.66,1.38,10),{at:[0,0,.06],scale:[1,1,.55],c:HAIR})
    }else{
      add(ball(.112,16,8,PI*.48),{at:[0,1.648,.01],scale:[.97,1.1,1.05],c:HAIR})
      add(ball(.104,14,8,PI*.62),{at:[0,1.6,.03],scale:[.98,1.05,.9],turn:.9,c:HAIR})
    }
  })
}

// Swing the limbs in the vertex shader. aGait = (phase, stride 0–1, run 0–1,
// lean); aTop, aBottom, aSkin and aHair are the outfit colours.
const header=`
attribute float joint;
attribute float slot;
attribute vec4 aGait;
attribute vec3 aTop;
attribute vec3 aBottom;
attribute vec3 aSkin;
attribute vec3 aHair;
varying vec3 vTint;
mat3 bendX(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
void limbPose(float j,out mat3 upper,out mat3 lower,out vec3 pivot,out vec3 joint2,out float lowerPart){
  upper=mat3(1.);lower=mat3(1.);pivot=vec3(0.);joint2=vec3(0.);lowerPart=0.;
  if(j<.5)return;
  float left=mod(j,2.)>.5?1.:0.;
  float phase=aGait.x+(left>.5?0.:3.14159265);
  float stride=aGait.y,run=aGait.z;
  float x=(left>.5?1.:-1.);
  if(j<4.5){
    float swing=sin(phase)*stride*(.42+.36*run);
    float knee=-stride*(.18+.95*run)*max(0.,cos(phase-.35))-.04*stride;
    upper=bendX(swing);lower=bendX(knee);
    pivot=vec3(x*.098,${HIP},0.);joint2=vec3(x*.098,${KNEE},0.);
    lowerPart=j>2.5?1.:0.;
  }else{
    float swing=-sin(phase)*stride*(.38+.32*run);
    float elbow=.1+stride*(.12+.95*run)+max(0.,swing)*.4;
    upper=bendX(swing);lower=bendX(elbow);
    pivot=vec3(x*.235,${SHOULDER},0.);joint2=vec3(x*.235,${ELBOW},0.);
    lowerPart=j>6.5?1.:0.;
  }
}
`
const poseCode=(v,isNormal)=>`{
  mat3 upper,lower;vec3 pivot,joint2;float lowerPart;
  limbPose(joint,upper,lower,pivot,joint2,lowerPart);
  ${isNormal?`if(lowerPart>.5)${v}=lower*${v};${v}=upper*${v};`
    :`if(lowerPart>.5)${v}=lower*(${v}-joint2)+joint2;${v}=upper*(${v}-pivot)+pivot;`}
  // Lean into a run and bob with each step.
  float lean=aGait.w;
  ${isNormal?`${v}=bendX(-lean)*${v};`:`${v}=bendX(-lean)*${v};${v}.y+=abs(sin(aGait.x))*aGait.y*(.025+.035*aGait.z);`}
}`
function animate(material,tint){
  material.onBeforeCompile=shader=>{
    shader.vertexShader=header+shader.vertexShader
      .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n'+poseCode('objectNormal',true))
      .replace('#include <begin_vertex>','#include <begin_vertex>\n'+poseCode('transformed',false)+(tint?`
  vec3 shoe=mix(vec3(.08),vec3(.86),step(.45,fract(aTop.r*13.+aBottom.g*7.)));
  vTint=slot<.5?aSkin:slot<1.5?aHair:slot<2.5?aTop:slot<3.5?aBottom:slot<4.5?shoe:slot<5.5?vec3(.9):aSkin*.62;`:''))
    if(tint)shader.fragmentShader='varying vec3 vTint;\n'+shader.fragmentShader
      .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=vTint;')
  }
  material.customProgramCacheKey=()=>'person'+(tint?1:0)
  return material
}

const tops=[0x2b4c6f,0x8c2f2f,0xe8e4da,0x3f5f45,0x1d1f24,0xc58b3a,0x6b6f78,0x9ab4cc,0xd9a5b3,0x4a3b5c,0xf2f2ef,0x274d4a]
const bottoms=[0x1f2a3a,0x2d2f33,0x4b5563,0x6d5a45,0xc9c1b0,0x1b1b1d,0x35506e]
const skins=[0xf0c8a5,0xe2b08a,0xd09a72,0xb57f5a,0x8d5a3b]
const hairs=[0x16120f,0x231a14,0x3b2a1e,0x5a4030,0x777069,0x111111]
export const palette={tops,bottoms,skins,hairs}

// `capacity` people of one style. Call place(i, …) then finish(n).
export function crowdMesh(scene,capacity,style=0){
  const geometry=personGeometry(style)
  const inst=new T.InstancedBufferGeometry().copy(geometry)
  inst.instanceCount=0
  const attr=(name,size)=>{
    const a=new T.InstancedBufferAttribute(new Float32Array(capacity*size),size).setUsage(T.DynamicDrawUsage)
    inst.setAttribute(name,a);return a
  }
  const gait=attr('aGait',4),top=attr('aTop',3),bottom=attr('aBottom',3),skin=attr('aSkin',3),hair=attr('aHair',3)
  const material=animate(new T.MeshLambertMaterial({color:0xffffff}),true)
  const mesh=new T.InstancedMesh(inst,material,capacity)
  mesh.customDepthMaterial=animate(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}),false)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.castShadow=true;mesh.frustumCulled=false;mesh.count=0;mesh.name='行人'
  scene.add(mesh)
  const m=new T.Matrix4(),c=new T.Color()
  const colour=(a,i,hex)=>{c.setHex(hex).convertSRGBToLinear();a.setXYZ(i,c.r,c.g,c.b)}
  return {
    mesh,
    // look = [top, bottom, skin, hair] as hex colours.
    place(i,x,z,yaw,phase,stride,run,look,y=0){
      const s=look[4]||1
      m.makeRotationY(-yaw).scale(new T.Vector3(s,s,s)).setPosition(x,y,z)
      mesh.setMatrixAt(i,m)
      gait.setXYZW(i,phase,stride,run,run*.16+stride*.03)
      colour(top,i,look[0]);colour(bottom,i,look[1]);colour(skin,i,look[2]);colour(hair,i,look[3])
    },
    finish(n){
      mesh.count=n;mesh.visible=n>0
      for(const a of [mesh.instanceMatrix,gait,top,bottom,skin,hair])a.needsUpdate=true
    },
    dispose(){scene.remove(mesh);inst.dispose();material.dispose();mesh.customDepthMaterial.dispose()}
  }
}

// A random outfit from the palette.
export function outfit(random){
  const pick=a=>a[Math.floor(random()*a.length)]
  return [pick(tops),pick(bottoms),pick(skins),pick(hairs),.92+random()*.14]
}

// Advance a gait phase. Stride length is about 1.45 m walking and 2.7 m
// running, so feet do not slide at either speed.
export function stepPhase(phase,speed,dt){
  return phase+dt*speed/(1.45+1.25*runAmount(speed))*PI*2
}
export const runAmount=speed=>Math.max(0,Math.min(1,(speed-2)/2.6))
