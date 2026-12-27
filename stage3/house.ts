import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { chmodSync, chownSync, mkdtempSync } from "node:fs"
import { setTimeout as sleep } from "node:timers/promises"
import { Meter } from "../src/meter.ts"
import { delta,live,total } from "../src/counts.ts"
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
const start=stamp()
const meter=new Meter("data/meter-v3.sqlite",parent,"/opt/tallow",Number(size))
const reading=()=>live(meter.intervalUsage(),meter.seconds-meter.carriedSeconds)
const log=(data:object)=>console.log(JSON.stringify(data))
const heartbeat=setInterval(()=>log({elapsed:meter.seconds-meter.carriedSeconds,live:reading()}),15000)
log({start,mode})
try {
  if (mode!=="bench") throw Error("Unknown rehearsal")
  for (const name of ["files","memory","video","wait"]) {
    await sleep(1200)
    meter.tick()
    const before={...meter.total},t=meter.seconds,from=stamp()
    const args=name==="wait"?["/bin/sleep","40"]:["/usr/bin/python3","-I","/opt/tallow/stage3/media.py",name]
    const row=await runJob(meter,name,name==="video"?0.020:0.001,args,workdir(),parent)
    meter.tick()
    const to=stamp(),seconds=meter.seconds-t,raw=delta(meter.total,before)
    log({job:name,from,to,seconds,raw,live:live(raw,seconds),state:row.state,remaining:row.remaining,price:row.price})
    assert.equal(row.state,"done")
    assert.ok(!row.remaining && row.cost<=row.price)
    assert.ok(total(reading())<0.025)
  }
  await sleep(1200)
} finally {
  clearInterval(heartbeat)
  meter.close()
  log({start,end:stamp(),seconds:meter.seconds-meter.carriedSeconds,raw:meter.intervalUsage(),live:reading()})
}
