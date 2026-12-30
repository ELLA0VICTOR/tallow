import sys,os; sys.path.insert(0,'/home/user/work/scene')
from lib import *
TX='/home/user/work/scene/tx/'
LAY=os.environ.get('LAY','wide'); TALL=LAY=='tall'
WX0,WX1,WZ0,WZ1=(-0.37 if TALL else -0.50),0.12,0.21,1.09      # window opening
CX0,CX1,CZ0,CZ1=0.36,1.00,0.25,1.09       # cabinet outer
COLS,ROWS=3,4; CD=0.125; TH=0.013
CANX,CANY=0.235,-0.47; CUP=0.056; CH=0.48; CR=0.0372; KH=1.2
SPOT=(-0.045,-0.46)
def candle_top(life): return CUP-0.006+0.012+CH*life
def img_mat(name,path,rough=.75,trans=0.0):
    m=M(name); im=m.new('TexImage'); im.image=D.images.load(path); uv=m.new('TexCoord'); m.link(uv.outputs['UV'],im.inputs['Vector'])
    v=m.coord(); m.set(Base_Color=im.outputs[0],Roughness=rough,Normal=m.bump(m.noise(v,70,5,.6),.25,.0006))
    return m.m
def materials():
    G={}
    G['plaster']=(lambda m:(lambda v:(m.set(Base_Color=m.mix(1,(0.105,0.195,0.205),m.ramp(m.noise(v,2.1,6,.62),[(.28,(.72,.74,.76)),(.72,(1.2,1.18,1.14))]),'MULTIPLY'),Roughness=.86,
        Normal=m.bump(m.noise(v,34,6,.6),.35,.0012,m.bump(m.noise(v,3.2,4,.55),.6,.010))),m.m)[1])(m.coord()))(M('plaster'))
    G['desk']=wood('desk',(.045,.018,.008),(.13,.055,.022),(.25,.12,.052),scale=1.0,rough=.36,axis='x',coat=.25,bumpd=.0008)
    G['cab']=wood('cab',(.10,.046,.018),(.24,.12,.05),(.36,.20,.09),scale=1.5,rough=.5,axis='z')
    G['cabx']=wood('cabx',(.10,.046,.018),(.24,.12,.05),(.36,.20,.09),scale=1.5,rough=.5,axis='x')
    G['back']=wood('cabback',(.06,.032,.016),(.14,.075,.036),(.20,.11,.055),scale=1.2,rough=.7,axis='z')
    G['paint']=plain('paint',(.62,.60,.55),rough=.42,vary=.06,bumps=90,bstr=.22,bdist=.0008)
    G['brass']=plain('brass',(.86,.60,.26),rough=.27,metal=1,vary=.14,bumps=26,bstr=.12,bdist=.0006)
    G['brassd']=plain('brassd',(.55,.37,.17),rough=.4,metal=1,vary=.2,bumps=26,bstr=.15)
    G['iron']=plain('iron',(.05,.05,.055),rough=.5,metal=.6)
    G['snow']=plain('snow',(.86,.89,.94),rough=.7,vary=.04,bumps=80,bstr=.4,bdist=.002,Subsurface_Weight=.4,Subsurface_Radius=(.01,.012,.016))
    G['linen']=(lambda m:(lambda v:(m.set(Base_Color=m.mix(1,(.50,.20,.12),m.ramp(m.noise(v,5,5,.6),[(.3,(.8,.8,.8)),(.7,(1.15,1.15,1.15))]),'MULTIPLY'),Roughness=.9,Sheen_Weight=.35,Sheen_Roughness=.5,Transmission_Weight=0.0,
        Normal=m.bump(m.noise(m.coord((260,260,30)),1,2,.5),.35,.0006)),m.m)[1])(m.coord()))(M('linen'))
    G['wax']=(lambda m:(m.set(Base_Color=(.93,.87,.74),Roughness=.38,Subsurface_Weight=1.0,Subsurface_Radius=(1.0,.55,.28),Subsurface_Scale=.030,Normal=m.bump(m.noise(m.coord(),30,3,.5),.12,.002)),m.m)[1])(M('wax'))
    G['cream']=plain('cream',(.72,.66,.54),rough=.32,vary=.05,bumps=20,bstr=.1,Coat_Weight=.4)
    G['blueen']=plain('blueen',(.03,.07,.16),rough=.25,vary=.1)
    G['tea']=plain('tea',(.10,.028,.006),rough=.05,vary=.05,bstr=0)
    G['pages']=plain('pages',(.70,.62,.47),rough=.85,vary=.12,bumps=200,bstr=.5,bdist=.0006)
    for n,c in dict(bk1=(.23,.035,.03),bk2=(.035,.085,.10),bk3=(.29,.17,.05),bk4=(.08,.10,.045),bk5=(.12,.05,.08)).items():
        G[n]=plain(n,c,rough=.6,vary=.2,bumps=240,bstr=.35,bdist=.0006)
    G['todo']=img_mat('todo',TX+'todo.png'); G['rcpt']=img_mat('rcpt',TX+'rcpt.png')
    G['yellow']=plain('yellow',(.75,.42,.04),rough=.35,vary=.08); G['graph']=plain('graph',(.03,.03,.035),rough=.4)
    G['pinkr']=plain('pinkr',(.60,.22,.18),rough=.7); G['pine']=plain('pine',(.62,.42,.22),rough=.7)
    G['matchred']=plain('matchred',(.35,.03,.02),rough=.6)
    G['room']=plain('room',(.30,.29,.27),rough=.9)
    G['floor']=wood('floor',(.03,.014,.007),(.08,.036,.016),(.14,.07,.032),scale=.6,axis='y')
    return G
