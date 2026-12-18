// Offline reconstruction of the four-hole design shown in ai-process.jpg.
import {writeFileSync} from 'node:fs'
import {loadSculta} from 'sculta-3d'
import {interpret} from '../src/plan.js'
import {source} from '../src/models.js'
const plan={id:'custom',color:1,values:[100,100,100],steps:[
  {op:'base',shape:'box',size:[100,60,8],at:[0,0,0],round:5},
  ...[[40,20],[-40,20],[40,-20],[-40,-20]].map(([x,y])=>({op:'cut',shape:'cyl',size:[3,10],at:[x,y,0],round:0}))
]}
const {model,values,color}=interpret(plan)
const code=source(model,values,color)
const s=(await loadSculta()).createSession()
try{
  const part=s.eval(code,{strict:true}).parts.part
  console.log(part)
  const features=s.features('part')
  console.log(features.text?.split('\n').filter(line=>line.includes('bore')))
  writeFileSync(new URL('plate.sculta',import.meta.url),code)
  for(const format of ['glb','step','svg'])writeFileSync(new URL('plate.'+format,import.meta.url),s.exportBytes(format))
}finally{s.free()}
