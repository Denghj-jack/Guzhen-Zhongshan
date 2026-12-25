// Street level: walk the town on foot or drive it, in first or third person.
// The camera, keyboard, touch stick and walk HUD all live here; walls, floors
// and the cars around come from the caller.
//
// Options:
//   town()            current town data
//   walls(complete)   wall cells (still filling in unless `complete`)
//   floors()          floor index, or null until the wall index is complete
//   ready()           true once walls and floors are complete
//   others()          traffic near the player as [x, z, dx, dz, speed]
//   redraw()          ask for a frame
//   exit()            leave street level
//   step(kind,amount) sound cues: 'foot' for each footstep, 'hit' for a crash
//   shadows           moving shadow casters (shadows.js)
//   posts             [x, z, r] of trees and lamps in the way
//   dark()            true when cars need their lamps
import * as T from 'three'
import {EYE,RADIUS,WALK,RUN,collide,clearance,nearestRoad,floorAt} from './walk.js'
import {troupe,heroLook,peopleReady,rowAt} from './people.js'
import {car as carState,carModel} from './drive.js'
import {onFootway} from './crowd.js'
const {abs,min,max,hypot,sin,cos,atan2,PI}=Math
// How much of the pace is running: 0 at a walk, 1 at full speed.
const runAmount=speed=>max(0,min(1,(speed-2)/2.6))
const turnTo=(from,to)=>atan2(sin(to-from),cos(to-from))

