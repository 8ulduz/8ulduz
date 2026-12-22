import wave
from concurrent.futures import ThreadPoolExecutor
import json,re,subprocess,sys,os,time,urllib.request,datetime
import cv2,numpy as np
from PIL import Image,ImageDraw
from muherrik import font
import reader_content as rc
def al(u):
    q=urllib.request.Request(u,headers={"User-Agent":"Mozilla/5.0 (X11; Linux x86_64) Chrome/140"}); return urllib.request.urlopen(q,timeout=15).read()
def sekil(u,f):
    open(f+".x","wb").write(al(u)); Image.open(f+".x").convert("RGB").save(f); return f
def bir(a):
    i,ad,p=a; json.dump({"parts":[p],"dil":"az"},open(f"{ad}.{i}.h.json","w")); r=subprocess.run([sys.executable,"r/.github/scripts/video_ses.py",f"{ad}.{i}.h.json",f"{ad}.{i}.wav",f"{ad}.{i}.v.json"],capture_output=True,text=True)
    if r.returncode: raise RuntimeError(r.stderr[-400:])
    w=wave.open(f"{ad}.{i}.wav"); return w.getparams(),w.readframes(w.getnframes()),json.load(open(f"{ad}.{i}.v.json"))
def ses(ad,hisse):
    """Hər cümlə ayrıca və eyni anda səslənir (ardıcıl 20 s idi)."""
    t=time.time(); P=[];pos=0
    with ThreadPoolExecutor(6) as ex: R=list(ex.map(bir,[(i,ad,p) for i,p in enumerate(hisse)]))
    with wave.open(ad+".wav","wb") as w:
        w.setparams(R[0][0])
        for _,b,v in R: w.writeframes(b); P.append([pos,pos+v["duration"]]); pos+=v["duration"]
    print(f"səs {time.time()-t:.1f} s", {v["motor"] for _,_,v in R}); return {"parts":P,"duration":pos}
def ses0(ad,hisse):
    json.dump({"parts":hisse,"dil":"az"},open(ad+".h.json","w")); t=time.time()
    r=subprocess.run([sys.executable,"r/.github/scripts/video_ses.py",ad+".h.json",ad+".wav",ad+".v.json"],capture_output=True,text=True); print(r.stderr.strip()[-300:],f"səs {time.time()-t:.1f} s")
    return json.load(open(ad+".v.json"))
def cumle(t,mx):
    o=[];n=0
    for c in re.split(r"(?<=[.!?])\s+(?=[A-ZƏÖÜÇŞİĞI“\"«])",t):
        if n+len(c)>mx and o: break
        o.append(c); n+=len(c)
    return o
def novbe(v,a,b,I,sira):
    """a..b hissələri üçün görünüşləri növbələşdirir: səhnə ən azı 7 s."""
    o=[];son=-99
    for i in range(a,b):
        if v["parts"][i][0]-son>=7: o.append((i,sira[len(o)%len(sira)],I)); son=v["parts"][i][0]
    return o
def yaz(ad,bolme,basliq,menbe,vaxt,v,plan,studiya):
    p=v["parts"]; S=[]
    for a,g,m in plan: S.append({"t0":p[a][0],"gorunus":g,**({"media":m} if m else {})})
    for i,s in enumerate(S): s["t1"]=S[i+1]["t0"] if i+1<len(S) else v["duration"]+.5
    S[0]["t0"]=0; json.dump({"bolme":bolme,"basliq":basliq,"menbe":menbe,"vaxt":vaxt,"ses":ad+".wav","studiya":studiya,"sehneler":S},open(ad+".json","w"),ensure_ascii=False,indent=1)
