// New read-only actions run as the house broker. No read action ever accepts
// a gateway URL, a named output folder from the browser, or a GitHub write.
import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"
import { lookup } from "node:dns/promises"
import { request as http } from "node:http"
import { request as https } from "node:https"
import { isIP } from "node:net"
import { houseGateway } from "../../stage2/broker.ts"
import { publicIP, publicURL, fetchPage } from "../../stage4/porch/fetch.ts"
import { idPattern,requireValid, sensitive, sourceId } from "./store.ts"

type Entry={type:string,id:string,name:string,size:number,sha1:string}
type Args={action:string,id?:string,url?:string,name?:string}
const max=45*1024**2
const names=[
  "Tiny share balances","Negative starting capital","Preserving a saved blob ID",
  "Glossary false positive","Curly apostrophe","Reject zero-proceeds sales","Empty portfolio history"
]
async function bounded(response:Response,size:number){
  requireValid(response.ok && response.body)
  const chunks:Buffer[]=[]
  let n=0
  for await(const data of response.body){
    n+=data.length
    requireValid(n<=size)
    chunks.push(Buffer.from(data))
  }
  return Buffer.concat(chunks)
}
async function box({action,id="",name=""}:Args) {
  const base=await houseGateway("box")+"/2.0"
  const read=(path:string)=>fetch(base+path,{signal:AbortSignal.timeout(40_000),redirect:"error"})
  async function list(folder:string){
    requireValid(sourceId.test(folder))
    const response=await read("/folders/"+folder+"/items?fields=type,id,name,size,sha1&limit=1000")
    const {entries,total_count}=JSON.parse((await bounded(response,1_000_000)).toString()) as
      {entries:Entry[],total_count:number}
    requireValid(entries.length===total_count)
    return entries.filter(e=>typeof e.id==="string" && sourceId.test(e.id))
  }
  const root=await list("0")
  const folder=(name:string)=>root.find(f=>f.type==="folder" && f.name===name)
  const inputs=folder("Tallow in")
  const archive=action==="archive"
  const clip=action==="output"
  if(clip) requireValid(idPattern.test(id.slice(0,-2)) && /-\d$/.test(id) && /^clip-[1-3]\.mp4$/.test(name))
  if(archive) requireValid(["pa02-0","night2-3","night2-0"].includes(id))
  const target=archive || clip?folder("Tallow "+id):inputs
  const files=target?(await list(target.id)).filter(e=>e.type==="file" && Number.isInteger(e.size) &&
    e.size>0 && e.size<=max && !sensitive.test(e.name) && !/[\x00-\x1f]/.test(e.name)):[]
  const video=/\.(mp4|m4v|mov|webm)$/i
  const pdf=/\.pdf$/i
  const option=({name,id}:Entry)=>({name,id})
  if(action==="options") return {
    recordings:files.filter(e=>video.test(e.name)).map(option),
    papers:files.filter(e=>pdf.test(e.name)).map(option),
    repos:names.map((name,i)=>({name:"Trove #"+(i+1)+" · "+name,id:String(i+1)})),
    receipts:!!folder("My receipts")
  }
  requireValid(archive||clip||action==="clips"||action==="brief")
  const entry=clip?files.find(e=>e.name===name):
    archive?files.find(e=>e.name===(id==="night2-0"?"clip-1.mp4":"workbook.xlsx")):
    files.find(e=>e.id===id && (action==="clips"?video:pdf).test(e.name))
  requireValid(entry)
  const body=await bounded(await read("/files/"+entry.id+"/content"),entry.size)
  requireValid(body.length===entry.size && createHash("sha1").update(body).digest("hex")===entry.sha1)
  return {base64:body.toString("base64")}
}

async function publicPDF(input:string) {
  let url=publicURL(input)
  const signal=AbortSignal.timeout(15_000)
  for (let i=0;i<6;i++) {
    const hostname=url.hostname.replace(/^\[|\]$/g,"")
    requireValid(!url.port)
    const addresses=await lookup(hostname,{all:true})
    requireValid(addresses.length && addresses.every(ip=>publicIP(ip.address)))
    const ip=addresses.find(ip=>ip.family===4)??addresses[0]
    const tls=url.protocol==="https:"
    const answer=await new Promise<{base64:string}|{redirect:string}>((resolve,reject)=>{
      const req=(tls?https:http)({
        hostname:ip.address, family:ip.family, agent:false, signal,
        ...(tls && !isIP(hostname)?{servername:hostname}:{}),
        headers:{Host:url.host,Accept:"application/pdf","Accept-Encoding":"identity"},
        path:url.pathname+url.search
      },r=>{
        r.on("error",reject)
        const code=r.statusCode??0
        if([301,302,303,307,308].includes(code) && r.headers.location) {
          resolve({redirect:r.headers.location})
          r.destroy()
          return
        }
        if(code!==200 || r.headers["content-type"]?.split(";")[0].trim()!=="application/pdf" ||
          Number(r.headers["content-length"])>max) {
          r.destroy()
          reject(Error())
          return
        }
        const buffers:Buffer[]=[]
        let size=0
        r.on("data",(chunk:Buffer)=>{
          size+=chunk.length
          if (size>max) { r.destroy(); reject(Error()) }
          else buffers.push(chunk)
        })
        r.on("end",()=>{
          const bytes=Buffer.concat(buffers)
          if(bytes.subarray(0,5).toString()!=="%PDF-") reject(Error())
          else resolve({base64:bytes.toString("base64")})
        })
      })
      req.once("error",reject)
      req.end()
    })
    if("base64" in answer) return answer
    url=publicURL(answer.redirect,url)
  }
  throw Error()
}

async function readOnly(){
  requireValid(execFileSync("id",["-un"],{encoding:"utf8"}).trim()==="tallow-broker")
  const chunks:Buffer[]=[]
  for await(const chunk of process.stdin) chunks.push(chunk)
  const input=JSON.parse(Buffer.concat(chunks).toString()) as Args
  if(input.action==="pdf" && input.url) return publicPDF(input.url)
  if(input.action==="public" && input.url) return {html:await fetchPage(input.url)}
  if(input.action==="draft" && input.id && /^[1-5]$/.test(input.id)){
    const base=await houseGateway("github")+"/repos/ELLA0VICTOR/trove/pulls/"
    const response=await fetch(base+input.id,{redirect:"error",signal:AbortSignal.timeout(12_000)})
    const info=JSON.parse((await bounded(response,300_000)).toString())
    const url="https://github.com/ELLA0VICTOR/trove/pull/"+input.id
    requireValid(info.html_url===url && info.draft===true && info.state==="open" &&
      info.head.ref==="tallow/trove-"+input.id && info.base.ref==="tallow-review" &&
      info.head.repo.full_name==="ELLA0VICTOR/trove" && info.base.repo.full_name==="ELLA0VICTOR/trove" &&
      info.base.sha==="a1b50e14cca005e85dd7bb9869df563d3ca808a5")
    return {url}
  }
  return box(input)
}

readOnly().then(value=>console.log(JSON.stringify({ok:true,value})),
  ()=>console.log(JSON.stringify({ok:false,reason:"I could not verify the selected source."})))
