"""Birdəfəlik: rus nitqinin yazıya çevrilməsi (faster-whisper) 10 nümunədə. Yalnız oxuyur; fayllar işdən sonra silinir."""
import json, os, subprocess, time, urllib.parse, urllib.request
G = f"https://graph.facebook.com/{os.environ.get('FB_GRAPH_VERSION') or 'v27.0'}/"
TOK = os.environ["FB_PAGE_TOKEN"]
def get(p, q):
    q = {**q, "access_token": TOK}
    with urllib.request.urlopen(G + p + "?" + urllib.parse.urlencode(q), timeout=30) as r:
        return json.load(r)
pg = get(os.environ.get("FB_PAGE_ID", "1470250006171917"), {"fields": "instagram_business_account"})
ig = pg["instagram_business_account"]["id"]
nums = []
for u in ["misteralexandross", "lebedkoss", "ai_grnero", "ars_service_sakh", "stellan.lab", "sherlock.znaet"]:
    j = get(ig, {"fields": f"business_discovery.username({u}){{media.limit(30){{media_product_type,media_url,caption,view_count,permalink}}}}"})
    items = [m for m in j["business_discovery"]["media"]["data"] if m.get("media_product_type") == "REELS" and m.get("media_url")]
    items.sort(key=lambda m: -(m.get("view_count") or 0))
    for m in items[:2]:
        nums.append((u, m))
nums = nums[:10]
from faster_whisper import WhisperModel
models = {k: WhisperModel(k, device="cpu", compute_type="int8") for k in ("base", "small")}
for i, (u, m) in enumerate(nums):
    f = f"/tmp/w{i}.mp4"; w = f"/tmp/w{i}.wav"
    urllib.request.urlretrieve(m["media_url"], f)
    import numpy as np
    pcm = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-t", "60", "-i", f, "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True, check=True).stdout
    w = np.frombuffer(pcm, dtype=np.float32)
    print(f"\n### {i+1}. @{u} — {m.get('permalink')} — {m.get('view_count')} baxış")
    print("Başlıq:", (m.get("caption") or "").replace("\n", " ")[:200])
    for k, md in models.items():
        t = time.time()
        segs, info = md.transcribe(w, language=None, beam_size=1 if k == "base" else 3, vad_filter=True, condition_on_previous_text=False)
        segs = list(segs)
        txt = " ".join(s.text.strip() for s in segs)
        print(f"[{k}] dil {info.language} {info.language_probability:.2f}, nitq {sum(s.end-s.start for s in segs):.1f} s, {time.time()-t:.1f} s: {txt[:500]}")
    os.remove(f)
