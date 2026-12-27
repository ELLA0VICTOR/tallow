import { readFileSync } from "node:fs"

type Word = { word: string, start: number, end: number }
type Result = {
  metadata: { duration: number }
  results: { channels: Array<{ alternatives: Array<{ words: Word[] }> }> }
}

export function verifyTranscript(result: Result) {
  const seconds = result.metadata.duration
  const words = result.results.channels[0].alternatives[0].words
  if (!Number.isFinite(seconds) || seconds < 10 || seconds > 20 || words.length < 10) {
    throw Error("Unexpected transcription length")
  }
  let last = 0
  for (const { word, start, end } of words) {
    if (!word.trim() || !Number.isFinite(start) || !Number.isFinite(end) ||
        start < last || start < 0 || end <= start || end > seconds + 0.25) {
      throw Error("Invalid word timing")
    }
    last = start
  }
  const text = words.map(w => w.word.toLowerCase()).join(" ")
  for (const expected of ["train", "station", "river"]) {
    if (!text.split(" ").includes(expected)) throw Error("Missing sample word")
  }
  return { seconds, words: words.length, first: words[0].start, last: words.at(-1)!.end }
}

async function testSpeech() {
  const origin = "http://sprite.internal"
  const data = readFileSync("/tmp/tallow-speech.wav")
  if (data.length > 32_000_000 || data.toString("ascii", 0, 4) !== "RIFF" ||
      data.toString("ascii", 8, 12) !== "WAVE") throw Error("Invalid WAV")
  const catalog = await fetch(origin + "/v1/gateway/list?provider=deepgram",
    { signal: AbortSignal.timeout(10_000), redirect: "error" })
  if (!catalog.ok) throw Error("No connector catalog")
  const { connections } = await catalog.json() as {
    connections: Array<{ provider: string, gateway_base_url: string }>
  }
  const list = connections.filter(c => c.provider === "deepgram")
  if (list.length !== 1) throw Error("Expected one Deepgram connection")
  const url = new URL(list[0].gateway_base_url)
  if (url.origin !== origin || !url.pathname.startsWith("/v1/gateway/deepgram/") ||
      url.username || url.password || url.search || url.hash) throw Error("Invalid gateway")
  const response = await fetch(url.href.replace(/\/$/, "") + "/v1/listen?model=nova-3&language=en", {
    method: "POST", headers: { "content-type": "audio/wav" }, body: data,
    signal: AbortSignal.timeout(90_000), redirect: "error"
  })
  if (!response.ok) throw Error("Deepgram returned HTTP " + response.status)
  const report = verifyTranscript(await response.json() as Result)
  console.log(JSON.stringify({ service: "deepgram", status: response.status, ...report }))
}

if (process.argv[2] === "--sample") {
  testSpeech().catch((err: unknown) => {
    const reason = err instanceof Error && /^(Unexpected transcription length|Invalid word timing|Missing sample word|Invalid WAV|No connector catalog|Expected one Deepgram connection|Invalid gateway|Deepgram returned HTTP \d+)$/.test(err.message) ? err.message : "Speech test failed"
    console.error(reason)
    process.exitCode = 1
  })
}
