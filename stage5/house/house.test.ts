import { test } from "node:test"
import assert from "node:assert/strict"
import { randomUUID,generateKeyPairSync,sign } from "node:crypto"
import { once } from "node:events"
import { mkdirSync,rmSync,mkdtempSync } from "node:fs"
import { houseServer } from "./server.ts"
import { Plans,validatePlan,type Plan } from "./store.ts"

const now=Date.parse("2026-12-30T11:00:00.000Z")
const plan=():Plan=>({
  id:randomUUID(),
  start_at:new Date(now+600000).toISOString(),
  jobs:[
    {kind:"text",ask:"Draft a packing checklist",price_cents:0.36,source:""},
    {kind:"watch",ask:"Look for a change",price_cents:0.04,source:"https://fly.io/hackmas/"}
  ]
})

test("fund the whole night or nothing, including duplicate submissions and short balances",()=>{
  const p=new Plans(":memory:")
  const good=plan()
  assert.equal(p.add(good,now).receipt.held,0.4)
  assert.equal(p.add(good,now).receipt.held,0.4)
  assert.equal(p.balance().held,4000000)
  assert.throws(()=>p.add(plan(),now))
  assert.throws(()=>p.add({...good,jobs:good.jobs.slice(0,1)},now))
  assert.equal(p.stop(good.id).receipt.given_back,0.4)
  const bad=plan()
  bad.jobs[0].price_cents=8
  assert.throws(()=>p.add(bad,now))
  assert.throws(()=>p.view(bad.id))
  assert.equal(p.balance().held,0)
  p.db.close()
})
test("rounding, input types, late starts, payment instructions and restricted network destinations",()=>{
  for(const price of [0,NaN,Infinity,-1,.071,10**6,"0.02"]){
    const p=plan()
    p.jobs[0].price_cents=price as number
    assert.throws(()=>validatePlan(p,now))
  }
  for(const source of ["http://localhost","http://169.254.169.254/","https://fly.io:8181/","/etc/passwd",
    "https://foo.internal/","https://example.com/?code=x","https://user@fly.io"]){
    const p=plan()
    p.jobs[1].source=source
    assert.throws(()=>validatePlan(p,now))
  }
  const pay=plan()
  pay.jobs[0].ask="Buy a domain for me"
  assert.throws(()=>validatePlan(pay,now))
  assert.throws(()=>validatePlan(plan(),now+1_200_000))
  const p=plan()
  p.jobs[1].kind="clips"
  assert.throws(()=>validatePlan(p,now))
  p.jobs[1].source="123"
  assert.equal(validatePlan(p,now).jobs[1].source,"123")
  p.jobs[1].kind="bug"
  assert.throws(()=>validatePlan(p,now))
})
test("watch never exceeds four checks per URL or two URLs a day",()=>{
  const store=new Plans(":memory:")
  const p=plan(),watch=p.jobs[1]
  p.jobs=Array(5).fill(watch)
  assert.throws(()=>store.add(p,now))
  p.jobs=["fly.io","vercel.com","cloudflare.com"].map(host=>({...watch,source:"https://"+host}))
  assert.throws(()=>store.add(p,now))
  p.jobs=p.jobs.slice(0,2)
  assert.equal(store.add(p,now).receipt.held,0.08)
  store.db.close()
})
test("a scheduled list survives process loss, preserves the running hold and releases future jobs on stop",()=>{
  const base="stage5/house/.local"
  mkdirSync(base,{recursive:true})
  const folder=mkdtempSync(base+"/test-")
  const file=folder+"/house.sqlite"
  try {
    const first=new Plans(file)
    const body=plan()
    const scheduled=first.add(body,now)
    first.open(scheduled.rows[0].id,3600000,body.start_at)
    first.db.close()
    const again=new Plans(file)
    const result=again.recover("recover",0)
    assert.equal(result.lost,scheduled.rows[0].id)
    assert.equal(again.balance().spent,3600000)
    const closed=again.stop(body.id)
    assert.equal(closed.state,"stopped")
    assert.equal(closed.rows[0].state,"lost")
    assert.deepEqual(closed.receipt,{agreed:.4,cost:.36,given_back:.04,held:0})
    assert.equal(again.balance().held,0)
    again.db.close()
  }finally {rmSync(folder,{recursive:true,force:true})}
})
test("cross-process cancellation does not release the already running hold",()=>{
  const store=new Plans(":memory:")
  const body=plan()
  const job=store.add(body,now).rows[0]
  store.open(job.id,3600000,body.start_at)
  assert.equal(store.stop(body.id).state,"stopping")
  assert.equal(store.balance().held,3600000)
  assert.ok(store.stopped(body.id))
  store.tx(()=>{
    store.close(job.id,"stopped",.00005,body.start_at,0)
    store.deliver(job.id,{check:"Stopped.",files:[],events:[]})
  })
  assert.deepEqual(store.view(body.id).receipt,{agreed:.4,cost:.005,given_back:.395,held:0})
  store.db.close()
})
test("only fresh signed calls can schedule, read or stop, and an immediate list starts once",async()=>{
  const store=new Plans(":memory:")
  const {publicKey,privateKey}=generateKeyPairSync("ed25519")
  const launched:string[]=[]
  const server=houseServer(store,publicKey,{launch:id=>launched.push(id),clock:()=>now,reader:async()=>({})})
  server.listen(0,"127.0.0.1")
  await once(server,"listening")
  try{
    const addr=server.address()
    assert.ok(addr && typeof addr!=="string")
    const base="http://127.0.0.1:"+addr.port
    function signed(path:string,data?:object,stamp=now,nonce=randomUUID(),target=path) {
      const body=data && JSON.stringify(data)
      const method=body?"POST":"GET"
      const message=[method,path,stamp,nonce,body??""].join("\n")
      const signature=sign(null,Buffer.from(message),privateKey).toString("base64url")
      return fetch(base+target,{method,body,headers:{"x-nonce":nonce,"x-stamp":String(stamp),"x-signature":signature}})
    }
    assert.equal((await fetch(base+"/health")).status,403)
    assert.equal((await signed("/health",undefined,now-120001)).status,403)
    assert.equal((await signed("/health",undefined,now+120001)).status,403)
    assert.equal((await signed("/health",undefined,now,randomUUID(),"/options")).status,403)
    const nonce=randomUUID()
    assert.equal((await signed("/health",undefined,now,nonce)).status,200)
    assert.equal((await signed("/health",undefined,now,nonce)).status,403)
    const later=plan()
    assert.equal((await signed("/plan",later)).status,200)
    assert.equal((await signed("/plan/"+later.id)).status,200)
    assert.equal(launched.length,0)
    assert.equal((await signed("/stop/"+later.id,{})).status,200)
    const immediate={...plan(),now:true}
    assert.equal((await signed("/plan",immediate)).status,200)
    assert.equal((await signed("/plan",immediate)).status,200)
    assert.deepEqual(launched,[immediate.id])
    assert.equal((await signed("/file/"+immediate.id+"/0/answer.txt")).status,400)
    assert.equal((await signed("/archive/op01-0")).status,400)
  } finally {
    server.close()
    server.closeAllConnections()
    store.db.close()
  }
})

test("reserve two separate watch readings alongside the private jobs without starting any work",()=>{
  const store=new Plans(":memory:")
  const p=plan()
  p.start_at="2026-12-30T22:30:00.000Z"
  const watch={kind:"watch" as const,ask:"Check the page",source:"https://fly.io/hackmas/",price_cents:.03}
  p.jobs=[
    {kind:"clips",ask:"Choose three clips",source:"12345",price_cents:.95},
    {kind:"bug",ask:"Reject zero proceeds",source:"6",price_cents:1},
    {kind:"brief",ask:"Check the rules",source:watch.source,price_cents:.88},
    {kind:"paperwork",ask:"Sort receipts",source:"Dec30",price_cents:.86},
    watch,{...watch,ask:"Compare against the first reading"}
  ]
  const result=store.add(p,now)
  assert.equal(result.receipt.held,3.75)
  assert.equal(result.rows.length,6)
  assert.ok(result.rows.every(row=>row.state==="held"))
  assert.equal(store.stop(p.id).receipt.given_back,3.75)
  p.jobs[1].source="7"
  assert.equal(validatePlan(p,now).jobs[1].source,"7")
  p.jobs[1].source="8"
  assert.throws(()=>validatePlan(p,now))
  store.db.close()
})
