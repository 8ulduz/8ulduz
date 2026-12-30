"""Remove source graphics before framing, branding or translation.

The original clip is the only source of replacement pixels. Work on
native-resolution regions, track the surrounding scene across frames and
inpaint only the parts which stay occluded. No stock or generated frames.
"""
from collections import deque
import json
import math
import os
import subprocess
import sys
import time
import cv2 as cv
import numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import video_sil as Sil # noqa: E402 - lies next to this file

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
        for box in boxes:
            self.add(box,samples,protect,force)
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

    def strip(self,box,samples):
        """A caption strip with its own background as a relative box, or None
        when the lettering stands on the footage itself."""
        job=self.plan(box,samples,None,0,fixed=True)
        if not job or job[0]!='panel':
            return None
        x,y,u,v=job[2]
        return [x/self.w,y/self.h,(u-x)/self.w,(v-y)/self.h]

    def plan(self,box,samples,protect,force,strong=False,fixed=False):
        size=self.size
        l,t,r,b=rect(box,self.w,self.h,max(2,round(.006*size)))
        if r-l<4 or b-t<4 or not samples:
            return None
        grow=round(.05*size)
        L,T,R,B=max(0,l-grow),max(0,t-grow),min(self.w,r+grow),min(self.h,b+grow)
        crops=[self.small(s[T:B,L:R]) for s in samples]
        k=self.k
        inner=(slice((t-T)//k,max((t-T)//k+1,(b-T)//k)),slice((l-L)//k,max((l-L)//k+1,(r-L)//k)))
        side=max(5,round(.055*size/k))|1
        kernel=cv.getStructuringElement(cv.MORPH_ELLIPSE,(side,side))
        # Raise or lower the contrast until only lettering is selected. The
        # whole box is never smeared when no lettering can be separated.
        limits=([42,60,84,30],[28,20,45],[16,12,30])[force]
        if strong:
            limits=[42,60,84]
        steady=(.65,.5,.4)[force]
        both=[self.hats(c,kernel) for c in crops]
        ring=np.ones(crops[0].shape[:2],bool)
        ring[inner]=False
        if ring.sum()<20:
            ring[:]=True
        if not strong:
            strip=self.band(crops,inner,ring,round(.05*size/k),(self.top-T)//k,(self.bottom-T)//k)
            if strip:
                return self.cover(strip,L,T,protect)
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
        if not strong and not fixed and self.changing(both,inner,ring,found,size/k):
            rows,cols=inner
            return self.cover((cols.start,rows.start,cols.stop,rows.stop),L,T,protect)
        if found is None:
            return None
        _,seen,shown,look,around,limit,tone=found
        # Fainter letters of the same faint mark: weak strokes which stay in
        # place. Around strong lettering the same strokes are the footage.
        faint=np.abs(look[seen>0].astype(np.int16)-around).max(axis=1).mean()<130
        weak=np.mean([b[tone]>.4*limit for b,ok in zip(both,shown) if ok],axis=0)>=.75
        weak&=seen==0
        inside,outside=weak[inner].mean(),weak[ring].mean()
        if faint and inside>1.6*outside+.004 and inside<.4:
            seen[inner][weak[inner]]=255
        elif strong and weak[inner].sum()>.5*(seen[inner]>0).sum():
            return None
        chosen=np.stack([c for c,ok in zip(crops,shown) if ok])
        drift=np.median(np.abs(chosen.astype(np.int16)-look).max(axis=3),axis=0)
        still=drift<10
        # The contour drawn around letters has the opposite tone.
        other=np.stack([b[1-tone]>limit for b,ok in zip(both,shown) if ok]).mean(axis=0)>=steady
        edge=other&(drift<28)&(np.abs(look.astype(np.int16)-around).max(axis=2)>45)
        near=max(3,round(.03*size/k))|1
        edge&=cv.dilate(seen,np.ones((near,near),np.uint8))>0
        frame=np.zeros(seen.shape,bool)
        frame[inner]=True
        seen[edge&frame]=255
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
            wide=max(3,round((.016 if force else .012)*size/k))|1
            seen=cv.dilate(seen,cv.getStructuringElement(cv.MORPH_ELLIPSE,(wide,wide)))
            mask=seen
            cut=self.cut(box,look,drift,around,mask,inner,ring,size/k)
            if protect is not None:
                mask[self.small(protect[T:B,L:R],cv.INTER_NEAREST)!=0]=0
            alpha=cv.resize(cv.GaussianBlur(mask,(3,3),0),(R-L,B-T),interpolation=cv.INTER_LINEAR)
            return ('text',(L,T,R,B),mask,alpha.astype(np.float32)[:,:,None]/255,cut)
        return self.cover(panel,L,T,protect)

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
        if still[ring].mean()>=.35:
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

    def apply(self,image):
        if not self.jobs:
            return image
        out=image.copy()
        for kind,(L,T,R,B),data,alpha,_ in self.jobs:
            old=out[T:B,L:R]
            if kind=='text':
                fill=self.soft(self.small(old),data)
                fill=cv.resize(fill,(R-L,B-T),interpolation=cv.INTER_LINEAR)
            else:
                fill=self.extend(out,data,(L,T,R,B))
            out[T:B,L:R]=np.clip(old*(1-alpha)+fill*alpha+.5,0,255).astype(np.uint8)
        return out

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
    proc=subprocess.Popen(['ffmpeg','-nostdin','-loglevel','error','-threads',str(max(2,min(4,os.cpu_count() or 2))),'-i',file,'-an','-vf',f'fps={rate:.5f}',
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


def opened(file,config):
    """Size of the upright picture and the length which is used."""
    meta=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_streams','-of','json',file]))['streams'][0]
    w,h=meta['width'],meta['height']
    if any(int(e.get('rotation',0))%180 for e in meta.get('side_data_list',[])):
        w,h=h,w
    if min(w,h)<16 or w*h>4096*2160:
        raise ValueError('size')
    length=float(meta.get('duration') or config.get('duration') or 10)
    if (config.get('trim') or 0)>0:
        length=min(length,config['trim'])
    return w,h,length


def models():
    """The erasing models, or None where they are not used at all. Where they
    are used, a clip is never published with a blurred place instead."""
    if not os.environ.get('VIDEO_SIL_QOVLUQ'):
        return None
    path=Sil.folder()
    if not path:
        raise ValueError('model')
    return Sil.Models(path)


def window(box,w,h):
    """The footage inside a template, when only that part is shown. What is
    cut away later must not reach the painter: it once drew the sky of a photo
    below the footage into the footage itself."""
    if not (isinstance(box,list) and len(box)==4 and all(isinstance(v,int) for v in box)):
        return None
    x,y,u,v=box
    if x<0 or y<0 or min(u,v)<64 or x+u>w or y+v>h or (u,v)==(w,h):
        return None
    return x,y,u,v


def within(box,part,w,h):
    """A relative box of the source as a relative box of the shown part."""
    x,y,u,v=part
    l,t=max(0,(box[0]*w-x)/u),max(0,(box[1]*h-y)/v)
    r,b=min(1,((box[0]+box[2])*w-x)/u),min(1,((box[1]+box[3])*h-y)/v)
    return [[l,t,r-l,b-t]] if r-l>.002 and b-t>.002 else []


def main(file,out,config,montage=()):
    began=time.monotonic()
    w,h,length=opened(file,config)
    fps=config.get('fps',FPS)
    if montage and (fps not in (25,30) or (w,h)!=(config['width'],config['height']) or
                    montage[-1]!=out or 'pipe:0' not in montage or '[branded]' not in montage):
        raise ValueError('montage')
    added=config.get('zolaqlar') or []
    net=models() if added or config['ortuk'] else None
    restore=Restore(w,h,{**config,'ortuk':[]} if net else config)
    marks=[] if net or config.get('ortukSon') else config['ortuk']
    frames=samples(file,w,h,length) if added or marks else []
    erase=Erase(w,h,[] if net else added,frames,restore.protect,int(config.get('guc') or 0),config.get('setirler'))
    paint=border=part=None
    if net:
        border=Sil.Border(w,h,frames)
        part=window(config.get('pencere'),w,h) if montage else None
        strips=[erase.strip(box,frames) for box in added]
        texts,panels=[b for b,s in zip(added,strips) if not s],[s for s in strips if s]
        looked_for={**config,'zolaqlar':texts}
        W,H=w,h
        if part:
            W,H=part[2:]
            move=lambda list_:[q for b in list_ or [] for q in within(b,part,w,h)]
            panels=move(panels)
            looked_for.update(zolaqlar=move(texts),ortuk=move(config['ortuk']),yazilar=move(config.get('yazilar')))
        plan=Sil.Plan(W,H,length)
        plan.window=part
        try:
            Sil.search(file,plan,looked_for,net,panels)
            if plan.half:
                # What was taken for speech or for a sign of the scene is the
                # other half of a line which never changes. It goes as well.
                plan=Sil.Plan(W,H,length)
                plan.window=part
                Sil.search(file,plan,{**looked_for,'yazilar':[]},net,panels)
                if plan.half:
                    raise Sil.Heavy('half of a line')
            if config.get('kadrbakadr'):
                Sil.frame_by_frame(plan)
        except Sil.Heavy as e:
            print('AGIR')
            print('agir',e,file=sys.stderr)
            return
        looked=time.monotonic()-began
        # There is no use to look again: the other method cannot paint it.
        hopeless=not plan.moving and Sil.too_large(plan)
        if hopeless and config.get('kesile'):
            # Fresh news does not wait for a try: the plate is cut off at once.
            print('AGIR')
            print('agir too large, cut',file=sys.stderr)
            return
        # Fresh news has five minutes from its first publication to the post.
        paint=Sil.Paint(W,H,fps,plan,net,config.get('vaxt') or (45 if config.get('teze') else 90),length*fps,
            # Above this limit the clip is started again and painted frame by
            # frame. Nobody's clip is let through smeared.
            Sil.Paint.LIMIT)
        if config.get('sahib'):
            # Nobody waits for a set minute here. The montage has its own limit.
            paint.late=6
    # A lettered logo is also removed stroke by stroke. A solid badge, or a
    # mark shown only for a while, keeps using pixels of neighbouring frames.
    rest=[box for box in marks if not erase.add(box,frames,restore.protect,0,'text')]
    if len(rest)<len(marks):
        erase.order()
        restore=Restore(w,h,{**config,'ortuk':rest})
    del frames
    ff=['ffmpeg','-nostdin','-loglevel','error','-threads',str(max(2,min(4,os.cpu_count() or 2))),'-filter_threads','1']
    trim=['-t',str(config['trim'])] if (config.get('trim') or 0)>0 else []
    dec=subprocess.Popen(ff+['-i',file,*trim,'-an','-vf',f'fps={fps}:eof_action=pass','-pix_fmt','bgr24','-c:v','rawvideo','-threads',str(max(2,min(4,os.cpu_count() or 2))),'-f','rawvideo','pipe:1'],stdout=subprocess.PIPE)
    # The fresh-news path sends restored frames straight to the branded
    # encoder. Other callers still request a standalone intermediate file.
    command=['ffmpeg',*montage] if montage else ff+['-f','rawvideo','-pix_fmt','bgr24','-s',f'{w}x{h}','-r',str(FPS),'-i','pipe:0','-i',file,
        '-map','0:v:0','-map','1:a:0?',*trim,'-c:v','libx264','-threads',str(max(2,min(4,os.cpu_count() or 2))),'-preset','ultrafast','-crf','13','-pix_fmt','yuv420p',
        '-c:a','copy','-map_metadata','-1','-y',out]
    enc=subprocess.Popen(command,stdin=subprocess.PIPE)
    # Limit retained originals, even for portrait 4K footage.
    step=max(1,min(10,200000000//(w*h*24)))
    future=deque()
    past=deque(maxlen=6*step)
    count=0
    keep=[rect(b,w,h) for b in config.get('yazilar') or []]
    def source():
        while True:
            data=dec.stdout.read(w*h*3)
            if len(data)!=w*h*3:
                return
            image=border.clear(np.frombuffer(data,np.uint8).reshape(h,w,3),keep)
            if part:
                x,y,u,v=part
                image=np.ascontiguousarray(image[y:y+v,x:x+u])
            yield image
    def sink(image):
        if part:
            # The montage cuts the same part out of a frame of the full size.
            x,y,u,v=part
            image=cv.copyMakeBorder(image,y,h-y-v,x,w-x-u,cv.BORDER_REPLICATE)
        enc.stdin.write(memoryview(np.ascontiguousarray(image)))
    again=False
    try:
        if paint:
            count=paint.run(source(),sink)
        while not paint:
            data=dec.stdout.read(w*h*3)
            if data:
                frame=np.frombuffer(data,np.uint8).reshape(h,w,3)
                future.append(restore.entry(frame,count))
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
            enc.stdin.write(memoryview(np.ascontiguousarray(erase.apply(restore.fix(cur,refs)))))
            past.append(cur)
        enc.stdin.close()
        if dec.wait() or enc.wait() or not count:
            raise ValueError('ffmpeg')
        shown=paint.plan.moments() if paint else []
        print('OK',count,*(['ANLAR',*shown] if shown else []))
        if paint:
            print('OLCU',f'axtaris {looked:.0f} s, boya {paint.spent:.0f} s ({paint.painted}), qelem {sum(paint.pen.times) if paint.pen else 0:.0f} s ({len(paint.pen.times) if paint.pen else 0}), cem {time.monotonic()-began:.0f} s, video {length:.0f} s, {w}x{h}, yuk {os.getloadavg()[0]:.1f}',file=sys.stderr)
            print('boya',paint.painted,'davam',paint.carried,'plan',paint.shots,'san',round(paint.spent,1),'zeif',paint.poor,'/',paint.shown,'is',round(paint.work/max(6,count/fps),3),'kadr-kadr',plan.moving,'addim',paint.pen.step if paint.pen else 0,file=sys.stderr)
    except Sil.Heavy as e:
        # Carried on along the movement, this background would be smeared.
        again=not config.get('kadrbakadr') and not hopeless
        if not again:
            print('AGIR')
        print('agir',e,'is',round(paint.work/max(6,length),3),'san',round(paint.spent,1),'zeif',paint.poor,'/',paint.shown,file=sys.stderr)
    finally:
        for proc in (dec,enc):
            if proc.poll() is None:
                proc.kill()
            proc.wait()
    if again:
        main(file,out,{**config,'kadrbakadr':True},montage)


def measure(file,config):
    """Which of the measured texts are captions replacing each other. Speech
    subtitles are kept as they are, so this is known before the montage."""
    w,h,length=opened(file,config)
    net=models()
    print(json.dumps(Sil.captions(file,Sil.Plan(w,h,length,32),config,net) if net else [None]*len(config['zolaqlar'])))


if __name__=='__main__' and sys.argv[1]=='--olc':
    measure(sys.argv[2],json.load(sys.stdin))
elif __name__=='__main__':
    main(sys.argv[1],sys.argv[2],json.load(sys.stdin),sys.argv[3:])
