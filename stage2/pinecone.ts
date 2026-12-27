import { setTimeout as wait } from "node:timers/promises"

// Local word counts give the test reproducible vectors without paid inference.
const terms = ["recording", "video", "clips", "invoice", "receipt", "total", "garden", "spring", "flowers"]
export const samples = [
  { id: "video", text: "Cut the video recording into short clips." },
  { id: "paper", text: "Check the invoice total against the receipt." },
  { id: "garden", text: "The garden fills with flowers in spring." }
]

export function vector(text: string) {
  const tokens = text.toLowerCase().match(/[a-z]+/g) ?? []
  return terms.map(term => tokens.filter(token => token === term).length)
}

const name = "tallow-stage2-check"
const namespace = "connector-test"
const index = "/indexes/" + name

async function testIndex() {
  const origin = "http://sprite.internal"
  const catalog = await fetch(origin + "/v1/gateway/list?provider=pinecone",
    { redirect: "error", signal: AbortSignal.timeout(10_000) })
  if (!catalog.ok) throw Error("catalog")
  const { connections } = await catalog.json() as {
    connections: Array<{ provider: string, gateway_base_url: string }>
  }
  const list = connections.filter(c => c.provider === "pinecone")
  if (list.length !== 1) throw Error("connector-count")
  const url = new URL(list[0].gateway_base_url)
  if (url.origin !== origin || !url.pathname.startsWith("/v1/gateway/pinecone/") ||
      url.username || url.password || url.search || url.hash) throw Error("gateway")

  async function request<T>(path: string, payload?: object): Promise<T> {
    const res = await fetch(url.href.replace(/\/$/, "") + path, {
      method: payload ? "POST" : "GET", redirect: "error",
      headers: { "content-type": "application/json", "X-Pinecone-Api-Version": "2025-10" },
      body: payload ? JSON.stringify(payload) : undefined,
      signal: AbortSignal.timeout(25_000)
    })
    console.log(JSON.stringify({path, status: res.status}))
    if (!res.ok) throw Error("http")
    return await res.json() as T
  }

  const existing = await request<{ indexes: Array<{ name: string }> }>("/indexes")
  if (existing.indexes.some(i => i.name === name)) throw Error("already-exists")
  await request("/indexes", { name, dimension: terms.length, metric: "cosine",
    spec: { serverless: { cloud: "aws", region: "us-east-1" } } })
  let ready = false
  for (let n = 0; n < 15 && !ready; n++) {
    await wait(2500)
    const details = await request<{ name: string, dimension: number, status: { ready: boolean } }>(index)
    if (details.name !== name || details.dimension !== terms.length) throw Error("index-mismatch")
    ready = details.status.ready
  }
  if (!ready) throw Error("not-ready")
  const write = await request<{ upsertedCount: number }>(index + "/vectors/upsert",
    { namespace, vectors: samples.map(({ id, text }) => ({ id, values: vector(text), metadata: { text } })) })
  if (write.upsertedCount !== samples.length) throw Error("write-count")
  for (let n = 0; n < 6; n++) {
    await wait(2000)
    const { matches } = await request<{ matches: Array<{ id: string, metadata: { text: string } }> }>(
      index + "/query", { namespace, vector: vector("Which receipt confirms the invoice total?"),
        topK: 3, includeMetadata: true })
    if (matches.length < samples.length) continue
    if (matches[0].id !== "paper" || !samples.every(s =>
      matches.some(hit => hit.id === s.id && hit.metadata.text === s.text))) throw Error("wrong-result")
    console.log(JSON.stringify({ service: "pinecone", name, verified: matches.length, top: matches[0].id }))
    return
  }
  throw Error("not-visible")
}

if (process.argv[2] === "--starter-verified") {
  testIndex().catch((err: unknown) => {
    const allowed = ["catalog", "connector-count", "gateway", "http", "already-exists", "index-mismatch",
      "not-ready", "write-count", "wrong-result", "not-visible"]
    console.error(err instanceof Error && allowed.includes(err.message) ? err.message : "Pinecone test failed")
    process.exitCode = 1
  })
}
