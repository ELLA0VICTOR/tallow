// Trusted supervisor only. No worker-supplied routes, headers, grants or account IDs.
import {createHash} from "node:crypto"
import {houseGateway,namedAction} from "../../stage2/broker.ts"

type FileData = {name:string,base64:string}
type Entry = {type:string,id:string,name:string,size?:number,sha1?:string}
const MiB=1024**2

function ensure(ok:unknown,reason="The request was refused."):asserts ok{
  if(!ok)throw Error(reason)
}
function boxId(id:string) {
  ensure(typeof id==="string" && /^\d+$/.test(id))
  return id
}
function filename(name:string){
  ensure(typeof name==="string" && /^[a-zA-Z0-9][\w. -]{0,120}$/.test(name))
  return name
}
function bytes({base64}:FileData,max=45*MiB){
  ensure(typeof base64==="string" && base64.length>0 && base64.length<=4*Math.ceil(max/3))
  const data=Buffer.from(base64,"base64")
  ensure(data.length>0 && data.length<=max && data.toString("base64")===base64)
  return data
}
function sameFile(file:Entry,data:Buffer){
  return file.type==="file" && file.size===data.length &&
    file.sha1===createHash("sha1").update(data).digest("hex")
}
async function box(action:string,data:any){
  const base=await houseGateway("box")+"/2.0"
  async function request(suffix:string,body?:object){
    for(let n=0;;n++){
      const res=await fetch(base+suffix,{redirect:"error",signal:AbortSignal.timeout(90_000),
        method:body?"POST":"GET",headers:body?{"content-type":"application/json"}:{},
        body:body?JSON.stringify(body):undefined})
      if(res.ok)return res
      await res.body?.cancel()
      // Retry a transient read once. An ambiguous write must not be duplicated.
      ensure(!body&&n===0&&[500,502,503,504].includes(res.status),"Box request failed ("+res.status+").")
      await new Promise(resolve=>setTimeout(resolve,1000))
    }
  }
  async function entries(id:string){
    const rows:Entry[]=[]
    for(let offset=0; offset<=9000;){
      const response=await request("/folders/"+boxId(id)+"/items?fields=type,id,name,size,sha1&limit=1000&offset="+offset)
      const page=await response.json() as {entries:Entry[],total_count:number,limit:number}
      ensure(Array.isArray(page.entries) && Number.isInteger(page.total_count))
      rows.push(...page.entries)
      if(rows.length>=page.total_count || offset+page.limit>=page.total_count)return rows
      ensure(Number.isInteger(page.limit) && page.limit>0 && page.entries.length>0)
      offset+=page.limit
    }
    throw Error("There are too many items in this folder.")
  }
  async function folder(name:string,create=false,exclusive=false){
    const found=(await entries("0")).find(x=>x.type==="folder" && x.name===name)
    if(found) {
      ensure(!exclusive,"That results folder already exists.")
      return boxId(found.id)
    }
    if(!create)return null
    const reply=await request("/folders",{name,parent:{id:"0"}})
    return boxId((await reply.json() as {id:string}).id)
  }
  async function download(item:Entry,max:number){
    ensure(item.type==="file" && item.size && item.size<=max,"A Box file is too large.")
    const result=await request("/files/"+boxId(item.id)+"/content")
    const data=Buffer.from(await result.arrayBuffer())
    ensure(sameFile(item,data),"The Box download did not match the original.")
    return data.toString("base64")
  }
  async function upload(folder:string,item:FileData){
    const name=filename(item.name), content=bytes(item)
    const send=namedAction({action:"boxUpload",folder,name,file:new Blob([content])})
    const reply=await send("boxUpload\n")
    ensure(reply.status===200,"The upload was refused.")
    const id=boxId((reply.result as {id:string}).id)
    const uploaded=await request("/files/"+id+"?fields=type,id,name,size,sha1")
    ensure(sameFile(await uploaded.json() as Entry,content),"The Box copy could not be verified.")
  }
  if(action==="putInput" || action==="getInput"){
    const name=filename(data.name)
    ensure(/\.(?:mp4|mov|m4v|webm)$/i.test(name))
    const target=await folder("Tallow in",action==="putInput")
    ensure(target,"The recordings folder is missing.")
    const entry=(await entries(target)).find(x=>x.name===name)
    if(action==="getInput"){
      ensure(entry,"This recording is not in the input folder.")
      return {base64:await download(entry,45*MiB)}
    }
    if(entry)ensure(sameFile(entry,bytes(data)),"A different file already has this name.")
    else await upload(target,data)
    return {ok:true}
  }
  if(action==="receipts"){
    const target=await folder(data?.batch==="Dec30"?"Tallow Dec30":"My receipts")
    const files:Array<{base64:string,ext:string}>=[]
    if(!target)return {files}
    const items=(await entries(target)).filter(x=>x.type==="file" && /\.(?:pdf|png|jpe?g)$/i.test(x.name))
    ensure(items.length<=120 && items.reduce((n,x)=>n+(x.size??Infinity),0)<=45*MiB,
           "The receipt folder exceeds the processing limit.")
    for(const item of items)files.push({ext:item.name.slice(item.name.lastIndexOf(".")).toLowerCase(),
                                        base64:await download(item,12*MiB)})
    return {files}
  }
  ensure(action==="deliver" && typeof data.id==="string" && /^[a-zA-Z0-9_-]{1,80}$/.test(data.id))
  const files:FileData[]=data.files
  ensure(Array.isArray(files) && files.length>0 && files.length<=121)
  ensure(new Set(files.map(x=>filename(x.name).toLowerCase())).size===files.length)
  for(const file of files){
    ensure(/\.(?:pdf|png|jpe?g|xlsx|txt|mp4)$/i.test(file.name))
    bytes(file)
  }
  const target=await folder("Tallow "+data.id,true,true)
  ensure(target)
  for(const file of files)await upload(target,file)
  return {ok:true,folder:target}
}

