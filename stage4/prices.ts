// Windows controller. Only accept complete Fly intervals checked by reconcile().
import {readdirSync,existsSync,readFileSync,writeFileSync,mkdirSync} from "node:fs"
import {total} from "../src/counts.ts"
import {units} from "../src/price.ts"
import {reconcile} from "../src/reconcile.ts"
import type {Event} from "./timeline.ts"

const root=".local/runs/"
const read=(name:string)=>JSON.parse(readFileSync(root+name,"utf8").replace(/^\uFEFF/,""))
const pending:Record<string,any>[]=[],history=[],results:Record<string,any>[]=[],audit=[]
const revisions:{house:unknown[],porch:unknown[]}={house:[],porch:[]}
const runFiles=readdirSync(root).filter(name=>/^[a-z]+\d+(?:step[0-4])?\.json$/.test(name))
for(const name of runFiles){
  const run=read(name)
  const role=run.sprite==="tallow-house"?"house":"porch"
  const fly=name.replace(".json",".fly.json")
  if(!existsSync(root+fly)){
    for(const j of run.jobs){
      const live=units(total(j.live)),price=Math.round(j.price*1e9)
      if(j.events.at(-1)?.cents!==Math.min(price,live)/1e7)throw Error("Missing estimated receipt")
      pending.push({id:j.job,kind:j.kind,price,live,source:"estimated",state:j.state,seconds:j.seconds,
        reason:j.reason,check:j.check,events:j.events,from:j.from,to:j.to})
    }
    continue
  }
  const reports=read(fly).reports
  const report=reconcile(run,reports)
  const windows=reports.map((r:typeof reports[number])=>{
    const {cpu_time_sec,reserved_memory_byte_sec,hot_storage_byte_sec,storage_read_requests,
      storage_write_requests,storage_delete_requests,last_recorded_at,sprite_ref}=r.usage[0]
    return {start:r.start,end:r.end,partial:r.partial,sprite_ref,last_recorded_at,cpu_time_sec,reserved_memory_byte_sec,
      hot_storage_byte_sec,storage_read_requests,storage_write_requests,storage_delete_requests}
  })
  audit.push({id:run.prefix,sprite:run.sprite,windows,jobs:run.jobs.map((j:any)=>({id:j.job,start:j.from,end:j.to})),
    totalUSD:report.measured,awakeUSD:report.awake,differenceUSD:report.difference})
  const items=[]
  const time=name.replace(".json",".time")
  const elapsed=existsSync(root+time)?JSON.parse(readFileSync(root+time,"utf16le").replace(/^\uFEFF/,"")).ms/1000:null
  for(const [index,j] of run.jobs.entries()){
    const row=report.lines.find(l=>l.index===index)!
    const price=Math.round(j.price*1e9),actual=units(row.dollars)
    items.push({id:j.job,start:j.from,end:j.to,dollars:row.dollars})
    const cents=Math.min(price,actual)/1e7
    const events:Event[]=j.events.map((e:Event)=>["sealed","failed","stopped","asleep"].includes(e.type)?{...e,cents}:e)
    if(events.at(-1)?.cents!==cents||events[0].type!=="woke"||events.at(-1)?.type!=="asleep"||
       events.some((e,i)=>e.say.length>60||e.t_ms<(events[i-1]?.t_ms??0)))throw Error("Incomplete timeline")
    const mismatch=j.kind==="paperwork"&&j.check?.synthetic && (j.check.missing!==1||j.check.doubles!==1||j.check.review!==0||j.check.strays!==1)
    const sample={id:j.job,kind:j.kind,index:j.index,...(mismatch?{review:"Incomplete fixture check"}:{}),count:j.kind==="voice"&&j.check?.seconds?Math.ceil(j.check.seconds):j.count??1,state:j.state,price,live:units(total(j.live)),units:actual,seconds:j.seconds,coldSeconds:elapsed}
    history.push(sample)
    results.push({...sample,events,check:j.check,reason:j.reason,stage:j.stage})
  }
  revisions[role].push({id:run.prefix,items,gapIds:run.gaps,awake:report.awake,measured:report.measured})
}
mkdirSync("stage4/evidence",{recursive:true})
for(const [role,rows] of Object.entries(revisions))writeFileSync(".local/"+role+"-revisions.json",JSON.stringify(rows))
writeFileSync("stage4/evidence/pending.json",JSON.stringify(pending,null,2)+"\n")
writeFileSync("stage4/prices.json",JSON.stringify(history,null,2)+"\n")
writeFileSync("stage4/evidence/results.jsonl",results.map(r=>JSON.stringify(r)+"\n").join(""))
writeFileSync("stage4/evidence/usage.jsonl",audit.map(r=>JSON.stringify(r)+"\n").join(""))
console.log(JSON.stringify({runs:runFiles.length,settled:revisions.house.length+revisions.porch.length,jobs:history.length}))

for(const name of runFiles.filter(s=>/^night\d+step4\.json$/.test(s))){
  const {plan,night}=read(name)
  const jobs=plan.map((p:{id:string})=>[...results,...pending].find(r=>r.id===p.id))
  if(jobs.some((j:any)=>!j))continue
  let step=-1,sum=0
  const events=night.map((e:Event,i:number)=>{
    if(i===0 || step<0&&e.type==="reading")return e
    if(e.type==="woke")step++
    if(step>=jobs.length)throw Error("Missing job")
    const amount=Math.min(jobs[step].price,jobs[step].units??jobs[step].live)
    const cost=["sealed","failed","stopped","asleep"].includes(e.type)?amount/1e7:
      jobs[step].events.find((j:Event)=>j.type===e.type&&j.say===e.say)?.cents??0
    if(i===night.length-1)return {...e,cents:sum/1e7}
    const value={...e,cents:sum/1e7+cost}
    if(e.type==="asleep")sum+=amount
    return value
  })
  if(step!==jobs.length-1||events.at(-1).cents!==sum/1e7||events.some((e:Event,i:number)=>i&&e.t_ms<events[i-1].t_ms))
    throw Error("Night event mismatch")
  const rows=jobs.map((j:any)=>({id:j.id,kind:j.kind,state:j.state,price:j.price/1e7,cost:Math.min(j.price,j.units??j.live)/1e7,cost_is:j.source??"from Fly.io's count",check:j.check}))
  writeFileSync("stage4/evidence/"+name.replace("step4",""),JSON.stringify({list:plan,events,
    receipt:{rows,price:plan.reduce((v:number,p:{price:number})=>v+p.price,0)/1e7,cost:sum/1e7}},null,2)+"\n")
}
