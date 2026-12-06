#!/usr/bin/env python3
"""Videodakı danışığın yazısı (transkript) — mətn videonun özündən gəlsin (koordinator, 2026-11-29; sahib: «səsini kəsib tərcüməsini
Az dilində verə bilərikmi»). Sahibin seçdiyi hesabların və X videolarının dəyəri danışıqdadır, paylaşımın izahında yox: izah çox vaxt
bir-iki sözdür. faster-whisper (pulsuz, GitHub Actions-da) ilk N saniyəni yazır; azərbaycanca mətn bu yazının faktlarından qurulur.

İşlədilmə: python3 video_yazi.py <fayl> [<fayl> …]   → hər fayla bir JSON sətri (stdout):
  {"fayl", "audio", "db", "dil", "dil_p", "nitq_s", "soz", "metn", "hisseler": [{"b", "s", "m"}], "xeta"?}
Dəyişənlər: YAZI_MODEL (small), YAZI_SANIYE (60).

Hədəfli yenidən dinləmə (koordinator, 2026-12-06 — Ms. Rachel [26]: small «Yes, have a baby», large-v3 və turbo «Yes, Habibi»):
  python3 video_yazi.py dinle <fayl> <dil> <b> <s> [<b> <s> …]   → hər aralığa bir JSON sətri (sıra ilə):
  {"b", "s", "metn", "soz": [[b, s, söz], …]} və ya {"b", "s", "xeta"}
Hissənin səsi ±DINLE_PAY saniyə kontekstlə YAZI_MODEL ilə (video-yazi.cjs: large-v3-turbo) söz vaxtları ilə yazılır; mətnə yalnız
ortası [b, s] aralığına düşən sözlər daxildir (qonşu hissənin sözləri yox). Bütün aralıqlar bir çağırışdadır — model bir dəfə yüklənir
(koordinator, 2026-12-06: əvvəl hər hissəyə ayrıca python və model, ~11 s/hissə).

Uydurma yazıdan qorunma (Whisper musiqidə və səs-küydə cümlə uydurur): VAD, əvvəlki mətnə söykənmə yoxdur, hissə atılır — nitq olmama
ehtimalı > 0,6, orta log-ehtimal < −1,0 və ya sıxılma nisbəti > 2,4 (təkrarlanan söz). Qalan hissələrin mətni «metn»dir.
"""
import json
import os
import re
import subprocess
import sys

SESSIZ = 0.6
LOGP_MIN = -1.0
SIXILMA_MAX = 2.4


def temiz(hisseler, uzun=None):
    """Etibarlı hissələr: [{b, s, m}] (başlanğıc, son, mətn). uzun: deşifrə olunmuş səsin saniyəsi — Whisper son hissənin sonunu səsin
    sonundan uzaq yazır (audit-sosial, 2026-12-06, ABC klipi: danışıq 127,3 s, fayl 126,5 s; 3 dəqiqə qaydasında klip bütöv göstərilir və
    video-xeber.cjs-in «tərcümənin vaxtları faylla uyğun deyil» qapısı bu ölçü xətasına düşürdü). Son səsin sonuna çəkilir; səsdən sonra
    başlayan hissə ola bilməz — atılır. Qapı dəyişmir: başqa faylın tərcüməsi yenə düşür."""
    out = []
    for h in hisseler:
        m = re.sub(r"\s+", " ", str(h.get("m") or "")).strip()
        if not m:
            continue
        if uzun is not None and float(h.get("b") or 0) >= uzun:
            continue
        if (h.get("sessiz") or 0) > SESSIZ or (h.get("logp") if h.get("logp") is not None else 0) < LOGP_MIN or (h.get("sixilma") or 0) > SIXILMA_MAX:
            continue
        if out and out[-1]["m"] == m:   # eyni cümlənin təkrarı — uydurmanın əlaməti
            continue
        s = float(h.get("s") or 0)
        out.append({"b": round(float(h.get("b") or 0), 1), "s": round(min(s, uzun) if uzun is not None else s, 1), "m": m})
    return out


