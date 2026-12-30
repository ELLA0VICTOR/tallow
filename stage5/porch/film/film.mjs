// Turns a voice and its timed words into the upright film. No AI in here.
// node film.mjs voice.wav words.json out.mp4 ["29 December, by candlelight"]      words.json = [{"w":"Take","a":0.61,"b":0.79}, ...] (seconds from the start of the voice)
import {execFileSync} from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import {fileURLToPath} from 'node:url'
const here=path.dirname(fileURLToPath(import.meta.url)), [,,voice,wordsFile,out='out.mp4',note='']=process.argv
const LEAD=.45, TAIL=.8, MAX=40.5
// The porch writes canonical PCM WAV. Its exact frame count needs no ffprobe installation.
const len=(fs.statSync(voice).size-44)/96000; if(!(len>.8&&len<=MAX)) throw new Error('voice must be 1 to 40 seconds')
const words=JSON.parse(fs.readFileSync(wordsFile,'utf8')).map(x=>({w:String(x.w).replace(/[{}\\\n]/g,''),a:+x.a+LEAD,b:+x.b+LEAD})).filter(x=>x.w); if(!words.length) throw new Error('no words')
// lines of 2 to 5 words: break at a pause, at punctuation, or when the line is full
const groups=[[]]; for(const [i,x] of words.entries()){ const g=groups.at(-1),p=words[i-1]; const chars=g.reduce((n,y)=>n+y.w.length+1,0)+x.w.length; const stop=p&&(x.a-p.b>.42||/[.!?;:,]$/.test(p.w)); if(g.length&&(g.length>=4||chars>24||(stop&&g.length>=2)))groups.push([x]); else g.push(x) }
const ts=s=>{s=Math.max(0,s);const c=Math.round(s*100);return `${Math.floor(c/360000)}:${String(Math.floor(c/6000)%60).padStart(2,'0')}:${String(Math.floor(c/100)%60).padStart(2,'0')}.${String(c%100).padStart(2,'0')}`}
const total=LEAD+len+TAIL, ev=[]
// The whole line is on screen from its first word: said words are bright, the one being said is brightest, the rest wait in the dark. A soft dark copy underneath keeps them readable.
groups.forEach((g,gi)=>{ const end=gi+1<groups.length?Math.max(g.at(-1).a+.01,Math.min(groups[gi+1][0].a-.12,g.at(-1).b+1.1)):Math.min(total,g.at(-1).b+1.2), from=g[0].a-.12
  const longest=Math.max(...g.map(x=>x.w.length)), size=longest>13?88:longest>10?104:g.length<=2?136:120
  g.forEach((x,i)=>{ const s=i?x.a-.03:from,e=i+1<g.length?g[i+1].a-.03:end, pos=`{\\an5\\pos(360,352)\\fs${size}`+(i?'':'\\fad(120,0)')
    ev.push(`Dialogue: 0,${ts(s)},${ts(e)},W,,0,0,0,,${pos}\\bord8\\blur18\\1c&H000000&\\3c&H000000&\\1a&H70&\\3a&H70&}`+g.map(y=>y.w).join(' '))
    ev.push(`Dialogue: 1,${ts(s)},${ts(e)},W,,0,0,0,,${pos}\\bord0}`+g.map((y,k)=>k>i?`{\\1a&H84&\\1c&HA9C6D8&}${y.w}`:`{\\1a&H00&\\1c&H${k===i?'E9FBFF':'B4D3E6'}&}${y.w}`).join(' ')) }) })
