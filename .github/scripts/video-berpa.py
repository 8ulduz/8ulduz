"""Remove source graphics before framing, branding or translation.

The original clip is the only source of replacement pixels. Work on
native-resolution regions, track the surrounding scene across frames and
inpaint only the parts which stay occluded. No stock or generated frames.
"""
from collections import deque
from concurrent.futures import ThreadPoolExecutor
import json
import math
import subprocess
import sys
import cv2 as cv
import numpy as np

cv.setNumThreads(1)
cv.ocl.setUseOpenCL(False)
FPS = 30


def rect(box, w, h, border=0):
    x, y, u, v = box
    return (max(0, math.floor(w*x+1e-6)-border), max(0, math.floor(h*y+1e-6)-border),
            min(w, math.ceil(w*(x+u)-1e-6)+border), min(h, math.ceil(h*(y+v)-1e-6)+border))


def region(frame, box):
    l,t,r,b=box
    return frame[t:b,l:r]


class Restore:
    def __init__(self,w,h,opt):
        self.w,self.h=w,h
        self.size=min(w,h)
        self.fresh=bool(opt.get('teze'))
        self.fps=opt.get('fps',FPS)
        self.until=opt.get('ortukSon') or math.inf
        self.protect=np.zeros((h,w),np.uint8)
        for box in opt['yazilar']:
            region(self.protect,rect(box,w,h))[:]=255
        self.boxes=[]
        for box in opt['ortuk']:
            pad=max(2,round(.005*self.size))
            l,t,r,b=rect(box,w,h,pad)
            margin=max(24,min(84 if self.fresh else 205,round(self.size*.32)))
            roi=(max(0,l-margin),max(0,t-margin),min(w,r+margin),min(h,b+margin))
            self.boxes.append(((l,t,r,b),roi))
        self.active=np.zeros((h,w),np.uint8)
        for box,_ in self.boxes:
            region(self.active,box)[:]=255
        self.active[self.protect!=0]=0
        self.clear=np.zeros_like(self.active)
        # The logo coordinates do not change during the clip. Reuse masks
        # across frames and donors. A protected caption is neither a motion
        # reference nor a source of pixels to paste onto the subject.
        self.masks=[]
        for _,roi in self.boxes:
            protected=region(self.protect,roi)
            blocked=cv.bitwise_or(region(self.active,roi),protected)
            self.masks.append((cv.bitwise_not(cv.dilate(blocked,None,iterations=3)),
                               cv.bitwise_not(cv.dilate(blocked,None,iterations=4)),
                               cv.bitwise_not(cv.dilate(protected,None,iterations=4))))

    def entry(self,im,i):
        return im,self.active if i/self.fps < self.until else self.clear

    def fix(self,cur,refs):
        im,mask=cur
        if mask is self.clear:
            return im
        result=im.copy()
        for (box,roi),(visible,known,after) in zip(self.boxes,self.masks):
            if not cv.countNonZero(region(mask,box)):
                continue
            src=region(im,roi)
            unknown=region(mask,roi)
            # Other graphics in this tracking window remain masked from
            # donors but have their own restoration pass and motion model.
            if self.fresh and len(self.boxes)>1:
                l,t,r,b=box
                x,y=roi[:2]
                own=np.zeros_like(unknown)
                own[t-y:b-y,l-x:r-x]=region(mask,box)
                unknown=own
            # Track textured points on the visible scene only. Reject cuts,
            # foreground mismatches and any pixel behind a donor's own text.
            gray=cv.cvtColor(src,cv.COLOR_BGR2GRAY)
            points=cv.goodFeaturesToTrack(gray,48 if self.fresh else 70,.012,6,mask=visible)
            fixed=src.copy()
            left=unknown.copy()
            if points is not None and len(points)>=5:
                for dist,image,hidden in refs:
                    if cv.countNonZero(left)==0:
                        break
                    other=region(image,roi)
                    target=cv.cvtColor(other,cv.COLOR_BGR2GRAY)
                    q,ok,err=cv.calcOpticalFlowPyrLK(gray,target,points,None,winSize=(17,17),maxLevel=2 if self.fresh else 3,
                        criteria=(cv.TERM_CRITERIA_COUNT | cv.TERM_CRITERIA_EPS,14,.05))
                    good=((ok==1)&(err<17)).ravel()
                    if good.sum()<5:
                        continue
                    mat,inliers=cv.estimateAffinePartial2D(points[good],q[good],ransacReprojThreshold=1.8,maxIters=100)
                    if mat is None or inliers.sum()<max(5,.55*good.sum()) or not (.90<mat[0,0]<1.11) or abs(mat[0,1])>.12:
                        continue
                    wh=gray.shape[::-1]
                    # Under four pixels of displacement the whole logo
                    # stays behind the donor's four-pixel exclusion margin.
                    # A frame after the graphic disappears is still usable.
                    if hidden is mask:
                        dx=abs(mat[0,0]-1)*wh[0]+abs(mat[0,1])*wh[1]+abs(mat[0,2])
                        dy=abs(mat[1,0])*wh[0]+abs(mat[1,1]-1)*wh[1]+abs(mat[1,2])
                        if max(dx,dy)<4:
                            continue
                    valid=cv.warpAffine(after if hidden is self.clear else known,mat,wh,
                                        flags=cv.WARP_INVERSE_MAP|cv.INTER_NEAREST)
                    missing=cv.bitwise_and(left,valid)
                    if not cv.countNonZero(missing):
                        continue
                    patch=cv.warpAffine(other,mat,wh,flags=cv.WARP_INVERSE_MAP|cv.INTER_LINEAR)
                    # A timed graphic may still be fading in a nominally
                    # clean donor. Do not copy an identical graphic back.
                    if max(cv.mean(cv.absdiff(src,patch),mask=missing)[:3])<9:
                        continue
                    dif=cv.absdiff(gray,cv.cvtColor(patch,cv.COLOR_BGR2GRAY))
                    common=cv.bitwise_and(visible,valid)
                    if cv.countNonZero(common)<200 or cv.mean(dif,mask=common)[0]>15:
                        continue
                    # Do not pull moving objects across a boundary.
                    bad=cv.bitwise_and(cv.threshold(dif,32,255,cv.THRESH_BINARY)[1],common)
                    bad=cv.dilate(bad,None,iterations=4)
                    missing[bad>0]=0
                    cv.copyTo(patch,missing,fixed)
                    left[missing>0]=0
            if cv.countNonZero(left):
                # Continue thin vertical structures such as posts and wires
                # when both sides of the missing strip visibly agree.
                ys,xs=np.nonzero(left)
                u,v=ys.min()-1,ys.max()+1
                if u>=0 and v<len(left) and v-u<.4*self.size:
                    same=np.max(cv.absdiff(fixed[u],fixed[v]),axis=1)<23
                    trusted=same[xs]
                    if trusted.any():
                        yy,xx=ys[trusted],xs[trusted]
                        k=((yy-u)/(v-u))[:,None]
                        fixed[yy,xx]=fixed[u,xx]*(1-k)+fixed[v,xx]*k
                        left[yy,xx]=0
                if cv.countNonZero(left):
                    radius=max(2,min(3 if self.fresh else 6,round(self.size*.006)))
                    fixed=cv.inpaint(fixed,left,radius,cv.INPAINT_TELEA)
            # Exact mask: a surrounding rectangular area is never pasted.
            cv.copyTo(fixed,unknown,region(result,roi))
        return result


def middle(values,weights):
    """Median in which every value counts as much as its weight."""
    order=np.argsort(values)
    total=np.cumsum(np.asarray(weights,np.float64)[order])
    return float(np.asarray(values)[order][np.searchsorted(total,total[-1]/2)])