// Keep the existing nine-dimensional Starter index. The namespace isolates
// documents from the Stage 2 probes. Only public numbered extracts enter it.
type Page={page:number,text:string}
function words(text:string){
  return text.toLowerCase().match(/[a-z]{4,}/g)?.filter(w=>
    !["what","when","does","that","have","with","this","from","which","would","there"].includes(w))??[]
}
function features(text:string){
  const vector:number[]=Array(9).fill(0)
  for(const w of new Set(words(text))){
    const hash=createHash("sha256").update(w).digest()
    vector[hash[0]%9]+=hash[1]&1?1:-1
  }
  if(!vector.some(Boolean))vector[0]=1
  return vector
}
async function memory(action:"remember"|"recall", data:{id:string,pages?:Page[],question?:string}){
  const {id,pages,question}=data
  ensure(typeof id==="string" && /^[a-f0-9]{64}$/.test(id))
  const namespace="tallow-reading"
  const base=await houseGateway("pinecone")+"/indexes/tallow-stage2-check"
  async function post(path:string,payload:object,retry=true):Promise<{upsertedCount?:number,matches?:{id:string,metadata:Page&{doc:string}}[]}>{
    const reply=await fetch(base+path,{method:"POST",redirect:"error",signal:AbortSignal.timeout(20_000),
      headers:{"content-type":"application/json","X-Pinecone-Api-Version":"2025-10"},
      body:JSON.stringify({namespace,...payload})})
    if(retry && [502,503,504].includes(reply.status)){
      // Public extract IDs are deterministic. A repeat upsert is idempotent.
      await reply.body?.cancel()
      await new Promise(resolve=>setTimeout(resolve,1000))
      return post(path,payload,false)
    }
    ensure(reply.ok,"Document memory request failed ("+reply.status+").")
    return await reply.json() as {upsertedCount?:number,matches?:{id:string,metadata:Page&{doc:string}}[]}
  }
  if(action==="remember"){
    ensure(Array.isArray(pages) && pages.length>0 && pages.length<=12)
    ensure(new Set(pages.map(p=>p.page)).size===pages.length)
    const vectors=pages.map(({page,text})=>{
      ensure(Number.isInteger(page) && page>=1 && page<=300 &&
             typeof text==="string" && text.length>0 && text.length<=1100)
      return {id:id+"-"+page,values:features(text),metadata:{doc:id,page,text}}
    })
    const send=namedAction({action,id,text:JSON.stringify(pages)})
    const result=await send("remember\n",async()=>{
      const reply=await post("/vectors/upsert",{vectors})
      ensure(reply.upsertedCount===vectors.length,"An extract was not stored.")
      return {ok:true}
    })
    ensure(result.status===200)
    return result.result
  }
  ensure(typeof question==="string" && question.length>0 && question.length<=1200)
  const send=namedAction({action,query:question})
  const result=await send("recall\n",async()=>{
    const reply=await post("/query",{vector:features(question),filter:{doc:{$eq:id}},topK:12,includeMetadata:true})
    ensure(Array.isArray(reply.matches),"Document memory was unavailable.")
    const terms=new Set(words(question))
    const rows=reply.matches.map(hit=>{
      const {doc,page,text}=hit.metadata
      ensure(doc===id && hit.id===id+"-"+page && typeof text==="string")
      const score=[...new Set(words(text))].filter(w=>terms.has(w)).length
      return {page,score}
    })
    return rows.sort((a,b)=>b.score-a.score).slice(0,6).map(r=>r.page)
  })
  ensure(result.status===200)
  return result.result
}

