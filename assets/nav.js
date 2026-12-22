const more=document.getElementById('more'),bar=document.querySelector('.glassbar')
document.addEventListener('click',e=>{if(!more.contains(e.target)||e.target.closest('a'))more.open=false})
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&more.open){more.open=false;more.querySelector('summary').focus()}})
const tabs=bar.querySelector('.tabs'),current=tabs.querySelector('[aria-current]')
if(current)tabs.scrollLeft=current.offsetLeft-tabs.offsetLeft-16
const finish=document.querySelector('.finish'); const updateBar=()=>{document.body.classList.toggle('scrolled',window.scrollY>100);if(finish)document.body.classList.toggle('pastAction',finish.getBoundingClientRect().bottom<150)}
window.addEventListener('scroll',updateBar,{passive:true});updateBar()

const ends=()=>bar.classList.toggle('atEnd',tabs.scrollLeft+tabs.clientWidth>=tabs.scrollWidth-3)
tabs.addEventListener('scroll',ends,{passive:true});new ResizeObserver(ends).observe(tabs);ends()
