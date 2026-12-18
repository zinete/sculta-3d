import {models,colors} from './models.js'
import {assembly,wheel} from './assembly.js'
import {assetName} from './imports.js'

// No instruction or expression from the API is interpreted as program text.
export class InvalidPlan extends Error {}
const need = (ok, message='方案格式有误，请换一种描述再试。') => {
  if (!ok) throw new InvalidPlan(message)
}
const number = (n,a,b)=>Number.isFinite(n) && n>=a && n<=b && Math.abs(n*1000-Math.round(n*1000))<1e-6
const object = v=>v && typeof v==='object' && !Array.isArray(v)
const fields = (v,keys)=>need(object(v) && Object.keys(v).length===keys.length && keys.every(k=>Object.hasOwn(v,k)))
const list = (v,n)=>Array.isArray(v) && v.length===n
const scales=['X 方向缩放','Y 方向缩放','Z 方向缩放'].map(k=>[k,50,150,100,'%'])
const shapes = {
  box: [3, ([x,y,z])=>'box('+[x,y,z].join(', ')+')'],
  cyl: [2, ([r,h])=>'cyl('+r+', '+h+', segs=48)'],
  sphere:[1, ([r])=>'sphere('+r+', segs=40)'],
  pipe:[3, ([r,b,h])=>'pipe('+[r,b,h].join(', ')+')'],
  cone:[3, ([a,b,h])=>'cone('+[a,b,h].join(', ')+', segs=48)']
}
function compileStep(step,i){
  need(object(step)&&Object.keys(step).every(k=>['op','shape','size','at','round','rot','color'].includes(k)),'第 '+(i+1)+' 步含未知字段。')
  const {op,shape,size,at,round=0,rot=[0,0,0],color}=step
  need(i===0?op==='base':['part','add','cut'].includes(op),'首个实体用 base，其余操作用 part、add 或 cut。')
  need(color===undefined||(['base','part'].includes(op)&&Number.isInteger(color)&&colors[color]),'独立零件才能单独指定颜色。')
  need(list(rot,3)&&rot.every(v=>number(v,-360,360)),'旋转角度需在 ±360° 内。')
  need(list(at,3)&&at.every(v=>number(v,-300,300)),'中心坐标超出 ±300 mm。')
  if(shape==='wheel'){
    need(['base','part'].includes(op)&&rot.every(x=>x===0)&&round===0&&list(size,3)&&number(size[0],4,100)&&number(size[1],3,80)&&Number.isInteger(size[2])&&size[2]>=3&&size[2]<=10,'车轮需要半径、宽度和 3 至 10 根辐条，默认沿 Y 轴安装。')
    return null
  }
  need(typeof shape==='string' && Object.hasOwn(shapes,shape))
  const [arity,make]=shapes[shape]
  need(list(size,arity)&&size.every((v,j)=>number(v,shape==='cone'&&j===1?0:0.1,300)),'基本体尺寸应在 0.1 到 300 mm 之间，最多三位小数。')
  need(shape!=='pipe'||size[0]>size[1],'管外半径必须大于内半径。')
  need(round===0||(shape==='box'&&number(round,0.1,100)&&round<Math.min(...size.slice(0,2))/2),'圆角半径必须小于长、宽的一半。')
  return make(size)+(round?' | bevel(vertical, '+round+', segs=6)':'')+(rot.some(Boolean)?' | rot('+rot.join(', ')+')':'')+' | move('+at.join(', ')+')'
}

function sceneProgram(steps,geo){
  return (values,finish)=>{
    const scene=assembly(values)
    for(let i=0;i<steps.length;i++){
      const s=steps[i]
      if(s.shape==='wheel'){
        wheel(scene.part,'wheel'+i,s.at,s.size,s.color??1)
        continue
      }
      let shape=geo[i]
      const name='body'+i
      while(i+1<steps.length&&steps[i+1].op!=='part'){
        i++
        shape+='\n  | '+steps[i].op+'('+geo[i]+')'
      }
      scene.part(name,shape,s.color??finish)
    }
    return scene.code()
  }
}