def build_window(G):
    y0,y1=0.10,0.135; o=[]
    fr=.032
    o.append(box('wf_l',WX0,WX0+fr,y0-.01,y1+.02,WZ0,WZ1,G['paint'],.004)); o.append(box('wf_r',WX1-fr,WX1,y0-.01,y1+.02,WZ0,WZ1,G['paint'],.004))
    o.append(box('wf_t',WX0+fr-.003,WX1-fr+.003,y0-.0085,y1+.018,WZ1-fr,WZ1+.002,G['paint'],.003)); o.append(box('wf_b',WX0+fr-.003,WX1-fr+.003,y0-.0085,y1+.018,WZ0-.002,WZ0+fr+.012,G['paint'],.003))
    xm=(WX0+WX1)/2; box('mv',xm-.011,xm+.011,y0,y1,WZ0,WZ1,G['paint'],.004)
    zs=[WZ0+(WZ1-WZ0)*k/3 for k in (1,2)]
    for z in zs: box('mh',WX0,WX1,y0+.002,y1,z-.010,z+.010,G['paint'],.004)
    # latch
    box('latch',xm-.006,xm+.006,y0-.014,y0,zs[0]+.05,zs[0]+.12,G['brass'],.002); tube('latchh',[(xm,y0-.012,zs[0]+.085),(xm+.02,y0-.02,zs[0]+.085),(xm+.05,y0-.018,zs[0]+.078)],.0045,G['brass'])
    # reveal + casing
    t=.055
    for a in ((WX0-t,WX0,WZ0-.0,WZ1+t),(WX1,WX1+t,WZ0,WZ1+t)): box('cas',a[0],a[1],-.018,.004,a[2],a[3],G['paint'],.005)
    box('cast',WX0-t,WX1+t,-.020,.004,WZ1,WZ1+t,G['paint'],.005); box('castt',WX0-t-.012,WX1+t+.012,-.03,.004,WZ1+t,WZ1+t+.016,G['paint'],.004)
    for x0,x1 in ((WX0-.004,WX0+.0005),(WX1-.0005,WX1+.004)): box('rev',x0,x1,0,.12,WZ0,WZ1,G['paint'],0)
    box('revt',WX0,WX1,.0005,.12,WZ1-.0005,WZ1+.004,G['paint'],0)
    box('sill',WX0-.075,WX1+.075,-.135,.11,WZ0-.026,WZ0,G['paint'],.008,seg=4); box('sillap',WX0-.05,WX1+.05,-.02,.0,WZ0-.085,WZ0-.026,G['paint'],.005)
    # snow in the pane corners
    rnd=random.Random(4)
    for ci,(xa,xb) in enumerate(((WX0+fr,xm-.011),(xm+.011,WX1-fr))):
        for zi,zb in enumerate((WZ0+fr+.012,zs[0]+.010,zs[1]+.010)):
            n=40; h1=rnd.uniform(.018,.034); h2=rnd.uniform(.010,.022); vs=[];fs=[]
            for i in range(n+1):
                u=i/n; x=xa+(xb-xa)*u; h=.004+h1*math.exp(-u*7)+h2*math.exp(-(1-u)*8)+.0015*math.sin(u*23+zi)
                for q,(yy,zz) in enumerate(((y1-.012,0),(y1-.010,h*.8),(y1+.004,h),(y1+.02,h*.7),(y1+.022,0))): vs.append((x,yy,zb+zz))
            for i in range(n):
                for q in range(4): a=i*5+q; fs.append((a,a+5,a+6,a+1))
            mesh('snowp',vs,fs,G['snow'],True)