export function walker({stage,cam,controls,scene,town,walls,floors,ready,others,redraw,exit,mobile,step,shadows,posts=()=>[],dark=()=>false}){
  const el=id=>document.getElementById(id)
  const keys=new Set(),pointers=new Map(),stick={x:0,z:0,id:null}
  let avatar=null
  const body=carModel(scene,shadows),drive=carState()
  // Third person by default, so the walker and the car are in view.
  const views={foot:true,car:true}
  let active=false,x=0,z=0,y=.65,eyeY=.65,yaw=0,pitch=-.04,fov=58,phase=0,pace=0,facing=0,clock=0,reach=3.1
  let place='',checked=0,mode='foot',parked=false,settled=false,look=0,chase=0,roadCheck=0,wantCar=false,stay=false
  const eye=new T.Vector3(),dir=new T.Vector3()
  const pick=(foot,car)=>mode==='car'?car:foot
  function camera(dt=0){
    if(mode==='car'){
      // Chase camera that swings round behind the car, or the driver's seat.
      const ease=1-Math.exp(-dt*3.2)
      chase+=atan2(sin(drive.yaw-chase),cos(drive.yaw-chase))*(dt?ease:1)
      const heading=chase+look,fx=sin(heading),fz=-cos(heading)
      if(views[mode]){
        const back=7.4,room=clearance(walls(false),drive.x,drive.z,drive.x-fx*back,drive.z-fz*back)*back-.5
        const dist=max(2.6,min(back,room))
        eye.set(drive.x-fx*dist,drive.y+2.55+max(0,-pitch)*2,drive.z-fz*dist)
        dir.set(fx,-.17+pitch*.5,fz).normalize()
        controls.target.copy(eye).addScaledVector(dir,9)
      }else{
        const sx=cos(drive.yaw),sz=sin(drive.yaw)
        eye.set(drive.x-sx*.36+sin(drive.yaw)*.15,drive.y+1.2,drive.z-sz*.36-cos(drive.yaw)*.15)
        dir.set(sin(drive.yaw+look)*cos(pitch),sin(pitch)-.03,-cos(drive.yaw+look)*cos(pitch))
        controls.target.copy(eye).addScaledVector(dir,6)
      }
    }else{
      eyeY+=(y-eyeY)*(dt?min(1,dt*9):1)
      const run=runAmount(pace),bob=abs(sin(phase*PI*2))*min(1,pace)
      eye.set(x,eyeY+EYE+(views.foot?0:bob*(.025+.03*run)),z)
      dir.set(sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch))
      if(views[mode]){
        // Orbit a point beside the walker's shoulder. The camera comes closer
        // when a wall or the ground is in the way, and drops back in a run.
        const want=3.1+.7*run,side=.42
        const px=x+cos(yaw)*side,pz=z+sin(yaw)*side,py=eyeY+1.5
        const room=clearance(walls(false),x,z,px-dir.x*want,pz-dir.z*want)*want-.3
        let dist=max(.7,min(want,room))
        if(dir.y>0)dist=min(dist,1.25/max(.01,dir.y))
        reach+=(dist-reach)*(dt&&dist>reach?min(1,dt*3):1)
        eye.set(px-dir.x*reach,py-dir.y*reach+bob*.012,pz-dir.z*reach)
      }
      controls.target.copy(eye).addScaledVector(dir,views.foot?6:4)
    }
    cam.position.copy(eye)
    cam.lookAt(controls.target);cam.fov=mode==='car'&&views.car?min(80,fov+abs(drive.v)*.4):fov;cam.updateProjectionMatrix()
  }
  // Draw the walker: standing, walking and running are motion capture, blended
  // by pace and kept in step.
  function figure(dt){
    // From the driver's seat the body would block the view, so hide it.
    if(active&&(mode==='car'?views.car:parked))body.draw(drive,mode==='car'&&dark())
    else body.hide()
    if(!avatar&&peopleReady())avatar=troupe(scene,shadows,1,['hero'])
    if(!avatar)return
    clock+=dt
    const {index,walk,run,idle}=avatar.kinds[0],quick=runAmount(pace),slow=min(1,pace/.9)
    avatar.begin(cam.position)
    if(active&&mode==='foot'&&views.foot){
      const still=rowAt(idle,clock/idle.seconds)
      if(quick>0)avatar.add(index,x,y,z,facing,1,heroLook,rowAt(walk,phase),rowAt(run,phase),quick)
      else avatar.add(index,x,y,z,facing,1,heroLook,rowAt(walk,phase),still,1-slow)
    }
    avatar.finish()
  }
  function label(force=false){
    const now=performance.now()
    if(!force&&now-checked<600)return
    checked=now
    const px=pick(x,drive.x),pz=pick(z,drive.z)
    if(!ready()){el('walkPlace').textContent='街道加载中…';place='';return}
    const d=town(),[,,,name,dist]=nearestRoad(d,px,pz,true)
    const next=d.year>=2025&&dist<45?name:''
    if(next!==place||force||el('walkPlace').textContent==='街道加载中…'){place=next;el('walkPlace').textContent=place||'古镇镇'}
  }
  // Stand on the pavement beside the road where there is room, else at the
  // road's edge.
  function settle(){
    const d=town(),[rx,rz,along,,,width]=nearestRoad(d,x,z)
    const cells=walls(false),f=floors()
    const trees=posts()
    for(const side of [width/2+1.6,width/2+3.4,width/2+.9,max(0,width/2-1.2)]){
      for(const s of [1,-1]){
        const px=rx+cos(along)*side*s,pz=rz+sin(along)*side*s
        const [cx,cz]=collide(cells,px,pz,0,0,RADIUS+.1)
        if(hypot(cx-px,cz-pz)<.01&&(side<width/2||onFootway(d,px,pz,along,s))&&!trees.some(([u,v,r])=>hypot(u-px,v-pz)<r+1.2)){x=px;z=pz;y=eyeY=f?floorAt(f,x,z,2.2,.65):.65;return}
      }
    }
  }
  // Where the street ends at a wall just ahead, look the other way, or start
  // from a more open street nearby.
  function faceOpen(){
    const ahead=a=>clearance(walls(false),x,z,x+sin(a)*40,z-cos(a)*40)
    const turn=()=>{const room=ahead(yaw);if(room<.5&&ahead(yaw+PI)>room+.1){yaw+=PI;return ahead(yaw)}return room}
    const from=[x,z,y,yaw]
    let best=turn(),pick=[x,z,y,yaw]
    for(let i=0;best<.45&&i<24;i++){
      const r=40+40*Math.floor(i/8),a=i*PI/4+r
      x=from[0]+sin(a)*r;z=from[1]+cos(a)*r
      const along=nearestRoad(town(),x,z)[2]
      yaw=cos(along-from[3])>0?along:along+PI
      settle()
      const room=turn()
      if(room>best+.1){best=room;pick=[x,z,y,yaw]}
    }
    ;[x,z,y,yaw]=pick;eyeY=y;facing=yaw
  }
  function onFoot(dt){
    let fx=(keys.has('w')||keys.has('arrowup')?1:0)-(keys.has('s')||keys.has('arrowdown')?1:0)
    let sx=(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0)
    fx+=-stick.z;sx+=stick.x
    const turn=(keys.has('e')?1:0)-(keys.has('q')?1:0)
    if(turn)yaw+=turn*dt*1.8
    const amount=min(1,hypot(fx,sx))
    const run=keys.has('shift')||hypot(stick.x,stick.z)>.92
    const target=amount?(run?RUN:WALK)*amount:0
    pace+=(target-pace)*min(1,dt*(target>pace?5:8))
    if(amount)facing+=turnTo(facing,yaw+atan2(sx,fx))*min(1,dt*9)
    if(pace<.05&&!amount){pace=0;return true}
    const n=hypot(fx,sx)||1,speed=pace*dt
    const dx=(sin(yaw)*fx+cos(yaw)*sx)/n*speed,dz=(-cos(yaw)*fx+sin(yaw)*sx)/n*speed
    let [nx,nz]=collide(walls(true),x,z,dx,dz)
    // Cars, including the parked one, are solid too.
    for(const [ox,oz,odx,odz] of obstacles())for(const k of [-1.3,1.3]){
      const ex=nx-(ox+odx*k),ez=nz-(oz+odz*k),dd=hypot(ex,ez)
      if(dd<RADIUS+.95&&dd>1e-4){nx+=ex/dd*(RADIUS+.95-dd);nz+=ez/dd*(RADIUS+.95-dd)}
    }
    for(const [ox,oz,r] of posts()){
      const ex=nx-ox,ez=nz-oz,dd=hypot(ex,ez)
      if(dd<RADIUS+r&&dd>1e-4){nx+=ex/dd*(RADIUS+r-dd);nz+=ez/dd*(RADIUS+r-dd)}
    }
    // Step up kerbs and plinths up to 45 cm; anything higher is a wall.
    const f=floors(),ground=f?floorAt(f,nx,nz,y+.45,null):y
    if(ground===null){return true}
    x=nx;z=nz;y=ground
    // One cycle is two steps; feet land at the half and the whole.
    const before=Math.floor(phase*2),gait=avatar?.kinds[0],quick=runAmount(pace)
    phase+=dt*pace/(gait?gait.walk.stride+(gait.run.stride-gait.walk.stride)*quick:1.45+1.25*quick)
    if(Math.floor(phase*2)!==before)step?.('foot',quick)
    label()
    return true
  }
  function obstacles(){
    const list=others()
    return parked&&mode==='foot'?list.concat([[drive.x,drive.z,sin(drive.yaw),-cos(drive.yaw),0]]):list
  }
  function inCar(dt){
    const throttle=(keys.has('w')||keys.has('arrowup')?1:0)-(keys.has('s')||keys.has('arrowdown')?1:0)-stick.z
    const steer=(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0)+stick.x
    const now=performance.now()
    if(now-roadCheck>300){
      roadCheck=now
      const [,,,,dist,width]=nearestRoad(town(),drive.x,drive.z)
      drive.onRoad=dist<width/2+1.5
    }
    const hit=drive.step(dt,{throttle:max(-1,min(1,throttle)),steer:max(-1,min(1,steer)),brake:keys.has(' ')},walls(true),floors(),others())
    if(hit>2)step?.('hit',hit)
    look*=1-min(1,dt*(pointers.size?0:2.5))
    el('walkSpeed').textContent=drive.kmh+' km/h'
    label()
    return true
  }
  function update(dt){
    if(!active)return false
    if(!ready()){label();return false}
    if(!settled){settled=true;if(mode==='foot'&&!stay){settle();faceOpen()}else if(stay)y=eyeY=floorAt(floors(),x,z,2.2,.65);label(true);camera();figure(0);return true}
    const moved=mode==='car'?inCar(dt):onFoot(dt)
    if(moved)camera(dt)
    figure(dt)
    return moved||mode==='car'
  }
  // Get in: use the parked car if it is close, otherwise bring one to the
  // road beside the walker. Get out: stand on the driver's side.
  function toggleCar(){
    if(!ready())return
    if(mode==='foot'){
      if(!parked||hypot(drive.x-x,drive.z-z)>6){
        const [rx,rz,along,,,width]=nearestRoad(town(),x,z)
        const facing=abs(atan2(sin(along-yaw),cos(along-yaw)))<PI/2?along:along+PI
        const side=max(0,width/2-2.2),f=floors()
        const px=rx+cos(facing)*side,pz=rz+sin(facing)*side
        drive.place(px,pz,facing,f?floorAt(f,px,pz,2.2,.69):.69)
      }
      mode='car';parked=false;chase=drive.yaw;look=0;pitch=-.04;figure(0)
    }else{
      if(abs(drive.v)>3)return
      const lx=-cos(drive.yaw),lz=-sin(drive.yaw)
      ;[x,z]=collide(walls(true),drive.x+lx*2,drive.z+lz*2,0,0)
      yaw=facing=drive.yaw;y=eyeY=floorAt(floors(),x,z,drive.y+.6,drive.y);pace=0
      mode='foot';parked=true;drive.v=0
    }
    document.body.classList.toggle('driving',mode==='car')
    el('walkDrive').textContent=mode==='car'?'下车':'开车'
    viewLabel()
    el('walkSpeed').textContent='0 km/h'
    camera();redraw()
  }
  function viewLabel(){el('walkView').textContent=views[mode]?'第一人称':'第三人称'}
  function toggleView(){views[mode]=!views[mode];viewLabel();camera();redraw()}
  el('walkView').onclick=toggleView
  el('walkExit').onclick=()=>exit()
  el('walkDrive').onclick=toggleCar
  // Drag anywhere to look around. The stick on touch screens moves.
  stage.addEventListener('pointerdown',e=>{
    if(!active)return
    stage.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
  })
  stage.addEventListener('pointermove',e=>{
    const p=pointers.get(e.pointerId)
    if(!active||!p)return
    const per=fov*PI/(180*innerHeight)
    if(mode==='car')look=max(-PI,min(PI,look-(e.clientX-p.x)*per))
    else yaw-=(e.clientX-p.x)*per
    pitch=max(-1.2,min(1.2,pitch+(e.clientY-p.y)*per))
    p.x=e.clientX;p.y=e.clientY;camera();redraw()
  })
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(ev,e=>pointers.delete(e.pointerId))
  stage.addEventListener('wheel',e=>{
    if(!active)return
    e.preventDefault();fov=max(35,min(90,fov*Math.exp(max(-.2,min(.2,e.deltaY*.001)))));camera();redraw()
  },{passive:false})
  const pad=el('walkStick'),knob=pad.firstElementChild
  function steerStick(e){
    const r=pad.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,reach=r.width/2
    let dx=(e.clientX-cx)/reach,dy=(e.clientY-cy)/reach
    const len=hypot(dx,dy);if(len>1){dx/=len;dy/=len}
    stick.x=dx;stick.z=dy
    knob.style.transform='translate('+dx*reach*.6+'px,'+dy*reach*.6+'px)'
    redraw()
  }
  pad.addEventListener('pointerdown',e=>{e.stopPropagation();stick.id=e.pointerId;pad.setPointerCapture(e.pointerId);steerStick(e)})
  pad.addEventListener('pointermove',e=>{if(e.pointerId===stick.id)steerStick(e)})
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(ev,e=>{
    if(e.pointerId!==stick.id)return
    stick.id=null;stick.x=stick.z=0;knob.style.transform=''
  })
  addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
  addEventListener('blur',()=>keys.clear())
  return {
    get active(){return active},
    get mode(){return mode},
    get moving(){return keys.size>0||stick.x!==0||stick.z!==0||mode==='car'&&abs(drive.v)>.05},
    get position(){return mode==='car'?[drive.x,drive.z,drive.yaw]:[x,z,yaw]},
    get speed(){return mode==='car'?drive.v:pace},
    // Headlamps of the driven car: place, strength and direction.
    get beam(){
      if(!active||mode!=='car')return null
      const u=sin(drive.yaw),v=-cos(drive.yaw)
      return [drive.x+u*2.2,drive.y+.72,drive.z+v*2.2,2.4,u,-.03,v]
    },
    // Obstacles for the traffic: the player and a parked car.
    get blockers(){
      const list=[{x:pick(x,drive.x),z:pick(z,drive.z),r:mode==='car'?1.2:.6}]
      if(parked)list.push({x:drive.x,z:drive.z,r:1.2})
      return list
    },
    // `exact` keeps the spot and heading instead of moving to the roadside.
    open(px,pz,heading=0,driving=false,exact=false){
      const [rx,rz,along,,,width]=nearestRoad(town(),px,pz)
      // Face along the road in the direction closest to the current view.
      const turn=a=>abs(atan2(sin(a-heading),cos(a-heading)))
      yaw=turn(along)<=turn(along+PI)?along:along+PI
      const side=max(0,width/2-1.2)
      x=rx+cos(yaw)*side;z=rz+sin(yaw)*side;y=eyeY=.65
      if(exact){x=px;z=pz;yaw=heading}
      active=true;settled=false;stay=exact;pitch=-.04;pace=0;facing=yaw;controls.enabled=false
      if(mode==='car'){mode='foot';document.body.classList.remove('driving');el('walkDrive').textContent='开车'}
      parked=false;viewLabel()
      document.body.classList.add('onWalk')
      label(true);camera();redraw()
      if(driving)wantCar=true
    },
    close(){
      if(!active)return
      active=false;keys.clear();pointers.clear();stick.x=stick.z=0;figure(0)
      mode='foot';parked=false;wantCar=false
      document.body.classList.remove('onWalk','driving')
      el('walkDrive').textContent='开车'
      cam.fov=38;cam.updateProjectionMatrix();controls.enabled=true
    },
    // Called when the town changes under the player (a year change).
    rebuilt(){label(true)},
    key(e){
      const k=e.key.toLowerCase()
      if(k==='escape')return exit()
      if(k==='v'){toggleView();return}
      if(k==='f'){toggleCar();return}
      if(['w','a','s','d','q','e','shift',' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){
        e.preventDefault();keys.add(k);redraw()
      }
    },
    update(dt){
      const moved=update(dt)
      if(wantCar&&ready()&&settled){wantCar=false;toggleCar()}
      return moved
    },
    resize(){if(active)camera()},
    mobile
  }
}
