(()=>{
 const script=document.currentScript, stage=script.yodaStage||document.getElementById('mechanism')
 if(!stage||stage.dataset.bound)return
 stage.dataset.bound='1'
 const button=stage.querySelector('.toggle'),hint=stage.querySelector('.explain')
 let intent=null,started=false
 function fallback(){
  stage.dataset.state='failure'
  stage.querySelector('output').textContent='Схема'
  button.onclick=()=>{
   const open=stage.dataset.assembly!=='open'
   stage.dataset.assembly=open?'open':'closed'
   button.textContent=open?'Собрать':'Разобрать'
   button.setAttribute('aria-pressed',String(open))
  }
  stage.querySelector('.pieces').hidden=true
  hint.textContent='Нажмите кнопку для смены вида.'
  if(intent==='toggle')button.click()
 }
 async function load(){
  if(started)return
  started=true
  try{
   const {default:mount}=await import('./burgundy.js'+new URL(script.src).search)
   const api=mount(stage)
   if(intent==='toggle')api.toggle()
   else if(intent)api.choose(intent)
   stage.querySelector('canvas').addEventListener('webglcontextlost',fallback)
  }catch(e){console.warn(e);fallback()}
 }
 button.onclick=()=>{intent='toggle';load()}
 for(const b of stage.querySelectorAll('[data-piece]'))b.onclick=()=>{intent=+b.dataset.piece;load()}
 stage.addEventListener('focusin',load,{once:true})
 const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();load()}})
 observer.observe(stage)
})()
