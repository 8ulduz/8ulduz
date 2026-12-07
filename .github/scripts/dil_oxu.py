#!/usr/bin/env python3
"""Oxunuş qapısı: diktor mətni səsə düzgün hazırlanırmı və səs deyiləni deyirmi (sahib, 2026-11-29: «Başqa videoda COP 31 cop
oxuyur və digər çoxlu səhvlər var. … Düzgün yazan və oxuyan birdəfəlik həll tap.»).

Üç qat (yazı qapısı — dil-yoxla.cjs — bundan əvvəldir):
  1. hazirla(mətn)   səsə hazırlamadan (az_text.for_voice) ƏVVƏL yazılışın düzəldilməsi — az_text-in bilmədiyi siniflər:
                     kiçik hərfli qısaltma + rəqəm («Cop31» → «COP31»: «kop otuz bir»), tək hərf + rəqəm («G20» → «ci 20», «F-16» →
                     «ef 16», «5G» → «5 ci»; hərf adları ses-lugat.json «tek_herf»), sürət vahidi («120 km/saat» → «saatda 120 kilometr»,
                     «15 m/s» → «saniyədə 15 metr»), kəsr («1/8 final» → «səkkizdə bir final»), «OPEC+» → «opek plyus», rum rəqəmi
                     («I Qarabağ müharibəsi»). Yalnız videonun səsi üçündür: saytın «Dinlə» səsi (az_text.py, ses-worker) dəyişmir.
  2. oxunmayan(mətn) hazırlanmış mətndə səsin oxuya bilmədiyi qalıq: rəqəm, «/», «=», «@» … Olmamalıdır; varsa video getmir.
  3. Dinleyici       geri dinləmə: səs hazır olandan sonra Whisper onu yazır, yazılan gözlənən oxunuşla hərf səviyyəsində
                     tutuşdurulur (muqayise). İtən və ya başqa söz kimi eşidilən söz varsa cümlə başqa yazılışla bir dəfə də
                     səsləndirilir (video_ses.py); yenə alınmırsa hesabatda qalır və son qapı (yoxla) videonu saxlayır.

İşlədilmə:
  python3 dil_oxu.py yoxla <video.json> [dinleme.json] [gözləmə s] [son]
                                                         — son qapı: oxunmayan qalıq (kod 1), dinləmə hesabatı (kod 4: səsdə itən söz;
                                                           kod 5: oxunuş var, amma dinləmə aləti işləməyib). Diktorsuz video: tətbiq olunmur
  python3 dil_oxu.py olc <korpus.json> <çıxış qovluğu>   — ölçü: hər Whisper modeli üçün yalan həyəcan, tutma payı, vaxt (CI)
  VIDEO_DINLE_MODEL  Whisper modeli (faster-whisper adı; standart DINLE_MODEL)
  DINLE_MODELLER     ölçüdə sınanan modellər, vergüllə
"""
import difflib
import json
import os
import re
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
SES = os.path.join(os.path.dirname(HERE), "ses-server")
sys.path.insert(0, SES)
import az_text  # noqa: E402

UP, LO = az_text.UP, az_text.LO
DINLE_MODEL = "large-v3-turbo"
BABEK_RATE = "+0%"   # video səsi ilə eyni sürət (video_ses.BABEK_RATE; sahib, 2026-12-06: «babəkin oxunuşu sürəti artırılsın»)
DINLE_SUA = 5
# Söz «itib» sayılır: hərflərinin bu paydan azı eşidilənlə üst-üstə düşür (ölçü: dil-olcu işi, docs/sosial-video.md «Dil qapısı»).
ITEN_PAY = 0.5
# Bundan qısa söz yoxlanmır: «və», «bu», «ki» Whisper-də tez-tez udulur, səsdə isə var.
ITEN_MIN_HERF = 4
ROMAN_AD = "Qarabağ|Vətən|Avropa|İslam|Bakı|Türk|Çeçenistan|Körfəz|Balkan"


def tek_herf():
    """Tək hərfin adı (G20 → «ci», F-16 → «ef»): ses-lugat.json «tek_herf», yoxdursa Azərbaycan hərf adı."""
    try:
        with open(os.path.join(SES, "ses-lugat.json"), encoding="utf-8") as f:
            t = json.load(f).get("tek_herf") or {}
    except (OSError, ValueError):
        t = {}
    return {k: v for k, v in t.items() if isinstance(v, str) and v and set(v) <= az_text.ALLOWED}


TEK = tek_herf()


def _herf(h):
    return TEK.get(h) or az_text.LETTERS.get(az_text.lower_az(h), az_text.lower_az(h))


def _qisaltma(m):
    """«Cop31», «cop31», «Covid-19» → «COP31», «COVID-19»: az_text qısaltmanı yalnız böyük hərflə tanıyır."""
    w = m.group(1)
    for cand in (az_text.upper_az(w), w.upper()):
        if cand != w and (cand in az_text.LEXICON or az_text.lower_az(cand) in az_text.ACRONYMS):
            return cand + m.group(2)
    return m.group(0)


