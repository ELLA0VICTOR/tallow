# renders every light on its own, so the page can mix them live
import sys,os,time,json; sys.path.insert(0,'/home/user/work/scene')
from room import *; from objects import *; from cat import cat; import grade
from bpy_extras.object_utils import world_to_camera_view as w2c
LIFE=[1.0,.82,.64,.46,.28,.12,.02]; KN=list(KINDS)
OUT=f'/home/user/work/r/{LAY}'; os.makedirs(OUT,exist_ok=True)
W,HH=(1920,1200) if not TALL else (900,2052)
sel=sys.argv[1].split(','); SPP=int(sys.argv[2]) if len(sys.argv)>2 else 28
scale=float(sys.argv[3]) if len(sys.argv)>3 else 1; W=int(W*scale); HH=int(HH*scale)
strip_tex(); reset(); G=materials(); omats(G); build_window(G); build_curtain(G); build_cabinet(G); build_desk(G); build_holder(G); build_props(G); info=build_room(G)
k=cat(G); k.location=((-.335,-.035,WZ0) if not TALL else (-.215,-.035,WZ0)); k.scale=(1.12 if not TALL else .98,)*3
L=lights(info); cam=cameras()[LAY]; setup(W,HH,SPP,.045); C.scene.camera=cam
def tree(o): 
    r=[o]
    for c in o.children: r+=tree(c)
    return r
rnd=random.Random(5); slots=[]
for i in range(COLS*ROWS):
    c,r=i%COLS,i//COLS; x0,x1,z0,z1=cell(c,r); d={}
    for n in KN:
        o=KINDS[n](G); e=parent([o],'slot'); e.location=((x0+x1)/2+rnd.uniform(-.006,.006),-.052+rnd.uniform(-.006,.004),z0); e.rotation_euler=(0,0,rnd.uniform(-.16,.16)); sc=dict(film=1.3,letter=1.28,papers=1.3,watch=1.32,robbery=1.25,bugfix=1.06)[n]; e.scale=(sc,)*3; e.location.y-=.010*(n=='bugfix'); d[n]=tree(e)
    slots.append(d)
desk={}
for n in KN:
    o=KINDS[n](G); e=parent([o],'desk'); e.location=(SPOT[0],SPOT[1],0); e.scale=(1.3,)*3; desk[n]=tree(e)
def vis(d,on):
    for o in d: o.hide_render=not on
def hide_all():
    for d in slots:
        for n in KN: vis(d[n],False)
    for n in KN: vis(desk[n],False)
C.view_layer.update()
def px(p): q=w2c(C.scene,cam,Vector(p)); return q.x,1-q.y
def rect(pts,m=.004):
    P=np.array([px(p) for p in pts]); a=P.min(0)-m; b=P.max(0)+m; return a[0],a[1],b[0],b[1]
def snap(r): x0=max(0,int(r[0]*W)); y0=max(0,int(r[1]*HH)); x1=min(W,int(math.ceil(r[2]*W))); y1=min(HH,int(math.ceil(r[3]*HH))); return x0,y0,x1,y1
CABR=snap(rect([(x,y,z) for x in (CX0-.02,CX1+.02) for y in (-CD-.02,0) for z in (CZ0-.016,CZ1+.018)],.002))
DR=snap(rect([(SPOT[0]+dx,SPOT[1]+dy,z) for dx in (-.20,.13) for dy in (-.12,.10) for z in (-.002,.185)],.0))
CR_=snap(rect([(CANX+dx,CANY,z) for dx in (-.062,.062) for z in (-.02,.62)],.0))
def bord(r): return (r[0]/W,r[2]/W,1-r[3]/HH,1-r[1]/HH)
meta=dict(W=W,H=HH,life=LIFE,kinds=KN,cab=CABR,desk=DR,cand=CR_,cells=[],win=rect([(x,.10,z) for x in (WX0,WX1) for z in (WZ0,WZ1)],0),
  winout=rect([(x,0,z) for x in (WX0-.05,WX1+.05) for z in (WZ0-.05,WZ1+.05)],0),
  flame=[px((CANX,CANY,candle_top(l)+.032)) for l in LIFE], top=[px((CANX,CANY,candle_top(l))) for l in LIFE],
  rim=dict(c=px((CANX,CANY,.0585)),l=px((CANX-.0462,CANY,.0585)),f=px((CANX,CANY-.0462,.0585))), spot=px((SPOT[0],SPOT[1],.05)), candw=px((CANX+CR,CANY,.3))[0]-px((CANX-CR,CANY,.3))[0],
  refl=[px((CANX*.98,.10*2-CANY,candle_top(l)+.032)) for l in LIFE], cat=rect([(k.location.x+a,-.05,WZ0+b) for a in (-.14,.13) for b in (0,.12)],0), clip=rect([((-.70 if not TALL else -.315)+a*(1 if not TALL else .62),-.2,b*(1 if not TALL else .62)) for a in (-.1,.1) for b in (0,.27)],0))
for i in range(COLS*ROWS):
    c,r=i%COLS,i//COLS; x0,x1,z0,z1=cell(c,r); meta['cells'].append(rect([(x,-CD,z) for x in (x0-TH*.45,x1+TH*.45) for z in (z0-TH*.45,z1+TH*.45)],0))
