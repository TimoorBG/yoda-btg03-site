(()=>{
const version=new URL(document.currentScript.src).search
const stage=document.currentScript.yodaStage||document.getElementById('mechanism'),canvas=stage.querySelector('canvas'),status=stage.querySelector('output'),toggle=stage.querySelector('.toggle'),hint=stage.querySelector('.explain')
let scene,opened=true,part='',seen=true
const motion=matchMedia('(prefers-reduced-motion: reduce)')
const buttons=Array.from(stage.querySelectorAll('[data-piece]'))
function update(instant=false){
 stage.dataset.assembly=opened?'open':'closed'
 canvas.setAttribute('aria-label',opened?'iPhone 12 в разборе':'iPhone 12 в сборе')
 toggle.textContent=opened?'Собрать':'Разобрать'
 toggle.setAttribute('aria-pressed',String(opened))
 buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.piece===part)))
 const sel=buttons.find(b=>b.dataset.piece===part)
 hint.textContent=sel?sel.dataset.text:opened?'Нажмите на телефон, чтобы собрать его.':'Нажмите «Разобрать», чтобы увидеть детали.'
 if(scene){scene.setHighlight(part,instant);if(scene.isOpen!==opened)scene.open(opened,instant)}
}
toggle.onclick=()=>{opened=!opened;part='';update()}
buttons.forEach(b=>b.onclick=()=>{opened=true;part=part===b.dataset.piece?'':b.dataset.piece;update()})
const viewport=stage.querySelector('.viewport')
viewport.onclick=()=>toggle.click()
update()
function fallback(){
 scene?.setActive(false);scene=null
 stage.dataset.state='failure';status.textContent='Схема';update()
}
async function load(){
try{
 const [{default:ih},response]=await Promise.all([import('./engine.js'+version),fetch('assets/models/iphone12.glb')])
 if(!response.ok)throw Error('model')
 scene=await ih(canvas,await response.arrayBuffer(),{reducedMotion:()=>motion.matches})
 scene.setActive(seen&&!document.hidden)
 stage.dataset.state='ready';status.textContent='3D';update(motion.matches)
 canvas.addEventListener('webglcontextlost',fallback)
}catch(err){console.warn(err);fallback()}
}
new IntersectionObserver(entries=>{seen=entries[0].isIntersecting;scene?.setActive(seen&&!document.hidden)}).observe(stage)
document.addEventListener('visibilitychange',()=>scene?.setActive(seen&&!document.hidden))
let requested=false
function activate(){
 if(requested)return
 requested=true
 stage.dataset.state='loading'
 status.textContent='Загрузка 3D…'
 load()
}
stage.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')activate()})
for(const event of ['pointerdown','focusin','click'])stage.addEventListener(event,activate,{once:true})

})();