class Captions:
    """Lettering whose text changes: letters are looked for in every frame.

    A line is recognised by its own colour, letter size and height on the
    screen, so it may be wider than the measured box. Only the letters with
    their outline are filled, and nothing is touched while no text is shown.
    """
    SPAN=3

    def __init__(self,colours,h,rows,cover=None):
        self.colours,self.h,self.rows,self.cover=colours,h,rows,cover
        self.reach,self.plate,self.far=2,None,46
        # Without a common colour the strokes are found by their contrast.
        self.kernel=self.columns=None
        self.queue=[]
        self.first=0
        self.size=[]

    @staticmethod
    def near(image,colour,far=46):
        return cv.inRange(image,tuple(float(v-far) for v in colour),tuple(float(v+far) for v in colour))

    @staticmethod
    def lines(mask,h,rows=None):
        """Letters which stand in a row, without loose marks of the same colour."""
        n,label,stat,_=cv.connectedComponentsWithStats(mask,connectivity=8)
        x,y,w,t,a=stat.T
        tall=(t>=.42*h)&(t<=2.6*h)&(w<=9*h)&(a>=.09*w*t)
        tall[0]=False
        if not tall.any():
            return None,[]
        row=(tall*255).astype(np.uint8)[label]
        row=cv.morphologyEx(row,cv.MORPH_CLOSE,np.ones((1,max(3,round(1.2*h))|1),np.uint8))
        found=[]
        for lx,ly,lw,lt,_ in cv.connectedComponentsWithStats(row,connectivity=8)[2][1:]:
            if not .5*h<=lt<=2.8*h or lw<.9*h or rows and not rows[0]<=ly+lt/2<=rows[1]:
                continue
            own=tall&(x>=lx-1)&(x+w<=lx+lw+1)&(y>=ly-1)&(y+t<=ly+lt+1)
            if own.sum()<2 and lw<1.6*h or a[own].sum()<.06*lw*lt:
                continue
            found.append((lx,ly,lw,lt))
        if not found:
            return None,[]
        keep=np.zeros(n,bool)
        cx,cy=x+w/2,y+t/2
        for lx,ly,lw,lt in found:
            keep|=(cx>lx-.4*h)&(cx<lx+lw+.4*h)&(cy>ly-.5*h)&(cy<ly+lt+.5*h)&(t<=2.6*h)&(w<=9*h)
        keep[0]=False
        return (keep*255).astype(np.uint8)[label],found

    def letters(self,image):
        total,lines=None,[]
        masks=[self.near(image,colour,self.far) for colour in self.colours]
        if self.kernel is not None:
            masks=[(hat>60).astype(np.uint8)*255 for hat in Erase.hats(image,self.kernel)]
            for mask in masks:
                mask[:,:self.columns[0]]=0
                mask[:,self.columns[1]:]=0
        for mask in masks:
            if self.cover is not None:
                mask[self.cover]=0
            part,found=self.lines(mask,self.h,self.rows)
            if found:
                total=part if total is None else cv.bitwise_or(total,part)
                lines+=found
        return total,lines

    def hole(self,image):
        """Letters with their outline, or None in a frame without captions."""
        total,lines=self.letters(image)
        if total is None:
            return None
        side=2*self.reach+1
        total=cv.dilate(total,cv.getStructuringElement(cv.MORPH_ELLIPSE,(side,side)))
        if self.plate is not None:
            # The plate behind the letters grows and shrinks with the text.
            room=np.zeros_like(total)
            for x,y,w,t in lines:
                d=round(.9*self.h)
                room[max(0,y-d):y+t+d,max(0,x-d):x+w+d]=255
            back=cv.bitwise_and(cv.bitwise_or(self.near(image,self.plate,26),total),room)
            n,label=cv.connectedComponents(back)
            own=np.zeros(n,np.uint8)
            own[np.unique(label[total>0])]=255
            own[0]=0
            total=cv.morphologyEx(own[label],cv.MORPH_CLOSE,np.ones((5,5),np.uint8))
            total=cv.dilate(total,np.ones((5,5),np.uint8))
        if self.cover is not None:
            total[self.cover]=0
        return total

    def watch(self,image):
        self.queue.append(self.hole(image))
        self.size.append(0 if self.queue[-1] is None else cv.countNonZero(self.queue[-1]))

    def take(self,image,n):
        return self.at(n) if n<len(self.queue) else self.hole(image)

    def forget(self,n):
        """Frames before this one are not needed any more."""
        for i in range(self.first,min(n,len(self.queue))):
            self.queue[i]=None
        self.first=max(self.first,n)

    def at(self,n):
        """Captions fade in and out, so the frames around this one count too."""
        total=None
        for i in range(max(0,n-self.SPAN),min(len(self.queue),n+self.SPAN+1)):
            mask=self.queue[i]
            if mask is not None:
                total=mask if total is None else cv.bitwise_or(total,mask)
        return total


