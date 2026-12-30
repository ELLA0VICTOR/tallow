import {Redis} from '@upstash/redis'
import {randomUUID,createHmac,sign,createPrivateKey,timingSafeEqual} from 'node:crypto'
import {NextRequest} from 'next/server'
export function secret(key:string){
 const v=process.env[key]
 if(!v)throw Error('Server settings incomplete')
 return v
}
export function redis(){return new Redis({url:secret('KV_REST_API_URL'),token:secret('KV_REST_API_TOKEN'),retry:false})}
export const DAY=86400000
export const units=(c:number)=>Math.round(c*1e7)
export const cents=(u:number)=>u/1e7
export const round=(n:number)=>cents(units(n))
export const today=()=>new Date().toISOString().slice(0,10)
export const tomorrow=()=>new Date(Date.parse(today())+DAY).toISOString()
export const rehearsal=()=>today()<'2027-01-01'
export const idPattern=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
export const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
export class Denied extends Error{constructor(message:string,public status=400){super(message)}}
export function deny(why:string,code=400):never{throw new Denied(why,code)}
export function digest(v:string){return createHmac('sha256',secret('COOKIE_SALT')).update(v).digest('hex')}
export function equal(a:string,b:string){return a.length===b.length && Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b))}
export function address(req:NextRequest){
 const ip=req.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim()||req.headers.get('x-real-ip')||'local'
 return digest('ip:'+today()+':'+ip)
}
export async function throttle(req:NextRequest,group:string,max:number){
 const key='r:'+group+':'+address(req)
 const count=await redis().eval<(string|number)[],number>("local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],60) end; return n",[key],[])
 if(count>max)deny('Please wait a minute before trying again.',429)
}
export function signed(role:'HOUSE'|'PORCH',path:string,data?:object){
 const url=new URL(path,secret(role+'_URL'))
 if(url.protocol!=='https:'||url.origin!==new URL(secret(role+'_URL')).origin)throw Error('invalid service')
 const body=data===undefined?undefined:JSON.stringify(data)
 const stamp=String(Date.now()),nonce=randomUUID(),method=body===undefined?'GET':'POST'
 const privateKey=createPrivateKey({key:Buffer.from(secret('DOOR_SIGNING'),'base64'),format:'der',type:'pkcs8'})
 const signature=sign(null,Buffer.from([method,path,stamp,nonce,body||''].join('\n')),privateKey).toString('base64url')
 return fetch(url,{body,method,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(165000),headers:{
 'Content-Type':'application/json',Authorization:'Bearer '+secret(role+'_TOKEN'),'x-stamp':stamp,'x-nonce':nonce,'x-signature':signature}})
}
export async function fly(path:string,role:'HOUSE'|'USAGE',method='GET',data?:unknown){
 const r=await fetch('https://api.sprites.dev/v1/'+path,{method,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000),
 headers:{'Content-Type':'application/json','Sprites-Api-Version':'2026-12-01',Authorization:'Bearer '+secret(role+'_TOKEN')},body:data?JSON.stringify(data):undefined})
 if(method==='DELETE' && (r.ok||r.status===404))return null
 if(!r.ok)throw Error('Fly status '+r.status)
 return r.json()
}
