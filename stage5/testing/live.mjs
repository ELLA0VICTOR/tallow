// node stage5/testing/live.mjs fixtures
// node stage5/testing/live.mjs https://your-deployment.vercel.app voice1
// With only the origin, the interactive prompt retains the same visitor cookie.
// One explicit request per job, no retries of either chargeable HTTP call.
import {readFileSync,writeFileSync} from "node:fs"
import {join,resolve} from "node:path"
import {spawnSync} from "node:child_process"
import {createInterface} from "node:readline/promises"
import {setTimeout as wait} from "node:timers/promises"
import {URL,fileURLToPath} from "node:url"
import {folder,pages,digest,fixtures,ffmpeg} from "./fixtures.mjs"
import {checkOffset} from "../porch/media.ts"
import {fetchPage} from "../../stage4/porch/fetch.ts"

class Rejected extends Error{}
const assert=(ok,what)=>{if(!ok)throw new Rejected(what)}
const now=()=>performance.now()
const elapsed=t=>Math.round(now()-t)
function resultFile(label,ext){return join(folder,label+"."+ext)}
const manifest=()=>JSON.parse(readFileSync(join(folder,"fixtures.json"),"utf8"))
const recording=spec=>{
  const data=readFileSync(join(folder,spec.name))
  assert(digest(data)===spec.sha256,"Fixture checksum mismatch")
  return data
}

