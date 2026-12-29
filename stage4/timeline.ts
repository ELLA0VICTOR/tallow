import {writeFileSync} from "node:fs"
import {quote} from "../src/price.ts"
const guesses={clips:80,brief:60,recall:45,paperwork:100,bug:200,watch:5,voice:35,page:15,robbery:2,isolation:10}
export type Task=keyof typeof guesses
export function priceFor(task:Task,history:{kind:Task,units:number,state:string,count?:number,live?:number}[],count=1){
  if(!Object.hasOwn(guesses,task))throw Error("Unknown job")
  const samples=history.filter(v=>v.kind===task&&v.state==="done")
  if(samples.length<5)return guesses[task]*1e5
  // Cover the observed difference between the conservative stop estimate
  // and the final bill as part of the fixed reserve. Never charge the hold.
  const fixed=Math.max(1e5,...samples.map(v=>(v.live??0)-v.units))
  return quote("sample",count,samples.map(v=>v.units/(v.count??1)),fixed).price
}
export type Event={t_ms:number,type:"woke"|"reading"|"listening"|"thinking"|"making"|"checking"|"sealed"|"stopped"|"failed"|"asleep",say:string,cents:number}
export class Timeline {
  start=Date.now()
  events:Event[]=[]
  constructor(){this.add("woke","Ready to start",0)}
  add(type:Event["type"],say:string,cents:number){
    if(!Number.isFinite(cents)||cents<0||/[@/\\\r\n]|\w{28}/.test(say))throw Error("Unsafe event")
    if(say.length>60)say=say.slice(0,56).replace(/ +\S*$/,"")+"…"
    this.events.push({t_ms:Math.max(this.events.at(-1)?.t_ms??0,Date.now()-this.start),type,say,cents})
  }
  save(path:string){
    writeFileSync(path,this.events.map(e=>JSON.stringify(e)+"\n").join(""),{flag:"wx",flush:true})
  }
}
