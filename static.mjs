import {readFileSync,readdirSync} from 'node:fs'
import {extname} from 'node:path'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
const root=new URL('./public/',import.meta.url)
const types={'.wasm':'application/wasm','.html':'text/html; charset=utf-8','.png':'image/png','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.ttf':'font/ttf','.glb':'model/gltf-binary','.txt':'text/plain; charset=utf-8','.xml':'application/xml'}
const files=new Map()
for(const path of readdirSync(root,{recursive:true})){
 const ext=extname(path)
 if(!types[ext])continue
 const key='/'+path.replaceAll('\\','/')
 const bytes=readFileSync(new URL(key.slice(1),root))
 const tag='W/"'+createHash('sha256').update(bytes).digest('hex').slice(0,24)+'"'
 files.set(key,{bytes,tag,type:types[ext],gz:['.wasm','.html','.css','.js','.txt','.xml'].includes(ext)?gzipSync(bytes):null})
}
export function serve(req,res){
 const pathname=req.url.split('?')[0]
 const file=files.get(pathname==='/'?'/index.html':pathname)
 if(!file)return false
 const {bytes,tag,type,gz}=file
 const encoded=gz&&/\bgzip\b/.test(req.headers['accept-encoding']||'')
 const body=encoded?gz:bytes
 res.setHeader('Content-Type',type)
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Cache-Control',pathname.startsWith('/assets/')?'public,max-age=3600':'no-cache')
 res.setHeader('ETag',tag)
 res.setHeader('Vary','Accept-Encoding')
 if(req.headers.host?.split(':')[0]!=='btg03.ru')res.setHeader('X-Robots-Tag','noindex')
 if(req.headers['if-none-match']===tag){res.writeHead(304);res.end();return true}
 if(encoded)res.setHeader('Content-Encoding','gzip')
 res.setHeader('Content-Length',body.length)
 res.end(req.method==='HEAD'?undefined:body)
 return true
}
