import sys; sys.path.insert(0,'/home/user/work/scene')
from lib import *
import bmesh
TX='/home/user/work/scene/tx/'
def omats(G):
    if 'shell' in G: return G
    G['shell']=(lambda m:(lambda v:(m.set(Base_Color=m.ramp(m.noise(v,14,5,.6),[(.3,(.02,.10,.055)),(.7,(.06,.24,.12))]),Roughness=.22,Coat_Weight=.7,Coat_Roughness=.12,Metallic=.25,Normal=m.bump(m.noise(v,60,3,.5),.25,.0008)),m.m)[1])(m.coord(rnd=True)))(M('shell'))
    G['bugdark']=plain('bugdark',(.03,.024,.02),rough=.32,vary=.1)
    G['thread']=plain('thread',(.62,.035,.03),rough=.75,bumps=500,bstr=.6,bdist=.0006)
    G['twine']=plain('twine',(.42,.28,.14),rough=.9,bumps=420,bstr=.8,bdist=.0008)
    G['env']=plain('env',(.70,.60,.42),rough=.85,vary=.08,bumps=160,bstr=.3,bdist=.0005)
    G['env2']=plain('env2',(.62,.52,.35),rough=.85,vary=.08,bumps=160,bstr=.3,bdist=.0005)
    G['seal']=plain('seal',(.42,.018,.014),rough=.24,vary=.12,bumps=40,bstr=.3,bdist=.001,Coat_Weight=.4,Subsurface_Weight=.15,Subsurface_Radius=(.01,.002,.002))
    G['dial']=plain('dial',(.80,.77,.68),rough=.3,vary=.03,Coat_Weight=.6,Coat_Roughness=.05)
    G['steel']=plain('steel',(.42,.41,.40),rough=.34,metal=1,vary=.15)
    G['filmd']=plain('filmd',(.055,.026,.012),rough=.18,vary=.15,Coat_Weight=.3)
    G['strip']=(lambda m:(lambda im,uv:(setattr(im,'image',D.images.load(TX+'strip.png')),m.link(uv.outputs['UV'],im.inputs['Vector']),m.set(Base_Color=im.outputs[0],Roughness=.2,Alpha=im.outputs[1],Coat_Weight=.3,Transmission_Weight=0.0,Emission_Strength=0.0),m.m)[-1])(m.new('TexImage'),m.new('TexCoord')))(M('strip'))
    G['char']=plain('char',(.018,.016,.015),rough=.8,bumps=120,bstr=1.0,bdist=.002)
    G['mask']=plain('mask',(.78,.75,.68),rough=.6)
    G['tag']=plain('tag',(.66,.55,.36),rough=.85)
    return G
def strip_tex():
    from PIL import Image, ImageDraw
    import os
    W,H=1600,180; im=Image.new('RGBA',(W,H),(46,20,9,255)); d=ImageDraw.Draw(im); r=random.Random(3)
    for i in range(16):
        x=i*100; d.rectangle((x+6,34,x+94,146),fill=(214,132,58,255))
        b=70+r.randint(-14,14)
        d.ellipse((x+36,b-12,x+64,b+18),fill=(120,58,22,255)); d.ellipse((x+22,b+22,x+78,b+110),fill=(120,58,22,255)); d.rectangle((x+6,146,x+94,180),fill=(46,20,9,255))
    for i in range(64):
        x=i*25+7; d.rounded_rectangle((x,8,x+12,24),3,fill=(0,0,0,0)); d.rounded_rectangle((x,156,x+12,172),3,fill=(0,0,0,0))
    im.save(TX+'strip.png')
