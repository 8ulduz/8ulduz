"""Video üçün birbaşa Azərbaycan lentlərinin bir oxunuşu. Saytın dövrəsini işə salmır."""
import concurrent.futures as futures
import contextlib
import datetime as dt
import importlib.util
import io
import json
import os
from pathlib import Path
import re
import ssl
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import zlib

START = time.monotonic()
ROOT = Path(__file__).resolve().parents[3]
TV = ROOT / ".github/video-yerli-tv.json"
MAX_BYTES = 2 * 1024 * 1024
MAX_ROWS = 6
TEZE_MAX_SAN = 10 * 60
CLOCK = re.compile(r"\d{1,2}:\d{2}")
VIDEO = re.compile(r"(?:^|[-_./])video(?:[-_./]|$)", re.I)
sys.path.insert(0, str(ROOT))
import content_policy

# Yalnız bu prosesin öz oxuyucusunda tarixsiz və saatsız kartların «indi»
# ilə doldurulmasına yol vermirik. Saytın updater modulunu dəyişmirik.
_spec = importlib.util.spec_from_file_location("_video_updater", ROOT / "updater.py")
U = importlib.util.module_from_spec(_spec)
with contextlib.redirect_stdout(io.StringIO()):
    _spec.loader.exec_module(U)
_az_date = U.parse_az_date


def strict_date(raw):
    text = U.norm_az(U._clean_text(raw))
    if not CLOCK.search(text):
        return ""
    if not re.search(r"\d{1,2}\.\d{1,2}\.20\d\d", text):
        month = re.search(r"\d{1,2}\s+([a-zəöüğışç]+)\s+20\d\d", text)
        if not month or month[1] not in U.AZ_MONTHS:
            return ""
    try:
        return _az_date(raw)
    except ValueError:
        return ""


U.parse_az_date = strict_date


def allowed(source, url):
    try:
        return (source in content_policy.AZ_SOURCES and url.startswith("https://")
                and content_policy.source_allowed(source, url)
                and urllib.parse.urlsplit(url).port in (None, 443))
    except ValueError:
        return False


def feed_key(url):
    # www.aznews.az və aznews.az eyni lentdir. video.azertag.az ayrıca qalır.
    # Yalnız müqayisə üçün, sorğu və məqalə ünvanına toxunmuruq.
    return urllib.parse.urlsplit(url)._replace(netloc=content_policy.host_of(url))


def feeds(skip):
    omit = set(skip)
    direct = {feed_key(row["lent"]) for row in json.loads(TV.read_text(encoding="utf-8"))["tv"]}
    return [row for row in U.AZ_FEEDS if row[0] not in omit and row[1] not in omit
            and allowed(*row[:2]) and feed_key(row[1]) not in direct]


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


# Hər keçid üçün ayrıca icazə yoxlaması. Nə brauzer kukisi, nə giriş
# məlumatı göndərilir. Şəbəkənin HTTPS proksisi və CA sertifikatı qüvvədədir.
OPENER = urllib.request.build_opener(
    urllib.request.HTTPSHandler(context=ssl.create_default_context()), NoRedirect())


def download(source, url, deadline):
    for hop in range(4):
        if not allowed(source, url):
            return "icaze", b""
        left = deadline - time.monotonic()
        if left <= 0:
            raise TimeoutError
        request = urllib.request.Request(url, headers={"User-Agent": U.UA, "Accept-Encoding": "gzip"})
        # Bu RSS-in 400 kartı açıldıqda 3,34 MB tutur.
        cap = 4 * 1024 * 1024 if source == "Zim.az" and url == "https://zim.az/rss.xml" else MAX_BYTES
        try:
            with OPENER.open(request, timeout=left) as response:
                body = response.read(cap + 1)
                if len(body) > cap:
                    return "format", b""
                if response.headers.get("Content-Encoding", "").lower() == "gzip":
                    stream = zlib.decompressobj(16 + zlib.MAX_WBITS)
                    body = stream.decompress(body, cap + 1)
                    if len(body) > cap or not stream.eof:
                        return "format", b""
                return "ok", body
        except urllib.error.HTTPError as exc:
            with exc:
                if exc.code in (301, 302, 303, 307, 308) and hop < 3 and exc.headers.get("Location"):
                    url = urllib.parse.urljoin(url, exc.headers["Location"])
                    continue
                return {401: "icaze", 403: "icaze", 429: "limit"}.get(exc.code, "xeta"), b""


