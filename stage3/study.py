"""Synthetic offline work only. All generated inputs belong to this test."""
import io, json, os, pathlib, resource, shutil, subprocess, sys, tarfile, time
from concurrent.futures import ThreadPoolExecutor
P=pathlib.Path
out=P.cwd()
mode,storage=sys.argv[1:]
trial=mode=='learn'
here=out/'scratch'
if storage=='ram':
    import tempfile
    here=P(tempfile.mkdtemp(dir='/dev/shm'))
else: here.mkdir()
os.chdir(here)
os.environ.update(HOME=str(here),TMPDIR=str(here),PATH='/opt/tallow/bin:/usr/bin:/bin')
started=time.monotonic()
def call(*args):
    subprocess.run(args,check=True,timeout=90,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
def cpu():
    u=resource.getrusage(resource.RUSAGE_CHILDREN)
    return u.ru_utime+u.ru_stime
def exercise(fn):
    end=cpu()+(75 if trial else 955)
    with ThreadPoolExecutor(max_workers=5) as pool:
        while cpu()<end:
            if time.monotonic()-started>1120: raise TimeoutError()
            list(pool.map(fn,range(5)))
def video():
    def ff(*args):
        call('/opt/tallow/bin/ffmpeg','-nostdin','-hide_banner','-loglevel','error',
             '-filter_threads','1','-threads','1',*args)
    ff('-f','lavfi','-i','testsrc2=size=480x854:rate=24','-t','12','-c:v','mpeg4','-threads','1','source.mp4')
    ff('-i','source.mp4','-ss','2','-t','6','-c:v','mpeg4','-threads','1','clip.mp4')
    assert P('clip.mp4').stat().st_size>1000
    shutil.copyfile('clip.mp4',out/'clip.mp4')
    def render(slot):
        ff('-stream_loop','3','-i','clip.mp4','-vf','scale=540:960,eq=contrast=1.05',
           '-c:v','mpeg4','-threads','1','-f','null','-')
    exercise(render)
def web():
    manifest={'name':'local-demo','version':'1.0.0','dependencies':{'cards':'file:./cards'}}
    items={'package.json':json.dumps(manifest),'cards/package.json':json.dumps({'name':'cards','version':'1.0.0'}),
           'cards/index.js':"module.exports = x => '<p>'+x.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</p>'",
           'test.js':"""const render=require('cards'), fs=require('fs'), assert=require('assert/strict')
const pages=fs.readdirSync('pages').map(n=>fs.readFileSync('pages/'+n,'utf8'))
assert.equal(pages.length,320)
for(let pass=0;pass<250;pass++) for(const p of pages) {
  const html=render(p)
  assert.ok(html.startsWith('<p>Page '))
  assert.ok(html.includes('&amp; &lt;'))
  assert.equal(html.slice(3,-4).replaceAll('&lt;','<').replaceAll('&amp;','&'),p)
}"""}
    for i in range(320): items['pages/%03d.txt'%i]='Page %d '%i+('Demo & < sample. '*20)
    with tarfile.open('project.tgz','w:gz') as f:
        for name,data in items.items():
            entry=tarfile.TarInfo(name)
            entry.size=len(data)
            f.addfile(entry,io.BytesIO(data.encode()))
    with tarfile.open('project.tgz') as f:
        for item in f:
            assert item.name in items and item.isfile()
            path=P(item.name)
            path.parent.mkdir(exist_ok=True)
            path.write_bytes(f.extractfile(item).read())
    call('/opt/tallow/bin/node','/usr/local/share/mise/installs/node/26.10.0/lib/node_modules/npm/bin/npm-cli.js',
         'install','--offline','--ignore-scripts','--no-audit','--no-fund','--install-links')
    exercise(lambda slot:call('/opt/tallow/bin/node','test.js'))
    (out/'tested.txt').write_text('320 pages passed')
try:
    if mode!='web':
        with open('frames.bin','wb') as f:
            for i in range(16): f.write(bytes([i])*2**20)
            f.flush()
            os.fsync(f.fileno())
        with open('frames.bin','rb') as f:
            for i in range(16): assert f.read(2**20)==bytes([i])*2**20
        images=bytearray(224*2**20)
        for i in range(0,len(images),4096): images[i]=1
        time.sleep(3 if trial else 12)
        assert sum(images)==len(images)//4096
        del images
        video()
    if mode!='video': web()
    time.sleep(5 if trial else 40)
finally:
    os.chdir(out)
    shutil.rmtree(here)
