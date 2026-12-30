import {spawnSync} from "node:child_process"
import {readFileSync,writeFileSync} from "node:fs"
import {fileURLToPath} from "node:url"
import {Refusal} from "../../stage4/porch/private.ts"
import {duration,normalizeAudio,timedWords,type Word} from "../../stage4/porch/voice.ts"

const failed="I couldn't verify the film, sound and captions."
const long="Please record 40 seconds or less."
const wrong="I couldn't read that sound file."
const options={mode:0o600,flag:"wx"}

export function dateLabel(input:string){
  const d=new Date(input+"T00:00:00Z")
  if(!/^\d{4}-\d\d-\d\d$/.test(input)||!Number.isFinite(+d)||d.toISOString().slice(0,10)!==input)
    throw new Refusal("Please check your recording date.")
  return d.toLocaleDateString("en-GB",{day:"numeric",month:"long",timeZone:"UTC"})+", by candlelight"
}

function pcmHeader(bytes:number){
  const h=Buffer.alloc(44)
  h.write("RIFF");h.writeUInt32LE(bytes+36,4);h.write("WAVEfmt ",8)
  h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22)
  h.writeUInt32LE(48000,24);h.writeUInt32LE(96000,28);h.writeUInt16LE(2,32)
  h.writeUInt16LE(16,34);h.write("data",36);h.writeUInt32LE(bytes,40)
  return h
}

// This runs as worker in an empty, offline directory. A seekable input also
// handles phone MP4s with the moov atom at the end. No playlist demuxers.
export function normalize(seconds:number){
  const a=readFileSync("source.audio")
  if(a.length>4_000_000)throw new Refusal("Please use a sound file of 4 MB or less.")
  if(!a.length||!Number.isFinite(seconds)||seconds<=0||seconds>40)throw new Refusal(wrong)
  const r=spawnSync("ffmpeg",["-v","error","-nostdin","-xerror","-threads","1",
    "-protocol_whitelist","file","-format_whitelist","wav,mp3,aac,flac,ogg,matroska,webm,mov,mp4,m4a,3gp,3g2,mj2",
    "-i","source.audio","-map","0:a:0","-vn","-ac","1","-ar","48000","-t","40.05","-f","s16le","pipe:1"],
    {timeout:8000,maxBuffer:4_000_000,windowsHide:true})
  if(r.status!==0||!r.stdout?.length)throw new Refusal(wrong)
  const measured=r.stdout.length/96000
  if(measured>40)throw new Refusal(long)
  if(measured>seconds+1)throw new Refusal("The recording is longer than the agreed price covers.")
  if(measured<=.8)throw new Refusal("Please record at least one second.")
  const voice=Buffer.concat([pcmHeader(r.stdout.length),r.stdout])
  const speech=normalizeAudio(voice)
  writeFileSync("voice.wav",voice,options)
  writeFileSync("speech.wav",speech,options)
  return measured
}

export function verifyTiming(ass:string,words:Word[]){
  const rows=ass.split(/\r?\n/).filter(line=>line.startsWith("Dialogue: 1,"))
  if(rows.length!==words.length)throw new Refusal(failed)
  let maxDriftMs=0
  for(const [i,line] of rows.entries()){
    const times=line.match(/^Dialogue: 1,0:00:(\d\d\.\d\d),0:00:(\d\d\.\d\d),W,/)
    const text=line.match(/\\1c&HE9FBFF&\}([^{}]*?)(?= \{|$)/)
    if(!times||!text||text[1]!==words[i].word||+times[1]>=+times[2])throw new Refusal(failed)
    // Input is delayed by 450 ms in the film. A first word fades up for
    // 120 ms and a following word lights one 30 fps frame before its cue.
    const cue=+times[1]+(line.includes("\\fad(120,0)")?.12:.03)
    const drift=Math.abs(cue-.45-words[i].start)*1000
    if(drift>5.01)throw new Refusal(failed)
    maxDriftMs=Math.max(maxDriftMs,Math.round(drift))
  }
  return {captions:rows.length,maxDriftMs}
}

export function render(input:Word[],date:string){
  const speech=readFileSync("speech.wav")
  const seconds=duration(speech)
  const words=timedWords(input,seconds)
  const renderer=fileURLToPath(new URL("./film/film.mjs",import.meta.url))
  writeFileSync("words.json",JSON.stringify(words.map(({start:a,end:b,word:w})=>({w,a,b}))),options)
  const rendered=spawnSync(process.execPath,[renderer,"voice.wav","words.json","film.mp4",dateLabel(date)],
    {timeout:100000,windowsHide:true,encoding:"utf8"})
  if(rendered.status!==0)throw new Refusal("I couldn't finish making the film.")
  const info=JSON.parse(rendered.stdout)
  if(info.words!==words.length||Math.abs(info.seconds-(seconds+1.25))>.011)throw new Refusal(failed)
  const timing=verifyTiming(readFileSync("timing.ass","utf8"),words)
  const audio=spawnSync("ffmpeg",["-nostdin","-hide_banner","-v","info","-i","film.mp4",
    "-map","0:a:0","-af","aresample=async=1:first_pts=0","-f","s16le","-ac","1","-ar","16000","pipe:1"],
    {timeout:8000,maxBuffer:1_500_000,windowsHide:true})
  if(audio.status!==0||!/Video: h264.*720x1280/.test(audio.stderr.toString())||
    Math.abs(audio.stdout.length/32000-info.seconds)>.075)throw new Refusal("The sound duration was off by "+Math.round(Math.abs(audio.stdout.length/32000-info.seconds)*1000)+" ms.")
  // Check the audible portion of the encoded film through the same silence gate.
  const pcm=audio.stdout.subarray(14400,14400+speech.length-44)
  if(pcm.length!==speech.length-44)throw new Refusal(failed)
  duration(Buffer.concat([speech.subarray(0,44),pcm]))
  const audioDriftMs=checkOffset(speech.subarray(44),audio.stdout)
  const poster=spawnSync("ffmpeg",["-v","error","-nostdin","-ss",String(info.seconds*.30),"-i","film.mp4",
    "-frames:v","1","-q:v","3","poster.jpg"],{timeout:8000,windowsHide:true})
  if(poster.status!==0||readFileSync("poster.jpg").readUInt16BE(0)!==0xffd8)throw new Refusal(failed)
  return {seconds,filmSeconds:info.seconds,words:words.length,lines:info.lines,width:720,height:1280,sound:true,audioDriftMs,...timing}
}

// Locate the 450 ms lead-in in the decoded output, accounting for AAC
// packet timestamps and the volume changes introduced by loudnorm.
export function checkOffset(voice:Buffer,encoded:Buffer){
  const envelope=(pcm:Buffer)=>{
    const bins:number[]=[]
    for(let i=0;i+320<=pcm.length;i+=320){
      let sum=0
      for(let j=i;j<i+320;j+=2)sum+=pcm.readInt16LE(j)**2
      bins.push(Math.log1p(sum/160))
    }
    return bins.map((n,i)=>i?n-bins[i-1]:0)
  }
  const src=envelope(voice),dst=envelope(encoded)
  let best=0,offset=0
  for(let k=0;k<=90;k++){
    let corr=0
    for(let i=1;i<src.length;i++)corr+=src[i]*dst[i+k]
    if(corr>best){best=corr;offset=k}
  }
  const drift=Math.abs(offset-45)*10
  if(drift>30)throw new Refusal(failed)
  return drift
}
