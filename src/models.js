import {palette,racer} from './assembly.js'
export const colors = ['橙色','铝银','石墨','湖蓝','松绿','香槟金','红色','黑色','白色','深蓝','黄色','紫色'].map((name,i)=>[name,palette[i]])
export const models = [
  {
    id: 'gear', title: '机械齿轮', feature: '径向阵列', color: 0,
    params: [['齿数', 14, 32, 22, '齿'], ['齿轮厚度', 10, 24, 16], ['轴孔直径', 10, 24, 18], ['减重孔数量', 3, 9, 6, '个']],
    about: '齿数变化时，模数随之调整，分度圆直径保持 88 mm。减重孔始终沿同一个圆均匀排列。这个模型适合结构演示，实际传动还需校核齿形、公差和强度。',
    code: ([z,h,d,n]) => `teeth = ${z}
h = ${h}
bore = ${d}
n = ${n}

# 齿轮毛坯，给上下边缘倒角
_blank = gear(teeth, m=88/teeth, h=h)
  | bevel(top_rim, 0.65, segs=3)
  | bevel(bottom_rim, 0.65, segs=3)

# 车出环形凹槽和中心轴台
_recess = revolve([(16,h/2+1), (16,h/2-2),
  (17,h/2-3), (35,h/2-3), (36,h/2-2),
  (36,h/2+1), (16,h/2+1)], segs=96)
_hub = cyl(16, 6, segs=96, z0=h/2-1)
  | bevel(top_rim, 1, segs=3)

# 等距切出减重孔，再贯穿轴孔
_hole = revolve([(0,-h), (7.4,-h), (7.4,-h/2),
  (6.5,-h/2+0.9), (6.5,h/2-3.9),
  (7.4,h/2-3), (7.4,h), (0,h)], segs=48)
part = _blank | cut(_recess) | add(_hub)
  | cut(_hole,
    at=[(26*cos(2*pi*i/n), 26*sin(2*pi*i/n), 0)
      for i in range(n)])
  | cut(revolve([(0,-h), (bore/2,-h),
    (bore/2,h/2+4), (bore/2+2,h/2+6),
    (0,h/2+6)], segs=80))`
  },
  {
    id:'flange', title:'连接法兰', feature:'旋转成型', color:1,
    params:[['法兰外径',90,128,106],['底盘厚度',6,16,10],['通孔直径',24,40,34],['螺栓孔数量',4,12,8,'个']],
    about:'把二维截面绕中心轴旋转一圈，得到带台阶的法兰。螺栓孔跟随外径移动，适合比较不同尺寸的安装接口，可导出 STEP 在 CAD 里复核。',
    code:([d,h,b,n])=>`r = ${d}/2
h = ${h}
b = ${b}/2
n = ${n}
# 用截面定义底盘、斜肩和管颈
part = revolve([(b,0), (r-1,0), (r,1),
  (r,h-1), (r-1,h), (b+10,h),
  (b+5,h+10), (b+5,h+22), (b+4,h+23),
  (b,h+23), (b,0)], segs=96)
  | cut(cyl(4, h+4, segs=40),
    at=[((r-8)*cos(2*pi*i/n), (r-8)*sin(2*pi*i/n), h/2)
      for i in range(n)])`
  },
  {
    id:'tray', title:'桌面收纳盒', feature:'布尔切割', color:4,
    params:[['盒体长度',110,170,128],['盒体高度',26,50,34],['收纳槽深度',10,21,14],['笔孔直径',10,18,15]],
    about:'用一个圆角盒体减去浅槽和三个圆柱，就得到收纳盒。笔孔始终保留 4 mm 底厚。导出 3MF 后，可在切片软件里检查方向、填充和耗材。',
    code:([w,h,t,d])=>`w = ${w}
h = ${h}
depth = ${t}
diameter = ${d}
# 先做一个用于挖槽的圆角实体
_slot = box(w-34, 60, depth+2)
  | bevel(vertical, 12, segs=8)
  | bevel(bottom_rim, 4, segs=5)
  | align(z, min, h-depth) | move(-12,0,0)
part = box(w, 72, h, z0=0)
  | bevel(vertical, 16, segs=8)
  | bevel(top_rim, 2, segs=4)
  | bevel(bottom_rim, 1, segs=3)
  | cut(_slot)
  | cut(cyl(diameter/2, h-2, segs=64),
    at=[(w/2-15,y,h/2+3) for y in [-21,0,21]])`
  },
  {
    id:'vase', title:'扭纹花瓶', feature:'扭转变形', color:3,
    params:[['瓶身高度',90,160,120],['瓶身半径',28,48,40],['扭转角度',0,160,90,'°'],['棱边数量',5,16,9,'条']],
    about:'先建立多边形空心瓶身，再沿竖轴扭转。改变角度和棱数，可以快速比较同一产品的外观方案。导出 GLB 后能放进网页展示，打印时需要另外检查水密性。',
    code:([h,r,a,n])=>`h = ${h}
r = ${r}
angle = ${a}
sides = ${n}
# 旋转截面得到带底的空心瓶
part = revolve([(0,0), (r*0.78,0), (r,h*0.28),
  (r*0.68,h*0.8), (r*0.75,h), (r*0.75-4,h),
  (r*0.68-4,h*0.8), (r-4,h*0.28),
  (r*0.78-4,5), (0,5)], segs=sides)
  | deform("twist", axis=z, angle=angle, subdivs=24)`
  },
  {
    id:'sink', title:'散热器', feature:'线性阵列', color:2,
    params:[['底座长度',70,126,96],['底座宽度',48,92,68],['鳍片高度',12,48,30],['鳍片数量',5,16,12,'片']],
    about:'通过线性阵列在底座上等距排列鳍片。试着增加数量，观察几何体积如何变化。模型可用于电子设备装配预览，实际散热效果需要热仿真或实测。',
    code:([w,d,h,n])=>`w = ${w}
depth = ${d}
h = ${h}
n = ${n}
# 鳍片与底板相交 1 mm，合并为一个实体
_fin = box(2.5,depth-2,h+1,z0=5)
  | bevel(top_rim,0.8,segs=3)
part = box(w,depth,6,z0=0)
  | bevel(vertical,2,segs=4)
  | add(_fin, at=[(-w/2+4+i*(w-8)/(n-1),0,0)
    for i in range(n)])`
  },
  racer
]
export const defaults = m => m.params.map(p=>p[3])
export function source(m, values=defaults(m), color=m.color){
  if(m.scene)return m.scene(values,color)
  const rgb = colors[color][1].slice(1).match(/../g).map(x=>+(parseInt(x,16)/255).toFixed(3))
  return `units("mm")\n${m.code(values)}
  | mat("finish", color=(${rgb.join(', ')}), metallic=0.35, roughness=0.36)
  | smooth(32)\n`
}
