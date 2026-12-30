import {normalize,render} from "./media.ts"
import {Refusal} from "../../stage4/porch/private.ts"

try{
  const chunks:Buffer[]=[]
  for await(const part of process.stdin)chunks.push(part)
  const data=JSON.parse(Buffer.concat(chunks).toString())
  const action=process.argv[2]
  if(action==="normalize")console.log(JSON.stringify({ok:true,seconds:normalize(data.seconds)}))
  else if(action==="render")console.log(JSON.stringify({ok:true,check:render(data.words,data.date)}))
  else throw Error()
}catch(e){
  console.log(JSON.stringify({ok:false,reason:e instanceof Refusal?e.message:"I couldn't make the film."}))
}
