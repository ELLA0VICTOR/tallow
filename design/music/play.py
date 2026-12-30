import numpy as np,soundfile as sf,json,re,os,sys
from scipy.signal import fftconvolve,butter,sosfilt,sosfiltfilt,resample
from score import *
SR=44100; BEAT=.78; PRE=.30; TAIL=5.0
scan=json.load(open('scan.json')); rng=np.random.default_rng(1818)
for e in scan['tub']+scan['tub1']: # bells are named by the note you hear, an octave under the scan
    g=re.search(r'_([A-G]#?)(\d)_',os.path.basename(e['p'])); e['midi']=12*(int(g[2])+1)+N[g[1][0]]+('#' in g[1])+12
    e['cent']=8 if abs(e['cent'])>15 else e['cent']
PICK={'harp':lambda e:'_f' in e['p'],'folk':lambda e:'_v3_' in e['p'] ,'vc':lambda e:'_v3_' in e['p'],'vcp':None,'vn':lambda e:'_v2' in e['p'],'va':lambda e:'_v2_' in e['p'],'cb':lambda e:'_v3_' in e['p'],'hn':lambda e:'_v2_' in e['p'] or ('_v3_' in e['p'] and e['midi']>=53),
 'fl':lambda e:True,'cl':lambda e:'_v2_' in e['p'] and abs(e['cent'])<20,'glock':lambda e:'loud' in e['p'] or 'medium' in e['p'],'tub':lambda e:'_v4_' in e['p'],'tub1':lambda e:'ff' in e['p'] or '_f_' in e['p'],'chime':lambda e:True,'organ':lambda e:True,'ped':lambda e:True,'sv':lambda e:'_f' in e['p']}
cache={}; last={}
def raw(p):
    if p not in cache:
        x,sr=sf.read(p,always_2d=True); 
        if x.shape[1]==1: x=np.repeat(x,2,1)
        cache[p]=x.astype(np.float64)
    return cache[p]
