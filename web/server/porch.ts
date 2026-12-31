import {browserLimit,networkLimit,closed,type Closure} from '../lib/quota'
import {daily,jobsPerDay,canStart,real} from './life'
import {randomUUID,randomBytes} from 'node:crypto'
import {NextRequest} from 'next/server'
import {after} from 'next/server'
import {issueSignedToken,presignUrl,del,get} from '@vercel/blob'
import {prices} from './rehearsal.json'
import {redis,deny,json,address,digest,DAY,today,tomorrow,round,rehearsal,throttle,signed,units} from './common'
import {publicURL,preflight} from './preflight'
import {meter} from './usage'
type Offer={day:string,kind:'voice'|'page'|'robbery',price_cents:number,seconds?:number,url?:string,date?:string,owner:string}
const visitor='__Host-visitor'
const limit=closed.day
export async function capacity(req:NextRequest,m:Awaited<ReturnType<typeof meter>>,owner=digest(req.cookies.get(visitor)?.value||'')){
 const day=today(),db=redis()
 const keys=['sessions:'+day+owner,'ip:'+address(req),'jobs:'+day,'amount:'+day]
 const [session,ip,count,amount,enabled,held]=await db.mget<(number|null)[]>(...keys,'enabled-porch','visitor-held')
 const available=units((rehearsal()?21.58:53)-m.visitor)-Number(held)
 const budget=Math.floor(1e7*daily(Math.max(0,m.visitor+Number(held)/1e7-Number(amount)/1e7),day))
 const remaining=Math.min(available,budget-Number(amount))
 const unavailable=!enabled||m.stale
 const closure:Closure|null=Number(session)>=browserLimit?'browser':
  Number(ip)>=networkLimit?'network':
  !canStart(day,Date.now())||Number(count)>=jobsPerDay||remaining<units(.03)?'day':null
 return {open:!unavailable&&!closure,closure,day,keys,budget,remaining,unavailable}
}
async function allow(req:NextRequest,offer:Offer){
 let m=await meter()
 if(m.stale){try{await (await import('./usage')).refresh();m=await meter()}catch{}}
 const c=await capacity(req,m,offer.owner)
 if(c.unavailable)deny('Temporarily unavailable',503)
 if(c.closure)deny(closed[c.closure],429)
 if(units(offer.price_cents)>c.remaining)deny(limit,429)
 return c
}
export async function quote(req:NextRequest){
 await throttle(req,'price',40)
 const db=redis(),id=randomUUID(),cookie=req.cookies.get(visitor)?.value||randomBytes(24).toString('hex')
 let body:any,audio:File|undefined
 if(req.headers.get('content-type')?.startsWith('multipart/form-data')){
 const f=await req.formData()
 body=Object.fromEntries(f);audio=body.audio
 if(body.kind!=='voice')deny('Please record a voice.')
 }else body=await req.json()
 let {kind}=body
 const just=kind==='ask'
 if(just){
 const text=String(body.ask||'').slice(0,160)
 if(!text||/password|pay|buy|send money|post it|sign in/i.test(text))deny("I don't pay, post or sign in for anyone.")
 kind=/film|clip|video/i.test(text)?'clips':/bug|repo|code/i.test(text)?'bug':/paperwork|receipt/i.test(text)?'paperwork':/watch/i.test(text)?'watch':/pdf|read|brief|contract/i.test(text)?'brief':'small'
 }else if(!['voice','page','robbery'].includes(kind))deny('Unknown job.')
 const row=prices[kind as keyof typeof prices]
 const input:Offer={day:today(),kind,owner:digest(cookie),price_cents:row.price}
 if(kind==='voice'){
 const seconds=Number(body.seconds)
 if(!(audio instanceof File)||audio.size>4000000||audio.size<1||!(seconds>0&&seconds<=40))deny('Record up to 40 seconds and 4 MB.')
 input.price_cents=prices.voice.bands.find(b=>seconds<=b.until)?.price??row.price;input.seconds=seconds;input.date=/^\d{4}-\d\d-\d\d$/.test(body.date)?body.date:today()
 }else if(kind==='page'){
 try{input.url=publicURL(body.url).href}catch{deny('I only read public pages.')}
 }
 const life=(await meter()).life
 if(!just){
 await allow(req,input)
 if(audio){await throttle(req,'audio',6);await db.set('audio:'+id,Buffer.from(await audio.arrayBuffer()).toString('base64'),{ex:300})}
 await db.set('quote:'+id,input,{ex:300})
 }
 const r=json({kind,quote_id:just?null:id,price_cents:input.price_cents,usual_seconds:input.seconds?Math.ceil(7+input.seconds*.5):row.seconds,share_of_life:life?input.price_cents/life:0,refused:null})
 r.headers.set('Set-Cookie',visitor+'='+cookie+'; Secure; HttpOnly; Path=/; SameSite=Strict; Max-Age=86400')
 return r
}
export const reserve=`
if redis.call('exists',KEYS[1])==1 then return 0 end
local function n(i) return tonumber(redis.call('get',KEYS[i]) or 0) end
if n(2)>=${browserLimit} then return -3 end
if n(3)>=${networkLimit} then return -4 end
if n(4)>=tonumber(ARGV[4]) or n(5)+tonumber(ARGV[2])>tonumber(ARGV[3]) then return -1 end
if redis.call('llen',KEYS[6])>=6 then return -2 end
if ARGV[5]=='real' then
 local snap=cjson.decode(redis.call('get','snapshot:real') or '{}')
 if math.max(n(7),(snap.porch or 0)*10000000)+n(8)+tonumber(ARGV[2])>530000000 then return -1 end
 redis.call('incrby',KEYS[8],ARGV[2])
end
redis.call('set',KEYS[1],1,'EX',86400)
for i=2,4 do redis.call('incr',KEYS[i]);redis.call('expire',KEYS[i],86400) end
redis.call('incrby',KEYS[5],ARGV[2]);redis.call('expire',KEYS[5],86400)
redis.call('rpush',KEYS[6],ARGV[1]);redis.call('expire',KEYS[6],1800)
return 1`
export async function agree(req:NextRequest){
 const db=redis()
 await throttle(req,'submit',9)
 const {quote_id:q}=await req.json()
 if(typeof q!=='string'||q.length!==36)deny('Ask again for a price.')
 const offer=await db.get<Offer>('quote:'+q)
 if(!offer||offer.owner!==digest(req.cookies.get(visitor)?.value||''))deny('Ask again for a price.')
 if(offer.day!==today())deny('Ask again for a price.')
 if(!canStart(offer.day,Date.now()))deny(limit,429)
 if(offer.kind==='page'){try{await preflight(offer.url!)}catch{deny('I can only read a public page that is available.')}}
 const {keys,day,budget}=await allow(req,offer)
 if(day!==offer.day)deny('Ask again for a price.')
 const id=randomUUID()
 const n=await db.eval<(string|number)[],number>(reserve,['agreed:'+q,...keys,'queue','visitor-burn','visitor-held'],[id,units(offer.price_cents),budget,jobsPerDay,rehearsal()?'practice':'real'])
 if(n===-3)deny(closed.browser,429)
 if(n===-4)deny(closed.network,429)
 if(n!==1)deny(n===-2?'Five jobs are waiting. Try again shortly.':limit,429)
 await db.set('job:'+id,{state:'queued',events:[],cents_live:0,result:null},{ex:86400})
 after(()=>work(id,q,offer,day))
 return json({job_id:id})
}
async function permit(pathname:string,type:string){
 const validUntil=Date.now()+200000
 const options={pathname,validUntil,maximumSizeInBytes:type==='video/mp4'?20000000:1500000,allowedContentTypes:[type]}
 const token=await issueSignedToken({...options,operations:['put']})
 return (await presignUrl(token,{...options,access:'private',operation:'put',addRandomSuffix:false,allowOverwrite:false})).presignedUrl
}
async function work(id:string,q:string,offer:Offer,day:string){
 const db=redis(),start=Date.now(),key='job:'+id,events:any[]=[]
 const {owner,day:quoted,...input}=offer
 let live=0,stage='queue'
 try{
 while(await db.lindex('queue',0)!==id){
 if(Date.now()-start>95000)throw Error()
 await new Promise(r=>setTimeout(r,1500))
 }
 if(!await db.set('running',id,{ex:190,nx:true}))throw Error()
 stage='permission'
 const film=input.kind==='voice'
 const path='visitor/'+randomBytes(32).toString('hex')
 const files=film?[path+'.mp4',path+'.jpg']:input.kind==='page'?[path+'.json']:[]
 const audio=film?await db.getdel<string>('audio:'+q):undefined
 if(film&&!audio)throw Error()
 const [file,poster]=await Promise.all(files.map(f=>permit(f,f.endsWith('mp4')?'video/mp4':f.endsWith('jpg')?'image/jpeg':'application/json')))
 for(const member of files)await db.zadd('expiry',{score:Date.now()+DAY,member})
 if(!canStart(quoted,Date.now()))throw Error()
 stage='connection'
 const response=await signed('PORCH','/run',{id,...input,audio,grants:{file,poster}})
 if(!response.ok||!response.body){stage='access '+response.status;throw Error()}
 stage='runner'
 let data='',out:any
 const reader=response.body.pipeThrough(new TextDecoderStream()).getReader()
 while(true){
 const {value,done}=await reader.read()
 if(done)break
 data+=value
 const lines=data.split('\n');data=lines.pop()!
 for(const line of lines){
 if(!line)continue
 const msg=JSON.parse(line)
 if(msg.event){
 events.push(msg.event);live=Math.max(live,msg.event.cents)
 await db.set(key,{state:'running',events,cents_live:live,result:null},{ex:86400})
 }else if(msg.result)out=msg.result
 }
 }
 if(!out)throw Error()
 const cost=out.cents,expiry=Date.now()+DAY
 if(out.state==='done')for(const member of files)await db.zadd('expiry',{score:expiry,member})
 const receipt={cost,price:input.price_cents,cost_is:'estimated',check:out.check,seconds:out.metrics.elapsedSeconds}
 const result={receipt,file_url:out.state==='done'?'/api/file/'+files[0]:null,preview_url:out.state==='done'&&film?'/api/file/'+files[1]:null}
 await db.set(key,{state:out.state,events:out.events,cents_live:cost,result,reason:out.check},{ex:86400})
 if(real(Date.parse(day)))await db.eval("redis.call('incrby','visitor-burn',ARGV[1]);return redis.call('decrby','visitor-held',ARGV[2])",[],[units(cost),units(input.price_cents)])
 await db.hset(real(Date.parse(day))?'unsettled:real':'unsettled',{[id]:{from:out.from,to:out.to,live:cost}})
 await db.incrby('amount:'+day,units(cost)-units(input.price_cents))
 await db.lpush('performance',{kind:input.kind,seconds:input.seconds,...out.metrics,elapsed:receipt.seconds,state:out.state,failure:out.failure})
 }catch{
 await db.set(key,{state:'failed',events,cents_live:live,reason:'The job could not finish. Please try again later.',result:null},{ex:86400})
 await db.lpush('performance',{stage,kind:input.kind})
 }finally{
 await db.del('audio:'+q,'quote:'+q)
 await db.eval("if redis.call('get','running')==ARGV[1] then redis.call('del','running') end; return redis.call('lrem','queue',1,ARGV[1])",[],[id])
 }
}
export async function sweep(){
 const db=redis()
 const expired=await db.zrange<string[]>('expiry',0,Date.now(),{byScore:true,offset:0,count:80})
 for(const path of expired){await del(path);await db.zrem('expiry',path)}
}
export async function download(path:string){
 if(!/^(visitor\/[a-f0-9]{64}\.(mp4|jpg|json)|shelf\/[a-f0-9-]{36}-public\.(mp4|txt|pdf|xlsx))$/.test(path))deny('No file.',404)
 if(path.startsWith('visitor/')&&Number(await redis().zscore('expiry',path))<=Date.now())deny('That file has expired.',410)
 const r=await get(path,{access:'private'})
 if(!r||!r.stream)deny('No file.',404)
 return new Response(r.stream,{headers:{'Content-Type':r.blob.contentType||'application/octet-stream','Cache-Control':'private, no-store'}})
}
