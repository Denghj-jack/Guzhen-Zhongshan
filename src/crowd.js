// Pedestrians on the pavements around the walker or the driven car. They walk
// along lines set back from the kerb of the wider roads, turn round at the
// end of a street or before a wall, step aside for the player and come back
// near the player once they fall too far behind. Now and then they stop to
// wait, read a phone or talk to each other.
import {troupe,outfit,peopleReady,rowAt,cycles} from './people.js'
import {collide,floorAt,nearestRoad} from './walk.js'
import {isAvenue} from './streets.js'
const {hypot,min,max,floor,atan2,abs}=Math
const CELL=64,REACH=115

// Lines to walk along: both pavements of every road, and the lanes and paths
// without kerbs, where people keep to one side. `busy` is how many people
// there are for each metre of a line.
export function pavements(d){
  const lines=[],grid=new Map(),ways=[]
  for(const [k,w,a] of d.roads){
    // On the avenue the planters stand between the kerb and the footway.
    if(k)ways.push([a,w/2+(isAvenue(k,w,a)?3.5:w<8?1.05:1.5),w>=11?.16:w>=8?.11:.05,false])
    else ways.push([a,w/4,.04,true])
  }
  for(const [,w,a] of d.lanes||[])ways.push([a,w/4,.025,true])
  for(const [a,set,busy,shared] of ways){
    if(a.length<4)continue
    for(const side of [1,-1]){
      const off=side*set,pts=[],s=[0]
      for(let i=0;i<a.length;i+=2){
        // Average the normals of the two segments that meet at this point.
        const px=a[i-2]??a[i],pz=a[i-1]??a[i+1],nx=a[i+2]??a[i],nz=a[i+3]??a[i+1]
        let ux=nx-px,uz=nz-pz;const len=hypot(ux,uz)||1;ux/=len;uz/=len
        pts.push(a[i]-uz*off,a[i+1]+ux*off)
        if(i)s.push(s.at(-1)+hypot(pts.at(-2)-pts.at(-4),pts.at(-1)-pts.at(-3)))
      }
      if(s.at(-1)<20)continue
      const line={pts,s,length:s.at(-1),out:side,busy,shared}
      lines.push(line)
      // Index each segment in every cell it passes through, as [line, segment].
      for(let i=0;i+2<pts.length;i+=2){
        const ax=pts[i],az=pts[i+1],bx=pts[i+2],bz=pts[i+3],n=Math.ceil(hypot(bx-ax,bz-az)/(CELL/4))
        const seen=new Set()
        for(let t=0;t<=n;t++){
          const key=floor((ax+(bx-ax)*t/n)/CELL)+','+floor((az+(bz-az)*t/n)/CELL)
          if(seen.has(key))continue
          seen.add(key)
          if(!grid.has(key))grid.set(key,[])
          grid.get(key).push([line,i/2])
        }
      }
    }
  }
  return {lines,grid}
}

// The point `at` metres along a line, moved `side` metres away from the road.
function pointAt(line,at,side=0){
  const {pts,s}=line
  let j=0
  while(j<s.length-2&&s[j+1]<at)j++
  const f=(at-s[j])/((s[j+1]-s[j])||1)
  const ax=pts[j*2],az=pts[j*2+1],bx=pts[j*2+2],bz=pts[j*2+3]
  const len=hypot(bx-ax,bz-az)||1,off=side*line.out/len
  return [ax+(bx-ax)*f-(bz-az)*off,az+(bz-az)*f+(bx-ax)*off,atan2(bx-ax,-(bz-az))]
}

// Clear of the carriageway (some roads are wider than their class width) and
// not on the island between two carriageways. `out` is the side of the road.
export function onFootway(d,x,z,yaw,out){
  const [,,,,gap,width]=nearestRoad(d,x,z)
  if(gap<width/2+.8)return false
  const u=x+Math.cos(yaw)*out*5.5,v=z+Math.sin(yaw)*out*5.5
  const [,,,,far,other]=nearestRoad(d,u,v)
  return far>other/2
}

// A lane or path without a kerb, clear of any proper road.
function onLane(d,x,z){
  const [,,,,gap,width]=nearestRoad(d,x,z)
  return width<8||gap>width/2+.8
}

