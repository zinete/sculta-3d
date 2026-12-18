import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {unzipSync} from 'three/addons/libs/fflate.module.js'
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
const p=await b.newPage()
p.on('pageerror',e=>console.log(e.message.slice(0,180)))
p.setDefaultTimeout(5000)
if(!process.argv.includes('--live'))await p.route('https://www.zinete.com/3d/**',r=>r.fulfill({path:'dist/index.html',contentType:'text/html'}))
await p.goto('https://www.zinete.com/3d/?v='+Date.now()+'#suite',{timeout:60000})
await p.waitForSelector('#qmsg',{state:'attached'})
console.log(await p.innerText('#qmsg'),await p.innerText('#qsum'))
await p.click('#qplans button:nth-child(2)')
await p.click('#qnight')
assert.equal(await p.locator('#qitems button').count(),6)
const [file]=await Promise.all([p.waitForEvent('download'),p.click('#qzip')])
console.log(Object.keys(unzipSync(fs.readFileSync(await file.path()))).length)
await p.setInputFiles('#qfile','src/cafe.png')
await p.waitForSelector('#qref img')
await p.route('https://api.deepseek.com/**',r=>r.fulfill({json:{choices:[{message:{content:JSON.stringify({name:'星空',plans:Array(3).fill(['蓝','#173858','#f8eed3']),lines:[{role:'品牌',text:'星空',x:100,y:100,w:400,h:200}]})}}]}}))
await p.click('#qai');await p.fill('#tempKey','sk-'+'a'.repeat(20));await p.click('#useKey');await p.click('#qai')
await p.waitForSelector('#qsplit')
const [layer]=await Promise.all([p.waitForEvent('download'),p.click('#qsplit')])
assert(fs.readFileSync(await layer.path(),'utf8').includes('<text'))
await p.click('#qitems button');await p.click('[data-view="1"]')
console.log(await p.innerText('#sinfo'))
}finally{await b.close()}