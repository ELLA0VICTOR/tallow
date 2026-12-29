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
    const endpoint=deepgram+"/v1/listen?model=nova-3&language=en&mip_opt_out=true"
    const response=await fetch(endpoint,{method:"POST",redirect:"error",signal:AbortSignal.timeout(22_000),
      body:new Uint8Array(wav),headers:{"content-type":"audio/wav"}})
    if(!response.ok) {
      await response.body?.cancel()
      throw new Refusal(unavailable)
    }
    const result=await response.json() as SpeechResponse
    const first=result?.results?.channels?.[0]?.alternatives?.[0]
    const words=timedWords(first?.words??[],seconds)
    if(!first?.transcript || words.map(w=>w.word).join(" ")!==first.transcript.trim().replace(/\s+/gu," "))
      throw new Refusal("I couldn't find a time for every word.")
    return words
  } catch(err) {
    if(err instanceof Refusal) throw err
    throw new Refusal(unavailable)
  }
}
