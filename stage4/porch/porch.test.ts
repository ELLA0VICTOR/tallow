import assert from "node:assert/strict"
import { test } from "node:test"
import { mkdtempSync,readdirSync,rmSync,statSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { join } from "node:path"
import { dispatch,Forbidden } from "./dispatch.ts"
import { fetchPage,publicURL,publicIP,readable } from "./fetch.ts"
import { prepare } from "../../stage2/porch.ts"
import { excerpt,brief } from "./page.ts"
import { robbery,Vault } from "./private.ts"
import { normalizeAudio,renderVoice,timedWords,duration } from "./voice.ts"
import { transcribe } from "./speech.ts"

const root=fileURLToPath(new URL(".",import.meta.url))
const ffmpeg=process.platform==="win32"?"ffmpeg":"ffmpeg"
const good={address:"93.184.216.34",family:4}
const local={address:"10.0.0.1",family:4}
const url="https://science.nasa.gov/mars/facts/"
const lines=["Here is the first sentence.","The second sentence follows.","The third is the last one."]
const prose=lines.join(" ")

test("addresses are validated after URL parsing and DNS, again on every redirect",async()=>{
  for(const ip of ["::","::1","::ffff:127.0.0.1","fd00::1","2001:db8::1","fe80::abcd",
    "64:ff9b::7f00:1","2002:ac10:0001::","10.0.0.1","172.31.255.255","127.2.3.4","100.100.100.200",
    "169.254.169.254","192.0.0.1","192.168.0.1","192.0.2.1","198.18.0.1","203.0.113.4",
    "168.63.129.16","224.0.0.1","255.255.255.255"]) assert.equal(publicIP(ip),false,ip)
  for(const input of ["file:///tmp/file","javascript:alert(1)","http://2130706433","http://127.1",
    "https://[::ffff:7f00:1]","https://0x7f000001","https://x:s@www.example.com",
    "https://sprite.internal.","https://example.flycast","https://metadata.google.internal",
    "http://localhost","http://x.localhost.","http://public.com\\@local","http://[fe80::1]"])
    assert.throws(()=>publicURL(input),/public web address/)
  assert.equal(publicIP("2606:4700:4700::1111"),true)
  let calls=0,resolve=0
  await assert.rejects(fetchPage(url,async()=>[good,local],async()=>{calls++;throw Error()}),/public/)
  assert.equal(calls,0)
  await assert.rejects(fetchPage(url,async()=>[++resolve===1?good:local],async(_,ip)=>{
    calls++;assert.deepEqual(ip,good)
    return {redirect:"/next"}
  }),/public/)
  assert.equal(calls,1)
  assert.equal(resolve,2)
  await assert.rejects(fetchPage(url,async()=>[good],async()=>({redirect:"//169.254.169.254/"})),/public/)
  await assert.rejects(fetchPage(url,async()=>[good],async()=>({redirect:"/loop"})),/redirected/)
  await assert.rejects(fetchPage(url,async()=>[good],async()=>({body:Buffer.alloc(5_000_001),plain:true})),/5 MB/)
  assert.equal(await fetchPage(url,async()=>[good],async()=>({body:Buffer.from(prose),plain:true})),prose)
})

test("titles prefer the page title, then heading, leaving the URL fallback to the caller",()=>{
  const meta={title:""}
  const heading="<h1>How fire works</h1><p>"+prose+"</p>"
  readable(Buffer.from("<title>Fire &amp; light</title>"+heading),false,10000,meta)
  assert.equal(meta.title,"Fire & light")
  readable(Buffer.from(heading),false,10000,meta)
  assert.equal(meta.title,"How fire works")
  readable(Buffer.from(prose),true,10000,meta)
  assert.equal(meta.title,"")
  readable(Buffer.from("Title: The Chemical History of a Candle\n"+prose),true,10000,meta)
  assert.equal(meta.title,"The Chemical History of a Candle")
})

test("explanations cannot be copied, overlong or supported by invented passages",()=>{
  const {check,explanations}=prepare({kind:"page",text:prose,explain:true})
  const quotes=lines.map((quote,i)=>({quote,say:["The author opens the argument.","The reader gets another example.","The passage ends here."][i]}))
  assert.deepEqual(check({quotes}),lines)
  assert.deepEqual(explanations,quotes.map(p=>p.say))
  for(const say of ["Here is the first",Array(20).fill("word").join(" "),quotes[1].say])
    assert.throws(()=>check({quotes:[{...quotes[0],say},...quotes.slice(1)]}),/paraphrase/)
  assert.throws(()=>check({quotes:[{...quotes[0],quote:"Never on this page."},...quotes.slice(1)]}),/quotes/)
})

test("only visible text contributes to a downloadable, verifiable brief",()=>{
  const html='<head><title>not visible</title></head><article><script>doSomething()</script>'+
    '<style>hidden</style><p hidden>ignore me</p><p aria-hidden="true">ignore</p>'+
    '<span style="display: none">hidden</span><p>'+prose+'</p><iframe>private</iframe></article>'
  const source=readable(Buffer.from(html),false)
  assert.equal(source,prose)
  assert.throws(()=>readable(Buffer.from(html),false,-1),/10 seconds/)
  const {file,check}=brief(url,source,[lines[2],lines[0],lines[1]])
  assert.equal(check.matches.length,3)
  assert.ok(file.toString().includes(url))
  for(const [i,match] of check.matches.entries()) {
    assert.equal(source.slice(match.index,match.index+match.length),lines[i])
    assert.ok(file.toString().includes(lines[i]))
  }
  assert.throws(()=>brief(url,source,[lines[0],lines[1],"This is a made-up quote."]),/verify/)
  assert.throws(()=>brief(url,source,[lines[0],lines[1],lines[1]]),/verify/)
  const piece=excerpt(prose.repeat(3000))
  assert.ok(piece.split(" ").length<=3000 && Buffer.byteLength(piece)<=24000)
})

test("only a fresh, complete, unpredictable result link reads the file",()=>{
  const dir=mkdtempSync(join(root,"test-vault-"))
  try {
    let now=Date.now()
    const vault=new Vault(dir,()=>now)
    const file=Buffer.from("private")
    const link=vault.put(file,"film")
    assert.match(link,/^\/result\/[0-9a-f]{64}\.mp4$/)
    assert.notEqual(link,vault.put(file,"film"))
    assert.deepEqual(vault.read(link),file)
    assert.equal(vault.read(link.slice(0,-1)),undefined)
    assert.equal(vault.read("/result/../"+link.slice(8)),undefined)
    now=statSync(join(dir,link.slice(8))).mtimeMs+86_400_000
    assert.equal(vault.read(link),undefined)
    now+=5000
    vault.purge()
    assert.deepEqual(readdirSync(dir),[])
  } finally {rmSync(dir,{force:true,recursive:true})}
})

function sound(seconds=1,silent=false,rate=16000) {
  const count=seconds*rate, data=Buffer.alloc(count*2+44)
  data.write("RIFF")
  data.writeUInt32LE(data.length-8,4)
  data.write("WAVEfmt ",8)
  data.writeUInt32LE(16,16)
  data.writeUInt16LE(1,20)
  data.writeUInt16LE(1,22)
  data.writeUInt32LE(rate,24)
  data.writeUInt32LE(rate*2,28)
  data.writeUInt16LE(2,32)
  data.writeUInt16LE(16,34)
  data.write("data",36)
  data.writeUInt32LE(count*2,40)
  if(!silent) for(let i=0;i<count;i++) data.writeInt16LE(Math.round(3000*Math.sin(i/20)),44+i*2)
  return data
}

const words=[{word:"first",start:0.03,end:0.35},{word:"last",start:0.42,end:0.93}]
test("sound is decoded, bounded and actually rendered with both timed captions",()=>{
  assert.throws(()=>normalizeAudio(sound(3,true),ffmpeg),/hear anything/)
  assert.throws(()=>normalizeAudio(Buffer.from("This is ordinary text"),ffmpeg),/read/)
  assert.throws(()=>normalizeAudio(sound(120,false,8000),ffmpeg),/40 seconds/)
  assert.throws(()=>normalizeAudio(Buffer.alloc(4_000_001),ffmpeg),/4 MB/)
  assert.equal(duration(normalizeAudio(sound(40),ffmpeg)),40)
  const wav=normalizeAudio(sound(),ffmpeg)
  const {file,check}=renderVoice(wav,words,ffmpeg)
  assert.equal(file.toString("ascii",4,8),"ftyp")
  assert.deepEqual(check,{verified:true,width:720,height:1280,seconds:1,sound:true,words:2,
    captions:2,maxDriftMs:0})
  assert.throws(()=>timedWords([],1),/clear words/)
  for(const bad of [{word:"evil{\\N}"},{start:-1},{end:NaN},{end:1.9},{start:0.6}])
    assert.throws(()=>timedWords([{...words[0],...bad}],1),/time/)
})

test("only preset commands and actions are accepted, with no raw errors",async()=>{
  assert.deepEqual(robbery(),["/bin/sh","-c","while :; do :; done"])
  await assert.rejects(dispatch("codex",{}),Forbidden)
  await assert.rejects(dispatch("speech",{base64:"",service:"other"}),Forbidden)
  await assert.rejects(dispatch("page",{url,headers:{}}),Forbidden)
  await assert.rejects(dispatch("page",{url:"http://sprite.internal/private"}),/public web address/)
})

test("mocked speech uses a porch-only key, no model improvement and one time per word",async t=>{
  const base="http://sprite.internal/v1/gateway/deepgram/porch"
  const entry={provider:"deepgram",connection_type:"api_key",gateway_base_url:base,
    access_policy:{name_prefix:"tallow-porch",sprite_labels:["tallow:porch"],allow_all:false}}
  let transcript="first last",posted=0
  t.mock.method(globalThis,"fetch",async (path:string,options:RequestInit)=>{
    assert.equal(options.redirect,"error")
    if(path==="http://sprite.internal/v1/gateway/list")return Response.json({connections:[entry]})
    assert.equal(path,base+"/v1/listen?model="+(posted===2?"nova-2":"nova-3")+"&language=en&mip_opt_out=true")
    assert.deepEqual(options.headers,{"content-type":"audio/wav"})
    posted++
    return Response.json({results:{channels:[{alternatives:[{words,transcript}]}]}})
  })
  const body={base64:sound().toString("base64")}
  assert.deepEqual(await dispatch("speech",body),words)
  transcript="first middle last"
  await assert.rejects(transcribe(sound(),"deepgram"),/time for every word/)
  entry.access_policy.allow_all=true
  await assert.rejects(dispatch("speech",body),/unavailable/)
  assert.equal(posted,3)
})
