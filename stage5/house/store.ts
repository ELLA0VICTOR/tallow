import { Bank } from "../../src/bank.ts"
import { validate } from "../../src/price.ts"
import { assess } from "../../stage4/house/anything.ts"
import { publicURL } from "../../stage4/porch/fetch.ts"
import type { Event } from "../../stage4/timeline.ts"

export const idPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
export const filePattern = /^[a-z0-9_-]{1,80}\.(?:pdf|txt|mp4|xlsx)$/
export const sourceId = /^\d{1,24}$/
export const sensitive = /(?:@|\b(?:sk-[\w-]{15,}|github_pat_|gh[pousr]_[\w-]{15,}|bearer\s+\S{8,}|(?:api[_ ]?key|access[_ ]?token|secret|password)\s*[:=]))/i
const kinds = ["text","clips","brief","watch","bug","paperwork"] as const
const cents = 10_000_000
export type Item = {kind:typeof kinds[number], ask:string, source:string, price_cents:number}
export type Plan = {id:string,start_at:string,jobs:Item[]}
export type Delivery = {check:string,files:string[],events:Event[],external?:string}
export function requireValid(value:unknown):asserts value {
  if (!value) throw new Error("Invalid house request")
}
export function validatePlan(body:Plan,now=Date.now()):Plan {
  requireValid(body && typeof body.id==="string" && idPattern.test(body.id))
  const start=Date.parse(body.start_at)
  requireValid(typeof body.start_at==="string" && /Z$|[+-]\d\d:\d\d$/.test(body.start_at) &&
    start>=now-5*60_000 && start<=now+8*86_400_000)
  requireValid(Array.isArray(body.jobs) && body.jobs.length>0 && body.jobs.length<=10)
  const jobs=body.jobs.map(({kind,ask,source="",price_cents})=>{
    requireValid(kinds.includes(kind) && typeof ask==="string" && ask.trim() && ask.length<=20000 &&
      !/[\u0000-\u001f]/.test(ask) && !sensitive.test(ask))
    requireValid(typeof price_cents==="number" && Number.isFinite(price_cents) &&
      price_cents===Math.round(price_cents*100)/100)
    validate(Math.round(price_cents*cents))
    requireValid(typeof source==="string" && !sensitive.test(source))
    if (kind==="text") requireValid(!source && !assess(ask).refused)
    if (kind==="bug") requireValid(/^[1-7]$/.test(source))
    if (kind==="clips") requireValid(sourceId.test(source))
    if (kind==="paperwork") requireValid(!source || source==="My receipts" || source==="Dec30")
    if (kind==="brief") requireValid(ask.length<=1200)
    if (kind==="watch" || (kind==="brief" && !sourceId.test(source))) {
      const page=publicURL(source)
      requireValid(!page.search && !page.port)
      source=page.href
    }
    return {kind,ask:ask.trim(),source,price_cents}
  })
  return {id:body.id,start_at:new Date(start).toISOString(),jobs}
}

