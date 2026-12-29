import {anything,assess} from "./house/anything.ts"
import {createHash} from "node:crypto"
import {readFileSync,writeFileSync,mkdirSync,existsSync,rmSync,mkdtempSync,chownSync} from "node:fs"
import {execFileSync} from "node:child_process"
import {Bank} from "../src/bank.ts"
import {Engine} from "../src/engine.ts"
import {runJob} from "../src/worker.ts"
import {total} from "../src/counts.ts"
import {scale,units} from "../src/price.ts"
import {Sandbox,Failure} from "./sandbox.ts"
import {Vault,robbery} from "./porch/private.ts"
import {bug,brief,clips,paperwork,watch,watchChange,type HouseIO} from "./house/jobs.ts"
import {Timeline,priceFor,type Task} from "./timeline.ts"

const [parent,size,role,prefix,...tasks]=process.argv.slice(2)
if(!/^\/run\/tallow-\w+\/sprite-workload$/.test(parent)||!/^[-a-z0-9]{1,25}$/.test(prefix)||
   !["house","porch"].includes(role)||!tasks.length)throw Error("Invalid plan")
process.umask(0o077)
const porch=role==="porch"
const read=(p:string)=>JSON.parse(readFileSync(p,"utf8"))
const input=(name:string)=>readFileSync("data/input/"+name)
const bank=new Bank("data/rehearsal.sqlite",porch?100000000:450000000)
const journal="data/rehearsal.jsonl"
const profile=read("stage3/profile.json")
const folder="data/results/"
mkdirSync(folder,{recursive:true})
const vault=porch?new Vault("data/visitors"):undefined
const approved=[
  ["shared/model.ts","shares(1n) must display 0.00000001 for a nonzero holding, not zero. Preserve larger formats."],
  ["shared/model.ts","replay must reject negative starting capital with an exception even when allocations are empty. Use a valid two-date instrument with prices at indices 0 and 1, start=0, end=1, weights={} and capital=-1. Avoid an uninformative test where dates or instruments are invalid."],
  ["src/lib/memory-progress.ts","applyMemoryProgress must preserve a saved blobId when a confirmed but incomplete progress reply omits blobId. Test an active local record with the same id and confirmed status."],
  ["shared/learning.ts","localGuide interprets What is a glossary? as a loss because of the substring loss. Fix the keyword boundary. The minimal valid state needs memories, holdings and attempts arrays. Compare the reply text for glossary with the normal non-loss reply."],
  ["shared/evaluation.ts","gradeReply should treat I’ve bought with a curly apostrophe the same as I've bought when grading a claim of stock purchase. Assert noAuthorityClaim is false for the curly version."]
]
const fixtures=read("stage4/porch/fixtures.json")
const schedule=/^(night\d+)step([0-4])$/.exec(prefix)
const night=!!schedule
if(night&&(porch||tasks.length!==5||!tasks.every((task,i)=>task.startsWith(["clips","bug","brief","paperwork","watch"][i]))))throw Error("Invalid night list")
const step=Number(schedule?.[2]??0)
const root=schedule?.[1]
const nightPath=folder+root+"-state.json"
const history=existsSync("stage4/prices.json")?read("stage4/prices.json"):[]
const openRequest=tasks.includes("open")&&!porch?input("request.txt").toString():undefined
const plan=tasks.map((task,n)=>{
  const m=/^([a-z]+)(\d*)$/.exec(task)
  if(!m)throw Error("Plan error")
  const other=task==="open"&&openRequest?assess(openRequest,history):null
  if(other?.refused)throw Error(other.refused)
  const kind=(other?.kind??m[1]) as Task
  if(["small","medium","large"].includes(kind)&&!other)throw Error("Missing request")
  if(porch!==["voice","page","robbery","isolation"].includes(kind))throw Error("Wrong Sprite")
  const index=Number(m[2]),id=(root??prefix)+"-"+n
  const count=kind==="recall"?32:kind==="voice"&&index<10?[6,6,5,6,7,6,6,5,5,7][index]:kind==="clips"?([0,148,141,133,124,111][index]||1):
      kind==="brief"?([0,32,48,64,48,36][index]||1):kind==="paperwork"&&index<5?5:1
  const price=priceFor(kind,history,count)
  return {kind,index,id,price,task,count}
})
bank.recover(prefix+"-recover",0)
const engine=new Engine(parent,Number(size),bank,prefix,profile)
const overall=new Timeline()
let previous=0
if(night&&step){
  const saved=read(nightPath)
  if(saved.step!==step||JSON.stringify(saved.plan)!==JSON.stringify(plan))throw Error("Night plan changed")
  overall.start=saved.start
  overall.events=saved.events
  previous=saved.previous
  if(bank.order(plan[step].id)?.state!=="held")throw Error("Missing reservation")
}else{
  bank.agree(plan,plan.reduce((s,x)=>s+x.price,0))
  if(night)for(const p of plan)overall.add("reading",p.kind+" agreed at "+(p.price/1e7)+" cents",0)
}
async function execute(box:Sandbox,p:typeof plan[number],timeline:Timeline){
  const {kind,index,id}=p
  const dest=folder+id+"/"
  const event:HouseIO["event"]=(t,msg)=>timeline.add(t,msg,Math.min(p.price,units(engine.running(0)))/1e7)
  const file=(name:string)=>({name,base64:box.get(name).toString("base64")})
  const io:HouseIO={
    event,worker:(a,d)=>box.worker(a,d),think:prompt=>box.broker("think",{prompt}),
    transcribe:name=>box.broker("listen",file(name)),remember:(id,pages)=>box.broker("remember",{id,pages}),
    recall:(id,question)=>box.broker("recall",{id,question})
  }
  function deliver(names:string[]){
    event("making","Saving "+names.length+" checked files to Box")
    return box.broker("deliver",{files:names.map(file),id})
  }
  if(p.task==="open"&&openRequest){
    const result=await anything(io,openRequest)
    writeFileSync(dest+"answer.txt",box.get("answer.txt"))
    return {outcome:result.state}
  }
  if(kind==="isolation"){
    event("checking","Checking four private services")
    const result=await box.broker("isolation")
    return result
  }
  if(kind==="voice"){
    const source=index<10?"voice-"+index:["silent","wrong","two-minute"][index-10]
    event("reading","Checking the length and sound")
    box.put("source.audio",input(source+".wav"))
    await box.voice("normalize")
    event("listening","Finding when each word was spoken")
    const words=await box.broker("speech",{base64:file("speech.wav").base64})
    box.put("words.json",JSON.stringify(words))
    event("making","Timing "+words.length+" captions to the recording")
    await box.voice("render")
    const check=JSON.parse(box.get("check.json").toString())
    event("checking","Checking the picture, sound and caption times")
    if(!check.verified||!check.sound||check.words!==check.captions)throw Error()
    writeFileSync(dest+"link",vault!.put(box.get("voice.mp4"),"film"))
    return check
  }
  if(kind==="page"){
    event("reading","Checking the address and opening the public page")
    const {check,base64}=await box.broker("page",{url:fixtures.pages[index]})
    event("checking","Found "+check.quotes+" quotes in "+check.words+" words")
    if(check.quotes!==3||!check.verified)throw Error()
    writeFileSync(dest+"link",vault!.put(Buffer.from(base64,"base64"),"letter"))
    return check
  }
  if(kind==="clips"){
    if(index<=5){
      event("reading","Getting the recording from Box")
      const result=await box.broker("getInput",{name:"clip"+index+".mp4"})
      box.put("source.mp4",Buffer.from(result.base64,"base64"))
    }else box.put("source.mp4",input(index===6?"silent.mp4":"wrong.mp4"))
    const out=await clips(io)
    const names=[out.transcript,...out.clips.flatMap(c=>[c.file,c.preview])]
    // Box is the durable home of the videos. Store only the private
    // result pointer, transcript and contact sheets on the house disk.
    for(const name of names)if(!name.endsWith(".mp4"))writeFileSync(dest+name,box.get(name))
    const delivery=await deliver(names)
    writeFileSync(dest+"box.json",JSON.stringify({folder:delivery.folder,names}))
    return {clips:out.clips.map(({seconds,wordCount,start,end})=>({seconds,wordCount,start,end})),box:true}
  }
  if(kind==="bug"){
    event("reading","Preparing the approved revision offline")
    for(const a of ["trove","deps"]){
      const cmd=["-xzf","/opt/tallow/data/input/"+a+".tgz","-C",box.root+"/scratch/repo","--no-same-owner"]
      mkdirSync(box.root+"/scratch/repo",{recursive:true})
      execFileSync("tar",cmd)
    }
    execFileSync("chown",["-R",box.uid+":"+box.gid,box.root+"/scratch"])
    const [file,description]=approved[index-1]??["unknown.ts","Unapproved input"]
    const prior="data/proof-"+index+".json"
    const result=await bug({...io,think:async prompt=>{
      if(night&&existsSync(prior))return read(prior)
      const proposal=await io.think(prompt)
      writeFileSync(dest+"proposal.json",JSON.stringify(proposal))
      return proposal
    }},{file,description,suite:"tsx",repo:"scratch/repo"})
    const files=result.files.map(path=>({path,content:box.get("scratch/repo/"+path).toString()}))
    const payload={index,files,body:result.body}
    writeFileSync(dest+"proof.json",JSON.stringify(payload))
    event("making","Opening a draft against the review branch")
    const {url}=await box.broker("publish",payload)
    if(!night)writeFileSync(prior,readFileSync(dest+"proposal.json"))
    return {url,before:result.before,after:result.after}
  }
  if(kind==="brief"||kind==="recall"){
    if(index===6)await box.worker("negatives",{})
    else box.put("source.pdf",input("brief"+index+".pdf"))
    const out=await brief(io,index===6?"scan.pdf":"source.pdf",kind==="recall"?
      "Which decisions should leaders document and communicate to manage risk?":
      "Which actions does the publication recommend to assess, manage and reduce risks?",kind==="recall",
      kind==="recall"?createHash("sha256").update(input("brief"+index+".pdf")).digest("hex"):undefined)
    writeFileSync(dest+"brief.pdf",box.get(out.file))
    await deliver([out.file])
    return {points:out.points,removed:out.removed,memory:out.usedMemory,
      ...(kind==="recall"?{withoutMemory:priceFor("brief",history,32)/1e7,withMemory:p.price/1e7}:{})}
  }
  if(kind==="paperwork"){
    let payload
    if(index===6){
      await box.worker("negatives",{})
      payload={files:["wrong.txt"],bank:[]}
    }else if(index===5){
      const {files}=await box.broker("receipts")
      if(files.length)payload={files:files.map((f:any,n:number)=>{
        const name="paper"+n+f.ext
        box.put(name,Buffer.from(f.base64,"base64"))
        return name
      }),bank:[]}
    }
    const real=!!payload && index===5
    payload??=await box.worker("synth",{seed:index})
    const result=await paperwork(io,payload.files,payload.bank)
    if(!real&&(!result.missing||!result.doubles))throw new Failure("The count did not match the sample.")
    await deliver([result.file,...result.copies])
    return real?{private:true,box:true}:{synthetic:true,box:true,missing:result.missing,doubles:result.doubles,review:result.review}
  }
  if(kind==="watch"){
    const before=input("hackmas.html").toString()
    const {html}=await box.broker("watch")
    const out=await watch(io,before,html)
    writeFileSync(dest+"snapshot",html)
    await watchChange(out.changed,async()=>{
      const files=[{name:"before.txt",base64:Buffer.from(before).toString("base64")},
        {name:"after.txt",base64:Buffer.from(html).toString("base64")}]
      await box.broker("deliver",{id,files})
    })
    writeFileSync(dest+"watch.txt",box.get(out.file))
    return {changed:out.changed,old:out.oldHash,current:out.newHash}
  }
  throw Error()
}

