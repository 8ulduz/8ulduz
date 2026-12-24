#!/usr/bin/env python3
"""Əvvəlcə səsdən dili tanı. Azərbaycan və türk nitqini yazıya çevirmə.
Yalnız başqa dildəki nitqi tərcümə üçün öz vaxtları ilə yaz.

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
import functools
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
        if out and out[-1]["m"] == m and float(h.get("b") or 0) <= out[-1]["s"] + .1:
            continue
        s = float(h.get("s") or 0)
        out.append({"b": round(float(h.get("b") or 0), 1), "s": round(min(s, uzun) if uzun is not None else s, 1), "m": m})
    return out


def yerlidir(dil):
    return re.split("[-_]", (dil or "").strip().lower())[0] in ("az", "aze", "tr", "tur")


def nitq_aralari(audio, fasile=1000):
    from faster_whisper.vad import VadOptions, get_speech_timestamps
    return get_speech_timestamps(audio, VadOptions(min_speech_duration_ms=250, min_silence_duration_ms=fasile,
                                                   max_speech_duration_s=15, speech_pad_ms=100))


def replika_aralari(audio, aralar):
    """Dili məlum xarici aralığın daxilində qısa fasilələri də ayır.
    İkinci VAD birincinin sərhədindən kənara çıxmır, söz qısaltmır."""
    qisa = nitq_aralari(audio, 350)
    netice = []
    for b, s in aralar:
        son = b
        for sol, sag in zip(qisa, qisa[1:]):
            a, z = round(sol["end"]/16000, 2), round(sag["start"]/16000, 2)
            if a-son >= .25 and s-z >= .25 and z-a >= .1:
                netice.append([son, a])
                son = z
        netice.append([son, s])
    return netice


def pencereler(audio, aralar, say=2):
    """İkinci rəy üçün nitqi 30 saniyəlik pəncərələrə yığ. Model onsuz da hər
    ölçüdə 30 saniyə işləyir: 6 qısa hissə 26 s, bir dolu pəncərə 4 s çəkir
    və daha əmin cavab verir. Çox pəncərədən ən dolusu hər yarıdan seçilir."""
    import numpy as np
    qrup, uzun = [], 0
    for h in aralar:
        n = h["end"] - h["start"]
        if not qrup or uzun + n > 30*16000:
            qrup.append([])
            uzun = 0
        qrup[-1].append(audio[h["start"]:h["end"]])
        uzun += n
    qrup = [np.concatenate(q) for q in qrup]
    if len(qrup) > say:
        qrup = [max(qrup[i*len(qrup)//say:(i+1)*len(qrup)//say], key=len) for i in range(say)]
    return qrup


def dil_olc(audio, model, yalniz_dil=False, pencere=False):
    """Dil tanıma söz yaratmır. Qarışıq videoda xarici hissələr ayrıca işlənir."""
    hisseler = []
    aralar = nitq_aralari(audio)
    # Uzun film parçasında dili müxtəlif yerlərdən ölç. Seçilən səhnə
    # sonradan yenidən tam yoxlanır. Fasilələr həmişə bütün parçadandır.
    yoxla = aralar
    if yalniz_dil and pencere:
        yoxla, son = [], 0
        parcalar = pencereler(audio, aralar)
        for q in parcalar:
            yoxla.append({"start": son, "end": son + len(q)})
            son += len(q)
    elif yalniz_dil and len(aralar) > 6:
        yoxla = [max(aralar[i*len(aralar)//6:(i+1)*len(aralar)//6], key=lambda a: a["end"]-a["start"]) for i in range(6)]
    for i, h in enumerate(yoxla):
        b, s = h["start"], h["end"]
        dil, p, ehtimal = model.detect_language(audio=parcalar[i] if yalniz_dil and pencere else audio[b:s])
        ehtimal = dict(ehtimal or [])
        az, tr = ehtimal.get("az", 0), ehtimal.get("tr", 0)
        # Modelin az və tr arasında bölünən səsi zəif xarici cavabdan qoru.
        if not yerlidir(dil) and az + tr > p:
            dil, p = ("az", az) if az >= tr else ("tr", tr)
        if dil:
            hisseler.append((b, s, dil, p, az, tr))
    # Qısa küyün dil ehtimalı zəif olur. Məsələn, 55 saniyə yerli nitqin
    # əvvəlində 0,97 saniyəlik "ko 0,36" bütöv klipi xarici etməməlidir.
    yerli = any(yerlidir(h[2]) for h in hisseler)
    xarici = [h for h in hisseler if not yerlidir(h[2]) and
              (h[3] >= .7 or ((h[1] - h[0]) >= 2 * 16000 and (not yerli or h[3] >= .5)))]
    # Qısa cavabı yalnız qonşu aydın nitqlə dili üst-üstə düşəndə saxla.
    guclu = [h for h in xarici if h[3] >= .8]
    xarici = [h for i, h in enumerate(hisseler) if h in xarici or (
        not yerlidir(h[2]) and h[3] >= .4 and h[4] + h[5] < .1 and
        any(q in guclu and q[2] == h[2] and max(q[0]-h[1], h[0]-q[1]) <= 3*16000
            for q in hisseler[max(0, i-1):i+2]))]
    secim = hisseler if yalniz_dil or not xarici else xarici
    cavab = {"yalniz_dil": True, "nitq_s": 0, "soz": 0, "metn": "", "hisseler": []}
    if not secim:
        return cavab, []
    muddet = {}
    for b, s, dil, *_ in secim:
        muddet[dil] = muddet.get(dil, 0) + s - b
    dil = max(muddet, key=muddet.get)
    cem = sum(muddet.values())
    def orta(i):
        return round(sum((h[1] - h[0]) * h[i] for h in secim if i != 3 or h[2] == dil) / cem, 3)
    cavab.update(dil=dil, dil_p=orta(3), az_p=orta(4), tr_p=orta(5), nitq_s=round(cem / 16000, 1))
    if yalniz_dil:
        cavab["nitq_vaxtlari"] = [[round(h["start"]/16000, 2), round(h["end"]/16000, 2)] for h in aralar]
        cavab["olculen_s"] = len(audio)/16000
    if yalniz_dil or not xarici:
        return cavab, []
    return cavab, xarici


def natamam(b, s, his):
    # VAD 1 s fasilədə nitqi bölür. Sərhəd payı və yuvarlaqlaşdırma
    # nəzərə alınır. Bir söz bütün aralığı təsdiqləmir.
    son = b
    for h in his:
        if h["s"] <= b or h["b"] >= s:
            continue
        if h["b"] - son > 1.25:
            return True
        son = max(son, h["s"])
    return son == b or s - son > 1.25


@functools.lru_cache(maxsize=1)
def deqiq_model(qovluq):
    # Yalnız xarici dil müəyyən edildikdən sonra. Adi montajda şəbəkədən
    # model endirmə, işçinin artıq bərpa etdiyi ikinci modeldən istifadə et.
    try:
        from faster_whisper import WhisperModel
        return WhisperModel("large-v3-turbo", device="cpu", compute_type="int8",
                            download_root=qovluq, local_files_only=True)
    except (OSError, RuntimeError, ValueError):
        return None


def birlikde_yaz(audio, model, xarici, beam_size):
    """Eyni dildəki qısa replikaları kontekstdə dinlə. Yalnız seçilmiş
    səs parçalarını birləşdir, hər sözü öz ilkin aralığına qaytar."""
    import numpy as np
    qruplar, uzun = [], 0
    for b, s, dil, *_ in xarici:
        if not qruplar or dil != qruplar[-1][-1][2] or b - qruplar[-1][-1][1] > 12*16000 or uzun + s-b > 22*16000:
            qruplar.append([])
            uzun = 0
        qruplar[-1].append((b, s, dil, uzun))
        uzun += s-b
    netice = {}
    for qrup in qruplar:
        if len(qrup) < 2:
            continue
        ses = np.concatenate([audio[b:s] for b, s, *_ in qrup])
        segs, _ = model.transcribe(ses, language=qrup[0][2], beam_size=beam_size, word_timestamps=True,
                                   vad_filter=False, condition_on_previous_text=False)
        rows = {b: [] for b, *_ in qrup}
        i = 0
        for sg in segs:
            words = sg.words or []
            if not words or "".join(w.word for w in words).strip() != sg.text.strip():
                break
            part = None
            for w in words:
                orta = (w.start + w.end) * 8000
                while i+1 < len(qrup) and orta >= qrup[i+1][3]:
                    i += 1
                    part = None
                b, s, _, offset = qrup[i]
                if part is None:
                    part = {"b": max(b/16000, w.start+(b-offset)/16000), "m": "",
                            "sessiz": sg.no_speech_prob, "logp": sg.avg_logprob, "sixilma": sg.compression_ratio}
                    rows[b].append(part)
                part["m"] += w.word
                part["s"] = min(s/16000, w.end+(b-offset)/16000)
        else:
            # Zəif, itmiş və ya vaxta sığmayan replikaları ayrıca dinlə.
            for b, s, *_ in qrup:
                his = temiz(rows[b])
                if (len(his) == len(rows[b]) and all(h["s"] > h["b"] for h in his)
                        and not natamam(b/16000, s/16000, his)):
                    netice[b] = rows[b]
    return netice


def nitqi_yaz(audio, model, *, yalniz_dil=False, pencere=False, beam_size=5, word_timestamps=False):
    olcu, xarici = dil_olc(audio, model, yalniz_dil, pencere)
    xam, soz = [], []
    qovluq = os.environ.get("YAZI_DEQIQ_QOVLUQ")
    if xarici and qovluq and not word_timestamps:
        deqiq = deqiq_model(qovluq)
        if deqiq is not None:
            model = deqiq
            olcu["deqiq"] = True
    birge = birlikde_yaz(audio, model, xarici, beam_size) if olcu.get("deqiq") and len(xarici)>1 else {}
    for b, s, dil, *_ in xarici:
        if b in birge:
            xam.extend(birge[b])
            continue
        segs, _ = model.transcribe(audio[b:s], language=dil, beam_size=beam_size, word_timestamps=word_timestamps or bool(qovluq),
                                   vad_filter=False, condition_on_previous_text=False)
        # Hər hissənin vaxtını orijinal videonun vaxtına qaytar.
        def vaxt(t):
            return min(s / 16000, b / 16000 + t)
        for sg in segs:
            if vaxt(sg.start) >= vaxt(sg.end):
                continue
            xam.append({"b": vaxt(sg.start), "s": vaxt(sg.end), "m": sg.text,
                        "sessiz": sg.no_speech_prob, "logp": sg.avg_logprob, "sixilma": sg.compression_ratio})
            if word_timestamps:
                soz.extend((vaxt(w.start), vaxt(w.end), w.word.strip()) for w in sg.words or [] if vaxt(w.start) < vaxt(w.end))
    if xarici:
        his = [h for h in temiz(xam) if h["s"] > h["b"] and any(c.isalnum() for c in h["m"])]
        # Yalnız xarici nitq kimi tanınan aralıqlar. Sükut və az/tr
        # hissələri iki altyazı arasında boşluq yarada bilər.
        aralar = [[round(b/16000, 2), round(s/16000, 2)] for b, s, *_ in xarici]
        # Söz vaxtı bəzən bir heca qədərdir. Qısa tək cavabı
        # öz nitq aralığında göstər, növbəti danışığa keçirmə.
        for b, s in aralar:
            if s-b <= 1:
                qisa = [h for h in his if h["b"] < s and h["s"] > b]
                if len(qisa) == 1 and qisa[0]["s"] - qisa[0]["b"] < .5:
                    qisa[0].update(b=round(b, 1), s=round(s, 1))
        olcu["xarici_aralar"] = aralar
        if not word_timestamps and any(s-b >= 4 for b, s in aralar):
            olcu["replika_aralari"] = replika_aralari(audio, aralar)
        olcu["bos_xarici"] = sum(natamam(b, s, his) for b, s in aralar)
        olcu.update(yalniz_dil=False, nitq_s=round(sum(h["s"] - h["b"] for h in his), 1),
                    soz=sum(len(h["m"].split()) for h in his), metn=" ".join(h["m"] for h in his),
                    hisseler=his, atilan=len(xam) - len(his))
    return olcu, xam, soz


def olc(fayl, model, saniye):
    def run(args):
        return subprocess.run(args, capture_output=True, text=True, timeout=180)
    pr = run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type", "-of", "json", fayl])
    pr.check_returncode()
    st = json.loads(pr.stdout or "{}").get("streams", [])
    o = {"fayl": fayl, "audio": any(s.get("codec_type") == "audio" for s in st)}
    if not o["audio"]:
        return o
    vd = run(["ffmpeg", "-hide_banner", "-nostats", "-t", str(saniye), "-i", fayl, "-vn", "-af", "volumedetect", "-f", "null", "-"])
    m = re.search(r"mean_volume:\s*(-?[\d.]+)", vd.stderr or "")
    o["db"] = float(m.group(1)) if m else None
    # Səs ffmpeg ilə birbaşa massivə (video_qrup.py ilə eyni səbəb: PyAV versiyası).
    pcm = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-t", str(saniye), "-i", fayl, "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
                         capture_output=True, timeout=180, check=True).stdout
    import numpy as np
    audio = np.frombuffer(pcm, dtype=np.float32)
    if not audio.size:
        raise ValueError("səs axını oxunmadı")
    o.update(nitqi_yaz(audio, model, yalniz_dil=os.environ.get("YAZI_YALNIZ_DIL") == "1", pencere=os.environ.get("YAZI_PENCERE") == "1")[0])
    return o


DINLE_PAY = 1.5


def dinle(fayl, b, s, dil, model):
    """Hissənin [b, s] səsini ±DINLE_PAY kontekstlə söz vaxtları ilə yazır; aralığa düşən sözlər."""
    if yerlidir(dil):
        return {"metn": "", "soz": []}
    bas = max(0.0, b - DINLE_PAY)
    pcm = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-ss", f"{bas:.2f}", "-t", f"{(s + DINLE_PAY) - bas:.2f}", "-i", fayl,
                          "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True, timeout=120).stdout
    import numpy as np
    audio = np.frombuffer(pcm, dtype=np.float32)
    if not audio.size:
        return {"xeta": "səs yoxdur"}
    _, _, soz = nitqi_yaz(audio, model, word_timestamps=True)
    sozler = []
    for start, end, w in soz:
        wb, ws = bas + start, bas + end
        if b <= (wb + ws) / 2 <= s:
            sozler.append([round(wb, 2), round(ws, 2), w])
    return {"metn": re.sub(r"\s+", " ", " ".join(x[2] for x in sozler)).strip(), "soz": sozler}


def esas_model(ad):
    from faster_whisper import WhisperModel
    return WhisperModel(os.environ.get("YAZI_MODEL") or ad, device="cpu", compute_type="int8",
                        download_root=os.environ.get("YAZI_QOVLUQ") or None)


def main():
    if sys.argv[1:2] == ["dinle"]:
        model = esas_model("large-v3-turbo")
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
    model = esas_model("small")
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
