import {Bank} from "../src/bank.ts"
import {units} from "../src/price.ts"
import {readFileSync,writeFileSync,renameSync} from "node:fs"
import {type Event} from "./timeline.ts"

// Reconcile a signed-in Windows controller's checked intervals. This command
// shares the exclusive supervisor lock. The live JSONL remains as recorded.
// Materialize the final event amounts from the append-only receipt revisions.
const role=process.argv[2]
if(!["house","porch"].includes(role))throw Error("Wrong Sprite")
process.umask(0o077)
const db=new Bank("data/rehearsal.sqlite",role==="house"?450000000:100000000)
const batches=JSON.parse(readFileSync("data/revisions.json","utf8"))
const base="data/results/"
function replace(file:string,value:string){
  writeFileSync(file+".next",value,{flush:true})
  renameSync(file+".next",file)
}
let settled=0,over=0
for(const batch of batches){
  const rows=batch.items.map((j:{id:string})=>db.order(j.id))
  if(rows.every((row:any)=>row?.actual==null))db.settle(batch.items,batch.gapIds,batch.awake,batch.measured)
  const charges:number[]=[]
  for(const j of batch.items){
    const row=db.order(j.id)
    if(!row||row.actual!==units(j.dollars)||row.opened!==j.start||row.closed!==j.end||
       !/^[a-z0-9-]+$/.test(j.id))throw Error("Bad settlement")
    const path=base+j.id+"/"
    const record=JSON.parse(readFileSync(path+"receipt.json","utf8"))
    const amount=Math.min(Number(row.price),Number(row.actual))
    charges.push(amount)
    const cents=amount/1e7
    if(Number(row.actual)>amount)over++
    const events=readFileSync(path+"events.jsonl","utf8").trim().split("\n").map(x=>JSON.parse(x) as Event)
    if(events.at(-1)?.type!=="asleep")throw Error("Missing end")
    for(const e of events)if(["failed","stopped","sealed","asleep"].includes(e.type))e.cents=cents
    replace(path+"settled.jsonl",events.map(x=>JSON.stringify(x)+"\n").join(""))
    replace(path+"receipt.json",JSON.stringify({...record,cents,cost_is:"from Fly.io's count"}))
    settled++
  }
}
for(const {id} of batches){
  const root=/^(night\d+)step4$/.exec(id)?.[1]
  if(!root)continue
  const night=JSON.parse(readFileSync(base+root+"-state.json","utf8"))
  const jobs=night.plan.map((p:{id:string})=>db.order(p.id))
  if(!jobs.every((j:any)=>j.actual!=null))continue
  const charges=jobs.map((j:any)=>Math.min(j.price,j.actual))
  const events=readFileSync(base+root+".jsonl","utf8").trim().split("\n").map(x=>JSON.parse(x) as Event)
  let i=0,sum=0
  for(const e of events){
    if(e.type==="asleep")sum+=charges[i++]
    if(e.type==="asleep"||["sealed","failed","stopped"].includes(e.type))
      e.cents=(sum+(e.type==="asleep"?0:charges[i]??0))/1e7
  }
  if(i!==charges.length)throw Error("Night incomplete")
  replace(base+root+".settled.jsonl",events.map(x=>JSON.stringify(x)+"\n").join(""))
}
const journal=db.sync("data/rehearsal.jsonl")
console.log(JSON.stringify({settled,over,lines:journal.lines,balance:db.balance()}))
db.db.close()
