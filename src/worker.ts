import { spawn } from "node:child_process"
import { once } from "node:events"
import { accessSync, constants, lstatSync, mkdirSync, readdirSync, readFileSync, rmdirSync, writeFileSync } from "node:fs"
import { setTimeout as wait } from "node:timers/promises"
import { accumulate, emptyUsage, Stopper } from "./cost.ts"
import { memory, Meter, now, root, sample } from "./meter.ts"

// Stage 1 programs write only flat output files in a fresh directory.
// Estimate one object write per output. FlyFS performs the actual batching.
function outputs(cwd: string) {
  let bytes = 0, files = 0
  for (const name of readdirSync(cwd)) {
    const info = lstatSync(cwd + "/" + name, { throwIfNoEntry: false })
    if (!info) continue
    if (name==="scratch" && info.isDirectory()) continue
    if (!info.isFile()) throw new Error("Unexpected output entry")
    bytes += info.blocks * 512
    files++
  }
  return { bytes, files }
}

export function populated(group: string) {
  const match = /^populated ([01])$/m.exec(readFileSync(group + "/cgroup.events", "utf8"))
  if (!match) throw new Error("Cannot check worker processes")
  return match[1] === "1"
}

export async function drain(group: string) {
  const deadline = now() + 2
  do {
    writeFileSync(group + "/cgroup.kill", "1")
    if (!populated(group)) return
    await wait(5)
  } while (now() < deadline)
  throw new Error("Worker cgroup did not empty")
}

function releaseCache(group: string) {
  const before = memory(group)
  try {
    writeFileSync(group + "/memory.reclaim", String(before))
    return { before, after: memory(group), complete: true }
  } catch (e) {
    return { before, after: memory(group), complete: false, error: (e as NodeJS.ErrnoException).code }
  }
}

// The helper enters the cgroup before dropping privilege. No job argument
// is evaluated as a shell program by this wrapper.
const enter = `
  set -eu
  echo "$$" > "$1/cgroup.procs"
  shift
  exec /usr/bin/unshare --net -- /usr/bin/setpriv --reuid=worker --regid=worker --clear-groups \\
    --no-new-privs --bounding-set=-all --inh-caps=-all --ambient-caps=-all -- "$@"
`

export async function runJob(meter: Meter, type: string, price: number, argv: string[], cwd: string,
  parent = root) {
  const stop = new Stopper(price)
  const group = parent + "/tallow-worker"
  const usage = emptyUsage()
  // Exclusive mkdir prevents a concurrent supervisor from sharing this boundary.
  mkdirSync(group)
  try {
    accessSync(group + "/cgroup.kill", constants.W_OK)
    writeFileSync(group + "/pids.max", "64")
    writeFileSync(group + "/memory.max", String(512 * 2 ** 20))
    if (outputs(cwd).files) throw new Error("Job directory must be empty")
    let previous = sample(group, 0, 0)
    const id = meter.begin(type, price)
    // Edge writes are a known fixed charge, not a sustained per-second rate.
    stop.cost = meter.running(0)
    const child = spawn("/bin/sh", ["-c", enter, "enter", group, ...argv], {
      cwd, stdio: "ignore", env: { PATH: "/usr/bin:/bin", HOME: cwd, LANG: "C.UTF-8" }
    })
    let ended = false
    const exited = once(child, "exit").then(([code]) => code, () => -1)
      .finally(() => { ended = true })
    let stopped = false
    let samples = 0
    const read = () => {
      const { bytes, files } = outputs(cwd)
      const current = sample(group, bytes, Math.max(files, previous.requests))
      const dt = current.time - previous.time
      accumulate(usage, previous, current)
      previous = current
      samples++
      return stop.shouldStop(meter.running(usage.requests), dt) || meter.storageProjection>=price
    }
    try {
      // Never let an empty group at launch race the child's initial move.
      while (!ended && !populated(group)) {
        if (now() - previous.time > 2) throw new Error("Worker failed to enter cgroup")
        await wait(2)
      }
      while (!ended) {
        await Promise.race([wait(60), exited])
        if (meter.error) throw meter.error
        if (read() && !ended) {
          stopped = true
          break
        }
      }
    } finally {
      if (!ended) child.kill("SIGKILL")
      await drain(group)
      await exited
      await drain(group)
    }
    read()
    meter.flushes += usage.requests
    const remaining = populated(group)
    const cache = releaseCache(group)
    const state = stopped ? "stopped" : (await exited) === 0 ? "done" : "failed"
    const reason = stopped ? "stopped at the price" : state
    meter.finish(id, stop.cost, state, reason)
    return { type, state, price, cost: stop.cost, remaining, samples, usage, cache }
  } finally {
    await drain(group)
    rmdirSync(group)
  }
}
