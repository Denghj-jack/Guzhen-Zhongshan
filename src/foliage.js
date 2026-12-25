import * as T from 'three'

// Cards within .z metres of (.x, .y) are hidden: modelled trees stand there.
export const cleared={value:new T.Vector3()}
const hide=shader=>{
  shader.uniforms.cleared=cleared
  shader.vertexShader='attribute vec2 root;\nuniform vec3 cleared;\n'+shader.vertexShader.replace('#include <project_vertex>',
    '#include <project_vertex>\nif(cleared.z>0.&&distance(root,cleared.xy)<cleared.z)gl_Position=vec4(2.,2.,2.,1.);')
}

// A small, deterministic atlas of branch silhouettes. Horizontal crowns
// retain volume from above, crossed elevations keep the footway visible.
export function greenery(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const c=canvas.getContext('2d')
  let state=93
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  const {cos,sin,PI}=Math
  for(let k=0;k<16;k++){
    c.save()
    c.translate(k%4*256,(k>>2)*256)
    c.beginPath();c.rect(2,2,252,252);c.clip()
    const clusters=[]
    if(k<12){
      c.strokeStyle='#76583f';c.lineCap='round'
      const fork=(x,y,ang,len,width,depth)=>{
        const u=x+cos(ang)*len,v=y+sin(ang)*len
        c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
        if(depth<=1&&v<166)clusters.push([u,v,15+random()*20])
        if(depth)for(const d of [-1,1])fork(u,v,ang+d*(.25+.68*random()),len*(.51+.21*random()),width*.69,depth-1)
      }
      fork(128,255,-PI/2,83,8,4)
      for(let j=0;j<8;j++){
        const s=j%2===0?1:-1
        fork(128,184-j*7,-PI/2+s*(.21+random()*.91),45+22*random(),3.4,3)
      }
      for(let j=0;j<23;j++)clusters.push([116+random()*23+65*cos(j*2.4),89+58*sin(j*2.4),15+random()*22])
    }else{
      for(let j=0;j<83;j++)clusters.push([128+10*Math.sqrt(j)*cos(j*2.4),128+10*Math.sqrt(j)*sin(j*2.4),20+random()*15])
    }
    const shade=(l)=>'rgb('+Math.round(186*l)+','+Math.round(224*l)+','+Math.round(177*l)+')'
    clusters.sort((a,b)=>b[1]-a[1])
    for(const [x,y,r] of clusters){
      const light=.47+random()*.32+.45*(1-y/200)
      c.beginPath();c.fillStyle=shade(light*.66)
      c.arc(x,y,r*.74,0,2*PI);c.fill()
      for(let j=0;j<51;j++){
        const phi=random()*PI*2,q=Math.sqrt(random())*r,dx=q*cos(phi),dy=q*sin(phi)
        c.fillStyle=shade(light*(.72+random()*.44-.38*dy/r))
        c.beginPath()
        c.ellipse(x+dx,y+dy,1.1+random()*3.5,1.6+random()*4,phi+.7,0,PI*2)
        c.fill()
      }
    }
    c.restore()
  }
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  const m=new T.MeshLambertMaterial({map:tex,alphaTest:.4,alphaToCoverage:true,vertexColors:true,side:T.DoubleSide})
  m.onBeforeCompile=hide
  return m
}

// The same cards in the sun's shadow map.
export function greeneryShadow(){
  const m=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  m.onBeforeCompile=hide
  return m
}
