import {nearby,pickedHouse,inspectionPose} from './nearby.js'
import {profile,forms,isCustom} from './dwellings.js'
import {gardenMaterial,canalReflection} from './estate-view.js'
import {residences} from './estates.js'
import {landCover,landMaterial} from './ground.js'
import {greenery,greeneryShadow,cleared} from './foliage.js'
import {streetCamera} from './street-view.js'
import {streetMaterial,reflectedLight} from './avenue-light.js'
import {avenueArt} from './avenue-art.js'
import {crown} from './diamond.js'
import {createTraffic} from './traffic.js'
import {trafficLights} from './signals.js'
import signalData from '../data/signals.json'
import {streetLights} from './streets.js'
import {glazing,signs} from './glazing.js'
import {fronts} from './facade.js'
import {ground} from './pavement.js'
import {LAMPS,setLamps} from './lamps.js'
import {housing} from './homes.js'
import {townAt,years,dates} from './history.js'
import basePlaces from '../data/places.json'
import districtPlaces from '../data/district-places.json'
import {replacements} from './districts.js'
import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {gunzipSync,strFromU8} from 'fflate'
import {makeModel,Mesh} from './model.js'
import {icon} from './icons.js'
import {skyDome,lightPoolCanvas} from './sky.js'
import {buildPlaces,contains,districtNames,isPresent as present,displayName as placeName} from './catalog.js'
import {railTrain} from './train.js'
import {stops} from './comparisons.js'
import {wallBuilder} from './walk.js'
import {walker} from './street.js'
import {crowd as makeCrowd} from './crowd.js'
import {streetSound,rainField} from './ambience.js'
import {QUALITY,chooseQuality} from './quality.js'
import {loadPeople} from './people.js'
import {loadPlants,garden} from './plants.js'
import {loadCars,fleet,gleam} from './cars.js'
import {movingShadows} from './shadows.js'
import {film} from './film.js'
const $=id=>document.getElementById(id),{cos,sin,PI,max,min,abs,round,hypot}=Math
document.querySelectorAll('i[data-ic]').forEach(el=>el.outerHTML=icon(el.dataset.ic))
// The offline page embeds the gzipped scene as base64 (PACK). The online page
// fetches the same gzipped bytes from PACK_URL so that the browser can cache
// them and the HTML stays small. Everything below runs once the scene is read.
const unpack=bytes=>JSON.parse(strFromU8(gunzipSync(bytes)))
if(typeof PACK==='string')start(unpack(Uint8Array.from(atob(PACK),c=>c.charCodeAt(0))))
else fetch(PACK_URL)
  .then(r=>{if(!r.ok)throw Error('Scene download failed: '+r.status);return r.arrayBuffer()})
  .then(b=>start(unpack(new Uint8Array(b))))
  // Rethrow outside the promise so that the page's error handler shows it.
  .catch(e=>setTimeout(()=>{throw e}))
function start(source){
let d=townAt(source,2026)
$('stats').textContent='镇域模型约 '+d.area+' km²，采用 '+d.count.toLocaleString()+' 个建筑轮廓，另补建住宅组团。'
const pressed=(id,b)=>$(id).setAttribute('aria-pressed',String(b))
$('about').onclick=()=>$('info').showModal();$('closeInfo').onclick=()=>$('info').close()
const mobile=matchMedia('(pointer:coarse)').matches||innerWidth<760
const stage=$('stage'),gl=stage.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'})
if(!gl){
  $('splash').hidden=true;$('ui').hidden=true;$('fallback').hidden=false
  for(let i=1;i<=3;i++)$('image'+i).onclick=()=>{
    $('still').src=STILLS[i-1];$('stillLabel').textContent='2026 · 三维模型';$('still').alt='灯都古镇三维渲染图'
    for(const b of $('stillYears').children)b.setAttribute('aria-pressed','false')
  }
  $('still').src=STILLS[0]
  for(const [i,year] of years.entries()){
    const b=document.createElement('button');b.textContent=year
    b.onclick=()=>{
      for(const item of $('stillYears').children)item.setAttribute('aria-pressed',String(item===b))
      $('still').alt=year+' 年古镇卫星图';$('still').src=ARCHIVE[i];$('stillLabel').textContent=dates[i]+' · '+(i<4?'USGS Landsat':'Copernicus Sentinel-2')}
    $('stillYears').append(b)
  }
}else init()
function init(){
const scene=new T.Scene(),cam=new T.PerspectiveCamera(38,innerWidth/innerHeight,2,50000),r=new T.WebGLRenderer({canvas:stage,context:gl,antialias:true,alpha:false})
let quality=chooseQuality(new URLSearchParams(location.search).get('quality'),mobile)
r.setPixelRatio(min(devicePixelRatio,QUALITY[quality].ratio));r.setSize(innerWidth,innerHeight,false)
r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap;r.shadowMap.autoUpdate=false
const controls=new OrbitControls(cam,stage)
controls.minDistance=42;controls.maxDistance=32000;controls.maxPolarAngle=PI*.471;controls.enableDamping=true;controls.dampingFactor=.14
controls.screenSpacePanning=false;controls.rotateSpeed=.65;controls.zoomSpeed=1.05
const sky=new T.HemisphereLight(0xeaf6ff,0xe3d4cb,1.62),sun=new T.DirectionalLight(0xfff1d7,2.03)
scene.add(sky,sun,sun.target)
sun.castShadow=QUALITY[quality].shadow>0;sun.shadow.mapSize.setScalar(QUALITY[quality].shadow||2048);sun.shadow.bias=-.00014;sun.shadow.normalBias=.55;sun.shadow.radius=2
const V=T.Vector3,v=new V(),sph=new T.Spherical(),focus=controls.target
const shadows=movingShadows(r,scene,sun,cam),picture=film(r,sun)
let lastShadow=new V(100000,0,0),shadowSpan=0
function skyPosition(force=false){
  const dist=cam.position.distanceTo(focus)
  const low=avenue.active||walk.active
  let span=low?max(130,cam.position.y*3.65):max(460,min(7600,dist*.86))
  sun.shadow.normalBias=low?.074:.55
  sun.shadow.bias=low?-.000025:-.00014
  if(!force&&lastShadow.distanceTo(focus)<span*.21&&abs(span-shadowSpan)<span*.34)return
  shadowSpan=span;lastShadow.copy(focus)
  const c=sun.shadow.camera
  c.left=-span;c.right=span;c.top=span;c.bottom=-span;c.near=1;c.far=span*5+3000;c.updateProjectionMatrix()
  sun.position.set(-.87,1.05*(1-.72*sunDip),.56).normalize().multiplyScalar(hypot(-.87,1.05,.56)*(span*1.36+400)).add(focus);sun.target.position.copy(focus)
  r.shadowMap.needsUpdate=true
}
const tex={},materials={},blocks=[]
let needs=true
for(let [key,dat] of Object.entries(TX)){
  const t=new T.TextureLoader().load(dat,()=>{needs=true})
  t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;tex[key]=t
  // Storeys count down from the roof, like the rows of these pictures.
  if(/^(wall|village|glass)/.test(key))t.flipY=false
}
function mat(k){
  if(materials[k])return materials[k]
  if(k==='grove')return materials[k]=greenery()
  const par={vertexColors:true,side:T.DoubleSide}
  if(k==='garden')return materials[k]=gardenMaterial(par)
  if(k==='base'||k==='ground')return materials[k]=landMaterial(par)
  if(tex[k])par.map=tex[k]
  if(k==='village')par.emissiveMap=tex.wallLit
  if(tex[k+'Lit'])par.emissiveMap=tex[k+'Lit']
  const material=streetMaterial(k,par) || (k==='diamond'
    ?new T.MeshPhongMaterial({...par,specular:0xf7ffff,shininess:52})
    :new T.MeshLambertMaterial(par))
  // Illuminate the facets without flattening the contrast between cuts.
  if(k==='diamond')material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
      'totalEmissiveRadiance *= vColor.rgb;')
  }
  if(k==='wall'||k==='village'||k==='glass')glazing(material,k==='glass')
  return materials[k]=material
}
const bg=new T.Color(),haze=new T.Color()
const dome=skyDome(bg);scene.add(dome)
scene.background=bg;scene.fog=new T.Fog(0xd8e7ea,2700,8200)
const lightCanvas=lightPoolCanvas()
const reflect=canalReflection(r,scene,cam,sun,sky,dome,mobile)
const city=new T.Group()
scene.add(city)
const trees=garden(scene,shadows,cleared),motors=fleet(scene,shadows,[14,90])
let loadedYear=0,dots,traffic,art,pools,signals
function addMesh(m,pick=true){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(m.pos,3))
  geo.setAttribute('normal',new T.BufferAttribute(m.norm,3))
  geo.setAttribute('color',new T.BufferAttribute(m.col,4,true))
  geo.setIndex(new T.BufferAttribute(m.ind,1))
  if(m.uv)geo.setAttribute('uv',new T.BufferAttribute(m.uv,2))
  if(m.root)geo.setAttribute('root',new T.BufferAttribute(m.root,2))
  if(m.lay)geo.setAttribute('lay',new T.BufferAttribute(m.lay,3))
  const ob=new T.Mesh(geo,mat(m.kind));ob.name=m.name
  ob.castShadow=['village','wall','glass','tree','solid','roof','diamond','grove','shed','clay','sheet'].includes(m.kind);ob.receiveShadow=true
  if(m.kind==='grove')ob.customDepthMaterial=cardShadow||=greeneryShadow()
  if(m.name==='灯都华庭'&&!['water','ground','garden'].includes(m.kind))ob.layers.enable(2)
  if(m.hits)ob.userData.hits=m.hits
  if(pick&&(ob.castShadow||m.hits))blocks.push(ob)
  city.add(ob)
  return ob
}

