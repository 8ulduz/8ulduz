"""X xəbərlərinin yazıcısı, GitHub Actions-da (sahib, 2026-11-18: «bunu avtomatlaşdır. claude nin açıq bağlı olmasına
bağlama»). İş axını: .github/workflows/x-yazici.yml. Təlimat və qaydalar: docs/x-yazici.md.

1. oz_x.HESABLAR-ın hər hesabının son paylaşımları: api.fxtwitter.com (açarsız, API-siz).
2. Namizəd: son 6 saat, videolu, repost və cavab deyil, növbədə yoxdur, mətnində Azərbaycan mövzusu yoxdur
   (oz_x.about_azerbaijan: qırmızı xətt 2), bitrate-i ≤ 1 Mbit/s olan mp4 variantı var.
3. Gemini (GEMINI_API_KEY, pulsuz səviyyə; Claude açarı varsa və Gemini-ninki yoxdursa Claude) namizədlərdən ən çoxu PER_RUN xəbər seçib Azərbaycan dilində yazır: yalnız id, kind, title, lead,
   body. Ünvanlar, ölçü, tarix, slot və mənbə mətni (src) modeldən yox, X-in cavabından götürülür.
4. Hər sətir oz_x.check-dən keçir; keçməyən yazılmır. MAX_AGE_DAYS gündən köhnə sətirlər silinir.
5. Yalnız oz_x.json dəyişir; commit və push iş axınındadır: yalnız bu fayl, yalnız x-novbe budağına, main-ə heç nə (sahib,
   2026-11-27; əvvəl 2026-11-18-in icazəsi ilə birbaşa main-ə gedirdi). İş axını budağın nüsxəsini ROOT/oz_x.json-a qoyur.

Açar yoxdursa: X-dən oxuyur, namizədləri sayır, heç nə yazmır (FxTwitter-in GitHub-dan işlədiyinin yoxlaması).
"""
import base64
import concurrent.futures
import datetime
import json
import math
import os
import pathlib
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

import oz_x as xm  # noqa: E402
import oz_xeber as ox  # noqa: E402

BAKU = ox.BAKU
FX = "https://api.fxtwitter.com/2/profile/{}/statuses"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"
WINDOW = datetime.timedelta(hours=6)
MAX_BITRATE = 1_000_000
MAX_CANDIDATES = 25
PER_RUN = 3
REELS_PER_RUN = 12  # qısa videolar gecə-gündüz 20 dəqiqədən bir (iş xəbər axınından başladılır, pipeline.sh xyazici_loop): 72 iş × 12 ≈ gündə 300–800 (sahib, 2026-11-20: «ən önəmli olan videoların daima yenilənməsidir», «çox sayda olmasıdır»)
REELS_ASK = 110    # Gemini-yə seçim üçün göstərilən ən çox namizəd (9 mövzu; 2026-11-22: xəbər qrupu əlavə olundu)
# Qısa video seçimi Gemini-siz də tam işləyir (sahib 2026-11-23: «Geminidən başqa daha dayanıqlı bir yol tap pulsuz. … Alınmırsa izah
# lazım deyil. 20-80 yaş arası ən çox baxılan videolar olsun. boş boş videolardır indi əksəriyyəti»): ən çox baxılan (heat), X-in
# «possibly_sensitive» nişanı, icma qeydi və mətn süzgəci (candidate), REEL_MIN_VIEWS. Gemini işləyəndə izah və sinif əlavə edir.
# Əvvəlki ehtiyat yolu yalnız «təhlükəsiz» hesabları götürürdü — 2026-11-23 kvota bitəndə lent az baxılan idman
# videoları ilə doldu, xəbər və hadisə gəlmədi.
FX_STATUS = "https://api.fxtwitter.com/{}/status/{}"
REFRESH_PER_RUN = 30   # hər işdə bu qədər növbə sətrinin X sayı yenilənir (sayı olmayan, sonra ən köhnə sayılı): ~1 dəqiqə
MAX_AGE_DAYS = 4
LAST_SLOT = "22:00"   # daha gec yazılan xəbər gün bitənədək dərc olunmağa çatmır və «gecikdi» deyə düşür (2026-11-18 gecəsi 4 xəbər)
GEMINI = "https://generativelanguage.googleapis.com/v1beta/models"
GEMINI_MODEL = os.environ.get("GEMINI_MODEL") or ""   # boşdursa: açarın siyahısındakı ən yeni «flash» (2.5 artıq 404 verir)

# Saxta video (sahib 2026-11-24, X-in «Sizin üçün» lentindən 20 ekran şəkli: 7-si süni intellekt işi və ya doğrulanmamış iddia idi —
# Tramp ilə Putin üz yuyur, liderlər körpüdə, «Avstraliyada canavarlar», «Putinə sui-qəsd», «protez qollu mühafizəçi»). Seçim də,
# izah da bunu bilsin: belə video lentə düşməsin, xəbər kimi yazılmasın.
SAXTA = ("Süni intellektlə hazırlanmış və ya montajla saxtalaşdırılmış videoları SEÇMƏ: tanınmış adamların (liderlər, məşhurlar) real "
         "olmayan səhnələri, «AI», «yapay zeka», «Grok/Sora/Veo» nişanı və ya izahı olan, təbiətdə mümkün olmayan və ya yerə uyğun "
         "olmayan görüntü (məsələn Avstraliyada canavar). Doğrulanmamış sensasiya iddiası olan videoları da SEÇMƏ (sui-qəsd, gizli plan, "
         "«protez», «gizli silah», «məxfi görüntü» kimi; mətnində «@grok doğrula?» kimi şübhə olan paylaşım).")

PROMPT = """Sən 8ulduz.az xəbər saytının redaktorusan. Aşağıda türk və ingilis dilli X hesablarının videolu paylaşımları var.
Onlardan oxucunun ən çox izləmək istəyəcəyi ən çox {n} paylaşımı seç (idman, dünya, elm, maraqlı). Reklam, sponsor, bilet, mağaza,
mərc reklamı və qəza anı olanları SEÇMƏ. Müharibə xəbərlərinin videoları olar (Rusiya–Ukrayna və başqa münaqişələr: cəbhə, dron,
texnika, hava hücumundan müdafiə, dağıntı, təxliyə). Qan, meyit, yaralı, edam, işgəncə, əsir görüntüsü, insanın vurulduğu və ya
öldürüldüyü an olan videoları və terror təbliğatını SEÇMƏ. Şərh, söz atışması, təhqir və siyasi təbliğat olan paylaşımları SEÇMƏ.
{saxta}
Uyğun paylaşım yoxdursa boş siyahı qaytar.

Hər seçilən üçün Azərbaycan ədəbi dilində qısa xəbər yaz:
- Türkcə söz və şəkilçi işlətmə («yapıldı» yox, «edildi»; «maç» yox, «oyun»; «antrenman» yox, «məşq»).
- title: 25–110 hərf, sonunda nöqtə, sual, nida yoxdur.
- lead: 60–420 hərf. Mənbəni adı ilə de: məsələn «Qalatasaray klubunun paylaşdığı videoda…».
- body: 1–3 abzas, hər biri 40–800 hərf.
- Nida işarəsi, keçid, kiril hərfi YOXDUR. «bu gün», «dünən», «sabah», «bu axşam», «bu gecə» kimi sözlər YOXDUR.
- Mətndəki hər rəqəm paylaşımın mətnində olmalıdır. Paylaşımda olmayan fakt əlavə etmə, videonu təxmin edib təsvir etmə.
- Rəsmi qurum olmayan hesabın (Clash Report, Conflict, Pars Plus, Derin Kuvvetler, Voice of Levant, Gusholder Haber, GDH,
  Özet Geç, Avionot) xəbərini fakt kimi yox, onun məlumatı kimi yaz: «Clash Report-un yaydığı məlumata görə…», «…bildirilir».
  Tərəf tutma, qiymət vermə.
- Prezident və dövlət rəhbərlərinin adlarını yazma.
- kind: x-idman, x-dunya, x-elm və ya x-maraqli.

Yalnız JSON siyahısı qaytar, başqa heç nə:
[{{"id": "<paylaşımın id-si>", "kind": "...", "title": "...", "lead": "...", "body": ["..."]}}]

Paylaşımlar:
{items}""".replace("{saxta}", SAXTA)


def fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))


def best_mp4(video):
    """Bitrate-i MAX_BITRATE-dən çox olmayan ən yaxşı mp4 (telefonda tez açılsın)."""
    best = None
    for f in video.get("formats") or []:
        url, rate = str(f.get("url") or ""), f.get("bitrate")
        if f.get("container") == "mp4" and isinstance(rate, int) and 0 < rate <= MAX_BITRATE and url.startswith("https://video.twimg.com/"):
            if best is None or rate > best[0]:
                best = (rate, url)
    return best[1] if best else None


