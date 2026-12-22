# Gemini səsləri: nümunənin mətni bir neçə kişi səsi ilə, nümunəyə ən yaxını seçilir, xəbər onunla oxunur. Açar heç vaxt çap olunmur.
import base64,json,os,urllib.request,urllib.error,wave
from olcu import *
K=[os.environ.get(k) for k in("GEMINI_API_KEY","GEMINI_API_KEY_2","GEMINI_API_KEY_3")]; K=[k for k in K if k]
MD=["gemini-3.8-flash-tts","gemini-3.8-flash-lite-tts","gemini-3.1-flash-tts-preview"]
U="Azərbaycan televiziyasının təcrübəli xəbər aparıcısı kimi oxu: canlı, təbii, inamlı, danışıq ritmində. Yalnız bu mətni oxu: "
XEBER="Hörmətli izləyicilər, dekabrın iyirmi dördündə son doqquz ilin ən parlaq Ayı müşahidə olunacaq. Buna səbəb Ayın planetimizə son illərlə müqayisədə daha yaxın məsafədən keçməsidir. Alimlərin sözlərinə görə, həmin gün Ayın parlaqlığı adi vaxtdan təxminən on beş faiz çox olacaq."
def de(t,v,f):
    for m in MD:
        for n,k in enumerate(K,1):
            b=json.dumps({"contents":[{"parts":[{"text":U+t}]}],"generationConfig":{"responseModalities":["AUDIO"],"speechConfig":{"voiceConfig":{"prebuiltVoiceConfig":{"voiceName":v}}}}}).encode()
            try: r=json.load(urllib.request.urlopen(urllib.request.Request(f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent",b,{"content-type":"application/json","x-goog-api-key":k}),timeout=90))
            except urllib.error.HTTPError as e:
                print(v,m,"açar",n,e.code,e.read().decode("utf8","replace")[:350].replace("\n"," ")); continue
            except Exception as e: print(v,m,type(e).__name__); continue
            try: d=r["candidates"][0]["content"]["parts"][0]["inlineData"]
            except Exception: print(v,m,"səs yoxdur",json.dumps(r)[:200]); continue
            a=base64.b64decode(d["data"])
            if a[:4]==b"RIFF": open(f,"wb").write(a)
            else:
                with wave.open(f,"wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000); w.writeframes(a)
            print(v,m,"açar",n,d.get("mimeType"),len(a)); return m
os.makedirs("ses",exist_ok=True); subprocess.run("ffmpeg -v error -y -i aparici.mp4 -ac 1 -ar 16000 ses/numune.wav".split())
r=kes(pcm("ses/numune.wav")); R=mel(r)[::2]; o=[]
for v in ("Charon","Iapetus","Orus","Sadaltager","Rasalgethi","Algieba"):
    f=f"ses/{v}.wav"
    if de(T,v,f): x=kes(pcm(f)); q=f0(x); d=dtw(R,mel(x)[::2]); o.append((d,v)); print(f"{v} {len(x)/16000:.2f} s F0",np.percentile(q[q>0],[10,50,90]).round(),"fərq %.3f"%d)
v=sorted(o)[0][1] if o else None
if v: print("seçildi",v); de(XEBER,v,"ses/xeber.wav")
if not os.path.exists("ses/xeber.wav"): raise SystemExit("Gemini səsi alınmadı")
