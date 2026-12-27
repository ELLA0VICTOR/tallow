import assert from "node:assert/strict"
import { chmodSync,chownSync,mkdtempSync,readFileSync,existsSync,writeFileSync } from "node:fs"
import { execFileSync,spawn } from "node:child_process"
import { setTimeout as sleep } from "node:timers/promises"
import { Bank,type Offer } from "../src/bank.ts"
import { Engine } from "../src/engine.ts"
import { runJob } from "../src/worker.ts"
import { quote,scale } from "../src/price.ts"
import { total,type Profile } from "../src/counts.ts"
import { race } from "./orders.ts"

const [parent,size,mode,prefix]=process.argv.slice(2)
assert.match(parent,/^\/run\/tallow-[\w]+\/sprite-workload$/)
assert.match(prefix,/^[a-z0-9-]{1,28}$/)
process.umask(0o077)
const log=(x:object)=>console.log(JSON.stringify(x))
const report="data/house-v4.jsonl"
const profile:Profile=JSON.parse(readFileSync("stage3/profile.json","utf8"))
const bank=new Bank("data/house-v4.sqlite")
const clean=()=>!existsSync(parent+"/tallow-worker")
const workerCount=()=>{
  const uid=Number(execFileSync("id",["-u","worker"]))
  return execFileSync("ps",["-eo","uid=,stat="],{encoding:"utf8"}).split("\n").filter(line=>{
    const [u,state]=line.trim().split(/\s+/)
    return Number(u)===uid && !state.startsWith("Z")
  }).length
}
if(mode==="orders"){
  log({race:await race("data/"+prefix+".sqlite")})
} else if(mode==="recover"){
  const result=bank.recover(prefix+"-recover",0)
  const job=bank.order(prefix+"-0")
  log({result,job,clean:clean(),workers:workerCount(),book:bank.sync(report)})
} else if(mode==="settle"){
  const batch=JSON.parse(readFileSync("stage3/adjustments.json","utf8"))
  for(const r of batch){
    const before=bank.balance()
    const after=bank.settle(r.items,r.gapIds,r.awake,r.measured)
    const entries=r.items.map((i:{id:string})=>bank.order(i.id))
    const charged=entries.reduce((s:number,e:{price:number,spent:number})=>s+Math.min(e.price,e.spent),0)/scale
    const miscount=entries.reduce((s:number,e:{price:number,spent:number})=>s+Math.max(0,e.spent-e.price),0)/scale
    const difference=charged+miscount+r.awake-r.measured
    assert.ok(Math.abs(difference)<=0.0001)
    const check={settled:r.id,before,after,book:bank.sync(report),charged,miscount,awake:r.awake,difference}
    log(check)
    if(r.id.startsWith("night")){
      assert.match(r.id,/^night[a-z0-9-]+$/)
      const path="data/"+r.id+"-morning.json"
      const old=JSON.parse(readFileSync(path,"utf8"))
      const night=old.night.map((j:{id:string,file:string|null},i:number)=>{
        const e=entries[i]
        assert.equal(e.id,j.id)
        if(j.file) assert.equal(readFileSync(j.file,"utf8"),"finished")
        return {id:j.id,state:e.state,file:j.file,price:e.price/scale,charged:Math.min(e.spent,e.price)/scale,
          actual:e.spent/scale,ok:e.state==="done" && !!j.file}
      })
      const morning={offers:old.offers,pauses:old.pauses,night,charged,miscount,awake:r.awake,measured:r.measured,
        difference,source:"from Fly.io's count"}
      writeFileSync(path,JSON.stringify(morning)+"\n",{flush:true})
      log({morning})
    }
  }
} else {
  assert.ok(["night","small","large","cut-service","cut-cold"].includes(mode))
  const uid=Number(execFileSync("id",["-u","worker"]))
  const gid=Number(execFileSync("id",["-g","worker"]))
  assert.ok(uid>0 && gid>0)
  const run=mkdtempSync("/opt/tallow/work-")
  chmodSync(run,0o711)
  const spin="while :; do :; done"
  const jobs:Record<string,string[]>={
    single:["/bin/sh","-c",spin],
    several:["/bin/sh","-c","("+spin+") & ("+spin+") & "+spin],
    memory:["/usr/bin/python3","-I","-c","a=[]\nwhile True:\n if len(a)<300: a.append(bytearray(1024**2))\n sum(a[-1])"],
    detached:["/bin/sh","-c","setsid /bin/sh -c '"+spin+"' & "+spin],
    fail:["/bin/false"],
    sample:["/bin/sh","-c","printf 'finished' > result.txt"]
  }
  const kinds=Object.keys(jobs).slice(0,4)
  const list=mode==="night"?["sample","fail","sample","single","sample"]:
    mode==="small"?Array.from({length:14},()=>kinds).flat():mode==="large"?kinds:["single"]
  const engine=new Engine(parent,Number(size),bank,prefix,profile)
  const recovery=bank.recover(prefix+"-recovery",engine.idleRate)
  const offers:Offer[]=list.map((kind,i)=>({id:prefix+"-"+i,kind,
    price:mode==="night"?quote(kind==="single"?"slow":"sample",1).price:mode==="small"?200000:3000000}))
  const agreed=offers.reduce((s,o)=>s+o.price,0)
  log({menu:offers,total:agreed,recovery,at:engine.since})
  const accepted=bank.agree(offers,agreed)
  engine.flushes++
  log({agreed,accepted,sync:bank.db.prepare("PRAGMA synchronous").get()})
  const pulse=setInterval(()=>log({pulse:engine.seconds,current:engine.current}),30000)
  const night=[]
  const pauses=[]
  for(const [i,offer] of offers.entries()){
    const dir=mkdtempSync(run+"/job-")
    chownSync(dir,uid,gid)
    const pause=mode==="night"?2000:220
    await sleep(pause)
    if(i) pauses.push(pause)
    let watchdog:NodeJS.Timeout|undefined
    if(mode.startsWith("cut-")){
      watchdog=setTimeout(()=>{
        const running=bank.order(offer.id)
        assert.equal(running?.state,"running")
        assert.ok(workerCount()>0)
        const inFlight=engine.running(0)
        log({ready:mode,order:running,balance:bank.balance(),inFlight,workers:workerCount()})
        if(mode==="cut-service") spawn("/bin/kill",["-KILL",String(process.pid)],{stdio:"ignore"})
      },1500)
    }
    const row=await runJob(engine,offer.id,offer.price/scale,jobs[offer.kind],dir,parent)
    clearTimeout(watchdog)
    const j=engine.final!
    j.remaining=row.remaining||!clean()
    const watts=total(j.live)
    const proof={...j,kind:offer.kind,samples:row.samples,stopCost:row.cost,liveCost:watts,within:watts<=j.price}
    log(proof)
    if(mode==="night"){
      const file=dir+"/result.txt"
      const ok=j.state==="done" && existsSync(file) && readFileSync(file,"utf8")==="finished"
      night.push({id:j.job,state:j.state,ok,price:j.price,estimated:watts,file:ok?file:null})
    }
    if(j.remaining) throw Error("Worker left behind")
  }
  clearInterval(pulse)
  await sleep(500)
  const {jobs:completed,...summary}=engine.finishRun()
  log({...summary,clean:clean(),workers:workerCount(),bank:bank.balance(),book:bank.sync(report)})
  if(mode==="night"){
    const morning={offers:agreed/scale,night,pauses,charge:night.reduce((s,j)=>s+Math.min(j.price,j.estimated),0),
      source:"estimated"}
    writeFileSync("data/"+prefix+"-morning.json",JSON.stringify(morning)+"\n",{flush:true})
    log({morning})
  }
}
bank.db.close()
