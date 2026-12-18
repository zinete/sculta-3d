import {interpret} from './plan.js'
import {source,colors} from './models.js'
const $ = s=>document.querySelector(s)
const examples=[
  '做一个蓝色的 28 齿齿轮，厚 16 毫米，轴孔直径 18 毫米，8 个减重孔',
  '做一个银色圆角安装板，长100宽60厚8毫米，外角半径5，四个角各打一个直径6毫米的通孔，孔中心距两侧边各10毫米',
  '做个松绿色花瓶，高14厘米，半径36毫米，扭转120度，10条棱',
  '做一辆低趴迷你四驱车，橙色车身、黑色宽胎和银色五辐轮毂，带前灯和大尾翼'
]
function describe(plan){
  const {model,values,color}=interpret(plan)
  if(plan.id==='mesh')return (colors[color]?.[0]??'原件配色')+' · '+plan.steps.length+' 次局部操作 · XYZ '+values.slice(0,3).join('% / ')+'%'
  if(plan.id==='custom')return colors[color][0]+' · '+plan.steps.length+' 个步骤 · '+(plan.steps.some(s=>s.shape==='wheel')?plan.steps.filter(s=>s.shape==='wheel').length+' 组车轮':plan.steps.filter(s=>s.op==='cut').length+' 次切割')
  return colors[color][0]+' · '+model.params.map(([name,,,,unit='mm'],i)=>name+' '+values[i]+unit).join('，')
}
function showProcess(trace){
  const demo={prompt:examples[0],plan:{id:'gear',values:[28,16,18,8],color:3}}
  const {prompt,plan,part,tokens,elapsed}=trace||demo
  const parsed=interpret(plan)
  $('#traceCaption').textContent=trace?'上次成功生成的快照 · deepseek-flash · 请求 '+elapsed+' 秒'+(tokens?' · '+tokens+' tokens':''):'教学示例 · 展示预先准备的方案，未调用 API。实际生成后可在这里查看对应快照。'
  if(trace?.repairs)$('#traceCaption').textContent+=' · 自动修正 1 次'
  $('#traceInput').textContent=prompt
  $('#tracePlan').textContent=JSON.stringify(plan,null,2)+'\n\n'+describe(plan)
  $('#traceCode').textContent=source(parsed.model,parsed.values,parsed.color)
  $('#traceCheck').textContent=part?'生成时测得外形尺寸 '+part.size.map(v=>+v.toFixed(2)).join(' × ')+' mm，'+part.tris.toLocaleString()+' 个三角面，'+part.components+' 个连通体，'+part.non_manifold_edges+' 条非流形边。Sculta 严格检查通过。':'浏览器用 WebAssembly 运行脚本，检查网格是否封闭、是否只有一个连通实体，再交给 Three.js 绘制。'
  if(part?.assembly)$('#traceCheck').textContent+=' 分件模型按零件检查，不包含装配干涉检查。'
  if(plan.id==='mesh')$('#traceCheck').textContent+=' 文件仅在浏览器中读取，几何检查使用原件在本地运行。'
  $('#process').showModal()
  $('#process').scrollTop=0
}
export async function connectAssistant({current,apply}){
  const form=$('#ask'),promptBox=$('#prompt'),send=$('#send'),undo=$('#undo'),result=$('#result')
  const say=(s,error=false)=>{result.textContent=s;result.classList.toggle('error',error)}
  let trace=null
  const history=[]
  let revision=0
  const method=$('#method')
  const buttons=[...document.querySelectorAll('#examples button')]
  const defaults=buttons.map((b,i)=>[b.textContent,examples[i]])
  const free=[
    ['圆形吊牌','做一枚蓝色圆形吊牌，直径40毫米，厚4毫米。在上方打一个直径5毫米的通孔，孔心距边缘5毫米。'],
    ['双孔笔座','做一个圆角长方形笔座，上面挖两个放笔的深孔，底部留5毫米。'],
    ['简约边桌','设计一张迷你圆形边桌，白色桌面、三根黑色圆柱腿，各自独立。'],
    ['桌面线夹','做一块圆角理线板，上面开三条平行凹槽，底部留厚度。']
  ]
  function updateMode(){
    const mesh=current().input
    const edits=[['放大','整体放大 20%，比例保持不变'],['旋转','绕 Z 轴再旋转 90 度'],['改色','把模型换成松绿色']]
    if(mesh?.shades.length===1)edits.push(['中心通孔','在中心沿 Z 轴打一个直径 10 毫米的通孔'])
    const options=mesh?edits:method.value==='free'?free:defaults
    buttons.forEach((b,i)=>{
      b.hidden=!options[i]
      if(options[i]){
        b.textContent=options[i][0]
        b.onclick=()=>{promptBox.value=options[i][1];promptBox.focus()}
      }
    })
    promptBox.placeholder=mesh?'描述要在原件上做的修改':method.value==='free'?'不用模板，直接描述想做的物品，比如一枚带挂孔的吊牌':'描述你想生成的物品，或继续修改当前模型'
    send.firstChild.textContent=mesh?'应用修改':'生成模型'
    if(!form.hidden)say(mesh?'文件留在浏览器，仅发送需求、尺寸、孔位及编辑参数。':method.value==='free'?'自由建模使用基本体组合，不调用预设模板。':'需求和当前参数发给 DeepSeek，校验失败时最多自动重试一次。')
  }
  method.onchange=updateMode
  document.addEventListener('designchange',()=>{
    revision++
    history.length=0;trace=null;undo.hidden=true
    $('#learn').firstChild.textContent='生成原理'
    promptBox.value=''
    updateMode()
  })
  $('#learn').onclick=()=>showProcess(trace)
  const offline=()=>{
    const link=document.createElement('a')
    link.href='http://127.0.0.1:4178/'
    link.textContent='打开 AI 版'
    say('当前为离线演示。双击项目里的“启动建模助手.cmd”后即可')
    result.append(link)
  }
  const online=location.hostname.endsWith('.github.io')||location.hostname==='www.zinete.com'
  let token='',pending
  const dialog=$('#keyDialog'),box=$('#tempKey'),keyButton=$('#keyButton')
  function changeKey(value){
    pending?.abort();document.dispatchEvent(new Event('editor-forget'))
    token=value
    box.value=''
    keyButton.textContent=token?'管理临时 Key':'设置 API Key'
    dialog.close()
    say(token?'已启用临时密钥，刷新或关闭页面即清除。':'使用中文建模前请设置临时 DeepSeek API Key。')
  }
  {
    keyButton.hidden=!online
    keyButton.onclick=()=>{dialog.showModal();box.focus()}
    dialog.onclose=()=>{box.value=''}
    box.oninput=()=>box.setCustomValidity('')
    $('#useKey').onclick=()=>{
      const key=box.value.trim()
      if(!/^sk-[A-Za-z0-9_-]{16,}$/.test(key)){box.setCustomValidity('请检查 DeepSeek 密钥格式');box.reportValidity();return}
      changeKey(key)
    }
    $('#forgetKey').onclick=()=>changeKey('')
    window.addEventListener('pagehide',()=>changeKey(''))
    $('#editorKey').onclick=()=>keyButton.click()
    document.addEventListener('editor-access',e=>e.detail.connect(token,()=>keyButton.click()))
  }
  if(!online){
  if(location.protocol==='file:')return offline()
  try{
    const r=await fetch('/api/status')
    if(!r.ok)return offline()
    if(!(await r.json()).configured)return say('请运行 npm run key 配置 DeepSeek 密钥，然后重启本机服务。',true)
  }catch{return offline()}
  }
  form.hidden=false
  send.disabled=false
  updateMode()
  if(current().id==='racer')promptBox.placeholder='试试“车身换成红色，轮毂改成金色六辐，轮胎宽一点”'
  if(current().steps?.filter(s=>s.shape==='sphere').length===4)promptBox.value='四个轮子需要添加轮毂，并且目前看起来不像轮胎'
  undo.onclick=()=>{
    if(!history.length)return
    apply(history.at(-1).before)
    trace=history.pop().trace
    undo.hidden=!history.length
    $('#learn').firstChild.textContent=trace?'查看生成过程':'生成原理'
    say('已恢复生成前的模型。')
  }
  form.onsubmit=async e=>{
    e.preventDefault()
    const prompt=promptBox.value.trim()
    if(!prompt||send.disabled)return
    if(online&&!token){keyButton.click();return}
    const before=current(),start=performance.now(),rev=revision,mode=method.value
    send.disabled=true;undo.disabled=true;form.setAttribute('aria-busy','true')
    say('DeepSeek 正在解析尺寸和结构…')
    try{
      const input={prompt,current:before,freeform:mode==='free'}
      let data
      if(online){
        pending=new AbortController()
        const stop=pending.signal
        const {generate}=await import('./generate.js')
        stop.throwIfAborted()
        data=await generate(input,token,(url,opts)=>fetch(url,{...opts,signal:AbortSignal.any([stop,opts.signal])}))
        stop.throwIfAborted()
      }else{
        const r=await fetch('/api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),signal:AbortSignal.timeout(68000)})
        data=await r.json()
        if(!r.ok)throw Error(data.error||'请求失败，请重新提交。')
      }
      if(rev!==revision||mode!==method.value||JSON.stringify(before)!==JSON.stringify(current()))throw Error('等待时模型或模式已改变。为保留你的更改，请重新生成。')
      const {plan,tokens}=data
      const elapsed=((performance.now()-start)/1000).toFixed(1)
      const part=apply(plan)
      history.push({before,trace})
      if(history.length>10)history.shift()
      trace={prompt,plan,tokens,part,elapsed,repairs:data.repairs}
      undo.hidden=false
      $('#learn').firstChild.textContent='查看生成过程'
      if(promptBox.value.trim()===prompt)promptBox.value=''
      promptBox.placeholder='继续修改，例如“把厚度增加 2 毫米，其他不变”'
      say((data.repairs?'自动修正后已生成':'已生成')+interpret(plan).model.title+' · '+describe(plan))
    }catch(e){
      if(e.name==='AbortError')return
      say(e.name==='TimeoutError'?'请求超时，请稍后重试。':e instanceof TypeError?(online?'无法连接 DeepSeek，请检查网络。':'本机服务连接中断，请重新启动。'):e.message,true)
    }finally{
      pending=null;send.disabled=false;undo.disabled=false;form.removeAttribute('aria-busy')
    }
  }
}



