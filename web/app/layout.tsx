import './globals.css'
import type {Metadata} from 'next'
export const metadata:Metadata={
 title:"Tallow",description:"An assistant that lives on one dollar. Give it a job, free: it tells you the price first and hands you the finished file.",
 metadataBase:new URL('https://tallow-by-victor.vercel.app'),openGraph:{images:[{url:'/room/share.jpg',width:1200,height:630}]}
}
export const viewport={themeColor:"#000000"}
export default function Layout({children}:{children:React.ReactNode}){
 return <html lang="en"><head>
 <link rel="preload" href="/fonts/head.woff2" as="font" type="font/woff2" crossOrigin="anonymous"/>
 <link rel="preload" as="image" href="/room/poster-tall.jpg" media="(max-aspect-ratio:92/100)"/>
 <link rel="preload" as="image" href="/room/poster-wide.jpg" media="(aspect-ratio > 92/100)"/>
 </head><body>{children}</body></html>
}
