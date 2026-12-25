// Animated road traffic for the browser. Positions are in the same X-east,
// Z-south metres as the road ribbons. Vehicles face +X in model space.
import * as T from 'three'
import {isAvenue} from './streets.js'
import {light} from './signals.js'

const {min,max,hypot,round,abs}=Math
const colours=[0xfafaf5,0xe9eff0,0xf8f6eb,0xdfe5eb,0xbfc6c7,0xb2bfca,0x7d8c92,0x485560,
  0x222831,0x242a2f,0x253e61,0xb52f29,0x277e83,0xe9b448,0x91b6b3].map(c=>new T.Color(c))

// Join ways split at intersections when they continue in the same direction.
function routes(roads){
  const start=new Map(),ways=[]
  for(const [k,w,a] of roads){
    // Omit footways, service drives, and the ambiguous 5 m pedestrian class.
    if(!k||w<4.5||w===5)continue
    const key=i=>[k,w,a[i],a[i+1]].join('/')
    const way={k,w,a,end:key(a.length-2)}
    if(!start.has(key(0)))start.set(key(0),[])
    start.get(key(0)).push(way)
    ways.push(way)
  }
  for(const way of ways){
    const a=way.a,dx=a.at(-2)-a.at(-4),dz=a.at(-1)-a.at(-3)
    let best=.8
    for(const other of start.get(way.end)||[]){
      if(other.prev||other===way)continue
      const b=other.a,u=b[2]-b[0],v=b[3]-b[1]
      const align=(u*dx+v*dz)/(hypot(dx,dz)*hypot(u,v))
      if(align>best){best=align;way.next=other}
    }
    if(way.next)way.next.prev=way
  }
  const result=[]
  for(const way of ways.filter(w=>!w.prev).concat(ways)){
    if(way.used)continue
    const {k,w}=way,a=way.a.slice()
    way.used=true
    for(let next=way.next;next&&!next.used;next=next.next){
      a.push(...next.a.slice(2));next.used=true
    }
    result.push({k,w,a})
  }
  // Follow the right-hand turns at the T junction beside Star Alliance.
  // Connect only the outside lane. The two inner lanes go straight through.
  const north=result.find(r=>isAvenue(r.k,r.w,r.a)&&r.a[1]>0&&r.a.at(-1)<-80)
  const east=result.find(r=>r.a[0]===-34.5&&r.a[1]===-51.6)
  const west=result.find(r=>r.a.at(-2)===-32.7&&r.a.at(-1)===-71.5)
  if(north&&east&&west){
    const a=north.a
    const j=a.findIndex((v,i)=>i%2===1&&v<-71.5)-1
    if(j>=2&&a[j-1]>-51.6){
      const turn=(x,z,sign)=>{
        const points=[]
        // Quadratic tangent joins, starting and ending 10 m from the vertex.
        for(let i=0;i<=6;i++){
          const t=i/6,u=(1-t)**2*10*sign,v=t*t*10
          points.push(x-.086*u+v,z+u+.089*v)
        }
        return points
      }
      north.through=true
      east.a=[...a.slice(0,j),...turn(-34.5,-51.6,1),...east.a.slice(2)]
      const arc=turn(-32.7,-71.5,-1)
      west.a=west.a.slice(0,-2)
      for(let i=arc.length-2;i>=0;i-=2)west.a.push(arc[i],arc[i+1])
      west.a.push(...a.slice(j))
      east.turn=west.turn=true
    }
  }
  return result
}

// Offset the path using the same mitres as Mesh.strip. Drop a lane if a
// viaduct pier from the flat base model would obstruct it.
function lanePath(a,offset,piers,turn){
  const points=[]
  let dx,dz
  for(let i=0;i<a.length;i+=2){
    const u=a[i+2]-a[i],v=a[i+3]-a[i+1],len=hypot(u,v)
    if(len===0)continue
    const ex=len?u/len:dx,ez=len?v/len:dz
    if(dx===undefined){dx=ex;dz=ez}
    // Ease in from the kerb before turning, allowing for the swept rear axle.
    const inset=turn?1.15*max(0,min(1,(64-hypot(a[i]+33.6,a[i+1]+61.55))/42)):0
    const f=(offset-inset)/max(.5,1+dx*ex+dz*ez)
    const x=a[i]-(dz+ez)*f,z=a[i+1]+(dx+ex)*f
    const prev=points.at(-1)
    let s=0
    if(prev){
      const l=hypot(x-prev.x,z-prev.z)
      if(l<.05)continue
      prev.dx=(x-prev.x)/l;prev.dz=(z-prev.z)/l
      s=prev.s+l
      if(min(prev.z,z)<piers.maxZ+5&&max(prev.z,z)>piers.minZ-5){
        for(const [px,pz] of piers){
          if(px<min(prev.x,x)-5||px>max(prev.x,x)+5)continue
          const t=max(0,min(l,(px-prev.x)*prev.dx+(pz-prev.z)*prev.dz))
          if((px-prev.x-t*prev.dx)**2+(pz-prev.z-t*prev.dz)**2<4.1**2)return
        }
      }
    }
    points.push({x,z,s})
    dx=ex;dz=ez
  }
  return points
}

