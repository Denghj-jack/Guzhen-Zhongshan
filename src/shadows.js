// Shadows for things that move. The sun's shadow map covers the whole street
// and is costly to redraw, so the town is drawn into it only when the light
// or the view moves far. That picture is kept, and every frame people and
// cars are drawn over a fresh copy of it. Trees near the walker (plants.js)
// belong to the kept picture.
import * as T from 'three'

// Smooth shadow edges: sixteen comparisons weighted by a cubic B-spline in
// place of three's evenly weighted ones, which leave steps close to the eye.
const chunk=T.ShaderChunk.shadowmap_pars_fragment,from=chunk.indexOf('#if defined( SHADOWMAP_TYPE_PCF )'),to=chunk.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )')
if(from>0&&to>from)T.ShaderChunk.shadowmap_pars_fragment=chunk.slice(0,from)+`#if defined( SHADOWMAP_TYPE_PCF )
      vec2 at=shadowCoord.xy*shadowMapSize-.5,corner=floor(at),f=at-corner,g=1.-f;
      vec4 wx=vec4(g.x*g.x*g.x,4.-6.*f.x*f.x+3.*f.x*f.x*f.x,4.-6.*g.x*g.x+3.*g.x*g.x*g.x,f.x*f.x*f.x)/6.;
      vec4 wy=vec4(g.y*g.y*g.y,4.-6.*f.y*f.y+3.*f.y*f.y*f.y,4.-6.*g.y*g.y+3.*g.y*g.y*g.y,f.y*f.y*f.y)/6.;
      shadow=0.;
      for(int j=0;j<4;j++)for(int i=0;i<4;i++)
        shadow+=wx[i]*wy[j]*texture2DCompare(shadowMap,(corner+vec2(float(i),float(j))-.5)/shadowMapSize,shadowCoord.z);
    `+chunk.slice(to)

export function movingShadows(r,scene,sun,eye){
  const gl=r.getContext(),stage=new T.Scene(),rooted=new T.Scene(),casters=new Map()
  stage.matrixWorldAutoUpdate=rooted.matrixWorldAutoUpdate=false
  let kept=null,still=false,on=false
  // Copy colour (packed depth) and depth between two targets of equal size.
  function copy(from,to){
    const a=r.properties.get(from).__webglFramebuffer,b=r.properties.get(to).__webglFramebuffer
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER,a);r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER,b)
    gl.disable(gl.SCISSOR_TEST)
    gl.blitFramebuffer(0,0,from.width,from.height,0,0,to.width,to.height,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST)
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER,null)
  }
  function draw(){
    const map=sun.shadow.map
    if(!map||!sun.castShadow)return
    const target=r.getRenderTarget(),clear=r.autoClear
    if(!kept||kept.width!==map.width){
      kept?.dispose()
      kept=new T.WebGLRenderTarget(map.width,map.height,{minFilter:T.NearestFilter,magFilter:T.NearestFilter})
      r.initRenderTarget(kept);still=false
    }
    r.autoClear=false
    if(still)copy(kept,map)
    else{
      r.setRenderTarget(map);r.render(rooted,sun.shadow.camera)
      copy(map,kept);still=true
    }
    for(const [mesh,m] of casters){m.count=mesh.count;m.visible=mesh.count>0&&mesh.visible&&(!mesh.parent||mesh.parent.visible)}
    r.setRenderTarget(map);r.render(stage,sun.shadow.camera)
    r.setRenderTarget(target);r.autoClear=clear
  }
  // three draws the sun's shadow map first, then opaque things in render
  // order, so an empty mesh at the front of the queue runs in between.
  const cue=new T.Mesh(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(new Float32Array(9),3)),
    new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,depthTest:false}))
  cue.frustumCulled=false;cue.renderOrder=-1000;cue.name='移动阴影'
  cue.onBeforeRender=(_,__,camera)=>{if(on&&camera===eye)draw()}
  scene.add(cue)
  const plain=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
  return {
    // `mesh` is an InstancedMesh; its shadow follows its instances and count.
    add(mesh,material=plain){
      const m=new T.InstancedMesh(mesh.geometry,material,0)
      m.instanceMatrix=mesh.instanceMatrix;m.frustumCulled=false
      casters.set(mesh,m);stage.add(m);return m
    },
    remove(mesh){const m=casters.get(mesh);if(m){stage.remove(m);casters.delete(mesh)}},
    // An InstancedMesh with a depth material, drawn with the town's shadows.
    keep(mesh){rooted.add(mesh)},
    // Call before the frame is drawn: `fresh` when the town's shadows are redrawn.
    frame(active,fresh){on=active;if(fresh)still=false},
  }
}
