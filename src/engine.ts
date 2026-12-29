import { Meter,diskMB } from "./meter.ts"
import { Bank } from "./bank.ts"
import { delta,forecast,total,type Profile } from "./counts.ts"
import { combine,type Run } from "./reconcile.ts"
import { scale } from "./price.ts"

const stamp=()=>new Date().toISOString()
type Job=Run["jobs"][number]

// Never persist sampled counters during a job. The only disk owner is Bank.
// The supervisor holds an exclusive lock throughout this object's lifetime.
export class Engine extends Meter {
  bank:Bank
  prefix:string
  rates:Profile
  jobs:Job[]=[]
  gaps:string[]=[]
  since:string
  written:number
  lastMB:number
  cursor:{usage:Meter['total'],seconds:number}
  started=""
  current=""
  final?:Job
  idleRate:number
  constructor(parent:string,size:number,bank:Bank,prefix:string,profile:Profile){
    super(":memory:",parent,"/opt/tallow",size,profile)
    this.since=stamp()
    this.bank=bank
    this.prefix=prefix
    this.rates=profile
    this.idleRate=Math.ceil(total(forecast({cpuSeconds:0.01,memoryByteSeconds:500000000,
      hotByteSeconds:size,requests:0},1,0,profile))*scale)
    this.flushes=0
    this.previous.requests=0
    this.total.requests=0
    this.cursor={usage:{...this.total},seconds:this.seconds}
    this.lastMB=this.written=diskMB()
    this.saved=this.previous.time
  }
  override tick(edge=false){
    // Called once by the base constructor before the bank is attached.
    if(!this.bank) return super.tick(edge)
    const saved=this.saved
    const n=this.flushes
    const value=super.tick(false)
    this.flushes=n
    if(!this.baseline && this.saved!==saved) this.checkpoint(false)
    return value
  }
  private gap(){
    const raw=delta(this.total,this.cursor.usage)
    const seconds=this.seconds-this.cursor.seconds
    const id=this.prefix+"-gap-"+this.gaps.length
    this.gaps.push(id)
    return {id,cost:total(forecast(raw,seconds,diskMB()-this.lastMB,this.rates))}
  }
  private checkpoint(clean:boolean){
    const gap=this.gap()
    this.bank.idle(gap.id,gap.cost,clean?0:this.idleRate)
    this.cursor={usage:{...this.total},seconds:this.seconds}
    this.lastMB=diskMB()
    this.flushes++
  }
  override begin(id:string,price:number){
    this.tick()
    const idle=this.gap()
    this.started=stamp()
    this.startMB=diskMB()
    this.bank.open(id,Math.round(price*scale),this.started,idle)
    this.current=id
    this.baseline={usage:{...this.total},seconds:this.seconds}
    // A start and an end transaction. The hold is already accounted for as awake time.
    this.flushes+=2
    this.saved=this.previous.time
    return this.jobs.length
  }
  private currentUsage(outputs:number){
    if(!this.baseline) throw Error("Missing start")
    const raw=delta(this.total,this.baseline.usage)
    raw.requests+=outputs
    const seconds=this.seconds-this.baseline.seconds
    const mb=diskMB()-this.startMB
    return {raw,seconds,mb,live:forecast(raw,seconds,mb,this.rates)}
  }
  override running(outputs:number){
    this.tick()
    const measured=this.currentUsage(outputs)
    // A disk flush can arrive in one sample. Cover one observed 680 KiB
    // burst in the stop decision. Never charge this reserve as actual use.
    this.storageProjection=total(forecast(measured.raw,measured.seconds,
      Math.max(measured.mb,680*1024/1e6),this.rates))
    return total(measured.live)
  }
  override finish(_:number|bigint,_cost:number,state:string,_reason:string){
    if(state!=="done"&&state!=="partly"&&state!=="failed"&&state!=="stopped") throw Error("Invalid terminal state")
    this.tick()
    const to=stamp()
    const measured=this.currentUsage(0)
    const price=Number(this.bank.order(this.current)?.price)/scale
    this.bank.close(this.current,state,total(measured.live),to,this.idleRate)
    this.final={job:this.current,from:this.started,to,state,remaining:false,price,...measured}
    this.jobs.push(this.final)
    this.cursor={usage:{...this.total},seconds:this.seconds}
    this.lastMB=this.startMB+measured.mb
    this.baseline=undefined
    this.saved=this.previous.time
  }
  finishRun(){
    if(this.baseline) throw Error("Unclosed job")
    clearInterval(this.timer)
    this.flushes++
    this.tick()
    const end=stamp()
    const summary:Run={start:this.since,end,raw:this.intervalUsage(),seconds:this.seconds,
      mb:diskMB()-this.written,jobs:this.jobs,profile:this.rates,
      live:{cpu:0,memory:0,disk:0,storage:0}}
    summary.live=combine(summary)
    this.checkpoint(true)
    this.db.close()
    return {...summary,gaps:this.gaps}
  }
}
