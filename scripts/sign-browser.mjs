import {chromium} from 'playwright-core'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await b.newPage({viewport:{width:1440,height:1000}})
 p.setDefaultTimeout(8500)
 const errors=[]
 p.on('pageerror',e=>{console.log(e.message.slice(0,150));errors.push(e)})
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,140))})
 if(!process.argv.includes('--live'))await p.route('https://www.zinete.com/3d/**',r=>r.fulfill({path:'dist/index.html',contentType:'text/html'}))
 await p.goto('https://www.zinete.com/3d/?sign='+Date.now()+'#signs')
 await p.waitForTimeout(1800)
 const snap=name=>p.screenshot({path:'checks/sign-'+name+'.jpg',quality:88})
 await snap('first')
 console.log(await p.locator('#sinfo').textContent())
 for(let i=0;i<6;i++){
   await p.click('[data-product="'+i+'"]')
   assert.equal(await p.locator('#sinfo').textContent(),'')
   await p.click('[data-view="1"]')
   if(i===0||i===1||i===3)await snap('3d'+i)
   await p.click('[data-view="0"]')
 }
 await p.click('[data-product="0"]')
 const original=await p.locator('.ssummary').innerText()
 await p.fill('[data-k=w]','1500')
 assert.notEqual(await p.locator('.ssummary').innerText(),original)
 await p.click('[data-view="2"]');await snap('cut')
 for(const f of ['svg','cut','dims','parts','dxf','glb','step','sculta','csv']){
   await p.selectOption('#sformat',f)
   const [download]=await Promise.all([p.waitForEvent('download'),p.click('#sdownload')])
   const out=fs.readFileSync(await download.path())
   console.log(f,out.length)
   if(f==='svg')assert(out.toString().includes('1500mm'))
   if(f==='parts')assert.equal(out.slice(0,2).toString(),'PK');if(f==='dims')assert(out.toString().includes('1500 mm'));if(f==='dxf')assert.equal(out.toString().match(/CIRCLE/g).length,4)
 }
 await p.click('[data-view="3"]')
 await p.fill('[data-k=qty]','2')
 await snap('quote')
 await p.click('[data-view="0"]')
 await p.setInputFiles('#logoFile',{name:'mark.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L30 40L60 0Z"/></svg>')})
 await p.waitForSelector('#sremove:visible')
 await p.click('#sfresh')
 for(const width of [768,390]){
  await p.setViewportSize({width,height:920})
  await snap(width)
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 }
 await p.click('a[href="#lab"]:visible')
 await p.waitForSelector('#openImport:visible')
 assert.equal(errors.length,0)
}finally{await b.close()}