def reel(G):
    o=[]; R=.056
    def flange(z):
        bm=bmesh.new(); n=96; t=.0014
        # disc with 5 round windows via curve fill
        cu=D.curves.new('fl','CURVE'); cu.dimensions='2D'; cu.fill_mode='BOTH'; cu.extrude=t/2; cu.bevel_depth=.0004; cu.resolution_u=3
        def circ(cx,cy,r,k=40):
            sp=cu.splines.new('POLY'); sp.points.add(k-1); sp.use_cyclic_u=True
            for i in range(k): a=2*math.pi*i/k; sp.points[i].co=(cx+r*math.cos(a),cy+r*math.sin(a),0,1)
        circ(0,0,R,80); circ(0,0,.0045,20)
        for q in range(5): a=q*2*math.pi/5+.3; circ(.032*math.cos(a),.032*math.sin(a),.0125)
        ob=D.objects.new('fl',cu); link(ob); ob.location=(0,0,z); cu.materials.append(G['steel']); return ob
    o+= [flange(-.0085),flange(.0085)]
    o.append(lathe('wound',[(0,-.0075),(.047,-.0075),(.0474,0),(.047,.0075),(0,.0075)],G['filmd'],96))
    o.append(lathe('hub',[(.0045,-.0098),(.012,-.0098),(.0125,-.009),(.0125,.009),(.012,.0098),(.0045,.0098)],G['steel'],48))
    e=parent(o,'reel'); return e
def film(G):
    r=reel(G); r.rotation_euler=(math.radians(76),0,math.radians(-14)); r.location=(-.012,.018,.0575)
    # film that leaves the reel, twists and stands on its edge along the floor
    K=[(.036,.020,.074,0),(.0375,.019,.056,0),(.0385,.016,.036,.15),(.041,.010,.019,.6),(.047,-.002,.0105,1),(.056,-.017,.0100,1),(.055,-.032,.0100,1),(.040,-.040,.0100,1),(.022,-.036,.0100,1),(.006,-.030,.0100,1),(-.012,-.032,.0100,1),(-.030,-.040,.0100,1),(-.046,-.040,.0100,1),(-.054,-.030,.0100,1),(-.048,-.020,.0100,1),(-.038,-.021,.0100,1),(-.036,-.029,.0100,1),(-.042,-.032,.0100,1)]
    K=np.array(K); tt=np.arange(len(K)); T=np.linspace(0,len(K)-1,220)
    def cr(col):
        P=np.concatenate([[2*K[0,col]-K[1,col]],K[:,col],[2*K[-1,col]-K[-2,col]]]); i=np.minimum(T.astype(int),len(K)-2); u=T-i; p0,p1,p2,p3=P[i],P[i+1],P[i+2],P[i+3]
        return .5*((2*p1)+(-p0+p2)*u+(2*p0-5*p1+4*p2-p3)*u*u+(-p0+3*p1-3*p2+p3)*u**3)
    sm=np.stack([cr(0),cr(1),cr(2)],1); tw=np.clip(cr(3),0,1)
    ax=np.array([math.sin(math.radians(-14))*-1*0+.24,.94,.24]); ax/=np.linalg.norm(ax); up=np.array([0,0,1.])
    d=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(sm,axis=0),axis=1))]); w=.0092; vs=[];fs=[];uv=[]
    for i,p in enumerate(sm):
        q=ax*(1-tw[i])+up*tw[i]; q/=np.linalg.norm(q)
        for s in (-1,1): vs.append(tuple(p+q*w*s)); uv.append((d[i]/(2*w)*180/1600,(s+1)/2))
    for i in range(len(sm)-1): fs.append((i*2,i*2+1,i*2+3,i*2+2))
    rb=mesh('ribbon',vs,fs,G['strip'],True); ul=rb.data.uv_layers.new(name='UVMap')
    for lp in rb.data.loops: ul.data[lp.index].uv=uv[lp.vertex_index]
    return parent([r,rb],'film')
def ell(name,c,r,mat,seg=48,rings=32,f=None):
    vs=[];fs=[]
    for i in range(rings+1):
        th=math.pi*i/rings
        for k in range(seg):
            a=2*math.pi*k/seg; p=np.array([math.sin(th)*math.cos(a),math.sin(th)*math.sin(a),math.cos(th)])
            q=p*np.array(r)
            if f: q=f(p,q)
            vs.append(tuple(q+np.array(c)))
    for i in range(rings):
        for k in range(seg): k2=(k+1)%seg; fs.append((i*seg+k,(i+1)*seg+k,(i+1)*seg+k2,i*seg+k2))
    return mesh(name,vs,fs,mat,True)
