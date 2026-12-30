import sys,time; sys.path.insert(0,'/home/user/work/scene')
from room import *; import grade, os
import argparse; ap=argparse.ArgumentParser(); ap.add_argument('--cam',default='wide'); ap.add_argument('--w',type=int,default=720); ap.add_argument('--s',type=int,default=48); ap.add_argument('--life',type=float,default=.83); ap.add_argument('--fill',type=int,default=12); ap.add_argument('--tag',default='p'); ap.add_argument('--passes',default='candle,sky,sun'); a=ap.parse_args()
t=time.time(); reset(); G=materials(); build_window(G); build_curtain(G); build_cabinet(G); build_desk(G); build_holder(G); build_props(G); info=build_room(G)
from objects import *; import objects; from cat import cat
strip_tex(); omats(G); k=cat(G); k.location=((-.335,-.035,WZ0) if not TALL else (-.215,-.035,WZ0)); k.scale=(1.12 if not TALL else .98,)*3
seq=['film','letter','bugfix','papers','watch','film','letter','robbery','film','papers','letter','film']; protos={n:f(G) for n,f in KINDS.items()}
used=set()
for i in range(a.fill):
    c,r=i%COLS,i//COLS; x0,x1,z0,z1=cell(c,r); o=protos[seq[i]] if seq[i] not in used else dup(protos[seq[i]]); used.add(seq[i]); w=o.location; o.location=((x0+x1)/2,-.055,z0)
for n,o in protos.items():
    if n not in used: o.location=(0,-50,-50)
build_candle(G,a.life,True); L=lights(info); cams=cameras()
w=a.w; h=int(w*10/16) if a.cam=='wide' else int(w*2.28); setup(w,h,a.s,.06)
L['candle'].location=(CANX,CANY,candle_top(a.life)+.026)
print('built',time.time()-t); P={}
for p in a.passes.split(','):
    t=time.time(); only(L,['sky','sky2'] if p=='sky' else [p]); f=f'/home/user/work/out_{a.tag}_{p}.exr'; render(f,cams[a.cam]); P[p]=read(f); print(p,time.time()-t,P[p][...,:3].mean(),np.percentile(P[p][...,:3],99))
np.savez('/home/user/work/out_%s.npz'%a.tag,**P)
if 'candle' in P: grade.show(P['candle']*np.array([1,.56,.26,1])*3+ (P['sky']*np.array([.10,.2,.5,1])*.25 if 'sky' in P else 0),f'/home/user/work/{a.tag}_night.png')
if 'sun' in P: grade.show(P['sun']*np.array([1,.62,.34,1])*.35+P['sky']*np.array([.75,.75,1,1])*.8,f'/home/user/work/{a.tag}_morn.png')
