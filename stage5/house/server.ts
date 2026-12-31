import { createServer, type IncomingMessage, type ServerResponse } from "node:http"
import { execFile,spawn } from "node:child_process"
import { createPublicKey,verify,type KeyObject } from "node:crypto"
import { createReadStream,readFileSync,existsSync,lstatSync,writeFileSync } from "node:fs"
import { pipeline } from "node:stream/promises"
import { pathToFileURL } from "node:url"
import { filePattern,idPattern,Plans,requireValid,type Plan } from "./store.ts"

const archive:Record<string,string>={
  "br02-0":"brief.pdf","pa02-0":"workbook.xlsx","wake01-0":"watch.txt",
  "night2-2":"brief.pdf","night2-3":"workbook.xlsx","night2-0":"clip-1.mp4"
}
const mime:Record<string,string>={
  txt:"text/plain; charset=utf-8",pdf:"application/pdf",mp4:"video/mp4",
  xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
}
const respond=(res:ServerResponse,status:number,body:unknown)=>{
  res.writeHead(status,{"Content-Type":"application/json"})
  res.end(JSON.stringify(body))
}

function readAsBroker(input:object):Promise<any>{
  return new Promise((resolve,reject)=>{
    const proc=execFile("/usr/bin/setpriv",["--reuid=tallow-broker","--regid=tallow-broker","--clear-groups",
      "--no-new-privs","--bounding-set=-all","--inh-caps=-all","--ambient-caps=-all","--",
      "/opt/tallow/bin/node","--experimental-strip-types","stage5/house/reader.ts"],
      {maxBuffer:65*1024**2,timeout:90000,env:{PATH:"/opt/tallow/bin:/usr/bin:/bin",LANG:"C.UTF-8",HOME:"/dev/shm"}},
      (error,stdout)=>{
        try {
          requireValid(!error)
          const answer=JSON.parse(stdout)
          requireValid(answer.ok)
          resolve(answer.value)
        } catch { reject(Error()) }
      })
    proc.stdin?.on("error",()=>{})
    proc.stdin?.end(JSON.stringify(input))
  })
}
function start(id:string){
  requireValid(idPattern.test(id))
  const child=spawn("/bin/bash",["stage5/house/wake.sh",id,"all"],{stdio:"ignore"})
  child.on("error",()=>{})
  child.unref()
}
type Hooks={launch:typeof start,reader:typeof readAsBroker,clock:()=>number}
const defaults:Hooks={launch:start,reader:readAsBroker,clock:Date.now}

async function authorized(req:IncomingMessage,plans:Plans,pub:KeyObject,clock:()=>number) {
  const stamp=req.headers["x-stamp"],nonce=req.headers["x-nonce"],sig=req.headers["x-signature"]
  if(typeof stamp!=="string" || !/^\d{13}$/.test(stamp) ||
     typeof nonce!=="string" || !idPattern.test(nonce) ||
     typeof sig!=="string" || !/^[a-zA-Z0-9_-]{86}$/.test(sig) ||
     !req.url || req.url.length>200 || !req.method || !["GET","POST"].includes(req.method))return
  const chunks:Buffer[]=[]
  let size=0
  for await(const data of req){
    size+=data.length
    if(size>262144)return
    chunks.push(data)
  }
  const raw=Buffer.concat(chunks).toString("utf8")
  const now=clock()
  if(Math.abs(now-Number(stamp))>120000 || (req.method==="GET" && raw))return
  const message=[req.method,req.url,stamp,nonce,raw].join("\n")
  if(!verify(null,Buffer.from(message),pub,Buffer.from(sig,"base64url")))return
  const ok=plans.tx(()=>{
    plans.db.prepare("DELETE FROM used_requests WHERE expires < ?").run(now)
    return plans.db.prepare("INSERT OR IGNORE INTO used_requests VALUES(?,?)").run(nonce,Number(stamp)+120000)
  })
  return ok.changes===1?raw:undefined
}

