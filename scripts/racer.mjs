import {writeFileSync} from 'node:fs'
import {loadSculta} from 'sculta-3d'
import {models,source} from '../src/models.js'
import {measure,exportModel} from '../src/geometry.js'
const s=(await loadSculta()).createSession()
const m=models.find(m=>m.id==='racer')
try{
  const code=source(m)
  const obs=s.eval(code,{strict:true})
  console.log(measure(obs.parts))
  writeFileSync('demo/racer.sculta',code)
  for(const ext of ['glb','step','svg'])writeFileSync('demo/racer.'+ext,exportModel(s,m,ext))
}finally{s.free()}
