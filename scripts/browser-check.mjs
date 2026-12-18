import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('checks',{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
const page=await browser.newPage({viewport:{width:1440,height:900},offline:true})
const errors=[]
page.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.text().slice(0,250))})
page.on('pageerror',e=>{console.log(e);errors.push(e)})
await page.goto(pathToFileURL('dist/index.html').href)
await page.waitForTimeout(1200)
console.log(await page.locator('#status').textContent(),await page.locator('#notice').textContent())
for(const width of [1440,768,390]){
  await page.setViewportSize({width,height:900})
  await page.waitForTimeout(300)
  await page.screenshot({path:'checks/'+width+'.jpg',quality:90,fullPage:true})
}
await page.setViewportSize({width:1440,height:900})
assert.equal(await page.locator('#status').textContent(),'网格封闭')
assert(await page.locator('#scene').isVisible())
page.setDefaultTimeout(4000)
for(const b of await page.locator('#gallery button').all()){
  await b.click()
  await page.locator('#p0').press('ArrowRight')
  await page.waitForTimeout(160)
  console.log(await b.textContent(),await page.locator('.stats').textContent())
  assert.match(await page.locator('#status').textContent(),/封闭/)
}
await page.locator('#gallery button').first().click()
for(const mode of ['wire','svg','solid']){
  await page.locator('[data-mode='+mode+']').click()
  await page.waitForTimeout(250)
  if(mode==='svg') assert(await page.locator('#blueprint').evaluate(e=>e.naturalWidth>0))
  await page.locator('.viewport').screenshot({path:'checks/'+mode+'.jpg'})
}
for(const id of ['plus','minus','home','spin','spin','reset','code'])await page.click('#'+id)
await page.keyboard.press('Escape')
for(const b of await page.locator('[data-format]').all()){
  await page.click('#export')
  const [file]=await Promise.all([page.waitForEvent('download'),b.click()])
  console.log(file.suggestedFilename(),await file.failure())
}
await page.locator('#chapters button').nth(1).click()
await page.click('#try')
assert.equal(await page.locator('#p3').inputValue(),'18')
assert.equal(errors.length,0)
}finally{await browser.close()}
