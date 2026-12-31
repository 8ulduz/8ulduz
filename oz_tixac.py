"""8ulduz-un öz xəbərləri: pik saat tıxac bülletenləri (sahib, 2026-11-14: «2 öz xəbərimizi geniş edək», «pik saat bülletenləri
gündə 2–3 dəfə səkkiz əsas yol üzrə»).

Məlumat: .github/scripts/tixac.cjs-in avtomatik ölçüsü (Mapbox tıxac məlumatı), «tixac» budağındakı tarix.json — hər ölçünün qısa
nüsxəsi (30 saat): marşrutların vaxtı [id, dəqiqə, adi dəqiqə], yeni ölçüdə həm də istiqamət və saniyə ilə cari, tipik
və sakit vaxtdakı gediş müddətləri, tıxaclı küçələr [ad, istiqamət, dərəcə, km], səkkiz əsas yol
[ad, dərəcə, km] və həmin ölçüdə yeni yol hadisələri. Şablon xəbər, süni intellektsiz: hər rəqəm ölçüdəndir.

İki bülleten:
- «Səhər pik saatı» (açar tixac-seher-<gün>): 07:00–08:45 ölçüləri, 08:45-dən 10:00-dək dərc olunur (şəhərə doğru).
- «Axşam pik saatı» (açar tixac-axsam-<gün>): 17:00–18:45 ölçüləri, 18:45-dən 20:00-dək (şəhərdən çıxış).
Hər bülletendə: başlıq (neçə küçədə tıxac olub, ən uzunu harada — 35 marşrutun ölçüsü), giriş, rayonlar üzrə yol vəziyyəti,
ən uzun tıxaclar, səkkiz əsas yolun vəziyyəti (indi və pik ərzində ən pis), marşrutlarda gediş vaxtı
(indi, adi halda, pik ərzində ən uzun və saatı), tıxacın təxminən neçə dəqiqə sürdüyü, yol hadisələri, dünənin eyni saatları ilə
müqayisə və canlı səhifəyə keçid.
Dərc olunmur (worth=False): pəncərənin sonunadək ölçü azdır və ya təzə deyil; həftə sonu heç bir tıxac yoxdur (boş xəbər olmasın).
Sorğu: pəncərə ərzində tarix.json-a bir sorğu (dərc olunanda açar done-a düşür); ölçü hələ gəlməyibsə növbəti dövrədə yenə.

Daha iki xəbər (sahib 2026-11-14: «Bəli, qur»):
- «Həftənin ən tıxaclı küçəsi» (açar tixac-hefte-<şənbə>): şənbə 10:00–12:00, hafta.json-dan bu həftənin iş günləri — ən tıxaclı
  10 küçə (tıxacın ümumi müddəti), rayonlarda orta vəziyyət, ən ağır və ən yüngül gün. Ən az 4 tam iş günü lazımdır.
- Ani xəbərdarlıq (açar tixac-ani-<gün>-x<küçə>): pik saatdan kənar gözlənilməz böyük tıxac; şərtlər ALERT_* sabitlərindədir.
Sınaq: python oz_tixac.py --sinaq [--now 2026-11-16T08:50+04:00]
"""
import datetime
import hashlib
import json
import math
import sys

import oz_xeber as ox

BAKU = ox.BAKU
TARIX_URL = "https://raw.githubusercontent.com/8ulduz/8ulduz/tixac/tarix.json"
PAGE = "https://8ulduz.az/#/tixac"
CREDIT = "8ulduz.az ölçüsü (Mapbox tıxac məlumatı)"
TITLE_MAX = 110
MIN_SNAPS = 6                       # pəncərədə bundan az ölçü varsa bülleten yazılmır
FRESH = datetime.timedelta(minutes=25)
STEP_MAX = datetime.timedelta(minutes=12)   # tıxacın müddəti: ardıcıl ölçülər arası, ən çoxu bu qədər

