// The two mapped carriageways are not quite parallel. Trace the island
// halfway between them rather than assuming a constant median width.
import {rect,ellipse,shade} from './model.js'
const {sin,cos,PI,hypot,atan2,max,min,abs}=Math
const iron=0x344655,steel=0x889596,brass=0xc88d42,led=0xffe8af

// Sectioned shaft, curved bracket, pendant and luminaire. x,z locate the
// downward lamp face, matching streetLights() in the viewer.
export function avenueLamp(poles,light,x,y,z,dx,dz){
  const a=atan2(dz,dx)
  const point=(s,u=0)=>[x-dz*s+dx*u,z+dx*s+dz*u]
  const box=(s,w,l,u=0)=>rect(...point(s,u),w,l,a)
  const pipe=(s,r,lo,hi,c)=>poles.shell(ellipse(...point(s),r,r,a,6),lo,hi,c)
  poles.block(box(2.1,.54,.54),.52,1.11,0x6d797d)
  pipe(2.1,.39,1.11,2.01,iron)
  pipe(2.1,.43,1.88,2.06,brass)
  pipe(2.1,.215,2.05,y+.58,iron)
  const beam=(s,h,t,g,r,color,mesh=poles)=>{
    // An inclined, square-section beam in the local vertical plane.
    const len=hypot(t-s,g-h),nx=(g-h)/len,ny=(s-t)/len
    const corners=[[-1,0,0],[0,nx,ny],[1,0,0],[0,-nx,-ny]]
    const base=mesh.pos.length/3
    for(const [offset,height] of [[s,h],[t,g]])for(const [u,v,b] of corners){
      const [px,pz]=point(offset+r*v,r*u)
      mesh.v(px,height+r*b,pz,dx*u-dz*v,b,dz*u+dx*v,color)
    }
    for(let i=0;i<4;i++){
      const p=base+i,q=base+(i+1)%4
      mesh.ind.push(p,q,p+4,q,q+4,p+4)
    }
  }
  const arm=[[2.1,y-.81],[1.74,y-.35],[1.23,y+.04],[.62,y+.25],[0,y+.26]]
  for(let i=1;i<arm.length;i++)beam(...arm[i-1],...arm[i],.113,steel)
  beam(2.1,y+.39,1.23,y+.04,.063,brass)
  poles.block(box(0,.5,1.11),y+.02,y+.23,iron,steel)
  light.block(box(0,.43,1.02),y-.11,y+.02,led,led,true)
  poles.block(box(2.1,.28,.28),y+.53,y+.66,brass)
  // A smaller walkway arm has a warm, hanging diamond-shaped lantern.
  beam(2.1,y-2.07,3.37,y-1.57,.08,iron)
  beam(3.21,y-1.64,3.21,y-1.96,.04,brass)
  for(let sign of [-1,1]){
    beam(3.21,y-1.95,3.21+sign*.32,y-2.42,.054,brass)
    beam(3.21+sign*.32,y-2.42,3.21,y-2.88,.052,brass)
  }
  light.block(box(3.21,.22,.25),y-2.68,y-2.1,0xffb65c)
}

