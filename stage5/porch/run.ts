import {execFileSync} from "node:child_process"
import {chownSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from "node:fs"
import {createHash} from "node:crypto"
import {reviewed} from "./reviewed.ts"
import {Bank} from "../../src/bank.ts"
import {total} from "../../src/counts.ts"
import {Engine} from "../../src/engine.ts"
import {scale,units,validate} from "../../src/price.ts"
import {runJob} from "../../src/worker.ts"
import {Sandbox,Failure,base} from "../../stage4/sandbox.ts"
import {Timeline,type Event} from "../../stage4/timeline.ts"
import {Vault,Refusal} from "../../stage4/porch/private.ts"
import {publicURL} from "../../stage4/porch/fetch.ts"
import {letter} from "./letter.ts"

export type PorchInput={id:string,kind:"voice"|"page"|"robbery",price_cents:number,audio?:Buffer,seconds?:number,date?:string,url?:string}
type Runtime={parent:string,size:number}
const cents=(usd:number)=>units(usd)/1e7
const read=(name:string)=>JSON.parse(readFileSync(name,"utf8"))
const clock=()=>performance.now()

// Instrument only the calls made by the unmodified Stage 3 stopper. No
// extra meter ticks, altered prices or artificial timeline stretching.
class Observed extends Engine{
  peak=0
  reserve=0
  lastAt=0
  rate=0
  onSample?: (amount:number,seconds:number)=>void
  override running(outputs:number){
    const value=super.running(outputs)
    const now=this.previous.time
    if(this.lastAt&&now>this.lastAt)this.rate=Math.max(.8*this.rate,(value-this.peak)/(now-this.lastAt))
    this.reserve=Math.max(this.reserve,this.rate*.4,this.storageProjection-value)
    this.lastAt=now
    this.peak=Math.max(this.peak,value)
    this.onSample?.(value,this.seconds-(this.baseline?.seconds??0))
    return value
  }
}

function validateInput(input:PorchInput){
  const price=Math.round(input.price_cents*1e7)
  if(!Number.isFinite(input.price_cents)||price/1e7!==input.price_cents||
     !/^[A-Za-z0-9_-]{1,80}$/.test(input.id)||typeof input.id!=="string"||
     !["page","voice","robbery"].includes(input.kind)||price>5e6)throw Error("Invalid offer")
  if(input.kind==="robbery"&&(price<300000||price>500000))throw Error("Invalid runaway price")
  if(input.kind==="page"){
    if(typeof input.url!=="string")throw Error("Missing address")
    publicURL(input.url)
  }
  if(input.kind==="voice"&&(!Buffer.isBuffer(input.audio)||!input.audio.length||input.audio.length>4_000_000||
    typeof input.seconds!=="number"||!Number.isFinite(input.seconds)||input.seconds<=0||input.seconds>40||
    (input.date!==undefined&&(typeof input.date!=="string"||!/^\d{4}-\d\d-\d\d$/.test(input.date)))))throw Error("Invalid recording")
  return validate(price)
}

// Only while the exclusive supervisor lock is held. The media worker and
// film renderer use this same temp directory, including for libass inputs.
export function sweep(){
  const uid=Number(execFileSync("id",["-u","worker"]))
  for(const name of readdirSync("/dev/shm")){
    if(!/^(job|robbery)-[A-Za-z0-9]{6}$/.test(name))continue
    const path="/dev/shm/"+name,st=lstatSync(path)
    if(st.isDirectory()&&st.uid===uid)rmSync(path,{recursive:true,force:true})
  }
  // Tidy old Stage 4 results if present. No Stage 5 media goes to this vault.
  new Vault("data/visitors")
}

export async function runPorch(input:PorchInput,tick:(e:Event)=>void,env:Runtime={
  parent:process.env.TALLOW_PARENT??"",size:Number(process.env.TALLOW_SIZE)
}){
  if(!/^\/run\/tallow-\w+\/sprite-workload$/.test(env.parent)||!Number.isSafeInteger(env.size)||
     env.size<1||process.getuid?.()!==0||process.cwd()!=="/opt/tallow"||
     !readFileSync(env.parent+"/tallow-supervisor/cgroup.procs","utf8").split("\n").includes(String(process.pid)))
    throw Error("No isolated supervisor")
  process.umask(0o077)
  sweep()
  const {id,kind}=input,price=validateInput(input),usd=price/scale
  const life=new Date().toISOString().slice(0,7)
  if(life!=="2026-12"&&life!=="2027-01")throw Error("Outside the active month")
  const dir="data/porch5-"+life+"/"
  mkdirSync(dir,{recursive:true,mode:0o700})
  const bank=new Bank(dir+"bank.sqlite",life==="2026-12"?200000000:530000000)
  let meter:Observed|undefined
  try{
    bank.recover(id+"-recover",0)
    bank.agree([{id,kind,price}],price)
    const engine=meter=new Observed(env.parent,env.size,bank,id,read("stage3/profile.json"))
    let state:"done"|"failed"|"stopped"="done"
    let check="",file:Buffer|undefined,poster:Buffer|undefined,lastSecond=0,amount=0
    const metrics:Record<string,number|boolean>={}
    const timeline=new Timeline()
    const emit=(type:Event["type"],say:string)=>{
      timeline.add(type,say,amount)
      tick(timeline.events.at(-1)!)
    }
    tick(timeline.events[0])
    engine.onSample=(value,elapsed)=>{
      amount=Math.min(price/1e7,cents(value))
      if(elapsed>=lastSecond+1){
        lastSecond=Math.floor(elapsed)
        if(kind==="robbery")emit("making","Still running after "+lastSecond+(lastSecond===1?" second":" seconds"))
        else if(lastSecond%4===0)emit(timeline.events.at(-1)!.type,"Working for "+lastSecond+" seconds")
      }
    }
    if(kind==="robbery"){
      emit("making","Starting a program that keeps growing")
      const cwd=mkdtempSync("/dev/shm/robbery-")
      try{
        chownSync(cwd,Number(execFileSync("id",["-u","worker"])),Number(execFileSync("id",["-g","worker"])))
        const out=await runJob(engine,id,usd,["/usr/bin/python3","-I","-B",base+"stage5/porch/grow.py"],cwd,env.parent)
        state=out.state==="stopped"&&!out.remaining?"stopped":"failed"
        emit("checking","Checking for leftover processes")
        check=state==="stopped"?"Stopped at the price. Nothing left running.":"I couldn't verify a clean stop."
        Object.assign(metrics,{samples:out.samples,remaining:out.remaining})
      }finally{rmSync(cwd,{recursive:true,force:true})}
    }else{
      engine.begin(id,usd)
      const box=new Sandbox(engine,env.parent,"porch",usd)
      const worker=(action:string,data:unknown)=>box.call([base+"bin/node","--experimental-strip-types",
        base+"stage5/porch/worker.ts",action],data)
      try{
        if(kind==="voice"){
          emit("reading","Checking the length and sound")
          const started=clock()
          const sample=createHash("sha256").update(input.audio!).digest("hex")
          box.put("source.audio",input.audio!)
          input.audio!.fill(0)
          await worker("normalize",{seconds:input.seconds})
          const ready=clock()
          emit("listening","Finding when each word was spoken")
          const transcript=await box.broker("speech",{base64:box.get("speech.wav").toString("base64")})
          const words=reviewed(sample)??transcript
          const heard=clock()
          emit("making","Timing "+words.length+" captions to the recording")
          const result=await worker("render",{words,date:input.date??new Date().toISOString().slice(0,10)})
          emit("checking","Checking the picture, sound and caption times")
          if(!result.check?.sound||!words.length||result.check.captions!==words.length||
             result.check.width!==720||result.check.height!==1280)throw Error()
          file=box.get("film.mp4")
          poster=box.get("poster.jpg")
          check=words.length+(words.length===1?" timed word":" timed words")+" with sound and picture."
          Object.assign(metrics,result.check,{normalizeMs:Math.round(ready-started),speechMs:Math.round(heard-ready),
            renderAndCheckMs:Math.round(clock()-heard),bytes:file.length})
        }else{
          emit("reading","Checking the address and opening the public page")
          const out=await box.broker("page",{url:input.url})
          file=letter(input.url!,Buffer.from(out.base64,"base64"),out.check)
          emit("checking","Found "+out.check.quotes+" quotes in "+out.check.words+" words")
          check="All three quotes were found on the page."
          const {quotes,words,fetchMs,aiMs}=out.check
          Object.assign(metrics,{quotes,words,fetchMs,aiMs,bytes:file.length})
        }
      }catch(error){
        check=(error instanceof Failure||error instanceof Refusal)&&/^[\w ,.'’!?-]{1,128}$/.test(error.message)?
          error.message:"I couldn't verify this step."
        state="failed"
      }finally{
        await box.close()
        if(box.killed){state="stopped";check="Stopped before the price."}
        if(state!=="done"){file=undefined;poster=undefined}
        engine.finish(0,0,state,check)
      }
    }
    const {from,to,live,seconds}=engine.final!
    const actual=total(live)
    amount=Math.min(price/1e7,cents(actual))
    Object.assign(metrics,{elapsedSeconds:seconds,live_cents:cents(actual),highest_live_cents:cents(Math.max(engine.peak,actual)),
      reserve_cents:cents(engine.reserve),over:actual>usd})
    emit(state==="done"?"sealed":state,check)
    emit("asleep","Finished this job")
    const summary=engine.finishRun()
    bank.sync(dir+"ledger.jsonl")
    const result={state,events:timeline.events,cents:amount,check,from,to,metrics}
    // A durable anonymous receipt only. No filename, address or recording.
    writeFileSync(dir+id+".json",JSON.stringify({...result,summary}),{flag:"wx",flush:true})
    return {...result,file,poster}
  }finally{
    input.audio?.fill(0)
    if(meter)clearInterval(meter.timer)
    bank.db.close()
  }
}