// `junctions` are traffic-light approaches (signals.js); lanes that pass a
// stop line record it so cars wait at red.
export function makeLanes(d,junctions=[]){
  let seed=785
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const lanes=[],piers=[],rail=d.rail
  piers.minZ=Infinity;piers.maxZ=-Infinity
  for(let i=2;i<rail.length;i+=2){
    const x=rail[i-2],z=rail[i-1],u=rail[i]-x,v=rail[i+1]-z,n=round(hypot(u,v)/34)
    for(let j=0;j<n;j++){
      const f=(j+.5)/n
      piers.push([x+f*u,z+f*v])
      piers.minZ=min(piers.minZ,z+f*v);piers.maxZ=max(piers.maxZ,z+f*v)
    }
  }
  for(const {k,w,a,through,turn} of routes(d.roads)){
    // In prepare.py the width multiplier 1.55 identifies undivided roads.
    // On those, travel on the right. Paired one-way ways follow OSM order.
    const twoWay=w>=12.4
    const avenue=turn||isAvenue(k,w,a)
    const offsets=turn?[3.75/w]:through?[-3.75/w,0]:avenue?[-3.75/w,0,3.75/w]:w>=15.5?[.13,.37,-.13,-.37]:w>=8?[.245,-.245]:[0]
    for(const fraction of offsets){
      const p=lanePath(a,w*fraction,piers,turn)
      if(!p||p.length<2)continue
      const length=p.at(-1).s
      if(length<60)continue
      const reverse=twoWay&&fraction<0
      const speed=avenue?(fraction<0?12.3:fraction>0?8.3:10.4):(k===3?20:k===2?11:w>=6?8:5)*(.82+random()*.32)
      const count=max(1,round(length/(avenue?(turn?32:29):k===3?86:k===2?47:w>=6?58:122)))
      const cars=[],phase=random(),bounds=new T.Box3()
      for(const {x,z} of p)bounds.expandByPoint(new T.Vector3(x,1,z))
      const sphere=bounds.getBoundingSphere(new T.Sphere());sphere.radius+=18
      for(let j=0;j<count;j++){
        const r=random(),kind=r<.52?0:r<.81?1:r<.94||w<6||fraction<0?2:4
        cars.push({at:(j+phase+.55*random())*length/count,v:speed,
          kind,id:Math.floor(random()*32),color:colours[Math.floor(random()*(kind>=2?7:colours.length))],size:.94+random()*.1})
      }
      for(const car of cars)car.at%=length
      cars.sort((a,b)=>a.at-b.at)
      lanes.push({p,reverse,length,speed,cars,sphere,k,stops:stopLines(p,length,reverse,junctions)})
    }
  }
  return lanes
}

// Flat-shaded indexed panels, with optional per-corner alpha for ground lights.
function panels(){
  const verts=[],cols=[],idx=[]
  function face(rgb,points,opacity){
    const first=verts.length/3
    for(let j=0;j<points.length;j++){
      const c=new T.Color(Array.isArray(rgb)?rgb[j]:rgb)
      verts.push(...points[j]);cols.push(c.r,c.g,c.b,opacity?opacity[j]:1)
      if(j>1)idx.push(first,first+j-1,first+j)
    }
  }
  function finish(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
    g.setAttribute('color',new T.Float32BufferAttribute(cols,4))
    g.setIndex(idx);g.computeVertexNormals()
    return g
  }
  return {face,finish}
}

