import soundfile as sf,numpy as np,glob,os,re,json
from scipy.signal import fftconvolve
V='/home/claude/sgossner/vsco-2-ce/';C='/home/claude/sgossner/vcsl/'
SETS={'harp':C+'Chordophones/Composite Chordophones/Concert Harp','folk':C+'Chordophones/Composite Chordophones/Folk Harp','chime':C+'Idiophones/Struck Idiophones/Hand Chimes','tub':C+'Idiophones/Struck Idiophones/Tubular Bells 2','tub1':C+'Idiophones/Struck Idiophones/Tubular Bells 1','glock':C+'Idiophones/Struck Idiophones/Glockenspiel','organ':C+'Aerophones/Edge-blown Aerophones/Pipe Organ/Quiet','ped':C+'Aerophones/Edge-blown Aerophones/Pipe Organ/Quiet Pedal',
'vc':V+'Strings/Cello Section/susvib','vn':V+'Strings/Violin Section/susVib','va':V+'Strings/Viola Section/susvib','sv':V+'Strings/Solo Violin/Arco Vib','cb':V+'Strings/Solo Contrabass/SusVib','hn':V+'Brass/F Horn/sus','fl':V+'Woodwinds/Flute/expvib','cl':V+'Woodwinds/Clarinet/susLong'}
N={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def f0(x,sr,guess):
    # autocorrelation near the named note, any octave
    x=x-x.mean(); n=min(len(x),int(sr*.6)); x=x[:n]*np.hanning(n); X=np.abs(np.fft.rfft(x,2**18))
    f=np.fft.rfftfreq(2**18,1/sr); best=None
    for m in range(guess%12,120,12):
        for c in np.arange(-70,71,2):
            fr=440*2**((m+c/100-69)/12)
            if fr<24 or fr>5000: continue
            h=np.arange(1,9)*fr; h=h[h<sr/2]; idx=np.round(h/f[1]).astype(int); s=0
            for k,i in enumerate(idx): s+=np.log1p(X[max(0,i-3):i+4].max()/ (X.max()+1e-9)*200)/(k+1)**.5
            # penalise energy at half (sub) harmonics
            o=((np.arange(1,8)+.5)*fr); o=o[o<sr/2]; oi=np.round(o/f[1]).astype(int); q=sum(np.log1p(X[max(0,i-3):i+4].max()/(X.max()+1e-9)*200)/(k+1)**.5 for k,i in enumerate(oi))
            sc=s-.6*q
            if best is None or sc>best[0]: best=(sc,m,c)
    return best[1],best[2]
out={}
for k,d in SETS.items():
    L=[]
    for p in sorted(glob.glob(d+'/*.wav')):
        x,sr=sf.read(p,always_2d=True); m=x.mean(1); e=np.sqrt(np.convolve(m**2,np.ones(int(sr*.01))/(sr*.01),'same')); pk=e.max()
        on=int(np.argmax(e>pk*.03)); s80=int(np.argmax(e>pk*.6))
        end=len(e)-int(np.argmax(e[::-1]>pk*.03))
        nm=re.search(r'_([A-G]#?)(-?\d)_',os.path.basename(p)); g=N[nm[1][0]]+('#' in nm[1])
        a=on+int(sr*.35 if k in('vc','vn','va','sv','cb','hn','fl','cl','organ','ped') else on+0 if 0 else sr*.05)
        mm,c=f0(m[a if k in('vc','vn','va','sv','cb','hn','fl','cl','organ','ped') else on+int(sr*.05):],sr,g)
        sus=np.sqrt((m[on+int(sr*.4):on+int(sr*1.4)]**2).mean())
        L.append(dict(p=p,midi=mm,cent=float(c),on=on/sr,t60=(s80-on)/sr,len=(end-on)/sr,sr=sr,ch=x.shape[1],pk=float(np.abs(x).max()),sus=float(sus)))
    out[k]=L; print('==',k,len(L),'sr',L[0]['sr'],'ch',L[0]['ch'])
    for e in sorted(L,key=lambda e:(e['midi'],e['p'])): print('  ',os.path.basename(e['p'])[-34:],'midi',e['midi'],'cent',int(e['cent']),'on %.2f rise %.2f len %.1f sus %.4f pk %.2f'%(e['on'],e['t60'],e['len'],e['sus'],e['pk']))
json.dump(out,open('scan.json','w'))