class Erase:
    """Delete text which the source added on top of the footage.

    Letters are found pixel by pixel from frames across the whole clip and only
    their strokes are filled from the surrounding picture. A solid caption
    panel hides everything behind it, so the picture next to the panel is
    continued over it with soft edges. No coloured plate is ever drawn.
    """
    def __init__(self,w,h,boxes,samples,protect=None,force=0,rows=None):
        self.w,self.h,self.size=w,h,min(w,h)
        # Rows of the footage itself. A cropped source template is no donor.
        self.top,self.bottom=rows or (0,h)
        self.k=2 if self.size>=1000 else 1
        self.jobs=[]
        self.now=0
        self.closed=None
        for box in boxes:
            self.add(self.whole(box,samples,protect),samples,protect,force)
        self.order()

    def add(self,box,samples,protect,force=0,only=None):
        # A box in which nothing is separable is retried with finer limits.
        # A faint logo is not lettering which can be cut out: only='text'
        # accepts strong strokes and leaves the rest to neighbouring frames.
        for level in range(force,1 if only else 3):
            job=self.plan(box,samples,protect,level,only is not None)
            # A measured box may cut an emoji or a letter in two.
            for _ in range(2):
                if not job or job[0]!='text' or not job[4]:
                    break
                wider=self.plan(job[4],samples,protect,level,only is not None)
                if not wider or wider[0]!='text':
                    break
                job=wider
            if job:
                if only and job[0]!=only:
                    return False
                self.jobs.append(job)
                return True
        return False

    def order(self):
        # Letters first: a panel continues footage which is already clean.
        self.jobs.sort(key=lambda j:j[0]=='panel')

    def small(self,image,interpolation=cv.INTER_AREA):
        h,w=image.shape[:2]
        return cv.resize(image,(max(1,w//self.k),max(1,h//self.k)),interpolation=interpolation)

    @staticmethod
    def hats(image,kernel):
        # Lettering brighter and darker than what surrounds it.
        return (cv.morphologyEx(image,cv.MORPH_TOPHAT,kernel).max(axis=2),
                cv.morphologyEx(image,cv.MORPH_BLACKHAT,kernel).max(axis=2))

    def crop(self,box,samples,up):
        """Rows of the box with a margin, reduced, and the box inside them."""
        l,t,r,b=rect(box,self.w,self.h,max(2,round(.006*self.size)))
        k=self.k
        T,B=max(0,t-up),min(self.h,b+up)
        inner=(slice((t-T)//k,max((t-T)//k+1,(b-T)//k)),slice(l//k,max(l//k+1,r//k)))
        return T,B,inner,[self.small(s[T:B]) for s in samples]

    def whole(self,box,samples,protect=None):
        """A measured box often ends in the middle of a line or misses the small
        second line of a mark. Return the box of all text added together."""
        box=list(box)
        for _ in range(3):
            wider=self.widen(box,samples,protect)
            if wider is None:
                break
            box=wider
        return box

    def widen(self,box,samples,protect):
        size,k=self.size,self.k
        l,t,r,b=rect(box,self.w,self.h)
        if r-l<4 or b-t<4 or len(samples)<5:
            return None
        T,B,inner,crops=self.crop(box,samples,round(max(.05*size,min(b-t,.12*size))))
        ring=np.ones(crops[0].shape[:2],bool)
        ring[inner]=False
        if ring.sum()<20:
            return None
        both=[self.hats(c,self.kernel()) for c in crops]
        found=self.find(crops,both,inner,ring,[42,60,84],.65)
        if found is None:
            return None
        _,seen,shown,look,around,limit,tone=found
        chosen=np.stack([c for c,ok in zip(crops,shown) if ok])
        drift=np.median(np.abs(chosen.astype(np.int16)-look).max(axis=3),axis=0)
        still=np.mean([b[tone]>.6*limit for b,ok in zip(both,shown) if ok],axis=0)>=.6
        still&=drift<26
        if protect is not None:
            still[self.small(protect[T:B],cv.INTER_NEAREST)!=0]=False
        _,_,stat,_=cv.connectedComponentsWithStats(seen,connectivity=8)
        stat=stat[1:][stat[1:,4]>=4]
        if not len(stat):
            return None
        h=min(max(middle(stat[:,3],stat[:,4]),.012*size/k),.12*size/k)
        n,label,stat,_=cv.connectedComponentsWithStats(still.astype(np.uint8),connectivity=8)
        x,y,w,high,a=stat.T
        good=(w<.35*self.w/k)&(high<=2.5*h)&(a>=3)
        # Only what was added stays in place while the scene moves. In a still
        # scene the colour and the size of the measured letters decide.
        moving=shown.sum()>=5 and (drift[ring]<20).mean()<.35
        if not moving:
            fill=np.median(look[seen>0],axis=0)
            same=np.abs(look.astype(np.int16)-fill).max(axis=2)<50
            good&=(np.bincount(label.ravel(),same.ravel(),n)>.5*a)&(high>=.3*h)&(high<=1.8*h)
        good[0]=False
        keep=good[label]|(seen>0)
        reach=[max(3,round(v*h))|1 for v in ((.9,1.2) if moving else (.5,.8))]
        _,parts=cv.connectedComponents(cv.dilate(keep.astype(np.uint8),np.ones(reach,np.uint8)))
        keep&=np.isin(parts,np.unique(parts[seen>0]))
        ys,xs=np.nonzero(keep)
        x0,y0,x1,y1=k*xs.min()-2,T+k*ys.min()-2,k*xs.max()+k+2,T+k*ys.max()+k+2
        if x0>=l-3 and y0>=t-3 and x1<=r+3 and y1<=b+3:
            return None
        x0,y0,x1,y1=max(0,min(l,x0)),max(0,min(t,y0)),min(self.w,max(r,x1)),min(self.h,max(b,y1))
        if y1-y0>max(2.5*(b-t),b-t+.1*size) or (x1-x0)*(y1-y0)>.4*self.w*self.h:
            return None
        return [x0/self.w,y0/self.h,(x1-x0)/self.w,(y1-y0)/self.h]

    def kernel(self):
        side=max(5,round(.055*self.size/self.k))|1
        return cv.getStructuringElement(cv.MORPH_ELLIPSE,(side,side))

    def captions(self,box,samples,protect=None):
        """Lettering in the measured rows: its colour, its size and the frames
        which show it. Its lines may be wider than the measured box."""
        size,k=self.size,self.k
        l,t,r,b=rect(box,self.w,self.h)
        if r-l<4 or b-t<4 or len(samples)<5:
            return None
        T,B,inner,crops=self.crop(box,samples,round(1.6*(b-t)))
        first,last=inner[0].start,inner[0].stop
        tall=last-first
        cover=None if protect is None else self.small(protect[T:B],cv.INTER_NEAREST)!=0
        rows=(first-.35*tall,last+.35*tall)
        away=np.ones(crops[0].shape[:2],bool)
        away[max(0,round(rows[0])):round(rows[1])]=False
        if cover is not None:
            away&=~cover
        # Colours of strokes which are frequent in these rows only.
        votes=np.zeros((16,16,16),np.float32)
        strong=[np.maximum(*self.hats(c,self.kernel()))>72 for c in crops]
        def share(code,mask,zone):
            part=np.bincount(code[zone][mask[zone]],minlength=4096).reshape(16,16,16)/max(1,mask[zone].size)
            part=np.pad(part,1)
            for axis in range(3):
                part=part+np.roll(part,1,axis)+np.roll(part,-1,axis)
            return part[1:-1,1:-1,1:-1]
        for c,mask in zip(crops,strong):
            code=(c>>4).astype(np.int32)
            code=code[:,:,0]*256+code[:,:,1]*16+code[:,:,2]
            extra=share(code,mask,inner)
            if away.sum()>50:
                extra=extra-1.5*share(code,mask,away)
            votes+=np.clip(extra,0,.02)
        options=[]
        for _ in range(6):
            at=np.unravel_index(votes.argmax(),votes.shape)
            if votes[at]<.006:
                break
            votes[tuple(slice(max(0,v-1),v+2) for v in at)]=0
            colour=np.array(at)*16+8.
            part=[c[inner][mask[inner]&(Captions.near(c[inner],colour,30)>0)] for c,mask in zip(crops,strong)]
            part=np.concatenate(part)
            if len(part)>=12:
                options.append(np.median(part,axis=0))
        best=None
        for colour in options:
            masks=[Captions.near(c,colour) for c in crops]
            if cover is not None:
                for mask in masks:
                    mask[cover]=0
            stat=np.concatenate([cv.connectedComponentsWithStats(np.ascontiguousarray(m[inner[0]]))[2][1:] for m in masks])
            stat=stat[(stat[:,4]>=6)&(stat[:,3]<=.11*size/k)]
            if len(stat)<6:
                continue
            h=middle(stat[:,3],stat[:,4])
            if h<.011*size/k:
                continue
            shown,score=[None]*len(masks),0
            for i,mask in enumerate(masks):
                part,found=Captions.lines(mask,h,rows)
                if not found:
                    continue
                # A pattern of the scene is found above and below as well.
                count=cv.countNonZero(part)
                other=[Captions.lines(mask,h,z)[0] for z in ((rows[0]-1.3*tall,rows[0]),(rows[1],rows[1]+1.3*tall))]
                count-=sum(cv.countNonZero(o) for o in other if o is not None)/2
                if count>0:
                    shown[i]=(part,found)
                    score+=min(count,.2*tall*tall*8)
            frames=[i for i,s in enumerate(shown) if s]
            if len(frames)>=3 and (best is None or score>best[0]):
                best=score,colour,h,shown,frames
        if best is None:
            return None
        score,colour,h,shown,frames=best
        brush=np.ones((5,5),np.uint8)
        wide={i:cv.dilate(shown[i][0],brush)>0 for i in frames}
        def same(a,b):
            return (wide[a]&wide[b]).sum()>=.5*(wide[a]|wide[b]).sum()
        texts=1+sum(not same(a,b) for a,b in zip(frames,frames[1:]))
        # How much of the time the most frequent text is on the screen.
        share=max(sum(same(a,b) for b in frames) for a in frames)/len(frames)
        # A title which never leaves the screen is not a caption, even when
        # bright scenery around it makes its letters look different.
        stay=np.mean([Captions.near(c,colour,60)>0 for c in crops],axis=0)>=.8
        stay,_=Captions.lines((stay*255).astype(np.uint8),h,rows)
        usual=np.median([cv.countNonZero(shown[i][0]) for i in frames])
        if stay is not None and cv.countNonZero(stay)>=.3*usual:
            texts,share=1,1.
        # Speakers may have captions of different colours.
        colours=[colour]
        for other in options:
            if len(colours)<3 and all(np.abs(other-c).max()>60 for c in colours):
                extra=0
                for i,c in enumerate(crops):
                    if shown[i]:
                        continue
                    mask=Captions.near(c,other)
                    if cover is not None:
                        mask[cover]=0
                    extra+=bool(Captions.lines(mask,h,rows)[1])
                if extra>=max(3,.3*len(frames)):
                    colours.append(other)
        text=Captions(colours,h,rows,cover)
        self.outline(text,[(crops[i],shown[i][0]) for i in frames])
        boxes=np.array([(x,y,x+w,y+v) for i in frames for x,y,w,v in shown[i][1]])
        x0,y0=boxes[:,:2].min(axis=0)-text.reach
        x1,y1=boxes[:,2:].max(axis=0)+text.reach
        area=[max(0,k*x0),max(0,T+k*y0),min(self.w,k*x1),min(self.h,T+k*y1)]
        return text,(T,B),texts,len(frames),area,share

    @staticmethod
    def outline(text,frames):
        """How far the contour and the shadow of the letters reach, and the
        colour of the plate behind them."""
        far=max(6,round(.55*text.h))
        level=np.zeros((len(frames),far))
        plates=[]
        for i,(image,mask) in enumerate(frames):
            gap=cv.distanceTransform(255-mask,cv.DIST_L2,5)
            gray=image.mean(axis=2)
            for d in range(far):
                ring=(gap>d)&(gap<=d+1)
                level[i,d]=gray[ring].mean() if ring.any() else level[i,d-1]
        level=level.mean(axis=0)
        base=level[-max(2,far//4):].mean()
        off=np.abs(level-base)
        wide=np.flatnonzero(off>max(6,.22*off.max()))
        text.reach=int(min(max(2,(wide.max() if len(wide) else 0)+2),max(3,round(.5*text.h))))
        for image,mask in frames:
            gap=cv.distanceTransform(255-mask,cv.DIST_L2,5)
            ring=image[(gap>text.reach)&(gap<=text.reach+max(2,.22*text.h))]
            if len(ring)>=20:
                colour=np.median(ring,axis=0)
                if np.median(np.abs(ring-colour).max(axis=1))<12:
                    plates.append(colour)
        if len(plates)>=.7*len(frames) and np.median(np.abs(np.array(plates)-np.median(plates,axis=0)).max(axis=1))<14:
            text.plate=np.median(plates,axis=0)

    def live(self,box,samples,protect,force=0):
        """Captions which replace each other while the clip runs."""
        found=self.captions(box,samples,protect)
        if not found or found[2]<2 or found[5]>.7:
            return None
        text,(T,B)=found[:2]
        text.reach+=2*force
        text.far+=12*force
        return ('live',(0,T,self.w,B),text,None,None)

    def strokes(self,box,samples,protect,force):
        """Changing text without a common colour, found by contrast alone."""
        l,t,r,b=rect(box,self.w,self.h)
        T,B,inner,crops=self.crop(box,samples,round(.6*(b-t)))
        stat=np.concatenate([cv.connectedComponentsWithStats((np.maximum(*self.hats(c,self.kernel()))[inner]>72).astype(np.uint8))[2][1:] for c in crops])
        stat=stat[(stat[:,4]>=6)&(stat[:,3]<=.11*self.size/self.k)]
        if len(stat)<6:
            return None
        h=max(middle(stat[:,3],stat[:,4]),.011*self.size/self.k)
        tall=inner[0].stop-inner[0].start
        cover=None if protect is None else self.small(protect[T:B],cv.INTER_NEAREST)!=0
        text=Captions([],h,(inner[0].start-.2*tall,inner[0].stop+.2*tall),cover)
        text.kernel=self.kernel()
        text.columns=(max(0,round(inner[1].start-2*h)),round(inner[1].stop+2*h))
        text.reach=max(2,round(.15*h))+2*force
        return ('live',(0,T,self.w,B),text,None,None)

    def zone(self,box,samples):
        """The box with a margin: where it is, the box inside it, the reduced
        pictures and the picture around the box."""
        size,k=self.size,self.k
        l,t,r,b=rect(box,self.w,self.h,max(2,round(.006*size)))
        if r-l<4 or b-t<4 or not samples:
            return None
        grow=round(.05*size)
        L,T,R,B=max(0,l-grow),max(0,t-grow),min(self.w,r+grow),min(self.h,b+grow)
        crops=[self.small(s[T:B,L:R]) for s in samples]
        inner=(slice((t-T)//k,max((t-T)//k+1,(b-T)//k)),slice((l-L)//k,max((l-L)//k+1,(r-L)//k)))
        ring=np.ones(crops[0].shape[:2],bool)
        ring[inner]=False
        if ring.sum()<20:
            ring[:]=True
        return (L,T,R,B),inner,crops,ring

    def strip(self,zone):
        (_,T,_,_),inner,crops,ring=zone
        return self.band(crops,inner,ring,round(.05*self.size/self.k),(self.top-T)//self.k,(self.bottom-T)//self.k)

    def plan(self,box,samples,protect,force,strong=False):
        size,k=self.size,self.k
        zone=self.zone(box,samples)
        if not zone:
            return None
        (L,T,R,B),inner,crops,ring=zone
        # Raise or lower the contrast until only lettering is selected. The
        # whole box is never smeared when no lettering can be separated.
        limits=([42,60,84,30],[28,20,45],[16,12,30])[force]
        if strong:
            limits=[42,60,84]
        steady=(.65,.5,.4)[force]
        both=[self.hats(c,self.kernel()) for c in crops]
        if not strong:
            strip=self.strip(zone)
            if strip:
                return self.cover(strip,L,T,protect)
            captions=self.live(box,samples,protect,force)
            if captions:
                return captions
        found=self.find(crops,both,inner,ring,limits,steady,strong)
        if not strong and self.changing(both,inner,ring,found,size/k):
            # Never a blurred block over the scene: only the letters go.
            return self.strokes(box,samples,protect,force)
        if found is None:
            return None
        _,seen,shown,look,around,limit,tone=found
        # Fainter letters of the same faint mark: weak strokes which stay in
        # place. Around strong lettering the same strokes are the footage.
        chosen=np.stack([c for c,ok in zip(crops,shown) if ok])
        drift=np.median(np.abs(chosen.astype(np.int16)-look).max(axis=3),axis=0)
        moving=len(chosen)>=5 and (drift[ring]<20).mean()<.35
        faint=np.abs(look[seen>0].astype(np.int16)-around).max(axis=1).mean()<130
        weak=np.mean([b[tone]>.4*limit for b,ok in zip(both,shown) if ok],axis=0)>=.75
        weak&=seen==0
        inside,outside=weak[inner].mean(),weak[ring].mean()
        if (faint or moving) and inside>1.6*outside+.004 and inside<.4:
            seen[inner][weak[inner]]=255
        elif strong and weak[inner].sum()>.5*(seen[inner]>0).sum():
            return None
        still=drift<10
        # The contour drawn around letters has the opposite tone.
        other=np.stack([b[1-tone]>limit for b,ok in zip(both,shown) if ok]).mean(axis=0)>=steady
        edge=other&(drift<28)&(np.abs(look.astype(np.int16)-around).max(axis=2)>45)
        near=max(3,round(.03*size/k))|1
        edge&=cv.dilate(seen,np.ones((near,near),np.uint8))>0
        frame=np.zeros(seen.shape,bool)
        frame[inner]=True
        seen[edge&frame]=255
        if moving:
            # The scene moves, so a spot with the colour of the letters which
            # never changes is a letter as well.
            fill=np.median(look[seen>0],axis=0)
            seen[frame&(drift<18)&(np.abs(look.astype(np.int16)-fill).max(axis=2)<42)]=255
        for calm in (10,20):
            self.solid(look,drift<calm,around,seen,ring,frame,size/k)
        panel=self.panel(look,still,seen,inner,round(.05*size/k))
        if panel is None:
            self.label(look,drift,around,seen,ring,frame,size/k)
            join=max(3,round(.008*size/k))|1
            seen=cv.morphologyEx(seen,cv.MORPH_CLOSE,np.ones((join,join),np.uint8))
            outline,_=cv.findContours(seen,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE)
            # Fill letters and emoji, but not a ring of footage around a line.
            tall=.09*size/k
            cv.drawContours(seen,[c for c in outline if cv.boundingRect(c)[3]<tall],-1,255,-1)
            # An emoji is outlined only in part when it matches the scene.
            for c in outline:
                cw,ch=cv.boundingRect(c)[2:]
                if min(cw,ch)>.028*size/k and max(cw,ch)<tall and .55<cw/ch<1.8:
                    cv.drawContours(seen,[cv.convexHull(c)],-1,255,-1)
            wide=max(3,round((.022 if force else .017)*size/k))|1
            seen=cv.dilate(seen,cv.getStructuringElement(cv.MORPH_ELLIPSE,(wide,wide)))
            mask=seen
            cut=self.cut(box,look,drift,around,mask,inner,ring,size/k)
            if protect is not None:
                mask[self.small(protect[T:B,L:R],cv.INTER_NEAREST)!=0]=0
            alpha=cv.resize(cv.GaussianBlur(mask,(3,3),0),(R-L,B-T),interpolation=cv.INTER_LINEAR)
            return ('text',(L,T,R,B),mask,alpha.astype(np.float32)[:,:,None]/255,cut)
        return self.cover(panel,L,T,protect)

    @staticmethod
    def find(crops,both,inner,ring,limits,steady,strong=False):
        """The limit and the tone at which only lettering is selected."""
        found=None
        for limit in limits:
            for tone in (0,1):
                hits=np.stack([b[tone]>limit for b in both])
                freq=hits.mean(axis=0)
                peak=np.percentile(freq[inner],98)
                if peak*len(crops)<2 and len(crops)>2:
                    continue
                # Lettering repeats at one place; footage behind it does not.
                # Its strongest pixels tell in which frames the text is shown.
                seeds=np.zeros(freq.shape,bool)
                seeds[inner]=freq[inner]>=.8*peak
                shown=hits[:,seeds].mean(axis=1)>=.5
                if shown.sum()<min(2,len(crops)):
                    continue
                seen=np.zeros(freq.shape,np.uint8)
                seen[inner]=(hits[shown].mean(axis=0)[inner]>=steady)*255
                area=seen[inner]>0
                part=area.mean()
                if not .004<part<.55:
                    continue
                look=np.median(np.stack([c for c,ok in zip(crops,shown) if ok]),axis=0).astype(np.uint8)
                around=np.median(look[ring],axis=0)
                # Gaps between letters have the colour of the surroundings.
                apart=np.abs(look[seen>0].astype(np.int16)-around).max(axis=1).mean()
                # Lettering reaches across its box, stray highlights do not.
                bins=np.array_split(area.any(axis=0),min(12,area.shape[1]))
                lines=np.array_split(area.any(axis=1),min(12,area.shape[1]))
                wide=min(np.mean([b.any() for b in bins]),1.2*np.mean([b.any() for b in lines if b.size]))
                if strong and wide<.6:
                    continue
                score=apart*min(1,wide/.7)**2*(1 if part<.4 else .6)*(1+.25*(limit>=limits[1]))
                if found is None or score>found[0]:
                    found=score,seen,shown,look,around,limit,tone
        return found

    def cover(self,panel,L,T,protect):
        k,size=self.k,self.size
        x,y,u,v=panel
        area=(L+x*k,T+y*k,min(self.w,L+u*k+k),min(self.h,T+v*k+k))
        x,y,u,v=area
        soft=max(2,round(.012*size))
        X,Y,U,V=max(0,x-soft),max(0,y-soft),min(self.w,u+soft),min(self.h,v+soft)
        alpha=np.zeros((V-Y,U-X),np.float32)
        alpha[y-Y:v-Y,x-X:u-X]=1
        ramp=cv.blur(cv.dilate(alpha,np.ones((soft|1,soft|1),np.uint8)),(soft|1,soft|1))
        alpha=np.maximum(alpha,ramp)
        if protect is not None:
            alpha[protect[Y:V,X:U]!=0]=0
        return ('panel',(X,Y,U,V),(x,y,u,v),alpha[:,:,None],None)

    def cut(self,box,look,drift,around,seen,inner,ring,size):
        """The box widened on the sides where added graphics cross its border,
        or None. Only what stands still in a moving scene is trusted."""
        if (drift[ring]<20).mean()>=.35:
            return None
        rows,cols=inner
        h,w=look.shape[:2]
        fixed=((drift<16)&(np.abs(look.astype(np.int16)-around).max(axis=2)>45)).astype(np.uint8)
        fixed=cv.morphologyEx(fixed,cv.MORPH_OPEN,np.ones((3,3),np.uint8))
        _,_,stats,_=cv.connectedComponentsWithStats(fixed,connectivity=4)
        x,y,u,v=box
        l,t,r,b=x,y,x+u,y+v
        far=.08*self.size
        for cx,cy,cw,ch,area in stats[1:]:
            if max(cw,ch)>.17*size or area<.0002*size*size:
                continue
            # It must reach both into the box and out of it.
            if cx+cw<=cols.start+1 or cx>=cols.stop-1 or cy+ch<=rows.start+1 or cy>=rows.stop-1:
                continue
            if cx<cols.start-1: l=x-far/self.w
            if cx+cw>cols.stop+1: r=x+u+far/self.w
            if cy<rows.start-1: t=y-far/self.h
            if cy+ch>rows.stop+1: b=y+v+far/self.h
        if (l,t,r,b)==(x,y,x+u,y+v):
            return None
        l,t,r,b=max(0,l),max(0,t),min(1,r),min(1,b)
        return [l,t,r-l,b-t]

    @staticmethod
    def band(crops,inner,ring,reach,first,last):
        """Caption strip whose text changes: its borders stay in the same rows
        while the scene around it moves."""
        rows,cols=inner
        h,w=crops[0].shape[:2]
        t,b,l,r=rows.start,min(rows.stop,h),cols.start,min(cols.stop,w)
        lines=[]
        for c in crops:
            grad=np.zeros((h,w),np.uint8)
            grad[1:-1]=np.abs(c[2:].astype(np.int16)-c[:-2]).max(axis=2)>16
            edge=cv.dilate(grad,np.ones((3,1),np.uint8))[:,l:r]
            # A row of letters is broken by gaps, the edge of a strip is not.
            long=cv.morphologyEx(edge,cv.MORPH_OPEN,np.ones((1,max(8,round(.3*(r-l)))),np.uint8))
            lines.append((edge.mean(axis=1)>.7)&(long.mean(axis=1)>.5))
        lines=np.stack(lines)
        often=lines.mean(axis=0)
        near=max(2,round(.3*(b-t)))
        def border(start,stop,outer):
            ok=[y for y in range(max(0,start),min(h,stop)) if often[y]>=.4 and lines[:,y].sum()>2]
            return (min(ok) if outer<0 else max(ok)) if ok else None
        top=border(t-reach,t+near,-1)
        low=border(b-near,b+reach,1)
        if top is None and low is None:
            return None
        mark=lines[:,low if top is None else top]
        # A strip at the very edge of the footage has one border only.
        if top is None and t-first<=reach:
            top=max(0,first)
        if low is None and last-b<=reach:
            low=min(h,last)
        if top is None or low is None or low-top<=.4*(b-t):
            return None
        chosen=np.stack([c for c,ok in zip(crops,mark) if ok]).astype(np.int16)
        drift=np.median(np.abs(chosen-np.median(chosen,axis=0)).max(axis=3),axis=0)
        # Straight lines of a still scene are not a caption.
        return None if (drift[ring]<20).mean()>=.4 else (l,top,r,low)

    @staticmethod
    def changing(both,inner,ring,found,size):
        """Captions replace each other, so no single set of letters is enough:
        in many frames strong strokes lie outside the letters found."""
        # Strong strokes of the same tone only, so texture does not count.
        seen=found[1] if found else None
        marks=[(b[found[6]] if found else np.maximum(*b))>84 for b in both]
        if len(marks)<5:
            return False
        # What stays in place belongs to one caption or to a still scene.
        left=np.mean(marks,axis=0)<.6
        if seen is not None:
            side=max(3,round(.015*size))|1
            left&=cv.dilate(seen,np.ones((side,side),np.uint8))==0
        def missed(m):
            loose=(m&left)[inner].mean()
            return loose>max(.03,.25*m[inner].mean()) and loose>2*m[ring].mean()
        return np.mean([missed(m) for m in marks])>=.35

    @staticmethod
    def solid(look,still,around,seen,ring,frame,size):
        # Emoji are too wide to be strokes. They stand still while the footage
        # around them moves, and lie wholly inside the measured box.
        if still[ring].mean()>=.5:
            return
        blob=(still&frame&(np.abs(look.astype(np.int16)-around).max(axis=2)>30)).astype(np.uint8)
        blob=cv.morphologyEx(blob,cv.MORPH_OPEN,np.ones((3,3),np.uint8))
        shapes,_=cv.findContours(blob,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE)
        for c in shapes:
            w,h=cv.boundingRect(c)[2:]
            if .02*size<min(w,h) and max(w,h)<.17*size and .55<w/h<1.8 and cv.contourArea(c)>.45*w*h:
                cv.drawContours(seen,[cv.convexHull(c)],-1,255,-1)

    @staticmethod
    def label(look,drift,around,seen,ring,frame,size):
        # Letters may stand on a small label. In a moving scene everything
        # which stays in place and touches the letters was added with them.
        # In a still scene only a clear contrast right at the letters counts.
        moving=(drift[ring]<20).mean()<.4
        area=frame
        if not moving:
            side=max(3,round(.05*size))|1
            area=frame&(cv.dilate(seen,np.ones((side,side),np.uint8))>0)
        fixed=((drift<24)&area&(np.abs(look.astype(np.int16)-around).max(axis=2)>(30 if moving else 55)))|(seen>0)
        _,parts=cv.connectedComponents(fixed.astype(np.uint8),connectivity=4)
        own=np.unique(parts[seen>0])
        seen[np.isin(parts,own[own>0])]=255

    def panel(self,look,still,seen,inner,reach):
        """Bounds of a caption panel, or None when letters sit on the footage."""
        rows,cols=inner
        t,b,l,r=rows.start,min(rows.stop,look.shape[0]),cols.start,min(cols.stop,look.shape[1])
        H=look.shape[0]
        clear=cv.dilate(seen,np.ones((3,3),np.uint8))[inner]==0
        if clear.sum()<.08*clear.size or still[inner][clear].mean()<.45:
            return None
        # Straight borders across the box: the panel's own top and bottom.
        grad=np.zeros(look.shape[:2],bool)
        grad[1:-1]=np.abs(look[2:].astype(np.int16)-look[:-2]).max(axis=2)>16
        grad=cv.dilate(grad.astype(np.uint8),np.ones((3,1),np.uint8))
        cover=grad[:,l:r].mean(axis=1)
        near=max(2,round(.3*(b-t)))
        def border(first,last,outer):
            first,last=max(0,first),min(H,last)
            ok=[y for y in range(first,last) if cover[y]>.7]
            return (min(ok) if outer<0 else max(ok)) if ok else None
        top=border(t-reach,t+near,-1)
        low=border(b-near,b+reach,1)
        # A border may also be the edge of the frame.
        if top is None and t<=1:
            top=0
        if low is None and b>=H-1:
            low=H
        calm=still[inner][clear].mean()>=.8
        # Two straight borders prove a panel even when it is translucent.
        firm=top is not None and low is not None and min(cover[min(top,H-1)],cover[min(low,H-1)])>.85
        if not calm and not firm:
            return None
        if top is not None and low is not None and low-top>.4*(b-t):
            return self.sides(look,l,r,top,low,reach)
        # No visible border: a steady area inside a moving scene is a panel.
        ring=np.ones(look.shape[:2],bool)
        ring[max(0,t-2):b+2,max(0,l-2):r+2]=False
        if calm and ring.sum()>50 and still[ring].mean()<.35:
            return l,t,r,b
        return None

    def sides(self,look,l,r,top,low,reach):
        grad=np.zeros(look.shape[:2],np.uint8)
        grad[:,1:-1]=np.abs(look[:,2:].astype(np.int16)-look[:,:-2]).max(axis=2)>16
        cover=cv.dilate(grad,np.ones((1,3),np.uint8))[top:low].mean(axis=0)
        left=[x for x in range(max(0,l-reach),l+1) if cover[x]>.7]
        right=[x for x in range(r-1,min(look.shape[1],r+reach)) if cover[x]>.7]
        return min(left) if left else l,top,max(right) if right else r,low

    @staticmethod
    def soft(image,hole):
        """Smooth transition between the visible borders of a hole. Border
        colours spread evenly, so no hard-edged patches appear."""
        levels=[]
        x,w=image.astype(np.float32),(hole==0).astype(np.float32)
        while min(w.shape)>3 and not w.all():
            levels.append((x,w))
            size=((w.shape[1]+1)//2,(w.shape[0]+1)//2)
            part=cv.resize(w,size,interpolation=cv.INTER_AREA)
            x=cv.resize(x*w[:,:,None],size,interpolation=cv.INTER_AREA)/np.maximum(part,1e-4)[:,:,None]
            w=(part>1e-3).astype(np.float32)
        if not w.all():
            x[w==0]=x[w>0].mean(axis=0) if w.any() else 0
        for old,w in reversed(levels):
            x=cv.resize(x,(w.shape[1],w.shape[0]),interpolation=cv.INTER_LINEAR)
            known=w>0
            x[known]=old[known]
            for _ in range(5):
                x=cv.blur(x,(3,3))
                x[known]=old[known]
        return x

    def close(self,static=None):
        """Every place which never shows the scene itself, reduced by k. Called
        when all jobs are known."""
        k=self.k
        closed=np.zeros((max(1,self.h//k),max(1,self.w//k)),np.uint8)
        for mask in static or ():
            closed|=self.small(mask,cv.INTER_NEAREST)
        for kind,(L,T,R,B),data,_,_ in self.jobs:
            if kind=='text':
                part=closed[T//k:T//k+data.shape[0],L//k:L//k+data.shape[1]]
                part|=data[:part.shape[0],:part.shape[1]]
            elif kind=='panel':
                x,y,u,v=data
                closed[y//k:v//k+1,x//k:u//k+1]=255
        self.closed=closed

    def hidden(self,n,window):
        """What is covered by added graphics in frame n."""
        x0,y0,x1,y1=window
        out=self.closed[y0:y1,x0:x1].copy()
        for kind,(_,T,_,_),data,_,_ in self.jobs:
            hole=data.at(n) if kind=='live' else None
            if hole is None:
                continue
            top=T//self.k
            a,b=max(y0,top),min(y1,top+hole.shape[0])
            if a<b:
                out[a-y0:b-y0]|=hole[a-top:b-top,x0:x1]
        return out

    def apply(self,image,donors=(),number=None):
        """Donors are (number of the frame, original frame) near this one."""
        if not self.jobs:
            return image
        n=self.now if number is None else number
        self.now=n+1
        if self.closed is None:
            self.close()
        out=image.copy()
        holes=[data.take(self.small(image[T:B]),n) if kind=='live' else data if kind=='text' else None
            for kind,(L,T,R,B),data,_,_ in self.jobs]
        for (kind,(L,T,R,B),data,alpha,_),hole in zip(self.jobs,holes):
            if kind=='panel':
                old=out[T:B,L:R]
                fill=self.extend(out,data,(L,T,R,B))
                out[T:B,L:R]=np.clip(old*(1-alpha)+fill*alpha+.5,0,255).astype(np.uint8)
            elif hole is not None and hole.any():
                self.lift(out,hole,L//self.k,T//self.k,donors,n)
        return out

    def lift(self,image,hole,left,top,donors,n):
        """Take the letters away: pixels of the scene seen in nearby frames
        first, a smooth transition only where no frame shows the scene."""
        k=self.k
        H,W=self.closed.shape
        x,y,w,h=cv.boundingRect(hole)
        pad=max(24,round(.11*self.size/k))
        x0,y0,x1,y1=max(0,left+x-pad),max(0,top+y-pad),min(W,left+x+w+pad),min(H,top+y+h+pad)
        full=np.zeros((y1-y0,x1-x0),np.uint8)
        h,w=min(h,y1-top-y),min(w,x1-left-x)
        full[top+y-y0:top+y-y0+h,left+x-x0:left+x-x0+w]=hole[y:y+h,x:x+w]
        area=image[y0*k:y1*k,x0*k:x1*k]
        size=(area.shape[1],area.shape[0])
        src=cv.resize(area,full.shape[::-1],interpolation=cv.INTER_AREA)
        rest=full.copy()
        result=area.copy()
        if donors:
            self.borrow(src,result,full,rest,(x0,y0,x1,y1),donors,n)
        if rest.any():
            fill=self.soft(cv.resize(result,full.shape[::-1],interpolation=cv.INTER_AREA),rest)
            self.blend(result,cv.resize(fill,size,interpolation=cv.INTER_LINEAR),rest)
        self.blend(area,result,full)

    @staticmethod
    def blend(below,above,mask):
        alpha=cv.resize(cv.GaussianBlur(mask,(3,3),0),below.shape[1::-1],interpolation=cv.INTER_LINEAR)
        alpha=alpha.astype(np.float32)[:,:,None]/255
        below[:]=np.clip(below*(1-alpha)+above*alpha+.5,0,255).astype(np.uint8)

    def borrow(self,src,result,full,rest,window,donors,n):
        """Copy the scene from other frames. Near and far objects move apart,
        so every spot follows its own motion; under the letters the motion of
        their surroundings continues."""
        x0,y0,x1,y1=window
        k=self.k
        wh=full.shape[::-1]
        brush=np.ones((5,5),np.uint8)
        closed=cv.dilate(cv.bitwise_or(self.hidden(n,window),full),brush)
        clear=closed==0
        if clear.sum()<200:
            return
        # Motion is measured at half size: it is smooth and four times faster.
        half=(max(16,wh[0]//2),max(16,wh[1]//2))
        def ready(image,hole):
            image=cv.resize(image,half,interpolation=cv.INTER_AREA)
            hole=cv.resize(hole,half,interpolation=cv.INTER_NEAREST)
            return cv.cvtColor(np.clip(self.soft(image,hole),0,255).astype(np.uint8),cv.COLOR_BGR2GRAY),hole
        gray,shut=ready(src,closed)
        flow=cv.DISOpticalFlow_create(cv.DISOPTICAL_FLOW_PRESET_FAST)
        grid=np.dstack(np.meshgrid(np.arange(wh[0],dtype=np.float32),np.arange(wh[1],dtype=np.float32)))
        total=cv.countNonZero(full)
        for number,frame in donors:
            if cv.countNonZero(rest)<=.02*total:
                break
            low=cv.resize(frame[y0*k:y1*k,x0*k:x1*k],wh,interpolation=cv.INTER_AREA)
            block=cv.dilate(self.hidden(number,window),brush)
            target,taken=ready(low,block)
            move=flow.calc(gray,target,None)
            move=self.soft(np.dstack([move,move[:,:,0]]),cv.bitwise_or(shut,taken))[:,:,:2]
            move=cv.resize(np.ascontiguousarray(move),wh,interpolation=cv.INTER_LINEAR)
            move[:,:,0]*=wh[0]/half[0]
            move[:,:,1]*=wh[1]/half[1]
            at=grid+move
            valid=cv.remap(cv.bitwise_not(block),at,None,cv.INTER_NEAREST,borderMode=cv.BORDER_CONSTANT,borderValue=0)
            missing=cv.bitwise_and(rest,valid)
            if cv.countNonZero(missing)<.02*total:
                continue
            patch=cv.remap(low,at,None,cv.INTER_LINEAR,borderMode=cv.BORDER_REPLICATE)
            common=clear&(valid>0)
            if common.sum()<200:
                continue
            gap=src.astype(np.float32)-patch
            # How well this frame agrees with the visible scene around a spot.
            weight=cv.blur(common.astype(np.float32),(15,15))
            error=cv.blur(np.abs(gap).max(axis=2)*common,(15,15))/np.maximum(weight,1e-3)
            error=self.spread(error,weight>.05)
            missing[error>20]=0
            if not missing.any():
                continue
            trust=common&(error<=20)
            # The light may differ a little between the frames.
            gap=self.soft(np.clip(gap,-40,40),np.where(trust,0,255).astype(np.uint8))
            result_low=np.clip(patch+cv.blur(gap,(9,9)),0,255).astype(np.uint8)
            self.blend(result,cv.resize(result_low,result.shape[1::-1],interpolation=cv.INTER_CUBIC) if k>1 else result_low,missing)
            rest[missing>0]=0

    @staticmethod
    def spread(values,known):
        """Under wide letters the nearest measured error counts."""
        if known.all():
            return values
        if not known.any():
            return np.full_like(values,255)
        _,label=cv.distanceTransformWithLabels((~known).astype(np.uint8),cv.DIST_L2,3,labelType=cv.DIST_LABEL_PIXEL)
        table=np.zeros(label.max()+1,np.float32)
        table[label[known]]=values[known]
        return table[label]

    def watch(self,image):
        """Look at a frame before its turn comes."""
        for kind,(L,T,R,B),data,_,_ in self.jobs:
            if kind=='live':
                data.watch(self.small(image[T:B]))

    def moments(self,count=3):
        """Frames with the most text in each part of the clip: the finished
        video is examined there, not only at fixed times."""
        chosen=set()
        for kind,_,text,_,_ in self.jobs:
            start=0
            for part in np.array_split(np.array(text.size),count) if kind=='live' else ():
                if len(part) and part.max()>0:
                    chosen.add(start+int(part.argmax()))
                start+=len(part)
        return sorted(chosen)[:count]

    def extend(self,image,panel,roi):
        x,y,u,v=panel
        L,T,R,B=roi
        n=B-T
        edge=max(3,round(.012*self.size))
        def rows(first,last,flip):
            strip=image[first:last,L:R]
            strip=cv.resize(strip,(max(2,(R-L)//8),max(2,n//8)),interpolation=cv.INTER_AREA)
            return (strip[::-1] if flip else strip).astype(np.float32)
        above=y-edge-self.top>=8
        below=self.bottom-(v+edge)>=8
        parts=[]
        if above:
            stop=y-edge
            parts.append((rows(max(self.top,stop-n),stop,True),np.linspace(1,0,max(2,n//8))))
        if below:
            start=v+edge
            parts.append((rows(start,min(self.bottom,start+n),True),np.linspace(0,1,max(2,n//8))))
        if not parts:
            side=image[T:B,max(0,x-edge-8):max(8,x-edge)] if x>edge+8 else image[T:B,min(self.w-8,u+edge):]
            fill=cv.resize(side,(max(2,(R-L)//8),max(2,n//8)),interpolation=cv.INTER_AREA).astype(np.float32)
        elif len(parts)==1:
            fill=parts[0][0]
        else:
            fill=sum(p*k[:,None,None] for p,k in parts)
        fill=cv.GaussianBlur(fill.astype(np.float32),(0,0),max(1.2,min(4,n/90)))
        return cv.resize(fill,(R-L,B-T),interpolation=cv.INTER_CUBIC)


def samples(file,w,h,duration,count=20):
    """Frames spread over the clip; the text plan is made once from them."""
    rate=max(.05,count/max(.2,duration))
    proc=subprocess.Popen(['ffmpeg','-nostdin','-loglevel','error','-threads','2','-i',file,'-an','-vf',f'fps={rate:.5f}',
        '-frames:v',str(count),'-pix_fmt','bgr24','-f','rawvideo','pipe:1'],stdout=subprocess.PIPE)
    frames=[]
    try:
        while len(frames)<count:
            data=proc.stdout.read(w*h*3)
            if len(data)!=w*h*3:
                break
            frames.append(np.frombuffer(data,np.uint8).reshape(h,w,3))
    finally:
        proc.stdout.close()
        proc.kill()
        proc.wait()
    return frames


def main(file,out,config,montage=()):
    meta=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_streams','-of','json',file]))['streams'][0]
    w,h=meta['width'],meta['height']
    if any(int(e.get('rotation',0))%180 for e in meta.get('side_data_list',[])):
        w,h=h,w
    if min(w,h)<16 or w*h>4096*2160:
        raise ValueError('size')
    fps=config.get('fps',FPS)
    if montage and (fps not in (25,30) or (w,h)!=(config['width'],config['height']) or
                    montage[-1]!=out or 'pipe:0' not in montage or '[branded]' not in montage):
        raise ValueError('montage')
    restore=Restore(w,h,config)
    added=config.get('zolaqlar') or []
    length=float(meta.get('duration') or config.get('duration') or 10)
    if (config.get('trim') or 0)>0:
        length=min(length,config['trim'])
    marks=[] if config.get('ortukSon') else config['ortuk']
    frames=samples(file,w,h,length) if added or marks else []
    erase=Erase(w,h,added,frames,restore.protect,int(config.get('guc') or 0),config.get('setirler'))
    # A lettered logo is also removed stroke by stroke. A solid badge, or a
    # mark shown only for a while, keeps using pixels of neighbouring frames.
    marks=[erase.whole(box,frames,restore.protect) for box in marks]
    rest=[box for box in marks if not erase.add(box,frames,restore.protect,0,'text')]
    if rest!=config['ortuk'] and marks:
        erase.order()
        restore=Restore(w,h,{**config,'ortuk':rest})
    erase.close([restore.active,restore.protect])
    del frames
    ff=['ffmpeg','-nostdin','-loglevel','error','-threads','2','-filter_threads','1']
    trim=['-t',str(config['trim'])] if (config.get('trim') or 0)>0 else []
    dec=subprocess.Popen(ff+['-i',file,*trim,'-an','-vf',f'fps={fps}:eof_action=pass','-pix_fmt','bgr24','-c:v','rawvideo','-threads','1','-f','rawvideo','pipe:1'],stdout=subprocess.PIPE)
    # The fresh-news path sends restored frames straight to the branded
    # encoder. Other callers still request a standalone intermediate file.
    command=['ffmpeg',*montage] if montage else ff+['-f','rawvideo','-pix_fmt','bgr24','-s',f'{w}x{h}','-r',str(FPS),'-i','pipe:0','-i',file,
        '-map','0:v:0','-map','1:a:0?',*trim,'-c:v','libx264','-threads','2','-preset','ultrafast','-crf','13','-pix_fmt','yuv420p',
        '-c:a','copy','-map_metadata','-1','-y',out]
    enc=subprocess.Popen(command,stdin=subprocess.PIPE)
    # Limit retained originals, even for portrait 4K footage.
    step=max(1,min(10,(480000000 if erase.jobs else 200000000)//(w*h*24)))
    future=deque()
    past=deque(maxlen=6*step)
    count=done=0
    # Frames do not depend on each other, so several are cleaned at once.
    crew=ThreadPoolExecutor(3)
    ready=deque()
    def clean(cur,refs,near,number):
        return np.ascontiguousarray(erase.apply(restore.fix(cur,refs),near,number))
    def send():
        enc.stdin.write(memoryview(ready.popleft().result()))
    try:
        while True:
            data=dec.stdout.read(w*h*3)
            if data:
                frame=np.frombuffer(data,np.uint8).reshape(h,w,3)
                future.append(restore.entry(frame,count))
                erase.watch(frame)
                count+=1
                if len(future)<=6*step:
                    continue
            elif not future:
                break
            cur=future.popleft()
            refs=[]
            # Keep both time directions and a distant donor for slow pans.
            # Timed marks need every candidate after the graphic disappears.
            fast=restore.fresh and math.isinf(restore.until)
            for hop in ((2*step,6*step) if fast else (2*step,step,4*step,5*step,6*step)):
                if len(future)>=hop:
                    refs.append((hop,*future[hop-1]))
                if len(past)>=hop:
                    refs.append((hop,*past[-hop]))
            if not fast and 2*step<len(past)<4*step:
                refs.append((len(past),*past[0]))
            near=[]
            if erase.jobs:
                for hop in (max(1,step//2),2*step,6*step):
                    if len(future)>=hop:
                        near.append((done+hop,future[hop-1][0]))
                    if len(past)>=hop:
                        near.append((done-hop,past[-hop][0]))
            ready.append(crew.submit(clean,cur,refs,near,done))
            past.append(cur)
            done+=1
            if len(ready)>5:
                send()
            for job in erase.jobs:
                if job[0]=='live':
                    job[2].forget(done-6*step-12)
        while ready:
            send()
        enc.stdin.close()
        if dec.wait() or enc.wait() or not count:
            raise ValueError('ffmpeg')
        shown=[round(i/fps,2) for i in erase.moments()]
        print('OK',count,*(['ANLAR',*shown] if shown else []))
    finally:
        crew.shutdown(wait=True,cancel_futures=True)
        for proc in (dec,enc):
            if proc.poll() is None:
                proc.kill()
            proc.wait()


def measure(file,config):
    """Which of the measured texts are captions replacing each other. Speech
    subtitles are kept as they are, so this is known before the montage."""
    meta=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_streams','-of','json',file]))['streams'][0]
    w,h=meta['width'],meta['height']
    if any(int(e.get('rotation',0))%180 for e in meta.get('side_data_list',[])):
        w,h=h,w
    if min(w,h)<16 or w*h>4096*2160:
        raise ValueError('size')
    length=float(meta.get('duration') or config.get('duration') or 10)
    if (config.get('trim') or 0)>0:
        length=min(length,config['trim'])
    frames=samples(file,w,h,length,32)
    erase=Erase(w,h,[],frames)
    result=[]
    for box in config['zolaqlar']:
        zone=erase.zone(box,frames)
        found=erase.captions(box,frames) if zone and not erase.strip(zone) else None
        if not found:
            result.append(None)
            continue
        _,_,texts,count,(x0,y0,x1,y1),share=found
        result.append({'metn':texts,'kadr':count,'pay':round(share,2),'san':round(length*count/max(1,len(frames))/texts,2),
            'qutu':[round(float(v),4) for v in (x0/w,y0/h,(x1-x0)/w,(y1-y0)/h)]})
    print(json.dumps(result))


if __name__=='__main__' and sys.argv[1]=='--olc':
    measure(sys.argv[2],json.load(sys.stdin))
elif __name__=='__main__':
    main(sys.argv[1],sys.argv[2],json.load(sys.stdin),sys.argv[3:])