// `shadows` collects shadow casters (shadows.js).
export function crowd(scene,shadows){
  let cast=null,people=[],paths=null,town=null,seed=91,size=0,clock=0,quota=0,counted=null,last=null
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  // How many people the streets around (x, z) hold.
  function count(x,z){
    if(counted&&hypot(x-counted[0],z-counted[1])<25)return
    counted=[x,z]
    const seen=new Set(),n=Math.ceil(REACH/CELL),cx=floor(x/CELL),cz=floor(z/CELL)
    let sum=6
    for(let u=cx-n;u<=cx+n;u++)for(let v=cz-n;v<=cz+n;v++)for(const [line,j] of paths.grid.get(u+','+v)||[]){
      const key=line.pts[j*2]+','+line.pts[j*2+1]+','+line.out
      if(seen.has(key))continue
      seen.add(key)
      // The part of this stretch within reach.
      const steps=Math.ceil((line.s[j+1]-line.s[j])/8),len=(line.s[j+1]-line.s[j])/steps
      for(let i=0;i<steps;i++){
        const f=(i+.5)/steps,px=line.pts[j*2]+(line.pts[j*2+2]-line.pts[j*2])*f,pz=line.pts[j*2+1]+(line.pts[j*2+3]-line.pts[j*2+1])*f
        if(hypot(px-x,pz-z)<REACH)sum+=len*line.busy
      }
    }
    quota=min(size,floor(sum))
  }
  // A spot on a pavement near (x, z), clear of walls and off the carriageway.
  function spot(x,z,walls,far,side){
    const a=random()*Math.PI*2,r=far?REACH*(.55+.4*random()):4+(REACH-4)*random()**1.3
    const tx=x+Math.cos(a)*r,tz=z+Math.sin(a)*r
    const list=paths.grid.get(floor(tx/CELL)+','+floor(tz/CELL))
    if(!list)return null
    const [line,j]=list[floor(random()*list.length)]
    if(random()*.12>line.busy)return null
    if(line.shared)side*=.35
    // A point on the segment near the target spot.
    const ax=line.pts[j*2],az=line.pts[j*2+1],len=line.s[j+1]-line.s[j]
    const ux=(line.pts[j*2+2]-ax)/(len||1),uz=(line.pts[j*2+3]-az)/(len||1)
    const at=line.s[j]+max(0,min(len,(tx-ax)*ux+(tz-az)*uz+(random()-.5)*20))
    const [px,pz,yaw]=pointAt(line,at,side)
    if(hypot(px-x,pz-z)>REACH||hypot(px-x,pz-z)<3)return null
    if(walls){
      const [cx,cz]=collide(walls,px,pz,0,0,.35)
      if(hypot(cx-px,cz-pz)>.02)return null
    }
    return (line.shared?onLane(town,px,pz):onFootway(town,px,pz,yaw,line.out))?{line,at,x:px,z:pz,yaw,side}:null
  }
  function spawn(p,x,z,walls,far){
    for(let tries=0;tries<12;tries++){
      const place=spot(x,z,walls,far,(random()-.35)*1.7)
      if(!place)continue
      // Leave some room between people.
      if(people.some(o=>o!==p&&o.ready&&hypot(o.x-place.x,o.z-place.z)<2.4))continue
      const kind=p.kind,dir=random()<.5?1:-1
      const pace=kind.walk.stride/kind.walk.seconds*(.86+random()*.26)
      Object.assign(p,place,{dir,pace,go:pace,heading:0,phase:random(),scale:.95+random()*.09,
        look:outfit(random,kind.id),stuck:0,y:undefined,rest:0,until:clock+8+random()*50,idle:kind.idle,mate:null,dodge:0})
      p.yaw=p.heading=dir>0?place.yaw:place.yaw+Math.PI
      return true
    }
    return false
  }
  // Two people who stop to talk stand face to face, a step apart.
  function chat(p,other,walls){
    const a=random()*Math.PI*2,x=p.x+Math.sin(a)*.95,z=p.z-Math.cos(a)*.95
    if(walls){const [cx,cz]=collide(walls,x,z,0,0,.35);if(hypot(cx-x,cz-z)>.02)return}
    Object.assign(other,{line:p.line,at:p.at,side:p.side,dir:-p.dir,x,z,y:p.y,stuck:0,phase:random(),scale:.95+random()*.09,
      look:outfit(random,other.kind.id),pace:p.pace,ready:true,mate:p,dodge:0})
    p.mate=other;p.go=other.go=0;p.rest=other.rest=1
    p.heading=p.yaw=a;other.heading=other.yaw=a+Math.PI
    p.idle=p.kind.clips.talk||p.idle;other.idle=other.kind.clips.listen||other.idle
    p.until=other.until=clock+25+random()*50
  }
  return {
    get count(){return people.length},
    // Pedestrians as [x, z] for the player's collisions and sound.
    get people(){return people},
    get cast(){return cast},
    // Rebuild for a new town or a new crowd size.
    reset(d,n){
      cast?.dispose();cast=null
      people=[];town=d;size=n;paths=n?pavements(d):null;counted=null
    },
    // `floors` gives the pavement height so feet rest on the kerb, not the
    // road. `eye` is the camera, `detail` how far the finer bodies are used,
    // `posts` the tree trunks in the way.
    update(dt,player,walls,floors,eye,detail,posts=[]){
      if(!size||!peopleReady())return false
      if(!cast){
        cast=troupe(scene,shadows,size)
        for(let i=0;i<size;i++)people.push({ready:false,kind:cast.kinds[i*5%cast.kinds.length]})
      }
      clock+=dt
      // A jump to another place starts with a new set of people.
      if(last&&hypot(player.x-last[0],player.z-last[1])>45)for(const p of people)p.ready=false
      last=[player.x,player.z]
      count(player.x,player.z)
      cast.begin(eye,detail)
      for(const [i,p] of people.entries()){
        if(i>=quota){p.ready=false;continue}
        if(!p.ready||hypot(p.x-player.x,p.z-player.z)>REACH*1.1){
          if(p.mate){p.mate.mate=null;p.mate.go=p.mate.pace;p.mate=null}
          p.ready=spawn(p,player.x,player.z,walls,p.ready)
          if(!p.ready)continue
          const other=people[i+1]
          if(other&&!other.ready&&i%7===2)chat(p,other,walls)
        }
        // Stop for a while now and then, and walk on afterwards.
        if(clock>p.until&&p.go>0&&hypot(p.x-player.x,p.z-player.z)<4.5)p.until=clock+3
        if(clock>p.until){
          const stop=p.go>0
          p.go=stop?0:p.pace;p.until=clock+(stop?6+random()*22:20+random()*70);p.idle=p.kind.idle
          if(p.mate){p.mate.mate=null;p.mate=null}
        }
        p.rest+=((p.go?0:1)-p.rest)*min(1,dt*3.5)
        const speed=p.pace*(1-p.rest)
        if(speed>.03){
          let at=p.at+speed*dt*p.dir
          if(at<0||at>p.line.length){p.dir=-p.dir;at=max(0,min(p.line.length,at))}
          let [x,z,yaw]=pointAt(p.line,at,p.side+p.dodge)
          // Walk round the player: drift to one side from a few steps away.
          const u=Math.cos(yaw),v=Math.sin(yaw),ox=x-player.x,oz=z-player.z
          const clear=player.r+.75,aside=(ox*u+oz*v)*p.line.out-p.dodge,along=abs(ox*v-oz*u)
          let lean=0
          if(player.r>0&&along<4.5+player.r&&abs(aside)<clear){
            lean=(aside<0?-clear:clear)-aside
            // Not into the planters or off the kerb.
            if(!p.line.shared&&p.side+lean<-.6)lean=clear-aside
          }
          p.dodge+=max(-dt*.9,min(dt*.9,lean-p.dodge))
          const gap=hypot(ox,oz),room=player.r+.45
          if(gap<room&&gap>.01){x+=ox/gap*(room-gap);z+=oz/gap*(room-gap)}
          for(const [u,v,r] of posts){
            const ex=x-u,ez=z-v,d=hypot(ex,ez)
            if(d<r+.42&&d>.01){x+=ex/d*(r+.42-d);z+=ez/d*(r+.42-d)}
          }
          const [cx,cz]=walls?collide(walls,x,z,0,0,.3):[x,z]
          if(hypot(cx-x,cz-z)>.04){
            // A wall ahead: turn round, and give up on this spot if it keeps happening.
            p.dir=-p.dir
            if(++p.stuck>4)p.ready=false
          }else{
            p.at=at;p.x=x;p.z=z;p.heading=p.dir>0?yaw:yaw+Math.PI;p.stuck=0
            p.phase+=cycles(p.kind.walk,speed,p.scale,dt)
          }
        }
        p.yaw+=atan2(Math.sin(p.heading-p.yaw),Math.cos(p.heading-p.yaw))*min(1,dt*5)
        if(floors&&(speed>.03||p.y===undefined)){
          const y=floorAt(floors,p.x,p.z,2.2,p.y??.65)
          p.y=p.y===undefined?y:p.y+(y-p.y)*min(1,dt*10)
        }
        // Nobody fills the frame: skip a body right in front of the camera.
        if(hypot(p.x-eye.x,p.z-eye.z)<1.5&&abs(p.y+1-eye.y)<1.4)continue
        const breath=(clock/p.idle.seconds+i*.37)
        cast.add(p.kind.index,p.x,p.y??.65,p.z,p.yaw,p.scale,p.look,rowAt(p.kind.walk,p.phase),rowAt(p.idle,breath),p.rest)
      }
      cast.finish()
      return true
    },
    // How many people are within `r` metres, for the crowd sound.
    around(x,z,r){
      let n=0
      for(const p of people)if(p.ready&&abs(p.x-x)<r&&abs(p.z-z)<r)n++
      return n
    },
    get town(){return town}
  }
}
