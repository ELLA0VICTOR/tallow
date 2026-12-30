import soundfile as sf,numpy as np,sys,json
from PIL import Image,ImageDraw
f=sys.argv[1]; x,sr=sf.read(f,always_2d=True); n=int(sr*.4); L=[]
print('len %.1f s, peak %.3f (%.1f dBFS), samples over 0.99: %d, dc %.5f'%(len(x)/sr,np.abs(x).max(),20*np.log10(np.abs(x).max()),(np.abs(x)>.99).sum(),x.mean()))
r=[20*np.log10(np.sqrt((x[i:i+sr*3]**2).mean())+1e-9) for i in range(0,len(x)-sr*3,sr*3)]; print('level every 3 s:',' '.join('%d'%v for v in r))
d=np.abs(np.diff(x,axis=0)).max(1); 
# a click is a jump far bigger than its neighbourhood
b=int(.02*sr); m=d[:len(d)//b*b].reshape(-1,b); pk=m.max(1); med=np.array([np.median(pk[max(0,i-25):i+26]) for i in range(len(pk))]); c=np.where((pk>med*9)&(pk>.03))[0]; print('sudden jumps:',[(round(i*b/sr,2),round(float(pk[i]),3)) for i in c][:30])
gap=[i*.05 for i in range(int(len(x)/sr/.05)-1) if np.sqrt((x[int(i*.05*sr):int((i+1)*.05*sr)]**2).mean())<1e-4]; print('silent moments:',len(gap),gap[:5],gap[-3:])