let lampSpots=[],lampLevel=0,cardShadow=null,closeUp,staticMeshes=[],wallBuild=null,wallReady=false,wallPrev=null
function install(){
  landCover(ARCHIVE[years.indexOf(d.year)],()=>{needs=true})
  const kept=new Set(Object.values(materials)),disposed=new Set()
  city.traverse(ob=>{
    if(ob.isInstancedMesh)ob.dispose()
    if(ob.geometry&&!disposed.has(ob.geometry)){disposed.add(ob.geometry);ob.geometry.dispose()}
    const m=ob.material
    if(m&&!kept.has(m)&&!disposed.has(m)){disposed.add(m);m.map?.dispose();m.dispose()}
  })
  blocks.length=0;city.clear()
  // While walking or driving through a year change, keep using the previous
  // year's walls until the new ones are ready.
  wallPrev=(walk?.active||avenue?.active)&&wallReady?wallBuild:null
  wallReady=false
  staticMeshes=makeModel(d,true);wallBuild=null
  const drawn=new Map(staticMeshes.map(m=>[m,addMesh(m)]))
  trees.plant(staticMeshes,m=>drawn.get(m))
  closeUp=d.year>=2025?nearby(d,mobile,m=>addMesh(m,false)):null
  const lights=new T.BufferGeometry()
  const bulbs=lampSpots=streetLights(d)
  lights.setAttribute('position',new T.Float32BufferAttribute(bulbs,3))
  pools=d.year>=2025?reflectedLight(city,bulbs):null
  art=d.year>=2025?avenueArt(city,d):null
  dots=new T.Points(lights,new T.PointsMaterial({size:28,map:new T.CanvasTexture(lightCanvas),transparent:true,blending:T.AdditiveBlending,opacity:.93,depthWrite:false}))
  city.add(dots)
  if(d.year>=2025)signs(city)
  signals=d.year>=2025?trafficLights(city,d,signalData.junctions):null
  for(const m of traffic?.casters||[])shadows.remove(m)
  motors.rest()
  traffic=d.year>=2025?createTraffic(city,d,mobile,signals?.groups,motors):null
  for(const m of traffic?.casters||[])shadows.add(m)
  loadedYear=d.year
  if(walk?.active){crowd.reset(d,QUALITY[quality].crowd);walk.rebuilt()}
  else if(avenue?.active)crowd.reset(d,QUALITY[quality].crowd)
}
let night=false,dusk=0,duskRun=null,weather='clear',sunDip=0
// Material looks by day and by night: [emissive, intensity, colour]. An
// undefined intensity leaves the material's own.
function looks(k,b){
  if(k==='backdrop')return [0xffdbb4,b?1.8:1.14,0xffffff]
  if(k==='display')return [0xffffff,b?1.65:.68,0xffffff]
  if(k==='diamond')return [0xe1faff,b?1.36:.19,0xffffff]
  if(!b)return [0,undefined,k==='light'?0xfdf0e0:0xffffff]
  if(k==='shopGlass')return [0,undefined,0x132541]
  if(k==='paving')return [0x161924,1,0xffffff]
  if(k==='ice')return [0xa6dbff,1.55,0xffffff]
  if(k==='shed')return [0xe5f8ff,.56,0xffffff]
  if(k==='wall'||k==='village'||k==='glass')return [0xffffff,k==='glass'?.91:.69,0xffffff]
  if(k==='light')return [0xffb444,1.58,0xffffff]
  if(k==='road')return [0x24202a,undefined,0xffffff]
  if(k==='line')return [0xffdfad,.10,0xffffff]
  if(k==='grove')return [0x08120e,undefined,0xffffff]
  if(k==='water')return [0x082643,undefined,0x548eca]
  return [0,undefined,0xffffff]
}
// Ground materials follow the sky; lamps, windows and signs come on a little
// later through dusk, so the street lights brighten as the sky darkens.
const SKYLIT=new Set(['road','paving','grove','water','shopGlass'])
const ca=new T.Color(),cb=new T.Color()
const blend=(a,b,u)=>ca.set(a).lerp(cb.set(b),u).clone()
// Day (0) through sunset (0.5) to night (1).
const through=(day,eve,dark,u)=>u<.5?blend(day,eve,u*2):blend(eve,dark,u*2-1)
function shade(u){
  const lamps=u<=0?0:u>=1?1:T.MathUtils.smoothstep(u,.3,.85)
  const b=u>=.5,wet=weather==='rain'?1:0,mist=weather==='fog'?1:wet*.5
  dusk=u
  if(dots){dots.visible=lamps>0;dots.material.opacity=.93*lamps}
  lampLevel=lamps
  art?.(lamps>.5)
  night=b;document.body.classList.toggle('night',b)
  pressed('night',u>=1&&!duskRun);pressed('day',u<=0&&!duskRun);pressed('dusk',!!duskRun||u>0&&u<1)
  const grey=blend(0xbcc6cb,0x1d2633,u)
  bg.copy(through(0x529bd2,0x6d84b8,0x091329,u)).lerp(grey,max(.75*mist,.8*wet))
  haze.copy(through(0xd5e8ee,0xf0c6a0,0x152644,u)).lerp(grey,max(mist,.85*wet));scene.fog.color.copy(haze)
  dome.material.uniforms.horizon.value.copy(through(0xfff4df,0xffa766,0x26334d,u)).lerp(grey,max(mist,.85*wet))
  sky.color.copy(through(0xe5f4ff,0xffd9b8,0x8397e1,u));sky.groundColor.copy(through(0xe6d3bf,0xd9a98a,0x595481,u))
  skyLight=(1.31+(.39-1.31)*u)*(1-.12*max(wet,mist))
  sun.color.copy(through(0xffeed2,0xffa062,0x9cbfff,u));sunLight=(2.48+(.46-2.48)*u)*(1-.62*max(wet,mist*.8))
  exposeFor(avenue.active||walk.active)
  for(const [k,m] of Object.entries(materials)){
    const w=SKYLIT.has(k)?u:lamps,[de,di,dc]=looks(k,false),[ne,ni,nc]=looks(k,true)
    m.emissive.copy(blend(de,ne,w));m.color.copy(blend(dc,nc,w))
    if(di!==undefined||ni!==undefined)m.emissiveIntensity=(di??ni)+((ni??di)-(di??ni))*w
    if(wet&&(k==='road'||k==='paving'||k==='line'))m.color.multiplyScalar(.7)
    // At street level the lamps light the ground (film.js); it does not glow.
    if(wasLow&&(k==='road'||k==='paving'||k==='line'))m.emissive.setScalar(0)
    // Simple trees in the distance match the modelled ones better a little darker.
    if(wasLow&&(k==='tree'||k==='grove'))m.color.multiply(ca.setRGB(.66,.62,.60))
  }
  sunDip=Math.sin(u*Math.PI)
  skyPosition(true)
  const s=dome.material.uniforms
  s.sunColour.value.copy(sun.color).multiplyScalar((1-.94*max(0,u*2-1))*(1-max(wet,mist)))
  s.sunDirection.value.copy(sun.position).sub(sun.target.position).normalize()
  s.cover.value=.42+.5*max(wet,mist);s.stars.value=.45*max(0,u*2-1)*(1-max(wet,mist))
  needs=true;updateMini()
}
// The street has a stronger sun and deeper shade than the map.
let skyLight=1.31,sunLight=2.48,wasLow=false
function exposeFor(low){
  // Rain and fog spread the light: hardly any shadows.
  const soft=low&&weather!=='clear'?1:0
  sky.intensity=skyLight*(low?.70+.35*dusk:1)*(1+.4*soft);sun.intensity=sunLight*(low?1.45-.35*dusk:1)*(1-.7*soft)
}
// Air and light for the street picture (film.js), from the time and weather.
const air={hazeColour:new T.Color(),sunColour:new T.Color(),horizon:new T.Color(),zenith:new T.Color(),shadeTint:new T.Color(),
  hazeAmount:0,hazeHeight:60,wet:0,rain:0,gloss:0,exposure:1,bloom:.4,night:0,shafts:true,
  nightLight:new T.Color()}
