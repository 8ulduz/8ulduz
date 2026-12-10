#!/usr/bin/env python3
"""Şəkil zavodu (sahib 2026-12-10: «bizdə saytı açanda, yeniləyəndə, son xəbər gələndə şəkil ani olmur … peşəkar proqramçı kimi yol tap»).

Ölçü (2026-12-10, canlı lentin son 36 şəkli): img.8ulduz.az Worker-i 33-nə 403 qaytarırdı — wsrv.nl Worker-in (Cloudflare-in ortaq çıxış
IP-ləri, başqa Worker-lərlə bölüşülür) sorğusunu bloklayır (wsrv.nl FAQ: keşsiz sorğuda IP başına 10 dəqiqədə 2 500, sonra 1 saat blok), xəbər
saytlarının çoxu da Worker-ə orijinalı vermir. Eyni şəkil GitHub-dan (və oxucunun telefonundan) problemsiz gəlir. Oxucu nəticədə Worker → wsrv.nl →
orijinal zəncirini gözləyirdi, sonda isə kiçildilməmiş tam şəkli yükləyirdi.

Həll: şəkli özümüz kiçildirik, oxucudan əvvəl. Bu skript isitmə döngüsündə (pipeline.sh isit_loop) lentin şəkillərini GitHub-dan yükləyir,
saytın istədiyi endə WebP q=70-ə kiçildir (böyütmədən — wsrv.nl-in «we»-si kimi) və Worker-in R2 açarı ilə (v1/<sha256(sorğu)>, worker.js r2Key)
`8ulduz-sekil` anbarına yazır. Worker-ə dəyişiklik lazım deyil: onun 2-ci addımı (R2) şəkli tapır, wsrv.nl-ə getmir.

- Hansı şəkillər: canlı lentin (latest.json) və ilk ekranın (first.json) hamısı 360-da (kart), ilk ekranın slaydları 640 və 480-də, Zuğulba
  kartları 168-də, tam lentin (news.json) ən təzə NEWS_MAX xəbəri 360-da. Ünvan saytınkı kimidir (app.js sized: svg/gif və PROXY_SKIP yox).
- Bir dövrədə ən çox MAX_PER_RUN şəkil, TOTAL_S saniyə, PARALLEL axın. Hazır şəkil (R2-də var) yaddaş faylına düşür, təkrar yoxlanmır.
- R2 açarları (R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY — veb-video ilə eyni) yoxdursa və ya açarın bu anbara icazəsi yoxdursa (403)
  skript heç nə etmir və bunu bir dəfə yazır (403-dən sonra NO_ACCESS_H saat soruşmur). Pillow yoxdursa da heç nə etmir.
- QIRMIZI XƏTT 1: ayrı prosesdir, xəbər dövrəsi gözləmir. Mətn yazmır, lentə toxunmur — yalnız şəkil faylı.
İşlətmə: python3 sekil_zavod.py <data qovluğu> <yaddaş faylı>
"""
import concurrent.futures, datetime, hashlib, hmac, io, json, os, pathlib, re, sys, time, urllib.error, urllib.parse, urllib.request

BUCKET = os.environ.get("IMG_BUCKET") or "8ulduz-sekil"
KEEP = "public, max-age=31536000, immutable"          # worker.js KEEP
WIDTHS = {36, 40, 48, 96, 112, 168, 360, 480, 640, 720, 960}  # worker.js WIDTHS
MAX_BYTES = 2_000_000                                  # worker.js MAX_BYTES (kiçildilmiş nüsxə)
ORIG_MAX = 12_000_000
PROXY_SKIP = re.compile(r"(?:^|\.)(?:metbuat\.az|goygol-ih\.gov\.az|sporx\.com)$", re.I)   # app.js PROXY_SKIP
NEWS_MAX, MAX_PER_RUN, PARALLEL, TOTAL_S, ASK_S = 300, 40, 4, 40, 12
MEMORY_H, MISS_H, NO_ACCESS_H = 72, 6, 1
UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36"


def js_encode(s):
    """JavaScript encodeURIComponent (worker.js canonical sorğusu onunla qurulur)."""
    return urllib.parse.quote(s, safe="-_.!~*'()")


def query(src, w):
    return f"url={js_encode(src)}&w={w}&we&output=webp&q=70"


def r2_key(src, w):
    return "v1/" + hashlib.sha256(query(src, w).encode("utf-8")).hexdigest()


