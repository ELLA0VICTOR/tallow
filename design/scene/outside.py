# the valley outside the window, seen through the same camera
import sys; sys.path.insert(0,'/home/user/work/scene')
from room import *; import grade,time
rng=np.random.default_rng(11)
def fbm(x,y,oct=5,seed=0,g=.5):
    r=np.random.default_rng(seed); s=0; a=1
    for o in range(oct):
        th=r.uniform(0,6.28,3); ph=r.uniform(0,6.28,3); f=2**o
        s=s+a*sum(np.sin((x*np.cos(t)+y*np.sin(t))*f+p+1.3*np.sin(.7*f*(x*np.sin(t)-y*np.cos(t))+p*2)) for t,p in zip(th,ph))/3; a*=g
    return s
CAMZ=26.
def H(x,y):
    v=-14+ .0*y
    valley=4.0*fbm(x/90,y/120,4,3)+ (np.abs(x+10)/70)**2*9
    rise=np.clip((y-330)/500,0,None)**1.2*17*(1+.55*fbm(x/260,y/300,3,5))
    q=fbm(x/330+3,y/520,2,8); rg=1-np.abs(fbm(x/150+1,y/260,4,31,.5)); rg2=1-np.abs(fbm(x/46,y/70,4,33,.55)); ridge=np.clip((y-820)/800,0,1)**1.15*(62+34*q+62*rg**2+11*rg2)
    near=np.clip((210-y)/120,0,1)**2*10
    return valley+rise+ridge+near-6
