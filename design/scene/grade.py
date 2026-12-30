import numpy as np
from PIL import Image
def aces(x):
    return np.clip((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0,1)
def show(x,path):
    a=aces(np.maximum(x[...,:3],0)); a=np.where(a<=.0031308,a*12.92,1.055*a**(1/2.4)-.055); Image.fromarray((np.clip(a,0,1)*255).astype('u1')).save(path)
