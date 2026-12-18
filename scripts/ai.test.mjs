import {test} from 'node:test'
import assert from 'node:assert/strict'
import {loadSculta} from 'sculta-3d'
import {generate} from '../server/deepseek.mjs'
import {interpret,snapshot,InvalidPlan} from '../src/plan.js'
import {source} from '../src/models.js'
import {legacyCar,resolve} from '../src/edits.js'
import {measure,exportModel} from '../src/geometry.js'
const current={id:'gear',values:[22,16,18,6],color:0}
const input={prompt:'改成28齿，孔再增加两个，换蓝色',current}
const plate={id:'custom',values:[100,100,100],color:1,steps:[
  {op:'base',shape:'box',size:[100,60,8],at:[0,0,0],round:5},
  ...[-40,40].flatMap(x=>[-20,20].map(y=>({op:'cut',shape:'cyl',size:[3,12],at:[x,y,0],round:0})))
]}
const mock=content=>async()=>Response.json({choices:[{message:{content}}]})
test('DeepSeek JSON contract and current state',async()=>{
  const plan={id:'gear',values:[28,16,18,8],color:3}
  const result=await generate(input,'test',async(url,opts)=>{
    const body=JSON.parse(opts.body)
    assert.equal(url,'https://api.deepseek.com/chat/completions')
    assert.equal(body.model,'deepseek-flash')
    assert.deepEqual(JSON.parse(body.messages[1].content),input)
    assert.equal(body.response_format.type,'json_object')
    assert.equal(opts.headers.Authorization,'Bearer test')
    return mock(JSON.stringify(plan))()
  })
  assert.deepEqual(result.plan,plan)
})
test('reject malformed plans, excess operations, invalid dimensions and embedded scripts',async()=>{
  for(const bad of [{...current,values:[100,16,18,6]},{...current,color:-1},{...current,code:'test'}, {...plate,steps:Array(65).fill(plate.steps[0])},{...plate,steps:[{...plate.steps[0],shape:'constructor'}]}, {...plate,steps:[{...plate.steps[0],at:[0,0,'1) | scale(2,2,2']}]},null]){
    assert.throws(()=>interpret(bad),InvalidPlan)
  }
  for(const raw of ['   ','{}','{"error":"缺少尺寸"}','{"id":']){
    await assert.rejects(generate(input,'test',mock(raw)),InvalidPlan)
  }
  await assert.rejects(generate(input,'test',async()=>new Response('x',{status:401})),/密钥无效/)
  await assert.rejects(generate({...input,prompt:'sk-'+'a'.repeat(32)},'test',mock('')),/密钥/)
})
test('repair invalid JSON and disjoint geometry only once, keep API errors separate',async()=>{
  for(const bad of [' ',JSON.stringify({...plate,steps:[plate.steps[0],{...plate.steps[0],op:'add',at:[130,0,0]}]})]){
    let requests=0
    const response=await generate(input,'test',async(url,opts)=>{
      if(requests++)assert.match(JSON.parse(opts.body).messages.at(-1).content,/校验失败/)
      return mock(requests===1?bad:JSON.stringify(plate))()
    })
    assert.equal(response.repairs,1)
    assert.equal(requests,2)
    assert.deepEqual(response.plan,plate)
  }
  let calls=0
  await assert.rejects(generate(input,'test',async()=>{calls++;return mock('{}')()}),/自动修正后/)
  assert.equal(calls,2)
})
test('legacy retrofit preserves body and each wheel is a real multi-part assembly',async()=>{
  const old=legacyCar()
  const plan=resolve(old,{edit:'wheels',rim:5,width:17,spokes:6})
  assert.deepEqual(plan.steps.slice(0,-4),old.steps.filter(s=>s.shape!=='sphere'))
  const parsed=interpret(plan)
  const session=(await loadSculta()).createSession()
  try{
    const parts=session.eval(source(parsed.model,parsed.values,parsed.color),{strict:true}).parts
    assert.equal(measure(parts).components,49)
    assert.equal(Object.keys(parts).filter(k=>k.endsWith('_tire')).length,4)
    const glb=exportModel(session,parsed.model,'glb')
    const doc=JSON.parse(new TextDecoder().decode(glb.slice(20,20+new DataView(glb.buffer,glb.byteOffset).getUint32(12,true))))
    assert(doc.nodes.length>=49&&doc.materials.length>=4)
  }finally{session.free()}
})
test('rotate, recolor and edit one of 20 distinct parts without regenerating neighbors',async()=>{
  const original={...plate,steps:Array.from({length:20},(_,i)=>({op:i?'part':'base',shape:'cyl',size:[4,14],at:[i*10,0,0],rot:[90,0,0]}))}
  const plan=resolve(original,{edit:'patch',replace:[{index:9,step:{...original.steps[9],color:6}}]})
  const parsed=interpret(plan)
  assert.deepEqual(snapshot(parsed.model,parsed.values,parsed.color),plan)
  const s=(await loadSculta()).createSession()
  try{
    const obs=s.eval(source(parsed.model,parsed.values,parsed.color),{strict:true})
    assert.equal(measure(obs.parts).components,20)
    assert.deepEqual(obs.parts.p_6_body9.size.map(Math.round),[8,14,8])
    assert.deepEqual(plan.steps[10],original.steps[10])
  }finally{s.free()}
})
test('four holes, custom scale, round-trip and exports',async()=>{
  const engine=await loadSculta()
  for(const scale of [100,120]){
    const p={...plate,values:[scale,100,100]}
    const {model,values,color}=interpret(p)
    assert.deepEqual(snapshot(model,values,color),p)
    const session=engine.createSession()
    try{
      const part=session.eval(source(model,values,color),{strict:true}).parts.part
      assert.equal(part.genus,4)
      assert.equal(part.watertight,true)
      assert.deepEqual(part.size,[scale,60,8])
      for(const ext of ['glb','3mf','step','stl','svg','png','obj'])assert(session.exportBytes(ext).length>100)
    }finally{session.free()}
  }
})
test('all supported basic shapes compile in Sculta',async()=>{
  const engine=await loadSculta()
  for(const [shape,size] of Object.entries({cyl:[12,10],box:[10,20,30],sphere:[21],cone:[16,0,20],pipe:[20,16,40]})){
    const {model,values,color}=interpret({...plate,steps:[{op:'base',size,shape,round:0,at:[0,0,0]}]})
    const s=engine.createSession()
    try{assert(s.eval(source(model,values,color),{strict:true}).parts.part.watertight)}
    finally{s.free()}
  }
})
