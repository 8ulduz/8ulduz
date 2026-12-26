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
    path=os.path.expanduser(path)
    return path if path and all(os.path.isfile(os.path.join(path,f)) for f in FILES) else None


class Models:
    SHAPES=((256,512),(384,384),(512,512),(128,256),(192,192),(256,256))
    # For one frame at a time, about 20000 points each. Every other shape has
    # to be compiled first, that takes as long as a hundred paintings.
    SMALL=((64,320),(80,256),(96,208),(112,176),(144,144),(176,112),(208,96),(256,80))

    def __init__(self,path,threads=4):
        import onnxruntime as ort
        opt=ort.SessionOptions()
        opt.intra_op_num_threads=threads
        opt.log_severity_level=3
        opt.add_session_config_entry('session.intra_op.allow_spinning','0')
        self.path,self.opt,self.ort,self.threads=path,opt,ort,threads
        self.det=self.open('det.onnx')
        self.crew=ThreadPoolExecutor(1)
        self.nets={}
        try:
            import openvino
            self.core=openvino.Core()
            self.core.set_property({'CACHE_DIR':os.path.join(path,'ov')})
        except Exception: # the slower runtime gives the same picture
            self.core=None

    def open(self,name):
        return self.ort.InferenceSession(os.path.join(self.path,name),self.opt,providers=['CPUExecutionProvider'])

    def lines(self,image):
        """Boxes (l,t,r,b) of the text lines in a reduced picture."""
        h,w=image.shape[:2]
        H,W=max(32,round(h/32)*32),max(32,round(w/32)*32)
        x=cv.resize(image,(W,H)).astype(np.float32).transpose(2,0,1)[None]/127.5-1
        prob=self.det.run(None,{self.det.get_inputs()[0].name:x})[0][0,0]
        return boxes(prob,w/W,h/H)

    def build(self,shape):
        if self.core is None:
            net=self.open('lama.onnx')
            names=[i.name for i in net.get_inputs()]
            return lambda a,b:net.run(None,dict(zip(names,(a,b))))[0][0]
        model=self.core.read_model(os.path.join(self.path,'lama.onnx'))
        model.reshape({0:[1,3,*shape],1:[1,1,*shape]})
        net=self.core.compile_model(model,'CPU',{'PERFORMANCE_HINT':'LATENCY','INFERENCE_NUM_THREADS':self.threads})
        return lambda a,b:net([a,b])[0][0]

    def warm(self,shapes):
        """Get the painter ready while the clip is still being read."""
        for shape in shapes:
            shape=tuple(shape)
            if shape not in self.nets:
                same=self.nets.get('all') if self.core is None else None
                self.nets[shape]=same or self.crew.submit(self.build,shape)
                if self.core is None:
                    self.nets['all']=self.nets[shape]

    def paint(self,image,hole):
        """The picture (BGR, one of SHAPES) with the hole painted over."""
        shape=image.shape[:2]
        self.warm([shape])
        rgb=np.ascontiguousarray(image[:,:,::-1].transpose(2,0,1)[None]).astype(np.float32)/255
        out=self.nets[shape].result()(rgb,(hole>0).astype(np.float32)[None,None])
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
    return .35*most(cv.morphologyEx(np.asarray(image,np.float32),cv.MORPH_GRADIENT,k))


def most(image):
    """The largest of the three channels."""
    b,g,r=cv.split(image)
    return cv.max(cv.max(b,g),r)


