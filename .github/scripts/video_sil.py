"""Take source lettering off the footage and rebuild the scene behind it.

A text detector tells where the lettering is in every part of the clip. The
scene behind it is painted by an image model at a few frames only. All other
frames follow those painted frames along the motion of their surroundings,
so the new background neither flickers nor stays behind when the camera
moves. Both models run on this machine; nothing is sent anywhere.
"""
from collections import deque
from concurrent.futures import ThreadPoolExecutor
import os
import subprocess
import time
import cv2 as cv
import numpy as np

LOW=480
FILES=('lama.onnx','det.onnx')


def folder():
    """Where the models are, or None when they were not downloaded."""
    path=os.environ.get('VIDEO_SIL_QOVLUQ') or ''
    return path if path and all(os.path.isfile(os.path.join(path,f)) for f in FILES) else None


class Models:
    def __init__(self,path,threads=4):
        import onnxruntime as ort
        opt=ort.SessionOptions()
        opt.intra_op_num_threads=threads
        opt.log_severity_level=3
        opt.add_session_config_entry('session.intra_op.allow_spinning','0')
        self.path,self.opt,self.ort=path,opt,ort
        self.det=self.open('det.onnx')
        self.lama=None

    def open(self,name):
        return self.ort.InferenceSession(os.path.join(self.path,name),self.opt,providers=['CPUExecutionProvider'])

    def lines(self,image):
        """Boxes (l,t,r,b) of the text lines in a reduced picture."""
        h,w=image.shape[:2]
        H,W=max(32,round(h/32)*32),max(32,round(w/32)*32)
        x=cv.resize(image,(W,H)).astype(np.float32).transpose(2,0,1)[None]/127.5-1
        prob=self.det.run(None,{self.det.get_inputs()[0].name:x})[0][0,0]
        return boxes(prob,w/W,h/H)

    def paint(self,image,hole):
        """The picture (BGR, sides divisible by 8) with the hole painted over."""
        if self.lama is None:
            self.lama=self.open('lama.onnx')
        a,b=[i.name for i in self.lama.get_inputs()]
        rgb=np.ascontiguousarray(image[:,:,::-1].transpose(2,0,1)[None]).astype(np.float32)/255
        out=self.lama.run(None,{a:rgb,b:(hole>0).astype(np.float32)[None,None]})[0][0]
        return np.clip(out.transpose(1,2,0)[:,:,::-1]+.5,0,255).astype(np.uint8)


def boxes(prob,sx,sy,limit=.3,sure=.5):
    mask=cv.dilate((prob>limit).astype(np.uint8),np.ones((2,2),np.uint8))
    n,label,stat,_=cv.connectedComponentsWithStats(mask)
    found=[]
    for i,(x,y,w,h,_) in enumerate(stat[1:],1):
        part=label[y:y+h,x:x+w]==i
        if min(w,h)<3 or prob[y:y+h,x:x+w][part].mean()<sure:
            continue
        # The model answers with the core of a line, thinner than its letters.
        d=.8*w*h/(w+h)
        found.append((max(0,(x-d)*sx),max(0,(y-d)*sy),(x+w+d)*sx,(y+h+d)*sy))
    return found


def fine(image):
    """How much every spot changes within about half a pixel. A move cannot
    be followed more exactly, so this much is not an error."""
    k=np.ones((3,3),np.uint8)
    image=image.astype(np.float32)
    return .35*(cv.dilate(image,k)-cv.erode(image,k)).max(axis=2)


