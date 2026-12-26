import { test } from "node:test"
import assert from "node:assert/strict"
import { accumulate, emptyUsage, dollars, GiB, GB, minimum, Stopper } from "../src/cost.ts"

test("hourly rates, request units, and memory floor", () => {
  const u = emptyUsage()
  const initial = { time: 2, cpuUs: 12345, memory: 0, hotBytes: GiB, requests: 33 }
  const end = { ...initial, time: 3602, cpuUs: initial.cpuUs + 3.6e9, requests: 200033 }
  accumulate(u, initial, end)
  assert.equal(u.memoryByteSeconds, GB * 900)
  assert.equal(dollars(u), 1 + (0.0385 + 0.021875 / 4 + 0.000683))
  accumulate(u, end, { ...end, time: 3603, memory: GB })
  assert.equal(u.memoryByteSeconds, GB * 901)
  assert.equal(dollars(u, 1.2), dollars(u) * 1.2)
  assert.throws(() => dollars(u, 0.9))
  assert.throws(() => accumulate(u, end, initial))
})

test("stops early on a burst and decays the previous rate", () => {
  const s = new Stopper(minimum)
  assert.equal(s.shouldStop(0.00001, 0.1), false)
  assert.equal(s.shouldStop(0.00001, 0.1), false)
  assert.equal(s.rate, 0.00008)
  assert.equal(s.shouldStop(0.00003, 0.1), true)
  assert.ok(s.cost < s.price)
})

test("bad prices and missing readings fail closed", () => {
  for (const bad of [NaN, -1, 0, 1e-6, Infinity, 100]) assert.throws(() => new Stopper(bad))
  assert.throws(() => new Stopper(minimum).shouldStop(NaN, 0.1))
  assert.throws(() => dollars({ ...emptyUsage(), cpuSeconds: NaN }))
})
