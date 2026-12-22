import {AwsClient} from 'aws4fetch'
const url='https://s3.twcstorage.ru/yoda-btg03-catalog/'
export function store(env=process.env){
 const accessKeyId=env.S3_ACCESS_KEY?.trim(),secretAccessKey=env.S3_SECRET_KEY?.trim()
 if(!accessKeyId||!secretAccessKey)return null
 const s3=new AwsClient({accessKeyId,secretAccessKey,region:'ru-1',service:'s3',retries:1})
 async function request(name,body){
  const init={method:body?'PUT':'GET',signal:AbortSignal.timeout(12000),redirect:'error'}
  if(body){init.body=JSON.stringify(body);init.headers={'content-type':'application/json'}}
  const r=await s3.fetch(url+name,init)
  if(!body&&r.status===404&&(await r.text()).includes('NoSuchKey'))return null
  if(!r.ok)throw Error('Storage '+r.status)
  return body?true:await r.json()
 }
 return {get:name=>request(name),put:(name,value)=>request(name,value)}
}