def _kod(m):
    """Tək hərflər və rəqəmlərdən ibarət yazılış («G20», «F-16», «5G», «H5N1») → hərf adları və rəqəmlər ayrı-ayrı. Hərf adı böyük
    hərflə başlayır («Ci 20»): az_text «20 ci»ni sıra sayı («iyirminci») saymasın. İki hərf yanaşıdırsa (COP31) toxunulmur."""
    w = m.group(0)
    if not re.search(r"\d", w) or not re.search(rf"[{UP}]", w) or re.search(rf"[{UP}]{{2}}", w):
        return w
    parts = re.findall(rf"\d+|[{UP}]", w)
    return " ".join(p if p.isdigit() else _herf(p).capitalize() for p in parts)


def _vahid(ad, sek):
    """Vahid şəkilçisi ilə: «metr» + «dək» → «metrədək», «kilometr» + «ə» → «kilometrə»."""
    if not sek:
        return ad
    return ad + "ədək" if sek in ("dək", "ədək") else az_text.attach(ad, sek, True)


def _kesr(m):
    """«1/8 final» → «səkkizdə bir final»."""
    return f"{az_text.attach(az_text.number_words(int(m.group(1))), 'də', True)} bir {m.group(2)}"


def hazirla(text):
    """Səsə hazırlamadan əvvəl yazılışın düzəldilməsi (yuxarıdakı siniflər). Nəticə az_text.for_voice-a gedir."""
    if not az_text.LEXICON:
        az_text.load_lexicon()
    t = str(text)
    # Sürət: «120 km/saat», «90-110 km/s» → «saatda 120 kilometr»; «15 m/s», «15-20 m/san» → «saniyədə 15 metr»
    reqem = r"(\d+(?:[.,]\d+)?(?:\s?[-–]\s?\d+(?:[.,]\d+)?)?)"
    sek = rf"(?:\.?-([{LO}]+)\b|\.(?=\s|$))?"          # «m/san-dək», «km/saat-a»: şəkilçi vahidə yapışır
    t = re.sub(reqem + r"\s?km\s?/\s?(?:saat|s|h)\b" + sek, lambda m: f"saatda {m.group(1)} {_vahid('kilometr', m.group(2))}", t)
    t = re.sub(reqem + r"\s?m\s?/\s?(?:san|s)\b" + sek, lambda m: f"saniyədə {m.group(1)} {_vahid('metr', m.group(2))}", t)
    t = re.sub(r"\bkm\s?/\s?(?:saat|s|h)\b", "kilometr saat", t)
    # Kəsr mərhələ adı: «1/8 final»
    t = re.sub(r"\b1/(\d{1,2})\s+(final\w*)", _kesr, t)
    # Rum rəqəmi adın önündə: «I Qarabağ müharibəsi», «II Avropa Oyunları»
    t = re.sub(rf"\b([IVX]{{1,4}})\s+(?=(?:{ROMAN_AD})\b)",
               lambda m: az_text.ordinal_words(az_text.roman_value(m.group(1))) + " " if az_text.roman_value(m.group(1)) else m.group(0), t)
    # Kiçik hərflə yazılmış qısaltma + rəqəm
    t = re.sub(rf"(?<![{UP}{LO}\d])([{UP}{LO}]{{2,6}})(-?\d)", _qisaltma, t)
    # Tək hərf + rəqəm: G20, F-16, U-21, A320, R-255, H5N1; rəqəm + tək hərf: 5G, 3D, 4K
    t = re.sub(rf"(?<![{UP}{LO}\d-])[{UP}\d]+(?:-[{UP}\d]+)*(?![{UP}{LO}\d])", _kod, t)
    # «X» sosial şəbəkəsi (rum rəqəmi deyil: az_text «X əsr»i özü oxuyur)
    t = re.sub(r"(?<![\w-])X(?=\s+(?:sosial|hesab|platforma|şəbəkə|səhifə|paylaşım|istifadəçi)|\s*\()", "İks", t)
    # «OPEC+» → «OPEC plyus»; etiket işarəsi oxunmur
    t = re.sub(rf"(?<=[{UP}{LO}])\+(?=[\s.,;:!?)]|$)", " plyus", t)
    t = re.sub(rf"#(?=[{UP}{LO}])", "", t)
    # Qalan «/»: sözlər və rəqəmlər arasında boşluq (24/7 → 24 7, və/və ya)
    t = re.sub(r"(?<=\w)\s?/\s?(?=\w)", " ", t)
    return t


def seslendir(text, hyphens=False):
    """Videonun səsinə gedən mətn: hazirla + az_text.for_voice."""
    return az_text.for_voice(hazirla(text), hyphens=hyphens)


def oxunmayan(text):
    """Səsə hazırlanmış mətndə oxunmayan qalıq: rəqəm və durğudan başqa işarələr. Boş siyahı — hər şey sözdür."""
    v = seslendir(text)
    return sorted(set(re.findall(r"\d+|[^\w\s.,;:!?…«»\"“”„'’()\-–—]", v)))


