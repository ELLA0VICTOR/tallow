import sys; sys.path.insert(0,'/home/user/work/scene')
from lib import *
from objects import ell
def cat(G,N=70000,seed=1):
    rng=np.random.default_rng(seed); parts=[]
    E=[((-.030,.012,.050),(.092,.070,.056)),((-.072,.006,.047),(.058,.066,.050)),((.030,.014,.046),(.062,.060,.048)),((-.02,.02,.075),(.06,.045,.034)),
       ((.072,-.034,.044),(.038,.034,.0325)),((.080,-.062,.0345),(.0165,.013,.0115)),((.060,-.054,.034),(.020,.017,.018)),((.098,-.050,.034),(.016,.017,.017)),((.050,-.010,.040),(.040,.036,.036)),
       ((.066,-.072,.010),(.030,.013,.010)),((-.085,-.030,.022),(.034,.034,.022))]
    for c,r in E: parts.append(ell('p',c,r,None,32,20))
    # tail round the front
    t=np.linspace(0,1,26); P=[(-.118+.0*u+.146*u-.02*math.sin(u*3.1),-.020-.066*math.sin(min(1,u*1.35)*math.pi*.5)+.004*u,.021-.005*u) for u in t]
    for i,p in enumerate(P): parts.append(ell('t',p,(.0185-.004*(i/25),)*3,None,20,14))
    # ears
    for (x,y,z,a) in ((.051,-.040,.076,.30),(.094,-.040,.073,-.32)):
        n=14; vs=[];fs=[]; H=.040; 
        for i in range(n+1):
            u=i/n; w=.0185*(1-u)**.75
            for k in range(12):
                q=2*math.pi*k/12; X=w*math.cos(q); Y=w*.42*math.sin(q)+.004*u; Z=H*u; vs.append((x+X*math.cos(a)+Z*math.sin(-a)*.55,y+Y,z-.008+Z*math.cos(a)))
        for i in range(n):
            for k in range(12): fs.append((i*12+k,i*12+(k+1)%12,(i+1)*12+(k+1)%12,(i+1)*12+k))
        parts.append(mesh('ear',vs,fs))
    for o in parts: o.select_set(True)
    C.view_layer.objects.active=parts[0]; bpy.ops.object.join(); b=C.view_layer.objects.active; b.name='catbody'
    m=b.modifiers.new('r','REMESH'); m.mode='VOXEL'; m.voxel_size=.0026
    m=b.modifiers.new('sm','SMOOTH'); m.factor=.5; m.iterations=7
    dg=C.evaluated_depsgraph_get(); ev=b.evaluated_get(dg); me=D.meshes.new_from_object(ev); D.objects.remove(b)
    skin=plain('catskin',(.30,.13,.05),rough=.9); me.materials.clear(); me.materials.append(skin); body=D.objects.new('catb',me); link(body); shade(body)
    me.calc_loop_triangles(); V=np.empty(len(me.vertices)*3,'f4'); me.vertices.foreach_get('co',V); V=V.reshape(-1,3); T=np.empty(len(me.loop_triangles)*3,'i4'); me.loop_triangles.foreach_get('vertices',T); T=T.reshape(-1,3)
    NN=np.empty(len(me.vertices)*3,'f4'); me.vertices.foreach_get('normal',NN); NN=NN.reshape(-1,3)
    A,B,Cc=V[T[:,0]],V[T[:,1]],V[T[:,2]]; ar=np.linalg.norm(np.cross(B-A,Cc-A),axis=1); idx=rng.choice(len(T),N,p=ar/ar.sum()); u,v=rng.random(N),rng.random(N); f=u+v>1; u[f],v[f]=1-u[f],1-v[f]; w=1-u-v
    p=A[idx]*w[:,None]+B[idx]*u[:,None]+Cc[idx]*v[:,None]; n=NN[T[idx,0]]*w[:,None]+NN[T[idx,1]]*u[:,None]+NN[T[idx,2]]*v[:,None]; n/=np.linalg.norm(n,axis=1)[:,None]+1e-9
    head=np.exp(-((p-np.array([.072,-.036,.040]))**2).sum(1)/.0016); face=np.clip(head*1.3,0,1); mz=np.exp(-((p-np.array([.080,-.072,.030]))**2).sum(1)/.00022)
    tail=(p[:,1]<-.055)&(p[:,0]<.05)
    # flow: away from the nose on the head, along the back on the body, along the tail
    nose=np.array([.0805,-.066,.040]); away=p-nose; away/=np.linalg.norm(away,axis=1)[:,None]+1e-9
    back=np.tile(np.array([-.9,-.1,-.35]),(N,1)); back[:,2]-=np.clip(.05-p[:,2],0,1)*6; back[:,1]+=np.sign(n[:,1])*0
    fl=back*(1-face[:,None])+away*face[:,None]*1.2; fl[tail]=np.array([.95,-.05,.05])
    fl-=n*(fl*n).sum(1)[:,None]; fl/=np.linalg.norm(fl,axis=1)[:,None]+1e-9
    ear=(p[:,2]>.080)&(p[:,0]>.03)&(p[:,1]<-.012)
    L=(.0135*(1-.72*face)+rng.normal(0,.0014,N)*(1-.7*face)); L=L*(1-.45*np.clip(mz*1.2,0,1)); L[ear]=.0032; L=np.clip(L,.0025,.02); L[tail]*=1.15
    cl=rng.normal(0,.22,(N,3)); d0=n*(.62-.30*face[:,None])+fl*.85+cl*(.45-.25*face[:,None]); d0/=np.linalg.norm(d0,axis=1)[:,None]
    pts=np.empty((N,5,3),'f4'); pts[:,0]=p-n*.0008; d=d0.copy()
    for k in range(1,5): pts[:,k]=pts[:,k-1]+d*(L/4)[:,None]; d=d*.86+fl*.20+np.array([0,0,-.05]); d/=np.linalg.norm(d,axis=1)[:,None]
    # ginger tabby
    s=np.sin(p[:,0]*150+6*np.sin(p[:,2]*28)+3*np.sin(p[:,1]*40)); s=np.where(tail,np.sin(p[:,0]*190),s); s=np.where(face>.5,np.sin(p[:,0]*230+1.0)*(p[:,2]>.047),s)
    st=1/(1+np.exp(-(s-.25)*5)); col=np.array([.66,.30,.095])[None]*(1-st[:,None])+np.array([.34,.105,.022])[None]*st[:,None]
    cream=np.clip(mz*1.25+((p[:,0]>.045)&(p[:,2]<.024))*np.clip((.026-p[:,2])/.012,0,1),0,1); col=col*(1-cream[:,None])+np.array([.80,.66,.48])*cream[:,None]
    tip=tail&(p[:,0]>.004); col[tip]=(.30,.09,.02); col[ear&(n[:,1]<-.3)]=(.55,.27,.17); col*=rng.normal(1,.12,N).clip(.7,1.35)[:,None]
    hc=D.hair_curves.new('fur'); hc.add_curves([5]*N); hc.attributes['position'].data.foreach_set('vector',pts.reshape(-1))
    ra=hc.attributes.new('radius','FLOAT','POINT') if 'radius' not in hc.attributes else hc.attributes['radius']; ra.data.foreach_set('value',np.tile(np.array([1,.95,.8,.5,.12],'f4')*.00034,N))
    ca=hc.attributes.new('col','FLOAT_COLOR','CURVE'); ca.data.foreach_set('color',np.concatenate([col,np.ones((N,1))],1).astype('f4').reshape(-1))
    m=M('fur'); at=m.new('Attribute'); at.attribute_name='col'; m.set(Base_Color=at.outputs['Color'],Roughness=.55,Sheen_Weight=.3); hc.materials.append(m.m)
    h=D.objects.new('fur',hc); link(h); o=[body,h]
    # closed eyes, nose, whiskers
    dk=plain('cateye',(.05,.016,.008),rough=.6,bstr=0); nm=plain('catnose',(.42,.13,.10),rough=.45,bstr=0)
    for s_,cx in ((-1,.0640),(1,.0965)):
        o.append(tube('eye',[(cx+dx,-.0745+.010*abs(dx)/.0085*(1 if s_*dx>0 else .1)-.0012,.0478-.0042*(1-(dx/.0085)**2)-s_*dx*.06) for dx in np.linspace(-.0085,.0085,9)],.00115,dk,radii=[.5,.9,1,1.1,1.1,1.1,1,.9,.5]))
    o.append(ell('nose',(.0805,-.0790,.0385),(.0040,.0026,.0026),nm,24,16,lambda p,q:q*np.array([1+.35*p[2],1,1]))); o.append(tube('mouth',[(.0745,-.0775,.0305),(.0775,-.0795,.0292),(.0805,-.0800,.0345),(.0835,-.0795,.0292),(.0865,-.0775,.0305)],.0006,dk))
    wh=plain('whisk',(.85,.80,.74),rough=.4,bstr=0)
    for s_ in (-1,1):
        for k in range(4): o.append(tube('wh',[(.0805+s_*.008,-.0755,.0335-.0012*k),(.0805+s_*.026,-.082,.037-.0045*k),(.0805+s_*.046,-.080,.034-.008*k)],.00028,wh,radii=[1,.8,.3]))
    return parent(o,'cat')
