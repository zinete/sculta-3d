import ot from 'opentype.js'
import fontUrl from '@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-700-normal.woff?url'
import {SVGLoader} from 'three/addons/loaders/SVGLoader.js'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'

let font
export async function loadFont(){
 if(!font)font=ot.parse(await (await fetch(fontUrl)).arrayBuffer())
}
const sun='#d9ac59',cream='#fff1c8'
export const demo=[
 {name:'底板',kind:'base',color:'#10392c',radius:5},
 {name:'金色边框',kind:'border',color:sun,radius:6},
 {name:'山形标志',kind:'mountain',color:cream,accent:sun,x:22,y:50,w:32,h:75},
 {name:'英文副标',kind:'text',color:cream,text:'MOUNTAIN COFFEE',x:66,y:72,w:49,h:7},
 {name:'主标题',kind:'text',color:cream,text:'山野咖啡',x:66,y:42,w:51,h:37},
 {name:'装饰线',kind:'path',color:sun,x:66,y:83,w:37,h:4,path:'M0 46 L46 46 L46 54 L0 54 Z M48 50 L50 0 L52 50 L50 100 Z M54 46 L100 46 L100 54 L54 54 Z'}
]
export const kinds=['base','border','mountain','text','path','circle','box']
export const colorOk=c=>typeof c==='string'&&/^#[a-f\d]{6}$/i.test(c)
const clamp=(x,lo,hi,def)=>Number.isFinite(x)?Math.min(hi,Math.max(lo,x)):def
export function normalize(r){
 if(!r||!kinds.includes(r.kind)||!colorOk(r.color))throw Error('图层类型或色值无效，请重试。')
 const a={kind:r.kind,name:String(r.name||'图层').slice(0,18),color:r.color,accent:colorOk(r.accent)?r.accent:sun,
 x:clamp(r.x,-50,150,50),y:clamp(r.y,-50,150,50),w:clamp(r.w,.1,150,40),h:clamp(r.h,.1,150,30),
 angle:clamp(r.angle,-360,360,0),radius:clamp(r.radius,0,45,4),opacity:clamp(r.opacity,0,100,100),hidden:!!r.hidden,locked:!!r.locked}
 if(a.kind==='text'){
  a.text=String(r.text||'').trim().slice(0,48)
  if(!a.text||[...a.text].some(c=>!font.charToGlyphIndex(c)))throw Error('文字为空或内置字体不含此字形。')
 }
 if(a.kind==='path'){
  if(typeof r.path!=='string'||r.path.length>300000||!/^M[MLQCZ0-9 ,.+\s-]+Z$/.test(r.path.trim()))throw Error('图形需使用闭合的 M、L、Q、C、Z 路径。')
  a.path=r.path.trim()
  for(const str of a.path.match(/[MLQCZ][^MLQCZ]*/g)){
   const count={M:2,L:2,Q:4,C:6,Z:0}[str[0]],v=str.slice(1).trim()
   const nums=v?v.split(/[\s,]+/).map(Number):[]
   if((count?(!nums.length||nums.length%count):nums.length)||nums.some(x=>!Number.isFinite(x)||Math.abs(x)>300))throw Error('路径坐标错误。')
  }
 }
 return a
}
const edge=(W,H,k,r)=>`M${k+r} ${k} H${W-k-r} Q${W-k-r} ${k+r} ${W-k} ${k+r} V${H-k-r} Q${W-k-r} ${H-k-r} ${W-k-r} ${H-k} H${k+r} Q${k+r} ${H-k-r} ${k} ${H-k-r} V${k+r} Q${k+r} ${k+r} ${k+r} ${k} Z`
const cache=new Map()
function textPath(str,w,h){
 const key=[str,w,h].join('/')
 if(cache.has(key))return cache.get(key)
 const p=font.getPath(str,0,0,100),b=p.getBoundingBox()
 const s=Math.min(w/(b.x2-b.x1),h/(b.y2-b.y1))
 const gap=str.length>1?Math.min(h*.85,Math.max(0,w-(b.x2-b.x1)*s)/(str.length-1)):0
 const paths=[]
 let pos=0
 for(const ch of str){
  const glyph=font.charToGlyph(ch)
  paths.push(glyph.getPath(pos,0,100))
  pos+=100*glyph.advanceWidth/font.unitsPerEm+gap/s
 }
 const shape=gap?paths.flatMap(p=>p.commands):p.commands
 const x=(b.x1+b.x2)/2+(gap?gap*(str.length-1)/(2*s):0),y=(b.y1+b.y2)/2
 const result=new ot.Path()
 result.commands=shape.map(c=>{
   const o={...c}
   for(const k of Object.keys(o))if(k!=='type')o[k]=(o[k]-(k[0]==='x'?x:y))*s
   return o
 })
 if(cache.size>100)cache.clear()
 const d=result.toPathData(3)
 cache.set(key,d)
 return d
}
export function drawLayer(a,i,W,H){
 const w=a.w*W/100,h=a.h*H/100,x=a.x*W/100,y=a.y*H/100
 const path=(d,c=a.color,attr='')=>'<path fill="'+c+'" '+attr+' d="'+d+'"/>'
 const r=a.radius*Math.min(W,H)/100
 let body=''
 if(a.kind==='base')body=path(edge(W,H,0,r))
 else if(a.kind==='border'){
  const t=Math.min(W,H)/100
  for(const [k,d] of [[4,1.1],[6.6,.38]])body+=path(edge(W,H,k*t,r)+' '+edge(W,H,(k+d)*t,r),a.color,'fill-rule="evenodd"')
 }else{
  const fit='translate('+(-w/2)+' '+(-h/2)+') scale('+w/100+' '+h/100+')'
  if(a.kind==='text')body=path(textPath(a.text,w,h))
  if(a.kind==='box')body=path('M0 0H100V100H0Z',a.color,'transform="'+fit+'"')
  if(a.kind==='circle')body=path('M0 50A50 50 0 1 0 100 50A50 50 0 1 0 0 50Z',a.color,'transform="'+fit+'"')
  if(a.kind==='path')body=path(a.path,a.color,'fill-rule="evenodd" transform="'+fit+'"')
  if(a.kind==='mountain'){
   body=path('M33 48 A17 23 0 1 1 67 48 L57 39 50 26 43 39 Z',a.accent)
   for(let j=-8;j<=8;j++){
    const t=j*Math.PI/18
    const ray=(l,o)=>[50+l*Math.sin(t+o),45-l*1.34*Math.cos(t+o)].join(' ')
    body+=path('M'+ray(19,-.018)+' L'+ray(j%2?25:30,0)+' L'+ray(19,.018)+'Z',a.accent)
   }
   body+=path('M0 82 L18 60 26 43 32 52 39 44 50 30 62 48 70 56 77 44 88 69 100 83 83 69 77 51 72 61 85 83 66 61 56 52 51 37 47 51 43 49 34 62 38 52 28 64 26 50 21 67 Z M8 86 L24 72 30 71 40 57 36 71 49 54 45 70 50 65 63 81 51 74 44 80 46 73 29 83 36 72 Z M52 51 L64 61 72 75 63 68 68 80 Z M65 86 L78 81 94 89 78 86 Z')
   body='<g transform="'+fit+'">'+body+'</g>'
  }
  body='<g transform="translate('+x+' '+y+') rotate('+a.angle+')">'+body+'</g>'
 }
 return '<g id="layer-'+i+'" opacity="'+a.opacity/100+'">'+body+'</g>'
}
export function svg(layers,W,H){
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+W+' '+H+'" width="'+W+'mm" height="'+H+'mm">'+layers.map((a,i)=>a.hidden?'':drawLayer(a,i,W,H)).join('')+'</svg>'
}
export async function readPhoto(file){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>16*1024*1024)throw Error('请选择 16 MB 内的 JPG、PNG 或 WebP。')
 const bitmap=await createImageBitmap(file)
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
 const k=Math.min(1,1440/Math.max(bitmap.width,bitmap.height))
 canvas.width=Math.max(1,Math.round(bitmap.width*k));canvas.height=Math.max(1,Math.round(bitmap.height*k))
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close()
 const url=canvas.toDataURL('image/jpeg',.87)
 const data=ctx.getImageData(0,0,canvas.width,canvas.height).data
 const counts=new Map()
 for(let i=0;i<data.length;i+=Math.max(1,Math.floor(data.length/100000))*4){
  const key=[data[i],data[i+1],data[i+2]].map(c=>Math.min(255,Math.round(c/24)*24))
  const code=key.join(',')
  counts.set(code,(counts.get(code)||0)+1)
 }
 const colors=[]
 for(const [code] of [...counts].sort((a,b)=>b[1]-a[1])){
  const c=code.split(',').map(Number)
  if(colors.every(v=>Math.hypot(...v.map((n,j)=>n-c[j]))>74))colors.push(c)
  if(colors.length===5)break
 }
 return {url,colors:colors.map(v=>'#'+v.map(n=>n.toString(16).padStart(2,'0')).join(''))}
}
export function make3d(canvas){
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.01,100),mesh=new T.Group()
 const ctrl=new OrbitControls(camera,canvas)
 const light=new T.DirectionalLight(0xffffff,2)
 light.position.set(-2,4,5)
 scene.add(light,new T.HemisphereLight(0xffffff,0x999999,1.7),mesh)
 const paint=()=>renderer.render(scene,camera)
 ctrl.addEventListener('change',paint)
 function resize(){
   if(!canvas.clientWidth)return
   renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
   camera.aspect=canvas.clientWidth/canvas.clientHeight;camera.updateProjectionMatrix();paint()
 }
 new ResizeObserver(resize).observe(canvas)
 return (layers,w,h)=>{
  for(const m of [...mesh.children]){mesh.remove(m);m.geometry.dispose();m.material.dispose()}
  mesh.scale.set(1/w,-1/w,1/w);mesh.position.set(-.5,h/w/2,0)
  for(const [i,a] of layers.entries()){
   if(a.hidden)continue
   const data=new SVGLoader().parse(svg([a],w,h))
   for(const path of data.paths){
    const shapes=SVGLoader.createShapes(path)
    if(!shapes.length)continue
    const thick=a.kind==='base'?w*.022:w*.004
    const geo=new T.ExtrudeGeometry(shapes,{depth:thick,bevelEnabled:false})
    const obj=new T.Mesh(geo,new T.MeshStandardMaterial({color:path.color,opacity:a.opacity/100,transparent:a.opacity<100,side:T.DoubleSide}))
    obj.position.z=a.kind==='base'?-thick:i*w*.0008
    mesh.add(obj)
   }
  }
  resize();camera.position.set(.32,.17,1).normalize().multiplyScalar(2.4*Math.max(1/camera.aspect,h/w));ctrl.target.set(0,0,0);ctrl.update();paint()
 }
}
