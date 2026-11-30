# Birdəfəlik ölçü (2026-11-30; birləşmir): səs qrupu ölçüsü olan işlərdə danışığın dili. Hər klip üçün Whisper base (canlıdakı kimi) və
# large-v3-turbo: avtomatik dil + ilk 5 ehtimal + mətn; az, tr və avtomatik dilə məcburi yazı (mətn, orta logprob). Heç nə paylaşmır.
import json, os, subprocess, sys, urllib.request, zipfile, io, time
import numpy as np
from faster_whisper import WhisperModel
REPO, TOK = os.environ["GITHUB_REPOSITORY"], os.environ["GH_TOKEN"]
SINCE = os.environ.get("SINCE", "2026-11-29T00:00:00Z")
HEDEF = set((os.environ.get("HEDEF") or "").split(","))
def api(p, raw=False):
    r = urllib.request.urlopen(urllib.request.Request(p if p.startswith("http") else f"https://api.github.com/repos/{REPO}/{p}", headers={"authorization": f"Bearer {TOK}", "accept": "application/vnd.github+json"}), timeout=120)
    return r.read() if raw else json.loads(r.read())
runs = []
for page in range(1, 8):
    r = api(f"actions/workflows/sosial-video.yml/runs?branch=main&per_page=100&page={page}&created=%3E{SINCE}")
    runs += [x for x in r.get("workflow_runs", []) if x["event"] != "pull_request" and x["conclusion"] == "success"]
    if len(r.get("workflow_runs", [])) < 100: break
print(f"işlər: {len(runs)}", file=sys.stderr)
models = {}
def M(n):
    if n not in models: models[n] = WhisperModel(n, device="cpu", compute_type="int8")
    return models[n]
def pcm(f):
    b = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-t", "30", "-i", f, "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True, timeout=180).stdout
    return np.frombuffer(b, dtype=np.float32)
def yaz(model, a, lang=None):
    segs, info = model.transcribe(a, language=lang, beam_size=1, vad_filter=True, condition_on_previous_text=False)
    segs = list(segs)
    out = {"text": " ".join(s.text.strip() for s in segs), "lp": round(float(np.mean([s.avg_logprob for s in segs])), 3) if segs else None,
           "nitq": round(sum(max(0, s.end - s.start) for s in segs), 1)}
    if lang is None:
        out["dil"], out["p"] = info.language, round(info.language_probability, 3)
        out["top"] = [(k, round(v, 3)) for k, v in sorted(info.all_language_probs or [], key=lambda kv: -kv[1])[:6]]
    return out
os.makedirs("/tmp/q", exist_ok=True)
for run in runs:
    rid = run["id"]
    try:
        arts = api(f"actions/runs/{rid}/artifacts").get("artifacts", [])
        a = next((x for x in arts if x["name"] == "video-xeber" and not x["expired"]), None)
        if not a: continue
        z = zipfile.ZipFile(io.BytesIO(subprocess.run(["curl", "-sfL", "-H", f"authorization: Bearer {TOK}", a["archive_download_url"]], capture_output=True, timeout=300, check=True).stdout))
        x = json.loads(z.read("xeber.json"))
        q = x.get("ses_qrup") or {}
        if "dil" not in q: continue
        f = None
        if x.get("orijinal_ses") and "video.mp4" in z.namelist():
            f = f"/tmp/q/{rid}.mp4"; open(f, "wb").write(z.read("video.mp4")); menbe = "video.mp4 (orijinal səs)"
        else:
            u = (x.get("menbeVideo") or {}).get("url")
            try:
                b = urllib.request.urlopen(urllib.request.Request(u, headers={"user-agent": "Mozilla/5.0"}), timeout=120).read()
                f = f"/tmp/q/{rid}.src"; open(f, "wb").write(b); menbe = "mənbə url"
            except Exception as e:
                print(json.dumps({"is": rid, "vaxt": run["created_at"], "title": x.get("title"), "tur": x.get("tur"), "kredit": (x.get("menbeVideo") or {}).get("kredit"), "q": q, "xeta": f"klip: {str(e)[:80]}"}, ensure_ascii=False), flush=True)
                continue
        au = pcm(f)
        if not au.size: continue
        row = {"is": rid, "vaxt": run["created_at"], "title": x.get("title"), "tur": x.get("tur"), "kredit": (x.get("menbeVideo") or {}).get("kredit"), "q": q, "menbe": menbe}
        b = M("base"); row["base"] = yaz(b, au)
        for l in ("az", "tr"): row[f"base_{l}"] = yaz(b, au, l)
        guclu = (q.get("nitq_s") or 0) >= 4 and (q.get("soz") or 0) >= 12
        if guclu or str(rid) in HEDEF or q.get("grup") in (1, 2):
            t = M("large-v3-turbo"); row["turbo"] = yaz(t, au)
            row["turbo_az"] = yaz(t, au, "az")
        print(json.dumps(row, ensure_ascii=False), flush=True)
    except Exception as e:
        print(json.dumps({"is": rid, "xeta": str(e)[:200]}), flush=True)
