// Free walking at street level. Walls come from the static town meshes: every
// near-vertical triangle that crosses knee or chest height becomes a short 2D
// segment, so landmarks, estates and ordinary houses all block the walker
// without a separate collision model. Ground is the flat town plane.
import * as T from 'three'
import {roadName} from './neighbourhood.js'
const {abs,min,max,hypot,sin,cos,atan2,floor,PI}=Math

export const EYE=1.62,RADIUS=.4,WALK=1.6,RUN=5.2
const BANDS=[.6,1.4],CELL=8
// Ground cover, roads, water and foliage never block the way.
const OPEN=new Set(['ground','base','garden','road','line','water','grass','paving','tree','grove','wood','park','pitch','lane','light','ice'])

// Index wall segments in 8 m cells. `meshes` are makeModel() results. The
// work is split into slices so a caller can spread it over several frames:
// wallBuilder(meshes) returns {cells, step(ms)}, where step() works for about `ms`
// milliseconds and returns true once every mesh is indexed.
const key=(x,z)=>(x+32768)*65536+z+32768
export function wallBuilder(meshes){
  const lists=new Map(),cells=new Map()
  const put=(ax,az,bx,bz)=>{
    const x0=floor(min(ax,bx)/CELL),x1=floor(max(ax,bx)/CELL)
    const z0=floor(min(az,bz)/CELL),z1=floor(max(az,bz)/CELL)
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
      const k=key(x,z)
      let list=lists.get(k)
      if(!list)lists.set(k,list=[])
      list.push(ax,az,bx,bz)
    }
  }
  const todo=meshes.filter(m=>!OPEN.has(m.kind)&&!m.name.startsWith('支路估绘'))
  let mesh=0,tri=0
  // Where the edge i→j crosses height h, as a point on the ground plane.
  let hx=0,hz=0,n=0,sx=0,sz=0
  const cross=(p,i,j,h)=>{
    const yi=p[i+1],yj=p[j+1]
    if((yi-h)*(yj-h)>0||yi===yj||n===2)return
    const s=(h-yi)/(yj-yi),x=p[i]+(p[j]-p[i])*s,z=p[i+2]+(p[j+2]-p[i+2])*s
    if(n++)sx=x,sz=z;else hx=x,hz=z
  }
  const step=(ms=Infinity)=>{
    const until=performance.now()+ms
    while(mesh<todo.length){
      const p=todo[mesh].pos,ind=todo[mesh].ind
      const stop=min(ind.length,tri+12000)
      for(;tri<stop;tri+=3){
        const a=ind[tri]*3,b=ind[tri+1]*3,c=ind[tri+2]*3
        const ay=p[a+1],by=p[b+1],cy=p[c+1]
        const lo=min(ay,by,cy),hi=max(ay,by,cy)
        if(hi<BANDS[0]||lo>BANDS[1])continue
        // Skip floors, roofs and gentle slopes: walls are near vertical.
        const ux=p[b]-p[a],uy=by-ay,uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=cy-ay,vz=p[c+2]-p[a+2]
        const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
        if(ny*ny>.25*(nx*nx+ny*ny+nz*nz))continue
        for(const h of BANDS){
          if(lo>h||hi<h)continue
          n=0;cross(p,a,b,h);cross(p,b,c,h);cross(p,c,a,h)
          if(n===2&&hypot(hx-sx,hz-sz)>.05)put(hx,hz,sx,sz)
        }
      }
      if(tri>=ind.length)mesh++,tri=0
      if(performance.now()>until)return false
    }
    if(lists.size){
      for(const [k,list] of lists)cells.set(k,Float32Array.from(list))
      lists.clear()
    }
    return true
  }
  return {cells,step}
}

// Build the whole index at once (tests, and walking before a slice finished).
export function wallIndex(meshes){
  const build=wallBuilder(meshes)
  build.step()
  return build.cells
}

function near(cells,x,z,reach,visit){
  const x0=floor((x-reach)/CELL),x1=floor((x+reach)/CELL),z0=floor((z-reach)/CELL),z1=floor((z+reach)/CELL)
  for(let u=x0;u<=x1;u++)for(let v=z0;v<=z1;v++){
    const list=cells.get(key(u,v))
    if(list)for(let k=0;k<list.length;k+=4)visit(list[k],list[k+1],list[k+2],list[k+3])
  }
}