BULLETINS = (
    {"id": "seher", "ad": "Səhər", "start": "07:00", "slot": "08:45", "end": "10:00", "dir": "şəhərə doğru"},
    {"id": "axsam", "ad": "Axşam", "start": "17:00", "slot": "18:45", "end": "20:00", "dir": "şəhərdən çıxış"},
)
ROUTE_AD = {
    "seher": {"simal": "Bakı–Sumqayıt yolundan Tbilisi prospektinə", "qerb": "Binəqədidən Moskva prospekti ilə Ziya Bünyadov prospektinə",
              "aeroport": "Aeroport yolundan Heydər Əliyev prospekti ilə Gəncliyə", "cenub": "Zığ şossesindən Babək prospekti ilə Neftçilər prospektinə"},
    "axsam": {"simal": "Tbilisi prospektindən Bakı–Sumqayıt yoluna", "qerb": "Ziya Bünyadov prospektindən Moskva prospekti ilə Binəqədiyə",
              "aeroport": "Gənclikdən Heydər Əliyev prospekti ilə aeroport yoluna", "cenub": "Neftçilər prospektindən Babək prospekti ilə Zığ şossesinə"},
}
LEVEL = {"sixtixac": "sıx tıxac", "tixac": "tıxac", "leng": "hərəkət ləngdir", "serbest": "hərəkət sərbəstdir", "?": "ölçülməyib"}
RANK = {"?": -1, "serbest": 0, "leng": 1, "tixac": 2, "sixtixac": 3}
BAD = ("tixac", "sixtixac")


def _now(now):
    if now is None:
        return datetime.datetime.now(BAKU)
    return now.astimezone(BAKU) if now.tzinfo else now.replace(tzinfo=BAKU)


def _at(day, hm):
    h, m = map(int, hm.split(":"))
    return datetime.datetime.combine(day, datetime.time(h, m), BAKU)


def _t(ms):
    return datetime.datetime.fromtimestamp(ms / 1000, BAKU)


def _km(text):
    try:
        return float(str(text).replace(",", "."))
    except ValueError:
        return 0.0


def _kmt(x):
    return f"{x:.1f}".replace(".", ",")


def _min(n):
    return f"{n} dəq" if n else "1 dəqiqədən az"


def _minutes(seconds):
    return math.floor(seconds / 60 + 0.5)


def _duration(v, unit=1):
    return v * unit if type(v) in (int, float) and 0 < v < 86400 / unit else None


def _direction(snap):
    # Köhnə ölçüdə istiqamət saxlanmırdı. Ölçən işçi Bakı vaxtı
    # ilə saat 14:00-da marşrutun nöqtələrini tərsinə çevirir.
    if "dir" in snap:
        return snap["dir"]
    return "out" if _t(snap["t"]).hour >= 14 else "in"


def _route_times(snap):
    """Hər marşruta bir gediş vaxtı. Tipik və sakit vaxt eyni göstərici deyil."""
    rows = {}
    for row in snap.get("r") or ():
        if not isinstance(row, (list, tuple)) or len(row) < 3:
            continue
        rid, m, typ = row[:3]
        travel = _duration(m, 60)
        if isinstance(rid, str) and rid and travel:
            rows[rid] = (travel, _duration(typ, 60), None)
    times = snap.get("times")
    if isinstance(times, dict):
        for rid, values in times.items():
            if not isinstance(rid, str) or not rid:
                continue
            # Yeni ölçüdə boş olan vaxtı köhnə yuvarlaq rəqəmlə əvəz etmə.
            rows.pop(rid, None)
            if isinstance(values, (list, tuple)) and values and _duration(values[0]):
                travel, normal, quiet = (list(values[:3]) + [None, None])[:3]
                rows[rid] = (travel, _duration(normal), _duration(quiet))
    return rows


def _window(snaps, start, end):
    return [s for s in snaps if isinstance(s, dict) and isinstance(s.get("t"), (int, float)) and start <= _t(s["t"]) <= end]


def _durations(snaps, end):
    """Hər ölçünün payı sonrakı ölçüyə və ən geci bülletenin sərhədinə qədərdir."""
    out = []
    for i, s in enumerate(snaps):
        if i + 1 < len(snaps):
            gap = _t(snaps[i + 1]["t"]) - _t(s["t"])
        else:
            gap = (_t(s["t"]) - _t(snaps[0]["t"])) / max(1, len(snaps) - 1) if len(snaps) > 1 else datetime.timedelta(minutes=6)
        out.append(max(0, min(gap, STEP_MAX, end - _t(s["t"])).total_seconds() / 60))
    return out


