# cut.py: flat photo views out of a 360 photo.  name yaw(0..1 across the picture) pitch(deg) fov(deg) w h out
import sys,numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
def cut(src,yaw,pitch,fov,w,h,out):
    im=np.asarray(src);H,W=im.shape[:2];f=.5*w/np.tan(np.radians(fov)/2)
    x,y=np.meshgrid(np.arange(w)+.5-w/2,np.arange(h)+.5-h/2);p=np.radians(pitch)
    X=x;Y=-y*np.cos(p)+f*np.sin(p);Z=y*np.sin(p)+f*np.cos(p)
    lon=np.arctan2(X,Z)/(2*np.pi)+yaw;lat=np.arctan2(Y,np.hypot(X,Z))/np.pi
    u=(lon%1)*W-.5;v=np.clip((.5-lat)*H-.5,0,H-1.001);u0=np.floor(u).astype(int);v0=v.astype(int);a=(u-u0)[...,None];b=(v-v0)[...,None]
    g=lambda j,i:im[np.clip(j,0,H-1),i%W].astype(np.float32)
    o=(g(v0,u0)*(1-a)+g(v0,u0+1)*a)*(1-b)+(g(v0+1,u0)*(1-a)+g(v0+1,u0+1)*a)*b
    Image.fromarray(np.clip(o,0,255).astype('uint8')).save(out,quality=90)
if __name__=='__main__':
    last=None
    for line in open(sys.argv[1]):
        if not line.strip(): continue
        n,yaw,pitch,fov,w,h,out=line.split()
        if n!=last: src=Image.open(n);src.draft('RGB',(8192,4096));src=src.convert('RGB');last=n
        cut(src,float(yaw),float(pitch),float(fov),int(w),int(h),out)