def build_curtain(G):
    if TALL: return
    x0,x1=-.86,-.555; n=220; m=60; vs=[];fs=[]
    ztop=WZ1+.10; zbot=-.02
    for j in range(m+1):
        v=j/m; z=ztop+(zbot-ztop)*v
        pinch=1-.10*math.sin(min(1,v*1.0)*math.pi)
        for i in range(n+1):
            u=i/n; x=(x0+(x1-x0)*u); xc=(x0+x1)/2; x=xc+(x-xc)*pinch
            a=u*2*math.pi*6.5
            amp=.020+.012*v
            y=-.055-amp*math.sin(a+.5*math.sin(3*v+u*4))-.008*math.sin(a*2.3+v*5)
            x+=.010*math.cos(a+v*1.5)
            vs.append((x,y,z+.006*math.sin(a)*(v>.98)))
    w=n+1
    for j in range(m):
        for i in range(n): fs.append((j*w+i,j*w+i+1,(j+1)*w+i+1,(j+1)*w+i))
    c=mesh('curtain',vs,fs,G['linen'],True); solid(c,.0025,0)
    zr=ztop+.012
    r=lathe('rod',[(0,0),(.0075,0),(.0075,1.42),(0,1.42)],G['brassd'],24); r.rotation_euler=(0,math.pi/2,0); r.location=(-.93,-.06,zr)
    for x in (-.94,.50):
        k=lathe('fin',[(0,-.016),(.010,-.013),(.016,0),(.010,.013),(0,.016)],G['brassd'],24,(x,-.06,zr))
    for i in range(8):
        a=[(-.84+.037*i,-.06+.0125*math.cos(t),zr+.0125*math.sin(t)) for t in np.linspace(0,2*math.pi,13)[:-1]]
        tube('ring',a,.0018,G['brassd'],True)
def cell(c,r):
    w=(CX1-CX0-TH)/COLS; h=(CZ1-CZ0-TH)/ROWS
    return CX0+TH+w*c,CX0+w*(c+1),CZ1-TH-h*(r+1)+TH,CZ1-TH-h*r   # inner x0,x1,z0,z1
def build_cabinet(G):
    box('cbk',CX0+.004,CX1-.004,-.012,0,CZ0+.004,CZ1-.004,G['back'],0)
    for i in range(COLS+1):
        x=CX0+(CX1-CX0-TH)/COLS*i; e=0 if i in(0,COLS) else .006
        box('cv',x,x+TH,-CD+e,-.002,CZ0,CZ1,G['cab'],.0022)
    for j in range(ROWS+1):
        z=CZ0+(CZ1-CZ0-TH)/ROWS*j; e=0 if j in(0,ROWS) else .004
        box('ch',CX0+.001,CX1-.001,-CD+e+.0005,-.002,z,z+TH,G['cabx'],.0022)
    box('crown',CX0-.018,CX1+.018,-CD-.016,0,CZ1,CZ1+.016,G['cabx'],.005); box('foot',CX0-.010,CX1+.010,-CD-.008,0,CZ0-.014,CZ0,G['cabx'],.004)
    # little brass label holders on the shelf fronts
    w=(CX1-CX0-TH)/COLS
    for j in range(ROWS):
        z=CZ0+(CZ1-CZ0-TH)/ROWS*j
        for i in range(COLS):
            x=CX0+TH/2+w*(i+.5); box('lab',x-.017,x+.017,-CD+.0015,-CD+.004,z+.0018,z+TH-.0018,G['brass'],.001)
