import {palette} from './assembly.js'
import {measure} from './geometry.js'

const rounded=n=>+n.toFixed(5)
export function assetName(input,i=0){
  return input.shades.length>1?'piece_'+i+'.stl':'input.'+input.format
}
export function evaluateMesh(session,input,assets,code){
  if(!assets||assets.length!==input.shades.length)throw Error('请重新导入原始文件。')
  // The WASM asset cache is bounded. Evaluate batches before older uploads are evicted.
  const blocks=code.split(/\n(?=p_\d+_piece\d+ =)/)
  const header=blocks.length>1?blocks.shift()+'\n':''
  if(blocks.length!==assets.length)throw Error('零件与源文件数量不符。')
  let result
  for(let start=0;start<assets.length;start+=16){
    assets.slice(start,start+16).forEach((bytes,i)=>{
      if(session.insertAsset(assetName(input,start+i),bytes)!=='OK')throw Error('无法载入文件，请尝试较小的模型。')
    })
    result=session.eval(header+blocks.slice(start,start+16).join('\n'),{strict:true})
  }
  return result
}

function shade(doc,node){
  const primitive=doc.meshes?.[node?.mesh]?.primitives?.[0]
  const rgba=doc.materials?.[primitive?.material]?.pbrMetallicRoughness?.baseColorFactor
  if(!rgba)return 1
  const diff=palette.map(hex=>hex.slice(1).match(/../g).reduce((sum,c,i)=>{
    const v=parseInt(c,16)/255
    const linear=v<.04045?v/12.92:((v+.055)/1.055)**2.4
    return sum+(linear-rgba[i])**2
  },0))
  return Math.max(0,diff.indexOf(Math.min(...diff)))
}

// Sculta loads the selected glTF scene. Isolate each root mesh before welding so
// adjacent parts of an assembly never become one non-manifold triangle soup.
function glbInfo(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  if(bytes.length<20||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2)throw Error('需要二进制 glTF 2.0 模型。')
  const length=view.getUint32(12,true)
  if(length+20>bytes.length)throw Error('GLB 文件不完整。')
  const doc=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+length)))
  const roots=doc.scenes?.[doc.scene??0]?.nodes??[]
  if(!roots.length||!roots.every(id=>Number.isInteger(doc.nodes?.[id]?.mesh)&&!doc.nodes[id].children?.length)){
    return {shades:[1]}
  }
  if(roots.length>160||roots.length*bytes.length>128*1024*1024)throw Error('装配体较大，请先按子组件拆分导出。')
  const shades=roots.map(id=>shade(doc,doc.nodes[id]))
  if(roots.length===1)return {shades}
  return {shades,piece(i){
    const json=new TextEncoder().encode(JSON.stringify({...doc,scenes:[{nodes:[roots[i]]}],scene:0}))
    const size=Math.ceil(json.length/4)*4
    const out=new Uint8Array(bytes.length-length+size)
    out.set(bytes.subarray(0,20))
    const header=new DataView(out.buffer)
    header.setUint32(8,out.length,true)
    header.setUint32(12,size,true)
    out.fill(32,20,20+size)
    out.set(json,20)
    out.set(bytes.subarray(20+length),20+size)
    return out
  }}
}
export function readMesh(engine,bytes,format,unit=1){
  if(!['stl','obj','glb'].includes(format))throw Error('请选用 STL、OBJ 或 GLB 文件。')
  if(!bytes.length||bytes.length>20*1024*1024)throw Error('文件需非空且不超过 20 MB。')
  const info=format==='glb'?glbInfo(bytes):{shades:[1]}
  const assets=[],bounds=[],bores=[]
  let triangles=0
  for(const [i] of info.shades.entries()){
    const session=engine.createSession()
    try{
      const name='input.'+format
      session.insertAsset(name,info.piece?info.piece(i):bytes)
      const obs=session.eval('units("mm")\npart = load("'+name+'")',{strict:true})
      const part=measure(obs.parts,true)
      triangles+=part.tris
      if(triangles>250000)throw Error('三角面超过 25 万，请先简化网格。')
      bounds.push(part)
      assets.push(info.piece?session.exportBytes('stl'):bytes)
      if(!info.piece&&part.tris<45000){
        const cylinders=session.features('part').features?.cylinders||[]
        for(const c of cylinders.filter(c=>c.kind==='bore'&&c.arc_deg>359&&Math.abs(c.axis[2])>.999).slice(0,16)){
          bores.push([...c.center,c.diameter,c.height])
        }
      }
    }finally{session.free()}
  }
  const lo=[0,1,2].map(i=>Math.min(...bounds.map(p=>p.bbox_min[i])))
  const hi=[0,1,2].map(i=>Math.max(...bounds.map(p=>p.bbox_max[i])))
  const center=lo.map((v,i)=>rounded((v+hi[i])/2))
  const size=lo.map((v,i)=>rounded((hi[i]-v)*unit))
  const input={format,unit,size,center,shades:info.shades,bores:bores.map(b=>b.map((v,i)=>rounded((v-(center[i]??0))*unit)))}
  return {assets,triangles,plan:{id:'mesh',input,values:[100,100,100,0],color:info.piece?palette.length:info.shades[0],steps:[]}}
}
