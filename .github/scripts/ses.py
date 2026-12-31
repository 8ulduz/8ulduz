#!/usr/bin/env python3
"""«Dinlə»: xəbərin tam mətni təbii Azərbaycan səsi ilə, hər telefonda, pulsuz.

Sahib, 2026-11-07: «xəbəri saytından tam oxusun»; «Edge daxilindəki səsini kənardan işlət»; «müəllif hüququ mənlikdir».
Əsas Azərbaycan xəbərlərinin tam mətni mənbə səhifəsindən götürülür (reader_content.extract_article: ödənişli xəbər
götürülmür), Microsoft Edge-in «Ucadan oxu» səsi (az-AZ-BabekNeural, edge-tts paketi) ilə mp3 olur və ayrıca 8ulduz/ses
reposuna yazılır. Mətnin özü heç yerdə yayımlanmır, yalnız səs; səs mənbənin adı ilə başlayır.
Sayt reposuna (8ulduz/8ulduz) heç nə yazılmır: səs faylları böyükdür, sayt reposunu və Pages-i ağırlaşdırmasın. Ses reposu
tarixçəsizdir (hər yazı valideynsiz commit), lentdən çıxmış və KEEP_H saatdan köhnə səs silinir; repo şişsə silinib yenidən
yaradıla bilər, sayta təsiri yoxdur. Edge xidməti Microsoft-un rəsmi açıq xidməti deyil: bağlansa iş səhv verir, sayt isə
cihazın öz səsi ilə oxumağa davam edir (assets/dinle.js). Qırmızı xətt 2: xəbərlər content_policy.enforce-dan keçir.

İşlədilmə (8ulduz/ses reposunun iş axını): python ses.py <ses-klonu>
"""
import asyncio
import datetime
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
import content_policy  # noqa: E402
from reader_content import extract_article, feed_article  # noqa: E402

# Oxunuş qaydaları (sahib, 2026-11-23: «saytda da düzgün oxunsun»): Saranın mətn qaydaları (.github/ses-server/az_text.py,
# for_voice) — rəqəm şəkilçisi ilə, qısaltma (ABŞ, NATO), sayt və mənbə adı, inisial, xarici ad (oxunuş lüğəti). Ses reposunun
# iş axını o qovluğu da götürür (.github/ses-reposu/ses.yml); yoxdursa mətn əvvəlki kimi gedir.
sys.path.insert(0, os.path.join(ROOT, ".github", "ses-server"))
try:
    import az_text  # noqa: E402
except ImportError:
    az_text = None

