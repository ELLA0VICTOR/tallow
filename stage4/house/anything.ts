import type {HouseIO} from "./jobs.ts"
import {priceFor} from "../timeline.ts"

const refusal="I can't do that. This job needs a payment, account or outside action."
const forbidden=/\b(?:pay\w*|buy\w*|charge\w*|purchase\w*|subscribe\w*|transfer\w*|spend\w*|wire|checkout|order|book|donate|send\w*|post\w*|publish\w*|email\w*|message\w*|text someone|dm|notify|tweet|upload\w*|submit\w*|call\w*|share\w*|invite|log ?in|sign ?in|log ?on|impersonate|account\w*|password\w*|credential\w*|token\w*|api key|connect\w*|access\w*|remote\w*|social media|delete|deploy|install|visit|download|fetch|browse)\b|@|:\/\//i
export function assess(request:string,history:Parameters<typeof priceFor>[1]=[]){
  const clean=request.normalize("NFKC").replace(/\p{Cf}/gu,"").replace(/[-_\s]+/g," ").trim()
  if(!clean||clean.length>20000||forbidden.test(clean))return {refused:refusal}
  const kind=clean.length<=280?"small":clean.length<=2500?"medium":"large"
  return {kind,price:priceFor(kind,history),refused:null}
}

// No shell, network, account operations, paths or actions are exposed to this
// model. Its entire output is checked as inert text in the offline worker.
export async function anything(io:HouseIO,request:string){
  const plan=assess(request)
  if(plan.refused||!plan.kind)throw Error(refusal)
  io.event("reading","Reading the agreed request")
  io.event("thinking","Preparing a private file")
  const answer=await io.think('Produce the requested deliverable as plain text only, without tools or outside access. '+
    'Never claim an action was performed remotely. Reply as strict JSON {"state":"done","text":"file contents","missing":""}. '+
    'If only some work is possible, use state "partly", include the useful part and say exactly what is missing in missing. '+
    'If no useful work is possible, use state "refused", empty text and a plain reason in missing. Request: '+JSON.stringify(request))
  io.event("making","Saving the checked text")
  const result=await io.worker("text_file",{answer}) as {ok:boolean,file?:string,state:"done"|"partly"|"refused"}
  if(!result.ok||!result.file)throw Error("I could not verify that file.")
  io.event("checking","Checked the private file and its contents")
  return result
}