def bug(G):
    o=[]; 
    # body along x, head at -x. dome shell with a split
    L,W,H=.052,.040,.034; zc=.017
    def dome(p,q):
        q=q.copy(); q[2]=q[2] if p[2]>0 else q[2]*.25
        g=abs(p[1]); 
        if p[2]>0: q[2]-=.0035*math.exp(-(p[1]/.045)**2)*(1 if p[0]>-.75 else 0)
        return q
    o.append(ell('shell',(.006,0,zc),(L,W,H),G['shell'],160,80,dome))
    o.append(ell('thorax',(-.044,0,zc+.001),(.020,.027,.019),G['bugdark'],64,40)); o.append(ell('headb',(-.062,0,zc-.001),(.012,.015,.012),G['bugdark']))
    for s in (-1,1):
        o.append(ell('eye',(-.066,s*.0115,zc+.004),(.0042,.0042,.0042),G['brass'],24,16))
        o.append(tube('ant',[(-.070,s*.005,zc+.004),(-.083,s*.012,zc+.018),(-.096,s*.022,zc+.026),(-.104,s*.030,zc+.022)],.0012,G['bugdark'],radii=[1.1,1,.9,1.6]))
        for j,(x,dx) in enumerate(((-.036,-.018),(-.006,.0),(.028,.018))):
            o.append(tube('leg',[(x,s*.024,zc-.003),(x+dx*.5,s*.046,zc+.013),(x+dx,s*.058,zc-.004),(x+dx*1.35,s*.066,.0015),(x+dx*1.7,s*.074,.0012)],.0021,G['bugdark'],radii=[1.3,1.1,1,.75,.6]))
    # stitches over the split, on the surface
    def top(x,y):
        u=(x-.006)/L; v=y/W; r=1-u*u-v*v; return zc+H*math.sqrt(max(r,.0))
    xs=np.linspace(-.026,.040,7)
    for i,x in enumerate(xs):
        s=.0115+.0012*math.sin(i*2.1); a=(x-.0025,-s); b=(x+.0025,s); pts=[(a[0],a[1],top(*a)-.0015)]
        for t in np.linspace(.08,.92,7): px=a[0]+(b[0]-a[0])*t; py=a[1]+(b[1]-a[1])*t; pts.append((px,py,top(px,py)+.0016))
        pts.append((b[0],b[1],top(*b)-.0015)); o.append(tube('st',pts,.0016,G['thread']))
        if i<len(xs)-1:
            c=(xs[i+1]-.0025,-s); pts=[(b[0],b[1],top(*b)-.0008)]; 
            for t in (.3,.5,.7): px=b[0]+(c[0]-b[0])*t; py=b[1]+(c[1]-b[1])*t; pts.append((px,py,top(px,py)+.0004))
            pts.append((c[0],c[1],top(*c)-.0008)); o.append(tube('st2',pts,.0009,G['thread']))
    x=xs[-1]; y=.0115; z=top(x,y); o.append(tube('tail',[(x,y,z),(x+.012,y+.006,z+.002),(x+.022,y+.014,z-.012),(x+.030,y+.014,.004),(x+.040,y+.006,.0016),(x+.047,y+.016,.0014)],.0010,G['thread']))
    e=parent(o,'bug'); e.rotation_euler=(math.radians(16),0,math.radians(38)); e.location=(.006,-.002,.008); g=parent([e],'bugg'); return g
