import type {Count, Night} from '../lib/door'

export const priceText=(n:number)=>n.toFixed(2)
export const cost=(n:number)=>n>0 && n<0.00005?'<0.0001':n.toFixed(n<1?4:2)
export const life=(n:number,burning=false)=>n>0&&n<.005?cost(n):n.toFixed(burning?4:2)
export const share=(n:number)=>n>0&&n<.00005?'<0.01%':(n*100).toFixed(n<.01?2:1)+'%'
export const isSettled=(r:Count)=>r.settled===true||/fly|settled/i.test(r.cost_is??'')
export const counted=(r:Count)=>isSettled(r)?"Fly.io's count":"Tallow's count"
export const tall=()=>matchMedia('(max-aspect-ratio:92/100)').matches
export const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
export const pause=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,calm()?0:ms))
export const clock=(v:string|number)=>new Date(v).toLocaleTimeString('en-GB',{timeZone:'Africa/Lagos',hour:'2-digit',minute:'2-digit',second:'2-digit'})
export const dateText=(v:string)=>new Date(v).toLocaleDateString('en-GB',{timeZone:'Africa/Lagos',day:'numeric',month:'long'})
export function duration(seconds:number){
  const s=Math.round(seconds),h=Math.floor(s/3600),m=Math.floor(s%3600/60)
  return [h&&h+'h',m&&m+'m',s%60&&s%60+'s'].filter(Boolean).join(' ')||'0s'
}
export const listSize=(night:Night)=>night.list.length+(night.list.length===1?' job':' jobs')
export const finalNight=(night:Night)=>night.receipt.settled??night.receipt.rows.every(isSettled)
export const morning=(night:Night)=>!night.rehearsal&&dateText(night.started_at)!==dateText(night.ended_at)&&Number(clock(night.ended_at).slice(0,2))<12
export const safeUrl=(url:string|null)=>url && (/^https:\/\//i.test(url)||/^\/[a-zA-Z0-9]/.test(url))?url:undefined