def summarize(snaps, end=None, current=None):
    """Pəncərənin ölçülərindən: yollar (indi, ən pis, tıxac dəqiqəsi, ən uzun tıxac km), marşrutlar və hadisələr."""
    mins = _durations(snaps, end or _t(snaps[-1]["t"]))
    roads, routes, incidents = {}, {}, []
    streets, rayons = {}, {}
    for s, dur in zip(snaps, mins):
        # bütün şəhər (35 marşrut, 2026-11-14): tıxaclı küçələr (istiqamətdən asılı olmayaraq bir dəfə) və rayon balı
        seen = set()
        for row in s.get("s") or []:
            if len(row) < 4 or row[2] not in BAD:
                continue
            st = streets.setdefault(row[0], {"name": row[0], "jam_min": 0.0, "max_km": 0.0, "worst": "tixac"})
            st["max_km"] = max(st["max_km"], _km(row[3]))
            if RANK[row[2]] > RANK[st["worst"]]:
                st["worst"] = row[2]
            if row[0] not in seen:
                seen.add(row[0])
                st["jam_min"] += dur
        for row in s.get("z") or []:
            if len(row) < 2 or type(row[1]) is not int or not 0 <= row[1] <= 10:
                continue
            z = rayons.setdefault(row[0], [0, 0, 0.0])
            z[0] += row[1]
            z[1] += 1
            if len(row) >= 3:
                z[2] = max(z[2], _km(row[2]))
        for row in s.get("w") or []:
            name, level, km = row[0], row[1], _km(row[2])
            r = roads.setdefault(name, {"name": name, "worst": "?", "jam_min": 0.0, "max_km": 0.0, "now": "?", "now_km": 0.0})
            if RANK.get(level, -1) > RANK[r["worst"]]:
                r["worst"] = level
            if level in BAD:
                r["jam_min"] += dur
                r["max_km"] = max(r["max_km"], km)
        for rid, (travel, _, _) in _route_times(s).items():
            r = routes.setdefault(rid, {"id": rid, "max": 0, "max_at": None})
            if travel > r["max"]:
                r["max"], r["max_at"] = travel, _t(s["t"])
        for text in s.get("i") or []:
            if text not in incidents:
                incidents.append(text)
    last = current or snaps[-1]
    for row in last.get("w") or []:
        if row[0] in roads:
            roads[row[0]]["now"], roads[row[0]]["now_km"] = row[1], _km(row[2])
    for rid, (travel, normal, quiet) in _route_times(last).items():
        if rid in routes:
            routes[rid].update(now=travel, typ=normal, quiet=quiet)
    return roads, routes, incidents, streets, rayons


def _compare_times(today, yesterday, direction):
    """Yalnız eyni istiqamətdə eyni marşrut üzrə gediş vaxtlarını müqayisə et."""
    def samples(snaps):
        result = {}
        for s in snaps:
            if _direction(s) != direction:
                continue
            t = _t(s["t"])
            sec = t.hour * 3600 + t.minute * 60 + t.second
            for rid, (travel, _, _) in _route_times(s).items():
                result.setdefault(rid, {})[sec] = travel
        return result

    a, b = samples(today), samples(yesterday)
    diffs = []
    for rid in sorted(a.keys() & b.keys()):
        # Pik saatda 6 dəqiqəlik ölçüləri ən yaxın vaxtla cütləşdir.
        # Boşluğu başqa saatın ölçüsü ilə doldurma, eyni ölçünü iki dəfə sayma.
        pairs = sorted((abs(x - y), x, y) for x in a[rid] for y in b[rid] if abs(x - y) <= 180)
        values = []
        for _, x, y in pairs:
            if x in a[rid] and y in b[rid]:
                values.append(a[rid].pop(x) - b[rid].pop(y))
        if len(values) >= MIN_SNAPS:
            diffs.append(sum(values) / len(values))
    if not diffs:
        return None
    diff = sum(diffs) / len(diffs)
    minutes = _minutes(abs(diff))
    result = (f"təxminən {minutes} dəqiqə {'çox' if diff > 0 else 'az'} vaxt aparıb."
              if minutes else "təxminən eyni vaxt aparıb.")
    return ("Dünənin eyni saatları ilə müqayisədə marşrutlar orta hesabla " + result +
            f" Müqayisə eyni istiqamətdə ölçülən {len(diffs)} marşrutu əhatə edir.")


def _district_lines(averages):
    status = ox._u().tixac_rayon_text
    for name, score, max_km in sorted(averages, key=lambda x: (-x[1], -x[2], x[0])):
        line = f"{name} rayonunda ölçülən yollarda {status(score, max_km > 0, past=True)}."
        if max_km > 0:
            line += f" Tıxaclı hissələrin ümumi uzunluğu bir ölçüdə təxminən {_kmt(max_km)} km-ə çatıb."
        yield line


