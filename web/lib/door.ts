export type Action = 'voice' | 'page' | 'robbery'
export type Kind = 'film' | 'bugfix' | 'papers' | 'letter' | 'watch' | 'robbery'
export interface Count { cost_is?: string; settled?: boolean }
export interface ObjectOnShelf extends Count {
  id:string; kind:Kind; by:'victor'|'visitor'; title:string; cents:number; life_after:number
  finished_at:string; check:string; public_url:string|null; links?:string[]; note?:string
}
export interface State {
  at:string; life_cents:number; awake:'house'|'porch'|null
  fly_count:{cents:number;at:string}|null; porch_open:boolean; closure?:import('./quota').Closure|null; opens_at:string|null
  shelf:ObjectOnShelf[]; prices:Partial<Record<Action|'brief'|'bug'|'paperwork'|'watch'|'clips',number>>
  rehearsal:boolean; stale:boolean; out_at?:string; house_cents?:number; visitor_cents?:number
  voices?:{url:string;seconds:number}[]
}
export interface Quote {
  quote_id:string; price_cents:number; share_of_life:number; usual_seconds:number|null; refused:string|null; kind?:string
}
export interface Step {
  t_ms:number; type:'woke'|'reading'|'listening'|'thinking'|'making'|'checking'|'sealed'|'stopped'|'failed'|'asleep'
  say:string; cents:number
}
export interface Receipt extends Count {made_at?:string;price:number;cost:number;check:string;seconds:number}
export interface Result {file_url:string|null; preview_url:string|null; receipt:Receipt}
export interface Job {state:string;cents_live:number;events:Step[];result:Result|null;reason?:string}
export interface Night {
  start_life:number; started_at:string; ended_at:string; rehearsal?:boolean
  list:{id:string;kind:Kind;ask:string;price_cents:number}[]
  events:(Step & {job:string|null})[]
  receipt:Count & {agreed:number;cost:number;given_back:number;asleep_seconds:number
    tallow?:number; rows:(Receipt & {tallow?:number;from?:string;to?:string;links?:string[];id:string;ask:string;note:string;public_url:string|null})[]}
}
export interface Letter {
  title:string;from:string;url:string;points:{say:string;quote:string}[];thrown_out:number
}

export const SAMPLE_LINK = 'https://www.gutenberg.org/cache/epub/14474/pg14474.txt'

export class Refusal extends Error {}
export function reason(error:unknown){
  return error instanceof Refusal ? error.message : "I couldn't reach the door. Please try again."
}
async function answer<T>(url:string,data?:FormData|object):Promise<T>{
  const init:RequestInit={cache:'no-store',signal:AbortSignal.timeout(data ? 30000 : 9000)}
  if(data){
    init.method='POST'
    if(data instanceof FormData) init.body=data
    else {init.headers={'Content-Type':'application/json'}; init.body=JSON.stringify(data)}
  }
  const response=await fetch(url,init)
  const result=await response.json()
  if(!response.ok || result?.refused){
    const why=result?.refused || result?.error
    if(why==="Temporarily unavailable")throw new Refusal(why)
    if(response.status<500 && typeof why==='string')throw new Refusal(why)
    throw Error('Request failed')
  }
  return result
}
export const getState=()=>answer<State>('/api/state')
export const lastNight=()=>answer<Night>('/api/night')
export const job=(id:string)=>answer<Job>('/api/job/'+encodeURIComponent(id))
export const agree=(id:string)=>answer<{job_id:string}>('/api/agree',{quote_id:id})
export const readLetter=(url:string)=>answer<Letter>(url)
export function quote(kind:Action|'ask',input:string|Blob='',seconds=0) {
  if(kind!=='voice')return answer<Quote>('/api/quote',kind==='page'?{kind,url:input}:kind==='ask'?{kind,ask:input}:{kind})
  if(!(input instanceof Blob)||input.size===0||input.size>4_000_000)throw new Refusal("Please record up to 4 MB of sound.")
  const form=new FormData(), now=new Date()
  form.set('kind',kind)
  form.set('audio',input,/mp4/i.test(input.type)?'voice.mp4':'voice.webm')
  form.set('seconds',String(seconds))
  form.set('date',new Date(now.valueOf()-now.getTimezoneOffset()*60000).toISOString().slice(0,10))
  return answer<Quote>('/api/quote',form)
}
