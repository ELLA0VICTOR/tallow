import { test } from "node:test"
import assert from "node:assert/strict"
import { verifyTranscript } from "../stage2/deepgram.ts"

function result() {
  const words = "the train left the station and crossed the river today".split(" ")
    .map((word, i) => ({ word, start: i, end: i + 0.75 }))
  return { metadata: { duration: 10.65 }, results: { channels: [{ alternatives: [{ words }] }] } }
}

test("a timed transcription needs the sample words and valid time bounds", () => {
  assert.deepEqual(verifyTranscript(result()), { seconds: 10.65, words: 10, first: 0, last: 9.75 })
  for (const wrong of [{ word: "bus" }, { start: NaN }, { start: -1 }, { end: 12 }, { end: 0 }]) {
    const sample = result()
    Object.assign(sample.results.channels[0].alternatives[0].words[1], wrong)
    assert.throws(() => verifyTranscript(sample))
  }
  for (const duration of [9, 21, Infinity]) {
    const sample = result()
    sample.metadata.duration = duration
    assert.throws(() => verifyTranscript(sample))
  }
})
