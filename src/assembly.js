// Scene parts are named by finish and function. All dimensions are in mm.
const n=x=>+x.toFixed(4)
const xyz=pt=>pt.map(n).join(',')
export const palette=['#ff782c','#bcc6d2','#454d56','#4286df','#48ad97','#d8ae6a','#d72530','#161a20','#f5f6fa','#274560','#ffcc33','#8354b6']
const rubber=7,silver=1,carbon=2,glass=9,white=8
export const rgbFor=hex=>hex.slice(1).match(/../g).map(x=>+(parseInt(x,16)/255).toFixed(3))
export const partColor=name=>palette[Number(name.split('_')[1])]
const box=(size,r=0)=>'box('+xyz(size)+')'+(r?' | bevel(vertical,'+r+',segs=4)':'')
const cyl=(radius,h,segments=40)=>'cyl('+n(radius)+','+n(h)+',segs='+segments+')'
const revolve=pts=>'revolve(['+[...pts,pts[0]].map(p=>'('+xyz(p)+')').join(',')+'],segs=48)'
const pos=p=>' | move('+xyz(p)+')'
const rot=p=>' | rot('+xyz(p)+')'

export function assembly(scale=[100,100,100]){
  const lines=['units("mm")','# Export the complete assembly with --scene']
  function part(name,geo,color,metal=.4,rough=.36){
    const finish='mat("m'+color+'_'+Math.round(metal*100)+'", color=('+rgbFor(palette[color])+'), metallic='+metal+', roughness='+rough+')'
    const transform=scale.every(x=>x===100)?'':' | scale('+scale.map(v=>v+'/100').join(',')+')'
    lines.push('p_'+color+'_'+name+' = '+geo+transform+'\n  | '+finish+' | smooth(32)')
  }
  return {part,code:()=>lines.join('\n')}
}

// Local wheel axle is Y. The outboard face follows the sign of its Y coordinate.
export function wheel(part,name,[x,y,z],[radius,width,spokes],rim=silver){
  const r=radius,b=width/2,lip=r*.65,side=y<0?-1:1
  const put=(id,geo,offset,color,metal=.45,rough=.32)=>
    part(name+'_'+id,geo+rot([-90*side,0,0])+pos([x,y+side*offset,z]),color,metal,rough)
  const profile=[[lip,-b],[r*.89,-b],[r*.97,-b*.90],[r,-b*.75]]
  for(const t of [-.48,0,.48]){
    profile.push([r,b*(t-.07)],[r*.964,b*(t-.045)],[r*.964,b*(t+.045)],[r,b*(t+.07)])
  }
  profile.push([r,b*.75],[r*.97,b*.90],[r*.89,b],[lip,b])
  put('tire',revolve(profile),0,rubber,.02,.78)
  put('rim',revolve([[lip*.86,-b],[lip,-b],[lip,b],[lip*.95,b+.42],[lip*.86,b+.42]]),0,rim,.72,.23)
  put('brake',cyl(lip*.855,b*.32),b*.2,carbon,.6)
  put('hub',cyl(lip*.31,b*.95),b*.56,rim,.72)
  put('bolt',cyl(lip*.17,.75,6),b*1.04+.32,carbon)
  for(let i=0;i<spokes;i++){
    const spoke=box([lip*.70,lip*.178,b*.29],n(lip*.045))+pos([lip*.55,0,0])+rot([0,0,i*360/spokes])
    put('spoke'+i,spoke,b*.84,rim,.72,.25)
  }
  put('sidewall',revolve([[r*.745,-.09],[r*.765,-.09],[r*.765,.09],[r*.745,.09]]),b,carbon,.08,.68)
}

