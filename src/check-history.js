// Run from the project root. Validate the data and geometry used by the
// browser, including when switching back to a previously loaded year.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync,existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {makeModel} from './model.js'
import {townAt,years,firstYear} from './history.js'
import {crown} from './diamond.js'
import {shops} from './retail.js'
import {viewpoints} from './street-view.js'
import {shopRows,roadName} from './neighbourhood.js'
import {bays,catalog,fronts,origin} from './showrooms.js'
import {estateIDs,residences} from './estates.js'
import {homeYears} from './homes.js'
import {districtHomes,workshops,replacements} from './districts.js'
import {buildPlaces,isPresent,displayName,contains,STREET_VIEW} from './catalog.js'
import {wallIndex,wallBuilder,floorAt,collide,clearance,nearestRoad,RADIUS} from './walk.js'
import {rowAt,cycles,outfit} from './people.js'
import {makeLanes,simulateLanes} from './traffic.js'
import {car} from './drive.js'
import {pavements,onFootway} from './crowd.js'
import {QUALITY,chooseQuality} from './quality.js'
const read=path=>JSON.parse(readFileSync(path,'utf8'))
const raw=read('data/model.json'),timeline=read('data/history/timeline.json')
raw.timeline=timeline
raw.plans=read('data/dwellings.json')
raw.blocks=read('data/blocks.json')

test('历年时间轴与水面变化',()=>{
  assert.equal(timeline.tree.length*2,raw.trees.length)
  assert.equal(timeline.build.length,raw.build.length)
  assert.deepEqual(Object.keys(timeline.frames).map(Number),years)
  assert(timeline.changes.length>0)
  for(const p of timeline.changes){
    assert(!timeline.frames[2026].water.includes(p.i))
    assert(Math.max(...p.water.slice(0,2))>=27)
    assert(Math.max(...p.water.slice(2))<=15)
  }
})

test('地标、招牌、路名与街景视角',()=>{
  assert(bays.every(b=>catalog[b.id]&&b.w>0&&Number.isFinite(b.angle)))
  const north=raw.landmarks['利和中心'],south=raw.landmarks['万腾灯博']
  assert(north[1]<south[1]&&north[2]===305&&south[2]===42)
  assert(!raw.landmarks['利和灯博中心'])
  const panel=fronts.find(b=>b.name==='万腾灯博')
  assert(origin(panel,0,2.86)[0]<panel.x,'West sign must face outwards')
  assert.equal(new Set(viewpoints.map(p=>p[0])).size,48)
  assert(viewpoints.every(p=>p.slice(2,10).every(Number.isFinite)))
  assert(viewpoints.some(([slug,name])=>slug==='wanteng'&&name==='万腾灯博'))
  assert.equal(raw.blocks.styles.length,raw.build.length)
  const labels=new Set(raw.blocks.signs.map(([i])=>roadName(i)))
  assert(!labels.has('')&&labels.size<=128)
  assert(fronts.length<=18)
})

const sites=read('data/estates.json')
test('灯都华庭等楼盘替换原有轮廓',()=>{
  const dd=sites['灯都华庭']
  assert.equal(dd.villas.length,113)
  assert.equal(new Set(dd.villas.map(v=>v[5])).size,dd.villas.length)
  assert(dd.villas.every(([x,z,a,w,h,id])=>dd.replaced.includes(id)&&w>6&&h>7))
  assert.equal(estateIDs.size,Object.values(sites).reduce((n,s)=>n+s.replaced.length,0))
  assert([...estateIDs].every(id=>raw.build[id]&&!raw.blocks.fronts[id]))
  for(const [name,[stop]] of Object.entries(residences)){
    assert(viewpoints.some(v=>v[0]===stop))
    assert(sites[name].towers.length>0&&sites[name].water.length>0)
  }
})

test('海洲、曹步地名与补绘住宅',()=>{
  const localPlaces=read('data/district-places.json')
  assert.equal(new Set(localPlaces.map(p=>p.name)).size,localPlaces.length)
  for(const key of ['海洲','曹步']){
    assert(localPlaces.some(p=>p.district===key&&p.category==='村庄'))
    assert(localPlaces.some(p=>p.district===key&&p.category==='工业区'))
  }
  for(const p of localPlaces)assert(years.includes(p.first)&&Number.isFinite(p.x+p.z)&&p.note&&p.source)
  assert.equal(replacements.size,districtHomes.reduce((k,s)=>k+s.replaced.length,0))
  for(const id of replacements.keys())assert(raw.build[id]&&!raw.blocks.fronts[id]&&!estateIDs.has(id))
  assert.equal(homeYears['富都花园'],2015)
  assert(viewpoints.some(v=>v[0]==='fudu'&&v[1]==='富都花园'))
})

