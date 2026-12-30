# turns the raw light passes into small web pictures + room.json
import numpy as np, json, os, sys
from PIL import Image
R='/home/user/work/r/'; A='/home/user/work/front/assets/'
G=3.4
def enc(x,s): return (np.clip(np.maximum(x,0)/s,0,1)**(1/G)*255+.5).astype('u1')
def dith(x,s):
    r=np.random.default_rng(1); v=np.clip(np.maximum(x,0)/s,0,1)**(1/G)*255; return np.clip(v+r.uniform(-.5,.5,v.shape[:2]+(1,))+.5,0,255).astype('u1')
def save(a,p,q=84):
    Image.fromarray(a).save(p,'WEBP',quality=q,method=6,exact=True); return os.path.getsize(p)//1024
def load(p,size=None):
    if not os.path.exists(p): return None
    a=np.load(p).astype('f4')
    if size and a.shape[1]!=size[0]: a=np.stack([np.asarray(Image.fromarray(a[...,k]).resize(size,Image.BICUBIC)) for k in range(a.shape[2])],2)
    return a
LT=['c%d'%i for i in range(7)]+['sky','sun']
only=sys.argv[1:] or ['wide','tall']
for lay in only:
    d=R+lay+'/'; o=A+lay+'/'; os.makedirs(o,exist_ok=True); m=json.load(open(d+'meta.json')); m['scale']=json.load(open(o+'room.json')).get('scale',{}) if os.path.exists(o+'room.json') else {}; tot={}
    W,H=m['W'],m['H']
    for n in LT:
        a=load(d+f'base_{n}.npy',(W,H))
        if a is None: continue
        S=dict(sky=1.2,sun=2.2).get(n,3.0); m['scale'][n]=S; tot[n]=save(dith(a[...,:3],S),o+n+'.webp',100)
        if n=='sky': tot['alpha']=save(np.repeat((np.clip(a[...,3:4],0,1)*255).astype('u1'),3,2),o+'alpha.webp',88)
        P=[load(d+f'cab{k}_{n}.npy',(m['cab'][2]-m['cab'][0],m['cab'][3]-m['cab'][1])) for k in range(6)]
        if all(p is not None for p in P):
            P=[p[...,:3] for p in P]; t=np.concatenate([np.concatenate(P[:3],1),np.concatenate(P[3:],1)],0); tot['cab_'+n]=save(dith(t,S),o+f'cab_{n}.webp',92)
    for q in m['kinds']:
        P=[load(d+f'desk_{q}_{n}.npy',(m['desk'][2]-m['desk'][0],m['desk'][3]-m['desk'][1])) for n in LT]; k=load(d+f'dm_{q}.npy')
        if any(p is None for p in P) or k is None: continue
        T=[dith(p[...,:3],m['scale'].get(n,3.)) for p,n in zip(P,LT)]; k=np.repeat((k[...,None]*255).astype('u1'),3,2); T.append(k); t=np.concatenate([np.concatenate(T[:5],1),np.concatenate(T[5:],1)],0); tot['desk_'+q]=save(t,o+f'desk_{q}.webp',92)
    P=[load(d+f'cand_{t}_{n}.npy') for t in('hi','lo') for n in('self','sky','sun')]
    if all(p is not None for p in P):
        h=max(p.shape[0] for p in P); m['candhi']=P[0].shape[0]; m['candlo']=P[3].shape[0]; S=dict(self=4.0,sky=1.2,sun=2.2); T=[]
        for p,n in zip(P,['self','sky','sun']*2): 
            q=np.zeros((h,p.shape[1],4),'f4'); q[:p.shape[0]]=p; al=np.maximum(q[...,3:4],1e-3); T.append(enc(q[...,:3]/al*(q[...,3:4]>.01),S[n]))
        for i in (0,3): q=np.zeros((h,P[i].shape[1],1),'f4'); q[:P[i].shape[0]]=P[i][...,3:4]; T.append(np.repeat((np.clip(q,0,1)*255).astype('u1'),3,2))
        T=[T[0],T[1],T[2],T[6],T[3],T[4],T[5],T[7]]; tot['cand']=save(np.concatenate(T,1),o+'cand.webp',92); m['candh']=h; m['scale']['self']=4.0
    z=load(d+'depth.npy')
    if z is not None: v=np.clip((1/np.clip(z,1.2,40)-1/3.2)/(1/1.6-1/3.2),0,1); v[z>50]=0; Image.fromarray((v*255).astype('u1')).save(o+'depth.webp','WEBP',quality=80); tot['depth']=os.path.getsize(o+'depth.webp')//1024
    f=R+f'out_{lay}.npz'
    if os.path.exists(f):
        q=np.load(f); S=dict(amb=1.3,moon=1.3,sun=1.6,glow=1.0); al=q['amb'][...,3:4]; T=[dith(q[n][...,:3],S[n]) for n in S]; T=[np.where(al>.02,t,np.uint8(0)) for t in T]
        t=np.concatenate([np.concatenate(T[:2],1),np.concatenate(T[2:],1)],0); tot['outside']=save(t,o+'outside.webp',92); tot['outalpha']=save(np.repeat((np.clip(al,0,1)*255).astype('u1'),3,2),o+'outalpha.webp',88)
    json.dump(m,open(o+'room.json','w'))
    print(lay,sum(tot.values()),'KB',tot)
