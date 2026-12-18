import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {legacyCar} from '../src/edits.js'
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await b.newPage({viewport:{width:1440,height:1060}})
 const root='http://127.0.0.1:4178/'
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(7000)
 async function ask(prompt){
   await p.fill('#prompt',prompt)
   const response=p.waitForResponse(r=>r.url().endsWith('/api/generate'),{timeout:70000})
   await p.click('#send')
   const data=await (await response).json()
   await p.waitForSelector('#ask:not([aria-busy])')
   console.log(await p.locator('#result').textContent(),data.tokens,data.repairs,await p.locator('.stats').textContent())
   assert(data.plan)
   return data.plan
 }
 await p.goto(root+'?model=legacy')
 await p.waitForSelector('#ask')
 await p.locator('.viewport').screenshot({path:'checks/legacy.png'})
 const upgraded=await ask('四个轮子需要添加轮毂，并且目前看起来不像轮胎')
 await p.locator('.viewport').screenshot({path:'checks/retrofit.png'})
 assert.equal(upgraded.steps.filter(s=>s.shape==='wheel').length,4)
 assert.deepEqual(upgraded.steps.filter(s=>s.shape!=='wheel'),legacyCar().steps.filter(s=>s.shape!=='sphere'))
 const fresh=await ask('我想要做一个四驱车，橙色的，酷一点')
 assert.equal(fresh.id,'racer')
 const tuned=await ask('轮毂换成金色六辐，车身换红色，轮胎再宽一点，其他别动')
 assert.equal(tuned.tune.rim,5)
 assert.equal(tuned.values[2],6)
 assert(tuned.values[1]>fresh.values[1])
 assert.equal(tuned.color,6)
 await p.screenshot({path:'checks/tuned.jpg',quality:92})
 await p.click('#undo')
 assert.equal(await p.locator('#p1').inputValue(),String(fresh.values[1]))
 await p.click('#undo')
 assert.match(await p.locator('#partName').textContent(),/多零件/)
 assert.deepEqual(errors,[])
}finally{await b.close()}