export function vehicle(kind){
  const paint=panels(),trim=panels(),truck=kind===4,van=kind===2||truck,suv=kind===1,simple=kind===3
  const h=van?2.07:suv?1.74:1.51,belt=van?1.12:suv?.99:.9
  const white=0xffffff,tyre=0x1b2026,chrome=0xc6cdd1
  // Cross-section at a given height, with chamfered corners on the body.
  function ring(left,right,y,r,cut=0){
    if(!cut)return [[left,y,-r],[left,y,r],[right,y,r],[right,y,-r]]
    return [[left,y,-r+cut],[left,y,r-cut],[left+cut,y,r],[right-cut,y,r],
      [right,y,r-cut],[right,y,-r+cut],[right-cut,y,-r],[left+cut,y,-r]]
  }
  function join(g,c,a,b){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length
      g.face(Array.isArray(c)?c[i]:c,[a[i],a[j],b[j],b[i]])
    }
  }
  const cut=simple?0:.16
  const shoulder=ring(-2.27,2.27,belt-.13,.92,cut)
  const lower=ring(-2.23,2.23,.22,.873,cut)
  if(simple)join(paint,white,lower,shoulder)
  else{
    const waist=ring(-2.26,2.26,.52,.906,cut)
    join(paint,0xb6bec1,lower,waist)
    join(paint,white,waist,shoulder)
    join(trim,tyre,ring(-2.19,2.19,.16,.85,cut),lower)
  }
  if(!simple)join(paint,0xe6e8ec,shoulder,ring(-2.18,2.13,belt,.85,cut))
  paint.face(white,simple?shoulder:ring(-2.18,2.13,belt,.85,cut))
  const back=truck?.38:van?-2.15:suv?-2.03:-1.65,topBack=truck?.38:van?-2.07:suv?-1.78:-.97
  const topFront=van?1:.58,roof=ring(topBack,topFront,h-.07,.73)
  const base=ring(back,van?1.86:1.49,belt-.06,.86)
  const tint=[0x1d3041,0x1e3344,0x25384b,0x1e3344]
  const sky=[0x7f9cac,0x496276,0x91b1c3,0x496276]
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    trim.face([tint[i],tint[i],sky[i],sky[i]],[base[i],base[j],roof[j],roof[i]])
  }
  paint.face(white,roof)
  if(!simple){
    join(paint,white,roof,ring(topBack+.07,topFront-.07,h,.7))
    paint.face(white,ring(topBack+.07,topFront-.07,h,.7))
    const panel=(g,c,x1,x2,y1,y2,z1,z2)=>g.face(c,[[x1,y1,z1],[x1,y2,z2],[x2,y2,z2],[x2,y1,z1]])
    for(const side of [-1,1]){
      if(!truck)panel(trim,tyre,-.24,-.11,belt-.055,h-.07,side*.87,side*.74)
      const q=side*.878
      for(const j of [0,1]){
        const bottom=j?(van?1.86:1.49):back,top=j?topFront:topBack,span=j?.075:-.075
        paint.face(white,[[bottom,belt-.06,q],[top,h-.07,side*.74],[top+span,h-.07,side*.74],[bottom+span,belt-.06,q]])
      }
      if(!truck){
        panel(trim,chrome,back,van?1.86:1.49,belt-.064,belt-.026,side*.862,side*.868)
        for(const u of [-1.14,-.18,1.05])panel(trim,0x353e44,u,u+.014,.35,belt-.12,side*.915,side*.925)
      }
      if(truck){
        // Ribbed aluminium delivery box with corner posts and reflective tape.
        const z=side*1.025
        panel(trim,0xdde3e5,-2.24,.32,.93,2.76,z,z)
        for(let u=-2.15;u<.36;u+=.26)panel(trim,0xabb7bd,u,u+.027,1.25,2.75,z*1.004,z*1.004)
        for(let u=-2.12;u<.27;u+=.52)panel(trim,0xc23f2b,u,u+.25,1.02,1.13,z*1.005,z*1.005)
        const end=side===1?.32:-2.24
        trim.face(0xd3dcdd,[[end,.93,-1.025],[end,.93,1.025],[end,2.76,1.025],[end,2.76,-1.025]])
        const u=side*.54
        trim.face(0x78868d,[[-2.26,.95,u],[-2.26,.95,u+.038],[-2.26,2.73,u+.038],[-2.26,2.73,u]])
      }else if(van){
        panel(paint,white,-2.12,-.23,belt-.12,h-.07,side*.87,side*.75)
      }else if(suv){
        panel(trim,chrome,-1.5,.39,h+.01,h+.012,side*.53,side*.61)
      }
      panel(trim,tyre,-1.94,1.96,.26,.35,side*.902,side*.916)
      panel(trim,chrome,-.86,-.6,belt-.18,belt-.14,side*.926,side*.928)
      panel(trim,chrome,.19,.45,belt-.18,belt-.14,side*.926,side*.928)
      panel(paint,white,.8,1.09,belt+.05,belt+.14,side*1.06,side*.82)
      trim.face(tyre,[[.8,belt+.05,side*1.06],[.81,belt+.15,side*1.05],[.84,belt+.16,side*.88],[.83,belt+.05,side*.84]])
      // Dark tyres with recessed-looking alloy hubs.
      for(const x of [-1.45,1.46]){
        const disk=(z,r)=>Array.from({length:14},(_,i)=>{
          const a=i*Math.PI/7
          return [x+Math.cos(a)*r,.34+Math.sin(a)*r,side*z]
        })
        const edge=disk(.949,.34)
        join(trim,tyre,disk(.72,.34),edge)
        trim.face(tyre,edge);trim.face(chrome,disk(.955,.201))
        const center=disk(.958,.169)
        trim.face(0x354149,center)
        for(let j=0;j<14;j+=2)trim.face(chrome,[[x,.34,side*.971],center[j],center[j+1]])
        trim.face(chrome,disk(.975,.048))
      }
      // Grilles and number plates.
      const end=side*2.28
      const strip=(c,y,h,w,shift)=>trim.face(c,[[end*shift,y,-w],[end*shift,y,w],[end*shift,y+h,w],[end*shift,y+h,-w]])
      strip(tyre,.29,side>0?.36:.035,.63,1)
      if(side===1){
        for(let j=0;j<5;j++)strip(j===4?chrome:0x52616a,.327+.069*j,.018,.58,1.001)
        strip(chrome,.67,.026,.43,1.002)
        strip(0x465866,.62,.108,.08,1.003)
      }else{
        strip(0x881d20,.7,.051,.58,1.001)
        strip(chrome,.635,.032,.46,1.002)
      }
      trim.face(0x3978af,[[end*1.002,.39,-.22],[end*1.002,.39,.22],[end*1.002,.52,.22],[end*1.002,.52,-.22]])
    }
    if(truck)panel(trim,0xf3f5f5,-2.24,.32,2.76,2.76,-1.025,1.025)
    if(!van)panel(trim,0x395568,-.69,.3,h+.008,h+.008,-.52,.52)
  }
  return [paint.finish(),trim.finish()]
}