// Leave at least two cents for startup and administration during rehearsal.
// The door also checks the whole account, lifetime, and outstanding reservations.
export class Plans extends Bank {
  constructor(path="data/house5.sqlite") {
    super(path,(path==="data/real.sqlite"?29:8)*cents)
    this.db.exec(`CREATE TABLE IF NOT EXISTS plans(id TEXT PRIMARY KEY, body TEXT NOT NULL,
      stopped INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS deliveries(id TEXT PRIMARY KEY, body TEXT NOT NULL);`)
  }
  // bank.agree and bank.close can participate in the same atomic write as the list.
  override tx<T>(fn:()=>T):T { return this.db.isTransaction ? fn() : super.tx(fn) }
  add(body:Plan,now=Date.now()) {
    const plan=validatePlan(body,now)
    const rows=plan.jobs.map((j,i)=>({id:plan.id+"-"+i,kind:j.kind,price:Math.round(j.price_cents*cents)}))
    return this.tx(()=>{
      const saved=this.db.prepare("SELECT body FROM plans WHERE id=?").get(plan.id)
      if (saved) requireValid(saved.body===JSON.stringify(plan))
      else {
        requireValid(!this.db.prepare("SELECT 1 FROM orders WHERE state IN ('running','held')").get())
        if(plan.jobs.some(j=>j.kind==="watch")){
          const urls=new Map<string,number>()
          const day=plan.start_at.slice(0,10)
          const look=(source:string)=>{
            const count=(urls.get(source)??0)+1
            urls.set(source,count)
            requireValid(count<=4 && urls.size<=2)
          }
          const old=this.db.prepare("SELECT body FROM plans WHERE substr(json_extract(body,'$.start_at'),1,10)=?").all(day)
          for(const row of old) {
            const p=JSON.parse(String(row.body)) as Plan
            p.jobs.forEach((j,i)=>{
              if(j.kind==="watch" && this.order(p.id+"-"+i)?.opened)look(j.source)
            })
          }
          for(const job of plan.jobs)if(job.kind==="watch")look(job.source)
        }
        this.agree(rows,rows.reduce((n,r)=>n+r.price,0))
        this.db.prepare("INSERT INTO plans(id,body) VALUES(?,?)").run(plan.id,JSON.stringify(plan))
      }
      return this.view(plan.id)
    })
  }
  plan(id:string):Plan {
    requireValid(idPattern.test(id))
    const row=this.db.prepare("SELECT body FROM plans WHERE id=?").get(id)
    requireValid(row)
    return JSON.parse(String(row.body))
  }
  stopped(id:string) {
    return this.db.prepare("SELECT stopped FROM plans WHERE id=?").get(id)?.stopped!==0
  }
  stop(id:string) {
    return this.tx(()=>{
      const {jobs}=this.plan(id)
      this.db.prepare("UPDATE plans SET stopped=1 WHERE id=?").run(id)
      for(let i=0;i<jobs.length;i++){
        const key=id+"-"+i
        if(this.db.prepare("UPDATE orders SET state='stopped',closed=? WHERE id=? AND state='held'")
          .run(new Date().toISOString(),key).changes) {
          this.receipt({id:key,state:"stopped",price:Math.round(jobs[i].price_cents*cents),charge:0,source:"cancelled before starting"})
        }
      }
      return this.view(id)
    })
  }
  deliver(id:string,value:Delivery) {
    requireValid(value.files.every(f=>filePattern.test(f)))
    requireValid(!value.external || /^https:\/\/github\.com\/ELLA0VICTOR\/trove\/pull\/[1-9]\d*$/.test(value.external))
    this.db.prepare("INSERT INTO deliveries VALUES(?,?)").run(id,JSON.stringify(value))
  }
  view(id:string) {
    const {start_at,jobs}=this.plan(id)
    let agreed=0,cost=0,held=0
    const rows=jobs.map((item,i)=>{
      const key=id+"-"+i, order=this.order(key)!
      const state=String(order.state)
      const amount=Math.min(Number(order.price),Number(order.spent))
      agreed+=Number(order.price)
      cost+=amount
      if(state==="held" || state==="running") held+=Number(order.price)
      const row=this.db.prepare("SELECT body FROM deliveries WHERE id=?").get(key)
      const result:Delivery|undefined=row?JSON.parse(String(row.body)):undefined
      const files=(result?.files??[]).map(name=>({name,url:"/file/"+id+"/"+i+"/"+name}))
      if(result?.external) files.push({name:"Draft pull request",url:result.external})
      const check=result?.check??(state==="lost"?"Interrupted. The full price was kept.":
        state==="stopped"?"Stopped before starting.":state==="running"?"Working.":"Waiting to start.")
      return {id:key,kind:item.kind,ask:item.ask,price:item.price_cents,cost:amount/cents,
        state,check,from:order.opened,to:order.closed,files,events:result?.events??[]}
    })
    const state=rows.some(r=>r.state==="running")?(this.stopped(id)?"stopping":"running"):
      held?"scheduled":rows.some(r=>r.state==="stopped")?"stopped":rows.every(r=>r.state==="done")?"done":"partly"
    return {id,start_at,state,rows,receipt:{agreed:agreed/cents,cost:cost/cents,
      given_back:(agreed-cost-held)/cents,held:held/cents}}
  }
}
