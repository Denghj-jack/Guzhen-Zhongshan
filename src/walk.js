// Collision and ground for street level. Walls come from the static town
// meshes: every near-vertical triangle that crosses knee or head height above
// the road becomes a short 2D segment, so landmarks, estates and ordinary
// houses all block the walker and the car without a separate collision model.
// Near-flat faces of roads, pavements and plinths give the ground height.
import {roadName} from './neighbourhood.js'
const {abs,min,max,hypot,sin,cos,atan2,floor,PI}=Math

export const EYE=1.62,RADIUS=.4,WALK=1.6,RUN=5.2
// Streets and pavements sit about 0.6 m above the model's zero, so walls are
// cut at roughly knee and head height above the road.
const BANDS=[1.05,1.8],CELL=8
// Floors the walker or a car can stand on: near-flat faces below 2.2 m.
const FLOOR=new Set(['ground','road','solid','paving','garden','grass','park','pitch','lane','line'])
// Ground cover, roads, water and foliage never block the way.
const OPEN=new Set(['ground','base','garden','road','line','water','grass','paving','tree','grove','wood','park','pitch','lane','light','ice'])

// Index wall segments in 8 m cells. `meshes` are makeModel() results. The
// work is split into slices so a caller can spread it over several frames:
// wallBuilder(meshes) returns {cells, floors, step(ms)}, where step() works
// for about `ms` milliseconds and returns true once every mesh is indexed.
// `floors` answers heights once the index is complete (see floorAt).
const key=(x,z)=>(x+32768)*65536+z+32768
export function wallBuilder(meshes){
  const lists=new Map(),cells=new Map(),floorLists=new Map(),plane=[]
  const floors={cells:new Map(),data:null}
  // Store a flat triangle as its corners and the plane y = a + b·x + c·z.
  const putFloor=(p,a,b,c,ny,nx,nz)=>{
    const ax=p[a],az=p[a+2],bx=p[b],bz=p[b+2],cx=p[c],cz=p[c+2]
    const z0=min(az,bz,cz),z1=max(az,bz,cz)
    const id=plane.length/9
    plane.push(ax,az,bx,bz,cx,cz,p[a+1]+(nx*ax+nz*az)/ny,-nx/ny,-nz/ny)
    // Long road strips cross many cells, so fill only the cells each row of
    // the triangle covers rather than its bounding box.
    const edges=[[ax,az,bx,bz],[bx,bz,cx,cz],[cx,cz,ax,az]]
    for(let row=floor(z0/CELL);row<=floor(z1/CELL);row++){
      const lo=max(z0,row*CELL),hi=min(z1,row*CELL+CELL)
      let x0=Infinity,x1=-Infinity
      for(const [px,pz,qx,qz] of edges){
        for(const zz of [lo,hi]){
          if((pz-zz)*(qz-zz)>0)continue
          const x=pz===qz?min(px,qx):px+(qx-px)*(zz-pz)/(qz-pz)
          x0=min(x0,x,pz===qz?max(px,qx):x);x1=max(x1,x,pz===qz?max(px,qx):x)
        }
        if(pz>=lo&&pz<=hi){x0=min(x0,px);x1=max(x1,px)}
      }
      for(let col=floor(x0/CELL);col<=floor(x1/CELL);col++){
        const k=key(col,row)
        let list=floorLists.get(k)
        if(!list)floorLists.set(k,list=[])
        list.push(id)
      }
    }
  }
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
  const todo=meshes.filter(m=>!m.name.startsWith('支路估绘')&&(FLOOR.has(m.kind)||!OPEN.has(m.kind)))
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
      const p=todo[mesh].pos,ind=todo[mesh].ind,kind=todo[mesh].kind
      const wall=!OPEN.has(kind),ground=FLOOR.has(kind)
      const stop=min(ind.length,tri+12000)
      for(;tri<stop;tri+=3){
        const a=ind[tri]*3,b=ind[tri+1]*3,c=ind[tri+2]*3
        const ay=p[a+1],by=p[b+1],cy=p[c+1]
        const lo=min(ay,by,cy),hi=max(ay,by,cy)
        const flat=ground&&hi<2.2
        if(!flat&&(!wall||hi<BANDS[0]||lo>BANDS[1]))continue
        const ux=p[b]-p[a],uy=by-ay,uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=cy-ay,vz=p[c+2]-p[a+2]
        const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,n2=nx*nx+ny*ny+nz*nz
        if(flat&&ny*ny>.8*n2){putFloor(p,a,b,c,ny,nx,nz);continue}
        // Skip floors, roofs and gentle slopes: walls are near vertical.
        if(!wall||hi<BANDS[0]||lo>BANDS[1]||ny*ny>.25*n2)continue
        for(const h of BANDS){
          if(lo>h||hi<h)continue
          n=0;cross(p,a,b,h);cross(p,b,c,h);cross(p,c,a,h)
          if(n===2&&hypot(hx-sx,hz-sz)>.05)put(hx,hz,sx,sz)
        }
      }
      if(tri>=ind.length)mesh++,tri=0
      if(performance.now()>until)return false
    }
    if(lists.size||floorLists.size){
      for(const [k,list] of lists)cells.set(k,Float32Array.from(list))
      for(const [k,list] of floorLists)floors.cells.set(k,Int32Array.from(list))
      floors.data=Float32Array.from(plane)
      lists.clear();floorLists.clear();plane.length=0
    }
    return true
  }
  return {cells,floors,step}
}

// Build the whole index at once (tests, and walking before a slice finished).
export function wallIndex(meshes){
  const build=wallBuilder(meshes)
  build.step()
  return build.cells
}

// Height of the highest floor under (x, z) that is no higher than `top`, or
// `fallback` where nothing is indexed there.
export function floorAt(floors,x,z,top=2.2,fallback=null){
  const list=floors.data&&floors.cells.get(key(floor(x/CELL),floor(z/CELL)))
  if(!list)return fallback
  const f=floors.data
  let best=-Infinity
  for(let i=0;i<list.length;i++){
    const o=list[i]*9,ax=f[o],az=f[o+1],bx=f[o+2],bz=f[o+3],cx=f[o+4],cz=f[o+5]
    const d1=(x-bx)*(az-bz)-(ax-bx)*(z-bz),d2=(x-cx)*(bz-cz)-(bx-cx)*(z-cz),d3=(x-ax)*(cz-az)-(cx-ax)*(z-az)
    if((d1<0||d2<0||d3<0)&&(d1>0||d2>0||d3>0))continue
    const y=f[o+6]+f[o+7]*x+f[o+8]*z
    if(y<=top+1e-3&&y>best)best=y
  }
  return best>-Infinity?best:fallback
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
