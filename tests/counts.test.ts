import assert from "node:assert/strict"
import test from "node:test"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { statement } from "../stage3/receipts.ts"
import { live,liveRates,parts,total,verified,type Report } from "../src/counts.ts"
import { reconcile, windows } from "../src/reconcile.ts"
import { emptyUsage } from "../src/cost.ts"

test("the first large run settles exactly but its undercount blocks further work",()=>{
  const base="evidence/part-a-1"
  const run=JSON.parse(readFileSync(base+".json","utf8"))
  const proof=JSON.parse(readFileSync(base+"-fly.json","utf8"))
  const outcome=reconcile(run,proof.reports)
  assert.ok(outcome.measured>=0.01 && outcome.charged>=0.01)
  assert.ok(outcome.ratio<0 && outcome.ratio> -0.065)
  assert.equal(outcome.passes,false)
  assert.equal(outcome.safeToContinue,false)
  assert.ok(Math.abs(outcome.difference)<1e-12)
  const book=statement(base+".receipts.jsonl").summary()
  assert.equal(book.pending,0)
  assert.equal(book.lines,10)
  assert.deepEqual(book,proof.statement)
  assert.ok(Math.abs(book.charged-outcome.measured)<1e-12)
  run.live.storage*=2
  assert.throws(()=>reconcile(run,proof.reports))
})

const fixture=(n:number)=>JSON.parse(readFileSync("evidence/mixed-fly-"+n+".json","utf8")) as Report
test("only measured components get margins and storage uses peak plus 20 percent",()=>{
  const peak=Math.max(...[1,2,3].map(n=>{
    const raw=JSON.parse(readFileSync("evidence/mixed-"+n+".json","utf8")).raw
      ?? JSON.parse(readFileSync("evidence/mixed-"+n+".json","utf8")).total
    return fixture(n).usage[0].storage_write_requests/raw.requests
  }))
  assert.ok(Math.abs(liveRates.requests-1.2*peak)<1e-12)
  const u={cpuSeconds:60,memoryByteSeconds:3e9,hotByteSeconds:5e9,requests:10}
  const a=parts(u), b=live(u,10)
  assert.equal(a.disk,b.disk)
  assert.ok(Math.abs(b.cpu/a.cpu-1.012)<1e-10)
  assert.ok(b.memory>a.memory)
  assert.ok(Math.abs(b.storage/a.storage-liveRates.requests)<1e-10)
  assert.throws(()=>live({...u,requests:NaN},1))
})
test("a partial, unrelated, malformed or shifted report cannot settle a job",()=>{
  const report=fixture(2)
  const verify=(r:Report)=>verified(r,report.start,report.end)
  assert.ok(Math.abs(total(verify(report)) - 0.00122592784437603)<1e-12)
  assert.throws(()=>verify({...report,partial:true}))
  assert.throws(()=>verify({...report,start:report.end}))
  const row=report.usage[0]
  assert.throws(()=>verify({...report,usage:[{...row,sprite_ref:"other"}]}))
  assert.throws(()=>verify({...report,usage:[{...row,storage_delete_requests:-1}]}))
})
test("awake intervals are read independently and never absorb discrepancies",()=>{
  const report=fixture(1)
  const {start,end}=report
  const a=new Date(Date.parse(start)+1000).toISOString(),b=new Date(Date.parse(end)-1000).toISOString()
  const raw={...emptyUsage(),cpuSeconds:1000}
  const run={start,end,seconds:57,raw,live:live(raw,57),jobs:[
    {job:"clip",from:a,to:b,seconds:55,raw,live:live(raw,55),price:0.03,state:"done",remaining:false}
  ]}
  const spans=windows(run)
  assert.deepEqual(spans.map(s=>s.name),["being awake","clip","being awake"])
  const reports=[report,...spans.map(({start,end})=>({...report,start,end,usage:[{...report.usage[0],start,end,last_recorded_at:end}]}))]
  const comparison=reconcile(run,reports)
  assert.ok(comparison.difference>0)
  assert.equal(comparison.safeToContinue,false)
  assert.throws(()=>windows({...run,jobs:[...run.jobs,...run.jobs]}))
})

test("settlement replaces the charge once and preserves the original receipt",t=>{
  const dir=mkdtempSync(join(tmpdir(),"receipt-"))
  t.after(()=>rmSync(dir,{recursive:true}))
  const path=join(dir,"book.jsonl")
  const row={id:"one",name:"video",start:"2026-12-27T12:00:00Z",end:"2026-12-27T12:01:00Z",
    parts:{cpu:0.013,memory:0,disk:0,storage:0}}
  statement(path).add({...row,source:"estimated"})
  const before=statement(path).summary()
  assert.equal(before.pending,1)
  const final={...row,parts:{...row.parts,cpu:0.011},source:"from Fly.io's count" as const}
  statement(path).add(final)
  statement(path).add(final)
  const after=statement(path).summary()
  assert.equal(after.lines,2)
  assert.equal(after.pending,0)
  assert.equal(after.charged,0.011)
  assert.notEqual(after.head,before.head)
  assert.throws(()=>statement(path).add({...row,source:"estimated"}))
  const original=readFileSync(path,"utf8")
  writeFileSync(path,original.replace("0.013","0.018"))
  assert.throws(()=>statement(path))
})
