import { readFileSync } from "node:fs"
import { createHash } from "node:crypto"
import assert from "node:assert/strict"
import { Allowance, askFreeModel, cloud, gateways, transport } from "../stage2/porch.ts"
const pages=JSON.parse(readFileSync("../.local/pages.json","utf8"))
assert.equal(pages.length,5)
const ledger=new Allowance("limits.db")
const send=transport(await gateways())
for(const {url,text,words,sha256} of pages) {
  assert.equal(createHash("sha256").update(text).digest("hex"),sha256)
  assert.ok(words===text.split(/\s+/).length && words>=800 && words<=3000)
  const result=await askFreeModel({task:{kind:"page",text,full:true},used:0,retried:false,computerDollars:0},[cloud[1],cloud[2]],ledger,send)
  const matches=result.answer?.map(quote=>{
    const index=text.indexOf(quote)
    assert.ok(index>=0)
    return {index,length:quote.length,digest:createHash("sha256").update(quote).digest("hex")}
  })
  console.log(JSON.stringify({url,words,sha256,attempts:result.attempts,matches,totals:ledger.totals(Date.now())}))
}
ledger.db.close()
