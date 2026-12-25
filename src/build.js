import {townAt,years} from './history.js'
import {build} from 'esbuild'
import {readFileSync,writeFileSync,existsSync,readdirSync} from 'node:fs'
import {mkdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {PNG} from 'pngjs'
import {validateBytes} from 'gltf-validator'
import {makeModel} from './model.js'
mkdirSync('work',{recursive:true})
const read=p=>readFileSync(p,'utf8')
const raw=JSON.parse(read('data/model.json'))
raw.plans=JSON.parse(read('data/dwellings.json'))
raw.blocks=JSON.parse(read('data/blocks.json'))
raw.timeline=JSON.parse(read('data/history/timeline.json'))
const input=JSON.stringify(raw),d=townAt(raw,2026)
function facade(glass,light,domestic=false){
  // Sixteen floors by sixteen bays. Keep room lights inside the frames.
  const w=512,img=new PNG({width:w,height:w})
  for(let y=0;y<w;y++)for(let x=0;x<w;x++){
    const s=x%32,t=y%32,j=x>>5,k=y>>5
    const hash=Math.sin(j*19.512+k*32.19+89.22)*49265.123
    const q=hash-Math.floor(hash),curtain=(j*17+k*13)%9
    const pane=glass?(s>=2&&t>=3&&t<29):(s>=5&&s<27&&t>=6&&t<25)
    const frame=glass?s===16||t===23:s===15||s===16||t===11
    const blinds=pane&&curtain<4&&t<(glass?9:13)+curtain*2
    let c
    if(light){
      const on=q>(glass?.5:.67)
      const glow=q>.91?[182,217,232]:q>.73?[255,212,149]:[255,163,86]
      c=pane&&!frame&&on?glow.map(v=>v*(blinds?.31:.97-t*.009)):[0,0,0]
    }else if(pane){
      const v=(glass?172:91)+q*38+(glass?-1:.65)*(t-12)
      c=[v*.77,v*.99,v*1.09]
      if(blinds)c=[v*.87,v*.94,v*.98]
      if(!glass&&s<8+curtain*.55)c=[166,172,169]
      if(frame)c=glass?[104,131,144]:[187,190,180]
      if(t===(glass?3:6)||s===(glass?2:5))c=[65,80,88]
    }else if(glass)c=t>=29?[85,111,126]:s===0||t===2?[207,219,217]:[137,162,173]
    else if(t===25&&s>=4&&s<28)c=[255,255,251]
    else if(t===26&&s>=4&&s<28||t===31)c=[195,193,188]
    else c=[248,246,243]
    if(domestic&&!light){
      const lime=(j*21+k*11)%7
      if(!pane){
        const grout=t%4===0||((s+4*(t>>2))%8===0)
        const shade=t===2?192:t===1||t===26?218:t===31?185:grout?231:249
        c=[shade,shade-1,shade-3]
        if(t===5&&s>3&&s<28)c=[147,142,132]
        if(t===25&&s>2&&s<29)c=[252,248,240]
        if(t===26&&s>2&&s<29)c=[149,144,135]
      }else if(frame)c=lime<4?[89,89,83]:[176,175,168]
      else if(s===6||s===25||t===24)c=[88,97,102]
      else if(s<8+curtain*.52)c=[175+lime*5,169+lime*5,153+lime*5]
    }
    // The alpha channel of the web-only emission texture masks reflection.
    img.data.set([...c.map(v=>Math.min(255,Math.round(v))),light?pane&&!frame?(blinds?90:255):0:255],(y*w+x)*4)
  }
  return PNG.sync.write(img)
}
const textures={wall:facade(false,false),glass:facade(true,false),wallLit:facade(false,true),glassLit:facade(true,true)}
textures.village=facade(false,false,true)
const diffuse=['wall','glass','clay','sheet','solar','shutter','shed']
function pattern(type){
  const size=256,img=new PNG({width:size,height:size})
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const a=x%16,b=y%16
    let c=[250,250,250]
    if(type==='clay'){
      const d=(x+8*(Math.floor(y/16)%2))%16
      c=[0,0,0].map(()=>Math.round(209+23*Math.sin(d*.3927)+b*1.18-(b===0?77:0)))
    }
    if(type==='sheet'){
      const strip=y>92&&y<131&&x>16&&x<235
      const v=a<3?166:a<5?255:232
      c=strip?(x%36<4?[80,113,128]:[173,216,240]):[v,v,v]
    }
    if(type==='solar')c=x%64<4||y%128<5?[193,202,202]:a===0||b===0?[87,117,144]:[47,70,91]
    if(type==='shutter')c=[1,1,1].map(()=>y%4===0?142:232)
    if(type.startsWith('shed')){
      const on=(Math.floor(x/16)*7+Math.floor(y/16)*5)%11
      const glass=b>=4&&b<11&&a>=1&&a<15
      const bar=a%5===0||b===8
      if(type==='shedLit')c=glass&&!bar&&on<4?[162,197,212]:[0,0,0]
      else if(glass)c=bar?[139,155,158]:on<4?[99,136,142]:[79,108,119]
      else if(!b||!a)c=[180,189,192]
      else if(b===12)c=[127,153,166]
    }
    img.data.set([...c,255],(y*size+x)*4)
  }
  return PNG.sync.write(img)
}
for(const name of [...diffuse.slice(2),'shedLit'])textures[name]=pattern(name)
diffuse.push('village')
const credits='© OpenStreetMap contributors, Overture Maps Foundation (ODbL). East Asian Buildings 10.5281/zenodo.8174931, CMAB Zhang et al. 10.6084/m9.figshare.27992417.v7, ESA WorldCover 2021 v200 10.5281/zenodo.7254221. CC BY 4.0. SinoLC-1 Li et al. (2023) 10.5281/zenodo.7709281, CC BY 4.0, used for inferred paths. Contains modified Copernicus Sentinel data (2020, 2025, 2026). Simplified 3D visualization, estimated heights.'
async function glb(){
  const chunks=[],mats={},groups=new Map(),ms=makeModel(d)
  let bytes=0
  const g={asset:{version:'2.0',generator:'Guzhen · Three-dimensional town study',copyright:credits},scene:0,scenes:[{name:'灯都古镇',nodes:[],extras:{WGS84:[113.185,22.620],axes:'+X east, +Y up, +Z south, metres',buildingFootprints:d.count}}],nodes:[],meshes:[],materials:[],textures:[],images:[],accessors:[],bufferViews:[],buffers:[]}
  function store(a,target){
    let b=Buffer.from(a.buffer,a.byteOffset,a.byteLength),id=g.bufferViews.length
    g.bufferViews.push({buffer:0,byteOffset:bytes,byteLength:b.length,target})
    chunks.push(b);bytes+=b.length
    if(bytes%4){chunks.push(Buffer.alloc(4-bytes%4));bytes+=4-bytes%4}
    return id
  }
  function acc(data,w,position=false){
    const id=g.accessors.length,A={bufferView:store(data,w===1?34963:34962),componentType:data instanceof Float32Array?5126:data instanceof Uint32Array?5125:data instanceof Uint16Array?5123:5121,count:data.length/w,type:['','SCALAR','VEC2','VEC3','VEC4'][w]}
    if(w===4)A.normalized=true
    if(position){
      A.min=[Infinity,Infinity,Infinity];A.max=[-Infinity,-Infinity,-Infinity]
      for(let i=0;i<data.length;i++) {A.min[i%3]=Math.min(A.min[i%3],data[i]);A.max[i%3]=Math.max(A.max[i%3],data[i])}
    }
    g.accessors.push(A);return id
  }
  for(let key of diffuse){
    g.textures.push({source:g.images.length});g.images.push({name:key,mimeType:'image/png',bufferView:store(textures[key])})
  }
  for(let m of ms){
    if(mats[m.kind]===undefined){
      mats[m.kind]=g.materials.length
      const pbr={metallicFactor:0,roughnessFactor:m.kind==='glass'?.32:m.kind==='water'?.28:.85}
      if(m.kind==='diamond')pbr.roughnessFactor=.14
      if(m.kind==='shopGlass'){pbr.baseColorFactor=[1,1,1,.22];pbr.roughnessFactor=.15}
      if(m.uv)pbr.baseColorTexture={index:diffuse.indexOf(m.kind)}
      g.materials.push({name:m.kind,pbrMetallicRoughness:pbr,doubleSided:true,
        alphaMode:m.kind==='shopGlass'?'BLEND':'OPAQUE'})
    }
    let attr={POSITION:acc(m.pos,3,true),NORMAL:acc(m.norm,3),COLOR_0:acc(m.col,4)}
    if(m.uv)attr.TEXCOORD_0=acc(m.uv,2)
    if(!groups.has(m.name))groups.set(m.name,[])
    groups.get(m.name).push({attributes:attr,indices:acc(m.ind,1),material:mats[m.kind]})
  }
  for(let [name,primitives] of groups){
    g.scenes[0].nodes.push(g.nodes.length);g.nodes.push({name,mesh:g.meshes.length})
    g.meshes.push({name,primitives})
  }
  g.buffers=[{byteLength:bytes}]
  let j=Buffer.from(JSON.stringify(g))
  j=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)])
  const hd=Buffer.alloc(20),bd=Buffer.alloc(8)
  hd.write('glTF');hd.writeUInt32LE(2,4);hd.writeUInt32LE(28+j.length+bytes,8);hd.writeUInt32LE(j.length,12);hd.write('JSON',16)
  bd.writeUInt32LE(bytes);bd.write('BIN\0',4)
  const data=Buffer.concat([hd,j,bd,...chunks])
  const result=await validateBytes(new Uint8Array(data),{maxIssues:30})
  console.log(result.info,result.issues.numErrors,result.issues.numWarnings,result.issues.messages.slice(0,2))
  writeFileSync('work/validation.json',JSON.stringify(result,null,2))
  if(result.issues.numErrors)throw Error('GLB failed to validate')
  writeFileSync('灯都古镇.glb',data)
}
if(!process.argv.includes('--web'))await glb()
if(existsSync('src/viewer.js')&&existsSync('src/template.html')){
  const {outputFiles}=await build({entryPoints:['src/viewer.js'],format:'iife',target:'es2020',bundle:true,write:false,minify:true,legalComments:'inline'})
  const notices=[read('LICENSE'),read('THIRDPARTY.txt')].join('\n\n')
    .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const template=read('src/template.html').replace('<!--DATA_LICENSE-->',()=>notices)
  const scene=gzipSync(input,{level:9})
  let payload='const TX='+JSON.stringify(Object.fromEntries(Object.entries(textures).map(([k,v])=>[k,'data:image/png;base64,'+v.toString('base64')])))+';'
  // Backup renders and satellite images: inlined for the offline page, separate
  // files for the online page so that the browser fetches them only when shown.
  const stills=[1,2,3].map(i=>['data/备用视图/'+i+'.jpg','media/still-'+i+'.jpg','image/jpeg'])
  const archive=years.map(y=>['data/history/'+y+'.webp','media/'+y+'.webp','image/webp'])
  // Models for the street, fetched when somebody first walks or drives:
  // people (src/people), trees (src/plants) and cars (src/cars).
  const models=['people','plants','cars'].flatMap(dir=>readdirSync('data/'+dir).filter(f=>/\.(bin|webp)$/.test(f)).map(f=>[f,'data/'+dir+'/'+f]))
  const kind=f=>f.endsWith('.webp')?'image/webp':'application/octet-stream'
  const street=f=>JSON.stringify(Object.fromEntries(models.map(([name,file])=>[name,f(name,file)])))
  const inline=list=>JSON.stringify(list.map(([file,,type])=>'data:'+type+';base64,'+readFileSync(file).toString('base64')))
  const linked=list=>JSON.stringify(list.map(([,url])=>url))
  const page=(pack,stillList,archiveList,streetList)=>template.replace('/*BUNDLE*/',()=>pack+payload+'const STILLS='+stillList+';const ARCHIVE='+archiveList+';const STREET='+streetList+';'+outputFiles[0].text.replace(/<\/script/ig,'<\\/script'))
  const html=page('const PACK="'+scene.toString('base64')+'";',inline(stills),inline(archive),
    street((name,file)=>'data:'+kind(name)+';base64,'+readFileSync(file).toString('base64')))
  const online=page('const PACK=null,PACK_URL="media/scene.bin";',linked(stills),linked(archive),street(name=>'media/street/'+name))
  writeFileSync('灯都古镇.html',html)
  mkdirSync('dist/media/street',{recursive:true});writeFileSync('dist/index.html',html);writeFileSync('dist/online.html',online)
  for(const [file,url] of stills.concat(archive))writeFileSync('dist/'+url,readFileSync(file))
  for(const [name,file] of models)writeFileSync('dist/media/street/'+name,readFileSync(file))
  writeFileSync('dist/media/scene.bin',scene)
  console.log('HTML',Buffer.byteLength(html),'online',Buffer.byteLength(online))
}