export function houseServer(plans:Plans,pub:KeyObject,hooks:Hooks=defaults,live:Plans=plans) {
  requireValid(pub.asymmetricKeyType==="ed25519")
  plans.db.exec("CREATE TABLE IF NOT EXISTS used_requests(nonce TEXT PRIMARY KEY, expires INTEGER NOT NULL)")
  async function handle(req:IncomingMessage,res:ServerResponse){
    res.setHeader("Cache-Control","private, no-store")
    res.setHeader("X-Content-Type-Options","nosniff")
    const raw=await authorized(req,plans,pub,hooks.clock)
    if(raw===undefined)return respond(res,403,{error:"Request refused."})
    const path=req.url!
    const get=req.method==="GET"
    if(get && path==="/health")return respond(res,200,{ok:true})
    if(get && path==="/options")return respond(res,200,await hooks.reader({action:"options"}))
    if(!get && path==="/plan"){
      const body=JSON.parse(raw) as Plan & {now?:boolean}
      const at=hooks.clock()
      const immediate=body.now===true || !body.start_at
      const store=(immediate?at:Date.parse(body.start_at))>=Date.parse("2027-01-01")?live:plans
      const saved=store.db.prepare("SELECT body FROM plans WHERE id=?").get(body.id)
      if(immediate){
        body.start_at=saved?JSON.parse(String(saved.body)).start_at:new Date(at).toISOString()
      }
      const plan=store.add(body,at)
      if(!saved && plan.state==="scheduled" && Date.parse(plan.start_at)<=at)hooks.launch(plan.id)
      return respond(res,200,plan)
    }
    const parts=path.split("/")
    const [,route,id,index,name]=parts
    const db=id && idPattern.test(id) && live.db.prepare("SELECT 1 FROM plans WHERE id=?").get(id)?live:plans
    if(parts.length===3 && (get && route==="plan" || !get && route==="stop")){
      return respond(res,200,get?db.view(id):db.stop(id))
    }
    if(get && route==="file" && parts.length===5){
      requireValid(/^\d$/.test(index) && filePattern.test(name))
      const row=db.view(id).rows[Number(index)]
      requireValid(row?.files.some(f=>f.name===name && f.url===path))
      return sendFile(res,row.id,name,name.endsWith(".mp4")?{action:"output",id:row.id,name}:undefined)
    }
    if(get && route==="archive" && parts.length===3){
      const [job,query]=id.split("?")
      requireValid(Object.hasOwn(archive,job) && (query===undefined || query==="box=1"))
      const receipt=JSON.parse(readFileSync("data/results/"+job+"/receipt.json","utf8"))
      requireValid(receipt.id===job && receipt.state==="done")
      const name=archive[job]
      if(name==="workbook.xlsx")requireValid(receipt.check?.synthetic===true && receipt.check?.box===true)
      if(name==="clip-1.mp4")requireValid(receipt.check?.clips?.length && receipt.check?.box===true)
      return sendFile(res,job,name,query==="box=1"?{action:"archive",id:job}:undefined)
    }
    respond(res,404,{error:"No such action."})
  }
  async function sendFile(res:ServerResponse,job:string,name:string,remote?:object){
    requireValid(filePattern.test(name))
    const path="data/results/"+job+"/"+name
    function headers(size:number){
      res.writeHead(200,{"Content-Type":mime[name.split(".").at(-1)!],"Content-Length":size,
        "Content-Disposition":'attachment; filename="'+name+'"'})
    }
    if(existsSync(path)){
      const info=lstatSync(path)
      requireValid(info.isFile() && info.nlink===1 && info.size>0 && info.size<=45*1024**2)
      headers(info.size)
      await pipeline(createReadStream(path),res)
    } else if(remote){
      const contents=Buffer.from((await hooks.reader(remote)).base64,"base64")
      requireValid(contents.length>0 && contents.length<=45*1024**2)
      headers(contents.length)
      res.end(contents)
    } else respond(res,404,{error:"This file is unavailable."})
  }
  return createServer({requestTimeout:15000,headersTimeout:10000,maxHeaderSize:16384},(req,res)=>{
    handle(req,res).catch(()=>{
      if(!res.headersSent) respond(res,400,{error:"Check the request and available budget."})
      else res.destroy()
    })
  })
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  process.umask(0o077)
  const pub=createPublicKey(readFileSync("/opt/tallow/door.pub"))
  const server=houseServer(new Plans(),pub,defaults,new Plans("data/real.sqlite"))
  const port=Number(process.env.PORT||8080)
  server.listen(port,"0.0.0.0",()=>writeFileSync("/run/tallow-house.pid",String(process.pid)+"\n",{mode:0o600}))
}
