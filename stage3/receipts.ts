import { createHash } from "node:crypto"
import { appendFileSync, existsSync, readFileSync } from "node:fs"
import { total,cap, type Parts } from "../src/counts.ts"
import { awakeEstimate,type Run,type reconcile } from "../src/reconcile.ts"

type RecordLine = {
  id:string, name:string, source:"estimated"|"from Fly.io's count",
  start:string,end:string,parts:Parts,previous:string|null
}
const digest=(text:string)=>createHash("sha256").update(text).digest("hex")
export function statement(path:string) {
  const entries=new Map<string,RecordLine>()
  let previous:string|null=null
  let lines=0
  if(existsSync(path)) {
    const raw=readFileSync(path,"utf8")
    if(!raw.endsWith("\n")) throw Error("Truncated receipt")
    for(const text of raw.slice(0,-1).split("\n")) {
      const row:RecordLine=JSON.parse(text)
      if(row.previous!==previous) throw Error("Broken receipt chain")
      entries.set(row.id,row)
      previous=digest(text)
      lines++
    }
  }
  function add(line:Omit<RecordLine,"previous">) {
    const old=entries.get(line.id)
    if(old?.source===line.source) {
      if(JSON.stringify({...line,previous:old.previous})!==JSON.stringify(old)) throw Error("Changed receipt")
      return
    }
    if(old && (old.start!==line.start || old.end!==line.end || old.name!==line.name ||
       old.source!=="estimated")) throw Error("Cannot rewrite settled receipt")
    const record={...line,previous}
    const text=JSON.stringify(record)
    appendFileSync(path,text+"\n",{flush:true})
    entries.set(line.id,record)
    previous=digest(text)
    lines++
  }
  function summary(){
    const active=[...entries.values()]
    return {lines,head:previous,charged:active.reduce((sum,x)=>sum+total(x.parts),0),
      pending:active.filter(x=>x.source==="estimated").length}
  }
  return {add,summary}
}

export function recordRun(path:string,run:Run,result?:ReturnType<typeof reconcile>) {
  const book=statement(path)
  for(const [i,j] of run.jobs.entries()) {
    const final=result?.lines.find(x=>x.index===i)
    if(result && (!final||final.start!==j.from||final.end!==j.to)) throw Error("Wrong job window")
    const {charge,over}=cap(final?.settled??j.live,j.price)
    const source=final?"from Fly.io's count":"estimated"
    book.add({id:run.start+"-"+i,name:j.job,start:j.from,end:j.to,
      source,parts:charge})
    if(total(over)>0 || total(j.live)>j.price) book.add({id:run.start+"-"+i+"-over",
      name:"my miscount",start:j.from,end:j.to,source,parts:over})
  }
  let parts=awakeEstimate(run)
  if(result) {
    parts={cpu:0,memory:0,disk:0,storage:0}
    for(const line of result.lines.filter(l=>l.index<0)) {
      for(const k of Object.keys(parts) as (keyof Parts)[]) parts[k]+=line.settled[k]
    }
  }
  book.add({id:run.start+"-awake",name:"being awake",start:run.start,end:run.end,
    source:result?"from Fly.io's count":"estimated",parts})
  return book.summary()
}
