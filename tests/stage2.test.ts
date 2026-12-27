import { test } from "node:test"
import assert from "node:assert/strict"
import { eligible, freeRequest, verifyResult } from "../stage2/openrouter.ts"
import { samples, vector } from "../stage2/pinecone.ts"
import { mixed } from "../stage1/jobs.ts"

test("only a free model with zero price caps, no fallback or billed tools", () => {
  const request = freeRequest()
  assert.match(request.model, /:free$/)
  assert.deepEqual(request.provider.max_price, { prompt: 0, completion: 0, request: 0 })
  assert.equal(request.provider.allow_fallbacks, false)
  assert.equal(request.provider.require_parameters, true)
  assert.equal(request.response_format.type, "json_schema")
  assert.equal(request.reasoning.effort, "low")
  assert.throws(() => freeRequest("example/paid"))
  assert.equal("models" in request || "tools" in request || "plugins" in request, false)
  assert.equal(request.response_format.json_schema.strict, true)
})

test("catalog rejects non-free variants, unsupported schemas and extra charges", () => {
  const m = { id: "example/model:free", supported_parameters: ["structured_outputs"],
    pricing: { prompt: "0", completion: "0" } }
  assert.ok(eligible(m))
  assert.ok(!eligible({ ...m, id: "example/model" }))
  assert.ok(!eligible({ ...m, supported_parameters: ["response_format"] }))
  assert.ok(!eligible({ ...m, pricing: { ...m.pricing, request: "0.01" } }))
})

test("require an exact JSON result and reported zero cost", () => {
  const completion = (content: string, cost = 0) => ({
    choices: [{ message: { content } }], usage: { cost }
  })
  const content = '{"ok":true}'
  assert.deepEqual(verifyResult(completion(content)), { cost: 0, verified: { ok: true } })
  assert.throws(() => verifyResult(completion(content, 0.000001)))
  assert.throws(() => verifyResult({ choices: [{ message: { content }, finish_reason: "length" }],
    usage: { cost: 0 } }), /truncated/)
  assert.throws(() => verifyResult({ ...completion(content), usage: {} as { cost: number } }))
  for (const wrong of ['{}','{"ok":"true"}','{"ok":false}','{"ok":true,"other":1}','oops']) {
    assert.throws(() => verifyResult(completion(wrong)))
  }
})

test("the invoice sample is the only matching vector for the query", () => {
  const query = vector("Which receipt confirms the invoice total?")
  const hits = samples.filter(row => vector(row.text).some((val, i) => val * query[i] > 0))
  assert.deepEqual(hits.map(hit => hit.id), ["paper"])
})

test("mixed run has ten bounded inputs", () => {
  assert.equal(mixed.length, 10)
  assert.ok(mixed.every(t => t.expected === "done" && t.price === 0.0005))
  assert.deepEqual(mixed.map(t => t.kind), ["sleep-short","sleep-long","cpu-8","cpu-16","cpu-24",
    "memory-32","memory-128","disk-1","disk-8","clip"])
})