function groundEffects(){
  const lights=panels(),shade=panels(),beams=panels(),glow=panels()
  const inner=[[-2,.025,-.9],[-2,.025,.9],[2,.025,.9],[2,.025,-.9]]
  const outer=inner.map(([x,y,z])=>[x*1.37,y,z*1.56])
  shade.face(0x101718,inner)
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    shade.face(0x101718,[inner[i],inner[j],outer[j],outer[i]],[1,1,0,0])
  }
  for(const dir of [-1,1]){
    const c=dir===1?0xfff7ec:0xff221b,x=dir*2.29
    for(const side of [-1,1]){
      const a=side*.39,b=side*.82
      const led=dir===1?0xe4f5ff:0xff3726
      // Restrict lamp bloom to the lens plane so it never shines through the body.
      const lightPoint=(j,r)=>[x*1.011,.705+Math.sin(j*Math.PI/5)*r,.61*side+Math.cos(j*Math.PI/5)*r*1.21]
      for(let j=0;j<10;j++){
        glow.face(led,[lightPoint(j,0),lightPoint(j,.17),lightPoint(j+1,.17)],[.78,.28,.28])
        glow.face(led,[lightPoint(j,.17),lightPoint(j,.48),lightPoint(j+1,.48),lightPoint(j+1,.17)],[.28,0,0,.28])
      }
      lights.face(dir===1?0x91abba:0x861a21,[[x,.605,a],[x,.63,b],[x,.825,b],[x,.766,a]])
      lights.face(led,[[x*1.002,.7,a],[x*1.002,.75,b],[x*1.002,.811,b],[x*1.002,.75,a]])
      lights.face(c,[[x*1.002,.636,a],[x*1.002,.655,b],[x*1.002,.714,b],[x*1.002,.667,a]])
      lights.face(c,[[x,.765,a],[x,.825,b],[x*.93,.94,b],[x*.96,.92,a]])
    }
    // Project the head and tail lights onto the road. No per-car point lights.
    const end=dir===1?11:-5.1,w=dir===1?2.4:1.6
    const stripes=[[x,.49,.87,.57,1.18],[(x+end)*.5,.26,.3,.68,w*.81],[end,0,0,.75,w]]
    for(const side of [-1,1])for(let i=1;i<stripes.length;i++){
      const [a,u,v,m,n]=stripes[i-1],[b,r,s,h,k]=stripes[i]
      beams.face(c,[[a,.05,0],[a,.05,side*m],[b,.05,side*h],[b,.05,0]],[u,v,s,r])
      beams.face(c,[[a,.05,side*m],[a,.05,side*n],[b,.05,side*k],[b,.05,side*h]],[v,0,0,s])
    }
  }
  return [lights.finish(),shade.finish(),beams.finish(),glow.finish()]
}