def bulletin(b, day, snaps, now):
    """Bir bülleten (xəbər lüğəti) və ya None (ölçü azdır)."""
    start, slot = _at(day, b["start"]), _at(day, b["slot"])
    direction = "in" if b["id"] == "seher" else "out"
    live = [s for s in _window(snaps, start, now) if _direction(s) == direction]
    # Gec dərc ediləndə cari vaxt yenilənir. Pik müddətinə və dünənlə
    # müqayisəyə isə 08:45/18:45-dən sonrakı ölçülər düşmür.
    win = _window(live, start, slot)
    if len(win) < MIN_SNAPS or slot - _t(win[-1]["t"]) > FRESH or now - _t(live[-1]["t"]) > FRESH:
        return None
    roads, routes, incidents, streets, rayons = summarize(win, slot, live[-1])
    city = sorted(streets.values(), key=lambda r: (-r["jam_min"], -r["max_km"]))
    measured = max([(s.get("n") or [0])[0] for s in win] or [0])
    order = live[-1].get("w") or []
    jams = sorted((r for r in roads.values() if r["jam_min"] > 0), key=lambda r: (-RANK[r["worst"]], -r["jam_min"], -r["max_km"]))
    key = f"tixac-{b['id']}-{day.isoformat()}"
    weekend = day.weekday() >= 5
    ad = b["ad"]
    if city and measured:
        top = city[0]
        title = f"{ad} pik saatı: Bakıda {len(city)} küçədə tıxac olub, ən uzunu {top['name']}"
        lead = (f"8ulduz.az-ın ölçüsünə görə bu gün saat {b['start']}–{slot:%H:%M} arası {b['dir']} hərəkətdə ölçülən "
                f"{measured} küçədən {len(city)} küçədə tıxac olub. Ən uzun tıxac {top['name']} üzərindədir: "
                f"təxminən {_kmt(top['max_km'])} km, təxminən {round(top['jam_min'])} dəqiqə.")
        if len(title) > TITLE_MAX:
            title = f"{ad} pik saatı: Bakıda {len(city)} küçədə tıxac olub"
    elif jams:
        top = jams[0]
        title = f"{ad} pik saatı: Bakıda {len(jams)} əsas yolda tıxac, ən sıxı {top['name']}" if len(jams) > 1 else \
            f"{ad} pik saatı: Bakıda {top['name']} tıxacdadır"
        lead = (f"8ulduz.az-ın ölçüsünə görə bu gün saat {b['start']}–{slot:%H:%M} arası {b['dir']} hərəkətdə ən uzun tıxac "
                f"{top['name']} üzərində olub: təxminən {_kmt(top['max_km'])} km, təxminən {round(top['jam_min'])} dəqiqə.")
    else:
        title = f"{ad} pik saatı: Bakının səkkiz əsas yolunda ciddi tıxac yoxdur"
        lead = (f"8ulduz.az-ın ölçüsünə görə bu gün saat {b['start']}–{slot:%H:%M} arası {b['dir']} hərəkətdə ölçülən səkkiz "
                f"əsas yolun heç birində ciddi tıxac olmayıb.")
    body = [f"Cari vəziyyət Bakı vaxtı ilə saat {_t(live[-1]['t']):%H:%M} ölçüsünə əsaslanır."]
    lines = []
    for name, *_ in order:
        r = roads.get(name)
        if not r:
            continue
        line = f"{name}: indi {LEVEL.get(r['now'], 'ölçülməyib')}"
        if r["now"] != "?" and r["now_km"] > 0:
            line += f" (tıxaclı hissə təxminən {_kmt(r['now_km'])} km)"
        if r["jam_min"] > 0 and (r["worst"] != r["now"] or r["now"] not in BAD):
            line += f"; pik ərzində {LEVEL[r['worst']]}, təxminən {round(r['jam_min'])} dəq"
        elif r["jam_min"] > 0:
            line += f"; pik ərzində ümumilikdə təxminən {round(r['jam_min'])} dəq tıxac qeydə alınıb"
        lines.append(line + ".")
    if lines:
        body.append("Səkkiz əsas yolun vəziyyəti (" + b["dir"] + "):")
        body.append("Müddət tıxacın müşahidə olunduğu ümumi vaxtı göstərir.")
        body += lines
    if rayons:
        body.append("Pik saatlarda rayonlar üzrə orta vəziyyət")
        body.extend(_district_lines((n, total / count, km) for n, (total, count, km) in rayons.items()))
    if len(city) > 1:
        body.append("Ən uzun tıxaclar:")
        body += [f"{r['name']}: təxminən {_kmt(r['max_km'])} km, təxminən {round(r['jam_min'])} dəq." for r in city[:6]]
    names = ROUTE_AD[b["id"]]
    times = []
    for rid, r in routes.items():
        if rid not in names or not r.get("now"):
            continue
        t = f"{names[rid][0].upper()}{names[rid][1:]}: indi {_min(_minutes(r['now']))}"
        if r["typ"]:
            t += f", adi halda {_min(_minutes(r['typ']))}"
        if r["quiet"]:
            t += f", sakit vaxtda {_min(_minutes(r['quiet']))}"
            delay = _minutes(r["now"] - r["quiet"])
            if delay > 0:
                t += f" (sakit vaxtla müqayisədə təxminən {delay} dəq çox)"
        if _minutes(r["max"]) > _minutes(r["now"]) and r["max_at"]:
            t += f"; ən uzunu {_min(_minutes(r['max']))} (saat {r['max_at']:%H:%M})"
        times.append(t + ".")
    if times:
        body.append("Marşrutlarda gediş vaxtı:")
        if any(r.get("typ") for rid, r in routes.items() if rid in names):
            body.append("Adi vaxt həmin saat üçün səciyyəvi gediş müddətidir və tıxacı da əhatə edə bilər.")
        if any(r.get("quiet") for rid, r in routes.items() if rid in names):
            body.append("Sakit vaxt üçün həftənin eyni gününə, Bakı vaxtı ilə saat 03:30-a aid Mapbox proqnozu götürülüb.")
            body.append("Gediş vaxtı və fərq saniyələrlə hesablanıb, sonra dəqiqəyə yuvarlaqlaşdırılıb.")
        body += times
    if incidents:
        body.append("Pik ərzində qeydə alınan yol hadisələri: " + " ".join(incidents[:5]))
    y = _window(snaps, start - datetime.timedelta(days=1), slot - datetime.timedelta(days=1))
    if len(y) >= MIN_SNAPS:
        comparison = _compare_times(win, y, direction)
        if comparison:
            body.append(comparison)
    body.append("Son ölçmələr 8ulduz.az-ın «Tıxac» bölməsindədir.")
    body.append("Ölçü Mapbox-un tıxac məlumatı əsasında aparılır, rəsmi məlumat deyil.")
    item = {"kind": f"tixac-{b['id']}", "key": key, "title": title, "lead": lead, "body": body, "credit": CREDIT, "link": PAGE,
            "topic": "yol", "slot": b["slot"], "worth": True, "list": False}
    if weekend and not jams and len(city) < 5:
        item.update(worth=False, why="həftə sonu, tıxac yoxdur")
    elif len(title) > TITLE_MAX:
        item.update(worth=False, why=f"başlıq {TITLE_MAX} hərfdən uzundur")
    else:
        try:
            if ox.needs_owner("\n".join([title, lead, *body])):
                item.update(worth=False, why="rəhbərliyin adı keçir: avtomatik dərc olunmur")
        except Exception:
            pass
    return item