// The lamps closest to the eye. The last of them fade out before others take
// over. The headlamps of the nearest cars light a patch of road ahead of them.
let lampsAt=null,lampsNear=[]
const CARS=4
function nearLamps(){
  const {x,z}=cam.position
  if(!lampsAt||lampsAt.spots!==lampSpots||lampsAt.level!==lampLevel||hypot(lampsAt.x-x,lampsAt.z-z)>1.5){
    lampsAt={x,z,spots:lampSpots,level:lampLevel}
    const near=[],room=LAMPS-CARS
    if(lampLevel>0)for(let i=0;i<lampSpots.length;i+=3){
      const far=hypot(lampSpots[i]-x,lampSpots[i+2]-z)
      if(far<90)near.push([far,i])
    }
    near.sort((a,b)=>a[0]-b[0])
    const reach=min(90,near[room]?.[0]??90)
    lampsNear=near.slice(0,room).map(([far,i])=>[lampSpots[i],lampSpots[i+1],lampSpots[i+2],2.5*lampLevel*min(1,(reach-far)/(reach*.2))])
  }
  if(lampLevel<=.2||!traffic)return lampsNear
  const cars=traffic.nearby.map(([u,v,dx,dz])=>[hypot(u-x,v-z),u+dx*6.8,v+dz*6.8]).sort((a,b)=>a[0]-b[0]).slice(0,CARS)
  return lampsNear.concat(cars.map(([far,u,v])=>[u,2.3,v,.55*min(1,(60-far)/15)]).filter(l=>l[3]>0))
}
// How bright an ordinary street comes out, before the eye adapts (film.js).
const usualLight=(u,dull)=>(dull?.16:.18)**(1-u)*.048**u
function streetLook(){
  const u=dusk,wet=weather==='rain'?1:0,mist=weather==='fog'?1:0
  air.hazeColour.copy(haze);air.horizon.copy(dome.material.uniforms.horizon.value);air.zenith.copy(bg)
  air.sunColour.copy(sun.color).multiplyScalar(sun.intensity*.5*(1-u*.8))
  air.shadeTint.set(.24,.27,.34)
  air.hazeAmount=.00065+.0007*sin(u*PI)+wet*.0035+mist*.017
  air.hazeHeight=60+mist*20
  air.wet=wet;air.rain=wet;air.gloss=0
  air.exposure=1.0+u*.72;air.bloom=.42+u*.5;air.night=u;air.usual=usualLight(u,wet||mist)
  air.shafts=!wet&&!mist&&u<.75
  setLamps(nearLamps(),lampLevel>.2||wet||mist?walk.beam:null)
  air.nightLight.copy(sky.color).multiplyScalar(sky.intensity*.32).add(ca.copy(sun.color).multiplyScalar(sun.intensity*.12))
  gleam.gleamHorizon.value.copy(air.horizon);gleam.gleamZenith.value.copy(bg);gleam.gleamLamps.value=u>.45?1:0
  gleam.gleamGround.value.setScalar(.16).multiply(sky.color).multiplyScalar(.35*sky.intensity+.3*sun.intensity)
  return air
}
function lighting(b){duskRun=null;shade(b?1:0)}
// Dusk: from golden hour to night in about fifty seconds.
function startDusk(){duskRun={t0:performance.now(),from:.3,ms:50000};shade(.3)}
$('dusk').onclick=startDusk
$('day').onclick=()=>lighting(false);$('night').onclick=()=>lighting(true)
// Reference points use the same projector as the map mesh. See catalog.js.
const {points,streets,allPoints,streetView}=buildPlaces(d,basePlaces,districtPlaces)
const pins=[],buttons=[]
for(const p of points){
  let el=document.createElement('button');el.className='pin';el.textContent=p.approx&&!housing[p.name]?p.name+'附近':p.name;el.hidden=true
  el.dataset.kind=p.category
  el.onclick=()=>go(p);$('pinlayer').append(el);pins.push([p,el])
}
for(const p of [streetView,points[13],...points.slice(15,18),...points.slice(0,6)]){
  const b=document.createElement('button')
  b.textContent=p.short;b.onclick=()=>go(p)
  if(p===streetView)b.className='visit'
  $('dock').append(b);buttons.push([p,b])
}
const mq=()=>innerWidth<680
function home(){
 return mq()?{x:224,z:1060,ty:40,yaw:.70,elev:.64,dist:5770}:{x:622,z:1365,ty:54,yaw:.36,elev:.49,dist:3530}
}
function whole(){
 const land=cam.aspect>1.1
 return {x:0,z:-610,ty:0,yaw:land?-PI/2:0,elev:land?.94:1.44,dist:land?max(13300,22200/cam.aspect):max(24800,11900/cam.aspect)}
}
let flight=null,viewId='home',selected=null,touring=false,idx=0,tourFrom=0,labels=true
const view=id=>{viewId=id;for(let k of ['home','all','plan'])pressed(k,k===id)}
function pose(){
  sph.setFromVector3(v.copy(cam.position).sub(focus))
  return {x:focus.x,z:focus.z,ty:focus.y,yaw:sph.theta,elev:PI/2-sph.phi,dist:sph.radius}
}
function set(p){
  focus.set(p.x,p.ty,p.z)
  cam.position.setFromSphericalCoords(p.dist,PI/2-p.elev,p.yaw).add(focus)
  cam.lookAt(focus);controls.update();needs=true
}
const avenue=streetCamera(stage,cam,controls,icon,()=>{needs=true},()=>{
  const [x,z]=avenue.centre
  leaveView();cancel();clearSelection();view('')
  set({x,z,ty:12,dist:mq()?676:448,elev:.76,yaw:-.43})
})
// The fixed street views have people and full-size trees too, gathered ahead
// of the camera.
function leaveView(){if(avenue.active){avenue.close();crowd.reset(d,0)}}
function scenePoint(){
  if(walk.active)return walk.position
  const [u,v]=avenue.centre,{x,z}=cam.position,far=hypot(u-x,v-z)||1,k=min(1,45/far)
  return [x+(u-x)*k,z+(v-z)*k]
}
// Street level. Walls and floors are indexed once per town, a slice per
// frame; walking and driving wait until the index is complete.
const walls=complete=>{
  wallBuild||=wallBuilder(staticMeshes)
  if(!wallReady&&wallPrev)return wallPrev.cells
  if(complete&&!wallReady)wallReady=wallBuild.step()
  return wallBuild.cells
}
const crowd=makeCrowd(scene,shadows),sound=streetSound()
let rain=null
const walk=walker({stage,cam,controls,scene,mobile,shadows,posts:()=>trees.trunks,dark:()=>dusk>.4||weather!=='clear',town:()=>d,walls,
  floors:()=>wallReady?wallBuild.floors:wallPrev?.floors||null,ready:()=>wallReady||!!wallPrev,
  others:()=>traffic?.nearby||[],
  step:(kind,amount)=>kind==='foot'?sound.foot(amount):sound.hit(amount),
  redraw:()=>{needs=true},exit:()=>leaveWalk()})
