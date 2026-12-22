export const primary='yoda-medvedkovo.ru',legacy='btg03.ru'
export const origin='https://'+primary
export const hostname=req=>(req.headers.host||'').split(':')[0].toLowerCase()
export const allowedOrigin=(req,fallback)=>hostname(req)===legacy?'https://'+legacy:fallback
export let moved=false
export function redirect(req,res,enabled=moved){
 const host=hostname(req),path=req.url.split('?')[0]
 if(!['GET','HEAD'].includes(req.method)||!req.url.startsWith('/'))return false
 if(host===primary&&path==='/index.html'){
  res.writeHead(301,{Location:origin+'/'+req.url.slice(path.length)})
  res.end()
  return true
 }
 if(host!=='www.'+primary&&!(host===legacy&&enabled))return false
 if(host===legacy&&(/^\/yandex_[a-f0-9]+\.html$/.test(path)||path==='/health'||path==='/robots.txt'||path.startsWith('/assets/')||path.startsWith('/admin/')))return false
 const dest=path==='/index.html'?'/'+req.url.slice(path.length):req.url
 res.writeHead(301,{Location:origin+dest,'Cache-Control':'max-age=300'})
 res.end()
 return true
}
// Keep the previous site available while DNS and TLS are being provisioned.
export async function checkPrimary(){
 try{
  const response=await fetch(origin+'/sitemap.xml',{redirect:'error',signal:AbortSignal.timeout(9000)})
  if(response.ok&&(await response.text()).includes('<loc>'+origin+'/telefony.html</loc>')){
   moved=true
   console.log('Primary domain verified')
   return
  }
 }catch{}
 setTimeout(checkPrimary,90000).unref()
}