def _snaps(fetch, now):
    raw = fetch(f"{TARIX_URL}?t={int(now.timestamp()) // 120}")
    doc = json.loads(raw.decode("utf-8") if isinstance(raw, (bytes, bytearray)) else raw)
    snaps = [s for s in doc.get("snaps") or [] if isinstance(s, dict) and isinstance(s.get("t"), (int, float))]
    return sorted(snaps, key=lambda s: s["t"])


# --- Həftəlik xəbər (sahib 2026-11-14: «Bəli, qur») ---------------------------------------------------------------------
# «Həftənin ən tıxaclı küçələri»: şənbə 10:00–12:00, hafta.json-dan (tixac.cjs-in 8 günlük yığımı) bu həftənin iş günləri
# (bazar ertəsi–cümə). Küçənin tıxac dəqiqəsi: pik saatda bir ölçü 6, qalan vaxt 30 dəqiqə sayılır (iki istiqamət bir dəfə).
HAFTA_URL = "https://raw.githubusercontent.com/8ulduz/8ulduz/tixac/hafta.json"
WEEKLY = {"weekday": 5, "start": "10:00", "end": "12:00"}
WEEK_MIN_N = 30          # iş günündə ~78 ölçü olur; bundan azı yarımçıq gündür
WEEK_MIN_DAYS = 4
GUNLER = ("bazar ertəsi", "çərşənbə axşamı", "çərşənbə", "cümə axşamı", "cümə", "şənbə", "bazar")