// Simulated Guangdong plates. Only close cars share this small dynamic batch.
// A single atlas avoids one texture or draw call per visible vehicle.
function numberPlates(scene){
  if(typeof document==='undefined')return
  const sheet=document.createElement('canvas')
  sheet.width=512;sheet.height=512
  const ctx=sheet.getContext('2d')
  if(!ctx)return
  for(let j=0;j<32;j++){
    const x=j%4*128,y=(j>>2)*64
    const electric=j%3===1
    ctx.fillStyle=electric?'#8de8a3':'#1951a5';ctx.fillRect(x,y,128,64)
    ctx.strokeStyle=ctx.fillStyle=electric?'#0b351e':'#f6f9ff';ctx.lineWidth=2
    ctx.strokeRect(x+3,y+4,122,56)
    ctx.font='bold 38px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
    const serial=String(1027+(j*317)%8647)
    ctx.fillText('粤T·'+(electric?'D7':'K')+serial,x+64,y+32,116)
  }
  const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const geometry=new T.BufferGeometry(),capacity=96
  const position=new T.BufferAttribute(new Float32Array(capacity*24),3).setUsage(T.DynamicDrawUsage)
  const uv=new T.BufferAttribute(new Float32Array(capacity*16),2).setUsage(T.DynamicDrawUsage)
  const indices=[]
  for(let j=0;j<capacity*8;j+=4)indices.push(j,j+1,j+2,j,j+2,j+3)
  geometry.setIndex(indices);geometry.setAttribute('position',position);geometry.setAttribute('uv',uv)
  const ob=new T.Mesh(geometry,new T.MeshBasicMaterial({map,side:T.DoubleSide}))
  ob.name='粤T · 示意车牌';ob.frustumCulled=false;ob.visible=false;scene.add(ob)
  const q=new T.Vector3()
  let n=0
  return {
    reset(){n=0;ob.visible=false},
    // `spots` are the places of the front and rear plate as [x, height].
    add(m,id,spots=[[2.298,.455],[-2.298,.455]]){
      if(n>=capacity*8)return
      for(let side=-1;side<=1;side+=2)for(let j=0;j<4;j++){
        const right=j===1||j===2,top=j>1,[x,y]=spots[side>0?0:1]
        q.set(x+side*.012,y+(top?.065:-.065),(right?-.22:.22)*side).applyMatrix4(m)
        position.setXYZ(n,q.x,q.y,q.z)
        uv.setXY(n++,(id%4+(right?.99:.01))/4,1-((id>>2)+(top?.01:.99))/8)
      }
    },
    finish(night){
      ob.visible=n>0;geometry.setDrawRange(0,n*1.5);ob.material.color.setScalar(night?.3:.8)
      if(n)position.needsUpdate=uv.needsUpdate=true
    }
  }
}

