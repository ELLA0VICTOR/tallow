import {createServer} from 'node:http'
import {verify} from 'node:crypto'
import {spawn} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {createInterface} from 'node:readline'
const key=readFileSync('/opt/tallow/door.pub')
const nonces=new Map()
let running=false
async function upload(address,encoded,type){
  const url=new URL(address)
  if(url.protocol!=='https:'||!['vercel.com','blob.vercel-storage.com'].some(d=>url.hostname===d||url.hostname.endsWith('.'+d))) throw Error('host')
  const body=Buffer.from(encoded,'base64')
  try {
    const r=await fetch(url,{method:'PUT',body,redirect:'error',signal:AbortSignal.timeout(30000),headers:{'Content-Type':type}})
    if(!r.ok)throw Error('upload '+r.status)
    await r.body?.cancel()
    return body.length
  } finally {body.fill(0)}
}
createServer(async(req,res)=>{
 const fail=(status=403)=>{if(!res.headersSent)res.writeHead(status);res.end()}
 let held=false
 try {
  if(req.method!=='POST'||req.url!=='/run'||!req.headers['x-signature'])return fail()
  const chunks=[]
  let size=0
  for await(const chunk of req){if((size+=chunk.length)>5500000)return fail(413);chunks.push(chunk)}
  const raw=Buffer.concat(chunks).toString('utf8')
  const {'x-nonce':nonce,'x-stamp':stamp,'x-signature':sig}=req.headers
  if(!/^\d{13}$/.test(stamp)||Math.abs(Date.now()-Number(stamp))>120000||!nonce||nonces.has(nonce)||
   !verify(null,Buffer.from(['POST','/run',stamp,nonce,raw].join('\n')),key,Buffer.from(sig,'base64url')))return fail()
  for(const [n,t] of nonces)if(t<Date.now())nonces.delete(n)
  nonces.set(nonce,Date.now()+250000)
  if(running)return fail(409)
  const {grants,...input}=JSON.parse(raw)
  if(!['voice','page','robbery'].includes(input.kind))return fail()
  running=held=true
  res.writeHead(200,{'content-type':'application/x-ndjson','cache-control':'private, no-store'})
  res.flushHeaders()
  const send=v=>res.write(JSON.stringify(v)+'\n')
  const child=spawn('sudo',['-n','unshare','--mount','--propagation','private','--','bash','/opt/tallow/stage5/porch/launch.sh'],
    {cwd:'/opt/tallow',stdio:['pipe','pipe','ignore'],env:{PATH:'/usr/local/bin:/usr/bin:/bin',HOME:'/home/sprite'}})
  const exited=new Promise(resolve=>{child.once('error',()=>resolve(-1));child.once('close',resolve)})
  child.stdin.on('error',()=>{})
  child.stdin.end(JSON.stringify(input)+'\n')
  let result
  for await(const line of createInterface({input:child.stdout})){
    if(!line.startsWith('{'))continue
    const msg=JSON.parse(line)
    if(msg.event)send({event:msg.event})
    if(msg.result)result=msg.result
  }
  const code=await exited
  if(!result) return res.end(JSON.stringify({failure:'worker',code})+'\n')
  const {file,poster,...meta}=result
  try {
    const sizes=await Promise.all([file?upload(grants.file,file,input.kind==='voice'?'video/mp4':'application/json'):0,poster?upload(grants.poster,poster,'image/jpeg'):0])
    send({result:{...meta,sizes}})
  } catch(e) {send({result:{...meta,state:'failed',check:'The file could not be delivered.',failure:/^upload \d{3}$/.test(e.message)?e.message:'delivery'}})}
  res.end()
 }catch{fail(400)}finally{if(held)running=false}
}).listen(8080,'0.0.0.0')
