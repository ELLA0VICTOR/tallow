import saved from '../../../server/saved.json'
import {NextRequest,after} from 'next/server'
import {house} from '../../../server/house'
import {redis,Denied,deny,json,equal,secret,rehearsal,tomorrow,today,idPattern,units} from '../../../server/common'
import {download,sweep,agree,quote,capacity} from '../../../server/porch'
import {refresh,meter} from '../../../server/usage'
import {night,shelf,prices} from '../../../server/rehearsal.json'
export const maxDuration=300
export const dynamic='force-dynamic'
async function handle(req:NextRequest){
 try{
 const path=req.nextUrl.pathname.slice(5),post=req.method==='POST'
 if(post&&req.headers.has('origin')&&req.headers.get('origin')!==req.nextUrl.origin)deny('Wrong origin.',403)
 if(Number(req.headers.get('content-length'))>4200000)deny('Please record up to 4 MB.',413)
 if(process.env.VERCEL_ENV==='preview'){
 if(!post&&path==='night')return json(night)
 if(post||path!=='state')deny('Temporarily unavailable',503)
 const checks=await Promise.allSettled(['HOUSE_URL','PORCH_URL'].map(k=>{
 const u=new URL(secret(k))
 if(!u.hostname.endsWith('.invalid'))throw Error()
 return fetch(u,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(2000)})
 }))
 return json({...saved,shelf,stale:true,unreachable:checks.filter(c=>c.status==='rejected').length,awake:null,porch_open:false,opens_at:null})
 }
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

 const m=await meter()
 const [{open,closure,unavailable},running,extra]=await Promise.all([capacity(req,m),db.get('running'),db.hgetall('shelf')])
 const state={life_cents:m.life,awake:running?'porch':null,at:m.s.at,stale:unavailable,rehearsal:rehearsal(),porch_open:open,closure,opens_at:open||today()>='2027-01-09'?null:tomorrow(),
 house_cents:m.house,visitor_cents:m.visitor,fly_count:{cents:100-m.s.house-m.s.porch,at:m.s.at,partial:m.s.partial},
 prices:Object.fromEntries(Object.entries(prices).map(([k,v])=>[k,v.price])),voices:await db.get('approved-voices')||[],shelf:[...shelf,...Object.values(extra||{})].slice(-12)}
 await db.set('life',m.life);
 return json(state)
 }
 deny('Unavailable.',404)
 }catch(err){return fail(err)}
}
function fail(e:unknown){return e instanceof Denied?json({error:e.message,refused:e.message},e.status):json({error:'The door could not complete that request.'},503)}
export {handle as GET,handle as POST}
