// The room's sound: real recordings, and Silent Night played on recorded instruments. Off until someone asks for it, and nothing is loaded before that.
// The carol is four layers in step with each other. follow() moves them with the sky: one harp at night, the whole orchestra at sunrise.
const BASE='/sound/', LAYERS=['candle','warm','voices','morning'], rnd=(a,b)=>a+Math.random()*(b-a), step=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)}
let A=null,S=null,on=false,ready=null,out,duck,music,fx,L={},bed={},raw={},room,beds
let dawn=.2,lit=1,heat=0,hushed=1,lastFollow=0,verses=[],used=[],snapT,verseT,gustT
const G=(to,v=1)=>{const g=A.createGain();g.gain.value=v;g.connect(to);return g}
const glide=(p,v,s)=>{const t=A.currentTime;p.cancelScheduledValues(t);p.setTargetAtTime(v,t,s)}
async function decode(n){ const b=await(raw[n]??=fetch(BASE+n+'.mp3').then(r=>{if(!r.ok)throw Error(n);return r.arrayBuffer()}).catch(e=>{delete raw[n];throw e})); return new Promise((y,x)=>A.decodeAudioData(b.slice(0),y,x)) }

/* ---------- the carol. Each verse is its own file with its own ringing end, so verses overlap and nothing is ever cut or looped */
function layerGain(n){ const d=dawn; return S.gain[n]*({candle:1-.22*step(.6,1,d),warm:.10+.90*step(.08,.5,d),voices:step(.34,.72,d),morning:step(.62,.95,d)})[n] }
function verse(i,at){ const v={i,at,src:[]}; verses.push(v); return v }
async function fill(v){ const id='ab'[v.i%2]
  for(const n of LAYERS){ let b; try{b=await decode(n+'-'+id)}catch{continue}
    if(!verses.includes(v))return; const first=v.at==null; if(first)v.at=A.currentTime+.15+S.pre
    const s=A.createBufferSource(); s.buffer=b; const lead=v.at-S.pre, late=A.currentTime+.06-lead; const g=G(L[n],late>0?0:1); s.connect(g)
    if(late>0){ if(late>b.duration-.5)continue; s.start(A.currentTime+.06,late); glide(g.gain,1,.9) } else s.start(lead)
    v.src.push(s); if(first)turnPage() } }
function turnPage(){ clearInterval(verseT); verseT=setInterval(()=>{ const v=verses.at(-1); if(!on||v.at==null)return
  if(A.currentTime>v.at+S.period-9)fill(verse(v.i+1,v.at+S.period)); verses=verses.filter(x=>x===verses.at(-1)||x.at==null||A.currentTime<x.at+S.period+6) },700) }
const now=()=>verses.find(v=>v.at!=null&&A.currentTime>=v.at&&A.currentTime<v.at+S.period)

/* ---------- the room under it */
function loopBed(name,vol){ const[from,len]=S.beds[name],g=G(fx,0),lap=2.4; bed[name]={g,vol}; let t=A.currentTime+.05
  const next=()=>{ if(!A)return; while(t<A.currentTime+4){ const s=A.createBufferSource(),e=G(g,0),skip=rnd(0,len*.45),d=len-skip; s.buffer=beds; s.connect(e); e.gain.setValueCurveAtTime(Float32Array.from({length:32},(_,i)=>Math.sin(i/31*Math.PI/2)),t,lap); e.gain.setValueCurveAtTime(Float32Array.from({length:32},(_,i)=>Math.cos(i/31*Math.PI/2)),t+d-lap,lap); s.start(t,from+skip,d); t+=d-lap } }; next(); setInterval(next,1000) }
const candleOut=()=>lit<.25
function roomLevels(s=.8){ if(!bed.wind)return; glide(bed.breath.g.gain,bed.breath.vol*(candleOut()?0:lit)*(1+heat*2.2),s); glide(bed.wind.g.gain,bed.wind.vol*(1-.7*step(.5,1,dawn)),s) }
function play(name,vol,{at=0,rate=1,pan=0,low=0}={}){ if(!on||!room)return; const list=S.room[name]; let k=0; if(list.length>1){do k=Math.floor(Math.random()*list.length);while(used.includes(k)); used.push(k); if(used.length>14)used.shift()}
  const[from,len]=list[k],s=A.createBufferSource(),g=G(fx,vol); s.buffer=room; s.playbackRate.value=rate; let n=s; if(low){const f=A.createBiquadFilter();f.type='lowpass';f.frequency.value=low;n.connect(f);n=f} if(pan&&A.createStereoPanner){const p=A.createStereoPanner();p.pan.value=pan;n.connect(p);n=p} n.connect(g); s.start(at||A.currentTime,from,len) }