def lp(x,f): return sosfilt(butter(1,f,'low',fs=SR,output='sos'),x,axis=0)
def hp(x,f): return sosfilt(butter(2,f,'high',fs=SR,output='sos'),x,axis=0)
notes={}
def note(inst,midi,held,maxlen):
    """one recorded note, moved to the right pitch: returns stereo audio starting at its onset, at level 1"""
    es=[e for e in scan[inst] if PICK[inst](e)]
    es=sorted(es,key=lambda e:abs(e['midi']-midi)); near=[e for e in es if abs(e['midi']-midi)<=max(abs(es[0]['midi']-midi)+ (1 if inst not in('chime','tub','tub1') else 0),0) ]
    e=near[0]
    if len(near)>1 and last.get((inst,midi))==near[0]['p']: e=near[1]
    last[(inst,midi)]=e['p']; key=(e['p'],midi)
    if key not in notes:
        x=raw(e['p']); r=2**((midi-e['midi']-e['cent']/100)/12); n=int(min(len(x),(12 if held else 14)*SR*max(1,r)))
        x=x[:n]; k=int(round(n/r)); y=resample(np.concatenate([x,np.zeros((n//8,2))]),int(round((n+n//8)/r)),axis=0)[:k]
        mo=np.sqrt(np.convolve((y**2).sum(1)/2,np.ones(441)/441,'same')); 
        if held:
            ref=np.sqrt((y[int(.5*SR):int(2.2*SR)]**2).mean()); on=int(np.argmax(mo>ref*.35))
            z=y[on:]; mo=np.sqrt(np.convolve((z**2).sum(1)/2,np.ones(8820)/8820,'same')); ref=np.sqrt((z[int(.15*SR):int(2*SR)]**2).mean())
            z=z*np.clip((ref/np.maximum(mo,ref*.12)),.4,3)[:,None]**.65/ref          # even out the swells a little, keep the bow
        else:
            pk=mo.max(); on=max(0,int(np.argmax(mo>pk*.15))-90); z=y[on:]; ref=np.sqrt((z[:int(.35*SR)]**2).mean()); z=z/ref
        notes[key]=z
    return notes[key][:int(maxlen*SR)]
# ------ time: a breathing pulse shared by every layer
beat=np.zeros(BARS*3+1)
drift=np.cumsum(rng.normal(0,.004,BARS*3)); drift-=np.linspace(0,drift[-1],BARS*3)
for i in range(BARS*3): beat[i+1]=beat[i]+BEAT*SLOW.get(i//3+1,1)*(1+drift[i]*.5+rng.normal(0,.006))
PERIOD=round(beat[-1],3); beat*=PERIOD/beat[-1]
def T(b): return float(np.interp(b,np.arange(BARS*3+1),beat)) if b<=BARS*3 else PERIOD+(b-BARS*3)*BEAT
LEN=int((PRE+PERIOD+TAIL)*SR)
db=lambda d:10**(d/20)
class Track:
    def __init__(s,inst,gain,pan=0,width=.6,soft=None,low=None,wet=-9,held=True,att=.07,rel=.25,early=.05,jit=.010,damp=None):
        s.__dict__.update(locals()); s.buf=np.zeros((LEN,2))
    def hit(s,b,d,midi,vel=0,phrase=1,roll=0,lead=0):
        bar=int(b//3)+1; g=db(s.gain+vel+phrase*PHRASE.get(bar,0)+rng.normal(0,.5)); t=T(b)+rng.normal(0,s.jit)+roll-lead; t1=T(b+d)
        L=t1-t
        x=note(s.inst,midi,s.held,L+s.rel+.4 if s.held else 9).copy(); n=len(x)
        if s.held:
            a=int(s.att*SR); x[:a]*=(.5-.5*np.cos(np.linspace(0,np.pi,a)))[:,None]; k=int((L+s.early)*SR); r=int(s.rel*SR)
            if k+r<n: x=x[:k+r]; x[k:]*=(.5+.5*np.cos(np.linspace(0,np.pi,r)))[:,None]
            else: x[-r:]*=(.5+.5*np.cos(np.linspace(0,np.pi,r)))[:,None]
            q=np.linspace(0,1,len(x)); x*=(db(-1.5)+(1-db(-1.5))*np.sin(np.pi*np.clip(q*1.15,0,1)))[:,None]   # a small swell in every long note
            t-=s.early
        else: 
            if s.damp:                                                                 # a ringer stops the bell with a hand when the next one starts
                k=int((L+s.damp)*SR); r=int(.55*SR)
                if k+r<n: x=x[:k+r]; x[k:]*=(np.linspace(1,0,r)**2)[:,None]; n=len(x)
            f=min(n,int(.4*SR)); x[-f:]*=np.linspace(1,0,f)[:,None]**2
        i=int((PRE+t)*SR)
        if i<0: x=x[-i:]; i=0
        x=x[:LEN-i]; s.buf[i:i+len(x)]+=x*g
    def out(s):
        y=s.buf
        if s.low: y=hp(y,s.low)
        if s.soft: y=.25*y+.75*lp(y,s.soft)
        mid=y.mean(1,keepdims=True); y=mid+(y-mid)*s.width
        a=(s.pan+1)*np.pi/4; return y*np.array([np.cos(a),np.sin(a)])*2**.5
def ir(sec=2.4,seed=7):
    r=np.random.default_rng(seed); n=int(sec*1.25*SR); t=np.arange(n)/SR; o=np.zeros((n,2))
    for lo,hi,dec in((60,350,1.0),(350,1500,.92),(1500,4000,.66),(4000,9000,.38)):
        b=sosfiltfilt(butter(2,(lo,hi),'band',fs=SR,output='sos'),r.normal(size=(n,2)),axis=0); o+=b/np.sqrt((b**2).mean())*np.exp(-6.9*t/(sec*dec))[:,None]*{60:.8,350:1,1500:.7,4000:.3}[lo]
    o*=(1-np.exp(-t/.02))[:,None]                                                     # the room answers a moment later
    for k in range(14):                                                                 # first bounces off the walls
        d=int((.009+.05*r.random()**1.3)*SR); o[d,r.integers(0,2)]+=r.choice([-1,1])*9*np.exp(-d/SR/.03)
    pre=int(.016*SR); o=np.concatenate([np.zeros((pre,2)),o]); return o/np.sqrt((o**2).sum(0).mean())
IR=ir()
def mix(tracks):
    dry=np.zeros((LEN,2)); send=np.zeros((LEN,2))
    for t in tracks: y=t.out(); dry+=y; send+=y*db(t.wet)
    w=np.stack([fftconvolve(send[:,c],IR[:,c])[:LEN] for c in(0,1)],1); w=hp(w,140)
    o=dry+w; f=int(1.6*SR); o[-f:]*=(.5+.5*np.cos(np.linspace(0,np.pi,f)))[:,None]; return hp(o,28)
def up(L,k=12): return [(b,d,n+k) for b,d,n in L]
S={}
# ---------- 1. the candle: one harp, almost alone; in the second verse small bells carry the tune
def candle(v):
    h=Track('harp',-15,pan=-.12,width=.7,soft=5600,wet=-7,held=False); o=Track('harp',-25,pan=.05,width=.7,soft=8000,wet=-4,held=False); l=Track('folk',-23.5,pan=-.2,width=.6,soft=3200,wet=-8,held=False); c=Track('chime',-19.5,pan=.16,width=.8,soft=7500,wet=-4,held=False,damp=.12)
    ch=CH[v]
    for bar in range(1,BARS+1):
        b=(bar-1)*3; last=bar in(24,28)
        if v=='A' or bar>=25:
            P=HARP3[ch[bar-1]]
            for k,n in enumerate(P): 
                if last and k: continue
                l.hit(b+k,1,n,(1.5 if k==0 else -2),.5)
        else:
            for k,n in enumerate(HARP6[ch[bar-1]]): 
                if last and k>2: continue
                l.hit(b+k*.5,.5,n,(1 if k==0 else -3.2+.5*np.sin(k)),.6)
    if v=='A':
        for b,d,n in MEL: h.hit(b,d,n,1 if b%3==0 else -.5,1,lead=.012)
        for b,d,n in MEL:
            if b>=48: o.hit(b,d,n+12,0,.8)
        for b,d,n in LOW:
            if d>=3 or b in(51,): h.hit(b,d,n,-8,.6,roll=-.045)     # a rolled second note under the long ones
    else:
        for b,d,n in MEL: c.hit(b,d,n+12,0 if b%3==0 else -1,.9)
        for b,d,n in MEL: h.hit(b,d,n,-7,.7)
    for b,d,n in ECHO: (c if v=='A' else o).hit(b,d,n,2.5 if v=='A' else 5,.35)
    return [h,o,l,c]
# ---------- 2. warmth: low strings under it
def warm(v):
    cb=Track('cb',-22.5,pan=.18,width=.4,soft=900,wet=-14,att=.16,rel=.5,early=.09); vc=Track('vc',-22,pan=.28,width=.7,soft=1700,wet=-9,att=.18,rel=.5,early=.09); a1=Track('va',-24,pan=.1,width=.8,soft=1700,wet=-7,att=.2,rel=.55,early=.1); a2=Track('va',-25,pan=-.12,width=.8,soft=1700,wet=-7,att=.2,rel=.55,early=.1); q=Track('vc',-18.5,pan=.22,width=.6,soft=2400,wet=-8,att=.12,rel=.35,early=.08); cl=Track('cl',-24,pan=-.2,width=.6,soft=1500,wet=-6,att=.1,rel=.3,early=.05)
    ch=CH[v]; i=0
    while i<BARS:                                        # hold a chord as long as the harmony stays, but never longer than two bars
        j=i+1
        while j<BARS and ch[j]==ch[i] and j-i<2: j+=1
        d=(j-i)*3; P=PAD[ch[i]]; b=i*3
        cb.hit(b,d,P[0] if P[0]>=30 else P[0]+12,0,.6); 
        if v=='A': vc.hit(b,d,P[1],0,.7)
        a1.hit(b,d,P[2],0,.7); a2.hit(b,d,P[3],0,.7); i=j
    if v=='B':
        for b,d,n in CELLO: q.hit(b,d,n,0,.9)
    for b,d,n in LOW:
        if 48<=b<72 or v=='B': cl.hit(b,d,n,-1 if v=='B' else 0,.8)
    return [cb,vc,a1,a2,q,cl]
# ---------- 3. voices: the tune sung by strings, then by a horn
def voices(v):
    v1=Track('vn',-16.5,pan=-.3,width=.8,soft=2900,wet=-6,att=.10,rel=.26,early=.075); v2=Track('va',-20.5,pan=.05,width=.8,soft=2300,wet=-6,att=.11,rel=.28,early=.075); hn=Track('hn',-15.5,pan=.3,width=.6,soft=2100,wet=-4,att=.06,rel=.24,early=.05); v3=Track('vn',-21.5,pan=-.25,width=.9,soft=2600,wet=-5,att=.16,rel=.4,early=.09)
    if v=='A':
        for b,d,n in MEL: v1.hit(b,d,n,0,1.1)
        for b,d,n in LOW: v2.hit(b,d,n,0,1)
        for b,d,n in ECHO: v1.hit(b,d,n-12,-1,.7)
    else:
        for b,d,n in MEL: hn.hit(b,d,n-12,0,1.1)
        for b,d,n in LOW: v2.hit(b,d,n,-1,1)
        for i,c in enumerate(CH['B']):                    # a quiet high chord behind the horn
            if i%2==0: v3.hit(i*3,6 if CH['B'][min(i+1,27)]==c else 3,TRI[c][2]+ (12 if TRI[c][2]<66 else 0),-2,.8)
            elif CH['B'][i-1]!=c: v3.hit(i*3,3,TRI[c][2]+(12 if TRI[c][2]<66 else 0),-2,.8)
        for b,d,n in ECHO: hn.hit(b,d,n-24,-2,.6)
    return [v1,v2,hn,v3]
# ---------- 4. morning: high strings, flute, church bells, organ, a soft roll into the high notes
def morning(v):
    hi=Track('vn',-15.5,pan=-.28,width=1,soft=4200,wet=-5,att=.09,rel=.26,early=.07); fl=Track('fl',-18.5,pan=.12,width=.7,soft=5200,wet=-4,att=.07,rel=.22,early=.05); tb=Track('tub1',-12.5,pan=.35,width=.9,soft=3600,wet=-3,held=False,damp=.8); t2=Track('tub',-14.5,pan=.35,width=.9,soft=3600,wet=-3,held=False,damp=.8); gl=Track('glock',-22,pan=.3,width=.8,soft=7000,wet=-3,held=False); og=Track('organ',-25,pan=0,width=1,soft=2200,wet=-5,att=.12,rel=.4,early=.05); pd=Track('ped',-20.5,pan=0,width=.6,soft=500,wet=-12,att=.12,rel=.4,early=.05); hn=Track('hn',-20.5,pan=.32,width=.6,soft=1800,wet=-4,att=.08,rel=.3,early=.05)
    ch=CH[v]
    for b,d,n in MEL: hi.hit(b,d,n+12,0,1.1)
    for b,d,n in ECHO: hi.hit(b,d,n,-2,.8)
    for b,d,n in (MEL if v=='A' else FILL): fl.hit(b,d,n+(12 if v=='A' else 0),0,.9)
    for b,d,n in FILL: gl.hit(b,d,n+(12 if v=='B' and n<84 else 0),0,.5)
    for i,c in enumerate(ch):
        bar=i+1; b=i*3
        if bar in(1,3,5,7,9,11,13,15,17,18,19,20,21,22,23,25,27):
            k=BELL[c]; (tb if k in(82,84) else t2).hit(b,3,k,0 if bar%4==1 or bar in(19,20,23) else -3,.5)
        if i==0 or ch[i-1]!=c or (i%2==0):
            d=3
            while (i*3+d)<BARS*3 and ch[(i*3+d)//3]==c and ((i*3+d)//3)%2==1: d+=3
            for n in TRI[c]: og.hit(b,d,n,0,.6)
            pd.hit(b,d,PAD[c][0]+12 if PAD[c][0]<36 else PAD[c][0],0,.5)
    for b,d,n in LOW: 
        if d>=1: hn.hit(b,d,n-12,0,.9)
    fx=np.zeros((LEN,2)); C='/home/claude/sgossner/vcsl/'
    cy,_=sf.read(C+'Idiophones/Struck Idiophones/Suspended Cymbal 1/susCymb1_cresc_4s.wav',always_2d=True); e=np.sqrt(np.convolve((cy**2).mean(1),np.ones(2205)/2205,'same')); pk=int(e.argmax()); cy=cy/e.max()
    ti,_=sf.read(C+'Membranophones/Struck Membranophones/Timpani 1/Roll/Timpani3_Roll_v3_rr1_Sum.wav',always_2d=True); ti=np.repeat(ti,2,1) if ti.shape[1]==1 else ti
    for bar,g in((17,-28),(19,-25)):
        i=int((PRE+T((bar-1)*3))*SR)-pk; x=cy[:LEN-i]*db(g); fx[i:i+len(x)]+=lp(x,7000)
    s1,_=sf.read(C+'Idiophones/Struck Idiophones/Sleigh Bells/Sleighbells_Hit_rr1_Mid.wav',always_2d=True); s2,_=sf.read(C+'Idiophones/Struck Idiophones/Sleigh Bells/Sleighbells_Hit_rr2_Mid.wav',always_2d=True)
    sl=[]
    for x in(s1,s2):
        if x.shape[1]==1: x=np.repeat(x,2,1)
        e=np.sqrt(np.convolve((x**2).mean(1),np.ones(441)/441,'same')); on=max(0,int(np.argmax(e>e.max()*.2))-200); sl.append(x[on:]/e.max())
    for q in range(BARS*3):
        if q>=72+9: break
        a=[-27,-33,-31][q%3]+PHRASE.get(q//3+1,0)*.4; x=sl[q%2]*db(a+rng.normal(0,.8)); i=int((PRE+T(q)+rng.normal(0,.008))*SR); x=x[:LEN-i]; fx[i:i+len(x)]+=x*[.8,1]
    class F: wet=-8
    F.out=lambda s:fx; return [hi,fl,tb,t2,gl,og,pd,hn,F()]
if __name__=='__main__':
    os.makedirs('stems',exist_ok=True)
    for name,fn in(('candle',candle),('warm',warm),('voices',voices),('morning',morning)):
        if len(sys.argv)>1 and name not in sys.argv[1:]: continue
        for v in 'AB':
            o=mix(fn(v)); sf.write(f'stems/{name}-{v}.wav',o.astype(np.float32),SR,subtype='FLOAT'); print(name,v,'peak %.2f rms %.1f dB'%(np.abs(o).max(),20*np.log10(np.sqrt((o**2).mean()))),flush=True)
    json.dump(dict(period=PERIOD,pre=PRE,beats=[round(float(x),3) for x in beat],chords=CH),open('timing.json','w')); print('period',PERIOD)