def proxied(src):
    """Sayt bu şəkli kiçildilmiş istəyirmi (app.js sized)."""
    try:
        u = urllib.parse.urlsplit(src)
    except ValueError:
        return False
    host = u.hostname or ""
    return u.scheme in ("http", "https") and bool(host) and not PROXY_SKIP.search(host) and not re.search(r"\.(?:svg|gif)(?:[?#]|$)", src, re.I) \
        and host not in ("img.8ulduz.az", "wsrv.nl")


def targets(data_dir):
    """[(src, en)] — saytın istəyəcəyi ünvanlar, vaciblik sırası ilə (ilk ekran, canlı lent, tam lent)."""
    def rows(name):
        try:
            doc = json.loads((data_dir / name).read_text(encoding="utf-8"))
        except Exception:
            return []
        arts = doc.get("articles") if isinstance(doc, dict) else doc
        return [a for a in arts or [] if isinstance(a, dict)]
    out, seen = [], set()
    def add(src, w):
        if src and w in WIDTHS and proxied(src) and (src, w) not in seen:
            seen.add((src, w))
            out.append((src, w))
    first = rows("first.json")
    heroes = [a for a in first if a.get("imageUrl")][:6]
    for i, a in enumerate(heroes):
        add(a["imageUrl"], 640)
        if i:
            add(a["imageUrl"], 480)
    for a in first + rows("latest.json"):
        add(a.get("imageUrl"), 360)
        if a.get("category") == "prezident":
            add(a.get("imageUrl"), 168)
    news = sorted(rows("news.json"), key=lambda a: a.get("publishedAt") or "", reverse=True)[:NEWS_MAX]
    for a in news:
        add(a.get("imageUrl"), 360)
    return out


# ------------------------------------------------------------------ R2 (S3 API, SigV4 — veb-video.cjs sign ilə eyni)
def r2_config(env=os.environ):
    key, secret = env.get("R2_ACCESS_KEY_ID", "").strip(), env.get("R2_SECRET_ACCESS_KEY", "").strip()
    endpoint = env.get("R2_ENDPOINT", "").strip() or (f"https://{env['R2_ACCOUNT_ID'].strip()}.r2.cloudflarestorage.com" if env.get("R2_ACCOUNT_ID") else "")
    if not (key and secret and re.fullmatch(r"https://[\w.-]+\.r2\.cloudflarestorage\.com", endpoint)):
        return None
    return {"key": key, "secret": secret, "endpoint": endpoint}


def _sign(cfg, method, path, headers, payload_hash, now=None):
    now = now or datetime.datetime.now(datetime.timezone.utc)
    amz, day = now.strftime("%Y%m%dT%H%M%SZ"), now.strftime("%Y%m%d")
    host = urllib.parse.urlsplit(cfg["endpoint"]).hostname
    h = {**{k.lower(): v for k, v in headers.items()}, "host": host, "x-amz-date": amz, "x-amz-content-sha256": payload_hash}
    signed = ";".join(sorted(h))
    canon = "\n".join([method, path, "", "".join(f"{k}:{str(h[k]).strip()}\n" for k in sorted(h)), signed, payload_hash])
    scope = f"{day}/auto/s3/aws4_request"
    sts = "\n".join(["AWS4-HMAC-SHA256", amz, scope, hashlib.sha256(canon.encode()).hexdigest()])
    k = ("AWS4" + cfg["secret"]).encode()
    for part in (day, "auto", "s3", "aws4_request"):
        k = hmac.new(k, part.encode(), hashlib.sha256).digest()
    sig = hmac.new(k, sts.encode(), hashlib.sha256).hexdigest()
    h["authorization"] = f"AWS4-HMAC-SHA256 Credential={cfg['key']}/{scope}, SignedHeaders={signed}, Signature={sig}"
    h.pop("host")
    return h


def r2(cfg, method, key, body=b"", headers=None, opener=urllib.request.urlopen):
    path = "/" + BUCKET + "/" + "/".join(urllib.parse.quote(p, safe="") for p in key.split("/"))
    h = _sign(cfg, method, path, headers or {}, hashlib.sha256(body).hexdigest())
    req = urllib.request.Request(cfg["endpoint"] + path, data=body if method == "PUT" else None, method=method, headers=h)
    try:
        with opener(req, timeout=ASK_S) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code


