"""Canlı oyun mənbələrinin sınağı (sahib 2026-12-10: «pulsuz 100 mənbə var, sən 5-6-sına baxıb qərar verirsən»).

GitHub serverindən hər namizədə bir neçə sorğu göndərir və cədvəl yazır: cavab kodu, vaxt, ölçü, canlı oyun sayı, hadisə
(qol, kart, dəqiqə) sahələrinin olub-olmadığı. ESPN dərsi: mənbə başqa yerdən işləyir, GitHub-dan 403 verir. Ona görə sınaq
məhz buradan gedir. Sayta heç nə yazmır. Xam cavablar (ilk 200 KB) artefakta düşür, qərar onlara baxılaraq verilir.
Açarlı mənbələr açar varsa sınanır (dəyəri loga düşmür). Bloku keçmirik: 403/401 olduğu kimi yazılır.
"""
import datetime
import json
import os
import pathlib
import re
import sys
import time
import urllib.error
import urllib.request

OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "sinaq")
OUT.mkdir(parents=True, exist_ok=True)
UA = "8ulduz.az/1.0 (+https://8ulduz.az) canli-menbe-sinagi"
TODAY = datetime.datetime.now(datetime.timezone.utc)
D8 = TODAY.strftime("%Y%m%d")
D10 = TODAY.strftime("%Y-%m-%d")
EVENT_WORDS = re.compile(r'"(?:goals?|scorer|goalGetterName|incidents?|events?|keyEvents|details|timeline|cards?|yellowCards?|redCards?|bookings?|'
                         r'strHomeGoalDetails|strProgress|elapsed|minute|matchMinute|displayClock|clock)"', re.I)
LIVE_WORDS = re.compile(r'"(?:IN_PLAY|LIVE|1H|2H|HT|inprogress|in_progress|STATUS_FIRST_HALF|STATUS_SECOND_HALF|STATUS_HALFTIME|live)"', re.I)

FD = os.environ.get("FOOTBALL_DATA_KEY", "").strip()
AF = os.environ.get("API_FOOTBALL_KEY", "").strip()

# (ad, ünvan, başlıqlar, qeyd)
CANDIDATES = [
    ("SportScore: matçlar", "https://sportscore.com/api/widget/matches/?sport=football&limit=50", {}, "açarsız, IP-yə gündə ~10 000; şərt: «Powered by SportScore» keçidi"),
    ("SportScore: OpenAPI", "https://sportscore.com/developers/openapi.yaml", {}, "sənəd"),
    ("SportScore: şərtlər", "https://sportscore.com/developers/terms/", {}, "lisenziya"),
    ("ESPN", "https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/scoreboard", {"Accept-Encoding": "identity"}, "2026-10-27-dən 403 idi"),
    ("TheSportsDB livescore (123)", "https://www.thesportsdb.com/api/v1/json/123/livescore.php?s=Soccer", {}, "işlədirik"),
    ("TheSportsDB eventsday (123)", f"https://www.thesportsdb.com/api/v1/json/123/eventsday.php?d={D10}&s=Soccer", {}, "goal details sahələri"),
    ("OpenLigaDB ÇL", "https://api.openligadb.de/getmatchdata/ucl", {}, "işlədirik: qollar"),
    ("worldcup26.ir meta", "https://worldcup26.ir/get/soccer/meta", {}, "açarsız (açıq mənbəli layihə)"),
    ("worldcup26.ir PL", f"https://worldcup26.ir/get/soccer/eng.1/scoreboard?dates={D8}", {}, ""),
    ("UEFA livescore", "https://match.uefa.com/v5/livescore", {}, "updater.uefa_live_rows"),
    ("UEFA match API", "https://match.uefa.com/v5/matches?competitionId=1&limit=20&offset=0&order=DESC", {}, "uefa.com-un öz API-si (sənədsiz)"),
    ("Premyer Liqa pulselive", "https://footballapi.pulselive.com/football/fixtures?comps=1&page=0&pageSize=20&sort=desc&statuses=L,C",
     {"Origin": "https://www.premierleague.com", "Referer": "https://www.premierleague.com/"}, "premierleague.com-un öz API-si (sənədsiz)"),
    ("Sofascore", "https://api.sofascore.com/api/v1/sport/football/events/live", {}, "sənədsiz, şərtlər yoxlanmalı"),
    ("FotMob", f"https://www.fotmob.com/api/matches?date={D8}", {}, "sənədsiz, şərtlər yoxlanmalı"),
    ("LiveScore.com", "https://prod-public-api.livescore.com/v1/api/app/live/soccer/0?locale=en", {}, "sənədsiz, şərtlər yoxlanmalı"),
    ("BBC Sport", f"https://web-cdn.api.bbci.co.uk/wc-poll-data/container/sport-data-scores-fixtures?selectedEndDate={D10}&selectedStartDate={D10}"
     f"&todayDate={D10}&urn=urn%3Abbc%3Asportsdata%3Afootball%3Atournament-collection%3Acollated", {}, "sənədsiz"),
    ("Club Elo", f"http://api.clubelo.com/Fixtures", {}, "canlı deyil, nəzarət üçün"),
]
if FD:
    CANDIDATES.append(("football-data.org (açar)", "https://api.football-data.org/v4/matches", {"X-Auth-Token": FD}, "işlədirik"))
