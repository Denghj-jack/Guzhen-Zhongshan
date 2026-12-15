// Searchable places: landmarks with hand-tuned camera stops, supplementary
// place records, estates, workshops and named roads. Built once from the 2026
// town so that pins keep their positions when the year changes.
import {crown} from './diamond.js'
import {housing,homeYears} from './homes.js'
import {residences} from './estates.js'
import {shops} from './retail.js'
import {districtHomes,workshops} from './districts.js'
import {firstYear} from './history.js'
const {max,abs}=Math

// Even-odd test of point (x,z) against a flat [x0,z0,x1,z1,…] ring.
export function contains(a,x,z){
  let inside=false
  for(let j=a.length-2,i=0;i<a.length;j=i,i+=2){
    if((a[i+1]>z)!==(a[j+1]>z)&&x<(a[j]-a[i])*(z-a[i+1])/(a[j+1]-a[i+1])+a[i])inside=!inside
  }
  return inside
}

export const districtNames={
  '海洲':['海洲片区','海都广场','海洲市场','海洲健身广场','海洲医院','万科城','魏氏宗祠','欧氏宗祠','水月宫'],
  '曹步':['曹步片区','大信新都汇','中山古镇雅居乐花园','中山市曹步初级中学','曹三学校','曹一小学','曹一公园','首龙新村']
}

export const STREET_VIEW='中兴大道街景'