# --- Geri dinləmə -------------------------------------------------------------------------------------------------------------
def sozler(text):
    """Müqayisə üçün sözlər: səsə gedən mətn (rəqəm, qısaltma sözlə), kiçik hərf, durğusuz. Hərf-hərf oxunan qısaltma bir sözdür
    («PUA» → «peua»): ayrı-ayrı hərf adları («pe», «u», «a») yoxlamaq üçün çox qısadır, qısaltma bütöv itəndə isə görünməlidir."""
    out = []
    for part in az_text.SENT_END.split(seslendir(text, hyphens=True).strip()):
        said = re.sub(r"\s+", " ", az_text.fold(az_text.lower_az(part))).strip(" -")
        out += said.replace("-", "").split()
    return out


# Whisper (large-v3-turbo) rəqəmdən sonrakı ölçü vahidini qısaltma ilə yazır: diktor «on üç santimetr» deyir, eşidilən «13 cm» olur (iş
# 47856997466, «Şəkidə 13 santimetr qar yağacaq.» iki dəfə rədd edildi). Eşidilən mətndə qısaltma yalnız rəqəmdən sonra öz vahidinin
# tam sözünə açılır — «13 km» «kilometr» olur, «santimetr» yerinə keçmir; vahid eşidilməyibsə söz yenə itən sayılır.
ESIDILEN_VAHID = (("cm", "santimetr"), ("sm", "santimetr"), ("mm", "millimetr"), ("km", "kilometr"), ("m", "metr"),
                  ("kg", "kiloqram"), ("kq", "kiloqram"), ("°c", "dərəcə"), ("°", "dərəcə"), ("%", "faiz"))


def esidilen_vahid(heard):
    """Eşidilən mətndə rəqəm + vahid qısaltması → rəqəm + tam söz («13 cm» → «13 santimetr», «-5°C» → «-5 dərəcə», «%20» → «20 faiz»).
    Sürət («90 km/s», «15 m/s») hazirla-ya qalır: orada «saatda … kilometr», «saniyədə … metr» olur."""
    t = str(heard)
    reqem = r"(\d+(?:[.,]\d+)?)"
    t = re.sub(r"%\s?" + reqem, r"\1 faiz", t)
    for q, ad in ESIDILEN_VAHID:
        son = "" if not q[-1].isalpha() else rf"(?![{UP}{LO}\d/])"
        t = re.sub(reqem + r"\s?" + re.escape(q) + son + rf"(?:-([{LO}]+))?" + (r"(?!\s?/)" if q in ("km", "m") else ""),
                   lambda m, ad=ad: f"{m.group(1)} {_vahid(ad, m.group(2))}", t, flags=re.IGNORECASE)
    return t


def esidilen_sozler(heard):
    """Eşidilən mətnin müqayisə sözləri: kiçik hərf, vahid qısaltması açılmış (esidilen_vahid), sonra sozler."""
    return sozler(esidilen_vahid(az_text.lower_az(heard)))


_SADE = str.maketrans({"ə": "e", "ı": "i", "ö": "o", "ü": "u", "ş": "s", "ç": "c", "ğ": "g", "q": "g", "k": "g", "x": "h", "y": "i"})


def sade(w):
    """Whisper-in Azərbaycan yazısındakı xırda fərqlərini udan forma: ə/e, ı/i, q/k/g, x/h, qoşa hərf."""
    return re.sub(r"(.)\1+", r"\1", w.translate(_SADE))


def muqayise(gozlenen, esidilen):
    """Gözlənən və eşidilən sözlər hərf axını kimi tutuşdurulur (söz sərhədi fərqi — «bir neçə» / «birneçə» — səhv sayılmasın).
    Qaytarır: {"soz": say, "iten": [{"soz", "pay", "esidilen"}], "oxsarliq": 0..1}. «İtən» — hərflərinin ITEN_PAY-dan azı tapılan,
    ITEN_MIN_HERF-dən qısa olmayan söz."""
    ref = [sade(w) for w in gozlenen]
    a = "".join(ref)
    hyp = [sade(w) for w in esidilen]
    b = "".join(hyp)
    sahib, hsahib = [], []
    for i, w in enumerate(ref):
        sahib += [i] * len(w)
    for i, w in enumerate(hyp):
        hsahib += [i] * len(w)
    tapilan, qarsi = [0] * len(ref), [set() for _ in ref]
    sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
    blocks = sm.get_matching_blocks()
    for blk in blocks:
        for k in range(blk.size):
            tapilan[sahib[blk.a + k]] += 1
    # itən sözün yerində eşidilən: iki uyğun blokun arasındakı eşidilən hissə
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag in ("replace", "delete"):
            for k in range(i1, i2):
                for j in range(j1, j2):
                    qarsi[sahib[k]].add(hsahib[j])
    iten = []
    for i, w in enumerate(ref):
        if len(w) < ITEN_MIN_HERF:
            continue
        pay = tapilan[i] / len(w)
        if pay < ITEN_PAY:
            iten.append({"soz": gozlenen[i], "pay": round(pay, 2), "esidilen": " ".join(esidilen[j] for j in sorted(qarsi[i])[:3]), "i": i})
    # Vahid ziddiyyəti: hərf axını «kilometr»i «santimetr»ə yaxın sayır (yarıdan çox hərf eynidir). Gözlənən vahid eşidilməyib, yerinə
    # gözlənməyən başqa vahid eşidilibsə söz itəndir (iş 47856997466: «13 cm» keçir, «13 km» keçmir).
    rv, hv = [_vahid_adi(w) for w in ref], [_vahid_adi(w) for w in hyp]
    yad = [esidilen[j] for j, v in enumerate(hv) if v and v not in rv]
    if yad:
        qalan = [v for v in hv if v]
        for i, v in enumerate(rv):
            if not v:
                continue
            if v in qalan:
                qalan.remove(v)
            elif all(x["i"] != i for x in iten):
                iten.append({"soz": gozlenen[i], "pay": 0.0, "esidilen": " ".join(yad[:3]), "i": i})
        iten.sort(key=lambda x: x["i"])
    return {"soz": len(ref), "iten": iten, "oxsarliq": round(sm.ratio(), 3) if a or b else 1.0}


