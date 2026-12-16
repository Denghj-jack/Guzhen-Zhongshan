// Pedestrians on the pavements around the walker or the driven car. They walk
// along lines set back from the kerb of the wider roads, turn round at the
// end of a street or before a wall, step aside for the player and come back
// near the player once they fall too far behind.
import {crowdMesh,outfit,stepPhase,runAmount} from './person.js'
import {collide,floorAt,nearestRoad} from './walk.js'
const {hypot,min,max,floor,atan2,abs}=Math
const CELL=64,REACH=115

// Pavement lines: each road of 8 m or more, offset to both kerbs.
export function pavements(d){
  const lines=[],grid=new Map()
  for(const [k,w,a] of d.roads){
    if(!k||w<8||a.length<4)continue
    for(const side of [1,-1]){
      const off=side*(w/2+1.5),pts=[],s=[0]
      for(let i=0;i<a.length;i+=2){
        // Average the normals of the two segments that meet at this point.
        const px=a[i-2]??a[i],pz=a[i-1]??a[i+1],nx=a[i+2]??a[i],nz=a[i+3]??a[i+1]
        let ux=nx-px,uz=nz-pz;const len=hypot(ux,uz)||1;ux/=len;uz/=len
        pts.push(a[i]-uz*off,a[i+1]+ux*off)
        if(i)s.push(s.at(-1)+hypot(pts.at(-2)-pts.at(-4),pts.at(-1)-pts.at(-3)))
      }
      if(s.at(-1)<20)continue
      const line={pts,s,length:s.at(-1)}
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

function pointAt(line,at){
  const {pts,s}=line
  let j=0
  while(j<s.length-2&&s[j+1]<at)j++
  const f=(at-s[j])/((s[j+1]-s[j])||1)
  const ax=pts[j*2],az=pts[j*2+1],bx=pts[j*2+2],bz=pts[j*2+3]
  return [ax+(bx-ax)*f,az+(bz-az)*f,atan2(bx-ax,-(bz-az))]
}

export function crowd(scene){
  let mesh=null,people=[],paths=null,town=null,seed=91
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function spawn(person,x,z,walls,far){
    // Try a few nearby pavement lines; keep clear of walls.
    for(let tries=0;tries<12;tries++){
      const a=random()*Math.PI*2,r=far?REACH*(.55+.4*random()):REACH*random()
      const key=floor((x+Math.cos(a)*r)/CELL)+','+floor((z+Math.sin(a)*r)/CELL)
      const list=paths.grid.get(key)
      if(!list)continue
      const [line,j]=list[floor(random()*list.length)]
      // A point on the segment near the target spot.
      const ax=line.pts[j*2],az=line.pts[j*2+1],len=line.s[j+1]-line.s[j]
      const ux=(line.pts[j*2+2]-ax)/(len||1),uz=(line.pts[j*2+3]-az)/(len||1)
      const tx=x+Math.cos(a)*r,tz=z+Math.sin(a)*r
      const along=max(0,min(len,(tx-ax)*ux+(tz-az)*uz+(random()-.5)*20))
      const at=line.s[j]+along,[px,pz]=pointAt(line,at)
      if(hypot(px-x,pz-z)>REACH)continue
      if(walls){
        const [cx,cz]=collide(walls,px,pz,0,0,.35)
        if(hypot(cx-px,cz-pz)>.02)continue
      }
      // Not on a carriageway: some roads are wider than their class width.
      const [,,,,gap,width]=nearestRoad(town,px,pz)
      if(gap<width/2+.8)continue
      Object.assign(person,{line,at,dir:random()<.5?1:-1,x:px,z:pz,yaw:0,phase:random()*6.3,
        pace:random()<.16?0:1.05+random()*.55,look:outfit(random),stuck:0,y:undefined})
      return true
    }
    return false
  }
  return {
    get count(){return people.length},
    // Pedestrians as [x, z] for the player's collisions and sound.
    get people(){return people},
    // Rebuild for a new town or a new crowd size.
    reset(d,size){
      if(mesh){for(const m of mesh)m.dispose();mesh=null}
      people=[];town=d;paths=size?pavements(d):null
      if(!size)return
      mesh=[0,1,2,3].map(style=>crowdMesh(scene,Math.ceil(size/4)+1,style))
      for(let i=0;i<size;i++)people.push({ready:false,style:i%4})
    },
    hide(){for(const m of mesh||[])m.finish(0)},
    // `floors` gives the pavement height so feet rest on the kerb, not the road.
    update(dt,player,walls,floors){
      if(!mesh)return false
      const used=[0,0,0,0]
      for(const p of people){
        if(!p.ready||hypot(p.x-player.x,p.z-player.z)>REACH*1.1){
          p.ready=spawn(p,player.x,player.z,walls,p.ready)
          if(!p.ready)continue
        }
        if(p.pace){
          const step=p.pace*dt*p.dir
          let at=p.at+step
          if(at<0||at>p.line.length){p.dir=-p.dir;at=max(0,min(p.line.length,at))}
          let [x,z,yaw]=pointAt(p.line,at)
          // Make room for the player: step sideways out of the way.
          const ox=x-player.x,oz=z-player.z,gap=hypot(ox,oz),room=player.r+.55
          if(gap<room&&gap>.01){x+=ox/gap*(room-gap);z+=oz/gap*(room-gap)}
          const [cx,cz]=walls?collide(walls,x,z,0,0,.3):[x,z]
          if(hypot(cx-x,cz-z)>.04){
            // A wall ahead: turn round, and give up on this spot if it keeps happening.
            p.dir=-p.dir
            if(++p.stuck>4)p.ready=false
          }else{
            p.at=at;p.x=x;p.z=z;p.yaw=p.dir>0?yaw:yaw+Math.PI;p.stuck=0
            p.phase=stepPhase(p.phase,p.pace,dt)
          }
        }else{
          // Standing still, turning slowly to look around.
          p.yaw+=Math.sin(p.phase+=dt*.4)*dt*.3
        }
        const m=mesh[p.style],i=used[p.style]++
        if(floors&&(p.pace||p.y===undefined))p.y=floorAt(floors,p.x,p.z,2.2,p.y??.65)
        m.place(i,p.x,p.z,p.yaw,p.phase,p.pace?1:0,runAmount(p.pace),p.look,p.y??.65)
      }
      mesh.forEach((m,k)=>m.finish(used[k]))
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
