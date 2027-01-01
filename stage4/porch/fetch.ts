import { lookup } from "node:dns/promises"
import type { LookupAddress } from "node:dns"
import { BlockList,isIP } from "node:net"
import { request as requestHttp } from "node:http"
import { request as requestHttps } from "node:https"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { Refusal } from "./private.ts"

const denied="I can only read a public web address."
const tooBig="That page is larger than 5 MB."
const timeout="That page took longer than 10 seconds."
const noText="I couldn't find readable text on that page."
const limit=5_000_000
const special=new BlockList()
for(const cidr of [
  "0.0.0.0/8","10.0.0.0/8","100.64.0.0/10","127.0.0.0/8","169.254.0.0/16",
  "172.16.0.0/12","192.0.0.0/24","192.0.2.0/24","192.88.99.0/24","192.168.0.0/16",
  "198.18.0.0/15","198.51.100.0/24","203.0.113.0/24","224.0.0.0/4","240.0.0.0/4",
  "168.63.129.16/32","2001::/23","2001:db8::/32","2002::/16","3fff::/20"
]){
  const [ip,n]=cidr.split("/")
  special.addSubnet(ip,Number(n),isIP(ip)===4?"ipv4":"ipv6")
}
const unicast6=new BlockList()
unicast6.addSubnet("2000::",3,"ipv6")
export function publicIP(ip:string){
  if(ip.includes("%")) return false
  if(isIP(ip)===4) return !special.check(ip,"ipv4")
  return isIP(ip)===6 && unicast6.check(ip,"ipv6") && !special.check(ip,"ipv6")
}
function host(u:URL) { return u.hostname.replace(/^\[|\]$/g,"").replace(/\.$/,"") }
export function publicURL(input:string,previous?:URL){
  if(input.length>4096 || /[\x00-\x20\\]/.test(input)) throw new Refusal(denied)
  let u:URL
  try { u=new URL(input,previous) } catch { throw new Refusal(denied) }
  if(!["https:","http:"].includes(u.protocol)||u.username||u.password) throw new Refusal(denied)
  const name=host(u)
  if(isIP(name)){
    if(!publicIP(name)) throw new Refusal(denied)
  } else if(!name.includes(".") || name.length>253 ||
    name.split(".").some(label=>!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)) ||
    /(?:^|\.)(?:localhost|local|internal|flycast|home\.arpa|onion|lan|localdomain|invalid|test|example|corp|alt)$/i.test(name)){
    throw new Refusal(denied)
  }
  u.hash=""
  return u
}

type Resolve=(hostname:string)=>Promise<LookupAddress[]>
type Step={redirect:string}|{body:Buffer,plain:boolean}
type Download=(url:URL,ip:LookupAddress,signal:AbortSignal)=>Promise<Step>
const resolve:Resolve=hostname=>lookup(hostname,{all:true,verbatim:true})

// Open the socket to the vetted literal, preserving Host and TLS verification.
// No agent, proxy discovery, credentials, cookies or automatic redirect handling.
const download:Download=(u,ip,signal)=>new Promise((fulfil,reject)=>{
  const tls=u.protocol==="https:"
  const req=(tls?requestHttps:requestHttp)({
    hostname:ip.address,port:u.port?Number(u.port):tls?443:80,
    family:ip.family,agent:false,signal,path:u.pathname+u.search,
    ...(tls&&!isIP(host(u))?{servername:host(u)}:{}),
    headers:{Host:u.host,"User-Agent":"Tallow/1.0 (public page reader)",
      Accept:"text/html,text/plain,application/xhtml+xml","Accept-Encoding":"identity"}
  },res=>{
    const status=res.statusCode
    const fail=(reason:string)=>{res.destroy(); reject(new Refusal(reason))}
    res.once("error",reject)
    if(status && [301,302,303,307,308].includes(status) && res.headers.location){
      fulfil({redirect:res.headers.location});res.destroy();return
    }
    if(status!==200) return fail("That page wasn't available.")
    const type=res.headers["content-type"]?.split(";")[0].toLowerCase().trim()
    if(!type||!["text/html","text/plain","application/xhtml+xml"].includes(type)||
       !["identity",""].includes(res.headers["content-encoding"]??"")) return fail(noText)
    if(Number(res.headers["content-length"])>limit) return fail(tooBig)
    const chunks:Buffer[]=[]
    let count=0
    res.on("data",(chunk:Buffer)=>{
      count+=chunk.length
      if(count>limit) return fail(tooBig)
      chunks.push(chunk)
    })
    res.on("end",()=>fulfil({body:Buffer.concat(chunks),plain:type==="text/plain"}))
  })
  req.once("error",reject)
  req.end()
})

export function readable(data:Buffer,plain:boolean,remaining=10000,metadata?:{title:string}) {
  if(data.length>limit) throw new Refusal(tooBig)
  if(remaining<=0) throw new Refusal(timeout)
  if(plain){
    const text=data.toString("utf8")
    if(metadata)metadata.title=text.slice(0,2500).match(/^Title:[ \t]*(.+)$/im)?.[1]?.trim()||""
    return text.replace(/\s+/gu," ").trim()
  }
  const script=fileURLToPath(new URL("./readable.py",import.meta.url))
  const run=spawnSync(process.platform==="win32"?"python":"/usr/bin/python3",["-I",script],
    {input:data,timeout:Math.max(1,Math.floor(remaining)),maxBuffer:limit,windowsHide:true})
  if(run.error && (run.error as NodeJS.ErrnoException).code==="ETIMEDOUT") throw new Refusal(timeout)
  if(run.status!==0) throw new Refusal(noText)
  const doc=JSON.parse(run.stdout.toString("utf8"))
  if(metadata)metadata.title=doc.title
  return doc.text as string
}

// Test-only dependency injection never comes from visitor input.
export async function fetchPage(input:string,lookupAll:Resolve=resolve,get:Download=download,metadata?:{title:string}) {
  const deadline=performance.now()+10000
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),10000)
  const late=new Promise<never>((_,reject)=>controller.signal.addEventListener("abort",
    ()=>reject(new Refusal(timeout)),{once:true}))
  try {
    let current=publicURL(input)
    for(let redirects=0;redirects<=5;redirects++){
      const name=host(current)
      const literal=isIP(name)
      const ips=literal?[{address:name,family:literal}]:
        await Promise.race([lookupAll(name),late])
      if(!ips.length||ips.some(i=>!publicIP(i.address)||i.family!==isIP(i.address))) throw new Refusal(denied)
      const ip=ips.find(i=>i.family===4)??ips[0]
      const res=await Promise.race([get(current,ip,controller.signal),late])
      if("redirect" in res){ current=publicURL(res.redirect,current);continue }
      const text=readable(res.body,res.plain,deadline-performance.now(),metadata)
      if(performance.now()>deadline) throw new Refusal(timeout)
      if(text.length<48) throw new Refusal(noText)
      return text
    }
    throw new Refusal("That page redirected too many times.")
  } catch(err){
    if(err instanceof Refusal) throw err
    throw new Refusal(controller.signal.aborted?timeout:"That page wasn't available.")
  } finally { clearTimeout(timer) }
}