export function buildPlaces(d,basePlaces,districtPlaces){
  let points=[
   ['利和中心','利和中心',735,-.68,.36,136,'305 米的玻璃主塔，南侧是万腾灯博，东侧为幸福华庭。'],
   ['华艺广场','华艺广场',680,.96,.47,76,'中兴大道与岐江公路交会处，裙楼用弧形转角和屋顶花园表现。主楼高度为近似值。'],
   ['星光联盟','星光联盟',620,-.74,.58,24,'中兴大道沿线的大型灯饰卖场。浅色竖向立面围合中央采光顶。'],
   ['灯都生态湿地公园','湿地公园',1180,.46,.73,0,'水面、岛屿和步道按公开地图建模，树木为示意布置。',[902,-48,3]],
   ['灯都古镇会议展览中心','会展中心',620,-.92,.59,10,'灯博会主会场。三跨展厅及弧形门厅按公开照片简化。'],
   ['古镇站','古镇站',560,.27,.5,12,'广珠城际江门支线的高架车站。列车动画仅作演示。'],
   ['古镇灯饰大厦','灯饰大厦',480,-.11,.48,40,'与星光联盟相邻的双塔建筑，位于古镇镇政府北面。'],
   ['苏炳添体育馆','苏炳添体育馆',420,.26,.65,15,'沿镇中心公共空间布置，采用椭圆形穹顶表现。'],
   ['大信新都汇','大信新都汇',734,.06,.66,12,'沿新兴大道向西南看，过长安路口就是富都花园。商场北侧隔街还有两片住宅。'],
   ['海洲片区','海洲',2150,-.28,.84,0,'从海洲市场看向北面的沿河村落，南面是东岸西路。点搜索框里的「海洲」浏览更多地点。',[-992,-5120,15]],
   ['外海大桥','外海大桥',1580,-.69,.76,0,'西江上的公路桥。模型在古镇镇界处截断。',[-1758,2162,4]],
   ['古镇镇政府','古镇镇政府',480,.73,.58,10,'古镇镇中心，附近有灯饰大厦与人民广场。'],
   ['光立方','光立方',520,-.63,.59,13,'与苏炳添体育馆相邻的灯饰商业建筑。'],
   ['万腾灯博','万腾灯博',860,-.47,.54,23,'位于利和中心塔楼南侧，毗邻古镇站。点「全镇街景」中的「城南」可看临街入口。'],
   ['利和幸福华庭','幸福华庭',885,.12,.34,65,'两排住宅按公开楼盘资料估建，楼位和南排逐栋高度有误差。',[1650,1900,155]],
   ['时代广场','时代广场',254,-2.56,.24,44,'街角拱门上方的塔冠托着一颗切面钻石。钻石尺寸和配色为估绘。',[crown.x,crown.z,d.landmarks['时代广场'][2]+crown.rise]],
   ['银泉广场','银泉广场',310,2.41,.38,45,'银泉酒店所在的商业楼，金色塔尖与时代广场隔街相望。塔楼高度为估算。',[-582,383,106]],
   ['华丰汇','华丰汇',375,-.16,.39,45,'中山华丰汇购物中心。斜向塔楼落在商业裙楼东侧，西侧设有大面积采光顶。楼高为估算。',[-266,1309,108]],
   ['利和北楼','利和北楼',310,2.51,.42,53,'利和中心东侧的北楼，名称按模型方位标示。'],
   ['利和南楼','利和南楼',310,.41,.39,53,'利和中心东侧的南楼，名称按模型方位标示。'],
   ['中兴大道街景','街景',103,-.092,.116,3.6,'沿中兴大道看车流，左侧为世贸新天地一带，右侧为星光联盟。切换夜景可看车灯。',[-46.5,86,1]],
   ['曹步片区','曹步',2460,.34,.77,0,'从曹一、曹二到曹三，可看大信新都汇附近的住宅和沿路厂房。点搜索框里的「曹步」浏览更多地点。',[1038,-1580,21]]
  ].map(([name,short,dist,yaw,elev,ty,info,xyz],i)=>{
    const [x,z,h]=xyz||d.landmarks[name]
    return {name,short,dist,yaw,elev,ty,info,x,z,h:name==='华艺广场'?198:h,i}
  })
  const categories={商场:['时代广场','银泉广场','华丰汇','利和中心','星光联盟','华艺广场','光立方','万腾灯博','大信新都汇'],楼盘:['利和幸福华庭'],办公:['利和北楼','利和南楼','古镇灯饰大厦','古镇镇政府']}
  const aliases={'时代广场':'灯都时代广场 钻戒 钻石','星光联盟':'星光联盟全球品牌灯饰中心','华丰汇':'中山华丰汇购物中心','利和中心':'中山利和威斯汀酒店','利和幸福华庭':'利和·幸福华庭','万腾灯博':'利和灯博中心 利和灯博 万腾灯博中心','中兴大道街景':'全镇街景 逛古镇 街上 车辆 汽车 车流'}
  for(const p of points){
    p.category=Object.keys(categories).find(k=>categories[k].includes(p.name))||'地标'
    p.alias=aliases[p.name]||''
  }
  function contains(a,x,z){
    let inside=false
    for(let j=a.length-2,i=0;i<a.length;j=i,i+=2){
      if((a[i+1]>z)!==(a[j+1]>z)&&x<(a[j]-a[i])*(z-a[i+1])/(a[j+1]-a[i+1])+a[i])inside=!inside
    }
    return inside
  }

  const districtNames={
    '海洲':['海洲片区','海都广场','海洲市场','海洲健身广场','海洲医院','万科城','魏氏宗祠','欧氏宗祠','水月宫'],
    '曹步':['曹步片区','大信新都汇','中山古镇雅居乐花园','中山市曹步初级中学','曹三学校','曹一小学','曹一公园','首龙新村']
  }
  const locations=[
    ...basePlaces,
    ...districtHomes.map(({name,place,district,first})=>({
      name,category:'街区',note:'按影像估绘的住宅，名称表示方位。',...place,district,first
    })),
    ...workshops.filter(s=>s.name!=='海洲 · 北海工业区').map(({name,first,buildings})=>{
      const mean=k=>buildings.reduce((sum,b)=>sum+b[k],0)/buildings.length
      const x=mean(0),z=mean(1)
      const radius=Math.max(...buildings.map(([u,v,w,h])=>Math.hypot(x-u,z-v)+Math.hypot(w,h)/2))
      return {name,x,z,first,category:'厂区',district:name.startsWith('海洲')?'海洲':'曹步',
        h:Math.max(...buildings.map(b=>b[5])),dist:Math.max(320,radius*3.1),
        note:'按屋顶轮廓和方向补绘的厂房。名称用于方位识别，屋高与外观为估计。'}
    }),
    ...districtPlaces
  ]
  for(const name of Object.keys(housing))if(!locations.some(p=>p.name===name))locations.push({name,category:'楼盘'})
  for(const loc of locations){
    const named=points.find(p=>p.name===loc.name)
    if(named){named.ring=loc.ring;continue}
    const {name,category,ring,approx}=loc
    const residence=residences[name]
    const [x,z,roof]=housing[name]||shops[name]||[loc.x,loc.z,residence?.[1]||0]
    let h=roof||loc.h||0,span=0
    if(ring)for(let j=0;j<ring.length;j+=2)span=max(span,Math.hypot(ring[j]-x,ring[j+1]-z))
    if(!h)for(const [height,,[a]] of d.build){
      if(abs(x-a[0])>span+250||abs(z-a[1])>span+250)continue
      if(contains(a,x,z)||(ring&&contains(ring,a[0],a[1])))h=max(h,height)
    }
    if(name==='银泉酒店')h=68
    if(name==='中山利和威斯汀酒店')h=305
    if(name==='中山利和希尔顿花园酒店')h=95
    if(name==='灯都时代酒店')h=61
    const dist=residence?residence[2]:roof?max(610,span*2.9):max(295,span*3.25,h*2.7,approx?480:0)
    const info=loc.district&&loc.note?loc.note:residence?residence[3]:shops[name]?'按街区影像细化的商业建筑，裙楼和塔楼高度为估算。':name==='万科金域国际'?'根据影像估建可辨的住宅，未将所有规划楼栋视为已建成。':
      name==='万科中央公园'?'同益路两侧的住宅组团，楼位和层数为估算。':roof?'按影像和公开资料估建住宅组团，楼高及楼位为示意。':
      loc.note||(approx?'根据公开地点资料估计位置，可查看周边街区。':ring?'按公开地图范围定位，可点选范围内的建筑。':'根据公开地图上的地点标记定位，楼位可能有偏差。')
    points.push({...loc,x,z,h,alias:name==='灯都华庭'?'灯都华庭别墅 临水别墅 灯都华庭联排':name==='世贸新天地'?'世贸商业广场':loc.alias,short:name,dist:loc.dist||dist,yaw:residence?-.16:.32,elev:residence?.76:roof?.48:.66,ty:h*.36,i:points.length,info})
  }
  for(const p of points){
    p.district??=Object.keys(districtNames).find(k=>districtNames[k].includes(p.name))
    if(p.name==='北海工业区')Object.assign(p,{dist:700,elev:.74})
    if(p.name==='海洲万科城南侧民居')Object.assign(p,{dist:430,elev:.64,yaw:.48})
    if(p.name==='海洲魏氏宗祠周边民居')Object.assign(p,{dist:360,elev:.86,yaw:.3})
    if(p.name==='富都花园')Object.assign(p,{dist:636,yaw:-.36,elev:.68,ty:18})
  }
  const streets=d.named.map(([name,[x,z]])=>({name,short:name,dist:1230,yaw:0,elev:1.11,ty:0,x,z,h:1,category:'道路',info:'定位到这条道路在模型内最长一段的中点。'}))
  const allPoints=points.concat(streets)
  const streetView=points.find(p=>p.name==='中兴大道街景')
  return {points,streets,allPoints,streetView}
}

// Whether a place exists in the year shown by town `d`.
export function isPresent(p,d){
  if(p.category==='道路')return d.year>=2025||d.roadNames.has(p.name)
  if(p.name===STREET_VIEW)return d.year>=2025
  if(p.name==='海洲片区'||p.name==='曹步片区')return true
  return d.year>=(p.first||homeYears[p.name]||shops[p.name]?.[3]||firstYear(p.name)||2025)
}

// Earlier names or wording for places that opened or were renamed later.
export function displayName(p,d){
  if(p.name==='苏炳添体育馆'&&d.year<=2020)return '古镇体育馆'
  if((p.name==='银泉广场'&&d.year<=2015)||(p.name==='华丰汇'&&d.year<=2020))return p.name+'现址'
  return p.name
}
