// A train follows the public rail alignment. Skip its animation in a distant view.
import * as T from 'three'
const {abs}=Math

export function railTrain(scene,rail){
  const V=T.Vector3,v=new V()
  const line=[],metres=[0],cars=[]
  for(let i=0;i<rail.length;i+=2){
    const pt=new V(rail[i],16.5,rail[i+1]);if(i)metres.push(metres.at(-1)+pt.distanceTo(line.at(-1)));line.push(pt)
  }
  const railLen=metres.at(-1)
  for(let k=0;k<7;k++){
    const car=new T.Group()
    for(let [y,height,col] of [[0,2.9,0xf7f6ea],[.33,1.1,0x275064],[-.73,.29,0x356c92]]){
      let obj=new T.Mesh(new T.BoxGeometry(21,height,y===0?3.5:3.63),new T.MeshLambertMaterial({color:col}));obj.position.y=y;car.add(obj)
    }
    scene.add(car);cars.push(car)
  }
  function update(t,cam,dist){
    let on=false
    for(let j=0;j<cars.length;j++){
      let f=(t*.033+2950-j*22)%railLen,ob=cars[j],i=1
      while(metres[i]<f)i++
      let a=line[i-1],b=line[i]
      ob.position.lerpVectors(a,b,(f-metres[i-1])/(metres[i]-metres[i-1]));ob.rotation.y=Math.atan2(a.z-b.z,b.x-a.x)
      let m=v.copy(ob.position).project(cam)
      if(abs(m.x)<1.15&&abs(m.y)<1.18&&m.z<1&&dist<5200)on=true
    }
    return on
  }
  return {cars,update}
}