def build_desk(G):
    for k in range(4):
        ya=-.86+.215*k; box('dk%d'%k,-1.75,1.75,ya+.0006,ya+.2144,-.036,0,G['desk'],.0022 if k else .010,seg=4)
    box('apron',-1.6,1.6,-.82,-.79,-.22,-.036,G['desk'],.003)
    for i,x in enumerate((-.62,-.02,.58)):
        box('drw',x-.27,x+.27,-.835,-.815,-.198,-.058,G['desk'],.006); lathe('knob',[(0,.030),(.010,.029),(.0145,.024),(.013,.017),(.006,.012),(.006,0)],G['brass'],32,(x,-.835,-.128)).rotation_euler=(math.pi/2,0,0)
    for x in (-1.55,1.55): box('leg',x-.04,x+.04,-.82,-.74,-1.0,-.036,G['desk'],.006)
def build_holder(G):
    p=[(0,.006),(.060,.006),(.076,.010),(.086,.020),(.0905,.024),(.0915,.0215),(.088,.014),(.078,.004),(.062,0),(0,0)]
    p=[(r_*KH,z) for r_,z in p]; lathe('dish',p,G['brass'],128,(CANX,CANY,0),wob=.002)
    p=[(.0335,.012),(.0335,.052),(.0355,.0555),(.0385,.0545),(.0385,.050),(.0365,.046),(.0365,.016),(.041,.009),(.050,.0055)]
    p=[(r_*KH,z*1.06) for r_,z in p]; lathe('cup',p,G['brass'],96,(CANX,CANY,0))
    t=np.linspace(-2.6,2.6,16); hx=CANX+.132
    tube('loop',[(hx-.0+.024*-math.cos(a)*-1,CANY-.02,.024+.022*math.sin(a)) for a in t],.0048,G['brass'])
def build_candle(G,life,visible=True,bottom=None):
    h=candle_top(life); r=CR; b=CUP-.02 if bottom is None else bottom
    p=[(0,h-.010),(r*.45,h-.0095),(r*.72,h-.007),(r*.86,h-.001),(r*.93,h+.0005),(r*.995,h-.003),(r,h-.010)]
    for z in np.linspace(h-.02,b,14): p.append((r,z))
    o=lathe('candle',p,G['wax'],96,(CANX,CANY,0),wob=.006,seed=2); obs=[o]
    # drips
    for a,l,rr in ((-2.0,.060,.0042),(-1.25,.105,.0050),(-2.75,.045,.0040),(.2,.09,.005),(2.0,.1,.005),(-.45,.050,.0042)):
        l=min(l,max(.012,h-b-.01)); pts=[];rad=[]
        for k in range(8):
            u=k/7; pts.append(((r+.0004)*math.cos(a+.05*math.sin(u*5)),(r+.0004)*math.sin(a+.05*math.sin(u*5)),h-.002-l*u)); rad.append(.55+.15*u+(.55 if k==6 else .35 if k==7 else 0))
        obs.append(tube('drip',pts,rr,G['wax'],radii=rad,loc=(CANX,CANY,0)))
    b_=box('low',-.001,.001,-.001,.001,b+.001,b+.003,G['wax'],0); b_.location=(CANX,CANY,b+.002); obs.append(b_)
    C.view_layer.update(); bm=bmesh.new(); dg=C.evaluated_depsgraph_get()
    for q in obs:
        me=D.meshes.new_from_object(q.evaluated_get(dg)); me.transform(q.matrix_world); bm.from_mesh(me)
    bot=lathe('bot',[(0,b),(r,b)],G['wax'],96,(CANX,CANY,0),wob=.006,seed=2); C.view_layer.update(); me=D.meshes.new_from_object(bot); me.transform(bot.matrix_world); bm.from_mesh(me); D.objects.remove(bot)
    bmesh.ops.holes_fill(bm,edges=bm.edges,sides=0)
    me=D.meshes.new('waxm'); bm.to_mesh(me); bm.free()
    for q in obs: D.objects.remove(q)
    o=D.objects.new('waxall',me); link(o); me.materials.clear(); me.materials.append(G['wax']); m=o.modifiers.new('r','REMESH'); m.mode='VOXEL'; m.voxel_size=.0011; m=o.modifiers.new('s','SMOOTH'); m.factor=.5; m.iterations=4; shade(o); m=o.modifiers.new('w','WEIGHTED_NORMAL') if False else None; obs=[o]
    wk=tube('wick',[(0,0,h-.011),(.0006,0,h+.002),(.0016,-.0004,h+.010),(.0040,-.001,h+.0155)],.0014,G['graph'],loc=(CANX,CANY,0)); obs.append(wk)
    for x in obs:
        x.visible_camera=visible
    return obs
