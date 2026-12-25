import {randomBytes,randomInt,createHmac} from 'node:crypto'
import {moved,primary,legacy} from './domains.mjs'
export function team(api,owner,bot,token,issue){
 const codes=new Map(),pending=new Map()
 const button=(text,callback_data)=>({text,callback_data})
 const app={text:'Заявки',web_app:{url:'https://'+primary+'/desk'}}
 const menu=[[app],[button('Редактировать сайт','site')],[button('👥 Сотрудники','list')],[button('➕ Добавить сотрудника','add')],[button('🔄 Проверить доступ','list')]]
 const say=(chat_id,text,rows=[])=>api('sendMessage',{chat_id,text,protect_content:true,...(rows.length?{reply_markup:{inline_keyboard:rows}}:{})})
 const admin=(text,rows=menu)=>say(owner,text,rows)
 const name=u=>[u.first_name,u.last_name,u.username?'@'+u.username:''].filter(Boolean).join(' ').replace(/[\p{C}\p{Z}]+/gu,' ').trim().slice(0,55)||'Сотрудник'
 const label=x=>x.name+' · '+x.id
 const sign=s=>createHmac('sha256',token).update(owner+'|'+s).digest('hex').slice(0,32)
 const format=rows=>{
  const body=['YODA · Доступ к новым заявкам',...rows.map(label),'Для управления нажмите /admin. Не открепляйте это сообщение.'].join('\n')
  return body+'\n'+sign(body)
 }
 async function roster(){
  const chat=await api('getChat',{chat_id:owner})
  if(chat.type!=='private'||String(chat.id)!==owner)throw Error('owner')
  const m=chat.pinned_message
  if(!m)return {rows:[],mid:null}
  const bad=()=>{throw Error('pin')}
  if(m.from?.id!==bot||!m.text)bad()
  const rows=m.text.split('\n').slice(1,-2).map(line=>{
   const match=line.match(/^(.+) · ([1-9]\d{0,15})$/u)
   if(!match||match[2]===owner)bad()
   return {id:match[2],name:match[1]}
  })
  if(format(rows)!==m.text)bad()
  return {rows,mid:m.message_id}
 }
 async function save({rows,mid}){
  const text=format(rows)
  if(mid)await api('editMessageText',{chat_id:owner,message_id:mid,text})
  else{
   const m=await say(owner,text)
   await api('pinChatMessage',{chat_id:owner,message_id:m.message_id,disable_notification:true})
  }
  if(format((await roster()).rows)!==text)throw Error('pin')
 }
 const prune=()=>{for(const store of [codes,pending])for(const [k,v] of store)if(v.until<Date.now())store.delete(k)}
 async function confirm(x,remove){
  pending.clear()
  const key=randomBytes(12).toString('hex')
  pending.set(key,{x,remove,until:Date.now()+300000})
  return admin((remove?'Закрыть доступ к заявкам для ':'Разрешить доступ ко всем сохранённым заявкам и телефонам клиентов для ')+label(x)+'?',[[button(remove?'Отключить':'Разрешить','yes:'+key),button('Отмена','home')]])
 }
 async function handle(update){
  const q=update.callback_query,m=q?q.message:update.message,u=q?q.from:m?.from
  if(!u||u.is_bot||m?.chat?.type!=='private'||m.chat.id!==u.id)return
  const id=String(u.id),text=(m.text||'').trim()
  if(m.date&&!q&&Date.now()/1000-m.date>600)return
  if(q)api('answerCallbackQuery',{callback_query_id:q.id}).catch(()=>{})
  prune()
  if(text==='/orders'&&!q)return say(id,'Yoda · Медведково',[[app]])
  if(id!==owner){
   if(q||!/^\/(start|code)(@YodaMedvedkovobot)?$/i.test(text))return
   let code=[...codes].find(([,v])=>v.id===id)?.[0]
   if(!code){
    if(codes.size>=500)return
    do{code=String(randomInt(10000000,100000000))}while(codes.has(code))
    codes.set(code,{id,name:name(u),until:Date.now()+600000})
   }
   return say(id,'Код сотрудника Yoda: '+code+'\nПередайте код лично руководителю. Срок действия — 10 минут с момента выдачи. Код сам по себе не даёт доступа к заявкам.')
  }
  const action=q?.data||text
  if(issue&&(action==='/site'||action==='site')){
   if(!q&&m.date&&Date.now()/1000-m.date>120)return
   const code=issue(),domain=moved?primary:legacy
   const prefix='Yoda · Вход в админку\n\n'
   return api('sendMessage',{
    chat_id:owner,protect_content:true,
    text:prefix+code+'\n\nКод действует 5 минут. Скопируйте его и вставьте на '+domain+'/admin. Никому не передавайте код.',
    entities:[{type:'code',offset:prefix.length,length:code.length}],
    reply_markup:{inline_keyboard:[
     [{text:'Скопировать код',copy_text:{text:code}}],
     [{text:'Открыть админку',url:'https://'+domain+'/admin'}]
    ]}
   })
  }
  if(['home','/start','/admin','/menu'].includes(action)){
   pending.clear()
   return admin('Yoda Медведково · Управление доступом\nВы всегда получаете заявки. После подтверждения сотрудник видит все сохранённые заявки. Открыть список — /orders.')
  }
  if(action==='add'||action==='/add'){
   pending.clear()
   return admin('Попросите сотрудника открыть @YodaMedvedkovobot и отправить /start. Пришлите сюда его 8-значный код. Перед подтверждением сверьте имя и Telegram ID.',[[button('Назад','home')]])
  }
  if(!q&&/^\d{8}$/.test(text)){
   const x=codes.get(text)
   if(!x)return admin('Код не найден или истёк. Попросите сотрудника отправить /start ещё раз.')
   codes.delete(text)
   return confirm({id:x.id,name:x.name},false)
  }
  if(action==='list'||action==='/staff'){
   pending.clear()
   const {rows}=await roster()
   return admin(rows.length?'Доступ к заявкам есть у вас и сотрудников ниже. Выберите, кого отключить.':'Только вы получаете заявки.',[...rows.map(x=>[button('Отключить · '+label(x),'del:'+x.id)]),[button('Добавить','add'),button('Назад','home')]])
  }
  if(q&&action?.startsWith('del:')){
   const x=(await roster()).rows.find(x=>x.id===action.slice(4))
   return x?confirm(x,true):admin('Сотрудник уже отключён.')
  }
  if(q&&action?.startsWith('yes:')){
   const op=pending.get(action.slice(4))
   if(!op)return admin('Подтверждение устарело. Начните заново.')
   const {x,remove}=op,r=await roster()
   const exists=r.rows.some(y=>y.id===x.id)
   pending.clear()
   if(exists!==remove)return admin(exists?'Доступ уже есть.':'Доступ уже закрыт.')
   if(remove)r.rows=r.rows.filter(y=>y.id!==x.id)
   else{
    if(r.rows.length>=25)return admin('Список заполнен. Можно добавить до 25 сотрудников.')
    const user=await api('getChat',{chat_id:x.id})
    if(user.type!=='private'||String(user.id)!==x.id)throw Error('recipient')
    r.rows.push(x)
   }
   await save(r)
   return admin((remove?'Доступ закрыт. Ранее полученные сообщения останутся у сотрудника. ':'Доступ к заявкам открыт. ')+label(x))
  }
 }
 async function update(item){
  try{await handle(item)}catch(e){
   if(String((item.callback_query||item.message)?.from?.id)===owner)
    await admin(e.message==='pin'?'Не удалось проверить закреплённый список. Рассылка сотрудникам остановлена. Проверьте закрепление списка YODA.':'Действие не подтверждено. Проверьте список сотрудников и повторите попытку.').catch(()=>{})
  }
 }
 const alert=async(chat,id)=>{
  const text='Yoda · Новая заявка №'+id,url=app.web_app.url+'?id='+id
  const msg=await say(chat,text,[[{text:'Открыть заявку',web_app:{url}}]])
  const buttons=msg?.reply_markup?.inline_keyboard?.flat()
  if(msg?.text===text&&String(msg.chat?.id)===String(chat)&&buttons?.length===1&&buttons[0].web_app?.url===url&&buttons[0].text==='Открыть заявку')
   console.log('Desk notice confirmed',id,chat===owner?'owner':'staff')
  else console.log('Desk notice response incomplete')
 }
 async function copies(text){
  let rows
  try{rows=(await roster()).rows}
  catch{await say(owner,'Не удалось проверить список сотрудников. Эта заявка отправлена только вам.').catch(()=>{});return}
  await Promise.all(rows.map(async x=>{
   try{await alert(x.id,text)}catch{await say(owner,'Доставка сотруднику не подтверждена: '+label(x)).catch(()=>{})}
  }))
 }
 async function deliver(text){
  if(!Number.isSafeInteger(text))throw Error()
  await alert(owner,text)
  copies(text).catch(()=>{})
 }
 async function run(onMenu=()=>{}){
  await api('setChatMenuButton',{menu_button:{type:'web_app',...app}}).then(()=>{onMenu();console.log('Desk menu ready')}).catch(()=>console.log('Desk menu unavailable'))
  await api('setMyCommands',{scope:{type:'chat',chat_id:owner},commands:[{command:'orders',description:'Открыть заявки'},{command:'site',description:'Редактировать сайт'},{command:'admin',description:'Управление сотрудниками'},{command:'staff',description:'Список и отзыв доступа'},{command:'add',description:'Добавить сотрудника'}]}).catch(()=>console.log('Command menu unavailable'))
  const commands=await api('getMyCommands',{scope:{type:'chat',chat_id:owner}}).catch(()=>[])
  if(commands.some(cmd=>cmd.command==='admin'))console.log('Owner commands confirmed')
  let offset=0,first=true
  console.log('Admin polling started')
  for(;;){
   try{
    const items=await api('getUpdates',{offset,timeout:6,allowed_updates:['message','callback_query']})
    if(first){console.log('Admin updates connected');first=false}
    for(const item of items){await update(item);offset=item.update_id+1}
    if(!items.length)await new Promise(r=>setTimeout(r,500))
   }catch{await new Promise(r=>setTimeout(r,5000))}
  }
 }
 return {update,deliver,run,roster,copies}
}
