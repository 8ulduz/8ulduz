"""Redaksiya qərarlarını arxa planda alır. Xəbərin sürətli dövrəsi şəbəkə gözləmir."""
import base64
import json
import os
import pathlib
import re
import sys
import time
import urllib.error
import urllib.request

# Şərti sorğu (kod auditi 2026-11-29). Fayl 15 saniyədən bir soruşulur: saatda 240 sorğu, iş açarının saatlıq həddi isə 1000-dir
# (növbə dəyişməsi, tıxac/arxiv/video döngüləri də eyni açarla soruşur). Dəyişməmiş fayla GitHub 304 qaytarır və belə cavab həddə
# sayılmır; qərar əvvəlki kimi 15 saniyəyə çatır. ETag yalnız siyahı oxunub yoxlanandan sonra yadda saxlanır (proses boyu).
_ETAG = {}


def validate(records):
    if not isinstance(records, dict):
        raise ValueError("invalid removal list")
    for key, row in records.items():
        if not isinstance(key, str) or not isinstance(row, dict):
            raise ValueError("invalid removal")
        for name in ("urls", "ids", "keys"):
            if not isinstance(row.get(name, []), list) or not all(isinstance(s, str) for s in row.get(name, [])):
                raise ValueError("invalid removal fields")
        if not row.get("urls") or not all(u.startswith("https://") for u in row["urls"]):
            raise ValueError("invalid removal URLs")
    return records


def sync_once(root, repo, token, opener=urllib.request.urlopen):
    if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repo):
        raise ValueError("invalid repository")
    dest = pathlib.Path(root) / ".cache" / "editorial-removals.json"
    headers = {"Accept": "application/vnd.github+json", "Authorization": f"Bearer {token}",
               "User-Agent": "8ulduz-editorial-sync", "X-GitHub-Api-Version": "2022-11-28"}
    if _ETAG.get(repo) and dest.exists():
        headers["If-None-Match"] = _ETAG[repo]
    request = urllib.request.Request(f"https://api.github.com/repos/{repo}/contents/assets/content-policy.js?ref=main", headers=headers)
    try:
        with opener(request, timeout=10) as response:
            data = json.load(response)
            tag = response.headers.get("ETag") if getattr(response, "headers", None) is not None else None
    except urllib.error.HTTPError as error:
        if error.code == 304:   # fayl dəyişməyib: son siyahı yerindədir
            return False
        raise
    if data.get("encoding") != "base64":
        raise ValueError("invalid policy response")
    text = base64.b64decode(data["content"], validate=False).decode("utf-8")
    policy = json.loads(text[text.index("{"):text.rindex("}") + 1])
    records = validate(policy.get("removedArticles", {}))
    # Siyahı əlavə olunur: köhnə cavab və ya boş siyahı silinmiş xəbəri geri gətirməsin.
    try:
        previous = validate(json.loads(dest.read_text(encoding="utf-8")))
    except (OSError, ValueError, TypeError):
        previous = {}
    for key, row in records.items():
        old = previous.get(key, {})
        merged = {**old, **row}
        for field in ("urls", "ids", "keys"):
            merged[field] = list(dict.fromkeys([*old.get(field, []), *row.get(field, [])]))
        previous[key] = merged
    records = previous
    encoded = json.dumps(records, ensure_ascii=False, separators=(",", ":"))
    if dest.exists() and dest.read_text(encoding="utf-8") == encoded:
        _ETAG[repo] = tag
        return False
    dest.parent.mkdir(parents=True, exist_ok=True)
    temp = dest.with_suffix(".tmp")
    temp.write_text(encoded, encoding="utf-8")
    os.replace(temp, dest)
    _ETAG[repo] = tag   # yalnız siyahı yazılandan sonra: yazı alınmasa növbəti sorğu yenə tam cavab alır
    return True


def main():
    root = os.environ.get("UPDATER_ROOT", ".")
    repo = os.environ.get("GITHUB_REPOSITORY", "8ulduz/8ulduz")
    token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    if not token:
        print("Redaksiya sinxronu: giriş açarı yoxdur", flush=True)
        return 1
    while True:
        try:
            if sync_once(root, repo, token):
                print("Redaksiya silinmə siyahısı yeniləndi", flush=True)
        except Exception as error:
            # Sorğunun/istifadəçinin açarı və cavab mətni loqa çıxmır; son sağlam siyahı qalır.
            print("Redaksiya sinxronu alınmadı:", type(error).__name__, flush=True)
        if "--watch" not in sys.argv:
            return 0
        time.sleep(15)


if __name__ == "__main__":
    raise SystemExit(main())