test('搜索地点目录',()=>{
  const town=townAt(raw,2026),old=townAt(raw,2000)
  const {points,streets,allPoints,streetView}=buildPlaces(town,read('data/places.json'),read('data/district-places.json'))
  assert.equal(streetView.name,STREET_VIEW)
  assert.equal(allPoints.length,points.length+streets.length)
  assert(points.length>100&&streets.length>0)
  points.forEach((p,i)=>{
    assert.equal(p.i,i,p.name)
    assert([p.x,p.z,p.h,p.dist,p.yaw,p.elev,p.ty].every(Number.isFinite),p.name)
    assert(p.name&&p.short&&p.category&&typeof p.info==='string',p.name)
  })
  assert(allPoints.every(p=>isPresent(p,town)||p.first>2026),'Every place is listed in 2026')
  assert(isPresent(points.find(p=>p.name==='海洲片区'),old))
  assert(!isPresent(streetView,old))
  assert.equal(displayName(points.find(p=>p.name==='苏炳添体育馆'),old),'古镇体育馆')
  assert.equal(displayName(points.find(p=>p.name==='苏炳添体育馆'),town),'苏炳添体育馆')
  // 古镇人民医院 2025 年 11 月迁到华博路新院区。
  const hospital=points.find(p=>p.name==='古镇人民医院'),former=points.find(p=>p.name==='古镇人民医院旧院区')
  assert(hospital&&former&&hospital.z<former.z)
  assert(isPresent(hospital,town)&&!isPresent(hospital,townAt(raw,2020)))
  assert(contains([0,0,10,0,10,10,0,10],5,5)&&!contains([0,0,10,0,10,10,0,10],15,5))
})

test('街头漫步：墙体碰撞与道路定位',()=>{
  // A 10 m square room, walls 3 m tall, as two triangles per side.
  const pos=[],ind=[]
  const corners=[[0,0],[10,0],[10,10],[0,10]]
  corners.forEach(([ax,az],i)=>{
    const [bx,bz]=corners[(i+1)%4],k=pos.length/3
    pos.push(ax,0,az,bx,0,bz,bx,3,bz,ax,3,az);ind.push(k,k+1,k+2,k,k+2,k+3)
  })
  const cells=wallIndex([{name:'test',kind:'wall',pos:new Float32Array(pos),ind:new Uint32Array(ind)},
    {name:'test',kind:'road',pos:new Float32Array(pos),ind:new Uint32Array(ind)}])
  // Walking east from the centre stops one radius short of the wall, and slides along it.
  const [x,z]=collide(cells,5,5,20,3)
  assert(Math.abs(x-(10-RADIUS))<.02&&z>7&&z<=10-RADIUS+.02,x+','+z)
  assert(clearance(cells,5,5,15,5)<.51&&clearance(cells,2,2,8,8)===1)
  // Roads only become walls when given a wall kind.
  assert.equal(wallIndex([{name:'r',kind:'road',pos:new Float32Array(pos),ind:new Uint32Array(ind)}]).size,0)
  const town=townAt(raw,2026),star=town.landmarks['星光联盟']
  const [rx,rz,,name,dist]=nearestRoad(town,star[0],star[1],true)
  assert(Number.isFinite(rx+rz)&&name&&dist<200,name+' '+dist)
  // The real town yields thousands of wall segments, and the road surface
  // beside Star Alliance is found about 0.7 m up.
  const build=wallBuilder(makeModel(town,true))
  while(!build.step(50));
  assert(build.cells.size>10000,String(build.cells.size))
  const ground=floorAt(build.floors,rx,rz)
  assert(ground>.4&&ground<1,String(ground))
  // Pavements for the crowd run beside the roads, mostly clear of walls, and
  // the lanes without kerbs have people as well.
  const {lines}=pavements(town),kerbed=lines.filter(l=>!l.shared)
  let clear=0,tried=0,foot=0
  for(const line of kerbed.slice(0,200)){
    const [px,pz,qx,qz]=line.pts,[cx,cz]=collide(build.cells,px,pz,0,0,.35)
    tried++;if(Math.hypot(cx-px,cz-pz)<.02)clear++
    if(onFootway(town,(px+qx)/2,(pz+qz)/2,Math.atan2(qx-px,pz-qz),line.out))foot++
  }
  assert(kerbed.length>300&&clear>tried*.6,kerbed.length+' '+clear+'/'+tried)
  assert(foot>tried*.6,'off the carriageway '+foot+'/'+tried)
  assert(lines.length-kerbed.length>1000&&lines.every(l=>l.busy>0&&l.length>=20))
})

