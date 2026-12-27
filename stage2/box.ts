import { houseGateway, namedAction } from "./broker.ts"
import { writeFileSync, existsSync, readFileSync } from "node:fs"

async function test() {
  const base=await houseGateway("box")
  const path="box-check.json"
  const state:{folder?:string,file?:string}=existsSync(path)?JSON.parse(readFileSync(path,"utf8")):{}
  const save=()=>writeFileSync(path,JSON.stringify(state),{mode:0o600})
  const bytes=Buffer.from("Tallow connector rehearsal.\n")
  if(!state.folder){
    const r=await fetch(base+"/2.0/folders",{method:"POST",redirect:"error",signal:AbortSignal.timeout(20000),
      headers:{"content-type":"application/json"},body:JSON.stringify({name:"Tallow test",parent:{id:"0"}})})
    console.log("Folder HTTP",r.status)
    if(!r.ok) throw Error("folder")
    state.folder=(await r.json() as {id:string}).id
    save()
  }
  if(!state.folder || !/^\d+$/.test(state.folder)) throw Error("folder")
  if(!state.file){
    const run=namedAction({action:"boxUpload",folder:state.folder,name:"tallow-test.txt",file:new Blob([bytes])})
    const upload=await run("boxUpload\n")
    state.file=(upload.result as {id:string}).id
    save()
  }
  if(!state.file || !/^\d+$/.test(state.file)) throw Error("file")
  console.log("Upload confirmed")
  const r=await fetch(base+"/2.0/files/"+state.file+"/content",{redirect:"error",signal:AbortSignal.timeout(20000)})
  console.log("Download HTTP",r.status)
  if(!r.ok || !Buffer.from(await r.arrayBuffer()).equals(bytes)) throw Error("download")
  console.log(JSON.stringify({folder:"Tallow test",matched:true,bytes:bytes.length}))
}
test().catch(()=>{console.error("Box check incomplete");process.exitCode=1})