// Use irregular rings instead of a single angular equator in the street
// close-ups. All variation is deterministic and local to each plant.
function crown(mesh,x,y,z,r,h,c,phase){
  const close=z>-30&&z<320,base=mesh.pos.length/3
  const n=close?(h>1?9:6):6,rows=close?(h>1?3:2):1
  mesh.v(x,y+h,z,0,1,0,shade(c,1.21))
  for(let j=0;j<rows;j++){
    const angle=(j+1)*PI/(rows+1),ny=cos(angle),s=sin(angle)
    for(let i=0;i<n;i++){
      const a=phase+(i+.34*(j%2))*PI*2/n,u=cos(a),v=sin(a)
      const ripple=sin(a*3.27+j*2.8),f=.92+.15*ripple
      const w=r*(rows>1?s**.73:1)*f
      mesh.v(x+u*w,y+h*(ny+.13*sin(a*3.7+j)),z+v*w,u*s,ny,v*s,
        shade(c,.77+.43*ny+.2*ripple))
      const p=base+1+j*n+i,q=base+1+j*n+(i+1)%n
      if(j)mesh.ind.push(p-n,q-n,p,q-n,q,p)
      else mesh.ind.push(base,q,p)
    }
  }
  mesh.v(x,y-h,z,0,-1,0,shade(c,.28))
  const end=base+1+n*rows
  for(let i=0;i<n;i++)mesh.ind.push(end,end-n+i,end-n+(i+1)%n)
  if(!close)return
  // Leaf sprays at the perimeter break up the silhouette and provide
  // highlights at the top of each crown, including the median planting.
  const sprays=h>1?30:14
  for(let i=0;i<sprays;i++){
    const a=phase+2.4*i,u=cos(a),v=sin(a),ny=.34+.58*sin(phase+i*4.17)
    const s=Math.sqrt(1-ny*ny),q=r*s,w=r*(.095+.056*cos(a*7))
    const px=x+q*u*.81,pz=z+q*v*.81,py=y+h*ny
    const p=mesh.pos.length/3,light=shade(c,1.09+.51*sin(a*13))
    for(const side of [-1,1])mesh.v(px-v*w*side,py,pz+u*w*side,u*s,ny,v*s,c)
    mesh.v(px+u*r*.36,py+h*(.19+.18*cos(a)),pz+v*r*.36,u*s,ny,v*s,light)
    mesh.ind.push(p,p+1,p+2)
  }
}
function palm(mesh,x,z,h,phase){
  mesh.shell(ellipse(x,z,.39,.39,phase,6),.9,h,0x90745b)
  for(let j=1;j<6;j++){
    const y=h-.43*j
    mesh.shell(ellipse(x,z,.43,.43,phase,6),y,y+.08,0x615038)
  }
  const close=z>-30&&z<320
  for(let i=0;i<(close?19:14);i++){
    const a=phase+i*2.4,u=cos(a),v=sin(a)
    const f=i/18,radius=1.26+1.62*f+.35*cos(i*3),lift=2.6-2.57*f
    const segments=close?11:6
    const blade=(t,l,w,drop,color)=>{
      const y=h+lift*t+.87*sin(PI*t)-2.0*f*t*t-drop
      mesh.v(x+(t*radius+l)*u-v*w,y,z+(t*radius+l)*v+u*w,0,1,0,color)
    }
    const tone=shade(i%2?0x659248:0x447d47,1.26-.64*f)
    for(let j=0;j<segments;j++){
      const t=j/segments,t1=(j+1)/segments,p=mesh.pos.length/3
      const width=(close?.07:.28)*sin(PI*t)+.021
      for(const k of [t,t1])for(const side of [-1,1])
        blade(k,0,side*width,0,side===1?tone:shade(tone,.79))
      mesh.ind.push(p,p+1,p+2,p+2,p+1,p+3)
      if(close&&j){
        for(const side of [-1,1]){
          const edge=side*(.2+.27*sin(t*PI))*(1+.18*cos(i+j*4))
          const tip=mesh.pos.length/3
          blade(t1,.1,edge,.21+.13*sin(j+side),shade(tone,.9+.27*sin(j+phase)))
          const k=p+(side===1?1:0)
          if(side===1)mesh.ind.push(k,tip,k+2)
          else mesh.ind.push(k,k+2,tip)
        }
      }
    }
  }
}
function tree(mesh,x,z,i){
  const h=5.8+sin(i*4.21)*.92
  mesh.shell(ellipse(x,z,.43,.43,0,6),.85,h,0x624d3c)
  if(z>-30&&z<320){
    // Three tapered limbs rise from the trunk into the lower foliage.
    for(let k=0;k<3;k++){
      const angle=i+k*2.1,b=mesh.pos.length/3
      for(let row=0;row<3;row++)for(let step=0;step<5;step++){
        const a=step*2*PI/5,r=.158-.046*row,reach=[0,.59,1.52][row]
        mesh.v(x+cos(angle)*reach+r*cos(a),h-2.6+row*1.15,z+sin(angle)*reach+r*sin(a),cos(a),0,sin(a),0x614c3a)
        if(row){
          const p=b+row*5+step,q=b+row*5+(step+1)%5
          mesh.ind.push(p-5,p,q,p-5,q,q-5)
        }
      }
    }
  }
  for(let j=0;j<8;j++){
    const a=i+2.4*j,l=j===0?0:1.48+.28*cos(4*a)
    crown(mesh,x+cos(a)*l,h+(j===0?1.21:.52*sin(2*a)),z+sin(a)*l,
      1.72+.31*sin(3*a),1.62+.31*cos(a),[0x498456,0x467647,0x357255,0x639349][j%4],a)
  }
}
function bench(solid,at){
  for(let j of [-1,1])solid.block(at(j*.72,0,.12,.58),.85,1.26,iron)
  for(let j of [-1,0,1])solid.block(at(0,j*.19,2.12,.164),1.25,1.34,0x986245,0xbf8152)
  for(let j of [-1,1])solid.block(at(j*.72,.27,.09,.08),1.2,1.76,iron)
  solid.block(at(0,.24,2.12,.085),1.48,1.74,0x986245)
  solid.block(at(1.96,0,.61,.56),.85,1.62,iron)
  solid.block(at(1.96,0,.55,.49),1.62,1.82,0x192635)
  solid.block(at(1.96,0,.65,.59),1.82,1.89,steel)
}

