import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {randomUUID,randomBytes} from 'node:crypto'
import ts from '../../web/node_modules/typescript/lib/typescript.js'

function moduleAt(path,deps={}){
  const source=readFileSync(new URL('../../web/'+path,import.meta.url),'utf8')
  const compiled=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
  const exports={}
  vm.runInNewContext(compiled,{exports,Date:class extends Date{static now(){return Date.parse('2027-01-02T12:00Z')}},
    require:id=>{if(!(id in deps))throw Error('Unexpected dependency '+id);return deps[id]}})
  return exports
}
const quota=moduleAt('lib/quota.ts')
const life=moduleAt('server/life.ts')
const day='2027-01-02'
const jobs=new Map()
let reserved=1,starts=0
const db={get:k=>jobs.get(k),set:(k,v)=>jobs.set(k,v),mget:(...keys)=>keys.map(k=>jobs.get(k)??null),eval:()=>reserved}
const api=moduleAt('server/porch.ts',{
 'node:crypto':{randomUUID,randomBytes},'../lib/quota':quota,'./life':life,
 'next/server':{after:()=>starts++},'@vercel/blob':{},'./preflight':{},
 './rehearsal.json':{prices:{robbery:{price:.03}}},
 './usage':{meter:async()=>({visitor:0,life:100})},
 './common':{redis:()=>db,address:()=> 'network',digest:x=>x,units:n=>Math.round(n*1e7),
 today:()=>day,rehearsal:()=>false,throttle:async()=>{},json:data=>({...data,headers:{set(){}}}),
 deny:(message,status)=>{throw Object.assign(Error(message),{status})}}
})
const req=(browser,id)=>({cookies:{get:()=>({value:browser})},headers:{get:()=>null},json:async()=>({kind:'robbery',quote_id:id})})
const refused=reason=>e=>e.status===429&&e.message===quota.closed[reason]
test('browser, shared network, daily and last-slot refusals',async()=>{
 jobs.set('enabled-porch',1)
 jobs.set('sessions:'+day+'one',3)
 jobs.set('ip:network',3)
 await assert.rejects(api.quote(req('one')),refused('browser'))
 const next=await api.quote(req('two'))
 await api.agree(req('two',next.quote_id))
 assert.equal(starts,1)
 const last=await api.quote(req('three'))
 jobs.set('ip:network',12)
 await assert.rejects(api.quote(req('four')),refused('network'))
 await assert.rejects(api.agree(req('three',last.quote_id)),refused('network'))
 jobs.set('ip:network',11)
 jobs.set('jobs:'+day,80)
 await assert.rejects(api.quote(req('four')),refused('day'))
 jobs.set('jobs:'+day,79)
 for(const [n,reason] of [[-3,'browser'],[-4,'network'],[-1,'day']]){
   reserved=n
   await assert.rejects(api.agree(req('three',last.quote_id)),refused(reason))
 }
 assert.equal(starts,1)
})
