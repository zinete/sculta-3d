import {interpret,InvalidPlan} from './plan.js'

// Keep untouched geometry byte-for-byte. Migrate the old demonstration's ball wheels
// without forcing the language model to retype a long list of body parts.
function retrofit(current,spec){
  const parts=current.steps
  const tires=parts.filter(s=>s.shape==='wheel')
  const old=tires.length?tires:parts.filter(s=>s.shape==='sphere'&&s.op==='add')
  if(old.length!==4||old.includes(parts[0]))throw new InvalidPlan('没有识别到四个车轮，请指定要改的部件。')
  const body=parts.filter(s=>!old.includes(s))
  const minTrack=parts[0].shape==='box'?parts[0].size[1]/2:0
  const newWheels=old.map(s=>{
    const [x,y,z]=s.at
    const radius=spec.radius??s.size[0], width=spec.width??s.size[1]??15
    if(!Number.isFinite(width)||!Number.isFinite(radius))throw new InvalidPlan('轮胎尺寸无效。')
    const centre=Math.max(Math.abs(y),minTrack+width/2)
    return {op:'part',shape:'wheel',size:[radius,width,spec.spokes??s.size[2]??5],
      at:[x,Math.sign(y)*centre,+(z-s.size[0]+radius).toFixed(3)],color:spec.rim??s.color??1}
  })
  return {...current,steps:[...body,...newWheels]}
}
export function resolve(current,change){
  if(!change||typeof change!=='object')throw new InvalidPlan('缺少建模方案。')
  let plan=change
  if(current.id==='mesh'){
    if(change.edit!=='mesh'||Object.keys(change).some(k=>!['edit','values','color','append','steps'].includes(k)))throw new InvalidPlan('请基于导入网格修改，保留原始文件。')
    if(!Array.isArray(change.append??[])||!Array.isArray(change.steps??[]))throw new InvalidPlan('网格修改操作不完整。')
    plan={...current,values:change.values??current.values,color:change.color??current.color,steps:[...(change.steps??current.steps),...(change.append??[])]}
  }else if(change.id==='mesh'){
    throw new InvalidPlan('请先在浏览器导入模型。')
  }else if(change.edit==='wheels'&&current.id==='custom'){
    plan=retrofit(current,change)
  }else if(change.edit==='patch'&&current.id==='custom'){
    plan=structuredClone(current)
    if(change.color!==undefined)plan.color=change.color
    if(!Array.isArray(change.replace??[])||!Array.isArray(change.append??[]))throw new InvalidPlan('修改列表格式有误。')
    for(const item of change.replace??[]){
      if(!item||!Number.isInteger(item.index)||!plan.steps[item.index]||!item.step)throw new InvalidPlan('找不到对应步骤。')
      plan.steps[item.index]=item.step
    }
    plan.steps.push(...(change.append??[]))
  }else if(current.id==='racer'&&change.id==='racer'&&current.tune){
    plan={...change,tune:{...current.tune,...change.tune}}
  }
  interpret(plan)
  return plan
}

export function legacyCar(){
  const box=(size,at,round)=>({op:'add',shape:'box',size,at,round})
  const steps=[{...box([132,50,10],[0,0,14],5),op:'base'},
    box([110,44,14],[0,0,24],6),box([42,32,14],[5,0,35],10)]
  for(const x of [-43,43])for(const y of [28,-28])
    steps.push({op:'add',shape:'sphere',size:[16],at:[x,y,16],round:0})
  for(const side of [-1,1])steps.push(box([14,68,6],[68*side,0,12],3))
  for(const side of [-1,1])steps.push(box([6,5,20],[49,14*side,36],1))
  steps.push(box([18,76,5],[49,0,46],2))
  return {id:'custom',color:0,values:[100,100,100],steps}
}
