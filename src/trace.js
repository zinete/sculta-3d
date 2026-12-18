import Worker from './trace-worker.js?worker&inline'
export function tracePanel(root,source,apply){
 const $=s=>root.querySelector(s)
 $('#uploadRef').insertAdjacentHTML('afterend','<button id="traceOpen">截图转矢量 · 本地描摹</button><small>支持 Ctrl+V 粘贴截图，无需 Key</small>')
 root.insertAdjacentHTML('beforeend',`<dialog id="traceDialog"><h2>框选招牌或保留全图</h2>
 <div id="cropView"><img alt="拖动框选"><div></div></div>
 <div class="vrow"><label>颜色数 <select id="tc">${[2,3,4,5,6,8,12].map(n=>'<option '+(n===4?'selected':'')+'>'+n+'</option>').join('')}</select></label>
 <select id="td"><option value="1">保留细节</option><option value="0">简化轮廓</option></select>
 <label><input type="checkbox" id="autoTrace" checked> 自动回放</label><button id="whole">全图</button></div>
 <p id="traceInfo">照片建议框选正面标牌。透明区域按白底处理。</p>
 <div class="vrow"><button id="tcancel">取消</button><button id="tgo" class="primary">开始描摹</button></div></dialog>`)
 const dlg=$('#traceDialog'),img=$('#cropView img'),rect=$('#cropView div'),go=$('#tgo')
 let box,origin,job
 function update(x=0,y=0,w=1,h=1){
  box={x,y,w,h}
  Object.assign(rect.style,{left:x*100+'%',top:y*100+'%',width:w*100+'%',height:h*100+'%'})
 }
 const point=e=>{const r=img.getBoundingClientRect(),unit=v=>Math.max(0,Math.min(1,v));return [unit((e.clientX-r.left)/r.width),unit((e.clientY-r.top)/r.height)]}
 img.ondragstart=()=>false
 img.onpointerdown=e=>{img.setPointerCapture(e.pointerId);origin=point(e)}
 img.onpointermove=e=>{
  if(!origin)return
  const [x,y]=point(e),[a,b]=origin
  update(Math.min(x,a),Math.min(y,b),Math.abs(x-a),Math.abs(y-b))
 }
 img.onpointerup=img.onpointercancel=()=>{origin=null}
 $('#whole').onclick=()=>update()
 $('#tcancel').onclick=()=>dlg.close()
 dlg.onclose=()=>{job?.terminate();job=null;go.disabled=false}
 $('#traceOpen').onclick=()=>{img.src=source();update();$('#traceInfo').textContent='拖动框选。深底浅字招牌建议选 2 色，透明区域按白底处理。';dlg.showModal()}
 go.onclick=async()=>{
  go.disabled=true
  const fail=msg=>{go.disabled=false;job?.terminate();$('#traceInfo').textContent=msg}
  try{
   await img.decode()
   const {x,y,w,h}=box,W=img.naturalWidth,H=img.naturalHeight
   if(Math.min(w*W,h*H)<6)return fail('选区过小，请重新框选。')
   const c=document.createElement('canvas'),ctx=c.getContext('2d'),k=Math.min(1,1280/Math.max(w*W,h*H))
   c.width=Math.round(w*W*k);c.height=Math.round(h*H*k)
   ctx.drawImage(img,x*W,y*H,w*W,h*H,0,0,c.width,c.height)
   const pixels=ctx.getImageData(0,0,c.width,c.height)
   $('#traceInfo').textContent='正在本地提取轮廓…'
   job=new Worker()
   job.onerror=()=>fail('无法启动描摹，请重新选择图片。')
   job.onmessage=({data})=>{
    if(data.error)return fail(data.error)
    try{apply(data,c.toDataURL('image/jpeg',.95),c.height/c.width);dlg.close()}
    catch(e){fail(e.message)}
   }
   job.postMessage({pixels,n:+$('#tc').value,detail:+$('#td').value},[pixels.data.buffer])
  }catch{fail('图片无法读取。')}
 }
}