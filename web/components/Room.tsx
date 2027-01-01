import {useEffect, useState} from 'react'
import type {ObjectOnShelf, State} from '../lib/door'
import {cost, counted, life, tall} from './display'

type Sound = typeof import('../lib/sound.js')
type Box = {x:number;y:number;w:number;h:number}
type Engine = {
  state:{life:number;shown:number;skyShown:number;lit:number;scrub:number|null;cellA:number[]}
  where:{sheet:()=>Box & {portrait:boolean};top:()=>Box;topAt:(v:number)=>Box;cell:(n:number)=>Box;cat:()=>Box}
  lifeFromY:(y:number)=>number
  set:(change:object)=>void
  shelf:(kinds:string[])=>void
  preload:(kind:string)=>void
  slotOf:(index:number)=>number
  destroy:()=>void
  draw:(ms:number)=>void
}
function position(b:HTMLElement,r:Box){
  Object.assign(b.style,{left:r.x+'px',top:r.y+'px',width:r.w+'px',height:Math.max(44,r.h)+'px'})
}

// Only the canvas, meter and cabinet hit targets change at frame rate.
export class Scene {
  engine:Engine|null=null
  sound?:Sound
  state?:State
  burning=false
  replaying=false
  hinted=false
  active=false
  cells:ObjectOnShelf[]=[]
  settings:Record<string,unknown>={}
  timer=0
  open:(o:ObjectOnShelf)=>void=()=>{}
  change(fields:Record<string,unknown>){
    Object.assign(this.settings,fields)
    if('sky' in fields){
      document.getElementById('stage')?.classList.toggle('sunrise',fields.sky!=null&&Number(fields.sky)<=8)
    }
    this.engine?.set(fields)
    if(!this.engine&&typeof fields.life==='number')this.sound?.follow(fields.life,fields.life>0?1:0)
  }
  refresh(s:State){
    this.state=s
    if(!this.replaying&&!this.burning){
      this.change({life:s.life_cents,awake:s.awake,out:s.life_cents<=0})
      if(this.engine?.state.scrub==null)this.shelf(s.shelf)
    }
  }
  hint(off:boolean){
    document.getElementById('hint')?.classList.toggle('off',off||this.hinted||!this.state?.life_cents)
  }
  reset(){
    this.replaying=this.burning=false
    clearTimeout(this.timer)
    this.sound?.stir(0)
    this.change({scrub:null,sky:null,job:null,flareTo:0,leanTo:0,litTo:1,revealTo:0})
    if(this.state)this.refresh(this.state)
    this.hint(false)
  }
  shelf(items:ObjectOnShelf[]){
    const next=items.slice(-12)
    if(this.cells.length===next.length&&next.every((item,i)=>this.cells[i]===item))return
    this.cells=next
    this.engine?.shelf(next.map(o=>o.kind))
    this.layout()
  }
  layout=()=>{
    const r=this.engine,c=document.getElementById('cells')
    if(!r||!c)return
    const slots:(ObjectOnShelf|null)[]=Array(12).fill(null)
    this.cells.forEach((item,i)=>{slots[r.slotOf(i)]=item})
    const current=document.activeElement
    const focused=c.contains(current)?current?.getAttribute('data-object'):null
    c.replaceChildren(...slots.map((o,i)=>{
      if(!o)return document.createElement('i')
      const b=document.createElement('button'),span=document.createElement('span'),strong=document.createElement('b')
      b.type='button'
      b.dataset.object=o.id
      strong.textContent=cost(o.cents)+' cents'
      span.append(o.title,strong)
      b.append(span)
      b.setAttribute('aria-label',o.title+'. '+strong.textContent+'. '+counted(o)+'. Open')
      b.onclick=()=>this.open(o)
      position(b,r.where.cell(i))
      return b
    }))
    if(focused)Array.from(c.querySelectorAll('button')).find(b=>b.dataset.object===focused)?.focus({preventScroll:true})
    position(document.getElementById('catb')!,r.where.cat())
    this.frame()
  }
  frame=()=>{
    const r=this.engine,m=document.getElementById('meter')
    if(!r||!m)return
    const sheet=document.getElementById('real-list')
    if(sheet){
      const {x,y,w,h,portrait}=r.where.sheet()
      sheet.style.transform='matrix('+[w/760,portrait?-.025*w/760:.02*w/760,portrait?-.01*h/840:-.09*h/840,h/840,x,y].join(',')+')'
      // The paper is lit by the room shader. Only the ink sits above it.
      const day=Math.min(1,Math.max(0,(76-r.state.skyShown)/72))
      sheet.style.opacity=String(.74+.1*day+.06*r.state.lit)
    }
    this.sound?.follow(r.state.skyShown,r.state.lit)
    const v=Math.max(0,r.state.shown),ahead=r.state.scrub!=null,p=r.where.top(),b=r.where.topAt(2),portrait=tall()
    position(m,{x:p.x,y:p.y,w:portrait?52:64,h:Math.max(48,b.y-p.y+30)})
    const value=life(v,this.burning)
    const label=document.getElementById('cents')!,caption=document.getElementById('centsay')!
    if(label.textContent!==value+'¢'){
      label.textContent=value+'¢'
      m.setAttribute('aria-valuenow',String(v))
      m.setAttribute('aria-valuetext',value+' cents left')
    }
    const status=ahead?(v<.005?(portrait?'the end':'the last morning'):(portrait?'later':'looking ahead')):'left'
    if(caption.textContent!==status)caption.textContent=status
    const hint=document.getElementById('hint')!
    hint.style.left=(p.x+(portrait?22:34))+'px'
    hint.style.top=Math.min(b.y-(portrait?46:78),document.getElementById('stage')!.clientHeight-44)+'px'
  }
  look=(v:number)=>{
    const s=this.state
    if(!s||this.burning||this.replaying||s.life_cents<=0)return
    this.hinted=true
    this.hint(true)
    clearTimeout(this.timer)
    this.change({scrub:v})
    this.shelf(s.shelf.filter(o=>o.life_after>=v))
  }
  release=()=>{
    clearTimeout(this.timer)
    this.timer=window.setTimeout(()=>{
      this.change({scrub:null})
      if(this.state)this.shelf(this.state.shelf)
    },(this.engine?.state.scrub??100)<8?3800:900)
  }
}

