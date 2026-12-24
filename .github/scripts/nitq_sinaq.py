# Müvəqqəti sınaq: heç nə paylaşmır, model xidmətinə sorğu yoxdur. Qeydə yalnız rəqəm düşür.
import collections, html, json, os, re, subprocess, sys, time, urllib.request
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np
import video_yazi as V
def P(*a): print("SINAQ", *a, flush=True)
P("cpu", os.cpu_count())
try:
    k = json.load(open(".video-v2/yazi-kes.json")); c = collections.Counter(); az = []
    for a, e in k.items():
        j = e["j"]; m = "turbo" if "turbo" in a else "small"
        c[(m, a.split("|")[2], j.get("dil"))] += 1
        if m == "small" and j.get("dil") in ("az", "tr"): az.append((j["dil"], j.get("dil_p"), round((j.get("az_p") or 0)+(j.get("tr_p") or 0), 2), j.get("nitq_s")))
    P("kes", len(k), dict((" ".join(map(str, q)), n) for q, n in c.most_common(30)))
    z = [a for a in az if (a[1] or 0) < .7]
    P("yerli", len(az), "p<.7", len(z), "onlardan cem>=.7", sum(a[2] >= .7 for a in z), "cem>=.6", sum(a[2] >= .6 for a in z)); P("siyahi", z)
except Exception as e: P("kes yoxdur", repr(e)[:200])
def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=60).read()
from faster_whisper import WhisperModel
t = time.time(); S = WhisperModel("small", device="cpu", compute_type="int8"); P("small yüklənmə", round(time.time()-t, 1))
t = time.time(); T = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8", download_root=os.path.expanduser("~/.cache/dil-asr"), local_files_only=True); P("turbo yüklənmə", round(time.time()-t, 1))
def pencere(audio, aralar, say):
    """Nitqi 30 saniyəlik pəncərələrə yığ, hər pəncərəyə bir ölçü."""
    out, cur, n = [], [], 0
    for h in aralar:
        x = audio[h["start"]:h["end"]]
        if n and n+len(x) > 30*16000: out.append(np.concatenate(cur)); cur, n = [], 0
        cur.append(x); n += len(x)
    if cur: out.append(np.concatenate(cur))
    return sorted(out, key=len, reverse=True)[:say]
def olc(m, parts):
    t = time.time(); r = []
    for x in parts:
        d, p, e = m.detect_language(audio=x); e = dict(e or []); r.append((round(len(x)/16000, 1), d, round(p, 2), round(e.get("az", 0), 2), round(e.get("tr", 0), 2)))
    return round(time.time()-t, 1), r
for i in ["telegrafmedia/42501","telegrafmedia/42497","telegrafmedia/42477","mediaaznews/218959","mediaaznews/218937","xeberleroxu/181890","azxeber1/66812","baku_es/77386","minval_az/174969","kulis_az/17875","apa_az/132670","oxuaze/204315","sumqayit24_az/24976","vesti_az/102463","Axaraz/144318"]:
    try:
        u = html.unescape(re.search(r'<video[^>]*src="([^"]+)"', get("https://t.me/"+i+"?embed=1").decode()).group(1))
        open("/tmp/v.mp4", "wb").write(get(u))
        pcm = subprocess.run(["ffmpeg","-v","error","-t","180","-i","/tmp/v.mp4","-vn","-ac","1","-ar","16000","-f","f32le","-"], capture_output=True).stdout
        a = np.frombuffer(pcm, dtype=np.float32)
        if not a.size: P(i, "səs yoxdur"); continue
        ar = V.nitq_aralari(a); sg = [a[h["start"]:h["end"]] for h in ar]
        P(i, "san", round(len(a)/16000), "hissə", len(ar), "nitq", round(sum(map(len, sg))/16000))
        t = time.time(); o, x = V.dil_olc(a, S); P("  small indi", round(time.time()-t, 1), {q: o.get(q) for q in ("dil","dil_p","az_p","tr_p")}, "xarici", len(x))
        P("  small pəncərə", *olc(S, pencere(a, ar, 9)))
        t = time.time(); o, x = V.dil_olc(a, T, True); P("  turbo indi", round(time.time()-t, 1), {q: o.get(q) for q in ("dil","dil_p","az_p","tr_p")})
        P("  turbo pəncərə", *olc(T, pencere(a, ar, 2)))
    except Exception as e: P(i, "səhv", repr(e)[:200])