// Models built in Blender. Each file is a JSON header followed by the arrays.
function unpack(path){
  const raw=readFileSync(path),bytes=raw[0]===31&&raw[1]===139?gunzipSync(raw):raw,size=bytes.readUInt32LE(0)
  return [JSON.parse(bytes.subarray(4,4+size)),bytes.length-4-size]
}
test('街头的人物、树木和车辆模型',()=>{
  const [cast,room]=unpack('data/people/people.bin'),clips=new Map(cast.clips.map(c=>[c.id,c]))
  assert.equal(cast.people.length,10)
  for(const p of cast.people){
    // An ordinary height, a walk, a way to stand and a texture. Bodies are
    // stored around the hips.
    const tall=p.hi[1]-p.lo[1]
    assert(tall>1.45&&tall<1.95&&p.lo[1]<-.6&&p.lo[1]>-1.05,p.id+' '+p.lo[1]+' '+tall)
    assert(clips.get(p.walk).stride>1&&clips.has(p.idle)&&existsSync('data/people/'+p.atlas),p.id)
    assert.equal(p.joints.length,cast.names.length,p.id)
    for(const id of Object.keys(p.lift))assert.equal(p.lift[id].length,clips.get(id).frames,p.id+' '+id)
    for(const l of p.lods)assert(l.count<65536&&l.verts+l.count*24<=room&&l.index+l.tris*6<=room,p.id)
  }
  assert(cast.people.some(p=>p.id==='hero'&&p.run==='run'))
  // One cycle of a walk covers its stride, so feet do not slide.
  const step={row:40,frames:32,lead:0,stride:1.4}
  assert(Math.abs(cycles(step,1.4,1,1)-1)<1e-9&&rowAt(step,0)===40&&rowAt(step,2.5)===56)
  let k=0;const look=outfit(()=>(k=(k+.37)%1),'uncle')
  assert([look.top,look.bottom,look.hair].every(c=>c.length===3&&c.every(v=>v>=0&&v<=1)))

  const [plants]=unpack('data/plants/plants.bin')
  assert(existsSync('data/plants/plants.webp')&&plants.kinds.length===7)
  // Plants are about one unit tall, so that each can be scaled to its height.
  // Shrubs reach a little into the soil.
  for(const p of plants.kinds)assert(p.lo[1]>-.6&&p.hi[1]>.45&&p.hi[1]<1.2&&p.lods.length===2,p.id+' '+p.lo[1]+' '+p.hi[1])

  const [cars]=unpack('data/cars/cars.bin')
  assert(existsSync('data/cars/cars.webp')&&existsSync('data/cars/cars-mask.webp'))
  assert.deepEqual(cars.kinds.map(c=>c.id),['sedan','suv','van','truck'])
  for(const c of cars.kinds){
    const long=c.hi[0]-c.lo[0],tall=c.hi[1]-c.lo[1],[front,rear]=c.wheels
    assert(long>4.3&&long<6.6&&tall>1.35&&tall<2.9&&Math.abs(c.lo[1])<.03,c.id+' '+long+' '+tall)
    assert(front>0&&rear<0&&front<c.hi[0]&&rear>c.lo[0]&&c.plates.length===2,c.id)
  }
})

