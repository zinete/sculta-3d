import {readMesh,assetName} from './imports.js'
import {interpret} from './plan.js'
import {resolve} from './edits.js'
import {zipSync,strToU8} from 'three/addons/libs/fflate.module.js'
import './import.css'

const $=s=>document.querySelector(s)
export function saveBundle(model,assets,code){
  const files={'edit.sculta':strToU8(code)}
  assets.forEach((bytes,i)=>{files[assetName(model.input,i)]=bytes})
  return zipSync(files,{level:1})
}
export function connectImport({engine,current,activate,apply,exit}){
  const dialog=$('#importDialog'), picker=$('#filePicker'), drop=$('#dropzone')
  const unit=$('#fileUnit'), note=$('#importNote'), submit=$('#loadFile')
  let file
  function choose(f){
    file=f
    const glb=f?.name.toLowerCase().endsWith('.glb')
    $('#fileChoice').textContent=f?.name||'选择文件或拖到这里'
    unit.value='1'
    $('#unitRow').hidden=!!glb
    const valid=f&&/\.(stl|obj|glb)$/i.test(f.name)&&f.size>0&&f.size<=20*1024*1024
    note.textContent=!f?'':!valid?'需要小于等于 20 MB 的 STL、OBJ 或 GLB 文件。':glb?'GLB 的米制尺寸自动换算成毫米。':'请确认原文件的单位。'
    submit.disabled=!valid
  }
  $('#openImport').disabled=false
  $('#openImport').onclick=()=>{picker.value='';choose();dialog.showModal()}
  drop.onclick=()=>picker.click()
  picker.onchange=()=>choose(picker.files[0])
  function prevent(e){e.preventDefault();e.stopPropagation()}
  drop.ondragover=e=>{prevent(e);drop.classList.add('over')}
  drop.ondragleave=()=>drop.classList.remove('over')
  drop.ondrop=e=>{prevent(e);drop.classList.remove('over');choose(e.dataTransfer.files[0])}
  const viewport=$('#viewport')
  viewport.ondragover=prevent
  viewport.ondrop=e=>{
    prevent(e)
    if(viewport.classList.contains('expanded'))$('.expand').click()
    choose(e.dataTransfer.files[0])
    dialog.showModal()
  }
  submit.onclick=async()=>{
    submit.disabled=true
    const selected=file,scale=Number(unit.value)
    const ext=file.name.split('.').pop().toLowerCase()
    note.textContent='正在读取并检查网格…'
    try{
      const bytes=new Uint8Array(await selected.arrayBuffer())
      if(!dialog.open||selected!==file)return
      const data=readMesh(engine,bytes,ext,scale)
      interpret(data.plan)
      activate({...data,name:selected.name})
      dialog.close()
    }catch(err){
      const message=err.message
      note.textContent=/^[\u4e00-\u9fff]/.test(message)?message:'无法读取为封闭实体。请检查文件是否损坏、存在开口或含多个相交的网格。'
    }finally{submit.disabled=false}
  }
  $('#original').onclick=()=>activate()
  $('#exitImport').onclick=exit
  $('#drill').onclick=()=>{
    $('#drillNote').textContent=''
    $('#drillDialog').showModal()
  }
  $('#drillForm').onsubmit=e=>{
    e.preventDefault()
    const form=new FormData(e.target),before=current()
    const height=Math.ceil(before.input.size[2])+4
    try{
      if(height>300)throw Error('原件太厚，当前通孔工具最长为 300 mm。')
      const step={op:'cut',shape:'cyl',size:[+form.get('diameter')/2,height],at:[+form.get('x'),+form.get('y'),0],round:0}
      apply(resolve(before,{edit:'mesh',append:[step]}))
      $('#drillDialog').close()
    }catch(err){$('#drillNote').textContent=err.message}
  }
}
