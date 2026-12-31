"use client"

import {useEffect,useRef,useState} from "react"

declare global {
  interface Window { houseExchange?:Promise<Response|null> }
}

const labels={
  text:"Write a text file",clips:"Make clips",brief:"Read a document",
  bug:"Check a draft fix",paperwork:"Sort receipts",watch:"Watch a page"
}
type Kind=keyof typeof labels
type RequestJob={kind:Kind,ask:string,source:string}
type Entry=RequestJob & {viaBox:boolean}
type Options={recordings:Choice[],papers:Choice[],repos:Choice[],receipts:boolean}
type Choice={id:string,name:string}
type Offer={id:string,jobs:(RequestJob&{price_cents:number})[],total:number}
type Row={
  id:string,kind:Kind,ask:string,state:string,price:number,cost:number,check:string,
  cost_is?:string,public_url?:string,files:{name:string,url:string}[]
}
type Plan={
  id:string,start_at:string,state:string,rows:Row[],
  receipt:{agreed:number,cost:number,given_back:number,held?:number}
}
const labelsForState:Record<string,string>={
  held:"Waiting",running:"Running",scheduled:"Scheduled",stopping:"Stopping",done:"Finished",
  failed:"Failed",stopped:"Stopped",lost:"Interrupted",partly:"Partly done"
}
const publicTitle:Record<Kind,string>={
  text:"A note",watch:"A website check",bug:"A regression test",
  brief:"A two-page brief",clips:"A short film",paperwork:"A sorted workbook"
}
const publicNote:Record<Kind,string>={
  text:"Tallow wrote a plain text file.",watch:"Tallow checked the readable text on a page.",
  bug:"The new test failed before the change and passed afterwards.",
  brief:"Tallow checked the quotes against the document.",
  clips:"Tallow fitted the picture and timed the captions.",
  paperwork:"Tallow sorted the documents and checked the totals."
}
const empty:Options={recordings:[],repos:[],papers:[],receipts:false}
const price=(n:number)=>n.toFixed(2)+"¢"
const cost=(n:number)=>n>0 && n<0.00005?"<0.0001¢":n<1?n.toFixed(4)+"¢":price(n)
const count=(row:Row)=>/fly/i.test(row.cost_is??"")?"Fly.io’s count":"Tallow’s count"
function date(iso:string){
  return new Date(iso).toLocaleString(undefined,{
    day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZoneName:"short"
  })
}
const pending=(state:string)=>["scheduled","running","stopping","held"].includes(state)
const stamp=(date:Date)=>new Date(date.getTime()-date.getTimezoneOffset()*60_000).toISOString().slice(0,16)
const message=(err:unknown)=>err instanceof Error?err.message:"The house could not be reached."
async function read<T>(res:Response|null):Promise<T>{
  if(!res)throw Error("I could not reach the door. Please try again.")
  const data=await res.json().catch(()=>null)
  if(!res.ok||!data)throw Error(data?.error||"The house could not complete that request.")
  return data
}
async function api<T>(action:string,body?:object):Promise<T>{
  const res=await fetch("/api/house/"+action,{
    method:body?"POST":"GET",credentials:"same-origin",redirect:"error",cache:"no-store",
    headers:body?{"content-type":"application/json"}:{},body:body?JSON.stringify(body):undefined
  }).catch(()=>null)
  return read<T>(res)
}
function link(url:string){
  if(/^https:\/\/github\.com\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+\/pull\/\d+$/.test(url))return url
  if(/^\/(?:api\/house\/)?file\/[a-f0-9-]+\/\d+\/[\w-]+\.(?:txt|pdf|mp4|xlsx)$/.test(url))
    return url.startsWith("/api/")?url:"/api/house"+url
}

