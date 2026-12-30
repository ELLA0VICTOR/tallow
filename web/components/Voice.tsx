import {useEffect, useRef, useState} from 'react'
import type {Scene} from './Room'
import {calm} from './display'

interface Props {
  scene: Scene
  back:()=>void
  submit:(audio:Blob,seconds:number)=>void
  busy:boolean
  message:string
  voices?:{url:string;seconds:number}[]
}
export function Voice({scene,back,submit,busy,message,voices=[]}:Props){
  const [error,setError]=useState('')
  const [recording,setRecording]=useState(false)
  const [opening,setOpening]=useState(false)
  const toggle=useRef<()=>void>(()=>{})
  const sample=useRef<AbortController|null>(null)
  async function useRecording(){
    if(recording||opening||busy||!voices.length)return
    setOpening(true)
    setError('')
    // Cycle through the approved samples without repeats on this visit.
    let index=Math.floor(Math.random()*voices.length)
    try{
      const next=sessionStorage.getItem('tallow:next-voice')
      if(next!==null&&voices[Number(next)])index=Number(next)
    }catch{}
    const item=voices[index]
    const ac=sample.current=new AbortController()
    try{
      const response=await fetch(item.url,{signal:ac.signal,credentials:'same-origin'})
      if(!response.ok)throw Error()
      const audio=await response.blob()
      if(!ac.signal.aborted){
        try{sessionStorage.setItem('tallow:next-voice',String((index+1)%voices.length))}catch{}
        submit(audio,item.seconds)
      }
    }catch{
      if(!ac.signal.aborted)setError("I couldn't open that recording. Try again.")
    }finally{
      if(!ac.signal.aborted)setOpening(false)
    }
  }
  useEffect(()=>{
    const cv=document.querySelector<HTMLCanvasElement>('#wave')!
    const g=cv.getContext('2d')!, clock=document.getElementById('clock')!
    const lv:number[]=[]
    let device:MediaStream|undefined, recorder:MediaRecorder|undefined, context:AudioContext|undefined
    let analyzer:AnalyserNode|undefined, timer=0, frame=0, start=0, cancelled=false, pending=false
    const data=new Float32Array(1024)
    function size(){cv.width=cv.clientWidth*2;cv.height=108;draw()}
    function draw(){
      const w=cv.width,h=cv.height
      g.clearRect(0,0,w,h)
      g.strokeStyle=recorder?'#f4e6c8':'rgba(244,234,214,.4)'
      g.lineWidth=2.4;g.lineCap='round'
      if(analyzer&&recorder){
        analyzer.getFloatTimeDomainData(data)
        let s=0
        for(const x of data)s+=x*x
        const peak=Math.min(1,Math.sqrt(s/data.length)*5)
        lv.push(peak)
        if(lv.length>w/7)lv.shift()
        if(!calm())scene.change({flareTo:peak*1.4})
        const left=Math.max(0,40-(performance.now()-start)/1000)
        clock.textContent='0:'+String(Math.ceil(left)).padStart(2,'0')
      }
      g.beginPath()
      const n=Math.floor(w/7)
      for(let i=0;i<n;i++){
        const v=(lv[lv.length-n+i]||0)*h*.46+1
        g.moveTo(i*7+3,h/2-v);g.lineTo(i*7+3,h/2+v)
      }
      g.stroke()
    }
    function tick(){if(!recorder)return;draw();frame=requestAnimationFrame(tick)}
    function stop(){
      const rec=recorder
      recorder=undefined
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      if(rec&&rec.state!=='inactive')rec.stop()
      device?.getTracks().forEach(t=>t.stop())
      device=undefined
      void context?.close()
      context=analyzer=undefined
      scene.change({flareTo:0})
      scene.sound?.hush(1)
      if(!cancelled){setRecording(false);setOpening(false)}
    }
    function finish(){
      const rec=recorder
      if(!rec)return
      const elapsed=performance.now()-start
      if(elapsed<1200){
        stop()
        setError("That was too short to catch. Hold on for a second or two.")
        return
      }
      pending=true
      rec.onstop=()=>{
        pending=false
        if(cancelled)return
        const audio=new Blob(chunks,{type:rec.mimeType})
        if(audio.size>4_000_000)setError("That was over 4 MB. Try a shorter recording.")
        else if(!audio.size)setError("I couldn't hear anything. Please try again.")
        else submit(audio,Math.min(40,Math.ceil(elapsed/1000)))
      }
      stop()
    }
    let chunks:Blob[]=[]
    async function begin(){
      if(pending||cancelled)return
      if(recorder)return finish()
      pending=true
      setOpening(true)
      setError('')
      scene.sound?.hush(0)
      try{
        // Allow the sound engine to fade completely before capturing a sample.
        const quiet=new Promise(resolve=>setTimeout(resolve,200))
        const mic=await navigator.mediaDevices.getUserMedia({audio:true})
        if(cancelled){mic.getTracks().forEach(t=>t.stop());return}
        device=mic
        context=new AudioContext()
        analyzer=context.createAnalyser()
        analyzer.fftSize=1024
        context.createMediaStreamSource(mic).connect(analyzer)
        await quiet
        if(cancelled||!device)return
        const rec=new MediaRecorder(device,{audioBitsPerSecond:128000})
        recorder=rec
        lv.length=0
        chunks=[]
        rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
        rec.onerror=()=>{if(rec===recorder){stop();setError('The recording stopped. Please try again.')}}
        rec.start()
        start=performance.now()
        timer=window.setTimeout(finish,40000)
        tick()
        setRecording(true)
      }catch{
        stop()
        if(!cancelled)setError("I can't reach a microphone here. Please allow microphone access and try again.")
      }finally{
        pending=false
        if(!cancelled)setOpening(false)
      }
    }
    toggle.current=begin
    function leave(){if(recorder||device){stop();setError('The microphone is off. Press again to record.')}}
    window.addEventListener('pagehide',leave)
    window.addEventListener('resize',size)
    size()
    return ()=>{
      cancelled=true
      sample.current?.abort()
      stop()
      window.removeEventListener('pagehide',leave)
      window.removeEventListener('resize',size)
    }
  },[scene,submit])
  return <>
    <p className="lede">Up to 40 seconds. It comes back as a film with your voice and every word on screen.</p>
    <div className="rec">
      <button className={recording?'dot on':'dot'} id="dot" disabled={busy||opening} onClick={()=>toggle.current()} aria-label={recording?'Stop recording':'Start recording'}/>
      <canvas id="wave" aria-hidden="true"/><b id="clock">0:40</b>
    </div>
    <p className="sr" aria-live="polite">{recording?'Recording. Press again to stop.':busy?'Checking the price.':''}</p>
    <p className="err" id="err" role="alert" hidden={!error&&!message}>{error||message}</p>
    <div className="quiet">{voices.length>0&&<button id="b-his" disabled={busy||opening||recording} onClick={useRecording}>Use one of Victor's recordings</button>}<button id="b-back" onClick={back}>Back</button></div>
  </>
}
