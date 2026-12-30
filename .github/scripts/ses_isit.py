#!/usr/bin/env python3
"""Yeni Azərbaycan xəbərinin səsini dərhal isidir. Xəbər dövrəsini gözlətmir.

latest.json yazılandan sonra pipeline bunu arxa planda çağırır. Hər yeni AZ xəbər üçün
dinlə serverinə Origin ilə sorğu gedir: server mətni özü alır, Babək səsini axıdır və
hazır mp3-ü keşləyir. Xəta və vaxt həddi udulur.
"""
import json
import sys
import urllib.parse
import urllib.request

SERVER = "https://dinle.v-z-muradov.workers.dev/ses"
ORIGIN = "https://8ulduz.az"
LIMIT = 4
TIMEOUT = 20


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
    made = 0
    for a in feed.get("articles") or []:
        if made >= LIMIT:
            break
        aid, url = a.get("id") or "", a.get("sourceUrl") or ""
        if (a.get("lang") or "az") != "az" or aid in seen or not url.startswith("https://"):
            continue
        q = urllib.parse.urlencode({"u": url, "id": aid, "t": a.get("title") or "", "s": a.get("source") or ""})
        req = urllib.request.Request(SERVER + "?" + q, headers={"Origin": ORIGIN, "Referer": ORIGIN + "/"})
        try:
            with opener(req, timeout=TIMEOUT) as r:
                r.read(64)
        except Exception:
            pass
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
