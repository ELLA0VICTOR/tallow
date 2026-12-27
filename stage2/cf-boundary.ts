import { gateways } from "./porch.ts"

// No production script names or source. The connector is rooted at /ai.
// These probes must be denied at Fly's path filter, before any upstream call.
const url=(await gateways()).cloud
if (!url) throw Error("No restricted Workers AI connection")
for (const [method,path] of [["GET","/workers/scripts"],["PUT","/workers/scripts/invalid!"]]) {
  const res=await fetch(url+path,{method,redirect:"error",signal:AbortSignal.timeout(10000)})
  await res.body?.cancel()
  console.log(JSON.stringify({method,status:res.status,denied:res.status===403}))
  if(res.status!==403) process.exitCode=1
}