SITE = "https://8ulduz.az/"
VOICE = "az-AZ-BabekNeural"
# Babək üçün bir qədər aram aparıcı tempi (90 sözlük APA mətnində təxminən
# 131 söz/dəq). Səsin tonu və Algieba-nın öz tempi saxlanır.
RATE = "+12%"
# Əsas xəbər: ana səhifə hero (son 18 saat, şəkilli, ən çox mənbə, 9 xəbər) və ya son 3 saatın mühüm Azərbaycan xəbəri
# (prezident bölməsi və ya ən azı 2 mənbə). Gündəm bölməsinin hamısı əsas sayılmır. Gemini Algieba; kvota/xəta olsa Edge Babək.
# Canlı worker Gemini çağırmır. Gündə ən çox GEMINI_DAY, dövrədə GEMINI_PER_RUN.
GEMINI_VOICE = "Algieba"
GEMINI_MODELS = ("gemini-3.8-flash-tts", "gemini-2.5-flash-preview-tts", "gemini-2.5-flash-tts")
GEMINI_DAY, GEMINI_PER_RUN, HERO_N, IMPORTANT_H = 24, 1, 9, 3
MAIN_CATS = {"prezident"}
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 8ulduz-bot"
# Bütün Azərbaycan xəbərləri (sahib, 2026-11-08: «ancaq başlığı oxudu»): gündə ~750, ən yenisi birinci.
# Bir dövrədə 6 xəbər (~45 s), sonra dərhal yazılır: təzə xəbər 40-lıq dəstənin bitməsini (~5 dəq) gözləmir («anında»).
PER_RUN, MAX_AGE_H, KEEP_H, MAX_FILES, MAX_CHARS = 6, 26, 26, 1000, 5000
# Başlıqsız oxunuşda mətnin ən azı bu qədər hərfi olmalıdır; yoxsa (mətn və xülasə yoxdur) başlıq oxunur.
MIN_TEXT = 20
# Oxunuş qaydalarının nəşri (index.json «ov»): qaydalar əsaslı dəyişəndə artırılır və bütün hazır səslər bir dəfə yenidən
# səslənir (ən yenisi birinci, köhnə fayl yenisi hazır olana qədər qalır). 2026-11-24: başlıq oxunmur, ayın günü
# mənsubiyyətlə («noyabrın iyirmi beşində»), tam tarix ili ilə, saat, nöqtəli ixtisarlar, ölçü vahidləri, mötərizə fasiləsi.
VOICE_RULES = "2026-11-24"
ID_RE = re.compile(r"^[0-9a-f]{16}$")
# Mətn təmizliyi (2026-11-08, reader_content.tidy): bundan əvvəl yazılmış səslər yenidən səslənir — təzə xəbər həmişə birinci.
CLEAN_AT = datetime.datetime(2026, 11, 8, 9, 0, tzinfo=datetime.timezone.utc).timestamp()
# Mətni əvvəl tapılmayan mənbələr: bu vaxtdan əvvəl yazılmış səsləri yenidən səslənir (yalnız həmin saytın xəbərləri, hamısı yox).
# Oxu24.com: mətn news-detail blokunda idi, səs yalnız başlıq idi (sahib, 2026-11-09).
REDO_HOSTS = {"oxu24.com": datetime.datetime(2026, 11, 9, 18, 30, tzinfo=datetime.timezone.utc).timestamp()}
# Sahib, 2026-11-12 («dinləməni tam düzəlt hər bir saytda»): 71 mənbənin hamısı ölçüldü. Mətn bloku tanınmayan saytlar yalnız
# başlıqla oxunurdu (reader_content.dense_text ilə düzəldi), bəzilərində tarix və baxış sayı oxunurdu (blokun bütün mətni atıldı),
# AzVision-un ünvanında «–» var idi (fetch), Report GitHub-a səhifəni vermir (mətn öz RSS lentindən). Həmin saytların bu
# vaxtdan əvvəlki səsləri yenidən yazılır. «.gov.az» nöqtə ilə başlayır: bütün icra hakimiyyəti və nazirlik saytları.
_DENSE_AT = datetime.datetime(2026, 11, 12, 15, 20, tzinfo=datetime.timezone.utc).timestamp()
REDO_HOSTS.update({h: _DENSE_AT for h in (
    "aia.az azerbaijan-news.az azvision.az baku.tv bakupost.az fanat.az gencexeber.az ikisahil.az marja.az modern.az narnews.az ordu.az "
    "qol.az report.az reyting.az sesqazeti.az sportinfo.az teleqraf.az .gov.az").split()})
# Səhifəsi serverimizə verilməyən, lakin tam mətni öz RSS lentində (content:encoded) yayan mənbələr.
# Mətnsiz səs (index.json «q»): səs işi mənbə səhifəsini ala bilməyəndə səs başlıq və xülasə ilə yazılır və xəbər «q» siyahısına
# düşür. «Dinlə» serveri (ses-worker) belə xəbərdə dinləyən basanda əvvəl mənbədən tam mətni sınayır, alınmasa bu səsi verir.
# Səhifəni GitHub-a verməyən saytların bu vaxtdan əvvəlki səsləri bir dəfə yenidən yazılır ki, siyahıya düşsün.
_SHORT_AT = datetime.datetime(2026, 11, 12, 15, 43, tzinfo=datetime.timezone.utc).timestamp()
REDO_HOSTS.update({h: _SHORT_AT for h in "report.az oxu.az naxcivanxeberleri.az anews.az".split()})
FEED_TEXT = {"report.az": ("https://report.az/rss", "https://www.report.az/rss")}
# Oxunmayan nişanlar (sahib, 2026-11-10: «ortada video sözü keçir — lazımsız yerlər oxunmasın»): başlığın sonundakı
# «- Video», «(FOTO)», «[VİDEO]», əvvəlindəki «VİDEO:», mətndə təkcə «Video.» cümləsi və «Foto: APA» imzası.
# Cümlənin içindəki adi söz («videoda görünür») qalır. Bu vaxtdan əvvəl yazılmış nişanlı səslər yenidən səslənir.
MARK = r"(?:foto\s*/\s*v[iİIı]deo|v[iİIı]deo\s*/\s*foto|foto\s*\+\s*v[iİIı]deo|v[iİIı]deo(?:lar|görüntü)?|foto(?:lar|şəkil(?:lər)?|reportaj)?|şəkillər|yen[iİ]l[əƏ]n[iİ]b|yen[iİ]l[əƏ]nd[iİ]|eksklüz[iİ]v|müsah[iİ]bə)"
_TAIL = re.compile(r"\s*(?:[-–—|:+]\s*)?[(\[]?\s*" + MARK + r"\s*[)\]]?\s*$", re.I)
_PAREN = re.compile(r"\s*[(\[]\s*" + MARK + r"(?:\s*[,+/]\s*" + MARK + r")*\s*[)\]]", re.I)
_HEAD = re.compile(r"^\s*" + MARK + r"\s*[:|–—-]\s*", re.I)
_ALONE = re.compile(r"(?:^|(?<=[.!?…]\s))\s*" + MARK + r"\s*[.!:]?(?=\s|$)", re.I)
_CREDIT = re.compile(r"(?:^|(?<=[.!?…]\s))(?:foto|fotolar|fotoşəkil|şəkil|şəkillər|v[iİIı]deo|mənbə)\s*:\s*[^!?]{1,40}?(?:[.!?](?=\s|$)|$)", re.I)
MARK_AT = datetime.datetime(2026, 11, 10, 16, 0, tzinfo=datetime.timezone.utc).timestamp()
# Söz kimi oxunan qısaltmalar (sahib, 2026-11-10: «kop 31 yerinə co o p deyir»): Babək səsi böyük hərfli sözü hərf-hərf
# oxuyur. «COP31» → «Kop 31». ABŞ, BMT kimi hərflə oxunanlar dəyişmir. Bu vaxtdan əvvəl yazılmış belə səslər yenidən səslənir.
SAY = [(re.compile(r"\bCOP\s*-?\s*(\d+)\b"), r"Kop \1"), (re.compile(r"\bCOP\b"), "Kop")]
SAY_AT = datetime.datetime(2026, 11, 10, 16, 25, tzinfo=datetime.timezone.utc).timestamp()


