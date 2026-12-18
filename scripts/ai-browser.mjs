import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
mkdirSync('checks',{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
const real=process.argv.includes('--live')
try{
  const page=await browser.newPage({viewport:{width:1440,height:960}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(6000)
  const url='http://127.0.0.1:4178/'
  for(const path of ['.local/deepseek.dpapi','src/app.js','server/index.mjs']){
    assert.equal((await page.request.get(url+path)).status(),404)
  }
  assert.equal((await page.request.post(url+'api/generate',{headers:{Origin:'https://example.org'},data:{}})).status(),403)
  await page.goto(url)
  await page.waitForSelector('#ask')
  await page.screenshot({path:'checks/ai.jpg',quality:90})
  if(!real)await page.route('**/api/generate',route=>route.fulfill({json:{plan:{id:'custom',color:1,values:[100,100,100],steps:[{op:'base',shape:'box',size:[100,60,8],at:[0,0,0],round:5},...[-40,40].flatMap(x=>[-20,20].map(y=>({op:'cut',shape:'cyl',size:[3,12],at:[x,y,0],round:0})))]}}}))
  await page.getByText('新建四孔板',{exact:true}).click()
  await page.click('#send')
  await page.waitForSelector('#ask:not([aria-busy])',{timeout:55000})
  console.log(await page.locator('#result').textContent(),await page.locator('.stats').textContent())
  assert.match(await page.locator('#result').textContent(),/已生成组合模型/)
  await page.waitForTimeout(250)
  await page.screenshot({path:'checks/plate.jpg',quality:90})
  await page.click('#learn')
  assert.match(await page.locator('#traceCode').textContent(),/cut/)
  await page.screenshot({path:'checks/process.jpg',quality:90})
  await page.keyboard.press('Escape')
  await page.locator('#p0').press('ArrowRight')
  assert.match(await page.locator('#size').textContent(),/101 × 60 × 8/)
  await page.click('#undo')
  assert.match(await page.locator('#partName').textContent(),/齿轮/)
  await page.route('**/api/generate',route=>route.fulfill({json:{plan:{id:'custom',color:0,values:[100,100,100],steps:[0,50].map((x,i)=>({shape:'box',op:i?'add':'base',at:[x,0,0],size:[10,10,10],round:0}))}}}))
  await page.fill('#prompt','测试不连通的实体')
  await page.click('#send')
  await page.waitForSelector('#ask:not([aria-busy])')
  assert.match(await page.locator('#result').textContent(),/恢复原模型/)
  assert.match(await page.locator('#partName').textContent(),/齿轮/)
  await page.reload()
  await page.waitForSelector('#ask')
  for(const width of [768,390]){
    await page.setViewportSize({width,height:920})
    await page.waitForTimeout(250)
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.screenshot({path:'checks/ai-'+width+'.jpg',quality:90})
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
