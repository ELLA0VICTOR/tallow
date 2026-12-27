// Run next to the broker's measurement log. Never persist model outputs.
import { readFileSync, writeFileSync } from "node:fs"
import { cloud } from "./porch.ts"
type Row = {mode:string,id:number,valid:boolean,ms:number,neurons:number,attempts:Array<{model:string}>}
const rows=readFileSync("measurements.jsonl","utf8").trim().split("\n")
  .map(line=>JSON.parse(line) as Row).filter(r=>r.mode==="trial")
const scores=cloud.map(model=>{
  const group=new Map<number,Row>()
  for(const row of rows) if(row.attempts[0]?.model===model) group.set(row.id,row)
  const jobs=[...group.values()]
  const valid=jobs.filter(r=>r.valid)
  return {model,attempted:jobs.length,correct:valid.length,
    meanNeurons:valid.reduce((sum,r)=>sum+r.neurons,0)/Math.max(1,valid.length),
    ms:jobs.reduce((sum,r)=>sum+r.ms,0)}
})
scores.sort((a,b)=>b.correct-a.correct || a.meanNeurons-b.meanNeurons || a.ms-b.ms)
console.log(JSON.stringify({scores}))
if(scores.some(s=>s.attempted!==10)||scores[1].correct===0) throw Error("No verified pair")
writeFileSync("leaders.json",JSON.stringify(scores.slice(0,2).map(s=>s.model)),{mode:0o600})
