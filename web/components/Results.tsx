import earlierLetter from '../public/example.json'
import {useState,useEffect,useLayoutEffect,useRef} from 'react'
import {readLetter,type Result,type Letter,type Night,type Receipt,type ObjectOnShelf} from '../lib/door'
import {cost,counted,clock,dateText,life,morning,priceText,safeUrl,tall,finalNight} from './display'
import type {Scene} from './Room'

const image=async (url:string)=>createImageBitmap(await(await fetch(url)).blob())
async function receipt(scene:Scene,title:string,r:Receipt){
  const W=1080,H=1350,c=document.createElement('canvas')
  c.width=W;c.height=H
  const g=c.getContext('2d')!
  await Promise.all(['400 30px "IBM Plex Mono"','500 30px "IBM Plex Mono"','400 30px Head'].map(f=>document.fonts.load(f)))
  g.fillStyle='#050302';g.fillRect(0,0,W,H)
  const room=scene.engine
  if(room){
    const p=room.where.top(),k=document.querySelector<HTMLCanvasElement>('#room')!,d=k.width/k.clientWidth
    const w=Math.min(k.clientWidth*.96,tall()?300:430),h=w*640/W
    const x=Math.max(0,Math.min(k.clientWidth-w,p.x-w*.60)),y=Math.max(0,Math.min(k.clientHeight-h,p.y-h*.42))
    room.draw(16)
    g.drawImage(k,x*d,y*d,w*d,h*d,0,0,W,640)
  }else{
    const p=document.querySelector<HTMLImageElement>('#poster img')
    if(p?.naturalWidth)g.drawImage(p,0,0,W,H)
  }
  const paper=await image('/room/paper.webp').catch(()=>null)
  const X=90,Y=560,PW=900,PH=730
  g.save();g.shadowColor='rgba(0,0,0,.7)';g.shadowBlur=60;g.shadowOffsetY=18
  g.beginPath();g.moveTo(X,Y)
  for(let i=0;i<=45;i++)g.lineTo(X+i*PW/45,Y+(i%2?0:9))
  g.lineTo(X+PW,Y+PH)
  for(let i=45;i>=0;i--)g.lineTo(X+i*PW/45,Y+PH-(i%2?0:9))
  g.closePath();g.fillStyle='#eadfc8';g.fill();g.restore()
  g.save();g.clip()
  if(paper)g.drawImage(paper,X,Y,PW,PW*paper.height/paper.width)
  g.restore()
  g.fillStyle='#22170c';g.font='400 64px Head';g.fillText('Tallow',X+60,Y+100)
  g.font='400 27px "IBM Plex Mono"';g.fillStyle='#6b563b';g.textAlign='right'
  const now=new Date(r.made_at??Date.now())
  g.fillText(now.toLocaleDateString('en-GB',{day:'numeric',month:'long'})+', '+now.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}),X+PW-60,Y+96)
  const rows=[[title,''],['Agreed',priceText(r.price)+'¢'],[counted(r),cost(r.cost)+'¢'],
    ['Given back',cost(Math.max(0,r.price-r.cost))+'¢'],['Time',+r.seconds.toFixed(2)+' s']]
  let y=Y+178
  g.font='400 33px "IBM Plex Mono"'
  const line=()=>{g.strokeStyle='rgba(60,38,16,.28)';g.lineWidth=1.5;g.beginPath();g.moveTo(X+60,y-42);g.lineTo(X+PW-60,y-42);g.stroke()}
  rows.forEach(([a,b],i)=>{
    line();g.textAlign='left';g.fillStyle=i?'#4a3722':'#22170c';g.fillText(a,X+60,y)
    g.textAlign='right';g.fillStyle='#22170c';g.fillText(b,X+PW-60,y);y+=64
  })
  line();g.textAlign='left';g.fillStyle='#4a3722';g.font='400 27px "IBM Plex Sans"'
  const lines=['']
  for(const word of ('Checked: '+r.check).split(' ')){
    const next=(lines.at(-1)+' '+word).trim()
    if(g.measureText(next).width>540)lines.push(word)
    else lines[lines.length-1]=next
  }
  lines.forEach((l,i)=>g.fillText(l,X+60,y+6+i*36,540))
  g.fillStyle='#6b563b'
  if(scene.state&&!r.made_at)g.fillText(life(scene.state.life_cents)+' cents of wax left.',X+60,Y+PH-62)
  g.font='400 20px "IBM Plex Mono"';g.fillText('trytallow.vercel.app',X+60,Y+PH-28)
  const seal=await image('/room/seal.webp').catch(()=>null)
  if(seal)g.drawImage(seal,X+PW-292,Y+PH-262,236,236)
  return c.toDataURL('image/png')
}

