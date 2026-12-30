import {spawnSync} from "node:child_process"
import {mkdirSync,readFileSync,writeFileSync} from "node:fs"
import {fileURLToPath} from "node:url"
import {join} from "node:path"
import {createHash} from "node:crypto"

export const folder=fileURLToPath(new URL("../../.local/demo5",import.meta.url))
export const pages=JSON.parse(readFileSync(new URL("../../stage4/porch/fixtures.json",import.meta.url))).pages
export const digest=b=>createHash("sha256").update(b).digest("hex")
export function ffmpeg(args,input){
  const r=spawnSync("ffmpeg",["-v","error","-nostdin",...args],{input,maxBuffer:16*1024*1024,windowsHide:true,timeout:30000})
  if(r.status!==0||!r.stdout?.length)throw Error("Could not process test media.")
  return r.stdout
}
export function pcm(file){
  return ffmpeg(["-i",file,"-map","0:a:0","-vn","-ac","1","-ar","48000","-f","s16le","pipe:1"])
}
const voiceSpecs=[
  [4,"slt","We reached the market just in time for hot bread and jam."],
  [7,"rms","The window was still open when the rain began. I moved the books off the table and closed it."],
  [11,"awb","Our boat left the dock on a very calm day. We sailed past a group of rocky islands and a small wooden hut. On our way home the sky turned gold."],
  [15,"kal","I planted mint in a large clay pot last year. It grew so well that I had to give some of it to the family next door. Now the whole street can make tea from the leaves in my garden."],
  [19,"kal16","We built a shelf out of a single plank of wood. My first idea was to fill it with books. Then I found a little stone bird at the weekend market. The bird now sits beside the books and looks out at the street below."],
  [24,"slt","When I was a child I liked to take the train to the lake in winter. The water looked dark and still. We brought a big lunch and shared it on the wooden steps by the pier. I still remember the old man who sold paper boats. We bought two and watched them sail away on the cold water."],
  [31,"rms","All the lights went out just as we sat down for dinner. We had a box of matches and a candle in the drawer by the stove. Soon the table was bright enough for everyone to see. We sat there for a long time telling stories and drinking tea. Even when the lights came back on we left the candle burning until the very last guest had gone home. It was one of the best evenings of that winter."],
  [38.2,"awb","At the top of the hill we stopped for a rest. We could see the river bending past the school and then around the edge of the woods. A narrow bridge crossed the river in the middle of town. From up there it looked as small as a match. We took a different path on the way back and found a quiet clearing full of yellow flowers. The sun was almost gone by the time we reached the bridge. We put our bags on the ground and watched the last boats come in. It was a good day to be out walking."],
  [39,"slt","There is a little shop around the corner that sells old maps. The owner keeps them flat in a set of wide wooden drawers. My favorite one shows the street where I live before there were any houses here. The whole place was once a field of fruit trees. I bought a copy and took it home to show my friends. We looked at it for hours and tried to work out where the trees once stood. Now when I walk down the street I look at the gardens in a new way. I wonder how many of those trees are still growing today."],
  [39.8,"rms","Last summer I learned how to bake bread in a small oven. The first loaf came out flat and hard but it smelled lovely. The next time I left the dough to rise in a warm spot by the window. That made all the difference. When I cut into the loaf the crust broke with a gentle sound and the inside was soft. I brought some across the road for a friend who had given me the recipe. We ate it together with butter and a little honey. Since then I have baked a fresh loaf almost every week. It is the best part of my day."]
]

export function fixtures(){
  mkdirSync(folder,{recursive:true})
  const records=voiceSpecs.map(([target,voice,text],i)=>{
    const id="voice"+(i+1)
    const data=ffmpeg(["-f","lavfi","-i","flite=voice="+voice+":text='"+text+"'","-ac","1","-ar","48000","-f","s16le","pipe:1"])
    const speed=data.length/96000/(target-.15)
    const webm=i%2===0
    const name=id+(webm?".webm":".mp4")
    const encoded=ffmpeg(["-f","s16le","-ac","1","-ar","48000","-i","pipe:0",
      "-af","atempo="+speed.toFixed(6)+",apad","-t",String(target),
      ...(webm?["-c:a","libopus","-b:a","64k","-f","webm"]:["-c:a","aac","-b:a","96k","-movflags","+frag_keyframe+empty_moov","-f","mp4"]),
      "pipe:1"],data)
    writeFileSync(join(folder,name),encoded)
    const seconds=pcm(join(folder,name)).length/96000
    if(seconds>40||seconds<target-.05||encoded.length>4_000_000)throw Error("Bad test duration or size")
    const item={id,name,seconds,bytes:encoded.length,type:webm?"audio/webm":"audio/mp4",sha256:digest(encoded)}
    console.log(id,name,seconds.toFixed(3)+"s",encoded.length+"B")
    return item
  })
  writeFileSync(join(folder,"fixtures.json"),JSON.stringify({records,pages},null,2)+"\n")
}
