#!/usr/bin/env python3
"""8ulduz TV: spec.json -> şaquli video buraxılış (720x1280, 25 kadr/s). GPU lazım deyil.
spec: {bolme, basliq, menbe, ses(wav), sehneler:[{t0,t1,gorunus:tam|kunc|alt|yox, media:{tur:sekil|video|sehife, fayl}}], studiya: sekil}"""
import cv2,numpy as np,json,sys,subprocess,wave,time,os,concurrent.futures as cf
from PIL import Image,ImageDraw,ImageFont
W,H,FPS=720,1280,25; HERE=os.path.dirname(os.path.abspath(__file__))
cv2.setNumThreads(1)
def mfcc(pcm,n,sr=16000):
    x=pcm.astype(np.float32)/32768; L=640; x=np.pad(x,(L,L*3)); hop=sr//FPS
    w=np.hanning(L); fr=np.stack([x[L+i*hop:L+i*hop+L]*w if L+i*hop+L<=len(x) else np.zeros(L) for i in range(n)])
    P=np.abs(np.fft.rfft(fr,1024))**2; mel=lambda f:2595*np.log10(1+f/700); im=lambda m:700*(10**(m/2595)-1)
    e=np.floor(1025*im(np.linspace(mel(80),mel(7000),28))/sr).astype(int); fb=np.zeros((26,513))
    for k in range(26):
        a,b,c=e[k:k+3]; fb[k,a:b+1]=np.linspace(0,1,b-a+1); fb[k,b:c+1]=np.linspace(1,0,c-b+1)
    lm=np.log(P@fb.T+1e-6); en=np.log(P.sum(1)+1e-4)
    k=np.arange(26); d=np.stack([np.cos(np.pi*q*(k+.5)/26) for q in range(1,13)]); c=lm@d.T
    v=en>np.percentile(en,95)-7
    c=(c-c[v].mean(0))/(c[v].std(0)+1e-3); en=(en-np.percentile(en,95))
    return c.astype(np.float32),en.astype(np.float32)
def dodaq(pcm,n,bank,kec=20.0):
    """Hər kadra bankdan ağız kadrı: səs oxşarlığı + axıcılıq (Viterbi)."""
    c,en=mfcc(pcm,n); bc,be=bank["ft"],bank["en"]; N=len(bc); mo=bank["agiz"].astype(np.float32)
    ctx=lambda a:np.concatenate([np.roll(a,1,0)*.6,a,np.roll(a,-1,0)*.6],1)
    A,Bq=ctx(c),ctx(bc)
    ac=((A[:,None,:]-Bq[None])**2).mean(2)
    q=np.clip(en,-9,0); bq=np.clip(be,-9,0); ac=ac*(1/(1+np.exp(-(q+6))))[:,None]+.12*(q[:,None]-bq[None])**2
    D=np.sqrt(((mo[:,None]-mo[None])**2).mean(2)); nx=np.minimum(np.arange(N)+1,N-1)
    T=np.minimum(D[nx],40)/kec; T[np.arange(N-1),np.arange(1,N)]=0; T[N-1,N-1]=1
    T+=np.where(np.abs(np.arange(N)[:,None]-np.arange(N)[None])==0,.5,0)
    s=ac[0].copy(); bp=np.zeros((n,N),np.int16)
    for t in range(1,n):
        z=s[:,None]+T; j=z.argmin(0); bp[t]=j; s=z[j,np.arange(N)]+ac[t]
    r=[int(s.argmin())]
    for t in range(n-1,0,-1): r.append(int(bp[t][r[-1]]))
    return r[::-1]
def font(n,s): return ImageFont.truetype(os.path.join(HERE,f"Roboto-{n}.ttf"),s)
def bol(d,txt,f,w):
    o,c=[],""
    for s in txt.split():
        if d.textlength((c+" "+s).strip(),font=f)<=w: c=(c+" "+s).strip()
        else: o.append(c); c=s
    return [x for x in o+[c] if x]
