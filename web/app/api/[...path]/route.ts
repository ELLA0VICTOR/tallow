import {NextRequest,after} from 'next/server'
import {house} from '../../../server/house'
import {redis,Denied,deny,json,equal,secret,rehearsal,tomorrow,today,idPattern,units} from '../../../server/common'
import {download,sweep,agree,quote,daily} from '../../../server/porch'
import {refresh,meter} from '../../../server/usage'
import {night,shelf,prices} from '../../../server/rehearsal.json'
export const maxDuration=300
export const dynamic='force-dynamic'
async function handle(req:NextRequest){
 try{
 const path=req.nextUrl.pathname.slice(5),post=req.method==='POST'
 if(post&&req.headers.has('origin')&&req.headers.get('origin')!==req.nextUrl.origin)deny('Wrong origin.',403)
 if(Number(req.headers.get('content-length'))>4200000)deny('Please record up to 4 MB.',413)
 const db=redis()
 if(path==='sweep'&&!post){
 if(!equal(req.headers.get('authorization')||'','Bearer '+secret('CRON_SECRET')))deny('Unavailable.',403)
 await sweep();await refresh();return json({ok:true})
 }
 if(path.startsWith('job/')&&!post){
 const id=path.slice(4)
 if(!idPattern.test(id))deny('No job.',404)
 return json(await db.get('job:'+id)||deny('No job.',404))
 }
 after(async()=>{try{if(await redis().set('cleanup',1,{ex:15,nx:true}))await Promise.allSettled([sweep(),refresh()])}catch{}})
 if(path.startsWith('house/'))return house(req,path.slice(6)).catch(fail)
 if(post&&path==='quote')return await quote(req)
 if(post&&path==='agree')return await agree(req)
 if(!post&&path.startsWith('file/'))return await download(path.slice(5))
 if(!post&&path==='night')return json(night)
 if(!post&&path==='state'){
 const cached=await db.get('state')
 if(cached)return json(cached)
 const m=await meter()
 const [enabled,running,amount,n,extra]=await Promise.all([db.get('enabled-porch'),db.get('running'),db.get('amount:'+today()),db.get('jobs:'+today()),db.hgetall('shelf')])
 const open=!!enabled&&rehearsal()&&!m.stale&&m.life>10&&Number(n)<40&&Number(amount)<units(daily(m.visitor))
 const state={life_cents:m.life,awake:running?'porch':null,at:m.s.at,stale:m.stale,rehearsal:rehearsal(),porch_open:open,opens_at:open?null:tomorrow(),
 house_cents:m.house,visitor_cents:m.visitor,fly_count:{cents:100-m.s.house-m.s.porch,at:m.s.at,partial:m.s.partial},
 prices:Object.fromEntries(Object.entries(prices).map(([k,v])=>[k,v.price])),voices:await db.get('approved-voices')||[],shelf:[...shelf,...Object.values(extra||{})].slice(-12)}
 await db.set('life',m.life);await db.set('state',state,{ex:15})
 return json(state)
 }
 deny('Unavailable.',404)
 }catch(err){return fail(err)}
}
function fail(e:unknown){return e instanceof Denied?json({error:e.message,refused:e.message},e.status):json({error:'The door could not complete that request.'},503)}
export {handle as GET,handle as POST}
