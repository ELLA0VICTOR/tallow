import Tallow from '../components/Tallow'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'

import {night} from '../server/rehearsal.json'

function Clipboard(){
  return <svg id="real-list" viewBox="0 0 760 840" width="760" height="840" aria-label="The first real night">
    <rect width="760" height="840" fill="url(#list-paper)"/>
    <defs><linearGradient id="list-paper"><stop stopColor="#ab703d"/><stop offset="1" stopColor="#dcaa68"/></linearGradient></defs>
    {night.list.map((job,i)=><g key={job.id} transform={'translate(0 '+(i*136+89)+')'}>
      <rect x="16" y="-46" width="38" height="38" fill="none" stroke="currentColor" strokeWidth="6"/>
      <text x="72" textLength="496" lengthAdjust="spacingAndGlyphs">{job.ask}</text>
      <text x="744" textAnchor="end" textLength="143" lengthAdjust="spacingAndGlyphs">{job.price_cents.toFixed(2)}¢</text>
    </g>)}
    <path d="M24 688H735" stroke="currentColor" strokeWidth="4"/>
    <text x="36" y="794">Agreed</text><text x="740" y="794" textAnchor="end">{night.receipt.agreed.toFixed(2)}¢</text>
  </svg>
}

export default function Page(){
  // Send the small portrait image with the first HTML, saving a mobile round trip.
  const phone='data:image/avif;base64,'+readFileSync(join(process.cwd(),'public/room/poster-tall.avif')).toString('base64')
  return <Tallow poster={<><picture id="poster" aria-hidden="true">
    <source media="(max-aspect-ratio:92/100)" type="image/avif" srcSet={phone}/>
    <source media="(max-aspect-ratio:92/100)" srcSet="/room/poster-tall.jpg"/>
    <source type="image/avif" srcSet="/room/poster-wide.avif"/>
    <img src="/room/poster-wide.jpg" {...{elementtiming:'poster'}} fetchPriority="high" alt=""/>
  </picture><Clipboard/></>}/>
}