def _hm(minutes):
    m = int(round(minutes / 10.0) * 10)
    if m < 60:
        return f"{max(m, 10)} dəq"
    h, r = divmod(m, 60)
    return f"{h} saat" + (f" {r} dəq" if r else "")


def _range(a, b):
    if a.month == b.month:
        return f"{a.day}–{b.day} {ox.MONTHS[b.month - 1]}"
    return f"{a.day} {ox.MONTHS[a.month - 1]} – {b.day} {ox.MONTHS[b.month - 1]}"


def _owner_gate(item):
    try:
        if ox.needs_owner("\n".join([item["title"], item["lead"], *item["body"]])):
            item.update(worth=False, why="rəhbərliyin adı keçir: avtomatik dərc olunmur")
    except Exception:
        pass
    return item


def weekly(doc, sat):
    """Şənbə gününün həftəlik xəbəri (worth=False ola bilər) və ya None (bu gün şənbə deyil)."""
    if sat.weekday() != WEEKLY["weekday"]:
        return None
    key = f"tixac-hefte-{sat.isoformat()}"
    base = {"kind": "tixac-hefte", "key": key, "topic": "yol", "slot": WEEKLY["start"]}
    days = (doc or {}).get("days") or {}
    work = []
    for i in range(5, 0, -1):
        d = sat - datetime.timedelta(days=i)
        row = days.get(d.isoformat())
        if isinstance(row, dict) and int(row.get("n") or 0) >= WEEK_MIN_N and isinstance(row.get("m"), dict):
            work.append((d, row))
    if len(work) < WEEK_MIN_DAYS:
        return {**base, "worth": False, "why": f"həftənin məlumatı azdır ({len(work)} iş günü)"}
    mins, kms, zsum, nsum, per_day = {}, {}, {}, 0, []
    for d, row in work:
        for name, m in row["m"].items():
            mins[name] = mins.get(name, 0) + m
        for name, k in (row.get("k") or {}).items():
            kms[name] = max(kms.get(name, 0), k)
        for name, z in (row.get("z") or {}).items():
            zsum[name] = zsum.get(name, 0) + z
        nsum += int(row["n"])
        per_day.append((d, sum(row["m"].values())))
    top = sorted(((n, m) for n, m in mins.items() if m >= 30), key=lambda x: (-x[1], x[0]))[:10]
    if not top:
        return {**base, "worth": False, "why": "həftə ərzində ciddi tıxac olmayıb"}
    span = _range(work[0][0], work[-1][0])
    name, m = top[0]
    title = f"Həftənin ən tıxaclı küçəsi: {name}, təxminən {_hm(m)} tıxac"
    if len(title) > TITLE_MAX:
        title = f"Həftənin ən tıxaclı küçəsi: {name}"
    lead = (f"8ulduz.az-ın ölçüsünə görə {span} iş günlərində Bakıda ən uzun tıxac {name} üzərində olub: "
            f"{len(work)} gündə ümumilikdə təxminən {_hm(m)}" +
            (f", ən uzun tıxac təxminən {_kmt(kms[name])} km." if kms.get(name) else "."))
    body = ["Həftənin ən tıxaclı küçələri (iş günlərində tıxacın ümumi müddəti):"]
    body += [f"{i}. {n} — təxminən {_hm(v)}" + (f", ən uzunu təxminən {_kmt(kms[n])} km" if kms.get(n) else "") + "."
             for i, (n, v) in enumerate(top, 1)]
    if zsum and nsum:
        body.append("İş günlərində rayonlar üzrə orta vəziyyət")
        body.extend(_district_lines((n, z / nsum, 0) for n, z in zsum.items()))
    hard = max(per_day, key=lambda x: x[1])
    easy = min(per_day, key=lambda x: x[1])
    if hard[0] != easy[0]:
        body.append(f"Ən ağır gün {GUNLER[hard[0].weekday()]} olub ({hard[0].day} {ox.MONTHS[hard[0].month - 1]}), "
                    f"ən yüngülü {GUNLER[easy[0].weekday()]} ({easy[0].day} {ox.MONTHS[easy[0].month - 1]}).")
    body.append("Son ölçmələr 8ulduz.az-ın «Tıxac» bölməsindədir.")
    body.append("Ölçü Mapbox-un tıxac məlumatı əsasında aparılır, rəsmi məlumat deyil.")
    item = {**base, "title": title, "lead": lead, "body": body, "credit": CREDIT, "link": PAGE, "worth": True, "list": False}
    return _owner_gate(item)


