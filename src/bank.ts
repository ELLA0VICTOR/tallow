import { DatabaseSync } from "node:sqlite"
import { createHash } from "node:crypto"
import { appendFileSync, readFileSync, existsSync } from "node:fs"
import { limits,scale,units,validate } from "./price.ts"

export type Offer={id:string,kind:string,price:number}
type Closed="done"|"partly"|"failed"|"stopped"|"lost"
const mono=()=>Number(process.hrtime.bigint()/1000000n)
const boot=()=>process.platform==="linux"?readFileSync("/proc/sys/kernel/random/boot_id","utf8").trim():"test"
const sha=(s:string)=>createHash("sha256").update(s).digest("hex")
const source="from Fly.io's count"

export class Bank {
  db:DatabaseSync
  constructor(path:string,limit:number=limits.house){
    const db=this.db=new DatabaseSync(path)
    if(!Number.isSafeInteger(limit)||limit>limits.house||limit<=0) throw Error("Invalid limit")
    db.exec(`PRAGMA busy_timeout=15000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
      CREATE TABLE IF NOT EXISTS budget(id INTEGER PRIMARY KEY CHECK(id=1), ceiling INTEGER, dirty INTEGER,
        boot TEXT, saved INTEGER, idleRate INTEGER, other INTEGER);
      CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, kind TEXT, price INTEGER, state TEXT, spent INTEGER DEFAULT 0,
        actual INTEGER, opened TEXT, closed TEXT);
      CREATE UNIQUE INDEX IF NOT EXISTS serial ON orders(state) WHERE state='running';
      CREATE TABLE IF NOT EXISTS gaps(id TEXT PRIMARY KEY, amount INTEGER, settled INTEGER);
      CREATE TABLE IF NOT EXISTS journal(seq INTEGER PRIMARY KEY, line TEXT, hash TEXT);
      INSERT OR IGNORE INTO budget VALUES(1,${limit},0,'',0,0,0);`)
    if(db.prepare("SELECT ceiling FROM budget").get()?.ceiling!==limit) throw Error("Limit changed")
  }
  tx<T>(fn:()=>T){
    this.db.exec("BEGIN IMMEDIATE")
    try{const result=fn();this.db.exec("COMMIT");return result}
    catch(e){this.db.exec("ROLLBACK");throw e}
  }
  balance(){
    const row=this.db.prepare(`SELECT ceiling,other,
      (SELECT coalesce(sum(price),0) FROM orders WHERE state IN ('held','running')) AS held,
      (SELECT coalesce(sum(spent),0) FROM orders)+(SELECT coalesce(sum(amount),0) FROM gaps) AS spent FROM budget`).get()!
    const spent=Number(row.spent),held=Number(row.held),other=Number(row.other)
    return {spent,held,remaining:Math.min(Number(row.ceiling)-spent-held,900000000-other-spent-held),
      life:scale-other-spent,other}
  }
  agree(orders:Offer[],expected:number,other?:number){
    if(!orders.length||!Number.isSafeInteger(expected)||expected<=0||
       orders.reduce((s,o)=>s+validate(o.price),0)!==expected) throw Error("Wrong total")
    return this.tx(()=>{
      if(other!==undefined){
        if(!Number.isSafeInteger(other)||other<0||other>scale) throw Error("Invalid sibling spend")
        this.db.prepare("UPDATE budget SET other=?").run(other)
      }
      if(this.balance().remaining<expected) throw Error("Insufficient life")
      const insert=this.db.prepare("INSERT INTO orders(id,kind,price,state) VALUES(?,?,?,'held')")
      for(const o of orders) {
        if(!/^[A-Za-z0-9_.-]{1,100}$/.test(o.id)||!o.kind) throw Error("Invalid order")
        insert.run(o.id,o.kind,o.price)
      }
      return this.balance()
    })
  }
  receipt(record:object){
    const previous=this.db.prepare("SELECT hash FROM journal ORDER BY seq DESC LIMIT 1").get()?.hash??null
    const line=JSON.stringify({...record,previous})
    this.db.prepare("INSERT INTO journal VALUES(NULL,?,?)").run(line,sha(line))
  }
  sync(file:string){
    // SQLite is the durable outbox. Rebuild a missing tail after a crash.
    const raw=existsSync(file)?readFileSync(file,"utf8"):""
    const lines=raw?raw.trimEnd().split("\n"):[]
    const rows=this.db.prepare("SELECT line,hash FROM journal ORDER BY seq").all()
    let previous:string|null=null
    if(lines.length>rows.length||raw&&!raw.endsWith("\n")) throw Error("Incomplete journal")
    for(const [n,r] of rows.entries()){
      const line=String(r.line)
      if(sha(line)!==r.hash||JSON.parse(line).previous!==previous||
        (n<lines.length&&lines[n]!==line)) throw Error("Journal mismatch")
      if(n>=lines.length) appendFileSync(file,line+"\n",{mode:0o600,flush:true})
      previous=String(r.hash)
    }
    return {lines:rows.length,head:previous}
  }
  open(id:string,price:number,at:string,idle?:{id:string,cost:number}){
    this.tx(()=>{
      if(idle) this.gap(idle.id,units(idle.cost))
      if(this.balance().remaining<0) throw Error("Life exhausted")
      if(this.db.prepare("UPDATE orders SET state='running',opened=? WHERE id=? AND state='held' AND price=?")
        .run(at,id,validate(price)).changes!==1) throw Error("No matching hold")
      this.db.exec("UPDATE budget SET dirty=0")
    })
  }
  order(id:string){return this.db.prepare("SELECT * FROM orders WHERE id=?").get(id)}
  private finish(id:string,state:Closed,cost:number,at:string){
    const o=this.order(id)
    if(!o||o.state!=="running") throw Error("No running order")
    const price=Number(o.price),spent=state==="lost"?price:units(cost)
    this.db.prepare("UPDATE orders SET state=?,spent=?,closed=? WHERE id=?").run(state,spent,at,id)
    this.receipt({id,state,price,charge:Math.min(price,spent),opened:o.opened,closed:at,source:"estimated"})
    if(spent>price) this.receipt({id,name:"my miscount",charge:spent-price,source:"estimated"})
  }
  close(id:string,state:Closed,cost:number,at:string,rate:number){
    this.tx(()=>{this.finish(id,state,cost,at);this.mark(rate)})
  }
  private mark(rate:number){
    if(!Number.isSafeInteger(rate)||rate<0) throw Error("Invalid idle rate")
    this.db.prepare("UPDATE budget SET dirty=?,boot=?,saved=?,idleRate=?").run(rate?1:0,boot(),mono(),rate)
  }
  private gap(id:string,amount:number){
    if(!Number.isSafeInteger(amount)||amount<0) throw Error("Invalid idle cost")
    this.db.prepare("INSERT INTO gaps VALUES(?,?,0)").run(id,amount)
    this.receipt({id,name:"being awake",charge:amount,source:"estimated"})
  }
  idle(id:string,cost:number,rate:number){
    this.tx(()=>{this.gap(id,units(cost));this.mark(rate)})
  }
  recover(id:string,rate:number){
    return this.tx(()=>{
      const before=this.balance()
      const b=this.db.prepare("SELECT * FROM budget").get()!
      if(b.dirty){
        const ms=b.boot===boot()?mono()-Number(b.saved):60000
        this.gap(id,Math.ceil((ms<0?60000:ms)*Number(b.idleRate)/1000))
      }
      const active=this.db.prepare("SELECT id FROM orders WHERE state='running'").get()
      if(active) this.finish(String(active.id),"lost",0,new Date().toISOString())
      this.mark(rate)
      return {before,after:this.balance(),lost:active?.id??null}
    })
  }
  settle(items:{id:string,start:string,end:string,dollars:number}[],gapIds:string[],awake:number,measured:number){
    const seen=new Set(items.map(i=>i.id))
    if(seen.size!==items.length||new Set(gapIds).size!==gapIds.length||!gapIds.length||
       !Number.isFinite(measured)||measured<0||
       Math.abs(items.reduce((a,i)=>a+i.dollars,awake)-measured)>0.0001) throw Error("Unbalanced settlement")
    return this.tx(()=>{
      for(const i of items){
        const o=this.order(i.id)
        if(!o||o.opened!==i.start||o.closed!==i.end||o.state==="lost"||o.actual!==null) throw Error("Unmatched order")
        const price=Number(o.price),cost=units(i.dollars)
        this.db.prepare("UPDATE orders SET spent=?,actual=? WHERE id=?").run(cost,cost,i.id)
        this.receipt({id:i.id,state:o.state,price,charge:Math.min(price,cost),source})
        if(cost>price||Number(o.spent)>price) this.receipt({id:i.id,name:"my miscount",charge:Math.max(0,cost-price),source})
      }
      for(const [n,id] of gapIds.entries()){
        const charge=n?0:units(awake)
        if(this.db.prepare("UPDATE gaps SET amount=?,settled=1 WHERE id=? AND settled=0").run(charge,id).changes!==1)
          throw Error("Unknown awake interval")
        this.receipt({id,name:"being awake",charge,source})
      }
      return this.balance()
    })
  }
}
