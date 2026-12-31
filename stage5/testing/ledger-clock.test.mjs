// Run only against a copy in memory. This test never imports live credentials or clients.
import test from 'node:test'
import assert from 'node:assert/strict'
import ts from '../../web/node_modules/typescript/lib/typescript.js'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import * as life from '../../web/server/life.ts'

test('the actual meter reads different ledgers on either side of the boundary',async()=>{
 const records=new Map([['snapshot',{house:17.6816335,porch:6.6825621,at:'2026-12-31T23:52:00.000Z'}]])
 const read=async key=>records.get(key)??null
 const redis=()=>({get:read,hgetall:read})
 let now=life.birth-60000
 const common={redis,rehearsal:()=>!life.real(now),round:n=>Math.round(n*1e7)/1e7}
 const exports={}
 const compiled=ts.transpileModule(readFileSync(new URL('../../web/server/usage.ts',import.meta.url),'utf8'),
   {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
 vm.runInNewContext(compiled,{
   exports,require:id=>{if(id==='./common')return common;if(id==='./life')return life;throw Error(id)},
   Date:class extends Date{static now(){return now}}
 })
 const readLife=async()=> (await exports.meter()).life
 assert.equal(await readLife(),75.406688)
 const old=records.get('snapshot')
 now=life.birth
 assert.equal(await readLife(),100)
 now+=60000
 old.house+=.04
 records.set('unsettled',{late:{live:.04}})
 assert.equal(await readLife(),100)
 records.set('owner-burn',5000000)
 records.set('visitor-burn',2500000)
 assert.equal(await readLife(),99.25)
 records.set('snapshot:real',{house:1,porch:.5,at:new Date(now).toISOString()})
 assert.equal(await readLife(),98.5)
 now=Date.parse('2027-02-01')
 assert.equal(await readLife(),98.5)
})
