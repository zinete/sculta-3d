// Count scene parts separately. Per-part closure does not guarantee a collision-free assembly.
export function measure(parts,allowMultiple=false){
  const items=Object.values(parts)
  if(!items.length||items.some(p=>!p.watertight||p.non_manifold_edges||(!allowMultiple&&p.components!==1)||!(p.volume>0))){
    throw Error('单个零件没有形成一个封闭实体。应相交的物体需重叠，不相连的物体请拆为独立零件。')
  }
  if(parts.part)return parts.part
  const size=[0,1,2].map(i=>Math.max(...items.map(p=>p.bbox_max[i]))-Math.min(...items.map(p=>p.bbox_min[i])))
  return {size,components:items.length,tris:items.reduce((total,p)=>total+p.tris,0),non_manifold_edges:0,watertight:true,assembly:true}
}
export function previewMesh(session,parts){
  if(parts.part)return session.exportBytes('stl')
  return Object.keys(parts).map(part=>({part,bytes:session.exportBytes('stl',{part})}))
}
export function exportModel(session,m,format,size=1200,view='quad'){
  if(!m.scene)return session.exportBytes(format,{size,view})
  return format==='png'?session.exportScenePngBytes(size,view):session.exportSceneBytes(format)
}
