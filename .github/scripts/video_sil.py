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

SIDE=512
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
        """The picture (SIDE x SIDE, BGR) with the hole painted over."""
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

    def __init__(self,w,h,length,limit=240):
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

    def pick(self,found,zone,force=0):
        """Lines which belong to the measured text, with room for the outline
        and for an emoji next to the line."""
        l,t,r,b,T,B=zone
        out=[]
        for x0,y0,x1,y1 in found:
            h=y1-y0
            if not t-.35*(b-t)<(y0+y1)/2<b+.35*(b-t) or x1<l-.1*self.lw or x0>r+.1*self.lw or h>1.3*(b-t)+8:
                continue
            x1=max(x1,min(r,x1+1.7*h))
            x0=min(x0,max(l,x0-1.7*h))
            g=(.1+.12*force)*h+2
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
        if same>=.6 and shown.mean()>=.6:
            # The text never leaves the screen; the detector missed it at times.
            steady=((often>=.2)*255).astype(np.uint8)
            return [steady]*len(lines)
        out=[]
        for i in range(len(lines)):
            near=range(max(0,i-2),min(len(lines),i+3))
            m=np.zeros((self.lh,self.lw),np.uint8)
            if shown[near.start:near.stop].any():
                for j in near:
                    m|=one[j]
                if same>=.6:
                    m[core]=255
            out.append(m)
        return out

    def at(self,seconds):
        if self.until is not None and seconds>=self.until:
            return np.zeros_like(self.always)
        if not self.masks:
            return self.always
        return self.masks[min(len(self.masks)-1,max(0,int(round(seconds*self.rate))))]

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

    def between(self,first,last):
        total=self.at(first).copy()
        for i in range(int(first*self.rate),int(last*self.rate)+2):
            total|=self.at(min(last,max(first,i/self.rate)))
        return total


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
            found=plan.pick([(l,t+T,r,b+T) for l,t,r,b in models.lines(part)],zone) if B-T>=8 else []
            if not found:
                out.append(None)
                continue
            area=np.zeros((plan.lh,plan.lw),np.uint8)
            for box in found:
                plan.put(area,box)
            hat=np.maximum(cv.morphologyEx(part,cv.MORPH_TOPHAT,kernel).max(axis=2),cv.morphologyEx(part,cv.MORPH_BLACKHAT,kernel).max(axis=2))
            strokes=cv.dilate(((hat>70)&(area[T:B]>0)).astype(np.uint8),np.ones((3,3),np.uint8))>0
            out.append((area[T:B]>0,strokes,found))
    def same(a,b):
        return (a[0]&b[0]).sum()>=.72*(a[0]|b[0]).sum() and (a[1]&b[1]).sum()>=.4*(a[1]|b[1]).sum()
    result=[]
    for out in rows:
        shown=[s for s in out if s]
        if len(shown)<3:
            result.append(None)
            continue
        texts=1+sum(not same(a,b) for a,b in zip(shown,shown[1:]))
        share=max(sum(same(a,b) for b in shown) for a in shown)/len(shown)
        q=np.array([box for s in shown for box in s[2]])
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
    """A painted frame, one entry per window."""
    def __init__(self,number,scene,views):
        self.number,self.scene,self.views=number,scene,views


