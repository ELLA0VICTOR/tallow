import { test } from "node:test"
import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
import { compare } from "../stage1/compare.ts"
import { dollars } from "../src/cost.ts"
import { trials } from "../stage1/jobs.ts"

function evidence(name: string) {
  return JSON.parse(readFileSync(new URL("../evidence/" + name + ".json", import.meta.url), "utf8"))
}

test("December probe stopped under Fly control and retained its file", () => {
  const probe = evidence("limit")
  assert.equal(probe.readback.amount_cents, 1)
  assert.equal(probe.stop_reason.reason, "spend_limit")
  assert.equal(probe.spend_limit.reached, true)
  assert.equal(probe.status, "cold")
  assert.equal(probe.raised_readback.amount_cents, 4)
  assert.match(probe.marker_sha256_before, /^[0-9a-f]{64}$/)
  assert.equal(probe.marker_sha256_before, probe.marker_sha256_after)
  assert.equal(probe.deleted, true)
  assert.equal(probe.house.readback.amount_cents, 100)
})

test("the repeat used the first run's correction and matching Fly coverage", () => {
  let factor = 1
  for (const n of [1, 2]) {
    const run = evidence("house-" + n)
    const api = evidence("fly-" + n)
    assert.equal(run.factor, factor)
    assert.equal(run.start, api.start)
    assert.equal(run.end, api.end)
    assert.equal(run.jobs.length, 30)
    for (const [i, trial] of trials.entries()) {
      const row = run.jobs[i]
      assert.equal(row.type, trial.kind)
      assert.equal(row.price, trial.price)
      assert.equal(row.cost, dollars(row.usage, factor))
      assert.ok(row.cost > 0 && row.cost <= row.price)
      assert.equal(row.remaining, false)
      assert.equal(row.state, trial.expected)
    }
    const result = compare(run.total, factor, api, n === 2)
    assert.equal(result.action, n === 1 ? "repeat" : "pass")
    factor = result.nextFactor
  }
  assert.deepEqual(evidence("house-2").carried, evidence("house-1").total)
})