// `motors` draws the finer cars near a walker (cars.js); set `traffic.fine` to
// the distance they are used within, in metres.
export function createTraffic(scene,d,mobile,junctions=[],motors=null){
  const lanes=makeLanes(d,junctions),batches=[],matrix=new T.Matrix4(),clip=new T.Frustum()
  const bounds=new T.Sphere(new T.Vector3(),11)
  const paint=new T.MeshPhongMaterial({side:T.DoubleSide,vertexColors:true,shininess:38,specular:0x3b454a})
  const lamps=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})
  const translucent={side:T.DoubleSide,vertexColors:true,depthWrite:false,transparent:true,forceSinglePass:true}
  function batch(geometry,material,limit){
    const ob=new T.InstancedMesh(geometry,material,limit)
    ob.name='街道车流';ob.frustumCulled=false;ob.receiveShadow=material===paint
    ob.instanceMatrix.setUsage(T.DynamicDrawUsage)
    ob.count=0;scene.add(ob);batches.push(ob)
    return ob
  }
  const limit=lanes.reduce((sum,l)=>sum+l.cars.length,0)
  const models=[0,1,2,3,4].map(kind=>{
    const [body,parts]=vehicle(kind),n=kind===3?limit:256
    const a=batch(body,paint,n),b=batch(parts,paint,n)
    a.instanceColor=new T.InstancedBufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage)
    b.instanceMatrix=a.instanceMatrix
    return {a,b,n}
  })
  const [lights,shade,beams,glow]=groundEffects()
  const lamp=batch(lights,lamps,limit)
  const contact=batch(shade,new T.MeshBasicMaterial({...translucent,opacity:.48}),limit)
  const pools=batch(beams,new T.MeshBasicMaterial({...translucent,blending:T.AdditiveBlending}),limit)
  const halo=batch(glow,pools.material,128)
  // Projected light and contact shadow follow the same transforms.
  pools.instanceMatrix=contact.instanceMatrix
  const fine=new T.Matrix4()
  const plates=numberPlates(scene)
  let last=-Infinity,shown=false,clock=0
  const near=[]
  traffic.nearby=near;traffic.player=null;traffic.fine=0;traffic.casters=models.map(m=>m.a)
  return traffic
  function traffic(t,cam,focus,night,changed){
    const dt=min(.25,max(0,(t-(clock||t))*.001));clock=t
    simulateLanes(lanes,dt,traffic.player,near,t*.001)
    const dist=cam.position.distanceTo(focus)
    if(dist>6000){
      if(!shown)return false
      plates?.reset();motors?.rest()
      for(const ob of batches)ob.visible=false
      shown=false;return true
    }
    const hz=dist>2500?9:dist<250?(mobile?30:60):mobile?18:30
    if(!changed&&t-last<1000/hz)return false
    last=t
    cam.updateMatrixWorld()
    clip.setFromProjectionMatrix(matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
    plates?.reset();motors?.begin()
    for(const ob of batches)ob.count=0
    lamps.color.set(night?0xffffff:0xbec6c9)
    for(const {p,cars,sphere,length,reverse,k} of lanes){
      if(!clip.intersectsSphere(sphere))continue
      for(const car of cars){
        const [x,z,dx,dz]=placeCar(p,car.at,length,reverse)
        bounds.center.set(x,1,z)
        if(!clip.intersectsSphere(bounds))continue
        const range=bounds.center.distanceTo(cam.position)
        if(range>dist+2900)continue
        const near=models[car.kind]
        const {a:body,b:trim}=range<(mobile?550:760)&&near.a.count<near.n?near:models[3]
        const scale=car.size*(1+min(.32,max(0,(range-550)*.0001)))
        const sx=scale*(car.kind===4?1.32:car.kind===2?1.12:1),y=.69+k*.042
        matrix.set(dx*sx,0,-dz*scale,x, 0,scale,0,y, dz*sx,0,dx*scale,z, 0,0,0,1)
        contact.setMatrixAt(contact.count++,matrix)
        if(range<traffic.fine){
          const at=motors.add(car.kind,x,y,z,dx,dz,car.size,car.color,range<traffic.fine*.2,car.at/.34,0,car.brake?1:0,night?1:0)
          if(at){
            if(range<65)plates?.add(fine.copy(at),car.id,motors.plates(car.kind))
            continue
          }
        }
        if(range<65)plates?.add(matrix,car.id)
        if(night&&range<130&&halo.count<128)halo.setMatrixAt(halo.count++,matrix)
        body.setMatrixAt(body.count,matrix);body.setColorAt(body.count,car.color)
        trim.count=++body.count
        lamp.setMatrixAt(lamp.count++,matrix)
      }
    }
    plates?.finish(night);motors?.finish()
    // The street picture lights the road itself (lamps.js).
    pools.count=night&&!traffic.fine?contact.count:0
    for(const ob of batches){
      ob.visible=ob.count>0
      if(!ob.visible)continue
      for(const attr of [ob.instanceMatrix,ob.instanceColor])if(attr){
        attr.clearUpdateRanges();attr.addUpdateRange(0,ob.count*attr.itemSize);attr.needsUpdate=true
      }
    }
    const redraw=shown||contact.count>0
    shown=contact.count>0
    return redraw
  }
}

