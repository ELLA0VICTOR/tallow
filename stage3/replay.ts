// Replay the exact windows and rebuild the receipt chain offline.
import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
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
  assert.equal(estimate.pending,run.jobs.length+1)
  const final=recordRun(copy,run,result)
  assert.deepEqual(final,proof.statement)
  assert.deepEqual(final,statement(base+".receipts.jsonl").summary())
  assert.equal(final.pending,0)
  assert.ok(Math.abs(final.charged-result.sum)<1e-10)
  assert.deepEqual(run.jobs.map(j=>j.job),["files","memory","video","wait"])
  assert.ok(run.jobs.every(j=>j.state==="done" && !j.remaining))
  assert.ok(run.jobs[3].seconds>=40)
  console.log({liveCents:result.charged*100,flyCents:result.measured*100,
    gapPercent:result.ratio*100,receiptDifferenceCents:result.difference*100,
    passes:result.passes,safeToContinue:result.safeToContinue})
  if(!result.safeToContinue) process.exitCode=1
} finally { rmSync(dir,{recursive:true}) }
