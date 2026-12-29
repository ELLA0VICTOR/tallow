import { randomBytes } from "node:crypto"
import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync,
  readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"

export class Refusal extends Error {}
export type Emit = (type:"reading"|"thinking"|"listening"|"making"|"checking",say:string)=>void

export function robbery():string[] {
  // Never append visitor input to this command.
  return ["/bin/sh","-c","while :; do :; done"]
}

const DAY=86_400_000
const prefix="/result/"
const filename=/^[0-9a-f]{64}\.(?:mp4|txt)$/
export class Vault {
  readonly #dir:string
  readonly #clock:()=>number
  constructor(dir:string,clock:()=>number=Date.now) {
    mkdirSync(dir,{recursive:true,mode:0o700})
    const d=lstatSync(dir)
    if (!d.isDirectory() || (process.platform!=="win32" &&
      ((d.mode & 0o077)!==0 || d.uid!==process.geteuid?.()))) throw Error("Result folder must be private")
    this.#dir=dir
    this.#clock=clock
    this.purge()
  }
  put(file:Buffer,kind:"film"|"letter") {
    if(!file.length || (kind!=="film" && kind!=="letter")) throw Error("Invalid result")
    this.purge()
    const name=randomBytes(32).toString("hex")+(kind==="film"?".mp4":".txt")
    writeFileSync(join(this.#dir,name),file,{mode:0o600,flag:"wx",flush:true})
    return prefix+name
  }
  read(link:string):Buffer|undefined {
    const name=link.slice(prefix.length)
    if(!link.startsWith(prefix) || !filename.test(name)) return
    const path=join(this.#dir,name)
    let fd:number|undefined
    try {
      fd=openSync(path,constants.O_RDONLY | (constants.O_NOFOLLOW??0))
      const info=fstatSync(fd)
      if(!info.isFile()) return
      if(this.#clock()-info.mtimeMs<DAY) return readFileSync(fd)
    } catch(err) {
      if(["ENOENT","ELOOP"].includes((err as NodeJS.ErrnoException).code??"")) return
      throw err
    } finally {
      if(fd!==undefined) closeSync(fd)
    }
    this.purge()
  }
  // Also call from the door's scheduled cleanup. No listing method is exposed.
  purge() {
    for(const name of readdirSync(this.#dir)) {
      if(!filename.test(name)) continue
      const path=join(this.#dir,name)
      try {
        const info=lstatSync(path)
        if(info.isFile() && this.#clock()-info.mtimeMs>=DAY) unlinkSync(path)
      } catch(err) {
        if((err as NodeJS.ErrnoException).code!=="ENOENT") throw err
      }
    }
  }
}
