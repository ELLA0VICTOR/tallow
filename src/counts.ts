import { GB, GiB, type Usage } from "./cost.ts"

// All monetary values in USD. The coefficients are fixed before the test.
// Stage 2 worst CPU ratio 49.43866/48.88469, largest memory gap 201 MB.
// One durable flush or output file is our proxy for storage activity.
export const liveRates = {
  cpu: 1.012, memoryBytes: 210_000_000, requests: 1.2 * 104.056 / 53
} as const
export type Parts = {cpu:number, memory:number, disk:number, storage:number}
export type Profile = {event:number,second:number,mb:number,cpu:number,memory:number,margin:number}
export function forecast(u:Usage,seconds:number,mb:number,r?:Profile):Parts{
  if(!r) return live(u,seconds)
  check(seconds,mb,r.event,r.second,r.mb,r.cpu,r.memory,r.margin)
  const p=parts({...u,cpuSeconds:u.cpuSeconds*r.cpu,memoryByteSeconds:u.memoryByteSeconds+r.memory*seconds,
    requests:1.2*Math.max(r.event*u.requests,r.second*seconds,r.mb*mb)})
  if(r.margin) for(const key of Object.keys(p) as (keyof Parts)[]) p[key]*=1+r.margin
  return p
}
export function cap(actual:Parts,limit:number){
  check(limit)
  const amount=total(actual)
  const charge={...actual},over={cpu:0,memory:0,disk:0,storage:0}
  if(amount>limit) for(const key of Object.keys(actual) as (keyof Parts)[]){
    charge[key]*=limit/amount
    over[key]=actual[key]-charge[key]
  }
  return {charge,over}
}
export type Bucket = {
  start:string, end:string, sprite_ref?:string, last_recorded_at?:string|null,
  cpu_time_sec:number, reserved_memory_byte_sec:number, hot_storage_byte_sec:number,
  storage_read_requests:number, storage_write_requests:number, storage_delete_requests:number
}
export type Report = {partial:boolean, start:string, end:string, usage:Bucket[]}

export function total(p:Parts) {
  return p.cpu + p.memory + p.disk + p.storage
}
function check(...values:number[]) {
  if(values.some(v=>!Number.isFinite(v)||v<0)) throw Error("Invalid usage counter")
}
export function parts(u:Usage):Parts {
  check(u.cpuSeconds,u.memoryByteSeconds,u.hotByteSeconds,u.requests)
  return {cpu:u.cpuSeconds*0.0385/3600,memory:u.memoryByteSeconds/GB*0.021875/3600,
    disk:u.hotByteSeconds/GiB*0.000683/3600,storage:u.requests/200000}
}
export function live(raw:Usage,seconds:number) {
  check(seconds)
  return parts({cpuSeconds:raw.cpuSeconds*liveRates.cpu,
    memoryByteSeconds:raw.memoryByteSeconds+liveRates.memoryBytes*seconds,
    hotByteSeconds:raw.hotByteSeconds, requests:raw.requests*liveRates.requests})
}
export function settled(row:Bucket) {
  // The published per-request rate covers PUT, COPY and LIST. Preserve
  // GET/HEAD and DELETE counters on the evidence, without pricing them as PUT.
  check(row.storage_read_requests,row.storage_delete_requests)
  return parts({cpuSeconds:row.cpu_time_sec,memoryByteSeconds:row.reserved_memory_byte_sec,
    hotByteSeconds:row.hot_storage_byte_sec,requests:row.storage_write_requests})
}
export function verified(report:Report,start:string,end:string,sprite="tallow-house") {
  if(report.partial!==false || report.usage.length!==1 || !(Date.parse(start)<Date.parse(end)) ||
     Date.parse(report.start)!==Date.parse(start)||Date.parse(report.end)!==Date.parse(end)) throw Error("Incomplete usage interval")
  const [row]=report.usage
  // Fly apportions sub-second counters even when no sample timestamp falls inside
  // a tiny slice. Only accept that shape with positive usage and full coverage.
  const apportioned=row.last_recorded_at===null && Date.parse(end)-Date.parse(start)<1000 &&
    row.reserved_memory_byte_sec>0 && row.hot_storage_byte_sec>0
  if (![sprite,"default/"+sprite].includes(row.sprite_ref??"") ||
      (!apportioned && (!row.last_recorded_at || !Number.isFinite(Date.parse(row.last_recorded_at)))) ||
      Date.parse(row.start)!==Date.parse(start)||Date.parse(row.end)!==Date.parse(end))
    throw Error("Mismatched usage evidence")
  return settled(row)
}
export function delta(a:Usage,b:Usage):Usage {
  return {cpuSeconds:a.cpuSeconds-b.cpuSeconds, memoryByteSeconds:a.memoryByteSeconds-b.memoryByteSeconds,
    hotByteSeconds:a.hotByteSeconds-b.hotByteSeconds, requests:a.requests-b.requests}
}
