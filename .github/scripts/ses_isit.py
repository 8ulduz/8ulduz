#!/usr/bin/env python3
"""Yeni Azərbaycan xəbərinin səsini dərhal isidir. Xəbər dövrəsini gözlətmir.

latest.json yazılandan sonra pipeline bunu arxa planda çağırır. Hər yeni AZ xəbər üçün
dinlə serverinə Origin ilə sorğu gedir: server mətni özü alır, Babək səsini axıdır və
hazır mp3-ü keşləyir. Xəta və vaxt həddi udulur.

Cloudflare Python-urllib imzasını 1010 ilə kəsir. Sorğu öz adı ilə gedir, cavab
sona qədər oxunur ki, işçi keşi tam yazsın. Eyni dövrədəki yeni xəbərlər birlikdə isinir.
"""
import concurrent.futures
import json
import sys
import urllib.parse
import urllib.request

SERVER = "https://dinle.v-z-muradov.workers.dev/ses"
ORIGIN = "https://8ulduz.az"
# Cloudflare brauzer yoxlaması Python-urllib-i buraxmır; bu ad canlıda 200 alır.
UA = "8ulduz-ses-isit"
LIMIT = 8
TIMEOUT = 20


def _fetch(url, opener):
    req = urllib.request.Request(
        url,
        headers={"Origin": ORIGIN, "Referer": ORIGIN + "/", "User-Agent": UA},
    )
    with opener(req, timeout=TIMEOUT) as r:
        while r.read(65536):
            pass


def warm(latest_path, seen_path, opener=urllib.request.urlopen):
    try:
        with open(latest_path, encoding="utf-8") as fh:
            feed = json.load(fh)
    except Exception:
        return 0
    try:
        with open(seen_path, encoding="utf-8") as fh:
            seen = set(json.load(fh))
    except Exception:
        seen = set()
    jobs = []
    for a in feed.get("articles") or []:
        if len(jobs) >= LIMIT:
            break
        aid, url = a.get("id") or "", a.get("sourceUrl") or ""
        if (a.get("lang") or "az") != "az" or aid in seen or not url.startswith("https://"):
            continue
        q = urllib.parse.urlencode({"u": url, "id": aid, "t": a.get("title") or "", "s": a.get("source") or ""})
        jobs.append((aid, SERVER + "?" + q))
    made = 0
    if jobs:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(jobs)) as pool:
            futs = {pool.submit(_fetch, url, opener): aid for aid, url in jobs}
            for fut in concurrent.futures.as_completed(futs):
                aid = futs[fut]
                try:
                    fut.result()
                except Exception:
                    continue
                seen.add(aid)
                made += 1
    try:
        with open(seen_path, "w", encoding="utf-8") as fh:
            json.dump(sorted(seen)[-4000:], fh)
    except Exception:
        pass
    return made


if __name__ == "__main__":
    warm(sys.argv[1], sys.argv[2])
