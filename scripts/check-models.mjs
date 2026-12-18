import {loadSculta} from 'sculta-3d'
import {models,defaults,source} from '../src/models.js'
import {measure,exportModel} from '../src/geometry.js'
import assert from 'node:assert/strict'
const engine=await loadSculta()
let count=0, errors=0
for(const m of models){
  const samples=[defaults(m)]
  if(process.argv.includes('--range')){
    for(let i=0;i<4;i++){
      for(let v=m.params[i][1];v<=m.params[i][2];v++){
        const values=defaults(m);values[i]=v;samples.push(values)
      }
    }
    for(let i=0;i<16;i++)samples.push(m.params.map((p,j)=>p[1+((i>>j)&1)]))
  }
  for(const values of samples){
    const session=engine.createSession()
    try {
      count++
      const obs=session.eval(source(m,values),{strict:true})
      const part=measure(obs.parts)
      assert(part.watertight && !part.non_manifold_edges)
      if(m.scene)assert(part.components===72+4*values[2])
      else assert(part.components===1 && part.volume>0)
      if(values===samples[0]){
        console.log(m.id,part.tris,part.size,obs.warnings)
        for(const format of ['glb','step','stl','3mf','svg','obj','png']) assert(exportModel(session,m,format).length>100)
      }
    } catch(e) {
      errors++
      if(errors<=15) console.error(m.id,values,e.message.slice(0,350))
    } finally { session.free() }
  }
}
console.log({count,errors}); process.exitCode=errors?1:0
