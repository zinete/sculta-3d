import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {loadSculta} from 'sculta-3d'
import {readMesh} from '../src/imports.js'
import {pathToFileURL} from 'node:url'
mkdirSync('checks',{recursive:true})
const live=process.argv.includes('--live')
const engine=await loadSculta()
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await b.newPage({viewport:{width:1440,height:1000}})
 p.setDefaultTimeout(7000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))})
 await p.goto(live?'http://127.0.0.1:4178/':pathToFileURL('dist/index.html').href)
 await p.waitForSelector('#openImport:enabled')
 async function ask(text){
   await p.fill('#prompt',text)
   const response=p.waitForResponse(r=>r.url().endsWith('/api/generate'),{timeout:70000})
   await p.click('#send')
   const r=await response
   const data=await r.json()
   await p.waitForSelector('#ask:not([aria-busy])')
   console.log('result',await p.locator('#result').textContent(),await p.locator('.stats').textContent())
   assert(data.plan)
   const post=r.request().postData()
   assert(post.length<5000&&!post.includes('plate.glb')&&!post.includes('assets'))
   return data.plan
 }
 async function load(file){
   await p.click('#openImport')
   await p.setInputFiles('#filePicker',file)
   await p.click('#loadFile')
   await p.waitForTimeout(500)
   console.log(await p.locator('#importNote').textContent(),await p.locator('.stats').textContent())
   assert(await p.locator('#fileBar').isVisible())
 }
 async function download(btn,ext){
   const [d]=await Promise.all([p.waitForEvent('download'),p.click(btn)])
   assert.equal(await d.failure(),null)
   return readFileSync(await d.path())
 }
 if(live&&!process.argv.includes('--plate-only')){
   await p.selectOption('#method','free')
   const tag=await ask('做一枚蓝色圆形吊牌，直径40毫米，厚4毫米。在上方打一个直径5毫米的通孔，孔心距边缘5毫米。')
   assert.equal(tag.id,'custom')
   await p.screenshot({path:'checks/free.jpg',quality:90})
   await p.click('#export')
   const tagBytes=await download('[data-format=glb]')
   const tagSummary=readMesh(engine,tagBytes,'glb').plan.input
   console.log('tag',tagSummary.size,tagSummary.bores)
   assert(tagSummary.bores.some(h=>h[3]===5))
 }
 await load('demo/plate.glb')
 if(live){
   const data=await ask('保留原有的四个孔，在正中心再打一个直径12毫米的通孔，把板子换成蓝色。')
   assert.equal(data.id,'mesh')
   assert([3,9].includes(data.color))
 }else{
   await p.click('#drill')
   await p.fill('[name=diameter]','12')
   await p.click('#drillForm button')
 }
 await p.screenshot({path:'checks/mesh-'+(live?'online':'offline')+'.jpg',quality:90})
 await p.click('#export')
 const out=await download('[data-format=glb]')
 const summary=readMesh(engine,out,'glb').plan.input
 console.log('plate',summary.size,summary.bores)
 assert.equal(summary.bores.length,5)
 assert(summary.bores.some(([x,y,z,d])=>!x&&!y&&d===12))
 assert.equal(summary.bores.filter(h=>h[3]===6).length,4)
 await p.click('#code')
 const zip=await download('#save')
 assert.equal(zip.subarray(0,2).toString(),'PK')
 await p.keyboard.press('Escape')
 if(live)await p.click('#undo')
 await p.click('#original')
 await p.click('#exitImport')
 assert(await p.locator('#fileBar').isHidden())
 await load('demo/racer.glb')
 assert.match(await p.locator('#status').textContent(),/92 个零件/)
 assert(await p.locator('#drill').isHidden())
 await p.locator('#p3').press('ArrowRight')
 await p.screenshot({path:'checks/mesh-car.jpg',quality:90})
 await load('demo/desk-tray.stl')
 await p.locator('#p0').press('ArrowRight')
 assert.match(await p.locator('#size').textContent(),/129.3/)
 await p.click('#export')
 const obj=await download('[data-format=obj]')
 await load({name:'tray.obj',mimeType:'text/plain',buffer:obj})
 assert.match(await p.locator('#size').textContent(),/129.3/)
 await p.click('#openImport')
 await p.setInputFiles('#filePicker',{name:'broken.stl',mimeType:'model/stl',buffer:Buffer.from('broken')})
 await p.click('#loadFile')
 await p.waitForTimeout(200)
 assert(await p.locator('#importDialog').isVisible())
 await p.keyboard.press('Escape')
 assert.match(await p.locator('#size').textContent(),/129.3/)
 await p.setViewportSize({width:390,height:920})
 await p.waitForTimeout(200)
 await p.screenshot({path:'checks/mesh-mobile-'+(live?'online':'offline')+'.jpg'})
 await p.click('#openImport')
 await p.screenshot({path:'checks/dropzone.jpg'})
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 assert.deepEqual(errors,[])
}finally{await b.close()}
