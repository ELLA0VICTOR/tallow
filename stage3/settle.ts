// Local controller only. No Fly login or API access belongs in the guest.
import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { verified, type Report } from "../src/counts.ts"
import { boundary, reconcile, windows, type Run } from "../src/reconcile.ts"
import { recordRun,statement } from "./receipts.ts"

const [path,destination]=process.argv.slice(2)
if(process.platform!=="win32" || !path || !destination) throw Error("Run locally on Windows with input and output paths")
const run=JSON.parse(readFileSync(path,"utf8").replace(/^\uFEFF/,"")) as Run
const requests=[{start:run.start,end:run.end},...windows(run).map(({start,end})=>({start,end}))]
const ledger=path.replace(/\.json$/,".receipts.jsonl")
if(ledger===path) throw Error("Expected JSON")
if(!existsSync(ledger) || statement(ledger).summary().lines<run.jobs.length+1) recordRun(ledger,run)
if(process.argv.includes("--estimate-only")) {
  console.log(JSON.stringify(statement(ledger).summary()))
  process.exit(0)
}
const reports:Report[]=[]
const dir=mkdtempSync(join(tmpdir(),"tallow-settle-"))
const batch=join(dir,"ranges.json")
try {
  for(let i=0;i<requests.length;i+=12){
    const targets=requests.slice(i,i+12)
    const cache=destination+"."+i+".part"
    let data:Report[]
    if(existsSync(cache)){
      data=JSON.parse(readFileSync(cache,"utf8"))
    } else {
      writeFileSync(batch,JSON.stringify(targets))
      let text:string
      try {
        text=execFileSync("powershell.exe",["-NoProfile","-ExecutionPolicy","Bypass","-File","stage1/usage.ps1",
          "-Start",run.start,"-End",run.end,"-View",run.sprite==="tallow-porch"?"porch":"house","-Windows",batch],{encoding:"utf8",timeout:150000,
          windowsHide:true,stdio:["ignore","pipe","ignore"]})
      } catch { throw Error("Usage query failed for batch "+i) }
      data=JSON.parse(text)
    }
    if(data.length!==targets.length) throw Error("Incomplete response")
    for (const [k,target] of targets.entries()) {
      try { verified(data[k],target.start,target.end,run.sprite) } catch {
        try{boundary(run,data[k],target.start,target.end);continue}catch{}
        console.error({index:i+k,partial:data[k]?.partial,rows:data[k]?.usage?.length})
        throw Error("No complete settlement")
      }
    }
    writeFileSync(cache,JSON.stringify(data))
    reports.push(...data)
  }
  const result=reconcile(run,reports)
  const statementResult=recordRun(ledger,run,result)
  if(statementResult.pending || Math.abs(statementResult.charged-result.sum)>1e-10) throw Error("Receipt mismatch")
  writeFileSync(destination,JSON.stringify({reports,result,statement:statementResult},null,2)+"\n")
  for(let i=0;i<requests.length;i+=12) rmSync(destination+"."+i+".part")
  const {lines,...summary}=result
  console.log(JSON.stringify(summary))
} finally {
  rmSync(batch,{force:true})
  rmSync(dir,{recursive:true})
}
