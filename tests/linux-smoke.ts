// Local Linux integration smoke test. Invoke through tests/linux-smoke.sh.
import assert from "node:assert/strict"
import { Meter } from "../src/meter.ts"
import { runJob } from "../src/worker.ts"

const [db, group, cwd] = process.argv.slice(2)
const m = new Meter(db, 1, group, cwd)
try {
  for (const [name, cmd, expected] of [
    ["normal", "test \"$(id -un)\" = worker && test \"$(id -u)\" != 0", "done"],
    ["background", "setsid sleep 30 & sleep 0.2", "done"],
    ["busy", "setsid sh -c 'while :; do :; done' & while :; do :; done", "stopped"]
  ]) {
    const result = await runJob(m, name, 0.0001, ["/bin/sh", "-c", cmd], cwd)
    console.log(JSON.stringify(result))
    assert.equal(result.state, expected)
    assert.equal(result.remaining, false)
    assert.ok(result.cost <= result.price)
  }
  m.begin("interrupted", 0.0002)
} finally { m.close() }
const next = new Meter(db, 1, group, cwd)
try {
  const last = next.db.prepare("SELECT * FROM job ORDER BY id DESC LIMIT 1").get()
  assert.equal(last?.state, "lost")
  assert.equal(last?.cost, 0.0002)
  assert.ok(next.total.cpuSeconds > 0)
  assert.equal(next.carried.cpuSeconds, m.total.cpuSeconds)
  assert.ok(next.intervalUsage().cpuSeconds < next.total.cpuSeconds)
  assert.equal(next.intervalUsage().requests, 1)
} finally { next.close() }
