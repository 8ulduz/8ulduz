# Birdəfəlik ölçü (birləşmir; koordinator, 2026-12-03): Ms. Rachel [23] və [26] seqmentlərinin mənbə səsi. Gemini yoxdur.
# 1) Pipeline-ın özü kimi: video_yazi.py olc (small, beam 5, vad, YAZI_SANIYE=120) + video-yazi.cjs seqmentler (hərfli, b < 120, s > b, ilk 40).
# 2) [23], [26]: ±3 s kontekst — large-v3 (və müqayisə üçün large-v3-turbo), word_timestamps, beam_size=5, language=en.
import json, os, subprocess, sys, re
sys.path.insert(0, ".github/scripts")
import video_yazi
from faster_whisper import WhisperModel

URL = "https://video.twimg.com/amplify_video/2127456784017436672/vid/avc1/640x360/oTJG7KuZ4gNmQZQJ.mp4?tag=29"
os.makedirs("olc-out", exist_ok=True)
subprocess.run(["curl", "-sSL", "-o", "rachel.mp4", URL], check=True)
small = WhisperModel("small", device="cpu", compute_type="int8")
o = video_yazi.olc("rachel.mp4", small, 120)
seg = [{"b": float(h["b"]), "s": min(float(h["s"]), 120.0), "m": re.sub(r"\s+", " ", str(h.get("m", ""))).strip()} for h in o.get("hisseler", [])]
seg = [h for h in seg if re.search(r"[^\W\d_]", h["m"]) and h["b"] < 120 and h["s"] > h["b"]][:40]
L = [f"Mənbə: {URL}", f"small (pipeline: video_yazi.py, beam 5, vad, 120 s): dil {o.get('dil')} {o.get('dil_p')}, {len(seg)} hissə", ""]
for i, h in enumerate(seg, 1):
    L.append(f"[{i}] {h['b']:.2f}–{h['s']:.2f} {h['m']}")
L.append("")
pcm_wav = lambda b, s, ad: subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{b:.2f}", "-to", f"{s:.2f}", "-i", "rachel.mp4", "-vn", "-ac", "1", "-ar", "16000", ad], check=True)
modeller = {ad: WhisperModel(ad, device="cpu", compute_type="int8") for ad in ["large-v3", "large-v3-turbo"]}
netice = {}
for n in [23, 26]:
    if n > len(seg):
        L.append(f"[{n}] yoxdur (cəmi {len(seg)})"); continue
    h = seg[n - 1]
    b, s = max(0.0, h["b"] - 3), h["s"] + 3
    ad = f"olc-out/seg{n}.wav"
    pcm_wav(b, s, ad)
    L += [f"## [{n}] {h['b']:.2f}–{h['s']:.2f} s (kontekst {b:.2f}–{s:.2f})", f"small (pipeline): {h['m']}"]
    netice[n] = {"small": h["m"], "b": h["b"], "s": h["s"]}
    for ad_m, m in modeller.items():
        # Səs ffmpeg ilə massivə (video_yazi.py kimi — PyAV versiyası metadata_errors-u tanımır).
        import numpy as np
        pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", ad, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True, check=True).stdout
        ss, info = m.transcribe(np.frombuffer(pcm, dtype=np.float32), language="en", beam_size=5, word_timestamps=True, vad_filter=False, condition_on_previous_text=False)
        ss = list(ss)
        metn = " ".join(x.text.strip() for x in ss)
        sozler = [(round(b + w.start, 2), round(b + w.end, 2), w.word.strip(), round(w.probability, 2)) for x in ss for w in (x.words or [])]
        L.append(f"{ad_m}: {metn}")
        L.append(f"{ad_m} sözlər (mütləq vaxt s, ehtimal): " + "; ".join(f"{a:.2f}–{e:.2f} «{w}» {p}" for a, e, w, p in sozler))
        netice[n][ad_m] = {"metn": metn, "sozler": sozler}
    L.append("")
open("olc-out/ses.md", "w").write("\n".join(L) + "\n")
json.dump({"hisseler": seg, "netice": netice}, open("olc-out/ses.json", "w"), ensure_ascii=False, indent=1)
print("\n".join(L))
