# small painted textures: the to-do list, receipts, labels
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np, os, random
F='/home/user/work/fonts/'
def ttf(pkg,file):
    out=F+file+'.ttf'
    if not os.path.exists(out):
        f=TTFont(f'{F}node_modules/@fontsource/{pkg}/files/{file}.woff2'); f.flavor=None; f.save(out)
    return out
HAND=ttf('reenie-beanie','reenie-beanie-latin-400-normal')
HAND2=ttf('nothing-you-could-do','nothing-you-could-do-latin-400-normal')
MONO=ttf('ibm-plex-mono','ibm-plex-mono-latin-400-normal')
SERIF=ttf('ibm-plex-serif','ibm-plex-serif-latin-400-normal')
FELL=ttf('im-fell-english','im-fell-english-latin-400-normal')
def paper(w,h,base=(236,226,204),seed=1,line=None):
    r=np.random.default_rng(seed)
    n=np.zeros((h,w))
    for s,a in ((4,5),(16,5),(64,7),(160,6)):
        g=r.normal(size=(h//s+3,w//s+3)); im=Image.fromarray(g.astype('f4')).resize((w,h),Image.BICUBIC); n+=np.asarray(im)*a
    n+=r.normal(size=(h,w))*2.2
    a=np.clip(np.array(base)[None,None]+n[...,None]*np.array([1,1.02,1.12]),0,255).astype('u1')
    im=Image.fromarray(a)
    d=ImageDraw.Draw(im)
    for _ in range(w*h//9000):
        x,y=r.integers(0,w),r.integers(0,h); l=r.integers(6,26); t=r.random()*6.28
        d.line((x,y,x+l*np.cos(t),y+l*np.sin(t)),fill=tuple(int(q*.93) for q in base),width=1)
    if line:
        for y in range(line[0],h,line[1]): d.line((0,y,w,y),fill=(150,170,190),width=1)
    return im
def todo(path):
    W,H=900,1200; im=paper(W,H,seed=3,line=(230,96)); d=ImageDraw.Draw(im)
    f=ImageFont.truetype(HAND,104); f2=ImageFont.truetype(HAND,128)
    ink=(38,40,66)
    d.text((70,70),'before I wake up',font=f2,fill=ink)
    L=['cut the talk into clips','fix the sign-up bug','sort the receipts','read the lease for me','watch the visa page']
    for i,t in enumerate(L):
        y=258+i*150; d.rectangle((72,y+18,112,y+58),outline=ink,width=4)
        d.text((140,y-22),t,font=f,fill=ink)
    im.rotate(0).save(path)
def receipt(path,seed=5):
    W,H=420,620; im=paper(W,H,(238,232,218),seed); d=ImageDraw.Draw(im); f=ImageFont.truetype(MONO,26)
    r=random.Random(seed); y=40
    d.text((130,y),'RECEIPT',font=f,fill=(60,60,66)); y+=60
    I=[('coffee, large','3.20'),('train to work','6.80'),('printer paper','8.49'),('phone cable','11.00'),('lunch','9.75'),('stamps','4.60'),('notebook','5.99'),('light bulbs','7.25'),('bread, milk','4.10')]
    for a,b in I:
        d.text((36,y),a,font=f,fill=(70,70,76)); d.text((384-d.textlength(b,font=f),y),b,font=f,fill=(70,70,76)); y+=44
    d.line((30,y,390,y),fill=(70,70,76),width=2); d.text((36,y+16),'TOTAL',font=f,fill=(40,40,46)); d.text((384-d.textlength('61.18',font=f),y+16),'61.18',font=f,fill=(40,40,46)); im.save(path)
if __name__=='__main__':
    os.makedirs('/home/user/work/scene/tx',exist_ok=True)
    todo('/home/user/work/scene/tx/todo.png'); receipt('/home/user/work/scene/tx/rcpt.png')