VAHIDLER = tuple(sorted((sade(v) for v in ("santimetr", "millimetr", "kilometr", "kiloqram", "metr", "dərəcə", "faiz")), key=len, reverse=True))


def _vahid_adi(w):
    """Sade sözün ölçü vahidi (şəkilçi ilə: «santimetrə», «faizlə») və ya None. «metro», «metropoliten» vahid deyil."""
    for v in VAHIDLER:
        if w.startswith(v) and len(w) - len(v) <= 5 and not w[len(v):].startswith("o"):
            return v
    return None


# Whisper hər çağırışda 30 saniyəlik pəncərəni emal edir: cümlələri ayrı-ayrı dinləmək hər cümləyə bir pəncərə deməkdir. Ardıcıl
# cümlələr (aralarındakı fasilə ilə) PAKET_S-dən uzun olmayan paketlərə yığılır — 40 saniyəlik video 7 çağırış yox, 2 çağırışdır.
PAKET_S = 28.0


def paketle(cumleler, sr, paket_s=PAKET_S):
    """cumleler: [(mətn, başlanğıc, son)] (nümunə ilə) → [[indeks, …], …]: hər paket ≤ paket_s; tək uzun cümlə öz paketidir."""
    out, cur = [], []
    for i, (_, a, b) in enumerate(cumleler):
        if cur and (b - cumleler[cur[0]][1]) / sr > paket_s:
            out.append(cur)
            cur = []
        cur.append(i)
    if cur:
        out.append(cur)
    return out


def paket_yoxla(d, pcm, sr, cumleler, paket_s=PAKET_S):
    """Paketlərlə dinləmə: hər cümlə üçün {"metn", "esidilen" (paketin), "soz", "iten"}. İtən söz öz cümləsinə yazılır."""
    out = [None] * len(cumleler)
    for idx in paketle(cumleler, sr, paket_s):
        a, b = cumleler[idx[0]][1], cumleler[idx[-1]][2]
        heard = d.esit(pcm[2 * a:2 * b], sr)
        soz = [sozler(cumleler[i][0]) for i in idx]
        m = muqayise([w for x in soz for w in x], esidilen_sozler(heard))
        sinir, n = [], 0
        for x in soz:
            n += len(x)
            sinir.append(n)
        for k, i in enumerate(idx):
            lo = sinir[k - 1] if k else 0
            out[i] = {"metn": cumleler[i][0], "esidilen": heard, "soz": len(soz[k]),
                      "iten": [x for x in m["iten"] if lo <= x["i"] < sinir[k]], "oxsarliq": m["oxsarliq"]}
    return out


class Dinleyici:
    """Whisper (faster-whisper, CPU). esit(PCM 16 bit, sr) → eşidilən mətn. Model yüklənməsə __init__ xəta atır."""

    def __init__(self, model=None):
        from faster_whisper import WhisperModel

        self.ad = model or os.environ.get("VIDEO_DINLE_MODEL") or DINLE_MODEL
        ad, _, sua = self.ad.partition("@")          # «large-v3-turbo@1» — şüa (beam) ölçüsü 1
        self.sua = int(sua or os.environ.get("VIDEO_DINLE_SUA") or DINLE_SUA)
        t0 = time.time()
        # Model VIDEO_DINLE_QOVLUQ-a yüklənir (iş axını bu qovluğu keşləyir); boşdursa Hugging Face-in öz keşi.
        self.asr = WhisperModel(ad, device="cpu", compute_type="int8", cpu_threads=os.cpu_count() or 2,
                                download_root=os.environ.get("VIDEO_DINLE_QOVLUQ") or None)
        self.yukleme_s, self.dinleme_s, self.ses_s = round(time.time() - t0, 1), 0.0, 0.0

    def esit(self, pcm, sr):
        import numpy as np

        a = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768.0
        if sr != 16000:
            a = np.interp(np.arange(0, len(a), sr / 16000), np.arange(len(a)), a).astype(np.float32)
        t0 = time.time()
        segs, _ = self.asr.transcribe(a, language="az", beam_size=self.sua, temperature=0.0, condition_on_previous_text=False,
                                      vad_filter=False, without_timestamps=True)
        heard = " ".join(s.text.strip() for s in segs).strip()
        self.dinleme_s += time.time() - t0
        self.ses_s += len(a) / 16000
        return heard

    def yoxla(self, pcm, sr, text):
        """Bir cümlənin səsi → {"metn", "esidilen", "iten": […], "oxsarliq"}."""
        heard = self.esit(pcm, sr)
        r = muqayise(sozler(text), esidilen_sozler(heard))
        return {"metn": text, "esidilen": heard, **r}


