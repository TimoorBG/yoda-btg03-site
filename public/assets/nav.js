(()=>{
 const bar=document.querySelector('.glassbar'),tabs=bar.querySelector('.tabs'),more=bar.querySelector('#more')
 const footer=document.querySelector('footer'),dock=document.querySelector('.actiondock .orderNow')
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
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
   pill.style.height=a.offsetHeight+'px'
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
  const positions=new Map()
  let entry=history.state?.yoda??0
  history.replaceState({yoda:entry},'',location.href)
  history.scrollRestoration='manual'
  const save=()=>positions.set(entry,scrollY)
  window.addEventListener('scroll',save,{passive:true})
  const render=(url,next,back,restore)=>{
   const direction=r.direction(id,next,back)
   const change=next!==id
   if(change){
    const data=JSON.parse(decoder.decode(new Uint8Array(r.memory.buffer,r.content(next),r.size(next))))
    const tpl=document.createElement('template')
    tpl.innerHTML=data.body
    const slot=tpl.content.querySelector('#mechanism')
    if(slot&&stage)slot.replaceWith(stage)
    else if(slot)stage=slot
    if(document.querySelector('#box').open)document.querySelector('#box').close()
    while(bar.nextSibling&&bar.nextSibling!==footer)bar.nextSibling.remove()
    footer.before(tpl.content)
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
    document.querySelector('meta[name=description]').content=data.desc
    document.querySelector('link[rel=canonical]').href='https://btg03.ru'+(url.pathname==='/index.html'?'/':url.pathname)
    for(const link of bar.querySelectorAll('a')){
     if(link.pathname===url.pathname&&!link.hash&&!link.classList.contains('brand'))link.setAttribute('aria-current','page')
     else link.removeAttribute('aria-current')
    }
    finish=document.querySelector('.finish')
    id=next
   }
   more.open=false
   const target=url.hash&&document.getElementById(decodeURIComponent(url.hash.slice(1)))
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
   const title=document.querySelector('h1')
   if(change&&title&&!target){title.tabIndex=-1;title.focus({preventScroll:true})}
   if(change&&!reduced.matches){
    for(let n=bar.nextElementSibling;n&&n!==footer;n=n.nextElementSibling){
     const box=n.getBoundingClientRect()
     if(box.bottom<0||box.top>innerHeight)continue
     n.animate?.([{opacity:.45,translate:(direction*18)+'px 5px'},{opacity:1,translate:'0px 0px'}],{duration:225,easing:'cubic-bezier(.2,.8,.25,1)'})
    }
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
