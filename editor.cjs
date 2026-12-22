const fs=require('node:fs'),path=require('node:path')
const escape=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;').replaceAll('$','&#36;')
const list={},cash=n=>Number(n).toLocaleString('ru-RU')+' ₽'
function decorate(html,id,data){
 const start=html.indexOf('</header>')
 const title=/<h1>(.*?)<\/h1>/s
 const lead=/(<\/h1>(?:<div class="tag">.*?<\/div>)?<p>)([^<]*)(<\/p>)/s
 const heading=html.match(title)?.[1]?.replace(/<[^>]*>/g,'').trim()
 const desc=html.match(lead)?.[2]
 if(heading&&start!==-1){
  list[id]={heading,desc}
  const page=data.pages?.[id]
  if(page?.heading)html=html.replace(title,()=>'<h1>'+escape(page.heading)+'</h1>')
  if(page?.desc&&desc)html=html.replace(lead,(_,a,b,c)=>a+escape(page.desc)+c)
 }
 const jobs=(data.services||[]).filter(j=>id==='ceny'||j.page===id)
 if(jobs.length){
  const block='<section class="guide"><h2>Дополнительные услуги</h2>'+jobs.map(j=>'<div class="row job"><strong>'+escape(j.name)+'</strong><b>'+(j.min?'от ':'')+cash(j.price)+'</b></div>').join('')+'</section>'
  html=html.replace('<section id="address"',()=>block+'<section id="address"')
 }
 const goods=(data.products||[]).filter(x=>x.visible)
 if(id==='kupit-telefon'&&goods.length){
  const block='<div class="guide"><h2>В продаже</h2>'+goods.map(x=>'<article class="stock"><div><h3>'+escape(x.name)+'</h3><p>'+escape(x.note)+'</p><strong>'+cash(x.price)+'</strong></div><button class="main" data-model="'+escape(x.name)+'" onclick="start(2,'+x.kind+');model.value=this.dataset.model">Уточнить наличие</button></article>').join('')+'</div>'
  html=html.replace('<div class="guide"><h2>Как сравнить',()=>block+'<div class="guide"><h2>Как сравнить')
 }
 return html
}
module.exports={decorate,list}
