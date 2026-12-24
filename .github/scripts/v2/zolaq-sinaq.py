# Müvəqqəti sınaq: heç nə paylaşmır, model xidmətinə sorğu yoxdur.
import json,os,subprocess,time,urllib.request,re,html,sys
import numpy as np, cv2 as cv
sys.path.insert(0,".github/scripts")
import video_sil as Sil
def P(*a):print("SINAQ",*a,flush=True)
def get(u):return urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":"Mozilla/5.0"}),timeout=300).read()
V="kulis_az/17690 lent_az/85053 aztv_resmi/50574 aztv_resmi/50552 bakuplus/72862 bakuplus/72944 apa_az/132630 Axaraz/144276 vesti_az/102454 baku_es/77371 baku_es/77391 demokrataz/22517 cenublu_az/32616 oxuaze/204269 oxuaze/204317 gencexeberaz/38706 gencexeberaz/38714 publika_az1/54706 xqazeti/42986 kulis_az/17854 telegrafmedia/42507 bakutvxeber/138665 operativmedia/52786 unikal_az/102766".split()[int(sys.argv[2])::2]
TEZE=sys.argv[1]=="teze";NICE=["nice","-n","19"] if not TEZE else []
M=Sil.Models(Sil.folder());bas=time.time()
for i in V:
    if time.time()-bas>2700:P("vaxt bitdi",i);break
    try:
        m=re.search(r'<video[^>]*src="([^"]+)"',get("https://t.me/"+i+"?embed=1").decode())
        if not m:P(i,"video yoxdur");continue
        f="/tmp/v.mp4";open(f,"wb").write(get(html.unescape(m.group(1))))
        d=float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f]))
        if d>120:P(i,"uzun",round(d));continue
        c=cv.VideoCapture(f);fps=c.get(5) or 30;fr=[]
        for j in range(12):
            c.set(1,int(d*(j+.5)/12*fps));ok,im=c.read()
            if ok:fr.append(im)
        H,W=fr[0].shape[:2];q=480/min(H,W);say=np.zeros((100,100))
        for x in fr:
            m1=np.zeros((100,100))
            for l,t,r,b in M.lines(cv.resize(x,(round(W*q),round(H*q)))):
                m1[int(t/q/H*100):int(np.ceil(b/q/H*100)),int(l/q/W*100):int(np.ceil(r/q/W*100))]=1
            say+=m1
        s=cv.dilate((say>=.6*len(fr)).astype(np.uint8),np.ones((3,5),np.uint8))
        z=[[float(v)/100 for v in b[:4]] for b in cv.connectedComponentsWithStats(s)[2][1:] if b[4]>=12]
        z=[b for b in z if b[2]*b[3]<.4]
        if not z:P(i,"sabit yazı yoxdur",round(d));continue
        r=subprocess.run([*NICE,"node",".github/scripts/v2/yol-sinaq.cjs",json.dumps({"z":z,"teze":TEZE,"d":d})],capture_output=True,text=True)
        P(i,f"video {d:.0f}s {W}x{H} {fps:.0f}k",r.stdout.strip()[-900:],r.stderr[-300:].replace("\n"," | "))
    except Exception as e:P(i,"səhv",repr(e)[:300])
