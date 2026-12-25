// Shadows for things that move. The sun's shadow map covers the whole street
// and is costly to redraw, so the town is drawn into it only when the light
// or the view moves far. That picture is kept, and every frame people and
// cars are drawn over a fresh copy of it.
import * as T from 'three'

export function movingShadows(r,scene,sun,eye){
  const gl=r.getContext(),stage=new T.Scene(),casters=new Map()
  stage.matrixWorldAutoUpdate=false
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
    if(still)copy(kept,map);else{copy(map,kept);still=true}
    for(const [mesh,m] of casters){m.count=mesh.count;m.visible=mesh.count>0&&mesh.visible&&(!mesh.parent||mesh.parent.visible)}
    r.autoClear=false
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
    clear(){for(const mesh of [...casters.keys()])this.remove(mesh)},
    // Call before the frame is drawn: `fresh` when the town's shadows are redrawn.
    frame(active,fresh){on=active;if(fresh)still=false},
  }
}