def book(G,x,y,z,w,d,h,mat,rot=0,round=True):
    o=[]
    o.append(box('bkp',-w/2+.004,w/2-.005,-d/2+.005,d/2-.005,.003,h-.003,G['pages'],.001))
    o.append(box('bkt',-w/2,w/2,-d/2,d/2,h-.003,h,G[mat],.0014)); o.append(box('bkb',-w/2,w/2,-d/2,d/2,0,.003,G[mat],.0014))
    sp=[]; n=12
    vs=[];fs=[]
    for i in range(n+1):
        a=-math.pi/2+math.pi*i/n
        for s in (-d/2,d/2): vs.append((-w/2+.002-.0055*math.cos(a),s,h/2+h/2*math.sin(a)))
    for i in range(n): fs.append((i*2,i*2+1,i*2+3,i*2+2))
    s=mesh('bks',vs,fs,G[mat],True); solid(s,.002,0); o.append(s)
    e=parent(o,'book'); e.location=(x,y,z); e.rotation_euler=(0,0,rot); return e
def build_props(G):
    # the list, on a clipboard that leans on something
    w,h=.178,.238
    o=[box('clipb',-w/2-.008,w/2+.008,0,.005,0,h+.022,G['back'],.0025)]
    n=20; vs=[];fs=[];uv=[]
    for j in range(n+1):
        for i in range(n+1):
            u,v=i/n,j/n; lift=.010*max(0,(1-v)-.55)**2*6*(.4+u)+.0008*math.sin(u*7+v*5); vs.append(((u-.5)*w,-.0012-lift,.006+v*h)); uv.append((u,v))
    for j in range(n):
        for i in range(n): q=j*(n+1)+i; fs.append((q,q+1,q+n+2,q+n+1))
    p=mesh('list',vs,fs,G['todo'],True); ul=p.data.uv_layers.new(name='UVMap')
    for lp in p.data.loops: ul.data[lp.index].uv=uv[lp.vertex_index]
    solid(p,.0004,0); o.append(p)
    o.append(box('clip',-.030,.030,-.0055,-.001,h-.006,h+.020,G['brass'],.002)); o.append(tube('clipw',[(-.012,-.004,h+.018),(-.012,-.005,h+.034),(0,-.005,h+.039),(.012,-.005,h+.034),(.012,-.004,h+.018)],.0018,G['brass']))
    e=parent(o,'clipboard'); e.rotation_euler=(math.radians(-13),0,math.radians(-8 if not TALL else 9)); e.location=((-.70,-.20,0) if not TALL else (-.315,-.27,0))
    if TALL: e.scale=(.62,)*3
    # pencil
    L=.15; pc=lathe('pen',[(0,0),(.0014,.004),(.0036,.018),(.0036,L-.02),(.0036,L-.02)],G['yellow'],6); lathe('penw',[(0,0),(.0012,.004),(.0037,.0185)],G['pine'],24).parent=pc
    q=lathe('peng',[(0,-.0006),(.0009,.003),(.0009,.004)],G['graph'],12); q.parent=pc; q=lathe('penf',[(.0038,L-.02),(.0038,L-.008)],G['brass'],24); q.parent=pc; q=lathe('pene',[(.0035,L-.008),(.0035,L-.001),(.003,L),(0,L)],G['pinkr'],24); q.parent=pc
    pc.rotation_euler=(math.radians(88.5),0,math.radians(62)); pc.location=(-.33,-.52,.0042) if not TALL else (-.26,-.60,.0042)
    # mug
    MX,MY=(-.505,-.30) if not TALL else (-.10,-.24)
    r=.041; hh=.088
    p=[(0,.004),(r*.9,.004),(r*.98,.010),(r,.02),(r,hh-.002),(r+.0015,hh),(r+.0002,hh+.0018),(r-.0022,hh),(r-.003,hh-.004),(r-.003,.010),(0,.008)]
    lathe('mug',p,G['cream'],96,(MX,MY,0)); lathe('mugrim',[(r+.0004,hh-.003),(r+.0018,hh),(r,hh+.0022),(r-.0024,hh+.0004)],G['blueen'],96,(MX,MY,0))
    lathe('tea',[(0,hh-.02),(r-.0032,hh-.02)],G['tea'],64,(MX,MY,0))
    t=np.linspace(-1.45,1.45,10); tube('mugh',[(MX+r-.003+.031*math.cos(a),MY-.004,.046+.027*math.sin(a)) for a in t],.0052,G['cream'])
    # books on the right, glasses on top
    book(G,.76,-.33,0,.24,.17,.032,'bk1',.06); book(G,.755,-.335,.032,.215,.155,.026,'bk2',-.05); book(G,.75,-.325,.058,.19,.135,.020,'bk3',.10)
    gx,gy,gz=.735,-.35,.079; g=[]
    for s in (-1,1):
        g.append(tube('rim',[(s*.031+.0245*math.cos(a),0,.021+.021*math.sin(a)) for a in np.linspace(0,2*math.pi,17)[:-1]],.0011,G['brassd'],True))
        g.append(tube('arm',[(s*.055,0,.026),(s*.054,.030,.012),(s*.042,.075,.003),(s*.018,.10,.002)],.0011,G['brassd']))
    g.append(tube('bridge',[(-.0075,0,.026),(0,-.002,.030),(.0075,0,.026)],.0011,G['brassd']))
    e=parent(g,'glasses'); e.location=(gx,gy,gz); e.rotation_euler=(0,0,-.25)
    # matchbox and a spent match
    b=[box('mb',-.027,.027,-.018,.018,0,.015,G['bk5'],.001),box('mbs',-.0275,.0275,-.0184,-.0178,.002,.013,G['graph'],0)]
    e=parent(b,'mbx'); e.location=(.42,-.60,0); e.rotation_euler=(0,0,-.35)
    k=box('mt',-.021,.021,-.0011,.0011,0,.0022,G['pine'],.0003); k.location=(.36,-.66,.0012); k.rotation_euler=(0,0,.5)
    k=lathe('mth',[(0,-.003),(.0016,-.002),(.002,0),(.0014,.003),(0,.004)],G['graph'],16,(.342,-.670,.0024)); 