def parse(row, raw, now):
    source, url, *hint = row
    parser = U.PAGE_PARSERS.get(url)
    if parser:
        items = parser(raw.decode("utf-8", "replace"))
        # Culfa yalnız gün, Yeni Azərbaycan şəklin hazırlanma vaxtını göstərir.
        if parser in (U.parse_culfa, U.parse_yeniazerbaycan):
            return ("ok" if items else "format"), []
    else:
        if b"<!ENTITY" in raw.upper():
            return "format", []
        # Atom «updated» düzəliş vaxtıdır. Onu «published» əvəzi qəbul etmə.
        raw = re.sub(rb"(<\/?(?:[\w.-]+:)?)updated(?=[\s/>])", rb"\1ignored_updated", raw)
        items = U.parse_feed(raw)
    if not items or U.bulk_dated(items):
        return "format", []

    first = {}
    for item in items:
        link = U.fix_source_link(item["link"])
        if len(link) > 2048 or not allowed(source, link) or U.is_junk(link):
            continue
        path = urllib.parse.urlsplit(link).path
        if link == url or path.strip("/").lower() in {"", "rss", "feed", "az", "xeber", "news"}:
            continue
        pub = item.get("pubDate") or ""
        if content_policy.host_of(link) == "azerbaijan-news.az":
            pub = U.fixed_source_date(link, now)
        if not CLOCK.search(pub):
            continue
        date = U._pub_dt(U.fix_feed_date(source, pub))
        if date is None or date > now:
            continue
        # Eyni məqalənin əvvəlki dərci pəncərədən kənarda olsa da nəzərə alınır.
        key = U.story_key(link) or link
        video = U.is_video(item) or bool(VIDEO.search(urllib.parse.unquote(path))) or "görüntü" in U.norm_az(item["title"])
        if key in first:
            old_date, old_item = first[key]
            video = video or old_item["video"]
            if old_date <= date:
                old_item["video"] = video
                continue
        first[key] = (date, dict(item, link=link, video=video))

    articles = []
    for date, item in sorted(first.values(), key=lambda pair: (pair[1]["video"], pair[0]), reverse=True):
        if (now - date).total_seconds() > TEZE_MAX_SAN or U.is_negative_about_leadership(item["title"], item["description"], source):
            continue
        article = U.make_article(item, source, "az", *hint)
        if article["lang"] != "az" or article["category"] == "dunya" or not 8 <= len(article["title"]) <= 500:
            continue
        article["publishedAt"] = date.astimezone(dt.timezone.utc).isoformat().replace("+00:00", "Z")
        projected = {k: article[k] for k in ("id", "source", "sourceUrl", "title", "summary",
                                              "lang", "category", "publishedAt", "video")}
        articles.extend(content_policy.enforce([projected])[0])
        if len(articles) == MAX_ROWS:
            break
    return "ok", articles


def scan(row, now, deadline):
    started = time.monotonic()
    articles = []
    try:
        status, raw = download(row[0], row[1], deadline)
        sampled = time.monotonic()
        if sampled > deadline:
            raise TimeoutError
        if status == "ok":
            # Oxunuş ərzində çıxan xəbər növbəti dövrəyə qalmasın. Dərc
            # tarixi həmişə mənbənindir, cavab vaxtı yalnız yaşını ölçür.
            status, articles = parse(row, raw, now + dt.timedelta(seconds=sampled - START))
    except TimeoutError:
        status = "vaxt"
    except urllib.error.URLError as exc:
        status = "vaxt" if isinstance(exc.reason, TimeoutError) else "xeta"
    except (ValueError, UnicodeError, zlib.error, OverflowError):
        status = "format"
    except Exception:
        status = "xeta"
    return {"ad": row[0], "hal": status, "ms": round(1000 * (time.monotonic() - started)), "meqaleler": articles}


def main(options):
    now = dt.datetime.fromtimestamp(options["now"] / 1000, dt.timezone.utc)
    all_rows = feeds([])
    skip = set(options.get("skip", []))
    rows = [(i, row) for i, row in enumerate(all_rows) if row[0] not in skip and row[1] not in skip]
    if not rows:
        return
    # Eyni saniyədə onlarla TLS bağlantısı açılmasın. Hər mənbənin
    # yeri sabitdir. Fasilə və gecikmə digər ünvanın yerini dəyişmir.
    gate = threading.Event()
    pool = futures.ThreadPoolExecutor(max_workers=len(rows))
    pending = {}
    deadline = START + 19.5

    def read(index, row):
        gate.wait()
        slot = dispatch + index * min(0.13, 9 / len(all_rows))
        time.sleep(max(0, slot - time.monotonic()))
        return scan(row, now, min(deadline, slot + 9))

    def emit(record):
        print(json.dumps(record, ensure_ascii=False, separators=(",", ":")), flush=True)

    try:
        for index, row in rows:
            pending[pool.submit(read, index, row)] = row
        dispatch = time.monotonic()
        gate.set()
        try:
            for done in futures.as_completed(pending, timeout=max(0, deadline - time.monotonic())):
                pending.pop(done)
                emit(done.result())
        except futures.TimeoutError:
            for row in pending.values():
                emit({"ad": row[0], "hal": "vaxt", "ms": round(1000 * (deadline - dispatch)), "meqaleler": []})
    finally:
        gate.set()
        pool.shutdown(wait=False, cancel_futures=True)


if __name__ == "__main__":
    main(json.load(sys.stdin))
    # Yavaş DNS/TLS işçisi növbəti 30 saniyəlik oxunuşu gecikdirməsin.
    os._exit(0)
