import {birth,lifetime,real} from './life'
import {redis,fly,round,rehearsal} from './common'
export function cost(r:any){
 const result=r.cpu_time_sec*.0385/36+r.reserved_memory_byte_sec/1e9*.021875/36+r.hot_storage_byte_sec/2**30*.000683/36+r.storage_write_requests/2000+(r.storage_byte_sec||0)/2**30*.000027/36
 if(!Number.isFinite(result)||result<0)throw Error()
 return round(result)
}
export const initial={house:15.2154316,porch:3.5827628,at:'2026-12-29T20:23:26Z',partial:true}
export async function refresh(){
 const db=redis(),live=!rehearsal(),suffix=live?':real':''
 const last=await db.get<typeof initial>('snapshot'+suffix)
 if(last&&Date.now()-Date.parse(last.at)<660000)return
 // A failed refresh must release its lease soon enough for the next visitor.
 if(!await db.set('usage-lock'+suffix,'1',{nx:true,ex:15}))return
 const end=new Date(Date.now()-6*60000).toISOString()
 if(live&&!real(Date.parse(end)))return
 const start=live?new Date(birth).toISOString():end.slice(0,7)+'-01T00:00:00.000Z'
 const data=await fly('usage?group_by=sprite&start='+start+'&end='+end,'USAGE')
 const measured=(role:string)=>{const r=data.usage.find((v:any)=>v.sprite_ref==='default/tallow-'+role);return r?cost(r):0}
 const house=measured('house'),porch=measured('porch')
 if(live){
 if(Date.parse(data.start)!==birth||Date.parse(data.end)!==Date.parse(end))throw Error()
 await db.eval(`local old=cjson.decode(redis.call('get',KEYS[1]) or '{}')
 local n=cjson.decode(ARGV[1])
 for _,k in ipairs({'house','porch'}) do n[k]=math.max(n[k],old[k] or 0) end
 if not old.at or n.at>old.at then redis.call('set',KEYS[1],cjson.encode(n)) end
 return 1`,['snapshot:real'],[JSON.stringify({house,porch,at:end,partial:data.partial})])
 }else{
 await db.set('snapshot',{house,porch,at:end,partial:data.partial})
 await db.set('used-house',Math.max(0,house-initial.house))
 }
 const pending=await db.hgetall<Record<string,{from:string,to:string,live:number}>>('unsettled'+suffix)||{}
 for(const [id,x] of Object.entries(pending).filter(([,x])=>x.to<=end).slice(0,12)){
 const r=await fly('usage/tallow-porch?start='+x.from+'&end='+x.to,'USAGE')
 if(r.partial!==false||r.usage.length!==1||r.usage[0].sprite_ref!=='default/tallow-porch'||Date.parse(r.start)!==Date.parse(x.from)||Date.parse(r.end)!==Date.parse(x.to))continue
 const job=await db.get<any>('job:'+id)
 if(job?.result){
 const c=Math.min(job.result.receipt.price,cost(r.usage[0]))
 job.result.receipt.cost=c;job.result.receipt.cost_is="from Fly.io's count"
 job.cents_live=c
 for(const event of job.events)if(['sealed','stopped','failed','asleep'].includes(event.type))event.cents=c
 await db.set('job:'+id,job,{keepTtl:true})
 }
 await db.hdel('unsettled'+suffix,id)
 }
}
export async function meter(){
 const db=redis(),live=!rehearsal(),suffix=live?':real':''
 const [snap,pending,h,p]=await Promise.all([db.get<typeof initial>('snapshot'+suffix),db.hgetall<Record<string,{live:number}>>('unsettled'+suffix),db.get<number>('owner-burn'),db.get<number>('visitor-burn')])
 const s=snap||(live?{house:0,porch:0,at:new Date(birth).toISOString(),partial:true}:initial)
 const visitor=live?Math.max(s.porch,Number(p)/1e7):round(s.porch+Object.values(pending||{}).reduce((n,r)=>n+r.live,0))
 const house=live?Math.max(s.house,Number(h)/1e7):round(s.house+.2291164)
 const life=lifetime(house,visitor)
 const stale=Date.now()-Date.parse(s.at)>1200000
 return {s,visitor,house,life,stale}
}