def build_room(G):
    # wall with a hole
    T=.22
    box('w_l',-3.2,WX0,0,T,-1.1,2.6,G['plaster'],0); box('w_r',WX1,2.4,0,T,-1.1,2.6,G['plaster'],0)
    box('w_t',WX0,WX1,0,T,WZ1,2.6,G['plaster'],0); box('w_b',WX0,WX1,0,T,-1.1,WZ0,G['plaster'],0)
    box('ceil',-3.2,2.4,-4.2,.1,2.6,2.7,G['room'],0); box('fl',-3.2,2.4,-4.2,.1,-1.1,-1.0,G['floor'],0)
    box('rw',2.3,2.4,-4.2,.1,-1.1,2.7,G['room'],0); box('bw',-3.2,2.4,-4.3,-4.2,-1.1,2.7,G['room'],0)
    # left wall has another window, out of the picture, that lets the sun in
    X=-3.2; wy0,wy1,wz0,wz1=-4.10,-2.20,.66,2.20
    box('lw1',X-.1,X,-4.2,wy0,-1.1,2.7,G['room'],0); box('lw2',X-.1,X,wy1,.1,-1.1,2.7,G['room'],0); box('lw3',X-.1,X,wy0,wy1,-1.1,wz0,G['room'],0); box('lw4',X-.1,X,wy0,wy1,wz1,2.7,G['room'],0)
    ym=(wy0+wy1)/2
    for yy in (wy0+(wy1-wy0)/3,wy0+2*(wy1-wy0)/3): box('lm',X-.06,X-.03,yy-.018,yy+.018,wz0,wz1,G['room'],0)
    for k in (1,2): z=wz0+(wz1-wz0)*k/3; box('lm',X-.06,X-.03,wy0,wy1,z-.016,z+.016,G['room'],0)
    return dict(sunwin=(X,ym,(wz0+wz1)/2))