def ust(spec):
    """Dəyişməyən yazılar: bölmə nişanı, loqo, başlıq bloku."""
    im=Image.new("RGBA",(W,H)); d=ImageDraw.Draw(im); reng={"TIXAC":(222,92,40),"İDMAN":(24,140,84)}.get(spec["bolme"],(200,30,45))
    for sz in range(44,27,-2):
        f=font("Black",sz); L=bol(d,spec["basliq"],f,W-80)
        if len(L)<=2: break
    lh=int(sz*1.18); h=lh*len(L)+58; y0=H-h-16
    d.rounded_rectangle((20,y0,W-20,H-16),18,fill=(9,20,44,236)); d.rounded_rectangle((20,y0,30,H-16),5,fill=(231,168,55,255))
    for i,l in enumerate(L): d.text((46,y0+11+i*lh),l,font=f,fill="white")
    d.text((46,H-16-38),"Mənbə: "+spec["menbe"],font=font("Medium",23),fill=(178,190,214))
    t="Süni intellekt aparıcısı"; ff=font("Regular",20); d.text((W-46-d.textlength(t,font=ff),H-16-36),t,font=ff,fill=(150,162,188))
    f=font("Black",27); t=spec["bolme"]; w=d.textlength(t,font=f); d.rounded_rectangle((20,22,52+w,66),10,fill=reng+(255,)); d.text((36,27),t,font=f,fill="white")
    if spec.get("vaxt"):
        x=62+w; f2=font("Medium",25); w2=d.textlength(spec["vaxt"],font=f2); d.rounded_rectangle((x,22,x+28+w2,66),10,fill=(9,20,44,225)); d.text((x+14,28),spec["vaxt"],font=f2,fill="white")
    a=np.array(im); return a[...,2::-1].astype(np.uint8),a[...,3:].astype(np.uint16),y0