// The bodies are fetched the first time somebody walks or drives.
const meetPeople=()=>{
  for(const load of [loadPeople,loadPlants,loadCars])load(STREET,()=>{needs=true}).catch(e=>console.warn(e))
}
function startWalk(driving=false){
  if(aerial)return
  cancel();clearSelection();view('')
  if(document.body.classList.contains('clean'))clean()
  const p=pose()
  meetPeople()
  crowd.reset(d,QUALITY[quality].crowd)
  walk.open(p.x,p.z,-p.yaw,driving===true);skyPosition(true)
  sound.start();syncStreetHud()
}
function leaveWalk(){
  if(!walk.active)return
  const [x,z,yaw]=walk.position
  if(playing)stopYears()
  walk.close();crowd.reset(d,0);view('')
  if(traffic)traffic.player=null
  sound.mute(true);soundOn=true
  set({x,z,ty:0,dist:mq()?420:300,elev:.62,yaw:-yaw});skyPosition(true)
}
// Street HUD: year travel, weather, sound and picture quality.
let soundOn=true
const WEATHER={clear:'晴',rain:'雨',fog:'雾'},LEVEL={high:'高',mid:'中',low:'低'}
function syncStreetHud(){
  $('walkYear').textContent=(playing?'年份穿越 · ':'')+d.year+' 年'
  $('walkTravel').textContent=playing?'停止穿越':'年份穿越'
  $('walkWeather').textContent='天气：'+WEATHER[weather]
  $('walkSound').textContent=soundOn?'声音：开':'声音：关'
  $('walkQuality').textContent='画质：'+LEVEL[quality]
  pressed('walkTravel',playing)
}
function travel(){
  if(playing){stopYears();syncStreetHud();return}
  $('cycle').onclick()
  syncStreetHud()
}
function setWeather(w){
  weather=w
  if(rain){rain.dispose();rain=null}
  if(w==='rain')rain=rainField(scene,QUALITY[quality].rain)
  shade(dusk);syncStreetHud()
}
// Match the drawing to the window. A pixel of the street costs far more than
// one of the map, so large and dense screens get a budget there.
function fit(){
  const Q=QUALITY[quality],room=wasLow?Math.sqrt(Q.pixels/(innerWidth*innerHeight)):Infinity
  r.setPixelRatio(min(devicePixelRatio,Q.ratio,room));r.setSize(innerWidth,innerHeight,false)
}
function setQuality(q,auto=false){
  quality=q
  const Q=QUALITY[q]
  fit()
  sun.castShadow=Q.shadow>0
  if(Q.shadow&&sun.shadow.mapSize.x!==Q.shadow){sun.shadow.mapSize.setScalar(Q.shadow);sun.shadow.map?.dispose();sun.shadow.map=null}
  r.shadowMap.needsUpdate=true
  if(walk.active||avenue.active)crowd.reset(d,Q.crowd)
  if(weather==='rain')setWeather('rain')
  syncStreetHud();needs=true
  if(auto)note('画面较卡，画质已自动调为「'+LEVEL[q]+'」')
}
let noteTimer=0
function note(text){$('walkNote').textContent=text;$('walkNote').hidden=false;clearTimeout(noteTimer);noteTimer=setTimeout(()=>{$('walkNote').hidden=true},3500)}
$('walkTravel').onclick=travel
$('walkWeather').onclick=()=>setWeather(weather==='clear'?'rain':weather==='rain'?'fog':'clear')
$('walkSound').onclick=()=>{soundOn=!soundOn;sound.start();sound.mute(!soundOn);syncStreetHud()}
$('walkQuality').onclick=()=>setQuality(quality==='high'?'mid':quality==='mid'?'low':'high')
// Sound levels from what is around the player.
const shops=allPoints.filter(p=>['商场','市场'].includes(p.category))
function listen(){
  const [x,z]=walk.position
  let cars=0
  for(const [cx,cz] of traffic?.nearby||[])cars+=1/(1+hypot(cx-x,cz-z)/10)
  let music=0
  for(const p of shops)if(isPresent(p))music=max(music,1-hypot(p.x-x,p.z-z)/170)
  sound.update({traffic:cars/3,crowd:crowd.around(x,z,28)/10,music:music*(night?1:.55)*(weather==='rain'?.5:1),
    rain:weather==='rain'?1:0,engine:walk.mode==='car'?walk.speed:null,throttle:walk.mode==='car'&&walk.moving?1:0})
}
// Drop a quality level if street level runs below about 24 frames a second.
let frames=0,frameStart=0
function watchSpeed(t){
  if(!frameStart){frameStart=t;frames=0;return}
  frames++
  if(t-frameStart<5000)return
  const fps=frames*1000/(t-frameStart)
  frameStart=t;frames=0
  // A level asked for in the address stays as asked.
  if(fps<24&&quality!=='low'&&!autoLowered&&!QUALITY[endpoint.get('quality')]){autoLowered=quality==='mid';setQuality(quality==='high'?'mid':'low',true)}
}
let autoLowered=false
$('stroll').onclick=()=>startWalk()
$('stroll').onpointerenter=meetPeople
const easing=t=>t*t*(3-2*t)
function fly(to,ms=1150){
  let from=pose(),dy=to.yaw-from.yaw
  while(dy>PI)dy-=PI*2;while(dy<-PI)dy+=PI*2
  flight={from,to:{...to,yaw:from.yaw+dy},t0:performance.now(),ms};needs=true
}
function updateFlight(t){
  const {from,to,t0,ms}=flight,progress=max(0,min(1,(t-t0)/ms)),mix=easing(progress),p={}
  for(let k of ['x','z','yaw','elev','ty','dist'])p[k]=from[k]+(to[k]-from[k])*mix
  p.dist+=sin(mix*PI)*min(3000,.39*Math.hypot(from.x-to.x,from.z-to.z))
  set(p);if(progress>=1)flight=null
}
const diamondButton=$('diamondView')
let diamondDetail=false
const extraStops={
  '富都花园':'fudu','大信北侧住宅':'daxinnorth','海洲万科城南侧民居':'pondhomes','海洲魏氏宗祠周边民居':'weihomes',
  '北海工业区':'beihai','海洲 · 环镇北路北侧厂区':'huanzhen','曹步 · 曹三工业大道厂区':'caosan','曹步 · 曹安南路东侧厂区':'caoan',
  '乐丰花园':'lefeng','裕豪新村':'yuhao','首龙新村':'shoulong','新兴新村':'xinxing','万科金域国际':'jinyu','利和幸福华庭':'xingfu','保利和光尘樾':'poly','万科城':'vanke'}
