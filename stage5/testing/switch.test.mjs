import assert from 'node:assert/strict'
import test from 'node:test'
import {birth,real,daily,canStart,wake,lifetime,ownerBudget} from '../../web/server/life.ts'
import {Plans} from '../house/store.ts'
import {randomUUID} from 'node:crypto'

test('midnight UTC isolates the rehearsal and balances never replenish',()=>{
 const copy={practice:{house:18,visitor:7},live:{house:0,visitor:0}}
 const wallet=t=>real(t)?copy.live:copy.practice
 const left=t=>lifetime(wallet(t).house,wallet(t).visitor)
 assert.equal(left(birth-60000),75)
 assert.equal(left(birth),100)
 const pending=wallet(birth-60000)
 pending.house+=0.05
 assert.equal(left(birth+60000),100)
 assert.equal(canStart('2026-12-31',birth+60000),false)
 assert.equal(canStart('2026-12-31',birth-60000),false)
 assert.equal(canStart('2027-01-01',birth),true)
 assert.equal(daily(0,'2027-01-01'),53/9)
 assert.equal(daily(51,'2027-01-09'),2)
 copy.live.house=ownerBudget
 copy.live.visitor=53
 assert.equal(left(Date.parse('2027-02-01')),18)
 assert.equal(daily(0,'2027-02-01'),0)
 copy.live.house=47
 assert.equal(left(Date.parse('2027-02-01')),0)
})
test('future plan survives New Year with a separate morning alarm',()=>{
 const p=new Plans(':memory:')
 const start_at=new Date(birth+300000).toISOString()
 const jobs=['clips','bug','brief','watch','watch'].map((kind,i)=>({kind,ask:'Public example',price_cents:[.95,1,.88,.03,.03][i],source:['1','7','https://vercel.com/legal/terms','https://fly.io/hackmas/','https://fly.io/hackmas/'][i]}))
 const id=randomUUID()
 const view=p.add({id,jobs,start_at},birth-60000)
 assert.equal(view.receipt.held,2.89)
 assert.deepEqual(jobs.map((j,i)=>new Date(wake(start_at,i,i===4)).toISOString().slice(0,16)),['00:05','00:09','00:13','00:17','05:05'].map(h=>'2027-01-01T'+h))
 p.db.prepare("UPDATE orders SET state='failed' WHERE id=?").run(id+'-0')
 assert.equal(p.view(id).rows[1].state,'held')
 p.stop(id)
 assert.equal(p.view(id).receipt.held,0)
 p.db.close()
})