class Paint:
    HOP=8

    def __init__(self,w,h,fps,plan,models,budget,frames):
        self.w,self.h,self.fps,self.plan,self.models=w,h,fps,plan,models
        self.k=w/plan.lw
        self.windows=[]
        for x,y,size in tiles(plan):
            s=min(min(w,h),round(size*self.k))
            self.windows.append((min(w-s,round(x*self.k)),min(h-s,round(y*self.k)),s,(x,y,size)))
        self.budget,self.frames=budget,max(1,frames)
        self.spent=0
        self.painted=self.carried=0
        self.thumb=None
        self.scene=0

    def crop(self,image,window):
        x,y,s,_=window
        return cv.resize(image[y:y+s,x:x+s],(SIDE,SIDE),interpolation=cv.INTER_AREA if s>=SIDE else cv.INTER_LINEAR)

    @staticmethod
    def hole(mask,window):
        x,y,size=window[3]
        return ((cv.resize(mask[y:y+size,x:x+size],(SIDE,SIDE),interpolation=cv.INTER_LINEAR)>100)*255).astype(np.uint8)

    @staticmethod
    def gray(image):
        return cv.cvtColor(cv.resize(image,(SIDE//2,SIDE//2),interpolation=cv.INTER_AREA),cv.COLOR_BGR2GRAY)

    def cut(self,image):
        """Whether a new shot begins with this frame."""
        small=cv.resize(image,(48,48),interpolation=cv.INTER_AREA).astype(np.int16)
        old,self.thumb=self.thumb,small
        if old is None:
            return False
        change=np.abs(small-old).max(axis=2)
        return change.mean()>22 and (change>18).mean()>.45

    def follow(self,image,hole,view):
        """The painted view moved to this frame: the picture, its error near
        the hole and the error in every spot."""
        old,_,old_gray=view
        half=(SIDE//2,SIDE//2)
        shut=cv.dilate(cv.resize(hole,half,interpolation=cv.INTER_NEAREST),np.ones((5,5),np.uint8))
        filled=image.copy()
        cv.copyTo(old,hole,filled)
        gray=self.gray(filled)
        clear=shut==0
        near=cv.dilate(shut,np.ones((41,41),np.uint8))>0
        ring=near&clear
        if not ring.any():
            ring=clear
        if not ring.any():
            return old,0,None
        gap=np.abs(gray.astype(np.int16)-old_gray)[ring]
        if np.percentile(gap,95)<5:
            moved=old
        else:
            move=cv.DISOpticalFlow_create(cv.DISOPTICAL_FLOW_PRESET_FAST).calc(gray,old_gray,None)
            move=soft(move,shut)
            # Only the surroundings know the motion, so ease what they say.
            move=cv.resize(cv.blur(move,(5,5)),(SIDE,SIDE),interpolation=cv.INTER_LINEAR)*2
            grid=np.dstack(np.meshgrid(np.arange(SIDE,dtype=np.float32),np.arange(SIDE,dtype=np.float32)))
            moved=cv.remap(old,(grid+move).astype(np.float32),None,cv.INTER_LINEAR,borderMode=cv.BORDER_REPLICATE)
        small=cv.resize(moved,half,interpolation=cv.INTER_AREA).astype(np.float32)
        gap=cv.resize(image,half,interpolation=cv.INTER_AREA).astype(np.float32)-small
        wrong=cv.blur(np.abs(gap).max(axis=2)*clear,(9,9))/np.maximum(cv.blur(clear.astype(np.float32),(9,9)),1e-3)
        error=float(np.percentile(wrong[ring],80))
        # The light may differ a little between the two frames.
        trust=clear&(wrong<24)
        if trust.sum()>50:
            light=cv.blur(soft(np.clip(gap,-40,40),np.where(trust,0,255).astype(np.uint8)),(9,9))
            moved=np.clip(moved+cv.resize(light,(SIDE,SIDE),interpolation=cv.INTER_LINEAR)+.5,0,255).astype(np.uint8)
        return moved,error,soft(wrong,shut)[:,:,0]

    def key(self,number,image,last,span):
        """Paint this frame, or carry the previous painting over to it."""
        first,after=span
        mask=self.plan.between(max(0,first/self.fps),after/self.fps)
        views=[]
        image=image.copy()
        for i,window in enumerate(self.windows):
            src,hole=self.crop(image,window),self.hole(mask,window)
            view=None
            if not hole.any():
                views.append((src,0,self.gray(src)))
                continue
            old=last.views[i] if last is not None and last.scene==self.scene else None
            if old is not None:
                moved,error,_=self.follow(src,hole,old)
                late=self.spent>self.budget*(number/self.frames+.12)
                if error<(16 if late else 5) and old[1]<(400 if late else 40):
                    view=self.mix(src,moved,hole)
                    # Small errors add up until the scene is painted anew.
                    age=old[1]+1+error
                    self.carried+=1
                elif late and self.spent>self.budget:
                    view,age=self.mix(src,moved,hole),old[1]
                    self.carried+=1
            if view is None:
                began=time.monotonic()
                new=self.models.paint(src,cv.dilate(hole,np.ones((3,3),np.uint8)))
                self.spent+=time.monotonic()-began
                self.painted+=1
                view,age=self.mix(src,new,hole),0
            views.append((view,age,self.gray(view)))
            # Windows may overlap: the next one continues what is painted.
            if len(self.windows)>1:
                self.lay(image,window,view,hole)
        return Key(number,self.scene,views)

    @staticmethod
    def mix(below,above,hole):
        a=cv.GaussianBlur(hole,(5,5),0).astype(np.float32)[:,:,None]/255
        return np.clip(below*(1-a)+above*a+.5,0,255).astype(np.uint8)

    def lay(self,image,window,view,hole):
        x,y,s,_=window
        part=image[y:y+s,x:x+s]
        l,t,u,v=cv.boundingRect(hole)
        k=s/SIDE
        l,t,r,b=max(0,int((l-3)*k)),max(0,int((t-3)*k)),min(s,int((l+u+3)*k)+1),min(s,int((t+v+3)*k)+1)
        big=cv.resize(view,(s,s),interpolation=cv.INTER_CUBIC)[t:b,l:r]
        a=cv.resize(cv.GaussianBlur(hole,(5,5),0),(s,s),interpolation=cv.INTER_LINEAR)[t:b,l:r].astype(np.float32)[:,:,None]/255
        part[t:b,l:r]=np.clip(part[t:b,l:r]*(1-a)+big*a+.5,0,255).astype(np.uint8)

    def frame(self,number,image,keys):
        """One finished frame. The nearest painted frames before and after it
        fade into each other, so no change of the background is visible."""
        mask=self.plan.at(number/self.fps)
        if not mask.any():
            return image
        out=image.copy()
        for i,window in enumerate(self.windows):
            hole=self.hole(mask,window)
            if not hole.any():
                continue
            src=self.crop(out,window)
            total=weight=None
            for key,share in keys:
                if share<=0:
                    continue
                moved,error,wrong=self.follow(src,hole,key.views[i])
                part=share/(1+(error/6)**2)
                w=np.full((SIDE,SIDE,1),part,np.float32) if wrong is None else \
                    cv.resize(part/(1+(wrong/10)**2),(SIDE,SIDE),interpolation=cv.INTER_LINEAR)[:,:,None]
                total=moved*w if total is None else total+moved*w
                weight=w if weight is None else weight+w
            if total is not None:
                self.lay(out,window,np.clip(total/np.maximum(weight,1e-6)+.5,0,255).astype(np.uint8),hole)
        return out

    def run(self,source,sink):
        """Read all frames, write them without the added graphics."""
        crew=ThreadPoolExecutor(3)
        ready=deque()
        waiting=[]
        last=None
        count=0
        def send(left):
            while len(ready)>left:
                sink(ready.popleft().result())
        def flush(key):
            """Frames between the last painted frame and this one."""
            for number,image in waiting:
                keys=[(last,1.)]
                if key is not None and key.scene==last.scene:
                    share=(number-last.number)/(key.number-last.number)
                    keys=[(last,1-share),(key,share)]
                ready.append(crew.submit(self.frame,number,image,keys))
            waiting.clear()
        try:
            for image in source:
                fresh=self.cut(image)
                if fresh:
                    self.scene+=1
                if last is None or fresh or count-last.number>=self.HOP:
                    start=count if last is None or fresh else last.number
                    key=self.key(count,image,last,(start,count+self.HOP))
                    if last is not None:
                        flush(key)
                    last=key
                waiting.append((count,image))
                count+=1
                send(2*self.HOP)
            if last is not None:
                flush(None)
            send(0)
        finally:
            crew.shutdown(wait=True,cancel_futures=True)
        return count