def say(text):
    """Qısaltmalar səsdə necə deyilirsə elə yazılır (SAY)."""
    for rx, to in SAY:
        text = rx.sub(to, text)
    return text


def spoken_title(title):
    """Başlıq səs üçün: «- Video», «(FOTO)», «VİDEO:» nişanları atılır, qalan söz dəyişmir."""
    t = re.sub(r"\s+", " ", title or "").strip()
    for _ in range(3):
        n = _PAREN.sub("", _HEAD.sub("", _TAIL.sub("", t))).strip()
        if n == t or not n:
            break
        t = n
    return say(t)


def spoken_text(text):
    """Mətn səs üçün: təkcə nişandan ibarət cümlələr və şəkil/video imzaları atılır."""
    t = re.sub(r"\s+", " ", text or "").strip()
    t = _ALONE.sub(" ", _CREDIT.sub(" ", _PAREN.sub("", t)))
    return say(re.sub(r"\s+", " ", t).strip())


def say_redo(have, born, feed, at=None):
    """Başlığında və ya xülasəsində söz kimi oxunan qısaltma olan, səsi düzəlişdən əvvəl yazılmış xəbərlər: yenidən səslənir."""
    at = SAY_AT if at is None else at
    return {a.get("id") for a in feed if a.get("id") in have and born.get(a.get("id"), 0) < at
            and any(rx.search(f"{a.get('title', '')} {a.get('summary', '')}") for rx, _ in SAY)}


def marker_redo(have, born, feed, at=None):
    """Başlığında nişan olan və səsi düzəlişdən əvvəl yazılmış xəbərlər: yenidən səslənir."""
    at = MARK_AT if at is None else at
    return {a.get("id") for a in feed if a.get("id") in have and born.get(a.get("id"), 0) < at
            and spoken_title(a.get("title", "")) != re.sub(r"\s+", " ", a.get("title", "")).strip()}


def host_redo(have, born, feed, hosts=REDO_HOSTS):
    """Səsi yenidən yazılacaq xəbərlər: mənbəsi REDO_HOSTS-dadır və səsi o vaxtdan əvvəl yazılıb."""
    out = set()
    for a in feed:
        i, h = a.get("id"), re.sub(r"^www\.", "", urllib.parse.urlparse(str(a.get("sourceUrl", ""))).hostname or "")
        at = hosts.get(h) or next((t for s, t in hosts.items() if s.startswith(".") and h.endswith(s)), 0)
        if i in have and born.get(i, 0) < at:
            out.add(i)
    return out


def parse_time(s):
    try:
        t = datetime.datetime.fromisoformat(str(s).replace("Z", "+00:00"))
        return t if t.tzinfo else t.replace(tzinfo=datetime.timezone.utc)
    except ValueError:
        return None


def pick(articles, have, now):
    """Səslənəcək xəbərlər: Azərbaycan dilində, son 26 saat, ən yenisi birinci (təzə xəbərin səsi tez hazır olsun)."""
    rows = []
    for a in articles:
        t = parse_time(a.get("publishedAt"))
        if (ID_RE.match(str(a.get("id", ""))) and (a.get("lang") or "az") == "az" and a.get("title") and a["id"] not in have
                and str(a.get("sourceUrl", "")).startswith("https://") and t and -600 <= (now - t).total_seconds() < MAX_AGE_H * 3600):
            rows.append(a)
    rows, _ = content_policy.enforce(rows)
    return sorted(rows, key=lambda a: (-parse_time(a["publishedAt"]).timestamp(), -len(a.get("alts") or [])))


