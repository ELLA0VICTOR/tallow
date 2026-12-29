import {type Event,type Task,priceFor} from "./timeline.ts"
import {type Bank} from "../src/bank.ts"
import {randomUUID} from "node:crypto"

const titles={film:"film",bugfix:"draft fix",papers:"workbook",letter:"brief",watch:"watch report",robbery:"runaway test"}
type Kind=keyof typeof titles
type Work=Exclude<Task,"isolation">
const types:Record<Work,Kind>={small:"letter",medium:"letter",large:"letter",voice:"film",clips:"film",bug:"bugfix",paperwork:"papers",brief:"letter",
  recall:"letter",page:"letter",watch:"watch",robbery:"robbery"}
type Person="visitor"|"victor"
export type RecordView={
  id:string, task:Work, by:Person, state:"partly"|"held"|"running"|"done"|"failed"|"stopped"|"lost",
  price:number,cost:number,settled:boolean,seconds:number,check:string,events:Event[],
  finished_at:string|null,file_url:string|null,preview_url:string|null,public_url:string|null,listed:boolean
}
export type Snapshot={
  remaining:number,awake:boolean,fly_count:{cents:number,at:string},porch_open:boolean,opens_at:string|null,
  jobs:RecordView[], history:{kind:Task,units:number,live?:number,review?:string,state:string,seconds:number,count?:number}[]
}

// The door authenticates the viewer and verifies possession of the private link
// before choosing a record. Only the owner receives any job-level result.
export function state(s:Snapshot){
  const shelf=s.jobs.filter(j=>j.listed&&j.state==="done"&&j.finished_at).map(j=>{
    const kind=types[j.task],visitor=j.by==="visitor"
    return {id:j.id,kind,by:j.by,title:(visitor?"a visitor's ":"my ")+titles[kind],
      cents:Math.min(j.price,j.cost)/1e7,finished_at:j.finished_at,
      check:visitor?"checked":j.check,public_url:visitor?null:j.public_url}
  })
  return {life_cents:s.remaining/1e7,awake:s.awake,fly_count:s.fly_count,
    porch_open:s.porch_open,opens_at:s.opens_at,shelf}
}
export function quote(s:Snapshot,task:Work,count=1,quote_id:string=randomUUID()){
  if(!Number.isSafeInteger(count)||count<1||count>1e6||!Object.hasOwn(types,task))throw Error("Invalid job")
  const samples=s.history.filter(v=>v.kind===task&&v.state==="done"&&!v.review)
  const price=priceFor(task,s.history,count)
  const usual=samples.length?Math.round(samples.reduce((n,v)=>n+v.seconds/(v.count??1),0)*count/samples.length):null
  const refused=price>s.remaining?"There is not enough wax left.":null
  return {quote_id,price_cents:price/1e7,share_of_life:s.remaining?price/s.remaining:null,usual_seconds:usual,refused}
}
// Only pass a trusted stored quote bound to this job. The public call takes
// its opaque ID. A second acceptance cannot acquire a second hold.
export function agree(bank:Bank,offer:ReturnType<typeof quote>,task:Work,porchOpen=true){
  if(offer.refused||!Object.hasOwn(types,task))throw Error("Quote refused")
  if(["voice","robbery","page"].includes(task)&&!porchOpen)throw Error("The porch is resting.")
  const price=Math.round(offer.price_cents*1e7)
  bank.agree([{id:offer.quote_id,kind:task,price}],price)
  return {job_id:offer.quote_id}
}
export function job(j:RecordView){
  const cents_live=Math.min(j.price,j.cost)/1e7
  const events=j.events.map(e=>({...e}))
  if(j.settled)for(const e of events)if(["sealed","failed","stopped","asleep"].includes(e.type))e.cents=cents_live
  return {state:j.state,cents_live,events,result:{file_url:j.file_url,preview_url:j.preview_url,
    receipt:{price:j.price/1e7,cost:cents_live,cost_is:j.settled?"from Fly.io's count":"estimated",check:j.check,seconds:j.seconds}}}
}
export function night(records:RecordView[],events:Event[]){
  if(records.some(r=>r.by!=="victor"))throw Error("Only house jobs can join a night")
  const list=records.map(r=>({id:r.id,kind:types[r.task],price:r.price/1e7}))
  const rows=records.map(r=>({id:r.id,state:r.state,file_url:r.file_url,...job(r).result.receipt}))
  const cost=records.reduce((sum,r)=>sum+Math.min(r.cost,r.price),0)/1e7
  const price=records.reduce((sum,r)=>sum+r.price,0)/1e7
  return {list,events:events.map((e,i)=>i===events.length-1?{...e,cents:cost}:{...e}),receipt:{rows,price,cost}}
}
