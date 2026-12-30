import {runPorch} from "./run.ts"
import {Refusal} from "../../stage4/porch/private.ts"

function send(message:object){
  process.stdout.write(JSON.stringify(message)+"\n")
}

async function start(){
  const chunks:Buffer[]=[]
  let bytes=0
  for await(const b of process.stdin){
    bytes+=b.length
    if(bytes>5_350_000)throw Error()
    chunks.push(b)
  }
  const data=JSON.parse(Buffer.concat(chunks).toString())
  chunks.length=0
  if(data.kind==="voice"){
    if(typeof data.audio!=="string"||data.audio.length>5_333_336)throw Error()
    const decoded=Buffer.from(data.audio,"base64")
    if(decoded.toString("base64")!==data.audio)throw Error()
    data.audio=decoded
  }else if(data.audio!==undefined)throw Error()
  const out=await runPorch(data,event=>send({event}))
  send({result:{...out,file:out.file?.toString("base64"),poster:out.poster?.toString("base64")}})
  out.file?.fill(0)
  out.poster?.fill(0)
}
start().catch(err=>{
  send({error:err instanceof Refusal?err.message:"The porch couldn't start or verify that job."})
  process.exitCode=1
})