def papers(G):
    o=[]; r=random.Random(7); w,h=.076,.112
    for i in range(16):
        n=6; vs=[];fs=[];uv=[]; dx,dz=r.uniform(-.0035,.0035),r.uniform(-.004,.004); rot=r.uniform(-.035,.035); y=.0011*i; hh=h*(1+r.uniform(-.06,.05)) if i else h
        for j in range(n+1):
            for k in range(2):
                u,v=k,j/n; X=(u-.5)*w; Z=v*hh; vs.append((X*math.cos(rot)-Z*math.sin(rot)*.3+dx,y+.0012*math.sin(v*3+i)+(.006*(v-.6)**2*2 if i==0 and v>.6 else 0)*-1,Z+dz*0)); uv.append((u,v))
        for j in range(n): fs.append((j*2,j*2+1,j*2+3,j*2+2))
        p=mesh('pp',vs,fs,G['rcpt'] if i==0 else G['pages'],True); ul=p.data.uv_layers.new(name='UVMap')
        for lp in p.data.loops: ul.data[lp.index].uv=uv[lp.vertex_index]
        solid(p,.0005,0); o.append(p)
    d=.0011*16
    for off in (0,.0024):
        o.append(tube('tw',[(-w/2-.002,-.0022,.055+off),(0,-.0032,.0545+off),(w/2+.002,-.0022,.056+off),(w/2+.003,d/2,.056+off),(w/2+.001,d+.002,.056+off),(-w/2-.001,d+.002,.055+off),(-w/2-.003,d/2,.055+off)],.0011,G['twine'],True))
    o.append(tube('tv',[(.004,-.0030,.001),(.004,-.0036,.055),(.003,-.0026,h+.002),(.003,d/2,h+.004),(.003,d+.002,h),(.003,d+.002,.0)],.0011,G['twine']))
    k=(.004,-.0055,.056)
    for s in (-1,1):
        o.append(tube('bow',[k,(k[0]+s*.010,k[1]-.004,k[2]+.012),(k[0]+s*.026,k[1]-.005,k[2]+.011),(k[0]+s*.028,k[1]-.004,k[2]+.001),(k[0]+s*.014,k[1]-.004,k[2]-.002),k],.0012,G['twine']))
        o.append(tube('bt',[k,(k[0]+s*.007,k[1]-.004,k[2]-.012),(k[0]+s*.013,k[1]-.003,k[2]-.028),(k[0]+s*.017,k[1]-.006,k[2]-.036)],.0011,G['twine']))
    o.append(ell('kn',k,(.0036,.003,.0036),G['twine'],16,12))
    e=parent(o,'pap'); e.rotation_euler=(math.radians(-13),0,math.radians(7)); e.location=(0,.004,.0015); return parent([e],'papers')
def letter(G):
    o=[]; w,h=.122,.084; t=.0045
    o.append(box('eb',-w/2,w/2,-t/2,t/2,0,h,G['env'],.0018))
    y=-t/2-.0006
    def flap(pts,m,yy,th=.0009): 
        f=mesh('fl',[(p[0],yy,p[1]) for p in pts],[tuple(range(len(pts)))],m); solid(f,th,0); bevel(f,.0004,2); o.append(f)
    flap([(-w/2+.001,.001),(w/2-.001,.001),(.004,h*.50),(-.004,h*.50)],G['env2'],y)
    flap([(-w/2+.001,.002),(-.004,h*.47),(-w/2+.001,h-.002)],G['env2'],y-.0004); flap([(w/2-.001,.002),(.004,h*.47),(w/2-.001,h-.002)],G['env2'],y-.0004)
    flap([(-w/2+.001,h-.001),(-.006,h*.40),(0,h*.375),(.006,h*.40),(w/2-.001,h-.001)],G['env'],y-.0018)
    # wax seal with a small flame pressed in
    n=72; rnd=random.Random(2); ph=[rnd.uniform(0,6) for _ in range(3)]; vs=[(0,-.0052,0)];fs=[]
    prof=[(.35,-.0052),(.62,-.0050),(.70,-.0066),(.84,-.0070),(.95,-.0050),(1.0,-.0018),(1.0,0)]
    for (q,yy) in prof:
        for k in range(n):
            a=2*math.pi*k/n; r=.0155*(1+(.07*math.sin(3*a+ph[0])+.05*math.sin(5*a+ph[1])+.03*math.sin(8*a+ph[2]))*max(0,(q-.6)/.4)); vs.append((q*r*math.cos(a),yy,q*r*math.sin(a)))
    for k in range(n): fs.append((0,1+k,1+(k+1)%n))
    for j in range(len(prof)-1):
        for k in range(n): a=1+j*n+k; b=1+j*n+(k+1)%n; fs.append((a,a+n,b+n,b))
    s=mesh('seal',vs,fs,G['seal'],True); s.location=(0,y-.002,h*.41); o.append(s)
    fl=ell('emb',(0,y-.0072,h*.41-.0012),(.0036,.0010,.0052),G['seal'],24,16,lambda p,q:q*np.array([1-.55*max(0,p[2]),1,1.25 if p[2]>0 else 1])); o.append(fl)
    e=parent(o,'env'); e.rotation_euler=(math.radians(-15),math.radians(-2.5),math.radians(-9)); e.location=(0,.008,.003); return parent([e],'letter')
