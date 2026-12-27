// Money enters the ledger in integer billionths of a dollar.
export const scale=1e9
const minimum=100000
export const limits={house:650000000,porch:240000000}
export function units(dollars:number) {
  if(!Number.isFinite(dollars)||dollars<0||dollars>1) throw Error("Invalid cost")
  return Math.ceil(dollars*scale)
}
export function validate(price:number) {
  if(!Number.isSafeInteger(price)||price<minimum||price>limits.house||price%minimum) throw Error("Invalid price")
  return price
}
const table={watch:5,brief:60,clips:80,paperwork:100,bug:200,openSmall:50,openMedium:150,openLarge:400,
  sample:3,slow:2}
export type Kind=keyof typeof table
export function quote(kind:Kind,count:number,history:number[]=[],fixed=minimum) {
  if(!Object.hasOwn(table,kind)||!Number.isSafeInteger(count)||count<=0||count>1e6||
    !Number.isSafeInteger(fixed)||fixed<0||
    history.some(n=>!Number.isFinite(n)||n<0||n>scale)) throw Error("Invalid features")
  if(history.length<5) return {price:validate(table[kind]*minimum),basis:"first guess"}
  const p90=history.slice().sort((a,b)=>a-b)[Math.ceil(history.length*0.9)-1]
  return {price:validate(Math.ceil((fixed+p90*count)*13/(10*minimum))*minimum),basis:"90th percentile"}
}