// Loft along the X axis, using bevelled transverse sections [x, half-width, bottom, roof].
function shell(sections){
  return 'loft(['+sections.map(([x,w,lo,hi])=>{
    const d=hi-lo
    const points=[[-hi,-w*.67],[-hi+.22*d,-w*.94],[-hi+.45*d,-w],[-lo-.2*d,-w],[-lo,-w*.8],[-lo,w*.8],[-lo-.2*d,w],[-hi+.45*d,w],[-hi+.22*d,w*.94],[-hi,w*.67]]
    return '('+x+',['+points.map(p=>'('+xyz(p)+')').join(',')+'])'
  }).join(',')+']) | rot(0,90,0)'
}
export const racer={
  id:'racer',title:'迷你四驱车',feature:'多零件装配',color:0,
  params:[['轮胎直径',26,36,32],['轮胎宽度',10,20,15],['轮毂辐条',3,10,5,'根'],['尾翼高度',39,54,46]],
  about:'四个轮胎沿横轴安装，胎面、轮圈、辐条和轴心分别建模。支持调整胎宽、辐条与尾翼。GLB 保留分件与颜色。这是外观装配模型，未设计电机或传动机构。',
  scene([diameter,width,count,h],paint){
    const a=assembly(),p=a.part,r=diameter/2
    const offset=r-16+(this.tune?.lift||0)
    const rim=this.tune?.rim??silver
    const accent=this.tune?.accent??white
    const wb=this.tune?.wheelbase??84
    const base=(name,shape,color,metal,rough)=>p(name,shape+pos([0,0,offset]),color,metal,rough)
    base('floor',box([136,45,5],6)+pos([0,0,7]),rubber)
    base('hull',shell([[-69,12,8,13],[-53,17,8,18],[-24,21,8,24],[8,23,8,27],[40,21,8,25],[62,17,8,18]]),paint)
    base('nose',shell([[-68,7,12,14],[-26,11,16,26],[-12,14,18,27]]),paint)
    base('stripe',box([45,4,.38])+rot([0,-15.94,0])+pos([-47,0,20.18]),accent)
    base('cockpit',shell([[-26,7,21,25],[-13,13,22,34],[0,15,22,39],[14,14,22,39],[30,11,22,31],[41,7,20,24]]),glass,.48,.13)
    base('scoop',shell([[11,6,36,40],[16,7,34,40],[44,6,20,25]]),paint)
    base('intake',box([1,9,2.1])+pos([10.75,0,38.4]),rubber)
    for(const direction of [-1,1]){
      const label=direction<0?'front':'back'
      p(label+'Axle',cyl(2.1,56+width)+rot([90,0,0])+pos([direction*wb/2,0,r]),carbon)
      base(label+'Bumper',box([11,90,3],3)+pos([direction*70,0,7]),rubber)
      for(const side of [-1,1]){
        const id=label+(side<0?'L':'R')
        wheel(p,id,[direction*wb/2,side*(25+width/2),r],[r,width,count],rim)
        const roller=(id2,geo,z,col)=>base(id+id2,geo+pos([70*direction,side*43,z]),col)
        roller('Ring',cyl(6.5,3.5),10.3,carbon)
        roller('Disc',cyl(5.2,.8),12.45,paint)
        roller('Nut',cyl(2.2,2,6),13.4,silver)
      }
    }
    for(const s of [-1,1]){
      const id=s<0?'left':'right'
      base(id+'Skirt',box([39,17,5],3)+pos([0,s*26,9]),rubber)
      base(id+'Pod',shell([[-19,6,10,14],[-11,8,10,23],[10,8,10,24],[19,6,10,15]])+pos([0,s*24,0]),paint)
      for(let i=0;i<3;i++)base(id+'Vent'+i,box([3,8,.8],.8)+rot([0,-2.73,12*s])+pos([-5+6*i,s*24,23.45+.285*i]),rubber)
      base(id+'Livery',box([26,1.3,3])+pos([0,s*31.8,15]),accent)
      base(id+'Blade',box([9,24,3],2)+rot([0,-14,0])+pos([-68,s*21,11.4]),paint)
      if(this.tune?.lights!==false)base(id+'Light',box([1.4,11,2.3])+pos([-72.4,s*21,10.7]),white,.1,.18)
      base(id+'Strut',box([5,3,h-15])+pos([53,s*13,(h+15)/2]),carbon)
      base(id+'Endplate',box([23,2.2,10],.75)+rot([0,-8,0])+pos([56,s*35,h]),paint)
      base(id+'Lamp',box([2,11,3])+pos([61.5,s*9,14]),6)
    }
    base('spoiler',box([20,70,3],1.5)+rot([0,-8,0])+pos([56,0,h]),paint)
    base('flap',box([4,69,2],.8)+rot([0,-8,0])+pos([64,0,h+2.3]),rubber)
    base('wingStripe',box([3,66,.42])+rot([0,-8,0])+pos([51,0,h+1.02]),accent)
    return a.code()
  }
}
