// Read exactly one public repository from the connected user's public list.
const origin = "http://sprite.internal"
const options = { redirect: "error" as const, signal: AbortSignal.timeout(15_000) }
const catalog = await fetch(origin + "/v1/gateway/list?provider=github", options)
if (!catalog.ok) throw Error("Cannot read GitHub connector")
const { connections } = await catalog.json() as { connections: Array<{
  provider: string, gateway_base_url: string, username?: string, provider_account_name?: string
}> }
const github = connections.filter(c => c.provider === "github")
if (github.length !== 1) throw Error("Expected a single GitHub connector")
const [connection] = github
const gateway = new URL(connection.gateway_base_url)
if (gateway.origin !== origin || !gateway.pathname.startsWith("/v1/gateway/github/") ||
    gateway.search || gateway.hash || gateway.username || gateway.password) throw Error("Unexpected gateway")
const owner = connection.provider_account_name || connection.username
if (!owner || !/^[A-Za-z0-9-]{1,39}$/.test(owner)) throw Error("Missing GitHub login")
const response = await fetch(gateway.href.replace(/\/$/, "") +
  "/users/" + owner + "/repos?type=owner&per_page=1&sort=updated", options)
if (!response.ok) throw Error("Public repository request failed, HTTP " + response.status)
const rows = await response.json() as Array<{
  private: boolean, owner: { login: string }, name: string, default_branch: string
}>
if (rows.length !== 1 || rows[0].private !== false ||
    rows[0].owner.login.toLowerCase() !== owner.toLowerCase() ||
    !/^[\w.-]+$/.test(rows[0].name) || !rows[0].default_branch) throw Error("Unexpected GitHub repository")
console.log(JSON.stringify({ service: "github", status: response.status,
  repository: rows[0].name, public: true, ownerMatched: true }))
export {}