const homeStop=name=>residences[name]?.[0]||extraStops[name]
const neighbours={'大信新都汇':'富都花园','富都花园':'大信新都汇','曹步片区':'大信新都汇','海洲片区':'海洲市场'}
const nearButton=$('nearPlace')
nearButton.onclick=()=>{
  const other=points.find(p=>p.name===neighbours[selected?.name])
  if(other&&isPresent(other))go(other)
}
function syncDetailButtons(){
  const other=points.find(p=>p.name===neighbours[selected?.name])
  nearButton.hidden=!other||!isPresent(other)
  nearButton.textContent=other?'看'+other.name:''
  const home=homeStop(selected?.name)
  $('estateView').hidden=!home||aerial||d.year<2025
  $('estateView').textContent=selected?.name==='灯都华庭'?'看别墅':selected?.category==='厂区'||selected?.category==='工业区'?'看厂房':selected?.approx?'看周边':'看小区'
  diamondButton.hidden=aerial||selected?.name!=='时代广场'
  diamondButton.textContent=diamondDetail?'看全楼':'看钻石'
}
function showDiamond(){
  if(aerial||selected?.name!=='时代广场')return
  stopYears();cancel()
  diamondDetail=true;syncDetailButtons()
  fly({x:crown.x,z:crown.z,ty:selected.h-6.4,dist:mq()?64:46,yaw:-2.42,elev:.106},930)
}
diamondButton.onclick=()=>diamondDetail?go(selected):showDiamond()
$('estateView').onclick=()=>go(streetView)
function clearSelection(){
  closeLanes()
  controls.minDistance=42
  nearButton.hidden=true
  $('estateView').hidden=true
  leaveView()
  diamondDetail=false;diamondButton.hidden=true
  stop=null
  for(const b of $('years').children)b.classList.remove('suggest')
  pondIndex=-1
  if(marker){scene.remove(marker);marker.geometry.dispose();marker.material.dispose();marker=null}
  selected=null;$('place').hidden=true
  for(const [p,b] of buttons)b.setAttribute('aria-pressed','false')
  for(const [,el] of pins)el.classList.remove('hot')
  $('query').value='';needs=true
}
function cancel(){
  flight=null;touring=false;$('tour').innerHTML=icon('play')+'自动漫游';$('tick').hidden=true
}
function go(p,auto=false){
  if(!auto){stopYears();cancel()}
  const nearby=selected?.name==='万腾灯博'?'wanteng':homeStop(selected?.name)
  clearSelection();view('')
  if(p===streetView&&!auto&&!aerial){
    $('matches').hidden=true;$('query').blur()
    meetPeople();crowd.reset(d,QUALITY[quality].crowd)
    avenue.open(nearby||endpoint.get('stop'));skyPosition(true);return
  }
  selected=p;syncDetailButtons()
  for(const [q,b] of buttons)b.setAttribute('aria-pressed',String(q===p))
  for(const [q,b] of pins)b.classList.toggle('hot',q===p)
  $('place').hidden=false;$('title').textContent=displayName(p);$('desc').textContent=p.name==='富都花园'&&d.year===2015?'按 2011 年地基和 2016 年楼群推演北片施工，进度和楼层为示意。':d.year<2025?'当前为 '+d.year+' 年街区推演。使用现有轮廓示意当期位置，建筑外观与历史名称可能有差异。':p.info
  $('matches').hidden=true;$('query').blur()
  const spacing={'时代广场':1.46,'华丰汇':2.04,'银泉广场':1.74,'万科金域国际':1.75}
  const dest={...p,dist:p.dist*(mq()&&p!==streetView?(spacing[p.name]||1.44):1)}
  if(p.name==='富都花园'&&!aerial){
    dest.z=-2014
    dest.x=1325
    dest.dist=mq()?966:744
    dest.elev=mq()?.59:.64
  }
  if(p.name==='华丰汇')dest.x=-298
  if(p.name==='时代广场'&&mq())dest.ty=33
  if(aerial){previousPose=dest;return fly({...dest,ty:0,elev:PI/2,yaw:0,dist:max(760,dest.dist)},1200)}
  fly(dest,auto?1950:1200)
}
function reset(which='home'){
  cancel();clearSelection();view(which)
  fly(overview(which))
}
function overview(which){
  const target=which==='all'?whole():home()
  if(aerial)Object.assign(target,{ty:0,elev:PI/2,yaw:0,dist:which==='all'?max(25200,11900/cam.aspect):target.dist})
  return target
}
$('closePlace').onclick=()=>{cancel();clearSelection()}
$('all').onclick=()=>reset('all');$('home').onclick=$('brand').onclick=()=>reset()
$('plan').onclick=()=>{
  cancel();const p=pose(),top=viewId==='plan'
  fly({...p,yaw:top?.25:0,elev:top?.62:1.57055},650);view(top?'':'plan')
}
$('compass').onclick=()=>{cancel();fly({...pose(),yaw:0},600)}
function zoom(f){cancel();fly({...pose(),dist:min(32000,max(42,pose().dist*f))},320);view('')}
$('plus').onclick=()=>zoom(.68);$('minus').onclick=()=>zoom(1.47)
$('labels').onclick=()=>{labels=!labels;pressed('labels',labels);$('pinlayer').hidden=!labels;needs=true}
function clean(){let b=document.body.classList.toggle('clean');$('back').hidden=!b}
$('hide').onclick=$('back').onclick=clean
let tour=[]
const route=[15,16,17,2,7,1,0,13,14,5,4,3,10,21,8,points.findIndex(p=>p.name==='富都花园'),9]
for(const name of ['万科城','海都广场']){
  const place=points.find(p=>p.name===name)
  if(place)route.push(place.i)
}
$('tour').onclick=()=>{
  if(touring){cancel();return}
  stopYears();tour=route.filter(i=>isPresent(points[i]));if(!tour.length)return
  cancel();touring=true;idx=0;tourFrom=performance.now();$('tour').innerHTML=icon('stop')+'结束漫游';$('tick').hidden=false;go(points[tour[0]],true)
}
function moveTour(t){
  let progress=(t-tourFrom)/6300
  $('tick').style.transform='scaleX('+min(1,progress)+')'
  if(progress>1){idx++;if(idx===tour.length){reset('all');return}
    tourFrom=t;go(points[tour[idx]],true)
  }else if(!flight&&points[tour[idx]]!==streetView){
    const p=points[tour[idx]];set({...pose(),yaw:p.yaw+max(0,progress-.31)*.65})
  }
}
const q=$('query'),results=$('matches')
const normalize=str=>str.toLowerCase().replace(/[·\s（）()]/g,'')
let group='全部'
function find(){
  const str=normalize(q.value)
  const list=$('resultList')
  list.replaceChildren();results.hidden=false
  for(const b of $('filters').children)b.setAttribute('aria-pressed',String(b.textContent===group))
  let hits=allPoints.filter(p=>{
    if(!isPresent(p))return false
    if(districtNames[group]&&p.district!==group)return false
    if(group==='商场'&&!['商场','市场'].includes(p.category))return false
    if(group==='楼盘'&&p.category!=='楼盘')return false
    if(group==='其他'&&['商场','市场','楼盘','道路'].includes(p.category))return false
    if(group==='道路'&&p.category!=='道路')return false
    return [p.name,displayName(p),p.short,p.alias||'',p.district||'',p.category].some(s=>normalize(s).includes(str))
  })
  const priority=p=>p.name===q.value?2:p.name===group+'片区'||p.short===q.value?1:0
  if(str||districtNames[group])hits.sort((a,b)=>priority(b)-priority(a))
  for(const p of hits){
    const b=document.createElement('button'),label=document.createElement('span')
    label.textContent=displayName(p);b.append(label)
    const small=document.createElement('small');small.textContent=p.approx&&!housing[p.name]?'附近':p.category
    b.append(small);b.onclick=()=>go(p);list.append(b)
  }
  if(!hits.length){const hint=document.createElement('p');hint.textContent=d.year<2026?'本年份未收录，试试 2026 年或附近街道':'未收录匹配地点，试试附近街道';list.append(hint)}
  list.scrollTop=0
}
for(const b of $('filters').children)b.onclick=()=>{group=b.textContent;q.value='';q.blur();find()}
q.oninput=q.onfocus=()=>{group='全部';find()}
q.onkeydown=e=>{if(e.isComposing)return;if(e.key==='Enter')$('resultList').querySelector('button')?.click();if(e.key==='Escape'){q.blur();results.hidden=true}}
document.addEventListener('pointerdown',e=>{if(!$('searchBox').contains(e.target))results.hidden=true})
controls.addEventListener('start',()=>{cancel();view('')})
controls.addEventListener('change',()=>needs=true)
document.addEventListener('keydown',e=>{
  if(document.activeElement===q||$('info').open||$('changesList').open)return
  if(walk.active){
    const k=e.key.toLowerCase()
    if(k==='h')clean()
    else if(k==='y')travel()
    else walk.key(e)
    sound.start()
    return
  }
  if(avenue.active&&e.key.toLowerCase()!=='h'){
    if(e.key==='Escape'&&document.body.classList.contains('clean'))clean()
    else avenue.key(e.key)
    return
  }
  if(e.key==='/'){e.preventDefault();q.focus()}
  if(e.key.toLowerCase()==='h')clean()
  if(e.key==='Escape'){stopYears();cancel();clearSelection();if(document.body.classList.contains('clean'))clean()}
  if(e.key==='+'||e.key==='=')zoom(.68);if(e.key==='-')zoom(1.47)
  if(e.key.startsWith('Arrow')){
    const p=pose(),x=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'),z=Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp')
    cancel();fly({...p,x:p.x+(x*cos(p.yaw)+z*sin(p.yaw))*p.dist*.12,z:p.z+(z*cos(p.yaw)-x*sin(p.yaw))*p.dist*.12},220)
  }
})
const ray=new T.Raycaster(),mouse=new T.Vector2()
function aim(e){
  mouse.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);ray.setFromCamera(mouse,cam)
}
function lookAtHouse(id,instant=false){
  if(!Number.isInteger(id)||!d.build[id]||aerial||d.year<2025)return
  const site=replacements.get(id)
  if(site&&site.first<=d.year)return go(points.find(p=>p.name===site.name))
  if(isCustom(id,d.year)||!(d.timeline.build[id]&d.bit))return
  const b=profile(d,id),{form,floors}=b
  stopYears();cancel();clearSelection();view('')
  $('matches').hidden=true;$('query').blur()
  const label=d.blocks.fronts[id]&&form!==1?'沿街楼房':forms[form]
  $('place').hidden=false
  $('title').textContent=label+' · 约 '+floors+' 层'
  $('desc').textContent='按轮廓和估高生成。拖动画面可看侧面和屋顶，点邻楼可切换。'
  const target=inspectionPose(d,id,b,mobile)
  controls.minDistance=9
  if(instant)set(target)
  else fly(target,870)
}
let down
stage.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY]})
stage.onclick=e=>{
  if(e.detail>1||!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return
  if(aerial||avenue.active||walk.active)return
  if(laneMeshes.size)return pickLane(e)
  aim(e);let hit=ray.intersectObjects(blocks,false)[0]
  if(!hit)return
  const key=hit.object.name==='海洲 · 北海工业区'?'北海工业区':hit.object.name
  const p=points.find(p=>p.name===key)||points.find(p=>isPresent(p)&&p.ring&&contains(p.ring,hit.point.x,hit.point.z))
  if(p&&isPresent(p))return go(p)
  const id=pickedHouse(hit)
  if(id!==undefined&&d.year>=2025)lookAtHouse(id)
}
stage.ondblclick=e=>{
  if(avenue.active||walk.active)return
  aim(e)
  const hit=(!aerial&&!laneMeshes.size&&ray.intersectObjects(blocks,false)[0]?.point)||ray.ray.intersectPlane(new T.Plane(new V(0,1,0)),new V())
  if(hit&&abs(hit.x)<4000&&abs(hit.z)<7600){
    cancel()
    if(!laneMeshes.size)clearSelection()
    fly({...pose(),x:hit.x,z:hit.z,ty:0,dist:max(laneMeshes.size?100:320,pose().dist*.56)},660)
  }
}
const map=$('map'),ctx=map.getContext('2d'),cache=document.createElement('canvas')
cache.width=map.width;cache.height=map.height
const ct=cache.getContext('2d'),cx=map.width/2,cy=map.height/2+20,ratio=.034
function path(a){ct.beginPath();for(let k=0;k<a.length;k+=2)ct.lineTo(cx+a[k]*ratio,cy+a[k+1]*ratio)}
function refreshMini(){
ct.clearRect(0,0,map.width,map.height)
path(d.town[0]);ct.fillStyle='#aecab6';ct.fill();ct.strokeStyle='#689a84';ct.lineWidth=2;ct.stroke()
ct.fillStyle='#5594ac'
for(let p of d.water){path(p[0]);ct.fill()}
ct.lineWidth=1.4;ct.strokeStyle='#f2f2db'
for(let [k,w,a] of d.roads)if(k>=2){path(a);ct.stroke()}
if(d.rail.length){path(d.rail);ct.strokeStyle='#486770';ct.lineWidth=3;ct.stroke()}
}
function updateMini(){
  if(!map.offsetWidth)return
  ctx.clearRect(0,0,map.width,map.height);ctx.drawImage(cache,0,0)
  ctx.save();ctx.translate(cx+focus.x*ratio,cy+focus.z*ratio);ctx.rotate(pose().yaw)
  ctx.fillStyle='#cc412e41';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-32,-48);ctx.lineTo(32,-48);ctx.closePath();ctx.fill()
  ctx.beginPath();ctx.arc(0,0,10,0,PI*2);ctx.fillStyle='#cb462b';ctx.strokeStyle='white';ctx.lineWidth=4;ctx.fill();ctx.stroke();ctx.restore()
}
map.onclick=e=>{
  // While walking, a click on the town map moves the walker to the nearest road there.
  if(walk.active){walk.open((e.offsetX*3-cx)/ratio,(e.offsetY*3-cy)/ratio,walk.position[2]);return}
  cancel()
  if(!laneMeshes.size)clearSelection()
  view('')
  fly({...pose(),x:(e.offsetX*3-cx)/ratio,z:(e.offsetY*3-cy)/ratio,dist:laneMeshes.size?900:2050,ty:0,elev:laneMeshes.size?PI/2:.83})
}
function updatePins(p){
  const W=innerWidth,H=innerHeight,used=[]
  if(labels)for(let [item,el] of [...pins].sort(([a],[b])=>Number(b===selected)-Number(a===selected))){
    if(!isPresent(item)||aerial&&item!==selected){el.hidden=true;continue}
    let display=true
    let at=v.set(item.x,aerial?0:item.h+2,item.z).project(cam)
    let x=(at.x+1)*W*.5,y=(1-at.y)*H*.5-49,w=el.textContent.length*12+20
    if(!Number.isFinite(x+y)||at.z>=1||at.z<0||x<w*.5+12||x>W-w*.5-12||y<(W<900?121:86)||y>H-(H<=650?115:200))display=false
    if(x<(W<680?167:260)&&y<155)display=false
    if(y>H-437&&x>W-60-w*.5)display=false
    if(W>900&&x<155&&y>H-285)display=false
    if(!$('place').hidden&&abs(x-W*.5)<235&&y>H-(H<=650?175:307))display=false
    const limit=[0,2,8,9,10].includes(item.i)?Infinity:[1,3,4,5,15,16,17].includes(item.i)?9000:housing[item.name]||item.i===14?6100:
      ['商场','楼盘','市场'].includes(item.category)?3200:item.i<21?1900:1150
    if(item===streetView||item!==selected&&(p.dist>limit||p.dist<180||Math.hypot(item.x-p.x,item.z-p.z)>p.dist*1.1))display=false
    if(selected&&selected!==item&&neighbours[selected.name]!==item.name&&p.dist<770&&abs(x-W*.5)<min(W*.38,H*.29)&&abs(y-H*.5)<H*.23)display=false
    if(used.some(([u,b,t])=>abs(x-u)<(w+t)*.5+8&&abs(y-b)<(W<680?49:55)))display=false
    el.hidden=!display
    if(display){used.push([x,y,w]);el.style.transform='translate3d('+round(x)+'px,'+round(y)+'px,0) translateX(-50%)'}
  }
  $('north').style.transform='rotate('+p.yaw+'rad)'
  const pix=p.dist*Math.tan(cam.fov*PI/360)*2/H
  const m=[2,5,10,20,50,100,200,500,1000,2000,5000].find(u=>u>pix*35)||5000
  $('scale').style.width=round(m/pix)+'px';$('metric').textContent=m>=1000?(m/1000)+' km':m+' m'
  updateMini()
}
const {cars,update:moveTrain}=railTrain(scene,d.rail)
const train=t=>moveTrain(t,cam,pose().dist)
// Georeferenced imagery on the same model plane. The town boundary is
// unchanged across all dates. Only one year's texture is held by the GPU.
const photoShape=new T.Shape()
for(let i=0;i<source.town[0].length;i+=2){
  const a=source.town[0]
  if(i===0)photoShape.moveTo(a[i],-a[i+1]);else photoShape.lineTo(a[i],-a[i+1])
}
const plane=new T.ShapeGeometry(photoShape),pos=plane.attributes.position
for(let i=0;i<pos.count;i++)plane.attributes.uv.setXY(i,(pos.getX(i)+3800)/7600,(pos.getY(i)+6200)/13600)
plane.rotateX(-PI/2)
const photo=new T.Mesh(plane,new T.MeshBasicMaterial({side:T.DoubleSide,fog:false}))
scene.add(photo);photo.visible=false
let imageYear=0,playing=false,nextYear=0,previousPose=null,pondIndex=-1,marker=null
const endpoint=new URLSearchParams(location.search)
const referencePoints=source.timeline.changes.slice().sort((a,b)=>b.area-a.area)
const startYear=Number(endpoint.get('year'))
let aerial=endpoint.get('layer')==='satellite'
const isPresent=p=>present(p,d)
const displayName=p=>placeName(p,d)
function captureText(){
  const i=years.indexOf(d.year)
  return aerial?dates[i]+' · '+(d.year<2020?'30':'10')+' m':d.year===2026?'2026 · 现状估建':d.year+' · 历史推演'
}
function showImage(){
  if(imageYear===d.year)return
  imageYear=d.year
  const y=d.year
  $('date').textContent='读取影像…'
  photo.material.map?.dispose()
  const tex=new T.TextureLoader().load(ARCHIVE[years.indexOf(y)],()=>{
    if(y!==imageYear)return
    $('date').textContent=captureText();needs=true
  },undefined,()=>{$('date').textContent='影像未加载'})
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
  photo.material.map=tex;photo.material.needsUpdate=true
}
function syncTime(){
  const i=years.indexOf(d.year)
  for(const b of $('years').children)b.setAttribute('aria-pressed',String(Number(b.textContent)===d.year))
  $('date').textContent=captureText()
  $('credit').textContent=aerial?(i<4?'USGS Landsat · © OpenStreetMap contributors':'Copernicus Sentinel-2 · © OpenStreetMap contributors'):'© OpenStreetMap contributors · Overture · CMAB · ESA'
  $('help').textContent=aerial?'拖动平移　滚轮缩放　双击定位':'拖动旋转　右键平移　滚轮缩放　双击定位'
  for(const car of cars)car.visible=!aerial&&d.rail.length>0
  $('stats').textContent='镇域约 '+d.area+' km²。当前影像为 '+dates[i]+'，'+(i<4?'Landsat 30 米':'Sentinel-2 10 米')+'。'
  for(const [p,el] of pins)el.textContent=displayName(p)+(p.approx&&!housing[p.name]?'附近':'')
  for(const [p,b] of buttons){b.hidden=!isPresent(p);b.textContent=p===streetView?'全镇街景':p.short===p.name?displayName(p):p.short}
  $('tour').hidden=aerial||d.year<2015
  $('dock').hidden=aerial||d.year<2015
  syncDetailButtons()
  $('day').disabled=$('night').disabled=$('dusk').disabled=aerial
  $('plan').disabled=aerial
  $('lanes').hidden=aerial||d.year!==2026||!d.lanes?.length
  $('stroll').hidden=aerial
  if(walk.active&&aerial)leaveWalk()
  if(walk.active)syncStreetHud()
  $('aerial').textContent=aerial?'三维图':'卫星图';pressed('aerial',aerial)
  $('matches').hidden=true
  city.visible=!aerial;photo.visible=aerial
  if(aerial)showImage()
  else if(loadedYear!==d.year){install();shade(dusk);skyPosition(true)}
  if(pondIndex>=0)describePond()
  refreshMini();needs=true
}
function stopYears(){
  playing=false;if(walk?.active)syncStreetHud();$('cycle').innerHTML=icon('play');pressed('cycle',false)
  $('cycle').setAttribute('aria-label','按年份播放')
}
function chooseYear(year,auto=false){
  if(!auto)stopYears()
  if(touring)cancel()
  if(year===d.year)return
  if(pondIndex<0&&!stop)clearSelection()
  d=townAt(source,year)
  syncTime()
  if(playing)nextYear=performance.now()+(walk.active?7000:3300)
}
for(const year of years){
  const b=document.createElement('button');b.textContent=year;b.onclick=()=>chooseYear(year);$('years').append(b)
}
$('cycle').onclick=()=>{
  if(playing){stopYears();return}
  playing=true;pressed('cycle',true);$('cycle').innerHTML=icon('stop');$('cycle').setAttribute('aria-label','停止年份播放')
  chooseYear(d.year===2026?2000:years[years.indexOf(d.year)+1],true)
  nextYear=performance.now()+(walk.active?7000:3300)
}
function flatControls(on){
  controls.enableRotate=!on
  controls.screenSpacePanning=on
  controls.mouseButtons.LEFT=on?T.MOUSE.PAN:T.MOUSE.ROTATE
  controls.touches.ONE=on?T.TOUCH.PAN:T.TOUCH.ROTATE
}
function switchLayer(on){
  if(flight)set(flight.to)
  cancel();stopYears();closeLanes()
  flatControls(on)
  const p=pose()
  if(on){
    previousPose=p
    controls.maxPolarAngle=.0001
    set({...p,ty:0,yaw:0,elev:PI/2,dist:viewId==='all'?max(25200,11900/cam.aspect):max(700,p.dist)})
  }else{
    controls.maxPolarAngle=PI*.471
    const same=previousPose&&Math.hypot(previousPose.x-p.x,previousPose.z-p.z)<2
    const dist=same&&[700,760].some(r=>abs(p.dist-r)<.1)?min(p.dist,previousPose.dist):p.dist
    set({...p,dist,ty:same?previousPose.ty:0,yaw:same?previousPose.yaw:.16,elev:same?previousPose.elev:.81})
  }
  aerial=on
  view('');syncTime()
}
$('aerial').onclick=()=>switchLayer(!aerial)

