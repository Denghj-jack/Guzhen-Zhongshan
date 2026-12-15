// Browser smoke test for the built site. Run after `npm run release`:
//   node src/smoke.js [docs] [work/smoke.png]
// Serves the folder locally, opens it in headless Chrome with software WebGL,
// and checks that the scene renders, search works and no errors are logged.
import {createServer} from 'node:http'
import {readFile,mkdir} from 'node:fs/promises'
import {extname,join,normalize,dirname} from 'node:path'
import {chromium} from 'playwright'

const root=process.argv[2]||'docs',shot=process.argv[3]||'work/smoke.png'
const types={'.html':'text/html; charset=utf-8','.jpg':'image/jpeg','.webp':'image/webp','.zip':'application/zip'}
const server=createServer(async(req,res)=>{
  const path=normalize(decodeURIComponent(new URL(req.url,'http://x').pathname)).replace(/^([/\\])+/,'')||'index.html'
  try{
    if(path.startsWith('..'))throw Error('outside root')
    const body=await readFile(join(root,path))
    res.writeHead(200,{'content-type':types[extname(path)]||'application/octet-stream'}).end(body)
  }catch{res.writeHead(404).end()}
})
await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
const url='http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({channel:process.env.SMOKE_BROWSER||'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
const errors=[],missing=[]
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('response',r=>{if(r.status()>=400)missing.push(r.status()+' '+r.url())})
  await page.goto(url,{waitUntil:'load',timeout:120000})
  const webgl=await page.evaluate(()=>!!document.getElementById('stage').getContext('webgl2'))
  if(!webgl)throw Error('WebGL 2 is not available in this browser')
  if(await page.locator('#fallback').isVisible())throw Error('Page fell back to still images')
  // Search for a landmark, pick it and check that the place card opens.
  await page.fill('#query','利和中心')
  const first=page.locator('#resultList button').first()
  await first.waitFor({timeout:10000})
  await first.click()
  await page.waitForFunction(()=>!document.getElementById('place').hidden&&document.getElementById('title').textContent.includes('利和'),null,{timeout:10000})
  // Open an archive year so that a satellite image is requested.
  await page.goto(url+'?year=2000&layer=satellite',{waitUntil:'load',timeout:120000})
  await page.waitForTimeout(4000)
  await mkdir(dirname(shot),{recursive:true})
  await page.screenshot({path:shot})
}finally{
  await browser.close();server.close()
}
if(errors.length||missing.length){
  console.error('Smoke test failed\n'+errors.concat(missing).join('\n'))
  process.exit(1)
}
console.log('Smoke test passed:',url,'screenshot',shot)
