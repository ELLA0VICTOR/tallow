// Recheck the complete local evidence. Only the resulting adjustment data
// crosses into the house. No login, reports or Fly client are sent.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import assert from "node:assert/strict"
import { reconcile, type Run } from "../src/reconcile.ts"
import { statement } from "./receipts.ts"

const ids=process.argv.slice(2)
if(!ids.length || new Set(ids).size!==ids.length) throw Error("Unique batch IDs required")
const adjustments=ids.map(id=>{
  assert.match(id,/^(night|small|large)[0-9]+$/)
  const base="evidence/part-a-"+id
  const run:Run & {gaps:string[]}=JSON.parse(readFileSync(base+".json","utf8"))
  const proof=JSON.parse(readFileSync(base+"-fly.json","utf8"))
  const result=reconcile(run,proof.reports)
  const book=statement(base+".receipts.jsonl").summary()
  assert.deepEqual(book,proof.statement)
  assert.equal(book.pending,0)
  assert.ok(Math.abs(book.charged-result.sum)<1e-10 && Math.abs(result.difference)<=0.0001)
  assert.deepEqual(run.gaps,run.gaps.map((_,i)=>id+"-gap-"+i))
  const items=result.lines.filter(l=>l.index>=0).map(l=>{
    assert.equal(l.name,id+"-"+l.index)
    return {id:l.name,start:l.start,end:l.end,dollars:l.dollars}
  })
  return {id,items,gapIds:run.gaps,measured:result.measured,awake:result.awake}
})
mkdirSync(".local",{recursive:true})
writeFileSync(".local/adjustments.json",JSON.stringify(adjustments),{mode:0o600})