function crackle(){ clearTimeout(snapT); if(!on)return; if(!candleOut()){ const one=(d=0)=>play('snap',.02*Math.pow(9,Math.random()**1.7)*lit,{at:A.currentTime+.02+d,rate:rnd(.82,1.22),pan:rnd(.05,.45),low:rnd(3200,11000)}); one(); if(Math.random()<.28+heat*.4)for(let i=0,d=0;i<1+Math.random()*4;i++)one(d+=rnd(.03,.17)) }
  snapT=setTimeout(crackle,60+-Math.log(1-Math.random())*(heat?170:1250)) }
function gust(){ clearTimeout(gustT); if(!on)return; if(bed.wind)bed.wind.vol=rnd(.05,.15); roomLevels(2.6); gustT=setTimeout(gust,rnd(5000,11000)) }

/* ---------- on and off */
async function load(){ S=await fetch(BASE+'score.json').then(r=>r.json()); for(const n of LAYERS)L[n]=G(music,layerGain(n)); beds=await decode('beds'); loopBed('breath',.075); loopBed('wind',.09); roomLevels(1); gust(); room=await decode('room'); crackle(); const v=verse(0,null); await fill(v); if(v.at==null)throw Error('no music') }
export function toggle(){ on=!on
  if(!A){ const C=window.AudioContext||window.webkitAudioContext, small=matchMedia('(max-width:700px)').matches; try{A=new C(small?{sampleRate:32000}:{})}catch{A=new C()}
    const lim=A.createDynamicsCompressor(); lim.threshold.value=-4;lim.knee.value=3;lim.ratio.value=12;lim.attack.value=.003;lim.release.value=.2; lim.connect(A.destination); out=G(lim,0); duck=G(out); music=G(duck); fx=G(out) }
  if(on){ A.resume(); ready??=load().catch(e=>{ready=null;throw e}); glide(out.gain,1,.12); if(S){crackle();gust()} } else { clearTimeout(snapT);clearTimeout(gustT); glide(out.gain,0,.07); setTimeout(()=>{if(!on)A.suspend()},450) }
  return on }
export const started=()=>ready
document.addEventListener('visibilitychange',()=>{ if(A&&on)document.hidden?A.suspend():A.resume() })

/* ---------- what the page tells it */
export function follow(sky,flame){ const t=performance.now(),d=1-Math.min(100,Math.max(0,sky))/100; if(!on||!S){dawn=d;lit=flame;return} if(t-lastFollow<140||(Math.abs(d-dawn)<.004&&Math.abs(flame-lit)<.03))return; lastFollow=t; dawn=d;lit=flame; for(const n of LAYERS)glide(L[n].gain,layerGain(n),.5); roomLevels(.35) }
export function hush(v){ hushed=v; if(A){glide(duck.gain,v,.18); if(fx)glide(fx.gain,v<.05?0:Math.max(.35,v),.18)} }       // 0 while a voice is recorded, low while a film plays
export function stir(v){ heat=v; if(on&&S){roomLevels(.3);crackle()} }                                                       // the fire gets busy when something tries to burn the dollar
export const strike=()=>play('match',.20)
export const purr=()=>play('purr',.42,{pan:-.12})
export const snuff=()=>{ play('snuff',.34); if(on&&S){glide(duck.gain,.3*hushed,.05); setTimeout(()=>glide(duck.gain,hushed,.7),1500)} }
export function stamp(){ play('seal',.42); const v=S&&on&&now(); if(!v)return play('chimeI',.20)                              // a finished job rings on the next beat, in the carol's own harmony
  const p=A.currentTime+.18-v.at,b=S.beats.findIndex(x=>x>=p),bar=Math.min(27,Math.floor(b/3)); play('chime'+S.chords['ab'[v.i%2]][b<0?27:bar],.24,{at:v.at+(b<0?S.period:S.beats[b])}) }
export const _test=()=>({A,out,S,verses,L,dawn,lit})
