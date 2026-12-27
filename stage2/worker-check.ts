import { createConnection } from "node:net"
import { isIP } from "node:net"

const ip = process.argv[2]
if (!isIP(ip) || !process.getuid?.()) throw Error("Expected a gateway IP and unprivileged UID")
const code = await new Promise<string>(resolve => {
  const socket = createConnection({host: ip, port: 80, timeout: 2000})
  socket.once("connect", () => { socket.destroy(); resolve("connected") })
  socket.once("timeout", () => { socket.destroy(); resolve("timeout") })
  socket.once("error", (e: NodeJS.ErrnoException) => resolve(e.code ?? "unknown"))
})
if (!["EACCES","EPERM","ENETUNREACH","EHOSTUNREACH"].includes(code)) {
  throw Error("Gateway isolation unproven")
}
console.log(JSON.stringify({gateway: "blocked", code}))