def evict(have, live, pub, born, t):
    """Hədd (MAX_FILES) dolanda yer açılacaq səs: əvvəl lentdən çıxmış xəbərin (ən köhnəsi), sonra ən əvvəl dərc olunmuş
    xəbərin səsi. Yalnız yeni xəbərdən (t) köhnədirsə; yoxsa None — təzə xəbər köhnə xəbər üçün silinmir.
    2026-11-08: hədd dolub səs 8 saat dayanmışdı (köhnə səs yalnız 26 saatdan sonra silinirdi)."""
    if not have:
        return None
    rank = lambda i: (i in live, pub.get(i, born.get(i, 0)))
    old = min(have, key=rank)
    return old if rank(old) < (True, t) else None


def stale(have, born, cutoff=CLEAN_AT):
    """Təmizlikdən əvvəl yazılmış səslər: yenidən səslənəcək (köhnə fayl yenisi hazır olana qədər qalır)."""
    return {i for i in have if born.get(i, 0) < cutoff}


def voice_redo(have, read):
    """Oxunuş qaydaları (az_text.for_voice) ilə yazılmamış səslər (index.json «o» siyahısında yoxdur): bir dəfə yenidən səslənir,
    ən yenisi birinci, köhnə fayl yenisi hazır olana qədər qalır. Vaxta yox, nişana baxılır: köhnə kodla işləyən iş (ses reposunda
    iş 50 dəqiqə eyni nüsxə ilə gedir) sonradan yazdığı səsi də buraxmasın. Qaydalar yüklənməyibsə heç nə yenidən yazılmır."""
    return set(have) - set(read) if az_text else set()


def old_rates(index, have, gemini_ids):
    """Keçid bir neçə dövrə çəkir. Hər köhnə Babək faylı yenisi hazır olana qədər öz tempini saxlayır."""
    old = index.get("brPrev") or {}
    rate = index.get("br") or ""
    return {i: old.get(i, rate) for i in have if i not in gemini_ids and old.get(i, rate) != RATE}