test('车流与驾驶',()=>{
  // Cars stop for someone standing in their lane, then drive on.
  const town=townAt(raw,2026),lanes=makeLanes(town)
  const lane=lanes.find(l=>l.cars.length>2&&l.length>300),first=lane.cars[0]
  const ahead=[...Array(1)].map(()=>{
    const p=lane.p,s=lane.reverse?lane.length-first.at-30:first.at+30
    let j=0;while(j<p.length-2&&p[j+1].s<s)j++
    return {x:p[j].x+p[j].dx*(s-p[j].s),z:p[j].z+p[j].dz*(s-p[j].s),r:.6}
  })
  for(let i=0;i<120;i++)simulateLanes([lane],.1,ahead)
  assert(first.v<.5,'car should stop, v='+first.v)
  const near=simulateLanes([lane],.1,ahead)
  assert(near.length>0)
  for(let i=0;i<80;i++)simulateLanes([lane],.1,null)
  assert(first.v>lane.speed*.7,'car should move on, v='+first.v)
  // Driving: a car gets up to speed, turns right on D and stops at a wall.
  const c=car();c.place(0,0,0)
  for(let i=0;i<100;i++)c.step(.05,{throttle:1,steer:0},null,null,[])
  assert(c.v>11&&c.z<-30,c.v+' '+c.z)
  const before=c.yaw
  for(let i=0;i<20;i++)c.step(.05,{throttle:1,steer:1},null,null,[])
  assert(c.yaw>before+.2)
  const pos=[],ind=[]
  pos.push(-20,0,-8,20,0,-8,20,3,-8,-20,3,-8);ind.push(0,1,2,0,2,3)
  const wall=wallIndex([{name:'w',kind:'wall',pos:new Float32Array(pos),ind:new Uint32Array(ind)}])
  const d=car();d.place(0,10,0)
  for(let i=0;i<120;i++)d.step(.05,{throttle:1,steer:0},wall,null,[])
  assert(d.z>-8+2.2&&d.v<5,d.z+' '+d.v)
  // Phones start one quality level down; the URL can ask for any level.
  assert.equal(chooseQuality(null,true),'mid');assert.equal(chooseQuality(null,false),'high')
  assert.equal(chooseQuality('low',false),'low')
  assert(QUALITY.low.crowd<QUALITY.mid.crowd&&QUALITY.mid.crowd<QUALITY.high.crowd)
})

// 2026 年先后检查两次：第二次模拟从其他年份切回，网格规模必须一致。
const times=new Map()
for(const [step,year] of [2026,...years].entries()){
  test(year+' 年场景'+(step&&year===2026?'（切回后重新载入）':''),()=>{
    const d=townAt(raw,year)
    assert.equal(readFileSync('data/history/'+year+'.webp').toString('ascii',8,12),'WEBP')
    assert.equal(d.rail.length>0,year>=2015)
    assert.equal(d.roadNames.has('中山西环高速'),year>=2025)
    assert.equal(d.roadNames.has('广佛江珠高速'),year>=2020)
    assert.equal(d.roadNames.has('古镇快线'),year>=2015)
    assert(d.roads.every(Boolean)&&d.water.every(Boolean))
    const meshes=makeModel(d),names=new Set(meshes.map(m=>m.name))
    assert.equal(d.lanes.length>0,year===2026)
    assert.equal(d.laneStops.length,year===2026?3:0)
    assert.equal([...names].filter(n=>n.startsWith('支路估绘')).length,year===2026?3:0)
    if(year===2026){
      const exportData=read('data/支路估绘.geojson').features
      assert.equal(exportData.length,d.lanes.length)
      assert.equal(d.roads.length,timeline.frames[year].roads.length)
      for(const [i,[kind,width,a]] of d.lanes.entries()){
        assert(kind>=0&&kind<3&&width>=1.6&&width<=4.6&&a.length>=4&&a.length%2===0&&a.every(Number.isFinite))
        const f=exportData[i]
        assert(f.properties.status==='estimated'&&f.properties.navigation===false)
        assert.equal(f.geometry.coordinates.length*2,a.length)
        f.geometry.coordinates.forEach(([x,z],j)=>{
          assert(Math.abs((x-113.185)*102800-a[2*j])<.01&&Math.abs((22.62-z)*110750-a[2*j+1])<.01)
        })
      }
    }
    for(const name of Object.keys(residences)){
      for(const kind of ['solid','wall','glass','water'])
        assert.equal(meshes.some(m=>m.name===name&&m.kind===kind),year>=2025,year+' '+name+' '+kind)
    }
    assert.equal(meshes.some(m=>m.name==='灯都华庭'&&m.kind==='clay'),year>=2025)
    assert.equal(meshes.some(m=>m.name==='大信新都汇'&&m.kind==='water'),year>=2025)
    for(const site of workshops){
      for(const kind of ['shed','sheet','shutter'])
        assert.equal(meshes.some(m=>m.name===site.name&&m.kind===kind),year>=site.first,year+' '+site.name+' '+kind)
    }
    for(const site of districtHomes){
      const finished=year>=site.first&&site.towers.some((_,i)=>site.works?.[year]?.[i]===undefined)
      assert.equal(meshes.some(m=>m.name===site.name&&m.kind==='wall'),finished,year+' '+site.name+' façade')
    }
    const gates={...homeYears,'利和幸福华庭':2020,'广珠城际 · 江门线':2015}
    for(const name of Object.keys(raw.landmarks))gates[name]=firstYear(name)
    for(const [name,spec] of Object.entries(shops))gates[name]=spec[3]
    for(const [name,start] of Object.entries(gates)){
      assert(years.includes(start),name)
      assert.equal(names.has(name),year>=start,year+' '+name)
    }
    for(const item of ['中兴大道 · 停放的电动车','中兴大道 · 绿化','中兴大道 · 石材铺地','星光联盟 · 入口设施'])
      assert.equal(names.has(item),year>=2025,year+' '+item)
    if(year>=2025){
      assert(timeline.frames[year].roads.every((id,i)=>id===i))
      assert([...shopRows(d)].every(b=>b.span>0&&b.category>=0&&b.category<30))
      for(const kind of ['sheet','clay','shutter','solar','shed'])
        assert(meshes.some(m=>m.kind===kind&&m.uv?.length*3===m.pos.length*2))
    }
    for(const mall of ['星光联盟','世贸新天地','万腾灯博'])
      for(const kind of ['shopGlass','display','backdrop'])
        assert.equal(meshes.some(m=>m.name===mall&&m.kind===kind),year>=2025,year+' '+mall+' '+kind)
    const diamond=meshes.find(m=>m.name==='时代广场'&&m.kind==='diamond')
    assert.equal(Boolean(diamond),names.has('时代广场'))
    if(diamond){
      const top=Math.max(...diamond.pos.filter((_,i)=>i%3===1))
      assert(Math.abs(top-d.landmarks['时代广场'][2]-crown.rise)<.001)
    }
    let count=0
    for(const m of meshes){
      assert(m.pos.every(Number.isFinite)&&m.norm.every(Number.isFinite),m.name)
      if(m.uv)assert(m.uv.every(Number.isFinite),m.name)
      assert(m.ind.every(i=>i*3<m.pos.length),m.name)
      count+=m.ind.length/3
    }
    if(times.has(year))assert.equal(times.get(year),count)
    times.set(year,count)
    console.log(year,d.roads.length,'road segments',d.water.length,'water polygons',count,'triangles')
  })
}