if __name__=='__main__':
    from room import *; import grade,time; from objects import *
    strip_tex(); reset(); G=materials(); omats(G); setup(760,420,48,.05)
    box('fl',-1,1,-.5,.3,-.05,0,G['paint'],0)
    c_=cat(G); c_.location=(-.12,0,0)
    f=film(G); f.location=(f.location[0]+.10,f.location[1]-.02,0); f=watch(G); f.location=(f.location[0]+.225,f.location[1]-.02,f.location[2]); 
    l=D.lights.new('c','POINT'); l.energy=3; l.shadow_soft_size=.012; o=D.objects.new('c',l); link(o); o.location=(.30,-.42,.26)
    l=D.lights.new('f','AREA'); l.size=1.5; l.energy=1.6; f=D.objects.new('f',l); link(f); f.location=(-.6,-1.2,.9); f.rotation_euler=Vector((.6,1.2,-.85)).to_track_quat('-Z','Y').to_euler()
    c=D.cameras.new('c'); co=D.objects.new('c',c); link(co); co.location=(0.02,-2.0,.40); co.rotation_euler=(math.radians(80.5),0,0); c.lens=36*2.0/.60
    t=time.time(); render('/home/user/work/cat.exr',co); a=read('/home/user/work/cat.exr'); grade.show(a*np.array([1,.72,.45,1])*2.4,'/home/user/work/cat.png'); print('t',time.time()-t)