def lights(info):
    L={}
    l=D.lights.new('candle','POINT'); l.energy=10; l.shadow_soft_size=.011; o=D.objects.new('candle',l); link(o); L['candle']=o; o.visible_camera=False
    l=D.lights.new('sky','AREA'); l.shape='RECTANGLE'; l.size=WX1-WX0; l.size_y=WZ1-WZ0; l.energy=10; o=D.objects.new('sky',l); link(o); o.location=((WX0+WX1)/2,.30,(WZ0+WZ1)/2); o.rotation_euler=(-math.pi/2,0,0); o.visible_camera=False; L['sky']=o
    l=D.lights.new('sky2','AREA'); l.shape='RECTANGLE'; l.size=1.54; l.size_y=1.9; l.energy=34; o=D.objects.new('sky2',l); link(o); x,y,z=info['sunwin']; o.location=(x-.2,y,z); o.rotation_euler=(0,-math.pi/2,0); o.visible_camera=False; L['sky2']=o
    l=D.lights.new('sun','SUN'); l.energy=10; l.angle=math.radians(1.2); o=D.objects.new('sun',l); link(o); L['sun']=o
    # aim: from the hidden window to the cabinet
    tgt=Vector((.36,-.02,.60)); src=Vector((x,y,z)); o.rotation_euler=(tgt-src).to_track_quat('-Z','Y').to_euler()
    return L
def cameras():
    s=C.scene; cams={}
    def cam(n,loc,lens_w,dist_w,sx,sy,f=9):
        c=D.cameras.new(n); c.sensor_width=36; c.sensor_fit='HORIZONTAL'; o=D.objects.new(n,c); link(o); o.location=loc; o.rotation_euler=(math.pi/2,0,0)
        d=-loc[1]; c.lens=36*d/lens_w; c.shift_x=sx; c.shift_y=sy; c.dof.use_dof=True; c.dof.focus_distance=d-.28; c.dof.aperture_fstop=f; c.clip_start=.05; cams[n]=o
    # landscape 16:10: wall width in view, camera x, shifts
    w=3.02; xr=1.085; cx=xr-w/2; hh=w/1.6; zt=1.45; cam('wide',(-.10,-2.75,.66),w,0,(cx+.10)/w,((zt-hh/2)-.66)/w)
    w=1.44; cx=.272; hh=w*2.28; zt=1.98; cam('tall',(.24,-2.75,.72),w,0,(cx-.24)/w,((zt-hh/2)-.72)/w)
    return cams
def setup(w,h,samples=64,noise=.03):
    s=C.scene; s.render.engine='CYCLES'; s.cycles.samples=samples; s.cycles.use_adaptive_sampling=True; s.cycles.adaptive_threshold=noise; s.cycles.use_denoising=True
    s.cycles.denoising_input_passes='RGB_ALBEDO_NORMAL'; s.cycles.max_bounces=7; s.cycles.diffuse_bounces=4; s.cycles.glossy_bounces=3; s.cycles.transmission_bounces=4; s.cycles.sample_clamp_indirect=4; s.cycles.caustics_reflective=False; s.cycles.caustics_refractive=False
    s.render.resolution_x=w; s.render.resolution_y=h; s.render.resolution_percentage=100; s.render.film_transparent=True
    s.render.image_settings.file_format='OPEN_EXR'; s.render.image_settings.color_mode='RGBA'; s.render.image_settings.color_depth='16'; s.render.use_persistent_data=True
    w_=D.worlds.new('w'); s.world=w_; w_.use_nodes=True; w_.node_tree.nodes['Background'].inputs[1].default_value=0
def only(L,names):
    for k,o in L.items(): o.hide_render=k not in names
def render(path,cam=None,border=None):
    s=C.scene
    if cam: s.camera=cam
    s.render.use_border=bool(border); s.render.use_crop_to_border=False
    if border: s.render.border_min_x,s.render.border_max_x,s.render.border_min_y,s.render.border_max_y=border
    s.render.filepath=path; bpy.ops.render.render(write_still=True)
def read(path):
    im=D.images.load(path,check_existing=False); im.colorspace_settings.name='Non-Color' if False else im.colorspace_settings.name
    w,h=im.size; a=np.empty(w*h*4,'f4'); im.pixels.foreach_get(a); D.images.remove(im); return a.reshape(h,w,4)[::-1]
