# close pictures of the six finished things, and the wax seal
import sys; sys.path.insert(0,'/home/user/work/scene')
from room import *; from objects import *; import time
def agx(c):
    A=np.array([[.842479062253094,.0784335999999992,.0792237451477643],[.0423282422610123,.878468636469772,.0791661274605434],[.0423756549057051,.0784336,.879142973793104]])
    B=np.array([[1.19687900512017,-.0980208811401368,-.0990297440797205],[-.0528968517574562,1.15190312990417,-.0989611768448433],[-.0529716355144438,-.0980434501171241,1.15107367264116]])
    c=np.maximum(c@A.T,1e-10); x=np.clip((np.log2(c)+12.47393)/16.5,0,1); x2=x*x;x4=x2*x2
    c=15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232
    l=(c@np.array([.2126,.7152,.0722]))[...,None]; c=np.maximum(c,0)**1.12; c=l+(c-l)*1.22; return np.clip(c@B.T,0,1)
from PIL import Image
reset(); G=materials(); omats(G); strip_tex(); setup(1200,825,40,.04); C.scene.render.film_transparent=False
box('d',-3,3,-1.2,1.4,-.04,0,G['desk'],0)
P={n:f(G) for n,f in KINDS.items()}
def tree(o): 
    r=[o]
    for c in o.children: r+=tree(c)
    return r
T={n:tree(o) for n,o in P.items()}
def light(n,loc,e,size,col=(1,1,1)):
    l=D.lights.new(n,'POINT'); l.energy=e; l.shadow_soft_size=size; l.color=col; o=D.objects.new(n,l); link(o); o.location=loc; return o
key=light('k',(-.20,-.20,.215),2.6,.014,(1,.545,.225)); rim=light('r',(.42,.34,.30),1.5,.12,(.22,.38,1.0)); fill=light('f',(.25,-.75,.45),.55,.3,(1,.62,.34))
c=D.cameras.new('c'); cam=D.objects.new('c',c); link(cam); c.lens=70; c.dof.use_dof=True; c.dof.aperture_fstop=5.6
def look(t,loc): cam.location=loc; d=Vector(t)-Vector(loc); cam.rotation_euler=d.to_track_quat('-Z','Y').to_euler(); c.dof.focus_distance=d.length-.01
sel=sys.argv[1].split(',') if len(sys.argv)>1 else list(KINDS)+['seal']
V=dict(film=((.004,-.01,.052),(.10,-.50,.155)),letter=((0,0,.044),(.06,-.44,.12)),bugfix=((.0,0,.022),(-.13,-.40,.185)),papers=((0,.0,.055),(.10,-.50,.14)),watch=((0,.0,.052),(-.08,-.50,.13)),robbery=((.012,0,.055),(.05,-.52,.12)))
for n in sel:
    t=time.time()
    if n=='seal': continue
    for k in KINDS:
        for o in T[k]: o.hide_render=k!=n
    look(*V[n]); f='/home/user/work/r/close.exr'; render(f,cam); a=read(f)[...,:3]*3.4
    h,w=a.shape[:2]; yy,xx=np.mgrid[0:h,0:w]; vig=np.clip(1.25-((xx/w-.46)**2*2.6+(yy/h-.52)**2*2.4),0,1)[...,None]; e=np.clip(np.minimum(yy/h,1-yy/h)*7,0,1)[...,None]
    a=agx(a*vig*(.25+.75*e)); Image.fromarray((a*255).astype('u1')).save(f'/home/user/work/front/assets/obj-{n}.webp','WEBP',quality=88,method=6); print(n,'%.0f'%(time.time()-t),flush=True)
if 'seal' in sel:
    for k in KINDS:
        for o in T[k]: o.hide_render=True
    for o in T['letter']:
        if o.name.split('.')[0] in('seal','emb'): o.hide_render=False
    D.objects['d'].hide_render=True; C.scene.render.film_transparent=True; C.scene.render.resolution_x=C.scene.render.resolution_y=360
    s=[o for o in T['letter'] if o.name.startswith('seal')][0]; m=s.matrix_world.translation; nrm=(s.matrix_world.to_3x3()@Vector((0,-1,0))).normalized(); look(m,m+nrm*.30); c.lens=36*.30/.042; c.dof.use_dof=False
    key.location=m+nrm*.10+Vector((-.09,0,.10)); key.data.energy=1.1; key.data.color=(1,.80,.62); rim.data.energy=.3; f='/home/user/work/r/close.exr'; render(f,cam); a=read(f); al=np.clip(a[...,3:],0,1); rgb=agx(np.where(al>.01,a[...,:3]/np.maximum(al,.01),0)*3.0); Image.fromarray((np.concatenate([rgb,al],2)*255).astype('u1')).save('/home/user/work/front/assets/seal.webp','WEBP',quality=90); print('seal')
