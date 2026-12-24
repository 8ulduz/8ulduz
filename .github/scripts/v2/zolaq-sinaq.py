# Müvəqqəti sınaq: heç nə paylaşmır, model xidmətinə sorğu yoxdur.
import json,os,subprocess,time,urllib.request,re,html,sys
import numpy as np, cv2 as cv
sys.path.insert(0,".github/scripts")
import video_sil as Sil
N=os.environ["NUMUNE"];os.makedirs(N,exist_ok=True)
def P(*a):print("SINAQ",*a,flush=True)
def get(u):return urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":"Mozilla/5.0"}),timeout=300).read()
V="oxuaze/204269 kulis_az/17854 apa_az/132630 Axaraz/144276".split()
S=".github/scripts/video-berpa.py";M=Sil.Models(Sil.folder())
def frames(f,ts):
    c=cv.VideoCapture(f);fps=c.get(5) or 30;o=[]
    for t in ts:
        c.set(1,int(t*fps));ok,im=c.read();o.append(im if ok else None)
    return o
row,k=[],0
def ver(row,k):
    if row:cv.imwrite(f"{N}/c{k}.jpg",np.hstack(row),[1,88])
bas=time.time()
for i in V:
    if time.time()-bas>1300:P("vaxt bitdi",i);break
    try:
        m=re.search(r'<video[^>]*src="([^"]+)"',get("https://t.me/"+i+"?embed=1").decode())
        if not m:P(i,"video yoxdur");continue
        f="/tmp/v.mp4";open(f,"wb").write(get(html.unescape(m.group(1))))
        d=float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f]))
        if d>75:P(i,"uzun",round(d));continue
        fr=[x for x in frames(f,[d*(j+.5)/12 for j in range(12)]) if x is not None];H,W=fr[0].shape[:2];q=480/min(H,W)
        say=np.zeros((100,100));
        for x in fr:
            m1=np.zeros((100,100))
            for l,t,r,b in M.lines(cv.resize(x,(round(W*q),round(H*q)))):
                m1[int(t/q/H*100):int(np.ceil(b/q/H*100)),int(l/q/W*100):int(np.ceil(r/q/W*100))]=1
            say+=m1
        sabit=(say>=.6*len(fr)).astype(np.uint8);sabit=cv.dilate(sabit,np.ones((3,5),np.uint8))
        z=[[float(x)/100,float(y)/100,float(w)/100,float(h)/100] for x,y,w,h,a in cv.connectedComponentsWithStats(sabit)[2][1:] if a>=12]
        z=[b for b in z if b[2]*b[3]<.4]
        if not z:P(i,"sabit yazı yoxdur",round(d));continue
        t=time.time();r=subprocess.run(["python3",S,f,"/tmp/vo.mp4"],input=json.dumps({"zolaqlar":z,"ortuk":[],"yazilar":[],"teze":True}),capture_output=True,text=True)
        P(i,"san",round(time.time()-t,1),"video",round(d,1),f"{W}x{H}","sahə",len(z),round(sum(b[2]*b[3] for b in z),3),r.stdout.strip(),json.dumps([[round(v,2) for v in b] for b in z]),re.sub(r"[^\n]*onnxruntime[^\n]*\n","",r.stderr)[-110:].replace("\n"," | "))
        if not r.stdout.startswith("OK"):continue
        n=i.split("/")[0];row=[]
        for t in (d*.25,d*.7):
            for x in (frames(f,[t])[0],frames("/tmp/vo.mp4",[t])[0]):
                if x is not None:row.append(cv.resize(x,(int(900*W/H),900),interpolation=cv.INTER_AREA) if H>=W else cv.resize(x,(900,int(900*H/W)),interpolation=cv.INTER_AREA))
        cv.imwrite(f"{N}/{n}.jpg",np.hstack(row) if H>=W else np.vstack([np.hstack(row[:2]),np.hstack(row[2:4])]),[1,90])
        if n=="oxuaze":
            b=z[0];y0,y1=int(max(0,b[1]-.03)*H),int(min(1,b[1]+b[3]+.03)*H)
            t=[d*.7+j*.2 for j in range(-6,6)]
            pr=[np.hstack([p[y0:y1],q[y0:y1]]) for p,q in zip(frames(f,t),frames("/tmp/vo.mp4",t)) if p is not None and q is not None]
            cv.imwrite(f"{N}/oxu-z.jpg",np.vstack(pr),[1,92])
    except Exception as e:P(i,"səhv",repr(e)[:300])