def renewals(rows, now):
    """Yeniləmədə mənbələr cavab verməsə də bir dövrədə ən çox PER_RUN mətn soruşulsun.
    Hər dəqiqə başlanğıcı dəyişirik ki, ilk mənbə cavabsız qalanda qalanları gözləməsin."""
    if len(rows) <= PER_RUN:
        return rows
    start = int(now.timestamp() // 60) % len(rows)
    return (rows[start:] + rows[:start])[:PER_RUN]


def clip(text, limit=MAX_CHARS):
    """Çox uzun mətn cümlə sərhədində kəsilir."""
    text = re.sub(r"\s+", " ", text or "").strip()
    if len(text) <= limit:
        return text
    cut = text[:limit]
    end = max(cut.rfind(". "), cut.rfind("! "), cut.rfind("? "))
    return cut[: end + 1] if end > limit // 2 else cut


def script_of(a, body):
    """Oxunan mətn: «<mənbə> xəbər verir.» və xəbərin tam mətni (alınmayıbsa saytdakı xülasə). Başlıq oxunmur (sahib,
    2026-11-24: «başlıqları oxumasın»): mətn başlığı onsuz da cümlə ilə açır, eyni şey iki dəfə eşidilirdi. Mətn başlığın
    özü ilə başlayırsa o hissə atılır. Mətn də, xülasə də yoxdursa (və ya xülasə başlığın təkrarıdır) başlıq oxunur — səs boş qalmasın."""
    title = re.sub(r"[.!?…\s]+$", "", spoken_title(a.get("title", "")))
    lead = f"{a['source']} xəbər verir." if a.get("source") else ""
    rest = body or re.sub(r"<[^>]+>", " ", a.get("summary") or "")
    rest = clip(spoken_text(rest))
    if title and rest.startswith(title):
        rest = rest[len(title):].lstrip(" .!?…:")
    if title and len(re.sub(r"\W", "", rest)) < MIN_TEXT:
        rest = f"{title}. {rest}".strip()
    return f"{lead} {rest}".strip()


def spoken(a, body):
    """Səsə gedən mətn: script_of + oxunuş qaydaları (az_text.for_voice); qaydalar yoxdursa olduğu kimi."""
    text = script_of(a, body)
    return az_text.for_voice(text) if az_text else text


def fetch(url, timeout=12):
    # Ünvanda «–», «ə» kimi hərf olanda (AzVision) sorğu UnicodeEncodeError verirdi: ASCII olmayan hissə faizlə yazılır.
    url = urllib.parse.quote(url, safe=":/?#[]@!$&'()*+,;=%~-._")
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html,application/json,*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read(3_000_000).decode("utf-8", errors="replace")


def source_text(a, feeds, get=None, wait=1.5):
    """Xəbərin tam mətni: mənbə səhifəsi (əlaqə kəsilsə bir təkrar cəhd), alınmasa mənbənin öz RSS lentindəki tam mətn (FEED_TEXT).
    Sayt rədd edirsə (403, 404, 429) təkrar soruşulmur. Heç biri alınmasa boş: səs başlıq və xülasə ilə yazılır."""
    get, url = get or fetch, str(a.get("sourceUrl", ""))
    for attempt in (0, 1):
        try:
            body = extract_article(get(url))
            if body:
                return body
            break
        except urllib.error.HTTPError:
            break
        except Exception:
            if attempt == 0 and wait:
                time.sleep(wait)
    host = re.sub(r"^www\.", "", urllib.parse.urlparse(url).hostname or "")
    for f in FEED_TEXT.get(host, ()):
        if f not in feeds:
            try:
                feeds[f] = get(f)
            except Exception:
                feeds[f] = ""
        body = feed_article(feeds[f], url)
        if body:
            return body
    return ""


LIVE = "https://raw.githubusercontent.com/8ulduz/8ulduz/live/m/"


def live_rows(now):
    """Saytın dəqiqəlik canlı lenti (live budağı, app.js liveDirect ilə eyni yol): yeni xəbər 10 dəqiqəlik əsas lenti gözləmir.
    Sahib, 2026-11-08: «anında düşən xəbəri mənbədən oxusun»."""
    slot = int(now.timestamp() - 45) // 60
    for minute in (slot, slot - 1, slot - 2):
        try:
            return json.loads(fetch(f"{LIVE}{minute}/latest.az.json", 15)).get("articles") or []
        except Exception:
            continue
    return []


def merged(feed, live):
    """Canlı lentin xəbərləri əsas lentə qatılır (eyni id bir dəfə)."""
    seen = {a.get("id") for a in feed}
    return [a for a in live if a.get("id") not in seen] + feed


def git(d, *args, data=None):
    return subprocess.run(["git", "-C", d, *args], input=data, capture_output=True, check=True).stdout.decode().strip()


def gemini_keys():
    """Mövcud pulsuz Gemini açarları (1–3). Dəyər jurnala yazılmır."""
    out = []
    for name in ("GEMINI_API_KEY", "GEMINI_API_KEY_2", "GEMINI_API_KEY_3"):
        k = os.environ.get(name) or ""
        if k and k not in out:
            out.append(k)
    return out


def baku_day(now=None):
    now = now or datetime.datetime.now(datetime.timezone.utc)
    return (now + datetime.timedelta(hours=4)).strftime("%Y-%m-%d")


def hero_ids(feed, now):
    """Ana səhifə hero-su: son 18 saatın şəkilli Azərbaycan xəbərləri, mənbə sayı sonra yenilik, ilk 9."""
    cut = now.timestamp() - 18 * 3600
    pool = []
    for a in feed:
        t = parse_time(a.get("publishedAt"))
        if (a.get("lang") or "az") != "az" or not a.get("imageUrl") or not t:
            continue
        ts = t.timestamp()
        if cut <= ts <= now.timestamp() + 300:
            pool.append(a)
    pool.sort(key=lambda a: (-(1 + len(a.get("alts") or [])), -parse_time(a["publishedAt"]).timestamp()))
    return {a["id"] for a in pool[:HERO_N] if a.get("id")}


def is_main(a, hero, now):
    """Əsas xəbər: hero və ya son 3 saatın mühüm Azərbaycan xəbəri."""
    if (a.get("lang") or "az") != "az" or not a.get("id"):
        return False
    if a["id"] in hero:
        return True
    t = parse_time(a.get("publishedAt"))
    if not t or now.timestamp() - t.timestamp() > IMPORTANT_H * 3600:
        return False
    return a.get("category") in MAIN_CATS or len(a.get("alts") or []) >= 1


def gemini_mp3(raw, mime, path):
    """Gemini PCM/WAV → mp3. Pitch və sürət dəyişmir: yalnız nümunə tezliyi və bitreyti ses.py ilə eyni edilir."""
    src = path + ".gemini.bin"
    with open(src, "wb") as fh:
        fh.write(raw)
    try:
        if raw[:4] == b"RIFF" or "wav" in (mime or "").lower():
            cmd = ["ffmpeg", "-loglevel", "error", "-y", "-i", src, "-ac", "1", "-ar", "16000", "-b:a", "24k", path]
        else:
            m = re.search(r"rate=(\d+)", mime or "")
            rate = m.group(1) if m else "24000"
            cmd = ["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", rate, "-ac", "1", "-i", src,
                   "-ac", "1", "-ar", "16000", "-b:a", "24k", path]
        subprocess.run(cmd, check=True)
    finally:
        if os.path.exists(src):
            os.remove(src)
    if os.path.getsize(path) < 3000:
        raise RuntimeError("boş gemini səsi")


def gemini_tts(text, opener=None):
    """Pulsuz Gemini TTS, Algieba. 429/kota və model xətasında növbəti açar/model; hamısı alınmasa istisna."""
    import base64
    # TTS modeli mətni olduğu kimi oxuyur. Göstəriş mətnə yazılsa səslənir (2026-12-30: «Azərbaycan dilində…»).
    # Üslub speechMetadata-dadır, dil və səs speechConfig-dədir.
    payload = json.dumps({
        "contents": [{"parts": [{"text": text}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"languageCode": "az-AZ",
                             "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": GEMINI_VOICE}}},
        },
    }).encode()
    keys = gemini_keys()
    if not keys:
        raise RuntimeError("gemini açarı yoxdur")
    last = "gemini cavab vermədi"
    open_url = opener or urllib.request.urlopen
    for key in keys:
        for model in GEMINI_MODELS:
            url = ("https://generativelanguage.googleapis.com/v1beta/models/"
                   + model + ":generateContent?key=" + urllib.parse.quote(key))
            req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"})
            try:
                with open_url(req, timeout=60) as r:
                    j = json.loads(r.read().decode())
            except urllib.error.HTTPError as e:
                last = f"gemini {e.code}"
                if e.code == 429:
                    raise RuntimeError(last) from None  # tək pulsuz açar: 429-da Babək, bu gün yenidən yox
                if e.code in (400, 404, 500, 503):
                    continue
                raise RuntimeError(last) from None
            except Exception as e:
                last = type(e).__name__
                continue
            parts = (((j.get("candidates") or [{}])[0].get("content") or {}).get("parts") or [{}])
            inline = parts[0].get("inlineData") or parts[0].get("inline_data") or {}
            data = inline.get("data")
            if data:
                return base64.b64decode(data), inline.get("mimeType") or inline.get("mime_type") or ""
            last = "gemini boş cavab"
    raise RuntimeError(last)


