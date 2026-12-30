import numpy as np,soundfile as sf,json,sys
from PIL import Image,ImageDraw
from score import *
SR=44100; J=json.load(open('timing.json')); beats=np.array(J['beats']); PRE=J['pre']
def T(b): return np.interp(b,np.arange(len(beats)),beats)
def cqt(x,t0,t1,hop=.04,lo=28,hi=100):
    x=x[int(max(0,t0)*SR):int(t1*SR)]; n=len(x); H=int(hop*SR); out=np.zeros((hi-lo+1,n//H+1))
    N=2**int(np.ceil(np.log2(n+SR))); X=np.fft.rfft(x,N); f=np.fft.rfftfreq(N,1/SR)
    for m_ in range(lo,hi+1):
        c=440*2**((m_-69)/12); bw=c*2**(1/24)-c*2**(-1/24); g=np.exp(-.5*((f-c)/(bw*.42))**2); y=np.fft.irfft(X*g*2,N)[:n]; e=np.sqrt(np.convolve(y**2,np.ones(H)/H,'same'))[::H]; out[m_-lo,:len(e)]=e
    return out
def draw(files,name,t0=0,t1=36):
    ims=[]
    for f,mel in files:
        x,_=sf.read(f,always_2d=True); C=cqt(x.mean(1),t0,t1); D=20*np.log10(C/C.max()+1e-6); im=((np.clip(D,-48,0)+48)/48*255).astype(np.uint8)[::-1]; I=Image.fromarray(im).resize((1700,72*6),0).convert('RGB'); d=ImageDraw.Draw(I)
        for b,dur,n in mel:
            a=(T(b)+PRE-t0)/(t1-t0)*1700; z=(T(b+dur)+PRE-t0)/(t1-t0)*1700; y=(100-n)*72*6/73
            d.rectangle((a,y-1,z-2,y+7),outline=(255,90,40))
        ims.append(I)
    o=Image.new('RGB',(1700,sum(i.height+6 for i in ims)));y=0
    for i in ims:o.paste(i,(0,y));y+=i.height+6
    o.save(name)
if __name__=='__main__':
    U=[(b,d,n+12) for b,d,n in MEL]
    draw([('stems/candle-A.wav',MEL),('stems/voices-A.wav',MEL)],'cq1.png'); draw([('stems/candle-B.wav',U),('stems/morning-A.wav',U)],'cq2.png')
