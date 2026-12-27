import { readFileSync } from "node:fs"
import { createHash } from "node:crypto"
import test from "node:test"
import assert from "node:assert/strict"
import { reconcile, type Run } from "../src/reconcile.ts"
import { total } from "../src/counts.ts"
import { statement } from "../stage3/receipts.ts"
import { neurons } from "../stage2/porch.ts"

const read=(file:string)=>JSON.parse(readFileSync("evidence/"+file+".json","utf8"))
function proof(id:string){
  const path="part-a-"+id
  const run=read(path) as Run
  const evidence=read(path+"-fly")
  const result=reconcile(run,evidence.reports)
  assert.deepEqual(JSON.parse(JSON.stringify(result)),evidence.result)
  const summary=statement("evidence/"+path+".receipts.jsonl").summary()
  assert.deepEqual(summary,evidence.statement)
  assert.equal(summary.pending,0)
  assert.ok(Math.abs(result.measured-summary.charged)<0.0001)
  assert.ok(run.jobs.every(j=>!j.remaining))
  return {run,result,lines:result.lines.filter(l=>l.index>=0)}
}

test("full meter trials stay on the high side within the continuation band",()=>{
  const training=proof("learn")
  assert.ok(training.lines[1].dollars<training.lines[0].dollars)
  const samples=read("part-a-learn-fly").reports
  for(const name of ["video1","web1"]){
    const {run,result}=proof(name)
    assert.ok(result.safeToContinue)
    assert.equal(result.passes,false)
    assert.ok(result.ratio>0.15 && result.ratio<=0.25)
    assert.equal(run.jobs[0].state,"done")
    for(const key of ["event","second","mb"] as const){
      const max=Math.max(...training.run.jobs.map((j,i)=>{
        const n=samples[2+2*i].usage[0].storage_write_requests
        return n/(key==="event"?j.raw.requests:key==="second"?j.seconds:j.mb!)
      }))
      assert.equal(run.profile![key],max)
    }
  }
})
test("receipt ledgers retain the first overshoot and the corrected 60",()=>{
  for(const n of [1,2]){
    let misses=0
    for(const [kind,count,price] of [["small",56,0.0002],["large",4,0.003]] as const){
      const {run,result,lines}=proof(kind+n)
      assert.equal(run.jobs.length,count)
      for(const job of run.jobs){
        assert.equal(job.state,"stopped")
        assert.equal(job.price,price)
        assert.ok(job.raw.cpuSeconds>0)
        if(total(job.live)>price) misses++
      }
      assert.ok(result.sum-result.awake<=count*price)
      if(kind==="large") assert.ok(lines.every(l=>l.dollars<=price))
      const source=read("part-a-"+kind+n)
      assert.ok(source.clean && !source.workers)
      for(const k of ["single","several","memory","detached"])
        assert.equal(source.jobs.filter((j:{kind:string})=>j.kind===k).length,count/4)
    }
    assert.equal(misses,n===1?1:0)
  }
})
test("money evidence verifies the race, two power cuts and one morning total",()=>{
  const {race,cuts}=read("money")
  assert.equal(race.peak,race.limit)
  assert.equal(race.after.held,race.accepted*300000)
  assert.equal(race.accepted+race.refused,300)
  assert.equal(race.invalid,race.denied)
  assert.ok(race.readings.every((v:{price:number,limit:number})=>v.price===300000 && v.limit===race.limit))
  for(const {start,before,restart} of cuts){
    assert.equal(start.sync.synchronous,2)
    assert.ok(before.workers && before.inFlight>0)
    assert.equal(before.order.state,"running")
    assert.equal(restart.job.state,"lost")
    assert.equal(restart.job.spent,before.order.price)
    assert.equal(restart.result.after.spent,before.balance.spent+before.order.price)
    assert.equal(restart.workers,0)
  }
  const {run,result}=proof("night1")
  const {morning}=read("settlement")
  assert.deepEqual(run.jobs.map(j=>j.state),["done","failed","done","stopped","done"])
  assert.equal(morning.night.filter((j:{ok:boolean})=>j.ok).length,3)
  assert.equal(morning.offers,0.0014)
  assert.ok(Math.abs(morning.charged+morning.miscount+morning.awake-result.measured)<0.0001)
})
test("full size quote positions, provider counts and word-for-word checks",()=>{
  const pages=read("pages")
  assert.equal(pages.length,5)
  for(const page of pages){
    assert.ok(page.words>=800 && page.words<=3000)
    assert.equal(page.matches.length,3)
    const a=page.attempts[0]
    assert.ok(a.valid)
    assert.equal(a.neurons,neurons(a.model,{prompt_tokens:a.inputTokens,completion_tokens:a.outputTokens}))
    for(const q of page.matches) assert.ok(q.index>=0 && q.length>=8 && q.digest.length===64)
  }
  if(process.env.TALLOW_LOCAL_PAGES==="1"){
    const fixtures=JSON.parse(readFileSync(".local/pages.json","utf8"))
    const digest=(s:string)=>createHash("sha256").update(s).digest("hex")
    for(const [i,page] of pages.entries()){
      const body=fixtures[i].text
      assert.equal(digest(body),page.sha256)
      for(const q of page.matches) assert.equal(digest(body.slice(q.index,q.index+q.length)),q.digest)
    }
  }
})
