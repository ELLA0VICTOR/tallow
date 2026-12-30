import bpy, bmesh, math, random
import numpy as np
from mathutils import Vector, Matrix, Euler
C=bpy.context; D=bpy.data
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def link(ob, col=None):
    (col or C.scene.collection).objects.link(ob); return ob
def coll(name):
    c=D.collections.new(name); C.scene.collection.children.link(c); return c
def shade(ob, smooth=True):
    for p in ob.data.polygons: p.use_smooth=smooth
def bevel(ob,w=0.004,seg=3,ang=35):
    m=ob.modifiers.new('b','BEVEL'); m.width=w; m.segments=seg; m.limit_method='ANGLE'; m.angle_limit=math.radians(ang); m.harden_normals=False
    return ob
def subsurf(ob,l=2):
    m=ob.modifiers.new('s','SUBSURF'); m.levels=l; m.render_levels=l; return ob
def solid(ob,t,off=-1):
    m=ob.modifiers.new('so','SOLIDIFY'); m.thickness=t; m.offset=off; return ob
def mesh(name,verts,faces,mat=None,smooth=False,col=None):
    me=D.meshes.new(name); me.from_pydata([tuple(v) for v in verts],[],[tuple(f) for f in faces]); me.update()
    ob=D.objects.new(name,me); link(ob,col)
    if mat: me.materials.append(mat)
    if smooth: shade(ob)
    return ob
