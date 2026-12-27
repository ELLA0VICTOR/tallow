import { DatabaseSync } from "node:sqlite"
import type { Job } from "./porch.ts"

// Stage 2 driver on Windows. Store only opaque IDs, timing and costs. The
// door keeps the job data separately. No timer or listener on a Sprite.
export class DoorQueue {
  db:DatabaseSync
  constructor(file:string) {
    this.db=new DatabaseSync(file)
    this.db.exec(`CREATE TABLE IF NOT EXISTS queue(
      id TEXT PRIMARY KEY, due INTEGER NOT NULL, used INTEGER NOT NULL,
      cost REAL NOT NULL, claimed INTEGER NOT NULL DEFAULT 0)`)
  }
  enqueue(id:string, job:Job, now=Date.now()) {
    if (!job.retried || !job.due || !Number.isSafeInteger(job.due) ||
        !Number.isInteger(job.used) || job.used<0 || job.used>=4 ||
        !Number.isFinite(job.computerDollars) || job.computerDollars<0) throw Error("Invalid retry")
    this.db.prepare("INSERT INTO queue(id,due,used,cost) VALUES(?,?,?,?)").run(
      id,Math.max(now+300000,job.due),job.used,job.computerDollars)
  }
  take(now=Date.now()) {
    return this.db.prepare(`UPDATE queue SET claimed=1 WHERE id=(
      SELECT id FROM queue WHERE claimed=0 AND due<=? ORDER BY due,id LIMIT 1
    ) RETURNING id,used,cost`).get(now) as {id:string,used:number,cost:number}|undefined
  }
  close(){this.db.close()}
}
