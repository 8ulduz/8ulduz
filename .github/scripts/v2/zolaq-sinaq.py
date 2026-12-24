# Müvəqqəti sınaq: heç nə paylaşmır, model xidmətinə sorğu yoxdur.
import json,os,subprocess,time,urllib.request,re,html,hashlib,sys
import numpy as np, cv2 as cv, onnxruntime as ort
N=os.environ["NUMUNE"];os.makedirs(N,exist_ok=True)
def P(*a):print("SINAQ",*a,flush=True)
def get(u):return urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":"Mozilla/5.0"}),timeout=300).read()
def b(*v):return [v[1]/1000,v[0]/1000,(v[3]-v[1])/1000,(v[2]-v[0])/1000]
V=[("2135737208216723460",[b(198,404,218,591),b(657,314,727,681)],[b(899,342,949,630)]),
 ("flash1news/116222",[b(36,149,214,951),b(490,244,574,856),b(811,185,843,814)],[]),
 ("mediaaznews/218878",[b(471,287,519,715)],[]),
 ("sumqayit24_az/24976",[b(619,0,750,1000)],[b(508,359,532,638)])]
M={}
for ad,u in (("migan","https://huggingface.co/andraniksargsyan/migan/resolve/main/migan_pipeline_v2.onnx"),("lama","https://huggingface.co/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx")):
  try:
    d=get(u);p=f"/tmp/{ad}.onnx";open(p,"wb").write(d);P(ad,len(d),hashlib.sha256(d).hexdigest())
    o=ort.SessionOptions();o.intra_op_num_threads=4;t=time.time();M[ad]=ort.InferenceSession(p,o,providers=["CPUExecutionProvider"])
    P(ad,"yüklənmə",round(time.time()-t,1),[(i.name,i.shape,i.type) for i in M[ad].get_inputs()],[(i.name,i.shape,i.type) for i in M[ad].get_outputs()])
  except Exception as e:P(ad,"səhv",repr(e)[:300])
from rapidocr_onnxruntime import RapidOCR
R=RapidOCR()
def text(im):
    t=time.time();boxes,_=R.text_det(im) if hasattr(R,"text_det") else R.text_detector(im);return [] if boxes is None else boxes,time.time()-t
def fill(ad,im,mask):
    """İm: BGR, mask: 255 silinən yer. Dəlik ətrafı kvadrat 512-yə gətirilir."""
    H,W=mask.shape;out=im.copy()
    n,_,st,_=cv.connectedComponentsWithStats(cv.dilate(mask,np.ones((61,61),np.uint8)))
    for x,y,w,h,_ in st[1:]:
        side=int(min(max(max(w,h)*1.25,384),min(H,W)));cx,cy=x+w//2,y+h//2
        x0=int(np.clip(cx-side//2,0,W-side));y0=int(np.clip(cy-side//2,0,H-side))
        # Geniş yazı kvadrata sığmırsa sütunlara böl.
        for x0 in ([x0] if w<=side else np.linspace(max(0,x),min(W-side,x+w-side),int(np.ceil(w/side))).astype(int)):
            c=out[y0:y0+side,x0:x0+side];m=mask[y0:y0+side,x0:x0+side]
            if not m.any():continue
            a=cv.resize(c,(512,512),interpolation=cv.INTER_AREA);q=cv.resize(m,(512,512),interpolation=cv.INTER_NEAREST)
            s=M[ad];i=[z.name for z in s.get_inputs()]
            rgb=a[:,:,::-1].transpose(2,0,1)[None]
            if ad=="migan":r=s.run(None,{i[0]:np.ascontiguousarray(rgb),i[1]:(255-q)[None,None]})[0]
            else:r=s.run(None,{i[0]:(rgb/255).astype(np.float32),i[1]:(q>0).astype(np.float32)[None,None]})[0]
            r=np.clip(r[0].transpose(1,2,0)[:,:,::-1],0,255).astype(np.uint8)
            r=cv.resize(r,(side,side),interpolation=cv.INTER_CUBIC);al=cv.GaussianBlur(m,(5,5),0)[:,:,None]/255.
            out[y0:y0+side,x0:x0+side]=(c*(1-al)+r*al+.5).astype(np.uint8)
    return out
for n,(i,z,o) in enumerate(V,1):
  try:
    if i.isdigit():
        t=json.loads(get("https://api.fxtwitter.com/i/status/"+i))["tweet"]["media"]["videos"][0]
        u=max([q for q in t.get("formats",t.get("variants",[])) if q.get("url") and "mp4" in (q.get("container") or q.get("content_type") or "") and q.get("bitrate",0)<=11e6] or [t],key=lambda q:q.get("bitrate",0))["url"]
    else:u=html.unescape(re.search(r'<video[^>]*src="([^"]+)"',get("https://t.me/"+i+"?embed=1").decode()).group(1))
    f=f"/tmp/{n}.mp4";open(f,"wb").write(get(u))
    cap=cv.VideoCapture(f);total=int(cap.get(7));rows=[]
    for q in (.12,.45,.8):
        cap.set(1,int(total*q));ok,im=cap.read()
        if not ok:continue
        H,W=im.shape[:2];mask=np.zeros((H,W),np.uint8);boxes,dt=text(im)
        for zx,zy,zw,zh in z:
            X0,Y0,X1,Y1=W*zx,H*zy,W*(zx+zw),H*(zy+zh);dy=.35*(Y1-Y0)
            for p in boxes:
                (bx0,by0),(bx1,by1)=np.min(p,0),np.max(p,0);h=by1-by0
                if not(Y0-dy<(by0+by1)/2<Y1+dy and bx1>X0-.1*W and bx0<X1+.1*W):continue
                bx1=max(bx1,min(X1,bx1+1.7*h));bx0=min(bx0,max(X0,bx0-1.7*h));g=.18*h
                cv.rectangle(mask,(int(max(0,bx0-g)),int(max(0,by0-g))),(int(min(W,bx1+g)),int(min(H,by1+g))),255,-1)
        for zx,zy,zw,zh in o:cv.rectangle(mask,(int(W*zx)-4,int(H*zy)-4),(int(W*(zx+zw))+4,int(H*(zy+zh))+4),255,-1)
        if i.startswith("sum"):cv.rectangle(mask,(0,int(H*.636)),(W,int(H*.755)),255,-1)
        show=im.copy();show[mask>0]=(show[mask>0]*.5+np.array([0,0,255])*.5).astype(np.uint8);line=[show]
        for ad in M:
            t=time.time();line.append(fill(ad,im,mask));P(n,round(q,2),ad,"san",round(time.time()-t,2),"ocr",round(dt,2),"qutu",len(boxes),"ölçü",W,H,"dəlik",round((mask>0).mean(),3))
        rows+=[cv.resize(a,(480,int(480*H/W))) for a in line]
    for k in range(0,len(rows),3):cv.imwrite(f"{N}/{n}{'abc'[k//3]}.jpg",np.hstack(rows[k:k+3]),[1,88])
  except Exception as e:P(n,"səhv",repr(e)[:400])
