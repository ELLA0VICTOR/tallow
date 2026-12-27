import assert from "node:assert/strict"
import { test } from "node:test"
import { compare } from "../stage1/compare.ts"
import { emptyUsage } from "../src/cost.ts"

test("Fly interval, percentage boundaries, and one repeat only", () => {
  const report = {
    partial: false, start: "2026-12-26T00:00:00Z", end: "2026-12-26T00:10:00Z",
    usage: [{ sprite_ref: "default/tallow-house", last_recorded_at: "2026-12-26T00:09:58Z",
      cpu_time_sec: 100, reserved_memory_byte_sec: 0, hot_storage_byte_sec: 0,
      storage_write_requests: 0 }]
  }
  const input = (cpuSeconds: number) => ({ ...emptyUsage(), cpuSeconds })
  assert.equal(compare(input(90), 1, report).action, "pass")
  assert.equal(compare(input(110), 1, report).action, "pass")
  assert.equal(compare(input(120), 1, report).nextFactor, 1)
  assert.equal(compare(input(100), 1.23077, report).nextFactor, 1.23077)
  assert.equal(compare(input(75), 1, report).action, "repeat")
  assert.equal(compare(input(80), 1, report).nextFactor, 1.25)
  assert.equal(compare(input(80), 1, report, true).action, "fail")
  assert.equal(compare(input(74), 1, report).action, "fail")
  assert.throws(() => compare(input(100), 1, { ...report, partial: true }))
  assert.throws(() => compare(input(100), 1, { ...report, usage: [] }))
})