function updateLines(previous:Entry[],value:string){
  const lines=value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
  const old=previous.slice()
  return lines.map((ask,i):Entry=>{
    const match=old.findIndex(j=>j.ask===ask)
    if(match!==-1)return old.splice(match,1)[0]
    // An inserted or deleted line must never silently inherit a different file.
    if(previous.length===lines.length && !lines.includes(previous[i].ask))
      return {...previous[i],ask}
    return {kind:"text",ask,source:"",viaBox:false}
  })
}
function Source({row,index,options,loaded,onChange,onLoad}:{
  row:Entry,index:number,options:Options,loaded:boolean,
  onChange:(next:Entry)=>void,onLoad:()=>void
}){
  const kind=row.kind
  const choices=kind==="clips"?options.recordings:kind==="bug"?options.repos:options.papers
  const pick=kind==="clips" || kind==="bug" || (kind==="brief" && row.viaBox)
  const location=kind==="watch" || (kind==="brief"&&!row.viaBox)
  return <li>
    <div className="h-line"><b>{index+1}.</b><p>{row.ask}</p></div>
    <div className="h-inputs">
      <label>Job
        <select value={kind} onChange={e=>{
          const next=e.target.value as Kind
          onChange({...row,kind:next,source:"",viaBox:next==="clips"})
        }}>
          {Object.entries(labels).map(([value,title])=><option key={value} value={value}>{title}</option>)}
        </select>
      </label>
      {kind==="brief" && <label>Read from
        <select value={row.viaBox?"box":"url"} onChange={e=>onChange({...row,source:"",viaBox:e.target.value==="box"})}>
          <option value="url">Public link</option><option value="box">Box</option>
        </select>
      </label>}
      {location && <label className="h-wide">{kind==="brief"?"Public link":"Public page"}
        <input required type="url" value={row.source} placeholder="https://" autoComplete="off"
          onChange={e=>onChange({...row,source:e.target.value})}/>
      </label>}
      {pick && loaded && <label className="h-wide">{kind==="bug"?"Repository and draft":"File in Tallow in"}
        <select required value={row.source} onChange={e=>onChange({...row,source:e.target.value})}>
          <option value="">{choices.length?"Choose one":"No matching files found"}</option>
          {choices.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </label>}
      {pick && <button type="button" className="h-link" onClick={onLoad}>
        {loaded?"Refresh choices":kind==="bug"?"Find my drafts":"Find my Box files"}
      </button>}
    </div>
    {pick && !loaded && <p className="h-note">Looking up your choices wakes the house.</p>}
    {kind==="brief" && <p className="h-note">{row.source==='https://fly.io/hackmas/'?'Read the current Hack-mas rules.':'Use a searchable PDF of 20 to 300 pages.'}</p>}
    {kind==="paperwork" && <p className="h-note">Tallow reads {row.source==="Dec30"?"the Dec 30 folder":"“My receipts”"} on Box. Originals stay in place.</p>}
    {kind==="bug" && <p className="h-note">Only approved drafts can be checked. Nothing will be merged.</p>}
    {kind==="watch" && <p className="h-note">Tallow takes a first reading if it has no saved copy.</p>}
  </li>
}

function Show({id,row,index}:{id:string,row:Row,index:number}){
  const [title,setTitle]=useState(publicTitle[row.kind])
  const [note,setNote]=useState(publicNote[row.kind])
  const [shown,setShown]=useState(Boolean(row.public_url))
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState("")
  if(shown || row.public_url)return <p className="h-note" role="status">Shown on the public shelf.</p>
  return <details className="h-show"><summary>Review for the public shelf</summary>
    <form onSubmit={async e=>{
      e.preventDefault()
      if(busy||!title.trim()||!note.trim())return
      setError("")
      setBusy(true)
      try {
        const result=await api<{ok:boolean}>("show",{id,index,title:title.trim(),note:note.trim()})
        if(!result.ok) throw Error("This file has not been published.")
        setShown(true)
      }catch(err){setError(message(err))}
      finally{setBusy(false)}
    }}>
      <fieldset disabled={busy}>
        <p>Anyone will be able to open <strong>{row.files[0].name}</strong>. Check its contents before sharing.</p>
        <label>Public title<input value={title} required maxLength={72} onChange={e=>setTitle(e.target.value)}/></label>
        <label>Public note<textarea rows={2} required maxLength={180} value={note} onChange={e=>setNote(e.target.value)}/></label>
        <button className="h-solid" disabled={!title.trim()||!note.trim()}>Show this one</button>
      </fieldset>
      {error&&<p className="h-error" role="alert">{error}</p>}
    </form>
  </details>
}
function Receipt({plan,onAction,busy}:{plan:Plan,onAction:(action:"stop"|"status")=>void,busy:boolean}){
  const {rows,state,receipt}=plan
  const active=pending(state)
  return <article className="h-receipt">
    <div className="h-between">
      <h3><time dateTime={plan.start_at}>{date(plan.start_at)}</time></h3>
      <p>{labelsForState[state]||state}</p>
    </div>
    <ol>
      {rows.map((r,i)=><li key={r.id}>
        <div className="h-line"><b>{i+1}.</b><p>{r.ask}</p><b>{price(r.price)}</b></div>
        <p className="h-note">{["failed","stopped","lost","partly"].includes(r.state)?labelsForState[r.state]+". ":""}{r.check}</p>
        {!pending(r.state) && <p>{count(r)} <b>{cost(r.cost)}</b></p>}
        <div className="h-links">{r.files?.map(file=>{
          const href=link(file.url)
          return href?<a key={file.url} href={href} rel="noreferrer" target="_blank">{file.name}</a>:null
        })}</div>
        {r.kind!=="paperwork" && r.state==="done" && r.files?.length>0 && link(r.files[0].url) && <Show id={plan.id} row={r} index={i}/>}
      </li>)}
    </ol>
    <dl>
      <div><dt>Agreed</dt><dd>{price(receipt.agreed)}</dd></div>
      {(receipt.held??0)>0 && <div><dt>Still held</dt><dd>{price(receipt.held!)}</dd></div>}
      <div><dt>Given back</dt><dd>{cost(receipt.given_back)}</dd></div>
      <div><dt>{active?"Used so far":"Total cost"}</dt><dd>{cost(receipt.cost)}</dd></div>
    </dl>
    <div className="h-actions">
      <button className="h-link" disabled={busy} onClick={()=>onAction("status")}>Check results</button>
      {active && <button className="h-stop" disabled={busy || state==="stopping"} onClick={()=>onAction("stop")}>Stop list</button>}
    </div>
    <p className="h-note">Checking results can wake the house.</p>
  </article>
}

export default function House(){
  const started=useRef(false)
  const [access,setAccess]=useState<"checking"|"private"|"open">("checking")
  const [plans,setPlans]=useState<Plan[]>([])
  const [text,setText]=useState("")
  const [rows,setRows]=useState<Entry[]>([])
  const [options,setOptions]=useState<Options>()
  const [when,setWhen]=useState("")
  const [offer,setOffer]=useState<Offer>()
  const [busy,setBusy]=useState("")
  const [error,setError]=useState("")
  const [notice,setNotice]=useState("")
  const [min,setMin]=useState("")
  const results=useRef<HTMLHeadingElement>(null)
  const errorAt=useRef<HTMLParagraphElement>(null)
  useEffect(()=>{
    if(started.current)return
    started.current=true
    void (async()=>{
      try {
        const pending=window.houseExchange
        delete window.houseExchange
        if(pending)await read(await pending)
        const history=await api<{plans:Plan[],draft?:Offer & {start_at:string,choices:Options}}>("history")
        setPlans(history.plans)
        const d=history.draft
        if(d){
          setRows(d.jobs.map(j=>({...j,viaBox:j.kind==="clips"||j.kind==="brief"&&/^\d+$/.test(j.source)})))
          setText(d.jobs.map(j=>j.ask).join("\n"))
          setOptions(d.choices)
          setWhen(stamp(new Date(d.start_at)))
          setOffer(d)
        }
        setMin(stamp(new Date()))
        setAccess("open")
      }catch(err){
        setAccess("private")
        setError(message(err))
      }
    })()
  },[])
  useEffect(()=>{
    if(!plans.some(p=>pending(p.state)))return
    const refresh=async()=>{
      if(document.hidden)return
      try{setPlans((await api<{plans:Plan[]}>("history")).plans)}catch{}
    }
    const timer=setInterval(refresh,30000)
    document.addEventListener("visibilitychange",refresh)
    return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",refresh)}
  },[plans])
  useEffect(()=>{if(error)errorAt.current?.focus()},[error])
  async function perform(action:string,work:()=>Promise<void>){
    if(busy)return
    setError("");setNotice("");setBusy(action)
    try {await work()} catch(err){setError(message(err))} finally{setBusy("")}
  }
  function reset(){
    setOffer(undefined);setError("");setNotice("")
  }
  function load(){
    void perform("Finding your choices…",async()=>{
      const choices=await api<Options>("options",{})
      setOptions(choices)
      setRows(current=>current.map(r=>{
        if(!r.source || !(r.viaBox || r.kind==="bug"))return r
        const opts=r.kind==="bug"?choices.repos:r.kind==="clips"?choices.recordings:choices.papers
        return opts.some(o=>o.id===r.source)?r:{...r,source:""}
      }))
      setOffer(undefined)
      setNotice("Your choices are ready.")
    })
  }
  function apply(next:Plan){
    setPlans(current=>[next,...current.filter(p=>p.id!==next.id)])
    setNotice(labelsForState[next.state]||next.state)
    requestAnimationFrame(()=>results.current?.focus())
  }
  function quote(){
    void perform("Checking prices…",async()=>{
      if(!rows.length || rows.length>10)throw Error("Write between one and ten jobs.")
      if(rows.some(r=>!["text","paperwork"].includes(r.kind)&&!r.source))throw Error("Choose a source for each job that needs one.")
      if(when && +new Date(when)<=Date.now())throw Error("Choose a future time, or leave the time empty to start now.")
      const jobs=rows.map(({kind,ask,source})=>({kind,ask,source}))
      setOffer(await api<Offer>("quote",{jobs,start_at:when?new Date(when).toISOString():undefined}))
    })
  }
  function agree(){
    if(!offer)return
    void perform("Reserving the list…",async()=>{
      const plan=await api<Plan>("agree",{id:offer.id})
      apply(plan)
      setOffer(undefined);setText("");setRows([]);setWhen("")
    })
  }
  return <main className="house">
    <div className="h-sheet">
      <div className="h-mast">
        <a className="mark" href="/" aria-label="Tallow home">
          <svg viewBox="0 0 24 34" width="17" height="24" aria-hidden="true"><path d="M12 1c1.2 4.6 6 7.3 6 12.6A6 6 0 0 1 12 20a6 6 0 0 1-6-6.4C6 8.900 10.600 6.200 12 1Z"/><path d="M6 24h12v9H6z"/></svg>Tallow
        </a>
        <span>The house</span>
      </div>
      {access!=="open"?<>
        <h1>Private work</h1>
        <p role="status">{access==="checking"?"Checking your sign-in…":"Open your private sign-in link on this device."}</p>
      </>:<>
        <h1>Write your list</h1>
        <form onSubmit={e=>{e.preventDefault();if(!offer)quote()}}>
          <fieldset disabled={Boolean(busy)}>
            <label>One job per line
              <textarea rows={5} required autoComplete="off" spellCheck={false} value={text}
                onChange={e=>{
                  const value=e.target.value
                  reset();setText(value);setRows(previous=>updateLines(previous,value))
                }}/>
            </label>
            {rows.length>10?<p className="h-error">A list can have up to ten jobs.</p>:<ol>{rows.map((row,i)=>
              <Source key={i} row={row} index={i} options={options??empty} loaded={!!options}
                onLoad={load} onChange={entry=>{
                  reset();setRows(current=>current.map((r,n)=>i===n?entry:r))
                }}/>)}</ol>}
            <div className="h-inputs">
              <label>Start time
                <input type="datetime-local" min={min} value={when} onChange={e=>{reset();setWhen(e.target.value)}}/>
              </label>
              <p className="h-note">{when?"Local time on this device.":"Leave empty to start when you agree."}</p>
            </div>
            {!offer && <button className="h-solid" disabled={!rows.length||rows.length>10}>See the prices</button>}
          </fieldset>
        </form>
        {offer && <section className="h-offer">
          <h2>The agreed limit</h2>
          <dl aria-live="polite">
            {offer.jobs.map((j,i)=><div key={i}><dt>{j.ask}</dt><dd>{price(j.price_cents)}</dd></div>)}
            <div><dt>Total</dt><dd>{price(offer.total)}</dd></div>
          </dl>
          <p>{when?"Starts "+date(new Date(when).toISOString()):"Starts when you agree."} Unused wax goes back.</p>
          <button className="h-solid" disabled={!!busy} onClick={agree}>Agree to {price(offer.total)}</button>
        </section>}
        <p role="status" className="h-feedback">{busy||notice}</p>
      </>}
      {error && <p className="h-error" role="alert" tabIndex={-1} ref={errorAt}>{error}</p>}
      {access==="open" && <section>
        <h2 tabIndex={-1} ref={results}>Your receipts</h2>
        {!plans.length && <p className="h-note">Agreed lists will appear here. Files stay private until you show them.</p>}
        {plans.map(plan=><Receipt key={plan.id} plan={plan} busy={!!busy} onAction={action=>{
          void perform(action==="stop"?"Stopping the list…":"Checking results…",async()=>{
            apply(await api<Plan>(action,{id:plan.id}))
          })
        }}/>)}
      </section>}
    </div>
  </main>
}
