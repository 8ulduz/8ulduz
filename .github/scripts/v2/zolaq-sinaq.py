# Müvəqqəti sınaq: heç nə paylaşmır, model sorğusu yoxdur.
import json,os,subprocess,time,urllib.request,re,html
N=os.environ["NUMUNE"];os.makedirs(N,exist_ok=True)
def P(*a):print("SINAQ",*a,flush=True)
def get(u):return urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":"Mozilla/5.0"})).read()
def b(*v):return [v[1]/1000,v[0]/1000,(v[3]-v[1])/1000,(v[2]-v[0])/1000]
V=[("2135737208216723460",[b(198,404,218,591),b(657,314,727,681)],[b(899,342,949,630)],[]),
 ("flash1news/116222",[b(36,149,214,951),b(490,244,574,856),b(811,185,843,814)],[],[]),
 ("mediaaznews/218878",[b(471,287,519,715)],[],[]),
 ("sumqayit24_az/24976",[b(619,0,750,1000)],[b(508,359,532,638)],[]),
 ("Axaraz/144318",[],[],None),("vesti_az/102463",[],[],None)]
for n,(i,z,o,y) in enumerate(V,1):
  if y is None: continue
  try:
    if i.isdigit():
        t=json.loads(get("https://api.fxtwitter.com/i/status/"+i))["tweet"]["media"]["videos"][0]
        u=max([q for q in t.get("formats",t.get("variants",[])) if q.get("url") and "mp4" in (q.get("container") or q.get("content_type") or "") and q.get("bitrate",0)<=11e6] or [t],key=lambda q:q.get("bitrate",0))["url"]
    else:u=html.unescape(re.search(r'<video[^>]*src="([^"]+)"',get("https://t.me/"+i+"?embed=1").decode()).group(1))
    f=f"/tmp/{n}.mp4";open(f,"wb").write(get(u))
    S=".github/scripts/video-berpa.py"
    r=subprocess.run(["python3",S,"--olc",f],input=json.dumps({"zolaqlar":z}),capture_output=True,text=True);P(n,i,"olc",r.stdout.strip(),r.stderr[-600:].replace("\n"," | "))
    t=time.time();out=f"/tmp/o{n}.mp4"
    r=subprocess.run(["python3",S,f,out],input=json.dumps({"zolaqlar":z,"ortuk":o,"yazilar":[],"teze":True}),capture_output=True,text=True)
    d=float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f]))
    P(n,"san",round(time.time()-t,1),"video",round(d,1),r.stdout.strip(),r.stderr[-900:].replace("\n"," | "))
    if r.returncode: continue
    for g,ts in (("a",(.1,.3,.5)),("b",(.6,.75,.93))):
        a=[]
        for q in ts:a+=["-ss",str(d*q),"-i",f,"-ss",str(d*q),"-i",out]
        subprocess.run(["ffmpeg","-v","error","-y",*a,"-filter_complex","".join(f"[{k}:v]scale=480:854:force_original_aspect_ratio=decrease,pad=480:854:(ow-iw)/2:(oh-ih)/2[p{k}];" for k in range(6))+"".join(f"[p{k}]" for k in range(6))+"hstack=6","-frames:v","1","-q:v","3",f"{N}/{n}{g}.jpg"])
  except Exception as e:P(n,"səhv",repr(e)[:300])