def olc(fayl, model, saniye):
    def run(args):
        return subprocess.run(args, capture_output=True, text=True, timeout=180)
    pr = run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type", "-of", "json", fayl])
    st = json.loads(pr.stdout or "{}").get("streams", [])
    o = {"fayl": fayl, "audio": any(s.get("codec_type") == "audio" for s in st)}
    if not o["audio"]:
        return o
    vd = run(["ffmpeg", "-hide_banner", "-nostats", "-t", str(saniye), "-i", fayl, "-vn", "-af", "volumedetect", "-f", "null", "-"])
    m = re.search(r"mean_volume:\s*(-?[\d.]+)", vd.stderr or "")
    o["db"] = float(m.group(1)) if m else None
    # Səs ffmpeg ilə birbaşa massivə (video_qrup.py ilə eyni səbəb: PyAV versiyası).
    pcm = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-t", str(saniye), "-i", fayl, "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
                         capture_output=True, timeout=180).stdout
    import numpy as np
    audio = np.frombuffer(pcm, dtype=np.float32)
    if not audio.size:
        return o
    segs, info = model.transcribe(audio, language=None, beam_size=5, vad_filter=True, condition_on_previous_text=False)
    xam = [{"b": s.start, "s": s.end, "m": s.text, "sessiz": s.no_speech_prob, "logp": s.avg_logprob, "sixilma": s.compression_ratio} for s in segs]
    his = temiz(xam, audio.size / 16000)
    o.update({"dil": info.language, "dil_p": round(float(info.language_probability or 0), 3),
              "nitq_s": round(sum(max(0.0, h["s"] - h["b"]) for h in his), 1), "soz": sum(len(h["m"].split()) for h in his),
              "metn": " ".join(h["m"] for h in his), "hisseler": his, "atilan": len(xam) - len(his)})
    return o


DINLE_PAY = 1.5


def dinle(fayl, b, s, dil, model):
    """Hissənin [b, s] səsini ±DINLE_PAY kontekstlə söz vaxtları ilə yazır; aralığa düşən sözlər."""
    bas = max(0.0, b - DINLE_PAY)
    pcm = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-ss", f"{bas:.2f}", "-t", f"{(s + DINLE_PAY) - bas:.2f}", "-i", fayl,
                          "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True, timeout=120).stdout
    import numpy as np
    audio = np.frombuffer(pcm, dtype=np.float32)
    if not audio.size:
        return {"xeta": "səs yoxdur"}
    segs, _ = model.transcribe(audio, language=dil or None, beam_size=5, word_timestamps=True, vad_filter=False, condition_on_previous_text=False)
    sozler = []
    for sg in segs:
        for w in sg.words or []:
            wb, ws = bas + float(w.start), bas + float(w.end)
            if b <= (wb + ws) / 2 <= s:
                sozler.append([round(wb, 2), round(ws, 2), w.word.strip()])
    return {"metn": re.sub(r"\s+", " ", " ".join(x[2] for x in sozler)).strip(), "soz": sozler}


def main():
    if sys.argv[1:2] == ["dinle"]:
        from faster_whisper import WhisperModel
        model = WhisperModel(os.environ.get("YAZI_MODEL") or "large-v3-turbo", device="cpu", compute_type="int8",
                             download_root=os.environ.get("YAZI_QOVLUQ") or None)
        f, dil, ara = (sys.argv[2:] + ["", ""])[0], (sys.argv[2:] + ["", ""])[1], sys.argv[4:]
        for i in range(0, len(ara) - 1, 2):
            try:
                b, s = float(ara[i]), float(ara[i + 1])
                o = {"b": b, "s": s, **dinle(f, b, s, dil, model)}
            except Exception as e:  # noqa: BLE001 — bir aralıq alınmasa qalanları dinlənsin
                o = {"b": ara[i], "s": ara[i + 1], "xeta": str(e)[:200]}
            print(json.dumps(o, ensure_ascii=False), flush=True)
        return 0
    fayllar = sys.argv[1:]
    if not fayllar:
        print("işlədilmə: video_yazi.py <fayl> …", file=sys.stderr)
        return 2
    from faster_whisper import WhisperModel
    # YAZI_QOVLUQ: modelin keşi (ikinci rəy — large-v3-turbo geri dinləmənin keşindədir, video-yazi.cjs yaz); boşdursa Hugging Face keşi.
    model = WhisperModel(os.environ.get("YAZI_MODEL") or "small", device="cpu", compute_type="int8",   # boş dəyişən (Actions vars) — «small»
                         download_root=os.environ.get("YAZI_QOVLUQ") or None)
    saniye = int(os.environ.get("YAZI_SANIYE") or "60")
    for f in fayllar:
        try:
            o = olc(f, model, saniye)
        except Exception as e:  # noqa: BLE001 — bir fayl alınmasa qalanları yazılsın
            o = {"fayl": f, "xeta": str(e)[:200]}
        print(json.dumps(o, ensure_ascii=False), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