const Tick=()=><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.500 9.500 18 20 6.500"/></svg>
export type Sheet={kind:'voice'|'page'|'robbery';result:Result;example?:boolean}|{kind:'receipt';night:Night}|{kind:'object';item:ObjectOnShelf}|{kind:'all';items:ObjectOnShelf[]}
function ObjectResult({item:o}:{item:ObjectOnShelf}){
  const label=({passed:'every check passed',partly:'done, and one thing needs your eyes',failed:'a check failed'} as Record<string,string>)[o.check]||o.check
  const mine=o.by==='victor',url=mine&&safeUrl(o.public_url)
  return <div className="out"><img className="obj" src={'/room/obj-'+o.kind+'.webp'} alt=""/><div>
    <h2 id="sheet-t">{o.title}</h2><p className="p">{mine?(o.note||'Victor asked for this.'):'Made for a visitor. What they said or pasted is never shown.'}</p>
    <dl className="kv"><dt>{counted(o)}</dt><dd className="num">{cost(o.cents)}¢</dd>
      <dt>Finished</dt><dd>{dateText(o.finished_at)}, {clock(o.finished_at)}</dd><dt>Check</dt><dd>{label}</dd></dl>
    {mine&&o.links?.length?<p className="p">{o.links.map((link,i)=><a key={link} href={safeUrl(link)} target="_blank" rel="noopener noreferrer">Clip {i+1} </a>)}</p>:url&&<div className="row" style={{marginTop:22}}><a className="b1" href={url} rel="noopener noreferrer" target="_blank">Open the file</a></div>}
  </div></div>
}
function Morning({night:n}:{night:Night}){
  return <div className="out" style={{gridTemplateColumns:'minmax(0,640px)'}}>
    <article className="leaf" style={{width:'min(640px,100%)'}}>
      <h2 id="sheet-t">{morning(n)?'The morning receipt':'The receipt'}</h2>
      <p className="f">{dateText(n.started_at)}, {clock(n.started_at)} to {clock(n.ended_at)} Lagos time</p>
      <div className="night-totals">
        <img src="/room/seal.webp" width="74" height="74" alt=""/>
        <dl>
          <div><dt>Agreed</dt><dd className="num">{priceText(n.receipt.agreed)}¢</dd></div>
          <div><dt>Used · {finalNight(n)?"Fly.io":"Tallow"}</dt><dd className="num">{n.receipt.cost.toFixed(4)}¢</dd></div>
          {finalNight(n)&&n.receipt.tallow!=null&&<div><dt>Tallow’s count</dt><dd className="num">{n.receipt.tallow.toFixed(4)}¢</dd></div>}
          <div><dt>Given back</dt><dd className="num">{n.receipt.given_back.toFixed(4)}¢</dd></div>
        </dl>
      </div>
      <ol>{n.receipt.rows.map(r=><li key={r.id}>
        <p style={{display:'flex',justifyContent:'space-between',gap:16}}><span>{r.ask}</span><span className="num" style={{fontSize:16}}>{cost(r.cost)}¢</span></p>
        <small style={{color:r.check==='partly'?'#8a4a14':''}}>{r.check==='passed'&&<Tick/>}{r.note} · {counted(r.cost_is?r:{settled:finalNight(n)})}{r.tallow!=null&&<> {r.cost.toFixed(4)}¢ · Tallow {r.tallow.toFixed(4)}¢</>}</small>
        {r.links?r.links.map((url,i)=><a key={url} href={safeUrl(url)} target="_blank" rel="noopener noreferrer">Clip {i+1} </a>):safeUrl(r.public_url)&&<a href={safeUrl(r.public_url)} target="_blank" rel="noopener noreferrer">Open the file</a>}
      </li>)}</ol>
    </article>
  </div>
}
function FileResult({scene,sheet}:{scene:Scene;sheet:Extract<Sheet,{result:Result}>}){
  const {kind,result}=sheet
  const [png,setPng]=useState(''),[letter,setLetter]=useState<Letter>(),[error,setError]=useState('')
  const url=safeUrl(result.file_url),r=result.receipt
  const film=kind==='voice',rob=kind==='robbery'
  useEffect(()=>{
    let active=true
    void receipt(scene,film?'A film':rob?'A robbery, stopped':'A page, read',r).then(src=>{
      if(active)setPng(src)
    }).catch(()=>{if(active)setError("The receipt picture couldn't be made.")})
    if(kind==='page'&&url==='/example.json')setLetter(earlierLetter)
    else if(kind==='page'&&url)void readLetter(url).then(l=>{if(active)setLetter(l)}).catch(()=>{
      if(active)setError("I couldn't open the letter. It expires after 24 hours.")
    })
    return ()=>{active=false;scene.sound?.hush(1)}
  },[scene,kind,url,r,film,rob])
  const alt=counted(r)+'. '+cost(r.cost)+' cents of '+priceText(r.price)+' agreed.'
  return <div className="out" style={rob?{gridTemplateColumns:'auto'}:undefined}>
    {film&&<div className="film"><video controls playsInline autoPlay src={url} poster={safeUrl(result.preview_url)}
      onPlay={()=>scene.sound?.hush(.1)} onPause={()=>scene.sound?.hush(1)} onEnded={()=>scene.sound?.hush(1)}/></div>}
    {kind==='page'&&<article className="leaf">
      <h2 id="sheet-t">{letter?.title??'A page, read'}</h2>
      <p className="f">{letter?.from}</p>
      <ol>{letter?.points.map((p,i)=><li key={i}><p>{p.say}</p><q>{p.quote}</q><small><Tick/>Found on the page, word for word</small></li>)}</ol>
    </article>}
    <div>
      {sheet.example&&<p className="p">Example made earlier. {alt}</p>}
      {film&&sheet.example&&<h2 id="sheet-t">Victor’s film</h2>}
      {film&&!sheet.example&&<><h2 id="sheet-t">Here is your film.</h2><p className="p">The flame moves with your voice, and the night turns to morning while you talk. Upright and ready to post. Films are deleted after 24 hours.</p></>}
      {rob&&<h2 id="sheet-t" className="sr">Receipt</h2>}
      {letter&&<p className="p">{letter.points.length===1?'One point was written.':letter.points.length+' points were written.'}{' '}
        {!letter.thrown_out?'Every quote was found on the page, word for word.':letter.thrown_out===1?
          "One quote wasn't on the page word for word, so plain code threw that point out.":
          letter.thrown_out+" quotes weren't on the page word for word, so plain code threw those points out."}</p>}
      {error&&<p className="err" role="alert">{error}</p>}
      {png?<img className="rc" style={rob?{width:'min(420px,84vw)',transform:'none'}:undefined} alt={alt} src={png}/>:<p>{alt}</p>}
      <div className="row">
        {film&&url&&<a className="b1" href={url} download="tallow-film.mp4">Save the film</a>}
        {png&&<a className={film?'b2':'b1'} href={png} id="rcs" download="tallow-receipt.png">Save the receipt</a>}
      </div>
    </div>
  </div>
}