def candidate(handle, post, known, now, window=WINDOW):
    """X-in paylaşımından növbə sətrinin X hissəsi (mətnsiz) və ya None."""
    pid = str(post.get("id") or "")
    if not re.fullmatch(r"[1-9]\d{5,24}", pid) or pid in known or post.get("reposted_by") or post.get("replying_to"):
        return None
    ts = post.get("created_timestamp")
    if not isinstance(ts, (int, float)) or now - datetime.datetime.fromtimestamp(ts, datetime.timezone.utc) > window:
        return None
    author = str((post.get("author") or {}).get("screen_name") or "")
    if author.lower() != handle.lower():
        return None
    videos = ((post.get("media") or {}).get("videos")) or []
    if not videos:
        return None
    v = videos[0]
    url, poster = best_mp4(v), str(v.get("thumbnail_url") or "")
    w, h = v.get("width"), v.get("height")
    text = " ".join(str(post.get("text") or "").split())
    if not url or not poster.startswith("https://pbs.twimg.com/") or not isinstance(w, int) or not isinstance(h, int):
        return None
    if len(text) < xm.SRC_LEN[0] or xm.about_azerbaijan(text):
        return None
    # Gemini-siz süzgəc (sahib 2026-11-23): X-in özü ağır və ya açıq-saçıq kadrı «possibly_sensitive» ilə işarələyir; icma qeydi
    # (community note) yanlış məlumat deməkdir; mərc, qumar və ağır kadr xəbərdarlığı mətndən (oz_x.unsafe_text)
    if post.get("possibly_sensitive") or post.get("community_note") or xm.unsafe_text(text):
        return None
    views, likes, reposts = (int(post.get(k) or 0) for k in ("views", "likes", "reposts"))
    return {"id": pid, "handle": handle, "post": f"https://x.com/{handle}/status/{pid}", "video": url, "poster": poster,
            "w": w, "h": h, "src": [text[:xm.SRC_LEN[1]]], "at": datetime.datetime.fromtimestamp(ts, datetime.timezone.utc).isoformat(timespec="seconds"),
            "_views": views, "_likes": likes, "_reposts": reposts, "_score": likes + reposts * 3 + views // 100}


def counts(c, now):
    """Namizədin X sayları növbə sətri üçün: v (baxış), l (bəyənmə), rp (paylaşma), vt (sayların vaxtı)."""
    return {"v": c["_views"], "l": c["_likes"], "rp": c["_reposts"], "vt": now.isoformat(timespec="seconds")}


def heat(c, now):
    """Bu işdə ən çox baxılan: populyarlıq (oz_x.popularity) paylaşımın yaşına bölünür — 2 saatda 200 min baxış 20 saatda 300 mindən
    üstündür. Sahib 2026-11-23: «20-80 yaş arası ən çox baxılan videolar olsun»."""
    hours = max(0.0, (now - datetime.datetime.fromisoformat(c["at"])).total_seconds() / 3600)
    return xm.popularity({"v": c["_views"], "l": c["_likes"], "rp": c["_reposts"]}) / (hours + 2) ** 0.7


# Transfer xəbərləri (sahib 2026-11-19: «x da olan transfer xəbərləri fabrisio və matteo dan və digər x transfer xəbərləri bizim
# transfer xəbərlərinə düşsün»): oz_x.TRANSFER_HESABLAR-ın mətn/şəkil paylaşımları, video tələb olunmur. collect() onları TRANSFERS-ə yığır.
TRANSFER_RX = re.compile(r"here we go|transfer|agreement|\bdeal\b|medical|\bbid\b|\bloan\b|\bsign(?:s|ed|ing)?\b|contract|release clause|"
                         r"anlaşma|imza|teklif|kiral|bonservis|fichaje|acuerdo|cesi[oó]n|oferta", re.I)
TRANSFER_PER_RUN = 3
TRANSFERS = []


def transfer_candidate(handle, post, known, now):
    """Transfer hesabının paylaşımından namizəd (mətnsiz) və ya None. Şəkil varsa (pbs.twimg.com) poster olur."""
    if handle not in xm.TRANSFER_HESABLAR:
        return None
    pid = str(post.get("id") or "")
    if not re.fullmatch(r"[1-9]\d{5,24}", pid) or pid in known or post.get("reposted_by") or post.get("replying_to"):
        return None
    ts = post.get("created_timestamp")
    if not isinstance(ts, (int, float)) or now - datetime.datetime.fromtimestamp(ts, datetime.timezone.utc) > WINDOW:
        return None
    if str((post.get("author") or {}).get("screen_name") or "").lower() != handle.lower():
        return None
    text = " ".join(str(post.get("text") or "").split())
    if len(text) < xm.SRC_LEN[0] or not TRANSFER_RX.search(text) or xm.about_azerbaijan(text):
        return None
    photo = str((((post.get("media") or {}).get("photos") or [{}])[0] or {}).get("url") or "")
    out = {"id": pid, "handle": handle, "post": f"https://x.com/{handle}/status/{pid}", "src": [text[:xm.SRC_LEN[1]]],
           "_score": int(post.get("likes") or 0) + int(post.get("reposts") or 0) * 3}
    if photo.startswith("https://pbs.twimg.com/"):
        out["poster"] = photo
    return out


VL_PER_RUN = 70   # Videolent hesablarından hər işdə bu qədəri (hər mövzudan ~8, növbə ilə): kiçik mövzular ~4 saatda, idman ~12 saatda dövr edir; video 24 saatadək götürülür
REEL_WINDOW = datetime.timedelta(hours=24)   # Videolent hesabı bir neçə saatdan bir yoxlanır: videosu 24 saatadək götürülür


def videolent_slice(now):
    """Bu işdə yoxlanacaq Videolent hesabları: siyahı 20 dəqiqəlik növbələrlə dövr edir (hər hesab bir neçə saatdan bir)."""
    groups = [list(q) for q in xm.VIDEOLENT_QRUPLAR.values() if q]   # hər mövzunun öz növbəsi: hər iş bütün mövzulardan bərabər
    if not groups:
        return []
    # Birinci dərəcəli mənbələr (oz_x.VIDEOLENT_ONDE) və usta işi hesabları (oz_x.USTA_HESABLAR: lentin 40%-i, mənbəyi az) hər işdə;
    # xəbər hesabı olanlar onsuz da hər işdə yoxlanır
    out = list(dict.fromkeys(h for h in (*xm.VIDEOLENT_ONDE, *sorted(xm.USTA_HESABLAR)) if h in xm.VIDEOLENT_HESABLAR))
    per, run = max(1, (VL_PER_RUN - len(out)) // len(groups)), int(now.timestamp()) // 1200   # cəmi VL_PER_RUN-dan çox deyil
    for g in groups:
        g = [h for h in g if h not in out]
        start = (run * per) % len(g)
        out += (g + g)[start:start + min(per, len(g))] if g else []
    return out


RETRY_PAUSE = 45   # saniyə: keçidin sonunda sorğu həddi açılsın deyə gözləmə
RETRY_GAP = 5      # saniyə: təkrar keçiddə sorğular arası (ilk keçiddə 2)
RETRY_BUDGET = 9 * 60   # saniyə: təkrar keçid yalnız toplama bu vaxtdan az çəkibsə (iş 20 dəqiqəyə sığsın, Gemini-yə vaxt qalsın)


def collect(known, now):
    out, failed, later = [], [], []
    TRANSFERS.clear()
    began = time.monotonic()

    def take(handle, doc):
        reel_only = handle not in xm.HESABLAR   # yalnız Videolent: xəbər yazılmır
        for post in doc.get("results") or []:
            c = candidate(handle, post, known, now, REEL_WINDOW if reel_only else WINDOW)
            if c:
                c["reel_only"] = reel_only
                out.append(c)
            t = transfer_candidate(handle, post, known, now)
            if t:
                TRANSFERS.append(t)

    for handle in [*xm.HESABLAR, *videolent_slice(now)]:
        doc, err = None, ""
        for attempt in range(2 if handle in xm.HESABLAR else 1):   # FxTwitter ara-sıra 429/5xx verir: xəbər hesabında bir dəfə gözləyib təkrar
            try:
                doc = fetch_json(FX.format(handle))
                break
            except Exception as e:  # bir hesab düşsə digərləri işləyir
                err = f"{handle}: {getattr(e, 'code', '') or type(e).__name__}"
                time.sleep(4 + attempt * 6)
        time.sleep(2)   # tez-tez soruşanda FxTwitter 404 qaytarır
        if doc is None:
            (later if handle not in xm.HESABLAR else failed).append((handle, err))
            continue
        take(handle, doc)
    # Sahib 2026-11-20 («videolentin yenilənməsini elə et ki, tiktokdan geri qalmasın»): 03:57 işində 80 hesabdan 46-sı sorğu
    # həddinə düşdü. Həddə hörmət edərək: düşən Videolent hesabları fasilədən sonra, yavaş tempdə bir dəfə də soruşulur.
    if later and time.monotonic() - began < RETRY_BUDGET:
        time.sleep(RETRY_PAUSE)
        retry, later = later, []
        for handle, err in retry:
            if time.monotonic() - began >= RETRY_BUDGET:
                later.append((handle, err))
                continue
            try:
                take(handle, fetch_json(FX.format(handle)))
            except Exception as e:
                later.append((handle, f"{handle}: {getattr(e, 'code', '') or type(e).__name__}"))
            time.sleep(RETRY_GAP)
    failed = [e for _, e in failed + later]
    out.sort(key=lambda c: -c["_score"])
    TRANSFERS.sort(key=lambda c: -c["_score"])
    return out, failed   # hamısı: xəbərə ilk MAX_CANDIDATES, qısa videolara qalanı da


def _gemini_models(key, lite=False):
    """Açarın görə bildiyi, generateContent edən «flash» modelləri, ən yenisi birinci (ad dəyişəndə iş dayanmasın). lite: yalnız «flash-lite»."""
    req = urllib.request.Request(GEMINI + "?pageSize=200", headers={"x-goog-api-key": key})
    with urllib.request.urlopen(req, timeout=30) as r:
        models = json.loads(r.read().decode("utf-8")).get("models") or []
    names = [m["name"].split("/", 1)[-1] for m in models if "generateContent" in (m.get("supportedGenerationMethods") or [])
             and "flash" in m.get("name", "") and ("lite" in m.get("name", "")) == lite
             and not re.search(r"image|tts|audio|live|exp|preview|thinking", m.get("name", ""))]
    return sorted(names, key=lambda s: [int(x) if x.isdigit() else 0 for x in re.findall(r"\d+", s)], reverse=True)


def ask_gemini(prompt, key, max_tokens=4000, lite=False, images=None):
    """Gemini API (pulsuz səviyyə, açar başlıqda; ünvanda yox). Sıra (koordinator, 2026-12-03 — X_SIRA-ya bax): flash (GEMINI_MODEL, sonra
    siyahıdakı ən yeni flash-lar, iki açar) → Gemma (yalnız mətn sorğusu) → lite (yalnız lite=True, açar 1, X-in 20% payı ilə).
    lite: qısa videonun sinfi və izahı üçün (pick_reels); xəbər yazısı lite işlətmir (2026-11-23-dən — lite video xəttinindir).
    images: [(nişan, jpeg baytları)] — mətndən sonra eyni sorğuda «Şəkil <nişan>:» ilə (sekiller); sorğu sayı artmır. Şəkilli sorğu
    Gemma-ya getmir: flash → lite."""
    global SON_MODEL
    SON_MODEL = ""
    parts = [{"text": prompt}]
    for label, data in images or ():
        parts += [{"text": f"Şəkil {label}:"}, {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(data).decode("ascii")}}]
    t0 = time.monotonic()
    body = json.dumps({"contents": [{"role": "user", "parts": parts}],
                       "generationConfig": {"temperature": 0.4, "maxOutputTokens": max_tokens, "responseMimeType": "application/json"}}).encode("utf-8")
    body_gemma = json.dumps({"contents": [{"role": "user", "parts": parts}],   # Gemma JSON rejimini (responseMimeType) dəstəkləmir
                             "generationConfig": {"temperature": 0.4, "maxOutputTokens": max_tokens}}).encode("utf-8")
    tried, listed = [], _safe_models(key)
    # 2026-11-22: 04:25 UTC-dən model siyahısı HTTP xətası verirdi, siyahı boş qalırdı və Gemini heç çağırılmırdı (videolar izahsız,
    # sinifsiz, X xəbəri yazılmırdı). Siyahı alınmasa son işlək modellər birbaşa sınanır.
    order = list(dict.fromkeys(([GEMINI_MODEL] if GEMINI_MODEL else []) + (listed or list(FALLBACK_MODELS))))[:4]
    lite_list = []
    if lite:   # 2026-11-23: açarın flash kvotası günün ortasında bitdi (başqa işlər də eyni açarı işlədir), qısa videolar izahsız qaldı
        lite_hamisi = [m for m in (_safe_models(key, lite=True) or list(LITE_MODELS)) if m not in order][:2]
        yox = lite_pay(lite_hamisi)
        # X yalnız əsas lite modeli (sıranın birincisi) işlədir; ehtiyat lite (məs. 3.1-flash-lite) video xəttinindir (koordinator, 2026-12-03).
        lite_list = [] if yox else lite_hamisi[:1]
        if yox:
            print(f"Lite: pay qapısı bağlıdır — {yox}; X yazıçısı lite işlətmir (qalanı video xəttinindir)", flush=True)

    def sira():
        """Model və açar cütləri, sıra ilə. Gemma siyahısı yalnız flash-lar cavab verməyəndə soruşulur (əvvəl sorğu yoxdur)."""
        for m in order:
            yield m, False
        if X_GEMMA and not images:
            for m in [g for g in (_safe_gemma(key) or list(GEMMA_MODELS)) if g not in order][:2]:
                yield m, True
        for m in lite_list:
            yield m, False

    gemma_t0 = None
    for model, gemma, (akey, n_acar) in ((m, g, k) for m, g in sira() for k in acarlar(key)):
        ad = acar_adi(model, n_acar)
        if n_acar > 1 and "lite" in model:   # X yazıçısının açar 2-də (və 3-də) lite payı 0%-dir (koordinator, 2026-12-03)
            continue
        if n_acar > 1 and f"{n_acar - 1}:{model}" not in gunluk_bitdi and not (n_acar == 2 and model in gunluk_bitdi):   # ehtiyat açar yalnız əvvəlki açarın bu model üçün günlük limitindən sonra
            continue
        if gemma:   # Gemma yavaşdır (canlı sınaq: 28–74 s, yüklü olanda 503): bir sorğuya ən çox GEMMA_BUTCE_S saniyə
            if gemma_t0 is None:
                gemma_t0 = time.monotonic()
            if time.monotonic() - gemma_t0 > GEMMA_BUTCE_S:
                tried.append(f"{ad}: Gemma vaxt büdcəsi ({GEMMA_BUTCE_S} s) bitib")
                continue
        doc = None
        for attempt in range(2 if gemma else 3):   # 503 (yüklüdür) və 429 keçicidir: gözləyib təkrar; 404 (model yoxdur) — növbəti model
            req = urllib.request.Request(f"{GEMINI}/{model}:generateContent", data=body_gemma if gemma else body, method="POST",
                                         headers={"x-goog-api-key": akey, "Content-Type": "application/json"})
            try:
                with urllib.request.urlopen(req, timeout=120 if gemma else 150) as r:
                    doc = json.loads(r.read().decode("utf-8"))
                break
            except urllib.error.HTTPError as e:
                raw = _body(e)
                why = _why(e, raw)
                tried.append(f"{ad}: {e.code} {why}")
                if e.code == 429:
                    gunluk = _gunluk_limit(raw)
                    if gunluk is not None:
                        defter_qeyd(bitdi=ad, limit=gunluk)
                        gunluk_bitdi.add(f"{n_acar}:{model}")
                        if n_acar == 1:
                            gunluk_bitdi.add(model)
                # «exceeded your current quota»: gözləmək kömək etmir, növbəti model (əvvəl hər model 3 dəfə, 90 s gözlənilirdi —
                # 2026-11-23 işi 18 dəqiqəsini belə keçirdi, 30 dəqiqəlik həddə yaxın)
                if e.code not in (429, 500, 503) or e.code == 429 and "quota" in why.lower():
                    break
                time.sleep(15 * (attempt + 1))
            except (TimeoutError, OSError, ValueError) as e:   # cavab gecikdi, bağlantı qırıldı, JSON pozuq: növbəti model
                tried.append(f"{ad}: {type(e).__name__}")
                break
        if doc is None:
            continue
        cand = (doc.get("candidates") or [{}])[0]
        parts = (cand.get("content") or {}).get("parts") or []
        end = cand.get("finishReason") or ""   # MAX_TOKENS: cavab həddə dəyib kəsilib (düşünmə də həddən yeyir)
        defter_qeyd(model=ad, meqsed=LITE_MEQSED if "lite" in model else None)
        print(f"Model: {model}" + (" — GEMMA (flash cavab vermədi)" if gemma else "")
              + (" — AÇAR 2 (birinci açarın bu model üçün günlük limiti bitib)" if n_acar == 2 else "")
              + (f" (cavab sonu: {end})" if end not in ("", "STOP") else ""), flush=True)
        if images:   # koordinator, 2026-12-01: şəkillər sorğunu nə qədər böyüdür və gecikdirir
            print(f"Gemini sorğusu: {len(body) // 1024} KB, {len(images)} şəkil, {time.monotonic() - t0:.1f} s", flush=True)
        text = "".join(p.get("text", "") for p in parts if not p.get("thought"))
        SON_MODEL = model
        return re.sub(r"^\s*```(?:json)?\s*|\s*```\s*$", "", text) if gemma else text   # Gemma JSON-u ```json çərçivəsində verir
    print("Gemini cavab vermədi: " + ", ".join(tried), flush=True)
    return ""


FALLBACK_MODELS = ("gemini-3.6-flash", "gemini-3.5-flash", "gemini-flash-latest")   # 2026-11-21-də işləyən modellər
LITE_MODELS = ("gemini-flash-lite-latest",)   # siyahı alınmasa «lite» üçün

# X_SIRA — X yazıçısının model sırası (koordinator, 2026-12-03; #659-un «lite əvvəl» variantı rədd edildi: pay qapısı X-ə açar 1-in lite
# tutumunun 80%-ni verirdi, 02.12-də video məhz lite bitdiyi üçün dayanmışdı, sahibin birinci prioriteti Azərbaycan videosudur):
#   flash (hər modelin öz 20/gün payı, iki açar) → Gemma (gündə ~14 400, yalnız mətn sorğusu) → lite (yalnız qısa video seçimi, açar 1-in
#   lite tutumunun ən çox 20%-i; açar 2-də X üçün lite yoxdur). Şəkilli sorğu (X_SEKIL=1) Gemma-ya getmir: flash → lite (20%).
# Ölçü (02.12 09:43 – 03.12 09:21 UTC, 88 iş): uğurlu sorğu 64 — 57-si lite (qısa video seçimi; flash günün əvvəlində bitirdi), 7-si flash;
# şəkilli 0 (X_SEKIL=0); «Gemini cavab vermədi» 38 (xəbər yazısı: flash bitmişdi, lite-ı işlətmir); embedding 77 (ayrı model, ayrı kvota).
GEMMA_MODELS = ("gemma-4-31b-it", "gemma-4-26b-a4b-it")   # siyahı alınmasa (canlı siyahı, 2026-12-03, PR #658 sınağı)
X_GEMMA = os.environ.get("X_GEMMA", "1") != "0"
GEMMA_BUTCE_S = 240   # bir sorğuda Gemma-ya ən çox (iş 30 dəqiqədir, sorğular iki: xəbər və qısa video)
SON_MODEL = ""   # son cavabı verən model (ask_gemini yazır): dil_suzgec Gemma-nın mətnini tanıyır

# Dil süzgəci (koordinator, 2026-12-03, PR #659): Gemma-nın yazdığı mətn dil qapısından keçmədən sayta düşməməlidir. oz_x.turkce yalnız
# qısa videonun izahına (c) baxırdı, X xəbərinin title/lead/body sahələri heç bir dil yoxlamasından keçmirdi; Gemma-nın azərbaycancası
# flash-dan zəifdir, türk sözünün sızma riski artır. Hər sətir (xəbər + izah) .github/scripts/x-dil.cjs-dən keçir (dil-yoxla.cjs: türk
# sözü, sərt siniflər, feil təkrarı; video-ssenari.cjs kimi mənbəni köçürmə). Gemma-nın keçməyən sətri atılır və jurnala yazılır
# (xəbər — bütövlükdə, izah — video izahsız qalır); yoxlama işləməsə Gemma-nın sətirləri atılır. Flash/lite sətirləri X_DIL_FLASH ilə:
# «jurnal» (susmaya görə; 24 saat ölçü — koordinator rəqəmlə qərar verəcək) — yalnız «keçməzdi» yazılır; «sert» — Gemma kimi; «0» — yoxlanmır.
X_DIL_FLASH = os.environ.get("X_DIL_FLASH", "jurnal")


def dil_yoxla(setirler):
    """[{acar, metn, menbe}] → {acar: {kecir, sert, qeyd, kocurme}} və ya None (yoxlama alınmadı)."""
    if not setirler:
        return {}
    try:
        r = subprocess.run(["node", str(ROOT / ".github" / "scripts" / "x-dil.cjs")], input=json.dumps(setirler, ensure_ascii=False),
                           capture_output=True, text=True, encoding="utf-8", timeout=120)
        return json.loads(r.stdout) if r.returncode == 0 else None
    except (OSError, ValueError, subprocess.SubprocessError):
        return None


def dil_suzgec(setirler, model):
    """→ atılacaq açarlar. Gemma: keçməyən sətir atılır; flash/lite: X_DIL_FLASH=jurnal — yalnız jurnal (heç nə atılmır)."""
    gemma = str(model or "").startswith("gemma")
    rejim = "sert" if gemma else X_DIL_FLASH
    if rejim == "0" or not setirler:
        return set()
    ad = f"{model}, Gemma" if gemma else f"{model or 'model'}, {'yalnız jurnal' if rejim == 'jurnal' else 'sərt'}"
    r = dil_yoxla(setirler)
    if r is None:
        print(f"Dil qapısı ({ad}): yoxlama alınmadı — {'Gemma-nın sətirləri atılır' if rejim == 'sert' else 'heç nə atılmır'}", flush=True)
        return {s["acar"] for s in setirler} if rejim == "sert" else set()
    pis = set()
    for s in setirler:
        x = r.get(s["acar"]) or {}
        if x.get("kecir"):
            continue
        k = x.get("kocurme") or {}
        sebeb = "; ".join((x.get("sert") or []) + ([f"mənbəni köçürür ({k.get('say')}/{k.get('cemi')} cümlə)"] if k.get("cox") else [])) or "?"
        print(f"Dil qapısı ({ad}): {s['acar']} {'atıldı' if rejim == 'sert' else 'keçməzdi'} — {sebeb}: {str(s['metn'])[:120]}", flush=True)
        pis.add(s["acar"])
    print(f"Dil qapısı ({ad}): {len(setirler)} sətir, keçmədi {len(pis)}", flush=True)
    return pis if rejim == "sert" else set()

# Lite payı (lite_pay). İş axını canlı dəftəri (video keşindən, yalnız oxu) GEMINI_SAY_FAYL-a başlanğıc nüsxə kimi qoyur. Qayda
# gemini-say.cjs qeyriVacibAcar-ın açar 1 hökmü ilə eynidir (koordinator, 2026-12-03 — 2 dekabrın səhvi təkrarlanmasın: iki lite × 500
# cəmi 800-ə çatmamış əsas model 500-də bitmişdi, qapı açıq qalmışdı, canlı video 14:41 UTC-dən dayanmışdı):
#   - açar 1-in lite sərfi (hamısı) tutumun LITE_UMUMI-ni (80%) keçib;
#   - əsas lite model (sıranın birincisi) son BITIB_DEQ dəqiqədə günlük limitə düşüb (sonra Node kimi yenidən sınanır);
#   - əsas modelin sərfi öz limitinin LITE_UMUMI-nə çatıb;
# üstəlik X-in öz payı: X-in lite sərfi (dəftərdə ayrıca məqsəd «X yazıçısı (lite)») əsas modelin limitinin LITE_PAY-ı (500 → 100) —
# siyahının cəmindən yox: «gemini-flash-lite-latest» ləqəbi eyni kvotanı ikiqat saya bilər. Bunlardan biri varsa X lite işlətmir.
# Dəftər yoxdursa (yerli iş) və ya köhnə kvota günüdürsə qapı açıqdır. X_PAY=0 — söndür.
LITE_PAY, LITE_UMUMI, BITIB_DEQ = 0.2, 0.8, 60


def _limit(model):
    return 14400 if "gemma" in model else 500 if "lite" in model else 20


def lite_pay(lite, path=None, now=None):
    """lite: lite modellər, əsas birinci. → "" — X yazıçısı əsas lite-ı açar 1 ilə işlədə bilər; əks halda səbəb."""
    path = path or os.environ.get("GEMINI_SAY_FAYL")
    if not path or os.environ.get("X_PAY") == "0":
        return ""
    try:
        with open(path, encoding="utf-8") as fh:
            d = json.load(fh)
    except (OSError, ValueError):
        return ""
    if not isinstance(d, dict) or d.get("gun") != _kvota_gunu(now):
        return ""
    n, bitib, lim, m = d.get("n") or {}, d.get("bitib") or {}, d.get("limit") or {}, d.get("m") or {}
    lite = list(lite or ["gemini-flash-lite"])
    esas, umumi = lite[0], round(LITE_UMUMI * 100)
    L = int(lim.get(esas) or 0) or _limit(esas)
    oz = int(m.get(LITE_MEQSED) or 0)
    if oz >= L * LITE_PAY:
        return f"X yazıçısının bu gün {oz} lite sorğusu ({esas} limiti {L}, X üçün hədd {round(LITE_PAY * 100)}%)"
    tutum = sum(int(lim.get(x) or 0) or _limit(x) for x in lite)
    modeller = {x for x in list(n) + list(bitib) if "lite" in x and not x.endswith(ACAR2)}
    c = sum(max(int(n.get(x) or 0), (int(lim.get(x) or 0) or _limit(x)) if x in bitib else 0) for x in modeller)
    if c >= tutum * LITE_UMUMI:
        return f"açar 1-də kvota günündə {c} lite sorğusu (tutum ~{tutum}; {umumi}%-dən sonrası video xəttinindir)"
    t = int(bitib.get(esas) or 0)
    if t and (now or datetime.datetime.now(datetime.timezone.utc)).timestamp() - t < BITIB_DEQ * 60:
        return f"{esas}: günlük limit bitib — X ehtiyat lite modelini işlətmir (o, video xəttinindir)"
    n0 = int(n.get(esas) or 0)
    if n0 >= L * LITE_UMUMI:
        return f"{esas}: {n0} sorğu (limit {L}; {umumi}%-dən sonrası video xəttinindir)"
    return ""


def _gemma_models(key):
    """Açarın gördüyü generateContent edən Gemma modelləri, ən böyüyü birinci (video-ssenari.cjs modelSiyahisi ilə eyni seçim)."""
    req = urllib.request.Request(GEMINI + "?pageSize=200", headers={"x-goog-api-key": key})
    with urllib.request.urlopen(req, timeout=30) as r:
        models = json.loads(r.read().decode("utf-8")).get("models") or []
    names = [x["name"].split("/", 1)[-1] for x in models if "generateContent" in (x.get("supportedGenerationMethods") or [])
             and x.get("name", "").split("/")[-1].startswith("gemma-") and not re.search(r"embed|tts|audio|vision-only", x.get("name", ""))]
    return sorted(names, key=lambda s: [int(v) if v.isdigit() else 0 for v in re.findall(r"\d+", s)], reverse=True)[:2]


def _safe_gemma(key):
    try:
        return _gemma_models(key)
    except Exception:   # siyahı alınmasa bilinən adlar (GEMMA_MODELS)
        return []


def _body(e):
    """HTTP xətasının gövdəsi (bir dəfə oxunur)."""
    try:
        return e.read()
    except Exception:
        return b""


def _why(e, raw=None):
    """HTTP xətasının qısa səbəbi (Google-un «message» sahəsi; açar başlıqdadır, cavabda olmur)."""
    try:
        msg = json.loads((_body(e) if raw is None else raw).decode("utf-8", "replace")).get("error", {}).get("message", "")
    except Exception:
        msg = ""
    return " ".join(str(msg).split())[:160]


def _gunluk_limit(raw):
    """429-un səbəbi günlük limitdirsə (QuotaFailure, quotaId …PerDay…) limit (quotaValue, yoxdursa 0), deyilsə None.
    video-ssenari.cjs quota() ilə eyni qayda."""
    try:
        det = json.loads(raw.decode("utf-8", "replace")).get("error", {}).get("details") or []
    except Exception:
        return None
    v = [x for d in det if isinstance(d, dict) for x in (d.get("violations") or []) if isinstance(x, dict)]
    if not any(re.search(r"PerDay", str(x.get("quotaId") or ""), re.I) for x in v):
        return None
    for x in v:
        try:
            return int(x.get("quotaValue"))
        except (TypeError, ValueError):
            continue
    return 0


# Gemini kvota dəftəri (koordinator, 2026-12-03): X yazıçısının sorğuları video xəttinin dəftərinə (gemini-say.cjs) düşmürdü — dəftər
# real sərfdən az göstərirdi, Bakı səhərinin ehtiyatı (sosial-video.cjs kvotaTemp) kağız üzərində qalırdı. GEMINI_SAY_FAYL verilibsə
# hər uğurlu sorğu modeli ilə, günlük limiti bitən model (429 PerDay) limiti ilə həmin formatda (kvota günü Sakit okean vaxtı ilə)
# yazılır; iş axını onu «video-durum» fərqinə çevirir (video-durum.cjs defter-ferq), növbəti video seçən birləşdirir. Video keşinə yazılmır.
DEFTER_MEQSED = "X yazıçısı"
LITE_MEQSED = "X yazıçısı (lite)"   # X-in öz lite sərfi ayrıca (lite_pay onu sayır; cəm modellərin sayından gəlir, ikiqat sayılmır)

# İkinci açar (sahib, 2026-12-03, riski bilərək; ayrıca Google layihəsi — gemini-say.cjs acarlar ilə eyni qayda): GEMINI_API_KEY_2 yalnız
# birinci açar həmin model üçün 429 «günlük limit» verəndən sonra işlənir; dəftərdə modelin adına « (açar 2)» əlavə olunur.
ACAR2 = " (açar 2)"
gunluk_bitdi = set()   # bu işdə birinci açarın günlük limiti bitən modellər


def acarlar(key):
    out = [(key, 1)]
    for n in (2, 3):   # üçüncü açar (varsa) ikinci kimi
        k = os.environ.get(f"GEMINI_API_KEY_{n}") or ""
        if k and all(k != a for a, _ in out):
            out.append((k, n))
    return out


def acar_adi(model, n):
    return model + (ACAR2 if n == 2 else f" (açar {n})") if n > 1 else model


def _kvota_gunu(now=None):
    from zoneinfo import ZoneInfo
    return (now or datetime.datetime.now(datetime.timezone.utc)).astimezone(ZoneInfo("America/Los_Angeles")).strftime("%Y-%m-%d")


def defter_qeyd(model=None, bitdi=None, limit=0, now=None, path=None, meqsed=None):
    path = path or os.environ.get("GEMINI_SAY_FAYL")
    if not path:
        return
    gun = _kvota_gunu(now)
    try:
        with open(path, encoding="utf-8") as fh:
            d = json.load(fh)
    except (OSError, ValueError):
        d = {}
    if not isinstance(d, dict) or d.get("gun") != gun:   # yeni kvota günü: köhnə sayğaclar artıq fərqə getməyib — bu iş qısadır
        d = {"gun": gun, "n": {}, "m": {}, "bitib": {}, "alinmadi": 0, "limit": {}}
    for k in ("n", "m", "bitib", "limit"):
        d.setdefault(k, {})
    if model:
        d["n"][model] = d["n"].get(model, 0) + 1
        meqsed = meqsed or DEFTER_MEQSED
        d["m"][meqsed] = d["m"].get(meqsed, 0) + 1
    if bitdi:
        d["bitib"][bitdi] = int(time.time())
        if limit:
            d["limit"][bitdi] = int(limit)
    try:
        os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(d, fh)
    except OSError:
        pass


def _safe_models(key, lite=False):
    try:
        return _gemini_models(key, lite)
    except urllib.error.HTTPError as e:
        print(f"Model siyahısı alınmadı: HTTP {e.code} {_why(e)}", flush=True)
        return []
    except Exception as e:
        print(f"Model siyahısı alınmadı: {type(e).__name__}", flush=True)
        return []


def write(cands, n, template=None):
    global SON_MODEL
    SON_MODEL = ""   # bu çağırışın modeli (ask_gemini yazır); köhnə dəyər süzgəci aldatmasın
    items = "\n".join(f"- id {c['id']}, hesab {xm.ADLAR[c['handle']]} (@{c['handle']}): {c['src'][0]}" for c in cands)
    prompt = (template or PROMPT).format(n=n, items=items)
    if os.environ.get("GEMINI_API_KEY"):
        text = ask_gemini(prompt, os.environ["GEMINI_API_KEY"])
    else:
        import anthropic  # yalnız açar olanda quraşdırılır
        client = anthropic.Anthropic(max_retries=2, timeout=90.0)
        msg = client.messages.create(model=ox.MODEL, max_tokens=4000, messages=[{"role": "user", "content": prompt}])
        text = "".join(getattr(b, "text", "") for b in msg.content)
    start, end = text.find("["), text.rfind("]")
    if start < 0 or end < start:
        return []
    try:
        rows = json.loads(text[start:end + 1])
    except ValueError:
        return []
    rows = [r for r in rows if isinstance(r, dict)]
    # Dil süzgəci: Gemma-nın xəbəri dil qapısından keçmədən növbəyə düşmür (flash/lite — yalnız jurnal; Anthropic yolu yoxlanmır).
    model = SON_MODEL if os.environ.get("GEMINI_API_KEY") else ""
    menbe = {str(c["id"]): c["src"][0] for c in cands}
    setirler = []
    for r in rows:
        rid = str(r.get("id") or "")
        body = r.get("body")
        for k, t in [("title", r.get("title")), ("lead", r.get("lead"))] + [(f"body{i}", p) for i, p in enumerate(body if isinstance(body, list) else [body])]:
            if isinstance(t, str) and t.strip():
                setirler.append({"acar": f"{rid}:{k}", "metn": t, "menbe": menbe.get(rid, "")})
    atilan = {a.split(":")[0] for a in dil_suzgec(setirler, model)} if model else set()
    for rid in sorted(atilan):
        print(f"Rədd: {rid} — dil qapısı (Gemma-nın mətni)", flush=True)
    return [r for r in rows if str(r.get("id") or "") not in atilan]


TRANSFER_PROMPT = """Sən 8ulduz.az xəbər saytının idman redaktorusan. Aşağıda futbol transfer jurnalistlərinin X paylaşımları var.
Onlardan ən vacib ən çox {n} transfer xəbərini seç: tanınmış klublar və oyunçular, türk klubları üstün. Eyni transferi bir dəfə yaz.
Konkret məlumatı olanları seç (razılaşma, müqavilə, təklif, tibbi müayinə, icarə); boş şayiə, reklam, «daha çox oxu» çağırışı SEÇMƏ.
Uyğun paylaşım yoxdursa boş siyahı qaytar.

Hər seçilən üçün Azərbaycan ədəbi dilində qısa xəbər yaz:
- title: 25–110 hərf, içində «transfer» sözü MÜTLƏQ olsun (məsələn «Transfer: Real Madrid Çuameni ilə müqaviləni uzadıb»), sonunda nöqtə, sual, nida yoxdur.
- lead: 60–420 hərf. Mənbəni adı ilə de: «Fabrizio Romano-nun məlumatına görə…».
- body: 1–3 abzas, hər biri 40–800 hərf.
- Təsdiqlənmiş fakt kimi yazma: «bildirilir», «məlumata görə». «Here we go» — «razılaşma əldə olunub».
- Türkcə söz və şəkilçi işlətmə. Nida işarəsi, keçid, kiril hərfi YOXDUR. «bu gün», «dünən», «sabah» kimi sözlər YOXDUR.
- Mətndəki hər rəqəm paylaşımın mətnində olmalıdır. Paylaşımda olmayan fakt əlavə etmə.
- Azərbaycan mövzusu, prezident və dövlət rəhbərlərinin adları YOXDUR.

Yalnız JSON siyahısı qaytar, başqa heç nə:
[{{"id": "<paylaşımın id-si>", "title": "...", "lead": "...", "body": ["..."]}}]

Paylaşımlar:
{items}"""


# Sahib 2026-11-22: «videoların 60%-i həm yeni, həm maraqlı hadisələr, ekstremal hadisələr, işlər, yeniliklər (ən son model avtomobil,
# təqdimat, reklam videoları, avto yarışlar, avto yolsuzluq …), qısa sürətli çəkiliş yemək hazırlama videoları, xəbər mahiyyətli videolar,
# siyasi kontekstdə arxa qapı videoları və Azərbaycan insanlarının maraqla baxdığı digər videolar … Təmir-tadilatdakı videolar bənzəri
# videolar (çox fərqli mövzularda) təşkil etsin. Mənası başa düşülməyən videolar olmasın.» Maraq dairələri: TikTok-un regional rəhbərinə
# görə Azərbaycanda ən populyar kateqoriyalar yumor və əyləncə, təhsil, yemək bişirmə, oyunlar, idman, həyat tərzi və cəmiyyətdir
# (Trend.az, 2024-10); üstəlik avtomobil, Türkiyə futbolu, döyüş idmanı və güləş, Türkiyə müdafiə sənayesi, texnika yenilikləri.
# Özünə qəsd və ölüm anı göstərilmir: belə hadisədən yalnız xilasetmə anı (sahibin «körpüdən atmaq istəyir» nümunəsi).
# Sahib 2026-11-22: «maraqlı videolar x də olur-müharibələrə aid (rusiya ukrayna və sair) x də yayımlanır. deməli olar.» Müharibə
# videoları lentə düşür; qan, meyit, yaralı, insanın vurulduğu an və əsir görüntüsü düşmür (Gemini düşəndə qısa video yazılmır).
# Sahib 2026-11-26 («nə heyvan nə təbiət nə kosmos ... eyni məsələni neçə dəfə demək olar?», sonra «hamısına bəli»): «hadise»-də
# heyvanlar və təbiət hadisəsi yoxdur; böyük Azərbaycan Instagram hesablarının ən çox baxılan Reels istiqamətləri yazılıb, önə
# qəzalar, ekstremal anlar, xarici futbol, avto yarışlar və yarış qəzaları keçir (docs/sosial-video.md «Video mövzuları»).
# Maraq balı (sahib, 2026-12-01: «Çoxbaxılan seçimini də dəyişmək lazımdır. Dünyada çox izlənənlə Azərbaycanda çox izlənən fərqlidir»;
# koordinatorun qərarı: məzmun siqnalı). Sahibin beş əl seçimindən üçü hesabının adi videosu idi (Mayami polisi, Ms. Rachel, 82 min
# baxışlı çiyələk ferması): baxışa əsaslanan heç bir çəki onları yuxarı çıxarmır — zövq mövzudan gəlir. Ona görə video seçilərkən
# eyni sorğuda (yeni sorğu yoxdur) Gemini hər videonun Azərbaycan tamaşaçısı üçün marağını 1–5 balla qiymətləndirir və qısa səbəb
# yazır. Bal növbə sətrindədir («mq», «ms»), çəkisi «az» cədvəlində (MARAQ_CEKI): saytın lenti və sosial X seçimi onu «z» ilə alır
# (oz_x.az_ceki). Nümunələr sahibin seçdikləri və bu günün zəif X videolarıdır (WWE, NBA); qaydalar profildəndir (15 istiqamət,
# Rusiyanın daxili mövzusu yox). 2026-12-01 axşam sahib daha 14 videonu öz seçimi kimi göndərdi (koordinator: «maraq modeli üçün
# müsbət nümunə»): təmir və usta işi, qeyri-adi texnika və elm, polis və qəza kadrları, futbolun yaddaqalan qolları, insan hekayəsi,
# heyvan (pişiklər, puma). Heyvan videosu bu seçimlərdən sonra yüksək bal ala bilər; seçim təlimatındakı «hadise» sinfinin heyvan
# qaydası (REELS_PROMPT) dəyişməyib.
# Şkala 1–10 (koordinator, 2026-12-01 axşam: 1–5-də pəncərənin ~270 videosu 4 alırdı — şkala ayırd etmirdi; sahibin 14 seçimi də,
# adları təlimatda sözbəsöz olsa da, 4 alırdı). 9–10 — sahibin seçimlərinə bənzəyən; bərabər balda sıra sahibin seçimlərinə
# oxşarlıqladır (oxsarliq), sonra baxışla. Yeni bal «mb»-dədir; köhnə «mq» (1–5) yenisi gələnədək çevrilir (oz_x.bal10).
MARAQ = """Hər video üçün Azərbaycan tamaşaçısının marağını 1–10 balla qiymətləndir («m», tam ədəd) və 3–8 sözlə səbəbini yaz («ms»).
Baxış sayına yox, MƏZMUNA bax: az baxılan video da 10 ala bilər, milyonlarla baxılan da 3.
10–9 — sayt sahibinin seçdiyi videolara bənzəyən (10 — tam bu növdən, 9 — yaxın); təxminən iyirmi videodan biri. Sahibin seçdikləri:
məşhur blogerin yarışmasında lüks avtomobilin qəzası; restoranda sifariş verməkdən imtina edən qadının polis tərəfindən saxlanılması;
tanınmış xristian fəalın İslam və ərəb dili haqqında gözlənilməz sözləri; Çində torpaqsız çiyələk yetişdirilən ferma; çoban itinin
sürünü iki dəqiqəyə yığması; ustanın qırılmış borunu və laminatı təmiri; özbək ustanın bacanı öz düzəltdiyi benzinli cihazla
təmizləməsi; telefon ekranının mikroskop altında görünüşü; Praqada yeməyi masaya oyuncaq qatarla gətirən restoran; Londonda polis
dronunun telefon oğrusunu izləməsi; Oklahomada itin gəmirdiyi batareyadan evdə yanğın; dəmiryol keçidində ilişən Lamborghini; Premyer
Liqanın illər əvvəlki ən gözəl qolları; Muşda avtosalonun önündə şəkil çəkdirən ailəyə maşın hədiyyəsi; Türkiyənin ən bahalı balığının
ustalıqla təmizlənməsi; pişiklərin gülməli hərəkətləri; qarlı küçədə insanların kiçik sevincli anları. Ortaq cəhət: gözlənilməz,
real, insanın işi və ya anı, dil bilmədən başa düşülür, Azərbaycanda paylaşılar.
8–7 — güclü: bu istiqamətlərdən biri aydın görünür — qəza; ekstremal və gözlənilməz an; polis və cinayət anı; insan hekayəsi və
xeyirxahlıq; tanınmış adamın anı; fırıldaq və istehlakçı xəbərdarlığı; xarici futbolun ulduz anı; avto yarış; konsert və şou;
Türkiyədən viral hadisə; texnologiya yeniliyi; şəhər və məişət hadisəsi; faktiki hava hadisəsi; ordu; idmançının böyük uğuru — və ya
faydalı, heyrətləndirən iş (usta işi, ixtira, kənd təsərrüfatı, istehsal).
6–5 — orta: baxmaq olar, amma seçilmir. Videoların ƏKSƏRİYYƏTİ 5 və ya 6 alır.
4–3 — zəif, Azərbaycan tamaşaçısına uzaq mövzu: güləş şousu (WWE) klipləri; NBA, beysbol, Amerika futbolu, xokkey kimi uzaq liqaların
adi oyun anları; ABŞ və Avropanın daxili siyasəti; məşhurların adi çıxışı.
2–1 — maraqsız: Rusiyanın daxili mövzuları, reklam və anons, statistika, ancaq danışıq.
Türkiyə: viral hadisə və futbolun ulduz anı yüksək bal ala bilər, Türkiyənin daxili siyasəti və gündəlik xəbəri ən çoxu 6.
Heyvan: ev heyvanının gülməli və ya ağıllı hərəkəti, vəhşi heyvanla gözlənilməz qarşılaşma yüksək bal ala bilər; təbiət və kosmosun
sənədli kadrı ən çoxu 6.
Paylaşımlardan sonra «Qiymətləndir» siyahısı gələ bilər: oradakı videoları SEÇMƏ, onlara izah yazma — amma HƏR BİRİ üçün (heç birini
buraxmadan) eyni JSON siyahısına {{"id": "<id>", "m": <1–10>, "ms": "<səbəb>"}} əlavə et. Bu iki işdir: seçim və qiymətləndirmə."""
# Bir işdə ən çox bu qədər növbə sətri qiymətləndirilir (son 48 saatın balı olmayan videoları, ən çox baxılan əvvəl): sorğu sayı
# dəyişmir, cavab ~35 token/video uzanır (REELS_TOKENS 16 000).
MARAQ_SAY = 60
# Təlimatın versiyası: sətirdə «mv». Təlimat dəyişəndə (nümunə və qayda) artırılır — köhnə versiya ilə qiymətləndirilmiş videolar
# növbəti işlərdə yenidən qiymətləndirilir (əvvəl balsızlar, sonra köhnələr; köhnə bal yenisi gələnədək qalır, əhatə düşmür).
# 2: sahibin 14 seçimi və heyvan qaydası (2026-12-01 axşam) — 1-ci versiyada bu seçimlərin 6-sı 4, biri 3 almışdı.
# 3: önizləmə şəkli eyni sorğuda (sekiller) — mətni ümumi olan video (pişik, qarlı küçə) şəkillə yenidən qiymətləndirilir.
# 4: şkala 1–10 («mb»), 9–10 — sahibin seçimlərinə bənzəyən (koordinator, 2026-12-01 axşam).
MARAQ_V = 4
# Balın çəkisi — pillə: yuxarı bal həmişə öndədir, pillənin içində sıra baxış balı ilədir (82 min baxışlı 5-lik video milyonluq
# 3-lükdən, 4-lük isə hesabının medianından 10 dəfə çox yığmış milyonluq 3-lükdən öndə olsun deyə fərq 1000 qatdır). Başlanğıc dəyərlərdir, ölçüdən hələ öyrənilmir. Dəyişmək: Variables AZ_MARAQ_CEKI
# («b1,b2,b3,b4,b5»; «1,1,1,1,1» — bal sıraya təsir etmir).
MARAQ_CEKI = (0.000001, 0.001, 1, 1000, 1000000)
MARAQ_BAL = {}   # id -> {"mb": 1–10, "ms": səbəb}: pick_reels Gemini-nin cavabından doldurur (seçilən və qiymətləndirilən videolar)
MARAQ_NOVBE = []   # bu işdə qiymətləndirilməyə verilən növbə sətirləri (main doldurur)
# Türkcə izah (koordinator, 2026-12-01: «Lentə türkcə başlıq düşməməlidir»): x-yazici.yml-in «Videolent yoxlaması» addımı
# (videolent-yoxla.cjs) türkcə izahı silir və sətrə «cd» (neçənci dəfə) yazır. Növbəti işdə həmin videolar eyni sorğuda «Azərbaycan
# dilində yaz» siyahısı ilə gedir (yeni sorğu yoxdur): son 48 saat, izahı yoxdur, cd < IZAH_CD_MAX, ən çox baxılan əvvəl, bir işdə
# ən çox IZAH_SAY. Yeni izah da yoxlamadan keçir; yenə türkcədirsə cd artır, IZAH_CD_MAX-da daha soruşulmur (video izahsız qalır).
IZAH_SAY, IZAH_CD_MAX = 15, 3
IZAH_NOVBE = []   # bu işdə izahı yenidən yazılan növbə sətirləri (main doldurur)
IZAH_YENI = {}   # id -> {"c": yeni azərbaycanca izah, "ru"/"en": varsa} (pick_reels cavabdan doldurur)
# 2026-12-01, iş 46729881128 (#600-dən sonra): yenidən yazma 0/7 — video həm «Qiymətləndir» («izah yazma»), həm «Azərbaycan dilində izah
# yaz» siyahısında idi, model yalnız bal qaytardı. İndi «yenidən yaz» siyahısındakı video «Qiymətləndir»ə düşmür, balı da orada istənir;
# jurnalda cavabın özü sayılır (IZAH_CAVAB: cavabda olan id-lər, «c» ilə gələnlər).
IZAH_CAVAB = {"id": 0, "c": 0}


def maraq_of(g):
    """Cavab elementindən {"mb", "ms"} və ya {} (bal 1–10 tam ədəd deyilsə)."""
    m = g.get("m")
    m = int(m) if isinstance(m, (int, float)) and not isinstance(m, bool) and float(m).is_integer() else int(m) if isinstance(m, str) and m.strip().isdigit() else 0
    if not 1 <= m <= 10:
        return {}
    ms = " ".join(str(g.get("ms") or "").split())[:80]
    return {"mb": m, **({"ms": ms} if ms else {})}


def maraq_novbe(reels, now, n=MARAQ_SAY):
    """Qiymətləndirilməyə gedən növbə sətirləri: son 48 saat (lentin «Çox baxılan» pəncərəsi), balı yoxdur və ya təlimatın köhnə
    versiyası ilə qiymətləndirilib (MARAQ_V); əvvəl balsızlar, hər birinin içində ən çox baxılan əvvəl."""
    floor = now - datetime.timedelta(hours=48)
    todo = [r for r in reels if isinstance(r, dict) and ("mb" not in r or r.get("mv") != MARAQ_V)
            and (xm._at(r.get("at")) or floor) > floor and (r.get("c") or r.get("src"))]
    return sorted(todo, key=lambda r: ("mq" in r or "mb" in r, -int(r.get("v") or 0)))[:n]


# Oxşarlıq (koordinator, 2026-12-01 axşam: «Bərabər balda baxış sayı yox, sahibin seçimlərinə oxşarlıq üstün olsun … pulsuz embedding»).
# Gemini embedding (ayrı kvota): sətrin izahı (yoxdursa paylaşımın mətni) vektora çevrilir, sahibin seçimlərinin (oz_x.SAHIB_SECIM)
# vektorları ilə ən böyük kosinus oxşarlığı × 100 sətrin «o»-suna yazılır. Hər sətir bir dəfə; bir işdə bir sorğu, ən çox EMB_SAY mətn
# (pulsuz səviyyə ~1000 sorğu/gün; toplu sorğunun hər mətni ayrıca sayılırsa da gündə ~70 iş × yeni videolar sığır). Sahibin
# seçimlərinin vektorları növbə faylının «sahib» açarında saxlanılır (model dəyişəndə yenidən). Seçimin öz oxşarlığı digər seçimlərə
# görədir (ölçü: «yalnız model» yeri). Gündəlik kvota bitəndə (429 PerDay) o kvota günü bir də soruşulmur; «o»-suz video lentdə
# pəncərənin medianı ilə durur.
EMB_MODEL, EMB_OLCU, EMB_SAY = "gemini-embedding-001", 256, 40


def embed(texts, key, post=None):
    """Mətnlərin vektorları (bir batchEmbedContents sorğusu) → (vektorlar, "") və ya (None, səbəb)."""
    body = json.dumps({"requests": [{"model": f"models/{EMB_MODEL}", "content": {"parts": [{"text": t[:500]}]},
                                     "taskType": "SEMANTIC_SIMILARITY", "outputDimensionality": EMB_OLCU} for t in texts]}).encode("utf-8")
    req = urllib.request.Request(f"{GEMINI}/{EMB_MODEL}:batchEmbedContents", data=body, method="POST",
                                 headers={"x-goog-api-key": key, "Content-Type": "application/json"})
    try:
        with (post or urllib.request.urlopen)(req, timeout=60) as r:
            doc = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return None, f"{e.code} {_why(e)}"
    except (TimeoutError, OSError, ValueError) as e:
        return None, type(e).__name__
    vecs = [e.get("values") for e in (doc.get("embeddings") or []) if isinstance(e, dict)]
    if len(vecs) != len(texts) or not all(isinstance(v, list) and v for v in vecs):
        return None, "cavab natamamdır"
    return vecs, ""


def _cos(a, b):
    na, nb = math.sqrt(sum(x * x for x in a)), math.sqrt(sum(x * x for x in b))
    return sum(x * y for x, y in zip(a, b)) / (na * nb) if na and nb else 0.0


def _metn(r):
    return " ".join(str(r.get("c") or r.get("ctr") or (r.get("src") or [""])[0]).split())


def oxsarliq(rows, sahib, now, key, post=None):
    """Sətirlərə «o» (0–100) yazır. sahib — növbə faylının «sahib» açarı ({"m", "v": {id: vektor}, "q": kvotası bitən gün}), yerində
    dəyişir. → (yazılan sətir, sorğu sayı, səbəb)."""
    gun = (now - datetime.timedelta(hours=8)).date().isoformat()   # kvota günü Sakit okean vaxtı ilə
    if sahib.get("q") == gun:
        return 0, 0, "embedding kvotası bu gün bitib"
    if sahib.get("m") != f"{EMB_MODEL}/{EMB_OLCU}":
        sahib.clear()
        sahib["m"] = f"{EMB_MODEL}/{EMB_OLCU}"
    vec = sahib.setdefault("v", {})
    by = {str(r.get("id")): r for r in rows if isinstance(r, dict)}
    yox = [p for p in sorted(xm.SAHIB_SECIM) if p not in vec and p in by and _metn(by[p])]
    floor = now - datetime.timedelta(hours=48)
    todo = sorted((r for r in rows if isinstance(r, dict) and "o" not in r and (xm._at(r.get("at")) or floor) > floor and _metn(r)),
                  key=lambda r: -int(r.get("v") or 0))[:max(0, EMB_SAY - len(yox))]
    if not yox and not todo:
        return 0, 0, ""
    vecs, why = embed([_metn(by[p]) for p in yox] + [_metn(r) for r in todo], key, post)
    if vecs is None:
        if "perday" in why.lower().replace(" ", "").replace("_", ""):
            sahib["q"] = gun
        return 0, 1, why
    for p, v in zip(yox, vecs):
        vec[p] = [round(x, 4) for x in v]
    if not vec:
        return 0, 1, "sahibin seçimlərinin mətni növbədə yoxdur"
    for r, v in zip(todo, vecs[len(yox):]):
        sim = [_cos(v, s) for p, s in vec.items() if p != str(r.get("id"))]
        r["o"] = max(0, min(100, round(100 * max(sim)))) if sim else 0
    return len(todo), 1, ""


def izah_novbe(reels, now, n=IZAH_SAY):
    """İzahı yenidən yazılan növbə sətirləri: türkcə izahı silinmiş («cd»), son 48 saat, ən çox baxılan əvvəl."""
    floor = now - datetime.timedelta(hours=48)
    todo = [r for r in reels if isinstance(r, dict) and not r.get("c") and isinstance(r.get("cd"), int) and 0 < r["cd"] < IZAH_CD_MAX
            and (xm._at(r.get("at")) or floor) > floor and r.get("src")]
    return sorted(todo, key=lambda r: -int(r.get("v") or 0))[:n]


def maraq_ceki(env=None):
    """«az» cədvəli üçün {"1": çəki, …, "5": çəki}: AZ_MARAQ_CEKI (beş müsbət rəqəm) və ya MARAQ_CEKI."""
    env = os.environ if env is None else env
    try:
        w = [float(x) for x in str(env.get("AZ_MARAQ_CEKI") or "").split(",")]
    except ValueError:
        w = []
    if len(w) != 5 or any(not 0 < x < 1e6 for x in w):
        w = list(MARAQ_CEKI)
    return {str(i + 1): x for i, x in enumerate(w)}


REELS_PROMPT = """Sən 8ulduz.az saytının qısa video lentinin redaktorusan. Aşağıda X hesablarının videolu paylaşımları var (baxış sayı ilə).
Azərbaycan oxucusu üçün ən maraqlı ən çox {n} videonu seç və hər birini iki sinifdən birinə ayır:
«hadise» (lentin 60%-i): təzə və maraqlı hadisələr, ƏN ÇOX BAXILAN istiqamətlər əvvəl — avto və digər qəzalar (yol, təyyarə, qatar,
gəmi, yanğın, partlayış, uçqun); ekstremal və gözlənilməz anlar (xilasetmə, son anda qurtulma, təhlükəli an, təbii fəlakətin anı,
rekord); xarici futbolun yaddaqalan anları (Çempionlar Liqası, böyük klublar, Türkiyə futbolu, ulduz futbolçular); avto yarışlar və
yarış qəzaları (Formula 1, MotoGP, ralli, drift, motokross), yolsuzluq (off-road); sonra polis və cinayət anı (kamera görüntüsü,
saxlanılma, oğurluq), insan hekayəsi və xeyirxahlıq, tanınmış adamların anları, Türkiyədən viral hadisə, konsert və şou, faktiki hava
hadisəsi (qar, sel, sürüşmə, külək zərəri), fırıldaq və istehlakçı xəbərdarlığı; texnologiya, oyun və yeniliklər (ən son avtomobil modeli,
təqdimat, reklam çarxı, telefon və texnika, robot, təyyarə, Türkiyə müdafiə sənayesinin yenilikləri); sürətli çəkilmiş yemək
hazırlanması; xəbər mahiyyətli videolar (dünyada baş verən hadisənin anı); müharibələrin görüntüləri (Rusiya–Ukrayna və başqa
münaqişələr: cəbhə, dron, texnika, hava hücumundan müdafiə, dağıntı, təxliyə); siyasətin kadr arxası (xarici liderlərin gözlənilməz,
maraqlı anları); döyüş idmanının və güləşin yaddaqalan anları; yumor — Azərbaycan insanlarının maraqla baxdığı nə varsa.
Heyvan faktı, təbiət və kosmos sənədli kadrı «hadise» deyil: heyvan yalnız insan hadisəsinin içində ola bilər (məsələn şəhərdə qaçan
şir, iti buzdan xilas edən yanğınsöndürənlər).
«usta» (lentin 40%-i): «Tamir & Tadilat» kimi — bir işin necə görüldüyü: təmir, tikinti, bərpa, dülgərlik, dəmirçilik, zavodda istehsal,
sənətkarlıq, maşın və mexanizm işi, kənd təsərrüfatı, təmizlik, aşpazın texnikası, faydalı ev ixtiraları; sahələr çox müxtəlif olsun.
ƏN BİRİNCİ birinci dərəcəli maraqlı hadisələr: nadir, heyrətamiz, gözlənilməz anlar; çox baxılan (baxış sayı) və «seçilmiş mənbə»
videoları üstündür. Mövzular MÜXTƏLİF olsun: eyni mövzudan (məsələn futbol) bir neçə video seçmə. Ən maraqlısını əvvələ yaz.
Hər video üçün Azərbaycan dilində bir qısa cümlə izah yaz («c», 20–100 simvol): videoda nə baş verir, kim, harada — yalnız paylaşımın
mətnindən, uydurma yox. İzahla da mənası başa düşülməyən, ancaq danışıqdan ibarət (müsahibə, çıxış, studiya söhbəti), dil bilmədən
anlaşılmayan videoları SEÇMƏ.
İzah YALNIZ Azərbaycan dilindədir: türk paylaşımının mətnini köçürmə, tərcümə et («Muş'ta oto galerinin önündeki araçlarla … hediye
edilecek» yox, «Muşda avtosalonun önündəki maşınlarla … hədiyyə ediləcək»).
Videonu tam görmürsən: paylaşımın mətnini və videonun bir önizləmə kadrını («Şəkil <id>», siyahıdan sonra) görürsən. Bal, sinif və
izah üçün mətnlə birlikdə şəklə də bax. Mətn kadrda NƏ baş verdiyini demirsə (şüar, zarafat, hiss: «Never give up», «He turned a major
repair to a minor repair», «Sometimes, the smallest moments leave the biggest smiles»), izahı şəkildə AYDIN görünəndən yaz (pişik,
qarlı küçə, dəmiryol keçidində avtomobil); şəkil də aydın deyilsə izah yazma — "c", "ru", "en" boş qalsın. Uydurma yox. Ümumi söz
(«faydalı video», «motivasiyaedici kadrlar», «həyatın kiçik anları») izah deyil.
Azərbaycan yazısında xüsusi adla şəkilçi arasında apostrof YOXDUR: «Samsunda», «Başakşehirdə», «İraolanın», «Jakobsa» («Samsun'da»,
«İraola'nın» yox).
Türk sözləri azərbaycancada başqa məna verə bilər, xüsusən qohumluq: türkcə «baba» — «ata», «anne» — «ana», «dede» — «baba»,
«anneanne» və «babaanne» — «nənə», «abla» — «böyük bacı», «amca» — «əmi», «teyze» — «xala»; ingiliscə «dad», «father» — «ata»,
«grandfather» — «baba». Cümlədə kimin nə etdiyi mənbədəki kimi qalsın (atası oğlunun oyununa baxır, oğul atasının oyununa yox).
SEÇMƏ: açıq-saçıq və erotik görüntü, qan, meyit, yaralı, ölüm və ya özünə qəsd anı, edam, işgəncə, heyvana zülm, insanın vurulduğu
döyüş anı, əsir görüntüsü, terror təbliğatı, mərc və qumar reklamı, təhqir, nifrət, siyasi təbliğat və çağırış, Azərbaycan, Ermənistan və Qarabağ mövzusu, uşağın
təhlükədə olduğu görüntü.
{saxta}
Uyğun video yoxdursa heç birini seçmə: onda cavabda yalnız «Qiymətləndir» videolarının balları olur (o siyahı da yoxdursa boş siyahı qaytar).

Eyni izahı rus («ru») və ingilis («en») dilində də yaz: eyni məna, 20–100 simvol, tərcümə kimi yox, həmin dilin xəbər üslubunda.

{maraq}

Yalnız JSON siyahısı qaytar, başqa heç nə: [{{"id": "<id>", "s": "hadise" və ya "usta", "c": "<izah>", "ru": "<izah rusca>", "en": "<izah ingiliscə>", "m": <1–10>, "ms": "<səbəb>"}}, ...]

Paylaşımlar:
{items}""".replace("{saxta}", SAXTA).replace("{maraq}", MARAQ)
REEL_META = {}   # id -> {"sinif": "h"/"u", "c": izah, "ru"/"en": rus/ingilis izahı}: pick_reels Gemini-nin cavabından doldurur
DILLER = ("ru", "en")   # sahib 2026-11-24: «videoları tam şəkildə rus və ingilis dillərində də verməliyik» (saytın rus/ingilis oxucusu)
# 2026-11-22: yeni açarla ilk işdə Gemini cavab verdi, amma siyahı oxunmadı — 36 video × izah 4000 token həddinə sığmır
# (Azərbaycan mətni çox token tutur, model düşünməyə də həddən xərcləyir). Videoya geniş hədd; kəsilsə tam elementlər götürülür.
REELS_TOKENS = 16000


# Önizləmə şəkli (koordinator, 2026-12-01: «Kadrsız bal riski … pulsuz həll var»). Model yalnız paylaşımın mətnini görəndə «Never
# give up», «Sometimes, the smallest moments…» kimi mətndən pişiyi, qarlı küçəni tanımır — bal da, izah da yanlış çıxırdı. Hər
# videonun önizləmə şəkli (pbs.twimg.com, videonun kadrı) eyni sorğuya inline şəkil kimi qoşulur: yeni sorğu yoxdur, ffmpeg yoxdur.
# Ölçü 360×360-a qədər (pbs «name=360x360», ~15 KB; Gemini 384 px-dək şəkli ~258 token sayır). Paralel endirilir; alınmayan şəkil
# ötürülür (video mətnlə qalır). X_SEKIL=1 iş axınında verilir (Variables X_SEKIL=0 — söndürür); yerli işdə və testlərdə şəbəkə yoxdur.
SEKIL_MAX, SEKIL_BAYT, SEKIL_AXIN = 200, 200_000, 8


def sekil_url(url):
    """Önizləmə şəklinin kiçik nüsxəsi (pbs.twimg.com, jpg, 360×360-dək) və ya None."""
    m = re.fullmatch(r"(https://pbs\.twimg\.com/[^?#\s]+?)\.(?:jpg|jpeg|png)(?:\?[^#\s]*)?", str(url or ""))
    return f"{m.group(1)}?format=jpg&name=360x360" if m else None


def _sekil_al(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=15) as r:
            b = r.read(SEKIL_BAYT + 1)
    except Exception:   # bir şəkil alınmasa digərləri
        return None
    return b if 0 < len(b) <= SEKIL_BAYT and b[:2] == b"\xff\xd8" else None


def sekiller(pairs, fetch=None):
    """[(id, poster ünvanı)] → [(id, jpeg baytları)], sıra qorunur, hər id bir dəfə, ən çox SEKIL_MAX."""
    fetch = fetch or _sekil_al
    todo, seen = [], set()
    for pid, url in pairs:
        u = sekil_url(url)
        if u and pid not in seen:
            seen.add(pid)
            todo.append((pid, u))
    todo = todo[:SEKIL_MAX]
    if not todo:
        return []
    t0 = time.monotonic()
    with concurrent.futures.ThreadPoolExecutor(SEKIL_AXIN) as ex:
        got = list(ex.map(lambda p: (p[0], fetch(p[1])), todo))
    out = [(pid, b) for pid, b in got if b]
    print(f"Önizləmə şəkli: {len(out)}/{len(todo)}, {sum(len(b) for _, b in out) // 1024} KB, {time.monotonic() - t0:.1f} s", flush=True)
    return out


def json_list(text):
    """Cavabdakı JSON siyahısı. Cavab yarımçıq kəsilibsə (sonu yoxdur) tam yazılmış {…} elementləri; heç nə yoxdursa None."""
    start, end = text.find("["), text.rfind("]")
    try:
        got = json.loads(text[start:end + 1]) if 0 <= start < end else None
    except ValueError:
        got = None
    if isinstance(got, list) or start < 0:
        return got if isinstance(got, list) else None
    whole = []
    for m in re.finditer(r"\{[^{}]*\}", text[start:]):
        try:
            whole.append(json.loads(m.group(0)))
        except ValueError:
            pass
    return whole or None


def by_topic(items, key, n):
    """Mövzulara bərabər: hər mövzunun öz sırası qalır, mövzular növbə ilə (idman, təbiət, elm, idman, təbiət …)."""
    groups = {}
    for x in items:
        groups.setdefault(xm.movzu(key(x)), []).append(x)
    out, lists = [], list(groups.values())
    while len(out) < n and any(lists):
        for g in lists:
            if g and len(out) < n:
                out.append(g.pop(0))
    return out


def izah(c):
    """Gemini-nin izahı: bir sətir, artıq boşluqsuz, ən çox oz_x.IZAH_LEN[1] simvol (söz sərhədində). Boşdursa ""."""
    c = " ".join(str(c or "").split()).strip(" \"'«»")
    if len(c) > xm.IZAH_LEN[1]:
        c = c[:xm.IZAH_LEN[1] - 1].rsplit(" ", 1)[0].rstrip(",;:—- ") + "…"
    return c


def split_reels(ids, handle_of, n):
    """Seçilmiş id-lərdən n video: USTA_PAY qədəri «usta», qalanı «hadise», hər sinifdə mövzular növbə ilə. Bir sinif çatmasa
    yer o birindən dolur (lent onsuz da 3:2 qarışdırır)."""
    cls = lambda i: REEL_META.get(i, {}).get("sinif") or xm.sinif({"handle": handle_of(i)})
    usta, hadise = [i for i in ids if cls(i) == "u"], [i for i in ids if cls(i) != "u"]
    want_u = round(n * xm.USTA_PAY)
    u = by_topic(usta, handle_of, want_u)
    h = by_topic(hadise, handle_of, n - len(u))
    if len(u) + len(h) < n:
        u += by_topic([i for i in usta if i not in u], handle_of, n - len(u) - len(h))
    return h + u


def guess(c):
    """Gemini-siz sinif: usta hesabı və ya mətndə işin necə görüldüyü (oz_x.usta_text) — «u», qalanı «h»."""
    return "u" if xm.sinif(c) == "u" or xm.usta_text(c["src"][0]) else "h"


def pick_reels(cands, n):
    """Qısa video üçün id-lər, cands sırası ilə (ən çox baxılan əvvəl). Gemini işləyirsə uyğun olmayanı çıxarır, sinif və izah verir
    (REEL_META). Açar yoxdursa və ya cavab gəlmirsə seçim Gemini-siz qalır: namizəd süzgəcindən keçənlər, izahsız, sinfi guess-dən."""
    if not cands:
        return []
    global SON_MODEL
    SON_MODEL = ""
    text = ""
    if os.environ.get("GEMINI_API_KEY"):
        items = "\n".join(f"- id {c['id']}, hesab {xm.ADLAR[c['handle']]} (@{c['handle']}{', seçilmiş mənbə' if xm.onde(c['handle']) else ''}), "
                          f"baxış {c.get('_views', 0)}: {c['src'][0][:300]}" for c in cands)
        if MARAQ_NOVBE:   # yalnız bal: seçilmir, izah yazılmır (ayrıca sorğu yoxdur — namizəd yoxdursa bu da getmir)
            items += ("\n\nQiymətləndir (bu videoları seçmə və izah yazma; hər biri üçün cavab siyahısına yalnız id, m və ms yaz — "
                      f"cəmi {len(MARAQ_NOVBE)} video, hamısı cavabda olmalıdır):\n") + "\n".join(
                f"- id {r['id']}, hesab {xm.ADLAR.get(xm._REEL_HANDLE.get(str(r.get('handle') or '').lower(), ''), r.get('handle'))}, baxış {int(r.get('v') or 0)}: "
                f"{str(r.get('c') or (r.get('src') or [''])[0])[:300]}" for r in MARAQ_NOVBE)
        if IZAH_NOVBE:   # türkcə izahı silinmiş videolar: yalnız azərbaycanca izah (seçilmir)
            items += ("\n\nAzərbaycan dilində izah yaz (bu videoları seçmə; əvvəlki izah türkcə və ya yanlış idi — HƏR BİRİ üçün cavab siyahısına "
                      "{\"id\", \"c\", \"ru\", \"en\", \"m\", \"ms\"} yaz: izahı mətndən və şəkildən, balı «Qiymətləndir» qaydası ilə; "
                      f"«c» yalnız mətn də, şəkil də heç nə demirsə boş qalsın; cəmi {len(IZAH_NOVBE)} video):\n") + "\n".join(
                f"- id {r['id']}, hesab @{r.get('handle')}: {str((r.get('src') or [''])[0])[:300]}" for r in IZAH_NOVBE)
        sekil = sekiller([(c["id"], c.get("poster")) for c in cands] + [(str(r.get("id")), r.get("poster")) for r in MARAQ_NOVBE + IZAH_NOVBE]) \
            if os.environ.get("X_SEKIL") == "1" else []
        text = ask_gemini(REELS_PROMPT.format(n=n, items=items), os.environ["GEMINI_API_KEY"], REELS_TOKENS, lite=True,
                          **({"images": sekil} if sekil else {}))
    got = json_list(text)
    ids = None
    if isinstance(got, list):
        ids = []
        yalniz_bal = {str(r.get("id")) for r in MARAQ_NOVBE + IZAH_NOVBE}
        yeniden = {str(r.get("id")) for r in IZAH_NOVBE}
        for g in got:   # yeni cavab: {"id", "s", "c", "ru", "en", "m", "ms"}; köhnə cavab: yalnız id
            if isinstance(g, dict):
                pid = str(g.get("id") or "")
                if maraq_of(g):
                    MARAQ_BAL[pid] = maraq_of(g)
                if pid in yeniden:
                    IZAH_CAVAB["id"] += 1
                    if izah(g.get("c")):
                        IZAH_CAVAB["c"] += 1
                        IZAH_YENI[pid] = {"c": xm.apostrof(izah(g.get("c"))), **{k: izah(g.get(k)) for k in DILLER if izah(g.get(k))}}
                if pid in yalniz_bal:   # növbədəki video: yalnız balı götürülür, seçimə qatılmır
                    continue
                meta = {"sinif": "u" if str(g.get("s") or "").strip().lower() == "usta" else "h"}
                c = xm.apostrof(izah(g.get("c")))
                if c:
                    meta["c"] = c
                for k in DILLER:
                    t = izah(g.get(k))
                    if t:
                        meta[k] = t
                REEL_META[pid] = meta
                ids.append(pid)
            elif isinstance(g, (str, int)):
                ids.append(str(g))
        # Dil süzgəci: Gemma-nın izahı (c) dil qapısından keçməsə atılır — video izahsız qalır (flash/lite — yalnız jurnal).
        model = SON_MODEL
        src = {str(c["id"]): c["src"][0] for c in cands}
        src.update({str(r.get("id")): str((r.get("src") or [""])[0]) for r in IZAH_NOVBE})
        setirler = [{"acar": f"{pid}:c", "metn": m["c"], "menbe": src.get(pid, "")} for pid, m in REEL_META.items() if pid in ids and m.get("c")]
        setirler += [{"acar": f"{pid}:yeni", "metn": y["c"], "menbe": src.get(pid, "")} for pid, y in IZAH_YENI.items() if y.get("c")]
        for a in (dil_suzgec(setirler, model) if model else set()):
            pid, k = a.rsplit(":", 1)
            if k == "c":
                REEL_META.get(pid, {}).pop("c", None)
            else:
                IZAH_YENI.pop(pid, None)
    if ids is None:
        told = f" (cavab oxunmadı: {len(text)} simvol, sonu {' '.join(text[-80:].split())!r})" if text else ""
        print(f"Qısa video: Gemini seçmədi{told} — Gemini-siz: ən çox baxılanlar, izahsız", flush=True)
        cands = [c for c in cands if not xm.ai_hesab(c["handle"])]   # süni intellekt kuratorları yalnız Gemini ilə (oz_x.AI_HESABLAR)
        for c in cands:
            REEL_META[c["id"]] = {"sinif": guess(c)}
        return [c["id"] for c in cands][:n]
    chosen = set(ids)
    return [c["id"] for c in cands if c["id"] in chosen][:n]


def refresh(reels, now, fetch=None):
    """Növbə sətirlərinin X saylarını yeniləyir (ən çox baxılan sırası düzgün qalsın): əvvəl sayı olmayanlar, sonra sayı ən köhnə
    olanlar, son 2 günün sətirləri, ən çox REFRESH_PER_RUN. X sonradan «possibly_sensitive» və ya icma qeydi qoyubsa sətir silinir."""
    fetch = fetch or fetch_json
    floor = now - datetime.timedelta(days=2)
    todo = sorted((r for r in reels if (xm._at(r.get("at")) or floor) > floor), key=lambda r: ("v" in r, r.get("vt") or ""))[:REFRESH_PER_RUN]
    drop, done = set(), 0
    for r in todo:
        try:
            t = (fetch(FX_STATUS.format(r["handle"], r["id"])) or {}).get("tweet") or {}
        except Exception:   # bir sətir alınmasa digərləri
            t = {}
        if t.get("possibly_sensitive") or t.get("community_note"):
            drop.add(r["id"])
        elif isinstance(t.get("views"), int):
            r.update(v=t["views"], l=int(t.get("likes") or 0), rp=int(t.get("retweets") or 0), vt=now.isoformat(timespec="seconds"))
            done += 1
        time.sleep(2)   # FxTwitter tez soruşanda 404 verir
    if todo:
        print(f"Qısa video sayları: {done}/{len(todo)} yeniləndi, {len(drop)} sətir X-in nişanı ilə silindi", flush=True)
    return [r for r in reels if r.get("id") not in drop]


def az_cedvel(old, env=None):
    """Azərbaycan çəkiləri (az-maraq.cjs-in cədvəli, iş axını onu keşdən AZ_MARAQ_FAYL-a qoyur) növbə faylının «az» açarı üçün:
    saytın lenti bal əmsalını (oz_x.az_emsal) buradan hesablayır — xəbər axını heç nə soruşmur. AZ_MARAQ=0: cədvəl silinir (əmsal
    yazılmır, sıra əvvəlki kimi). Fayl yoxdursa və ya pozulubsa əvvəlki cədvəl qalır."""
    env = os.environ if env is None else env
    if env.get("AZ_MARAQ") == "0":
        return None
    try:
        doc = json.loads(pathlib.Path(env.get("AZ_MARAQ_FAYL") or ROOT / ".az-maraq" / "az-maraq.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return old
    if not isinstance(doc, dict) or doc.get("v") != 1 or not isinstance(doc.get("m"), dict) or not doc["m"]:
        return old
    # ist: X videosunun istiqamət çəkiləri (öyrənənin «istx» cədvəli — əl ilə əmsalı profilin X əmsalıdır).
    # mq: maraq balının çəkiləri (maraq_ceki; hələ öyrənilmir, başlanğıc dəyərlər və ya AZ_MARAQ_CEKI).
    return {"at": str(doc.get("at") or ""), "m": doc["m"], **({"ist": doc["istx"]} if isinstance(doc.get("istx"), dict) and doc["istx"] else {}),
            **{k: doc[k] for k in ("a", "y") if isinstance(doc.get(k), dict) and doc[k]}, "mq": maraq_ceki(env)}


def sahib_olcu(now, path=None):
    """Jurnala: sahibin hər seçiminin «Çox baxılan»da yeri — yalnız modellə (siyahısız) və siyahı ilə; pəncərədə 9–10 alan video sayı.
    Modelin keyfiyyəti «yalnız model» yeri ilə ölçülür (koordinator, 2026-12-01 axşam)."""
    try:
        path = path or ROOT / "oz_x.json"
        model, siyahi = xm.cox_baxilan(xm.reels(now, path, sahib=False), now), xm.cox_baxilan(xm.reels(now, path), now)
    except Exception as e:   # ölçü işi dayandırmır
        print(f"Sahibin seçimləri: ölçülmədi ({type(e).__name__})", flush=True)
        return
    y0, y1 = ({v["id"]: i + 1 for i, v in enumerate(l)} for l in (model, siyahi))
    pencere = [v for v in model if (xm._at(v.get("t")) or now) >= now - datetime.timedelta(hours=48)]
    print(f"Maraq 9–10: pəncərədə {sum(1 for v in pencere if (v.get('b') or 0) >= 9)}/{len(pencere)} video (yalnız model)", flush=True)
    yer = sorted((y0[p], p) for p in xm.SAHIB_SECIM if p in y0)
    if yer:
        print(f"Sahibin seçimləri (yalnız model): ilk 30-da {sum(1 for y, _ in yer if y <= 30)}/{len(yer)}; "
              + ", ".join(f"{p[-6:]} {y}→{y1.get(p)}" for y, p in yer), flush=True)


def main():
    now = datetime.datetime.now(datetime.timezone.utc)
    baku = now.astimezone(BAKU)
    doc = json.loads((ROOT / "oz_x.json").read_text(encoding="utf-8"))
    rows = doc.get("items") or []
    az = az_cedvel(doc.get("az"))
    # son həftənin videoları; usta işi bütün həftə qalır (oz_x.keep_reels)
    reels = xm.keep_reels(doc.get("reels") or [], now)
    floor = baku.date() - datetime.timedelta(days=MAX_AGE_DAYS)
    kept = [r for r in rows if isinstance(r, dict) and str(r.get("date") or "") >= floor.isoformat()]
    known = {str(r.get("id")) for r in kept}
    cands, failed = collect(known, now)
    cands, more = [c for c in cands if not c.get("reel_only")][:MAX_CANDIDATES], cands
    print(f"Namizəd: {len(cands)}; açılmayan hesab: {len(failed)} {failed if failed else ''}", flush=True)
    added, rejected = [], []
    slot = (baku + datetime.timedelta(minutes=5)).strftime("%H:%M")
    if not (os.environ.get("GEMINI_API_KEY") or os.environ.get("ANTHROPIC_API_KEY")):
        print("GEMINI_API_KEY (və ANTHROPIC_API_KEY) yoxdur: xəbər yazılmır (yalnız X-in oxunuşu yoxlandı).")
    elif not xm.SLOT_FROM <= slot <= LAST_SLOT:
        print(f"Bakı vaxtı {slot}: {xm.SLOT_FROM}–{LAST_SLOT} xaricində xəbər yazılmır (gec yazılan gün bitənədək dərc olunmur).")
    elif cands and baku.hour % 2 and baku.minute < 20:   # saatın yalnız ilk işi (iş 20 dəqiqədən bir); xəbər iki saatdan bir (07, 09 … 21): dərc hissəsi gündə 8 video xəbər buraxır, artığı «gecikdi» olur
        by_id = {c["id"]: c for c in cands}
        for w in write(cands, PER_RUN)[:PER_RUN]:
            c = by_id.get(str(w.get("id")))
            if not c:
                continue
            row = {"id": c["id"], "date": baku.date().isoformat(), "slot": slot, "kind": w.get("kind"),
                   "title": " ".join(str(w.get("title") or "").split()), "lead": " ".join(str(w.get("lead") or "").split()),
                   "body": [" ".join(str(p).split()) for p in (w.get("body") or []) if str(p).strip()],
                   **{k: c[k] for k in ("handle", "post", "video", "poster", "w", "h", "src")}}
            why = xm.check(row)
            (rejected if why else added).append((row, why))
    if TRANSFERS and baku.hour % 2 and baku.minute < 20 and xm.SLOT_FROM <= slot <= LAST_SLOT and (os.environ.get("GEMINI_API_KEY") or os.environ.get("ANTHROPIC_API_KEY")):
        pool = [t for t in TRANSFERS if t["id"] not in known][:MAX_CANDIDATES]
        by_t = {t["id"]: t for t in pool}
        for w in (write(pool, TRANSFER_PER_RUN, TRANSFER_PROMPT) if pool else [])[:TRANSFER_PER_RUN]:
            t = by_t.get(str(w.get("id")))
            if not t:
                continue
            row = {"id": t["id"], "date": baku.date().isoformat(), "slot": slot, "kind": "x-transfer",
                   "title": " ".join(str(w.get("title") or "").split()), "lead": " ".join(str(w.get("lead") or "").split()),
                   "body": [" ".join(str(p).split()) for p in (w.get("body") or []) if str(p).strip()],
                   "handle": t["handle"], "post": t["post"], "src": t["src"], **({"poster": t["poster"]} if t.get("poster") else {})}
            why = xm.check(row)
            (rejected if why else added).append((row, why))
    new_reels = []
    # qısa videolar gecə də (sahib 2026-11-19: «daima təzələnsin»); dərc saatı yoxdur, lent hər açılışda təzəsini göstərir
    # növbədəki videoların X sayları: bu işdə yenə görünən paylaşımlar namizəddən (sorğusuz), qalanı refresh ilə
    queued = {str(r.get("id")): r for r in reels}
    for c in more:
        if c["id"] in queued:
            queued[c["id"]].update(counts(c, now))
    reels = refresh(reels, now)
    taken = {str(r.get("id")) for r in reels} | {r["id"] for r, _ in added}
    # eyni video (X media nömrəsi) başqa paylaşımda gəlirsə namizəd deyil: 2026-11-23 lentində 32 video iki dəfə idi
    media = {xm.video_key(r.get("video")) for r in reels}
    first = []
    # ən çox baxılan əvvəl (heat); birinci dərəcəli mənbəyə 1,5 qat üstünlük; REEL_MIN_VIEWS-dan az baxılan «boş»dur; köhnə klipin
    # təzə paylaşımı hadisə deyil (oz_x.stale_event, sinif Gemini-siz guess-dən)
    for c in sorted(more, key=lambda c: -heat(c, now) * (1.5 if xm.onde(c["handle"]) else 1)):
        cls = {"video": c["video"], "sinif": guess(c), "at": c["at"], **counts(c, now)}
        if c["id"] in taken or xm.empty(cls) or xm.stale_event(cls, now) or xm.video_key(c["video"]) in media:
            continue
        media.add(xm.video_key(c["video"]))
        first.append(c)
    pool = by_topic(first, lambda c: c["handle"], REELS_ASK)   # hər mövzudan, mövzunun içində ən çox baxılan əvvəl
    by_id = {c["id"]: c for c in pool}
    IZAH_NOVBE[:] = izah_novbe(reels, now)
    yeniden = {str(r.get("id")) for r in IZAH_NOVBE}   # bu videolar «Qiymətləndir»ə düşmür: balı «yenidən yaz» siyahısında istənir
    MARAQ_NOVBE[:] = [r for r in maraq_novbe(reels, now) if str(r.get("id")) not in yeniden] if az else []   # AZ_MARAQ=0: bal da soruşulmur
    picked = [i for i in pick_reels(pool, REELS_PER_RUN * 3)
              if not xm.stale_event({"video": by_id[i]["video"], "handle": by_id[i]["handle"], **REEL_META.get(i, {})}, now)]
    # 60% hadisə, 40% usta işi (sahib 2026-11-22); bir işdə hər sinifdə mövzu təkrarlanmır
    for pid in split_reels(picked, lambda i: by_id[i]["handle"], REELS_PER_RUN):
        c = by_id[pid]
        meta = REEL_META.get(pid, {})
        row = {**{k: c[k] for k in ("id", "handle", "post", "video", "poster", "w", "h", "at")}, "src": [c["src"][0][:300]],   # tam mətn namizəddə yoxlanıb; fayl kiçik qalsın
               "sinif": meta.get("sinif") or guess(c), **counts(c, now), **{k: meta[k] for k in ("c", *DILLER) if meta.get(k)}, **MARAQ_BAL.get(pid, {}),
               **({"mv": MARAQ_V} if pid in MARAQ_BAL else {})}
        for k in ("c", *DILLER):
            if k in row and xm.izah_check(row[k]) and not xm.forbidden_topic(row[k]):
                print(f"Qısa video: {pid} {k} izahsız — {xm.izah_check(row.pop(k))}")
            elif k == "c" and k in row and xm.turkce(row[k]):
                print(f"Qısa video: {pid} izahsız — izah türkcədir: {row.pop(k)}")   # biçim xətası: video qalır, izah düşür (izah məcburi deyil)
        why = xm.reel_check(row)   # izahda Azərbaycan/Ermənistan mövzusu varsa video düşür
        if why:
            print(f"Qısa video rədd: {pid} — {why}")
        else:
            new_reels.append(row)
            print(f"Qısa video: {pid} @{c['handle']} — {c['_views']} baxış")
    for row, why in rejected:
        print(f"Rədd: {row['id']} — {why}")
    for row, _ in added:
        print(f"Növbəyə: {row['id']} @{row['handle']} — {row['title']}")
    # Maraq balı növbədəki sətirlərə (yerində yazılır — fayl ayrıca şərtlə yenilənir).
    balli = 0
    for r in MARAQ_NOVBE + (IZAH_NOVBE if az else []):
        if str(r.get("id")) in MARAQ_BAL:
            r.update(MARAQ_BAL[str(r["id"])], mv=MARAQ_V)
            balli += 1
    sahib = doc.get("sahib") if isinstance(doc.get("sahib"), dict) else {}
    oxs = 0
    if az and os.environ.get("GEMINI_API_KEY"):
        oxs, n_emb, why = oxsarliq(reels + new_reels, sahib, now, os.environ["GEMINI_API_KEY"])
        if n_emb or why:
            print(f"Oxşarlıq: {oxs} video, {n_emb} embedding sorğusu{'; ' + why if why else ''}; sahibin seçimlərinin vektoru: "
                  f"{len(sahib.get('v') or {})}/{len(xm.SAHIB_SECIM)}", flush=True)
    duzelen = 0
    for r in IZAH_NOVBE:
        yeni = IZAH_YENI.get(str(r.get("id"))) or {}
        c = yeni.get("c")
        if c and not xm.izah_check(c) and not xm.turkce(c):
            r["c"] = c
            r.update({k: yeni[k] for k in DILLER if k in yeni and not xm.izah_check(yeni[k])})
            duzelen += 1
    if IZAH_NOVBE:
        print(f"Türkcə izah: {duzelen}/{len(IZAH_NOVBE)} video azərbaycanca yenidən yazıldı (cavabda {IZAH_CAVAB['id']} id, "
              f"«c» ilə {IZAH_CAVAB['c']})", flush=True)
    if MARAQ_NOVBE:
        print(f"Maraq balı: növbədən {balli}/{len(MARAQ_NOVBE)} video qiymətləndirildi; yeni seçilənlərdən "
              f"{sum(1 for r in new_reels if 'mb' in r)}/{len(new_reels)}; əhatə {xm.mq_ehate(reels + new_reels, now):.0%} (pillə {xm.AZ_MQ_PAY:.0%}-dən işləyir)", flush=True)
    for r in new_reels + [x for x in MARAQ_NOVBE if "mb" in x]:
        if (xm.bal10(r) or 0) >= 9:
            print(f"Maraq {xm.bal10(r)}: {r['id']} @{r.get('handle')} — {r.get('ms', '')}", flush=True)
    new = kept + [r for r, _ in added]
    all_reels = reels + new_reels
    if new != rows or all_reels != (doc.get("reels") or []) or az != doc.get("az") or balli or duzelen or oxs or sahib != doc.get("sahib", {}):
        new_doc = {"v": 1, "items": new, **({"reels": all_reels} if all_reels else {}), **({"az": az} if az else {}),
                   **({"sahib": sahib} if sahib else {})}
        (ROOT / "oz_x.json").write_text(json.dumps(new_doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    sahib_olcu(now)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            f.write(f"Namizəd {len(more)}, növbəyə {len(added)}, qısa video {len(new_reels)}, rədd {len(rejected)}, açılmayan hesab {len(failed)}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
