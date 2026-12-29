// Windows controller. Only accept complete Fly intervals checked by reconcile().
import {readdirSync,existsSync,readFileSync,writeFileSync,mkdirSync} from "node:fs"
import {total} from "../src/counts.ts"
import {units} from "../src/price.ts"
import {reconcile} from "../src/reconcile.ts"
import type {Event} from "./timeline.ts"

const root=".local/runs/"
const read=(name:string)=>JSON.parse(readFileSync(root+name,"utf8").replace(/^\uFEFF/,""))
const history=[],results=[],audit=[]
const revisions:{house:unknown[],porch:unknown[]}={house:[],porch:[]}
const runFiles=readdirSync(root).filter(name=>/^[a-z]+\d+\.json$/.test(name))
for(const name of runFiles){
  const run=read(name)
  const role=run.sprite==="tallow-house"?"house":"porch"
  const fly=name.replace(".json",".fly.json")
  if(!existsSync(root+fly)) continue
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
    const sample={id:j.job,kind:j.kind,index:j.index,count:j.kind==="voice"&&j.check?.seconds?Math.ceil(j.check.seconds):j.count??1,state:j.state,price,live:units(total(j.live)),units:actual,seconds:j.seconds,coldSeconds:elapsed}
    history.push(sample)
    results.push({...sample,events,check:j.check,reason:j.reason,stage:j.stage})
  }
  revisions[role].push({id:run.prefix,items,gapIds:run.gaps,awake:report.awake,measured:report.measured})
}
mkdirSync("stage4/evidence",{recursive:true})
for(const [role,rows] of Object.entries(revisions))writeFileSync(".local/"+role+"-revisions.json",JSON.stringify(rows))
writeFileSync("stage4/prices.json",JSON.stringify(history,null,2)+"\n")
writeFileSync("stage4/evidence/results.jsonl",results.map(r=>JSON.stringify(r)+"\n").join(""))
writeFileSync("stage4/evidence/usage.jsonl",audit.map(r=>JSON.stringify(r)+"\n").join(""))
console.log(JSON.stringify({runs:runFiles.length,settled:revisions.house.length+revisions.porch.length,jobs:history.length}))