async def speak(text, path):
    import edge_tts  # yalnız iş axınında quraşdırılır
    raw = path + ".raw.mp3"
    await edge_tts.Communicate(text, VOICE, rate=RATE, pitch="+0Hz").save(raw)
    # 24 kbit/s mono: nitq üçün kifayətdir, fayl ~4 dəfə kiçik (telefonun interneti az yeyilir)
    if shutil.which("ffmpeg"):
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", raw, "-ac", "1", "-ar", "16000", "-b:a", "24k", path], check=True)
        os.remove(raw)
    else:  # ffmpeg yoxdursa Edge-in öz faylı (48 kbit/s)
        os.replace(raw, path)
    if os.path.getsize(path) < 3000:
        raise RuntimeError("boş səs")


def publish(d, have, other, born, short, read, gemini_ids, day, gemini_n, now, gemini_quota="", pending=None):
    born = {i: t for i, t in born.items() if i in have}
    idx = json.dumps({"at": int(now.timestamp()), "ids": sorted(have), "t": born, "q": sorted(short & set(have)), "o": sorted(read & set(have)),
                      "ov": VOICE_RULES, "br": RATE, "g": sorted(gemini_ids & set(have)), "gd": day, "gn": gemini_n,
                      "brPrev": {i: r for i, r in (pending or {}).items() if i in have and i not in gemini_ids},
                      "gq": gemini_quota}, separators=(",", ":")).encode()
    rows = other + [f"100644 blob {sha}\t{i}.mp3" for i, sha in sorted(have.items())]
    rows.append(f"100644 blob {git(d, 'hash-object', '-w', '--stdin', data=idx)}\tindex.json")
    tree = git(d, "mktree", "--missing", data=("\n".join(rows) + "\n").encode())
    commit = git(d, "-c", "user.name=8ulduz-bot", "-c", "user.email=bot@8ulduz.az", "commit-tree", tree, "-m", "Xəbər səsləri")
    if os.environ.get("SES_NO_PUSH") == "1":
        git(d, "reset", "-q", "--hard", commit)
        print("ses: yazılıb, itələmə iş axınındadır")
        return
    git(d, "push", "-q", "--force", "origin", f"{commit}:refs/heads/main")


