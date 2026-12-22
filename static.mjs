import {readFileSync,readdirSync} from 'node:fs'
import {extname} from 'node:path'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {primary,legacy,moved,hostname} from './domains.mjs'
const root=new URL('./public/',import.meta.url)
const types={'.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.wasm':'application/wasm','.html':'text/html; charset=utf-8','.png':'image/png','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.ttf':'font/ttf','.glb':'model/gltf-binary','.txt':'text/plain; charset=utf-8','.xml':'application/xml'}
const files=new Map()
const verification='yandex_1d08a38e3164f3a7.html'
for(const path of [...readdirSync(root,{recursive:true}),verification]){
 const ext=extname(path)
 if(!types[ext])continue
 const key='/'+path.replaceAll('\\','/')
 const bytes=readFileSync(new URL(path===verification?'../'+path:key.slice(1),root))
 const tag='W/"'+createHash('sha256').update(bytes).digest('hex').slice(0,24)+'"'
 files.set(key,{bytes,tag,type:types[ext],gz:['.glb','.wasm','.html','.css','.js','.txt','.xml'].includes(ext)?gzipSync(bytes):null})
}
export const servePageKnown=url=>{const path=url.split('?')[0];return path==='/'||files.has(path)}
export function serve(req,res){
 const pathname=req.url.split('?')[0]
 const file=files.get(pathname==='/'?'/index.html':pathname)
 if(!file)return false
 let {bytes,tag,type,gz}=file
 if(!moved&&hostname(req)===legacy&&(/\.html$/.test(pathname)||['/','/sitemap.xml','/robots.txt'].includes(pathname))){
  bytes=Buffer.from(bytes.toString().replaceAll(primary,legacy))
  tag=tag.replace('W/"','W/"legacy-')
  gz=null
 }
 const encoded=gz&&/\bgzip\b/.test(req.headers['accept-encoding']||'')
 const body=encoded?gz:bytes
 res.setHeader('Content-Type',type)
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Cache-Control',pathname.startsWith('/assets/')?'public,max-age=3600':'no-cache')
 res.setHeader('ETag',tag)
 res.setHeader('Vary','Accept-Encoding')
 if(![primary,legacy].includes(hostname(req)))res.setHeader('X-Robots-Tag','noindex')
 if(req.headers['if-none-match']===tag){res.writeHead(304);res.end();return true}
 if(encoded)res.setHeader('Content-Encoding','gzip')
 res.setHeader('Content-Length',body.length)
 res.end(req.method==='HEAD'?undefined:body)
 return true
}
import editor from './editor.cjs'
const originals=new Map([...files].filter(([key])=>key.endsWith('.html')&&key!=='/'+verification).map(([key,f])=>[key,f.bytes.toString()]))
const body=html=>html.split('</header>')[1].split('<footer')[0].replace(/<script[^>]*>.*?<\/script>/gs,'')
const esc=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
export function publish(data){
 const pages=new Map(),edits={}
 for(const [path,base] of originals){
  const id=path==='/index.html'?'YODA':path.slice(1,-5)
  let html=editor.decorate(base,id,data)
  html=html.replace(/<span data-price="([\w-]+)">.*?<\/span>/g,(s,key)=>data[key]?'<span data-price="'+key+'">'+(data.exact.includes(key)?'':'от ')+data[key].toLocaleString('ru-RU')+' ₽</span>':s)
  if(id==='skidki')for(const [key,p] of Object.entries(data.promos)){
   const re=new RegExp('(<div class="promo" id="'+key+'"><h2>[^<]+</h2>)')
   html=html.replace(re,(_,a)=>a+'<div hidden data-end="'+p.end+'"><p>'+esc(p.note)+'</p><small>По '+p.end.split('-').reverse().join('.')+' включительно</small></div>')
  }
  if(html!==base)edits[path]=body(html)
  pages.set(path,html)
 }
 const extra=Object.keys(edits).length?'<script type="application/json" id="catalog-pages">'+JSON.stringify(edits).replaceAll('<','\\u003c')+'</script>':''
 for(const [key,html] of pages){
  const bytes=Buffer.from(html.replace('<header class="glassbar">',()=>extra+'<header class="glassbar">'))
  const tag='W/"'+createHash('sha256').update(bytes).digest('hex').slice(0,24)+'"'
  files.set(key,{bytes,tag,type:types['.html'],gz:gzipSync(bytes)})
 }
}