# ------------------------------------------------------------------ şəkil
def fetch_original(src, opener=urllib.request.urlopen):
    req = urllib.request.Request(src, headers={"User-Agent": UA, "Accept": "image/avif,image/webp,image/apng,image/*;q=0.8"})
    with opener(req, timeout=ASK_S) as r:
        ctype = (r.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        if not ctype.startswith("image/") or ctype == "image/svg+xml":
            raise ValueError("şəkil deyil: " + ctype)
        data = r.read(ORIG_MAX + 1)
    if len(data) > ORIG_MAX:
        raise ValueError("çox böyükdür")
    return data


def to_webp(data, width):
    """wsrv.nl ?w=<en>&we&output=webp&q=70 kimi: en <en>-ə endirilir (böyüdülmür), nisbət qalır, WebP q=70."""
    from PIL import Image, ImageOps
    im = Image.open(io.BytesIO(data))
    im.seek(0)
    im = ImageOps.exif_transpose(im)
    if im.mode not in ("RGB", "RGBA"):
        im = im.convert("RGBA" if "A" in im.getbands() or im.mode == "P" else "RGB")
    if im.width > width:
        im = im.resize((width, max(1, round(im.height * width / im.width))), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=70, method=4)
    return buf.getvalue()


def make(cfg, src, w, opener=urllib.request.urlopen):
    """«var» (R2-də idi), «yazıldı», «yox:<səbəb>» və ya «icazə yoxdur»."""
    key = r2_key(src, w)
    st = r2(cfg, "HEAD", key, opener=opener)
    if st == 200:
        return "var"
    if st in (401, 403):
        return "icazə yoxdur"
    try:
        body = to_webp(fetch_original(src, opener), w)
    except Exception as e:
        return "yox:" + type(e).__name__
    if len(body) > MAX_BYTES:
        return "yox:böyük"
    st = r2(cfg, "PUT", key, body, {"Content-Type": "image/webp", "Cache-Control": KEEP}, opener=opener)
    return "yazıldı" if st == 200 else ("icazə yoxdur" if st in (401, 403) else f"yox:r2 {st}")


def run(data_dir, memory_path, cfg=None, opener=urllib.request.urlopen, now=None):
    cfg = cfg or r2_config()
    if not cfg:
        return {"skipped": "açar"}
    try:
        import PIL  # noqa: F401
    except ImportError:
        print("şəkil zavodu: Pillow yoxdur — ötürülür")
        return {"skipped": "pillow"}
    now = now or time.time()
    try:
        mem = json.loads(pathlib.Path(memory_path).read_text(encoding="utf-8"))
        mem = mem if isinstance(mem, dict) else {}
    except Exception:
        mem = {}
    if mem.get("_no_access", 0) > now:
        return {"skipped": "icazə"}
    done = {k: t for k, t in (mem.get("done") or {}).items() if now - t < MEMORY_H * 3600}
    miss = {k: t for k, t in (mem.get("miss") or {}).items() if now - t < MISS_H * 3600}
    todo = [(s, w) for s, w in targets(pathlib.Path(data_dir)) if r2_key(s, w) not in done and r2_key(s, w) not in miss][:MAX_PER_RUN]
    stats, started = {}, time.monotonic()
    with concurrent.futures.ThreadPoolExecutor(PARALLEL) as pool:
        futs = {pool.submit(make, cfg, s, w, opener): (s, w) for s, w in todo}
        for f in concurrent.futures.as_completed(futs):
            s, w = futs[f]
            try:
                res = f.result(timeout=max(1, TOTAL_S - (time.monotonic() - started)))
            except Exception as e:
                res = "yox:" + type(e).__name__
            stats[res.split(":")[0]] = stats.get(res.split(":")[0], 0) + 1
            key = r2_key(s, w)
            if res in ("var", "yazıldı"):
                done[key] = now
            elif res == "icazə yoxdur":
                mem["_no_access"] = now + NO_ACCESS_H * 3600
            else:
                miss[key] = now
    if stats.get("icazə yoxdur"):
        print(f"::warning::şəkil zavodu: R2 açarının «{BUCKET}» anbarına icazəsi yoxdur (403) — Cloudflare → R2 → Manage API tokens-da açara bu anbarı əlavə edin (docs/img-worker.md «Şəkil zavodu»)")
    mem.update(done=done, miss=miss)
    try:
        pathlib.Path(memory_path).write_text(json.dumps(mem), encoding="utf-8")
    except OSError:
        pass
    if todo:
        print("şəkil zavodu:", ", ".join(f"{k} {v}" for k, v in sorted(stats.items())), f"({len(todo)} şəkil, {time.monotonic() - started:.1f} s)")
    return stats


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit("işlətmə: sekil_zavod.py <data qovluğu> <yaddaş faylı>")
    run(pathlib.Path(sys.argv[1]), sys.argv[2])
