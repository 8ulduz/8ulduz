"""Remove source graphics before framing, branding or translation.

The original clip is the only source of replacement pixels. Work on
native-resolution regions, track the surrounding scene across frames and
inpaint only the parts which stay occluded. No stock or generated frames.
"""
from collections import deque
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
    step=max(1,min(10,200000000//(w*h*24)))
    future=deque()
    past=deque(maxlen=6*step)
    count=0
    try:
        while True:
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
            enc.stdin.write(memoryview(restore.fix(cur,refs)))
            past.append(cur)
        enc.stdin.close()
        if dec.wait() or enc.wait() or not count:
            raise ValueError('ffmpeg')
        print('OK',count)
    finally:
        for proc in (dec,enc):
            if proc.poll() is None:
                proc.kill()
            proc.wait()


if __name__=='__main__':
    main(sys.argv[1],sys.argv[2],json.load(sys.stdin),sys.argv[3:])
