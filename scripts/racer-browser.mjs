import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await b.newPage({viewport:{width:1440,height:1024}})
 p.on('pageerror',e=>console.log(e.message))
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))})
 await p.goto((process.argv.includes('--online')?'http://127.0.0.1:4178/':pathToFileURL('dist/index.html').href)+'?model=racer')
 await p.waitForTimeout(1100)
 console.log(await p.locator('.stats').textContent())
 await p.screenshot({path:'checks/car-page.jpg',quality:90})
 await p.locator('.viewport').screenshot({path:'demo/racer.png'})
 assert.match(await p.locator('#status').textContent(),/92 个零件/)
 await p.locator('#p2').press('ArrowRight')
 await p.waitForTimeout(300)
 assert.match(await p.locator('#status').textContent(),/96 个零件/)
 await p.click('[data-mode=svg]')
 await p.waitForTimeout(500)
 assert(await p.locator('#blueprint').evaluate(el=>el.naturalWidth>0))
 await p.click('[data-mode=solid]')
 for(const ext of ['glb','step','png','svg','stl','3mf','obj']){
   await p.click('#export')
   const [file]=await Promise.all([p.waitForEvent('download',{timeout:5000}),p.click('[data-format="'+ext+'"]')])
   assert.equal(await file.failure(),null)
 }
 for(const width of [768,390]){
   await p.setViewportSize({width,height:910})
   await p.waitForTimeout(250)
   await p.screenshot({path:'checks/car-'+width+'.jpg'})
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 }
}finally{await b.close()}