X={x["id"]:x for x in json.load(open("girdi.json"))}
# 1. ümumi xəbər
x=X["e8df362873f122ee"]; t0=time.time(); m=rc.extract_article(al(x["sourceUrl"]).decode("utf8","replace")); print("məqalə",len(m),f"{time.time()-t0:.1f} s"); print(m[:1500])
f=sekil(x["imageUrl"],"ay.png"); c=cumle(m or x["summary"],900); h=[x["title"]+"."]+c+["Ətraflı 8ulduz nöqtə az saytında."]; v=ses("xeber",h); n=len(h); I={"tur":"sekil","fayl":f}
print(n,"hissə",v["duration"]); pl=[(0,"tam",None)]+novbe(v,1,n-1,I,["kunc","yox","alt","sol"])
yaz("xeber","DÜNYA",x["title"],x["source"],None,v,pl+[(n-1,"tam",None)],f)
# 2. tıxac
T=json.load(open("tixac-olcu.json")); B=datetime.timezone(datetime.timedelta(hours=4)); hm=datetime.datetime.fromisoformat(T["updatedAt"].replace("Z","+00:00")).astimezone(B)
J=[s for s in T["streets"] if s["level"] in("tixac","sixtixac")]; L=[s for s in T["streets"] if s["level"]=="leng"]
R=sorted(T["routes"],key=lambda r:r["typ"]-r["min"])[:3]; print(T["updatedAt"],[(s["name"],s["jamM"],s["extra"],s["level"]) for s in J+L],[(r["name"],r["min"],r["typ"]) for r in R])
kuc=lambda a:a.replace('küç.','küçəsi') if re.search('küç|prospekt|şos|yol',a) else a+' küçəsi'
km=lambda m:(f"{m/1000:.1f}".replace(".",",")+" kilometr") if m>=1000 else f"{round(m,-1)} metr"
h=[f"Bakı yollarında bu dəqiqə vəziyyət. Ölçü vaxtı {hm:%H:%M}."]
h+=[("Ən çətin yer: " if i==0 else "")+f"{kuc(s['name'])}, {s['dir']}. {km(s['jamM'])} boyunca tıxac var"+(f", yol adi haldan {s['extra']} dəqiqə çox çəkir." if s["extra"] else ".") for i,s in enumerate(J[:3])]
if not J: h+=["Ölçülən yollarda ciddi tıxac yoxdur."]
k=len(h)
if L: h+=["Hərəkət ləngdir: "+", ".join(s["name"].replace("küç.","küçəsi") for s in L[:4])+"."]
h+=[f"{r['name'].replace(' — ',', ')} istiqaməti indi {r['min']} dəqiqə çəkir, adi vaxt {r['typ']} dəqiqədir." for r in R if r["min"]>r["typ"]]
h+=["Tıxac xəritəsi və bütün küçələr 8ulduz nöqtə az saytında, Tıxac bölməsində."]
im=Image.open("tixac-sehife.png").convert("RGB").crop((0,390,1090,4270)); im.save("sehife.png"); im.crop((0,0,1090,900)).save("tst.png"); P={"tur":"sehife","fayl":"sehife.png"}
v=ses("tixac",h); n=len(h); print(n,"hissə",v["duration"]); print(*h,sep="\n")
b=(J[0]["name"].replace("küç.","küçəsi")+f"ndə {km(J[0]['jamM'])} tıxac") if J else "Bakıda yollar açıqdır"
if J: b=f"{J[0]['name'].replace('küç.','küçəsi')}: {km(J[0]['jamM']).replace('kilometr','km').replace('metr','m')} tıxac"
yaz("tixac","TIXAC",b,"8ulduz.az, Mapbox",f"{hm:%H:%M}",v,[(0,"tam",None),(1,"kunc",{**P,"pay":[0,.06]}),(k,"alt",{**P,"pay":[.1,.75]}),(n-1,"tam",None)],"tst.png")
# 3. idman
x=X["046fe6fff53bffb9"]; m=rc.extract_article(al(x["sourceUrl"]).decode("utf8","replace")); print("idman",m[:900])
f=sekil(x["imageUrl"],"sabah.png"); AD={"Chelsea":"Çelsi","Athletic":"Atletik","Real Betis":"Betis","SL Benfica":"Benfika","Porto":"Portu","Rio Ave":"Riu Ave","Famalicão":"Famalikan"}
G=[g for g in json.load(open("canli.json"))["matches"] if g["s"]=="ft" and g["t"]>"2026-12-21"]; LG={"PL":"İngiltərə","PD":"İspaniya","PPL":"Portuqaliya"}
im=Image.new("RGB",(1080,900),(10,30,56)); d=ImageDraw.Draw(im); d.rectangle((0,0,1080,120),fill=(24,140,84)); d.text((60,24),"Dünən bitən oyunlar",font=font("Black",62),fill="white")
for i,g in enumerate(G[:5]):
    y=140+i*146; d.rounded_rectangle((40,y,1040,y+134),20,fill=(20,48,84)); d.text((70,y+8),LG.get(g["c"],g["c"]),font=font("Medium",30),fill=(150,190,230)); a,b2=[AD.get(q,q) for q in(g["h"],g["a"])]
    ff=font("Black",46); d.text((70,y+56),a,font=ff,fill="white"); w=d.textlength(b2,font=ff); d.text((1010-w,y+56),b2,font=ff,fill="white"); s=f"{g['hs']} : {g['as']}"; w=d.textlength(s,font=font("Black",60)); d.text((540-w/2,y+38),s,font=font("Black",60),fill=(240,190,80))
im.save("hesab.png"); say="sıfır bir iki üç dörd beş altı yeddi".split()
def ns(g):
    a,b2=[AD.get(q,q) for q in(g["h"],g["a"])]; p,q=g["hs"],g["as"]
    return f"{a} və {b2} heç-heçə etdi, hesab {say[p]}-{say[q]}." if p==q else f"{a if p>q else b2} səfərdə qalib gəldi: {b2 if p>q else a} ilə oyun {say[max(p,q)]}-{say[min(p,q)]} bitdi." if q>p else f"{a} öz meydanında {b2} ilə oyunu {say[p]}-{say[q]} uddu."
c=cumle(m or x["summary"],520); h=["İdman xəbərləri. "+x["title"].replace('"','')+"."]+c; k=len(h); h+=["İndi isə dünən bitən oyunların nəticələri."]+[ns(g) for g in G[:5]]+["Canlı hesablar 8ulduz nöqtə az saytının İdman bölməsində."]
v=ses("idman",h); n=len(h); print(n,"hissə",v["duration"]); print(*h,sep="\n"); I={"tur":"sekil","fayl":f}; Q={"tur":"lovhe","fayl":"hesab.png"}
yaz("idman","İDMAN",x["title"],x["source"]+", football-data.org",None,v,[(0,"tam",None)]+novbe(v,1,k,I,["sol","yox","alt"])+[(k,"tam",None),(k+1,"kunc",Q),(n-1,"tam",None)],f)
