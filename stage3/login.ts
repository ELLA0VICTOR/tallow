// Windows front end. Never print the device code or unfiltered CLI output.
import { spawn } from "node:child_process"
import { createInterface } from "node:readline"
import { generateKeyPairSync, privateDecrypt } from "node:crypto"
import { homedir } from "node:os"
import { join } from "node:path"
import { readLimit } from "../stage1/guard.ts"

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 })
const pub = publicKey.export({ type: "spki", format: "der" }).toString("base64")
// Explicit device reapproval in the existing broker home. No backup,
// desktop credentials or second credential file on disk.
const replace=process.argv[2]==="--switch"
const script = [
  "set -eu",
  "umask 077",
  "test ! -L /opt/tallow/identity",
  "install -d -o tallow-broker -g tallow-broker -m 700 /opt/tallow/identity",
  "test ! -L /opt/tallow/identity/auth.json",
  replace?"test -f /opt/tallow/identity/auth.json":"test ! -e /opt/tallow/identity/auth.json",
  "exec flock -n /run/tallow-auth.lock setpriv --reuid=tallow-broker --regid=tallow-broker --clear-groups --no-new-privs env -i HOME=/opt/tallow/identity /opt/tallow/bin/node --experimental-strip-types /opt/tallow/broker-login.ts " + pub + (replace?" switch":"")
].join("\n")
console.log(readLimit("personal", "tallow-house", 100))
const fly = spawn(join(homedir(), ".fly", "bin", "flyctl.exe"), [
  "sprites", "exec", "-o", "personal", "-s", "tallow-house", "--no-port-forward",
  "--no-stdin", "--timeout", "9m", "--file", "stage3/broker-login.ts:/tmp/tallow-codex-probe.ts",
  "--", "sudo", "-n", "bash", "-c",
  "install -m 644 /tmp/tallow-codex-probe.ts /opt/tallow/broker-login.ts && " + script
], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] })
let prompt: ReturnType<typeof spawn> | undefined
let success = false
const lines = createInterface({ input: fly.stdout })
for await (const line of lines) {
  if (line.startsWith("device ")) {
    const code = privateDecrypt({ key: privateKey, oaepHash: "sha256" }, Buffer.from(line.slice(7), "base64"))
    prompt = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", [
      "$code = [Console]::ReadLine()",
      "Add-Type -AssemblyName System.Windows.Forms",
      "Start-Process 'https://auth.openai.com/codex/device'",
      "$form = New-Object System.Windows.Forms.Form",
      "$form.TopMost = $true",
      "[void][System.Windows.Forms.MessageBox]::Show($form, ('Enter this code only at auth.openai.com/codex/device for Tallow on tallow-house.' + [Environment]::NewLine + $code), 'Tallow | Codex sign-in')"
    ].join("; ")], { windowsHide: true, stdio: ["pipe", "ignore", "ignore"] })
    prompt.stdin!.end(Buffer.concat([code, Buffer.from("\n")]))
    code.fill(0)
    console.log("Windows prompt started")
  } else if (/^(chatgpt-approved|answer-42|rpc-error-[0-5]|unexpected-login|approval-failed|turn-failed|expired|server-exited|no-chatgpt-session|server-unavailable|unexpected-request|closed|invalid-response|credential-file-detected)$/.test(line)) {
    console.log(line)
    if (line === "chatgpt-approved") success = true
    prompt?.kill()
  }
}
prompt?.kill()
process.exitCode = success ? 0 : 1
