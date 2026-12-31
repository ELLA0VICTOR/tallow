import { readFileSync,writeFileSync,mkdirSync } from "node:fs"
import { setTimeout as sleep } from "node:timers/promises"
import { randomUUID } from "node:crypto"
import { Plans,idPattern,requireValid,type Delivery } from "./store.ts"
import { execute } from "./jobs.ts"
import { Engine } from "../../src/engine.ts"
import { units,scale } from "../../src/price.ts"
import { total } from "../../src/counts.ts"
import { Sandbox,Failure } from "../../stage4/sandbox.ts"
import { Timeline } from "../../stage4/timeline.ts"

process.umask(0o077)
async function main(){
  const [parent,bytes,id,which]=process.argv.slice(2)
  requireValid(/^\/run\/tallow-[A-Za-z0-9]+\/sprite-workload$/.test(parent) &&
    Number.isSafeInteger(+bytes) && +bytes>0 && idPattern.test(id) &&
    /^(?:[0-9]|all|next)$/.test(which))
  const live=Date.now()>=Date.parse("2027-01-01")
  const store=new Plans(live?"data/real.sqlite":undefined)
  const journal=live?"data/real.jsonl":"data/house5.jsonl"
  const plan=store.plan(id)
  requireValid((Date.parse(plan.start_at)>=Date.parse("2027-01-01"))===live)
  requireValid(Date.now()<Date.parse("2027-02-01") && Date.now()-Date.parse(plan.start_at)<86400000)
  const delay=Date.parse(plan.start_at)-Date.now()
  requireValid(delay<=40_000)
  if(delay>0)await sleep(delay)
  const prefix="wake-"+randomUUID()
  store.recover(prefix+"-recovery",0)
  const profile=JSON.parse(readFileSync("stage3/profile.json","utf8"))
  mkdirSync("data/results",{mode:0o700,recursive:true})
  for(let i=0;i<plan.jobs.length;i++){
    if(!live && Date.now()>=Date.parse("2026-12-31T22:00Z"))break
    const key=id+"-"+i
    const order=store.order(key)!
    if(order.state!=="held")continue
    if(store.stopped(id))break
    if(which!=="all" && which!=="next" && Number(which)!==i)continue
    const price=Number(order.price)/scale
    const engine=new Engine(parent,+bytes,store,prefix+"-"+i,profile)
    const timeline=new Timeline()
    engine.begin(key,price)
    const box=new Sandbox(engine,parent,"house",price)
    let requested=false
    const cancel=setInterval(()=>{
      try {
        if(!store.stopped(id))return
        requested=true
      } catch { /* If the stop flag cannot be read, fail closed. */ }
      box.killed=true
      box.active?.kill("SIGKILL")
      writeFileSync(box.group+"/cgroup.kill","1")
    },80)
    let delivery:Delivery={check:"Could not verify the result.",files:[],events:timeline.events}
    let state:"done"|"partly"|"failed"|"stopped"="failed"
    try{
      const result=await execute(plan.jobs[i],key,box,(type,say)=>
        timeline.add(type,say,Math.min(Number(order.price),units(engine.running(0)))/1e7))
      state=result.state??"done"
      delivery={...result,events:timeline.events}
    }catch(e){
      if(e instanceof Failure && /^[\w ,.'’!?-]{1,128}$/.test(e.message))delivery.check=e.message
    }finally{
      clearInterval(cancel)
      await box.close()
      if(box.killed || store.stopped(id)){
        state="stopped"
        delivery={check:requested||store.stopped(id)?"Stopped at your request.":"Stopped before the price.",
          files:[],events:timeline.events}
      }
      store.tx(()=>{
        engine.finish(0,0,state,delivery.check)
        const cost=Math.min(Number(order.price),units(total(engine.final!.live)))/1e7
        const type=state==="done"||state==="partly"?"sealed":state
        timeline.add(type,delivery.check,cost)
        timeline.add("asleep",which==="all" || i===plan.jobs.length-1?"Finished this job":"Resting between jobs",cost)
        store.deliver(key,delivery)
      })
    }
    const report=engine.finishRun()
    const path="data/results/"+key+"/"
    mkdirSync(path,{mode:0o700,recursive:true})
    timeline.save(path+"events.jsonl")
    writeFileSync(path+"usage.json",JSON.stringify({...report,sprite:"tallow-house"}),{flag:"wx",flush:true})
    store.sync(journal)
    // Send a hint only. The door pulls the signed plan from the private service.
    for(let attempt=0;attempt<2;attempt++){
      try{
        const reply=await fetch("https://trytallow.vercel.app/api/house/finished",{
          method:"POST",redirect:"error",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({id,index:i}),signal:AbortSignal.timeout(12500)})
        if(reply.ok)break
      }catch{}
      await sleep(600)
    }
    if(which!=="all")break
  }
  store.sync(journal)
  store.db.close()
}

main().catch(()=>{
  // Do not relay private requests, model replies or paths to automation logs.
  process.stderr.write("House list could not start or continue safely.\n")
  process.exit(1)
})
