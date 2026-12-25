'use strict'
const $=s=>document.querySelector(s),main=$('main'),nav=$('nav'),msg=$('#msg')
let session,data,tab=0,stage=0,filter='',search='',focusId=Number(new URLSearchParams(location.search).get('id')),busy=false,period=1
const labels=['Новые','В работе','Закрытые'],types=['Ремонт','Скупка','Покупка']
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const time=v=>new Date(v).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'})
const btn=(a,t,c='')=>'<button data-op="'+a+'" class="'+c+'">'+esc(t)+'</button>'
const init=new URLSearchParams(location.hash.slice(1)).get('tgWebAppData')
history.replaceState(null,'',location.pathname)
async function request(action,extra={}){
 if(busy)return
 busy=true;msg.textContent='Обновляем…'
 const x=data?.rows.find(x=>x.id===focusId)
 try{
  const r=await fetch('/desk/api',{method:'POST',headers:{'Content-Type':'application/json',...(session?{Authorization:session}:{})},body:JSON.stringify({action,id:x?.id,rev:x?.rev,...extra}),signal:AbortSignal.timeout(30000)})
  if([401,403].includes(r.status)){
   data=null;session=null;nav.replaceChildren();$('#refresh').hidden=true
   main.textContent='Нет доступа. Закройте приложение и откройте его заново через бота. Для подключения сотрудника отправьте /start и передайте код владельцу.'
   msg.textContent='';return
  }
  if(r.status===409){msg.textContent='Заявка уже изменена. Нажмите «Обновить».';return}
  if(!r.ok)throw Error()
  data=await r.json();session=data.session||session
  if(!data.rows.some(x=>x.id===focusId))focusId=0
  $('#refresh').hidden=false
  render()
 }catch{msg.textContent='Нет подтверждения. Обновите список перед повтором.'}finally{busy=false}
}
function render(){
 msg.textContent=data.warning?'Список сотрудников временно недоступен.':''
 nav.innerHTML=(data.boss?['Заявки','Статистика','Управление']:['Заявки']).map((v,i)=>btn('tab'+i,v,i===tab?'on':'')).join('')
 if(tab===2){
  main.innerHTML='<h1>Управление</h1><article><h2>Команда</h2>'+data.people.map(p=>'<p>'+esc(p.name)+' · '+esc(p.id)+'</p>').join('')+'<p>В чате с ботом отправьте /add для подключения или /staff для отзыва доступа. Сотрудники видят все сохранённые заявки.</p></article><article><h2>Редактор сайта</h2><p>Получите одноразовый код командой /site в личном чате с ботом.</p><a class="call" href="/admin" target="_blank" rel="noopener">Открыть редактор</a></article><p>Закрытые заявки удаляются через 30 дней. Время московское.</p>';return
 }
 if(tab===1){
  const now=new Date(Date.now()+10800000)
  const since=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),period===30?1:now.getUTCDate()-(period===7?(now.getUTCDay()+6)%7:0))-10800000
  const rows=data.rows.filter(x=>x.at>=since)
  main.innerHTML='<h1>Статистика</h1><div class="line tabs">'+['Сегодня','Неделя','Месяц'].map((v,i)=>btn('period'+[1,7,30][i],v,period===[1,7,30][i]?'on':'')).join('')+'</div><small>Поступило с '+time(since)+' МСК · без удалённых</small><article><h2>Всего · '+rows.length+'</h2>'+[labels,types].map((list,j)=>list.map((v,i)=>'<p class="line">'+v+'<b>'+rows.filter(x=>x[j?'type':'status']===i).length+'</b></p>').join('')).join('<hr>')+'</article><h2>По ответственным</h2>'+data.people.map(p=>'<p class="line">'+esc(p.name)+'<b>'+rows.filter(x=>x.assignee===p.id).length+'</b></p>').join('');return
 }
 if(focusId){main.innerHTML=btn('back','← К списку')+'<div id="cards"></div>';cards();return}
 main.innerHTML='<h1>Заявки</h1><input id="find" placeholder="Телефон или номер заявки" type="search" value="'+esc(search)+'"><div class="line tabs">'+labels.map((v,i)=>'<button data-op="stage'+i+'" class="'+(stage===i?'on':'')+'"><b>'+data.rows.filter(x=>x.status===i).length+'</b>'+v+'</button>').join('')+'</div><select id="type"><option value="">Все обращения</option>'+types.map((v,i)=>'<option value="'+i+'">'+v+'</option>').join('')+'</select><div id="cards"></div>'
 $('#type').value=filter;$('#type').onchange=e=>{filter=e.target.value;cards()}
 $('#find').oninput=e=>{search=e.target.value;cards()};cards()
}
function cards(){
 const q=search.replace(/\D/g,'').replace(/^8(?=\d{10}$)/,'7')
 const rows=data.rows.filter(x=>focusId?x.id===focusId:(filter===''||String(x.type)===filter)&&(q?x.phone.includes(q)||String(x.id).includes(q):stage===x.status))
 $('#cards').innerHTML=rows.map(x=>{
  const who=data.people.find(p=>p.id===x.assignee)?.name
  const mine=data.boss||!x.assignee||x.assignee===data.uid
  let body='<article>'+(x.status!==2&&Date.now()-x.at>=90*86400000?'<strong>Проверьте актуальность заявки · 90 дней и более</strong>':'')+'<div class="line"><strong>№ '+x.id+' · '+types[x.type]+'</strong><small>'+time(x.at)+'</small></div><h2>'+esc(x.device+' '+x.model)+'</h2><p>'+esc(x.detail)+'</p><p>'+labels[x.status]+' · '+esc(who||(x.assignee?'Бывший сотрудник':'Не назначен'))+'</p><a class="call" href="tel:'+esc(x.phone)+'">Позвонить '+esc(x.phone)+'</a>'
  if(!focusId)return body+btn('open'+x.id,'Открыть →')+(x.status===0?btn('take'+x.id,'Взять в работу','hot'):'')+'</article>'
  if(mine)body+=x.status===2?btn('reset','Открыть снова'): (x.status===0?btn('take'+x.id,'Взять в работу','hot'):'')+btn('close','Закрыть заявку')
  if(data.boss&&x.status!==2&&!data.warning)body+='<div><select id="person">'+data.people.map(p=>'<option value="'+p.id+'" '+(x.assignee===p.id?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select>'+btn('assign','Назначить')+'</div>'
  return body+'<h2>История</h2><small>Получена '+time(x.at)+' · согласие '+esc(x.consent)+'</small>'+x.events.map(e=>'<div class="event"><small>'+time(e.at)+' · '+esc(e.by)+'</small><p>'+esc(e.note)+'</p></div>').join('')+'<textarea id="note" maxlength="500" placeholder="Комментарий для команды"></textarea>'+btn('comment','Добавить комментарий','on')+(data.boss?btn('delete','Удалить заявку'):'')+'</article>'
 }).join('')||'<p>Заявок пока нет</p>'
}
document.onclick=e=>{
 if(busy||!data)return
 const b=e.target.closest('button');if(!b)return
 const op=b.dataset.op||'',n=Number(op.replace(/\D/g,''))
 if(b.id==='refresh')return request('list')
 if(op.startsWith('tab')){tab=n;focusId=0}
 if(op.startsWith('stage')){stage=n;search=''}
 if(op.startsWith('period'))period=n
 if(op.startsWith('open'))focusId=n
 if(op==='back')focusId=0
 if(op.startsWith('take')){focusId=n;render();return request('assign',{to:data.uid})}
 if(op==='assign')return request('assign',{to:$('#person').value})
 if(op==='comment'){if($('#note').value.trim())request('comment',{note:$('#note').value});return}
 if(op==='reset'||op==='close')return request('status',{value:op==='close'?2:0})
 if(op==='delete'){if(confirm('Удалить заявку №'+focusId+' и всю историю без возможности восстановления?'))request('delete');return}
 render();window.scrollTo(0,0)
}
function signal(eventType){
 const payload=JSON.stringify({eventType,eventData:{}})
 if(window.TelegramWebviewProxy)window.TelegramWebviewProxy.postEvent(eventType,'{}')
 else if(window.external?.notify)window.external.notify(payload)
 else if(parent!==window)parent.postMessage(payload,'*')
}
try{signal('web_app_ready');signal('web_app_expand')}catch{}
if(init)request('login',{init})
else main.textContent='Откройте «Заявки» в личном чате с @YodaMedvedkovobot.'

let expiry
function lock(){
 data=null;session=null;nav.replaceChildren();$('#refresh').hidden=true
 main.textContent='Сеанс завершён. Откройте приложение заново через бота.'
}
setTimeout(lock,3600000)
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){expiry=setTimeout(lock,300000);main.style.visibility='hidden'}
 else{clearTimeout(expiry);main.style.visibility='';if(session&&!busy&&!$('#note')?.value)request('list')}
})
