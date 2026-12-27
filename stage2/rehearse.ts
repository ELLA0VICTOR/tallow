import { isDeepStrictEqual } from "node:util"
import { appendFileSync, readFileSync } from "node:fs"
import { Allowance, askFreeModel, cloud, gateways, router, transport, type Task, type Job } from "./porch.ts"
import { accumulate, emptyUsage } from "../src/cost.ts"
import { sample } from "../src/meter.ts"
import { live,total } from "../src/counts.ts"

const pages = [
  "The library opens at nine. Membership costs nothing. The reading room closes at six.",
  "The train leaves at noon. Bicycles travel free. Tickets are available at the station.",
  "The bakery opens on Tuesday. Bread is baked daily. All orders must be collected by four.",
  "Market stalls open at sunrise. Vendors sell fresh fruit. Parking is available by the river.",
  "The clinic takes appointments online. Check in at reception. Bring your booking reference."
]
const headings = [
  ["full_name","email_address","birth_date"], ["invoice_date","total_amount","customer_name"],
  ["contact_email","city_name","item_count"],["unit_price","product_name","delivery_date"],
  ["event_date","guest_email","ticket_quantity"]
]
const expected = [["text","email","date"],["date","number","text"],["email","text","number"],
  ["number","text","date"],["date","email","number"]]
const tasks:Task[] = [...pages.map(text=>({kind:"page" as const,text})),
  ...headings.map(headers=>({kind:"csv" as const,headers}))]
const [group,mode,index,prior] = process.argv.slice(2).filter(v=>!v.startsWith("--"))
if (!/^\/run\/tallow-[a-zA-Z0-9]+\/sprite-workload$/.test(group)) throw Error("cgroup")
if (!["forced","trial","visitors","router"].includes(mode)) throw Error("mode")
const ledger = new Allowance("limits.db")
// Four earlier OpenRouter completion attempts on this same UTC day.
ledger.db.exec(`INSERT OR IGNORE INTO calls VALUES
(-1,'2026-12-27','z-ai/glm-5.3:free',0,0,0),(-2,'2026-12-27','prime-intellect/intellect-4:free',0,0,0),
(-3,'2026-12-27','prime-intellect/intellect-4:free',0,0,0),(-4,'2026-12-27','prime-intellect/intellect-4:free',0,0,0)`)
const urls=await gateways(mode==="forced" || mode==="router")
if (mode==="forced" || mode==="router") delete urls.cloud
if ((mode==="trial" || mode==="visitors") && !urls.cloud) throw Error("No verified Workers AI")
const send = transport(urls)
const trial = mode==="trial"
const pair = mode==="visitors" ? JSON.parse(readFileSync("leaders.json","utf8")) as string[] : []
if (!pair.every(m=>cloud.includes(m))) throw Error("Invalid pair")
const order=trial?[cloud[Number(index)]]:[...pair,...router]
const rows = mode==="forced" ? [5] : process.argv.includes("--shape") ? [0,5] : prior ? [Number(index)] : tasks.map((_,i)=>i)
let wins=0, neuronTotal=0
for (const id of rows) {
  const task=tasks[id]
  const job:Job = {task,used:Number(prior||0),retried:Boolean(prior),computerDollars:0}
  const usage=emptyUsage()
  let before=sample(group,0,0)
  const started=before.time
  const tick=()=>{
    const after=sample(group,0,0)
    accumulate(usage,before,after)
    before=after
  }
  const timer=setInterval(tick,1000)
  const start=Date.now()
  const result=await askFreeModel(job,order,ledger,send)
  clearInterval(timer)
  tick()
  const valid=!!result.answer && (id<5 ? result.answer.every(q=>pages[id].split(/(?<=\.) /).includes(q)) :
    isDeepStrictEqual(result.answer,expected[id-5]))
  if(valid) wins++
  const neurons=result.attempts.reduce((a,x)=>a+(x.neurons??0),0)
  neuronTotal+=neurons
  const row={mode,id,valid,ms:Date.now()-start,attempts:result.attempts,neurons,model:result.model,
    aiCost:result.answer?0:undefined,computerDollars:total(live(usage,before.time-started)),
    due:trial?undefined:result.waiting?.due,used:result.waiting?.used,error:result.error,
    cooldownMs:Math.max(0,ledger.next()-Date.now())}
  appendFileSync("measurements.jsonl",JSON.stringify(row)+"\n",{mode:0o600})
  console.log(JSON.stringify(row))
  if (trial && result.attempts.length===0) break
}
console.log(JSON.stringify({wins,neuronTotal,totals:ledger.totals(Date.now())}))
ledger.db.close()
