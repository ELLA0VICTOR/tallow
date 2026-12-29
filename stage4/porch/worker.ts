import { readFileSync,writeFileSync } from "node:fs"
import { Refusal } from "./private.ts"
import { normalizeAudio,renderVoice } from "./voice.ts"

const options={mode:0o600,flag:"wx"}
try {
  switch(process.argv[2]) {
    case "normalize":
      writeFileSync("speech.wav",normalizeAudio(readFileSync("source.audio")),options)
      break
    case "render": {
      const words=JSON.parse(readFileSync("words.json","utf8"))
      const {file,check}=renderVoice(readFileSync("speech.wav"),words)
      writeFileSync("voice.mp4",file,options)
      writeFileSync("check.json",JSON.stringify(check),options)
      break
    }
    default: throw new Refusal("That action isn't available.")
  }
} catch(err) {
  const reason=err instanceof Refusal?err.message:"I couldn't make that video."
  writeFileSync("reason.json",JSON.stringify({reason}),options)
  process.exitCode=1
}