def box(name,x0,x1,y0,y1,z0,z1,mat=None,bv=0.004,col=None,seg=3):
    cx,cy,cz=(x0+x1)/2,(y0+y1)/2,(z0+z1)/2
    a,b,c=(x1-x0)/2,(y1-y0)/2,(z1-z0)/2
    v=[(-a,-b,-c),(a,-b,-c),(a,b,-c),(-a,b,-c),(-a,-b,c),(a,-b,c),(a,b,c),(-a,b,c)]
    f=[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    ob=mesh(name,v,f,mat,col=col); ob.location=(cx,cy,cz)
    if bv: bevel(ob,bv,seg); shade(ob)
    return ob
def lathe(name,prof,mat=None,n=96,loc=(0,0,0),col=None,wob=0,seed=0):
    rnd=random.Random(seed); ph=[rnd.uniform(0,6.28) for _ in range(4)]
    vs=[];fs=[]
    for i,(r,z) in enumerate(prof):
        for k in range(n):
            a=2*math.pi*k/n
            rr=r*(1+wob*(math.sin(2*a+ph[0]+z*9)+0.6*math.sin(3*a+ph[1]-z*17)+.4*math.sin(5*a+ph[2])))
            vs.append((rr*math.cos(a),rr*math.sin(a),z))
    for i in range(len(prof)-1):
        for k in range(n):
            k2=(k+1)%n
            fs.append((i*n+k,i*n+k2,(i+1)*n+k2,(i+1)*n+k))
    ob=mesh(name,vs,fs,mat,True,col); ob.location=loc
    if prof[0][0]>1e-6 and False: pass
    return ob
def tube(name,pts,r,mat=None,cyclic=False,col=None,res=8,loc=(0,0,0),radii=None,nurbs=True):
    cu=D.curves.new(name,'CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; cu.bevel_resolution=4; cu.resolution_u=res; cu.use_fill_caps=True
    if nurbs:
        sp=cu.splines.new('NURBS'); sp.points.add(len(pts)-1); sp.order_u=min(4,len(pts)); sp.use_endpoint_u=not cyclic
        for i,p in enumerate(pts):
            sp.points[i].co=(*p,1); sp.points[i].radius=radii[i] if radii else 1
    else:
        sp=cu.splines.new('POLY'); sp.points.add(len(pts)-1)
        for i,p in enumerate(pts):
            sp.points[i].co=(*p,1); sp.points[i].radius=radii[i] if radii else 1
    sp.use_cyclic_u=cyclic
    ob=D.objects.new(name,cu); link(ob,col); ob.location=loc
    if mat: cu.materials.append(mat)
    return ob
def parent(obs,name,col=None):
    e=D.objects.new(name,None); link(e,col)
    for o in obs: o.parent=e
    return e
def dup(ob,col=None):
    n=ob.copy(); link(n,col)
    for ch in ob.children:
        c2=dup(ch,col); c2.parent=n; c2.matrix_parent_inverse=ch.matrix_parent_inverse.copy()
    return n
# ---------- materials
class M:
    def __init__(s,name):
        s.m=D.materials.new(name); s.m.use_nodes=True; s.t=s.m.node_tree; s.n=s.t.nodes; s.l=s.t.links
        for x in list(s.n): s.n.remove(x)
        s.out=s.n.new('ShaderNodeOutputMaterial'); s.b=s.n.new('ShaderNodeBsdfPrincipled'); s.l.new(s.b.outputs[0],s.out.inputs['Surface'])
    def new(s,k,**kw):
        x=s.n.new('ShaderNode'+k)
        for a,b in kw.items(): setattr(x,a,b)
        return x
    def link(s,a,b): s.l.new(a,b)
    def coord(s,scale=(1,1,1),rot=(0,0,0),loc=(0,0,0),kind='Object',rnd=False):
        c=s.new('TexCoord'); mp=s.new('Mapping'); mp.inputs['Scale'].default_value=scale; mp.inputs['Rotation'].default_value=rot; mp.inputs['Location'].default_value=loc
        s.link(c.outputs[kind],mp.inputs['Vector'])
        if rnd:
            oi=s.new('ObjectInfo'); mm=s.new('VectorMath',operation='SCALE'); cmb=s.new('CombineXYZ')
            for q in range(3): s.link(oi.outputs['Random'],cmb.inputs[q])
            s.link(cmb.outputs[0],mm.inputs[0]); mm.inputs['Scale'].default_value=37.0
            ad=s.new('VectorMath',operation='ADD'); s.link(mp.outputs[0],ad.inputs[0]); s.link(mm.outputs[0],ad.inputs[1]); return ad.outputs[0]
        return mp.outputs[0]
    def noise(s,vec,scale=5,detail=6,rough=.55,dist=0):
        x=s.new('TexNoise'); x.inputs['Scale'].default_value=scale; x.inputs['Detail'].default_value=detail; x.inputs['Roughness'].default_value=rough; x.inputs['Distortion'].default_value=dist
        s.link(vec,x.inputs['Vector']); return x.outputs[0]
    def ramp(s,fac,stops,interp='LINEAR'):
        r=s.new('ValToRGB'); cr=r.color_ramp; cr.interpolation=interp
        while len(cr.elements)<len(stops): cr.elements.new(.5)
        for e,(p,c) in zip(cr.elements,stops):
            e.position=p; e.color=(*c,1) if len(c)==3 else c
        s.link(fac,r.inputs[0]); return r.outputs[0]
    def math(s,op,a,b=None,clamp=False):
        x=s.new('Math',operation=op); x.use_clamp=clamp
        for i,v in enumerate((a,b)):
            if v is None: continue
            if isinstance(v,(int,float)): x.inputs[i].default_value=v
            else: s.link(v,x.inputs[i])
        return x.outputs[0]
    def mix(s,fac,a,b,mode='MIX'):
        x=s.new('MixRGB',blend_type=mode)
        for i,v in enumerate((fac,a,b)):
            if isinstance(v,(int,float)): x.inputs[i].default_value=v
            elif isinstance(v,tuple): x.inputs[i].default_value=(*v,1) if len(v)==3 else v
            else: s.link(v,x.inputs[i])
        return x.outputs[0]
    def bump(s,h,strength=.3,dist=.002,normal=None):
        x=s.new('Bump'); x.inputs['Strength'].default_value=strength; x.inputs['Distance'].default_value=dist
        s.link(h,x.inputs['Height'])
        if normal: s.link(normal,x.inputs['Normal'])
        return x.outputs[0]
    def set(s,**kw):
        for k,v in kw.items():
            k=k.replace('_',' ')
            i=s.b.inputs[k]
            if hasattr(v,'is_output') : s.link(v,i)
            elif isinstance(v,tuple) and len(v)==3 and i.type=='RGBA': i.default_value=(*v,1)
            else: i.default_value=v
        return s
def wood(name,dark,mid,light,scale=1.0,rough=.42,axis='x',coat=0.0,rnd=True,bumpd=.0006,wear=None):
    m=M(name)
    sc={'x':(1.2,14,14),'y':(14,1.2,14),'z':(14,14,1.2)}[axis]
    v=m.coord(tuple(scale*q for q in sc),rnd=rnd)
    big=m.noise(v,1.1,3,.5,1.4)
    w=m.math('MULTIPLY',big,9.0); w=m.math('FRACT',w)
    tri=m.math('ABSOLUTE',m.math('SUBTRACT',w,.5)); tri=m.math('MULTIPLY',tri,2)
    v2=m.coord(tuple(scale*q*(1 if q<5 else 9) for q in sc),rnd=rnd)
    fine=m.noise(v2,2.2,6,.7)
    f=m.math('ADD',m.math('MULTIPLY',tri,.55),m.math('MULTIPLY',fine,.55))
    c=m.ramp(f,[(0.18,dark),(.52,mid),(.86,light)])
    pores=m.ramp(m.noise(v2,5,2,.5),[(.36,(0.35,0.35,.35)),(.46,(1,1,1))])
    c=m.mix(.65,c,pores,'MULTIPLY')
    v3=m.coord((3,3,3),rnd=rnd); blot=m.ramp(m.noise(v3,1.6,4,.6),[(.3,(.72,.72,.74)),(.7,(1.12,1.1,1.08))])
    c=m.mix(1.0,c,blot,'MULTIPLY')
    r=m.ramp(m.noise(v3,3,5,.65),[(.3,(rough*.75,)*3),(.7,(min(1,rough*1.35),)*3)])
    n=m.bump(m.math('ADD',fine,m.math('MULTIPLY',pores,.6)),.55,bumpd)
    m.set(Base_Color=c,Roughness=r,Normal=n,Coat_Weight=coat,Coat_Roughness=.25)
    return m.m
def plain(name,col,rough=.6,metal=0,vary=.12,bumps=60,bstr=.15,bdist=.0008,rnd=True,**kw):
    m=M(name); v=m.coord(rnd=rnd)
    n1=m.noise(v,9,5,.6)
    c=m.mix(1.0,col,m.ramp(n1,[(.3,(1-vary,)*3),(.7,(1+vary,)*3)]),'MULTIPLY')
    m.set(Base_Color=c,Roughness=rough,Metallic=metal,Normal=m.bump(m.noise(v,bumps,4,.6),bstr,bdist))
    m.set(**kw); return m.m
