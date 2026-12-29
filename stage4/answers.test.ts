import test from "node:test"
import assert from "node:assert/strict"
import {Bank} from "../src/bank.ts"
import {state,quote,agree,job,night,type Snapshot,type RecordView} from "./answers.ts"
import {Timeline} from "./timeline.ts"

const t=new Timeline()
t.add("checking","Checked the result",0.014)
t.add("sealed","Finished",0.017)
t.add("asleep","Resting",0.017)
const visitor:RecordView={id:"id1",task:"voice",by:"visitor",state:"done",price:1000000,cost:120000,
  settled:true,seconds:5,check:"sensitive",events:t.events,finished_at:"2026-12-29T14:00:00Z",
  file_url:"/result/private",preview_url:"/result/private",public_url:"/result/private",listed:true}
const s:Snapshot={remaining:500000000,awake:false,fly_count:{cents:11,at:"2026-12-29T14:00:00Z"},
  porch_open:true,opens_at:null,jobs:[visitor],history:[]}
test("public shelf has no visitor file, private name or check",()=>{
  const publicState=state(s)
  assert.equal(publicState.shelf[0].title,"a visitor's film")
  assert.doesNotMatch(JSON.stringify(publicState),/private|sensitive/)
  assert.equal(job(visitor).events.at(-1)?.cents,job(visitor).result.receipt.cost)
  assert.equal(t.events.at(-1)?.cents,0.017)
  assert.throws(()=>t.add("sealed","/a/path",0))
})
test("quotes hold once and honour life",()=>{
  const bank=new Bank(":memory:")
  const q=quote(s,"clips")
  assert.equal(q.price_cents,0.8)
  assert.equal(q.share_of_life,0.016)
  assert.equal(agree(bank,q,"clips").job_id,q.quote_id)
  assert.throws(()=>agree(bank,q,"clips"))
  assert.throws(()=>agree(bank,quote({...s,remaining:0},"page"),"page"))
  assert.throws(()=>agree(bank,quote(s,"page"),"page",false))
  assert.equal(bank.balance().held,8000000)
  bank.db.close()
})
test("night includes failed jobs and caps excess charges",()=>{
  const mine:RecordView={...visitor,by:"victor",task:"clips"}
  const reply=night([mine,{...mine,id:"id2",state:"failed",cost:3000000}],t.events)
  assert.equal(reply.receipt.cost,0.112)
  assert.equal(reply.receipt.rows[1].state,"failed")
  assert.equal(reply.events.at(-1)?.cents,reply.receipt.cost)
  assert.throws(()=>night([visitor],[]))
})

import {boundary,reconcile} from "../src/reconcile.ts"
import {live,type Report} from "../src/counts.ts"
import {emptyUsage} from "../src/cost.ts"

test("a storage-only start needs an independent matching count for every counter",()=>{
  const start="2026-12-29T15:00:00.001Z",from="2026-12-29T15:00:00.004Z",end="2026-12-29T15:00:02.000Z"
  const raw=emptyUsage(),line={raw,seconds:1,live:live(raw,1)}
  const run={...line,sprite:"tallow-porch" as const,start,end,
    jobs:[{...line,from,to:end,job:"cold",price:0.02,state:"done",remaining:false}]}
  const report=(a:string,b:string,q:number,gap=false):Report=>({start:a,end:b,partial:false,usage:[{
    sprite_ref:"default/tallow-porch",start:a,end:b,last_recorded_at:gap?null:end,
    cpu_time_sec:gap?0:1,reserved_memory_byte_sec:gap?0:1e8,hot_storage_byte_sec:gap?0:1e6,
    storage_read_requests:0,storage_write_requests:q,storage_delete_requests:0
  }]})
  const first=report(start,from,0.01,true)
  assert.ok(reconcile(run,[report(start,end,5),first,report(from,end,4.99)]).awake>0)
  assert.throws(()=>reconcile(run,[report(start,end,5),first,report(from,end,5)]))
  assert.throws(()=>boundary(run,{...first,partial:true},start,from))
  assert.throws(()=>boundary(run,report(from,end,2,true),from,end))
})

test("pricing uses comparable successful runs and retains the live reserve",()=>{
  const history=Array.from({length:5},()=>({kind:"voice" as const,count:10,state:"done",units:20000,live:400000,seconds:3}))
  assert.equal(quote({...s,history},"voice",20).price_cents,0.06)
  assert.equal(quote({...s,history},"voice",20).usual_seconds,6)
})


import {watchChange} from "./house/jobs.ts"
test("a watch saves before dispatch and cannot promise a new price",async()=>{
  const steps:string[]=[]
  const save=async()=>{steps.push("saved")}
  const order={id:"held-1",kind:"brief" as const,price:6000000,held:true}
  const enqueue=async()=>{steps.push("queued")}
  await watchChange(false,save,{order,enqueue})
  assert.deepEqual(steps,[])
  await watchChange(true,save,{order,enqueue})
  assert.deepEqual(steps,["saved","queued"])
  await assert.rejects(watchChange(true,save,{order:{...order,held:false},enqueue}))
  assert.equal(steps.length,3)
})


import {assess} from "./house/anything.ts"
test("open work refuses outside actions before quoting and uses plain size bands",()=>{
  for(const s of ["Pay a bill","Buy a ticket","Post publicly","Message him","Send an email","Log in as me",
      "Access a new account","Sign-in as someone else","p\u200bay now","Transfer funds"])
    assert.equal(assess(s).price,undefined)
  assert.equal(assess("Make a packing list").price,5000000)
  assert.equal(assess("x".repeat(300)).price,15000000)
  assert.equal(assess("x".repeat(3000)).price,40000000)
})