def watch(G):
    o=[]; R=.040
    o.append(lathe('case',[(0,.010),(R*.6,.0095),(R*.93,.006),(R*1.02,0),(R*1.0,-.004),(R*.95,-.0072),(R*.90,-.0080),(R*.86,-.0066),(R*.86,-.004)],G['brass'],128))
    o.append(lathe('dial',[(0,-.0042),(R*.87,-.0042)],G['dial'],96))
    for i in range(12):
        a=i*math.pi/6; l=.0062 if i%3==0 else .0040; b=box('tk',-.0008 if i%3==0 else -.00045,.0008 if i%3==0 else .00045,R*.80-l,R*.80,-.0049,-.0043,G['graph'],0); b.rotation_euler=(0,0,a); b.data.transform(Matrix.Translation(b.location)); b.location=(0,0,0); o.append(b)
    for a,l,w in ((math.radians(-52),.018,.0013),(math.radians(62),.028,.0009)):
        b=box('hd',-w,w,-.004,l,-.0056,-.0050,G['graph'],0); b.data.transform(Matrix.Translation(b.location)); b.location=(0,0,0); b.rotation_euler=(0,0,a); o.append(b)
    o.append(lathe('pin',[(0,-.0064),(.0020,-.0062),(.0022,-.005)],G['brass'],24))
    st=lathe('stem',[(0,0),(.0042,0),(.0042,.006),(.0066,.0065),(.0068,.0125),(.006,.0135),(0,.0138)],G['brass'],32); st.rotation_euler=(-math.pi/2,0,0); st.location=(0,R*1.0,0); o.append(st)
    o.append(tube('bow',[(.0125*math.cos(a),R+.020+.0125*math.sin(a),0) for a in np.linspace(0,2*math.pi,17)[:-1]],.0016,G['brass'],True))
    e=parent(o,'w'); e.scale=(1,1,-1); e.rotation_euler=(math.radians(90-13),0,math.radians(8)); e.location=(-.006,.022,.0415)
    ch=[]
    p=[]
    for t in np.linspace(0,1,34):
        if t<.3: u=t/.3; p.append((.0+.036*u,.012+.004*u,.100-.094*u**1.2))
        else: u=(t-.3)/.7; p.append((.036-.075*u+.010*math.sin(u*7),-.004-.034*math.sin(u*2.6),.0024))
    P=np.array(p)
    for i in range(len(P)-1):
        a,b=P[i],P[i+1]; mid=(a+b)/2; d=Vector(b-a); L=d.length*.72
        lk=tube('lk',[(L*math.cos(q),.0022*math.sin(q),0) for q in np.linspace(0,2*math.pi,11)[:-1]],.0007,G['brass'],True); lk.rotation_euler=(d.to_track_quat('X','Z')@Euler((math.pi/2*(i%2),0,0)).to_quaternion()).to_euler(); lk.location=mid; ch.append(lk)
    return parent([e]+ch,'watch')
