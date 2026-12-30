import Tallow from '../components/Tallow'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'

export default function Page(){
  // Send the small portrait image with the first HTML, saving a mobile round trip.
  const phone='data:image/avif;base64,'+readFileSync(join(process.cwd(),'public/room/poster-tall.avif')).toString('base64')
  return <Tallow poster={<picture id="poster" aria-hidden="true">
    <source media="(max-aspect-ratio:92/100)" type="image/avif" srcSet={phone}/>
    <source media="(max-aspect-ratio:92/100)" srcSet="/room/poster-tall.jpg"/>
    <source type="image/avif" srcSet="/room/poster-wide.avif"/>
    <img src="/room/poster-wide.jpg" {...{elementtiming:'poster'}} fetchPriority="high" alt=""/>
  </picture>}/>
}
