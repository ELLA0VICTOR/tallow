import { delta, live, total, verified, type Parts, type Report } from "./counts.ts"
import { emptyUsage, type Usage } from "./cost.ts"

export type Run = { start:string, end:string, seconds:number, raw:Usage, live:Parts,
  jobs:Array<{job:string,from:string,to:string,seconds:number,raw:Usage,live:Parts,price:number,state:string,remaining:boolean}> }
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
export function reconcile(run:Run,reports:Report[]) {
  const spans=windows(run)
  for(const row of [run,...run.jobs]) {
    const expected=live(row.raw,row.seconds)
    for(const k of Object.keys(expected) as (keyof Parts)[])
      if(row.live[k]!==expected[k]) throw Error("Changed live reading")
  }
  if(reports.length!==spans.length+1) throw Error("Missing settlement reports")
  const settled=verified(reports[0],run.start,run.end)
  const measured=total(settled)
  if(!(measured>0)) throw Error("Empty report")
  const lines=spans.map((span,i)=>{
    const cost=verified(reports[i+1],span.start,span.end)
    const job=run.jobs[span.index]
    return {...span,estimated:job?.live,settled:cost,dollars:total(cost),
      adjustment:job?total(job.live)-total(cost):undefined}
  })
  const jobs=lines.filter(l=>l.index>=0)
  const awake=lines.filter(l=>l.index<0).reduce((a,l)=>a+l.dollars,0)
  const sum=jobs.reduce((a,l)=>a+l.dollars,awake)
  const charged=total(run.live)
  const ratio=(charged-measured)/measured
  const rest=emptyUsage()
  let seconds=0
  for(const j of run.jobs) {
    seconds+=j.seconds
    for(const k of Object.keys(rest) as (keyof Usage)[]) rest[k]+=j.raw[k]
  }
  const liveAwake=total(live(delta(run.raw,rest),run.seconds-seconds))
  const liveSum=run.jobs.reduce((v,j)=>v+total(j.live),liveAwake)
  if(Math.abs(liveSum-charged)>1e-10) throw Error("Live cost mismatch")
  return {lines,live:run.live,settled,awake,liveAwake,charged,measured,ratio,sum,
    difference:sum-measured,passes:measured>=0.01 && charged>=0.01 && ratio>=0 && ratio<=0.15 &&
      Math.abs(sum-measured)<=0.0001,
    safeToContinue:measured>=0.01 && charged>=0.01 && ratio>=0 && ratio<=0.25 && Math.abs(sum-measured)<=0.0001}
}