function visitor(site){
  const url=new URL(site),origin=url.origin
  assert(!url.username&&!url.password&&!url.search&&!url.hash&&url.pathname==="/"&&
    (url.protocol==="https:"&&url.hostname.endsWith(".vercel.app")||url.protocol==="http:"&&["localhost","127.0.0.1"].includes(url.hostname)),
    "Expected a local or Vercel deployment origin")
  const cookies=new Map()
  let count=0
  async function request(path,body,file=false){
    assert(typeof path==="string"&&path.length>0,"No result link")
    const address=new URL(path,origin)
    assert(!address.username&&!address.password,"Invalid response address")
    const local=address.origin===origin
    assert(local||file&&address.protocol==="https:"&&address.hostname.endsWith(".blob.vercel-storage.com"),"Unexpected result domain")
    const headers=new Headers()
    if(local){
      if(cookies.size)headers.set("cookie",[...cookies].map(([k,v])=>k+"="+v).join("; "))
      if(body)headers.set("origin",origin)
      if(body&&!(body instanceof FormData)){headers.set("content-type","application/json");body=JSON.stringify(body)}
    }
    const r=await fetch(address,{headers,method:body?"POST":"GET",redirect:"manual",cache:"no-store",body,
      signal:AbortSignal.timeout(file?60000:body?120000:10000)})
    if(local)for(const value of r.headers.getSetCookie()){
      const part=value.split(";")[0],i=part.indexOf("=")
      if(i>0)cookies.set(part.slice(0,i),part.slice(i+1))
    }
    if(file&&local&&[301,302,303,307,308].includes(r.status)){
      const target=new URL(r.headers.get("location"),origin)
      assert(target.protocol==="https:"&&target.hostname.endsWith(".blob.vercel-storage.com"),"Unapproved redirect")
      await r.body?.cancel()
      return request(target.href,undefined,true)
    }
    if(!r.ok){await r.body?.cancel();throw new Rejected("HTTP "+r.status)}
    if(file){
      let size=0
      const chunks=[]
      for await(const part of r.body){
        size+=part.length
        assert(size<=32*1024**2,"Large result")
        chunks.push(part)
      }
      return Buffer.concat(chunks)
    }
    return r.json()
  }
  return async(label,record)=>{
    const choice=/^(voice|page|robbery)([1-9]|1\d|20)$/.exec(label)
    assert(choice&&(+choice[2]<=10||choice[1]==="robbery"),"Use voice1..10, page1..10 or robbery1..20")
    const kind=choice[1],index=+choice[2]-1
    const spec=kind==="voice"?manifest().records[index]:null
    const source=kind==="page"?pages[index]:undefined
    record.phase="state"
    const state=await request("/api/state")
    record.reportedAsleep=state.awake===null
    assert(state.porch_open&&!state.stale,"Porch closed or stale")
    let body={kind,url:source}
    if(spec){
      const stamp=new Date()
      body=new FormData()
      body.set("kind","voice")
      body.set("seconds",String(spec.seconds))
      body.set("audio",new Blob([recording(spec)],{type:spec.type}),spec.name)
      body.set("date",new Date(stamp.getTime()-stamp.getTimezoneOffset()*60000).toISOString().slice(0,10))
      record.inputSeconds=spec.seconds
    }
    record.phase="quote"
    const before=now(),offer=await request("/api/quote",body)
    record.quoteMs=elapsed(before)
    assert(!offer.refused&&typeof offer.quote_id==="string"&&offer.quote_id.length>0,"Quote refused")
    record.price=offer.price_cents
    assert(Number.isFinite(record.price)&&record.price>0&&record.price<=({page:.15,robbery:.05,voice:.5})[kind],"Unexpected price")
    assert(count<3,"Local session reached the daily visitor cap")
    count++
    record.phase="agree"
    record.at=new Date().toISOString()
    const start=now(),{job_id}=await request("/api/agree",{quote_id:offer.quote_id})
    record.agreeMs=elapsed(start)
    assert(typeof job_id==="string"&&job_id.length>0,"No job")
    record.phase="job"
    let status,failures=0,last=0
    record.polls=0
    while(elapsed(start)<150000){
      record.polls++
      try{status=await request("/api/job/"+encodeURIComponent(job_id));failures=0}
      catch(e){
        if(e instanceof Rejected)throw e
        if(++failures>5)throw new Rejected("Missed job updates")
        await wait(failures>=3?3000:600)
        continue
      }
      assert(Number.isFinite(status.cents_live)&&status.cents_live>=0&&status.cents_live<=record.price,"Job exceeded offer")
      if(["done","failed","lost","stopped","partly"].includes(status.state))break
      assert(status.cents_live>=last,"Live cost moved backwards")
      last=status.cents_live
      await wait(600)
    }
    record.readyMs=elapsed(start)
    record.state=status?.state
    record.withinMinute=record.readyMs<=60000
    const receipt=status?.result?.receipt,events=status?.events
    assert(status?.state===(kind==="robbery"?"stopped":"done"),"Unexpected terminal state")
    assert(receipt&&Number.isFinite(receipt.seconds)&&receipt.cost>0&&receipt.cost===status.cents_live&&
      receipt.price===record.price&&receipt.cost<=receipt.price&&typeof receipt.check==="string"&&receipt.check.length>0&&
      typeof receipt.cost_is==="string","Invalid receipt")
    record.seconds=receipt.seconds
    record.cost=receipt.cost
    record.flyCount=receipt.cost_is.includes("Fly")
    assert(Array.isArray(events)&&events[0]?.type==="woke"&&events.at(-1)?.type==="asleep"&&
      events.at(-1)?.cents===receipt.cost&&events.every((e,i)=>e.say.length<=60&&e.t_ms>=(events[i-1]?.t_ms??0)),"Timeline mismatch")
    record.events=events.map(({type,t_ms,cents})=>({type,t_ms,cents}))
    if(kind==="robbery"){
      assert(receipt.seconds>=4&&receipt.seconds<=6,"Runaway duration")
      assert(events.some(e=>e.type==="stopped")&&/nothing left running/i.test(receipt.check),"Missing clean stop")
    }else{
      record.phase="file"
      const file=await request(status.result.file_url,undefined,true)
      record.downloadedMs=elapsed(start)
      record.bytes=file.length
      if(spec){
        const poster=await request(status.result.preview_url,undefined,true)
        record.phase="film verification"
        assert(poster.length>32&&poster.readUInt16BE()===0xffd8,"Missing preview")
        Object.assign(record,verifyFilm(file,spec,label))
        poster.fill(0)
      }else{
        record.phase="quote verification"
        const doc=JSON.parse(file.toString())
        assert(doc.url===source&&doc.from===new URL(source).hostname&&doc.title&&doc.points.length===3&&doc.thrown_out===0,
          "Invalid page brief")
        const page=await fetchPage(source)
        assert(doc.points.every(p=>typeof p.say==="string"&&p.say.length>0&&typeof p.quote==="string"&&p.quote.length>=8&&
          page.includes(p.quote))&&new Set(doc.points.map(p=>p.quote)).size===3,"Source differs from quoted text")
        record.quotes=doc.points.length
      }
      file.fill(0)
    }
    record.phase="complete"
    record.pass=true
  }
}

