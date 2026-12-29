import { accessSync,constants } from "node:fs"
import { join } from "node:path"
import { page } from "./page.ts"
import { Refusal } from "./private.ts"
import { transcribe } from "./speech.ts"

const ledger="/opt/tallow/porch-data/limits.db"
const forbidden="That action isn't available on the porch."
const routes={github:"/user",box:"/2.0/users/me",pinecone:"/indexes"}
type Connection={provider:string,id:string}
type Probe={provider:string,status:number|null,denied:boolean,via:string}

export class Forbidden extends Refusal {
  status=403
  constructor() {super(forbidden)}
}

function unreadable(path:string) {
  try { accessSync(path,constants.R_OK); return false }
  catch(e) { return ["ENOENT","EACCES","EPERM"].includes((e as NodeJS.ErrnoException).code??"") }
}

async function isolation(){
  const checks:Probe[]=[]
  const origin="http://sprite.internal/v1/gateway/"
  const options={redirect:"error" as const,signal:AbortSignal.timeout(25_000)}
  const result=await fetch(origin+"list",options)
  if(!result.ok) throw new Refusal("I couldn't check connector permissions.")
  const {connections,restricted}=await result.json() as {connections:Connection[],restricted:Connection[]}
  for(const [provider,route] of Object.entries(routes)) {
    const blocks=restricted.filter(item=>item.provider===provider)
    if(!blocks.length||connections.some(item=>item.provider===provider)){
      checks.push({provider,status:null,denied:false,via:"catalog"})
      continue
    }
    for(const {id} of blocks) {
      if(!/^[\w-]+$/.test(id)) throw new Refusal("I couldn't check connector permissions.")
      const response=await fetch(origin+provider+"/"+id+route,options)
      await response.body?.cancel()
      checks.push({provider,status:response.status,denied:response.status===403,via:"gateway"})
    }
  }
  // Codex is the house's local CLI fallback, so it has no gateway to probe.
  // Check the actual dispatch rejection plus the known sign-in locations
  // without reading file contents, invoking the CLI or printing the environment.
  const files=["/opt/tallow/identity/auth.json", "/home/sprite/.codex/auth.json"]
  if(process.env.HOME) files.push(join(process.env.HOME,".codex/auth.json"))
  if(process.env.CODEX_HOME) files.push(join(process.env.CODEX_HOME,"auth.json"))
  const noCredential=files.every(unreadable) &&
    !Object.keys(process.env).some(name=>/^(?:CODEX|OPENAI|CHATGPT)_.*(?:KEY|TOKEN|AUTH)/i.test(name)) &&
    !connections.some(item=>/codex|openai|chatgpt/i.test(item.provider))
  let status:number|null=null
  try { await dispatch("codex",{}) }
  catch(err) { if(err instanceof Forbidden) status=err.status }
  checks.push({provider:"codex",status,denied:status===403&&noCredential,via:"broker"})
  return {checks,noCredential,passed:checks.every(test=>test.denied)}
}

// Only the parent supervisor chooses an action and its arguments. The CLI
// wrapping this module must never relay arbitrary worker-supplied payloads.
export async function dispatch(action:string,data:unknown):Promise<unknown> {
  try {
    if(!data || typeof data!=="object" || Array.isArray(data)) throw new Forbidden()
    const keys=Object.keys(data)
    if(action==="isolation"&&!keys.length) return await isolation()
    if(keys.length!==1) throw new Forbidden()
    if(action==="speech" && "base64" in data && keys[0]==="base64" && typeof data.base64==="string"){
      if(data.base64.length>1_706_728) throw new Refusal("Please record 40 seconds or less.")
      const wav=Buffer.from(data.base64,"base64")
      if(wav.toString("base64")!==data.base64) throw new Refusal("I couldn't read that sound file.")
      return await transcribe(wav,"deepgram",ledger)
    }
    if(action==="page" && "url" in data && keys[0]==="url" && typeof data.url==="string"){
      const {file,check}=await page(data.url,ledger)
      return {base64:file.toString("base64"),check}
    }
    throw new Forbidden()
  } catch(err) {
    if(err instanceof Refusal) throw err
    throw new Refusal("I couldn't complete that request.")
  }
}
