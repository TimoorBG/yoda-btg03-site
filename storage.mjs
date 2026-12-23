import {createHash} from 'node:crypto'
import {AwsClient} from 'aws4fetch'
const url='https://s3.twcstorage.ru/yoda-btg03-catalog/'
export function store(env=process.env){
 const accessKeyId=env.S3_ACCESS_KEY?.trim(),secretAccessKey=env.S3_SECRET_KEY?.trim()
 if(!accessKeyId||!secretAccessKey)return null
 const s3=new AwsClient({accessKeyId,secretAccessKey,region:'ru-1',service:'s3',retries:1})
 async function request(name,body){
  const init={method:body?'PUT':'GET',signal:AbortSignal.timeout(12000),redirect:'error'}
  if(body){init.body=JSON.stringify(body);init.headers={'content-type':'application/json'}}
  init.headers={...init.headers,'x-amz-content-sha256':createHash('sha256').update(init.body||'').digest('hex')}
  const r=await s3.fetch(url+name,init)
  if(!r.ok){
   const code=(await r.text()).match(/<Code>([A-Za-z]{2,45})<[/]Code>/)?.[1]||'Unknown'
   if(!body&&r.status===404&&code==='NoSuchKey')return null
   console.log('S3 status',init.method,r.status,code)
   throw Error('Storage '+r.status)
  }
  return body?true:await r.json()
 }
 return {get:name=>request(name),put:(name,value)=>request(name,value)}
}