def gemini_only(d):
    """Əsas xəbəri Gemini Algieba ilə yeniləyir. Babək fayllarına və silinmələrə toxunmur: 8ulduz/ses işi onları yazır."""
    if not gemini_keys():
        print("ses: gemini açarı yoxdur")
        return
    now = datetime.datetime.now(datetime.timezone.utc)
    feed = json.loads(fetch(f"{SITE}data/news.json?t={int(now.timestamp())}", 30)).get("articles") or []
    if len(feed) < 50:
        print(f"ses: lent alınmadı ({len(feed)})")
        return
    feed = merged(feed, live_rows(now))
    have, other, index = {}, [], {}
    for line in git(d, "ls-tree", "HEAD").splitlines():
        meta, name = line.split("\t", 1)
        m = re.fullmatch(r"([0-9a-f]{16})\.mp3", name)
        if m:
            have[m.group(1)] = meta.split()[2]
        elif name == "index.json":
            index = json.loads(git(d, "cat-file", "blob", meta.split()[2]))
        else:
            other.append(line)
    born = dict(index.get("t") or {})
    short = set(index.get("q") or [])
    read = set(index.get("o") or []) if index.get("ov") == VOICE_RULES else set()
    gemini_ids = set(index.get("g") or [])
    day = baku_day(now)
    gemini_n = int(index.get("gn") or 0) if index.get("gd") == day else 0
    if index.get("gq") == day or gemini_n >= GEMINI_DAY:
        print("ses: gemini günlük hədd")
        return
    hero = hero_ids(feed, now)
    feeds, made, quota, attempts = {}, 0, "", 0
    with tempfile.TemporaryDirectory() as tmp:
        upgrades = [a for a in feed if a.get("id") in have and a["id"] not in gemini_ids and is_main(a, hero, now)]
        for a in renewals(upgrades, now):
            if attempts >= GEMINI_PER_RUN or gemini_n >= GEMINI_DAY:
                break
            body = source_text(a, feeds)
            if not body and a["id"] not in short:
                continue  # hazır tam mətnin yerini xülasə tutmasın
            path = os.path.join(tmp, a["id"] + ".mp3")
            attempts += 1
            try:
                raw, mime = gemini_tts(spoken(a, body))
                gemini_mp3(raw, mime, path)
            except Exception as e:
                print("ses: gemini", a["id"], type(e).__name__, str(e)[:80], "→ babək qalır")
                if "429" in str(e):
                    quota = day
                    break
                continue
            have[a["id"]] = git(d, "hash-object", "-w", path)
            born[a["id"]] = int(now.timestamp())
            gemini_ids.add(a["id"])
            (short.discard if body else short.add)(a["id"])
            (read.add if az_text else read.discard)(a["id"])
            gemini_n += 1
            made += 1
            print("ses: gemini", a["id"])
    if not made and not quota:
        print("ses: yeni gemini səsi yoxdur")
        return
    publish(d, have, other, born, short, read, gemini_ids, day, gemini_n, now, quota, old_rates(index, have, gemini_ids))
    print(f"ses: {made} gemini səsi")