def ortuk(im,w,h,z=1.0,cx=.5,cy=.5):
    ih,iw=im.shape[:2]; s=max(w/iw,h/ih)*z; cw,ch=w/s,h/s; x=(iw-cw)*cx; y=(ih-ch)*cy
    return cv2.warpAffine(im,np.float32([[s,0,-x*s],[0,s,-y*s]]),(w,h),flags=cv2.INTER_AREA if s<.7 else cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
class Media:
    def __init__(s,m):
        s.tur=m["tur"]; s.pay=m.get("pay",(0,1))
        if s.tur=="video":
            c=cv2.VideoCapture(m["fayl"]); s.fps=c.get(5) or 25; s.k=[]
            while len(s.k)<s.fps*20:
                ok,f=c.read()
                if not ok: break
                s.k.append(cv2.resize(f,None,fx=min(1,720/f.shape[1]),fy=min(1,720/f.shape[1])))
        else:
            a=cv2.imread(m["fayl"]); k=(W if s.tur in("sehife","lovhe") else 1000)/a.shape[1]; s.k=[cv2.resize(a,None,fx=k,fy=k,interpolation=cv2.INTER_AREA) if k<1 else a]
        s.bg=None
    def kadr(s,t,dur):
        if s.tur=="video": return s.k[min(int(t*s.fps),len(s.k)-1)]
        return s.k[0]
    def fon(s,t,dur,hh):
        """Tam ekran fon: şəkil/video tam eni tutur, arxası bulanıq; səhifə yuxarıdan aşağı sürüşür."""
        f=s.kadr(t,dur); p=min(1,t/max(dur,.1)); ih,iw=f.shape[:2]
        if s.tur=="sehife":
            k=W/iw; vh=(hh-84)/k; p=p*p*(3-2*p); a,b=s.pay; y=max(0,(ih-vh))*(a+(b-a)*p)
            o=np.zeros((H,W,3),np.uint8); o[:]=(44,22,12); o[84:hh]=cv2.warpAffine(f,np.float32([[k,0,0],[0,k,-y*k]]),(W,hh-84),flags=cv2.INTER_AREA,borderMode=cv2.BORDER_REPLICATE); return o
        if s.tur=='lovhe':
            o=np.zeros((H,W,3),np.uint8); o[:]=(56,30,10); q=min(1,t/.5); hh2=min(ih,H-84); o[84:84+hh2]=f[:hh2]; return o
        if s.bg is None or s.tur=="video" and int(t*FPS)%5==0:
            b=ortuk(f,90,160); b=cv2.GaussianBlur(b,(0,0),5); s.bg=cv2.convertScaleAbs(cv2.resize(b,(W,H),interpolation=cv2.INTER_CUBIC),alpha=.62)
        o=s.bg.copy(); r=ih/iw
        ph=int(min(max(W*r,H*.62 if s.gor in('kunc','sol') else 620),hh)); y=max(0,(hh-ph)//2) if s.gor=='yox' else 84 if s.gor=='alt' else 90
        o[y:y+ph]=ortuk(f,W,ph,1.03+.07*p,.5+.12*(p-.5),.4)[:min(ph,H-y)]; return o
class Aparici:
    def __init__(s,yol):
        b=np.load(os.path.join(yol,"aparici.npz")); s.b={k:b[k] for k in b.files}; s.k=[]
        c=cv2.VideoCapture(os.path.join(yol,"aparici.mp4"))
        while True:
            ok,f=c.read()
            if not ok: break
            s.k.append(f)
        s.N=len(s.k); m=np.zeros((1080,608),np.float32); cv2.ellipse(m,(290,440),(23,17),0,0,360,1,-1); s.m=cv2.GaussianBlur(m,(0,0),3.2)
        s.i3=lambda a:np.vstack([a,[0,0,1]])
    def kadr(s,i,j):
        f=s.k[i].copy()
        if i==j: return f
        T=s.i3(s.b["M"][j])@np.linalg.inv(s.i3(s.b["M"][i]))   # i koordinatı -> j koordinatı
        X,Y,w,h=220,385,170,125; O=np.array([[1,0,X],[0,1,Y],[0,0,1.]])
        p=cv2.warpAffine(s.k[j],(T@O)[:2],(w,h),flags=cv2.INTER_CUBIC|cv2.WARP_INVERSE_MAP).astype(np.float32)
        m=cv2.warpAffine(s.m,(np.linalg.inv(s.i3(s.b["M"][i]))@O)[:2],(w,h),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP)[...,None]
        a=f[Y:Y+h,X:X+w].astype(np.float32); hal=(m[...,0]>.05)&(m[...,0]<.5)
        p+=(a[hal].mean(0)-p[hal].mean(0)); f[Y:Y+h,X:X+w]=np.clip(a*(1-m)+p*m,0,255).astype(np.uint8); return f
    def ekran(s,f,i,img):
        """Studiyanın əyri ekranına şəkil."""
        if not hasattr(s,"mp"):
            u,v=np.meshgrid(np.arange(608,dtype=np.float32),np.arange(240,dtype=np.float32)); tx=np.clip((u-13)/575,0,1); q=4*tx*(1-tx)
            top=21+2*tx+13.5*q; bot=220+7*q; s.mp=(tx*639,((v-top)/(bot-top)*227).astype(np.float32)); a=((u>=13)&(u<=588)&(v>=top)&(v<=bot)).astype(np.float32); s.ma=cv2.GaussianBlur(a,(3,3),0)
        k=cv2.remap(ortuk(img,640,228,1,.5,.35),s.mp[0].astype(np.float32),s.mp[1],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
        Bm=s.b["B"][i]; k=cv2.warpAffine(k,Bm,(608,240)); a=cv2.warpAffine(s.ma,Bm,(608,240))[...,None]*.94
        f[:240]=(f[:240]*(1-a)+k*a).astype(np.uint8); return f
# aparıcının yeri: (hədəf x,y,en,hünd) və nümunədən kəsim (x,y,en,hünd)
YER=lambda alt:{"tam":((0,0,W,H),(0,0,608,1080)),"kunc":((W-20-300,alt-14-396,300,396),(140,255,310,410)),
 "sol":((20,alt-14-396,300,396),(140,255,310,410)),"alt":((0,alt-440,W,440+(H-alt)),(35,262,530,530*(440+H-alt)/W))}
def ses_oxu(p):
    with wave.open(p) as w: sr=w.getframerate(); a=np.frombuffer(w.readframes(w.getnframes()),np.int16)
    return a,np.interp(np.arange(0,len(a),sr/16000),np.arange(len(a)),a).astype(np.int16) if sr!=16000 else a,sr
def parca(a):
    spec,k0,k1,agiz,out=a; ap=Aparici(HERE); uR,uA,alt=ust(spec); Y=YER(alt); S=spec["sehneler"]; med={}
    for x in S:
        if x.get("media"): m=Media(x["media"]); m.gor=x["gorunus"]; med[id(x)]=m
    st=cv2.imread(spec["studiya"]) if spec.get("studiya") else None
    p=subprocess.Popen(f"ffmpeg -v error -y -f rawvideo -pix_fmt bgr24 -s {W}x{H} -r {FPS} -i - -c:v libx264 -preset veryfast -crf 23 -pix_fmt yuv420p -g 50 -threads 2 {out}".split(),stdin=subprocess.PIPE)
    per=2*ap.N-2; uRA=uR.astype(np.uint16)*uA
    zol=[(22,68),(alt,H-14)]
    for k in range(k0,k1):
        t=k/FPS; n=max(i for i,x in enumerate(S) if t>=x["t0"] or i==0); x=S[n]; ev=S[n-1] if n else x; q=min(1,(t-x["t0"])/.55) if n else 1; q=q*q*(3-2*q)
        z=k%per; i=z if z<ap.N else per-z
        def fon(sc,tt): return med[id(sc)].fon(tt,sc["t1"]-sc["t0"],alt) if id(sc) in med else None
        g1,g0=x["gorunus"],ev["gorunus"]; F=fon(x,t-x["t0"])
        if q<1:
            F0=fon(ev,t-ev["t0"])
            F=F if F0 is None else F0 if F is None else cv2.addWeighted(F0,1-q,F,q,0)
        if F is None: F=np.zeros((H,W,3),np.uint8)
        if g1!="yox" or (q<1 and g0!="yox"):
            f=ap.kadr(i,agiz[k])
            if st is not None and "tam" in (g1,g0): f=ap.ekran(f,i,st)
            al=1.0
            if g1==g0 or q==1 : d,s=Y[g1 if g1!="yox" else g0]
            elif g1=="yox": d,s=Y[g0]; al=1-q
            elif g0=="yox": d,s=Y[g1]; al=q
            else: d,s=[tuple(a+(b-a)*q for a,b in zip(u,v)) for u,v in zip(Y[g0],Y[g1])]
            X,Yy,w,h=[int(round(v)) for v in d]; sc=w/s[2]
            c=cv2.warpAffine(f,np.float32([[sc,0,-s[0]*sc],[0,sc,-s[1]*sc]]),(w,h),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
            tamdir=w>=W-2 and h>=H-2
            m=np.full((h,w),al,np.float32)
            if not tamdir and w<W-2:
                m[:]=0; r=22; cv2.rectangle(m,(r,0),(w-r,h),al,-1); cv2.rectangle(m,(0,r),(w,h-r),al,-1)
                for a_,b_ in ((r,r),(w-r-1,r),(r,h-r-1),(w-r-1,h-r-1)): cv2.circle(m,(a_,b_),r,al,-1,cv2.LINE_AA)
                cv2.rectangle(F,(X-3+r,Yy-3),(X+w+2-r,Yy+h+2),(55,168,231),-1) if al==1 else 0; cv2.rectangle(F,(X-3,Yy-3+r),(X+w+2,Yy+h+2-r),(55,168,231),-1) if al==1 else 0
                if al==1:
                    for a_,b_ in ((r,r),(w-r-1,r),(r,h-r-1),(w-r-1,h-r-1)): cv2.circle(F,(X+a_,Yy+b_),r+3,(55,168,231),-1,cv2.LINE_AA)
            y2=min(H,Yy+h); x2=min(W,X+w); m=m[:y2-Yy,:x2-X,None]; c=c[:y2-Yy,:x2-X]
            F[Yy:y2,X:x2]=c if tamdir and al==1 else (F[Yy:y2,X:x2]*(1-m)+c*m).astype(np.uint8)
        for ya,yb in zol: F[ya:yb]=((F[ya:yb].astype(np.uint16)*(255-uA[ya:yb])+uRA[ya:yb])//255).astype(np.uint8)
        p.stdin.write(F.tobytes())
    p.stdin.close(); p.wait(); return out
def main(sp,out,isci=None):
    t0=time.time(); spec=json.load(open(sp,encoding="utf-8")); raw,p16,sr=ses_oxu(spec["ses"]); n=int(len(raw)/sr*FPS)+12
    bank=np.load(os.path.join(HERE,"aparici.npz")); ag=dodaq(p16,n,bank); t1=time.time()
    q=isci or os.cpu_count(); e=[n*i//q for i in range(q+1)]; ps=[(spec,e[i],e[i+1],ag,f"{out}.{i:02d}.mp4") for i in range(q)]
    with cf.ProcessPoolExecutor(q) as ex: fs=list(ex.map(parca,ps))
    open(out+".txt","w").write("".join(f"file '{os.path.abspath(f)}'\n" for f in fs))
    subprocess.run(f"ffmpeg -v error -y -f concat -safe 0 -i {out}.txt -i {spec['ses']} -c:v copy -af loudnorm=I=-16:TP=-1.5 -c:a aac -b:a 96k -ar 48000 -movflags +faststart -shortest {out}".split(),check=True)
    for f in fs+[out+".txt"]: os.remove(f)
    print(f"{n/FPS:.1f} s video, dodaq {t1-t0:.1f} s, cəmi {time.time()-t0:.1f} s, {q} işçi, {os.path.getsize(out)/1e6:.2f} MB")
if __name__=="__main__": main(sys.argv[1],sys.argv[2],int(sys.argv[3]) if len(sys.argv)>3 else None)