def build(G):
    ny,nx=420,300; ys=90*np.exp(np.linspace(0,math.log(2600/90),ny)); vs=[];fs=[]
    for y in ys:
        w=y*.42+40
        xs=np.linspace(-w,w,nx); z=H(xs,np.full(nx,y)); vs+= list(zip(xs,np.full(nx,y),z))
    for j in range(ny-1):
        for i in range(nx-1): a=j*nx+i; fs.append((a,a+1,a+nx+1,a+nx))
    m=M('snowf'); v=m.coord((.02,.02,.02),kind='Object'); nn=m.noise(v,6,6,.6); c=m.ramp(nn,[(.3,(.70,.74,.82)),(.7,(.88,.90,.94))])
    geo=m.new('NewGeometry'); sx=m.new('SeparateXYZ'); m.link(geo.outputs['Normal'],sx.inputs[0]); steep=m.ramp(sx.outputs['Z'],[(.72,(0,0,0)),(.86,(1,1,1))]); c=m.mix(steep,(.13,.14,.17),c)
    m.set(Base_Color=c,Roughness=.8,Normal=m.bump(m.noise(v,40,5,.6),.4,.5)); mesh('land',vs,fs,m.m,True)
    # trees
    tm=plain('fir',(.035,.055,.045),rough=.9,vary=.4,bumps=6,bstr=.4,bdist=.3); sm=plain('firsnow',(.80,.84,.90),rough=.8,vary=.05,bumps=4,bstr=.4,bdist=.2)
    protos=[]
    for q in range(4):
        r=np.random.default_rng(q); vs=[];fs=[]; mats=[]; L=7; n=18
        for l in range(L):
            z0=.10+.80*l/L; h=.26*(1-.35*l/L); R=.235*(1-l/L)**.85+.03; b=len(vs)
            for k in range(n):
                a=2*math.pi*k/n; rr=R*(1+.22*r.normal()*.8+(.13 if k%2 else -.13)); vs.append((rr*math.cos(a),rr*math.sin(a),z0+r.normal()*.008-(.02 if k%2 else 0)))
            for k in range(n): a=2*math.pi*k/n; vs.append((R*.52*math.cos(a),R*.52*math.sin(a),z0+h*.42+r.normal()*.004))
            vs.append((0,0,z0+h))
            for k in range(n): k2=(k+1)%n; fs.append((b+k,b+k2,b+n+k2,b+n+k)); mats.append(1 if r.random()<.62 else 0); fs.append((b+n+k,b+n+k2,b+2*n)); mats.append(1 if r.random()<.55 else 0)
        o=mesh('tree%d'%q,vs,fs,tm); o.data.materials.append(sm); o.data.polygons.foreach_set('material_index',mats); o.location=(0,-5000,0); protos.append(o)
    def tree(x,y,s):
        p=protos[rng.integers(4)]; o=p.copy(); link(o); o.location=(x,y,H(np.array(x),np.array(y))-.3); o.scale=(s*rng.uniform(.8,1.1),)*2+(s,); o.rotation_euler=(0,0,rng.uniform(0,6))
    houses=[(-17,232,.25),(-4,218,-.15),(11,240,.1),(24,226,-.3),(-31,262,.35),(3,268,.05),(19,284,.2),(-14,292,-.1),(35,272,-.2),(-2,322,.0),(-40,300,.2),(12,345,.1),(29,330,-.15),(-24,350,.1)]
    church=(-6.5,300)
    k=0
    while k<520:
        y=rng.uniform(195,1000)**1.0; x=rng.uniform(-1,1)*(y*.20+14); d=fbm(np.array(x)/60,np.array(y)/80,3,21)
        if d<.10 and y>380: continue
        if any((x-h[0])**2+(y-h[1])**2<11**2 for h in houses) or (y<370 and abs(x-2-.06*(y-230))<26 and rng.random()<.86): continue
        tree(x,y,rng.uniform(7,13)); k+=1
    for x,y,s in ((-24,196,15),(-20,188,11),(27,190,13),(31,199,16),(22,184,9),(-29,204,12)): tree(x,y,s)
    wallm=[plain('w%d'%i,c,rough=.85,vary=.1,bumps=2,bstr=.3,bdist=.1) for i,c in enumerate(((.42,.34,.27),(.34,.20,.15),(.46,.41,.33),(.25,.27,.29)))]
    roofs=plain('roofsnow',(.84,.87,.93),rough=.8,vary=.05,bumps=2,bstr=.4,bdist=.15); stone=plain('stone',(.36,.34,.32),rough=.9); darkw=plain('darkw',(.09,.05,.035),rough=.8)
    glow=M('glow'); glow.set(Base_Color=(0,0,0),Emission_Color=(1,.55,.20),Emission_Strength=1.0); glow.m.name='glow'
    def house(x,y,rot,w=8.5,d=6.5,h=4.6,rh=3.6,mt=0,lit=.62):
        z=float(H(np.array(x),np.array(y)))-.3; o=[]
        o.append(box('hb',-w/2,w/2,-d/2,d/2,0,h,wallm[mt],.05))
        vs=[(-w/2,-d/2,h),(w/2,-d/2,h),(w/2,d/2,h),(-w/2,d/2,h),(-w/2,0,h+rh),(w/2,0,h+rh)]; o.append(mesh('gab',vs,[(0,3,4),(1,5,2),(0,1,2,3)],wallm[mt]))
        e=.7; t=.55
        for s in (-1,1):
            y0=s*(d/2+e); z0=h-rh*e/(d/2)
            f=mesh('rf',[(-w/2-e,y0,z0),(w/2+e,y0,z0),(w/2+e,0,h+rh),(-w/2-e,0,h+rh)],[(0,1,2,3)] if s<0 else [(3,2,1,0)],darkw); solid(f,.22,-1); o.append(f)
            f=mesh('rs',[(-w/2-e,y0,z0+.12),(w/2+e,y0,z0+.12),(w/2+e,0,h+rh+.12),(-w/2-e,0,h+rh+.12)],[(0,1,2,3)] if s<0 else [(3,2,1,0)],roofs); solid(f,t,1); bevel(f,.25,3); shade(f); o.append(f)
        cx=w*.22; o.append(box('ch',cx-.5,cx+.5,.3,1.3,h+rh*.55,h+rh+1.5,stone,.05)); o.append(box('chs',cx-.6,cx+.6,.2,1.4,h+rh+1.5,h+rh+1.85,roofs,.15))
        nwin=3
        for fl in (0,1):
            for q in range(nwin):
                xx=(q-(nwin-1)/2)*w/nwin; zz=.9+2.1*fl; litw=rng.random()<lit
                o.append(box('wi',xx-.48,xx+.48,-d/2-.05,-d/2+.02,zz,zz+1.15,glow.m if litw else darkw,0)); o.append(box('wm',xx-.05,xx+.05,-d/2-.10,-d/2-.04,zz,zz+1.15,wallm[2],0)); o.append(box('wm',xx-.48,xx+.48,-d/2-.10,-d/2-.04,zz+.55,zz+.64,wallm[2],0)); o.append(box('wsn',xx-.6,xx+.6,-d/2-.3,-d/2,zz-.16,zz-.02,roofs,.05))
        g=parent(o,'house'); g.location=(x,y,z); g.rotation_euler=(0,0,rot)
    for i,(x,y,r) in enumerate(houses): house(x,y,r,w=7.5+(i*7%4),mt=i%4,h=4.2+(i%3)*.5)
    x,y=church; z=float(H(np.array(x),np.array(y)))-.3; o=[box('tw',-2.1,2.1,-2.1,2.1,0,15,wallm[2],.05)]
    sp=lathe('spire',[(0,12.5),(.35,11.5),(1.6,4.0),(3.0,0),(0,0)],roofs,4); sp.rotation_euler=(0,0,math.pi/4); sp.location=(0,0,15); shade(sp,False); o.append(sp)
    o.append(box('cw',-.5,.5,-2.2,-2.08,10.6,12.6,glow.m,0)); o.append(box('nv',-3.6,3.6,2,14,0,7,wallm[2],.05)); g=parent(o,'church'); g.location=(x,y,z); g.scale=(1.05,)*3
    # lamps along the road
    for (x,y) in ((-9,205),(4,232),(8,262),(9,300)):
        z=float(H(np.array(x),np.array(y))); box('lp',x-.08,x+.08,y-.08,y+.08,z,z+4,darkw,0); ell_=lathe('lb',[(0,-.35),(.3,-.2),(.35,.1),(0,.4)],glow.m,16,(x,y,z+4.2))
        l=D.lights.new('lampl','POINT'); l.energy=1; l.color=(1,.55,.2); l.shadow_soft_size=.4; q=D.objects.new('lampl',l); link(q); q.location=(x,y-.6,z+4.2)
    return glow
