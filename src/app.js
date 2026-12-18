import {setupEditor} from './editor.js'
import './style.css'
import './layers.css'
import './assistant.css'
import {Sparkles} from 'lucide'
import {interpret,snapshot} from './plan.js'
import {connectAssistant} from './assistant.js'
import {measure,previewMesh,exportModel} from './geometry.js'
import {legacyCar} from './edits.js'
import {connectImport,saveBundle} from './import-ui.js'
import {evaluateMesh} from './imports.js'
import {createIcons, Upload, BookOpen, ArrowUpRight, CodeXml, Download, ChevronDown, Box, Boxes, DraftingCompass, Maximize, Minimize, Minus, Plus, Scan, Rotate3d, Mouse, SlidersHorizontal, RotateCcw, ArrowUp, X, ChevronRight, Check, CircleCheck, Triangle, Timer, Ruler} from 'lucide'
import {loadSculta} from 'sculta-3d/edge'
import {models,defaults,source,colors} from './models'
import {createViewer} from './viewer'
const $=s=>document.querySelector(s)
const all=s=>[...document.querySelectorAll(s)]
const icon=n=>'<i data-lucide="'+n+'"></i>'
const icons={BookOpen, ArrowUpRight, CodeXml, Download, ChevronDown, Box, Boxes, DraftingCompass, Maximize, Minimize, Minus, Plus, Scan, Rotate3d, Mouse, SlidersHorizontal, RotateCcw, ArrowUp, X, ChevronRight, Check, CircleCheck, Triangle, Timer, Ruler}
const refreshIcons=()=>createIcons({icons:{...icons,Sparkles,Upload},attrs:{'stroke-width':1.8,'aria-hidden':true}})
let imported,returnTo,lastGood
let engine,viewer,session,model=models[0],values=defaults(model),color=model.color,mode='solid',timer,spinning=false,objectURL
const formats={glb:'网页展示 · 保留材质',step:'CAD 交换 · 实体几何',stl:'3D 打印 · 按毫米导入','3mf':'3D 打印 · 含单位',obj:'通用网格 · 后续编辑',svg:'工程图 · 矢量三视图',png:'预览图 · 四视图'}
const chapters=[
  ['参数化建模','让尺寸成为可修改的变量','齿数从 22 改成 28 时，脚本会重新计算模数。分度圆直径仍是 88 mm，单个齿变小，整圈的齿变密。一套脚本就能生成一系列规格。','teeth = 28\npart = gear(teeth, m=88/teeth, h=16, bore=18)',0,[28,16,18,6]],
  ['布尔运算','从实心盒体里挖出空间','cut 用一个实体切去另一个实体的一部分。收纳盒先切出圆角浅槽，再用三个圆柱打出笔孔。改变圆柱直径，就能为不同粗细的笔留出空间。','_blank = box(128, 72, 34, z0=0)\npart = _blank | cut(cyl(9, 32),\n  at=[(49,y,20) for y in [-21,0,21]])',2,[128,34,14,18]],
  ['阵列与定位','一片鳍片排成一整组','把相邻间距写成底座长度和鳍片数的函数。增加数量时，两端位置不动，中间的鳍片自动等距排列。用同样的方法沿圆周定位，就能给法兰开一圈孔。','n = 16\nstep = (96-8)/(n-1)\npositions = [(-44+i*step,0,0) for i in range(n)]',4,[96,68,30,16]],
  ['曲面与变形','把截面变成空心器皿','revolve 将截面绕轴旋转，形成有内壁的瓶身。deform 让不同高度的截面转过不同角度。足够的细分能减少扭转后内外壁相交的风险。','part = pipe(40,36,120,segs=9)\n  | deform("twist",axis=z,angle=135,subdivs=24)',3,[120,40,135,9]],
  ['检查与导出','同一份几何数据有多种用途','引擎在严格模式下检查网格是否封闭、边是否连接正确。通过后，可查看带尺寸的三视图，或把模型导出成 STEP 做 CAD 复核，也可以导出 GLB 在网页中展示。','sculta eval --strict --out flange.step,flange.glb --draw flange.svg flange.sculta',1,null,'svg'],
  ['AI 与脚本协作','从一句需求到可重复的操作','例如，给 AI 的要求是“把收纳盒加长到 150 毫米，四角保持圆润”。AI 可以通过 MCP 调用引擎，把新长度写进脚本，用 vertical 选中竖边。即使尺寸变化，也不用重新查找边的编号。AI 还能读取检查结果，再修正脚本。','w = 150\npart = box(w, 72, 34, z0=0)\n  | bevel(vertical, 16, segs=8)',2,[150,34,14,15]]
]
const cases=[
  ['机械零件设计','调整轴孔、齿数与厚度，用 CAD 复核装配尺寸。','STEP',0],
  ['3D 打印定制','根据桌面空间和笔的粗细修改收纳盒，送到切片软件。','3MF / STL',2],
  ['产品外观展示','比较不同扭转角度的花瓶，为网页生成可旋转的模型。','GLB',3],
  ['批量生成零件','让脚本遍历鳍片数量和间距，比较同一底座下的不同布局。','CLI / MCP',4],
  ['技术文档配图','把法兰的正视、俯视和侧视图放进说明书，随尺寸更新。','SVG / PNG',1]
]
function chapter(index){
  const [,title,text,sample]=chapters[index]
  $('#explain h3').textContent=title
  $('#explain p').textContent=text
  $('#explain code').textContent=sample
  all('#chapters button').forEach((b,i)=>b.setAttribute('aria-pressed',i===index))
  $('#try').onclick=()=>{
    const [,,,,i,config,view]=chapters[index]
    select(i,config,view)
    $('#lab').scrollIntoView()
  }
}
$('#chapters').innerHTML=chapters.map(([name])=>'<button>'+name+icon('chevron-right')+'</button>').join('')
all('#chapters button').forEach((b,i)=>b.onclick=()=>chapter(i))
chapter(0)
$('#cases').innerHTML=cases.map(([name,desc,out,i])=>`<button><b>${name}</b><span>${desc}</span><span>${out}</span><strong>${models[i].title}${icon('arrow-up-right')}</strong></button>`).join('')
all('#cases button').forEach((b,i)=>b.onclick=()=>{select(cases[i][3],null,i===4?'svg':'solid');$('#lab').scrollIntoView()})
async function route(){
  const pack=location.hash==='#suite';document.body.classList.toggle('packMode',pack)
  const studio=location.hash==='#studio'
  document.body.classList.toggle('studioMode',studio)
  $('#vectorLab').hidden=!studio
  if(studio){
    scrollTo({top:0,behavior:'instant'})
    const {startStudio}=await import('./layers.js')
    await startStudio()
    return
  }
  const on=pack||location.hash==='#signs'
  document.body.classList.toggle('signMode',on)
  $('#signs').hidden=!on
  if(on){
    scrollTo({top:0,behavior:'instant'})
    const {startSigns}=await import('./signs.js')
    await startSigns(engine)
  }else if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView()
  nav()
}
addEventListener('hashchange',route)
function nav(){
  if(location.hash==='#signs'){
    all('nav a').forEach(a=>a.classList.toggle('current',a.hash==='#signs'))
    return
  }
  let current=all('main section').filter(e=>e.getBoundingClientRect().top<innerHeight*.34).at(-1)?.id||'lab'
  if(innerHeight+scrollY>=document.documentElement.scrollHeight-2) current='uses'
  all('nav a').forEach(a=>a.classList.toggle('current',a.hash==='#'+current))
}
addEventListener('scroll',nav,{passive:true})
function notice(text=''){
  $('#notice').textContent=text
  $('#notice').hidden=!text
}
function updateView(){
  all('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode))
  const image=mode==='svg'||!viewer
  $('#viewport').classList.toggle('diagram',image)
  $('#blueprint').hidden=!image
  if(!session)return
  if(image){
    URL.revokeObjectURL(objectURL)
    const svg=mode==='svg'
    const bytes=exportModel(session,model,svg?'svg':'png',920,'iso')
    objectURL=URL.createObjectURL(new Blob([bytes],{type:svg?'image/svg+xml':'image/png'}))
    $('#blueprint').src=objectURL
    $('#blueprint').alt=model.title+(svg?'三视图':'静态预览')
  }else viewer.wire(mode==='wire')
  viewer?.spin(!image&&spinning)
}
function build(reset=false,trial=false){
  clearTimeout(timer)
  if(!engine)return
  const next=engine.createSession()
  try{
    const t=performance.now()
    const code=source(model,values,color)
    const result=model.input?evaluateMesh(next,model.input,imported.assets,code):next.eval(code,{strict:true})
    const ms=performance.now()-t
    const part=measure(result.parts,!!model.input&&!model.steps.length)
    if(trial&&model.input&&lastGood?.assets===imported.assets&&model.steps.length>lastGood.steps&&
       values.join()===lastGood.transform&&Math.abs(part.volume-lastGood.volume)<1e-7){
      throw Error('操作未改变实体，请检查孔位是否落在材料上。')
    }
    viewer?.show(model,previewMesh(next,result.parts),colors[color]?.[1]??'#ffffff',reset)
    session?.free()
    session=next
    updateView()
    notice(viewer?'':'当前浏览器不支持 WebGL，已切换为静态预览')
    $('#status').innerHTML=icon('circle-check')+(part.assembly?part.components+' 个零件均封闭':'网格封闭')
    $('#size').innerHTML=icon('ruler')+part.size.map(v=>+v.toFixed(1)).join(' × ')+' mm'
    $('#faces').innerHTML=icon('triangle')+part.tris.toLocaleString('en-US')+' 个三角面'
    $('#time').innerHTML=icon('timer')+'建模 '+ms.toFixed(1)+' ms'
    $('#export').disabled=false
    lastGood=model.input?{assets:imported.assets,steps:model.steps.length,volume:part.volume,transform:values.join()}:null
    refreshIcons()
    return part
  }catch(e){
    if(next!==session)next.free()
    if(trial)throw e
    console.error(e)
    notice('无法生成当前模型，请重置参数后重试。')
    $('#status').textContent='生成失败'
    for(const el of all('#size,#faces,#time'))el.textContent=''
    $('#export').disabled=true
  }
  refreshIcons()
}
function updateColor(){
  $('#colorText').textContent=colors[color]?.[0]??'原件配色'
  all('#colors button').forEach((b,i)=>b.setAttribute('aria-pressed',i===color))
}
function select(index,config,view='solid',chosen=models[index],finish=chosen.color,trial=false){
  const leavingFile=model.input&&!chosen.input
  model=chosen
  values=config?[...config]:defaults(model)
  color=finish
  $('#partName').textContent=model.title+'参数'
  $('#modelNote').textContent=model.about
  $('#fileBar').hidden=!model.input
  $('#method').disabled=!!model.input
  $('#save').lastChild.textContent=model.input?'保存源码包':'保存 .sculta'
  if(model.input){
    $('#method').value='mesh'
    $('#drill').hidden=!!model.scene
    const info=model.input
    $('#fileInfo').textContent=imported.name+' · 原始尺寸 '+info.size.map(x=>+x.toFixed(2)).join(' × ')+' mm · '+(model.scene?info.shades.length+' 个零件，支持整体编辑':'单件 · '+model.steps.length+' 次局部操作')
  }else if(leavingFile){
    imported=null
    $('#method').value='auto'
    document.dispatchEvent(new Event('designchange'))
  }
  mode=view
  all('#gallery button').forEach((b,i)=>{
    b.setAttribute('aria-pressed',i===index)
    if(i===index && $('#gallery').scrollWidth>$('#gallery').clientWidth)
      $('#gallery').scrollLeft=b.offsetLeft-$('#gallery').offsetLeft-8
  })
  $('#inputs').innerHTML=model.params.map(([name,min,max,,unit='mm'],i)=>`
    <div class="field"><div class="row"><label for="p${i}">${name}</label>
    <output for="p${i}"><b>${values[i]}</b> ${unit}</output></div>
    <input aria-label="${name}" type="range" min="${min}" max="${max}" value="${values[i]}" id="p${i}"></div>`).join('')
  all('#inputs input').forEach((el,i)=>{
    const fill=()=>{
      const f=(el.value-el.min)/(el.max-el.min)
      el.parentElement.style.setProperty('--fill','calc('+f*100+'% + '+(5-15*f)+'px)')
    }
    fill()
    el.oninput=()=>{
      values[i]=el.valueAsNumber
      el.previousElementSibling.querySelector('b').textContent=el.value
      fill();clearTimeout(timer);$('#export').disabled=true
      timer=setTimeout(()=>build(),60)
    }
    el.onchange=()=>build()
  })
  updateColor()
  return build(true,trial)
}
$('#colors').innerHTML=colors.map(([name,c])=>`<button title="${name}" aria-label="${name}" style="--finish:${c}"></button>`).join('')
all('#colors button').forEach((b,i)=>b.onclick=()=>{color=i;updateColor();build()})
$('#gallery').innerHTML=models.map((m,i)=>`<button aria-pressed="${i===0}"><img alt=""><span><b>${m.title}</b><small>${m.feature}</small></span></button>`).join('')
all('#gallery button').forEach((b,i)=>b.onclick=()=>{
  select(i)
  if($('#viewport').getBoundingClientRect().top<0) $('#viewport').scrollIntoView({block:'center'})
})
$('#reset').onclick=()=>select(models.findIndex(m=>m.id===model.id),null,mode,model)
all('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;updateView()})
$('#spin').onclick=()=>{spinning=!spinning;viewer?.spin(spinning);$('#spin').setAttribute('aria-pressed',spinning)}
$('#plus').onclick=()=>viewer?.zoom(1.2)
$('#minus').onclick=()=>viewer?.zoom(1/1.2)
$('#home').onclick=()=>viewer?.home()
function expand(){
  const on=$('#viewport').classList.toggle('expanded')
  document.body.style.overflow=on?'hidden':''
  $('.expand').title=on?'退出全屏':'全屏查看'
  $('.expand').setAttribute('aria-label',$('.expand').title)
  $('.expand').innerHTML=icon(on?'minimize':'maximize')
  refreshIcons()
}
$('.expand').onclick=expand
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('.expanded'))expand()})
function download(bytes,ext){
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}))
  const a=document.createElement('a')
  a.href=url;a.download=model.id+'.'+ext;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),5000)
}
$('#formatsList').innerHTML=Object.entries(formats).map(([format,label])=>`<button data-format="${format}"><b>${format.toUpperCase()}</b><span>${label}</span>${icon('download')}</button>`).join('')
$('#export').onclick=()=>$('#formats').showModal()
all('[data-format]').forEach(b=>b.onclick=()=>{
  try{
    const ext=b.dataset.format
    download(exportModel(session,model,ext),ext)
    $('#formats').close()
  }catch(e){$('#formats p').textContent='导出失败，请重试或选择其他格式。'}
})
setupEditor(()=>({code:source(model,values,color),assets:model.input?imported.assets:null,input:model.input,spec:engine?.spec()||''}),formats,saveBundle)
all('dialog').forEach(d=>{
  d.querySelector('.close').onclick=()=>d.close()
  d.onclick=e=>{if(e.target===d&&!(d.matches(':hover')))d.close()}
})
refreshIcons()
const opening=new URLSearchParams(location.search).get('model')
if(opening==='legacy'){
  const previous=interpret(legacyCar())
  select(-1,previous.values,'solid',previous.model,previous.color)
}else select(Math.max(0,models.findIndex(m=>m.id===opening)))
async function init(){
  engine=await loadSculta()
  try{viewer=createViewer($('#scene'),$('#axes'))}
  catch(e){console.warn(e);$('[data-mode=wire]').disabled=true}
  for(const [i,m] of models.entries()){
    const s=engine.createSession()
    try{
      const obs=s.eval(source(m),{strict:true})
      const img=all('#gallery img')[i]
      img.src=viewer?viewer.thumbnail(previewMesh(s,obs.parts),colors[m.color][1],m.id):
        URL.createObjectURL(new Blob([exportModel(s,m,'png',180,'iso')],{type:'image/png'}))
    }finally{s.free()}
  }
  build(true)
  const current=()=>snapshot(model,values,color)
  const savedState=()=>[models.findIndex(m=>m.id===model.id),[...values],mode,model,color]
  function apply(plan,asset=imported){
    const next=interpret(plan),prev=savedState(),old=imported
    if(next.model.input)imported=asset
    try{
      return select(models.findIndex(m=>m.id===next.model.id),next.values,'solid',next.model,next.color,true)
    }catch(err){
      imported=old
      select(...prev)
      if(err.message.startsWith('操作未改变'))throw err
      throw Error('有零件未通过几何检查，已恢复原模型。请检查尺寸、孔位，或把不相连的结构分件建模。')
    }
  }
  connectImport({
    engine,current,apply,
    activate(data=imported){
      const original=model.input?returnTo:savedState()
      apply(data.plan,data)
      returnTo=original
      document.dispatchEvent(new Event('designchange'))
    },
    exit(){if(returnTo)select(...returnTo)}
  })
  connectAssistant({current,apply})
  await route()
}
init().catch(e=>{console.error(e);notice('引擎加载失败，请使用新版 Chrome 或 Edge 重新打开。');$('#status').textContent='引擎不可用'})