def soft(image,hole):
    """Continue the visible values smoothly into the hole."""
    levels=[]
    x,known=np.array(image,np.float32,order='C'),(np.asarray(hole)==0).astype(np.uint8)
    while min(known.shape)>3 and not known.all():
        levels.append((x,known))
        size=((known.shape[1]+1)//2,(known.shape[0]+1)//2)
        # Unknown spots count as nothing, then the share of known ones is
        # divided out.
        part=cv.resize(known.astype(np.float32),size,interpolation=cv.INTER_AREA)
        x=cv.resize(cv.copyTo(x,known),size,interpolation=cv.INTER_AREA)
        share=1/np.maximum(part,1e-4)
        x=x*(share if x.ndim==2 else share[:,:,None])
        known=(part>1e-3).astype(np.uint8)
    if not known.all():
        x[known==0]=x[known>0].mean(axis=0) if known.any() else 0
    for old,known in reversed(levels):
        x=cv.resize(x,(known.shape[1],known.shape[0]),interpolation=cv.INTER_LINEAR)
        x=cv.copyTo(old,known,x)
        for _ in range(3):
            x=cv.copyTo(old,known,cv.blur(x,(3,3)))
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
        # Marks known stroke by stroke: the scene between the strokes stays.
        self.scale=self.lw/w
        self.strokes=np.zeros((self.lh,self.lw),np.uint8)
        # The part of the source which is shown: x, y, width, height.
        self.window=None
        self.moving=False
        # A line of the source would lose only a part of its length.
        self.half=False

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

    def pick(self,found,zone,force=0,room=True,image=None):
        """Lines which belong to the measured text, with room for the outline
        and for an emoji next to the line."""
        l,t,r,b,T,B=zone
        out=[]
        for x0,y0,x1,y1 in found:
            h=y1-y0
            if not t-.35*(b-t)<(y0+y1)/2<b+.35*(b-t) or x1<l-.1*self.lw or x0>r+.1*self.lw or h>1.3*(b-t)+8:
                continue
            plate=panel(image,(x0,y0,x1,y1)) if image is not None else None
            if room:
                x1=max(x1,min(r,x1+1.7*h))
                x0=min(x0,max(l,x0-1.7*h))
            # The outline and the shadow of the letters go as well.
            g,v=(.16+.12*force)*h+3,(.26+.12*force)*h+4
            q=(max(0,x0-g),max(0,y0-v),min(self.lw,x1+g),min(self.lh,y1+v))
            if plate:
                q=(min(q[0],plate[0]),min(q[1],plate[1]),max(q[2],plate[2]),max(q[3],plate[3]))
            out.append(q)
        return out

    def text(self,lines):
        """Masks of one measured text from the lines seen in the scan."""
        turn=changing(lines)
        if turn:
            lines=centred(lines,self.lw)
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
        kernel=np.ones((3,3),np.uint8)
        same=np.mean([(core&(m>0)).sum()>=.6*(core|(m>0)).sum() for m,ok in zip(one,shown) if ok])
        if turn:
            # Captions in turn share only their middle. They are not one text
            # which stays: each of them is taken away in its own place.
            same=0.
        if same>=.6 and shown.mean()>=.85:
            # The text never leaves the screen; the detector missed it at times.
            steady=((often>=.2)*255).astype(np.uint8)
            return [steady]*len(lines)
        if same>=.6:
            # A pattern of the scene elsewhere in the box is not this text.
            for i,m in enumerate(one):
                n,parts=cv.connectedComponents(cv.dilate(m,kernel))
                for j in range(1,n):
                    if core[parts==j].mean()<.3:
                        m[parts==j]=0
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
            out.append(m)
        if same>=.6:
            # The same text in the same place was there all the time. A white
            # name over a bright scene is not found in every look, and a look
            # taken for an empty one would carry the letters on as background.
            place=np.nonzero(shown)[0]
            near=max(1,round(self.rate/2))
            first=0 if place[0]<=near else place[0]
            last=len(lines)-1 if place[-1]>=len(lines)-1-near else place[-1]
            for i in range(first,last+1):
                out[i][core]=255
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
    crop='crop={2}:{3}:{0}:{1}:exact=1,'.format(*plan.window) if plan.window else ''
    proc=subprocess.Popen(['ffmpeg','-nostdin','-loglevel','error','-threads','3','-i',file,*cut,'-an','-vf',
        f'fps={plan.rate:.5f},{crop}scale={plan.lw}:{plan.lh}:flags=area','-pix_fmt','bgr24','-f','rawvideo','pipe:1'],stdout=subprocess.PIPE)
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


class Still:
    """Edges which stay in the same place while the scene behind them moves:
    the sign beside a name, a line or a frame around the lettering."""

    def __init__(self,plan):
        self.x,self.y,self.all=[np.zeros((plan.lh,plan.lw),np.float32) for _ in range(3)]
        self.count=0

    def look(self,image):
        gray=cv.GaussianBlur(cv.cvtColor(image,cv.COLOR_BGR2GRAY),(3,3),0).astype(np.float32)
        x,y=cv.Sobel(gray,cv.CV_32F,1,0),cv.Sobel(gray,cv.CV_32F,0,1)
        self.x+=x
        self.y+=y
        self.all+=cv.magnitude(x,y)
        self.count+=1

    def beside(self,base):
        """Still drawings which touch the lettering. Half of a sign left
        beside a hole would be repeated by the painter all over it."""
        extra=np.zeros_like(base)
        if self.count<8 or not base.any():
            return extra
        mean=cv.magnitude(self.x,self.y)
        still=(mean>40*self.count)&(mean>.8*self.all)
        # In a clip without movement every edge is still. Nothing to tell.
        if (still&(cv.dilate(base,np.ones((25,25),np.uint8))==0)).mean()>.02:
            return extra
        h,w=base.shape
        n,parts,box,_=cv.connectedComponentsWithStats(cv.dilate(((still&(base==0))*255).astype(np.uint8),np.ones((5,5),np.uint8)))
        near=cv.dilate(base,np.ones((19,19),np.uint8))>0
        for i in range(1,n):
            u,v=box[i][2:4]
            part=parts==i
            if u<=.35*w and v<=.25*h and (part&near).any():
                points=np.argwhere(part)[:,::-1].astype(np.int32)
                cv.fillConvexPoly(extra,cv.convexHull(points.reshape(-1,1,2)),255)
        return cv.dilate(extra,np.ones((3,3),np.uint8))


class Strokes:
    """The strokes of a mark which stays in its place, from the average and
    the change of every spot over the clip. The scene averages out to a smooth
    picture, the mark stays sharp and changes less than what is around it. The
    footage between the letters and inside a ring is real and is kept."""

    def __init__(self,plan):
        self.plan=plan
        self.sum=np.zeros((plan.lh,plan.lw,3),np.float32)
        self.square=np.zeros((plan.lh,plan.lw),np.float32)
        self.gray=np.zeros((plan.lh,plan.lw),np.float32)
        self.count=0
        self.looks=[]

    def look(self,image):
        cv.accumulate(image,self.sum)
        gray=cv.cvtColor(image,cv.COLOR_BGR2GRAY)
        cv.accumulate(gray,self.gray)
        cv.accumulateSquare(gray,self.square)
        self.looks.append(gray)
        self.count+=1

    def plate(self,box,unsure=True):
        """Whether the place really has a background of its own. The scene is
        seen moving through lettering without one, and painting its whole
        place anew would only leave a patch there. A calm scene or too few
        looks cannot tell."""
        plan=self.plan
        if self.count<8:
            return unsure
        size=min(plan.lw,plan.lh)
        l,t,r,b=plan.rect(box)
        g=max(4,round(.05*size))
        L,T,R,B=max(0,l-g),max(0,t-g),min(plan.lw,r+g),min(plan.lh,b+g)
        part=np.s_[T:B,L:R]
        every=np.sqrt(np.maximum(0,self.square/self.count-(self.gray/self.count)**2))
        change=every[part]
        inside=np.zeros(change.shape,bool)
        inside[t-T:b-T,l-L:r-L]=True
        around=~inside
        if not inside.any() or around.sum()<40:
            return unsure
        if np.median(change[around])<9:
            # The plate may be larger than its text. Then the rest still moves.
            return True if np.median(every)>=9 else unsure
        return float(np.median(change[inside]))<.6*float(np.median(change[around]))

    def steady(self,mask):
        """Whether these strokes are there all the time. The average of many
        texts shown in turn looks like strokes too, but no frame has them."""
        x,y,w,h=cv.boundingRect(mask)
        if not w or not self.looks:
            return False
        g=round(.07*min(mask.shape))
        part=np.s_[max(0,y-g):y+h+g,max(0,x-g):x+w+g]
        on=mask[part]>0
        near=(cv.dilate(on.astype(np.uint8),np.ones((5,5),np.uint8))>0)&~on
        core=cv.erode(on.astype(np.uint8),np.ones((3,3),np.uint8))>0
        core=core if core.sum()>=20 else on
        n,label=cv.connectedComponents(on.astype(np.uint8))
        usual=self.gray[part]/self.count
        parts=[]
        for i in range(1,n):
            a=core&(label==i)
            b=near&(cv.dilate((label==i).astype(np.uint8),np.ones((5,5),np.uint8))>0)
            if a.sum()>=6 and b.sum()>=6:
                parts.append((a,b,usual[a].mean()-usual[b].mean()))
        if not parts:
            return True
        good=[]
        for look in self.looks:
            v=look[part].astype(np.float32)
            size=[a.sum() for a,_,_ in parts]
            hit=[(v[a].mean()-v[b].mean())*(1 if d>0 else -1)>.4*abs(d) for a,b,d in parts]
            good.append(np.average(hit,weights=size))
        return float(np.mean(np.array(good)>=.6))>=.7

    def find(self,box):
        """Mask of the strokes in this box, or None when they cannot be told
        from the scene: the whole box is taken away then."""
        plan=self.plan
        size=min(plan.lw,plan.lh)
        if self.count<12:
            return None
        l,t,r,b=plan.rect(box,round(.012*size))
        g=round(.07*size)
        L,T,R,B=max(0,l-g),max(0,t-g),min(plan.lw,r+g),min(plan.lh,b+g)
        part=np.s_[T:B,L:R]
        mean=self.sum[part]/self.count
        change=np.sqrt(np.maximum(0,self.square[part]/self.count-(self.gray[part]/self.count)**2))
        inside=np.zeros(mean.shape[:2],bool)
        inside[t-T:b-T,l-L:r-L]=True
        around=np.zeros_like(inside)
        around[max(0,t-T-g//3):b-T+g//3,max(0,l-L-g//3):r-L+g//3]=True
        around&=~inside
        if not around.any():
            return None
        still=soft(change,inside.astype(np.uint8))
        # Without movement behind it a mark is not told from a thing there.
        if np.median(still[inside])<9 or np.median(change[around])<9:
            return None
        k=round(.07*size)|1
        kernel=cv.getStructuringElement(cv.MORPH_ELLIPSE,(k,k))
        hats=[most(cv.morphologyEx(mean,op,kernel)) for op in (cv.MORPH_TOPHAT,cv.MORPH_BLACKHAT)]
        strong=[(np.percentile(hat[inside],97),np.percentile(hat[~inside],90)) for hat in hats]
        main=max(range(2),key=lambda i:strong[i][0]-strong[i][1])
        top,noise=strong[main]
        if top<max(18,2.5*noise):
            return None
        found=hats[main]>max(6,.25*top)
        # A part of another colour stays as still as the letters do.
        apart=most(cv.absdiff(mean,soft(mean,inside.astype(np.uint8)).astype(np.float32)))
        found|=(change<.35*still)&(apart>max(8,.2*top))
        # A corner of a letter may lie outside the measured box.
        found&=inside|(change<.7*still)
        label=cv.connectedComponents(found.astype(np.uint8))[1]
        found&=np.isin(label,np.unique(label[inside&found]))
        # The colour of a letter runs about two pixels of the clip over its edge.
        n=2*max(1,round(1.6*plan.scale))+1
        mask=cv.dilate(found.astype(np.uint8),np.ones((n,n),np.uint8))
        # A solid badge has nothing between its strokes.
        if not .02<mask[inside].mean()<.8:
            return None
        out=np.zeros((plan.lh,plan.lw),np.uint8)
        out[part]=mask*255
        return out


class Border:
    """A thin frame which the source draws around its picture. It stays in
    place, runs close to both sides and meets a line above or below. A pole or
    a door of the scene does not do all of that. Every frame is closed with
    the pixels right beside the line, nothing has to be painted."""
    BAND=.08

    def __init__(self,w,h,frames):
        self.w,self.h,self.lines,self.corners=w,h,[],[]
        if len(frames)<6 or min(w,h)<120:
            return
        mean=np.zeros((h,w,3),np.float32)
        for frame in frames:
            cv.accumulate(frame,mean)
        mean/=len(frames)
        k=2*max(5,round(.008*min(w,h)))+1
        across=self.thin(mean,np.ones((1,k),np.uint8))
        down=self.thin(mean,np.ones((k,1),np.uint8))
        left,right=self.pair(across[round(.2*h):round(.7*h)].mean(axis=0),k)
        top,low=self.pair(down[:,round(.2*w):round(.8*w)].mean(axis=1),k)
        if not (left and right and (top or low)) or abs(left[0]-(w-right[1]))>max(3,.012*w):
            return
        # The frame is as far from the top as it is from the sides.
        near=.05*w+left[0]
        if not any((top and top[0]<near,low and h-low[1]<near)):
            return
        t,b=top[0] if top else 0,low[1] if low else h
        # The lines may be round where they meet. A corner is closed as one
        # piece: a straight line closed across the curve would smear it.
        size=round(.05*w)
        curve=self.thin(mean,cv.getStructuringElement(cv.MORPH_ELLIPSE,(k,k)),4).astype(np.uint8)
        curve=cv.dilate(curve,np.ones((7,7),np.uint8))
        for line in filter(None,(top,low)):
            for side in (left,right):
                x,y=side[0] if side is left else side[1]-size,line[0] if line is top else line[1]-size
                L,T,R,B=max(0,x-4),max(0,y-4),min(w,x+size+4),min(h,y+size+4)
                hole=curve[T:B,L:R].copy()
                if hole.mean()>.75:
                    # The curve cannot be told from the scene here. Whatever
                    # its radius is, it lies in the outer part of the corner.
                    m,n=np.ogrid[T:B,L:R]
                    m=m-y if line is top else y+size-1-m
                    n=n-x if side is left else x+size-1-n
                    hole=((m+n<=1.3*size)&(m>=0)&(n>=0)).astype(np.uint8)
                # Both lines go on past the corner. No bit of them may stay
                # uncovered, its colour would run into the hole.
                hole[line[0]-T:line[1]-T,slice(x-L,None) if side is left else slice(0,x+size-L)]=1
                hole[slice(y-T,None) if line is top else slice(0,y+size-T),side[0]-L:side[1]-L]=1
                self.corners.append((L,T,hole))
        self.lines=[(a,t+(size if top else 0),z,b-(size if low else 0),True) for a,z in (left,right)]
        self.lines+=[(left[0]+size,a,right[1]-size,z,False) for a,z in filter(None,(top,low))]

    @staticmethod
    def thin(mean,kernel,limit=8):
        # Without a margin the space left between a line and the edge of the
        # picture would pass for a line too.
        n=max(kernel.shape)
        wide=cv.copyMakeBorder(mean,n,n,n,n,cv.BORDER_REPLICATE)
        hat=cv.max(cv.morphologyEx(wide,cv.MORPH_TOPHAT,kernel),cv.morphologyEx(wide,cv.MORPH_BLACKHAT,kernel))
        return most(hat)[n:-n,n:-n]>limit

    def pair(self,share,k):
        """The line nearest to each end, as (first,last+1), or None."""
        n=len(share)
        found=[]
        for flip in (False,True):
            line=share[::-1] if flip else share
            at=np.flatnonzero(line[:round(self.BAND*n)]>=.75)
            if not len(at):
                found.append(None)
                continue
            a=z=int(at[0])
            while a>0 and line[a-1]>.5:
                a-=1
            while z<n-1 and line[z+1]>.5:
                z+=1
            if z-a>=k-2:
                found.append(None)
                continue
            # The colour of a line is compressed coarser and reaches further.
            pad=max(1,k//6)
            a,z=max(0,a-pad),min(n,z+1+pad)
            found.append((n-z,n-a) if flip else (a,z))
        return found

    def clear(self,image,keep=()):
        if not self.lines:
            return image
        out=image.copy()
        for l,t,r,b,tall in self.lines:
            size=r-l if tall else b-t
            a,z=(l,r) if tall else (t,b)
            n=self.w if tall else self.h
            side=[(lambda i:out[t:b,i] if tall else out[i,l:r])(i).astype(np.float32) for i in (a-1 if a>0 else z,z if z<n else a-1)]
            for i in range(size):
                part=(i+1)/(size+1)
                line=side[0]*(1-part)+side[1]*part+.5
                if tall:
                    out[t:b,a+i]=line
                else:
                    out[a+i,l:r]=line
        for x,y,hole in self.corners:
            m,n=hole.shape
            out[y:y+m,x:x+n]=np.clip(soft(image[y:y+m,x:x+n],hole)+.5,0,255).astype(np.uint8)
        for l,t,r,b in keep:
            out[t:b,l:r]=image[t:b,l:r]
        return out


def whole(plan,box,layer,still):
    """The measured box together with the name and the drawing beside it."""
    base=np.zeros((plan.lh,plan.lw),np.uint8)
    plan.put(base,plan.rect(box,2))
    if layer:
        base[sum((m>0).astype(np.uint16) for m in layer)>=.6*len(layer)]=255
    base|=still.beside(base)
    x,y,w,h=cv.boundingRect(base)
    if w*h>4*box[2]*box[3]*plan.lw*plan.lh:
        return box
    return [x/plan.lw,y/plan.lh,w/plan.lw,h/plan.lh]


def panel(image,box):
    """The even plate a line is written on, or the line itself. Letters taken
    off a yellow plate would leave the empty plate in the picture."""
    H,W=image.shape[:2]
    l,t,r,b=[int(round(v)) for v in box]
    l,t,r,b=max(1,l),max(1,t),min(W-1,r),min(H-1,b)
    tall=b-t
    if tall<6 or r-l<6:
        return box
    L,T,R,B=max(0,int(l-1.2*tall)),max(0,int(t-.9*tall)),min(W,int(r+1.2*tall)),min(H,int(b+.9*tall))
    part=image[T:B,L:R].astype(np.int16)
    ring=np.zeros(part.shape[:2],bool)
    ring[t-T:b-T,l-L:r-L]=True
    ring[t-T+2:b-T-2,l-L+2:r-L-2]=False
    near=np.abs(part-np.median(part[ring],axis=0)).max(axis=2)<=16
    if near[ring].mean()<.8:
        return box
    near[t-T:b-T,l-L:r-L]=True
    stat=cv.connectedComponentsWithStats(near.astype(np.uint8),connectivity=4)
    x,y,w,h,size=stat[2][stat[1][(t+b)//2-T,(l+r)//2-L]]
    # An even wall or the sky goes on, a plate ends on every side.
    if (x==0 and L>0) or (y==0 and T>0) or (x+w==R-L and R<W) or (y+h==B-T and B<H) or size<.88*w*h:
        return box
    # The colour of its edge runs over into the scene.
    return max(0,L+x-6),max(0,T+y-6),min(W,L+x+w+6),min(H,T+y+h+6)


def ground(image,box):
    """The same in the average picture of the clip. The scene is smeared there,
    so the plate may be much narrower and full of letters."""
    H,W=image.shape[:2]
    l,t,r,b=[int(round(v)) for v in box]
    l,t,r,b=max(1,l),max(1,t),min(W-1,r),min(H-1,b)
    tall=b-t
    if tall<6 or r-l<6:
        return box
    # The plate may be wider than its line and hold another line as well.
    L,T,R,B=0,max(0,int(t-2.2*tall)),W,min(H,int(b+2.2*tall))
    part=image[T:B,L:R].astype(np.int16)
    here=np.s_[t-T:b-T,l-L:r-L]
    # The plate is the colour seen most between and around the letters.
    inner=part[here].reshape(-1,3)
    kinds,count=np.unique(inner//24,axis=0,return_counts=True)
    usual=np.median(inner[(np.abs(inner//24-kinds[count.argmax()])<=1).all(axis=1)],axis=0)
    near=np.abs(part-usual).max(axis=2)<=24
    seen=near[here]
    if seen.mean()<.35 or min(c.mean() for c in np.array_split(seen,min(12,seen.shape[1]),axis=1))<.2:
        return box
    ring=np.ones(seen.shape,bool)
    ring[2:-2,2:-2]=False
    if seen[ring].mean()<.3:
        return box
    near[here]=True
    stat=cv.connectedComponentsWithStats(near.astype(np.uint8),connectivity=4)
    place=stat[1][(t+b)//2-T,(l+r)//2-L]
    x,y,w,h,_=stat[2][place]
    # Letters inside do not make holes in it.
    edge=cv.findContours((stat[1]==place).astype(np.uint8),cv.RETR_EXTERNAL,cv.CHAIN_APPROX_NONE)[0]
    full=np.zeros(near.shape,np.uint8)
    cv.drawContours(full,edge,-1,1,-1)
    size=cv.countNonZero(full)
    # An even wall or the sky goes on, a plate ends on every side.
    if (x==0 and L>0) or (y==0 and T>0) or (x+w==R-L and R<W) or (y+h==B-T and B<H) or size<.88*w*h:
        return box
    # The colour of its edge runs over into the scene.
    return max(0,L+x-6),max(0,T+y-6),min(W,L+x+w+6),min(H,T+y+h+6)


def centred(rows,width):
    """Captions in turn which all stand around one middle. When only a part of
    such a line was found, over a busy scene, its other half is there too."""
    middle=np.array([(min(q[0] for q in row)+max(q[2] for q in row))/2 for row in rows if row])
    usual=float(np.median(middle))
    if (np.abs(middle-usual)<.03*width).mean()<.5:
        return rows
    out=[]
    for row in rows:
        far=max([max(usual-q[0],q[2]-usual) for q in row],default=0)
        out.append([(max(0,min(q[0],usual-far)),q[1],min(width,max(q[2],usual+far)),q[3]) for q in row])
    return out


def changing(rows):
    """Whether the lines seen in one place are different texts in turn. The
    average of such lettering is not a drawing which could be taken away."""
    shown=[row for row in rows if row]
    if len(shown)<8 or len(shown)<.2*len(rows):
        return False
    q=np.array([(min(p[0] for p in row),min(p[1] for p in row),max(p[2] for p in row),max(p[3] for p in row)) for row in shown],np.float64)
    both=np.prod(np.maximum(0,np.minimum(q[:,None,2:],q[None,:,2:])-np.maximum(q[:,None,:2],q[None,:,:2])),axis=2)
    size=np.prod(q[:,2:]-q[:,:2],axis=1)
    # The text which is shown most of the time has the same place as itself.
    return float((both>.78*(size[:,None]+size[None,:]-both)).mean(axis=1).max())<.6


def search(file,plan,config,models,panels,frames=None):
    """Fill the plan. Panels are strips with their own background: they are
    taken away whole. Everything else is looked for as lettering."""
    force=int(config.get('guc') or 0)
    marks=config.get('ortuk') or []
    places=[*(config.get('zolaqlar') or []),*panels]
    texts=[plan.zone(box) for box in places]
    names=[plan.zone(box) for box in marks]
    seen=[[] for _ in texts]
    beside=[[] for _ in names]
    raw=[[] for _ in texts+names]
    still=Still(plan)
    drawn=Strokes(plan)
    if texts or names:
        for image in frames if frames is not None else scan(file,plan,config.get('trim') or 0):
            still.look(image)
            drawn.look(image)
            for zones,rows,all_ in ((texts,seen,raw),(names,beside,raw[len(texts):])):
                for zone,out,every in zip(zones,rows,all_):
                    T,B=zone[4:]
                    found=[(l,t+T,r,b+T) for l,t,r,b in models.lines(image[T:B])] if B-T>=8 else []
                    out.append(plan.pick(found,zone,force,image=image))
                    every.append(found)
    count=max([len(s) for s in seen+beside] or [0])
    layers=[]

    def name(zone,lines):
        """A name which goes on outside the measured mark belongs to it."""
        l,t,r,b=zone[:4]
        return plan.text([[q for q in row if min(q[2],r)-max(q[0],l)>.2*(q[2]-q[0]) and min(q[3],b)-max(q[1],t)>.4*(q[3]-q[1])] for row in lines]) if lines else None

    # A plate which stays is one thing with its letters. Its border comes from
    # the average picture, not from the measured box, and goes with a margin:
    # the coloured fringe of the encoder around it would be painted on inwards.
    mean=np.clip(drawn.sum/max(1,drawn.count),0,255).astype(np.uint8)
    under=[slabs(rows,plan.rect(box),mean,count) if count>=8 else None for box,rows in zip(places+marks,raw)]
    for plate in under:
        if plate:
            plan.put(plan.always,(plate[0]-3,plate[1]-3,plate[2]+3,plate[3]+3))
    held=under[len(places):]

    # After a failed try the whole place is taken away, if it is a small one:
    # a third of the picture cannot be painted anew.
    small=lambda box:box[2]*box[3]<=.05
    # Speech captions measured as a mark are looked for line by line.
    found=[None if force or plate or config.get('ortukSon') else drawn.find(whole(plan,box,name(zone,lines),still))
        for box,zone,lines,plate in zip(marks,names,beside,held)]
    turns=[sum(bool(row) for row in lines)>=max(3,.2*len(lines)) and
        (changing(lines) or (mask is not None and not drawn.steady(mask))) for lines,mask in zip(beside,found)]
    names=[plan.text(lines) if turn else name(zone,lines) for zone,lines,turn in zip(names,beside,turns)]
    known=[]
    for box,layer,turn,mask in zip(marks,names,turns,found):
        if turn and layer and not (force and small(box)):
            known.append(None)
            layers.append(layer)
            continue
        known.append(mask)
        if known[-1] is None:
            plan.put(plan.always,plan.rect(box,4+3*force))
            if layer:
                layers.append(layer)
        else:
            plan.strokes|=known[-1]
    for i,(box,lines) in enumerate(zip(places,seen)):
        if i>=len(places)-len(panels) and drawn.plate(box):
            # One row left of the strip and the painter would draw it anew.
            plan.put(plan.always,plan.rect(box,8+4*force))
            continue
        layer=plan.text(lines) if lines else None
        if layer is None or (force and small(box)):
            # No letters: an emoji or a drawing. The measured place itself.
            plan.put(plan.always,plan.rect(box,3))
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
        plan.masks.append(m)
    if count:
        base=((sum((m>0).astype(np.uint16) for m in plan.masks)>=.6*count)*255).astype(np.uint8)
        extra=still.beside(base)
        for m in plan.masks:
            m|=extra
            m[guard>0]=0
    plan.always[guard>0]=0
    plan.strokes[(guard>0)|(plan.always>0)]=0
    plan.until=config.get('ortukSon') or None
    plan.half=plan.until is None and any(halves(lines,plan.masks,plan.strokes) for lines in raw)
    return plan


def too_large(plan):
    """The painter draws a strip well, but not a third of the picture."""
    size=min(plan.lw,plan.lh)
    masks=plan.masks or [plan.always]
    # The border of the picture is an end as well.
    thick=np.mean([cv.distanceTransform(cv.copyMakeBorder(m,1,1,1,1,cv.BORDER_CONSTANT,value=0),cv.DIST_L2,3).max()>.14*size for m in masks])
    return bool(thick>.2 or np.mean([(m>0).mean() for m in masks])>.3)


def frame_by_frame(plan):
    """Every frame is painted from itself from now on."""
    if too_large(plan):
        raise Heavy('too large a place')
    # A caption shown for a moment is measured less exactly than one which
    # stays. A thin rest of its plate would be seen as a white line.
    more=np.ones((13,9),np.uint8)
    plan.masks=[m|cv.dilate(np.where(plan.always>0,0,m).astype(np.uint8),more) for m in plan.masks]
    plan.moving=True


def halves(lines,masks,strokes):
    """Whether a line which stays in its place would lose only a part of its
    length. Half a caption in the picture is worse than no video."""
    hit=[]
    for found,mask in zip(lines,masks):
        for l,t,r,b in found:
            l,t,r,b=max(0,int(l)),max(0,int(t)),int(r),int(b)
            part=(mask[t:b,l:r]>0)|(strokes[t:b,l:r]>0)
            if part.size and r-l>3*(b-t):
                share=float((part.mean(axis=0)>.25).mean())
                if share>.05:
                    hit.append((l,r,t,b,.2<share<.8))
    if len(hit)<max(4,.3*len(lines)):
        return False
    q=np.array(hit,np.float32)
    usual=np.median(q[:,:4],axis=0)
    same=np.abs(q[:,:4]-usual).max(axis=1)<=.35*max(4,usual[3]-usual[2])
    return bool(same.mean()>=.6 and same.sum()>=max(4,.3*len(lines)) and q[same,4].mean()>=.6)


def steady_line(rows,box,total):
    """The place of the line in this box (pixels) when it is the same one all
    the time, or None."""
    l,t,r,b=box
    hit=[]
    for found in rows:
        # Lines of another height are not a part of this one.
        near=[q for q in found if min(q[2],r)-max(q[0],l)>=.4*min(r-l,q[2]-q[0]) and min(q[3],b)-max(q[1],t)>=.5*min(b-t,q[3]-q[1])]
        if near:
            hit.append(max(near,key=lambda q:min(q[2],r)-max(q[0],l)))
    if len(hit)<max(3,.7*total):
        return None
    q=np.array(hit,np.float32)
    usual=np.median(q,axis=0)
    same=np.abs(q-usual).max(axis=1)<=.4*max(4,usual[3]-usual[1])
    return tuple(float(v) for v in usual) if same.mean()>=.8 else None


def slabs(rows,box,mean,total):
    """The plate of a line which stays all the time, from the average picture
    of the clip: the scene behind it is smeared there, the plate is sharp."""
    place=steady_line(rows,box,total)
    if place is None:
        return None
    plate=ground(mean,place)
    return None if plate is place or (plate[2]-plate[0])*(plate[3]-plate[1])>.3*mean.shape[0]*mean.shape[1] else plate


def line(out,box,plan,mean):
    """The whole line under a measured box, when it is one and the same line
    all the time: [x, y, width, height] and whether it is written on a plate
    of its own. The measure often ends in the middle of a line."""
    at=plan.rect(box)
    place=steady_line(out,at,len(out))
    if place is None:
        return None
    plate=slabs(out,at,mean,len(out))
    x0,y0,x1,y1=plate or place
    return {'xett':[round(float(v),4) for v in (max(0,x0)/plan.lw,max(0,y0)/plan.lh,(x1-max(0,x0))/plan.lw,(y1-max(0,y0))/plan.lh)],
        'lovhe':plate is not None}


def listed(rows,box,w,h):
    """How many lines stand one under another in this place (pixels), whether
    they are the rows of one list: even steps and one left edge, and the place
    of all of them. The names of a list may come one by one, so all looks are
    taken together."""
    l,t,r,b=box
    # The measured box may end in the middle of the first or the last row.
    t,b=max(0,t-.1*(b-t)),min(h,b+.1*(b-t))
    looks=[[q for q in row if t<=(q[1]+q[3])/2<=b and min(q[2],r)-max(q[0],l)>.5*(q[2]-q[0])] for row in rows]
    lines=np.array([q for row in looks for q in row],np.float32)
    if not len(lines):
        return {'setir':0,'sira':False}
    tall=max(2.,float(np.median(lines[:,3]-lines[:,1])))
    near=max(1.,.3*tall)
    votes=np.zeros(max(1,int(np.ceil(b))+1),np.int32)
    for row in looks:
        here=np.zeros(len(votes),bool)
        for q in row:
            y=(q[1]+q[3])/2
            here[max(0,int(round(y-near))):int(round(y+near))+1]=True
        votes+=here
    places=[]
    left=votes.copy()
    # A table may be shown only at the end: the looks without it do not count.
    need=max(3,.17*sum(bool(row) for row in looks))
    while left.max()>=need:
        top=np.nonzero(left==left.max())[0]
        # The middle of the flat top, not its first row.
        run=top[top<top[0]+2*near+1]
        y=float(run.mean())
        places.append(y)
        left[max(0,int(y-.75*tall)):int(y+.75*tall)+1]=0
    places.sort()
    middle=(lines[:,1]+lines[:,3])/2
    own=[lines[np.abs(middle-y)<=near+1] for y in places]
    if len(places)<3 or not all(len(q) for q in own):
        return {'setir':len(places),'sira':False}
    x0,x1=min(float(np.percentile(q[:,0],20)) for q in own),max(float(np.percentile(q[:,2],80)) for q in own)
    y0,y1=max(0,places[0]-.8*tall),min(h,places[-1]+.8*tall)
    yer=[round(float(v),4) for v in (x0/w,y0/h,(x1-x0)/w,(y1-y0)/h)]
    if len(places)<4:
        return {'setir':len(places),'sira':False,'yer':yer}
    gaps=np.diff(places)
    step=float(np.median(gaps))
    even=np.abs(gaps/step-np.maximum(1,np.round(gaps/step)))<.25
    edge=np.array([np.median(q[:,0]) for q in own])
    # The number and the name of a row may be found apart from each other.
    one=np.abs(edge-np.median(edge))<=2*tall
    return {'setir':len(places),'sira':bool(even.mean()>=.7 and one.mean()>=.7),'yer':yer}


def captions(file,plan,config,models,frames=None):
    """For every measured text: how many different texts are shown there, for
    how long, the place of all its lines, how many rows it has and whether it
    is written on a background of its own."""
    zones=[plan.zone(box) for box in config['zolaqlar']]
    rows=[[] for _ in zones]
    plates=[[] for _ in zones]
    kernel=cv.getStructuringElement(cv.MORPH_ELLIPSE,(25,25))
    drawn=Strokes(plan)
    # A plate shown for a while is compared with the scene only while it is
    # there, or the scene seen without it would hide its background.
    during=[Strokes(plan) for _ in zones]
    for image in frames if frames is not None else scan(file,plan,config.get('trim') or 0):
        drawn.look(image)
        for zone,out,plate,own in zip(zones,rows,plates,during):
            T,B=zone[4:]
            part=image[T:B]
            raw=[(l,t+T,r,b+T) for l,t,r,b in models.lines(part)] if B-T>=8 else []
            plate.append(raw)
            found=plan.pick(raw,zone,0,False)
            if not found:
                out.append(None)
                continue
            # A sign next to the plate is no proof that the plate is there.
            l,t,r,b=zone[:4]
            if any(t<=(q[1]+q[3])/2<=b and min(q[2],r)-max(q[0],l)>.5*(q[2]-q[0]) for q in raw):
                own.look(image)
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
    for box,plate,out,own in zip(config['zolaqlar'],plates,rows,during):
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
            'qutu':[round(float(v),4) for v in (l/plan.lw,t/plan.lh,(r-l)/plan.lw,(b-t)/plan.lh)],
            **listed(plate,plan.rect(box),plan.lw,plan.lh),'fon':own.plate(box,None),
            **(line(plate,box,plan,np.clip(drawn.sum/max(1,drawn.count),0,255).astype(np.uint8)) or {})})
    return result


def tiles(plan):
    """Windows for the painter: the text and enough of the scene around it.
    Every window is (x, y, width, height, shape for the painter)."""
    total=plan.always.copy()
    for m in plan.masks:
        total|=m
    if not total.any():
        return []
    W,H=plan.lw,plan.lh
    side=min(W,H)

    def frame(l,t,r,b):
        w,h=r-l,b-t
        if 1.35*max(w,h)<=.75*side:
            n=int(max(1.35*max(w,h),.4*side))
            return n,n,(384,384),.55
        if h<=.3*side:
            n=int(min(W,max(side,min(1.1*w,1.4*side))))
            return n,min(H,n//2),(256,512),.45*np.ceil(w/n)
        return side,side,(512,512),.95*np.ceil(w/side)*np.ceil(h/(.85*side))

    grown=cv.dilate(total,np.ones((round(.03*side)|1,round(.06*side)|1),np.uint8))
    parts=[(x,y,x+u,y+v) for x,y,u,v,_ in cv.connectedComponentsWithStats(grown)[2][1:]]
    joined=True
    while joined:
        joined=False
        for i in range(len(parts)):
            for j in range(i+1,len(parts)):
                a,b=parts[i],parts[j]
                q=(min(a[0],b[0]),min(a[1],b[1]),max(a[2],b[2]),max(a[3],b[3]))
                if q[3]-q[1]<=.7*side and frame(*q)[3]<frame(*a)[3]+frame(*b)[3]:
                    parts[i]=q
                    del parts[j]
                    joined=True
                    break
            if joined:
                break

    def spread(first,last,size,end):
        if last-first<=size:
            return [int(np.clip((first+last-size)//2,0,end-size))]
        n=int(np.ceil((last-first)/(.85*size)))
        return [int(v) for v in np.linspace(max(0,first),min(end-size,last-size),n)]

    out=[]
    for l,t,r,b in sorted(parts,key=lambda q:q[1]):
        w,h,shape,_=frame(l,t,r,b)
        for y in spread(t,b,h,H):
            for x in spread(l,r,w,W):
                if total[y:y+h,x:x+w].any():
                    out.append((x,y,w,h,shape))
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
            gray=np.where(shut>0,soft(gray,shut),gray).astype(np.uint8)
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

    def outside(self,shift):
        at=self.grid+shift
        return (at[:,:,0]<-2)|(at[:,:,1]<-2)|(at[:,:,0]>self.w+1)|(at[:,:,1]>self.h+1)

    def pair(self,first,second):
        """Movement in both directions and whether a new shot begins."""
        a,b=first.result(),second.result()
        back=self.flow(b[2],a[2],b[1])
        fore=self.flow(a[2],b[2],a[1])
        clear=(a[1]|b[1])==0
        gap=cv.blur(b[0].astype(np.float32)-self.moved(a[0],back),(5,5))
        bad=np.maximum(0,most(cv.absdiff(gap,np.zeros_like(gap)))-fine(b[0]))[clear]
        torn=bad.size>0 and (bad.mean()>13 or (bad>20).mean()>.3)
        return back,fore,bool(torn)


class View:
    """A finished frame moved to the place of another one, on small pictures:
    light to add, error in every spot, painted places."""
    def __init__(self,key,shift,light,bad,guess,level,lost):
        self.key,self.shift,self.light,self.bad,self.guess=key,shift,light,bad,guess
        self.level,self.lost=level,lost


class Pen:
    """Paints every frame from itself. Nothing is carried over from another
    moment, so nothing gathers errors and nobody who walks by leaves a trail:
    a band of a strange colour used to stand where a red plate had been. When
    there is no time for every frame, those between two painted ones take
    their drawings along the movement of the scene."""
    AREA=20000
    STEP=12

    def __init__(self,w,h,plan,models,budget,frames,fps=30,timed=False):
        self.w,self.h,self.fps,self.plan,self.timed=w,h,fps,plan,timed
        self.models,self.budget,self.frames=models,budget,max(1,frames)
        self.motion=Motion(max(16,plan.lw//2),max(16,plan.lh//2))
        self.parts=[]
        self.crumb=max(3,round(.012*min(w,h)))
        self.step=1
        self.times=[]
        self.count=0
        self.ready={}
        total=plan.strokes.copy()
        if timed:
            for m in plan.masks or [plan.always]:
                total|=m
        kx,ky=w/plan.lw,h/plan.lh
        near=cv.dilate(total,np.ones((max(3,plan.lh//40),max(3,plan.lw//24)),np.uint8))
        for x,y,u,v,_ in cv.connectedComponentsWithStats(near)[2][1:]:
            m=np.zeros_like(total)
            m[y:y+v,x:x+u]=total[y:y+v,x:x+u]
            x,y,u,v=cv.boundingRect(m)
            g=max(10,round(.35*min(u,v)))
            l,t,r,b=max(0,x-g),max(0,y-g),min(plan.lw,x+u+g),min(plan.lh,y+v+g)
            L,T,R,B=round(l*kx),round(t*ky),min(w,round(r*kx)),min(h,round(b*ky))
            k=min(1,(self.AREA/((R-L)*(B-T)))**.5)
            shape=tuple(max(48,round(n*k/16)*16) for n in (B-T,R-L))
            if shape[0]*shape[1]>.4*self.AREA:
                shape=min(Models.SMALL,key=lambda n:abs(np.log(n[1]/n[0]*(B-T)/(R-L))))
            self.parts.append(((L,T,R,B),(l,t,r,b),shape))
        models.warm([p[2] for p in self.parts])

    def holes(self,number):
        """What is taken away in this frame: the mask, and for every part its
        edge, its hole and the width of its widest place."""
        mask=self.plan.strokes|self.plan.at(number/self.fps) if self.timed else self.plan.strokes
        name=hash(mask.tobytes())
        if name in self.ready:
            return self.ready[name]
        out=[]
        for (L,T,R,B),(l,t,r,b),shape in self.parts:
            part=mask[t:b,l:r]
            if not part.any():
                out.append(None)
                continue
            alpha=cv.resize(cv.GaussianBlur(part,(3,3),0),(R-L,B-T),interpolation=cv.INTER_LINEAR).astype(np.float32)
            alpha=np.minimum(1,alpha/140)
            hole=(cv.resize(alpha,shape[::-1],interpolation=cv.INTER_AREA)>.12).astype(np.uint8)
            shut=(alpha>.02).astype(np.uint8)
            out.append((alpha,shut,hole,self.reach(shut)))
        while len(self.ready)>30:
            self.ready.pop(next(iter(self.ready)))
        self.ready[name]=(mask,out)
        return self.ready[name]

    def draw(self,image,holes):
        """For every part: what is painted beyond the smooth surroundings."""
        out=[]
        began=time.monotonic()
        for ((L,T,R,B),_,shape),hole in zip(self.parts,holes[1]):
            if hole is None:
                out.append(None)
                continue
            part=np.ascontiguousarray(image[T:B,L:R])
            new=self.models.paint(cv.resize(part,shape[::-1],interpolation=cv.INTER_AREA),hole[2])
            new=cv.resize(new,(R-L,B-T),interpolation=cv.INTER_CUBIC).astype(np.float32)
            smooth=soft(part,hole[1])
            out.append((new-smooth,smooth))
        self.times.append(time.monotonic()-began)
        return out

    @staticmethod
    def reach(shut):
        """From any place of the widest stroke to the pixels on both of its
        sides, as a square reaches them. When it ended in the middle, the upper
        half of a plate knew only the colours above it and the lower half only
        those below: a sharp line stood between them."""
        wide=4*int(np.ceil(cv.distanceTransform(shut,cv.DIST_C,3).max())+1)+1
        return np.ones((wide,wide),np.uint8)

    @staticmethod
    def beside(old,smooth,shut,wide):
        """The darkest and the brightest colours seen beside a stroke. On an
        even wall the painter makes dashes out of the noise of the encoder."""
        calm=cv.blur(cv.copyTo(old,1-shut,np.clip(smooth,0,255).astype(np.uint8)),(3,3))
        low=cv.erode(cv.copyTo(calm,1-shut,np.full_like(old,255)),wide)
        high=cv.dilate(cv.copyTo(calm,1-shut,np.zeros_like(old)),wide)
        # A square has sharp corners. They are not to be seen in the picture.
        size=(wide.shape[1]//4*2+1,)*2
        inside=shut.astype(np.float32)[:,:,None]
        # Only places of the hole are asked: those beside it see one side.
        near=np.maximum(cv.blur(inside,size),1e-4)[:,:,None]
        low,high=(np.where(inside>0,cv.blur(p*inside,size)/near,p).astype(np.float32) for p in (low,high))
        # Without the bounds 255.01 became 0: yellow dashes on a white place.
        return np.clip(low,0,255).astype(np.uint8),np.clip(np.maximum(low,high)+.99,0,255).astype(np.uint8)

    def along(self,shift,box,pictures):
        """Drawings of another moment moved to where the scene is now."""
        L,T,R,B=box
        if shift is None or np.abs(shift).max()<.04:
            return pictures
        x,y=self.motion.w/self.w,self.motion.h/self.h
        at=np.float32([[x,0,(L+.5)*x-.5],[0,y,(T+.5)*y-.5]])
        X,Y=cv.split(cv.warpAffine(shift,at,(R-L,B-T),flags=cv.INTER_LINEAR|cv.WARP_INVERSE_MAP,borderMode=cv.BORDER_REPLICATE))
        X=X/x+np.arange(R-L,dtype=np.float32)[None,:]
        Y=Y/y+np.arange(B-T,dtype=np.float32)[:,None]
        return [cv.remap(p,X,Y,cv.INTER_LINEAR,borderMode=cv.BORDER_REPLICATE) for p in pictures]

    def fill(self,image,holes,seen,sides):
        out=image.copy()
        shifts=[None if then is seen else self.motion.flow(seen[2],then[2],seen[1]) for _,then,_ in sides]
        for n,((box,_,_),hole) in enumerate(zip(self.parts,holes[1])):
            if hole is None:
                continue
            L,T,R,B=box
            alpha,shut,_,wide=hole
            old=np.ascontiguousarray(image[T:B,L:R])
            smooth=soft(old,shut)
            new,total=np.zeros_like(smooth),np.zeros(shut.shape,np.float32)
            for (side,_,share),shift in zip(sides,shifts):
                if side[n] is None:
                    continue
                more,then=self.along(shift,box,side[n])
                # What was drawn for another view does not belong here.
                fit=share*np.exp(-(cv.blur(most(cv.absdiff(smooth,then)),(9,9))/16)**2).astype(np.float32)
                new+=more*fit[:,:,None]
                total+=fit
            new=np.clip(smooth+new/np.maximum(total,.5)[:,:,None]+.5,0,255).astype(np.uint8)
            low,high=self.beside(old,smooth,shut,wide)
            new=np.minimum(np.maximum(new,low),high)
            out[T:B,L:R]=self.even(cv.blendLinear(new,old,alpha,1-alpha),shut)
        return out

    def even(self,part,shut):
        """The encoder leaves crumbs around sharp letters. On an even place,
        a wall or the sky, nothing else is there and they are taken too."""
        g=self.crumb
        hole=cv.dilate(shut,np.ones((2*g+1,2*g+1),np.uint8))
        flat=np.clip(soft(part,hole)+.5,0,255).astype(np.uint8)
        size=(4*g+1,4*g+1)
        seen=1-cv.dilate(hole,np.ones((3,3),np.uint8))
        rough=most(cv.absdiff(flat,cv.blur(flat,(9,9)))).astype(np.float32)*seen
        # Squared: one thin line across the place is a real thing as well.
        rough=np.sqrt(cv.blur(rough*rough,size)/np.maximum(cv.blur(seen.astype(np.float32),size),.02))
        # Crumbs are lighter and darker in turn, a real thing is not.
        apart=most(cv.absdiff(cv.blur(part,(9,9)),cv.blur(flat,(9,9)))).astype(np.float32)
        share=np.exp(-(rough/3)**2-(cv.blur(apart,(9,9))/8)**2)*cv.blur(hole.astype(np.float32),(3,3))
        return cv.blendLinear(flat,np.ascontiguousarray(part),share.astype(np.float32),(1-share).astype(np.float32))

    def run(self,source):
        """The same frames without the graphics. Frames are filled beside the
        painter, two at a time, and are given on in their own order."""
        ready=deque()
        crew=ThreadPoolExecutor(2)
        try:
            for image,*rest in self.plans(source):
                ready.append(crew.submit(self.fill,image,*rest) if rest else crew.submit(lambda same:same,image))
                while len(ready)>6:
                    yield ready.popleft().result()
            while ready:
                yield ready.popleft().result()
        finally:
            crew.shutdown(wait=True,cancel_futures=True)

    def pace(self):
        """Frames for one painting, by the time which is left."""
        if len(self.times)>=4:
            # The first ones wait for the painter to be compiled.
            one=float(np.median(self.times[1:][-15:]))
            left=max(1,self.frames-self.count)
            rest=max(.1*self.budget,self.budget-sum(self.times[1:]))
            self.step=min(self.STEP,max(1,int(np.ceil(one*left/rest))))

    def plans(self,source):
        """Every frame and the drawings it is filled from. A new shot starts
        with a painting of its own."""
        before,group,last=None,[],None

        def give():
            image,holes,seen=group[-1]
            after=self.draw(image,holes),seen
            for i,(image,holes,seen) in enumerate(group,1):
                share=i/len(group)
                yield image,holes,seen,[(*after,share if before else 1.)]+([(*before,1-share)] if before and share<1 else [])
            return after

        for image in source:
            holes=self.holes(self.count)
            self.count+=1
            if not any(h is not None for h in holes[1]):
                if group:
                    yield from give()
                before,group,last=None,[],None
                yield (image,)
                continue
            seen=self.motion.look(image,holes[0])
            if last is not None and np.abs(seen[0].astype(np.int16)-last)[seen[1]==0].mean()>26:
                if group:
                    yield from give()
                before,group=None,[]
            last=seen[0]
            group.append((image,holes,seen))
            if before is None or len(group)>=self.step:
                before=yield from give()
                group=[]
                self.pace()
        if group:
            yield from give()


class Heavy(ValueError):
    """Large lettering over a fast moving scene. Too much of every second
    would have to be invented, and that is visible in the video."""


class Paint:
    # Painted share of the picture for every second of the clip. Measured on
    # four real videos: the clean ones had .08 and .16, the spoiled .67 and 2.7,
    # later two more spoiled ones .32 and .47. Above it every frame is painted
    # from itself, see Pen.
    LIMIT=.17
    AHEAD=10
    BLEND=10
    SETTLE=3

    def __init__(self,w,h,fps,plan,models,budget,frames,limit=None):
        self.w,self.h,self.fps,self.plan,self.models=w,h,fps,plan,models
        self.motion=Motion(max(16,plan.lw//2),max(16,plan.lh//2))
        self.windows=[] if plan.moving else tiles(plan)
        shapes=sorted({q[4] for q in self.windows})
        models.warm(shapes+[(a//2,b//2) for a,b in shapes])
        self.poor=self.shown=0
        self.budget,self.frames=budget,max(1,frames)
        self.most=limit*max(6,self.frames/fps) if limit else None
        # How far the painting may run over its time before it is given up.
        self.late=2.5
        self.work=0
        self.spent=0
        self.painted=self.carried=self.shots=0
        self.old=deque(maxlen=6)
        self.pen=Pen(w,h,plan,models,budget,self.frames,fps,plan.moving) if plan.moving or plan.strokes.any() else None

    # ---- one frame -----------------------------------------------------
    def compare(self,key,shift,seen):
        """How well a finished frame fits this one around the holes. A slow
        change of the light is not an error."""
        small,shut,_=seen
        m=self.motion
        rows=np.nonzero(shut.any(axis=1))[0]
        near=2*m.reach
        a,b=(max(0,rows[0]-near),min(m.h,rows[-1]+near+1)) if len(rows) else (0,m.h)
        guess=(m.moved(key.guess,shift)>0).astype(np.uint8)
        both=(shut|guess)[a:b]
        if both.all():
            both=shut[a:b]
        clear=both==0
        now=small[a:b].astype(np.float32)
        gap=now-m.moved(key.small,shift)[a:b]
        light=np.zeros((m.h,m.w,3),np.float32)
        light[a:b]=np.clip(cv.blur(soft(np.clip(gap,-30,30),both),(15,15)),-14,14)
        bad=np.maximum(0,most(cv.absdiff(gap,light[a:b]))-fine(now))*clear
        bad=cv.blur(bad,(7,7))/np.maximum(cv.blur(clear.astype(np.float32),(7,7)),1e-3)
        ring=(cv.dilate(both,np.ones((m.reach,m.reach),np.uint8))>0)&clear
        level=float(np.percentile(bad[ring],85)) if ring.any() else 0.
        full=np.zeros((m.h,m.w),np.float32)
        full[a:b]=soft(np.minimum(bad,60),both) if ring.any() else bad
        out=m.outside(shift)
        full[out]=60
        lost=float(out[shut>0].mean()) if shut.any() else 0.
        return View(key,shift,light,full,guess,level,lost)

    def spots(self,mask):
        """Holes in full size: bounds and a soft edge."""
        k,ky=self.w/self.plan.lw,self.h/self.plan.lh
        for x,y,w,h,_ in cv.connectedComponentsWithStats(cv.dilate(mask,np.ones((9,9),np.uint8)))[2][1:]:
            l,t,r,b=max(0,x-3),max(0,y-3),min(self.plan.lw,x+w+3),min(self.plan.lh,y+h+3)
            part=cv.GaussianBlur(cv.dilate(mask[t:b,l:r],np.ones((3,3),np.uint8)),(5,5),0)
            L,T,R,B=round(l*k),round(t*ky),min(self.w,round(r*k)),min(self.h,round(b*ky))
            alpha=cv.resize(part,(R-L,B-T),interpolation=cv.INTER_LINEAR).astype(np.float32)
            yield (L,T,R,B),np.minimum(1,alpha*(1.02/255))

    def grow(self,small,box):
        """A part of a small map in full size."""
        L,T,R,B=box
        x,y=self.motion.w/self.w,self.motion.h/self.h
        at=np.float32([[x,0,(L+.5)*x-.5],[0,y,(T+.5)*y-.5]])
        return cv.warpAffine(small,at,(R-L,B-T),flags=cv.INTER_LINEAR|cv.WARP_INVERSE_MAP,borderMode=cv.BORDER_REPLICATE)

    def fetch(self,view,box):
        """This part of the frame taken from the finished frame."""
        L,T,R,B=box
        if np.abs(view.shift).max()<.04:
            return np.ascontiguousarray(view.key.image[T:B,L:R])
        X,Y=cv.split(self.grow(view.shift,box))
        X=X*(self.w/self.motion.w)+np.arange(L,R,dtype=np.float32)[None,:]
        Y=Y*(self.h/self.motion.h)+np.arange(T,B,dtype=np.float32)[:,None]
        return cv.remap(view.key.image,X,Y,cv.INTER_CUBIC,borderMode=cv.BORDER_REPLICATE)

    def fill(self,image,mask,seen,views):
        """The frame with every hole filled from finished frames, given with
        their shares."""
        out=image.copy()
        views=[(v,share) for v,share in views if share>0]
        small,shut,_=seen
        weights=[]
        for view,share in views:
            # What was really seen is better than what was painted.
            real=1-.7*cv.blur(view.guess.astype(np.float32),(5,5))
            weights.append((share/(1+(view.bad/7)**2)*real).astype(np.float32))
        total=sum(weights) if views else None
        light=sum(v.light*w[:,:,None] for (v,_),w in zip(views,weights))/total[:,:,None] if views else None
        # Nothing fits a frame torn by a very fast move: only there the
        # colours of its own surroundings are continued.
        plain=share=None
        worst=np.min([v.bad for v,_ in views],axis=0) if views else None
        if worst is None or worst[shut>0].max(initial=0)>16:
            plain=np.clip(soft(small,shut),0,255).astype(np.uint8)
            if views:
                share=(.05*np.clip(worst/16-1,0,2)).astype(np.float32)
        for box,alpha in self.spots(mask):
            L,T,R,B=box
            if views:
                parts=[self.fetch(v,box) for v,_ in views]
                maps=[self.grow(w,box) for w in weights]
                new=parts[0] if len(parts)==1 else cv.blendLinear(parts[0],parts[1],maps[0],maps[1])
                add=self.grow(light.astype(np.float32),box)
                if np.abs(add).max()>.6:
                    new=cv.add(new,add,dtype=cv.CV_8U)
                if plain is not None:
                    new=cv.blendLinear(new,self.grow(plain,box),sum(maps),self.grow(share,box))
            else:
                new=self.grow(plain,box)
            old=np.ascontiguousarray(image[T:B,L:R])
            out[T:B,L:R]=cv.blendLinear(new,old,alpha,1-alpha)
        return out

    # ---- finished frames ------------------------------------------------
    def pace(self,number):
        """Time spent on painting against the part of the clip which is done."""
        return self.spent/max(self.budget*(.12+.88*number/self.frames),1e-3)

    def paint(self,image,mask,number):
        # Coarser painting costs a quarter. It is used where the scene moves
        # so much that the finer one would come too seldom.
        fine=self.pace(number)<1
        self.work+=float((mask>0).mean())
        # A clip which is far over the limit shows it in its first seconds.
        soon=self.most and 1.2*self.most*max(2,number/self.fps)/max(6,self.frames/self.fps)
        if self.most and (self.work>min(self.most,soon) or self.spent>self.late*self.budget):
            raise Heavy('too much to paint')
        out=image.copy()
        mask=mask.copy()
        kx,ky=self.w/self.plan.lw,self.h/self.plan.lh
        for x,y,w,h,shape in self.windows:
            hole=mask[y:y+h,x:x+w]
            if not hole.any():
                continue
            X,Y=round(x*kx),round(y*ky)
            U,V=min(self.w,round((x+w)*kx)),min(self.h,round((y+h)*ky))
            n=shape[::-1] if fine else (shape[1]//2,shape[0]//2)
            part=out[Y:V,X:U]
            shut=((cv.resize(hole,n,interpolation=cv.INTER_LINEAR)>40)*255).astype(np.uint8)
            began=time.monotonic()
            new=self.models.paint(cv.resize(part,n,interpolation=cv.INTER_AREA if U-X>=n[0] else cv.INTER_LINEAR),shut)
            self.spent+=time.monotonic()-began
            self.painted+=1
            size=(U-X,V-Y)
            a=cv.resize(cv.GaussianBlur(cv.dilate(shut,np.ones((3,3),np.uint8)),(5,5),0),size,interpolation=cv.INTER_LINEAR).astype(np.float32)/255
            part[:]=cv.blendLinear(cv.resize(new,size,interpolation=cv.INTER_CUBIC),np.ascontiguousarray(part),a,1-a)
            hole[:]=0
        return out

    def finish(self,number,image,mask,seen,view=None):
        """A new finished frame. Of the older one only what was really seen
        and fits well is kept. The rest is painted together."""
        m=self.motion
        guess=np.zeros((m.h,m.w),np.uint8)
        out=image
        if mask.any():
            left=mask
            if view is not None:
                def among(spots):
                    big=cv.resize(spots.astype(np.uint8),(self.plan.lw,self.plan.lh),interpolation=cv.INTER_NEAREST)
                    return np.where(cv.dilate(big,np.ones((9,9),np.uint8))>0,mask,0).astype(np.uint8)
                left=among(view.bad>6)
                if (left>0).sum()>.04*(mask>0).sum():
                    # Pieces from different frames only match when the whole
                    # surroundings do.
                    left=among((view.bad>4)|(view.guess>0)) if view.level<3 else mask
                out=self.fill(image,mask,seen,[(view,1.)])
            if (left>0).sum()>.04*(mask>0).sum():
                out=self.paint(out,left,number)
                guess=m.shut(left)
            else:
                self.carried+=1
                guess=view.guess&m.shut(mask)
        return Key(number,out,cv.resize(out,(m.w,m.h),interpolation=cv.INTER_AREA),guess)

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
            view=self.compare(key,self.motion.flow(gray,cv.cvtColor(key.small,cv.COLOR_BGR2GRAY),shut),seen)
            if view.level<6 and view.lost<.03 and (found is None or view.level<found.level):
                found=view
        return found

    # ---- whole clip ------------------------------------------------------
    def run(self,source,sink):
        """Read all frames, write them without the added graphics."""
        if self.pen:
            source=self.pen.run(source)
        if not self.windows:
            # Only strokes, or nothing at all: no frame borrows from another
            # one, so the movement of the scene is not needed.
            count=0
            for image in source:
                sink(image)
                count+=1
            return count
        crew=ThreadPoolExecutor(3)
        ready=deque()
        ahead=deque()
        zero=np.zeros((self.motion.h,self.motion.w,2),np.float32)
        now={'key':None,'shift':None,'run':0}
        waiting=[]
        count=0

        def send(left):
            while len(ready)>left:
                sink(ready.popleft().result())

        def keep(image):
            ready.append(crew.submit(lambda:image))

        def work(item,last,after):
            """Runs beside the reader: compare with both finished frames."""
            seen=item['seen'].result()
            views=[]
            if last is not None:
                views.append((last[0] if isinstance(last[0],View) else self.compare(*last[0],seen),last[1]))
            if after is not None:
                views.append((self.compare(*after[0],seen),after[1]))
            self.shown+=1
            self.poor+=min([v.level for v,_ in views],default=60)>9
            return self.fill(item['image'],item['mask'],seen,views)

        def give(items,after=None):
            """Finish frames. Those before a new finished frame turn into it
            gradually, so a change of the background is not noticed."""
            shift,shifts=zero,{}
            if after is not None:
                for i in range(len(items)-1,-1,-1):
                    shift=shifts[i]=self.motion.add(items[i]['next'],shift)
            for i,item in enumerate(items):
                if not item['mask'].any():
                    keep(item['image'])
                    continue
                share=(i+1)/(len(items)+1)
                last=item['view'] or (item['from'] if item['from'] else None)
                ready.append(crew.submit(work,item,
                    None if last is None else (last,1-share if after is not None else 1.),
                    None if after is None else ((after,shifts[i]),share if last is not None else 1.)))

        def short():
            """A few frames between two tears: paint the middle one."""
            nonlocal waiting
            items,waiting=waiting,[]
            if now['key'] is None and any(i['mask'].any() for i in items) and self.pace(items[0]['number'])<2.5:
                n=len(items)//2
                item=items[n]
                key=self.finish(item['number'],item['image'],item['mask'],item['seen'].result())
                give(items[:n],key)
                keep(key.image)
                shift=zero
                for item in items[n+1:]:
                    shift=self.motion.add(item['pair'].result()[0],shift)
                    item['from']=(key,shift)
                items=items[n+1:]
            give(items)

        def step(item):
            """Decide where the background of this frame comes from."""
            nonlocal waiting
            back,_,torn=item['pair'].result() if item['pair'] else (None,None,True)
            seen=item['seen'].result()
            if torn:
                short()
                if now['key'] is not None:
                    self.old.append(now['key'])
                now.update(key=None,shift=None,run=0)
                self.shots+=1
            now['run']+=1
            key,new=now['key'],None
            here=item['number'],item['image'],item['mask'],seen
            empty=not item['mask'].any()
            if key is None:
                if empty:
                    new=self.finish(*here)
                elif now['run']>=self.SETTLE:
                    new=self.finish(*here,self.known(seen))
            else:
                shift=now['shift']=self.motion.add(back,now['shift'])
                apart=item['number']-key.number
                if empty:
                    # The scene itself is visible: the best background.
                    if apart>=4:
                        new=self.finish(*here)
                else:
                    view=self.compare(key,shift,seen)
                    late=min(6,max(1,.6*self.pace(item['number'])))
                    if view.level>2.5:
                        # Small errors of many moves add up: compare directly.
                        better=self.compare(key,self.direct(key,shift,seen),seen)
                        if better.level<.9*view.level:
                            view=better
                            now['shift']=better.shift
                    item['view']=view
                    if (view.level>5*late or view.lost>.02*late) and apart>=2*late:
                        new=self.finish(*here,view)
            if new is not None:
                give(waiting,new)
                waiting=[]
                now.update(key=new,shift=zero)
                keep(new.image)
                return
            waiting.append(item)
            if key is not None and len(waiting)>self.BLEND:
                give(waiting[:1])
                waiting=waiting[1:]

        def turn():
            item=ahead.popleft()
            after=item.pop('after',None)
            if after is not None:
                item['next']=after['pair'].result()[1]
            step(item)

        try:
            last=None
            for image in source:
                mask=self.plan.at(count/self.fps)
                item={'number':count,'image':image,'mask':mask,'pair':None,'next':None,'view':None,'from':None}
                item['seen']=crew.submit(self.motion.look,image,mask)
                if last is not None:
                    item['pair']=crew.submit(self.motion.pair,last['seen'],item['seen'])
                    last['after']=item
                ahead.append(item)
                last=item
                count+=1
                if len(ahead)>self.AHEAD:
                    turn()
                send(3*self.AHEAD)
            while ahead:
                turn()
            short()
            send(0)
            # Frames for which nothing fitted are seen as a smeared patch.
            if self.most and self.poor>.1*max(1,self.shown):
                raise Heavy('poor background')
        finally:
            crew.shutdown(wait=True,cancel_futures=True)
        return count


if __name__=='__main__':
    # Compile the painter for this very processor before the first clip.
    models=Models(folder())
    models.warm(Models.SHAPES+Models.SMALL)
    for net in models.nets.values():
        net.result()
    print('hazır',len(models.nets))