def cam_for(camloc,rect):
    # same direction as the room camera, framed on the window rect plus a margin for parallax
    d=-camloc[1]; c=D.cameras.new('o'); c.sensor_width=36; c.sensor_fit='HORIZONTAL'; o=D.objects.new('o',c); link(o); o.location=(0,0,CAMZ); o.rotation_euler=(math.pi/2,0,0); c.clip_end=9000
    x0,x1,z0,z1=rect; w=x1-x0; c.lens=36*d/w; c.shift_x=((x0+x1)/2-camloc[0])/w; c.shift_y=((z0+z1)/2-camloc[2])/w; return o,(z1-z0)/w
MARG=.05
RECT=(WX0-MARG,WX1+MARG,WZ0-MARG,WZ1+MARG)
if __name__=='__main__':
    import argparse; ap=argparse.ArgumentParser(); ap.add_argument('--w',type=int,default=360); ap.add_argument('--s',type=int,default=32); ap.add_argument('--out',default='/home/user/work/outside'); ap.add_argument('--loc',default='.24,-2.75,.72' if TALL else '-.10,-2.75,.66'); a=ap.parse_args()
    reset(); G=materials(); glow=build(G); loc=tuple(float(q) for q in a.loc.split(',')); co,asp=cam_for(loc,RECT); setup(a.w,int(a.w*asp),a.s,.05)
    s=C.scene; s.cycles.max_bounces=3; wt=s.world.node_tree.nodes['Background']
    sun=D.lights.new('s','SUN'); sun.angle=math.radians(1); so=D.objects.new('s',sun); link(so)
    gl=glow.b.inputs['Emission Strength']; lamps=[o for o in D.objects if o.name.startswith('lampl')]
    P={}
    def go(n):
        t=time.time(); f=f'{a.out}_{n}.exr'; render(f,co); P[n]=read(f); print(n,time.time()-t,P[n][...,:3].mean())
    def lampsw(v):
        gl.default_value=v
        for o in lamps: o.data.energy=v*220; o.hide_render=v==0
    lampsw(0); so.hide_render=True; wt.inputs[1].default_value=1; wt.inputs[0].default_value=(1,1,1,1); go('amb')
    wt.inputs[1].default_value=0; so.hide_render=False; sun.energy=3.14
    so.rotation_euler=Vector((-.62,.50,-.60)).to_track_quat('-Z','Y').to_euler(); go('moon')
    so.rotation_euler=Vector((.42,.88,-.20)).to_track_quat('-Z','Y').to_euler(); go('sun')
    so.hide_render=True; lampsw(1.0); go('glow')
    np.savez(a.out+'.npz',**P)
    al=P['amb'][...,3:4]; h=al.shape[0]; yy=np.linspace(1,0,h)[:,None,None]
    nsky=np.array([.010,.018,.050])*(1-yy)*1.6+np.array([.004,.009,.030])*yy
    night=(P['amb'][...,:3]*np.array([.018,.034,.085])+P['moon'][...,:3]*np.array([.05,.075,.13])*1.0+P['glow'][...,:3]*1.6)*1+(1-al)*nsky*1.4
    msky=np.array([1.5,.62,.34])*np.exp(-(yy-.5)*5).clip(0,1.2)+np.array([.32,.42,.70])*yy**.6*.9
    morn=P['amb'][...,:3]*np.array([.30,.33,.50])+P['sun'][...,:3]*np.array([1.5,.72,.42])*1.1+(1-al)*msky
    grade.show(night*2,'/home/user/work/out_night.png'); grade.show(morn*.8,'/home/user/work/out_morn.png')
