import {loadSculta} from 'sculta-3d/edge'
import {evaluateMesh} from './imports.js'
let session
self.onmessage=async({data})=>{
 try{
  if(data.format){
    const bytes=session.exportSceneBytes(data.format)
    self.postMessage({bytes})
    return
  }
  const engine=await loadSculta(data.wasm)
  session=engine.createSession()
  let result
  if(data.assets&&data.assets.length>16&&data.code.includes('load(')){
    result=evaluateMesh(session,data.input,data.assets,data.code)
  }else{
    data.assets?.forEach((bytes,i)=>session.insertAsset(data.assets.length===1?'input.'+data.input.format:'piece_'+i+'.stl',bytes))
    result=session.eval(data.code,{strict:true})
  }
  const names=Object.keys(result.parts)
  const tris=Object.values(result.parts).reduce((t,p)=>t+p.tris,0)
  if(!names.length)throw Error('没有可显示的实体，请将几何体赋给一个不以下划线开头的名称。')
  if(names.length>300||tris>300000)throw Error('预览最多支持 300 个零件和 30 万个三角面。')
  const glb=session.exportSceneBytes('glb')
  const length=new DataView(glb.buffer,glb.byteOffset).getUint32(12,true)
  const doc=JSON.parse(new TextDecoder().decode(glb.subarray(20,20+length)))
  const pieces=names.map(part=>{
    const node=doc.nodes.find(n=>n.name===part)
    const primitive=doc.meshes[node?.mesh??0]?.primitives[0]
    const shadeRGB=doc.materials?.[primitive?.material]?.pbrMetallicRoughness?.baseColorFactor
    return {part,shadeRGB,bytes:session.exportBytes('stl',{part})}
  })
  self.postMessage({pieces,tris,warnings:result.warnings})
 }catch(e){self.postMessage({error:e.message||'无法运行该脚本'})}
}
