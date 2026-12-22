import {randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {allowedOrigin} from './domains.mjs'
import {store} from './storage.mjs'
import {publish} from './static.mjs'
const schema=JSON.parse(readFileSync(new URL('./edit-schema.json',import.meta.url)))
const html=readFileSync(new URL('./manage.html',import.meta.url))
const deals={smartfony:'Смартфоны',planshety:'Планшеты',noutbuki:'Ноутбуки',chasy:'Умные часы'}
const rnd=()=>randomBytes(24).toString('hex')
const check=ok=>{if(!ok)throw Error('invalid')}
const word=(s,n)=>{check(typeof s==='string'&&s.length<=n);return s.trim()}
const money=v=>{check(/^[1-9]\d{0,6}$/.test(String(v)));return Number(v)}
export function validate(data){
 const out={exact:[],pages:{},services:[],products:[],promos:{}}
 for(const [key] of schema.rows){
  if(data[key]===''||data[key]==null)continue
  out[key]=money(data[key])
  if(data.exact?.includes(key))out.exact.push(key)
 }
 for(const [id,p] of Object.entries(data.pages||{})){
  check(Object.hasOwn(schema.pages,id))
  const heading=word(p.heading||'',115),desc=word(p.desc||'',650)
  if(heading||desc)out.pages[id]={heading,desc}
 }
 for(const x of data.services||[]){
  const name=word(x.name,100)
  check(name&&Object.hasOwn(schema.pages,x.page))
  out.services.push({name,page:x.page,price:money(x.price),min:!!x.min})
 }
 for(const x of data.products||[]){
  const name=word(x.name,85)
  check(name&&Number.isInteger(x.kind)&&x.kind>=0&&x.kind<8)
  out.products.push({name,kind:x.kind,price:money(x.price),note:word(x.note||'',250),visible:!!x.visible})
 }
 for(const [id,x] of Object.entries(data.promos||{})){
  if(!x.note&&!x.end)continue
  check(Object.hasOwn(deals,id)&&word(x.note,160)&&/^\d{4}-\d\d-\d\d$/.test(x.end)&&Number.isFinite(Date.parse(x.end)))
  out.promos[id]={note:x.note.trim(),end:x.end}
 }
 check(out.services.length<=100&&out.products.length<=100)
 return out
}
export function manager(storage=store(),origin='https://yoda-medvedkovo.ru'){
 const sessions=new Map()
 let code,until=0,tries=0,live=validate({}),draft=validate({}),previous=null,rev=rnd(),ready=false,busy=false
 const path='catalog/state.json'
 const issue=()=>{
  code=randomBytes(8).toString('hex')
  until=Date.now()+300000;tries=0
  return code
 }
 async function load(){
  if(!storage){console.log('Catalog credentials missing');return}
  try{
   const state=await storage.get(path)
   if(state){
    live=validate(state.live)
    draft=validate(state.draft)
    previous=state.previous?validate(state.previous):null
    rev=state.rev
    publish(live)
   }else{
    await storage.put('diagnostics/check.json',{site:'Yoda'})
    check((await storage.get('diagnostics/check.json'))?.site==='Yoda')
   }
   ready=true
   console.log('Catalog storage ready')
  }catch(e){console.log(/^Storage \d+$/.test(e.message)?e.message:'Catalog unavailable');setTimeout(load,45000).unref()}
 }
 async function handle(req,res){
  const route=req.url.split('?')[0]
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('X-Robots-Tag','noindex, nofollow')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
  const send=(n,data)=>{res.writeHead(n,{'Content-Type':'application/json;charset=utf-8'});res.end(JSON.stringify(data))}
  if(req.method==='GET'&&['/admin','/admin/'].includes(route)){
   res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});return res.end(html)
  }
  if(req.method!=='GET'&&(req.method!=='POST'||req.headers.origin!==allowedOrigin(req,origin)||req.headers['content-type']!=='application/json'))return send(403,{})
  const sid=req.headers.cookie?.match(/(?:^|; *)__Host-yoda=([a-f0-9]{48})(?:;|$)/)?.[1]
  for(const [key,end] of sessions)if(Date.now()>=end)sessions.delete(key)
  const cookie=(id,age)=>res.setHeader('Set-Cookie','__Host-yoda='+id+'; Path=/; Max-Age='+age+'; Secure; HttpOnly; SameSite=Strict')
  let data
  if(req.method==='POST'){
   try{
    let raw='';req.setEncoding('utf8')
    for await(const part of req){raw+=part;check(raw.length<150000)}
    data=JSON.parse(raw);check(data&&typeof data==='object')
   }catch{return send(400,{error:'Проверьте размер и формат данных.'})}
   if(route==='/admin/login'){
    if(!code||Date.now()>until||++tries>8||data.code!==code)return send(401,{error:'Код неверный или устарел. Отправьте /site боту.'})
    code=null
    const id=rnd();sessions.set(id,Date.now()+8*3600000);cookie(id,28800)
    return send(200,{ok:true})
   }
  }
  if(!sessions.has(sid))return send(401,{error:'Войдите заново через бота.'})
  if(req.method==='POST'&&route==='/admin/logout'){sessions.delete(sid);cookie('',0);return send(200,{})}
  const view=()=>({draft,rev,previous:!!previous,ready,changed:JSON.stringify(validate(draft))!==JSON.stringify(validate(live))})
  if(req.method==='GET'&&route==='/admin/data')return send(200,{...schema,deals,...view()})
  if(req.method!=='POST'||!['/admin/save','/admin/publish','/admin/restore','/admin/discard'].includes(route))return send(404,{})
  if(!ready)return send(503,{error:'Хранилище не подключено. Данные не записаны.'})
  if(busy||data.rev!==rev)return send(409,{error:'Есть более свежие изменения. Обновите страницу.'})
  busy=true
  try{
   const next={rev:rnd(),live,draft,previous}
   if(route==='/admin/save')next.draft=validate(data.draft)
   if(route==='/admin/discard')next.draft=live
   if(route==='/admin/restore'){check(previous);next.draft=previous}
   if(route==='/admin/publish'){next.previous=live;next.live=draft}
   await storage.put(path,next)
   if(route==='/admin/publish')publish(next.live)
   ;({live,draft,previous,rev}=next)
   send(200,view())
  }catch(e){send(400,{error:e.message==='invalid'?'Проверьте названия, суммы и даты акций.':'Запись не подтверждена. Проверьте соединение и обновите страницу.'})}
  finally{busy=false}
 }
 return {issue,load,handle,ready:()=>ready}
}