// Compare the two road layers without rebuilding the town or moving the camera.
const laneMeshes=new Map(),examples=[...$('laneExamples').children]
const highlight=new T.MeshBasicMaterial({color:0x00d8af,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
let selectedLane=null
function dismissLane(){
  if(selectedLane){
    scene.remove(selectedLane)
    selectedLane.geometry.dispose()
    selectedLane.material.dispose()
    selectedLane=null
    needs=true
  }
  $('laneReadout').hidden=true
}
$('laneDismiss').onclick=dismissLane
function inspectLane(id){
  dismissLane()
  if(!Number.isInteger(id)||!d.lanes[id]||!laneMeshes.size)return
  const [k,w,a]=d.lanes[id]
  const [,signal]=d.laneSamples[id]
  let length=0
  for(let j=2;j<a.length;j+=2)length+=Math.hypot(a[j]-a[j-2],a[j+1]-a[j-1])
  const path=new Mesh('选中的估绘段','road')
  path.strip(a,1.28,w+.42,0xffffff)
  const geometry=new T.BufferGeometry()
  const {pos,ind}=path.finish()
  geometry.setAttribute('position',new T.BufferAttribute(pos,3))
  geometry.setIndex(new T.BufferAttribute(ind,1))
  selectedLane=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0xffac39,side:T.DoubleSide,depthTest:false}))
  selectedLane.renderOrder=4
  scene.add(selectedLane)
  const kind=['村镇巷道','厂区通道','小区通道'][k]
  $('laneName').textContent=kind+' #'+id+'　约 '+round(length)+' 米 · 估宽 '+w.toFixed(1)+' 米'
  $('laneBasis').textContent=signal>0?'附近有交通类像元，走向和通行情况待核实。':'据建筑间隙和硬化地面推断，未确认有路。'
  const ref=$('laneLink')
  ref.href='?lane='+id
  ref.title='打开此路段的独立链接'
  $('laneReadout').hidden=false
  needs=true
}
// Touch hit radius follows the camera scale, with a cap at town scale.
function pickLane(e){
  if($('laneAdded').getAttribute('aria-pressed')!=='true')return
  aim(e)
  const hit=ray.ray.intersectPlane(new T.Plane(new V(0,1,0),-.7),new V())
  if(!hit)return
  let best=min(7,(mq()?10:5)*pose().dist*2*Math.tan(cam.fov*PI/360)/innerHeight),id=-1
  for(const [i,[,w,a]] of d.lanes.entries())for(let j=2;j<a.length;j+=2){
    const x=hit.x-a[j-2],z=hit.z-a[j-1],u=a[j]-a[j-2],v=a[j+1]-a[j-1]
    const t=max(0,min(1,(x*u+z*v)/(u*u+v*v)))
    const distance=Math.hypot(x-u*t,z-v*t)-w/2
    if(distance<best){id=i;best=distance}
  }
  inspectLane(id)
}
function openLane(id){
  if(!Number.isInteger(id)||!d.lanes[id]||$('lanes').hidden)return
  showLanes(-1,true)
  for(const button of examples)button.setAttribute('aria-pressed','false')
  const a=d.lanes[id][2],l=a.length
  const span=Math.hypot(a[l-2]-a[0],a[l-1]-a[1])
  set({x:(a[0]+a[l-2])/2,z:(a[1]+a[l-1])/2,ty:0,yaw:0,elev:PI/2-.0001,dist:max(150,span*(mq()?4.6:2.5))})
  inspectLane(id)
}
function compareLanes(added){
  dismissLane()
  for(const ob of laneMeshes.keys()){ob.material=highlight;ob.visible=added}
  pressed('laneOriginal',!added);pressed('laneAdded',added)
  needs=true
}
function laneControls(on){
  flatControls(on)
  document.body.classList.toggle('onLanes',on)
  $('laneTools').hidden=!on
  pressed('lanes',on);$('lanes').textContent=on?'收起':'路网'
  $('lanes').title=on?'收起路网对比':'对比 2026 年补绘路网'
  $('plan').disabled=on
  $('help').textContent=on?'拖动平移　滚轮缩放　双击定位':'拖动旋转　右键平移　滚轮缩放　双击定位'
  needs=true
}
function closeLanes(){
  if(!laneMeshes.size)return
  dismissLane()
  for(const [ob,material] of laneMeshes){ob.material=material;ob.visible=true}
  laneMeshes.clear()
  laneControls(false)
}
function showLanes(index=-1,instant=false){
  if($('lanes').hidden)return
  const start=flight?.to||pose()
  cancel();stopYears()
  if(!laneMeshes.size){
    clearSelection()
    for(const ob of city.children)if(ob.name.startsWith('支路估绘'))laneMeshes.set(ob,ob.material)
    if(!laneMeshes.size)return
    laneControls(true)
  }
  view('plan')
  // A search or close-up view keeps its centre. A town-wide view opens on a village.
  if(index<0&&start.dist>2200)index=0
  for(const [i,button] of examples.entries())button.setAttribute('aria-pressed',String(index===i))
  const [x,z]=d.laneStops[index]||[start.x,start.z]
  const span=index<0?min(950,max(340,start.dist)):[350,550,430][index]*(mq()?1.45:1)
  const dest={x,z,ty:0,yaw:0,elev:PI/2-.0001,dist:span}
  compareLanes(true)
  if(instant)set(dest)
  else fly(dest,920)
}
for(const [i,button] of examples.entries())button.onclick=()=>showLanes(i)
$('lanes').onclick=()=>laneMeshes.size?closeLanes():showLanes()
$('laneOriginal').onclick=()=>compareLanes(false)
$('laneAdded').onclick=()=>compareLanes(true)

