(()=>{
 const bar=document.querySelector('.glassbar'),tabs=bar.querySelector('.tabs'),more=bar.querySelector('#more')
 const footer=document.querySelector('footer'),dock=document.querySelector('.actiondock .orderNow')
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 // Keep browser focus rings for keyboard users, and give touch a local response.
 const pressable='a[href],button:not(:disabled),summary,#mechanism .viewport'
 let pressed
 function release(){
  if(!pressed)return
  const {el,light}=pressed
  pressed=null
  el.classList.remove('touching')
  if(light)light.animate([{opacity:1},{opacity:0}],{duration:210}).finished.then(()=>light.remove(),()=>light.remove())
 }
 document.addEventListener('pointerdown',e=>{
  release()
  const el=e.target.closest(pressable)
  if(!el||e.button!==0||!e.isPrimary)return
  const r=el.getBoundingClientRect()
  el.classList.add('touching')
  pressed={el}
  if(!el.animate||reduced.matches||el.matches('.viewport'))return
  const light=document.createElement('span')
  light.className='touch-light'
  light.setAttribute('aria-hidden','true')
  const container=el.closest('dialog')||document.body
  const pos={left:0,top:0}
  Object.assign(light.style,{left:r.left-pos.left+'px',top:r.top-pos.top+'px',width:r.width+'px',height:r.height+'px',borderRadius:getComputedStyle(el).borderRadius,background:'#cc611733'})
  container.append(light)
  pressed.light=light
 },{passive:true})
 for(const event of ['pointerup','pointercancel','dragstart','scroll'])document.addEventListener(event,release,{capture:true,passive:true})
 window.addEventListener('blur',release)
 const edits=JSON.parse(document.getElementById('catalog-pages')?.textContent||'{}')
 const version=new URL(document.currentScript.src).search
 let finish=document.querySelector('.finish'),stage=document.querySelector('#mechanism')
 let modelStarted=!!stage
 if(stage){
  const loader=document.querySelector('script[src*="teardown.js"]')
  if(loader)loader.yodaStage=stage
 }
 const updateBar=()=>{
  document.body.classList.toggle('scrolled',scrollY>100)
  document.body.classList.toggle('pastAction',!!finish&&finish.getBoundingClientRect().bottom<150)
 }
 const ends=()=>bar.classList.toggle('atEnd',tabs.scrollLeft+tabs.clientWidth>=tabs.scrollWidth-3)
 const pill=document.createElement('span')
 pill.className='tab-indicator'
 pill.setAttribute('aria-hidden','true')
 tabs.prepend(pill)
 function align(reveal=false){
  const a=tabs.querySelector('[aria-current]')
  pill.hidden=!a
  if(a){
   pill.style.transform='translate('+a.offsetLeft+'px,'+a.offsetTop+'px)'
   pill.style.width=a.offsetWidth+'px'
   pill.style.height='3px'
   pill.style.marginTop=(a.offsetHeight-3)+'px'
   if(reveal&&(a.offsetLeft<tabs.scrollLeft+10||a.offsetLeft+a.offsetWidth>tabs.scrollLeft+tabs.clientWidth-15)){
    tabs.scrollTo({left:a.offsetLeft-(tabs.clientWidth-a.offsetWidth)/2,behavior:reduced.matches?'instant':'smooth'})
   }
  }
  ends()
 }
 document.addEventListener('click',e=>{if(!more.contains(e.target)||e.target.closest('a'))more.open=false})
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&more.open){more.open=false;more.querySelector('summary').focus()}})
 window.addEventListener('scroll',updateBar,{passive:true})
 tabs.addEventListener('scroll',ends,{passive:true})
 if(window.ResizeObserver)new ResizeObserver(()=>align()).observe(tabs)
 updateBar();align(true)
 document.fonts.ready.then(()=>align(true))
 if(!version||!window.WebAssembly||!footer||!dock)return
 const encoder=new TextEncoder(),decoder=new TextDecoder()
 const lookup=(r,path)=>{
  const raw=encoder.encode(path)
  if(raw.length>256)return -1
  new Uint8Array(r.memory.buffer,r.input(),raw.length).set(raw)
  return r.lookup(raw.length)
 }
 async function startRouter(){
  const response=await fetch('/assets/sections.wasm'+version)
  if(!response.ok)throw Error()
  const r=(await WebAssembly.instantiate(await response.arrayBuffer())).instance.exports
  let id=lookup(r,location.pathname)
  if(id<0)return
  let pane=document.createElement('div')
  pane.className='route-pane'
  bar.after(pane)
  while(pane.nextSibling&&pane.nextSibling!==footer)pane.append(pane.nextSibling)
  const clip=document.createElement('div')
  clip.className='route-window'
  pane.before(clip)
  clip.append(pane)
  let exit
  const positions=new Map()
  let entry=history.state?.yoda??0
  history.replaceState({yoda:entry},'',location.href)
  history.scrollRestoration='manual'
  const save=()=>positions.set(entry,scrollY)
  window.addEventListener('scroll',save,{passive:true})
  const render=(url,next,back,restore)=>{
   const direction=r.direction(id,next,back)
   const change=next!==id
   exit?.remove()
   const animate=change&&!reduced.matches&&!!pane.animate
   if(change){
    const data=JSON.parse(decoder.decode(new Uint8Array(r.memory.buffer,r.content(next),r.size(next))))
    const tpl=document.createElement('template')
    tpl.innerHTML=edits[url.pathname==='/'?'/index.html':url.pathname]||data.body
    const slot=tpl.content.querySelector('#mechanism')
    if(slot&&stage){
     if(animate&&pane.contains(stage)){
      const hold=stage.cloneNode(true)
      hold.dataset.state='failure'
      stage.replaceWith(hold)
     }
     slot.replaceWith(stage)
    }
    else if(slot)stage=slot
    if(document.querySelector('#box').open)document.querySelector('#box').close()
    const previous=pane
    const top=previous.getBoundingClientRect().top
    pane=document.createElement('div')
    pane.className='route-pane'
    pane.append(tpl.content)
    previous.replaceWith(pane)
    if(animate){
     const layer=document.createElement('div')
     layer.className='route-exit'
     layer.inert=true
     layer.setAttribute('aria-hidden','true')
     layer.append(previous)
     previous.style.top=top+'px'
     document.body.append(layer)
     exit=layer
     const outgoing=layer.animate([{opacity:1,transform:'translate3d(0,0,0)'},{opacity:0,transform:'translate3d('+(-direction*26)+'px,0,0)'}],{duration:205,easing:'cubic-bezier(.36,0,.4,1)',fill:'forwards'})
     outgoing.finished.then(()=>layer.remove(),()=>layer.remove())
    }
    footer.querySelector('.credit')?.remove()
    if(data.credit)footer.insertAdjacentHTML('beforeend',data.credit)
    if(slot&&!modelStarted){
     modelStarted=true
     const script=document.createElement('script')
     script.src='/assets/teardown.js'+version
     script.yodaStage=stage
     document.body.append(script)
    }
    for(const deal of document.querySelectorAll('[data-end]'))if(Date.now()<Date.parse(deal.dataset.end+'T23:59:59.999+03:00')){deal.hidden=false;deal.nextElementSibling.hidden=true}
    dock.setAttribute('onclick',data.action)
    document.title=data.title
    if(data.graph)document.querySelector('script[type="application/ld+json"]').textContent=data.graph.replaceAll("https://yoda-medvedkovo.ru",new URL(document.querySelector('link[rel=canonical]').href).origin)
    window.dispatchEvent(new Event('yoda-page'))
    document.querySelector('meta[name=description]').content=data.desc
    document.querySelector('link[rel=canonical]').href=new URL(document.querySelector('link[rel=canonical]').href).origin+(url.pathname==='/index.html'?'/':url.pathname)
    for(const [key,value] of Object.entries({title:data.title,description:data.desc,url:document.querySelector('link[rel=canonical]').href})){
     const meta=document.querySelector('meta[property="og:'+key+'"]')
     if(meta)meta.content=value
    }
    for(const link of bar.querySelectorAll('a')){
     if(link.pathname===url.pathname&&!link.hash&&!link.classList.contains('brand'))link.setAttribute('aria-current','page')
     else link.removeAttribute('aria-current')
    }
    finish=pane.querySelector('.finish')
    id=next
   }
   more.open=false
   const target=url.hash&&pane.querySelector('#'+CSS.escape(decodeURIComponent(url.hash.slice(1))))
   const instant={behavior:'instant'}
   window.scrollTo({...instant,top:restore??0})
   updateBar()
   if(restore==null&&target){
    target.scrollIntoView(instant)
    updateBar()
    target.scrollIntoView(instant)
   }
   if(change&&url.pathname.match(/^\/(index\.html)?$/))tabs.scrollTo({left:0,behavior:reduced.matches?'instant':'smooth'})
   align(true)
   const title=pane.querySelector('h1')
   if(change&&title&&!target){title.tabIndex=-1;title.focus({preventScroll:true})}
   if(animate){
    pane.animate([
     {opacity:0,transform:'translate3d('+(direction*32)+'px,0,0)'},
     {opacity:0,offset:.12},
     {opacity:1,transform:'translate3d(0,0,0)'}
    ],{duration:325,easing:'cubic-bezier(.22,.68,.28,1)'})
   }
   save()
  }
  document.addEventListener('click',e=>{
   const a=e.target.closest('a[href]')
   if(!a||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||a.hasAttribute('download')||a.target&&a.target!=='_self')return
   const u=new URL(a.href)
   if(u.origin!==location.origin||u.search&&u.search!==location.search)return
   const next=lookup(r,u.pathname)
   if(next<0)return
   e.preventDefault()
   save()
   const previous=entry
   if(u.href!==location.href){
    entry=previous+1
    history.pushState({yoda:entry},'',u)
   }
   try{render(u,next,false)}catch{location.replace(u.href)}
  })
  window.addEventListener('popstate',e=>{
   const next=lookup(r,location.pathname)
   if(next<0||e.state?.yoda==null){location.reload();return}
   const back=e.state.yoda<entry
   entry=e.state.yoda
   try{render(new URL(location.href),next,back,positions.get(entry))}catch{location.reload()}
  })
  document.documentElement.dataset.router='ready'
 }
 startRouter().catch(()=>{})
})()
