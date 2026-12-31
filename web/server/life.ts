export const birth=Date.parse('2027-01-01T00:00:00Z')
export const end=Date.parse('2027-01-10T00:00:00Z')
export const real=(ms:number)=>ms>=birth
export const jobsPerDay=80
export const ownerBudget=37-8
export function daily(spent:number,day:string){
 const date=Date.parse(day)
 if(date>=end)return 0
 return Math.max(0,(real(date)?53:21.58)-spent)/Math.ceil((end-date)/86400000)
}
export function wake(start:string,i:number,again:boolean){
 const ms=Date.parse(start)
 return again&&ms===birth+300000?birth+305*60000:ms+i*240000
}
export function canStart(quoted:string,now:number){
 return quoted===new Date(now).toISOString().slice(0,10)&&now<end&&
   (real(now)||now<birth-300000)
}
export function lifetime(house:number,visitor:number){
 return Math.max(0,Math.round((100-house-visitor)*1e7)/1e7)
}