export function verifyFilm(file,spec,label){
  const probe=spawnSync("ffprobe",["-v","error","-show_entries","stream=width,height,codec_name,avg_frame_rate",
    "-of","json","pipe:0"],{input:file,timeout:10000,windowsHide:true})
  assert(probe.status===0,"Unable to inspect film")
  const streams=JSON.parse(probe.stdout.toString()).streams
  const video=streams.find(s=>s.codec_name==="h264")
  assert(video?.width===720&&video.height===1280&&video.avg_frame_rate==="30/1"&&streams.some(s=>s.codec_name==="aac"),
    "Unexpected video or audio format")
  const input=recording(spec)
  const samples=(b,filter)=>ffmpeg(["-i","pipe:0","-map","0:a:0","-vn","-af",filter,
    "-f","s16le","-ar","16000","-ac","1","pipe:1"],b)
  const original=samples(input,"anull"),encoded=samples(file,"aresample=async=1:first_pts=0")
  const seconds=encoded.length/32000
  assert(Math.abs(seconds-spec.seconds-1.25)<.1,"Sound duration mismatch")
  const drift=checkOffset(original,encoded)
  const picks=[.17,.48,.81].map(t=>"eq(n\\,"+Math.floor(t*seconds*30)+")").join("+")
  const jpg=ffmpeg(["-i","pipe:0","-map","0:v:0","-vf","select="+picks+",scale=360:-2,tile=3x1",
    "-frames:v","1","-q:v","2","-f","image2pipe","-c:v","mjpeg","pipe:1"],file)
  assert(jpg.readUInt16BE()===0xffd8,"Missing film frames")
  if(label)writeFileSync(resultFile(label,"jpg"),jpg)
  return {audioDriftMs:drift,decodedSeconds:seconds,preview:true,width:video.width,height:video.height,sheet:!!label}
}
async function measure(run,label){
  const record={label,pass:false}
  try{await run(label,record)}
  catch(error){record.failure=error instanceof Rejected?error.message:"Request or verification failed"}
  if(/^(voice|page|robbery)([1-9]|1\d|20)$/.test(label)){
    writeFileSync(resultFile(label,Date.now()+".json"),JSON.stringify(record,null,2)+"\n")
    console.log(JSON.stringify(record))
  }else console.log("Unknown trial")
  if(!record.pass)process.exitCode=1
}
async function main(){
  const [site,label,...rest]=process.argv.slice(2)
  if(site==="fixtures"&&!label)return fixtures()
  assert(site&&!rest.length,"Expected one deployment origin and at most one trial name")
  const run=visitor(site)
  if(label)return measure(run,label)
  const terminal=createInterface({input:process.stdin,output:process.stdout})
  try{
    for(;;){
      const answer=(await terminal.question("Trial name, or quit: ")).trim()
      if(!answer||answer==="quit")break
      await measure(run,answer)
      if(process.exitCode)break
    }
  }finally{terminal.close()}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  main().catch(err=>{console.error(err instanceof Rejected?err.message:"Harness could not start");process.exitCode=1})
}
