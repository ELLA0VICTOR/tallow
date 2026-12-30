import {redis,fly,round,rehearsal} from './common'
export function cost(r:any){
 const result=r.cpu_time_sec*.0385/36+r.reserved_memory_byte_sec/1e9*.021875/36+r.hot_storage_byte_sec/2**30*.000683/36+r.storage_write_requests/2000+(r.storage_byte_sec||0)/2**30*.000027/36
 if(!Number.isFinite(result)||result<0)throw Error()
 return round(result)
}
export const initial={house:15.2154316,porch:3.5827628,at:'2026-12-29T20:23:26Z',partial:true}
export async function refresh(){
 const db=redis()
 if(!await db.set('usage-lock','1',{nx:true,ex:300}))return
 const end=new Date(Date.now()-6*60000).toISOString()
 const start=end.slice(0,7)+'-01T00:00:00.000Z'
 const data=await fly('usage?group_by=sprite&start='+start+'&end='+end,'USAGE')
 const measured=(role:string)=>cost(data.usage.find((v:any)=>v.sprite_ref==='default/tallow-'+role))
 const house=measured('house'),porch=measured('porch')
 await db.set('snapshot',{house,porch,at:end,partial:data.partial})
 await db.set('used-house',Math.max(0,house-initial.house))
 const pending=await db.hgetall<Record<string,{from:string,to:string,live:number}>>('unsettled')||{}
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
 await db.hdel('unsettled',id)
 }
}
export async function meter(){
 const db=redis()
 const [snap,pending]=await Promise.all([db.get<typeof initial>('snapshot'),db.hgetall<Record<string,{live:number}>>('unsettled')])
 const s=snap||initial
 const visitor=round(s.porch+Object.values(pending||{}).reduce((n,r)=>n+r.live,0))
 const house=round(s.house+(rehearsal()?.2291164:0))
 const life=Math.max(0,round(100-visitor-house))
 const stale=Date.now()-Date.parse(s.at)>1200000
 return {s,visitor,house,life,stale}
}
