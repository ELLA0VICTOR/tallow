import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { chmodSync, chownSync, mkdtempSync, readFileSync } from "node:fs"
import { setTimeout as sleep } from "node:timers/promises"
import { Meter,diskMB as mb } from "../src/meter.ts"
import { delta,forecast,total,type Profile } from "../src/counts.ts"
import { combine,type Run } from "../src/reconcile.ts"
import { runJob } from "../src/worker.ts"

const [parent,size,mode] = process.argv.slice(2)
assert.match(parent,/^\/run\/tallow-[\w]+\/sprite-workload$/)
const uid=Number(execFileSync("id",["-u","worker"]))
const gid=Number(execFileSync("id",["-g","worker"]))
assert.ok(uid>0 && gid>0)
const run=mkdtempSync("/opt/tallow/work-")
chmodSync(run,0o711)
function workdir() {
  const path=mkdtempSync(run+"/job-")
  chownSync(path,uid,gid)
  return path
}
const stamp=()=>new Date().toISOString()
const profile:Profile|undefined=mode==="learn"?undefined:JSON.parse(readFileSync("stage3/profile.json","utf8"))
const jobs:Run["jobs"]=[]
const origin=mb()
const start=stamp()
const meter=new Meter("data/meter-v3.sqlite",parent,"/opt/tallow",Number(size),profile)
const reading=()=>forecast(meter.intervalUsage(),meter.seconds-meter.carriedSeconds,mb()-origin,profile)
const log=(data:object)=>console.log(JSON.stringify(data))
const heartbeat=setInterval(()=>log({elapsed:meter.seconds-meter.carriedSeconds,live:reading()}),15000)
log({start,mode})
try {
  assert.ok(["learn","video","web"].includes(mode))
  for (const storage of mode==="learn"?["disk","ram"]:[process.argv[5]||"ram"]) {
    const name=mode+"-"+storage
    await sleep(1200)
    meter.tick()
    const before={...meter.total},t=meter.seconds,from=stamp()
    const initial=mb()
    const args=["/usr/bin/python3","-I","/opt/tallow/stage3/study.py",mode,storage]
    const row=await runJob(meter,name,mode==="learn"?0.007:0.022,args,workdir(),parent)
    meter.tick()
    const to=stamp(),seconds=meter.seconds-t,raw=delta(meter.total,before)
    const written=mb()-initial
    const record={job:name,from,to,seconds,raw,mb:written,live:forecast(raw,seconds,written,profile),state:row.state,remaining:row.remaining,price:row.price}
    jobs.push(record)
    log(record)
    assert.equal(row.state,"done")
    assert.ok(!row.remaining && row.cost<=row.price)
    assert.ok(total(reading())<0.025)
  }
  await sleep(1200)
} finally {
  clearInterval(heartbeat)
  meter.close()
  const summary={start,end:stamp(),seconds:meter.seconds-meter.carriedSeconds,raw:meter.intervalUsage(),mb:mb()-origin,live:reading(),profile}
  if(profile) summary.live=combine({...summary,jobs})
  log(summary)
}