function meshPlan(plan){
  fields(plan,['id','input','values','color','steps'])
  const {input,values,color,steps}=plan
  fields(input,['format','unit','size','center','shades','bores'])
  const {format,unit,size,center,shades,bores}=input
  const finite=v=>Number.isFinite(v)&&Math.abs(v)<=1000000
  need(['stl','obj','glb'].includes(format)&&[1,10,25.4,1000].includes(unit),'模型格式或单位无效。')
  need(list(size,3)&&size.every(v=>finite(v)&&v>0)&&list(center,3)&&center.every(finite),'文件尺寸超出范围。')
  need(Array.isArray(shades)&&shades.length&&shades.length<=160&&shades.every(v=>Number.isInteger(v)&&colors[v]))
  need(Array.isArray(bores)&&bores.length<=16&&bores.every(b=>list(b,5)&&b.every(finite)))
  const multi=shades.length>1
  need(Number.isInteger(color)&&(colors[color]||(multi&&color===colors.length)))
  need(list(values,4)&&values.every((v,i)=>Number.isInteger(v)&&(i===3?number(v,-180,180):number(v,10,400))),'缩放限 10% 至 400%，旋转限 ±180°。')
  need(Array.isArray(steps)&&steps.length<=32&&steps.every(s=>s&&['cut','add'].includes(s.op)),'导入单件最多支持 32 次切割或合并。')
  need(!multi||!steps.length,'多零件 GLB 支持整体缩放、旋转和改色。打孔请单独导入目标零件。')
  const ops=steps.map(s=>s.op+'('+compileStep(s,1)+')')
  function geometry(i,v){
    let g='load("'+assetName(input,i)+'")'
    if(center.some(Boolean))g+=' | move('+center.map(c=>-c).join(',')+')'
    if(unit!==1)g+=' | scale('+[unit,unit,unit].join(',')+')'
    for(const operation of ops)g+='\n  | '+operation
    if(v.slice(0,3).some(n=>n!==100))g+='\n  | scale('+v.slice(0,3).map(n=>n+'/100').join(',')+')'
    if(v[3])g+='\n  | rot(0,0,'+v[3]+')'
    return g
  }
  const model={id:'mesh',title:'导入模型',input,steps,color,
    params:[...['X','Y','Z'].map(k=>[k+' 方向缩放',10,400,100,'%']),['绕 Z 轴旋转',-180,180,0,'°']],
    about:'以外包围盒中心为原点，单位为毫米。'+(multi?'装配体保留分件，材质映射到近似色。':'局部加减在原始尺寸下完成，整体缩放和旋转最后应用。')+' 不含原 CAD 设计历史。',
    code:v=>'part = '+geometry(0,v)}
  if(multi)model.scene=(v,finish)=>{
    const a=assembly()
    shades.forEach((shade,i)=>a.part('piece'+i,geometry(i,v),finish===colors.length?shade:finish))
    return a.code()
  }
  return {model,values:[...values],color}
}

export function interpret(plan){
  need(object(plan))
  if(plan.id==='mesh')return meshPlan(plan)
  const {id,values,color}=plan
  const custom=id==='custom'
  fields(plan,['id','values','color',...(custom?['steps']:[]),...(id==='racer'&&plan.tune!==undefined?['tune']:[])])
  need(Number.isInteger(color)&&color>=0&&color<colors.length,'颜色不在当前色板中。')
  let model=models.find(m=>m.id===id)
  if(id==='racer'&&plan.tune!==undefined){
    const tune=plan.tune
    const bounds={rim:[0,colors.length-1],accent:[0,colors.length-1],lift:[-1,3],wheelbase:[82,92]}
    need(object(tune)&&Object.entries(tune).every(([k,v])=>k==='lights'?typeof v==='boolean':Object.hasOwn(bounds,k)&&Number.isInteger(v)&&number(v,...bounds[k])),'车身高度、轴距或配色不在支持范围内。')
    model={...model,tune}
  }
  if(custom){
    const steps=plan.steps
    need(Array.isArray(steps)&&steps.length>=1&&steps.length<=64,'每次设计支持最多 64 个构造步骤。')
    const geo=steps.map(compileStep)
    const multi=steps.some(s=>s.op==='part'||s.color!==undefined||s.shape==='wheel')
    need(steps.filter(s=>s.shape==='wheel').length<=8,'一个模型最多包含八个车轮组件。')
    need(steps.every((s,i)=>s.shape!=='wheel'||!steps[i+1]||steps[i+1].op==='part'),'车轮之后请用 part 开始下一个零件。')
    const defs=geo.map((g,i)=>'_s'+i+' = '+g).join('\n')
    const ops=steps.slice(1).map(({op},i)=>'  | '+op+'(_s'+(i+1)+')').join('\n')
    model={
      id,title:'组合模型',params:scales,steps,color,
      about:'这个模型由 '+steps.length+' 个基本体按顺序组合。滑块会缩放整个实体，包括孔和圆角。若只想改变某个特征，可以继续描述要求。',
      code: v=>defs+'\npart = _s0\n'+ops+'\n  | scale('+v.map(n=>n+'/100').join(', ')+')'
    }
    if(multi){
      model.scene=sceneProgram(steps,geo)
      model.title='多零件模型'
      model.about='各零件独立计算，可继续指定位置、尺寸和颜色。导出 GLB 可保留零件和材质。组合模型未检查零件间干涉。'
    }
  }
  need(model&&list(values,model.params.length),'模型或参数数量不受支持。')
  model.params.forEach(([name,min,max,,unit='mm'],i)=>{
    need(Number.isInteger(values[i])&&number(values[i],min,max),name+'需为 '+min+' 至 '+max+' '+unit+' 范围内的整数。')
  })
  return {model,values:[...values],color}
}
export function snapshot(model,values,color){
  const plan={id:model.id,values:[...values],color}
  if(model.id==='mesh')return {...plan,input:model.input,steps:model.steps}
  if(model.id==='custom')plan.steps=model.steps
  if(model.tune)plan.tune=model.tune
  return plan
}