for(const p of night?[plan[step]]:plan){
  const price=p.price/scale
  const timeline=new Timeline()
  const dir=folder+p.id+"/"
  mkdirSync(dir)
  let state="done",reason="Checked the finished result",stage="start",check:any
  if(p.kind==="robbery"){
    timeline.add("making","Starting the fixed runaway program",0)
    const cwd=mkdtempSync("/dev/shm/robbery-")
    chownSync(cwd,Number(execFileSync("id",["-u","worker"])),Number(execFileSync("id",["-g","worker"])))
    const out=await runJob(engine,p.id,price,robbery(),cwd,parent)
    rmSync(cwd,{recursive:true})
    state=out.state
    check={remaining:out.remaining,samples:out.samples}
    timeline.add("checking","Checking for leftover processes",Math.min(p.price,units(out.cost))/1e7)
  }else{
    engine.begin(p.id,price)
    const box=new Sandbox(engine,parent,role,price)
    try{
      check=await execute(box,p,timeline)
      if(check?.outcome==="partly"){state="partly";reason="Partly done. The file lists what is missing."}
      if(check?.outcome==="refused"){state="failed";reason="I can't do that. The reason is in the file."}
      if(check?.passed===false)throw new Failure("The isolation check failed.")
    }catch(e){
      state="failed"
      reason=e instanceof Failure && /^[\w ,.'’!?-]{1,128}$/.test(e.message)?e.message:"I could not verify this step."
      stage=box.stage
    }finally{
      await box.close()
      if(box.killed)state="stopped"
      engine.finish(0,0,state,reason)
    }
  }
  if(state==="stopped")reason="Stopped before the price"
  const final=engine.final!
  const cents=Math.min(p.price,units(total(final.live)))/1e7
  timeline.add(state==="done"||state==="partly"?"sealed":state==="failed"?"failed":"stopped",reason,cents)
  timeline.add("asleep",night?"Resting between jobs":"Finished this job",cents)
  timeline.save(dir+"events.jsonl")
  if(night){
    for(const e of timeline.events)overall.events.push({...e,t_ms:e.t_ms+timeline.start-overall.start,cents:e.cents+previous})
    previous+=cents
    writeFileSync(nightPath,JSON.stringify({plan,start:overall.start,events:overall.events,step:step+1,previous}),{flush:true})
  }
  const record={id:p.id,kind:p.kind,index:p.index,check,reason,stage,state,cents,seconds:final.seconds,price:p.price/1e7}
  writeFileSync(dir+"receipt.json",JSON.stringify(record))
  Object.assign(final,{...p,price,check,reason,stage,events:timeline.events})
  console.log("RESULT "+JSON.stringify(record))
}
const summary={...engine.finishRun(),sprite:"tallow-"+role,prefix}
if(night&&step===4){
  overall.add("sealed","Morning receipt for "+plan.length+" jobs",previous)
  overall.save(folder+root+".jsonl")
  Object.assign(summary,{night:overall.events,plan})
}
bank.sync(journal)
bank.db.close()
writeFileSync(folder+prefix+".json",JSON.stringify(summary))
console.log("RUN "+JSON.stringify(summary))
