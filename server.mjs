import {redirect,checkPrimary,allowedOrigin} from './domains.mjs'
import {manager} from './manager.mjs'
import {serve,servePageKnown} from './static.mjs'
import {team} from './team.mjs'
import {setDefaultResultOrder} from 'node:dns'
setDefaultResultOrder('ipv4first')
import {createServer} from 'node:http'
import {desk} from './desk.mjs'
import {store} from './storage.mjs'
import {pathToFileURL} from 'node:url'
export function server(deliver,origin='https://yoda-medvedkovo.ru',ready=()=>true,admin=null,crm=null){
 const limits=new Map()
 return createServer(async(req,res)=>{
  // Public shutdown. Keep staff tools, monitoring and ownership verification reachable.
  const path=req.url.split('?')[0]
  if(path==='/robots.txt'){
   res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'})
   return res.end('User-agent: *\nDisallow: /\n')
  }
  if(!/^\/(admin|desk)(?:\/|$)/.test(path)&&!['/desk.js','/health','/assets/manrope.ttf','/yandex_1d08a38e3164f3a7.html'].includes(path)){
   res.writeHead(410,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex'})
   return res.end('Сайт отключён.')
  }
  if(redirect(req,res))return
  if(req.url.split('?')[0]==='/kupit-telefon.html'){
   res.writeHead(410,{'Content-Type':'text/html; charset=utf-8','X-Robots-Tag':'noindex'})
   return res.end('<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Страница удалена | Yoda</title><body style="background:#dec1a5;color:#0d2344;font:18px system-ui;padding:8vw"><h1>Страница удалена</h1><a href="/">Ремонт техники</a> · <a href="/skupka.html">Скупка</a></body></html>')
  }
  if(crm&&/^\/desk(?:[.\/?]|$)/.test(req.url))return crm.handle(req,res).catch(()=>{res.statusCode=503;res.end()})
  if(/^\/(admin|callback|health)(?:[/?]|$)/.test(req.url))res.setHeader('X-Robots-Tag','noindex')
  if(req.method==='GET'&&req.url!=='/health'&&!req.url.startsWith('/admin')&&req.headers.accept?.includes('text/html')&&req.url!=='/callback'&&!servePageKnown(req.url)){
   res.writeHead(404,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex'})
   return res.end('<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Страница не найдена | Yoda</title><body style="background:#dec1a5;color:#0d2344;font:18px system-ui;padding:8vw"><header>YODA · Медведково</header><h1>404 — Страница не найдена</h1><a style="color:inherit" href="/">Вернуться на главную →</a></body></html>')
  }
  const expected=allowedOrigin(req,origin)
  if(admin&&/^\/admin(?:[/?]|$)/.test(req.url))return admin.handle(req,res).catch(()=>{res.statusCode=500;res.end()})
  const reply=code=>{res.writeHead(code,{'Access-Control-Allow-Origin':expected,'Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'});res.end()}
  if((req.method==='GET'||req.method==='HEAD')&&serve(req,res))return
  if(req.method==='GET'&&req.url==='/health'){
   res.writeHead(200,{'Cache-Control':'no-store','Content-Type':'application/json'})
   return res.end(JSON.stringify({ready:ready(),notifications:crm?.notifications?.(),menu:crm?.menuReady?.()}))
  }
  if(req.url!='/callback')return reply(404)
  if(req.headers.origin!==expected)return reply(403)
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
  try{await deliver({phone,type,device,model,detail,consent:data.version==='callback-v3'?'callback-v3':'callback-v2'});reply(204)}catch{reply(503)}
 })
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const {BOT_TOKEN,OWNER_CHAT_ID,PORT=3000}=process.env
 // Public sitemap is offline during shutdown.
 const admin=manager()
 admin.load()
 let active=false,staff
 async function telegram(method,body={}){
  let r
  for(let attempt=0;attempt<3;attempt++){
   try{r=await fetch('https://api.telegram.org/bot'+BOT_TOKEN+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10500)})
    break
   }catch(e){
    console.log(method,e.cause?.code||e.name)
    if(attempt===2||(method==='sendMessage'&&!['ECONNREFUSED','EAI_AGAIN','ENETUNREACH','UND_ERR_CONNECT_TIMEOUT'].includes(e.cause?.code)))throw e
    await new Promise(resolve=>setTimeout(resolve,500))
   }
  }
  if(!r.ok){console.log(method,r.status);throw Error('Telegram unavailable')}
  const data=await r.json()
  if(!data.ok)throw Error('Telegram error')
  return data.result
 }
 async function verify(){
  if(!BOT_TOKEN)return
  if(!/^\d+:[\w-]{25,}$/.test(BOT_TOKEN))console.log('Check token format')
  try{
   const me=await telegram('getMe')
   if(me.username.toLowerCase()!=='yodamedvedkovobot')return console.log('Bot name mismatch')
   console.log('Bot verified')
   if(!/^[1-9]\d+$/.test(OWNER_CHAT_ID||''))return console.log('Invalid recipient')
   await new Promise(r=>setTimeout(r,350))
   const chat=await telegram('getChat',{chat_id:OWNER_CHAT_ID})
   active=chat.type==='private'&&String(chat.id)===OWNER_CHAT_ID
   console.log(active?'Ready':'Owner mismatch')
   if(active){
    staff=team(telegram,OWNER_CHAT_ID,me.id,BOT_TOKEN,admin.issue)
    staff.run(crm.setMenu).catch(()=>console.log('Polling stopped'))
   }
  }catch{console.log('Verification failed');setTimeout(verify,30000)}
 }
 const crm=desk(store(),OWNER_CHAT_ID,BOT_TOKEN,()=>staff)
 crm.start()
 server(crm.submit,'https://yoda-medvedkovo.ru',()=>crm.ready(),admin,crm).listen(Number(PORT),'0.0.0.0')
 verify()
}
