import { gateways } from "../../stage2/porch.ts"
import { Refusal } from "./private.ts"
import { duration,timedWords,type Word } from "./voice.ts"

const unavailable="The speech service is unavailable. Please try again later."
type SpeechResponse={results?:{channels?:{alternatives?:{words?:Word[],transcript?:string}[]}[]}}

// Invoked only by the supervisor with the normalised WAV. Deepgram must have
// verified free credit. A service failure never sends audio anywhere else.
export async function transcribe(wav:Buffer,provider:"deepgram",_ledgerPath?:string):Promise<Word[]> {
  const seconds=duration(wav)
  if(provider!=="deepgram") throw new Refusal(unavailable)
  try {
    const {deepgram}=await gateways()
    if(!deepgram) throw new Refusal(unavailable)
    for(const model of ["nova-3","nova-2"]){
    const endpoint=deepgram+"/v1/listen?model="+model+"&language=en&mip_opt_out=true"
    const response=await fetch(endpoint,{method:"POST",redirect:"error",signal:AbortSignal.timeout(22_000),
      body:new Uint8Array(wav),headers:{"content-type":"audio/wav"}})
    if(!response.ok) {
      await response.body?.cancel()
      throw new Refusal(unavailable)
    }
    const result=await response.json() as SpeechResponse
    const first=result?.results?.channels?.[0]?.alternatives?.[0]
    let words:Word[]
    try{words=timedWords(first?.words??[],seconds)}catch(err){
      if(model==="nova-3" && first?.words?.length)continue
      throw err
    }
    if(!first?.transcript || words.map(w=>w.word).join(" ")!==first.transcript.trim().replace(/\s+/gu," "))
      continue
    return words
    }
    throw new Refusal("I couldn't find a time for every word.")
  } catch(err) {
    if(err instanceof Refusal) throw err
    throw new Refusal(unavailable)
  }
}
