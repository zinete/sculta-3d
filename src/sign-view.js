import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'

export function signScript(d,m){
 const lines=['units("mm")','# Use --scene for the complete sign']
 const points=a=>'['+a.map(([x,y])=>'('+[x-d.w/2,d.h/2-y].map(v=>+v.toFixed(4)).join(',')+')').join(',')+']'
 const mat=hex=>' | mat("ink'+hex.slice(1)+'",color=('+hex.slice(1).match(/../g).map(c=>+(parseInt(c,16)/255).toFixed(4)).join(',')+'))'
 function add(name,g,lo,hi,col){
   lines.push(name+' = extrude2d('+points(g.outer)+','+lo+','+hi+(g.holes.length?',holes=['+g.holes.map(points).join(',')+']':'')+')'+mat(col))
 }
 if(m.board)add('panel',m.panel,-d.depth,0,d.bg)
 m.ink.forEach((g,i)=>add('letter'+i,g,0,d.rise,d.fg))
 if(m.foot)lines.push('base = box('+[m.foot.w,m.foot.t,m.foot.h].join(',')+') | move(0,'+(-(d.h+m.foot.t)/2)+','+(-d.depth/2)+')'+mat(d.bg))
 return lines.join('\n')
}
export async function step(d,m,engine){
 const s=engine.createSession()
 try{
  const code=signScript(d,m)
  if(code.length>800000)throw Error('路径过多，请拆分文字后再导出 STEP。')
  s.eval(code,{strict:true})
  return s.exportSceneBytes('step')
 }finally{s.free()}
}
export function studio(canvas){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
 renderer.setPixelRatio(Math.min(2,devicePixelRatio))
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(32,1,.0001,1000)
 const controls=new OrbitControls(cam,canvas)
 const group=new T.Group()
 group.scale.setScalar(.001)
 const sky=new T.HemisphereLight(0xffffff,0xafc3d9,1.8)
 const sun=new T.DirectionalLight(0xfff9ee,2.5)
 sun.position.set(-3,6,5)
 scene.add(group,sky,sun)
 const render=()=>renderer.render(scene,cam)
 controls.addEventListener('change',render)
 let span,night
 function fit(){
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(!w||!h||!span)return
   cam.aspect=w/h;cam.updateProjectionMatrix()
   renderer.setSize(w,h,false)
   cam.position.set(.38,.17,1).normalize().multiplyScalar(Math.max(span.x/cam.aspect,span.y)*2.44+span.z)
   const distance=cam.position.length()
   cam.near=distance/150;cam.far=distance*24;cam.updateProjectionMatrix()
   controls.minDistance=distance/20;controls.maxDistance=distance*12
   controls.target.set(0,0,0);controls.update();render()
 }
 new ResizeObserver(fit).observe(canvas)
 function show(d,m,dark=false){
  night=dark
  while(group.children.length){
    const obj=group.children.pop()
    obj.geometry.dispose();obj.material.forEach(x=>x.dispose())
  }
  sky.intensity=night?.35:1.8;sun.intensity=night?.5:2.5
  function add(geo,hex,lit,name){
   const front=new T.MeshStandardMaterial({color:hex,roughness:.48,metalness:.08,emissive:lit?hex:0,emissiveIntensity:lit&&night?1.15:0})
   const edge=new T.MeshStandardMaterial({color:new T.Color(hex).multiplyScalar(.58),roughness:.5})
   const mesh=new T.Mesh(geo,[front,edge]);mesh.name=name;group.add(mesh)
   return mesh
  }
  function solid(g,z,t,hex,lit,name){
    const path=a=>a.map(([x,y])=>new T.Vector2(x-d.w/2,d.h/2-y))
    const shape=new T.Shape(path(g.outer))
    shape.holes=g.holes.map(a=>new T.Path(path(a)))
    const geo=new T.ExtrudeGeometry(shape,{depth:t,bevelEnabled:false})
    geo.translate(0,0,z)
    add(geo,hex,lit,name)
  }
  if(m.board)solid(m.panel,-d.depth,d.depth,d.bg,false,'panel')
  m.ink.forEach((g,i)=>solid(g,0,d.rise,d.fg,true,g.layer+i))
  if(m.foot){
    const geo=new T.BoxGeometry(m.foot.w,m.foot.t,m.foot.h)
    geo.groups.forEach(s=>s.materialIndex=0)
    add(geo,d.bg,false,'base').position.set(0,-(d.h+m.foot.t)/2,-d.depth/2)
  }
  span=new T.Box3().setFromObject(group).getSize(new T.Vector3())
  fit()
 }
 return {show,fit,glb:()=>new GLTFExporter().parseAsync(group,{binary:true})}
}