function describePond(){
  const p=referencePoints[pondIndex]
  $('place').hidden=false
  $('title').textContent='水面变化 · '+(pondIndex+1)+' / '+referencePoints.length
  const reads=p.water
  $('desc').textContent='旧水面范围内，2020 年约 '+reads[0]+'% 呈水体信号，2025 年 '+reads[1]+'%，2026 年 11 月 '+reads[3]+'%。可能已转为陆地或暂时干塘。'
}
function nextPond(index){
  stopYears();cancel()
  clearSelection();view('');pondIndex=index
  for(const b of $('years').children)b.classList.toggle('suggest',Number(b.textContent)>=2020)
  const p=referencePoints[index],a=source.water[p.i][0],pts=[]
  for(let i=0;i<a.length;i+=2)pts.push(new V(a[i],2,a[i+1]))
  marker=new T.LineLoop(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:0xff752e,depthTest:false,transparent:true}))
  marker.renderOrder=100;scene.add(marker)
  describePond()
  // Irregular former ponds can extend well past their interior sample point.
  const bounds=new T.Box3().setFromPoints(pts),center=bounds.getCenter(new V()),size=bounds.getSize(new V())
  const field=2*Math.tan(cam.fov*PI/360)
  const dist=max(600,Math.sqrt(p.area)*4.6,size.x/(cam.aspect*field*.64),size.z/(field*.43))
  fly({x:center.x,z:center.z,yaw:0,ty:0,dist,elev:aerial?PI/2:1.1},800)
}
$('pond').onclick=()=>nextPond((pondIndex+1)%referencePoints.length)