# --- Ani xəbərdarlıq (sahib 2026-11-14: «Bəli, qur») ----------------------------------------------------------------------
# Pik saatlardan kənar (iş günü 10:00–17:00 və 20:00–22:00, həftə sonu 08:00–22:00) böyük tıxac: sıx tıxac 2 km-dən, tıxac
# 3 km-dən uzun, ardıcıl iki ölçüdə var və dünən eyni saatlarda (±45 dəq) həmin küçədə tıxac olmayıb. Gündə ən çoxu 2,
# hər küçə gündə bir dəfə. Yarım saatda bir sorğu (ölçü :00 və :30-dadır): «tixac-ani-sorgu-…» açarı done-a düşür.
ALERT_KM = {"sixtixac": 2.0, "tixac": 3.0}
ALERT_MAX = 2
ALERT_FRESH = datetime.timedelta(minutes=25)
ALERT_GAP = datetime.timedelta(minutes=45)


def _alert_hours(now):
    hm = f"{now:%H:%M}"
    if now.weekday() >= 5:
        return "08:00" <= hm < "22:00"
    return "10:00" <= hm < "17:00" or "20:00" <= hm < "22:00"


def _slug(name):
    return hashlib.sha1(name.encode("utf-8")).hexdigest()[:8]


def _bad_rows(snap):
    # Eyni küçənin qarşı zolağındakı tıxac əvvəlkinin davamı deyil.
    direction = {"in": "şəhərə doğru", "out": "şəhərdən çıxış"}.get(snap.get("dir"))
    return {(r[0], r[1]): r for r in snap.get("s") or [] if isinstance(r, (list, tuple)) and len(r) >= 4
            and r[2] in BAD and r[1] and (not direction or r[1] == direction)}


def alerts(snaps, now, done):
    """Pik saatdan kənar gözlənilməz böyük tıxac: ən çoxu bir xəbər (ən uzun tıxac)."""
    day = now.date().isoformat()
    if sum(1 for k in done if k.startswith(f"tixac-ani-{day}-x")) >= ALERT_MAX or not snaps:
        return []
    last = snaps[-1]
    t_last = _t(last["t"])
    if not datetime.timedelta(0) <= now - t_last <= ALERT_FRESH:
        return []
    prev = [s for s in snaps[:-1] if datetime.timedelta(minutes=5) <= t_last - _t(s["t"]) <= ALERT_GAP]
    if not prev:
        return []
    direction = _direction(last)
    if direction not in ("in", "out") or _direction(prev[-1]) != direction:
        return []
    before = _bad_rows(prev[-1])
    t_y = t_last - datetime.timedelta(days=1)
    yday = [s for s in snaps if abs(_t(s["t"]) - t_y) <= ALERT_GAP and _direction(s) == direction]
    if not yday:
        return []   # dünənlə müqayisə edə bilmirik: «gözlənilməz» demirik
    y_bad = set()
    for s in yday:
        y_bad |= set(_bad_rows(s))
    now_bad = _bad_rows(last)
    cands = []
    for key, row in now_bad.items():
        name = row[0]
        km = _km(row[3])
        if km < ALERT_KM.get(row[2], 99) or key not in before or key in y_bad:
            continue
        if f"tixac-ani-{day}-x{_slug(name)}" in done:
            continue
        cands.append((km, name, row))
    if not cands:
        return []
    km, name, row = max(cands)
    start = t_last
    for s in reversed(snaps[:-1]):     # tıxac nə vaxtdan davam edir (ardıcıl ölçülər)
        if _direction(s) == direction and (name, row[1]) in _bad_rows(s) and start - _t(s["t"]) <= ALERT_GAP:
            start = _t(s["t"])
        else:
            break
    since = round((t_last - start).total_seconds() / 60)
    title = f"Bakıda gözlənilməz tıxac: {name}, {_kmt(km)} km"
    lead = (f"8ulduz.az-ın ölçüsünə görə saat {t_last:%H:%M} ölçüsündə {name} üzərində ({row[1]}) təxminən {_kmt(km)} km "
            f"hissədə {LEVEL[row[2]]} var. Dünən bu saatlarda həmin istiqamətdə tıxac qeydə alınmayıb.")
    body = [f"Tıxac ən azı {since} dəqiqədir davam edir (saat {start:%H:%M} ölçüsündən bəri)."]
    inc = [x for s in snaps[-3:] for x in (s.get("i") or []) if name in x]
    if inc:
        body.append("Bu yolda qeydə alınan hadisə: " + " ".join(dict.fromkeys(inc)))
    other_lengths = {}
    for (n, _), r in now_bad.items():
        if n != name:
            other_lengths[n] = max(other_lengths.get(n, 0), _km(r[3]))
    others = sorted(((length, n) for n, length in other_lengths.items()), reverse=True)[:3]
    if others:
        body.append("Hazırda tıxac olan digər küçələr: " + ", ".join(f"{n} (təxminən {_kmt(k)} km)" for k, n in others) + ".")
    body.append("Canlı vəziyyət 8ulduz.az-ın «Tıxac» bölməsindədir.")
    body.append("Ölçü Mapbox-un tıxac məlumatı əsasında aparılır, rəsmi məlumat deyil.")
    item = {"kind": "tixac-ani", "key": f"tixac-ani-{day}-x{_slug(name)}", "title": title, "lead": lead, "body": body,
            "credit": CREDIT, "link": PAGE, "topic": "yol", "slot": f"{now:%H:%M}", "worth": True, "list": False}
    if len(title) > TITLE_MAX:
        item.update(worth=False, why=f"başlıq {TITLE_MAX} hərfdən uzundur")
        return [item]
    return [_owner_gate(item)]


