import test from "node:test"
import assert from "node:assert/strict"
import { Allowance, askFreeModel, busy, cloud, neurons, payload, prepare, retryTime, router, type Job } from "../stage2/porch.ts"
import { DoorQueue } from "../stage2/door-queue.ts"
import { namedAction } from "../stage2/broker.ts"
const job:Job = { task:{kind:"csv",headers:["price","name"]}, used:0,retried:false,computerDollars:0 }
const order=[...cloud.slice(0,2),...router]

test("validate output without trusting the schema or the page",()=>{
  const p=prepare({kind:"page",text:"One sentence. A second one. Another sentence. "+"a".repeat(3000)+"SECRET"})
  assert.equal(p.messages[1].content.includes("SECRET"),false)
  const a=["One sentence.","A second one.","Another sentence."]
  assert.deepEqual(p.check({quotes:a}),a)
  assert.throws(()=>p.check({quotes:[a[0],a[0],a[2]]}))
  assert.throws(()=>p.check({quotes:[a[0],a[1],"made this up"]}))
  assert.throws(()=>prepare(job.task).check({types:["number","unknown"]}))
  assert.throws(()=>prepare(job.task).check({types:["email"]}))
  assert.throws(()=>payload(job.task,"example/paid"))
  for(const model of [...cloud,...router]) assert.equal(payload(job.task,model).stream,false)
  assert.equal(neurons(cloud[0],{prompt_tokens:100,completion_tokens:100}),3.51)
})
test("serialize calls and honor Retry-After in seconds and HTTP date form",async()=>{
  let time=100000
  const db=new Allowance(":memory:")
  const times:number[]=[]
  const send=async()=>{
    times.push(time)
    return times.length===1?{status:429,wait:time+3200}:{status:200,content:{types:["number","text"]},cost:0}
  }
  const call=()=>askFreeModel(job,router,db,send,()=>time,async ms=>{time+=ms})
  const replies=await Promise.all([call(),call()])
  assert.deepEqual(times,[100000,103200,106200])
  assert.ok(replies.every(r=>r.answer))
  assert.equal(retryTime("60",0),60000)
  assert.equal(retryTime(new Date(60000).toUTCString(),0),60000)
  db.db.close()
})
test("defer at the door, keep computer cost and never make a fifth call",async()=>{
  const q=new DoorQueue(":memory:")
  let time=100000
  const db=new Allowance(":memory:")
  const called:string[]=[]
  const send=async(m:string)=>{called.push(m);return {status:429}}
  const pause=async(ms:number)=>{time+=ms}
  const r=await askFreeModel(job,order,db,send,()=>time,pause)
  const pending={...r.waiting!,computerDollars:0.0001}
  q.enqueue("one",pending,time)
  assert.equal(q.take(time+299999),undefined)
  time+=300000
  assert.deepEqual({...q.take(time)},{id:"one",used:3,cost:0.0001})
  assert.equal(q.take(time),undefined)
  const end=await askFreeModel(pending,order,db,send,()=>time,pause)
  assert.equal(end.error,busy)
  assert.deepEqual(called,order)
  assert.equal(time,406000)
  q.close()
  db.db.close()
})
test("durable reservations bound both daily allowances across UTC rollover",()=>{
  const db=new Allowance(":memory:")
  for(let i=0;i<40;i++) assert.ok(db.reserve(router[0],0))
  assert.equal(db.reserve(router[1],0),undefined)
  for(let i=0;i<100;i++) db.reserve(cloud[3],0)
  assert.equal(db.reserve(cloud[3],0),undefined)
  assert.ok(db.totals(0).neurons<=6000)
  assert.equal(db.totals(86400000).calls,0)
  db.db.close()
})
test("broker rejects extra data and replay, dispatches only the supervisor's grant",async()=>{
  const action=namedAction({action:"recall",query:"invoice"})
  const fake=async()=>true
  for (const req of ["rawFetch\n","recall /user\n","remember\n","recall\nrecall\n"]) {
    assert.equal((await action(req,fake)).status,403)
  }
  assert.equal((await action("recall\n",fake)).status,200)
  assert.equal((await action("recall\n",fake)).status,403)
})
