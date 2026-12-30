import './globals.css'
import type {Metadata} from 'next'
export const metadata:Metadata={
 title:"Tallow",description:"An assistant that lives on one dollar. Give it a job, free: it tells you the price first and hands you the finished file.",
 metadataBase:new URL('https://trytallow.vercel.app'),alternates:{canonical:'/'},openGraph:{url:'https://trytallow.vercel.app/',images:[{url:'/room/share.jpg',width:1200,height:630}]}
}
export const viewport={themeColor:"#000000"}
export default function Layout({children}:{children:React.ReactNode}){
 return <html lang="en"><head>
 <link rel="preload" as="image" type="image/avif" href="/room/poster-wide.avif" fetchPriority="high" media="(aspect-ratio > 92/100)"/>
 </head><body>{children}</body></html>
}