class GeminiDinleyici:
    """Gemini-nin səsdən mətnə yolu — yalnız ölçü üçün (olc): Whisper ilə müqayisə. İstehsalda işlədilmir: hər cümlə bir sorğudur,
    pulsuz gündəlik limit isə ssenari və kadr yoxlamasına lazımdır; model eşitdiyini «düzəldə» də bilər."""

    def __init__(self, model=None):
        self.key = os.environ.get("GEMINI_API_KEY") or ""
        if not self.key:
            raise RuntimeError("GEMINI_API_KEY yoxdur")
        self.ad = model or os.environ.get("GEMINI_DINLE_MODEL") or "gemini-flash-lite-latest"
        self.yukleme_s, self.dinleme_s, self.ses_s = 0.0, 0.0, 0.0

    def esit(self, pcm, sr):
        import base64
        import io
        import urllib.request
        import wave

        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(sr)
            w.writeframes(pcm)
        body = json.dumps({"contents": [{"role": "user", "parts": [
            {"text": "Bu səs yazısında Azərbaycan dilində deyilənləri eşitdiyin kimi, hərfi-hərfinə yaz. Düzəltmə, izah yazma, yalnız mətn."},
            {"inline_data": {"mime_type": "audio/wav", "data": base64.b64encode(buf.getvalue()).decode()}}]}],
            "generationConfig": {"temperature": 0, "maxOutputTokens": 1000}}).encode()
        t0 = time.time()
        heard = ""
        for attempt in range(4):
            req = urllib.request.Request(f"https://generativelanguage.googleapis.com/v1beta/models/{self.ad}:generateContent", data=body,
                                         headers={"x-goog-api-key": self.key, "content-type": "application/json"})
            try:
                with urllib.request.urlopen(req, timeout=60) as r:
                    j = json.load(r)
                heard = "".join(p.get("text", "") for p in (j.get("candidates") or [{}])[0].get("content", {}).get("parts", []) if not p.get("thought"))
                break
            except Exception as e:  # noqa: BLE001 — 429/5xx: gözlə, təkrar
                if attempt == 3:
                    raise RuntimeError(f"Gemini: {str(e)[:120]}") from e
                time.sleep(15 * (attempt + 1))
        self.dinleme_s += time.time() - t0
        self.ses_s += len(pcm) / 2 / sr
        time.sleep(float(os.environ.get("GEMINI_DINLE_ARA_S") or 4.5))   # pulsuz səviyyənin dəqiqəlik həddi
        return heard.strip()

    yoxla = Dinleyici.yoxla


# --- Arxa planda dinləmə ------------------------------------------------------------------------------------------------------
# Sürət (sahib: «gözqırpımı», «ən tez»): dinləmə montajı gözlətmir. video_ses.py səsi yazan kimi bu faylı ayrıca proses kimi
# başladır (baslat), montaj (ffmpeg) davam edir; hesabatı iş axınının son qapısı gözləyir (yoxla --gozle).
def baslat(pcm, sr, cumleler, hesabat, motor=""):
    """cumleler: [(mətn, başlanğıc nümunə, son nümunə)]. Səs və tapşırıq hesabatın yanına yazılır, dinləyən proses ayrılır.
    Qaytarır: tapşırığın nömrəsi (hesabat yalnız sonuncu tapşırığınkıdırsa yazılır — səs iki dəfə hazırlansa köhnəsi üstələməsin)."""
    import subprocess
    import wave

    d = os.path.dirname(os.path.abspath(hesabat))
    os.makedirs(d, exist_ok=True)
    no = f"{int(time.time() * 1000)}-{os.getpid()}"
    wav, isf = os.path.join(d, "dinleme-ses.wav"), os.path.join(d, "dinleme-is.json")
    with wave.open(wav, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm)
    with open(isf, "w", encoding="utf-8") as f:
        json.dump({"no": no, "sr": sr, "motor": motor, "cumleler": [[t, int(a), int(b)] for t, a, b in cumleler]}, f, ensure_ascii=False)
    if os.path.exists(hesabat):
        os.remove(hesabat)
    log = open(os.path.join(d, "dinleme.log"), "ab")
    subprocess.Popen([sys.executable, os.path.abspath(__file__), "dinle", isf, wav, hesabat], stdout=log, stderr=log,
                     stdin=subprocess.DEVNULL, start_new_session=True, close_fds=True)
    return no


