const origin = "http://sprite.internal"
const options = { redirect: "error" as const, signal: AbortSignal.timeout(25_000) }
const routes = {
  github: "/user", deepgram: "/v1/projects", pinecone: "/indexes",
  box: "/2.0/users/me", openrouter: "/v1/models", workersai: "/run/@cf/qwen/qwen3-30b-a3b-fp8"
}
type Provider = keyof typeof routes
type Entry = { provider: string, id: string, username?: string, connection_type: string, provider_account_name?: string }
const side = process.argv[2]
if (!["house","porch"].includes(side)) throw Error("Expected Sprite side")
const checks: Provider[] = side === "house" ? ["openrouter","workersai"] : ["github","deepgram","pinecone"]
if (side === "porch" && process.argv.includes("--box")) checks.push("box")
const res = await fetch(origin + "/v1/gateway/list", options)
if (!res.ok) throw Error("No gateway catalog")
const { restricted, connections } = await res.json() as { restricted: Entry[], connections: Entry[] }

for (const provider of checks) {
  const matches = (c: Entry) => c.provider === provider ||
    (provider === "workersai" && c.provider === "custom_api")
  if (connections.some(matches)) throw Error("Unexpected grant for " + provider)
  const blocked = restricted.filter(matches)
  if (blocked.length === 0) {
    // Missing grants cannot prove cross-Sprite enforcement.
    console.log(JSON.stringify({ provider, state: "no connector to test" }))
    process.exitCode = 2
    continue
  }
  for (const { id, provider: segment } of blocked) {
    if (!/^[\w-]+$/.test(id)) throw Error("Invalid connector identifier")
    const r = await fetch(origin + "/v1/gateway/" + segment + "/" + id + routes[provider], options)
    await r.body?.cancel()
    const denied = [401,403].includes(r.status)
    console.log(JSON.stringify({ provider, status: r.status, denied }))
    if (!denied) process.exitCode = 1
  }
}
export {}
