import {gzipSync} from "node:zlib"
import {createHash,createHmac,randomUUID,timingSafeEqual} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {origin} from './domains.mjs'
const template=readFileSync(new URL('./desk.html',import.meta.url),'utf8')
const script=readFileSync(new URL('./desk.js',import.meta.url))
const source=script.toString().replace(/\r\n?/g,'\n')
const digest=createHash('sha256').update(source).digest('base64')
const html=Buffer.from(template.replace('<script src="/desk.js"></script>',()=>'<script>'+source+'</script>'))
const compressed=gzipSync(html)
const path='private/requests-v1.json'
const fail=status=>{throw Object.assign(Error(),{status})}
function verify(raw,token){
 if(!token||typeof raw!=='string')fail(401)
 const data=new URLSearchParams(raw)
 const hash=data.get('hash')
 data.delete('hash')
 if(!/^[a-f0-9]{64}$/.test(hash)||new Set(data.keys()).size!==[...data].length)fail(401)
 const key=createHmac('sha256','WebAppData').update(token).digest()
 const sig=createHmac('sha256',key).update([...data].map(([k,v])=>k+'='+v).sort().join('\n')).digest()
 if(!timingSafeEqual(sig,Buffer.from(hash,'hex')))fail(401)
 const age=Date.now()/1000-Number(data.get('auth_date')||0)
 if(!Number.isFinite(age)||age< -30||age>300)fail(401)
 return String(JSON.parse(data.get('user'))?.id)
}
export function desk(db,owner,token,team){
 const sessions=new Map()
 let menu=false,tail=Promise.resolve(),ready=false,sending=false
 function serial(fn){
  const job=tail.then(fn)
  tail=job.catch(()=>{})
  return job
 }
 async function read(){
  const data=await db.get(path)
  if(!data||!Array.isArray(data.rows)||!Number.isInteger(data.seq))fail(503)
  return data
 }
 async function start(){
  try{
   await serial(async()=>{
    if(await db.get(path)===null)await db.put(path,{rows:[],seq:1000})
    await read()
    ready=true
   })
   console.log('Desk storage ready')
   tick()
  }catch{console.log('Desk storage unavailable');setTimeout(start,30000).unref()}
 }
 async function tick(){
  if(!ready||sending||!team())return
  sending=true
  try{
   const pending=await serial(async()=>{
    const d=await read()
    const rows=d.rows.filter(x=>!x.closed||Date.now()-x.closed<30*86400000)
    if(rows.length!==d.rows.length){d.rows=rows;await db.put(path,d)}
    return rows.filter(x=>x.pending).map(x=>x.id)
   })
   for(const id of pending){
    await team().deliver(id)
    await serial(async()=>{
     const d=await read(),x=d.rows.find(x=>x.id===id)
     if(x){delete x.pending;await db.put(path,d)}
    })
   }
  }catch{console.log('Desk retry scheduled')}finally{sending=false}
 }
 const timer=setInterval(tick,60000);timer.unref()
 async function submit(fields){
  if(!ready)fail(503)
  await serial(async()=>{
   const d=await read(),at=Date.now()
   d.rows.unshift({...fields,id:++d.seq,at,consent:fields.consent||'callback-v2',pending:true,status:0,assignee:'',events:[],rev:0})
   await db.put(path,d)
  })
  void tick()
 }
 async function handle(req,res){
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('X-Robots-Tag','noindex, nofollow')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'sha256-"+digest+"'; style-src 'unsafe-inline'; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self' https://web.telegram.org https://*.web.telegram.org")
  const send=(code,v={})=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(v))}
  const route=req.url.split('?')[0]
  if(req.method==='GET'&&['/desk','/desk.js'].includes(route)){
   res.setHeader('Content-Type',route==='/desk'?'text/html; charset=utf-8':'application/javascript; charset=utf-8')
   if(route==='/desk'){
    res.setHeader('Vary','Accept-Encoding')
    if((req.headers['accept-encoding']||'').split(',').some(v=>v.trim()==='gzip')){
     res.setHeader('Content-Encoding','gzip')
     return res.end(compressed)
    }
    return res.end(html)
   }
   return res.end(script)
  }
  if(route!=='/desk/api'||req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(403)
  try{
   let raw=''
   req.setEncoding('utf8')
   for await(const part of req){raw+=part;if(raw.length>16000)fail(413)}
   let b
   try{b=JSON.parse(raw)}catch{fail(400)}
   if(!team()||!ready)fail(503)
   for(const [k,v] of sessions)if(v.until<Date.now())sessions.delete(k)
   const login=b.action==='login'
   const uid=login?verify(b.init,token):sessions.get(req.headers.authorization)?.uid
   if(!uid)fail(401)
   const boss=uid===owner
   let people=[{id:owner,name:'Владелец'}],warning=false
   // Only the verified owner can read before the staff membership check.
   const ownerRead=boss&&(login||b.action==='list')
   const [roster,snapshot]=await Promise.all([
    team().roster().catch(()=>{if(!boss)fail(403);warning=true;return {rows:[]}}),
    ownerRead?serial(read):null
   ])
   people.push(...roster.rows)
   const actor=people.find(p=>p.id===uid)
   if(!actor)fail(403)
   let session
   if(login){
    session=randomUUID()
    sessions.set(session,{uid,until:Date.now()+3600000})
   }
   const rows=snapshot?snapshot.rows:await serial(async()=>{
    const d=await read()
    if(!['login','list'].includes(b.action)){
     const x=d.rows.find(x=>x.id===b.id)
     if(!x||b.rev!==x.rev)fail(409)
     let note=''
     if(b.action==='delete'){
      if(!boss)fail(403)
      d.rows=d.rows.filter(y=>y!==x)
     }else{
      if(b.action==='comment'&&typeof b.note==='string'&&b.note.trim()&&b.note.length<=500)note=b.note.trim()
      else if(b.action==='assign'&&x.status!==2){
       const person=people.find(p=>p.id===b.to)
       if(!person||(!boss&&(b.to!==uid||x.assignee&&x.assignee!==uid)))fail(403)
       x.assignee=b.to;x.status=1;note='В работе · '+person.name
      }else if(b.action==='status'&&[0,2].includes(b.value)){
       if(!boss&&x.assignee&&x.assignee!==uid)fail(403)
       x.status=b.value
       if(x.status===2){x.closed=Date.now();x.assignee||=uid;note='Закрыта'}
       else{delete x.closed;x.assignee='';note='Возвращена в новые'}
      }else fail(400)
      x.rev++
      x.events.push({at:Date.now(),by:actor.name,note})
     }
     await db.put(path,d)
    }
    return d.rows
   })
   send(200,{session,uid,boss,people,warning,rows})
  }catch(e){send(e.status||503)}
 }
 return {handle,submit,start,ready:()=>ready,notifications:()=>!!team(),menuReady:()=>menu,setMenu:()=>{menu=true}}
}
