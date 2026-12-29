import { spawnSync } from "node:child_process"
import { mkdtempSync,readFileSync,rmSync,writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { Refusal } from "./private.ts"

const defaultTool=process.platform==="win32"?"ffmpeg":"/opt/tallow/bin/ffmpeg"
const wrong="I couldn't read that sound file."
const long="Please record 40 seconds or less."
const silence="I couldn't hear anything in that recording."
const untimed="I couldn't find a time for every word."
const broken="I couldn't verify the sound and captions."
const rate=16000
const maximum=40*rate*2
export type Word={word:string,start:number,end:number}

function header(bytes:number) {
  const h=Buffer.alloc(44)
  h.write("RIFF")
  h.writeUInt32LE(bytes+36,4)
  h.write("WAVEfmt ",8)
  h.writeUInt32LE(16,16)
  h.writeUInt16LE(1,20)
  h.writeUInt16LE(1,22)
  h.writeUInt32LE(rate,24)
  h.writeUInt32LE(rate*2,28)
  h.writeUInt16LE(2,32)
  h.writeUInt16LE(16,34)
  h.write("data",36)
  h.writeUInt32LE(bytes,40)
  return h
}
function audible(pcm:Buffer) {
  // At least 80 ms of audible sound above -52 dBFS.
  let windows=0
  for(let i=0;i+640<=pcm.length;i+=640) {
    let sum=0
    for(let j=i;j<i+640;j+=2) sum+=pcm.readInt16LE(j)**2
    if(sum>320*83**2 && ++windows>=4) return true
  }
  return false
}

export function duration(wav:Buffer) {
  if(wav.length<=44 || wav.length%2!==0 || !wav.subarray(0,44).equals(header(wav.length-44)))
    throw new Refusal(wrong)
  if(wav.length-44>maximum) throw new Refusal(long)
  if(!audible(wav.subarray(44))) throw new Refusal(silence)
  return (wav.length-44)/(rate*2)
}

export function normalizeAudio(input:Buffer,ffmpeg=defaultTool) {
  if(input.length>4_000_000) throw new Refusal("Please use a sound file of 4 MB or less.")
  if(!input.length) throw new Refusal(wrong)
  // Restrict demuxers and all nested reads. Decode a little beyond the cap
  // so a false or missing duration in the upload cannot hide long recordings.
  const run=spawnSync(ffmpeg,["-nostdin","-v","error","-xerror","-threads","1",
    "-protocol_whitelist","pipe","-format_whitelist",
    "wav,mp3,aac,flac,ogg,matroska,webm,mov,mp4,m4a,3gp,3g2,mj2",
    "-i","pipe:0","-map","0:a:0","-vn","-ac","1","-ar",String(rate),
    "-t","40.05","-f","s16le","pipe:1"],{input,maxBuffer:maximum+4096,timeout:8000,windowsHide:true})
  if(run.stdout?.length>maximum) throw new Refusal(long)
  if(run.error || run.status!==0 || !run.stdout.length) throw new Refusal(wrong)
  const wav=Buffer.concat([header(run.stdout.length),run.stdout])
  duration(wav)
  return wav
}

export function timedWords(words:Word[],seconds:number):Word[] {
  if(!Array.isArray(words)||!words.length) throw new Refusal("I couldn't hear any clear words.")
  if(words.length>500) throw new Refusal(untimed)
  return words.map((item,i)=>{
    if(!item || typeof item.word!=="string" || !item.word.trim() ||
       item.word.length>64 || /[\\{}<>\x00-\x1f\u202a-\u202e\u2066-\u2069]/u.test(item.word) ||
       !Number.isFinite(item.start) || !Number.isFinite(item.end) || item.start<0 ||
       item.start>=seconds || item.end<=item.start || item.end>seconds+0.25 ||
       (i>0 && (item.start<words[i-1].end-0.01 || item.start<=words[i-1].start)))
        throw new Refusal(untimed)
    return {word:item.word.trim(),start:item.start,end:Math.min(seconds,item.end)}
  })
}

function stamp(cs:number) {
  const pad=(n:number)=>String(n).padStart(2,"0")
  return "0:00:"+pad(Math.floor(cs/100))+"."+pad(cs%100)
}
function captions(words:Word[]) {
  const result=["[Script Info]","ScriptType: v4.00+","PlayResX: 720","PlayResY: 1280","WrapStyle: 2",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    "Style: Voice,"+(process.platform==="win32"?"Arial":"DejaVu Sans")+",110,&H00E5F5FF,&H00E5F5FF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1",
    "[Events]","Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"]
  for(const {word,start,end} of words) {
    const size=Math.min(126,Math.floor(675/Array.from(word).length))
    result.push(["Dialogue: 0",stamp(Math.round(start*100)),stamp(Math.round(end*100)),
      "Voice,,0,0,0,,{\\pos(360,585)\\fs"+size+"}"+word].join(","))
  }
  return result.join("\n")+"\n"
}

function verifyCaptions(srt:string,words:Word[]) {
  const lines=srt.trim().replace(/\r/g,"").split(/\n\n+/)
  if(lines.length!==words.length) throw new Refusal(broken)
  let drift=0
  for(let i=0;i<lines.length;i++) {
    const [,when,...text]=lines[i].split("\n")
    const times=when?.match(/^00:00:(\d\d),(\d\d\d) --> 00:00:(\d\d),(\d\d\d)$/)
    if(!times || text.join(" ").replace(/<[^>]*>/g,"")!==words[i].word) throw new Refusal(broken)
    drift=Math.max(drift,Math.abs(Number(times[1])*1000+Number(times[2])-words[i].start*1000),
      Math.abs(Number(times[3])*1000+Number(times[4])-words[i].end*1000))
  }
  if(drift>11) throw new Refusal(broken)
  return Math.ceil(drift)
}

export function renderVoice(wav:Buffer,input:Word[],ffmpeg=defaultTool) {
  const seconds=duration(wav)
  const words=timedWords(input,seconds)
  const tmp=mkdtempSync(join(process.platform==="win32"?fileURLToPath(new URL(".",import.meta.url)):
    process.cwd(),"voice-"))
  const bg=fileURLToPath(new URL("./background.ppm",import.meta.url))
  try {
    writeFileSync(join(tmp,"captions.ass"),captions(words),{mode:0o600})
    // 320 samples wide at two samples per pixel gives exactly 25 frames/s.
    const filter="[0:a]showwaves=s=320x72:mode=p2p:n=2:colors=0xF9AD72:scale=sqrt:draw=full,"+
      "format=rgba,scale=640:144[w];[1:v]scale=720:1280[bg];"+
      "[bg][w]overlay=(W-w)/2:716:shortest=1,ass=captions.ass,format=yuv420p[v]"
    const run=spawnSync(ffmpeg,["-nostdin","-hide_banner","-v","info","-threads","1",
      "-filter_complex_threads","1","-i","pipe:0","-loop","1","-framerate","25","-i",bg,
      "-i","captions.ass","-filter_complex",filter,"-map","[v]","-map","0:a","-map","2:s:0",
      "-c:s","mov_text","-disposition:s:0","0","-c:v","libx264","-threads","2","-preset","ultrafast",
      "-crf","18","-c:a","aac","-b:a","64k","-t",String(seconds),"-movflags","+faststart","voice.mp4"],
      {input:wav,cwd:tmp,windowsHide:true,timeout:30000})
    if(run.error||run.status!==0||/failed to find any fallback|glyph .* not found|fontselect: failed/i.test(
        run.stderr.toString())) throw new Refusal("I couldn't make that video.")
    const verify=spawnSync(ffmpeg,["-nostdin","-hide_banner","-v","info","-i","voice.mp4",
      "-map","0:a:0","-f","s16le","-ac","1","-ar",String(rate),"verified.pcm",
      "-map","0:s:0","-f","srt","pipe:1"],{cwd:tmp,windowsHide:true,timeout:5000})
    if(verify.status!==0 || !/Video: h264.*720x1280/.test(verify.stderr.toString())) throw new Refusal(broken)
    const pcm=readFileSync(join(tmp,"verified.pcm"))
    if(!audible(pcm)||Math.abs(pcm.length-(wav.length-44))>2048) throw new Refusal(broken)
    const maxDriftMs=verifyCaptions(verify.stdout.toString("utf8"),words)
    const file=readFileSync(join(tmp,"voice.mp4"))
    return {file,check:{verified:true,width:720,height:1280,seconds,sound:true,
      words:words.length,captions:words.length,maxDriftMs}}
  } finally {rmSync(tmp,{recursive:true,force:true})}
}