if AF:
    CANDIDATES.append(("API-Football /status (açar, sorğu sayılmır)", "https://v3.football.api-sports.io/status", {"x-apisports-key": AF}, "işlədirik"))


def safe_name(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:50]


def probe(name, url, headers):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json, */*;q=0.5", **headers})
    started = time.monotonic()
    code, body, err = 0, b"", ""
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            code, body = r.status, r.read(5_000_000)
    except urllib.error.HTTPError as e:
        code, body = e.code, e.read(20_000)
    except Exception as e:
        err = type(e).__name__ + ": " + str(e)[:80]
    ms = int((time.monotonic() - started) * 1000)
    text = body.decode("utf-8", "replace")
    safe = safe_name(name)
    (OUT / f"{safe}.txt").write_text(text[:200_000], encoding="utf-8")
    return {"name": name, "url": re.sub(r"(token|key)=[^&]+", r"\1=***", url), "code": code, "ms": ms, "bytes": len(body), "err": err,
            "events": sorted({m.group(0).strip('"').lower() for m in EVENT_WORDS.finditer(text)})[:8],
            "live": len(LIVE_WORDS.findall(text)), "file": f"{safe}.txt"}


def sportscore_detail(rows):
    """İlk matçın səhifəsi (hadisələr burada olmalıdır): siyahının cavabından slug götürülür."""
    try:
        data = json.loads((OUT / f"{safe_name('SportScore: matçlar')}.txt").read_text(encoding="utf-8"))
    except Exception:
        return
    items = data if isinstance(data, list) else next((v for v in data.values() if isinstance(v, list)), []) if isinstance(data, dict) else []
    for item in items[:3]:
        slug = isinstance(item, dict) and (item.get("slug") or item.get("id"))
        if slug:
            rows.append(probe(f"SportScore: matç {slug}"[:60], f"https://sportscore.com/api/widget/match/?sport=football&slug={slug}", {}))
            rows.append(probe(f"SportScore: tracker {slug}"[:60], f"https://sportscore.com/api/widget/tracker/?sport=football&id={item.get('id', slug)}", {}))
            time.sleep(1)


def followups(rows):
    """Oyunun hadisə sorğuları (sarı kartlar): UEFA və LiveScore-un gedən ilk 3 oyunu. updater.uefa_match_events və
    updater.ls_incident_events bu cavablarla yoxlanır."""
    try:
        uefa = json.loads((OUT / f"{safe_name('UEFA livescore')}.txt").read_text(encoding="utf-8"))
    except Exception:
        uefa = []
    for m in [x for x in uefa if isinstance(x, dict) and x.get("status") in ("LIVE", "FINISHED")][:3]:
        rows.append(probe(f"UEFA hadisələr {m.get('id')}", f"https://match.uefa.com/v5/matches/{m.get('id')}/events?filter=LINEUP&order=ASC&limit=100&offset=0", {}))
        time.sleep(1)
    try:
        ls = json.loads((OUT / f"{safe_name('LiveScore.com')}.txt").read_text(encoding="utf-8"))
    except Exception:
        ls = {}
    eids = [e.get("Eid") for st in ls.get("Stages") or [] for e in st.get("Events") or []][:3]
    for eid in eids:
        rows.append(probe(f"LiveScore hadisələr {eid}", f"https://prod-public-api.livescore.com/v1/api/app/incidents/soccer/{eid}?locale=en", {}))
        rows.append(probe(f"LiveScore tablo {eid}", f"https://prod-public-api.livescore.com/v1/api/app/scoreboard/soccer/{eid}?locale=en", {}))
        time.sleep(1)


def main():
    rows = []
    for name, url, headers, note in CANDIDATES:
        row = probe(name, url, headers)
        row["note"] = note
        rows.append(row)
        print(f"{row['code']:>3} {row['ms']:>5} ms {row['bytes']:>8} B  {name}  {row['err']}")
        time.sleep(1)
    sportscore_detail(rows)
    followups(rows)
    (OUT / "netice.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
    lines = ["| Mənbə | Kod | ms | Ölçü | Canlı işarəsi | Hadisə sahələri | Qeyd |", "|---|---|---|---|---|---|---|"]
    for r in rows:
        lines.append(f"| {r['name']} | {r['code'] or r['err'][:40]} | {r['ms']} | {r['bytes']} | {r['live']} | {', '.join(r['events'])} | {r.get('note', '')} |")
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            f.write("## Canlı mənbə sınağı (GitHub serverindən)\n\n" + "\n".join(lines) + "\n")
    print("\n".join(lines))
    return 0


if __name__ == "__main__":
    sys.exit(main())
