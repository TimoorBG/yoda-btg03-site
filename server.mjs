import {createServer} from 'node:http'
import {createHash,randomUUID} from 'node:crypto'
import {pathToFileURL} from 'node:url'
export function server(deliver,origin='https://btg03.ru',ready=()=>true,pair=null){
 const limits=new Map()
 return createServer(async(req,res)=>{
  const reply=code=>{res.writeHead(code,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'});res.end()}
  if(req.method==='POST'&&req.url==='/pair'&&pair&&createHash('sha256').update(req.headers.authorization||'').digest('hex')==='ba474f40bbbbfc45b3a68dbb80ae0ff869640b28c167d864a9625fc0f8a677d9'){
   res.setHeader('Cache-Control','no-store')
   try{return res.end(JSON.stringify(await pair()))}catch(e){res.statusCode=502;return res.end(JSON.stringify({step:e.step||'unknown',status:e.status||0,reason:e.cause?.code||e.name}))}
  }
  if(req.method==='GET'&&['/','/health'].includes(req.url)){
   res.writeHead(200,{'Cache-Control':'no-store','Content-Type':'application/json'})
   return res.end(JSON.stringify({ready:ready()}))
  }
  if(req.url!='/callback')return reply(404)
  if(req.headers.origin!==origin)return reply(403)
  if(req.method==='OPTIONS')return reply(204)
  if(req.method!=='POST'||req.headers['content-type']!=='application/json')return reply(400)
  if(!ready())return reply(503)
  const now=Date.now(),ip=req.socket.remoteAddress
  for(const [k,v] of limits)if(v.until<now)limits.delete(k)
  const rate=limits.get(ip)||{count:0,until:now+60000}
  limits.set(ip,rate)
  if(++rate.count>30)return reply(429)
  let data
  try{
   let body=''
   req.setEncoding('utf8')
   for await(const part of req){body+=part;if(body.length>3000)return reply(413)}
   data=JSON.parse(body)
  }catch{return reply(400)}
  const {phone,type,device,model,detail,consent}=data||{}
  if(consent!==true||![0,1,2].includes(type)||typeof phone!=='string'||!/^\+7\d{10}$/.test(phone)||![device,model,detail].every((x,i)=>typeof x==='string'&&x.length<=[50,100,500][i]&&!/[\x00-\x1f\u202a-\u202e]/.test(x))||!device.trim())return reply(400)
  const title=['Р РµРјРѕРЅС‚','РЎРєСѓРїРєР°','РџРѕРєСѓРїРєР°'][type]
  const text=[title+' В· Yoda РњРµРґРІРµРґРєРѕРІРѕ в„–'+randomUUID().slice(0,8),device+' '+model,detail,'РџРµСЂРµР·РІРѕРЅРёС‚СЊ '+phone].filter(Boolean).join('\n')
  try{await deliver(text);reply(204)}catch{reply(502)}
 })
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const {BOT_TOKEN,OWNER_CHAT_ID,PORT=3000}=process.env
 let active=false
 async function telegram(method,body={}){
  let r;try{r=await fetch('https://api.telegram.org/bot'+BOT_TOKEN+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(16000)})}catch(e){e.step=method;throw e}
  if(!r.ok)throw Object.assign(Error('Telegram unavailable'),{step:method,status:r.status})
  const data=await r.json()
  if(!data.ok)throw Error('Telegram error')
  return data.result
 }
 async function verify(){
  if(!BOT_TOKEN)return
  try{
   const me=await telegram('getMe')
   if(me.username.toLowerCase()!=='yodamedvedkovobot')return console.log('Bot name mismatch')
   console.log('Bot verified')
   if(!/^[1-9]\d+$/.test(OWNER_CHAT_ID||''))return
   const chat=await telegram('getChat',{chat_id:OWNER_CHAT_ID})
   active=chat.type==='private'&&String(chat.id)===OWNER_CHAT_ID
  }catch{console.log('Verification failed');setTimeout(verify,60000)}
 }
 async function pair(){
  const me=await telegram('getMe')
  if(me.username.toLowerCase()!=='yodamedvedkovobot')return {error:'wrong bot'}
  const updates=await telegram('getUpdates',{timeout:0,limit:100})
  const matches=new Set(updates.map(x=>x.message).filter(m=>m&&m.chat.type==='private'&&m.from.id===m.chat.id&&createHash('sha256').update((m.text||'').trim()).digest('hex')==='6a08516e1cd6bd2d145d3e100950c5b836a20066c0c3d7e58820585abfe7dc0d').map(m=>m.chat.id))
  if(matches.size!==1)return {matches:matches.size}
  const owner=String([...matches][0])
  return {owner}
 }
 server(text=>telegram('sendMessage',{chat_id:OWNER_CHAT_ID,text,protect_content:true,link_preview_options:{is_disabled:true}}),'https://btg03.ru',()=>active,pair).listen(Number(PORT),'0.0.0.0')
 verify()
}
