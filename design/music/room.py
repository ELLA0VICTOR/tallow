# the room: every sound is a recording, cut and levelled. One file, "room", holds all the short sounds; "beds" holds the fire's breath and the wind.
import numpy as np,soundfile as sf,subprocess,json
from scipy.signal import butter,sosfiltfilt,fftconvolve
from play import ir,db
SR=44100; H='/home/claude/'; rng=np.random.default_rng(3)
def load(p,ch=2):
    r=subprocess.run(['ffmpeg','-v','error','-i',p,'-ar',str(SR),'-ac',str(ch),'-f','f32le','-'],capture_output=True).stdout; return np.frombuffer(r,np.float32).reshape(-1,ch).astype(np.float64)
bp=lambda x,t,f:sosfiltfilt(butter(2,f,t,fs=SR,output='sos'),x,axis=0)
rms=lambda x:np.sqrt((x**2).mean()); 
def fade(x,a,b): x=x.copy(); a=int(a*SR);b=int(b*SR); x[:a]*=np.linspace(0,1,a)[:,None]**2; x[-b:]*=np.linspace(1,0,b)[:,None]**2; return x
def snaps(f,k=3.2):
    h=bp(f,'high',1000); e=np.sqrt(np.convolve((h**2).mean(1),np.ones(88)/88,'same')); fl=np.median(e); out=[]; i=0
    while i<len(e):
        if e[i]>fl*k:
            j=last=i
            while j<len(e) and j-last<int(.035*SR):
                if e[j]>fl*2: last=j
                j+=1
            out.append((i,last,e[i:last+1].max()/fl)); i=j
        i+=1
    return out
A=load(H+'rafaelmardojai/blanket/data/resources/sounds/fireplace.ogg'); B=load(H+'aaryanverma/inkrail/Sources/Inkrail/Resources/ambient-fire.wav')
clips=[]
for nm,f in(('ezwa',A),('sandberg',B)):
    ev=snaps(f); print(nm,len(ev),'snaps, strongest',sorted([round(20*np.log10(x[2])) for x in ev],reverse=True)[:12])
    for a,b,p in ev:
        s=max(0,a-int(.004*SR)); x=f[s:min(len(f),b+int(.05*SR))]
        if len(x)<int(.03*SR) or len(x)>int(.42*SR): continue
        x=bp(x,'high',220) if len(x)>400 else x; x=fade(x,.002,min(.05,len(x)/SR*.5)); clips.append((p,nm,x/np.abs(x).max()))
clips.sort(key=lambda c:-c[0]); pick=[c for c in clips if c[1]=='ezwa'][:16]+[c for c in clips if c[1]=='sandberg'][:20]; print(len(clips),'usable, kept',len(pick),'from',{n:sum(c[1]==n for c in pick) for n in('ezwa','sandberg')})
SLOT=.55; items={}; parts=[]; pos=0.0
def add(name,x,pad=.12):
    global pos
    pz=np.zeros((int(pad*SR),2)); parts.extend([pz,x]); items.setdefault(name,[]).append([round(pos+pad,4),round(len(x)/SR,4)]); pos+=(len(pz)+len(x))/SR
for p,nm,x in pick: add('snap',x*.8)
IRr=ir(1.1,11)                                                                                   # a smaller echo: the room itself, not the hall
def wet(x,g): n=len(x)+int(1.3*SR); d=np.zeros((n,2)); d[:len(x)]=x; w=np.stack([fftconvolve(d[:,c],IRr[:,c])[:n] for c in(0,1)],1); return fade(d+w*db(g),.002,.3)
def lev(x,peak): return x*peak/np.abs(x).max()
mt=load(H+'krishkoria/dear-sky/public/sounds/light.m4a'); mt=fade(mt,.004,.5); add('match',lev(wet(mt,-20),.7))
se=load(H+'apoapsis138/armarius/ars_magica_manager/assets/sounds/seal.wav'); body=bp(se,'low',320); se=fade(se+body*1.6,.004,.12); add('seal',lev(wet(se,-15),.7))
bl=load(H+'joseaveleira/the-spanish-house/public/assets/sounds/human/blow_candle_3.ogg'); bl=fade(bp(bp(bl,'low',4200),'high',160),.01,.25); add('snuff',lev(wet(bl,-17),.6))
pu=load(H+'bendikv/daylight/tools/cat_sounds/purr.wav'); X=int(.22*SR); n=len(pu); L=pu.copy()                                 # one long purr from two breaths, joined where the cat is quiet
for k in range(2):
    a=L[-X:]*np.cos(np.linspace(0,np.pi/2,X))[:,None]+pu[:X]*np.sin(np.linspace(0,np.pi/2,X))[:,None]; L=np.concatenate([L[:-X],a,pu[X:]])
L=fade(L,.35,.9); add('purr',lev(bp(L,'high',45),.75))
# a finished job: two hand chimes, rolled, in the harmony of the moment, already in the hall
import play
I2=play.IR
for name,ns in(('chimeI',(77,82,86)),('chimeIV',(75,79,87)),('chimeV',(77,81,84))):
    d=np.zeros((int(5*SR),2))
    for k,nn in enumerate(ns): x=play.note('chime',nn,False,3.6).copy(); x*=np.linspace(1,0,len(x))[:,None]**1.5; i=int((.02+.085*k)*SR); d[i:i+len(x)]+=x*db(-3*k)
    d=play.lp(d,5200); w=np.stack([fftconvolve(d[:,c],I2[:,c])[:len(d)] for c in(0,1)],1); add(name,lev(fade(d+w*db(-4),.002,1.2),.6))
parts.append(np.zeros((int(.3*SR),2))); R=np.concatenate(parts); sf.write('stems/room.wav',R.astype(np.float32),SR,subtype='FLOAT')
# beds: the fire's steady breath with the snaps taken out, and the wind
def quiet(f):
    h=np.sqrt(np.convolve((bp(f,'high',700)**2).mean(1),np.ones(132)/132,'same')); fl=np.median(h); g=np.minimum(1,fl*1.7/np.maximum(h,1e-9)); k=np.hanning(900); k/=k.sum()
    from scipy.ndimage import minimum_filter1d
    g=np.convolve(minimum_filter1d(g,700),k,'same'); return f*g[:,None]
br=quiet(A); print('fire breath',round(len(br)/SR,1),'s'); br=bp(br,'high',90); w=load(H+'rafaelmardojai/blanket/data/resources/sounds/wind.ogg'); w=bp(bp(w,'low',1500),'high',70)      # heard through glass
br=br[int(2*SR):int(18*SR)]; bd=np.concatenate([np.zeros((int(.12*SR),2)),br*.12/rms(br),np.zeros((int(.2*SR),2)),w*.12/rms(w),np.zeros((int(.2*SR),2))])
beds={'breath':[.12,round(len(br)/SR,3)],'wind':[round(.32+len(br)/SR,3),round(len(w)/SR,3)]}
sf.write('stems/beds.wav',(bd*min(1,.95/np.abs(bd).max())).astype(np.float32),SR,subtype='FLOAT'); print('beds peak',np.abs(bd).max())
json.dump(dict(room=items,beds=beds),open('room.json','w')); print({k:v if len(v)<3 else len(v) for k,v in items.items()},beds,'room',round(len(R)/SR,1),'s')