def dinle(is_path, wav_path, hesabat):
    """Arxa plan prosesi: hər cümlənin səsi dinlənir, hesabat yazılır. Xəta olsa hesabatda «xeta» (qapı onu görür)."""
    import wave

    with open(is_path, encoding="utf-8") as f:
        job = json.load(f)
    out = {"no": job["no"], "motor": job.get("motor") or "", "cumleler": [], "soz": 0, "tekrar": 0}
    t0 = time.time()
    try:
        with wave.open(wav_path, "rb") as w:
            sr, pcm = w.getframerate(), w.readframes(w.getnframes())
        d = Dinleyici()
        out.update(model=d.ad, yukleme_s=d.yukleme_s)
        if os.environ.get("VIDEO_DINLE_PAKET") == "0":
            netice = [d.yoxla(pcm[2 * a:2 * b], sr, metn) for metn, a, b in job["cumleler"]]
        else:
            netice = paket_yoxla(d, pcm, sr, [tuple(x) for x in job["cumleler"]])
        for r in netice:
            out["cumleler"].append(r)
            out["soz"] += r["soz"]
        out.update(dinleme_s=round(d.dinleme_s, 1), ses_s=round(d.ses_s, 1))
    except Exception as e:  # noqa: BLE001 — model yüklənmədi, kitabxana yoxdur: qapı «dinlənmədi» kimi görür
        out["xeta"] = f"{type(e).__name__}: {str(e)[:200]}"
    out["cemi_s"] = round(time.time() - t0, 1)
    try:   # yalnız sonuncu tapşırığın hesabatı yazılır
        with open(is_path, encoding="utf-8") as f:
            if json.load(f).get("no") != job["no"]:
                return
    except (OSError, ValueError):
        return
    tmp = hesabat + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    os.replace(tmp, hesabat)


def gozle(hesabat, saniye):
    """Hesabat yazılana qədər gözləyir (ən çox «saniye»). Tapşırıq başlamayıbsa (dinleme-is.json yoxdur) gözləmir."""
    isf = os.path.join(os.path.dirname(os.path.abspath(hesabat)), "dinleme-is.json")
    t0 = time.time()
    while not os.path.exists(hesabat) and os.path.exists(isf) and time.time() - t0 < saniye:
        time.sleep(1)
    return round(time.time() - t0, 1)


# --- Son qapı -----------------------------------------------------------------------------------------------------------------
ALET = "alət: "   # səbəbin bu cür başlaması: yoxlama aləti işləmədi (məzmun səhvi deyil) — namizəd ötürülənlərə yazılmır


def yoxla(meta_path, dinleme_path=None):
    """Video getməzdən əvvəl: oxunmayan qalıq və dinləmə hesabatı. Qaytarır: (səbəblər, qeydlər).
    Oxunuşun olub-olmaması montajın faktiki nəticəsindən götürülür: video.json «voice» (video-xeber.cjs, video-hava.cjs yazır).
      - diktorsuz video (orijinal səs, yalnız yazı; səs qrupu 1, sınağın «orijinal»/«altyazı» qolu, qısa klip): qapı tətbiq olunmur;
      - oxunuşlu video: oxunmayan işarə qalmamalıdır və dinləmə hesabatı olmalıdır. Hesabat yoxdursa və ya alət işləməyibsə
        video getmir (bağlı qapı) — «alət: …» səbəbi; yalnız VIDEO_DINLE_SERT=0 bunu açır. VIDEO_DINLE=0 — dinləmə söndürülüb."""
    with open(meta_path, encoding="utf-8") as f:
        meta = json.load(f)
    sebeb, qeyd = [], []
    if str(meta.get("lang") or "az") != "az":
        return sebeb, ["tətbiq olunmur — qapı yalnız azərbaycancadır"]
    if not meta.get("voice"):
        return sebeb, ["tətbiq olunmur — oxunuş yoxdur (diktorsuz video)"]
    for part in meta.get("oxunan") or []:
        q = oxunmayan(part)
        if q:
            sebeb.append(f"oxunmayan işarə {' '.join(q)} — «{str(part)[:80]}»")
    if os.environ.get("VIDEO_DINLE") == "0":
        qeyd.append("geri dinləmə söndürülüb (VIDEO_DINLE=0)")
        return sebeb, qeyd
    yumsaq = os.environ.get("VIDEO_DINLE_SERT") == "0"

    def alet(metn):
        if yumsaq:
            qeyd.append(f"{metn} — VIDEO_DINLE_SERT=0: video gedir")
        else:
            sebeb.append(ALET + metn)

    if not dinleme_path or not os.path.exists(dinleme_path):
        alet("oxunuş var, dinləmə hesabatı yoxdur (səs dinlənməyib)")
        return sebeb, qeyd
    try:
        with open(dinleme_path, encoding="utf-8") as f:
            d = json.load(f)
    except (OSError, ValueError) as e:
        alet(f"dinləmə hesabatı oxunmadı ({type(e).__name__})")
        return sebeb, qeyd
    if d.get("xeta"):
        alet(f"səs dinlənmədi: {d['xeta']}")
        return sebeb, qeyd
    iten = [(c, x) for c in d.get("cumleler") or [] for x in c.get("iten") or []]
    qeyd.append(f"dinləmə: {d.get('model')}, {len(d.get('cumleler') or [])} cümlə, {d.get('soz', 0)} söz, itən {len(iten)}; "
                f"model {d.get('yukleme_s', 0)} s, dinləmə {d.get('dinleme_s', 0)} s ({d.get('ses_s', 0)} s səs)")
    for c, x in iten:
        sebeb.append(f"səsdə «{x['soz']}» eşidilmir (eşidilən: «{x.get('esidilen') or '—'}») — «{str(c.get('metn'))[:80]}»")
    return sebeb, qeyd


