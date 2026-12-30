import {useEffect, useRef, useState} from 'react'
import * as door from '../lib/door'
import type {Scene} from './Room'
import {calm, clock, cost, listSize, morning, pause, priceText} from './display'

export const objects:Record<door.Action,door.Kind>={page:'letter',voice:'film',robbery:'robbery'}
export function announce(text:string){
  const line=document.createElement('p')
  line.textContent=text
  document.getElementById('live')?.append(line)
}
export type Running={kind:door.Action;id:string;offer:door.Quote;start:number}
type Complete=(job:door.Job)=>void
const wait=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms))
export function Burn({scene,run,finish}:{scene:Scene;run:Running;finish:Complete}){
  const [steps,setSteps]=useState<door.Step[]>([]),[warning,setWarning]=useState('')
  const done=useRef(finish)
  done.current=finish
  const {kind,id,offer,start}=run
  useEffect(()=>{
    let dead=false,frame=0,shown=0,amount=0,target=0,failures=0
    const rob=kind==='robbery'
    scene.burning=true
    scene.hint(true)
    scene.change({awake:'porch',job:id,kind:objects[kind],reveal:0,revealTo:0,flareTo:rob?1.5:.75,leanTo:-1})
    const n=document.getElementById('live-c')!,bar=document.getElementById('barw')!
    const draw=()=>{
      if(dead)return
      const v=target-amount
      amount=calm()||v<.00001?target:amount+v*.16
      n.textContent=cost(amount)
      bar.style.width=Math.min(100,100*amount/offer.price_cents)+'%'
      scene.change({life:Math.max(0,start-amount)})
      if(amount!==target)frame=requestAnimationFrame(draw)
    }
    async function poll(){
      while(!dead){
        const then=performance.now()
        let j:door.Job
        try{
          j=await door.job(id)
        }catch(error){
          if(dead)return
          if(error instanceof door.Refusal){
            done.current({state:'failed',reason:error.message,cents_live:target,events:[],result:null})
            return
          }
          if(++failures===3)setWarning("I lost sight of the job. It still can't cost more than "+priceText(offer.price_cents)+" cents.")
          await wait(failures>=3?3000:600)
          continue
        }
        if(dead)return
        failures=0
        setWarning('')
        target=Math.max(target,Math.min(offer.price_cents,j.cents_live))
        cancelAnimationFrame(frame)
        draw()
        if(j.events.length>shown){
          for(const e of j.events.slice(shown)){
            announce(e.say)
            if(e.type==='woke'){
              scene.sound?.strike()
              if(rob)scene.sound?.stir(1)
            }
            scene.change({flareTo:e.type==='checking'?.4:rob?1.7:e.type==='making'?.75:.65,leanTo:-1})
          }
          shown=j.events.length
          setSteps(j.events)
          scene.change({revealTo:Math.min(.92,shown/(rob?4:7)*.92)})
        }
        if(['failed','lost','partly','stopped','done','refused'].includes(j.state)){
          cancelAnimationFrame(frame)
          amount=target
          draw()
          if(j.result&&rob&&j.state==='stopped'){
            scene.sound?.stir(0)
            scene.sound?.snuff()
            scene.change({litTo:.02,flareTo:0,revealTo:1})
            await pause(1100)
            if(dead)return
            scene.change({litTo:1,leanTo:0,job:null,revealTo:0})
            scene.sound?.strike()
          }else if(j.result&&j.state==='done'){
            scene.change({revealTo:1.05,flareTo:.2,leanTo:0})
            scene.sound?.stamp()
            await pause(900)
          }else scene.change({revealTo:0,flareTo:0,leanTo:0,job:null})
          if(!dead)done.current(j)
          return
        }
        await wait(Math.max(0,600-(performance.now()-then)))
      }
    }
    void poll()
    return ()=>{dead=true;cancelAnimationFrame(frame);scene.sound?.stir(0)}
  },[scene,kind,id,start,offer])
  return <>
    <div className="bar"><i id="barw"/></div>
    <p className="small num" style={{marginTop:10}}>of {priceText(offer.price_cents)}¢ agreed</p>
    {warning&&<p className="err" role="alert">{warning}</p>}
    <ol className="steps" id="steps">{steps.map((e,i)=><li key={i}><span>{e.say}</span><b>{cost(e.cents)}</b></li>)}</ol>
  </>
}

