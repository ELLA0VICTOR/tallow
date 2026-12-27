import { readFileSync, statfsSync } from "node:fs"
import { DatabaseSync } from "node:sqlite"
import { accumulate, emptyUsage, type Sample, type Usage } from "./cost.ts"
import { delta, forecast, total, type Profile } from "./counts.ts"

export function diskMB(){
  const row=readFileSync("/proc/diskstats","utf8").split("\n").find(l=>l.trim().split(/\s+/)[2]==="nbd0")
  if(!row) throw Error("No disk counter")
  return Number(row.trim().split(/\s+/)[9])*512/1e6
}

export const root = "/sys/fs/cgroup"
export const now = () => Number(process.hrtime.bigint()) / 1e9

export function memory(dir: string) {
  const bytes = readFileSync(dir + "/memory.current", "utf8").trim()
  if (!/^\d+$/.test(bytes)) throw new Error("Invalid memory reading")
  return Number(bytes)
}

export function diskUsed(path: string) {
  const stats = statfsSync(path)
  return (stats.blocks - stats.bfree) * stats.bsize
}

export function sample(dir: string, hotBytes: number, requests: number): Sample {
  const stat = readFileSync(dir + "/cpu.stat", "utf8")
  const cpu = /^usage_usec (\d+)$/m.exec(stat)
  if (!cpu) throw new Error("Missing cumulative CPU counter")
  return { cpuUs: Number(cpu[1]), memory: memory(dir), hotBytes, requests, time: now() }
}

// One persistent ledger per Sprite. Only the supervisor opens this database.
// The guest cannot observe Fly storage RPCs. Count durable flushes as a proxy
// until the independent usage report supplies the provider's actual counts.
export class Meter {
  db: DatabaseSync
  total: Usage
  readonly carried: Usage
  seconds = 0
  carriedSeconds = 0
  baseline?: {usage:Usage,seconds:number}
  profile?:Profile
  origin=0
  startMB=0
  dir: string
  disk: string
  baseBytes: number
  previous: Sample
  saved: number
  timer?: NodeJS.Timeout
  error?: Error
  flushes = 0

  constructor(path: string, dir = root, disk = "/", hotAtStart = 0,profile?:Profile) {
    this.profile=profile
    if(profile) this.origin=diskMB()
    this.dir = dir
    this.disk = disk
    this.baseBytes = diskUsed(disk) - hotAtStart
    this.previous = sample(dir, hotAtStart, 0)
    this.saved = this.previous.time
    const db = this.db = new DatabaseSync(path)
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      CREATE TABLE IF NOT EXISTS meter (
        seq INTEGER PRIMARY KEY, ts TEXT, cpu_seconds REAL, mem_gb_seconds REAL,
        disk REAL, requests INTEGER, dollars REAL, elapsed REAL
      );
      CREATE TABLE IF NOT EXISTS job (
        id INTEGER PRIMARY KEY, type TEXT, price REAL, started_at TEXT, ended_at TEXT,
        cost REAL, state TEXT, reason TEXT
      );
      CREATE UNIQUE INDEX IF NOT EXISTS one_active ON job(state) WHERE state='running';
      UPDATE job SET cost=price, state='lost', reason='lost in a power cut',
        ended_at=datetime('now') WHERE state='running';
    `)
    const last = db.prepare("SELECT * FROM meter ORDER BY seq DESC LIMIT 1").get()
    this.total = last ? {
      cpuSeconds: Number(last.cpu_seconds), memoryByteSeconds: Number(last.mem_gb_seconds) * 1e9,
      hotByteSeconds: Number(last.disk), requests: Number(last.requests)
    } : emptyUsage()
    this.carried = { ...this.total }
    this.carriedSeconds = this.seconds = Number(last?.elapsed ?? 0)
    this.flushes = 1
    this.tick(true)
    this.timer = setInterval(() => {
      try { this.tick() } catch (err) {
        this.error = err as Error
        clearInterval(this.timer)
      }
    }, 1000)
  }

  intervalUsage(): Usage {
    const delta = emptyUsage()
    for (const key of Object.keys(delta) as (keyof Usage)[]) {
      delta[key] = this.total[key] - this.carried[key]
    }
    return delta
  }

  tick(edge = false) {
    if (this.error) throw this.error
    const current = sample(this.dir, Math.max(0, diskUsed(this.disk) - this.baseBytes), this.flushes)
    this.seconds += current.time-this.previous.time
    accumulate(this.total, this.previous, current)
    this.previous = current
    const cost = total(forecast(this.total,this.seconds,this.profile?diskMB()-this.origin:0,this.profile))
    if (edge || (!this.baseline && current.time - this.saved >= 60)) {
      this.db.prepare("INSERT INTO meter VALUES(NULL,?,?,?,?,?,?,?)").run(
        new Date().toISOString(), this.total.cpuSeconds, this.total.memoryByteSeconds / 1e9,
        this.total.hotByteSeconds, this.total.requests, cost, this.seconds
      )
      this.flushes++
      this.saved = current.time
    }
    return cost
  }

  begin(type: string, price: number) {
    if (this.profile) this.startMB=diskMB()
    this.tick(true)
    this.baseline={usage:{...this.total},seconds:this.seconds}
    const row = this.db.prepare(
      "INSERT INTO job(type,price,started_at,state) VALUES(?,?,?,'running')"
    ).run(type, price, new Date().toISOString())
    this.flushes++
    return row.lastInsertRowid
  }

  storageProjection=0

  running(outputs:number) {
    if(!this.baseline) throw Error("No active job")
    this.tick()
    const raw=delta(this.total,this.baseline.usage)
    // Include the two durable updates still needed to close the job.
    raw.requests+=outputs+2
    return total(forecast(raw,this.seconds-this.baseline.seconds,this.profile?diskMB()-this.startMB:0,this.profile))
  }

  finish(id: number | bigint, cost: number, state: string, reason: string) {
    this.db.prepare(
      "UPDATE job SET ended_at=?,cost=?,state=?,reason=? WHERE id=? AND state='running'"
    ).run(new Date().toISOString(), cost, state, reason, id)
    this.flushes++
    this.tick(true)
    this.baseline=undefined
  }

  close() {
    clearInterval(this.timer)
    try { this.tick(true) } finally { this.db.close() }
  }
}