export function Room({scene,children,poster}:{scene:Scene;children:React.ReactNode;poster:React.ReactNode}){
  const [ready,setReady]=useState(false)
  const [music,setMusic]=useState(false)
  const [tuned,setTuned]=useState(false)
  const say=(text:string)=>document.getElementById('live')?.replaceChildren(text)
  useEffect(()=>{
    let alive=true
    const lost=()=>{
      scene.engine?.destroy()
      scene.engine=null
      document.getElementById('cells')?.replaceChildren()
      if(alive)setReady(false)
    }
    const canvas=document.getElementById('room')!
    const first=document.querySelector<HTMLImageElement>('#poster img')
    const painted=(first?.decode()??Promise.resolve()).catch(()=>{}).then(()=>
      new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    // Use the existing room context so a blocked autoplay never starts a second track.
    const listeners=new AbortController()
    void painted.then(()=>import('../lib/sound.js')).then(s=>{
      if(!alive)return
      scene.sound=s
      if(!(window.AudioContext||'webkitAudioContext' in window))return
      sound()
      const audio=s._test().A as AudioContext|null
      if(!audio)return
      const gestures=new AbortController()
      listeners.signal.addEventListener('abort',()=>gestures.abort())
      const sync=()=>{
        if(!scene.active||audio.state!=='running')return
        setMusic(true)
        setTuned(true)
        gestures.abort()
      }
      const retry=(e:Event)=>{
        if(!scene.active||!e.isTrusted||document.hidden)return
        if(e.target instanceof Element&&e.target.closest('#sound'))return
        if(e instanceof KeyboardEvent&&(e.repeat||e.ctrlKey||e.metaKey||e.altKey||
          ['Shift','Control','Alt','Meta','Escape','Tab'].includes(e.key)))return
        void audio.resume().catch(()=>{})
      }
      const options={signal:gestures.signal,capture:true}
      audio.addEventListener('statechange',sync,{signal:listeners.signal})
      document.addEventListener('click',retry,options)
      document.addEventListener('keydown',retry,options)
      sync()
    }).catch(()=>{if(alive)say('Music is unavailable.')})
    void painted.then(()=>import('../lib/room.js')).then(async mod=>{
      if(!alive)return
      const engine=await mod.createRoom(canvas,{
        base:'/room/',onLayout:()=>requestAnimationFrame(scene.layout)
      }) as unknown as Engine
      if(!alive){engine.destroy();return}
      scene.engine=engine
      const v=scene.state?.life_cents??100
      engine.set({life:v,shown:v,skyShown:v,onframe:scene.frame,onlost:lost,...scene.settings})
      engine.shelf(scene.cells.map(o=>o.kind))
      engine.state.cellA.fill(1)
      scene.layout()
      setReady(true)
    }).catch(()=>{if(alive)lost()})
    return ()=>{
      alive=false
      listeners.abort()
      clearTimeout(scene.timer)
      if(scene.active){scene.sound?.toggle();scene.active=false}
      scene.engine?.destroy()
      scene.engine=null
    }
  },[scene])
  function sound(){
    const snd=scene.sound
    if(!snd)return
    const audio=snd._test().A as AudioContext|null
    if(scene.active&&!music&&audio){
      void audio.resume().catch(()=>say('Press Play music to try again.'))
      return
    }
    const on=snd.toggle()
    scene.active=on
    const playing=on&&(snd._test().A as AudioContext|null)?.state==='running'
    setMusic(playing)
    if(playing||!on){
      setTuned(true)
      say(on?'Music and room sounds are on.':'All sound is off.')
    }
    if(!on)return
    if(!scene.engine&&scene.state)snd.follow(scene.state.life_cents,scene.state.life_cents>0?1:0)
    snd.started()?.catch(()=>{
      if(!scene.active)return
      scene.active=false
      snd.toggle()
      setMusic(false)
      say('The music could not load. Press again to try once more.')
    })
  }
  return <>
    {poster}
    <canvas id="room" role="img" aria-label="A room at night, lit by one candle. A ginger cat sleeps on the windowsill, snow falls on a village outside, and a wooden cabinet on the wall holds the finished jobs."/>
    <header><a className="mark" href="#" aria-label="Tallow, start again"><svg viewBox="0 0 24 34" width="17" height="24" aria-hidden="true"><path d="M12 1c1.2 4.6 6 7.3 6 12.6A6 6 0 0 1 12 20a6 6 0 0 1-6-6.4C6 8.900 10.600 6.200 12 1Z"/><path d="M6 24h12v9H6z"/></svg><span>Tallow</span></a>
      <nav><span id="tune" aria-hidden="true" className={tuned?'off':''}>Silent Night, by the fire<svg viewBox="0 0 60 30"><path d="M3 20C18 28 38 26 55 12M43 9l13 2-4 13"/></svg></span><button id="sound" type="button" onClick={sound} className={music?'on':''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5.500L19 3.500V16"/><ellipse cx="6.500" cy="18" rx="2.600" ry="2.100"/><ellipse cx="16.500" cy="16" rx="2.600" ry="2.100"/></svg><span>{music?'Stop music':'Play music'}</span></button><a href="#how">How it works</a></nav></header>
    {children}
    <div id="cells"/>
    <button id="catb" hidden={!ready} title="Asleep. Not on the bill." type="button" aria-label="The cat" onClick={()=>{scene.sound?.purr();say('The cat is asleep.')}}/>
    <div id="meter" hidden={!ready} role="slider" tabIndex={0} aria-label="The candle: how much of its dollar is left. Move it to look ahead" aria-valuemin={0} aria-valuemax={100}
      onPointerDown={e=>{
        const r=scene.engine
        if(!r||scene.burning||scene.replaying)return
        const m=e.currentTarget,stage=document.getElementById('stage')!
        m.setPointerCapture(e.pointerId)
        const offset=e.clientY-r.where.top().y-stage.getBoundingClientRect().top
        const move=(ev:PointerEvent)=>scene.look(r.lifeFromY(ev.clientY-stage.getBoundingClientRect().top-offset))
        m.addEventListener('pointermove',move)
        m.addEventListener('lostpointercapture',()=>{m.removeEventListener('pointermove',move);scene.release()},{once:true})
      }}
      onKeyDown={e=>{
        if(!scene.engine||scene.burning||scene.replaying||!scene.state)return
        const d:Record<string,number>={ArrowDown:-5,ArrowLeft:-5,ArrowUp:5,ArrowRight:5,PageDown:-20,PageUp:20}
        let v=scene.engine.state.scrub??scene.state.life_cents
        if(Object.hasOwn(d,e.key))v+=d[e.key]
        else if(e.key==='Home')v=100
        else if(e.key==='End')v=0
        else return
        e.preventDefault()
        scene.look(Math.max(0,Math.min(100,v)))
        scene.release()
      }}>
      <span className="rule"/><span className="lab"><b id="cents"/><i id="centsay">left</i></span>
    </div>
    <div id="hint" aria-hidden="true" style={{display:ready?undefined:'none'}}><svg viewBox="0 0 60 34"><path d="M58 9C38 2 18 8 6 26M4 14l1.500 13 12-4"/></svg>drag me down</div>
    <div id="live" className="sr" role="log" aria-live="polite" aria-relevant="additions"/>
  </>
}