if scale==1: json.dump(meta,open(OUT+'/meta.json','w'),indent=1)
def light(n):
    if n=='sky': only(L,['sky','sky2'])
    elif n=='sun': only(L,['sun'])
    else:
        only(L,['candle']); L['candle'].location=(CANX,CANY,candle_top(LIFE[int(n[1:])])+.034)
cand=[]
def candle_at(n,visible=False):
    global cand
    for o in cand: D.objects.remove(o)
    cand=[]
    if n[0]=='c' : cand=build_candle(G,LIFE[int(n[1:])],visible)
def crop(a,r): return a[r[1]:r[3],r[0]:r[2]]
def go(name,r=None):
    f=f'{OUT}/_tmp.exr'; t=time.time(); render(f,cam,bord(r) if r else None); a=read(f); a=crop(a,r) if r else a; np.save(f'{OUT}/{name}.npy',a.astype('f2')); print(name,a.shape,'%.0fs'%(time.time()-t),flush=True)
LT=['c%d'%i for i in range(7)]+['sky','sun']
for s in sel:
    if s.startswith('base'):
        hide_all()
        for n in ([s[5:]] if len(s)>4 else LT):
            if os.path.exists(f'{OUT}/base_{n}.npy'): continue
            candle_at(n); light(n); go('base_'+n)
    if s.startswith('cab'):
        for n in ([s[4:]] if len(s)>3 else LT):
            candle_at(n); light(n)
            for m in range(6):
                if os.path.exists(f'{OUT}/cab{m}_{n}.npy'): continue
                hide_all()
                for i,d in enumerate(slots): vis(d[KN[(i+m)%6]],True)
                go(f'cab{m}_{n}',CABR)
    if s.startswith('desk'):
        for n in ([s[5:]] if len(s)>4 else LT):
            candle_at(n); light(n)
            for q in KN:
                if os.path.exists(f'{OUT}/desk_{q}_{n}.npy'): continue
                hide_all(); vis(desk[q],True); go(f'desk_{q}_{n}',DR)
    if s in('cand','candfix'):
        hide_all(); cand=[]; hid=[o for o in D.objects if o.type in('MESH','CURVE','CURVES') and o.visible_camera]
        for o in hid: o.visible_camera=False
        low=[o for o in D.objects if o.name.split('.')[0] in('dk0','dk1','dk2','dk3','dish','cup','loop','apron','drw','knob','leg','mbx','mb','mbs')]
        for o in low: o.hide_render=True
        for tag,i in (('hi',0),('lo',5)):
            for o in cand: D.objects.remove(o)
            cand=build_candle(G,LIFE[i],True,-.5 if tag=='lo' else -.05)
            for n in ('self','sky','sun'):
                light('c%d'%i) if n=='self' else light(n); 
                r=list(CR_); 
                if tag=='lo': r[3]=min(HH,r[3]+ (r[3]-r[1])//3)
                C.scene.cycles.samples=96; go(f'cand_{tag}_{n}',r); C.scene.cycles.samples=SPP
        for o in hid: o.visible_camera=True
        for o in low: o.hide_render=False
    if s=='mask':
        # what is in front, how far away: rays from the camera, no light needed
        dg=C.evaluated_depsgraph_get(); hide_all(); candle_at('x')
        org=cam.matrix_world.translation; fr=cam.data.view_frame(scene=C.scene); fr=[cam.matrix_world@v for v in fr]; tr,br,bl,tl=fr[0],fr[1],fr[2],fr[3]
        def ray(u,v): p=tl+(tr-tl)*u+(bl-tl)*v; d=(p-org).normalized(); return d
        deskset={o.name for n in KN for o in desk[n]}|{o.name for d in slots for n in KN for o in d[n]}
        for o in D.objects:
            if o.name in deskset: o.hide_viewport=True
        C.view_layer.update(); dg=C.evaluated_depsgraph_get()
        w=W//4; h=HH//4; Z=np.zeros((h,w),'f4')
        for j in range(h):
            for i in range(w):
                d=ray((i+.5)/w,(j+.5)/h); ok,loc,_,_,ob,_=C.scene.ray_cast(dg,org,d); Z[j,i]=(loc-org).dot(Vector((0,1,0))) if ok else 99
        np.save(OUT+'/depth.npy',Z)
        for n in KN:
            for o in desk[n]: o.hide_viewport=False
            C.view_layer.update(); dg=C.evaluated_depsgraph_get(); nm={o.name for o in desk[n]}
            hh=DR[3]-DR[1]; ww=DR[2]-DR[0]; A=np.zeros((hh,ww),'f4')
            for j in range(hh):
                for i in range(ww):
                    d=ray((DR[0]+i+.5)/W,(DR[1]+j+.5)/HH); ok,loc,_,_,ob,_=C.scene.ray_cast(dg,org,d); A[j,i]=1 if ok and ob.name in nm else 0
            np.save(f'{OUT}/dm_{n}.npy',A)
            for o in desk[n]: o.hide_viewport=True
        print('mask done')
