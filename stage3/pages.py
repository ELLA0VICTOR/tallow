"""Build the five full-page fixtures locally from fixed NASA URLs."""
import html, re, urllib.request, json, pathlib, hashlib
from concurrent.futures import ThreadPoolExecutor

def fetch(planet):
    url='https://science.nasa.gov/'+planet+'/facts/'
    with urllib.request.urlopen(url,timeout=30) as page:
        assert page.url.startswith('https://science.nasa.gov/')
        data=page.read(2_000_000).decode()
    article=data.split('<article',1)[1].split('</article>',1)[0]
    body=' '.join(re.findall(r'<p\b[^>]*>(.*?)</p>',article,re.S|re.I))
    text=' '.join(html.unescape(re.sub('<[^>]*>','',body)).split())
    words=len(text.split())
    print(planet,words)
    return dict(url=url,text=text,words=words,sha256=hashlib.sha256(text.encode()).hexdigest())

with ThreadPoolExecutor(4) as pool:
    pages=list(pool.map(fetch,['mars','saturn','neptune','earth','jupiter','venus','mercury']))
chosen=[r for r in pages if 800<=r['words']<=3000][:5]
assert len(chosen)==5
out=pathlib.Path('.local')
out.mkdir(exist_ok=True)
(out/'pages.json').write_text(json.dumps(chosen),encoding='utf8')
