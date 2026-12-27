"""Bounded local rehearsal. No external input, credentials or network."""
import os, resource, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor

def ff(*args):
    subprocess.run(['/opt/tallow/bin/ffmpeg','-nostdin','-hide_banner','-loglevel','error',
                    '-filter_threads','1','-threads','1',*args],check=True,timeout=60)

if sys.argv[1]=='files':
    with open('frames.bin','wb') as out:
        for i in range(16):
            out.write(bytes([i])*(2**20))
        out.flush()
        os.fsync(out.fileno())
    with open('frames.bin','rb') as src:
        for i in range(16):
            assert src.read(2**20)==bytes([i])*(2**20)
elif sys.argv[1]=='memory':
    images=bytearray(224*2**20)
    for n in range(0,len(images),4096): images[n]=1
    time.sleep(12)
    assert sum(images)==len(images)//4096
elif sys.argv[1]=='video':
    ff('-f','lavfi','-i','testsrc2=size=480x854:rate=24','-t','12','-c:v','mpeg4','-threads','1','source.mp4')
    ff('-i','source.mp4','-ss','2','-t','6','-c:v','mpeg4','-threads','1','clip.mp4')
    assert os.stat('clip.mp4').st_size>1000
    # Repeated render passes over the cut simulate a batch of encodes.
    # Discard duplicate renders to avoid filling the durable filesystem.
    def render(slot):
        ff('-stream_loop','3','-i','clip.mp4','-vf','scale=540:960,eq=contrast=1.05',
           '-c:v','mpeg4','-threads','1','-f','null','-')
    start=time.monotonic()
    with ThreadPoolExecutor(max_workers=5) as pool:
        while True:
            usage=resource.getrusage(resource.RUSAGE_CHILDREN)
            if usage.ru_utime+usage.ru_stime>=955: break
            if time.monotonic()-start>1100: raise TimeoutError()
            list(pool.map(render,range(5)))
else: raise ValueError()
