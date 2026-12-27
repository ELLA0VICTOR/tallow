import { Worker, isMainThread, workerData, parentPort } from "node:worker_threads"
import { Bank } from "../src/bank.ts"
import { quote } from "../src/price.ts"
import { now } from "../src/meter.ts"

const limit=6_000_000
if(!isMainThread) {
  const {path,buffer}=workerData
  const bank=new Bank(path,limit)
  const gate=new Int32Array(buffer)
  parentPort!.postMessage({ready:true})
  Atomics.wait(gate,0,0)
  parentPort!.on("message",id=>{
    if(id===null){bank.db.close();parentPort!.close();return}
    try {
      const state=bank.agree([{id,kind:"sample",price:300000}],300000)
      parentPort!.postMessage({id,accepted:1,refused:0,max:state.held+state.spent})
    } catch(e){
      if((e as Error).message!=="Insufficient life") throw e
      parentPort!.postMessage({id,accepted:0,refused:1,max:0})
    }
  })
}
export async function race(path:string){
  const bank=new Bank(path,limit)
  const invalid=[-1,0,1e16,Infinity,NaN,"200000",null,{},0.01]
  let denied=0
  for(const price of invalid){
    try{bank.agree([{id:"bad",kind:"sample",price:price as number}],price as number)}
    catch{denied++}
  }
  const clock=Date.now
  const readings=[]
  try {
    for(const shift of [0,-86400000,86400000]){
      Date.now=()=>clock()+shift
      readings.push({shift,wall:Date.now(),mono:now(),price:quote("sample",1).price,limit:bank.balance().remaining})
    }
  }finally{Date.now=clock}
  const buffer=new SharedArrayBuffer(4)
  const gate=new Int32Array(buffer)
  type Result={accepted:number,refused:number,max:number}
  const pool=Array.from({length:12},()=>new Worker(new URL(import.meta.url),{workerData:{path,buffer}}))
  const pending=new Map<string,(r:Result)=>void>()
  const failure=new Promise<never>((_,reject)=>{
    for(const w of pool) w.on("error",reject)
  })
  const ready=Promise.all(pool.map(w=>new Promise<void>(resolve=>w.on("message",m=>{
    if(m.ready) resolve()
    else {pending.get(m.id)!(m);pending.delete(m.id)}
  }))))
  await Promise.race([ready,failure])
  const orders=Array.from({length:300},(_,i)=>new Promise<Result>(resolve=>{
    const id="order-"+i
    pending.set(id,resolve)
    pool[i%pool.length].postMessage(id)
  }))
  const submitted=pending.size
  Atomics.store(gate,0,1)
  Atomics.notify(gate,0)
  const data=await Promise.race([Promise.all(orders),failure])
  for(const w of pool) w.postMessage(null)
  const after=bank.balance()
  bank.db.close()
  return {submitted,writers:pool.length,limit,after,invalid:invalid.length,denied,readings,
    accepted:data.reduce((a,v)=>a+v.accepted,0),refused:data.reduce((a,v)=>a+v.refused,0),
    peak:Math.max(...data.map(r=>r.max))}
}