def items(root, now, fetch=None, done=None):
    """Açıq pəncərənin bülleteni, şənbə həftəlik xəbər və pik saatdan kənar ani xəbərdarlıq. Pəncərə xaricində sorğu getmir.
    Heç vaxt xəta qaldırmır."""
    out = []
    try:
        now = _now(now)
        done = set(done or ())
        day = now.date()
        if fetch is None:
            fetch = ox._u().fetch
        cache = {}

        def snaps():
            if "s" not in cache:
                cache["s"] = _snaps(fetch, now)
            return cache["s"]

        for b in BULLETINS:
            if not (_at(day, b["slot"]) <= now < _at(day, b["end"])) or f"tixac-{b['id']}-{day.isoformat()}" in done:
                continue
            try:
                item = bulletin(b, day, snaps(), now)
            except Exception:
                item = None
            if item is None and now >= _at(day, b["end"]) - datetime.timedelta(minutes=10):
                item = {"kind": f"tixac-{b['id']}", "key": f"tixac-{b['id']}-{day.isoformat()}", "topic": "yol", "slot": b["slot"],
                        "worth": False, "why": "ölçü azdır və ya təzə deyil"}
            if item:
                out.append(item)
        wkey = f"tixac-hefte-{day.isoformat()}"
        if day.weekday() == WEEKLY["weekday"] and _at(day, WEEKLY["start"]) <= now < _at(day, WEEKLY["end"]) and wkey not in done:
            try:
                raw = fetch(f"{HAFTA_URL}?t={int(now.timestamp()) // 120}")
                item = weekly(json.loads(raw.decode("utf-8") if isinstance(raw, (bytes, bytearray)) else raw), day)
                if item:
                    out.append(item)
            except Exception:
                pass
        half = f"{now:%H}{'00' if now.minute < 30 else '30'}"
        qkey = f"tixac-ani-sorgu-{day.isoformat()}-{half}"
        if _alert_hours(now) and now.minute % 30 >= 8 and qkey not in done:
            out.append({"kind": "tixac-ani", "key": qkey, "topic": "yol", "worth": False, "why": "yarım saatlıq yoxlama"})
            try:
                out += alerts(snaps(), now, done)
            except Exception:
                pass
    except Exception:
        pass
    return out


if __name__ == "__main__":
    if "--sinaq" in sys.argv:
        at = sys.argv[sys.argv.index("--now") + 1] if "--now" in sys.argv else None
        base = datetime.datetime.fromisoformat(at) if at else datetime.datetime.now(BAKU)
        try:
            snaps = _snaps(ox._u().fetch, base)
        except Exception as e:
            print(f"> tarix.json alınmadı: {type(e).__name__}")
            sys.exit(0)
        print(f"## Tıxac bülletenləri ({len(snaps)} ölçü)\n")
        for b in BULLETINS:
            when = base if at else _at(base.date(), b["slot"])
            item = bulletin(b, when.date(), snaps, when)
            if not item:
                print(f"> {b['ad']}: ölçü azdır\n")
                continue
            print("\n".join(ox.render(item)))
            print("✅ Dərc olunardı\n" if item["worth"] else f"⏭ Dərc olunmazdı: {item['why']}\n")
