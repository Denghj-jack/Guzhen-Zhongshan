// Use the same dated mosaic and georeferencing as the satellite view. Only
// modulate the underlying land, leaving roads, building facades and water
// untouched. Reduce the aerial contrast when the camera is near the ground.
import * as T from 'three'
import {ground,groundVertex,groundCode} from './pavement.js'
const mosaic={value:null},weight={value:0}
export function landCover(uri,render){
  mosaic.value?.dispose()
  weight.value=0
  const t=new T.TextureLoader().load(uri,()=>{
    if(t===mosaic.value){weight.value=1;render()}
  })
  t.colorSpace=T.SRGBColorSpace
  mosaic.value=t
}
export function landMaterial(params){
  const m=new T.MeshLambertMaterial(params)
  m.onBeforeCompile=s=>{
    s.uniforms.coverMap=mosaic
    s.uniforms.coverWeight=weight
    Object.assign(s.uniforms,ground)
    s.vertexShader=groundVertex(s.vertexShader)
    s.fragmentShader='uniform sampler2D coverMap;uniform float coverWeight;\n'+groundCode.ground[0]+
      s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        if(groundAt.y>=0. && groundAt.y<.33){
          vec2 uv=vec2((groundAt.x+3800.)/7600.,(6200.-groundAt.z)/13600.);
          vec3 px=texture2D(coverMap,uv).rgb;
          float dist=length(vViewPosition);
          float mixRatio=.30+.43*smoothstep(80.,1240.,dist);
          float green=smoothstep(.006,.04,px.g-.54*px.r-.46*px.b);
          vec3 base=mix(vec3(.11,.104,.088),vec3(.052,.12,.054),green);
          vec3 aerial=clamp(px*.85+base,vec3(.04),vec3(.77));
          diffuseColor.rgb=mix(diffuseColor.rgb,aerial,coverWeight*mixRatio);
        }
        `+groundCode.ground[1])
  }
  return m
}
