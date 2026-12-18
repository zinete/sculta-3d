import assert from 'node:assert/strict'
import ot from 'opentype.js'
import {loadSculta} from 'sculta-3d'
import {layout,template,dxf,artwork} from '../src/sign-geometry.js'
import {step} from '../src/sign-view.js'
const font=ot.loadSync('node_modules/@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-700-normal.woff')
const engine=await loadSculta()
for(let i=0;i<6;i++){
 const d=template(i),m=layout(d,font,font)
 assert(!m.conflict&&m.edge>0&&m.face>0)
 const cad=await step(d,m,engine)
 assert(cad.length>1000)
 const svg=artwork(d,m)
 assert(!svg.includes('<text')&&svg.includes(d.w+'mm'))
 const scaled=layout({...d,qty:2},font,font)
 assert.equal(scaled.total,m.total*2)
 console.log(d.type,m.total.toFixed(2),cad.length)
}
const d={...template(0),kerf:.2}
const model=layout(d,font,font)
assert(artwork(d,model,true).includes('1200.2mm'))
assert.equal(dxf(d,model).split('CIRCLE').filter(s=>s.includes('40\r\n4.9\r\n')).length,4)
assert.throws(()=>layout({...d,inset:1},font,font))
