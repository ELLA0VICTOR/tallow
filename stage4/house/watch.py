"""Compare only readable, non-transient text in two saved public pages."""
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path
import re
import unicodedata

from common import require

VOID = set('area base br col embed hr img input link meta param source track wbr'.split())
IGNORE = set('head script style template svg noscript iframe canvas'.split())
VOLATILE = re.compile(
    r'(?:^|[\W_])(?:ad|ads|advert|advertisement|adslot|advertising|adserver|clock|'
    r'countdown|counter|ticker|timer|pageviews?|viewcount|visitorcount|hitcount|'
    r'current-time|live-time|live-count|sponsored-post|sponsored-link)(?:[\W_]|$)',re.I)


class Readable(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.suppressed=[]
        self.text=[]
        self.locations=[]

    def handle_starttag(self,tag,attrs):
        if self.suppressed:
            if tag not in VOID:self.suppressed.append(tag)
            return
        info={key:(val or '') for key,val in attrs}
        style=info.get('style','').replace(' ','').lower()
        markers=' '.join(info.get(a,'') for a in ('class','id','role','aria-label','data-testid'))
        if (tag in IGNORE or 'hidden' in info or info.get('aria-hidden','').lower()=='true' or
            'display:none' in style or 'visibility:hidden' in style or VOLATILE.search(markers) or
            any(key in info for key in ('data-ad','data-countdown','data-clock','data-counter'))):
            if tag not in VOID:self.suppressed.append(tag)

    def handle_endtag(self,tag):
        if tag in self.suppressed:
            del self.suppressed[len(self.suppressed)-1-self.suppressed[::-1].index(tag):]

    def handle_data(self,data):
        if not self.suppressed:
            self.text.append(data)
            self.locations.append((self.getpos(),data))


def readable(html):
    require(isinstance(html,str) and 0<len(html)<=3_500_000,'This page is empty or too large.')
    p=Readable()
    p.feed(html)
    p.close()
    s=' '.join(unicodedata.normalize('NFC',' '.join(p.text)).split())
    s=re.sub(r'\b(?:local time|time now|current time|clock)\s*[:=]?\s*\d\d?:\d\d(?::\d\d)?(?:\s*[ap]m)?\b','',s,flags=re.I)
    s=re.sub(r'\b[\d,.]+ (?:visitors online|views|page views|visits today)\b','',s,flags=re.I)
    s=' '.join(s.split())
    require(len(s)>=20,'This page has too little readable text.')
    return s


def watch(before,after):
    old,new=readable(before),readable(after)
    old_hash=sha256(old.encode()).hexdigest()
    new_hash=sha256(new.encode()).hexdigest()
    output=Path('watch.txt')
    with output.open('x',encoding='utf-8') as report:
        if old==new:report.write('The readable text is unchanged.\n\n'+new+'\n')
        else:report.write('Before\n\n'+old+'\n\nAfter\n\n'+new+'\n')
    return dict(changed=old!=new,oldHash=old_hash,newHash=new_hash,file=output.name)


def watch_tests(before):
    """Apply replayable edits to a saved snapshot, with no live requests."""
    original=readable(before)
    body=re.search(r'<body\b[^>]*>',before,re.I)
    index=body.end() if body else 0
    def insert(text):
        return before[:index]+text+before[index:]
    harmless=[
        insert('\n \t  \n '),
        insert('<!-- new campaign starts on Monday -->'),
        insert('<style>.badge{width:28px}</style>'),
        insert('<script>const challenge = "today"</script>'),
        insert('<div hidden>Applications open</div>'),
        insert('<div aria-hidden="true">One more</div>'),
        insert('<aside class="ad">Try our cloud</aside>'),
        insert('<div id="sponsored-link">Deal of the week</div>'),
        insert('<div data-ad>Today only</div>'),
        insert('<div role="timer">23:51:13</div>'),
        insert('<div id="clock">13:03</div>'),
        insert('<div data-countdown>21h 35m</div>'),
        insert('<span class="visitor-counter">66 visitors</span>'),
        insert('<p>1,345 views</p>'),
        insert('<span>Current time 12:01 PM</span>'),
        insert('<p style="display: none">Hidden title</p>'),
        insert('<section class="adslot"><b>Sale</b><br>50%</section>'),
        insert('<div class="countdown">2 days left</div>'),
        insert('<link rel="canonical" href="/example">'),
        insert('<p>438 visitors online</p>'),
    ]
    real=[insert('<p>'+change+'</p>') for change in [
        'A partner has joined the challenge.', 'The final submission deadline is 23:00 UTC.',
        'The prize is now $500.', 'Submissions close on December 30.',
        'Include a demo link.', 'The new partner challenge is live.',
        'Applications have closed.', 'One entry per team.']]
    # Also recognize a replacement and a deletion in visible text.
    parser=Readable()
    parser.feed(before)
    parser.close()
    lines=before.split('\n')
    for (line,col),text in parser.locations:
        token=re.search(r'\b[A-Za-z]{4,}\b',text)
        if not token or token[0] not in original:continue
        offset=sum(len(x)+1 for x in lines[:line-1])+col
        start,end=offset+token.start(),offset+token.end()
        if before[start:end]!=token[0]:continue
        real.extend([before[:start]+'revised'+before[end:],before[:start]+before[end:]])
        break
    ignored=sum(readable(x)==original for x in harmless)
    caught=sum(readable(x)!=original for x in real)
    return dict(ignored=ignored,caught=caught)
