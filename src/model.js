import {profile,skyline,detailsGrid,fittings} from './dwellings.js'
import {estateIDs,estates} from './estates.js'
import {roofDetails,neighbourhood} from './neighbourhood.js'
import {retail,replaced} from './retail.js'
import {homes,insideHome} from './homes.js'
import {replacements} from './districts.js'
import {buildWorkshops} from './workshops.js'
import {avenueMalls} from './avenue-malls.js'
import {showrooms} from './showrooms.js'
import {parkedBikes} from './scooters.js'
import {laneMask,drawLanes} from './lanes.js'
import {streets,avenueTree} from './streets.js'
// Metres. Map coordinates are X east, Z south. Y is elevation above local grade.
import earcut from 'earcut'
import { landmarks } from './places.js'
const {sin,cos,hypot,min,max,abs,round,PI}=Math
let seed=168
export function rng(){ seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296 }
const pick=a=>a[Math.floor(rng()*a.length)]
const palette=new Map()
function rgb(c){
  if(Array.isArray(c)) return c
  if(!palette.has(c)) palette.set(c,[16,8,0].map(i=>{let n=((c>>i)&255)/255;return n<.04045?n/12.92:((n+.055)/1.055)**2.4}))
  return palette.get(c)
}
export const shade=(c,r)=>rgb(c).map(v=>min(1,v*r))
function area(a){let t=0;for(let j=a.length-2,i=0;i<a.length;j=i,i+=2)t+=a[j]*a[i+1]-a[i]*a[j+1];return t/2}
// Heading of the longest side of an outline.
function longest(a){
  let best=0,turn=0
  for(let j=a.length-2,i=0;i<a.length;j=i,i+=2){
    const u=a[i]-a[j],v=a[i+1]-a[j+1],l=u*u+v*v
    if(l>best){best=l;turn=Math.atan2(v,u)}
  }
  return turn
}
export function rect(x,z,w,d,ang=0,r=0,segments=3){
  const a=[],c=cos(ang),s=sin(ang)
  for(let i=0;i<4;i++){
    let m=(i===1||i===2?-1:1)*(w/2-r),n=(i>1?-1:1)*(d/2-r)
    for(let j=0;j<=(r?segments:0);j++){
      let u=m+r*cos((i+j/segments)*PI/2),v=n+r*sin((i+j/segments)*PI/2)
      a.push(x+u*c-v*s,z+u*s+v*c)
    }
  }
  return [a]
}
export function ellipse(x,z,w,d,ang=0,count=32){
  let a=[];for(let i=0;i<count;i++){let k=i*2*PI/count,u=w*cos(k)/2,v=d*sin(k)/2;a.push(x+u*cos(ang)-v*sin(ang),z+u*sin(ang)+v*cos(ang))}
  return [a]
}
export const scale=(p,x,z,s)=>p.map(a=>a.map((v,i)=>v*s+(1-s)*(i%2?z:x)))
export const tile=(x,z)=>Math.floor((x+4000)/2000)+'-'+Math.floor((z+8000)/2000)
export class Mesh {
  constructor(name,kind){this.name=name;this.kind=kind;this.pos=[];this.norm=[];this.col=[];this.ind=[];this.uv=['village','wall','glass','shed','clay','sheet','solar','shutter','grove'].includes(kind)?[]:null
    // How the building fronts of the street view vary (facade.js), per vertex.
    this.style=255;this.styles=['village','wall','glass'].includes(kind)?[]:null
    // Heading of a street, place across it and half its width (pavement.js).
    this.lie=[0,0,0];this.lay=['road','ground','paving'].includes(kind)?[]:null
    // Foot, height and number of each tree, and the foot again per vertex.
    if(kind==='grove'){this.grown=[];this.root=[]}
  }
  v(x,y,z,n,m,k,c,u=0,v=0){
    this.pos.push(x,y,z);this.norm.push(n,m,k);let q=rgb(c);this.col.push(q[0],q[1],q[2]);if(this.uv)this.uv.push(u,v)
    if(this.styles)this.styles.push(this.style)
    if(this.lay)this.lay.push(...this.lie)
  }
  cap(p,y,c,bottom=false){
    let a=p[0],h=[],start=this.pos.length/3
    if(p.length>1){a=a.slice();for(let i=1;i<p.length;i++){h.push(a.length/2);a.push(...p[i])}}
    const tri=earcut(a,h)
    if(this.lay)this.lie=[longest(p[0]),0,0]
    for(let i=0;i<a.length;i+=2)this.v(a[i],y,a[i+1],0,bottom?-1:1,0,c)
    for(let i=0;i<tri.length;i+=3)this.ind.push(start+tri[i],start+tri[i+(bottom?1:2)],start+tri[i+(bottom?2:1)])
  }
  shell(p,y0,y1,c,base=.75,storeys=0){
    const cl=shade(c,base)
    if(this.lay)this.lie=[0,0,0]
    for(let k=0;k<p.length;k++){
      let a=p[k],out=(area(a)>0)===(k===0)
      for(let j=a.length-2,i=0;i<a.length;j=i,i+=2){
        const ii=out?j:i,jj=out?i:j,x=a[ii],z=a[ii+1],b=a[jj],d=a[jj+1],w=hypot(b-x,d-z)
        if(w<.01)continue
        let n=(d-z)/w,l=(x-b)/w,o=this.pos.length/3,u=max(1,round(w/(this.kind==='glass'?2.5:this.kind==='shed'?5.2:3.45)))/16,v=(storeys||max(1,round((y1-y0)/3.65)))/16
        // Offset the 16 × 16 window grid by whole bays to vary occupied rooms.
        const ax=Math.floor(x+z)%16/16,ay=Math.floor(z-x)%16/16
        this.v(x,y0,z,n,0,l,cl,ax,v+ay);this.v(x,y1,z,n,0,l,c,ax,ay)
        this.v(b,y1,d,n,0,l,c,u+ax,ay);this.v(b,y0,d,n,0,l,cl,u+ax,v+ay)
        this.ind.push(o,o+1,o+2,o,o+2,o+3)
      }
    }
  }
  block(p,lo,hi,c,top=c,capBottom=false){
    this.shell(p,lo,hi,c)
    this.cap(p,hi,top)
    if(capBottom)this.cap(p,lo,c,true)
  }
  // A mitred ribbon following the original map polyline
  strip(a,y,w,c,offset=0){
    let st=this.pos.length/3,bx=0,bz=0
    for(let i=0;i<a.length;i+=2){
      let dx=a[i+2]-a[i],dz=a[i+3]-a[i+1],r=hypot(dx,dz)
      if(r>0){dx/=r;dz/=r}else{dx=bx;dz=bz}
      if(i===0){bx=dx;bz=dz}
      const m=max(.5,1+dx*bx+dz*bz),ux=-(dz+bz)/m,uz=(dx+bx)/m
      // The heading belongs to the stretch that ends here.
      if(this.lay)this.lie=[Math.atan2(bz,bx),-w/2,w/2]
      this.v(a[i]+ux*(offset-w/2),y,a[i+1]+uz*(offset-w/2),0,1,0,c)
      if(this.lay)this.lie=[this.lie[0],w/2,w/2]
      this.v(a[i]+ux*(offset+w/2),y,a[i+1]+uz*(offset+w/2),0,1,0,c)
      if(i>0){const o=st+i;this.ind.push(o-2,o-1,o,o,o-1,o+1)}
      bx=dx;bz=dz
    }
  }
  grove(x,z,h,i,datum=0){
    if(datum<1.2&&this.inLane?.(x,z))return
    // Planes share a single atlas. Tilt the top foliage out of the vertical
    // planes for a continuous outline as the camera orbits.
    const r=h*(.33+.085*rng()),spin=rng()*PI
    this.grown.push(x,datum,z,h,i)
    const c=[0xabc497,0x819b7f,0xbccf8f,0x98b984,0x99b49a][i%5]
    for(let n=0;n<3;n++){
      const top=n===2,tile=top?12+(i%4):(i+3*n)%12
      const first=this.pos.length/3,a=spin+n*PI/2
      for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
        const dx=(u-.5)*r*2,dz=top?(.5-v)*r*2:0
        const y=top?h*(.71+v*.07):h*v+.17
        this.v(x+dx*cos(a)-dz*sin(a),y+datum,z+dx*sin(a)+dz*cos(a),
          top?0:-sin(a)*.6,top?1:.8,top?0:cos(a)*.6,c,
          (tile%4+u)*.25,1-((tile>>2)+1-v)*.25)
        this.root.push(x,z)
      }
      this.ind.push(first,first+1,first+2,first,first+2,first+3)
    }
  }
  // A faceted crown with smooth normals and dark lower foliage.
  tree(x,z,h,c,datum=0){
    if(datum<1.2&&this.inLane?.(x,z))return
    // The street-level route uses trunk and overlapping, irregular crowns.
    if(!datum&&((x>-195&&x<105&&z>-650&&z<1690)||hypot(x+510,z-401)<210||hypot(x+305,z-1309)<235)){
      this.shell(rect(x,z,.36,.36),.15,h*.71,0x746354)
      const a=rng()*6
      for(let j=0;j<6;j++){
        const phase=a+j*2.4,reach=j===0?0:h*(.107+.076*rng())
        const cx=x+reach*cos(phase),cz=z+reach*sin(phase)
        const cy=h*(j===0?.78:.51+.16*rng()),r=h*(.17+.075*rng())
        const tint=shade(c,(j===0?1.14:.58)+rng()*.35)
        const start=this.pos.length/3
        this.v(cx,cy+r,cz,0,1,0,shade(tint,1.18))
        for(let k=0;k<2;k++)for(let i=0;i<6;i++){
          const t=phase+(i+k*.5)*PI/3,u=cos(t),v=sin(t),w=r*(.74+rng()*.28)
          this.v(cx+u*w,cy+(.45-k*.87)*r,cz+v*w,u*.916515,k?-.4:.4,v*.916515,shade(tint,(k?.46:.85)+rng()*.23))
        }
        this.v(cx,cy-r,cz,0,-1,0,shade(tint,.23))
        for(let i=0;i<6;i++){
          const u=start+i+1,v=start+(i+1)%6+1
          this.ind.push(start,v,u,u,v,u+6,u+6,v,v+6,start+13,u+6,v+6)
        }
      }
      return
    }
    const o=this.pos.length/3,w=h*(.30+rng()*.17),ang=rng()*6,tint=shade(c,.42)
    this.v(x,h+datum,z,0,1,0,shade(c,1.1))
    for(let i=0;i<5;i++){
      const a=ang+i*2*PI/5,n=sin(a),k=cos(a)
      this.v(x+w*n,h*.575+datum,z+w*k,n,0,k,c)
      this.ind.push(o,o+1+i,o+1+(i+1)%5,o+6,o+1+(i+1)%5,o+1+i)
    }
    this.v(x,datum,z,0,-1,0,tint)
  }
  finish(){
    const pos=new Float32Array(this.pos),col=new Uint8Array(this.col.length/3*4)
    for(let i=0,j=0;i<this.col.length;i+=3,j+=4){for(let k=0;k<3;k++)col[j+k]=round(this.col[i+k]*255);col[j+3]=this.styles?this.styles[i/3]:255}
    return {name:this.name,kind:this.kind,hits:this.hits,pos,norm:new Float32Array(this.norm),col,ind:pos.length/3<65535?new Uint16Array(this.ind):new Uint32Array(this.ind),uv:this.uv?new Float32Array(this.uv):null,
      plants:this.plants,grown:this.grown,root:this.root?new Float32Array(this.root):null,lay:this.lay?new Float32Array(this.lay):null}
  }
}
export function makeModel(d,web=false){
  seed=168
  const inLane=laneMask(d.lanes)
  let layers=new Map()
  function batch(name,kind='solid'){
    const key=name+'·'+kind
    if(!layers.has(key)){
      const mesh=new Mesh(name,kind)
      mesh.inLane=inLane
      layers.set(key,mesh)
    }
    return layers.get(key)
  }
  const base=batch('镇域底座','base')
  base.block(d.town,-52,0,0x769298,0xe1dece,true)
  base.shell(scale(d.town,0,0,1.0001),-12,-7,0xffcf81)
  let land=batch('地块','ground')
  for(const [typ,p] of d.bg)land.cap(p,.09,({industrial:0xcad4d4,residential:0xded5c6,civic:0xe5d6c3,retail:0xe4cfb7})[typ]||0xe0d1bb)
  for(const p of d.grass)land.cap(p,.17,pick([0xb7cc9f,0xc2d2a3,0xb7c99a]))
  for(const p of d.wood)land.cap(p,.23,pick([0x8cbc92,0x92bb8a,0x94bb90]))
  for(const p of d.parks)land.cap(p,.29,0xa0ce89)
  for(const p of d.pitches)land.cap(p,.33,0x72b293)
  const water=batch('西江与河涌','water'),shore=batch('水岸','ground')
  for(const p of d.water){
    water.cap(p,.47,0x5eafbd)
    for(let r of p)shore.strip(r.concat(r.slice(0,2)),.39,6,0xc7d9c1)
  }
  streets(d,batch)
  drawLanes(d,batch)
  const viaduct=batch('广珠城际 · 江门线'),rail=batch('钢轨','line')
  for(let i=2;i<d.rail.length;i+=2){
    let [x,z,u,v]=d.rail.slice(i-2,i+2),ang=Math.atan2(v-z,u-x),len=hypot(u-x,v-z)
    const deck=rect((x+u)/2,(z+v)/2,len+.54,12.6,ang)
    viaduct.block(deck,11.4,14.2,0xcccac1,0x93969a,true)
    for(let j=0;j<round(len/34);j++){
      let f=(j+.5)/round(len/34)
      viaduct.block(rect(x+(u-x)*f,z+(v-z)*f,2.45,5.5,ang),0,11.4,0xb7b1a6)
    }
  }
  if(d.rail.length)for(let n of [-5.8,-3.15,-1.7,1.7,3.15,5.8])rail.strip(d.rail,14.34,.46,0x444d56,n)
  const stone=[0xe2d9cd,0xf4ebdc,0xe5dfd5,0xe1dcda,0xe4dbc7,0xe4cec2,0xd2dbd8,0xe2e0d9]
  const roofs=[0xf1eee5,0xc5cccc,0xd7c5b5,0xdad6c9,0xe1ded6,0xedeee7,0xc1cccb,0xe7e4da,0xbccfda,0xe7b8a1]
  const upgraded=d.year>=2025&&d.blocks
  const omitted=new Set(replaced)
  for(const [id,site] of replacements)if(d.year>=site.first)omitted.add(id)
  if(d.year>=2025)for(const id of estateIDs)omitted.add(id)
  for(const [id,[height,k,p]] of d.build.entries()){
    if(omitted.has(id)||d.timeline&&!(d.timeline.build[id]&d.bit))continue
    // Historical bulk represents density, not surveyed individual storeys.
    const h=min(height,({2000:12,2005:17,2010:24,2015:36})[d.year]||Infinity)
    seed=(Math.imul(id+13,2654435761))>>>0
    let a=p[0],t=tile(a[0],a[1]),ns='建筑 '+t,cap=batch(ns,'roof')
    const spec=upgraded&&d.plans?profile(d,id):null
    const factory=upgraded&&d.blocks.styles[id]==='1'
    const wall=batch(ns,factory?'shed':spec&&[0,2,6,7].includes(spec.form)?'village':'wall')
    const paint=factory?[0xc8d4d6,0xe5e4d9,0xbac8cb,0xdce1de][id%4]:pick(stone)
    if(web)wall.style=(id*37+11)%250
    if(web&&spec){
      for(const mesh of [wall,cap]){
        mesh.hits??=[]
        mesh.hits.push(mesh.ind.length/3,id)
      }
    }
    wall.shell(p,0,h,spec?.paint??paint,.57,spec?.floors)
    cap.cap(p,h,k===1?pick([0x96bac8,0xc8d5d9,0xb4c8d0,0xbacbd4,0xdbdbd7,0xadc3cc]):pick(roofs))
    cap.cap(p,0,0xa1a5a3,true)
    if(spec)skyline(cap,d,id,p,h,spec.form)
    // Rooftop equipment on larger rectangular footprints
    if(upgraded&&d.blocks.roofs[id])roofDetails(batch,d,id,h,cap,t)
    else if(!spec && a.length===8 && abs(area(a))>190 && rng()<.47){
      let x=(a[0]+a[4])*.5,z=(a[1]+a[5])*.5
      const r=hypot(a[2]-a[0],a[3]-a[1]),v=hypot(a[4]-a[2],a[5]-a[3])
      cap.block(rect(x,z,min(r*.4,8),min(v*.5,8),Math.atan2(a[3]-a[1],a[2]-a[0])),h,h+min(2.5,h*.13),0xc1c6c5,0xe5e4d8)
    }
  }
  const greens=[0x548e74,0x619d72,0x568e69,0x88b775,0x94ba70,0x6aaa7a,0x72ab7b,0x517f68]
  for(let i=0;i<d.trees.length;i+=2){
    const x=d.trees[i],z=d.trees[i+1]
    if(d.year>=2025&&(avenueTree(x,z)||(z>-26&&z<215&&x>-105&&x<20)))continue
    if(d.timeline&&!(d.timeline.tree[i/2]&d.bit)||insideHome(x,z,d.year))continue
    seed=(Math.imul(i+339,2654435761))>>>0
    if(web&&upgraded){
      batch('绿化 '+tile(x,z),'grove').grove(x,z,5.7+rng()*5.25,i/2)
      continue
    }
    batch('绿化 '+tile(x,z),'tree').tree(x,z,6.7+rng()*6.4,pick(greens))
  }
  // Only larger contiguous roof-like areas are resolved in Sentinel-2.
  for(const [since,p] of d.timeline?.roofs||[]){
    if(since>d.year)continue
    const name='影像补充 · 大屋面 '+since
    batch(name,'wall').shell(p,0,8,0xd3d9d7)
    const top=batch(name,'roof')
    top.cap(p,8,0xb4c6cd)
    if(d.year>=2025){
      top.shell(p,7.73,8.57,0xbac0c0)
      top.shell(p,.03,.82,0x797b77)
    }
  }
  seed=168
  landmarks(d,batch)
  retail(d,batch)
  homes(d,batch,web)
  buildWorkshops(batch,d.year)
  if(d.year>=2025){
    estates(d,batch,web)
    if(upgraded)neighbourhood(d,batch)
    avenueMalls(d,batch)
    showrooms(batch)
    parkedBikes(d,batch)
  }
  const out=[]
  for(const [key,m] of layers){if(m.ind.length)out.push(m.finish());layers.delete(key)}
  if(!web&&upgraded&&d.plans){
    for(const [cell,ids] of detailsGrid(d,1200)){
      out.push(...fittings(d,ids,false,'楼房细节 '+cell))
    }
  }
  return out
}
