import {createHash} from "node:crypto"
import {publicURL} from "../../stage4/porch/fetch.ts"
import {Refusal} from "../../stage4/porch/private.ts"

type Proof={verified:boolean,words:number,quotes:number,sha256:string,fetchMs:number,aiMs:number,
  matches:{index:number,length:number,digest:string}[]}
const digest=(data:Buffer|string)=>createHash("sha256").update(data).digest("hex")

// The broker has already looked up the three model-selected quotes in the
// source document. Recheck the file and all three matches before reformatting.
// The headings are short extracts, so there is no ungrounded AI prose.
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
    const phrase=quote.match(/^(.{8,92}?)(?:[,;:]\s|$)/u)?.[1]??quote.slice(0,88).replace(/\s+\S*$/u,"")
    return {say:phrase.length<quote.length?phrase+"…":phrase,quote}
  })
  const slug=url.pathname.split("/").filter(Boolean).at(-1)?.replace(/\.\w{1,6}$/,"").replace(/[-_]+/g," ")
  const title=slug&&/^[\p{L}\d ]{3,88}$/u.test(slug)?slug[0].toUpperCase()+slug.slice(1):"Three things to know"
  return Buffer.from(JSON.stringify({title,from:url.hostname,url:url.href,points,thrown_out:0}))
}