export function Replay({scene,night:n,finish,back}:{scene:Scene;night:door.Night;finish:()=>void;back:()=>void}){
  const [active,setActive]=useState<door.Step&{job:string|null}>()
  const [finished,setFinished]=useState<string[]>([])
  const skip=useRef(false),onDone=useRef(finish)
  onDone.current=finish
  useEffect(()=>{
    let dead=false,elapsed=0
    const start=Date.parse(n.started_at),span=Math.max(1,Date.parse(n.ended_at)-start)
    const completed:string[]=[]
    const items=scene.state?.shelf??[]
    const prior=items.filter(o=>Date.parse(o.finished_at)<start)
    const showShelf=()=>scene.shelf([...prior,...items.filter(o=>completed.includes(o.id))])
    const display=document.getElementById('nclock')!
    const go=async(to:number,ms:number)=>{
      const then=performance.now(),from=elapsed
      while(!skip.current&&!dead&&!calm()){
        const k=Math.min(1,(performance.now()-then)/ms)
        elapsed=from+(to-from)*k
        display.textContent=clock(start+elapsed)
        if(k>=1)break
        await new Promise(r=>requestAnimationFrame(r))
      }
      elapsed=to
      if(!dead)display.textContent=clock(start+to)
    }
    async function play(){
      scene.replaying=true
      scene.hint(true)
      showShelf()
      scene.change({life:n.start_life,awake:null,flareTo:0,job:null,revealTo:0,sky:100})
      n.list.slice(0,2).forEach(item=>scene.engine?.preload(item.kind))
      await go(0,700)
      for(const e of n.events){
        if(dead)break
        const delta=e.t_ms-elapsed
        if(calm()&&!skip.current)await wait(250)
        await go(e.t_ms,delta>6000?1700:Math.min(1500,Math.max(150,620+delta*.009)))
        if(dead)break
        scene.change({life:Math.max(0,n.start_life-e.cents),sky:100-Math.pow(Math.min(1,e.t_ms/span),2.2)*96})
        if(!skip.current){
          setActive(e)
          announce(e.say)
        }
        if(e.type==='asleep'){
          scene.change({awake:null,job:null,flareTo:0,leanTo:0})
          continue
        }
        if(e.type==='woke'){
          scene.change({awake:'house',flareTo:.5})
          if(!skip.current)scene.sound?.strike()
          continue
        }
        const item=n.list.find(x=>x.id===e.job)
        if(!item)continue
        const events=n.events.filter(x=>x.job===e.job)
        const i=events.indexOf(e)
        if(i===0){
          scene.change({awake:'house',job:e.job,kind:item.kind,reveal:0,flareTo:.9,leanTo:-1})
          const next=n.list[n.list.indexOf(item)+1]
          if(next)scene.engine?.preload(next.kind)
        }
        scene.change({revealTo:(i+1)/events.length*1.02,flareTo:e.type==='checking'?.4:.75})
        if(e.type==='sealed'||e.type==='failed'||e.type==='stopped'){
          if(!skip.current&&e.type==='sealed'){
            scene.sound?.stamp()
            await go(elapsed,900)
          }
          if(dead)break
          completed.push(item.id)
          setFinished([...completed])
          showShelf()
          scene.change({revealTo:0,flareTo:0,job:null})
        }
      }
      if(dead)return
      scene.change({sky:4,awake:null})
      await go(span,1500)
      if(!skip.current)await pause(900)
      if(!dead)onDone.current()
    }
    void play()
    return ()=>{dead=true}
  },[scene,n])
  return <>
    <ol className="list" id="nlist">{n.list.map(j=>{
      const row=n.receipt.rows.find(r=>r.id===j.id)
      const sealed=row&&finished.includes(j.id)
      return <li key={j.id} id={'L-'+j.id} className={sealed?'done':active?.job===j.id?'on':''}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18"/><path className="t" d="M7 12.500 11 17 20 4"/></svg>
        <span>{j.ask}</span><b className="num">{sealed?cost(row.cost):priceText(j.price_cents)}¢</b>
        <em>{active?.job===j.id&&active.say}</em>
      </li>})}
    </ol>
    <p className="zz" id="zz">{active?(active.job?null:active.say):listSize(n)+'. '+priceText(n.receipt.agreed)+' cents agreed.'}</p>
    <div className="quiet"><button id="n-skip" onClick={()=>{skip.current=true}}>{morning(n)?'Skip to the morning':'Skip to the receipt'}</button><button id="n-back" onClick={back}>Back</button></div>
  </>
}
