// Windows rehearsal of the door's delayed queue. No Fly credential in the queue.
import { execFileSync } from "node:child_process"
import { homedir } from "node:os"
import { join } from "node:path"
import { readFileSync } from "node:fs"
import { setTimeout as sleep } from "node:timers/promises"
import { readLimit } from "../stage1/guard.ts"
import { DoorQueue } from "./door-queue.ts"
import type { Job } from "./porch.ts"

const [source,mode]=process.argv.slice(2)
if(!["router","visitors","forced"].includes(mode)) throw Error("Unknown batch")
const queue=new DoorQueue(".local/queue-"+mode+".sqlite")
const rows=JSON.parse(readFileSync(source,"utf8")) as Array<Pick<Job,"due"|"used"|"computerDollars">&{id:number}>
for(const row of rows) {
  if (!row.due) continue
  if(!Number.isSafeInteger(row.id)||row.id<0||row.id>9) throw Error("Bad id")
  queue.enqueue(String(row.id),{...row,task:{kind:"csv",headers:[]},retried:true},row.due-300000)
}
const fly=join(homedir(),".fly","bin","flyctl.exe")
for (;;) {
  const next=queue.db.prepare("SELECT min(due) t FROM queue WHERE claimed=0").get()?.t
  if(next==null) break
  // The laptop clock and the Sprite clock can differ. Add a safety margin.
  await sleep(Math.max(0,Number(next)+60000-Date.now()))
  readLimit("personal","tallow-porch",50)
  const row=queue.take()
  if(!row) continue
  const cmd=["sprites","exec","-o","personal","-s","tallow-porch","--no-port-forward","--no-stdin",
    "--timeout","2m","--","sudo","-n","unshare","--mount","--propagation","private","bash",
    "/opt/tallow/stage2/porch.sh",mode,row.id,String(row.used)]
  try {
    const log=execFileSync(fly,cmd,{encoding:"utf8",stdio:["ignore","pipe","ignore"],windowsHide:true,timeout:135000})
    const result=JSON.parse(log.split("\n").find(s=>s.startsWith('{"mode":'))!)
    if(result.id!==Number(row.id)||result.mode!==mode||result.due) throw Error("Malformed result")
    result.computerDollars+=row.cost
    console.log(JSON.stringify(result))
    await sleep(Math.max(3000,result.cooldownMs))
  } catch { console.error("Retry unconfirmed for sample "+row.id);process.exitCode=1 }
}
queue.close()
