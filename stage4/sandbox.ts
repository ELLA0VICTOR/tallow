import {spawn,execFileSync} from "node:child_process"
import {mkdirSync,writeFileSync,readFileSync,openSync,closeSync,constants,fstatSync,chownSync,
  rmSync,mkdtempSync,rmdirSync,lstatSync} from "node:fs"
import {drain,populated} from "../src/worker.ts"
import {Stopper} from "../src/cost.ts"
import {type Engine} from "../src/engine.ts"
import {now} from "../src/meter.ts"

export const base="/opt/tallow/"
export class Failure extends Error {}
const uid=(args:string[])=>Number(execFileSync("id",args))
const enter='echo $$ > "$1/cgroup.procs" || exit 111; shift; exec "$@"'
export class Sandbox {
  group:string
  role:string
  root=mkdtempSync("/dev/shm/job-")
  uid=uid(["-u","worker"])
  gid=uid(["-g","worker"])
  killed=false
  active?:ReturnType<typeof spawn>
  timer:NodeJS.Timeout
  stage="start"
  constructor(engine:Engine,parent:string,role:string,price:number){
    this.role=role
    this.group=parent+"/tallow-worker"
    mkdirSync(this.group)
    writeFileSync(this.group+"/pids.max","160")
    writeFileSync(this.group+"/memory.max",String(1450*2**20))
    chownSync(this.root,this.uid,this.gid)
    const stop=new Stopper(price)
    stop.cost=engine.running(0)
    let last=now()
    this.timer=setInterval(()=>{
      if(this.killed)return
      try{
        const t=now()
        if(!engine.error&&!stop.shouldStop(engine.running(0),t-last)&&engine.storageProjection<price){
          last=t
          return
        }
      }catch{}
      this.killed=true
      this.active?.kill("SIGKILL")
      writeFileSync(this.group+"/cgroup.kill","1")
    },60)
  }
  put(name:string,file:Buffer|string){
    if(!/^[\w.-]+$/.test(name))throw Error()
    const path=this.root+"/"+name
    writeFileSync(path,file,{flag:"wx",mode:0o600})
    chownSync(path,this.uid,this.gid)
  }
  get(name:string){
    const parts=name.split("/")
    if(parts.some(s=>!s||s==="."||s===".."||s.includes("\\")||s.includes("\0")))throw Error()
    let path=this.root
    for(const s of parts){
      path+="/"+s
      if(lstatSync(path).isSymbolicLink())throw Error()
    }
    const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
    try{
      const st=fstatSync(fd)
      if(!st.isFile()||st.nlink!==1||st.size>48*1024**2||st.uid!==this.uid)throw Error()
      return readFileSync(fd)
    }finally{closeSync(fd)}
  }
  async call(args:string[],input:unknown,broker=false,raw=false):Promise<any>{
    if(this.active||this.killed)throw Error()
    const user=broker?"tallow-broker":"worker"
    const cwd=broker?base:this.root
    const cmd=["-c",enter,"enter",this.group,...(broker?[]:["/usr/bin/unshare","--net","--"]),
      "/usr/bin/setpriv","--reuid="+user,"--regid="+user,"--clear-groups","--no-new-privs","--bounding-set=-all",
      "--inh-caps=-all","--ambient-caps=-all","--",...args]
    const child=this.active=spawn("/bin/sh",cmd,{cwd,env:{HOME:broker?"/dev/shm":cwd,
      PATH:base+"bin:/usr/local/bin:/usr/bin:/bin",LANG:"C.UTF-8",TMPDIR:broker?"/dev/shm":cwd}})
    const buffers:Buffer[]=[]
    let size=0
    child.stdout.on("data",buf=>{
      if((size+=buf.length)>68*1024**2) child.kill("SIGKILL")
      else buffers.push(buf)
    })
    child.stderr.resume()
    child.stdin.on("error",()=>{})
    child.stdin.end(JSON.stringify(input))
    const code=await new Promise(resolve=>child.on("error",()=>resolve(-1)).on("close",resolve))
    this.active=undefined
    await drain(this.group)
    if(this.killed)throw Error()
    if(raw)return code
    if(code!==0)throw Error()
    const reply=JSON.parse(Buffer.concat(buffers).toString())
    if(!reply.ok)throw new Failure(reply.reason)
    return broker?reply.value:reply
  }
  async worker(action:string,data:unknown){
    this.stage=action
    return this.call([base+"venv/bin/python","-I","-B",base+"stage4/house/worker.py",action],data)
  }
  async voice(action:"normalize"|"render"){
    this.stage=action
    if(await this.call([base+"bin/node","--experimental-strip-types",base+"stage4/porch/worker.ts",action],{},false,true)){
      throw new Failure(JSON.parse(this.get("reason.json").toString()).reason)
    }
  }
  async broker(action:string,data:unknown={}){
    this.stage=action
    return this.call([base+"bin/node","--experimental-strip-types",base+"stage4/broker.ts",this.role,action],data,true)
  }
  async close(){
    clearInterval(this.timer)
    await drain(this.group)
    if(populated(this.group))throw Error("Worker still present")
    rmdirSync(this.group)
    rmSync(this.root,{recursive:true,force:true})
  }
}
