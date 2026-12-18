import {suite} from './suite.js'
import './signs.css'
import {zipSync,strToU8} from 'three/addons/libs/fflate.module.js'
import ot from 'opentype.js'
import fontUrl from '@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-700-normal.woff?url'
import license from '@fontsource/noto-sans-sc/LICENSE?raw'
import {template,presets,layout,artwork,dxf,logoPaths} from './sign-geometry.js'
import {studio,step,signScript} from './sign-view.js'

const root=document.querySelector('#signs')
const $=s=>root.querySelector(s)
const all=s=>[...root.querySelectorAll(s)]
const money=n=>'¥'+n.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})
const spec={kerf:['刀缝宽度',0,3],
 text:['主标题','text'],sub:['副标题','text'],arrow:['方向',['无','左','右','上','下']],height:['字高上限',5,5000],spacing:['字间距',0,500],x:['文字 X 偏移',-5000,5000],y:['文字 Y 偏移',-5000,5000],
 bg:['底色','color'],fg:['字面色','color'],w:['宽度',20,15000],h:['高度',20,15000],depth:['底板厚度',0,800],rise:['字面凸起',.1,500],radius:['底板圆角',0,2000],hole:['孔径 · 0 关闭',0,100],inset:['孔心边距',0,2000],material:['底板材料',['铝板','无底板','铝塑板','不锈钢','亚克力','PVC']],
 panelRate:['底板 元/㎡',0,99999],faceRate:['字面 元/㎡',0,99999],edgeRate:['围边 元/m',0,99999],labor:['加工安装 元/套',0,999999],waste:['材料损耗 %',0,100],markup:['成本加价 %',0,500],qty:['数量 / 套',1,9999]
}
const sections=[['版面','text sub arrow height bg fg spacing x y'],['结构','w h material depth rise radius hole inset kerf'],['报价','panelRate faceRate edgeRate labor waste markup qty']]
const rates={铝板:240,无底板:0,铝塑板:160,不锈钢:520,亚克力:220,PVC:120}
const tabs=['2D 设计','3D 预览','生产加工','智能报价']
let d=template(0),font,baseFont,logo,m,view,engine,tab=0,night=false,dirty=true,revision=0,cancel
function field(k){
 const [label,kind,max]=spec[k]
 const control=Array.isArray(kind)?'<select>'+kind.map(v=>'<option>'+v+'</option>').join('')+'</select>':
 typeof kind==='number'?'<input type="number" step="'+(k==='qty'?1:.1)+'" min="'+kind+'" max="'+max+'">':'<input type="'+kind+'" maxlength="'+(k==='text'?48:7)+'">'
 return '<label class="f-'+k+'">'+label+control.replace(/^<(input|select)/,'<$1 data-k="'+k+'"')+'</label>'
}
function mount(){
 root.innerHTML=`<div class="intro"><div><h1>广告标识设计</h1><p>编辑版面，同步查看立体效果、加工轮廓和材料报价。</p></div>
 <div class="actions"><a class="vopen" href="#suite">品牌全案</a><a class="vopen" href="#studio">参考图设计与回放</a><button id="sfresh">重置设计</button><select id="sformat" aria-label="文件格式"><option value="svg">设计 SVG</option><option value="cut">加工 SVG</option><option value="parts">拆件 ZIP</option><option value="dims">尺寸图 SVG</option><option value="dxf">加工 DXF</option><option value="glb">模型 GLB</option><option value="step">实体 STEP</option><option value="sculta">源码 .sculta</option><option value="csv">报价 CSV</option><option value="pdf">打印 / PDF</option></select><button class="primary" id="sdownload">导出</button></div></div>
 <div class="products">${presets.map((p,i)=>'<button data-product="'+i+'">'+p[0]+'</button>').join('')}</div>
 <form class="sask"><input placeholder="例如：做一块蓝底白字的急诊科导视牌，宽 1500、高 450，箭头向左" maxlength="500" aria-label="标识设计需求" required><button type="button" id="skey">临时 Key</button><button class="primary">AI 设计</button></form>
 <div id="sinfo" role="status"></div>
 <div class="swork"><div class="sleft"><div class="smodes">${tabs.map((n,i)=>'<button data-view="'+i+'">'+n+'</button>').join('')}</div>
 <div class="sstage"><div class="drawing"></div><canvas hidden></canvas><div class="price"></div></div>
 <div class="scaption"></div><div class="ssummary"></div></div>
 <aside class="sprops">${sections.map(([title,keys],i)=>'<details open><summary>'+title+(i===1?' · mm':'')+'</summary><div class="sfields">'+keys.split(' ').map(field).join('')+'</div>'+(i?'':'<div class="assetTools"><button id="sfont">导入字体</button><button id="slogo">导入 Logo</button><button id="sremove" hidden>移除</button></div><small id="sasset">Noto Sans SC · TTF / OTF / SVG</small>')+'</details>').join('')}</aside></div>
 <input type="file" id="fontFile" accept=".ttf,.otf,.woff" hidden><input type="file" id="logoFile" accept=".svg" hidden>
 <p class="sfoot">加工文件按毫米输出。文字和 Logo 已转为折线轮廓，刀缝默认 0，仅补偿加工 SVG 和 DXF。未做围边折弯展开和自动排料，需复核轮廓间距和补偿值。报价使用可修改的示例单价。AI 仅发送设计参数和要求，不发送字体或 Logo 文件。</p>
 <details><summary>字体与授权</summary><pre id="slicense"></pre></details>`
 $('#slicense').textContent=license
 all('[data-product]').forEach(b=>b.onclick=()=>reset(+b.dataset.product))
 all('[data-view]').forEach(b=>b.onclick=()=>switchTab(+b.dataset.view))
 all('[data-k]').forEach(el=>{
   el.oninput=()=>{
     const k=el.dataset.k
     if(el.type==='number'&&(!el.value||!el.validity.valid)){invalid('请检查'+spec[k][0]+'的数值范围。');return}
     d[k]=el.type==='number'?Number(el.value):el.value
     if(k==='arrow'&&d.arrow!=='无')logo=null
     if(k==='material'){
       d.panelRate=rates[d.material]
       if(d.material==='无底板')d.depth=0
       else if(!d.depth)d.depth=10
       sync()
     }
     refresh()
   }
 })
 $('#sfresh').onclick=()=>reset(presets.findIndex(p=>p[0]===d.type))
 $('#skey').onclick=()=>document.querySelector('#keyButton').click()
 $('.sask').onsubmit=ask
 $('#sdownload').onclick=download
 $('#sfont').onclick=()=>$('#fontFile').click()
 $('#slogo').onclick=()=>$('#logoFile').click()
 $('#sremove').onclick=()=>{logo=null;refresh()}
 $('#fontFile').onchange=async e=>{
   const file=e.target.files[0];if(!file)return
   try{
    if(file.size>24*1024*1024)throw Error('字体应小于 24 MB。')
    const candidate=ot.parse(await file.arrayBuffer())
    layout(d,candidate,baseFont,logo)
    font=candidate;$('#sasset').textContent=file.name;refresh()
   }catch(err){info(err.message,true)}
   e.target.value=''
 }
 $('#logoFile').onchange=async e=>{
   const file=e.target.files[0];if(!file)return
   try{
     if(file.size>300000)throw Error('Logo 超过 300 KB，请精简路径。')
     const paths=logoPaths(await file.text())
     logo=paths;d.arrow='无';sync();refresh()
   }catch(err){info(err.message,true)}
   e.target.value=''
 }
 let drag
 const paper=$('.drawing')
 paper.onpointerdown=e=>{
  if(tab||!m||!e.target.closest('svg'))return
  const rect=paper.querySelector('svg').getBoundingClientRect()
  drag=[e.clientX,e.clientY,d.x,d.y,Math.max(d.w/rect.width,d.h/rect.height)];paper.setPointerCapture(e.pointerId)
 }
 paper.onpointermove=e=>{
  if(!drag)return
  const [x,y,a,b,k]=drag
  d.x=Math.round(a+(e.clientX-x)*k);d.y=Math.round(b+(e.clientY-y)*k)
  sync();refresh()
 }
 paper.onpointerup=paper.onpointercancel=()=>drag=null
 document.addEventListener('editor-forget',()=>cancel?.abort())
}
function info(msg,bad=false){$('#sinfo').textContent=msg;$('#sinfo').classList.toggle('error',bad)}
function invalid(msg){m=null;$('#sdownload').disabled=true;info(msg+' 已保留上一版预览。',true)}
function sync(){
 all('[data-k]').forEach(el=>el.value=d[el.dataset.k])
 all('[data-product]').forEach((b,i)=>b.setAttribute('aria-pressed',presets[i][0]===d.type))
}
function reset(i){
 d=template(i);font=baseFont;logo=null;night=false
 $('#sasset').textContent='Noto Sans SC · TTF / OTF / SVG'
 sync();refresh()
}
function switchTab(i){
 tab=i;$('#sformat').value=['svg','glb','dxf','csv'][i]
 render()
 if(tab<2)$('.sprops').scrollTop=0
 if(tab===2){all('.sprops details')[1].open=true;$('.sprops').scrollTop=all('.sprops details')[0].offsetHeight}
 if(tab===3){all('.sprops details')[2].open=true;$('.sprops').scrollTop=$('.sprops').scrollHeight}
}
function refresh(){
 revision++
 try{
   if(!font)return
   if(all('[data-k]').some(el=>el.type==='number'&&(!el.value||!el.validity.valid)))throw Error('请检查输入值。')
   if(!d.depth&&d.material!=='无底板')throw Error('底板厚度需要大于零。')
   m=layout(d,font,baseFont,logo);dirty=true
   $('#sdownload').disabled=false
   info(m.conflict?'轮廓超出底板或接近安装孔，请检查位置后再导出。':'',m.conflict)
   $('#sremove').hidden=!logo
   render()
 }catch(err){invalid(err.message)}
}
function quote(){
 return '<h2>'+d.type+' · 估算明细</h2><p>'+d.w+' × '+d.h+' mm　'+d.material+'　'+d.qty+' 套</p><table><thead><tr><th>项目</th><th>单套用量</th><th>单价</th><th>单套小计</th></tr></thead><tbody>'+m.rows.map(([name,q,rate,u])=>'<tr><td>'+name+'</td><td>'+Number(q.toFixed(4))+' '+u+'</td><td>'+money(rate)+'</td><td>'+money(q*rate)+'</td></tr>').join('')+'</tbody></table><p>材料损耗 '+d.waste+'%　单套成本 '+money(m.cost)+'　成本加价 '+d.markup+'%</p><h2>合计 '+money(m.total)+'</h2><p>按净轮廓估算，未含税运、灯具电源与结构件专项费用。</p>'
}
function render(){
 if(!m)return
 all('[data-view]').forEach((b,i)=>b.setAttribute('aria-pressed',i===tab))
 $('.drawing').hidden=tab===1||tab===3
 $('.price').hidden=tab!==3
 $('canvas').hidden=tab!==1
 $('.sstage').classList.toggle('darkStage',tab===1?night:tab===0&&!m.board)
 if(tab===1){
   view??=studio($('canvas'));if(dirty)view.show(d,m,night);else view.fit()
   dirty=false
 }else{
   try{$('.drawing').innerHTML=artwork(d,m,tab===2)}catch(e){$('.drawing').textContent=e.message;info(e.message,true)}
   $('.price').innerHTML=quote()
 }
 $('.scaption').innerHTML=[
 '拖动文字调整位置 · 实际主字高 '+m.actual.toFixed(1)+' mm',
 '<button id="lightSwitch">'+(night?'切换日间':'夜间发光示意')+'</button> 拖动旋转 · 滚轮缩放',
 '蓝线为底板和底座，橙线为字面。刀缝 '+d.kerf+' mm · '+(m.panel.holes.length?'4 孔 Ø'+d.hole+'，孔心距边 '+d.inset+' mm':'无安装孔')+'。请按图层复核。','修改右侧单价、损耗和数量，合计同步更新。'][tab]
 if(tab===1)$('#lightSwitch').onclick=()=>{night=!night;dirty=true;render()}
 $('.ssummary').innerHTML=[['版面尺寸',d.w+' × '+d.h+' mm'],['字面面积',m.face.toFixed(4)+' ㎡'],['围边长度',m.edge.toFixed(2)+' m'],['预估合计',money(m.total)]].map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('')
}
async function download(){
 const format=$('#sformat').value
 if(!m)return
 if(m.conflict&&['cut','dxf','step','sculta','parts','dims'].includes(format))return info('请先解决轮廓越界或孔位冲突。',true)
 try{
  $('#sdownload').disabled=true
  if(format==='pdf'){
   $('.drawing').innerHTML=artwork(d,m);$('.price').innerHTML=quote()
   window.print();render();return
  }
  let data
  if(format==='glb'){
    view??=studio($('canvas'));view.show(d,m,night);data=await view.glb()
  }else if(format==='step')data=await step(d,m,engine)
  else if(format==='sculta')data=signScript(d,m)
  else if(format==='dxf')data=dxf(d,m)
  else if(format==='parts'){
   const files={'face.svg':strToU8(artwork(d,{...m,board:false,foot:null},true)),'layers.dxf':strToU8(dxf(d,m))}
   if(m.board)files['panel.svg']=strToU8(artwork(d,{...m,ink:[],foot:null},true))
   if(m.foot){
    const {w,h}=m.foot,k=d.kerf
    files['base.svg']=strToU8('<svg xmlns="http://www.w3.org/2000/svg" width="'+(w+k)+'mm" height="'+(h+k)+'mm" viewBox="0 0 '+(w+k)+' '+(h+k)+'"><rect width="'+(w+k)+'" height="'+(h+k)+'" fill="none" stroke="black" stroke-width="0.1"/></svg>')
   }
   files['sizes.txt']=strToU8('mm · 名义尺寸 '+d.w+' × '+d.h+' · 板厚 '+d.depth+' · 字面凸起 '+d.rise+' · 刀缝 '+d.kerf+' · 叠放图层请分开加工，勿重复补偿。')
   data=zipSync(files)
  }else if(format==='dims'){
   const {w,h}=d,p=Math.max(w,h)*.12,fs=p*.19
   const note=(m.board?d.material+'  '+d.depth+' mm  ':'')+'字厚 '+d.rise+' mm'+(m.panel.holes.length?'  4 × Ø'+d.hole+'  边距 '+d.inset+' mm':'')
   const width=Math.max(w+2*p,25*fs)
   data='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'mm" height="'+(h+p*2)+'mm" viewBox="'+(-(width-w)/2)+' '+(-p)+' '+width+' '+(h+p*2)+'"><rect x="'+(-(width-w)/2)+'" y="'+(-p)+'" width="100%" height="100%" fill="white"/>'+artwork(d,m).replace(/^<svg[^>]*>/,'').replace('</svg>','')+
    '<g fill="none" stroke="#202636" stroke-width="'+(fs*.04)+'"><path d="M0 0v-'+p*.58+' M'+w+' 0v-'+p*.58+' M0 '+(-p*.4)+'H'+w+' M0 0h-'+p*.58+' M0 '+h+'h-'+p*.58+' M'+(-p*.4)+' 0V'+h+'"/></g><g text-anchor="middle" font-family="sans-serif" font-size="'+fs+'"><text x="'+w/2+'" y="'+(-p*.56)+'">'+w+' mm</text><text transform="translate('+(-p*.55)+' '+(h/2)+') rotate(-90)">'+h+' mm</text><text x="'+w/2+'" y="'+(h+p*.5)+'">'+note+'</text></g></svg>'
  }else if(format==='csv'){
    const rows=[['项目','用量/套','单位','单价','金额/套'],...m.rows.map(([k,q,v,u])=>[k,q.toFixed(5),u,v,(q*v).toFixed(2)]),['材料损耗%',d.waste],['成本/套',m.cost.toFixed(2)],['加价%',d.markup],['数量',d.qty],['未税估算合计',m.total.toFixed(2)]]
    data='\ufeff'+rows.map(a=>a.join(',')).join('\r\n')
  }else data=artwork(d,m,format==='cut')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}))
  a.download=d.type+(format==='cut'?'-加工.svg':format==='dims'?'-尺寸.svg':format==='parts'?'-拆件.zip':'.'+format);a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }catch(err){info('导出失败，请检查轮廓或简化字体。'+err.message.slice(0,110),true)}
 finally{$('#sdownload').disabled=!m}
}
async function ask(e){
 e.preventDefault()
 let key
 document.dispatchEvent(new CustomEvent('editor-access',{detail:{connect(token,open){key=token;if(!key)open()}}}))
 if(!key)return
 const prompt=$('.sask input').value.trim()
 if(!prompt||/sk-[a-zA-Z0-9_-]{15,}/.test(prompt))return info('请输入设计要求，请勿填写密钥。',true)
 const rev=revision
 cancel=new AbortController()
 const button=$('.sask .primary');button.disabled=true
 info('正在解析标识需求…')
 try{
  const allowed=Object.keys(spec).filter(k=>k!=='kerf'&&!sections[2][1].split(' ').includes(k))
  const context=Object.fromEntries(['type',...allowed].map(k=>[k,d[k]]))
  const res=await fetch('https://api.deepseek.com/chat/completions',{method:'POST',credentials:'omit',redirect:'error',signal:AbortSignal.any([cancel.signal,AbortSignal.timeout(45000)]),headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({model:'deepseek-flash',thinking:{type:'disabled'},response_format:{type:'json_object'},max_tokens:800,messages:[
    {role:'system',content:'标识设计助手。只返回 json 对象，输出要改的字段。type 可选 '+presets.map(p=>p[0]).join('、')+'。尺寸毫米，w宽 h高 depth板厚 rise字凸起 height字高上限 spacing字间距 radius圆角 hole孔直径 inset孔心边距 x y文字中心偏移。text主标题 sub副标题 bg底色 fg字色用#RRGGBB。arrow是无左右上下之一。material可选'+Object.keys(rates).join('、')+'。不明确的值保留。不要回答无关问题。'},
    {role:'user',content:JSON.stringify({context,prompt})}]})})
  if(!res.ok)throw Error('DeepSeek HTTP '+res.status+'，请检查临时密钥和余额。')
  const patch=JSON.parse((await res.json()).choices[0].message.content)
  if(rev!==revision)throw Error('设计已修改，未覆盖。')
  const idx=presets.findIndex(p=>p[0]===patch.type)
  const next=idx>=0&&patch.type!==d.type?template(idx):{...d}
  for(const k of allowed){
    if(!(k in patch))continue
    const [label,kind,max]=spec[k],v=patch[k]
    const ok=Array.isArray(kind)?kind.includes(v):typeof kind==='number'?Number.isFinite(v)&&v>=kind&&v<=max:typeof v==='string'&&(kind==='color'?/^#[0-9a-f]{6}$/i.test(v):v.length<=48)
    if(!ok)throw Error(label+'超出编辑范围。')
    next[k]=typeof kind==='number'?Math.round(v*10)/10:v
  }
  if(next.material!==d.material)next.panelRate=rates[next.material]
  if(next.material==='无底板')next.depth=0
  const useLogo=patch.arrow&&patch.arrow!=='无'?null:logo
  layout(next,font,baseFont,useLogo)
  d=next;logo=useLogo;sync();refresh()
 }catch(err){info('未应用设计。'+err.message,true)}
 finally{button.disabled=false;cancel=null}
}
export async function startSigns(sculta){
 engine=sculta
 if(font)return
 mount()
 $('#sdownload').disabled=true
 info('正在载入中文轮廓字体…')
 baseFont=font=ot.parse(await (await fetch(fontUrl)).arrayBuffer())
 reset(0)
 suite(baseFont,item=>{d={...item.d};font=baseFont;logo=item.icon;sync();refresh();location.hash='#signs';switchTab(0)})
}
