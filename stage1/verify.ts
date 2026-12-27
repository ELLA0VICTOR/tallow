import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { dollars } from "../src/cost.ts"
import { compare } from "./compare.ts"
import { mixed, trials as allTrials } from "./jobs.ts"

// Offline verification only. No network requests and no Sprite startup.
const path = process.argv[2] || "evidence/house-1.json"
const run = JSON.parse(readFileSync(path, "utf8"))
const stage2 = process.argv.includes("--mixed")
const trials = stage2 ? mixed : allTrials
assert.equal(trials.length, stage2 ? 10 : 30)
assert.equal(run.jobs.length, trials.length)
const stopped: number[] = []
for (const [index, expected] of trials.entries()) {
  const row = run.jobs[index]
  assert.equal(row.index, index)
  assert.equal(row.type, expected.kind)
  assert.equal(row.price, expected.price)
  assert.equal(row.state, expected.expected)
  assert.equal(row.remaining, false)
  assert.ok(row.samples > 0 && row.usage.cpuSeconds > 0)
  assert.equal(row.cost, dollars(row.usage, run.factor))
  assert.ok(row.cost <= row.price)
  if (row.state === "stopped") stopped.push(row.cost * 100)
}
assert.equal(stopped.length, stage2 ? 0 : 20)
console.log({
  smallCompleted: 10, stopped: stopped.length, remaining: 0,
  ...(stopped.length ? { minCents: Math.min(...stopped), maxCents: Math.max(...stopped) } : {}),
  estimatedCents: dollars(run.total, run.factor) * 100
})
if (process.argv[3] && !process.argv[3].startsWith("--")) {
  const report = JSON.parse(readFileSync(process.argv[3], "utf8"))
  assert.equal(Date.parse(report.start), Date.parse(run.start))
  assert.equal(Date.parse(report.end), Date.parse(run.end))
  const comparison = compare(run.total, run.factor, report, stage2 || process.argv.includes("--repeat"))
  console.log(comparison)
  if (comparison.action !== "pass") process.exitCode = 1
}
