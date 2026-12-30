import type {Metadata} from "next"
import "./house.css"

export const metadata: Metadata = {
  title: "The house · Tallow",
  description: "Private work and receipts.",
  referrer: "no-referrer",
  robots: {index:false,follow:false,nocache:true,noarchive:true,nosnippet:true}
}

// This fires during parsing, before hydration or client effects. Only a pending
// HTTP response is shared with React. The fragment is never sent in a URL.
const exchange = String.raw`
(function () {
  if (!location.hash) return;
  var fragment = location.hash.slice(1);
  history.replaceState(history.state, "", location.pathname);
  var key = fragment.startsWith("key=") ? fragment.slice(4) : fragment;
  window.houseExchange = fetch("/api/house/login", {
    method: "POST", cache: "no-store", credentials: "same-origin",
    redirect: "error", referrerPolicy: "no-referrer",
    headers: {"content-type":"application/json"},
    body: JSON.stringify({key:key})
  }).catch(function () { return null; });
})();
`

export default function HouseLayout({children}:{children:React.ReactNode}){
  return <>
    <script dangerouslySetInnerHTML={{__html:exchange}} />
    {children}
  </>
}
