// A car the walker can drive. Arcade handling on a bicycle model: throttle,
// brakes, reverse and speed-sensitive steering, full speed on roads and a
// slow crawl off them, walls and other cars stop it. Uses the same body as
// the traffic so it looks at home in the street.
import * as T from 'three'
import {vehicle} from './traffic.js'
import {fleet,carsReady} from './cars.js'
import {collide,floorAt} from './walk.js'
const {sin,cos,abs,min,max,hypot,sign}=Math

export const TOP=22.2,REVERSE=5,WHEELBASE=2.7,HALF=2.25
// Circles along the car's axis used for collisions, as offsets from the centre.
const BODY=[-1.45,0,1.45],R=.98

// The driven car on screen. `draw(state, dark)` shows it at its place, with
// lamps on when it is dark; `hide()` removes it. Until the modelled car has
// loaded, the plain traffic model stands in.
export function carModel(scene,shadows,colour=0x8c1518){
  const paint=new T.MeshPhongMaterial({side:T.DoubleSide,vertexColors:true,shininess:60,specular:0x50585c})
  const group=new T.Group(),own=fleet(scene,shadows,[1,0]),tone=new T.Color(colour)
  for(const [i,g] of vehicle(0).entries()){
    const m=new T.InstancedMesh(g,paint,1)
    m.setColorAt(0,i?new T.Color(0xffffff):tone);m.setMatrixAt(0,new T.Matrix4())
    m.receiveShadow=true;group.add(m)
    if(!i)shadows?.add(m)
  }
  group.visible=false;group.name='驾驶的车';scene.add(group)
  return {
    draw(car,dark){
      own.begin()
      group.visible=!carsReady()
      if(group.visible)car.pose(group)
      else own.add(0,car.x,car.y,car.z,sin(car.yaw),-cos(car.yaw),1,tone,true,car.roll,car.steer,car.braking?1:0,dark?1:0)
      own.finish()
    },
    hide(){group.visible=false;own.rest()},
  }
}

// State and one physics step. `input` is {throttle, brake, steer} in −1…1.
export function car(){
  return {x:0,z:0,y:.69,yaw:0,v:0,steer:0,rate:0,roll:0,braking:false,onRoad:true,hit:0,
    place(x,z,yaw,y=.69){Object.assign(this,{x,z,yaw,y,v:0,steer:0,rate:0,hit:0})},
    step(dt,input,walls,floors,others){
      // Steering eases towards the input and tightens less at speed.
      const lock=.6/(1+this.v*this.v/140)
      this.steer+=(input.steer*lock-this.steer)*min(1,dt*6)
      const top=this.onRoad?TOP:7
      let a=0
      if(input.throttle>0)a=this.v<-.3?9:3.6*input.throttle*(1-max(0,this.v)/top)
      if(input.throttle<0)a=this.v>.3?-9:-2.4
      if(!input.throttle)a=-sign(this.v)*min(abs(this.v)/dt,1.4+abs(this.v)*.05)
      if(input.brake)a=-sign(this.v)*min(abs(this.v)/dt,11)
      this.v=max(-REVERSE,min(top+.5,this.v+a*dt))
      if(!this.onRoad&&this.v>7)this.v-=min(this.v-7,6*dt)
      this.braking=input.brake||input.throttle<0&&this.v>.3
      this.roll+=this.v*dt/.335
      this.rate=this.v/WHEELBASE*Math.tan(this.steer)
      this.yaw+=this.rate*dt
      const fx=sin(this.yaw),fz=-cos(this.yaw)
      let x=this.x+fx*this.v*dt,z=this.z+fz*this.v*dt
      // Push each body circle out of walls and other cars; move the car by
      // the largest push and lose speed in proportion to the impact.
      let px=0,pz=0
      for(const o of BODY){
        const cx=x+fx*o,cz=z+fz*o
        let [qx,qz]=walls?collide(walls,cx,cz,0,0,R):[cx,cz]
        for(const [ox,oz,odx,odz] of others||[]){
          for(const k of [-1.3,1.3]){
            const ex=qx-(ox+odx*k),ez=qz-(oz+odz*k),d=hypot(ex,ez)
            if(d<R+.95&&d>1e-4){qx+=ex/d*(R+.95-d);qz+=ez/d*(R+.95-d)}
          }
        }
        if(hypot(qx-cx,qz-cz)>hypot(px,pz)){px=qx-cx;pz=qz-cz}
      }
      this.hit=0
      if(px||pz){
        x+=px;z+=pz
        const n=hypot(px,pz),into=-(fx*px+fz*pz)/n
        if(into>.2){this.hit=abs(this.v)*into;this.v*=.25}
      }
      this.x=x;this.z=z
      const ground=floors?floorAt(floors,x,z,this.y+.5,this.y):this.y
      this.y+=(ground-this.y)*min(1,dt*10)
      return this.hit
    },
    // Model matrix: the traffic body faces +X, the car's forward is (sin, −cos).
    pose(group){
      group.position.set(this.x,this.y,this.z)
      group.rotation.set(0,Math.PI/2-this.yaw,0)
    },
    get kmh(){return Math.round(abs(this.v)*3.6)}
  }
}
