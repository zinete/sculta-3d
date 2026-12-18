import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { toCreasedNormals, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import {partColor} from './assembly.js'

function meshGeometry(bytes){
  if(Array.isArray(bytes)){
    const pieces=bytes.map(({part,bytes,shadeRGB})=>{
      const g=toCreasedNormals(new STLLoader().parse(bytes.slice().buffer),.55)
      const shade=shadeRGB?new T.Color().fromArray(shadeRGB):new T.Color(partColor(part)??"#aab6c5")
      const data=new Float32Array(g.attributes.position.count*3)
      for(let i=0;i<data.length;i+=3)shade.toArray(data,i)
      g.setAttribute('color',new T.BufferAttribute(data,3))
      return g
    })
    const full=mergeGeometries(pieces)
    full.rotateX(-Math.PI/2).center()
    full.computeBoundingBox()
    return full
  }
  const g = new STLLoader().parse(bytes.slice().buffer)
  g.rotateX(-Math.PI/2)
  g.center()
  g.computeBoundingBox()
  return toCreasedNormals(g,0.55)
}

// Rasterize the actual footprint once per edit, then soften it for the tabletop.
function shadowMap(geo){
  const mask=document.createElement('canvas')
  mask.width=mask.height=512
  const ctx=mask.getContext('2d')
  const a=geo.attributes.position
  ctx.translate(256,256)
  ctx.scale(512/220,512/220)
  ctx.beginPath()
  for(let i=0;i<a.count;i+=3){
    if(a.getY(i)>0 && a.getY(i+1)>0 && a.getY(i+2)>0)continue
    const cross=(a.getX(i+1)-a.getX(i))*(a.getZ(i+2)-a.getZ(i))-(a.getZ(i+1)-a.getZ(i))*(a.getX(i+2)-a.getX(i))
    if(cross<0) continue
    ctx.moveTo(a.getX(i),a.getZ(i))
    ctx.lineTo(a.getX(i+1),a.getZ(i+1))
    ctx.lineTo(a.getX(i+2),a.getZ(i+2))
    ctx.closePath()
  }
  ctx.fill()
  const shaded=mask.cloneNode()
  const s=shaded.getContext('2d')
  for(const [radius,alpha,dx] of [[20,.23,9],[5,.32,2]]){
    s.filter='blur('+radius+'px)'
    s.globalAlpha=alpha
    s.drawImage(mask,dx,dx)
  }
  return new T.CanvasTexture(shaded)
}

export function createViewer(canvas,axisCanvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
  const scene=new T.Scene()
  const cam=new T.OrthographicCamera(-1,1,1,-1,0.1,1500)
  const controls=new OrbitControls(cam,canvas)
  controls.enablePan=false
  controls.minZoom=0.55
  controls.maxZoom=3.5
  controls.autoRotateSpeed=1.15
  const pmrem=new T.PMREMGenerator(renderer)
  const room=new RoomEnvironment()
  scene.environment=pmrem.fromScene(room,0.04).texture
  scene.environmentIntensity=0.49
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate=false
  pmrem.dispose()
  room.dispose()
  const light=(x,y,z,c,p)=>{
    const l=new T.DirectionalLight(c,p)
    l.position.set(x,y,z)
    scene.add(l)
    return l
  }
  const key=light(-120,190,92,0xfff9f2,2.35)
  key.castShadow=true
  Object.assign(key.shadow.camera,{left:-112,right:112,bottom:-112,top:112,near:80,far:420})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(1024,1024)
  key.shadow.normalBias=.17
  key.shadow.bias=-.00018
  key.shadow.intensity=.78
  light(1,2,-4,0xf4faff,1.9)
  light(4,2,1,0xffffff,.19)
  const mat=new T.MeshStandardMaterial({metalness:0.55,roughness:.32})
  const mesh=new T.Mesh(new T.BufferGeometry(),mat)
  mesh.castShadow=mesh.receiveShadow=true
  const shadow=new T.Mesh(new T.PlaneGeometry(220,220),new T.MeshBasicMaterial({transparent:true,depthWrite:false}))
  shadow.rotation.x=-Math.PI/2
  const grid=new T.GridHelper(1600,160,0xadb7c4,0xc1cad5)
  grid.material.transparent=true
  grid.material.depthWrite=false
  grid.material.opacity=.29
  grid.renderOrder=-1
  scene.add(mesh,shadow,grid)

  const ctx=axisCanvas.getContext('2d')
  function axes(){
    ctx.clearRect(0,0,160,160)
    const basis=[['X','#c44c40',1,0,0],['Y','#398651',0,0,-1],['Z','#326dc3',0,1,0]]
    for(const [label,color,x,y,z] of basis){
      const v=new T.Vector3(x,y,z).applyQuaternion(cam.quaternion.clone().invert())
      ctx.lineWidth=3.5;ctx.strokeStyle=color;ctx.fillStyle=color
      ctx.beginPath();ctx.moveTo(80,80);ctx.lineTo(80+v.x*53,80-v.y*53);ctx.stroke()
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 22px Arial'
      ctx.fillText(label,80+v.x*72,80-v.y*72)
    }
    ctx.beginPath();ctx.arc(80,80,5,0,Math.PI*2);ctx.fillStyle='#495160';ctx.fill()
  }
  let model, extent, frame, last=0
  function render(){
    if(!model)return
    grid.visible=cam.position.y>0
    shadow.visible=grid.visible && !mat.wireframe
    renderer.render(scene,cam)
    axes()
  }
  function animate(now){
    if(!controls.autoRotate)return
    controls.update(Math.min(.08,(now-last)/1000))
    last=now
    frame=requestAnimationFrame(animate)
  }
  function spin(on){
    controls.autoRotate=on
    cancelAnimationFrame(frame)
    if(on)frame=requestAnimationFrame(animate)
  }
  function fitCamera(w,h,thumb=false){
    const aspect=w/h
    const span=thumb?extent*1.18:Math.max(extent*(model.id==='vase'?1.42:1.17),extent*(model.id==='racer'?1.62:1.29)/aspect)
    cam.left=-span*aspect/2; cam.right=-cam.left;cam.top=span/2;cam.bottom=-cam.top
    cam.updateProjectionMatrix()
  }
  function resize(){
    if(!canvas.clientWidth || !model)return
    const w=canvas.clientWidth,h=canvas.clientHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio,2))
    renderer.setSize(w,h,false)
    fitCamera(w,h)
    render()
  }
  function home(){
    cam.position.set(150,model.id==='vase'?86:184,218).setLength(Math.max(330,extent*1.6))
    if(model.id==='racer')cam.position.set(-196,134,232)
    cam.zoom=1;cam.updateProjectionMatrix()
    controls.update()
    render()
  }
  function setGeometry(bytes,color){
    renderer.shadowMap.needsUpdate=true
    mesh.geometry.dispose()
    mesh.geometry=meshGeometry(bytes)
    mat.vertexColors=Array.isArray(bytes)
    mat.color.set(mat.vertexColors?'#ffffff':color)
    mat.metalness=mat.vertexColors?.27:.55
    mat.needsUpdate=true
    const half=mesh.geometry.boundingBox.max.y
    grid.position.y=-half-.1
    shadow.position.y=-half
    shadow.material.map?.dispose()
    shadow.material.map=shadowMap(mesh.geometry)
    shadow.material.needsUpdate=true
  }
  function show(m,bytes,color,reset){
    model=m
    setGeometry(bytes,color)
    extent=({gear:94,flange:118,tray:156,vase:145,sink:132,custom:0})[m.id]
    // Leave clearance for the toolbar even at the largest dimensions.
    const size=mesh.geometry.boundingBox.getSize(new T.Vector3())
    extent=Math.max(extent,size.x*.94,size.y*1.12)
    if(m.id==='custom'||m.id==='mesh')extent=size.length()*(m.id==='mesh'?1:1.15)
    if(m.id==='racer')extent=128
    cam.far=Math.max(1500,extent*5)
    if(reset)home()
    resize()
  }
  function thumbnail(bytes,color,id){
    setGeometry(bytes,color)
    renderer.setSize(228,180,false)
    const v=mesh.geometry.boundingBox.getSize(new T.Vector3())
    extent=Math.max(v.x,v.y,v.z)
    grid.visible=false
    cam.position.set(145,id==='vase'?95:185,205)
    if(id==='racer')cam.position.set(-185,142,220)
    cam.lookAt(0,0,0);fitCamera(228,180,true)
    renderer.render(scene,cam)
    return canvas.toDataURL()
  }
  function zoom(f){
    cam.zoom=T.MathUtils.clamp(cam.zoom*f,controls.minZoom,controls.maxZoom)
    cam.updateProjectionMatrix()
    render()
  }
  canvas.onkeydown=e=>{
    if(['+','=','-'].includes(e.key)) zoom(e.key==='-'?.85:1.18)
    if(!e.key.startsWith('Arrow'))return
    e.preventDefault()
    const s=new T.Spherical().setFromVector3(cam.position)
    s.theta+=({ArrowRight:.15,ArrowLeft:-.15})[e.key]||0
    s.phi+=({ArrowDown:.15,ArrowUp:-.15})[e.key]||0
    s.makeSafe();cam.position.setFromSpherical(s)
    controls.update()
  }
  controls.addEventListener('change',render)
  new ResizeObserver(resize).observe(canvas)
  return {show,thumbnail,spin,home,zoom,wire(on){mat.wireframe=on;render()}}
}
