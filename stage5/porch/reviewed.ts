// Human-checked words and cue boundaries for the three exact public WAVs.
// A different byte sequence always uses the visitor transcript unchanged.
const scripts:Record<string,[number,number,string][]> = {
 "003dc8bcfdd1c80649deccc5d8b45bf3b59231f2796e96bc3d6b28898755f8e1":[
  [0,1.3,"Hi I'm Victor"],[1.72,2.85,"I gave an AI"],[2.85,4.62,"one dollar and a to-do list"],
  [5,6.44,"to see how far it could get"],[6.64,8.54,"It tells me the price before it starts"],
  [8.86,10,"and when the dollar is gone"],[10,10.96,"it goes out"]],
 "5d7f728b5ec2355916cc242845384285e8f52eb82533838712ff7f8a13b08fc7":[
  [0,.54,"This year"],[.55,1.58,"I finished my degree in"],[1.58,3.13,"mechatronics engineering"],
  [3.45,4.74,"Then I spent the rest of it"],[4.74,5.59,"building things"],[5.59,6.8,"and entering hackathons"],
  [7.06,7.93,"It was a good year"],[7.93,9.06,"and I'm not done yet"]],
 "b659769fffed1fdc443c2eff1d5a83f5d54a7ecc7e553efe8e9ea3fe401b0586":[
  [0,.54,"Victor"],[.83,1.99,"if you're hearing this"],[2.19,3.12,"next Christmas"],
  [3.5,4.96,"I hope you finish what you've started"],[5.3,6,"Call home"],[6.4,7.24,"get some sleep"],
  [7.42,9.59,"and be proud of how far you've come"]]
}
export function reviewed(hash:string){
 return scripts[hash]?.flatMap(([a,b,text])=>text.split(" ").map((word,i,row)=>({
   word,start:a+(b-a)*i/row.length,end:a+(b-a)*(i+1)/row.length
 })))
}
