import {fileURLToPath} from 'node:url'
export default {
 devIndicators:false,experimental:{inlineCss:true},
 poweredByHeader:false,turbopack:{root:fileURLToPath(new URL('.',import.meta.url))},
 async headers(){return [
  ...['room','fonts','sound'].map(dir=>({source:'/'+dir+'/:path*',headers:[{key:'Cache-Control',value:'public, max-age=31536000, immutable'}]})),
  {source:'/:path*',headers:[{key:'X-Content-Type-Options',value:'nosniff'},{key:'Referrer-Policy',value:'no-referrer'},{key:'Permissions-Policy',value:'camera=(), microphone=(self), geolocation=()'},{key:'Content-Security-Policy',value:"frame-ancestors 'none'; object-src 'none'; base-uri 'self'"}]},
  ...['/house/:path*','/api/:path*'].map(source=>({source,headers:[{key:'X-Robots-Tag',value:'noindex, nofollow, noarchive'}]}))
 ]}
}
