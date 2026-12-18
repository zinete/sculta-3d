import tracer from 'imagetracerjs'

// Quantize once, then fit closed curves for each connected region.
self.onmessage=({data:{pixels,n,detail}})=>{
 try{
 const {width:W,height:H}=pixels
 // Seed with frequent, well separated colors so small lettering survives.
 const hist=new Map()
 for(let j=0;j<pixels.data.length;j+=4){
   const r=pixels.data[j],g=pixels.data[j+1],b=pixels.data[j+2]
   const id=(r>>4)*256+(g>>4)*16+(b>>4)
   if(!hist.has(id))hist.set(id,{r,g,b,a:255,count:0})
   hist.get(id).count++
 }
 const pal=[],bins=[...hist.values()]
 while(pal.length<n&&bins.length){
   const score=c=>Math.sqrt(c.count)*(pal.length?Math.min(...pal.map(p=>(c.r-p.r)**2+(c.g-p.g)**2+(c.b-p.b)**2)):1)
   const best=bins.reduce((a,b)=>score(a)>score(b)?a:b)
   bins.splice(bins.indexOf(best),1);pal.push(best)
 }
 const d=tracer.imagedataToTracedata(pixels,{pal,numberofcolors:n,colorsampling:2,colorquantcycles:5,mincolorratio:0,pathomit:detail?5:18,ltres:detail ? .4 : 1,qtres:detail ? .5 : 1.5,rightangleenhance:true})
 const hex=c=>'#'+[c.r,c.g,c.b].map(v=>Math.round(v).toString(16).padStart(2,'0')).join('')
 const colors=d.palette.map(hex)
 const objects=[]
 d.layers.forEach((group,i)=>group.forEach(p=>{
  if(p.isholepath||!p.segments.length)return
  const [x,y,r,b]=p.boundingbox,w=r-x,h=b-y
  if(w<=0||h<=0)return
  const pt=(u,v)=>+(100*(u-x)/w).toFixed(3)+' '+ +(100*(v-y)/h).toFixed(3)
  function contour(o){
   const s=o.segments
   if(!s.length)return ''
   return 'M'+pt(s[0].x1,s[0].y1)+s.map(t=>t.type==='Q'?'Q'+pt(t.x2,t.y2)+' '+pt(t.x3,t.y3):'L'+pt(t.x2,t.y2)).join('')+'Z'
  }
  objects.push({area:w*h,kind:'path',color:colors[i],x:50*(x+r)/W,y:50*(y+b)/H,w:100*w/W,h:100*h/H,path:contour(p)+p.holechildren.map(k=>contour(group[k])).join('')})
 }))
 objects.sort((a,b)=>b.area-a.area)
 const bg=objects[0]
 if(!bg)throw Error('未找到轮廓')
 // A solid underlay keeps the board intact when foreground objects move.
 const base={kind:'box',color:bg.color,x:50,y:50,w:100,h:100,name:'背景'}
 const parts=objects.filter(o=>o!==bg||o.area<W*H*.92).filter(o=>o.color!==bg.color||o.area<W*H*.85)
 const result=[base]
 let size=0
 for(const o of parts){
   if(result.length>=256||size+o.path.length>260000)break
   size+=o.path.length
   result.push({...o,name:'轮廓 '+result.length})
 }
 self.postMessage({result,colors,skipped:parts.length-result.length+1})
 }catch{self.postMessage({error:'描摹失败，请缩小选区或降低颜色数。'})}
}