import {test} from "node:test"
import assert from "node:assert/strict"
import {execFileSync} from "node:child_process"
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {fileURLToPath} from "node:url"
import {brief} from "../../stage4/porch/page.ts"
import {letter} from "./letter.ts"
import {checkOffset,dateLabel,verifyTiming} from "./media.ts"

const dir=fileURLToPath(new URL(".",import.meta.url))
function scratch(callback:(path:string)=>void){
  const path=mkdtempSync(join(tmpdir(),"tallow-media-"))
  try{callback(path)}finally{rmSync(path,{recursive:true,force:true})}
}
function worker(path:string,action:string,data:unknown){
  const input=JSON.stringify(data)
  return JSON.parse(execFileSync(process.execPath,["--experimental-strip-types",join(dir,"worker.ts"),action],
    {cwd:path,input,timeout:120000,encoding:"utf8",windowsHide:true,env:{...process.env,TEMP:path,TMPDIR:path,TMP:path}}))
}
function make(path:string,seconds:number,format:string,source="flite=text=The room glows at night"){
  execFileSync("ffmpeg",["-nostdin","-v","error","-y","-f","lavfi","-i",source,
    "-af","apad","-t",String(seconds),"-ar","48000","-ac","1","-f",format,"source.audio"],{cwd:path,windowsHide:true})
}

test("visitor's date is local calendar text only",()=>{
  assert.equal(dateLabel("2026-12-29"),"29 December, by candlelight")
  for(const input of ["31/12/2026","2025-02-29","2026-12-29\\{foo}"])
    assert.throws(()=>dateLabel(input))
})

test("exact JSON includes only extracted quotes verified against the source",()=>{
  const url="https://www.nasa.gov/science/earth-rises/"
  const quotes=["Volcanoes create islands.","Oceans surround islands.","Islands sometimes collapse."]
  const source=quotes.join(" ")
  const proof={...brief(url,source,[quotes[1],quotes[0],quotes[2]]),words:10}
  const check={...proof.check,title:"Earth rises",points:quotes.map((quote,i)=>({quote,say:["Eruptions can build new land.","Water separates these land masses.","The surrounding sea can reclaim land."][i]})),words:10,aiMs:1200,fetchMs:350}
  const out=JSON.parse(letter(url,proof.file,check).toString())
  assert.equal(out.title,"Earth rises")
  assert.equal(out.from,"www.nasa.gov")
  assert.equal(out.thrown_out,0)
  assert.deepEqual(out.points.map((p:{quote:string})=>p.quote),quotes)
  assert.throws(()=>letter("https://127.0.0.1",proof.file,check))
  assert.throws(()=>letter(url,Buffer.from(proof.file.toString().replace("Oceans","Lakes")),check))
  check.matches[0].digest="invalid"
  assert.throws(()=>letter(url,proof.file,check))
})

test("both WebM and an MP4 with trailing metadata become mono 48 kHz PCM and a small speech upload",()=>{
  for(const format of ["webm","mp4"])scratch(path=>{
    make(path,2,format)
    const r=worker(path,"normalize",{seconds:2})
    assert.equal(r.ok,true,r.reason)
    const wav=readFileSync(join(path,"voice.wav"))
    assert.equal(wav.readUInt16LE(22),1)
    assert.equal(wav.readUInt32LE(24),48000)
    assert.equal(wav.readUInt32LE(40)/96000,r.seconds)
    assert.equal(readFileSync(join(path,"speech.wav")).readUInt32LE(24),16000)
  })
})

test("wrong formats, silence, oversized data and under-declared duration are refused before speech",()=>{
  scratch(path=>{
    const refusal=(seconds:number,message:RegExp)=>{
      const r=worker(path,"normalize",{seconds})
      assert.equal(r.ok,false)
      assert.match(r.reason,message)
    }
    writeFileSync(join(path,"source.audio"),"not a recording")
    refusal(2,/couldn't read/)
    writeFileSync(join(path,"source.audio"),Buffer.alloc(4_000_001))
    refusal(2,/4 MB/)
    make(path,2,"webm","anullsrc=r=48000:cl=mono")
    refusal(2,/hear anything/)
    make(path,3.5,"webm")
    refusal(2,/agreed price/)
    make(path,41,"webm")
    refusal(40,/40 seconds/)
  })
})

test("real renderer makes a JPEG preview, synchronized film and matching highlight for each word",()=>{
  scratch(path=>{
    make(path,2,"webm")
    assert.equal(worker(path,"normalize",{seconds:2}).ok,true)
    const words=["The","room","glows","at","night"].map((word,i)=>({word,start:i*.24,end:i*.24+.23}))
    const r=worker(path,"render",{words,date:"2026-12-29"})
    assert.equal(r.ok,true,r.reason)
    assert.equal(r.check.captions,5)
    assert.equal(r.check.sound,true)
    assert.ok(r.check.audioDriftMs<=30)
    assert.ok(r.check.maxDriftMs<=5)
    assert.equal(readFileSync(join(path,"poster.jpg")).readUInt16BE(0),0xffd8)
    const a=readFileSync(join(path,"timing.ass"),"utf8")
    assert.throws(()=>verifyTiming(a.replaceAll("room","moon"),words))
    assert.throws(()=>verifyTiming(a.replaceAll("0:00:00.33","0:00:00.39"),words))
    const speech=readFileSync(join(path,"speech.wav")).subarray(44)
    assert.throws(()=>checkOffset(speech,Buffer.concat([Buffer.alloc(28000),speech])))
  })
})
