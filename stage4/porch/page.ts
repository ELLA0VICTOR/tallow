import { createHash } from "node:crypto"
import { Allowance,askFreeModel,busy,gateways,preferred,transport } from "../../stage2/porch.ts"
import { fetchPage,publicURL } from "./fetch.ts"
import { type Emit,Refusal } from "./private.ts"

function digest(text:string|Buffer) {return createHash("sha256").update(text).digest("hex")}

export function excerpt(text:string) {
  const words=text.slice(0,24_001).split(/\s+/u)
  let end=0,bytes=0
  for(const word of words) {
    bytes+=Buffer.byteLength(word)+1
    if(bytes>24_000 || end===3000) break
    end++
  }
  const selected=words.slice(0,end).join(" ")
  if(selected.length<48 || /[\x00-\x1f\u202a-\u202e\u2066-\u2069]/u.test(selected))
    throw new Refusal("I couldn't find readable text on that page.")
  return selected
}

// The brief is extractive. Its only prose is three original passages,
// in page order, checked again against the entire visible page.
export function brief(url:string,source:string,quotes:string[]) {
  const invalid=new Refusal("I couldn't verify three quotes on the page.")
  if(quotes.length!==3 || new Set(quotes.map(q=>q.trim())).size!==3) throw invalid
  const entries=quotes.map(quote=>{
    const index=source.indexOf(quote)
    if(index<0 || quote.trim().length<8 || /[\x00-\x1f]/u.test(quote)) throw invalid
    return {index,quote}
  }).sort((a,b)=>a.index-b.index)
  const file=Buffer.from(["Tallow   /   Three things to know","",...entries.map(
    ({quote},i)=>String(i+1)+".  “"+quote+"”\n"),"Source   "+publicURL(url).href,""].join("\n"))
  const matches=entries.map(({quote,index})=>({index,length:quote.length,digest:digest(quote)}))
  return {file,check:{verified:true,quotes:matches.length,matches,sha256:digest(file),
    sourceDigest:digest(source)}}
}

export async function page(url:string,ledgerPath:string,emit:Emit=()=>{}) {
  const start=performance.now()
  emit("reading","Opening the public page")
  const meta={title:""}
  const source=await fetchPage(url,undefined,undefined,meta)
  const lecture=source.search(/LECTURE I\. A CANDLE:.{1,130}I purpose/i)
  const text=excerpt(lecture>=0&&url.endsWith("/pg14474.txt")?source.slice(lecture):source)
  const words=text.split(" ").length
  const fetched=performance.now()
  emit("thinking","Choosing three passages from "+words+" words")
  const ledger=new Allowance(ledgerPath)
  try {
    const result=await askFreeModel({task:{kind:"page",text,full:true,explain:true},used:0,
      retried:false,computerDollars:0},preferred,ledger,transport(await gateways()))
    if(!result.answer||!result.explanations) throw new Refusal(busy)
    const answered=performance.now()
    emit("checking","Looking up every quote in the original text")
    const {file,check}=brief(url,source,result.answer)
    const points=result.answer.map((quote,i)=>({quote,say:result.explanations![i]}))
      .sort((a,b)=>source.indexOf(a.quote)-source.indexOf(b.quote))
    const title=meta.title.trim()||url
    const neurons=result.attempts.reduce((n,a)=>n+(a.neurons??0),0)
    return {file,check:{...check,title,points,words,model:result.model,neurons,attempts:result.attempts,
      fetchMs:Math.round(fetched-start),aiMs:Math.round(answered-fetched)}}
  } finally { ledger.db.close() }
}