def soft(image,hole):
    """Continue the visible values smoothly into the hole."""
    levels=[]
    x,w=image.astype(np.float32),(hole==0).astype(np.float32)
    if x.ndim==2:
        x=x[:,:,None]
    while min(w.shape)>3 and not w.all():
        levels.append((x,w))
        size=((w.shape[1]+1)//2,(w.shape[0]+1)//2)
        part=cv.resize(w,size,interpolation=cv.INTER_AREA)
        x=cv.resize(x*w[:,:,None],size,interpolation=cv.INTER_AREA).reshape(*part.shape,-1)/np.maximum(part,1e-4)[:,:,None]
        w=(part>1e-3).astype(np.float32)
    if not w.all():
        x[w==0]=x[w>0].mean(axis=0) if w.any() else 0
    for old,w in reversed(levels):
        x=cv.resize(x,(w.shape[1],w.shape[0]),interpolation=cv.INTER_LINEAR).reshape(*w.shape,-1)
        known=w>0
        x[known]=old[known]
        for _ in range(3):
            x=cv.blur(x,(3,3)).reshape(*w.shape,-1)
            x[known]=old[known]
    return x


class Plan:
    """Where the added graphics are, for every moment of the clip."""

    def __init__(self,w,h,length,limit=420):
        self.w,self.h,self.length=w,h,max(.1,length)
        k=LOW/min(w,h)
        self.lw,self.lh=max(16,round(w*k/2)*2),max(16,round(h*k/2)*2)
        self.rate=min(6,limit/self.length)
        self.always=np.zeros((self.lh,self.lw),np.uint8)
        self.masks=[]
        self.until=None

    def rect(self,box,pad=0):
        x,y,u,v=box
        return (max(0,int(x*self.lw-pad)),max(0,int(y*self.lh-pad)),
                min(self.lw,int(np.ceil((x+u)*self.lw+pad))),min(self.lh,int(np.ceil((y+v)*self.lh+pad))))

    @staticmethod
    def put(mask,box):
        l,t,r,b=[int(round(v)) for v in box]
        mask[max(0,t):max(0,b),max(0,l):max(0,r)]=255

    def zone(self,box):
        """Rows in which the lines of this text are looked for."""
        l,t,r,b=self.rect(box)
        more=max(8,.35*(b-t))
        return l,t,r,b,max(0,int(t-more)),min(self.lh,int(b+more))

    def pick(self,found,zone,force=0,room=True):
        """Lines which belong to the measured text, with room for the outline
        and for an emoji next to the line."""
        l,t,r,b,T,B=zone
        out=[]
        for x0,y0,x1,y1 in found:
            h=y1-y0
            if not t-.35*(b-t)<(y0+y1)/2<b+.35*(b-t) or x1<l-.1*self.lw or x0>r+.1*self.lw or h>1.3*(b-t)+8:
                continue
            if room:
                x1=max(x1,min(r,x1+1.7*h))
                x0=min(x0,max(l,x0-1.7*h))
            g=(.16+.12*force)*h+3
            out.append((max(0,x0-g),max(0,y0-g),min(self.lw,x1+g),min(self.lh,y1+g)))
        return out

    def text(self,lines):
        """Masks of one measured text from the lines seen in the scan."""
        one=[]
        for found in lines:
            m=np.zeros((self.lh,self.lw),np.uint8)
            for box in found:
                self.put(m,box)
            one.append(m)
        shown=np.array([bool(found) for found in lines])
        if not shown.any():
            return None
        often=np.mean([m>0 for m,ok in zip(one,shown) if ok],axis=0)
        core=often>=.5
        same=np.mean([(core&(m>0)).sum()>=.6*(core|(m>0)).sum() for m,ok in zip(one,shown) if ok])
        if same>=.6 and shown.mean()>=.85:
            # The text never leaves the screen; the detector missed it at times.
            steady=((often>=.2)*255).astype(np.uint8)
            return [steady]*len(lines)
        out=[]
        gap=max(3,round(1.5*self.rate)) if same>=.6 else 3
        for i in range(len(lines)):
            m=one[i].copy()
            # What is there shortly before and shortly after was only missed.
            before,after=(np.zeros_like(m),np.zeros_like(m))
            for j in range(max(0,i-gap),i):
                before|=one[j]
            for j in range(i+1,min(len(lines),i+gap+1)):
                after|=one[j]
            m|=before&after
            if same>=.6 and m.any():
                m[core]=255
            out.append(m)
        return out

    def at(self,seconds):
        if self.until is not None and seconds>=self.until:
            return np.zeros_like(self.always)
        if not self.masks:
            return self.always
        # Lettering fades in and out between two looks at the clip.
        place=seconds*self.rate
        near=[min(len(self.masks)-1,max(0,i)) for i in range(int(np.floor(place-.6)),int(np.ceil(place+.6))+1)]
        total=self.masks[near[0]]
        for i in sorted(set(near[1:])):
            total=total|self.masks[i]
        return total

    def moments(self,count=3):
        """Seconds at which most of the picture was painted in every part of
        the clip. The finished video is examined there as well."""
        size=[cv.countNonZero(m) for m in self.masks]
        if not size or min(size)==max(size):
            return []
        out,start=[],0
        for part in np.array_split(np.array(size),count):
            if len(part) and part.max()>0:
                out.append(round((start+int(part.argmax()))/self.rate,2))
            start+=len(part)
        return out


def scan(file,plan,trim=0):
    """Reduced pictures spread evenly over the clip."""
    cut=['-t',str(trim)] if trim>0 else []
    proc=subprocess.Popen(['ffmpeg','-nostdin','-loglevel','error','-threads','3','-i',file,*cut,'-an','-vf',
        f'fps={plan.rate:.5f},scale={plan.lw}:{plan.lh}:flags=area','-pix_fmt','bgr24','-f','rawvideo','pipe:1'],stdout=subprocess.PIPE)
    size=plan.lw*plan.lh*3
    try:
        while True:
            data=proc.stdout.read(size)
            if len(data)!=size:
                break
            yield np.frombuffer(data,np.uint8).reshape(plan.lh,plan.lw,3)
    finally:
        proc.stdout.close()
        proc.kill()
        proc.wait()


def search(file,plan,config,models,panels,frames=None):
    """Fill the plan. Panels are strips with their own background: they are
    taken away whole. Everything else is looked for as lettering."""
    force=int(config.get('guc') or 0)
    for box in panels:
        plan.put(plan.always,plan.rect(box,3+3*force))
    marks=config.get('ortuk') or []
    for box in marks:
        plan.put(plan.always,plan.rect(box,3+3*force))
    texts=[plan.zone(box) for box in config.get('zolaqlar') or []]
    names=[plan.zone(box) for box in marks]
    seen=[[] for _ in texts]
    beside=[[] for _ in names]
    if texts or names:
        for image in frames if frames is not None else scan(file,plan,config.get('trim') or 0):
            for zones,rows in ((texts,seen),(names,beside)):
                for zone,out in zip(zones,rows):
                    T,B=zone[4:]
                    found=[(l,t+T,r,b+T) for l,t,r,b in models.lines(image[T:B])] if B-T>=8 else []
                    out.append(plan.pick(found,zone,force))
    count=max([len(s) for s in seen+beside] or [0])
    layers=[]
    for box,lines in zip(config.get('zolaqlar') or [],seen):
        layer=plan.text(lines) if lines else None
        if layer is None or force:
            # No letters: an emoji or a drawing. The measured place itself.
            plan.put(plan.always,plan.rect(box,3))
        if layer:
            layers.append(layer)
    for zone,lines in zip(names,beside):
        # A name which goes on outside the measured mark belongs to it.
        l,t,r,b=zone[:4]
        layer=plan.text([[q for q in row if min(q[2],r)-max(q[0],l)>.2*(q[2]-q[0]) and min(q[3],b)-max(q[1],t)>.4*(q[3]-q[1])] for row in lines]) if lines else None
        if layer:
            layers.append(layer)
    guard=np.zeros_like(plan.always)
    for box in config.get('yazilar') or []:
        plan.put(guard,plan.rect(box))
    plan.masks=[]
    for i in range(count):
        m=plan.always.copy()
        for layer in layers:
            m|=layer[i]
        m[guard>0]=0
        plan.masks.append(m)
    plan.always[guard>0]=0
    plan.until=config.get('ortukSon') or None
    return plan


def captions(file,plan,config,models,frames=None):
    """For every measured text: how many different texts are shown there, for
    how long, and the place of all its lines."""
    zones=[plan.zone(box) for box in config['zolaqlar']]
    rows=[[] for _ in zones]
    kernel=cv.getStructuringElement(cv.MORPH_ELLIPSE,(25,25))
    for image in frames if frames is not None else scan(file,plan,config.get('trim') or 0):
        for zone,out in zip(zones,rows):
            T,B=zone[4:]
            part=image[T:B]
            found=plan.pick([(l,t+T,r,b+T) for l,t,r,b in models.lines(part)],zone,0,False) if B-T>=8 else []
            if not found:
                out.append(None)
                continue
            area=np.zeros((plan.lh,plan.lw),np.uint8)
            for box in found:
                plan.put(area,box)
            place=area[T:B]>0
            # Bright and dark strokes apart: an outline hides the difference.
            strokes=[place]
            for kind in (cv.MORPH_TOPHAT,cv.MORPH_BLACKHAT):
                hat=cv.morphologyEx(part,kind,kernel).max(axis=2)
                strokes.append(cv.dilate(((hat>70)&place).astype(np.uint8),np.ones((3,3),np.uint8))>0)
            out.append((strokes,found))
    def same(a,b):
        for x,y,need in zip(a[0],b[0],(.72,.45,.45)):
            both=(x|y).sum()
            if both>.05*(a[0][0]|b[0][0]).sum() and (x&y).sum()<need*both:
                return False
        return True
    result=[]
    for out in rows:
        shown=[s for s in out if s]
        if len(shown)<3:
            result.append(None)
            continue
        texts=1+sum(not same(a,b) for a,b in zip(shown,shown[1:]))
        share=max(sum(same(a,b) for b in shown) for a in shown)/len(shown)
        q=np.array([box for s in shown for box in s[1]])
        l,t,r,b=q[:,0].min(),q[:,1].min(),q[:,2].max(),q[:,3].max()
        result.append({'metn':int(texts),'kadr':len(shown),'pay':round(float(share),2),
            'san':round(plan.length*len(shown)/len(out)/texts,2),
            'qutu':[round(float(v),4) for v in (l/plan.lw,t/plan.lh,(r-l)/plan.lw,(b-t)/plan.lh)]})
    return result


def tiles(plan):
    """Square windows which hold the text and enough of the scene around it."""
    total=plan.always.copy()
    for m in plan.masks:
        total|=m
    if not total.any():
        return []
    w,h=plan.lw,plan.lh
    side=min(w,h)
    grown=cv.dilate(total,np.ones((round(.05*side)|1,round(.09*side)|1),np.uint8))
    parts=[(x,y,x+u,y+v) for x,y,u,v,_ in cv.connectedComponentsWithStats(grown)[2][1:]]
    joined=True
    while joined:
        joined=False
        for i in range(len(parts)):
            for j in range(i+1,len(parts)):
                a,b=parts[i],parts[j]
                q=(min(a[0],b[0]),min(a[1],b[1]),max(a[2],b[2]),max(a[3],b[3]))
                if max(q[2]-q[0],q[3]-q[1])<=.8*side:
                    parts[i]=q
                    del parts[j]
                    joined=True
                    break
            if joined:
                break
    out=[]
    for l,t,r,b in parts:
        size=int(min(side,max(1.35*max(r-l,b-t),.5*side)))
        def spread(first,last,end):
            if last-first<=size:
                return [int(np.clip((first+last-size)//2,0,end-size))]
            n=int(np.ceil((last-first)/(.85*size)))
            return [int(v) for v in np.linspace(max(0,first),min(end-size,last-size),n)]
        for y in spread(t,b,h):
            for x in spread(l,r,w):
                if total[y:y+size,x:x+size].any():
                    out.append((x,y,size))
    return out


class Key:
    """A finished frame other frames take their background from. The painted
    places are marked: they are a guess and prove nothing when they come out
    from behind the lettering."""
    def __init__(self,number,image,small,guess):
        self.number,self.image,self.small,self.guess=number,image,small,guess


class Motion:
    """Movement of the scene between neighbouring frames, on small pictures.
    Lettering stands still on the screen, so the movement behind it is worked
    out from the scene around it."""

    def __init__(self,w,h):
        self.w,self.h=w,h
        self.grid=np.dstack(np.meshgrid(np.arange(w,dtype=np.float32),np.arange(h,dtype=np.float32)))
        self.reach=max(9,round(.09*min(w,h)))|1

    def shut(self,mask):
        part=cv.resize(mask,(self.w,self.h),interpolation=cv.INTER_AREA)
        return cv.dilate((part>20).astype(np.uint8),np.ones((3,3),np.uint8))

    def look(self,image,mask):
        small=cv.resize(image,(self.w,self.h),interpolation=cv.INTER_AREA)
        shut=self.shut(mask)
        gray=cv.cvtColor(small,cv.COLOR_BGR2GRAY)
        if shut.any():
            gray=np.where(shut>0,soft(gray,shut)[:,:,0],gray).astype(np.uint8)
        return small,shut,gray

    def flow(self,a,b,shut):
        move=cv.DISOpticalFlow_create(cv.DISOPTICAL_FLOW_PRESET_FAST).calc(a,b,None)
        if not shut.any():
            return move
        # Close to a hole the filled place still holds the movement back.
        around=cv.dilate(shut,np.ones((15,15),np.uint8))
        apart=cv.dilate(around,np.ones((9,9),np.uint8))==0
        for x,y,w,h,_ in cv.connectedComponentsWithStats(around)[2][1:]:
            r=2*self.reach
            part=np.s_[max(0,y-r):y+h+r,max(0,x-r):x+w+r]
            hole,here,grid=around[part],move[part],self.grid[part]
            known=apart[part]
            if known.sum()<40:
                continue
            at,to=grid[known],here[known]
            step=max(1,len(at)//500)
            start=np.ascontiguousarray(at[::step]).reshape(-1,1,2)
            stop=np.ascontiguousarray((at+to)[::step],np.float32).reshape(-1,1,2)
            model,_=cv.estimateAffine2D(start,stop,method=cv.RANSAC,ransacReprojThreshold=.6,maxIters=300,confidence=.98)
            plain=np.median(to,axis=0)
            guess=np.broadcast_to(plain,here.shape).astype(np.float32)
            if model is not None and np.abs(model[:,:2]-np.eye(2)).max()<.2:
                guess=(grid@model[:,:2].T.astype(np.float32)+model[:,2].astype(np.float32))-grid
            rest=here-guess
            far=np.abs(rest).max(axis=2)>2.5
            rest=soft(rest,np.where(known&~far,0,255).astype(np.uint8)) if (known&~far).sum()>40 else np.zeros_like(rest)
            here[hole>0]=(guess+rest)[hole>0]
        return move

    def moved(self,image,shift):
        return cv.remap(image,(self.grid+shift).astype(np.float32),None,cv.INTER_LINEAR,borderMode=cv.BORDER_REPLICATE)

    def add(self,step,shift):
        """Two movements one after the other."""
        return step if shift is None else step+self.moved(shift,step)

    def wrong(self,small,other,shut,shift):
        """How far the moved picture is from this one, in every spot. A slow
        change of the light is not an error."""
        clear=(shut==0).astype(np.float32)
        gap=(small.astype(np.float32)-other)*clear[:,:,None]
        share=np.maximum(cv.blur(clear,(31,31)),1e-3)[:,:,None]
        gap-=np.clip(cv.blur(gap,(31,31))/share,-14,14)
        bad=np.maximum(0,np.abs(gap).max(axis=2)-fine(small))*clear
        bad=cv.blur(bad,(7,7))/np.maximum(cv.blur(clear,(7,7)),1e-3)
        at=self.grid+shift
        out=(at[:,:,0]<-2)|(at[:,:,1]<-2)|(at[:,:,0]>self.w+1)|(at[:,:,1]>self.h+1)
        return bad,out

    def pair(self,first,second):
        """Movement in both directions and whether a new shot begins."""
        a,b=first.result(),second.result()
        back=self.flow(b[2],a[2],b[1])
        fore=self.flow(a[2],b[2],a[1])
        both=a[1]|b[1]
        bad,_=self.wrong(b[0],self.moved(a[0],back),both,back)
        clear=both==0
        torn=clear.any() and (bad[clear].mean()>13 or (bad[clear]>20).mean()>.3)
        return back,fore,bool(torn)


class Paint:
    AHEAD=10
    BLEND=12
    SETTLE=5

    def __init__(self,w,h,fps,plan,models,budget,frames):
        self.w,self.h,self.fps,self.plan,self.models=w,h,fps,plan,models
        self.motion=Motion(max(16,plan.lw//2),max(16,plan.lh//2))
        self.k=w/plan.lw
        self.windows=tiles(plan)
        self.budget,self.frames=budget,max(1,frames)
        self.spent=0
        self.painted=self.carried=self.shots=0
        self.old=deque(maxlen=6)

    # ---- one frame -----------------------------------------------------
    def guessed(self,key,shift):
        return (self.motion.moved(key.guess,shift)>0).astype(np.uint8)

    def spots(self,mask):
        """Places to repair: full size bounds, soft edge and hole."""
        k,ky=self.w/self.plan.lw,self.h/self.plan.lh
        pad=max(6,round(.05*self.plan.lw))
        join=cv.dilate(mask,np.ones((9,9),np.uint8))
        for x,y,w,h,_ in cv.connectedComponentsWithStats(join)[2][1:]:
            l,t=max(0,x-pad),max(0,y-pad)
            r,b=min(self.plan.lw,x+w+pad),min(self.plan.lh,y+h+pad)
            L,T,R,B=int(l*k),int(t*ky),min(self.w,int(np.ceil(r*k))),min(self.h,int(np.ceil(b*ky)))
            part=cv.GaussianBlur(cv.dilate(mask[t:b,l:r],np.ones((3,3),np.uint8)),(5,5),0)
            alpha=cv.resize(part,(R-L,B-T),interpolation=cv.INTER_LINEAR).astype(np.float32)/255
            yield (L,T,R,B),alpha

    def fetch(self,key,shift,box):
        """This part of the frame taken from a finished frame."""
        L,T,R,B=box
        m=self.motion
        kx,ky=self.w/m.w,self.h/m.h
        if np.abs(shift).max()<.04:
            return key.image[T:B,L:R]
        cols=((np.arange(L,R,dtype=np.float32)+.5)/kx-.5)
        rows=((np.arange(T,B,dtype=np.float32)+.5)/ky-.5)
        at=np.dstack(np.meshgrid(cols,rows))
        move=cv.remap(shift,at,None,cv.INTER_LINEAR,borderMode=cv.BORDER_REPLICATE)
        X=np.arange(L,R,dtype=np.float32)[None,:]+move[:,:,0]*kx
        Y=np.arange(T,B,dtype=np.float32)[:,None]+move[:,:,1]*ky
        return cv.remap(key.image,X.astype(np.float32),Y.astype(np.float32),cv.INTER_CUBIC,borderMode=cv.BORDER_REPLICATE)

    def fill(self,image,mask,keys):
        """The frame with every hole filled from the given finished frames."""
        out=image.copy()
        for box,alpha in self.spots(mask):
            L,T,R,B=box
            old=image[T:B,L:R]
            size=(max(8,(R-L)//4),max(8,(B-T)//4))
            hole=(cv.resize(alpha,size,interpolation=cv.INTER_AREA)>.02).astype(np.uint8)
            small=cv.resize(old,size,interpolation=cv.INTER_AREA).astype(np.float32)
            grain=fine(small)
            total=weight=worst=None
            for key,shift,share in keys:
                if share<=0:
                    continue
                part=self.fetch(key,shift,box)
                gap=small-cv.resize(part,size,interpolation=cv.INTER_AREA)
                guess=cv.resize(self.guessed(key,shift),(self.w//4,self.h//4),interpolation=cv.INTER_NEAREST)[T//4:T//4+size[1],L//4:L//4+size[0]]
                guess=cv.resize(guess,size,interpolation=cv.INTER_NEAREST)
                shut=hole|guess
                if shut.all():
                    shut=hole
                light=np.clip(cv.blur(soft(np.clip(gap,-30,30),shut),(15,15)),-14,14)
                bad=np.maximum(0,np.abs(gap-light).max(axis=2)-grain)*(shut==0)
                clear=np.maximum(cv.blur((shut==0).astype(np.float32),(9,9)),1e-3)
                bad=soft(cv.blur(bad,(9,9))/clear,shut)[:,:,0]
                # What was really seen is better than what was painted.
                w=share/(1+(bad/7)**2)*(1-.7*cv.blur(guess.astype(np.float32),(5,5)))
                w=cv.resize(w.astype(np.float32),(R-L,B-T),interpolation=cv.INTER_LINEAR)[:,:,None]
                part=part+cv.resize(light,(R-L,B-T),interpolation=cv.INTER_LINEAR)
                total=part*w if total is None else total+part*w
                weight=w if weight is None else weight+w
                worst=bad if worst is None else np.minimum(worst,bad)
            # Nothing fits a frame which is torn by a very fast move: only
            # there the colours of its own surroundings are continued.
            if worst is None or worst.max()>14:
                plain=cv.resize(soft(small,hole),(R-L,B-T),interpolation=cv.INTER_LINEAR)
                w=np.ones((B-T,R-L,1),np.float32) if worst is None else \
                    cv.resize((.05*np.clip(worst/14-1,0,2)).astype(np.float32),(R-L,B-T),interpolation=cv.INTER_LINEAR)[:,:,None]
                total=plain*w if total is None else total+plain*w
                weight=w if weight is None else weight+w
            a=np.minimum(1,1.02*alpha)[:,:,None]
            out[T:B,L:R]=np.clip(old*(1-a)+total/np.maximum(weight,1e-6)*a+.5,0,255).astype(np.uint8)
        return out

    # ---- finished frames ------------------------------------------------
    def side(self,number):
        """Finer painting while there is time for it."""
        done=number/self.frames
        if self.spent<self.budget*(.15+.7*done):
            return 512
        return 384 if self.spent<self.budget*(.3+.8*done) else 256

    def paint(self,image,mask,number):
        out=image.copy()
        for x,y,size in self.windows:
            hole=mask[y:y+size,x:x+size]
            if not hole.any():
                continue
            X,Y=round(x*self.w/self.plan.lw),round(y*self.h/self.plan.lh)
            s=min(self.w-X,self.h-Y,round(size*self.k))
            n=self.side(number)
            part=out[Y:Y+s,X:X+s]
            shut=((cv.resize(hole,(n,n),interpolation=cv.INTER_LINEAR)>40)*255).astype(np.uint8)
            began=time.monotonic()
            new=self.models.paint(cv.resize(part,(n,n),interpolation=cv.INTER_AREA if s>=n else cv.INTER_LINEAR),shut)
            self.spent+=time.monotonic()-began
            self.painted+=1
            a=cv.resize(cv.GaussianBlur(cv.dilate(shut,np.ones((3,3),np.uint8)),(5,5),0),(s,s),interpolation=cv.INTER_LINEAR).astype(np.float32)[:,:,None]/255
            part[:]=np.clip(part*(1-a)+cv.resize(new,(s,s),interpolation=cv.INTER_CUBIC)*a+.5,0,255).astype(np.uint8)
            mask=mask.copy()
            mask[y:y+size,x:x+size]=0
        return out

    def finish(self,number,image,mask,keys,bad):
        """A new finished frame. What the older one shows well is kept, the
        rest is painted."""
        m=self.motion
        guess=np.zeros((m.h,m.w),np.uint8)
        if not mask.any():
            return Key(number,image,cv.resize(image,(m.w,m.h),interpolation=cv.INTER_AREA),guess)
        left=mask
        out=image
        if keys:
            guess=self.guessed(*keys[0][:2])&m.shut(mask)
            out=self.fill(image,mask,keys)
            doubt=cv.resize(bad.astype(np.float32),(self.plan.lw,self.plan.lh),interpolation=cv.INTER_LINEAR)
            left=np.where(cv.dilate((doubt>6).astype(np.uint8),np.ones((9,9),np.uint8))>0,mask,0).astype(np.uint8)
            if (left>0).sum()<.04*(mask>0).sum():
                self.carried+=1
                left=np.zeros_like(mask)
        if left.any():
            out=self.paint(out,left,number)
            guess|=m.shut(left)
        return Key(number,out,cv.resize(out,(m.w,m.h),interpolation=cv.INTER_AREA),guess)

    def fits(self,key,shift,seen):
        """Error of a finished frame around the holes and inside them."""
        small,shut,_=seen
        m=self.motion
        both=shut|self.guessed(key,shift)
        bad,out=m.wrong(small,m.moved(key.small,shift),both,shift)
        ring=(cv.dilate(both,np.ones((m.reach,m.reach),np.uint8))>0)&(both==0)
        level=float(np.percentile(bad[ring],85)) if ring.any() else 0.
        inside=soft(np.minimum(bad,60),both)[:,:,0] if ring.any() else bad
        inside=np.where(out,60,inside)
        lost=float(out[shut>0].mean()) if shut.any() else 0.
        return level,lost,inside

    def direct(self,key,shift,seen):
        """The same movement measured from this very frame."""
        m=self.motion
        _,shut,gray=seen
        old=cv.cvtColor(m.moved(key.small,shift),cv.COLOR_BGR2GRAY)
        rest=m.flow(np.where(shut>0,old,gray).astype(np.uint8),old,shut)
        return m.add(rest,shift)

    def known(self,seen):
        """An earlier finished frame of the same place, when the video comes
        back to it after a cut."""
        small,shut,gray=seen
        found=None
        for key in self.old:
            if np.abs(small.astype(np.int16)-key.small)[shut==0].mean()>26:
                continue
            shift=self.motion.flow(gray,cv.cvtColor(key.small,cv.COLOR_BGR2GRAY),shut)
            level,lost,inside=self.fits(key,shift,seen)
            if level<6 and lost<.03 and (found is None or level<found[2]):
                found=key,shift,level,inside
        return found

    # ---- whole clip ------------------------------------------------------
    def run(self,source,sink):
        """Read all frames, write them without the added graphics."""
        crew=ThreadPoolExecutor(3)
        ready=deque()
        ahead=deque()
        state={'key':None,'shift':None,'run':0}
        waiting=[]
        count=0

        def send(left):
            while len(ready)>left:
                sink(ready.popleft().result())

        def give(items,last,ahead_key):
            """Finish frames. Those before a new finished frame turn into it
            gradually, so a change of the background is not noticed."""
            shifts={}
            if ahead_key is not None:
                shift=np.zeros((self.motion.h,self.motion.w,2),np.float32)
                for i in range(len(items)-1,-1,-1):
                    shift=self.motion.add(items[i]['next'],shift)
                    shifts[i]=shift
            for i,item in enumerate(items):
                keys=[]
                share=(i+1)/(len(items)+1) if last is not None else 1.
                if last is not None and item['shift'] is not None:
                    keys.append((last,item['shift'],1-share if ahead_key is not None else 1.))
                if ahead_key is not None:
                    keys.append((ahead_key,shifts[i],share))
                if item['mask'].any():
                    ready.append(crew.submit(self.fill,item['image'],item['mask'],keys))
                else:
                    ready.append(crew.submit(lambda image:image,item['image']))

        def step(item):
            """Decide where the background of this frame comes from."""
            nonlocal waiting
            back,_,torn=item['pair'].result() if item['pair'] else (None,None,True)
            seen=item['seen'].result()
            if torn:
                give(waiting,state['key'],None)
                waiting=[]
                if state['key'] is not None:
                    self.old.append(state['key'])
                state.update(key=None,shift=None,run=0)
                self.shots+=1
            state['run']+=1
            key=state['key']
            if key is not None:
                state['shift']=item['shift']=self.motion.add(back,state['shift'])
            new=None
            if key is None:
                item['shift']=None
                if not item['mask'].any():
                    new=self.finish(item['number'],item['image'],item['mask'],[],None)
                elif state['run']>=self.SETTLE:
                    met=self.known(seen)
                    new=self.finish(item['number'],item['image'],item['mask'],[(met[0],met[1],1.)] if met else [],met[3] if met else None)
            elif not item['mask'].any():
                # The scene itself is visible: the best background there is.
                if item['number']-key.number>=4:
                    new=self.finish(item['number'],item['image'],item['mask'],[],None)
            else:
                level,lost,inside=self.fits(key,item['shift'],seen)
                late=self.spent/max(self.budget*(.1+item['number']/self.frames),1e-3)
                limit=min(16,5*max(1,late))
                if level>.5*limit:
                    # Small errors of many moves add up: compare directly.
                    shift=self.direct(key,item['shift'],seen)
                    better=self.fits(key,shift,seen)
                    if better[0]<.9*level:
                        state['shift']=item['shift']=shift
                        level,lost,inside=better
                if (level>limit or lost>.02*max(1,late)) and item['number']-key.number>=4*max(1,late):
                    new=self.finish(item['number'],item['image'],item['mask'],[(key,item['shift'],1.)],inside)
            if new is not None:
                give(waiting,key,new)
                waiting=[]
                state.update(key=new,shift=np.zeros((self.motion.h,self.motion.w,2),np.float32))
                ready.append(crew.submit(lambda image:image,new.image))
                return
            waiting.append(item)
            if key is not None and len(waiting)>self.BLEND:
                give(waiting[:1],key,None)
                waiting=waiting[1:]

        try:
            last=None
            for image in source:
                mask=self.plan.at(count/self.fps)
                item={'number':count,'image':image,'mask':mask,'pair':None,'next':None,'shift':None}
                item['seen']=crew.submit(self.motion.look,image,mask)
                if last is not None:
                    item['pair']=crew.submit(self.motion.pair,last['seen'],item['seen'])
                    last['after']=item
                ahead.append(item)
                last=item
                count+=1
                if len(ahead)>self.AHEAD:
                    self.turn(ahead,step)
                send(3*self.AHEAD)
            while ahead:
                self.turn(ahead,step)
            give(waiting,state['key'],None)
            send(0)
        finally:
            crew.shutdown(wait=True,cancel_futures=True)
        return count

    @staticmethod
    def turn(ahead,step):
        item=ahead.popleft()
        after=item.pop('after',None)
        if after is not None:
            item['next']=after['pair'].result()[1]
        step(item)
