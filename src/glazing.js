import * as T from 'three'
import {fronts,frontVertex,frontCode,frontShade} from './facade.js'

// Sky, street and an illustrative skyline sampled along the view reflection.
// No extra render pass. Keep railings, spandrels and stone out of the mask.
// Fronts near a walker are built up in detail by facade.js.
export function glazing(material,curtainWall){
  material.customProgramCacheKey=()=>curtainWall?'curtain':'window'
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,fronts)
    shader.vertexShader='varying float facadeHeight;\n'+frontVertex[0]+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nfacadeHeight = position.y;'+frontVertex[1])
    shader.fragmentShader='varying float facadeHeight;\n'+shader.fragmentShader
      .replace('void main() {',frontCode(curtainWall)+'\nvoid main() {')
      // Light first, colour afterwards.
      .replace('#include <color_fragment>','#include <color_fragment>\nvec3 picture=diffuseColor.rgb;diffuseColor.rgb=vec3(1.);')
      .replace('#include <opaque_fragment>',`
      outgoingLight = (reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)*picture+totalEmissiveRadiance;
      vec3 eye = normalize(vViewPosition);
      vec3 R = inverseTransformDirection(reflect(-eye,normal),viewMatrix);
      float edge = pow(1.0-clamp(dot(eye,normal),0.0,1.0),3.0);
      float blue = smoothstep(-.32,.6,R.y);
      float day = 1.0-step(.01,emissive.r);
      vec3 sky = mix(vec3(.88,.82,.68),vec3(.22,.56,.85),blue);
      float az = R.x*17.0+R.z*12.0;
      float tower = fract(sin(floor(az)*21.345)*813.52);
      float elevation = facadeHeight*.007+R.y;
      float built_ = smoothstep(tower*tower*.52-.08,tower*tower*.52+.015,elevation);
      vec3 env = mix(vec3(.105,.155,.18)*(.6+.35*tower),sky,built_);
      float sun = max(0.0,dot(R,normalize(vec3(-.87,1.05,.56))));
      env += vec3(1.,.89,.72)*(.22*pow(sun,12.)+1.1*pow(sun,96.));
      vec3 tint = mix(vec3(.4,.62,.75),vColor.rgb,.48);
      float reflection = emissiveColor.a*(${curtainWall?'.44':'.24'}+.42*edge);
      outgoingLight = mix(outgoingLight,env*tint,day*reflection)
                    + (1.0-day)*reflection*env*vec3(.04,.07,.14);
      ${frontShade}`)
  }
}

// Facade lettering remains attached to the architecture when map pins are off.
// The lettered signs are an interpretation, not replicas of shop logos.
export function signs(scene){
  // name, centre X/Y/Z, width, height, heading relative to south, backing
  const specs=[
    ['时代广场',-482.3,22.55,390.9,23,4,Math.PI+.603,'#724330'],
    ['银泉广场',-531.6,22,441,34,5,1.477,'#25424a'],
    ['银泉广场',-558,21.8,351.5,19,4,Math.PI-.34,'#25424a'],
    ['华艺广场',-28,37,1673.55,48,6,Math.PI/2-.366,'#554139'],
    ['古镇站',1618.94,23.54,2136.63,14,2.45,.367,'#234553'],
    ['利和中心',1330.8,289,1904.7,28,6,-.457,'#244356']
  ]
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=2048
  const c=canvas.getContext('2d'),geom=new T.BufferGeometry(),pos=[],uv=[],idx=[]
  c.textAlign='center';c.textBaseline='middle'
  for(const [i,[name,x,y,z,w,h,angle,back]] of specs.entries()){
    const row=208*i
    c.fillStyle=back;c.fillRect(0,row,1024,200)
    c.fillStyle='#eaba78';c.fillRect(0,row+6,1024,4);c.fillRect(0,row+190,1024,4)
    c.fillStyle='#fff4cd';c.font='bold 132px sans-serif'
    Array.from(name).forEach((ch,j)=>c.fillText(ch,512+(j-(name.length-1)/2)*199,row+106))
    const n=pos.length/3
    for(const [s,t] of [[0,0],[1,0],[1,1],[0,1]]){
      pos.push(x+(s-.5)*w*Math.cos(angle),y+(t-.5)*h,z-(s-.5)*w*Math.sin(angle))
      uv.push(s,1-(row+(1-t)*200)/2048)
    }
    idx.push(n,n+1,n+2,n,n+2,n+3)
  }
  geom.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geom.setIndex(idx)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const mesh=new T.Mesh(geom,new T.MeshBasicMaterial({map}))
  scene.add(mesh)
}