let stop=null
function compare(s,instant=false){
  stopYears();cancel();clearSelection();view('')
  stop=s
  const [name,from,to,x,z,span,body]=s
  $('place').hidden=false;$('title').textContent=name+' · '+from+' / '+to
  $('desc').textContent=body
  for(const b of $('years').children)b.classList.toggle('suggest', [from,to].includes(Number(b.textContent)))
  const target={x,z,ty:0,yaw:.16,elev:.81,dist:span*(mq()?1.42:1)}
  if(aerial)Object.assign(target,{yaw:0,elev:PI/2})
  if(instant)set(target)
  else fly(target,950)
}
$('changes').onclick=()=>{stopYears();cancel();$('changesList').showModal()}
$('closeChanges').onclick=()=>$('changesList').close()
for(const s of stops){
  const b=document.createElement('button'),tag=document.createElement('span')
  b.textContent=s[0];tag.textContent=s[1]+' → '+s[2]
  b.append(tag);$('stops').append(b)
  b.onclick=()=>{$('changesList').close();compare(s)}
}

if(years.includes(startYear))d=townAt(source,startYear)
if(aerial){
  // Starting on a satellite view should not allocate the full town mesh.
  lighting(false)
  set(home());switchLayer(true)
}else{
  set(home());syncTime()
}
function openLocation(){
  const slug=new URLSearchParams(location.hash.slice(1)).get('place')||new URLSearchParams(location.search).get('place')
  const homeID=new URLSearchParams(location.hash.slice(1)).get('house')??endpoint.get('house')
  if(!slug&&homeID)return lookAtHouse(Number(homeID),true)
  if(!slug&&endpoint.get('lane')&&d.lanes[Number(endpoint.get('lane'))])return openLane(Number(endpoint.get('lane')))
  if(!slug&&endpoint.has('lanes'))return showLanes(['village','industry','estate'].indexOf(endpoint.get('lanes')),true)
  const key=slug==='灯都华庭别墅'?'灯都华庭':slug==='全镇街景'?'中兴大道街景':['利和灯博中心','利和灯博','万腾灯博中心'].includes(slug)?'万腾灯博':slug
  const p=allPoints.find(p=>p.name===key||p.short===key)
  if(p&&isPresent(p)){
    go(p)
    if(avenue.active)return
    if(!aerial&&d.year>=2025&&homeStop(p.name)&&(slug==='灯都华庭别墅'||endpoint.get('view')==='estate'))return go(streetView)
    if(!location.hash&&['diamond','ring'].includes(endpoint.get('view')))showDiamond()
    set(flight.to);flight=null
  }
}
openLocation()
if((endpoint.has('walk')||endpoint.has('drive'))&&!aerial){
  startWalk(endpoint.has('drive'))
  // ?walk=1&at=x,z,degrees starts at an exact spot, facing clockwise from north.
  const [x,z,turn]=(endpoint.get('at')||'').split(',').map(Number)
  if(Number.isFinite(x+z))walk.open(x,z,(turn||0)*PI/180,endpoint.has('drive'),true)
}
if(['rain','fog'].includes(endpoint.get('weather')))setWeather(endpoint.get('weather'))
if(endpoint.get('light')==='night')lighting(true)
if(endpoint.get('light')==='dusk')startDusk()
const preset=stops.find(s=>s[0]===endpoint.get('focus'))
if(preset)compare(preset,true)
if(endpoint.has('pond'))nextPond(max(0,min(referencePoints.length-1,(parseInt(endpoint.get('pond'))||1)-1)))
window.addEventListener('hashchange',openLocation)
window.addEventListener('resize',()=>{
  cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();fit()
  if(avenue.active)avenue.resize()
  else if(walk.active)walk.resize()
  else if(viewId==='home'||viewId==='all')set(overview(viewId))
  needs=true
})
let lastTrain=0,lastDraw=0
let lastTick=0
function loop(t){
  requestAnimationFrame(loop)
  if(document.hidden||mobile&&t-lastDraw<30)return
  const dt=min(.1,(t-(lastTick||t))/1000);lastTick=t
  const low=avenue.active||walk.active
  if(low!==wasLow){wasLow=low;fit();shade(dusk)}
  if(duskRun){
    const f=min(1,(t-duskRun.t0)/duskRun.ms),u=duskRun.from+(1-duskRun.from)*f
    if(f>=1){duskRun=null;shade(1)}
    else if(abs(u-dusk)>.004)shade(u)
  }
  if(low&&!aerial){
    walls(false)
    // Slow machines get a longer slice, in step with their frame time.
    if(!wallReady){wallReady=wallBuild.step(max(wallPrev?8:14,dt*400));if(wallReady)wallPrev=null}
    if(walk.update(dt))needs=true
    if(traffic&&walk.active)traffic.player=walk.blockers
    const [x,z]=scenePoint()
    if(crowd.update(dt,{x,z,r:!walk.active?-1:walk.mode==='car'?1.4:.5},wallReady?wallBuild.cells:wallPrev?.cells||null,wallReady?wallBuild.floors:wallPrev?.floors||null,
      cam.position,QUALITY[quality].near,trees.trunks))needs=true
    if(walk.active)listen()
    watchSpeed(t)
  }else frameStart=0
  if(rain){rain.update(t,cam,walk.active||avenue.active||pose().dist<600?1:0);needs=true}
  if(playing&&t>=nextYear){
    if(d.year===2026)stopYears()
    else chooseYear(years[years.indexOf(d.year)+1],true)
  }
  if(flight)updateFlight(t)
  if(touring)moveTour(t)
  if(!low)controls.update()
  const needsUI=needs
  if(t-lastTrain>100){
    lastTrain=t
    if(!aerial&&d.rail.length&&train(t))needs=true
  }
  if(materials.water?.userData.clock)materials.water.userData.clock.value=(t%120000)*.001
  if(!aerial&&signals?.update(t*.001))needs=true
  if(traffic)traffic.fine=low?QUALITY[quality].cars:0
  if(!aerial&&traffic?.(t,cam,focus,night||low&&weather!=='clear',needs))needs=true
  if(!needs)return
  const p=pose()
  if(dots)dots.material.size=low?5.5:min(112,max(9,p.dist*.011))
  // Keep the roof in frame while orbiting close to its elevated centre.
  const maxFocus=Math.hypot(p.x-crown.x,p.z-crown.z)<18
    ?Math.max(source.landmarks['时代广场'][2]+crown.rise,p.dist*.72):p.dist*.72
  if(!low&&focus.y>maxFocus){cam.position.y-=focus.y-maxFocus;focus.y=maxFocus}
  cam.near=walk.active?.15:low?.29:max(.65,p.dist*.023);cam.far=low?2400:max(12000,p.dist+18000);cam.updateProjectionMatrix()
  scene.fog.near=p.dist*.86;scene.fog.far=p.dist+max(1150,min(14000,p.dist*1.65))
  if(low){
    scene.fog.near=134+cam.position.y*.95
    scene.fog.far=(night?1150:1640)+min(530,cam.position.y*3)
  }
  // Rain and fog close the view in.
  const mist=weather==='fog'?1:weather==='rain'?.55:0
  if(mist){scene.fog.near*=1-.85*mist;scene.fog.far*=1-.78*mist}
  if(!aerial&&closeUp&&!flight&&closeUp(focus,p.dist))r.shadowMap.needsUpdate=true
  skyPosition()
  reflect(avenue.keyName==='villa',night,materials.water)
  const Q=QUALITY[quality]
  exposeFor(low)
  if(low){
    const [x,z]=scenePoint()
    if(!aerial&&trees.around(x,z,Q.trees))r.shadowMap.needsUpdate=true
    cam.updateMatrixWorld();trees.draw(cam,Q.near*1.4,t*.001%3600,weather==='rain'?1.7:1)
  }else{trees.rest();motors.rest()}
  // Painted pools of light stand in for lamps on the map.
  if(pools)pools.visible=lampLevel>.5&&!low
  fronts.frontReach.value=low?Q.fronts:0;ground.groundReach.value=low?Q.ground:0
  shadows.frame(low,r.shadowMap.needsUpdate)
  if(low){
    // The street picture has its own haze.
    scene.fog.near=1e5;scene.fog.far=1e6
    picture.render(scene,cam,quality,streetLook(),t*.001%3600)
  }else{
    picture.rest();r.setRenderTarget(null);r.render(scene,cam)
  }
  if(needsUI&&!avenue.active)walk.active?updateMini():updatePins(p)
  needs=false;lastDraw=t;$('splash').hidden=true
}
requestAnimationFrame(loop)
}
}