export function Results({scene,sheet,close}:{scene:Scene;sheet:Sheet;close:()=>void}){
  const box=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const last=document.activeElement as HTMLElement|null,s=box.current!
    document.body.classList.add('paper')
    document.documentElement.style.overflow='hidden'
    const h=s.querySelector('h2')??s
    h.tabIndex=-1
    h.focus({preventScroll:true})
    s.scrollTop=0
    return ()=>{
      document.body.classList.remove('paper')
      document.documentElement.style.overflow=''
      last?.focus({preventScroll:true})
    }
  },[])
  return <div ref={box} id="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-t"
    onClick={e=>{if(e.target===box.current)close()}}
    onKeyDown={e=>{
      if(e.key!=='Tab')return
      const items=Array.from(box.current!.querySelectorAll<HTMLElement>('button,a[href],video'))
      const i=items.indexOf(document.activeElement as HTMLElement)
      if(e.shiftKey&&i<=0){e.preventDefault();items.at(-1)?.focus()}
      else if(!e.shiftKey&&i===items.length-1){e.preventDefault();items[0]?.focus()}
    }}>
    {sheet.kind==='object'?<ObjectResult item={sheet.item}/>:sheet.kind==='receipt'?<Morning night={sheet.night}/>:
      sheet.kind==='all'?<div className="out" style={{gridTemplateColumns:'minmax(0,620px)'}}><div>
        <h2 id="sheet-t">Everything it made</h2>
        <table className="tab"><tbody>{sheet.items.map(o=><tr key={o.id}><td><button onClick={()=>scene.open(o)}>{o.title}</button></td><td className="num">{counted(o)} · {cost(o.cents)}¢</td></tr>)}</tbody></table>
      </div></div>:<FileResult scene={scene} sheet={sheet}/>}
    <button className="x" aria-label="Close" onClick={close}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19" fill="none"/></svg></button>
  </div>
}
