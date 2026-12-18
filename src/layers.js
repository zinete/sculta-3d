import {tracePanel} from './trace.js'
import './layers.css'
import photo from './cafe.png'
import {demo,normalize,loadFont,readPhoto,svg,make3d,colorOk} from './layer-data.js'
import {generateLayers} from './layer-ai.js'
import {createIcons,Play,Pause,SkipBack,SkipForward,Rewind,FastForward,StepBack,StepForward,Eye,EyeOff,Lock,LockOpen,ArrowUp,ArrowDown,ImagePlus,RotateCcw,Download,ArrowLeft,Plus,Minus,Trash2,MousePointer2,PenTool} from 'lucide'

const root=document.querySelector('#vectorLab')
const $=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)]
const icon=name=>'<i data-vicon="'+name+'"></i>'
const icons=()=>createIcons({nameAttr:'data-vicon',icons:{Play,Pause,SkipBack,SkipForward,Rewind,FastForward,StepBack,StepForward,Eye,EyeOff,Lock,LockOpen,ArrowUp,ArrowDown,ImagePlus,RotateCcw,Download,ArrowLeft,Plus,Minus,Trash2,MousePointer2,PenTool}})
const btn=(name,label,id)=>'<button id="'+id+'" aria-label="'+label+'" title="'+label+'">'+icon(name)+'</button>'
const signColors=['#10392c','#fff1c8','#d9ac59','#37281f']
let dragNode,traceSource
let layers=[],history=[],branch=0,pos=0,selected=0,w=2400,h=800,zoom=1,mode='design',anchors=false
let imageURL=photo,palette=signColors,raf=0,last=0,rate=1,controller,render3d,nonce=0,ready=false
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x))
const title=n=>String(n).padStart(2,'0')
const count=()=>Math.min(layers.length,Math.ceil(pos))
const shown=()=>layers.slice(0,count())
function say(s,bad=false){$('#vmsg').textContent=s;$('#vmsg').classList.toggle('warn',bad)}
function mount(){
 root.innerHTML=`
 <div class="vhead"><a href="#signs">${icon('arrow-left')} 广告标识</a><h1>矢量图层工作台</h1>
 <select id="versions" aria-label="历史版本"></select>
 <button id="loadProject">打开工程</button><input type="file" id="projectFile" accept=".json" hidden>
 <button id="saveProject">保存工程</button><button class="primary" id="saveFrame">${icon('download')} 导出 SVG</button></div>
 <div class="vgrid">
 <div class="vref">
 <div class="vrow"><h2>参考图</h2><button id="demoRef" class="vtext">载入示例</button></div>
 <button id="refArea" title="选择参考图"><img alt="标识参考图"></button>
 <input type="file" accept="image/jpeg,image/png,image/webp" id="pickPhoto" hidden>
 <button id="uploadRef">${icon('image-plus')} 更换图片</button>
 <h3>提取配色</h3><div id="palette"></div>
 <div class="vrow"><h3>设计要求</h3><button class="vtext" id="access">临时 Key</button></div>
 <textarea id="vprompt" maxlength="600" placeholder="描述想保留和改变的细节">保留山形标志，改成复古金边招牌</textarea>
 <button id="createLayers" class="primary">AI 参考图生成</button>
 <button id="continueLayers">从当前步骤续画</button>
 <small>选图和取色在本地完成。点击 AI 生成、续画或重绘时，将向 DeepSeek 发送缩略图、要求和相关图层。</small>
 </div>
 <div class="veditor">
 <div class="vrow vtop"><div id="vmodes"><button data-mode="design">矢量设计</button><button data-mode="compare">原图对比</button><button data-mode="overlay">叠加</button><button data-mode="diff">差异</button><button data-mode="3d">3D 预览</button></div>
 <div class="vsize"><input type="number" id="vw" aria-label="宽度毫米" value="2400"> × <input type="number" id="vh" aria-label="高度毫米" value="800"> mm</div></div>
 <div class="vstage"><div id="vrefCompare" hidden><img alt="原图对比"></div><div id="artBox"><div id="art"></div><img id="vover" hidden alt=""><span id="ruler"></span></div><canvas hidden></canvas></div>
 <div class="vrow vfoot"><div class="vtools">${btn('mouse-pointer-2','拖动图层','pointer')}${btn('pen-tool','编辑路径节点','nodes')}</div><span id="vstatus"></span><div class="vtools">${btn('minus','缩小','vminus')}<button id="vzoom" title="重置缩放">100%</button>${btn('plus','放大','vplus')}</div></div>
 </div>
 <div class="vprops"><div class="vrow"><h2>矢量图层</h2><span id="vnum"></span></div>
 <div id="vlayers"></div>
 <div class="vrow"><h3>图层属性</h3><div class="vtools">${btn('arrow-up','上移一层','raise')}${btn('arrow-down','下移一层','lower')}${btn('trash-2','删除图层','removeLayer')}</div></div>
 <fieldset id="attrs">
 <label id="textRow">文字<input id="layerText" type="text" maxlength="48"></label>
 <label>填充<input id="fill" type="color"></label>
 <label>不透明度<input type="number" id="opacity" min="0" max="100"></label>
 <label>旋转 °<input id="angle" type="number" min="-360" max="360"></label><button id="duplicate">复制对象</button><div id="coords">${['x','y','w','h'].map((v,i)=>'<label>'+['中心 X','中心 Y','宽','高'][i]+' %<input id="v'+v+'Pct" type="number" step="0.1"></label>').join('')}</div>
 <button id="oneSVG">单独导出 SVG</button><button id="redoLayer">AI 重绘选中层</button>
 </fieldset>
 </div></div>
 <div class="vplayer">
 <div class="vrow vbar"><h2>生成回放</h2><div class="vtransport">
 ${btn('skip-back','回到起点','start')}${btn('rewind','快退两步','rew')}${btn('step-back','上一步','prev')}${btn('play','播放','play')}${btn('step-forward','下一步','next')}${btn('fast-forward','快进两步','fwd')}${btn('skip-forward','最后一步','end')}
 <select id="speed" aria-label="播放速度">${[.5,1,2,4,8].map(v=>'<option value="'+v+'" '+(v===1?'selected':'')+'>'+v+'×</option>').join('')}</select></div>
 <button id="rollback">${icon('rotate-ccw')} 回退到此步</button></div>
 <input type="range" id="scrub" aria-label="生成进度" min="0" step=".001"><div id="frames"></div>
 <div id="vmsg" role="status"></div></div>`
 icons()
}
function image(){
 all('#refArea img,#vrefCompare img').forEach(el=>el.src=imageURL)
 $('#palette').replaceChildren()
 palette.forEach(c=>{
  const b=document.createElement('button');b.style.background=c;b.title='应用到选中层 '+c
  b.setAttribute('aria-label',b.title)
  b.onclick=()=>edit({color:c})
  $('#palette').append(b)
 })
}
function snap(){return {layers:structuredClone(layers),w,h}}
function save(label){
 history.push({...snap(),label,ref:imageURL===photo?null:imageURL,swatches:palette})
 if(history.length>30)history.shift()
 branch=history.length-1
 $('#versions').replaceChildren(...history.map((v,i)=>new Option('V'+(i+1)+' · '+v.label,i)))
 $('#versions').value=branch
}
function restore(v){
 stop();traceSource=null;imageURL=v.ref||photo;palette=v.swatches||signColors;image();w=v.w;h=v.h;layers=structuredClone(v.layers)
 selected=layers.length-1;pos=layers.length;zoom=1
 refresh()
}
function demoDesign(){
 layers=demo.map(normalize);w=2400;h=800;pos=layers.length;selected=4;zoom=1
 traceSource=null;imageURL=photo;palette=signColors;image()
 save('山野咖啡');refresh();say('示例分层设计 · 点击播放查看绘制顺序，或上传自己的参考图。')
}
function paint(){
 const partial=pos%1
 const markup=svg(shown(),w,h)
 if($('#art')._markup!==markup||anchors||$('#art .vnode')||$('#art [pathLength]')||$('#art path[style]')){
   $('#art').innerHTML=markup;$('#art')._markup=markup
 }
 $('#vover').hidden=!['overlay','diff'].includes(mode)
 if($('#vover').getAttribute('src')!==imageURL)$('#vover').src=imageURL
 $('#vover').className=mode
 const drawing=$('#art svg')
 drawing.style.width='100%';drawing.style.height='100%'
 $('#artBox').style.setProperty('--ratio',w/h)
 $('#artBox').style.transform='scale('+zoom+')'
 $('#ruler').textContent=w+' mm'
 $('#vzoom').textContent=Math.round(zoom*100)+'%'
 const index=count()-1
 if(partial){
  const paths=all('#art #layer-'+index+' path')
  paths.forEach((p,j)=>{
   const t=clamp(partial*paths.length-j,0,1)
   if(!t)p.style.visibility='hidden'
   else if(t<1){
    p.setAttribute('pathLength','1');p.setAttribute('stroke-dasharray',t+' 1')
    p.setAttribute('vector-effect','non-scaling-stroke')
    p.setAttribute('stroke','#ff7127');p.setAttribute('stroke-width','2')
    p.setAttribute('fill-opacity',Math.pow(t,3))
   }
  })
 }
 if(anchors&&!partial&&selected>=0&&selected<=index&&mode==='design'){
   const a=layers[selected],path=$('#art #layer-'+selected+' path')
   if(path&&a.kind==='path'&&!a.locked&&!controller){
    const matrix=drawing.getScreenCTM()?.inverse().multiply(path.getScreenCTM())
    const coords=a.path.match(/[-+]?(?:\d*\.)?\d+/g)?.map(Number)||[]
    if(matrix)for(let j=0;j<coords.length;j+=2){
      const p=new DOMPoint(coords[j],coords[j+1]).matrixTransform(matrix)
      const dot=document.createElementNS('http://www.w3.org/2000/svg','circle')
      dot.setAttribute('cx',p.x);dot.setAttribute('cy',p.y);dot.setAttribute('r',w/210);dot.setAttribute('class','vnode');dot.dataset.j=j
      drawing.append(dot)
    }
   }
 }
 $('#vstatus').textContent=index<0?'起点':(partial?'正在绘制 ':'')+layers[index].name+' · '+(partial?Math.floor(partial*100)+'%':count()+' / '+layers.length)
 $('#scrub').value=pos
 const timeline=$('#frames'),card=timeline.children[index]
 if(card){const x=card.getBoundingClientRect().left-timeline.getBoundingClientRect().left;if(x<0||x+card.offsetWidth>timeline.clientWidth)timeline.scrollLeft+=x-(timeline.clientWidth-card.offsetWidth)/2}else timeline.scrollLeft=0
 all('#frames button').forEach((b,i)=>{b.classList.toggle('future',i>index);b.setAttribute('aria-pressed',i===index)})
 all('.vitem').forEach(el=>{el.classList.toggle('future',+el.dataset.i>index);el.classList.toggle('chosen',+el.dataset.i===selected)})
 $('#saveFrame').disabled=!count()||!!partial||!!controller
 $('#rollback').disabled=!count()||!!controller||count()===layers.length
 if(mode==='3d'&&count()){
   render3d??=make3d($('.vstage canvas'))
   render3d(shown(),w,h)
 }
}
function props(){
 const a=layers[selected]
 const fixed=!a||a.locked||!!controller
 $('#attrs').disabled=fixed
 $('#raise').disabled=fixed||selected===layers.length-1||!!layers[selected+1]?.locked
 $('#lower').disabled=fixed||selected<1||!!layers[selected-1]?.locked
 $('#removeLayer').disabled=fixed||layers.length<2
 $('#textRow').hidden=a?.kind!=='text'
 $('#coords').hidden=!a||['base','border'].includes(a.kind)
 if(!a)return
 $('#angle').value=a.angle;$('#angle').disabled=['base','border'].includes(a.kind);$('#duplicate').disabled=layers.length>=256;$('#layerText').value=a.text||''
 $('#fill').value=a.color;$('#opacity').value=a.opacity
 for(const k of 'xywh')$('#v'+k+'Pct').value=+a[k].toFixed(2)
}
function refresh(){
 $('#vw').value=w;$('#vh').value=h
 $('#vnum').textContent=layers.length+' 层'
 $('#scrub').max=layers.length
 $('#vlayers').replaceChildren();
 const defs=document.createElementNS('http://www.w3.org/2000/svg','svg')
 defs.style='position:absolute;width:0;height:0;overflow:hidden'
 defs.innerHTML='<defs>'+svg(layers,w,h).split('mm">').pop().replace('</svg>','').replaceAll('id="layer-','id="mini-')+'</defs>'
 $('#minis')?.remove();defs.id='minis';$('#vlayers').append(defs)
 const folders=new Map()
$('#frames').replaceChildren()
 layers.forEach((a,i)=>{
  const row=document.createElement('div')
  row.className='vitem';row.dataset.i=i
  row.innerHTML='<button title="显示或隐藏">'+icon(a.hidden?'eye-off':'eye')+'</button><button class="lname"><i></i><span></span></button><button title="锁定或解锁">'+icon(a.locked?'lock':'lock-open')+'</button>'
  row.querySelector('span').textContent=a.name
  row.querySelector('.lname i').style.background=a.color
  const [eye,select,lock]=row.querySelectorAll('button')
  eye.disabled=lock.disabled=!!controller
  eye.onclick=()=>{stop();a.hidden=!a.hidden;save('图层可见性');refresh()}
  lock.onclick=()=>{stop();a.locked=!a.locked;save('图层锁定');refresh()}
  select.onclick=()=>{stop();selected=i;pos=Math.max(pos,i+1);props();paint()}
  if(layers.length>12){
   if(!folders.has(a.color)){
    const group=document.createElement('details');group.open=true
    group.innerHTML='<summary>'+a.color+' · '+layers.filter(v=>v.color===a.color).length+' 个对象</summary><div></div>'
    $('#vlayers').prepend(group);folders.set(a.color,group.lastChild)
   }
   folders.get(a.color).prepend(row)
  }else $('#vlayers').prepend(row)
  const frame=document.createElement('button')
  frame.innerHTML='<div>'+'<svg viewBox="0 0 '+w+' '+h+'">'+layers.slice(0,i+1).map((l,j)=>l.hidden?'':'<use href="#mini-'+j+'"/>').join('')+'</svg>'+'</div><span></span>'
  frame.querySelector('span').textContent=title(i+1)+' '+a.name
  frame.onclick=()=>seek(i+1)
  $('#frames').append(frame)
 })
 all('#vmodes button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode))
 $('#vrefCompare').hidden=mode!=='compare'
 $('#artBox').hidden=mode==='3d'
 $('.vstage canvas').hidden=mode!=='3d'
 $('#nodes').setAttribute('aria-pressed',anchors)
 $('#pointer').setAttribute('aria-pressed',!anchors)
 icons();props();paint()
}
function seek(v,auto=false){
 if(!auto)stop()
 const was=count()
 pos=clamp(v,0,layers.length)
 if(mode==='3d'&&pos===0){mode='design';refresh()}
 if(!auto||was!==count()){selected=count()-1;props();const row=$('.vitem[data-i="'+selected+'"]');if(row){const group=row.closest('details');if(group)group.open=true;const list=$('#vlayers');list.scrollTop+=row.getBoundingClientRect().top-list.getBoundingClientRect().top-list.clientHeight/2}}
 paint()
}
function stop(){
 cancelAnimationFrame(raf);raf=0
 $('#play').innerHTML=icon('play');$('#play').title='播放';$('#play').setAttribute('aria-label','播放');icons()
}
function play(){
 if(raf){stop();return}
 if(mode==='3d'){mode='design';refresh()}
 if(pos>=layers.length)seek(0)
 $('#play').innerHTML=icon('pause');$('#play').title='暂停';$('#play').setAttribute('aria-label','暂停');icons()
 last=performance.now()
 function tick(t){
   const advance=Math.min(100,t-last)*rate/Math.max(130,Math.min(1550,20000/layers.length))
   last=t;seek(pos+advance,true)
   if(pos>=layers.length)stop()
   else raf=requestAnimationFrame(tick)
 }
 raf=requestAnimationFrame(tick)
}
function edit(change){
 if(!layers[selected]||layers[selected].locked||controller)return
 try{
  stop();layers[selected]=normalize({...layers[selected],...change})
  pos=Math.max(count(),selected+1);save('编辑 '+layers[selected].name);refresh()
 }catch(e){say(e.message,true);props()}
}
function download(data,name,type){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function busy(on){
 all('#traceOpen,#uploadRef,#refArea,#demoRef,#continueLayers,#loadProject,#saveProject,#vw,#vh,#versions,#vprompt').forEach(b=>b.disabled=on)
 $('#createLayers').textContent=on?'停止生成':'AI 参考图生成'
}
async function create(action){
 if(controller){controller.abort();return}
 let key
 document.dispatchEvent(new CustomEvent('editor-access',{detail:{connect(token,open){key=token;if(!key)open()}}}))
 if(!key)return
 const request=$('#vprompt').value.trim()
 if(/sk-[\w-]{15,}/.test(request))return say('请勿在要求中输入密钥。',true)
 stop()
 const before=snap(),oldPos=pos,oldSelected=selected,from=branch+1
 const prefix=action==='续画'?shown():[]
 if(prefix.length>=16)return say('最多支持 16 层，请先回退。',true)
 controller=new AbortController();busy(true);mode='design';refresh()
 say('正在读取参考图，等待首个完整图层…')
 let result=action==='局部重绘'?[...layers]:[...prefix],received=0
 try{
  const source=imageURL===photo? (await readPhoto(new File([await (await fetch(photo)).blob()],'cafe.png',{type:'image/png'}))).url:imageURL
  const context={action,request,boardMM:[w,h],palette}
  if(action==='局部重绘'){context.selected=layers[selected];context.layout=layers.map(a=>a.name)}
  if(action==='续画')context.prefix=prefix
  await generateLayers(key,source,context,raw=>{
   if(raw.path?.length>5000)throw Error('AI 路径过长。')
   const a=normalize(raw)
   received++
   if(action==='局部重绘'){
    if(received>1)throw Error('局部重绘只接受一层。')
    result[oldSelected]=a
   }else result.push(a)
   if(action!=='局部重绘'&&result.length>16)throw Error('图层数超出上限。')
   stop();layers=[...result];selected=action==='局部重绘'?oldSelected:layers.length-1
   pos=layers.length;refresh()
   say('已绘制 '+a.name+' · 收到 '+received+' 层，等待下一步…')
  },controller.signal)
  save('V'+from+' '+action)
  say('已生成 '+received+' 层，点击播放即可回看。文字、尺寸和图案请对照原图复核。')
 }catch(e){
  controller.abort();stop();layers=before.layers;pos=oldPos;selected=oldSelected
  say((e.name==='AbortError'?'已停止生成':e.message)+' · 原版本已保留。',true)
 }finally{controller=null;busy(false);refresh()}
}
function bind(){
 tracePanel(root,()=>traceSource||imageURL,({result,colors,skipped},url,ratio)=>{
  const parsed=result.map(normalize)
  stop();traceSource??=imageURL;imageURL=url;palette=colors.slice(0,6);image()
  $('#refArea img').style.objectFit='contain'
  layers=parsed;mode='design';anchors=false;zoom=1
  w=clamp(w,20,Math.floor(15000/ratio));h=clamp(Math.round(w*ratio),20,15000)
  pos=layers.length;selected=layers.length-1;save('本地描摹');refresh()
  if($('#autoTrace').checked)play()
  say('已生成 '+layers.length+' 个可编辑对象。'+(skipped?'已略过 '+skipped+' 个复杂或细小区域，请缩小选区再试。':'点击播放逐步查看，选择钢笔工具拖动节点。'))
 })
 document.addEventListener('paste',async e=>{
  if(location.hash!=='#studio'||controller||document.querySelector('dialog[open]'))return
  const file=[...e.clipboardData.files].find(f=>f.type.startsWith('image/'))
  if(!file)return
  e.preventDefault();await upload(file);if(!$('#vmsg').classList.contains('warn'))$('#traceOpen').click()
 })
 $('#angle').onchange=e=>edit({angle:+e.target.value})
 $('#oneSVG').onclick=()=>{
  const a=layers[selected]
  if(a)download(svg([{...a,hidden:false}],w,h),'object-'+(selected+1)+'.svg','image/svg+xml')
 }
 $('#duplicate').onclick=()=>{stop();const a=layers[selected];layers.splice(++selected,0,normalize({...a,name:a.name+' 副本',x:a.x+2,y:a.y+2}));pos=layers.length;save('复制');refresh()}
 $('#play').onclick=play
 $('#scrub').oninput=e=>seek(+e.target.value)
 $('#speed').onchange=e=>rate=+e.target.value
 $('#start').onclick=()=>seek(0)
 $('#end').onclick=()=>seek(layers.length)
 $('#prev').onclick=()=>seek(Math.ceil(pos)-1)
 $('#next').onclick=()=>seek(Math.floor(pos)+1)
 $('#rew').onclick=()=>seek(pos-2)
 $('#fwd').onclick=()=>seek(pos+2)
 $('#versions').onchange=e=>{branch=+e.target.value;restore(history[branch]);say('已切换到 V'+(branch+1))}
 $('#rollback').onclick=()=>{
   stop();const i=count();layers=shown();selected=i-1;pos=i
   save('V'+(branch+1)+' 回退至 '+i);refresh()
   say('已保留前 '+i+' 层。可以修改或续画，旧版本在上方菜单中。')
 }
 for(const k of 'xywh')$('#v'+k+'Pct').onchange=e=>edit({[k]:+e.target.value})
 $('#layerText').onchange=e=>edit({text:e.target.value})
 $('#opacity').onchange=e=>edit({opacity:+e.target.value})
 $('#fill').onchange=e=>edit({color:e.target.value})
 for(const k of ['vw','vh'])$('#'+k).onchange=()=>{
   stop();w=clamp(Math.round(+$('#vw').value),20,15000);h=clamp(Math.round(+$('#vh').value),20,15000)
   save('调整尺寸');refresh()
 }
 for(const [id,delta] of [['raise',1],['lower',-1]])$('#'+id).onclick=()=>{
  stop();const other=selected+delta
  ;[layers[selected],layers[other]]=[layers[other],layers[selected]]
  selected=other;pos=layers.length;save('调序');refresh()
 }
 $('#removeLayer').onclick=()=>{stop();layers.splice(selected,1);selected=Math.min(selected,layers.length-1);pos=layers.length;save('删除');refresh()}
 $('#vminus').onclick=()=>{zoom=Math.max(.5,zoom-.1);paint()}
 $('#vplus').onclick=()=>{zoom=Math.min(2,zoom+.1);paint()}
 $('#vzoom').onclick=()=>{zoom=1;paint()}
 $('#pointer').onclick=()=>{anchors=false;refresh()}
 $('#nodes').onclick=()=>{stop();mode='design';anchors=true;pos=count();refresh();say('选择描摹路径，拖动橙色节点调整轮廓。')}
 all('#vmodes button').forEach(b=>b.onclick=()=>{
  stop();mode=b.dataset.mode;zoom=1;pos=Math.max(1,count());refresh()
 })
 $('#access').onclick=()=>document.querySelector('#keyButton').click()
 $('#createLayers').onclick=()=>create('新建')
 $('#continueLayers').onclick=()=>create('续画')
 $('#redoLayer').onclick=()=>create('局部重绘')
 $('#demoRef').onclick=()=>{stop();mode='design';demoDesign()}
 document.addEventListener('editor-forget',()=>controller?.abort())
 $('#uploadRef').onclick=$('#refArea').onclick=()=>$('#pickPhoto').click()
 async function upload(file){
  if(!file||controller)return
  const id=++nonce
  try{
    const data=await readPhoto(file)
    if(controller||nonce!==id)return
    traceSource=null;imageURL=data.url;palette=data.colors;image()
    $('#vprompt').value=''
    say('已在本地提取配色。点击 AI 参考图生成，将缩略图发送给 DeepSeek。')
  }catch(e){say(e.message,true)}
 }
 $('#pickPhoto').onchange=e=>{upload(e.target.files[0]);e.target.value=''}
 $('#refArea').ondragover=e=>e.preventDefault()
 $('#refArea').ondrop=e=>{e.preventDefault();upload(e.dataTransfer.files[0])}
 $('#saveFrame').onclick=()=>download(svg(shown(),w,h),'sign-'+count()+'.svg','image/svg+xml')
 $('#saveProject').onclick=()=>{
  const refs=[...new Set(history.map(v=>v.ref))]
  const payload=JSON.stringify({format:'sculta-layers-1',refs,history:history.map(v=>({...v,ref:refs.indexOf(v.ref)})),branch,pos,palette,photo:imageURL===photo?null:imageURL})
  if(new Blob([payload]).size>32000000)return say('工程超过 32 MB，请先导出 SVG。',true)
  download(payload,'标识工程.json','application/json')
  say('工程包含版本和参考图，请保管好文件。')
 }
 $('#loadProject').onclick=()=>$('#projectFile').click()
 $('#projectFile').onchange=async e=>{
  try{
   const file=e.target.files[0]
   if(!file)return
   if(file.size>32000000)throw Error()
   const p=JSON.parse(await file.text())
   if(p.format!=='sculta-layers-1'||!Number.isInteger(p.branch)||!p.history[p.branch]||p.history.length>30||p.palette.length>6||!p.palette.every(colorOk)||p.photo&&!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(p.photo))throw Error()
   const versions=p.history.map(v=>{
     if(!v.layers.length||v.layers.length>256||![v.w,v.h].every(n=>Number.isInteger(n)&&n>=20&&n<=15000))throw Error()
     const ref=p.refs?p.refs[v.ref]:p.photo
     if(ref!==null&&(typeof ref!=='string'||!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(ref)))throw Error()
     const swatches=v.swatches||p.palette
     if(swatches.length>6||!swatches.every(colorOk))throw Error()
     return {ref,swatches,layers:v.layers.map(normalize),label:String(v.label).slice(0,36),w:v.w,h:v.h}
   })
   if(controller)return
   history=versions;branch=p.branch;palette=p.palette;imageURL=p.photo||photo;image()
   $('#versions').replaceChildren(...history.map((v,i)=>new Option('V'+(i+1)+' · '+v.label,i)))
   $('#versions').value=branch
   restore(history[branch]);palette=p.palette;imageURL=p.photo||photo;image();seek(Number.isFinite(p.pos)?p.pos:layers.length);say('已恢复工程。')
  }catch{say('工程无法读取，请选择本工作台导出的 JSON。',true)}
  finally{e.target.value=''}
 }
 let drag
 const art=$('#art')
 art.onpointerdown=e=>{
  if(controller)return
  if(e.target.classList.contains('vnode')){
   const path=$('#art #layer-'+selected+' path')
   dragNode={j:+e.target.dataset.j,m:path.getScreenCTM().inverse(),a:layers[selected],d:layers[selected].path}
   art.setPointerCapture(e.pointerId);return
  }
  const g=e.target.closest('g[id^="layer-"]')
  if(!g)return
  stop();selected=Number(g.id.slice(6));pos=count();props()
  const row=$('.vitem[data-i="'+selected+'"]');if(row){const folder=row.closest('details');if(folder)folder.open=true;row.scrollIntoView({block:'nearest'})}
  const a=layers[selected]
  if(anchors||a.locked||['border','base'].includes(a.kind)){paint();return}
  const rect=art.getBoundingClientRect()
  drag={x:e.clientX,y:e.clientY,rect,a,cx:a.x,cy:a.y}
  art.setPointerCapture(e.pointerId)
 }
 art.onpointermove=e=>{
  if(dragNode){
   const {m,j,a,d}=dragNode,p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m)
   let i=-1
   a.path=d.replace(/[-+]?(?:\d*\.)?\d+/g,v=>{i++;return i===j||i===j+1?+clamp(i===j?p.x:p.y,-299,299).toFixed(3):v})
   paint();return
  }
  if(!drag)return
  const {a,x,y,cx,cy,rect}=drag
  a.x=clamp(cx+(e.clientX-x)*100/rect.width,-50,150)
  a.y=clamp(cy+(e.clientY-y)*100/rect.height,-50,150)
  props();paint()
 }
 art.onpointercancel=art.onpointerup=()=>{
  if(dragNode){save("调整节点");dragNode=null}
  if(drag&&(drag.cx!==drag.a.x||drag.cy!==drag.a.y))save('移动图层')
  drag=null;refresh()
 }
 window.addEventListener('hashchange',()=>{if(location.hash!=='#studio'){stop();controller?.abort()}})
 root.onkeydown=e=>{
  if(e.target.closest('input,textarea,select,button'))return
  if(e.key===' '){e.preventDefault();play()}
  if(e.key==='ArrowLeft')$('#prev').click()
  if(e.key==='ArrowRight')$('#next').click()
 }
}
export async function startStudio(){
 if(ready){refresh();return}
 await loadFont()
 mount();bind();demoDesign();ready=true
}
