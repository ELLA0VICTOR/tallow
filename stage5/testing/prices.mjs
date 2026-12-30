import {readFileSync,writeFileSync} from 'node:fs'
const input=readFileSync('.local/bench5.jsonl','utf8').trim().split('\n').map(l=>JSON.parse(l))
const live=JSON.parse(readFileSync('stage5/testing/live-measured.json','utf8'))
const good=input.filter(r=>r.state==='done'||r.state==='stopped'&&r.name.startsWith('robbery'))
const elapsed=(a)=>a.reduce((sum,r)=>sum+r.metrics.elapsedSeconds,0)/a.length
const book=JSON.parse(readFileSync('web/server/rehearsal.json','utf8'))
for(const k of ['page','voice','robbery']){
 const group=good.filter(r=>r.name.startsWith(k))
 const reserve=Math.max(...group.map(r=>r.metrics.reserve_cents))
 const peak=Math.max(...live.filter(r=>r.kind===k&&r.state!=='failed').map(r=>r.highest_live_cents),...group.map(r=>r.metrics.highest_live_cents))
 if(!group.length||group.some(r=>r.metrics.over||r.metrics.remaining))throw Error('Bad calibration')
 const price=k==='robbery'?.03:Math.ceil((peak+reserve)*130)/100
 console.log(k,group.length,{price,reserve,peak,averageSeconds:elapsed(group),meanCents:group.reduce((a,r)=>a+r.cents,0)/group.length})
 book.prices[k]={price,seconds:Math.ceil(k==='voice'?25.623:k==='page'?elapsed(group)+5:elapsed(group))}
 if(k==='voice'){
   const records=JSON.parse(readFileSync('.local/demo5/fixtures.json','utf8')).records
   book.prices.voice.bands=[8,16,20,25,32,40].map(until=>{
     const values=input.filter(r=>records.some(f=>f.id===r.name&&f.seconds<=until)).map(r=>r.metrics.highest_live_cents)
     values.push(...live.filter(r=>r.kind==='voice'&&r.seconds<=until).map(r=>r.highest_live_cents))
     return {until,price:Math.ceil((Math.max(...values)+reserve)*130)/100}
   })
 }
}
writeFileSync('web/server/rehearsal.json',JSON.stringify(book,null,2)+'\n')
writeFileSync('stage5/testing/measured.json',JSON.stringify(input.map(({name,state,metrics,from,to})=>({name,state,metrics,from,to})),null,2)+'\n')
