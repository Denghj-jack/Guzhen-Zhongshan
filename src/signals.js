// Traffic lights at the junctions that OpenStreetMap marks with
// highway=traffic_signals (data/signals.json). Each approach road gets a pole
// on its right-hand kerb with an arm over the lanes, a head facing the
// oncoming cars and a smaller head on the pole. Roads crossing at right
// angles take turns: green, amber, then red, on a 44 second cycle.
import * as T from 'three'
const {hypot,atan2,sin,cos,abs,max,min}=Math
export const CYCLE=44

// Light for group 0 or 1 of junction j at time t (seconds): 'green', 'amber' or 'red'.
export function light(j,group,t){
  const s=((t+j*7)%CYCLE+CYCLE)%CYCLE,o=group?(s+22)%CYCLE:s
  return o<18?'green':o<21?'amber':'red'
}

// Approaches into each junction: travel direction u, stop point, kerb offset.
export function approaches(d,junctions){
  return junctions.map(([cx,cz],j)=>{
    const found=[]
    for(const [k,w,a] of d.roads){
      if(!k||w<6||a.length<4)continue
      // Nearest point of this road to the junction centre.
      let best=Infinity,bi=0,bt=0
      for(let i=0;i+2<a.length;i+=2){
        const ex=a[i+2]-a[i],ez=a[i+3]-a[i+1],len=ex*ex+ez*ez||1
        const t=max(0,min(1,((cx-a[i])*ex+(cz-a[i+1])*ez)/len))
        const dd=hypot(a[i]+ex*t-cx,a[i+1]+ez*t-cz)
        if(dd<best){best=dd;bi=i;bt=t}
      }
      if(best>max(14,w/2+6))continue
      // Walk 25 m along the road each way to find where traffic comes from.
      for(const way of [-1,1]){
        let x=a[bi]+(a[bi+2]-a[bi])*bt,z=a[bi+1]+(a[bi+3]-a[bi+1])*bt,left=25,i=way>0?bi+2:bi
        while(left>0&&i>=0&&i<a.length){
          const step=hypot(a[i]-x,a[i+1]-z)
          if(step>=left){const f=left/step;x+=(a[i]-x)*f;z+=(a[i+1]-z)*f;left=0;break}
          left-=step;x=a[i];z=a[i+1];i+=way*2
        }
        if(left>12)continue
        const ux=cx-x,uz=cz-z,n=hypot(ux,uz)
        if(n<5)continue
        const u=[ux/n,uz/n],heading=atan2(u[0],-u[1])
        const same=found.find(f=>f.u[0]*u[0]+f.u[1]*u[1]>.9)
        if(same){if(w>same.w)Object.assign(same,{u,w,heading});continue}
        found.push({u,w,heading})
      }
    }
    const reach=max(8,...found.map(f=>f.w/2))+2.5,axis=found[0]?.heading||0
    for(const f of found){
      f.group=abs(sin(f.heading-axis))>.707?1:0
      f.stop=[cx-f.u[0]*reach,cz-f.u[1]*reach]
      f.j=j
    }
    return found
  })
}

export function trafficLights(scene,d,junctions){
  const groups=approaches(d,junctions),all=groups.flat()
  const n=all.length
  const metal=new T.MeshLambertMaterial({color:0x5d666c}),dark=new T.MeshLambertMaterial({color:0x1b1f22})
  const lamp=new T.MeshBasicMaterial({color:0xffffff})
  const make=(geometry,material,count)=>{
    const m=new T.InstancedMesh(geometry,material,count)
    m.castShadow=true;m.frustumCulled=false;m.name='红绿灯';scene.add(m);return m
  }
  const pole=make(new T.CylinderGeometry(.1,.13,1,10).translate(0,.5,0),metal,n)
  const arm=make(new T.BoxGeometry(1,.14,.14).translate(.5,0,0),metal,n)
  const head=make(new T.BoxGeometry(.42,1.12,.32),dark,n*2)
  const visor=make(new T.CylinderGeometry(.15,.15,.2,12,1,true,0,Math.PI).rotateX(Math.PI/2),dark,n*6)
  const bulb=make(new T.CircleGeometry(.12,14),lamp,n*6)
  bulb.castShadow=visor.castShadow=false
  bulb.instanceColor=new T.InstancedBufferAttribute(new Float32Array(n*6*3),3)
  const m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),s=new T.Vector3(),p=new T.Vector3()
  const put=(mesh,i,x,y,z,yaw,sx=1,sy=1,sz=1)=>{
    e.set(0,yaw,0);q.setFromEuler(e);s.set(sx,sy,sz);p.set(x,y,z)
    mesh.setMatrixAt(i,m.compose(p,q,s))
  }
  const heads=[]
  all.forEach((f,i)=>{
    const [ux,uz]=f.u,rx=-uz,rz=ux
    // Pole on the right kerb, just before the stop line.
    const px=f.stop[0]+rx*(f.w/2+.9),pz=f.stop[1]+rz*(f.w/2+.9),base=.6
    const height=f.w>=10?6.2:3.6
    put(pole,i,px,base,pz,0,1,height,1)
    // Face the oncoming traffic: the head's front is +Z in model space.
    const face=atan2(-ux,-uz)
    const span=f.w>=10?min(f.w/2+.4,7.5):0
    put(arm,i,px,base+height-.3,pz,atan2(-rz,rx)+Math.PI,span||.001,1,1)
    const hx=px-rx*span*.92,hz=pz-rz*span*.92,hy=span?base+height-.95:base+height-.1
    heads.push([hx,hy,hz,face,f],[px-ux*.25,base+2.9,pz-uz*.25,face,f])
  })
  heads.forEach(([x,y,z,face],k)=>{
    put(head,k,x,y,z,face)
    for(let b=0;b<3;b++){
      const ly=y+.33-b*.33,fx=sin(face)*.17,fz=cos(face)*.17
      put(bulb,k*3+b,x+fx,ly,z+fz,face)
      put(visor,k*3+b,x+fx*1.25,ly+.03,z+fz*1.25,face)
    }
  })
  for(const mesh of [pole,arm,head,visor,bulb]){mesh.count=mesh===pole||mesh===arm?n:mesh===head?heads.length:heads.length*3;mesh.instanceMatrix.needsUpdate=true}
  const colours={red:[new T.Color(0xff2a1a),new T.Color(0x3a0d0a)],amber:[new T.Color(0xffb21a),new T.Color(0x3a2a0a)],green:[new T.Color(0x22ff7a),new T.Color(0x0a3a20)]}
  let shown=''
  return {
    groups,
    update(t){
      const state=heads.map(([,,,,f])=>light(f.j,f.group,t)).join()
      if(state===shown)return false
      shown=state
      heads.forEach(([,,,,f],k)=>{
        const on=light(f.j,f.group,t)
        ;['red','amber','green'].forEach((c,b)=>bulb.setColorAt(k*3+b,colours[c][c===on?0:1]))
      })
      bulb.instanceColor.needsUpdate=true
      return true
    },
    dispose(){for(const mesh of [pole,arm,head,visor,bulb]){scene.remove(mesh);mesh.dispose()}}
  }
}
