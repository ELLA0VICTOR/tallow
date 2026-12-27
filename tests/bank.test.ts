import test from "node:test"
import assert from "node:assert/strict"
import { Bank } from "../src/bank.ts"
import { quote,validate } from "../src/price.ts"
import { cap,total } from "../src/counts.ts"
import { mkdtempSync,rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

test("price uses the table until five samples and rounds up after margin",()=>{
  assert.equal(quote("clips",2).price,8_000_000)
  assert.equal(quote("clips",2,[3,7,9,90,200000]).price,700000)
  for(const n of [-1,0,0.5,1e20,NaN,Infinity,"200000"]) assert.throws(()=>validate(n as number))
})
test("a whole list is held or refused and an open job survives a crash at full price",()=>{
  const bank=new Bank(":memory:",600000)
  const offer={id:"1",kind:"sample",price:300000}
  assert.throws(()=>bank.agree([offer,offer],600000))
  assert.equal(bank.balance().held,0)
  bank.agree([offer,{...offer,id:"2"}],600000)
  assert.throws(()=>bank.agree([{...offer,id:"3"}],300000))
  bank.open("1",300000,"start")
  assert.throws(()=>bank.open("2",300000,"start"))
  bank.recover("idle",1)
  assert.equal(bank.order("1")?.state,"lost")
  assert.equal(bank.balance().spent,300000)
  assert.equal(bank.balance().remaining,0)
  bank.db.close()
})
test("provider charge above the ceiling still burns life exactly once",()=>{
  const bank=new Bank(":memory:")
  bank.agree([{id:"1",kind:"slow",price:200000}],200000)
  bank.open("1",200000,"a")
  bank.close("1","stopped",0.00018,"b",0)
  bank.idle("awake",0.00002,0)
  const settle=()=>bank.settle([{id:"1",start:"a",end:"b",dollars:0.00025}],["awake"],0.00001,0.00026)
  assert.equal(settle().spent,260000)
  const rows=bank.db.prepare("SELECT line FROM journal").all().map(r=>JSON.parse(String(r.line)))
  assert.equal(rows.find(r=>r.name==="my miscount").charge,50000)
  assert.equal(rows.find(r=>r.id==="1"&&r.source!=="estimated").charge,200000)
  assert.throws(settle)
  assert.equal(bank.balance().spent,260000)
  const split=cap({cpu:1,memory:1,disk:1,storage:1},3)
  assert.equal(total(split.charge),3)
  assert.equal(total(split.over),1)
  bank.db.close()
})

test("idle loss survives reopening and a reboot charges the last minute only once",t=>{
  const dir=mkdtempSync(join(tmpdir(),"tallow-bank-"))
  t.after(()=>rmSync(dir,{force:true,recursive:true}))
  const path=join(dir,"ledger.sqlite")
  const bank=new Bank(path)
  bank.idle("first",0.00001,123)
  bank.db.exec("UPDATE budget SET boot='previous-boot'")
  const previous=bank.balance().spent
  bank.db.close()
  const reopened=new Bank(path)
  const charged=reopened.recover("recovered",0)
  assert.equal(charged.after.spent-previous,60*123)
  assert.deepEqual(reopened.recover("again",0).after,charged.after)
  const out=join(dir,"book.jsonl")
  const original=reopened.sync(out)
  assert.equal(original.lines,2)
  assert.deepEqual(reopened.sync(out),original)
  reopened.db.close()
})

test("the other Sprite and the final reserve reduce what can be promised",()=>{
  const bank=new Bank(":memory:")
  const offers=[{id:"x",kind:"sample",price:300000}]
  assert.throws(()=>bank.agree(offers,300000,899900000))
  const accepted=bank.agree(offers,300000,899700000)
  assert.equal(accepted.remaining,0)
  assert.equal(accepted.life-accepted.held,100000000)
  bank.db.close()
})
