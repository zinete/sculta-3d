import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {generate,readKey} from './deepseek.mjs'
import {InvalidPlan} from '../src/plan.js'

process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const host='127.0.0.1:4178'
const key=readKey()
let busy=false
const hits=[]
const app=createServer(async(req,res)=>{
  const send=(status,data)=>{
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
    res.end(JSON.stringify(data))
  }
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('Referrer-Policy','no-referrer')
  if(req.headers.host!==host)return send(403,{error:'请从本机地址进入。'})
  if(req.method==='GET'&&req.url.split('?')[0]==='/'){
    res.setHeader('Content-Type','text/html; charset=utf-8')
    try{return res.end(readFileSync('dist/index.html'))}
    catch{return send(503,{error:'请先运行 npm run build。'})}
  }
  if(req.method==='GET'&&req.url==='/api/status')return send(200,{configured:Boolean(key)})
  if(req.url==='/favicon.ico'){res.writeHead(204);return res.end()}
  if(req.method!=='POST'||req.url!=='/api/generate')return send(404,{error:'无此接口'})
  if(req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')return send(403,{error:'需要从本机页面发送请求。'})
  if(!key)return send(503,{error:'密钥未配置。请运行 npm run key 后重启服务。'})
  while(hits.length && hits[0]<Date.now()-60000)hits.shift()
  if(busy||hits.length>=12)return send(429,{error:'已有请求在处理或请求过于频繁，请稍后再试。'})
  busy=true
  try{
    const chunks=[]
    let bytes=0
    for await(const c of req){
      if((bytes+=c.length)>32768)return send(413,{error:'输入过长。'})
      chunks.push(c)
    }
    const input=JSON.parse(Buffer.concat(chunks).toString())
    if(!input||typeof input!=='object')return send(400,{error:'请求格式无效。'})
    hits.push(Date.now())
    const result=await generate(input,key)
    send(200,result)
  }catch(e){
    if(e instanceof InvalidPlan)return send(422,{error:e.message})
    if(e instanceof SyntaxError)return send(400,{error:'无法解析 JSON。'})
    send(502,{error:e.name==='TimeoutError'?'DeepSeek 响应超时，请稍后再试。':'无法连接 DeepSeek，请检查本机网络。'})
  }finally{busy=false}
})
app.requestTimeout=15000
app.listen(4178,'127.0.0.1',()=>console.log('Sculta http://'+host+'  DeepSeek '+(key?'configured':'not configured')))
