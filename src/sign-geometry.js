import C from 'clipper-lib'
import * as T from 'three'
import {SVGLoader} from 'three/addons/loaders/SVGLoader.js'
export const presets=[
 ['导视标牌','住院部','Inpatient Department',1200,400,12,4,32,10,'#1057ab','#ffffff','右'],
 ['发光字','星辰科技','',3400,1000,0,80,0,0,'#20242a','#ffca52','无'],
 ['门头招牌','山野咖啡','MOUNTAIN COFFEE',4000,950,100,60,0,0,'#154439','#fff5cf','无'],
 ['精神堡垒','云谷','YUNGU PARK',1150,3600,240,40,12,0,'#263849','#f7c953','上'],
 ['亚克力台牌','服务台','Reception',300,130,6,2,8,0,'#cde9ee','#123755','无'],
 ['企业文化墙','向新而行','DESIGN FOR TOMORROW',5000,2000,18,28,0,0,'#e9e9e2','#b43b20','无']
]
export function template(i){
 const [type,text,sub,w,h,depth,rise,radius,hole,bg,fg,arrow]=presets[i]
 return {kerf:0,type,text,sub,w,h,depth,rise,radius,hole,bg,fg,arrow,inset:Math.round(Math.min(w,h)*.08),height:Math.round(i===3?w*.28:h*(i===1?.8:.39)),spacing:0,x:0,y:0,material:['铝板','无底板','铝塑板','不锈钢','亚克力','PVC'][i],panelRate:[240,0,160,520,220,120][i],faceRate:360,edgeRate:26,labor:120,qty:1,waste:10,markup:25}
}
const round=x=>+x.toFixed(4)
const pts=(a)=>a.map(([x,y])=>new T.Vector2(x,y))
const area=a=>Math.abs(T.ShapeUtils.area(pts(a)))
const length=a=>a.reduce((sum,[x,y],i)=>sum+Math.hypot(x-a[(i+1)%a.length][0],y-a[(i+1)%a.length][1]),0)
const close=a=>a.filter(([x,y],i)=>Math.hypot(x-a[(i+1)%a.length][0],y-a[(i+1)%a.length][1])>.00001)
function inside([x,y],poly){
 let hit=false
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const [a,b]=poly[i],[c,d]=poly[j]
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit
 }
 return hit
}
function groups(loops){
 const input=loops.map(a=>a.map(([x,y])=>({X:Math.round(x*10000),Y:Math.round(y*10000)})))
 const c=new C.Clipper()
 c.StrictlySimple=true
 c.AddPaths(input,C.PolyType.ptSubject,true)
 const merged=[]
 c.Execute(C.ClipType.ctUnion,merged,C.PolyFillType.pftNonZero,C.PolyFillType.pftNonZero)
 loops=C.Clipper.CleanPolygons(merged,5).map(a=>a.map(p=>[p.X/10000,p.Y/10000]))
 const nodes=loops.map(close).filter(a=>a.length>2&&area(a)>.000001).sort((a,b)=>area(b)-area(a))
 const done=[],out=[]
 for(const loop of nodes){
  const parent=done.find(g=>inside(loop[0],g.outer))
  const hole=parent&&!parent.hole
  const node={outer:loop,holes:[],hole}
  if(hole)parent.holes.push(loop)
  else out.push(node)
  done.unshift(node)
 }
 return out
}
export function logoPaths(xml){
 if(xml.length>300000||/<\s*(?:script|image|use|foreignObject|style|text|!DOCTYPE)\b|url\s*\(/i.test(xml))throw Error('请使用已转曲、无外部引用的纯路径 SVG。')
 const paths=new SVGLoader().parse(xml).paths
 const loops=paths.flatMap(p=>p.subPaths.map(s=>s.getPoints(12).map(v=>v.toArray())))
 if(!loops.length||loops.flat().length>6000)throw Error('Logo 需有闭合填充路径，最多 6000 个采样点。')
 return loops
}
function fontPaths(text,font,latin,gap){
 let at=0
 const loops=[]
 for(const ch of text){
  const f=font.hasChar(ch)&&font.charToGlyphIndex(ch)?font:latin
  if(!f.charToGlyphIndex(ch))throw Error('字体缺少字符「'+ch+'」，请导入包含该字的字体。')
  const glyph=f.charToGlyph(ch),path=new T.ShapePath()
  for(const c of glyph.getPath(at,0,100).commands){
   if(c.type==='M')path.moveTo(c.x,c.y)
   if(c.type==='L')path.lineTo(c.x,c.y)
   if(c.type==='Q')path.quadraticCurveTo(c.x1,c.y1,c.x,c.y)
   if(c.type==='C')path.bezierCurveTo(c.x1,c.y1,c.x2,c.y2,c.x,c.y)
  }
  loops.push(...path.subPaths.map(p=>p.getPoints(8).map(v=>v.toArray())))
  at+=glyph.advanceWidth*100/f.unitsPerEm+gap
 }
 return loops
}
function rect(w,h,r){
 if(!r)return [[0,0],[w,0],[w,h],[0,h]]
 return close([[w-r,r],[w-r,h-r],[r,h-r],[r,r]].flatMap(([x,y],i)=>Array.from({length:25},(_,j)=>{
  const a=(i-1+j/24)*Math.PI/2
  return [x+r*Math.cos(a),y+r*Math.sin(a)]
 })))
}
function circle(x,y,r){return Array.from({length:96},(_,i)=>[x+r*Math.cos(i*Math.PI/48),y+r*Math.sin(i*Math.PI/48)])}
export function layout(d,font,latin,logo){
 const {w,h,radius:r,hole,inset}=d
 if(!d.text.trim()&&!logo)throw Error('请输入主标题或导入 Logo。')
 if(r>Math.min(w,h)/2)throw Error('圆角半径不能超过短边的一半。')
 const board=d.material!=='无底板',holes=[]
 if(board&&hole){
  if(inset<=hole/2||inset*2+hole>=Math.min(w,h)||Math.SQRT2*Math.max(0,r-inset)+hole/2>=Math.max(r,inset))throw Error('安装孔离边缘太近或相互重叠，请调整孔距。')
  for(const x of [inset,w-inset])for(const y of [inset,h-inset])holes.push(circle(x,y,hole/2))
 }
 const panel={outer:rect(w,h,r),holes}
 const ink=[]
 let actual=0
 function place(paths,cx,cy,maxW,maxH,layer){
  const points=paths.flat()
  if(!points.length)return 0
  if(points.length>48000)throw Error('路径过于复杂，请简化字体或图标。')
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
  const x=Math.min(...xs),y=Math.min(...ys),bw=Math.max(...xs)-x,bh=Math.max(...ys)-y
  if(!bw||!bh)throw Error('轮廓尺寸无效。')
  const k=Math.min(maxW/bw,maxH/bh)
  const loops=paths.map(a=>a.map(([u,v])=>[round(cx+(u-x-bw/2)*k),round(cy+(v-y-bh/2)*k)]))
  ink.push(...groups(loops).map(g=>({...g,layer})))
  return bh*k
 }
 const tall=h>w*1.4,sign=logo||d.arrow!=='无',side=Math.min(w,h)*.48
 const iconX=tall?w/2:side*.92,iconY=tall?h*.19:h/2
 if(sign){
  const theta=['右','下','左','上'].indexOf(d.arrow)*Math.PI/2
  const arrow=[[0,36],[50,36],[30,16],[46,0],[96,50],[46,100],[30,84],[50,64],[0,64]].map(([x,y])=>[x*Math.cos(theta)-y*Math.sin(theta),x*Math.sin(theta)+y*Math.cos(theta)])
  place(logo||[arrow],d.text?iconX:w/2,d.text?iconY:h/2,Math.min(side,w*.38),side,'ICON')
 }
 const reserve=sign&&!tall?Math.min(side*1.65,w*.48):0
 const cx=(w+reserve)/2+d.x,cy=h*(tall&&sign?.54:.5)+d.y
 const maxW=(w-reserve)*.88
 const lines=tall?[...d.text.trim()]:[d.text]
 const size=Math.min(d.height,h*(d.sub?.60:.89)/Math.max(1,lines.length*1.14-.14))
 const lineHeight=size*1.14
 const offset=d.sub?Math.min(size*.26,h*.11):0
 lines.forEach((line,i)=>{
  if(line.trim())actual=place(fontPaths(line,font,latin,d.spacing*100/size),cx,cy-offset+(i-(lines.length-1)/2)*lineHeight,maxW,size,'TITLE')
 })
 if(d.sub.trim())place(fontPaths(d.sub,font,latin,0),cx,cy+lineHeight*lines.length/2+offset*.48,maxW,Math.min(size*.28,h*.16),'SUB')
 if(!ink.length)throw Error('没有可用的封闭轮廓。')
 const conflict=ink.some(g=>g.outer.some(([x,y])=>x<0||x>w||y<0||y>h||board&&(!inside([x,y],panel.outer)||holes.some(a=>inside([x,y],a)))))
 const base=d.type==='精神堡垒'||d.type==='亚克力台牌'
 const foot=base?{w:w*1.12,h:Math.max(w*.26,d.depth*1.6),t:Math.max(5,d.depth*.22)}:null
 const face=ink.reduce((v,g)=>v+area(g.outer)-g.holes.reduce((a,b)=>a+area(b),0),0)/1e6
 const edge=ink.reduce((v,g)=>v+[g.outer,...g.holes].reduce((a,b)=>a+length(b),0),0)/1000
 const back=((board?w*h-(4-Math.PI)*r*r-holes.length*Math.PI*(hole/2)**2:0)+(foot?foot.w*foot.h:0))/1e6
 const rows=[['底板与底座',back,d.panelRate,'㎡'],['字面与图形',face,d.faceRate,'㎡'],['内外围边',edge,d.edgeRate,'m'],['制作与安装',1,d.labor,'套']]
 const cost=(back*d.panelRate+face*d.faceRate+edge*d.edgeRate)*(1+d.waste/100)+d.labor
 return {board,panel,foot,ink,actual,conflict,face,edge,back,rows,cost,total:cost*(1+d.markup/100)*d.qty}
}
export const pathData=g=>[g.outer,...g.holes].map(a=>'M'+a.map(p=>p.map(round).join(',')).join('L')+'Z').join('')
function compensate(d,m){
 if(!d.kerf)return m
 const k=d.kerf/2
 if(m.panel.holes.length&&d.hole<=d.kerf)throw Error('刀缝不能大于或等于孔径。')
 function offset(loop,delta){
  const path=loop.map(([x,y])=>({X:Math.round(x*10000),Y:Math.round(y*10000)}))
  const tool=new C.ClipperOffset(2,50),out=[]
  tool.AddPath(path,C.JoinType.jtRound,C.EndType.etClosedPolygon)
  tool.Execute(out,delta*10000)
  if(out.length!==1||out[0].length<3)throw Error('补偿后细节消失或分裂，请减小刀缝。')
  return out[0].map(p=>[p.X/10000,p.Y/10000])
 }
 const group=g=>({...g,outer:offset(g.outer,k),holes:g.holes.map(a=>offset(a,-k))})
 const panel=group(m.panel)
 panel.holes=m.panel.holes.map(a=>circle(a[0][0]-d.hole/2,a[0][1],d.hole/2-k))
 return {...m,panel,ink:m.ink.map(group),foot:m.foot?{...m.foot,w:m.foot.w+d.kerf,h:m.foot.h+d.kerf}:null}
}
export function artwork(d,m,cut=false){
 if(cut)m=compensate(d,m)
 const {w,h}=d
 const draw=(g,col,id)=>'<path id="'+id+'" d="'+pathData(g)+'" fill-rule="evenodd" '+(cut?'fill="none" stroke="'+col+'" stroke-width="0.1"':'fill="'+col+'"')+'/>'
 const foot=m.foot&&cut?m.foot:null
 const pad=cut?d.kerf/2:0,width=Math.max(foot?.w||0,w)+2*pad,height=(foot?h+20+foot.h:h)+2*pad
 const bottom=foot?'<g transform="translate(0 '+(h+20)+')">'+draw({outer:rect(foot.w,foot.h,0),holes:[]},'#2563aa','BASE')+'</g>':''
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'mm" height="'+height+'mm" viewBox="'+(-pad)+' '+(-pad)+' '+width+' '+height+'">'+(m.board?draw(m.panel,cut?'#2563aa':d.bg,'PANEL'):'')+m.ink.map((g,i)=>draw(g,cut?'#dc441f':d.fg,g.layer+i)).join('')+bottom+'</svg>'
}
export function dxf(d,m){
 m=compensate(d,m)
 const a=[0,'SECTION',2,'HEADER',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES']
 const poly=(name,p)=>{a.push(0,'POLYLINE',8,name,66,1,70,1,10,0,20,0,30,0);for(const [x,y] of p)a.push(0,'VERTEX',8,name,10,round(x),20,round(d.h-y),30,0);a.push(0,'SEQEND',8,name)}
 if(m.board){poly('PANEL',m.panel.outer);for(const p of m.panel.holes)a.push(0,'CIRCLE',8,'DRILL',10,round(p[0][0]-(d.hole-d.kerf)/2),20,round(d.h-p[0][1]),40,round((d.hole-d.kerf)/2))}
 for(const g of m.ink)for(const p of [g.outer,...g.holes])poly(g.layer,p)
 if(m.foot)poly('BASE',rect(m.foot.w,m.foot.h,0).map(([x,y])=>[x,y+d.h+20]))
 return [...a,0,'ENDSEC',0,'EOF',''].join('\r\n')
}
