import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { busy, cloud, neurons, preferred, router } from "../stage2/porch.ts"

const data=JSON.parse(readFileSync("evidence/connectors.json","utf8"))
test("visitor evidence covers five pages, five header sets and the forced fallback",()=>{
  assert.deepEqual(data.visitors.map((r:{id:number})=>r.id),[0,1,2,3,4,5,6,7,8,9])
  for (const row of data.visitors) {
    assert.equal(row.valid,true)
    assert.equal(row.aiCost,0)
    assert.equal(row.attempts.length,1)
    assert.equal(row.model,preferred[0])
    const a=row.attempts[0]
    assert.equal(a.neurons,neurons(a.model,{input_tokens:a.inputTokens,output_tokens:a.outputTokens}))
  }
  assert.equal(data.blockedCloud.model,router[0])
  assert.equal(data.blockedCloud.valid,true)
  assert.equal(data.blockedCloud.aiCost,0)
  assert.equal(data.preflight.forcedBusy[1].error,busy)
  assert.ok(data.ledger.router<=40 && data.ledger.neurons<=6000)
  assert.deepEqual(data.trials.map((group:{valid:boolean}[])=>group.filter(r=>r.valid).length),[0,10,10,10])
  assert.deepEqual(preferred,[cloud[1],cloud[2],...router])
})
test("six distinct denied routes, the broker refusal and a matching Box file",()=>{
  const all=[...data.houseDenied,...data.porchDenied]
  assert.deepEqual(all.map(x=>x.provider).sort(),["box","deepgram","github","openrouter","pinecone","workersai"])
  assert.ok(all.every(r=>r.status===403 && r.denied))
  assert.equal(data.broker.rawFetch,403)
  assert.equal(data.broker.matched,true)
  assert.equal(data.box.matched,true)
  assert.equal(data.box.bytes,28)
})