// Validate the close-up paths too. The static export intentionally omits
// the fine rails, grilles, pots and foliage streamed by the web viewer.
const {bespoke,forms,profile,detailsGrid,fittings}=await import('./dwellings.js')
const {pickedHouse}=await import('./nearby.js')
test('近景门窗与点选住宅',()=>{
  assert.equal(raw.plans.length,raw.build.length)
  assert.equal(raw.count,raw.build.length+Object.keys(raw.landmarks).length)
  const town=townAt(raw,2026),grid=detailsGrid(town)
  const seen=new Set(bespoke)
  let faces=0
  for(const ids of grid.values()){
    for(const id of ids){
      assert(!seen.has(id))
      seen.add(id)
      const p=profile(town,id)
      assert(Object.values(p).every(Number.isFinite)&&forms[p.form]&&p.floors>=1&&p.w>0)
      assert(town.blocks.roofs[id]||town.plans[id].length===7)
    }
    const pieces=fittings(town,ids)
    assert(pieces.some(m=>m.kind==='solid'))
    for(const m of pieces){
      assert(m.pos.every(Number.isFinite)&&m.norm.every(Number.isFinite))
      if(m.uv)assert(m.uv.length*3===m.pos.length*2&&m.uv.every(Number.isFinite))
      assert(m.ind.every(i=>i*3<m.pos.length))
      faces+=m.ind.length/3
    }
  }
  assert.equal(seen.size,raw.build.length)
  assert.equal(detailsGrid(townAt(raw,2020)).size,0)
  const hit={object:{userData:{hits:[0,7,24,13,87,110]}}}
  for(const [faceIndex,id] of [[0,7],[23,7],[24,13],[86,13],[87,110]])assert.equal(pickedHouse({...hit,faceIndex}),id)
  console.log(seen.size-bespoke.size,'ordinary building fronts,',bespoke.size,'custom site footprints,',
    Object.keys(raw.landmarks).length,'landmarks,',faces,'close-up triangles across',grid.size,'cells')
})
