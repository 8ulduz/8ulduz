#!/usr/bin/env python3
"""Videodakı danışığın yazısı (transkript) — mətn videonun özündən gəlsin (koordinator, 2026-11-29; sahib: «səsini kəsib tərcüməsini
Az dilində verə bilərikmi»). Sahibin seçdiyi hesabların və X videolarının dəyəri danışıqdadır, paylaşımın izahında yox: izah çox vaxt
bir-iki sözdür. faster-whisper (pulsuz, GitHub Actions-da) ilk N saniyəni yazır; azərbaycanca mətn bu yazının faktlarından qurulur.

İşlədilmə: python3 video_yazi.py <fayl> [<fayl> …]   → hər fayla bir JSON sətri (stdout):
  {"fayl", "audio", "db", "dil", "dil_p", "nitq_s", "soz", "metn", "hisseler": [{"b", "s", "m"}], "xeta"?}
Dəyişənlər: YAZI_MODEL (small), YAZI_SANIYE (60).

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


def main():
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