// Move a circle from (x,z) by (dx,dz) and slide along walls. Returns [x,z].
export function collide(cells,x,z,dx,dz,radius=RADIUS){
  const steps=Math.ceil(hypot(dx,dz)/(radius*.5))||1
  for(let s=0;s<steps;s++){
    x+=dx/steps;z+=dz/steps
    for(let pass=0;pass<3;pass++){
      let moved=false
      near(cells,x,z,radius,(ax,az,bx,bz)=>{
        const ex=bx-ax,ez=bz-az,len=ex*ex+ez*ez
        const t=len?max(0,min(1,((x-ax)*ex+(z-az)*ez)/len)):0
        const cx=ax+ex*t,cz=az+ez*t,ox=x-cx,oz=z-cz,dist=hypot(ox,oz)
        if(dist>=radius)return
        // Exactly on a wall: push out along the wall's normal.
        const [nx,nz]=dist>1e-6?[ox/dist,oz/dist]:[-ez/Math.sqrt(len||1),ex/Math.sqrt(len||1)]
        x+=nx*(radius-dist);z+=nz*(radius-dist);moved=true
      })
      if(!moved)break
    }
  }
  return [x,z]
}

// Fraction (0–1) of the way from A to B before the first wall, for the
// third-person camera. 1 means the view is clear.
export function clearance(cells,ax,az,bx,bz){
  let best=1
  const dx=bx-ax,dz=bz-az
  near(cells,(ax+bx)/2,(az+bz)/2,hypot(dx,dz)/2+1,(px,pz,qx,qz)=>{
    const ex=qx-px,ez=qz-pz,den=dx*ez-dz*ex
    if(abs(den)<1e-9)return
    const t=((px-ax)*ez-(pz-az)*ex)/den,u=((px-ax)*dz-(pz-az)*dx)/den
    if(t>=0&&t<best&&u>=0&&u<=1)best=t
  })
  return best
}

// Closest point on the road network: [x, z, heading along the road, name, distance, width].
export function nearestRoad(d,x,z,named=false){
  let best=[x,z,0,'',Infinity,0]
  for(const [j,[,w,a]] of d.roads.entries()){
    const name=d.year>=2025?roadName(j):''
    if(named&&!name)continue
    for(let k=2;k<a.length;k+=2){
      const ex=a[k]-a[k-2],ez=a[k+1]-a[k-1],len=ex*ex+ez*ez
      if(!len)continue
      const t=max(0,min(1,((x-a[k-2])*ex+(z-a[k-1])*ez)/len))
      const cx=a[k-2]+ex*t,cz=a[k-1]+ez*t,dist=hypot(x-cx,z-cz)
      if(dist<best[4])best=[cx,cz,atan2(ex,-ez),name,dist,w]
    }
  }
  return best
}

// A simple stand-in figure for the third-person view, about 1.7 m tall.
function figure(){
  const body=new T.Group(),coat=new T.MeshLambertMaterial({color:0x2f5d73}),skin=new T.MeshLambertMaterial({color:0xe0b38f})
  const torso=new T.Mesh(new T.CapsuleGeometry(.2,.62,4,10),coat);torso.position.y=1.08
  const head=new T.Mesh(new T.SphereGeometry(.13,16,12),skin);head.position.y=1.6
  const legs=new T.Mesh(new T.CapsuleGeometry(.14,.55,4,8),new T.MeshLambertMaterial({color:0x27323a}));legs.position.y=.45
  for(const part of [torso,head,legs]){part.castShadow=true;body.add(part)}
  body.visible=false
  return body
}