// Each car keeps its own place and speed along its lane. Cars follow the
// one ahead and stop for anything in `traffic.player` (a list of {x, z, r}:
// the walker or the driven car, and a parked car) standing in their lane.
// Cars near the first of them are listed in `traffic.nearby` as
// [x, z, dx, dz, speed] for collisions and sound.
export function simulateLanes(lanes,dt,blockers,near=[],time=0){
  near.length=0
  const me=blockers?.[0]
  for(const lane of lanes){
    const {p,cars,length,speed,reverse,sphere}=lane
    const close=me&&hypot(me.x-sphere.center.x,me.z-sphere.center.z)<sphere.radius+25
    for(let i=0;i<cars.length;i++){
      const car=cars[i],ahead=cars[(i+1)%cars.length]
      let gap=cars.length>1?(ahead.at-car.at+length)%length-5.2:Infinity
      // Wait at a red light; carry on through amber if too close to stop.
      for(const stop of lane.stops){
        const to=(stop.at-car.at+length)%length
        if(to>45)continue
        const state=light(stop.j,stop.group,time)
        if(state==='red'||state==='amber'&&to>car.v*car.v/12+1)gap=min(gap,to-2.6)
      }
      const [x,z,dx,dz]=close?placeCar(p,car.at,length,reverse):placed
      if(close&&abs(me.x-x)<90&&abs(me.z-z)<90){
        for(const b of blockers){
          const ox=b.x-x,oz=b.z-z,along=ox*dx+oz*dz,side=abs(ox*dz-oz*dx)
          if(along>0&&along<22&&side<b.r+1.15)gap=min(gap,along-b.r-2.6)
        }
        if(abs(me.x-x)<60&&abs(me.z-z)<60)near.push([x,z,dx,dz,car.v])
      }
      const want=max(0,min(speed,(gap-2)*.9))
      car.brake=want<car.v-.35||want<.1&&car.v<.5
      car.v+=max(-9*dt,min(2.6*dt,want-car.v))
      if(gap<.3)car.v=0
    }
    for(const car of cars)car.at=(car.at+car.v*dt)%length
  }
  return near
}

// Where a lane crosses the stop line of a traffic-light approach heading the
// same way, as distances along the lane in the cars' own direction.
function stopLines(p,length,reverse,junctions){
  const stops=[]
  for(const f of junctions.flat()){
    const [sx,sz]=f.stop
    for(let j=0;j+1<p.length;j++){
      const a=p[j],ex=p[j+1].x-a.x,ez=p[j+1].z-a.z,len=hypot(ex,ez)
      if(!len)continue
      const t=max(0,min(len,((sx-a.x)*ex+(sz-a.z)*ez)/len))
      const x=a.x+ex/len*t,z=a.z+ez/len*t,dir=reverse?-1:1
      if(hypot(x-sx,z-sz)>f.w/2+1.5)continue
      if((ex*f.u[0]+ez*f.u[1])/len*dir<.7)continue
      const s=a.s+t
      stops.push({at:reverse?length-s:s,j:f.j,group:f.group})
      break
    }
  }
  return stops
}

// Position and heading of a car `at` metres along a lane.
const placed=[0,0,0,0]
function placeCar(p,at,length,reverse){
  const s=reverse?length-at:at
  let lo=0,hi=p.length-2
  while(lo<hi){const mid=(lo+hi+1)>>1;if(p[mid].s<=s)lo=mid;else hi=mid-1}
  const j=lo,a=p[j],f=s-a.s
  let dx=a.dx,dz=a.dz
  // Blend headings through bends without cutting across the kerb.
  const tail=p[j+1].s-s
  const other=f<2.4?p[j-1]:tail<2.4?p[j+1]:null
  if(other&&other.dx!==undefined){
    const u=(1-min(f,tail)/2.4)*.5
    dx+=(other.dx-dx)*u;dz+=(other.dz-dz)*u
    const n=hypot(dx,dz)||1;dx/=n;dz/=n
  }
  placed[0]=a.x+a.dx*f;placed[1]=a.z+a.dz*f
  placed[2]=reverse?-dx:dx;placed[3]=reverse?-dz:dz
  return placed
}
