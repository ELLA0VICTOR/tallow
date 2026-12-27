import { execFileSync } from "node:child_process"
import { isDeepStrictEqual } from "node:util"
import { vector, samples } from "./pinecone.ts"

// Only trusted supervisor code constructs a grant. Worker input is one
// newline-terminated action name. It never supplies a URL, path or payload.
type Grant =
  | {action:"recall", query:string}
  | {action:"remember", id:string, text:string}
  | {action:"transcribe", wav:Uint8Array}
  | {action:"openDraftPR", owner:string, repo:string, base:string, branch:string, title:string}
  | {action:"boxUpload", folder:string, file:Blob, name:string}
const origin = "http://sprite.internal"
const index = "/indexes/tallow-stage2-check"
const namespace = "connector-test"
export function namedAction(grant: Grant) {
  let spent = false
  return async (request:string, send: (grant:Grant)=>Promise<unknown> = perform) => {
    if (spent || !["recall","remember","openDraftPR","boxUpload","transcribe"].includes(grant.action) ||
        request !== grant.action+"\n") return { status:403 }
    spent = true
    return { status:200, result:await send(grant) }
  }
}

export async function houseGateway(provider:"box"|"github"|"deepgram"|"pinecone") {
  const res = await fetch(origin+"/v1/gateway/list?provider="+provider,{
    redirect:"error",signal:AbortSignal.timeout(8000)
  })
  if (!res.ok) throw Error("Catalog unavailable")
  const data = await res.json() as { connections:Array<{provider:string,gateway_base_url:string,
    access_policy:{name_prefix:string,sprite_labels:string[],allow_all?:boolean}}> }
  const matches = data.connections.filter(c => c.provider===provider)
  if (matches.length!==1) throw Error("No unique connector")
  const [conn] = matches
  const p = conn.access_policy
  const u = new URL(conn.gateway_base_url)
  if (p.allow_all || p.name_prefix!=="tallow-house" || !isDeepStrictEqual(p.sprite_labels,["tallow:house"]) ||
      u.origin!==origin || u.search || u.hash || u.username || u.password ||
      !new RegExp("^/v1/gateway/"+provider+"/[a-zA-Z0-9_-]+/?$").test(u.pathname)) throw Error("Scope mismatch")
  return u.href.replace(/\/$/,"")
}

async function perform(g:Grant) {
  const headers = new Headers({"content-type":"application/json"})
  let url:string, body:BodyInit
  switch (g.action) {
    case "recall":
    case "remember": {
      headers.set("X-Pinecone-Api-Version","2025-10")
      url=await houseGateway("pinecone")+index
      if (g.action==="recall") {
        url+="/query"
        body=JSON.stringify({namespace,vector:vector(g.query),includeMetadata:true,topK:1})
      } else {
        url+="/vectors/upsert"
        body=JSON.stringify({namespace,vectors:[{id:g.id,values:vector(g.text),metadata:{text:g.text}}]})
      }
      break
    }
    case "transcribe":
      if (g.wav.byteLength>32_000_000) throw Error("Audio too large")
      headers.set("content-type","audio/wav")
      url=await houseGateway("deepgram")+"/v1/listen?model=nova-3&language=en"
      body=new Uint8Array(g.wav)
      break
    case "openDraftPR":
      if (![g.owner,g.repo].every(s=>/^[A-Za-z0-9_-][\w.-]*$/.test(s)) ||
          !/^tallow\/[\w-]+$/.test(g.branch) || g.base===g.branch) throw Error("Invalid draft")
      url=await houseGateway("github")+"/repos/"+g.owner+"/"+g.repo+"/pulls"
      body=JSON.stringify({head:g.branch,base:g.base,draft:true,title:g.title})
      break
    case "boxUpload": {
      if (!/^\d+$/.test(g.folder) || !/^[\w-][\w. -]{0,120}$/.test(g.name) ||
          g.file.size>50*1024**2) throw Error("Invalid upload")
      const form = new FormData()
      form.set("attributes",JSON.stringify({name:g.name,parent:{id:g.folder}}))
      form.set("file",g.file,g.name)
      headers.delete("content-type")
      url=await houseGateway("box")+"/upload/files/content"
      body=form
      break
    }
  }
  const res=await fetch(url,{method:"POST",redirect:"error",body,headers,signal:AbortSignal.timeout(90000)})
  if (!res.ok) throw Error("Operation failed")
  const result=await res.json() as {matches?:Array<{id:string,metadata:{text:string}}>,entries?:Array<{id:string}>}
  // Never forward upstream headers, raw errors, credentials or account data.
  if(g.action==="recall") return result.matches?.map(m=>({id:m.id,text:m.metadata.text}))
  if(g.action==="boxUpload") return {id:result.entries?.[0]?.id}
  return {ok:true}
}

async function probe() {
  if (execFileSync("id",["-un"],{encoding:"utf8"}).trim()!=="tallow-broker") throw Error("Wrong broker identity")
  const grant=namedAction({action:"recall",query:"Which receipt confirms the invoice total?"})
  let input=""
  for await(const chunk of process.stdin){
    input+=chunk
    if (input.length>32) break
  }
  const reply=await grant(input)
  const matched=reply.status===200 && isDeepStrictEqual(reply.result,[samples[1]])
  console.log(JSON.stringify({status:reply.status,matched}))
  if(reply.status===200 && !matched) process.exitCode=1
}
if(process.argv[2]==="--probe") probe().catch((e:unknown)=>{
  const known=["Catalog unavailable","No unique connector","Scope mismatch","Operation failed","Wrong broker identity"]
  console.error(e instanceof Error && known.includes(e.message) ? e.message : "Broker probe failed")
  process.exitCode=1
})