// Every plant is also listed by kind, foot, height, width, depth and heading.
// The street view of the web map draws its modelled trees (plants.js) from
// this list in place of the simple shapes above.
export const PLANTS=['ficus','ficus2','bauhinia','mango','palm','bush','hedge']
const STREET=[0,2,1,3,0,1,2]

export function avenue(batch,ways,lamps,inRoad){
  const west=[],east=[]
  for(const [,w,a] of ways)for(let i=2;i<a.length;i+=2){
    const x=a[i-2],z=a[i-1],u=a[i],v=a[i+1]
    if(abs(v-z)>abs(u-x)*2)(v>z?west:east).push({x,z,u,v,w})
  }
  function axis(segments,s){
    const line=segments.find(({z,v})=>s>=min(z,v)&&s<=max(z,v))
    if(!line)return null
    const {x,z,u,v}=line
    return x+(u-x)*(s-z)/(v-z)
  }
  const pavement=batch('中兴大道 · 石材铺地','ground'),detail=batch('中兴大道 · 街道设施')
  const leaves=batch('中兴大道 · 绿化','tree'),paint=batch('车道线','line')
  const list=leaves.plants=[]
  const stone=0xc6c3b9
  // Leave dropped kerbs at cross streets, driveways and pedestrian crossings.
  const spans=[[-260,-121],[-28,308],[327,411],[623,639],[663,813],[876,895],[916,1000],[1027,1080],[1103,1258],[1281,1340]]
  let serial=0
  for(const [start,end] of spans){
    const breaks=new Set([start,end])
    for(const {z,v} of [...west,...east])for(const t of [z,v])if(t>start&&t<end)breaks.add(t)
    const zs=[...breaks].sort((a,b)=>a-b)
    for(let n=1;n<zs.length;n++){
      const z=zs[n-1],v=zs[n],w0=axis(west,z),e0=axis(east,z),w1=axis(west,v),e1=axis(east,v)
      if([w0,w1,e0,e1].includes(null))continue
      const x=(w0+e0)/2,u=(w1+e1)/2
      const angle=atan2(v-z,u-x),L=hypot(u-x,v-z),island=min(e0-w0,e1-w1)-12.4
      if(island>1.1){
        const width=min(3.9,island)
        pavement.block(rect((x+u)/2,(z+v)/2,L,width,angle),.28,.92,0xa8a7a1,stone)
        pavement.strip([x,z,u,v],.93,width-.44,0x547847)
        for(let j=1;j<L-1;j+=1.45){
          const f=j/L
          const spread=min(width*.37,1.37),height=.5+.085*sin(3.23*j)+.045*cos(j*7)
          const tint=sin(j*.39)>0?0x4e783a:0x44713d
          crown(leaves,x+(u-x)*f,1.21,z+(v-z)*f,spread,height,tint,j)
          list.push(6,x+(u-x)*f,.9,z+(v-z)*f,.72+height*.5,1.3,spread*2,angle)
        }
      }
      for(const side of [-1,1]){
        const X=side<0?w0:e0,U=side<0?w1:e1,theta=atan2(v-z,U-X),len=hypot(U-X,v-z)
        const walk=z<420?5.45:3.85
        const at=(s,l)=>[X+cos(theta)*s+sin(theta)*side*l,z+sin(theta)*s-cos(theta)*side*l]
        const box=(s,l,b,d)=>rect(...at(s,l),b,d,theta)
        const strip=(s,t,l,width,h,c)=>pavement.strip([...at(s,l),...at(t,l)],h,width,c)
        pavement.block(box(len/2,6+walk/2,len,walk),.15,.86,0x959592,stone)
        strip(0,len,6.19,.38,.87,0xd9dad1)
        strip(0,len,6.43,.07,.872,0x777d7a)
        strip(0,len,8.85,.37,.878,0xd0a35b)
        for(const shift of [-.11,0,.11])strip(0,len,8.85+shift,.032,.886,0xecbe72)
        for(let j=0;j<len-1;j+=2.1){
          strip(j,j+.035,6+walk/2,walk,.874,0x999a93)
          if(j%14<2.1)strip(j,j+.78,6.19,.36,.877,0x757b7b)
        }
        for(let j=8;j<len-4;j+=14.7){
          const [px,pz]=at(j,7.52)
          if(pz>4&&pz<192&&px>-30&&px<-8)continue
          if(pz>115&&pz<150||pz>173&&pz<211)continue
          if(inRoad(px,pz)||lamps.some(([lx,lz])=>hypot(lx-px,lz-pz)<3.8))continue
          const i=serial++
          pavement.block(box(j,7.52,2.45,1.54),.86,1.04,0x858882,0xe1e1da)
          pavement.cap(box(j,7.52,2.19,1.28),1.055,0x675f4d)
          // Keep the western shop signs visible over the planting bed.
          if(px>-85&&px<-62&&pz>75&&pz<112){
            crown(leaves,px,1.51,pz,.71,.63,0x548445,i+1)
            list.push(5,px,1.03,pz,1.05,1.35,1.35,i)
          }else if(z<420&&i%3===1){
            palm(leaves,px,pz,7.1+sin(i),i)
            list.push(4,px,.85,pz,10.6+sin(i)*1.1,0,0,i)
          }else{
            tree(leaves,px,pz,i)
            const h=8.3+sin(i*4.21)*1.1
            list.push(STREET[i%7],px,.85,pz,h,0,0,i*2.4)
          }
          for(let step of [-.81,.81]){
            const [tx,tz]=at(j+step,7.52)
            crown(leaves,tx,1.36,tz,.52,.48,0x6b9347,i)
            list.push(5,tx,1.02,tz,.62+.08*sin(i+step),.98,.98,i+step)
          }
          if(i%3===1&&j+7<len&&z<420){
            const [p,q]=at(j+5,7.41)
            if(lamps.every(([lx,lz])=>hypot(lx-p,lz-q)>3))
              bench(detail,(s,l,b,d)=>box(j+5+s,7.41+l,b,d))
          }
        }
      }
    }
  }
  // Advance arrows on approaching lanes.
  for(const [rows,z,dir] of [[east,-13,-1],[west,472,1],[east,558,-1],[west,805,1],[east,883,-1],[west,1380,1]]){
    const x=axis(rows,z),next=axis(rows,z+dir*5)
    if(x==null||next==null)continue
    const theta=atan2(dir*5,next-x),ux=cos(theta),uz=sin(theta)
    for(const offset of [-3.75,0,3.75]){
      const outline=[-3,-.17,.85,-.17,.85,-.75,3,0,.85,.75,.85,.17,-3,.17]
      const pts=[]
      for(let i=0;i<outline.length;i+=2){
        const s=outline[i],l=outline[i+1]+offset
        pts.push(x+ux*s-uz*l,z+uz*s+ux*l)
      }
      paint.cap([pts],.755,0xfffdf3)
    }
  }
}