if(note)ev.push(`Dialogue: 0,${ts(0)},${ts(total)},N,,0,0,0,,{\\fad(400,300)}${String(note).replace(/[{}\\\n]/g,'').slice(0,60)}`)
const ass=`[Script Info]\nScriptType: v4.00+\nPlayResX: 720\nPlayResY: 1280\nWrapStyle: 0\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: W,IM FELL English,104,&H00DFF6FF,&H00DFF6FF,&H00000000,&H60000000,0,0,0,0,100,100,-1,0,1,0,0,5,56,56,40,1\nStyle: N,IM FELL English,34,&H40A9C6D8,&H40A9C6D8,&H00000000,&H60000000,0,0,0,0,100,100,0,0,1,0,0,2,40,40,64,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${ev.join('\n')}\n`
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'film-')); fs.writeFileSync(path.join(dir,'c.ass'),ass)
// The flame listens. Two copies of the same loop, one calm and one flaring, are mixed 30 times a second by how loud the voice is.
const pcm=execFileSync('ffmpeg',['-v','error','-i',voice,'-af','highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=11','-ac','1','-ar','12000','-f','f32le','-'],{maxBuffer:1<<28}), v=new Float32Array(pcm.buffer,pcm.byteOffset,pcm.byteLength>>2)
const frames=Math.ceil(total*30); let e=0; const cmds=[]
for(let n=0;n<frames;n++){ const c=Math.round((n/30-LEAD)*12000); let q=0,m=0; for(let k=c-300;k<c+300;k++)if(k>=0&&k<v.length){q+=v[k]*v[k];m++} const want=Math.min(1,Math.sqrt(q/Math.max(1,m))*4.2); e+=(want-e)*(want>e?.55:.20); const k=Math.max(0,Math.min(1,(e-.12)/.7)); cmds.push(`${(n/30).toFixed(4)} blend@loud all_opacity ${(k*k*(3-2*k)).toFixed(3)};`) }
fs.writeFileSync(path.join(dir,'flame.txt'),cmds.join('\n'))
// And while they talk the night passes: by the last word it is morning.
const dawn=[]; for(let n=0;n<frames;n+=2){ const k=Math.max(0,Math.min(1,(n/30/total-.42)/.50)); dawn.push(`${(n/30).toFixed(4)} blend@dawn all_opacity ${(k*k*(3-2*k)*.96).toFixed(3)};`) } fs.writeFileSync(path.join(dir,'dawn.txt'),dawn.join('\n'))
// Validate the actual ASS handed to libass inside this worker. Never publish it.
fs.writeFileSync('timing.ass',ass,{flag:'wx',mode:0o600})
const filterPath=p=>process.platform==='win32'?path.relative(process.cwd(),p).replaceAll('\\','/'):p
try{ execFileSync('ffmpeg',['-v','error','-y','-stream_loop','-1','-i',path.join(here,'film-calm.mp4'),'-stream_loop','-1','-i',path.join(here,'film-loud.mp4'),'-stream_loop','-1','-i',path.join(here,'film-dawn.mp4'),'-filter_complex',
  `[1:v]sendcmd=f=${filterPath(path.join(dir,'flame.txt'))}[l];[l][0:v]blend@loud=all_mode=normal:all_opacity=0[v1];`+
  `[2:v]sendcmd=f=${filterPath(path.join(dir,'dawn.txt'))}[m];[m][v1]blend@dawn=all_mode=normal:all_opacity=0[v0];`+
  `[v0]ass=${filterPath(path.join(dir,'c.ass'))}:fontsdir=${filterPath(here)}[v]`,
  '-map','[v]','-t',total.toFixed(2),'-r','30','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-an',path.join(dir,'silent.mp4')],{stdio:'inherit'})
  // Keep the video time limit away from the delayed loudnorm audio tail.
  const samples=execFileSync('ffmpeg',['-v','error','-i',voice,'-af','highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=11','-ac','1','-ar','48000','-f','s16le','pipe:1'],{maxBuffer:5000000})
  if(Math.abs(samples.length-len*96000)>960)throw Error('Unexpected normalized length')
  const track=Buffer.alloc(Math.round(total*48000)*2)
  samples.copy(track,LEAD*96000)
  execFileSync('ffmpeg',['-v','error','-y','-i',path.join(dir,'silent.mp4'),'-f','s16le','-ar','48000','-ac','1','-i','pipe:0',
  '-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','128k','-ac','2','-movflags','+faststart',out],{input:track})
} finally { fs.rmSync(dir,{recursive:true,force:true}) }
console.log(JSON.stringify({seconds:+total.toFixed(2),words:words.length,lines:groups.length}))