const approved=[
  ["shared/model.ts","Show tiny nonzero share balances"],
  ["shared/model.ts","Reject negative replay capital even without weights"],
  ["src/lib/memory-progress.ts","Keep the saved blob ID on an incomplete reply"],
  ["shared/learning.ts","Do not interpret glossary as a loss"],
  ["shared/evaluation.ts","Recognize purchases written with a curly apostrophe"],
  ["shared/model.ts","Reject sales that would return zero proceeds"],
  ["shared/model.ts","Handle empty portfolio history"]
]
const owner="ELLA0VICTOR",repo="trove",base="tallow-review"
const approvedCommit="a1b50e14cca005e85dd7bb9869df563d3ca808a5"
type Proposal={index:number,files:Array<{path:string,content:string}>,body:string}
function gitId(id:string){
  ensure(typeof id==="string" && /^[a-f0-9]{40}$/.test(id))
  return id
}
function blobId(text:string) {
  return createHash("sha1").update("blob "+Buffer.byteLength(text)+"\0").update(text).digest("hex")
}
async function publish({index,files,body}:Proposal) {
  ensure(Number.isInteger(index) && index>=1 && index<=approved.length)
  const [source,title]=approved[index-1]
  const branch="tallow/trove-"+index
  ensure(Array.isArray(files) && files.length===2 && files[0].path===source &&
    /^tests\/tallow-[a-f0-9]{12}\.test\.ts$/.test(files[1].path))
  for(const file of files){
    ensure(typeof file.content==="string" && file.content.length>0 && file.content.length<160_000 &&
      !/\b(?:sk-[A-Za-z0-9_-]{18,}|gh[opsur]_[A-Za-z0-9_-]{18,}|Bearer\s+\S{16,}|(?:access_token|api_?key|client_secret)\s*[=:]\s*["']?\S{16,})/i.test(file.content))
  }
  // Only accept the four machine-generated TAP summaries. Arbitrary text,
  // shell output, log details and absolute local paths stay out of the draft.
  ensure(typeof body==="string" && body.length<1800)
  const groups=body.split("\n\n### ")
  const headings=["### Original suite","Regression test before the fix","Regression test after the fix","Full suite after the fix"]
  const fence=String.fromCharCode(96).repeat(3)
  ensure(groups.length===4)
  for(const [i,group] of groups.entries()){
    const lines=group.split("\n")
    ensure(lines.length===10 && lines[0]===headings[i] && lines[1]==="" && lines[2]===fence+"text" && lines[9]===fence)
    for(const [j,label] of ["tests","pass","fail","cancelled","skipped","todo"].entries()){
      ensure(new RegExp("^# "+label+" [0-9]+$").test(lines[j+3]))
    }
    ensure(lines[5]==="# fail "+Number(i===1) && lines[6]==="# cancelled 0")
  }
  const gh=await houseGateway("github")+"/repos/"+owner+"/"+repo
  async function api(route:string,payload?:object,absent=false):Promise<any>{
    const r=await fetch(gh+route,{redirect:"error",signal:AbortSignal.timeout(25_000),
      method:payload?"POST":"GET",headers:{"accept":"application/vnd.github+json","content-type":"application/json"},
      body:payload?JSON.stringify(payload):undefined})
    if(absent && r.status===404)return null
    ensure(r.ok,"GitHub request failed ("+r.status+").")
    return r.json()
  }
  async function reference(name:string) {
    const reply=await api("/git/ref/heads/"+name,undefined,true)
    if(reply===null)return null
    ensure(reply.ref==="refs/heads/"+name && reply.object.type==="commit")
    return gitId(reply.object.sha)
  }
  async function create(name:string,sha:string){
    ensure(name===branch || name===base && sha===approvedCommit)
    const reply=await api("/git/refs",{ref:"refs/heads/"+name,sha:gitId(sha)})
    ensure(reply.ref==="refs/heads/"+name && reply.object.sha===sha)
  }
  async function checkFiles(sha:string) {
    const commit=await api("/commits/"+gitId(sha))
    ensure(commit.parents.length===1 && commit.parents[0].sha===approvedCommit && commit.files.length===2)
    for(const [i,f] of files.entries()){
      ensure(commit.files.some((x:any)=>x.filename===f.path && x.status===(i===0?"modified":"added")
        && x.sha===blobId(f.content)),"This review branch contains different changes.")
    }
  }
  const send=namedAction({action:"openDraftPR",owner,repo,base,branch,title})
  const result=await send("openDraftPR\n",async()=>{
    const target=await reference(base)
    ensure(!target || target===approvedCommit,"The review base has moved.")
    let tip=await reference(branch)
    const existing=await api("/pulls?state=all&head="+encodeURIComponent(owner+":"+branch))
    ensure(Array.isArray(existing) && existing.length<=1)
    if(existing.length)ensure(tip && target && existing[0].state==="open","A previous review is closed.")
    if(!tip) {
      const old=await api("/git/commits/"+approvedCommit)
      ensure(old.sha===approvedCommit)
      const tree=await api("/git/trees",{base_tree:gitId(old.tree.sha),
        tree:files.map(({path,content})=>({path,mode:"100644",type:"blob",content}))})
      const commit=await api("/git/commits",{message:title,tree:gitId(tree.sha),parents:[approvedCommit]})
      tip=gitId(commit.sha)
      await checkFiles(tip)
      if(!target)await create(base,approvedCommit)
      await create(branch,tip)
    } else {
      await checkFiles(tip)
      if(!target)await create(base,approvedCommit)
    }
    const review=existing[0]??await api("/pulls",{head:branch,base,draft:true,title,body})
    ensure(review.draft===true && review.state==="open" && review.head?.ref===branch &&
      review.base?.ref===base && review.base?.sha===approvedCommit && review.head?.sha===tip &&
      review.head.repo?.full_name===owner+"/"+repo && review.base.repo?.full_name===owner+"/"+repo &&
      review.body?.replace(/\r\n/g,"\n")===body && Number.isInteger(review.number) && review.number>0)
    const url="https://github.com/"+owner+"/"+repo+"/pull/"+review.number
    ensure(review.html_url===url)
    return {url}
  })
  ensure(result.status===200)
  return result.result
}

export async function service(action:string,data:any):Promise<any>{
  if(["putInput","getInput","receipts","deliver"].includes(action))return box(action,data)
  if(action==="remember"||action==="recall")return memory(action,data)
  if(action==="publish")return publish(data)
  throw Error("That service action is unavailable.")
}
