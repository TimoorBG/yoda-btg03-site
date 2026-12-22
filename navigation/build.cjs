const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto')
const pub=path.resolve(__dirname,'../public'),dst=path.join(pub,'assets')
const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'yoda-nav-'))
const pages=[]
for(const file of fs.readdirSync(pub).filter(f=>f.endsWith('.html'))){
 const html=fs.readFileSync(path.join(pub,file),'utf8')
 const header=html.match(/<header.*?<\/header>/s)[0]
 const body=html.split('</header>')[1].split('<footer')[0].replace(/<script[^>]*>.*?<\/script>/gs,'')
 const title=html.match(/<title>(.*?)<\/title>/s)[1]
 const desc=html.match(/<meta name="description" content="([^"]*)"/)[1]
 const action=html.split('<aside class="actiondock"')[1].match(/onclick="([^"]+)"/)[1]
 const credit=html.match(/<small class="credit">.*?<\/small>/s)?.[0]||''
 const tab=[...header.split('class="tabs"')[1].matchAll(/<a [^>]+>/g)].findIndex(m=>m[0].includes('aria-current'))
 const data=JSON.stringify({title,desc,body,action,credit,graph:html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]})
 const key=file==='index.html'?'/':'/'+file
 fs.writeFileSync(path.join(tmp,file),data)
 pages.push('Page{path:b"'+key+'",data:include_bytes!("'+file+'"),tab:'+tab+'}')
}
const table=path.join(tmp,'pages.rs')
fs.writeFileSync(table,'static PAGES:&[Page]=&['+pages.sort().join(',')+'];')
const wasm=path.join(dst,'sections.wasm')
cp.execFileSync('rustc',['--edition=2021','--crate-type=cdylib','--target','wasm32-unknown-unknown','-C','opt-level=z','-C','panic=abort','-C','strip=symbols','-C','lto=yes',path.join(__dirname,'router.rs'),'-o',wasm],{env:{...process.env,YODA_PAGES:table}})
const ver=crypto.createHash('sha256')
for(const f of ['sections.wasm','nav.js','glass.css','teardown.js','engine.js'])ver.update(fs.readFileSync(path.join(dst,f)))
const version=ver.digest('hex').slice(0,12)
for(const file of fs.readdirSync(pub).filter(f=>f.endsWith('.html'))){
 const p=path.join(pub,file)
 const html=fs.readFileSync(p,'utf8').replace(/assets\/(nav.js|glass.css|teardown.js)(\?v=[\da-f]+)?/g,'assets/$1?v='+version)
 fs.writeFileSync(p,html)
}
for(const f of fs.readdirSync(tmp))fs.unlinkSync(path.join(tmp,f))
fs.rmdirSync(tmp)
console.log(version,pages.length,require('node:zlib').gzipSync(fs.readFileSync(wasm)).length)
