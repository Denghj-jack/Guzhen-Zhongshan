// Browser smoke test for the built site. Run after `npm run release`:
//   node src/smoke.js [docs] [work/smoke.png]
// Serves the folder locally, opens it in headless Chrome with software WebGL,
// and checks that the scene renders, search works and no errors are logged.
// It then opens the documented share links (places, lanes, ponds, houses,
// comparisons, street views) and checks that each one shows its panel, and
// that walk mode starts from ?walk=1, switches view with V and exits on Esc,
// and that driving, rain, dusk and year travel start from their links and keys.
// Set SMOKE_STATE=work/state.json to save what each link displayed, so that
// two builds can be compared before and after a refactor.
import {createServer} from 'node:http'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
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
  // [query, element that must be visible, text it must contain]
  const links=[
    ['?place=时代广场&view=diamond','#place','时代广场'],
    ['?place=富都花园','#place','富都花园'],
    ['?place=海洲片区','#place','海洲'],
    ['?year=2025&focus=万科金域国际','#place','万科金域国际'],
    ['?year=2020&pond=2&layer=satellite','#place','水面变化'],
    ['?house=1584','#place','层'],
    ['?lanes=village','#laneTools',''],
    ['?lane=762','#laneReadout','#762'],
    ['?place=全镇街景&stop=wanteng&light=night','#streetControls',''],
    ['?year=2000','#years','2000'],
  ]
  const state={}
  for(const [query,selector,text] of links){
    await page.goto(url+query,{waitUntil:'load',timeout:120000})
    await page.waitForTimeout(3500)
    const shown=await page.locator(selector).isVisible()
    const content=await page.locator(selector).innerText()
    if(!shown||!content.includes(text))throw Error(query+': expected '+selector+' to show “'+text+'”')
    state[query]=await page.evaluate(()=>({
      title:document.getElementById('title').textContent,
      desc:document.getElementById('desc').textContent,
      date:document.getElementById('date').textContent,
      night:document.body.classList.contains('night'),
      pins:[...document.querySelectorAll('#pinlayer .pin')].filter(el=>!el.hidden).map(el=>el.textContent).sort(),
      dock:[...document.querySelectorAll('#dock button')].filter(el=>!el.hidden).map(el=>el.textContent),
    }))
  }
  // Walk mode: enter from a share link, take a few steps, switch to the
  // third-person view and leave again.
  await page.goto(url+'?place=星光联盟&walk=1',{waitUntil:'load',timeout:120000})
  const walking=()=>page.evaluate(()=>document.body.classList.contains('onWalk'))
  await page.waitForFunction(()=>document.body.classList.contains('onWalk'),null,{timeout:30000}).catch(()=>{})
  if(!await walking()||!await page.locator('#walkExit').isVisible())throw Error('?walk=1 did not start walking')
  if(!(await page.locator('#walkPlace').innerText()).trim())throw Error('Walk mode shows no place name')
  // The online page fetches the people, trees and cars now.
  await page.keyboard.down('w');await page.waitForTimeout(1500);await page.keyboard.up('w')
  if(await page.evaluate(()=>Boolean(performance.getEntriesByType('resource').some(e=>e.name.includes('/media/scene.bin'))))){
    const fetched=await page.evaluate(()=>performance.getEntriesByType('resource').map(e=>e.name))
    for(const name of ['people.bin','plants.bin','cars.bin'])if(!fetched.some(url=>url.endsWith('/media/street/'+name)))throw Error('Street models not loaded: '+name)
  }
  // Wait until the streets are ready, then keep a picture of them.
  await page.waitForFunction(()=>!document.getElementById('walkPlace').textContent.includes('加载'),null,{timeout:90000})
  await page.waitForTimeout(3000)
  await page.screenshot({path:shot.replace(/\.png$/,'-street.png')})
  const before=await page.locator('#walkView').innerText()
  await page.keyboard.press('v')
  if(await page.locator('#walkView').innerText()===before)throw Error('V did not switch the walking view')
  await page.keyboard.press('Escape');await page.waitForTimeout(500)
  if(await walking())throw Error('Esc did not leave walk mode')
  // Driving at dusk in the rain: accelerate, brake, travel through a year,
  // get out and leave.
  await page.goto(url+'?place=星光联盟&drive=1&weather=rain&light=dusk',{waitUntil:'load',timeout:120000})
  const driving=()=>page.evaluate(()=>document.body.classList.contains('driving'))
  await page.waitForFunction(()=>document.body.classList.contains('driving'),null,{timeout:120000}).catch(()=>{})
  if(!await driving())throw Error('?drive=1 did not start driving')
  if(!(await page.locator('#walkWeather').innerText()).includes('雨'))throw Error('?weather=rain was not applied')
  if(await page.locator('#dusk').getAttribute('aria-pressed')!=='true')throw Error('?light=dusk was not applied')
  await page.keyboard.down('w');await page.waitForTimeout(2500);await page.keyboard.up('w')
  if(!/^[1-9]\d* km\/h$/.test(await page.locator('#walkSpeed').innerText()))throw Error('The car did not move')
  await page.keyboard.down(' ');await page.waitForTimeout(2500);await page.keyboard.up(' ')
  await page.keyboard.press('y')
  if(!(await page.locator('#walkYear').innerText()).includes('穿越'))throw Error('Y did not start year travel')
  await page.keyboard.press('y')
  await page.keyboard.press('f');await page.waitForTimeout(500)
  if(await driving())throw Error('F did not get out of the car')
  await page.keyboard.press('Escape');await page.waitForTimeout(500)
  if(await walking())throw Error('Esc did not leave street level')
  await page.goto(url,{waitUntil:'load',timeout:120000})
  for(const word of ['海洲','万科','中兴大道']){
    await page.fill('#query',word)
    state['search '+word]=await page.locator('#resultList button span').allTextContents()
    if(!state['search '+word].length)throw Error('No search results for '+word)
  }
  if(process.env.SMOKE_STATE)await writeFile(process.env.SMOKE_STATE,JSON.stringify(state,null,1))
}finally{
  await browser.close();server.close()
}
if(errors.length||missing.length){
  console.error('Smoke test failed\n'+errors.concat(missing).join('\n'))
  process.exit(1)
}
console.log('Smoke test passed:',url,'screenshot',shot)
