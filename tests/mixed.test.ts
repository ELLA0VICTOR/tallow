import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { compare } from "../stage1/compare.ts"
import { mixed } from "../stage1/jobs.ts"
import { houseFactor } from "../src/meter.ts"
import { dollars } from "../src/cost.ts"

test("mixed run evidence preserves the undercounts and failed final gate",()=>{
  const read=(name:string)=>JSON.parse(readFileSync("evidence/"+name+".json","utf8"))
  let floor=1.2307726892267734
  for (let n=1;n<=3;n++) {
    const run=read("mixed-"+n), report=read("mixed-fly-"+n)
    assert.equal(run.start,report.start)
    assert.equal(run.end,report.end)
    assert.equal(run.jobs.length,10)
    assert.ok(run.factor>=floor)
    for (const [i,trial] of mixed.entries()) {
      const row=run.jobs[i]
      assert.equal(row.type,trial.kind)
      assert.equal(row.state,"done")
      assert.equal(row.remaining,false)
      assert.equal(row.cost,dollars(row.usage,run.factor))
      assert.ok(row.cost<=trial.price)
    }
    const c=compare(run.total,run.factor,report,true)
    assert.equal(c.action,n===3?"fail":"pass")
    assert.equal(c.measured<c.fly,n!==3)
    floor=c.nextFactor
  }
  assert.equal(houseFactor,floor)
})
