import json,subprocess,soundfile as sf,numpy as np,os
from tracks import lufs
SR=44100; OUT='/home/user/work/front/assets/sound'; os.makedirs(OUT,exist_ok=True)
T=json.load(open('timing.json')); R=json.load(open('room.json')); gain={}
def enc(x,name,q,extra=()):
    sf.write('/tmp/e.wav',x.astype(np.float32),SR,subtype='FLOAT'); subprocess.run(['ffmpeg','-v','error','-y','-i','/tmp/e.wav',*extra,'-map_metadata','-1','-c:a','libmp3lame','-q:a',str(q),f'{OUT}/{name}.mp3'],check=True); return os.path.getsize(f'{OUT}/{name}.mp3')
def tp(x): 
    from scipy.signal import resample_poly
    return np.abs(resample_poly(x,4,1,axis=0)).max()
tot=0
WANT={'candle':-25.5,'warm':-26,'voices':-22.5,'morning':-21.5}      # how loud each layer sits when it is fully in
Q={'candle':6,'warm':8,'voices':7,'morning':6}
for s in WANT:
    xs={v:sf.read(f'stems/{s}-{v}.wav',always_2d=True)[0] for v in 'AB'}; k=.84/max(tp(x) for x in xs.values()); l=np.mean([lufs(x*k) for x in xs.values()]); gain[s]=round(float(10**((WANT[s]-l)/20)),4)
    for v,x in xs.items():
        n=enc(x*k,f'{s}-{v.lower()}',Q[s]); tot+=n; print(s,v,'peak',round(float(tp(x*k)),2),'loudness',round(lufs(x*k),1),'gain',gain[s],n//1024,'KB')
for s,q in(('room',7),('beds',8)): 
    x=sf.read(f'stems/{s}.wav',always_2d=True)[0]; n=enc(x,s,q); tot+=n; print(s,n//1024,'KB','peak',round(float(tp(x)),2))
deg={'Bb':'I','Bb7':'I','Bb/D':'I','Bb/F':'I','Gm':'I','F7':'V','Eb':'IV','Cm':'IV'}
J=dict(period=T['period'],pre=T['pre'],beats=T['beats'],chords={v.lower():[deg[c] for c in T['chords'][v]] for v in 'AB'},gain=gain,**R)
json.dump(J,open(OUT+'/score.json','w'),separators=(',',':')); print('total',round(tot/1e6,2),'MB')
