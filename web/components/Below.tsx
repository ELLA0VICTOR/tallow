import {useState} from 'react'
import {quote, reason, type Night, type State} from '../lib/door'
import {clock, cost, counted, dateText, duration, finalNight, life, listSize, morning, priceText, share} from './display'

const who=[
  ['Fly.io','Two computers sleep between jobs. Each has its own spending limit.'],
  ['Deepgram','Writes down every spoken word and the moment it was said.'],
  ['Codex','Does the thinking for Victor’s jobs. It never decides a price.'],
  ['GitHub','Gets a draft pull request, with the test that proves it.'],
  ['Box','Holds the recordings and receipts, and takes the finished files.'],
  ['Cloudflare','Runs the free model that reads pages for visitors.'],
  ['Plain code','Decides every price, limit and stop. No AI is asked.']
]
function Makes({prices:p}:{prices:State['prices']}){
  const rows=[
    ['film','Films from a recording','Give it a talk, a call or a voice note. It finds the good part and puts every word on screen.',
      [p.voice&&'from '+priceText(p.voice)+'¢ for you',p.clips&&'about '+priceText(p.clips)+'¢ for a long talk'].filter(Boolean).join(', ')],
    ['letter','Something long, read','A contract or a web page becomes the few things that matter. A quote that is not on the page is thrown out.',
      p.page?'from '+priceText(p.page)+'¢':''],
    ['bugfix','A bug, fixed and proved','It writes a test that shows the bug, then fixes it. You get a draft pull request, never a merge.',
      p.bug?'about '+priceText(p.bug)+'¢':''],
    ['papers','A pile of receipts, sorted','Every amount is found twice, or marked “please check”. It ends as one workbook.',
      p.paperwork?'about '+priceText(p.paperwork)+'¢':''],
    ['watch','A page, watched','It looks four times a day, wakes when something real changes, and then does the job you chose.',
      p.watch?'about '+priceText(p.watch)+'¢ a look':'']
  ]
  return <ol id="makes">{rows.map(([kind,title,text,price])=>
    <li key={kind}><figure><img src={'/room/obj-'+kind+'.webp'} alt="" loading="lazy" width="960" height="660"/></figure>
      <div><h3>{title}</h3><p>{text}</p><b className="num">{price}</b></div></li>)}</ol>
}
function Counts({state:s}:{state:State}){
  const fly=s.fly_count, m=fly?.at?Math.max(0,Math.round((Date.now()-Date.parse(fly.at))/60000)):null
  const entries=[["Tallow's count, now",life(s.life_cents)+'¢ left']]
  if(fly&&m!==null)entries.push(["Fly.io's count, "+(m===0?'just now':m+(m===1?' minute':' minutes')+' ago'),life(fly.cents)+'¢ left'])
  if(s.house_cents!=null)entries.push(["Victor’s computer, including storage",cost(s.house_cents)+'¢'])
  if(s.visitor_cents!=null)entries.push(['Visitor computer, including storage',cost(s.visitor_cents)+'¢'])
  entries.push(["Of what's left, kept for a proper goodbye",priceText(Math.min(8,s.life_cents))+'¢'])
  return <dl id="counts">{entries.map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
}
function Summary({night:n}:{night:Night}){
  const r=n.receipt
  const seconds=(Date.parse(n.ended_at)-Date.parse(n.started_at))/1000
  return <>
    On {dateText(n.started_at)} at {clock(n.started_at)} Lagos time, the {listSize(n)} shown here started with a combined price of {priceText(r.agreed)} cents{n.rehearsal?' in a rehearsal':''}.
    {' '}They took {duration(seconds)} and burned {cost(r.cost)} cents by {clock(n.ended_at)}. {r.tallow!=null&&<>Tallow counted {r.tallow.toFixed(7)}¢ before Fly’s final count of {r.cost.toFixed(7)}¢ for the jobs.</>}
    {finalNight(n)&&r.cost>0&&<> One dollar would pay for about {Math.floor(100/r.cost)} {morning(n)?'nights':'runs'} like it, excluding time between jobs.</>}
  </>
}
export function Below({state,night,replay}:{state?:State;night?:Night;replay:()=>void}){
  const [answer,setAnswer]=useState(''),[busy,setBusy]=useState(false)
  const overnight=!night||morning(night)
  return <>
    <section id="how" className="band">
      <div className="two head"><h2>One dollar of wax, and nothing it burns is wasted.</h2><p className="lead">Most AI helpers send the bill afterwards. Tallow works the other way round. It lives on one dollar of computer time, names a price before every job, and is cut off at that price by plain code. When the dollar is gone, the candle goes out, the sun comes up, and the room is full of what it made.</p></div>
      <Makes prices={state?.prices??{}}/>
    </section>
    <section id="night" className="band">
      <h2>{overnight?'The first real night':'What it did on its own'}</h2>
      <div className="two"><div><p className="lead" id="nightlead">{night?<Summary night={night}/>:null}</p>
        <button className="b1" id="replay" type="button" onClick={replay}>{overnight?'See the first real night':'Watch the rehearsal'}</button></div>
        <div id="nightrows"><ul>{night?.receipt.rows.map(row=>
          <li key={row.id}><span>{row.ask}</span><s aria-label={'agreed '+priceText(row.price)+' cents'}>{priceText(row.price)}¢</s><b>{cost(row.cost)}¢</b>
            <small>{row.note} {row.from&&row.to&&<> · {clock(row.from)}–{clock(row.to)} · Tallow {row.tallow?.toFixed(7)}¢ · Fly {row.cost.toFixed(7)}¢</>}
            {(row.links??(row.public_url?[row.public_url]:[])).map((url,i)=><a key={url} href={url} target="_blank" rel="noopener noreferrer"> · {row.links?'Clip '+(i+1):'Open'}</a>)}</small></li>)}</ul>{night&&<div className="tot">Total agreed <b>{priceText(night.receipt.agreed)}¢</b></div>}</div></div>
    </section>
    <section id="ask" className="band">
      <div className="two head"><h2>Ask what something would cost</h2><div><p className="lead">Asking is free. No work is done and nothing burns.</p>
        <form id="askform" onSubmit={async e=>{
          e.preventDefault()
          const text=(e.currentTarget.elements.namedItem('askbox') as HTMLInputElement).value.trim()
          if(!text||busy)return
          setBusy(true)
          try{
            const q=await quote('ask',text)
            const visitor=['voice','page','robbery'].includes(q.kind??'')
            setAnswer('At most '+priceText(q.price_cents)+' cents, '+share(q.share_of_life)+' of what it has left.'+(visitor?'':' That size of job is only for Victor.'))
          }catch(error){setAnswer(reason(error))}finally{setBusy(false)}
        }}><label htmlFor="askbox" className="sr">Describe a job</label><input id="askbox" autoComplete="off" maxLength={160} placeholder="Turn my 40-page contract into two pages"/><button className="b2" disabled={busy}>Ask</button></form>
        <p id="askout" aria-live="polite">{answer}</p></div></div>
    </section>
    <section id="money" className="band">
      <h2>What the dollar pays for</h2>
      <div className="two"><div><p className="lead">Its computer: processor, memory and disk on Fly.io. That is one dollar set aside from Victor's free monthly allowance. The thinking for Victor's own jobs runs on his ChatGPT plan and isn't counted. Visitors' jobs use a free model.</p>
        <p className="lead">Two counts are kept. Tallow counts high on purpose while it works, so it always stops in time. Fly.io's own count comes later and takes its place.</p>
        {state&&!state.rehearsal&&<p className="lead">The dollar is real. It started on 1 January 2027 at 1:00 AM Lagos time.</p>}
        {state?.rehearsal&&<p className="lead">This is the rehearsal dollar. The real one is lit on 1 January.</p>}</div>
        {state&&<Counts state={state}/>}</div>
    </section>
    <section id="hands" className="band">
      <h2>Who works in this room</h2>
      <dl id="who">{who.map(([name,text])=><div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
    </section>
    <footer className="band"><p>Built for <a href="https://fly.io/hackmas/">Fly.io's Hack-mas</a>. The room is modelled and lit in Blender, then mixed live in your browser. The music is Silent Night, played on recorded harp, strings, horn and bells from Versilian Studios' free library. It fills out as the dollar burns.</p></footer>
  </>
}
