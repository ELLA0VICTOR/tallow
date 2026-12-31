import {wake,ownerBudget,birth,real} from './life'
import {meter} from './usage'
import {randomUUID,randomBytes,createHash} from 'node:crypto'
import {NextRequest,NextResponse} from 'next/server'
import {redis,signed,fly,secret,digest,equal,deny,json,idPattern,round,throttle,rehearsal} from './common'
import {prices} from './rehearsal.json'
import {put} from '@vercel/blob'
import {cost as measured} from './usage'
async function reconcileHouse(plan:any){
 const db=redis()
 let revised=false
 for(const row of plan.rows){
  if(!row.from||!row.to||row.state!=='done'||Date.now()-Date.parse(row.to)<360000||row.cost_is)continue
  if(!await db.set('check:'+row.id,1,{ex:300,nx:true}))continue
  try{
   const r=await fly('usage/tallow-house?start='+row.from+'&end='+row.to,'USAGE')
   if(r.partial!==false||r.usage.length!==1||r.usage[0].sprite_ref!=='default/tallow-house'||
    Date.parse(r.start)!==Date.parse(row.from)||Date.parse(r.end)!==Date.parse(row.to))continue
   row.cost=Math.min(row.price,measured(r.usage[0]))
   row.cost_is="from Fly.io's count"
   for(const e of row.events)if(['sealed','asleep'].includes(e.type))e.cents=row.cost
   revised=true
   const publicRow=await db.hget<any>('shelf',row.id)
   if(publicRow)await db.hset('shelf',{[row.id]:{...publicRow,cost:row.cost,cents:row.cost,cost_is:row.cost_is}})
  }catch{ /* Keep the original receipt on incomplete usage. */ }
 }
 if(revised){
  plan.receipt.cost=round(plan.rows.reduce((n:number,r:any)=>n+r.cost,0))
  plan.receipt.given_back=round(plan.receipt.agreed-plan.receipt.cost-plan.receipt.held)
  await db.set('plan:'+plan.id,plan)
 }
 return plan
}
async function remote(path:string,body?:object){
 const r=await signed('HOUSE',path,body)
 if(!r.ok)deny('The house refused this request ('+r.status+').',409)
 return r
}
const key='__Host-tallow'
const prefix='sprites/tallow-house/automations/tallow-'
async function schedule(plan:any){
 const names:string[]=[]
 try{
 for(let i=0;i<plan.jobs.length;i++){
 const secondLook=plan.jobs[i].kind==='watch' && plan.jobs.slice(0,i).some((j:any)=>j.kind==='watch'&&j.source===plan.jobs[i].source)
 const date=new Date(wake(plan.start_at,i,secondLook)),name=prefix+plan.id.slice(0,12)+'-'+i
 const expression=[date.getUTCMinutes(),date.getUTCHours(),date.getUTCDate(),date.getUTCMonth()+1,'*'].join(' ')
 const action={type:'exec',argv:['sudo','-n','bash','/opt/tallow/stage5/house/wake.sh',plan.id,String(i)],after:'sleep',timeout:220}
 names.push(name)
 const result=await fly(name,'HOUSE','PUT',{when:{type:'cron',expression,timezone:'UTC'},action})
 if(!Number.isFinite(Date.parse(result.data?.next_run_at))||Math.abs(Date.parse(result.data?.next_run_at)-date.valueOf())>60000)throw Error()
 }
 await redis().set('alarms:'+plan.id,names)
 }catch{
 await Promise.allSettled(names.map(n=>fly(n,'HOUSE','DELETE')))
 const cancelled=await (await remote('/stop/'+plan.id,{})).json()
 await redis().set('plan:'+plan.id,cancelled)
 deny('The scheduled start could not be confirmed.',409)
 }
}
const terminal=(p:any)=>['done','partly','stopped'].includes(p.state)
async function syncPlan(id:string){
 const db=redis()
 const fresh=await (await remote('/plan/'+id)).json()
 if(fresh.id!==id||!Array.isArray(fresh.rows))throw Error()
 await db.set('plan:'+id,fresh)
 if(real(Date.parse(fresh.start_at))){
 for(const r of fresh.rows)if(r.to)await db.eval("if redis.call('setnx',KEYS[1],1)==1 then return redis.call('incrby','owner-burn',ARGV[1]) end return 0",['counted:'+r.id],[Math.round(r.cost*1e7)])
 }
 const alarms=await db.get<string[]>('alarms:'+id)||[]
 for(const [i,name] of alarms.entries()){
 if(name===prefix+id.slice(0,12)+'-'+i&&(terminal(fresh)||fresh.rows[i]?.to))
 await fly(name,'HOUSE','DELETE')
 }
 if(terminal(fresh))await db.del('alarms:'+id)
 return fresh
}
export async function house(req:NextRequest,path:string){
 const db=redis(),post=req.method==='POST'
 if(path==='finished'&&post){
 // A notification cannot supply a result. Only a signed read of a pending
 // private plan may change a receipt. No identifiers are placed in public URLs.
 const {id,index}=await req.json()
 if(!idPattern.test(id)||!Number.isInteger(index)||index<0||index>9)deny('Unavailable.',404)
 const p=await db.get<any>('plan:'+id)
 if(!p?.rows[index]||Date.parse(p.start_at)>Date.now())deny('Unavailable.',404)
 if(p.rows[index].to&&!await db.exists('alarms:'+id))return json({ok:true})
 if(!await db.set('notify:'+id+':'+index,1,{ex:2,nx:true}))deny('Wait.',429)
 const fresh=await syncPlan(id)
 if(!fresh.rows[index].to)deny('Pending.',409)
 await db.set('received:'+id+':'+index,Date.now(),{ex:86400})
 return json({ok:true})
 }
 if(path==='login'&&post){
 await throttle(req,'signin',10)
 if(await db.get('locked'))deny('Sign-in is locked for one hour.',429)
 const {key:input}=await req.json()
 const hash=createHash('sha256').update(String(input)).digest('hex')
 if(!equal(hash,(await db.get<string>('login-hash'))||'disabled')||!await db.set('used:'+hash,1,{nx:true})){
 const n=await db.incr('attempts')
 if(n>=5){await db.set('locked',1,{ex:3600});await db.del('attempts')}
 deny('That link is unavailable.',403)
 }
 const cookie=randomBytes(32).toString('hex')
 await db.set('admin:'+digest(cookie),1,{ex:30*86400})
 await db.del('attempts')
 const res=NextResponse.json({ok:true})
 res.cookies.set(key,cookie,{secure:true,httpOnly:true,sameSite:'strict',path:'/',maxAge:30*86400})
 return res
 }
 const session=req.cookies.get(key)?.value
 if(!session||!await db.get('admin:'+digest(session)))deny('Sign in on this computer.',401)
 if(path==='history'){
 const ids=await db.lrange<string>('plans',0,19)
 const plans=ids.length?await db.mget<any[]>(...ids.map(id=>'plan:'+id)):[]
 for(const [i,p] of plans.slice(0,3).entries()){
 if(!p||terminal(p))continue
 const next=p.rows.findIndex((r:any)=>!r.to)
 const due=wake(p.start_at,next,next>0&&p.rows[next]?.kind==='watch'&&p.rows.slice(0,next).some((r:any)=>r.kind==='watch'))
 if(next>=0&&Date.now()>due+225000&&await db.set('recover:'+p.id,1,{nx:true,ex:300})){
 try{plans[i]=await syncPlan(p.id)}catch{}
 }
 }
 for(const p of plans.slice(0,3))if(p&&['done','partly','stopped'].includes(p.state))await reconcileHouse(p)
 const draft=await db.get<any>('house-draft')
 return json({plans:plans.filter(Boolean),draft:draft&&Date.parse(draft.start_at)>Date.now()&&!await db.exists('accepted:'+draft.id)?draft:null})
 }
 if(!post && /^file\/[a-f0-9-]{36}\/\d\/[\w-]+\.(xlsx|txt|mp4|pdf)$/.test(path)){
 const r=await remote('/'+path)
 return new Response(r.body,{headers:{'Content-Type':r.headers.get('content-type')||'application/octet-stream','Cache-Control':'private,no-store'}})
 }
 if(!post)deny('Request unavailable.')
 const body=await req.json()
 if(path==='quote'){
 if(!Array.isArray(body.jobs)||!body.jobs.length||body.jobs.length>10)deny('Choose one to ten jobs.')
 const jobs=body.jobs.map((j:any)=>{
 if(!['text','brief','paperwork','bug','clips','watch'].includes(j.kind)||!j.ask?.trim()||j.ask.length>20000)deny('Check the list.')
 const kind=(j.kind==='text'?'small':j.kind) as keyof typeof prices
 return {ask:j.ask,kind:j.kind,source:j.source||'',price_cents:prices[kind].price}
 })
 const plan={id:randomUUID(),start_at:body.start_at||null,jobs,total:round(jobs.reduce((n:number,j:any)=>n+j.price_cents,0))}
 await db.set('offer:'+plan.id,plan,{ex:900});return json(plan)
 }
 if(!await db.get('enabled-house'))deny('The house is resting.')
 if(path==='options')return json(await (await remote('/options')).json())
 const {id}=body
 if(!idPattern.test(id))deny('Check the list.')
 let plan:any=await db.get('plan:'+id)
 if(path==='agree'){
 const offer=await db.get<any>('offer:'+id)
 if(!offer||plan)deny('Ask for a fresh price.')
 const start=offer.start_at?Date.parse(offer.start_at):Date.now()
 if(!Number.isFinite(start)||start>=Date.parse('2027-02-01'))deny('Choose a different time.')
 if(real(start)){
 const m=await meter()
 if(!rehearsal()&&m.stale)deny('Waiting for the latest count.')
 if(offer.total>ownerBudget-(rehearsal()?0:m.house))deny('The list would spend the reserve.')
 }else if(start>=birth-3600000||offer.total>8-Number(await db.get('used-house')))deny('Ask for a fresh price.')
 if(offer.start_at&&Date.parse(offer.start_at)<Date.now()+60000)deny('Choose a later time.')
 if(!await db.set('accepted:'+id,1,{nx:true}))deny('Already accepted.')
 try{
 plan=await (await remote('/plan',{id,jobs:offer.jobs,...(offer.start_at?{start_at:offer.start_at}:{now:true})})).json()
 }catch(e){
 // Future plans are idempotent by UUID. The same offer may be retried
 // if the signed registration failed before any alarm was created.
 if(offer.start_at)await db.del('accepted:'+id)
 throw e
 }
 await db.set('plan:'+id,plan);await db.lpush('plans',id)
 if(offer.start_at)await schedule(offer)
 const draft=await db.get<any>('house-draft')
 if(draft?.id===id)await db.del('house-draft')
 return json(plan)
 }
 if(!plan)deny('Unknown list.')
 if(path==='status'&&!terminal(plan))return json(await syncPlan(id))
 if(path==='status'||path==='stop'){
 if(['done','partly','stopped'].includes(plan.state)&&!await db.exists('alarms:'+id))return json(await reconcileHouse(plan))
 plan=await (await remote((path==='status'?'/plan/':'/stop/')+id,path==='stop'?{}:undefined)).json()
 await db.set('plan:'+id,plan)
 if(['done','partly','stopped','stopping'].includes(plan.state)){
 for(const name of await db.get<string[]>('alarms:'+id)||[])await fly(name,'HOUSE','DELETE')
 await db.del('alarms:'+id)
 }
 return json(plan)
 }
 if(path==='show'){
 const row=plan.rows[body.index]
 if(!row||row.kind==='paperwork'||row.state!=='done'||!row.files.length||typeof body.title!=='string'||!body.title.trim()||typeof body.note!=='string'||/@|https?:|[\\/]|[A-Za-z0-9_-]{30}/.test(body.title+body.note))deny('Check the public title and note.')
 let url=row.files[0].url
 if(!/^https:\/\/github.com\/ELLA0VICTOR\/trove\/pull\/[1-5]$/.test(url)){
 if(!url.startsWith('/file/'+id+'/'))deny('Missing file.')
 const r=await remote(url),pathname='shelf/'+randomUUID()+'-public.'+row.files[0].name.split('.').pop()
 await put(pathname,r.body!,{access:'private',contentType:r.headers.get('content-type')||'application/octet-stream'})
 url='/api/file/'+pathname
 }
 const item={id:row.id,by:'victor',title:body.title.slice(0,90),note:body.note.slice(0,200),kind:({clips:'film',bug:'bugfix',paperwork:'papers',watch:'watch'} as Record<string,string>)[row.kind]||'letter',finished_at:row.to,check:'passed',cents:row.cost,cost_is:'estimated',life_after:await db.get('life'),public_url:url}
 await db.hset('shelf',{[row.id]:item})
 return json({ok:true})
 }
 deny('Request unavailable.')
}