// Camera, input and HUD for walking. `town()` returns the current town data,
// `walls(complete)` its wall index, which may still be filling in unless
// `complete` is set. `redraw()` asks for a frame; `exit()` leaves.
export function walker({stage,cam,controls,scene,town,walls,redraw,exit,mobile}){
  const el=id=>document.getElementById(id)
  const keys=new Set(),pointers=new Map(),stick={x:0,z:0,id:null}
  const avatar=figure();scene.add(avatar)
  let active=false,x=0,z=0,yaw=0,pitch=-.04,third=false,fov=68,bob=0,place='',checked=0
  function look(){
    const eye=new T.Vector3(x,EYE+(keys.size||stick.x||stick.z?sin(bob)*.035:0),z)
    const dir=new T.Vector3(sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch))
    avatar.visible=third;avatar.position.set(x,0,z);avatar.rotation.y=-yaw
    if(third){
      // Over the shoulder, pulled in when a wall is behind the walker.
      const back=4.2,bx=x-sin(yaw)*back,bz=z+cos(yaw)*back
      const room=clearance(walls(false),x,z,bx,bz)*back-.35
      const dist=max(.8,min(back,room))
      eye.set(x-sin(yaw)*dist,2.35+max(0,-pitch)*1.5,z+cos(yaw)*dist)
      dir.y=min(dir.y,.2)-.12
    }
    cam.position.copy(eye)
    controls.target.copy(eye).addScaledVector(dir,third?6:4)
    cam.lookAt(controls.target);cam.fov=fov;cam.updateProjectionMatrix()
  }
  function label(force=false){
    const now=performance.now()
    if(!force&&now-checked<600)return
    checked=now
    const [,,,name,dist]=nearestRoad(town(),x,z,true)
    const next=dist<45?name:''
    if(next!==place||force){place=next;el('walkPlace').textContent=place||'古镇镇'}
  }
  function update(dt){
    if(!active)return false
    let fx=(keys.has('w')||keys.has('arrowup')?1:0)-(keys.has('s')||keys.has('arrowdown')?1:0)
    let sx=(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0)
    fx+=-stick.z;sx+=stick.x
    const turn=(keys.has('e')?1:0)-(keys.has('q')?1:0)
    if(turn){yaw+=turn*dt*1.8}
    const amount=hypot(fx,sx)
    if(!amount&&!turn)return false
    if(amount){
      const run=keys.has('shift')||hypot(stick.x,stick.z)>.92
      const speed=(run?RUN:WALK)*min(1,amount)/amount*dt
      const dx=(sin(yaw)*fx+cos(yaw)*sx)*speed,dz=(-cos(yaw)*fx+sin(yaw)*sx)*speed
      ;[x,z]=collide(walls(true),x,z,dx,dz)
      bob+=dt*(run?13:8.5)
      label()
    }
    look();redraw()
    return true
  }
  function toggleView(){third=!third;el('walkView').textContent=third?'第一人称':'第三人称';look();redraw()}
  el('walkView').onclick=toggleView
  el('walkExit').onclick=()=>exit()
  // Drag anywhere to look around. The stick on touch screens moves.
  stage.addEventListener('pointerdown',e=>{
    if(!active)return
    stage.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
  })
  stage.addEventListener('pointermove',e=>{
    const p=pointers.get(e.pointerId)
    if(!active||!p)return
    const per=fov*PI/(180*innerHeight)
    yaw-=(e.clientX-p.x)*per;pitch=max(-1.2,min(1.2,pitch+(e.clientY-p.y)*per))
    p.x=e.clientX;p.y=e.clientY;look();redraw()
  })
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(ev,e=>pointers.delete(e.pointerId))
  stage.addEventListener('wheel',e=>{
    if(!active)return
    e.preventDefault();fov=max(35,min(90,fov*Math.exp(Math.max(-.2,Math.min(.2,e.deltaY*.001)))));look();redraw()
  },{passive:false})
  const pad=el('walkStick'),knob=pad.firstElementChild
  function steer(e){
    const r=pad.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,reach=r.width/2
    let dx=(e.clientX-cx)/reach,dy=(e.clientY-cy)/reach
    const len=hypot(dx,dy);if(len>1){dx/=len;dy/=len}
    stick.x=dx;stick.z=dy
    knob.style.transform='translate('+dx*reach*.6+'px,'+dy*reach*.6+'px)'
    redraw()
  }
  pad.addEventListener('pointerdown',e=>{e.stopPropagation();stick.id=e.pointerId;pad.setPointerCapture(e.pointerId);steer(e)})
  pad.addEventListener('pointermove',e=>{if(e.pointerId===stick.id)steer(e)})
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(ev,e=>{
    if(e.pointerId!==stick.id)return
    stick.id=null;stick.x=stick.z=0;knob.style.transform=''
  })
  addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
  addEventListener('blur',()=>keys.clear())
  return {
    get active(){return active},
    get moving(){return keys.size>0||stick.x!==0||stick.z!==0},
    get position(){return [x,z,yaw]},
    open(px,pz,heading=0){
      const [rx,rz,along,,,width]=nearestRoad(town(),px,pz)
      // Face along the road in the direction closest to the current view,
      // and stand near its edge, clear of any wall.
      const turn=a=>abs(atan2(sin(a-heading),cos(a-heading)))
      yaw=turn(along)<=turn(along+PI)?along:along+PI
      const side=max(0,width/2-1.2)
      ;[x,z]=collide(walls(false),rx+cos(yaw)*side,rz+sin(yaw)*side,0,0)
      active=true;pitch=-.04;controls.enabled=false
      document.body.classList.add('onWalk')
      label(true);look();redraw()
    },
    close(){
      if(!active)return
      active=false;keys.clear();pointers.clear();stick.x=stick.z=0;avatar.visible=false
      document.body.classList.remove('onWalk')
      cam.fov=38;cam.updateProjectionMatrix();controls.enabled=true
    },
    key(e){
      const k=e.key.toLowerCase()
      if(k==='escape')return exit()
      if(k==='v'){toggleView();return}
      if(['w','a','s','d','q','e','shift','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){
        e.preventDefault();keys.add(k);redraw()
      }
    },
    update,
    resize(){if(active)look()},
    mobile
  }
}