def robber(G):
    o=[]
    # burnt match with a mask, stuck in a drop of wax
    o.append(ell('blob',(-.014,0,.002),(.026,.020,.0085),G['cream'],64,32,lambda p,q:q*np.array([1+.1*math.sin(3*math.atan2(p[1],p[0])),1,1])))
    o.append(tube('stick',[(-.014,0,.004),(-.0145,0,.030),(-.0145,0,.052)],.0046,G['pine'],nurbs=False))
    o.append(tube('burn',[(-.0145,0,.050),(-.0142,-.0004,.062),(-.012,-.0008,.076),(-.0085,-.0012,.088),(-.005,-.0014,.096)],.0044,G['char'],radii=[1.08,1,.86,.9,1.0]))
    hx,hz=-.0035,.100; o.append(ell('mh',(hx,-.0014,hz),(.0108,.0104,.0128),G['char'],48,32))
    # mask band
    n=60; vs=[];fs=[]
    for i in range(n):
        a=2*math.pi*i/n; hgt=.0040*(1.15 if math.sin(a)<0 else .55)
        for z in (-hgt,hgt):
            k=math.sqrt(max(0,1-((z)/.0128)**2)); vs.append((hx+(.0113*k)*math.cos(a),-.0014+(.0109*k)*math.sin(a),hz+.0008+z))
    for i in range(n): a=i*2; b=((i+1)%n)*2; fs.append((a,b,b+1,a+1))
    mk=mesh('mk',vs,fs,G['mask'],True); solid(mk,.0007,1); o.append(mk)
    for s in (-1,1): o.append(ell('ey',(hx+s*.0044,-.0014-.0104,hz+.0010),(.0021,.0016,.0023),G['char'],20,14))
    for s,dz in ((1,.004),(1,-.004)): o.append(tube('kt',[(hx+.0105,.001,hz+.001),(hx+.017,.003,hz+.002+dz*.5),(hx+.023,.004,hz-.001+dz*1.6)],.0013,G['mask'],radii=[.8,1.3,.8]))
    # snuffer lying beside it
    sn=lathe('sn',[(.0165,0),(.0172,.0008),(.0168,.002),(.0135,.012),(.0085,.021),(.003,.0255),(0,.0262)],G['brass'],64); solid(sn,.0008,1)
    h=tube('snh',[(0,0,.0255),(.003,0,.033),(.016,0,.040),(.040,0,.042),(.064,0,.043)],.0016,G['brass'],radii=[1,1,1,1,1.5])
    s=parent([sn,h],'snf'); s.rotation_euler=(math.radians(90),math.radians(8),math.radians(25)); s.location=(.030,-.022,.0168); o.append(s)
    return parent(o,'robber')
KINDS=dict(film=film,bugfix=bug,papers=papers,letter=letter,watch=watch,robbery=robber)
if __name__=='__main__':
    strip_tex()
    from room import *; import grade,time
    reset(); G=materials(); omats(G); setup(1080,380,40,.05)
    box('fl',-1,1,-.5,.3,-.05,0,G['cabx'],0); box('bk',-1,1,.055,.07,0,.6,G['back'],0)
    for i,(k,f) in enumerate(KINDS.items()): e=f(G); e.location=(e.location[0]-.40+.16*i,e.location[1],e.location[2])
    l=D.lights.new('c','POINT'); l.energy=3; l.shadow_soft_size=.012; o=D.objects.new('c',l); link(o); o.location=(-.35,-.42,.30)
    l=D.lights.new('f','AREA'); l.size=1.5; l.energy=1.2; f=D.objects.new('f',l); link(f); f.location=(.6,-1.2,.9); f.rotation_euler=Vector((-.6,1.2,-.85)).to_track_quat('-Z','Y').to_euler()
    c=D.cameras.new('c'); co=D.objects.new('c',c); link(co); co.location=(0,-2.0,.17); co.rotation_euler=(math.radians(87),0,0); c.lens=36*2.0/1.0; 
    t=time.time(); render('/home/user/work/obj.exr',co); a=read('/home/user/work/obj.exr'); grade.show(a*np.array([1,.72,.45,1])*2.2,'/home/user/work/obj.png'); print('t',time.time()-t)
