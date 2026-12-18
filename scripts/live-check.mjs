import {readKey,generate} from '../server/deepseek.mjs'
import {interpret} from '../src/plan.js'
import {source} from '../src/models.js'
import {loadSculta} from 'sculta-3d'
const key=readKey()
if(!key)throw Error('No local key')
const engine=await loadSculta()
let current={id:'gear',values:[22,16,18,6],color:0}
for(const prompt of ['把齿数改成28，减重孔增加两个，换成蓝色，其他不变','做一个银色圆角安装板，长100宽60厚8毫米，外角半径5，四个角各打一个直径6毫米的通孔，孔中心距两侧边各10毫米']){
  const s=engine.createSession()
  try{
    const {plan,tokens}=await generate({current,prompt},key)
    const {model,values,color}=interpret(plan)
    const part=s.eval(source(model,values,color),{strict:true}).parts.part
    console.log({id:model.id,values,color,tokens,triangles:part.tris,size:part.size,genus:part.genus,closed:part.watertight})
    current=plan
  }catch(e){
    console.log(e.cause?.code||e.name,e.message.replaceAll(key,'[hidden]').slice(0,180))
    process.exitCode=1;break
  }finally{s.free()}
}
