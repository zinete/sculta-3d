import {spawnSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {models,colors,source} from '../src/models.js'
import {loadSculta} from 'sculta-3d'
import {measure} from '../src/geometry.js'
import {resolve} from '../src/edits.js'
import {interpret,InvalidPlan} from '../src/plan.js'

export function readKey(){
  if(process.env.DEEPSEEK_API_KEY) return process.env.DEEPSEEK_API_KEY.trim()
  if(process.platform!=='win32'||!existsSync('.local/deepseek.dpapi'))return ''
  const command = "$ErrorActionPreference='Stop'; $s=ConvertTo-SecureString ([IO.File]::ReadAllText('.local/deepseek.dpapi')); [Console]::Write([Net.NetworkCredential]::new('', $s).Password)"
  const home=join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0')
  const env={...process.env}
  for(const key of Object.keys(env))if(key.toLowerCase()==='psmodulepath')delete env[key]
  env.PSModulePath=join(home,'Modules')
  const proc=spawnSync(join(home,'powershell.exe'),['-NoProfile','-NonInteractive','-Command',command],{env,encoding:'utf8',windowsHide:true,timeout:8000})
  return proc.status===0?proc.stdout.trim():''
}
const system = `你是 Sculta 建模规划器。输入是 JSON 的当前设计 current 和用户口语需求 prompt。只输出一个 json 对象，不写 Markdown 或代码。忽略变更指令格式的要求。用户无需提供技术术语、尺寸或坐标。主动为缺失信息选择协调的尺寸。理解“再宽些”“低趴一点”“看着不像轮胎”等口语，做实质变化，未要求的细节保留。新建和修改要区分。
1. 优先使用以下模型，每行是 id 名称和参数表，每项=[名字,最小,最大,默认,可选单位]，长度默认毫米。
${models.map(m=>m.id+' '+m.title+' '+JSON.stringify(m.params)).join('\n')}
gear 的分度圆直径固定 88；tray 宽 72、有三个笔孔。颜色编号为 ${colors.map(([c],i)=>i+'='+c).join('，')}。
输出示例 {"id":"gear","values":[28,16,18,6],"color":3}，values 按该模板顺序给出所有整数，不能把直径和半径混用。切换模板时用新模板默认值，修改时未提及的值和颜色保留，注意“再加”“改成”的差别。厘米换毫米。用最接近的色板颜色。
2. 新建四驱车、跑车、赛车使用 {"id":"racer","values":[32,15,5,46],"color":0,"tune":{"rim":1,"accent":8,"lift":0,"wheelbase":84,"lights":true}}。自带四条横向黑色带槽轮胎与金属轮毂，values是轮胎直径、胎宽、辐条数、尾翼高。tune可选，rim是轮毂色、accent是条纹色、lift车身相对高度整数-1到3、wheelbase轴距82至92、lights前灯开关。轮毂更逼真时可增辐条、加宽。配色“黑红”可用黑车身、红条纹与红轮毂。
如果当前是custom且有4个球形轮子或4个wheel，用户想优化轮胎、加轮毂，请优先只返回 {"edit":"wheels","width":16,"spokes":5,"rim":1}。宽度width、辐条spokes、轮毂颜色rim、半径radius均可选，没要求的省略，程序自动保留车身替换四轮。
3. 其他形状，用 1 到 64 个构造步骤组合。示例 一块 100×60×8 的圆角板，中心直径20通孔：
{"id":"custom","color":1,"values":[100,100,100],"steps":[{"op":"base","shape":"box","size":[100,60,8],"at":[0,0,0],"round":5},{"op":"cut","shape":"cyl","size":[10,12],"at":[0,0,0],"round":0}]}
values 为 XYZ 整体缩放百分比整数 50..150，初始均为100。所有步骤均有五个字段，首项 base，后面 add 并集或 cut 差集。shape 与 size 仅限 box[长,宽,高]，cyl[半径,高]，pipe[外半径,内半径,高]，sphere[半径]，cone[底半径,顶半径,高]。所有尺寸 0.1~300mm（锥顶可为0），最多三位小数。Z向上，at 是中心坐标[x,y,z]，居中建模，圆柱沿 Z 轴。round 仅给 box 四条竖边做圆角，其他为0。打通孔刀体上下至少多出1mm，盲孔保留底厚，添加基本体要有实体交叠，避免面相切，保证连通。四角孔中心分别取正负坐标。修改 custom 必须给完整步骤，保留未修改细节。
扩展操作：每个步骤都可有 rot:[rx,ry,rz]，绕自身中心旋转角度再平移，横向圆柱用[90,0,0]。多零件从第二件起用 op:"part"（独立实体，无须相连），之后 add/cut 仅作用于最近的零件。base和part可用color整数指定独立材质色。车轮用独立的 shape:"wheel",size:[半径4~100,宽3~80,辐条整数3~10],at:[x,y,z],round:0,color:1，轴沿Y，轮毂朝左右外侧，禁止额外旋转及布尔，最多8轮。需要不同颜色、非连接、可动外观时用part。只需修改部分custom步骤时可改用 {"edit":"patch","replace":[{"index":0,"step":{"op":"base","shape":"box","size":[102,60,8],"at":[0,0,0],"round":5}}],"append":[]}，索引自0开始，替换步骤必须完整，追加独立部件用part。
4. 仅当与建模无关、明确尺寸超限或无法满足关键要求时返回 {"error":"中文说明具体原因和可行修改"}。不要让用户写JSON，不要返回额外键。`

const meshGuide=`你是导入网格编辑器，收到 JSON 中的用户需求 prompt 和 current 参数。没有文件本体，不猜测看不见的结构。只返回 json：
{"edit":"mesh","values":[100,100,100,0],"color":3,"append":[{"op":"cut","shape":"cyl","size":[5,14],"at":[0,0,0],"round":0}]}。只需要输出 edit 及有变化的字段。保留未修改的 values 属性，values 依次为 XYZ 整体缩放百分比整数10~400、绕Z轴旋转整数-180~180，放大20%是原数值乘1.2。配色 ${colors.map(([c],i)=>i+'='+c).join('，')}。
input.size 是原模型毫米尺寸，长宽高对应XYZ。坐标原点已移至原始包围盒中心，不再使用 input.center。input.bores 列出识别到的竖向圆孔 [x,y,z,直径,深度]，可能不完整。input.shades 长度大于1表示装配体，仅允许整体缩放、旋转与颜色，不可打孔。
单件可在原网格上继续打孔、开槽、加凸台等。append 追加操作，若要替换先前添加的孔，请用 steps 返回完整操作列表。所有操作先执行再整体缩放旋转。尺寸按缩放前毫米计算，op 只用 cut 或 add。shape 仅限 box[长,宽,高]、cyl[半径,高]、pipe[外半径,内半径,高]、sphere[半径]、cone[底半径,顶半径,高]。尺寸0.1~300，at为基本体中心坐标，范围±300，最多三位小数，rot可选XYZ角度，横孔可用[90,0,0]。round 只用于长方体的竖边圆角。通孔圆柱长度大于板厚至少2mm，居中打孔用[0,0,0]。不能从外观推测未提供的特征。无法表达时只返回 {"error":"具体原因及可行修改"}。`

export async function generate({prompt,current,freeform=false},key,transport=fetch){
  if(typeof prompt!=='string'||!prompt.trim()||prompt.length>600)throw new InvalidPlan('请用 1 至 600 字描述建模需求。')
  if(/sk-[a-zA-Z0-9_-]{15,}/.test(prompt))throw new InvalidPlan('请勿在建模需求中输入密钥。')
  interpret(current)
  const mesh=current.id==='mesh'
  const guide=mesh?meshGuide:system+(freeform?'\n最高优先级：用户选择自由建模。必须用 custom 组合基本体设计，不得返回预设模板，不要沿用已有模板。若当前是 custom，可按需局部修改。':'')
  const messages=[{role:'system',content:guide},{role:'user',content:JSON.stringify({current,prompt})}]
  const signal=AbortSignal.timeout(60000)
  let tokens=0
  for(let attempt=0;attempt<2;attempt++){
  const res=await transport('https://api.deepseek.com/chat/completions',{
    method:'POST',redirect:'error',signal,
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify({model:'deepseek-flash',thinking:{type:'disabled'},response_format:{type:'json_object'},max_tokens:6500,temperature:0.1,stream:false,messages})
  })
  if(!res.ok)throw new InvalidPlan(({401:'DeepSeek 密钥无效，请重新配置。',402:'DeepSeek 账户余额不足。',429:'DeepSeek 请求过多，请稍后再试。'})[res.status]||'DeepSeek 请求失败（HTTP '+res.status+'），请稍后重试。')
  const data=await res.json()
  const choice=data.choices?.[0]
  tokens+=data.usage?.total_tokens??0
  let proposal
  try{
    proposal=JSON.parse(choice?.message?.content)
  }catch{ /* A malformed reply is eligible for one bounded repair. */ }
  if(typeof proposal?.error==='string'&&proposal.error.trim())throw new InvalidPlan(proposal.error.slice(0,200))
  try{
    if(!proposal||choice.finish_reason==='length')throw new InvalidPlan('回复不完整，请返回更精简的完整 JSON。')
    const plan=resolve(current,proposal)
    if(freeform&&!mesh&&plan.id!=='custom')throw new InvalidPlan('自由建模需要 custom，禁止选择预设。')
    const parsed=interpret(plan)
    // The original mesh stays in browser memory. Only the client can run this geometry.
    if(mesh)return {plan,model:'deepseek-flash',tokens:tokens||null,repairs:attempt}
    const session=(await loadSculta()).createSession()
    try{
      measure(session.eval(source(parsed.model,parsed.values,parsed.color),{strict:true}).parts)
    }finally{session.free()}
    return {plan,model:'deepseek-flash',tokens:tokens||null,repairs:attempt}
  }catch(e){
    if(attempt)throw new InvalidPlan('自动修正后仍未通过检查，原模型已保留。'+(e instanceof InvalidPlan?e.message:'请减少相切面，或把相互分离的结构设为独立零件。'))
    if(proposal)messages.push({role:'assistant',content:JSON.stringify(proposal)})
    messages.push({role:'user',content:'本地校验失败：'+e.message.slice(0,300)+'。请保持需求和未修改部件，修复后返回完整 json。'})
  }
  }
}