# --- Ölçü (CI) ----------------------------------------------------------------------------------------------------------------
def _babek(text, sr=16000, tries=3):
    import asyncio
    import subprocess
    import tempfile

    import edge_tts
    with tempfile.TemporaryDirectory() as d:
        mp3 = os.path.join(d, "s.mp3")
        for attempt in range(tries):
            try:
                asyncio.run(edge_tts.Communicate(text, "az-AZ-BabekNeural", rate=BABEK_RATE).save(mp3))
                break
            except Exception:  # noqa: BLE001
                if attempt == tries - 1:
                    raise
                time.sleep(5 * (attempt + 1))
        return subprocess.run(["ffmpeg", "-loglevel", "error", "-i", mp3, "-f", "s16le", "-ac", "1", "-ar", str(sr), "pipe:1"],
                              capture_output=True, check=True).stdout


def olc(korpus_path, out):
    """Korpus: {"duz": [mətn …], "sehv": [{"metn": düzgün mətn, "ses": səhv oxunan mətn, "soz": [tutulmalı sözlər]} …]}.
    Hər model üçün: düzgün cümlələrdə yalan həyəcan (cümlə və söz payı), səhv cümlələrdə tutma, vaxt."""
    with open(korpus_path, encoding="utf-8") as f:
        korpus = json.load(f)
    os.makedirs(out, exist_ok=True)
    sr = 16000
    sesler = [("duz", m, _babek(seslendir(m), sr)) for m in korpus["duz"]]
    sesler += [("sehv", x, _babek(x["ses"], sr)) for x in korpus["sehv"]]
    cemi_s = sum(len(p) for _, _, p in sesler) / 2 / sr
    netice = []
    for ad in [m.strip() for m in (os.environ.get("DINLE_MODELLER") or DINLE_MODEL).split(",") if m.strip()]:
        t0 = time.time()
        gemini = ad.startswith("gemini")
        paket = ad.endswith("+paket")
        try:
            d = GeminiDinleyici(ad) if gemini else Dinleyici(ad[:-6] if paket else ad)
        except Exception as e:  # noqa: BLE001
            netice.append({"model": ad, "xeta": str(e)[:200]})
            continue
        setirler, yalan_c, yalan_s, soz, tutulan = [], 0, 0, 0, 0
        # Gemini: limitə görə hər növdən yalnız ilk DINLE_GEMINI_SAY cümlə
        n_gem = int(os.environ.get("DINLE_GEMINI_SAY") or 15)
        secim = [s for nov in ("duz", "sehv") for s in [x for x in sesler if x[0] == nov][:n_gem]] if gemini else sesler
        if paket:
            # Videodakı kimi: cümlələr 0,65 s fasilə ilə dalbadal, ≤ PAKET_S paketlərlə. Səhv cümlə iki düzgün cümlənin arasında dinlənir.
            ara = b"\x00\x00" * int(sr * 0.65)
            duzler = [(x, p) for nov, x, p in sesler if nov == "duz"]

            def yig(parcalar):
                buf, cum, pos = b"", [], 0
                for metn, p in parcalar:
                    cum.append((metn, pos, pos + len(p) // 2))
                    buf += p + ara
                    pos += (len(p) + len(ara)) // 2
                return buf, cum

            buf, cum = yig(duzler)
            for r in paket_yoxla(d, buf, sr, cum):
                soz += r["soz"]
                yalan_s += len(r["iten"])
                yalan_c += bool(r["iten"])
                setirler.append({"nov": "duz", **r})
            for k, (nov, x, p) in enumerate([q for q in sesler if q[0] == "sehv"]):
                qonsu = [duzler[(2 * k) % len(duzler)], (x["metn"], p), duzler[(2 * k + 1) % len(duzler)]]
                buf, cum = yig(qonsu)
                r = paket_yoxla(d, buf, sr, cum, paket_s=1e9)
                tutulan += bool(r[1]["iten"])
                yalan_qonsu = sum(bool(r[j]["iten"]) for j in (0, 2))
                setirler.append({"nov": "sehv", **r[1], "qonsuda_yalan": yalan_qonsu})
            secim = []
        for nov, x, pcm in secim:
            metn = x if nov == "duz" else x["metn"]
            try:
                r = d.yoxla(pcm, sr, metn)
            except Exception as e:  # noqa: BLE001
                netice.append({"model": ad, "xeta": str(e)[:200]})
                break
            if nov == "duz":
                soz += r["soz"]
                yalan_s += len(r["iten"])
                yalan_c += bool(r["iten"])
            else:
                tutulan += bool(r["iten"])
            setirler.append({"nov": nov, **r})
        if netice and netice[-1].get("model") == ad:
            continue
        nd, ns = sum(1 for s in setirler if s["nov"] == "duz"), sum(1 for s in setirler if s["nov"] == "sehv")
        netice.append({"model": ad, "yukleme_s": d.yukleme_s, "dinleme_s": round(d.dinleme_s, 1), "ses_s": round(cemi_s, 1),
                       "cemi_s": round(time.time() - t0, 1), "duz": nd, "yalan_cumle": yalan_c, "yalan_soz": yalan_s, "soz": soz,
                       "sehv": ns, "tutulan": tutulan, "setirler": setirler})
        with open(os.path.join(out, f"dinle-{ad.replace('/', '_')}.json"), "w", encoding="utf-8") as f:
            json.dump(netice[-1], f, ensure_ascii=False, indent=1)
    lines = ["### Geri dinləmə ölçüsü (Babək → Whisper)", "",
             "| Model | Yüklənmə, s | Dinləmə, s (səs, s) | Yalan həyəcan: cümlə | Yalan həyəcan: söz | Səhv oxunuşun tutulması |", "|---|---|---|---|---|---|"]
    for r in netice:
        if r.get("xeta"):
            lines.append(f"| {r['model']} | — | — | xəta: {r['xeta']} | | |")
            continue
        lines.append(f"| {r['model']} | {r['yukleme_s']} | {r['dinleme_s']} ({r['ses_s']}) | {r['yalan_cumle']}/{r['duz']} "
                     f"({100 * r['yalan_cumle'] / max(1, r['duz']):.1f}%) | {r['yalan_soz']}/{r['soz']} ({100 * r['yalan_soz'] / max(1, r['soz']):.2f}%) | "
                     f"{r['tutulan']}/{r['sehv']} ({100 * r['tutulan'] / max(1, r['sehv']):.0f}%) |")
    for r in netice:
        if r.get("xeta"):
            continue
        lines += ["", f"#### {r['model']}: yalan həyəcanlar və tutulmayan səhvlər", ""]
        for s in r["setirler"]:
            if s["nov"] == "duz" and s["iten"]:
                lines.append(f"- yalan həyəcan: {', '.join(x['soz'] + ' → ' + (x['esidilen'] or '∅') for x in s['iten'])} — «{s['metn']}» / eşidilən: «{s['esidilen']}»")
            if s["nov"] == "sehv" and not s["iten"]:
                lines.append(f"- tutulmadı: «{s['metn']}» / eşidilən: «{s['esidilen']}»")
    md = "\n".join(lines) + "\n"
    with open(os.path.join(out, "dinle-olcu.md"), "w", encoding="utf-8") as f:
        f.write(md)
    print(md)


def main(argv):
    if len(argv) >= 2 and argv[0] == "yoxla":
        # yoxla <video.json> [dinleme.json] [gözləmə, s] [son] — «son» verilməyibsə itən söz xəbərdarlıqdır (kod 4: iş axını səsi başqa
        # yazılışla bir dəfə də hazırlayır), verilibsə xətadır. Kod 1: oxunmayan işarə — yenidən səsləndirmə kömək etmir.
        # Kod 5: yalnız alət işləməyib (hesabat yoxdur, model yüklənmədi) — video getmir, amma namizədin günahı yoxdur:
        # «son» rejimində video.json-un yanına «dinleme-alet-xetasi» nişanı yazılır, «Saxlanan namizəd» addımı onu ötürülənlərə yazmır.
        meta, hesabat = argv[1], argv[2] if len(argv) > 2 else None
        # Hesabat yalnız oxunuşlu videoda gözlənilir: diktorsuz videoda (səs hazırlanıb, sonra atılıb — qısa klip) gözləmək vaxt itkisidir.
        try:
            with open(meta, encoding="utf-8") as fm:
                oxunuslu = bool(json.load(fm).get("voice")) and os.environ.get("VIDEO_DINLE") != "0"
        except (OSError, ValueError):
            oxunuslu = True
        gozledi = gozle(hesabat, float(argv[3])) if hesabat and len(argv) > 3 and oxunuslu else 0
        son = len(argv) > 4 and argv[4] == "son"
        sebeb, qeyd = yoxla(meta, hesabat)
        if gozledi:
            qeyd.append(f"dinləmə hesabatı {gozledi} s gözlənildi")
        for q in qeyd:
            print(f"oxunuş qapısı: {q}")
        sesde = [x for x in sebeb if x.startswith("səsdə ")]
        aletler = [x for x in sebeb if x.startswith(ALET)]
        for x in sebeb:
            print(f"{'::warning::' if (x in sesde or x in aletler) and not son else '::error::'}Oxunuş qapısı: {x}")
        if not sebeb:
            print("oxunuş qapısı: keçdi" if not any(q.startswith("tətbiq olunmur") for q in qeyd) else "oxunuş qapısı: keçdi (tətbiq olunmur)")
            return 0
        if len(aletler) == len(sebeb):
            if son:
                with open(os.path.join(os.path.dirname(os.path.abspath(meta)), "dinleme-alet-xetasi"), "w", encoding="utf-8") as f:
                    f.write("; ".join(aletler) + "\n")
            return 5
        return 4 if len(sesde) == len(sebeb) else 1
    if len(argv) == 4 and argv[0] == "dinle":
        dinle(*argv[1:])
        return 0
    if len(argv) == 3 and argv[0] == "olc":
        olc(argv[1], argv[2])
        return 0
    print("İşlədilmə: dil_oxu.py yoxla <video.json> [dinleme.json] [gözləmə s] [son] | olc <korpus.json> <çıxış>", file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
