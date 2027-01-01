import {createHash} from "node:crypto"
import {publicURL} from "../../stage4/porch/fetch.ts"
import {Refusal} from "../../stage4/porch/private.ts"

type Proof={title:string,points:{quote:string,say:string}[],verified:boolean,words:number,quotes:number,sha256:string,fetchMs:number,aiMs:number,
  matches:{index:number,length:number,digest:string}[]}
const digest=(data:Buffer|string)=>createHash("sha256").update(data).digest("hex")

// The broker has already looked up the three model-selected quotes in the
// source document. Recheck the file and all three matches before reformatting.
// Explanations are separate from the exact excerpts checked by the broker.
export function letter(input:string,file:Buffer,proof:Proof){
  const failed=new Refusal("I couldn't verify three quotes on the page.")
  const url=publicURL(input)
  if(!proof.verified||proof.quotes!==3||proof.matches.length!==3||digest(file)!==proof.sha256)throw failed
  const lines=file.toString("utf8").split("\n")
  if(lines.length!==10||lines[8]!=="Source   "+url.href)throw failed
  const points=proof.matches.map((m,i)=>{
    const row=lines[2+i*2],prefix=(i+1)+".  “"
    const quote=row.slice(prefix.length,-1)
    if(!row.startsWith(prefix)||!row.endsWith("”")||quote.length!==m.length||digest(quote)!==m.digest||
      m.index<0||m.index<proof.matches[i-1]?.index||/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/u.test(quote))throw failed
    const pair=proof.points?.[i]
    if(pair?.quote!==quote||typeof pair.say!=="string"||!pair.say.trim()||
       pair.say.trim().split(/\s+/u).length>=20||quote.toLowerCase().includes(pair.say.trim().toLowerCase()))throw failed
    return {say:pair.say,quote}
  })
  const title=proof.title?.trim()||url.href
  return Buffer.from(JSON.stringify({title,from:url.hostname,url:url.href,points,thrown_out:0}))
}
