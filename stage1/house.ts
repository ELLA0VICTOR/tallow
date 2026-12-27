import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { chmodSync, chownSync, existsSync, mkdirSync, mkdtempSync, statSync } from "node:fs"
import { houseFactor, Meter } from "../src/meter.ts"
import { runJob } from "../src/worker.ts"
import { trials as allTrials, mixed } from "./jobs.ts"

const [parent, multiplier, size, suite = "stage1"] = process.argv.slice(2)
assert.ok(suite === "stage1" || suite === "mixed")
const trials = suite === "mixed" ? mixed : allTrials
assert.match(parent, /^\/run\/tallow-[a-zA-Z0-9]+\/sprite-workload$/)
const factor = Math.max(houseFactor, Number(multiplier))
assert.ok(factor >= 1 && Number.isFinite(factor))
const uid = Number(execFileSync("id", ["-u","worker"]))
const gid = Number(execFileSync("id", ["-g","worker"]))
assert.ok(uid > 0 && gid > 0)
const run = mkdtempSync("/opt/tallow/work-")
chmodSync(run, 0o711)
const db = "data/rehearsal.sqlite"
const start = new Date().toISOString()
const meter = new Meter(db, factor, parent, "/opt/tallow", Number(size))
console.log(JSON.stringify({ start, factor, trials: trials.length }))
try {
  for (const [index, trial] of trials.entries()) {
    const work = run + "/" + index
    mkdirSync(work, { mode: 0o700 })
    chownSync(work, uid, gid)
    const row = await runJob(meter, trial.kind, trial.price, trial.argv, work, parent)
    console.log(JSON.stringify({ index, ...row }))
    assert.equal(row.remaining, false)
    assert.equal(row.state, trial.expected)
    assert.ok(row.cost <= row.price)
    if (trial.kind === "clip") assert.ok(statSync(work + "/clip.mp4").size > 0)
    if (trial.kind.startsWith("disk-")) {
      assert.equal(statSync(work + "/out.bin").size, Number(trial.kind.slice(5)) * 2 ** 20)
    }
  }
  assert.ok(!existsSync(parent + "/tallow-worker"))
} finally {
  meter.close()
  console.log(JSON.stringify({ start, end: new Date().toISOString(), total: meter.intervalUsage(),
    carried: meter.carried,
    factor: meter.factor, requestsEstimated: true, diskEstimated: true }))
}
