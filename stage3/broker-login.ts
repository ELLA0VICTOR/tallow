// Run under the house broker identity only, one process at a time.
// Only a sealed, short-lived device code and fixed status words leave this process.
import { spawn } from "node:child_process"
import { createInterface } from "node:readline"
import { publicEncrypt } from "node:crypto"
import { existsSync,statSync,chmodSync } from "node:fs"

const home = process.env.HOME!
const login=process.argv[2]!=="verify"
const replace=login&&process.argv[3]==="switch"
if (home!=="/opt/tallow/identity" || process.getuid?.()!==statSync(home).uid || !process.getuid?.() ||
    (statSync(home).mode & 0o777)!==0o700 || (!login||replace)!==existsSync(home+"/auth.json")) throw Error("Wrong identity")
if(replace){
  const st=statSync(home+"/auth.json")
  if(!st.isFile()||st.uid!==process.getuid?.()||(st.mode & 0o777)!==0o600)throw Error("Wrong identity")
}
const server = spawn("/opt/s2-default/bin/codex", [
  "app-server", "--stdio", "-c", 'cli_auth_credentials_store="file"',
  "-c", 'forced_login_method="chatgpt"', "-c", "analytics.enabled=false"
], { cwd: home, env: {
  HOME: home, CODEX_HOME: home, TMPDIR: home, RUST_LOG: "off",
  PATH: "/opt/tallow/bin:/usr/local/bin:/usr/bin:/bin", LANG: "C.UTF-8"
}, stdio: ["pipe", "pipe", "ignore"] })

const stream = createInterface({ input: server.stdout })
function send(method: string, params: object, id?: number) {
  server.stdin.write(JSON.stringify({ method, params, id }) + "\n")
}
let done = false
function finish(state: string) {
  if (done) return
  done = true
  if(state==="chatgpt-approved" || state==="answer-42") {
    const path=home+"/auth.json"
    chmodSync(path,0o600)
    const st=statSync(path)
    if(!st.isFile() || st.uid!==process.getuid?.() || (st.mode & 0o777)!==0o600) state="invalid-response"
  }
  console.log(state)
  process.exitCode = (state === "answer-42" || state==="chatgpt-approved") ? 0 : 1
  server.stdin.end()
  server.kill()
  clearInterval(heartbeat)
  clearTimeout(deadline)
}
const heartbeat = setInterval(() => console.log("waiting"), 12000)
const deadline = setTimeout(() => finish("expired"), 480000)
server.on("error", () => finish("server-unavailable"))
server.on("exit", () => finish("server-exited"))
server.stdin.on("error", () => finish("closed"))
let answer = false
let device = ""
stream.on("line", line => {
  if (done) return
  try {
    const msg = JSON.parse(line)
    const { method, id, params, result } = msg
    if (msg.error) {
      const step = [1,2,3,4,5].includes(id) ? id : 0
      return finish("rpc-error-" + step)
    }
    if (id === 1 && result) {
      send("initialized", {})
      if(!login) send("account/read",{refreshToken:false},3)
      else send("account/login/start", { type: "chatgptDeviceCode" }, 2)
    } else if (id === 2 && result) {
      if (result.verificationUrl !== "https://auth.openai.com/codex/device" ||
        !/^[A-Z0-9-]{6,20}$/.test(result.userCode)) return finish("unexpected-login")
      device = result.loginId
      const key = { key: Buffer.from(process.argv[2], "base64"), type: "spki" as const,
        format: "der" as const, oaepHash: "sha256" }
      console.log("device " + publicEncrypt(key, Buffer.from(result.userCode)).toString("base64"))
    } else if (method === "account/login/completed" && params.loginId === device) {
      if (!params.success) return finish("approval-failed")
      send("account/read", { refreshToken: false }, 3)
    } else if (id === 3 && result) {
      if (result.account?.type !== "chatgpt") return finish("no-chatgpt-session")
      if(login) return finish("chatgpt-approved")
      send("thread/start", { ephemeral: true, cwd: home, sandbox: "read-only",
        approvalPolicy: "never", developerInstructions: "Respond with the number only. Use no tools." }, 4)
    } else if (id === 4 && result) {
      send("turn/start", { threadId: result.thread.id, input: [
        { type: "text", text: "What is 17 plus 25? Reply with just the number." }
      ] }, 5)
    } else if (method === "item/completed" && params.item.type === "agentMessage") {
      answer = params.item.text.trim() === "42"
    } else if (method === "turn/completed") {
      finish(answer && params.turn.status === "completed" ? "answer-42" : "turn-failed")
    } else if (method && id !== undefined && id !== null) {
      finish("unexpected-request")
    }
  } catch { finish("invalid-response") }
})
send("initialize", { clientInfo: { name: "tallow", title: "Tallow", version: "0.1.0" } }, 1)
