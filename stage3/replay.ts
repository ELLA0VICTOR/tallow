// Replay the exact windows and rebuild the receipt chain offline.
import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { total } from "../src/counts.ts"
import { reconcile, type Run } from "../src/reconcile.ts"
import { recordRun, statement } from "./receipts.ts"

const path=process.argv[2]
if(!path || !path.endsWith(".json")) throw Error("Expected a run file")
const base=path.slice(0,-5)
const run:Run=JSON.parse(readFileSync(path,"utf8"))
const proof=JSON.parse(readFileSync(base+"-fly.json","utf8"))
const result=reconcile(run,proof.reports)
assert.deepEqual(JSON.parse(JSON.stringify(result)),proof.result)
const dir=mkdtempSync(join(tmpdir(),"tallow-replay-"))
try{
  const copy=join(dir,"book.jsonl")
  const estimate=recordRun(copy,run)
  assert.equal(estimate.pending,run.jobs.length+1+run.jobs.filter(j=>total(j.live)>j.price).length)
  const final=recordRun(copy,run,result)
  assert.deepEqual(final,proof.statement)
  assert.deepEqual(final,statement(base+".receipts.jsonl").summary())
  assert.equal(final.pending,0)
  assert.ok(Math.abs(final.charged-result.sum)<1e-10)
  assert.ok(run.jobs.length>0 && run.jobs.every(j=>!j.remaining))
  const calibration=run.jobs[0].job==="learn-disk"
  const money=run.jobs[0].job.match(/^(small|large|night)/)?.[1]
  if(money==="small"||money==="large"){
    const small=money==="small"
    assert.equal(run.jobs.length,small?56:4)
    assert.ok(run.jobs.every(j=>j.state==="stopped" && j.price===(small?0.0002:0.003) && total(j.live)<=j.price))
    const targets=result.lines.filter(l=>l.index>=0)
    if(small) assert.ok(targets.reduce((n,l)=>n+l.dollars,0)<=0.0112)
    else assert.ok(targets.every(l=>l.dollars<=0.003))
  }else if(money==="night"){
    assert.deepEqual(run.jobs.map(j=>j.state),["done","failed","done","stopped","done"])
  }else{
    assert.ok(run.jobs.every(j=>j.state==="done"))
    if(!run.profile && !calibration) assert.deepEqual(run.jobs.map(j=>j.job),["files","memory","video","wait"])
    if(!calibration) assert.ok(run.jobs.at(-1)!.seconds>=40)
  }
  assert.ok(Math.abs(result.difference)<=0.0001)
  console.log({liveCents:result.charged*100,flyCents:result.measured*100,
    gapPercent:result.ratio*100,receiptDifferenceCents:result.difference*100,
    passes:result.passes,safeToContinue:result.safeToContinue})
  if(!money && !calibration && !result.safeToContinue) process.exitCode=1
} finally { rmSync(dir,{recursive:true}) }