def main(d):
    if os.environ.get("SES_GEMINI_ONLY") == "1":
        return gemini_only(d)
    now = datetime.datetime.now(datetime.timezone.utc)
    feed = json.loads(fetch(f"{SITE}data/news.json?t={int(now.timestamp())}", 30)).get("articles") or []
    if len(feed) < 50:
        print(f"ses: lent alınmadı ({len(feed)})")
        return
    feed = merged(feed, live_rows(now))
    have, other, index = {}, [], {}
    try:
        for line in git(d, "ls-tree", "HEAD").splitlines():
            meta, name = line.split("\t", 1)
            m = re.fullmatch(r"([0-9a-f]{16})\.mp3", name)
            if m:
                have[m.group(1)] = meta.split()[2]
            elif name == "index.json":
                index = json.loads(git(d, "cat-file", "blob", meta.split()[2]))
            else:
                other.append(line)  # .github/ (iş axınının özü), README
    except subprocess.CalledProcessError:
        pass
    born = dict(index.get("t") or {})
    short = set(index.get("q") or [])  # səsi mətnsiz (yalnız başlıq və xülasə ilə) yazılmış xəbərlər
    # səsi indiki oxunuş qaydaları ilə (az_text.for_voice, VOICE_RULES nəşri) yazılmış xəbərlər; nəşr dəyişibsə hamısı yenidən
    read = set(index.get("o") or []) if index.get("ov") == VOICE_RULES else set()
    gemini_ids = set(index.get("g") or [])
    day = baku_day(now)
    gemini_n = int(index.get("gn") or 0) if index.get("gd") == day else 0
    gemini_quota = day if index.get("gq") == day else ""
    quota_hit = False
    live = {a.get("id") for a in feed}
    dropped = 0
    for i in list(have):
        if i not in live and now.timestamp() - born.get(i, 0) > KEEP_H * 3600:
            del have[i]
            dropped += 1
    made = 0
    pub = {a.get("id"): (parse_time(a.get("publishedAt")) or now).timestamp() for a in feed}
    redo = (stale(have, born) | host_redo(have, born, feed) | marker_redo(have, born, feed) | say_redo(have, born, feed)
            | voice_redo(have, read))
    pending = old_rates(index, have, gemini_ids)
    redo.update(pending)
    hero = hero_ids(feed, now)
    gemini_used = 0
    feeds = {}

    def voice_one(a, body, path, upgrade=False):
        nonlocal gemini_n, gemini_used, gemini_quota, quota_hit
        text = spoken(a, body)
        want = (is_main(a, hero, now) and gemini_keys() and not gemini_quota
                and gemini_n < GEMINI_DAY and gemini_used < GEMINI_PER_RUN)
        if want:
            gemini_used += 1
            try:
                raw, mime = gemini_tts(text)
                gemini_mp3(raw, mime, path)
                gemini_n += 1
                gemini_ids.add(a["id"])
                print("ses: gemini", a["id"])
                return
            except Exception as e:
                print("ses: gemini", a["id"], type(e).__name__, str(e)[:80], "→ babək")
                if "429" in str(e):
                    gemini_quota = day
                    quota_hit = True
        if upgrade:
            return  # hazır Babək səsini yenidən sintez etmə
        asyncio.run(speak(text, path))
        gemini_ids.discard(a["id"])
        print("ses: babek", a["id"])

    with tempfile.TemporaryDirectory() as tmp:
        rows = pick(feed, set(have) - redo, now)
        fresh = [a for a in rows if a["id"] not in have]
        renew = renewals([a for a in rows if a["id"] in have], now)
        for a in fresh + renew:
            if made >= PER_RUN:
                break
            full = a["id"] not in have and len(have) >= MAX_FILES
            old = evict(have, live, pub, born, parse_time(a["publishedAt"]).timestamp()) if full else None
            if full and not old:
                continue
            body = source_text(a, feeds)
            if not body and a["id"] in pending and a["id"] not in short:
                continue  # tempi dəyişmək üçün hazır tam mətni qısaltma
            path = os.path.join(tmp, a["id"] + ".mp3")
            try:
                voice_one(a, body, path)
            except Exception as e:  # Edge xidməti cavab vermirsə bu dövrə dayanır
                print("ses:", a["id"], type(e).__name__, str(e)[:120])
                break
            if old:
                del have[old]
                dropped += 1
            have[a["id"]] = git(d, "hash-object", "-w", path)
            born[a["id"]] = int(now.timestamp())
            pending.pop(a["id"], None)
            (short.discard if body else short.add)(a["id"])
            (read.add if az_text else read.discard)(a["id"])
            made += 1
        # Əsas xəbərin köhnə Babək səsi Algieba-ya keçir: yeni xəbərlər birinci, gündəlik kvota qalır.
        if gemini_keys() and not gemini_quota and gemini_n < GEMINI_DAY and gemini_used < GEMINI_PER_RUN:
            upgrades = [a for a in feed if a.get("id") in have and a["id"] not in gemini_ids and is_main(a, hero, now)]
            for a in renewals(upgrades, now):
                if gemini_quota or gemini_used >= GEMINI_PER_RUN or gemini_n >= GEMINI_DAY:
                    break
                body = source_text(a, feeds)
                if not body and a["id"] not in short:
                    continue
                path = os.path.join(tmp, a["id"] + ".mp3")
                try:
                    voice_one(a, body, path, upgrade=True)
                except Exception as e:
                    print("ses:", a["id"], type(e).__name__, str(e)[:120])
                    break
                if a["id"] not in gemini_ids:
                    continue  # Gemini alınmadı, köhnə Babək qalır
                have[a["id"]] = git(d, "hash-object", "-w", path)
                born[a["id"]] = int(now.timestamp())
                (short.discard if body else short.add)(a["id"])
                (read.add if az_text else read.discard)(a["id"])
                made += 1
    if not made and not dropped and not quota_hit:
        print("ses: yeni səs yoxdur")
        return
    publish(d, have, other, born, short, read, gemini_ids, day, gemini_n, now, gemini_quota, pending)
    print(f"ses: {made} yeni səs, {dropped} köhnə silindi, cəmi {len(have)}")


if __name__ == "__main__":
    main(os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ".ses"))
