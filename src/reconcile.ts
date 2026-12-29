import { delta, forecast, total, verified, settled as settledBucket, cap, type Profile, type Parts, type Report } from "./counts.ts"
import { emptyUsage, type Usage } from "./cost.ts"

export type Run = { sprite?:"tallow-house"|"tallow-porch", start:string, end:string, seconds:number, raw:Usage, live:Parts,mb?:number,profile?:Profile,
  jobs:Array<{job:string,from:string,to:string,seconds:number,raw:Usage,live:Parts,mb?:number,price:number,state:string,remaining:boolean}> }
export function awakeEstimate(run:Run) {
  const used=emptyUsage()
  let seconds=0,mb=0
  for(const j of run.jobs){
    seconds+=j.seconds
    mb+=j.mb??0
    for(const k of Object.keys(used) as (keyof Usage)[]) used[k]+=j.raw[k]
  }
  return forecast(delta(run.raw,used),run.seconds-seconds,Math.max(0,(run.mb??0)-mb),run.profile)
}
export function combine(run:Run){
  const parts=awakeEstimate(run)
  for(const j of run.jobs) for(const k of Object.keys(parts) as (keyof Parts)[]) parts[k]+=j.live[k]
  return parts
}
export function windows(run:Run) {
  const spans:{start:string,end:string,name:string,index:number}[]=[]
  let next=run.start
  const gap=(end:string)=>{
    if(Date.parse(end)<Date.parse(next)) throw Error("Overlapping charges")
    if(next!==end) spans.push({start:next,end,name:"being awake",index:-1})
  }
  for(const [index,j] of run.jobs.entries()) {
    gap(j.from)
    if(!(Date.parse(j.to)>Date.parse(j.from))) throw Error("Invalid job interval")
    spans.push({start:j.from,end:j.to,name:j.job,index})
    next=j.to
  }
  gap(run.end)
  return spans
}
// A cold start can produce a storage-only boundary before the first CPU
// sample. Require both the original exact gap and an independent proof by
// subtraction. Never extend this exception to a job or a whole run.
export function boundary(run:Run,report:Report,start:string,end:string){
  if(!run.sprite || !(end===run.end || start===run.start) ||
     !windows(run).some(w=>w.index===-1&&w.start===start&&w.end===end) ||
     !(Date.parse(end)-Date.parse(start)<=15 && Date.parse(end)>Date.parse(start)) ||
     report.partial!==false || report.start!==start || report.end!==end ||
     report.usage.length!==1)throw Error("Invalid boundary")
  const row=report.usage[0]
  if(![run.sprite,"default/"+run.sprite].includes(row.sprite_ref??"") ||
     row.start!==start || row.end!==end || row.last_recorded_at!==null ||
     row.cpu_time_sec!==0 || row.reserved_memory_byte_sec!==0 || row.hot_storage_byte_sec!==0)
    throw Error("Unverified boundary")
  return settledBucket(row)
}
export function reconcile(run:Run,reports:Report[]) {
  const spans=windows(run)
  for(const row of [run,...run.jobs]) {
    const expected=row===run && run.profile?combine(run):forecast(row.raw,row.seconds,row.mb??0,run.profile)
    for(const k of Object.keys(expected) as (keyof Parts)[])
      if(row.live[k]!==expected[k]) throw Error("Changed live reading")
  }
  if(reports.length!==spans.length+1) throw Error("Missing settlement reports")
  const settled=verified(reports[0],run.start,run.end,run.sprite)
  const measured=total(settled)
  if(!(measured>0)) throw Error("Empty report")
  let residual=false
  const lines=spans.map((span,i)=>{
    let cost:Parts
    try{cost=verified(reports[i+1],span.start,span.end,run.sprite)}catch{
      if(residual||span.index!==-1)throw Error("Unverified interval")
      cost=boundary(run,reports[i+1],span.start,span.end)
      residual=true
    }
    const job=run.jobs[span.index]
    return {...span,estimated:job?.live,settled:cost,dollars:total(cost),
      ...(job && total(cost)>job.price?{miscount:total(cap(cost,job.price).over)}:{}),
      adjustment:job?total(job.live)-total(cost):undefined}
  })
  if(residual){
    for(const key of ["cpu_time_sec","reserved_memory_byte_sec","hot_storage_byte_sec","storage_read_requests",
       "storage_write_requests","storage_delete_requests"] as const){
      const sum=reports.slice(1).reduce((v,r)=>v+r.usage[0][key],0)
      const whole=reports[0].usage[0][key]
      if(Math.abs(sum-whole)>1e-10*Math.max(1,whole))throw Error("Boundary does not reconcile")
    }
  }
  const jobs=lines.filter(l=>l.index>=0)
  const awake=lines.filter(l=>l.index<0).reduce((a,l)=>a+l.dollars,0)
  const sum=jobs.reduce((a,l)=>a+l.dollars,awake)
  const charged=total(run.live)
  const ratio=(charged-measured)/measured
  const liveAwake=total(awakeEstimate(run))
  const liveSum=run.jobs.reduce((v,j)=>v+total(j.live),liveAwake)
  if(Math.abs(liveSum-charged)>1e-10) throw Error("Live cost mismatch")
  return {lines,live:run.live,settled,awake,liveAwake,charged,measured,ratio,sum,
    difference:sum-measured,passes:measured>=0.01 && charged>=0.01 && ratio>=0 && ratio<=0.15 &&
      Math.abs(sum-measured)<=0.0001,
    safeToContinue:measured>=0.01 && charged>=0.01 && ratio>=0 && ratio<=0.25 && Math.abs(sum-measured)<=0.0001}
}
