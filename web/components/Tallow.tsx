'use client'

import {useCallback,useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import examples from './examples.json'
import {closed,type Closure} from '../lib/quota'
import * as door from '../lib/door'
import {Scene, Room} from './Room'
import {Voice} from './Voice'
import {Results,type Sheet} from './Results'
import {Below} from './Below'
import {announce, Burn, objects, Replay, type Running} from './Run'
import {calm, clock, cost, counted, dateText, duration, finalNight, listSize, morning, priceText, share, tall} from './display'

type Screen={mode:'home'|'voice'|'page'}|{mode:'tag';kind:door.Action;q:door.Quote}
  |{mode:'burn';run:Running}|{mode:'done';kind:door.Action;job:door.Job}
  |{mode:'night'|'morning';night:door.Night}
const lead='Give it a job, free. It tells you the price first, pays from its own candle, and hands you the finished file.'
const runningKey='tallow:running'
const savedKey='tallow:state'

function save(key:string,data?:unknown){
  try{
    if(data)sessionStorage.setItem(key,JSON.stringify(data))
    else sessionStorage.removeItem(key)
  }catch{}
}
function read<T>(key:string):T|undefined{
  try{return JSON.parse(sessionStorage.getItem(key)??'null')??undefined}catch{return}
}

function fit(fresh:boolean){
  const s=document.getElementById('say')
  if(!s?.clientHeight)return
  const over=()=>{
    const c=getComputedStyle(s)
    return document.getElementById('head')!.offsetHeight+document.getElementById('act')!.offsetHeight+
      (parseFloat(c.rowGap)||0)>s.clientHeight-parseFloat(c.paddingTop)-parseFloat(c.paddingBottom)+1
  }
  let size=fresh?1:+s.style.getPropertyValue('--k')||1
  s.style.setProperty('--k',String(size))
  while(size>.6&&over()){size-=.04;s.style.setProperty('--k',size.toFixed(2))}
}

export default function Tallow({poster}:{poster:ReactNode}){
  const [scene]=useState(()=>new Scene())
  const [screen,show]=useState<Screen>({mode:'home'})
  const [state,setState]=useState<door.State>()
  const [last,setLast]=useState<door.Night>()
  const [sheet,open]=useState<Sheet>()
  const [error,warn]=useState(''),[busy,setBusy]=useState(false)
  const seq=useRef(0),mounted=useRef(false),initial=useRef(true),working=useRef(false)
  const origin=useRef('')
  const {mode}=screen
  const change=useCallback((next:Screen)=>{
    seq.current++
    working.current=false
    warn('')
    setBusy(false)
    show(next)
  },[])
  const home=useCallback(()=>{
    if(scene.burning&&process.env.NODE_ENV==='production')return
    scene.reset()
    open(undefined)
    change({mode:'home'})
  },[change,scene])
  function close(){
    if(sheet?.kind==='voice'||sheet?.kind==='page')home()
    else open(undefined)
  }
  function present(s:door.State){
    if(process.env.NODE_ENV==='development'){
      const stamp=s.at||new Date().toISOString()
      if(location.hash==='#asleep')s={...s,awake:null,porch_open:true}
      if(location.hash==='#closed')s={...s,porch_open:false,opens_at:s.opens_at??stamp}
      if(location.hash==='#last-morning')s={...s,awake:null,life_cents:0,out_at:s.out_at??stamp}
      if(location.hash==='#live')s={...s,awake:'house',porch_open:true}
    }
    setState(s)
    scene.refresh(s)
    scene.hint(scene.replaying||scene.burning)
  }
  // A stale billing sample says nothing about whether jobs can run.
  // Wait for a fresh count before asking for a price. Never retry Agree.
  const [waking,setWaking]=useState(true)
  const [offline,setOffline]=useState(false)
  const since=useRef<number|null>(null)
  const pending=useRef<Promise<boolean>|null>(null)
  const refresh=useCallback(()=>{
    if(pending.current)return pending.current
    const started=Date.now()
    const readState=async()=>{
      let sample:door.State|undefined
      try{
        const s=await door.getState()
        if(!mounted.current)return false
        if(Array.isArray(s?.shelf)&&Number.isFinite(s.life_cents))sample=s
      }catch{}
      if(!mounted.current)return false
      if(sample&&!sample.stale){
        since.current=null
        setOffline(false)
        setWaking(false)
        save(savedKey,sample)
        present(sample)
        return true
      }
      since.current??=started
      const down=Date.now()-since.current>=60000
      setWaking(!down)
      setOffline(down)
      const saved=sample??scene.state??read<door.State>(savedKey)
      if(saved)present({...saved,stale:down,porch_open:!down})
      if(down&&!scene.burning&&!scene.replaying)change({mode:'home'})
      return false
    }
    pending.current=readState().finally(()=>{pending.current=null})
    return pending.current
  },[scene,change])
  function tag(kind:door.Action,q:door.Quote){
    scene.engine?.preload(objects[kind])
    scene.change({leanTo:.25})
    change({mode:'tag',kind,q})
    announce('The price is '+priceText(q.price_cents)+' cents.')
  }
  function refusal(e:unknown){
    const why=door.reason(e)
    const closure=(Object.keys(closed) as Closure[]).find(k=>closed[k]===why)
    if(why==='Temporarily unavailable'){
      since.current??=Date.now()
      setWaking(true)
      change({mode:'home'})
      void refresh()
    }else if(closure){
      change({mode:'home'})
      const saved=scene.state
      if(saved)present({...saved,porch_open:false,closure,stale:!closure,opens_at:new Date(Date.now()+86400000).toISOString().slice(0,10)+'T00:00:00Z'})
      void refresh()
    }else warn(why)
  }
  const price=useCallback(async(kind:door.Action,input:string|Blob='',seconds=0)=>{
    if(working.current||scene.burning)return
    const token=seq.current
    working.current=true
    setBusy(true)
    warn('')
    try{
      while(!scene.state||since.current!==null){
        if(await refresh())break
        if(token!==seq.current||!mounted.current)return
        await new Promise(r=>setTimeout(r,2000))
        if(token!==seq.current||!mounted.current)return
      }
      if(token!==seq.current||!mounted.current)return
      const q=await door.quote(kind,input,seconds)
      if(token===seq.current)tag(kind,q)
    }catch(e){
      if(token===seq.current)refusal(e)
    }finally{
      if(token===seq.current){working.current=false;setBusy(false)}
    }
  },[scene,change])
  const submitVoice=useCallback((audio:Blob,seconds:number)=>{void price('voice',audio,seconds)},[price])
  async function burn(kind:door.Action,q:door.Quote){
    if(working.current||scene.burning)return
    working.current=true
    warn('');setBusy(true)
    scene.burning=true
    const start=scene.state?.life_cents??100
    try{
      const {job_id:id}=await door.agree(q.quote_id)
      const run={id,kind,offer:q,start}
      save(runningKey,run)
      change({mode:'burn',run})
    }catch(e){
      scene.burning=false
      working.current=false
      refusal(e)
      setBusy(false)
    }
  }
  function result(kind:door.Action,job:door.Job){
    scene.burning=false
    save(runningKey)
    change({mode:'done',kind,job})
    if(job.result&&job.state==='done'&&kind!=='robbery'){
      open({kind,result:job.result})
    }
    if(job.result)announce(counted(job.result.receipt)+'. '+cost(job.result.receipt.cost)+' cents.')
    void refresh()
  }
  async function night(){
    if(scene.burning)return
    const token=seq.current
    try{
      const n=last??await door.lastNight()
      if(token!==seq.current)return
      if(!n?.receipt)throw Error()
      setLast(n)
      scene.reset()
      if(scrollY>40)scrollTo({top:0,behavior:calm()?'auto':'smooth'})
      change({mode:'night',night:n})
    }catch{
      if(scrollY>40)scrollTo({top:0})
      warn("I couldn't open the saved run. Please try again.")
    }
  }

  useEffect(()=>{
    if(!waking&&!offline)return
    const retry=window.setInterval(()=>{if(!document.hidden)void refresh()},offline?5000:2000)
    return ()=>clearInterval(retry)
  },[waking,offline,refresh])

  useEffect(()=>{
    mounted.current=true
    const update=()=>{
      if(document.hidden||scene.burning||scene.replaying||working.current)return
      void refresh()
    }
    const resize=()=>fit(true)
    const watch=new ResizeObserver(()=>fit(false))
    watch.observe(document.getElementById('head')!)
    watch.observe(document.getElementById('act')!)
    window.addEventListener('resize',resize)
    document.fonts.ready.then(resize)
    void refresh()
    void door.lastNight().then(n=>{if(mounted.current&&n?.receipt)setLast(n)}).catch(()=>{})
    const running=read<Running>(runningKey)
    if(running&&running.id&&Object.hasOwn(objects,running.kind)&&running.offer?.price_cents>0){
      scene.burning=true
      change({mode:'burn',run:running})
    }
    const timer=window.setInterval(update,20000)
    document.addEventListener('visibilitychange',update)
    return ()=>{
      mounted.current=false
      seq.current++
      watch.disconnect()
      clearInterval(timer)
      document.removeEventListener('visibilitychange',update)
      window.removeEventListener('resize',resize)
    }
  },[scene,change,refresh])

  useLayoutEffect(()=>{
    fit(true)
    if(initial.current){initial.current=false;return}
    if(mode==='page'&&!tall()){document.getElementById('url')?.focus({preventScroll:true});return}
    if(mode==='home'&&origin.current&&document.getElementById(origin.current)){
      document.getElementById(origin.current)!.focus({preventScroll:true})
      origin.current=''
    }else if(!sheet)document.getElementById('say')?.focus({preventScroll:true})
  },[screen])

  useEffect(()=>{
    scene.open=item=>open({kind:'object',item})
    function key(e:KeyboardEvent){
      if(e.key!=='Escape')return
      if(sheet)close()
      else if(mode!=='home'&&mode!=='burn')home()
    }
    window.addEventListener('keydown',key)
    if(process.env.NODE_ENV==='development'){
      const dev=window as Window&{tallow?:unknown}
      const setScene=()=>{home();void refresh()}
      const hash=()=>{if(/^#(asleep|closed|last-morning|live)$/.test(location.hash))setScene()}
      dev.tallow={get room(){return scene.engine},night,setScene,home,burn,look:scene.look,release:scene.release,door,open,price,tag,close,result}
      window.addEventListener('hashchange',hash)
      return ()=>{delete dev.tallow;window.removeEventListener('hashchange',hash);window.removeEventListener('keydown',key)}
    }
    return ()=>window.removeEventListener('keydown',key)
  })

  const asleep=!!state&&!state.awake&&!state.stale&&!waking
  const preview=last?.rehearsal===true
  const later=state?.opens_at?new Date(state.opens_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):null
  const stale=offline&&!state?"Live updates are unavailable.":state?.stale?(state.at?'Live updates are unavailable. Last saved '+new Date(state.at).toLocaleString()+'.':'Live updates are unavailable.'):null
  let head:ReactNode,act:ReactNode
  if(screen.mode==='voice'){
    head=<><h1>Say something.</h1><p>Up to 40 seconds. It comes back as an upright film with your own voice, and every word on screen.</p></>
    act=<Voice scene={scene} back={home} submit={submitVoice} busy={busy} message={error} voices={state?.voices}/>
  }else if(screen.mode==='page'){
    head=<><h1>What should it read?</h1><p>Any public page. You get the few things that matter, and every quote is checked against the page, letter by letter.</p></>
    act=<>
      <p className="lede">Any public page. You get what matters, with every quote checked against the page.</p>
      <form className="field" id="pf" noValidate onSubmit={e=>{
        e.preventDefault()
        const url=(e.currentTarget.elements.namedItem('url') as HTMLInputElement).value.trim()
        void price('page',url)
      }}><label className="sr" htmlFor="url">Web address</label><input id="url" type="url" inputMode="url" autoComplete="off" placeholder="https://" required/><button className="b1" disabled={busy}>Price it</button></form>
      <p className="err" id="err" role="alert" hidden={!error}>{error}</p>
      <div className="quiet"><button id="b-far" disabled={busy} onClick={()=>price('page',door.SAMPLE_LINK)}>Read Faraday on candles, 1861</button><button id="b-back" onClick={home}>Back</button></div>
      <p className="small">Please don't paste private things. The free AI model may keep what it reads.</p>
    </>
  }else if(screen.mode==='tag'){
    const {q,kind}=screen,rob=kind==='robbery'
    head=rob?<><h1>Try to steal its dollar.</h1><p>This starts a program that would burn the whole dollar if nobody stopped it. This is all it is allowed.</p></>:
      <><h1>The price, before it starts.</h1><p>You pay nothing. This comes off the candle, and the work stops at that price, finished or not.</p></>
    act=<>
      <div className="tagw"><svg viewBox="0 0 80 90" aria-hidden="true"><path d="M-10 4C14 10 30 34 46 58"/></svg>
        <div className="tag"><b className="num">{priceText(q.price_cents)}<small>cents</small></b>
          <span>{share(q.share_of_life)} of what it has left.{q.usual_seconds!=null&&<><br/>About {Math.max(1,Math.round(q.usual_seconds))} seconds.</>}</span></div></div>
      <p className="lede" style={{margin:'12px 0 0'}}>{rob?'It would burn the whole dollar if nobody stopped it.':'You pay nothing. This comes off the candle.'}</p>
      <div className="row" style={{marginTop:16}}><button className="b1" id="b-yes" disabled={busy} onClick={()=>burn(kind,q)}>{rob?'Start the robbery':'Agree'}</button><button className="b2" id="b-no" disabled={busy} onClick={home}>No, thanks</button></div>
    </>
  }else if(screen.mode==='burn'){
    head=<div className="big"><span id="live-c">0.0000</span><small>¢</small></div>
    act=<Burn scene={scene} run={screen.run} finish={j=>result(screen.run.kind,j)}/>
  }else if(screen.mode==='done'){
    const {job:j,kind}=screen,r=j.result
    if(kind==='robbery'&&j.state==='stopped'&&r){
      head=<><h1>It got <span className="fig">{cost(r.receipt.cost)}</span> cents, and not one more.</h1><p>It wanted the whole dollar. Plain code measured it at least ten times a second and put it out just under its price. Nothing is still running.</p></>
      act=<>
        <p className="lede">It wanted the whole dollar. Plain code put it out just under its price, and nothing is still running.</p>
        <div className="row"><button className="b1" id="b-again" onClick={()=>price('robbery')}>Try again</button><button className="b2" id="b-rc" onClick={()=>open({kind,result:r})}>See the receipt</button></div>
        <div className="quiet"><button id="b-home" onClick={home}>Give it real work</button></div>
        <p className="small">{counted(r.receipt)}</p>
      </>
    }else if(j.state!=='done'||!r){
      const reason=j.reason||j.events.findLast(e=>e.type==='failed'||e.type==='stopped')?.say
      const missing=reason&&!/house|porch|sprite/i.test(reason)?reason:"The job couldn't finish."
      head=<><h1>It stopped.</h1><p>{missing}</p></>
      act=<><p className="lede">{missing}</p><div className="row"><button className="b1" id="b-home" onClick={home}>Back</button></div>
        {r&&<p className="small">{counted(r.receipt)} · {cost(r.receipt.cost)}¢</p>}</>
    }
  }else if(screen.mode==='night'){
    const n=screen.night
    head=<div className="clock num" id="nclock">{clock(n.started_at)}</div>
    act=<Replay scene={scene} night={n} finish={()=>change({mode:'morning',night:n})} back={home}/>
  }else if(screen.mode==='morning'){
    const n=screen.night,r=n.receipt,overnight=morning(n)
    const text=listSize(n)+' for '+cost(r.cost)+' cents. Victor agreed to '+priceText(r.agreed)+', so '+r.given_back.toFixed(4)+' went back on the candle.'
    const receiptTitle=overnight?'The morning receipt':'The receipt'
    const complete=r.rows.every(row=>!['failed','lost','partly','stopped'].includes(row.check))
    head=<><h1>{overnight?'Good morning. ':''}{complete?"It's all done.":'Here is what it finished.'}</h1><p>{text} There were {duration(r.asleep_seconds)} between jobs.</p></>
    act=<><p className="lede">{text}</p><div className="row"><button className="b1" id="n-now" onClick={home}>Give it a job</button>
      <button className="b2" id="n-rc" onClick={()=>open({kind:'receipt',night:n})}>{receiptTitle}</button></div>
      <p className="small">{dateText(n.started_at)} · {counted({settled:finalNight(n)})}</p></>
  }else if(state&&state.life_cents<=0){
    const text='Every job is on the shelf, with its receipt. Open any of them.'
    head=<><h1>It went out{state.out_at&&<> at <span className="fig">{clock(state.out_at).slice(0,5)}</span></>}, and all of this was one dollar.</h1><p>{text}</p></>
    act=<><p className="lede">{text}</p><div className="row"><button className="b1" id="b-all" onClick={()=>open({kind:'all',items:state.shelf})}>See all of it</button><button className="b2" id="b-night" onClick={night}>{preview?'Watch the rehearsal':'See the first real night'}</button></div></>
  }else if(offline||(state&&(!state.porch_open||state.stale))){
    const notice=stale??(later?closed[state?.closure??'day']+" New ones open at "+later+".":"Free jobs are closed.")
    head=<><h1>{stale?'Here is the last update.':'Free jobs are closed.'}</h1><p>{notice}</p></>
    act=<><p className="lede">{notice}</p>
      <div className="row"><button className="b1" id="example-film" onClick={()=>open({kind:'voice',result:examples.voice,example:true})}>Watch an earlier film</button>
      <button className="b2" id="example-page" onClick={()=>open({kind:'page',result:examples.page,example:true})}>Read an example</button></div>
      <div className="quiet"><button id="b-night" onClick={night}>{preview?'See the rehearsal':'See the first real night'}</button><button id="example-rob" onClick={()=>open({kind:'robbery',result:examples.robbery,example:true})}>See an earlier robbery</button></div></>
  }else{
    head=<><h1 className="first">This assistant lives on one dollar.</h1><p>{lead}</p></>
    act=<>
      <p className="lede">{!state?'Give it a job, free. It tells you the price first.':stale??(asleep?'Give it a job, free. Sleeping costs almost nothing.':lead)}</p>
      <p className="small sample-note">{waking?"It's waking up. This takes a few seconds.":"No account, nothing to install."}</p>
      <div className="row main"><button className="b1" id="b-voice" onClick={()=>change({mode:'voice'})}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/></svg>Turn my voice into a film</button>
        <button className="b2" id="b-page" onClick={()=>change({mode:'page'})}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/></svg>Read a long page for me</button></div>
      <div className="quiet"><button id="b-night" onClick={night}>{preview?'See the rehearsal':'See the first real night'}</button><button id="b-rob" disabled={busy} onClick={()=>price('robbery')}>Try to steal its dollar</button></div>
      {(asleep||stale)&&<p className="small wideonly">{stale??'Sleeping costs almost nothing.'}</p>}
    </>
  }
  return <>
    <a className="skip" href="#say">Skip to the job box</a>
    <main>
      <section id="stage" aria-label="Tallow's room" onClickCapture={e=>{
        const element=e.target as HTMLElement
        if(element.closest('.mark')){e.preventDefault();scrollTo({top:0});home()}
        else if(mode==='home'&&element.closest('#act button'))origin.current=element.closest('button')!.id
      }}>
        <Room scene={scene} poster={poster}>
          <div id="say" tabIndex={-1}>
            <div id="head"><div className="in" key={mode}>{head}</div></div>
            <div id="act"><div className="in" key={mode} style={{animationDelay:'.05s'}}>{act}
               {waking&&mode!=='home'&&busy&&<p className="small" role="status">It's waking up. This takes a few seconds.</p>}
              {error&&mode!=='voice'&&mode!=='page'&&<p className="err" role="alert">{error}</p>}
            </div></div>
          </div>
        </Room>
      </section>
      {sheet?<Results key={sheet.kind} sheet={sheet} close={close} scene={scene}/>:<div id="sheet" hidden/>}
      <Below state={state} night={last} replay={night}/>
    </main>
  </>
}
